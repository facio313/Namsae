import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { createFarm, harvest } from '../src/farm.js';
import { createJournal, recordGardenAction } from '../src/journal.js';
import { restoreFieldwork, visitPlace } from '../src/fieldwork.js';
import { trackGardenProject } from '../src/garden-projects.js';
import { SAVE_KEY, MAX_SAVE_BYTES, createSaveSlot, exportGame, parseGameFile, prepareSaveSnapshot } from '../src/save-game.js';

class MemoryStorage {
  records = new Map();
  failKey = '';
  writes = [];
  get length() { return this.records.size; }
  key(index) { return [...this.records.keys()][index] ?? null; }
  removeItem(key) { this.records.delete(key); }
  getItem(key) { return this.records.get(key) ?? null; }
  setItem(key,value) {
    if (key === this.failKey) throw Error('Storage full');
    this.writes.push({key,bytes:Buffer.byteLength(String(value))});
    this.records.set(key, String(value));
  }
}

function environment() {
  const storage = new MemoryStorage();
  let writers = Promise.resolve();
  const withLock = job => {
    const run = writers.then(job);
    writers = run.catch(()=>{});
    return run;
  };
  return { storage, slot:() => createSaveSlot({storage,withLock,now:()=>12345}) };
}

function game() {
  const farm = createFarm(), journal = createJournal(), fieldwork = restoreFieldwork();
  harvest(farm,0,0);
  recordGardenAction(journal,{type:'harvest',regionId:'meadow',cropId:'carrot',varietyId:'standard'});
  visitPlace(fieldwork,'meadow','bridge');
  return { farm, journal, fieldwork, prefs:{cropId:'pea',varietyId:'early',tool:'water'}, positions:{meadow:{x:-1.3,z:2,angle:.4,yaw:.1}} };
}

test('one current slot round-trips all components atomically and rotates the last valid revision', async () => {
  const {storage,slot} = environment();
  const a = slot();
  assert.equal(a.load().status,'empty');
  const g = game();
  assert.equal((await a.save(g)).revision,1);
  const raw = storage.getItem(SAVE_KEY);
  const file = JSON.parse(raw);
  assert.equal(file.version,2);
  assert.equal(file.farm.version,1);
  g.farm.coins++;
  assert.equal((await a.save(g)).revision,2);
  assert.equal(storage.getItem(SAVE_KEY+'.backup'),raw);
  const loaded = slot().load();
  assert.equal(loaded.revision,2);
  assert.deepEqual(loaded.data,g);
});

test('clearing a tracked cultivar or choosing a different project survives a fresh save slot', async () => {
  const {slot}=environment();
  let garden=game();
  for(const [project,cultivar] of [
    ['collection','tomato/standard'],[null,null],['collection',null],
    ['collection','pea/early'],['archive',null],['collection',null],
  ]){
    const current=slot();
    garden=current.load().data??garden;
    trackGardenProject(garden.prefs,project,cultivar);
    assert.equal((await current.save(garden)).status,'saved');
    const {prefs}=slot().load().data;
    assert.equal(prefs.project,project);
    assert.equal(prefs.followCultivar,cultivar);
  }
});

test('legacy saves gain explicit cultivars, care and field notes while retaining original data and raw backup', async () => {
  const {storage,slot} = environment();
  const g = game();
  delete g.fieldwork;
  for (const region of Object.values(g.farm.regions)) {
    delete region.care;
    for (const cell of region.beds.flat()) delete cell.varietyId;
  }
  const oldText = JSON.stringify({version:1,...g});
  storage.setItem(SAVE_KEY,oldText);
  const current = slot();
  const open = current.load();
  assert.equal(open.status,'loaded');
  assert.equal(open.revision,0);
  assert.equal(open.data.farm.coins,g.farm.coins);
  assert.equal(open.data.farm.regions.meadow.beds[0][1].varietyId,'standard');
  assert.equal(open.data.farm.regions.meadow.care.length,4);
  assert.equal(open.data.fieldwork.places.meadow.bridge.seen,false);
  assert.equal((await current.save(open.data)).revision,1);
  assert.equal(storage.getItem(SAVE_KEY+'.backup'),oldText);
});

test('a truncated primary recovers the last valid backup without promoting the damaged file into the backup slot', async () => {
  const {storage,slot} = environment();
  const original=slot(), g=game();
  await original.save(g);
  const rev1=storage.getItem(SAVE_KEY);
  g.farm.coins+=10;
  await original.save(g);
  storage.setItem(SAVE_KEY,'{"version":2,"farm":');
  const recovered=slot(), opened=recovered.load();
  assert.equal(opened.status,'recovered');
  assert.equal(opened.data.farm.coins,g.farm.coins-10);
  assert.equal(recovered.check().status,'recovered');
  assert.equal((await recovered.save(opened.data)).status,'saved');
  assert.equal(storage.getItem(SAVE_KEY+'.backup'),rev1);
  assert.equal(storage.getItem(SAVE_KEY+'.damaged'),'{"version":2,"farm":');
  assert.deepEqual(slot().load().data,opened.data);
});

test('newer and unknown schemas stay untouched despite compatible backups and attempted imports', async () => {
  for(const change of [
    raw=>{raw.version=13;},raw=>{raw.farm.version=2;},raw=>{raw.journal.version=4;},
    raw=>{raw.format='another.game';},raw=>{raw.nextFeature={flowers:true};},
  ]) {
    const {storage,slot}=environment(), g=game(), safe=exportGame(g).text;
    const raw=JSON.parse(safe);change(raw);
    const original=JSON.stringify(raw);
    storage.setItem(SAVE_KEY,original);storage.setItem(SAVE_KEY+'.backup',safe);
    const current=slot();
    assert.equal(current.load().status,'unsupported');
    assert.equal((await current.save(g)).status,'unsupported');
    assert.equal((await current.importFile(safe)).status,'unsupported');
    assert.equal(storage.getItem(SAVE_KEY),original);
  }
});

test('portable file rejects structural corruption and limits UTF-8 bytes before editing storage', async () => {
  const {storage,slot}=environment(), g=game(), save=slot();
  await save.save(g);
  const previous=storage.getItem(SAVE_KEY);
  for(const change of [
    raw=>{delete raw.farm.regions.coast;},raw=>{raw.farm.seeds.pea=-2;},raw=>{delete raw.journal.actions;},
    raw=>{delete raw.fieldwork;},raw=>{raw.fieldwork.places.coast.bridge.lastGift='yesterday';},
    raw=>{raw.positions.meadow.x=500;},raw=>{raw.prefs.tool='other';},
    raw=>{raw.savedAt=-1;},raw=>{raw.revision=4.2;},
  ]) {
    const raw=JSON.parse(previous);change(raw);
    assert.equal((await save.importFile(JSON.stringify(raw))).status,'invalid');
    assert.equal(storage.getItem(SAVE_KEY),previous);
  }
  assert.equal((await save.importFile('')).status,'invalid');
  const oversized=JSON.stringify({version:1,note:'콩'.repeat(Math.ceil(MAX_SAVE_BYTES/3))});
  assert.ok(oversized.length<MAX_SAVE_BYTES);
  assert.equal(parseGameFile(oversized).status,'too-large');
  assert.equal(storage.getItem(SAVE_KEY+'.before-import'),null);
  const portable=exportGame(g);
  assert.equal(portable.status,'exported');
  assert.deepEqual(parseGameFile(portable.text).data,g);
});

test('import preserves the live pre-import garden for undo even after additional autosaves', async () => {
  const {storage,slot}=environment(), active=slot(), old=game();
  await active.save(old);
  old.farm.coins+=3;
  const incoming=game();
  incoming.farm.regionId='coast';
  incoming.farm.coins=66;
  const imported=await active.importFile(exportGame(incoming).text,old);
  assert.equal(imported.status,'imported');
  assert.deepEqual(imported.data,incoming);
  assert.deepEqual(active.readBeforeImport().data,old);
  incoming.farm.coins++;
  await active.save(incoming);
  assert.deepEqual(slot().readBeforeImport().data,old);
  const undo=await active.restoreBeforeImport(incoming);
  assert.deepEqual(undo.data,old);
  assert.deepEqual(active.readBeforeImport().data,incoming);
  assert.equal(parseGameFile(storage.getItem(SAVE_KEY)).data.farm.regionId,'meadow');
});

test('simultaneous tabs preserve the winner, let the stale tab export, and resume only after reloading', async () => {
  const {storage,slot}=environment();
  const first=slot(),second=slot();
  const a=game(),b=game();
  first.load();second.load();
  a.farm.coins=15;b.farm.coins=81;
  const result=await Promise.all([first.save(a),second.save(b)]);
  assert.deepEqual(result.map(out=>out.status),['saved','conflict']);
  assert.deepEqual(slot().load().data,a);
  assert.deepEqual(parseGameFile(exportGame(b).text).data,b);
  const firstText=storage.getItem(SAVE_KEY);
  assert.equal(second.check().status,'conflict');
  assert.equal((await second.importFile(exportGame(b).text)).status,'conflict');
  assert.equal(storage.getItem(SAVE_KEY),firstText);
  const latest=second.load();
  assert.deepEqual(latest.data,a);
  latest.data.farm.coins++;
  assert.equal((await second.save(latest.data)).revision,2);
  assert.equal(first.check().status,'conflict');
});

test('queued writes freeze payloads, maintain order, and cannot overwrite a just-imported garden',async()=>{
  const {storage,slot}=environment(), active=slot(), g=game();
  active.load();
  g.farm.coins=11;const one=active.save(g);
  g.farm.coins=12;const two=active.save(g);
  g.farm.coins=13;
  assert.equal((await one).revision,1);
  assert.equal((await two).revision,2);
  assert.equal(parseGameFile(storage.getItem(SAVE_KEY+'.backup')).data.farm.coins,11);
  assert.equal(slot().load().data.farm.coins,12);
  const newer=game();newer.farm.coins=75;
  const importing=active.importFile(exportGame(newer).text,g);
  const stale=active.save(g);
  assert.equal((await importing).status,'imported');
  assert.equal((await stale).status,'conflict');
  assert.equal(slot().load().data.farm.coins,75);
});

test('storage failures keep the previous current record and allow retry or offline export',async()=>{
  const {storage,slot}=environment(), active=slot(), g=game();
  await active.save(g);
  const before=storage.getItem(SAVE_KEY);
  storage.failKey=SAVE_KEY;g.farm.coins=45;
  assert.equal((await active.save(g)).status,'unavailable');
  assert.equal(storage.getItem(SAVE_KEY),before);
  storage.failKey='';
  assert.equal((await active.save(g)).revision,2);
  const broken=createSaveSlot({storage:null,withLock:job=>job()});
  assert.equal(broken.load().status,'unavailable');
  assert.equal((await broken.save(g)).status,'unavailable');
  assert.equal(exportGame(g).ok,true);
  const unlocked=createSaveSlot({storage,withLock:null});
  assert.equal((await unlocked.save(g)).status,'unavailable');
  assert.equal(slot().load().data.farm.coins,45);
});

function controlledSaveWorker(){
  const requests=[];
  return {requests,terminated:false,postMessage(message){requests.push(message);},
    finish(index){
      const {id,snapshot}=requests[index];
      this.onmessage({data:{id,result:prepareSaveSnapshot(snapshot)}});
    },
    terminate(){this.terminated=true;}
  };
}

test('background saves capture each request, commit in order and discard work from before an import',async()=>{
  const storage=new MemoryStorage(),worker=controlledSaveWorker();
  const slot=createSaveSlot({storage,withLock:work=>work(),makeWorker:()=>worker}),garden=game();
  garden.farm.coins=11;const first=slot.save(garden);
  garden.farm.coins=12;const second=slot.save(garden);
  const incoming=game();incoming.farm.coins=75;
  const imported=slot.importFile(exportGame(incoming).text,garden);
  garden.farm.coins=13;const stale=slot.save(garden);
  worker.finish(2);worker.finish(1);
  await Promise.resolve();
  assert.equal(storage.getItem(SAVE_KEY),null);
  worker.finish(0);
  assert.equal((await first).revision,1);
  assert.equal((await second).revision,2);
  assert.equal((await imported).status,'imported');
  assert.equal((await stale).status,'conflict');
  assert.equal(slot.readBeforeImport().data.farm.coins,12);
  assert.equal(parseGameFile(storage.getItem(SAVE_KEY+'.backup')).data.farm.coins,12);
  assert.equal(slot.load().data.farm.coins,75);
});

test('warming the writer starts it once without acquiring a lock or creating a save revision',async()=>{
  const storage=new MemoryStorage(),worker=controlledSaveWorker();
  let starts=0,locks=0;
  const slot=createSaveSlot({storage,makeWorker:()=>{starts++;return worker;},withLock:job=>{locks++;return job();}});
  slot.load();slot.warmWriter();slot.warmWriter();
  assert.equal(starts,1);assert.deepEqual(worker.requests,[{type:'warm'}]);
  assert.equal(storage.length,0);assert.equal(slot.check().revision,0);assert.equal(locks,0);
  const first=slot.save(game());slot.warmWriter();worker.finish(1);
  assert.equal((await first).revision,1);assert.equal(starts,1);assert.equal(locks,1);
  assert.equal((await slot.save(game(),{immediate:true})).revision,2);
  assert.equal(worker.terminated,true);
});

test('an exiting photo writes exactly once while its tab owns the writer lock, and waits when another tab owns it',async t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  t.after(()=>{if(original)Object.defineProperty(globalThis,'navigator',original);else delete globalThis.navigator;});
  t.mock.timers.enable({apis:['setTimeout']});
  let occupied=false;
  const locks={async request(name,options,run){
    assert.equal(name,SAVE_KEY);
    if(options.ifAvailable&&occupied)return run(null);
    assert.equal(occupied,false);
    occupied=true;
    try{return await run({name});}finally{occupied=false;}
  }};
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks}});
  for(const state of ['owns','foreign','stalled']){
    occupied=state==='foreign';
    const storage=new MemoryStorage(),worker=controlledSaveWorker(),slot=createSaveSlot({storage,makeWorker:()=>worker});
    const garden=photoGarden('wide');let attached=0;
    slot.load();
    const staged=slot.stageSave(()=>garden,write=>{attached++;return write();});
    if(state==='stalled')t.mock.timers.tick(1000);
    const exiting=slot.finishPhoto();
    if(state==='owns'){
      assert.equal(JSON.parse(storage.getItem(SAVE_KEY)).revision,1);
      assert.equal((await exiting).status,'saved');
      assert.equal(worker.terminated,true);
    }else{
      assert.equal(exiting,null);
      assert.equal(storage.getItem(SAVE_KEY),null);
      assert.equal(attached,0);
      occupied=false;worker.finish(0);
    }
    assert.equal((await staged).revision,1);
    assert.equal(attached,1);
    assert.deepEqual(slot.load().data,garden);
    assert.equal(storage.getItem(SAVE_KEY+'.backup'),null);
  }
});

test('a validated optional change commits once after pending saves, preserving newer gameplay',async()=>{
  const storage=new MemoryStorage(),worker=controlledSaveWorker(),garden=game();
  const slot=createSaveSlot({storage,withLock:work=>work(),makeWorker:()=>worker});
  const ordinary=slot.save(garden);
  const photo=photoGarden('wide').extensions.photoAlbum;
  let attached=0;
  const proposed=slot.stageSave(()=>({...garden,extensions:{photoAlbum:photo}}),commit=>{
    attached++;garden.extensions={photoAlbum:photo};return commit();
  });
  garden.farm.coins=83;
  worker.finish(1);await Promise.resolve();
  assert.equal(attached,1);assert.equal(storage.getItem(SAVE_KEY),null);
  worker.finish(0);
  assert.equal((await ordinary).revision,1);
  assert.equal((await proposed).revision,2);
  assert.equal(worker.requests.length,2);
  assert.deepEqual(slot.load().data,garden);
});

test('optional snapshots that become invalid or oversized leave the live garden and local slot intact',async()=>{
  for(const change of [g=>{g.farm.coins=-1;},g=>{g.extensions={memo:'초'.repeat(400000)};}]){
    const storage=new MemoryStorage(),worker=controlledSaveWorker(),garden=game();
    const slot=createSaveSlot({storage,withLock:work=>work(),makeWorker:()=>worker});
    const initial=slot.save(garden);worker.finish(0);await initial;
    const head=storage.getItem(SAVE_KEY);
    let accepted=false;
    const proposed=slot.stageSave(()=>garden,commit=>{accepted=true;return commit();});
    change(garden);worker.finish(1);
    assert.ok(['invalid','too-large'].includes((await proposed).status));
    assert.equal(accepted,false);assert.equal(storage.getItem(SAVE_KEY),head);
    const retry=slot.save(game());worker.finish(2);assert.equal((await retry).revision,2);
  }
});

test('a validated photo remains exportable after a stale write, while proposals from a reloaded garden expire',async()=>{
  const {storage,slot:otherSlot}=environment(),worker=controlledSaveWorker();
  const current=createSaveSlot({storage,withLock:work=>work(),makeWorker:()=>worker}),other=otherSlot();
  current.load();other.load();
  const photo=photoGarden('square');let attached=false;
  const staged=current.stageSave(()=>photo,commit=>{attached=true;return commit();});
  await other.save(game());worker.finish(0);
  assert.equal((await staged).status,'conflict');assert.equal(attached,true);
  assert.equal(exportGame(photo).ok,true);assert.equal(otherSlot().load().data.extensions,undefined);
  const old=current.stageSave(()=>photo,()=>{throw Error('discarded photo must not attach');});
  current.load();worker.finish(1);
  assert.equal((await old).status,'conflict');
});

test('a page exit or a failed worker finishes captured gardens without waiting for a worker reply',async()=>{
  for(const reason of ['pagehide','error','messageerror']){
    const storage=new MemoryStorage(),worker=controlledSaveWorker();
    const slot=createSaveSlot({storage,withLock:work=>work(),makeWorker:()=>worker}),garden=game();
    garden.farm.coins=15;const first=slot.save(garden);
    garden.farm.coins=18;
    if(reason!=='pagehide')worker['on'+reason]();
    const last=slot.save(garden,{immediate:reason==='pagehide'});
    garden.farm.coins=29;
    worker.finish(0); // A reply delivered by the retired worker cannot write again.
    assert.equal(worker.terminated,true);
    assert.equal((await first).revision,1);
    assert.equal((await last).revision,2);
    assert.equal(parseGameFile(storage.getItem(SAVE_KEY+'.backup')).data.farm.coins,15);
    assert.equal(slot.load().data.farm.coins,18);
  }
});

test('worker startup or dispatch failure falls back while a concurrent tab still wins the write lock',async()=>{
  for(const makeWorker of [()=>{throw Error('worker blocked');},()=>({postMessage(){throw Error('dispatch refused');},terminate(){}})]){
    const {storage,slot:otherSlot}=environment(),other=otherSlot(),local=createSaveSlot({storage,withLock:work=>work(),makeWorker});
    const garden=game();other.load();local.load();
    await other.save(garden);
    assert.equal((await local.save(garden)).status,'conflict');
    local.load();garden.farm.coins=53;
    assert.equal((await local.save(garden)).status,'saved');
    assert.equal(otherSlot().load().data.farm.coins,53);
  }
});

test('later saves preserve additional preferences and opaque extensions from the loaded file',async()=>{
  const {slot}=environment(), g=game(), active=slot();
  g.prefs.soundLevel=.6;g.extensions={album:{edition:1,plants:['pea']}};
  await active.save(g);
  const resumed=slot();resumed.load();
  const caller=game();caller.farm.coins++;caller.extensions={settings:{music:false}};
  await resumed.save(caller);
  const data=slot().load().data;
  assert.deepEqual(data.extensions,{...g.extensions,settings:{music:false}});
  assert.equal(data.prefs.soundLevel,.6);
});

test('pre-supply field notes migrate and a failed import retains the prior undo point',async()=>{
  const {slot,storage}=environment(), active=slot(), a=game();
  const legacy=JSON.parse(exportGame(a).text);
  delete legacy.fieldwork.supplies;
  delete legacy.fieldwork.places.meadow.springNursery;
  delete legacy.fieldwork.places.coast.tidePool;
  delete legacy.fieldwork.places.highland.alpineTerrace;
  const parsed=parseGameFile(JSON.stringify(legacy));
  assert.equal(parsed.status,'loaded');
  assert.deepEqual(parsed.data.fieldwork.supplies,{mulch:0,compost:0});
  await active.save(a);
  const b=game();b.farm.coins++;
  await active.importFile(exportGame(b).text,a);
  storage.failKey=SAVE_KEY;
  assert.equal((await active.importFile(exportGame(a).text,b)).status,'unavailable');
  assert.deepEqual(active.readBeforeImport().data,a);
  assert.deepEqual(slot().load().data,b);
});

test('the old six-species file gains only empty discovery slots and preserves its existing garden', async () => {
  const {slot,storage} = environment();
  const original = game();
  original.farm.coins = 103;
  original.farm.seeds.lavender = 29;
  original.journal.harvests.coast.tomato.early = 7;
  const modern = JSON.parse(exportGame(original).text);
  const legacy = structuredClone(modern);
  const added = ['lettuce','eggplant','corn'];
  delete legacy.farm.discoveries;
  for (const id of added) {
    delete legacy.farm.seeds[id];
    delete legacy.farm.harvests[id];
    for (const ledger of Object.values(legacy.journal.harvests)) delete ledger[id];
  }
  const oldText = JSON.stringify(legacy);
  storage.setItem(SAVE_KEY, oldText);
  const active = slot();
  const restored = active.load();
  assert.equal(restored.status,'loaded');
  assert.deepEqual(restored.data,original);
  for (const id of added) {
    assert.equal(restored.data.farm.discoveries[id],false);
    assert.equal(restored.data.farm.seeds[id],0);
    assert.equal(restored.data.farm.harvests[id],0);
    assert.deepEqual(restored.data.journal.harvests.highland[id],{standard:0,early:0});
  }
  await active.save(restored.data);
  assert.equal(storage.getItem(SAVE_KEY+'.backup'),oldText);
  for (const damage of [
    obj => { delete obj.farm.seeds.corn; },
    obj => { delete obj.farm.discoveries.lettuce; },
    obj => { delete obj.journal.harvests.coast.eggplant; },
    obj => { delete obj.farm.seeds.carrot; },
  ]) {
    const broken = structuredClone(modern);
    damage(broken);
    assert.equal(parseGameFile(JSON.stringify(broken)).status,'invalid');
  }
  const mixed = structuredClone(legacy);
  mixed.farm.harvests.corn = 0;
  assert.equal(parseGameFile(JSON.stringify(mixed)).status,'invalid');
});

test('pre-greenhouse regions restore as open beds and malformed greenhouse indices cannot import', () => {
  const data = game();
  const raw = JSON.parse(exportGame(data).text);
  for (const region of Object.values(raw.farm.regions)) delete region.greenhouseBed;
  const migrated = parseGameFile(JSON.stringify(raw));
  assert.equal(migrated.status,'loaded');
  assert.deepEqual(migrated.data,data);
  assert.equal(migrated.data.farm.regions.coast.greenhouseBed,null);
  data.farm.regions.coast.greenhouseBed = 2;
  assert.equal(parseGameFile(exportGame(data).text).data.farm.regions.coast.greenhouseBed,2);
  for (const invalid of [4,-1,1.5,'2',false]) {
    raw.farm.regions.coast.greenhouseBed = invalid;
    assert.equal(parseGameFile(JSON.stringify(raw)).status,'invalid');
  }
});

test('an existing garden opens the newly mapped orchard without losing visits', () => {
  const gameBefore = game();
  gameBefore.fieldwork.places.meadow.cottage.seen = true;
  const exported = JSON.parse(exportGame(gameBefore).text);
  for (const places of Object.values(exported.fieldwork.places)) delete places.orchard;
  const restored = parseGameFile(JSON.stringify(exported));
  assert.equal(restored.status,'loaded');
  assert.deepEqual(restored.data.fieldwork,gameBefore.fieldwork);
});

// Captures from the garden camera stay inside the photo journal's storage budget.
const sampleImage=file=>'data:image/jpeg;base64,'+readFileSync(new URL('./fixtures/album/'+file+'.jpg',import.meta.url)).toString('base64');
const photoGarden=(...files)=>{
  const g=game();g.extensions={photoAlbum:{version:1,revision:files.length,entries:files.map((f,i)=>({id:i+1,note:'텃밭',image:sampleImage(f)}))}};
  return g;
};
const keysOf=store=>[...store.records.keys()].filter(k=>k.startsWith(SAVE_KEY+'.photo'));

test('undo presence avoids photo reads, while previews verify current images and keep a portable copy',async()=>{
  const {slot,storage}=environment(),active=slot(),original=photoGarden('square'),other=game();
  const undo=SAVE_KEY+'.before-import';
  assert.equal(active.hasBeforeImport(),false);
  await active.importFile(exportGame(other).text,original);
  const read=storage.getItem.bind(storage),reads=[];
  storage.getItem=key=>{reads.push(key);return read(key);};
  assert.equal(active.hasBeforeImport(),true);
  assert.deepEqual(reads,[undo]);
  const preview=active.readBeforeImport();
  assert.equal(JSON.parse(preview.text).format,'namsae.garden');
  assert.deepEqual(parseGameFile(preview.text).data,original);
  const ref=JSON.parse(read(undo)).photoRefs[0][1];
  storage.removeItem(SAVE_KEY+'.photo.'+ref);
  assert.equal(active.readBeforeImport().recoveredPhoto,true);
  storage.removeItem(SAVE_KEY+'.photo-copy.'+ref);
  const records=new Map(storage.records);
  assert.equal(active.hasBeforeImport(),true);
  assert.equal(active.readBeforeImport().status,'invalid');
  assert.equal((await active.restoreBeforeImport(other)).status,'invalid');
  assert.deepEqual(storage.records,records);
  const portable=exportGame(original).text;
  storage.setItem(undo,portable);
  assert.equal(active.readBeforeImport().text,portable);
  storage.removeItem(undo);
  assert.equal(active.hasBeforeImport(),false);
  assert.equal((await active.restoreBeforeImport(other)).status,'empty');
});

test('images stay immutable across autosaves, duplicate photos and note edits, while exported files hydrate every byte',async()=>{
  const {slot,storage}=environment(),g=photoGarden('wide','wide','square'),s=slot(),original=structuredClone(g);
  await s.save(g);
  assert.equal(keysOf(storage).length,4);
  const m=JSON.parse(storage.getItem(SAVE_KEY));assert.equal(m.format,'namsae.garden.local');assert.equal(m.photoRefs[0][1],m.photoRefs[1][1]);assert.equal(parseGameFile(JSON.stringify(m)).status,'unsupported');
  const cut=storage.writes.length;
  for(let i=0;i<14;i++){g.farm.elapsed++;if(i===4)g.extensions.photoAlbum.entries[0].note='비 온 뒤';await s.save(g);}
  const writes=storage.writes.slice(cut);assert.ok(writes.every(w=>w.key===SAVE_KEY||w.key===SAVE_KEY+'.backup'));
  assert.ok(writes.every(w=>w.bytes<Buffer.byteLength(exportGame(g).text)/2));
  const saved=slot().load();assert.equal(saved.status,'loaded');assert.deepEqual(saved.data,g);
  assert.deepEqual(parseGameFile(exportGame(saved.data).text).data,g);assert.equal(g.extensions.photoAlbum.entries[1].image,original.extensions.photoAlbum.entries[1].image);
  const foreign=environment().slot();assert.equal((await foreign.importFile(exportGame(saved.data).text)).status,'imported');assert.deepEqual(foreign.load().data,g);
});

test('one damaged image restores from its twin, and a missing new image in both copies recovers the earlier full garden',async()=>{
  const {slot,storage}=environment(),s=slot(),old=photoGarden('wide');await s.save(old);
  const current=photoGarden('wide','square');current.farm.coins+=5;await s.save(current);
  const raw=storage.getItem(SAVE_KEY),ref=JSON.parse(raw).photoRefs[1][1],body=SAVE_KEY+'.photo.'+ref,mirror=SAVE_KEY+'.photo-copy.'+ref;
  storage.setItem(body,sampleImage('portrait'));
  const healed=slot();assert.equal(healed.load().status,'recovered');assert.deepEqual(healed.load().data,current);
  assert.ok((await healed.save(current)).ok);assert.equal(storage.getItem(body),current.extensions.photoAlbum.entries[1].image);
  // Make the backup refer to only the first photo. The current head retains both.
  await healed.save(old);await healed.save(current);
  storage.removeItem(body);storage.removeItem(mirror);
  const restored=slot(),fallback=restored.load();assert.equal(fallback.status,'recovered');assert.deepEqual(fallback.data,old);
  assert.ok((await restored.save(fallback.data)).ok);assert.equal(JSON.parse(storage.getItem(SAVE_KEY+'.damaged')).photoRefs.length,2);
});

test('quota failure and racing writers leave both committed heads, the import undo point and their image bytes untouched',async()=>{
  const {slot,storage}=environment(),s=slot(),g=photoGarden('wide'),second=photoGarden('square'),third=photoGarden('portrait');
  await s.save(g);await s.save(g);await s.importFile(exportGame(second).text,g);
  const prior=new Map(storage.records);storage.failKey=SAVE_KEY;
  assert.equal((await s.importFile(exportGame(third).text,second)).status,'unavailable');assert.deepEqual(storage.records,prior);
  assert.deepEqual(s.readBeforeImport().data,g);assert.deepEqual(slot().load().data,second);
  storage.failKey='';const other=slot();other.load();await s.save(third);const after=new Map(storage.records);
  assert.equal((await other.save(g)).status,'conflict');assert.deepEqual(storage.records,after);
  assert.ok((await s.restoreBeforeImport(third)).ok);assert.deepEqual(slot().load().data,g);assert.deepEqual(s.readBeforeImport().data,third);
});

test('garbage collection retains current, backup and undo originals, tolerates interrupted staging, and protects future schemes',async()=>{
  const {slot,storage}=environment(),s=slot(),a=photoGarden('wide'),b=photoGarden('square');
  const full=exportGame(a).text;storage.setItem(SAVE_KEY,full);assert.deepEqual(s.load().data,a);await s.save(a);assert.equal(storage.getItem(SAVE_KEY+'.backup'),full);
  await s.importFile(exportGame(b).text,a);const refs=keysOf(storage);assert.equal(refs.length,4);
  for(let i=0;i<14;i++)await s.save(b);
  assert.deepEqual(keysOf(storage).sort(),refs.sort());assert.deepEqual(s.readBeforeImport().data,a);
  await s.importFile(exportGame(b).text,b);await s.save(b);
  assert.equal(keysOf(storage).length,2);
  const orphan=SAVE_KEY+'.photo.zzz-1n-22';storage.setItem(orphan,'interrupted staging');const resume=slot();resume.load();await resume.save(b);assert.equal(storage.getItem(orphan),null);
  const future=JSON.stringify({format:'namsae.garden.local',version:10,unrecognized:[orphan]});storage.setItem(SAVE_KEY,future);storage.setItem(orphan,'future asset');
  const locked=slot();assert.equal(locked.load().status,'unsupported');assert.equal((await locked.save(a)).status,'unsupported');assert.equal(storage.getItem(orphan),'future asset');assert.equal(storage.getItem(SAVE_KEY),future);
});

test('a truncated archived primary pins its existing assets while photos made and removed after recovery can still be collected',async()=>{
  const {slot,storage}=environment(),initial=slot(),a=photoGarden('wide'),b=photoGarden('square');
  await initial.save(a);await initial.save(a);const pinned=keysOf(storage);storage.setItem(SAVE_KEY,'{"format":"namsae.garden.local",');
  const recovered=slot();assert.equal(recovered.load().status,'recovered');assert.ok((await recovered.save(a)).ok);
  await recovered.save(b);assert.equal(keysOf(storage).length,4);await recovered.save(a);
  for(let i=0;i<13;i++)await recovered.save(a);
  assert.deepEqual(keysOf(storage).sort(),pinned.sort());assert.equal(storage.getItem(SAVE_KEY+'.damaged'),'{"format":"namsae.garden.local",');
});

test('interrupted creation of an image twin never publishes a missing asset, and a retry can finish',async()=>{
  const {slot,storage}=environment(),ready=slot(),g=game(),withPhoto=photoGarden('wide');
  await ready.save(g);const previous=new Map(storage.records),native=storage.setItem.bind(storage);
  storage.setItem=(k,v)=>{if(k.startsWith(SAVE_KEY+'.photo-copy.'))throw Error('quota during mirror creation');native(k,v);};
  assert.equal((await ready.save(withPhoto)).status,'unavailable');assert.deepEqual(storage.records,previous);
  storage.setItem=native;assert.equal((await ready.save(withPhoto)).status,'saved');assert.deepEqual(slot().load().data,withPhoto);
});

const departures=storage=>[...storage.records.keys()].filter(key=>key.startsWith(SAVE_KEY+'.departure.'));

test('a discarded ordinary page restores its last changes under the normal lock before the first action',async()=>{
  const {storage,slot}=environment(),owner=slot(),oldTab=slot(),garden=photoGarden('wide');
  oldTab.load();garden.farm.coins=12;await owner.save(garden);
  const previous=storage.getItem(SAVE_KEY);
  storage.setItem(SAVE_KEY+'.before-import',previous);
  garden.farm.coins=225;owner.stageDeparture(garden);
  assert.equal(departures(storage).length,1);
  assert.equal(storage.getItem(SAVE_KEY),previous);
  assert.equal((await oldTab.save(garden)).status,'conflict');
  const returned=slot(),restored=await returned.openAfterDeparture();
  assert.equal(restored.data.farm.coins,225);assert.equal(restored.revision,2);
  assert.deepEqual(restored.data.extensions.photoAlbum,garden.extensions.photoAlbum);
  assert.equal(storage.getItem(SAVE_KEY+'.backup'),previous);
  assert.equal(storage.getItem(SAVE_KEY+'.before-import'),previous);
  assert.deepEqual(departures(storage),[]);
  restored.data.farm.coins=226;assert.equal((await returned.save(restored.data)).revision,3);
  assert.equal((await slot().openAfterDeparture()).data.farm.coins,226);
});

test('other tabs on the same head cannot overwrite a departed writer with an ordinary save or import',async()=>{
  for(const method of ['save','import']){
    const {storage,slot}=environment(),owner=slot(),other=slot(),garden=game();
    await owner.save(garden);other.load();garden.farm.coins=225;owner.stageDeparture(garden);
    const protectedKeys=[SAVE_KEY,SAVE_KEY+'.backup',SAVE_KEY+'.before-import'];
    const before=protectedKeys.map(k=>storage.getItem(k));garden.farm.coins=315;
    const lost=method==='save'?await other.save(garden):await other.importFile(exportGame(garden).text);
    assert.equal(lost.status,'conflict');
    assert.deepEqual(protectedKeys.map(k=>storage.getItem(k)),before);
    const restored=await slot().openAfterDeparture();assert.equal(restored.data.farm.coins,225);
    assert.equal(storage.getItem(SAVE_KEY+'.before-import'),before[2]);assert.deepEqual(departures(storage),[]);
  }
});

test('a departure cannot roll back a newer published head or an import backup',async()=>{
  const {storage,slot}=environment(),owner=slot(),garden=game();await owner.save(garden);
  const initial=storage.getItem(SAVE_KEY);garden.farm.coins=225;owner.stageDeparture(garden);
  const external=JSON.parse(initial);external.revision++;external.farm.coins=409;
  storage.setItem(SAVE_KEY,JSON.stringify(external));storage.setItem(SAVE_KEY+'.before-import',initial);
  const fresh=await slot().openAfterDeparture();assert.equal(fresh.data.farm.coins,409);
  assert.equal(storage.getItem(SAVE_KEY+'.before-import'),initial);assert.deepEqual(departures(storage),[]);
  owner.resumePage();owner.stageDeparture(garden);assert.deepEqual(departures(storage),[]);
});

test('a staged page supersedes its own pending worker while preserving the previous shared head',async()=>{
  const storage=new MemoryStorage(),worker=controlledSaveWorker(),garden=game();
  const owner=createSaveSlot({storage,withLock:work=>work(),makeWorker:()=>worker});
  await owner.save(garden,{immediate:true});const previous=storage.getItem(SAVE_KEY);
  garden.farm.coins=24;const older=owner.save(garden);
  garden.farm.coins=91;owner.stageDeparture(garden);const latest=owner.save(garden,{immediate:true});
  assert.ok((await older).ok);assert.ok((await latest).ok);
  assert.deepEqual(departures(storage),[]);assert.equal(storage.getItem(SAVE_KEY+'.backup'),previous);
  assert.equal(owner.load().data.farm.coins,91);assert.equal(owner.load().revision,2);
});

test('corrupted and quota-limited departure records cannot replace a valid head or import backup',async()=>{
  const {storage,slot}=environment(),owner=slot(),garden=game();
  garden.extensions={future:{version:9,plants:['pea']}};await owner.save(garden);delete garden.extensions;
  const before=storage.getItem(SAVE_KEY);
  storage.setItem(SAVE_KEY+'.before-import',before);storage.setItem(SAVE_KEY+'.departure.bad','{');
  storage.setItem(SAVE_KEY+'.departure-owner',SAVE_KEY+'.departure.invalid');
  storage.setItem(SAVE_KEY+'.departure.invalid',JSON.stringify({head:before,snapshot:'{}'}));
  assert.equal(owner.check().status,'loaded');
  assert.equal((await slot().openAfterDeparture()).revision,1);assert.deepEqual(departures(storage),[]);
  garden.farm.coins=442;owner.stageDeparture(garden);storage.failKey=SAVE_KEY;
  const limited=await slot().openAfterDeparture();
  assert.equal(limited.status,'recovered');assert.equal(limited.data.farm.coins,442);
  assert.deepEqual(limited.data.extensions.future,{version:9,plants:['pea']});
  assert.equal(departures(storage).length,1);assert.equal(storage.getItem(SAVE_KEY),before);
  assert.equal(storage.getItem(SAVE_KEY+'.before-import'),before);
  storage.failKey='';const next=await slot().openAfterDeparture();
  assert.equal(next.revision,2);assert.equal(next.data.farm.coins,442);assert.deepEqual(departures(storage),[]);
});

test('returning from the back-forward cache can keep playing and stages only its newest departure',async()=>{
  const {storage,slot}=environment(),owner=slot(),garden=game();await owner.save(garden);
  garden.farm.coins=140;owner.stageDeparture(garden);const first=departures(storage);
  owner.resumePage();garden.farm.coins=230;owner.stageDeparture(garden);assert.deepEqual(departures(storage),first);
  owner.resumePage();garden.farm.coins=321;await owner.save(garden);
  assert.equal((await slot().openAfterDeparture()).data.farm.coins,321);
  assert.deepEqual(departures(storage),[]);
});

test('quota refusing the exit record leaves both protected heads intact and the ordinary hide writer usable',async()=>{
  const {storage,slot}=environment(),owner=slot(),garden=game();
  await owner.save(garden);const head=storage.getItem(SAVE_KEY);
  storage.setItem(SAVE_KEY+'.before-import',head);const set=storage.setItem.bind(storage);
  storage.setItem=(k,v)=>{if(k.startsWith(SAVE_KEY+'.departure.'))throw Error('Storage full');set(k,v);};
  garden.farm.coins=74;owner.stageDeparture(garden);
  assert.deepEqual(departures(storage),[]);assert.equal(storage.getItem(SAVE_KEY),head);
  assert.equal(storage.getItem(SAVE_KEY+'.before-import'),head);
  assert.equal((await owner.save(garden,{immediate:true})).status,'saved');
  assert.equal(slot().load().data.farm.coins,74);
});

test('a recovered departure remains writable in the same tab after storage space returns',async()=>{
  const {storage,slot}=environment(),owner=slot(),garden=game();
  await owner.save(garden);
  const previous=storage.getItem(SAVE_KEY);
  garden.farm.coins=38;
  garden.extensions={fieldNote:{version:3,title:'가을에 심은 완두'}};
  owner.stageDeparture(garden);
  storage.failKey=SAVE_KEY;
  const recovery=slot(),restored=await recovery.openAfterDeparture();
  assert.equal(restored.status,'recovered');
  assert.equal(restored.data.farm.coins,38);
  const competing=slot();
  competing.load();
  assert.equal((await competing.save(garden)).status,'conflict');
  storage.failKey='';
  delete restored.data.extensions;
  restored.data.farm.coins=48;
  const saved=await recovery.save(restored.data);
  assert.equal(saved.status,'saved');
  assert.deepEqual(departures(storage),[]);
  assert.equal(storage.getItem(SAVE_KEY+'.backup'),previous);
  const reopened=await slot().openAfterDeparture();
  assert.equal(reopened.data.farm.coins,48);
  assert.deepEqual(reopened.data.extensions.fieldNote,garden.extensions.fieldNote);
  assert.equal((await competing.save(garden)).status,'conflict');
});

test('two tabs recovering during a quota failure cannot overwrite a newer staged departure',async()=>{
  const {storage,slot}=environment(),owner=slot(),garden=game();
  await owner.save(garden);
  garden.farm.coins=38;owner.stageDeparture(garden);
  storage.failKey=SAVE_KEY;
  const first=slot(),second=slot();
  const a=await first.openAfterDeparture(),b=await second.openAfterDeparture();
  assert.equal(a.status,'recovered');assert.equal(b.status,'recovered');
  a.data.farm.coins=48;
  first.stageDeparture(a.data);
  storage.failKey='';
  b.data.farm.coins=58;
  assert.equal((await second.save(b.data)).status,'conflict');
  assert.equal((await slot().openAfterDeparture()).data.farm.coins,48);
});

test('a recovered departure supplies the import undo point before the next ordinary save',async()=>{
  const {storage,slot}=environment(),owner=slot(),garden=game();
  await owner.save(garden);
  garden.farm.coins=38;
  owner.stageDeparture(garden);
  storage.failKey=SAVE_KEY;
  const recovered=slot();
  assert.equal((await recovered.openAfterDeparture()).data.farm.coins,38);
  storage.failKey='';
  const other=game();other.farm.coins=90;
  assert.equal((await recovered.importFile(exportGame(other).text)).status,'imported');
  assert.deepEqual(recovered.readBeforeImport().data,garden);
  assert.equal(slot().load().data.farm.coins,90);
});

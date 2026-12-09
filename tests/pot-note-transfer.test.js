import test from 'node:test';
import assert from 'node:assert/strict';
import {POT_NOTES_MAX_BYTES,exportPotNotes,mergePotNotes} from '../src/botanical/pot-note-transfer.js';
import {potNotePrefix,readPotNotes} from '../src/botanical/pot-note-store.js';

const prefix=potNotePrefix('basil');
const first={id:'12345.0-4294967295',at:12345,pot:'부엌 창가',soil:'dry',poured:180,drained:0};
const second={...first,id:'12345.24-86',soil:'moist',poured:0,drained:null};
const third={...first,id:'12346.0-0',at:12346,drained:213};
const packet=(notes,species='basil')=>JSON.stringify({format:'namsae.pot-notes',version:1,species,notes});
const local=({id,...note})=>JSON.stringify(note);
function store(entries=[]){
  const data=new Map(entries);
  return {data,get length(){return data.size;},key:i=>[...data.keys()][i]??null,
    getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
}

test('two same-time observations keep their identities and measured versus unknown drainage across devices',()=>{
  const source=store([
    [prefix+first.id,JSON.stringify({...JSON.parse(local(first)),privateComment:'do not export'})],
    [prefix+second.id,local(second)],[prefix+third.id,local(third)],[prefix+'invalid','{'],
    [prefix+'not-an-id',local(first)],[potNotePrefix('mint')+first.id,local(first)],['namsae.garden.v1','private garden']
  ]);
  const text=exportPotNotes(source,'basil'),file=JSON.parse(text);
  assert.deepEqual(file,{format:'namsae.pot-notes',version:1,species:'basil',notes:[third,first,second]});
  const other=store([[prefix+second.id,local(second)],['namsae.garden.v1','my garden']]);
  assert.deepEqual(mergePotNotes(other,'basil',text),{added:2,duplicate:1,conflicts:0,remaining:0});
  assert.deepEqual(readPotNotes(other,'basil').entries.map(n=>n.drained),[213,0,null]);
  assert.equal(other.getItem('namsae.garden.v1'),'my garden');
  assert.equal(exportPotNotes(other,'basil'),text);
  assert.deepEqual(mergePotNotes(other,'basil',text),{added:0,duplicate:3,conflicts:0,remaining:0});
});

test('different observations under one ID never overwrite a local record or pick a winner by file order',()=>{
  const a={...first,drained:null},b={...third,poured:1};
  const storage=store([[prefix+first.id,local(first)],[prefix+second.id,'{damaged']]);
  const results=mergePotNotes(storage,'basil',packet([first,a,second,b,third]));
  assert.deepEqual(results,{added:0,duplicate:1,conflicts:4,remaining:0});
  assert.equal(storage.getItem(prefix+first.id),local(first));assert.equal(storage.getItem(prefix+second.id),'{damaged');
  assert.equal(storage.getItem(prefix+third.id),null);
  assert.deepEqual(mergePotNotes(storage,'basil',packet([third,third])),{added:1,duplicate:1,conflicts:0,remaining:0});
});

test('a damaged last row, foreign file or wrong plant is rejected before any write',()=>{
  const storage=store();
  for(const note of [
    {...second,id:'12345.4294967296-0'},{...second,id:'12345.12-6/mint'},{...second,at:12},
    {...second,drained:-1},{...second,soil:['moist']},{...second,poured:2.5},{...second,extra:'unexpected'},null
  ])assert.throws(()=>mergePotNotes(storage,'basil',packet([first,note])),/2번째.*손상/);
  assert.throws(()=>mergePotNotes(storage,'basil',packet([first],'mint')),/다른 식물/);
  assert.throws(()=>mergePotNotes(storage,'basil',JSON.stringify({format:'namsae.pot-notes',version:2})),/지원하지/);
  assert.throws(()=>mergePotNotes(storage,'basil','{"version":1'),/JSON/);
  assert.throws(()=>mergePotNotes(storage,'basil','{}'),/지원하지/);
  assert.equal(storage.length,0);
});

test('a full device reports the committed rows and can finish the identical file on retry',()=>{
  const storage=store(),write=storage.setItem;
  const text=packet([first,first,second,third]);
  storage.setItem=(key,value)=>{if(key===prefix+second.id)throw new Error('quota');write(key,value);};
  assert.deepEqual(mergePotNotes(storage,'basil',text),{added:1,duplicate:1,conflicts:0,remaining:2});
  assert.equal(storage.length,1);
  storage.setItem=write;
  assert.deepEqual(mergePotNotes(storage,'basil',text),{added:2,duplicate:2,conflicts:0,remaining:0});
  assert.equal(storage.length,3);
  storage.getItem=()=>{throw new Error('access denied');};
  assert.deepEqual(mergePotNotes(storage,'basil',text),{added:0,duplicate:0,conflicts:0,remaining:4});
  assert.throws(()=>exportPotNotes(storage,'basil'),/저장공간/);
});

test('both UTF-8 bytes and observation count are bounded before application',()=>{
  const storage=store(),overBytes=JSON.stringify('물'.repeat(Math.ceil(POT_NOTES_MAX_BYTES/3)));
  assert.ok(overBytes.length<POT_NOTES_MAX_BYTES);
  assert.throws(()=>mergePotNotes(storage,'basil',overBytes),/1 MiB/);
  assert.throws(()=>mergePotNotes(storage,'basil',packet(Array(5001).fill(first))),/5,000건/);
  assert.equal(storage.length,0);
});

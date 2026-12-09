import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,advanceFarm,plant,water,travel,harvest,DAY_SECONDS} from '../src/farm.js';
import {restoreBorders,harvestWithBorder} from '../src/flower-borders.js';
import {tendTrellis} from '../src/trellis.js';
import {restoreTransplant,liftSeedling} from '../src/transplant.js';
import {careSelection,applyPlantCare,previewPlantCare,forecastPlantCare} from '../src/plant-care.js';
import {emptyPlantCare} from '../src/plant-care-state.js';
import {restoreCultivarTrial,serializeCultivarTrial,registerTrialPlant,observeTrial,prepareTrialWork,recordTrialWork,clearTrialSlot,archiveTrialPair,removeTrialPage,TRIAL_PAGE_LIMIT} from '../src/cultivar-trial.js';
const fresh=()=>{const farm=createFarm();return {farm,t:restoreCultivarTrial(null,farm)};};

test('two living trial markers count only their own successful precision root or surface waterings',()=>{
  const g=fresh(),{farm,t}=g,ctx={farm,trial:t},a='bed/meadow/0/0',b='bed/meadow/0/1',row=farm.regions.meadow.beds[0];
  row[0].moisture=.12;row[1].moisture=.82;farm.plantCare=emptyPlantCare();farm.plantCare.xp=6;
  assert.ok(register(g,'A',0,0).ok);assert.ok(register(g,'B',0,1).ok);
  const group=careSelection(ctx,a,2,[a,b]),saved=structuredClone(t);
  const options={scope:'needed'},quote=previewPlantCare(ctx,group,'water',1,options);
  assert.ok(quote.ok);assert.ok(forecastPlantCare(ctx,group,'water',1,options).ok);assert.deepEqual(t,saved);
  const stale=prepareTrialWork(t,farm,{kind:'careWater',regionId:'meadow',b:0,c:0});
  assert.equal(recordTrialWork(t,farm,stale,quote),false);
  const watered=applyPlantCare(ctx,group,'water',1,quote.token,options);
  assert.ok(watered.ok);
  assert.equal(row[0].moisture,.26);assert.equal(t.slots.A.maxMoisture,.26);assert.equal(t.slots.A.waters,1);
  assert.equal(row[1].moisture,.82);assert.equal(t.slots.B.waters,0);
  assert.equal(recordTrialWork(t,farm,stale,watered),false);
  assert.equal(applyPlantCare(ctx,group,'water',1,quote.token,options).ok,false);
  const atRoot=row[1].moisture;assert.ok(applyPlantCare(ctx,b,'sprinkle',2).ok);
  assert.equal(row[1].moisture,atRoot);assert.equal(t.slots.B.waters,1);assert.equal(t.slots.A.waters,1);
  advanceFarm(farm,15);observeTrial(t,farm);
  assert.equal(t.slots.B.waters,1);assert.equal(t.slots.B.moisture,row[1].moisture);
  assert.deepEqual(restoreCultivarTrial(JSON.parse(JSON.stringify(t)),farm),t);
});
const register=(g,key,b,c)=>registerTrialPlant(g.t,g.farm,key,b,c,g.t.revision,g.farm.regionId);
const pre=(g,kind,b,c)=>prepareTrialWork(g.t,g.farm,{kind,b,c,regionId:g.farm.regionId});

test('slots select two physical plants without changing the farm, permit the same cultivar in another location, and reject duplicate/occupied/stale registrations',()=>{
  const g=fresh(),{farm,t}=g,initial=structuredClone(farm);
  assert.ok(register(g,'A',0,0).ok);assert.equal(register(g,'B',0,0).ok,false);assert.equal(register(g,'A',1,1).ok,false);
  assert.equal(register(g,'B',0,5).ok,false);assert.equal(registerTrialPlant(t,farm,'B',0,1,0,'meadow').ok,false);assert.deepEqual(farm,initial);
  travel(farm,'coast');assert.ok(plant(farm,0,0,'carrot').ok);const after=structuredClone(farm);
  assert.ok(register(g,'B',0,0).ok);assert.deepEqual(farm,after);assert.equal(t.slots.A.cropId,t.slots.B.cropId);assert.notEqual(t.slots.A.regionId,t.slots.B.regionId);
  assert.equal(registerTrialPlant(t,farm,'Z',0,2,t.revision).ok,false);assert.equal(registerTrialPlant(t,farm,'A',0,0,t.revision,'highland').ok,false);
});

test('registration during fruiting leaves earlier stages unknown; long sleep gives every newly crossed stage the actual observation window',()=>{
  const g=fresh(),{farm,t}=g;assert.ok(register(g,'A',0,1).ok);
  assert.deepEqual(t.slots.A.stages,[null,null,{from:null,to:0},null]);
  assert.ok(plant(farm,0,5,'carrot','early').ok);assert.ok(register(g,'B',0,5).ok);water(farm,0,5);observeTrial(t,farm);advanceFarm(farm,2);observeTrial(t,farm);
  const start=t.slots.B.lastAt,oldGrowth=t.slots.B.growth,oldMin=t.slots.B.minMoisture;
  assert.ok(oldGrowth<.2);travel(farm,'highland');advanceFarm(farm,DAY_SECONDS*5);observeTrial(t,farm);
  const b=t.slots.B;assert.equal(b.growth,1);assert.equal(b.startGrowth,0);
  assert.deepEqual(b.stages,[{from:null,to:0},...Array.from({length:3},()=>({from:start,to:farm.elapsed}))]);
  assert.equal(b.minMoisture,Math.min(oldMin,farm.regions.meadow.beds[0][5].moisture));
  assert.equal(b.maxMoisture,1);assert.equal(b.waters,0);assert.equal(b.lastAt,farm.elapsed);
  assert.deepEqual(t.slots.A.stages[3],{from:2,to:farm.elapsed});assert.deepEqual(restoreCultivarTrial(JSON.parse(JSON.stringify(t)),farm),t);
});

test('only a successful manual operation on the registered plant counts; water and actual crop quantities are credited once across restored tokens',()=>{
  const g=fresh(),{farm,t}=g;register(g,'A',0,0);const token=pre(g,'water',0,0);
  assert.equal(recordTrialWork(t,farm,token,{ok:true}),false);
  const actual=water(farm,0,0);assert.ok(recordTrialWork(t,farm,token,actual));assert.equal(t.slots.A.waters,1);assert.equal(t.slots.A.maxMoisture,1);
  const reloaded=restoreCultivarTrial(structuredClone(t),farm);assert.equal(recordTrialWork(reloaded,farm,structuredClone(token),actual),false);
  const wet=pre(g,'water',0,0);assert.equal(recordTrialWork(t,farm,wet,water(farm,0,0)),false);
  assert.equal(pre(g,'water',0,1),null);const ht=pre(g,'harvest',0,0),borders=restoreBorders(null,farm),r=harvestWithBorder(borders,farm,0,0);
  assert.ok(recordTrialWork(t,farm,ht,r));assert.deepEqual(t.slots.A.end,{kind:'harvest',from:farm.elapsed,to:farm.elapsed,quantity:r.quantity});
  assert.equal(recordTrialWork(t,farm,ht,r),false);assert.equal(t.slots.A.waters,1);
  const earlier=structuredClone(t.slots.A);plant(farm,0,0,'pea');observeTrial(t,farm);assert.deepEqual(t.slots.A,earlier);
  assert.ok(register(g,'B',0,0).ok);assert.notEqual(t.slots.B.id,t.slots.A.id);
});

test('lift, silent disappearance and reseeding the same cultivar end the original comparison without guessing a harvest or a wilt duration',()=>{
  const g=fresh(),{farm,t}=g;plant(farm,0,5,'pea');register(g,'A',0,5);const held=restoreTransplant(null),borders=restoreBorders(null,farm);
  const lift=pre(g,'lift',0,5);const moved=liftSeedling(held,farm,borders,0,5);assert.ok(moved.ok);assert.ok(recordTrialWork(t,farm,lift,moved));assert.equal(t.slots.A.end.kind,'lift');
  assert.ok(register(g,'B',0,0).ok);const was=t.slots.B.lastAt;advanceFarm(farm,10);assert.ok(harvest(farm,0,0).ok);assert.ok(plant(farm,0,0,'carrot').ok);observeTrial(t,farm);
  assert.deepEqual(t.slots.B.end,{kind:'replaced',from:was,to:10,quantity:null});
  clearTrialSlot(t,'B',t.revision);register(g,'B',1,1);const previous=t.slots.B.lastAt;advanceFarm(farm,6);harvest(farm,1,1);observeTrial(t,farm);
  assert.deepEqual(t.slots.B.end,{kind:'empty',from:previous,to:farm.elapsed,quantity:null});
  assert.equal(t.slots.A.end.quantity,null);
});

test('a trained vine records the actual two fruits, independent of the ordinary one-plant harvest counter',()=>{
  const g=fresh(),{farm,t}=g;register(g,'A',1,0);
  assert.ok(tendTrellis(farm,1,0,'install').ok);assert.ok(tendTrellis(farm,1,0,'train').ok);water(farm,1,0);
  advanceFarm(farm,DAY_SECONDS);observeTrial(t,farm);const token=pre(g,'harvest',1,0);
  const r=harvestWithBorder(restoreBorders(null,farm),farm,1,0);assert.equal(r.quantity,2);assert.equal(farm.harvests.tomato,1);
  assert.ok(recordTrialWork(t,farm,token,r));assert.equal(t.slots.A.end.quantity,2);
});

test('six archives are explicit immutable snapshots; excess pages, stale deletion and slot reuse retain both current plants',()=>{
  const g=fresh(),{farm,t}=g,original=structuredClone(farm);const first=register(g,'A',0,0),receipt=pre(g,'water',0,0);
  assert.equal(archiveTrialPair(t,farm,t.revision).ok,false);
  const rev=t.revision;register(g,'B',1,1);assert.equal(clearTrialSlot(t,'A',rev).ok,false);
  for(let i=0;i<TRIAL_PAGE_LIMIT;i++){
    if(i){register(g,'A',0,0);register(g,'B',1,1);}
    const expected=t.revision,r=archiveTrialPair(t,farm,expected);assert.ok(r.ok);assert.equal(archiveTrialPair(t,farm,expected).ok,false);
  }
  assert.deepEqual(t.slots,{A:null,B:null});assert.equal(t.pages.length,6);const last=t.pages.at(-1);assert.equal(last.slots.A.id,first.id);assert.equal(last.slots.A.end.kind,'archived');
  register(g,'A',0,0);register(g,'B',1,1);const before=structuredClone(t),old=t.revision;
  assert.equal(archiveTrialPair(t,farm,t.revision).ok,false);assert.deepEqual(t,before);assert.equal(recordTrialWork(t,farm,receipt,{ok:true}),false);
  assert.ok(removeTrialPage(t,last.id,old).ok);assert.equal(removeTrialPage(t,t.pages[0].id,old).ok,false);assert.ok(archiveTrialPair(t,farm,t.revision).ok);
  assert.equal(t.pages.length,6);assert.deepEqual(farm,original);assert.deepEqual(restoreCultivarTrial(structuredClone(t),farm),t);
});

test('old or malformed trial data keeps existing agriculture and unknown files remain exportable intact',()=>{
  const g=fresh(),{farm,t}=g;register(g,'A',0,0);const before=structuredClone(farm);
  const malformed=structuredClone(t);malformed.slots.A.minMoisture=4;
  const future=structuredClone(t);future.slots.A.lastAt=900;
  for(const broken of [malformed,future,{version:4,extra:['later schema']}]){
    const restored=restoreCultivarTrial(broken,farm);assert.ok(restored.readOnly);observeTrial(restored,farm);
    assert.equal(registerTrialPlant(restored,farm,'A',0,0,restored.revision).ok,false);assert.deepEqual(serializeCultivarTrial(restored),broken);
  }
  assert.deepEqual(farm,before);assert.deepEqual(restoreCultivarTrial(undefined,farm).slots,{A:null,B:null});
});

test('comparison records count partial doses on the right plant and preserve legacy unmeasured waterings',()=>{
  const g=fresh(),{farm}=g;
  const plant=farm.regions.meadow.beds[0][0];plant.moisture=.15;
  assert.ok(register(g,'A',0,0).ok);
  const legacy=structuredClone(g.t);
  const old=legacy.slots.A;delete old.waterMl;delete old.measuredWaters;
  old.waters=old.workRevision=2;
  const t=restoreCultivarTrial(legacy,farm);
  const ticket=prepareTrialWork(t,farm,{kind:'water',regionId:'meadow',b:0,c:0});
  const receipt=water(farm,0,0,470);
  assert.ok(receipt.afterMoisture<1);
  assert.equal(recordTrialWork(t,farm,ticket,{...receipt,key:'bed/meadow/0/1'}),false);
  assert.equal(recordTrialWork(t,farm,ticket,receipt),true);
  assert.equal(recordTrialWork(t,farm,ticket,receipt),false);
  assert.equal(t.slots.A.waters,3);assert.equal(t.slots.A.measuredWaters,1);assert.equal(t.slots.A.waterMl,470);
  const next=applyPlantCare({farm,trial:t},'bed/meadow/0/0','sprinkle',1);
  assert.ok(next.ok);assert.ok(next.appliedMl>0);
  assert.equal(t.slots.A.waterMl,470+next.affectedTargets[0].appliedMl);
  assert.deepEqual(restoreCultivarTrial(structuredClone(t),farm),t);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,plant,water,harvest,travel,advanceFarm} from '../src/farm.js';
import {cellPosition} from '../src/navigation.js';
import {restoreCoverCrops,sowCoverCrop} from '../src/cover-crops.js';
import {restoreFirstWalk,beginFirstWalk,firstWalkStep,recordFirstWalkWork,pauseFirstWalk} from '../src/first-garden-walk.js';

const prefs={tool:'inspect',cropId:'pea',varietyId:'early'};
function begun(){
  const farm=createFarm(),walk=restoreFirstWalk();assert.ok(beginFirstWalk(walk,farm,prefs,cellPosition(0,0)).ok);
  return {farm,walk};
}
function act(walk,farm,kind,b=walk.b,c=walk.c,id=prefs.cropId,v=prefs.varietyId){
  const cell=farm.regions[farm.regionId].beds[b][c],cropId=kind==='plant'?id:cell.cropId,varietyId=kind==='plant'?v:cell.varietyId;
  const result=kind==='harvest'?harvest(farm,b,c):kind==='plant'?plant(farm,b,c,id,v):water(farm,b,c,'recommended');
  const event={kind,b,c,cropId,varietyId,regionId:farm.regionId};return {result,event,progress:recordFirstWalkWork(walk,farm,event,result)};
}
const step=(walk,farm,choice=prefs,cover)=>firstWalkStep(walk,farm,choice,cover);

test('an opt-in guide chooses the nearest real ripe plant, including a dry one, and never changes farm or equipped tools',()=>{
  const farm=createFarm(),walk=restoreFirstWalk(),p=structuredClone(prefs);
  farm.regions.meadow.beds[3][0].moisture=0;const before=structuredClone(farm);assert.equal(step(walk,farm).phase,'off');
  assert.ok(beginFirstWalk(walk,farm,p,cellPosition(3,0)).ok);const s=step(walk,farm);
  assert.deepEqual([s.b,s.c,s.tool,s.cropId,s.phase],[3,0,'harvest','strawberry','harvest']);assert.ok(s.canWork);
  assert.deepEqual(farm,before);assert.deepEqual(p,prefs);
});

test('actual harvest, a new seed choice using the last seed, and watering the same plant complete once with normal payouts',()=>{
  const {farm,walk}=begun(),ref=structuredClone(farm);
  farm.seeds.pumpkin=1;ref.seeds.pumpkin=1;
  const picked={tool:'water',cropId:'pumpkin',varietyId:'early'};
  const h=act(walk,farm,'harvest');assert.ok(h.progress);assert.equal(recordFirstWalkWork(walk,farm,h.event,h.result),false);
  harvest(ref,0,0);assert.equal(step(walk,farm,picked).cropId,'pumpkin');assert.equal(step(walk,farm,prefs).cropId,'pea');
  assert.ok(act(walk,farm,'plant',0,0,'pumpkin','early').progress);plant(ref,0,0,'pumpkin','early');assert.equal(farm.seeds.pumpkin,0);
  const restored=restoreFirstWalk(JSON.parse(JSON.stringify(walk)));assert.equal(step(restored,farm,picked).phase,'water');
  assert.ok(act(restored,farm,'water').progress);water(ref,0,0,'recommended');assert.equal(step(restored,farm).phase,'complete');
  assert.equal(act(restored,farm,'water').progress,false);assert.deepEqual(farm,ref);
  assert.ok(step(restored,farm).plantName?.length);
  const empty=structuredClone(farm);empty.regions.meadow.beds[restored.b][restored.c].cropId=null;
  assert.equal(step(restored,empty).plantName,null);
  travel(empty,'highland');assert.equal(step(restored,empty).plantName,null);
  assert.ok(beginFirstWalk(restored,farm,prefs,cellPosition(1,1)).ok);assert.deepEqual([restored.b,restored.c],[1,1]);
});

test('no progress from inspection, the wrong region or cell, failed receipts, stale events, or switching tools',()=>{
  const {farm,walk}=begun(),a=structuredClone(walk),p=structuredClone(prefs),wrong={kind:'harvest',regionId:'meadow',b:0,c:0,cropId:'carrot'};
  assert.equal(recordFirstWalkWork(walk,farm,wrong,{ok:true}),false);assert.equal(recordFirstWalkWork(walk,farm,{...wrong,kind:'inspect'},{ok:true}),false);
  assert.equal(act(walk,farm,'harvest',1,1).progress,false);assert.equal(act(walk,farm,'harvest',0,2).progress,false);
  travel(farm,'coast');assert.equal(step(walk,farm).phase,'away');assert.equal(recordFirstWalkWork(walk,farm,wrong,{ok:true}),false);travel(farm,'meadow');
  for(const tool of ['inspect','plant','water','harvest']){p.tool=tool;assert.equal(step(walk,farm,p).phase,'harvest');}
  assert.deepEqual(walk,a);assert.ok(act(walk,farm,'harvest').progress);
  assert.equal(recordFirstWalkWork(walk,farm,wrong,{ok:true}),false);assert.equal(step(walk,farm).phase,'plant');
});

test('pause, reload and region trips preserve the target and require an explicit restart if another task claimed it',()=>{
  const {farm,walk}=begun();assert.ok(act(walk,farm,'harvest').progress);assert.ok(pauseFirstWalk(walk));assert.equal(step(walk,farm).phase,'off');
  const paused=restoreFirstWalk(structuredClone(walk));travel(farm,'highland');assert.ok(beginFirstWalk(paused,farm,prefs,cellPosition(3,0)).ok);
  assert.equal(step(paused,farm).phase,'away');travel(farm,'meadow');assert.deepEqual([step(paused,farm).b,step(paused,farm).c],[0,0]);
  assert.ok(pauseFirstWalk(paused));assert.equal(act(paused,farm,'plant',0,0,'tomato','standard').progress,false);
  beginFirstWalk(paused,farm,prefs,cellPosition(3,0));assert.equal(step(paused,farm).reason,'occupied');assert.equal(paused.phase,'plant');
  assert.ok(beginFirstWalk(paused,farm,prefs,cellPosition(3,0),undefined,true).ok);assert.deepEqual([paused.b,paused.c],[3,0]);
});

test('a wet root or unavailable variety gives a recoverable reason without inventing a watering or supplying seeds',()=>{
  const {farm,walk}=begun();act(walk,farm,'harvest');
  const empty={cropId:'pea',varietyId:'standard'};farm.seeds.pea=0;assert.equal(step(walk,farm,empty).reason,'seeds');
  assert.equal(step(walk,farm,{cropId:'corn',varietyId:'standard'}).reason,'seeds');assert.equal(farm.seeds.pea,0);assert.equal(farm.seeds.corn,0);
  water(farm,0,0);assert.ok(act(walk,farm,'plant',0,0,'carrot','standard').progress);
  const saved=restoreFirstWalk(JSON.parse(JSON.stringify(walk))),before=structuredClone(farm);
  assert.ok(step(saved,farm).canWork);
  const check=act(saved,farm,'water');
  assert.equal(check.result.ok,false);assert.equal(check.result.appliedMl,0);assert.ok(check.progress);
  assert.equal(step(saved,farm).phase,'complete');assert.equal(saved.skippedWater,true);
  assert.deepEqual(farm,before);
  assert.equal(restoreFirstWalk(saved).skippedWater,true);
});

test('cover and an interfering seedling never count as the guided plant, and a completely unripe garden stays intact',()=>{
  const {farm,walk}=begun(),cover=restoreCoverCrops(null,farm);
  act(walk,farm,'harvest');for(const [i,c] of farm.regions.meadow.beds[0].entries())if(i&&c.cropId)c.cropId=null;
  assert.ok(sowCoverCrop(cover,farm,0,'clover').ok);assert.equal(step(walk,farm,prefs,cover).reason,'cover');
  assert.ok(beginFirstWalk(walk,farm,prefs,cellPosition(0,0),cover,true).ok);assert.notEqual(walk.b,0);
  assert.ok(act(walk,farm,'harvest').progress);assert.ok(act(walk,farm,'plant').progress);
  const previous=walk.b,c=walk.c;assert.ok(recordFirstWalkWork(walk,farm,{kind:'lift',regionId:'meadow',b:previous,c},{ok:true}));
  assert.equal(step(walk,farm).reason,'changed');assert.equal(act(walk,farm,'water').progress,false);
  const fresh=restoreFirstWalk(null);for(const bed of farm.regions.meadow.beds)for(const cell of bed)cell.growth=0;
  const copy=structuredClone(farm);assert.equal(beginFirstWalk(fresh,farm,prefs,null,cover).ok,false);assert.deepEqual(farm,copy);assert.equal(step(fresh,farm).phase,'off');
});

test('old, malformed and out-of-bounds guide save fields cannot invent a selected cell or a completed lesson',()=>{
  const {walk,farm}=begun();for(const raw of [undefined,{},'invalid',{...walk,version:2},{...walk,b:4},{...walk,c:6},{...walk,cropId:'unknown'},{...walk,active:'yes'},{...walk,varietyId:'toString'},{...walk,phase:'stale'}]){
    assert.equal(step(restoreFirstWalk(raw),farm).phase,'off');
  }
  const restored=restoreFirstWalk(walk);restored.b=3;assert.equal(walk.b,0);
  const fresh=restoreFirstWalk();travel(farm,'coast');assert.equal(beginFirstWalk(fresh,farm,prefs,null).ok,false);assert.equal(step(fresh,farm).phase,'off');
});

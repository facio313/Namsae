import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,plant,water,harvest} from '../src/farm.js';
import {restoreSeedTrays} from '../src/seed-trays.js';
import {restoreOrchard} from '../src/orchard.js';
import {restoreGrafts,cutScion,attachScion} from '../src/orchard-grafts.js';
import {careRevisitGroup} from '../src/care-journal.js';
import {careSiteKey} from '../src/care-sites.js';
import {emptyPlantCare,soilAt,validPlantCare} from '../src/plant-care-state.js';
import {careSelection,inspectPlantCare,previewPlantCare,applyPlantCare,forecastPlantCare} from '../src/plant-care.js';
import {applyBedCare} from '../src/stewardship.js';

const key=i=>'bed/meadow/0/'+i;
function garden(){
  const farm=createFarm();plant(farm,0,5,'pea');
  farm.plantCare={...emptyPlantCare(),xp:43};return {farm};
}
test('two cultivars on one tree receive a single root application and retain separate leaf histories on return',()=>{
  const farm=createFarm(),orchard=restoreOrchard(null,farm),grafts=restoreGrafts(null,orchard,farm),ctx={farm,orchard,grafts};
  const tree=orchard.gardens.meadow[0],root='tree/meadow/0',scion='graft/meadow/0';
  orchard.gardens.meadow[1]={...tree,varietyId:'early'};
  assert.ok(cutScion(grafts,orchard,farm,1,grafts.revision).ok);
  assert.ok(attachScion(grafts,orchard,farm,0,grafts.revision).ok);
  farm.plantCare={...emptyPlantCare(),xp:6};tree.moisture=.25;
  const s=careSelection(ctx,scion,2);assert.deepEqual(s.targets.map(careSiteKey),[scion,root]);
  const one=previewPlantCare(ctx,root,'feedP',2),two=previewPlantCare(ctx,s,'feedP',2);
  assert.equal(one.cost,two.cost);assert.equal(two.affected,2);assert.equal(two.sharedEffects.length,0);
  assert.deepEqual([two.unitKind,two.applicationUnits],['soil',1]);
  assert.match(two.message,/2부위/);
  assert.deepEqual(one.sharedEffects.map(v=>v.key),[scion]);
  const coins=farm.coins,p=inspectPlantCare(ctx,s).targets[0].readings.phosphorus;
  assert.ok(applyPlantCare(ctx,s,'feedP',2,two.token).ok);assert.equal(farm.coins,coins-one.cost);
  const observed=inspectPlantCare(ctx,s).targets;
  assert.ok(observed.every(r=>r.readings.phosphorus===one.affectedTargets[0].primaryAfter&&r.readings.phosphorus>p));
  assert.deepEqual(Object.keys(farm.plantCare.soils),[root]);
  const water=applyPlantCare(ctx,s,'water',2);assert.ok(water.ok);assert.equal(tree.moisture,.53);
  const foliage=applyPlantCare(ctx,s,'removePests',2);assert.ok(foliage.ok);assert.equal(foliage.affected,2);
  assert.deepEqual([foliage.unitKind,foliage.applicationUnits],['plant',2]);
  assert.equal(foliage.cost,previewPlantCare(ctx,root,'removePests',2).maxCost*2);
  const entry=farm.plantCare.log.at(-1);
  assert.deepEqual(careRevisitGroup(ctx,entry).addresses.map(careSiteKey),[scion,root]);
  assert.ok(validPlantCare(farm.plantCare,farm.elapsed));
});
test('a six-plant selection tends just the two independent dry edges without breaking group connectivity',()=>{
  const ctx=garden(),s=careSelection(ctx,key(0),6),bed=ctx.farm.regions.meadow.beds[0];
  for(const [i,c] of bed.entries())c.moisture=i===0||i===5?.2:.65;
  const q=previewPlantCare(ctx,s,'water',2,{scope:'needed'});assert.ok(q.ok);assert.equal(q.affected,2);assert.equal(q.filtered,4);
  assert.deepEqual(q.affectedTargets.map(x=>x.key).sort(),[key(0),key(5)]);
  assert.ok(q.affectedTargets.every(x=>x.delta<0&&x.address&&x.ideal.length===2));
  assert.equal(applyPlantCare(ctx,s,'water',2,q.token).ok,false);
  const result=applyPlantCare(ctx,s,'water',2,{token:q.token,scope:'needed'});
  assert.ok(result.ok);assert.equal(result.xp,2);
  assert.deepEqual(bed.map(c=>c.moisture),[.48000000000000004,.65,.65,.65,.65,.48000000000000004]);
  assert.deepEqual(ctx.farm.plantCare.log.at(-1).targets.slice().sort(),[key(0),key(5)]);
  assert.equal(ctx.farm.plantCare.log.at(-1).samples.length,2);
  assert.equal(validPlantCare(ctx.farm.plantCare,0),true);
});
test('per-site thresholds determine costs; an out-of-band change invalidates a quote and empty filters charge zero',()=>{
  const ctx=garden(),s=careSelection(ctx,key(0),6),state=ctx.farm.plantCare;
  for(let i=0;i<6;i++){const soil=soilAt(null,key(i),0);soil.values.phosphorus=i===0||i===5?27:63;state.soils[key(i)]=soil;}
  const q=previewPlantCare(ctx,s,'feedP',2,{scope:'needed'});assert.ok(q.ok);assert.equal(q.cost,4);assert.equal(q.maxCost,12);
  state.soils[key(5)].values.phosphorus=70;const before=structuredClone(ctx);
  assert.equal(applyPlantCare(ctx,s,'feedP',2,q.token,{scope:'needed'}).ok,false);assert.deepEqual(ctx,before);
  const r=applyPlantCare(ctx,s,'feedP',2,{scope:'needed'});assert.ok(r.ok);assert.equal(r.cost,2);
  state.soils[key(0)].values.phosphorus=64;
  const empty=previewPlantCare(ctx,s,'feedP',2,{scope:'needed'});assert.equal(empty.ok,false);assert.equal(empty.filtered,6);assert.equal(empty.cost,0);
  assert.equal(previewPlantCare(ctx,s,'shade',2,{scope:'needed'}).ok,false);
});
test('targeted tray irrigation explains skipped plants sharing the same water and keeps the actual risk separate from existing leaf lesions',()=>{
  const ctx=garden(),tray=ctx.seedTrays=restoreSeedTrays(null,ctx.farm),box=tray.gardens.meadow;
  box.cells=['lavender','lettuce','carrot'].map(cropId=>({cropId,varietyId:'standard',growth:.20}));box.moisture=.46;
  const s=careSelection(ctx,'tray/meadow/1',3),initial=inspectPlantCare(ctx,s);
  const q=previewPlantCare(ctx,s,'water',2,{scope:'needed'});assert.equal(q.affected,1);assert.equal(q.sharedEffects.length,2);
  assert.ok(q.sharedEffects.every(x=>x.selected&&x.kind==='water'));
  assert.deepEqual(q.affectedTargets.map(x=>x.key),['tray/meadow/1']);
  const prediction=forecastPlantCare(ctx,s,'water',2,{scope:'needed',token:q.token});
  assert.equal(prediction.affected,1);assert.equal(prediction.points[0].untreated.moisture,46);
  const r=applyPlantCare(ctx,s,'water',2,{scope:'needed',token:q.token}),actual=inspectPlantCare(ctx,s);
  assert.ok(r.ok);assert.equal(r.xp,1);assert.equal(box.moisture,.74);
  for(const [i,row] of actual.targets.entries())assert.equal(row.readings.disease,initial.targets[i].readings.disease);
  assert.deepEqual(ctx.farm.plantCare.log[0].shared.slice().sort(),['tray/meadow/0','tray/meadow/2']);
  assert.equal(validPlantCare(ctx.farm.plantCare,0),true);
});
test('native watering and harvest update a managed bed while a fresh farm retains the legacy save shape',()=>{
  const farm=createFarm(),ctx={farm},at=key(0);
  water(farm,1,3);assert.equal(Object.hasOwn(farm,'plantCare'),false);
  assert.ok(applyPlantCare(ctx,at,'loosen',1).ok);
  const before=inspectPlantCare(ctx,at).targets[0];
  water(farm,0,0);const watered=inspectPlantCare(ctx,at).targets[0];
  assert.equal(watered.moisture,1);assert.ok(watered.readings.surfaceMoisture>before.readings.surfaceMoisture);
  assert.ok(harvest(farm,0,0).ok);plant(farm,0,0,'carrot');const replanted=inspectPlantCare(ctx,at).targets[0];
  assert.ok(replanted.readings.phosphorus<watered.readings.phosphorus-3);
  assert.equal(replanted.soil.harvest.cropId,'carrot');assert.equal(farm.plantCare.plants[at],undefined);
  const p=replanted.readings.phosphorus;
  assert.ok(applyBedCare(farm,0,'compost',{compost:1}).ok);
  const dressed=inspectPlantCare(ctx,at).targets[0];assert.equal(dressed.bedCare.compostHarvests,3);assert.ok(dressed.readings.phosphorus>p);
});

test('watering a runner preserves its site-specific native revision across serialization',async()=>{
  const {restoreRunners,serializeRunners,runnerWork,RUNNER_REVISION_STEP}=await import('../src/strawberry-runners.js');
  const farm=createFarm(),runners=restoreRunners(null,farm),key='runner/meadow/3/1',cup=runners.gardens.meadow[3],ctx={farm,runners};
  assert.ok(runnerWork(runners,{farm},'pin',3,1,cup.revision).ok);
  const old=cup.revision,q=previewPlantCare(ctx,key,'water',2);
  assert.ok(q.ok,q.message);assert.ok(applyPlantCare(ctx,key,'water',2,q.token).ok);
  assert.equal(cup.revision,old+RUNNER_REVISION_STEP);
  const restored=restoreRunners(JSON.parse(JSON.stringify(serializeRunners(runners))),farm);
  assert.deepEqual(restored.gardens.meadow[3],cup);
});

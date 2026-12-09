import assert from 'node:assert/strict';
import test from 'node:test';
import {createFarm,restoreFarm,advanceFarm,travel,DAY_SECONDS,START_SECONDS} from '../src/farm.js';
import {advanceOrchard,orchardRootWater,orchardWateringPlan,restoreOrchard,waterTree} from '../src/orchard.js';
import {advanceGrafts,restoreGrafts,waterOrchardSite} from '../src/orchard-grafts.js';
import {applyPlantCare} from '../src/plant-care.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function garden(elapsed=0){
  const farm=createFarm();advanceFarm(farm,elapsed);
  const orchard=restoreOrchard(null,farm),grafts=restoreGrafts(null,orchard,farm);
  return {farm,orchard,grafts};
}
function attach({orchard,grafts,farm}){
  const tree=orchard.gardens.meadow[0];
  orchard.gardens.coast[1]={...tree,varietyId:'early'};
  const branch={fruitId:'plum',varietyId:'early',fromRegion:'coast',fromSlot:1,cutAt:farm.elapsed,
    attachedAt:farm.elapsed,union:1,ripeness:.5,moisture:tree.moisture,batches:0};
  grafts.gardens.meadow[0]=branch;
  return branch;
}
function tick(g,seconds){
  advanceFarm(g.farm,seconds);advanceGrafts(g.grafts,g.orchard,g.farm);
}

test('three orchard species have measured fruiting doses, a wet-soil check and an explicit full soak',()=>{
  const {farm,orchard}=garden();
  for(const [region,dose,target] of [['meadow',5040,.62],['coast',5220,.635],['highland',5160,.63]]){
    travel(farm,region);
    const tree=orchard.gardens[region][0];tree.moisture=.20;
    const plan=orchardWateringPlan(farm,region,0,tree);
    assert.equal(plan.recommendedMl,dose);assert.equal(plan.capacityMl,12000);
    const receipt=waterTree(orchard,farm,0);
    assert.equal(receipt.appliedMl,dose);close(tree.moisture,target);
    const snapshot=structuredClone({farm,orchard});
    assert.equal(waterTree(orchard,farm,0).appliedMl,0);assert.deepEqual({farm,orchard},snapshot);
    const full=waterTree(orchard,farm,0,'full');
    close(full.appliedMl,(1-target)*12000);assert.equal(tree.moisture,1);
    assert.equal(waterTree(orchard,farm,0).status,'wet');
  }
});

test('a winter fruiting graft shares one reservoir with its dormant trunk; coastal citrus stays active',()=>{
  const g=garden(24*DAY_SECONDS),{farm,orchard,grafts}=g;
  const plum=orchard.gardens.meadow[0],citrus=orchard.gardens.coast[0];
  for(const tree of [plum,citrus])Object.assign(tree,{ripeness:0,moisture:.35});
  assert.equal(orchardWateringPlan(farm,'meadow',0,plum).status,'enough');
  assert.equal(orchardWateringPlan(farm,'coast',0,citrus).recommendedMl,2820);
  const branch=attach(g),plan=orchardWateringPlan(farm,'meadow',0,plum,branch);
  assert.equal(plan.recommendedMl,3240);
  const receipt=waterOrchardSite(grafts,orchard,farm,0);
  assert.equal(receipt.appliedMl,3240);close(plum.moisture,.62);close(branch.moisture,plum.moisture);
  tick(g,35);assert.equal(plum.ripeness,0);assert.ok(branch.ripeness>.5);
  assert.equal(orchard.gardens.coast[1].pruned,false);
  const restoredFarm=restoreFarm(JSON.stringify(farm)),restored=restoreOrchard(orchard,restoredFarm);
  const restoredGrafts=restoreGrafts(grafts,restored,restoredFarm);
  close(restored.gardens.meadow[0].moisture,restoredGrafts.gardens.meadow[0].moisture);
});

test('a pending orchard sprinkle crossing midnight is read-only and its arrival matches the native clock after reloading',()=>{
  const {farm,orchard}=garden(DAY_SECONDS-START_SECONDS-10),tree=orchard.gardens.meadow[0];
  tree.moisture=.445;
  assert.ok(applyPlantCare({farm,orchard},'tree/meadow/0','sprinkle',1).ok);
  const f=restoreFarm(JSON.stringify(farm)),o=restoreOrchard(orchard,f),p=o.gardens.meadow[0];
  const before=structuredClone({f,o}),plan=orchardWateringPlan(f,'meadow',0,p);
  assert.equal(plan.status,'infiltrating');assert.ok(plan.pendingSeconds>10);
  assert.equal(waterTree(o,f,0).appliedMl,0);assert.deepEqual({f,o},before);
  advanceFarm(f,plan.pendingSeconds);advanceOrchard(o,f);
  close(p.moisture,plan.arrivalMoisture);assert.equal(orchardWateringPlan(f,'meadow',0,p).pending,0);
});

test('adequate and full roots grow both crowns equally while wet, then follow the existing dry curve',()=>{
  const g=garden(),tree=g.orchard.gardens.meadow[0];tree.moisture=.2;attach(g);
  const full=structuredClone(g),chunked=structuredClone(g);
  waterOrchardSite(g.grafts,g.orchard,g.farm,0);
  waterOrchardSite(full.grafts,full.orchard,full.farm,0,'full');
  waterOrchardSite(chunked.grafts,chunked.orchard,chunked.farm,0);
  tick(g,10);tick(full,10);
  close(tree.ripeness,full.orchard.gardens.meadow[0].ripeness);
  close(g.grafts.gardens.meadow[0].ripeness,full.grafts.gardens.meadow[0].ripeness);
  assert.ok(tree.moisture<full.orchard.gardens.meadow[0].moisture);
  tick(g,135);
  for(let i=0;i<145;i++)tick(chunked,1);
  close(tree.moisture,chunked.orchard.gardens.meadow[0].moisture);
  close(tree.ripeness,chunked.orchard.gardens.meadow[0].ripeness);
  close(g.grafts.gardens.meadow[0].ripeness,chunked.grafts.gardens.meadow[0].ripeness);
  const weather={weatherId:'clear',seasonId:'spring'};
  const dry=orchardRootWater(.30,weather,10,undefined,'plum');
  close(dry.moistureTime,10*(.30+.274)/2);
});

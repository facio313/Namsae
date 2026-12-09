import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_SECONDS, advanceFarm, createFarm, getConditions, travel } from '../src/farm.js';
import { restUntilMorning } from '../src/fieldwork.js';
import { YEAR_DAYS } from '../src/seasons.js';
import { FRUIT_TREES, advanceOrchard, buySapling, getOrchardTrees, harvestTree, plantTree, pruneTree, restoreOrchard, waterTree } from '../src/orchard.js';

function garden() { const farm=createFarm();return {farm,orchard:restoreOrchard(undefined,farm)}; }
function tick(orchard,farm,seconds) { advanceFarm(farm,seconds);advanceOrchard(orchard,farm); }
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' differs from '+b);

test('a new orchard starts at the current farm clock, with one fruiting tree and one free plot in each biome',()=>{
  const farm=createFarm();
  advanceFarm(farm,19*DAY_SECONDS);
  const orchard=restoreOrchard(undefined,farm);
  assert.equal(orchard.elapsed,farm.elapsed);
  for(const [regionId,id] of [['meadow','plum'],['coast','satsuma'],['highland','apple']]){
    const trees=getOrchardTrees(orchard,farm,regionId);
    assert.equal(trees[0].fruitId,id);
    assert.equal(trees[0].stage,'fruit');
    assert.equal(trees[1],null);
  }
  assert.deepEqual(orchard.saplings,{plum:1,satsuma:0,apple:0});
});

test('planting and seedling purchases move exact stock and funds, and stale purchases cannot charge twice',()=>{
  const {farm,orchard}=garden();
  assert.ok(plantTree(orchard,farm,1,'plum','early').ok);
  assert.equal(plantTree(orchard,farm,1,'plum').ok,false);
  assert.equal(orchard.saplings.plum,0);
  assert.equal(getOrchardTrees(orchard,farm)[1].stage,'rootstock');
  const revision=orchard.purchaseRevision, coins=farm.coins;
  assert.equal(buySapling(orchard,farm,'satsuma',revision).ok,true);
  assert.equal(buySapling(orchard,farm,'satsuma',revision).ok,false);
  assert.equal(orchard.saplings.satsuma,1);
  assert.equal(farm.coins,coins-FRUIT_TREES.satsuma.saplingPrice);
  assert.equal(buySapling(orchard,farm,'apple').ok,false);
  travel(farm,'coast');
  assert.equal(plantTree(orchard,farm,1,'satsuma').ok,true);
  assert.equal(orchard.saplings.satsuma,0);
});

test('all starter trees ripen in a few days and remain rooted after a single credited picking',()=>{
  const {farm,orchard}=garden();
  tick(orchard,farm,2*DAY_SECONDS);
  for(const id of ['meadow','coast','highland']){
    travel(farm,id);
    const tree=getOrchardTrees(orchard,farm)[0],before=farm.coins;
    assert.equal(tree.stage,'ripe');
    const pick=harvestTree(orchard,farm,0);
    assert.ok(pick.ok);
    assert.equal(pick.coins,pick.quantity*tree.unitValue);
    assert.equal(farm.coins,before+pick.coins);
    assert.equal(orchard.harvests[tree.fruitId][tree.varietyId],pick.quantity);
    assert.equal(harvestTree(orchard,farm,0).ok,false);
    assert.equal(getOrchardTrees(orchard,farm)[0].maturity,1);
    assert.equal(getOrchardTrees(orchard,farm)[0].ripeness,0);
  }
});

test('roots retain growth through dry spells, irrigation accelerates nearby trees and rain restores moisture',()=>{
  const {farm,orchard}=garden();
  plantTree(orchard,farm,1,'plum');
  orchard.gardens.meadow[1].moisture=0;
  const dry=restoreOrchard(orchard,farm);
  assert.equal(waterTree(orchard,farm,1).ok,true);
  assert.equal(waterTree(orchard,farm,1).ok,false);
  tick(orchard,farm,100);
  advanceOrchard(dry,farm);
  const watered=getOrchardTrees(orchard,farm)[1],thirsty=getOrchardTrees(dry,farm)[1];
  assert.ok(watered.maturity>thirsty.maturity && thirsty.maturity>0);
  assert.equal(thirsty.moisture,0);
  while(getConditions(farm).weatherId!=='rain')tick(orchard,farm,1);
  advanceOrchard(dry,farm);
  const before=dry.gardens.meadow[1].moisture;
  tick(dry,farm,30);
  assert.ok(dry.gardens.meadow[1].moisture>before);
});

test('pruning before fruit set speeds the next crop and adds exactly one fruit to that harvest',()=>{
  const {farm,orchard}=garden();
  assert.equal(pruneTree(orchard,farm,0).ok,false);
  tick(orchard,farm,DAY_SECONDS*2);harvestTree(orchard,farm,0);
  const control=restoreOrchard(orchard,farm);
  assert.equal(pruneTree(orchard,farm,0).ok,true);
  assert.equal(pruneTree(orchard,farm,0).ok,false);
  tick(orchard,farm,45);advanceOrchard(control,farm);
  close(orchard.gardens.meadow[0].ripeness,control.gardens.meadow[0].ripeness*1.18);
  tick(orchard,farm,DAY_SECONDS*6);
  const pick=harvestTree(orchard,farm,0);
  assert.equal(pick.quantity,FRUIT_TREES.plum.varieties.standard.fruitCount+1);
  assert.equal(orchard.gardens.meadow[0].pruned,false);
});

test('climate and cultivar matter; a cared-for sapling develops wood over multiple days',()=>{
  const {farm,orchard}=garden();
  plantTree(orchard,farm,1,'plum','early');
  farm.coins=40;
  buySapling(orchard,farm,'plum');
  travel(farm,'highland');plantTree(orchard,farm,1,'plum','early');
  tick(orchard,farm,DAY_SECONDS/8);
  const low=getOrchardTrees(orchard,farm,'meadow')[1],high=getOrchardTrees(orchard,farm,'highland')[1];
  assert.ok(low.maturity>high.maturity);
  assert.ok(low.maturity<1);
  travel(farm,'meadow');
  let reachedBloom=false, advanced=0;
  for(let hour=0;hour<24*10;hour++){
    if(orchard.gardens.meadow[1].moisture<.5)waterTree(orchard,farm,1);
    tick(orchard,farm,10);advanced+=10;
    if(getOrchardTrees(orchard,farm)[1].stage==='bloom'){reachedBloom=true;break;}
  }
  assert.ok(reachedBloom && advanced>DAY_SECONDS);
  assert.ok(FRUIT_TREES.plum.varieties.early.fruitDays<FRUIT_TREES.plum.varieties.standard.fruitDays);
});

test('winter dormancy, coastal satsumas and spring bloom follow the same calendar as the farm',()=>{
  const farm=createFarm();
  advanceFarm(farm,24*DAY_SECONDS);
  const orchard=restoreOrchard(undefined,farm);
  for(const sites of Object.values(orchard.gardens))sites[0].ripeness=0;
  assert.equal(getConditions(farm).seasonId,'winter');
  assert.equal(getOrchardTrees(orchard,farm,'highland')[0].stage,'dormant');
  assert.equal(getOrchardTrees(orchard,farm,'coast')[0].stage,'leaf');
  tick(orchard,farm,2*DAY_SECONDS);
  assert.equal(getOrchardTrees(orchard,farm,'highland')[0].ripeness,0);
  assert.ok(getOrchardTrees(orchard,farm,'coast')[0].ripeness>0);
  tick(orchard,farm,7*DAY_SECONDS);
  assert.equal(getConditions(farm).seasonId,'spring');
  assert.ok(getOrchardTrees(orchard,farm,'highland')[0].ripeness>0);
});

test('a cottage rest updates other regions and revisiting the same elapsed time grants no growth twice',()=>{
  const {farm,orchard}=garden();
  const before=orchard.gardens.highland[0].ripeness;
  restUntilMorning(farm);
  const grown=getOrchardTrees(orchard,farm,'highland')[0].ripeness;
  assert.ok(grown>before);
  const clone=structuredClone(orchard);
  advanceOrchard(orchard,farm);
  assert.deepEqual(orchard,clone);
});

test('irregular slices and bulk multi-year catch-up agree on moisture, tree maturity and fruit',()=>{
  for(const duration of [177,820,10*YEAR_DAYS*DAY_SECONDS+131]){
    const {farm,orchard}=garden(),clock={...farm};
    plantTree(orchard,farm,1,'plum','early');
    const stepped=restoreOrchard(orchard,farm);
    clock.elapsed=duration;advanceOrchard(orchard,clock);
    clock.elapsed=0;
    while(clock.elapsed<duration){clock.elapsed=Math.min(duration,clock.elapsed+17);advanceOrchard(stepped,clock);}
    assert.equal(stepped.elapsed,orchard.elapsed);
    for(const id of Object.keys(orchard.gardens))orchard.gardens[id].forEach((t,i)=>{
      const other=stepped.gardens[id][i];
      if(!t){assert.equal(other,null);return;}
      for(const key of ['maturity','moisture','ripeness'])close(t[key],other[key]);
    });
  }
});

test('restoring a harvested orchard keeps trees, harvest counts and pruning state without sharing references',()=>{
  const {farm,orchard}=garden();
  tick(orchard,farm,2*DAY_SECONDS);harvestTree(orchard,farm,0);pruneTree(orchard,farm,0);
  const restored=restoreOrchard(JSON.parse(JSON.stringify(orchard)),farm);
  assert.deepEqual(restored,orchard);
  assert.equal(harvestTree(restored,farm,0).ok,false);
  restored.gardens.meadow[0].moisture=.1;
  assert.notEqual(restored.gardens.meadow[0].moisture,orchard.gardens.meadow[0].moisture);
  assert.equal(plantTree(restored,farm,0,'__proto__').ok,false);
  assert.equal(waterTree(restored,farm,-1).ok,false);
  assert.equal(harvestTree(restored,farm,8).ok,false);
});

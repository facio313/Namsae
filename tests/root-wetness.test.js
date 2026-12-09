import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,advanceFarm,plant,travel,water,DAY_SECONDS,START_SECONDS,restoreFarm} from '../src/farm.js';
import {createJournal} from '../src/journal.js';
import {exportGame,parseGameFile} from '../src/save-game.js';
import {restorePotYard,placePot,advancePotYard} from '../src/pot-yard.js';
import {applyPlantCare,forecastPlantCare} from '../src/plant-care.js';
import {liftSeedling,restoreTransplant} from '../src/transplant.js';
import {readWetRoots,wetRootLabel} from '../src/root-wetness.js';

const key='bed/meadow/3/5',close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
const cell=farm=>farm.regions.meadow.beds[3][5];
function pair(){
  const farm=createFarm();farm.regions.meadow.greenhouseBed=3;
  for(const i of [4,5]){
    assert.ok(plant(farm,3,i,'tomato').ok);farm.regions.meadow.beds[3][i].moisture=.2;
    assert.ok(water(farm,3,i,i===4?'recommended':6000).ok);
  }
  return farm;
}
function roundTrip(farm,extra={}){
  const file=exportGame({farm,journal:createJournal(),extensions:extra});assert.ok(file.ok,file.message);
  const back=parseGameFile(file.text);assert.ok(back.ok,back.message);return back.data;
}

test('a brief soak keeps the usual tomato growth, sustained saturation slows it and drainage clears the clock',()=>{
  let farm=pair();
  const normal=f=>f.regions.meadow.beds[3][4];
  advanceFarm(farm,30);
  close(normal(farm).growth,cell(farm).growth);assert.equal(readWetRoots(normal(farm)),null);
  assert.equal(readWetRoots(cell(farm)).growthFactor,1);
  farm=roundTrip(farm).farm;advanceFarm(farm,15);
  close(readWetRoots(cell(farm)).growthFactor,.925);
  const mid=roundTrip(farm).farm;advanceFarm(mid,15);advanceFarm(farm,15);
  assert.deepEqual(mid,farm);assert.equal(readWetRoots(cell(farm)).growthFactor,.85);
  assert.match(wetRootLabel(cell(farm)),/60게임초 이상.*85%/);
  assert.ok(cell(farm).growth<normal(farm).growth);
  const drained=applyPlantCare({farm},key,'drain',2);assert.ok(drained.ok);
  assert.equal(readWetRoots(cell(farm)),null);assert.equal(cell(farm).wetRootSeconds,undefined);
  assert.ok(water(farm,3,5,6000).ok);assert.equal(readWetRoots(cell(farm)).seconds,0);
});

test('rain entering and leaving the saturated band mid-step gives the same growth through a long rest, single seconds and old saves',()=>{
  const farm=createFarm();travel(farm,'coast');farm.elapsed=DAY_SECONDS-START_SECONDS-5;
  const get=f=>f.regions.coast.beds[3][5];assert.ok(plant(farm,3,5,'pumpkin').ok);
  get(farm).moisture=.81;
  const old=roundTrip(farm).farm;assert.equal(get(old).wetRootSeconds,undefined);
  const bulk=structuredClone(old);advanceFarm(bulk,86.5);
  for(let i=0;i<173;i++)advanceFarm(old,.5);
  close(get(old).growth,get(bulk).growth);close(get(old).moisture,get(bulk).moisture);
  assert.ok(get(old).wetRootSeconds>30);
  close(get(old).wetRootSeconds,get(bulk).wetRootSeconds);
  const back=roundTrip(old).farm,years=32*DAY_SECONDS*50000;
  advanceFarm(bulk,years+330);advanceFarm(back,32*DAY_SECONDS*3+330);
  assert.equal(get(bulk).growth,1);assert.equal(get(back).growth,1);
  assert.equal(get(bulk).wetRootSeconds,undefined);close(get(bulk).moisture,get(back).moisture);
});

test('the forecast follows an already wet crop through either treatment and a soaked pot retains its clock at reload',()=>{
  const farm=pair();advanceFarm(farm,38);
  const forecast=forecastPlantCare({farm},key,'drain',2,{seconds:42,step:7});
  assert.ok(forecast.ok,forecast.message);
  const treated=roundTrip(farm).farm;assert.ok(applyPlantCare({farm:treated},key,'drain',2).ok);
  let last=0;
  for(const p of forecast.points){
    advanceFarm(farm,p.offset-last);advanceFarm(treated,p.offset-last);last=p.offset;
    close(cell(farm).growth*100,p.untreated.growth);close(cell(treated).growth*100,p.treated.growth);
  }

  const wet=createFarm();travel(wet,'coast');wet.elapsed=DAY_SECONDS-START_SECONDS;
  const yard=restorePotYard(null,wet);assert.ok(placePot(yard,wet,4.5,12).ok);
  const pot=yard.gardens.coast[0];Object.assign(pot,{cropId:'tomato',moisture:1});
  advanceFarm(wet,51);advancePotYard(yard,wet);assert.equal(readWetRoots(pot).seconds,51);
  const back=roundTrip(wet,{potYard:yard}),restored=restorePotYard(back.extensions.potYard,back.farm);
  assert.deepEqual(restored,yard);
  advanceFarm(wet,14);advancePotYard(yard,wet);
  for(let i=0;i<14;i++){advanceFarm(back.farm,1);advancePotYard(restored,back.farm);}
  close(restored.gardens.coast[0].growth,pot.growth);
  assert.equal(readWetRoots(pot).seconds,60);
});

test('lifting a seedling ends its exposure to that wet soil and impossible field timers cannot be loaded',()=>{
  const farm=pair();advanceFarm(farm,35);
  const state=restoreTransplant(null,farm);assert.ok(liftSeedling(state,farm,null,3,5).ok);
  assert.equal(cell(farm).wetRootSeconds,undefined);assert.equal(readWetRoots(cell(farm)),null);
  assert.deepEqual(roundTrip(farm).farm,farm);
  for(const elapsed of [-1,61,Infinity,'30']){
    const bad=pair();cell(bad).wetRootSeconds=elapsed;bad.coins=999;
    assert.notEqual(restoreFarm(bad).coins,999);
  }
});

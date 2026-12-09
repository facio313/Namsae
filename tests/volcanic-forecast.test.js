import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,travel,advanceFarm,START_SECONDS,DAY_SECONDS} from '../src/farm.js';
import {restoreVolcanicGarden,enterVolcanicGarden,leaveVolcanicGarden,advanceVolcanicGarden,collectVolcanicDew,getVolcanicConditions,plantVolcanicFruit,waterVolcanicPlot} from '../src/volcanic-garden.js';
import {getVolcanicForecast} from '../src/volcanic-forecast.js';
import {applyPlantCare} from '../src/plant-care.js';

const copy=structuredClone;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} differs from ${b}`);
function start(){const farm=createFarm();travel(farm,'coast');const island=restoreVolcanicGarden(null,farm);enterVolcanicGarden(island,farm);return {farm,island};}
function tick(c,dt){advanceFarm(c.farm,dt);advanceVolcanicGarden(c.island,c.farm);}
function until(c,elapsed){tick(c,elapsed-c.farm.elapsed);}
function actualMornings(c,forecast){
  for(const prediction of forecast.days){
    const t=(prediction.day-1)*DAY_SECONDS+DAY_SECONDS*9/24-START_SECONDS;
    const dawn=copy(c);until(dawn,t-1);assert.equal(getVolcanicConditions(dawn.farm).weatherId,prediction.dawnWeatherId);
    until(c,t);const transfer=collectVolcanicDew(c.island,c.farm);
    assert.equal(transfer.water??0,prediction.collected);assert.equal(c.island.tank,prediction.tankAfter);near(c.island.dew,prediction.netAfter);
    assert.equal(prediction.rain,prediction.dawnWeatherId==='rain');
  }
}
function firstRipe(c,i){
  const stop=c.farm.elapsed+DAY_SECONDS*32;
  while(c.island.plots[i].ripeness<1&&c.farm.elapsed<stop)tick(c,1);
  assert.equal(c.island.plots[i].ripeness,1);return c.farm.elapsed;
}

test('late arrival includes the remaining part of the current dawn and independently matches the next four actual collections',()=>{
  const c=start(),before=copy(c);const predicted=getVolcanicForecast(c.island,c.farm);
  assert.deepEqual(c,before);assert.deepEqual(predicted.days.map(r=>r.day),[1,2,3,4]);
  assert.equal(predicted.days[0].partial,true);near(predicted.days[0].potentialDew,.36);assert.equal(predicted.days[0].dawnWeather,'안개');
  near(predicted.days[1].potentialDew,.8);near(predicted.days[3].potentialDew,2.4);
  actualMornings(c,predicted);assert.equal(c.island.tank,7);
});

test('a full tank leaves collected rain in the net; 09:00 starts the forecast with tomorrow, including across the year boundary',()=>{
  const c=start();until(c,(6-1)*DAY_SECONDS+90-START_SECONDS);c.island.tank=7;c.island.dew=3.5;
  const forecast=getVolcanicForecast(c.island,c.farm);
  assert.deepEqual(forecast.days.map(r=>r.day),[7,8,9,10]);const first=forecast.days[0];
  assert.equal(first.rain,true);assert.equal(first.dawnWeather,'비');near(first.potentialDew,3);assert.equal(first.collected,1);
  assert.equal(first.tankAfter,8);near(first.netAfter,3);assert.ok(forecast.days.slice(1).every(r=>r.collected===0&&r.tankAfter===8));
  actualMornings(c,forecast);
  until(c,31*DAY_SECONDS+90-START_SECONDS);const next=getVolcanicForecast(c.island,c.farm).days[0];
  assert.equal(next.day,33);assert.equal(next.year,2);assert.equal(next.seasonId,'spring');assert.equal(next.seasonDay,1);
});

test('each allocation of a single available water measure predicts the real first ripe second without spending it',()=>{
  const c=start();plantVolcanicFruit(c.island,c.farm,0,'cactus','standard');plantVolcanicFruit(c.island,c.farm,1,'grape','early');
  c.island.plots[0].moisture=.16;c.island.plots[1].moisture=.13;c.island.tank=1;
  const before=copy(c),f=getVolcanicForecast(c.island,c.farm);assert.deepEqual(c,before);
  for(const i of [0,1]){
    const p=f.plots[i],dry=copy(c),wet=copy(c);assert.ok(waterVolcanicPlot(wet.island,wet.farm,i).ok);assert.equal(wet.island.tank,0);
    assert.equal(firstRipe(dry,i),p.withoutWater.elapsed);assert.equal(firstRipe(wet,i),p.withWater.elapsed);
    assert.ok(p.minutesSaved>0);assert.equal(p.minutesSaved,(p.withoutWater.elapsed-p.withWater.elapsed)*1440/DAY_SECONDS);
    const actual=getVolcanicConditions(wet.farm);assert.equal(p.withWater.day,actual.day);assert.equal(p.withWater.minute,actual.minute);
  }
  const empty=f.plots[2];assert.equal(empty.withoutWater,null);assert.equal(empty.withWater,null);assert.equal(empty.minutesSaved,null);
});

test('already-ripe fruit, wet roots, an empty tank and absent players give actionable forecasts without changing the save',()=>{
  const c=start();plantVolcanicFruit(c.island,c.farm,0,'grape');plantVolcanicFruit(c.island,c.farm,1,'cactus','early');
  c.island.plots[0].maturity=1;c.island.plots[0].ripeness=1;c.island.plots[1].moisture=.95;
  leaveVolcanicGarden(c.island,c.farm);travel(c.farm,'highland');const prior=copy(c);
  const f=getVolcanicForecast(c.island,c.farm);assert.deepEqual(c,prior);assert.equal(f.plots[0].ripeNow,true);assert.equal(f.plots[0].withoutWater.elapsed,c.farm.elapsed);
  assert.equal(f.plots[0].withWater,null);assert.equal(f.plots[1].withWater,null);
  c.island.plots[1].moisture=.15;c.island.tank=0;assert.equal(getVolcanicForecast(c.island,c.farm).plots[1].withWater,null);
  advanceFarm(c.farm,40);const old=copy(c);getVolcanicForecast(c.island,c.farm);assert.deepEqual(c,old);
});

test('the lookout predicts each tended cultivar’s first harvest with its stored soil, shelter and visible leaves, before and after one real measure of net water',()=>{
  const c=start(),ctx={farm:c.farm,volcanicGarden:c.island};c.farm.coins=200;
  assert.ok(plantVolcanicFruit(c.island,c.farm,0,'grape','early').ok);
  assert.ok(plantVolcanicFruit(c.island,c.farm,1,'cactus','standard').ok);
  for(let i=0;i<3;i++)assert.ok(applyPlantCare(ctx,'island/island/0','feedN',3).ok);
  assert.ok(applyPlantCare(ctx,'island/island/0','shade',3).ok);
  assert.ok(applyPlantCare(ctx,'island/island/1','removePests',2).ok);c.island.tank=1;
  const original=copy(c),forecast=getVolcanicForecast(c.island,c.farm);assert.deepEqual(c,original);
  const plain=copy(c);delete plain.farm.plantCare;const old=getVolcanicForecast(plain.island,plain.farm);
  assert.deepEqual(forecast.days,old.days);assert.ok(forecast.plots[0].withoutWater.elapsed>old.plots[0].withoutWater.elapsed+30);
  for(const i of [0,1]){
    const dry=copy(c),wet=copy(c),p=forecast.plots[i];assert.ok(waterVolcanicPlot(wet.island,wet.farm,i).ok);
    assert.equal(p.withoutWater.elapsed,firstRipe(dry,i));
    assert.equal(p.withWater.elapsed,firstRipe(wet,i));assert.equal(wet.island.tank,0);
  }
});

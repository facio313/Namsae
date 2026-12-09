import assert from 'node:assert/strict';
import test from 'node:test';
import {createFarm,advanceFarm,travel,DAY_SECONDS,START_SECONDS,getConditions} from '../src/farm.js';
import {VOLCANIC_FRUITS,enterVolcanicGarden,leaveVolcanicGarden,getVolcanicConditions,restoreVolcanicGarden,advanceVolcanicGarden,plantVolcanicFruit,volcanicWaterSupply,collectVolcanicDew,waterVolcanicPlot,harvestVolcanicFruit} from '../src/volcanic-garden.js';

const copy=x=>JSON.parse(JSON.stringify(x));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} differs from ${b}`);
function setup(){const farm=createFarm();travel(farm,'coast');const island=restoreVolcanicGarden(null,farm);assert.ok(enterVolcanicGarden(island,farm).first);return {farm,island};}
function tick(c,seconds){advanceFarm(c.farm,seconds);advanceVolcanicGarden(c.island,c.farm);}
function plant(c,i,id,v='standard',token=null){return plantVolcanicFruit(c.island,c.farm,i,id,v,token);}
function gatherAndWater(c){collectVolcanicDew(c.island,c.farm);for(const [i,p] of c.island.plots.entries())if(p.fruitId&&p.moisture<.35)waterVolcanicPlot(c.island,c.farm,i);}

test('only taking the coastal boat supplies four distinct starts and initial water, once',()=>{
  const farm=createFarm(),island=restoreVolcanicGarden(null,farm);const ordinary=copy({seeds:farm.seeds,harvests:farm.harvests,regions:farm.regions});
  assert.equal(enterVolcanicGarden(island,farm).ok,false);assert.equal(plantVolcanicFruit(island,farm,0,'cactus').ok,false);
  travel(farm,'coast');assert.equal(collectVolcanicDew(island,farm).ok,false);assert.ok(enterVolcanicGarden(island,farm).first);
  assert.equal(island.tank,3);assert.deepEqual(island.saplings,{cactus:{standard:1,early:1},grape:{standard:1,early:1}});
  assert.equal(enterVolcanicGarden(island,farm).ok,false);assert.ok(plantVolcanicFruit(island,farm,0,'cactus').ok);
  assert.equal(plantVolcanicFruit(island,farm,0,'cactus').ok,false);assert.equal(island.saplings.cactus.standard,0);
  assert.equal(plantVolcanicFruit(island,farm,1,'cactus').ok,false);
  assert.ok(leaveVolcanicGarden(island,farm).ok);assert.equal(waterVolcanicPlot(island,farm,0).ok,false);
  assert.equal(enterVolcanicGarden(island,farm).first,false);assert.equal(island.saplings.cactus.standard,0);
  travel(farm,'meadow');advanceVolcanicGarden(island,farm);travel(farm,'coast');assert.equal(island.visiting,false);
  assert.equal(plantVolcanicFruit(island,farm,1,'grape').ok,false);
  assert.deepEqual({seeds:farm.seeds,harvests:farm.harvests,regions:farm.regions},ordinary);
});

test('the arid island has its own weather, seasonal heat and sunny midday after coastal dawn fog',()=>{
  const at=(day,h)=>getVolcanicConditions({elapsed:(day-1)*DAY_SECONDS+h*DAY_SECONDS/24-START_SECONDS});
  const fog=at(1,8.5),noon=at(1,13),night=at(2,2);
  assert.equal(fog.phase,'dawn');assert.equal(fog.weatherId,'mist');assert.equal(noon.phase,'day');assert.equal(noon.weatherId,'clear');assert.equal(night.phase,'night');
  assert.ok(fog.humidity>noon.humidity);assert.ok(noon.temperature>night.temperature+5);
  const days=Array.from({length:32},(_,i)=>at(i+1,12));
  assert.equal(days.filter(d=>d.weatherId==='rain').length,2);assert.ok(days[8].temperature>days[24].temperature+9);
  const farm=createFarm();travel(farm,'coast');advanceFarm(farm,240);
  assert.notEqual(getVolcanicConditions(farm).weatherId,getConditions(farm).weatherId);
  assert.equal(getVolcanicConditions(farm).day,getConditions(farm).day);
});

test('dawn-only net catch moves whole measures into a bounded tank, and watering affects one pit once',()=>{
  const c=setup(),{island:s,farm:f}=c;tick(c,6);near(s.dew,.36);assert.equal(collectVolcanicDew(s,f).ok,false);
  tick(c,200);near(s.dew,.36); // Day 2 now at 05:00 after a dry evening and night.
  tick(c,40);near(s.dew,1.16);const row=collectVolcanicDew(s,f);assert.equal(row.water,1);assert.equal(s.tank,4);near(s.dew,.16);
  assert.equal(collectVolcanicDew(s,f).ok,false);
  const before=s.plots.map(p=>p.moisture);const revision=s.plots[1].revision;
  assert.ok(waterVolcanicPlot(s,f,1,revision).ok);assert.equal(s.tank,3);assert.equal(s.plots[0].moisture,before[0]);near(s.plots[1].moisture,Math.min(1,before[1]+.6));
  assert.equal(waterVolcanicPlot(s,f,1,revision).ok,false);assert.equal(waterVolcanicPlot(s,f,1).ok,false);
  leaveVolcanicGarden(s,f);travel(f,'highland');tick(c,DAY_SECONDS*12);assert.equal(s.dew,4);
  assert.equal(collectVolcanicDew(s,f).ok,false);travel(f,'coast');enterVolcanicGarden(s,f);s.tank=7;
  assert.equal(collectVolcanicDew(s,f).water,1);assert.equal(s.tank,8);assert.equal(s.dew,3);assert.equal(collectVolcanicDew(s,f).ok,false);
});

test('the net displays only full tenths and the dippers that fit in the shared tank',()=>{
  const {farm,island}=setup();
  for(const [tank,dew,shown,count] of [[0,.999,.9,0],[0,1.0001,1,1],[7,3.91,3.9,1],[8,3.91,3.9,0]]){
    island.tank=tank;island.dew=dew;
    assert.deepEqual(volcanicWaterSupply(island),{tank,capacity:8,dew:shown,collectable:count});
    const result=collectVolcanicDew(island,farm);
    assert.equal(result.water??0,count);assert.equal(island.tank,tank+count);near(island.dew,dew-count);
  }
});

test('all four cultivars can fruit in the first year; harvesting leaves roots for another crop and preserves mainland registers',()=>{
  const c=setup(),{farm:f,island:s}=c;const seeds=copy(f.seeds),ordinary=copy(f.harvests);let coins=f.coins;
  for(const [i,id,v] of [[0,'cactus','early'],[1,'grape','standard'],[2,'grape','early']])assert.ok(plant(c,i,id,v).ok);
  const first={};for(let day=1;day<=8;day++){
    gatherAndWater(c);tick(c,DAY_SECONDS);
    for(const [i,p] of s.plots.entries())if(p.ripeness===1){
      const id=p.fruitId+'/'+p.varietyId;first[id]??=day;
      const revision=p.revision,r=harvestVolcanicFruit(s,f,i,revision);assert.ok(r.ok);coins+=r.coins;
      assert.equal(f.coins,coins);assert.equal(p.maturity,1);assert.equal(p.ripeness,0);
      assert.equal(harvestVolcanicFruit(s,f,i,revision).ok,false);assert.equal(harvestVolcanicFruit(s,f,i).ok,false);
    }
  }
  assert.ok(first['cactus/early']<=3);assert.ok(first['grape/early']<first['grape/standard']);
  assert.ok(s.harvests.cactus.early>=2*VOLCANIC_FRUITS.cactus.varieties.early.quantity);
  const replacing=plant(c,0,'cactus','standard');assert.ok(replacing.needsConfirmation);
  assert.ok(plant(c,0,'cactus','standard',replacing.replaceToken).ok);assert.equal(s.saplings.cactus.early,1);
  leaveVolcanicGarden(s,f);travel(f,'highland');tick(c,DAY_SECONDS*14);assert.equal(s.plots[0].ripeness,1);
  travel(f,'coast');enterVolcanicGarden(s,f);const last=harvestVolcanicFruit(s,f,0);assert.ok(last.ok);coins+=last.coins;
  for(const values of Object.values(s.harvests))assert.ok(Object.values(values).every(n=>n>0));
  assert.equal(f.coins,coins);assert.deepEqual(f.seeds,seeds);assert.deepEqual(f.harvests,ordinary);
});

test('replacement confirmation expires if conditions or the plant changed and never consumes a second sapling',()=>{
  const c=setup(),{island:s,farm:f}=c;assert.ok(plant(c,0,'grape').ok);
  const a=plant(c,0,'cactus','early');assert.ok(a.needsConfirmation);const stocks=copy(s.saplings);
  tick(c,DAY_SECONDS*3);const stale=plant(c,0,'cactus','early',a.replaceToken);
  assert.equal(stale.ok,false);assert.ok(stale.needsConfirmation);assert.notEqual(stale.replaceToken,a.replaceToken);
  assert.deepEqual(s.saplings,stocks);assert.equal(s.plots[0].fruitId,'grape');
  assert.ok(plant(c,0,'cactus','early',stale.replaceToken).ok);assert.equal(s.saplings.grape.standard,1);
  assert.equal(plant(c,0,'cactus','early',stale.replaceToken).ok,false);
  for(const bad of [-1,3,'0',null])assert.equal(waterVolcanicPlot(s,f,bad).ok,false);
  const old=copy(s);assert.equal(plant(c,2,'__proto__').ok,false);assert.deepEqual(s,old);
});

test('weather-phased growth, soil and net collection agree after frames, sleep, reload and multiple unvisited years',()=>{
  const a=setup(),{island:s}=a;plant(a,0,'cactus');plant(a,1,'grape','early');
  const b={farm:copy(a.farm),island:restoreVolcanicGarden(copy(s),a.farm)};
  for(const duration of [16.125,121.5,319.375,1770.875]){
    tick(a,duration);let left=duration;while(left>0){const part=Math.min(4.25,left);tick(b,part);left-=part;}
    b.island=restoreVolcanicGarden(copy(b.island),b.farm);assert.equal(s.elapsed,b.island.elapsed);near(s.dew,b.island.dew);
    for(const [i,p] of s.plots.entries())for(const k of ['moisture','maturity','ripeness'])near(p[k],b.island.plots[i][k]);
  }
  const year=32*DAY_SECONDS;tick(a,year*30000+115);tick(b,year*3+115);
  near(s.dew,b.island.dew);
  for(const [i,p] of s.plots.entries())for(const k of ['moisture','maturity','ripeness'])near(p[k],b.island.plots[i][k]);
  assert.equal(s.plots[0].ripeness,1);const before=copy(s);advanceVolcanicGarden(s,a.farm);assert.deepEqual(s,before);
});

test('dry hardy pads continue while irrigation speeds grape roots; recovery does not reissue the starter pack',()=>{
  const dry=setup(),wet=setup();
  for(const c of [dry,wet]){
    plant(c,0,'cactus');plant(c,1,'grape');for(const p of c.island.plots)p.moisture=0;
  }
  waterVolcanicPlot(wet.island,wet.farm,1);tick(dry,120);tick(wet,120);
  assert.ok(dry.island.plots[0].maturity>dry.island.plots[1].maturity);assert.ok(wet.island.plots[1].maturity>dry.island.plots[1].maturity);
  const saved=copy(dry.island);saved.plots[2]={fruitId:'unknown',moisture:Infinity};saved.saplings.cactus.standard=-5;
  saved.harvests.grape.early=4;saved.dew=100;delete saved.tank;
  const restored=restoreVolcanicGarden(saved,dry.farm);assert.equal(restored.visiting,true);assert.equal(restored.saplings.cactus.standard,0);assert.equal(restored.plots[2].fruitId,null);
  assert.equal(restored.harvests.grape.early,4);assert.equal(restored.dew,4);assert.equal(restored.tank,0);
  travel(dry.farm,'meadow');assert.equal(restoreVolcanicGarden(saved,dry.farm).visiting,false);
  const old=restoreVolcanicGarden(undefined,dry.farm);assert.equal(old.visited,false);assert.equal(old.elapsed,dry.farm.elapsed);
});

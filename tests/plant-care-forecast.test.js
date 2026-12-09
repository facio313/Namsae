import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,advanceFarm,plant,travel} from '../src/farm.js';
import {restoreHomestead,installFixture} from '../src/homestead.js';
import {restoreBorders} from '../src/flower-borders.js';
import {restoreIrrigation,connectDrip} from '../src/irrigation.js';
import {advanceGarden} from '../src/garden-clock.js';
import {restoreVolcanicGarden,advanceVolcanicGarden} from '../src/volcanic-garden.js';
import {restoreSeedTrays,advanceTrays} from '../src/seed-trays.js';
import {restoreOrchard,plantTree,waterTree} from '../src/orchard.js';
import {restoreGrafts,advanceGrafts,cutScion,attachScion} from '../src/orchard-grafts.js';
import {emptyPlantCare} from '../src/plant-care-state.js';
import {careSelection,inspectPlantCare,previewPlantCare,forecastPlantCare,applyPlantCare} from '../src/plant-care.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
function six(){
  const farm=createFarm(),home=restoreHomestead(),irrigation=restoreIrrigation(null,farm),borders=restoreBorders(null,farm);
  farm.coins=70;
  assert.ok(installFixture(home,farm,'west','barrel').ok);
  assert.ok(connectDrip(irrigation,home,farm,'west',0).ok);
  home.sites.meadow.west.rain=24;
  plant(farm,0,5,'pea','early');
  const bed=farm.regions.meadow.beds[0];
  for(const cell of bed){cell.growth=.16;cell.moisture=.32;}
  farm.plantCare={...emptyPlantCare(),xp:43};
  return {farm,home,irrigation,borders};
}
test('one-day paired forecast matches actual drip, crop, atmosphere, soil and damage states at every time sample',()=>{
  const ctx=six(),selection=careSelection(ctx,'bed/meadow/0/0',6),clean=structuredClone(ctx);
  const q=previewPlantCare(ctx,selection,'feedN',3),f=forecastPlantCare(ctx,selection,'feedN',3,{token:q.token});
  assert.equal(f.ok,true,f.message);assert.equal(f.targets.length,6);assert.equal(f.points.length,7);assert.equal(f.cost,18);
  assert.deepEqual(ctx,clean);assert.equal(f.token,q.token);
  const untreated=structuredClone(ctx),treated=structuredClone(ctx);
  assert.ok(applyPlantCare(treated,selection,'feedN',3).ok);
  let last=0;
  for(const [i,point] of f.points.entries()){
    const span=point.offset-last;
    for(const [side,branch] of [['untreated',untreated],['treated',treated]]){
      if(i)advanceGarden(branch.farm,branch.borders,branch.home,branch.irrigation,span);
      const actual=inspectPlantCare(branch,selection);
      for(const metric of actual.metrics)close(point[side][metric.id],metric.value);
      for(const [j,target] of actual.targets.entries()){
        assert.equal(point[side+'ByTarget'][j].key,target.key);
        close(point[side+'ByTarget'][j].growth,target.growth*100);
      }
    }
    last=point.offset;
  }
  assert.ok(f.points.some(p=>p.phase==='night'));assert.ok(f.points.some(p=>p.phase==='day'));
  assert.ok(treated.irrigation.gardens.meadow.pulses>0);
  assert.ok(f.points[0].treated.salinity>f.points[0].untreated.salinity);
});
test('island fruit and an indoor propagation tray predict their real reservoir and canopy without touching the original',()=>{
  const ctx={farm:createFarm()};travel(ctx.farm,'coast');
  const garden=ctx.volcanicGarden=restoreVolcanicGarden(null,ctx.farm);
  Object.assign(garden,{visiting:true,visited:true,tank:2});
  Object.assign(garden.plots[0],{fruitId:'grape',varietyId:'early',maturity:1,ripeness:.12,moisture:.27});
  const key='island/island/0',r=forecastPlantCare(ctx,key,'sprinkle',2);
  assert.equal(r.ok,true);assert.equal(r.waterCost,2);assert.equal(garden.tank,2);assert.equal(garden.plots[0].ripeness,.12);
  assert.equal(r.points[0].untreatedByTarget[0].development.stage,'bloom');
  assert.equal(r.points[0].untreatedByTarget[0].development.nutrientPhase,'fruit');
  const copy=structuredClone(ctx);applyPlantCare(copy,key,'sprinkle',2);
  advanceFarm(copy.farm,240);advanceVolcanicGarden(copy.volcanicGarden,copy.farm);
  close(r.points.at(-1).treated.fruitProgress,copy.volcanicGarden.plots[0].ripeness*100);
  close(r.points.at(-1).treated.moisture,copy.volcanicGarden.plots[0].moisture*100);
  assert.ok(r.metrics.some(m=>m.id==='fruitProgress'));
  const indoor={farm:createFarm()};indoor.seedTrays=restoreSeedTrays(null,indoor.farm);
  const tray=indoor.seedTrays.gardens.meadow;tray.moisture=.22;
  tray.cells[0]={cropId:'tomato',varietyId:'early',growth:0};
  const t=forecastPlantCare(indoor,'tray/meadow/0','sprinkle',3);
  assert.ok(t.ok);assert.ok(!t.metrics.some(m=>m.id==='fruitProgress'));
  applyPlantCare(indoor,'tray/meadow/0','sprinkle',3);
  advanceFarm(indoor.farm,240);advanceTrays(indoor.seedTrays,indoor.farm);
  close(t.points.at(-1).treated.moisture,tray.moisture*100);
});
test('stale, unaffordable, empty and unsupported forecast requests leave the entire live game intact',()=>{
  const ctx=six(),s=careSelection(ctx,'bed/meadow/0/0',6),q=previewPlantCare(ctx,s,'shade',2);
  assert.ok(applyPlantCare(ctx,s,'mulch',1).ok);
  ctx.farm.coins=0;const before=structuredClone(ctx);
  assert.equal(forecastPlantCare(ctx,s,'shade',2,{token:q.token}).ok,false);
  assert.equal(forecastPlantCare(ctx,s,'compost',1).ok,false);
  assert.equal(forecastPlantCare(ctx,'bed/meadow/3/5','water').ok,false);
  assert.equal(forecastPlantCare(ctx,s,'shade',2,{seconds:999999999}).ok,false);
  assert.deepEqual(ctx,before);
});

test('a mature trunk and an attached cutting forecast maturation, graft union, and fruit as distinct native quantities',()=>{
  const farm=createFarm();farm.coins=200;
  const orchard=restoreOrchard(null,farm),grafts=restoreGrafts(null,orchard,farm),ctx={farm,orchard,grafts};
  assert.ok(plantTree(orchard,farm,1,'plum','early').ok);
  for(let span=0;orchard.gardens.meadow[1].maturity<1&&span<100;span++){
    waterTree(orchard,farm,1);advanceFarm(farm,36);advanceGrafts(grafts,orchard,farm);
  }
  assert.equal(orchard.gardens.meadow[1].maturity,1);
  waterTree(orchard,farm,1);assert.ok(cutScion(grafts,orchard,farm,1,grafts.revision).ok);
  assert.ok(attachScion(grafts,orchard,farm,0,grafts.revision).ok);
  const trunk='tree/meadow/0',branch='graft/meadow/0';farm.plantCare??=emptyPlantCare();farm.plantCare.xp=6;
  assert.ok(applyPlantCare(ctx,trunk,'drain',3).ok);
  const selection=careSelection(ctx,trunk,2,[trunk,branch]),original=structuredClone(ctx);
  const forecast=forecastPlantCare(ctx,selection,'water',2,{seconds:40,step:10});
  assert.ok(forecast.ok,forecast.message);assert.deepEqual(ctx,original);
  assert.equal(forecast.metrics.find(m=>m.id==='growth').label,'원줄기 성체화');
  assert.equal(forecast.metrics.find(m=>m.id==='graftUnion').label,'접가지 유합');
  const dry=structuredClone(ctx),wet=structuredClone(ctx);assert.ok(applyPlantCare(wet,selection,'water',2).ok);
  let prior=0;
  for(const point of forecast.points){
    for(const [side,live] of [['untreated',dry],['treated',wet]]){
      for(let s=prior;s<point.offset;s++){advanceFarm(live.farm,1);advanceGrafts(live.grafts,live.orchard,live.farm);}
      const source=live.orchard.gardens.meadow[0],cutting=live.grafts.gardens.meadow[0];
      const t=point[side+'ByTarget'].find(t=>t.key===trunk),g=point[side+'ByTarget'].find(t=>t.key===branch);
      close(point[side].growth,source.maturity*100);close(t.growth,source.maturity*100);
      close(point[side].graftUnion,cutting.union*100);close(g.graftUnion,cutting.union*100);
      assert.equal(g.growth,undefined);assert.equal(t.graftUnion,undefined);
      close(t.fruitProgress,source.ripeness*100);close(g.fruitProgress,cutting.ripeness*100);
    }
    prior=point.offset;
  }
  assert.equal(forecast.points[0].untreated.growth,100);assert.equal(forecast.points[0].untreated.graftUnion,0);
  assert.ok(forecast.points.at(-1).treated.graftUnion>forecast.points[0].treated.graftUnion);
  for(const [key,label] of [[trunk,'원줄기 성체화'],[branch,'접가지 유합']]){
    const single=forecastPlantCare(ctx,key,'water',2,{seconds:1,step:1});
    assert.equal(single.metrics.find(m=>m.id==='growth').label,label);
    assert.ok(!single.metrics.some(m=>m.id==='graftUnion'));assert.equal(single.points[0].treated.growth,key===trunk?100:0);
  }
});

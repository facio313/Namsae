import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceFarm,createFarm,DAY_SECONDS,START_SECONDS,plant,restoreFarm,travel} from '../src/farm.js';
import {careSelection,inspectPlantCare,previewPlantCare,applyPlantCare,forecastPlantCare} from '../src/plant-care.js';
import {createJournal} from '../src/journal.js';
import {exportGame,parseGameFile} from '../src/save-game.js';
import {advanceTrays,restoreSeedTrays} from '../src/seed-trays.js';
import {restorePaddy} from '../src/rice-paddy.js';
import {restoreMistGarden,enterMistGarden,plantMistRoot,setMistShade,advanceMistGarden} from '../src/mist-garden.js';
import {restorePotYard,placePot,advancePotYard} from '../src/pot-yard.js';
import {getMistConditions,getVolcanicConditions} from '../src/excursion-weather.js';
import {careWeather} from '../src/plant-care-water.js';
const key='bed/meadow/3/5';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const row=(ctx,id=key)=>inspectPlantCare(ctx,id).targets[0];
const act=(ctx,id,action,dose=2)=>{
  const q=previewPlantCare(ctx,id,action,dose);
  assert.equal(q.ok,true,q.message);
  const r=applyPlantCare(ctx,id,action,dose,q.token);assert.equal(r.ok,true,r.message);return r;
};
function dryBed(){
  const farm=createFarm();farm.regions.meadow.greenhouseBed=3;
  plant(farm,3,5,'carrot');farm.regions.meadow.beds[3][5].moisture=.20;
  advanceFarm(farm,7);
  return {farm};
}
test('coastal soil replacement and flushing keep their measured material loss, in-transit water and rain history through rest and a portable save',()=>{
  const farm=createFarm(),ctx={farm},key='bed/coast/0/0',rainStarts=DAY_SECONDS-START_SECONDS;
  travel(farm,'coast');assert.ok(plant(farm,0,0,'tomato').ok);
  advanceFarm(farm,rainStarts-31);
  const original=row(ctx,key);
  act(ctx,key,'clean',2);const clean=row(ctx,key);
  close(original.readings.organic-clean.readings.organic,3);
  close(original.readings.pollution-clean.readings.pollution,17);
  for(const id of ['nitrogen','phosphorus','potassium','moisture'])close(original.readings[id],clean.readings[id]);
  act(ctx,key,'sprinkle',2);
  const waiting=row(ctx,key),forecast=forecastPlantCare(ctx,key,'rinse',2,{step:30});
  assert.ok(forecast.ok,forecast.message);act(ctx,key,'rinse',2);
  const flushed=row(ctx,key);
  for(const [id,delta] of Object.entries({salinity:-16,nitrogen:-4,phosphorus:-1.6,potassium:-2.4,organic:0,moisture:20}))
    close(flushed.readings[id]-waiting.readings[id],delta);
  assert.deepEqual(flushed.infiltration,waiting.infiltration);
  const reloaded=world=>{
    const file=exportGame({farm:world.farm,journal:createJournal()});assert.ok(file.ok,file.message);
    const loaded=parseGameFile(file.text);assert.ok(loaded.ok);return {farm:loaded.data.farm};
  };
  const sameReading=(a,b)=>{
    for(const id of ['surfaceMoisture','moisture','organic','pollution','salinity','nitrogen','phosphorus','potassium'])close(a[id],b[id]);
  };
  let rest=reloaded(ctx),last=0;
  for(const point of forecast.points){
    advanceFarm(rest.farm,point.offset-last);
    for(let i=last;i<point.offset;i++){
      const prior=ctx.farm.elapsed===rainStarts-1?row(ctx,key).readings:null;
      advanceFarm(farm,1);
      if(prior){
        const onset=row(ctx,key);assert.equal(onset.climate.weatherId,'rain');
        for(const id of ['pollution','salinity','nitrogen','potassium'])assert.ok(Math.abs(onset.readings[id]-prior[id])<.15,id);
        assert.ok(Math.abs(onset.readings.surfaceMoisture-prior.surfaceMoisture)<2);
      }
    }
    sameReading(row(ctx,key).readings,point.treated);sameReading(row(rest,key).readings,point.treated);
    last=point.offset;
  }
  for(const days of [1,4,12,15]){
    advanceFarm(rest.farm,days*DAY_SECONDS);rest=reloaded(rest);
    for(let i=0;i<days;i++)advanceFarm(farm,DAY_SECONDS);
    sameReading(row(ctx,key).readings,row(rest,key).readings);
    close(row(ctx,key).growth,row(rest,key).growth);
    assert.equal(row(rest,key).infiltration.pending,0);
  }
});
test('surface sprinkling wets the top before water reaches real roots and revives growth',()=>{
  const ctx=dryBed(),control={farm:structuredClone(ctx.farm)},deep={farm:structuredClone(ctx.farm)};
  const before=row(ctx),r=act(ctx,key,'sprinkle',3),wet=row(ctx);
  assert.ok(r.transitSeconds>0);
  assert.ok(wet.readings.surfaceMoisture>before.readings.surfaceMoisture+25);
  assert.equal(wet.moisture,before.moisture);
  assert.ok(wet.infiltration.pending>10);
  act(deep,key,'water',2);
  assert.ok(row(deep).moisture>before.moisture+.26);
  assert.ok(wet.readings.surfaceMoisture>row(deep).readings.surfaceMoisture);
  advanceFarm(ctx.farm,r.transitSeconds);advanceFarm(control.farm,r.transitSeconds);
  const actual=row(ctx),untreated=row(control);
  close(actual.moisture-untreated.moisture,wet.infiltration.pending/100);
  assert.ok(actual.growth>untreated.growth);
  assert.equal(actual.infiltration.pending,0);
  assert.ok(actual.readings.surfaceMoisture<wet.readings.surfaceMoisture);
});
test('a saved half-finished infiltration, a second sprinkle and bulk vs small time steps deliver equal volume',()=>{
  const ctx=dryBed();act(ctx,key,'sprinkle',2);
  advanceFarm(ctx.farm,9);act(ctx,key,'sprinkle',1);
  advanceFarm(ctx.farm,4);
  const a={farm:restoreFarm(JSON.stringify(ctx.farm))},b={farm:structuredClone(ctx.farm)};
  assert.ok(row(a).infiltration.duration>0);assert.deepEqual(a.farm,b.farm);
  advanceFarm(a.farm,61);for(let t=0;t<61;t++)advanceFarm(b.farm,1);
  close(row(a).growth,row(b).growth);close(row(a).moisture,row(b).moisture);
  close(row(a).readings.surfaceMoisture,row(b).readings.surfaceMoisture);assert.equal(row(a).infiltration.pending,0);
});
test('surface flow from one dry tray plug reaches the shared reservoir and all seedlings through split or sleep',()=>{
  const ctx={farm:createFarm()};ctx.seedTrays=restoreSeedTrays(null,ctx.farm);
  const box=ctx.seedTrays.gardens.meadow;
  box.cells=[0,1,2].map(()=>({cropId:'tomato',varietyId:'standard',growth:.1}));box.moisture=.18;
  const q=act(ctx,'tray/meadow/0','sprinkle',3);
  assert.equal(q.sharedSites.length,2);assert.equal(box.moisture,.18);
  const split=structuredClone(ctx),unwatered=structuredClone(ctx);delete unwatered.farm.plantCare;
  advanceFarm(ctx.farm,61);advanceTrays(ctx.seedTrays,ctx.farm);
  advanceFarm(unwatered.farm,61);advanceTrays(unwatered.seedTrays,unwatered.farm);
  for(let t=0;t<61;t++){advanceFarm(split.farm,1);advanceTrays(split.seedTrays,split.farm);}
  close(box.moisture,split.seedTrays.gardens.meadow.moisture);
  close(box.cells[2].growth,split.seedTrays.gardens.meadow.cells[2].growth);
  assert.ok(box.cells[2].growth>unwatered.seedTrays.gardens.meadow.cells[2].growth);
});
test('actual climate drives the exterior surface and rain stays outside a roof',()=>{
  const farm=createFarm(),ctx={farm};farm.regions.meadow.greenhouseBed=1;
  // Two untreated cells use equal initial root moisture for a surface-only observation.
  const outdoor=farm.regions.meadow.beds[0][0],indoor=farm.regions.meadow.beds[1][0];
  outdoor.moisture=indoor.moisture=.51;
  farm.elapsed=2*240+36;
  const outside=row(ctx,'bed/meadow/0/0'),inside=row(ctx,'bed/meadow/1/0');
  assert.equal(outside.climate.weatherId,'rain');
  assert.ok(outside.readings.surfaceMoisture>inside.readings.surfaceMoisture+20);
  assert.equal(inside.moisture,outside.moisture);
  assert.deepEqual(careWeather({habitat:'mist'},farm.elapsed),getMistConditions(farm));
  assert.deepEqual(careWeather({habitat:'island'},farm.elapsed),getVolcanicConditions(farm));
  assert.equal(outside.layers[2].id,'subsoil');
});
test('a flooded rice paddy exposes its actual water level instead of a duplicate dry-surface control',()=>{
  const farm=createFarm(),paddy=restorePaddy(null,farm),ctx={farm,paddy};
  const plot=paddy.plots[0];plot.varietyId='yeoul';plot.growth=.33;plot.water=.42;
  const view=inspectPlantCare(ctx,careSelection(ctx,'rice/meadow/0'));
  assert.equal(view.metrics.find(m=>m.id==='moisture')?.value,42);
  assert.ok(!view.metrics.some(m=>m.id==='surfaceMoisture'));
  assert.ok(!view.actions.some(a=>a.id==='sprinkle'));
  assert.equal(applyPlantCare(ctx,'rice/meadow/0','sprinkle',1).ok,false);
  assert.equal(plot.water,.42);
});

test('the real forest mat and courtyard awning intercept rain before it reaches the surface without discarding applied water or previous marks',()=>{
  const farm=createFarm(),forest={farm,mistGarden:restoreMistGarden(null,farm)};
  const woodland=forest.mistGarden;
  assert.ok(enterMistGarden(woodland,farm).ok);assert.ok(plantMistRoot(woodland,farm,0,'ginger','standard',0).ok);
  advanceFarm(farm,150);advanceMistGarden(woodland,farm);woodland.plots[0].moisture=.18;
  const yardFarm=createFarm(),potYard=restorePotYard(null,yardFarm),courtyard={farm:yardFarm,potYard};
  assert.ok(placePot(potYard,yardFarm,4.5,12).ok);
  Object.assign(potYard.gardens.meadow[0],{cropId:'pea',varietyId:'standard',moisture:.3,growth:.05});
  advanceFarm(yardFarm,390);advancePotYard(potYard,yardFarm);
  for(const [open,id,protect,tick,through] of [
    [forest,'mist/mist/0',c=>setMistShade(c.mistGarden,c.farm,0,true,c.mistGarden.plots[0].revision),c=>advanceMistGarden(c.mistGarden,c.farm),49],
    [courtyard,'pot/meadow/0',c=>placePot(c.potYard,c.farm,4.5,10.5,0),c=>advancePotYard(c.potYard,c.farm),68],
  ]){
    assert.ok(applyPlantCare(open,id,'sprinkle',1).ok);
    const shaded=structuredClone(open);assert.ok(protect(shaded).ok);
    const old=row(open,id),sheltered=row(shaded,id);
    close(old.readings.surfaceMoisture,sheltered.readings.surfaceMoisture);close(old.readings.disease,sheltered.readings.disease);
    assert.deepEqual(old.infiltration,sheltered.infiltration);
    for(const ctx of [open,shaded]){advanceFarm(ctx.farm,60);tick(ctx);}
    const a=row(open,id),b=row(shaded,id);
    assert.equal(a.climate.weatherId,'rain');assert.equal(Math.round(b.precipitationAccess*100),through);
    assert.ok(b.moisture<a.moisture-.15);assert.ok(b.readings.surfaceMoisture<a.readings.surfaceMoisture-1.5);
    assert.ok(b.readings.wind<a.readings.wind);
    const cause=inspectPlantCare(shaded,id).findings.find(f=>f.metricId==='surfaceMoisture').cause;
    assert.ok(cause.includes('약 '+through+'%'));
  }
});

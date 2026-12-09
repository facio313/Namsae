import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,advanceFarm} from '../src/farm.js';
import {pestTargets,leafAt,careFactorsAt,forCareInterval} from '../src/plant-care-state.js';
import {careHabitat} from '../src/plant-care-water.js';
import {applyPlantCare,inspectPlantCare,forecastPlantCare} from '../src/plant-care.js';
const close=(a,b,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<tolerance,a+' ≠ '+b);
const key='bed/coast/0/0';
function planting(cropId){
  const farm=createFarm();farm.regionId='coast';farm.coins=400;
  Object.assign(farm.regions.coast.beds[0][0],{cropId,varietyId:'standard',growth:.17,moisture:.74});
  return {farm};
}
test('in identical air a wetland crop, fragrant herb, cereal terrace and early cultivar use their own exposure thresholds',()=>{
  const soil={values:{drainage:64,pollution:16,nitrogen:66}},air={temperature:25,humidity:86,wind:2.8};
  const pressure=(cropId,varietyId='standard')=>pestTargets({key,cropId,varietyId},soil,air,.92,true);
  const herb=pressure('lavender'),wet=pressure('taro'),rice=pressure('rice'),early=pressure('carrot','early'),ordinary=pressure('carrot');
  assert.ok(herb.disease>wet.disease+30);
  assert.deepEqual(herb.drivers.disease.slice(0,2).map(d=>[d.metricId,d.bound,d.direction]),[['humidity',61,'above'],['moisture',53,'above']]);
  assert.equal(wet.drivers.disease.some(d=>d.metricId==='moisture'||d.metricId==='humidity'),false);
  assert.equal(rice.drivers.disease.some(d=>d.metricId==='moisture'||d.metricId==='drainage'),false);
  assert.ok(early.pests>ordinary.pests+1.8);
  assert.equal(early.drivers.pests.find(d=>d.metricId==='nitrogen').bound,62);
});
test('established and unworked leaves cross a real midnight rain front without an instantaneous jump in visible marks',()=>{
  const ctx=planting('lavender'),{farm}=ctx;
  assert.ok(applyPlantCare(ctx,key,'removePests',1).ok);advanceFarm(farm,155);
  const from=inspectPlantCare(ctx,key).targets[0];
  advanceFarm(farm,1);const rainy=inspectPlantCare(ctx,key).targets[0];
  assert.equal(from.climate.weatherId,'cloudy');assert.equal(rainy.climate.weatherId,'rain');
  assert.ok(rainy.readings.diseaseRisk>from.readings.diseaseRisk+8);
  close(from.readings.disease,rainy.readings.disease,.45);close(from.readings.pests,rainy.readings.pests,.20);
  const site={...careHabitat(farm,key),key,cropId:'lavender',varietyId:'standard',moisture:.55};
  for(const state of [null,farm.plantCare]){
    const left=leafAt(state,site,156-1e-6),right=leafAt(state,site,156);
    close(left.disease,right.disease,1e-5);close(left.pests,right.pests,1e-5);
  }
  advanceFarm(farm,45);assert.ok(inspectPlantCare(ctx,key).targets[0].readings.disease>rainy.readings.disease+1);
});
test('a full day of genuine input and weather matches each predicted risk, mark and growth sample before and after ventilation',()=>{
  const ctx=planting('lavender'),{farm}=ctx;
  assert.ok(applyPlantCare(ctx,key,'removePests',1).ok);advanceFarm(farm,125);
  const forecast=forecastPlantCare(ctx,key,'vent',2,{seconds:240,step:15});assert.ok(forecast.ok,forecast.message);
  const change={farm:structuredClone(farm)};assert.ok(applyPlantCare(change,key,'vent',2).ok);
  let elapsed=0;
  for(const point of forecast.points){
    while(elapsed<point.offset){advanceFarm(farm,1);advanceFarm(change.farm,1);elapsed++;}
    for(const [real,predicted] of [[ctx,point.untreatedByTarget[0]],[change,point.treatedByTarget[0]]]){
      const target=inspectPlantCare(real,key).targets[0];close(target.growth*100,predicted.growth);
      for(const id of ['pests','disease','pestRisk','diseaseRisk','moisture'])close(target.readings[id],predicted[id]);
    }
  }
});

test('the native clock refreshes its current exposure sample when the physical roof or ordinary compost changes in the same game second',()=>{
  const ctx=planting('tomato'),{farm}=ctx,region=farm.regions.coast,options={varietyId:'standard'};
  assert.ok(applyPlantCare(ctx,key,'shade',3).ok);assert.ok(applyPlantCare(ctx,key,'feedP',2).ok);
  function rate(){
    let measured;
    forCareInterval(farm,key,'tomato',farm.elapsed,1,(_,f)=>{measured=f;},options);
    assert.deepEqual(measured,careFactorsAt(farm,key,'tomato',farm.elapsed,options));
    return measured.growth;
  }
  const outside=rate();region.greenhouseBed=0;const roofed=rate();assert.notEqual(outside,roofed);
  region.care[0].compostHarvests=3;assert.notEqual(rate(),roofed);
});

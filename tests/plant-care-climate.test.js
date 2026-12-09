import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceFarm,createFarm} from '../src/farm.js';
import {inspectPlantCare,previewPlantCare,applyPlantCare} from '../src/plant-care.js';
import {careFactorsAt,forCareInterval} from '../src/plant-care-state.js';
const read=(ctx,key)=>inspectPlantCare(ctx,key).targets[0];
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
function bed(region,day,cropId='lettuce'){
  const farm=createFarm(),key='bed/'+region+'/0/0';
  farm.regionId=region;farm.elapsed=(day-1)*240+56;
  Object.assign(farm.regions[region].beds[0][0],{cropId,varietyId:'standard',growth:.1,moisture:.85});
  return {ctx:{farm},key};
}
test('the same shade cloth improves real summer leaf growth and slows it in a cold winter garden',()=>{
  for(const [region,day,benefit] of [['coast',11,true],['highland',26,false]]){
    const {ctx,key}=bed(region,day),farm=ctx.farm,plain=structuredClone(farm);
    const outdoor=read(ctx,key),r=applyPlantCare(ctx,key,'shade',3);assert.ok(r.ok);
    const sheltered=read(ctx,key),ratio=careFactorsAt(farm,key,'lettuce',farm.elapsed,{varietyId:'standard'});
    assert.ok(sheltered.readings.temperature<outdoor.readings.temperature-4);
    assert.equal(ratio.growth>1,benefit);
    advanceFarm(farm,15);advanceFarm(plain,15);
    assert.equal(farm.regions[region].beds[0][0].growth>plain.regions[region].beds[0][0].growth,benefit);
  }
});
test('surface humidity changes leaf disease exposure immediately while old lesions require time or removal',()=>{
  const {ctx,key}=bed('coast',10,'tomato'),plant=ctx.farm.regions.coast.beds[0][0];plant.growth=.45;
  const before=read(ctx,key),p=previewPlantCare(ctx,key,'vent',3);assert.ok(p.ok);
  assert.ok(p.changes.some(x=>x.id==='diseaseRisk'&&x.after<x.before));
  assert.ok(!p.changes.some(x=>x.id==='disease'));
  applyPlantCare(ctx,key,'vent',3,p.token);const after=read(ctx,key);
  near(after.readings.disease,before.readings.disease);assert.ok(after.readings.humidity<before.readings.humidity);
  const groom=applyPlantCare(ctx,key,'pruneSick',2);assert.ok(groom.ok);
  assert.ok(read(ctx,key).readings.disease<after.readings.disease);near(read(ctx,key).readings.pests,after.readings.pests);
  const disease=read(ctx,key).readings.disease;applyPlantCare(ctx,key,'removePests',2);
  near(read(ctx,key).readings.disease,disease);
});
test('a new occupant ignores the prior plant’s saved volatile effects; only common soil and the actual gear remain',()=>{
  const {ctx,key}=bed('coast',11,'tomato'),farm=ctx.farm;
  applyPlantCare(ctx,key,'shade',2);applyPlantCare(ctx,key,'removePests',3);
  const old=farm.plantCare.plants[key];old.identity='17';
  const following=careFactorsAt(farm,key,'tomato',farm.elapsed,{varietyId:'standard',identity:'18'});
  const removed=structuredClone(farm);delete removed.plantCare.plants[key];
  assert.deepEqual(following,careFactorsAt(removed,key,'tomato',farm.elapsed,{varietyId:'standard',identity:'18'}));
  assert.notEqual(following.growth,careFactorsAt(farm,key,'tomato',farm.elapsed,{varietyId:'standard',identity:'17'}).growth);
});
test('distant weather remains seasonal while multi-year waits stay bounded and never apply later treatment retroactively',()=>{
  const {ctx,key}=bed('coast',11,'tomato'),farm=ctx.farm,start=farm.elapsed;
  applyPlantCare(ctx,key,'shade',3);
  const early=[];forCareInterval(farm,key,'tomato',start-15,18,(span,f)=>early.push({span,f}));
  assert.equal(early[0].span,15);near(early[0].f.growth,1);near(early[0].f.evaporation,1);
  const count=(start,seconds)=>{
    let total=0,energy=0,n=0;
    forCareInterval(farm,key,'tomato',start,seconds,(span,f)=>{n++;total+=span;energy+=span*f.growth;});
    near(total,seconds);return {energy,n};
  };
  const stable=start+32*240*2,a=count(stable,35*32*240),one=count(stable,32*240);
  assert.ok(a.n<1300);assert.ok(Math.abs(a.energy-35*one.energy)<1e-6);
});

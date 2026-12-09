import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceFarm,createFarm,getWateringPlan,plant,restoreFarm,water,DAY_SECONDS,START_SECONDS} from '../src/farm.js';
import {advancePotYard,placePot,restorePotYard} from '../src/pot-yard.js';
import {advanceCoverCrops,coverWateringPlan,restoreCoverCrops,sowCoverCrop} from '../src/cover-crops.js';
import {planForRootWater,wateringAdvice} from '../src/watering-dose.js';
import {applyDrip,connectDrip,restoreIrrigation} from '../src/irrigation.js';
import {installFixture,restoreHomestead} from '../src/homestead.js';
import {applyPlantCare,inspectPlantCare,previewPlantCare} from '../src/plant-care.js';

const key='bed/meadow/3/5';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function patch(moisture){
  const farm=createFarm(),cell=farm.regions.meadow.beds[3][5];
  assert.ok(plant(farm,3,5,'carrot').ok);cell.moisture=moisture;
  return {farm,cell};
}

test('a measured dose uses the selected reservoir and rejects invalid doses without recording work',()=>{
  const {farm,cell}=patch(.2);
  const bed=getWateringPlan(cell,farm,key),pot=getWateringPlan(cell,farm,'pot/meadow/0');
  assert.equal(bed.recommendedMl,2070);assert.equal(pot.recommendedMl,690);
  const snapshot=structuredClone(farm);
  for(const bad of [0,-1,1.2,'500',NaN,Infinity,{},null]){
    assert.equal(water(farm,3,5,bad).ok,false);assert.deepEqual(farm,snapshot);
  }
  const small=water(farm,3,5,300);assert.equal(small.appliedMl,300);close(cell.moisture,.25);
  const amount=water(farm,3,5,'recommended');assert.equal(amount.appliedMl,1770);close(cell.moisture,.545);
  const already=water(farm,3,5,'recommended');assert.equal(already.appliedMl,0);assert.equal(already.status,'enough');
  const full=water(farm,3,5,6000);assert.ok(full.ok);close(full.appliedMl,2730);assert.equal(cell.moisture,1);
  assert.equal(water(farm,3,5,'recommended').status,'wet');
});

test('pending surface water survives reload and prevents a redundant can or drip before it reaches the roots',()=>{
  const {farm,cell}=patch(.39);farm.regions.meadow.greenhouseBed=3;
  const dry=getWateringPlan(cell,farm,key);assert.equal(dry.recommendedMl,930);
  const quote=previewPlantCare({farm},key,'sprinkle',1);
  assert.equal(quote.appliedMl,1200);assert.equal(quote.affectedTargets[0].appliedMl,1200);
  assert.equal(applyPlantCare({farm},key,'sprinkle',1,quote.token).appliedMl,1200);
  const loaded=restoreFarm(JSON.stringify(farm)),plant=loaded.regions.meadow.beds[3][5];
  const pending=getWateringPlan(plant,loaded,key);
  assert.equal(pending.status,'infiltrating');assert.ok(pending.pending>.01&&pending.pendingSeconds>0);
  const snapshot=structuredClone(loaded);
  assert.equal(water(loaded,3,5,'recommended').waterCheck,true);assert.deepEqual(loaded,snapshot);
  const home=restoreHomestead(),line=restoreIrrigation(null,loaded);
  loaded.coins=100;assert.ok(installFixture(home,loaded,'west','barrel').ok);
  assert.ok(connectDrip(line,home,loaded,'west',3).ok);
  for(const [i,peer] of loaded.regions.meadow.beds[3].entries())if(i!==5)peer.moisture=.8;
  const barrel=home.sites.meadow.west;barrel.rain=12;applyDrip(line,home,loaded);
  assert.equal(barrel.rain,12);assert.equal(plant.moisture,.39);assert.equal(line.gardens.meadow.pulses,0);
  advanceFarm(loaded,pending.pendingSeconds);
  assert.equal(getWateringPlan(plant,loaded,key).pending,0);
});

test('when water in transit covers only part of the deficit its root share is deducted exactly once',()=>{
  const {farm,cell}=patch(.1);farm.regions.meadow.greenhouseBed=3;
  assert.ok(applyPlantCare({farm},key,'sprinkle',1).ok);
  const before=getWateringPlan(cell,farm,key),action=water(farm,3,5,'recommended');
  assert.ok(action.ok);assert.ok(action.appliedMl<2670);
  close(action.appliedMl,before.recommendedMl);
  assert.ok(Math.abs(before.arrivalMoisture+action.appliedMl/before.capacityMl-before.target)<=.5/before.capacityMl);
  const after=getWateringPlan(cell,farm,key);
  close(after.pending,before.pending);assert.equal(after.recommendedMl,0);
  const quote=previewPlantCare({farm},key,'water',1);
  assert.equal(quote.appliedMl,840);assert.equal(quote.affectedTargets[0].appliedMl,840);
});

test('a drip pulse distinguishes crops in equally moist soil',()=>{
  const {farm}=patch(.3);
  const bed=farm.regions.meadow.beds[3];
  for(const cell of bed)if(cell.cropId)cell.moisture=.8;
  Object.assign(bed[4],{cropId:'lavender',varietyId:'standard',growth:.3,moisture:.30});
  Object.assign(bed[5],{cropId:'carrot',varietyId:'standard',growth:.3,moisture:.30});
  const home=restoreHomestead(),line=restoreIrrigation(null,farm);
  farm.coins=100;assert.ok(installFixture(home,farm,'west','barrel').ok);
  assert.ok(connectDrip(line,home,farm,'west',3).ok);home.sites.meadow.west.rain=10;
  applyDrip(line,home,farm);assert.deepEqual(line.gardens.meadow.lastCells,[5]);
  close(bed[4].moisture,.30);close(bed[5].moisture,.545);
  close(home.sites.meadow.west.rain,10-(.545-.30)*6);
});

test('arrival projections use the real roof, changing weather and an expiring mulch without advancing the farm',()=>{
  for(const environment of ['open','roof','mulch','midnight']){
    const {farm,cell}=patch(.39),garden=farm.regions.meadow;
    if(environment==='roof')garden.greenhouseBed=3;
    if(environment==='midnight')farm.elapsed=2*DAY_SECONDS-START_SECONDS-4; // Rain begins after four seconds.
    if(environment==='mulch')garden.care[3].mulchUntil=farm.elapsed+9;
    assert.ok(applyPlantCare({farm},key,'sprinkle',1).ok);
    const before=structuredClone(farm),p=getWateringPlan(cell,farm,key);
    assert.deepEqual(getWateringPlan(cell,farm,key),p);assert.deepEqual(farm,before);
    const finding=inspectPlantCare({farm},key).findings.find(f=>f.metricId==='moisture');
    assert.equal(finding.actionId,p.recommendedMl?'water':null);assert.match(finding.actionReason,/게임초 뒤 뿌리 수분/);
    advanceFarm(farm,p.pendingSeconds);close(p.arrivalMoisture,cell.moisture);
    if(environment==='open'){assert.equal(p.status,'dry');assert.equal(p.recommendedMl,1200);}
    if(environment==='roof'||environment==='midnight')assert.equal(p.status,'infiltrating');
  }
});

test('moving the same pot into sun invalidates a cached arrival and shared cover roots use their own native clock',()=>{
  const farm=createFarm(),yard=restorePotYard(null,farm);
  assert.ok(placePot(yard,farm,4.5,10.5).ok);
  const pot=yard.gardens.meadow[0],potKey='pot/meadow/0';
  Object.assign(pot,{cropId:'carrot',moisture:.38});
  assert.ok(applyPlantCare({farm,potYard:yard},potKey,'sprinkle',1).ok);
  const shaded=getWateringPlan(pot,farm,potKey);
  assert.ok(placePot(yard,farm,4.5,13.5,0).ok);
  const sunny=getWateringPlan(pot,farm,potKey);assert.ok(sunny.recommendedMl>shaded.recommendedMl);
  advanceFarm(farm,sunny.pendingSeconds);advancePotYard(yard,farm);close(sunny.arrivalMoisture,pot.moisture);

  const cover=restoreCoverCrops(null,farm),bed=3;
  farm.regions.meadow.beds[bed].forEach(c=>{c.cropId=null;c.growth=0;c.moisture=.27;});
  assert.ok(sowCoverCrop(cover,farm,bed,'rye').ok);
  assert.ok(applyPlantCare({farm,cover},'cover/meadow/3/0','sprinkle',2).ok);
  const stand=cover.gardens.meadow[bed],before=structuredClone({farm,cover});
  const p=coverWateringPlan(farm,'meadow',stand);assert.deepEqual({farm,cover},before);
  assert.ok(p.pending>0&&p.pendingSeconds>0&&p.recommendedMl>0);
  advanceFarm(farm,p.pendingSeconds);advanceCoverCrops(cover,farm);close(p.arrivalMoisture,stand.moisture);
});

test('a shared 53% target with less than half a millilitre of room reports enough water',()=>{
  const plan=planForRootWater({moisture:.5299},2000,0,0,undefined,[53,53]);
  assert.equal(plan.recommendedMl,0);assert.equal(plan.status,'enough');
  assert.match(wateringAdvice(plan),/수분 충분/);
  const dry=planForRootWater({moisture:.529},2000,0,0,undefined,[53,53]);
  assert.equal(dry.recommendedMl,2);assert.equal(dry.status,'dry');
});

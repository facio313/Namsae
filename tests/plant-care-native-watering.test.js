import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,advanceFarm,water,harvest,travel,restoreFarm,DAY_SECONDS} from '../src/farm.js';
import {restoreSeedTrays,sowTray,waterTray,advanceTrays} from '../src/seed-trays.js';
import {restoreHomestead,installFixture,irrigateBed} from '../src/homestead.js';
import {restoreIrrigation,connectDrip,applyDrip} from '../src/irrigation.js';
import {applyBedCare} from '../src/stewardship.js';
import {restoreCoverCrops,sowCoverCrop} from '../src/cover-crops.js';
import {restoreRunners,runnerWork,advanceRunners} from '../src/strawberry-runners.js';
import {applyPlantCare,inspectPlantCare,forecastPlantCare} from '../src/plant-care.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' differs from '+b);
const part=(ctx,k)=>inspectPlantCare(ctx,k).targets[0];
function care(ctx,k){assert.ok(applyPlantCare(ctx,k,'removePests',1).ok);}
function sameMarks(a,b){
  close(a.readings.pests,b.readings.pests);close(a.readings.disease,b.readings.disease);
  assert.equal(a.leaf.history.actions,b.leaf.history.actions);assert.equal(a.leaf.history.observations,b.leaf.history.observations);
}
test('the native watering can changes current risk immediately but never grows preexisting spots at the moment of watering',()=>{
  const farm=createFarm(),ctx={farm},k='bed/meadow/0/1';care(ctx,k);advanceFarm(farm,900);
  const a=part(ctx,k);assert.equal(a.readings.moisture,0);assert.ok(water(farm,0,1).ok);
  const b=part(ctx,k);assert.equal(b.readings.moisture,100);assert.ok(b.readings.diseaseRisk>a.readings.diseaseRisk+8);
  sameMarks(a,b);assert.equal(farm.plantCare.log.length,1);
  advanceFarm(farm,36);assert.notEqual(part(ctx,k).readings.disease,b.readings.disease);
});
test('watering a shared nursery reservoir conserves marks on both known seedlings and creates no record for their unworked neighbour',()=>{
  const farm=createFarm(),seedTrays=restoreSeedTrays(null,farm),ctx={farm,seedTrays},ks=['tray/meadow/0','tray/meadow/1'];
  for(let i=0;i<3;i++)assert.ok(sowTray(seedTrays,farm,i,'pea','early').ok);
  ks.forEach(k=>care(ctx,k));advanceFarm(farm,420);advanceTrays(seedTrays,farm);
  const before=ks.map(k=>part(ctx,k));assert.ok(waterTray(seedTrays,farm).ok);
  ks.forEach((k,i)=>sameMarks(before[i],part(ctx,k)));assert.equal(farm.plantCare.plants['tray/meadow/2'],undefined);
});
test('barrel drip and the nursery runner water command reach their actual managed soil without earning additional skill',()=>{
  const farm=createFarm(),ctx={farm},home=restoreHomestead(),irrigation=restoreIrrigation(null,farm),k='bed/meadow/0/2';
  farm.coins=100;farm.regions.meadow.greenhouseBed=0;farm.regions.meadow.beds[0][2].moisture=.12;
  assert.ok(installFixture(home,farm,'west','barrel').ok);assert.ok(connectDrip(irrigation,home,farm,'west',0).ok);
  care(ctx,k);home.sites.meadow.west.rain=24;
  const r=ctx.runners=restoreRunners(null,farm),cup=r.gardens.meadow[3],cupKey='runner/meadow/3/0';
  assert.ok(runnerWork(r,{farm},'pin',3,0,cup.revision).ok);care(ctx,cupKey);
  advanceFarm(farm,75);advanceRunners(r,farm);const before=part(ctx,k),beforeCup=part(ctx,cupKey),xp=farm.plantCare.xp;
  applyDrip(irrigation,home,farm);const after=part(ctx,k);sameMarks(before,after);
  assert.ok(after.readings.moisture>before.readings.moisture);assert.ok(after.readings.surfaceMoisture>before.readings.surfaceMoisture);
  assert.ok(runnerWork(r,{farm},'water',3,null,cup.revision).ok);const afterCup=part(ctx,cupKey);sameMarks(beforeCup,afterCup);
  assert.ok(Math.abs(afterCup.readings.moisture-61.5)<=100*.5/300);assert.equal(farm.plantCare.plants[cupKey].at,75);
  assert.equal(farm.plantCare.xp,xp);assert.equal(farm.plantCare.log.length,2);
});

test('manual barrel irrigation takes one stored measure, wets existing topsoil and keeps the marks that were present before watering',()=>{
  const farm=createFarm(),ctx={farm},home=restoreHomestead(),k='bed/meadow/0/1';farm.coins=200;
  assert.ok(installFixture(home,farm,'west','barrel').ok);const tank=home.sites.meadow.west;tank.rain=70;
  care(ctx,k);advanceFarm(farm,900);const a=part(ctx,k),xp=farm.plantCare.xp;
  assert.equal(a.moisture,0);assert.ok(irrigateBed(home,farm,'west',0).ok);assert.equal(tank.rain,35);
  const b=part(ctx,k);sameMarks(a,b);assert.equal(b.moisture,1);assert.ok(b.readings.surfaceMoisture>a.readings.surfaceMoisture+30);
  assert.ok(b.readings.diseaseRisk>a.readings.diseaseRisk);assert.equal(farm.plantCare.xp,xp);
  assert.equal(irrigateBed(home,farm,'west',0).ok,false);assert.equal(tank.rain,35);
});
test('a barrel serving a living green-manure stand fills its actual shared soil once and does not spend a second measure on six empty cells',()=>{
  const farm=createFarm();travel(farm,'highland');farm.coins=100;
  const cover=restoreCoverCrops(null,farm),ctx={farm,cover},home=restoreHomestead(),bed=3,k='cover/highland/3/4';
  assert.ok(sowCoverCrop(cover,farm,bed,'rye').ok);const stand=cover.gardens.highland[bed];
  assert.ok(installFixture(home,farm,'west','barrel').ok);const tank=home.sites.highland.west;tank.rain=70;
  care(ctx,k);const before=part(ctx,k),fields=structuredClone(farm.regions.highland.beds[bed]),rev=stand.revision;
  assert.ok(irrigateBed(home,farm,'west',bed,cover).ok);assert.equal(tank.rain,35);assert.equal(stand.revision,rev+1);
  assert.equal(stand.moisture,1);assert.deepEqual(farm.regions.highland.beds[bed],fields);
  sameMarks(before,part(ctx,k));assert.equal(part(ctx,'cover/highland/3/20').moisture,1);
  assert.equal(irrigateBed(home,farm,'west',bed,cover).ok,false);assert.equal(tank.rain,35);
});
test('ordinary shared bed compost changes the nitrogen supply at once, while applying it or harvesting a neighbour never rewrites earlier pest marks',()=>{
  const farm=createFarm(),ctx={farm},k='bed/meadow/0/1';farm.coins=250;
  assert.ok(applyPlantCare(ctx,k,'feedN',3).ok);assert.ok(applyPlantCare(ctx,k,'feedN',3).ok);
  advanceFarm(farm,160);const before=part(ctx,k);
  assert.ok(applyBedCare(farm,0,'compost').ok);const fed=part(ctx,k);
  sameMarks(before,fed);assert.ok(fed.readings.nitrogen>before.readings.nitrogen);
  advanceFarm(farm,20);const priorHarvest=part(ctx,k);
  assert.ok(harvest(farm,0,0).ok);const after=part(ctx,k);
  sameMarks(priorHarvest,after);close(priorHarvest.readings.nitrogen-after.readings.nitrogen,1.85);assert.equal(after.bedCare.compostHarvests,2);
});

test('expiring straw preserves the actual topsoil water at that instant and the remaining infiltration through the next forecast, restore and long absence',()=>{
  const farm=createFarm(),ctx={farm},key='bed/meadow/0/1';
  care(ctx,key);assert.ok(applyBedCare(farm,0,'mulch').ok);
  const till=farm.regions.meadow.care[0].mulchUntil;
  advanceFarm(farm,till-21);assert.ok(applyPlantCare(ctx,key,'sprinkle',2).ok);
  const original=structuredClone(farm),plot=part(ctx,key),sim=forecastPlantCare(ctx,key,'screen',2,{seconds:48,step:12});
  assert.ok(sim.ok);assert.ok(plot.infiltration.duration>21);advanceFarm(farm,20);
  const held=structuredClone(farm);held.regions.meadow.care[0].mulchUntil++;
  advanceFarm(held,1);advanceFarm(farm,1);const off=part(ctx,key),on=part({farm:held},key);
  assert.equal(off.bedCare.mulchSeconds,0);assert.equal(on.bedCare.mulchSeconds,1);
  close(off.readings.surfaceMoisture,on.readings.surfaceMoisture);assert.deepEqual(off.infiltration,on.infiltration);
  assert.ok(off.infiltration.pending>0);assert.equal(farm.plantCare.soils[key].surface.at,till);
  const also=restoreFarm(JSON.stringify(original));
  for(const point of sim.points){
    while(also.elapsed<original.elapsed+point.offset)advanceFarm(also,1);
    const r=part({farm:also},key);close(r.readings.surfaceMoisture,point.untreated.surfaceMoisture);
    close(r.readings.moisture,point.untreated.moisture);close(r.growth*100,point.untreated.growth);
  }
  const end=4*32*DAY_SECONDS,bulk=structuredClone(original);advanceFarm(bulk,end-bulk.elapsed);
  advanceFarm(also,end-also.elapsed);
  const left=bulk.plantCare.soils[key].surface,right=also.plantCare.soils[key].surface;
  assert.equal(left.at,right.at);close(left.level,right.level);close(left.pending,right.pending);
  assert.equal(bulk.plantCare.log.length,2);assert.equal(bulk.plantCare.xp,original.plantCare.xp);
});

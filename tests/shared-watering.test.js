import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,CROPS} from '../src/farm.js';
import {applyPlantCare,inspectPlantCare,careSelection} from '../src/plant-care.js';
import {careIdeal} from '../src/plant-care-catalog.js';
import {advanceTrays,restoreSeedTrays,trayWateringPlan,waterTray} from '../src/seed-trays.js';
import {restoreConservatory,wingWateringPlan,waterWing} from '../src/conservatory.js';
import {advanceFlowers,borderWateringPlan,restoreBorders,waterBorder} from '../src/flower-borders.js';
import {sharedWaterRange} from '../src/shared-watering.js';

test('three seedlings get one measured tray dose based on their overlapping root requirements',()=>{
  const farm=createFarm(),state=restoreSeedTrays(null,farm),tray=state.gardens.meadow;
  tray.cells=['lavender','lettuce','tomato'].map(cropId=>({cropId,varietyId:'standard',growth:.1}));
  tray.moisture=.23;
  const plan=trayWateringPlan(state,farm);
  assert.equal(sharedWaterRange(plan),'공동 뿌리 적정 53%');
  assert.equal(plan.recommendedMl,270);
  assert.equal(waterTray(state,farm,true).appliedMl,270);
  assert.equal(tray.moisture,.53);
  assert.equal(waterTray(state,farm,true).ok,false);
});

test('a conserved wing takes a single shared dose independently of neighbouring wings',()=>{
  const farm=createFarm();farm.regionId='highland';
  const state=restoreConservatory(null,farm),wing=state.wings.coast;
  wing.plots=['lavender','lettuce'].map(cropId=>({cropId,varietyId:'standard',growth:.3}));
  wing.moisture=.33;
  const unchanged=structuredClone(state.wings.meadow);
  const plan=wingWateringPlan(state,farm,'coast');
  assert.equal(plan.recommendedMl,2400);
  const out=waterWing(state,farm,'coast',true);
  assert.deepEqual([out.appliedMl,out.afterMoisture],[2400,.53]);
  assert.deepEqual(state.wings.meadow,unchanged);
  const full=waterWing(state,farm,'coast');
  assert.ok(full.ok);assert.equal(wing.moisture,1);
});

test('surface water entering one nursery pocket is evaluated against the actual shared tray at arrival',()=>{
  const farm=createFarm(),seedTrays=restoreSeedTrays(null,farm),tray=seedTrays.gardens.meadow;
  tray.cells[0]={cropId:'tomato',varietyId:'standard',growth:0};
  tray.moisture=.31;
  assert.ok(applyPlantCare({farm,seedTrays},'tray/meadow/0','sprinkle',2).ok);
  const previous=structuredClone({farm,seedTrays}),plan=trayWateringPlan(seedTrays,farm);
  assert.ok(plan.pending>0&&plan.pendingSeconds>0);
  assert.deepEqual({farm,seedTrays},previous);
  const later=structuredClone(seedTrays);
  advanceTrays(later,{...farm,elapsed:farm.elapsed+Math.ceil(plan.pendingSeconds)});
  assert.equal(plan.arrivalMoisture,later.gardens.meadow.moisture);
});

test('every crop allowed in shared beds has an overlapping moisture range',()=>{
  const ranges=Object.keys(CROPS).map(id=>careIdeal('moisture',id));
  assert.ok(Math.max(...ranges.map(r=>r[0]))<=Math.min(...ranges.map(r=>r[1])));
});

test('rounding a shared target to a millilitre leaves both volumes inside the displayed range',()=>{
  const farm=createFarm(),state=restoreSeedTrays(null,farm),tray=state.gardens.meadow;
  const crops=['lavender','lettuce'].map(cropId=>({cropId,varietyId:'standard',growth:.1}));
  tray.cells=[...crops,null];tray.moisture=.2314;
  assert.equal(waterTray(state,farm,true).appliedMl,269);
  assert.equal(trayWateringPlan(state,farm).status,'enough');
  farm.regionId='highland';
  const hall=restoreConservatory(null,farm),wing=hall.wings.coast;
  wing.plots=crops;wing.moisture=.33145;
  assert.equal(waterWing(hall,farm,'coast',true).appliedMl,2383);
  assert.equal(wingWateringPlan(hall,farm,'coast').status,'enough');
});

test('root pours fill one nursery reservoir while surface pours measure only the chosen pockets',()=>{
  const farm=createFarm(),seedTrays=restoreSeedTrays(null,farm),tray=seedTrays.gardens.meadow,ctx={farm,seedTrays};
  tray.cells=Array.from({length:3},()=>({cropId:'carrot',varietyId:'standard',growth:.12}));
  tray.moisture=.3;
  const key='tray/meadow/0',advice=inspectPlantCare(ctx,key).targets[0].wateringPlan;
  assert.deepEqual(advice,trayWateringPlan(seedTrays,farm));
  assert.equal(applyPlantCare(ctx,key,'water',1).appliedMl,126);
  farm.plantCare.xp=19;
  const selection=careSelection(ctx,key,3);
  assert.equal(applyPlantCare(ctx,selection,'water',1).appliedMl,126);
  assert.equal(applyPlantCare(ctx,key,'sprinkle',1).appliedMl,60);
});

test('flower borders use one species-specific dose for seven crowns, and keep their neighbouring vegetables dry',()=>{
  const farm=createFarm(),borders=restoreBorders(null,farm),ctx={farm,borders};
  const bed=3,patch={flowerId:'pink',growth:.7,moisture:.2};
  borders.gardens.meadow[bed]=patch;
  const veg=structuredClone(farm.regions.meadow.beds[bed]);
  const plan=borderWateringPlan(borders,farm,'meadow',bed);
  assert.equal(plan.recommendedMl,1071);
  assert.equal(waterBorder(borders,farm,bed,true).appliedMl,1071);
  assert.equal(waterBorder(borders,farm,bed,true).ok,false);
  assert.deepEqual(farm.regions.meadow.beds[bed],veg);
  const key='border/meadow/3/0';
  const quote=inspectPlantCare(ctx,key).targets[0].wateringPlan;
  assert.equal(quote.status,'enough');
  assert.equal(applyPlantCare(ctx,key,'sprinkle',1).appliedMl,120);
  farm.plantCare.xp=19;
  const group=careSelection(ctx,key,3);
  assert.equal(applyPlantCare(ctx,group,'water',1).appliedMl,588);
  assert.ok(waterBorder(borders,farm,bed).ok);assert.equal(patch.moisture,1);
});

test('infiltration from one flower crown forecasts the shared root on the real flower clock',()=>{
  const farm=createFarm(),borders=restoreBorders(null,farm);
  const flower={flowerId:'gentian',growth:.5,moisture:.435};borders.gardens.meadow[2]=flower;
  farm.regions.meadow.greenhouseBed=2;
  assert.ok(applyPlantCare({farm,borders},'border/meadow/2/3','sprinkle',2).ok);
  const before=structuredClone(borders),plan=borderWateringPlan(borders,farm,'meadow',2);
  assert.ok(plan.pending>0);
  assert.deepEqual(borders,before);
  advanceFlowers(borders,{...farm,elapsed:farm.elapsed+plan.pendingSeconds});
  assert.equal(plan.arrivalMoisture,flower.moisture);
});

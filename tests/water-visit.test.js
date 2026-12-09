import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceFarm,createFarm,plant,water} from '../src/farm.js';
import {advancePotYard,placePot,restorePotYard} from '../src/pot-yard.js';
import {restoreBorders} from '../src/flower-borders.js';
import {advanceGarden} from '../src/garden-clock.js';
import {connectDrip,restoreIrrigation} from '../src/irrigation.js';
import {installFixture,restoreHomestead} from '../src/homestead.js';
import {forecastWaterVisit} from '../src/water-visit.js';

test('a tomato revisit reflects its real watering choice and the drip line without spending barrel water',()=>{
  const farm=createFarm(),key='bed/meadow/3/5',cell=farm.regions.meadow.beds[3][5];
  assert.ok(plant(farm,3,5,'tomato').ok);cell.moisture=.20;
  assert.equal(forecastWaterVisit({farm},key).ml,2280);
  assert.ok(water(farm,3,5,'recommended').ok);
  const dry=forecastWaterVisit({farm},key);
  assert.deepEqual([dry.hours,dry.reason,dry.ml],[3,'water',864]);
  const home=restoreHomestead(),irrigation=restoreIrrigation(null,farm),borders=restoreBorders(null,farm);
  farm.coins=100;assert.ok(installFixture(home,farm,'west','barrel').ok);
  assert.ok(connectDrip(irrigation,home,farm,'west',3).ok);home.sites.meadow.west.rain=20;
  const context={farm,home,irrigation,borders},before=structuredClone(context),next=forecastWaterVisit(context,key);
  assert.deepEqual(context,before);
  assert.deepEqual([next.hours,next.reason],[13,'harvest']);
  advanceGarden(farm,borders,home,irrigation,120);
  assert.ok(cell.growth<1);
  advanceGarden(farm,borders,home,irrigation,10);assert.equal(cell.growth,1);
});

test('the pot revisit ends at harvest and leaves the actual pot and clock untouched',()=>{
  const farm=createFarm(),potYard=restorePotYard(null,farm),ctx={farm,potYard};
  assert.ok(placePot(potYard,farm,4.5,10.5).ok);
  const pot=potYard.gardens.meadow[0],key='pot/meadow/'+pot.id;
  Object.assign(pot,{cropId:'carrot',growth:.96,moisture:.7});
  const before=structuredClone(ctx),next=forecastWaterVisit(ctx,key);
  assert.deepEqual(ctx,before);assert.equal(next.reason,'harvest');assert.equal(next.hours,1);
  advanceFarm(farm,10);advancePotYard(potYard,farm);assert.equal(pot.growth,1);
  assert.equal(forecastWaterVisit(ctx,key).hours,0);
  assert.equal(forecastWaterVisit(ctx,'pot/meadow/99'),null);
});

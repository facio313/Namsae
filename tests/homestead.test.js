import assert from 'node:assert/strict';
import test from 'node:test';
import {createFarm} from '../src/farm.js';
import {restoreHomestead,installFixture,turnFixture,takeDownFixture,recordGardenHarvest,collectCompost,fillBarrels,irrigateBed} from '../src/homestead.js';
import {restoreFieldwork} from '../src/fieldwork.js';

test('a fixture occupies one site, costs coins once and can be rotated or sold',()=>{
  const f=createFarm(),h=restoreHomestead();
  assert.ok(installFixture(h,f,'west','lamp').ok);assert.equal(f.coins,5);
  assert.equal(installFixture(h,f,'west','lamp').ok,false);
  assert.ok(turnFixture(h,f,'west').ok);assert.equal(restoreHomestead(h).sites.meadow.west.turn,1);
  assert.ok(takeDownFixture(h,f,'west').ok);assert.equal(f.coins,8);assert.equal(takeDownFixture(h,f,'west').ok,false);
});
test('rain barrels in inactive regions fill only through their actual rain intervals',()=>{
  const f=createFarm(),h=restoreHomestead();installFixture(h,f,'west','barrel');
  f.regionId='coast';f.coins=20;installFixture(h,f,'east','barrel');
  fillBarrels(h,150,160);
  assert.equal(h.sites.meadow.west.rain,0);assert.equal(h.sites.coast.east.rain,4);
  fillBarrels(h,160,200);
  assert.ok(irrigateBed(h,f,'east',2).ok);assert.equal(h.sites.coast.east.rain,9);
  assert.ok(f.regions.coast.beds[2].every(c=>c.moisture===1));
  fillBarrels(h,200,20000);assert.equal(h.sites.meadow.west.rain,70);assert.equal(h.sites.coast.east.rain,70);
});
test('each harvest contributes once and collecting compost consumes just three scraps',()=>{
  const f=createFarm(),h=restoreHomestead(),field=restoreFieldwork();
  f.coins=40;installFixture(h,f,'south','bin');installFixture(h,f,'east','bin');
  for(let i=0;i<13;i++)recordGardenHarvest(h,'meadow');
  assert.equal(h.sites.meadow.east.scraps+h.sites.meadow.south.scraps,13);
  assert.ok(collectCompost(h,f,field,'east').ok);assert.equal(field.supplies.compost,1);
  assert.equal(h.sites.meadow.east.scraps+h.sites.meadow.south.scraps,10);
});

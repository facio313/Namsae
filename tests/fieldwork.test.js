import assert from 'node:assert/strict';
import test from 'node:test';
import {createFarm,getConditions,travel} from '../src/farm.js';
import {restoreFieldwork,visitPlace,gatherLocalSeed,restUntilMorning} from '../src/fieldwork.js';

test('regional seed exchange is unlocked in person, credits once per day and survives restore',()=>{
  const f=createFarm(),field=restoreFieldwork();
  assert.equal(gatherLocalSeed(field,f,'apiary').ok,false);
  visitPlace(field,'meadow','apiary');
  assert.ok(gatherLocalSeed(field,f,'apiary').ok);
  assert.equal(f.seeds.pea,6);
  assert.equal(gatherLocalSeed(restoreFieldwork(field),f,'apiary').ok,false);
  travel(f,'coast');assert.equal(gatherLocalSeed(field,f,'apiary').ok,false);
  travel(f,'meadow');restUntilMorning(f);
  assert.deepEqual([getConditions(f).day,getConditions(f).hour,getConditions(f).minute],[2,8,0]);
  assert.ok(gatherLocalSeed(field,f,'apiary').ok);
});

test('supplies gathered on a trail can care for a bed without spending coins',async()=>{
  const {applyBedCare}=await import('../src/stewardship.js');
  const f=createFarm(),field=restoreFieldwork();visitPlace(field,'meadow','springNursery');
  assert.ok(gatherLocalSeed(field,f,'springNursery').ok);
  assert.equal(field.supplies.compost,1);
  const coins=f.coins;
  assert.ok(applyBedCare(f,1,'compost',field.supplies).ok);
  assert.equal(field.supplies.compost,0);
  assert.equal(f.coins,coins);
  assert.equal(f.regions.meadow.care[1].compostHarvests,3);
});

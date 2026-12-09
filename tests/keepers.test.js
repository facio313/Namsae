import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createKeeperSchedule,keeperSpeech} from '../src/keepers.js';
import {createFarm} from '../src/farm.js';
import {controlKeeper} from '../src/keeper-controller.js';
import {Group} from 'three';

const markers=[{id:'cottage',x:-8,z:-2},{id:'springNursery',x:12,z:-11}];
const walkable=(x,z)=>Math.abs(x)<24&&Math.abs(z)<24;
const schedule=createKeeperSchedule('meadow',markers,walkable);
const moment=(hour,minute=0,weatherId='clear')=>({hour,minute,weatherId});
test('closing a map by a keeper leaves the landmark available, and choosing a landmark ends a previous invitation',()=>{
  const actor={object:new Group(),update(){},dispose(){}},farm=createFarm();
  const keeper=controlKeeper(actor,'meadow',{landmarks:markers,groundHeight:()=>0},walkable,farm);
  const nearby=actor.object.position.clone();keeper.tick(.05,nearby);
  keeper.endTalk();assert.equal(keeper.invited,false);
  assert.ok(keeper.invite());keeper.beginTalk();keeper.endTalk();assert.equal(keeper.invited,true);
  keeper.cancelInvite();assert.equal(keeper.invited,false);
});
test('a keeper follows the daily timetable on foot and seeks shelter in rain',()=>{
  assert.equal(schedule.sample(moment(2)).visible,false);
  const work=schedule.sample(moment(9));
  assert.equal(work.place,'재배상자 옆');assert.ok(walkable(work.x,work.z));
  const early=schedule.sample(moment(10,12)),later=schedule.sample(moment(10,13));
  assert.equal(early.moving,true);
  assert.ok(Math.hypot(later.x-early.x,later.z-early.z)<.25);
  assert.equal(schedule.sample(moment(14)).place,'샘가 모종원');
  assert.equal(schedule.sample(moment(14,0,'rain')).place,'오두막 앞');
  assert.equal(schedule.sample(moment(23)).visible,false);
});
test('the keeper describes actual dry or ripe plants in the active region',()=>{
  const farm=createFarm();
  assert.match(keeperSpeech(farm).advice,/3주/);
  farm.regions.meadow.beds[0][1].moisture=.1;
  assert.match(keeperSpeech(farm).advice,/쉬는 작물이 1주/);
});

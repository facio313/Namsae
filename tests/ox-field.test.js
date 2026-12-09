import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,CROPS} from '../src/farm.js';
import {restoreBasket} from '../src/harvest-basket.js';
import {advanceOxField,OX_LAND_PRICE,OX_PASS_SECONDS,OX_TURN_SECONDS,restoreOxField,serializeOxField,workOxField,oxFieldView} from '../src/ox-field.js';
function setup(mode='sell'){
  const farm=createFarm();farm.regionId='highland';farm.coins=OX_LAND_PRICE+12;
  let s=restoreOxField(null,farm);const basket=restoreBasket({mode});
  const work=(action,row,variety,revision=s.revision)=>workOxField(s,farm,basket,action,row,revision,variety);
  const tick=n=>{farm.elapsed+=n;advanceOxField(s,farm);};
  const snapshot=()=>structuredClone({s,basket,farm});
  const reload=()=>{s=restoreOxField(JSON.parse(JSON.stringify(serializeOxField(s))),farm);};
  return {farm,basket,work,tick,snapshot,reload,get s(){return s;},v:()=>oxFieldView(s)};
}
function hand(g,row){for(let i=0;i<3;i++)assert.ok(g.work('hand',row).ok);}
test('paid land, manual furrow, seed purchase, both existing carrot varieties and both payout modes use the same real farm',()=>{
  const g=setup('store');assert.ok(!g.work('hand',0).ok);assert.ok(!g.work('sow',0,'standard').ok);
  const old=g.s.revision;assert.ok(g.work('buy').ok);assert.equal(g.farm.coins,12);assert.ok(!g.work('buy',null,null,old).ok);
  hand(g,0);assert.ok(g.work('sow',0,'early').ok);assert.equal(g.farm.seeds.carrot,2);
  assert.ok(!g.work('harvest',0).ok);g.tick(28);assert.equal(g.s.rows[0].crop.growth,28);
  g.tick(5);assert.equal(g.s.rows[0].crop.growth,28);assert.ok(g.work('water',0).ok);
  g.tick(CROPS.carrot.varieties.early.growSeconds);const wallet=g.farm.coins;assert.ok(g.v().rows[0].readyToHarvest);
  assert.equal(g.work('harvest',0).stored,3);assert.deepEqual([g.farm.coins,g.basket.stock.carrot.early,g.farm.seeds.carrot],[wallet,3,5]);
  assert.equal(g.s.harvests.early,3);assert.equal(g.v().rows[0].stage,'bare');
  assert.ok(g.work('seed-pack').ok);assert.deepEqual([g.farm.coins,g.farm.seeds.carrot],[wallet-4,8]);
  g.basket.mode='sell';hand(g,1);assert.ok(g.work('sow',1,'standard').ok);assert.ok(g.work('water',1).ok);
  g.tick(CROPS.carrot.varieties.standard.growSeconds);assert.equal(g.work('harvest',1).coins,9);
  assert.deepEqual(g.s.harvests,{standard:3,early:3});assert.equal(g.farm.harvests.carrot,6);
});
test('an ox only works the booked bare rows while adjacent planted carrots continue to mature',()=>{
  const g=setup();g.work('buy');hand(g,1);g.work('sow',1,'early');g.work('water',1);
  const rev=g.s.revision;assert.ok(g.work('hire').ok);assert.ok(!g.work('hire',null,null,rev).ok);
  assert.equal(g.farm.coins,10);assert.deepEqual(g.v().job.targets,[0,2]);
  assert.ok(!g.work('hand',0).ok);assert.ok(!g.work('sow',2,'early').ok);
  g.tick(OX_PASS_SECONDS-1);assert.equal(g.v().rows[0].stage,'working');g.reload();assert.equal(g.v().rows[0].stage,'working');
  g.tick(1);assert.equal(g.v().job.turning,true);assert.equal(g.v().rows[0].stage,'prepared');
  g.farm.regionId='coast';g.tick(OX_TURN_SECONDS+OX_PASS_SECONDS);g.reload();
  assert.equal(g.v().job,null);assert.deepEqual(g.v().rows.map(r=>r.stage),['prepared','growing','prepared']);
  assert.equal(g.s.rows[1].crop.varietyId,'early');assert.equal(g.farm.coins,10);
  assert.ok(!g.work('sow',0,'standard').ok);g.farm.regionId='highland';assert.ok(!g.work('hire').ok);
});
test('cancelling a prepaid hire refunds only unfinished rows and preserves manual progress and completed work',()=>{
  const g=setup();g.work('buy');g.work('hand',2);const coins=g.farm.coins;
  g.work('hire');assert.equal(g.farm.coins,coins-3);g.tick(2);g.reload();assert.ok(g.work('cancel').ok);
  assert.equal(g.farm.coins,coins);assert.equal(g.s.rows[2].worked,1);assert.ok(!g.work('cancel').ok);
  g.work('hire');g.tick(OX_PASS_SECONDS);assert.ok(g.work('sow',0,'standard').ok);
  const rev=g.s.revision;assert.ok(g.work('cancel',null,null,rev).ok);assert.ok(!g.work('cancel',null,null,rev).ok);
  assert.equal(g.farm.coins,coins-1);assert.deepEqual(g.v().rows.map(r=>r.stage),['growing','bare','bare']);
  g.tick(500);assert.ok(g.v().rows[0].crop);assert.equal(g.v().rows[1].stage,'bare');
});
test('saved jobs catch up exactly once; invalid higher versions, overflow and stale requests keep the wallet and soil intact',()=>{
  const g=setup('store');g.work('buy');g.work('hire');const copy=structuredClone(serializeOxField(g.s));
  g.tick(5000);const loaded=restoreOxField(copy,g.farm);assert.deepEqual(loaded,g.s);assert.equal(g.farm.coins,9);
  for(const invalid of [{version:2,untouched:'future'},{...copy,job:{...copy.job,rows:[1,1]}},{...copy,owned:false}]){
    const state=restoreOxField(invalid,g.farm),before=g.snapshot();assert.ok(state.readOnly);
    assert.ok(!workOxField(state,g.farm,g.basket,'hire',0,0).ok);assert.deepEqual(g.snapshot(),before);assert.deepEqual(serializeOxField(state),invalid);
  }
  g.work('sow',0,'standard');g.work('water',0);g.tick(65);g.basket.stock.carrot.standard=Number.MAX_SAFE_INTEGER;
  let before=g.snapshot();assert.ok(!g.work('harvest',0).ok);assert.deepEqual(g.snapshot(),before);
  g.basket.mode='sell';g.farm.coins=Number.MAX_SAFE_INTEGER;before=g.snapshot();assert.ok(!g.work('harvest',0).ok);assert.deepEqual(g.snapshot(),before);
});

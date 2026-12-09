import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DAY_SECONDS,START_SECONDS,createFarm} from '../src/farm.js';
import {restoreJournal} from '../src/journal.js';
import {oliveView,restoreOliveTerrace,serializeOliveTerrace,advanceOliveTerrace,workOliveTerrace} from '../src/olive-terrace.js';
import {restoreBasket,sellStored} from '../src/harvest-basket.js';
import {basketPanel} from '../src/basket-ui.js';
import {restoreProduceStore,moveStoredProduce} from '../src/produce-store.js';
import {oliveTerracePanel} from '../src/olive-terrace-ui.js';
import {exportGame,parseGameFile} from '../src/save-game.js';

function terrace(){
  const farm=createFarm();farm.regionId='coast';farm.coins=30;
  const field=restoreOliveTerrace(undefined,farm),basket=restoreBasket(),act=(action,rev=field.revision)=>workOliveTerrace(field,farm,basket,action,rev);
  return {field,basket,farm,act,wait(seconds){farm.elapsed+=seconds;advanceOliveTerrace(field,farm);}};
}
test('picking spring olives green starts a new setting while the same unpicked crop ripens',()=>{
  const early=terrace(),late=terrace();
  for(const g of [early,late]){
    assert.ok(g.act('buy').ok);assert.equal(g.farm.coins,0);assert.equal(g.act('buy',0).ok,false);
    assert.equal(g.act('water').ok,false);g.wait(60);assert.ok(g.act('water').ok);assert.equal(g.act('water').ok,false);
    g.wait(119);assert.equal(oliveView(g.field,g.farm).stage,'flowers');g.wait(1);
    assert.equal(oliveView(g.field,g.farm).stage,'green');
  }
  assert.equal(early.act('pick-green').coins,12);assert.equal(early.act('pick-green').ok,false);
  for(const g of [early,late])g.wait(210);
  assert.equal(oliveView(early.field,early.farm).stage,'flowers');assert.equal(oliveView(late.field,late.farm).stage,'ripe');
  const before=structuredClone(late.field);
  assert.equal(late.act('pick-green').ok,false);assert.deepEqual(late.field,before);
  assert.equal(late.act('pick-ripe').coins,24);
  early.wait(30);late.wait(30);
  assert.equal(early.act('pick-green').coins,12);assert.equal(late.act('pick-green').ok,false);
  assert.deepEqual(early.field.harvests,{green:6,ripe:0});assert.deepEqual(late.field.harvests,{green:0,ripe:3});
  assert.equal(early.farm.coins,24);assert.equal(late.farm.coins,24);
});
test('new buds overwinter while green fruit may color, with the same result across sleep and normal ticks',()=>{
  const winterStart=24*DAY_SECONDS-START_SECONDS,one=terrace(),ticks=terrace();
  for(const g of [one,ticks]){
    g.wait(winterStart-160);g.act('buy');g.wait(160);
    assert.ok(oliveView(g.field,g.farm).dormant);
  }
  one.wait(8*DAY_SECONDS+80);
  for(let i=0;i<8*DAY_SECONDS+80;i++)ticks.wait(1);
  assert.deepEqual(ticks.field,one.field);assert.equal(oliveView(one.field,one.farm).stage,'green');
  const onBranch=terrace();onBranch.wait(winterStart-240);onBranch.act('buy');onBranch.wait(240);
  assert.equal(oliveView(onBranch.field,onBranch.farm).dormant,false);onBranch.wait(210);
  assert.equal(onBranch.act('pick-ripe').coins,24);assert.ok(oliveView(onBranch.field,onBranch.farm).dormant);
});
test('both grades survive sale, reserve on the cottage shelf and portable save with one cultivar',()=>{
  const g=terrace(),{farm,field,basket}=g,store=restoreProduceStore();g.act('buy');basket.mode='store';
  g.wait(240);assert.equal(g.act('pick-green').stored,3);g.wait(450);assert.equal(g.act('pick-ripe').stored,3);assert.equal(farm.coins,0);
  const move=(direction,varietyId)=>moveStoredProduce(store,basket,farm,{region:'coast',revision:store.gardens.coast.revision,basketRevision:basket.revision,cropId:'olive',varietyId,amount:1,direction});
  for(const grade of ['green','ripe'])assert.ok(move('reserve',grade).ok);
  assert.equal(sellStored(basket,farm,'olive','green',2,basket.revision).coins,8);
  assert.equal(sellStored(basket,farm,'olive','ripe',2,basket.revision).coins,16);
  const file=exportGame({farm,journal:restoreJournal(),extensions:{oliveTerrace:serializeOliveTerrace(field),basket,produceStore:store}});
  assert.equal(file.ok,true);
  const loaded=parseGameFile(file.text);assert.equal(loaded.ok,true);
  const e=loaded.data.extensions;
  assert.deepEqual(restoreOliveTerrace(e.oliveTerrace,loaded.data.farm),field);
  assert.deepEqual(restoreProduceStore(e.produceStore).gardens.coast.stock,{'olive/green':1,'olive/ripe':1});
  assert.deepEqual(restoreBasket(e.basket).stock.olive,{green:0,ripe:0});
  for(const grade of ['green','ripe']){
    assert.ok(move('withdraw',grade).ok);assert.ok(readFileSync(new URL('../public/specimens/olive-'+grade+'.webp',import.meta.url)).subarray(0,4).equals(Buffer.from('RIFF')));
  }
  const page=basketPanel(basket,farm).render();assert.match(page,/2가지 수확물/);
  assert.match(page,/미션올리브 청과/);assert.match(page,/미션올리브 완숙과/);
});
test('insufficient funds, unknown saves, stale remote actions and overflows preserve the parcel and inventory',()=>{
  const g=terrace(),{field,farm,basket}=g;farm.coins--;assert.equal(g.act('buy').ok,false);assert.equal(field.owned,false);
  farm.coins++;farm.regionId='meadow';assert.equal(g.act('buy').ok,false);farm.regionId='coast';g.act('buy');g.wait(240);
  for(const raw of [{version:9,tree:{harvests:77}},{...field,harvests:{green:1,ripe:0}}]){
    const copy=restoreOliveTerrace(raw,farm),before=structuredClone([basket,farm]);
    assert.ok(copy.readOnly);assert.equal(workOliveTerrace(copy,farm,basket,'pick-green',0).ok,false);
    assert.deepEqual(serializeOliveTerrace(copy),raw);assert.deepEqual([basket,farm],before);
  }
  farm.coins=Number.MAX_SAFE_INTEGER;
  let snapshot=structuredClone([field,farm,basket]);assert.equal(g.act('pick-green').ok,false);assert.deepEqual([field,farm,basket],snapshot);
  basket.mode='store';basket.stock.olive.green=Number.MAX_SAFE_INTEGER;
  snapshot=structuredClone([field,farm,basket]);assert.equal(g.act('pick-green').ok,false);assert.deepEqual([field,farm,basket],snapshot);
  basket.stock.olive.green=0;
  const p=oliveTerracePanel({oliveTerrace:field,farm,basket,scene:{place:{id:'orchard'}}});
  assert.ok(p.handle('olive-pick-green',String(field.revision),{}));assert.equal(field.harvests.green,0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm} from '../src/farm.js';
import {restoreBasket,sellStored} from '../src/harvest-basket.js';
import {BASIL,advanceWindowBasil,basilWindowView,plantGiftBasil,restoreWindowBasil,serializeWindowBasil,takeRootedBasil,tendWindowBasil} from '../src/window-basil.js';
import {windowBasilPanel} from '../src/window-basil-ui.js';
import {basketPanel} from '../src/basket-ui.js';

function garden(mode='sell'){
  const farm=createFarm(),windowBasil=restoreWindowBasil(null,farm),basket=restoreBasket({mode});
  const view=()=>basilWindowView(windowBasil,farm);
  const work=(action,slot=0,revision=view().revision)=>tendWindowBasil(windowBasil,farm,basket,action,slot,revision);
  const tick=seconds=>{farm.elapsed+=seconds;advanceWindowBasil(windowBasil,farm);};
  return {farm,basket,windowBasil,view,work,tick};
}
test('one purchased basil keeps its roots through harvest, while retained leaves can pay for another pot',()=>{
  const c=garden('store'),{farm,basket,work,tick,view}=c;
  assert.equal(farm.coins,12);
  assert.ok(work('buy').ok);assert.equal(farm.coins,6);
  tick(160);assert.equal(view().slots[0].waterMl,0);assert.equal(view().slots[0].growth,.86);
  assert.equal(work('harvest').ok,false);
  assert.ok(work('water').ok);tick(14);assert.equal(view().slots[0].growth,1);
  assert.deepEqual([work('harvest').stored,view().harvests,basket.stock.basil.standard,farm.coins],[1,1,1,6]);
  assert.equal(view().slots[0].growth,.45);assert.ok(!work('harvest').ok);
  const sale=sellStored(basket,farm,'basil','standard',1,basket.revision);
  assert.equal(sale.coins,4);assert.equal(farm.coins,10);
  basket.mode='sell';tick(55);assert.equal(work('harvest').coins,4);assert.equal(view().harvests,2);
  assert.deepEqual([farm.coins,basket.stock.basil.standard],[14,0]);
  assert.ok(work('extend').ok);assert.deepEqual([view().slots.length,farm.coins],[2,2]);
  assert.equal(work('extend').ok,false);
  farm.regionId='coast';assert.deepEqual(view().slots,[null]);assert.equal(view().harvests,0);
  farm.regionId='meadow';assert.equal(view().harvests,2);
});
test('one cutting costs mother growth, roots over garden time and occupies exactly one empty purchased pot',()=>{
  const {work,tick,view,farm}=garden();
  farm.coins=30;work('buy');work('water');work('extend');
  tick(50);assert.equal(work('cut').ok,false);
  tick(1);assert.ok(work('cut').ok);assert.equal(view().slots[0].growth,.25);
  assert.deepEqual(view().cutting,{rooted:false,progress:0});
  tick(BASIL.rootSeconds-1);assert.equal(work('transplant',1).ok,false);
  assert.equal(work('cut').ok,false);
  tick(1);assert.equal(view().cutting.rooted,true);
  const rooted=view();assert.equal(work('transplant',0).ok,false);assert.deepEqual(view(),rooted);
  const rev=view().revision;assert.ok(work('transplant',1,rev).ok);
  assert.equal(work('transplant',1,rev).ok,false);
  assert.deepEqual(view().slots[1],{source:'cutting',originRegion:'meadow',growth:.24,waterMl:80});
  assert.equal(view().cutting,null);
});
test('detached and received cuttings preserve origin, validate space and reject stale requests without mutating either region',()=>{
  const {windowBasil:state,work,tick,view,farm}=garden();
  work('buy');work('water');tick(75);work('cut');
  const waiting=view();assert.ok(!takeRootedBasil(state,farm,waiting.revision).ok);assert.deepEqual(view(),waiting);
  tick(90);const offer=view();const sent=takeRootedBasil(state,farm,offer.revision);
  assert.ok(sent.ok);assert.equal(sent.originRegion,'meadow');assert.equal(view().cutting,null);
  assert.ok(!takeRootedBasil(state,farm,offer.revision).ok);
  assert.ok(!plantGiftBasil(state,farm,0,'coast',view().revision).ok);
  farm.regionId='highland';const before=view();
  assert.ok(!plantGiftBasil(state,farm,1,sent.originRegion,before.revision).ok);
  assert.ok(!plantGiftBasil(state,farm,0,'unknown',before.revision).ok);assert.deepEqual(view(),before);
  assert.ok(plantGiftBasil(state,farm,0,sent.originRegion,before.revision).ok);
  assert.ok(!plantGiftBasil(state,farm,0,sent.originRegion,before.revision).ok);
  assert.equal(view().slots[0].source,'gift');assert.equal(view().slots[0].originRegion,'meadow');
});
test('watering and growth remain partition-independent across a rest, reload and absence from home',()=>{
  const {windowBasil:state,work,tick,farm}=garden();
  work('buy');work('water');tick(74);work('cut');farm.regionId='coast';work('buy');
  state.gardens.futureNote={note:'retain extra data'};
  const copy=restoreWindowBasil(JSON.parse(JSON.stringify(serializeWindowBasil(state))),farm);
  const before=farm.elapsed;
  for(let s=1;s<=1200;s++)advanceWindowBasil(copy,{...farm,elapsed:before+s});
  tick(1200);assert.deepEqual(state,copy);
  assert.deepEqual(restoreWindowBasil(serializeWindowBasil(copy),farm),copy);
  assert.equal(basilWindowView(state,{...farm,regionId:'meadow'}).cutting.rooted,true);
});
test('failed purchase, overflowed payment and incompatible extensions preserve wallet, plant and received data',()=>{
  const {farm,basket,work,tick,view,windowBasil}=garden('store');
  const untouched=()=>structuredClone({farm,windowBasil,basket});
  let before=untouched();assert.ok(!work('buy',1).ok);assert.deepEqual(untouched(),before);
  work('buy');work('water');tick(76);basket.stock.basil.standard=Number.MAX_SAFE_INTEGER;
  before=untouched();assert.ok(!work('harvest').ok);assert.deepEqual(untouched(),before);
  basket.mode='sell';farm.coins=Number.MAX_SAFE_INTEGER;before=untouched();assert.ok(!work('harvest').ok);assert.deepEqual(untouched(),before);
  farm.coins=12;windowBasil.gardens.meadow.harvests=Number.MAX_SAFE_INTEGER;before=untouched();assert.ok(!work('harvest').ok);assert.deepEqual(untouched(),before);
  for(const src of [{version:8,unread:['future']},{...windowBasil,gardens:{}}]){
    const locked=restoreWindowBasil(src,farm),info=basilWindowView(locked,farm);
    assert.equal(info.locked,true);assert.ok(!tendWindowBasil(locked,farm,basket,'buy',0,0).ok);
    assert.deepEqual(serializeWindowBasil(locked),src);
  }
  assert.equal(view().slots[0].growth,1);
});
test('the window and basket show the actual local action, price, origin and old-screen revision',()=>{
  const c=garden('store'),ui=windowBasilPanel(c),command=ui.render().match(/data-cmd="basil-buy" data-id="([^"]+)"/)[1];
  assert.ok(ui.act('basil-buy',command).ok);assert.ok(!ui.act('basil-buy',command).ok);
  c.work('water');c.tick(76);assert.match(ui.render(),/잎 한 묶음 바구니에 담기/);
  c.work('harvest');
  const basket=basketPanel(c.basket,c.farm).render();assert.match(basket,/스위트바질 잎/);assert.match(basket,/basil-light/);
  c.farm.regionId='coast';assert.ok(!ui.act('basil-buy',command).ok);
  assert.ok(plantGiftBasil(c.windowBasil,c.farm,0,'highland',c.view().revision).ok);
  assert.match(ui.render(),/구름재에서 온 나눔 모종/);
});

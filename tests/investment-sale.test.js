import assert from 'node:assert/strict';
import test from 'node:test';
import {createFarm} from '../src/farm.js';
import {restorePotatoes} from '../src/potato-field.js';
import {restoreWindowBasil} from '../src/window-basil.js';
import {restoreOliveTerrace} from '../src/olive-terrace.js';
import {restoreRainGarden} from '../src/rain-garden.js';
import {restoreProduceStore,moveStoredProduce} from '../src/produce-store.js';
import {restoreHomestead,installFixture} from '../src/homestead.js';
import {restoreIrrigation,connectDrip} from '../src/irrigation.js';
import {restoreArchive} from '../src/seed-archive.js';
import {restoreBasket,sellStored} from '../src/harvest-basket.js';
import {quoteInvestmentSale,sellForInvestment,investmentPlanner} from '../src/harvest-investments.js';

function garden(){
  const farm=createFarm();
  return {farm,basket:restoreBasket(),potatoes:restorePotatoes(null,farm),windowBasil:restoreWindowBasil(null,farm),
    rainGarden:restoreRainGarden(null,farm),oliveTerrace:restoreOliveTerrace(null,farm),archive:restoreArchive(null),
    home:restoreHomestead(),irrigation:restoreIrrigation(null,farm),oxField:{owned:false},paddy:{annex:{phase:'available'}},produceStore:restoreProduceStore()};
}
const plan=(c,id,lot='potato/standard')=>quoteInvestmentSale(c,id,lot);

test('goal funding sells the least whole quantity, preserves shelf reservations, shows cash change and never buys the target',()=>{
  const c=garden();c.farm.coins=13;c.basket.stock.potato.standard=10;
  const held=c.produceStore.gardens.meadow;
  assert.ok(moveStoredProduce(c.produceStore,c.basket,c.farm,{region:'meadow',revision:held.revision,basketRevision:c.basket.revision,
    cropId:'potato',varietyId:'standard',amount:4,direction:'reserve'}).ok);
  const before=structuredClone(c);
  const offer=plan(c,'potato');
  assert.ok(offer.ok);assert.equal(offer.gap,11);assert.equal(offer.amount,4);assert.equal(offer.coins,12);
  assert.equal(offer.remaining,2);assert.equal(offer.balance,25);assert.equal(offer.afterPurchase,1);
  assert.deepEqual(c,before);
  assert.ok(sellForInvestment(c,offer).ok);
  assert.equal(c.farm.coins,25);assert.equal(c.basket.stock.potato.standard,2);assert.equal(held.stock['potato/standard'],4);
  assert.equal(c.basket.soldPotatoes,true);assert.equal(c.potatoes.ownsAnnex,false);
  assert.equal(sellForInvestment(c,offer).ok,false);assert.equal(plan(c,'potato').ok,false);
});
test('one scarce variety can cover part of the gap, then another explicit sale finishes the greenhouse budget',()=>{
  const c=garden(),ui=investmentPlanner(c);c.farm.coins=28;
  c.basket.stock.potato.standard=2;c.basket.stock.basil.standard=6;
  const before=structuredClone(c);
  ui.chooseGoal('greenhouse');ui.chooseLot('potato/standard');
  const first=plan(c,'greenhouse');
  assert.equal(first.amount,2);assert.equal(first.afterPurchase,-14);
  const html=ui.render();assert.equal((html.match(/data-investment-lot/g)??[]).length,1);
  assert.equal((html.match(/data-cmd="investment-sell"/g)??[]).length,1);
  assert.match(html,/2개를 팔면 6동전.*이 품종 0개.*지갑에 34동전.*14동전 더 필요/);
  assert.deepEqual(c,before);assert.ok(ui.sell(first.ticket).ok);
  assert.equal(c.basket.stock.basil.standard,6);assert.equal(c.farm.coins,34);
  assert.doesNotMatch(ui.render(),/수미감자.*2개 판매|data-cmd="investment-sell"/);
  ui.chooseLot('basil/standard');const second=plan(c,'greenhouse','basil/standard');
  assert.equal(second.amount,4);assert.equal(second.afterPurchase,2);
  assert.match(ui.render(),/4개를 팔면 16동전.*이 품종 2개.*지갑에 50동전.*구입 뒤 2동전/);
  assert.ok(ui.sell(second.ticket).ok);assert.equal(c.basket.stock.basil.standard,2);
  assert.match(ui.render(),/지금 가진 동전으로 마련/);assert.doesNotMatch(ui.render(),/data-cmd="investment-sell"/);
  assert.equal(c.farm.regions.meadow.greenhouseBed,null);
});
test('an earlier estimate cannot spend a different wallet, a different basket or fund a replaced or newly owned local target',()=>{
  for(const change of [
    c=>{c.farm.coins++;},c=>{c.farm.regionId='coast';},c=>{c.potatoes.ownsAnnex=true;},
    c=>{sellStored(c.basket,c.farm,'carrot','standard',1,c.basket.revision);},
  ]){
    const c=garden();c.basket.stock.potato.standard=8;c.basket.stock.carrot.standard=2;
    const offer=plan(c,'potato');change(c);const before=structuredClone(c);
    assert.equal(sellForInvestment(c,offer).ok,false);assert.deepEqual(c,before);
  }
  const c=garden();c.farm.coins=8;c.basket.stock.basil.standard=9;
  const barrel=plan(c,'irrigation','basil/standard');assert.equal(barrel.amount,1);
  c.farm.coins+=12;assert.ok(installFixture(c.home,c.farm,'west','barrel').ok);
  assert.equal(c.farm.coins,8);
  const pipe=plan(c,'irrigation','basil/standard');assert.equal(pipe.amount,5);
  assert.equal(sellForInvestment(c,barrel).ok,false);
  c.farm.coins+=26;assert.ok(connectDrip(c.irrigation,c.home,c.farm,'west',0).ok);
  assert.equal(c.farm.coins,8);assert.equal(sellForInvestment(c,pipe).ok,false);
  const branch=plan(c,'irrigation','basil/standard');assert.equal(branch.amount,3);
  assert.ok(sellForInvestment(c,branch).ok);assert.equal(c.farm.coins,20);
});
test('empty stock, stale selection, a free task and invalid varieties never produce an actionable sale',()=>{
  const c=garden(),ui=investmentPlanner(c);
  ui.chooseGoal('rice');assert.match(ui.render(),/바구니에 팔 수확물이 없어요/);
  c.basket.stock.potato.standard=15;ui.chooseLot('potato/standard');assert.match(ui.render(),/data-cmd="investment-sell"/);
  const old=plan(c,'rice');ui.chooseGoal('olive');assert.equal(ui.sell(old.ticket).ok,false);
  ui.chooseGoal('rice');ui.chooseLot('potato/standard');ui.render();
  c.paddy.annex.phase='owned';assert.equal(ui.sell(old.ticket).ok,false);
  assert.doesNotMatch(ui.render(),/data-cmd="investment-sell"|data-investment-lot/);
  ui.chooseGoal('rice');assert.match(ui.render(),/수확물을 판매할 필요 없이/);
  ui.chooseGoal('greenhouse');c.farm.regionId='highland';assert.doesNotMatch(ui.render(),/data-investment-lot|data-cmd="investment-sell"/);
  for(const lot of ['__proto__/standard','carrot/toString','potato/standard/extra','potato/early',null])assert.equal(plan(c,'greenhouse',lot).ok,false);
  assert.equal(plan(c,'unknown').ok,false);
  ui.chooseGoal('greenhouse');ui.reset();assert.doesNotMatch(ui.render(),/data-investment-lot|data-cmd="investment-sell"/);
});

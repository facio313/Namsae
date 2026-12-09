import assert from 'node:assert/strict';
import test from 'node:test';
import {CROPS, DAY_SECONDS, createFarm, advanceFarm, plant, water, travel} from '../src/farm.js';
import {restoreOrchard, advanceOrchard, FRUIT_TREES} from '../src/orchard.js';
import {restoreBorders, discoverBorderFlower, plantBorder, advanceFarmWithBorders} from '../src/flower-borders.js';
import {restoreBasket, gatherBed, gatherTree, sellStored, seasonalBasket, deliverBasket, produceValue} from '../src/harvest-basket.js';

test('direct sale remains the default and storage gives seeds and harvest credit without paying twice', () => {
  const farm=createFarm(), borders=restoreBorders(null,farm), basket=restoreBasket();
  const coins=farm.coins, seeds=farm.seeds.carrot;
  const first=gatherBed(basket,borders,farm,0,0);
  assert.equal(first.ok,true);
  assert.equal(farm.coins,coins+CROPS.carrot.value);
  assert.equal(farm.seeds.carrot,seeds+1);
  assert.equal(basket.stock.carrot.standard,0);

  basket.mode='store';
  discoverBorderFlower(borders,farm,'springNursery');
  plantBorder(borders,farm,0,'daisy');
  borders.gardens.meadow[0].growth=1;
  plant(farm,0,0,'strawberry','early');water(farm,0,0);
  advanceFarmWithBorders(borders,farm,110);
  const priorCoins=farm.coins, priorSeeds=farm.seeds.strawberry;
  const picked=gatherBed(basket,borders,farm,0,0);
  assert.equal(picked.bonusFruit,1);assert.equal(picked.stored,2);assert.equal(picked.coins,0);
  assert.equal(farm.coins,priorCoins);assert.equal(farm.seeds.strawberry,priorSeeds+1);
  assert.equal(farm.harvests.strawberry,1);
  assert.equal(basket.stock.strawberry.early,2);
  assert.equal(gatherBed(basket,borders,farm,0,0).ok,false);
  const revision=basket.revision;
  assert.equal(sellStored(basket,farm,'strawberry','early',1,revision).coins,CROPS.strawberry.varieties.early.value);
  assert.equal(sellStored(basket,farm,'strawberry','early',1,revision).ok,false);
  assert.equal(basket.stock.strawberry.early,1);
  assert.deepEqual(restoreBasket(structuredClone(basket)),basket);
});

test('tree fruit moves as a whole batch with the pruning bonus and renews after picking', () => {
  const farm=createFarm(), orchard=restoreOrchard(null,farm), basket=restoreBasket({mode:'store'});
  advanceFarm(farm,2*DAY_SECONDS);advanceOrchard(orchard,farm);
  orchard.gardens.meadow[0].pruned=true;
  const before=farm.coins, picked=gatherTree(basket,orchard,farm,0);
  assert.equal(picked.coins,0);
  assert.equal(picked.stored,FRUIT_TREES.plum.varieties.standard.fruitCount+1);
  assert.equal(orchard.harvests.plum.standard,picked.stored);
  assert.equal(orchard.gardens.meadow[0].ripeness,0);
  assert.equal(gatherTree(basket,orchard,farm,0).ok,false);
  assert.equal(farm.coins,before);
  assert.equal(sellStored(basket,farm,'plum','standard',picked.stored,basket.revision).ok,true);
  assert.equal(farm.coins,before+picked.stored*produceValue('plum','standard'));
});

test('a pollinated harvest keeps its mother, soil and bonus until both fruit fit in the basket',()=>{
  const farm=createFarm(), borders=restoreBorders(null,farm), basket=restoreBasket({mode:'store'});
  gatherBed(basket,borders,farm,0,0);
  discoverBorderFlower(borders,farm,'springNursery');plantBorder(borders,farm,0,'daisy');
  borders.gardens.meadow[0].growth=1;
  plant(farm,0,0,'strawberry','early');water(farm,0,0);advanceFarmWithBorders(borders,farm,110);
  const max=Number.MAX_SAFE_INTEGER;basket.stock.strawberry.early=max-1;
  const before=structuredClone({farm,borders,basket});
  assert.equal(gatherBed(basket,borders,farm,0,0).ok,false);
  assert.deepEqual({farm,borders,basket},before);
  basket.stock.strawberry.early=max-2;
  const picked=gatherBed(basket,borders,farm,0,0);
  assert.equal(picked.stored,2);assert.equal(basket.stock.strawberry.early,max);
  assert.equal(farm.coins,before.farm.coins);assert.equal(farm.harvests.strawberry,1);
});

test('seasonal delivery deducts named varieties, pays their value and premium once per local season', () => {
  const farm=createFarm(), basket=restoreBasket();
  basket.stock.carrot.standard=1;basket.stock.carrot.early=1;
  const first=seasonalBasket(basket,farm);
  const coins=farm.coins;
  assert.equal(first.ready,false);assert.equal(deliverBasket(basket,farm,'meadow',first.serial,basket.revision).ok,false);
  basket.stock.pea.standard=3;
  assert.equal(seasonalBasket(basket,farm).ready,true);
  assert.equal(deliverBasket(basket,farm,'coast',1,0).ok,false);
  const reward=deliverBasket(basket,farm,'meadow',1,0);
  const expected=produceValue('carrot','standard')+produceValue('carrot','early')+produceValue('pea','standard')+first.premium;
  assert.equal(reward.coins,expected);assert.equal(farm.coins,coins+expected);
  assert.deepEqual(basket.stock.carrot,{standard:0,early:0});assert.equal(basket.stock.pea.standard,2);
  assert.deepEqual(basket.deliveries.meadow,{last:1,total:1,seasons:1});
  assert.equal(deliverBasket(basket,farm,'meadow',1,1).ok,false);

  for(const [id,qty] of [['carrot',10],['lettuce',10],['plum',10],['strawberry',10],['pumpkin',10],['pea',10]])basket.stock[id].standard=qty;
  for(const serial of [2,3,4,5]){
    advanceFarm(farm,8*DAY_SECONDS);
    const order=seasonalBasket(basket,farm);
    assert.equal(order.serial,serial);assert.equal(order.delivered,false);
    if(serial===3){
      assert.equal(order.ready,false);
      basket.stock.carrot.early=1;
    }
    assert.equal(deliverBasket(basket,farm,'meadow',serial-1,basket.revision).ok,false);
    assert.equal(deliverBasket(basket,farm,'meadow',serial,basket.revision).ok,true);
  }
  assert.deepEqual(basket.deliveries.meadow,{last:5,total:5,seasons:15});
  travel(farm,'coast');assert.equal(seasonalBasket(basket,farm).delivered,false);
});

test('future commands, unavailable amounts and damaged or missing save extensions leave stock and money consistent', () => {
  const farm=createFarm();
  const basket=restoreBasket({stock:{pea:{standard:-4,early:1.5}},deliveries:{coast:{seasons:65,last:-1}},revision:null});
  assert.deepEqual(basket.stock.pea,{standard:0,early:0});
  assert.deepEqual(basket.deliveries.coast,{last:0,total:0,seasons:0});
  const before=structuredClone(basket),coins=farm.coins;
  for(const [id,v,n] of [['pea','early',1],['pea','unknown',0],['__proto__','early',1]]){
    assert.equal(sellStored(basket,farm,id,v,n,0).ok,false);
  }
  assert.deepEqual(basket,before);assert.equal(farm.coins,coins);
});

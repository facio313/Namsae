import assert from 'node:assert/strict';
import test from 'node:test';
import {createFarm,advanceFarm,DAY_SECONDS,SEEDS_PER_PACKET} from '../src/farm.js';
import {restoreBasket,seasonalBasket,sellStored} from '../src/harvest-basket.js';
import {collectDriedSeeds,expandProduceStore,moveStoredProduce,restoreProduceStore,serializeProduceStore,startDryingSeeds} from '../src/produce-store.js';

function setup(){
  const farm=createFarm(),basket=restoreBasket(),store=restoreProduceStore();
  const shelf=store.gardens.meadow;
  const move=(direction,cropId,amount,extra={})=>moveStoredProduce(store,basket,farm,{
    region:'meadow',revision:shelf.revision,basketRevision:basket.revision,varietyId:'standard',direction,cropId,amount,...extra,
  });
  return {farm,basket,store,shelf,move};
}
test('reserved produce is excluded from sales and orders, and proceeds buy real shelf space',()=>{
  const {farm,basket,store,shelf,move}=setup();
  basket.stock.carrot.standard=10;basket.stock.pea.standard=1;
  assert.equal(seasonalBasket(basket,farm).ready,true);
  assert.equal(move('reserve','carrot',3).ok,true);assert.equal(move('reserve','pea',1).ok,true);
  assert.equal(seasonalBasket(basket,farm).ready,false);
  const before=structuredClone({farm,basket,store});
  assert.equal(move('reserve','carrot',1).ok,false);
  assert.equal(move('withdraw','pea',1,{region:'coast'}).ok,false);
  assert.equal(move('withdraw','pea',1,{basketRevision:basket.revision-1}).ok,false);
  assert.equal(expandProduceStore(store,farm,'meadow',shelf.revision).ok,false);
  assert.deepEqual({farm,basket,store},before);
  assert.equal(sellStored(basket,farm,'carrot','standard',7,basket.revision).coins,21);
  const wallets=farm.coins;
  assert.equal(expandProduceStore(store,farm,'meadow',shelf.revision).ok,true);
  assert.equal(farm.coins,wallets-16);assert.equal(shelf.level,1);
  assert.equal(move('withdraw','carrot',3).ok,true);assert.equal(move('withdraw','pea',1).ok,true);
  assert.equal(seasonalBasket(basket,farm).ready,true);
  assert.deepEqual(shelf.stock,{});
  assert.deepEqual(restoreProduceStore(serializeProduceStore(store)),store);
});

test('one ripe fruit yields one packet after one day of actual garden time, including a save/reload',()=>{
  const {farm,basket,store,shelf,move}=setup();
  basket.stock.tomato.standard=2;
  assert.equal(move('reserve','tomato',2).ok,true);
  const beforeSeeds=farm.seeds.tomato;
  assert.equal(startDryingSeeds(store,farm,'meadow',shelf.revision,'tomato','standard').ok,true);
  assert.equal(startDryingSeeds(store,farm,'meadow',shelf.revision,'tomato','standard').ok,false);
  assert.equal(shelf.stock['tomato/standard'],1);
  advanceFarm(farm,DAY_SECONDS-1);
  const resumed=restoreProduceStore(structuredClone(serializeProduceStore(store))),rev=shelf.revision;
  assert.equal(collectDriedSeeds(resumed,farm,'meadow',rev).ok,false);
  advanceFarm(farm,1);
  assert.equal(collectDriedSeeds(resumed,farm,'meadow',rev).ok,true);
  assert.equal(collectDriedSeeds(resumed,farm,'meadow',rev).ok,false);
  assert.equal(farm.seeds.tomato,beforeSeeds+SEEDS_PER_PACKET);
  assert.equal(farm.coins,12);assert.equal(farm.harvests.tomato,0);
});

test('future and damaged shelves preserve the saved data, overflows leave items where they were',()=>{
  const {farm,basket,store,shelf,move}=setup();
  for(const raw of [{version:7,kept:'new format'},{version:1,gardens:{meadow:{stock:{'tomato/standard':-1}}}}]){
    const restored=restoreProduceStore(raw);
    assert.equal(serializeProduceStore(restored).version,raw.version);
    assert.deepEqual(serializeProduceStore(restored),raw);
    assert.equal(expandProduceStore(restored,farm,'meadow',0).ok,false);
  }
  // Older saves can hold more in the basket than a new shelf's capacity.
  basket.stock.tomato.standard=Number.MAX_SAFE_INTEGER;
  assert.equal(move('reserve','tomato',1).ok,true);
  basket.stock.tomato.standard=Number.MAX_SAFE_INTEGER;
  const before=structuredClone({store,basket});
  assert.equal(move('withdraw','tomato',1).ok,false);
  assert.deepEqual({store,basket},before);
  assert.equal(startDryingSeeds(store,farm,'meadow',shelf.revision,'tomato','standard').ok,true);
  farm.seeds.tomato=Number.MAX_SAFE_INTEGER;advanceFarm(farm,DAY_SECONDS);
  assert.equal(collectDriedSeeds(store,farm,'meadow',shelf.revision).ok,false);
  assert.ok(shelf.drying);
});

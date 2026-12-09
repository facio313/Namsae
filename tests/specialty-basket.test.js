import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm} from '../src/farm.js';
import {PRODUCE,restoreBasket,produceValue,sellStored} from '../src/harvest-basket.js';
import {RICE_VARIETIES,restorePaddy,plantRice,harvestRice} from '../src/rice-paddy.js';
import {MIST_CROPS,restoreMistGarden,enterMistGarden,plantMistRoot,harvestMistRoot} from '../src/mist-garden.js';
import {VOLCANIC_FRUITS,restoreVolcanicGarden,enterVolcanicGarden,plantVolcanicFruit,harvestVolcanicFruit} from '../src/volcanic-garden.js';
import {TRAVEL_CROPS,restoreTravelPlants,travelPlantWork} from '../src/travel-plants.js';

test('each specialty variety can be stored, carried home, restored and sold at the same price as a direct harvest',()=>{
  const farm=createFarm(),basket=restoreBasket({mode:'store',stock:{carrot:{standard:4}}}),start=farm.coins;
  let value=0,count=0;
  function record(plant,crop,v,qty){
    assert.equal(plant.stored,qty);assert.equal(plant.coins,0);assert.equal(farm.coins,start);
    assert.equal(basket.stock[crop][v],qty);assert.equal(plant.ok,true);
    value+=qty*produceValue(crop,v);count++;
  }
  for(const [v,kind] of Object.entries(RICE_VARIETIES)){
    const p=restorePaddy(null,farm);p.seeds[v]=1;p.plots[0].water=.50;
    assert.ok(plantRice(p,farm,0,v).ok);p.plots[0].growth=1;
    record(harvestRice(p,farm,0,p.plots[0].revision,basket),'rice',v,1);
    assert.equal(p.plots[0].strawBundles,1);assert.equal(p.seeds[v],2);assert.equal(produceValue('rice',v),kind.coins);
  }
  for(const [k,c] of Object.entries(MIST_CROPS))for(const [v,kind] of Object.entries(c.varieties)){
    const m=restoreMistGarden(null,farm);enterMistGarden(m,farm);plantMistRoot(m,farm,0,k,v,0);m.plots[0].growth=1;
    const rev=m.plots[0].revision;record(harvestMistRoot(m,farm,0,rev,basket),k,v,kind.quantity);
    assert.equal(m.seeds[k][v],1);assert.equal(m.harvests[k][v],kind.quantity);assert.equal(harvestMistRoot(m,farm,0,rev,basket).ok,false);
  }
  farm.regionId='coast';
  for(const [k,c] of Object.entries(VOLCANIC_FRUITS))for(const [v,kind] of Object.entries(c.varieties)){
    const g=restoreVolcanicGarden(null,farm);enterVolcanicGarden(g,farm);plantVolcanicFruit(g,farm,0,k,v);
    Object.assign(g.plots[0],{maturity:1,ripeness:1});record(harvestVolcanicFruit(g,farm,0,g.plots[0].revision,basket),k,v,kind.quantity);
    assert.equal(g.plots[0].maturity,1);assert.equal(g.plots[0].ripeness,0);
  }
  assert.equal(count,10);assert.equal(basket.revision,10);
  const restored=restoreBasket(JSON.parse(JSON.stringify(basket)));assert.equal(restored.stock.carrot.standard,4);
  farm.regionId='highland';
  for(const crop of ['rice','taro','ginger','cactus','grape'])for(const v of Object.keys(PRODUCE[crop].varieties)){
    assert.equal(sellStored(restored,farm,crop,v,restored.stock[crop][v],restored.revision).ok,true);
    assert.equal(restored.stock[crop][v],0);
  }
  assert.equal(farm.coins,start+value);
});

test('full inventory preserves every harvest and a full wallet can still store roots and indoor produce',()=>{
  const farm=createFarm(),basket=restoreBasket({mode:'store'}),m=restoreMistGarden(null,farm);
  enterMistGarden(m,farm);plantMistRoot(m,farm,1,'ginger','early',0);m.plots[1].growth=1;let rev=m.plots[1].revision;
  basket.stock.ginger.early=Number.MAX_SAFE_INTEGER;const before=structuredClone(m);
  assert.equal(harvestMistRoot(m,farm,1,rev,basket).ok,false);assert.deepEqual(m,before);assert.equal(basket.revision,0);
  farm.coins=Number.MAX_SAFE_INTEGER;basket.stock.ginger.early=0;
  assert.ok(harvestMistRoot(m,farm,1,rev,basket).ok);assert.equal(farm.coins,Number.MAX_SAFE_INTEGER);
  const travel=restoreTravelPlants(null,farm);travel.revision=2;
  const plant={id:1,cropId:'ginger',varietyId:'early',origin:'mist',maturity:1,ripeness:1,harvests:0};
  travel.cases.meadow.plant=plant;
  const ctx={farm,basket,site:{kind:'cottage',regionId:'meadow'}},work=()=>travelPlantWork(travel,ctx,{kind:'harvest'},travel.revision);
  basket.revision=Number.MAX_SAFE_INTEGER;assert.equal(work().ok,false);assert.equal(plant.ripeness,1);assert.equal(plant.harvests,0);
  basket.revision=1;const res=work();assert.equal(res.stored,TRAVEL_CROPS.ginger.varieties.early.quantity);assert.equal(res.coins,0);
  assert.equal(plant.id,1);assert.equal(plant.harvests,1);assert.equal(plant.ripeness,0);
  assert.equal(work().ok,false);assert.equal(farm.coins,Number.MAX_SAFE_INTEGER);
});

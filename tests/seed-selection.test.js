import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceFarm, createFarm, DAY_SECONDS, plant, restoreFarm, travel, varietyAvailable, water} from '../src/farm.js';
import {createJournal, recordGardenAction, restoreJournal} from '../src/journal.js';
import {restoreBorders} from '../src/flower-borders.js';
import {gatherBed, restoreBasket, seasonalBasket, sellStored} from '../src/harvest-basket.js';
import {crossFlowers, HEIRLOOMS, selectionAt} from '../src/seed-selection.js';
import {recordObservation, restoreArchive} from '../src/seed-archive.js';

function growParents(id) {
  const farm=createFarm();
  travel(farm,HEIRLOOMS[id].regionId);
  const garden=farm.regions[farm.regionId], b=3;
  const [c,d]=[4,5];
  assert.equal(plant(farm,b,c,id,'standard').ok,true);water(farm,b,c);
  assert.equal(plant(farm,b,d,id,'early').ok,true);water(farm,b,d);
  const bed=garden.beds[b];
  assert.equal(selectionAt(farm,b,c).stage,'young');
  while(bed[c].growth<.30)advanceFarm(farm,1);
  assert.deepEqual(selectionAt(farm,b,c).donors,[d]);
  return {farm,b,c,d};
}

test('regional seed selection requires two flowering parents of the same crop, in the same box and home region', () => {
  const farm=createFarm(),b=0;
  plant(farm,b,5,'tomato');farm.regions.meadow.beds[b][5].growth=.5;
  assert.equal(selectionAt(farm,b,5).stage,'away');
  assert.equal(crossFlowers(farm,b,5,2).ok,false);
  const f=growParents('pumpkin');
  f.farm.regions.highland.beds[f.b][f.d].growth=.85;
  assert.equal(selectionAt(f.farm,f.b,f.c).stage,'waiting');
  assert.equal(crossFlowers(f.farm,f.b,f.c,f.d).ok,false);
  f.farm.regions.highland.beds[f.b][f.d].growth=.60;
  assert.equal(crossFlowers(f.farm,f.b,f.c,f.c).ok,false);
  assert.ok(crossFlowers(f.farm,f.b,f.c,f.d).ok);
  assert.equal(crossFlowers(f.farm,f.b,f.c,f.d).ok,false);
  assert.equal(selectionAt(f.farm,f.b,f.c).stage,'marked');
});

for(const id of Object.keys(HEIRLOOMS))test(id+' completed seed selection survives picking the donor, switching region and reloading',()=>{
  const {farm,b,c,d}=growParents(id), basket=restoreBasket({mode:'store'}), home=farm.regionId;
  assert.equal(varietyAvailable(farm,id,'heirloom'),false);
  assert.equal(plant(farm,2,5,id,'heirloom').ok,false);
  assert.ok(crossFlowers(farm,b,c,d).ok);
  advanceFarm(farm,3*DAY_SECONDS);
  const border=restoreBorders(null,farm),coins=farm.coins;
  assert.ok(gatherBed(basket,border,farm,b,d).ok);
  assert.equal(varietyAvailable(farm,id,'heirloom'),false);
  travel(farm,home==='meadow'?'coast':'meadow');
  const restored=restoreFarm(structuredClone(farm));travel(restored,home);
  const gathered=gatherBed(basket,border,restored,b,c);
  assert.equal(gathered.selection,HEIRLOOMS[id].name);assert.equal(gathered.coins,0);
  assert.equal(restored.coins,coins);assert.ok(varietyAvailable(restored,id,'heirloom'));
  assert.equal(gatherBed(basket,border,restored,b,c).ok,false);
  assert.ok(plant(restored,b,c,id,'heirloom').ok);
  assert.equal(restored.regions[home].beds[b][c].crossed,undefined);
  water(restored,b,c);advanceFarm(restored,4*DAY_SECONDS);
  assert.deepEqual(restoreFarm(structuredClone(restored)),restored);
  const journal=createJournal(),seeds=restored.seeds[id];
  assert.ok(gatherBed(basket,border,restored,b,c).ok);
  recordGardenAction(journal,{type:'harvest',regionId:home,cropId:id,varietyId:'heirloom'});
  assert.deepEqual(restoreJournal(structuredClone(journal)),journal);
  assert.equal(restored.seeds[id],seeds+1);
  assert.equal(basket.stock[id].heirloom,1);
  assert.deepEqual(restoreBasket(structuredClone(basket)),basket);
  assert.equal(sellStored(basket,restored,id,'heirloom',1,basket.revision).coins,HEIRLOOMS[id].value);
  const archive=restoreArchive();
  assert.ok(recordObservation(archive,{regionId:home,cropId:id,varietyId:'heirloom',growth:1,moisture:.7,b,c,day:1,hour:8,minute:0}).ok);
  assert.deepEqual(restoreArchive(archive),archive);
});

test('local peak season helps the selected variety and the glasshouse maintains fixed conditions', () => {
  function sample(regionId,day,house,variant){
    const farm=createFarm();travel(farm,regionId);advanceFarm(farm,day*DAY_SECONDS);
    farm.bred={tomato:true};const b=3,c=5;
    if(house)farm.regions[regionId].greenhouseBed=b;
    assert.ok(plant(farm,b,c,'tomato',variant).ok);water(farm,b,c);advanceFarm(farm,10);
    return farm.regions[regionId].beds[b][c].growth;
  }
  const ratio=(id,day,glass)=>sample(id,day,glass,'heirloom')/sample(id,day,glass,'standard');
  const baseline=ratio('coast',0,false);
  assert.ok(Math.abs(ratio('coast',8,false)-baseline*1.4)<1e-9);
  assert.ok(Math.abs(ratio('meadow',8,false)-baseline)<1e-9);
  assert.ok(Math.abs(ratio('coast',8,true)-baseline)<1e-9);
});

test('market baskets accept a specially bred harvest only when cheaper suitable varieties run out', () => {
  const farm=createFarm(), basket=restoreBasket();travel(farm,'coast');
  basket.stock.strawberry.standard=2;basket.stock.tomato.heirloom=1;
  const rare=seasonalBasket(basket,farm);
  assert.equal(rare.ready,true);
  assert.deepEqual(rare.ingredients[1].take,[{v:'heirloom',quantity:1}]);
  basket.stock.tomato.early=1;
  assert.deepEqual(seasonalBasket(basket,farm).ingredients[1].take,[{v:'early',quantity:1}]);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {createFarm, restoreFarm, harvest, plant} from '../src/farm.js';
import {restoreBasket, gatherBed} from '../src/harvest-basket.js';
import {restoreBorders} from '../src/flower-borders.js';
import {TRELLIS_PRICE,trellisState,tendTrellis} from '../src/trellis.js';

test('frames can be folded and raised again without charge and are local to a single bed', () => {
  const farm=createFarm(), wallet=farm.coins;
  assert.equal(tendTrellis(farm,1,2,'install').ok,true);
  assert.equal(tendTrellis(farm,1,2,'install').ok,false);
  assert.equal(farm.coins,wallet-TRELLIS_PRICE);
  assert.equal(tendTrellis(farm,0,2,'install').ok,false);
  assert.equal(trellisState(farm,0,2).frame,'none');
  assert.equal(tendTrellis(farm,1,2,'fold').ok,true);
  const copy=restoreFarm(structuredClone(farm));
  assert.equal(trellisState(copy,1,2).frame,'folded');
  assert.equal(tendTrellis(copy,1,2,'train').ok,false);
  assert.equal(tendTrellis(copy,1,2,'raise').ok,true);
  assert.equal(copy.coins,wallet-TRELLIS_PRICE);
});

test('only growing pea and tomato vines can be tied once and a tied frame stays raised', () => {
  const farm=createFarm();
  assert.equal(tendTrellis(farm,2,2,'install').ok,true);
  const crop=farm.regions.meadow.beds[2][2];
  crop.growth=.14;
  assert.equal(trellisState(farm,2,2).next,'young');
  assert.equal(tendTrellis(farm,2,2,'train').ok,false);
  crop.growth=.15;
  assert.equal(tendTrellis(farm,2,2,'train').ok,true);
  assert.equal(tendTrellis(farm,2,2,'train').ok,false);
  assert.equal(tendTrellis(farm,2,2,'fold').ok,false);
  assert.equal(trellisState(farm,2,0).next,'late');
  assert.equal(trellisState(farm,0,1).next,'other');
  assert.deepEqual(restoreFarm(structuredClone(farm)),farm);
});

test('a tied vine yields two sale units or two stored units, one harvest and one seed', () => {
  for(const mode of ['sell','store']){
    const farm=createFarm(), basket=restoreBasket({mode}), borders=restoreBorders(null,farm);
    tendTrellis(farm,1,2,'install');tendTrellis(farm,1,2,'train');
    farm.regions.meadow.beds[1][2].growth=1;
    const coins=farm.coins,seeds=farm.seeds.tomato;
    const answer=gatherBed(basket,borders,farm,1,2);
    assert.equal(answer.quantity,2);assert.equal(answer.trainedBonus,1);
    assert.equal(farm.harvests.tomato,1);assert.equal(farm.seeds.tomato,seeds+1);
    assert.equal(farm.coins,coins+(mode==='sell'?10:0));
    assert.equal(basket.stock.tomato.early,mode==='store'?2:0);
    assert.equal(trellisState(farm,1,2).tiedCount,0);assert.equal(harvest(farm,1,2).ok,false);
    assert.equal(plant(farm,1,2,'tomato','early').ok,true);
    assert.equal(farm.regions.meadow.beds[1][2].trained,undefined);
    assert.equal(tendTrellis(farm,1,2,'fold').ok,true);
  }
});

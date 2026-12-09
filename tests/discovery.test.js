import assert from 'node:assert/strict';
import test from 'node:test';
import {CROPS,DISCOVERY_CROPS,createFarm,restoreFarm,discoverLocalCrop,buySeeds,plant,travel} from '../src/farm.js';
import {createJournal,restoreJournal} from '../src/journal.js';

test('each trail teaches two cultivars once in its region; collecting and shopping are then persistent',()=>{
  for(const [site,id] of Object.entries(DISCOVERY_CROPS)){
    const f=createFarm();
    assert.equal(buySeeds(f,id).ok,false);
    travel(f,CROPS[id].regionId);
    assert.ok(discoverLocalCrop(f,site).ok);assert.equal(f.seeds[id],3);
    assert.equal(discoverLocalCrop(f,site).ok,false);
    assert.ok(plant(f,3,5,id,'early').ok);
    assert.ok(buySeeds(f,id).ok);
    assert.deepEqual(restoreFarm(f),f);
  }
});
test('legacy six-species player farm and prior harvest totals survive the added crops',()=>{
  const f=createFarm(),j=createJournal();f.coins=91;f.seeds.carrot=13;j.harvests.coast.tomato.early=8;
  delete f.discoveries;
  for(const id of Object.values(DISCOVERY_CROPS)){
    delete f.seeds[id];delete f.harvests[id];
    for(const r of Object.keys(j.harvests))delete j.harvests[r][id];
  }
  const migrated=restoreFarm(f);
  assert.equal(migrated.coins,91);assert.equal(migrated.seeds.carrot,13);assert.equal(migrated.seeds.lettuce,0);assert.equal(migrated.discoveries.corn,false);
  assert.equal(restoreJournal(j).harvests.coast.tomato.early,8);
});

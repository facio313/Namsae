import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,plant,harvest,water,advanceFarm,restoreFarm} from '../src/farm.js';
import {cropFamily,rotationBonus} from '../src/crop-rotation.js';

test('rotation recognises related families and does not change first plantings',()=>{
  assert.equal(cropFamily('eggplant'),cropFamily('tomato'));
  assert.equal(rotationBonus('tomato','eggplant'),0);
  assert.equal(rotationBonus('pea','pea'),0);
  assert.equal(rotationBonus(null,'carrot'),0);
  assert.equal(rotationBonus('lettuce','tomato'),6);
  assert.equal(rotationBonus('pea','carrot'),12);
});
test('actual harvest, resowing and restoration retain each cell’s rotation effect',()=>{
  const farm=createFarm(),g=farm.regions.meadow;
  const worked=g.beds[2][0];worked.growth=1;
  assert.equal(harvest(farm,2,0).ok,true);
  assert.equal(worked.lastCropId,'pea');
  assert.equal(harvest(farm,2,0).ok,false);
  for(const c of [0,5]){
    assert.equal(plant(farm,2,c,'carrot').ok,true);
    water(farm,2,c);
  }
  const replay=restoreFarm(farm);
  for(const state of [farm,replay]){
    advanceFarm(state,10);
    const a=state.regions.meadow.beds[2];
    assert.ok(Math.abs(a[0].growth/a[5].growth-1.12)<1e-9);
  }
  assert.deepEqual(farm,replay);
});

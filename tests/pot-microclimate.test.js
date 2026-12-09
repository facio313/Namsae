import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm, advanceFarm, advanceOutdoorContainers, DAY_SECONDS, START_SECONDS} from '../src/farm.js';
import {advancePotYard, placePot, restorePotYard} from '../src/pot-yard.js';
import {potExposure} from '../src/pot-microclimate.js';

const regions = ['meadow', 'coast', 'highland'];
const year = DAY_SECONDS * 32;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} differs from ${b}`);

function planted(farm, cropId, options={}) {
  const yard = restorePotYard(null, farm);
  for (const regionId of regions) {
    farm.regionId = regionId;
    for (const [x,z] of [[4.5,11],[6.25,12],[8,13.25]]) {
      farm.coins += 6;
      const placed = placePot(yard, farm, x, z);
      assert.equal(placed.ok, true, placed.message);
      Object.assign(yard.gardens[regionId][placed.id], {
        cropId, growth:0, moisture:0.8, varietyId:'standard', ...options
      });
    }
  }
  return yard;
}

test('placement boundaries, dry-down and crop response agree with the three marked sites', () => {
  for (const x of [4,8.75]) {
    assert.deepEqual([11,11.25,13,13.25].map(z=>potExposure(x,z).name),
      ['갈대발 아래','탁 트인 마당','탁 트인 마당','볕돌 곁']);
  }
  for (const [cropId,shadeRate,sunRate] of [
    ['pea',1.12,0.92],['lettuce',1.12,0.92],['tomato',0.86,1.16],['pumpkin',0.86,1.16],
    ['strawberry',0.86,1.16],['eggplant',0.86,1.16],['corn',0.86,1.16],['carrot',1,1],['lavender',1,1]
  ]) {
    const farm=createFarm(), yard=planted(farm,cropId,{lastCropId:'carrot',varietyId:'early'});
    const [shade,open,sun]=yard.gardens.meadow, previous=structuredClone(open);
    advanceFarm(farm,15);
    advancePotYard(yard,farm);
    advanceOutdoorContainers([previous],'meadow',1,15);
    assert.deepEqual(open,previous);
    near(shade.growth,open.growth*shadeRate);
    near(sun.growth,open.growth*sunRate);
    near(.8-shade.moisture,(.8-open.moisture)*.66);
    near(.8-sun.moisture,(.8-open.moisture)*1.25);
    // Coast is cloudy on this same day and gets no clear-sky fruit bonus.
    near(yard.gardens.coast[2].growth,yard.gardens.coast[1].growth);
  }
});

test('the reed screen admits partial rain, dry roots wait for water, and snow pauses every site until thaw', () => {
  const farm=createFarm();
  advanceFarm(farm,2*DAY_SECONDS-START_SECONDS);
  const yard=planted(farm,'pumpkin',{moisture:.19});
  advanceFarm(farm,5);
  advancePotYard(yard,farm);
  const [shade,open,sun]=yard.gardens.meadow;
  near(shade.moisture-.19,(open.moisture-.19)*.68);
  near(sun.moisture,open.moisture);
  assert.equal(shade.growth,0);
  assert.ok(open.growth>0);
  near(sun.growth,open.growth);
  advanceFarm(farm,8);
  advancePotYard(yard,farm);
  assert.ok(shade.growth>0);
  advanceFarm(farm,27*DAY_SECONDS-START_SECONDS-farm.elapsed);
  const snow=planted(farm,'pumpkin',{moisture:.25});
  advanceFarm(farm,DAY_SECONDS);
  advancePotYard(snow,farm);
  for (const row of snow.gardens.highland) {
    assert.equal(row.growth,0);
    assert.ok(row.moisture>.24);
  }
  advanceFarm(farm,14);
  advancePotYard(snow,farm);
  assert.ok(snow.gardens.highland.every(row=>row.growth>0));
});

test('moving a planted pot charges the old site through the move, then uses its new position even from another region', () => {
  const farm=createFarm(), yard=planted(farm,'pea',{varietyId:'heirloom',lastCropId:'tomato'});
  farm.bred={pea:true};
  farm.regionId='meadow';
  const reference=structuredClone(yard), [moving]=yard.gardens.meadow;
  advanceFarm(farm,12);
  advancePotYard(reference,farm);
  const old=structuredClone(reference.gardens.meadow[0]), balance=farm.coins;
  assert.equal(placePot(yard,farm,4.5,13.5,0).ok,true);
  assert.deepEqual(moving,{...old,z:13.5});
  assert.equal(farm.coins,balance);
  farm.regionId='coast';
  const resumed=restorePotYard(structuredClone(yard),farm);
  advanceFarm(farm,9);
  advancePotYard(yard,farm);
  advancePotYard(resumed,farm);
  advancePotYard(reference,farm);
  const [stayed,,sun]=reference.gardens.meadow;
  const perSecond=sun.growth/21;
  near(moving.growth,old.growth+9*perSecond);
  assert.ok(moving.growth<stayed.growth);
  assert.ok(moving.moisture<stayed.moisture);
  assert.deepEqual(resumed,yard);
});

test('old coordinates restore both exposures and all remote sites give identical results across time steps and 50,000 years', () => {
  const farm=createFarm(), yard=planted(farm,'pumpkin',{moisture:.18,lastCropId:'pea'});
  const otherFarm=structuredClone(farm), stepped=restorePotYard(structuredClone(yard),otherFarm);
  farm.regionId='meadow';
  otherFarm.regionId='coast';
  const compare=() => {
    for (const id of regions) {
      for (let i=0; i<3; i++) {
        near(yard.gardens[id][i].growth,stepped.gardens[id][i].growth);
        near(yard.gardens[id][i].moisture,stepped.gardens[id][i].moisture);
      }
    }
  };
  for (const span of [29,209,470.5,1001.5]) {
    advanceFarm(farm,span);
    advancePotYard(yard,farm);
    for (let left=span; left>0; left-=2.5) {
      advanceFarm(otherFarm,Math.min(left,2.5));
      advancePotYard(stepped,otherFarm);
    }
    compare();
  }
  advanceFarm(farm,50000*year+113);
  advancePotYard(yard,farm);
  for(let i=0;i<3*32;i++) {
    advanceFarm(otherFarm,DAY_SECONDS);
    advancePotYard(stepped,otherFarm);
  }
  advanceFarm(otherFarm,113);
  advancePotYard(stepped,otherFarm);
  compare();
  for(const pots of Object.values(yard.gardens)) assert.ok(pots.every(row=>row.growth===1));
});

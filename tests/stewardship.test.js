import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_SECONDS, advanceFarm, createFarm, getConditions, getForecast, harvest, plant,
  restoreFarm, serializeFarm, travel, water,
} from '../src/farm.js';
import { BED_TREATMENTS, applyBedCare, getBedSummary } from '../src/stewardship.js';

const close = (a, b) => assert.ok(Math.abs(a-b) < 1e-9, a + ' differs from ' + b);
const snapshot = state => restoreFarm(serializeFarm(state));

test('bed care spends the displayed cost, stacks different effects and rejects double purchases', () => {
  const farm = createFarm();
  const coins = farm.coins;
  assert.equal(applyBedCare(farm, 0, 'mulch').ok, true);
  assert.equal(applyBedCare(farm, 0, 'compost').ok, true);
  assert.equal(farm.coins, coins - BED_TREATMENTS.mulch.cost - BED_TREATMENTS.compost.cost);
  assert.equal(getBedSummary(farm, 0).mulchSecondsRemaining, DAY_SECONDS*3);
  assert.equal(getBedSummary(farm, 0).compostHarvests, 3);
  const before = serializeFarm(farm);
  for (const [bed, treatment] of [[0,'mulch'],[0,'compost'],[1,'mulch'],[4,'compost'],[0,'__proto__'],['0','mulch']]) {
    assert.equal(applyBedCare(farm, bed, treatment).ok, false);
  }
  assert.equal(serializeFarm(farm), before);
  assert.equal(getBedSummary(farm, 7), null);
  assert.equal(getBedSummary(farm, 0, 'constructor'), null);
});

test('mulch reduces drying by 45%, retains water across travel and allows the full rainfall', () => {
  const farm = createFarm();
  applyBedCare(farm, 0, 'mulch');
  water(farm, 0, 5); water(farm, 1, 5);
  travel(farm, 'coast');
  advanceFarm(farm, 30);
  const { beds } = farm.regions.meadow;
  close(1 - beds[0][5].moisture, (1 - beds[1][5].moisture)*.55);
  assert.equal(getBedSummary(farm, 0).mulchSecondsRemaining, 0);
  assert.equal(getBedSummary(farm, 0, 'meadow').mulchSecondsRemaining, 690);
  travel(farm, 'meadow');
  while (getConditions(farm).weatherId !== 'rain') advanceFarm(farm, 1);
  beds[0][5].moisture = 0.3; beds[1][5].moisture = 0.3;
  advanceFarm(farm, 10);
  close(beds[0][5].moisture, beds[1][5].moisture);
  assert.ok(beds[0][5].moisture > .3);
});

test('compost speeds growth by 25%, stops on dry soil and lasts for three actual harvests from that bed', () => {
  const farm = createFarm();
  applyBedCare(farm, 0, 'compost');
  plant(farm, 0, 5, 'pea'); plant(farm, 1, 5, 'pea');
  water(farm, 0, 5); water(farm, 1, 5);
  advanceFarm(farm, 10);
  const [treated, untreated] = farm.regions.meadow.beds;
  close(treated[5].growth, untreated[5].growth*1.25);
  assert.equal(harvest(farm, 0, 5).ok, false);
  assert.equal(harvest(farm, 1, 1).ok, true);
  assert.equal(getBedSummary(farm, 0).compostHarvests, 3);
  treated[5].moisture = 0;
  const dryGrowth = treated[5].growth;
  advanceFarm(farm, 13);
  assert.equal(treated[5].growth, dryGrowth);
  advanceFarm(farm, 3*DAY_SECONDS);
  for (let pick = 0; pick < 3; pick++) {
    assert.equal(harvest(farm, 0, pick).ok, true);
    assert.equal(getBedSummary(farm, 0).compostHarvests, 2 - pick);
  }
  assert.equal(harvest(farm, 0, 3).ok, true);
  assert.equal(getBedSummary(farm, 0).compostHarvests, 0);
  assert.equal(applyBedCare(farm, 0, 'compost').ok, true);
});

test('summary distinguishes ripe plants, empty soil and dry growing plants', () => {
  const farm = createFarm();
  const bed = farm.regions.meadow.beds[0];
  bed[0].moisture = 0;
  bed[1].moisture = 0.1;
  bed[5].moisture = 0;
  const summary = getBedSummary(farm, 0);
  assert.equal(summary.capacity, 6);
  assert.equal(summary.planted, 5);
  assert.equal(summary.ready, 1);
  assert.equal(summary.dry, 1);
  close(summary.moisture, bed.reduce((sum, cell) => sum + cell.moisture, 0)/6);
});

test('save migration preserves v1 farms, validates each care field and retains other beds', () => {
  const farm = createFarm();
  advanceFarm(farm, 7);
  applyBedCare(farm, 0, 'mulch');
  applyBedCare(farm, 0, 'compost');
  const copy = snapshot(farm);
  assert.deepEqual(copy, farm);
  copy.regions.meadow.care[0].compostHarvests--;
  assert.equal(getBedSummary(farm, 0).compostHarvests, 3);
  const old = JSON.parse(serializeFarm(farm));
  for (const region of Object.values(old.regions)) delete region.care;
  const migrated = restoreFarm(old);
  assert.equal(migrated.coins, farm.coins);
  assert.equal(migrated.elapsed, 7);
  assert.deepEqual(migrated.regions.meadow.beds, farm.regions.meadow.beds);
  assert.equal(getBedSummary(migrated, 0).mulchSecondsRemaining, 0);
  const partial = JSON.parse(serializeFarm(farm));
  partial.regions.coast.care = [{ mulchUntil: 5000, compostHarvests: 2 }, { mulchUntil: 156, compostHarvests: 99 }];
  const repaired = restoreFarm(partial);
  assert.deepEqual(repaired.regions.coast.care, [
    { mulchUntil: 0, compostHarvests: 2 }, { mulchUntil: 156, compostHarvests: 0 },
    { mulchUntil: 0, compostHarvests: 0 }, { mulchUntil: 0, compostHarvests: 0 },
  ]);
  assert.deepEqual(repaired.regions.meadow.care, farm.regions.meadow.care);
});

test('crossing mulch expiry uses protected and exposed intervals in both catch-up and live play', () => {
  const continuous = createFarm();
  applyBedCare(continuous, 0, 'mulch');
  advanceFarm(continuous, DAY_SECONDS*3 - 10);
  plant(continuous, 0, 5, 'lavender', 'early');
  water(continuous, 0, 5);
  applyBedCare(continuous, 0, 'compost');
  const stepped = snapshot(continuous);
  advanceFarm(continuous, 45);
  for (let i=0; i<45*60; i++) advanceFarm(stepped, 1/60);
  const cell = continuous.regions.meadow.beds[0][5];
  const other = stepped.regions.meadow.beds[0][5];
  close(cell.moisture, 1 - (10*.55+35)*.0048);
  close(cell.growth, other.growth);
  close(cell.moisture, other.moisture);
  assert.equal(getBedSummary(continuous, 0).mulchSecondsRemaining, 0);
  assert.equal(getBedSummary(stepped, 0).mulchSecondsRemaining, 0);
});

test('forecast matches actual weather and daily temperature extrema through two regional cycles', () => {
  const farm = createFarm();
  while (getConditions(farm).day === 1) advanceFarm(farm, 1);
  assert.equal(getForecast(farm).length, 3);
  assert.deepEqual(getForecast(farm, 'invalid'), []);
  assert.deepEqual(getForecast(farm, 'meadow', 0), []);
  for (const id of ['meadow','coast','highland']) {
    const future = snapshot(farm);
    const forecast = getForecast(farm, id, 16);
    assert.equal(forecast.length,16);
    for (const row of forecast) {
      const temps = [];
      for (let s = 0; s < DAY_SECONDS; s += 5) {
        const current = getConditions(future, id);
        assert.equal(current.day, row.day);
        assert.equal(current.weatherId, row.weatherId);
        assert.equal(current.weather, row.weather);
        temps.push(current.temperature);
        advanceFarm(future, 5);
      }
      assert.equal(row.lowTemperature, Math.min(...temps));
      assert.equal(row.highTemperature, Math.max(...temps));
    }
  }
});

test('expired mulch can be saved and loaded without changing its historical timestamp',()=>{
  const f=createFarm();applyBedCare(f,0,'mulch');advanceFarm(f,DAY_SECONDS*3+1);
  assert.equal(getBedSummary(f,0).mulchSecondsRemaining,0);
  assert.deepEqual(restoreFarm(f),f);
});

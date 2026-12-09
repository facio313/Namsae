import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CROPS, DAY_SECONDS, REGIONS, SEEDS_PER_PACKET, advanceFarm, buySeeds,
  createFarm, getConditions, harvest, plant, restoreFarm, serializeFarm, travel, water,
} from '../src/farm.js';

const lastCell = state => state.regions[state.regionId].beds[3][5];
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' differs from ' + b);

test('each new farm has independent beds, soil and inventory in all three regions', () => {
  const state = createFarm();
  const other = createFarm();
  for (const id of Object.keys(REGIONS)) {
    assert.equal(state.regions[id].beds.length, 4);
    assert.ok(state.regions[id].beds.every(bed => bed.length === 6));
  }
  assert.equal(state.regions.meadow.beds.flat().filter(cell => cell.growth === 1).length, 3);
  assert.equal(plant(state, 3, 5, 'carrot').ok, true);
  assert.equal(other.seeds.carrot, 5);
  assert.equal(lastCell(other).cropId, null);
  assert.equal(getConditions(state).hour, 8);
  assert.equal(getConditions(state).minute, 24);
});

test('plant, water, grow and harvest once, with seed recovery and lifetime totals', () => {
  const state = createFarm();
  const seeds = state.seeds.carrot;
  const coins = state.coins;
  assert.equal(plant(state, 3, 5, 'carrot').ok, true);
  assert.equal(state.seeds.carrot, seeds - 1);
  assert.equal(plant(state, 3, 5, 'carrot').ok, false);
  assert.equal(state.seeds.carrot, seeds - 1);
  assert.equal(water(state, 3, 5).ok, true);
  assert.equal(water(state, 3, 5).ok, false);
  assert.equal(harvest(state, 3, 5).ok, false);
  advanceFarm(state, 70);
  assert.equal(lastCell(state).growth, 1);
  assert.equal(harvest(state, 3, 5).ok, true);
  assert.equal(harvest(state, 3, 5).ok, false);
  assert.equal(lastCell(state).cropId, null);
  assert.equal(state.harvests.carrot, 1);
  assert.equal(state.coins, coins + CROPS.carrot.value);
  assert.equal(state.seeds.carrot, seeds);
});

test('dry soil pauses growth and watering resumes it without losing prior growth', () => {
  const state = createFarm();
  plant(state, 3, 5, 'lavender');
  const cell = lastCell(state);
  cell.moisture = 0.26;
  advanceFarm(state, 10);
  const partial = cell.growth;
  assert.ok(partial > 0);
  advanceFarm(state, 5);
  assert.equal(cell.growth, partial);
  water(state, 3, 5);
  advanceFarm(state, 15);
  assert.ok(cell.growth > partial);
});

test('all regions grow during travel and preferred climate changes growth rate', () => {
  const state = createFarm();
  // Under identical sky and soil, carrot grows faster in its home climate.
  plant(state, 3, 5, 'carrot');
  plant(state, 3, 4, 'lavender');
  water(state, 3, 4);
  water(state, 3, 5);
  assert.equal(travel(state, 'coast').ok, true);
  plant(state, 3, 5, 'carrot');
  water(state, 3, 5);
  advanceFarm(state, 10);
  const homeCarrot = state.regions.meadow.beds[3][5];
  const visitingLavender = state.regions.meadow.beds[3][4];
  assert.ok(homeCarrot.growth > lastCell(state).growth && lastCell(state).growth > 0);
  assert.ok(homeCarrot.growth * CROPS.carrot.growSeconds > visitingLavender.growth * CROPS.lavender.growSeconds);
  assert.equal(travel(state, 'highland').ok, true);
  assert.ok(state.regions.highland.beds[0][0].growth > 0.65);
});

test('early cultivars share seed stock, mature sooner and return their own reward', () => {
  const state = createFarm();
  plant(state, 2, 4, 'pea');
  plant(state, 2, 5, 'pea', 'early');
  water(state, 2, 4);
  water(state, 2, 5);
  assert.equal(state.seeds.pea, 2);
  advanceFarm(state, 45);
  assert.ok(state.regions.meadow.beds[2][4].growth < 1);
  assert.equal(state.regions.meadow.beds[2][5].growth, 1);
  const coins = state.coins;
  assert.equal(harvest(state, 2, 5).ok, true);
  assert.equal(state.coins, coins + CROPS.pea.varieties.early.value);
  assert.equal(state.regions.meadow.beds[2][5].varietyId, 'standard');
});

test('rain restores moisture and growth across a midnight weather boundary', () => {
  const state = createFarm();
  travel(state, 'coast');
  plant(state, 3, 5, 'tomato');
  lastCell(state).moisture = 0;
  advanceFarm(state, DAY_SECONDS - 84);
  assert.equal(lastCell(state).growth, 0);
  assert.deepEqual([getConditions(state).day, getConditions(state).hour, getConditions(state).weatherId], [2, 0, 'rain']);
  advanceFarm(state, 15);
  assert.equal(lastCell(state).growth, 0);
  advanceFarm(state, 15);
  assert.ok(lastCell(state).growth > 0 && lastCell(state).moisture > 0.24);
});

test('shop exchanges exact packet price for three seeds and prevents overspend', () => {
  const state = createFarm();
  const before = state.seeds.pumpkin;
  assert.equal(buySeeds(state, 'pumpkin').ok, true);
  assert.equal(state.seeds.pumpkin, before + SEEDS_PER_PACKET);
  assert.equal(state.coins, 12 - CROPS.pumpkin.price);
  const snapshot = serializeFarm(state);
  assert.equal(buySeeds(state, 'pumpkin').ok, false);
  assert.equal(serializeFarm(state), snapshot);
});

test('invalid actions leave state untouched', () => {
  const state = createFarm();
  state.seeds.pea = 0;
  const snapshot = serializeFarm(state);
  for (const reply of [
    travel(state, '__proto__'), buySeeds(state, 'toString'), plant(state, 0, 5, 'carrot', 'imaginary'),
    plant(state, 0, 5, 'pea'), water(state, -1, 0), harvest(state, 4, 12), plant(state, 0, 5, ['carrot']),
  ]) assert.equal(reply.ok, false);
  for (const seconds of [NaN, Infinity, -15, 0]) advanceFarm(state, seconds);
  assert.equal(serializeFarm(state), snapshot);
});

test('fractional time, inventory, varieties and every biome round-trip without sharing references', () => {
  const state = createFarm();
  harvest(state, 0, 0);
  travel(state, 'highland');
  plant(state, 3, 5, 'lavender', 'early');
  advanceFarm(state, 6.25);
  assert.deepEqual(restoreFarm(serializeFarm(state)), state);
  const restored = restoreFarm(state);
  water(restored, 3, 5);
  assert.notEqual(lastCell(state).moisture, lastCell(restored).moisture);
  const old = JSON.parse(serializeFarm(state));
  for (const garden of Object.values(old.regions)) for (const cell of garden.beds.flat()) delete cell.varietyId;
  assert.equal(lastCell(restoreFarm(old)).varietyId, 'standard');
  assert.equal(restoreFarm(old).elapsed, 6);
});

test('malformed, partial, unsupported and out-of-range saves recover an intact fresh farm', () => {
  for (const source of [null, '{', { version: 99 }]) assert.deepEqual(restoreFarm(source), createFarm());
  for (const damage of [
    state => { state.coins = -5; }, state => { state.regions.meadow.beds[0].pop(); },
    state => { lastCell(state).moisture = Infinity; }, state => { lastCell(state).cropId = ['tomato']; },
    state => { state.seeds.tomato = 2.4; }, state => { state.regionId = '__proto__'; },
    state => { state.regions.meadow.beds[0][0].varietyId = 'future'; },
  ]) {
    const state = createFarm();
    state.elapsed = 35;
    damage(state);
    assert.deepEqual(restoreFarm(state), createFarm());
  }
});

test('time slices and catch-up give the same result through changing weather and multiple cycles', () => {
  for (const duration of [37.5, 960, 10 * 3600 + 22.5]) {
    const stepped = createFarm();
    const bulk = createFarm();
    advanceFarm(bulk, duration);
    const step = duration < 100 ? 1 / 60 : 3;
    const count = Math.floor(duration / step);
    for (let index = 0; index < count; index++) advanceFarm(stepped, step);
    advanceFarm(stepped, duration - step * count);
    assert.equal(stepped.elapsed, bulk.elapsed);
    close(stepped.fraction, bulk.fraction);
    for (const id of Object.keys(REGIONS)) {
      stepped.regions[id].beds.flat().forEach((cell, index) => {
        const other = bulk.regions[id].beds.flat()[index];
        close(cell.growth, other.growth);
        close(cell.moisture, other.moisture);
      });
    }
  }
});

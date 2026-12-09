import test from 'node:test';
import assert from 'node:assert/strict';
import { createFarm, harvest, plant, travel, water } from '../src/farm.js';
import {
  acceptCommission, claimCommission, claimGoal, createJournal, getCommission,
  getJournalGoals, recordGardenAction, restoreJournal, serializeJournal,
} from '../src/journal.js';

const event = (journal, type, regionId = 'meadow', cropId = 'carrot', varietyId = 'standard') =>
  recordGardenAction(journal, { type, regionId, cropId, varietyId });
const firstGoal = journal => getJournalGoals(journal).at(0);

test('goals start empty and each requires a successful action followed by one claim', () => {
  const farm = createFarm();
  const journal = createJournal();
  const [sow, irrigate, reap, visit, suited, early] = getJournalGoals(journal);
  assert.deepEqual([sow.status, irrigate.status, reap.progress], ['active', 'locked', 0]);
  assert.equal(claimGoal(journal, farm, sow.id).ok, false);
  assert.equal(plant(farm, 0, 5, 'carrot', 'early').ok, true);
  event(journal, 'plant', 'meadow', 'carrot', 'early');
  assert.equal(firstGoal(journal).status, 'ready');
  assert.equal(claimGoal(journal, farm, suited.id).ok, false);
  const coins = farm.coins;
  assert.equal(claimGoal(journal, farm, sow.id).ok, true);
  assert.equal(claimGoal(journal, farm, sow.id).ok, false);
  assert.equal(farm.coins, coins + sow.reward);
  assert.equal(water(farm, 0, 5).ok, true);
  event(journal, 'water');
  assert.equal(claimGoal(journal, farm, irrigate.id).ok, true);
  const { cropId, varietyId } = farm.regions.meadow.beds[0][0];
  assert.equal(harvest(farm, 0, 0).ok, true);
  event(journal, 'harvest', 'meadow', cropId, varietyId);
  assert.equal(claimGoal(journal, farm, reap.id).ok, true);
  assert.equal(event(journal, 'travel', 'meadow'), false);
  assert.equal(claimGoal(journal, farm, visit.id).ok, false);
  assert.equal(travel(farm, 'coast').ok, true);
  event(journal, 'travel', 'coast');
  assert.equal(claimGoal(journal, farm, visit.id).ok, true);
  assert.equal(claimGoal(journal, farm, suited.id).ok, true);
  assert.equal(claimGoal(journal, farm, early.id).ok, true);
  assert.ok(getJournalGoals(journal).every(goal => goal.status === 'claimed'));
});

test('regional harvest records preserve cultivar and region independently', () => {
  const journal = createJournal();
  event(journal, 'harvest');
  event(journal, 'harvest');
  event(journal, 'harvest', 'coast', 'carrot', 'early');
  event(journal, 'harvest', 'coast', 'strawberry', 'early');
  assert.deepEqual(journal.harvests.meadow.carrot, { standard: 2, early: 0 });
  assert.deepEqual(journal.harvests.coast.carrot, { standard: 0, early: 1 });
  assert.deepEqual(journal.harvests.coast.strawberry, { standard: 0, early: 1 });
  assert.deepEqual(journal.harvests.highland.strawberry, { standard: 0, early: 0 });
});

test('commission counts only matching regional harvests after accepting and pays once', () => {
  const journal = createJournal();
  const farm = createFarm();
  const coins = farm.coins;
  const order = getCommission(journal, 'meadow');
  event(journal, 'harvest', 'meadow', order.cropId);
  assert.equal(order.varietyId, null);
  assert.equal(acceptCommission(journal, 'meadow', order.id).ok, true);
  assert.equal(getCommission(journal, 'meadow').progress, 0);
  event(journal, 'harvest', 'coast', order.cropId);
  event(journal, 'harvest', 'meadow', 'tomato');
  event(journal, 'water');
  assert.equal(getCommission(journal, 'meadow').progress, 0);
  event(journal, 'harvest', 'meadow', order.cropId, 'early');
  assert.equal(acceptCommission(journal, 'meadow', order.id).ok, false);
  assert.equal(getCommission(journal, 'meadow').progress, 1);
  assert.equal(claimCommission(journal, farm, 'meadow', order.id).ok, false);
  event(journal, 'harvest', 'meadow', order.cropId);
  assert.equal(getCommission(journal, 'meadow').status, 'ready');
  assert.equal(claimCommission(journal, farm, 'meadow', order.id).ok, true);
  assert.equal(claimCommission(journal, farm, 'meadow', order.id).ok, false);
  assert.equal(acceptCommission(journal, 'meadow', order.id).ok, false);
  assert.equal(farm.coins, coins + order.reward);
  const next = getCommission(journal, 'meadow');
  assert.notEqual(next.id, order.id);
  assert.notEqual(next.cropId, order.cropId);
  assert.equal(next.status, 'offered');
  assert.equal(getCommission(journal, 'coast').status, 'offered');
});

test('successive local commissions alternate crops and ask for specific cultivars', () => {
  const journal = createJournal();
  const farm = createFarm();
  for (let i = 0; i < 7; i++) {
    const order = getCommission(journal, 'coast');
    assert.equal(acceptCommission(journal, 'coast', order.id).ok, true);
    assert.equal(order.varietyId, [null, null, 'early', 'early', 'standard', 'standard', null][i]);
    if (order.varietyId) {
      event(journal, 'harvest', 'coast', order.cropId, order.varietyId === 'early' ? 'standard' : 'early');
      assert.equal(getCommission(journal, 'coast').progress, 0);
    }
    for (let n = 0; n < order.target; n++) event(journal, 'harvest', 'coast', order.cropId, order.varietyId ?? 'standard');
    assert.equal(claimCommission(journal, farm, 'coast', order.id).ok, true);
  }
  assert.equal(getCommission(journal, 'coast').target, 3);
});

test('round-trip retains claim history, collection and a partially completed order', () => {
  const farm = createFarm();
  const journal = createJournal();
  event(journal, 'plant');
  const first = firstGoal(journal);
  claimGoal(journal, farm, first.id);
  const order = getCommission(journal, 'highland');
  acceptCommission(journal, 'highland', order.id);
  event(journal, 'harvest', 'highland', order.cropId);
  const restored = restoreJournal(serializeJournal(journal));
  assert.deepEqual(restored, journal);
  assert.equal(getCommission(restored, 'highland').progress, 1);
  assert.equal(claimGoal(restored, farm, first.id).ok, false);
  event(restored, 'harvest', 'highland', order.cropId, 'early');
  assert.equal(getCommission(journal, 'highland').progress, 1);
  assert.equal(getCommission(restored, 'highland').status, 'ready');
});

test('unknown events, invalid indices and broken save data cannot grant progress or coins', () => {
  const journal = createJournal();
  const farm = createFarm();
  const snapshot = serializeJournal(journal);
  assert.equal(recordGardenAction(journal, { type: 'plant', regionId: 'meadow', cropId: '__proto__' }), false);
  assert.equal(event(journal, 'harvest', 'coast', 'peas', 'missing'), false);
  assert.equal(event(journal, 'harvest', 'highland', 'pea', 'missing'), false);
  assert.equal(event(journal, 'travel', ['coast']), false);
  assert.equal(event(journal, 'dance'), false);
  assert.equal(getCommission(journal, '__proto__'), null);
  assert.equal(claimCommission(journal, farm, 'meadow', 'meadow-1').ok, false);
  assert.equal(farm.coins, 12);
  assert.equal(serializeJournal(journal), snapshot);
  for (const saved of ['{', { version: 2 }, null]) assert.deepEqual(restoreJournal(saved), createJournal());
  for (const damage of [
    j => { j.orders.meadow.baseline = 12; },
    j => { j.harvests.coast.pea.early = -1; },
    j => { j.claimedGoals = 1; },
    j => { j.actions.earlyPlant = 3; },
  ]) {
    const broken = createJournal();
    damage(broken);
    assert.deepEqual(restoreJournal(broken), createJournal());
  }
});

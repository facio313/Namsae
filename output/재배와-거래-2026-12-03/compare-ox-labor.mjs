// Run with Node. All games are in memory and JSON is written to stdout.
import assert from 'node:assert/strict';
import {CROPS, DAY_SECONDS, SEEDS_PER_PACKET, SOIL_RULES, createFarm, advanceFarm, travel} from '../../src/farm.js';
import {restoreBasket} from '../../src/harvest-basket.js';
import {OX_LAND_PRICE, OX_HIRE_PER_ROW, OX_ROW_PLANTS, OX_HAND_STROKES,
  OX_PASS_SECONDS, OX_TURN_SECONDS, advanceOxField, oxFieldView, restoreOxField,
  serializeOxField, workOxField} from '../../src/ox-field.js';
import {OX_PLOT, oxRowAt} from '../../src/ox-plough-layout.js';
import {applyBedCare, BED_TREATMENTS} from '../../src/stewardship.js';
import {collectPaddyStraw, harvestRice, restorePaddy} from '../../src/rice-paddy.js';
import {restoreFieldwork} from '../../src/fieldwork.js';

function fixture() {
  const farm = createFarm();
  // An established grower has saved enough to buy all land, seed and first hire.
  farm.coins = 50;
  assert.ok(travel(farm, 'highland').ok);
  return {farm, basket:restoreBasket(), field:restoreOxField(null, farm)};
}

function action(game, name, row, variety) {
  const {field, farm, basket} = game;
  const result = workOxField(field, farm, basket, name, row, field.revision, variety);
  assert.ok(result.ok, result.message);
  return result;
}

function tick(game, seconds) {
  advanceFarm(game.farm, seconds);
  advanceOxField(game.field, game.farm);
}

function open(game) {
  action(game, 'buy');
  let packets = 0;
  while (game.farm.seeds.carrot < game.field.rows.length * OX_ROW_PLANTS) {
    action(game, 'seed-pack');
    packets++;
  }
  return packets;
}

function trial(method, interval, variety) {
  const game = fixture();
  const {farm, field} = game;
  const start = farm.coins;
  const packets = open(game);
  const counts = {hand:0, hire:0, sow:0, water:0, harvest:0};
  const totals = {hireFees:0, sold:0};
  const cycleEnds = [];
  let visits = 0, workingVisits = 0, rowsHarvested = 0, cycleStart = true;
  function doWork(name, row) {
    const before = farm.coins;
    action(game, name, row, variety);
    counts[name]++;
    if (name === 'hire') totals.hireFees += before - farm.coins;
    if (name === 'harvest') totals.sold += farm.coins - before;
  }
  while (cycleEnds.length < 3) {
    assert.ok(farm.elapsed < 60 * DAY_SECONDS, 'three harvests must finish');
    const before = field.revision;
    visits++;
    for (const [row, r] of oxFieldView(field).rows.entries()) {
      if (!r.readyToHarvest) continue;
      doWork('harvest', row);
      rowsHarvested++;
    }
    if (rowsHarvested === field.rows.length) {
      rowsHarvested = 0;
      cycleStart = true;
      cycleEnds.push(farm.elapsed);
    }
    if (cycleEnds.length < 3) {
      if (cycleStart) {
        const rowsByHand = method === 'hand' ? [0,1,2] : method === 'mixed' ? [1] : [];
        for (const row of rowsByHand) {
          for (let stroke = 0; stroke < OX_HAND_STROKES; stroke++) doWork('hand', row);
          // Finish hand-work before hire, which closes the physical field panel.
          doWork('sow', row);
          doWork('water', row);
        }
        if (method !== 'hand') doWork('hire');
        cycleStart = false;
      }
      for (const [row, r] of oxFieldView(field).rows.entries()) {
        if (!r.ready) continue;
        doWork('sow', row);
        doWork('water', row);
      }
    }
    if (field.revision !== before) workingVisits++;
    if (cycleEnds.length < 3) tick(game, interval);
  }
  const cost = OX_LAND_PRICE + packets * CROPS.carrot.price;
  assert.equal(field.harvests[variety], 27);
  assert.equal(farm.harvests.carrot, 27);
  assert.equal(farm.seeds.carrot, createFarm().seeds.carrot + packets * SEEDS_PER_PACKET);
  assert.equal(totals.sold, 27 * CROPS.carrot.varieties[variety].value);
  assert.equal(farm.coins - start, totals.sold - cost - totals.hireFees);
  return {variety, method, visitIntervalSeconds:interval, cycleEndsSeconds:cycleEnds, visits,
    workingVisits, counts, workingActions:Object.values(counts).reduce((a,b)=>a+b,0),
    seedPackets:packets, finalSeeds:farm.seeds.carrot, roots:field.harvests[variety],
    grossSales:totals.sold, hireFees:totals.hireFees, operatingNet:totals.sold-totals.hireFees,
    netAfterLandAndSeed:farm.coins-start, finalWallet:farm.coins};
}

function priorCropProof() {
  const game = fixture();
  open(game);
  for (let stroke = 0; stroke < OX_HAND_STROKES; stroke++) action(game, 'hand', 1);
  action(game, 'sow', 1, 'standard');
  action(game, 'water', 1);
  tick(game, 12);
  const control = structuredClone(game);
  const beforeWallet = game.farm.coins;
  action(game, 'hire');
  assert.equal(beforeWallet-game.farm.coins, 2);
  assert.deepEqual(oxFieldView(game.field).job.targets, [0,2]);
  const stages = [];
  function mark(elapsedSinceHire) {
    assert.deepEqual(game.field.rows[1], control.field.rows[1]);
    stages.push({elapsedSinceHire, growth:game.field.rows[1].crop.growth,
      moisture:game.field.rows[1].crop.moisture, stages:oxFieldView(game.field).rows.map(r=>r.stage)});
  }
  mark(0);
  tick(game, OX_PASS_SECONDS); tick(control, OX_PASS_SECONDS);
  mark(OX_PASS_SECONDS);
  action(game, 'sow', 0, 'early');
  const restored = restoreOxField(structuredClone(serializeOxField(game.field)), game.farm);
  assert.deepEqual(restored, game.field);
  game.field = restored;
  const next = OX_TURN_SECONDS + OX_PASS_SECONDS;
  tick(game, next); tick(control, next);
  mark(OX_PASS_SECONDS + next);
  assert.equal(game.field.rows[0].crop.varietyId, 'early');
  assert.equal(game.field.rows[2].prepared, true);
  assert.equal(game.field.job, null);
  return {plantedRow:2, hiredRows:[1,3], fee:2, matchedUnhiredControl:true,
    sowedFirstFurrowWhileJobContinued:true, saveRestoredDuringJob:true, stages};
}

function partialAndSingleProof() {
  const game = fixture();
  open(game);
  for (let i = 0; i < OX_HAND_STROKES; i++) action(game, 'hand', 1);
  action(game, 'sow', 1, 'standard');
  for (const row of [0,2]) {
    for (let i = 1; i < OX_HAND_STROKES; i++) action(game, 'hand', row);
  }
  const byHand = structuredClone(game);
  const before = game.farm.coins;
  action(game, 'hire');
  action(byHand, 'hand', 0);
  const unavailable = workOxField(byHand.field, byHand.farm, byHand.basket, 'hire', null, byHand.field.revision);
  assert.equal(unavailable.ok, false);
  action(byHand, 'hand', 2);
  const finish = 2 * OX_PASS_SECONDS + OX_TURN_SECONDS;
  tick(game, finish);
  assert.ok([0,2].every(i=>game.field.rows[i].prepared && byHand.field.rows[i].prepared));
  return {priorStrokesPerUnplantedRow:OX_HAND_STROKES-1, remainingRows:2, handActions:2,
    handFees:0, handSeconds:0, hireActions:1, hireFees:before-game.farm.coins,
    hireSeconds:finish, canHireOneBareRow:unavailable.ok};
}

function strawAlternative() {
  const farm = createFarm(), stock = restoreFieldwork();
  // A mature crop supplied in a saved plot isolates the harvest and its by-product.
  const paddy = restorePaddy({version:1,plots:[{varietyId:'yeoul',growth:1}]}, farm);
  const harvested = harvestRice(paddy, farm, 0, paddy.plots[0].revision);
  assert.equal(harvested.strawBundles, 1);
  const gathered = collectPaddyStraw(paddy, farm, stock, 0, paddy.plots[0].revision);
  assert.equal(gathered.mulch, 1);
  assert.ok(travel(farm, 'highland').ok);
  const cashBuyer = structuredClone(farm), before = farm.coins;
  assert.ok(applyBedCare(farm, 0, 'mulch', stock.supplies).ok);
  assert.equal(farm.coins, before);
  assert.equal(stock.supplies.mulch, 0);
  assert.ok(applyBedCare(cashBuyer, 0, 'mulch', {}).ok);
  assert.equal(farm.coins-cashBuyer.coins, BED_TREATMENTS.mulch.cost);
  assert.equal(farm.regions.highland.care[0].mulchUntil, farm.elapsed+SOIL_RULES.mulchDuration);
  return {bundlesPerPaddyHarvest:harvested.strawBundles, mulchUnits:gathered.mulch,
    avoidedCashWhenBuyingMulch:farm.coins-cashBuyer.coins,
    durationDays:SOIL_RULES.mulchDuration/DAY_SECONDS, dryRateMultiplier:SOIL_RULES.mulchedEvaporation,
    opportunity:'볏짚은 논둑에 남고, 거두면 공용 짚 덮개 1개가 된다. 보유한 덮개가 부족하여 실제로 사야 하는 경우 4동전을 대체한다. 덮개 보유량이 충분하면 그 절감액이 실현되지 않는다.'};
}

function physicalPlot() {
  // Verify the half-width used by the rendered soil strips against the interaction boundary.
  const halfWidth = 0.48;
  for (const [v, expected] of [[halfWidth-0.001,1], [halfWidth+0.001,null]]) {
    const {x,z} = OX_PLOT.at(0,v);
    assert.equal(oxRowAt(x,z),expected);
  }
  return {rows:3, rootsAtOnce:3*OX_ROW_PLANTS, lengthMeters:OX_PLOT.length,
    widthPerRowMeters:halfWidth*2, spacingBetweenRowCentersMeters:OX_PLOT.spacing,
    soilStripsTopDownSquareMeters:3*OX_PLOT.length*halfWidth*2};
}

const trials = [];
for (const variety of ['standard','early']) {
  for (const interval of [1,10,60,DAY_SECONDS,2*DAY_SECONDS]) {
    for (const method of ['hand','mixed','hire']) trials.push(trial(method, interval, variety));
  }
}
const result = {
  design:'실행 중인 정원 시계 초수 기준. 저장한 실제 벽시계 방치 시간은 포함하지 않는다. 같은 작기 안에서는 준비된 줄부터 심고 한 번 물을 주며, 세 줄 수확이 끝나는 방문에 다음 작기를 시작한다. 매 방문에 가능한 동작을 모두 수행한다. 혼합은 가운데 한 줄 손갈이, 양 끝 두 줄 의뢰다.',
  definition:'workingActions는 밭갈이·의뢰·파종·물주기·수확 버튼의 성공한 조작 수다. 공통인 매입 1회·씨앗 2회, 패널 열고 닫기·이동 조작은 제외했다. visits는 첫 방문 및 아무 작업도 없는 확인을 포함하고 workingVisits는 실제 작업이 있었던 횟수다. 1초 간격은 모형의 최단 대기 관측값이다.',
  fixture:{startDay:1, startWallet:50, newGameWallet:createFarm().coins, originalSeeds:createFarm().seeds.carrot,
    land:OX_LAND_PRICE, seedsPerPacket:SEEDS_PER_PACKET, seedPacketPrice:CROPS.carrot.price,
    rootsPerRow:OX_ROW_PLANTS, hirePerRow:OX_HIRE_PER_ROW, gardenDay:DAY_SECONDS,
    standard:CROPS.carrot.varieties.standard, early:CROPS.carrot.varieties.early,
    sale:'즉시 판매. 다른 지역의 판매·수확은 세지 않는다.'},
  physicalPlot:physicalPlot(), priorCrop:priorCropProof(), partialRows:partialAndSingleProof(), trials,
  strawAlternative:strawAlternative()
};
console.log(JSON.stringify(result, null, 2));

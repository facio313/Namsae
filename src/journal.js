import { CROPS, REGIONS } from './farm.js';

const GOALS = [
  { id: 'first-seed', title: '첫 씨앗', description: '빈 텃밭 칸에 씨앗 한 알을 심으세요.', counter: 'plant', reward: 2 },
  { id: 'first-water', title: '물뿌리개 익히기', description: '물뿌리개로 텃밭 한 칸에 물을 주세요.', counter: 'water', reward: 2 },
  { id: 'first-harvest', title: '첫 수확', description: '다 익은 작물을 하나 수확하세요.', counter: 'harvest', reward: 3 },
  { id: 'first-trip', title: '정원 여행', description: '지도를 열고 다른 지역의 정원으로 이동하세요.', counter: 'travel', reward: 3 },
  { id: 'home-climate', title: '기후에 맞는 작물', description: '씨앗 도감에서 잘 자라는 지역을 확인하고 그곳에 해당 작물을 심으세요.', counter: 'homePlant', reward: 4 },
  { id: 'early-cultivar', title: '빠르게 익는 품종', description: '씨앗을 고를 때 조생 품종을 선택해 한 알 심으세요.', counter: 'earlyPlant', reward: 4 },
];

const byRegion = make => Object.fromEntries(Object.keys(REGIONS).map(id => [id, make(id)]));
const byCrop = make => Object.fromEntries(Object.keys(CROPS).map(id => [id, make(id)]));
const validCount = n => Number.isSafeInteger(n) && n >= 0;
const known = (object, id) => typeof id === 'string' && Object.hasOwn(object, id);
const result = (ok, message) => ({ ok, message });

export function createJournal() {
  return {
    version: 1,
    claimedGoals: 0,
    currentRegionId: 'meadow',
    actions: { plant: 0, water: 0, travel: 0, homePlant: 0, earlyPlant: 0 },
    harvests: byRegion(() => byCrop(() => ({ standard: 0, early: 0 }))),
    orders: byRegion(() => ({ number: 1, baseline: null })),
  };
}

/** Invoke once, after a successful farm action. Capture the harvested cell before it is cleared. */
export function recordGardenAction(journal, event) {
  if (!event || !known(REGIONS, event.regionId)) return false;
  const { type, regionId, cropId, varietyId = 'standard' } = event;
  const { actions } = journal;
  switch (type) {
    case 'travel':
      if (journal.currentRegionId === regionId) return false;
      actions.travel++;
      break;
    case 'water':
      actions.water++;
      break;
    case 'plant':
    case 'harvest':
      if (!known(CROPS, cropId) || !known(CROPS[cropId].varieties, varietyId)) return false;
      if (type === 'harvest') {
        const counts=journal.harvests[regionId][cropId];
        counts[varietyId]=(counts[varietyId]??0)+1;
      } else {
        actions.plant++;
        if (CROPS[cropId].regionId === regionId) actions.homePlant++;
        if (varietyId === 'early') actions.earlyPlant++;
      }
      break;
    default:
      return false;
  }
  journal.currentRegionId = regionId;
  return true;
}

function hasHarvest(journal) {
  return Object.values(journal.harvests).some(region =>
    Object.values(region).some(crop => Object.values(crop).some(n=>n>0)),
  );
}

export function getJournalGoals(journal) {
  return GOALS.map(({ id, title, description, counter, reward }, index) => {
    const progress = counter === 'harvest' ? Number(hasHarvest(journal)) : Math.min(1, journal.actions[counter]);
    let status = progress === 1 ? 'ready' : 'active';
    if (index < journal.claimedGoals) status = 'claimed';
    if (index > journal.claimedGoals) status = 'locked';
    return { id, title, description, reward, progress, target: 1, status };
  });
}

function canCredit(farm, amount) {
  return validCount(farm?.coins) && Number.isSafeInteger(farm.coins + amount);
}

export function claimGoal(journal, farm, id) {
  const goal = getJournalGoals(journal)[journal.claimedGoals];
  if (!goal || goal.id !== id || goal.status !== 'ready') return result(false, '지금 받을 수 있는 일지 보상이 없어요.');
  if (!canCredit(farm, goal.reward)) return result(false, '동전을 받을 수 없어요.');
  farm.coins += goal.reward;
  journal.claimedGoals++;
  return result(true, goal.title + ' 기록 · 동전 +' + goal.reward);
}

// Alternate the two native crops, then repeat each with early and standard cultivars.
const LOCAL_CROPS = byRegion(regionId => Object.keys(CROPS).filter(id => CROPS[id].regionId === regionId && !CROPS[id].discovery));
const ORDER_VARIETIES = [null, 'early', 'standard'];

function matchingHarvests(journal, regionId, cropId, varietyId) {
  const counts = journal.harvests[regionId][cropId];
  return varietyId ? counts[varietyId]??0 : Object.values(counts).reduce((sum,n)=>sum+n,0);
}

export function getCommission(journal, regionId) {
  if (!known(REGIONS, regionId)) return null;
  const { number, baseline } = journal.orders[regionId];
  const crops = LOCAL_CROPS[regionId];
  const index = number - 1;
  const cropId = crops[index % crops.length];
  const crop = CROPS[cropId];
  const varietyId = ORDER_VARIETIES[Math.floor(index / crops.length) % ORDER_VARIETIES.length];
  const name = varietyId ? crop.varieties[varietyId].name : crop.name;
  const target = 2 + Math.floor(index / (crops.length * ORDER_VARIETIES.length)) % 2;
  const reward = Math.ceil(crop.value * target / 2) + (varietyId ? 1 : 0);
  const count = matchingHarvests(journal, regionId, cropId, varietyId);
  const progress = baseline === null ? 0 : Math.min(target, count - baseline);
  const status = baseline === null ? 'offered' : progress === target ? 'ready' : 'active';
  return {
    id: regionId + '-' + number, title: name + ' 수확 의뢰',
    description: '의뢰를 수락한 뒤 ' + REGIONS[regionId].name + '에서 ' + name + ' ' + target + '주를 수확하세요.',
    regionId, cropId, varietyId, target, progress, reward, status,
  };
}

export function acceptCommission(journal, regionId, id) {
  const order = getCommission(journal, regionId);
  if (!order || order.id !== id || order.status !== 'offered') return result(false, '지금 수락할 수 있는 의뢰가 아니에요.');
  journal.orders[regionId].baseline = matchingHarvests(journal, regionId, order.cropId, order.varietyId);
  return result(true, order.title + '를 수락했어요.');
}

export function claimCommission(journal, farm, regionId, id) {
  const order = getCommission(journal, regionId);
  if (!order || order.id !== id || order.status !== 'ready') return result(false, '지금 받을 수 있는 의뢰 보상이 없어요.');
  if (!canCredit(farm, order.reward)) return result(false, '동전을 받을 수 없어요.');
  farm.coins += order.reward;
  journal.orders[regionId] = { number: journal.orders[regionId].number + 1, baseline: null };
  return result(true, '씨앗 교환회 의뢰 완료 · 동전 +' + order.reward);
}

export function serializeJournal(journal) {
  return JSON.stringify(journal);
}

export function restoreJournal(saved) {
  let data = saved;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return createJournal();
    }
  }
  if (!data || data.version !== 1 || !validCount(data.claimedGoals) || data.claimedGoals > GOALS.length ||
      !known(REGIONS, data.currentRegionId)) return createJournal();
  const journal = createJournal();
  journal.claimedGoals = data.claimedGoals;
  journal.currentRegionId = data.currentRegionId;
  for (const field of Object.keys(journal.actions)) {
    if (!validCount(data.actions?.[field])) return createJournal();
    journal.actions[field] = data.actions[field];
  }
  if (journal.actions.homePlant > journal.actions.plant || journal.actions.earlyPlant > journal.actions.plant) return createJournal();
  for (const regionId of Object.keys(REGIONS)) {
    for (const cropId of Object.keys(CROPS)) {
      const source = data.harvests?.[regionId]?.[cropId];
      if (source===undefined && CROPS[cropId].discovery)continue;
      if (!validCount(source?.standard) || !validCount(source?.early) || !validCount(source.standard + source.early)) return createJournal();
      journal.harvests[regionId][cropId] = { standard: source.standard, early: source.early };
      if(Object.hasOwn(source,'heirloom')){
        if(!CROPS[cropId].varieties.heirloom || !validCount(source.heirloom) ||
          !validCount(source.standard+source.early+source.heirloom))return createJournal();
        journal.harvests[regionId][cropId].heirloom=source.heirloom;
      }
    }
    const savedOrder = data.orders?.[regionId];
    if (!savedOrder || !validCount(savedOrder.number) || savedOrder.number < 1 ||
        (savedOrder.baseline !== null && !validCount(savedOrder.baseline))) return createJournal();
    journal.orders[regionId] = { number: savedOrder.number, baseline: savedOrder.baseline };
    const order = getCommission(journal, regionId);
    if (order.progress < 0) return createJournal();
  }
  if (getJournalGoals(journal).some(goal => goal.status === 'claimed' && !goal.progress)) return createJournal();
  return journal;
}

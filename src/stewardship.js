import {noteNativeBedCanopy} from './plant-care-state.js';
import { SOIL_RULES } from './farm.js';

export const BED_TREATMENTS = {
  mulch: {
    id: 'mulch', name: '짚 덮개', cost: 4,
    description: '게임 시간 3일 동안 이 밭의 흙이 45% 천천히 마릅니다.',
  },
  compost: {
    id: 'compost', name: '퇴비', cost: 5,
    description: '이 밭에서 다음 세 번을 수확할 때까지 작물이 25% 빨리 자랍니다.',
  },
};

function getBed(state, bedIndex, regionId) {
  if (!Number.isInteger(bedIndex) || typeof regionId !== 'string' || !Object.hasOwn(state.regions, regionId)) return null;
  const garden = state.regions[regionId];
  const cells = garden.beds[bedIndex];
  if (!cells) return null;
  return { cells, garden, care: garden.care?.[bedIndex] };
}

/** dry counts immature plants whose growth has stopped for lack of moisture. */
export function getBedSummary(state, bedIndex, regionId = state.regionId) {
  const bed = getBed(state, bedIndex, regionId);
  if (!bed) return null;
  let planted = 0, ready = 0, dry = 0, moisture = 0;
  for (const cell of bed.cells) {
    moisture += cell.moisture;
    if (!cell.cropId) continue;
    planted++;
    if (cell.growth === 1) ready++;
    else if (cell.moisture <= SOIL_RULES.minGrowingMoisture) dry++;
  }
  return {
    regionId, bedIndex, capacity: bed.cells.length, planted, ready, dry,
    moisture: moisture / bed.cells.length,
    mulchSecondsRemaining: Math.max(0, (bed.care?.mulchUntil ?? 0) - state.elapsed),
    compostHarvests: bed.care?.compostHarvests ?? 0,
  };
}

const result = (ok, message) => ({ ok, message });

export function applyBedCare(state, bedIndex, treatmentId, supplies) {
  const bed = getBed(state, bedIndex, state.regionId);
  if (!bed || typeof treatmentId !== 'string' || !Object.hasOwn(BED_TREATMENTS, treatmentId)) {
    return result(false, '관리할 텃밭과 재료를 골라 주세요.');
  }
  const item = BED_TREATMENTS[treatmentId];
  const mulch = treatmentId === 'mulch';
  const active = mulch ? bed.care?.mulchUntil > state.elapsed : bed.care?.compostHarvests > 0;
  if (active) return result(false, item.name + ' 효과가 아직 남아 있어요.');
  const useStock = Number.isSafeInteger(supplies?.[treatmentId]) && supplies[treatmentId] > 0;
  if (!useStock && state.coins < item.cost) return result(false, '동전이 부족해요. 익은 작물을 수확해 보세요.');

  // Old in-memory farms can reach here directly, without going through restoreFarm.
  bed.garden.care ??= [];
  const care = bed.garden.care[bedIndex] ??= { mulchUntil: 0, compostHarvests: 0 };
  noteNativeBedCanopy(state,bedIndex);
  if (mulch) care.mulchUntil = state.elapsed + SOIL_RULES.mulchDuration;
  else care.compostHarvests = SOIL_RULES.compostHarvests;
  if (useStock) supplies[treatmentId]--;
  else state.coins -= item.cost;
  return result(true, (bedIndex + 1) + '번 밭에 ' + (mulch ? '짚을 덮었어요.' : '퇴비를 주었어요.') + (useStock ? ' 보관 재료 1개 사용' : ' 동전 −' + item.cost));
}

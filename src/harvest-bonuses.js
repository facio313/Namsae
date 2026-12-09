import {climbsTrellis} from './trellis.js';

export const BORDER_POLLINATED_CROPS=Object.freeze(['strawberry','pumpkin']);

export function fieldHarvestBonuses(cropId,trained,pollinated){
  if(trained&&climbsTrellis(cropId))return {trellis:1};
  if(pollinated&&BORDER_POLLINATED_CROPS.includes(cropId))return {pollination:1};
  return {};
}

export function validHarvestBonuses(bonuses,key,cropId,quantity){
  if(!bonuses||typeof bonuses!=='object'||Array.isArray(bonuses))return false;
  const entries=Object.entries(bonuses);
  if(!entries.length)return true;
  if(entries.length!==1||entries[0][1]!==1||quantity<=1)return false;
  const name=entries[0][0];
  if(key.startsWith('bed/')&&quantity===2)return name==='trellis'?climbsTrellis(cropId):
    name==='pollination'&&BORDER_POLLINATED_CROPS.includes(cropId);
  return key.startsWith('tree/')&&name==='pruning';
}

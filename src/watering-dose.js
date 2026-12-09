import {careIdeal} from './plant-care-catalog.js';

// Effective water storage for one game root zone. The moisture index spans
// this volume from dry to full. It is independent of measured soil VWC.
export const ROOT_WATER_ML = Object.freeze({bed:6000,pot:2000,tray:900,tree:12000,border:4200,runner:300,case:2000});

export function planForRootWater(cell,capacityMl,pending,pendingSeconds,project,idealRange,targetMoisture){
  const [lower,upper]=idealRange??careIdeal('moisture',cell.cropId??cell.species,cell.varietyId,cell.growth);
  const current=cell.moisture,low=lower/100,high=upper/100;
  const target=targetMoisture===undefined?(low+high)/2:Math.max(low,Math.min(high,targetMoisture));
  const halfMl=.5/capacityMl;
  const below=current<low-halfMl;
  const arrivalMoisture=pendingSeconds>0&&below?project():null;
  const expected=arrivalMoisture??current;
  let status='enough';
  if(current>high+halfMl)status='wet';
  else if(below)status=expected>=low-halfMl?'infiltrating':'dry';
  const recommendedMl=status==='dry'?Math.round(Math.min(high-current,target-expected)*capacityMl):0;
  if(status==='dry'&&!recommendedMl)status='enough';
  return {current,low,high,target,pending,pendingSeconds,recommendedMl,capacityMl,status,arrivalMoisture};
}

// The HUD and the next drip may inspect a pending pour many times within
// one game second. Cache only its read-only arrival projection.
const arrivals=new WeakMap();
export function projectedArrival(cell,inputs,project){
  const hit=arrivals.get(cell);
  if(hit&&inputs.length===hit.inputs.length&&inputs.every((v,i)=>v===hit.inputs[i]))return hit.value;
  const value=project();arrivals.set(cell,{inputs,value});return value;
}

export function wateringAdvice(plan){
  if(plan.status==='dry')return '권장 '+plan.recommendedMl.toLocaleString('ko-KR')+' mL';
  if(plan.status==='infiltrating')return '스며드는 중 · '+Math.ceil(plan.pendingSeconds)+'게임초 뒤 확인';
  if(plan.status==='wet')return '흙이 젖음 · 마른 뒤 확인';
  return '수분 충분 · 이번 물 건너뛰기';
}

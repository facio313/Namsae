import {careIdeal} from './plant-care-catalog.js';
import {rootFlowAt} from './plant-care-flow.js';
import {noteNativeWater} from './plant-care-state.js';
import {planForRootWater,wateringAdvice} from './watering-dose.js';

// Every tray or wing has a single water level, even when some pockets are empty.
export function sharedWateringPlan(farm,prefix,reservoir,plants,capacityMl,projectMoisture){
  const ranges=plants.filter(Boolean).map(p=>careIdeal('moisture',p.cropId,p.varietyId,p.growth));
  const range=ranges.length?[Math.max(...ranges.map(r=>r[0])),Math.min(...ranges.map(r=>r[1]))]:careIdeal('moisture');
  let pending=0,duration=0;
  for(let i=0;i<plants.length;i++){
    const flow=rootFlowAt(farm.plantCare?.soils?.[prefix+i],farm.elapsed);
    pending+=flow.pending/plants.length;
    duration=Math.max(duration,flow.duration);
  }
  return planForRootWater(reservoir,capacityMl,pending,duration,()=>projectMoisture(Math.ceil(duration)),range);
}

export function sharedWaterRange(plan){
  const low=Math.round(plan.low*100),high=Math.round(plan.high*100);
  return '공동 뿌리 적정 '+(low===high?low:low+'~'+high)+'%';
}

export function waterSharedRoot(farm,prefix,reservoir,slots,plan,recommended,options={bottom:true}){
  const before=reservoir.moisture;
  if(recommended&&!plan.recommendedMl)return {ok:false,message:wateringAdvice(plan),appliedMl:0};
  const after=recommended?Math.min(1,before+plan.recommendedMl/plan.capacityMl):1;
  for(let i=0;i<slots;i++)noteNativeWater(farm,prefix+i,before,after,options);
  reservoir.moisture=after;
  const appliedMl=Math.round((after-before)*plan.capacityMl);
  return {ok:true,appliedMl,beforeMoisture:before,afterMoisture:after,
    message:'공동 뿌리에 '+appliedMl.toLocaleString('ko-KR')+' mL · 수분 '+Math.round(before*100)+'% → '+Math.round(after*100)+'%'};
}

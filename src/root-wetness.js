import {careIdeal} from './plant-care-catalog.js';

// In-game timing for sustained saturation in upland vegetable soil.
const graceSeconds=30, rampSeconds=30, maxLoss=.15;
export const MAX_WET_ROOT_SECONDS=graceSeconds+rampSeconds;
const lowestThreshold=.84;
const limits=new Map();
function thresholdFor(cropId){
  let threshold=limits.get(cropId);
  if(threshold===undefined){
    const high=careIdeal('moisture',cropId)[1]/100;
    threshold=Math.max(lowestThreshold,high+.65*(1-high));
    limits.set(cropId,threshold);
  }
  return threshold;
}

export function readWetRoots(cell){
  if(!cell?.cropId||cell.growth>=1||cell.moisture<lowestThreshold)return null;
  const threshold=thresholdFor(cell.cropId);
  if(cell.moisture<threshold)return null;
  const seconds=cell.wetRootSeconds??0;
  const growthFactor=1-maxLoss*Math.min(1,Math.max(0,seconds-graceSeconds)/rampSeconds);
  return {threshold,seconds,graceSeconds,maxSeconds:MAX_WET_ROOT_SECONDS,growthFactor};
}

export function wetRootLabel(cell){
  const wet=readWetRoots(cell);
  if(!wet)return '';
  const time=Math.floor(wet.seconds)+'게임초'+(wet.seconds>=wet.maxSeconds?' 이상':'');
  return '뿌리 포화 '+time+' · '+(wet.growthFactor<1?
    '평소 생장 속도의 '+Math.round(wet.growthFactor*100)+'%':'연속 '+wet.graceSeconds+'게임초를 넘으면 생장이 느려져요');
}

// Area under the loss curve (a ramp with a capped slope). Its difference
// gives exactly the lost growing time for either a single tick or a long rest.
function lostSecondsAt(age){
  const delayed=Math.max(0,age-graceSeconds),ramp=Math.min(delayed,rampSeconds);
  return maxLoss*(.5*ramp*ramp/rampSeconds+Math.max(0,delayed-rampSeconds));
}

export function advanceWetRoots(cell,before,rate,span){
  const after=cell.moisture;
  if(before<lowestThreshold&&after<lowestThreshold&&!cell.wetRootSeconds)return 0;
  const threshold=thresholdFor(cell.cropId),startWet=before>=threshold,endWet=after>=threshold;
  let wetSpan=0;
  if(startWet&&endWet)wetSpan=span;
  else if(startWet!==endWet){
    const crossing=Math.max(0,Math.min(span,(threshold-before)/rate));
    wetSpan=startWet?crossing:span-crossing;
  }
  const previous=startWet?(cell.wetRootSeconds??0):0,next=previous+wetSpan;
  if(endWet&&next>0)cell.wetRootSeconds=Math.min(MAX_WET_ROOT_SECONDS,next);
  else if(cell.wetRootSeconds!==undefined)delete cell.wetRootSeconds;
  return next>graceSeconds?lostSecondsAt(next)-lostSecondsAt(previous):0;
}

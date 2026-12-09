import {hasSurfaceInflow} from './plant-care-water.js';
import { CROPS, DAY_SECONDS, REGIONS, SOIL_RULES, START_SECONDS, getConditions } from './farm.js';
import { cultivarSeasonFactor } from './seed-selection.js';
import { getSeason, seasonalRate } from './seasons.js';
import { LIFT_LIMIT, readPlantOrigin } from './transplant.js';
import { WINGS } from './conservatory-layout.js';
import {forSharedSoilInterval} from './shared-soil-clock.js';
import {sharedWateringPlan,waterSharedRoot} from './shared-watering.js';
import {ROOT_WATER_ML} from './watering-dose.js';
import {forgetCareOccupant,moveCareLeaf} from './plant-care-state.js';

export { WINGS };
const wingIds=Object.keys(WINGS);
const underGlass={
  clear:{drying:1,light:1}, cloudy:{drying:.79,light:.96}, mist:{drying:.57,light:.91},
  rain:{drying:.46,light:.93}, snow:{drying:.52,light:.78},
};
const validWing=id=>typeof id==='string'&&Object.hasOwn(WINGS,id);
const validSlot=i=>i===0||i===1;
const unit=x=>Number.isFinite(x)&&x>=0&&x<=1;
const validDay=(day,now)=>Number.isSafeInteger(day)&&day>=1&&day<=now;
const dayOf=elapsed=>1+Math.floor((elapsed+START_SECONDS)/DAY_SECONDS);
const entryKey=(wing,p)=>[wing,p.cropId,p.varietyId].join(':');
const nameOf=p=>CROPS[p.cropId].varieties[p.varietyId].name;
const result=(ok,message)=>({ok,message});
const emptyWing=()=>({moisture:.60,plots:[null,null]});

function readExhibit(raw,farm,today){
  const origin=readPlantOrigin(raw,farm);
  return origin&&unit(raw.growth)&&validDay(raw.plantedDay,today)
    ? {...origin,growth:raw.growth,plantedDay:raw.plantedDay,recordedDay:0}:null;
}

export function restoreConservatory(raw,farm){
  const state={version:1,last:farm.elapsed,wings:Object.fromEntries(wingIds.map(id=>[id,emptyWing()])),catalog:{}};
  if(raw?.version!==1)return state;
  const today=dayOf(farm.elapsed);
  if(Number.isSafeInteger(raw.last)&&raw.last>=0&&raw.last<=farm.elapsed)state.last=raw.last;
  for(const wingId of wingIds){
    const wing=state.wings[wingId],saved=raw.wings?.[wingId];
    if(unit(saved?.moisture))wing.moisture=saved.moisture;
    for(const crop of Object.values(CROPS))for(const varietyId of Object.keys(crop.varieties)){
      const key=entryKey(wingId,{cropId:crop.id,varietyId}),item=raw.catalog?.[key];
      if(!item||item.wingId!==wingId||item.cropId!==crop.id||item.varietyId!==varietyId||
         !validDay(item.recordedDay,today)||!validDay(item.plantedDay,item.recordedDay))continue;
      const origin=readPlantOrigin(item,farm);
      if(origin)state.catalog[key]={...origin,wingId,plantedDay:item.plantedDay,recordedDay:item.recordedDay};
    }
    for(const i of [0,1]){
      const data=saved?.plots?.[i],p=readExhibit(data,farm,today);wing.plots[i]=p;
      if(!p||p.growth!==1||!validDay(data.recordedDay,today)||data.recordedDay<p.plantedDay)continue;
      const key=entryKey(wingId,p);
      p.recordedDay=data.recordedDay;
      if(!state.catalog[key])state.catalog[key]={...readPlantOrigin(p,farm),wingId,plantedDay:p.plantedDay,recordedDay:p.recordedDay};
    }
  }
  advanceConservatory(state,farm);return state;
}

function advanceWing(wing,wingId,elapsed,seconds,season,rates,evaporation,infiltration){
  if(wing.moisture<=0&&!infiltration)return;
  const air=underGlass[getConditions({elapsed},wingId).weatherId];
  // The roof excludes rain. Humid coastal air and mist slow evaporation;
  // an unattended wing always reaches a dry resting state in finite time.
  const drying=REGIONS[wingId].evaporation*.48*season.evaporation*air.drying*evaporation-infiltration;
  const before=wing.moisture,threshold=SOIL_RULES.minGrowingMoisture;
  const crossing=drying===0?0:Math.max(0,Math.min(seconds,(before-threshold)/drying));
  const growingSeconds=drying===0?(before>=threshold?seconds:0):drying>0?crossing:seconds-crossing;
  wing.moisture=Math.min(1,Math.max(0,before-seconds*drying));
  if(growingSeconds===0)return;
  for(const [slot,p] of wing.plots.entries()){
    if(!p||p.growth>=1)continue;
    const crop=CROPS[p.cropId],rate=(crop.regionId===wingId?1.22:.83)*seasonalRate(crop.id,season)*
      cultivarSeasonFactor(crop.id,p.varietyId,wingId,season.id)*air.light;
    p.growth=Math.min(1,p.growth+growingSeconds*rate*(rates?.[slot]??1)/crop.varieties[p.varietyId].growSeconds);
  }
}

export function advanceConservatory(state,farm){
  const end=farm.elapsed;
  if(!Number.isSafeInteger(end)||end<=state.last)return;
  let cursor=state.last;
  const wet=id=>state.wings[id].moisture>0||state.wings[id].plots.some((_,i)=>hasSurfaceInflow(farm,'hall/highland/'+id+'/'+i,cursor));
  while(cursor<end&&wingIds.some(wet)){
    const clock=cursor%DAY_SECONDS+START_SECONDS,seconds=Math.min(end-cursor,DAY_SECONDS-clock%DAY_SECONDS);
    const season=getSeason(dayOf(cursor));
    for(const id of wingIds){
      const wing=state.wings[id];
      if(!wet(id))continue;
      forSharedSoilInterval(farm,'hall/highland/'+id+'/',wing.plots,cursor,seconds,(dt,rates,evaporation,infiltration)=>
        advanceWing(wing,id,cursor,dt,season,rates,evaporation,infiltration));
    }
    cursor+=seconds;
  }
  state.last=end;
}

function localWing(state,farm,id){
  if(farm.regionId!=='highland'||!validWing(id))return null;
  advanceConservatory(state,farm);return state.wings[id];
}
const visit=()=>result(false,'구름재 식물원에서 해당 화단으로 걸어가 주세요.');

export function plantExhibit(state,farm,transplant,wingId,slot){
  const wing=localWing(state,farm,wingId);
  if(!wing||!validSlot(slot))return visit();
  if(wing.plots[slot])return result(false,'이미 전시 중인 포기가 있어요.');
  const held=transplant.held,origin=readPlantOrigin(held,farm);
  if(!origin||!unit(held.growth)||held.growth>=LIFT_LIMIT)return result(false,'운반 화분에 어린 포기를 담아 와 주세요.');
  wing.plots[slot]={...origin,growth:held.growth,plantedDay:dayOf(farm.elapsed),recordedDay:0};
  moveCareLeaf(farm,'carry/transplant','hall/highland/'+wingId+'/'+slot,held,{targetIdentity:wing.plots[slot].plantedDay});
  transplant.held=null;
  return result(true,nameOf(origin)+' 한 포기를 '+WINGS[wingId].name+'에 심었어요.');
}

export function wingWateringPlan(state,farm,wingId){
  const wing=state.wings[wingId],capacityMl=ROOT_WATER_ML.bed*wing.plots.length;
  return sharedWateringPlan(farm,'hall/highland/'+wingId+'/',wing,wing.plots,capacityMl,seconds=>{
    const copy={last:state.last,wings:structuredClone(state.wings)};
    advanceConservatory(copy,{...farm,elapsed:farm.elapsed+seconds});
    return copy.wings[wingId].moisture;
  });
}
export function waterWing(state,farm,wingId,recommended=false){
  const wing=localWing(state,farm,wingId);if(!wing)return visit();
  if(wing.moisture>=.98)return result(false,'두 자리의 흙에 아직 물기가 충분해요.');
  return waterSharedRoot(farm,'hall/highland/'+wingId+'/',wing,wing.plots.length,wingWateringPlan(state,farm,wingId),recommended);
}

export function liftExhibit(state,farm,transplant,wingId,slot){
  const wing=localWing(state,farm,wingId);if(!wing||!validSlot(slot))return visit();
  const p=wing.plots[slot];if(!p)return result(false,'옮길 포기가 없어요.');
  if(transplant.held)return result(false,'운반 화분에 있는 포기를 먼저 심어 주세요.');
  if(p.growth>=LIFT_LIMIT)return result(false,'성장 55% 미만의 포기만 다시 옮길 수 있어요.');
  transplant.held={...readPlantOrigin(p,farm),growth:p.growth};
  wing.plots[slot]=null;
  moveCareLeaf(farm,'hall/highland/'+wingId+'/'+slot,'carry/transplant',p,{sourceIdentity:p.plantedDay,moisture:wing.moisture});
  return result(true,nameOf(p)+'의 뿌리를 흙과 함께 운반 화분에 담았어요.');
}

export function recordExhibit(state,farm,wingId,slot){
  const wing=localWing(state,farm,wingId);if(!wing||!validSlot(slot))return visit();
  const p=wing.plots[slot];
  if(!p||p.growth<1)return result(false,'포기가 다 자랐을 때 도감에 남길 수 있어요.');
  if(p.recordedDay)return result(false,'이미 도감에 기록한 포기예요.');
  const key=entryKey(wingId,p),day=dayOf(farm.elapsed);
  p.recordedDay=day;
  if(state.catalog[key])return result(true,'도감에 수록된 '+nameOf(p)+'의 전시 기록을 확인했어요.');
  state.catalog[key]={...readPlantOrigin(p,farm),wingId,plantedDay:p.plantedDay,recordedDay:day};
  return result(true,nameOf(p)+'의 출신과 걸어온 길을 식물원 도감에 남겼어요.');
}

export function finishExhibit(state,farm,wingId,slot){
  const wing=localWing(state,farm,wingId);if(!wing||!validSlot(slot))return visit();
  const p=wing.plots[slot];
  if(!p||!p.recordedDay||p.growth!==1||!state.catalog[entryKey(wingId,p)])return result(false,'다 자란 포기를 먼저 도감에 남겨 주세요.');
  wing.plots[slot]=null;
  forgetCareOccupant(farm,'hall/highland/'+wingId+'/'+slot);
  return result(true,nameOf(p)+' 전시를 마쳤어요. 도감에는 첫 기록이 남아 있어요.');
}

import {moveCareLeaf,forgetCareOccupant} from './plant-care-state.js';
import {CROPS,DISCOVERY_CROPS,REGIONS,getConditions,varietyAvailable} from './farm.js';
import {TRAIL_SPECS,trailSpec} from './trail-world-paths.js';

export const LIFT_LIMIT=.55;
export const NURSERY_GROWTH=.18;
const own=(table,key)=>typeof key==='string'&&Object.hasOwn(table,key);
const slot=(b,c)=>b+':'+c;
const result=(ok,message)=>({ok,message});
const validSite=(b,c)=>Number.isInteger(b)&&b>=0&&b<4&&Number.isInteger(c)&&c>=0&&c<6;
const young=g=>Number.isFinite(g)&&g>=0&&g<LIFT_LIMIT;
const dayOf=farm=>getConditions(farm).day;
const pair=(from,to)=>from+':'+to;
const validTrails=ids=>Array.isArray(ids)&&ids.length<=3&&ids.every(id=>own(TRAIL_SPECS,id))&&new Set(ids).size===ids.length;

function readOrigin(raw,farm) {
  if(!raw||!varietyAvailable(farm,raw.cropId,raw.varietyId)||!own(REGIONS,raw.originRegion)||
    !['bed','nursery','tray','runner'].includes(raw.source)||!validTrails(raw.trails))return null;
  if(raw.source==='runner'&&(raw.cropId!=='strawberry'||!['standard','early'].includes(raw.varietyId)))return null;
  if(raw.source==='nursery'&&(!CROPS[raw.cropId].discovery||CROPS[raw.cropId].regionId!==raw.originRegion||raw.varietyId!=='standard'))return null;
  return {cropId:raw.cropId,varietyId:raw.varietyId,originRegion:raw.originRegion,source:raw.source,trails:[...raw.trails]};
}
export {readOrigin as readPlantOrigin};

export function restoreTransplant(raw,farm) {
  const state={version:1,held:null,lastGiftDay:0,placements:Object.fromEntries(Object.keys(REGIONS).map(id=>[id,{}])),lastAdaptation:null,ledger:{}};
  if(raw?.version!==1)return state;
  const today=dayOf(farm);
  if(Number.isSafeInteger(raw.lastGiftDay)&&raw.lastGiftDay>0)state.lastGiftDay=Math.min(raw.lastGiftDay,today);
  const held=readOrigin(raw.held,farm);
  if(held&&young(raw.held.growth))state.held={...held,growth:raw.held.growth};
  for(const id of Object.keys(REGIONS))for(const [b,bed] of farm.regions[id].beds.entries())for(const [c,cell] of bed.entries()){
    const key=slot(b,c),saved=raw.placements?.[id]?.[key];
    if(!saved||!cell.cropId||cell.cropId!==saved.cropId||cell.varietyId!==saved.varietyId||
       !young(saved.growth)||saved.growth>cell.growth)continue;
    const info=readOrigin(saved,farm);
    if(info)state.placements[id][key]={...info,growth:saved.growth};
  }
  const last=raw.lastAdaptation,origin=readOrigin(last,farm);
  if(origin&&own(REGIONS,last.destinationRegion)&&last.destinationRegion!==last.originRegion&&
    Number.isSafeInteger(last.day)&&last.day>0&&last.day<=today)
    state.lastAdaptation={...origin,destinationRegion:last.destinationRegion,day:last.day};
  for(const from of Object.keys(REGIONS))for(const to of Object.keys(REGIONS)){
    const key=pair(from,to),r=raw.ledger?.[key];
    if(from===to||!r||!varietyAvailable(farm,r.cropId,r.varietyId)||!validTrails(r.trails)||
      !Number.isSafeInteger(r.firstDay)||r.firstDay<1||!Number.isSafeInteger(r.lastDay)||r.lastDay<r.firstDay||r.lastDay>today||
      !Number.isSafeInteger(r.count)||r.count<1)continue;
    state.ledger[key]={originRegion:from,destinationRegion:to,firstDay:r.firstDay,lastDay:r.lastDay,count:r.count,cropId:r.cropId,varietyId:r.varietyId,trails:[...r.trails]};
  }
  if(state.lastAdaptation&&!state.ledger[pair(last.originRegion,last.destinationRegion)])recordAdaptation(state,state.lastAdaptation);
  return state;
}

function recordAdaptation(state,receipt) {
  const {originRegion,destinationRegion,day,cropId,varietyId,trails}=receipt;
  const key=pair(originRegion,destinationRegion),previous=state.ledger[key];
  state.ledger[key]={
    originRegion,destinationRegion,firstDay:previous?.firstDay??day,lastDay:day,
    count:Math.min(Number.MAX_SAFE_INTEGER,(previous?.count??0)+1),cropId,varietyId,
    trails:[...new Set([...(previous?.trails??[]),...trails])]
  };
}

/** A record survives only while this crop occupies the cell. */
export function transplantAt(state,farm,b,c) {
  if(!validSite(b,c))return null;
  const id=farm.regionId,cell=farm.regions[id].beds[b][c],record=state.placements[id][slot(b,c)];
  return record&&cell.cropId===record.cropId&&cell.varietyId===record.varietyId&&cell.growth>=record.growth?record:null;
}

export function liftReason(cell) {
  if(!cell?.cropId)return '옮길 어린 포기가 없어요.';
  if(cell.trained)return '지지대에 묶인 포기는 이 자리에서 계속 길러 주세요.';
  if(cell.crossed)return '꽃가루를 나눈 표식 포기는 이 자리에서 익혀 주세요.';
  if(!young(cell.growth))return '성장 55% 미만인 어린 포기를 옮길 수 있어요.';
  return '';
}

function forgetPollen(borders,id,b,c) {
  if(borders?.visits?.[id]?.[b])borders.visits[id][b][c]=null;
}

export function liftSeedling(state,farm,borders,b,c) {
  if(state.held)return result(false,'운반 화분의 포기를 먼저 빈 칸에 심어 주세요.');
  if(!validSite(b,c))return result(false,'모종을 들어 올릴 밭의 칸을 골라 주세요.');
  const id=farm.regionId,cell=farm.regions[id].beds[b][c],reason=liftReason(cell);
  if(reason)return result(false,reason);
  const previous=transplantAt(state,farm,b,c);
  state.held={cropId:cell.cropId,varietyId:cell.varietyId,growth:cell.growth,
    originRegion:previous?.originRegion??id,source:previous?.source??'bed',trails:[...(previous?.trails??[])]};
  const name=CROPS[cell.cropId].varieties[cell.varietyId].name;
  moveCareLeaf(farm,'bed/'+id+'/'+b+'/'+c,'carry/transplant',cell);
  Object.assign(cell,{cropId:null,varietyId:'standard',growth:0});
  delete cell.wetRootSeconds;
  delete state.placements[id][slot(b,c)];
  forgetPollen(borders,id,b,c);
  return result(true,name+' 포기를 작은 운반 화분에 담았어요.');
}

export function plantSeedling(state,farm,borders,b,c) {
  if(!state.held)return result(false,'운반 화분에 옮겨 심을 포기가 없어요.');
  if(!validSite(b,c))return result(false,'옮겨 심을 빈 칸을 골라 주세요.');
  const id=farm.regionId,cell=farm.regions[id].beds[b][c];
  if(cell.cropId)return result(false,'이 칸에는 이미 작물이 자라고 있어요.');
  const held=transferHeldSeedling(state,cell,farm,'bed/'+id+'/'+b+'/'+c);
  const {cropId,varietyId}=held;
  state.placements[id][slot(b,c)]=held;
  forgetPollen(borders,id,b,c);
  return result(true,CROPS[cropId].varieties[varietyId].name+' 포기를 '+(b+1)+'번 밭 '+(c+1)+'번 칸에 옮겨 심었어요.');
}

export function transferHeldSeedling(state,cell,farm,destination) {
  const held=state.held;
  if(!held||!cell||cell.cropId)return null;
  const {cropId,varietyId,growth}=held;
  Object.assign(cell,{cropId,varietyId,growth});
  if(farm&&destination)moveCareLeaf(farm,'carry/transplant',destination,cell);
  state.held=null;
  return held;
}

export function nurseryOffer(state,farm,placeId) {
  const cropId=own(DISCOVERY_CROPS,placeId)?DISCOVERY_CROPS[placeId]:null;
  if(!cropId||CROPS[cropId].regionId!==farm.regionId)return null;
  const day=dayOf(farm);
  const reason=!varietyAvailable(farm,cropId,'standard')?'먼저 이곳에서 품종을 배워 주세요.':
    state.lastGiftDay===day?'오늘의 모종을 받았어요. 내일 다시 들러 주세요.':
    state.held?'운반 중인 포기를 먼저 심어 주세요.':'';
  return {cropId,day,reason};
}

export function receiveSeedling(state,farm,placeId) {
  const offer=nurseryOffer(state,farm,placeId);
  if(!offer||offer.reason)return result(false,offer?.reason??'현재 지역의 모종 나눔터를 찾아가 주세요.');
  forgetCareOccupant(farm,'carry/transplant');
  state.held={cropId:offer.cropId,varietyId:'standard',growth:NURSERY_GROWTH,originRegion:farm.regionId,source:'nursery',trails:[]};
  state.lastGiftDay=offer.day;
  return result(true,CROPS[offer.cropId].varieties.standard.name+' 어린 포기를 운반 화분에 담았어요.');
}

/** Call only on reaching the opposite end of a playable walking trail. */
export function recordWalkedTrail(state,from,to) {
  const trail=trailSpec(from,to);
  if(!state.held||!trail||state.held.trails.includes(trail.id))return false;
  state.held.trails.push(trail.id);return true;
}

/** Call after a successful crop harvest, passing the pre-harvest cultivar. */
export function finishTransplantHarvest(state,farm,b,c,cropId,varietyId) {
  if(!validSite(b,c))return null;
  const id=farm.regionId,cell=farm.regions[id].beds[b][c],key=slot(b,c);
  const record=state.placements[id][key];
  if(!record||cell.cropId!==null||cell.lastCropId!==cropId||record.cropId!==cropId||record.varietyId!==varietyId)return null;
  delete state.placements[id][key];
  return finishOriginHarvest(state,farm,record);
}

export function finishOriginHarvest(state,farm,record) {
  const id=farm.regionId;
  const receipt={cropId:record.cropId,varietyId:record.varietyId,originRegion:record.originRegion,source:record.source,trails:[...record.trails],destinationRegion:id,day:dayOf(farm)};
  if(id!==record.originRegion){state.lastAdaptation=receipt;recordAdaptation(state,receipt);}
  return receipt;
}

import {CROPS,REGIONS,getConditions} from './farm.js';
import {seedLending} from './seed-lending.js';

const result=(ok,message)=>({ok,message});
const known=(table,id)=>typeof id==='string'&&Object.hasOwn(table,id);
const varieties=['standard','early'];
const isCount=n=>Number.isSafeInteger(n)&&n>=0;
export const STAGES=['새싹','생장','결실','성숙'];
export const stageOf=g=>g>=1?3:g>=.58?2:g>=.2?1:0;
export function nativeCrops(region){return Object.values(CROPS).filter(c=>c.regionId===region);}
export function archiveTotal(book,region){return Object.keys(book.gardens[region].samples).length;}
const sampleKey=(cropId,varietyId)=>cropId+'/'+varietyId;
function validObservation(n){
  return n && known(REGIONS,n.regionId)&&known(CROPS,n.cropId)&&known(CROPS[n.cropId].varieties,n.varietyId)
    &&Number.isFinite(n.growth)&&n.growth>=0&&n.growth<=1&&Number.isFinite(n.moisture)&&n.moisture>=0&&n.moisture<=1
    &&isCount(n.b)&&n.b<4&&isCount(n.c)&&n.c<6&&isCount(n.day)&&n.day>0&&isCount(n.hour)&&n.hour<24&&isCount(n.minute)&&n.minute<60;
}
export function noteKey(n){return [n.regionId,n.cropId,n.varietyId,stageOf(n.growth)].join('/');}
export function observedStages(archive,record){
  return Object.values(archive.observations)
    .filter(n=>n.regionId===record.regionId&&n.cropId===record.cropId&&n.varietyId===record.varietyId)
    .sort((a,b)=>a.growth-b.growth);
}
export function restoreArchive(raw){
  const gardens={};
  for(const region of Object.keys(REGIONS)){
    const old=raw?.gardens?.[region],samples={};
    for(const crop of nativeCrops(region))for(const variety of varieties){
      const key=sampleKey(crop.id,variety),day=old?.samples?.[key];
      if(isCount(day)&&day>0)samples[key]=day;
    }
    gardens[region]={samples,...(old?.greenhousePurchased===true?{greenhousePurchased:true}:{}),lastWithdrawal:isCount(old?.lastWithdrawal)?old.lastWithdrawal:0};
  }
  const observations={};
  for(const n of Object.values(raw?.observations??{}))if(validObservation(n))observations[noteKey(n)]={...n};
  return {gardens,observations,...(raw&&Object.hasOwn(raw,'seedLending')?{seedLending:structuredClone(raw.seedLending)}:{})};
}
export function recordObservation(archive,n){
  if(!validObservation(n))return result(false,'관찰 중인 작물의 정보를 읽을 수 없어요.');
  const key=noteKey(n);
  if(archive.observations[key])return result(false,'이 지역에서 이 품종의 '+STAGES[stageOf(n.growth)]+' 단계를 이미 기록했어요.');
  archive.observations[key]={...n};
  return result(true,CROPS[n.cropId].varieties[n.varietyId].name+'의 '+STAGES[stageOf(n.growth)]+' 단계를 관찰장에 기록했어요.');
}
export function offersFor(archive,farm,journal,region=farm.regionId){
  const collection=archive.gardens[region].samples;
  return nativeCrops(region).flatMap(crop=>varieties.map(v=>{
    const key=sampleKey(crop.id,v),day=collection[key]??0;
    const grown=journal.harvests[region][crop.id][v]>0;
    return {key,cropId:crop.id,varietyId:v,name:crop.varieties[v].name,day,grown,canDonate:!day&&grown&&farm.seeds[crop.id]>0};
  }));
}
export function donateSeed(archive,farm,journal,cropId,varietyId){
  const region=farm.regionId;
  const loan=seedLending(archive)?.active;
  if(loan?.region===region&&loan.crop===cropId&&loan.variety===varietyId)return result(false,'씨앗 빌리기에서 이 품종의 씨를 돌려주세요.');
  const entry=offersFor(archive,farm,journal).find(o=>o.cropId===cropId && o.varietyId===varietyId);
  if(!entry?.canDonate)return result(false,'이 정원에서 직접 수확한 품종의 씨앗 한 알이 필요해요.');
  farm.seeds[cropId]--;
  archive.gardens[region].samples[entry.key]=getConditions(farm).day;
  const full=archiveTotal(archive,region)===nativeCrops(region).length*2;
  return result(true,full?REGIONS[region].name+'의 여섯 품종을 모두 보전했어요!':entry.name+' 씨앗을 보관소에 기증했어요.');
}
export function withdrawSeeds(archive,farm,cropId,varietyId){
  const r=farm.regionId,bank=archive.gardens[r],day=getConditions(farm).day;
  if(!bank.samples[sampleKey(cropId,varietyId)])return result(false,'보관소에 등록한 품종을 골라 주세요.');
  if(bank.lastWithdrawal>=day)return result(false,'오늘의 씨앗을 이미 받았어요.');
  bank.lastWithdrawal=day;farm.seeds[cropId]+=2;
  return result(true,CROPS[cropId].varieties[varietyId].name+' 보전 씨앗 2알을 받았어요.');
}

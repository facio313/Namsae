import { CROPS, getConditions, varietyAvailable } from './farm.js';
import {getMistConditions} from './mist-garden.js';
import {getVolcanicConditions} from './volcanic-garden.js';
import { BORDER_FLOWERS } from './flower-borders.js';

import { WILDLIFE } from './wildlife-species.js';

export {WILDLIFE};
export const BEHAVIORS={visiting:'꽃꿀 방문',hovering:'제자리에서 날갯짓',flying:'날아가는 중',glowing:'야간 발광',calling:'목주머니를 부풀려 우는 중',resting:'잠시 쉬는 중',basking:'볕을 쬐는 중'};
const own=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
const nectarCrops=new Set(['pea','tomato','strawberry','lavender','pumpkin']);

function subject(raw,farm){
  if(!raw||!own(WILDLIFE,raw.speciesId)||!WILDLIFE[raw.speciesId].regions.includes(raw.regionId)||!own(BEHAVIORS,raw.behavior))return null;
  const {speciesId,regionId,behavior}=raw;
  const native=WILDLIFE[speciesId];
  if(native.habitatId){
    if(raw.habitatId!==native.habitatId||!native.behaviors.includes(behavior))return null;
  }else if(raw.habitatId||!['visiting','hovering','flying','glowing'].includes(behavior))return null;
  if((speciesId==='firefly')!==(behavior==='glowing')||(speciesId==='dragonfly'&&behavior==='visiting'))return null;
  let host=null;
  if(raw.host){
    if(behavior!=='visiting')return null;
    if(own(BORDER_FLOWERS,raw.host.flowerId))host={flowerId:raw.host.flowerId};
    else if(nectarCrops.has(raw.host.cropId)&&varietyAvailable(farm,raw.host.cropId,raw.host.varietyId))host={cropId:raw.host.cropId,varietyId:raw.host.varietyId};
    else return null;
  }
  return native.habitatId?{speciesId,regionId,habitatId:native.habitatId,behavior,host}:{speciesId,regionId,behavior,host};
}
export function wildlifeConditions(sample,elapsed){
  if(sample.habitatId==='mist')return getMistConditions({elapsed});
  if(sample.habitatId==='island')return getVolcanicConditions({elapsed});
  return getConditions({elapsed},sample.regionId);
}
export function wildlifeKey(sample){
  const h=sample.host;
  return [sample.regionId,sample.speciesId,sample.behavior,h?.flowerId??h?.cropId??'',h?.varietyId??''].join('/');
}
export function hostLabel(host){
  return host?.flowerId?BORDER_FLOWERS[host.flowerId]?.name:host?.cropId?CROPS[host.cropId]?.varieties[host.varietyId]?.name:null;
}

export function restoreWildlifeAlbum(raw,farm){
  const album={version:1,entries:{}};
  if(raw?.version!==1||!raw.entries||typeof raw.entries!=='object'||Array.isArray(raw.entries))return album;
  for(const [key,n] of Object.entries(raw.entries)){
    const s=subject(n,farm);
    if(!s||key!==wildlifeKey(s)||!Number.isSafeInteger(n.firstAt)||n.firstAt<0||!Number.isSafeInteger(n.lastAt)||n.lastAt<n.firstAt||n.lastAt>farm.elapsed)continue;
    const span=getConditions({elapsed:n.lastAt},s.regionId).day-getConditions({elapsed:n.firstAt},s.regionId).day+1;
    if(!Number.isSafeInteger(n.days)||n.days<1||n.days>span||(n.firstAt!==n.lastAt&&n.days<2))continue;
    album.entries[key]={...s,firstAt:n.firstAt,lastAt:n.lastAt,days:n.days};
  }
  return album;
}

export function recordWildlife(album,farm,sample,habitatId=null){
  const s=subject(sample,farm);
  if(!s||s.regionId!==farm.regionId||(s.habitatId??null)!==habitatId)return {ok:false,message:'생물이 있는 정원에서 다시 살펴보세요.'};
  const key=wildlifeKey(s),old=album.entries[key],time=farm.elapsed;
  if(old&&getConditions({elapsed:old.lastAt},s.regionId).day>=getConditions(farm).day)return {ok:false,message:'오늘 본 같은 행동이 이미 수첩에 있어요.'};
  album.entries[key]={...s,firstAt:old?.firstAt??time,lastAt:time,days:(old?.days??0)+1};
  return {ok:true,message:WILDLIFE[s.speciesId].name+'의 '+BEHAVIORS[s.behavior]+' 모습을 수첩에 남겼어요.'};
}

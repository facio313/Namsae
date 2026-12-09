import {noteNativeCanopy,noteNativeBedCanopy} from './plant-care-state.js';
import {GREENHOUSE_CLIMATE, getConditions} from './farm.js';
import {archiveTotal} from './seed-archive.js';
import {advanceFlowers} from './flower-borders.js';
import {advanceRunners} from './strawberry-runners.js';
import {BORDER_CROWNS} from './border-layout.js';

const required = 6;
export const GREENHOUSE_PRICE = 48;

export function greenhouseStatus(farm, archive, regionId = farm.regionId) {
  const donated = archive?.gardens?.[regionId] ? archiveTotal(archive, regionId) : 0;
  const purchased = archive?.gardens?.[regionId]?.greenhousePurchased === true;
  return {unlocked: purchased || donated >= required, purchased, donated, required, bedIndex: farm.regions[regionId]?.greenhouseBed ?? null};
}

export function setGreenhouseBed(farm, archive, bedIndex, runners, borders, {purchase=false}={}) {
  const garden = farm.regions[farm.regionId];
  if (bedIndex !== null && (!Number.isInteger(bedIndex) || !garden.beds[bedIndex])) {
    return {ok:false,message:'온실을 놓을 재배상자를 골라 주세요.'};
  }
  const current = greenhouseStatus(farm, archive);
  if (purchase) {
    if (!archive?.gardens?.[farm.regionId] || bedIndex === null || current.unlocked || current.bedIndex !== null)
      return {ok:false,message:'이미 마련한 온실과 설치할 밭을 확인해 주세요.'};
    if (!Number.isSafeInteger(farm.coins) || farm.coins < GREENHOUSE_PRICE)
      return {ok:false,message:'온실 자재를 사려면 '+GREENHOUSE_PRICE+'동전이 필요해요.'};
  } else if (bedIndex !== null && !current.unlocked) {
    return {ok:false,message:'온실 자재를 구입하거나 이 지역의 여섯 품종을 기증해 주세요.'};
  }
  if (current.bedIndex === bedIndex) {
    return {ok:false,message:bedIndex === null ? '철거할 온실이 없어요.' : '이 재배상자에 온실이 있어요.'};
  }
  // Finish the old exposure first if a desk action comes before its native
  // flower or runner clock has caught up to the gardener.
  if(runners)advanceRunners(runners,farm);
  if(borders)advanceFlowers(borders,farm);
  if(farm.plantCare)for(const b of [current.bedIndex,bedIndex]){
    if(b===null)continue;
    noteNativeBedCanopy(farm,b,true);
    const cup=runners?.gardens?.[farm.regionId]?.[b];
    if(cup?.anchorCell!=null)noteNativeCanopy(farm,'runner/'+farm.regionId+'/'+b+'/'+cup.anchorCell,cup.moisture);
    const flower=borders?.gardens?.[farm.regionId]?.[b];
    if(flower)for(let i=0;i<BORDER_CROWNS;i++)noteNativeCanopy(farm,'border/'+farm.regionId+'/'+b+'/'+i,flower.moisture);
  }
  if (purchase) {
    farm.coins -= GREENHOUSE_PRICE;
    archive.gardens[farm.regionId].greenhousePurchased = true;
  }
  garden.greenhouseBed = bedIndex;
  const message = bedIndex === null ? '온실을 걷었어요. 이 밭에는 다시 비와 눈이 닿아요.' :
    (bedIndex+1)+'번 재배상자에 온실을 '+(current.bedIndex === null ? '설치했어요.' : '옮겼어요.');
  return {ok:true,message:message+(purchase?' · 자재 '+GREENHOUSE_PRICE+'동전':'')};
}

export function bedConditions(farm, bedIndex, regionId = farm.regionId) {
  const outside = getConditions(farm, regionId);
  if (!Number.isInteger(bedIndex) || farm.regions[regionId].greenhouseBed !== bedIndex) return {...outside,sheltered:false};
  return {...outside,sheltered:true,temperature:GREENHOUSE_CLIMATE.temperature,humidity:GREENHOUSE_CLIMATE.humidity,
    weatherId:'sheltered',weather:'온실'};
}

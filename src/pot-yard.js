import {CROPS, REGIONS, DAY_SECONDS, START_SECONDS, advanceOutdoorContainers, plantCell, varietyAvailable, waterCell} from './farm.js';
import {MAX_WET_ROOT_SECONDS} from './root-wetness.js';
import {YEAR_DAYS} from './seasons.js';
import {potSpot} from './pot-yard-layout.js';
import {noteNativeCanopy} from './plant-care-state.js';
import {potClimateFactors,potExposure} from './pot-microclimate.js';
import {gatherContainer} from './harvest-basket.js';
import {readPlantOrigin, transferHeldSeedling, finishOriginHarvest, LIFT_LIMIT} from './transplant.js';
import {recordGardenAction} from './journal.js';
import {recordGardenHarvest} from './homestead.js';

export const POT_LIMIT=3;
export const POT_PRICE=6;
const yearSeconds=YEAR_DAYS*DAY_SECONDS;
const validClock=n=>Number.isSafeInteger(n)&&n>=0&&Number.isSafeInteger(n+START_SECONDS);
const unit=n=>Number.isFinite(n)&&n>=0&&n<=1;
const validId=id=>Number.isInteger(id)&&id>=0&&id<POT_LIMIT;
const known=(table,id)=>typeof id==='string'&&Object.hasOwn(table,id);
const result=(ok,message,details={})=>({ok,message,...details});
const newPot=(id,spot)=>({id,...spot,cropId:null,varietyId:'standard',growth:0,moisture:.55});

function readRows(raw,farm) {
  const rows=[];
  if(!Array.isArray(raw))return rows;
  for(const entry of raw){
    if(rows.length===POT_LIMIT)break;
    if(!entry||!validId(entry.id)||rows.some(row=>row.id===entry.id))continue;
    const spot=potSpot(rows,entry.x,entry.z);
    if(!spot)continue;
    const row=newPot(entry.id,spot);
    if(unit(entry.moisture))row.moisture=entry.moisture;
    if(known(CROPS,entry.lastCropId))row.lastCropId=entry.lastCropId;
    const varietyId=entry.varietyId??'standard';
    if(varietyAvailable(farm,entry.cropId,varietyId)&&unit(entry.growth)){
      Object.assign(row,{cropId:entry.cropId,varietyId,growth:entry.growth});
      if(row.growth<1&&Number.isFinite(entry.wetRootSeconds)&&entry.wetRootSeconds>0&&entry.wetRootSeconds<=MAX_WET_ROOT_SECONDS)
        row.wetRootSeconds=entry.wetRootSeconds;
      const saved=entry.origin;
      if(saved?.cropId===row.cropId&&saved.varietyId===varietyId&&unit(saved.growth)&&saved.growth<LIFT_LIMIT&&saved.growth<=row.growth){
        const origin=readPlantOrigin(saved,farm);
        if(origin)row.origin={...origin,growth:saved.growth};
      }
    }
    rows.push(row);
  }
  return rows;
}

export function restorePotYard(raw,farm) {
  const current=validClock(farm.elapsed)?farm.elapsed:0;
  const yard={version:1,elapsed:validClock(raw?.elapsed)?Math.min(current,raw.elapsed):current,
    gardens:Object.fromEntries(Object.keys(REGIONS).map(id=>[id,readRows(raw?.gardens?.[id],farm)]))};
  advancePotYard(yard,farm);
  return yard;
}

export function advancePotYard(yard,farm) {
  const target=farm.elapsed;
  if(!validClock(target)||target<=yard.elapsed)return;
  const planted=Object.entries(yard.gardens).filter(([,rows])=>rows.length);
  if(!planted.length){yard.elapsed=target;return;}
  while(yard.elapsed<target){
    const left=target-yard.elapsed;
    if(left>=2*yearSeconds&&planted.every(([,rows])=>rows.every(row=>!row.cropId||row.growth===1))){
      // The retained weather year includes soaking rain in every region. Ripe
      // plants wait for harvest, so earlier cycles cannot affect the end state.
      yard.elapsed+=(Math.floor(left/yearSeconds)-1)*yearSeconds;
      continue;
    }
    const time=yard.elapsed+START_SECONDS,day=1+Math.floor(time/DAY_SECONDS);
    const span=Math.min(left,DAY_SECONDS-time%DAY_SECONDS);
    for(const [regionId,rows] of planted)advanceOutdoorContainers(rows,regionId,day,span,potClimateFactors,farm,yard.elapsed);
    yard.elapsed+=span;
  }
}

export function placePot(yard,farm,x,z,id=null) {
  if(!known(REGIONS,farm.regionId))return result(false,'화분을 놓을 정원을 확인해 주세요.');
  advancePotYard(yard,farm);
  const rows=yard.gardens[farm.regionId];
  const moving=id!==null;
  const pot=moving?rows.find(row=>row.id===id):null;
  if(moving&&!pot)return result(false,'옮길 토분을 다시 골라 주세요.');
  if(!moving&&rows.length>=POT_LIMIT)return result(false,'이 정원에는 토분 세 개를 놓을 수 있어요.');
  const spot=potSpot(rows,x,z,id);
  if(!spot)return result(false,'마당 안에서 다른 토분과 충분히 떨어진 곳을 고르세요.');
  if(moving){
    if(spot.x===pot.x&&spot.z===pot.z)return result(false,'토분이 이미 이 자리에 있어요.');
    const exposure=potExposure(pot.x,pot.z).id;
    if(potExposure(spot.x,spot.z).id!==exposure)noteNativeCanopy(farm,'pot/'+farm.regionId+'/'+id,pot.moisture,{exposure});
    Object.assign(pot,spot);
    return result(true,(id+1)+'번 토분을 흙과 포기째 옮겼어요.',{id,...spot,cost:0});
  }
  const cost=rows.length?POT_PRICE:0;
  if(farm.coins<cost)return result(false,'새 토분을 놓을 동전이 부족해요.');
  const nextId=[0,1,2].find(n=>!rows.some(row=>row.id===n));
  farm.coins-=cost;rows.push(newPot(nextId,spot));
  return result(true,(nextId+1)+'번 토분을 놓았어요.'+(cost?' · 동전 −'+cost:' 첫 토분은 무료예요.'),{id:nextId,...spot,cost});
}

export function tendPot(context,id,action,amountMl='recommended') {
  const {potYard:yard,farm,prefs,transplant,basket,journal,home}=context;
  advancePotYard(yard,farm);
  const rows=yard.gardens[farm.regionId];
  const pot=validId(id)&&rows?.find(row=>row.id===id);
  if(!pot)return result(false,'현재 정원에서 돌볼 토분을 골라 주세요.');
  let cropId=pot.cropId,varietyId=pot.varietyId,receipt,type;
  switch(action){
    case 'sow':
      ({cropId,varietyId}=prefs);
      receipt=plantCell(farm,pot,cropId,varietyId);type='plant';
      break;
    case 'transplant':{
      if(pot.cropId)return result(false,'모종을 옮길 빈 토분을 골라 주세요.');
      const origin=transferHeldSeedling(transplant,pot,farm,'pot/'+farm.regionId+'/'+pot.id);
      if(!origin)return result(false,'운반 화분에 옮겨 심을 모종이 없어요.');
      pot.origin=origin;({cropId,varietyId}=origin);type='plant';
      receipt=result(true,CROPS[cropId].varieties[varietyId].name+' 모종을 토분에 옮겨 심었어요.');
      break;
    }
    case 'water':
      receipt=waterCell(pot,farm,'pot/'+farm.regionId+'/'+pot.id,amountMl);type='water';
      break;
    case 'harvest':{
      receipt=gatherContainer(basket,farm,pot);type='harvest';
      if(receipt.ok){
        recordGardenHarvest(home,farm.regionId);
        if(pot.origin){
          const adaptation=finishOriginHarvest(transplant,farm,pot.origin);
          delete pot.origin;
          if(adaptation.originRegion!==adaptation.destinationRegion){
            receipt.adaptation=adaptation;
            receipt.message+=' · '+REGIONS[adaptation.originRegion].name+'에서 온 포기의 적응 재배를 기록했어요.';
          }
        }
      }
      break;
    }
    default:return result(false,'토분에서 할 일을 다시 골라 주세요.');
  }
  if(!receipt.ok)return receipt;
  recordGardenAction(journal,{type,regionId:farm.regionId,cropId,varietyId});
  return {...receipt,cropId,varietyId};
}

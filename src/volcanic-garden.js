import {getVolcanicConditions,volcanicClimate} from './excursion-weather.js';
export {getVolcanicConditions} from './excursion-weather.js';
import {receiveProduce,payoutNote} from './produce-payout.js';
import {DAY_SECONDS,START_SECONDS} from './farm.js';
import {YEAR_DAYS} from './seasons.js';
import {forCareInterval,forgetCareOccupant,noteNativeWater,noteCareHarvest} from './plant-care-state.js';

export const VOLCANIC_FRUITS={
  cactus:{id:'cactus',name:'부채선인장',english:'Prickly Pear',varieties:{
    standard:{id:'standard',name:'노을백년초',english:'Ember Pear',matureDays:1.35,fruitDays:1.05,quantity:3,unitValue:3},
    early:{id:'early',name:'새벽백년초',english:'Dawn Pear',matureDays:.92,fruitDays:.75,quantity:2,unitValue:3},
  }},
  grape:{id:'grape',name:'포도',english:'Grape',varieties:{
    standard:{id:'standard',name:'돌담흑포도',english:'Blackwall Grape',matureDays:1.55,fruitDays:1.18,quantity:3,unitValue:4},
    early:{id:'early',name:'볕빛청포도',english:'Amber Grape',matureDays:1.04,fruitDays:.85,quantity:2,unitValue:4},
  }},
};
export const VOLCANIC_WATER={netCapacity:4,tankCapacity:8,irrigation:.60};

export function volcanicWaterSupply(island){
  const tank=island.tank,capacity=VOLCANIC_WATER.tankCapacity;
  // Only show complete tenths. A net just below one dipper cannot be emptied yet.
  const dew=Math.floor((island.dew+1e-10)*10)/10;
  return {tank,capacity,dew,collectable:Math.min(capacity-tank,Math.floor(dew))};
}
const stages={empty:'빈 돌담 구덩이',sprout:'어린 모종',leaf:'줄기 자라는 중',bloom:'꽃 피는 중',fruit:'열매 맺는 중',ripe:'수확 가능'};
const yearSeconds=YEAR_DAYS*DAY_SECONDS;
const known=(table,k)=>typeof k==='string'&&Object.hasOwn(table,k);
const count=x=>Number.isSafeInteger(x)&&x>=0;
const clock=x=>count(x)&&Number.isSafeInteger(x+START_SECONDS);
const unit=x=>Number.isFinite(x)&&x>=0&&x<=1;
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const result=(ok,message,details={})=>({ok,message,...details});
const validIndex=i=>Number.isInteger(i)&&i>=0&&i<3;
const stocks=make=>Object.fromEntries(Object.entries(VOLCANIC_FRUITS).map(([id,fruit])=>[id,
  Object.fromEntries(Object.keys(fruit.varieties).map(v=>[v,make(id,v)]))]));

function readPlot(raw,i) {
  const fruit=known(VOLCANIC_FRUITS,raw?.fruitId)?VOLCANIC_FRUITS[raw.fruitId]:null;
  const valid=fruit&&known(fruit.varieties,raw.varietyId)&&unit(raw.maturity)&&unit(raw.ripeness);
  return {fruitId:valid?fruit.id:null,varietyId:valid?raw.varietyId:'standard',
    maturity:valid?raw.maturity:0,ripeness:valid&&raw.maturity===1?raw.ripeness:0,
    moisture:unit(raw?.moisture)?raw.moisture:[.57,.47,.39][i],revision:count(raw?.revision)?raw.revision:0};
}

export function restoreVolcanicGarden(raw,farm) {
  const current=clock(farm?.elapsed)?farm.elapsed:0;
  const visited=raw?.version===1&&raw.visited===true;
  const data=visited?raw:null;
  const island={version:1,visited,visiting:visited&&raw.visiting===true&&farm.regionId==='coast',
    elapsed:clock(data?.elapsed)?Math.min(data.elapsed,current):current,
    tank:count(data?.tank)?Math.min(data.tank,VOLCANIC_WATER.tankCapacity):0,
    dew:Number.isFinite(data?.dew)?clamp(data.dew,0,VOLCANIC_WATER.netCapacity):0,
    saplings:stocks((id,v)=>count(data?.saplings?.[id]?.[v])?data.saplings[id][v]:0),
    harvests:stocks((id,v)=>count(data?.harvests?.[id]?.[v])?data.harvests[id][v]:0),
    plots:Array.from({length:3},(_,i)=>readPlot(data?.plots?.[i],i)),
  };
  advanceVolcanicGarden(island,farm);
  return island;
}

function soilRate(c) {
  if(c.weatherId==='rain')return .0065;
  if(c.weatherId==='mist')return c.phase==='dawn'?.00135:.00034;
  const air=c.phase==='day'?-.00305:c.phase==='dusk'?-.0014:c.phase==='dawn'?-.0003:-.00046;
  return air*(c.seasonId==='summer'?1.23:c.seasonId==='winter'?.67:1);
}

function grow(plot,c,seconds,care) {
  const exposed=soilRate(c),rate=exposed*(exposed>0?care.rain:care.evaporation)+care.infiltration,before=plot.moisture,limit=rate>0?1:0;
  const changing=rate===0?seconds:Math.min(seconds,(limit-before)/rate);
  const after=changing<seconds?limit:clamp(before+rate*changing,0,1);
  plot.moisture=after;
  if(!plot.fruitId||plot.ripeness===1)return;
  const moistTime=changing*(before+after)*.5+(seconds-changing)*after;
  // Thick pads keep growing in drought. Grapevines benefit more from a filled pit.
  const dry=plot.fruitId==='cactus'?.52:.19;
  const light=c.phase==='day'?1.16:c.phase==='night'?.72:.96;
  let growth=(seconds*dry+moistTime*(1-dry))*volcanicClimate[c.seasonId].growth*light*care.growth;
  const variety=VOLCANIC_FRUITS[plot.fruitId].varieties[plot.varietyId];
  if(plot.maturity<1){
    const duration=variety.matureDays*DAY_SECONDS,need=(1-plot.maturity)*duration;
    if(growth+1e-10<need){plot.maturity+=growth/duration;return;}
    plot.maturity=1;growth=Math.max(0,growth-need);
  }
  plot.ripeness=Math.min(1,plot.ripeness+growth/(variety.fruitDays*DAY_SECONDS));
}

export function advanceVolcanicGarden(island,farm) {
  if(farm?.regionId&&farm.regionId!=='coast')island.visiting=false;
  const target=farm?.elapsed;
  if(!clock(target)||target<=island.elapsed)return;
  if(!island.visited){island.elapsed=target;return;}
  while(island.elapsed<target){
    const remaining=target-island.elapsed;
    if(remaining>=2*yearSeconds&&island.plots.every(p=>!p.fruitId||p.ripeness===1)){
      // A full retained year saturates the net and soils in spring or autumn rain.
      island.elapsed+=(Math.floor(remaining/yearSeconds)-1)*yearSeconds;continue;
    }
    const c=getVolcanicConditions(island),seconds=Math.min(remaining,c.secondsToPhase);
    if(c.phase==='dawn'){
      const wholeDawn=4*DAY_SECONDS/24;
      const caught=c.weatherId==='mist'?2.4:c.weatherId==='rain'?3:.8;
      island.dew=Math.min(VOLCANIC_WATER.netCapacity,island.dew+caught*seconds/wholeDawn);
    }
    for(const [slot,p] of island.plots.entries()){
      forCareInterval(farm,'island/island/'+slot,p.fruitId,island.elapsed,seconds,(dt,care)=>grow(p,c,dt,care),{varietyId:p.varietyId});
    }
    island.elapsed+=seconds;
  }
}

function stageOf(p) {
  if(!p.fruitId)return 'empty';
  if(p.maturity<.3)return 'sprout';
  if(p.maturity<1)return 'leaf';
  if(p.ripeness<.22)return 'bloom';
  return p.ripeness<1?'fruit':'ripe';
}
function token(p) {return `${p.revision}/${p.fruitId}/${p.varietyId}/${stageOf(p)}`;}

export function volcanicPhase(plot){
  const stage=stageOf(plot);
  return {stage,stageName:stages[stage]};
}
export function getVolcanicPlots(island,farm) {
  advanceVolcanicGarden(island,farm);
  return island.plots.map(p=>{
    const v=p.fruitId?VOLCANIC_FRUITS[p.fruitId].varieties[p.varietyId]:null,phase=volcanicPhase(p);
    return {...p,...phase,quantity:v?.quantity??0,coins:v?v.quantity*v.unitValue:0,
      canWater:island.tank>0&&p.moisture<VOLCANIC_WATER.irrigation,canHarvest:phase.stage==='ripe',replaceToken:p.fruitId?token(p):null};
  });
}

function onIsland(island,farm) {
  if(farm.regionId!=='coast')island.visiting=false;
  return island.visiting===true;
}
const inland=()=>result(false,'파도곶 배를 타고 검은모래섬에 건너가 주세요.');

export function enterVolcanicGarden(island,farm) {
  if(farm.regionId!=='coast')return inland();
  if(island.visiting)return result(false,'이미 검은모래섬에 도착했어요.');
  advanceVolcanicGarden(island,farm);island.visiting=true;
  const first=!island.visited;
  if(first){island.visited=true;island.tank=3;island.saplings=stocks(()=>1);}
  return result(true,first?'검은모래섬에 도착했어요. 품종별 모종 네 포기와 물 세 바가지를 받았어요.':'검은모래섬에 도착했어요.',{first});
}
export function leaveVolcanicGarden(island,farm) {
  if(!onIsland(island,farm))return inland();
  advanceVolcanicGarden(island,farm);island.visiting=false;
  return result(true,'배를 타고 파도곶 정원으로 돌아왔어요.');
}

export function collectVolcanicDew(island,farm) {
  if(!onIsland(island,farm))return inland();
  advanceVolcanicGarden(island,farm);
  const {tank,capacity,collectable:water}=volcanicWaterSupply(island);
  if(tank===capacity)return result(false,'물통이 가득 찼어요. 먼저 돌담 구덩이에 물을 주세요.');
  if(water<1)return result(false,'안개 그물에 물 한 바가지가 모이면 받을 수 있어요.');
  island.dew=Math.max(0,island.dew-water);island.tank+=water;
  return result(true,'안개 그물에서 물 '+water+'바가지를 물통에 옮겼어요.',{water});
}

function site(island,farm,index) {
  if(!onIsland(island,farm)||!validIndex(index))return null;
  advanceVolcanicGarden(island,farm);
  const p=island.plots[index];
  return count(p.revision+1)?p:null;
}
const missing=()=>result(false,'섬에 도착한 뒤 돌담 구덩이를 골라 주세요.');

export function waterVolcanicPlot(island,farm,index,expectedRevision) {
  const p=site(island,farm,index);
  if(!p)return missing();
  if(expectedRevision!==undefined&&p.revision!==expectedRevision)return result(false,'구덩이 상태가 바뀌었어요. 다시 확인해 주세요.');
  if(island.tank<1)return result(false,'물통이 비었어요. 안개 그물에서 물을 받아 주세요.');
  if(p.moisture>=VOLCANIC_WATER.irrigation)return result(false,'돌담 안쪽의 흙이 아직 촉촉해요.');
  noteNativeWater(farm,'island/island/'+index,p.moisture,Math.min(1,p.moisture+VOLCANIC_WATER.irrigation));
  island.tank--;p.moisture=Math.min(1,p.moisture+VOLCANIC_WATER.irrigation);p.revision++;
  return result(true,'돌담 구덩이에 물 한 바가지를 천천히 부었어요.');
}

export function plantVolcanicFruit(island,farm,index,fruitId,varietyId='standard',replaceToken=null) {
  const p=site(island,farm,index);
  if(!p)return missing();
  if(!known(VOLCANIC_FRUITS,fruitId)||!known(VOLCANIC_FRUITS[fruitId].varieties,varietyId))return result(false,'심을 과종과 품종을 골라 주세요.');
  if(p.fruitId===fruitId&&p.varietyId===varietyId)return result(false,'이미 이 품종이 자라고 있어요.');
  if(!island.saplings[fruitId][varietyId])return result(false,'보관 중인 모종이 없어요.');
  if(p.fruitId){
    const current=VOLCANIC_FRUITS[p.fruitId].varieties[p.varietyId];
    if(replaceToken!==token(p))return result(false,current.name+' 모종을 회수하면 다시 어릴 때부터 자랍니다. 교체할까요?',{needsConfirmation:true,replaceToken:token(p)});
    if(!count(island.saplings[p.fruitId][p.varietyId]+1))return result(false,'회수할 모종을 보관할 자리가 없어요.');
    island.saplings[p.fruitId][p.varietyId]++;
  }else if(replaceToken!==null)return result(false,'교체할 포기가 바뀌었어요. 다시 확인해 주세요.');
  island.saplings[fruitId][varietyId]--;
  p.fruitId=fruitId;p.varietyId=varietyId;p.maturity=.14;p.ripeness=0;p.revision++;
  forgetCareOccupant(farm,'island/island/'+index,p);
  return result(true,VOLCANIC_FRUITS[fruitId].varieties[varietyId].name+' 모종을 돌담 안에 심었어요.');
}

export function harvestVolcanicFruit(island,farm,index,expectedRevision,basket) {
  const p=site(island,farm,index);
  if(!p)return missing();
  if(expectedRevision!==undefined&&p.revision!==expectedRevision)return result(false,'구덩이 상태가 바뀌었어요. 다시 확인해 주세요.');
  if(!p.fruitId||p.ripeness<1)return result(false,'열매가 충분히 익으면 딸 수 있어요.');
  const {fruitId,varietyId}=p,v=VOLCANIC_FRUITS[fruitId].varieties[varietyId],quantity=v.quantity;
  if(!count(island.harvests[fruitId][varietyId]+quantity))return result(false,'동전과 수확 기록을 확인해 주세요.');
  const payout=receiveProduce(basket,farm,fruitId,varietyId,quantity,v.unitValue);
  if(!payout)return result(false,'바구니와 지갑의 보관 수량을 확인해 주세요.');
  const careHarvest=noteCareHarvest(farm,'island/island/'+index,fruitId,quantity,{varietyId,moisture:p.moisture});
  island.harvests[fruitId][varietyId]+=quantity;p.ripeness=0;p.revision++;
  return result(true,v.name+' '+quantity+'개를 땄어요.'+payoutNote(payout),{fruitId,varietyId,quantity,...payout,...(careHarvest?{careHarvest}:{})});
}

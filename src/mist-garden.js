import {MIST_DRAINS,mistWaterloggingRate,mistRootFactor,mistCanopyWater} from './mist-roots.js';
import {getMistConditions,mistClimate} from './excursion-weather.js';
export {getMistConditions} from './excursion-weather.js';
import {receiveProduce,payoutNote} from './produce-payout.js';
import {DAY_SECONDS,START_SECONDS} from './farm.js';
import {YEAR_DAYS} from './seasons.js';
import {forCareInterval,forgetCareOccupant,noteCareHarvest,noteNativeCanopy} from './plant-care-state.js';

export const MIST_CROPS={
  taro:{id:'taro',name:'토란',english:'Taro',description:'큰 잎이 밝은 반그늘을 좋아해요. 두둑을 촉촉하게 두면 알토란이 굵어져요.',varieties:{
    standard:{id:'standard',name:'우산잎토란',english:'Parasol Taro',growSeconds:245,quantity:3,unitValue:4},
    early:{id:'early',name:'첫이슬토란',english:'First Dew Taro',growSeconds:167,quantity:2,unitValue:4}}},
  ginger:{id:'ginger',name:'생강',english:'Ginger',description:'햇살이 강할 때는 갈대발을 펼치고, 물이 고이면 배수로를 열어 주세요.',varieties:{
    standard:{id:'standard',name:'호박빛생강',english:'Amber Ginger',growSeconds:266,quantity:3,unitValue:5},
    early:{id:'early',name:'새벽향생강',english:'Dawn Ginger',growSeconds:186,quantity:2,unitValue:5}}},
};
export {MIST_DRAINS} from './mist-roots.js';
const stages={empty:'빈 두둑',sprout:'뿌리 싹',leaf:'잎이 펴지는 중',bulking:'땅속줄기가 굵어지는 중',ripe:'수확 가능'};
const yearSeconds=YEAR_DAYS*DAY_SECONDS, opaque=new WeakMap();
const clamp=x=>Math.max(0,Math.min(1,x));
const count=x=>Number.isSafeInteger(x)&&x>=0;
const validTime=x=>count(x)&&Number.isSafeInteger(x+START_SECONDS);
const unit=x=>Number.isFinite(x)&&x>=0&&x<=1;
const known=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
const result=(ok,message,extra={})=>({ok,message,...extra});
const inventory=()=>({taro:{standard:0,early:0},ginger:{standard:0,early:0}});
const validStocks=s=>Object.keys(MIST_CROPS).every(c=>['standard','early'].every(v=>count(s?.[c]?.[v])));
const validPlot=p=>p&&count(p.revision)&&unit(p.growth)&&unit(p.moisture)&&unit(p.waterlogging)&&typeof p.shade==='boolean'&&
  (p.cropId===null?p.varietyId==='standard'&&p.growth===0:known(MIST_CROPS,p.cropId)&&known(MIST_CROPS[p.cropId].varieties,p.varietyId));

function fresh(elapsed){
  return {version:1,elapsed,visited:false,visiting:false,revision:0,drain:'hold',seeds:inventory(),harvests:inventory(),
    plots:[.70,.63,.57].map(moisture=>({cropId:null,varietyId:'standard',growth:0,moisture,waterlogging:0,shade:false,revision:0}))};
}
export function restoreMistGarden(raw,farm){
  const elapsed=validTime(farm?.elapsed)?farm.elapsed:0;
  if(raw==null)return fresh(elapsed);
  const valid=raw.version===1&&validTime(raw.elapsed)&&raw.elapsed<=elapsed&&typeof raw.visited==='boolean'&&typeof raw.visiting==='boolean'&&
    (!raw.visiting||raw.visited)&&count(raw.revision)&&known(MIST_DRAINS,raw.drain)&&validStocks(raw.seeds)&&validStocks(raw.harvests)&&
    Array.isArray(raw.plots)&&raw.plots.length===3&&raw.plots.every(validPlot);
  if(!valid){const state=fresh(elapsed);Object.defineProperty(state,'readOnly',{value:true});opaque.set(state,structuredClone(raw));return state;}
  const state=structuredClone(raw);
  advanceMistGarden(state,farm);
  return state;
}
export function serializeMistGarden(state){return opaque.has(state)?structuredClone(opaque.get(state)):state;}

function moistureRate(p,drain,c,care){
  // The woven mat intercepts heavy rain and slows daytime evaporation.
  const drainage=drain==='soft-drain'?.00165:0,canopy=mistCanopyWater(p.shade);
  if(c.weatherId==='rain'||c.weatherId==='mist')return canopy[c.weatherId]*care.rain-drainage;
  const loss=(c.weatherId==='cloudy'?.0017:.0042)*(c.phase==='day'?1:c.phase==='dawn'?.48:c.phase==='dusk'?.59:.40);
  return -loss*canopy.drying*care.evaporation-drainage;
}
function grow(p,drain,c,seconds,care){
  const rate=moistureRate(p,drain,c,care)+care.infiltration,taro=p.cropId==='taro',duration=MIST_CROPS[p.cropId]?.varieties[p.varietyId].growSeconds;
  const strong=c.phase==='day'&&c.weatherId==='clear';
  const light=strong?(p.shade?1.11:taro?.77:.62):p.shade&&c.weatherId==='rain'?.88:1;
  const pace=mistClimate[c.seasonId].tempo*light*(c.phase==='night'?.78:1)*care.growth;
  // The game clock uses whole seconds. The same ticks run during a walk, a night in the cottage, or a long absence.
  for(let i=0;i<seconds;i++){
    if(drain==='soft-drain'&&rate>0){
      // A shallow open furrow sheds overflow while leaving damp soil around the rhizomes.
      p.moisture=p.moisture>.84?Math.max(.84,p.moisture-.0033):Math.min(.84,p.moisture+rate);
    }else p.moisture=clamp(p.moisture+rate);
    p.waterlogging=clamp(p.waterlogging+mistWaterloggingRate(p.moisture,p.shade,drain));
    if(!duration||p.growth===1)continue;
    const w=p.moisture;
    const moisture=taro?(.08+.92*clamp((w-.12)/.52)):(.1+.9*clamp((w-.11)/.34))*(1-.47*clamp((w-.72)/.25));
    const roots=mistRootFactor(p.cropId,p.waterlogging);
    p.growth=clamp(p.growth+pace*moisture*roots/duration);
  }
}

export function advanceMistGarden(state,farm){
  if(!state||state.readOnly||!validTime(farm?.elapsed))return;
  if(farm.regionId!=='meadow')state.visiting=false;
  if(!state.visited){state.elapsed=Math.max(state.elapsed,farm.elapsed);return;}
  let previousBoundary=null;
  while(state.elapsed<farm.elapsed){
    const left=farm.elapsed-state.elapsed;
    // Weather repeats after 32 days. Skip only full cycles from identical soil and root state at the same season/time.
    if(left>=yearSeconds*2&&(state.elapsed+START_SECONDS)%yearSeconds===0&&state.plots.every(p=>!p.cropId||p.growth===1)){
      const signature=state.plots.map(p=>[p.moisture,p.waterlogging].join('/')).join(',');
      if(signature===previousBoundary){state.elapsed+=Math.floor(left/yearSeconds)*yearSeconds;continue;}
      previousBoundary=signature;
    }
    const c=getMistConditions(state),dt=Math.min(left,c.secondsToPhase);
    for(const [slot,p] of state.plots.entries()){
      forCareInterval(farm,'mist/mist/'+slot,p.cropId,state.elapsed,dt,(seconds,care)=>grow(p,state.drain,c,seconds,care),{varietyId:p.varietyId,covered:p.shade});
    }
    state.elapsed+=dt;
  }
}
const readonly=()=>result(false,'이 비안개숲 기록은 원본 그대로 보관하고 있어요.');
const away=()=>result(false,'이슬골 샘가 모종원에서 비안개숲으로 들어가 주세요.');
const changed=()=>result(false,'두둑의 상태가 바뀌었어요. 현재 상태를 확인해 주세요.');
function onsite(state,farm){advanceMistGarden(state,farm);return !state.readOnly&&state.visiting&&farm.regionId==='meadow';}
export function enterMistGarden(state,farm){
  if(state.readOnly)return readonly();
  if(farm.regionId!=='meadow')return away();
  advanceMistGarden(state,farm);
  if(state.visiting)return result(false,'이미 비안개숲 안에 있어요.');
  const first=!state.visited;
  if(first){for(const row of Object.values(state.seeds)){row.standard=1;row.early=1;}state.visited=true;}
  state.visiting=true;
  return result(true,first?'비안개숲에 도착했어요. 네 품종의 씨뿌리를 하나씩 받았어요.':'샘길을 따라 비안개숲으로 들어왔어요.',{first});
}
export function leaveMistGarden(state,farm){
  if(!onsite(state,farm))return away();
  state.visiting=false;
  return result(true,'샘길을 따라 이슬골 모종원으로 돌아왔어요.');
}
function plotFor(state,farm,i,revision){
  if(!onsite(state,farm)||!Number.isInteger(i)||i<0||i>=3)return null;
  const p=state.plots[i];
  return p.revision===revision&&count(p.revision+1)?p:null;
}
export function setMistDrain(state,farm,drain,revision){
  if(!onsite(state,farm))return away();
  if(revision!==state.revision||!count(revision+1)||!known(MIST_DRAINS,drain))return changed();
  if(state.drain===drain)return result(false,'이미 선택한 물길이에요.');
  state.drain=drain;state.revision++;
  return result(true,'세 두둑의 물길을 ‘'+MIST_DRAINS[drain]+'’로 바꿨어요.');
}
export function setMistShade(state,farm,i,shade,revision){
  const p=plotFor(state,farm,i,revision);
  if(!p||typeof shade!=='boolean')return changed();
  if(p.shade===shade)return result(false,shade?'이미 갈대발이 펼쳐져 있어요.':'이미 갈대발이 걷혀 있어요.');
  noteNativeCanopy(farm,'mist/mist/'+i,p.moisture,{covered:p.shade});
  p.shade=shade;p.revision++;
  return result(true,shade?'갈대발을 펼쳤어요. 한낮의 볕과 빗줄기가 한결 부드러워져요.':'갈대발을 걷었어요. 두둑 사이로 비와 바람이 들어와요.');
}
export function plantMistRoot(state,farm,i,cropId,varietyId,revision){
  const p=plotFor(state,farm,i,revision);
  if(!p)return changed();
  if(!known(MIST_CROPS,cropId)||!known(MIST_CROPS[cropId].varieties,varietyId))return result(false,'심을 씨뿌리의 품종을 골라 주세요.');
  if(p.cropId)return result(false,'이 두둑에는 이미 포기가 자라고 있어요.');
  if(state.seeds[cropId][varietyId]<1)return result(false,'이 품종의 씨뿌리가 없어요.');
  state.seeds[cropId][varietyId]--;p.cropId=cropId;p.varietyId=varietyId;p.growth=0;p.revision++;
  return result(true,MIST_CROPS[cropId].varieties[varietyId].name+' 씨뿌리를 두둑에 심었어요.');
}
export function harvestMistRoot(state,farm,i,revision,basket){
  const p=plotFor(state,farm,i,revision);
  if(!p)return changed();
  if(!p.cropId||p.growth!==1)return result(false,'땅속줄기가 굵어지면 포기를 캘 수 있어요.');
  const {cropId,varietyId}=p,v=MIST_CROPS[cropId].varieties[varietyId],quantity=v.quantity;
  if(!count(state.harvests[cropId][varietyId]+quantity)||!count(state.seeds[cropId][varietyId]+1))return changed();
  const payout=receiveProduce(basket,farm,cropId,varietyId,quantity,v.unitValue);
  if(!payout)return result(false,'바구니와 지갑의 보관 수량을 확인해 주세요.');
  const careHarvest=noteCareHarvest(farm,'mist/mist/'+i,cropId,quantity,{varietyId,moisture:p.moisture,covered:p.shade});
  state.harvests[cropId][varietyId]+=quantity;state.seeds[cropId][varietyId]++;
  p.cropId=null;p.varietyId='standard';p.growth=0;p.revision++;
  forgetCareOccupant(farm,'mist/mist/'+i,p);
  return result(true,v.name+' '+quantity+'개를 캤어요.'+payoutNote(payout)+' · 씨뿌리 +1',{cropId,varietyId,quantity,...payout,...(careHarvest?{careHarvest}:{})});
}
export function getMistPlots(state,farm){
  advanceMistGarden(state,farm);
  return state.plots.map((p,index)=>{
    const stage=!p.cropId?'empty':p.growth<.22?'sprout':p.growth<.61?'leaf':p.growth<1?'bulking':'ripe';
    const v=MIST_CROPS[p.cropId]?.varieties[p.varietyId];
    return {...p,index,stage,stageName:stages[stage],canHarvest:stage==='ripe'&&!state.readOnly,quantity:v?.quantity??0,coins:v?v.quantity*v.unitValue:0};
  });
}

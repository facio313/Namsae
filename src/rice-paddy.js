import {PADDY_WATER,PADDY_HEADING_GROWTH as headingGrowth} from './rice-water-rules.js';
export {PADDY_WATER} from './rice-water-rules.js';
import {receiveProduce,payoutNote} from './produce-payout.js';
import { DAY_SECONDS, START_SECONDS, getConditions } from './farm.js';
import { YEAR_DAYS } from './seasons.js';
import {PADDY_PLOTS,RICE_HILLS} from './rice-paddy-layout.js';
import {forSharedSoilInterval} from './shared-soil-clock.js';
import {forCareInterval,forgetCareOccupant,noteCareHarvest} from './plant-care-state.js';

export const RICE_VARIETIES = {
  yeoul: {id:'yeoul', name:'여울벼', english:'Stream Rice', vegetativeSeconds:85, ripeningSeconds:60, coins:8},
  noeul: {id:'noeul', name:'노을찰벼', english:'Sunset Glutinous Rice', vegetativeSeconds:128, ripeningSeconds:91, coins:13},
};
export const PADDY_GATES = {fill:'받기', hold:'가두기', drain:'빼기'};
export const PADDY_ANNEX_PRICE=40;
const opaque=new WeakMap();

const initialWater = [.42,.18];
const landPhases=['available','owned','ready'];
const stageNames = {empty:'모내기 전', seedling:'어린 모', tillering:'포기가 늘어나는 중', heading:'이삭 패는 중', ripening:'낟알 여무는 중', ripe:'벼 베기 가능'};
const atmosphere = {clear:-.0019, cloudy:-.0011, mist:-.0004, rain:.0062, snow:.0016};
const seasons = {
  spring:{evaporation:1,leaf:1,grain:1}, summer:{evaporation:1.27,leaf:1.2,grain:1.08},
  autumn:{evaporation:.82,leaf:.88,grain:1.16}, winter:{evaporation:.53,leaf:.36,grain:.52},
};
const yearSeconds = YEAR_DAYS * DAY_SECONDS;
const known = (table,id) => typeof id==='string' && Object.hasOwn(table,id);
const count = n => Number.isSafeInteger(n) && n>=0;
const clock = n => count(n) && Number.isSafeInteger(n + START_SECONDS);
const unit = n => Number.isFinite(n) && n>=0 && n<=1;
const clamp = (x,low,high) => Math.min(high,Math.max(low,x));
const result = (ok,message,info={}) => ({ok,message,...info});
const entries = make => Object.fromEntries(Object.keys(RICE_VARIETIES).map(id=>[id,make(id)]));

const plantings=Object.fromEntries(Object.keys(RICE_VARIETIES).map(varietyId=>[
  varietyId,Array(RICE_HILLS).fill({cropId:'rice',varietyId}),
]));
const bareRoots=Array(RICE_HILLS).fill(null);
function meanGrowth(hills){
  if(hills.every(v=>v===1))return 1;
  return Math.min(1-Number.EPSILON,hills.reduce((total,v)=>total+v,0)/hills.length);
}
function readPlot(raw,index) {
  const planted=known(RICE_VARIETIES,raw?.varietyId) && unit(raw.growth);
  const hills=planted&&Array.isArray(raw.hills)&&raw.hills.length===RICE_HILLS&&Array.from(raw.hills).every(unit)
    ?raw.hills.slice():null;
  return {
    ...(hills?{hills}:{}),
    varietyId:planted?raw.varietyId:null,
    growth:hills?meanGrowth(hills):planted?raw.growth:0,
    stubble:!planted&&raw?.stubble===true,
    strawBundles:count(raw?.strawBundles)?raw.strawBundles:0,
    gate:known(PADDY_GATES,raw?.gate)?raw.gate:'hold',
    water:unit(raw?.water)?raw.water:initialWater[index]??0,
    revision:count(raw?.revision)?raw.revision:0,
  };
}

function savedPlot(p){
  if(!p||!unit(p.water)||!known(PADDY_GATES,p.gate)||!unit(p.growth)||!count(p.revision)||!count(p.strawBundles)||typeof p.stubble!=='boolean')return false;
  if(p.varietyId===null)return p.growth===0&&p.hills===undefined;
  return known(RICE_VARIETIES,p.varietyId)&&!p.stubble&&
    (p.hills===undefined||Array.isArray(p.hills)&&p.hills.length===RICE_HILLS&&Array.from(p.hills).every(unit));
}
export function restorePaddy(raw,farm) {
  const current=clock(farm?.elapsed)?farm.elapsed:0;
  const old=raw?.version===undefined||raw.version===1;
  const phase=old?'available':raw.annex?.phase;
  const usable=old||raw.version===2&&landPhases.includes(phase)&&raw.annex.revision===landPhases.indexOf(phase)&&clock(raw.elapsed)&&raw.elapsed<=current&&
    Array.isArray(raw.plots)&&raw.plots.length===(phase==='ready'?3:2)&&
    Object.keys(RICE_VARIETIES).every(id=>count(raw.seeds?.[id])&&count(raw.harvests?.[id]))&&
    Array.from(raw.plots).every(savedPlot);
  const paddy={
    version:2, elapsed:clock(raw?.elapsed)?Math.min(raw.elapsed,current):current,
    annex:{phase:usable?phase:'locked',revision:usable&&!old?raw.annex.revision:0},
    seeds:entries(id=>count(raw?.seeds?.[id])?raw.seeds[id]:Number(raw==null)),
    harvests:entries(id=>count(raw?.harvests?.[id])?raw.harvests[id]:0),
    plots:usable?Array.from({length:phase==='ready'?3:2},(_,index)=>readPlot(raw?.plots?.[index],index)):[],
  };
  if(!usable){opaque.set(paddy,structuredClone(raw));return paddy;}
  advancePaddy(paddy,farm);
  return paddy;
}
export function serializePaddy(paddy){return opaque.has(paddy)?structuredClone(opaque.get(paddy)):paddy;}
export function readablePaddy(paddy){return !!paddy&&(paddy.version===1||paddy.version===2&&landPhases.includes(paddy.annex?.phase));}

export function workPaddyLand(paddy,farm,action,revision){
  const land=paddy.annex;
  if(farm.regionId!=='meadow'||land.phase==='locked'||!count(revision)||revision!==land.revision||!count(revision+1))return stale();
  if(action==='buy'){
    if(land.phase!=='available')return result(false,'이미 매입한 곁논 터예요.');
    if(!count(farm.coins)||farm.coins<PADDY_ANNEX_PRICE)return result(false,'곁논 터를 사려면 40동전이 필요해요.');
    farm.coins-=PADDY_ANNEX_PRICE;land.phase='owned';land.revision++;
    return result(true,'동쪽 곁논 터를 샀어요. 말뚝 안쪽 바닥을 고르고 낮은 둑을 만들 수 있어요.');
  }
  if(action!=='prepare'||land.phase!=='owned')return result(false,'매입한 곁논 터에서 바닥을 한 번 고를 수 있어요.');
  advancePaddy(paddy,farm);
  paddy.plots.push(readPlot(null,2));land.phase='ready';land.revision++;
  return result(true,'논바닥이 고르게 펴지고 둑이 생겼어요. 수문을 받기로 열고 모낼 물을 대세요.');
}

// Water changes linearly within a weather day. Thresholds are strictly between
// 0 and 1, so saturation never changes the time when a threshold is crossed.
function waterWindow(water,rate,seconds,threshold,above) {
  const crossing=clamp((threshold-water)/rate,0,seconds);
  return above===(rate>0)?[crossing,seconds]:[0,crossing];
}

function developHill(growth,variety,climate,water,rate,seconds,factor) {
  if(growth===1)return growth;
  let headedAt=0;
  if(growth<headingGrowth){
    const [first,last]=waterWindow(water,rate,seconds,PADDY_WATER.vegetative,true);
    const leafRate=headingGrowth*climate.leaf*factor/variety.vegetativeSeconds;
    const need=(headingGrowth-growth)/leafRate;
    if(last-first+1e-10<need)return growth+leafRate*(last-first);
    growth=headingGrowth;
    headedAt=first+need;
  }
  const [first,last]=waterWindow(water,rate,seconds,PADDY_WATER.ripening,false);
  const drySeconds=Math.max(0,last-Math.max(first,headedAt));
  const gain=drySeconds*(1-headingGrowth)*climate.grain*factor/variety.ripeningSeconds;
  return growth+gain>=1-1e-12?1:growth+gain;
}

function develop(plot,conditions,seconds,legacy,rates,evaporation,rain) {
  const climate=seasons[conditions.seasonId],weather=atmosphere[conditions.weatherId];
  const gateRate=plot.gate==='fill'?.024:plot.gate==='drain'?-.030:0;
  const rate=gateRate+weather*(weather<0?climate.evaporation*legacy.evaporation*evaporation:legacy.rain*rain);
  const water=plot.water;
  plot.water=clamp(water+rate*seconds,0,1);
  if(!plot.varietyId||plot.growth===1)return;
  const variety=RICE_VARIETIES[plot.varietyId];
  if(!rates&&!plot.hills){
    plot.growth=developHill(plot.growth,variety,climate,water,rate,seconds,legacy.growth);
    return;
  }
  const hills=plot.hills??=Array(RICE_HILLS).fill(plot.growth);
  for(let hill=0;hill<hills.length;hill++){
    hills[hill]=developHill(hills[hill],variety,climate,water,rate,seconds,legacy.growth*(rates?.[hill]??1));
  }
  plot.growth=meanGrowth(hills);
}

function advanceTo(paddy,target,farm) {
  while(paddy.elapsed<target){
    const length=Math.min(target-paddy.elapsed,DAY_SECONDS-(paddy.elapsed+START_SECONDS)%DAY_SECONDS);
    const conditions=getConditions(paddy,'meadow');
    for(const [slot,plot] of paddy.plots.entries()){
      const terrace='rice/meadow/'+slot;
      let cursor=paddy.elapsed;
      // Historic terrace treatments affect the whole plot. New treatments
      // affect one hill's growth and its share of the common flooded surface.
      forCareInterval(farm,terrace,'rice',cursor,length,(dt,legacy)=>{
        forSharedSoilInterval(farm,terrace+'/',plantings[plot.varietyId]??bareRoots,cursor,dt,
          (span,rates,evaporation,_infiltration,rain)=>develop(plot,conditions,span,legacy,rates,evaporation,rain));
        cursor+=dt;
      },{varietyId:plot.varietyId});
    }
    paddy.elapsed+=length;
  }
}

/** Catch up to the existing farm clock. Repeated calls for the same second are inert. */
export function advancePaddy(paddy,farm) {
  const target=farm?.elapsed;
  if(!clock(target)||target<=paddy.elapsed||paddy.annex?.phase==='locked')return;
  while(target-paddy.elapsed>=2*yearSeconds){
    const before=paddy.plots.map(plot=>[plot.water,plot.growth]);
    advanceTo(paddy,paddy.elapsed+yearSeconds,farm);
    // An untouched gate repeats its hydrology every weather year. Mature grain,
    // permanently flooded ears, and continuously dry seedlings can all wait.
    if(paddy.plots.every((p,i)=>p.water===before[i][0]&&p.growth===before[i][1])){
      paddy.elapsed+=Math.floor((target-paddy.elapsed)/yearSeconds)*yearSeconds;
      break;
    }
  }
  advanceTo(paddy,target,farm);
}

function stageOf(plot) {
  if(!plot.varietyId)return 'empty';
  if(plot.growth<.24)return 'seedling';
  if(plot.growth<headingGrowth)return 'tillering';
  if(plot.growth<.72)return 'heading';
  return plot.growth<1?'ripening':'ripe';
}

export function ricePhase(plot){
  const stage=stageOf(plot);
  return {stage,stageName:stageNames[stage]};
}

function advice(plot,stage) {
  if(stage==='empty')return plot.water>=PADDY_WATER.plant?'논물이 충분해요. 모낼 품종을 고르세요.':'수문을 열고 물을 30% 이상 받아 모낼 자리를 만드세요.';
  if(stage==='ripe')return '고개 숙인 이삭을 베어 씨나락을 갈무리하세요.';
  if(plot.hills&&plot.hills.some(g=>g>=headingGrowth)&&plot.hills.some(g=>g<headingGrowth)){
    const count=plot.hills.filter(g=>g<headingGrowth).length;
    return '아직 이삭이 패지 않은 '+count+'포기를 위해 수위를 35% 이상 유지해 주세요. 모두 이삭이 패면 논물을 빼세요.';
  }
  if(plot.growth<headingGrowth)return plot.water<PADDY_WATER.vegetative?'어린 벼가 기다려요. 수문을 열어 논물을 35% 이상 받으세요.':'물이 찬 논에서 벼가 포기를 늘리고 있어요.';
  return plot.water>PADDY_WATER.ripening?'이삭이 팼어요. 수문을 빼기로 돌려 물을 30% 이하로 낮추세요.':'이삭에 낟알이 차고 있어요. 논물을 30% 이하로 유지하세요.';
}

export function getPaddyPlots(paddy,farm,regionId=farm.regionId) {
  advancePaddy(paddy,farm);
  if(regionId!=='meadow')return [];
  return paddy.plots.map(plot=>{
    const stage=stageOf(plot);
    return {...plot,strawBundles:plot.strawBundles??0,stage,stageName:stageNames[stage],advice:advice(plot,stage),canPlant:stage==='empty'&&plot.water>=PADDY_WATER.plant,canHarvest:stage==='ripe'};
  });
}

function actionPlot(paddy,farm,index,expectedRevision) {
  if(farm.regionId!=='meadow'||!Number.isInteger(index)||index<0||index>=paddy.plots.length)return null;
  advancePaddy(paddy,farm);
  const plot=paddy.plots[index];
  if(expectedRevision!==undefined&&expectedRevision!==plot.revision)return null;
  return Number.isSafeInteger(plot.revision+1)?plot:null;
}
const stale=()=>result(false,'이슬골 다랑논에서 현재 상태를 다시 확인해 주세요.');

export function setPaddyGate(paddy,farm,index,gate,expectedRevision) {
  const plot=actionPlot(paddy,farm,index,expectedRevision);
  if(!plot)return stale();
  if(!known(PADDY_GATES,gate))return result(false,'수문을 어떻게 움직일지 골라 주세요.');
  if(plot.gate===gate)return result(false,'이미 선택한 수문 상태예요.');
  plot.gate=gate;plot.revision++;
  return result(true,PADDY_PLOTS[index].name+' 수문을 '+PADDY_GATES[gate]+'로 맞췄어요.');
}

export function plantRice(paddy,farm,index,varietyId,expectedRevision) {
  const plot=actionPlot(paddy,farm,index,expectedRevision);
  if(!plot)return stale();
  if(!known(RICE_VARIETIES,varietyId))return result(false,'모낼 벼 품종을 골라 주세요.');
  if(plot.varietyId)return result(false,'이 논에서는 이미 벼가 자라고 있어요.');
  if(plot.water<PADDY_WATER.plant)return result(false,'모내기 전에 논물을 30% 이상 받아 주세요.');
  if(!paddy.seeds[varietyId])return result(false,'이 품종의 씨나락이 더 필요해요.');
  paddy.seeds[varietyId]--;plot.varietyId=varietyId;plot.growth=0;plot.stubble=false;plot.revision++;
  return result(true,PADDY_PLOTS[index].name+'에 '+RICE_VARIETIES[varietyId].name+' 모를 심었어요.');
}

export function harvestRice(paddy,farm,index,expectedRevision,basket) {
  const plot=actionPlot(paddy,farm,index,expectedRevision);
  if(!plot)return stale();
  if(!plot.varietyId||plot.growth<1)return result(false,'낟알이 다 여물면 벼를 벨 수 있어요.');
  const varietyId=plot.varietyId,variety=RICE_VARIETIES[varietyId],seeds=2;
  const straw=plot.strawBundles===undefined?0:plot.strawBundles;
  if(!count(straw)||!count(straw+1))return result(false,'논둑에 쌓인 볏짚을 먼저 거두어 주세요.');
  if(!count(paddy.seeds[varietyId]+seeds)||!count(paddy.harvests[varietyId]+1))return result(false,'보관 중인 씨나락과 동전 수량을 확인해 주세요.');
  const payout=receiveProduce(basket,farm,'rice',varietyId,1,variety.coins);
  if(!payout)return result(false,'바구니와 지갑의 보관 수량을 확인해 주세요.');
  const terrace='rice/meadow/'+index;
  const careHarvest=noteCareHarvest(farm,terrace,'rice',1,{varietyId,moisture:plot.water});
  paddy.seeds[varietyId]+=seeds;paddy.harvests[varietyId]++;
  delete plot.hills;
  plot.varietyId=null;plot.growth=0;plot.stubble=true;plot.strawBundles=straw+1;plot.revision++;
  forgetCareOccupant(farm,'rice/meadow/'+index,plot);
  return result(true,variety.name+' 수확'+payoutNote(payout)+' · 씨나락 +'+seeds+' · 논둑에 볏짚 한 단을 놓았어요.',{varietyId,...payout,seeds,strawBundles:1,...(careHarvest?{careHarvest}:{})});
}

export function collectPaddyStraw(paddy,farm,field,index,expectedRevision){
  if(!count(expectedRevision))return stale();
  const plot=actionPlot(paddy,farm,index,expectedRevision);
  if(!plot)return stale();
  const bundles=plot.strawBundles,mulch=field?.supplies?.mulch;
  if(!count(bundles)||!bundles)return result(false,'이 논둑에 거둘 볏짚이 없어요.');
  if(!count(mulch)||!count(mulch+bundles))return result(false,'보관 중인 짚 덮개 수량을 확인해 주세요.');
  field.supplies.mulch+=bundles;plot.strawBundles=0;plot.revision++;
  return result(true,'볏짚 '+bundles+'단을 거두었어요. 텃밭에 덮을 짚 덮개 '+bundles+'개를 보관했어요.',{strawBundles:bundles,mulch:bundles});
}

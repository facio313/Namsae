import {hasSurfaceInflow} from './plant-care-water.js';
import {rootFlowAt} from './plant-care-flow.js';
import {careIdeal} from './plant-care-catalog.js';
import {ROOT_WATER_ML,planForRootWater,wateringAdvice} from './watering-dose.js';
import {receiveProduce,payoutNote} from './produce-payout.js';
import {DAY_SECONDS,START_SECONDS,REGIONS} from './farm.js';
import {CASE_PHASE_SECONDS,caseLidClimate,caseWindowClimate,caseDryingRatio,caseOriginGrowth} from './travel-case-climate.js';
import {VOLCANIC_FRUITS} from './volcanic-garden.js';
import {MIST_CROPS} from './mist-garden.js';
import {forCareInterval,forgetCareOccupant,moveCareLeaf,noteCareHarvest,noteNativeWater,noteNativeCanopy} from './plant-care-state.js';

const preferences={
  cactus:{origin:'island',ideal:.35,width:.55,leafDays:.90,fruitDays:.70},
  grape:{origin:'island',ideal:.52,width:.54,leafDays:1.12,fruitDays:.86},
  taro:{origin:'mist',ideal:.80,width:.64,leafDays:1.04,fruitDays:.75},
  ginger:{origin:'mist',ideal:.66,width:.57,leafDays:1.15,fruitDays:.88},
};
export const TRAVEL_CROPS=Object.fromEntries(Object.entries(preferences).map(([id,rules])=>{
  const source=(rules.origin==='island'?VOLCANIC_FRUITS:MIST_CROPS)[id];
  const varieties=Object.fromEntries(Object.entries(source.varieties).map(([id,v])=>[id,
    {id,name:v.name,english:v.english,quantity:id==='early'?1:2,unitValue:v.unitValue}]));
  return [id,{...rules,id,name:source.name,english:source.english,varieties}];
}));
const regions=Object.keys(REGIONS), known=(table,key)=>typeof key==='string'&&Object.hasOwn(table,key);
const count=n=>Number.isSafeInteger(n)&&n>=0;
const clock=n=>count(n)&&Number.isSafeInteger(n+START_SECONDS);
const unit=n=>Number.isFinite(n)&&n>=0&&n<=1;
const clamp=n=>Math.max(0,Math.min(1,n));
const reply=(ok,message,data={})=>({ok,message,...data});
const opaque=new WeakMap();
const phaseName={empty:'빈 유리 상자',sprout:'어린 포기',leaf:'잎이 퍼지는 중',bloom:'꽃 피는 중',fruit:'열매가 굵어지는 중',bulking:'땅속줄기가 굵어지는 중',ripe:'수확 가능'};
const regionsOf=make=>Object.fromEntries(regions.map(id=>[id,make(id)]));
const newLedger=()=>Object.fromEntries(Object.keys(TRAVEL_CROPS).map(id=>[id,{standard:0,early:0}]));
function fresh(elapsed){
  return {version:1,elapsed,revision:0,hand:null,cases:regionsOf(()=>({lid:'open',moisture:.46,plant:null})),harvests:regionsOf(newLedger)};
}

export function restoreTravelPlants(raw,farm){
  const elapsed=clock(farm?.elapsed)?farm.elapsed:0;
  if(raw==null)return fresh(elapsed);
  const ids=new Set();
  function validPlant(p){
    if(p===null)return true;
    if(!p||!known(TRAVEL_CROPS,p.cropId))return false;
    const crop=TRAVEL_CROPS[p.cropId];
    if(crop.origin!==p.origin||!known(crop.varieties,p.varietyId)||!unit(p.maturity)||!unit(p.ripeness)||
        !count(p.harvests)||(p.maturity<1&&(p.ripeness>0||p.harvests>0))||
        !count(p.id)||p.id<1||p.id>raw.revision||ids.has(p.id))return false;
    ids.add(p.id);return true;
  }
  const valid=raw.version===1&&clock(raw.elapsed)&&raw.elapsed<=elapsed&&count(raw.revision)&&validPlant(raw.hand)&&
    regions.every(id=>{
      const box=raw.cases?.[id],ledger=raw.harvests?.[id];
      return box&&['open','closed'].includes(box.lid)&&unit(box.moisture)&&validPlant(box.plant)&&
        Object.keys(TRAVEL_CROPS).every(c=>['standard','early'].every(v=>count(ledger?.[c]?.[v])));
    });
  if(!valid){const g=fresh(elapsed);Object.defineProperty(g,'readOnly',{value:true});opaque.set(g,structuredClone(raw));return g;}
  const g=structuredClone(raw);advanceTravelPlants(g,farm);return g;
}
export function serializeTravelPlants(g){return opaque.has(g)?structuredClone(opaque.get(g)):g;}

function growCase(box,conditions,seconds,care){
  // Indoor soil never receives a direct rain shower. Humid air at the window slows evaporation.
  const closed=box.lid==='closed',lid=caseLidClimate(closed),air=(1+(conditions.temperature-18)*.023)*(1.22-conditions.humidity*.0053);
  const loss=lid.drying*air*care.evaporation-care.infiltration,plant=box.plant,climate=TRAVEL_CROPS[plant?.cropId];
  const humid=plant?.origin==='mist',early=plant?.varietyId==='early';
  const vent=caseOriginGrowth(plant?.origin,closed);
  const warm=clamp((conditions.temperature+lid.warming-4)/19)*.75+.25;
  const light=conditions.hour<6||conditions.hour>=18?.70:conditions.weatherId==='clear'?1.09:conditions.weatherId==='rain'?.82:.99;
  const speed=early?.75:1,leafTime=climate?climate.leafDays*DAY_SECONDS*speed:0,fruitTime=climate?climate.fruitDays*DAY_SECONDS*speed:0;
  for(let i=0;i<seconds&&(box.moisture>0||loss<0);i++){
    box.moisture=clamp(box.moisture-loss);
    if(!plant||plant.ripeness===1||box.moisture<=.075)continue;
    const wet=clamp((box.moisture-.075)/(humid?.24:.12));
    const affinity=1-.76*Math.min(1,Math.abs(box.moisture-climate.ideal)/climate.width);
    let energy=wet*affinity*vent*warm*light*care.growth;
    if(plant.maturity<1){
      const need=(1-plant.maturity)*leafTime;
      if(energy<need){plant.maturity+=energy/leafTime;continue;}
      plant.maturity=1;energy-=need;
    }
    plant.ripeness=Math.min(1,plant.ripeness+energy/fruitTime);
  }
}

function advanceCase(box,farm,regionId,from,to){
  const key='case/'+regionId,p=box.plant;
  let cursor=from;
  while(cursor<to&&(box.moisture>0||hasSurfaceInflow(farm,key,cursor))){
    const within=(cursor+START_SECONDS)%CASE_PHASE_SECONDS,seconds=Math.min(to-cursor,CASE_PHASE_SECONDS-within);
    // Each six-hour window has one local climate sample, regardless of frame rate, travel, or sleep.
    const conditions=caseWindowClimate(regionId,cursor);
    forCareInterval(farm,key,p?.cropId,cursor,seconds,(dt,care)=>growCase(box,conditions,dt,care),
      {varietyId:p?.varietyId,identity:p?.id,covered:box.lid==='closed'});
    cursor+=seconds;
  }
}
export function advanceTravelPlants(g,farm){
  if(!g||g.readOnly||!clock(farm?.elapsed)||farm.elapsed<=g.elapsed)return;
  for(const id of regions)advanceCase(g.cases[id],farm,id,g.elapsed,farm.elapsed);
  g.elapsed=farm.elapsed;
}
export function caseWateringPlan(farm,regionId,box){
  const plant=box?.plant,crop=TRAVEL_CROPS[plant?.cropId];
  if(!crop)return null;
  const flow=rootFlowAt(farm.plantCare?.soils?.['case/'+regionId],farm.elapsed);
  const range=careIdeal('moisture',plant.cropId,plant.varietyId,plant.maturity);
  return planForRootWater(box,ROOT_WATER_ML.case,flow.pending,flow.duration,()=>{
    const projected={...box,plant:{...plant}};
    advanceCase(projected,farm,regionId,farm.elapsed,farm.elapsed+Math.ceil(flow.duration));
    return projected.moisture;
  },range,crop.ideal);
}
export function caseManualWaterMl(box){
  return box.moisture>=.88?0:Math.round(Math.min(.55,1-box.moisture)*ROOT_WATER_ML.case);
}
function stageOf(p){
  if(!p)return 'empty';
  if(p.maturity<.27)return 'sprout';
  if(p.maturity<1)return 'leaf';
  if(p.ripeness===1)return 'ripe';
  if(p.origin==='mist')return 'bulking';
  return p.ripeness<.30?'bloom':'fruit';
}
export function readTravelCaseCare(box,elapsed,regionId){
  const plant=box?.plant,crop=TRAVEL_CROPS[plant?.cropId];
  if(!crop)return null;
  const stage=stageOf(plant),closed=box.lid==='closed',air=caseWindowClimate(regionId,elapsed);
  return {stage,stageName:phaseName[stage],origin:crop.origin,originLabel:crop.origin==='mist'?'비안개숲':'검은모래섬',
    optimalMoisture:crop.ideal*100,lid:box.lid,preferredLid:crop.origin==='mist'?'closed':'open',harvests:plant.harvests,
    window:{hour:air.hour,minute:air.minute,temperature:air.temperature,humidity:air.humidity},
    lidDrying:caseDryingRatio(closed)*100,lidGrowth:caseOriginGrowth(crop.origin,closed)*100};
}
export function getTravelCase(g,farm,regionId=farm?.regionId){
  if(!known(REGIONS,regionId))return null;
  advanceTravelPlants(g,farm);
  const b=g.cases[regionId],p=b.plant,stage=stageOf(p),v=TRAVEL_CROPS[p?.cropId]?.varieties[p.varietyId];
  return {regionId,lid:b.lid,moisture:b.moisture,plant:p?{...p,stage}:null,stage,stageName:phaseName[stage],
    quantity:v?.quantity??0,coins:v?v.unitValue*v.quantity:0,revision:g.revision};
}
function sourceAt(context,kind){
  const island=kind==='island',s=island?context.volcanicGarden:context.mistGarden,region=island?'coast':'meadow';
  return context.farm.regionId===region&&s?.visited&&s.visiting===true&&!s.readOnly?{stock:island?s.saplings:s.seeds,harvests:s.harvests}:null;
}
const stale=()=>reply(false,'여행 식물 상자의 현재 상태를 다시 확인해 주세요.');
function take(g,context,cmd,kind){
  const crop=known(TRAVEL_CROPS,cmd.cropId)?TRAVEL_CROPS[cmd.cropId]:null,src=sourceAt(context,kind);
  if(!src||!crop||crop.origin!==kind||!known(crop.varieties,cmd.varietyId))return reply(false,'원산지에서 가져갈 품종을 골라 주세요.');
  if(g.hand)return reply(false,'들고 있는 포기를 먼저 오두막에 심거나 원산지에 돌려주세요.');
  const id=crop.id,v=cmd.varietyId,stock=src.stock?.[id],history=src.harvests?.[id]?.[v];
  if(!count(history)||!history)return reply(false,'원산지에서 이 품종을 먼저 수확해 보세요.');
  if(!count(stock?.[v])||stock[v]<1)return reply(false,kind==='island'?'이 품종의 모종이 없어요. 돌담밭의 포기를 다른 모종으로 교체하면 기존 모종을 회수해요.':'수확하며 남긴 이 품종의 씨뿌리가 필요해요.');
  stock[v]--;g.hand={id:g.revision+1,origin:kind,cropId:id,varietyId:v,maturity:0,ripeness:0,harvests:0};
  forgetCareOccupant(context.farm,'carry/travel');
  return reply(true,crop.varieties[v].name+' 한 포기를 여행 화분에 담았어요.');
}
function giveBack(g,context,kind){
  const p=g.hand,src=sourceAt(context,kind);
  if(!src||!p||p.origin!==kind)return reply(false,'여행 화분을 들고 이 품종의 원산지로 돌아와 주세요.');
  const stock=src.stock?.[p.cropId];
  if(!count(stock?.[p.varietyId])||!count(stock[p.varietyId]+1))return stale();
  stock[p.varietyId]++;g.hand=null;
  forgetCareOccupant(context.farm,'carry/travel');
  return reply(true,TRAVEL_CROPS[p.cropId].varieties[p.varietyId].name+'을 원산지의 '+(kind==='island'?'모종':'씨뿌리')+' 한 몫으로 돌려놓았어요.');
}
function cottageWork(g,farm,id,cmd,basket){
  const box=g.cases[id],p=box.plant;
  switch(cmd.kind){
    case 'plant':
      if(!g.hand||p)return reply(false,'빈 유리 상자와 여행 화분에 담은 포기가 필요해요.');
      box.plant=g.hand;g.hand=null;
      moveCareLeaf(farm,'carry/travel','case/'+id,box.plant,{targetIdentity:box.plant.id});
      return reply(true,'여행 화분에서 꺼내 유리 상자 흙에 심었어요.');
    case 'lift':
      if(!p||g.hand)return reply(false,'빈 여행 화분을 들고 옮길 포기를 골라 주세요.');
      g.hand=p;box.plant=null;moveCareLeaf(farm,'case/'+id,'carry/travel',p,{sourceIdentity:p.id,moisture:box.moisture,covered:box.lid==='closed'});
      return reply(true,'뿌리와 자라던 부분을 함께 여행 화분으로 옮겼어요.');
    case 'lid':
      if(!['open','closed'].includes(cmd.lid)||box.lid===cmd.lid)return reply(false,'현재와 다른 뚜껑 상태를 골라 주세요.');
      noteNativeCanopy(farm,'case/'+id,box.moisture,{covered:box.lid==='closed'});
      box.lid=cmd.lid;return reply(true,cmd.lid==='closed'?'뚜껑을 닫아 습기를 머금게 했어요.':'뚜껑을 열어 바람이 통하게 했어요.');
    case 'water':{
      const plan=cmd.recommended?caseWateringPlan(farm,id,box):null;
      if(cmd.recommended&&!plan)return reply(false,'옮겨 심은 포기의 뿌리 수분을 먼저 확인해 주세요.');
      const before=box.moisture,ml=plan?plan.recommendedMl:caseManualWaterMl(box);
      if(!ml)return reply(false,plan?wateringAdvice(plan):'유리 상자 속 흙에 아직 물기가 충분해요.',{appliedMl:0});
      const after=Math.min(1,before+(plan?ml/ROOT_WATER_ML.case:.55));
      noteNativeWater(farm,'case/'+id,before,after,{covered:box.lid==='closed'});
      box.moisture=after;
      return reply(true,'유리상자 뿌리에 물 '+ml.toLocaleString('ko-KR')+' mL · 수분 '+Math.round(before*100)+'% → '+Math.round(after*100)+'%',
        {appliedMl:ml,beforeMoisture:before,afterMoisture:after});
    }
    case 'harvest':{
      if(!p||p.ripeness<1)return reply(false,'충분히 여물면 어미 포기를 남겨 두고 수확할 수 있어요.');
      const v=TRAVEL_CROPS[p.cropId].varieties[p.varietyId],quantity=v.quantity,ledger=g.harvests[id][p.cropId];
      if(!count(ledger[p.varietyId]+quantity)||!count(p.harvests+1))return stale();
      const payout=receiveProduce(basket,farm,p.cropId,p.varietyId,quantity,v.unitValue);
      if(!payout)return reply(false,'바구니와 지갑의 보관 수량을 확인해 주세요.');
      const careHarvest=noteCareHarvest(farm,'case/'+id,p.cropId,quantity,{varietyId:p.varietyId,moisture:box.moisture,covered:box.lid==='closed',identity:p.id});
      ledger[p.varietyId]+=quantity;p.harvests++;p.ripeness=0;
      return reply(true,v.name+' '+quantity+'개를 거뒀어요. 남겨둔 어미 포기에서 다시 자랍니다.'+payoutNote(payout),{cropId:p.cropId,varietyId:p.varietyId,quantity,...payout,...(careHarvest?{careHarvest}:{})});
    }
    default:return stale();
  }
}
export function travelPlantWork(g,context,cmd,revision){
  const {farm,site}=context??{};
  if(!g||g.readOnly||!clock(farm?.elapsed)||farm.elapsed<g.elapsed||!cmd||!known(REGIONS,site?.regionId)||site.regionId!==farm.regionId||revision!==g.revision||!count(g.revision+1))return stale();
  advanceTravelPlants(g,farm);
  let res;
  if(site.kind==='island'||site.kind==='mist'){
    if(cmd.kind==='take')res=take(g,context,cmd,site.kind);
    else if(cmd.kind==='return')res=giveBack(g,context,site.kind);
    else return reply(false,'원산지에서는 가져가거나 돌려놓을 수 있어요.');
  }else if(site.kind==='cottage'&&!context.mistGarden?.visiting&&!context.volcanicGarden?.visiting){
    res=cottageWork(g,farm,farm.regionId,cmd,context.basket);
  }else return reply(false,'지금 있는 오두막의 유리 상자에서 돌볼 수 있어요.');
  if(res.ok)g.revision++;return res;
}

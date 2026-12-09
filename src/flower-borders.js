import { CROPS, DAY_SECONDS, GREENHOUSE_CLIMATE, REGIONS, SOIL_RULES, advanceFarm, getConditions, harvest } from './farm.js';
import { YEAR_DAYS } from './seasons.js';
import {BORDER_CROWNS} from './border-layout.js';
import {BORDER_POLLINATED_CROPS} from './harvest-bonuses.js';
import {forSharedSoilInterval} from './shared-soil-clock.js';
import {forgetCareOccupant} from './plant-care-state.js';
import {hasSurfaceInflow} from './plant-care-water.js';
import {sharedWateringPlan,waterSharedRoot} from './shared-watering.js';
import {ROOT_WATER_ML} from './watering-dose.js';

export const BORDER_FLOWERS = {
  daisy:{id:'daisy',name:'구절초',english:'Gujeolcho',regionId:'meadow',habitatId:'springNursery',price:3,bloomSeasons:['spring','autumn'],peakSeason:'autumn',growSeconds:156},
  pink:{id:'pink',name:'갯패랭이',english:'Coastal pink',regionId:'coast',habitatId:'tidePool',price:4,bloomSeasons:['spring','summer'],peakSeason:'summer',growSeconds:142},
  gentian:{id:'gentian',name:'용담',english:'Gentian',regionId:'highland',habitatId:'alpineTerrace',price:5,bloomSeasons:['summer','autumn'],peakSeason:'autumn',growSeconds:174},
};

const rootSpecies=Object.fromEntries(Object.keys(BORDER_FLOWERS).map(cropId=>[
  cropId,Array(BORDER_CROWNS).fill({cropId,varietyId:'standard'}),
]));
const crownMean=crowns=>crowns.every(v=>v===1)?1:Math.min(1-Number.EPSILON,crowns.reduce((sum,v)=>sum+v,0)/BORDER_CROWNS);
export const POLLINATION_SECONDS = 8;
const stages = {sprout:'어린 모종',leaf:'잎이 자라는 중',bud:'꽃봉오리',bloom:'개화',dormant:'겨울 휴면'};
const waterRates = {clear:-.0034,cloudy:-.0021,mist:-.00085,rain:.012,snow:.003};
const pollinatedCrops = new Set(BORDER_POLLINATED_CROPS);
const own = (table,key) => typeof key==='string' && Object.hasOwn(table,key);
const validCount = v => Number.isSafeInteger(v) && v>=0;
const unit = v => Number.isFinite(v) && v>=0 && v<=1;
const validBed = b => Number.isInteger(b) && b>=0 && b<4;
const validCell = c => Number.isInteger(c) && c>=0 && c<6;
const byRegion = make => Object.fromEntries(Object.keys(REGIONS).map(id=>[id,make(id)]));
const bySpecies = make => Object.fromEntries(Object.keys(BORDER_FLOWERS).map(id=>[id,make(id)]));
const beds = make => Array.from({length:4},(_,b)=>make(b));
const cells = make => Array.from({length:6},(_,c)=>make(c));
const result = (ok,message,extra={}) => ({ok,message,...extra});
const initialClock=getConditions({elapsed:0},'meadow');
const offset=(initialClock.hour*60+initialClock.minute)*DAY_SECONDS/1440;
const roundoff=1e-9;

function readFlower(value) {
  if (!value || !own(BORDER_FLOWERS,value.flowerId) || !unit(value.growth) || !unit(value.moisture)) return null;
  const crowns=Array.isArray(value.crowns)&&value.crowns.length===BORDER_CROWNS&&Array.from(value.crowns).every(unit)?value.crowns.slice():null;
  return {flowerId:value.flowerId,growth:crowns?crownMean(crowns):value.growth,moisture:value.moisture,...(crowns?{crowns}:{})};
}
function samePlant(mark,cell) {
  return mark && cell && mark.cropId===cell.cropId && mark.varietyId===cell.varietyId && cell.growth+roundoff>=mark.lastGrowth;
}
function readMark(mark,cell) {
  if (!mark || !pollinatedCrops.has(mark.cropId) || !unit(mark.lastGrowth) || !Number.isFinite(mark.seconds) ||
      mark.seconds<=0 || mark.seconds>POLLINATION_SECONDS || !samePlant(mark,cell)) return null;
  return {cropId:mark.cropId,varietyId:mark.varietyId,lastGrowth:mark.lastGrowth,seconds:mark.seconds};
}
export function restoreBorders(raw,farm) {
  const state={
    version:1,elapsed:validCount(raw?.elapsed)?Math.min(farm.elapsed,raw.elapsed):farm.elapsed,
    purchaseRevision:validCount(raw?.purchaseRevision)?raw.purchaseRevision:0,
    discovered:bySpecies(id=>raw?.discovered?.[id]===true),
    seedlings:bySpecies(id=>validCount(raw?.seedlings?.[id])?raw.seedlings[id]:0),
    gardens:byRegion(id=>beds(b=>readFlower(raw?.gardens?.[id]?.[b]))),
    visits:byRegion(id=>beds(b=>cells(c=>readMark(raw?.visits?.[id]?.[b]?.[c],farm.regions[id].beds[b][c])))),
    bonusHarvests:byRegion(id=>Object.fromEntries([...pollinatedCrops].map(crop=>[crop,validCount(raw?.bonusHarvests?.[id]?.[crop])?raw.bonusHarvests[id][crop]:0]))),
  };
  advanceFlowers(state,farm);
  return state;
}

function stageOf(flower,weather,growth=flower.growth,moisture=flower.moisture) {
  if(weather.seasonId==='winter')return 'dormant';
  if(growth<.30)return 'sprout';
  if(growth<.72)return 'leaf';
  if(growth<1 || moisture<.20 || !BORDER_FLOWERS[flower.flowerId].bloomSeasons.includes(weather.seasonId))return 'bud';
  return 'bloom';
}

function growFlower(flower,regionId,weather,seconds,rates,evaporation,infiltration,rain,sheltered) {
  let rate=sheltered?-GREENHOUSE_CLIMATE.evaporation:waterRates[weather.weatherId];
  if(!sheltered&&rate<0&&weather.seasonId==='summer')rate*=1.18;
  if(!sheltered&&rate<0&&weather.seasonId==='winter')rate*=.65;
  rate=rate*(rate<0?evaporation:rain)+infiltration;
  const before=flower.moisture,limit=rate>0?1:0;
  const changing=rate===0?seconds:Math.min(seconds,(limit-before)/rate);
  const end=changing<seconds?limit:Math.max(0,Math.min(1,before+changing*rate));
  flower.moisture=end;
  if(flower.growth===1 || weather.seasonId==='winter')return;
  const species=BORDER_FLOWERS[flower.flowerId];
  const moistTime=changing*(before+end)/2+(seconds-changing)*end;
  const native=species.regionId===regionId?1.2:.85,season=weather.seasonId===species.peakSeason?1.14:1;
  const gain=(seconds*.21+moistTime*.79)*native*season/species.growSeconds;
  if(!rates&&!flower.crowns){flower.growth=Math.min(1,flower.growth+gain);return;}
  const crowns=flower.crowns??=Array(BORDER_CROWNS).fill(flower.growth);
  for(let i=0;i<crowns.length;i++)crowns[i]=Math.min(1,crowns[i]+gain*(rates?.[i]??1));
  flower.growth=crownMean(crowns);
}

export function advanceFlowers(state,farm) {
  const toElapsed=farm.elapsed;
  if(state.elapsed>=toElapsed)return;
  const planted=Object.entries(state.gardens).filter(([,garden])=>garden.some(Boolean));
  if(!planted.length){state.elapsed=toElapsed;return;}
  const year=YEAR_DAYS*DAY_SECONDS;
  while(state.elapsed<toElapsed){
    const remaining=toElapsed-state.elapsed;
    if(remaining>=2*year && planted.every(([,garden])=>garden.every(f=>!f||f.growth===1))){
      // After a full retained year, soaking rain determines every current soil
      // level. Mature perennials open or rest according to current conditions.
      state.elapsed+=(Math.floor(remaining/year)-1)*year;continue;
    }
    const span=Math.min(remaining,DAY_SECONDS-(state.elapsed+offset)%DAY_SECONDS);
    for(const [id,garden] of planted){
      const conditions=getConditions(state,id);
      for(const [bed,flower] of garden.entries()){
        if(!flower)continue;
        const sheltered=farm.regions[id].greenhouseBed===bed;
        forSharedSoilInterval(farm,'border/'+id+'/'+bed+'/',rootSpecies[flower.flowerId],state.elapsed,span,
          (dt,rates,evaporation,infiltration,rain)=>growFlower(flower,id,conditions,dt,rates,evaporation,infiltration,rain,sheltered));
      }
    }
    state.elapsed+=span;
  }
}

export function getPollination(state,farm,b,c,regionId=farm.regionId) {
  let seconds=0;
  if(own(REGIONS,regionId)&&validBed(b)&&validCell(c)){
    const mark=state.visits[regionId][b][c];
    if(samePlant(mark,farm.regions[regionId].beds[b][c]))seconds=mark.seconds;
  }
  return {seconds,target:POLLINATION_SECONDS,ready:seconds>=POLLINATION_SECONDS};
}

const pollinatorWeather=c=>c.hour>=7&&c.hour<18&&['clear','cloudy'].includes(c.weatherId);
function bloomingCrowns(flower,conditions,moisture=flower.moisture){
  if(!flower.crowns)return stageOf(flower,conditions,flower.growth,moisture)==='bloom'?BORDER_CROWNS:0;
  return flower.crowns.reduce((n,g)=>n+Number(stageOf(flower,conditions,g,moisture)==='bloom'),0);
}
export function readBorderPollination(state,farm,id,bed,crown,water){
  const flower=state?.gardens?.[id]?.[bed];
  if(!flower||!Number.isInteger(crown)||crown<0||crown>=BORDER_CROWNS)return null;
  const moisture=unit(water)?water:flower.moisture;
  const climate=getConditions(farm,id),stage=stageOf(flower,climate,flower.crowns?.[crown]??flower.growth,moisture);
  const bloomingCount=bloomingCrowns(flower,climate,moisture),flying=pollinatorWeather(climate);
  const targets=farm.regions[id].beds[bed].flatMap((plant,cell)=>pollinatedCrops.has(plant.cropId)?
    [{cell,cropId:plant.cropId,varietyId:plant.varietyId,growth:plant.growth,...getPollination(state,farm,bed,cell,id)}]:[]);
  const visiting=flying&&bloomingCount>0&&targets.some(t=>!t.ready&&t.growth>=.15&&t.growth<.95&&
    farm.regions[id].beds[bed][t.cell].moisture>SOIL_RULES.minGrowingMoisture);
  return {stage,stageName:stages[stage],blooming:stage==='bloom',bloomingCount,total:BORDER_CROWNS,targets,flying,visiting};
}

export function getBorders(state,farm,regionId=farm.regionId) {
  advanceFlowers(state,farm);
  if(!own(REGIONS,regionId))return [];
  const conditions=getConditions(farm,regionId);
  return state.gardens[regionId].map((flower,b)=>{
    if(!flower)return null;
    const crownStages=flower.crowns?.map(g=>stageOf(flower,conditions,g));
    const stage=crownStages?.includes('bloom')?'bloom':stageOf(flower,conditions);
    const pollinatedCells=[];
    for(let c=0;c<6;c++)if(getPollination(state,farm,b,c,regionId).ready)pollinatedCells.push(c);
    return {...flower,...(crownStages?{crownStages}:{}),stage,stageName:stages[stage],pollinatedCells};
  });
}

function growingFruit(state,farm) {
  const candidates=[];
  for(const [id,garden] of Object.entries(state.gardens)){
    for(const [b,flower] of garden.entries()){
      if(!flower)continue;
      const region=farm.regions[id];
      for(const [c,cell] of region.beds[b].entries()){
        const marks=state.visits[id][b];
        if(marks[c]&&!samePlant(marks[c],cell))marks[c]=null;
        if(!pollinatedCrops.has(cell.cropId) || cell.growth>=.95 || marks[c]?.seconds>=POLLINATION_SECONDS)continue;
        // A dry roofed bed can start growing again as surface water reaches the roots.
        if(region.greenhouseBed===b && cell.moisture<=SOIL_RULES.minGrowingMoisture &&
            !hasSurfaceInflow(farm,'bed/'+id+'/'+b+'/'+c,farm.elapsed))continue;
        candidates.push({id,flower,cell,marks,c,from:cell.growth,moisture:cell.moisture});
      }
    }
  }
  return candidates;
}

/** Advances the canonical farm clock exactly once and observes actual fruit growth.
 * Short one-second samples are needed only while a fruit crop can still receive pollen.
 * Other intervals, including long absences, use the farm's ordinary bulk advancement. */
export function advanceFarmWithBorders(state,farm,seconds) {
  if(!Number.isFinite(seconds)||seconds<=0)return;
  const ticks=Math.floor(farm.fraction+seconds+roundoff);
  if(!Number.isSafeInteger(farm.elapsed+offset+ticks))return;
  advanceFlowers(state,farm);
  if(!ticks){advanceFarm(farm,seconds);return;}
  let remaining=seconds;
  while(remaining>0){
    const candidates=growingFruit(state,farm);
    if(!candidates.length || remaining+farm.fraction+roundoff<1){
      advanceFarm(farm,remaining);advanceFlowers(state,farm);return;
    }
    const chunk=Math.min(remaining,1-farm.fraction);
    const before=farm.elapsed, weather={};
    for(const row of candidates){
      const conditions=weather[row.id]??=getConditions(farm,row.id);
      row.visiting=pollinatorWeather(conditions)?bloomingCrowns(row.flower,conditions)/BORDER_CROWNS:0;
    }
    advanceFarm(farm,chunk);
    advanceFlowers(state,farm);
    if(farm.elapsed>before){
      for(const {cell,marks,c,from,moisture,visiting} of candidates){
        if(!visiting || cell.growth<=from)continue;
        // Credit the part of this growth step in the crop's flowering window.
        const overlap=Math.min(.95,cell.growth)-Math.max(.15,from);
        if(overlap<=0)continue;
        const mark=marks[c]??={cropId:cell.cropId,varietyId:cell.varietyId,lastGrowth:from,seconds:0};
        const cutoff=SOIL_RULES.minGrowingMoisture,wetStart=moisture>cutoff,wetEnd=cell.moisture>cutoff;
        const wet=wetStart===wetEnd?1:(Math.max(moisture,cell.moisture)-cutoff)/Math.abs(cell.moisture-moisture);
        mark.seconds=Math.min(POLLINATION_SECONDS,mark.seconds+visiting*wet*overlap/(cell.growth-from));
        mark.lastGrowth=cell.growth;
      }
    }
    remaining-=chunk;
  }
}

export function discoverBorderFlower(state,farm,habitatId) {
  const species=Object.values(BORDER_FLOWERS).find(f=>f.habitatId===habitatId && f.regionId===farm.regionId);
  if(!species)return result(false,'이 정원의 야생화 나눔터를 찾아가 보세요.');
  if(state.discovered[species.id])return result(false,'이 꽃은 이미 꽃 수첩에 등록했어요.');
  state.discovered[species.id]=true;state.seedlings[species.id]++;
  return result(true,'꽃 수첩에 '+species.name+' 이름을 적고 모종 한 포기를 받았어요.');
}
export function buyBorderSeedling(state,farm,flowerId,expectedRevision=state.purchaseRevision) {
  if(!own(BORDER_FLOWERS,flowerId)||!state.discovered[flowerId])return result(false,'현지 나눔터에서 이 꽃을 먼저 발견해 주세요.');
  if(expectedRevision!==state.purchaseRevision)return result(false,'모종 수량이 바뀌었어요. 다시 확인해 주세요.');
  const flower=BORDER_FLOWERS[flowerId];
  if(farm.coins<flower.price)return result(false,'꽃모종을 살 동전이 부족해요.');
  farm.coins-=flower.price;state.seedlings[flowerId]++;state.purchaseRevision++;
  return result(true,flower.name+' 모종 한 포기를 받았어요.');
}
export function plantBorder(state,farm,b,flowerId) {
  advanceFlowers(state,farm);
  if(!validBed(b)||!own(BORDER_FLOWERS,flowerId)||!state.discovered[flowerId])return result(false,'발견한 꽃과 재배상자를 골라 주세요.');
  const current=state.gardens[farm.regionId][b],species=BORDER_FLOWERS[flowerId];
  if(current?.flowerId===flowerId)return result(false,'이 꽃이 이미 가장자리에서 자라고 있어요.');
  if(state.seedlings[flowerId]<=0)return result(false,'심을 꽃모종이 필요해요.');
  state.seedlings[flowerId]--;
  if(current){
    state.seedlings[current.flowerId]++;
    forgetCareOccupant(farm,'border/'+farm.regionId+'/'+b,current);
  }
  state.gardens[farm.regionId][b]={flowerId,growth:.24,moisture:.68};
  const moved=current?' 기존 화단의 '+BORDER_FLOWERS[current.flowerId].name+' 모종은 회수했어요.':'';
  return result(true,(b+1)+'번 재배상자 가장자리에 '+species.name+' 모종을 심었어요.'+moved);
}
export function borderWateringPlan(state,farm,regionId,b){
  const flower=state.gardens[regionId]?.[b];
  if(!flower)return null;
  return sharedWateringPlan(farm,'border/'+regionId+'/'+b+'/',flower,rootSpecies[flower.flowerId],ROOT_WATER_ML.border,seconds=>{
    const flowers=Array(b+1).fill(null);flowers[b]=structuredClone(flower);
    const copy={elapsed:state.elapsed,gardens:{[regionId]:flowers}};
    advanceFlowers(copy,{...farm,elapsed:farm.elapsed+seconds});
    return flowers[b].moisture;
  });
}
export function waterBorder(state,farm,b,recommended=false) {
  advanceFlowers(state,farm);
  const f=validBed(b)&&state.gardens[farm.regionId][b];
  if(!f)return result(false,'물을 줄 화단이 없어요.');
  if(f.moisture>=.98)return result(false,'화단의 흙이 이미 촉촉해요.');
  return waterSharedRoot(farm,'border/'+farm.regionId+'/'+b+'/',f,BORDER_CROWNS,
    borderWateringPlan(state,farm,farm.regionId,b),recommended,{bottom:false});
}
export function liftBorder(state,farm,b) {
  advanceFlowers(state,farm);
  const f=validBed(b)&&state.gardens[farm.regionId][b];
  if(!f)return result(false,'옮길 꽃이 없어요.');
  state.seedlings[f.flowerId]++;state.gardens[farm.regionId][b]=null;
  forgetCareOccupant(farm,'border/'+farm.regionId+'/'+b,f);
  return result(true,'화단에서 '+BORDER_FLOWERS[f.flowerId].name+' 모종 한 포기를 회수했어요.');
}

export function pollinatedHarvest(state,farm,b,c){
  const cropId=farm.regions[farm.regionId]?.beds[b]?.[c]?.cropId;
  return pollinatedCrops.has(cropId)&&getPollination(state,farm,b,c).ready;
}
export function harvestWithBorder(state,farm,b,c) {
  const cell=validBed(b)&&validCell(c)?farm.regions[farm.regionId].beds[b][c]:null;
  const cropId=cell?.cropId, varietyId=cell?.varietyId;
  const bonus=pollinatedHarvest(state,farm,b,c);
  const base=harvest(farm,b,c,bonus);
  if(!base.ok)return base;
  state.visits[farm.regionId][b][c]=null;
  const bonusCoins=bonus?CROPS[cropId].varieties[varietyId].value:0;
  if(bonus){farm.coins+=bonusCoins;state.bonusHarvests[farm.regionId][cropId]++;}
  const message=base.message+(bonus?' · 꽃가루받이 덤열매 1개 · 동전 +'+bonusCoins:'');
  return result(true,message,{...base,message,cropId,quantity:base.quantity+Number(bonus),coins:base.coins+bonusCoins,bonusFruit:Number(bonus),bonusCoins});
}

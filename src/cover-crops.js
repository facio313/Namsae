import {DAY_SECONDS,REGIONS,SOIL_RULES,START_SECONDS,getConditions} from './farm.js';
import {coverReservoirFlow} from './plant-care-flow.js';
import {ROOT_WATER_ML,planForRootWater,projectedArrival,wateringAdvice} from './watering-dose.js';
import {coverPlantCount} from './cover-layout.js';
import {forSharedSoilInterval} from './shared-soil-clock.js';
import {forgetCareOccupant,noteNativeWater,transferCoverSoil} from './plant-care-state.js';
import {getSeason,YEAR_DAYS} from './seasons.js';

export const COVER_SPECIES={
  clover:{id:'clover',name:'토끼풀',regionId:'meadow',description:'이슬골의 봄·가을에 잎이 잘 퍼져요. 흙이 마르기 전에 물을 주세요.',
    growSeconds:90,seasonRate:{spring:1.24,summer:.80,autumn:1.17,winter:.25}},
  rye:{id:'rye',name:'호밀',regionId:'highland',description:'구름재의 서늘한 날에 줄기가 잘 서요. 겨울 눈 밑에서도 천천히 자랍니다.',
    growSeconds:105,seasonRate:{spring:1.12,summer:.73,autumn:1.20,winter:.64}},
  buckwheat:{id:'buckwheat',name:'메밀',regionId:'coast',description:'파도곶의 따뜻한 여름에 빠르게 자라요. 구름재의 겨울에는 봄을 기다립니다.',
    growSeconds:81,seasonRate:{spring:.91,summer:1.30,autumn:1.03,winter:.17}},
};

const dryLimit=.18,standing=.65,year=YEAR_DAYS*DAY_SECONDS;
const waterRates={clear:-.0019,cloudy:-.00095,mist:.00045,rain:.007,snow:.0022};
const light={clear:1,cloudy:.95,mist:.85,rain:.89,snow:.73};
const known=(table,id)=>typeof id==='string'&&Object.hasOwn(table,id);
const count=n=>Number.isSafeInteger(n)&&n>=0;
const clock=n=>count(n)&&Number.isSafeInteger(n+START_SECONDS);
const unit=n=>Number.isFinite(n)&&n>=0&&n<=1;
const validBed=b=>Number.isInteger(b)&&b>=0&&b<4;
const clamp=n=>Math.min(1,Math.max(0,n));
const reply=(ok,message,extra={})=>({ok,message,...extra});
const blank=(bed,revision=0)=>({bed,species:null,stage:'empty',growth:0,moisture:.55,revision});
const live=row=>Boolean(row?.species&&row.stage!=='stubble');
const growthStage=growth=>growth>=1?'ripe':growth>=standing?'stand':growth>=.25?'leaf':'sprout';

const means=tufts=>tufts.every(g=>g===1)?1:Math.min(1-Number.EPSILON,tufts.reduce((sum,g)=>sum+g,0)/tufts.length);
const plantings=new WeakMap();
function roots(row){
  let old=plantings.get(row);
  if(old?.species!==row.species||old.revision!==row.plantedRevision){
    const plant={cropId:row.species,varietyId:'standard',plantedDay:row.plantedRevision};
    old={species:row.species,revision:row.plantedRevision,items:Array(coverPlantCount(row.species)).fill(plant)};
    plantings.set(row,old);
  }
  return old.items;
}
function forgetStand(farm,regionId,row){
  forgetCareOccupant(farm,'cover/'+regionId+'/'+row.bed,row);
  delete row.tufts;delete row.plantedRevision;
}

function occupied(farm,regionId,bed){
  const garden=farm.regions[regionId];
  return garden.greenhouseBed===bed||garden.beds[bed].some(cell=>cell.cropId);
}

function meanMoisture(farm,regionId,bed){
  const cells=farm.regions[regionId].beds[bed];
  if(cells.every(cell=>cell.moisture===cells[0].moisture))return cells[0].moisture;
  return cells.reduce((total,cell)=>total+cell.moisture,0)/cells.length;
}

function readRow(raw,bed){
  const row=blank(bed,count(raw?.revision)?raw.revision:0);
  if(!known(COVER_SPECIES,raw?.species)||!unit(raw.growth)||!unit(raw.moisture))return row;
  const stubble=raw.stage==='stubble'&&raw.growth===0;
  const tufts=!stubble&&Array.isArray(raw.tufts)&&raw.tufts.length===coverPlantCount(raw.species)&&raw.tufts.every(unit)?raw.tufts.slice():null;
  const growth=tufts?means(tufts):raw.growth;
  return {...row,species:raw.species,growth,moisture:raw.moisture,stage:stubble?'stubble':growthStage(growth),
    ...(tufts?{tufts}:{}),...(!stubble&&count(raw.plantedRevision)&&raw.plantedRevision<=row.revision?{plantedRevision:raw.plantedRevision}:{})};
}

export function restoreCoverCrops(raw,farm){
  const now=clock(farm.elapsed)?farm.elapsed:0;
  const cover={version:1,elapsed:clock(raw?.elapsed)?Math.min(raw.elapsed,now):now,gardens:{},history:{}};
  for(const id of Object.keys(REGIONS)){
    cover.gardens[id]=Array.from({length:4},(_,b)=>readRow(raw?.gardens?.[id]?.[b],b));
    cover.history[id]={};
    for(const species of Object.keys(COVER_SPECIES)){
      const h=raw?.history?.[id]?.[species],rows=cover.gardens[id].filter(row=>row.species===species);
      const sown=Math.max(rows.length,count(h?.sown)?h.sown:0);
      const turned=Math.max(rows.filter(row=>row.stage==='stubble').length,count(h?.turned)?h.turned:0);
      cover.history[id][species]={sown,turned:Math.min(sown,turned)};
    }
  }
  advanceCoverCrops(cover,farm);
  return cover;
}

export function coverBlocksPlanting(cover,regionId,bed){
  return known(REGIONS,regionId)&&validBed(bed)&&live(cover?.gardens?.[regionId]?.[bed]);
}

function develop(row,seconds,rate,growthRate,rates=null){
  const before=row.moisture,limit=rate<0?0:1;
  const moving=rate===0?seconds:Math.min(seconds,(limit-before)/rate);
  const after=clamp(before+moving*rate);
  row.moisture=moving<seconds?limit:after;
  if(row.growth===1||growthRate===0)return;
  // Integrate moisture above the dry threshold, including any time spent saturated.
  // The antiderivative is max(0, moisture - dryLimit)^2 / 2.
  const startWet=Math.max(0,before-dryLimit),endWet=Math.max(0,after-dryLimit);
  const wetSeconds=(rate===0?seconds*startWet:(endWet*endWet-startWet*startWet)/(2*rate)+(seconds-moving)*endWet)/(1-dryLimit);
  const gain=Math.max(0,wetSeconds)*growthRate;
  if(!rates&&!row.tufts)row.growth=clamp(row.growth+gain);
  else{
    const tufts=row.tufts??=Array(coverPlantCount(row.species)).fill(row.growth);
    for(let i=0;i<tufts.length;i++)tufts[i]=clamp(tufts[i]+gain*(rates?.[i]??1));
    row.growth=means(tufts);
  }
  row.stage=growthStage(row.growth);
}

export function advanceCoverCrops(cover,farm){
  if(!clock(farm.elapsed))return;
  const planted=[];
  for(const id of Object.keys(REGIONS)){
    const active=[];
    for(const row of cover.gardens[id]){
      if(row.species&&occupied(farm,id,row.bed)){
        // A legacy or externally changed bed keeps its food crops and greenhouse.
        forgetStand(farm,id,row);
        Object.assign(row,blank(row.bed,Math.min(Number.MAX_SAFE_INTEGER,row.revision+1)));
      }else if(live(row))active.push(row);
    }
    if(active.length)planted.push([id,active]);
  }
  if(!planted.length){cover.elapsed=Math.max(cover.elapsed,farm.elapsed);return;}
  while(cover.elapsed<farm.elapsed){
    const left=farm.elapsed-cover.elapsed;
    if(left>=2*year&&planted.every(([,rows])=>rows.every(row=>row.growth===1))){
      // One retained year's soaking rains erase any difference in starting moisture.
      cover.elapsed+=(Math.floor(left/year)-1)*year;
      continue;
    }
    const span=Math.min(left,DAY_SECONDS-(cover.elapsed+START_SECONDS)%DAY_SECONDS);
    for(const [id,rows] of planted){
      const conditions=getConditions(cover,id);
      for(const row of rows)advanceCoverRow(farm,id,row,cover.elapsed,span,conditions);
    }
    cover.elapsed+=span;
  }
}

function advanceCoverRow(farm,id,row,at,span,{weatherId,seasonId,day}){
  const base=waterRates[weatherId],rate=base<0?base*REGIONS[id].evaporation/.0048*getSeason(day).evaporation:base;
  const plant=COVER_SPECIES[row.species],native=id===plant.regionId?1.18:.91;
  const factor=id==='highland'&&seasonId==='winter'&&plant.id==='buckwheat'?0:plant.seasonRate[seasonId];
  const speed=native*factor*light[weatherId]/plant.growSeconds;
  if(!farm.plantCare){develop(row,span,rate,speed);return;}
  forSharedSoilInterval(farm,'cover/'+id+'/'+row.bed+'/',roots(row),at,span,
    (duration,rates,evaporation,infiltration,rain)=>develop(row,duration,rate*(rate<0?evaporation:rain)+infiltration,speed,rates));
}

function charges(row){
  return live(row)?row.growth===1?SOIL_RULES.compostHarvests:row.growth>=standing?2:0:0;
}

export function readCoverStand(row,garden,tuft){
  if(!live(row)||!Number.isInteger(tuft)||tuft<0||tuft>=coverPlantCount(row.species))return null;
  const turnCharges=charges(row),compostHarvests=garden.care?.[row.bed]?.compostHarvests??0;
  return {stage:row.stage,tuftStage:growthStage(row.tufts?.[tuft]??row.growth),turnCharges,compostHarvests,canTurn:turnCharges>compostHarvests};
}

export function coverWateringPlan(farm,regionId,stand){
  const bed=stand.bed,flow=coverReservoirFlow(farm.plantCare,{regionId,bed},stand.species,farm.elapsed);
  const capacity=ROOT_WATER_ML.bed*farm.regions[regionId].beds[bed].length;
  return planForRootWater(stand,capacity,flow.sharedPending/100,flow.sharedDuration,()=>{
    const inputs=[farm.plantCare,farm.plantCare?.revision,farm.elapsed,stand.species,stand.moisture,stand.revision,
      regionId,flow.sharedPending,flow.sharedDuration];
    return projectedArrival(stand,inputs,()=>{
      const plot={...stand,...(stand.tufts?{tufts:[...stand.tufts]}:{})};
      const end=farm.elapsed+flow.sharedDuration;
      for(let at=farm.elapsed;at<end;){
        const span=Math.min(end-at,DAY_SECONDS-(at+START_SECONDS)%DAY_SECONDS);
        advanceCoverRow(farm,regionId,plot,at,span,getConditions({elapsed:at},regionId));
        at+=span;
      }
      return plot.moisture;
    });
  });
}

export function getCoverBeds(cover,farm,regionId=farm.regionId){
  if(!known(REGIONS,regionId))return [];
  advanceCoverCrops(cover,farm);
  return cover.gardens[regionId].map(row=>{
    const compostHarvests=farm.regions[regionId].care?.[row.bed]?.compostHarvests??0;
    const turnCharges=charges(row),growing=live(row)&&row.growth<1;
    const waterPlan=growing?coverWateringPlan(farm,regionId,row):null;
    return {...row,waterPlan,...(row.tufts?{tuftStages:row.tufts.map(growthStage)}:{}),moisture:live(row)?row.moisture:meanMoisture(farm,regionId,row.bed),compostHarvests,turnCharges,
      canSow:!live(row)&&!occupied(farm,regionId,row.bed),canWater:!!waterPlan?.recommendedMl,canSoak:growing&&row.moisture<.98,
      canTurn:turnCharges>compostHarvests,canClear:live(row)};
  });
}

function current(cover,farm,bed,expectedRevision){
  if(!known(REGIONS,farm.regionId)||!validBed(bed))return null;
  advanceCoverCrops(cover,farm);
  const row=cover.gardens[farm.regionId][bed];
  if(row.revision===Number.MAX_SAFE_INTEGER||(expectedRevision!==undefined&&row.revision!==expectedRevision))return null;
  return row;
}

const changed=()=>reply(false,'밭 상태가 달라졌어요. 지금 서 있는 재배상자를 다시 살펴보세요.');

// Living cover occupies all six empty cells. When lifted, its root-zone
// moisture becomes the starting soil for the next planting in this bed.
function returnRootMoisture(garden,row){
  for(const cell of garden.beds[row.bed])cell.moisture=row.moisture;
}

export function sowCoverCrop(cover,farm,bed,species,expectedRevision){
  const row=current(cover,farm,bed,expectedRevision);
  if(!row)return changed();
  if(!known(COVER_SPECIES,species))return reply(false,'심을 풋거름 씨를 골라 주세요.');
  if(occupied(farm,farm.regionId,bed))return reply(false,'온실이 없는 밭에서 여섯 칸을 모두 비우면 풋거름을 뿌릴 수 있어요.');
  if(live(row))return reply(false,'이미 풋거름이 자라고 있어요. 베거나 정리한 뒤 새로 뿌려 주세요.');
  const history=cover.history[farm.regionId][species];
  if(!count(history.sown+1))return reply(false,'이 품종의 파종 기록이 가득 찼어요.');
  forgetStand(farm,farm.regionId,row);
  Object.assign(row,{species,plantedRevision:row.revision+1,growth:0,stage:'sprout',moisture:meanMoisture(farm,farm.regionId,bed),revision:row.revision+1});
  history.sown++;
  return reply(true,(bed+1)+'번 상자에 '+COVER_SPECIES[species].name+' 씨를 뿌렸어요. 흙이 마르면 물을 주세요.');
}

export function waterCoverCrop(cover,farm,bed,expectedRevision,source='can'){
  const row=current(cover,farm,bed,expectedRevision);if(!row)return changed();
  if(!live(row)||row.growth===1)return reply(false,'물을 줄 어린 풋거름이 없어요.');
  const plan=coverWateringPlan(farm,farm.regionId,row);
  if(source==='barrel'){
    if(row.moisture>=.98)return reply(false,'풋거름 뿌리의 흙이 아직 촉촉해요.');
  }else if(!plan.recommendedMl)return reply(false,wateringAdvice(plan));
  const before=row.moisture;
  const next=source==='barrel'?1:Math.min(1,before+plan.recommendedMl/plan.capacityMl);
  if(!waterCoverRoots(farm,farm.regionId,row,next))return changed();
  const appliedMl=Math.round((next-before)*plan.capacityMl);
  return reply(true,COVER_SPECIES[row.species].name+' 공동 뿌리에 '+appliedMl.toLocaleString('ko-KR')+' mL · 수분 '+
    Math.round(before*100)+'% → '+Math.round(next*100)+'%',{appliedMl,beforeMoisture:before,afterMoisture:next});
}

// A stand has one trough. Each tuft still retains its own previous surface and leaf marks.
export function waterCoverRoots(farm,regionId,row,moisture,bottom=false){
  if(!live(row)||row.growth>=1||row.revision===Number.MAX_SAFE_INTEGER||!unit(moisture)||moisture<=row.moisture)return false;
  const before=row.moisture;
  if(farm.plantCare)for(let tuft=0;tuft<coverPlantCount(row.species);tuft++)
    noteNativeWater(farm,'cover/'+regionId+'/'+row.bed+'/'+tuft,before,moisture,{cropId:row.species,bottom});
  row.moisture=moisture;row.revision++;
  return true;
}

export function turnCoverCrop(cover,farm,bed,expectedRevision){
  const row=current(cover,farm,bed,expectedRevision);if(!row)return changed();
  if(!live(row))return reply(false,'이 밭에는 베어 넣을 풋거름이 없어요.');
  const next=charges(row);
  if(!next)return reply(false,'풋거름이 조금 더 자라야 해요. 줄기가 서면 베어 넣을 수 있어요.');
  const garden=farm.regions[farm.regionId];
  if((garden.care?.[bed]?.compostHarvests??0)>=next)return reply(false,'이 밭에 그만큼의 퇴비가 남아 있어요. 작물을 돌볼 자리가 필요하면 풋거름을 정리하세요.');
  const history=cover.history[farm.regionId][row.species];
  if(!count(history.turned+1))return reply(false,'이 품종의 풋거름 기록이 가득 찼어요.');
  garden.care??=[];
  const care=garden.care[bed]??={mulchUntil:0,compostHarvests:0};
  care.compostHarvests=next;
  returnRootMoisture(garden,row);
  const soilTransfer=transferCoverSoil(farm,farm.regionId,bed,row.species);
  forgetStand(farm,farm.regionId,row);
  row.stage='stubble';row.growth=0;row.revision++;history.turned++;
  return reply(true,COVER_SPECIES[row.species].name+' 줄기를 베어 흙에 섞었어요. 이 밭은 앞으로 '+next+'번 수확할 때까지 작물이 25% 빨리 자랍니다.',{compostHarvests:next,...(soilTransfer.managed?{soilTransfer}:{})});
}

export function clearCoverCrop(cover,farm,bed,expectedRevision){
  const row=current(cover,farm,bed,expectedRevision);if(!row)return changed();
  if(!live(row))return reply(false,'정리할 풋거름이 없어요.');
  const name=COVER_SPECIES[row.species].name;
  returnRootMoisture(farm.regions[farm.regionId],row);
  const soilTransfer=transferCoverSoil(farm,farm.regionId,bed,row.species);
  forgetStand(farm,farm.regionId,row);
  Object.assign(row,blank(bed,row.revision+1));
  return reply(true,name+' 포기를 걷어냈어요. 빈 상자에 다시 씨를 뿌릴 수 있어요.',soilTransfer.managed?{soilTransfer}:{});
}

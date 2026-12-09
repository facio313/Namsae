import {advanceWetRoots,MAX_WET_ROOT_SECONDS} from './root-wetness.js';
import {ROOT_WATER_ML,planForRootWater,projectedArrival,wateringAdvice} from './watering-dose.js';
import {rootFlowAt} from './plant-care-flow.js';
import {validSpecimens} from './plant-organ-state.js';
import {potExposure,potClimateFactors} from './pot-microclimate.js';
import {DAY_SECONDS,START_SECONDS,REGIONS,GREENHOUSE_CLIMATE,WEATHER,getConditions,weatherForDay} from './garden-weather.js';
export {DAY_SECONDS,START_SECONDS,REGIONS,GREENHOUSE_CLIMATE,getConditions,weatherNameOnDay} from './garden-weather.js';
import {forCareInterval,forgetCareCell,careCellKey,noteNativeWater,noteNativeBedCanopy,finishNativeMulch,noteCareHarvest,validPlantCare} from './plant-care-state.js';
import {rotationBonus} from './crop-rotation.js';
import {climbsTrellis,TRAIN_FROM} from './trellis.js';
import {fieldHarvestBonuses} from './harvest-bonuses.js';
import {HEIRLOOMS,collectSelection,CROSS_FROM,cultivarSeasonFactor} from './seed-selection.js';
export {varietyLabel} from './seed-selection.js';
import {getSeason,seasonalRate,YEAR_DAYS} from './seasons.js';
export const SEEDS_PER_PACKET = 3;

export const SOIL_RULES = {
  minGrowingMoisture: 0.24,
  mulchDuration: DAY_SECONDS * 3,
  mulchedEvaporation: 0.55,
  compostHarvests: 3,
  compostGrowth: 1.25,
};
const BED_COUNT = 4;
const CELL_COUNT = 6;
const SAVE_VERSION = 1;

export const DISCOVERY_CROPS={springNursery:'lettuce',tidePool:'eggplant',alpineTerrace:'corn'};
export const CROPS = {
  carrot: { id: 'carrot', name: '당근', english: 'Carrot', botanical: 'Daucus carota', regionId: 'meadow', price: 4, value: 3, growSeconds: 65, color: '#e68745' },
  tomato: { id: 'tomato', name: '토마토', english: 'Tomato', botanical: 'Solanum lycopersicum', regionId: 'coast', price: 7, value: 6, growSeconds: 106, color: '#d85b42' },
  pea: { id: 'pea', name: '완두', english: 'Garden pea', botanical: 'Pisum sativum', regionId: 'meadow', price: 5, value: 4, growSeconds: 76, color: '#8dac52' },
  strawberry: { id: 'strawberry', name: '딸기', english: 'Strawberry', botanical: 'Fragaria × ananassa', regionId: 'coast', price: 6, value: 5, growSeconds: 85, color: '#d96871' },
  pumpkin: { id: 'pumpkin', name: '단호박', english: 'Kabocha squash', botanical: 'Cucurbita maxima', regionId: 'highland', price: 9, value: 8, growSeconds: 124, color: '#ca923c' },
  lettuce: {id:'lettuce',name:'상추',english:'Leaf lettuce',botanical:'Lactuca sativa',regionId:'meadow',discovery:'springNursery',price:6,value:5,growSeconds:60,color:'#8eac5b'},
  eggplant: {id:'eggplant',name:'가지',english:'Eggplant',botanical:'Solanum melongena',regionId:'coast',discovery:'tidePool',price:8,value:8,growSeconds:110,color:'#806084'},
  corn: {id:'corn',name:'찰옥수수',english:'Waxy corn',botanical:'Zea mays',regionId:'highland',discovery:'alpineTerrace',price:9,value:9,growSeconds:128,color:'#d5b45e'},
  lavender: { id: 'lavender', name: '라벤더', english: 'Lavender', botanical: 'Lavandula angustifolia', regionId: 'highland', price: 6, value: 5, growSeconds: 92, color: '#a287c4' },
};

// Cultivars are original to the Namsae gardens. Each species shares a seed pouch.
const cultivarNames = {
  carrot: [['노을당근', 'Sunset Root'], ['아침당근', 'Dawn Root']],
  tomato: [['홍등토마토', 'Red Lantern'], ['샛별토마토', 'Morning Star']],
  pea: [['비취완두', 'Jade Pod'], ['이슬완두', 'Dewdrop Pea']],
  strawberry: [['봄빛딸기', 'Spring Glow'], ['첫눈딸기', 'First Snow']],
  pumpkin: [['보름단호박', 'Harvest Moon'], ['초승단호박', 'Crescent Moon']],
  lettuce: [['잎새상추','Spring Frill'],['새벽상추','Dawn Curl']],
  eggplant: [['먹빛가지','Violet Ink'],['보라별가지','Violet Star']],
  corn: [['햇살찰옥수수','Golden Ridge'],['은빛찰옥수수','Silver Dawn']],
  lavender: [['달안개라벤더', 'Moon Mist'], ['여명라벤더', 'First Light']],
};
for (const crop of Object.values(CROPS)) {
  const [standard, early] = cultivarNames[crop.id];
  crop.varieties = {
    standard: { id: 'standard', name: standard[0], english: standard[1], growSeconds: crop.growSeconds, value: crop.value },
    early: { id: 'early', name: early[0], english: early[1], growSeconds: Math.round(crop.growSeconds * 0.68), value: crop.value - 1 },
  };
  if(HEIRLOOMS[crop.id])crop.varieties.heirloom={id:'heirloom',...HEIRLOOMS[crop.id]};
}

const hasId = (table, id) => typeof id === 'string' && Object.hasOwn(table, id);
export const emptyCell = () => ({ cropId: null, varietyId: 'standard', growth: 0, moisture: 0.55 });
const cropTotals = (initial = 0) => Object.fromEntries(Object.keys(CROPS).map(id => [id, initial]));
function readCare(saved, elapsed) {
  return Array.from({ length: BED_COUNT }, (_, index) => {
    const entry = saved?.[index];
    const mulchUntil = entry?.mulchUntil;
    const compostHarvests = entry?.compostHarvests;
    return {
      ...(['up','folded'].includes(entry?.trellis)?{trellis:entry.trellis}:{}),
      mulchUntil: Number.isSafeInteger(mulchUntil) && mulchUntil >= 0 &&
        mulchUntil - elapsed <= SOIL_RULES.mulchDuration ? mulchUntil : 0,
      compostHarvests: Number.isInteger(compostHarvests) && compostHarvests >= 0 &&
        compostHarvests <= SOIL_RULES.compostHarvests ? compostHarvests : 0,
    };
  });
}
const emptyGarden = () => ({
  beds: Array.from({ length: BED_COUNT }, () => Array.from({ length: CELL_COUNT }, emptyCell)),
  care: readCare(null, 0),
  greenhouseBed: null,
});

export function createFarm() {
  const state = {
    version: SAVE_VERSION,
    regionId: 'meadow',
    elapsed: 0,
    fraction: 0,
    coins: 12,
    discoveries: {lettuce:false,eggplant:false,corn:false},
    seeds: {lettuce:0,eggplant:0,corn:0, carrot: 5, tomato: 3, pea: 4, strawberry: 3, pumpkin: 2, lavender: 3 },
    harvests: cropTotals(),
    regions: Object.fromEntries(Object.keys(REGIONS).map(id => [id, emptyGarden()])),
  };
  // Leave an empty space at the path-side edge of every bed.
  const planted = [
    ['carrot', [1, 0.73, 0.33, 0.94, 0.61]],
    ['tomato', [0.82, 1, 0.54, 0.72]],
    ['pea', [0.88, 0.66, 0.25, 0.51]],
    ['strawberry', [1, 0.87, 0.48, 0.70]],
  ];
  planted.forEach(([cropId, stages], bed) => {
    stages.forEach((growth, cell) => {
      state.regions.meadow.beds[bed][cell] = { cropId, varietyId: cell === 2 ? 'early' : 'standard', growth, moisture: 0.34 + cell * 0.08 };
    });
  });
  state.regions.coast.beds[1][0] = { cropId: 'tomato', varietyId: 'early', growth: 0.42, moisture: 0.71 };
  state.regions.highland.beds[0][0] = { cropId: 'lavender', varietyId: 'standard', growth: 0.65, moisture: 0.67 };
  return state;
}

/** One row per day, starting today. The regional cycle repeats for longer horizons. */
export function getForecast(state, regionId = state.regionId, days = 3) {
  if (!hasId(REGIONS, regionId) || !Number.isSafeInteger(days) || days <= 0) return [];
  const region = REGIONS[regionId];
  const today = getConditions(state, regionId).day;
  return Array.from({ length: days }, (_, offset) => {
    const day = today + offset;
    const weatherId = weatherForDay(region, day);
    const weather = WEATHER[weatherId];
    const season=getSeason(day);
    const temperature = region.baseTemperature + season.temperature + weather.temperatureShift;
    return { day, seasonId:season.id,season:season.name,seasonDay:season.seasonDay,weatherId, weather: weather.name, lowTemperature: temperature - 3, highTemperature: temperature + 3 };
  });
}

function advanceBed(bed, seconds, moistureRate, compostRate, growthRate) {
  for (const cell of bed) {
    const before = cell.moisture;
    cell.moisture = Math.max(0, Math.min(1, before + moistureRate * seconds));
    if (!cell.cropId || cell.growth === 1) continue;
    // Only the part of a dry-down or rain shower above the threshold counts.
    const crossing = (SOIL_RULES.minGrowingMoisture - before) / moistureRate;
    const secondsBeforeCrossing = Math.max(0, Math.min(seconds, crossing));
    const growingSeconds = moistureRate === 0 ? (before >= SOIL_RULES.minGrowingMoisture ? seconds : 0) :
      moistureRate < 0 ? secondsBeforeCrossing : seconds - secondsBeforeCrossing;
    const wetLoss=advanceWetRoots(cell,before,moistureRate,seconds);
    const crop = CROPS[cell.cropId];
    const growSeconds = crop.varieties[cell.varietyId].growSeconds;
    const rotation=cell.lastCropId ? 1+rotationBonus(cell.lastCropId,cell.cropId)/100 : 1;
    cell.growth = Math.min(1, cell.growth + (growingSeconds-wetLoss) * growthRate(crop,cell.varietyId) * compostRate * rotation / growSeconds);
    if(cell.growth===1&&cell.wetRootSeconds!==undefined)delete cell.wetRootSeconds;
  }
}

function advanceCareCell(farm,key,cell,start,seconds,moistureRate,compostRate,growthRate){
  forCareInterval(farm,key,cell.cropId,start,seconds,(span,factors)=>{
    const waterRate=moistureRate*(moistureRate<0?factors.evaporation:factors.rain)+factors.infiltration;
    advanceBed([cell],span,waterRate,compostRate*factors.growth,growthRate);
  },{varietyId:cell.varietyId,exposure:Number.isInteger(cell.id)?potExposure(cell.x,cell.z).id:undefined});
}

function advanceManagedBed(state,regionId,index,start,seconds,moistureRate,growthRate){
  const garden=state.regions[regionId],care=garden.care?.[index],bed=garden.beds[index];
  const compostRate=care?.compostHarvests>0?SOIL_RULES.compostGrowth:1;
  const expires=care?.mulchUntil??0,within=expires>start&&expires<=start+seconds;
  const protectedSeconds=moistureRate<0||state.plantCare&&within?Math.min(seconds,Math.max(0,expires-start)):0;
  function advance(partStart,span,rate){
    if(!state.plantCare){advanceBed(bed,span,rate,compostRate,growthRate);return;}
    for(let c=0;c<bed.length;c++)advanceCareCell(state,'bed/'+regionId+'/'+index+'/'+c,bed[c],partStart,span,rate,compostRate,growthRate);
  }
  if(protectedSeconds>0)advance(start,protectedSeconds,moistureRate<0?moistureRate*SOIL_RULES.mulchedEvaporation:moistureRate);
  if(expires>0&&expires<=start+seconds){
    if(within)finishNativeMulch(state,regionId,index,expires);
    care.mulchUntil=0;
  }
  if(seconds>protectedSeconds)advance(start+protectedSeconds,seconds-protectedSeconds,moistureRate);
}

function outdoorRates(region,day) {
  const weatherId = weatherForDay(region, day);
  const weather = WEATHER[weatherId];
  const season=getSeason(day);
  const moistureRate = region.evaporation * weather.moisture * (weather.moisture<0?season.evaporation:1);
  const growthRate = (crop,varietyId) => (crop.regionId === region.id ? 1.22 : .88) * weather.growth *
    seasonalRate(crop.id,season) * cultivarSeasonFactor(crop.id,varietyId,region.id,season.id);
  return {moistureRate,growthRate,weatherId};
}

/** Outdoor containers use the same crop affinities and moisture integration as beds. */
export function advanceOutdoorContainers(cells,regionId,day,seconds,factorsFor,farm,start=0) {
  const {moistureRate,growthRate,weatherId}=outdoorRates(REGIONS[regionId],day);
  const potMoisture=moistureRate<0 ? moistureRate*1.18 : moistureRate;
  const potGrowth=weatherId==='snow' ? ()=>0 : growthRate;
  if(!factorsFor&&!farm?.plantCare){
    advanceBed(cells,seconds,potMoisture,1,potGrowth);
    return;
  }
  for(const cell of cells){
    const factors=factorsFor?.(cell,weatherId)??{moisture:1,growth:1};
    advanceCareCell(farm,'pot/'+regionId+'/'+cell.id,cell,start,seconds,potMoisture*factors.moisture,factors.growth,potGrowth);
  }
}

function advanceGarden(state, region, day, start, seconds) {
  const garden=state.regions[region.id];
  const {moistureRate,growthRate}=outdoorRates(region,day);
  for (let i = 0; i < garden.beds.length; i++) {
    if (garden.greenhouseBed !== i) advanceManagedBed(state, region.id, i, start, seconds, moistureRate, growthRate);
  }
}

function advanceOutdoors(state,remaining){
  while (remaining > 0) {
    const clock = state.elapsed + START_SECONDS;
    const day = 1 + Math.floor(clock / DAY_SECONDS);
    const interval = Math.min(remaining, DAY_SECONDS - clock % DAY_SECONDS);
    for (const region of Object.values(REGIONS)) {
      advanceGarden(state, region, day, state.elapsed, interval);
    }
    state.elapsed += interval;
    remaining -= interval;
  }
}

export function advanceFarm(state, deltaSeconds) {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;
  const total = state.fraction + deltaSeconds;
  let remaining = Math.floor(total + 1e-9);
  if (!Number.isSafeInteger(remaining + state.elapsed + START_SECONDS)) return;
  state.fraction = Math.max(0, total - remaining);
  if (!remaining) return;
  // A roof never admits rainfall. Integrate its complete dry-down, including
  // mulch expiry, from the initial moisture before skipping any outdoor years.
  for (const [regionId,garden] of Object.entries(state.regions)) {
    const index = garden.greenhouseBed;
    if (Number.isInteger(index) && garden.beds[index]) {
      advanceManagedBed(state, regionId, index, state.elapsed, remaining, -GREENHOUSE_CLIMATE.evaporation, () => GREENHOUSE_CLIMATE.growth);
    }
  }
  // Two retained years include several soaking rains in all regions. Outdoor crops
  // mature and final moisture is independent of the skipped starting state.
  const cycleSeconds = DAY_SECONDS * YEAR_DAYS;
  if (remaining >= cycleSeconds * 3) {
    // Include the exact expiration of previously measured outdoor straw before
    // jumping weather years, so a restored field retains the same water record.
    if(state.plantCare){
      const last=Math.max(state.elapsed,...Object.values(state.regions).flatMap(g=>(g.care??[]).map(c=>c?.mulchUntil??0)));
      const first=Math.min(remaining,last-state.elapsed);
      advanceOutdoors(state,first);remaining-=first;
    }
    const jump = Math.max(0,Math.floor(remaining / cycleSeconds) - 2) * cycleSeconds;
    state.elapsed += jump;
    remaining -= jump;
  }
  advanceOutdoors(state,remaining);
}

const result = (ok, message) => ({ ok, message });

function getCell(state, bedIndex, cellIndex) {
  if (!Number.isInteger(bedIndex) || !Number.isInteger(cellIndex)) return undefined;
  return state.regions[state.regionId].beds[bedIndex]?.[cellIndex];
}

export function plant(state, bedIndex, cellIndex, cropId, varietyId = 'standard') {
  return plantCell(state,getCell(state,bedIndex,cellIndex),cropId,varietyId);
}

export function plantCell(state, cell, cropId, varietyId = 'standard') {
  if (!cell || !hasId(CROPS, cropId)) return result(false, '심을 자리와 씨앗을 골라 주세요.');
  if (!hasId(CROPS[cropId].varieties, varietyId)) return result(false, '심을 품종을 골라 주세요.');
  if (!cropAvailable(state,cropId)) return result(false,'지역 탐방으로 이 작물의 씨앗을 발견해 주세요.');
  if (!varietyAvailable(state,cropId,varietyId)) return result(false,'두 품종의 꽃가루를 나누고 표식을 단 포기를 수확해 주세요.');
  if (cell.cropId) return result(false, '이미 작물이 자라고 있어요.');
  if (state.seeds[cropId] === 0) return result(false, '이 품종의 씨앗이 다 떨어졌어요.');
  forgetCareCell(state,cell);
  state.seeds[cropId]--;
  cell.cropId = cropId;
  cell.varietyId = varietyId;
  cell.growth = 0;
  return result(true, CROPS[cropId].varieties[varietyId].name + ' 씨앗을 심었어요.');
}

export function water(state, bedIndex, cellIndex, amountMl) {
  return waterCell(getCell(state,bedIndex,cellIndex),state,'bed/'+state.regionId+'/'+bedIndex+'/'+cellIndex,amountMl);
}

function moistureAfterInfiltration(cell,farm,regionId,bedIndex,cellIndex,pot,duration){
  const garden=farm.regions[regionId],projectedCell=pot?{...cell}:null;
  // Straw expiry may update the bed treatment and its soil records. A pot
  // needs only its own native container clock. Neither path runs a pump.
  const projectedGarden=pot?garden:{...garden,
    beds:garden.beds.map((bed,i)=>i===bedIndex?bed.map(p=>({...p})):bed),
    care:garden.care?.map((care,i)=>i===bedIndex&&care?{...care}:care)};
  const projectedSoils={...farm.plantCare.soils};
  const trial={...farm,regions:{[regionId]:projectedGarden},plantCare:{...farm.plantCare,soils:projectedSoils}};
  const end=farm.elapsed+duration,roof=!pot&&garden.greenhouseBed===bedIndex;
  while(trial.elapsed<end){
    const time=trial.elapsed+START_SECONDS,day=1+Math.floor(time/DAY_SECONDS);
    const span=Math.min(end-trial.elapsed,DAY_SECONDS-time%DAY_SECONDS);
    if(pot)advanceOutdoorContainers([projectedCell],regionId,day,span,potClimateFactors,trial,trial.elapsed);
    else{
      const rates=roof?{moistureRate:-GREENHOUSE_CLIMATE.evaporation,growthRate:()=>GREENHOUSE_CLIMATE.growth}:
        outdoorRates(REGIONS[regionId],day);
      advanceManagedBed(trial,regionId,bedIndex,trial.elapsed,span,rates.moistureRate,rates.growthRate);
    }
    trial.elapsed+=span;
  }
  return pot?projectedCell.moisture:projectedGarden.beds[bedIndex][cellIndex].moisture;
}

export function getWateringPlan(cell,farm,key){
  if(!cell||!Number.isFinite(cell.moisture))return null;
  const pot=key?.startsWith('pot/')||Number.isInteger(cell.id);
  const flow=rootFlowAt(farm?.plantCare?.soils?.[key],farm?.elapsed??0);
  return planForRootWater(cell,ROOT_WATER_ML[pot?'pot':'bed'],flow.pending,flow.duration,()=>{
    const [,regionId,b,c]=key.split('/'),garden=farm.regions[regionId],care=garden.care?.[b];
    const inputs=[farm.plantCare,farm.plantCare.revision,farm.elapsed,key,cell.moisture,cell.cropId,cell.varietyId,
      cell.x,cell.z,flow.pending,flow.duration,garden.greenhouseBed,care?.mulchUntil,care?.compostHarvests];
    return projectedArrival(cell,inputs,()=>moistureAfterInfiltration(cell,farm,regionId,Number(b),Number(c),pot,flow.duration));
  });
}

// A full-can pour remains available for saved workflows and explicit soak actions.
export function canWaterCell(cell) {
  return !!cell && cell.moisture < .98;
}

export function waterCell(cell,farm,key,amountMl) {
  if (!cell) return result(false, '물을 줄 자리를 골라 주세요.');
  const plan=getWateringPlan(cell,farm,key);
  const beforeMoisture=cell.moisture;
  if(amountMl==='recommended'){
    if(!plan.recommendedMl)return {ok:false,waterCheck:true,key,status:plan.status,
      beforeMoisture,afterMoisture:beforeMoisture,appliedMl:0,message:wateringAdvice(plan)};
    amountMl=plan.recommendedMl;
  }else if(amountMl!==undefined&&(!Number.isSafeInteger(amountMl)||amountMl<=0)){
    return result(false,'한 번에 줄 물의 양을 양의 정수 mL로 골라 주세요.');
  }
  if(!canWaterCell(cell))return result(false,'흙이 이미 충분히 촉촉해요.');
  const roomMl=(1-beforeMoisture)*plan.capacityMl;
  const appliedMl=Math.min(amountMl??roomMl,roomMl);
  const afterMoisture=appliedMl===roomMl?1:beforeMoisture+appliedMl/plan.capacityMl;
  if(farm?.plantCare&&key)noteNativeWater(farm,key,beforeMoisture,afterMoisture,{exposure:Number.isInteger(cell.id)?potExposure(cell.x,cell.z).id:undefined});
  cell.moisture=afterMoisture;
  return {ok:true,key,beforeMoisture,afterMoisture,appliedMl,
    message:'뿌리에 물 '+Math.round(appliedMl).toLocaleString('ko-KR')+' mL · 수분 '+Math.round(beforeMoisture*100)+'% → '+Math.round(afterMoisture*100)+'%'};
}

export function harvest(state, bedIndex, cellIndex, borderBonus=false) {
  const cell = getCell(state, bedIndex, cellIndex);
  return harvestCell(state,cell,state.regions[state.regionId].care?.[bedIndex],borderBonus);
}

export function harvestCell(state,cell,care=null,borderBonus=false) {
  if (!cell?.cropId) return result(false, '수확할 작물이 없어요.');
  if (cell.growth < 1) return result(false, '조금 더 자라야 수확할 수 있어요.');
  const crop = CROPS[cell.cropId];
  const variety = crop.varieties[cell.varietyId];
  const trainedBonus = Number(cell.trained === true);
  const quantity = 1 + trainedBonus;
  const coins = variety.value * quantity;
  const selection = collectSelection(state,cell) ? HEIRLOOMS[crop.id].name : null;
  state.harvests[crop.id]++;
  state.coins += coins;
  state.seeds[crop.id]++;
  let careHarvest=null;
  if(state.plantCare){
    const bonuses=fieldHarvestBonuses(crop.id,cell.trained,borderBonus===true);
    careHarvest=noteCareHarvest(state,careCellKey(state,cell),crop.id,quantity+(bonuses.pollination??0),{
      varietyId:cell.varietyId,moisture:cell.moisture,bonuses,
      exposure:Number.isInteger(cell.id)?potExposure(cell.x,cell.z).id:undefined,
    });
  }
  if (care?.compostHarvests > 0){
    if(state.plantCare)noteNativeBedCanopy(state,state.regions[state.regionId].care?.indexOf(care));
    care.compostHarvests--;
  }
  forgetCareCell(state,cell);
  cell.lastCropId = crop.id;
  delete cell.trained;
  cell.cropId = null;
  cell.varietyId = 'standard';
  cell.growth = 0;
  const message=variety.name + (trainedBonus?' 지지대 수확 2개':' 수확') + ' · 동전 +' + coins + ' · 씨앗 +1';
  return {...result(true,message+(selection?' · 새 품종 '+selection+' 등록!':'')),quantity,coins,trainedBonus,selection,...(careHarvest?{careHarvest}:{})};
}

export function cropAvailable(state,cropId){
  return hasId(CROPS,cropId) && (!CROPS[cropId].discovery || state.discoveries?.[cropId]===true);
}

export function varietyAvailable(state,cropId,varietyId){
  return cropAvailable(state,cropId) && hasId(CROPS[cropId].varieties,varietyId) &&
    (varietyId!=='heirloom' || state.bred?.[cropId]===true);
}

export function discoverLocalCrop(state,landmarkId){
  if(!hasId(DISCOVERY_CROPS,landmarkId))return result(false,'씨앗을 발견할 수 있는 장소가 아니에요.');
  const id=DISCOVERY_CROPS[landmarkId],crop=CROPS[id];
  if(crop.regionId!==state.regionId)return result(false,'이 작물이 자라는 지역을 방문해 주세요.');
  if(cropAvailable(state,id))return result(false,'이미 씨앗 수첩에 등록한 작물이에요.');
  state.discoveries[id]=true;
  state.seeds[id]+=3;
  return result(true,crop.name+'의 두 품종을 배우고 씨앗 3알을 받았어요.');
}

export function buySeeds(state, cropId) {
  if (!hasId(CROPS, cropId)) return result(false, '품종을 골라 주세요.');
  if(!cropAvailable(state,cropId))return result(false,'지역 탐방에서 먼저 이 씨앗을 발견해 주세요.');
  const crop = CROPS[cropId];
  if (state.coins < crop.price) return result(false, '동전이 부족해요. 익은 작물을 수확해 보세요.');
  state.coins -= crop.price;
  state.seeds[cropId] += SEEDS_PER_PACKET;
  return result(true, crop.name + ' 씨앗 ' + SEEDS_PER_PACKET + '개를 받았어요.');
}

export function travel(state, regionId) {
  if (!hasId(REGIONS, regionId)) return result(false, '찾을 수 없는 지역이에요.');
  state.regionId = regionId;
  return result(true, REGIONS[regionId].name + '에 도착했어요.');
}

export function serializeFarm(state) {
  return JSON.stringify(state);
}

const isCount = number => Number.isSafeInteger(number) && number >= 0;
const isUnit = number => Number.isFinite(number) && number >= 0 && number <= 1;

function readCounts(source) {
  if (!source || !Object.keys(CROPS).every(id => isCount(source[id]) || (CROPS[id].discovery && source[id]===undefined))) return null;
  return Object.fromEntries(Object.keys(CROPS).map(id => [id, source[id]??0]));
}

function readCell(cell) {
  if (!cell || !isUnit(cell.growth) || !isUnit(cell.moisture)) return null;
  const varietyId = cell.varietyId === undefined ? 'standard' : cell.varietyId;
  if (cell.cropId === null) {
    if (cell.growth !== 0 || varietyId !== 'standard') return null;
  } else if (!hasId(CROPS, cell.cropId) || !hasId(CROPS[cell.cropId].varieties, varietyId)) {
    return null;
  }
  const restored={cropId:cell.cropId,varietyId,growth:cell.growth,moisture:cell.moisture};
  if(cell.wetRootSeconds!==undefined){
    if(!cell.cropId||cell.growth>=1||!Number.isFinite(cell.wetRootSeconds)||cell.wetRootSeconds<0||cell.wetRootSeconds>MAX_WET_ROOT_SECONDS)return null;
    if(cell.wetRootSeconds>0)restored.wetRootSeconds=cell.wetRootSeconds;
  }
  if(Object.hasOwn(cell,'crossed')){
    if(cell.crossed!==true || !hasId(HEIRLOOMS,cell.cropId) || varietyId==='heirloom' || cell.growth<CROSS_FROM)return null;
    restored.crossed=true;
  }
  if(Object.hasOwn(cell,'trained')){
    if(cell.trained!==true || !climbsTrellis(cell.cropId) || cell.growth<TRAIN_FROM)return null;
    restored.trained=true;
  }
  if(Object.hasOwn(cell,'lastCropId')){
    if(!hasId(CROPS,cell.lastCropId))return null;
    restored.lastCropId=cell.lastCropId;
  }
  return restored;
}

function readBeds(beds) {
  if (!Array.isArray(beds) || beds.length !== BED_COUNT) return null;
  const restored = [];
  for (const bed of beds) {
    if (!Array.isArray(bed) || bed.length !== CELL_COUNT) return null;
    const cells = Array.from(bed, readCell);
    if (cells.includes(null)) return null;
    restored.push(cells);
  }
  return restored;
}

export function restoreFarm(saved) {
  let source = saved;
  if (typeof saved === 'string') {
    try {
      source = JSON.parse(saved);
    } catch {
      return createFarm();
    }
  }
  if (!source || source.version !== SAVE_VERSION || !hasId(REGIONS, source.regionId) ||
      !isCount(source.elapsed) || !Number.isSafeInteger(source.elapsed + START_SECONDS) ||
      !isUnit(source.fraction) || source.fraction >= 1 || !isCount(source.coins)) return createFarm();
  if(source.specimens!==undefined&&!validSpecimens(source.specimens,source.elapsed))return createFarm();
  if(source.plantCare!==undefined&&!validPlantCare(source.plantCare,source.elapsed))return createFarm();
  const seeds = readCounts(source.seeds);
  const harvests = readCounts(source.harvests);
  if (!seeds || !harvests) return createFarm();
  const bred={};
  if(source.bred!==undefined){
    if(!source.bred || typeof source.bred!=='object' || Array.isArray(source.bred))return createFarm();
    for(const [id,unlocked] of Object.entries(source.bred)){
      if(!hasId(HEIRLOOMS,id) || unlocked!==true)return createFarm();
      bred[id]=true;
    }
  }
  const regions = {};
  for (const id of Object.keys(REGIONS)) {
    const beds = readBeds(source.regions?.[id]?.beds);
    if (!beds) return createFarm();
    const index = source.regions[id].greenhouseBed;
    const greenhouseBed = Number.isInteger(index) && index >= 0 && index < beds.length ? index : null;
    const care = readCare(source.regions[id].care, source.elapsed);
    if(beds.some((bed,b)=>care[b].trellis!=='up' && bed.some(cell=>cell.trained)))return createFarm();
    if(beds.some(bed=>bed.some(cell=>cell.varietyId==='heirloom' && !bred[cell.cropId] ||
      cell.crossed && HEIRLOOMS[cell.cropId].regionId!==id)))return createFarm();
    regions[id] = {beds,care,greenhouseBed};
  }
  const discoveries={};
  for(const id of Object.values(DISCOVERY_CROPS)){
    const value=source.discoveries?.[id];
    if(value!==undefined && typeof value!=='boolean')return createFarm();
    discoveries[id]=value??false;
  }
  return {
    discoveries, version: SAVE_VERSION, regionId: source.regionId, elapsed: source.elapsed, fraction: source.fraction,
    ...(source.specimens===undefined?{}:{specimens:structuredClone(source.specimens)}),
    coins: source.coins, seeds, harvests, regions, ...(source.plantCare===undefined?{}:{plantCare:structuredClone(source.plantCare)}), ...(source.bred===undefined?{}:{bred}),
  };
}

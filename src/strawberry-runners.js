import {CROPS, DAY_SECONDS, START_SECONDS, REGIONS, SOIL_RULES, getConditions} from './farm.js';
import {YEAR_DAYS, getSeason} from './seasons.js';
import {NURSERY_GROWTH} from './transplant.js';
import {forCareInterval,forgetCareOccupant,moveCareLeaf,noteNativeWater} from './plant-care-state.js';
import {careIdeal} from './plant-care-catalog.js';
import {rootFlowAt} from './plant-care-flow.js';
import {ROOT_WATER_ML,planForRootWater,projectedArrival,wateringAdvice} from './watering-dose.js';

export const RUNNER_MOTHER_GROWTH = .60;
const rootSeconds = 90;
const regions = Object.keys(REGIONS);
const revisionStep = regions.length * 4;
export {revisionStep as RUNNER_REVISION_STEP};
const yearSeconds = YEAR_DAYS * DAY_SECONDS;
const opaque = new WeakMap();
const reply = (ok,message) => ({ok,message});
const clock = n => Number.isSafeInteger(n) && n >= 0 && Number.isSafeInteger(n + START_SECONDS);
const unit = n => Number.isFinite(n) && n >= 0 && n <= 1;
const cellIndex = n => Number.isInteger(n) && n >= 0 && n < 6;
const bedIndex = n => Number.isInteger(n) && n >= 0 && n < 4;
const variety = id => id === 'standard' || id === 'early';
const mother = c => c?.cropId === 'strawberry' && variety(c.varietyId) && c.growth >= RUNNER_MOTHER_GROWTH;
const empty = (revision, moisture=.55) => ({stage:'empty', anchorCell:null, motherCell:null, varietyId:null, roots:0, moisture, revision});

function fresh(elapsed) {
  const gardens = Object.fromEntries(regions.map((id,r) =>
    [id,Array.from({length:4},(_,b) => empty(r*4+b))]));
  return {version:1,elapsed,gardens};
}

function validCup(cup, site) {
  if (!cup || !unit(cup.roots) || !unit(cup.moisture) || !Number.isSafeInteger(cup.revision) ||
      cup.revision < 0 || cup.revision % revisionStep !== site) return false;
  if (cup.anchorCell !== null && !cellIndex(cup.anchorCell)) return false;
  if (cup.motherCell !== null && cup.motherCell !== cup.anchorCell) return false;
  switch (cup.stage) {
    case 'empty': return cup.anchorCell === null && cup.motherCell === null && cup.varietyId === null && cup.roots === 0;
    case 'rooting': return variety(cup.varietyId) && cellIndex(cup.motherCell) && cup.roots < 1;
    case 'rooted': return variety(cup.varietyId) && cellIndex(cup.anchorCell) && cup.roots === 1;
    case 'wilted': return variety(cup.varietyId) && cellIndex(cup.anchorCell) && cup.motherCell === null && cup.roots < 1;
    default: return false;
  }
}

export function restoreRunners(raw, farm) {
  const state = fresh(clock(farm.elapsed) ? farm.elapsed : 0);
  if (raw == null) return state;
  if (raw.version !== 1 || !clock(raw.elapsed) || raw.elapsed > state.elapsed ||
      !regions.every((id,r) => Array.isArray(raw.gardens?.[id]) && raw.gardens[id].length === 4 &&
        [0,1,2,3].every(b => validCup(raw.gardens[id][b],r*4+b)))) {
    opaque.set(state,structuredClone(raw));
    return state;
  }
  state.elapsed = raw.elapsed;
  for (const id of regions) state.gardens[id] = raw.gardens[id].map(cup=>({...cup}));
  advanceRunners(state,farm);
  return state;
}

export function serializeRunners(state) {
  return opaque.has(state) ? structuredClone(opaque.get(state)) : state;
}

function bump(cup) {
  if (Number.isSafeInteger(cup.revision + revisionStep)) cup.revision += revisionStep;
}

function attachedMother(cup,bed) {
  const plant = bed[cup.motherCell];
  return mother(plant) && plant.varietyId === cup.varietyId;
}

function checkMother(cup, bed, farm, region, index) {
  if (cup.motherCell === null || attachedMother(cup,bed)) return;
  cup.motherCell = null;
  if (cup.stage === 'rooting') {
    cup.stage = 'wilted';
    if (farm) forgetCareOccupant(farm,'runner/'+region+'/'+index+'/'+cup.anchorCell,cup);
  }
  bump(cup);
}

function integrate(cup, seconds, waterRate, rootRate) {
  const before = cup.moisture;
  cup.moisture = Math.max(0, Math.min(1, before + seconds * waterRate));
  if (cup.stage !== 'rooting' || rootRate === 0) return;
  const threshold = Math.max(0,Math.min(seconds,(SOIL_RULES.minGrowingMoisture-before)/waterRate));
  const wetSeconds = waterRate===0?(before>=SOIL_RULES.minGrowingMoisture?seconds:0):waterRate<0?threshold:seconds-threshold;
  cup.roots = Math.min(1,cup.roots + wetSeconds * rootRate / rootSeconds);
  if (cup.roots >= 1 - 1e-12) {
    cup.roots = 1;
    cup.stage = 'rooted';
    bump(cup);
  }
}

const weatherRates = {
  clear:[-.58,1], cloudy:[-.40,1.03], mist:[-.22,1.05], rain:[1.8,.97], snow:[.58,0]
};
const regionRates = {meadow:1,coast:1.09,highland:.90};
const seasonRates = {spring:1,summer:1.06,autumn:.97,winter:.80};

function growCup(cup, id, sheltered, from, to, farm, bed) {
  if (to <= from) return;
  const key='runner/'+id+'/'+bed+'/'+cup.anchorCell;
  function develop(start,seconds,water,roots){
    forCareInterval(farm,key,'strawberry',start,seconds,(dt,care)=>
      integrate(cup,dt,water*(water<0?care.evaporation:care.rain)+care.infiltration,roots*care.growth),{varietyId:cup.varietyId});
  }
  if (sheltered) {
    develop(from,to-from,-.00085,1.04);
    return;
  }
  // Every outdoor year contains full soaking rains in spring, enough water and
  // time to root a living runner and erase the previous year's soil moisture.
  if (to-from >= 3*yearSeconds) from += (Math.floor((to-from)/yearSeconds)-2)*yearSeconds;
  while (from < to) {
    const current = from + START_SECONDS, day = 1 + Math.floor(current/DAY_SECONDS);
    const seconds = Math.min(to-from,DAY_SECONDS-current%DAY_SECONDS);
    const season = getSeason(day), [water,roots] = weatherRates[getConditions({elapsed:from},id).weatherId];
    const waterRate = REGIONS[id].evaporation * water * (water < 0 ? season.evaporation : 1);
    develop(from,seconds,waterRate,roots*regionRates[id]*seasonRates[season.id]);
    from += seconds;
  }
}

export function runnerWateringPlan(farm,regionId,bed,cup){
  if(!cup||cup.locked||!['rooting','rooted'].includes(cup.stage))return null;
  const garden=farm.regions[regionId];
  if(cup.stage==='rooting'&&!attachedMother(cup,garden.beds[bed]))return null;
  const key='runner/'+regionId+'/'+bed+'/'+cup.anchorCell,now=farm.elapsed;
  const soil=farm.plantCare?.soils[key],flow=rootFlowAt(soil,now);
  const range=careIdeal('moisture','strawberry',cup.varietyId,cup.roots);
  return planForRootWater(cup,ROOT_WATER_ML.runner,flow.pending,flow.duration,()=>{
    const sheltered=garden.greenhouseBed===bed;
    return projectedArrival(soil,[farm.plantCare,farm.plantCare.revision,now,cup.moisture,cup.varietyId,sheltered,flow.pending,flow.duration],()=>{
      const projected={...cup};
      growCup(projected,regionId,sheltered,now,now+flow.duration,farm,bed);
      return projected.moisture;
    });
  },range);
}

function advance(state, farm, harvestedRegion, harvestedBed) {
  if (opaque.has(state) || !clock(farm.elapsed) || farm.elapsed < state.elapsed) return;
  for (const id of regions) {
    const garden = farm.regions[id];
    for (const [b,cup] of state.gardens[id].entries()) {
      // A harvest hook knows the original plant was present until the current
      // instant. A missing mother found during restore has no such history.
      const justHarvested = id === harvestedRegion && b === harvestedBed;
      if (!justHarvested) checkMother(cup,garden.beds[b],farm,id,b);
      growCup(cup,id,garden.greenhouseBed === b,state.elapsed,farm.elapsed,farm,b);
      if (justHarvested) checkMother(cup,garden.beds[b],farm,id,b);
    }
  }
  state.elapsed = farm.elapsed;
}

export function advanceRunners(state, farm) { advance(state,farm); }

export function syncRunnerMother(state, farm, regionId, b) {
  if (regions.includes(regionId) && bedIndex(b)) advance(state,farm,regionId,b);
}

export function getRunnerCup(state, farm, regionId, b) {
  if (!regions.includes(regionId) || !bedIndex(b)) return null;
  const cup = {...state.gardens[regionId][b]}, garden = farm.regions[regionId];
  const locked = opaque.has(state) || !Number.isSafeInteger(cup.revision+revisionStep);
  const sheltered = garden.greenhouseBed === b;
  if (!locked) {
    checkMother(cup,garden.beds[b]);
    if (clock(farm.elapsed)) growCup(cup,regionId,sheltered,state.elapsed,farm.elapsed,farm,b);
  }
  const eligibleMothers = garden.beds[b].flatMap((plant,c)=>mother(plant) ?
    [{c,varietyId:plant.varietyId,growth:plant.growth}] : []);
  return {...cup,regionId,bed:b,sheltered,locked,attached:cup.motherCell !== null,eligibleMothers};
}

export function runnerWork(state, {farm,transplant}, action, b, c, expectedRevision, amount='recommended') {
  const id = farm.regionId;
  if (!regions.includes(id) || !bedIndex(b) || (action === 'pin' ? !cellIndex(c) : c !== null))
    return reply(false,'이 정원의 번식 화분과 딸기 포기를 다시 골라 주세요.');
  if (opaque.has(state)) return reply(false,'이 번식 화분의 보관 기록을 확인해 주세요.');
  advanceRunners(state,farm);
  const cup = state.gardens[id][b];
  if (cup.revision !== expectedRevision || !Number.isSafeInteger(cup.revision+revisionStep))
    return reply(false,'번식 화분이 달라졌어요. 현재 상태를 다시 살펴보세요.');
  let message,waterReceipt;
  switch (action) {
    case 'pin': {
      if (cup.stage !== 'empty') return reply(false,'이 번식 화분에는 이미 줄기가 있어요.');
      const plant = farm.regions[id].beds[b][c];
      if (!mother(plant)) return reply(false,'60% 이상 자란 딸기에서 기는줄기를 골라 주세요.');
      forgetCareOccupant(farm,'runner/'+id+'/'+b+'/'+c,cup);
      Object.assign(cup,{stage:'rooting',anchorCell:c,motherCell:c,varietyId:plant.varietyId,roots:0});
      message = CROPS.strawberry.varieties[plant.varietyId].name+' 기는줄기를 흙에 고정했어요.';
      break;
    }
    case 'water':{
      const plan=runnerWateringPlan(farm,id,b,cup);
      if(!plan)return reply(false,'살아 있는 딸기 새 포기가 있는 번식 화분에 물을 줄 수 있어요.');
      const key='runner/'+id+'/'+b+'/'+cup.anchorCell,beforeMoisture=cup.moisture;
      if(amount==='recommended'&&!plan.recommendedMl)return {...reply(false,wateringAdvice(plan)),key,waterCheck:true,
        status:plan.status,beforeMoisture,afterMoisture:beforeMoisture,appliedMl:0};
      if(amount!=='full'&&amount!=='recommended')return reply(false,'번식 화분에 줄 물의 양을 다시 골라 주세요.');
      if(beforeMoisture>=.98)return reply(false,'번식 화분의 흙이 충분히 촉촉해요.');
      const appliedMl=amount==='full'?(1-beforeMoisture)*plan.capacityMl:plan.recommendedMl;
      const afterMoisture=amount==='full'?1:beforeMoisture+appliedMl/plan.capacityMl;
      noteNativeWater(farm,key,beforeMoisture,afterMoisture);
      cup.moisture=afterMoisture;
      waterReceipt={key,beforeMoisture,afterMoisture,appliedMl};
      message='번식 화분에 물 '+Math.round(appliedMl)+' mL · 수분 '+Math.round(beforeMoisture*100)+'% → '+Math.round(afterMoisture*100)+'%';
      break;
    }
    case 'lift':
      if (cup.stage !== 'rooted') return reply(false,'새 포기의 뿌리가 다 내릴 때까지 기다려 주세요.');
      if (!transplant || transplant.held !== null) return reply(false,'운반 화분의 자리를 먼저 비워 주세요.');
      transplant.held = {cropId:'strawberry',varietyId:cup.varietyId,originRegion:id,source:'runner',trails:[],growth:NURSERY_GROWTH};
      moveCareLeaf(farm,'runner/'+id+'/'+b+'/'+cup.anchorCell,'carry/transplant',transplant.held,{moisture:cup.moisture});
      Object.assign(cup,empty(cup.revision,cup.moisture));
      message = '뿌리내린 딸기 모종을 떼어 운반 화분에 담았어요.';
      break;
    case 'clear':
      if (cup.stage !== 'wilted') return reply(false,'시든 기는줄기가 있을 때만 치울 수 있어요.');
      forgetCareOccupant(farm,'runner/'+id+'/'+b+'/'+cup.anchorCell,cup);
      Object.assign(cup,empty(cup.revision,cup.moisture));
      message = '시든 기는줄기를 걷어냈어요.';
      break;
    default: return reply(false,'번식 화분에서 할 일을 다시 골라 주세요.');
  }
  bump(cup);
  return {...reply(true,message),...waterReceipt,revision:cup.revision};
}

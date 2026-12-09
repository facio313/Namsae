import {pruneVisibleOrgan} from './plant-organ-growth.js';
import {careIdeal} from './plant-care-catalog.js';
import {rootFlowAt} from './plant-care-flow.js';
import {ROOT_WATER_ML,planForRootWater,projectedArrival,wateringAdvice} from './watering-dose.js';
import {forCareInterval,forgetCareOccupant,noteNativeWater,noteCareHarvest} from './plant-care-state.js';
import { DAY_SECONDS, REGIONS, getConditions } from './farm.js';
import { YEAR_DAYS } from './seasons.js';

export const FRUIT_TREES = {
  plum: {
    id:'plum', name:'자두', english:'Plum', regionId:'meadow', peakSeason:'summer', saplingPrice:8,
    varieties:{
      standard:{id:'standard',name:'반달자두',english:'Half Moon',matureDays:3.2,fruitDays:2.1,fruitCount:3,unitValue:3},
      early:{id:'early',name:'아침자두',english:'First Dawn',matureDays:2.6,fruitDays:1.5,fruitCount:2,unitValue:3},
    },
  },
  satsuma: {
    id:'satsuma', name:'온주밀감', english:'Satsuma mandarin', regionId:'coast', peakSeason:'winter', saplingPrice:10,
    varieties:{
      standard:{id:'standard',name:'금빛밀감',english:'Golden Bay',matureDays:3.8,fruitDays:2.4,fruitCount:4,unitValue:3},
      early:{id:'early',name:'햇결밀감',english:'Sun Kiss',matureDays:2.9,fruitDays:1.8,fruitCount:3,unitValue:3},
    },
  },
  apple: {
    id:'apple', name:'사과', english:'Apple', regionId:'highland', peakSeason:'autumn', saplingPrice:11,
    varieties:{
      standard:{id:'standard',name:'구름꿀사과',english:'Cloud Honey',matureDays:4.5,fruitDays:2.6,fruitCount:4,unitValue:4},
      early:{id:'early',name:'여울사과',english:'First Brook',matureDays:3.4,fruitDays:1.9,fruitCount:3,unitValue:4},
    },
  },
};

const stageNames = {rootstock:'갓 심은 묘목',sapling:'어린 나무',leaf:'잎이 자라는 중',bloom:'꽃이 핀 나무',fruit:'열매가 자라는 중',ripe:'수확 가능',dormant:'겨울 휴면'};
const weatherMoisture = {clear:-.0026,cloudy:-.0016,mist:-.0007,rain:.010,snow:.003};
const known = (table, id) => typeof id === 'string' && Object.hasOwn(table,id);
const unit = v => Number.isFinite(v) && v >= 0 && v <= 1;
const count = v => Number.isSafeInteger(v) && v >= 0;
const result = (ok,message,details={}) => ({ok,message,...details});
const byFruit = make => Object.fromEntries(Object.keys(FRUIT_TREES).map(id => [id,make(id)]));
const growthWaterCeiling=byFruit(id=>{
  const [low,high]=careIdeal('moisture',id);
  return (low+high)/200;
});
const byRegion = make => Object.fromEntries(Object.keys(REGIONS).map(id => [id,make(id)]));
const firstMorning = getConditions({elapsed:0},'meadow');
const calendarOffset = (firstMorning.hour*60+firstMorning.minute)*DAY_SECONDS/1440;

function newTree(fruitId,varietyId,maturity=0,ripeness=0) {
  return {fruitId,varietyId,maturity,ripeness,moisture:.72,pruned:false};
}

function starter(regionId) {
  const plant = Object.values(FRUIT_TREES).find(species => species.regionId === regionId);
  return [newTree(plant.id,'standard',1,.78),null];
}

function readTree(raw) {
  if (!raw || !known(FRUIT_TREES,raw.fruitId) || !known(FRUIT_TREES[raw.fruitId].varieties,raw.varietyId) ||
      !unit(raw.maturity) || !unit(raw.ripeness) || !unit(raw.moisture)) return null;
  return {
    fruitId:raw.fruitId,varietyId:raw.varietyId,maturity:raw.maturity,
    ripeness:raw.maturity===1 ? raw.ripeness : 0,moisture:raw.moisture,pruned:raw.pruned===true,
  };
}

export function restoreOrchard(raw,farm) {
  const current = count(farm?.elapsed) ? farm.elapsed : 0;
  const fresh = !raw;
  const orchard = {
    version:1,
    purchaseRevision:count(raw?.purchaseRevision) ? raw.purchaseRevision : 0,
    elapsed:count(raw?.elapsed) ? Math.min(raw.elapsed,current) : current,
    saplings:byFruit(id => count(raw?.saplings?.[id]) ? raw.saplings[id] : Number(fresh && id==='plum')),
    harvests:byFruit(id => {
      const source=raw?.harvests?.[id];
      return {standard:count(source?.standard)?source.standard:0,early:count(source?.early)?source.early:0};
    }),
    gardens:byRegion(id => fresh ? starter(id) : [readTree(raw?.gardens?.[id]?.[0]),readTree(raw?.gardens?.[id]?.[1])]),
  };
  if (farm) advanceOrchard(orchard,farm);
  return orchard;
}

export function dormantCanopy(tree,regionId,seasonId) {
  // Fruit already set keeps ripening on the branch. Leaf buds on bare deciduous
  // trees wait for spring, while evergreen satsumas can flower on the mild coast.
  return seasonId==='winter' && tree.ripeness < .40 &&
    !(tree.fruitId==='satsuma' && regionId==='coast');
}

function seasonRate(species,seasonId) {
  if (seasonId===species.peakSeason) return 1.28;
  return seasonId==='winter' ? .56 : 1;
}

export function orchardRootWater(start,weather,seconds,care,fruitId) {
  let rate=weatherMoisture[weather.weatherId];
  if (rate<0 && weather.seasonId==='summer') rate*=1.20;
  if (rate<0 && weather.seasonId==='winter') rate*=.72;
  if(care)rate=rate*(rate<0?care.evaporation:care.rain)+care.infiltration;
  const ceiling=growthWaterCeiling[fruitId]??1;
  if(rate===0)return {moisture:start,moistureTime:Math.min(start,ceiling)*seconds};
  const limit=rate>0?1:0;
  const changing=Math.min(seconds,(limit-start)/rate);
  const moisture=changing<seconds ? limit : Math.max(0,Math.min(1,start+rate*changing));
  // Extra stored water can delay the next dry spell. Only water up to the
  // species' growth ceiling contributes to growth during this interval.
  const from=Math.min(start,ceiling),to=Math.min(moisture,ceiling);
  const changingBelow=Math.min(changing,Math.abs((to-from)/rate));
  const moistureTime=changingBelow*(from+to)/2+(changing-changingBelow)*ceiling+(seconds-changing)*to;
  return {moisture,moistureTime};
}

function develop(tree,regionId,weather,seconds,care) {
  const species=FRUIT_TREES[tree.fruitId], variety=species.varieties[tree.varietyId];
  const {moisture,moistureTime}=orchardRootWater(tree.moisture,weather,seconds,care,tree.fruitId);
  tree.moisture=moisture;
  if (tree.ripeness===1) return;
  const climate=species.regionId===regionId ? 1.18 : .82;
  let growth=(seconds*.32 + moistureTime*.68)*climate*seasonRate(species,weather.seasonId)*care.growth;
  if (tree.maturity<1) {
    const full=variety.matureDays*DAY_SECONDS;
    const needed=(1-tree.maturity)*full;
    if (growth<needed) { tree.maturity+=growth/full;return; }
    tree.maturity=1;
    growth-=needed;
  }
  if (!dormantCanopy(tree,regionId,weather.seasonId)) {
    const rate=tree.pruned ? 1.18 : 1;
    tree.ripeness=Math.min(1,tree.ripeness+growth*rate/(variety.fruitDays*DAY_SECONDS));
  }
}

/** Synchronizes every orchard to the farm's whole-second gameplay clock, including cottage rests. */
export function advanceOrchard(orchard,farm) {
  if (!count(farm?.elapsed) || farm.elapsed<=orchard.elapsed) return;
  while (orchard.elapsed<farm.elapsed) {
    const remaining=farm.elapsed-orchard.elapsed, year=YEAR_DAYS*DAY_SECONDS;
    // Ripe fruit waits for the gardener. Once every tree is ripe, complete years
    // can be skipped: a full retained year has rain that saturates each root zone.
    if (remaining>=2*year && Object.values(orchard.gardens).every(rows=>rows.every(t=>!t || t.ripeness===1))) {
      orchard.elapsed+=(Math.floor(remaining/year)-1)*year;
      continue;
    }
    const seconds=Math.min(remaining, DAY_SECONDS-(orchard.elapsed+calendarOffset)%DAY_SECONDS);
    for (const [regionId,sites] of Object.entries(orchard.gardens)) {
      const weather=getConditions(orchard,regionId);
      for(const [slot,tree] of sites.entries()){
        if(tree)forCareInterval(farm,'tree/'+regionId+'/'+slot,tree.fruitId,orchard.elapsed,seconds,
          (span,care)=>develop(tree,regionId,weather,span,care),{varietyId:tree.varietyId});
      }
    }
    orchard.elapsed+=seconds;
  }
}

function stageOf(tree,regionId,seasonId) {
  if (tree.maturity<.12) return 'rootstock';
  if (tree.maturity<.78) return 'sapling';
  if (tree.maturity===1&&dormantCanopy(tree,regionId,seasonId)) return 'dormant';
  if (tree.maturity<1 || tree.ripeness<.10) return 'leaf';
  if (tree.ripeness<.40) return 'bloom';
  if (tree.ripeness<1) return 'fruit';
  return 'ripe';
}

export const canPruneOrchardTree = tree => !tree.pruned && tree.maturity>=.35 && tree.ripeness<.40;

export function orchardPhase(tree,regionId,seasonId){
  const stage=stageOf(tree,regionId,seasonId);
  return {stage,stageName:stageNames[stage]};
}

export function graftStage(branch,regionId,seasonId){
  if(dormantCanopy(branch,regionId,seasonId))return 'dormant';
  if(branch.union<1)return 'union';
  if(branch.ripeness<.10)return 'leaf';
  if(branch.ripeness<.40)return 'bloom';
  return branch.ripeness===1?'ripe':'fruit';
}

// Both cultivars draw from one rootstock. The crown with the greater
// current need sets the target, even when the other crown is dormant.
function stageWaterShift(stage){
  if(stage==='dormant')return -15;
  if(stage==='fruit')return 5;
  if(stage==='bloom')return 3;
  return 0;
}
export function orchardWaterRange(tree,branch,regionId,seasonId){
  let shift=stageWaterShift(stageOf(tree,regionId,seasonId));
  if(branch)shift=Math.max(shift,stageWaterShift(graftStage(branch,regionId,seasonId)));
  return careIdeal('moisture',tree.fruitId,tree.varietyId).map(value=>value+shift);
}

export function orchardWateringPlan(farm,regionId,slot,tree,branch=null){
  if(!tree)return null;
  const key='tree/'+regionId+'/'+slot,now=farm.elapsed;
  const seasonId=getConditions(farm,regionId).seasonId;
  const range=orchardWaterRange(tree,branch,regionId,seasonId);
  const flow=rootFlowAt(farm.plantCare?.soils[key],now);
  return planForRootWater(tree,ROOT_WATER_ML.tree,flow.pending,flow.duration,()=>{
    const inputs=[farm.plantCare,farm.plantCare?.revision,now,key,tree.moisture,tree.fruitId,tree.varietyId,flow.pending,flow.duration];
    return projectedArrival(tree,inputs,()=>{
      let moisture=tree.moisture,cursor=now;
      const end=now+flow.duration;
      while(cursor<end){
        const weather=getConditions({elapsed:cursor},regionId);
        const span=Math.min(end-cursor,DAY_SECONDS-(cursor+calendarOffset)%DAY_SECONDS);
        forCareInterval(farm,key,tree.fruitId,cursor,span,(seconds,care)=>{
          moisture=orchardRootWater(moisture,weather,seconds,care).moisture;
        },{varietyId:tree.varietyId});
        cursor+=span;
      }
      return moisture;
    });
  },range);
}
export function getOrchardTrees(orchard,farm,regionId=farm.regionId) {
  advanceOrchard(orchard,farm);
  if (!known(REGIONS,regionId)) return [];
  const {seasonId}=getConditions(farm,regionId);
  return orchard.gardens[regionId].map(tree => {
    if (!tree) return null;
    const variety=FRUIT_TREES[tree.fruitId].varieties[tree.varietyId];
    return {...tree,...orchardPhase(tree,regionId,seasonId),canPrune:canPruneOrchardTree(tree),
      fruitCount:variety.fruitCount+Number(tree.pruned),unitValue:variety.unitValue};
  });
}

function validSite(orchard,farm,slot) {
  advanceOrchard(orchard,farm);
  return known(REGIONS,farm.regionId) && (slot===0 || slot===1);
}
export function plantTree(orchard,farm,slot,fruitId,varietyId='standard') {
  if (!validSite(orchard,farm,slot) || !known(FRUIT_TREES,fruitId) || !known(FRUIT_TREES[fruitId].varieties,varietyId))
    return result(false,'심을 자리와 묘목 품종을 골라 주세요.');
  if (orchard.gardens[farm.regionId][slot]) return result(false,'이 자리에는 이미 과일나무가 있어요.');
  if (orchard.saplings[fruitId]<=0) return result(false,'이 과종의 묘목이 필요해요.');
  forgetCareOccupant(farm,'tree/'+farm.regionId+'/'+slot);
  orchard.saplings[fruitId]--;
  orchard.gardens[farm.regionId][slot]=newTree(fruitId,varietyId);
  return result(true,FRUIT_TREES[fruitId].varieties[varietyId].name+' 묘목을 심었어요.');
}

export function buySapling(orchard,farm,fruitId,expectedRevision=orchard.purchaseRevision) {
  if (expectedRevision!==orchard.purchaseRevision) return result(false,'묘목 보관함이 바뀌었어요. 수량을 다시 확인해 주세요.');
  if (!known(FRUIT_TREES,fruitId)) return result(false,'묘목을 골라 주세요.');
  const species=FRUIT_TREES[fruitId];
  if (farm.coins<species.saplingPrice) return result(false,'묘목을 살 동전이 부족해요.');
  farm.coins-=species.saplingPrice;
  orchard.saplings[fruitId]++;
  orchard.purchaseRevision++;
  return result(true,species.name+' 묘목 한 그루를 받았어요.');
}

export function waterTree(orchard,farm,slot,amount='recommended',branch=null) {
  const tree=validSite(orchard,farm,slot) && orchard.gardens[farm.regionId][slot];
  if (!tree) return result(false,'물을 줄 나무가 없어요.');
  const plan=orchardWateringPlan(farm,farm.regionId,slot,tree,branch),key='tree/'+farm.regionId+'/'+slot;
  const beforeMoisture=tree.moisture;
  if(amount==='recommended'&&!plan.recommendedMl)return result(false,wateringAdvice(plan),
    {waterCheck:true,key,status:plan.status,beforeMoisture,afterMoisture:beforeMoisture,appliedMl:0});
  if(amount!=='recommended'&&amount!=='full')return result(false,'나무에 줄 물의 양을 다시 골라 주세요.');
  if(beforeMoisture>=.98)return result(false,'나무 밑 흙이 이미 촉촉해요.');
  const appliedMl=amount==='full'?(1-beforeMoisture)*plan.capacityMl:plan.recommendedMl;
  const afterMoisture=amount==='full'?1:beforeMoisture+appliedMl/plan.capacityMl;
  noteNativeWater(farm,key,beforeMoisture,afterMoisture);
  tree.moisture=afterMoisture;
  if(branch)branch.moisture=afterMoisture;
  const message=(branch?'원줄기와 접가지의 공동 뿌리':'나무 뿌리')+'에 물 '+Math.round(appliedMl).toLocaleString('ko-KR')+' mL · 수분 '+
    Math.round(beforeMoisture*100)+'% → '+Math.round(afterMoisture*100)+'%';
  return result(true,message,{key,beforeMoisture,afterMoisture,appliedMl});
}

export function pruneTree(orchard,farm,slot) {
  const tree=validSite(orchard,farm,slot) && orchard.gardens[farm.regionId][slot];
  if (!tree) return result(false,'가지를 다듬을 나무가 없어요.');
  if (tree.pruned) return result(false,'이번 결실을 위한 가지치기를 마쳤어요.');
  if (!canPruneOrchardTree(tree)) return result(false,'가지가 자란 뒤, 열매가 맺히기 전에 다듬어 주세요.');
  const regionId=farm.regionId, address={kind:'tree',regionId,slot};
  const site={key:'tree/'+regionId+'/'+slot,address,cropId:tree.fruitId,varietyId:tree.varietyId,growth:tree.maturity,moisture:tree.moisture};
  pruneVisibleOrgan(farm,site,{development:orchardPhase(tree,regionId,getConditions(farm,regionId).seasonId)},'branch',.52);
  tree.pruned=true;
  return result(true,'가지를 다듬었어요. 다음 수확에는 열매가 하나 더 맺혀요.');
}

export function harvestTree(orchard,farm,slot) {
  const tree=validSite(orchard,farm,slot) && orchard.gardens[farm.regionId][slot];
  if (!tree || tree.ripeness<1) return result(false,'수확할 만큼 익은 열매가 없어요.');
  const variety=FRUIT_TREES[tree.fruitId].varieties[tree.varietyId];
  const quantity=variety.fruitCount+Number(tree.pruned), coins=quantity*variety.unitValue;
  orchard.harvests[tree.fruitId][tree.varietyId]+=quantity;
  farm.coins+=coins;
  const careHarvest=noteCareHarvest(farm,'tree/'+farm.regionId+'/'+slot,tree.fruitId,quantity,{
    varietyId:tree.varietyId,moisture:tree.moisture,bonuses:tree.pruned?{pruning:1}:{},
  });
  tree.ripeness=0;tree.pruned=false;
  return result(true,variety.name+' '+quantity+'개 수확 · 동전 +'+coins,{quantity,coins,...(careHarvest?{careHarvest}:{})});
}

import {readWetRoots} from './root-wetness.js';
import {ROOT_WATER_ML} from './watering-dose.js';
import {pruneVisibleOrgan} from './plant-organ-growth.js';
import {BED_SURFACE_POINTS,setSurfaceLevel,validWaterSpot} from './soil-water-spots.js';
import {caseWateringPlan,readTravelCaseCare} from './travel-plants.js';
import {prepareTrialWork,recordTrialWork} from './cultivar-trial.js';
import {orchardPhase,orchardWaterRange,orchardWateringPlan} from './orchard.js';
import {graftPhase} from './orchard-grafts.js';
import {volcanicPhase} from './volcanic-garden.js';
import {readMistRoots} from './mist-roots.js';
import {careWindBearing,WIND_SIDES,windDirectionName} from './garden-wind.js';
import {observeCareWork} from './plant-care-history.js';
import {coverPlantGrid,coverPlantCount} from './cover-layout.js';
import {BORDER_CROWNS} from './border-layout.js';
import {RICE_COLS,RICE_HILLS} from './rice-paddy-layout.js';
import {coverFieldKey,riceParentKey} from './care-address.js';
import {coverReservoirFlow,coverWaterShare,rootFlowAt} from './plant-care-flow.js';
import {RUNNER_REVISION_STEP,runnerWateringPlan} from './strawberry-runners.js';
import {TRAY_LIMIT,LIFT_TRAY_AT,trayWateringPlan} from './seed-trays.js';
import {wingWateringPlan} from './conservatory.js';
import {NURSERY_GROWTH} from './transplant.js';
import {careObservations} from './plant-care-observations.js';
import {copyCareSimulation,advanceCareSimulation} from './plant-care-forecast.js';
import {careHabitat,careWeather,effectiveScreen,surfaceWaterAt,surfaceRainFraction,wetSurface,localSurfaceMoisture,waterLayerLabels,careSoilLayers} from './plant-care-water.js';
import {getConditions,getWateringPlan} from './farm.js';
import {coverWateringPlan} from './cover-crops.js';
import {borderWateringPlan} from './flower-borders.js';
import {careAddress,careSiteKey,carePeers,resolveCareSite} from './care-sites.js';
import {CARE_ACTIONS,CARE_METRICS,CARE_NUTRIENTS,CARE_NUTRIENT_PHASES,nutrientStress,careIdeal,idealForReading,careSkill,limit} from './plant-care-catalog.js';
import {emptyPlantCare,creditCareWork,soilAt,retainSoilChanges,amendedSoil,careFactorsAt,nativeAir,pestTargets,leafAt,siteFeedings,careOccupantRevision} from './plant-care-state.js';
export {CARE_ACTIONS,CARE_METRICS,careSkill,careIdeal};

const metricIds=Object.keys(CARE_METRICS);
const distance=(s,t)=>Math.hypot(s.position.x-t.position.x,s.position.z-t.position.z);
function adjacent(a,b){
  if(a.zone!==b.zone)return false;
  const p=a.address,q=b.address;
  if(p.kind==='bed'||p.kind==='runner'){
    const row=Math.abs(Math.floor(p.cell/3)-Math.floor(q.cell/3)),col=Math.abs(p.cell%3-q.cell%3);
    return p.kind==='runner'||q.kind==='runner'?p.cell===q.cell:row+col===1;
  }
  if(p.kind==='rice'&&(p.hill!==undefined||q.hill!==undefined)){
    return p.slot===q.slot&&Number.isInteger(p.hill)&&Number.isInteger(q.hill)&&
      Math.abs(p.hill%RICE_COLS-q.hill%RICE_COLS)+Math.abs(Math.floor(p.hill/RICE_COLS)-Math.floor(q.hill/RICE_COLS))===1;
  }
  if(p.kind==='cover'){
    if(q.kind!=='cover'||p.bed!==q.bed)return false;
    const u=coverPlantGrid(a.cropId,p.tuft),v=coverPlantGrid(b.cropId,q.tuft);
    return Boolean(u&&v&&Math.abs(u.row-v.row)+Math.abs(u.col-v.col)===1);
  }
  if(p.kind==='border')return q.kind==='border'&&p.bed===q.bed&&Math.abs(p.crown-q.crown)===1;
  if(p.kind==='pot')return distance(a,b)<=3.2;
  if(p.kind==='tray')return Math.abs(p.slot-q.slot)===1;
  return distance(a,b)<=(p.kind==='rice'?5.2:4.15);
}
function sitesAt(ctx,anchor){
  return carePeers(ctx,anchor).map(a=>resolveCareSite(ctx,a)).filter(Boolean);
}
// Add the nearest touching plant repeatedly. A custom list can arrive in any
// order but must contain a path back to the anchor through selected plants.
export function careSelection(ctx,anchor,requested=1,addresses){
  const site=resolveCareSite(ctx,anchor),capacity=careSkill(ctx?.farm).capacity;
  if(Array.isArray(requested)){addresses=requested;requested=addresses.length;}
  const count=limit(Number.isSafeInteger(requested)?requested:1,1,capacity);
  const result={anchor:site?.address??careAddress(anchor),targets:[],capacity,requested:count};
  if(!site)return result;
  const allowed=Array.isArray(addresses)?new Set(addresses.map(careSiteKey).filter(Boolean)):null;
  let rest=sitesAt(ctx,anchor).filter(s=>s.key!==site.key&&(!allowed||allowed.has(s.key)));
  const selected=[site];
  while(selected.length<count){
    const next=rest.filter(s=>selected.some(t=>adjacent(t,s))).sort((a,b)=>distance(a,site)-distance(b,site)||a.key.localeCompare(b.key))[0];
    if(!next)break;
    selected.push(next);rest=rest.filter(s=>s.key!==next.key);
  }
  result.targets=selected.map(s=>s.address);
  return result;
}
function activeSelection(ctx,selection){
  if(selection&&typeof selection==='object'&&Object.hasOwn(selection,'anchor'))return careSelection(ctx,selection.anchor,selection.requested??selection.targets?.length,selection.targets);
  return careSelection(ctx,selection);
}
function feedingNotes(feedings,site,development){
  if(!feedings)return {};
  const notes={};
  for(const [id,sample] of Object.entries(feedings)){
    const args=[site.cropId,site.varietyId,sample.growth,sample.phase];
    notes[id]={...sample,ideal:careIdeal(id,...args),
      ...(sample.phase?{phaseLabel:CARE_NUTRIENT_PHASES[sample.phase],growthLabel:development?.growthLabel??'생장'}:{}),
      rateChange:100*(nutrientStress(id,sample.before,...args)-nutrientStress(id,sample.after,...args))};
  }
  return notes;
}
function propagationStage(site){
  const kind=site.address.kind,progress=site.growth;
  if(kind==='runner'){
    const stage=site.plant.stage,canLift=stage==='rooted';
    return {kind,stage,stageName:canLift?'뿌리내림 완료':'새 뿌리 내리는 중',
      progress,limit:1,liftAt:1,canLift,transplantGrowth:NURSERY_GROWTH};
  }
  if(kind==='tray'){
    const canLift=progress>=LIFT_TRAY_AT,full=progress>=TRAY_LIMIT;
    return {kind,stage:full?'full':canLift?'ready':'rooting',stageName:full?'상자 생장 한도':canLift?'옮길 수 있는 모종':'뿌리 내리는 중',
      progress,limit:TRAY_LIMIT,liftAt:LIFT_TRAY_AT,canLift,transplantGrowth:progress};
  }
}
// Maturity, graft union and rooting are distinct clocks. A fully rooted
// daughter has no flower, and a mature deciduous tree can still be dormant.
const orchardGrowthLabels={tree:'원줄기 성체화',graft:'접가지 유합'};
function nativeDevelopment(site,seasonId,propagation,travelCase){
  const {kind,regionId}=site.address;
  let native,growthLabel;
  if(kind==='runner'){native=propagation;growthLabel='번식컵 뿌리내림';}
  else if(kind==='tree'){native=orchardPhase(site.plant,regionId,seasonId);growthLabel=orchardGrowthLabels.tree;}
  else if(kind==='graft'){native=graftPhase(site.plant,regionId,seasonId);growthLabel=orchardGrowthLabels.graft;}
  else if(kind==='island'){native=volcanicPhase(site.plant);growthLabel='모주 생장';}
  else if(kind==='case'){native=travelCase;growthLabel='모주 생장';}
  else return;
  const {stage,stageName}=native;
  const storage=travelCase?.origin==='mist'&&(stage==='bulking'||stage==='ripe');
  let nutrientPhase='leaf';
  if(stage==='dormant')nutrientPhase='rest';
  else if(storage)nutrientPhase='storage';
  else if(kind==='runner'||['union','sprout','rootstock'].includes(stage)||stage==='sapling'&&site.growth<.30)nutrientPhase='root';
  else if(['bloom','fruit','ripe'].includes(stage))nutrientPhase='fruit';
  return {stage,stageName,nutrientPhase,growthLabel};
}
export {readSite as readOrganCare};
function sharingBranch(ctx,site){
  const {regionId,slot}=site.address;
  return (ctx.grafts??ctx.extensions?.grafts)?.gardens[regionId]?.[slot]??null;
}
function readSite(ctx,site,overrides){
  const at=ctx.farm.elapsed,climate=careWeather(site,at),state=ctx.farm.plantCare;
  site={...careHabitat(ctx.farm,site.key),...site};
  const soil=overrides?.soils.get(site.soilKey)??soilAt(state,site.soilKey,at,site),measured=amendedSoil(soil,site);
  const water=overrides?.waters.get(site.waterKey)?.value??site.moisture;
  const mist=site.address.kind==='mist'?(ctx.mistGarden??ctx.extensions?.mistGarden):null;
  const mistRoots=mist?readMistRoots(site.plant,mist.drain,water):null;
  const propagation=propagationStage(site);
  const travelCase=site.address.kind==='case'?readTravelCaseCare(site.waterStore,at,site.gardenId):null;
  const development=nativeDevelopment(site,climate.seasonId,propagation,travelCase);
  const isTree=site.address.kind==='tree'||site.address.kind==='graft';
  const moistureRange=isTree?orchardWaterRange(site.waterStore,sharingBranch(ctx,site),site.address.regionId,climate.seasonId):null;
  const actual={...site,moisture:water},air=nativeAir(actual,climate,measured,at);
  const pressure=pestTargets(site,measured,air,water,true);
  const leaf=overrides?.leaves.get(site.key)??leafAt(state,actual,at);
  const surface=surfaceWaterAt(actual,measured,at);
  const field=coverFieldKey(site.key,site.cropId),ground=(overrides?.forecastFarm?.plantCare??state)?.soils[field];
  const flow=rootFlowAt(soil,at,ground,ground?coverWaterShare(field,site.cropId):0);
  const infiltration={pending:flow.pending*100,duration:flow.duration,...(field?coverReservoirFlow(overrides?.forecastFarm?.plantCare??state,site.address,site.cropId,at):{})};
  const factors=careFactorsAt(overrides?.forecastFarm??ctx.farm,site.key,site.cropId,at,
    {soilKey:site.soilKey,varietyId:site.varietyId,identity:site.plantIdentity,exposure:site.exposure,covered:site.covered});
  const bearing=careWindBearing(actual,climate),wind={bearing,from:windDirectionName(bearing),
    facing:soil.screenFacing??'auto',shelter:effectiveScreen(actual,soil,climate)/3};
  const physiology={growthRate:factors.growth*100,dryingRate:factors.evaporation*100,rainRate:factors.rain*100};
  const readings={surfaceMoisture:surface.level*100,moisture:water*100,...(mistRoots?{waterlogging:mistRoots.waterlogging,rootGrowth:mistRoots.rootGrowth}:{}),...measured.values,...air,pests:leaf.pests,disease:leaf.disease,pestRisk:pressure.pests,diseaseRisk:pressure.disease};
  return {address:site.address,key:site.key,label:site.label,name:site.name,speciesName:site.speciesName,
    cropId:site.cropId,varietyId:site.varietyId,growth:site.growth,fruitProgress:site.fruitProgress??null,moisture:water,climate,
    ...(site.readPollination?{pollination:site.readPollination(water)}:{}),...(site.readCover?{cover:site.readCover()}:{}),...(mistRoots?{mistRoots}:{}),
    ...(travelCase?{travelCase}:{}),...(propagation?{propagation}:{}),...(development?{development}:{}),...(moistureRange?{moistureRange}:{}),
    physiology,wind,nutrition:feedingNotes(siteFeedings(overrides?.forecastFarm?.plantCare??state,site,at),site,development),bedCare:{mulchSeconds:Math.max(0,site.nativeMulchUntil-at),compostHarvests:site.compostCharges},readings,settings:{...soil.settings},riskDrivers:pressure.drivers,soil,leaf,surface,layers:careSoilLayers(site),infiltration,indoor:site.indoor,covered:site.covered,exposure:site.exposure,precipitationAccess:surfaceRainFraction(site,climate.weatherId),
    signs:{bite:leaf.pests/100,spots:leaf.disease/100,saltCrust:limit((measured.values.salinity-20)/65,0,1),
      pallor:limit((careIdeal('nitrogen',site.cropId,site.varietyId,site.growth)[0]-measured.values.nitrogen)/45,0,1)}};
}
function summarize(rows){
  if(!rows.length)return [];
  return metricIds.filter(id=>rows.every(r=>Number.isFinite(r.readings[id]))&&(id!=='surfaceMoisture'||rows.some(r=>r.address.kind!=='rice'))).map(id=>{
    const m=CARE_METRICS[id],values=rows.map(r=>r.readings[id]);
    const ideals=rows.map(r=>idealForReading(id,r));
    const deviations=values.map((v,i)=>v<ideals[i][0]?'low':v>ideals[i][1]?'high':'ok');
    const ideal=[Math.max(...ideals.map(b=>b[0])),Math.min(...ideals.map(b=>b[1]))];
    const names=waterLayerLabels(rows[0].address.kind);
    const label=id==='moisture'?names.root:id==='surfaceMoisture'?names.surface:m.label;
    return {id,...m,label,precision:m.precision??0,value:values.reduce((a,b)=>a+b,0)/values.length,
      low:Math.min(...values),high:Math.max(...values),ideal:ideal[0]<=ideal[1]?ideal:null,ideals,
      status:deviations.every(v=>v===deviations[0])?deviations[0]:'mixed'};
  });
}
const riceWords={
  water:{label:'논물 대기',description:'같은 논의 벼가 쓰는 수위를 올립니다. 어린 벼와 이삭이 팬 벼의 적정 수위가 다릅니다.'},
  drain:{label:'논물 빼기',description:'같은 논의 물을 빼 수위를 낮추고 고른 벼 자리의 배수성을 높입니다.'},
  rinse:{label:'논흙 염류 씻기',description:'고른 벼 자리의 염류와 남은 양분을 씻습니다. 흘려 넣은 물은 같은 논 전체의 수위에 보탭니다.'},
};
function siteAction(action,site){
  if(site?.address.kind!=='rice')return action;
  const local=riceWords[action.id];
  if(!local)return action;
  const rule=action.scopeRule;
  return {...action,...local,scopeRule:rule?{...rule,label:rule.metricId==='moisture'?
    '논 수위 · 생육 단계 적정 범위 '+(rule.direction==='below'?'미만':'초과'):rule.label}:null};
}
function wateringPlanAt(ctx,site){
  const {kind,regionId,wing}=site.address;
  if(kind==='bed'||kind==='pot')return getWateringPlan(site.plant,ctx.farm,site.key);
  if(kind==='cover')return coverWateringPlan(ctx.farm,regionId,site.plant);
  if(kind==='runner')return runnerWateringPlan(ctx.farm,regionId,site.address.bed,site.plant);
  if(kind==='case')return caseWateringPlan(ctx.farm,regionId,site.waterStore);
  if(kind==='border')return borderWateringPlan(ctx.borders??ctx.extensions.borders,ctx.farm,regionId,site.address.bed);
  if(kind==='tree'||kind==='graft')return orchardWateringPlan(ctx.farm,regionId,site.address.slot,site.waterStore,sharingBranch(ctx,site));
  if(kind==='tray')return trayWateringPlan(ctx.seedTrays??ctx.extensions.seedTrays,ctx.farm,regionId);
  if(kind==='hall')return wingWateringPlan(ctx.conservatory??ctx.extensions.conservatory,ctx.farm,wing);
}
export function inspectPlantCare(ctx,input){
  const selection=activeSelection(ctx,input),sites=selection.targets.map(a=>resolveCareSite(ctx,a)).filter(Boolean);
  const wateringPlans=new Map();
  const targets=sites.map(site=>{
    const row=readSite(ctx,site);
    if(!wateringPlans.has(site.waterKey))wateringPlans.set(site.waterKey,wateringPlanAt(ctx,site));
    const plan=wateringPlans.get(site.waterKey);
    if(plan)row.wateringPlan=plan;
    return row;
  });
  const metrics=summarize(targets),selected=new Set(sites.map(s=>s.key));
  const candidates=sitesAt(ctx,selection.anchor).map(s=>({address:s.address,key:s.key,name:s.name,label:s.label,
    selected:selected.has(s.key),reachable:selected.has(s.key)||sites.some(t=>adjacent(t,s))}));
  return {selection,targets,candidates,metrics,actions:Object.values(CARE_ACTIONS).filter(a=>a.id!=='sprinkle'||sites.every(s=>s.address.kind!=='rice')).map(a=>siteAction(a,sites[0])),findings:careObservations(metrics,targets,ctx.farm.elapsed,ctx.farm.plantCare?.log),
    skill:careSkill(ctx.farm),coins:ctx.farm.coins};
}

const soilDeltas={
  drain:{drainage:[3,6,10]},loosen:{compaction:[-7,-15,-24],drainage:[3,6,10]},
  compost:{organic:[7,14,22],nitrogen:[3,6,9],phosphorus:[2,4,6],potassium:[2,4,6]},
  lime:{ph:[.16,.32,.5]},acidify:{ph:[-.16,-.32,-.5]},
  clean:{pollution:[-8,-17,-28],organic:[-1,-3,-5]},
  rinse:{salinity:[-7,-16,-27],pollution:[-1,-2,-3],nitrogen:[-2,-4,-6],phosphorus:[-.8,-1.6,-2.5],potassium:[-1.2,-2.4,-3.6]},
  feedN:{nitrogen:[6,14,24],salinity:[1,3,6]},feedP:{phosphorus:[6,14,24],salinity:[1,3,6]},
  feedK:{potassium:[6,14,24],salinity:[1,3,6]},
};
const waterDeltas={water:[.14,.28,.46],drain:[-.09,-.2,-.32],rinse:[.10,.20,.27],mist:[.01,.02,.035]};
const plantSerials=new WeakMap();let nextSerial=0;
function occupantKey(site){
  if(!plantSerials.has(site.plant))plantSerials.set(site.plant,++nextSerial);
  return [site.key,site.cropId,site.varietyId,site.plantIdentity,plantSerials.get(site.plant),careOccupantRevision(site.plant)];
}
export {usableHere as canTendSite};
function usableHere(ctx,site){
  if(ctx.farm.regionId!==site.gardenId)return false;
  const island=ctx.volcanicGarden??ctx.extensions?.volcanicGarden,mist=ctx.mistGarden??ctx.extensions?.mistGarden;
  if(site.address.kind==='island')return island?.visiting===true;
  if(site.address.kind==='mist')return mist?.visiting===true;
  return !island?.visiting&&!mist?.visiting;
}
const failed=(message,extra={})=>({ok:false,message,cost:0,waterCost:0,affected:0,skipped:0,changes:[],token:null,...extra});
function waterRevision(ctx,site){
  const kind=site.address.kind;
  if(kind==='case')return {owner:ctx.travelPlants??ctx.extensions?.travelPlants,step:1};
  if(kind==='runner')return {owner:site.plant,step:RUNNER_REVISION_STEP};
  if(['rice','island','mist','cover'].includes(kind))return {owner:site.waterStore,step:1};
  return null;
}
function recordInterventions(ctx,draft,site,row,action,dose,facing,waterSpot){
  const slot=dose-1,id=action.id,soil=structuredClone(row.soil),surface={...row.surface};
  const changedSoil=[];
  let ground=false;
  if(action.settings){
    ground=soil.settings[id]!==dose;soil.settings[id]=dose;
    if(id==='screen'){
      ground=ground||(soil.screenFacing??'auto')!==facing;
      if(facing==='auto')delete soil.screenFacing;else soil.screenFacing=facing;
    }
    if(ground&&soil.gearMask!==undefined)soil.gearMask|=1<<['mulch','shade','screen','vent'].indexOf(id);
  }
  if(id==='mist'){const wet=Math.min(50,soil.mist+[6,13,21][slot]);ground=wet!==soil.mist;soil.mist=wet;}
  for(const [key,deltas] of Object.entries(soilDeltas[id]??{})){
    const m=CARE_METRICS[key],value=limit(soil.values[key]+deltas[slot],m.min,m.max);
    if(value!==soil.values[key]){ground=true;changedSoil.push(key);}
    soil.values[key]=value;
  }
  if(site.address.kind!=='rice'){
    if(id==='sprinkle')ground=wetSurface(surface,soil,[.20,.37,.56][slot],waterSpot)||ground;
    if(id==='water'&&site.moisture<1||id==='mist'||id==='rinse'){
      const splash=(id==='mist'?.031:id==='rinse'?.09:.015)*dose;
      const change=Math.min(1-surface.level,splash);
      setSurfaceLevel(surface,surface.level+change);ground=ground||change>1e-8;
    }
    if(id==='drain'){
      const left=Math.max(0,surface.level-.10*dose);
      ground=ground||left<surface.level;
      surface.pending*=surface.level>0?left/surface.level:0;
      setSurfaceLevel(surface,left);
      if(surface.pending===0)surface.duration=0;
    }
    if(ground)soil.surface=surface;
  }
  if(ground&&!draft.soils.has(site.soilKey))
    draft.soils.set(site.soilKey,retainSoilChanges(ctx.farm.plantCare,site.soilKey,site,soil,changedSoil));
  let water=false,leaf=false;
  if(waterDeltas[id]){
    const value=limit(site.moisture+waterDeltas[id][slot],0,1);
    water=Math.abs(value-site.moisture)>1e-8;
    if(water&&!draft.waters.has(site.waterKey))draft.waters.set(site.waterKey,{field:site.waterField,store:site.waterStore,value,revision:waterRevision(ctx,site)});
  }
  if(id==='removePests'||id==='pruneSick'){
    const l={...row.leaf},k=action.metricId;
    if(l[k]>.25&&(id!=='pruneSick'||site.growth>=.10)){
      l[k]=Math.max(0,l[k]-[7,15,26][slot]);
      if(id==='pruneSick')l.prune=Math.min(100,l.prune+[3,8,17][slot]);
      draft.leaves.set(site.key,l);leaf=true;
    }
  }
  if((ground||water)&&!draft.leaves.has(site.key))draft.leaves.set(site.key,{...row.leaf});
  if(ground&&CARE_NUTRIENTS.some(k=>soilDeltas[id]?.[k])){
    const measured=amendedSoil(soil,{compostCharges:row.bedCare.compostHarvests}).values;
    const leaf=draft.leaves.get(site.key),feedings={...leaf.feedings};
    for(const metric of CARE_NUTRIENTS){
      const before=row.readings[metric],after=measured[metric];
      if(soilDeltas[id][metric]&&before!==after)feedings[metric]={at:ctx.farm.elapsed,growth:site.growth,before,after,
        ...(row.development?{phase:row.development.nutrientPhase}:{})};
    }
    if(Object.keys(feedings).length)leaf.feedings=feedings;
  }
  return ground||water||leaf;
}
function siteDecision(site,row,rule,scope,waterSpot){
  const {key,address,name,label}=site,result={key,address,name,label,reading:null,ideal:null,reason:'selected'};
  if(!rule)return result;
  result.reading=waterSpot?localSurfaceMoisture(row,waterSpot):row.readings[rule.metricId];
  result.ideal=idealForReading(rule.metricId,row);
  result.delta=result.reading-result.ideal[rule.direction==='below'?0:1];
  const needed=rule.direction==='below'?result.delta<0:result.delta>0;
  if(scope==='needed'&&!needed)result.reason='outside-rule';
  return result;
}
function changedMetrics(before,after){
  const old=summarize(before),next=summarize(after);
  return next.flatMap((m,i)=>Math.abs(m.value-old[i].value)>.0001||m.low!==old[i].low||m.high!==old[i].high?
    [{id:m.id,label:m.label,before:old[i].value,after:m.value,unit:m.unit,precision:m.precision,beforeLow:old[i].low,
      beforeHigh:old[i].high,afterLow:m.low,afterHigh:m.high}]:[]);
}
const physiologyNames={growthRate:'돌봄 생장 배율',dryingRate:'흙 마름 배율',rainRate:'빗물 유입 배율'};
function rateChanges(before,after){
  return Object.entries(physiologyNames).map(([id,label])=>{
    const from=before.map(r=>r.physiology[id]),to=after.map(r=>r.physiology[id]);
    return {id,label,unit:'%',precision:1,before:from.reduce((n,v)=>n+v,0)/from.length,
      after:to.reduce((n,v)=>n+v,0)/to.length,beforeLow:Math.min(...from),beforeHigh:Math.max(...from),
      afterLow:Math.min(...to),afterHigh:Math.max(...to),baseline:100};
  });
}
function sideEffects(ctx,sites,active,draft,action){
  const applies=new Set(active.map(s=>s.key)),selected=new Set(sites.map(s=>s.key)),water=new Set(draft.waters.keys());
  if(action.id==='sprinkle')for(const s of active)water.add(s.waterKey);
  const peers=sitesAt(ctx,sites[0].address);
  for(const s of active)if(s.address.kind==='rice'&&s.address.hill===undefined){
    for(let hill=0;hill<RICE_HILLS;hill++){const p=resolveCareSite(ctx,{...s.address,hill});if(p)peers.push(p);}
  }
  const shared=new Map();
  for(const peer of peers){
    if(applies.has(peer.key))continue;
    const waterChanges=water.has(peer.waterKey),soilChanges=draft.soils.has(peer.soilKey)||draft.soils.has(riceParentKey(peer.soilKey));
    if(!waterChanges&&!soilChanges)continue;
    const kind=waterChanges?(action.id==='sprinkle'?'infiltration':'water'):'soil';
    shared.set(peer.key,{key:peer.key,address:peer.address,label:peer.label,name:peer.name,kind,selected:selected.has(peer.key)});
  }
  return [...shared.values()];
}
// A root pour changes one reservoir. A sprinkle wets only each selected patch.
function measuredPour(ctx,sites,decisions,before,after,actionId){
  if(actionId!=='water'&&actionId!=='sprinkle')return;
  const surface=actionId==='sprinkle',counted=new Set();
  let total=0;
  for(const [i,site] of sites.entries()){
    if(decisions[i].reason!=='apply')continue;
    const {kind,regionId,bed}=site.address,key=surface?site.soilKey:site.waterKey;
    if(counted.has(key))continue;
    let capacity=ROOT_WATER_ML[kind];
    if(kind==='graft')capacity=ROOT_WATER_ML.tree;
    if(kind==='border'&&surface)capacity/=BORDER_CROWNS;
    if(kind==='tray'&&surface)capacity/=site.waterStore.cells.length;
    if(kind==='hall')capacity=ROOT_WATER_ML.bed*(surface?1:site.waterStore.plots.length);
    if(kind==='cover'){
      capacity=ROOT_WATER_ML.bed*ctx.farm.regions[regionId].beds[bed].length;
      if(surface)capacity/=coverPlantCount(site.cropId);
    }
    if(!capacity)continue;
    counted.add(key);
    const gain=surface?after[i].surface.level-before[i].surface.level:after[i].moisture-before[i].moisture;
    const volume=gain*capacity;
    if(kind==='bed'||kind==='pot')decisions[i].appliedMl=Math.round(volume);
    total+=volume;
  }
  if(counted.size)return Math.round(total);
}
function plan(ctx,selection,actionId,dose,options={}){
  const farm=ctx?.farm,scope=options?.scope??'all';
  let action=Object.hasOwn(CARE_ACTIONS,actionId)?CARE_ACTIONS[actionId]:null;
  if(farm?.plantCare?.revision===Number.MAX_SAFE_INTEGER)return {result:failed('저장 가능한 돌봄 기록의 한도에 닿았습니다.')};
  if(!farm||!action||!action.doses.some(d=>d.value===dose))return {result:failed('사용할 수 없는 작업이나 강도입니다.')};
  if(scope!=='all'&&(scope!=='needed'||!action.scopeRule))return {result:failed('이 작업에서 사용할 수 없는 처리 범위입니다.')};
  const requestedFacing=options?.facing;
  if(requestedFacing!==undefined&&(actionId!=='screen'||typeof requestedFacing!=='string'||!Object.hasOwn(WIND_SIDES,requestedFacing)))
    return {result:failed('바람막이를 놓을 방향을 골라 주세요.')};
  const screen=actionId==='screen',preserveFacing=screen&&dose>0&&requestedFacing===undefined;
  const chosen=activeSelection(ctx,selection),sites=chosen.targets.map(a=>resolveCareSite(ctx,a)).filter(Boolean);
  if(!sites.length)return {result:failed('이 자리에 자라는 식물이 없습니다.')};
  const waterSpot=options?.waterSpot;
  if(waterSpot!==undefined&&(actionId!=='sprinkle'||sites.length!==1||chosen.requested!==1||
      selection?.requested>1||Array.isArray(selection?.targets)&&(selection.targets.length!==1||careSiteKey(selection.targets[0])!==sites[0].key)||
      !validWaterSpot(waterSpot,sites[0].key)))
    return {result:failed('한 포기의 채소밭 안에서 겉흙을 적실 자리를 골라 주세요.')};
  if(actionId==='sprinkle'&&sites.some(s=>s.address.kind==='rice'))return {result:failed('논에서는 논 수위와 물꼬를 조절해 주세요.')};
  if(sites.some(s=>!usableHere(ctx,s)))return {result:failed('식물이 있는 재배지로 이동해 주세요.')};
  action=siteAction(action,sites[0]);
  const draft={soils:new Map(),leaves:new Map(),waters:new Map()},before=sites.map(s=>readSite(ctx,s));
  const facings=screen?before.map(r=>dose===0?'auto':requestedFacing??r.wind.facing):[];
  const facing=facings.every(v=>v===facings[0])?facings[0]:null;
  // Apply the condition inside the already validated connected group. Two
  // thirsty plants may be separated by a sufficiently watered neighbour.
  const decisions=sites.map((s,i)=>{
    const d=siteDecision(s,before[i],action.scopeRule,scope,waterSpot),n=waterSpot?d.reading:before[i].readings[action.metricId];
    return {...d,primaryBefore:n,primaryAfter:n,
      ...(before[i].pollination?{pollinationBefore:before[i].pollination,pollinationAfter:before[i].pollination}:{}),...(actionId==='screen'?{windBefore:before[i].wind,windAfter:before[i].wind}:{})};
  });
  const active=sites.filter((s,i)=>{
    if(decisions[i].reason==='outside-rule')return false;
    const changes=recordInterventions(ctx,draft,s,before[i],action,dose,facings[i],waterSpot);
    decisions[i].reason=changes?'apply':'unchanged';
    return changes;
  });
  const charge=items=>new Set(items.map(s=>action.group==='health'?s.key:s.soilKey)).size;
  const orchard=sites.every(s=>s.address.kind==='tree'||s.address.kind==='graft');
  const applicationUnits=charge(active);
  const usesTank=sites[0].address.kind==='island'&&['water','rinse','mist','sprinkle'].includes(actionId);
  const sharedCost={scope,...(screen?{facing,preserveFacing}:{}),...(orchard?{applicationUnits,unitKind:action.group==='health'?'plant':'soil'}:{}),
    criterion:action.scopeRule,selectedCount:sites.length,filtered:decisions.filter(d=>d.reason==='outside-rule').length,
    affectedTargets:decisions.filter(d=>d.reason==='apply'),excludedTargets:decisions.filter(d=>d.reason!=='apply'),
    maxCost:charge(sites)*action.price*dose,maxWaterCost:usesTank?charge(sites)*dose:0};
  if(!active.length){
    const why=sharedCost.filtered===sites.length?'선택한 포기 중 이 조건에 해당하는 곳이 없습니다.':
      actionId==='pruneSick'?'정리할 만큼 자란 병든 잎이 없습니다.':'이미 이 상태입니다.';
    return {result:failed(why,{...sharedCost,skipped:sites.length,sharedEffects:[],sharedSites:[]}),before,after:before};
  }
  if([...draft.waters.values()].some(w=>w.revision&&!Number.isSafeInteger(w.revision.owner?.revision+w.revision.step)))
    return {result:failed('재배지의 관리 기록을 더 갱신할 수 없습니다.',{...sharedCost,skipped:sites.length})};
  const cost=applicationUnits*action.price*dose,waterCost=usesTank?applicationUnits*dose:0;
  const sharedEffects=sideEffects(ctx,sites,active,draft,action);
  for(const effect of sharedEffects){
    const peer=resolveCareSite(ctx,effect.address);
    if(peer&&effect.kind!=='infiltration'&&(farm.plantCare?.plants?.[peer.key]||effect.selected))draft.leaves.set(peer.key,{...readSite(ctx,peer).leaf});
  }
  const state=farm.plantCare??emptyPlantCare();
  draft.forecastFarm={...farm,plantCare:{...state,soils:{...state.soils,...Object.fromEntries(draft.soils)},plants:{...state.plants,...Object.fromEntries(draft.leaves)}}};
  const after=sites.map(s=>readSite(ctx,s,draft)),changes=changedMetrics(before,after),rates=rateChanges(before,after);
  for(let i=0;i<decisions.length;i++){
    decisions[i].primaryAfter=waterSpot?localSurfaceMoisture(after[i],waterSpot):after[i].readings[action.metricId];
    if(after[i].pollination)decisions[i].pollinationAfter=after[i].pollination;
    if(after[i].mistRoots){
      decisions[i].mistRootsBefore=before[i].mistRoots;
      decisions[i].mistRootsAfter=after[i].mistRoots;
    }
    if(actionId==='screen')decisions[i].windAfter=after[i].wind;
    if(decisions[i].reason==='apply'&&soilDeltas[actionId]){
      const affected=CARE_NUTRIENTS.filter(id=>soilDeltas[actionId][id]&&before[i].readings[id]!==after[i].readings[id]);
      if(affected.length)decisions[i].nutrition=Object.fromEntries(affected.map(id=>[id,after[i].nutrition[id]]));
    }
  }
  if(action.settings){
    const prev=before.map(r=>r.settings[actionId]),old=prev.reduce((n,v)=>n+v,0)/prev.length;
    changes.unshift({id:actionId+'Setting',label:action.label+' 단계',before:old,after:dose,unit:'단',precision:0,beforeLow:Math.min(...prev),beforeHigh:Math.max(...prev),afterLow:dose,afterHigh:dose});
  }
  const tank=ctx.volcanicGarden??ctx.extensions?.volcanicGarden;
  const external=sharedEffects.map(s=>s.label);
  const funding=farm.coins>=cost&&(!waterCost||tank?.tank>=waterCost),affected=active.length;
  const sharing=sharedEffects.some(s=>s.kind==='soil')?'공동 뿌리 흙도 바뀝니다.':actionId==='sprinkle'?'에도 물이 스며듭니다.':'에도 수분이 바뀝니다.';
  const riceShared=sites[0].address.kind==='rice'&&external.length>3;
  const coverShared=sites[0].address.kind==='cover'&&external.length>0;
  const borderShared=sites[0].address.kind==='border'&&external.length>0;
  const shared=coverShared?' 같은 풋거름 밭의 다른 '+external.length+'포기에도 '+(actionId==='sprinkle'?'물이 스며듭니다.':'공동 수분이 바뀝니다.'):borderShared?' 같은 꽃화단의 다른 '+external.length+'포기에도 '+(actionId==='sprinkle'?'물이 스며듭니다.':'공동 수분이 바뀝니다.'):riceShared?' 같은 논의 다른 벼 '+external.length+'포기에도 '+(sharedEffects.some(s=>s.kind==='water')?'논 수위가 함께 바뀝니다.':'논 전체 처치가 적용됩니다.'):
    external.length?' '+external.join(', ')+(sharing.startsWith('공동')?'의 '+sharing:sharing):'';
  const transit=actionId==='sprinkle'?Math.max(...active.map(s=>draft.soils.get(s.soilKey)?.surface?.duration??0)):0;
  const wholeTerrace=sites[0].address.kind==='rice'&&sites[0].address.hill===undefined;
  const unit=orchard?'부위':'포기';
  const countLabel=wholeTerrace?affected+'구획(벼 '+affected*RICE_HILLS+'포기)':affected+unit;
  const appliedMl=measuredPour(ctx,sites,decisions,before,after,actionId);
  const hasVolume=appliedMl!==undefined;
  const message=(farm.coins<cost?'코인이 부족합니다.':waterCost&&tank?.tank<waterCost?'섬 물통의 안개물이 부족합니다.':
    action.label+' · '+countLabel+(hasVolume?' · '+appliedMl.toLocaleString('ko-KR')+' mL':'')+(scope==='needed'?' / 선택 '+sites.length+unit:'')+(cost?' · '+cost+'코인':'')+
    (waterCost?' · 안개물 '+waterCost+'바가지':''))+(transit?' · '+transit+'초 동안 뿌리로 스며듦':'')+shared;
  const token=JSON.stringify([farm.plantCare?.revision??0,sites.map(occupantKey),active.map(s=>s.key),cost,waterCost,
    sharedEffects.map(s=>s.key),actionId,dose,scope,...(screen?[facings]:[]),...(waterSpot?[[waterSpot.key,waterSpot.x,waterSpot.z]]:[])]);
  const result={...sharedCost,ok:funding,message,...(hasVolume?{appliedMl}:{}),cost,waterCost,affected,skipped:sites.length-affected,changes,rates,token,shared,
    sharedSites:external,sharedEffects,transitSeconds:transit,
    resourceCosts:waterCost?[{id:'islandWater',name:'안개물',amount:waterCost,available:tank?.tank??0,unit:'바가지'}]:[]};
  if(waterSpot){
    result.waterSpot={...waterSpot};
    result.spotSurface={before:localSurfaceMoisture(before[0],waterSpot),after:localSurfaceMoisture(after[0],waterSpot)};
  }
  const round=n=>Math.round(n*10)/10;
  const samples=sites.flatMap((s,i)=>active.includes(s)?[{cropId:s.cropId,varietyId:s.varietyId,
    before:round(before[i].readings[action.metricId]),after:round(after[i].readings[action.metricId])}]:[]);
  return {result,draft,active,sites,action,dose,tank,samples,before,after};
}
export function previewPlantCare(ctx,selection,actionId,dose=2,options={}){
  const {result,before,after}=plan(ctx,selection,actionId,dose,options);
  if(actionId==='sprinkle'&&before?.length===1&&before[0].address.kind==='bed'&&
      !(selection?.requested>1||selection?.targets?.length>1)){
    result.surfacePreview=BED_SURFACE_POINTS.map(offset=>({
      before:localSurfaceMoisture(before[0],offset),after:localSurfaceMoisture(after[0],offset),
    }));
  }
  return result;
}
export function applyPlantCare(ctx,selection,actionId,dose=2,expectedToken,options={}){
  if(expectedToken&&typeof expectedToken==='object'){options=expectedToken;expectedToken=options.token;}
  const p=plan(ctx,selection,actionId,dose,options),r=p.result;
  if(expectedToken!==undefined&&expectedToken!==r.token)return failed('식물이나 선택이 달라졌습니다. 새 미리보기를 확인해 주세요.');
  if(!r.ok)return r;
  const farm=ctx.farm,state=farm.plantCare??=emptyPlantCare(),day=getConditions(farm).day,at=farm.elapsed;
  const trialKind=actionId==='water'?'careWater':actionId==='sprinkle'?'careSprinkle':null;
  const trialTickets=ctx.trial&&trialKind?p.active.filter(s=>s.address.kind==='bed').map(({address})=>
    prepareTrialWork(ctx.trial,farm,{kind:trialKind,regionId:address.regionId,b:address.bed,c:address.cell})).filter(Boolean):[];
  for(const [key,soil] of p.draft.soils)state.soils[key]=soil;
  for(const [key,leaf] of p.draft.leaves)state.plants[key]=leaf;
  for(let i=0;i<p.sites.length;i++){
    const s=p.sites[i];if(!p.active.includes(s))continue;
    const leaf=state.plants[s.key];
    if(actionId==='pruneSick'){
      if(s.address.kind==='rice'&&s.address.hill===undefined){
        for(let hill=0;hill<RICE_HILLS;hill++){
          const clump=resolveCareSite(ctx,{...s.address,hill});
          if(clump)pruneVisibleOrgan(farm,clump,p.before[i],'leaf',0);
        }
      }else pruneVisibleOrgan(farm,s,p.before[i],'leaf',0);
    }
    leaf.history=observeCareWork(leaf.history,p.before[i],p.after[i],at);
  }
  for(const water of p.draft.waters.values()){
    water.store[water.field]=water.value;
    if(water.store.wetRootSeconds!==undefined&&!readWetRoots(water.store))delete water.store.wetRootSeconds;
    if(water.revision)water.revision.owner.revision+=water.revision.step;
  }
  farm.coins-=r.cost;
  if(r.waterCost)p.tank.tank-=r.waterCost;
  let xp=0;
  if(dose>0)for(const s of p.active)xp+=creditCareWork(state,day,s.key,actionId);
  state.xp=Math.min(Number.MAX_SAFE_INTEGER,state.xp+xp);
  state.revision=Math.min(Number.MAX_SAFE_INTEGER,state.revision+1);
  const facings=r.affectedTargets.map(t=>t.windAfter?.facing);
  const orientation=actionId!=='screen'||facings.every(v=>v==='auto')?{}:
    facings.every(v=>v===facings[0])?{facing:facings[0]}:{facings};
  const skipped=r.scope==='needed'?p.sites.filter(s=>!p.active.includes(s)).map(({key,cropId,varietyId})=>({key,cropId,varietyId})):[];
  state.log.push({at,action:actionId,dose,...orientation,targets:p.active.map(s=>s.key),cost:r.cost,water:r.waterCost,xp,samples:p.samples,
    ...(r.waterSpot?{waterSpot:{...r.waterSpot},spotSurface:{...r.spotSurface}}:{}),
    ...(r.scope==='needed'?{scope:r.scope,selection:p.sites.map(s=>s.key)}:{}),
    ...(skipped.length?{skipped}:{}),
    ...(r.sharedEffects.length?{shared:r.sharedEffects.map(s=>s.key)}:{})});
  if(state.log.length>24)state.log.shift();
  for(const ticket of trialTickets)recordTrialWork(ctx.trial,farm,ticket,r);
  return {...r,xp,skill:careSkill(farm),message:r.message+(xp?' · 숙련 +'+xp:'')};
}

function forecastSample(sim,addresses,metricList,growthFields,waterSpot){
  const rows=addresses.map(a=>resolveCareSite(sim,a)).filter(Boolean).map(s=>readSite(sim,s));
  const byTarget=rows.map(r=>({key:r.key,...r.readings,...r.physiology,windDirection:r.wind,
    ...(waterSpot?{localSurfaceMoisture:localSurfaceMoisture(r,waterSpot)}:{}),
    [growthFields[r.address.kind]??'growth']:r.growth*100,
    ...(r.propagation?{propagation:r.propagation}:{}),
    ...(r.development?{development:r.development}:{}),
    ...(r.fruitProgress===null?{}:{fruitProgress:r.fruitProgress*100}),...(r.mistRoots?{mistRoots:r.mistRoots}:{}),
    ...(r.travelCase?{travelCase:r.travelCase}:{}),
    ...(r.pollination?{pollination:r.pollination,bloomingCrowns:r.pollination.bloomingCount,
      pollinatedPlants:r.pollination.targets.filter(p=>p.ready).length}:{})}));
  const mean={};
  for(const m of metricList){
    const values=byTarget.map(t=>t[m.id]).filter(Number.isFinite);
    if(values.length)mean[m.id]=values.reduce((sum,v)=>sum+v,0)/values.length;
  }
  return {byTarget,mean,climate:rows[0]?.climate};
}

// Run only on the gardener's explicit request. Both alternatives advance the
// same weather and irrigation through the native models on independent copies.
export function forecastPlantCare(ctx,selection,actionId,dose=2,options={}){
  const {seconds=240,step=40,token,scope='all',facing,waterSpot}=options??{};
  if(!Number.isSafeInteger(seconds)||seconds<1||seconds>240||!Number.isSafeInteger(step)||step<1||
      Math.ceil(seconds/step)>48||!Number.isSafeInteger(ctx?.farm?.elapsed+seconds+84))
    return failed('1게임일 안에서 비교할 시간과 간격을 골라 주세요.');
  const staged=plan(ctx,selection,actionId,dose,{scope,facing,waterSpot}),quote=staged.result;
  if(token!==undefined&&token!==quote.token)return failed('식물이나 선택이 달라졌습니다. 새 미리보기를 확인해 주세요.');
  if(!quote.ok)return quote;
  const view=inspectPlantCare(ctx,selection),addresses=view.selection.targets;
  const sites=addresses.map(a=>resolveCareSite(ctx,a));
  const baseline=copyCareSimulation(ctx,sites),changed=structuredClone(baseline);
  const action=applyPlantCare(changed,view.selection,actionId,dose,{scope,facing,waterSpot});
  if(!action.ok)return action;
  const runnerCount=sites.filter(s=>s.address.kind==='runner').length;
  const allTray=sites.every(s=>s.address.kind==='tray');
  const kinds=new Set(addresses.map(a=>a.kind)),growthFields={};
  let growthLabel=runnerCount===sites.length?'번식컵 뿌리내림':allTray?'육묘상자 모종 생장':'생장';
  if(kinds.has('tree'))growthLabel=orchardGrowthLabels.tree;
  else if(kinds.has('graft'))growthLabel=orchardGrowthLabels.graft;
  const progress=(id,label,max=100)=>({id,label,unit:'%',min:0,max,precision:1});
  const metrics=[progress('growth',growthLabel,allTray?TRAY_LIMIT*100:100)];
  if(runnerCount&&runnerCount<sites.length){
    growthFields.runner='runnerRoots';
    metrics.push(progress('runnerRoots','번식컵 뿌리내림'));
  }
  if(kinds.has('tree')&&kinds.has('graft')){
    growthFields.graft='graftUnion';
    metrics.push(progress('graftUnion',orchardGrowthLabels.graft));
  }
  if(sites.some(s=>Number.isFinite(s.fruitProgress))){
    const label=view.targets.every(t=>t.travelCase?.origin==='mist')?'땅속줄기 비대':'열매 익음';
    metrics.push({id:'fruitProgress',label,unit:'%',min:0,max:100,precision:1});
  }
  if(view.targets.some(t=>t.pollination))metrics.push(
    {id:'bloomingCrowns',label:'화단에서 핀 꽃포기',unit:'포기',min:0,max:BORDER_CROWNS,precision:0},
    {id:'pollinatedPlants',label:'꽃가루받이 완료 작물',unit:'포기',min:0,max:6,precision:0});
  if(waterSpot)metrics.push(progress('localSurfaceMoisture','선택한 흙자리 겉수분'));
  for(const {id,label,unit,min,max,precision} of view.metrics)metrics.push({id,label,unit,min,max,precision});
  for(const [id,label] of Object.entries(physiologyNames))metrics.push({id,label,unit:'%',min:0,max:200,precision:1});
  const points=[];
  for(let offset=0;;){
    const a=forecastSample(baseline,addresses,metrics,growthFields,waterSpot),b=forecastSample(changed,addresses,metrics,growthFields,waterSpot),c=a.climate;
    const phase=c.phase??(c.hour<5||c.hour>=20?'night':c.hour<9?'dawn':c.hour<17?'day':'dusk');
    points.push({offset,day:c.day,hour:c.hour,minute:c.minute,phase,weatherId:c.weatherId,weather:c.weather,
      untreated:a.mean,treated:b.mean,untreatedByTarget:a.byTarget,treatedByTarget:b.byTarget});
    if(offset===seconds)break;
    const span=Math.min(step,seconds-offset);
    advanceCareSimulation(baseline,span);advanceCareSimulation(changed,span);offset+=span;
  }
  const targets=sites.map(({key,address,label,name,cropId,varietyId})=>({key,address,label,name,cropId,varietyId}));
  return {...quote,ok:true,horizon:seconds,step,points,targets,metrics,
    message:seconds+'게임초 동안 현재 작업을 했을 때와 쉬었을 때의 재배 변화를 비교했습니다.'};
}

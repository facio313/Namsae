import {validBedOffset} from './care-soil-position.js';
import {interpolateSurfaceZone,spreadSurfaceZones,sprinkleSurfaceLevel,validWaterSpot} from './soil-water-spots.js';
import {careWindBearing,shelterFraction} from './garden-wind.js';
import {REGIONS,GREENHOUSE_CLIMATE,START_SECONDS,getConditions} from './garden-weather.js';
import {caseDryingRatio,caseLidClimate,caseWindowClimate} from './travel-case-climate.js';
import {getMistConditions,getVolcanicConditions} from './excursion-weather.js';
import {limit} from './plant-care-catalog.js';
import {potWaterExposure} from './pot-microclimate.js';
import {mistCanopyWater} from './mist-roots.js';
import {rootFlowAt} from './plant-care-flow.js';

const roofedKinds=['bed','runner','border'];
export const underBedRoof=site=>Boolean(site.covered&&roofedKinds.includes(site.address?.kind??site.kind));

// Local treatment clocks can identify the native habitat without importing any
// crop, building, scene or farm state constructor.
export function careHabitat(farm,key,options={}){
  const [kind,region,index]=key.split('/');
  const protectedBed=roofedKinds.includes(kind)&&farm?.regions?.[region]?.greenhouseBed===Number(index);
  const bedCare=kind==='bed'?farm?.regions?.[region]?.care?.[Number(index)]:null;
  return {key,kind,...(kind==='cover'?{cropId:options.cropId??farm?.plantCare?.plants[key]?.cropId}:{}),nativeMulchUntil:bedCare?.mulchUntil??0,compostCharges:bedCare?.compostHarvests??0,habitat:kind==='hall'?index:region,
    indoor:['hall','tray','case'].includes(kind),covered:protectedBed||options.covered===true,
    exposure:options.exposure??'open'};
}
export function careWeather(site,elapsed){
  const clock={elapsed:Math.max(0,elapsed)};
  if(site.habitat==='mist')return getMistConditions(clock);
  if(site.habitat==='island')return getVolcanicConditions(clock);
  const region=Object.hasOwn(REGIONS,site.habitat)?site.habitat:'meadow',weather=getConditions(clock,region);
  if((site.address?.kind??site.kind)!=='case')return weather;
  const indoors=caseWindowClimate(region,clock.elapsed);
  return {...weather,temperature:indoors.temperature,humidity:indoors.humidity};
}
const skinClimates=new Map();
export function sampleCareWeather(site,elapsed){
  // The weather pattern is periodic. A small shared cache keeps detailed soil
  // comparisons inexpensive when a whole bed is inspected on the same clock.
  const t=Math.max(0,Math.floor(elapsed)),phase=t%(240*32),key=((site.address?.kind??site.kind)==='case'?'case/':'')+site.habitat+'/'+phase;
  if(skinClimates.has(key))return skinClimates.get(key);
  const v=careWeather(site,phase);
  if(skinClimates.size>4096)skinClimates.clear();
  skinClimates.set(key,v);
  return v;
}
// At the start of a shower the ground still contains the previous interval's
// water. Mix completed samples only, so a bulk rest never uses a future shower.
export function soilWeatherWindow(at,interval){
  const elapsed=Math.max(0,at),age=(elapsed+START_SECONDS)%interval,through=elapsed-age;
  return {from:Math.max(0,through-interval),to:Math.max(0,through),fraction:age/interval};
}
// Height in native equipment units, after allowing for the incoming wind.
// Old automatic screens keep exactly the original equations at every height.
export function effectiveScreen(site,soil,conditions){
  const height=soil.settings.screen;
  return height&&soil.screenFacing?height*shelterFraction(careWindBearing(site,conditions),soil.screenFacing):height;
}
// The same courtyard awning and forest reed mat that protect the shared roots
// intercept precipitation before it can wet or wash the surface.
export function surfaceRainFraction(site,weatherId){
  const kind=site.address?.kind??site.kind;
  if(site.indoor||underBedRoof(site))return 0;
  if(kind==='pot')return potWaterExposure(site.exposure).rain;
  if(kind==='mist'&&site.covered){
    const drop=weatherId==='mist'?'mist':'rain';
    return mistCanopyWater(true)[drop]/mistCanopyWater(false)[drop];
  }
  return 1;
}
function surfaceDrying(site,kind){
  if(kind==='case')return caseDryingRatio(site.covered);
  if(kind==='pot')return potWaterExposure(site.exposure).drying;
  if(kind==='mist')return mistCanopyWater(site.covered).drying;
  return 1;
}
function ambientWater(site,soil,at){
  const c=sampleCareWeather(site,at),kind=site.address?.kind??site.kind;
  const greenhouse=underBedRoof(site);
  const lid=kind==='case'?caseLidClimate(site.covered):null;
  const humidity=greenhouse?GREENHOUSE_CLIMATE.humidity:c.humidity+(lid?.humidity??0);
  const temp=greenhouse?GREENHOUSE_CLIMATE.temperature:c.temperature+(lid?.warming??0);
  const dayHeat=Math.max(0,Math.cos((c.hour+c.minute/60-14)*Math.PI/12));
  const rain=surfaceRainFraction(site,c.weatherId)*(c.weatherId==='rain'?.72:c.weatherId==='snow'?.37:c.weatherId==='mist'?.23:0);
  const s=soil.settings,v=soil.values;
  return limit(.24+.0037*(humidity-52)-.006*(temp-18)-dayHeat*.11+rain*(1-.07*s.mulch-.05*s.shade)+
    .044*s.mulch+(site.nativeMulchUntil>at?.095:0)+.026*s.shade+.022*effectiveScreen(site,soil,c)-.026*s.vent+(v.organic-48)*.0015-(v.drainage-55)*.00095+
    (site.exposure==='shade'?.06:site.exposure==='sun'?-.05:0),.04,.97);
}
function sampledSurface(site,soil,at){
  return .46*ambientWater(site,soil,at)+.31*ambientWater(site,soil,at-12)+
    .16*ambientWater(site,soil,at-34)+.07*ambientWater(site,soil,at-68);
}
function weatheredSurface(site,soil,at){
  const {from,to,fraction}=soilWeatherWindow(at,12),before=sampledSurface(site,soil,from);
  return fraction&&from!==to?before+fraction*(sampledSurface(site,soil,to)-before):before;
}
export function surfaceWaterAt(site,soil,at){
  const kind=site.address?.kind??site.kind;
  if(kind==='rice')return {at,level:site.moisture??0,pending:0,duration:0};
  const base=weatheredSurface(site,soil,at),saved=soil.surface;
  if(!saved)return {at,level:limit(base*.69+(site.moisture??.5)*.31,0,1),pending:0,duration:0};
  const age=Math.max(0,at-saved.at),duration=Math.max(0,saved.duration-age);
  const pending=saved.duration?saved.pending*duration/saved.duration:0;
  const halfLife=26+(site.nativeMulchUntil>at?17:0)+12*soil.settings.mulch+6*soil.settings.shade+5*effectiveScreen(site,soil,sampleCareWeather(site,at))-3*soil.settings.vent+
    soil.values.organic*.22-soil.values.drainage*.10;
  const drying=surfaceDrying(site,kind);
  const residual=2**(-age*drying/Math.max(12,halfLife));
  const previousBase=residual?weatheredSurface(site,soil,saved.at):0;
  const level=limit(base+(saved.level-previousBase-saved.pending)*residual+pending,pending,1);
  const surface={at,level,pending,duration};
  if(kind==='bed')spreadSurfaceZones(surface,saved,residual,age);
  return surface;
}
export function wetSurface(surface,soil,water,spot){
  const accepted=Math.min(water,1-surface.level);
  if(accepted<.00001)return false;
  const efficiency=limit(.27+.0037*soil.values.drainage-.0028*soil.values.compaction,.20,.63);
  const incoming=accepted*efficiency;
  const path=Math.round(limit(36+.53*soil.values.compaction-.37*soil.values.drainage,16,84));
  // Mixing a second sprinkle conserves the unspent water of the first. The
  // weighted transit time retains its previous rate when no new water enters.
  const pending=surface.pending+incoming;
  surface.duration=Math.max(1,Math.round((surface.pending*surface.duration+incoming*path)/pending));
  surface.pending=pending;sprinkleSurfaceLevel(surface,accepted,spot);
  return true;
}
export function waterLayerLabels(kind){
  if(kind==='rice')return {surface:'논 표면 수위',root:'논 수위',surfaceKind:'flooded'};
  if(kind==='cover')return {surface:'풋거름 포기 겉흙 수분',root:'풋거름 밭 공동 수분',surfaceKind:'soil'};
  if(kind==='border')return {surface:'꽃포기 겉흙 수분',root:'꽃화단 공동 수분',surfaceKind:'soil'};
  if(kind==='tray')return {surface:'칸 겉배지 수분',root:'육묘상자 공동 수분',surfaceKind:'medium'};
  if(kind==='hall')return {surface:'전시 흙 표면 수분',root:'온실 공동 수분',surfaceKind:'soil'};
  if(kind==='case')return {surface:'상자 겉배지 수분',root:'유리상자 뿌리 수분',surfaceKind:'medium'};
  if(kind==='runner')return {surface:'번식컵 겉배지 수분',root:'번식컵 뿌리 수분',surfaceKind:'medium'};
  return {surface:'겉흙 수분',root:'뿌리 수분',surfaceKind:'soil'};
}

// The cross-section and the probe share the same transition from surface
// moisture to the root reservoir. The terrace water gauge measures flood level.
export function coreMoisture(surface,root,depthFraction){
  const t=limit(depthFraction*3.2,0,1);
  return surface+(root-surface)*t*t*(3-2*t);
}
export function isCoreMoisture(kind,metric){
  return typeof kind==='string'&&kind!=='rice'&&(metric==='surfaceMoisture'||metric==='moisture');
}
export function localSurfaceMoisture(row,offsetMm){
  const mean=row?.readings?.surfaceMoisture;
  if(!Number.isFinite(mean))return null;
  if(row.address?.kind!=='bed'||!row.surface?.zones||!(validBedOffset(offsetMm)||validWaterSpot(offsetMm,row.key)))return mean;
  return limit(mean+100*interpolateSurfaceZone(row.surface.zones,offsetMm),0,100);
}
export function readingAtSoilDepth(row,metric,depthCm,offsetMm){
  if(!row?.layers?.length||!Number.isFinite(depthCm)||!isCoreMoisture(row.address?.kind,metric))return null;
  const maxDepth=row.layers.at(-1).depth[1];
  const layer=row.layers.find(l=>l.metricIds.includes(metric));
  if(!layer||depthCm<layer.depth[0]||depthCm>layer.depth[1])return null;
  return coreMoisture(localSurfaceMoisture(row,offsetMm),row.readings.moisture,depthCm/maxDepth);
}

const depths={cover:[3,14,24],border:[1,3,5],pot:[2,11,17],runner:[1,4,7],tray:[1,3,5],case:[1,7,12],hall:[3,18,31],
  rice:[2,12,28],tree:[4,25,42],graft:[4,25,42],island:[3,16,28],mist:[3,15,30],bed:[3,14,24]};
export function careSoilLayers(site){
  const kind=site.address.kind,[skin,root,base]=depths[kind],waterLabels=waterLayerLabels(kind);
  const underRoof=site.indoor||['case','hall','tray'].includes(kind)||underBedRoof(site);
  return [
    {id:'surface',label:kind==='rice'?'논 표면':waterLabels.surfaceKind==='medium'?'겉배지':'겉흙',depth:[0,skin],
      metricIds:[kind==='rice'?'moisture':'surfaceMoisture','organic','pollution'],description:kind==='rice'?'수면이 진흙을 덮는 정도와 표층의 유기물·이물을 살핍니다.':underRoof?'분무가 먼저 닿는 층입니다. 지붕이 빗물을 막아 주고 겉에 준 물이 뿌리로 스며듭니다.':'비와 분무가 먼저 닿는 층입니다. 덮개를 두면 겉면이 천천히 마릅니다.'},
    {id:'root',label:kind==='rice'?'벼 뿌리층':'뿌리층',depth:[skin,root],metricIds:[...(kind==='rice'?[]:['moisture']),...(kind==='mist'?['waterlogging','rootGrowth']:[]),'ph','nitrogen','phosphorus','potassium'],
      description:kind==='tray'||kind==='hall'||kind==='border'||kind==='cover'?'뿌리는 같은 물 저장소를 쓰고 각 자리의 양분은 따로 달라집니다.':'뿌리가 쓰는 물과 양분을 확인합니다. 표면에 준 물 중 일부가 시간을 두고 내려옵니다.'},
    {id:'subsoil',label:kind==='rice'?'바닥 진흙':waterLabels.surfaceKind==='medium'?'배지 바닥':'아랫흙',depth:[root,base],
      metricIds:['drainage','compaction','salinity'],description:'물길의 배수성과 흙 다짐, 뿌리 아래에 남은 염류를 봅니다.'},
  ];
}

export const hasSurfaceInflow=(farm,key,at)=>rootFlowAt(farm.plantCare?.soils?.[key],at).rate>0;

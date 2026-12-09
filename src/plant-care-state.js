import {forgetSpecimen,moveSpecimen} from './plant-organ-state.js';
import {setSurfaceLevel,validSurfaceZones,validWaterSpot} from './soil-water-spots.js';
import {caseLidClimate} from './travel-case-climate.js';
import {cropFoliageRisk} from './plant-care-pressure.js';
import {validKeptReadings,endSiteObservations,moveSiteObservations} from './care-observations.js';
import {validWorkHistory,validCareHarvests,finishCareHistory} from './plant-care-history.js';
import {coverPlantCount} from './cover-layout.js';
import {coverWaterShare,mergeSeepage,rootFlowAt,validSeepage} from './plant-care-flow.js';
import {CARE_SITE_LIMIT,careSiteKey,coverFieldKey,riceParentKey,isRiceTerraceKey} from './care-address.js';
import {DAY_SECONDS,START_SECONDS,GREENHOUSE_CLIMATE} from './garden-weather.js';
import {YEAR_DAYS} from './seasons.js';
import {WIND_SIDES} from './garden-wind.js';
import {careHabitat,effectiveScreen,sampleCareWeather,soilWeatherWindow,surfaceWaterAt,surfaceRainFraction,underBedRoof} from './plant-care-water.js';
import {CARE_ACTIONS,CARE_METRICS,CARE_NUTRIENTS,CARE_NUTRIENT_PHASES,nutrientStress,careIdeal,limit} from './plant-care-catalog.js';

// Keep this module independent of farm.js. It is also used while restoring a
// save and by native crop clocks, before any scene or interactive view exists.
const DAY=DAY_SECONDS, ROUND=20, RECOVERY=DAY*16, YEAR=DAY*YEAR_DAYS;
export const SOIL_VALUES=['drainage','compaction','organic','ph','pollution','salinity','nitrogen','phosphorus','potassium'];
export const EQUIPMENT=['mulch','shade','screen','vent'];
const halfLives={drainage:4,compaction:3.4,organic:7,ph:5,pollution:5,salinity:2.8,nitrogen:2.2,phosphorus:3.8,potassium:3.0};
const initialSettings=()=>({mulch:0,shade:0,screen:0,vent:0});
const number=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
const count=(n,ceiling=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=ceiling;
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const word=s=>typeof s==='string'&&/^[a-zA-Z0-9_/-]{1,96}$/.test(s)&&!['__proto__','prototype','constructor'].includes(s);
const exact=(o,keys)=>record(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const knownTime=(n,elapsed)=>count(n,elapsed);
const nowWithin=(base,now)=>Math.max(0,now-base);
function seedFraction(key){
  let n=2166136261;
  for(let i=0;i<key.length;i++)n=Math.imul(n^key.charCodeAt(i),16777619);
  n^=n>>>16;n=Math.imul(n,0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296;
}
function residual(age,halfLife){
  if(age<=0)return 1;
  if(age>=RECOVERY)return 0;
  // Ease the last few percent to zero, so time jumps have an exact finite tail.
  return 2**(-age/(DAY*halfLife))*Math.min(1,(RECOVERY-age)/(2*DAY));
}
const nativeSoils=new Map();
export function homeSoil(key){
  let result=nativeSoils.get(key);if(result)return result;
  const region=key.split('/')[1],salt=region==='coast'||region==='island',wet=region==='mist'||key.startsWith('rice/');
  const variation=(s,amplitude)=>amplitude*(seedFraction(key+'/'+s)-.5);
  result=Object.freeze({
    drainage:(salt?68:wet?40:55)+variation('drain',20),compaction:(wet?44:32)+variation('clod',25),
    organic:(wet?58:salt?39:49)+variation('leaves',22),ph:(salt?6.85:wet?6.04:6.38)+variation('ph',.86),
    pollution:(salt?21:16)+variation('dust',23),salinity:(salt?33:14)+variation('salt',18),
    nitrogen:47+variation('N',27),phosphorus:49+variation('P',25),potassium:(salt?51:47)+variation('K',26),
  });
  // Addresses come from the finite scene index; callers reading malformed
  // portable data cannot turn a preview cache into an unbounded map.
  if(nativeSoils.size<CARE_SITE_LIMIT)nativeSoils.set(key,result);
  return result;
}
function groundExposure(site,at){
  const sky=sampleCareWeather(site,at);
  const wet=c=>surfaceRainFraction(site,c.weatherId)*(c.weatherId==='rain'?1:c.weatherId==='snow'?.51:c.weatherId==='mist'?.39:c.weatherId==='cloudy'?.1:0);
  const moisture=.40*wet(sky)+.34*wet(sampleCareWeather(site,at-95))+.26*wet(sampleCareWeather(site,at-243));
  return {moisture,dry:Math.max(0,(75-sky.humidity)/55)};
}
function weatheredGround(key,at,site){
  const native=homeSoil(key);
  if(site.indoor||underBedRoof(site))return native;
  const {from,to,fraction}=soilWeatherWindow(at,30),before=groundExposure(site,from);
  const after=fraction&&from!==to?groundExposure(site,to):before;
  const moisture=before.moisture+fraction*(after.moisture-before.moisture),dry=before.dry+fraction*(after.dry-before.dry);
  const shore=site.habitat==='coast'||site.habitat==='island';
  // Salt and dust collect on open soil in dry weather. A run of wet weather
  // flushes mobile material while dense soil retains a little more runoff.
  return {...native,salinity:limit(native.salinity+(shore?8.4:3.1)*dry-(shore?9:5)*moisture,0,100),
    pollution:limit(native.pollution+dry*(shore?5:3.4)-moisture*(6.3-native.compaction*.036),0,100),
    nitrogen:limit(native.nitrogen+1.3*dry-moisture*4.7,0,100),
    potassium:limit(native.potassium-moisture*2.0,0,100)};
}
export function amendedSoil(soil,site){
  const charges=site.compostCharges??0;
  if(!charges)return soil;
  const values={...soil.values};
  for(const [id,extra] of [['organic',2.6],['nitrogen',1.85],['phosphorus',1.1],['potassium',1.3]])
    values[id]=Math.min(100,values[id]+charges*extra);
  return {...soil,values};
}
// The cover roots grow in the six ordinary planting cells. Only the native
// cell's actual change is inherited; a tuft retains its own natural variation.
function coverGround(state,key,now,site,fieldKey){
  const base=weatheredGround(key,now,site);
  if(!fieldKey||!(state?.soils?.[fieldKey]?.at<=now))return base;
  const field={...site,key:fieldKey,kind:'bed',address:undefined,covered:false};
  const underlying=soilAt(state,fieldKey,now,field).values,original=weatheredGround(fieldKey,now,field);
  const values={...base};
  for(const id of SOIL_VALUES){
    const m=CARE_METRICS[id];values[id]=limit(base[id]+underlying[id]-original[id],m.min,m.max);
  }
  return values;
}
export function soilAt(state,key,now,site=careHabitat(null,key)){
  const parent=riceParentKey(key),shared=parent&&state?.soils?.[parent]?.at<=now?soilAt(state,parent,now,site):null;
  const cover=key.startsWith('cover/'),field=cover&&coverFieldKey(key,site.cropId);
  const inherits=field&&state?.soils?.[field]?.at<=now;
  const base=shared?.values??(inherits?coverGround(state,key,now,site,field):weatheredGround(key,now,site));
  const row=state?.soils?.[key],values={...base};
  if(!row||row.at>now)return {at:now,values,settings:shared?{...shared.settings}:initialSettings(),mist:shared?.mist??0,
    ...(parent||inherits?{basis:{...base},gearMask:parent?0:15}:{}),...(shared?.screenFacing?{screenFacing:shared.screenFacing}:{}),...(shared?.harvest?{harvest:{...shared.harvest}}:{})};
  const age=nowWithin(row.at,now),was=row.basis??(age===0?base:weatheredGround(key,row.at,site));
  for(const id of SOIL_VALUES){
    const retained=row.retained?.[id],m=CARE_METRICS[id];
    const delta=retained?retained[1]:row.values[id]-was[id];
    values[id]=limit(base[id]+delta*residual(retained?now-retained[0]:age,halfLives[id]),m.min,m.max);
  }
  const settings={...row.settings},gearMask=row.gearMask??15;
  if(parent)for(const [i,id] of EQUIPMENT.entries())if(!(gearMask&(1<<i)))settings[id]=shared?.settings[id]??0;
  const screenFacing=parent&&!(gearMask&4)?shared?.screenFacing:row.screenFacing;
  return {at:now,values,settings,...(screenFacing?{screenFacing}:{}),mist:row.mist*residual(age,.26),...(parent||inherits?{basis:{...base},gearMask}:{}),
    ...(row.seepage&&row.seepage.at+row.seepage.streams.at(-1)[0]>now?{seepage:row.seepage}:{}),
    ...(row.surface?{surface:{...row.surface,...(row.surface.zones?{zones:[...row.surface.zones]}:{})}}:{}),...(row.harvest?{harvest:{...row.harvest}}:shared?.harvest?{harvest:{...shared.harvest}}:{})};
}
// Replacing surface water or adding phosphorus cannot renew an older dose of
// organic matter. Save the original time and deviation only for such still-active
// components. Older records use their single existing application time.
export function retainSoilChanges(state,key,site,next,changed){
  const previous=state?.soils[key];
  if(!previous)return next;
  const original=previous.basis??weatheredGround(key,previous.at,site),retained={};
  for(const id of SOIL_VALUES){
    if(changed.includes(id))continue;
    const anchor=previous.retained?.[id],at=anchor?.[0]??previous.at,delta=anchor?.[1]??previous.values[id]-original[id];
    if(at<next.at&&next.at-at<RECOVERY&&Math.abs(delta)>1e-10)retained[id]=[at,delta];
  }
  if(Object.keys(retained).length)next.retained=retained;
  return next;
}
export function nativeAir(site,conditions,soil,now){
  const w=conditions.weatherId,kind=site.address?.kind??site.kind,habitat=site.habitat??site.gardenId;
  const shelter=underBedRoof(site);
  let temperature=conditions.temperature,humidity=conditions.humidity;
  if(shelter){temperature=GREENHOUSE_CLIMATE.temperature;humidity=GREENHOUSE_CLIMATE.humidity;}
  const west=habitat==='coast'||habitat==='island',woods=habitat==='mist';
  const airSpeed=w==='rain'?4.2:w==='snow'?2.85:w==='mist'?.95:w==='cloudy'?2.15:1.85;
  const clock=(conditions.hour??12)+(conditions.minute??0)/60;
  const daytime=clock>5&&clock<20?Math.sin(Math.PI*(clock-5)/15):0;
  const dayArc=daytime*(w==='rain'?.37:w==='snow'?.47:w==='mist'?.52:w==='cloudy'?.68:1);
  const windOutside=(airSpeed+(west?1.12:habitat==='highland'?.57:woods?-.34:0))*(.82+.23*dayArc+.18*seedFraction(site.key+'/exposure'));
  const vent=soil.settings.vent/3,screen=effectiveScreen(site,soil,conditions)/3,shade=soil.settings.shade/3;
  const lid=kind==='case'?caseLidClimate(site.covered):null;
  const enclosed=site.indoor||shelter,localShade=(site.covered&&kind==='mist'?27:0)+(site.exposure==='shade'?23:site.exposure==='sun'?-5:0);
  const shadeLevel=limit((woods?20:10)+localShade+shade*64,0,89);
  const canopyShade=limit((shadeLevel-(woods?20:10))/64,0,1.39);
  const wind=limit(windOutside*(enclosed?.20:1)*(1-.68*screen)*(1-.16*canopyShade)+vent*(enclosed?1.72:.82),.04,12);
  const canopyWater=(site.moisture??.55)-.54;
  return {
    wind:wind*(lid?.airflow??1),shade:shadeLevel,
    temperature:limit(temperature+(lid?.warming??(enclosed&&!shelter?1.8:0))+(site.exposure==='sun'?1.3:0)-dayArc*canopyShade*5.2+screen*.92-vent*.85,-16,48),
    humidity:limit(humidity+canopyWater*11+(lid?.humidity??0)+(enclosed&&!shelter?4:0)+screen*7.5+canopyShade*5.5-vent*12+soil.mist,13,100),
  };
}
export function pestTargets(site,soil,air,moisture,withDrivers=false){
  if(typeof site==='string')site={key:site};
  return cropFoliageRisk(site,soil,air,moisture,seedFraction(site.key+'/foliage'),withDrivers);
}
function pastLeafPressure(state,site,at,baseline){
  const soilKey=site.soilKey??site.key,parent=riceParentKey(soilKey);
  const key=baseline&&parent&&state?.soils?.[parent]?.at<=at?parent:soilKey;
  const soil=amendedSoil(soilAt(baseline?null:state,key,at,site),site);
  return pestTargets(site,soil,nativeAir(site,sampleCareWeather(site,at),soil,at),site.moisture);
}
// At a weather change the exposure can jump, but yesterday's spots cannot.
// Interpolate between completed samples of canopy exposure. Each elapsed
// interval uses the same absolute grid when advancing, viewing or restoring.
function recentLeafPressure(state,site,at,earliest=0,baseline=false){
  const span=60,grid=Math.floor((at+START_SECONDS)/span)*span-START_SECONDS,part=(at-grid)/span;
  const before=Math.max(earliest,0,grid-span),end=Math.max(earliest,0,grid);
  const previous=pastLeafPressure(state,site,before,baseline);
  if(before===end||part===0)return previous;
  const current=pastLeafPressure(state,site,end,baseline);
  return {pests:previous.pests+(current.pests-previous.pests)*part,
    disease:previous.disease+(current.disease-previous.disease)*part};
}
function backgroundLeaf(site,now){
  const sampled={...site,moisture:.55};
  let pests=0,disease=0;
  for(const [lag,weight] of [[20,.36],[80,.40],[200,.24]]){
    const risk=recentLeafPressure(null,sampled,Math.max(0,now-lag));
    pests+=risk.pests*weight;disease+=risk.disease*weight;
  }
  return {pests,disease};
}
export function leafAt(state,site,now){
  const {key,cropId,varietyId}=site;
  const own=state?.plants?.[key],parent=riceParentKey(key),ancestor=parent&&state?.plants?.[parent];
  const row=own?.at<=now?own:ancestor,same=row?.at<=now&&row.cropId===cropId&&row.varietyId===varietyId&&
    (site.plantIdentity==null||row.identity===String(site.plantIdentity)||row===ancestor&&row.identity==='');
  if(!same){
    const visible=backgroundLeaf(site,now);
    return {at:now,cropId,varietyId,identity:String(site.plantIdentity??''),...visible,
      naturalPests:visible.pests,naturalDisease:visible.disease,prune:0};
  }
  const age=nowWithin(row.at,now),persistence=residual(age,1.65),illness=residual(age,2.65);
  const sample={...site,moisture:site.moisture??.55};
  const targets=age?recentLeafPressure(state,sample,now,row.at):row;
  const base=age?recentLeafPressure(state,sample,now,row.at,true):targets;
  return {at:now,cropId,varietyId,identity:String(site.plantIdentity??row.identity),
    pests:targets.pests+(row.pests-targets.pests)*persistence,
    disease:targets.disease+(row.disease-targets.disease)*illness,
    naturalPests:base.pests+((row.naturalPests??row.pests)-base.pests)*persistence,
    naturalDisease:base.disease+((row.naturalDisease??row.disease)-base.disease)*illness,
    prune:row.prune*residual(age,.7),...(row===own&&row.feedings?{feedings:structuredClone(row.feedings)}:{}),...(row===own&&row.history?{history:{...row.history}}:{})};
}
export function emptyPlantCare(){
  return {version:1,xp:0,revision:0,soils:{},plants:{},creditDay:0,credits:{},log:[]};
}
function validSoil(s,elapsed,key){
  const fields=['at','values','settings','mist'];
  if(s?.seepage!==undefined){
    if(!key.startsWith('bed/')||!validSeepage(s.seepage,elapsed))return false;
    fields.push('seepage');
  }
  if(s?.retained!==undefined){
    if(!record(s.retained)||!Object.keys(s.retained).length||!Object.entries(s.retained).every(([id,a])=>{
      if(!SOIL_VALUES.includes(id)||!Array.isArray(a)||a.length!==2||!knownTime(a[0],s.at-1)||s.at-a[0]>=RECOVERY)return false;
      const span=CARE_METRICS[id].max-CARE_METRICS[id].min;
      return number(a[1],-span,span)&&a[1]!==0;
    }))return false;
    fields.push('retained');
  }
  if(s?.screenFacing!==undefined){
    if(typeof s.screenFacing!=='string'||s.screenFacing==='auto'||!Object.hasOwn(WIND_SIDES,s.screenFacing)||!(s.settings?.screen>0))return false;
    fields.push('screenFacing');
  }
  if(s?.basis!==undefined||s?.gearMask!==undefined){
    if(!exact(s.basis,SOIL_VALUES)||!SOIL_VALUES.every(id=>number(s.basis[id],CARE_METRICS[id].min,CARE_METRICS[id].max))||!count(s.gearMask,15))return false;
    fields.push('basis','gearMask');
  }
  if(s?.harvest!==undefined){
    const h=s.harvest;
    if(!exact(h,['at','cropId','quantity','nitrogen','phosphorus','potassium'])||!knownTime(h.at,elapsed)||
        !word(h.cropId)||!count(h.quantity,99)||h.quantity<1||!['nitrogen','phosphorus','potassium'].every(id=>number(h[id],-100,100)))return false;
    fields.push('harvest');
  }
  if(s?.surface!==undefined){
    const f=s.surface;
    const hasZones=f?.zones!==undefined;
    if(hasZones&&(!key.startsWith('bed/')||!validSurfaceZones(f.zones,f.level)))return false;
    if(!exact(f,['at','level','pending','duration',...(hasZones?['zones']:[])])||!knownTime(f.at,elapsed)||!number(f.level,0,1)||!number(f.pending,0,1)||
        !count(f.duration,90)||f.pending>f.level+1e-8||(f.duration===0)!==(f.pending===0))return false;
    fields.push('surface');
  }
  return exact(s,fields)&&knownTime(s.at,elapsed)&&number(s.mist,0,50)&&
    exact(s.settings,EQUIPMENT)&&EQUIPMENT.every(k=>count(s.settings[k],3))&&
    exact(s.values,SOIL_VALUES)&&SOIL_VALUES.every(id=>number(s.values[id],CARE_METRICS[id].min,CARE_METRICS[id].max));
}
function validLeaf(s,elapsed){
  const fields=['at','cropId','varietyId','identity','pests','disease','prune'];
  if(s?.feedings!==undefined){
    const table=s.feedings;
    if(!record(table)||!Object.keys(table).length||!Object.entries(table).every(([id,m])=>CARE_NUTRIENTS.includes(id)&&
        (m?.phase===undefined?exact(m,['at','growth','before','after']):
          typeof m.phase==='string'&&Object.hasOwn(CARE_NUTRIENT_PHASES,m.phase)&&exact(m,['at','growth','before','after','phase']))&&
        knownTime(m.at,s.at)&&number(m.growth,0,1)&&
        number(m.before,0,100)&&number(m.after,0,100)&&m.before!==m.after))return false;
    fields.push('feedings');
  }
  if(s?.history!==undefined){
    if(!validWorkHistory(s.history,elapsed))return false;
    fields.push('history');
  }
  if(s?.naturalPests!==undefined||s?.naturalDisease!==undefined){
    if(!number(s.naturalPests,0,100)||!number(s.naturalDisease,0,100))return false;
    fields.push('naturalPests','naturalDisease');
  }
  return exact(s,fields)&&knownTime(s.at,elapsed)&&word(s.cropId)&&word(s.varietyId)&&
    typeof s.identity==='string'&&s.identity.length<=96&&number(s.pests,0,100)&&number(s.disease,0,100)&&number(s.prune,0,100);
}
const addressKey=k=>word(k)&&careSiteKey(k)===k;
const carriedLeaves=['carry/transplant','carry/travel','carry/scion'];
const leafKey=k=>addressKey(k)||carriedLeaves.includes(k);
// Bit positions are part of the portable format. Append new tools at the end.
const creditActions=['sprinkle','water','drain','loosen','mulch','compost','lime','acidify','clean','rinse','shade','screen','mist',
  'vent','removePests','pruneSick','feedN','feedP','feedK'];
const creditFlags=Object.fromEntries(creditActions.map((id,i)=>[id,2**i])),creditMaximum=2**creditActions.length-1;
function legacyCredit(key){
  const split=key.lastIndexOf('/'),site=key.slice(0,split),id=key.slice(split+1);
  return Object.hasOwn(creditFlags,id)&&addressKey(site)?{site,flag:creditFlags[id]}:null;
}
function validCredits(credits){
  if(!record(credits)||Object.keys(credits).length>CARE_SITE_LIMIT*creditActions.length)return false;
  const seen=new Map();
  for(const [key,n] of Object.entries(credits)){
    let site=key,mask=n;
    if(addressKey(key)){if(!count(n,creditMaximum)||!n)return false;}
    else{
      const previous=legacyCredit(key);if(!previous||!count(n,3))return false;
      site=previous.site;mask=previous.flag;
    }
    const existing=seen.get(site)??0;
    if(existing&mask)return false;
    seen.set(site,existing|mask);
  }
  return true;
}
const compactCredits=new WeakSet();
export function creditCareWork(state,day,site,action){
  if(state.creditDay!==day){state.credits={};state.creditDay=day;}
  const table=state.credits;
  if(!compactCredits.has(table)){
    // Older saves used one key per site and tool. Preserve even a stored zero:
    // its presence already meant that tool was credited at this site today.
    for(const key of Object.keys(table)){
      const old=legacyCredit(key);if(!old)continue;
      table[old.site]=(table[old.site]??0)|old.flag;delete table[key];
    }
    compactCredits.add(table);
  }
  const flag=creditFlags[action],existing=table[site]??0;
  if(!flag||existing&flag)return 0;
  table[site]=existing|flag;return 1;
}
const validTable=(t,fn,keyTest,limit=CARE_SITE_LIMIT)=>record(t)&&Object.keys(t).length<=limit&&Object.entries(t).every(([k,v])=>keyTest(k)&&fn(v,k));
function validLog(row,elapsed){
  if(!record(row)||!Object.hasOwn(CARE_ACTIONS,row.action)||!Array.isArray(row.targets))return false;
  const metric=CARE_METRICS[CARE_ACTIONS[row.action].metricId],samples=row.samples;
  const fields=['at','action','dose','targets','cost','water','xp'];
  if(row.waterSpot!==undefined||row.spotSurface!==undefined){
    const {waterSpot,spotSurface}=row;
    if(row.action!=='sprinkle'||row.targets.length!==1||!validWaterSpot(waterSpot,row.targets[0])||
        (row.selection!==undefined&&row.selection?.length!==1)||!exact(spotSurface,['before','after'])||
        !number(spotSurface.before,0,100)||!number(spotSurface.after,0,100)||spotSurface.after+1e-7<spotSurface.before)return false;
    fields.push('waterSpot','spotSurface');
  }
  if(row.facings!==undefined){
    if(row.action!=='screen'||!row.dose||!Array.isArray(row.facings)||row.facings.length!==row.targets.length||
        row.facings.some(v=>typeof v!=='string'||!Object.hasOwn(WIND_SIDES,v))||row.facing!==undefined)return false;
    fields.push('facings');
  }
  if(row.facing!==undefined){
    if(row.action!=='screen'||!row.dose||typeof row.facing!=='string'||row.facing==='auto'||!Object.hasOwn(WIND_SIDES,row.facing))return false;
    fields.push('facing');
  }
  if(row.scope!==undefined||row.selection!==undefined){
    if(row.scope!=='needed'||!CARE_ACTIONS[row.action].scopeRule||!Array.isArray(row.selection)||row.selection.length>6||
        !row.selection.every(addressKey)||new Set(row.selection).size!==row.selection.length||!row.targets.every(k=>row.selection.includes(k)))return false;
    fields.push('scope','selection');
  }
  if(row.skipped!==undefined){
    if(row.scope!=='needed'||!Array.isArray(row.skipped))return false;
    const keys=row.selection.filter(k=>!row.targets.includes(k));
    if(!keys.length||row.skipped.length!==keys.length||!row.skipped.every((s,i)=>record(s)&&
        exact(s,['key','cropId','varietyId',...(s.endedAt===undefined?[]:['endedAt'])])&&s.key===keys[i]&&
        word(s.cropId)&&word(s.varietyId)&&(s.endedAt===undefined||knownTime(s.endedAt,elapsed)&&s.endedAt>=row.at)))return false;
    fields.push('skipped');
  }
  if(row.shared!==undefined){
    if(!Array.isArray(row.shared)||row.shared.length>56||!row.shared.every(addressKey)||new Set(row.shared).size!==row.shared.length||
        row.shared.some(k=>row.targets.includes(k)))return false;
    fields.push('shared');
  }
  if(samples!==undefined){
    if(!Array.isArray(samples)||samples.length!==row.targets.length||!samples.every(s=>record(s)&&exact(s,['cropId','varietyId','before','after',...(s.endedAt===undefined?[]:['endedAt'])])&&
      (s.endedAt===undefined||knownTime(s.endedAt,elapsed)&&s.endedAt>=row.at)&&
      word(s.cropId)&&word(s.varietyId)&&number(s.before,metric.min,metric.max)&&number(s.after,metric.min,metric.max)))return false;
    fields.push('samples');
  }
  return exact(row,fields)&&knownTime(row.at,elapsed)&&
    count(row.dose,3)&&Array.isArray(row.targets)&&row.targets.length>0&&row.targets.length<=6&&row.targets.every(addressKey)&&new Set(row.targets).size===row.targets.length&&
    count(row.cost,60)&&count(row.water,18)&&count(row.xp,18);
}
export function validPlantCare(raw,elapsed){
  const fields=['version','xp','revision','soils','plants','creditDay','credits','log'];
  if(raw?.readings!==undefined){
    if(!validKeptReadings(raw.readings,elapsed))return false;
    fields.push('readings');
  }
  if(raw?.harvests!==undefined){
    if(!validCareHarvests(raw.harvests,elapsed))return false;
    fields.push('harvests');
  }
  return exact(raw,fields)&&raw.version===1&&count(raw.xp)&&count(raw.revision)&&
    count(raw.creditDay,1+Math.floor((elapsed+84)/DAY))&&validTable(raw.soils,(s,k)=>validSoil(s,elapsed,k),addressKey)&&
    validTable(raw.plants,p=>validLeaf(p,elapsed),leafKey,CARE_SITE_LIMIT+carriedLeaves.length)&&validCredits(raw.credits)&&
    Array.isArray(raw.log)&&raw.log.length<=24&&raw.log.every(r=>validLog(r,elapsed));
}
const occupantSerial=new WeakMap();
export const careOccupantRevision=plant=>occupantSerial.get(plant)??0;
export function forgetCareOccupant(farm,key,plant){
  if(plant)occupantSerial.set(plant,careOccupantRevision(plant)+1);
  const parent=isRiceTerraceKey(key)||/^(border|cover)\/(meadow|coast|highland)\/[0-3]$/.test(key);
  forgetSpecimen(farm,key,parent);
  const state=farm?.plantCare;
  if(!state)return;
  endSiteObservations(state,key,farm.elapsed,parent);
  const keys=parent?Object.keys(state.plants).filter(k=>k===key||k.startsWith(key+'/')):[key];
  let removed=false;
  for(const k of keys)if(Object.hasOwn(state.plants,k)){delete state.plants[k];removed=true;}
  if(removed)state.revision=Math.min(Number.MAX_SAFE_INTEGER,state.revision+1);
}
// Soil and equipment stay with their container. A single saved leaf record
// follows a carried seedling independently of the extension's origin ledger.
export function moveCareLeaf(farm,fromKey,toKey,plant,options={}){
  if(plant)occupantSerial.set(plant,careOccupantRevision(plant)+1);
  moveSpecimen(farm,fromKey,toKey,plant,options);
  const state=farm?.plantCare;
  if(!state||fromKey===toKey)return;
  moveSiteObservations(state,fromKey,toKey,plant,farm.elapsed);
  const row=state.plants[fromKey],old=state.plants[toKey];
  // A reading can follow a plant that has never been treated. Its leaf marks
  // at lift are the source site's current reading, even when the saved note
  // was made much earlier. Soil-only notes stay with the original site.
  const cropId=plant?.cropId??plant?.fruitId;
  const observed=toKey.startsWith('carry/')&&state.readings?.some(r=>r.endedAt===undefined&&
    r.currentKey===toKey&&r.cropId===cropId&&r.varietyId===plant?.varietyId);
  if(!row&&!old&&!observed)return;
  const {sourceIdentity,targetIdentity,moisture=plant?.moisture}=options;
  const matches=row&&cropId===row.cropId&&plant?.varietyId===row.varietyId&&
    (sourceIdentity==null||row.identity===String(sourceIdentity));
  let moved=matches?row:null;
  if((matches||observed)&&!fromKey.startsWith('carry/')&&moved?.at!==farm.elapsed&&number(moisture,0,1)){
    const source={...careHabitat(farm,fromKey,options),soilKey:options.soilKey??fromKey,
      cropId,varietyId:plant.varietyId,plantIdentity:sourceIdentity,moisture};
    moved=leafAt(state,source,farm.elapsed);
  }
  if(moved){
    moved={...moved,at:farm.elapsed,identity:String(targetIdentity??'')};
    delete moved.feedings;
  }
  delete state.plants[fromKey];delete state.plants[toKey];
  if(moved)state.plants[toKey]=moved;
  state.revision=Math.min(Number.MAX_SAFE_INTEGER,state.revision+1);
}
export function careCellKey(farm,cell){
  if(!farm||!cell)return null;
  if(Number.isInteger(cell.id))return 'pot/'+farm.regionId+'/'+cell.id;
  const region=farm.regions[farm.regionId];
  for(let b=0;b<region.beds.length;b++){
    const i=region.beds[b].indexOf(cell);if(i>=0)return 'bed/'+farm.regionId+'/'+b+'/'+i;
  }
  return null;
}
export function forgetCareCell(farm,cell){
  const key=careCellKey(farm,cell);if(key)forgetCareOccupant(farm,key,cell);
}
function freezeFoliage(state,site,soilKey,at){
  const row=state.plants[site.key];
  if(!row)return;
  const actual={...site,cropId:row.cropId,varietyId:row.varietyId,plantIdentity:row.identity,soilKey};
  state.plants[actual.key]=leafAt(state,actual,at);
}
// Preserve existing marks and measured topsoil before a real roof, case lid
// or shade location changes. Remaining water continues down to these roots.
export function noteNativeCanopy(farm,key,moisture,options={}){
  const state=farm?.plantCare,soilKey=options.soilKey??key,row=state?.plants[key];
  if(!(row||state?.soils[soilKey])||!number(moisture,0,1))return;
  const at=farm.elapsed,site={...careHabitat(farm,key,options),moisture};
  if(row&&row.at<at)freezeFoliage(state,site,soilKey,at);
  const soil=soilAt(state,soilKey,at,site);
  soil.surface=surfaceWaterAt(site,amendedSoil(soil,site),at);
  // Cover changes the natural rain exposure for soluble material. Its current
  // amount becomes the starting value at the new exposure. Solid amendments
  // keep their actual age.
  const exposed=site.indoor||options.sameSoilWeather?[]:['salinity','pollution','nitrogen','potassium'];
  state.soils[soilKey]=retainSoilChanges(state,soilKey,site,soil,exposed);
  state.revision=Math.min(Number.MAX_SAFE_INTEGER,state.revision+1);
}
export function finishNativeMulch(farm,region,bed,at){
  const state=farm.plantCare;
  if(!state)return;
  let retained=false;
  for(const [index,cell] of farm.regions[region].beds[bed].entries()){
    const key='bed/'+region+'/'+bed+'/'+index,previous=state.soils[key];
    if(!previous&&!state.plants[key])continue;
    // Take the limiting value just before the straw ceases to protect the
    // surface. The new exposure starts at exactly the same water level.
    const site={...careHabitat(farm,key),moisture:cell.moisture,nativeMulchUntil:at+1};
    const soil=soilAt(state,key,at,site),surface=surfaceWaterAt(site,amendedSoil(soil,site),at);
    state.soils[key]={...(previous??soil),surface};retained=true;
  }
  if(retained)state.revision=Math.min(Number.MAX_SAFE_INTEGER,state.revision+1);
}
export function noteNativeBedCanopy(farm,bed,changesRainAccess=false){
  if(!farm?.plantCare)return;
  const cells=farm.regions[farm.regionId]?.beds?.[bed];if(!cells)return;
  for(const [index,cell] of cells.entries())noteNativeCanopy(farm,'bed/'+farm.regionId+'/'+bed+'/'+index,cell.moisture,{sameSoilWeather:!changesRainAccess});
}
export function noteNativeWater(farm,key,before,after,options={}){
  const state=farm?.plantCare,soilKey=options.soilKey??key;
  if(!state||typeof key!=='string'||!(after>before)||key.startsWith('rice/'))return;
  const graft=key.startsWith('tree/')?'graft/'+key.slice(5):null;
  if(!state.soils[soilKey]&&!state.plants[key]&&!(graft&&state.plants[graft]))return;
  const at=farm.elapsed,site={...careHabitat(farm,key,options),moisture:before};
  // Pressure reacts as soon as the reservoir fills. Existing bite marks and
  // spots carry over that instant, including those on a grafted branch.
  freezeFoliage(state,site,soilKey,at);
  if(graft&&state.plants[graft])freezeFoliage(state,{...site,key:graft,kind:'graft'},soilKey,at);
  const soil=soilAt(state,soilKey,at,site);
  const top=surfaceWaterAt(site,amendedSoil(soil,site),at),splash=options.bottom?.12:.88;
  setSurfaceLevel(top,top.level+Math.min(1-top.level,(after-before)*splash));
  state.soils[soilKey]={...(state.soils[soilKey]??soil),surface:top};
  state.revision=Math.min(Number.MAX_SAFE_INTEGER,state.revision+1);
}
// Measure the local amendment relative to the shared field at this instant.
// Untreated tufts are included in the area denominator so moving one handful
// of material cannot create a whole planting cell's worth of fertilizer.
export function previewCoverSoilTransfer(farm,region,bed,species){
  const count=coverPlantCount(species),state=farm?.plantCare,at=farm?.elapsed;
  const cells=Array.from({length:6},(_,cell)=>({cell,key:'bed/'+region+'/'+bed+'/'+cell,tufts:0,managed:0,changes:[]}));
  const sums=cells.map(()=>Object.fromEntries(SOIL_VALUES.map(id=>[id,0])));
  if(!careSiteKey({kind:'cover',regionId:region,bed,tuft:0})||!count)return {managed:0,cells:[]};
  let managed=0;
  for(let i=0;i<count;i++){
    const key='cover/'+region+'/'+bed+'/'+i,fieldKey=coverFieldKey(key,species),cell=Number(fieldKey.split('/').at(-1)),row=cells[cell];
    row.tufts++;
    if(!state?.soils[key])continue;
    const site=careHabitat(farm,key,{cropId:species}),local=soilAt(state,key,at,site),base=coverGround(state,key,at,site,fieldKey);
    row.managed++;managed++;
    const inflow=rootFlowAt(local,at);
    if(inflow.pending){
      // A unit of water per tuft occupies 6 / count of a vegetable cell.
      (row.streams??=[]).push([inflow.duration,inflow.rate*cells.length/count]);
    }
    for(const id of SOIL_VALUES)sums[cell][id]+=local.values[id]-base[id];
  }
  for(const row of cells){
    if(!row.managed)continue;
    const existing=soilAt(state,row.key,at,careHabitat(farm,row.key));
    for(const id of SOIL_VALUES){
      const m=CARE_METRICS[id],before=existing.values[id],after=limit(before+sums[row.cell][id]/row.tufts,m.min,m.max);
      if(Math.abs(after-before)>1e-8)row.changes.push({id,before,after,delta:after-before});
    }
  }
  return {managed,cells};
}
export function transferCoverSoil(farm,region,bed,species){
  const result=previewCoverSoilTransfer(farm,region,bed,species),state=farm?.plantCare;
  if(!state||!result.cells.length)return result;
  for(const row of result.cells)if(row.changes.length||row.streams){
    const site=careHabitat(farm,row.key),soil=soilAt(state,row.key,farm.elapsed,site);
    for(const change of row.changes)soil.values[change.id]=change.after;
    const next=row.changes.length?retainSoilChanges(state,row.key,site,soil,row.changes.map(change=>change.id)):{...(state.soils[row.key]??soil)};
    if(row.streams)next.seepage=mergeSeepage(next.seepage,row.streams,farm.elapsed);
    state.soils[row.key]=next;
  }
  const prefix='cover/'+region+'/'+bed+'/';
  let removed=false;
  for(const key of Object.keys(state.soils))if(key.startsWith(prefix)){
    delete state.soils[key];removed=true;
  }
  if(removed)state.revision=Math.min(Number.MAX_SAFE_INTEGER,state.revision+1);
  return result;
}
function harvestedSoil(state,key,cropId,quantity,site,at){
  const soil=soilAt(state,key,at,site);
  let draw=[2.1,1.6,3.8];
  if(['carrot','ginger','taro'].includes(cropId))draw=[2.1,3.5,2.8];
  if(['lettuce','lavender'].includes(cropId))draw=[4.2,1.7,2.3];
  if(['rice','corn'].includes(cropId))draw=[3.9,1.8,3.1];
  if(cropId==='pea')draw=[-.9,1.9,2.4];
  const amount=Math.min(3,Math.sqrt(quantity)),fields=['nitrogen','phosphorus','potassium'];
  const harvest={at,cropId,quantity};
  for(let i=0;i<fields.length;i++){
    const id=fields[i],before=soil.values[id];soil.values[id]=limit(before-draw[i]*amount,0,100);
    harvest[id]=soil.values[id]-before;
  }
  soil.harvest=harvest;state.soils[key]=retainSoilChanges(state,key,site,soil,fields.filter(id=>harvest[id]!==0));
}
export function noteCareHarvest(farm,key,cropId,quantity=1,options={}){
  const state=farm?.plantCare,soilKey=options.soilKey??key;
  if(!state||typeof key!=='string'||!Number.isSafeInteger(quantity)||quantity<1||quantity>99)return null;
  const terrace=isRiceTerraceKey(key),at=farm.elapsed;
  const leafKeys=terrace?Object.keys(state.plants).filter(k=>k===key||riceParentKey(k)===key):[key];
  const orchard=soilKey.startsWith('tree/'),perennial=orchard||key.startsWith('island/')||key.startsWith('case/');
  const crowns=orchard?[soilKey,'graft/'+soilKey.slice(5)]:[key];
  const hasParent=Boolean(state.soils[soilKey]||crowns.some(k=>state.plants[k]));
  const soilKeys=hasParent?[soilKey]:terrace?[...new Set([...Object.keys(state.soils),...leafKeys].filter(k=>riceParentKey(k)===key))]:[];
  if(!soilKeys.length&&!leafKeys.some(k=>state.plants[k]))return null;
  const {varietyId,moisture}=options;
  // Picking fruit removes nutrients from a surviving plant's roots. Remember
  // the marks that were already on both crowns before changing their common soil.
  if(perennial&&number(moisture,0,1))for(const k of crowns){
    if(state.plants[k]?.at<at)freezeFoliage(state,{...careHabitat(farm,k,options),moisture},soilKey,at);
  }
  function finalReading(k){
    if(!number(moisture,0,1))return null;
    const sk=terrace?k:soilKey,site={...careHabitat(farm,k,options),key:k,soilKey:sk,cropId,varietyId,moisture,plantIdentity:options.identity};
    const soil=amendedSoil(soilAt(state,sk,at,site),site);
    return {moisture:moisture*100,disease:leafAt(state,site,at).disease,...soil.values};
  }
  const receipt=finishCareHistory(state,key,cropId,varietyId,quantity,at,leafKeys,finalReading,options);
  for(const sk of soilKeys)harvestedSoil(state,sk,cropId,quantity,careHabitat(farm,sk,options),at);
  state.revision=Math.min(Number.MAX_SAFE_INTEGER,state.revision+1);
  return receipt;
}
const neutral=Object.freeze({growth:1,evaporation:1,rain:1,infiltration:0});
// The measured stage belongs to this individual feeding. As the soil returns
// to its natural values, the nutrient response disappears with the same clock.
export function siteFeedings(state,site,at){
  function recorded(key){
    const row=state?.plants[key];
    if(!row?.feedings||row.at>at||row.cropId!==site.cropId||row.varietyId!==site.varietyId)return null;
    if(site.plantIdentity!=null&&row.identity!==String(site.plantIdentity)&&!(key!==site.key&&row.identity===''))return null;
    return row.feedings;
  }
  const own=recorded(site.key),parent=riceParentKey(site.key),shared=parent&&recorded(parent);
  return own&&shared?{...shared,...own}:own||shared;
}
function soilResponse(values,cropId,varietyId,feedings,at){
  let stress=0;
  for(const [id,weight] of [['drainage',.12],['compaction',.16],['organic',.13],['ph',.16],['pollution',.15],['salinity',.22]]){
    const [lo,hi]=careIdeal(id,cropId,varietyId),span=id==='ph'?1.35:35;
    stress+=weight*Math.min(1.55,(Math.max(0,lo-values[id],values[id]-hi))/span);
  }
  for(const id of CARE_NUTRIENTS){
    const sample=feedings?.[id],current=sample?.at<=at&&at-sample.at<RECOVERY?sample:null;
    stress+=nutrientStress(id,values[id],cropId,varietyId,current?.growth,current?.phase);
  }
  return stress;
}
function canopyStress(cropId,varietyId,air,sun){
  let stress=0;
  for(const [id,weight] of [['temperature',.026],['humidity',.0043],['wind',.039],['shade',.0025*sun]]){
    const [low,high]=careIdeal(id,cropId,varietyId);
    stress+=weight*Math.max(0,low-air[id],air[id]-high);
  }
  return Math.min(.77,stress);
}
const projectionSamples=new WeakMap();
export function withCareProjectionSamples(farm,run){
  if(projectionSamples.has(farm))return run();
  projectionSamples.set(farm,new Map());
  try{return run();}finally{projectionSamples.delete(farm);}
}
const intervalSamples=new WeakMap();
function cachedFactors(table,farm,key,cropId,at,options){
  const state=farm.plantCare,soilKey=options.soilKey??key,ground=state?.soils[soilKey],leaf=state?.plants[key];
  const habitat=careHabitat(farm,key,options),parent=riceParentKey(key),field=coverFieldKey(key,cropId);
  const shared=state?.soils[parent||field],sharedLeaf=parent&&state?.plants[parent],hit=table.get(key);
  if(hit&&hit.state===state&&hit.revision===state?.revision&&hit.at===at&&hit.cropId===cropId&&
    hit.ground===ground&&hit.leaf===leaf&&hit.shared===shared&&hit.sharedLeaf===sharedLeaf&&hit.soilKey===soilKey&&
    hit.varietyId===options.varietyId&&hit.identity===options.identity&&hit.covered===habitat.covered&&
    hit.compost===habitat.compostCharges&&hit.mulch===habitat.nativeMulchUntil&&hit.exposure===habitat.exposure)return hit.factors;
  const factors=evaluatedCareFactors(farm,key,cropId,at,options);
  table.set(key,{state,revision:state?.revision,at,cropId,soilKey,ground,leaf,shared,sharedLeaf,
    varietyId:options.varietyId,identity:options.identity,covered:habitat.covered,
    compost:habitat.compostCharges,mulch:habitat.nativeMulchUntil,exposure:habitat.exposure,factors});
  return factors;
}
export function careFactorsAt(farm,key,cropId,at,options={}){
  const table=farm&&projectionSamples.get(farm);
  return table?cachedFactors(table,farm,key,cropId,at,options):evaluatedCareFactors(farm,key,cropId,at,options);
}
function intervalFactors(farm,key,cropId,at,options){
  // Walking through an absolute 20-second interval uses the same sample on
  // every tick. A tillage action, replacement root, drip, greenhouse roof,
  // compost charge or moved pot invalidates the sample at that same instant.
  let table=projectionSamples.get(farm)??intervalSamples.get(farm);
  if(!table){table=new Map();intervalSamples.set(farm,table);}
  return cachedFactors(table,farm,key,cropId,at,options);
}
function evaluatedCareFactors(farm,key,cropId,at,options){
  const state=farm?.plantCare,soilKey=options.soilKey??key,record=state?.soils[soilKey],source=state?.plants[key];
  const parent=riceParentKey(key),field=coverFieldKey(key,cropId);
  if(!(record?.at<=at)&&!(source?.at<=at)&&!(field&&state?.soils[field]?.at<=at))return parent?careFactorsAt(farm,parent,cropId,at,{...options,soilKey:parent}):neutral;
  const varietyId=options.varietyId??source?.varietyId??'standard';
  const site={...careHabitat(farm,key,options),soilKey,cropId,varietyId,plantIdentity:options.identity,moisture:.55};
  const soil=amendedSoil(soilAt(state,soilKey,at,site),site),{settings:s,values:v}=soil;
  const nativeKey=parent&&state.soils[parent]?.at<=at?parent:soilKey;
  const untreated=amendedSoil(soilAt(null,nativeKey,at,site),site),base=untreated.values;
  const climate=sampleCareWeather(site,at),air=nativeAir(site,climate,soil,at),native=nativeAir(site,climate,untreated,at);
  const leaf=leafAt(state,site,at);
  const feedings=siteFeedings(state,site,at);
  const health=(leaf.naturalPests-leaf.pests)*.0028+(leaf.naturalDisease-leaf.disease)*.0038-leaf.prune*.0023;
  const sun=Math.max(0,Math.sin(Math.PI*((climate.hour+climate.minute/60)-5)/15));
  const protection=canopyStress(cropId,varietyId,native,sun)-canopyStress(cropId,varietyId,air,sun);
  const screen=effectiveScreen(site,soil,climate);
  const drying=(air.temperature-native.temperature)*.014+(native.humidity-air.humidity)*.004+(air.wind-native.wind)*.042;
  return {
    growth:limit(1+soilResponse(base,cropId,varietyId,feedings,at)-soilResponse(v,cropId,varietyId,feedings,at)+health+protection+
      (v.organic-base.organic)*.00048,.35,1.49),
    evaporation:limit(1-.11*s.mulch-.045*s.shade-.025*screen+.025*s.vent+drying+
      (v.drainage-base.drainage)*.003-(v.organic-base.organic)*.002,.26,1.75),
    infiltration:rootFlowAt(record,at,field&&state.soils[field],coverWaterShare(field,cropId)).rate,
    rain:limit(1-.07*s.mulch-.09*s.shade-.03*screen+(v.drainage-base.drainage)*.0018,.45,1.25),
  };
}
function averageYear(farm,key,cropId,start,options){
  const mean={growth:0,evaporation:0,rain:0,infiltration:0};
  for(let t=start;t<start+YEAR;t+=ROUND){
    const factors=intervalFactors(farm,key,cropId,t,options);
    for(const id of ['growth','evaporation','rain'])mean[id]+=factors[id]*ROUND/YEAR;
  }
  return mean;
}
// Use absolute calendar boundaries so a night in the cottage agrees with
// walking through the same weather. Native outdoor models already split their
// calendars. Sheltered multi-year waits retain the first and last full years,
// long enough for a dry-down, and integrate steady intervening weather cycles.
export function forCareInterval(farm,key,cropId,start,seconds,nativeStep,options={}){
  if(!(seconds>0))return;
  const state=farm?.plantCare,ground=state?.soils[options.soilKey??key],leaf=state?.plants[key];
  const field=state&&coverFieldKey(key,cropId),underlying=field&&state.soils[field];
  const share=underlying?coverWaterShare(field,cropId):0;
  if(!ground&&!leaf&&!underlying){nativeStep(seconds,neutral,start);return;}
  const parent=riceParentKey(key),parentSoil=parent&&state?.soils[parent],parentLeaf=parent&&state?.plants[parent];
  const settled=Math.max(ground?.at??0,leaf?.at??0,parentSoil?.at??0,parentLeaf?.at??0,underlying?.at??0)+RECOVERY;
  const lastFlow=s=>Math.max(s?.surface?.pending?s.surface.at+s.surface.duration:0,s?.seepage?s.seepage.at+s.seepage.streams.at(-1)[0]:0);
  const stable=Math.max(settled,lastFlow(ground),lastFlow(underlying)),end=start+seconds;
  const exposed=[ground?.settings,parentSoil?.settings].some(gear=>gear&&(gear.shade>0||gear.screen>0||gear.vent>0));
  function dispatch(span,factors,sample){
    if(!parent){nativeStep(span,factors,sample);return;}
    // The paddy already integrates the common terrace before its individual
    // hills. Give that inner integrator only the deviation from the terrace.
    const inherited=intervalFactors(farm,parent,cropId,sample,{...options,soilKey:parent});
    nativeStep(span,{growth:factors.growth/inherited.growth,evaporation:factors.evaporation/inherited.evaporation,
      rain:factors.rain/inherited.rain,infiltration:0},sample);
  }
  let cursor=start;
  while(cursor<end){
    const bucket=ROUND*Math.floor((cursor+START_SECONDS)/ROUND)-START_SECONDS;
    const readyGround=ground?.at<=cursor,readyLeaf=leaf?.at<=cursor,readyField=underlying?.at<=cursor;
    if(!readyGround&&!readyLeaf&&!readyField){
      const until=Math.min(ground?.at??Infinity,leaf?.at??Infinity,underlying?.at??Infinity,end);
      nativeStep(until-cursor,neutral,cursor);cursor=until;continue;
    }
    if(cursor>=stable&&!exposed){
      dispatch(end-cursor,intervalFactors(farm,key,cropId,cursor,options),cursor);return;
    }
    if(cursor>=stable+YEAR&&cursor===bucket&&end-cursor>=3*YEAR){
      const span=(Math.floor((end-cursor)/YEAR)-1)*YEAR;
      dispatch(span,averageYear(farm,key,cropId,cursor,options),cursor);cursor+=span;continue;
    }
    const sampleAt=Math.max(0,bucket,readyGround?ground.at:0,readyLeaf?leaf.at:0,readyField?underlying.at:0,
      parentSoil?.at<=cursor?parentSoil.at:0,parentLeaf?.at<=cursor?parentLeaf.at:0);
    const inflow=rootFlowAt(ground,cursor,underlying,share);
    const until=Math.min(end,bucket+ROUND,ground&&!readyGround?ground.at:Infinity,leaf&&!readyLeaf?leaf.at:Infinity,underlying&&!readyField?underlying.at:Infinity,
      inflow.next,stable>cursor?stable:Infinity);
    const factors=intervalFactors(farm,key,cropId,sampleAt,options);
    dispatch(until-cursor,{...factors,infiltration:inflow.rate},sampleAt);cursor=until;
  }
}

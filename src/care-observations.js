import {careAddress,careSiteKey} from './care-address.js';
import {COTTAGES} from './cottage-layout.js';
import {CARE_METRICS} from './plant-care-catalog.js';
import {DAY_SECONDS,START_SECONDS,REGIONS,WEATHER} from './garden-weather.js';
import {WIND_SIDES,windDirectionName} from './garden-wind.js';
import {isCoreMoisture} from './plant-care-water.js';
import {MIST_DRAINS} from './mist-roots.js';
import {POT_EXPOSURES} from './pot-microclimate.js';
import {sameBedOffset,validBedOffset} from './care-soil-position.js';

export const MAX_CARE_READINGS=12;
const bounded=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi;
const time=(n,end)=>Number.isSafeInteger(n)&&bounded(n,0,end);
const word=s=>typeof s==='string'&&/^[a-z][a-zA-Z0-9_-]{0,63}$/.test(s);
const short=(s,max)=>typeof s==='string'&&s.length>0&&s.length<=max;
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>record(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));

function sampleStamp(row){
  return [row.key,row.metric,row.at,row.depthCm??'layer',row.value].join('~');
}
export const readingPlantKey=row=>row.currentKey??row.key;
export function isBedSoilMetric(id){
  const metric=CARE_METRICS[id];
  return Boolean(metric&&['soil','water','nutrients'].includes(metric.group)&&(!metric.kinds||metric.kinds.includes('bed')));
}
export function readingPlace(address){
  const region=address?.regionId;
  if(['case','tray'].includes(address?.kind)&&COTTAGES[region])return COTTAGES[region].name;
  if(region==='island')return '검은모래섬';
  if(region==='mist')return '비안개숲';
  return REGIONS[region]?.name??'';
}
const carriers={transplant:'운반 화분',travel:'여행 화분',scion:'접붙일 눈가지'};
const transport={bed:'transplant',tray:'transplant',runner:'transplant',pot:'transplant',hall:'transplant',case:'travel',graft:'scion'};
function transportKind(key){
  if(typeof key!=='string')return null;
  if(key.startsWith('carry/')){
    const type=key.slice(6);
    return Object.hasOwn(carriers,type)?type:null;
  }
  const a=careAddress(key);
  return a&&careSiteKey(a)===key?transport[a.kind]??null:null;
}
export function savedReadingId(row){
  return sampleStamp(row)+(row.repeat?'~'+row.repeat:'');
}

function settingKind(site,metric){
  const group=CARE_METRICS[metric]?.group;
  if(site==='case'&&(group==='water'||group==='air'))return 'case';
  if((site==='mist'||site==='pot')&&group==='water')return site;
  if(['bed','runner','border'].includes(site)&&(group==='water'||metric==='humidity'||metric==='temperature'))return 'greenhouse';
  return metric==='wind'?'wind':null;
}
export function fieldReadingSetting(row,metric){
  const kind=settingKind(row.address.kind,metric);
  if(kind==='case'&&row.travelCase){
    const {lid,window}=row.travelCase;
    return {kind,lid,minute:60*window.hour+window.minute};
  }
  if(kind==='mist'&&row.mistRoots)return {kind,drain:row.mistRoots.drain,reedMat:row.covered};
  if(kind==='pot')return {kind,exposure:row.exposure};
  if(kind==='greenhouse')return {kind,roof:row.covered,weather:row.climate.weatherId};
  if(kind==='wind')return {kind,bearing:row.wind.bearing,facing:row.wind.facing,level:row.settings.screen};
  return null;
}
function validSetting(value,site,metric){
  if(!record(value)||value.kind!==settingKind(site,metric))return false;
  if(value.kind==='case')return exact(value,['kind','lid','minute'])&&['open','closed'].includes(value.lid)&&time(value.minute,1439);
  if(value.kind==='mist')return typeof value.drain==='string'&&Object.hasOwn(MIST_DRAINS,value.drain)&&
    (exact(value,['kind','drain'])||exact(value,['kind','drain','reedMat'])&&typeof value.reedMat==='boolean');
  if(value.kind==='pot')return exact(value,['kind','exposure'])&&typeof value.exposure==='string'&&Object.hasOwn(POT_EXPOSURES,value.exposure);
  if(value.kind==='greenhouse')return exact(value,['kind','roof','weather'])&&typeof value.roof==='boolean'&&
    typeof value.weather==='string'&&Object.hasOwn(WEATHER,value.weather);
  return value.kind==='wind'&&exact(value,['kind','bearing','facing','level'])&&bounded(value.bearing,0,360)&&
    typeof value.facing==='string'&&Object.hasOwn(WIND_SIDES,value.facing)&&time(value.level,3);
}
export function fieldReadingSettingLabel(s){
  if(!s)return '';
  if(s.kind==='case'){
    const clock=[Math.floor(s.minute/60),s.minute%60].map(v=>String(v).padStart(2,'0')).join(':');
    return (s.lid==='closed'?'뚜껑 닫힘':'뚜껑 열림')+' · '+clock+' 창가 기후';
  }
  if(s.kind==='mist')return '돌물꼬 · '+MIST_DRAINS[s.drain]+
    (s.reedMat===undefined?'':s.reedMat?' · 갈대발 펼침':' · 갈대발 걷힘');
  if(s.kind==='pot')return '토분 · '+POT_EXPOSURES[s.exposure].name;
  if(s.kind==='greenhouse')return (s.roof?'보전 온실 안 · 바깥 날씨 ':'노지 · ')+WEATHER[s.weather].name;
  const side=s.facing==='auto'?'풍향을 따르는':WIND_SIDES[s.facing].label+'쪽';
  const screen=s.level?side+' 바람막이 '+s.level+'단':'바람막이 없음';
  return windDirectionName(s.bearing)+'풍 · '+screen;
}
export function sameFieldSetting(a,b){
  if(!a||!b)return !a&&!b;
  const keys=Object.keys(a);
  return a.kind===b.kind&&keys.length===Object.keys(b).length&&keys.every(key=>a[key]===b[key]);
}

export function validKeptReadings(rows,elapsed){
  if(!Array.isArray(rows)||rows.length>MAX_CARE_READINGS)return false;
  const ids=new Set();
  return rows.every(r=>{
    if(!record(r)||careSiteKey(r.key)!==r.key||!r.key||!Object.hasOwn(CARE_METRICS,r.metric))return false;
    const m=CARE_METRICS[r.metric];
    if(m.kinds&&!m.kinds.includes(careAddress(r.key).kind))return false;
    const fields=['key','cropId','varietyId','label','metric','metricLabel','ideal','at','value'];
    if(r.setting!==undefined){
      if(!validSetting(r.setting,careAddress(r.key).kind,r.metric))return false;
      fields.push('setting');
    }
    if(!word(r.cropId)||!word(r.varietyId)||!short(r.label,180)||!short(r.metricLabel,64)||!time(r.at,elapsed)||
      !bounded(r.value,m.min,m.max)||!Array.isArray(r.ideal)||r.ideal.length!==2||
      !r.ideal.every(n=>bounded(n,m.min,m.max))||r.ideal[0]>r.ideal[1])return false;
    if(r.layer!==undefined){
      const l=r.layer;
      if(!exact(l,['id','label','depth'])||!['surface','root','subsoil'].includes(l.id)||!short(l.label,32)||
        !Array.isArray(l.depth)||l.depth.length!==2||!l.depth.every(n=>bounded(n,0,100))||l.depth[0]>=l.depth[1])return false;
      fields.push('layer');
    }
    if(r.depthCm!==undefined){
      if(!r.layer||!bounded(r.depthCm,...r.layer.depth))return false;
      fields.push('depthCm');
    }
    if(r.coreOffsetMm!==undefined){
      if(!Number.isFinite(r.depthCm)||careAddress(r.key).kind!=='bed'||!isBedSoilMetric(r.metric)||!validBedOffset(r.coreOffsetMm))return false;
      fields.push('coreOffsetMm');
    }
    if(r.pointMoisture!==undefined){
      if(r.pointMoisture!==true||!Number.isFinite(r.depthCm)||!isCoreMoisture(careAddress(r.key).kind,r.metric)||
        r.layer.id!==(r.metric==='moisture'?'root':'surface'))return false;
      fields.push('pointMoisture');
    }
    if(r.endedAt!==undefined){
      if(!time(r.endedAt,elapsed)||r.endedAt<r.at)return false;
      fields.push('endedAt');
    }
    if(r.currentKey!==undefined){
      const route=transportKind(r.key);
      if(m.group!=='health'||!route||r.currentKey===r.key||transportKind(r.currentKey)!==route)return false;
      fields.push('currentKey');
    }
    if(r.repeat!==undefined){
      if(!Number.isSafeInteger(r.repeat)||!bounded(r.repeat,1,MAX_CARE_READINGS-1))return false;
      fields.push('repeat');
    }
    const id=savedReadingId(r);
    if(!exact(r,fields)||ids.has(id))return false;
    ids.add(id);return true;
  });
}

export function readingRecord(sample,depthCm){
  return {key:sample.key,cropId:sample.cropId,varietyId:sample.varietyId,label:sample.label,
    metric:sample.metric.id,metricLabel:sample.metric.label,ideal:[...sample.metric.ideal],at:sample.at,value:sample.value,
    ...(sample.layer?{layer:structuredClone(sample.layer)}:{}),...(Number.isFinite(depthCm)?{depthCm}:{}),
    ...(sample.coreOffsetMm?{coreOffsetMm:{...sample.coreOffsetMm}}:{}),
    ...(sample.pointMoisture?{pointMoisture:true}:{}),...(sample.setting?{setting:{...sample.setting}}:{})};
}

export function keepCareReading(state,row,elapsed){
  if(!validKeptReadings([row],elapsed)||row.repeat!==undefined||row.endedAt!==undefined||row.currentKey!==undefined)return {ok:false,message:'측정한 지표와 깊이를 다시 확인해 주세요.'};
  const stamp=sampleStamp(row),readings=state.readings??[],same=readings.filter(r=>sampleStamp(r)===stamp);
  const current=same.find(r=>r.endedAt===undefined&&!r.currentKey&&r.cropId===row.cropId&&r.varietyId===row.varietyId&&
    sameFieldSetting(row.setting,r.setting)&&row.pointMoisture===r.pointMoisture&&sameBedOffset(row.coreOffsetMm,r.coreOffsetMm));
  if(current)return {ok:true,id:savedReadingId(current),alreadyKept:true,message:'이미 일지에 남긴 측정값입니다.'};
  if(readings.length>=MAX_CARE_READINGS)return {ok:false,message:'현장 측정 12개가 차 있습니다. 돌봄 일지에서 이전 측정을 정리해 주세요.'};
  // Harvest and replant can share a clock tick. Keep the original note's
  // stable link even when the replacement has exactly the same measurement.
  let repeat=0;
  while(same.some(r=>(r.repeat??0)===repeat))repeat++;
  if(repeat)row={...row,repeat};
  (state.readings??=[]).push(row);
  return {ok:true,id:savedReadingId(row),alreadyKept:false,message:'현장 측정값을 돌봄 일지에 남겼습니다.'};
}

export function forgetSavedReading(state,id){
  const i=state?.readings?.findIndex(row=>savedReadingId(row)===id)??-1;
  if(i<0)return false;
  state.readings.splice(i,1);
  if(!state.readings.length)delete state.readings;
  return true;
}

// Native harvest, moving a seedling and removing a stand all end a plant's
// occupancy. Its old reading still belongs to the plant that was measured.
export function endSiteObservations(state,key,at,wholeStand=false){
  const matches=k=>k===key||wholeStand&&k.startsWith(key+'/');
  for(const row of state.readings??[])if(row.endedAt===undefined&&matches(readingPlantKey(row)))row.endedAt=at;
  for(const log of state.log){
    for(const sample of log.skipped??[]){
      if(sample.endedAt===undefined&&matches(sample.key))sample.endedAt=at;
    }
    if(!log.samples)continue;
    for(let i=0;i<log.targets.length;i++){
      const sample=log.samples[i];
      if(sample.endedAt===undefined&&matches(log.targets[i]))sample.endedAt=at;
    }
  }
}

// The soil sample stays at its sampling site. A leaf reading can be repeated
// on the living seedling even after it has been lifted and planted elsewhere.
export function moveSiteObservations(state,from,to,plant,at){
  endSiteObservations(state,to,at);
  const mode=transportKind(from),cropId=plant?.cropId??plant?.fruitId;
  if(mode&&transportKind(to)===mode&&cropId){
    for(const row of state.readings??[]){
      if(row.endedAt!==undefined||readingPlantKey(row)!==from||CARE_METRICS[row.metric].group!=='health'||
        row.cropId!==cropId||row.varietyId!==plant.varietyId)continue;
      if(to===row.key)delete row.currentKey;else row.currentKey=to;
    }
  }
  endSiteObservations(state,from,at);
}

export function savedReadingView(row,current,{name}){
  const address=careAddress(row.key),regionLabel=readingPlace(address);
  const m=CARE_METRICS[row.metric],clock=row.at+START_SECONDS,minute=Math.floor(clock%DAY_SECONDS*1440/DAY_SECONDS);
  const carrier=row.currentKey?.startsWith('carry/')?carriers[transportKind(row.currentKey)]:null;
  const same=current&&row.endedAt===undefined&&current.cropId===row.cropId&&current.varietyId===row.varietyId;
  const occupant=row.currentKey&&row.endedAt!==undefined?'ended':!current?'empty':!same?'changed':carrier?'carried':'same';
  const currentLabel=occupant==='carried'?carrier:occupant==='same'&&row.currentKey?
    [readingPlace(current.address),current.label].filter(Boolean).join(' · '):null;
  return {ok:true,id:savedReadingId(row),address,key:row.key,label:row.label,name,cropId:row.cropId,
    varietyId:row.varietyId,regionLabel,metric:{id:row.metric,label:row.metricLabel,unit:m.unit,precision:m.precision??0,ideal:[...row.ideal]},
    layer:row.layer?structuredClone(row.layer):null,...(row.depthCm===undefined?{}:{depthCm:row.depthCm}),at:row.at,value:row.value,
    day:1+Math.floor(clock/DAY_SECONDS),hour:Math.floor(minute/60),minute:minute%60,
    ...(row.setting?{setting:{...row.setting},contextLabel:fieldReadingSettingLabel(row.setting)}:{}),
    ...(row.coreOffsetMm?{coreOffsetMm:{...row.coreOffsetMm}}:{}),
    ...(row.pointMoisture?{pointMoisture:true}:{}),...(row.currentKey?{currentKey:row.currentKey,currentLabel}:{}),occupant,
    canRevisitSoil:occupant==='changed'&&address.kind==='bed'&&isBedSoilMetric(row.metric)};
}

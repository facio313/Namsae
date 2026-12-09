import {CROPS, REGIONS, START_SECONDS, getConditions} from './farm.js';
import {FRUIT_TREES} from './orchard.js';
import {MIST_CROPS} from './mist-garden.js';
import {VOLCANIC_FRUITS} from './volcanic-garden.js';
import {PRODUCE, produceValue} from './harvest-basket.js';
import {KEEPERS} from './keepers.js';

const premium=12;
const names={...Object.fromEntries(Object.entries(REGIONS).map(([id,r])=>[id,r.name])),island:'검은모래섬',mist:'비안개숲'};
const origins=Object.keys(names);
const opaque=new WeakMap();
const count=n=>Number.isSafeInteger(n)&&n>=0;
const own=(table,key)=>typeof key==='string'&&Object.hasOwn(table,key);
const record=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const reject=message=>({ok:false,message});

function originOf(id) {
  if (own(CROPS,id)) return CROPS[id].regionId;
  if (own(FRUIT_TREES,id)) return FRUIT_TREES[id].regionId;
  if (own(VOLCANIC_FRUITS,id)) return 'island';
  if (own(MIST_CROPS,id)) return 'mist';
  if (id==='olive')return 'coast';
  if (id==='rice'||id==='potato'||id==='basil') return 'meadow';
  return null;
}

const menu=Object.fromEntries(origins.map(id=>[id,[]]));
for (const [cropId,crop] of Object.entries(PRODUCE)) {
  const origin=originOf(cropId);
  if (!origin) continue;
  for (const [varietyId,v] of Object.entries(crop.varieties)) {
    menu[origin].push({id:cropId+'/'+varietyId,cropId,varietyId,name:v.name,value:produceValue(cropId,varietyId)});
  }
}
for (const options of Object.values(menu)) options.sort((a,b)=>a.value-b.value || (a.id<b.id?-1:a.id>b.id?1:0));

function fresh() {
  return {version:1,total:0,lastYear:0,awards:Object.fromEntries(Object.keys(REGIONS).map(id=>[id,null]))};
}
function validAward(a, host, lastYear) {
  if (!record(a)||a.regionId!==host||a.personId!==host||!count(a.year)||a.year<1||a.year>lastYear||
      !count(a.coins)||!count(a.premium)||a.coins<a.premium||!Array.isArray(a.donations)||a.donations.length!==origins.length) return false;
  const seen=new Set();
  for (const d of a.donations) {
    if (!record(d)||!own(names,d.origin)||seen.has(d.origin)||originOf(d.cropId)!==d.origin||
        !own(PRODUCE[d.cropId].varieties,d.varietyId)||d.id!==d.cropId+'/'+d.varietyId) return false;
    seen.add(d.origin);
  }
  return true;
}
function validState(raw) {
  if (!record(raw)||raw.version!==1||!count(raw.total)||!count(raw.lastYear)||!record(raw.awards)) return false;
  const years=[];
  for (const host of Object.keys(REGIONS)) {
    const a=raw.awards[host];
    if (a===null) continue;
    if (!validAward(a,host,raw.lastYear)||years.includes(a.year)) return false;
    years.push(a.year);
  }
  if (!years.length) return raw.total===0&&raw.lastYear===0;
  return raw.total>=years.length && raw.total<=raw.lastYear-Math.min(...years)+1 &&
    (raw.total>years.length || Math.max(...years)===raw.lastYear);
}
export function restoreHarvestExchange(raw) {
  if (raw==null) return fresh();
  if (validState(raw)) return structuredClone(raw);
  const state=fresh();
  Object.defineProperty(state,'readOnly',{value:true});
  opaque.set(state,structuredClone(raw));
  return state;
}
export function serializeHarvestExchange(state) {
  return opaque.has(state)?structuredClone(opaque.get(state)):state;
}

export function donatedCultivars(award){
  return (award?.donations??[]).map(d=>PRODUCE[d.cropId]?.varieties?.[d.varietyId]?.name).filter(Boolean);
}

export function exchangeView(state,basket,farm,choices={}) {
  const onMainland=own(REGIONS,farm?.regionId);
  const year=onMainland&&count(farm.elapsed)&&count(farm.elapsed+START_SECONDS)?getConditions(farm).year:null;
  const locked=state?.version!==1||state.readOnly===true||!year||!validState(state);
  const claimed=year!==null&&state?.lastYear>=year;
  const rows=origins.map(origin=>{
    const options=[];
    for (const item of menu[origin]) {
      const n=basket?.stock?.[item.cropId]?.[item.varietyId];
      if (count(n)&&n>0) options.push({id:item.id,name:item.name,count:n,value:item.value});
    }
    const explicit=record(choices)&&Object.hasOwn(choices,origin);
    const selected=explicit ? options.find(o=>o.id===choices[origin]) : options[0];
    return {origin,name:names[origin],options,selected:selected?.id??null};
  });
  const complete=rows.every(row=>row.selected!==null);
  const coins=complete?rows.reduce((sum,row)=>sum+row.options.find(o=>o.id===row.selected).value,premium):0;
  const basketRevision=basket?.revision;
  const ready=!locked&&!claimed&&complete&&count(state.total+1)&&count(basketRevision)&&count(basketRevision+1)&&count(farm.coins)&&count(farm.coins+coins);
  return {year,claimed,ready,rows,premium,coins,basketRevision,locked};
}

export function deliverHarvestExchange(state,basket,farm,choices,year,basketRevision,host) {
  const region=farm?.regionId;
  if (!own(KEEPERS,region)||host?.id!=='keeper'||host.regionId!==region||host.personId!==region)
    return reject('현재 정원의 정원지기와 만나 나눔상을 전해 주세요.');
  if (!state||state.readOnly||state.version!==1||!count(year)||year===0)
    return reject('이 나눔상의 연도와 보관 기록을 확인해 주세요.');
  if (basketRevision!==basket?.revision||!count(basketRevision)||!count(basketRevision+1))
    return reject('바구니 내용이 달라졌어요. 나눌 품종을 다시 골라 주세요.');
  if (!record(choices)||!origins.every(origin=>Object.hasOwn(choices,origin)&&typeof choices[origin]==='string'))
    return reject('다섯 정원에서 나눌 수확물을 한 품종씩 골라 주세요.');
  const view=exchangeView(state,basket,farm,choices);
  if (view.year!==year || view.claimed) return reject('나눔상은 한 해에 한 번 전할 수 있어요.');
  if (!view.ready)
    return reject('선택한 다섯 품종의 보관 수량과 지갑을 확인해 주세요.');

  const donations=view.rows.map(({origin,selected:id})=>{
    const [cropId,varietyId]=id.split('/');
    return {origin,id,cropId,varietyId};
  });
  const award={year,regionId:region,personId:host.personId,donations,premium,coins:view.coins};
  for (const d of donations) basket.stock[d.cropId][d.varietyId]--;
  if(donations.some(d=>d.cropId==='potato'))basket.soldPotatoes=true;
  basket.revision++;
  farm.coins+=view.coins;
  state.total++;
  state.lastYear=year;
  if (state.awards[region]===null) state.awards[region]=structuredClone(award);
  return {ok:true,message:KEEPERS[region].name+'에게 다섯 정원의 수확물을 전했어요. 동전 +'+view.coins,coins:view.coins,premium,award};
}

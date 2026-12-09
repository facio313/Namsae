import {idealForReading} from './plant-care-catalog.js';
import {careSiteKey,riceParentKey} from './care-address.js';
import {RICE_HILLS} from './rice-paddy-layout.js';
import {validHarvestBonuses} from './harvest-bonuses.js';

const round=n=>Math.round(n*10)/10;
const add=n=>Math.min(Number.MAX_SAFE_INTEGER,n+1);
const food=['nitrogen','phosphorus','potassium'];
const percent=(n)=>Number.isFinite(n)&&n>=0&&n<=100;
const count=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const own=(v,k)=>v!==null&&typeof v==='object'&&Object.hasOwn(v,k);
const fields=(v,names)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===names.length&&names.every(k=>own(v,k));
const siteKey=k=>typeof k==='string'&&careSiteKey(k)===k;
const word=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(s);
const historyFields=['originKey','since','lastAt','actions','observations','dry','wet','balanced','rootMin','rootMax','diseaseFirst','diseaseAfterLast'];

// A measurement is the actual pre-intervention reading at a distinct game
// second. Repeated clicks at a paused time count as work, never as more time
// spent in drought. This ledger deliberately makes no unobserved-hours claim.
export function observeCareWork(previous,row,after,at){
  const r=row.readings,moisture=round(r.moisture);
  const h=previous?{...previous}:{originKey:row.key,since:at,lastAt:at,actions:0,observations:0,
    dry:0,wet:0,balanced:0,rootMin:moisture,rootMax:moisture,diseaseFirst:round(r.disease),diseaseAfterLast:round(r.disease)};
  if(!previous||at!==previous.lastAt){
    const target=id=>idealForReading(id,row),[lower,upper]=target('moisture');
    h.observations=add(h.observations);
    if(r.moisture<lower)h.dry=add(h.dry);
    if(r.moisture>upper)h.wet=add(h.wet);
    if(food.every(id=>{const [lo,hi]=target(id);return r[id]>=lo&&r[id]<=hi;}))h.balanced=add(h.balanced);
    h.rootMin=Math.min(h.rootMin,moisture);h.rootMax=Math.max(h.rootMax,moisture);
  }
  h.actions=add(h.actions);h.lastAt=at;h.diseaseAfterLast=round(after.readings.disease);
  return h;
}
export function validWorkHistory(h,elapsed){
  return fields(h,historyFields)&&siteKey(h.originKey)&&count(h.since,elapsed)&&count(h.lastAt,elapsed)&&h.lastAt>=h.since&&
    count(h.actions)&&h.actions>=1&&count(h.observations,h.actions)&&h.observations>=1&&
    count(h.dry,h.observations)&&count(h.wet,h.observations-h.dry)&&count(h.balanced,h.observations)&&
    percent(h.rootMin)&&percent(h.rootMax)&&h.rootMin<=h.rootMax&&percent(h.diseaseFirst)&&percent(h.diseaseAfterLast);
}
export function validCareHarvests(rows,elapsed){
  if(!Array.isArray(rows)||rows.length>16)return false;
  return rows.every(row=>{
    const keys=['at','key','cropId','varietyId','quantity','plants'];
    if(own(row,'bonuses'))keys.push('bonuses');
    if(!fields(row,keys)||!count(row.at,elapsed)||!siteKey(row.key)||
        !word(row.cropId)||!word(row.varietyId)||!count(row.quantity,99)||row.quantity<1||!Array.isArray(row.plants)||
        !row.plants.length||row.plants.length>RICE_HILLS+1||
        (own(row,'bonuses')&&!validHarvestBonuses(row.bonuses,row.key,row.cropId,row.quantity)))return false;
    const seen=new Set();
    return row.plants.every(p=>{
      if(!p||!siteKey(p.key)||seen.has(p.key)||(p.key!==row.key&&riceParentKey(p.key)!==row.key))return false;
      seen.add(p.key);
      const {key,final,...h}=p;
      if(!validWorkHistory(h,row.at))return false;
      return !own(p,'final')||fields(final,['moisture','disease',...food])&&Object.values(final).every(percent);
    });
  });
}
export function finishCareHistory(state,key,cropId,varietyId,quantity,at,keys,finalReading,{identity,bonuses={}}){
  if(!varietyId)return null;
  const plants=[];
  for(const k of keys){
    const leaf=state.plants[k];
    if(!leaf?.history||leaf.cropId!==cropId||leaf.varietyId!==varietyId||identity!=null&&leaf.identity!==String(identity))continue;
    const reading=finalReading(k),p={key:k,...leaf.history};
    if(reading&&['moisture','disease',...food].every(id=>percent(reading[id])))
      p.final=Object.fromEntries(['moisture','disease',...food].map(id=>[id,round(reading[id])]));
    plants.push(p);
    const next={...leaf};delete next.history;state.plants[k]=next;
  }
  if(!plants.length)return null;
  const row={at,key,cropId,varietyId,quantity,plants,bonuses};
  const harvests=state.harvests??=[];harvests.push(row);
  if(harvests.length>16)harvests.shift();
  return row;
}

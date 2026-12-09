import {CROPS, DAY_SECONDS, REGIONS, SEEDS_PER_PACKET} from './farm.js';
import {PRODUCE} from './harvest-basket.js';

// Each cottage has its own shelf. Reserved produce never enters a sale or an order
// until the player moves it back to the existing harvest basket.
export const SHELVES = [
  {capacity:4, price:0, trays:1},
  {capacity:12, price:16, trays:2},
  {capacity:30, price:32, trays:3},
];
export const DRYING_CROPS = new Set(['tomato','pumpkin']);
const regions=Object.keys(REGIONS);
const count=n=>Number.isSafeInteger(n)&&n>=0;
const own=(table,key)=>typeof key==='string'&&Object.hasOwn(table,key);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const knownLot=(id,v)=>own(PRODUCE,id)&&own(PRODUCE[id].varieties,v);
const fresh=()=>({level:0,stock:{},drying:null,revision:0});
const opaque=new WeakMap();
const fail=message=>({ok:false,message});

export function shelfCount(shelf){
  return Object.values(shelf.stock).reduce((sum,n)=>sum+n,0);
}
const validJob=job=>job===null||record(job)&&DRYING_CROPS.has(job.cropId)&&knownLot(job.cropId,job.varietyId)&&count(job.readyAt);

// The first dish keeps the original save field and its absolute completion time.
function dryingJobs(shelf){
  return Array.from({length:SHELVES[shelf.level].trays},(_,i)=>i===0?shelf.drying:shelf.extraDrying?.[i-1]??null);
}
export function dryingTrays(shelf,elapsed){
  return dryingJobs(shelf).map((job,slot)=>{
    const progress=job?Math.max(0,Math.min(1,1-(job.readyAt-elapsed)/DAY_SECONDS)):0;
    return {slot,job,progress,ready:!!job&&elapsed>=job.readyAt};
  });
}
function setJob(shelf,slot,job){
  if(slot===0){shelf.drying=job;return;}
  (shelf.extraDrying??=[])[slot-1]=job;
  if(shelf.extraDrying.every(j=>j===null))delete shelf.extraDrying;
}
function validShelf(shelf){
  if(!record(shelf)||!Number.isInteger(shelf.level)||!SHELVES[shelf.level]||
      !count(shelf.revision)||!record(shelf.stock))return false;
  for(const [key,n] of Object.entries(shelf.stock)){
    const [id,v]=key.split('/');
    if(key!==id+'/'+v||!knownLot(id,v)||!count(n)||n===0)return false;
  }
  if(shelfCount(shelf)>SHELVES[shelf.level].capacity)return false;
  if(!validJob(shelf.drying))return false;
  if(!Object.hasOwn(shelf,'extraDrying'))return true;
  return Array.isArray(shelf.extraDrying)&&shelf.extraDrying.length<=SHELVES[shelf.level].trays-1&&
    Array.from(shelf.extraDrying).every(validJob);
}

export function restoreProduceStore(raw){
  const state={version:1,gardens:Object.fromEntries(regions.map(id=>[id,fresh()]))};
  if(raw==null)return state;
  if(raw.version===1&&regions.every(id=>validShelf(raw.gardens?.[id])))return structuredClone(raw);
  state.readOnly=true;opaque.set(state,structuredClone(raw));
  return state;
}
export function serializeProduceStore(state){
  return opaque.has(state)?opaque.get(state):state;
}

function currentShelf(store,farm,region,revision){
  if(store?.readOnly||!own(REGIONS,region)||region!==farm.regionId)return null;
  const shelf=store.gardens[region];
  return shelf.revision===revision&&count(revision)&&count(revision+1)?shelf:null;
}

export function moveStoredProduce(store,basket,farm,{region,revision,basketRevision,cropId,varietyId,amount,direction}){
  const shelf=currentShelf(store,farm,region,revision);
  if(!shelf||!count(basketRevision)||!count(basketRevision+1)||basketRevision!==basket.revision)
    return fail('바구니와 선반의 수량이 바뀌었어요. 다시 골라 주세요.');
  if(!knownLot(cropId,varietyId)||!count(amount)||!amount||!['reserve','withdraw'].includes(direction))
    return fail('옮길 품종과 수량을 골라 주세요.');
  const row=basket.stock[cropId],key=cropId+'/'+varietyId,stored=shelf.stock[key]??0;
  const held=row?.[varietyId]??0;
  if(!row||!count(held))return fail('이 품종의 바구니를 확인해 주세요.');
  const reserve=direction==='reserve';
  if(reserve&&(amount>held||amount>SHELVES[shelf.level].capacity-shelfCount(shelf)))
    return fail('남은 선반 자리와 바구니의 수량을 확인해 주세요.');
  if(!reserve&&(amount>stored||!count(held+amount)))return fail('꺼낼 수량과 바구니 자리를 확인해 주세요.');
  const change=reserve?amount:-amount;
  row[varietyId]=held-change;
  if(stored+change)shelf.stock[key]=stored+change;
  else delete shelf.stock[key];
  shelf.revision++;basket.revision++;
  return {ok:true,message:PRODUCE[cropId].varieties[varietyId].name+' '+amount+'개를 '+(reserve?'선반에 남겨 뒀어요.':'바구니로 옮겼어요.')};
}

export function expandProduceStore(store,farm,region,revision){
  const shelf=currentShelf(store,farm,region,revision);
  const next=shelf&&SHELVES[shelf.level+1];
  if(!next)return fail('지금 확장할 수 있는 선반을 확인해 주세요.');
  if(!count(farm.coins)||farm.coins<next.price)return fail('선반을 늘릴 동전이 부족해요.');
  farm.coins-=next.price;shelf.level++;shelf.revision++;
  return {ok:true,message:'보관 선반을 넓혔어요. 수확물 '+next.capacity+'개를 보관하고 씨앗 채반 '+next.trays+'칸을 함께 쓸 수 있어요.'};
}

export function startDryingSeeds(store,farm,region,revision,cropId,varietyId){
  const shelf=currentShelf(store,farm,region,revision);
  const slot=shelf?dryingJobs(shelf).indexOf(null):-1;
  if(slot<0||!DRYING_CROPS.has(cropId)||!knownLot(cropId,varietyId))
    return fail('빈 채반 자리와 씨를 받을 열매를 확인해 주세요.');
  const key=cropId+'/'+varietyId;
  if(!shelf.stock[key]||!count(farm.elapsed)||!count(farm.elapsed+DAY_SECONDS))return fail('선반에 남겨 둔 익은 열매 한 개가 필요해요.');
  shelf.stock[key]--;
  if(shelf.stock[key]===0)delete shelf.stock[key];
  setJob(shelf,slot,{cropId,varietyId,readyAt:farm.elapsed+DAY_SECONDS});shelf.revision++;
  return {ok:true,message:PRODUCE[cropId].varieties[varietyId].name+' 한 개에서 씨를 받아 '+(slot+1)+'번 채반에 펼쳤어요.'};
}

export function collectDriedSeeds(store,farm,region,revision,slot=0){
  const shelf=currentShelf(store,farm,region,revision);
  const job=shelf&&count(slot)?dryingJobs(shelf)[slot]:null;
  if(!job||!count(farm.elapsed)||farm.elapsed<job.readyAt)return fail('게임에서 하루가 지나 씨가 마르면 담을 수 있어요.');
  const held=farm.seeds[job.cropId];
  if(!count(held)||!count(held+SEEDS_PER_PACKET))return fail('씨앗 봉투의 수량을 확인해 주세요.');
  farm.seeds[job.cropId]+=SEEDS_PER_PACKET;setJob(shelf,slot,null);shelf.revision++;
  return {ok:true,message:CROPS[job.cropId].name+' 씨앗 '+SEEDS_PER_PACKET+'알을 심기 봉투에 담았어요.'};
}

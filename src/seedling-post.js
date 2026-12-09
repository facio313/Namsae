import {REGIONS,getConditions} from './farm.js';
import {takeRootedBasil,plantGiftBasil,liftBasilForGift} from './window-basil.js';

const format='namsae.seedling';
export const MAX_PARCEL_BYTES=2048;
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s);
const record=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const fields=(o,keys)=>record(o)&&Object.keys(o).length===keys.length&&keys.every(key=>Object.hasOwn(o,key));
const positive=n=>Number.isSafeInteger(n)&&n>0;
const region=id=>typeof id==='string'&&Object.hasOwn(REGIONS,id);
const validLabel=p=>fields(p,['originRegion','day'])&&region(p.originRegion)&&positive(p.day);
const preserved=new WeakMap();
const fail=message=>({ok:false,message});
function validPost(s){
  return fields(s,['version','issuer','outgoing','received'])&&s.version===1&&
    Array.isArray(s.outgoing)&&s.outgoing.every(validLabel)&&
    (s.outgoing.length?uuid(s.issuer):s.issuer===null)&&record(s.received)&&
    Object.entries(s.received).every(([from,ids])=>uuid(from)&&from!==s.issuer&&Array.isArray(ids)&&
      ids.every(positive)&&new Set(ids).size===ids.length);
}
export function restoreSeedlingPost(raw){
  if(validPost(raw))return structuredClone(raw);
  const post={version:1,issuer:null,outgoing:[],received:{}};
  if(raw!=null)preserved.set(post,structuredClone(raw));
  return post;
}
export function serializeSeedlingPost(post){return preserved.has(post)?preserved.get(post):post;}
export function postLocked(post){return preserved.has(post);}

function newGardenId(){
  const source=globalThis.crypto;
  if(!source?.getRandomValues)return null;
  if(source.randomUUID)return source.randomUUID();
  // Local Wi-Fi HTTP gardens can use random bytes even when randomUUID is unavailable.
  const bytes=source.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

function pack(post,basil,farm,regionId,revision,makeId,pot){
  if(postLocked(post)||regionId!==farm.regionId)return fail('나눔 봉투와 현재 창가를 다시 확인해 주세요.');
  const issuer=post.issuer??makeId(),day=getConditions(farm).day;
  if(!uuid(issuer)||Object.hasOwn(post.received,issuer)||!positive(day))return fail('봉투에 붙일 정원 표찰을 만들 수 없어요.');
  if(post.outgoing.length>=0xffffffff)return fail('봉투에 새 번호를 붙일 자리가 없어요.');
  const seedling=pot===null?takeRootedBasil(basil,farm,revision):liftBasilForGift(basil,farm,pot,revision);
  if(!seedling.ok)return seedling;
  post.issuer=issuer;
  post.outgoing.push({originRegion:seedling.originRegion,day});
  const message=pot===null?'뿌리내린 바질 한 포기를 나눔 봉투에 담았어요.':
    (pot+1)+'번 토분의 모주를 나눔 모종으로 포장했어요. 이 자리에 다른 모종을 심을 수 있어요.';
  return {ok:true,number:post.outgoing.length,message};
}
export function packBasil(post,basil,farm,regionId,revision,makeId=newGardenId){
  return pack(post,basil,farm,regionId,revision,makeId,null);
}
export function packPottedBasil(post,basil,farm,regionId,slot,revision,makeId=newGardenId){
  if(!Number.isInteger(slot)||slot<0)return fail('나눌 포기가 자라는 토분을 골라 주세요.');
  return pack(post,basil,farm,regionId,revision,makeId,slot);
}

export function parcelFor(post,number){
  if(postLocked(post)||!positive(number)||number>post.outgoing.length)return null;
  return {format,version:1,species:'basil',issuer:post.issuer,number,...post.outgoing[number-1]};
}
function validParcel(p){
  return fields(p,['format','version','species','issuer','number','originRegion','day'])&&
    p.format===format&&p.version===1&&p.species==='basil'&&uuid(p.issuer)&&positive(p.number)&&region(p.originRegion)&&positive(p.day);
}
export function readSeedlingParcel(text){
  if(typeof text!=='string'||text.length>MAX_PARCEL_BYTES||new TextEncoder().encode(text).length>MAX_PARCEL_BYTES)
    return fail('모종 봉투 파일은 2 KiB까지 열 수 있어요.');
  let parcel;
  try{parcel=JSON.parse(text);}catch{return fail('모종 봉투의 글을 읽을 수 없어요. 받은 파일을 다시 확인해 주세요.');}
  if(!validParcel(parcel))return fail('남새에서 만든 바질 나눔 봉투 파일을 골라 주세요.');
  return {ok:true,parcel};
}
export function parcelIssue(post,p){
  if(postLocked(post)||!validParcel(p))return '이 봉투 또는 나눔 기록을 읽을 수 없어요.';
  if(p.issuer===post.issuer)return '이 정원에서 포장한 봉투예요. 다른 정원의 친구에게 건네세요.';
  if(post.received[p.issuer]?.includes(p.number))return '이 정원에서 이미 심은 나눔 봉투예요.';
  return '';
}

export function receiveBasil(post,basil,farm,parcel,regionId,slot,revision){
  const issue=parcelIssue(post,parcel);
  if(issue)return fail(issue);
  if(farm.regionId!==regionId)return fail('심을 정원의 창가를 다시 확인해 주세요.');
  const planted=plantGiftBasil(basil,farm,slot,parcel.originRegion,revision);
  if(!planted.ok)return planted;
  (post.received[parcel.issuer]??=[]).push(parcel.number);
  return {ok:true,message:REGIONS[parcel.originRegion].name+'에서 온 바질을 '+(slot+1)+'번 화분에 심었어요.'};
}

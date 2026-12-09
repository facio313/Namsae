import {REGIONS} from './farm.js';
import {TRAIL_SPECS} from './trail-world-paths.js';

export const PIGMENTS = {
  original:{name:'숲이끼빛',color:'#4f6548'},
  estuary:{name:'갈대 황토빛',color:'#926625',sample:'#cfa251',material:'황토와 갈대 이삭',
    note:'갈대나루 다리의 표본함에 마른 황토 조각과 갈대 이삭이 놓여 있습니다.'},
  pass:{name:'샘돌 청록빛',color:'#386b68',sample:'#78aaa0',material:'샘돌빛 유약',
    note:'샘돌다리 난간에는 돌 사이로 흐르는 물빛을 본뜬 청록 안료가 있습니다.'},
  headland:{name:'벼룻길 자줏빛',color:'#765067',sample:'#aa8198',material:'들열매빛 안료',
    note:'바닷바람을 맞는 다리에 마른 들열매와 자주색 안료 조각이 놓여 있습니다.'},
};

const known=(o,id)=>typeof id==='string' && Object.hasOwn(o,id);
export function signName(input) {
  return Array.from(String(input??'').normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,' ').trim().replace(/\s+/gu,' ')).slice(0,10).join('');
}

export function restoreFieldSigns(raw) {
  const pigments={},gardens={};
  for(const id of Object.keys(TRAIL_SPECS)){
    const found=raw?.pigments?.[id];
    if(Number.isSafeInteger(found)&&found>0)pigments[id]=found;
  }
  for(const id of Object.keys(REGIONS)){
    gardens[id]=Array.from({length:4},(_,i)=>{
      const sign=raw?.gardens?.[id]?.[i];
      return {name:typeof sign?.name==='string'?signName(sign.name):'',pigment:known(pigments,sign?.pigment)?sign.pigment:'original'};
    });
  }
  return {pigments,gardens};
}

export function collectPigment(signs,routeId,day) {
  if(!known(TRAIL_SPECS,routeId) || !Number.isSafeInteger(day) || day<1)
    return {ok:false,message:'산책길의 표본함을 찾아가 주세요.'};
  if(signs.pigments[routeId])return {ok:false,message:'이 산책길의 안료를 이미 챙겼어요.'};
  signs.pigments[routeId]=day;
  return {ok:true,message:PIGMENTS[routeId].name+' 안료를 챙겼어요. 내 텃밭의 팻말에 칠할 수 있어요.'};
}

export function paintSign(signs,regionId,bed,name,pigment) {
  const sign=signs.gardens[regionId]?.[bed];
  if(!sign || !known(PIGMENTS,pigment) || (pigment!=='original' && !signs.pigments[pigment]))
    return {ok:false,message:'찾아 둔 안료와 재배상자를 골라 주세요.'};
  sign.name=signName(name);sign.pigment=pigment;
  return {ok:true,message:(bed+1)+'번 텃밭 팻말을 바꿨어요.'};
}

export function bedTitle(signs,r,b) {
  const name=signs?.gardens?.[r]?.[b]?.name;
  return name?(b+1)+'번 · '+name:(b+1)+'번 재배상자';
}

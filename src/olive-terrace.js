import {DAY_SECONDS,START_SECONDS,getConditions} from './garden-weather.js';
import {receiveProduce} from './produce-payout.js';
import {oliveProfile} from './botanical/olive-profile.js';

export const OLIVE_CULTIVAR={id:'standard',name:'미션올리브',english:'Mission'};
export const OLIVE_LAND_PRICE=30;
export const OLIVE_YIELD=3;
// The basket's two lots are stages of this single Mission tree.
export const OLIVE={id:'olive',name:oliveProfile.name,english:'Olive',botanical:oliveProfile.latin,varieties:{
  green:{id:'green',name:'미션올리브 청과',unitValue:4},
  ripe:{id:'ripe',name:'미션올리브 완숙과',unitValue:8},
}};
const flowerAge=100,greenAge=DAY_SECONDS,ripeAge=greenAge+210;
const count=n=>Number.isSafeInteger(n)&&n>=0;
const clock=n=>count(n)&&Number.isSafeInteger(n+START_SECONDS);
const unreadable=new WeakMap();
const fail=message=>({ok:false,message});

function valid(raw,farm){
  if(raw?.version!==1||!clock(raw.elapsed)||raw.elapsed>farm.elapsed||typeof raw.owned!=='boolean'||
    typeof raw.watered!=='boolean'||!count(raw.age)||raw.age>ripeAge||!count(raw.revision)||
    !count(raw.harvests?.green)||!count(raw.harvests?.ripe)||
    !count(raw.harvests.green+raw.harvests.ripe)||raw.harvests.green%OLIVE_YIELD||raw.harvests.ripe%OLIVE_YIELD)return false;
  if(raw.watered&&raw.age<120)return false;
  return raw.owned||(!raw.watered&&!raw.age&&!raw.harvests.green&&!raw.harvests.ripe);
}
export function restoreOliveTerrace(raw,farm){
  const state={version:1,elapsed:farm.elapsed,owned:false,age:0,watered:false,harvests:{green:0,ripe:0},revision:0};
  if(raw==null)return state;
  if(!valid(raw,farm)){
    Object.defineProperty(state,'readOnly',{value:true});
    unreadable.set(state,structuredClone(raw));return state;
  }
  Object.assign(state,structuredClone(raw));advanceOliveTerrace(state,farm);return state;
}
export function serializeOliveTerrace(state){
  return unreadable.has(state)?structuredClone(unreadable.get(state)):state;
}
export function advanceOliveTerrace(state,farm){
  if(state.readOnly||!clock(farm.elapsed)||farm.elapsed<=state.elapsed)return;
  while(state.elapsed<farm.elapsed&&state.owned&&state.age<ripeAge){
    const span=Math.min(farm.elapsed-state.elapsed,DAY_SECONDS-(state.elapsed+START_SECONDS)%DAY_SECONDS);
    // Winter pauses new growth. Fruit already green keeps ripening on its branch.
    if(state.age>=greenAge||getConditions(state,'coast').seasonId!=='winter')state.age=Math.min(ripeAge,state.age+span);
    state.elapsed+=span;
  }
  state.elapsed=farm.elapsed;
}
export function oliveView(state,farm){
  const {age,owned}=state;
  const {seasonId,weatherId}=getConditions(farm,'coast');
  const dormant=owned&&age<greenAge&&seasonId==='winter';
  const stage=!owned?'land':dormant||age<flowerAge?'rest':age<greenAge?'flowers':age<ripeAge?'green':'ripe';
  const canWater=owned&&!dormant&&!state.watered&&age>=60&&age<greenAge&&weatherId!=='rain';
  return {stage,dormant,canWater,remaining:owned?Math.max(0,(age<greenAge?greenAge:ripeAge)-age):0,locked:state.readOnly===true};
}
export function workOliveTerrace(state,farm,basket,action,revision){
  if(farm.regionId!=='coast')return fail('파도곶 과수원 옆 올리브밭으로 걸어가세요.');
  if(state.readOnly)return fail('이 판에서 올리브밭 저장 기록을 읽을 수 없어요.');
  if(!clock(farm.elapsed)||revision!==state.revision||!count(revision)||!count(revision+1))return fail('올리브밭의 상태를 다시 확인해 주세요.');
  advanceOliveTerrace(state,farm);
  const view=oliveView(state,farm);
  let message,payout={};
  if(action==='buy'){
    if(state.owned||!count(farm.coins)||farm.coins<OLIVE_LAND_PRICE)return fail('비어 있는 부지와 매입 대금을 확인해 주세요.');
    farm.coins-=OLIVE_LAND_PRICE;state.owned=true;
    message='해풍 올리브밭을 사고 결실할 나이가 된 미션올리브 한 그루를 옮겨 심었어요.';
  }else if(action==='water'){
    if(!view.canWater)return fail('새순과 꽃이 자라는 동안 겉흙이 마르면 한 번 물을 줄 수 있어요.');
    state.watered=true;state.age=Math.min(greenAge,state.age+60);
    message='마른 흙에 물을 주었어요. 다음 청과 수확이 가까워졌어요.';
  }else if(action==='pick-green'||action==='pick-ripe'){
    const grade=action.slice(5);
    if(grade!==view.stage)return fail('가지에 달린 열매의 현재 성숙도를 다시 확인해 주세요.');
    if(!count(state.harvests.green+state.harvests.ripe+OLIVE_YIELD))return fail('올리브 수확 기록에 자리가 부족해요.');
    const price=OLIVE.varieties[grade].unitValue;
    payout=receiveProduce(basket,farm,'olive',grade,OLIVE_YIELD,price);
    if(!payout)return fail('수확물을 받을 바구니와 지갑을 확인해 주세요.');
    state.harvests[grade]+=OLIVE_YIELD;state.age=0;state.watered=false;
    const where=payout.stored?'바구니에 담았어요.':'가공장에 납품하고 '+payout.coins+'동전을 받았어요.';
    message=OLIVE.varieties[grade].name+' '+OLIVE_YIELD+'개를 '+where+' 가지에서 다음 꽃눈이 자라기 시작해요.';
  }else return fail('올리브밭에서 할 일을 골라 주세요.');
  state.revision++;return {ok:true,...payout,message};
}

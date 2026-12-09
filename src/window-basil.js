import {REGIONS,getConditions} from './garden-weather.js';
import {receiveProduce,payoutNote} from './produce-payout.js';

export const BASIL={
  id:'basil',name:'바질',varieties:{standard:{id:'standard',name:'스위트바질 잎',unitValue:4}},
  seedlingPrice:6,extensionPrice:[12,18],potMl:160,dryMl:18,cutAt:75,rootSeconds:90,
  hydro:{lidPrice:8,feedPrice:1,maxWaterMl:240,minWaterMl:24,maxFeed:165}
};

const count=Number.isSafeInteger;
const between=(n,min,max)=>count(n)&&n>=min&&n<=max;
const regionId=id=>typeof id==='string'&&Object.hasOwn(REGIONS,id);
const result=(ok,message,extra={})=>({ok,message,...extra});
const preserved=new WeakMap();
const newWindow=()=>({revision:0,harvests:0,slots:[null],cutting:null});
const grower=(source,originRegion)=>({shoot:24,waterMl:80,source,originRegion,
  ...(source==='gift'?{firstGiftHarvestDay:0}:{})});
const ready=status=>status?.rooted===BASIL.rootSeconds;

function validGiftRecord(plant,today){
  if(!Object.hasOwn(plant,'firstGiftHarvestDay'))return true;
  return plant.source==='gift'&&(plant.firstGiftHarvestDay===null||between(plant.firstGiftHarvestDay,0,today));
}
function validPastHarvests(win,today){
  if(!Object.hasOwn(win,'pastGiftHarvests'))return true;
  return Array.isArray(win.pastGiftHarvests)&&win.pastGiftHarvests.every(r=>
    r&&between(r.slot,0,win.slots.length-1)&&regionId(r.originRegion)&&between(r.day,1,today));
}
function validReservoir(win,version){
  const tank=win.reservoir,cutting=win.cutting;
  if(cutting?.shoot!==undefined&&(version!==2||!tank||!ready(cutting)||!between(cutting.shoot,0,100)))return false;
  if(tank===undefined)return true;
  return version===2&&tank&&between(tank.waterMl,0,BASIL.hydro.maxWaterMl)&&between(tank.feed,0,BASIL.hydro.maxFeed)&&
    (tank.plant===null||cutting===null&&tank.plant&&between(tank.plant.shoot,0,100));
}
function validWindow(win,today,version){
  return win&&between(win.revision,0,Number.MAX_SAFE_INTEGER)&&between(win.harvests??0,0,Number.MAX_SAFE_INTEGER)&&
    Array.isArray(win.slots)&&between(win.slots.length,1,BASIL.extensionPrice.length+1)&&
    win.slots.every(p=>p===null||p&&between(p.shoot,0,100)&&between(p.waterMl,0,BASIL.potMl)&&
      ['nursery','cutting','gift'].includes(p.source)&&regionId(p.originRegion)&&validGiftRecord(p,today))&&
    validReservoir(win,version)&&validPastHarvests(win,today)&&(win.pastGiftHarvests?.length??0)+win.slots.filter(p=>p?.firstGiftHarvestDay>0).length<=(win.harvests??0)&&
    (win.cutting===null||win.cutting&&between(win.cutting.rooted,0,BASIL.rootSeconds));
}
export function readableWindowBasil(raw,farm){
  if(!raw||preserved.has(raw)||(raw.version!==1&&raw.version!==2))return false;
  farm??={elapsed:raw.last};
  if(!between(raw.last,0,farm.elapsed))return false;
  const regions=Object.keys(REGIONS);
  return regions.every(r=>validWindow(raw.gardens?.[r],getConditions(farm,r).day,raw.version))&&
    (raw.version===1||regions.some(r=>raw.gardens[r].reservoir));
}
export function restoreWindowBasil(raw,farm){
  const state={version:1,last:farm.elapsed,gardens:Object.fromEntries(Object.keys(REGIONS).map(r=>[r,newWindow()]))};
  if(raw==null)return state;
  if(readableWindowBasil(raw,farm)){
    const restored=structuredClone(raw);
    for(const id of Object.keys(REGIONS)){
      const win=restored.gardens[id];
      for(const plant of win.slots){
        if(plant?.source==='gift'&&!Object.hasOwn(plant,'firstGiftHarvestDay')){
          // An older window with any harvest cannot tell which pot it came from.
          plant.firstGiftHarvestDay=win.harvests===0?0:null;
        }
      }
      win.harvests??=0;
    }
    advanceWindowBasil(restored,farm);
    return restored;
  }
  // Keep an unfamiliar or damaged extension intact when the rest of the garden is saved.
  preserved.set(state,structuredClone(raw));
  return state;
}
export function serializeWindowBasil(state){
  return preserved.has(state)?structuredClone(preserved.get(state)):state;
}
export function advanceWindowBasil(state,farm){
  if(preserved.has(state)||!between(farm.elapsed,state.last+1,Number.MAX_SAFE_INTEGER))return;
  const seconds=farm.elapsed-state.last;
  for(const id of Object.keys(REGIONS)){
    const win=state.gardens[id];
    for(const p of win.slots){
      if(!p)continue;
      const growing=Math.min(seconds,Math.max(0,p.waterMl-BASIL.dryMl));
      p.shoot=Math.min(100,p.shoot+growing);
      p.waterMl=Math.max(0,p.waterMl-seconds);
    }
    const tank=win.reservoir;
    if(tank?.plant){
      const growing=Math.min(seconds,100-tank.plant.shoot,Math.max(0,tank.waterMl-BASIL.hydro.minWaterMl),tank.feed);
      tank.plant.shoot+=growing;tank.feed-=growing;tank.waterMl=Math.max(0,tank.waterMl-seconds);
    }
    if(win.cutting)win.cutting.rooted+=Math.min(seconds,BASIL.rootSeconds-win.cutting.rooted);
  }
  state.last=farm.elapsed;
}
export function basilWindowView(state,farm){
  const win=state.gardens[farm.regionId];
  return {regionId:farm.regionId,revision:win.revision,harvests:win.harvests,locked:preserved.has(state),
    slots:win.slots.map(p=>p&&({growth:p.shoot/100,waterMl:p.waterMl,source:p.source,originRegion:p.originRegion})),
    hydro:win.reservoir?{waterMl:win.reservoir.waterMl,feed:win.reservoir.feed,plant:win.reservoir.plant&&{growth:win.reservoir.plant.shoot/100}}:null,
    cutting:win.cutting&&{rooted:ready(win.cutting),progress:win.cutting.rooted/BASIL.rootSeconds},
    extensionPrice:BASIL.extensionPrice[win.slots.length-1]??null};
}

export function firstBasilHarvests(state){
  if(preserved.has(state))return [];
  const harvests=[];
  for(const regionId of Object.keys(REGIONS)){
    const win=state.gardens[regionId],perPot=win.slots.map(()=>0);
    function add(slot,originRegion,day){
      const edition=++perPot[slot];
      harvests.push({regionId,slot,originRegion,day,...(edition>1?{edition}:{})});
    }
    for(const r of win.pastGiftHarvests??[])add(r.slot,r.originRegion,r.day);
    win.slots.forEach((p,slot)=>{
      if(p?.source==='gift'&&p.firstGiftHarvestDay>0)add(slot,p.originRegion,p.firstGiftHarvestDay);
    });
  }
  return harvests.sort((a,b)=>b.day-a.day||(b.edition??1)-(a.edition??1));
}

function writable(state,farm,revision){
  const win=state?.gardens?.[farm.regionId];
  return !preserved.has(state)&&win&&win.revision===revision&&count(revision+1)?win:null;
}
const stale=()=>result(false,'창가의 상태가 바뀌었어요. 다시 살펴봐 주세요.');
const isSlot=(win,slot)=>between(slot,0,win.slots.length-1);
const canPay=(farm,amount)=>between(farm.coins,amount,Number.MAX_SAFE_INTEGER);

function plantInPot(win,slot,source,originRegion){
  if(!isSlot(win,slot)||win.slots[slot]!==null)return result(false,'흙이 담긴 빈 자리를 골라 주세요.');
  win.slots[slot]=grower(source,originRegion);
  win.revision++;
  return result(true,(slot+1)+'번 자리에 바질 모종을 심었어요.');
}
// All three destinations take the same occupant from the same bottle.
function detachCutting(win){
  const shoot=win.cutting.shoot??24;
  win.cutting=null;return {shoot};
}
export function takeRootedBasil(state,farm,expectedRevision){
  const win=writable(state,farm,expectedRevision);
  if(!win)return stale();
  if(!ready(win.cutting))return result(false,'병에서 뿌리가 충분히 자란 뒤 꺼내세요.');
  detachCutting(win);win.revision++;
  return result(true,'물꽂이 병에서 뿌리내린 모종 한 포기를 꺼냈어요.',{originRegion:farm.regionId});
}
export function liftBasilForGift(state,farm,slot,expectedRevision){
  const win=writable(state,farm,expectedRevision);
  if(!win)return stale();
  const plant=isSlot(win,slot)&&win.slots[slot];
  if(!plant||plant.shoot!==100)return result(false,'새잎이 100% 자란 토분을 골라 주세요.');
  if(plant.source==='gift'&&plant.firstGiftHarvestDay>0){
    (win.pastGiftHarvests??=[]).push({slot,originRegion:plant.originRegion,day:plant.firstGiftHarvestDay});
  }
  win.slots[slot]=null;win.revision++;
  return result(true,'바질의 아랫잎과 뿌리를 남겨 이식용 모종으로 다듬었어요.',{originRegion:farm.regionId});
}
export function plantGiftBasil(state,farm,slot,originRegion,expectedRevision){
  const win=writable(state,farm,expectedRevision);
  if(!win)return stale();
  if(!regionId(originRegion))return result(false,'나눔 모종이 자란 정원을 확인해 주세요.');
  return plantInPot(win,slot,'gift',originRegion);
}
export function tendWindowBasil(state,farm,basket,action,slot,expectedRevision){
  const win=writable(state,farm,expectedRevision);
  if(!win)return stale();
  if(slot==='jar'){
    const tank=win.reservoir,options=BASIL.hydro;
    if(action==='hydro-grow'){
      if(!ready(win.cutting)||tank?.plant)return result(false,'먼저 병 속의 곁순에 뿌리가 충분히 자라야 해요.');
      if(!tank&&!canPay(farm,options.lidPrice))return result(false,'물재배 뚜껑과 첫 양액을 마련할 동전이 부족해요.');
      if(!tank){
        farm.coins-=options.lidPrice;state.version=2;
        win.reservoir={waterMl:options.maxWaterMl,feed:options.maxFeed,plant:null};
      }
      win.reservoir.plant=detachCutting(win);win.revision++;
      return result(true,'뿌리를 병 안에 두고 뚜껑에 바질을 고정했어요.');
    }
    if(!tank?.plant)return result(false,'병에서 물재배를 시작한 뒤 돌볼 수 있어요.');
    if(action==='hydro-water'){
      if(tank.waterMl===options.maxWaterMl)return result(false,'병에 물이 충분해요.');
      const ml=options.maxWaterMl-tank.waterMl;tank.waterMl=options.maxWaterMl;win.revision++;
      return result(true,'물재배 병에 물 '+ml+' mL를 보충했어요.');
    }
    if(action==='hydro-feed'){
      if(tank.feed===options.maxFeed||!canPay(farm,options.feedPrice))return result(false,'남은 양분과 보충 대금을 확인해 주세요.');
      farm.coins-=options.feedPrice;tank.feed=options.maxFeed;win.revision++;
      return result(true,'양분을 보충했어요. 병의 수위는 그대로예요.');
    }
    if(action==='hydro-release'){
      win.cutting={rooted:BASIL.rootSeconds,shoot:tank.plant.shoot};tank.plant=null;win.revision++;
      return result(true,'뚜껑을 풀었어요. 뿌리 난 이 포기를 토분으로 옮기거나 친구에게 나눌 수 있어요.');
    }
    if(action==='hydro-harvest')return pickLeaves(win,tank.plant,farm,basket);
    return result(false,'물재배 병에서 할 일을 다시 골라 주세요.');
  }
  if(action==='extend'){
    const price=BASIL.extensionPrice[win.slots.length-1];
    if(price===undefined)return result(false,'이 창가에는 화분 세 개가 들어가요.');
    if(!canPay(farm,price))return result(false,'화분 자리를 늘릴 동전이 부족해요.');
    farm.coins-=price;win.slots.push(null);win.revision++;
    return result(true,'창가를 넓혀 흙이 든 화분을 하나 더 놓았어요.');
  }
  if(!isSlot(win,slot))return result(false,'창가의 화분 자리를 골라 주세요.');
  if(action==='buy'){
    if(!canPay(farm,BASIL.seedlingPrice))return result(false,'바질 모종을 살 동전이 부족해요.');
    const planted=plantInPot(win,slot,'nursery',farm.regionId);
    if(planted.ok)farm.coins-=BASIL.seedlingPrice;
    return planted;
  }
  if(action==='transplant'){
    if(!ready(win.cutting))return result(false,'물꽂이한 곁순에 뿌리가 더 자라야 해요.');
    const planted=plantInPot(win,slot,'cutting',farm.regionId);
    if(planted.ok)win.slots[slot].shoot=detachCutting(win).shoot;
    return planted;
  }
  const p=win.slots[slot];
  if(!p)return result(false,'먼저 흙에 모종을 심어 주세요.');
  if(action==='water'){
    const ml=BASIL.potMl-p.waterMl;
    if(!ml)return result(false,'화분에 물이 충분해요.');
    p.waterMl=BASIL.potMl;win.revision++;
    return result(true,'뿌리 주변 흙에 물 '+ml+' mL를 주었어요.');
  }
  if(action==='cut'){
    if(win.reservoir?.plant)return result(false,'물재배 중인 포기를 토분으로 옮기거나 나눈 뒤에 새 곁순을 꽂을 수 있어요.');
    if(win.cutting)return result(false,'병에 있는 곁순을 먼저 옮겨 주세요.');
    if(p.shoot<BASIL.cutAt)return result(false,'곁순이 자랄 때까지 어미포기를 더 길러 주세요.');
    win.cutting={rooted:0};p.shoot-=50;win.revision++;
    return result(true,'아랫잎을 남기고 곁순 하나를 잘라 물에 꽂았어요.');
  }
  if(action==='harvest')return pickLeaves(win,p,farm,basket);
  return result(false,'창가에서 할 일을 다시 골라 주세요.');
}

function pickLeaves(win,p,farm,basket){
  if(p.shoot<100)return result(false,'잎이 충분히 자라면 다시 딸 수 있어요.');
  if(!count(win.harvests+1))return result(false,'바질의 수확 기록을 확인해 주세요.');
  const firstGift=p.source==='gift'&&p.firstGiftHarvestDay===0;
  const day=firstGift?getConditions(farm).day:null;
  const payout=receiveProduce(basket,farm,'basil','standard',1,BASIL.varieties.standard.unitValue);
  if(!payout)return result(false,'잎을 받을 바구니와 지갑을 확인해 주세요.');
  p.shoot=45;win.harvests++;win.revision++;
  if(firstGift)p.firstGiftHarvestDay=day;
  return result(true,'스위트바질 잎 한 묶음 수확'+payoutNote(payout)+(firstGift?' · 나눔창에서 첫 수확 소식을 전할 수 있어요.':''),payout);
}

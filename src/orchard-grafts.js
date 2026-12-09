import {pruneVisibleOrgan} from './plant-organ-growth.js';
import {forCareInterval,forgetCareOccupant,moveCareLeaf,noteCareHarvest} from './plant-care-state.js';
import {DAY_SECONDS,REGIONS,START_SECONDS,getConditions} from './farm.js';
import {YEAR_DAYS} from './seasons.js';
import {FRUIT_TREES,advanceOrchard,dormantCanopy,graftStage,orchardRootWater,waterTree} from './orchard.js';
import {finishHarvest} from './harvest-basket.js';

export const GRAFT_RECOVERY_SECONDS=DAY_SECONDS;
export const GRAFT_UNDO_SECONDS=30;
const year=YEAR_DAYS*DAY_SECONDS;
const stageNames={union:'접붙인 자리가 아물고 있어요',leaf:'새 잎이 돋고 있어요',bloom:'접가지에 꽃이 피었어요',fruit:'접가지 열매가 커지고 있어요',ripe:'접가지 열매를 딸 수 있어요',dormant:'접가지가 겨울잠을 자요'};
const known=(table,id)=>typeof id==='string'&&Object.hasOwn(table,id);
const count=n=>Number.isSafeInteger(n)&&n>=0;
const clock=n=>count(n)&&Number.isSafeInteger(n+START_SECONDS);
const unit=n=>Number.isFinite(n)&&n>=0&&n<=1;
const slotOk=i=>i===0||i===1;
const byRegion=fn=>Object.fromEntries(Object.keys(REGIONS).map(id=>[id,[fn(),fn()]]));
const result=(ok,message,extra={})=>({ok,message,...extra});
const variety=s=>FRUIT_TREES[s.fruitId].varieties[s.varietyId];
export const graftFruitCount=scion=>scion.varietyId==='standard'?2:1;
const sourceOf=s=>({fruitId:s.fruitId,varietyId:s.varietyId,fromRegion:s.fromRegion,fromSlot:s.fromSlot,cutAt:s.cutAt});
const sourceKey=s=>[s.fromRegion,s.fromSlot,s.cutAt].join('/');
const careHand='carry/scion';

function validScion(s,orchard,elapsed){
  if(!s||!known(REGIONS,s.fromRegion)||!slotOk(s.fromSlot)||!clock(s.cutAt)||s.cutAt>elapsed||!known(FRUIT_TREES,s.fruitId)||
    !known(FRUIT_TREES[s.fruitId].varieties,s.varietyId))return false;
  const donor=orchard.gardens[s.fromRegion][s.fromSlot];
  return donor?.maturity===1&&donor.fruitId===s.fruitId&&donor.varietyId===s.varietyId;
}
function accepts(plant,scion){
  return plant?.maturity===1&&plant.fruitId===scion.fruitId&&plant.varietyId!==scion.varietyId;
}

export function restoreGrafts(raw,orchard,farm){
  const now=clock(farm.elapsed)?farm.elapsed:0,valid=raw?.version===1;
  const elapsed=valid&&clock(raw.elapsed)?Math.min(raw.elapsed,now):now;
  const state={version:1,elapsed,revision:valid&&count(raw.revision)?raw.revision:0,held:null,gardens:byRegion(()=>null),lastCuts:byRegion(()=>null)};
  if(valid){
    const used=new Set();
    function takeSource(s){
      if(!validScion(s,orchard,elapsed))return false;
      const id=sourceKey(s);
      if(used.has(id))return false;
      used.add(id);const cuts=state.lastCuts[s.fromRegion];cuts[s.fromSlot]=Math.max(cuts[s.fromSlot]??0,s.cutAt);
      return true;
    }
    for(const id of Object.keys(REGIONS))for(const slot of [0,1]){
      const cut=raw.lastCuts?.[id]?.[slot];if(clock(cut)&&cut<=elapsed)state.lastCuts[id][slot]=Math.max(state.lastCuts[id][slot]??0,cut);
      const b=raw.gardens?.[id]?.[slot],tree=orchard.gardens[id][slot];
      if(!b||!accepts(tree,b)||!clock(b.attachedAt)||b.attachedAt<b.cutAt||b.attachedAt>elapsed||!unit(b.union)||
        !unit(b.ripeness)||!unit(b.moisture)||!count(b.batches)||!takeSource(b))continue;
      state.gardens[id][slot]={...sourceOf(b),attachedAt:b.attachedAt,union:b.union,ripeness:b.union===1?b.ripeness:0,moisture:b.moisture,batches:b.batches};
    }
    if(raw.held&&takeSource(raw.held))state.held=sourceOf(raw.held);
  }
  advanceGrafts(state,orchard,farm);return state;
}

function develop(b,id,weather,seconds,rootCare,branchCare){
  const root=orchardRootWater(b.moisture,weather,seconds,rootCare,b.fruitId);b.moisture=root.moisture;
  if(b.ripeness===1||dormantCanopy(b,id,weather.seasonId))return;
  const tree=FRUIT_TREES[b.fruitId],peak=tree.peakSeason===weather.seasonId?1.28:weather.seasonId==='winter'?.56:1;
  let time=(seconds*.32+root.moistureTime*.68)*(tree.regionId===id?1.18:.82)*peak*branchCare.growth;
  if(b.union<1){
    const duration=.88*DAY_SECONDS,remaining=(1-b.union)*duration;
    if(time<remaining){b.union+=time/duration;return;}
    b.union=1;time-=remaining;
  }
  b.ripeness=Math.min(1,b.ripeness+time/(variety(b).fruitDays*DAY_SECONDS));
}

/** Sync before other timed orchard work. A saved root snapshot also permits a trunk
 * already restored to today's clock to catch its branch up without replaying the trunk. */
export function advanceGrafts(state,orchard,farm){
  if(!clock(farm.elapsed)||farm.elapsed<state.elapsed)return;
  const live=[];
  for(const id of Object.keys(REGIONS))for(const slot of [0,1]){
    const b=state.gardens[id][slot];if(!b)continue;
    const tree=orchard.gardens[id][slot];
    if(!accepts(tree,b)){state.gardens[id][slot]=null;continue;}
    if(orchard.elapsed===state.elapsed)b.moisture=tree.moisture;
    live.push([id,b,tree,slot]);
  }
  if(!live.length)state.elapsed=farm.elapsed;
  while(state.elapsed<farm.elapsed){
    const left=farm.elapsed-state.elapsed;
    if(left>=2*year&&live.every(([,b])=>b.ripeness===1)){state.elapsed+=(Math.floor(left/year)-1)*year;continue;}
    const span=Math.min(left,DAY_SECONDS-(state.elapsed+START_SECONDS)%DAY_SECONDS);
    for(const [id,b,tree,slot] of live){
      const soilKey='tree/'+id+'/'+slot,weather=getConditions(state,id);
      let cursor=state.elapsed;
      // A branch drinks from its rootstock. Share the exact water history,
      // including mulch, while leaf treatments affect only the selected crown.
      forCareInterval(farm,soilKey,tree.fruitId,cursor,span,(rootSpan,rootCare)=>{
        forCareInterval(farm,'graft/'+id+'/'+slot,b.fruitId,cursor,rootSpan,
          (seconds,branchCare)=>develop(b,id,weather,seconds,rootCare,branchCare),
          {soilKey,varietyId:b.varietyId,identity:b.attachedAt});
        cursor+=rootSpan;
      },{varietyId:tree.varietyId});
    }
    state.elapsed+=span;
  }
  advanceOrchard(orchard,farm);
  for(const [,b,tree] of live)b.moisture=tree.moisture;
}

export function waterOrchardSite(grafts,orchard,farm,slot,amount='recommended'){
  if(grafts)advanceGrafts(grafts,orchard,farm);
  const branch=grafts?.gardens[farm.regionId]?.[slot];
  return waterTree(orchard,farm,slot,amount,branch);
}
export function graftPhase(branch,regionId,seasonId){
  const id=graftStage(branch,regionId,seasonId);
  return {stage:id,stageName:stageNames[id]};
}
export function getGraftView(state,orchard,farm,regionId=farm.regionId,slot=0){
  if(!known(REGIONS,regionId)||!slotOk(slot))return null;
  advanceGrafts(state,orchard,farm);
  const b=state.gardens[regionId][slot],tree=orchard.gardens[regionId][slot],held=state.held,last=state.lastCuts[regionId][slot];
  const recoverySeconds=last===null?0:Math.max(0,GRAFT_RECOVERY_SECONDS-(state.elapsed-last));
  const cutReason=held?'먼저 손에 든 눈가지를 붙이거나 내려놓아 주세요.':tree?.maturity!==1?'다 자란 원줄기에서 눈가지를 받을 수 있어요.':
    tree.moisture<.24?'나무 밑 흙이 말랐어요. 물을 준 뒤 눈가지를 받아 보세요.':recoverySeconds?'눈가지를 내준 자리가 아물 때까지 기다려 주세요.':null;
  const attachReason=!held?'먼저 다른 품종 나무에서 눈가지 한 개를 받아 오세요.':b?'이 나무에는 이미 접가지가 있어요.':tree?.maturity!==1?'눈가지는 다 자란 나무에 붙일 수 있어요.':
    tree.fruitId!==held.fruitId?'같은 과종의 나무를 찾아보세요.':tree.varietyId===held.varietyId?'눈가지와 다른 품종의 원줄기를 골라 주세요.':null;
  const harvestReason=!b?'이 나무에는 접가지가 없어요.':b.ripeness!==1?'접가지의 열매가 익으면 딸 수 있어요.':null;
  const branch=b?{...b,...graftPhase(b,regionId,getConditions(farm,regionId).seasonId),quantity:graftFruitCount(b),name:variety(b).name}:null;
  const canUndo=Boolean(b&&!held&&!b.batches&&state.elapsed-b.attachedAt<=GRAFT_UNDO_SECONDS);
  return {regionId,slot,revision:state.revision,held:held?{...held}:null,branch,recoverySeconds,canUndo,canCut:!cutReason,cutReason,
    canAttach:!attachReason,attachReason,canHarvest:!harvestReason,harvestReason};
}

function local(state,orchard,farm,slot,revision,regionId){
  if(regionId!==farm.regionId||revision!==state.revision||!count(state.revision+1))return null;
  return getGraftView(state,orchard,farm,regionId,slot);
}
const stale=()=>result(false,'나무나 눈가지 상태가 달라졌어요. 지금 서 있는 자리를 다시 확인해 주세요.');

export function cutScion(state,orchard,farm,slot,revision,regionId=farm.regionId){
  const v=local(state,orchard,farm,slot,revision,regionId);if(!v)return stale();if(!v.canCut)return result(false,v.cutReason);
  const tree=orchard.gardens[regionId][slot],{fruitId,varietyId}=tree;
  pruneVisibleOrgan(farm,{key:'tree/'+regionId+'/'+slot,address:{kind:'tree',regionId,slot},cropId:fruitId,
    varietyId,growth:tree.maturity,moisture:tree.moisture},undefined,'branch',.80);
  forgetCareOccupant(farm,careHand);
  state.held={fruitId,varietyId,fromRegion:regionId,fromSlot:slot,cutAt:state.elapsed};
  state.lastCuts[regionId][slot]=state.elapsed;state.revision++;
  return result(true,variety(state.held).name+' 눈가지를 한 개 받았어요.');
}

export function attachScion(state,orchard,farm,slot,revision,regionId=farm.regionId){
  const v=local(state,orchard,farm,slot,revision,regionId);if(!v)return stale();if(!v.canAttach)return result(false,v.attachReason);
  const b={...state.held,attachedAt:state.elapsed,union:0,ripeness:0,moisture:orchard.gardens[regionId][slot].moisture,batches:0};
  moveCareLeaf(farm,careHand,'graft/'+regionId+'/'+slot,b,{sourceIdentity:sourceKey(b),targetIdentity:b.attachedAt});
  state.gardens[regionId][slot]=b;state.held=null;state.revision++;
  return result(true,variety(b).name+' 눈가지를 원줄기에 붙였어요. 나무에 물을 주면 접가지도 함께 물을 받아요.');
}

export function undoGraft(state,orchard,farm,slot,revision,regionId=farm.regionId){
  const v=local(state,orchard,farm,slot,revision,regionId);if(!v)return stale();
  if(!v.canUndo)return result(false,'방금 붙인 눈가지만 손이 비어 있을 때 되가져올 수 있어요.');
  const b=state.gardens[regionId][slot];
  moveCareLeaf(farm,'graft/'+regionId+'/'+slot,careHand,b,{
    sourceIdentity:b.attachedAt,targetIdentity:sourceKey(b),soilKey:'tree/'+regionId+'/'+slot,
    moisture:orchard.gardens[regionId][slot].moisture,
  });
  state.held=sourceOf(v.branch);state.gardens[regionId][slot]=null;state.revision++;
  return result(true,'방금 붙인 눈가지 한 개를 다시 손에 들었어요.');
}

export function discardScion(state,farm,revision){
  if(!known(REGIONS,farm.regionId)||!state.held||state.revision!==revision||!count(state.revision+1))return stale();
  forgetCareOccupant(farm,careHand);
  state.held=null;state.revision++;return result(true,'손에 있던 눈가지를 내려놓았어요.');
}

export function harvestGraft(state,orchard,farm,basket,slot,revision,regionId=farm.regionId){
  const v=local(state,orchard,farm,slot,revision,regionId);if(!v)return stale();if(!v.canHarvest)return result(false,v.harvestReason);
  const b=state.gardens[regionId][slot],{fruitId,varietyId}=b,quantity=graftFruitCount(b);
  const before=farm.coins,coins=quantity*variety(b).unitValue;
  const fits=basket.mode==='store'?count(basket.stock[fruitId][varietyId]+quantity)&&count(basket.revision+1):basket.mode==='sell'&&count(before+coins);
  if(!fits||!count(b.batches+1)||!count(orchard.harvests[fruitId][varietyId]+quantity))return result(false,'바구니와 지갑의 여유를 확인해 주세요.');
  if(basket.mode==='sell')farm.coins+=coins;
  const careHarvest=noteCareHarvest(farm,'graft/'+regionId+'/'+slot,fruitId,quantity,{
    soilKey:'tree/'+regionId+'/'+slot,varietyId,moisture:orchard.gardens[regionId][slot].moisture,identity:b.attachedAt
  });
  orchard.harvests[fruitId][varietyId]+=quantity;b.batches++;b.ripeness=0;state.revision++;
  const receipt=result(true,variety(b).name+' 접가지에서 열매 '+quantity+'개를 땄어요. 동전 +'+coins,{fruitId,varietyId,quantity,coins,...(careHarvest?{careHarvest}:{})});
  return finishHarvest(basket,farm,before,fruitId,varietyId,quantity,receipt,false);
}

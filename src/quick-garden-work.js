import {canReceiveProduce} from './produce-payout.js';
import {advanceGrafts,graftFruitCount,harvestGraft,waterOrchardSite} from './orchard-grafts.js';
import {CROPS, REGIONS, getWateringPlan, varietyAvailable} from './farm.js';
import {advancePotYard,tendPot} from './pot-yard.js';
import {FRUIT_TREES,advanceOrchard,orchardWateringPlan} from './orchard.js';
import {gatherTree} from './harvest-basket.js';
import {PADDY_WATER,RICE_VARIETIES,getPaddyPlots,harvestRice,collectPaddyStraw,setPaddyGate} from './rice-paddy.js';
import {PADDY_PLOTS} from './rice-paddy-layout.js';

const completed=new WeakSet();
const safe=n=>Number.isSafeInteger(n)&&n>=0;

function landmark(mark){
  if(!mark)return null;
  if(Number.isInteger(mark.potId)&&mark.potId>=0&&mark.potId<3&&mark.id==='yard-pot-'+mark.potId)return {kind:'pot',id:mark.potId};
  if(mark.id==='orchard'&&(mark.treeIndex===0||mark.treeIndex===1))return {kind:'orchard',id:mark.treeIndex};
  if(Number.isInteger(mark.paddyIndex)&&PADDY_PLOTS[mark.paddyIndex]&&PADDY_PLOTS[mark.paddyIndex].id===mark.id)return {kind:'paddy',id:mark.paddyIndex};
  return null;
}

function nearby(context,mark){
  const scene=context.scene;
  if(!scene||scene.indoor||scene.island||scene.trail||scene.building||!Object.hasOwn(REGIONS,context.farm.regionId))return null;
  const asked=landmark(mark),at=landmark(scene.place);
  return asked&&at&&asked.id===at.id&&asked.kind===at.kind?at:null;
}

// The HUD must not advance a garden, even on the frame before its normal update.
function atCurrentTime(state,farm,advance){
  if(!state||state.elapsed>=farm.elapsed)return state;
  const projected=structuredClone(state);advance(projected,farm);return projected;
}


function potWork(context,target){
  const {farm,prefs,transplant,basket,journal}=context;
  const yard=atCurrentTime(context.potYard,farm,advancePotYard);
  const p=yard?.gardens[farm.regionId]?.find(row=>row.id===target.id);
  if(!p)return null;
  const crop=CROPS[p.cropId]?.varieties[p.varietyId];
  const identity=[p.x,p.z,p.cropId,p.varietyId,p.lastCropId??null,p.origin?.originRegion??null,p.origin?.source??null,p.origin?.trails??null,p.origin?.growth??null,
    p.cropId?farm.harvests[p.cropId]:journal.actions.plant];
  if(crop&&p.growth===1){
    if(!canReceiveProduce(basket,farm,p.cropId,p.varietyId,1,crop.value)||!safe(farm.seeds[p.cropId]+1)||!safe(farm.harvests[p.cropId]+1))return null;
    return {action:'harvest',label:crop.name+(basket.mode==='store'?' 따서 담기':' 수확해 팔기'),cropId:p.cropId,varietyId:p.varietyId,signature:[...identity,basket.mode]};
  }
  const plan=getWateringPlan(p,farm,'pot/'+farm.regionId+'/'+p.id);
  if(plan.recommendedMl)return {action:'water',label:(crop?.name??'토분 흙')+' '+plan.recommendedMl+' mL 물 주기',cropId:p.cropId,varietyId:p.varietyId,signature:identity};
  if(crop)return null;
  const held=transplant.held;
  if(held){
    const cultivar=CROPS[held.cropId]?.varieties[held.varietyId];
    if(!cultivar)return null;
    return {action:'transplant',label:cultivar.name+' 모종 옮겨 심기',cropId:held.cropId,varietyId:held.varietyId,
      signature:[...identity,held.cropId,held.varietyId,held.growth,held.source,held.originRegion,held.trails]};
  }
  const {cropId,varietyId}=prefs;
  if(!varietyAvailable(farm,cropId,varietyId)||farm.seeds[cropId]<=0)return null;
  return {action:'sow',label:CROPS[cropId].varieties[varietyId].name+' 씨앗 심기',cropId,varietyId,signature:[...identity,cropId,varietyId]};
}

function orchardWork(context,target){
  const {farm,basket}=context;
  const orchard=atCurrentTime(context.orchard,farm,advanceOrchard),tree=orchard?.gardens[farm.regionId]?.[target.id];
  if(!tree)return null;
  const {fruitId,varietyId,pruned}=tree,cultivar=FRUIT_TREES[fruitId].varieties[varietyId];
  const identity=[fruitId,varietyId,pruned,orchard.harvests[fruitId][varietyId]];
  if(tree.ripeness===1){
    const quantity=cultivar.fruitCount+Number(pruned);
    if(!canReceiveProduce(basket,farm,fruitId,varietyId,quantity,cultivar.unitValue)||!safe(orchard.harvests[fruitId][varietyId]+quantity))return null;
    return {action:'harvest',label:cultivar.name+' '+quantity+'개 '+(basket.mode==='store'?'따서 담기':'수확해 팔기'),cropId:fruitId,varietyId,signature:[...identity,basket.mode]};
  }
  const actual=context.grafts;
  let branch=null;
  if(actual?.gardens[farm.regionId]?.[target.id]){
    let grafts=actual;
    if(actual.elapsed<farm.elapsed){grafts=structuredClone(actual);advanceGrafts(grafts,structuredClone(context.orchard),farm);}
    branch=grafts.gardens[farm.regionId][target.id];
    if(branch?.ripeness===1){
      const crop=FRUIT_TREES[branch.fruitId].varieties[branch.varietyId],quantity=graftFruitCount(branch);
      if(!canReceiveProduce(basket,farm,branch.fruitId,branch.varietyId,quantity,crop.unitValue)||!safe(orchard.harvests[branch.fruitId][branch.varietyId]+quantity))return null;
      return {action:'graft-harvest',label:'접가지 '+crop.name+' '+quantity+'개 '+(basket.mode==='store'?'따서 담기':'수확해 팔기'),
        cropId:branch.fruitId,varietyId:branch.varietyId,revision:grafts.revision,
        signature:[branch.fruitId,branch.varietyId,grafts.revision,branch.batches,basket.mode]};
    }
  }
  const plan=orchardWateringPlan(farm,farm.regionId,target.id,tree,branch);
  if(plan.recommendedMl)return {action:'water',label:cultivar.name+' '+plan.recommendedMl.toLocaleString('ko-KR')+' mL 물 주기',
    cropId:fruitId,varietyId,signature:[...identity,branch?.attachedAt??null]};
  return null;
}

function paddyWork(context,target){
  const {farm,paddy}=context;
  if(farm.regionId!=='meadow'||!paddy)return null;
  const rows=getPaddyPlots(paddy.elapsed<farm.elapsed?structuredClone(paddy):paddy,farm);
  const p=rows[target.id];if(!p)return null;
  const varietyId=p.varietyId;
  const details={varietyId,revision:p.revision,signature:[varietyId,p.revision]};
  if(p.canHarvest){
    const v=RICE_VARIETIES[varietyId];
    if(!canReceiveProduce(context.basket,farm,'rice',varietyId,1,v.coins)||!safe(paddy.seeds[varietyId]+2)||!safe(paddy.harvests[varietyId]+1)||!safe(p.strawBundles+1))return null;
    return {...details,action:'harvest',label:v.name+(context.basket?.mode==='store'?' 베어 바구니에 담기':' 베어 팔기'),signature:[...details.signature,context.basket?.mode??'sell']};
  }
  const stock=context.field?.supplies?.mulch;
  if(p.strawBundles>0&&safe(stock)&&safe(stock+p.strawBundles))return {...details,action:'straw',label:'논둑의 볏짚 '+p.strawBundles+'단 거두기'};
  if(p.stage==='heading'||p.stage==='ripening'){
    if(p.gate!=='drain'&&(p.water>PADDY_WATER.ripening||p.gate==='fill'))return {...details,action:'drain',label:'이삭이 여물도록 물 빼기'};
    return null;
  }
  const need=varietyId?PADDY_WATER.vegetative:PADDY_WATER.plant;
  if(p.water<need&&p.gate!=='fill')return {...details,action:'fill',label:varietyId?'어린 벼에 물 받기':'모낼 물 받기'};
  if((p.gate==='fill'&&p.water>=.65)||(p.gate==='drain'&&varietyId&&p.water>=need))return {...details,action:'hold',label:'논에 받은 물 가두기'};
  return null;
}

export function getQuickGardenWork(context,mark){
  const target=nearby(context,mark);if(!target)return null;
  const work=target.kind==='pot'?potWork(context,target):target.kind==='orchard'?orchardWork(context,target):paddyWork(context,target);
  if(!work)return null;
  const regionId=context.farm.regionId,{signature,...details}=work;
  const key=JSON.stringify([regionId,target.kind,target.id,details.action,...signature]);
  return {...target,regionId,...details,key};
}

export function applyQuickGardenWork(context,mark,expected){
  const work=getQuickGardenWork(context,mark);
  if(!work||!expected||typeof expected!=='object'||work.key!==expected.key||completed.has(expected))return {
    ok:false,stale:true,message:'주변과 작물 상태가 바뀌었어요. 지금 할 일을 다시 확인해 주세요.',work};
  const {farm,paddy,orchard,basket}=context;
  const {kind,id,action}=work;
  let receipt;
  if(kind==='pot')receipt=tendPot(context,id,action);
  else if(kind==='orchard'&&action==='graft-harvest')receipt=harvestGraft(context.grafts,orchard,farm,basket,id,work.revision,farm.regionId);
  else if(kind==='orchard')receipt=action==='water'?waterOrchardSite(context.grafts,orchard,farm,id):gatherTree(basket,orchard,farm,id);
  else if(action==='straw')receipt=collectPaddyStraw(paddy,farm,context.field,id,work.revision);
  else receipt=action==='harvest'?harvestRice(paddy,farm,id,work.revision,basket):setPaddyGate(paddy,farm,id,action,work.revision);
  if(!receipt.ok)return receipt;
  completed.add(expected);
  return {...receipt,kind,id,action,regionId:farm.regionId,cropId:work.cropId,varietyId:work.varietyId};
}

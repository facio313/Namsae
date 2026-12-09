import {CROPS,varietyAvailable,getWateringPlan} from './farm.js';
import {wateringAdvice} from './watering-dose.js';
import {cellPosition,SPAWN} from './navigation.js';
import {coverBlocksPlanting} from './cover-crops.js';

const home='meadow';
const phases=['harvest','plant','water','complete'];
const inside=(n,max)=>Number.isInteger(n)&&n>=0&&n<max;
const known=(list,key)=>typeof key==='string'&&Object.hasOwn(list,key);
const cropKnown=(cropId,varietyId)=>known(CROPS,cropId)&&known(CROPS[cropId].varieties,varietyId);
const blank=()=>({version:1,active:false,phase:'off',b:null,c:null,cropId:null,varietyId:null,displaced:false});
const targetCell=(walk,farm)=>farm.regions[home].beds[walk.b]?.[walk.c];
const samePlant=(cell,walk)=>cell?.cropId===walk.cropId&&cell.varietyId===walk.varietyId;
const place=(b,c)=>(b+1)+'번 재배상자 '+(c+1)+'번째 칸';

export function restoreFirstWalk(raw){
  if(raw?.version!==1||!phases.includes(raw.phase)||typeof raw.active!=='boolean'||
    !inside(raw.b,4)||!inside(raw.c,6)||!cropKnown(raw.cropId,raw.varietyId))return blank();
  const {active,phase,b,c,cropId,varietyId}=raw;
  return {version:1,active,phase,b,c,cropId,varietyId,displaced:raw.displaced===true,...(phase==='complete'&&raw.skippedWater===true?{skippedWater:true}:{})};
}

function closestRipe(farm,position,cover){
  const player=Number.isFinite(position?.x)&&Number.isFinite(position?.z)?position:SPAWN;
  let shortest=Infinity,chosen=null;
  for(const [b,bed] of farm.regions[home].beds.entries()){
    if(coverBlocksPlanting(cover,home,b))continue;
    for(const [c,cell] of bed.entries()){
      if(cell.growth!==1||!cropKnown(cell.cropId,cell.varietyId))continue;
      const p=cellPosition(b,c),distance=(p.x-player.x)**2+(p.z-player.z)**2;
      if(distance<shortest){shortest=distance;chosen={b,c,cropId:cell.cropId,varietyId:cell.varietyId};}
    }
  }
  return chosen;
}

/** Starting again is explicit. Resuming an interrupted lesson keeps its original cell. */
export function beginFirstWalk(walk,farm,prefs,position,cover,restart=false){
  if(!restart&&['harvest','plant','water'].includes(walk.phase)){
    walk.active=true;return {ok:true,message:'이어서 같은 포기를 돌봐요.',b:walk.b,c:walk.c};
  }
  if(farm.regionId!==home)return {ok:false,message:'이슬골 정원으로 돌아오면 첫 밭일을 시작할 수 있어요.'};
  const target=closestRipe(farm,position,cover);
  if(!target)return {ok:false,message:'이슬골에 다 자란 작물이 생기면 첫 밭일을 시작해 보세요.'};
  delete walk.skippedWater;
  Object.assign(walk,blank(),target,{active:true,phase:'harvest'});
  return {ok:true,message:place(walk.b,walk.c)+'에서 첫 밭일을 시작해요.',b:walk.b,c:walk.c};
}

export function pauseFirstWalk(walk){
  if(!walk.active)return false;
  walk.active=false;return true;
}

/** Read-only HUD state. Looking at a cell and changing tools never earns progress. */
export function firstWalkStep(walk,farm,prefs,cover){
  const {b,c,cropId,varietyId}=walk;
  const base={b,c,cropId,varietyId,tool:null,canWork:false};
  const stop=(phase,reason,text)=>({...base,phase,reason,text});
  if(walk.phase==='complete'){
    const cell=targetCell(walk,farm);
    const plantName=farm.regionId===home&&!coverBlocksPlanting(cover,home,b)&&cropKnown(cell?.cropId,cell?.varietyId)
      ?CROPS[cell.cropId].varieties[cell.varietyId].name:null;
    return {...stop('complete',null,walk.skippedWater?'직접 수확한 자리에 새 씨를 심었어요. 흙에 물이 충분해 첫물은 건너뛰었어요.':'직접 수확한 자리에 새 씨를 심고 첫 물까지 주었어요.'),plantName};
  }
  if(!walk.active)return stop('off',null,'첫 밭일 길잡이가 쉬고 있어요.');
  if(farm.regionId!==home)return stop('away','region','이슬골로 돌아오면 같은 자리에서 이어갈 수 있어요.');
  const cell=targetCell(walk,farm),label=place(b,c);
  if(coverBlocksPlanting(cover,home,b))return stop('blocked','cover',label+'에 풋거름이 자라요. 다른 익은 포기에서 다시 시작할 수 있어요.');
  if(walk.displaced||!cell)return stop('blocked','changed','안내하던 포기가 자리를 옮겼어요. 다른 익은 포기에서 다시 시작해 주세요.');
  if(walk.phase==='harvest'){
    if(!samePlant(cell,walk)||cell.growth!==1)return stop('blocked','changed',label+'의 작물이 바뀌었어요. 다른 익은 포기에서 다시 시작해 주세요.');
    return {...base,phase:'harvest',tool:'harvest',canWork:true,text:label+'에서 '+CROPS[cropId].varieties[varietyId].name+' 한 포기를 수확해 보세요.'};
  }
  if(walk.phase==='plant'){
    if(cell.cropId||cell.lastCropId!==cropId)return stop('blocked','occupied',label+'은 다른 밭일에 쓰였어요. 새로운 포기에서 첫 밭일을 시작할 수 있어요.');
    const picked=prefs?.cropId,variety=prefs?.varietyId??'standard';
    if(!varietyAvailable(farm,picked,variety)||!(farm.seeds[picked]>0))return stop('blocked','seeds','씨앗 수첩에서 가지고 있는 씨앗을 골라 '+label+'에 심어 주세요.');
    return {...base,cropId:picked,varietyId:variety,phase:'plant',tool:'plant',canWork:true,
      text:label+'에 '+CROPS[picked].varieties[variety].name+' 씨앗을 심어 보세요.'};
  }
  if(!samePlant(cell,walk))return stop('blocked','changed',label+'의 포기가 바뀌었어요. 다른 익은 포기에서 다시 시작해 주세요.');
  const plan=getWateringPlan(cell,farm,'bed/'+home+'/'+b+'/'+c);
  return {...base,phase:'water',tool:'water',canWork:true,text:label+' · '+wateringAdvice(plan)+
    (plan.recommendedMl?'를 새 포기에 주세요.':'. 물뿌리개로 이 칸을 확인하면 첫 밭일을 마쳐요.')};
}

/** Call directly after a regular bed action, before saving, with the pre-action crop identity. */
export function recordFirstWalkWork(walk,farm,event,result){
  if(!walk.active||walk.displaced||walk.phase==='complete'||!result||(result.ok!==true&&!result.waterCheck)||
    farm.regionId!==home||event?.regionId!==home||event.b!==walk.b||event.c!==walk.c)return false;
  const cell=targetCell(walk,farm);if(!cell)return false;
  const kind=event.kind;
  if(['lift','transplant'].includes(kind)||(walk.phase==='water'&&kind==='harvest'&&!cell.cropId)){
    walk.displaced=true;return true;
  }
  if(kind!==walk.phase||!known(CROPS,event.cropId))return false;
  if(kind==='harvest'){
    if(event.cropId!==walk.cropId||(event.varietyId!==undefined&&event.varietyId!==walk.varietyId)||
      cell.cropId!==null||cell.lastCropId!==walk.cropId||!(farm.harvests[walk.cropId]>0))return false;
    walk.phase='plant';return true;
  }
  // Seed stock can now be zero. The planted cell is the evidence of success.
  if(cell.cropId!==event.cropId||(event.varietyId!==undefined&&event.varietyId!==cell.varietyId))return false;
  if(kind==='plant'){
    if(cell.growth!==0||!cropKnown(cell.cropId,cell.varietyId)||cell.lastCropId!==walk.cropId)return false;
    walk.phase='water';walk.cropId=cell.cropId;walk.varietyId=cell.varietyId;return true;
  }
  if(kind==='water'&&samePlant(cell,walk)&&result.key==='bed/'+home+'/'+walk.b+'/'+walk.c&&result.afterMoisture===cell.moisture){
    if(result.ok&&result.appliedMl>0&&result.afterMoisture>result.beforeMoisture){walk.phase='complete';return true;}
    if(result.waterCheck&&!getWateringPlan(cell,farm,result.key).recommendedMl){
      walk.skippedWater=true;walk.phase='complete';return true;
    }
  }
  return false;
}

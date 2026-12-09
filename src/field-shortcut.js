import {getQuickGardenWork,applyQuickGardenWork} from './quick-garden-work.js';
import {getVolcanicPlots,VOLCANIC_FRUITS,VOLCANIC_WATER,collectVolcanicDew,waterVolcanicPlot,harvestVolcanicFruit} from './volcanic-garden.js';
import {getMistPlots,harvestMistRoot,MIST_CROPS} from './mist-garden.js';
import {MIST_BEDS} from './mist-layout.js';
import {ISLAND_PITS} from './island-layout.js';
import {harvestLabel} from './basket-ui.js';

function islandTask(ctx,mark){
  const state=ctx.volcanicGarden;
  if(!state.visiting||!ctx.scene.island||!mark||ctx.scene.place?.id!==mark.id)return null;
  if(mark.id==='isle-net'){
    const n=Math.min(VOLCANIC_WATER.tankCapacity-state.tank,Math.floor(state.dew+1e-10));
    return n>0?{kind:'island',action:'collect',key:'dew/'+n,label:'그물의 물 '+n+'바가지 받기'}:null;
  }
  const id=ISLAND_PITS.findIndex(p=>p.id===mark.id);
  if(id<0)return null;
  const row=getVolcanicPlots(state,ctx.farm)[id];
  const fruit=VOLCANIC_FRUITS[row.fruitId]?.varieties[row.varietyId];
  const action=row.canHarvest?'harvest':fruit&&row.canWater?'water':null;
  if(!action)return null;
  return {kind:'island',action,id,row,key:[mark.id,row.revision,action,action==='harvest'?ctx.basket?.mode:''].join('/'),
    label:action==='harvest'?harvestLabel(ctx.basket,fruit.name+' '+row.quantity+'개 따서'):fruit.name+' 물 주기'};
}

function mistTask(ctx,mark){
  if(!ctx.mistGarden?.visiting||!mark||ctx.scene.place?.id!==mark.id)return null;
  const id=MIST_BEDS.findIndex(b=>b.id===mark.id);
  if(id<0)return null;
  const row=getMistPlots(ctx.mistGarden,ctx.farm)[id];
  if(!row.canHarvest)return null;
  return {kind:'mist',action:'harvest',id,row,key:[mark.id,row.revision,'harvest',ctx.basket?.mode].join('/'),
    label:harvestLabel(ctx.basket,MIST_CROPS[row.cropId].varieties[row.varietyId].name+' '+row.quantity+'개 캐서')};
}
export function fieldShortcut(ctx,button,{changed,hint}){
  const {scene}=ctx,label=button.querySelector('span');
  let shown=null;
  function current(mark){
    if(scene.trail||scene.indoor||scene.sailing)return null;
    return scene.mist?mistTask(ctx,mark):scene.island?islandTask(ctx,mark):getQuickGardenWork(ctx,mark);
  }
  function refresh(mark=scene.place){
    const next=current(mark);
    if(shown?.key===next?.key)return;
    shown=next;button.hidden=!next;
    if(next){label.textContent=next.label;button.setAttribute('aria-label',next.label+' · 현장 작업');}
  }
  function use(){
    if(!shown)return false;
    const mark=scene.place,wanted=shown,live=current(mark);
    if(!live||live.key!==wanted.key){refresh();hint('지금 서 있는 곳에서 할 일을 다시 확인해 주세요.');return true;}
    let result;
    if(live.kind==='mist'){
      result=harvestMistRoot(ctx.mistGarden,ctx.farm,live.id,live.row.revision,ctx.basket);
      if(result.ok)scene.mistWork(live.action,live.id,live.row);
    }else if(live.kind==='island'){
      const {volcanicGarden:island,farm}=ctx;
      if(live.action==='collect')result=collectVolcanicDew(island,farm);
      else if(live.action==='water')result=waterVolcanicPlot(island,farm,live.id,live.row.revision);
      else result=harvestVolcanicFruit(island,farm,live.id,live.row.revision,ctx.basket);
      if(result.ok&&live.action!=='collect')scene.islandWork(live.action,live.id,live.row);
    }else{
      result=applyQuickGardenWork(ctx,mark,wanted);
      if(result.ok)scene.quickWork(live);
    }
    if(result.ok)changed(live.kind,live.action);
    refresh();hint(result.message);return true;
  }
  return {refresh,use};
}

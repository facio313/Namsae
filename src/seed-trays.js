import {hasSurfaceInflow} from './plant-care-water.js';
import {CROPS,REGIONS,varietyAvailable} from './farm.js';
import {forSharedSoilInterval} from './shared-soil-clock.js';
import {sharedWateringPlan,waterSharedRoot} from './shared-watering.js';
import {ROOT_WATER_ML} from './watering-dose.js';
import {moveCareLeaf} from './plant-care-state.js';

export const TRAY_LIMIT=.42;
export const LIFT_TRAY_AT=.12;
const dry=.20,loss=.010;
const empty=()=>({moisture:.48,cells:[null,null,null]});
const unit=v=>Number.isFinite(v)&&v>=0&&v<=1;
const result=(ok,message)=>({ok,message});
const validSlot=i=>Number.isInteger(i)&&i>=0&&i<3;

export function restoreSeedTrays(raw,farm){
  const now=farm.elapsed;
  const state={version:1,last:now,gardens:Object.fromEntries(Object.keys(REGIONS).map(id=>[id,empty()]))};
  if(raw?.version!==1)return state;
  if(Number.isSafeInteger(raw.last)&&raw.last>=0&&raw.last<=now)state.last=raw.last;
  for(const [region,tray] of Object.entries(state.gardens)){
    const source=raw.gardens?.[region];
    if(unit(source?.moisture))tray.moisture=source.moisture;
    for(let i=0;i<3;i++){
      const cell=source?.cells?.[i];
      if(cell&&varietyAvailable(farm,cell.cropId,cell.varietyId)&&unit(cell.growth)&&cell.growth<=TRAY_LIMIT)
        tray.cells[i]={cropId:cell.cropId,varietyId:cell.varietyId,growth:cell.growth};
    }
  }
  advanceTrays(state,farm);return state;
}

// Seedlings share one shallow reservoir. Once their roots fill the tray,
// growth stops until the gardener lifts them into an outdoor plot.
export function advanceTrays(state,farm){
  const dt=farm.elapsed-state.last;
  if(!(dt>0))return;
  for(const [region,tray] of Object.entries(state.gardens)){
    const prefix='tray/'+region+'/';
    if(!tray.cells.some((c,i)=>c&&c.growth<TRAY_LIMIT||hasSurfaceInflow(farm,prefix+i,state.last)))continue;
    forSharedSoilInterval(farm,prefix,tray.cells,state.last,dt,(seconds,rates,evaporation,infiltration)=>{
      function grow(span){
        const drying=loss*evaporation;
        const wet=Math.max(0,(tray.moisture-dry)/drying);
        const timeToFinish=tray.cells.map((c,i)=>c?(TRAY_LIMIT-c.growth)*CROPS[c.cropId].varieties[c.varietyId].growSeconds/(rates?.[i]??1):0);
        const taking=Math.min(span,wet,Math.max(...timeToFinish));
        for(const [i,cell] of tray.cells.entries()){
          if(!cell||cell.growth>=TRAY_LIMIT)continue;
          const growSeconds=CROPS[cell.cropId].varieties[cell.varietyId].growSeconds;
          cell.growth=taking>=timeToFinish[i]?TRAY_LIMIT:Math.min(TRAY_LIMIT,cell.growth+taking*(rates?.[i]??1)/growSeconds);
        }
        tray.moisture=Math.max(0,tray.moisture-drying*taking);
      }
      if(infiltration>0){
        // Surface water keeps entering the shared base after germination ends.
        for(let i=0;i<seconds;i++){tray.moisture=Math.min(1,tray.moisture+infiltration);grow(1);}
      }else grow(seconds);
    });
  }
  state.last=farm.elapsed;
}
export function sowTray(state,farm,i,cropId,varietyId){
  advanceTrays(state,farm);
  const tray=state.gardens[farm.regionId];
  if(!validSlot(i)||tray.cells[i])return result(false,'육묘상자의 빈 칸을 골라 주세요.');
  if(!varietyAvailable(farm,cropId,varietyId)||!(farm.seeds[cropId]>0))return result(false,'가지고 있는 씨앗과 품종을 골라 주세요.');
  farm.seeds[cropId]--;tray.cells[i]={cropId,varietyId,growth:0};
  return result(true,CROPS[cropId].varieties[varietyId].name+' 씨앗 한 알을 육묘상자에 심었어요.');
}
export function trayWateringPlan(state,farm,region=farm.regionId){
  const tray=state.gardens[region];
  return sharedWateringPlan(farm,'tray/'+region+'/',tray,tray.cells,ROOT_WATER_ML.tray,seconds=>{
    const copy={last:state.last,gardens:{[region]:structuredClone(tray)}};
    advanceTrays(copy,{...farm,elapsed:farm.elapsed+seconds});
    return copy.gardens[region].moisture;
  });
}
export function waterTray(state,farm,recommended=false){
  advanceTrays(state,farm);
  const tray=state.gardens[farm.regionId];
  if(tray.moisture>=.99)return result(false,'육묘상자에 물이 충분해요.');
  return waterSharedRoot(farm,'tray/'+farm.regionId+'/',tray,tray.cells.length,trayWateringPlan(state,farm),recommended);
}
export function liftTray(state,farm,transplant,i){
  advanceTrays(state,farm);
  const tray=state.gardens[farm.regionId],cell=validSlot(i)?tray.cells[i]:null;
  if(transplant.held)return result(false,'운반 중인 포기를 먼저 심어 주세요.');
  if(!cell||cell.growth<LIFT_TRAY_AT)return result(false,'뿌리가 내리도록 12%까지 길러 주세요.');
  transplant.held={...cell,originRegion:farm.regionId,source:'tray',trails:[]};
  tray.cells[i]=null;
  moveCareLeaf(farm,'tray/'+farm.regionId+'/'+i,'carry/transplant',cell,{moisture:tray.moisture});
  return result(true,CROPS[cell.cropId].varieties[cell.varietyId].name+' 모종을 운반 화분에 담았어요.');
}

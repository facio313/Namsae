import {CROPS,DAY_SECONDS,REGIONS,advanceFarm,plant,water,waterCell,cropAvailable,getConditions,varietyAvailable} from './farm.js';
import {cropFamily,rotationBonus} from './crop-rotation.js';
import {SEASONS,seasonalRate} from './seasons.js';
import {bedConditions} from './greenhouse.js';
import {restoreBorders} from './flower-borders.js';
import {advanceGarden} from './garden-clock.js';
import {cultivarSeasonFactor} from './seed-selection.js';
import {COVER_SPECIES,coverBlocksPlanting} from './cover-crops.js';
import {activeDripBeds} from './irrigation.js';
import {coverPlantCount} from './cover-layout.js';
import {emptyPlantCare} from './plant-care-state.js';

export const CALENDAR_SECONDS=DAY_SECONDS/24;

// Retain the neighbours that can compete with this seedling for barrel water.
function localTrialBed(farm,regionId,beds,cover){
  const garden=farm.regions[regionId],state=farm.plantCare;
  const regions=Object.fromEntries(Object.keys(REGIONS).map(id=>[id,{
    beds:garden.beds.map((row,i)=>id===regionId&&beds.includes(i)?row:[]),
    care:id===regionId?garden.care:[],greenhouseBed:id===regionId?garden.greenhouseBed:null,
  }]));
  const base={elapsed:farm.elapsed,fraction:farm.fraction,regionId,regions};
  if(state){
    const care=emptyPlantCare();
    for(const b of beds){
      const stand=cover?.gardens[regionId][b],kind=stand?.species?'cover':'bed';
      const count=stand?.species?coverPlantCount(stand.species):garden.beds[b].length;
      for(let i=0;i<count;i++){
        const key=kind+'/'+regionId+'/'+b+'/'+i;
        if(state.soils[key])care.soils[key]=state.soils[key];
        if(state.plants[key])care.plants[key]=state.plants[key];
      }
    }
    base.plantCare=care;
  }
  return base;
}

/** Compare new seedlings over the same next garden hour. A real empty cell
 * keeps its moisture, previous harvest, bed treatments and neighbours. */
export function getCropCalendar(farm,selection={},facilities={}) {
  const regionId=selection.regionId??farm.regionId,garden=farm.regions[regionId];
  const b=Number.isInteger(selection.b)&&garden.beds[selection.b]?selection.b:null;
  const bed=b===null?null:garden.beds[b];
  const cover=coverBlocksPlanting(facilities.cover,regionId,b)?COVER_SPECIES[facilities.cover.gardens[regionId][b].species]:null;
  const empty=cover?[]:bed?.flatMap((cell,index)=>cell.cropId?[]:[index])??[];
  const c=empty.includes(selection.c)?selection.c:empty[0]??null;
  const cell=c===null?null:bed[c];
  const requestedMode=selection.waterMode??(selection.watered?'full':'soil');
  const waterMode=cell&&['recommended','full'].includes(requestedMode)?requestedMode:'soil';
  const watered=waterMode!=='soil',moisture=waterMode==='full'||!cell?1:cell.moisture;
  const previous=cell?.lastCropId??null;
  const conditions=bedConditions(farm,b,regionId);
  const line=facilities.irrigation?.gardens[regionId];
  const linked=activeDripBeds(line);
  const drip=Boolean(cell&&linked.includes(b)&&facilities.home?.sites[regionId]?.[line.siteId]?.fixture==='barrel');
  const care=b===null?null:garden.care?.[b];
  const rows=Object.values(CROPS).map(crop=>{
    const seasons=SEASONS.map((s,index)=>({
      id:s.id,name:s.name,factor:conditions.sheltered?1:seasonalRate(crop.id,{index})
    }));
    const top=Math.max(...seasons.map(s=>s.factor));
    let heirloom=null;
    if(crop.varieties.heirloom){
      const factors=seasons.map(s=>conditions.sheltered?1:s.factor*cultivarSeasonFactor(crop.id,'heirloom',regionId,s.id));
      const peak=Math.max(...factors);
      heirloom={
        available:varietyAvailable(farm,crop.id,'heirloom'),
        localFactor:conditions.sheltered?1:cultivarSeasonFactor(crop.id,'heirloom',regionId,conditions.seasonId),
        bestSeasons:seasons.filter((_,i)=>factors[i]===peak)
      };
    }
    return {
      cropId:crop.id,family:cropFamily(crop.id),available:cropAvailable(farm,crop.id),seeds:farm.seeds[crop.id],
      rotation:rotationBonus(previous,crop.id),seasons,bestSeasons:seasons.filter(s=>s.factor===top),heirloom,
      gains:{},doses:{}
    };
  });

  const key=cell?'bed/'+regionId+'/'+b+'/'+c:null,managed=Boolean(key&&farm.plantCare?.soils[key]);
  if(drip||managed){
    const beds=drip?linked:[b],source=facilities.cover;
    const sharedCover=drip&&source?.version===1&&!source.readOnly&&beds.some(i=>coverBlocksPlanting(source,regionId,i));
    const trialCover=sharedCover?{
      version:1,elapsed:source.elapsed,
      gardens:Object.fromEntries(Object.entries(source.gardens).map(([id,rows])=>[id,rows.map((row,i)=>
        id===regionId&&beds.includes(i)&&coverBlocksPlanting(source,id,i)?row:{bed:i,species:null})]))
    }:undefined;
    const base=localTrialBed(farm,regionId,beds,trialCover);
    for(const row of rows)for(const varietyId of Object.keys(CROPS[row.cropId].varieties)){
      const copy=structuredClone(base),id=row.cropId;
      // An undiscovered cultivar may be compared. Its seed exists only in this private trial.
      copy.seeds={[id]:1};copy.discoveries={[id]:true};copy.bred={[id]:true};
      plant(copy,b,c,id,varietyId);
      if(watered){
        const receipt=water(copy,b,c,waterMode==='recommended'?'recommended':undefined);
        row.doses[varietyId]=Math.round(receipt.appliedMl??0);
      }
      if(drip)advanceGarden(copy,restoreBorders(null,copy),structuredClone(facilities.home),structuredClone(facilities.irrigation),CALENDAR_SECONDS,structuredClone(trialCover));
      else advanceFarm(copy,CALENDAR_SECONDS);
      row.gains[varietyId]=copy.regions[regionId].beds[b][c].growth;
    }
  }else{
    // Without a shared irrigation supply, seedlings are independent. All
    // alternatives fit in one trial bed and take one farm simulation step.
    const trials=rows.flatMap(row=>Object.keys(CROPS[row.cropId].varieties).map(varietyId=>{
      const seedling={cropId:row.cropId,varietyId,growth:0,moisture:cell?.moisture??1,lastCropId:previous};
      if(watered){
        const receipt=waterCell(seedling,undefined,undefined,waterMode==='recommended'?'recommended':undefined);
        row.doses[varietyId]=Math.round(receipt.appliedMl??0);
      }
      return seedling;
    }));
    const regions=Object.fromEntries(Object.keys(REGIONS).map(id=>[id,{
      beds:id===regionId?[trials]:[],care:id===regionId&&care?[{...care}]:[],
      greenhouseBed:id===regionId&&conditions.sheltered?0:null
    }]));
    const copy={elapsed:farm.elapsed,fraction:farm.fraction,regionId,regions};
    advanceFarm(copy,CALENDAR_SECONDS);
    const byCrop=new Map(rows.map(row=>[row.cropId,row]));
    for(const trial of trials)byCrop.get(trial.cropId).gains[trial.varietyId]=trial.growth;
  }
  return {
    regionId,b,c,empty,watered,waterMode,moisture,soilMoisture:cell?.moisture??null,previous,drip,managed,coverCrop:cover?.name??null,
    compost:care?.compostHarvests??0,mulched:(care?.mulchUntil??0)>farm.elapsed,
    conditions,end:getConditions({elapsed:farm.elapsed+CALENDAR_SECONDS},regionId),rows
  };
}

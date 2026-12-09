import {siteSizes,careAddress,careSiteKey} from './care-address.js';
export {careAddress,careSiteKey} from './care-address.js';
import {CROPS} from './farm.js';
import {BORDER_FLOWERS,readBorderPollination} from './flower-borders.js';
import {COVER_SPECIES,readCoverStand} from './cover-crops.js';
import {coverPlantCount,coverPlantGrid,coverPlantPosition} from './cover-layout.js';
import {FRUIT_TREES} from './orchard.js';
import {RICE_VARIETIES,readablePaddy} from './rice-paddy.js';
import {MIST_CROPS} from './mist-garden.js';
import {VOLCANIC_FRUITS} from './volcanic-garden.js';
import {ORCHARDS} from './orchard-models-layout.js';
import {MIST_BEDS} from './mist-layout.js';
import {ISLAND_PITS} from './island-layout.js';
import {PADDY_PLOTS,RICE_BANK_HILL,RICE_HILLS,riceHillPose,riceHillLabel} from './rice-paddy-layout.js';
import {WINGS,wingPoint,PLOT_X,PLOT_Z} from './conservatory-layout.js';
import {COTTAGE_CASE,COTTAGE_TRAY} from './cottage-layout.js';
import {cellPosition,runnerCupSite,borderCrownPosition,BORDER_CROWNS} from './navigation.js';
import {bedTitle} from './field-signs.js';
import {potExposure} from './pot-microclimate.js';

const own=(table,k)=>typeof k==='string'&&Object.hasOwn(table,k);
const fraction=v=>Number.isFinite(v)&&v>=0&&v<=1;

function live(ctx,name){
  const savedName=name==='runners'?'strawberryRunners':name;
  const s=ctx[name]??ctx.extensions?.[savedName];
  return (name==='paddy'?readablePaddy(s):s?.version===1)&&!s.readOnly?s:null;
}
export function careVarietyName(cropId,varietyId){
  const varieties=careSpecies(cropId)?.varieties;
  return varieties&&own(varieties,varietyId)?varieties[varietyId].name:null;
}
const bedCompanions=Object.fromEntries(Object.entries({...BORDER_FLOWERS,...COVER_SPECIES}).map(([id,species])=>[
  id,{name:species.name,varieties:{standard:species}},
]));
function careSpecies(cropId){
  if(own(bedCompanions,cropId))return bedCompanions[cropId];
  if(cropId==='rice')return {name:'벼',varieties:RICE_VARIETIES};
  for(const table of [CROPS,FRUIT_TREES,MIST_CROPS,VOLCANIC_FRUITS])if(own(table,cropId))return table[cropId];
  return null;
}
export function careSiteLabel(ctx,value){
  const a=careAddress(value);if(!a)return '';
  const detail=details(ctx,a,careSiteKey(a));
  if(detail?.label)return detail.label;
  if(a.kind==='cover')return bedTitle(ctx.fieldSigns??ctx.extensions?.fieldSigns,a.regionId,a.bed)+' · 풋거름 '+(a.tuft+1)+'번 포기';
  if(a.kind==='pot')return '토분 '+(a.potId+1);
  if(a.kind==='runner')return bedTitle(ctx.fieldSigns??ctx.extensions?.fieldSigns,a.regionId,a.bed)+' · 딸기 번식 화분';
  if(a.kind==='tree'||a.kind==='graft')return '과수원 '+(a.slot+1)+'번 · '+(a.kind==='tree'?'원줄기':'접가지');
  if(a.kind==='mist'||a.kind==='island')return (a.kind==='mist'?MIST_BEDS:ISLAND_PITS)[a.slot].name;
  return '';
}
function details(ctx,a,key){
  const {regionId:r,kind:k,slot:i}=a;
  if(k==='bed'||k==='runner'){
    const garden=ctx.farm.regions?.[r],row=garden?.beds?.[a.bed],bedName=bedTitle(ctx.fieldSigns??ctx.extensions?.fieldSigns,r,a.bed);
    const zone='bed/'+r+'/'+a.bed,covered=garden?.greenhouseBed===a.bed;
    if(k==='bed')return {plant:row?.[a.cell],position:cellPosition(a.bed,a.cell),label:bedName+' · '+(a.cell+1)+'번 칸',zone,covered};
    const p=live(ctx,'runners')?.gardens?.[r]?.[a.bed];
    if(!p||p.anchorCell!==a.cell||!['rooting','rooted'].includes(p.stage))return null;
    if(p.stage==='rooting'&&(p.motherCell!==a.cell||row?.[a.cell]?.cropId!=='strawberry'||row[a.cell].varietyId!==p.varietyId))return null;
    return {plant:p,cropId:'strawberry',growth:p.roots,position:runnerCupSite(a.bed,a.cell),label:bedName+' · 딸기 번식 화분',zone,covered};
  }
  if(k==='cover'){
    const row=live(ctx,'cover')?.gardens?.[r]?.[a.bed],species=row?.species;
    const grid=coverPlantGrid(species,a.tuft),position=coverPlantPosition(a.bed,species,a.tuft);
    if(!grid||!position)return null;
    const prefix='cover/'+r+'/'+a.bed,bedName=bedTitle(ctx.fieldSigns??ctx.extensions?.fieldSigns,r,a.bed);
    return {plant:row.stage==='stubble'?null:row,cropId:species,varietyId:'standard',plantIdentity:row.plantedRevision??null,
      readCover:()=>readCoverStand(row,ctx.farm.regions[r],a.tuft),growth:row.tufts?.[a.tuft]??row.growth,waterKey:prefix,zone:prefix,position,
      label:bedName+' · 풋거름 '+(grid.row+1)+'줄 '+(grid.col+1)+'번째 포기'};
  }
  if(k==='border'){
    const border=live(ctx,'borders'),plant=border?.gardens?.[r]?.[a.bed],prefix='border/'+r+'/'+a.bed;
    const bedName=bedTitle(ctx.fieldSigns??ctx.extensions?.fieldSigns,r,a.bed);
    return {plant,cropId:plant?.flowerId,varietyId:'standard',growth:plant?.crowns?.[a.crown]??plant?.growth,
      readPollination:water=>readBorderPollination(border,ctx.farm,r,a.bed,a.crown,water),
      waterKey:prefix,position:borderCrownPosition(a.bed,a.crown,plant?.flowerId),zone:prefix,covered:ctx.farm.regions[r].greenhouseBed===a.bed,
      label:bedName+' · 꽃 가장자리 '+(a.crown+1)+'번째 뿌리'};
  }
  if(k==='pot'){
    const plant=live(ctx,'potYard')?.gardens?.[r]?.find(p=>p.id===a.potId);
    if(!plant||!Number.isFinite(plant.x)||!Number.isFinite(plant.z))return null;
    return {plant,position:{x:plant.x,z:plant.z},exposure:potExposure(plant.x,plant.z).id,label:'토분 '+(a.potId+1),zone:'pots/'+r};
  }
  if(k==='tree'||k==='graft'){
    const trunk=live(ctx,'orchard')?.gardens?.[r]?.[i],plant=k==='graft'?live(ctx,'grafts')?.gardens?.[r]?.[i]:trunk;
    if(!trunk||!plant||plant.fruitId!==trunk.fruitId||(k==='graft'&&(trunk.maturity<1||plant.varietyId===trunk.varietyId)))return null;
    const {x,z}=careSitePosition(ctx,a);
    return {plant,waterStore:trunk,cropId:plant.fruitId,growth:k==='tree'?plant.maturity:plant.union,fruitProgress:plant.ripeness,
      plantIdentity:k==='graft'?plant.attachedAt:null,soilKey:'tree/'+r+'/'+i,position:{x,z},
      label:'과수원 '+(i+1)+'번 · '+(k==='tree'?'원줄기':'접가지'),zone:'orchard/'+r};
  }
  if(k==='rice'){
    const plant=live(ctx,'paddy')?.plots?.[i],plot=PADDY_PLOTS[i];
    const terrace='rice/'+r+'/'+i,pose=riceHillPose(i,a.hill);
    return {plant,cropId:'rice',growth:pose?plant?.hills?.[a.hill]??plant?.growth:plant?.growth,
      waterKey:terrace,waterField:'water',position:pose?{x:pose.x,z:pose.z}:{x:plot.x,z:plot.z},
      label:pose?plot.name+' · '+riceHillLabel(a.hill):plot.name,
      zone:pose?terrace:'paddy/'+r};
  }
  if(k==='island'||k==='mist'){
    const salt=k==='island',state=live(ctx,salt?'volcanicGarden':'mistGarden');
    if(!state?.visited)return null;
    const plant=state.plots?.[i],site=(salt?ISLAND_PITS:MIST_BEDS)[i];
    return {plant,cropId:salt?plant?.fruitId:plant?.cropId,growth:salt?plant?.maturity:plant?.growth,fruitProgress:salt?plant?.ripeness:null,
      covered:!salt&&plant?.shade===true,position:{x:site.x,z:site.z},label:site.name,zone:key};
  }
  if(k==='tray'){
    const box=live(ctx,'seedTrays')?.gardens?.[r];
    return {plant:box?.cells?.[i],waterStore:box,waterKey:'tray/'+r,indoor:true,position:{x:COTTAGE_TRAY.x+(i-1)*COTTAGE_TRAY.spacing,z:COTTAGE_TRAY.z},
      label:'창가 육묘상자 '+(i+1)+'번 칸',zone:'tray/'+r};
  }
  if(k==='hall'){
    const wing=live(ctx,'conservatory')?.wings?.[a.wing],plant=wing?.plots?.[i];
    return {plant,waterStore:wing,waterKey:'hall/'+r+'/'+a.wing,plantIdentity:plant?.plantedDay,indoor:true,habitat:a.wing,
      position:wingPoint(WINGS[a.wing],PLOT_X[i],PLOT_Z),label:WINGS[a.wing].name+' · '+(i+1)+'번 자리',zone:'hall/'+a.wing};
  }
  const box=live(ctx,'travelPlants')?.cases?.[r],plant=box?.plant;
  return {plant,waterStore:box,plantIdentity:plant?.id,growth:plant?.maturity,fruitProgress:plant?.ripeness,indoor:true,
    covered:box?.lid==='closed',position:{x:COTTAGE_CASE.x,z:COTTAGE_CASE.z},label:'여행 식물 유리상자',zone:key};
}

// Fixed soil beds persist after harvest. A movable pot or propagation cup
// contributes a location only while that container still occupies the site.
export function careSitePosition(ctx,value){
  const a=careAddress(value);if(!ctx?.farm||!a)return null;
  if(a.kind==='tree'||a.kind==='graft'){
    const [x,z]=ORCHARDS[a.regionId].spots[a.slot];return {x,z};
  }
  return details(ctx,a,careSiteKey(a))?.position??null;
}

// Resolve from the live model on every action. Water held by a rootstock,
// propagation tray or greenhouse wing has one owner even with multiple leaves.
export function resolveReadingPlant(ctx,key){
  if(!key.startsWith('carry/'))return resolveCareSite(ctx,key);
  const plant=key==='carry/transplant'?live(ctx,'transplant')?.held:key==='carry/travel'?live(ctx,'travelPlants')?.hand:
    key==='carry/scion'?live(ctx,'grafts')?.held:null;
  return plant?{cropId:plant.cropId??plant.fruitId,varietyId:plant.varietyId}:null;
}

export function resolveCareSite(ctx,value){
  const a=careAddress(value);
  if(!ctx?.farm||!a)return null;
  const key=careSiteKey(a),s=details(ctx,a,key),plant=s?.plant;
  if(!plant)return null;
  const cropId=s.cropId??plant.cropId,varietyId=s.varietyId??plant.varietyId,waterStore=s.waterStore??plant,waterField=s.waterField??'moisture';
  const species=careSpecies(cropId);
  if(!species||!own(species.varieties,varietyId))return null;
  const moisture=waterStore[waterField],growth=s.growth??plant.growth;
  if(!fraction(moisture)||!fraction(growth))return null;
  const soilKey=s.soilKey??key;
  return {...s,address:a,key,soilKey,waterKey:s.waterKey??soilKey,waterStore,waterField,cropId,varietyId,
    name:species.varieties[varietyId].name,speciesName:species.name,growth,moisture,habitat:s.habitat??a.regionId,
    gardenId:a.kind==='mist'?'meadow':a.kind==='island'?'coast':a.regionId,
    indoor:s.indoor===true,covered:s.covered===true,plantIdentity:s.plantIdentity??plant.carePlantId??null};
}
export function carePeers(ctx,value){
  const s=resolveCareSite(ctx,value);if(!s)return [];
  const a=s.address,base={kind:a.kind,regionId:a.regionId};
  let choices;
  if(a.kind==='bed'||a.kind==='runner'){
    choices=Array.from({length:6},(_,cell)=>({kind:'bed',regionId:a.regionId,bed:a.bed,cell}));
    const cup=live(ctx,'runners')?.gardens?.[a.regionId]?.[a.bed];
    if(cup?.anchorCell!=null)choices.push({kind:'runner',regionId:a.regionId,bed:a.bed,cell:cup.anchorCell});
  }else if(a.kind==='cover')return Array.from({length:coverPlantCount(s.cropId)},(_,tuft)=>({...a,tuft}));
  else if(a.kind==='border')return Array.from({length:BORDER_CROWNS},(_,crown)=>({...a,crown}));
  else if(a.kind==='pot')choices=Array.from({length:3},(_,potId)=>({...base,potId}));
  else if(a.kind==='rice'&&a.hill!=null)return Array.from({length:RICE_HILLS},(_,hill)=>({...a,hill}));
  else if(a.kind==='tree'||a.kind==='graft')choices=Array.from({length:siteSizes.tree},(_,slot)=>
    ['tree','graft'].map(kind=>({...base,slot,kind}))).flat();
  else if(['tray','hall','rice'].includes(a.kind))choices=Array.from({length:siteSizes[a.kind]},(_,slot)=>({...a,slot}));
  else choices=[a];
  return choices.filter(p=>resolveCareSite(ctx,p)?.zone===s.zone);
}

// The rice sluice is outside the flooded bed and sometimes more than three
// metres from its centre. A station identifies its actual targets, including
// a graft on the same trunk and several seedlings on a shelf.
export function careStationSites(ctx,scene){
  const station=scene?.place,regionId=ctx.farm.regionId;
  if(!station||scene.trail)return [];
  const {id}=station;
  let choices=[];
  if(scene.outdoorKind){
    const kind=scene.outdoorKind,slot=(kind==='island'?ISLAND_PITS:MIST_BEDS).findIndex(p=>p.id===id);
    if(slot>=0)choices=[{kind,regionId:kind,slot}];
  }else if(scene.building==='cottage'){
    if(id==='cottage-shelf')choices=[0,1,2].map(slot=>({kind:'tray',regionId,slot}));
    if(id==='cottage-case')choices=[{kind:'case',regionId}];
  }else if(scene.building==='conservatory'){
    const wing=id.slice(5);
    if(id.startsWith('hall-')&&own(WINGS,wing))choices=[0,1].map(slot=>({kind:'hall',regionId,wing,slot}));
  }else if(Number.isInteger(station.potId)){
    choices=[{kind:'pot',regionId,potId:station.potId}];
  }else if(Number.isInteger(station.paddyIndex)){
    choices=[{kind:'rice',regionId,slot:station.paddyIndex,hill:RICE_BANK_HILL}];
  }else if(id==='orchard'&&Number.isInteger(station.treeIndex)){
    choices=['tree','graft'].map(kind=>({kind,regionId,slot:station.treeIndex}));
  }
  return choices.map(a=>resolveCareSite(ctx,a)).filter(Boolean);
}

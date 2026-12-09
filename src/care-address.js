import {coverPlantCount,coverApproachCell} from './cover-layout.js';
import {BORDER_CROWNS} from './border-layout.js';
import {RICE_HILLS,PADDY_PLOTS} from './rice-paddy-layout.js';
import {REGIONS} from './garden-weather.js';
import {WINGS} from './conservatory-layout.js';

export const siteSizes={bed:6,runner:6,cover:coverPlantCount('clover'),border:BORDER_CROWNS,pot:3,tree:2,graft:2,rice:PADDY_PLOTS.length,mist:3,island:3,tray:3,hall:2,case:1};
// Each possible runner anchor can retain soil even after its cup is moved.
const perGarden=4*(siteSizes.bed+siteSizes.runner+siteSizes.cover+siteSizes.border)+siteSizes.pot+siteSizes.tree+siteSizes.graft+siteSizes.tray+siteSizes.case;
export const CARE_SITE_LIMIT=Object.keys(REGIONS).length*perGarden+siteSizes.rice*(1+RICE_HILLS)+siteSizes.mist+siteSizes.island+
  Object.keys(WINGS).length*siteSizes.hall;
const index=(v,n)=>Number.isInteger(v)&&v>=0&&v<n;
const numeric=s=>/^(?:0|[1-9]\d*)$/.test(s)?Number(s):NaN;
const own=(table,k)=>typeof k==='string'&&Object.hasOwn(table,k);

function fromKey(key){
  const [kind,regionId,...parts]=key.split('/');
  if(kind==='case')return parts.length===0?{kind,regionId}:null;
  if(kind==='bed'||kind==='runner')return parts.length===2?{kind,regionId,bed:numeric(parts[0]),cell:numeric(parts[1])}:null;
  if(kind==='cover')return parts.length===2?{kind,regionId,bed:numeric(parts[0]),tuft:numeric(parts[1])}:null;
  if(kind==='border')return parts.length===2?{kind,regionId,bed:numeric(parts[0]),crown:numeric(parts[1])}:null;
  if(kind==='hall')return parts.length===2?{kind,regionId,wing:parts[0],slot:numeric(parts[1])}:null;
  if(kind==='rice'&&parts.length===2)return {kind,regionId,slot:numeric(parts[0]),hill:numeric(parts[1])};
  if(parts.length!==1)return null;
  return kind==='pot'?{kind,regionId,potId:numeric(parts[0])}:{kind,regionId,slot:numeric(parts[0])};
}

// These addresses are the persistent addresses used by the cultivar notebook.
// A planting container and a leaf mesh can be replaced without moving a site.
export function careAddress(value){
  const a=typeof value==='string'?fromKey(value):value;
  if(!a||!own(siteSizes,a.kind))return null;
  const {kind,regionId}=a;
  if(kind==='mist'||kind==='island'){
    if(regionId!==kind)return null;
  }else if(!own(REGIONS,regionId))return null;
  if(kind==='rice'&&regionId!=='meadow'||kind==='hall'&&regionId!=='highland')return null;
  if(kind==='case')return {kind,regionId};
  if(kind==='bed'||kind==='runner'){
    return index(a.bed,4)&&index(a.cell,6)?{kind,regionId,bed:a.bed,cell:a.cell}:null;
  }
  if(kind==='cover')return index(a.bed,4)&&index(a.tuft,siteSizes.cover)?{kind,regionId,bed:a.bed,tuft:a.tuft}:null;
  if(kind==='border')return index(a.bed,4)&&index(a.crown,BORDER_CROWNS)?{kind,regionId,bed:a.bed,crown:a.crown}:null;
  if(kind==='pot')return index(a.potId,siteSizes.pot)?{kind,regionId,potId:a.potId}:null;
  if(!index(a.slot,siteSizes[kind]))return null;
  if(kind==='rice'&&Object.hasOwn(a,'hill'))return index(a.hill,RICE_HILLS)?{kind,regionId,slot:a.slot,hill:a.hill}:null;
  if(kind==='hall')return own(WINGS,a.wing)?{kind,regionId,wing:a.wing,slot:a.slot}:null;
  return {kind,regionId,slot:a.slot};
}
export function careSiteKey(value){
  const a=careAddress(value);
  if(!a)return null;
  const parts=[a.kind,a.regionId];
  if(a.kind==='bed'||a.kind==='runner')parts.push(a.bed,a.cell);
  else if(a.kind==='cover')parts.push(a.bed,a.tuft);
  else if(a.kind==='border')parts.push(a.bed,a.crown);
  else if(a.kind==='hall')parts.push(a.wing,a.slot);
  else if(a.kind==='pot')parts.push(a.potId);
  else if(a.kind!=='case')parts.push(a.slot);
  if(a.kind==='rice'&&a.hill!==undefined)parts.push(a.hill);
  return parts.join('/');
}

const fieldKeys=new Map();
export function coverFieldKey(key,species){
  if(typeof key!=='string'||!key.startsWith('cover/')||!coverPlantCount(species))return null;
  const id=key+'/'+species;
  if(fieldKeys.has(id))return fieldKeys.get(id);
  const a=careAddress(key);if(!a)return null;
  const cell=coverApproachCell(a.bed,species,a.tuft);if(cell===null)return null;
  const field='bed/'+a.regionId+'/'+a.bed+'/'+cell;fieldKeys.set(id,field);return field;
}

// Older saves have one treatment address per terrace. Individual hills share
// its water, and can inherit the last whole-terrace soil treatment.
const riceTerraces=new Set(PADDY_PLOTS.map((_,i)=>'rice/meadow/'+i));
export const isRiceTerraceKey=key=>riceTerraces.has(key);
export function riceParentKey(key){
  if(typeof key!=='string'||!key.startsWith('rice/meadow/'))return null;
  const at=key.lastIndexOf('/'),parent=key.slice(0,at);
  return isRiceTerraceKey(parent)&&/^\d+$/.test(key.slice(at+1))?parent:null;
}

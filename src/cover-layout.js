import {BEDS,cellPosition} from './navigation.js';
import {randomSource} from './random-source.js';

const seeds={clover:11,rye:29,buckwheat:41};
export const COVER_COLS=7;
const layouts=new Map();

export function coverPlantCount(species){
  return Object.hasOwn(seeds,species)?COVER_COLS*(species==='buckwheat'?3:4)-1:0;
}

// The front-left square carries the bed number. Numeric plant IDs stay
// consecutive while keyboard controls and geometry preserve that empty square.
export function coverPlantGrid(species,tuft){
  const count=coverPlantCount(species);
  if(!Number.isInteger(tuft)||tuft<0||tuft>=count)return null;
  const slot=tuft>=count+1-COVER_COLS?tuft+1:tuft;
  return {col:slot%COVER_COLS,row:Math.floor(slot/COVER_COLS)};
}

export function coverPlantPose(bed,species,tuft){
  if(!Number.isInteger(bed)||!BEDS[bed]||!coverPlantGrid(species,tuft))return null;
  const key=bed+'/'+species;
  if(!layouts.has(key)){
    const rows=species==='buckwheat'?3:4,random=randomSource(607+bed*139+seeds[species]);
    const arr=Array.from({length:coverPlantCount(species)},(_,i)=>{
      const {col,row}=coverPlantGrid(species,i);
      const x=-1.68+col*.525+(random()-.5)*.085,z=-.625+row*1.245/(rows-1)+(random()-.5)*.065;
      const scale=.86+.20*random(),yaw=random()*Math.PI*2,heightScale=scale*(.90+random()*.17);
      return Object.freeze({x,z,yaw,scale,heightScale,col,row});
    });
    layouts.set(key,arr);
  }
  return layouts.get(key)[tuft];
}

export function coverPlantPosition(bed,species,tuft){
  const p=coverPlantPose(bed,species,tuft);
  return p?{x:BEDS[bed][0]+p.x,z:BEDS[bed][1]+p.z}:null;
}

// The gardener stands at the nearest accessible side of the six planting cells.
export function coverApproachCell(bed,species,tuft){
  const p=coverPlantPosition(bed,species,tuft);
  if(!p)return null;
  let chosen=0,distance=Infinity;
  for(let cell=0;cell<6;cell++){
    const c=cellPosition(bed,cell),d=(p.x-c.x)**2+(p.z-c.z)**2;
    if(d<distance){chosen=cell;distance=d;}
  }
  return chosen;
}

import {validBedOffset} from './care-soil-position.js';

// The nine equal-area patches are centred on and around one vegetable plant.
// East is +x; south is +z. Their deviations always sum to zero, so this field
// neither creates water nor changes the existing surface or root reservoir.
const pitch=300,count=9;
export const BED_SURFACE_POINTS=Object.freeze(Array.from({length:count},(_,i)=>
  Object.freeze({x:(i%3-1)*pitch,z:(Math.floor(i/3)-1)*pitch})));
export function validWaterSpot(spot,key){
  return typeof key==='string'&&key.startsWith('bed/')&&spot!==null&&typeof spot==='object'&&!Array.isArray(spot)&&
    Object.keys(spot).length===3&&Object.hasOwn(spot,'key')&&Object.hasOwn(spot,'x')&&Object.hasOwn(spot,'z')&&
    spot.key===key&&validBedOffset({x:spot.x,z:spot.z});
}
export function validSurfaceZones(zones,mean){
  if(!Array.isArray(zones)||zones.length!==count||!Number.isFinite(mean))return false;
  let sum=0;
  for(const d of zones){
    if(!Number.isFinite(d)||mean+d< -1e-9||mean+d>1+1e-9)return false;
    sum+=d;
  }
  return Math.abs(sum)<1e-8;
}
function fit(zones,mean,decay=1){
  if(!zones)return;
  const lo=Math.min(...zones),hi=Math.max(...zones);
  const factor=Math.min(decay,lo<0?mean/-lo:1,hi>0?(1-mean)/hi:1);
  if(Math.max(-lo,hi)*factor>1e-8)return zones.map(d=>d*factor);
}
function assign(surface,zones){
  if(zones)surface.zones=zones;
  else delete surface.zones;
}
export const surfaceSpreadRemaining=age=>2**(-Math.max(0,age)/28);
export function spreadSurfaceZones(surface,saved,residual,age){
  // Horizontal redistribution and the same surface drying that affects the
  // mean gradually erase the pattern. Neither feeds the root flow a second time.
  if(saved.zones)assign(surface,fit(saved.zones,surface.level,residual*surfaceSpreadRemaining(age)));
}
export function setSurfaceLevel(surface,level){
  if(surface.zones)assign(surface,fit(surface.zones,level));
  surface.level=level;
}
export function sprinkleSurfaceLevel(surface,accepted,spot){
  const mean=surface.level+accepted;
  if(!spot||mean>=1){setSurfaceLevel(surface,mean);return;}
  const levels=BED_SURFACE_POINTS.map((_,i)=>surface.level+(surface.zones?.[i]??0));
  // Water falls around the rose. Saturated patches spill their remaining
  // share to the other patches according to the same distance weights.
  const weights=BED_SURFACE_POINTS.map(p=>Math.exp(-((p.x-spot.x)**2+(p.z-spot.z)**2)/(2*190**2)));
  let left=accepted*count;
  for(let round=0;round<count&&left>1e-12;round++){
    const total=weights.reduce((sum,w,i)=>sum+(levels[i]<1?w:0),0);
    if(!total)break;
    const supply=left;
    for(let i=0;i<count;i++){
      const added=Math.min(1-levels[i],supply*weights[i]/total);
      levels[i]+=added;left-=added;
    }
  }
  surface.level=mean;assign(surface,fit(levels.map(n=>n-mean),mean));
}
export function interpolateSurfaceZone(zones,offset){
  const x=Math.min(2,Math.max(0,1+offset.x/pitch)),z=Math.min(2,Math.max(0,1+offset.z/pitch));
  const i=Math.min(1,Math.floor(x)),j=Math.min(1,Math.floor(z)),u=x-i,v=z-j;
  const at=j*3+i;
  return (1-v)*((1-u)*zones[at]+u*zones[at+1])+v*((1-u)*zones[at+3]+u*zones[at+4]);
}

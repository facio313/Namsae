import {REGIONS} from './farm.js';

import {TRAIL_SPECS,trailSpec} from './trail-world-paths.js';

export const TRAILS=Object.values(TRAIL_SPECS);
export const trailBetween=trailSpec;

export function restoreTrail(raw,regionId) {
  if(raw?.from!==regionId || !trailBetween(raw.from,raw.to)) return null;
  const position=raw.position;
  if(!position || !['x','z','angle','yaw'].every(key=>Number.isFinite(position[key]))) return null;
  if(Math.abs(position.x)>45 || Math.abs(position.z)>45) return null;
  const restored={x:position.x,z:position.z,angle:position.angle,yaw:position.yaw};
  for(const key of ['pitch','distance'])if(Number.isFinite(position[key]))restored[key]=position[key];
  return {from:raw.from,to:raw.to,position:restored};
}

export function trailProgress(points,position) {
  let best=Infinity,progress=0,total=0,segment=0,projected={x:position.x,z:position.z};
  for(let i=1;i<points.length;i++) {
    const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
    if(length===0) continue;
    const t=Math.max(0,Math.min(1,((position.x-a.x)*dx+(position.z-a.z)*dz)/(length*length)));
    const x=a.x+t*dx,z=a.z+t*dz,offset=(position.x-x)**2+(position.z-z)**2;
    if(offset<best) {
      best=offset;progress=total+t*length;segment=i-1;projected={x,z};
    }
    total+=length;
  }
  return {total,progress,remaining:Math.max(0,total-progress),segment,projected};
}

export function trailDirections(from) {
  return TRAILS.filter(t=>t.regions.includes(from)).map(t=>{
    const to=t.regions.find(id=>id!==from);
    return {...t,to,destination:REGIONS[to]};
  });
}

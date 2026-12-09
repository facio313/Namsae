export const HOME=[-8.3,-4.5],COTTAGE_YAW=.32;
export const cottageFloor=region=>region==='meadow'?1.12:region==='highland'?.76:.36;
export const COTTAGE_AISLE_X=-5.65;
export const door=-.92,stairStart=1.77,tread=.284,stairWidth=1.42;
const cs=Math.cos(COTTAGE_YAW),sn=Math.sin(COTTAGE_YAW);

export function stairDimensions(region){
  const floor=cottageFloor(region)+.01,landing=floor+.425;
  const count=Math.ceil(landing/.177),rise=landing/count;
  return {floor,landing,count,rise};
}
export function cottagePoint(x,z){return [HOME[0]+x*cs+z*sn,HOME[1]-x*sn+z*cs];}

// From the west aisle, the path passes the free end of the wattle fence and
// meets the lowest tread face-on. Each climate has a different number of steps.
export function cottageApproach(region){
  const end=stairStart+stairDimensions(region).count*tread;
  return [[COTTAGE_AISLE_X,1.9],[-5.76,1.32],[-6.04,.87],[-6.50,.62],
    cottagePoint(door+.57,end+.81),cottagePoint(door+.13,end+.58),cottagePoint(door,end+.22)];
}

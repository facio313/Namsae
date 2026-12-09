export const MIST_PLANTING_SITES=[[-.86,-.18],[0,.24],[.87,-.14]];

// Two shallow depressions collect water on the forest's planting terrace.
// Both the visible silts and the standing water use this same height field.
export const basins=[[-.87,.58,.54,.28],[.68,-.47,.63,.24]];
export function mistBasinDepth(x,z){
  let depth=0;
  for(const [cx,cz,rx,rz] of basins){
    const r=((x-cx)/rx)**2+((z-cz)/rz)**2;
    depth=Math.max(depth,Math.max(0,1-r)**1.55);
  }
  return depth;
}
function earthY(x,z){
  return .012+.009*Math.sin(x*5.2+z*.34)+.004*Math.cos(z*4.2-x)-.066*mistBasinDepth(x,z);
}

// A hand-set root settles into a small level patch of mud. The plateau
// covers the surrounding jittered triangles, so a 2 cm shoot actually
// breaks through the same surface that supports its older petioles.
export function mistSoilHeight(x,z){
  const y=earthY(x,z);
  for(const [px,pz] of MIST_PLANTING_SITES){
    const d=Math.hypot(x-px,z-pz);
    if(d>.33)continue;
    const t=Math.max(0,Math.min(1,(d-.225)/.105)),blend=t*t*(3-2*t);
    return earthY(px,pz)*(1-blend)+y*blend;
  }
  return y;
}

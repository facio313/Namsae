// The three beds turn towards the central path; local +Z is the visitor side.
export const PLOT_X=[-.79,.79],PLOT_Z=.35;
export const WINGS={
  meadow:{id:'meadow',name:'샘가 화단',x:-3.82,z:-.29,angle:.82,soil:.384,accent:'#79937b'},
  coast:{id:'coast',name:'모래 화단',x:3.82,z:1.51,angle:-1.08,soil:.326,accent:'#a8875f'},
  highland:{id:'highland',name:'돌담 화단',x:.88,z:-3.61,angle:-.18,soil:.618,accent:'#80829b'}
};
export const HALL_SPAWN={x:-.20,z:3.54,angle:Math.PI,yaw:.16,pitch:.49,distance:11.7};
export function wingPoint(wing,x,z){
  const sin=Math.sin(wing.angle),cos=Math.cos(wing.angle);
  return {x:wing.x+cos*x+sin*z,z:wing.z-sin*x+cos*z};
}
export const HALL_STATIONS=[
  {id:'hall-door',name:'돌문으로 나가기',x:0,z:5.06},
  ...Object.values(WINGS).map(w=>({id:'hall-'+w.id,name:w.name+' 살펴보기',regionId:w.id,wing:w.id,...wingPoint(w,0,1.74)}))
];
export function hallCanWalk(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>6.22||Math.abs(z)>5.18)return false;
  return !Object.values(WINGS).some(w=>{
    const dx=x-w.x,dz=z-w.z,cos=Math.cos(w.angle),sin=Math.sin(w.angle);
    const u=dx*cos-dz*sin,v=dx*sin+dz*cos;
    return Math.abs(u)<2.20&&v>-1.40&&v<1.49;
  });
}
export function nearestHallStation(x,z){
  if(!hallCanWalk(x,z))return null;
  let best=1.20,station=null;
  for(const s of HALL_STATIONS){
    const d=Math.hypot(x-s.x,z-s.z);if(d<best){station=s;best=d;}
  }
  return station;
}

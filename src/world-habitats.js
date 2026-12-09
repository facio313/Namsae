import { clamp, smooth } from './world-geometry.js';

// Trails, ground profiles and walkable shorelines share these coordinates with the atlas.
export const HABITATS={
  meadow:{
    id:'springNursery',cx:-17.30,cz:7.40,rx:5.20,rz:4.18,
    pin:{x:-16.75,z:8.40},
    pool:{x:-2.65,z:-1.28,rx:1.38,rz:1.05,y:.59},
    trail:[[-6,1.9],[-5.70,1.36],[-5.69,.88],[-6.55,.74],[-7.74,1.64],[-8.52,2.17],[-10.36,4.13],[-12.38,5.73],[-14.29,7.32],[-16.75,8.40]],
  },
  coast:{
    id:'tidePool',cx:-14.25,cz:-17.55,rx:5.15,rz:3.85,
    pin:{x:-13.40,z:-16.45},
    pool:{x:-2.48,z:-1.18,rx:1.63,rz:1.23,y:-.24},
    trail:[[3.1,-13.2],[.34,-14.18],[-2.81,-14.04],[-5.38,-14.39],[-8.07,-15.36],[-9.95,-16.04],[-11.56,-16.14],[-13.4,-16.45]],
  },
  highland:{
    id:'alpineTerrace',cx:16.8,cz:7.55,rx:5.2,rz:4.64,
    pin:{x:16.6,z:7.10},
    trail:[[15.9,-3.7],[18.85,-2.62],[20.28,-.30],[21.08,2.28],[20.74,4.47],[21.11,6.38],[20.56,7.02],[18.65,7.14],[16.6,7.10]],
  },
};

// Local coordinates at the meadow nursery. +u goes down the flight; +w follows a tread.
export const NURSERY_STAIR={x:.70,z:.97,dx:-.8,dz:-.6,run:1.75,width:1.20,count:5};
export function nurseryStairPoint(u,w=0){
  const q=NURSERY_STAIR;return {x:q.x+q.dx*u+q.dz*w,z:q.z+q.dz*u-q.dx*w};
}
export function nurseryTreadY(i){return .746-.091*i;}
function nurseryStepHeight(x,z,base){
  const q=NURSERY_STAIR,xx=x-q.x,zz=z-q.z;
  const u=q.dx*xx+q.dz*zz,w=q.dz*xx-q.dx*zz;
  if(u<-.35||u>q.run+.68||Math.abs(w)>1.07)return base;
  const i=Math.max(0,Math.min(q.count-1,Math.floor(u/(q.run/q.count))));
  const mix=smooth(-.35,-.03,u)*(1-smooth(q.run+.045,q.run+.68,u))*(1-smooth(q.width*.52,1.07,Math.abs(w)));
  return base+(nurseryTreadY(i)-base)*mix;
}

export function siteRadius(site,x,z) {
  return Math.hypot((x-site.cx)/site.rx,(z-site.cz)/site.rz);
}
export function poolRadius(site,x,z) {
  const p=site.pool;
  if(!p)return Infinity;
  const u=(x-site.cx-p.x)/p.rx,v=(z-site.cz-p.z)/p.rz;
  const angle=Math.atan2(v,u);
  return Math.hypot(u,v)*(1+.061*Math.cos(3*angle-.42)+.039*Math.sin(5*angle+.18));
}
export function habitatWater(region,x,z) {
  const site=HABITATS[region],pool=site?.pool;
  if(!pool)return false;
  // The shoreline modifier in poolRadius is at least 0.90. Outside the
  // enclosing ellipse even its deepest indentation cannot reach 0.86.
  if(Math.abs(x-site.cx-pool.x)>pool.rx||Math.abs(z-site.cz-pool.z)>pool.rz)return false;
  return poolRadius(site,x,z)<.86;
}
export function habitatHeight(region,x,z,base) {
  const site=HABITATS[region];
  const u=x-site.cx,v=z-site.cz;
  if(Math.abs(u)>site.rx*1.45 || Math.abs(v)>site.rz*1.45)return base;
  const dist=siteRadius(site,x,z),weight=1-smooth(.84,1.36,dist);
  if(weight<=0)return base;
  let pad;
  if(region==='highland') {
    // Three cultivation benches descend with the slope. Their stair openings span these transitions.
    pad=2.34+.69*(1-smooth(-1.85,-.64,v))-.22*smooth(1.53,2.51,v);
  } else {
    const radius=poolRadius(site,x,z);
    pad=region==='meadow'?.70-.047*u-.014*v:.072+.031*v+.013*u;
    pad-=(region==='meadow'?.57:.83)*(1-smooth(.55,1.09,radius));
  }
  const ground=base+(pad-base)*weight;
  return region==='meadow'?nurseryStepHeight(u,v,ground):ground;
}
export function siteOpen(region,x,z) {
  const s=HABITATS[region];
  if(Math.abs(x-s.cx)>s.rx*1.45 || Math.abs(z-s.cz)>s.rz*1.45)return false;
  return siteRadius(s,x,z)<1.33;
}
export function branchDistance(region,x,z) {
  if(!region)return Infinity;
  const trail=HABITATS[region].trail;
  let best=Infinity;
  for(let i=1;i<trail.length;i++){
    const [ax,az]=trail[i-1],[bx,bz]=trail[i],dx=bx-ax,dz=bz-az;
    const t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz));
    const px=x-ax-t*dx,pz=z-az-t*dz;
    best=Math.min(best,px*px+pz*pz);
  }
  return Math.sqrt(best);
}

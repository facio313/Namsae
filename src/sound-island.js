import {ISLAND_PITS,ISLAND_SEA,islandGround,islandOnDock,islandPathDistance} from './island-layout.js';

const clamp=x=>Math.max(0,Math.min(1,x));
let coast;
function shoreline(){
  if(coast)return coast;
  // Sample the edge at the same sea height and angular spacing as the island
  // mesh. Build it only when the listener first arrives with audio enabled.
  const points=[];
  for(let i=0;i<146;i++){
    const a=i*2*Math.PI/146,dx=Math.cos(a),dz=Math.sin(a);
    let land=8,sea=36;
    for(let k=0;k<15;k++){
      const r=(land+sea)*.5;
      if(islandGround(dx*r,dz*r)>ISLAND_SEA)land=r;else sea=r;
    }
    const edge=(land+sea)*.5;points.push({x:dx*edge,z:dz*edge});
  }
  coast=points;return coast;
}

function nearestSurf(x,z){
  const ring=shoreline();let best=Infinity,dx=0,dz=0;
  for(let i=0,last=ring.length-1;i<ring.length;last=i++){
    const a=ring[last],b=ring[i],vx=b.x-a.x,vz=b.z-a.z;
    const segment=clamp(((x-a.x)*vx+(z-a.z)*vz)/(vx*vx+vz*vz));
    const sx=a.x+segment*vx-x,sz=a.z+segment*vz-z,d2=sx*sx+sz*sz;
    if(d2<best){best=d2;dx=sx;dz=sz;}
  }
  return {dx,dz,distance:Math.sqrt(best)};
}

export function islandLandscape(x,z,pan,ambient,seconds) {
  const edge=nearestSurf(x,z),sea=clamp(1-edge.distance/23)**1.5;
  const ridge=clamp((islandGround(x,z)-.55)/3.9);
  let shelter=0;
  for(const p of ISLAND_PITS)shelter=Math.max(shelter,clamp(1-Math.max(0,Math.hypot(x-p.x,z-p.z)-p.r)/3.2));
  const gust=ambient.gust,rough=ambient.rain?1.29:ambient.mist?.78:1;
  const swell=(.5+.5*Math.sin(seconds*.78-(x+edge.dx)*.078-(z+edge.dz)*.09+.38*Math.sin(seconds*.20)))**1.67;
  const wind=(.15+.16*ridge+.04*sea)*(1-shelter*.37)*(.66+gust*.60)*rough;
  const surface=islandOnDock(x,z)?'wood':edge.distance<4?'sand':ridge>.60?'stone':islandPathDistance(x,z)<1?'earth':'stone';
  return {...ambient,island:true,indoor:false,region:'volcanic',surface,bridgeStyle:islandOnDock(x,z)?'pier':undefined,
    paddy:null,brook:0,stream:0,brookPan:0,sea,
    seaPan:pan(edge.dx,edge.dz)*(.24+1.34*sea),surf:(.022+sea*.36)*(.35+.86*swell)*rough,
    surfHz:625+(sea*.70+swell*.30)*2280*rough,
    wind,windHz:(720+ridge*660+sea*160)*(1+.45*gust)*(ambient.mist?.71:1),
    windPan:pan(1,-.56)*(.58+.52*ridge),insectActivity:0};
}

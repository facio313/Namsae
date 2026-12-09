import {Vector3} from 'three';
import {seeded,TAU} from './world-geometry.js';

// Coppice stems meet at the root collar. Each secondary branch and leaf shoot
// starts at a measured point along a growing cane, including its winter wood.
export function shrubCane(canopy,x,y,z,scale,angle,reach,height,index,tones,coastal){
  if(!canopy)return;
  const r=seeded(Math.round((x+57)*3151+(z+73)*2129+index*773)),dx=Math.cos(angle),dz=Math.sin(angle);
  const root=[x+.046*scale*dx,y-.026*scale,z+.046*scale*dz],bow=(r()-.5)*.19*scale;
  const length=Math.max(reach,index===0?.26*scale:0),top=height*(index===0?1.54:1.19);
  const tip=[root[0]+dx*length,root[1]+top,root[2]+dz*length];
  const cane=canopy.boles.add([root,
    [root[0]+dx*length*.20-dz*bow*.51,root[1]+top*.34,root[2]+dz*length*.20+dx*bow*.51],
    [root[0]+dx*length*.61-dz*bow,root[1]+top*.76,root[2]+dz*length*.61+dx*bow],tip],
    [.015,.012,.0063,.0019].map(v=>v*scale),'#756b50',5,5);
  const point=new Vector3(),n=index===0?4:3;
  const tile=coastal?2:0,kind=coastal?'laurel':'shrub';
  function shoot(root,az,length,rise,width,light){
    const hx=Math.cos(az),hz=Math.sin(az);
    canopy.sprigs.branch(root,[hx*length,rise,hz*length],[-hz*width,width*(r()-.45)*.60,hx*width],
      [hx*.28,.92,hz*.28],tones[Math.max(0,light-1)],tones[light],tile,coastal,kind);
  }
  for(let j=0;j<n;j++){
    const u=.26+.65*(j+.27*r())/n,origin=cane.getPoint(u,point).toArray(),hand=(j+index)%2?1:-1;
    const az=angle+hand*(.68+.67*r()),hx=Math.cos(az),hz=Math.sin(az);
    const len=scale*(.18+.16*r())*(1.-.19*u),rise=scale*(.06+.15*r());
    const distal=[origin[0]+hx*len,origin[1]+rise,origin[2]+hz*len];
    const secondary=canopy.boles.add([origin,[origin[0]+hx*len*.49,origin[1]+rise*.60+.021*scale,origin[2]+hz*len*.49],distal],
      [.0061,.0039,.0012].map(v=>v*scale),'#776e52',3,4);
    const pair=2+(j%2);
    for(let k=0;k<pair;k++){
      const seat=secondary.getPoint(.24+.70*k/(pair-1),point).toArray(),dir=az+(k%2?-.74:.68)+.26*(r()-.5);
      const bladeRun=scale*(.19+.12*r());
      shoot(seat,dir,bladeRun,scale*(.012+.13*r()),bladeRun*(.38+.19*r()),Math.min(tones.length-1,1+Math.floor((.45*u+.55*r())*(tones.length-1))));
    }
    shoot(distal,az+.20*(r()-.5),scale*(.15+.076*r()),scale*.037,scale*.081,Math.min(tones.length-1,2));
  }
  shoot(tip,angle+Math.cos(index*TAU/5)*.38,scale*(.13+.09*r()),scale*(.042+.09*r()),scale*.071,tones.length-1);
}

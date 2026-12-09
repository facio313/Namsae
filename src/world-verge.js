import { TAU, pick, seeded } from './world-geometry.js';
import {vergeFerns} from './verge-ferns.js';
import {woodlandFloor} from './woodland-floor.js';
import {woodlandLeafFall} from './leaf-litter.js';
import {orchardFootprint} from './orchard-models-layout.js';
import {ricePlotAt} from './rice-paddy-layout.js';
import {inRainGarden} from './rain-garden-layout.js';
import {yardEdge} from './pot-yard-layout.js';
import { farmZone, landmarkClearing, onBridge, pathDistance, riverWidth, riverZ } from './world-terrain.js';

export function addVerge(group,s,region,seed,trees,ground,blooms,walkSurface=ground,shoots=[]) {
  const r=seeded(seed), ferns=vergeFerns(group);
  const flowers=region==='highland'?['#bac2e3','#a596c8','#d6c5da']:region==='coast'?['#d99caf','#e6bac5','#dda9be']:['#f5d9a5','#f4c46c','#efe4bc','#dfae92'];
  const borders=[[-5.65,-2.5],[-4.8,-2.59],[-3.9,-2.59],[2.3,-2.72],[3.0,-2.76],[4.8,-2.79],[6.65,4.8],[6.65,5.35],[-6.6,1.4],[-6.55,2.2],[-6.5,3.1],[6.42,-.8],[-6.85,-3.91],[-9.06,-1.61]];
  for(const [x,z] of borders){
    for(let i=0;i<3;i++){
      const xx=x+(r()-.5)*.56,zz=z+(r()-.5)*.47;
      const scale=.37+r()*.25,count=5+Math.floor(5*r());
      for(let j=0;j<count;j++){
        const a=r()*TAU,rad=r()*scale*.34,h=scale*(.46+r()*.40),bx=xx+Math.cos(a)*rad,bz=zz+Math.sin(a)*rad;
        const lean=r(),variant=r(),turn=r(),tint=pick(flowers,r);
        const species=region==='highland'?'bell':region==='coast'?'campion':tint===flowers[1]?'buttercup':'daisy';
        blooms.add(bx,ground(bx,bz),bz,h,a+turn+lean*.32,species,variant);
      }
    }
  }
  let understory;
  if(region==='meadow'){
    const bank=(x,z)=>Math.abs(z-riverZ(x))-riverWidth(x);
    const open=(x,z)=>!onBridge(x,z)&&!farmZone(x,z)&&bank(x,z)>.50&&!landmarkClearing(region,x,z)&&
      !(region==='meadow'&&inRainGarden(x,z,.18))&&!orchardFootprint(region,x,z)&&!ricePlotAt(x,z,.20)&&yardEdge(x,z)>.09&&pathDistance(x,z,region)>.70;
    understory=woodlandFloor(group,trees,ground,open,bank,seed+201);
  }
  for(const t of trees) {
    if(Math.hypot(t.x,t.z)>20)continue;
    for(let i=0;i<5;i++){
      const a=TAU*r(),rad=t.r+.21+r()*1.43,xx=t.x+Math.cos(a)*rad,zz=t.z+Math.sin(a)*rad;
      if(onBridge(xx,zz) || farmZone(xx,zz) || landmarkClearing(region,xx,zz) || Math.abs(zz-riverZ(xx))<riverWidth(xx)+.53 || pathDistance(xx,zz,region)<.78)continue;
      const y=ground(xx,zz);
      if(i<3){if(region!=='meadow')ferns.add(xx,y,zz,.37+r()*.36);}
      else if(i===3 && r()<.76) {
        for(let j=0;j<3;j++){
          const px=xx+(r()-.5)*.4,pz=zz+(r()-.5)*.35,py=ground(px,pz),h=.12+r()*.10;
          s.part('limb',px,py+h*.5,pz,.031,h,.027,'#c1b58a',0,0,.09);
          s.part('rock',px+.016,py+h,pz,h*.72,h*.33,h*.67,pick(['#c58e60','#bc8061','#a67b54'],r),.13*r(),r()*TAU);
        }
      }
    }
  }
  const frameFerns=ferns.finish();
  const usable=(x,z)=>!farmZone(x,z)&&!onBridge(x,z)&&!landmarkClearing(region,x,z)&&
    Math.abs(z-riverZ(x))>riverWidth(x)+.55&&ground(x,z)>-.67;
  const litter=woodlandLeafFall(group,trees,walkSurface,usable,seed+379,shoots);
  return {understory,litter,frameFerns};
}

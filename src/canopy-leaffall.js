import {Euler,Quaternion,Vector3} from 'three';
import {seeded} from './world-geometry.js';

const deciduous=new Set(['oak','birch','willow']);
const tau=2*Math.PI;
export const airborneCapacity=32;

// Launch from a real terminal shoot. Keep a settled leaf where it landed
// until its patch is out of sight and sufficiently far from the gardener.
export function canopyLeaffall(shoots,ground,usable,makeLeaf,land,seed){
  const r=seeded(seed),active=[],chosen=[],tiles=new Map(),cell=6;
  for(const shoot of shoots){
    if(!deciduous.has(shoot.kind)||shoot.choice>.17||Math.abs(shoot.x)>28||Math.abs(shoot.z)>28)continue;
    const t=.68+.24*r(),x=shoot.root[0]+shoot.axis[0]*t,y=shoot.root[1]+shoot.axis[1]*t,z=shoot.root[2]+shoot.axis[2]*t;
    const id=Math.floor(x/cell)*1024+Math.floor(z/cell);let bin=tiles.get(id);
    if(bin?.length>=22)continue;
    const clearance=y-ground(x,z);
    if(clearance<1.13||clearance>8.8||!usable(x,z))continue;
    if(!bin)tiles.set(id,bin=[]);
    const s={x,y,z,kind:shoot.kind,last:-Infinity};bin.push(s);
  }
  const loc=new Vector3(),scale=new Vector3(),spin=new Euler(0,0,0,'YXZ'),rotation=new Quaternion();
  let waiting=1.35,season='spring',light=false,revision=0;
  function setSeason(next){
    if(next!==season){season=next;active.length=0;waiting=1.35;revision++;}
  }
  function spawn(eye,now,wet){
    if(active.length>=(light?14:airborneCapacity)){
      const distant=active.findIndex(s=>s.resting&&Math.hypot(s.x-eye.x,s.z-eye.z)>15);
      if(distant<0)return;
      active.splice(distant,1);
    }
    chosen.length=0;
    for(let i=Math.floor((eye.x-8)/cell);i<=Math.floor((eye.x+8)/cell);i++)
      for(let j=Math.floor((eye.z-8)/cell);j<=Math.floor((eye.z+8)/cell);j++)
        for(const source of tiles.get(i*1024+j)??[]){
          const delta=(source.x-eye.x)**2+(source.z-eye.z)**2;
          if(delta<70&&now-source.last>26)chosen.push(source);
        }
    if(!chosen.length)return;
    const start=chosen[Math.floor(r()*chosen.length)];start.last=now;
    const heading=r()*tau,s=makeLeaf(start.x,start.z,start.kind,heading,.18+.76*r(),.84+.28*r());
    Object.assign(s,{y:start.y,resting:false,age:0,phase:r()*tau,wind:.72+r()*.48,drop:.57+r()*.46+wet*.22,fall:0,heading,settledAt:-Infinity});
    active.push(s);revision++;
  }
  function tick(dt,now,conditions,eye,reduced=false){
    if(!tiles.size||!eye)return;
    setSeason(conditions?.seasonId??season);
    if(season!=='autumn')return;
    if(reduced){
      for(let i=active.length-1;i>=0;i--)if(!active[i].resting){active.splice(i,1);revision++;}
      return;
    }
    const wet=conditions?.wetness??0,wind=conditions?.weatherId==='wind'?1:.51;
    waiting-=dt;
    if(waiting<=0){
      waiting=(light?2.7:1.65)+r()*2.7+wet*.46;
      if((conditions?.snowCover??0)<.42)spawn(eye,now,wet);
    }
    for(let i=active.length-1;i>=0;i--){
      const s=active[i];if(s.resting)continue;
      s.age+=dt;const flutter=s.age*(3.04+s.seed*1.77)+s.phase;
      s.fall+=(s.drop*(1.+.32*Math.sin(flutter*.86))-s.fall)*Math.min(1,dt*3.1);
      const side=Math.cos(flutter)*(.28+.18*s.seed)*(1.-.61*wet);
      const outward=Math.sin(s.heading)*side,across=Math.cos(s.heading)*side;
      s.x+=dt*(.24*wind*s.wind+outward);s.z+=dt*(-.12*wind*s.wind+across);
      s.y-=s.fall*dt;
      const floor=ground(s.x,s.z),gap=s.y-floor;
      if(gap<.008){
        if(!usable(s.x,s.z)){active.splice(i,1);revision++;continue;}
        s.resting=true;s.settledAt=now;s.angle=s.heading+s.age*(.46+.67*s.seed);land(s);revision++;continue;
      }
      const ease=Math.min(1,gap/.18),weight=.39+.61*(1.-wet*.50);
      spin.set((.23+.39*Math.cos(flutter))*ease,s.heading+s.age*(.46+.67*s.seed),Math.sin(flutter)*.95*ease*weight,'YXZ');
      rotation.setFromEuler(spin);loc.set(s.x,s.y,s.z);scale.set(s.width,s.length,s.length);
      s.pose.compose(loc,rotation,scale);revision++;
    }
  }
  return {active,tick,setSeason,setLight(on){light=on;},get revision(){return revision;}};
}

import {Color,InstancedMesh,Matrix4} from 'three';

import {soilCoreDepth} from './care-lens-anchors.js';
import {coreMoisture,localSurfaceMoisture} from './plant-care-water.js';
import {metricValue} from './care-lens-specimen.js';

const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const rootsOf=entry=>(entry.layers?.find(l=>l.id==='root')?.depth[1]??15)/(entry.layers?.at(-1)?.depth[1]??24);

// Dark capillary tracks follow the same rough surface as the roots and
// minerals. Their advance follows water actually still in transit. A frozen
// farm clock permits a trickle to glint without extending the measured front.
export function soilFlowProfile(entry){
  const pending=entry.infiltration?.pending??0,duration=entry.infiltration?.duration??0;
  if(!(pending>0&&duration>0)||entry.site.kind==='rice')return null;
  const elapsed=clamp(1-duration/Math.max(duration,entry.soil?.surface?.duration??duration));
  return {front:clamp(.058+rootsOf(entry)*elapsed,.045,.93),strength:clamp(.25+pending/34,.25,.96),
    speed:clamp(pending/duration*.85,.13,1.05)};
}
export function createCoreFlow(parent,face,assets,place,seed){
  const vertices=face.geometry.attributes.position,tints=face.geometry.attributes.color;
  const m=new Matrix4(),tint=new Color('#a79f80'),lanes=assets.light?2:3;
  const base=tints.array.slice();
  let glints=null,profile=null,clock=0,last='';
  const channel=(i,d)=>-.62+1.12*(i+.17)/lanes+.075*Math.sin(d*15+seed+i*2.7)+.037*Math.sin(d*35+i*1.6);
  function shade(next,surface,root){
    const data=tints.array;
    for(let j=0;j<vertices.count;j++){
      const dep=soilCoreDepth(vertices.getY(j)),x=vertices.getX(j)/.225;
      const brightness=1.25-.64*coreMoisture(surface,root,dep);
      let wet=0;
      if(next&&dep<next.front+.045){
        const end=clamp((next.front+.045-dep)/.10),film=.14*clamp(1-dep/Math.max(.02,next.front));
        for(let i=0;i<lanes;i++){
          const width=.035+.055*next.strength+.013*Math.sin(dep*29+i*2);
          wet=Math.max(wet,clamp(1-Math.abs(x-channel(i,dep))/width));
        }
        wet=(wet*.28+film)*end*next.strength;
      }
      data[j*3]=base[j*3]*brightness*(1-wet);
      data[j*3+1]=base[j*3+1]*brightness*(1-wet*1.06);
      data[j*3+2]=base[j*3+2]*brightness*(1-wet*.86);
    }
    tints.needsUpdate=true;
  }
  function sync(entry){
    const next=soilFlowProfile(entry);
    const root=metricValue(entry.metrics,'moisture',50)/100;
    const surface=(localSurfaceMoisture(entry.careRow,entry.coreOffsetMm)??metricValue(entry.metrics,'surfaceMoisture',root*100))/100;
    const sig=[Math.round(surface*1000),Math.round(root*1000),
      next?Math.round(next.front*85):0,next?Math.round(next.strength*48):0].join('/');
    if(sig!==last){shade(next,surface,root);last=sig;}
    profile=next;
    if(!next){if(glints)glints.visible=false;return;}
    if(!glints){
      glints=new InstancedMesh(assets.geo.bead,assets.mat.water,lanes*2);glints.name='현재 스미는 물의 흙 틈';glints.frustumCulled=false;
      for(let i=0;i<glints.count;i++)glints.setColorAt(i,tint);
      parent.add(glints);
    }
    glints.visible=true;tick(0,true);
  }
  function tick(dt,still){
    if(!profile)return;
    if(!still)clock+=dt*profile.speed*.73;
    for(let j=0;j<glints.count;j++){
      const i=j%lanes,phase=(clock+j*.377+.13)%1,dep=Math.max(.008,profile.front*phase);
      const at=place(channel(i,dep),1-dep,.0025),r=(.0017+.0037*profile.strength)*(.63+.37*Math.sin(phase*Math.PI));
      m.makeScale(r,r*(1.2+.63*profile.speed),r*.40).setPosition(at);
      glints.setMatrixAt(j,m);
    }
    glints.instanceMatrix.needsUpdate=true;
  }
  return {sync,tick};
}

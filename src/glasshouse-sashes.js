import {DynamicDrawUsage} from 'three';
import {point} from './model-form.js';

// The two lower lights lift on separate tracks and nest behind the top light.
// Only their vertex ranges move. The whole house still uses its original
// combined glass and metal meshes, including for close-up camera clearance.
export function makeWorkSashes({sill,eave,pane,vertices,bar,frame}){
  const windows=[],moving=new Set();
  const height=(eave-sill)/3;
  let metal,glass,metalRest,glassRest;

  function add(axis,plane,low,high,tint){
    const s={axis,plane,low,high,sections:[],amount:0,hold:0};
    const sign=Math.sign(plane),a=low+.017,b=high-.017;
    const at=(u,y,offset)=>axis==='z'?point(u,y,plane+sign*offset):point(plane+sign*offset,y,u);
    for(let tier=0;tier<3;tier++){
      const lo=sill+height*tier+.010,hi=sill+height*(tier+1)-.010,offset=(2-tier)*.009;
      const glassStart=vertices.length/3,metalStart=frame.positions.length/3;
      pane(at(a,lo,offset),at(b,lo,offset),at(b,hi,offset),at(a,hi,offset),tint);
      for(const u of [a,b])bar(at(u,lo,offset),at(u,hi,offset),.019,'#799084');
      if(tier===0){
        // A recessed brass finger lift stays close to the stile and travels with the glass.
        const u=a+.10;
        bar(at(u-.040,hi-.042,offset+.010),at(u+.040,hi-.042,offset+.010),.012,'#bfa574');
        for(const end of [u-.040,u+.040])bar(at(end,hi-.042,offset+.010),at(end,hi-.066,offset),.010,'#98845d');
      }
      if(tier<2)s.sections.push({lift:height*(2-tier),glassStart,glassEnd:vertices.length/3,metalStart,metalEnd:frame.positions.length/3});
    }
    windows.push(s);
  }

  function bind(glassGeometry,metalGeometry){
    glass=glassGeometry.attributes.position;metal=metalGeometry.attributes.position;
    glass.setUsage(DynamicDrawUsage);metal.setUsage(DynamicDrawUsage);
    glassRest=glass.array.slice();metalRest=metal.array.slice();
  }

  function lift(s){
    const u=s.amount*s.amount*(3-2*s.amount);
    for(const part of s.sections){
      const dy=part.lift*u;
      for(let i=part.glassStart;i<part.glassEnd;i++)glass.array[3*i+1]=glassRest[3*i+1]+dy;
      for(let i=part.metalStart;i<part.metalEnd;i++)metal.array[3*i+1]=metalRest[3*i+1]+dy;
      glass.addUpdateRange(3*part.glassStart,3*(part.glassEnd-part.glassStart));
      metal.addUpdateRange(3*part.metalStart,3*(part.metalEnd-part.metalStart));
    }
    metal.needsUpdate=true;glass.needsUpdate=true;
  }

  function open(from,to,center,seconds){
    // Find the pane crossed by the working arm, including a neighbouring
    // sash if the arm or watering rose crosses their shared stile.
    for(const s of windows){
      const axis=s.axis,along=axis==='z'?'x':'z',a=from[axis]-center[axis],b=to[axis]-center[axis];
      if((a-s.plane)*Math.sign(s.plane)<0||Math.abs(a-b)<.001)continue;
      const t=(s.plane-a)/(b-a);
      if(t<0||t>1)continue;
      const at=from[along]+(to[along]-from[along])*t-center[along];
      if(at<s.low-.27||at>s.high+.27)continue;
      s.hold=Math.max(s.hold,seconds);moving.add(s);
    }
  }

  function update(dt){
    if(!moving.size)return false;
    for(const s of moving){
      s.hold=Math.max(0,s.hold-dt);
      const next=s.hold>0?Math.min(1,s.amount+dt/.16):Math.max(0,s.amount-dt/.34);
      if(next!==s.amount){s.amount=next;lift(s);}
      if(next===0&&s.hold===0)moving.delete(s);
    }
    return moving.size>0;
  }

  function reset(){
    for(const s of moving){s.amount=0;s.hold=0;lift(s);}
    moving.clear();
  }
  return {add,bind,open,update,reset};
}

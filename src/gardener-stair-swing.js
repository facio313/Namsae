import {MathUtils} from 'three';

// A boot can meet the front edge of a step before its ankle reaches it.
// Trace the whole sole through the proposed swing, then give the leg time
// to rise on the near side of each nosing and descend on its far side.
export function createStairSwing(ground,outlines){
  function trace(foot,baseX,baseZ,marked){
    const x0=foot.fromX+baseX,z0=foot.fromZ+baseZ,x1=foot.goalX+baseX,z1=foot.goalZ+baseZ;
    const dx=x1-x0,dz=z1-z0,turn=Math.atan2(Math.sin(foot.goalHeading-foot.fromHeading),Math.cos(foot.goalHeading-foot.fromHeading));
    const span=Math.max(.06,Math.hypot(dx,dz)+.12*Math.abs(turn)),ring=outlines[foot.side<0?0:1];
    function floor(t){
      const h=foot.fromHeading+turn*t,s=Math.sin(h),c=Math.cos(h),x=x0+dx*t,z=z0+dz*t;
      let top=-Infinity;
      for(const [u,v] of ring)top=Math.max(top,ground(x+c*u+s*v,z-s*u+c*v));
      return top;
    }
    const start=floor(0),end=floor(1),middle=floor(.5);
    const curve={x:x1,z:z1,yaw:foot.goalHeading,nodes:null,length:0,end};
    if(!marked&&Math.max(start,middle,end)-Math.min(start,middle,end)<.040)return curve;
    const nodes=[{t:0,height:start,at:0}],n=MathUtils.clamp(Math.ceil(span/.050),6,19);
    let previous=start,at=0,lip=false;
    function node(t,height){
      const last=nodes[nodes.length-1];
      at+=Math.hypot(Math.max(0,t-last.t)*span,1.20*(height-last.height));
      if(at>last.at+.00001)nodes.push({t,height,at});
    }
    for(let i=1;i<=n;i++){
      const t=i/n,level=i===n?end:floor(t),rise=level-previous;
      if(Math.abs(rise)>.061){
        let a=(i-1)/n,b=t;
        for(let j=0;j<5;j++){
          const m=(a+b)/2;
          if(Math.abs(floor(m)-previous)<Math.abs(rise)*.50)a=m;
          else b=m;
        }
        const pad=.017/span,edge=MathUtils.clamp(rise>0?a-pad:b+pad,nodes.at(-1).t,1);
        node(edge,rise>0?level:previous);lip=true;
      }
      previous=level;
    }
    if(lip){node(1,end);curve.nodes=nodes;curve.length=at;}
    return curve;
  }
  return function swing(foot,u,baseX,baseZ,marked){
    let curve=foot.stairCurve;
    const dx=foot.goalX+baseX-(curve?.x??Infinity),dz=foot.goalZ+baseZ-(curve?.z??Infinity);
    if(!curve||Math.abs(dx)+Math.abs(dz)>.030||Math.abs(foot.goalHeading-curve.yaw)>.08){
      curve=foot.stairCurve=trace(foot,baseX,baseZ,marked);
    }
    foot.stairFloor=NaN;foot.landingFloor=curve.end;
    if(!curve.nodes)return;
    const distance=MathUtils.lerp(u,MathUtils.smoothstep(u,0,1),.42)*curve.length;
    const nodes=curve.nodes;
    for(let i=1;i<nodes.length;i++){
      const a=nodes[i-1],b=nodes[i];
      if(distance>b.at&&i<nodes.length-1)continue;
      const blend=MathUtils.clamp((distance-a.at)/(b.at-a.at),0,1);
      foot.travel=MathUtils.lerp(a.t,b.t,blend);
      foot.stairFloor=MathUtils.lerp(a.height,b.height,blend);
      break;
    }
  };
}

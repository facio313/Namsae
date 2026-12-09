import {Euler,MathUtils,Quaternion,Vector3} from 'three';

const clamp=MathUtils.clamp;
export function soleOutline(positions,height){
  const unique=new Map();
  for(let i=0;i<positions.length;i+=3){
    if(Math.abs(positions[i+1]-height)>.00005)continue;
    const x=positions[i],z=positions[i+2];
    unique.set(Math.round(x*10000)+','+Math.round(z*10000),[x,z]);
  }
  return [...unique.values()];
}

// Fit each shoe to its own surface. The toe and heel can sit on separate
// stair treads; a discontinuity between two treads is never a sloping plane.
export function createSoleContact(ring,boot){
  const plane=new Quaternion(),rolled=new Quaternion(),euler=new Euler();
  const a=new Vector3(),b=new Vector3(),center=new Vector3();
  const result={rotation:new Quaternion()};
  let lastX=Infinity,lastZ=Infinity,lastHeading=Infinity,along=0,across=0;
  let wasSwing=false,takeOff=NaN,lastSupport=NaN;
  let lastAnkleX=Infinity,lastAnkleZ=Infinity,lastRock=Infinity,lastFloor=0,levelHeight=0,age=Infinity;
  function resolve(dt,object,f,ground,terrain){
    const angle=object.rotation.y,sn=Math.sin(angle),cs=Math.cos(angle),base=object.position;
    const wx=base.x+f.localX*cs+f.localZ*sn,wz=base.z-f.localX*sn+f.localZ*cs;
    const heading=angle+f.yaw,sy=Math.sin(heading),cy=Math.cos(heading);age+=dt;
    const refresh=age>.35||Math.abs(wx-lastX)+Math.abs(wz-lastZ)>.008||Math.abs(heading-lastHeading)>.025;
    if(refresh){
      const sample=(x,z)=>terrain?ground(wx+cy*x+sy*z,wz-sy*x+cy*z):base.y;
      const d=.047,m=sample(0,0);
      const slope=(l,r)=>{
        const left=(m-l)/d,right=(r-m)/d;
        // The quieter half of a tread remains a valid bearing surface even
        // if the opposite sample has crossed the vertical face of its riser.
        if(Math.abs(left-right)>.49)return Math.abs(left)<Math.abs(right)?clamp(left,-.62,.62):clamp(right,-.62,.62);
        return clamp((left+right)*.5,-.62,.62);
      };
      along=slope(sample(0,-d),sample(0,d));across=slope(sample(-d,0),sample(d,0));
      lastX=wx;lastZ=wz;lastHeading=heading;age=0;
    }
    const pitch0=-Math.atan(along),pitch=pitch0+f.rock;
    const roll0=Math.atan2(across,Math.cos(pitch0)-along*Math.sin(pitch0));
    const roll=Math.atan2(across,Math.cos(pitch)-along*Math.sin(pitch));
    plane.setFromEuler(euler.set(pitch0,heading,roll0,'YXZ'));
    rolled.setFromEuler(euler.set(pitch,heading,roll,'YXZ'));
    const pivot=f.rock>0?boot.toe:boot.heel;
    // Keep the reference sole's heel or toe fixed while rolling. The
    // horizontal component is as important as the vertical ankle lift.
    a.set(0,boot.height,pivot).applyQuaternion(plane);
    b.set(0,boot.height,pivot).applyQuaternion(rolled);
    const ax=wx+a.x-b.x,az=wz+a.z-b.z;
    let floorY=lastFloor;
    if(refresh||Math.abs(ax-lastAnkleX)+Math.abs(az-lastAnkleZ)>.00004||Math.abs(f.rock-lastRock)>.00008){
      floorY=-Infinity;levelHeight=-Infinity;
      for(const [x,z] of ring){
        center.set(x,boot.height,z).applyQuaternion(rolled);
        levelHeight=Math.max(levelHeight,-center.y);
        const surface=terrain?ground(ax+center.x,az+center.z):base.y;
        floorY=Math.max(floorY,surface-center.y);
      }
      lastAnkleX=ax;lastAnkleZ=az;lastRock=f.rock;lastFloor=floorY;
    }
    let extra=f.lift;result.nextFloor=Infinity;
    if(terrain&&f.swing){
      // Raise the toe before the riser reaches it. On the descent leave the
      // higher tread first; gravity lowers the trailing shoe after the edge.
      if(!wasSwing)takeOff=lastSupport;
      const start=Number.isFinite(takeOff)?takeOff:ground(f.originX,f.originZ),finish=f.landingFloor,delta=finish-start;
      result.nextFloor=finish;
      if(f.awaitContact)extra=0;
      else if(Number.isFinite(f.stairFloor))extra+=Math.max(0,f.stairFloor+levelHeight-floorY);
      else if(Math.abs(delta)>.048){
        const u=f.swingU,rise=delta>0?MathUtils.smoothstep(u,0,.48):MathUtils.smoothstep(u,.38,1);
        // The hull already rests above any tread under its toe or heel.
        // Interpolate the lowest allowed height once, including that hull.
        extra+=Math.max(0,start+delta*rise+levelHeight-floorY)+Math.min(.040,Math.abs(delta)*.15)*Math.sin(Math.PI*u);
      }
    }
    const dx=ax-base.x,dz=az-base.z;
    result.x=dx*cs-dz*sn;result.z=dx*sn+dz*cs;result.y=floorY+extra-base.y;
    const midSurface=terrain?ground(wx,wz):base.y,soleSurface=floorY-levelHeight;
    // A long boot can already bear on the next tread while its ankle is
    // above the lower one. Weight must follow the supporting sole.
    result.surface=(Math.abs(soleSurface-midSurface)>.060?soleSurface:midSurface)-base.y;
    if(!f.swing)lastSupport=result.surface+base.y;
    wasSwing=f.swing;
    result.lift=extra;result.rock=f.rock;
    result.dx=across*Math.cos(f.yaw)+along*Math.sin(f.yaw);
    result.dz=along*Math.cos(f.yaw)-across*Math.sin(f.yaw);
    result.rotation.setFromEuler(euler.set(pitch,f.yaw,roll,'YXZ'));
    return result;
  }
  return {resolve,reset(){age=Infinity;lastX=Infinity;lastAnkleX=Infinity;wasSwing=false;lastSupport=takeOff=NaN;}};
}

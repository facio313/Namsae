import {MathUtils} from 'three';

// Metres and seconds, shared by the input controller and the character's gait.
export const WALK_PACE=1.48;
export const RUN_PACE=3.46;

export function pathPace(distance,trail=false){
  return MathUtils.lerp(WALK_PACE,trail?2.58:2.92,MathUtils.smoothstep(distance,2.2,7.5));
}

export function createWalkingDrive(){
  let vx=0,vz=0,pivoting=false,settled=0,blockedX=0,blockedZ=0;
  const movement={x:0,z:0,yaw:0};
  function advance(dt,x,z,pace,yaw,distance=Infinity,turnDt=dt){
    const magnitude=Math.hypot(x,z),speed=Math.hypot(vx,vz);
    let nextYaw=yaw,wantedX=0,wantedZ=0;
    if(magnitude>.00001){
      const dx=x/magnitude,dz=z/magnitude;
      // While pushing obliquely against a bed or fence, look along its
      // accessible edge. Still try the full input so the next opening works.
      const faceX=blockedX*dx>0?0:dx,faceZ=blockedZ*dz>0?0:dz;
      const target=faceX||faceZ?Math.atan2(faceX,faceZ):Math.atan2(dx,dz);
      const error=Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw));
      // A gardener facing the wrong way first unloads the trailing boot and
      // turns the chassis. Small course corrections stay fully responsive.
      if(Math.abs(error)>1.96){pivoting=true;settled=0;}
      const turnRate=pivoting?5.85:MathUtils.lerp(7.2,5.15,MathUtils.smoothstep(speed,1.1,RUN_PACE));
      nextYaw+=MathUtils.clamp(error,-turnRate*turnDt,turnRate*turnDt);
      const headingError=Math.abs(error-(nextYaw-yaw));
      if(pivoting){
        settled=headingError<.10?settled+dt:0;
        if(settled>=.10)pivoting=false;
      }
      const aligned=pivoting?0:1-MathUtils.smoothstep(headingError,.25,1.25);
      const stoppingSpeed=Math.sqrt(2*10.5*distance);
      const targetSpeed=Math.min(pace,stoppingSpeed)*aligned;
      wantedX=dx*targetSpeed;wantedZ=dz*targetSpeed;
    }else{pivoting=false;settled=0;}
    blockedX=blockedZ=0;
    const tx=wantedX-vx,tz=wantedZ-vz,change=Math.hypot(tx,tz);
    const braking=wantedX*vx+wantedZ*vz<speed*speed-.001;
    const acceleration=braking?Math.max(10.5,speed/.16):pace>WALK_PACE+.2?9.6:6.9;
    const fraction=change>.000001?Math.min(1,acceleration*dt/change):1;
    vx+=tx*fraction;vz+=tz*fraction;
    if(Number.isFinite(distance)&&magnitude>0){
      // A waypoint's line segment has already been checked for obstacles.
      // Stay on that segment, even when carrying speed out of a turn.
      const along=Math.min(distance,Math.max(0,(vx*x+vz*z)/magnitude)*dt);
      movement.x=x*along/magnitude;movement.z=z*along/magnitude;
    }else{
      movement.x=dt*vx;movement.z=dt*vz;
    }
    movement.yaw=nextYaw;return movement;
  }
  function blocked(x,z,yaw=movement.yaw,dt=0){
    if(x){blockedX=Math.sign(movement.x);vx=0;}
    if(z){blockedZ=Math.sign(movement.z);vz=0;}
    if((x||z)&&(vx||vz)){
      const turn=Math.atan2(vx,vz)-yaw,error=Math.atan2(Math.sin(turn),Math.cos(turn));
      movement.yaw=yaw+MathUtils.clamp(error,-7.2*dt,7.2*dt);
    }
    return movement.yaw;
  }
  return {advance,blocked,stop(){vx=vz=blockedX=blockedZ=0;pivoting=false;settled=0;}};
}

import {MathUtils} from 'three';
import {sampleStrideShoe} from './gardener-stride-curves.js';
import {WALK_PACE} from './walking-pace.js';

const clamp=MathUtils.clamp;
const difference=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const smoother=t=>t*t*t*(t*(t*6-15)+10);
const steadyFoot=(side,x)=>({
  side,x,wx:0,wz:0,heading:0,rock:0,lift:0,swing:false,settling:false,
  fromX:0,fromZ:0,fromHeading:0,goalX:0,goalZ:0,goalHeading:0,
  localX:x,localZ:0,yaw:0,travel:0,clearance:0
});

// The anchors describe the sole laid flat on the ground. The ankle solver
// rolls the shoe around these anchors, so a heel or toe can stay planted
// while the ankle advances. Swing destinations are chosen in world space.
export function createStridePlanner(legs,strideScale=1,terrain=null,soleCentre=.047,stairSwing=null){
  const feet=legs.map((leg,i)=>steadyFoot(i===0?-1:1,leg.hip.position.x));
  let lastX,lastZ,lastYaw,wx=0,wz=0,yaw=0,phase=.04,walking=false,lastLift=1;
  let headingX=0,headingZ=1,speed=0,onLanding=null,progress=0,stairs=null;
  const fitting={x:0,z:0};
  let firstContacts=0,settlingTime=0;
  const plan={feet,phase,stairGrade:null};
  const calibrated=()=>lastX!==undefined;

  function neutral(f,kneel,w=0,rotation=yaw){
    const across=f.x*(1-.14*w),along=-f.side*(.018+.036*kneel)*(1-w);
    const sn=Math.sin(rotation),cs=Math.cos(rotation);
    f.goalX=wx+across*cs+along*sn;f.goalZ=wz-across*sn+along*cs;
    f.goalHeading=rotation+f.side*.045*w;
  }
  function place(f){
    f.wx=f.goalX;f.wz=f.goalZ;f.heading=f.goalHeading;f.lift=0;f.rock=0;f.swing=false;f.settling=false;f.swingU=0;f.awaitContact=false;
  }
  function reset(object,kneel=0){
    lastX=object.position.x;lastZ=object.position.z;lastYaw=object.rotation.y;
    wx=lastX;wz=lastZ;yaw=lastYaw;speed=0;progress=0;walking=false;phase=.04;lastLift=1;settlingTime=0;
    headingX=Math.sin(yaw);headingZ=Math.cos(yaw);
    for(const f of feet){neutral(f,kneel);place(f);f.fromX=f.wx;f.fromZ=f.wz;}
  }
  function beginSwing(f){
    f.fromX=f.wx;f.fromZ=f.wz;f.fromHeading=f.heading;f.swing=true;f.settling=false;
    f.treadX=undefined;f.stairCurve=null;f.stairFloor=NaN;f.landingFloor=NaN;f.awaitContact=false;
  }
  function feasible(f,x,z,lift=0){
    const sy=Math.sin(yaw),cy=Math.cos(yaw),dx=x-wx,dz=z-wz;
    const lateral=dx*cy-dz*sy,along=dx*sy+dz*cy;
    // The free foot can shorten a late step as the gardener brakes. It must
    // land on its own side of the pelvis, within the length of its linkage.
    const breadth=clamp(f.side*lateral,.053,Math.max(.18,Math.abs(f.x)*1.64));
    const behind=f.swing&&f.stairCurve?.nodes ? .418 : .306+Math.min(.094,lift*.52);
    const fore=clamp(along,-behind*strideScale,(f.swing?.333:.293)*strideScale);
    f.wx=wx+f.side*breadth*cy+fore*sy;f.wz=wz-f.side*breadth*sy+fore*cy;
  }
  function land(f,baseX,baseZ,pace,impact=1){
    onLanding?.({x:f.wx+baseX+Math.sin(f.heading)*soleCentre,z:f.wz+baseZ+Math.cos(f.heading)*soleCentre,
      yaw:f.heading,left:f.side<0,speed:pace,impact});
  }
  function contact(f,baseX,baseZ){
    feasible(f,f.goalX,f.goalZ);f.goalX=f.wx;f.goalZ=f.wz;
    firstContacts=Math.max(0,firstContacts-1);f.heading=f.goalHeading;f.swing=false;f.settling=false;f.lift=0;f.awaitContact=false;
    if(progress>.055)land(f,baseX,baseZ,speed);
  }
  function swing(f,u,duty,cadence,length,run,dt,first,baseX,baseZ){
    const sn=Math.sin(yaw),cs=Math.cos(yaw),rx=f.x*(.86-.105*run);
    const lead=Math.min(.305*strideScale,length*duty*.42);
    const remaining=(1-u)*(1-duty)/cadence;
    f.approachX=headingX*speed*remaining;f.approachZ=headingZ*speed*remaining;
    let goalX=wx+rx*cs+headingX*(speed*remaining+lead);
    let goalZ=wz-rx*sn+headingZ*(speed*remaining+lead);
    if(stairs?.tread){
      // One riser per weight transfer, even on the first step down from a
      // landing. A free-flight prediction alone can skip the nearest tread.
      const other=feet[f.side<0?1:0];
      const span=(goalX-other.wx)*headingX+(goalZ-other.wz)*headingZ;
      const correction=clamp(span,stairs.tread*.79,stairs.tread*1.18)-span;
      goalX+=correction*headingX;goalZ+=correction*headingZ;
    }
    const heading=yaw+f.side*(.045+.012*run);
    if(stairs?.tread&&(first||u<.58)&&
       (f.treadX===undefined||Math.hypot(goalX-f.fitX,goalZ-f.fitZ)>.10)){
      terrain.fitSole(goalX+baseX,goalZ+baseZ,heading,fitting,f.side<0?0:1);
      f.fitX=goalX;f.fitZ=goalZ;f.treadX=fitting.x-baseX;f.treadZ=fitting.z-baseZ;
    }
    // Once a safe place on a tread is selected, hold it in world space.
    // Adding a cached offset to a moving target can roll the toe over a lip.
    if(f.treadX!==undefined){goalX=f.treadX;goalZ=f.treadZ;}
    if(first){f.goalX=goalX;f.goalZ=goalZ;f.goalHeading=heading;}
    else{
      // Changes of speed/heading are easiest to absorb early in a swing.
      const overdue=MathUtils.smoothstep(Math.hypot(goalX-f.goalX,goalZ-f.goalZ),.055,.19);
      const follow=1-Math.exp(-dt*(17*(1-MathUtils.smoothstep(u,.46,.89))+36*overdue));
      f.goalX+=(goalX-f.goalX)*follow;f.goalZ+=(goalZ-f.goalZ)*follow;
      f.goalHeading+=difference(heading,f.goalHeading)*follow;
    }
    f.swingU=u;sampleStrideShoe(u,true,run,f);
    // The mocap subject wears a flexible shoe. This keeper's broad, rigid
    // heel reaches the ground earlier, so finish its travel before it loads.
    f.travel+=(1-f.travel)*MathUtils.smoothstep(u,.62,.93);
    stairSwing?.(f,u,baseX,baseZ,!!stairs?.tread);
    f.wx=MathUtils.lerp(f.fromX,f.goalX,f.travel);f.wz=MathUtils.lerp(f.fromZ,f.goalZ,f.travel);
    f.heading=f.fromHeading+difference(f.goalHeading,f.fromHeading)*(Number.isFinite(f.stairFloor)?f.travel:smoother(u));
    f.lift=f.clearance*(.059+.166*run)*(.18+.82*Math.min(speed/1.27,1))*strideScale;
    feasible(f,f.wx,f.wz,f.lift);
  }
  function walkingStep(dt,kneel,run,baseX,baseZ){
    const blend=MathUtils.smoothstep(speed,.16,WALK_PACE);
    const incline=MathUtils.smoothstep(Math.abs(stairs?.grade??0),.09,.49);
    const length=stairs?.tread?clamp(2*stairs.tread,.42,.77):(.31+.73*blend+.46*run)*strideScale*(1-.19*incline);
    const duty=stairs?.tread ? .64 : .592-.235*run;
    if(!walking){
      // Begin with the foot already further behind the travelling pelvis.
      const lag=f=>(f.wx-wx)*headingX+(f.wz-wz)*headingZ;
      const swing=feet.findIndex(f=>f.settling&&f.lift>.012);
      const lead=swing>=0?swing:lag(feet[0])<=lag(feet[1])?0:1;
      phase=(duty+.5*lead)%1;firstContacts=2;
      // A planting step may still be waiting for its heel when movement
      // resumes. Only a foot currently in swing can wait for touchdown.
      for(const f of feet){f.swing=false;f.settling=false;f.awaitContact=false;}
      walking=true;
    }
    let cadence=clamp(speed/length,firstContacts?1.57:.61,3.5);
    if(stairs?.tread){
      for(const [i,f] of feet.entries()){
        const t=(phase+i*.5)%1;
        if(!f.swing||t<duty||f.treadX===undefined)continue;
        const ahead=(f.goalX-wx)*headingX+(f.goalZ-wz)*headingZ;
        // At a landing the root may still trail an old, longer flat stride.
        // Allow it to catch the leading boot before transferring body weight.
        const approach=(ahead-stairs.tread*.51)/speed;
        if(approach>.001)cadence=Math.min(cadence,(1-t)/approach);
        const support=feet[1-i];
        const behind=(wx-support.wx)*headingX+(wz-support.wz)*headingZ;
        if(!support.swing&&behind>.035){
          // Complete the weight transfer while the trailing leg still has
          // reach. Waiting only for the lead boot stretches the rear knee on
          // oblique stairs where the two feet occupy different treads.
          const left=Math.max(.04,(.284*strideScale-behind)/speed);
          cadence=Math.max(cadence,Math.min(3.8,(1-t)/left));
        }
      }
    }
    phase=(phase+cadence*dt)%1;
    for(const [i,f] of feet.entries()){
      const t=(phase+i*.5)%1,other=feet[1-i];
      const late=other.stairCurve?.nodes ? .97 : .86;
      if(f.swing||t>=duty||other.swing&&other.swingU<late)continue;
      const dx=f.wx-wx,dz=f.wz-wz,sy=Math.sin(yaw),cy=Math.cos(yaw);
      const behind=-(dx*headingX+dz*headingZ);
      const crossing=f.side*(dx*cy-dz*sy)<.037;
      if(!other.swing){
        const otherPhase=(phase+(1-i)*.5)%1;
        const otherBehind=(wx-other.wx)*headingX+(wz-other.wz)*headingZ;
        // Through a bend, the leading shoe can cross the centre line while
        // the trailing leg is extended. Let the trailing shoe lift first.
        if(otherPhase>=duty||otherBehind>.15*strideScale&&otherBehind>behind+.07*strideScale)continue;
      }
      if(behind>(.288+.039*run)*strideScale||crossing){
        phase=(duty+i*.5+.00001)%1;break;
      }
    }
    for(const [i,f] of feet.entries()){
      const t=(phase+i*.5)%1;
      if(!f.swing||t>=duty||!f.stairCurve?.nodes||f.contactGap<=(f.awaitContact ? .005 : .015))continue;
      // Wait for the solved heel on a lower tread. A fixed phase can transfer
      // the body early while the reaching ankle is still several cm in the air.
      phase=(1.999999-i*.5)%1;f.awaitContact=true;break;
    }
    for(const [i,f] of feet.entries()){
      const t=(phase+i*.5)%1,lastRock=f.rock;
      if(f.awaitContact&&t>=duty){
        // Continue to respect leg reach while waiting for the heel. The
        // chosen tread can still lie beyond the body as it changes course.
        feasible(f,f.goalX,f.goalZ);f.heading=f.goalHeading;
        f.lift=0;f.swingU=1;f.approachX=f.approachZ=0;f.stairFloor=f.landingFloor;
        sampleStrideShoe(0,false,run,f);
      }else if(t>=duty){
        const first=!f.swing;if(first)beginSwing(f);
        swing(f,(t-duty)/(1-duty),duty,cadence,length,run,dt,first,baseX,baseZ);
      }else{
        if(f.swing)contact(f,baseX,baseZ);
        sampleStrideShoe(t/duty,false,run,f);f.lift=0;
      }
      // A shortened step can move the gait phase directly to toe-off. The
      // rigid boot still has to roll through the intervening angles.
      const desired=f.rock*(.29+.71*MathUtils.smoothstep(speed,.04,.95))*(stairs?.tread ? .34 : 1);
      f.rock=clamp(desired,lastRock-dt*(11+5*run),lastRock+dt*(8+4*run));
    }
  }
  function settleStep(dt,kneel,turnRate,baseX,baseZ){
    settlingTime=walking||Math.abs(turnRate)>.35?.53:Math.max(0,settlingTime-dt);
    if(walking){
      walking=false;
      for(const f of feet){
        if(f.swing)startSettle(f,kneel,yaw+clamp(turnRate*.072,-.34,.34),.12+Math.min(.075,f.lift));
        else f.rock*=Math.exp(-dt*18);
      }
    }
    if(!feet.some(f=>f.settling)){
      for(const f of feet){
        neutral(f,kneel);
        f.error=Math.hypot(f.wx-f.goalX,f.wz-f.goalZ)+.118*Math.abs(difference(f.heading,f.goalHeading));
      }
      const a=feet[0],b=feet[1],turning=Math.abs(turnRate)>.03;
      const id=Math.abs(a.error-b.error)<.002?1-lastLift:a.error>b.error?0:1,f=feet[id];
      if(f.error>(turning?.032:.021)){
        const target=yaw+clamp(turnRate*.084,-.36,.36);
        const duration=turning?clamp(.094+f.error*.16,.10,.172):clamp(.105+f.error*.28,.115,.235);
        startSettle(f,kneel,target,duration);lastLift=id;
      }
    }
    for(const f of feet){
      if(!f.settling){f.rock*=Math.exp(-dt*22);if(Math.abs(f.rock)<.0003)f.rock=0;continue;}
      const other=feet[f.side<0?1:0];
      const side=other.side*((other.wx-wx)*Math.cos(yaw)-(other.wz-wz)*Math.sin(yaw));
      // Take weight on the free boot before the current support leg crosses
      // under the pelvis during a fast reversal.
      const hurry=Math.abs(turnRate)>.30?1.3*MathUtils.smoothstep(-side,-.020,.085):0;
      f.timer+=dt*(1+hurry);const t=Math.min(1,f.timer/f.duration);f.swingU=t;f.travel=smoother(t);
      f.approachX=f.approachZ=0;
      stairSwing?.(f,t,baseX,baseZ,false);const w=f.travel;
      f.wx=MathUtils.lerp(f.fromX,f.goalX,w);f.wz=MathUtils.lerp(f.fromZ,f.goalZ,w);
      f.heading=f.fromHeading+difference(f.goalHeading,f.fromHeading)*w;
      f.lift=f.startLift*(1-w)+f.arc*Math.sin(Math.PI*t);
      f.rock=f.startRock*(1-w);
      if(t===1){
        if(f.stairCurve?.nodes&&f.contactGap>(f.awaitContact ? .005 : .015)){f.awaitContact=true;continue;}
        place(f);
        if(f.audible)land(f,baseX,baseZ,f.settleSpeed,f.impact);
      }
    }
  }
  function startSettle(f,kneel,heading,duration){
    beginSwing(f);neutral(f,kneel,0,heading);
    f.startLift=f.lift;f.startRock=f.rock;f.timer=0;f.duration=duration;f.settling=true;
    const shift=Math.hypot(f.goalX-f.fromX,f.goalZ-f.fromZ);
    f.audible=settlingTime>0&&(shift>.039||f.startLift>.022);
    f.settleSpeed=clamp(shift/duration,.18,1.15);
    f.impact=clamp(.29+.36*f.settleSpeed+1.2*f.startLift,.32,.75);
    f.arc=clamp(.012+shift*.22+Math.abs(difference(heading,f.heading))*.012,.019,.063);
  }
  function update(dt,object,measured,run,kneel,passedWaypoint=false){
    if(!calibrated())reset(object,kneel);
    const endX=object.position.x,endZ=object.position.z,endYaw=object.rotation.y;
    let dx=endX-lastX,dz=endZ-lastZ;
    const turn=difference(endYaw,lastYaw),travel=Math.hypot(dx,dz);
    if(travel>Math.max(.72,measured*dt*1.6+.12)||Math.abs(turn)>1.6&&dt<.006){reset(object,kneel);dx=0;dz=0;}
    else if(travel<.000001&&measured>.04){
      // The specimen viewer and rig previews can exercise an in-place walk.
      // Travel in a private coordinate frame; only local joints leave it.
      dx=Math.sin(yaw)*measured*dt;dz=Math.cos(yaw)*measured*dt;
    }
    const distance=Math.hypot(dx,dz);
    speed=dt>0?distance/dt:0;
    if(distance>.00001){headingX=dx/distance;headingZ=dz/distance;}
    const startX=wx,startZ=wz,startYaw=yaw,n=Math.max(1,Math.ceil(dt/.025)),sub=dt/n;
    const offsetX=endX-startX-dx,offsetZ=endZ-startZ-dz;
    stairs=distance>.00001?terrain?.read(endX,endZ,headingX,headingZ):null;
    // A stable internal cadence lets 20 Hz and 120 Hz renders both visit the
    // exact transfers of support; only the last pose needs an IK / mesh update.
    for(let s=1;s<=n;s++){
      const part=s/n;wx=startX+dx*part;wz=startZ+dz*part;yaw=startYaw+difference(endYaw,startYaw)*part;
      // A frame can end right on a route corner with a heel still in swing.
      // Preserve its progress through the corner, including very short frames.
      if(speed>.045||walking&&passedWaypoint&&Math.abs(turn)<.030){progress+=distance/n;walkingStep(sub,kneel,run,offsetX,offsetZ);}
      else{settleStep(sub,kneel,dt>0?turn/dt:0,offsetX,offsetZ);progress=0;}
    }
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    for(const f of feet){
      const x=f.wx-wx,z=f.wz-wz;
      f.localX=x*cs-z*sn;f.localZ=x*sn+z*cs;f.yaw=difference(f.heading,yaw);
      f.originX=f.fromX+offsetX;f.originZ=f.fromZ+offsetZ;
      f.destinationX=f.goalX+offsetX;f.destinationZ=f.goalZ+offsetZ;
    }
    plan.phase=phase;plan.stairGrade=stairs?.tread?stairs.rise/stairs.tread:null;
    lastX=endX;lastZ=endZ;lastYaw=endYaw;return plan;
  }
  return {update,reset(){lastX=undefined;},listen(fn){onLanding=typeof fn==='function'?fn:null;}};
}

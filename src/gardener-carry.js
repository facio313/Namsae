import {MathUtils,Vector3} from 'three';

const freedom={harvest:1,water:.52,plant:.36,inspect:.16};

// The basket hangs below its handle. A can or a magnifier is gripped more
// firmly. The same hand motion therefore produces a different tool response.
export function createCarryMotion(){
  const previous=new Vector3(),velocity=new Vector3(),measured=new Vector3();
  const pose={pitch:0,roll:0};
  let active=null,pitchRate=0,rollRate=0;
  function reset(){
    active=null;velocity.set(0,0,0);
    pitchRate=rollRate=pose.pitch=pose.roll=0;
  }
  function update(dt,kind,grip,yaw,work){
    if(kind!==active||dt<=0||grip.distanceToSquared(previous)>Math.max(.62,dt*6)**2){
      reset();active=kind;previous.copy(grip);return pose;
    }
    measured.subVectors(grip,previous).multiplyScalar(1/dt);previous.copy(grip);
    const blend=1-Math.exp(-dt*11),ax=(measured.x-velocity.x)*blend/dt,az=(measured.z-velocity.z)*blend/dt;
    velocity.lerp(measured,blend);
    const forward=ax*Math.sin(yaw)+az*Math.cos(yaw),side=ax*Math.cos(yaw)-az*Math.sin(yaw);
    const loose=freedom[kind]*(1-work);
    const pitch=MathUtils.clamp(forward*.051,-.31,.31)*loose,roll=-MathUtils.clamp(side*.049,-.24,.24)*loose;
    // Resolve a damped pendulum at the same small time step on a slow render.
    const parts=Math.max(1,Math.ceil(dt*90)),step=dt/parts;
    for(let i=0;i<parts;i++){
      pitchRate+=((pitch-pose.pitch)*106-pitchRate*12)*step;
      rollRate+=((roll-pose.roll)*106-rollRate*12)*step;
      pose.pitch+=pitchRate*step;pose.roll+=rollRate*step;
    }
    return pose;
  }
  return {update,reset};
}

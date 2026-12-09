import {MathUtils} from 'three';

// Retargeted from the CMU Graphics Lab's optical captures 35_01 (walk) and
// 09_01 (run), sampled at 120 Hz. Each ring begins on left heel contact.
// Body and arm angles are degrees, pelvis translations are centimetres,
// swing progress and clearance are fractions between takeoff and landing.
// https://mocap.cs.cmu.edu/ — collected with NSF EIA-0196217.

const walk={
  pelvisRise:[-0.39,-0.62,-0.48,-0.32,0.06,0.32,0.52,0.39,0.02,-0.22,-0.4,-0.66,-1.07,-1.33,-0.98,-0.5,0.08,0.94,1.39,1.48,1.11,0.63,0.22,-0.2],
  pelvisSide:[1.05,0.5,-0.14,-0.8,-1.35,-1.71,-1.93,-2.04,-2.05,-1.98,-1.79,-1.45,-0.96,-0.41,0.15,0.73,1.3,1.71,1.94,2.05,2.02,1.9,1.75,1.51],
  pelvisYaw:[4.1,3.7,2.6,1.8,2.1,1.7,1,0.3,-0.3,-1,-1.3,-1.9,-2.9,-3.1,-3.1,-2.4,-2,-1.5,-1.1,-0.4,0.1,0.6,1,1.9],
  pelvisRoll:[5,4.4,2.8,1.2,-0.6,-2.2,-2.6,-2.9,-3.5,-4.2,-4.7,-5,-5.1,-4.6,-2.9,-1.5,0.5,2,2.7,3.1,3.7,4.4,4.9,5.3],
  chestYaw:[-2.1,-2.1,-2.4,-2.9,-2.5,-1.5,-0.5,0.6,1.4,2.1,2.6,3,3.2,3.3,3.5,3.4,2.7,1.7,0.5,-0.8,-2,-3.1,-3.9,-4.1],
  chestRoll:[1.9,1.8,1.5,1.4,1.2,0.8,0.3,-0.3,-0.8,-1.1,-1.2,-1.4,-1.6,-1.7,-1.9,-1.9,-1.6,-1,-0.4,0.2,0.8,1.3,1.6,1.8],
  chestPitch:[8.1,7.7,6.6,5.8,5.6,5.6,5.5,5.7,6.3,7,7.7,8.1,8.3,8.3,7.8,7.1,6.8,6.7,6.6,6.4,6.5,6.9,7.3,7.6],
  headPitch:[1.2,1.7,2,1.9,1.2,0.9,1.1,1.1,0.5,0,-0.3,-0.6,-0.7,-0.9,-1,-1,-1,-1.1,-0.6,-0.3,-0.4,-0.9,-1.3,-1.3],
  leftArm:[11.4,11.5,10.9,9.9,9.4,8.3,6.8,5.5,4.3,3.2,1.9,0.6,-0.3,-0.5,0,1.3,2.8,3.9,5,6.3,7.8,9.2,10.5,11.4],
  leftElbow:[-27.3,-25.7,-23.9,-22.8,-23.1,-23.3,-24,-26,-28.3,-30.9,-32.4,-33.5,-34,-33.8,-33.3,-32.8,-32.7,-32.1,-31.4,-30.9,-30.8,-30.5,-29.8,-28.7],
  rightArm:[-5.1,-5.1,-4.7,-3.5,-2.5,-2.1,-1.4,0,1.4,3,4.4,5.2,6,6.2,5.7,5,4.4,3.3,1.9,0.5,-0.6,-1.8,-3,-4.5],
  rightElbow:[-31.9,-31.5,-30.3,-29,-27.3,-24.5,-22.5,-22.3,-22.4,-23.2,-23.7,-23.1,-22.6,-21.4,-19.4,-18.2,-18.5,-19.3,-20.8,-23,-26.3,-28.9,-31.4,-32.2],
  solePitch:[-25.9,-20.7,-11.6,-5.9,-2.9,-1.5,-0.7,0,0.6,0.9,1.9,3.6,8.1,16.3,30.7,48.3,53.3,53.4,50.4,38.9,24.4,10.5,-2.7,-17],
  swingClearance:[0,0.186,0.542,0.806,0.956,0.98,0.931,0.808,0.653,0.495,0.376,0.291,0.252,0.191,0.076,0.002,0],
  swingTravel:[0,0.009,0.044,0.08,0.141,0.218,0.3,0.389,0.481,0.575,0.67,0.764,0.83,0.863,0.894,0.947,1],
};

const run={
  pelvisRise:[1.33,-0.92,-3.06,-4.29,-4.28,-3.2,-1.6,0.07,1.5,2.25,2.01,1.07,-0.61,-2.42,-3.56,-3.72,-2.78,-0.92,1.25,3.13,4.58,5.26,5.04,3.86],
  pelvisSide:[0.25,0.1,-0.06,-0.1,-0.14,-0.1,0.2,0.32,0.35,0.23,0.08,-0.11,-0.2,-0.18,-0.22,-0.08,0.07,0.07,-0.21,-0.28,-0.18,-0.08,0.05,0.21],
  pelvisYaw:[-0.9,-1.9,-3.1,-2.7,-1.8,-3.6,-3.3,-1.2,0.2,0.7,1.4,2.4,2.8,3.9,2.9,2,1.6,2.9,3.1,1.8,0,-1.4,-2.6,-3.1],
  pelvisRoll:[4.4,2,-0.5,-2.8,-3.6,-4.3,-4.3,-4,-3.9,-4.4,-5.1,-4.7,-3.1,-1.4,1.8,2.2,3,4.1,3.6,3,3.2,4.2,5.6,5.2],
  chestYaw:[-9.7,-8.1,-6.7,-5.6,-2.7,1.2,4.3,6.4,8.2,9.2,9.4,9.2,8.5,7.4,6.6,5.1,2.1,-1.5,-4.6,-6.5,-7.6,-8.1,-8.2,-8.4],
  chestRoll:[2.9,3.1,2.8,2.8,3.1,2.8,2.3,1.7,0.6,-0.3,-0.8,-1.4,-2.1,-2.6,-2.9,-3,-3.1,-2.6,-1.8,-1.1,-0.6,-0.4,-0.2,0.6],
  chestPitch:[16.3,17.1,18.4,19.3,19.4,18.4,17.3,16.2,14.7,14.2,14.6,14.9,14.8,15.1,16.4,17.4,17.7,17.1,16,15,13.8,13.2,13.1,13.5],
  headPitch:[-1.8,-1.1,-1.2,-1.8,-0.7,1.3,2.3,2.7,2.8,2.4,1,-0.3,-0.2,0.3,-0.8,-1.8,-1.3,-0.6,-0.6,-0.2,0.6,0.4,-0.4,-1],
  leftArm:[41.2,35.7,28.5,20.6,14.6,10.7,8.8,7.9,8.2,9.2,11.2,14,16.7,19.8,24.5,29.3,33.3,36.7,40,43,45.7,47.1,47,45],
  leftElbow:[-81.6,-83.8,-87.4,-90,-93.6,-97.7,-101,-102.5,-103.1,-101.9,-99,-94.5,-89,-84.3,-82,-81.4,-82.5,-84,-85.5,-86.6,-87.8,-88.7,-90.1,-89.7],
  rightArm:[13.2,19.4,25.8,32.2,36.8,39.9,42.6,44.8,46.2,46.1,43.9,39.9,34.2,26.6,17.1,7.9,1.5,-2.4,-4.8,-6.3,-6.6,-5.2,-2.2,3.3],
  rightElbow:[-106.2,-99.3,-96,-94.7,-94.9,-96.8,-99.2,-101.6,-103.7,-105.5,-106.3,-106.5,-107.1,-108.3,-109.1,-109.5,-111.9,-115.6,-119.4,-123.3,-126.3,-127.4,-125.8,-120.6],
  solePitch:[-11.6,-9.9,-7.3,-3.8,1.9,11.6,25.9,42.7,55.4,57.1,57.1,57.1,57.1,57.1,57.1,57.1,57.1,56.4,50,33.2,15.9,1.8,-8.9,-12.5],
  swingClearance:[0,0.152,0.335,0.539,0.747,0.914,1,0.958,0.806,0.597,0.397,0.239,0.148,0.117,0.13,0.103,0],
  swingTravel:[0,0.013,0.032,0.058,0.097,0.154,0.222,0.298,0.379,0.464,0.558,0.658,0.759,0.854,0.923,0.954,1],
};

const radians=Math.PI/180;
const torso=['pelvisRise','pelvisSide','pelvisYaw','pelvisRoll','chestYaw','chestRoll','chestPitch','headPitch','leftArm','rightArm','leftElbow','rightElbow'];

function curve(track,t,loop=true){
  const length=track.length,x=t*(loop?length:length-1),i=Math.floor(x),u=x-i;
  const index=k=>loop?(k+length)%length:MathUtils.clamp(k,0,length-1);
  const a=track[index(i-1)],b=track[index(i)],c=track[index(i+1)],d=track[index(i+2)];
  // Interpolate between samples without overshooting a heel strike or landing.
  const y=b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*b-a-3*c+d)));
  return MathUtils.clamp(y,Math.min(b,c),Math.max(b,c));
}

export function sampleStrideBody(phase,running,out){
  for(const name of torso){
    const scale=name==='pelvisRise'||name==='pelvisSide'?.01:radians;
    out[name]=MathUtils.lerp(curve(walk[name],phase),curve(run[name],phase),running)*scale;
  }
  return out;
}

// The rig schedules support from travel and terrain. Sample each recorded
// foot at the equivalent moment within its own stance or swing interval.
export function sampleStrideShoe(fraction,swing,running,out){
  const t=MathUtils.clamp(fraction,0,1);
  const wPhase=swing?.605+t*.395:t*.605,rPhase=swing?.315+t*.685:t*.315;
  const angle=MathUtils.lerp(curve(walk.solePitch,wPhase%1),curve(run.solePitch,rPhase%1),running)*radians;
  out.rock=MathUtils.clamp(angle*.74,-.29,.88);
  if(!swing){out.travel=0;out.clearance=0;return out;}
  out.travel=MathUtils.lerp(curve(walk.swingTravel,t,false),curve(run.swingTravel,t,false),running);
  out.clearance=MathUtils.lerp(curve(walk.swingClearance,t,false),curve(run.swingClearance,t,false),running);
  return out;
}

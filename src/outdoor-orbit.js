import {walkingAimLift,shoulderWidth,shoulderReach} from './view-elevation.js';
import {Vector3} from 'three';

// Auxiliary outdoor places share the same shoulder offset and zoom as the
// island. Their own terrain and structures shorten the boom when necessary.
export function createOutdoorOrbit(groundHeight,structureClearance=null,walkingHeight=null){
  const focus=new Vector3(),desired=new Vector3(),eye=new Vector3(),sample=new Vector3();
  return function orbit(camera,person,yaw,pitch,distance,mode='wide'){
    const sin=Math.sin(yaw),cos=Math.cos(yaw),lift=walkingAimLift(pitch,distance,mode==='shoulder');
    if(mode==='shoulder'){
      const width=camera.userData.shoulderWidth??shoulderWidth(camera.aspect),reach=shoulderReach(distance,width);
      focus.set(person.x-sin*1.9+cos*.23*width,person.y+.95+(.34-pitch)*1.25+lift,person.z-cos*1.9-sin*.23*width);
      desired.set(person.x+sin*reach*Math.cos(pitch-.14)+cos*.59*width,person.y+1.56+Math.sin(pitch-.2)*reach*.9,person.z+cos*reach*Math.cos(pitch-.14)-sin*.59*width);
    }else{
      focus.set(person.x-sin*1.3,person.y+.92+lift,person.z-cos*1.3);
      desired.set(focus.x+sin*Math.cos(pitch)*distance,focus.y+Math.sin(pitch)*distance,focus.z+cos*Math.cos(pitch)*distance);
    }
    const floor=groundHeight(desired.x,desired.z)+1.08;
    desired.y=Math.max(desired.y,floor);
    if(walkingHeight)desired.y=Math.max(floor,walkingHeight(person,desired));
    eye.copy(person);eye.y+=1.17;
    const length=eye.distanceTo(desired),steps=Math.ceil(length/.45);
    let scale=1;
    for(let i=1;i<steps;i++){
      const t=i/steps;sample.lerpVectors(eye,desired,t);
      if(sample.y<groundHeight(sample.x,sample.z)+.21){scale=Math.max(.085,(i-1)/steps);break;}
    }
    if(structureClearance&&length>.001)scale=Math.min(scale,structureClearance(eye,desired)/length);
    camera.position.lerpVectors(eye,desired,scale);camera.lookAt(focus);
  };
}

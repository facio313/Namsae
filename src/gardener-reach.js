import {MathUtils,Quaternion,Vector3} from 'three';
import {point} from './model-form.js';

// The prop mount and the articulated fingertips share this local handle point.
export const handMount=Object.freeze({x:0,y:-.248,z:.044});

export function createArmReach(body,head,arm,{mount=handMount,poleX=.73}={}){
  const upper=arm.elbow.position.clone(),lower=point(mount.x,mount.y,mount.z);
  const upperLength=upper.length(),lowerLength=lower.length();upper.normalize();lower.normalize();
  const dir=new Vector3(),pole=new Vector3(),elbow=new Vector3(),forearm=new Vector3();
  const shoulderRotation=new Quaternion(),elbowRotation=new Quaternion(),inverse=new Quaternion();
  return function reach(target,weight){
    const amount=MathUtils.clamp(weight,0,1);
    if(!amount||!target)return;
    body.worldToLocal(dir.copy(target)).sub(arm.shoulder.position);
    const range=dir.length();if(range<.00001)return;
    dir.divideScalar(range);
    const distance=MathUtils.clamp(range,Math.abs(upperLength-lowerLength)+.025,upperLength+lowerLength-.001);
    const depth=(distance*distance+upperLength*upperLength-lowerLength*lowerLength)/(2*distance);
    const bend=Math.sqrt(Math.max(0,upperLength*upperLength-depth*depth));
    // The working elbow folds out of the torso and back from a root or branch.
    pole.set(poleX,-.24,-.87);pole.addScaledVector(dir,-pole.dot(dir));
    if(pole.lengthSq()<.001){pole.set(0,1,0);pole.addScaledVector(dir,-pole.dot(dir));}
    pole.normalize();
    elbow.copy(dir).multiplyScalar(depth).addScaledVector(pole,bend);
    forearm.copy(dir).multiplyScalar(distance).sub(elbow).normalize();
    shoulderRotation.setFromUnitVectors(upper,elbow.normalize());
    forearm.applyQuaternion(inverse.copy(shoulderRotation).invert());
    elbowRotation.setFromUnitVectors(lower,forearm);
    arm.shoulder.quaternion.slerp(shoulderRotation,amount);
    arm.elbow.quaternion.slerp(elbowRotation,amount);
    if(head){
      const pitch=MathUtils.clamp(-Math.asin(dir.y)*.40,-.38,.43);
      const yaw=MathUtils.clamp(Math.atan2(dir.x,Math.max(.11,dir.z))*.33,-.55,.55);
      head.rotation.x=MathUtils.lerp(head.rotation.x,pitch,amount*.86);
      head.rotation.y=MathUtils.lerp(head.rotation.y,yaw,amount*.69);
    }
  };
}

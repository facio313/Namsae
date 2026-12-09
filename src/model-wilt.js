import * as THREE from 'three';
import {SOIL_RULES} from './farm.js';
import {BotanicalForm} from './botanical-surface.js';
import {leafBlade} from './botanical-leaves.js';

const poses=new WeakMap();
const angles={
  carrot:{blade:.34,petiole:.37},tomato:{blade:.54,petiole:.23},
  pea:{blade:.42,petiole:.21},strawberry:{blade:.48,petiole:.38},
  pumpkin:{blade:.48,petiole:.33},lavender:{blade:.36,petiole:0},
  lettuce:{blade:.47,petiole:0},eggplant:{blade:.57,petiole:.29},corn:{blade:.49,petiole:0}
};

export function wiltForMoisture(moisture){
  if(!Number.isFinite(moisture))return 0;
  const deficit=THREE.MathUtils.clamp(1-moisture/SOIL_RULES.minGrowingMoisture,0,1);
  return deficit*(2-deficit);
}

// Stems that support fruit, flowers or ties are left out of the bend ranges.
// A blade moves first about its own base, then with its supporting petiole.
export class CropForm extends BotanicalForm{
  constructor(palette,cropId,managed){
    super(palette);this.cropId=cropId;this.profile=angles[cropId];this.ranges=managed?[]:null;this.roll=cropId==='corn'?.19:0;
  }
  blade(base,angle,length,width,rise,tint,options){
    const start=this.positions.length;
    leafBlade(this,options?.kind??this.cropId,base,angle,length,width,rise,tint,options);
    this.bend(start,base,angle,this.profile.blade,length,this.roll);
  }
  petiole(start,base,angle){
    this.bend(start,base,angle,this.profile.petiole);
  }
  bend(start,pivot,angle,maximum,reach=0,roll=0){
    if(this.ranges&&maximum)this.ranges.push({start,end:this.positions.length,pivot,angle,maximum,reach,roll});
  }
  addWiltTarget(mesh){
    if(!this.ranges?.length)return;
    const geometry=mesh.geometry,positions=geometry.attributes.position.array,normals=geometry.attributes.normal.array;
    const offset=new Float32Array(positions.length),normalOffset=new Float32Array(normals.length);
    for(const {start,end,pivot,angle,maximum,reach,roll} of this.ranges){
      const ca=Math.cos(angle),sa=Math.sin(angle);
      for(let i=start;i<end;i+=3){
        const x=positions[i]+offset[i]-pivot.x,y=positions[i+1]+offset[i+1]-pivot.y,z=positions[i+2]+offset[i+2]-pivot.z;
        const radial=x*ca+z*sa,side=-x*sa+z*ca;
        // Distal tissue sags more than the stiff midrib near its attachment.
        // A whole petiole rotates rigidly, taking its leaflets with it.
        const t=reach?THREE.MathUtils.clamp(radial/reach,0,1):1;
        const theta=maximum*(reach?t*(1.41-.41*t):1),cs=Math.cos(theta),sn=Math.sin(theta);
        const forward=radial*cs+y*sn,fold=roll*t,across=side*(1-fold);
        const drop=y*cs-radial*sn+Math.abs(side)*fold*.72;
        offset[i]=pivot.x+forward*ca-across*sa-positions[i];
        offset[i+1]=Math.max(Math.min(positions[i+1],.008),pivot.y+drop)-positions[i+1];
        offset[i+2]=pivot.z+forward*sa+across*ca-positions[i+2];
        const nx=normals[i]+normalOffset[i],ny=normals[i+1]+normalOffset[i+1],nz=normals[i+2]+normalOffset[i+2];
        const outward=nx*ca+nz*sa,lateral=-nx*sa+nz*ca,nr=outward*cs+ny*sn;
        normalOffset[i]=nr*ca-lateral*sa-normals[i];
        normalOffset[i+1]=ny*cs-outward*sn-normals[i+1];
        normalOffset[i+2]=nr*sa+lateral*ca-normals[i+2];
      }
    }
    geometry.morphTargetsRelative=true;
    const position=new THREE.BufferAttribute(offset,3);position.name='leaf-wilt';
    geometry.morphAttributes.position=[position];geometry.morphAttributes.normal=[new THREE.BufferAttribute(normalOffset,3)];
    mesh.updateMorphTargets();geometry.computeBoundingSphere();
  }
}

export function managePlantMoisture(plant,mesh,hydration){
  const moisture=typeof hydration==='number'?hydration:hydration?.moisture,target=wiltForMoisture(moisture);
  const initial=Number.isFinite(hydration?.initialWilt)?THREE.MathUtils.clamp(hydration.initialWilt,0,1):target;
  mesh.morphTargetInfluences[0]=initial;poses.set(plant,{mesh,target});
  const release=plant.userData.dispose;
  plant.userData.dispose=()=>{if(poses.delete(plant))release();};
}
export function getPlantWilt(plant){
  return poses.get(plant)?.mesh.morphTargetInfluences[0]??0;
}
// Returns whether there is a transition to advance on subsequent frames.
export function setPlantMoisture(plant,moisture,immediate=false){
  const state=poses.get(plant);if(!state)return false;
  state.target=wiltForMoisture(moisture);
  if(immediate)state.mesh.morphTargetInfluences[0]=state.target;
  return state.mesh.morphTargetInfluences[0]!==state.target;
}
export function updatePlantMoisture(plant,dt){
  const state=poses.get(plant);if(!state)return false;
  const weights=state.mesh.morphTargetInfluences,delta=state.target-weights[0];
  if(!delta)return false;
  if(Number.isFinite(dt)&&dt>0){
    // Exponential recovery is continuous when the soil changes again mid-pose.
    const remaining=delta*Math.exp(-dt*(delta<0?5.0:3.6));
    weights[0]=Math.abs(remaining)<.002?state.target:state.target-remaining;
  }
  return weights[0]!==state.target;
}

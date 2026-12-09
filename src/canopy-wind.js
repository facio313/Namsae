import {Matrix4,Vector2,Vector3} from 'three';
import {careWindBearing,windFlowVector} from './garden-wind.js';
import {careSiteKey,riceParentKey} from './care-address.js';
import {careHabitat} from './plant-care-water.js';
import {nativeAir,soilAt} from './plant-care-state.js';

const bare={settings:{screen:0,shade:0,vent:0},mist:0};

// The weather clock can pause while leaves continue to move. Recalculate
// geographic direction only when the displayed minute or day changes.
export function canopyWind(kind,regionId,farm,covered=false){
  const value=new Vector2(),site={address:{kind,regionId},covered},uniform={value},cache=new Map();
  let last=-1,state=null,revision=-1,epoch=0,weather;
  function update(conditions){
    const valid=Number.isFinite(conditions?.hour)&&Number.isFinite(conditions.day)&&Number.isFinite(conditions.minute);
    const clock=valid?(conditions.day*24+conditions.hour)*60+conditions.minute:last;
    const care=farm?.plantCare,changed=state!==care||revision!==care?.revision;
    if(clock===last&&!changed&&(!valid||conditions.weatherId===weather?.weatherId))return false;
    if(valid){
      const flow=windFlowVector(careWindBearing(site,conditions));value.set(flow.x,flow.z);weather=conditions;
    }
    last=clock;state=care;revision=care?.revision;epoch++;cache.clear();return true;
  }
  function exposure(address){
    const soil=state?.soils;if(!soil)return 1;
    const key=careSiteKey(address);if(cache.has(key))return cache.get(key);
    const shared=riceParentKey(key);
    if(!soil[key]&&!(shared&&soil[shared])){cache.set(key,1);return 1;}
    const actual={...careHabitat(farm,key,{covered}),key,address,moisture:.5};
    const local=soilAt(state,key,farm.elapsed,actual);
    const adjusted=local.settings.screen||local.settings.shade||local.settings.vent?
      nativeAir(actual,weather,local,farm.elapsed).wind/nativeAir(actual,weather,bare,farm.elapsed).wind:1;
    cache.set(key,adjusted);return adjusted;
  }
  update({day:1,hour:8,minute:24,weatherId:'clear',temperature:19,humidity:62});
  return {uniform,update,exposure,get epoch(){return epoch;}};
}

export const canopyWindGLSL=`
uniform vec2 canopyFlow;
vec2 canopyBend(vec2 wave){
  vec2 drift=canopyFlow*wave.x+vec2(-canopyFlow.y,canopyFlow.x)*wave.y;
  mat2 basis=mat2(modelMatrix[0].xz,modelMatrix[2].xz);
  #ifdef USE_INSTANCING
    basis=basis*mat2(instanceMatrix[0].xz,instanceMatrix[2].xz);
  #endif
  float determinant=basis[0].x*basis[1].y-basis[1].x*basis[0].y;
  return vec2(drift.x*basis[1].y-drift.y*basis[1].x,drift.y*basis[0].x-drift.x*basis[0].y)/determinant;
}
`;

// Invert the horizontal world basis once per specimen query. Its native
// placement can rotate both the bed and the individual hill. Nonuniform
// scales in the two directions must not turn a geographic wind with it.
export function canopyLocalBend(mesh,instance,flow){
  mesh.updateWorldMatrix(true,false);
  const matrix=instance?new Matrix4().multiplyMatrices(mesh.matrixWorld,instance):mesh.matrixWorld;
  const m=matrix.elements,det=m[0]*m[10]-m[8]*m[2];
  const xx=m[10]/det,xz=-m[8]/det,zx=-m[2]/det,zz=m[0]/det;
  return (p,along,across)=>{
    const {x,y:z}=flow.value,dx=x*along-z*across,dz=z*along+x*across;
    p.x+=dx*xx+dz*xz;p.z+=dx*zx+dz*zz;
  };
}

// The three outdoor stations share one plant material. Their small fixed
// array keeps the existing draw calls while retaining independent screens.
export function stationShelters(count){
  const markers={value:Array.from({length:count},()=>new Vector3(1e6,1e6,1))},at=new Vector3();
  const glsl=`uniform vec3 canopyStations[${count}];
float localStationAir(){
  for(int i=0;i<${count};i++){
    if(distance(modelMatrix[3].xz,canopyStations[i].xy)<.006)return canopyStations[i].z;
  }
  return 1.;
}`;
  return {markers,glsl,set(i,mesh,factor){
    const marker=markers.value[i];if(!mesh){marker.set(1e6,1e6,1);return;}
    mesh.getWorldPosition(at);marker.set(at.x,at.z,factor);
  }};
}

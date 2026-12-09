import {createOutdoorFauna,OUTDOOR_HABITATS} from './outdoor-fauna.js';
import {createOutdoorOrbit} from './outdoor-orbit.js';
import * as THREE from 'three';
import {ISLAND_LAYOUT,ISLAND_SEA,ISLAND_NAME,ISLAND_SPAWN,ISLAND_STATIONS,islandCanWalk,islandFooting,islandGround,islandOnDock,nearestIslandStation} from './island-layout.js';
import {addVolcanicLand} from './volcanic-land.js';
import {createIslandPlants} from './volcanic-fruit-3d.js';
import {getVolcanicConditions,getVolcanicPlots} from './volcanic-garden.js';
import {createVolcanicWork} from './volcanic-work.js';
import {createSky} from './sky.js';
import {createPathGuide} from './path-guide.js';
import {createPrecipitation} from './seasonal-landscape.js';
import {disposeGroup} from './world-geometry.js';

export function createVolcanicIsland(region,{farm,volcanicGarden,avatar}){
  const scene=new THREE.Scene();scene.fog=new THREE.Fog('#d1c8b5',18,80);
  scene.name=ISLAND_NAME;
  const hemi=new THREE.HemisphereLight('#f1ebd6','#a9927a',1.45),sun=new THREE.DirectionalLight('#ffdfac',2);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-21,right:21,top:21,bottom:-21,near:.5,far:65});
  sun.shadow.bias=-.00034;sun.shadow.normalBias=.032;scene.add(hemi,sun,sun.target);
  const sky=createSky(scene,hemi,sun),land=addVolcanicLand(scene,ISLAND_LAYOUT),plants=createIslandPlants(scene,ISLAND_LAYOUT,farm);
  const fauna=createOutdoorFauna(scene,'island');
  const guide=createPathGuide(scene),rain=createPrecipitation(scene,(x,z,out)=>{
    const ground=islandFooting(x,z);out.water=ground<ISLAND_SEA;out.y=out.water?ISLAND_SEA:ground;
  }),work=avatar?createVolcanicWork(scene,avatar,ISLAND_LAYOUT):null;
  const orbit=createOutdoorOrbit(islandGround);
  const listener=new THREE.Vector3(ISLAND_SPAWN.x,ISLAND_LAYOUT.dock.y,ISLAND_SPAWN.z),rayPoint=new THREE.Vector3();
  function camera(cam,avatar,yaw,pitch,distance,mode='wide',_photo=false,habitatLens=null){
    listener.copy(avatar);
    if(habitatLens)habitatLens(cam,avatar,yaw,pitch,distance,islandGround);
    else orbit(cam,avatar,yaw,pitch,distance,mode);
    work?.frameCamera?.(cam);cam.updateMatrixWorld();sky.follow(cam,avatar);
  }
  function pick(raycaster){
    const ray=raycaster.ray;
    if(ray.direction.y>.17)return null;
    // Sample the same sloping shoreline the feet follow. Stop at the first
    // surface, including water that hides the land beyond it.
    let previous=0;
    for(let at=.35;at<84;at+=.40){
      ray.at(at,rayPoint);
      if(rayPoint.y>Math.max(ISLAND_LAYOUT.seaY,islandFooting(rayPoint.x,rayPoint.z))){previous=at;continue;}
      let lo=previous,hi=at;
      for(let i=0;i<6;i++){
        const mid=(lo+hi)/2;ray.at(mid,rayPoint);
        if(rayPoint.y>Math.max(ISLAND_LAYOUT.seaY,islandFooting(rayPoint.x,rayPoint.z)))lo=mid;else hi=mid;
      }
      ray.at(hi,rayPoint);const {x,z}=rayPoint,point=rayPoint.clone();
      const basin=ISLAND_LAYOUT.pits.find(p=>Math.hypot(x-p.x,z-p.z)<p.r+.13);
      let id=basin?.id;
      if(Math.abs(x-ISLAND_LAYOUT.net.x)<2.65&&Math.abs(z-ISLAND_LAYOUT.net.z)<1.16)id='isle-net';
      if(islandOnDock(x,z)&&z>25.6||Math.abs(x+6.40)<1.15&&Math.abs(z-27.1)<2.05)id='isle-dock';
      if(Math.hypot(x-ISLAND_LAYOUT.lookout.x,z-ISLAND_LAYOUT.lookout.z)<.95)id='isle-lookout';
      if(id)return {station:ISLAND_STATIONS.find(s=>s.id===id),point};
      return islandCanWalk(x,z)?{land:point,point}:null;
    }
    return null;
  }
  function faceStation(station){
    if(station.id==='isle-dock')return {x:-6.4,z:27.1};
    if(station.id==='isle-lookout')return {x:-24,z:-20};
    if(station.id==='isle-net')return ISLAND_LAYOUT.net;
    return ISLAND_LAYOUT.pits.find(p=>p.id===station.id);
  }
  function sync(){plants.sync(getVolcanicPlots(volcanicGarden,farm));}
  function inspectCultivar(stationId){
    const index=ISLAND_LAYOUT.pits.findIndex(p=>p.id===stationId);
    const current=volcanicGarden.plots[index],visible=plants.inspectCultivar(stationId);
    return visible&&current?.fruitId===visible.cropId&&current.varietyId===visible.varietyId?visible:null;
  }
  function update(dt,time,conditions,player=listener){
    fauna.update(dt,time,conditions,player);
    sky.update('coast',conditions,time);land.update(time,conditions);plants.update(time,conditions);
    rain(dt,time,listener,conditions,'island');
  }
  sync();update(0,0,getVolcanicConditions(farm));
  return {kind:'island',careSoilMesh:()=>plants.soilMesh,careSoilPoint:site=>plants.soilAt(site.slot),careOccluders(){return [land.ground].filter(Boolean);},careSight(cam,sites,center){if(cam)sky.follow(cam,center);},setSceneryLight:land.setSceneryLight,outdoors:true,fauna,habitat:OUTDOOR_HABITATS.island,regionId:region,name:ISLAND_NAME,scene,spawn:{...ISLAND_SPAWN},stations:ISLAND_STATIONS,
    canWalk:islandCanWalk,groundHeight:islandFooting,nearest:nearestIslandStation,pick,camera,sync,update,guide,faceStation,work,
    inspectCultivar,
    dispose(){fauna.dispose();work?.dispose();land.dispose();plants.dispose();sun.shadow.dispose();disposeGroup(scene);}};
}

import * as THREE from 'three';
import {createOutdoorFauna,OUTDOOR_HABITATS} from './outdoor-fauna.js';
import {createOutdoorOrbit} from './outdoor-orbit.js';
import {MIST_BEDS,MIST_SPAWN,MIST_STATIONS,mistCanWalk,mistGround,mistSurface,mistWaterY} from './mist-layout.js';
import {createMistLandscape} from './mist-landscape.js';
import {createMistPlants} from './mist-plants.js';
import {createMistWork} from './mist-work.js';
import {getMistConditions,getMistPlots} from './mist-garden.js';
import {createSky} from './sky.js';
import {createPathGuide} from './path-guide.js';
import {createPrecipitation} from './seasonal-landscape.js';
import {disposeGroup} from './world-geometry.js';

export function createMistRoom(region,{farm,mistGarden,avatar}){
  const scene=new THREE.Scene();scene.name='비안개숲';scene.fog=new THREE.Fog('#bad1bd',17,77);
  const hemi=new THREE.HemisphereLight('#e5f1dd','#73856b',1.5),sun=new THREE.DirectionalLight('#ffe2ae',2.1);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:.5,far:70});
  sun.shadow.bias=-.00034;sun.shadow.normalBias=.032;scene.add(hemi,sun,sun.target);
  const sky=createSky(scene,hemi,sun),land=createMistLandscape(scene),plants=createMistPlants(scene,MIST_BEDS,farm);
  const fauna=createOutdoorFauna(scene,'mist');
  const guide=createPathGuide(scene),rain=createPrecipitation(scene,(x,z,out)=>{
    out.water=mistSurface(x,z)==='water';out.y=out.water?mistWaterY(z):mistGround(x,z);
    land.rainSurface(x,z,out);
  }),orbit=createOutdoorOrbit(mistGround),walkingOrbit=createOutdoorOrbit(mistGround,null,land.walkingHeight);
  const work=avatar?createMistWork(scene,avatar,plants):null;
  const listener=new THREE.Vector3(MIST_SPAWN.x,mistGround(MIST_SPAWN.x,MIST_SPAWN.z),MIST_SPAWN.z);
  const photoFocus=new THREE.Vector3();
  function camera(cam,at,yaw,pitch,distance,mode='wide',photo=false,habitatLens=null){
    listener.copy(at);
    if(habitatLens)habitatLens(cam,at,yaw,pitch,distance,mistGround);
    else (photo?orbit:walkingOrbit)(cam,at,yaw,pitch,distance,mode);
    work?.frameCamera(cam);cam.updateMatrixWorld();
    if(photo){photoFocus.copy(at);photoFocus.y+=.92;}
    cam.userData.gardenPhotoFocus=photo?photoFocus:null;
    land.updateCamera?.(cam,at);sky.follow(cam,at);
  }
  function nearest(x,z){
    let best=null,range=1.68;
    for(const station of MIST_STATIONS){const d=Math.hypot(x-station.x,z-station.z);if(d<range){range=d;best=station;}}
    return best;
  }
  function pick(raycaster){
    const hit=raycaster.intersectObject(land.ground,false)[0];
    if(!hit)return null;
    const {x,z}=hit.point;
    const bed=MIST_BEDS.find(b=>Math.abs(x-b.x)<=b.width/2+.12&&Math.abs(z-b.z)<=b.depth/2+.15);
    const station=bed?MIST_STATIONS.find(s=>s.id===bed.id):nearest(x,z);
    if(station)return {station,point:hit.point};
    return mistCanWalk(x,z)?{land:hit.point,point:hit.point}:null;
  }
  function faceStation(s){
    return MIST_BEDS.find(b=>b.id===s.id)??(s.id==='mist-drain'?{x:5.9,z:4.85}:s.id==='mist-lookout'?{x:-2,z:-16}:{x:-.5,z:20.4});
  }
  function sync(){
    plants.sync(getMistPlots(mistGarden,farm));
    land.update(0,lastTime,getMistConditions(farm),mistGarden);
  }
  function inspectCultivar(stationId){
    const index=MIST_BEDS.findIndex(b=>b.id===stationId);
    const current=mistGarden.plots[index],visible=plants.inspectCultivar(stationId);
    return visible&&current?.cropId===visible.cropId&&current.varietyId===visible.varietyId?visible:null;
  }
  let lastTime=0;
  function update(dt,time,conditions,player=listener){
    fauna.update(dt,time,conditions,player);
    lastTime=time;sky.update('meadow',conditions,time);land.update(dt,time,conditions,mistGarden);
    plants.update(dt,time,conditions);rain(dt,time,listener,conditions,'mist');
  }
  sync();update(0,0,getMistConditions(farm));
  const frames=MIST_BEDS.map((_,i)=>[land.shadeMesh(i),...land.shadeFrame(i)]);
  const sightObstacles=[land.ground,...frames.flat()];
  return {kind:'mist',careFixtures:site=>frames[site.slot]??[],careSoilMesh:site=>land.soilMesh(site.slot),careSoilPoint:site=>plants.workTarget(site.slot)?.root,careOccluders(){return sightObstacles;},careSight(cam,sites,center){if(cam){land.updateCamera?.(cam,null);sky.follow(cam,center);}},setSceneryLight:land.setSceneryLight,outdoors:true,fauna,habitat:OUTDOOR_HABITATS.mist,regionId:region,name:'비안개숲',scene,spawn:{...MIST_SPAWN},stations:MIST_STATIONS,
    canWalk:mistCanWalk,groundHeight:mistGround,surfaceKind:mistSurface,nearest,pick,camera,sync,update,guide,faceStation,work,
    inspectCultivar,
    animateWork(dt){land.update(dt,lastTime,getMistConditions(farm),mistGarden);},
    dispose(){fauna.dispose();work?.dispose();plants.dispose();land.dispose();sun.shadow.dispose();disposeGroup(scene);}};
}

import * as THREE from 'three';
import {CROPS} from './farm.js';
import {cottageMaterial} from './cottage-material.js';
import {tileStove} from './cottage-stove.js';
import {bedLinens,hearthRug,windowLinens} from './cottage-textiles.js';
import {cottageOutlook} from './cottage-outlook.js';
import {daylightAtHeight,gardenOrbit} from './sky-orbit.js';
import {COTTAGE_YAW} from './cottage-steps.js';
import {gardenProp} from './garden-props.js';
import {createPlant} from './model-crops.js';
import {makeBorderPlant} from './model-border-flowers.js';
import {COTTAGES,COTTAGE_TRAY,ROOM_SPAWN,ROOM_STATIONS,nearestRoomStation,roomCanWalk} from './cottage-layout.js';
import {roomFloor,roomPart,roomWall} from './cottage-shell.js';
import {furnitureCutaway} from './cottage-cutaway.js';
import {cottageBed,cottageDesk,cottageExhibition,cottageShelf} from './cottage-furniture.js';
import {createTravelCaseDisplay} from './travel-case-model.js';
import {createTravelCaseWork} from './travel-case-work.js';
import {getTravelCase} from './travel-plants.js';
import {makeHarvestWreath} from './harvest-wreath.js';
import {createFlowerVase} from './cut-flower-3d.js';
import {createWindowBasilDisplay} from './window-basil-3d.js';
import {createProduceStoreDisplay} from './produce-store-3d.js';
import {createSeedTrayDisplay} from './seed-tray-3d.js';

export function shelfSamples(regionId,archive){
  const collected=archive?.gardens?.[regionId]?.samples??{};
  return Object.values(CROPS).filter(crop=>crop.regionId===regionId).flatMap(crop=>
    ['standard','early'].map(varietyId=>Object.hasOwn(collected,crop.id+'/'+varietyId)?{cropId:crop.id,varietyId}:null));
}
function reachableVisible(mesh){
  while(mesh){if(!mesh.visible)return false;mesh=mesh.parent;}
  return true;
}

/** A second scene shares the game's WebGL renderer, controller, camera and
 * gardener. Only room-owned models are released when the gardener goes out. */
export function createCottageRoom(regionId,{produceStore,windowBasil,rainGarden,archive,transplant,seedTrays,travelPlants,harvestExchange,farm,avatar}={}) {
  const p=COTTAGES[regionId],scene=new THREE.Scene(),object=new THREE.Group(),material=cottageMaterial(p);
  scene.name=p.name;object.name=p.name+' interior';scene.add(object);
  const background=new THREE.Color(p.dark).multiplyScalar(.47);
  scene.background=background;scene.fog=new THREE.Fog(background,17,45);
  const ambient=new THREE.HemisphereLight('#edefe0','#9c826a',1.36);
  const sun=new THREE.DirectionalLight('#ffedca',2.1);sun.position.set(-3,8,5);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.layers.enable(3);
  Object.assign(sun.shadow.camera,{left:-6.6,right:6.6,top:6.6,bottom:-6.6,near:.4,far:27});
  sun.shadow.bias=-.00027;sun.shadow.normalBias=.010;
  const windowLight=new THREE.DirectionalLight('#d9e6dc',.83);windowLight.position.set(2,4,-6);
  const fire=new THREE.PointLight('#ffad62',1.5,5.5,2);fire.position.set(-3.62,.49,2.47);
  const lampLight=new THREE.PointLight('#ffc47c',0,7.4,2);lampLight.position.set(3.57,1.16,-2.61);
  scene.add(ambient,sun,sun.target,windowLight,fire,lampLight);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(120,120),new THREE.MeshStandardMaterial({color:background,roughness:1}));
  ground.rotation.x=-Math.PI/2;ground.position.y=-.30;ground.receiveShadow=true;ground.name='Outside the cutaway';object.add(ground);
  const floor=roomFloor(material,p);hearthRug(floor,regionId);object.add(floor);
  const walls={};
  for(const [side,x,z,yaw] of [['north',0,-3.34,0],['west',-4.46,0,Math.PI/2],['east',4.46,0,-Math.PI/2],['south',0,3.34,Math.PI]]){
    const wall=new THREE.Group();wall.name=side+' cutaway';
    const frame=roomWall(material,p,regionId,side);frame.castShadow=false;wall.add(frame);
    // The roof and walls still stop sunlight when the camera cuts them away.
    const occluder=new THREE.Mesh(frame.geometry,material);occluder.castShadow=true;occluder.layers.set(3);
    occluder.position.set(x,0,z);occluder.rotation.y=yaw;object.add(occluder);
    wall.position.set(x,0,z);wall.rotation.y=yaw;object.add(wall);walls[side]=wall;
  }
  const ceiling=new THREE.Mesh(new THREE.PlaneGeometry(8.96,6.78),new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  ceiling.name='직사광을 가리는 지붕';ceiling.rotation.x=Math.PI/2;ceiling.position.y=2.905;ceiling.layers.set(3);ceiling.castShadow=true;object.add(ceiling);
  windowLinens(walls.north,[[-2.805,1.79,1.83,1.23],[2.735,1.783,1.65,1.21]],p.linen);
  const outlook=cottageOutlook(walls,regionId);
  const doors=roomPart(material,'Threshold and woven doormat',m=>{
    m.box(0,.019,3.17,1.56,.044,.36,p.wood);
    m.box(0,.018,2.81,1.17,.028,.51,p.linen);
    for(let k=0;k<5;k++)m.box((k-2)*.19,.035,2.81,.026,.004,.42,p.accent);
    for(const x of [-.42,.42])m.box(x,.036,2.81,.038,.004,.43,p.dark);
  });
  const doorLeaf=roomPart(material,'Open cottage door',m=>{
    m.box(-.687,1.02,.60,.11,2.01,1.13,p.accent,[0,.18,0]);
    m.ball(-.555,1.02,1.045,.041,.041,.041,'#c39858');
  });
  doorLeaf.userData.station=ROOM_STATIONS[4];walls.south.add(doorLeaf);
  const bed=cottageBed(material,p),{shelf,base:trayBench}=cottageShelf(material,p),desk=cottageDesk(material,p);
  bedLinens(bed,regionId);
  gardenProp(desk,'lantern',.85,.858,-.22,.365,-.35);
  const wick=new THREE.Mesh(new THREE.SphereGeometry(.021,12,9),new THREE.MeshBasicMaterial({color:'#ffcf83',toneMapped:false}));
  wick.scale.y=1.55;wick.position.set(.85,1.032,-.22);desk.add(wick);
  gardenProp(desk,'chair',.65,0,1.015,.91,Math.PI-.12);
  const brush=gardenProp(walls.west,'broom',-1.21,0,.18,1.27,-.05);brush.rotation.z=.135;
  const exhibition=cottageExhibition(material,p,regionId),stove=tileStove(p);
  const furniture=[bed,shelf,desk,exhibition,doors],samples=new THREE.Group(),display=new THREE.Group();
  for(const [i,mesh] of furniture.entries()){mesh.userData.station=ROOM_STATIONS[i];object.add(mesh);}
  samples.name='Donated cultivar specimens';display.name='Regional flower arrangement';
  samples.userData.station=ROOM_STATIONS[1];display.userData.station=ROOM_STATIONS[3];
  object.add(stove,samples,display);
  const syncVase=regionId==='meadow'?createFlowerVase(display,material):null;
  const trayMount=new THREE.Group();trayMount.userData.station=ROOM_STATIONS[1];trayBench.userData.station=ROOM_STATIONS[1];
  object.add(trayMount,trayBench);
  const crates=produceStore&&!produceStore.readOnly?createProduceStoreDisplay(shelf,material,produceStore,regionId,farm):null;
  const tray=seedTrays?createSeedTrayDisplay(trayMount,regionId,seedTrays,COTTAGE_TRAY):null;
  const basil=windowBasil?createWindowBasilDisplay(object,windowBasil,regionId,ROOM_STATIONS.find(s=>s.id==='cottage-basil')):null;
  const flowers=makeBorderPlant(p.flower,'bloom',1,material).mesh;
  flowers.scale.set(.75,.77,.44);flowers.position.set(3.83,.998,.52);display.add(flowers);
  const travel=travelPlants?createTravelCaseDisplay(object,p):null;
  if(travel)travel.object.userData.station=ROOM_STATIONS.find(s=>s.id==='cottage-case');
  const work=travel&&avatar?createTravelCaseWork(scene,avatar,travel):null;
  const furnitureSight=furnitureCutaway([stove,shelf,desk,bed,exhibition,...(travel?[travel.object]:[])]);
  const pickable=[...furniture,...(basil?[basil.object]:[]),...(travel?[travel.object]:[]),samples,trayBench,trayMount,display,stove,...Object.values(walls),floor];
  const focus=new THREE.Vector3(),hits=[];
  let shelfKey=null,guestKey=null,guest=null,wreath=null,disposed=false;
  function sync(){
    syncVase?.(rainGarden,farm);
    // The exchange restores only complete, locally awarded keepsakes. A room
    // with no award needs no geometry, material, or invisible placeholder.
    if(harvestExchange?.awards?.[regionId]){
      if(!wreath){wreath=makeHarvestWreath(material,regionId);wreath.userData.station=ROOM_STATIONS[3];walls.north.add(wreath);}
    }else if(wreath){wreath.removeFromParent();wreath.geometry.dispose();wreath=null;}
    crates?.sync();tray?.sync();basil?.sync();if(travel)travel.sync(getTravelCase(travelPlants,farm,regionId));
    const items=shelfSamples(regionId,archive),key=items.map(v=>v?v.cropId+'/'+v.varietyId:'').join(',');
    if(key!==shelfKey){
      shelfKey=key;
      for(const old of [...samples.children]){old.removeFromParent();old.userData.dispose();}
      items.forEach((v,i)=>{
        if(!v)return;
        const crop=createPlant(v.cropId,.83,97+i,v.varietyId),size=new THREE.Box3().setFromObject(crop,true).getSize(new THREE.Vector3());
        crop.scale.multiplyScalar(Math.min(.48/Math.max(size.x,size.z),.47/size.y));
        crop.position.set(-1.049+(i%3)*.685,i<3?.673:1.273,-2.83);samples.add(crop);
      });
    }
    const records=Object.values(transplant?.ledger??{}).filter(r=>r.destinationRegion===regionId);
    const last=records.sort((a,b)=>b.lastDay-a.lastDay)[0];
    const next=last?last.cropId+'/'+last.varietyId:null;
    if(next===guestKey)return;
    guestKey=next;
    if(guest){guest.removeFromParent();guest.userData.dispose();guest=null;}
    if(last){
      guest=createPlant(last.cropId,.52,117,last.varietyId);
      guest.name='Adapted '+last.cropId;
      const size=new THREE.Box3().setFromObject(guest,true).getSize(new THREE.Vector3());
      guest.scale.multiplyScalar(Math.min(.29/Math.max(size.x,size.z),.27/size.y));guest.position.set(1.92,.884,-2.09);
      desk.add(guest);guest.position.sub(desk.position);
    }
  }
  let basilLook=null;
  function camera(cam,avatarPosition,yaw,pitch,distance){
    if(basilLook&&Math.hypot(avatarPosition.x-basilLook.x,avatarPosition.z-basilLook.z)<.06){
      basil.frameBottle(cam,focus);
      return;
    }
    basilLook=null;
    const elevation=THREE.MathUtils.clamp(pitch,.29,1.08),radius=THREE.MathUtils.clamp(distance,4.7,15);
    focus.set(avatarPosition.x*.79,1.01,avatarPosition.z*.79-.29);
    cam.position.set(focus.x+Math.sin(yaw)*Math.cos(elevation)*radius,focus.y+Math.sin(elevation)*radius,
      focus.z+Math.cos(yaw)*Math.cos(elevation)*radius);
    cam.lookAt(focus);cam.updateMatrixWorld(true);work?.frameCamera(cam);
    walls.north.visible=cam.position.z> -3.14;walls.south.visible=cam.position.z<3.14;
    walls.west.visible=cam.position.x> -4.25;walls.east.visible=cam.position.x<4.25;
    furnitureSight(cam,avatarPosition);
    samples.visible=shelf.visible;display.visible=exhibition.visible;
  }
  // The character's sightline may have hidden the whole propagation shelf.
  // Inspect the actual tray and retain its surrounding cabinet in the macro
  // view. Restore exactly the previous furniture cutaway on the way out.
  let savedCareSight=null;
  function careSight(cam,sites){
    if(!cam){if(savedCareSight)for(const [o,visible] of savedCareSight)o.visible=visible;savedCareSight=null;return;}
    if(!savedCareSight)savedCareSight=[...Object.values(walls),shelf,samples,trayMount,...(travel?[travel.object]:[])].map(o=>[o,o.visible]);
    walls.north.visible=cam.position.z>-3.14;walls.south.visible=cam.position.z<3.14;
    walls.west.visible=cam.position.x>-4.25;walls.east.visible=cam.position.x<4.25;
    if(sites.some(s=>s.kind==='tray')){shelf.visible=true;samples.visible=true;trayMount.visible=true;}
    if(travel&&sites.some(s=>s.kind==='case'))travel.object.visible=true;
  }
  function pick(raycaster){
    hits.length=0;
    raycaster.intersectObjects(pickable,true,hits);
    for(const hit of hits){
      if(!reachableVisible(hit.object))continue;
      let mesh=hit.object;
      while(mesh&&!mesh.userData.station)mesh=mesh.parent;
      if(mesh)return {station:mesh.userData.station};
      if(hit.object.parent===walls.south&&Math.abs(hit.point.x)<.75&&hit.point.y<2.14)
        return {station:ROOM_STATIONS[4]};
      if((hit.object===floor||hit.object.userData.walkableRug)&&roomCanWalk(hit.point.x,hit.point.z))return {land:{x:hit.point.x,z:hit.point.z}};
      break;
    }
    return null;
  }
  const daySky=new THREE.Color('#f6ead1'),lowSun=new THREE.Color('#ffad69');
  const solar=new THREE.Vector3(),lunar=new THREE.Vector3(),upAxis=new THREE.Vector3(0,1,0);
  let lastClock='',phase=0;
  function update(dt,time,conditions={}){
    travel?.update(dt);
    const clock=[conditions.day,conditions.seasonId,conditions.seasonDay,conditions.hour,conditions.minute].join('/');
    if(clock!==lastClock){
      lastClock=clock;phase=gardenOrbit(regionId,conditions,solar,lunar);
      solar.applyAxisAngle(upAxis,-COTTAGE_YAW);lunar.applyAxisAngle(upAxis,-COTTAGE_YAW);
    }
    const elevation=solar.y,daylight=daylightAtHeight(elevation);
    const overcast={rain:.86,mist:.65,snow:.78,cloudy:.60}[conditions.weatherId]??.12;
    const warm=(1-THREE.MathUtils.smoothstep(elevation,.12,.70))*daylight;
    outlook.update(daylight,conditions.weatherId,time);
    ambient.intensity=.26+1.18*daylight+overcast*.19*daylight;
    ambient.color.set('#a3b5cb').lerp(daySky,daylight);
    windowLight.intensity=.12+daylight*(.48+overcast*.14);
    sun.position.copy(elevation>0?solar:lunar).multiplyScalar(10.5);
    sun.color.set(elevation>0?'#fff1d7':'#b6d1ff').lerp(lowSun,warm*.80);
    sun.intensity=(1-overcast*.78)*(elevation>0?daylight*THREE.MathUtils.smoothstep(elevation,0,.06)*3.27:
      .22*phase*THREE.MathUtils.smoothstep(lunar.y,0,.19));
    scene.environmentIntensity=.056+daylight*(.23+overcast*.08);
    const dusk=1-THREE.MathUtils.smoothstep(daylight*(1-overcast*.34),.18,.80);
    lampLight.intensity=dusk*4.85;wick.visible=dusk>.14;
    stove.userData.burn(time);
    fire.intensity=1.26+(1-daylight)*.81+.10*Math.sin(time*3.2)+.07*Math.sin(time*6.7);
  }
  sync();
  return {
    careSoilPoint(site){return site.kind==='tray'?tray?.soilAt(site.slot):site.kind==='case'?travel?.soilAt():null;},
    careSpecimen(site){
      const mesh=site.kind==='tray'?tray?.plantAt(site.slot):site.kind==='case'?travel?.specimen:null;
      if(!mesh)return null;
      const root=mesh.getWorldPosition(new THREE.Vector3());
      const traySite=site.kind==='tray',soilRoot=traySite?tray.soilAt(site.slot):travel.soilAt();
      return {parts:[{mesh,floor:root.y-.003}],root,soilRoot,
        soilHeight:traySite?(x,z)=>tray.soilHeight(site.slot,x,z):(x,z)=>travel.soilHeight(x,z)};
    },
    inspectBasilBottle(avatarPosition){
      if(!basil||nearestRoomStation(avatarPosition.x,avatarPosition.z)?.id!=='cottage-basil')return false;
      basilLook={x:avatarPosition.x,z:avatarPosition.z};return true;
    },
    closeBasilView(){basilLook=null;},
    kind:'cottage',careSight,careFixtures(site){
      if(site.kind!=='tray')return [];
      const fixtures=[shelf,trayBench];samples.traverse(node=>{if(node.isMesh)fixtures.push(node);});return fixtures;
    },
    careOccluders(){return [...Object.values(walls),floor,bed,shelf,trayBench,samples,desk,exhibition,stove,...(travel?[travel.object]:[])];},regionId,scene,object,work,renderOutlook:outlook.render,animateWork(dt){travel?.update(dt);},spawn:{...ROOM_SPAWN},stations:ROOM_STATIONS,
    canWalk:roomCanWalk,groundHeight:()=>0,nearest:nearestRoomStation,pick,camera,sync,update,
    dispose(retainMaterials){
      if(disposed)return;
      disposed=true;
      const geometries=new Set(),materials=new Set();
      outlook.dispose();work?.dispose();basil?.dispose();travel?.dispose(materials);tray?.dispose(materials);
      object.traverse(n=>{if(n.userData.sharedScannedProp)return;if(n.geometry)geometries.add(n.geometry);if(n.material)materials.add(n.material);});
      for(const g of geometries)g.dispose();
      if(retainMaterials)retainMaterials(materials);
      else for(const m of materials)m.dispose();
      sun.shadow.dispose();object.clear();scene.remove(object,ambient,sun,sun.target,windowLight,fire,lampLight);
    }
  };
}

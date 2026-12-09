import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {findPath,clearSegment} from '../src/navigation.js';
import {COTTAGES,ROOM_SPAWN,ROOM_STATIONS,roomCanWalk,nearestRoomStation} from '../src/cottage-layout.js';
import {createCottageRoom} from '../src/cottage-room.js';
import {restoreArchive} from '../src/seed-archive.js';
import {createFarm} from '../src/farm.js';
import {restoreTravelPlants} from '../src/travel-plants.js';

test('the view through a newly revealed wall is captured immediately in the current weather',()=>{
  const room=createCottageRoom('coast'),cam=new THREE.PerspectiveCamera(44,1,.1,160);
  const player=new THREE.Vector3(0,0,1.4),garden=new THREE.Scene(),captures=[];
  let target=null;
  const gpu={getRenderTarget:()=>target,setRenderTarget:t=>{target=t;},render(){captures.push(target.texture.name);}};
  const refresh=weatherId=>room.renderOutlook(gpu,garden,{day:5,seasonId:'spring',weatherId,hour:12},()=>{});
  try{
    const face=yaw=>room.camera(cam,player,yaw,.49,8.5);
    face(0);refresh('clear');refresh('clear');
    assert.deepEqual(captures,['coast north window landscape']);
    refresh('rain');refresh('rain');
    assert.deepEqual(captures.slice(1),['coast north window landscape']);
    face(Math.PI);refresh('rain');refresh('rain');
    assert.deepEqual(captures.slice(2),['coast south window landscape']);
    face(0);refresh('rain');assert.equal(captures.length,3);assert.equal(target,null);
  }finally{room.dispose();}
});

test('the entrance and every furniture approach connect around solid obstacles on the actual navigation grid',()=>{
  const points=[ROOM_SPAWN,...ROOM_STATIONS];
  for(const a of points)for(const b of points){
    const steps=findPath(a,b,roomCanWalk);
    assert.ok(steps.length>0);assert.deepEqual(steps.at(-1),b);
    let current=a;
    for(const next of steps){assert.ok(clearSegment(current,next,roomCanWalk));current=next;}
  }
  for(const s of ROOM_STATIONS)assert.equal(nearestRoomStation(s.x,s.z),s);
  for(const [x,z] of [[4.3,0],[0,-3.4],[-3.2,-1.4],[-.36,-2.32],[2.72,-2.4],[3.37,-1.44],[3.76,.84],[-3.62,1.8],[.68,2.70]]){
    assert.equal(roomCanWalk(x,z),false);assert.equal(nearestRoomStation(x,z),null);
  }
  assert.equal(nearestRoomStation(0,.22),null);
});

test('in all three interiors actual furniture, seedlings, the open doorway and empty floor can be picked separately',()=>{
  for(const region of Object.keys(COTTAGES)){
    const trays={gardens:{[region]:{cells:[{cropId:'pea',varietyId:'early',growth:.34},null,null]}}};
    const room=createCottageRoom(region,{seedTrays:trays});
    try{
      room.scene.updateMatrixWorld(true);
      function pickDown(x,z){return room.pick(new THREE.Raycaster(new THREE.Vector3(x,6,z),new THREE.Vector3(0,-1,0)));}
      for(const [i,[x,z]] of [[-3.23,-1.47],[-.36,-2.87],[2.72,-2.45],[3.75,.84],[0,2.81]].entries()){
        assert.equal(pickDown(x,z)?.station,room.stations[i]);
      }
      assert.equal(pickDown(-.916,-2.32)?.station,room.stations[1]);
      assert.equal(pickDown(-3.62,1.8),null);
      const ground=pickDown(-1,.8);
      assert.ok(Math.hypot(ground.land.x+1,ground.land.z-.8)<.001);
      const aim=(x,z)=>room.pick(new THREE.Raycaster(new THREE.Vector3(x,1.44,z),new THREE.Vector3(0,0,1)));
      assert.equal(aim(0,2.3)?.station,room.stations[4]);assert.equal(aim(1.9,2.3),null);
    }finally{room.dispose();}
  }
});

test('the seed drawer bench and its growing pea stay visible when the tall shelf cuts away',()=>{
  const room=createCottageRoom('meadow',{seedTrays:{gardens:{meadow:{cells:[{cropId:'pea',varietyId:'early',growth:.34},null,null]}}}});
  try{
    const site={kind:'tray',regionId:'meadow',slot:0},[cabinet,bench]=room.careFixtures(site);
    room.scene.updateMatrixWorld(true);
    const camera=new THREE.PerspectiveCamera(56,390/844,.02,150);
    room.camera(camera,new THREE.Vector3(-.36,0,-1.73),2.5,.44,7.7);
    assert.equal(cabinet.visible,false);assert.equal(bench.visible,true);
    let drawn=false;const pea=room.careSpecimen(site).parts[0].mesh;
    room.scene.traverseVisible(mesh=>{if(mesh===pea)drawn=true;});assert(drawn);
    room.careSight(camera,[site]);assert(cabinet.visible);
    room.careSight(null,[]);assert.equal(cabinet.visible,false);assert(bench.visible);
  }finally{room.dispose();}
});

test('orbit cuts away the foreground wall and darkens windows at night while keeping the stove alight',()=>{
  const room=createCottageRoom('coast'),camera=new THREE.PerspectiveCamera();
  try{
    const pos=new THREE.Vector3(0,0,1.4);
    for(const [yaw,front,far] of [[0,'south','north'],[Math.PI/2,'east','west'],[Math.PI,'north','south'],[-Math.PI/2,'west','east']]){
      room.camera(camera,pos,yaw,.40,8.5);
      assert.equal(room.object.getObjectByName(front+' cutaway').visible,false);
      assert.equal(room.object.getObjectByName(far+' cutaway').visible,true);
    }
    const pane=room.object.getObjectByName('north cutaway').children.find(o=>o.material?.transparent);
    const sky=room.scene.children.find(n=>n.isHemisphereLight),fire=room.scene.children.find(n=>n.isPointLight);
    room.update(.016,1,{hour:12});const day=sky.intensity;
    assert.equal(pane.material.opacity,0);
    room.update(.016,2,{hour:23});assert.ok(pane.material.opacity>.65);
    assert.ok(sky.intensity>0&&sky.intensity<day);assert.ok(fire.intensity>0);
  }finally{room.dispose();}
});

test('only changing donations, nursery plants and last local adaptation replace the corresponding models; room cleanup leaves a visiting avatar alive',()=>{
  const archive=restoreArchive(),ledger={};
  const seeds={gardens:{meadow:{cells:[null,null,null]}}};
  const room=createCottageRoom('meadow',{archive,transplant:{ledger},seedTrays:seeds});
  const avatar=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());
  room.scene.add(avatar);
  const shelf=room.object.getObjectByName('Donated cultivar specimens'),tray=room.object.getObjectByName('Window seed tray');
  assert.equal(shelf.children.length,0);assert.equal(tray.children.length,1);
  archive.gardens.meadow.samples['pea/early']=2;
  seeds.gardens.meadow.cells[1]={cropId:'carrot',varietyId:'standard',growth:.22};
  ledger['coast/meadow']={originRegion:'coast',destinationRegion:'meadow',lastDay:4,cropId:'tomato',varietyId:'early'};
  room.sync();
  const sample=shelf.children[0],guest=room.object.getObjectByName('Adapted tomato'),sprout=tray.children[1];
  assert.ok(sample&&guest&&sprout);
  room.sync();
  assert.equal(shelf.children[0],sample);assert.equal(tray.children[1],sprout);
  assert.equal(room.object.getObjectByName('Adapted tomato'),guest);
  let oldDisposed=0,sproutDisposed=0,shellDisposed=0,avatarDisposals=0;
  sample.children[0].geometry.addEventListener('dispose',()=>oldDisposed++);
  sprout.children[0].geometry.addEventListener('dispose',()=>sproutDisposed++);
  room.object.getObjectByName('Oak floor and woven rug').material.addEventListener('dispose',()=>shellDisposed++);
  avatar.geometry.addEventListener('dispose',()=>avatarDisposals++);
  delete archive.gardens.meadow.samples['pea/early'];room.sync();assert.equal(oldDisposed,1);
  assert.equal(tray.children[1],sprout);assert.equal(guest.parent.name,'Open garden journal and writing desk');
  room.dispose();room.dispose();
  assert.equal(shellDisposed,1);assert.equal(sproutDisposed,1);assert.equal(avatarDisposals,0);
  assert.deepEqual(room.scene.children,[avatar]);
  avatar.geometry.dispose();avatar.material.dispose();
});
test('leaving a cottage can keep its last shader materials while its window target and models release immediately',()=>{
  const farm=createFarm();
  const room=createCottageRoom('highland',{farm,travelPlants:restoreTravelPlants(null,farm),
    seedTrays:{gardens:{highland:{cells:[null,null,null]}}}});
  const landscape=room.object.getObjectByName('실제 정원 풍경').material;
  const models=['Oak floor and woven rug','Cedar tray, three cells','재배상자 앞쪽의 미닫이 유리'].map(name=>room.object.getObjectByName(name));
  assert.ok(models.every(mesh=>mesh?.material));
  let releases=0,floorReleased=0,targetReleased=0,retired;
  for(const mesh of models)mesh.material.addEventListener('dispose',()=>releases++);
  models[0].geometry.addEventListener('dispose',()=>floorReleased++);
  let target=null;
  const renderer={getRenderTarget:()=>target,setRenderTarget:t=>{target=t;},render(){target.addEventListener('dispose',()=>targetReleased++);}};
  room.camera(new THREE.PerspectiveCamera(),new THREE.Vector3(0,0,1.4),0,.49,8.5);
  room.renderOutlook(renderer,new THREE.Scene(),{day:1,seasonId:'spring',weatherId:'clear',hour:12},()=>{});
  room.dispose(materials=>{retired=materials;});
  assert.equal(room.object.children.length,0);
  assert.equal(floorReleased,1);assert.equal(targetReleased,1);assert.equal(releases,0);
  assert.ok(models.every(mesh=>retired.has(mesh.material)));
  assert.equal(landscape.uniforms.garden.value,null);
  for(const material of retired)material.dispose();
  room.dispose();
  assert.equal(releases,3);assert.equal(floorReleased,1);assert.equal(targetReleased,1);
});

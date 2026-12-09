import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createConservatory} from '../src/conservatory-3d.js';
import {HALL_SPAWN,HALL_STATIONS,WINGS,hallCanWalk,wingPoint} from '../src/conservatory-layout.js';
import {findPath,clearSegment} from '../src/navigation.js';
import {createFarm} from '../src/farm.js';
import {restoreConservatory} from '../src/conservatory.js';
import {PLOT_X,PLOT_Z} from '../src/conservatory-wings.js';
import {conservatoryOutlook} from '../src/conservatory-outlook.js';
import {outdoorSuns} from '../src/garden-air.js';

test('panorama faces share the exterior sun map for one weather capture and restore it on a failed face',()=>{
  const hall=new THREE.Scene(),garden=new THREE.Scene(),sky=new THREE.Group(),sun=new THREE.DirectionalLight();
  const outlook=conservatoryOutlook(hall,sky),previous=new THREE.WebGLRenderTarget(2,2);
  sun.shadow.map=new THREE.WebGLRenderTarget(2,2);outdoorSuns.set(garden,sun);
  let target=previous,face=3,level=1,fail=false,prepares=0;
  const draws=[];
  const renderer={coordinateSystem:THREE.WebGLCoordinateSystem,getRenderTarget:()=>target,getActiveCubeFace:()=>face,getActiveMipmapLevel:()=>level,
    setRenderTarget(t,f=0,m=0){target=t;face=f;level=m;},render(){
      if(fail)throw Error('interrupted panorama capture');
      draws.push([face,sun.shadow.autoUpdate]);
    }};
  const capture=weatherId=>outlook.render(renderer,garden,{day:1,seasonId:'spring',hour:12,weatherId},()=>{prepares++;},false);
  try{
    capture('clear');fail=true;assert.throws(()=>capture('clear'),/interrupted/);
    assert.equal(sun.shadow.autoUpdate,true);assert.equal(target,previous);assert.equal(face,3);assert.equal(level,1);
    fail=false;capture('clear');assert.equal(sky.visible,true);
    for(let f=0;f<8;f++)capture('rain');
    assert.deepEqual(draws,[[0,true],[1,false],[0,true],[1,false],[2,false],[3,false],[4,false],[5,false]]);
    assert.equal(prepares,2);assert.equal(sky.visible,false);assert.ok(hall.background.isCubeTexture);
    assert.equal(sun.shadow.autoUpdate,true);
  }finally{outlook.dispose();sun.shadow.dispose();previous.dispose();}
});

test('paths between every station clear the angled beds; the door, six planting positions and empty aisle use their real geometry',()=>{
  const hall=createConservatory('highland'),all=[HALL_SPAWN,...HALL_STATIONS];
  try{
    for(const a of all)for(const b of all){
      const path=findPath(a,b,hallCanWalk);assert.deepEqual(path.at(-1),b);
      let p=a;for(const q of path){assert.ok(clearSegment(p,q,hallCanWalk));p=q;}
    }
    const pick=(x,z)=>hall.pick(new THREE.Raycaster(new THREE.Vector3(x,6,z),new THREE.Vector3(0,-1,0)));
    for(const s of HALL_STATIONS){
      assert.equal(hall.nearest(s.x,s.z),s);
      if(!s.wing)continue;
      for(const x of PLOT_X){
        const at=wingPoint(WINGS[s.wing],x,PLOT_Z);assert.equal(hall.canWalk(at.x,at.z),false);
        assert.equal(pick(at.x,at.z)?.station,s);
      }
    }
    assert.equal(pick(0,5.16)?.station,HALL_STATIONS[0]);assert.equal(hall.canWalk(-7,0),false);
    assert.ok(Math.abs(pick(-.25,2.38).land.z-2.38)<.001);
  }finally{hall.dispose();}
});

test('six live specimens keep their cultivar and origin, refresh growth or moist soil, and dispose independently of the visitor',()=>{
  const farm=createFarm(),state=restoreConservatory(null,farm),types=['carrot','eggplant','pea','pumpkin','tomato','corn'];
  let next=0;
  for(const slot of Object.values(state.wings))slot.plots=[0,1].map(i=>({
    cropId:types[next++],varietyId:i?'early':'standard',originRegion:'meadow',growth:i?.86:.13}));
  const hall=createConservatory('highland',{conservatory:state,farm}),avatar=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());
  hall.scene.add(avatar);
  const plants=()=>{const list=[];hall.object.traverse(o=>{if(o.userData.plotIndex!==undefined)list.push(o);});return list;};
  const all=plants();assert.equal(all.length,6);hall.sync();assert.deepEqual(plants(),all);
  const soil=hall.object.getObjectByName('샘가 화단 planting soil').material,oldTint=soil.color.clone();
  state.wings.meadow.moisture=1;hall.sync();assert.ok(soil.color.g<oldTint.g);
  let used=0;all[0].children[0].geometry.addEventListener('dispose',()=>used++);
  state.wings.meadow.plots[0].growth=.79;hall.sync();assert.equal(used,1);assert.notEqual(plants()[0],all[0]);
  assert.ok(plants().includes(all[5]));
  state.wings.highland.plots[1]=null;hall.sync();assert.equal(plants().length,5);
  const frost=hall.object.getObjectByName('Winter patches outside the glass');
  hall.update(.01,7,{hour:23,seasonId:'winter'});assert.equal(frost.visible,true);
  const night=hall.scene.children.find(n=>n.isHemisphereLight).intensity;
  hall.update(.01,8,{hour:12,seasonId:'summer'});assert.equal(frost.visible,false);
  assert.ok(hall.scene.children.find(n=>n.isHemisphereLight).intensity>night);
  const cam=new THREE.PerspectiveCamera(44,1.5,.12,190);
  hall.camera(cam,HALL_SPAWN,0,.56,12);assert.equal(hall.object.getObjectByName('Glass south wall').visible,false);
  hall.camera(cam,HALL_SPAWN,Math.PI,.56,12);assert.equal(hall.object.getObjectByName('Glass south wall').visible,true);
  let shared=0,visitor=0;soil.addEventListener('dispose',()=>shared++);avatar.geometry.addEventListener('dispose',()=>visitor++);
  hall.dispose();hall.dispose();assert.equal(shared,1);assert.equal(visitor,0);assert.deepEqual(hall.scene.children,[avatar]);
  avatar.geometry.dispose();avatar.material.dispose();
});


test('a conservatory photograph follows the nearer planted position and omits its enamel provenance label',()=>{
  const farm=createFarm(),state=restoreConservatory(null,farm),wing=WINGS.meadow;
  state.wings.meadow.plots=['carrot','tomato'].map((cropId,i)=>({cropId,varietyId:'standard',originRegion:'meadow',growth:1,recordedDay:i?7:null}));
  const hall=createConservatory('highland',{conservatory:state,farm}),station=HALL_STATIONS.find(s=>s.wing==='meadow');
  try{
    assert.equal(hall.inspectCultivar('door'),null);
    for(const [i,x] of PLOT_X.entries()){
      const p=wingPoint(wing,x,PLOT_Z),tag=hall.inspectCultivar(station.id,p);
      assert.equal(tag.cropId,i?'tomato':'carrot');assert.equal(tag.state,i?'도감 기록 완료':'도감 기록 가능');
      const part=tag.photoPart();assert.ok(part.mesh.isMesh&&part.mesh.children.length===0);
      assert.ok(part.floor>0&&tag.anchor.y>part.floor+.25);
    }
    state.wings.meadow.plots[0]=null;hall.sync();
    assert.equal(hall.inspectCultivar(station.id,wingPoint(wing,PLOT_X[0],PLOT_Z)).cropId,'tomato');
    state.wings.meadow.plots[1]=null;hall.sync();assert.equal(hall.inspectCultivar(station.id),null);
  }finally{hall.dispose();}
});

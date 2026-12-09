import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createOutdoorFauna,outdoorAnimalPresent,OUTDOOR_HABITATS} from '../src/outdoor-fauna.js';
import {getMistConditions} from '../src/mist-garden.js';
import {getVolcanicConditions} from '../src/volcanic-garden.js';
import {createOutdoorOrbit} from '../src/outdoor-orbit.js';
import {candidatesFor} from '../src/wildlife-sight.js';
import {MIST_BEDS,mistGround} from '../src/mist-layout.js';
import {ISLAND_PITS,islandGround} from '../src/island-layout.js';

test('the local forecasts determine presence and an unavailable resident costs only its small stone',()=>{
  assert.equal(outdoorAnimalPresent('mist',getMistConditions({elapsed:300})),true);
  assert.equal(outdoorAnimalPresent('mist',getMistConditions({elapsed:35})),false);
  assert.equal(outdoorAnimalPresent('mist',{weatherId:'cloudy',phase:'dusk',humidity:92}),true);
  assert.equal(outdoorAnimalPresent('mist',{weatherId:'clear',phase:'night',humidity:92}),false);
  assert.equal(outdoorAnimalPresent('island',getVolcanicConditions({elapsed:35})),true);
  assert.equal(outdoorAnimalPresent('island',getVolcanicConditions({elapsed:127})),false);
  for(const kind of ['mist','island']){
    const s=new THREE.Scene(),f=createOutdoorFauna(s,kind);
    f.update(.02,3,{weatherId:'clear',phase:'night'},new THREE.Vector3());
    assert.deepEqual(f.getObservations(),[]);assert.equal(s.children[0].children.length,1);
    assert.equal(f.observationParts(OUTDOOR_HABITATS[kind].speciesId+'-0'),null);
    f.dispose();assert.equal(s.children.length,0);
  }
});

test('both animals expose the same three moving shapes that the lens depth query uses, within range of the garden pins',()=>{
  for(const kind of ['mist','island']){
    const frog=kind==='mist',site=OUTDOOR_HABITATS[kind],s=new THREE.Scene(),f=createOutdoorFauna(s,kind);
    const pin=frog?MIST_BEDS[0].pin:ISLAND_PITS[0].pin,ground=frog?mistGround:islandGround,p=new THREE.Vector3(pin.x,ground(pin.x,pin.z),pin.z);
    const c=frog?getMistConditions({elapsed:300}):getVolcanicConditions({elapsed:35});
    const cam=new THREE.PerspectiveCamera(44,320/690,.12,190),yaw=Math.atan2(pin.x-site.x,pin.z-site.z);
    createOutdoorOrbit(ground)(cam,p,yaw,frog?.38:.78,5.5);cam.updateMatrixWorld();
    f.update(.02,frog?3.07:4,c,p);s.updateMatrixWorld(true);
    const [first]=f.getObservations();
    assert.equal(first.speciesId,site.speciesId);assert.equal(first.habitatId,kind);assert.equal(first.pollinator,false);
    assert.equal(first.behavior,frog?'calling':'basking');assert.ok(first.position.distanceTo(p)<5.4);
    const [focus]=candidatesFor([first],cam,p,320,690,frog?'meadow':'coast');assert.equal(focus?.id,first.id);
    const model=f.observationParts(first.id);assert.equal(model.index,0);assert.equal(model.meshes.length,3);
    const ray=new THREE.Raycaster(cam.position,first.position.clone().sub(cam.position).normalize());
    const hit=ray.intersectObjects(s.children,true)[0];assert.ok(model.meshes.includes(hit.object),'perch cannot conceal the focused body');
    const before=model.meshes.map(m=>Array.from(m.instanceMatrix.array)),forms=model.meshes.map(m=>m.geometry);
    for(const m of model.meshes){assert.ok(m.isInstancedMesh&&m.visible&&m.count===1);assert.ok(m.boundingSphere.containsPoint(first.position));}
    const box=new THREE.Box3();
    for(const m of model.meshes){m.computeBoundingBox();box.union(m.boundingBox);}
    const size=box.getSize(new THREE.Vector3());assert.ok(Math.max(size.x,size.z)>.18&&Math.max(size.x,size.z)<.34);
    f.update(.02,frog?12:14,c,p);const [rest]=f.getObservations();assert.equal(rest.behavior,'resting');
    assert.notDeepEqual(Array.from(model.meshes[2].instanceMatrix.array),before[2]);
    if(!frog){assert.ok(rest.position.distanceTo(first.position)>.13);assert.ok(rest.position.distanceTo(first.position)<.19);}
    else assert.ok(new THREE.Vector3().setFromMatrixScale(new THREE.Matrix4().fromArray(before[2])).y>
      new THREE.Vector3().setFromMatrixScale(new THREE.Matrix4().fromArray(model.meshes[2].instanceMatrix.array)).y*2);
    f.update(.02,15,{weatherId:'clear',phase:'night'},p);
    assert.deepEqual(f.getObservations(),[]);assert.equal(f.observationParts(first.id),null);
    assert.ok(model.meshes.every(m=>!m.visible));f.update(.02,21,c,new THREE.Vector3(90,0,90));assert.deepEqual(f.getObservations(),[]);
    f.update(.02,29,c,p);assert.equal(f.observationParts(first.id),model);assert.deepEqual(model.meshes.map(m=>m.geometry),forms);
    const resources=new Set();s.traverse(n=>{if(n.geometry)resources.add(n.geometry);if(n.material)resources.add(n.material);});
    let freed=0;for(const r of resources)r.addEventListener('dispose',()=>freed++);
    f.dispose();f.dispose();assert.equal(freed,resources.size);assert.equal(s.children.length,0);assert.deepEqual(f.getObservations(),[]);
  }
});

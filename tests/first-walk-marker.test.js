import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,PerspectiveCamera,Raycaster,Vector3} from 'three';
import {createFirstWalkMarker} from '../src/first-walk-marker.js';
import {BEDS,SPAWN,approachSpot,cellPosition,insideBed} from '../src/navigation.js';

test('the optional lesson uses one wood stake inside only its target cell and none while paused',()=>{
  const parent=new Group(),guide=createFirstWalkMarker(parent);
  assert.equal(parent.children.length,0);
  for(let b=0;b<BEDS.length;b++)for(let c=0;c<6;c++){
    guide.set({phase:'harvest',b,c});
    assert.equal(parent.children.length,1);
    const [target]=parent.children,{x,z}=cellPosition(b,c);
    assert.equal(target.isMesh,true);
    assert.ok(insideBed(target.position.x,target.position.z));
    assert.ok(Math.abs(x-target.position.x)<.5&&Math.abs(z-target.position.z)<.49);
    assert.ok(Math.hypot(x-target.position.x,z-target.position.z)>.33);
    const stand=approachSpot(b,c,SPAWN),forward=new Vector3(x-stand.x,0,z-stand.z).normalize();
    const offset=target.position.clone().sub(new Vector3(x,target.position.y,z));
    assert.ok(offset.dot(new Vector3(-forward.z,0,forward.x))>.40);
    target.geometry.computeBoundingBox();
    assert.ok(target.geometry.boundingBox.max.y<.93);
  }
  for(const bad of [null,{phase:'away',b:0,c:1},{phase:'plant',b:-1,c:2},{phase:'water',b:1,c:6}]){
    guide.set(bad);assert.equal(parent.children.length,0);
  }
  guide.dispose();
});

test('the three reliefs have distinct silhouettes and retain their mesh, material and player click targets',()=>{
  const parent=new Group(),guide=createFirstWalkMarker(parent),models=[];
  const camera=new PerspectiveCamera();camera.position.set(7,6,10);
  for(const phase of ['harvest','plant','water']){
    guide.set({phase,b:0,c:5});const [mesh]=parent.children;
    guide.update(.016,camera,true);
    mesh.updateMatrixWorld(true);
    const focus=mesh.position.clone().add(new Vector3(0,.66,0));
    const ray=new Raycaster(camera.position,focus.sub(camera.position).normalize());
    assert.deepEqual(ray.intersectObject(mesh),[]);
    models.push(mesh);
  }
  assert.equal(new Set(models.map(m=>m.material)).size,1);
  assert.equal(new Set(models.map(m=>m.geometry.getAttribute('position').count)).size,3);
  guide.set({phase:'harvest',b:0,c:5});assert.equal(parent.children[0],models[0]);
  camera.position.set(-7,4,-11);guide.update(0,camera,true);
  const mesh=parent.children[0],toward=new Vector3().subVectors(camera.position,mesh.position);toward.y=0;
  assert.ok(new Vector3(0,0,1).applyQuaternion(mesh.quaternion).dot(toward.normalize())>.999);
  let freed=0;for(const m of models)m.geometry.addEventListener('dispose',()=>freed++);
  mesh.material.addEventListener('dispose',()=>freed++);
  guide.dispose();guide.dispose();guide.set({phase:'water',b:0,c:3});
  assert.equal(parent.children.length,0);assert.equal(freed,4);
});

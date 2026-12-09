import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGreenhouse} from '../src/greenhouse-3d.js';
import {roofOpening} from '../src/glasshouse-vent.js';
test('a warm roof light pivots on its ridge and retracts before rain without moving the plants or the fixed eave',()=>{
  const h=createGreenhouse(),lid=h.getObjectByName('온도에 따라 열리는 천창'),rod=h.getObjectByName('천창 피스톤 봉');
  try{
    const cold={temperature:5,hour:12,weatherId:'clear'},hot={...cold,temperature:30};
    const hinge=lid.position.clone(),body=h.getObjectByName('천창의 온도식 개폐 실린더');
    h.userData.climate(cold,0);const retracted=rod.scale.y;
    assert.equal(Math.abs(lid.rotation.x),0);assert.ok(retracted>.005);
    for(let t=1;t<=15;t++)h.userData.climate(hot,t);
    const extended=rod.scale.y;assert.ok(extended>retracted+.16);assert.ok(lid.rotation.x<-.299);
    assert.deepEqual(lid.position,hinge);assert.ok(roofOpening({...hot,hour:1})<roofOpening(hot));
    h.updateMatrixWorld(true);
    const tip=rod.localToWorld(new THREE.Vector3(0,1,0)),socket=body.localToWorld(new THREE.Vector3());
    assert.ok(Math.abs(tip.distanceTo(socket)-rod.position.y-extended)<1e-6);
    for(let t=16;t<=34;t++)h.userData.climate({...hot,weatherId:'rain'},t);
    assert.ok(Math.abs(lid.rotation.x)<.0001);assert.ok(Math.abs(rod.scale.y-retracted)<.0001);
  }finally{h.userData.dispose();}
});
test('a crop portrait stops on the near side of a real mullion and keeps its full reach through a clear pane',()=>{
  const h=createGreenhouse();h.position.set(-3,0,3.8);h.userData.climate({temperature:2},0);
  try{
    const point=(x,z)=>new THREE.Vector3(x-3,1.26,z+3.8),free=h.userData.lensDistance;
    const post=free(point(-1.03,0),point(-1.03,2.2));assert.ok(post>.86&&post<.99);
    assert.ok(Math.abs(free(point(-.53,0),point(-.53,-2.2))-2.2)<1e-8);
    const aim=point(-.53,0);aim.y=1.20;const eye=point(-.53,2.2);eye.y=1.80;
    assert.ok(free(aim,eye)<1.25,'the foreground rail crosses the upper ears even though the central ray passes below');
    h.visible=false;assert.ok(Math.abs(free(point(-1.03,0),point(-1.03,2.2))-2.2)<1e-8);
  }finally{h.userData.dispose();}
});

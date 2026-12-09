import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {furnitureCutaway} from '../src/cottage-cutaway.js';

test('a wide shelf edge across a shoulder cuts away and returns, while a shelf with an empty sightline stays',()=>{
  const player=new THREE.Vector3(),camera=new THREE.PerspectiveCamera(),room=new THREE.Group(),mat=new THREE.MeshBasicMaterial();
  function panel(parent,x,y,z,w,h,d){
    const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);o.position.set(x,y,z);parent.add(o);
    return o;
  }
  const shelf=panel(room,1.04,1.14,-2,2.3,1.7,.48);
  const open=new THREE.Group();panel(open,-1.7,1.2,-3,.10,2.4,.18);panel(open,1.7,1.2,-3,.10,2.4,.18);room.add(open);
  const front=panel(room,0,1.1,1,.6,2,.5);
  const view=furnitureCutaway([shelf,open,front]);camera.position.set(0,2.2,-4.15);
  view(camera,player);assert.equal(shelf.visible,false);assert.equal(open.visible,true);assert.equal(front.visible,true);
  camera.position.set(3.62,2.2,2.57);view(camera,player);assert.equal(shelf.visible,true);
});

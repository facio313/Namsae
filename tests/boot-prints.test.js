import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Matrix4,Vector3} from 'three';
import {createBootPrints} from '../src/boot-prints.js';

const hill=(x,z)=>x*.08+z*.12;
test('boot impressions share one bounded mesh, follow the ground slope and fully fade',()=>{
  const marks=createBootPrints(),world=new Group();
  marks.update(100);marks.stamp(world,{x:1,z:3,yaw:0,left:true},null,hill);assert.equal(world.children.length,0);
  marks.stamp(world,{x:2,z:4,yaw:.5,left:true},'snow',hill);
  const mesh=world.children[0],m=new Matrix4();mesh.getMatrixAt(0,m);
  assert.ok(Math.abs(m.elements[13]-(hill(2,4)+.011))<1e-6);
  const normal=new Vector3(0,1,0).transformDirection(m);assert.ok(normal.dot(new Vector3(-.08,1,-.12).normalize())>.99999);
  marks.update(32);assert.equal(mesh.visible,true);
  for(let n=0;n<140;n++)marks.stamp(world,{x:n,z:1,yaw:.2,left:n%2===0},'sand',hill);
  assert.equal(mesh.count,96);assert.equal(world.children.length,1);
  marks.update(53);assert.equal(world.children.length,0);
  marks.stamp(world,{x:2,z:4,yaw:.3,left:false},'mud',hill);assert.equal(world.children[0],mesh);assert.equal(mesh.count,1);
  const another=new Group();marks.clear();marks.stamp(another,{x:3,z:4,yaw:.3,left:true},'basalt',hill);
  assert.equal(world.children.length,0);assert.equal(another.children[0],mesh);marks.dispose();assert.equal(another.children.length,0);
});

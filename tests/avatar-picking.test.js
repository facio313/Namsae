import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Mesh,BoxGeometry,MeshBasicMaterial,Raycaster,Vector3} from 'three';
import {avatarBlocksPoint} from '../src/avatar-picking.js';

test('shoulder picking respects the depth and visibility of the actual gardener',()=>{
  const root=new Group(),gear=new Group(),geometry=new BoxGeometry(1,1,1),material=new MeshBasicMaterial();
  const mesh=new Mesh(geometry,material);mesh.position.y=1;gear.add(mesh);root.add(gear);
  const blocks=avatarBlocksPoint(root),ray=new Raycaster(new Vector3(0,1,4),new Vector3(0,0,-1));
  assert.equal(blocks(ray,new Vector3(0,1,-2)),true);
  assert.equal(blocks(ray,new Vector3(0,1,1)),false);
  gear.visible=false;assert.equal(blocks(ray,new Vector3(0,1,-2)),false);
  gear.visible=true;ray.ray.origin.x=.8;
  assert.equal(blocks(ray,new Vector3(.8,1,-2)),false);
  geometry.dispose();material.dispose();
});

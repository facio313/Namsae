import test from 'node:test';
import assert from 'node:assert/strict';
import {DoubleSide,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three';
import {Group} from 'three';
import {Scenery} from '../src/world-geometry.js';
import {stoneWaterline} from '../src/stone-waterline.js';

test('foam meets the exposed side of a tilted, elongated river stone at the actual water height',()=>{
  const scenery=new Scenery(new Group()),geometry=scenery.geometries.bankstone,mat=new MeshBasicMaterial({side:DoubleSide});
  const shape={x:2.9,y:-.56,z:-10,r:.86,rz:.37,h:.52*.79,pitch:.28,roll:.11,yaw:1.08},surface=-.686;
  scenery.part('bankstone',shape.x,shape.y,shape.z,shape.r,.52,shape.rz,'#dad1bd',shape.pitch,shape.yaw,shape.roll);
  const mesh=new Mesh(geometry,mat);mesh.matrixAutoUpdate=false;mesh.matrix.copy(scenery.batches.get('bankstone').matrices[0]);mesh.updateMatrixWorld(true);
  const section=stoneWaterline(geometry,shape,surface),ray=new Raycaster();
  assert.ok(section.width>.50);
  for(const angle of [0,.43,1.34,2.13,3.03,4.61,5.83]){
    const [x,z]=section.point(angle),dir=new Vector3(Math.cos(angle),0,Math.sin(angle)),at=new Vector3(x,surface,z);
    ray.set(at.clone().addScaledVector(dir,.5),dir.clone().negate());
    const hit=ray.intersectObject(mesh)[0];assert.ok(hit);assert.ok(hit.point.distanceTo(at)<1e-5);
    const [farX,farZ]=section.point(angle,.023);assert.ok(Math.abs(Math.hypot(farX-x,farZ-z)-.023)<1e-6);
  }
  assert.equal(stoneWaterline(geometry,shape,1.),null);
  assert.equal(stoneWaterline(geometry,shape,-1.5),null);
  mat.dispose();scenery.material.dispose();for(const g of new Set(Object.values(scenery.geometries)))g.dispose();
});

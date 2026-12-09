import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {coastLanding} from '../src/coastal-landing.js';
import {randomSource} from '../src/model-form.js';
import {DOCK,dockHeight,terrainHeight} from '../src/world-terrain.js';

test('the landing supports both feet along the ramp and the moored hull clears the sloping sea floor as it rolls',()=>{
  const root=new THREE.Group(),update=coastLanding(root,randomSource(172));
  const deck=root.getObjectByName('해풍에 깎인 판재와 말뚝'),hull=root.getObjectByName('물때 선과 겹친 외판');
  const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0),p=new THREE.Vector3();
  for(const t of [0,1.2,3.6]){
    update(t,{weatherId:'rain'});root.updateMatrixWorld(true);
    const pos=hull.geometry.attributes.position;
    for(let i=0;i<pos.count;i+=3){
      p.fromBufferAttribute(pos,i).applyMatrix4(hull.matrixWorld);assert.ok(p.y-terrainHeight('coast',p.x,p.z)>.19);
    }
    for(let i=0;i<=14;i++)for(const offset of [-.105,.105]){
      const z=DOCK.z-DOCK.length/2+i*DOCK.length/14+offset;
      ray.set(p.set(DOCK.x-.31,2,z),down);
      const plank=ray.intersectObject(deck,false)[0];assert.ok(plank);
      assert.ok(Math.abs(plank.point.y-dockHeight(z))<.00001);
    }
  }
});

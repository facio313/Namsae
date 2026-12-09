import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {meadowBridge} from '../src/bridge-architecture.js';
import {BRIDGE_X,bridgeLift,riverZ,RIVER_Y} from '../src/world-terrain.js';
import {disposeGroup,seeded} from '../src/world-geometry.js';
import {restoreEnclosures} from '../src/garden-fence.js';

test('the stone crossing carries a walker at deck height and leaves an opening for the stream',()=>{
  const group=new THREE.Group();meadowBridge(group,seeded(14));group.updateMatrixWorld(true);
  const ray=new THREE.Raycaster(),z=riverZ(BRIDGE_X);
  for(const side of [-.69,.39])for(let i=0;i<24;i++){
    const zz=z-3.42+i*.29;ray.set(new THREE.Vector3(BRIDGE_X+side,2,zz),new THREE.Vector3(0,-1,0));
    const contact=ray.intersectObjects(group.children,true)[0];
    assert.ok(contact&&Math.abs(bridgeLift(zz)-contact.point.y)<.17);
  }
  ray.set(new THREE.Vector3(BRIDGE_X-4,RIVER_Y+.19,z),new THREE.Vector3(1,0,0));ray.far=8;
  assert.equal(ray.intersectObjects(group.children,true).length,0);
  ray.ray.origin.z+=2.69;assert.ok(ray.intersectObjects(group.children,true).length>0);disposeGroup(group);
});

test('new boundary styles persist and existing undecorated saves retain their original rails',()=>{
  const previous=restoreEnclosures(null),fresh=restoreEnclosures(null,{newGarden:true});
  assert.deepEqual(previous.gardens.meadow.sides,['rail','rail','rail','rail']);
  assert.equal(fresh.gardens.meadow.sides[1],'board');
  assert.deepEqual(restoreEnclosures(structuredClone(fresh)),fresh);
});

test('the cottage step under the gardener matches the stone tread in every climate',async()=>{
  const {COTTAGE_YAW,cottageMasonry,cottageStairSurface}=await import('../src/cottage-steps.js');
  const {HOME,cottageFloor}=await import('../src/world-terrain.js');
  for(const region of ['meadow','coast','highland']){
    const group=new THREE.Group();group.rotation.y=COTTAGE_YAW;group.position.set(HOME[0],cottageFloor(region)+.01,HOME[1]);
    const geom=cottageMasonry(group,region,seeded(818)),height=cottageStairSurface(region);
    group.updateMatrixWorld(true);
    const ray=new THREE.Raycaster(),at=new THREE.Vector3(),dir=new THREE.Vector3(0,-1,0);
    let count=0;
    for(let i=0;i<12;i++){
      at.set(-1.07,5,1.77+(i+.5)*.284).applyMatrix4(group.matrixWorld);
      const ground=height(at.x,at.z);if(ground===null)break;
      ray.set(at,dir);const hit=ray.intersectObject(geom)[0];
      assert.ok(hit&&Math.abs(hit.point.y-ground)<.007);count++;
    }
    assert.ok(count>=5);
    assert.equal(height(HOME[0]-7,HOME[1]+7),null);disposeGroup(group);
  }
});

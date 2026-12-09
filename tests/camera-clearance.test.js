import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {indexCameraObstacles} from '../src/camera-collision.js';

function withTrunk(x,z) {
  const root=new THREE.Group();
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(.44,4,.44),new THREE.MeshBasicMaterial(),1);
  mesh.name='scenery-limb';mesh.setMatrixAt(0,new THREE.Matrix4().makeTranslation(x,2,z));root.add(mesh);
  return indexCameraObstacles(root);
}
const from=new THREE.Vector3(0,1.4,0),to=new THREE.Vector3(0,1.4,10);
test('trunks beside the desired camera cannot fill either edge of the view',()=>{
  for(const side of [-.58,.58]){
    const distance=withTrunk(side,9.45)(from,to);
    assert.ok(distance>8.6 && distance<9.1);
  }
});
test('the side clearance is local to the lens while a central obstacle still shortens the view',()=>{
  assert.equal(withTrunk(.58,3)(from,to),10);
  assert.ok(withTrunk(0,4)(from,to)<3.6);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGardener} from '../src/models.js';
import {createTransplantCarrier} from '../src/transplant-3d.js';

const sample={cropId:'tomato',varietyId:'early',growth:.39};
const visibleMeshes=(o)=>{let count=0;o.traverseVisible(n=>{if(n.isMesh)count++;});return count;};
test('the visible pot and crop cost two meshes, preserve the backpack/visor, and rebuild only when the actual seedling changes',()=>{
  const avatar=createGardener(),carrier=createTransplantCarrier(avatar.object),original=visibleMeshes(avatar.object);
  assert.equal(avatar.object.getObjectByName('Seedling carrier'),undefined);carrier.sync(sample);
  assert.equal(visibleMeshes(avatar.object),original+2);
  const mount=avatar.object.getObjectByName('Seedling carrier'),plant=mount.getObjectByName('Carried tomato');
  carrier.sync({...sample,trails:['estuary']});assert.equal(mount.getObjectByName('Carried tomato'),plant);
  const size=new THREE.Box3().setFromObject(plant,true).getSize(new THREE.Vector3());
  assert.ok(size.x<=.291&&size.z<=.291&&size.y<=.301);
  const potBox=new THREE.Box3().setFromObject(mount,true),faceBox=new THREE.Box3().setFromObject(avatar.object.getObjectByName('Eyes'),true);
  assert.ok(potBox.max.z<faceBox.min.z-.18);
  let freed=0;plant.children[0].geometry.addEventListener('dispose',()=>{freed++;});
  carrier.sync({cropId:'pea',varietyId:'heirloom',growth:.29});assert.equal(freed,1);
  carrier.sync(null);assert.equal(visibleMeshes(avatar.object),original);assert.equal(avatar.object.getObjectByName('Seedling carrier'),undefined);
  carrier.dispose();avatar.dispose();
});

test('the trowel uses the empty hand with each HUD tool and leaves the scene at the end of the action',()=>{
  const avatar=createGardener(),carrier=createTransplantCarrier(avatar.object);
  for(const tool of ['plant','water','harvest','inspect']){
    avatar.setTool(tool);const before=visibleMeshes(avatar.object);carrier.dig();carrier.update(.2);
    const trowel=avatar.object.getObjectByName('Hand transplanting trowel');
    assert.equal(visibleMeshes(avatar.object),before+1);assert.equal(trowel.parent.name,'Elbow');
    assert.equal(trowel.parent.children.some(c=>c.isGroup&&c.visible),false);
    carrier.update(.7);assert.equal(avatar.object.getObjectByName('Hand transplanting trowel'),undefined);
    assert.equal(visibleMeshes(avatar.object),before);
  }
  avatar.setTool('plant');carrier.dig();const shovel=avatar.object.getObjectByName('Hand transplanting trowel'),first=shovel.parent;
  avatar.setTool('water');carrier.update(.1);assert.notEqual(shovel.parent,first);
  assert.equal(shovel.parent.children.some(c=>c.isGroup&&c.visible),false);
  carrier.dispose();avatar.dispose();
});

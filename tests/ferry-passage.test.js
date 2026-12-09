import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Mesh,BoxGeometry,InstancedMesh,MeshStandardMaterial,PerspectiveCamera,Vector3} from 'three';
import {createFerryPassage} from '../src/ferry-passage.js';
import {createGardener} from '../src/gardener-rig.js';

test('boarding carries the visible outfit across the channel while retaining the original garden transform and GPU resources',()=>{
  const avatar=new Group(),geometry=new BoxGeometry(),material=new MeshStandardMaterial();
  const coat=new Mesh(geometry,material);coat.name='weathered coat';avatar.add(coat);
  const hidden=new Mesh(geometry,material);hidden.name='packed tool';hidden.visible=false;avatar.add(hidden);avatar.position.set(-4,1,25);
  let released=0;for(const obj of [geometry,material])obj.addEventListener('dispose',()=>released++);
  const ferry=createFerryPassage({from:'coast',avatar,reducedMotion:false});
  const boat=ferry.scene.getObjectByName('해협을 건너는 나룻배'),rider=boat.getObjectByName('배에 오른 정원사');
  assert.ok(rider);assert.equal(rider.getObjectByName('weathered coat').geometry,geometry);
  assert.equal(rider.getObjectByName('weathered coat').material,material);assert.equal(rider.getObjectByName('packed tool'),undefined);
  const start=boat.position.clone();assert.equal(ferry.update(1.95,1.95),false);const mid=boat.position.clone();
  assert.equal(ferry.update(1.95,3.90),true);assert.ok(start.z>mid.z&&mid.z>boat.position.z&&start.z-boat.position.z>12);
  assert.deepEqual(avatar.position.toArray(),[-4,1,25]);ferry.dispose();ferry.dispose();
  assert.equal(released,0);assert.equal(avatar.children.length,2);geometry.dispose();material.dispose();
});

test('reduced motion holds the boat and camera still through the short display and manual skip is idempotent',()=>{
  const camera=new PerspectiveCamera(52,.46,.1,190);
  const ferry=createFerryPassage({from:'island',reducedMotion:true}),boat=ferry.scene.getObjectByName('해협을 건너는 나룻배');
  ferry.update(.05,.05);ferry.camera(camera);
  const position=boat.position.toArray(),rotation=boat.quaternion.toArray(),eye=camera.position.toArray();
  assert.equal(ferry.update(.19,15),false);ferry.camera(camera);
  assert.deepEqual(boat.position.toArray(),position);assert.deepEqual(boat.quaternion.toArray(),rotation);assert.deepEqual(camera.position.toArray(),eye);
  assert.equal(ferry.scene.getObjectByName('뱃전에서 퍼지는 물살').visible,false);
  assert.equal(ferry.update(.03,15.03),true);ferry.dispose();
  const skipped=createFerryPassage({from:'island',reducedMotion:false});skipped.skip();skipped.skip();assert.equal(skipped.update(.01,.01),true);skipped.dispose();
});

test('the articulated shell travels on deck and releases only the passenger’s own skin and instance buffers',()=>{
  const keeper=createGardener(),avatar=keeper.object;
  avatar.position.set(13,1,-5);avatar.rotation.y=1.2;avatar.updateMatrixWorld(true);
  const source=avatar.getObjectByName('정원사의 외장과 작업 배낭');
  const gear=new InstancedMesh(new BoxGeometry(),new MeshStandardMaterial(),2);
  gear.name='짐';avatar.add(gear);
  const ferry=createFerryPassage({avatar,reducedMotion:false});
  try{
    const rider=ferry.scene.getObjectByName('배에 오른 정원사'),shell=rider.getObjectByName(source.name);
    const sourceLocal=avatar.worldToLocal(source.localToWorld(source.getVertexPosition(0,new Vector3())));
    const aboardLocal=()=>{
      ferry.scene.updateMatrixWorld(true);
      return rider.worldToLocal(shell.localToWorld(shell.getVertexPosition(0,new Vector3())));
    };
    assert.ok(aboardLocal().distanceTo(sourceLocal)<1e-6);
    ferry.update(1.95,1.95);assert.ok(aboardLocal().distanceTo(sourceLocal)<1e-6);
    ferry.update(1.95,3.90);assert.ok(aboardLocal().distanceTo(sourceLocal)<1e-6);
    const released=[];
    for(const [name,owner] of [['original skin',source],['aboard skin',shell]]){
      owner.skeleton.computeBoneTexture();owner.skeleton.boneTexture.addEventListener('dispose',()=>released.push(name));
    }
    for(const [name,item] of [['original gear',gear],['aboard gear',rider.getObjectByName('짐')]]){
      item.instanceMatrix.addEventListener('dispose',()=>released.push(name));
    }
    ferry.dispose();ferry.dispose();
    assert.deepEqual(released.sort(),['aboard gear','aboard skin']);
  }finally{ferry.dispose();gear.removeFromParent();gear.dispose();gear.material.dispose();gear.geometry.dispose();keeper.dispose();}
});

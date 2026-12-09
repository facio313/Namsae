import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3} from 'three';
import {seeded,disposeGroup} from '../src/world-geometry.js';
import {createValleyBirds,valleyFlight} from '../src/valley-birds.js';

for(const region of ['meadow','coast','highland']){
  test(region+' flock faces its course, banks into its turns, and glides between powered beats',()=>{
    const flight=valleyFlight(region,seeded(64)),heading=new Vector3();
    let minWing=1,maxWing=-1,minBank=1,maxBank=-1,glides=0;
    for(let time=.1;time<39;time+=.04){
      const pose=flight.sample(0,time),before=pose.position.clone(),bank=pose.rotation.z,wing=flight.wing.x;
      heading.set(0,0,1).applyQuaternion(pose.quaternion);heading.y=0;heading.normalize();
      const after=flight.sample(0,time+.02).position.clone().sub(before);after.y=0;after.normalize();
      assert.ok(heading.dot(after)>.97);
      assert.ok(pose.scale.x>0&&pose.scale.y>0&&pose.scale.z>0);
      minWing=Math.min(minWing,wing);maxWing=Math.max(maxWing,wing);minBank=Math.min(minBank,bank);maxBank=Math.max(maxBank,bank);
      if(Math.abs(wing-.113)<.0001)glides++;
    }
    assert.ok(minWing<-.27&&maxWing>.66);assert.ok(glides>30);
    assert.ok(maxBank-minBank>.30);
    const scene=new Group(),tick=createValleyBirds(scene,region,seeded(64)),flock=scene.getObjectByName('valley-birds');
    assert.equal(flock.children.length,1);const [mesh]=flock.children;
    assert.ok(mesh.isInstancedMesh);assert.equal(mesh.count,flight.count);
    assert.deepEqual(new Set(mesh.geometry.attributes.birdPart.array),new Set([0,1,-1,2]));
    const old=Array.from(mesh.instanceMatrix.array),oldWing=Array.from(mesh.geometry.attributes.featherPose.array);
    tick(2);assert.notDeepEqual(Array.from(mesh.instanceMatrix.array),old);assert.notDeepEqual(Array.from(mesh.geometry.attributes.featherPose.array),oldWing);
    flock.visible=false;const hidden=mesh.instanceMatrix.version;tick(2.1);assert.equal(mesh.instanceMatrix.version,hidden);
    let disposed=0;for(const resource of [mesh,mesh.material,mesh.geometry])resource.addEventListener('dispose',()=>disposed++);
    disposeGroup(flock);assert.equal(disposed,3);assert.equal(scene.children.length,0);
  });
}

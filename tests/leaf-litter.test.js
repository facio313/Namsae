import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {woodlandLeafFall} from '../src/leaf-litter.js';

const ground=(x,z)=>.14*x-.21*z;
function scene(){
  const group=new THREE.Group(),tree={x:0,z:0,r:.38,h:5.6,species:'oak'};
  const view=woodlandLeafFall(group,[tree],ground,()=>true,6235);
  const mesh=group.getObjectByName('fallen-leaves'),camera=new THREE.PerspectiveCamera(70,1.6,.1,40);
  camera.position.set(0,4,4);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const update=()=>view.frame(camera);
  mesh.userData.setSeason('autumn');update();
  return {view,mesh,update,weather:mesh.material.userData.weather};
}
function spot(mesh,i){
  const matrix=new THREE.Matrix4();mesh.getMatrixAt(i,matrix);
  return new THREE.Vector3().setFromMatrixPosition(matrix);
}
test('individual oak leaves follow the rendered slope and old litter survives into spring',()=>{
  const {mesh,update}=scene(),fall=mesh.count;assert.ok(fall>20);
  for(let i=0;i<fall;i++){
    const p=spot(mesh,i);assert.ok(Math.abs(p.y-ground(p.x,p.z)-.0016)<1e-6);
  }
  mesh.userData.setSeason('spring');update();assert.ok(mesh.count>0&&mesh.count<fall*.6);
  for(const buffer of [mesh.instanceMatrix,mesh.instanceColor,mesh.geometry.attributes.litterSample]){
    assert.deepEqual(buffer.updateRanges,[{start:0,count:mesh.count*buffer.itemSize}]);
  }
});
test('a brushed dry leaf lands at a new point, while wet litter travels less',()=>{
  function contact(wet){
    const {view,mesh,update,weather}=scene();
    const before=spot(mesh,0);weather.weatherWet.value=wet;weather.weatherTime.value=3;
    view.kick(before.x,before.z);update();assert.ok(spot(mesh,0).distanceTo(before)<1e-6);
    weather.weatherTime.value=3.15;update();const flying=spot(mesh,0);
    weather.weatherTime.value=3.5;update();const resting=spot(mesh,0);
    assert.ok(flying.y>ground(flying.x,flying.z)+.0016);
    assert.ok(Math.abs(resting.y-ground(resting.x,resting.z)-.0016)<1e-5);
    weather.weatherTime.value=8;update();assert.ok(spot(mesh,0).distanceTo(resting)<1e-6);
    return Math.hypot(before.x-resting.x,before.z-resting.z);
  }
  const dry=contact(0),wet=contact(1);assert.ok(dry>.04&&wet>0&&wet<dry*.16);
});
test('moving a photo crop across the same fixed camera updates visible ground leaves',()=>{
  const g=new THREE.Group(),s=woodlandLeafFall(g,[{x:0,z:0,r:.3,h:6,species:'birch'}],()=>0,()=>true,167);
  const camera=new THREE.PerspectiveCamera(42,1.5,.1,70);
  camera.position.set(0,2,8);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const leaves=g.getObjectByName('fallen-leaves');leaves.userData.setSeason('autumn');
  s.frame(camera);const initial=leaves.count;assert.ok(initial>0);
  // The photo editor can move its film gate while focus and focal length stay fixed.
  camera.setViewOffset(1800,1200,1600,0,200,1200);s.frame(camera);
  assert.equal(leaves.count,0);
  camera.clearViewOffset();s.frame(camera);assert.equal(leaves.count,initial);
});
test('an autumn leaf separates at its shoot, lands, and stays where the step leaves it',()=>{
  const group=new THREE.Group(),tree={x:0,z:0,r:.33,h:4.5,species:'oak'};
  const shoot={x:0,y:2.6,z:0,kind:'birch',choice:.01,root:[0,2.6,0],axis:[0,.0,0]};
  const brush=woodlandLeafFall(group,[tree],ground,()=>true,850,[shoot]);
  const leaves=group.getObjectByName('떨어지는 낙엽'),base=group.getObjectByName('fallen-leaves');
  const camera=new THREE.PerspectiveCamera(65,1.4,.08,50);camera.position.set(0,2,6);camera.lookAt(0,1,0);camera.updateMatrixWorld();
  const here=new THREE.Vector3();const weather=base.material.userData.weather;
  let now=0;function tick(n,season='autumn',reduced=false){
    base.userData.setSeason(season);
    for(let i=0;i<n;i++){now+=.025;weather.weatherTime.value=now;brush.tick(.025,now,{seasonId:season},here,reduced);brush.frame(camera);}
  }
  tick(100,'summer');assert.equal(leaves.count,0);
  tick(120,'autumn',true);assert.equal(leaves.count,0);
  tick(55);assert.equal(leaves.count,1);
  const first=spot(leaves,0);assert.ok(first.y>2.50&&Math.hypot(first.x,first.z)<.05);
  tick(330);const floor=spot(leaves,0);assert.ok(Math.abs(floor.y-ground(floor.x,floor.z)-.0016)<1e-4);
  brush.kick(floor.x,floor.z);tick(20);const swept=spot(leaves,0);assert.ok(swept.distanceTo(floor)>.03);
  tick(80);assert.ok(spot(leaves,0).distanceTo(swept)<1e-6);
  tick(1,'winter');assert.equal(leaves.count,0);
});

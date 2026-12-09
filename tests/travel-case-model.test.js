import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createTravelCaseDisplay,createTravelCarrier,CASE_POSITION} from '../src/travel-case-model.js';
import {createTravelCaseWork} from '../src/travel-case-work.js';
import {TRAVEL_CROPS} from '../src/travel-plants.js';
import {COTTAGES} from '../src/cottage-layout.js';
import {createGardener} from '../src/models.js';

function row(cropId,varietyId='standard',stage='ripe'){
  const plant=cropId?{cropId,varietyId,origin:TRAVEL_CROPS[cropId].origin,maturity:stage==='sprout'?.04:1,ripeness:stage==='ripe'?1:0}:null;
  return {plant,lid:'closed',stage:plant?stage:'empty',moisture:.7};
}
test('all eight live specimens fit the actual cottage glass and are replaced only when their stage changes',()=>{
  const parent=new THREE.Group(),display=createTravelCaseDisplay(parent,COTTAGES.meadow);
  const caseFrame=display.object.children.length;
  for(const id of Object.keys(TRAVEL_CROPS))for(const v of ['standard','early']){
    const sprout=row(id,v,'sprout'),ripe=row(id,v,'ripe');display.sync(sprout);
    assert.equal(display.object.children.length,caseFrame+1);
    const young=display.object.children.at(-1);let disposed=0;
    young.geometry.addEventListener('dispose',()=>disposed++);
    display.sync({...sprout,moisture:.68});assert.equal(display.object.children.at(-1),young);
    display.sync(ripe);assert.equal(disposed,1);
    parent.updateMatrixWorld(true);
    const mature=display.object.children.at(-1),bounds=new THREE.Box3().setFromObject(mature,true);
    assert.ok(bounds.min.y>=.70&&bounds.max.y<=1.50&&mature.position.y===.821,id+' vertical clearance');
    assert.ok(bounds.min.x>CASE_POSITION.x-.66&&bounds.max.x<CASE_POSITION.x+.66,id+' side clearance');
    assert.ok(bounds.min.z>CASE_POSITION.z-.36&&bounds.max.z<CASE_POSITION.z+.36,id+' front clearance');
    display.beginTransfer();display.sync(row(null));assert.equal(display.object.children.at(-1),mature);
    display.update(.4);const raised=display.handle(new THREE.Vector3());assert.ok(raised.y>1.94);
    display.finishTransfer();display.releaseLid(true);assert.equal(display.object.children.length,caseFrame);
    assert.ok(display.handle(new THREE.Vector3()).y<1.56);
  }
  display.dispose();assert.equal(parent.children.length,0);
});
test('a carried cultivar keeps its native geometry on its own side of the pack and frees it on planting',()=>{
  const avatar=createGardener(),carrier=createTravelCarrier(avatar.object);
  try{
    for(const id of Object.keys(TRAVEL_CROPS)){
      const p=row(id,'early').plant;carrier.sync(p);const sack=avatar.object.getObjectByName('왼쪽 허리에 멘 여행 식물 주머니');
      assert.ok(sack&&sack.position.x<0);const sample=sack.children.at(-1);let freed=0;
      sample.geometry.addEventListener('dispose',()=>freed++);carrier.sync(p);assert.equal(sack.children.at(-1),sample);
      carrier.sync(null);assert.equal(freed,1);assert.equal(sack.parent,null);
    }
  }finally{carrier.dispose();avatar.dispose();}
});
test('pouring into the closed glass case follows the tool spout, and emptying the planter opens its physical lid',()=>{
  const scene=new THREE.Scene(),display=createTravelCaseDisplay(scene,COTTAGES.coast),avatar=createGardener();
  const work=createTravelCaseWork(scene,avatar,display),at=CASE_POSITION.pin;
  scene.add(avatar.object);display.sync(row('taro'));avatar.object.position.set(at.x,0,at.z);
  try{
    assert.ok(work.start('water'));work.update(.61);
    const drops=scene.getObjectByName('유리상자 주입구로 떨어지는 물');
    assert.ok(drops.visible&&drops.count>0);assert.ok(display.handle(new THREE.Vector3()).y<1.56);
    const matrix=new THREE.Matrix4(),pos=new THREE.Vector3();
    for(let i=0;i<drops.count;i++){drops.getMatrixAt(i,matrix);pos.setFromMatrixPosition(matrix);assert.ok(pos.y>.6&&pos.y<2.1);}
    assert.ok(work.start('lift',row('taro').plant));assert.equal(drops.visible,false);
    display.sync(row(null));display.update(.36);assert.ok(display.handle(pos).y>1.94);
    work.clear();assert.ok(display.handle(pos).y<1.56);avatar.object.position.x-=3;assert.equal(work.start('water'),false);
  }finally{work.dispose();display.dispose();avatar.dispose();}
});

test('the closed case receives falling water from the raised rose and its lid waits for the tool to engage',()=>{
  const scene=new THREE.Scene(),display=createTravelCaseDisplay(scene,COTTAGES.meadow),avatar=createGardener();
  scene.add(avatar.object);avatar.setGroundSampler(()=>0);
  avatar.object.position.set(CASE_POSITION.x,0,CASE_POSITION.z-.98);
  const work=createTravelCaseWork(scene,avatar,display),handle=new THREE.Vector3(),rose=new THREE.Vector3(),drop=new THREE.Vector3(),matrix=new THREE.Matrix4();
  const empty=row(null);
  try{
    display.sync({...empty,lid:'open'});const high=display.handle(handle).y;
    assert.ok(work.start('lid'));display.sync({...empty,lid:'closed'});
    for(let i=0;i<12;i++){work.update(1/60);display.update(1/60);}
    assert.equal(display.handle(handle).y,high);
    const picker=scene.getObjectByName('유리상자 작업 집게');
    for(let i=12;i<81;i++){
      work.update(1/60);display.update(1/60);
      if(i===43){
        assert(picker.visible);
        assert(display.handle(handle).y<high-.12&&handle.y>1.60);
        picker.geometry.computeBoundingBox();
        const tip=picker.localToWorld(new THREE.Vector3(0,picker.geometry.boundingBox.max.y,0));
        assert(tip.distanceTo(handle)<.025,'the jaws meet the actual moving handle');
      }
    }
    work.clear();assert.equal(picker.visible,false);assert(display.handle(handle).y<1.56);
    assert(work.start('water'));let frames=0;
    const water=scene.getObjectByName('유리상자 주입구로 떨어지는 물');
    for(let i=0;i<85;i++){
      work.update(1/60);
      if(!water.visible||!water.count)continue;
      frames++;assert(avatar.waterSpout(rose));assert(rose.y>1.094);
      for(let j=0;j<water.count;j++){
        water.getMatrixAt(j,matrix);drop.setFromMatrixPosition(matrix);
        assert(drop.y>=1.078-1e-6&&drop.y<=rose.y+1e-6);
      }
    }
    assert(frames>25);
  }finally{work.dispose();display.dispose();avatar.dispose();}
});

test('a moved root ball and its tongs pass through the front cabinet lights from the central and side approaches',()=>{
  const scene=new THREE.Scene(),avatar=createGardener(),display=createTravelCaseDisplay(scene,COTTAGES.meadow);
  const work=createTravelCaseWork(scene,avatar,display),pane=display.object.getObjectByName('재배상자 앞쪽의 미닫이 유리');
  const ray=new THREE.Raycaster(),hand=new THREE.Vector3(),tip=new THREE.Vector3(),direction=new THREE.Vector3();
  scene.add(avatar.object);avatar.setGroundSampler(()=>0);
  try{
    for(const [dx,dz] of [[0,-.98],[-.90,-.55],[.80,-.65]]){
      avatar.object.position.set(CASE_POSITION.x+dx,0,CASE_POSITION.z+dz);
      for(const kind of ['plant','lift']){
        display.sync(row(kind==='plant'?null:'taro','standard','sprout'));
        assert(work.start(kind,row('taro').plant));display.sync(row(kind==='plant'?'taro':null,'standard','sprout'));
        const jaws=scene.getObjectByName('유리상자 작업 집게');let carrying=0;
        for(let i=0;i<85;i++){
          work.update(1/60);display.update(1/60);scene.updateMatrixWorld(true);
          if(!jaws.visible)continue;
          jaws.geometry.computeBoundingBox();
          hand.set(0,.008,0);tip.set(0,jaws.geometry.boundingBox.max.y,0);jaws.localToWorld(hand);jaws.localToWorld(tip);
          const length=direction.subVectors(tip,hand).length();ray.set(hand,direction.normalize());ray.near=.005;ray.far=length-.006;
          assert.equal(ray.intersectObject(pane,false).length,0,kind+' at '+dx+','+dz+' on frame '+i);
          carrying++;
        }
        assert(carrying>10);work.clear();assert.equal(jaws.visible,false);
        ray.set(new THREE.Vector3(CASE_POSITION.x+.08,1,CASE_POSITION.z-.8),new THREE.Vector3(0,0,1));ray.near=.005;ray.far=.65;
        assert(ray.intersectObject(pane,false).length>0);
      }
    }
  }finally{work.dispose();display.dispose();avatar.dispose();}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,PerspectiveCamera,Scene,Vector3} from 'three';
import {createGardener} from '../src/models.js';
import {createIslandPlants} from '../src/volcanic-fruit-3d.js';
import {createVolcanicWork} from '../src/volcanic-work.js';
import {ISLAND_LAYOUT} from '../src/island-layout.js';

const row=(fruitId,varietyId,stage,maturity=1,ripeness=1)=>({fruitId,varietyId,stage,maturity,ripeness,moisture:.44});
function rig(){
  const parent=new Scene(),avatar=createGardener(),plants=createIslandPlants(parent,ISLAND_LAYOUT),work=createVolcanicWork(parent,avatar,ISLAND_LAYOUT);
  parent.add(avatar.object);avatar.setTool('plant','carrot');
  const pit=ISLAND_LAYOUT.pits[0];avatar.object.position.set(pit.pin.x,ISLAND_LAYOUT.ground(pit.pin.x,pit.pin.z),pit.pin.z);
  return {parent,avatar,pit,plants,work,cleanup(){work.dispose();plants.dispose();avatar.dispose();}};
}
const one=(parent,name)=>parent.getObjectByName(name);
test('island jobs require the real approached pit and the current planted crop or a ripe harvest',()=>{
  const v=rig();
  try{
    const ready=row('cactus','standard','ripe');v.plants.sync([ready]);
    assert.equal(v.work.start('harvest',1,ready),false);
    assert.equal(v.work.start('harvest',0,{...ready,ripeness:.7}),false);
    assert.equal(v.work.start('harvest',0,{...ready,fruitId:'grape'}),false);
    assert.equal(v.work.start('plant',0,{fruitId:null}),false);assert.equal(v.work.start('unknown',0,ready),false);
    v.avatar.object.position.z+=4;assert.equal(v.work.start('water',0,ready),false);
    assert.equal(one(v.parent,'Island gardening in progress'),undefined);
  }finally{v.cleanup();}
});

test('watering flows from the actual can over the accessible near bank; interrupted jobs release the tool',()=>{
  const v=rig(),matrix=new Matrix4(),p=new Vector3(),source=new Vector3();
  try{
    assert.equal(v.work.start('water',0,null),true);v.work.update(.60);
    const drops=one(v.parent,'Water from the gardener’s can');assert.ok(drops.count>5);
    assert.ok(v.avatar.waterSpout(source));const before=v.avatar.object.position.clone();
    let nearestTip=Infinity,lowest=Infinity;
    for(let i=0;i<drops.count;i++){drops.getMatrixAt(i,matrix);p.setFromMatrixPosition(matrix);
      assert.ok(p.z>v.pit.z+.77&&p.z<v.pit.pin.z+1);nearestTip=Math.min(nearestTip,p.distanceTo(source));
      lowest=Math.min(lowest,p.y);}
    assert.ok(nearestTip<.15);assert.ok(lowest<source.y);
    v.work.clear();assert.equal(v.work.active,false);assert.equal(v.avatar.waterSpout(source),null);
    assert.ok(before.equals(v.avatar.object.position));assert.equal(one(v.parent,'Island gardening in progress').visible,false);
  }finally{v.cleanup();}
});

test('all four picked samples start at a real bearing point, move to the basket and retire after repeated actions',()=>{
  for(const species of ['cactus','grape'])for(const variety of ['standard','early']){
    const v=rig(),before=row(species,variety,'ripe');
    try{
      // The simulation has already harvested and synchronized the next bloom.
      v.plants.sync([{...before,stage:'bloom',ripeness:0}]);
      const tree=one(v.parent,'Volcanic island garden plants').children.find(o=>o.userData.islandPit===0);
      assert.equal(tree.userData.harvestTargets.length,variety==='early'?2:3);
      assert.equal(v.work.start('harvest',0,before),true);v.work.update(.1);
      const sample=one(v.parent,'Picked island fruit'),start=sample.position.clone();
      assert.ok(tree.userData.harvestTargets.some(t=>tree.localToWorld(t.clone()).distanceTo(start)<.001));
      v.work.update(1.18);assert.ok(sample.position.distanceTo(start)>.4);
      assert.equal(v.work.start('water',0,before),true);assert.equal(sample.visible,false);
      v.work.update(2.2);assert.equal(v.work.active,false);assert.equal(one(v.parent,'Island gardening in progress').visible,false);
    }finally{v.cleanup();}
  }
});

test('a planted seedling is revealed on landing or cancellation, and disposal releases every temporary mesh',()=>{
  const v=rig(),seed=row('grape','early','sprout',0,0);
  try{
    v.plants.sync([seed]);const planted=one(v.parent,'Trained island grapevine');
    assert.equal(v.work.start('plant',0,seed),true);assert.equal(planted.visible,false);v.work.update(.95);assert.equal(planted.visible,true);
    assert.equal(v.work.start('plant',0,seed),true);assert.equal(planted.visible,false);
    const sample=one(v.parent,'Island seedling with its soil plug');let released=0;sample.geometry.addEventListener('dispose',()=>released++);
    v.work.dispose();v.work.dispose();assert.equal(released,1);assert.equal(planted.visible,true);assert.equal(one(v.parent,'Island gardening in progress'),undefined);
  }finally{v.cleanup();}
});

test('the working hand and pit stay framed from the side on desktop and portrait screens, and release the normal camera when closed',()=>{
  const v=rig(),seed=row('cactus','standard','sprout',.14,0);
  try{
    v.plants.sync([seed]);assert.ok(v.work.start('plant',0,seed));v.work.update(.43);
    const ground=ISLAND_LAYOUT.ground(v.pit.x,v.pit.z);
    for(const aspect of [1120/710,320/780]){
      const cam=new PerspectiveCamera(48,aspect,.1,180);
      assert.ok(v.work.frameCamera(cam));cam.updateMatrixWorld();
      const head=v.avatar.object.position.clone();head.y+=1.68;
      const ankle=v.avatar.object.position.clone(),bed=new Vector3(v.pit.x,ground+.05,v.pit.z);
      for(const p of [head,ankle,bed]){
        p.project(cam);assert.ok(Math.abs(p.x)<.91&&Math.abs(p.y)<.94);
      }
      assert.ok(Math.abs(head.x-bed.x)>.45,'the avatar does not overlap the seedling');
    }
    v.work.clear();const cam=new PerspectiveCamera();cam.position.set(2,3,4);
    assert.equal(v.work.frameCamera(cam),false);assert.deepEqual(cam.position.toArray(),[2,3,4]);
  }finally{v.cleanup();}
});

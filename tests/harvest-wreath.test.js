import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Raycaster,Vector3,PerspectiveCamera} from 'three';
import {createCottageRoom} from '../src/cottage-room.js';
import {WREATH_NAME} from '../src/harvest-wreath.js';
import {restoreHarvestExchange} from '../src/harvest-exchange.js';

const regions=['meadow','coast','highland'];
function record(regionId){
  const items={meadow:'rice/yeoul',coast:'satsuma/early',highland:'lavender/standard',island:'grape/early',mist:'ginger/standard'};
  const donations=Object.entries(items).map(([origin,id])=>{const [cropId,varietyId]=id.split('/');return {origin,id,cropId,varietyId};});
  return {year:3,regionId,personId:regionId,donations,premium:12,coins:54};
}
function restored(regionId,award=record(regionId)){
  return restoreHarvestExchange({version:1,total:1,lastYear:3,awards:{meadow:null,coast:null,highland:null,[regionId]:award}});
}

test('a first gift in one cottage does not appear in the others or allocate a mesh for legacy saves',()=>{
  for(const regionId of regions){
    const earned=createCottageRoom(regionId,{harvestExchange:restored('coast')});
    const legacy=createCottageRoom(regionId);
    try{
      const meshes=room=>{let n=0;room.object.traverse(o=>{if(o.isMesh)n++;});return n;};
      assert.equal(meshes(earned)-meshes(legacy),regionId==='coast'?1:0);
      assert.equal(!!earned.object.getObjectByName(WREATH_NAME),regionId==='coast');
      assert.equal(legacy.object.getObjectByName(WREATH_NAME),undefined);
    }finally{legacy.dispose();earned.dispose();}
  }
  const future=restored('coast',{...record('coast'),donations:[]});
  assert.equal(future.readOnly,true);
  const room=createCottageRoom('coast',{harvestExchange:future});
  assert.equal(room.object.getObjectByName(WREATH_NAME),undefined);
  room.dispose();
});

test('the wall wreath remains outside the cupboard, shares its room material and cuts away with the wall',()=>{
  const state=restoreHarvestExchange(),regionId='meadow',award=record(regionId),room=createCottageRoom(regionId,{harvestExchange:state});
  state.awards[regionId]=award;room.sync();const wreath=room.object.getObjectByName(WREATH_NAME);
  const box=new Box3().setFromObject(wreath,true);
  assert.ok(box.min.x>.79&&box.max.x<1.82);
  assert.ok(box.min.y>1.25&&box.max.y<2.65);
  assert.equal(wreath.parent.name,'north cutaway');
  assert.equal(wreath.material,room.object.getObjectByName('Oak floor and woven rug').material);
  room.camera(new PerspectiveCamera(),new Vector3(0,0,1.4),0,.45,8.5);
  const v=wreath.localToWorld(new Vector3(0,-.321,.1));
  const hit=room.pick(new Raycaster(new Vector3(v.x,v.y,v.z+.7),new Vector3(0,0,-1)));
  assert.equal(hit?.station.id,'cottage-exhibit');
  room.camera(new PerspectiveCamera(),new Vector3(0,0,1.4),Math.PI,.45,8.5);
  assert.equal(wreath.parent.visible,false);
  room.sync();assert.equal(room.object.getObjectByName(WREATH_NAME),wreath);
  let disposed=0;wreath.geometry.addEventListener('dispose',()=>disposed++);
  delete state.awards[regionId];room.sync();assert.equal(disposed,1);
  assert.equal(room.object.getObjectByName(WREATH_NAME),undefined);
  state.awards[regionId]=award;room.sync();
  const next=room.object.getObjectByName(WREATH_NAME);
  next.geometry.addEventListener('dispose',()=>disposed++);
  room.dispose();room.dispose();assert.equal(disposed,2);
});

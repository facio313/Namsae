import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,PerspectiveCamera,Raycaster,Vector3} from 'three';
import {createFarm,DAY_SECONDS} from '../src/farm.js';
import {createCottageRoom} from '../src/cottage-room.js';
import {restoreRainGarden} from '../src/rain-garden.js';
import {ROOM_STATIONS} from '../src/cottage-layout.js';

test('the empty, fresh and wilted vase share the reachable specimen stand and existing room material',()=>{
  const farm=createFarm(),state=restoreRainGarden(null,farm);
  const room=createCottageRoom('meadow',{farm,rainGarden:state});
  const vase=room.object.getObjectByName('이슬골 한 송이 화병');
  try{
    const exhibition=room.object.getObjectByName('Regional specimen stand');
    assert.ok(vase);assert.equal(vase.material,exhibition.material);assert.equal(vase.children.length,0);
    const station=ROOM_STATIONS.find(s=>s.id==='cottage-exhibit');
    room.camera(new PerspectiveCamera(),new Vector3(station.x,0,station.z),0,.49,8.5);
    room.object.updateMatrixWorld(true);
    const bounds=new Box3().setFromObject(vase,true);
    assert.ok(bounds.min.x>3.3&&bounds.max.x<4.18&&bounds.min.z>1.26&&bounds.max.z<1.68);
    assert.ok(Math.abs(bounds.min.y-.898)<.002);
    const hit=room.pick(new Raycaster(new Vector3(3.22,1.034,1.46),new Vector3(1,0,0)));
    assert.equal(hit?.station.id,'cottage-exhibit');
    farm.elapsed=8*DAY_SECONDS;state.vaseStem={species:'iris',cutAt:farm.elapsed,bed:0};room.sync();
    const fresh=vase.getObjectByName('화병의 꽃창포 한 줄기');assert.ok(fresh);
    const high=new Box3().setFromObject(fresh,true).max.y;
    let disposed=0;fresh.geometry.addEventListener('dispose',()=>disposed++);
    room.sync();assert.equal(vase.children[0],fresh);
    farm.elapsed+=3*DAY_SECONDS;room.sync();assert.equal(disposed,1);
    const wilted=vase.getObjectByName('화병의 시든 꽃창포 한 줄기');assert.ok(wilted);
    assert.ok(new Box3().setFromObject(wilted,true).max.y<high-.09);
    state.vaseStem={species:'daisy',cutAt:farm.elapsed,bed:1};room.sync();assert.ok(vase.getObjectByName('화병의 구절초 한 줄기'));
    farm.elapsed+=3*DAY_SECONDS;room.sync();assert.ok(vase.getObjectByName('화병의 시든 구절초 한 줄기'));
    state.vaseStem=null;room.sync();assert.equal(vase.children.length,0);
    const coast=createCottageRoom('coast',{farm,rainGarden:state});
    try{assert.equal(coast.object.getObjectByName(vase.name),undefined);}finally{coast.dispose();}
  }finally{room.dispose();}
});

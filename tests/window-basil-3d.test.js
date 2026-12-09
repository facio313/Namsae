import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Raycaster} from 'three';
import {createCottageRoom} from '../src/cottage-room.js';
import {createFarm} from '../src/farm.js';
import {advanceWindowBasil,restoreWindowBasil,tendWindowBasil} from '../src/window-basil.js';
import {restoreBasket} from '../src/harvest-basket.js';

test('the cottage sill provides a pickable local station and its live pots and rooting jar rebuild at visual stages',()=>{
  const farm=createFarm(),basil=restoreWindowBasil(null,farm),basket=restoreBasket();
  const room=createCottageRoom('meadow',{windowBasil:basil,farm}),win=basil.gardens.meadow;
  const model=room.object.getObjectByName('바질 창가와 물꽂이 병');
  const geometry=()=>model.getObjectByName('바질 토분, 잎과 새 뿌리').geometry;
  try{
    const ray=new Raycaster(new Vector3(-2.17,5,-3),new Vector3(0,-1,0));
    room.scene.updateMatrixWorld(true);assert.equal(room.pick(ray).station.id,'cottage-basil');
    const empty=geometry();
    tendWindowBasil(basil,farm,basket,'buy',0,win.revision);room.sync();
    const growing=geometry();assert.ok(growing.attributes.position.count>empty.attributes.position.count);
    farm.elapsed=1;advanceWindowBasil(basil,farm);room.sync();
    const firstLeafPair=geometry();
    farm.elapsed=2;advanceWindowBasil(basil,farm);room.sync();assert.equal(geometry(),firstLeafPair);
    farm.elapsed=55;advanceWindowBasil(basil,farm);tendWindowBasil(basil,farm,basket,'cut',0,win.revision);
    room.sync();const sprig=geometry();
    farm.elapsed=149;advanceWindowBasil(basil,farm);room.sync();assert.notEqual(geometry(),sprig);
    let released=0;geometry().addEventListener('dispose',()=>released++);
    room.dispose();assert.equal(released,1);
  }finally{room.dispose();}
});

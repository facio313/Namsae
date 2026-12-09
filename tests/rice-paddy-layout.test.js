import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {PADDY_PLOTS,ricePlotAt} from '../src/rice-paddy-layout.js';
import {SPAWN,clearSegment,findPath,insideBed} from '../src/navigation.js';
import {createWorld} from '../src/world.js';

test('the river bridge and both level banks connect on foot without a shortcut through a planted terrace',()=>{
  const world=createWorld(new Group(),'meadow');
  try{
    world.syncPaddyAnnex('ready','hold');
    const walk=(x,z)=>!insideBed(x,z,.18)&&world.canWalk(x,z);
    let from=SPAWN;
    for(const plot of PADDY_PLOTS){
      const mark=world.landmarks.find(m=>m.id===plot.id);
      assert.equal(mark.x,plot.pin.x);
      assert.equal(world.groundHeight(mark.x,mark.z),plot.bankY);
      assert.ok(world.groundHeight(plot.x,plot.z)<plot.bedY);
      assert.equal(walk(plot.x,plot.z),false);
      assert.equal(ricePlotAt(plot.x,plot.z),plot);
      assert.equal(ricePlotAt(mark.x,mark.z),undefined);
      const route=findPath(from,plot.pin,walk);
      assert.deepEqual(route.at(-1),plot.pin);
      for(const next of route){assert.ok(clearSegment(from,next,walk));from=next;}
    }
    assert.ok(findPath(from,SPAWN,walk).length);
    let last=world.groundHeight(12,-19);
    for(let z=-18.99;z< -17.4;z+=.01){
      const y=world.groundHeight(12,z);assert.ok(Math.abs(y-last)<.035);last=y;
    }
  }finally{world.dispose();}
});

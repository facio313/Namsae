import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Box3} from 'three';
import {createWorld} from '../src/world.js';
import {createOrchard} from '../src/orchard-3d.js';
import {getOrchardTrees,restoreOrchard} from '../src/orchard.js';
import {createFarm} from '../src/farm.js';
import {OLIVE_PLOT as site,oliveViewingLane} from '../src/olive-terrace-layout.js';
import {ORCHARDS} from '../src/orchard-models-layout.js';
import {SPAWN,findPath,insideBed} from '../src/navigation.js';

test('a third coastal parcel has a unique sign, walkable map stop and its own fruiting tree beside both original citrus wells',t=>{
  const scene=new Group(),world=createWorld(scene,'coast'),grove=createOrchard(scene,'coast',world);
  const farm=createFarm();farm.regionId='coast';grove.sync(getOrchardTrees(restoreOrchard(null,farm),farm));
  t.after(()=>{grove.dispose();world.dispose();});
  assert.deepEqual(grove.spots.map(s=>[s.x,s.z]),ORCHARDS.coast.spots);
  const destination=world.landmarks.find(m=>m.id===site.id);
  assert.deepEqual({x:destination.x,z:destination.z},site.pin);assert.equal(grove.nearest(site.pin.x,site.pin.z),null);
  const walk=(x,z)=>world.canWalk(x,z)&&grove.canWalk(x,z)&&!insideBed(x,z,.18);
  for(const start of [SPAWN,{x:ORCHARDS.coast.pin[0],z:ORCHARDS.coast.pin[1]}]){
    assert.deepEqual(findPath(start,site.pin,walk,world.canCross).at(-1),site.pin);
  }
  assert.equal(walk(site.x,site.z),false);
  assert.ok(world.trees.every(tree=>oliveViewingLane(tree.x,tree.z)>=2.25));
  const sign=world.object.getObjectByName('해풍 올리브밭 낮은 경계석과 표찰'),name='해풍 미션올리브 나무';
  assert.ok(sign);world.syncOlive('land');assert.equal(world.object.getObjectByName(name),undefined);
  world.syncOlive('rest');const bare=world.object.getObjectByName(name).geometry;
  world.syncOlive('green');const green=world.object.getObjectByName(name);
  assert.ok(green.geometry.attributes.position.count>bare.attributes.position.count);
  const box=new Box3().setFromObject(green);assert.ok(box.max.y-box.min.y>2.2);
  assert.ok(ORCHARDS.coast.spots.every(([x,z])=>x<box.min.x||z<box.min.z));
  world.syncOlive('green');assert.equal(world.object.getObjectByName(name),green);
  const before=green.geometry.attributes.color.array.slice();
  world.syncOlive('ripe');const ripe=world.object.getObjectByName(name);
  assert.deepEqual(ripe.geometry.attributes.position.array,green.geometry.attributes.position.array);
  assert.notDeepEqual(ripe.geometry.attributes.color.array,before);assert.equal(world.object.getObjectByName(sign.name),sign);
});

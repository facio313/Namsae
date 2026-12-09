import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {createWorld} from '../src/world.js';
import {createFarm} from '../src/farm.js';
import {POTATO_PLOTS,potatoPlotAt} from '../src/potato-field-layout.js';
import {restorePotatoes} from '../src/potato-field.js';
import {SPAWN,insideBed,findPath} from '../src/navigation.js';

test('both ridges have a reachable working edge and visible soil, plants and field boundaries matching ownership',t=>{
  const world=createWorld(new Group(),'meadow'),farm=createFarm(),state=restorePotatoes(null,farm);
  t.after(()=>world.dispose());world.syncPotatoes(state);
  const group=world.object.getObjectByName('씨감자밭'),mesh=name=>group.getObjectByName(name);
  const walk=(x,z)=>world.canWalk(x,z)&&!insideBed(x,z,.18);
  let from=SPAWN;
  for(const [i,site] of POTATO_PLOTS.entries()){
    const destination=world.landmarks.find(m=>m.id===site.id);
    assert.equal(destination.potatoIndex,i);assert.ok(walk(site.pin.x,site.pin.z));
    const route=findPath(from,site.pin,walk,world.canCross);
    assert.deepEqual(route.at(-1),site.pin);
    assert.equal(potatoPlotAt(site.x,site.z),site);assert.equal(walk(site.x,site.z),false);
    assert.equal(mesh(site.name+' 고른 흙').visible,i===0);
    assert.ok(mesh(site.name+' 경계 말뚝'));from=site.pin;
  }
  const initial=POTATO_PLOTS[0].name,annex=POTATO_PLOTS[1].name;
  assert.ok(mesh(annex+' 매입 전 풀밭').visible);
  state.ownsAnnex=true;Object.assign(state.plots[0],{planted:true,growth:3500,moisture:405,hilled:false});
  world.syncPotatoes(state);
  assert.ok(mesh(annex+' 고른 흙').visible);assert.equal(mesh(annex+' 매입 전 풀밭').visible,false);
  const leaves=mesh(initial+' 감자 포기');assert.ok(leaves.geometry.attributes.position.count>0);
  world.syncPotatoes(state);assert.equal(mesh(initial+' 감자 포기'),leaves);
  state.plots[0].hilled=true;world.syncPotatoes(state);
  assert.equal(mesh(initial+' 고른 흙').visible,false);assert.ok(mesh(initial+' 북돋운 흙').visible);
  const xs=POTATO_PLOTS[0].x,zs=POTATO_PLOTS[0].z;
  const peak=soil=>{const xyz=soil.geometry.attributes.position;let height=-Infinity;
    for(let i=0;i<xyz.count;i++)if(Math.abs(xyz.getX(i)-xs)<.2&&Math.abs(xyz.getZ(i)-zs)<.1)height=Math.max(height,xyz.getY(i));return height;};
  assert.ok(peak(mesh(initial+' 북돋운 흙'))-peak(mesh(initial+' 고른 흙'))>.13);
  Object.assign(state.plots[0],{planted:false,growth:0,moisture:0,hilled:false});world.syncPotatoes(state);
  assert.equal(mesh(initial+' 감자 포기'),undefined);assert.ok(mesh(initial+' 고른 흙').visible);
});

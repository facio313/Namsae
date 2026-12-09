import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Box3} from 'three';
import {outdoorPotYard} from '../src/pot-yard-scene.js';
import {createOrchard} from '../src/orchard-3d.js';
import {createRicePaddy} from '../src/rice-paddy-3d.js';
import {PADDY_PLOTS} from '../src/rice-paddy-layout.js';
import {getOrchardTrees,restoreOrchard} from '../src/orchard.js';
import {getPaddyPlots,restorePaddy} from '../src/rice-paddy.js';
import {createFarm} from '../src/farm.js';

test('the local identifier follows the living cultivar and its geometry when a planted clay pot moves',()=>{
  const rows=[{id:0,x:4,z:11,cropId:'tomato',varietyId:'heirloom',growth:1,moisture:.4}];
  const yard=outdoorPotYard(new Group(),'meadow',(_x,z)=>z*.06,rows);
  try{
    for(const z of [11,13]){
      rows[0].z=z;yard.view.sync(rows);
      const before=structuredClone(rows),tag=yard.inspectCultivar(0);
      assert.equal(tag.name,'금빛방울토마토');assert.equal(tag.state,'수확 가능');
      assert.equal(tag.anchor.z,z);assert.ok(tag.anchor.y>new Box3().setFromObject(yard.view.meshFor(0)).max.y);
      assert.deepEqual(rows,before);
    }
    rows[0].cropId=null;yard.view.sync(rows);assert.equal(yard.inspectCultivar(0),null);
  }finally{yard.dispose();}
});

test('tree identification names the rootstock cultivar above its rendered canopy in all seasons',()=>{
  const farm=createFarm(),orchard=restoreOrchard(null,farm);
  orchard.gardens.meadow[0]={fruitId:'plum',varietyId:'early',maturity:1,ripeness:.13,pruned:false,moisture:.75};
  const grove=createOrchard(new Group(),'meadow',{groundHeight:()=>1});
  try{
    for(const elapsed of [0,24*240]){
      farm.elapsed=elapsed;
      const rows=getOrchardTrees(orchard,farm);
      grove.sync(rows);
      const tag=grove.inspectCultivar(0);
      assert.equal(tag.cropId,'plum');assert.equal(tag.varietyId,'early');assert.equal(tag.state,rows[0].stageName);
      assert.ok(tag.anchor.y>2);assert.equal(tag.anchor.x,grove.spots[0].x);
      assert.equal(grove.inspectCultivar(1),null);
    }
  }finally{grove.dispose();}
});

test('rice identification points at a planted hill alongside the sluice and follows flooding, heading and harvest',()=>{
  const farm=createFarm(),paddy=restorePaddy(null,farm),view=createRicePaddy(new Group());
  const site=PADDY_PLOTS[0],row=paddy.plots[0];row.varietyId='noeul';
  try{
    for(const [growth,water,state] of [[.15,.20,'논물 받기'],[.75,.70,'논물 빼기'],[1,.15,'벼 베기 가능']]){
      Object.assign(row,{growth,water});view.sync(getPaddyPlots(paddy,farm));
      const tag=view.inspectCultivar(site.id);
      assert.equal(tag.name,'노을찰벼');assert.equal(tag.type,'논벼');assert.equal(tag.state,state);
      assert.ok(tag.anchor.x>site.pin.x&&tag.anchor.x<site.x);
      assert.ok(tag.anchor.y>site.bedY);assert.ok(Math.abs(tag.anchor.z-site.z)<site.depth/2);
    }
    Object.assign(row,{growth:0,varietyId:null,stubble:true});view.sync(getPaddyPlots(paddy,farm));
    assert.equal(view.inspectCultivar(site.id),null);assert.equal(view.inspectCultivar('bridge'),null);
  }finally{view.dispose();}
});

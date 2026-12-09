import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {createFarm} from '../src/farm.js';
import {restoreVolcanicGarden,enterVolcanicGarden,VOLCANIC_FRUITS} from '../src/volcanic-garden.js';
import {restoreMistGarden,enterMistGarden,MIST_CROPS} from '../src/mist-garden.js';
import {createVolcanicIsland} from '../src/volcanic-island.js';
import {createMistRoom} from '../src/mist-room.js';

function drawables(scene){
  const ids=[];scene.traverse(n=>{if(n.isMesh||n.isLine||n.isPoints)ids.push(n.uuid);});return ids;
}
function onCanopy(mesh,anchor){
  const p=mesh.worldToLocal(new Vector3(anchor.x,anchor.y,anchor.z));
  p.y-=.075;
  const a=mesh.geometry.getAttribute('position'),v=new Vector3();
  for(let i=0;i<a.count;i++)if(v.fromBufferAttribute(a,i).distanceToSquared(p)<1e-10)return true;
  return false;
}

test('real island fruit and pad labels follow living foliage, excluding trellis, soil, net and shore',()=>{
  const farm=createFarm();farm.regionId='coast';
  const garden=restoreVolcanicGarden(null,farm);enterVolcanicGarden(garden,farm);
  const room=createVolcanicIsland('coast',{farm,volcanicGarden:garden});
  try{
    assert.equal(room.inspectCultivar('isle-pit-0'),null);
    assert.equal(room.inspectCultivar('isle-net'),null);
    Object.assign(garden.plots[0],{fruitId:'grape',varietyId:'early',maturity:.14,ripeness:0});
    Object.assign(garden.plots[1],{fruitId:'cactus',varietyId:'standard',maturity:1,ripeness:1});
    room.sync();
    room.scene.position.set(2,.3,-4);room.scene.rotation.y=.32;
    const entities=drawables(room.scene),old=structuredClone(garden);
    farm.elapsed+=10000;
    const sprout=room.inspectCultivar('isle-pit-0'),ripe=room.inspectCultivar('isle-pit-1');
    assert.deepEqual([sprout.cropId,sprout.varietyId,sprout.name,sprout.type,sprout.state],
      ['grape','early',VOLCANIC_FRUITS.grape.varieties.early.name,'조생 품종','어린 모종']);
    assert.deepEqual([ripe.type,ripe.state],['기본 품종','수확 가능']);
    const grape=room.scene.getObjectByName('Trained island grapevine'),cactus=room.scene.getObjectByName('Island prickly pear');
    assert.ok(onCanopy(grape,sprout.anchor));assert.ok(onCanopy(cactus,ripe.anchor));
    grape.geometry.computeBoundingBox();
    const tip=grape.worldToLocal(new Vector3(sprout.anchor.x,sprout.anchor.y,sprout.anchor.z));
    assert.ok(tip.y<grape.geometry.boundingBox.max.y-.3);
    assert.deepEqual(garden,old);assert.deepEqual(drawables(room.scene),entities);
    garden.plots[0].fruitId=null;assert.equal(room.inspectCultivar('isle-pit-0'),null);
    assert.equal(room.inspectCultivar('isle-lookout'),null);
  }finally{room.dispose();}
});

test('wetland labels follow the real central plant, its stage and removal without simulating an elapsed night',()=>{
  const farm=createFarm(),garden=restoreMistGarden(null,farm);enterMistGarden(garden,farm);
  const room=createMistRoom('meadow',{farm,mistGarden:garden});
  try{
    for(const landmark of ['mist-bed-0','mist-drain','mist-entry','mist-lookout'])assert.equal(room.inspectCultivar(landmark),null);
    Object.assign(garden.plots[1],{cropId:'taro',varietyId:'standard',growth:.3});
    Object.assign(garden.plots[2],{cropId:'ginger',varietyId:'early',growth:1});room.sync();
    const old=structuredClone(garden),entities=drawables(room.scene);farm.elapsed+=240;
    const taro=room.inspectCultivar('mist-bed-1'),ginger=room.inspectCultivar('mist-bed-2');
    assert.deepEqual([taro.name,taro.type,taro.state],[MIST_CROPS.taro.varieties.standard.name,'기본 품종','잎이 펴지는 중']);
    assert.deepEqual([ginger.name,ginger.type,ginger.state],[MIST_CROPS.ginger.varieties.early.name,'조생 품종','수확 가능']);
    const leaf=room.scene.getObjectByName('토란 포기와 알줄기'),stem=room.scene.getObjectByName('생강 포기와 땅속줄기');
    assert.ok(onCanopy(leaf,taro.anchor));assert.ok(onCanopy(stem,ginger.anchor));
    const local=leaf.worldToLocal(new Vector3(taro.anchor.x,taro.anchor.y,taro.anchor.z));
    assert.ok(Math.abs(local.x)<.7);
    assert.deepEqual(garden,old);assert.deepEqual(drawables(room.scene),entities);
    garden.plots[2].cropId=null;assert.equal(room.inspectCultivar('mist-bed-2'),null);
    room.sync();assert.equal(room.inspectCultivar('mist-bed-2'),null);
  }finally{room.dispose();}
});

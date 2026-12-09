import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {gardenThreshold,thresholdSun} from '../src/world-threshold.js';
import {indexCameraObstacles} from '../src/camera-collision.js';
import {createSceneryQuality} from '../src/scenery-quality.js';
import {disposeGroup} from '../src/world-geometry.js';

test('the hoop catches genuinely low sun on both seasonal horizons; rain, snow, noon and midnight suppress drifting seeds',()=>{
  for(const [seasonId,rise] of [['spring',6],['summer',5],['autumn',6.5],['winter',7.3]]){
    const at=(hour,weatherId='clear')=>thresholdSun({hour:Math.floor(hour),minute:(hour%1)*60,seasonId,weatherId});
    assert.ok(at(rise+.35)>.99);assert.ok(at(24-rise-.2)>.99);assert.equal(at(12),0);assert.equal(at(0),0);
    assert.ok(at(rise+.35,'snow')<=.10);assert.ok(at(rise+.35,'rain')<=.075);
  }
});

test('the ordinary meshes leave the gate camera free, use persistent buffers and release all materials and geometries with their world',()=>{
  const scene=new THREE.Group(),gate=gardenThreshold(scene,'highland'),quality=createSceneryQuality(scene);
  const hoop=gate.object.getObjectByName('Weathered brass garden hoop'),pollen=gate.object.getObjectByName('Seed dust beside the arch');
  const rim=gate.object.getObjectByName('Low sun on the brass lip'),buffer=pollen.geometry.attributes.position;
  const from=new THREE.Vector3(-1,3.6,-17),to=new THREE.Vector3(-2.1,3.6,-20.7);
  assert.equal(indexCameraObstacles(scene)(from,to),from.distanceTo(to));
  gate.update(2,{hour:6,minute:25,weatherId:'clear',seasonId:'spring'});assert.equal(rim.visible,true);assert.equal(pollen.visible,true);
  const bright=hoop.material.emissiveIntensity;quality.setLight(true);assert.equal(pollen.geometry.drawRange.count,13);
  gate.update(3,{hour:6,minute:25,weatherId:'rain',seasonId:'spring'});assert.equal(pollen.visible,false);assert.ok(hoop.material.emissiveIntensity<bright*.15);
  gate.update(4,{hour:12,minute:0,weatherId:'clear',seasonId:'spring'});assert.equal(hoop.visible,true);assert.equal(rim.visible,false);
  quality.setLight(false);assert.equal(pollen.geometry.drawRange.count,30);assert.equal(pollen.geometry.attributes.position,buffer);
  let freed=0;const geo=pollen.geometry,mat=rim.material;
  geo.addEventListener('dispose',()=>freed++);mat.addEventListener('dispose',()=>freed++);
  quality.dispose();disposeGroup(scene);assert.equal(freed,2);assert.equal(scene.children.length,0);
});

test('woodland sunlight is confined to three local clearings and the coast allocates no new effect',()=>{
  const scene=new THREE.Group();assert.equal(gardenThreshold(scene,'coast'),null);assert.equal(scene.children.length,0);
  const forest=gardenThreshold(scene,'meadow'),shafts=forest.object.getObjectByName('Dappled sunlight on the woodland path');
  forest.update(1,{hour:6,minute:19,weatherId:'clear',seasonId:'spring'});assert.equal(shafts.visible,true);
  const bounds=new THREE.Box3().setFromObject(shafts);assert.ok(bounds.min.z< -15&&bounds.max.z< -5);
  assert.ok(bounds.min.x> -10&&bounds.max.x<6);assert.ok(bounds.max.y-bounds.min.y<5);
  forest.update(2,{hour:12,minute:10,weatherId:'clear',seasonId:'spring'});assert.equal(shafts.visible,false);disposeGroup(scene);
});

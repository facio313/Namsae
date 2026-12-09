import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,PerspectiveCamera,Vector3} from 'three';
import {fieldCultivar,createCropInspectionTag,NEAR_BED_DISTANCE} from '../src/crop-inspection-tag.js';
import {SOIL_RULES} from '../src/farm.js';

test('field identification matches the planted variety, including saved standard beds and dry soil at the growth cutoff',()=>{
  assert.deepEqual(fieldCultivar({cropId:'tomato',growth:1,moisture:0}),{name:'홍등토마토',type:'기본 품종',state:'수확 가능'});
  assert.deepEqual(fieldCultivar({cropId:'tomato',varietyId:'early',growth:.79,moisture:SOIL_RULES.minGrowingMoisture}),{name:'샛별토마토',type:'조생 품종',state:'물 필요'});
  assert.deepEqual(fieldCultivar({cropId:'tomato',varietyId:'heirloom',growth:.99,moisture:.25}),{name:'금빛방울토마토',type:'육성 품종',state:'자라는 중'});
  assert.equal(fieldCultivar({cropId:null}),null);
});

test('a distant hovered plot, or a cell that was just emptied, needs no label or graphics allocation',()=>{
  const layer=new Group(),tag=createCropInspectionTag(layer),camera=new PerspectiveCamera();
  const plant=new Group(),player=new Vector3(NEAR_BED_DISTANCE+.001,0,0);
  const subject=fieldCultivar({cropId:'pea',growth:.6,moisture:.5});
  tag.update(subject,plant,player,camera,400);assert.equal(tag.visible,false);
  tag.update(null,plant,new Vector3(),camera,400);tag.dispose();
  assert.equal(layer.children.length,0);
});

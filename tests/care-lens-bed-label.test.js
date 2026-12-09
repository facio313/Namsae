import test from 'node:test';
import assert from 'node:assert/strict';
import {BoxGeometry,Group,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene} from 'three';
import {fieldLabel} from '../src/bed-label.js';
import {blocksCareSight} from '../src/care-lens-occlusion.js';
import {createCareLens} from '../src/care-lens-view.js';
import {createFarm} from '../src/farm.js';
import {BEDS,cellPosition} from '../src/navigation.js';

test('the portrait soil probe reaches 8.5 cm beside the widened tomato plaque',t=>{
  const previous=globalThis.document,noop=()=>{};
  const brush={fillRect:noop,stroke:noop,roundRect:noop,beginPath:noop,fillText:noop,measureText:text=>({width:Array.from(text).length*83}),createLinearGradient:()=>({addColorStop:noop})};
  globalThis.document={createElement:()=>({getContext:()=>brush})};
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});

  const farm=createFarm(),site={kind:'bed',regionId:'meadow',bed:0,cell:3};
  for(const row of farm.regions.meadow.beds)for(const cell of row)cell.cropId=null;
  Object.assign(farm.regions.meadow.beds[0][3],{cropId:'tomato',varietyId:'early',growth:.68});

  const scene=new Scene(),avatar=new Group(),plant=new Group(),sign=fieldLabel(1);
  sign.userData.paint({name:'홍등토마토',pigment:'original'});
  sign.position.set(BEDS[0][0]-1.83,.60,BEDS[0][1]+.85);
  const crop=new Mesh(new BoxGeometry(.13,.24,.10),new MeshBasicMaterial()),at=cellPosition(0,3);
  plant.position.set(at.x,.37,at.z);crop.position.y=.12;plant.add(crop);scene.add(plant,sign,avatar);
  t.after(()=>scene.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose();}));

  const area={top:0,left:0,width:390,height:844},stage={top:53,left:9,width:372,height:328};
  const context={farm,region:'meadow',plots:new Map([[3,{mesh:plant}]]),bedHeight:()=>.38};
  const spot={x:-216,z:261};
  function probe(){
    const camera=new PerspectiveCamera(52,390/844,.12,150);
    camera.position.set(at.x,2.37,at.z+2);camera.lookAt(plant.position);camera.updateMatrixWorld();
    const lens=createCareLens({camera,canvas:{getBoundingClientRect:()=>area},context:()=>context,avatar,
      visibleScene:()=>scene,light:()=>true,reducedMotion:()=>true,toggle(){},ground:()=>0,
      blocked:(ray,point)=>blocksCareSight([sign],ray,point)});
    try{
      assert(lens.open([{site,metrics:{ph:6.3}}]));lens.viewport(stage);
      assert(lens.focus('soil',{coreOffsetMm:spot,soilLayer:'root',depthCm:8.5}));lens.step(0);
      assert.deepEqual(lens.coreOffset(site),spot);
      return lens.coreHit(site,8.5);
    }finally{lens.close(true);}
  }
  // Both attempts retain the same physical plaque in the final pick ray.
  // Without it in the camera's survey, its painted face covers the probe.
  assert.equal(probe(),null);
  context.bedSigns=[sign];
  const measured=probe();
  assert.equal(measured?.soilFace,'sample');assert(Math.abs(measured.depthCm-8.5)<.001);
  assert(sign.visible&&sign.children.every(child=>child.visible));
});

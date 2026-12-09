import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {outdoorPotYard} from '../src/pot-yard-scene.js';
import {createRicePaddy} from '../src/rice-paddy-3d.js';
import {PADDY_PLOTS} from '../src/rice-paddy-layout.js';
import {createMistPlants} from '../src/mist-plants.js';
import {MIST_BEDS} from '../src/mist-layout.js';
import {cropOrbit,fieldCropPhotoReach,fieldCropPhotoLens,nearbyCropFrame} from '../src/crop-camera.js';

test('a player can frame the actual foliage, orbit above the earth, and stop before a wall',()=>{
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(.4,1,.6));
  mesh.position.set(.2,.9,-.1);
  const plots=new Map([[0,{mesh}]]);
  const garden={beds:[[{cropId:'tomato',varietyId:'standard',growth:.65,moisture:1}]]};
  const target=nearbyCropFrame({player:{x:0,z:0},ground:()=>0,plots,garden});
  assert.ok(Math.abs(target.y-.9)<.001);
  const camera=new THREE.PerspectiveCamera(),ground=()=>1.05;
  cropOrbit(camera,target,.4,.13,ground);
  assert.ok(camera.position.y>=1.165-1e-8);
  assert.ok(camera.getWorldDirection(new THREE.Vector3()).distanceTo(new THREE.Vector3(.2,.9,-.1).sub(camera.position).normalize())<1e-6);
  cropOrbit(camera,target,.4,.13,ground,()=>.43);
  assert.ok(Math.abs(camera.userData.plantFocusDistance-.43)<.001);
  assert.equal(nearbyCropFrame({player:{x:50,z:0},ground,plots,garden}),null);
  mesh.geometry.dispose();mesh.material.dispose();
});

test('a carrot photograph frames the live above-ground silhouette inside its chosen paper',()=>{
  const group=new THREE.Group(),crown=new THREE.Mesh(new THREE.ConeGeometry(.21,.41,9));
  const root=new THREE.Mesh(new THREE.ConeGeometry(.05,.52,9));
  crown.position.y=.205;root.position.y=-.26;group.position.set(1,.37,-.2);group.add(crown,root);
  const plots=new Map([[0,{mesh:group}]]),garden={beds:[[{cropId:'carrot',growth:1,moisture:1}]]};
  const target=nearbyCropFrame({player:group.position,ground:()=>0,plots,garden});
  assert.ok(Math.abs(target.y-(.37+.205))<.001);
  const yaw=.74,pitch=.31,center=new THREE.Vector3(target.x,target.y,target.z);
  for(const [ratio,focal,centerX,centerY] of [[16/9,1.57,.5,.47],[4/5,1.31,.47,.49],[1,1.62,.52,.51]]){
    const reach=fieldCropPhotoReach(target,yaw,pitch,ratio,{focal,centerX,centerY});
    const cam=new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2*Math.atan(.5/focal)),ratio,.01,20);
    cropOrbit(cam,{...target,reach},yaw,pitch,()=>-1);
    assert.ok(cam.position.distanceTo(center)>.3);
    for(const points of target.outlines)for(let i=0;i<points.length;i+=3){
      const p=new THREE.Vector3().fromArray(points,i).project(cam),u=centerX+p.x/2,v=centerY-p.y/2;
      assert.ok(u>=.07&&u<=.93&&v>=.07&&v<=.93,`leaf at ${u}, ${v} on ${ratio} paper`);
    }
  }
  crown.geometry.dispose();crown.material.dispose();root.geometry.dispose();root.material.dispose();
});


test('close inspection frames a whole clay pot, one rice hill above water and one central wetland plant',()=>{
  const world=new THREE.Group(),ground=()=>.41;
  const rows=[{id:0,x:5,z:12,cropId:'carrot',varietyId:'standard',growth:1,moisture:.78}];
  const pots=outdoorPotYard(world,'meadow',ground,rows),rice=createRicePaddy(world),forest=createMistPlants(world,MIST_BEDS);
  const frame=tag=>{
    const subject=nearbyCropFrame({local:tag,ground});
    assert.equal(subject.name,tag.name);
    const bounds=new THREE.Box3();
    for(const outline of subject.outlines)for(let i=0;i<outline.length;i+=3)bounds.expandByPoint(new THREE.Vector3().fromArray(outline,i));
    return {subject,bounds,span:bounds.getSize(new THREE.Vector3())};
  };
  try{
    pots.view.sync(rows);
    const pot=frame(pots.inspectCultivar(0));
    assert.ok(pot.bounds.min.y>=.408&&pot.bounds.min.y<.44);
    assert.ok(pot.span.x>.72&&pot.span.x<.80&&pot.span.y>.60);
    assert.equal(pots.inspectCultivar(1),null);
    const samples=['yeoul','noeul'].map(varietyId=>({varietyId,stage:'ripe',growth:1,water:.81,gate:'hold',canHarvest:true}));
    rice.sync(samples);
    assert.equal(rice.inspectCultivar(PADDY_PLOTS[2].id),null);
    samples.push({...samples[0],water:.64});rice.sync(samples);
    for(const plot of PADDY_PLOTS){
      const tag=rice.inspectCultivar(plot.id),crop=frame(tag);
      const water=world.getObjectByName(plot.name+' 논물').position.y;
      assert.ok(crop.bounds.min.y>=water-.01601);
      assert.ok(crop.span.x<1.15&&crop.span.z<1.15&&crop.span.y>.35);
      assert.ok(Math.abs(crop.subject.x-plot.x)>1.4,'camera frames the visible bank-side hill');
    }
    rice.sync(samples.map(row=>({...row,growth:0,stage:'seedling',stageName:'어린 모',canHarvest:false})));
    const plot=PADDY_PLOTS[0],transplant=frame(rice.inspectCultivar(plot.id));
    const line=world.getObjectByName(plot.name+' 논물').position.y;
    assert.ok(transplant.bounds.min.y<line-.10&&transplant.bounds.min.y>plot.bedY-.025);
    forest.sync([{cropId:'taro',varietyId:'standard',stage:'ripe',stageName:'수확 가능',growth:1,moisture:.7}]);
    const bed=MIST_BEDS[0],plant=frame(forest.inspectCultivar(bed.id));
    assert.ok(plant.span.x<1.50&&plant.span.z<1.50&&plant.span.y>.7);
    assert.ok(Math.hypot(plant.subject.x-bed.x,plant.subject.z-bed.z)<.52);
    forest.sync([]);assert.equal(forest.inspectCultivar(bed.id),null);
  }finally{pots.dispose();rice.dispose();forest.dispose();}
});

test('a two-centimetre bud fills the macro view without crossing the normal near plane',()=>{
  const world=new THREE.Group(),bud=new THREE.Mesh(new THREE.SphereGeometry(.011,12,8));
  bud.position.set(.13,.323,-.21);world.add(bud);
  try{
    const tag={name:'새벽향생강',photoPart:()=>({mesh:bud})},subject=nearbyCropFrame({local:tag});
    const lens={focal:1.55,centerX:.5,centerY:.5},ratio=16/9,yaw=.52,pitch=.31;
    const {reach,magnification}=fieldCropPhotoLens(subject,yaw,pitch,ratio,lens);
    assert.ok(magnification>5&&magnification<=6&&reach>=.31);
    const zoom=new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2*Math.atan(.5/(lens.focal*magnification))),ratio,.12,190);
    cropOrbit(zoom,{...subject,reach},yaw,pitch,()=>.30);
    let top=-Infinity,bottom=Infinity;
    for(const outline of subject.outlines)for(let i=0;i<outline.length;i+=3){
      const p=new THREE.Vector3().fromArray(outline,i).applyMatrix4(zoom.matrixWorldInverse);
      assert.ok(-p.z>zoom.near+.12);
      p.applyMatrix4(zoom.projectionMatrix);top=Math.max(top,p.y);bottom=Math.min(bottom,p.y);
    }
    assert.ok(top-bottom>1.12&&top-bottom<1.81);
  }finally{bud.geometry.dispose();bud.material.dispose();}
});

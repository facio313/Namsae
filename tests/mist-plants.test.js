import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Raycaster,Scene,Vector3} from 'three';
import {createGardener} from '../src/models.js';
import {MIST_BEDS,MIST_STATIONS,mistGround} from '../src/mist-layout.js';
import {createMistPlants,mistPropGeometry,mistSpecimenGeometry} from '../src/mist-plants.js';
import {createMistWork} from '../src/mist-work.js';
import {createMistLandscape} from '../src/mist-landscape.js';

import {MIST_PLANTING_SITES,mistSoilHeight} from '../src/mist-bed-soil.js';
import {forestSoil} from '../src/terrace-soil.js';
import {randomSource} from '../src/model-form.js';

const row=(cropId,varietyId,stage,growth=1)=>({cropId,varietyId,stage,growth,moisture:.66,waterlogging:0});
const bounds=g=>{g.computeBoundingBox();return g.boundingBox;};
const at=(entity,pin)=>entity.position.set(pin.x,mistGround(pin.x,pin.z),pin.z);

test('all four cultivars change silhouette with growth, stay inside their beds and beneath the reed mats',()=>{
  const scene=new Scene(),plants=createMistPlants(scene,MIST_BEDS),group=scene.children[0];
  try{
    for(const crop of ['taro','ginger'])for(const variety of ['standard','early']){
      let height=0;
      for(const [stage,growth] of [['sprout',.08],['leaf',.4],['bulking',.91],['ripe',1]]){
        const rows=MIST_BEDS.map(()=>row(crop,variety,stage,growth));plants.sync(rows);
        assert.equal(group.children.length,3);assert.equal(new Set(group.children.map(o=>o.material)).size,1);
        for(const [i,mesh] of group.children.entries()){
          const b=bounds(mesh.geometry),bed=MIST_BEDS[i];
          assert.ok(b.min.x> -bed.width/2+.13 && b.max.x<bed.width/2-.13);
          assert.ok(b.min.z> -bed.depth/2+.13 && b.max.z<bed.depth/2-.13);
          assert.ok(b.max.y<1.14 && b.max.y>0);assert.ok(mesh.castShadow&&mesh.receiveShadow);
          assert.ok(mesh.geometry.index.count/3<5100);
          const ref=plants.workTarget(i);assert.equal(ref.cropId,crop);assert.equal(ref.variety,variety);
          assert.ok(ref.target.y>=bed.y && Math.abs(ref.root.x-bed.x)<.1 && ref.root.z>bed.z);
          if(stage==='ripe')assert.ok(b.min.y<-.035);
        }
        const h=group.children[0].geometry.boundingBox.max.y;assert.ok(h>height);height=h;
      }
    }
  }finally{plants.dispose();}
});

test('a newly planted wetland root grows through each named stage without relocating an existing shoot',()=>{
  for(const crop of ['taro','ginger'])for(const variety of ['standard','early']){
    const base=(g,stage)=>{
      const geo=mistSpecimenGeometry(crop,variety,stage,g,.64),box=bounds(geo);
      const h=box.max.y,root=new Vector3().fromBufferAttribute(geo.attributes.position,0);
      geo.dispose();return {h,root};
    };
    assert.ok(base(0,'sprout').h<.055);
    for(const [before,after,stage,next] of [[.219,.22,'sprout','leaf'],[.609,.61,'leaf','bulking'],[.999,1,'bulking','ripe']]){
      const a=base(before,stage),b=base(after,next);
      assert.ok(Math.abs(a.h-b.h)<.006,crop+' changed height at '+after);
      assert.ok(a.root.distanceTo(b.root)<.001,crop+' changed its basal insertion at '+after);
    }
  }
});

test('drought and waterlogging change the current leaf pose, preserve the root and recover on the same mesh',()=>{
  for(const crop of ['taro','ginger']){
    const scene=new Scene(),plants=createMistPlants(scene,MIST_BEDS),group=scene.children[0];
    const sample=row(crop,'early','ripe'),disposals={geo:0,mat:0};
    plants.sync([sample]);const mesh=group.children[0],geometry=mesh.geometry,mat=mesh.material;
    geometry.addEventListener('dispose',()=>disposals.geo++);mat.addEventListener('dispose',()=>disposals.mat++);
    const positions=geometry.attributes.position,colors=geometry.attributes.color,tip=new Vector3(),rest=new Vector3();
    const root=plants.workTarget(0).target.clone(),pose=()=>{
      let low=0,bright=0,max=-Infinity;
      const targets=Object.entries(mesh.morphTargetDictionary??{});
      for(let i=0;i<positions.count;i++){
        rest.fromBufferAttribute(positions,i);mesh.getVertexPosition(i,tip);
        if(rest.y<0)assert.ok(tip.distanceTo(rest)<1e-6,'underground organs stay put');
        max=Math.max(max,tip.y);low=Math.max(low,rest.y-tip.y);
        for(const [,j] of targets)bright+=Math.abs(geometry.morphAttributes.color[j].getX(i)*mesh.morphTargetInfluences[j]);
      }
      return {low,bright,max};
    };
    try{
      plants.sync([{...sample,moisture:.62}]);assert.equal(mesh.morphTargetInfluences,undefined);
      const neutral=pose();plants.sync([{...sample,moisture:.04}]);
      const dry=mesh.morphTargetDictionary.dry,attribute=geometry.morphAttributes.position[dry];
      assert.equal(mesh.morphTargetInfluences[dry],0);
      plants.update(.12,1,{});assert.ok(mesh.morphTargetInfluences[dry]>0&&mesh.morphTargetInfluences[dry]<1);
      const opening=pose();for(let i=0;i<18;i++)plants.update(.2,i+2,{});
      const fully=pose();assert.ok(fully.low>opening.low+.015);assert.ok(fully.bright>0);
      if(crop==='taro')assert.ok(fully.max<neutral.max-.06);
      plants.sync([{...sample,moisture:1,waterlogging:.96}]);assert.equal(mesh.morphTargetInfluences[dry],1);
      for(let i=0;i<18;i++)plants.update(.2,i+24,{});
      const logged=mesh.morphTargetDictionary.logged;assert.equal(mesh.morphTargetInfluences[logged],1);
      assert.equal(mesh.morphTargetInfluences[dry],0);assert.ok(pose().bright>0);
      plants.sync([sample]);for(let i=0;i<18;i++)plants.update(.2,i+46,{});
      assert.deepEqual(pose(),neutral);assert.equal(geometry.morphAttributes.position[dry],attribute);
      assert.equal(mesh.geometry.attributes.position,positions);assert.equal(mesh.geometry.attributes.color,colors);
      assert.equal(group.children[0],mesh);assert.deepEqual(plants.workTarget(0).target.toArray(),root.toArray());
    }finally{plants.sync([]);plants.dispose();plants.dispose();}
    assert.equal(scene.children.length,0);assert.deepEqual(disposals,{geo:1,mat:1});
  }
});

test('wetland growth, a raised reed mat and a dormant plot preserve the intended stress transition',()=>{
  const scene=new Scene(),plants=createMistPlants(scene,MIST_BEDS),root=scene.children[0];
  const young=row('ginger','standard','leaf',.49);
  const dry={...young,moisture:.03},older={...dry,stage:'bulking',growth:.64};
  try{
    plants.sync([young]);plants.sync([dry]);plants.update(.12,1,{});
    const old=root.children[0],weight=old.morphTargetInfluences[0];
    assert.ok(weight>0&&weight<1);
    plants.sync([older]);const grown=root.children[0];assert.notEqual(grown,old);assert.equal(grown.morphTargetInfluences[0],weight);
    plants.sync([{...older,shade:true}]);assert.equal(root.children[0],grown);
    plants.sync([]);plants.sync([older]);assert.equal(root.children[0].morphTargetInfluences[0],1);
    plants.sync([row('taro','standard','sprout',.15)]);assert.equal(root.children[0].morphTargetInfluences,undefined);
  }finally{plants.dispose();}
});

test('rolling a reed mat changes the rain film on that bed without rebuilding the plant',()=>{
  const world=new Scene(),plants=createMistPlants(world,MIST_BEDS),root=world.children[0];
  const wet=row('taro','standard','ripe');
  const uniforms=material=>{
    const shader={uniforms:{},vertexShader:'',fragmentShader:''};material.onBeforeCompile(shader);return shader.uniforms;
  };
  try{
    plants.sync([wet,{...wet,shade:true}]);
    const first=root.children[0],second=root.children[1],before=first.geometry;
    const exposed=uniforms(first.material),protectedLeaf=uniforms(second.material);
    plants.update(.1,3,{weatherId:'rain',temperature:15,wetness:1});
    assert.equal(exposed.plantRain,protectedLeaf.plantRain);assert.equal(exposed.plantRain.value,1);
    assert.equal(exposed.plantRainExposure.value,1);assert.equal(protectedLeaf.plantRainExposure.value,.20);
    assert.equal(first.material.map,second.material.map);
    plants.sync([{...wet,shade:true},{...wet,shade:true}]);
    assert.equal(first.geometry,before);assert.equal(first.material,second.material);
    plants.update(.1,4,{weatherId:'clear',temperature:21,wetness:0});
    assert.equal(protectedLeaf.plantRain.value,0);
  }finally{plants.dispose();}
});

test('cottage crops are a single living specimen and held harvests preserve each cultivar’s skin',()=>{
  for(const crop of ['ginger','taro'])for(const stage of ['sprout','leaf','bulking','ripe']){
    const normal=mistSpecimenGeometry(crop,'standard',stage,.8),early=mistSpecimenGeometry(crop,'early',stage,.8);
    assert.ok(bounds(normal).min.y<0);assert.ok(normal.boundingBox.max.x<.85 && normal.boundingBox.min.x>-.85);
    assert.ok(bounds(early).max.y>0);assert.ok(early.getAttribute('color'));
    assert.notDeepEqual(normal.attributes.color.array,early.attributes.color.array);
    normal.dispose();early.dispose();
  }
  const c=mistPropGeometry('taro','standard'),g=mistPropGeometry('ginger','standard'),corm=bounds(c),rhizome=bounds(g);
  assert.ok(rhizome.max.x-rhizome.min.x>1.8*(rhizome.max.y-rhizome.min.y));
  assert.ok(corm.max.y-corm.min.y>corm.max.x-corm.min.x);
  c.dispose();g.dispose();assert.equal(mistSpecimenGeometry('onion','early','ripe',1),null);
});

test('sowing and digging hold the committed plot through ground contact and release tools upon close, replay and removal',()=>{
  const scene=new Scene(),avatar=createGardener(),plants=createMistPlants(scene,MIST_BEDS),work=createMistWork(scene,avatar,plants);
  try{
    scene.add(avatar.object);const bed=MIST_BEDS[0],group=scene.getObjectByName('비안개숲 두둑 작물');
    assert.equal(work.start('plant',0,row('taro','early','sprout',0)),false);
    at(avatar.object,bed.pin);
    for(const crop of ['ginger','taro'])for(const v of ['standard','early']){
      const sprout=row(crop,v,'sprout',0),ripe=row(crop,v,'ripe'),camera=new PerspectiveCamera(48,320/740,.1,160);
      assert.ok(work.start('plant',0,sprout));plants.sync([sprout]);assert.equal(group.children.length,0);
      assert.ok(work.frameCamera(camera));camera.updateMatrixWorld();
      const target=plants.workTarget(0).target.clone().project(camera);
      const head=avatar.object.position.clone();head.y+=1.62;head.project(camera);
      for(const pt of [head,target])assert.ok(Math.abs(pt.x)<.93&&Math.abs(pt.y)<.93);
      work.update(1.09);assert.equal(group.children.length,1);work.clear();assert.ok(!work.active);
      plants.sync([ripe]);const rooted=group.children[0],position=plants.workTarget(0).target.clone();
      assert.ok(work.start('harvest',0,ripe));plants.sync([]);assert.equal(group.children[0],rooted);
      work.update(.81);assert.equal(group.children[0],rooted);
      work.update(.04);assert.equal(group.children.length,0);
      const sample=scene.getObjectByName('비안개숲 손에 든 '+crop+' · '+v);assert.ok(sample.visible);
      assert.ok(sample.position.distanceTo(position)<.15);
      work.update(.68);assert.ok(sample.position.distanceTo(position)>.4);
      const hand=new Vector3();avatar.workGrip(1,hand);const shaft=scene.getObjectByName('정원사 손 안의 물푸레나무 자루');
      const local=shaft.worldToLocal(hand.clone());assert.ok(Math.abs(local.x)<.001&&Math.abs(local.z)<.001&&Math.abs(local.y)<=.50);
      let released=0;sample.geometry.addEventListener('dispose',()=>released++);work.clear();
      assert.equal(released,1);assert.equal(scene.getObjectByName('비안개숲 정원 작업'),undefined);
    }
    const immature=row('ginger','early','bulking',.88);assert.equal(work.start('harvest',0,immature),false);
  }finally{work.dispose();plants.dispose();avatar.dispose();}
});

test('the shade hook and sluice follow the animated reed mat edge and the physical moving gate handle',()=>{
  const scene=new Scene(),avatar=createGardener(),plants=createMistPlants(scene,MIST_BEDS);
  const land=createMistLandscape(scene),work=createMistWork(scene,avatar,plants);
  try{
    scene.add(avatar.object);
    const b=MIST_BEDS[0],state={plots:MIST_BEDS.map(()=>({shade:false,moisture:.6,waterlogging:0})),drain:'hold'};
    land.update(0,0,{},state);at(avatar.object,b.pin);assert.ok(work.start('shade',0,null));
    work.update(.4);const hook=scene.getObjectByName('갈고리 장대'),local=new Vector3(0,.165,0);
    const start=hook.localToWorld(local.clone());state.plots[0].shade=true;
    for(let i=0;i<20;i++)land.update(.06,0,{},state);
    work.update(.37);const end=hook.localToWorld(local.clone());assert.ok(end.z-start.z>1.7);
    assert.ok(Math.abs(end.y-(b.y+1.65))<.07);work.clear();
    const drain=MIST_STATIONS.find(s=>s.id==='mist-drain');at(avatar.object,drain);
    assert.ok(work.start('drain',-1,null));work.update(.4);const hook2=scene.getObjectByName('갈고리 장대');
    const low=hook2.localToWorld(local.clone());state.drain='soft-drain';
    for(let i=0;i<20;i++)land.update(.06,0,{},state);
    work.update(.31);const high=hook2.localToWorld(local.clone());assert.ok(high.y-low.y>.48);
    const gate=scene.getObjectByName('돌물꼬의 미닫이 수문');
    assert.ok(high.distanceTo(gate.localToWorld(new Vector3(0,1.14,-.05)))<.002);
  }finally{work.dispose();plants.dispose();land.dispose();avatar.dispose();}
});


test('a freshly planted rhizome emerges above the topmost soil triangle at every real planting site',()=>{
  const scene=new Scene(),plants=createMistPlants(scene,MIST_BEDS),ray=new Raycaster(),down=new Vector3(0,-1,0);
  const rows=MIST_BEDS.map(()=>row('ginger','early','sprout',0));
  try{
    plants.sync(rows);
    for(const [n,bed] of MIST_BEDS.entries()){
      const {soil,puddle}=forestSoil(bed,n,randomSource(813+n));soil.updateMatrixWorld();
      const mesh=scene.children[0].children[n],positions=mesh.geometry.getAttribute('position');
      for(const [x,z] of MIST_PLANTING_SITES){
        ray.set(new Vector3(bed.x+x,bed.y+1,bed.z+z),down);
        const hit=ray.intersectObject(soil)[0],expected=bed.y+mistSoilHeight(x,z);
        assert.ok(hit&&Math.abs(hit.point.y-expected)<.0005);
        let tip=-Infinity,heel=Infinity;
        for(let i=0;i<positions.count;i++)if(Math.hypot(positions.getX(i)-x,positions.getZ(i)-z)<.26){
          const y=bed.y+positions.getY(i);tip=Math.max(tip,y);heel=Math.min(heel,y);
        }
        assert.ok(tip-hit.point.y>.009&&tip-hit.point.y<.045,'the enclosed bud clears the topmost soil or pebble');
        assert.ok(heel<hit.point.y-.001,'the heel of the enclosed bud sits inside the earth');
      }
      for(const item of [soil,puddle]){item.geometry.dispose();item.material.dispose();}
    }
  }finally{plants.dispose();}
});

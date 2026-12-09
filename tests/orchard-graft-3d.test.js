import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,PerspectiveCamera,Raycaster,ShaderLib,Vector3} from 'three';
import {createOrchard,ORCHARDS} from '../src/orchard-3d.js';
import {treeForms} from '../src/orchard-models.js';
import {orchardBreezePose,setGardenBreeze} from '../src/botanical-breeze.js';

const host=(fruitId,varietyId='standard')=>({fruitId,varietyId,stage:'ripe',maturity:1,ripeness:1,pruned:false,fruitCount:3});
const view=(fruitId,stage,varietyId='early')=>({branch:{fruitId,varietyId,stage,union:stage==='union'?0:1,ripeness:stage==='ripe'?1:.55,quantity:varietyId==='early'?1:2}});
const woodHit=(mesh,at,radius)=>{
  return [new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)].some(dir=>{
    const ray=new Raycaster(at.clone().addScaledVector(dir,-radius),dir,0,2*radius);
    return ray.intersectObject(mesh).some(hit=>hit.point.distanceTo(at)<radius);
  });
};

test('two crowns and their scions follow their own wind using the correct shared root and moving leaf surface',()=>{
  const grove=createOrchard(new Group(),'meadow',{groundHeight:()=>0});
  const states=[host('plum'),host('plum')],branches=[view('plum','ripe'),view('plum','ripe')],roots=[];
  try{
    grove.sync(states,branches,(key,covered,soilKey=key)=>{roots.push([key,soilKey]);return 1;});
    assert.deepEqual(roots,[['tree/meadow/0','tree/meadow/0'],['graft/meadow/0','tree/meadow/0'],
      ['tree/meadow/1','tree/meadow/1'],['graft/meadow/1','tree/meadow/1']]);
    setGardenBreeze(7,{day:3,hour:10,minute:24,weatherId:'rain',humidity:85,temperature:20},false,'meadow');
    const sites=[...grove.object.getObjectsByProperty('name','outer-canopy-leaves'),...grove.object.getObjectsByProperty('name','접붙인 과수 가지')];
    assert.ok(sites.every(mesh=>mesh.customDepthMaterial===sites[0].customDepthMaterial));
    const depth={...ShaderLib.depth,uniforms:{}},color={...ShaderLib.standard,uniforms:{}};
    sites[0].customDepthMaterial.onBeforeCompile(depth);sites[0].material.onBeforeCompile(color);
    assert.equal(depth.uniforms.orchardExposure.value,color.uniforms.orchardExposure.value);
    assert.equal(depth.uniforms.orchardFlow,color.uniforms.orchardFlow);
    assert.ok(depth.vertexShader.indexOf('vec3 orchardLeafOffset')<depth.vertexShader.indexOf('#ifdef USE_DISPLACEMENTMAP'));
    const samples=sites.map((mesh,index)=>{
      const move=orchardBreezePose(mesh);let i=0,v=new Vector3();
      assert.equal(mesh.geometry.attributes.orchardWindSite.getX(0),index);
      while(i<mesh.geometry.attributes.position.count){v.set(0,0,0);move(i,v);if(v.length()>.00001)break;i++;}
      assert.ok(v.length()>.00001);return {move,vertex:i,original:v.clone(),geometry:mesh.geometry};
    });
    const gains=[.25,1,.36,1.12];grove.sync(states,branches,key=>gains[Number(key.at(-1))+(key.startsWith('graft/')?2:0)]);
    for(const [index,s] of samples.entries()){
      assert.equal(sites[index].geometry,s.geometry);
      const here=new Vector3();s.move(s.vertex,here);
      assert.ok(here.distanceTo(s.original.multiplyScalar(gains[index]))<1e-10);
    }
  }finally{grove.dispose();}
});

test('the dormant and returning orchard crown release the old detail range and preserve full pick geometry',()=>{
  const scene=new Group(),grove=createOrchard(scene,'highland',{groundHeight:()=>0});
  const camera=new PerspectiveCamera(45,1,.1,200),renderer={domElement:{height:690}};
  try{
    const leaf=grove.object.getObjectByName('outer-canopy-leaves'),defaultBefore=leaf.onBeforeRender;
    grove.sync([host('apple'),null]);const ripe=leaf.geometry,near=ripe.drawRange.count;
    const base=leaf.getWorldPosition(new Vector3());
    const look=distance=>{camera.position.copy(base).add(new Vector3(0,0,distance));camera.updateMatrixWorld();};
    look(6);leaf.onBeforeRender(renderer,null,camera);const middle=ripe.drawRange.count;
    assert.equal(ripe.drawRange.start,near);assert.ok(middle<near*.70);leaf.onAfterRender();
    look(27);leaf.onBeforeRender(renderer,null,camera);
    assert.equal(ripe.drawRange.start,near+middle);assert.ok(ripe.drawRange.count<middle);
    leaf.onAfterRender();assert.deepEqual(ripe.drawRange,{start:0,count:near});
    grove.sync([{...host('apple'),stage:'dormant'},null]);assert.equal(leaf.visible,false);assert.equal(leaf.onBeforeRender,defaultBefore);
    grove.sync([{...host('apple'),stage:'bloom'},null]);const blossom=grove.object.getObjectByName('orchard-flowers'),active=blossom.geometry;
    assert.ok(blossom.visible&&leaf.visible);assert.notEqual(leaf.geometry,ripe);
    const bloomCount=active.drawRange.count;look(6);blossom.onBeforeShadow(renderer,null,camera);
    assert.equal(active.drawRange.start,bloomCount);assert.ok(active.drawRange.count<bloomCount*.75);
    blossom.onAfterShadow();assert.equal(active.drawRange.count,bloomCount);assert.equal(ripe.drawRange.start,0);
  }finally{grove.dispose();}
});

test('fruit set, ripening and harvest keep the same wood and foliage, with exact fresh fruit attachments',()=>{
  for(const [region,{fruitId}] of Object.entries(ORCHARDS)){
    const grove=createOrchard(new Group(),region,{groundHeight:()=>.1});
    try{
      const tree=grove.object.getObjectByName('orchard-wood').parent;
      const wood=tree.getObjectByName('orchard-wood'),leaf=tree.getObjectByName('outer-canopy-leaves'),fruit=tree.getObjectByName('orchard-fruit');
      const planted={...host(fruitId,'early'),stage:'leaf',ripeness:0};
      grove.sync([planted]);const trunk=wood.geometry,canopy=leaf.geometry,leafDetail=leaf.onBeforeRender;
      let released=0;
      for(const [stage,ripeness,fruitCount] of [['fruit',.25,3],['fruit',.75,3],['ripe',1,3],['ripe',1,2],['leaf',0,0]]){
        const state={...planted,stage,ripeness,fruitCount},old=fruit.geometry;
        if(fruit.visible)old.addEventListener('dispose',()=>released++);
        grove.sync([state]);
        assert.equal(wood.geometry,trunk);assert.equal(leaf.geometry,canopy);assert.equal(leaf.onBeforeRender,leafDetail);
        const reference=treeForms(state,0,true);
        assert.deepEqual(fruit.geometry.attributes.position?.array??new Float32Array(),Float32Array.from(reference.fruit.positions));
        assert.deepEqual(fruit.geometry.attributes.color?.array??new Float32Array(),Float32Array.from(reference.fruit.colors));
        const appearance=fruit.geometry;grove.sync([{...state,moisture:.28}]);assert.equal(fruit.geometry,appearance);
      }
      assert.equal(released,4);assert.equal(fruit.visible,false);
    }finally{grove.dispose();}
  }
});

test('a graft on each regional tree joins a real limb, preserves the host harvest and shares the visible fruit material in one draw',()=>{
  for(const [region,layout] of Object.entries(ORCHARDS)){
    const scene=new Group(),groundHeight=(x,z)=>.18+x*.004-z*.002;
    const grove=createOrchard(scene,region,{groundHeight}),id=layout.fruitId;
    const states=[host(id),null],origin=new Vector3(layout.pin[0],0,layout.pin[1]);
    grove.sync(states);
    const tree=grove.object.getObjectByName('orchard-wood').parent;
    const base=tree.children.map(m=>m.geometry);
    const before=grove.workTarget(0,'orchard-harvest',origin);
    assert.ok(woodHit(tree.getObjectByName('orchard-wood'),grove.workTarget(0,'graft-cut',origin).target,.10));
    assert.equal(grove.workTarget(0,'graft-harvest',origin),null);
    const phases=[];
    for(const stage of ['union','leaf','bloom','fruit','ripe','dormant']){
      grove.sync(states,[view(id,stage),view(id,stage)]);
      const graft=tree.getObjectByName('접붙인 과수 가지');
      assert.equal(tree.children.length,base.length+1);
      assert.equal(graft.material,tree.getObjectByName('orchard-fruit').material);
      assert.notEqual(graft.material,tree.getObjectByName('outer-canopy-leaves').material,
        'a fruit or binding on the scion stays visible where the canopy clears the gardener');
      assert.equal(graft.castShadow,true);
      assert.equal(grove.object.getObjectsByProperty('name','접붙인 과수 가지').length,1);
      base.forEach((g,i)=>assert.equal(g,tree.children[i].geometry));
      assert.deepEqual(grove.workTarget(0,'orchard-harvest',origin).target.toArray(),before.target.toArray());
      const at=grove.workTarget(0,'graft-attach',origin);
      assert.ok(woodHit(tree.getObjectByName('orchard-wood'),at.target,.085));
      assert.equal(at.variety,'early');assert.equal(at.fruitId,id);
      graft.geometry.computeBoundingBox();
      phases.push({triangles:graft.geometry.index.count/3,span:graft.geometry.boundingBox.getSize(new Vector3()).length()});
      const picked=grove.workTarget(0,'graft-harvest',origin);
      if(stage==='ripe'){
        assert.equal(picked.variety,'early');assert.ok(woodHit(graft,picked.target,.20));
        assert.ok(picked.target.distanceTo(at.target)>.35);
        assert.ok(Math.hypot(picked.target.x-origin.x,picked.target.z-origin.z)<2.7);
      }else assert.equal(picked,null);
    }
    assert.ok(phases[1].span>phases[0].span+.4);
    assert.ok(phases[2].triangles>phases[1].triangles&&phases[3].triangles>phases[1].triangles);
    grove.sync(states);assert.equal(tree.children.length,base.length);
    grove.dispose();assert.equal(scene.children.length,0);
  }
});

test('unchanged scions retain geometry, invalid or cleared scions release it, and a bearing branch holds its own cultivar',()=>{
  const grove=createOrchard(new Group(),'meadow',{groundHeight:()=>0}),states=[null,host('plum','early')];
  const ripe=view('plum','ripe','standard'),from={x:-3.9,y:0,z:15.2};
  grove.sync(states,[null,ripe]);
  const mesh=grove.object.getObjectByName('접붙인 과수 가지'),geom=mesh.geometry;
  let disposed=0;geom.addEventListener('dispose',()=>disposed++);
  for(let i=0;i<5;i++)grove.sync(states,[null,{branch:{...ripe.branch,moisture:i*.15},revision:i}]);
  assert.equal(grove.object.getObjectByName('접붙인 과수 가지'),mesh);
  assert.equal(grove.workTarget(1,'graft-harvest',from).variety,'standard');
  const points=[];
  for(const offset of [-4,4])for(const dz of [-4,4]){
    const target=grove.workTarget(1,'graft-harvest',{x:from.x+offset,y:.4,z:from.z+dz});
    points.push(target.target.toArray().join(','));
  }
  assert.equal(new Set(points).size,2);
  grove.sync(states,[null,view('apple','ripe','standard')]);
  assert.equal(disposed,1);assert.equal(grove.object.getObjectByName('접붙인 과수 가지'),undefined);
  assert.equal(grove.workTarget(1,'graft-harvest',from),null);
  grove.sync(states,[null,{held:{fruitId:'plum',varietyId:'standard'}}]);
  assert.equal(grove.workTarget(1,'graft-attach',from).variety,'standard');
  grove.dispose();grove.dispose();assert.equal(disposed,1);
});


test('a healing scion unfolds its own extension and spur leaves before crossing the union boundary',()=>{
  const grove=createOrchard(new Group(),'coast',{groundHeight:()=>0}),states=[host('satsuma')];
  const branch={fruitId:'satsuma',varietyId:'early',stage:'union',ripeness:0,quantity:1};
  const span=(age,stage='union')=>{
    grove.sync(states,[{branch:{...branch,union:age,stage}}]);
    const mesh=grove.object.getObjectByName('접붙인 과수 가지');mesh.geometry.computeBoundingBox();
    return {mesh,size:mesh.geometry.boundingBox.getSize(new Vector3()).length()};
  };
  try{
    const fresh=span(0),opened=span(.65),grown=span(.999),leaf=span(1,'leaf');
    assert.ok(opened.size>fresh.size+.09&&grown.size>opened.size+.10);
    assert.equal(grown.mesh,leaf.mesh);
    const cold=span(.27,'dormant');
    assert.ok(cold.size<opened.size,'a dormant new graft keeps its actual age');
  }finally{grove.dispose();}
});

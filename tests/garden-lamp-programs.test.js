import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferGeometry,DoubleSide,Group,Mesh,MeshBasicMaterial} from 'three';
import {createGardenLampPrograms} from '../src/garden-lamp-programs.js';

test('each visible layout can prepare its next lit program and a departed garden releases pending work',()=>{
  const scene=new Group(),a=new Mesh(),b=new Mesh(a.geometry,a.material);scene.add(a,b);
  const active={},lookups=[],compiled=[],future={usedTimes:1,isReady:()=>true,getUniforms:()=>lookups.push('future')};
  const materialState={currentProgram:active,needsLights:true,programs:new Map()};
  const objects=[{object:a,material:a.material},{object:b,material:b.material}];
  const renderer={
    extensions:{has:()=>true},properties:{get:()=>materialState},
    renderLists:{get:()=>({opaque:objects,transmissive:[],transparent:[]})},
  };
  const warm=createGardenLampPrograms(),compile=(group,visible)=>{
    assert.equal(visible,false);compiled.push(...group.children);
    materialState.programs.set('next',future);
  };
  try{
    warm.update(renderer,scene,scene,null,compile);assert.deepEqual(compiled,[]);
    for(let i=0;i<4;i++)warm.update(renderer,scene,scene,false,compile);
    assert.deepEqual(compiled,[a,b]);assert.deepEqual(lookups,['future']);
    warm.clear();
    let ready=false;
    const pending={usedTimes:1,isReady:()=>ready,getUniforms:()=>assert.fail('departed program')};
    warm.update(renderer,scene,scene,false,()=>materialState.programs.set('next',pending));
    warm.clear();objects.length=0;ready=true;
    warm.update(renderer,scene,new Group(),false,compile);
  }finally{a.geometry.dispose();a.material.dispose();}
});

test('the double-sided transparent bed marker prepares both passes across a lamp change',()=>{
  const scene=new Group(),geometry=new BufferGeometry();
  const marker=new MeshBasicMaterial({transparent:true,side:DoubleSide});
  const single=marker.clone();single.forceSinglePass=true;
  const opaque=new MeshBasicMaterial();
  const entries=[marker,single,opaque].map(material=>{
    const object=new Mesh(geometry,material);scene.add(object);return {object,material};
  });
  const renderer={
    extensions:{has:()=>true},
    renderLists:{get:()=>({opaque:[],transmissive:[],transparent:entries})},
    properties:{get:()=>({needsLights:false,currentProgram:{}})}
  };
  const compiled=[],warm=createGardenLampPrograms();
  try{
    for(let frame=0;frame<4;frame++){
      warm.update(renderer,scene,scene,false,group=>compiled.push(...group.children));
    }
    assert.deepEqual(compiled,[entries[0].object]);
  }finally{warm.clear();geometry.dispose();for(const {material} of entries)material.dispose();}
});

test('lamp preparation yields to the next frame and skips released resources and unavailable drivers',t=>{
  let now=0,supported=false,scans=0,reflections=0;
  t.mock.method(performance,'now',()=>now);
  const scene=new Group(),geometry=new BufferGeometry();
  const objects=Array.from({length:5},()=>new Mesh(geometry,new MeshBasicMaterial()));
  const entries=objects.slice(0,4).map(object=>({object,material:object.material}));
  scene.add(...objects);
  const properties=new Map(objects.map(object=>[object.material,{currentProgram:{},needsLights:true,programs:new Map()}]));
  const renderer={
    extensions:{has:()=>supported},properties:{get:m=>properties.get(m)},
    renderLists:{get:()=>{scans++;return {opaque:entries,transmissive:[],transparent:[]};}}
  };
  const warm=createGardenLampPrograms(),compiled=[];
  const retired={usedTimes:1,isReady:()=>assert.fail('released program polled'),getUniforms:()=>assert.fail('released program reflected')};
  const live={usedTimes:1,isReady:()=>true,getUniforms:()=>{reflections++;now+=2.1;}};
  const step=()=>warm.update(renderer,scene,scene,false,group=>{
    const object=group.children[0];compiled.push(object);now+=2.1;
    properties.get(object.material).programs.set('future',object===objects[0]?retired:live);
  });
  try{
    step();assert.equal(scans,0);assert.equal(compiled.length,0);
    supported=true;step();assert.deepEqual(compiled,[objects[0]]);
    retired.usedTimes=0;objects[1].removeFromParent();properties.get(objects[2].material).currentProgram=null;
    now+=16;step();assert.deepEqual(compiled,[objects[0],objects[3]]);
    now+=16;step();assert.equal(reflections,1);
    // The fifth mesh was never in a drawn list, even though it is attached and has a material.
    assert.ok(!compiled.includes(objects[4]));
  }finally{warm.clear();geometry.dispose();for(const object of objects)object.material.dispose();}
});

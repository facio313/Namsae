import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene} from 'three';
import {createGardenLighting} from '../src/garden-lighting-pass.js';

function garden(){
  const scene=new Scene(),camera=new PerspectiveCamera(),logs=[],properties=new WeakMap();
  const layer=new Group(),focus=new Group();scene.add(layer,focus);
  const active=Array.from({length:19},()=>new Mesh());
  layer.add(...active);
  active.forEach((mesh,i)=>properties.set(mesh.material,{currentProgram:{id:i}}));
  const focusLeaf=new Mesh(),focusCopy=new Mesh(focusLeaf.geometry,focusLeaf.material);
  focus.add(focusLeaf,focusCopy);
  const transparent=new Mesh(active[0].geometry,new MeshBasicMaterial());
  layer.add(transparent);properties.set(transparent.material,{currentProgram:properties.get(active[0].material).currentProgram});
  const list={opaque:active.map(object=>({object,material:object.material})),transparent:[{object:transparent,material:transparent.material}],transmissive:[]};
  const previousTarget={};
  const renderer={
    target:previousTarget,getRenderTarget(){return this.target;},setRenderTarget(target){this.target=target;},
    extensions:{has:()=>true},properties:{get:material=>properties.get(material)??{}},renderLists:{get:()=>list},
    compile(group,cam,view){
      assert.equal(cam,camera);assert.equal(view,scene);assert.notEqual(this.target,previousTarget);
      const meshes=[];group.traverse(node=>{if(node.isMesh)meshes.push(node);});
      logs.push(meshes);
    },
  };
  return {scene,camera,active,layer,focus,focusLeaf,focusCopy,renderer,previousTarget,logs,pass:createGardenLighting(renderer)};
}

test('care starts with the selected specimen and batches distinct material programs without reparenting garden meshes',()=>{
  const {scene,camera,active,layer,focus,focusLeaf,focusCopy,renderer,previousTarget,logs,pass}=garden();
  try{
    pass.startCare(scene,camera,[focus]);
    assert.ok(logs[0].includes(focusLeaf));assert.ok(!logs[0].includes(focusCopy));
    assert.ok(logs[0].length<active.length);assert.equal(renderer.target,previousTarget);
    const left=active.at(-1),hidden=active.at(-2),replaced=active.at(-3);
    left.removeFromParent();hidden.visible=false;replaced.material=new MeshBasicMaterial();
    pass.continueCare(scene,camera);
    const drawn=logs.flat();assert.ok(!drawn.includes(left)&&!drawn.includes(hidden)&&!drawn.includes(replaced));
    assert.equal(active[0].parent,layer);assert.equal(focusLeaf.parent,focus);
    assert.equal(new Set(drawn).size,drawn.length);
    assert.equal(renderer.target,previousTarget);
  }finally{pass.dispose();}
});

test('cancelling a lens releases pending work and a subsequent request can still prepare it',()=>{
  const {scene,camera,active,focus,logs,pass}=garden();
  try{
    pass.startCare(scene,camera,[focus]);const count=logs.length;
    pass.cancelCare();pass.continueCare(scene,camera);assert.equal(count,logs.length);
    pass.startCare(scene,camera,[focus]);pass.continueCare(scene,camera);
    assert.ok(logs.slice(count).flat().includes(active.at(-1)));
  }finally{pass.dispose();}
});

test('a failed preparation restores the previous target and leaves the normal draw available',t=>{
  const {scene,camera,renderer,previousTarget,pass}=garden();
  renderer.compile=()=>{throw Error('context reset during preparation');};
  const warning=t.mock.method(console,'warn',()=>{});
  try{pass.startCare(scene,camera,[]);pass.continueCare(scene,camera);
    assert.equal(warning.mock.calls.length,1);assert.equal(renderer.target,previousTarget);
  }finally{pass.dispose();}
});

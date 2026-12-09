import assert from 'node:assert/strict';
import test from 'node:test';
import {BoxGeometry,Color,DataTexture,Group,InstancedMesh,LOD,Matrix4,Mesh,MeshStandardMaterial,PerspectiveCamera,PointLight,Scene,Vector3} from 'three';
import {fieldTissuePrograms,firstTurnMeshes,prepareGardenTurn} from '../src/garden-turn-preparation.js';
import {firstGardenArt,preparingArt} from '../src/garden-art-readiness.js';
import {liveShootBatch} from '../src/woodland-shoot-batch.js';

test('a dormant canopy prepares the coloured program and the first real shoot reuses its hidden slot',()=>{
  const scene=new Scene(),owner=new Group(),camera=new PerspectiveCamera(),material=new MeshStandardMaterial();
  scene.add(owner);
  const branch={kind:'birch',choice:.4,habit:2};
  const shoots=liveShootBatch(owner,[branch],material,1);
  shoots.begin();shoots.finish();
  const group=firstTurnMeshes(scene,camera,new Vector3(),()=>false);
  const mesh=group.children[0];
  assert.equal(mesh,owner.children[0]);
  assert.equal(mesh.visible,false);
  assert.ok(mesh._colorsTexture);
  assert.equal(mesh.getVisibleAt(0),false);
  const pose=new Matrix4().makeTranslation(1,2,3);
  shoots.begin();shoots.add(branch.middleForm,branch,pose,new Color(.2,.3,.4));shoots.finish();
  assert.equal(mesh.instanceCount,1);
  assert.equal(mesh.getVisibleAt(0),true);
  assert.deepEqual(mesh.getMatrixAt(0,new Matrix4()),pose);
  mesh.dispose();material.dispose();
});

test('the first orbit selects new surface materials in range without moving any mesh',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(50,1,.1,30),pivot=new Vector3();
  camera.position.set(0,1,5);camera.lookAt(pivot);camera.updateMatrixWorld();
  const geometry=new BoxGeometry(),fresh=new MeshStandardMaterial(),used=new MeshStandardMaterial();
  const part=(x,m=fresh)=>{
    const mesh=new Mesh(geometry,m);mesh.position.x=x;scene.add(mesh);return mesh;
  };
  const drawn=part(0,used),far=part(1000),hidden=part(1),near=part(4),same=part(-4);
  const hiddenChild=new Mesh(geometry,used);hiddenChild.visible=false;
  near.add(new PointLight(),hiddenChild);
  hidden.visible=false;scene.updateMatrixWorld();
  const instanced=new InstancedMesh(geometry,fresh,1);scene.add(instanced);
  const list=firstTurnMeshes(scene,camera,pivot,m=>m===used);
  assert.deepEqual(list.children,[near,instanced]);assert.equal(near.parent,scene);
  for(const walk of ['traverse','traverseVisible']){
    const visited=[];list[walk](node=>visited.push(node));
    assert.deepEqual(visited,[list,near,instanced]);
  }
  assert.deepEqual(scene.children,[drawn,far,hidden,near,same,instanced]);
  instanced.dispose();geometry.dispose();fresh.dispose();used.dispose();
});

test('prepare the near crop programs and a shared image once, respecting renderer loss and extension support',async t=>{
  t.after(()=>{delete globalThis.window;});globalThis.window={setTimeout,clearTimeout};
  const texture=new DataTexture(new Uint8Array(4),1,1);texture.needsUpdate=true;
  const programs=fieldTissuePrograms('carrot'),scene=new Scene(),camera=new PerspectiveCamera();
  let reflections=0,polls=0;
  const linked={usedTimes:1,isReady:()=>++polls>1,getUniforms:()=>{reflections++;}};
  const renderer={extensions:{has:()=>true},properties:{get:()=>({programs:new Map([[1,linked]]),uniforms:{study:{value:texture}}})}};
  const uploads=[];renderer.initTexture=map=>uploads.push(map);
  let current=true,called=0;
  function compile(root){called++;assert.deepEqual(root.children,programs.meshes);return Promise.resolve();}
  const run=fn=>prepareGardenTurn(renderer,scene,camera,new Vector3(),fn,()=>current,()=>programs.meshes);
  await run(compile);assert.deepEqual(uploads,[texture]);assert.equal(reflections,1);
  await run(root=>{compile(root);current=false;});assert.deepEqual(uploads,[texture]);
  current=true;renderer.extensions.has=()=>false;await run(compile);assert.equal(called,2);
  programs.dispose();texture.dispose();
});

test('program preparation overlaps local images and can yield after the shared loading deadline',async t=>{
  let expire,finish,loading;
  t.after(()=>{delete globalThis.window;});
  globalThis.window={setTimeout(fn){expire=fn;return 1;},clearTimeout(){}};
  const art=new Promise(resolve=>{finish=resolve;});preparingArt(art);
  const waiting=firstGardenArt(active=>{loading=active;return art;});
  assert.equal(loading(),true);
  expire();await waiting;finish();await art;await Promise.resolve();
  assert.equal(loading(),false);
});

test('the first walk prepares a late porch surface with its own meshes and skips a departed garden',async t=>{
  t.after(()=>{delete globalThis.window;});globalThis.window={setTimeout,clearTimeout};
  const camera=new PerspectiveCamera(44,1,.1,30),pivot=new Vector3();
  camera.position.z=6;camera.lookAt(pivot);camera.updateMatrixWorld();
  const scene=new Scene(),mount=new Group(),far=new Group(),geometry=new BoxGeometry();
  scene.add(mount,far);far.position.y=1000;scene.updateMatrixWorld();
  const pane=new Mesh(geometry,new MeshStandardMaterial({transparent:true}));
  const labels=[{usedTimes:1,isReady:()=>true,getUniforms:()=>visits.push('back')},
    {usedTimes:1,isReady:()=>true,getUniforms:()=>visits.push('front')}],visits=[];
  const renderer={extensions:{has:()=>true},properties:{get:()=>({programs:new Map(labels.map((p,i)=>[i,p]))})}};
  let resolve,current=true;
  mount.userData.firstWalkSurfaces=()=>new Promise(done=>{resolve=done;});
  far.userData.firstWalkSurfaces=()=>{throw Error('distant unvisited prop');};
  const run=()=>prepareGardenTurn(renderer,scene,camera,pivot,group=>{
    visits.push('compile');assert.deepEqual(group.children,[pane]);assert.equal(pane.parent,mount);return Promise.resolve();
  },()=>current);
  const pending=run();mount.add(pane);resolve([pane]);await pending;
  assert.deepEqual(visits,['compile','back','front']);
  pane.removeFromParent();const exited=run();current=false;resolve([pane]);await exited;
  assert.deepEqual(visits,['compile','back','front']);
  geometry.dispose();pane.material.dispose();
});

test('walking into a garden can prepare orbit programs without fetching hidden props or uploading images',async()=>{
  const camera=new PerspectiveCamera(44,1,.1,30),pivot=new Vector3();
  camera.position.z=5;camera.lookAt(pivot);camera.updateMatrixWorld();
  const scene=new Scene(),geometry=new BoxGeometry(),map=new DataTexture(new Uint8Array(4),1,1);
  map.needsUpdate=true;
  const mesh=new Mesh(geometry,new MeshStandardMaterial({map}));scene.add(mesh);scene.updateMatrixWorld();
  scene.userData.firstWalkSurfaces=()=>assert.fail('an arrival must not fetch new scenery');
  const visits=[],program={usedTimes:1,isReady:()=>true,getUniforms:()=>visits.push('ready')};
  const renderer={extensions:{has:()=>true},properties:{get:()=>({programs:new Map([['main',program]])})},
    initTexture:()=>assert.fail('destination photographs have a separate budget')};
  try{
    const compile=group=>{assert.deepEqual(group.children,[mesh]);visits.push('linked');return Promise.resolve();};
    await prepareGardenTurn(renderer,scene,camera,pivot,compile,()=>true,null,()=>false,{loadSurfaces:false});
    assert.deepEqual(visits,['linked','ready']);
  }finally{mesh.material.dispose();geometry.dispose();map.dispose();}
});

test('opening compiles only the visible camera LOD, with actual mesh attributes',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(55,1,.1,100),pivot=new Vector3();
  const geo=new BoxGeometry(1,1,1),mat=new MeshStandardMaterial();
  const near=new Mesh(geo,mat),far=new InstancedMesh(geo,mat,1),lod=new LOD();
  lod.position.z=-12;lod.addLevel(near,0);lod.addLevel(far,5);scene.add(lod);
  const rear=new Mesh(geo,new MeshStandardMaterial());rear.position.z=12;scene.add(rear);
  scene.updateMatrixWorld();camera.updateMatrixWorld();
  const selected=firstTurnMeshes(scene,camera,pivot,()=>false,null,true);
  assert.deepEqual(selected.children,[far]);
  assert.equal(far.parent,lod);assert.equal(near.visible,false);assert.equal(far.visible,true);
  rear.material.dispose();far.dispose();geo.dispose();mat.dispose();
});

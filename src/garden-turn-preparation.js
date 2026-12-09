import {meshProgramLayout} from './garden-program-queue.js';
import {Frustum,Group,Matrix4,Mesh,PlaneGeometry,Quaternion,Sphere,Vector3} from 'three';
import {firstGardenArt} from './garden-art-readiness.js';
import {leafTissue,shootTissue} from './plant-organ-tissue.js';

// Close individual plants enter the scene only as the gardener approaches.
// Keep their two common field programs alive across individual mesh disposal.
export function fieldTissuePrograms(crop){
  const geometry=new PlaneGeometry(1,1);
  const sample={seed:1,maturity:1,length:.2,rot:0,yellow:0};
  const materials=[leafTissue(crop,sample),shootTissue(false,sample)];
  return {meshes:materials.map(material=>{
    const mesh=new Mesh(geometry,material);mesh.castShadow=mesh.receiveShadow=true;return mesh;
  }),dispose(){geometry.dispose();for(const m of materials)m.dispose();}};
}

// Compile the currently built surfaces that can enter view on the first orbit.
// Pass the original meshes so instancing, skinning and vertex attributes match.
export function firstTurnMeshes(scene,camera,pivot,used,walkMounts=[],currentOnly=false){
  const group=new Group(),seen=new Set(),clip=new Matrix4(),views=[];
  if(!currentOnly){
    const turn=camera.clone(),spin=new Quaternion(),axis=new Vector3(0,1,0);
    for(const delta of [-Math.PI/2,Math.PI/2,Math.PI]){
      spin.setFromAxisAngle(axis,delta);
      turn.position.copy(camera.position).sub(pivot).applyQuaternion(spin).add(pivot);
      turn.quaternion.copy(camera.quaternion).premultiply(spin);turn.updateMatrixWorld();
      views.push(new Frustum().setFromProjectionMatrix(clip.multiplyMatrices(turn.projectionMatrix,turn.matrixWorldInverse)));
    }
  }
  // A nearby porch can enter view as the camera follows the first few steps.
  // The current heading also matters when its scanned model missed the first draw.
  const currentView=new Frustum().setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  if(currentOnly)views.push(currentView);
  const approach=new Sphere(new Vector3(),camera.position.distanceTo(pivot));
  scene.traverseVisible(node=>{
    // Match Three's projectObject order: LOD can activate real shoots before visiting children.
    if(currentOnly&&node.isLOD&&node.autoUpdate&&node.layers.test(camera.layers))node.update(camera);
    if(walkMounts&&node.userData.firstWalkSurfaces&&node.layers.test(camera.layers)){
      node.getWorldPosition(approach.center);
      if(currentView.intersectsSphere(approach)||views.some(view=>view.intersectsSphere(approach)))
        walkMounts.push(node.userData.firstWalkSurfaces);
    }
    // Camera-dependent foliage may have no visible instances at the entry
    // angle. Its owner supplies one mesh with the actual material and layout.
    const preview=currentOnly?null:node.userData.cameraPreviewMesh?.();
    const mesh=preview??node;
    const renderable=mesh.isMesh||currentOnly&&(mesh.isPoints||mesh.isLine||mesh.isSprite);
    if(!renderable||!mesh.layers.test(camera.layers)||!preview&&mesh.count===0)return;
    const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
    const layout=meshProgramLayout(mesh);
    const key=m=>m.id+'/'+layout;
    if(materials.every(m=>!m.visible||seen.has(key(m))||used(m,mesh)))return;
    if(mesh.frustumCulled&&!views.some(f=>mesh.intersectsFrustum(f)))return;
    for(const m of materials)seen.add(key(m));
    // A read-only compile list. Reparenting would invalidate world transforms.
    group.children.push(mesh);
  });
  // Some renderable objects also parent lights or other renderable children.
  // The target scene already supplies lights, and the list contains each chosen variant.
  group.traverse=group.traverseVisible=visit=>{visit(group);for(const mesh of group.children)visit(mesh);};
  return group;
}

function yieldPreparation(loading){
  if(!loading()&&typeof requestIdleCallback==='function')
    return new Promise(resolve=>requestIdleCallback(resolve));
  return new Promise(resolve=>setTimeout(resolve,0));
}

export async function prepareGardenTurn(renderer,scene,camera,pivot,compile,current,future,loading=()=>true,{loadSurfaces=true}={}){
  if(!renderer.extensions.has('KHR_parallel_shader_compile')||!current())return;
  if(!loading())await yieldPreparation(loading);
  if(!current())return;
  const props=renderer.properties,walkMounts=loadSurfaces?[]:null;
  const group=firstTurnMeshes(scene,camera,pivot,(m,mesh)=>{
    const state=props.get(m);
    const lit=m.isMeshStandardMaterial||m.isMeshLambertMaterial||m.isMeshPhongMaterial;
    return state.currentProgram&&(!lit||state.environment===scene.environment)&&
      state.instancing===!!mesh.isInstancedMesh&&state.instancingColor===!!(mesh.isInstancedMesh&&mesh.instanceColor)&&
      state.batching===!!mesh.isBatchedMesh&&state.batchingColor===!!(mesh.isBatchedMesh&&mesh._colorsTexture)&&
      state.skinning===!!mesh.isSkinnedMesh&&
      state.morphTargets===!!mesh.geometry.morphAttributes.position;
  },walkMounts);
  if(future)group.children.push(...future());
  const nearby=walkMounts?.map(async mounted=>{
    const meshes=await mounted();
    if(!meshes.length||!current())return;
    if(!loading())await yieldPreparation(loading);
    if(!current())return;
    // Reuse the actual mounted objects and the gameplay render target. Three
    // prepares both face programs for transparent double-sided materials.
    const surfaces=new Group();
    surfaces.children.push(...meshes);
    surfaces.traverse=surfaces.traverseVisible=visit=>{visit(surfaces);for(const mesh of surfaces.children)visit(mesh);};
    await prepareMaterials(renderer,surfaces,compile,current,loading);
  })??[];
  await Promise.all([prepareMaterials(renderer,group,compile,current,loading,loadSurfaces),...nearby]);
}

async function prepareMaterials(renderer,group,compile,current,loading,loadSurfaces=true){
  if(!group.children.length)return;
  const props=renderer.properties;
  const ready=compile(group),textures=new Set(),programs=new Set();
  for(const mesh of group.children){
    for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
      const state=props.get(m);
      for(const program of state.programs?.values()??[])programs.add(program);
      if(!loadSurfaces)continue;
      for(const u of Object.values(state.uniforms??{})){
        if(u.value?.isTexture)textures.add(u.value);
      }
      for(const value of Object.values(m))if(value?.isTexture)textures.add(value);
    }
  }
  group.children.length=0;
  // compileAsync waits for the current variant on each material. A shared
  // material can have several. r187 defers diagnostics, uniform reflection and
  // attribute locations to getUniforms(), even after an async link completes.
  const images=loadSurfaces?firstGardenArt():null;await ready;
  let slice=performance.now();
  while(current()&&programs.size){
    for(const program of programs){
      if(program.usedTimes===0||program.isReady()){
        if(program.usedTimes!==0)program.getUniforms();
        programs.delete(program);
      }
      if(performance.now()-slice>=5)break;
    }
    if(programs.size){await yieldPreparation(loading);slice=performance.now();}
  }
  await images;
  for(const texture of textures){
    if(!current())return;
    if(texture.isRenderTargetTexture||texture.isDepthTexture||texture.isCubeTexture||
      !texture.image?.width||texture.image.complete===false||!texture.version)continue;
    if(props.get(texture).__version===texture.version)continue;
    renderer.initTexture(texture);
    await yieldPreparation(loading);
  }
}

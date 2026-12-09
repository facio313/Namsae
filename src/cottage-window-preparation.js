import {Frustum,LinearSRGBColorSpace,Matrix4,WebGLRenderTarget} from 'three';
import {COTTAGE_AISLE_X} from './cottage-approach.js';
import {cottageWindowCamera,placeWindowCamera} from './cottage-window-view.js';
import {createGardenProgramQueue,meshProgramLayout} from './garden-program-queue.js';

// A light-quality garden draws to the display, but its window draws linear light.
// Start the corresponding programs only on the approach to the cottage. The first
// room view looks through the north windows regardless of the outdoor orbit.
const within=(a,b,radius)=>(a.x-b.x)**2+(a.z-b.z)**2<=radius*radius;
export function createCottageWindowPreparation(){
  const jobs=createGardenProgramQueue(),clip=new Matrix4(),frustum=new Frustum();
  let work=null,target=null;
  function clear(){
    if(!work)return;
    jobs.clear();target?.dispose();target=null;work=null;
  }
  function update(renderer,garden,world,region,avatar,lampVisible,until,destination){
    const door=world.landmarks.find(mark=>mark.id==='cottage'),at=avatar.position;
    // A bed and its work spots share the east end of the route to the cottage.
    // A click names its destination. Free walking reaches the west aisle before the stairs.
    const onApproach=door&&(destination
      ? within(destination,door,2.05)&&within(at,door,7)
      : at.x<=COTTAGE_AISLE_X&&within(at,door,4.5));
    if(!onApproach){clear();return;}
    if(!renderer.extensions.has('KHR_parallel_shader_compile')){clear();return;}
    if(performance.now()>=until)return;
    if(work?.world!==world||work.lampVisible!==lampVisible||work.environment!==garden.environment){
      clear();
      const camera=cottageWindowCamera();placeWindowCamera(camera,region,-1);
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      work={world,lampVisible,environment:garden.environment,camera,pending:[garden],variants:new Set(),done:false};
    }
    if(work.done)return;
    const scanUntil=Math.min(until,performance.now()+.5);
    while(work.pending.length&&performance.now()<scanUntil){
      const node=work.pending.pop();
      if(!node.visible||node===avatar)continue;
      for(const child of node.children)work.pending.push(child);
      if(!node.material||!node.geometry||node.count===0||!node.layers.test(work.camera.layers))continue;
      // Building a missing bounding sphere can scan a new model's entire geometry.
      const sphere='boundingSphere' in node?node.boundingSphere:node.geometry.boundingSphere;
      if(node.frustumCulled&&(!sphere||!node.intersectsFrustum(frustum)))continue;
      const materials=Array.isArray(node.material)?node.material:[node.material];
      for(const material of materials){
        const program=renderer.properties.get(material).currentProgram;
        if(!material.visible||!program)continue;
        // Materials which already share a display program and vertex layout
        // will share its linear-window variant. Compile one of the real meshes.
        const key=program.id+'/'+meshProgramLayout(node);
        if(work.variants.has(key))continue;
        work.variants.add(key);jobs.add(node,material);
      }
    }
    if(!jobs.step(renderer,group=>{
      if(!target){target=new WebGLRenderTarget(1,1,{depthBuffer:false});target.texture.colorSpace=LinearSRGBColorSpace;}
      const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
      try{renderer.setRenderTarget(target);renderer.compile(group,work.camera,garden);}
      finally{renderer.setRenderTarget(previous,face,level);}
    },until)||work.pending.length)return;
    jobs.clear();target?.dispose();target=null;work.variants.clear();work.done=true;
  }
  return {clear,update};
}

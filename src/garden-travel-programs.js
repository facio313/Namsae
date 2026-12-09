import {BufferGeometry,Mesh,MeshBasicMaterial,Scene} from 'three';

// Keep the programs common to successive gardens and trails without holding
// a retired material. Its uniforms and callbacks can own an entire forest.
const limit=64;
export function createTravelPrograms(){
  const holder=new MeshBasicMaterial(),scene=new Scene();
  scene.add(new Mesh(new BufferGeometry(),holder));
  let held=null,unavailable=false;
  function open(renderer,camera){
    try{
      // Compilation registers Three's normal material disposal handler. This
      // empty geometry is never drawn or uploaded to the GPU.
      renderer.compile(scene,camera);
      held=renderer.properties.get(holder).programs;
      if(!held){holder.dispose();unavailable=true;}
    }catch(error){
      holder.dispose();unavailable=true;
      console.warn('산책길 그래픽 프로그램을 재사용하지 못했습니다.',error);
    }
  }
  function preserve(renderer,camera,material){
    if(unavailable||material.isShaderMaterial||!renderer.properties.has(material))return;
    const linked=renderer.properties.get(material).programs;
    if(!linked)return;
    for(const [key,program] of linked){
      if(held?.size>=limit)break;
      if(program.usedTimes!==1)continue;
      if(!held)open(renderer,camera);
      if(!held)return;
      // Three r187 releases one reference per entry on material.dispose().
      // Move the last entry intact. Other owners and custom shader sources
      // continue through Three's usual lifetime management.
      if(!held.has(key)){held.set(key,program);linked.delete(key);}
    }
  }
  function clear(){
    if(held)holder.dispose();
    held=null;unavailable=false;
  }
  return {preserve,clear,get active(){return !!held||unavailable;}};
}

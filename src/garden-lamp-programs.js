import {DoubleSide} from 'three';
import {createGardenProgramQueue} from './garden-program-queue.js';

// Three includes the number of visible spotlights in the program cache key.
// Prepare the next automatic-light configuration while the current one is still drawn.
export function createGardenLampPrograms(){
  let state=null;
  const jobs=createGardenProgramQueue();
  function clear(){state=null;jobs.clear();}
  function update(renderer,scene,owner,visible,compile){
    if(visible===null){if(state)clear();return;}
    if(!renderer.extensions.has('KHR_parallel_shader_compile'))return;
    if(state?.owner!==owner||state.visible!==visible){
      jobs.clear();state={owner,visible,nextScan:0};
    }
    const now=performance.now();
    if(now>=state.nextScan){
      state.nextScan=now+160;
      const list=renderer.renderLists.get(scene,0);
      for(const entries of [list.opaque,list.transmissive,list.transparent])for(const {object,material} of entries){
        const props=renderer.properties.get(material);
        // Transparent two-pass materials reselect both face programs even when unlit.
        const twoPass=material.transparent&&material.side===DoubleSide&&!material.forceSinglePass;
        if(!props.currentProgram||(!props.needsLights&&!twoPass))continue;
        // The same material can draw skinned and rigid meshes.
        jobs.add(object,material);
      }
    }
    jobs.step(renderer,group=>compile(group,visible),now+2);
  }
  return {update,clear};
}

import {Group} from 'three';

export function meshProgramLayout(mesh){
  const geometry=mesh.geometry,attributes=geometry.attributes,morph=geometry.morphAttributes;
  return [mesh.type,!!mesh.isInstancedMesh,!!mesh.instanceColor,!!mesh.morphTexture,
    !!mesh.isBatchedMesh,!!mesh._colorsTexture,!!mesh.isSkinnedMesh,!!attributes.normal,!!attributes.tangent,
    attributes.color?.itemSize??0,morph.position?.length??0,morph.normal?.length??0,morph.color?.length??0].join('/');
}

// Compile the original meshes, without changing their parents or visiting unrelated children.
export function createGardenProgramQueue(){
  const group=new Group(),jobs=[],waiting=new Set();
  let seen=new WeakMap(),ready=new WeakSet();
  group.traverse=group.traverseVisible=visit=>{visit(group);for(const mesh of group.children)visit(mesh);};
  function clear(){
    jobs.length=0;waiting.clear();group.children.length=0;seen=new WeakMap();ready=new WeakSet();
  }
  function add(object,material){
    let materials=seen.get(object);
    if(!materials){materials=new Set();seen.set(object,materials);}
    if(materials.has(material))return;
    materials.add(material);jobs.push({object,material});
  }
  function step(renderer,compile,until){
    if(performance.now()>=until)return false;
    for(const program of waiting){
      if(program.usedTimes!==0&&!program.isReady())continue;
      waiting.delete(program);
      if(program.usedTimes!==0){program.getUniforms();ready.add(program);}
      if(performance.now()>=until)return false;
    }
    while(jobs.length){
      const {object,material}=jobs.shift();
      if(object.parent&&renderer.properties.get(material).currentProgram){
        group.children.push(object);
        try{compile(group);}finally{group.children.length=0;}
        const programs=renderer.properties.get(material).programs;
        if(programs)for(const program of programs.values())if(!ready.has(program))waiting.add(program);
      }
      if(performance.now()>=until)return false;
    }
    return waiting.size===0;
  }
  return {add,step,clear};
}

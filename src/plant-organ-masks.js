import {MeshDepthMaterial,RGBADepthPacking} from 'three';

// Each location belongs to one native batch. A replacement hides only that
// rice hill, cover tuft or flower crown in both the colour and shadow draws.
function maskData(){
  return {hills:new Map(),spans:new Map()};
}
function addPart(data,part){
  if(part.instance){
    const e=part.instance.elements,x=Number(e[12].toFixed(6)),z=Number(e[14].toFixed(6));
    data.hills.set(x+'/'+z,[x,z]);
  }else if(part.range)data.spans.set(part.range.join('/'),part.range);
}
function maskLayout(count){
  // Present gardens have at most 28 hills per batch. Keep the same compiled
  // loop as nearby individuals enter or leave, while supporting larger batches.
  return count?Math.max(32,2**Math.ceil(Math.log2(count))):0;
}
function masked(base,selection){
  const material=base.clone(),compile=base.onBeforeCompile.bind(base),key=base.customProgramCacheKey();
  if(base.defaultAttributeValues)material.defaultAttributeValues=base.defaultAttributeValues;
  const {hillCapacity,spanCapacity}=selection;
  const hills={value:new Float32Array(2*hillCapacity)},spans={value:new Int32Array(2*spanCapacity)};
  const hillCount={value:0},spanCount={value:0};
  const hidden='gl_Position=vec4(2.,2.,2.,1.);break;';
  material.onBeforeCompile=(shader,renderer)=>{
    compile(shader,renderer);
    let declarations='',test='';
    if(hillCapacity){
      shader.uniforms.fieldHills=hills;shader.uniforms.fieldHillCount=hillCount;
      declarations+='uniform vec2 fieldHills['+hillCapacity+']; uniform int fieldHillCount;\n';
      test+='\n#ifdef USE_INSTANCING\nfor(int i=0;i<'+hillCapacity+';i++){if(i>=fieldHillCount)break; if(distance(instanceMatrix[3].xz,fieldHills[i])<.001){'+hidden+'}}\n#endif\n';
    }
    if(spanCapacity){
      shader.uniforms.fieldSpans=spans;shader.uniforms.fieldSpanCount=spanCount;
      declarations+='uniform ivec2 fieldSpans['+spanCapacity+']; uniform int fieldSpanCount;\n';
      test+='\nfor(int i=0;i<'+spanCapacity+';i++){if(i>=fieldSpanCount)break; if(gl_VertexID>=fieldSpans[i].x && gl_VertexID<fieldSpans[i].y){'+hidden+'}}\n';
    }
    shader.vertexShader=declarations+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>'+test);
  };
  material.customProgramCacheKey=()=>key+'/organ-field/'+hillCapacity+'/'+spanCapacity;
  return {base,version:base.version,material,hillCapacity,spanCapacity,update(mask){
    hills.value.set(mask.hills);hillCount.value=mask.hills.length/2;
    spans.value.set(mask.spans);spanCount.value=mask.spans.length/2;
  }};
}

export function createNativeOrganMasks(){
  let masks=new Map();
  const cache=new Map(),depth=new MeshDepthMaterial({depthPacking:RGBADepthPacking});
  function release(slots){slots.color?.material.dispose();slots.shadow?.material.dispose();}
  function cached(mesh,base,mask,pass){
    let slots=cache.get(mesh);
    if(!slots){slots={};cache.set(mesh,slots);}
    let item=slots[pass];
    if(!item||item.base!==base||item.version!==base.version||item.hillCapacity!==mask.hillCapacity||item.spanCapacity!==mask.spanCapacity){
      item?.material.dispose();item=masked(base,mask);slots[pass]=item;
    }
    if(item.selection!==mask){item.update(mask);item.selection=mask;}
    return item.material;
  }
  return {
    collect(sources){
      const next=new Map();
      for(const source of sources)for(const part of source.parts){
        for(const object of part.highlightMeshes??[part.mesh])object.traverse(mesh=>{
          if(!mesh.isMesh||next.get(mesh)===null)return;
          if(!part.instance&&!part.range){next.set(mesh,null);return;}
          let data=next.get(mesh);
          if(!data){data=maskData();next.set(mesh,data);}
          addPart(data,part);
        });
      }
      for(const [mesh,data] of next)if(data){
        const hills=[...data.hills.values()].flat(),spans=[...data.spans.values()].flat();
        next.set(mesh,{hills,spans,hillCapacity:maskLayout(data.hills.size),spanCapacity:maskLayout(data.spans.size)});
      }
      masks=next;
      for(const [mesh,slots] of cache)if(!masks.get(mesh)){release(slots);cache.delete(mesh);}
    },
    during(draw){
      if(!masks.size)return draw();
      const restore=[];
      try{
        for(const [mesh,mask] of masks){
          if(!mesh.visible)continue;
          if(!mask){mesh.visible=false;restore.push(()=>{mesh.visible=true;});continue;}
          const original=mesh.material,shadow=mesh.customDepthMaterial;
          const color=cached(mesh,original,mask,'color'),cast=cached(mesh,shadow??depth,mask,'shadow');
          mesh.material=color;mesh.customDepthMaterial=cast;
          restore.push(()=>{mesh.material=original;mesh.customDepthMaterial=shadow;});
        }
        return draw();
      }finally{for(const undo of restore)undo();}
    },
    dispose(){for(const slots of cache.values())release(slots);cache.clear();masks.clear();depth.dispose();}
  };
}

import {Vector3,Vector4} from 'three';
import {careMaterialHandoff} from './care-lens-optics.js';

// Only a screen physically between the viewer and the exposed profile is
// cut away. The rest of the installation remains visible, including posts on
// the far side of the sample. All instances keep their original transforms.
export function careSampleWindow(){
  const rect={value:new Vector4(0,0,0,0)},depth={value:-2},p=new Vector3();
  let camera=null;
  function frame(box,cam,outline){
    camera=box?cam:null;
    if(!box){depth.value=-2;return;}
    let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity,far=-1;
    function include(){
      p.project(cam);if(p.z< -1||p.z>1)return;
      left=Math.min(left,p.x);right=Math.max(right,p.x);bottom=Math.min(bottom,p.y);top=Math.max(top,p.y);far=Math.max(far,p.z);
    }
    if(outline){for(const corner of outline){p.copy(corner);include();}}
    else for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){p.set(x,y,z);include();}
    if(left>right||bottom>top){depth.value=-2;camera=null;return;}
    const w=Math.max(.0001,(right-left)*.5),h=Math.max(.0001,(top-bottom)*.5);
    rect.value.set((left+right)*.5,(bottom+top)*.5,w*1.09,h*1.07);depth.value=far;
  }
  function apply(material){
    const shaderOf=material.onBeforeCompile.bind(material),id=material.customProgramCacheKey();
    material.onBeforeCompile=(shader,renderer)=>{
      shaderOf(shader,renderer);shader.uniforms.careWindow=rect;shader.uniforms.careWindowDepth=depth;
      shader.vertexShader='varying vec4 careClipPosition;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\ncareClipPosition=gl_Position;');
      shader.fragmentShader='varying vec4 careClipPosition; uniform vec4 careWindow; uniform float careWindowDepth;\n'+shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
          if(careWindowDepth>=-1.){
            vec3 clip=careClipPosition.xyz/careClipPosition.w;
            vec2 d=abs(clip.xy-careWindow.xy)/careWindow.zw;
            float edge=max(d.x,d.y);
            if(clip.z<careWindowDepth&&edge<1.){
              float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
              if(grain<1.-smoothstep(.87,1.,edge))discard;
            }
          }`);
    };
    material.customProgramCacheKey=()=>id+'-soil-view-window';material.needsUpdate=true;
  }
  function cleared(ray,at){
    if(!camera||depth.value< -1||ray.origin.distanceToSquared(camera.position)>.000001)return false;
    p.copy(at).project(camera);const r=rect.value;
    return p.z<=depth.value&&Math.abs(p.x-r.x)<r.z*.87&&Math.abs(p.y-r.y)<r.w*.87;
  }
  return {frame,apply,cleared};
}

// Each fixed vegetable has its own crop mesh. Part only the leaves in front
// of the sampling shoe. The crop shader and the rest of its canopy stay live.
export function createSoilCanopyWindow(){
  const window=careSampleWindow(),mounted=new Map(),handoff=careMaterialHandoff();
  let selected='';
  function restore(mesh,{base,material,frame},replacing){
    if(mesh.material===material)mesh.material=base;
    handoff.retire(material,frame,replacing);mounted.delete(mesh);
  }
  function set(entry){
    const parts=entry?.site.kind==='bed'?entry.parts:[];
    selected=parts.length?entry.key:'';
    for(const [mesh,item] of mounted)if(!parts.some(p=>p.mesh===mesh)||mesh.material!==item.material)restore(mesh,item,parts.length>0);
    if(!parts.length)handoff.clear();
    for(const {mesh} of parts){
      if(mounted.has(mesh)||!mesh.isMesh||Array.isArray(mesh.material))continue;
      const base=mesh.material,material=base.clone();
      material.onBeforeCompile=base.onBeforeCompile.bind(base);
      material.customProgramCacheKey=base.customProgramCacheKey.bind(base);
      window.apply(material);mounted.set(mesh,{base,material,frame:handoff.frame});mesh.material=material;
    }
  }
  return {set,frame:window.frame,afterDraw:handoff.afterDraw,cleared:(key,ray,point)=>key===selected&&window.cleared(ray,point)};
}

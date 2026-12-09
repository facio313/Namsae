import {Vector2} from 'three';

// Store a plant's visible silhouette in the alpha channel already carried by
// the garden radiance image. The actual crop keeps its texture, shadows,
// climate shaders, morphs and normal depth occlusion.
export function careMarkedMaterial(base,{range,ranges,instance,hills,owned=false}={}){
  const mat=owned?base:base.clone(),original=base.onBeforeCompile.bind(base),key=base.customProgramCacheKey();
  const subset=range||ranges?'span':instance||hills?'hill':'whole';
  const bounds={value:Array.from({length:6},()=>new Vector2())},spanCount={value:0};
  function setRanges(spans){
    spanCount.value=Math.min(bounds.value.length,spans.length);
    for(let i=0;i<spanCount.value;i++)bounds.value[i].set(...spans[i]);
  }
  if(subset==='span')setRanges(ranges??[range]);
  const positions={value:Array.from({length:6},()=>new Vector2())},count={value:0};
  function setHills(instances){
    count.value=Math.min(positions.value.length,instances.length);
    for(let i=0;i<count.value;i++)positions.value[i].set(instances[i].elements[12],instances[i].elements[14]);
  }
  if(subset==='hill')setHills(hills??[instance]);
  mat.userData.careHills=setHills;mat.userData.careRanges=setRanges;
  mat.onBeforeCompile=(shader,renderer)=>{
    original(shader,renderer);
    const id=subset==='span'?'careSubject=0.;for(int i=0;i<6;i++){if(i>=careSpanCount)break;careSubject=max(careSubject,step(careSpans[i].x,float(gl_VertexID))*(1.-step(careSpans[i].y,float(gl_VertexID))));}':
      subset==='hill'?'careSubject=0.; for(int i=0;i<6;i++){if(i>=careHillCount)break; careSubject=max(careSubject,1.-step(.002,distance(instanceMatrix[3].xz,careHills[i])));}':'careSubject=1.;';
    shader.uniforms.careSpans=bounds;shader.uniforms.careSpanCount=spanCount;shader.uniforms.careHills=positions;shader.uniforms.careHillCount=count;
    shader.vertexShader='varying float careSubject; uniform vec2 careSpans[6],careHills[6]; uniform int careSpanCount,careHillCount;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n'+id);
    shader.fragmentShader='varying float careSubject;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
      '#include <opaque_fragment>\n gl_FragColor.a=mix(gl_FragColor.a,.32,careSubject);');
  };
  mat.customProgramCacheKey=()=>key+'-care-silhouette-v2-'+subset;
  mat.needsUpdate=true;
  return mat;
}

// Field leaves and shoots own their material and already have a dedicated
// tissue shader. The lens can mark them without compiling a second copy.
const tissueMarks=new WeakMap();
export function careTissueMaterial(material){
  const mark={value:0},compile=material.onBeforeCompile;
  tissueMarks.set(material,mark);
  material.onBeforeCompile=(shader,renderer)=>{
    compile(shader,renderer);
    shader.uniforms.careTissueMark=mark;
    shader.fragmentShader='uniform float careTissueMark;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>','#include <opaque_fragment>\n gl_FragColor.a=mix(gl_FragColor.a,.32,careTissueMark);');
  };
  return material;
}

// A replacement material acquires the old one's shader on its first draw.
// Keep only overlays that could have been used since they were installed.
export function careMaterialHandoff(){
  const retired=new Set();
  let frame=0;
  function clear(){for(const material of retired)material.dispose();retired.clear();}
  return {get frame(){return frame;},
    retire(material,installed,replacing){
      if(replacing&&installed<frame)retired.add(material);else material.dispose();
    },
    afterDraw(){frame++;if(retired.size)clear();},clear};
}

export function createCareSilhouettes(){
  const marked=new Map(),handoff=careMaterialHandoff();
  function unmark(mesh,item,replacing=false){
    if(item.tissue)item.tissue.value=0;
    else{
      if(mesh.material===item.mat)mesh.material=item.base;
      handoff.retire(item.mat,item.frame,replacing);
    }
    marked.delete(mesh);
  }
  function sync(entries,layer){
    const next=new Map();
    if(layer!=='soil')for(const e of entries)for(const part of e.parts){
      for(const mesh of part.highlightMeshes??[part.mesh]){
        if(!mesh.isMesh||!mesh.material||Array.isArray(mesh.material)||mesh.material.transparent)continue;
        if(!next.has(mesh))next.set(mesh,{part,hills:[],ranges:[]});
        if(part.range)next.get(mesh).ranges.push(part.range);
        if(part.instance)next.get(mesh).hills.push(part.instance);
      }
    }
    for(const [mesh,item] of marked)if(!next.has(mesh)||mesh.material!==item.mat)unmark(mesh,item,next.size>0);
    for(const [mesh,{part,hills,ranges}] of next){
      if(marked.has(mesh)){
        if(hills.length)marked.get(mesh).mat.userData.careHills(hills);
        if(ranges.length)marked.get(mesh).mat.userData.careRanges(ranges);
        continue;
      }
      const base=mesh.material,tissue=tissueMarks.get(base);
      if(tissue&&!hills.length&&!ranges.length){tissue.value=1;marked.set(mesh,{base,mat:base,tissue});continue;}
      const mat=careMarkedMaterial(base,hills.length?{hills}:ranges.length?{ranges}:part);
      mesh.material=mat;marked.set(mesh,{base,mat,frame:handoff.frame});
    }
  }
  function clear(){for(const [mesh,item] of marked)unmark(mesh,item);handoff.clear();}
  return {sync,clear,afterDraw:handoff.afterDraw};
}

export const careOpticsGLSL=`
  float markedAt(vec2 uv){return 1.-smoothstep(.36,.72,texture2D(radiance,uv).a);}
  vec3 careOptics(vec2 uv,vec3 rgb,float z,float f){
    float selected=markedAt(uv),outside=1.-selected;
    // The selected foliage is sharp even when a tall shoot extends far from
    // its root plane. Foreground posts and far hills both move out of focus.
    float defocus=clamp((abs(z-f)/max(.20,min(z,f))-.08)*.8,0.,1.);
    float blur=mix(.0017,.0125,defocus)*outside*mix(1.,.22,careSurvey);
    if(blur>outputPixel.y*.50){
      vec3 sum=rgb;float mass=1.;
      for(int i=0;i<8;i++){
        float n=float(i),a=n*2.3999632,r=sqrt((n+.48)/8.);
        vec2 at=clamp(uv+vec2(cos(a)*outputPixel.x/outputPixel.y,sin(a))*blur*r,outputPixel,1.-outputPixel);
        float w=1.-markedAt(at);
        w*=1.-smoothstep(max(.025,z*.04),max(.10,z*.42),z-viewDepth(at));
        sum+=texture2D(radiance,at).rgb*w;mass+=w;
      }
      rgb=sum/mass;
    }
    float value=dot(rgb,vec3(.2126,.7152,.0722));
    rgb=mix(rgb,vec3(value*.92,value*.955,value*.86),outside*(.19+.24*defocus)*mix(1.,.42,careSurvey));
    rgb*=1.-outside*(.047+.048*defocus);
    // Trace just the exposed contour. A foreground post keeps its own depth
    // and can never acquire a line through its front face.
    vec2 px=outputPixel*mix(1.24,.85,careContact);float edge=0.;
    for(int i=0;i<4;i++){
      vec2 off=i==0?vec2(px.x,0.):i==1?vec2(0.,px.y):i==2?vec2(-px.x,0.):vec2(0.,-px.y);
      vec2 at=clamp(uv+off,vec2(0.),vec2(1.));
      edge=max(edge,markedAt(at)*step(viewDepth(at)-max(.018,z*.018),z));
    }
    return mix(rgb,vec3(.66,.70,.43),outside*edge*mix(.48,.075,careContact));
  }
`;

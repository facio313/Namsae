import {BufferAttribute,Vector3} from 'three';
import {BotanicalForm} from './botanical-surface.js';
import {landscapeAtlas} from './landscape-atlas.js';

const bark=landscapeAtlas(new URL('./art/orchard-bark-studies.webp',import.meta.url),'과수 수피의 실제 골과 피목',4);
const trees={prunus:0,'smooth-bark':1,'apple-bark':2};
const sheetWidths=[.143,.094,.15],sheetHeights=[.20,.159,.247];

// Each authored ring shares the photographed scale of its parent. Small live
// shoots have little cork while the leading stem carries a full bark pattern.
export class OrchardWoodForm extends BotanicalForm{
  constructor(){super();this.barkPatches=[];}
  surface(start,pattern,coords){
    super.surface(start,pattern,coords);
    const tree=trees[pattern];if(tree===undefined)return;
    let cols=1;
    while(cols*2<coords.length&&coords[cols*2]>0)cols++;
    if(cols<4||cols>17)return;
    const rows=Math.floor(coords.length/(cols*2)),count=coords.length/2;
    if(rows<2)return;
    const uv=new Float32Array(count*4),centre=new Vector3(),previous=new Vector3(),vertex=new Vector3();
    let distance=0,repeats=1,phaseU=0,phaseV=0;
    for(let j=0;j<rows;j++){
      centre.set(0,0,0);const offset=start+j*cols;
      for(let i=0;i<cols-1;i++)centre.add(vertex.fromArray(this.positions,3*(offset+i)));
      centre.multiplyScalar(1/(cols-1));const radius=vertex.fromArray(this.positions,3*offset).distanceTo(centre);
      if(j===0){
        repeats=Math.max(1,Math.round(2*Math.PI*radius/sheetWidths[tree]));
        phaseU=centre.x*4.17-centre.z*3.72;phaseV=centre.y*3.13+centre.z*1.48;
      }else distance+=centre.distanceTo(previous);
      const weight=Math.min(1,Math.max(0,(radius-.006)/.064));
      for(let i=0;i<cols;i++){
        const n=(j*cols+i)*4;
        uv[n]=phaseU+repeats*i/(cols-1);uv[n+1]=phaseV+distance/sheetHeights[tree];uv[n+2]=tree;uv[n+3]=weight*(2-weight);
      }
      previous.copy(centre);
    }
    this.barkPatches.push({start,uv});
  }
  mesh(material,name){
    const mesh=super.mesh(material,name);
    if(this.barkPatches.length){
      const coords=new Float32Array(mesh.geometry.attributes.position.count*4);
      for(const p of this.barkPatches)coords.set(p.uv,p.start*4);
      mesh.geometry.setAttribute('orchardBarkCoordinates',new BufferAttribute(coords,4));
    }
    return mesh;
  }
}

export function orchardBark(material){
  const compile=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey();
  material.defaultAttributeValues={...material.defaultAttributeValues,orchardBarkCoordinates:[0,0,0,0]};
  material.onBeforeCompile=(shader,renderer)=>{
    compile(shader,renderer);if(typeof shader.vertexShader!=='string'||typeof shader.fragmentShader!=='string')return;
    shader.uniforms.orchardBarkPhoto={value:bark()};
    shader.vertexShader='attribute vec4 orchardBarkCoordinates;varying vec4 orchardCork;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\norchardCork=orchardBarkCoordinates;');
    shader.fragmentShader='uniform sampler2D orchardBarkPhoto;varying vec4 orchardCork;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float corkHeight=0.;
        if(orchardCork.w>.001){
          const vec2 tile=vec2(346.,466.),span=vec2(336.,456.)/tile;
          const vec2 grid=vec2(3.,1.);
          vec2 uv=(vec2(orchardCork.z,0.)+5./tile+fract(orchardCork.xy)*span)/grid;
          vec3 skin=textureGrad(orchardBarkPhoto,uv,dFdx(orchardCork.xy)*span/grid,dFdy(orchardCork.xy)*span/grid).rgb;
          diffuseColor.rgb=mix(diffuseColor.rgb,skin,orchardCork.w*.91);
          corkHeight=(dot(skin,vec3(.25,.61,.14))-.14)*.0034*orchardCork.w;
        }`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        if(orchardCork.w>.001){
          vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition),a=cross(dy,normal),b=cross(normal,dx);
          float det=dot(dx,a);
          if(abs(det)>1e-12)normal=normalize(abs(det)*normal-sign(det)*(dFdx(corkHeight)*a+dFdy(corkHeight)*b));
        }`);
  };
  material.customProgramCacheKey=()=>key+'-orchard-bark-v1';return material;
}

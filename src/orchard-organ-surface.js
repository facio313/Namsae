import {BufferAttribute,NoColorSpace} from 'three';
import {BotanicalForm} from './botanical-surface.js';
import {landscapeAtlas} from './landscape-atlas.js';

const study=landscapeAtlas(new URL('./art/orchard-fruit-and-petals.webp',import.meta.url),'과수의 과피와 꽃잎',4);
const fruitTiles={pome:0,bloom:1,cuticle:2};
const petalTiles={apple:3,plum:4,satsuma:5};
const installed=new WeakSet();

export class OrchardOrganForm extends BotanicalForm{
  constructor(){super();this.organs=[];}
  surface(start,kind,coordinates){
    super.surface(start,kind,coordinates);
    if(Object.hasOwn(fruitTiles,kind))this.organs.push({start,tile:fruitTiles[kind],coordinates});
  }
  petalTissue(start,id,coordinates){this.organs.push({start,tile:petalTiles[id],coordinates});}
  mesh(material,name){
    const mesh=super.mesh(material,name);
    if(!this.organs.length)return mesh;
    const uv=new Float32Array(mesh.geometry.attributes.position.count*3);
    for(const {start,tile,coordinates}of this.organs){
      const x=this.positions[start*3],z=this.positions[start*3+2];
      const repeat=[5,10,9][tile]??1,latitudes=[2.8,4.85,3.7][tile]??1;
      const shift=tile<3?x*3.19-z*7.17:0;
      for(let i=0;i<coordinates.length;i+=2){
        const at=(start+i/2)*3;
        uv[at]=coordinates[i]*repeat+shift;uv[at+1]=coordinates[i+1]*latitudes;
        uv[at+2]=tile+1;
      }
    }
    mesh.geometry.setAttribute('orchardOrgan',new BufferAttribute(uv,3));return mesh;
  }
}

// The same fruit is seen on a spur, in the catcher's basket and in the hand.
// Sharing this optional channel preserves the tool's existing material owner.
export function orchardOrganSurface(material){
  if(!material?.isMeshStandardMaterial||installed.has(material))return material;
  installed.add(material);
  const compile=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey();
  material.defaultAttributeValues={...material.defaultAttributeValues,orchardOrgan:[0,0,0]};
  material.onBeforeCompile=(shader,renderer)=>{
    compile(shader,renderer);
    if(typeof shader.vertexShader!=='string'||typeof shader.fragmentShader!=='string')return;
    const map=study();map.colorSpace=NoColorSpace;shader.uniforms.orchardFloralPlate={value:map};
    shader.vertexShader='attribute vec3 orchardOrgan;varying vec3 fruitTissue;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nfruitTissue=orchardOrgan;');
    shader.fragmentShader='varying vec3 fruitTissue;uniform sampler2D orchardFloralPlate;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 epidermis=vec3(0.);float organPlate=floor(fruitTissue.z-.5);
        if(organPlate>=0.){
          const vec2 grid=vec2(3.);
          vec2 cell=vec2(mod(organPlate,3.),2.-floor(organPlate/3.));
          vec2 sheet=fruitTissue.xy;
          float circle=sheet.x*6.2831853/(organPlate==0.?5.:organPlate==1.?10.:9.);
          if(organPlate<3.)sheet+=vec2(.16*sin(2.*circle+sheet.y*.73),.21*cos(circle*3.-sheet.y*.49));
          vec2 local=organPlate<3.?fract(sheet):clamp(sheet,0.,1.);
          local.y=1.-local.y;
          vec2 page=(cell+(6.5+local*255.)/268.)/grid;
          vec2 scale=vec2(255.,-255.)/268./grid;
          vec2 dx=dFdx(sheet)*scale,dy=dFdy(sheet)*scale;
          epidermis=textureGrad(orchardFloralPlate,page,dx,dy).rgb-.5;
          if(organPlate<3.){
            vec2 flank=sheet*vec2(1.,1.27)+vec2(.43,.67);
            vec2 sideUv=fract(flank);sideUv.y=1.-sideUv.y;
            vec2 another=(vec2(cell.x,0.)+(6.5+sideUv*255.)/268.)/grid;
            float shoulder=.29+.24*sin(circle*2.+sheet.y*.73)+.12*cos(circle-sheet.y*1.29);
            vec3 tissue=textureGrad(orchardFloralPlate,another,dx*vec2(1.,1.27),dy*vec2(1.,1.27)).rgb-.5;
            epidermis=mix(epidermis,tissue,clamp(shoulder,.11,.63));
          }
          float relief=organPlate>=3.?1.22:organPlate==1.?1.43:1.70;
          diffuseColor.rgb*=exp2(epidermis.r*relief)*vec3(1.+epidermis.b*.39,1.-epidermis.b*.19,1.-epidermis.b*.25);
        }`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        if(organPlate>=0.){
          float finish=organPlate>=3.?.80:organPlate==0.?.47:organPlate==1.?.83:.61;
          roughnessFactor=clamp(mix(roughnessFactor,finish,.64)+epidermis.g*.19,.34,.94);
        }`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        if(organPlate>=0.){
          vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
          vec3 u=cross(dy,normal),v=cross(normal,dx);float det=dot(dx,u);
          float height=epidermis.g*(organPlate>=3.?.00017:organPlate==2.?.00043:.00024);
          if(abs(det)>1e-12)normal=normalize(abs(det)*normal-sign(det)*(dFdx(height)*u+dFdy(height)*v));
        }`);
  };
  material.customProgramCacheKey=()=>key+'-orchard-reproductive-tissues-v2';material.needsUpdate=true;return material;
}

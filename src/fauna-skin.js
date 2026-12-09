import {DataTexture,Float32BufferAttribute,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping,RGBAFormat} from 'three';
import {randomSource} from './model-form.js';

const size=128,TAU=Math.PI*2;
const tiles=new Map();
const wrap=x=>(x%size+size)%size;
function hash(x,y){const h=Math.sin(x*84.37+y*142.19)*21831.729;return h-Math.floor(h);}

// A small local tile gives the smooth wet back of a tree frog and the
// overlapping, keeled scales of a basking lizard different light responses.
// Both albedo and roughness come from one texture fetch. UVs stay with the
// skin when legs flex. The last mip is neutral from the ordinary walk camera.
function skinTile(frog){
  if(tiles.has(frog))return tiles.get(frog);
  const rng=randomSource(frog?421:875),values=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    let pigment,sheen;
    if(frog){
      const mottling=.028*Math.sin(TAU*x/size*3+.9*Math.sin(TAU*y/size*2))+.018*Math.cos(TAU*y/size*4+Math.sin(TAU*x/size*2));
      pigment=.945+mottling;sheen=.52+hash(x,y)*.08;
    }else{
      const row=Math.floor(y/16),v=(y%16)/16,u=((x/16+.5*(row%2))%1)-.5;
      const outline=v-.50*Math.abs(u)**1.65;
      const edge=Math.exp(-((outline-.09)**2)/.0042)+.54*Math.exp(-((Math.abs(u)-.49)**2)/.0015);
      const tile=hash(Math.floor(x/16+.5*(row%2))%8,row);
      pigment=.955+.057*(tile-.5)-.18*Math.min(1,edge)+.045*(1-Math.abs(u)*2)*Math.sin(v*Math.PI);
      sheen=.69+.18*edge-.16*Math.sin(v*Math.PI)*(1-Math.abs(u)*2);
    }
    values[i]=Math.round(Math.min(1,pigment)*255);values[i+1]=Math.round(sheen*255);values[i+2]=values[i];values[i+3]=255;
  }
  if(frog)for(let spot=0;spot<43;spot++){
    const cx=rng()*size,cy=rng()*size,r=.5+rng()*2.8,strength=.08+rng()*.19;
    for(let y=Math.floor(cy-r);y<=cy+r;y++)for(let x=Math.floor(cx-r);x<=cx+r;x++){
      const r2=((x-cx)**2+(y-cy)**2)/(r*r);
      if(r2>=1)continue;
      const i=(wrap(y)*size+wrap(x))*4;
      values[i]=Math.max(0,values[i]-255*strength*(1-r2)**.72);values[i+2]=values[i];
    }
  }
  tiles.set(frog,values);return values;
}
export function habitatSkin(material,frog){
  const values=skinTile(frog);
  const map=new DataTexture(values,size,size,RGBAFormat);
  map.name=frog?'청개구리의 젖은 표피':'도마뱀 미세 비늘';
  map.wrapS=RepeatWrapping;map.wrapT=RepeatWrapping;map.magFilter=LinearFilter;map.minFilter=LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;
  material.onBeforeCompile=shader=>{
    shader.uniforms.habitatSurface={value:map};
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 skinUv; varying vec2 vSkinUv;')
      .replace('#include <uv_vertex>','#include <uv_vertex>\nvSkinUv=skinUv;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D habitatSurface; varying vec2 vSkinUv;')
      .replace('#include <color_fragment>','#include <color_fragment>\nvec2 habitatTile=texture2D(habitatSurface,vSkinUv).rg; diffuseColor.rgb*=mix(1.0,habitatTile.r,0.84);')
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(0.52+0.79*habitatTile.g),0.18,1.0);');
  };
  material.addEventListener('dispose',()=>map.dispose());
  const frequency=frog?16.1:29.2;
  return function bind(geometry){
    const pos=geometry.attributes.position,uv=new Float32Array(pos.count*2);
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      uv[i*2]=(x*.89+y*.79+z*.13)*frequency;
      uv[i*2+1]=(z+y*.37-x*.08)*frequency;
    }
    geometry.setAttribute('skinUv',new Float32BufferAttribute(uv,2));
  };
}

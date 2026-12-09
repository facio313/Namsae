import {Color,Float32BufferAttribute,Uint8BufferAttribute} from 'three';
import {point,randomSource} from './model-form.js';
import {surfaceMap} from './surface-maps.js';

const turn=2*Math.PI;
const loam=new Color(),pale=new Color('#ccb999'),dark=new Color('#a29078');

export function fillPot(form,design,id,segments=40){
  const start=form.positions.length/3,seed=randomSource(933+id),phase=seed()*turn;
  const {soil,mouth}=design;
  function height(x,z){
    const r=Math.min(1,Math.hypot(x,z)/mouth),a=Math.atan2(z,x);
    const lumps=Math.sin(x*29+z*14+phase)*Math.cos(z*34-x*6)+.49*Math.sin(z*52+x*36+phase);
    return soil+.010-.014*r*r+.0054*r*(1-.53*r)*lumps+.0017*r*r*Math.cos(a*3+phase);
  }
  function add(x,z,r){
    const y=height(x,z),epsilon=.002;
    const nx=(height(x-epsilon,z)-height(x+epsilon,z))/(epsilon*2);
    const nz=(height(x,z-epsilon)-height(x,z+epsilon))/(epsilon*2),n=Math.hypot(nx,1,nz);
    form.positions.push(x,y,z);form.normals.push(nx/n,1/n,nz/n);
    loam.copy(pale).lerp(dark,.25*r*r+.12*Math.sin(x*31+z*17+phase));
    form.colors.push(loam.r,loam.g,loam.b);
    return form.positions.length/3-1;
  }
  const centre=add(0,0,0);
  let previous=null;
  for(const radius of [.22,.47,.73,1]){
    const ring=[];
    for(let i=0;i<segments;i++){
      const a=i*turn/segments+.030*(1-radius)*Math.sin(i*2+phase),r=radius*mouth*(1+.028*(1-radius)*Math.cos(i*2+radius*5));
      ring.push(add(Math.cos(a)*r,Math.sin(a)*r,radius));
    }
    for(let i=0;i<segments;i++){
      const j=(i+1)%segments;
      if(!previous)form.indices.push(centre,ring[j],ring[i]);
      else form.indices.push(previous[i],previous[j],ring[j],previous[i],ring[j],ring[i]);
    }
    previous=ring;
  }
  // Small pieces enter the soil. The open patch surrounding the planted
  // crown leaves a visible contact between the lowest petiole and the earth.
  for(let i=0;i<18;i++){
    const a=seed()*turn,r=.055+Math.sqrt(seed())*(mouth-.077),x=Math.cos(a)*r,z=Math.sin(a)*r;
    const w=.0035+.009*seed(),rim=[],peak=point(x+w*.12,height(x,z)+w*(.31+.26*seed()),z-w*.13);
    const colour=i%8===0?'#ead6a9':i%3?'#bcaa93':'#a38e79';
    for(let j=0;j<5;j++){
      const side=a+j*turn/5,dx=w*(.65+.38*seed())*Math.cos(side),dz=w*(.52+.43*seed())*Math.sin(side);
      rim.push(point(x+dx,height(x+dx,z+dz)-w*.16,z+dz));
    }
    for(let j=0;j<5;j++)form.triangle(rim[j],peak,rim[(j+1)%5],colour);
  }
  return {start,height,seat:height(0,0)-.002};
}

export function finishPotSurface(mesh,soilStart,bodyUvs,id){
  const geometry=mesh.geometry,pos=geometry.attributes.position,uv=new Float32Array(pos.count*2);
  uv.set(bodyUvs);
  // The stamped lozenges are individual small triangles. Keep them in the
  // same cylindrical chart as the clay beneath them, including the seam.
  for(let i=bodyUvs.length/2;i<soilStart;i+=3){
    let previous;
    for(let j=i;j<i+3;j++){
      let u=Math.atan2(pos.getZ(j),pos.getX(j))/turn;
      if(previous!==undefined)u+=Math.round(previous-u);
      uv[2*j]=u*7;uv[2*j+1]=pos.getY(j)*3.5;previous=u;
    }
  }
  for(let i=soilStart;i<pos.count;i++){
    uv[2*i]=pos.getX(i)*2.8+id*.38;uv[2*i+1]=pos.getZ(i)*2.8+id*.21;
  }
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  const soil=new Uint8Array(pos.count);soil.fill(255,soilStart);
  geometry.setAttribute('isPotSoil',new Uint8BufferAttribute(soil,1,true));
  const material=mesh.material,wetness={value:0};
  material.metalness=0;material.map=surfaceMap('soil');material.normalMap=surfaceMap('soil','surface');
  const clay=surfaceMap('pot-clay','surface');
  material.onBeforeCompile=shader=>{
    shader.uniforms.potWetness=wetness;shader.uniforms.potClay={value:clay};
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute float isPotSoil;
      varying vec2 potZone;`)
      .replace('#include <color_vertex>','#include <color_vertex>\npotZone=vec2(isPotSoil,position.y);');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D potClay;
      uniform float potWetness;
      varying vec2 potZone;`)
      .replace('#include <map_fragment>',`
        vec4 clayGrain=vec4(.5,.5,.5,.83);
        #ifdef USE_MAP
        if(potZone.x>.5){
          vec3 earth=texture2D(map,vMapUv).rgb;
          diffuseColor.rgb*=pow(max(earth,vec3(.001)),vec3(.72))*1.81*mix(vec3(1.),vec3(.49,.47,.43),potWetness);
        }else{
          clayGrain=texture2D(potClay,vMapUv);
          float foot=(1.-smoothstep(.045,.21,potZone.y))*potWetness;
          diffuseColor.rgb*=exp2((clayGrain.r-.5)*1.46)*(1.-.13*foot);
        }
        #endif`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=potZone.x>.5?mix(.97,.72,potWetness):clamp(.69+.27*clayGrain.a,.74,.96);`)
      .replace('#include <normal_fragment_maps>',`
        #ifdef USE_NORMALMAP_TANGENTSPACE
        vec2 grain=potZone.x>.5?(texture2D(normalMap,vNormalMapUv).rg*2.-1.)*.71:(clayGrain.gb*2.-1.)*.70;
        normal=normalize(tbn*vec3(grain,sqrt(max(.05,1.-dot(grain,grain)))));
        #endif`);
  };
  material.customProgramCacheKey=()=>'fired-pot-and-loam-1';
  return wetness;
}

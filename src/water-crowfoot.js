import * as THREE from 'three';
import {Form,point,randomSource} from './model-form.js';
import {TissueForm,indexGrid} from './tissue-form.js';
import {gridNormals} from './botanical-detail.js';
import {landscapeAtlas} from './landscape-atlas.js';
import {plantedBatch} from './habitat-plant-batch.js';

const tau=Math.PI*2,up=point(0,1,0),colour=new THREE.Color();
const photo=landscapeAtlas(new URL('./art/water-crowfoot-tissues.webp',import.meta.url),'수면에 뜬 미나리아재비 잎과 창백한 꽃잎 표면',4);
function direction(a){return point(Math.cos(a),0,Math.sin(a));}

// One blade has three deeply divided lobes and a small scallop in each margin.
// The raised ribs remain connected to the petiole at the back of the blade.
function floatingLeaf(f,base,a,length,paint){
  const first=f.positions.length/3,uv=[],rays=25,rings=3;
  for(let j=0;j<=rings;j++)for(let k=0;k<=rays;k++){
    const t=j/rings,s=k/rays*2-1,b=a+s*2.34;
    const thirds=Math.cos(3*Math.PI*s),scallop=Math.cos(8*Math.PI*s+.27);
    const span=.30+.41*(.50+.50*thirds)**.48+.09*(1+scallop)*.5+.17*(1-s*s);
    const radius=length*span*(.012+.988*t),v=base.clone().addScaledVector(direction(b),radius);
    const rib=(.50+.50*thirds)**3;
    v.y+=length*(.032*Math.sin(Math.PI*t)+.054*t*rib+.023*t*t*Math.sin(a+5*b));
    f.positions.push(...v.toArray());colour.set(paint);
    const light=.82+.15*t+.12*rib;
    f.colors.push(colour.r*light,colour.g*light,colour.b*light);uv.push(.5+.48*Math.sin(b-a)*t,.09+.85*t);
  }
  gridNormals(f,first,rings,rays+1);indexGrid(f,first,rings,rays+1);f.tissue(first,0,uv);
}
function flower(f,centre,a){
  for(let j=0;j<5;j++){
    const b=a+j*tau/5,forward=direction(b),across=direction(b+Math.PI*.5),first=f.positions.length/3,uv=[];
    for(let n=0;n<=5;n++)for(let k=0;k<5;k++){
      const t=n/5,s=(k-2)/2,edge=(.07+.93*Math.sin(Math.PI*t)**.50)*(.52+.53*t);
      const v=centre.clone().addScaledVector(forward,.093*t).addScaledVector(across,.047*s*edge);
      v.y+=.034*t*t+.013*edge*s*s;
      f.positions.push(...v.toArray());colour.set(t<.21?'#d9bf4d':k%2?'#f3f0dc':'#e5e6db');
      f.colors.push(colour.r,colour.g,colour.b);uv.push(.50+.47*s,t);
    }
    gridNormals(f,first,5,5);indexGrid(f,first,5,5);f.tissue(first,1,uv);
  }
  f.rock(centre.clone().addScaledVector(up,.01),point(.033,.026,.033),'#dcae36');
  for(let n=0;n<7;n++){
    const end=centre.clone().addScaledVector(direction(n*2.4+a),.025);end.y+=.024+.006*Math.sin(n*3.);
    f.stem(centre,end,.004,.0026,'#cba748',4);f.rock(end,point(.005,.005,.005),'#e1b83a');
  }
}
function feather(f,at,a,reach,level){
  for(const k of [-1,0,1]){
    const b=a+k*.47,tip=at.clone().addScaledVector(direction(b),reach);
    tip.y+=reach*(.09+k*.12);
    const side=direction(b+Math.PI*.5).multiplyScalar(level===2?.005:.0035);
    f.triangle(at.clone().sub(side),at.clone().add(side),tip,'#667d49',[up,up,up]);
    if(level>1)feather(f,tip,b,reach*.57,level-1);
  }
}
function specimen(seed){
  const f=new TissueForm(),r=randomSource(seed),base=point(0,-.05,0);
  for(let b=0;b<4;b++){
    const a=b*2.399+r()*.38,d=direction(a),end=base.clone().addScaledVector(d,.42+.25*r());end.y=-.07;
    f.stem(base,end,.022,.009,'#778250',5);
    for(let n=0;n<3;n++){
      const node=base.clone().lerp(end,.25+.28*n),turn=a+(n%2?1:-1)*(.70+.36*r());
      const tip=node.clone().addScaledVector(direction(turn),.14+.11*r());tip.y=.001+.005*r();
      f.stem(node,tip,.012,.006,'#828851',5);floatingLeaf(f,tip,turn,.112+.071*r(),n%2?'#657f48':'#547446');
      const below=node.clone().addScaledVector(direction(turn+1.4),.13);below.y=-.16;
      f.stem(node,below,.008,.0045,'#737945',4);feather(f,below,turn+.68,.13,2);
    }
    if(b!==0&&b!==2)continue;
    const pedicel=base.clone().lerp(end,.68),top=pedicel.clone().addScaledVector(d,.082);top.y=.14+.050*r();
    f.stem(pedicel,top,.010,.0075,'#72824e',5);flower(f,top,a);
  }
  return f.geometry();
}
function distant(){
  const g=new THREE.PlaneGeometry(2,1.8,2,2);g.rotateX(-Math.PI*.5);
  const uv=g.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,.507+.486*uv.getX(i),.007+.486*uv.getY(i));
  return g;
}
function waterSkin(overview){
  const tissue=photo();tissue.colorSpace=THREE.NoColorSpace;
  const surface=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.47}),far=new THREE.MeshLambertMaterial({map:overview,side:THREE.DoubleSide,alphaTest:.42});
  const depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide}),time={value:0},season={value:0};
  function sway(s){
    s.uniforms.crowfootTime=time;
    s.vertexShader='uniform float crowfootTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float distal=dot(position.xz,position.xz),phase=dot(instanceMatrix[3].xz,vec2(.42,.91));
      transformed.x+=distal*.032*sin(crowfootTime*.91+phase);
      transformed.y+=distal*.014*sin(crowfootTime*1.19+phase*.57);`);
  }
  function parts(s){
    s.uniforms.crowfootLate=season;
    s.vertexShader='attribute vec3 organTissue;varying vec3 aquaticOrgan;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\naquaticOrgan=organTissue;');
    s.fragmentShader='varying vec3 aquaticOrgan;uniform float crowfootLate;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(crowfootLate>.5 && aquaticOrgan.z>1.5)discard;');
  }
  surface.onBeforeCompile=s=>{
    sway(s);parts(s);s.uniforms.aquaticPlate={value:tissue};
    s.fragmentShader='uniform sampler2D aquaticPlate;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float tissueRough=0.;
      if(aquaticOrgan.z>.5){
        float organ=floor(aquaticOrgan.z-.5);vec2 at=(vec2(organ,0.)+.03125+.9375*vec2(aquaticOrgan.x,1.-aquaticOrgan.y))/vec2(2.,1.);
        vec3 scan=texture2D(aquaticPlate,at).rgb-.5;diffuseColor.rgb*=exp2(scan.r*1.43);tissueRough=scan.g;
      }
      float gray=dot(diffuseColor.rgb,vec3(.26,.63,.11));diffuseColor.rgb=mix(diffuseColor.rgb,gray*vec3(.99,.91,.59),crowfootLate*.48);`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+.20*tissueRough+.20*step(1.5,aquaticOrgan.z),.30,.87);');
  };
  depth.onBeforeCompile=s=>{sway(s);parts(s);};surface.addEventListener('dispose',()=>depth.dispose());
  far.onBeforeCompile=s=>{
    sway(s);s.uniforms.crowfootLate=season;
    s.fragmentShader='uniform float crowfootLate;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float white=step(.17,min(min(diffuseColor.r,diffuseColor.g),diffuseColor.b))*step(abs(diffuseColor.r-diffuseColor.g),.13);
      diffuseColor.a*=1.-crowfootLate*white;`);
  };
  surface.customProgramCacheKey=()=>'water-crowfoot-surface';depth.customProgramCacheKey=()=>'water-crowfoot-depth';far.customProgramCacheKey=()=>'water-crowfoot-distance';
  return {surface,depth,far,time,season};
}
export function waterCrowfoot(group,sites,channel,atlas){
  if(!sites.length)return {frame(){},update(){}};
  const patch=new THREE.Group();patch.name='개울의 수생 미나리아재비';group.add(patch);
  const skin=waterSkin(atlas),parts=[],roots=new Form(),baseColour='#627048';
  for(const s of sites){
    // The lowest joint follows the actual streambed. The upper joint stays
    // on the water surface even when neighbouring stems root at another depth.
    const root=point(s.x,channel.height(s.x,s.z)-.009,s.z);
    const top=point(s.x,s.y-.005-s.scale*.05,s.z);
    const mid=root.clone().lerp(top,.49);mid.x-=Math.min(.057,(top.y-root.y)*.26);
    roots.stem(root,mid,.0038,.0031,baseColour,4);roots.stem(mid,top,.0031,.0021,'#728250',4);
  }
  const stems=roots.mesh(new THREE.MeshLambertMaterial({vertexColors:true}),'개울물 속에 뿌리내린 줄기');stems.castShadow=false;patch.add(stems);
  for(let v=0;v<2;v++){
    const pick=sites.filter((_,n)=>n%2===v);if(!pick.length)continue;
    parts.push(plantedBatch(patch,pick,()=>specimen(1507+v*371),distant(),skin.surface,{
      name:'floating-brookweed',range:1.78,depth:skin.depth,farMaterial:skin.far,farDepth:null,farShadow:false}));
  }
  patch.userData.setCanopySeason=id=>{skin.season.value=id==='winter'?1:id==='autumn'?.83:0;};
  patch.userData.setSceneryLight=small=>{for(const p of parts)p.light(small);};
  return {frame(camera){for(const p of parts)p.frame(camera);},update(t,reduced){skin.time.value=reduced?0:t;}};
}

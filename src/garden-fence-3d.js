import {gardenText,paintGardenTexture} from './garden-lettering.js';
import * as THREE from 'three';
import {surfaceMap} from './surface-maps.js';
import {makeMaterial,point} from './model-form.js';
import {FenceForm,fenceSection,fenceSpan,gateFrame,swingLeaf,woods} from './model-garden-fence.js';
import {tidyName} from './personalization.js';

const styles=new Set(['rail','wattle','board','open']),gates=new Set(['plain','arbor','swing']);
function paintedFence(){
  const mat=makeMaterial(),u={fenceTime:{value:0},fenceWind:{value:0},fenceWet:{value:0},fenceLeaves:{value:new THREE.Color(1,1,1)}};
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,u,{
      railColour:{value:surfaceMap('oak')},railRelief:{value:surfaceMap('oak','surface')},
      railEnd:{value:surfaceMap('wood-end')},railEndRelief:{value:surfaceMap('wood-end','surface')}
    });
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
attribute vec4 fibre,boardUV;varying vec4 timberUv;varying vec2 timberFace;
uniform float fenceTime,fenceWind;uniform vec3 fenceLeaves;`)
      .replace('#include <color_vertex>',`#include <color_vertex>
vColor.rgb*=mix(vec3(1.),fenceLeaves,fibre.w);`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
timberUv=boardUV;timberFace=vec2(dot(fibre.xyz,fibre.xyz),normal.y);
transformed.x+=fibre.w*fenceWind*sin(fenceTime*1.66+position.z*.86+position.x*1.41);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
uniform sampler2D railColour,railRelief,railEnd,railEndRelief;
uniform float fenceWet;varying vec4 timberUv;varying vec2 timberFace;`)
      .replace('#include <color_fragment>',`#include <color_fragment>
bool timber=timberFace.x>.65;
bool endGrain=timberUv.z>=0.;
vec2 timberST=endGrain?timberUv.zw:timberUv.xy;
vec3 grainDetail=vec3(.5,.5,.82);
float rainfilm=fenceWet*(.22+.61*smoothstep(.12,.89,timberFace.y));
if(timber){
  vec3 scan=endGrain?texture2D(railEnd,timberST).rgb:texture2D(railColour,timberST).rgb;
  grainDetail=endGrain?texture2D(railEndRelief,timberST).rgb:texture2D(railRelief,timberST).rgb;
  vec3 exposure=endGrain?vec3(.47,.245,.087):vec3(.105,.079,.060);
  vec3 localColour=clamp(scan/exposure,vec3(.15),vec3(2.35));
  float brightness=dot(localColour,vec3(.25,.62,.13));
  diffuseColor.rgb*=mix(vec3(brightness),localColour,.45)*(.87+.13*grainDetail.b);
  if(endGrain)diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.18,1.07,.96),.73);
  diffuseColor.rgb*=1.-rainfilm*.29;
}`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
if(timber)roughnessFactor=mix(.63+.33*grainDetail.b,.48,rainfilm);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
if(timber){
  vec3 eyeX=dFdx(-vViewPosition),eyeY=dFdy(-vViewPosition);
  vec2 uvX=dFdx(timberST),uvY=dFdy(timberST);
  vec3 t=cross(eyeY,normal)*uvX.x+cross(normal,eyeX)*uvY.x;
  vec3 b=cross(eyeY,normal)*uvX.y+cross(normal,eyeX)*uvY.y;
  float inv=inversesqrt(max(1.e-12,max(dot(t,t),dot(b,b))));
  vec2 relief=(grainDetail.rg*2.-1.)*(endGrain?.38:.69);
  normal=normalize(normal+(t*relief.x+b*relief.y)*inv);
}`);
  };
  mat.customProgramCacheKey=()=>'garden-sawn-timber-v3';return {mat,u};
}

function labelLines(name){
  const chars=[...name];
  if(chars.length<=9)return [name];
  let cut=Math.ceil(chars.length/2);
  const space=chars.findIndex((ch,i)=>ch===' '&&Math.abs(i-cut)<=2);
  if(space>0)cut=space;
  return [chars.slice(0,cut).join('').trim(),chars.slice(cut).join('').trim()];
}
function labelTexture(lines){
  const doc=globalThis.document;if(!doc)return null;
  const canvas=doc.createElement('canvas');canvas.width=512;canvas.height=lines.length===1?126:210;
  const g=canvas.getContext('2d');if(!g)return null;
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
  paintGardenTexture(texture,()=>{
    g.fillStyle='#3c5043';g.fillRect(0,0,canvas.width,canvas.height);
    g.strokeStyle='#9f9b76';g.lineWidth=3;g.strokeRect(7,7,498,canvas.height-14);
    g.fillStyle='#f7ebce';g.textAlign='center';g.textBaseline='middle';
    g.font='700 82px '+gardenText;
    const widest=Math.max(...lines.map(line=>g.measureText(line).width));
    g.font='700 '+Math.min(82,Math.floor(82*458/Math.max(1,widest)))+'px '+gardenText;
    lines.forEach((text,i)=>g.fillText(text,256,canvas.height*(i+.52)/lines.length,458));
  });
  return texture;
}
function doubleFace(width,height,depth){
  const verts=[],uv=[],idx=[];
  for(const dir of [1,-1]){
    const k=verts.length/3,x=width*.5*dir,y=height*.5,z=dir*depth;
    verts.push(-x,-y,z,x,-y,z,x,y,z,-x,y,z);uv.push(0,0,1,0,1,1,0,1);idx.push(k,k+1,k+2,k,k+2,k+3);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function nameplate(name,mat,span,ground,region,gate,leftStyle){
  const lines=labelLines(name),boardWidth=Math.max(.62,Math.min(1.14,.22+.112*Math.max(...lines.map(line=>[...line].length))));
  const tall=lines.length===1?.212:.328,arbor=gate==='arbor',u=arbor?span.length/2:-boardWidth*.50-.022;
  const p=span.at(u,0);p.y=ground(p.x,p.z);const level=arbor?2.09:leftStyle==='board'?1.34:1.02;
  const f=new FenceForm(),tones=woods(region);
  if(!arbor&&leftStyle==='open'){
    f.woodBox(point(0,level*.5,0),point(.078,level+.12,.077),tones[1]);
  }else if(!arbor){
    for(const side of [-1,1])f.woodBox(point(side*boardWidth*.29,level-.175,.014),point(.043,.38,.055),tones[1]);
  }
  // Outside faces of the two transverse lintels carry matching plaques; a
  // northbound walker and a southbound walker can both read the full name.
  const depths=arbor?[-.267,.267]:[0],faceZ=arbor?.305:.038;
  for(const z of depths)f.woodBox(point(0,level,z),point(boardWidth,tall,.072),tones[4]);
  for(const s of [-1,1])for(const d of [-1,1])f.pin(point(s*(boardWidth*.5-.030),level,d*(faceZ+.007)),.012,'#bead83');
  const group=new THREE.Group();group.name='정원 이름 문패';group.userData.fenceSelection='gate';group.position.copy(p);group.rotation.y=span.angle;
  const backing=f.result(mat,'문패 나무틀');backing.userData.fenceSelection='gate';group.add(backing);
  const texture=labelTexture(lines),ink=new THREE.MeshStandardMaterial({map:texture,color:texture?'#fffdf5':'#485a48',roughness:.86,polygonOffset:true,polygonOffsetFactor:-1});
  const face=new THREE.Mesh(doubleFace(boardWidth-.036,tall-.033,faceZ),ink);face.position.y=level;
  face.name='양쪽에서 읽는 정원 이름';face.userData.fenceSelection='gate';group.add(face);
  return {group,dispose(){group.removeFromParent();backing.geometry.dispose();face.geometry.dispose();ink.dispose();texture?.dispose();}};
}

export function createGardenFence(parent,region,lines,ground,seed=4261){
  const root=new THREE.Group();root.name='정원 울타리';parent.add(root);
  const a=lines[0].at(-1),b=lines[1][0],entrance=fenceSpan(a,b),mid=entrance.at(entrance.length/2,0);
  const {mat,u}=paintedFence(),reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
  const weatherTints={spring:[1.02,1.045,.95],summer:[1,1,1],autumn:[1.15,.95,.76],winter:[.83,.95,1.03]};
  let fixed=null,leaves=[],plaque=null,key='',nameKey='',season='',open=false,turn=0,initial=true,dead=false;
  function clearParts(){
    if(fixed){fixed.removeFromParent();fixed.geometry.dispose();fixed=null;}
    for(const leaf of leaves){leaf.removeFromParent();leaf.geometry.dispose();}
    leaves=[];
  }
  function sync(design={},name=''){
    if(dead)return;
    const sides=lines.map((_,i)=>styles.has(design?.sides?.[i])?design.sides[i]:'rail');
    const gate=gates.has(design?.gate)?design.gate:'plain',next=sides.join('/')+'/'+gate;
    if(key!==next){
      const previousGate=key.split('/').at(-1);
      clearParts();key=next;
      const f=new FenceForm(),range=[];
      for(let i=0;i<lines.length;i++){
        fenceSection(f,lines[i],sides[i],ground,region,(Number(seed)||0)+137*i,gate==='plain'?[]:[a,b]);
        range.push(f.indices.length/3);
      }
      gateFrame(f,entrance,ground,region,gate,(Number(seed)||0)+969);
      fixed=f.result(mat,'울타리와 대문 골조');
      if(fixed){
        const count=fixed.geometry.index.count/3;
        fixed.userData.fenceSelectionForFace=face=>{
          if(!Number.isInteger(face)||face<0||face>=count)return null;
          const i=range.findIndex(limit=>face<limit);return i===-1?'gate':i;
        };
        root.add(fixed);
      }
      if(gate==='swing'){
        for(const dir of [1,-1]){
          const leaf=swingLeaf(mat,entrance.length*.5-.131,dir,region),p=entrance.at(dir===1?.083:entrance.length-.083,0);
          leaf.position.set(p.x,ground(p.x,p.z),p.z);
          leaf.rotation.y=entrance.angle+dir*turn*1.452;
          leaf.userData.fenceSelection='gate';root.add(leaf);leaves.push(leaf);
        }
        if(previousGate!==gate)initial=true;
      }else{turn=0;open=false;initial=true;}
    }
    const clean=tidyName(name),newLabel=clean?clean+'/'+gate+'/'+sides[0]:'';
    if(nameKey!==newLabel){
      plaque?.dispose();plaque=null;nameKey=newLabel;
      if(clean){plaque=nameplate(clean,mat,entrance,ground,region,gate,sides[0]);root.add(plaque.group);}
    }
  }
  function update(dt,time,player,conditions={}){
    if(dead)return;
    const valid=Number.isFinite(player?.x)&&Number.isFinite(player?.z);
    u.fenceTime.value=reduced?0:time||0;
    u.fenceWind.value=reduced?0:conditions.weatherId==='rain'?.014:conditions.weatherId==='mist'?.003:.007;
    u.fenceWet.value=conditions.weatherId==='rain'?.90:conditions.wetness??0;
    const s=conditions.seasonId??'summer';
    if(season!==s){u.fenceLeaves.value.setRGB(...(weatherTints[s]??weatherTints.summer));season=s;}
    if(leaves.length!==2||!valid)return;
    const dx=player.x-mid.x,dz=player.z-mid.z;
    const beside=Math.max(0,Math.abs(dx*entrance.dx+dz*entrance.dz)-entrance.length/2+.08);
    const normal=-dx*entrance.dz+dz*entrance.dx,distance=Math.hypot(beside,normal);
    if(distance<3.6)open=true;else if(distance>4.45)open=false;
    const goal=open?1:0;
    const current=initial||reduced?goal:THREE.MathUtils.damp(turn,goal,open?6.8:3.5,Math.max(0,dt||0));
    initial=false;
    if(Math.abs(current-turn)<.000005&&turn===goal)return;
    turn=Math.abs(current-goal)<.001?goal:current;
    leaves[0].rotation.y=entrance.angle+turn*1.452;leaves[1].rotation.y=entrance.angle-turn*1.452;
  }
  return {sync,update,dispose(){if(dead)return;dead=true;clearParts();plaque?.dispose();mat.dispose();root.removeFromParent();}};
}

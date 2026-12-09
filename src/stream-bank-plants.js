import * as THREE from 'three';
import {TissueForm,indexGrid} from './tissue-form.js';
import {gridNormals} from './botanical-detail.js';
import {point,randomSource} from './model-form.js';
import {landscapeAtlas} from './landscape-atlas.js';
import {plantedBatch} from './habitat-plant-batch.js';
import {pressedGrassGLSL} from './grass-pressure.js';

const plate=landscapeAtlas(new URL('./art/stream-bank-tissues.webp',import.meta.url),'골풀 줄기, 사초 잎과 이삭, 물가 물칭개류 잎과 꽃',4);
const u=point(0,1,0),xAxis=point(1,0,0),tau=Math.PI*2,ink=new THREE.Color();
function tube(f,points,radii,colour,slot,sides=5){
  const first=f.positions.length/3,uv=[],last=points.length-1;
  for(let j=0;j<=last;j++){
    const axis=points[Math.min(last,j+1)].clone().sub(points[Math.max(0,j-1)]).normalize();
    const cross=axis.clone().cross(Math.abs(axis.y)>.93?xAxis:u).normalize(),other=axis.clone().cross(cross);
    for(let k=0;k<=sides;k++){
      const a=k*tau/sides,n=cross.clone().multiplyScalar(Math.cos(a)).addScaledVector(other,Math.sin(a)),at=points[j].clone().addScaledVector(n,radii[j]);
      f.positions.push(...at.toArray());f.normals.push(...n.toArray());ink.set(colour);
      const light=.75+.25*j/last;f.colors.push(ink.r*light,ink.g*light,ink.b*light);uv.push(k/sides,j/last);
    }
  }
  indexGrid(f,first,last,sides+1);if(slot>=0)f.tissue(first,slot,uv);
}
function foldedBlade(f,base,angle,length,width,height,tip,slot,colour,kind){
  const arrow=point(Math.cos(angle),0,Math.sin(angle)),across=point(-arrow.z,0,arrow.x),first=f.positions.length/3;
  const long=kind==='sedge',petal=kind==='petal',rows=long?9:petal?4:7,cols=long?3:5,uv=[];
  for(let j=0;j<=rows;j++){
    const t=j/rows,envelope=long?(.095+.90*(1-t**2.2))*(1-.92*t**5):.038+.96*Math.sin(Math.PI*t)**(petal?.62:.72);
    const b=base.clone().addScaledVector(arrow,length*(long?t**1.6:t));b.y+=height*t+tip*(long?Math.sin(t*Math.PI*.93)-.57*t*t:Math.sin(t*Math.PI));
    for(let k=0;k<cols;k++){
      const s=2*k/(cols-1)-1,cv=b.clone().addScaledVector(across,width*s*envelope);
      cv.y+=width*envelope*(long?.55*Math.abs(s):-.32*Math.abs(s))+.13*width*envelope*s*Math.sin(6*t+angle);
      f.positions.push(...cv.toArray());ink.set(colour);const light=.84+.16*t+(s===0?.055:0.);
      f.colors.push(ink.r*light,ink.g*light,ink.b*light);uv.push(.5+.47*s,t);
    }
  }
  gridNormals(f,first,rows,cols);indexGrid(f,first,rows,cols);f.tissue(first,slot,uv);
}
function rush(f,r){
  for(let i=0;i<28;i++){
    const a=i*2.399+.29*r(),rad=Math.sqrt((i+.3)/28)*(.08+.075*r()),height=.54+.42*r(),lean=.045+.27*r(),root=point(rad*Math.cos(a),-.018,rad*Math.sin(a));
    const dir=point(Math.cos(a+.33),0,Math.sin(a+.33)),mid=root.clone().addScaledVector(dir,lean*.34).addScaledVector(u,height*.55),tip=root.clone().addScaledVector(dir,lean).addScaledVector(u,height);
    const radius=.0031+.0018*r(),basal=root.clone().lerp(mid,.19);
    tube(f,[root,basal],[radius*1.44,radius*1.13],i%3?'#827355':'#997e55',0);
    tube(f,[basal,mid,mid.clone().lerp(tip,.63),tip],[radius,radius*.88,radius*.55,.0007],i%3?'#778756':'#5c774f',0);
    if(i%4!==1)continue;
    const node=mid.clone().lerp(tip,.31+.18*r()),az=a+.85;
    for(let k=0;k<5;k++){
      const b=az+k*.84,len=.028+.039*r(),end=node.clone().add(point(Math.cos(b)*len,.017+.022*r(),Math.sin(b)*len));
      f.stem(node,end,.0018,.0009,'#8e8157',4);
      for(let j=0;j<3;j++){
        const theta=b+j*2.399,seed=end.clone().add(point(.0048*Math.cos(theta),.0046*j,.0048*Math.sin(theta)));
        tube(f,[seed,seed.clone().addScaledVector(u,.0056),seed.clone().addScaledVector(u,.013)],[.0028,.0048,.0008],j%2?'#846247':'#936e4d',5,5);
      }
    }
  }
}
function sedge(f,r){
  for(let i=0;i<21;i++){
    const a=i*2.399+.28*r(),rad=.022+.071*r(),root=point(rad*Math.cos(a),-.008,rad*Math.sin(a)),L=.26+.33*r();
    foldedBlade(f,root,a,L,.009+.007*r(),.19+.23*r(),.28+.22*r(),1,i%4===0?'#718254':i%2?'#698751':'#537747','sedge');
  }
  for(let i=0;i<3;i++){
    const a=i*2.4+r()*.52,dir=point(Math.cos(a),0,Math.sin(a)),root=point(0,-.008,0);
    const bend=root.clone().addScaledVector(dir,.105).addScaledVector(u,.64+.11*r()),tip=bend.clone().addScaledVector(dir,.30+.12*r());tip.y-=.055+.072*r();
    tube(f,[root,bend.clone().multiplyScalar(.57),bend,tip],[.007,.006,.004,.002],i%2?'#83915b':'#788856',1,3);
    for(let j=0;j<3;j++){
      const at=bend.clone().lerp(tip,.19+j*.34),spread=.009+.016*r(),top=at.clone().addScaledVector(dir,spread);top.y-=.032;
      const low=top.clone().addScaledVector(dir,spread*.6);low.y-=.107+.050*r();
      f.stem(at,top,.0018,.0015,'#969165',4);
      const path=[],radii=[];
      for(let n=0;n<=11;n++){const t=n/11,p=top.clone().lerp(low,t);p.x+=.008*Math.sin(t*Math.PI);path.push(p);radii.push((.0035+.0074*Math.sin(t*Math.PI)**.46)*(n%2?.83:1.13));}
      tube(f,path,radii,j===2?'#aa9e65':'#958558',4,7);
    }
  }
}
function speedwell(f,r){
  for(let i=0;i<5;i++){
    const a=i*2.4+.3*r(),dir=point(Math.cos(a),0,Math.sin(a)),base=point(0,-.008,0),bend=dir.clone().multiplyScalar(.26+.17*r());bend.y=.085;
    const tip=bend.clone().addScaledVector(dir,.135+.095*r()).addScaledVector(u,.45+.28*r());tube(f,[base,bend,tip],[.033,.031,.013],'#7b8564',2,7);
    for(let j=0;j<4;j++){
      const t=.12+j*.20,at=bend.clone().lerp(tip,t),az=a+(j%2?1.1:.05);
      for(const hand of [-1,1]){
        const b=az+(hand<0?Math.PI:0)+.10*(r()-.5),l=.26-.034*j+.033*r();
        foldedBlade(f,at,b,l,l*.39,l*(.13+.17*r()),l*.17,2,hand<0?'#6f9666':'#68905c','leaf');
      }
    }
    if(i%2)continue;
    const node=bend.clone().lerp(tip,.68),axis=node.clone().addScaledVector(dir,.195).addScaledVector(u,.36+.09*r());
    f.stem(node,axis,.012,.004,'#789469',5);
    for(let k=0;k<4;k++){
      const at=node.clone().lerp(axis,.41+k*.15),b=a+k*2.4,end=at.clone().add(point(.059*Math.cos(b),.033,.059*Math.sin(b)));
      f.stem(at,end,.0055,.0035,'#92a279',4);
      for(let j=0;j<4;j++){
        const q=b+j*Math.PI*.5,L=j===3?.045:.063;
        foldedBlade(f,end,q,L,L*.47,L*.20,.008,3,j%2?'#9da5c7':'#858db7','petal');
      }
      f.rock(end.clone().addScaledVector(u,.006),point(.014,.010,.014),'#e7e7c9');
    }
  }
}
function specimen(kind,seed){const f=new TissueForm(),r=randomSource(seed);[rush,sedge,speedwell][kind](f,r);return f.geometry();}
function distantForm(kind,seed){
  const p=[],uv=[],idx=[],color=[],n=[],r=randomSource(seed),left=(kind%2)*.5,top=(1-Math.floor(kind/2))*.5,span=[.43,.43,.72][kind];
  for(let i=0;i<2;i++){
    const yaw=i*1.73+r()*.13,dx=Math.cos(yaw),dz=Math.sin(yaw),start=p.length/3,short=i?.83:1;
    for(const height of [0,.48,1])for(const s of [-1,0,1]){
      const w=span*s*(i?.87:1),fold=(1-Math.abs(s))*.07;
      p.push(dx*w-dz*(fold+.08*height),height*short,dz*w+dx*(fold+.08*height));
      n.push(dx*s*.21,.94,dz*s*.21);uv.push(left+.007+.486*(s+.999)/2,top+.007+.486*height);
      color.push(.67+.20*height,.74+.18*height,.61+.19*height);
    }
    indexGrid({indices:idx},start,2,3);
  }
  const g=new THREE.BufferGeometry();for(const [name,values,size] of [['position',p,3],['normal',n,3],['color',color,3],['uv',uv,2]])g.setAttribute(name,new THREE.Float32BufferAttribute(values,size));
  g.setIndex(idx);g.computeBoundingSphere();return g;
}

const names=['골풀 줄기와 열매','늘어진사초 잎과 이삭','물칭개류 포기'];
function surfaces(overview,pressure){
  const map=plate();map.colorSpace=THREE.NoColorSpace;
  const near=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.80});
  const far=new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true,map:overview,alphaTest:.34});
  const depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});
  const motion={value:new THREE.Vector2()},season={value:0},wet={value:0};
  function bend(shader){
    Object.assign(shader.uniforms,{bankMotion:motion},pressure.uniforms);
    shader.vertexShader='uniform vec2 bankMotion;\n'+pressedGrassGLSL+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec2 here=instanceMatrix[3].xz;
      float h=clamp(position.y,0.,1.1),phase=dot(here,vec2(.46,1.02));
      vec2 sway=vec2(.052,.021)*(sin(phase+bankMotion.x*1.4)+.32*sin(phase*.75-bankMotion.x*1.97))*bankMotion.y;
      vec3 stepBend=grassImpression(here);vec2 axisX=normalize(instanceMatrix[0].xz),axisZ=normalize(instanceMatrix[2].xz);
      vec2 lean=sway+stepBend.xy*.33;
      transformed.xz+=h*h*vec2(dot(lean,axisX),dot(lean,axisZ));transformed.y-=h*h*stepBend.z*.44;`);
  }
  function organVisibility(shader){
    Object.assign(shader.uniforms,{bankSeason:season});
    shader.vertexShader='attribute vec3 organTissue;varying vec3 bankTissue;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbankTissue=organTissue;');
    shader.fragmentShader='varying vec3 bankTissue;uniform float bankSeason;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      if(bankTissue.z>3.5&&bankTissue.z<4.5&&bankSeason>.3)discard;`);
  }
  depth.onBeforeCompile=shader=>{bend(shader);organVisibility(shader);};depth.customProgramCacheKey=()=>'stream-bank-shadow';
  near.addEventListener('dispose',()=>depth.dispose());
  const senescence=`float gray=dot(diffuseColor.rgb,vec3(.27,.62,.11));
    diffuseColor.rgb=mix(diffuseColor.rgb,gray*vec3(1.25,1.00,.65),bankSeason);diffuseColor.rgb*=1.-bankWet*.14;`;
  near.onBeforeCompile=shader=>{
    bend(shader);organVisibility(shader);Object.assign(shader.uniforms,{bankSurface:{value:map},bankWet:wet});
    shader.fragmentShader='uniform sampler2D bankSurface;uniform float bankWet;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float slot=floor(bankTissue.z-.5),micro=0.,relief=0.;
      if(slot>=0.){
        vec2 tile=vec2(mod(slot,3.),1.-floor(slot/3.));
        vec3 scan=texture2D(bankSurface,(tile+.03125+.9375*vec2(bankTissue.x,1.-bankTissue.y))/vec2(3.,2.)).rgb-.5;
        micro=scan.g;relief=scan.r;diffuseColor.rgb*=exp2(scan.r*1.52)*vec3(1.+.28*scan.b,1.-.11*scan.b,1.-.14*scan.b);
      }
      ${senescence}`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+micro*.18-bankWet*.20,.40,.98);`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),rx=cross(sy,normal),ry=cross(normal,sx);
      float area=dot(sx,rx);
      normal=normalize(max(abs(area),.000000001)*normal-sign(area)*.00064*(dFdx(relief)*rx+dFdy(relief)*ry));`);
  };
  near.customProgramCacheKey=()=>'stream-bank-organs';
  far.onBeforeCompile=shader=>{
    bend(shader);Object.assign(shader.uniforms,{bankSeason:season,bankWet:wet});
    shader.fragmentShader='uniform float bankSeason,bankWet;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      if(bankSeason>.3&&vMapUv.x<.5&&vMapUv.y<.5&&diffuseColor.b>diffuseColor.g*1.03)discard;
      `+senescence);
  };
  far.customProgramCacheKey=()=>'stream-bank-distance';
  return {near,far,depth,motion,wet,season};
}

// Every root uses its own spot on the bank. A root one blade's length from its
// neighbour can already be below the waterline on the tightly cut river bend.
export function placeBankClump(plants,x,z,scale,r,ground){
  const count=5+Math.floor(r()*6);
  for(let i=0;i<count;i++){
    const angle=tau*r(),length=scale*(.55+r()*.63);
    if(i!==0&&i!==3&&i!==6)continue;
    const px=i?x+Math.cos(angle)*scale*.25:x,pz=i?z+Math.sin(angle)*scale*.25:z;
    const kind=i===0?(Math.sin(x*.77+z*.43)>.07?0:1):i===6?2:1;
    const height=length*(i===0?.96:i===3?.63:.26),width=length*(i===0?.43:i===3?.28:.21);
    plants.tuft(px,ground(px,pz)+.003,pz,height,width,angle,kind);
  }
}
export function bankPlants(overview,pressure){
  const sites=[[],[],[]];
  return {
    tuft(x,y,z,h,w,angle,kind){sites[kind].push({x,y,z,scale:h,width:w/[.43,.43,.72][kind],angle});},
    finish(parent,stones=[]){
      const group=new THREE.Group(),parts=[],surface=surfaces(overview,pressure);
      group.name='개울 둑 식생';parent.add(group);
      function clearOfStone(p){
        return !stones.some(s=>{
          const dx=p.x-s.x,dz=p.z-s.z;
          if(Math.abs(dx)>s.r+.12||Math.abs(dz)>s.r+.12||p.y>s.y+s.h)return false;
          const c=Math.cos(s.yaw??0),v=Math.sin(s.yaw??0);
          const distance=((dx*c-dz*v)/s.r)**2+((dx*v+dz*c)/(s.rz??s.r))**2;
          return distance<.80&&p.y<s.y+s.h*Math.sqrt(1-distance);
        });
      }
      for(let k=0;k<sites.length;k++){
        const open=sites[k].filter(clearOfStone);
        for(let v=0;v<2;v++){
          const places=open.filter((_,i)=>i%2===v);if(!places.length)continue;
          const seed=601+137*k+v*353;
          parts.push(plantedBatch(group,places,()=>specimen(k,seed),distantForm(k,seed),surface.near,{
            name:names[k],range:[2.9,2.7,1.65][k],depth:surface.depth,farMaterial:surface.far,farDepth:null,farShadow:false}));
        }
      }
      group.userData.setCanopySeason=id=>{surface.season.value=id==='winter'?.88:id==='autumn'?.36:0;};
      group.userData.setSceneryLight=small=>{for(const p of parts)p.light(small);};
      return {
        frame(camera){for(const part of parts)part.frame(camera);},
        wind(t,weather,reduced){surface.motion.value.set(t,reduced?0:weather==='rain'?1.38:weather==='snow'?.53:1);surface.wet.value=weather==='rain'?1:0;},
      };
    },
  };
}

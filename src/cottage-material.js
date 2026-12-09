import * as THREE from 'three';
import {makeMaterial} from './model-form.js';
import {surfaceMap} from './surface-maps.js';

export function cottageMaterial(palette){
  const m=makeMaterial();
  m.name='실내의 참나무·회벽·직물';m.userData.roomPalette=palette;
  m.defaultAttributeValues={roomSurface:[0,0,0]};
  m.onBeforeCompile=shader=>{
    for(const [k,id] of [['Oak','oak'],['Wood','wood'],['Plaster',palette.mineral??'plaster'],['Linen','linen']]){
      shader.uniforms['room'+k]={value:surfaceMap(id)};
      shader.uniforms['relief'+k]={value:surfaceMap(id,'surface')};
    }
    shader.vertexShader='attribute vec3 roomSurface; varying vec3 roomSample;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nroomSample=roomSurface;');
    shader.fragmentShader=`varying vec3 roomSample;
      uniform sampler2D roomOak,roomWood,roomPlaster,roomLinen,reliefOak,reliefWood,reliefPlaster,reliefLinen;
    `+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float surfaceKind=roomSample.z;vec3 grain=vec3(1.),relief=vec3(.5,.5,.8);
      if(surfaceKind>.5&&surfaceKind<4.5){
        float mid=1.,strength=.72;
        if(surfaceKind<1.5){grain=texture2D(roomWood,roomSample.xy).rgb;relief=texture2D(reliefWood,roomSample.xy).rgb;mid=.168;}
        else if(surfaceKind<2.5){grain=texture2D(roomPlaster,roomSample.xy).rgb;relief=texture2D(reliefPlaster,roomSample.xy).rgb;mid=.34;strength=.49;}
        else if(surfaceKind<3.5){grain=texture2D(roomLinen,roomSample.xy).rgb;relief=texture2D(reliefLinen,roomSample.xy).rgb;mid=.367;strength=.70;}
        else{grain=texture2D(roomOak,roomSample.xy).rgb;relief=texture2D(reliefOak,roomSample.xy).rgb;mid=.071;strength=.82;}
        float lum=dot(grain,vec3(.25,.61,.14));
        diffuseColor.rgb*=mix(1.,clamp(lum/mid,.31,2.18),strength);
      }`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      if(surfaceKind>.5&&surfaceKind<4.5)roughnessFactor=mix(roughnessFactor,.46+relief.b*.52,.74);
      if(surfaceKind>=4.5)roughnessFactor=surfaceKind<5.5?.46:.39;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      if(surfaceKind>=4.5)metalnessFactor=surfaceKind<5.5?.67:.28;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      if(surfaceKind>.5&&surfaceKind<4.5){
        vec3 dp0=dFdx(-vViewPosition),dp1=dFdy(-vViewPosition);
        vec2 a=dFdx(roomSample.xy),b=dFdy(roomSample.xy);
        vec3 v0=cross(dp1,normal),v1=cross(normal,dp0);
        vec3 t=v0*a.x+v1*b.x,s=v0*a.y+v1*b.y;
        float scale=inversesqrt(max(1.e-12,max(dot(t,t),dot(s,s))));
        vec2 xy=(relief.rg*2.-1.)*(surfaceKind<1.5?.43:surfaceKind<2.5?.28:.50);
        normal=normalize(normal+(xy.x*t+xy.y*s)*scale);
      }`);
  };
  m.customProgramCacheKey=()=>'cottage-surfaces-1';
  return m;
}

const point=new THREE.Vector3(),normal=new THREE.Vector3(),along=new THREE.Vector3(),cross=new THREE.Vector3();
function surfaceKind(shape,args,p,name){
  const c=shape==='stem'?args[4]:shape==='tri'?args[3]:shape==='leaf'?args[7]:args[6];
  if(p.finishes&&typeof c==='string'&&Object.hasOwn(p.finishes,c))return p.finishes[c];
  if(c===p.wall)return 2;
  if(name==='Oak floor and woven rug'&&shape==='box'&&args[1]<0)return 4;
  if(c===p.wood||c===p.dark||c===p.lower||c===p.floor)return 1;
  if(c===p.linen||c===p.accent&&name.includes('doormat'))return 3;
  if(c===p.accent&&name.includes('door'))return 1;
  return 0;
}
export function dressRoomParts(form,brush,material,name){
  const values=[],p=material.userData.roomPalette;
  const brushes={};
  for(const [shape,draw] of Object.entries(brush)){
    brushes[shape]=(...args)=>{
      const start=form.positions.length,type=surfaceKind(shape,args,p,name);
      draw(...args);
      along.set(1,0,0);
      if(shape==='stem')along.fromArray(args[1]).sub(point.fromArray(args[0])).normalize();
      else if(shape==='box'||shape==='round'){
        const [w,h,d]=args.slice(3,6);if(h>w&&h>d)along.set(0,1,0);else if(d>w)along.set(0,0,1);
        if(args[7])along.applyEuler(new THREE.Euler(...args[7]));
      }
      const offset=((start%29)*.039)%1,grain=type===4?.38:type===3?2.8:type===2?.58:.54;
      for(let i=start;i<form.positions.length;i+=3){
        if(!type){values.push(0,0,0);continue;}
        point.fromArray(form.positions,i);normal.fromArray(form.normals,i);
        cross.crossVectors(normal,along);
        if(cross.lengthSq()<.05){values.push(point.x*.65+offset,(Math.abs(normal.y)>.7?point.z:point.y)*.65+offset,type);continue;}
        cross.normalize();
        values.push(point.dot(along)*grain+offset,point.dot(cross)*grain+offset*.49,type);
      }
    };
  }
  return {brush:brushes,finish(mesh){mesh.geometry.setAttribute('roomSurface',new THREE.Float32BufferAttribute(values,3));}};
}

import * as THREE from 'three';
import {coastLanding} from './coastal-landing.js';
import {createValleyBirds} from './valley-birds.js';
import {highlandRuins} from './highland-ruins.js';
import { TAU, pick } from './world-geometry.js';
import { BRIDGE_X, DOCK, riverZ, terrainHeight } from './world-terrain.js';

const LOGS=['#786049','#8e7655','#ad8d63'];
function bench(s,x,z,region,angle) {
  s.frame(x,terrainHeight(region,x,z),z,angle,()=>{
    for(const side of [-1,1]) {
      for(const face of [-1,1]) s.part('box',side*.60,.22,face*.20,.11,.44,.10,LOGS[0],0,0,side*.07);
      s.part('box',side*.60,.70,-.22,.10,.76,.11,LOGS[0],-.05);
    }
    for(let i=0;i<3;i++) s.part('box',0,.47,.17-i*.16,1.65,.11,.15,LOGS[1+i%2]);
    for(let i=0;i<2;i++) s.part('box',0,.86+i*.22,-.24,1.68,.16,.09,LOGS[2],-.05);
  });
}
function addApiary(s,region,r) {
  const x=-.8,z=-17;
  for(let hive=0;hive<3;hive++){
    const xx=x+hive*1.41,zz=z+Math.sin(hive)*.80,y=terrainHeight(region,xx,zz);
    s.frame(xx,y,zz,.40-hive*.10,()=>{
      for(const side of [-1,1]) for(const face of [-1,1]) s.part('box',side*.27,.19,face*.24,.13,.36,.12,LOGS[0]);
      for(let k=0;k<3;k++){
        const c=pick(['#c69e61','#cbb574','#d5b477','#c8a76b'],r);
        s.part('box',0,.41+k*.22,0,.78,.21,.69,c);
        s.part('box',0,.44+k*.22,.348,.19,.034,.03,'#86734c');
      }
      s.part('box',0,1.00,0,.91,.10,.80,'#788675');
      s.part('box',0,.34,.41,.49,.065,.22,LOGS[1]);
    });
  }
  bench(s,-3.1,-16,region,1.28);
  return {id:'apiary',x:x+.23,z:z+1.65};
}
function addTideLanding(s,region,r) {
  const {x,z}=DOCK,update=coastLanding(s.group,r);
  bench(s,9.48,-14.74,region,.11);
  return {id:'tideLanding',x:x+.75,z:z+3.85,update};
}
export function addLandmarks(s,region,p,r){
  const special=region==='meadow'?addApiary(s,region,r):region==='coast'?addTideLanding(s,region,r):highlandRuins(s,r);
  return [{id:'cottage',x:-8.27,z:-2.10},{id:'bridge',x:BRIDGE_X,z:riverZ(BRIDGE_X)},special];
}

export function addAtmosphere(group,region,r) {
  const glows=new THREE.BufferGeometry(), n=region==='highland'?25:45;
  const pos=new Float32Array(n*3), bases=[];
  for(let i=0;i<n;i++) {
    const x=(r()-.5)*29,z=(r()-.5)*28;
    bases.push([x,Math.max(0,terrainHeight(region,x,z))+.62+r()*1.84,z,r()*TAU,.10+r()*.19]);
  }
  glows.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
  const material=new THREE.PointsMaterial({color:region==='coast'?'#e7dcc5':'#d8cdb0',size:.009,transparent:true,opacity:.52,depthWrite:false});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying float dustDistance;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\ndustDistance=-mvPosition.z;');
    shader.fragmentShader='varying float dustDistance;\n'+shader.fragmentShader.replace('#include <map_particle_fragment>',`#include <map_particle_fragment>
      float radial=length(gl_PointCoord*2.-1.);
      float weight=(1.-smoothstep(.06,1.,radial))*smoothstep(.40,1.55,dustDistance);
      diffuseColor.a*=weight;
      if(diffuseColor.a<.01)discard;`);
  };
  const particles=new THREE.Points(glows,material);particles.name='바람에 날리는 씨솜';particles.frustumCulled=false;
  group.add(particles);

  const birds=createValleyBirds(group,region,r);
  return (time,conditions)=>{
    const daylight=conditions?.daylight??1;
    particles.visible=daylight>.08&&conditions?.weatherId!=='rain'&&conditions?.weatherId!=='snow'&&conditions?.seasonId!=='winter';
    material.opacity=daylight*(conditions?.weatherId==='mist'?.24:.54);
    for(let i=0;particles.visible&&i<n;i++) {
      const [x,y,z,a,speed]=bases[i],t=time*speed+a;
      pos[3*i]=x+.28*Math.sin(t);pos[3*i+1]=y+.22*Math.sin(t*1.41);pos[3*i+2]=z+.21*Math.cos(t*.78);
    }
    if(particles.visible)glows.attributes.position.needsUpdate=true;
    birds(time);
  };
}


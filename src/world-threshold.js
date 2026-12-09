import * as THREE from 'three';
import {gardenSunrise} from './sky-orbit.js';
import {bronzeRing} from './armillary-dial.js';
import {ruinLanterns} from './ruin-lanterns.js';
import {seeded} from './world-geometry.js';
import {terrainHeight} from './world-terrain.js';

const TAU=Math.PI*2;
const GATE={x:-1.5,z:-18.7,yaw:.43,center:1.63,radius:1.56,depth:-1.26};
const transmission={clear:1,cloudy:.44,mist:.56,rain:.075,snow:.10};
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};

// The sun is still low just after sunrise and just before sunset. The aged
// metal stays present outside those hours, including during poor weather.
export function thresholdSun(conditions={}){
  const hour=(conditions.hour??12)+(conditions.minute??0)/60;
  const dawn=gardenSunrise[conditions.seasonId]??gardenSunrise.spring,dusk=24-dawn;
  const morning=(1-smooth(.25,1.95,Math.abs(hour-(dawn+.38))))*smooth(dawn-.42,dawn+.08,hour);
  const evening=(1-smooth(.28,2.05,Math.abs(hour-(dusk-.21))))*(1-smooth(dusk+.16,dusk+.92,hour));
  return Math.max(morning,evening)*(transmission[conditions.weatherId]??.70);
}
function reflectedEdge(){
  const pos=[],across=[],ids=[];
  for(let i=0;i<=86;i++){
    const a=(-.399+i/86*1.798)*Math.PI,c=Math.cos(a),s=Math.sin(a);
    for(const side of [-1,1]){
      const r=GATE.radius+side*.132;
      pos.push(c*r,GATE.center+s*r,GATE.depth+.035);across.push(side);
    }
    if(i<86){const n=i*2;ids.push(n,n+1,n+2,n+2,n+1,n+3);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('sideValue',new THREE.Float32BufferAttribute(across,1));g.setIndex(ids);
  const material=new THREE.ShaderMaterial({uniforms:{strength:{value:0},incident:{value:1}},side:THREE.DoubleSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:'attribute float sideValue;varying float band;varying vec2 arc;void main(){band=sideValue;arc=normalize(vec2(position.x,position.y-1.63));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`varying float band;varying vec2 arc;uniform float strength,incident;void main(){
      float edge=exp(-10.*band*band)*(1.-smoothstep(.63,1.,abs(band)));
      float glint=.25+.75*smoothstep(-.6,.86,dot(arc,vec2(incident*.85,.48)));
      gl_FragColor=vec4(1.,.66,.22,edge*.21*strength*glint);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  material.forceSinglePass=true;const mesh=new THREE.Mesh(g,material);mesh.name='Low sun on the brass lip';return mesh;
}
function gateCoords(x,z){return [GATE.x+x*Math.cos(GATE.yaw)+z*Math.sin(GATE.yaw),GATE.z-x*Math.sin(GATE.yaw)+z*Math.cos(GATE.yaw)];}
const glades=[[-2.31,-15.05],[-6.91,-9.56],[3.45,-19.42]];
function pollen(region){
  const gate=region==='highland',rnd=seeded(gate?3691:5164),count=gate?30:39,g=new THREE.BufferGeometry(),positions=[],motion=[];
  for(let i=0;i<count;i++){
    let x,z;
    if(gate){[x,z]=gateCoords((i%2?-1:1)*(.84+rnd()*.68),-.28+rnd()*6.3);}
    else{const glade=glades[i%glades.length];x=glade[0]+(rnd()-.5)*2.8;z=glade[1]+(rnd()-.5)*3.4;}
    positions.push(x,terrainHeight(region,x,z)+.24+rnd()*(gate?.99:1.69),z);
    motion.push(rnd()*TAU,rnd(),.67+rnd()*.50);
  }
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('motion',new THREE.Float32BufferAttribute(motion,3));g.computeBoundingSphere();g.boundingSphere.radius+=.5;
  const material=new THREE.ShaderMaterial({uniforms:{t:{value:0},strength:{value:0}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`attribute vec3 motion;uniform float t;varying float life;void main(){
      float phase=t*(.27+motion.y*.18)+motion.x;
      vec3 here=position+vec3(sin(phase)*.15,sin(phase*.81+motion.x)*.19,cos(phase*.92)*.12);
      vec4 eye=modelViewMatrix*vec4(here,1.);
      gl_Position=projectionMatrix*eye;gl_PointSize=clamp(40.*motion.z/max(1.,-eye.z),1.2,5.1);
      life=.46+.44*(.5+.5*cos(phase*.68+motion.x));
    }`,
    fragmentShader:`uniform float strength;varying float life;void main(){
      float r=length(gl_PointCoord*2.-1.);float a=(1.-smoothstep(.08,1.,r))*strength*life;
      gl_FragColor=vec4(1.,.81,.45,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  const points=new THREE.Points(g,material);points.name=gate?'Seed dust beside the arch':'Pollen under the birches';
  return {points,count};
}
function dappledGround(){
  const pos=[],uv=[],ids=[],rnd=seeded(3792);
  for(let k=0;k<7;k++){
    const c=glades[k%3],cx=c[0]+(rnd()-.5)*1.94,cz=c[1]+(rnd()-.5)*2.18,a=-.52+rnd()*.19,b=.73+rnd()*.33,r=1.43+rnd()*.61;
    for(let j=0;j<=4;j++)for(let i=0;i<=4;i++){
      const u=i*.5-1,v=j*.5-1,x=cx+u*b*Math.cos(a)+v*r*Math.sin(a),z=cz-u*b*Math.sin(a)+v*r*Math.cos(a);
      pos.push(x,terrainHeight('meadow',x,z)+.050,z);uv.push(u,v);
      if(i<4&&j<4){const n=pos.length/3-1;ids.push(n,n+5,n+1,n+5,n+6,n+1);}
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('leafOffset',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ids);g.computeBoundingSphere();
  const mat=new THREE.ShaderMaterial({uniforms:{t:{value:0},strength:{value:0}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:'attribute vec2 leafOffset;varying vec2 leaf;void main(){leaf=leafOffset;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`varying vec2 leaf;uniform float t,strength;void main(){
      vec2 p=leaf+vec2(sin(t*.29)*.048,cos(t*.21)*.038);
      float edge=1.-smoothstep(.36,1.,length(p));
      float openings=.47+.22*sin(p.x*7.+p.y*5.)+.21*cos(p.y*9.-p.x*2.7);
      gl_FragColor=vec4(.98,.78,.38,.17*edge*openings*strength);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});const mesh=new THREE.Mesh(g,mat);mesh.name='Dappled sunlight on the woodland path';return mesh;
}
// Regular (non-instanced) meshes deliberately stay out of the scenery and
// walking collision indexes. The world owns their GPU resources.
export function gardenThreshold(parent,region){
  if(region!=='highland'&&region!=='meadow')return null;
  const root=new THREE.Group(),gate=region==='highland';root.name=gate?'Brass threshold garden':'Low woodland sunlight';parent.add(root);
  const {points,count}=pollen(region);root.add(points);
  let ring=null,edge=null,dapple=null,lamps=null,lowDetail=false;
  if(gate){
    const gateGroup=new THREE.Group();gateGroup.position.set(GATE.x,terrainHeight(region,GATE.x,GATE.z),GATE.z);gateGroup.rotation.y=GATE.yaw;
    lamps=ruinLanterns(root,(x,z)=>{const [xx,zz]=gateCoords(x,z);return {x:xx,z:zz};});
    ring=bronzeRing(GATE);edge=reflectedEdge();gateGroup.add(ring,edge);root.add(gateGroup);
  }else{dapple=dappledGround();root.add(dapple);}
  root.userData.setSceneryLight=on=>{
    lowDetail=on;points.geometry.setDrawRange(0,on?Math.ceil(count*.43):count);
  };
  const steady=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  let oldSun=-1;
  function update(t,conditions){
    const sun=thresholdSun(conditions);lamps?.(t,conditions);
    if(ring){
      const direction=(conditions?.hour??12)<12?1:-1;
      ring.material.userData.incident.value=direction;edge.material.uniforms.incident.value=direction;
    }
    if(sun!==oldSun){
      oldSun=sun;points.visible=sun>.13;points.material.uniforms.strength.value=sun*.78;
      if(ring){ring.material.emissiveIntensity=.020+sun*1.04;edge.material.uniforms.strength.value=sun;edge.visible=sun>.055;}
      if(dapple){dapple.material.uniforms.strength.value=sun;dapple.visible=sun>.23;}
    }
    if(!steady&&points.visible)points.material.uniforms.t.value=lowDetail?Math.floor(t*8)/8:t;
    if(!steady&&dapple?.visible)dapple.material.uniforms.t.value=lowDetail?Math.floor(t*6)/6:t;
  }
  root.userData.setSceneryLight(false);update(0,{});return {object:root,update};
}

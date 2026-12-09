import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const v=(x,y,z)=>new THREE.Vector3(x,y,z);
const foot=v(.43,.35,-.72),head=v(.28,1.09,-.70);
const inlet=v(.291,1.034,-.70),lip=v(-.263,.962,-.65);
const speed=.39,down=.10,gravity=9.81;
const direction=lip.clone().sub(inlet);direction.y=0;direction.normalize();
const launch=lip.clone();launch.y-=.033;
const up=v(0,1,0),across=v(-direction.z,0,direction.x);
function flight(surface){
  return (Math.sqrt(down*down+2*gravity*(launch.y-surface))-down)/gravity;
}
export function spoutLanding(surface){
  const duration=flight(surface);return v(launch.x+speed*direction.x*duration,surface,launch.z+speed*direction.z*duration);
}
function culm(a,b,r,n,start=0,angle=Math.PI*2,inside=false){
  const axis=b.clone().sub(a),basis=v(-axis.z,0,axis.x).normalize(),vertical=basis.clone().cross(axis).normalize();
  const p=[],normal=[],colors=[],indexes=[];
  const tone=new THREE.Color();
  for(let i=0;i<=n;i++){
    const rad=start+angle*i/n,radial=vertical.clone().multiplyScalar(Math.cos(rad)).addScaledVector(basis,Math.sin(rad));
    const ridge=.992+.008*Math.sin(rad*18.32),flare=inside?.85:1;
    const normalSign=inside?-1:1;
    tone.set(inside?'#c3ae78':'#8e945f').multiplyScalar(.89+.06*Math.cos(rad*8+.31)+.05*Math.sin(rad*19));
    for(const [end,scale] of [[a,1],[b,.93]]){
      const pt=end.clone().addScaledVector(radial,r*flare*ridge*scale);p.push(pt.x,pt.y,pt.z);
      normal.push(radial.x*normalSign,radial.y*normalSign,radial.z*normalSign);colors.push(tone.r,tone.g,tone.b);
    }
    if(i<n){const t=2*i;
      if(inside)indexes.push(t,t+1,t+2,t+2,t+1,t+3);
      else indexes.push(t,t+2,t+1,t+2,t+3,t+1);
    }
  }
  const g=new THREE.BufferGeometry();
  for(const [name,values] of [['position',p],['normal',normal],['color',colors]])g.setAttribute(name,new THREE.Float32BufferAttribute(values,3));
  g.setIndex(indexes);return g;
}
function reeds(parent){
  const pieces=[];
  const full=(a,b,r)=>{
    pieces.push(culm(a,b,r,24));
    for(const f of [.20,.60,.91]){
      const u=a.clone().lerp(b,f-.015),v=a.clone().lerp(b,f+.015);
      pieces.push(culm(u,v,r*(1.07-.06*f),24));
    }
  };
  full(foot,head,.055);
  // A split culm has a visible concave trough. Both freshly cut edges
  // are closed, so the outlet retains a real wall thickness at close range.
  const lo=Math.PI*.47,span=Math.PI*1.06,r=.062,n=24;
  const outside=culm(inlet,lip,r,n,lo,span),inside=culm(inlet,lip,r,n,lo,span,true);
  const skin=outside.attributes.position,core=inside.attributes.position;
  const pp=[],nn=[],cc=[],idx=[],cut=new THREE.Color('#d3bf8b');
  const quad=(a,b,c,d)=>{
    const start=pp.length/3,normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    for(const q of [a,b,c,d]){pp.push(q.x,q.y,q.z);nn.push(normal.x,normal.y,normal.z);cc.push(cut.r,cut.g,cut.b);}
    idx.push(start,start+1,start+2,start,start+2,start+3);
  };
  const get=(attr,i)=>new THREE.Vector3().fromBufferAttribute(attr,i);
  for(let j=0;j<n;j++){const k=j*2+1;quad(get(skin,k),get(skin,k+2),get(core,k+2),get(core,k));}
  for(const i of [0,n*2])quad(get(skin,i),get(skin,i+1),get(core,i+1),get(core,i));
  const edge=new THREE.BufferGeometry();edge.setIndex(idx);edge.setAttribute('position',new THREE.Float32BufferAttribute(pp,3));
  edge.setAttribute('color',new THREE.Float32BufferAttribute(cc,3));edge.setAttribute('normal',new THREE.Float32BufferAttribute(nn,3));
  pieces.push(outside,inside,edge);
  const mesh=new THREE.Mesh(mergeGeometries(pieces),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.65,metalness:.025,side:THREE.DoubleSide}));
  mesh.name='샘을 받는 대나무 홈통';mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);for(const g of pieces)g.dispose();
  const cords=[];
  const delta=lip.clone().sub(inlet),normal=delta.clone().normalize();
  const q=new THREE.Quaternion().setFromUnitVectors(v(0,0,1),normal);
  for(let i=0;i<4;i++){
    const g=new THREE.TorusGeometry(.059-(i%2)*.001,.0032,5,22),c=inlet.clone().lerp(lip,.056+i*.016);
    g.applyQuaternion(q);g.translate(c.x,c.y,c.z);cords.push(g);
  }
  const tie=new THREE.Mesh(mergeGeometries(cords),new THREE.MeshStandardMaterial({color:'#897457',roughness:.94}));
  tie.name='대나무 홈통의 삼끈 묶음';tie.castShadow=true;parent.add(tie);for(const g of cords)g.dispose();
}
export function springSpout(parent,surface){
  reeds(parent);
  const positions=[],normals=[],idx=[],motion=[],duration=flight(surface),count=24,sides=9;
  for(let j=0;j<=count;j++){
    const t=j/count,sec=duration*t,vertical=down+gravity*sec;
    const center=launch.clone().addScaledVector(direction,sec*speed);center.y-=down*sec+.5*gravity*sec*sec;
    const forward=direction.clone().multiplyScalar(speed).addScaledVector(up,-vertical).normalize();
    const perpendicular=forward.clone().cross(across).normalize();
    // Continuity of flow narrows the falling jet as gravity accelerates it.
    const radius=.020*Math.sqrt(Math.hypot(speed,down)/Math.hypot(speed,vertical));
    for(let k=0;k<=sides;k++){
      const a=k/sides*2*Math.PI,r=across.clone().multiplyScalar(Math.cos(a)).addScaledVector(perpendicular,Math.sin(a));
      const p=center.clone().addScaledVector(r,radius);
      positions.push(p.x,p.y,p.z);normals.push(r.x,r.y,r.z);motion.push(sec,radius,t);
      if(j<count&&k<sides){const n=j*(sides+1)+k;idx.push(n,n+1,n+sides+1,n+1,n+sides+2,n+sides+1);}
    }
  }
  const g=new THREE.BufferGeometry();g.setIndex(idx);
  for(const [name,values] of [['position',positions],['normal',normals],['fallTime',motion]])g.setAttribute(name,new THREE.Float32BufferAttribute(values,3));
  const clock={value:0},m=new THREE.MeshPhysicalMaterial({color:'#bed7c5',clearcoat:.82,roughness:.14,metalness:.13,transparent:true,opacity:.69,depthWrite:false,side:THREE.DoubleSide});
  m.onBeforeCompile=s=>{
    s.uniforms.inletTime=clock;s.vertexShader='attribute vec3 fallTime;uniform float inletTime;\n'+s.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        float phase=(inletTime-fallTime.x)*37.;
        transformed+=normal*fallTime.y*.15*(sin(phase)+.36*cos(phase*1.73))*smoothstep(.0,.26,fallTime.z);
      `);
  };m.customProgramCacheKey=()=>'falling-spring-water';m.forceSinglePass=true;
  const stream=new THREE.Mesh(g,m);stream.name='샘가 수반으로 떨어지는 물줄기';stream.renderOrder=3;parent.add(stream);
  const reduce=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  return t=>{clock.value=reduce?0:t;};
}

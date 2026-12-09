import * as THREE from 'three';
import {seeded,TAU} from './world-geometry.js';
import {landscapeAtlas} from './landscape-atlas.js';

const photograph=landscapeAtlas(new URL('./art/forest-tree-fern-pinnae.webp',import.meta.url),'나무고사리의 깃조각 · 세부 갈래',4);
const yAxis=new THREE.Vector3(0,1,0);
const quad=[0,1,2,0,2,3];

// Each pinna has its own insertion on the rachis and carries the measured
// silhouette of its secondary divisions. Its inclination and droop vary from
// the sheltered centre to the weight-bearing outer arc of an older frond.
export function treeFernCrown(seed){
  const random=seeded(seed),position=[],normal=[],uv=[],color=[],index=[],sparse=[];
  const sections=13;
  function patch(vertices,normals,tile,tone,retain,u0=0,u1=1){
    const first=position.length/3,x=tile%2,y=Math.floor(tile/2);
    for(let i=0;i<4;i++){
      const u=i<2?u0:u1,v=i===1||i===2?1:0;
      const p=vertices[i],n=normals[i];position.push(p.x,p.y,p.z);normal.push(n.x,n.y,n.z);
      uv.push((x*488+4.5+u*479)/976,1.-(y*158+4.5+v*149)/474);
      const c=tone*(.90+.10*u);color.push(c*.91,c,c*.94);
    }
    for(const i of quad){index.push(first+i);if(retain)sparse.push(first+i);}
  }
  for(let j=0;j<sections;j++){
    const low=j>7,angle=j*2.39996+random()*.41,front=new THREE.Vector3(Math.cos(angle),0,Math.sin(angle)),side=new THREE.Vector3(-front.z,0,front.x);
    const reach=(low?1.26:1.34)+.53*random(),rise=(low?.43:.66)+.36*random(),drop=(low?-.73:-.12)+.32*random();
    const width=(.43+.24*random())*(low?.92:1),curve=(random()-.5)*.30,phase=TAU*random(),retain=j%2===0;
    const at=t=>front.clone().multiplyScalar(.026+reach*t).addScaledVector(side,curve*t*t+.029*Math.sin(t*3.2+phase)*t)
      .addScaledVector(yAxis,(low?-.056:0)+rise*Math.sin(Math.PI*t)+drop*t);
    const along=t=>at(Math.min(1,t+.008)).sub(at(Math.max(0,t-.008))).normalize();
    const tone=.78+.24*random();
    for(let n=0;n<6;n++){
      const t=n/6,u=(n+1)/6,a=at(t),b=at(u),wa=.0103*(1-.83*t),wb=.0103*(1-.83*u);
      const na=side.clone().cross(along(t)).normalize(),nb=side.clone().cross(along(u)).normalize();
      patch([a.clone().addScaledVector(side,-wa),a.clone().addScaledVector(side,wa),b.clone().addScaledVector(side,wb),b.clone().addScaledVector(side,-wb)],
        [na,na,nb,nb],5,tone*.86,retain,t,u);
    }
    const pairs=low?10:12;
    for(let k=0;k<pairs;k++)for(const hand of [-1,1]){
      const t=.112+.81*(k+(hand<0?.16:.42)+.16*(random()-.5))/(pairs-.08),base=at(t),axis=along(t);
      const envelope=Math.sin(Math.PI*(.19+.80*t))**.64*(1.-.42*t);
      const span=width*envelope*(.82+.28*random()),breadth=span*(.142+.041*random());
      const angleUp=.11+.29*Math.sin(t*3.13+.63*phase)+.20*(random()-.5);
      const weight=(.26+.57*random())*(low?1.27:1.);
      const tip=base.clone().addScaledVector(side,hand*span).addScaledVector(axis,span*(.13+.59*t))
        .addScaledVector(yAxis,span*(angleUp-weight));
      const direction=tip.clone().sub(base),across=axis.clone().addScaledVector(direction,-axis.dot(direction)/direction.lengthSq()).normalize();
      const lower=across.clone().addScaledVector(yAxis,-hand*(.075+.22*random())).normalize();
      const leafNormal=direction.clone().cross(across).normalize();if(leafNormal.y<0)leafNormal.negate();
      const tipNormal=direction.clone().cross(lower).normalize();if(tipNormal.y<0)tipNormal.negate();
      const lights=tone*(.72+.27*t)*(.80+.31*random()),tile=Math.floor(random()*5);
      const edge=(p,n,size)=>[p.clone().addScaledVector(n,-size),p.clone().addScaledVector(n,size)];
      const [b0,b1]=edge(base,across,breadth),[t0,t1]=edge(tip,lower,breadth);
      if(k<pairs-3){
        const mid=base.clone().lerp(tip,.53).addScaledVector(yAxis,span*(.18+.18*weight));
        mid.addScaledVector(axis,span*(.030+.083*Math.sin(phase+k*1.98)));
        const wing=across.clone().lerp(lower,.43).normalize(),[m0,m1]=edge(mid,wing,breadth);
        const normalAt=(a,b,w)=>{const n=b.clone().sub(a).cross(w).normalize();if(n.y<0)n.negate();return n;};
        const inner=normalAt(base,mid,across),outer=normalAt(mid,tip,lower),hinge=inner.clone().lerp(outer,.52).normalize();
        patch([b0,b1,m1,m0],[inner,inner,hinge,hinge],tile,lights,retain,0,.53);
        patch([m0,m1,t1,t0],[hinge,hinge,outer,outer],tile,lights,retain,.53,1.);
      }else patch([b0,b1,t1,t0],[leafNormal,leafNormal,tipNormal,tipNormal],tile,lights,retain);
    }
    const base=at(.85),tip=at(1.04),span=width*.091,up=side.clone().cross(along(.92)).normalize();
    patch([base.clone().addScaledVector(side,-span),base.clone().addScaledVector(side,span),tip.clone().addScaledVector(side,span),tip.clone().addScaledVector(side,-span)],
      [up,up,up,up],4,tone*.95,retain);
  }
  const g=new THREE.BufferGeometry();
  for(const [name,values,size]of [['position',position,3],['normal',normal,3],['uv',uv,2],['color',color,3]])g.setAttribute(name,new THREE.Float32BufferAttribute(values,size));
  g.setIndex(index);g.computeBoundingSphere();
  const mat=new THREE.MeshStandardMaterial({map:photograph(),roughness:.78,metalness:0,vertexColors:true,side:THREE.DoubleSide,alphaTest:.25});
  mat.userData.treeFernPinnae=true;
  const mesh=new THREE.Mesh(g,mat),full=g.index,light=new THREE.BufferAttribute(new full.array.constructor(sparse),1);
  mesh.userData.setSceneryLight=enabled=>{const wanted=enabled?light:full;if(g.index!==wanted){g.dispose();g.setIndex(wanted);}};
  return mesh;
}

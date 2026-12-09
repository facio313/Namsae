import * as THREE from 'three';
import {BEDS,insideBed} from './navigation.js';
import {seeded} from './world-geometry.js';
import {finishSurface} from './world-surface.js';

const palette={
  meadow:['#a69a80','#c0b49b','#989081','#b9ad94','#81786a','#ccbfaa','#a9917c'],
  coast:['#baa98e','#cbbda6','#aaa495','#a1927a','#d4c6aa','#7d817b','#baa58f'],
  highland:['#a4a197','#948e81','#b2ad9f','#9a9183','#c3bbaa','#887f70','#ac9983']
};
export function gardenAggregate(parent,region,ground){
  const r=seeded({meadow:7331,coast:47229,highland:31891}[region]),grit=[];
  const add=(x,z,size)=>{
    if(insideBed(x,z,.002))return;
    grit.push({x,z,y:ground(x,z),size:size*(.77+.38*r()),shape:r(),angle:r()*Math.PI*2,colour:Math.floor(r()*palette[region].length)});
  };
  // Foot traffic pushes the larger chips towards the boards. The occasional
  // fragment in the middle of an aisle is flatter and set deeper into the path.
  for(const [x,z] of BEDS){
    for(let cluster=0;cluster<38;cluster++){
      const cross=r()<.34,sign=r()<.5?-1:1,along=(r()-.5)*(cross?2.15:4.23);
      const offset=.010+.26*r()**2.3,cx=x+(cross?sign*(2.13+offset):along),cz=z+(cross?along:sign*(1.09+offset));
      const count=2+Math.floor(r()*6);
      for(let i=0;i<count;i++)add(cx+(r()-.5)*.14,cz+(r()-.5)*.14,.009+.023*r()**1.6);
    }
  }
  for(let i=0;i<274;i++)add((r()-.5)*10.85,-1.58+r()*6.88,.007+.013*r()**1.7);
  grit.sort((a,b)=>b.size-a.size);
  const position=[],index=[],colour=[],c=new THREE.Color(),normal=[];let coarse=0;
  for(const chip of grit){
    const {x,y,z,size,angle,shape}=chip,n=5+Number(shape>.56),base=position.length/3;
    const cs=Math.cos(angle),sn=Math.sin(angle),long=size*(1.04+.39*shape),short=size*(.65+.26*r()),height=size*(.25+.36*r());
    c.set(palette[region][chip.colour]);const light=.88+r()*.13;
    for(let j=0;j<2;j++)for(let k=0;k<n;k++){
      const a=(k+(r()-.5)*.24)*Math.PI*2/n,w=(.83+.17*r())*(j?.55+.23*shape:1.0);
      const dx=Math.cos(a)*long*w,dz=Math.sin(a)*short*w,xx=x+cs*dx-sn*dz,zz=z+sn*dx+cs*dz;
      position.push(xx,y+(j?height*(.68+.25*r()):-.003),zz);
      const vx=cs*Math.cos(a)-sn*Math.sin(a),vz=sn*Math.cos(a)+cs*Math.sin(a);
      const ny=j?.89:.23,len=Math.hypot(vx,ny,vz);normal.push(vx/len,ny/len,vz/len);
      const shade=light*(j?.96:.76);colour.push(c.r*shade,c.g*shade,c.b*shade);
    }
    const tip=position.length/3;
    position.push(x+long*.15*cs,y+height,z+long*.15*sn);normal.push(.05,.998,-.025);colour.push(c.r*light,c.g*light,c.b*light);
    for(let k=0;k<n;k++){const h=(k+1)%n,l=base+k,v=base+h,t=l+n,w=v+n;index.push(l,t,v,v,t,w,t,tip,w);}
    if(size>=.015)coarse=index.length;
  }
  const g=new THREE.BufferGeometry();g.setIndex(index);
  for(const [key,values] of [['position',position],['normal',normal],['color',colour]])g.setAttribute(key,new THREE.Float32BufferAttribute(values,3));
  g.computeBoundingSphere();const m=finishSurface(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.86}),'rock',false);
  const mesh=new THREE.Mesh(g,m);mesh.name='재배상자 둘레로 밀려난 잔자갈';mesh.receiveShadow=true;
  mesh.userData.setSceneryLight=light=>g.setDrawRange(0,light?coarse:index.length);
  parent.add(mesh);return mesh;
}

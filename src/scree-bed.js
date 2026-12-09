import * as THREE from 'three';
import {scannedMaterial} from './surface-maps.js';

// A loose apron meets the hill at its edge. Roots and stones use the same
// height function, including the little hollows between the gravel banks.
export function screeBed({local,height},x,z,w,d,seed){
  const rx=w*.57,rz=d*.57;
  function outline(angle){return .965+.048*Math.sin(3*angle+seed)+.046*Math.sin(5*angle-seed*.4);}
  function ground(xx,zz){
    const u=(xx-x)/rx,v=(zz-z)/rz,a=Math.atan2(v,u),t=Math.hypot(u,v)/outline(a);
    const crest=Math.max(0,1-t*t);
    return height(xx,zz)-.006+crest*(.072+.022*Math.sin(u*5+seed)*Math.sin(v*4+seed)+.013*Math.cos((u+v)*6));
  }
  const pos=[],uv=[],cols=[],idx=[],n=29,rings=8;
  function knot(xx,zz){
    pos.push(xx,ground(xx,zz),zz);uv.push(xx*1.24,zz*1.24);
    const pockets=.5+.5*Math.sin(xx*5.4+seed)*Math.cos(zz*4.85-.3*seed);
    const shade=.56+.21*pockets+.050*Math.sin(xx*11+zz*8);cols.push(shade,shade*.94,shade*.80);
  }
  knot(x,z);
  for(let j=1;j<=rings;j++)for(let k=0;k<n;k++){
    const a=k/n*Math.PI*2,q=j/rings*outline(a);knot(x+Math.cos(a)*rx*q,z+Math.sin(a)*rz*q);
    const i=1+(j-1)*n+k,next=1+(j-1)*n+(k+1)%n;
    if(j===1)idx.push(0,next,i);
    else idx.push(i-n,next-n,i,next-n,next,i);
  }
  const g=new THREE.BufferGeometry();
  for(const [name,data,size] of [['position',pos,3],['uv',uv,2],['color',cols,3]])g.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
  g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
  const mesh=new THREE.Mesh(g,scannedMaterial('gravel',{vertexColors:true,roughness:.95,relief:.70}));
  mesh.name='산자락 쇄석 화단';mesh.receiveShadow=true;local.add(mesh);return ground;
}

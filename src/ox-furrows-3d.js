import * as THREE from 'three';
import {Form,makeMaterial,point,randomSource} from './model-form.js';

// Keep the surface pinned to the same triangle-height sampler as the hooves.
export function createOxFurrows(site,floor){
  const object=new THREE.Group(),material=makeMaterial();object.name='구름재 세 고랑';
  const groundColours=['#7c694a','#655235','#59442d'];
  const levels=[.054,.02,.043,-.014,.052,.115,.069,.049];
  const offsets=[-.48,-.36,-.26,-.125,-.022,.115,.31,.48];
  const state=[],geo=[];
  function patch(row){
    const cols=64,width=offsets.length,positions=[],colors=[],indices=[];
    const random=randomSource(20261203+row),base=new THREE.Color(),shade=new THREE.Color();
    for(let j=0;j<=cols;j++)for(let i=0;i<width;i++){
      const u=site.length*(j/cols-.5),v=(row-1)*site.spacing+offsets[i];
      const p=site.at(u,v),soil=.85+random()*.25;
      positions.push(p.x,floor(p.x,p.z)+.039,p.z);
      base.set(groundColours[0]);shade.copy(base).multiplyScalar(soil);colors.push(shade.r,shade.g,shade.b);
      const a=j*width+i;if(j<cols&&i<width-1)indices.push(a,a+1,a+width,a+width,a+1,a+width+1);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,material);mesh.name='고랑 '+(row+1)+' 맨흙';mesh.receiveShadow=true;object.add(mesh);
    return geometry;
  }
  const marks=new Form();
  for(let row=0;row<3;row++){
    geo.push(patch(row));state[row]=-1;
    const p=site.at(-site.length/2-.15,(row-1)*site.spacing+.45),y=floor(p.x,p.z);
    marks.stem(point(p.x,y,p.z),point(p.x,y+.25,p.z),.022,.018,'#a08660');
  }
  object.add(marks.mesh(material,'세 고랑의 짧은 자리말뚝'));
  function progress(row,fraction,reverse=false){
    const g=geo[row],pos=g.attributes.position,color=g.attributes.color;
    const next=Math.round(Math.max(0,Math.min(1,fraction))*64);
    if(state[row]===next)return;state[row]=next;
    const random=randomSource(20261203+row),tint=new THREE.Color();
    for(let j=0;j<=64;j++)for(let i=0;i<offsets.length;i++){
      const idx=j*offsets.length+i,x=pos.getX(idx),z=pos.getZ(idx),noise=random();
      const cut=next>0&&(reverse?j>=64-next:j<=next);
      const height=cut?levels[i]+(noise-.5)*.028:.035+(noise-.5)*.010;
      pos.setY(idx,floor(x,z)+height);
      tint.set(groundColours[cut?i>=3&&i<=5?2:1:0]).multiplyScalar(.85+noise*.25);
      color.setXYZ(idx,tint.r,tint.g,tint.b);
    }
    pos.needsUpdate=true;color.needsUpdate=true;g.computeVertexNormals();
  }
  return {object,progress,dispose(){object.traverse(o=>o.geometry?.dispose());material.dispose();}};
}

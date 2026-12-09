import * as THREE from 'three';
import {scannedMaterial} from './surface-maps.js';
import {randomSource} from './model-form.js';

export function livingSoil(wing){
  const rng=randomSource({meadow:52,coast:93,highland:86}[wing.id]),vertices=[],uv=[],colors=[],triangles=[];
  const radial=48,rings=11,h=wing.soil;
  const append=(x,y,z,shade)=>{
    vertices.push(x,y,z);uv.push(x*.73+.22,z*.73+.39);colors.push(shade,shade*.974,shade*.937);
    return vertices.length/3-1;
  };
  const bounds=Array.from({length:radial},()=>.986+.020*rng());
  const rise=(x,z)=>.010+.011*Math.sin(x*5.7+z*3.2)*Math.cos(z*8.6-x*.2);
  append(0,h+rise(0,.32),.32,1);
  for(let j=1;j<=rings+1;j++){
    const r=Math.min(j,rings)/rings,edge=j>rings;
    for(let i=0;i<radial;i++){
      const a=i*Math.PI*2/radial,c=Math.cos(a),s=Math.sin(a),b=bounds[i];
      const x=Math.sign(c)*Math.abs(c)**.70*1.72*b*r,z=.32+Math.sign(s)*Math.abs(s)**.72*.60*b*r;
      const at=append(x,h+rise(x,z)-r**5*.019-(edge?.068:0)+(rng()-.5)*.009,z,.86+rng()*.16);
      const next=i===radial-1?at-radial+1:at+1;
      if(j===1)triangles.push(0,next,at);
      else triangles.push(at-radial,next,at,next-radial,next,at-radial);
    }
  }
  for(let i=0;i<103;i++){
    const x=(rng()-.5)*3.03,z=.32+(rng()-.5)*.89,y=h+rise(x,z)+.006;
    const radius=.009+rng()*.023,base=append(x,y+radius*.48,z,.83+rng()*.39),c=.73+rng()*.33;
    for(let j=0;j<6;j++){
      const a=j*Math.PI/3;append(x+Math.cos(a)*radius,y-.005,z+Math.sin(a)*radius*.68,c);
      triangles.push(base,base+1+(j+1)%6,base+j+1);
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(triangles);g.computeVertexNormals();
  const soil=scannedMaterial('soil',{vertexColors:true,relief:.53});
  const mesh=new THREE.Mesh(g,soil);mesh.name=wing.name+' planting soil';mesh.receiveShadow=true;return mesh;
}

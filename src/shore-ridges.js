import * as THREE from 'three';
import {scannedMaterial} from './surface-maps.js';

export function shoreRidges({local,height,r,timers,block}){
  const positions=[],uv=[],color=[],idx=[],planting=[[],[]],n=30,m=9;
  for(let row=0;row<2;row++){
    const start=positions.length/3,z0=-2.02+row*1.10;
    const center=x=>z0+.20*Math.sin(Math.PI*(x+.06)/2.97);
    const surface=(x,side)=>{
      const z=center(x)+side*(.38+.032*Math.sin(x*4.37+row));const outer=Math.max(0,1.-side*side);
      const end=Math.max(0,Math.min(1,(x+.38)/.30,(3.20-x)/.27));
      return {z,y:height(x,z)-.011+outer*end*(.127+.024*Math.sin(x*3.75+row)+.012*Math.sin(x*9.4+side*6))};
    };
    for(let i=0;i<=n;i++){
      const x=-.38+i/n*3.58;
      for(let j=0;j<=m;j++){
        const side=j/m*2-1,here=surface(x,side);positions.push(x,here.y,here.z);uv.push(x*.77+.15*row,here.z*.77);
        const shade=.68+.24*r()-.13*(1.-Math.abs(side));color.push(shade*.93,shade*.89,shade*.76);
        if(i<n&&j<m){const a=start+i*(m+1)+j;idx.push(a,a+1,a+m+1,a+1,a+m+2,a+m+1);}
      }
    }
    // A well at the crown of the ridge gives each plant an actual soil seat.
    for(let i=0;i<12;i++){
      const x=-.06+i*.27+(r()-.5)*.045,side=(r()-.5)*.21,seat=surface(x,side);
      if(row===1||i%2===1)planting[row].push({x,z:seat.z,y:seat.y,scale:row?.80+.31*r():.89+.26*r(),angle:r()*Math.PI*2});
    }
    block(1.36,z0+.105,3.28,.72);
  }
  const g=new THREE.BufferGeometry();
  for(const [k,data,s] of [['position',positions,3],['uv',uv,2],['color',color,3]])g.setAttribute(k,new THREE.Float32BufferAttribute(data,s));
  g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
  const material=scannedMaterial('sand',{vertexColors:true,relief:.60,roughness:.94});
  const bed=new THREE.Mesh(g,material);bed.name='조개 모래 두둑';bed.receiveShadow=true;local.add(bed);
  const wet={value:0},compile=material.onBeforeCompile.bind(material);
  material.onBeforeCompile=(shader,renderer)=>{compile(shader,renderer);shader.uniforms.shoreBedWet=wet;
    shader.fragmentShader='uniform float shoreBedWet;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=mix(vec3(1.),vec3(.65,.64,.62),shoreBedWet);');};
  material.customProgramCacheKey=()=>'sandy-shore-planting-ridges';
  timers.push((_,c)=>{wet.value=.14+.72*(c?.wetness??0);});
  return planting;
}

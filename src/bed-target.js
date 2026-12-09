import * as THREE from 'three';

const segments=12,arcs=4,strips=4;
const inks={plant:0xf5dab0,water:0xafdce2,harvest:0xf6d798,inspect:0xe5e8c5,transplant:0xceeaad};
const offsets=[-1,-1,1,1];
const outline=new THREE.Color(0x634e39);

// Four short brackets leave the plant and the soil around its stalk visible.
// The contrasting edge keeps the indicator legible on both snow and wet earth.
export function createBedTarget(){
  const geometry=new THREE.BufferGeometry(),index=[];
  const vertices=new THREE.Float32BufferAttribute(new Float32Array(arcs*(segments+1)*strips*3),3);
  const colors=new THREE.Float32BufferAttribute(new Float32Array(vertices.count*3),3);
  for(let a=0;a<arcs;a++)for(let j=0;j<segments;j++)for(let k=0;k<strips-1;k++){
    const i=(a*(segments+1)+j)*strips+k;
    index.push(i,i+strips,i+1,i+1,i+strips,i+strips+1);
  }
  geometry.setAttribute('position',vertices);geometry.setAttribute('color',colors);geometry.setIndex(index);
  const material=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.86,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
  const mesh=new THREE.Mesh(geometry,material);mesh.name='선택한 작물 자리';mesh.visible=false;
  const ink=new THREE.Color();
  function place(x,z,soilHeight,tool){
    const cy=soilHeight(x,z);
    mesh.position.set(x,cy,z);
    ink.setHex(inks[tool]??inks.plant);
    for(let a=0;a<arcs;a++)for(let j=0;j<=segments;j++){
      const t=j/segments,angle=a*Math.PI*.5+(t-.5)*.83;
      const width=.002+.012*Math.sin(Math.PI*t)**.5;
      for(let k=0;k<strips;k++){
        const radius=.355+offsets[k]*(width+(k===0||k===3?.006:0));
        const dx=Math.cos(angle)*radius,dz=Math.sin(angle)*radius;
        const i=(a*(segments+1)+j)*strips+k,c=k===0||k===3?outline:ink;
        vertices.setXYZ(i,dx,soilHeight(x+dx,z+dz)-cy+.008,dz);
        colors.setXYZ(i,c.r,c.g,c.b);
      }
    }
    vertices.needsUpdate=true;colors.needsUpdate=true;geometry.computeBoundingSphere();
  }
  return {mesh,place};
}

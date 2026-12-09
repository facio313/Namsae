import * as THREE from 'three';
import {Form} from './model-form.js';
import {scannedMaterial} from './surface-maps.js';

// Old paint follows the relief of the boards. Colour stays with the boat or
// wheel while the light/dark grain and the packed normal come from real wood.
export function paintedTimber(){
  const m=scannedMaterial('wood',{relief:.60,vertexColors:true});m.side=THREE.DoubleSide;
  const scan=m.onBeforeCompile;
  m.onBeforeCompile=shader=>{
    scan(shader);
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
      vec3 wood=texture2D(map,vMapUv).rgb;
      float lightness=dot(wood,vec3(.24,.62,.14));
      diffuseColor.rgb*=clamp(.38+lightness*3.65,.43,1.70);
    #endif`);
  };
  m.customProgramCacheKey=()=>'salt-weathered-timber';return m;
}
export class TimberForm extends Form{
  constructor(){super();this.uv=[];this.pieces=0;}
  shape(g,origin,scale,tint,rotation){
    super.shape(g,origin,scale,tint,rotation);
    const p=g.attributes.position,n=g.attributes.normal,offset=(this.pieces++*.38197)%1;
    const along=scale.y>=Math.max(scale.x,scale.z)?1:scale.z>scale.x?2:0;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)*scale.x,y=p.getY(i)*scale.y,z=p.getZ(i)*scale.z;
      const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i)),nz=Math.abs(n.getZ(i));
      const a=along===0?x:along===1?y:z;
      const b=along===0?(ny>nz?z:y):along===1?(nx>nz?z:x):(nx>ny?y:x);
      this.uv.push(a*.70+offset,b*.70+offset*.72);
    }
  }
  triangle(a,b,c,tint,normals,grain){
    super.triangle(a,b,c,tint,normals);
    for(const p of [a,b,c])this.uv.push(...(grain?grain(p):[p.z*.67,p.y*.82+p.x*.13]));
  }
  mesh(material,name){
    const m=super.mesh(material,name);m.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));return m;
  }
}

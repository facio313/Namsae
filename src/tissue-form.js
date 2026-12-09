import * as THREE from 'three';
import {Form} from './model-form.js';

export class TissueForm extends Form{
  constructor(){super();this.patches=[];}
  tissue(start,tile,uv){this.patches.push({start,tile,uv});}
  geometry(){
    const g=super.mesh(null).geometry,n=g.attributes.position.count,coords=new Float32Array(n*3);
    for(const {start,tile,uv} of this.patches)for(let i=0;i<uv.length;i+=2){
      const k=(start+i/2)*3;coords[k]=uv[i];coords[k+1]=uv[i+1];coords[k+2]=tile+1;
    }
    g.setAttribute('organTissue',new THREE.BufferAttribute(coords,3));g.computeBoundingSphere();return g;
  }
}
export function indexGrid(f,first,rows,cols){
  for(let j=0;j<rows;j++)for(let k=0;k<cols-1;k++){
    const i=first+j*cols+k;f.indices.push(i,i+1,i+cols,i+1,i+cols+1,i+cols);
  }
}

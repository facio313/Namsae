import {BufferAttribute} from 'three';

// The ground and tree builders own packed Float32 vertices and triangle
// indices. Accumulate each face in the same order and precision as Three.
export function setIndexedNormals(geometry){
  const vertices=geometry.attributes.position.array,indices=geometry.index.array;
  const normals=new Float32Array(vertices.length);
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    const ax=vertices[a]-vertices[b],ay=vertices[a+1]-vertices[b+1],az=vertices[a+2]-vertices[b+2];
    const cx=vertices[c]-vertices[b],cy=vertices[c+1]-vertices[b+1],cz=vertices[c+2]-vertices[b+2];
    const nx=cy*az-cz*ay,ny=cz*ax-cx*az,nz=cx*ay-cy*ax;
    normals[a]+=nx;normals[a+1]+=ny;normals[a+2]+=nz;
    normals[b]+=nx;normals[b+1]+=ny;normals[b+2]+=nz;
    normals[c]+=nx;normals[c+1]+=ny;normals[c+2]+=nz;
  }
  for(let i=0;i<normals.length;i+=3){
    const x=normals[i],y=normals[i+1],z=normals[i+2];
    const scale=1/(Math.sqrt(x*x+y*y+z*z)||1);
    normals[i]=x*scale;normals[i+1]=y*scale;normals[i+2]=z*scale;
  }
  geometry.setAttribute('normal',new BufferAttribute(normals,3));
}

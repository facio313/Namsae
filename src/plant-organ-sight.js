import {BackSide,Box3,DoubleSide,Matrix4,Ray,Vector3} from 'three';
import {triangleBlocks} from './care-lens-specimen.js';

// A macro view uses rigid meshes, often hundreds of thousands of triangles.
// The sight test only needs one real obstruction per organ and sample ray.
export function createOrganOccluders(tree,organOf){
  const groups=tree.children.map(group=>{
    const meshes=[];
    group.traverse(mesh=>{if(mesh.isMesh)meshes.push({mesh,id:organOf(mesh)});});
    return {group,meshes,bounds:new Box3().setFromObject(group)};
  });
  const ray=new Ray(),inverse=new Matrix4(),a=new Vector3(),b=new Vector3(),c=new Vector3(),at=new Vector3(),hits=[];
  function intersects(mesh,caster){
    const g=mesh.geometry,position=g.attributes.position;
    if(Array.isArray(mesh.material)||mesh.isInstancedMesh||mesh.isSkinnedMesh||g.morphAttributes.position?.length){
      hits.length=0;mesh.raycast(caster,hits);return hits.length>0;
    }
    if(!g.boundingBox)g.computeBoundingBox();
    ray.copy(caster.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
    if(!ray.intersectsBox(g.boundingBox))return false;
    const indices=g.index?.array,side=mesh.material.side;
    for(const block of triangleBlocks(g,0,position.count)){
      if(!ray.intersectsBox(block.bounds))continue;
      for(let j=block.from;j<block.to;j+=3){
        a.fromBufferAttribute(position,indices?indices[j]:j);
        b.fromBufferAttribute(position,indices?indices[j+1]:j+1);
        c.fromBufferAttribute(position,indices?indices[j+2]:j+2);
        const hit=side===BackSide?ray.intersectTriangle(c,b,a,true,at):ray.intersectTriangle(a,b,c,side!==DoubleSide,at);
        if(!hit)continue;
        const distance=at.applyMatrix4(mesh.matrixWorld).distanceTo(caster.ray.origin);
        if(distance>=caster.near&&distance<=caster.far)return true;
      }
    }
    return false;
  }
  return (caster,aimed)=>{
    for(const {group,meshes,bounds} of groups){
      if(!group.visible||!caster.ray.intersectsBox(bounds))continue;
      if(meshes.some(({mesh,id})=>id&&id!==aimed&&intersects(mesh,caster)))group.visible=false;
    }
  };
}

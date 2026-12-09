import {Box3,Raycaster} from 'three';
import {careSurfaceHit} from './care-lens-specimen.js';

const raycaster=new Raycaster(),intersections=[],box=new Box3();
export function blocksCareSight(roots,ray,point){
  if(!roots?.length)return false;
  raycaster.ray.copy(ray);raycaster.near=.012;raycaster.far=ray.origin.distanceTo(point)-.016;
  if(raycaster.far<=raycaster.near)return false;
  let blocked=false;
  for(const root of roots){
    if(root?.instance){
      if(root.mesh.visible&&(careSurfaceHit(ray,{parts:[root]},raycaster.near)?.distance??Infinity)<raycaster.far)return true;
      continue;
    }
    root.traverseVisible(mesh=>{
      if(blocked||!mesh.isMesh||mesh.isInstancedMesh||!mesh.geometry.attributes.position?.count)return;
      const m=mesh.material;if(m?.transparent&&m.opacity<.87)return;
      if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
      mesh.updateWorldMatrix(true,false);box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
      if(!ray.intersectsBox(box))return;
      intersections.length=0;mesh.raycast(raycaster,intersections);blocked=intersections.length>0;
    });
    if(blocked)return true;
  }
  return false;
}

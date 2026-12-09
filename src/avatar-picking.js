import {Sphere,Vector3} from 'three';

// A click on the gardener should not select a bed hidden behind their body.
// The sphere is only a cheap early exit; the final test uses the visible meshes.
export function avatarBlocksPoint(root){
  const bounds=new Sphere(new Vector3(),2.15),hits=[];
  function visible(part){
    for(let node=part;node;node=node.parent){
      if(!node.visible)return false;
      if(node===root)return true;
    }
    return false;
  }
  return (raycaster,point)=>{
    if(!root.visible||!point)return false;
    root.getWorldPosition(bounds.center);bounds.center.y+=.92;
    if(!raycaster.ray.intersectsSphere(bounds))return false;
    const limit=raycaster.ray.origin.distanceTo(point);
    root.updateWorldMatrix(false,true);hits.length=0;
    raycaster.intersectObject(root,true,hits);
    return hits.some(hit=>hit.distance<limit-.012&&visible(hit.object));
  };
}

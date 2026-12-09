import * as THREE from 'three';

// Cast the sight lines to the visible character, including the two shoulders.
// Actual furniture geometry leaves a clear view through an empty shelf bay.
export function furnitureCutaway(furniture){
  const eye=new THREE.Vector3(Infinity,0,0),foot=new THREE.Vector3(),right=new THREE.Vector3(),target=new THREE.Vector3();
  const ray=new THREE.Raycaster(),hits=[],bounds=new THREE.Box3(),direction=new THREE.Vector3();
  const samples=[[0,1.30],[0,.88],[-.19,1.09],[.19,1.09]];
  return (camera,player)=>{
    if(eye.distanceToSquared(camera.position)<.000001&&foot.distanceToSquared(player)<.000001)return;
    eye.copy(camera.position);foot.copy(player);right.set(eye.z-foot.z,0,foot.x-eye.x).normalize();
    for(const object of furniture){
      object.updateWorldMatrix(true,true);bounds.setFromObject(object);
      let blocked=false;
      for(const [side,y] of samples){
        target.copy(foot).addScaledVector(right,side);target.y+=y;
        direction.subVectors(target,eye);const distance=direction.length();
        if(distance<.12)continue;
        ray.set(eye,direction.multiplyScalar(1/distance));ray.near=.08;ray.far=distance-.11;
        if(!ray.ray.intersectsBox(bounds))continue;
        hits.length=0;ray.intersectObject(object,true,hits);
        if(hits.length){blocked=true;break;}
      }
      object.visible=!blocked;
    }
  };
}

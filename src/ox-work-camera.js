import * as THREE from 'three';

const focus=new THREE.Vector3(),offset=new THREE.Vector3();
// Include the nose, the trailing handle, and the ground under the iron even in portrait.
export function frameOxWork(camera,animal,yaw,pitch,distance,floor){
  animal.localToWorld(focus.set(0,.79,-.74));
  const halfAngle=camera.fov*Math.PI/360,span=2*Math.tan(halfAngle)*camera.aspect;
  const arm=Math.max(distance,5.6/span),horizontal=Math.cos(pitch);
  offset.set(Math.sin(yaw)*horizontal,Math.sin(pitch),Math.cos(yaw)*horizontal);
  camera.position.copy(focus).addScaledVector(offset,arm);
  camera.position.y=Math.max(camera.position.y,floor(camera.position.x,camera.position.z)+1.55);
  camera.lookAt(focus);camera.updateMatrixWorld();
  return {x:focus.x,z:focus.z,halfWidth:5.4,halfDepth:5.4};
}

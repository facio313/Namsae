import {MathUtils,Vector3} from 'three';

const stops={mist:{x:-1.88,z:10.99},island:{x:-7.07,z:8.26}};
const normalZoom=new WeakMap(),gaze=new Vector3();
const eyeHeight=1.365,eyeForward=.27;
export function watchingSpot(kind){return stops[kind]??null;}
const magnification=distance=>MathUtils.clamp(17.5/distance,1.09,3.25);

// The lens is held at the actual character, looking along the player's aim.
// Zoom changes the field of view at that position, preserving intervening
// leaves and rock. A normal walking or photo projection is restored on exit.
export function frameHabitatLens(camera,player,yaw,pitch,distance,ground){
  if(!normalZoom.has(camera))normalZoom.set(camera,camera.zoom);
  const zoom=normalZoom.get(camera)*magnification(distance);
  if(camera.zoom!==zoom){camera.zoom=zoom;camera.updateProjectionMatrix();}
  const sx=Math.sin(yaw),cz=Math.cos(yaw),cp=Math.cos(pitch);
  const x=player.x-sx*eyeForward,z=player.z-cz*eyeForward;
  camera.position.set(x,Math.max(player.y+eyeHeight-.13*Math.sin(pitch),ground(x,z)+.20),z);
  gaze.set(-sx*cp,-Math.sin(pitch),-cz*cp).add(camera.position);
  camera.lookAt(gaze);
}
export function restoreHabitatLens(camera){
  if(!normalZoom.has(camera))return false;
  camera.zoom=normalZoom.get(camera);normalZoom.delete(camera);
  camera.updateProjectionMatrix();return true;
}
export function aimAtHabitat(kind,player,subject,camera,_mode,ground){
  if(!watchingSpot(kind))return null;
  const dx=player.x-subject.x,dz=player.z-subject.z,yaw=Math.atan2(dx,dz),distance=6.15;
  const horizontal=Math.max(.12,Math.hypot(dx,dz)-eyeForward);
  const base=normalZoom.get(camera)??camera.zoom;
  const offset=Math.atan(.080*Math.tan(MathUtils.degToRad(camera.fov/2))/(base*magnification(distance)));
  const groundAtEye=ground(player.x-Math.sin(yaw)*eyeForward,player.z-Math.cos(yaw)*eyeForward);
  let pitch=.52;
  for(let i=0;i<4;i++){
    const y=Math.max(player.y+eyeHeight-.13*Math.sin(pitch),groundAtEye+.20);
    pitch=MathUtils.clamp(Math.atan2(y-subject.y,horizontal)+offset,.13,1.08);
  }
  return {yaw,pitch,distance};
}

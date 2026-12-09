// Angles in radians are shared by walking controls, saved views and photos.
export const MIN_WALK_PITCH=-.59;
export const MAX_WALK_PITCH=1.08;
// Bring the camera in behind the shoulder as horizontal field of view narrows.
export function shoulderWidth(aspect){
  return Math.max(.16,Math.min(1,(aspect-.04)/1.34));
}
export function shoulderReach(distance,width){
  return distance*.31*(1+.45*(1-width));
}
export function walkingAimLift(pitch,distance,shoulder){
  // Once the orbit reaches the ground, continue looking up from eye height.
  // The original downward sweep keeps the same composition all the way to .13.
  return Math.max(0,.13-pitch)*(shoulder?3.18:distance*.72+1);
}

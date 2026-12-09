import * as THREE from 'three';

function rectangles(view,card){
  const w=view.width,h=view.height,gap=9;
  if(!card||!card.width||!card.height||card.right<view.left||card.left>view.right||card.bottom<view.top||card.top>view.bottom)return [[0,0,w,h]];
  const left=THREE.MathUtils.clamp(card.left-view.left-gap,0,w),rightEdge=THREE.MathUtils.clamp(card.right-view.left+gap,0,w);
  const top=THREE.MathUtils.clamp(card.top-view.top-gap,0,h),bottom=THREE.MathUtils.clamp(card.bottom-view.top+gap,0,h);
  return [[0,0,w,top],[0,0,left,h],[rightEdge,0,w,h],[0,bottom,w,h]].filter(([x,y,r,b])=>r-x>=55&&b-y>=55);
}

// The projected envelope fits between two edges when the intervals of legal
// camera offsets overlap. This also centers the garden in an off-axis opening
// without changing the lens or the player's normal projection matrix.
function fitAxis(samples,axis,low,high,tangent){
  const a=low*tangent,b=high*tangent;let near=-Infinity,far=Infinity;
  for(const p of samples){near=Math.max(near,p[axis]+b*p.z);far=Math.min(far,p[axis]+a*p.z);}
  return {distance:(near-far)/(b-a),offset:d=>(near+far-(a+b)*d)*.5};
}

// Samples are relative to the subject's centre in the camera's right, up and back directions.
export function fitPlacementCamera(view,card,points,camera,minDistance=6){
  const {width,height}=view;
  const tanY=Math.tan(camera.getEffectiveFOV()*Math.PI/360),tanX=tanY*camera.aspect;
  const free=rectangles(view,card);
  if(!free.length)free.push([0,0,width,height]);
  let best=null;
  for(const [left,top,right,bottom] of free){
    const pad=THREE.MathUtils.clamp(Math.min(right-left,bottom-top)*.055,7,30);
    const fx=fitAxis(points,'x',2*(left+pad)/width-1,2*(right-pad)/width-1,tanX);
    const fy=fitAxis(points,'y',1-2*(bottom-pad)/height,1-2*(top+pad)/height,tanY);
    const distance=Math.max(minDistance,fx.distance,fy.distance);
    if(!best||distance<best.distance)best={distance,x:fx.offset(distance),y:fy.offset(distance)};
  }
  return best;
}

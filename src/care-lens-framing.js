import {Box3,MathUtils,Matrix4,Quaternion,Vector3} from 'three';

import {bedGroundReach} from './care-soil-position.js';
import {careSoilSample} from './care-lens-anchors.js';
import {careMetricLeaf} from './care-lens-specimen.js';

const clamp=MathUtils.clamp,halfFov=Math.PI/360;
const front=new Vector3(),side=new Vector3(),up=new Vector3(),delta=new Vector3();
const matrix=new Matrix4(),worldUp=new Vector3(0,1,0);

// Direction of garden north (-Z) on the screen at the optical centre.
// A low viewing angle foreshortens the soil along the line of sight.
export function careNorthAngle(camera){
  const axes=camera.matrixWorld.elements,right=-axes[2],up=-axes[6];
  return Math.hypot(right,up)<1e-6?null:(Math.round(Math.atan2(right,up)*180/Math.PI)+360)%360;
}

export function careFrameRect(canvas,open){
  const w=Math.max(1,canvas.width),h=Math.max(1,canvas.height);
  if(!open)return {x:0,y:0,width:w,height:h};
  const left=clamp(open.left-canvas.left,0,w),top=clamp(open.top-canvas.top,0,h);
  const right=clamp(open.left+open.width-canvas.left,0,w),bottom=clamp(open.top+open.height-canvas.top,0,h);
  return right-left>6&&bottom-top>6?{x:left,y:top,width:right-left,height:bottom-top}:{x:0,y:0,width:w,height:h};
}

function eachCorner(box,visit){
  for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])visit(x,y,z);
}

// Fit every specimen separately in an off-centre stage. Empty space between
// plants never inflates a diagonal row into a large square.
export function careCameraFit(boxes,look,yaw,pitch,stage,canvasHeight,fov,fill=.82){
  const s=Math.sin(yaw),c=Math.cos(yaw),h=Math.cos(pitch),v=Math.sin(pitch);
  front.set(s*h,v,c*h);side.set(c,0,-s);up.set(-s*v,h,-c*v);
  const slope=Math.tan(fov*halfFov)*fill/Math.max(1,canvasHeight);
  const horizontal=Math.max(.001,slope*stage.width),vertical=Math.max(.001,slope*stage.height);
  let reach=0;
  function sample(x,y,z){
    delta.set(x-look.x,y-look.y,z-look.z);
    reach=Math.max(reach,delta.dot(front)+Math.max(Math.abs(delta.dot(side))/horizontal,Math.abs(delta.dot(up))/vertical));
  }
  for(const box of boxes){
    if(box.samples){for(const p of box.samples)sample(p.x,p.y,p.z);}
    else eachCorner(box,sample);
  }
  return Math.max(.018,reach);
}

export function careSurveyBounds(entries,layer,yaw=0,depth,metric){
  const boxes=[],combined=new Box3(),rootBox=new Box3(),p=new Vector3();
  const focused=layer==='plant'?entries:entries.slice(0,1);
  for(const item of focused){
    const {root,bounds,radius}=item;
    if(layer==='leaf'){
      const leaf=careMetricLeaf(item,metric);
      const envelope=clamp(radius*.096,.0075,.057);
      const symptom=metric==='pests'||metric==='disease';
      const spread=symptom?Math.min(envelope,clamp((leaf.clearRadius??.003)*6,.011,.032)):envelope;
      const center=leaf.point.clone();leaf.follow?.(center,p);
      p.set(spread*1.38,spread,spread*1.38);const box=new Box3().setFromCenterAndSize(center,p.multiplyScalar(2));boxes.push(box);
    }else if(layer==='ground'){
      const soil=item.soilRoot??root;
      const width=bedGroundReach(0),length=bedGroundReach(Math.PI/2);
      const height=clamp(bounds.max.y-soil.y,.10,.40);
      boxes.push(new Box3(soil.clone().add(new Vector3(-width,-.01,-length)),soil.clone().add(new Vector3(width,height,length))));
    }else if(layer==='soil'){
      boxes.push(careSoilSample(item,yaw,depth).box);
    }else{
      const r=clamp(radius*.38,.010,.19);
      rootBox.set(root.clone().add(new Vector3(-r,-.01,-r)),root.clone().add(new Vector3(r,r*.19,r)));
      boxes.push(item.outline?Object.assign(bounds.clone(),{samples:item.outline}):bounds,rootBox.clone());
      if(layer==='air')boxes.push(new Box3(bounds.min.clone(),bounds.max.clone().add(new Vector3(r*.5,r*.75,r*.5))));
    }
  }
  for(const box of boxes)combined.union(box);
  return {boxes,center:combined.getCenter(new Vector3())};
}

export function careCameraPose(frame,{yaw,pitch,zoom},stage,canvas,fov,ground,clearance){
  const center=frame.center.clone();
  const distance=careCameraFit(frame.boxes,center,yaw,pitch,stage,canvas.height,fov)*zoom;
  const flat=Math.cos(pitch),s=Math.sin(yaw),c=Math.cos(yaw);
  let reach=Math.max(.19,distance);
  const eye=center.clone().addScaledVector(front.set(s*flat,Math.sin(pitch),c*flat),reach);
  const floor=ground?.(eye.x,eye.z);
  if(Number.isFinite(floor))eye.y=Math.max(eye.y,floor+.072);
  if(clearance){
    const ideal=center.distanceTo(eye),free=clearance(center,eye);
    if(Number.isFinite(free)&&free<ideal)eye.lerpVectors(center,eye,clamp(free/ideal,.19,1));
  }
  const quaternion=new Quaternion().setFromRotationMatrix(matrix.lookAt(eye,center,worldUp));
  // For buds smaller than the minimum physical working distance, compensate
  // optically. The sampler remains above the earth and all surfaces stay sharp.
  return {eye,quaternion,center,zoom:clamp(.19/Math.max(.026,distance),1,6),
    shiftX:(canvas.width*.5-stage.x-stage.width*.5)/canvas.width,shiftY:(canvas.height*.5-stage.y-stage.height*.5)/canvas.height,
    distance:eye.distanceTo(center)};
}

// An orbit can put a broad garden view behind a real tree. Stay on the
// gardener's chosen bearing, moving the eye towards the bed and opening
// the lens just enough to retain even the closest crown in the frame.
export function clearSurveyCanopy(pose,frame,selected,sight){
  if(!sight||pose.distance<2.5)return pose;
  const {eye,center,distance}=pose,probe=new Vector3();
  const cost=at=>Math.max(sight(at,center),selected?sight(at,selected):0);
  const obstruction=cost(eye);if(obstruction<=.14)return pose;
  const axis=new Vector3().subVectors(eye,center).normalize();
  let closest=0;
  const sample=(x,y,z)=>{closest=Math.max(closest,delta.set(x,y,z).sub(center).dot(axis));};
  for(const box of frame.boxes){
    if(box.samples){for(const p of box.samples)sample(p.x,p.y,p.z);}
    else eachCorner(box,sample);
  }
  if(closest>=distance-.05)return pose;
  let near=closest+.43*(distance-closest),far=distance;
  if(cost(probe.copy(center).addScaledVector(axis,near))>=obstruction-.08)return pose;
  for(let i=0;i<7;i++){
    const trial=(near+far)*.5;
    if(cost(probe.copy(center).addScaledVector(axis,trial))<=.14)near=trial;
    else far=trial;
  }
  const reach=MathUtils.lerp(distance,near,MathUtils.smoothstep(obstruction,.14,.75));
  eye.copy(center).addScaledVector(axis,reach);
  pose.zoom*=(reach-closest)/(distance-closest);pose.distance=reach;
  return pose;
}

export function takeCarePose(camera){
  const view=camera.view;
  return {eye:camera.position.clone(),quaternion:camera.quaternion.clone(),zoom:camera.zoom,
    shiftX:view?.enabled?view.offsetX/view.fullWidth:0,shiftY:view?.enabled?view.offsetY/view.fullHeight:0};
}
export function writeCarePose(camera,from,to,t,canvas){
  const s=1-(1-clamp(t,0,1))**3;
  camera.position.lerpVectors(from.eye,to.eye,s);camera.quaternion.slerpQuaternions(from.quaternion,to.quaternion,s);
  camera.zoom=MathUtils.lerp(from.zoom,to.zoom,s);
  const x=MathUtils.lerp(from.shiftX,to.shiftX,s),y=MathUtils.lerp(from.shiftY,to.shiftY,s);
  if(Math.abs(x)+Math.abs(y)>1e-8)camera.setViewOffset(canvas.width,canvas.height,x*canvas.width,y*canvas.height,canvas.width,canvas.height);
  else {if(camera.view?.enabled)camera.clearViewOffset();camera.updateProjectionMatrix();}
  camera.updateMatrixWorld();
}

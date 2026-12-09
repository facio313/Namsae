import * as THREE from 'three';
import {fitPlacementCamera} from './placement-camera-fit.js';
import {FENCE_LINES,fenceSectionNear,GARDEN_GATE} from './garden-fence.js';

const gate=[FENCE_LINES[0].at(-1),FENCE_LINES[1][0]];
const known=s=>s==='gate'||Number.isInteger(s)&&s>=0&&s<FENCE_LINES.length;
const lineFor=s=>s==='gate'?gate:FENCE_LINES[s];
const pitch=1.045,yaw=.12;
const back=new THREE.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
const right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw)),up=back.clone().cross(right);
const warm=new THREE.Color('#efd383'),rim=new THREE.Color('#6a5c39');
const clamp=THREE.MathUtils.clamp;

function markerGeometry(path,ground){
  const positions=[],colors=[],indices=[],samples=[],dirs=[];
  for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],dx=path[i][0]-x,dz=path[i][1]-z,length=Math.hypot(dx,dz);
    dirs.push([dx/length,dz/length]);const count=Math.ceil(length/.34);
    for(let j=0;j<count;j++)samples.push({x:x+dx*j/count,z:z+dz*j/count,seg:i-1,join:!j&&i>1});
  }
  samples.push({x:path.at(-1)[0],z:path.at(-1)[1],seg:dirs.length-1});
  function corners(sample){
    const [dx,dz]=dirs[sample.seg];
    if(!sample.join)return [-dz,dx];
    const [ax,az]=dirs[sample.seg-1],d=1+ax*dx+az*dz;
    return [-(az+dz)/d,(ax+dx)/d];
  }
  function vertex(x,z,color,alpha){
    positions.push(x,ground(x,z)+.061,z);colors.push(color.r,color.g,color.b,alpha);
  }
  function strip(low,high,color,alpha){
    const start=positions.length/3;
    for(const sample of samples){
      const [nx,nz]=corners(sample);
      for(const d of [low,high])vertex(sample.x+nx*d,sample.z+nz*d,color,alpha);
    }
    for(let j=1;j<samples.length;j++){
      const i=start+2*(j-1);indices.push(i,i+1,i+2,i+1,i+3,i+2);
    }
  }
  strip(-.31,.31,warm,.19);
  for(const sign of [-1,1]){strip(.31*sign,.38*sign,warm,.96);strip(.38*sign,.414*sign,rim,.88);}
  for(const [index,sign]of [[0,-1],[samples.length-1,1]]){
    const s=samples[index],[dx,dz]=dirs[s.seg],start=positions.length/3;
    for(const len of [0,.073])for(const w of [-.414,.414])vertex(s.x+dx*len*sign-dz*w,s.z+dz*len*sign+dx*w,warm,.98);
    indices.push(start,start+1,start+2,start+1,start+3,start+2);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));g.setIndex(indices);g.computeBoundingSphere();return g;
}

export function createFenceEditorView(parent,ground){
  const material=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,side:THREE.DoubleSide,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const mark=new THREE.Mesh(new THREE.BufferGeometry(),material);mark.name='선택한 울타리의 바닥 테두리';mark.visible=false;mark.renderOrder=3;
  mark.raycast=()=>{};parent.add(mark);
  const center=new THREE.Vector3(),cameraAt=new THREE.Vector3(),lookAt=new THREE.Vector3(),hit=new THREE.Vector3();
  let selected=null,cache='',height=0,disposed=false;
  function highlight(s){
    if(disposed)return;
    if(!known(s)){selected=null;mark.visible=false;cache='';return;}
    if(selected===s)return;
    mark.geometry.dispose();mark.geometry=markerGeometry(lineFor(s),ground);
    selected=s;mark.visible=true;
  }
  function bounds(){
    const all=[];
    function sample(x,z,h){
      const p=new THREE.Vector3(x,ground(x,z)+h,z).sub(center);
      all.push({x:p.dot(right),y:p.dot(up),z:p.dot(back)});
    }
    for(const path of FENCE_LINES)for(const [x,z] of path){
      for(const dx of [-.43,.43])for(const dz of [-.43,.43])sample(x+dx,z+dz,.03);
      sample(x,z,1.40);
    }
    for(const [x,z]of gate){
      sample(x,z,2.50);sample(x,z-1.86,1.28);
    }
    sample((gate[0][0]+gate[1][0])/2,(gate[0][1]+gate[1][1])/2,2.55);
    sample(GARDEN_GATE.x,GARDEN_GATE.z,1.16);return all;
  }
  function frame(camera,selection){
    if(disposed)return;
    if(known(selection))highlight(selection);
    const doc=globalThis.document,canvas=doc?.getElementById('view'),canvasRect=canvas?.getBoundingClientRect();
    const w=canvasRect?.width||globalThis.innerWidth||800,h=canvasRect?.height||globalThis.innerHeight||w/camera.aspect;
    const view=canvasRect?.width?canvasRect:{left:0,top:0,right:w,bottom:h,width:w,height:h};
    const card=doc?.querySelector('#fence-editor[open] .fence-editor-card')?.getBoundingClientRect();
    const key=[view.left,view.top,w,h,card?.left,card?.top,card?.width,card?.height,camera.aspect,camera.fov,camera.zoom].join('/');
    if(key!==cache){
      cache=key;height=h;center.set(.03,ground(.03,1.8),1.8);
      const layout=fitPlacementCamera(view,card,bounds(),camera);
      lookAt.copy(center).addScaledVector(right,layout.x).addScaledVector(up,layout.y);
      cameraAt.copy(lookAt).addScaledVector(back,layout.distance);
    }
    camera.position.copy(cameraAt);camera.lookAt(lookAt);camera.updateMatrixWorld();
    return center.y;
  }
  const intersections=[];
  function pick(raycaster){
    if(!mark.visible||disposed)return null;
    const physical=parent.getObjectByName('정원 울타리');
    if(physical){
      intersections.length=0;physical.updateWorldMatrix(true,true);raycaster.intersectObject(physical,true,intersections);
      for(const h of intersections){
        let obj=h.object;
        while(obj&&obj!==physical.parent){
          const key=obj.userData.fenceSelection??obj.userData.fenceSelectionForFace?.(h.faceIndex);
          if(known(key))return key;
          obj=obj.parent;
        }
      }
    }
    const ray=raycaster.ray;if(ray.direction.y>=-.0001)return null;
    let y=ground(0,1.8),d;
    for(let i=0;i<3;i++){
      d=(y-ray.origin.y)/ray.direction.y;
      if(d<raycaster.near||d>raycaster.far)return null;
      ray.at(d,hit);if(Math.abs(hit.x)>10||hit.z< -6||hit.z>9)return null;
      y=ground(hit.x,hit.z)+.061;
    }
    const tan=raycaster.camera?.isPerspectiveCamera?Math.tan(raycaster.camera.getEffectiveFOV()*Math.PI/360):0;
    const radius=clamp(height?24*tan*d/height:.42,.414,.66);
    return fenceSectionNear(hit.x,hit.z,radius);
  }
  function dispose(){if(disposed)return;disposed=true;mark.removeFromParent();mark.geometry.dispose();material.dispose();}
  return {frame,highlight,pick,dispose};
}

import {nightshadeFlower} from './botanical-nightshade.js';
import * as THREE from 'three';
import {point,polar} from './model-form.js';
import {gridNormals} from './botanical-leaves.js';
import {detailGrid} from './botanical-detail.js';

const tau=2*Math.PI;
const rgb=new THREE.Color();
const up=point(0,1,0);
const local=(p,u,x,v,y,n,z)=>p.clone().addScaledVector(u,x).addScaledVector(v,y).addScaledVector(n,z);

/** Sectioned fruit or taproot. The varying axis, skin ribs and depressed ends
 * form a continuous surface; neighboring lobes share normals and a stalk seat. */
export function skin(f,center,sections,scale,tint,options={}){
  const sides=options.sides??16,start=f.positions.length/3,uv=[];
  const axis=options.axis??up;
  const turn=new THREE.Quaternion().setFromUnitVectors(up,axis);
  if(options.twist)turn.multiply(new THREE.Quaternion().setFromAxisAngle(up,options.twist));
  const local=point(0,0,0),vNormal=point(0,0,0),aNormal=point(0,0,0),bNormal=point(0,0,0);
  const p=f.positions,n=sections.length,phase=options.phase??0,lobes=options.lobes??0,amplitude=options.amplitude??0;
  for(let j=0;j<n;j++){
    const [y,radius,bend=0]=sections[j],t=j/(n-1);
    for(let i=0;i<=sides;i++){
      const a=tau*i/sides,ca=Math.cos(a),sa=Math.sin(a);
      const relief=options.radial?.(t,a)??1+amplitude*Math.cos(a*lobes+phase)*(.42+.58*Math.sin(t*Math.PI));
      local.set(scale.x*(radius*relief*ca+bend),y*scale.y,scale.z*radius*relief*sa).applyQuaternion(turn).add(center);
      p.push(local.x,local.y,local.z);
      const pigment=typeof tint==='function'?tint(t,a):tint;
      rgb.set(f.palette?.[pigment]??pigment);f.colors.push(rgb.r,rgb.g,rgb.b);
      uv.push(i/sides,options.vAt?.(t,y)??t);
    }
  }
  const stride=sides+1;
  for(let j=0;j<n;j++)for(let i=0;i<=sides;i++){
    const k=i%sides;
    // Sample either side of the longitudinal seam with the same tangent.
    const left=(start+j*stride+(k+sides-1)%sides)*3,right=(start+j*stride+(k+1)%sides)*3;
    const below=(start+Math.max(0,j-1)*stride+k)*3,above=(start+Math.min(n-1,j+1)*stride+k)*3;
    aNormal.set(p[above]-p[below],p[above+1]-p[below+1],p[above+2]-p[below+2]);
    bNormal.set(p[right]-p[left],p[right+1]-p[left+1],p[right+2]-p[left+2]);
    vNormal.crossVectors(aNormal,bNormal).normalize();
    if(vNormal.lengthSq()<.01)vNormal.copy(axis).multiplyScalar(j===0?-1:1);
    f.normals.push(vNormal.x,vNormal.y,vNormal.z);
    if(j<n-1&&i<sides){const v=start+j*stride+i;f.indices.push(v,v+stride,v+1,v+1,v+stride,v+stride+1);}
  }
  detailGrid(f,start,n-1,stride,true,2,2,true);
  if(options.pattern)f.surface?.(start,options.pattern,uv);
  if(options.study)f.studySurface?.(start,options.study,uv);
}

function flowerPlane(a,upwards){
  const radial=polar(a,1,0),normal=radial.multiplyScalar(Math.sqrt(1-upwards*upwards)).addScaledVector(up,upwards);
  const cross=point(-Math.sin(a),0,Math.cos(a));
  return {normal,cross,vertical:cross.clone().cross(normal).normalize()};
}

// Curved petals turn towards the lip. A wide blade gives a rounded flower;
// narrow, reflexed tips and exposed anther cones distinguish the nightshades.
function petal(f,origin,direction,side,normal,length,width,kind,tint){
  const round=kind==='round',star=kind==='star',start=f.positions.length/3,uv=[];
  const profile=round?[.11,.39,.75,.95,1,.83,.49,.042]:star?[.19,.62,.92,1,.79,.52,.23,.015]:[.12,.48,.85,1,.90,.62,.31,.022];
  const across=width>.027?[-1,-.48,0,.48,1]:[-1,0,1],rows=profile.length-1,cols=across.length;
  const sign=side.clone().cross(direction).dot(normal)>=0?1:-1;
  rgb.set(f.palette?.[tint]??tint);
  for(let j=0;j<=rows;j++){
    const t=j/rows,w=width*profile[j];
    const bend=star?.20*Math.sin(t*Math.PI)-.32*t*t:.21*t*t-.12*Math.sin(t*Math.PI);
    for(const u of across){
      const edge=Math.abs(u),sweep=round?.13:star?.035:.085;
      const l=length*(t-sweep*edge*edge*profile[j]*t*t);
      const fold=length*bend+w*(.10*edge+.14*edge**3)+w*.07*u*Math.sin(t*4.2);
      f.positions.push(origin.x+direction.x*l+side.x*u*w+normal.x*fold,
        origin.y+direction.y*l+side.y*u*w+normal.y*fold,
        origin.z+direction.z*l+side.z*u*w+normal.z*fold);
      const light=.92+.09*t+.026*edge;
      f.colors.push(rgb.r*light,rgb.g*(light-.014*(1-t)),rgb.b*(light-.023*(1-t)));
      uv.push(.50+.48*u*profile[j],t);
    }
  }
  gridNormals(f,start,rows,cols);
  if(sign<0)for(let i=start*3;i<f.normals.length;i++)f.normals[i]*=-1;
  for(let j=0;j<rows;j++)for(let i=0;i<cols-1;i++){
    const k=start+j*cols+i;
    if(sign>0)f.indices.push(k,k+1,k+cols,k+1,k+cols+1,k+cols);
    else f.indices.push(k,k+cols,k+1,k+1,k+cols,k+cols+1);
  }
  detailGrid(f,start,rows,cols,sign<0);
  f.surface?.(start,'petal',uv);
}

export function radialFlower(f,center,a,size,kind){
  const wild=kind==='strawberry',purple=kind==='eggplant';
  const axes=flowerPlane(a,wild?.82:purple?-.12:-.32);
  const {normal,cross,vertical}=axes;
  if(wild){
    for(let k=0;k<5;k++){
      const theta=tau*k/5+.13,dir=cross.clone().multiplyScalar(Math.cos(theta)).addScaledVector(vertical,Math.sin(theta));
      petal(f,center,dir,normal.clone().cross(dir),normal,size,size*.43,'round','#fff4dd');
    }
    f.rock(center.clone().addScaledVector(normal,size*.1),point(size*.27,size*.21,size*.27),'#d7a73e',true);
    for(let k=0;k<9;k++){
      const theta=tau*k/9,p=local(center,cross,Math.cos(theta)*size*.29,vertical,Math.sin(theta)*size*.29,normal,size*.13);
      f.rock(p,point(size*.067,size*.082,size*.065),'#f1c85e');
    }
  }else nightshadeFlower(f,center,axes,size,purple);
  f.nectarPoint??=center;
  if(f.trackFlowers&&!f.workFlower)f.workFlower=center;
}

export function peaBlossom(f,base,a,size){
  const {normal,cross,vertical}=flowerPlane(a,.01);
  const hinge=base.clone().addScaledVector(normal,size*.13);
  // The upright banner rises behind the paired lateral wings and lower keel.
  petal(f,hinge,vertical,cross,normal,size*1.10,size*.78,'round','#ead9dc');
  for(const sign of [-1,1]){
    const dir=normal.clone().multiplyScalar(.65).addScaledVector(cross,sign*.55).addScaledVector(vertical,-.31).normalize();
    const side=dir.clone().cross(vertical).normalize();
    petal(f,hinge.clone().addScaledVector(vertical,size*.13),dir,side,vertical,size*.88,size*.29,'wing','#d2b5cc');
  }
  const keel=normal.clone().multiplyScalar(.82).addScaledVector(vertical,-.57).normalize();
  petal(f,hinge,keel,cross,vertical,size*.86,size*.26,'wing','#e7cbd4');
  f.rock(base,point(size*.21,size*.22,size*.22),'#709455');
  f.nectarPoint??=hinge;
  if(f.trackFlowers&&!f.workFlower)f.workFlower=hinge;
}

export function squashBlossom(f,base,a,size,opening=1,lift=.62,spent=0){
  const {normal,cross,vertical}=flowerPlane(a,lift),segments=25;
  const fresh=new THREE.Color(),faded=new THREE.Color('#af8960');
  let prev=[];
  for(let i=0;i<4;i++){
    const top=[];
    for(let j=0;j<segments;j++){
      const theta=tau*j/segments,lobe=(.5+.5*Math.cos(theta*5))**1.15;
      const spread=[1,.70+.30*opening,.39+.61*opening,.12+.88*opening][i];
      const radius=[.12,.31,.60,.72+.27*lobe][i]*size*spread;
      const height=([0,.33,.65,.79+.27*lobe][i]+.13*(1-opening)*i/3)*size;
      top.push(local(base,cross,Math.cos(theta)*radius,vertical,Math.sin(theta)*radius,normal,height));
    }
    if(i)for(let j=0;j<segments;j++){
      const k=(j+1)%segments,tint=fresh.set(i===1?'#d8942f':j%5===0?'#edb847':'#f1c35c').lerp(faded,spent*.89);
      f.triangle(prev[j],top[j],top[k],tint);f.triangle(prev[j],top[k],prev[k],tint);
    }
    prev=top;
  }
  f.stem(base,base.clone().addScaledVector(normal,size*.54),size*.14,size*.105,'#db9731',7);
  const throat=base.clone().addScaledVector(normal,size*.51);
  if(opening>.34&&spent<.62)f.nectarPoint??=throat;
  if(f.trackFlowers&&spent<.62&&!f.workFlower)f.workFlower=throat;
}

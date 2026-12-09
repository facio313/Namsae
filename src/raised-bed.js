import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {randomSource} from './model-form.js';
import {scannedMaterial} from './surface-maps.js';
import {bedSurface} from './bed-surface.js';
import {meshContact} from './terrain-contact.js';

// A board is milled in X, then turned into place. The grain therefore follows
// the long axis on both long walls, both end walls, and the vertical stakes.
function board(length,height,depth,x,y,z,turn,stand,row,grainStart,tint){
  const g=new RoundedBoxGeometry(length,height,depth,1,.0055);
  const {position,normal,uv}=g.attributes,c=new THREE.Color(tint),color=[],cut=[];
  const middle=[.056,.17,.31,.43,.55,.676,.79,.923][row%8];
  for(let i=0;i<position.count;i++){
    const px=position.getX(i),py=position.getY(i),pz=position.getZ(i);
    const nx=Math.abs(normal.getX(i)),ny=Math.abs(normal.getY(i));
    let u=px/1.52+grainStart,v=middle+(ny>.65?pz:py)/1.58;
    if(nx>.7){u=pz/1.52+grainStart+length*.31;v=middle+py/1.58;}
    uv.setXY(i,u,v);color.push(c.r,c.g,c.b);
    // The plank is cut from a slice of the log. Its narrow end shows part of
    // several growth rings, instead of fitting a whole tree across the stake.
    cut.push(.22+(grainStart*.54)% .52+pz*1.56,.22+(row*.179)% .55+py*1.56,nx);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
  g.setAttribute('cutFace',new THREE.Float32BufferAttribute(cut,3));
  if(stand)g.rotateZ(Math.PI/2);g.rotateY(turn);g.translate(x,y,z);return g;
}

// Two low ridges leave space between the planted rows for water to settle.
function tilth(x,z,bed){
  const phase=bed*1.73;
  const offset=.037*Math.sin(1.91*x+phase)+.011*Math.sin(4.37*x-phase);
  const crest=(Math.abs(z-offset)-.50)/.295;
  const shoulder=THREE.MathUtils.smoothstep(2.055-Math.abs(x),0,.26)
    *THREE.MathUtils.smoothstep(1.0025-Math.abs(z),0,.17);
  return .317+shoulder*(.013+.043*Math.exp(-crest*crest)+.006*Math.sin(x*3.17+z*7.43+phase));
}

function soilSurface(r,bed){
  const cols=52,rows=27,position=[],uv=[],colors=[],idx=[];
  const u0=bed*.473+.42,v0=bed*.319+.18,angle=bed%2?Math.PI*.5:0;
  const co=Math.cos(angle)*.79,si=Math.sin(angle)*.79;
  function vertex(x,y,z,red,green,blue){
    position.push(x,y,z);uv.push(co*x-si*z+u0,si*x+co*z+v0);colors.push(red,green,blue);
  }
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const x=(i/cols-.5)*4.11+(i&&i<cols?(r()-.5)*.035:0);
    const z=(j/rows-.5)*2.005+(j&&j<rows?(r()-.5)*.032:0);
    const y=tilth(x,z,bed)+(r()-.5)*.014;
    const shade=.74+2.1*(y-.317)+.095*r();
    vertex(x,y,z,shade,shade*.98,shade*.94);
    if(i<cols&&j<rows){const a=j*(cols+1)+i,b=a+1,d=a+cols+1;idx.push(a,d,b,b,d,d+1);}
  }

  // Broken clods have irregular shoulders and torn faces. The roots of the
  // six crops emerge from the cultivated row, between these loose fragments.
  for(let j=0;j<162;j++){
    const x=(r()-.5)*3.98,z=(r()-.5)*1.91;
    const nearestX=THREE.MathUtils.clamp(Math.round(x/1.29),-1,1)*1.29;
    if(Math.hypot(x-nearestX,Math.abs(z)-.50)<.11)continue;
    const h=tilth(x,z,bed),size=.009+.054*r()**2;
    const splinter=j%8===0,sides=splinter?5:7;
    const width=size*(splinter?.27:.78),length=size*(splinter?1.85:1.24);
    const lift=size*(splinter?.37:.49),heading=r()*2*Math.PI,cs=Math.cos(heading),sn=Math.sin(heading);
    const top=position.length/3,tone=.75+r()*.29,green=splinter?.85:.97,blue=splinter?.64:.92;
    vertex(x+.19*length*cs,h+lift,z+.19*length*sn,tone,tone*green,tone*blue);
    for(let k=0;k<sides;k++){
      const a=k/sides*2*Math.PI,rx=Math.cos(a)*length*(.72+.38*r()),rz=Math.sin(a)*width*(.75+.32*r());
      const dx=rx*cs-rz*sn,dz=rx*sn+rz*cs,shoulder=.46+.24*r();
      const yy=tilth(x+dx*shoulder,z+dz*shoulder,bed)+lift*(.50+.41*r());
      vertex(x+dx*shoulder,yy,z+dz*shoulder,tone*.94,tone*green*.94,tone*blue*.94);
      vertex(x+dx,tilth(x+dx,z+dz,bed)-.009,z+dz,tone*.79,tone*green*.79,tone*blue*.79);
      const edge=top+1+2*k,next=top+1+2*((k+1)%sides);
      idx.push(top,next,edge,edge,next,next+1,edge,next+1,edge+1);
    }
  }
  const g=new THREE.BufferGeometry();g.setIndex(idx);
  g.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  g.setAttribute('hydration',new THREE.Float32BufferAttribute(new Float32Array(position.length/3),1));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();g.userData.contact=meshContact(g,.22);return g;
}

export function createBed(index=0){
  const object=new THREE.Group(),rnd=randomSource(229+index*73),planks=[],hardware=[];
  const weather={snow:{value:0},wet:{value:0}};object.userData.weather=weather;
  const soilMat=bedSurface(scannedMaterial('soil',{vertexColors:true,relief:.88}),weather,true);
  const soil=new THREE.Mesh(soilSurface(rnd,index),soilMat);soil.name='Cultivated soil';soil.receiveShadow=true;object.add(soil);
  object.userData.soilHeight=soil.geometry.userData.contact;
  const tints=['#ffeed7','#f8e4c6','#f7ead8','#fff3e0'];
  let strip=index;
  const courses=[[.054,.132],[.181,.118],[.305,.121]];
  for(const [row,[y,h]] of courses.entries())for(const side of [-1,1]){
    // The middle end board laps across the long wall. The lowest board
    // is bedded into the aggregate beneath the visible corner joint.
    const lap=row===1;
    planks.push(board(lap?4.085:4.265,h,.091,0,y,side*1.046,0,false,strip++,rnd(),tints[strip%4]));
    planks.push(board(lap?2.181:2.005,h,.090,side*2.087,y,0,Math.PI/2,false,strip++,rnd(),tints[strip%4]));
    for(const x of [-1.96,1.96]){
      const head=new THREE.CylinderGeometry(.012,.013,.006,8);head.rotateX(Math.PI/2);head.translate(x,y+.006,side*1.094);hardware.push(head);
    }
    for(const z of [-.90,.90]){
      const head=new THREE.CylinderGeometry(.012,.013,.006,8);head.rotateZ(Math.PI/2);head.translate(side*2.134,y+.008,z);hardware.push(head);
    }
  }
  for(const x of [-1.96,1.96])for(const z of [-.918,.918]){
    planks.push(board(.409,.105,.126,x,.203,z,0,true,strip++,rnd(),'#ead5b4'));
  }
  const woodMat=bedSurface(scannedMaterial('wood',{vertexColors:true,relief:.65}),weather,false),metalMat=new THREE.MeshStandardMaterial({color:'#605b4a',metalness:.62,roughness:.72});
  const rim=new THREE.Mesh(mergeGeometries(planks),woodMat);rim.name='Joined larch boards';rim.castShadow=rim.receiveShadow=true;object.add(rim);
  const nails=new THREE.Mesh(mergeGeometries(hardware),metalMat);nails.name='Galvanised fasteners';nails.receiveShadow=true;object.add(nails);
  for(const g of [...planks,...hardware])g.dispose();
  object.name='Kitchen garden bed';
  object.userData.dispose=()=>{object.traverse(child=>child.geometry?.dispose());soilMat.dispose();woodMat.dispose();metalMat.dispose();};
  return object;
}

export {board as milledBoard};

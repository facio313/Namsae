import * as THREE from 'three';
import {habitatFlowers} from './rockery-botany.js';
import {storeSheaves} from './bound-straw.js';
import {screeBed} from './scree-bed.js';
import {TAU,pick} from './world-geometry.js';

function rockWall(h,ax,az,bx,bz,rows){
  const {s,r,height,block}=h,dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
  const yaw=Math.atan2(dx,dz),n=Math.ceil(len/.59);
  for(let k=0;k<rows;k++) for(let j=0;j<=n;j++){
    const offset=k%2*.5,left=Math.max(0,j-offset),right=Math.min(n,j+1-offset);
    if(right<=left)continue;
    const t=(right+left)*.5/n,x=ax+dx*t,z=az+dz*t,w=len*(right-left)/n-.021;
    const y=height(x,z)+.11+k*.224;
    s.part('masonry',x,y,z,.34+.06*r(),.22,w,pick(['#879287','#9b9f91','#a4a796','#899688','#abb09e'],r),.025*(r()-.5),yaw,.032*(r()-.5));
    if(k===rows-1 && j%3===1)s.part('rock',x+.025,y+.12,z,.18,.057,w*.41,'#8fa173',.015,yaw);
  }
  block((ax+bx)/2,(az+bz)/2,.40,len,yaw);
}
function cushions(h,x,z,w,d,colonies) {
  const {s,r,height,block}=h,ground=screeBed(h,x,z,w,d,x-z);
  for(let k=0;k<17;k++){
    const a=r()*TAU,rad=Math.sqrt(r()),xx=x+Math.cos(a)*w*.45*rad,zz=z+Math.sin(a)*d*.45*rad;
    s.part('rock',xx,ground(xx,zz)+.012,zz,.022+r()*.043,.013+.018*r(),.021+.023*r(),pick(['#949785','#abb09f','#99a18f'],r),.12,a);
  }
  const lx=x+w*.40,lz=z+d*.34,base=height(lx,lz);
  s.part('box',lx,base+.15,lz,.112,.258,.015,'#797c68',-.21,0,.08);
  for(let k=0;k<2;k++)s.part('box',lx,base+.215+k*.022,lz+.012,.069,.004,.006,'#c4c6b5',-.20,0,.08);
  const n=12;
  for(let j=0;j<n;j++){
    const a=j*2.3996+.26*r(),rad=Math.sqrt((j+.29)/n),xx=x+Math.cos(a)*w*.421*rad,zz=z+Math.sin(a)*d*.409*rad;
    const silver=x>0?j%5!==0:z>0?j%3===1:j%4===2;
    colonies[silver?'silver':'purple'].push({x:xx,z:zz,y:ground(xx,zz),angle:r()*TAU,scale:.84+.43*r()});
  }
  block(x,z,w,d);
}
function instrumentShelter(h,x,z){
  const {s,height,block}=h,y=height(x,z);
  for(const side of [-1,1]){
    for(const face of [-1,1])s.part('box',x+side*.325,y+.53,z+face*.24,.074,1.04,.07,'#a29c7c');
    s.beam(x-.33,y+.28,z+side*.24,x+.33,y+.81,z+side*.24,.042,'#a39d86','box');
  }
  s.part('box',x,y+1.23,z,.69,.52,.51,'#879891');
  for(let j=0;j<7;j++){
    const yy=y+.98+j*.086;
    for(const side of [-1,1]){
      s.part('box',x,yy,z+side*.32,.80,.057,.105,'#d9d7be',side*.28);
      s.part('box',x+side*.38,yy,z,.10,.056,.60,'#d0d2bb',0,0,-side*.26);
    }
  }
  s.part('gable',x,y+1.62,z,.94,.20,.79,'#9bada6');
  s.part('box',x,y+1.51,z,.92,.065,.78,'#c2c9b6');
  block(x,z,.86,.66);
}
function metalRod(x1,y1,z1,x2,y2,z2,radius,material) {
  const a=new THREE.Vector3(x1,y1,z1),b=new THREE.Vector3(x2,y2,z2),direction=b.clone().sub(a);
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,direction.length(),7),material);
  mesh.position.copy(a).add(b).multiplyScalar(.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
  return mesh;
}
function weatherMast(h,x,z){
  const {s,local,height,block,timers}=h,y=height(x,z);
  s.part('masonry',x,y+.105,z,.60,.21,.61,'#979e90');
  s.part('limb',x,y+1.80,z,.089,3.57,.078,'#9b987c');
  for(let j=0;j<3;j++){
    const a=TAU*j/3+.24,xx=x+Math.cos(a)*.65,zz=z+Math.sin(a)*.65;
    s.beam(xx,height(xx,zz)+.06,zz,x,y+1.52,z,.041,'#777f70');
    s.part('rock',xx,height(xx,zz)+.046,zz,.134,.08,.12,'#949a87');
  }
  s.part('round',x,y+3.13,z,.092,.15,.092,'#798e86');
  const rotor=new THREE.Group();rotor.name='three-cup-anemometer';
  rotor.position.set(x,y+3.71,z);local.add(rotor);
  const metal=new THREE.MeshStandardMaterial({color:'#93a5a0',roughness:.62,side:THREE.DoubleSide});
  const cupGeometry=new THREE.SphereGeometry(.117,10,6,0,Math.PI*2,0,Math.PI*.53);
  for(let j=0;j<3;j++){
    const a=j/3*TAU,xx=Math.cos(a)*.39,zz=Math.sin(a)*.39;
    rotor.add(metalRod(0,0,0,xx,-.018,zz,.018,metal));
    const cup=new THREE.Mesh(cupGeometry,metal);
    cup.position.set(xx,-.022,zz);
    cup.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(-Math.sin(a),0,Math.cos(a)));
    rotor.add(cup);
  }
  // A streamer below the anemometer gives the wind direction at a glance.
  const flag=new THREE.Group();flag.position.set(x,y+2.76,z);local.add(flag);
  const pos=[],colors=[],cream=new THREE.Color('#dfd2a1'),red=new THREE.Color('#a46e4f');
  for(let k=0;k<6;k++){
    const x1=.10+k*.14,x2=x1+.14,w1=.124-.011*k,w2=w1-.011,y1=-.014*k*k,y2=-.014*(k+1)**2;
    for(let j=0;j<7;j++){
      const a=j/7*TAU,b=(j+1)/7*TAU;
      pos.push(x1,y1+Math.cos(a)*w1,Math.sin(a)*w1,x2,y2+Math.cos(a)*w2,Math.sin(a)*w2,x2,y2+Math.cos(b)*w2,Math.sin(b)*w2,
        x1,y1+Math.cos(a)*w1,Math.sin(a)*w1,x2,y2+Math.cos(b)*w2,Math.sin(b)*w2,x1,y1+Math.cos(b)*w1,Math.sin(b)*w1);
      const color=k%2?red:cream;
      for(let v=0;v<6;v++)colors.push(color.r,color.g,color.b);
    }
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
  flag.add(new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1})));
  timers.push((t,c)=>{rotor.rotation.y=t*(c?.weatherId==='rain'?4.2:2.21);flag.rotation.y=-.53+.38*Math.sin(t*.16);flag.rotation.z=.08+.08*Math.sin(t*1.14);});
  block(x,z,1.14,1.02);
}
export function alpineGarden(h){
  const {s,r,height,block}=h;
  // A gap through the lower windbreak and two flights of stone flags link the three levels.
  rockWall(h,-3.61,-1.33,-.92,-1.31,3);
  rockWall(h,.74,-1.31,3.76,-1.19,3);
  rockWall(h,-3.63,-1.29,-3.71,1.54,3);
  rockWall(h,-3.62,1.60,-.66,1.72,2);
  rockWall(h,.91,1.76,2.86,1.67,2);
  for(const [u,v0,v1] of [[-.03,-.58,-1.88],[.11,1.43,2.53]]){
    for(let j=0;j<6;j++){
      const z=v0+(v1-v0)*j/5;
      s.part('masonry',u,height(u,z)+.027,z,1.04,.082,Math.abs(v1-v0)/5+.035,pick(['#9ca493','#adb09e','#a0a394'],r),0,.02*Math.sin(j));
    }
  }
  const colonies={purple:[],silver:[]};
  cushions(h,-2.24,-2.25,1.52,1.04,colonies);
  cushions(h,-2.67,.32,1.01,1.73,colonies);
  cushions(h,1.82,-2.46,1.56,.97,colonies);
  for(const [species,sites] of Object.entries(colonies))habitatFlowers(h,species,sites);
  weatherMast(h,-2.97,-3.09);
  instrumentShelter(h,-.45,-2.91);
  const rainX=.54,rainZ=-2.85,y=height(rainX,rainZ);
  s.part('round',rainX,y+.12,rainZ,.20,.24,.20,'#938c72');
  s.part('round',rainX,y+.42,rainZ,.129,.57,.129,'#a4b5a8');
  s.part('round',rainX,y+.73,rainZ,.17,.075,.17,'#929e94');
  for(let j=0;j<5;j++)s.part('box',rainX,y+.24+j*.077,rainZ+.13,.09,.017,.01,'#6b7c71');
  block(rainX,rainZ,.33,.33);
  // The near terrace stores grass mulch under a low stone canopy.
  const u=2.18,v=.47,ground=height(u,v);
  for(const side of [-1,1]) {
    for(let j=0;j<3;j++)s.part('masonry',u+side*.56,ground+.12+j*.20,v,.23,.20,.75,pick(['#959e8d','#a6aa95','#929b8b'],r));
  }
  s.part('masonry',u,ground+.69,v,1.41,.15,.90,'#a2aa97',-.045);
  const bundles=[];
  for(let j=0;j<7;j++){
    const upper=j>3;bundles.push([u+(upper?j-5:j-1.5)*.180,v,Number(upper),1.51+.068*Math.sin(j),.86+.10*r()]);
  }
  storeSheaves(h,bundles);
  block(u,v,1.34,.86);
}

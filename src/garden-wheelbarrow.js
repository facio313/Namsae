import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {scannedMaterial} from './surface-maps.js';
import {cottageGround} from './cottage-steps.js';

const v=(x,y,z)=>new THREE.Vector3(x,y,z);
function line(a,b,r0,r1=r0,n=10){
  const axis=b.clone().sub(a),g=new THREE.CylinderGeometry(r1,r0,axis.length(),n);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0,1,0),axis.normalize()));
  const p=a.clone().lerp(b,.5);return g.translate(p.x,p.y,p.z);
}
function tube(points,r,closed=false){
  const curve=new THREE.CatmullRomCurve3(points,closed);
  return new THREE.TubeGeometry(curve,Math.max(12,points.length*3),r,8,closed);
}
function ring(x,y,z,r,minor){
  const g=new THREE.TorusGeometry(r,minor,8,40);g.rotateY(Math.PI/2);return g.translate(x,y,z);
}
function combine(group,shapes,material,name){
  const raw=shapes.map(g=>g.index?g.toNonIndexed():g);
  const mesh=new THREE.Mesh(mergeGeometries(raw),material);
  mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
  for(const g of new Set([...shapes,...raw]))g.dispose();
  return mesh;
}

// Pressed garden pan. The dish is narrower at the wheel end and its front lip
// rises into a pouring nose. Both sides of the sheet share one continuous rim.
function bowl(){
  const seg=52,pos=[],uv=[],indices=[],rim=[];
  const levels=[[.09,.407],[.58,.408],[.71,.437],[.83,.510],[.99,.718],[1,.729],[1.003,.717],[.846,.503],[.72,.426],[.58,.397],[.09,.397]];
  const point=(a,scale,y)=>{
    const s=Math.sin(a),c=Math.cos(a);
    const x=Math.sign(c)*Math.abs(c)**.65*(.385+.06*s)*scale;
    const z=Math.sign(s)*Math.abs(s)**.66*.532*scale-.06;
    return v(x,y+scale**2*(.063*Math.max(0,-s)-.025*Math.max(0,s)),z);
  };
  for(let j=0;j<levels.length;j++){
    const [scale,y]=levels[j];
    for(let k=0;k<=seg;k++){
      const a=k/seg*Math.PI*2,p=point(a,scale,y);pos.push(p.x,p.y,p.z);uv.push(p.x*1.3+.5,p.z*1.1+.5);
      if(j===5&&k<seg&&k%2===0)rim.push(p);
      if(j<levels.length-1&&k<seg){
        const a=j*(seg+1)+k,b=a+1,c=a+seg+1,d=c+1;indices.push(a,b,c,b,d,c);
      }
    }
  }
  // Close the central flat disk and its underside.
  for(const [row,reverse] of [[0,false],[levels.length-1,true]]){
    for(let k=1;k<seg-1;k++){const o=row*(seg+1);indices.push(...(reverse?[o,o+k,o+k+1]:[o,o+k+1,o+k]));}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
  return {g,rim};
}

export function gardenWheelbarrow(parent,region){
  const cart=new THREE.Group();cart.name='외바퀴 손수레';parent.add(cart);
  const x=2.97,z=.98,yaw=.14,cs=Math.cos(yaw),sn=Math.sin(yaw);
  const ground=(xx,zz)=>cottageGround(region,x+xx*cs+zz*sn,z-xx*sn+zz*cs)-parent.position.y;
  const wheelZ=-.565,feetZ=.395,left=ground(-.245,feetZ),right=ground(.245,feetZ),wheel=ground(0,wheelZ);
  const along=((right+left)*.5-wheel)/(feetZ-wheelZ),across=(right-left)/.49;
  cart.position.set(x,wheel-wheelZ*along-.008,z);
  cart.rotation.order='YXZ';cart.rotation.set(-Math.atan(along),yaw,Math.atan(across),'YXZ');
  const metal=[],wood=[],rubber=[],steel=[],hub=.274;
  rubber.push(ring(0,hub,wheelZ,.224,.050));
  for(const xx of [-.032,.032])rubber.push(ring(xx,hub,wheelZ,.248,.011));
  metal.push(ring(0,hub,wheelZ,.191,.018));
  steel.push(line(v(-.106,hub,wheelZ),v(.106,hub,wheelZ),.042));
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,b=a+.18;
    steel.push(line(v(i%2?.035:-.035,hub+Math.sin(a)*.042,wheelZ+Math.cos(a)*.042),v(0,hub+Math.sin(b)*.188,wheelZ+Math.cos(b)*.188),.008));
  }
  for(const side of [-1,1]){
    const s=side;
    metal.push(tube([v(s*.096,hub,wheelZ-.015),v(s*.148,.337,-.37),v(s*.233,.420,.04),v(s*.260,.48,.40),v(s*.306,.647,.81)],.023));
    metal.push(tube([v(s*.210,.468,.33),v(s*.241,.123,.36),v(s*.245,.019,feetZ),v(s*.238,.024,.474),v(s*.222,.289,.492),v(s*.214,.511,.398)],.017));
    metal.push(tube([v(s*.113,.291,wheelZ-.017),v(s*.161,.398,-.521),v(s*.226,.65,-.452)],.016));
    const a=v(s*.300,.624,.755),b=v(s*.334,.716,1.03);
    wood.push(line(a,b,.032,.026,12));
    steel.push(line(v(s*.303,.635,.783),v(s*.304,.640,.801),.032,.032));
  }
  metal.push(line(v(-.211,.43,.05),v(.211,.43,.05),.026));
  const pan=bowl();
  const paint=new THREE.MeshStandardMaterial({color:'#72918b',roughness:.54,metalness:.53,side:THREE.DoubleSide});
  combine(cart,[pan.g],paint,'굽혀 만든 아연도금 적재함');
  steel.push(tube(pan.rim,.010,true));
  combine(cart,steel,new THREE.MeshStandardMaterial({color:'#96988b',roughness:.41,metalness:.80}),'말아 접은 테두리와 바퀴살');
  combine(cart,metal,new THREE.MeshStandardMaterial({color:'#4b5e59',roughness:.60,metalness:.66}),'관형 차대와 접지 다리');
  combine(cart,wood,scannedMaterial('wood',{color:'#e2c69d',relief:.42}),'닳은 목제 손잡이');
  combine(cart,rubber,new THREE.MeshStandardMaterial({color:'#343734',roughness:.94}),'고무 타이어');
  return cart;
}

export function gardenRake(parent,x,y,z){
  const rake=new THREE.Group();rake.name='정원 갈퀴';rake.position.set(x,y,z);rake.rotation.z=-.16;rake.rotation.y=-.22;parent.add(rake);
  const tines=[];
  for(let i=0;i<10;i++){
    const xx=(i-4.5)*.038;
    tines.push(tube([v(xx,.099,0),v(xx,.064,.005),v(xx,.035,.028),v(xx,.010,.045)],.005));
  }
  tines.push(line(v(-.183,.103,0),v(.183,.103,0),.014));
  for(const s of [-1,1])tines.push(line(v(s*.12,.104,0),v(0,.213,-.01),.009));
  tines.push(line(v(0,.165,-.01),v(0,.301,-.022),.019,.020));
  combine(rake,tines,new THREE.MeshStandardMaterial({color:'#62695c',roughness:.59,metalness:.69}),'갈퀴의 철제 이와 소켓');
  combine(rake,[line(v(0,.284,-.02),v(0,1.46,-.117),.016,.021)],scannedMaterial('wood',{relief:.33}),'물푸레나무 자루');
}

import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const v=(x,y,z)=>new THREE.Vector3(x,y,z);
function pipe(points,radius){
  const curve=new THREE.CatmullRomCurve3(points);return new THREE.TubeGeometry(curve,Math.max(10,points.length*4),radius,10,false);
}
export function cottageRainware(parent,width,eaveY,reach,lampX,turn=0){
  const geoms=[],half=width*.50,z=-reach-.043,y=eaveY-.077;
  // A rolled half-round gutter feeds a downspout through two gentle offsets.
  const lip=new THREE.Shape();
  const R=.090;
  lip.absarc(0,0,R,Math.PI,2*Math.PI,false);
  lip.lineTo(R-.007,0);lip.absarc(0,0,R-.007,0,-Math.PI,true);lip.closePath();
  const channel=new THREE.ExtrudeGeometry(lip,{depth:width+.03,bevelEnabled:false,curveSegments:12});
  channel.rotateY(Math.PI/2);channel.translate(-half,y,z);geoms.push(channel);
  const dropX=-half+.67,back=-reach+.31;
  geoms.push(pipe([v(dropX,y-.04,z),v(dropX,y-.28,z),v(dropX,y-.48,back-.04),v(dropX,1.78,back),
    v(dropX,.72,back),v(dropX,.59,back-.02),v(dropX+.10,.49,back-.18)],.047));
  for(const yy of [.88,1.75,2.34]){
    const strap=new THREE.CylinderGeometry(.058,.058,.035,12);strap.translate(dropX,yy,back);geoms.push(strap);
  }
  for(let i=0;i<10;i++){const strap=new THREE.TorusGeometry(R+.002,.004,5,16,Math.PI);strap.rotateZ(Math.PI);strap.rotateY(Math.PI/2);strap.translate(-half+(i+.5)*width/10,y,z);geoms.push(strap);}
  if(turn)for(const g of geoms)g.rotateY(turn);
  // Return bracket on the wall above the hanging lantern.
  geoms.push(pipe([v(lampX,1.98,1.81),v(lampX,2.085,1.845),v(lampX,2.12,1.994),v(lampX,2.08,2.039),v(lampX,1.956,2.031)],.012));
  const metal=new THREE.MeshStandardMaterial({color:'#5e6c67',metalness:.60,roughness:.54});
  const non=geoms.map(g=>g.index?g.toNonIndexed():g);
  const combined=new THREE.Mesh(mergeGeometries(non),metal);combined.name='오두막 물받이와 처마 홈통';combined.castShadow=true;combined.receiveShadow=true;parent.add(combined);
  for(const g of new Set([...geoms,...non]))g.dispose();
  const flame=new THREE.Mesh(new THREE.SphereGeometry(.027,12,8),new THREE.MeshBasicMaterial({color:'#ffe2a6',toneMapped:false}));
  flame.name='현관 등잔불';flame.scale.y=1.28;flame.position.set(lampX,1.705,2.016);parent.add(flame);
  const glow=new THREE.PointLight('#ffbb78',.84,3.20,2);glow.position.set(lampX,1.77,2.07);parent.add(glow);
  return dusk=>{flame.visible=dusk>.14;glow.intensity=dusk*1.32;};
}

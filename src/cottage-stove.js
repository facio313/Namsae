import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {scannedMaterial} from './surface-maps.js';

const vec=(x,y,z)=>new THREE.Vector3(x,y,z);
function rounded(w,h,d,x,y,z,r=.025){
  const g=new RoundedBoxGeometry(w,h,d,2,Math.min(r,w*.3,h*.3,d*.3));return g.translate(x,y,z);
}
function rod(a,b,r0,r1=r0,n=12){
  const delta=b.clone().sub(a),g=new THREE.CylinderGeometry(r1,r0,delta.length(),n);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(vec(0,1,0),delta.normalize()));
  const c=a.clone().lerp(b,.5);return g.translate(c.x,c.y,c.z);
}
function curved(a,r){
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(a),a.length*5,r,10,false);
}
function joined(group,shapes,material,name){
  const raw=shapes.map(s=>s.index?s.toNonIndexed():s),g=mergeGeometries(raw);
  const m=new THREE.Mesh(g,material);m.name=name;m.castShadow=m.receiveShadow=true;group.add(m);
  for(const s of new Set([...raw,...shapes]))s.dispose();return m;
}
// A tiled masonry stove has a recessed firebox, cast-iron cheeks, a returning
// stovepipe and two removable cooking rings. Tile edges catch the window light.
export function tileStove(p){
  const group=new THREE.Group();group.name='Tile stove and split logs';group.position.set(-3.62,0,1.80);
  const body=[],iron=[],trim=[],tile=[];
  const plinth=rounded(1.27,.105,1.19,0,.051,0,.032);
  joined(group,[plinth],scannedMaterial('stone',{color:'#dad2b8',relief:.52}),'난로를 받치는 돌');
  body.push(rounded(.989,.74,.64,0,.474,-.086),rounded(.162,.74,.250,-.40,.474,.34),
    rounded(.162,.74,.250,.40,.474,.34),rounded(.68,.13,.25,0,.169,.34),rounded(.68,.172,.25,0,.759,.34));
  joined(group,body,new THREE.MeshStandardMaterial({color:'#554d3c',roughness:.94}),'벽돌 화실');
  // Forty-eight tiles use just three molded shapes. Copy their finished
  // vertices before translation so the merged stove still draws in one pass.
  const sideTile=new RoundedBoxGeometry(.056,.175,.207,2,.012);
  const edgeTile=new RoundedBoxGeometry(.173,.175,.061,2,.012);
  const lipTile=new RoundedBoxGeometry(.177,.109,.06,2,.011);
  const placeTile=(shape,x,y,z)=>tile.push(new THREE.BufferGeometry().copy(shape).translate(x,y,z));
  for(const side of [-1,1]){
    for(let iy=0;iy<4;iy++)for(let iz=0;iz<4;iz++)placeTile(sideTile,side*.502,.201+iy*.180,-.325+iz*.215);
    for(let iy=0;iy<4;iy++)placeTile(edgeTile,side*.417,.201+iy*.18,.436);
  }
  for(const yy of [.166,.794])for(let k=0;k<4;k++)placeTile(lipTile,(k-1.5)*.183,yy,.433);
  for(const mold of [sideTile,edgeTile,lipTile])mold.dispose();
  const glaze=new THREE.MeshPhysicalMaterial({color:new THREE.Color(p.lower).lerp(new THREE.Color('#607d72'),.36),roughness:.48,metalness:.055,clearcoat:.46,clearcoatRoughness:.31});
  joined(group,tile,glaze,'모서리를 둥글린 유약 타일');
  iron.push(rounded(1.11,.072,.987,0,.869,0,.020),rounded(.888,.043,.155,0,.102,.484,.012));
  for(const sx of [-1,1])iron.push(rounded(.045,.462,.054,sx*.310,.48,.447,.01));
  for(const y of [.294,.679])iron.push(rounded(.648,.058,.063,0,y,.451,.01));
  for(const y of [.332,.362])iron.push(rod(vec(-.28,y,.471),vec(.28,y,.471),.006));
  for(let i=-3;i<=3;i++){
    const x=i*.073;
    iron.push(rod(vec(x,.324,.448),vec(x,.606,.443),.008,.009));
  }
  trim.push(rounded(.045,.032,.077,.281,.497,.495,.009));
  const flue=curved([vec(-.255,.884,-.20),vec(-.255,1.95,-.20),vec(-.255,2.28,-.20),vec(-.301,2.42,-.20),vec(-.537,2.57,-.20),vec(-.84,2.57,-.20)],.115);
  iron.push(flue);
  for(const y of [.97,1.54,2.22])trim.push(rod(vec(-.255,y,-.20),vec(-.255,y+.029,-.20),.123));
  const collar=new THREE.TorusGeometry(.134,.018,8,36);collar.rotateY(Math.PI/2);collar.translate(-.827,2.57,-.20);trim.push(collar);
  for(const [x,z,r] of [[.253,.072,.16],[-.21,.146,.10]])for(const f of [1,.64]){
    const ring=new THREE.TorusGeometry(r*f,.006,6,32);ring.rotateX(Math.PI/2);ring.translate(x,.912,z);iron.push(ring);
  }
  joined(group,iron,new THREE.MeshStandardMaterial({color:'#4f5350',roughness:.52,metalness:.68}),'난로판과 무쇠 창살·연통');
  joined(group,trim,new THREE.MeshStandardMaterial({color:'#86785d',roughness:.48,metalness:.73}),'여닫이 손잡이와 연통 이음쇠');
  const fireMat=new THREE.MeshBasicMaterial({color:'#c9814a',toneMapped:false}),coals=[];
  for(let i=0;i<12;i++){
    const x=-.249+(i%6)*.089,layer=Math.floor(i/6);
    const g=new THREE.IcosahedronGeometry(1,1);g.scale(.052+Math.sin(i+2)*.013,.018+(i%3)*.009,.035);g.translate(x,.327+.034*layer,.399-.072*layer);coals.push(g);
  }
  const embers=joined(group,coals,fireMat,'화실 안쪽의 숯불');embers.castShadow=false;
  // An enameled kettle stands on the larger hot plate.
  const profile=[[.04,0],[.112,.007],[.135,.04],[.138,.09],[.119,.143],[.074,.166],[.072,.177],[.048,.181]];
  const kettleBody=new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),36);
  kettleBody.translate(.246,.914,.066);
  const spout=curved([vec(.14,.961,.092),vec(.092,.977,.10),vec(.053,1.015,.105),vec(.027,1.033,.107)],.023);
  const kettle=joined(group,[kettleBody,spout],new THREE.MeshPhysicalMaterial({color:'#748879',roughness:.39,metalness:.26,clearcoat:.50}),'법랑 주전자');
  const handle=curved([vec(.15,1.046,.061),vec(.153,1.147,.064),vec(.217,1.190,.067),vec(.292,1.188,.07),vec(.337,1.151,.073),vec(.340,1.046,.076)],.010);
  joined(group,[handle],new THREE.MeshStandardMaterial({color:'#5b5144',roughness:.57,metalness:.38}),'주전자 손잡이');
  kettle.receiveShadow=true;
  group.userData.burn=time=>{const ember=.83+.15*Math.sin(time*2.13)+.05*Math.sin(time*5.7);fireMat.color.setRGB(1.52*ember,.35*ember,.076*ember);};
  return group;
}

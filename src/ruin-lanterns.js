import {gardenSunrise} from './sky-orbit.js';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {terrainHeight} from './world-terrain.js';
import {scannedMaterial} from './surface-maps.js';

export const RUIN_LAMPS=[[-1.28,5.20,.68],[1.42,3.04,.56],[-1.50,.98,.59],[1.28,-1.78,.69]];
const v=(x,y,z)=>new THREE.Vector3(x,y,z);
function wand(a,b,r0,r1=r0,n=8){
  const delta=b.clone().sub(a),g=new THREE.CylinderGeometry(r1,r0,delta.length(),n);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0,1,0),delta.normalize()));
  const mid=a.clone().lerp(b,.5);return g.translate(mid.x,mid.y,mid.z);
}
function lathe(points,x,y,z,s=16){
  const g=new THREE.LatheGeometry(points.map(([r,h])=>new THREE.Vector2(r,h)),s);return g.translate(x,y,z);
}
function batch(parent,geo,material,name){
  const raw=geo.map(g=>g.index?g.toNonIndexed():g);
  const m=new THREE.Mesh(mergeGeometries(raw),material);m.name=name;m.castShadow=m.receiveShadow=true;parent.add(m);
  for(const g of new Set([...geo,...raw]))g.dispose();return m;
}
export function ruinLanterns(parent,site){
  const metal=[],stone=[],glass=[],lights=[],pools=[],strength={value:0},time={value:0};
  for(const [localX,localZ,h] of RUIN_LAMPS){
    const {x,z}=site(localX,localZ),y=terrainHeight('highland',x,z);
    stone.push(lathe([[.03,-.11],[.175,-.09],[.163,.029],[.141,.061],[.108,.074]],x,y,z,9));
    metal.push(lathe([[.105,.071],[.110,.089],[.077,.106],[.062,.121],[.049,.15],[.041,h-.18],[.061,h-.156],[.084,h-.146],[.108,h-.133],[.112,h-.11],[.083,h-.087]],x,y,z,12));
    const base=h-.080,top=h+.103;
    glass.push(lathe([[.047,base-.014],[.063,base-.005],[.070,base+.035],[.067,top-.050],[.052,top-.012],[.052,top]],x,y,z,24));
    for(let i=0;i<4;i++){
      const a=i*Math.PI*.5+.29,dx=Math.cos(a),dz=Math.sin(a);
      metal.push(wand(v(x+dx*.088,y+base-.014,z+dz*.088),v(x+dx*.067,y+top+.020,z+dz*.067),.006));
    }
    metal.push(lathe([[.073,top-.012],[.107,top-.006],[.074,top+.029],[.049,top+.046],[.043,top+.064],[.025,top+.080],[.014,top+.105],[0,top+.113]],x,y,z,16));
    lights.push(lathe([[.006,base+.002],[.021,base+.032],[.015,base+.054],[.009,base+.071],[0,base+.087]],x,y,z,12));
    // Lay the warm footprint on the measured ground, including the step.
    const gp=new THREE.PlaneGeometry(1.42,1.42,8,8);gp.rotateX(-Math.PI*.5);
    const pos=gp.attributes.position;
    for(let i=0;i<pos.count;i++){const xx=x+pos.getX(i),zz=z+pos.getZ(i);pos.setXYZ(i,xx,terrainHeight('highland',xx,zz)+.055,zz);}
    pools.push(gp);
  }
  const bronze=new THREE.MeshStandardMaterial({color:'#8e7855',roughness:.52,metalness:.70});
  batch(parent,metal,bronze,'해시계 길의 황동 등주');batch(parent,stone,scannedMaterial('sandstone',{color:'#ceccb7',relief:.39}),'등주의 석제 받침');
  const pane=new THREE.MeshPhysicalMaterial({color:'#f3d8a8',transparent:true,opacity:.25,roughness:.27,metalness:.12,clearcoat:.69,side:THREE.FrontSide,depthWrite:false});
  const lens=batch(parent,glass,pane,'등잔 바람막이');lens.castShadow=false;
  const cores=batch(parent,lights,new THREE.MeshBasicMaterial({color:'#ffc267',toneMapped:false}),'등잔 심지');cores.castShadow=false;
  const mat=new THREE.ShaderMaterial({uniforms:{strength,t:time},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:'varying vec2 st;void main(){st=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 st;uniform float strength,t;void main(){
      float d=dot(st,st);float falloff=pow(max(0.,1.-d),3.)/(1.+4.*d);
      gl_FragColor=vec4(.67,.31,.072,strength*falloff*.33*(.986+.014*sin(t*2.7)));
      #include <colorspace_fragment>
    }`});
  const poolsMesh=batch(parent,pools,mat,'등잔 아래의 따뜻한 빛');poolsMesh.castShadow=poolsMesh.receiveShadow=false;
  return (t,conditions={})=>{
    const hour=(conditions.hour??12)+(conditions.minute??0)/60,dawn=gardenSunrise[conditions.seasonId]??gardenSunrise.spring;
    const elevation=Math.sin(Math.PI*(hour-dawn)/(24-dawn*2));
    const night=1-THREE.MathUtils.smoothstep(elevation,.018,.30);
    cores.visible=night>.006;poolsMesh.visible=night>.04;strength.value=night;time.value=t;
    cores.material.color.setRGB(1.54*night+.12,.66*night+.09,.204*night+.055);
    pane.emissive.setRGB(.36,.17,.038);pane.emissiveIntensity=night*.67;
  };
}

import * as THREE from 'three';
import {TimberForm,paintedTimber} from './marine-timber.js';
import {Stonework} from './stonework.js';
import {wheelDischarge} from './paddy-wheel-flow.js';
import {Form,makeMaterial,point,randomSource} from './model-form.js';
import {PADDY_WHEEL,PADDY_PLOTS,PADDY_CISTERN as tank} from './rice-paddy-layout.js';
import {RIVER_Y,terrainHeight} from './world-terrain.js';

const tau=Math.PI*2;
const wheelHeight=.51;
const oak=['#876748','#9a7750','#a5845c','#8e704f'];
const iron='#596054';
const quad=(f,a,b,c,d,color,axis)=>{f.triangle(a,b,c,color,null,axis);f.triangle(a,c,d,color,null,axis);};
const polar=(a,r,z)=>point(Math.cos(a)*r,Math.sin(a)*r,z);

function wheelRim(f,radius,z,width,thick){
  const count=40;
  for(let i=0;i<count;i++){
    const a=i*tau/count,b=(i+1)*tau/count,mid=(a+b)*.5;
    const inner=radius-width,front=z+thick/2,rear=z-thick/2,col=oak[Math.floor(i/4)%oak.length];
    const grain=p=>[(-Math.sin(mid)*p.x+Math.cos(mid)*p.y)*.76+(i>>2)*.19,(Math.hypot(p.x,p.y)+p.z)*.72];
    quad(f,polar(a,radius,front),polar(b,radius,front),polar(b,inner,front),polar(a,inner,front),col,grain);
    quad(f,polar(b,radius,rear),polar(a,radius,rear),polar(a,inner,rear),polar(b,inner,rear),col,grain);
    quad(f,polar(a,radius,rear),polar(b,radius,rear),polar(b,radius,front),polar(a,radius,front),'#ae9169',grain);
    quad(f,polar(b,inner,rear),polar(a,inner,rear),polar(a,inner,front),polar(b,inner,front),'#80694c',grain);
  }
}
function makeRotor(mat,metal){
  const f=new TimberForm(),fittings=new Form(),root=new THREE.Group();
  for(const z of [-.24,.24]){
    wheelRim(f,1.32,z,.115,.083);
    wheelRim(f,.25,z,.095,.082);
    for(let i=0;i<10;i++){
      const a=i*tau/10;
      f.box(polar(a,.717,z),point(1.15,.096,.075),oak[i%4],[0,0,a]);
      const outer=Math.sign(z)*.049;
      for(const rad of [.225,1.255]){
        const head=polar(a,rad,z+outer);
        fittings.stem(head,head.clone().add(point(0,0,Math.sign(z)*.006)),.036,.035,iron,12);
        fittings.stem(head.clone().add(point(0,0,Math.sign(z)*.007)),head.clone().add(point(0,0,Math.sign(z)*.019)),.020,.019,'#97917e',6);
      }
      // Iron fishplates bridge the joints between pairs of curved felloes.
      if(i%2===0)fittings.box(polar(a,1.265,z+outer),point(.18,.057,.010),'#697063',[0,0,a+Math.PI/2]);
    }
  }
  for(let i=0;i<16;i++){
    const a=i*tau/16;
    const heel=polar(a-.134,1.291,-.269),toe=polar(a+.03,1.449,-.269),lip=polar(a+.133,1.371,-.269);
    const far=v=>v.clone().setZ(.269),grain=p=>[p.z*.77+i*.11,(p.y*Math.sin(a)+p.x*Math.cos(a))*.81+i*.17];
    quad(f,heel,toe,far(toe),far(heel),oak[i%4],grain);
    quad(f,toe,lip,far(lip),far(toe),'#ae9067',grain);
    // A full outer cheek holds the lifted water and the lower inner cheek
    // leaves a small pouring notch towards the receiving trough.
    f.triangle(far(heel),far(lip),far(toe),'#83684a',null,grain);
    const low=heel.clone().lerp(lip,.49);
    f.triangle(heel,toe,low,'#81674a',null,grain);
    f.stem(lip,far(lip),.012,.012,'#b79a71',7);
  }
  f.stem(point(0,0,-.73),point(0,0,.73),.116,.116,'#836549',16);
  for(const sign of [-1,1]){
    fittings.stem(point(0,0,sign*.32),point(0,0,sign*.385),.150,.145,iron,16);
    fittings.stem(point(0,0,sign*.405),point(0,0,sign*.63),.092,.088,'#696c61',14);
  }
  root.add(f.mesh(mat,'느릅나무 바퀴와 열여섯 개의 물바가지'),fittings.mesh(metal,'물레방아의 맞댄 이음쇠와 축'));
  root.position.set(PADDY_WHEEL.x,wheelHeight,PADDY_WHEEL.z);return root;
}

function channel(f,water,a,b,width){
  const d=b.clone().sub(a),n=point(-d.z,0,d.x).normalize();
  const place=(origin,edge,depth)=>origin.clone().addScaledVector(n,edge).add(point(0,depth,0));
  for(const side of [-1,1]){
    const inA=place(a,side*width,0),inB=place(b,side*width,0);
    const outA=place(a,side*(width+.052),.046),outB=place(b,side*(width+.052),.046);
    const lowA=place(a,side*(width+.040),-.17),lowB=place(b,side*(width+.040),-.17);
    quad(f,inA,inB,outB,outA,'#b19364');quad(f,outA,outB,lowB,lowA,'#816749');
  }
  quad(water,place(a,-width,-.048),place(b,-width,-.048),place(b,width,-.048),place(a,width,-.048),'#8caf9f');
}

// The wheel lifts creek water to an open trough. Buried outlets under flat
// stone covers run from the cistern to the two sluices, leaving the banks walkable.
function supportsAndChannel(f,water,stone,metal){
  const {x,z}=PADDY_WHEEL,r=randomSource(923);
  for(const side of [-1,1]){
    const zz=z+side*.59;
    const floor=terrainHeight('meadow',x,zz)-.12,top=RIVER_Y+.19,course=(top-floor)/3;
    for(let j=0;j<3;j++)stone.block(x,floor+(j+.5)*course,zz,.78-j*.07,course+.015,.62-j*.025,
      j===0?'#95a397':'#b8bbaa',{yaw:side*.055,wear:1.17});
    for(const leg of [-1,1])f.stem(point(x+leg*.43,RIVER_Y+.19,zz),point(x+leg*.065,wheelHeight+.15,zz),.068,.055,'#846d52',7);
    f.box(point(x,wheelHeight-.101,zz),point(.43,.136,.188),'#ac8d65');
    metal.box(point(x,wheelHeight-.056,zz),point(.24,.049,.205),iron);
    for(const off of [-1,1])metal.stem(point(x+off*.083,wheelHeight-.062,zz),point(x+off*.083,wheelHeight+.044,zz),.016,.016,'#858976',7);
    for(let k=0;k<12;k++){
      const a=k*Math.PI/12,b=(k+1)*Math.PI/12;
      metal.stem(point(x+.112*Math.cos(a),wheelHeight+.112*Math.sin(a),zz),point(x+.112*Math.cos(b),wheelHeight+.112*Math.sin(b),zz),.020,.020,iron,6);
    }
  }
  // A broad receiver gathers the spill immediately behind the rising pockets.
  const pickup=point(x-.072,1.74,z-.52),elbow=point(x-.45,1.70,z-.92);
  f.box(point(x-.040,1.657,z-.456),point(1.07,.042,.39),'#947851');
  for(const sign of [-1,1])f.box(point(x-.040+sign*.523,1.707,z-.461),point(.046,.121,.402),'#a58a61');
  for(const dx of [-.351,.379])f.box(point(x+dx,1.695,z-.647),point(.33,.095,.039),'#967e58');
  water.box(point(x-.040,1.682,z-.456),point(1.008,.005,.353),'#91afa1');
  const into=point(tank.x,1.64,tank.z+.19);
  channel(f,water,pickup,elbow,.13);channel(f,water,elbow,into,.13);
  const middle=elbow.clone().lerp(into,.56);
  for(const sign of [-1,1])f.stem(point(middle.x+sign*.17,terrainHeight('meadow',middle.x+sign*.17,middle.z)-.04,middle.z),point(middle.x+sign*.17,middle.y-.11,middle.z),.042,.039,'#8a7256',6);
  const base=terrainHeight('meadow',tank.x,tank.z)-.22,top=tank.level+.11,course=(top-base)/5;
  for(let level=0;level<5;level++)for(let i=0;i<13;i++){
    const a=(i+(level%2)*.5)*tau/13,rad=tank.r-.042;
    stone.block(tank.x+rad*Math.sin(a),base+course*(level+.5),tank.z+rad*Math.cos(a),
      .322,course-.004,.216,['#a2a68f','#b2b29b','#a4a896','#bcb8a2'][Math.floor(r()*4)],{yaw:a,wear:.84});
  }
  for(let i=0;i<15;i++){
    const a=i*tau/15,rad=tank.r-.044;if(Math.cos(a)>.84&&Math.sin(a)>.2)continue;
    stone.block(tank.x+Math.sin(a)*rad,top+.026,tank.z+Math.cos(a)*rad,.279,.079,.242,'#c5c1a7',{yaw:a,wear:.77});
  }
  for(let i=0;i<16;i++){
    const a=i*tau/16,b=(i+1)*tau/16;
    water.triangle(point(tank.x,tank.level,tank.z),point(tank.x+.58*Math.cos(b),tank.level,tank.z+.58*Math.sin(b)),point(tank.x+.58*Math.cos(a),tank.level,tank.z+.58*Math.sin(a)),'#78988b');
  }
  const central=point(8.12,0,-14.6),source=point(tank.x,0,tank.z);
  const ends=PADDY_PLOTS.map(p=>point(p.x-p.width/2-.43,0,p.z));
  const between=point(8.67,0,-18.06);
  for(const [a,b] of [[source,central],[central,ends[0]],[ends[0],between],[between,ends[1]]]){
    const direction=b.clone().sub(a),n=Math.ceil(direction.length()/.67);
    for(let i=0;i<n;i++){
      const at=a.clone().lerp(b,(i+.5)/n);at.y=terrainHeight('meadow',at.x,at.z)+.014;
      stone.block(at.x,at.y-.009,at.z,.35,.054,.47,r()>.4?'#c0bda7':'#afb19b',{yaw:Math.atan2(direction.x,direction.z)+(r()-.5)*.29,wear:1.52});
    }
  }
}

export const wheelBlocks=(x,z)=>Math.hypot(x-tank.x,z-tank.z)<tank.r+.15;

export function createPaddyWheel(parent){
  const root=new THREE.Group();root.name='개울 양수 물레방아';parent.add(root);
  const timber=paintedTimber(),glass=makeMaterial(),metal=makeMaterial();metal.roughness=.62;metal.metalness=.58;
  const wood=timber.onBeforeCompile;
  timber.onBeforeCompile=shader=>{
    wood(shader);shader.vertexShader='varying float wheelElevation;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nwheelElevation=(modelMatrix*vec4(position,1.)).y;');
    shader.fragmentShader='varying float wheelElevation;\n'+shader.fragmentShader.replace('#include <alphamap_fragment>','#include <alphamap_fragment>\ndiffuseColor.rgb*=mix(vec3(.51,.57,.55),vec3(1.),smoothstep(-.75,-.33,wheelElevation));');
  };timber.customProgramCacheKey=()=>'waterwheel-wet-timber';
  const flowTime={value:0};glass.roughness=.37;glass.metalness=.09;
  glass.onBeforeCompile=shader=>{
    shader.uniforms.wheelFlow=flowTime;
    shader.vertexShader='varying vec2 flumePosition;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nflumePosition=position.xz;');
    shader.fragmentShader='varying vec2 flumePosition;uniform float wheelFlow;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\nfloat phase=flumePosition.y*18.0+flumePosition.x*3.6+wheelFlow; float glint=smoothstep(.84,1.0,sin(phase))*(1.0-smoothstep(.30,1.6,fwidth(phase))); diffuseColor.rgb+=vec3(.052,.070,.052)*glint;');
  };
  glass.customProgramCacheKey=()=>'namsae-flume-water';
  const body=new TimberForm(),water=new Form(),stone=new Stonework(randomSource(2953)),strap=new Form();supportsAndChannel(body,water,stone,strap);
  stone.mesh(root,'밑돌부터 덮개돌까지 쌓은 취수정',.66);
  const rotor=makeRotor(timber,metal),stand=body.mesh(timber,'물레방아 받침과 나무 물길'),sheet=water.mesh(glass,'급수로의 수면');
  root.add(stand,sheet,rotor,strap.mesh(metal,'축받이와 고정 쇠고리'));
  const discharge=wheelDischarge(root);
  const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  let phase=.16,speed=.26,time=0;discharge.update(phase,0);
  return {
    update(dt,conditions,plots){
      const open=plots?.some(p=>p.gate==='fill'),rain=conditions.weatherId==='rain';
      const step=Math.max(0,Math.min(.3,dt));
      speed=THREE.MathUtils.damp(speed,(open?.65:.26)*(rain?1.18:1),2.4,step);
      phase=(phase+step*speed*(reduced?.32:1))%tau;flowTime.value=phase*16;
      rotor.rotation.z=phase;time+=step;discharge.update(phase,reduced?0:time);
    },
    dispose(){
      discharge.dispose();root.removeFromParent();const materials=new Set();
      root.traverse(mesh=>{mesh.geometry?.dispose();if(mesh.material)materials.add(mesh.material);});
      materials.forEach(material=>material.dispose());root.clear();
    },
  };
}

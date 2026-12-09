import {staticPlantBatch} from './scenery-buffer-ranges.js';
import * as THREE from 'three';
import {Form,point,randomSource} from './model-form.js';
import {landscapeAtlas} from './landscape-atlas.js';
import {pressedGrassGLSL} from './grass-pressure.js';

const scan=landscapeAtlas(new URL('./art/wayside-clover.webp',import.meta.url),'토끼풀 소엽 세 장',4);
const up=point(0,1,0);

// Each small leaf has three leaflets on a single petiole. Map the photographs
// from their own midrib to their own margins, including the pale crescent.
function sprig(variant,fine){
  const form=new Form(),uv=[],rnd=randomSource(173+43*variant),pale='#dbe5c6';
  function plain(){while(uv.length/2<form.positions.length/3)uv.push(.76,.24);}
  function stalk(a,b,r1,r2,tone){
    if(fine)form.stem(a,b,r1,r2,tone,5);
    else if(Math.abs(a.y-b.y)>.007){
      const side=point(r1*.81,0,r1*.58);
      form.triangle(a.clone().sub(side),a.clone().add(side),b,tone);
    }
    plain();
  }
  function leaflet(at,angle,length,tile,lift,twist){
    const ix=form.positions.length/3,slices=fine?7:3,across=fine?4:1;
    const dx=Math.cos(angle),dz=Math.sin(angle),width=length*(.42+.035*Math.sin(angle));
    const tx=(tile%2)*.5,ty=(1-Math.floor(tile/2))*.5;
    for(let j=0;j<=slices;j++)for(let k=0;k<=across;k++){
      const t=j/slices,s=k/across*2-1,arc=Math.sin(Math.PI*t);
      const round=Math.pow(Math.max(0,Math.sin(Math.PI*Math.pow(t,.80))),.61)*(.61+.73*t);
      const lateral=s*width*(.015+round)*(1+.021*Math.cos(t*9*Math.PI));
      const notch=j===slices?length*.064*(1-Math.abs(s)):0;
      const along=length*t-notch+length*.022*s*t;
      const y=length*(lift*t+.22*arc-.08*t*t)+Math.abs(s)*round*width*.19+twist*lateral*t;
      form.positions.push(at.x+dx*along-dz*lateral,at.y+y,at.z+dz*along+dx*lateral);
      const n=point(-dx*(lift+.46*Math.cos(t*Math.PI))+.28*s*dz,1,-dz*(lift+.46*Math.cos(t*Math.PI))-.28*s*dx).normalize();
      form.normals.push(n.x,n.y,n.z);form.colors.push(.92+.06*t,.95+.05*t,.92+.06*t);
      uv.push(tx+.017+.466*k/across,ty+.017+.466*t);
      if(j&&k){const v=ix+j*(across+1)+k;form.indices.push(v-across-2,v-across-1,v-1,v-across-1,v,v-1);}
    }
  }
  const nodes=variant===2?4:3,roots=[];
  for(let node=0;node<nodes;node++){
    const f=node/(nodes-1)-.5;
    const at=point(f*.15,-.003,.020*Math.sin(f*3.5+variant));roots.push(at);
    if(node)stalk(roots[node-1],at,.0018,.0014,'#948366');
    const a=.37+variant+2.48*node+.36*rnd(),dx=Math.cos(a),dz=Math.sin(a);
    const h=.045+.046*rnd(),lean=.021+.029*rnd();
    const joint=at.clone().add(point(dx*lean*.23,h*.52,dz*lean*.23));
    const tip=at.clone().add(point(dx*lean,h,dz*lean));
    if(fine){stalk(at,joint,.0017,.0013,'#729354');stalk(joint,tip,.0013,.0010,'#718e55');}
    else stalk(at,tip,.0017,.0012,'#829b63');
    const length=.022+.013*rnd(),turn=a+.22*(rnd()-.5),tilt=rnd()*.5-.15;
    for(let k=0;k<3;k++)leaflet(tip,turn+(k===1?2.02:k===2?-2.07:0),length*(k ? .89 : 1.06),(node+k+variant)%3,
      tilt+(k?-.10:.06),.20*Math.sin(a+k));
    if(variant!==1||node!==1)continue;
    const head=at.clone().add(point(-dx*.025,h+.038,-dz*.025));
    stalk(at,head,.0015,.0012,'#83a268');
    // The older florets hang below the younger upright ones.
    const count=fine?36:5;
    for(let j=0;j<count;j++){
      const q=(j+.5)/count,heading=j*2.399963,w=1-2*q,rr=Math.sqrt(1-w*w);
      const radial=point(Math.cos(heading),0,Math.sin(heading)),side=point(-radial.z,0,radial.x);
      const start=head.clone().addScaledVector(radial,.005*rr);start.y+=w*.004;
      const tip=start.clone().addScaledVector(radial,.0065*rr);tip.y+=w*.009+.001;
      const middle=start.clone().lerp(tip,.57).addScaledVector(radial,.0018);
      const tint=q>.79?'#b49f88':q>.58?'#e0d2bd':pale;
      const left=middle.clone().addScaledVector(side,.0021),right=middle.clone().addScaledVector(side,-.0021);
      form.triangle(start,left,tip,tint);form.triangle(start,tip,right,tint);plain();
    }
  }
  const geom=new THREE.BufferGeometry();geom.setIndex(form.indices);
  for(const [name,values,size] of [['position',form.positions,3],['color',form.colors,3],['normal',form.normals,3],['uv',uv,2]])geom.setAttribute(name,new THREE.Float32BufferAttribute(values,size));
  geom.computeBoundingSphere();return geom;
}

export function vergeClover(parent,pressure){
  const material=new THREE.MeshStandardMaterial({map:scan(),vertexColors:true,roughness:.83,side:THREE.DoubleSide});
  const wind={value:0},force={value:1};let sparse=false,winter=false;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,pressure.uniforms,{cloverTime:wind,cloverWind:force});
    shader.vertexShader=pressedGrassGLSL+'uniform float cloverTime,cloverWind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec2 origin=instanceMatrix[3].xz;
      float stem=max(position.y,0.);
      transformed.x+=stem*stem*cloverWind*(.39*sin(cloverTime*1.81+origin.x*.85+origin.y*.72)+.17*sin(cloverTime*2.45+origin.y));
      vec3 bend=grassImpression(origin);
      vec3 leaning=vec3(bend.x,-.57*bend.z,bend.y);
      transformed+=stem*min(1.,stem*18.)*(transpose(mat3(instanceMatrix))*leaning)*.53;`);
  };
  material.customProgramCacheKey=()=>'creeping-white-clover';
  const root=new THREE.Group();root.name='낮게 퍼지는 토끼풀';parent.add(root);
  const sites=[[],[],[]],batches=[],lastEye=point(Infinity,0,0),lastDirection=point(0,0,0);
  const clip=new THREE.Matrix4(),frustum=new THREE.Frustum(),direction=new THREE.Vector3(),bound=new THREE.Sphere();
  const lens=new THREE.Matrix4();
  root.userData.setSeason=season=>{winter=season==='winter';root.visible=!winter;lastEye.x=Infinity;material.color.set(season==='autumn'?'#dbce9e':season==='summer'?'#e2ebd1':'#ffffff');};
  root.userData.setSceneryLight=on=>{sparse=on;lastEye.x=Infinity;};
  const matrix=new THREE.Matrix4(),along=point(0,0,0),side=point(0,0,0);
  function add(x,z,ground,yaw,scale,variant){
    const sx=(ground(x+.05,z)-ground(x-.05,z))/.1,sz=(ground(x,z+.05)-ground(x,z-.05))/.1;
    const co=Math.cos(yaw),si=Math.sin(yaw);
    // Runners lie on the hillside, while petioles rise towards the light.
    along.set(co,co*sx-si*sz,-si).multiplyScalar(scale);
    side.set(si,si*sx+co*sz,co).multiplyScalar(scale);
    const at=point(x,ground(x,z)+.001,z);
    matrix.makeBasis(along,up.clone().multiplyScalar(scale),side).setPosition(at);sites[variant].push({at,matrix:matrix.clone()});
  }
  function finish(){
    for(const [variant,copies] of sites.entries()){
      if(!copies.length)continue;
      batches[variant]=[true,false].map(fine=>{
        const mesh=new THREE.InstancedMesh(sprig(variant,fine),material,copies.length);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.receiveShadow=true;mesh.frustumCulled=false;
        mesh.name='토끼풀 포복줄기와 잎';mesh.count=0;root.add(mesh);return staticPlantBatch(mesh);
      });
    }
    root.userData.cameraPreviewMesh=()=>root.children[0];
  }
  function frame(camera){
    if(winter)return;
    camera.getWorldDirection(direction);
    if(lastEye.distanceToSquared(camera.position)<.09**2&&lastDirection.dot(direction)>.9997&&lens.equals(camera.projectionMatrix))return;
    lastEye.copy(camera.position);lastDirection.copy(direction);lens.copy(camera.projectionMatrix);
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(clip);
    const maximum=(sparse?7.5:10.5)**2,close=(sparse?1.24:1.84)**2;
    for(const [variant,copies] of sites.entries()){
      const pair=batches[variant];if(!pair)continue;
      for(const b of pair)b.begin();
      for(let i=0;i<copies.length;i++){
        const {at,matrix}=copies[i],distance=camera.position.distanceToSquared(at);
        if(distance>maximum||sparse&&i%3===1)continue;
        bound.center.copy(at);bound.radius=.32+distance*.002;
        if(!frustum.intersectsSphere(bound))continue;
        pair[distance<close?0:1].add(matrix);
      }
      for(const b of pair)b.finish();
    }
  }
  return {add,finish,frame,wind(t,rain){wind.value=t;force.value=rain?1.65:.84;}};
}

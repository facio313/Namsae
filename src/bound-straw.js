import * as THREE from 'three';
import {landscapeAtlas} from './landscape-atlas.js';
import {point,randomSource} from './model-form.js';

const tau=2*Math.PI,ink=new THREE.Color(),up=point(0,1,0),side=point(0,0,1);
const photograph=landscapeAtlas(new URL('./art/bound-reed-fibres.webp',import.meta.url),'촬영한 마른 갈대의 섬유와 골',4);
export function strawMaterial(){
  const image=photograph();image.wrapS=image.wrapT=THREE.RepeatWrapping;image.colorSpace=THREE.NoColorSpace;
  const m=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.89}),wet={value:0};m.userData.moisture=wet;
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{culmImage:{value:image},culmWet:wet});
    shader.vertexShader='attribute vec3 strand;varying vec3 fibre;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfibre=strand;');
    shader.fragmentShader='varying vec3 fibre;uniform sampler2D culmImage;uniform float culmWet;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 fibreScan=texture2D(culmImage,fibre.xy).rgb;
      if(fibre.z<1.5)diffuseColor.rgb*=exp2((fibreScan.r-.50)*(fibre.z<.5?2.02:.98));
      else if(fibre.z<2.5){
        float twist=fibre.x*182.+fibre.y*68.;
        diffuseColor.rgb*=.91+.23*cos(twist)*(1.-smoothstep(.37,1.7,fwidth(twist)));
      }
      diffuseColor.rgb*=mix(vec3(1.),vec3(.66,.64,.58),culmWet);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        if(fibre.z<1.5){
          vec3 gx=dFdx(-vViewPosition),gy=dFdy(-vViewPosition),n1=cross(gy,normal),n2=cross(normal,gx);
          vec2 dx=dFdx(fibre.xy),dy=dFdy(fibre.xy);vec3 b1=n1*dx.x+n2*dy.x,b2=n1*dx.y+n2*dy.y;
          float norm=max(dot(b1,b1),dot(b2,b2));vec2 tilt=(fibreScan.gb*2.-1.)*(fibre.z<.5?.68:.30);
          normal=normalize(normal+(b1*tilt.x+b2*tilt.y)*inversesqrt(max(.00000001,norm)));
        }`);
  };
  m.customProgramCacheKey=()=>'scanned-bound-culms';return m;
}
class Canes{
  constructor(){this.p=[];this.n=[];this.col=[];this.fib=[];this.ix=[];}
  vertex(at,normal,tone,light,u,v,part){
    this.p.push(at.x,at.y,at.z);this.n.push(normal.x,normal.y,normal.z);ink.set(tone);
    this.col.push(ink.r*light,ink.g*light,ink.b*light);this.fib.push(u,v,part);
    return this.p.length/3-1;
  }
  tube(points,widths,tone,{sides=5,part=1,offset=0,scaleU=.017,hollow=false}={}){
    const first=this.p.length/3;let advance=0;
    for(let j=0;j<points.length;j++){
      const current=points[j],tangent=points[Math.min(j+1,points.length-1)].clone().sub(points[Math.max(0,j-1)]).normalize();
      const left=tangent.clone().cross(Math.abs(tangent.y)>.88?side:up).normalize(),front=tangent.clone().cross(left).normalize();
      if(j)advance+=current.distanceTo(points[j-1]);
      for(let k=0;k<=sides;k++){
        const a=k/sides*tau,n=left.clone().multiplyScalar(Math.cos(a)).addScaledVector(front,Math.sin(a));
        const rr=widths[j]*(1+.035*Math.sin(3*a+offset*9));
        this.vertex(current.clone().addScaledVector(n,rr),n,tone,.93+.06*Math.sin(a*3+j*.24+offset),offset+k/sides*scaleU,offset*1.75+advance*1.67,part);
        if(j&&k){const i=first+j*(sides+1)+k;this.ix.push(i-sides-2,i-sides-1,i,i-sides-2,i,i-1);}
      }
      if(hollow&&(j===points.length-1||hollow===true&&j===0)){
        // Annular end grain stays distinct from the dark mouth of the stalk.
        // Append only after the grid so longitudinal ring indices remain contiguous.
        (this.ends??=[]).push({at:current.clone(),tangent:tangent.clone().multiplyScalar(j===0?-1:1),left,front,rad:widths[j],sides,offset});
      }
    }
  }
  mesh(){
    for(const {at,tangent,left,front,rad,sides,offset} of this.ends??[]){
      const c=at.clone().addScaledVector(tangent,-rad*.86),start=this.p.length/3;
      for(let k=0;k<=sides;k++){
        const a=k/sides*tau,n=left.clone().multiplyScalar(Math.cos(a)).addScaledVector(front,Math.sin(a));
        const rr=rad*(1+.035*Math.sin(3*a+offset*9));
        this.vertex(at.clone().addScaledVector(n,rr),tangent,'#d7c398',1,0,0,3);
        this.vertex(at.clone().addScaledVector(n,rr*.65),tangent,'#a18d66',1,0,0,3);
        this.vertex(c.clone().addScaledVector(n,rr*.53),n.clone().negate(),'#705b41',1,0,0,3);
        if(k){const i=start+k*3;this.ix.push(i-3,i,i-2,i-2,i,i+1,i-2,i+1,i-1,i-1,i+1,i+2);}
      }
    }
    const g=new THREE.BufferGeometry();
    for(const [attr,values] of [['position',this.p],['normal',this.n],['color',this.col],['strand',this.fib]])g.setAttribute(attr,new THREE.Float32BufferAttribute(values,3));
    g.setIndex(this.ix);g.computeBoundingSphere();return g;
  }
}
const straw=['#ac8b52','#c8a667','#b19561','#cbbb88','#a48c5e','#cdac70','#ad9a68'];
const reed=['#aa9168','#baa37d','#998771','#b6a47f','#a29171','#c5b08e'];
export function boundSheaf(seed=1381,coastal=false,detail=true){
  const f=new Canes(),r=randomSource(seed),palette=coastal?reed:straw;
  const envelope=x=>1.09-.23*Math.exp(-(((x+.145)/.072)**2))-.20*Math.exp(-(((x-.12)/.068)**2));
  const center=x=>point(x,.014*Math.sin(x*5.1)+.028*x*x,.013*Math.sin(x*4.1+.3));
  const knots=[-.32,-.235,-.15,-.08,.045,.12,.19,.33],base=knots.map(center);
  f.tube(base,knots.map(x=>.072*envelope(x)),palette[2],{sides:23,part:0,scaleU:1.18,offset:.29});
  const outer=detail?43:15;
  for(let i=0;i<outer;i++){
    const a=i*tau/outer+(r()-.5)*.105,w=.0036+.0029*r(),off=.061+.017*r(),twist=(r()-.5)*.38;
    const last=.34+.065*r(),first=-.33-.045*r(),path=[first,-.245,-.15,-.066,.048,.12,.214,last];
    const pts=path.map(x=>{
      const p=center(x),s=envelope(x)*off,b=a+twist*x+.052*Math.sin(x*8.4+a);
      return p.add(point(0,Math.cos(b)*s*(.93+.04*r()),Math.sin(b)*s));
    });
    const node=Math.floor(r()*5)+1;
    f.tube(pts,path.map((_,j)=>w*(j===node?1.19:1-j*.022)),palette[i%palette.length],{sides:5,offset:r(),hollow:true});
    if(detail&&i%4===0){
      const q=pts[node],qq=q.clone().lerp(pts[node+1],.074);
      f.tube([q,qq],[w*1.17,w*1.09],palette[(i+2)%palette.length],{sides:5,offset:r()});
    }
  }
  // The compact interior exposes many cut ends inside its loose envelope.
  const mouths=detail?47:19;
  for(const sign of [-1,1])for(let i=0;i<mouths;i++){
    const a=i*2.39996,w=.0044+.0027*r(),off=.069*Math.sqrt((i+.5)/mouths),x=sign*(.319+.041*r()),o=center(x);
    const at=o.add(point(0,Math.cos(a)*off,Math.sin(a)*off));
    f.tube([at.clone().add(point(-sign*.032,0,0)),at],[w,w*.94],palette[i%palette.length],{sides:detail?5:4,offset:r(),hollow:'end'});
  }
  for(const cx of [-.15,.12]){
    const pts=[],turns=2.25,steps=detail?40:22;
    for(let i=0;i<=steps;i++){
      const t=i/steps,a=tau*t*turns+.48,x=cx+(t-.5)*.024,rad=.0805*envelope(x);
      pts.push(center(x).add(point(0,rad*Math.cos(a),rad*Math.sin(a))));
    }
    f.tube(pts,pts.map(()=>.0036),'#836e4a',{sides:5,part:2,scaleU:1});
    const knot=pts[steps-3];f.tube([knot,knot.clone().add(point(.021,-.012,.007)),knot.clone().add(point(.044,-.024,.012))],[.004,.0037,.0022],'#a18d62',{part:2});
  }
  return f.mesh();
}
export function storeSheaves(h,sites,{coastal=false}={}){
  const material=strawMaterial(),seed=coastal?1987:2752,far=boundSheaf(seed,coastal,false),mesh=new THREE.InstancedMesh(far,material,sites.length),dummy=new THREE.Object3D();
  let near=null;
  for(let i=0;i<sites.length;i++){
    const [x,z,layer,yaw,length]=sites[i];
    dummy.position.set(x,h.height(x,z)+.073+layer*.118,z);dummy.rotation.set(.026*Math.sin(i),yaw,.019*Math.cos(i));dummy.scale.set(length,1,1);
    dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
  }
  mesh.name=coastal?'갯밭의 마른 갈대 다발':'고산 화단 덮개용 짚';mesh.castShadow=mesh.receiveShadow=true;mesh.computeBoundingSphere();h.local.add(mesh);
  const at=new THREE.Vector3();mesh.getWorldPosition(at);at.x+=sites[0][0];at.y+=h.height(sites[0][0],sites[0][1]);at.z+=sites[0][1];
  h.cameraViews.push(camera=>{
    const nearView=camera.position.distanceToSquared(at)<(mesh.geometry===near?3.19:2.8)**2;
    if(nearView&&!near)near=boundSheaf(seed,coastal);
    mesh.geometry=nearView?near:far;
  });
  mesh.addEventListener('dispose',()=>{(mesh.geometry===far?near:far)?.dispose();});
  h.timers.push((_,c)=>material.userData.moisture.value=(c?.wetness??0)*(coastal?.83:.21));
}
export function wovenReedFence(h){
  const f=new Canes(),r=randomSource(55381),stakes=[];
  for(let i=0;i<5;i++){
    const x=-.48+.96*i,z=-2.77+.11*Math.sin(i*.75),ground=h.height(x,z),at=point(x,ground-.036,z);
    const top=point(x+.055*(r()-.5),ground+.81+.14*r(),z+.060*(r()-.5));
    stakes.push({x,z,ground,top});f.tube([at,at.clone().lerp(top,.54),top],[.031,.029,.025],reed[i],{sides:9,hollow:true,offset:r()});
  }
  for(let j=0;j<12;j++){
    const phase=(j%2?1:-1),tint=reed[j%reed.length],points=[],radii=[];
    for(let i=0;i<=40;i++){
      const t=i/40*4,index=Math.min(3,Math.floor(t)),u=t-index,a=stakes[index],b=stakes[index+1];
      const x=a.x+(b.x-a.x)*u,z=a.z+(b.z-a.z)*u+phase*.046*Math.cos(t*Math.PI);
      points.push(point(x,h.height(x,z)+.13+j*.052+.012*Math.sin(t*3.8+j*.41),z));
      radii.push((.0087+.0041*(1-i/40))*(1+.17*Number(i%6===0)));
    }
    f.tube(points,radii,tint,{sides:6,hollow:true,offset:r()});
  }
  for(const [i,p] of stakes.entries())for(const y of [.21,.65]){
    const pts=[];
    for(let k=0;k<=29;k++){
      const a=k/29*tau*2.2,x=p.x+.039*Math.cos(a),z=p.z+.060*Math.sin(a);
      pts.push(point(x,p.ground+y+.018*k/29,z));
    }
    f.tube(pts,pts.map(()=>.0034),i%2?'#948362':'#897858',{sides:4,part:2});
  }
  const mat=strawMaterial(),m=new THREE.Mesh(f.mesh(),mat);m.name='엇갈려 엮은 갈대 바람막이';m.castShadow=m.receiveShadow=true;h.local.add(m);
  h.timers.push((_,c)=>mat.userData.moisture.value=c?.wetness??0);
}

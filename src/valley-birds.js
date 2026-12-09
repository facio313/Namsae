import * as THREE from 'three';
import {birdGeometry,birdSpecies} from './valley-bird-anatomy.js';

const courses={
  meadow:{count:5,scale:.30,period:19.3,spacing:.028,beat:5.8,bank:.63,
    points:[[-14,8.8,-5],[-8,6.7,.4],[-2,3.4,.2],[4,2.85,-2],[10,4.65,-5],[13,6.7,-10],
      [7,3.55,-10],[1,2.65,-9.6],[-5,3.15,-10.9],[-13,6.5,-12.4]]},
  coast:{count:6,scale:.60,period:28.4,spacing:.024,beat:2.20,bank:1.60,
    points:[[-15,8.5,-3],[-6,6.9,1],[3,4.9,.2],[12,6.2,-4],[15,6.7,-13],[7,5.55,-23],
      [-6,4.7,-28],[-19,6.2,-22],[-22,8.8,-11]]},
  highland:{count:3,scale:.63,period:35.8,spacing:.105,beat:2.74,bank:2.05,
    points:[[-16,12.2,-10],[-9,7.25,-9.7],[-3,4.15,-8.9],[3,3.20,-8.35],[9,4.36,-7.0],[16,8.8,-10],
      [20,13.2,-23],[8,10.05,-35],[-6,8.30,-37],[-18,11.2,-25]]},
};
const TAU=Math.PI*2,wrap=n=>n-Math.floor(n);

function featherMaterial(){
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  material.name='정원 새의 날개깃';
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute float birdPart; attribute vec4 featherPose;
      vec3 rollFeather(vec3 p,float a){
        float c=cos(a),s=sin(a);return vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z);
      }
      vec3 pitchFeather(vec3 p,float a){
        float c=cos(a),s=sin(a);return vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z);
      }
      vec3 birdWing(vec3 p,bool direction){
        if(abs(birdPart)>.45&&abs(birdPart)<1.5){
          float side=sign(birdPart),fold=smoothstep(.39,.67,abs(position.x));
          vec3 wrist=direction?vec3(0.0):vec3(side*.50,.044,.040);
          vec3 root=direction?vec3(0.0):vec3(side*.050,.012,0.0);
          p=rollFeather(p-wrist,side*featherPose.y*fold)+wrist;
          return rollFeather(p-root,side*featherPose.x)+root;
        }
        if(birdPart>1.5){
          vec3 base=direction?vec3(0.0):vec3(0.0,.014,-.205);
          p-=base;if(!direction)p.x*=featherPose.z;
          return pitchFeather(p,featherPose.w)+base;
        }
        return p;
      }`)
      .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=birdWing(objectNormal,true);')
      .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=birdWing(transformed,false);');
  };
  return material;
}

// Speed follows the length of the path. A look-ahead gives the body its
// pitch and its bank into the next turn; +Z is the beak, never the tail.
export function valleyFlight(region,random){
  const c=courses[region],path=new THREE.CatmullRomCurve3(c.points.map(p=>new THREE.Vector3(...p)),true);
  const members=Array.from({length:c.count},(_,i)=>({
    lag:i*c.spacing+random()*.007,side:(i%2?1:-1)*(.26+random()*.64),rise:(random()-.5)*.44,
    phase:random()*TAU,rate:.94+random()*.12,scale:c.scale*(.93+.13*random()),
  }));
  const p=new THREE.Vector3(),ahead=new THREE.Vector3(),previous=new THREE.Vector3();
  const forward=new THREE.Vector3(),tangent=new THREE.Vector3(),priorTangentPoint=new THREE.Vector3();
  const pose=new THREE.Object3D();
  pose.rotation.order='YXZ';
  const wing=new THREE.Vector4();
  function locate(t,m,target){
    const curveT=path.getUtoTmapping(wrap(t-m.lag));
    path.getPoint(curveT,target);
    // Reuse vectors for the finite difference used by Curve.getTangent.
    path.getPoint(Math.max(0,curveT-.0001),priorTangentPoint);
    path.getPoint(Math.min(1,curveT+.0001),tangent).sub(priorTangentPoint).normalize();
    const a=t*TAU+m.phase,spread=.72+.28*Math.sin(a*.99);
    target.x+=tangent.z*m.side*spread;target.z-=tangent.x*m.side*spread;
    target.y+=m.rise+.16*Math.sin(a*2.0);
  }
  function sample(index,time,reduced=false){
    const m=members[index],u=time/c.period+.142;
    locate(u,m,p);locate(u+.0015,m,ahead);locate(u-.0015,m,previous);
    forward.subVectors(ahead,previous).normalize();
    const yaw=Math.atan2(forward.x,forward.z),pitch=-Math.asin(forward.y);
    const right=Math.atan2(ahead.x-p.x,ahead.z-p.z),left=Math.atan2(p.x-previous.x,p.z-previous.z);
    const bend=Math.atan2(Math.sin(right-left),Math.cos(right-left))/.003/c.period;
    const bank=THREE.MathUtils.clamp(-Math.atan(bend*c.bank),-.76,.76);
    const bout=time*(region==='meadow'?.196:region==='coast'?.106:.093)+m.phase*.12;
    const wave=.5+.5*Math.sin(bout*TAU),drive=THREE.MathUtils.smoothstep(wave,region==='meadow'?.19:region==='coast'?.53:.78,.94);
    const cycle=time*c.beat*m.rate*TAU+m.phase,power=(reduced?.52:1)*drive;
    const a=.113+power*(.13+.61*Math.sin(cycle)),flex=-.076+power*(-.13+.39*Math.sin(cycle-1.11));
    const spread=region==='highland'?.90+Math.abs(bank)*.41:1-.18*drive;
    wing.set(a,flex,spread,.035+.10*Math.sin(bout*TAU)+.055*Math.abs(bank));
    pose.position.copy(p);pose.position.y+=power*.035*Math.sin(cycle-1.23);
    pose.rotation.set(pitch+.028*power*Math.cos(cycle),yaw,bank,'YXZ');
    pose.scale.setScalar(m.scale);pose.updateMatrix();
    return pose;
  }
  return {count:c.count,sample,wing};
}

export function createValleyBirds(parent,region,random){
  const group=new THREE.Group();group.name='valley-birds';parent.add(group);
  const flight=valleyFlight(region,random),geometry=birdGeometry(region);
  const pose=new THREE.InstancedBufferAttribute(new Float32Array(flight.count*4),4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('featherPose',pose);
  const mesh=new THREE.InstancedMesh(geometry,featherMaterial(),flight.count);
  mesh.name=birdSpecies[region].name+' 무리';mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,10,-10),43);group.add(mesh);
  const reduced=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
  function update(time){
    if(!group.visible)return;
    for(let i=0;i<flight.count;i++){
      const bird=flight.sample(i,time,!!reduced?.matches),w=flight.wing;
      mesh.setMatrixAt(i,bird.matrix);pose.setXYZW(i,w.x,w.y,w.z,w.w);
    }
    mesh.instanceMatrix.needsUpdate=true;pose.needsUpdate=true;
  }
  update(0);return update;
}

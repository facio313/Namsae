import * as THREE from 'three';
import {PADDY_WHEEL} from './rice-paddy-layout.js';
const tau=Math.PI*2,n=16;
const height=.51,radius=1.39;
// Water stays level as a bucket rises. At the crest it is led out through
// the open back of the pocket into the stationary receiver beside the rim.
export function wheelDischarge(parent){
  const g=new THREE.BufferGeometry(),p=new THREE.Float32BufferAttribute((n*4+2*16)*3,3).setUsage(THREE.DynamicDrawUsage);
  const color=new THREE.Float32BufferAttribute((n*4+2*16)*3,3),idx=[];
  for(let j=0;j<n;j++){const k=j*4;idx.push(k,k+1,k+2,k,k+2,k+3);for(let i=0;i<4;i++)color.setXYZ(k+i,.29,.44,.37);}
  const start=n*4;
  for(let j=0;j<16;j++){
    const k=start+j*2;if(j<15)idx.push(k,k+1,k+2,k+1,k+3,k+2);
    for(let i=0;i<2;i++)color.setXYZ(k+i,.51+.23*(j/15)**2,.69+.09*j/15,.61+.14*j/15);
  }
  g.setIndex(idx);g.setAttribute('position',p);g.setAttribute('color',color);
  g.boundingSphere=new THREE.Sphere(new THREE.Vector3(PADDY_WHEEL.x,height,PADDY_WHEEL.z),1.9);
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.23,metalness:.18,transparent:true,opacity:.72,depthWrite:false,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(g,m);mesh.name='바가지에서 홈통으로 넘는 물';mesh.renderOrder=3;parent.add(mesh);
  const origin=new THREE.Vector3(),pos=new THREE.Vector3(),landing=new THREE.Vector3();
  const smooth=THREE.MathUtils.smoothstep;
  function update(phase,time){
    let pouring=0,stream=0;
    for(let j=0;j<n;j++){
      const a=(phase+j*tau/n+tau)%tau,b=a>Math.PI?a-tau:a;
      // The buckets fill on the ascending side, tip at the crest, and
      // descend empty on the other side.
      const fill=smooth(b,-1.72,-1.02)*(1-smooth(b,1.46,1.91));
      const k=j*4,x=PADDY_WHEEL.x+Math.cos(a)*radius,y=height+Math.sin(a)*radius;
      const w=fill*(.060+.015*Math.cos(a)),d=.22*fill;
      p.setXYZ(k,x-w,y+.014,PADDY_WHEEL.z-d);p.setXYZ(k+1,x-w,y+.014,PADDY_WHEEL.z+d);
      p.setXYZ(k+2,x+w,y+.014,PADDY_WHEEL.z+d);p.setXYZ(k+3,x+w,y+.014,PADDY_WHEEL.z-d);
      const discharge=smooth(b,1.36,1.55)*(1-smooth(b,1.68,1.92));
      if(discharge>pouring){pouring=discharge;stream=j;}
    }
    const angle=phase+stream*tau/n;
    origin.set(PADDY_WHEEL.x+Math.cos(angle)*radius,height+Math.sin(angle)*radius-.009,PADDY_WHEEL.z-.270);
    landing.set(origin.x-.024,1.682,PADDY_WHEEL.z-.44);
    for(let j=0;j<16;j++){
      const t=j/15;pos.lerpVectors(origin,landing,t);pos.y+=.049*Math.sin(t*Math.PI);
      const half=pouring*(.027-.015*t)*(1+.17*Math.sin(t*18-time*12));
      p.setXYZ(start+2*j,pos.x-half,pos.y,pos.z);p.setXYZ(start+2*j+1,pos.x+half,pos.y+.004*Math.sin(j+time*8),pos.z);
    }
    p.needsUpdate=true;g.computeVertexNormals();
  }
  return {update,dispose(){g.dispose();m.dispose();mesh.removeFromParent();}};
}

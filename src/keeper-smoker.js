import {BufferGeometry,DynamicDrawUsage,Float32BufferAttribute,LOD,Object3D,Points,PointsMaterial,Vector3} from 'three';

export function createKeeperSmoke(root,wrist){
  const count=5,particles=Array.from({length:count},()=>({age:2,x:0,y:0,z:0,dx:0,dy:0,dz:0}));
  const position=new Float32BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage);
  const shape=new Float32BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage);
  const geometry=new BufferGeometry();geometry.setAttribute('position',position);geometry.setAttribute('puff',shape);
  const material=new PointsMaterial({color:'#c9c6af',size:.135,transparent:true,depthWrite:false,fog:true});
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 puff; varying vec2 vSoftPuff;')
      .replace('gl_PointSize = size;','vSoftPuff=puff.yz; gl_PointSize = size*puff.x;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vSoftPuff;')
      .replace('#include <alphatest_fragment>',`vec2 p=gl_PointCoord-.5;
        p.x+=.07*sin(6.0*p.y+vSoftPuff.y);
        float edge=dot(p*vec2(2.0,2.15),p*vec2(2.0,2.15));
        diffuseColor.a*=vSoftPuff.x*(1.0-smoothstep(.08,1.0,edge));
        if(diffuseColor.a<.004)discard;
        #include <alphatest_fragment>`);
  };
  const cloud=new Points(geometry,material);cloud.frustumCulled=false;cloud.raycast=()=>{};
  const level=new LOD();level.name='훈연기에서 피어나는 연기';level.addLevel(cloud,0);level.addLevel(new Object3D(),7.4,.10);
  level.visible=false;root.add(level);
  const tip=new Vector3(),direction=new Vector3();
  let head=0,since=1;
  function update(dt,work,phase){
    since+=dt;
    const pumping=Math.cos(phase*1.87)>.34;
    if(work>.72&&pumping&&since>.21){
      root.worldToLocal(wrist.localToWorld(tip.set(.028,.083,.149)));
      root.worldToLocal(wrist.localToWorld(direction.set(.045,.103,.197)));
      direction.sub(tip).normalize();
      const particle=particles[head];
      particle.x=tip.x;particle.y=tip.y;particle.z=tip.z;particle.age=0;
      particle.dx=direction.x*.19;particle.dy=.12+direction.y*.10;particle.dz=direction.z*.15;
      head=(head+1)%count;since=0;
    }
    let alive=false;
    for(let i=0;i<count;i++){
      const p=particles[i];p.age+=dt;
      if(p.age>=1.05){shape.setXYZ(i,0,0,i);continue;}
      alive=true;
      const t=p.age/1.05;
      p.x+=(p.dx*(1-t)+.027*Math.sin(phase+i))*dt;
      p.y+=(p.dy+.085*t)*dt;p.z+=p.dz*(1-t)*dt;
      position.setXYZ(i,p.x,p.y,p.z);
      shape.setXYZ(i,.26+.85*t,.19*Math.sin(Math.PI*t)**.8,i+.79*phase);
    }
    level.visible=alive;
    if(alive){position.needsUpdate=true;shape.needsUpdate=true;}
  }
  return {update,dispose(){level.removeFromParent();geometry.dispose();material.dispose();}};
}

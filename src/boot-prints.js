import * as THREE from 'three';

const surfaces={
  snow:{color:0x777e83,seconds:52,strength:.63},
  mud:{color:0x3e3023,seconds:32,strength:.64},
  sand:{color:0x8f744e,seconds:30,strength:.70},
  basalt:{color:0x53483c,seconds:23,strength:.72},
};
const capacity=96;

// A single ground-aligned batch holds the rounded toe, separated heel and
// tread cuts of both boots. Individual marks lose contrast as their soil dries.
export function createBootPrints(){
  let mesh=null,cursor=0,age=0,lastFade=0;
  const right=new THREE.Vector3(),up=new THREE.Vector3(),forward=new THREE.Vector3(),matrix=new THREE.Matrix4();
  const tint=new THREE.Color();
  function create(){
    const geometry=new THREE.PlaneGeometry(.211,.277);geometry.rotateX(-Math.PI/2);
    geometry.setAttribute('stampTime',new THREE.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage));
    const material=new THREE.ShaderMaterial({
      uniforms:{age:{value:0}},transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
      vertexShader:`attribute vec3 stampTime;
        uniform float age;
        varying vec2 sole;
        varying vec3 shade;
        varying float contrast;
        void main(){
          sole=vec2(stampTime.z<0.0?1.0-uv.x:uv.x,uv.y);shade=instanceColor;
          float life=(age-stampTime.x)/max(1.0,stampTime.y);
          contrast=abs(stampTime.z)*(1.0-smoothstep(.38,1.0,life));
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);
        }`,
      fragmentShader:`varying vec2 sole;
        varying vec3 shade;
        varying float contrast;
        float box(vec2 p,vec2 halfsize,float radius){
          vec2 corner=abs(p)-halfsize+radius;
          return length(max(corner,0.0))+min(max(corner.x,corner.y),0.0)-radius;
        }
        void main(){
          vec2 p=sole-0.5;
          float toeWidth=mix(.39,.30,smoothstep(-.27,.04,p.y));
          float toe=box(p-vec2(-.028,-.208),vec2(toeWidth,.232),.194);
          float shank=box(p-vec2(.098,-.004),vec2(.174,.093),.078);
          float heel=box(p-vec2(.018,.306),vec2(.257,.124),.09);
          float edge=min(min(toe,shank),heel);
          float print=1.0-smoothstep(-.012,.044,edge);
          float toeGroove=abs(mod(p.y+.51+.26*abs(p.x),.161)-.0805);
          float heelGroove=abs(p.y-.309+.055*p.x);
          float groove=1.0-smoothstep(.010,.030,p.y>.14?heelGroove:toeGroove);
          float alpha=contrast*print*(1.0-.31*groove);
          if(alpha<.008)discard;
          gl_FragColor=vec4(shade,alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const batch=new THREE.InstancedMesh(geometry,material,capacity);
    batch.name='Gardener boot impressions';batch.count=0;batch.frustumCulled=false;batch.renderOrder=2;
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    batch.setColorAt(0,tint.setHex(0xffffff));batch.instanceColor.setUsage(THREE.DynamicDrawUsage);
    return batch;
  }
  function stamp(parent,step,surface,height){
    const type=surfaces[surface];if(!type)return;
    const {x,z,yaw,left}=step,y=height(x,z);
    if(!Number.isFinite(y))return;
    mesh??=create();if(mesh.parent!==parent)parent.add(mesh);
    const d=.07,dx=(height(x+d,z)-height(x-d,z))/(2*d),dz=(height(x,z+d)-height(x,z-d))/(2*d);
    const sy=Math.sin(yaw),cy=Math.cos(yaw);
    right.set(cy,dx*cy-dz*sy,-sy).normalize();forward.set(sy,dx*sy+dz*cy,cy);
    up.crossVectors(forward,right).normalize();forward.crossVectors(right,up).normalize();
    matrix.makeBasis(right,up,forward);
    matrix.setPosition(x,y+.011,z);mesh.setMatrixAt(cursor,matrix);
    tint.setHex(type.color);if(left)tint.multiplyScalar(.94);
    mesh.setColorAt(cursor,tint);
    const strength=type.strength*(step.impact??1);
    mesh.geometry.attributes.stampTime.setXYZ(cursor,age,type.seconds,left?-strength:strength);
    mesh.geometry.attributes.stampTime.needsUpdate=true;mesh.instanceColor.needsUpdate=true;mesh.instanceMatrix.needsUpdate=true;
    mesh.count=Math.min(capacity,mesh.count+1);cursor=(cursor+1)%capacity;
    lastFade=Math.max(lastFade,age+type.seconds);mesh.visible=true;
  }
  function update(seconds){
    if(!mesh?.visible)return;
    age+=seconds;mesh.material.uniforms.age.value=age;
    if(age>=lastFade)clear();
  }
  function clear(){
    if(mesh){mesh.removeFromParent();mesh.visible=false;mesh.count=0;mesh.material.uniforms.age.value=0;}
    age=0;lastFade=0;cursor=0;
  }
  return {stamp,update,clear,dispose(){clear();if(mesh){mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();mesh=null;}}};
}

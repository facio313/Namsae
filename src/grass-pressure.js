import {Vector4} from 'three';

export const pressedGrassGLSL=`
uniform vec4 grassFeet[4];
uniform float grassNearFeet;
vec3 grassImpression(vec2 root){
  vec3 bend=vec3(0.);
  if(grassNearFeet<.5)return bend;
  for(int i=0;i<4;i++){
    vec2 delta=root-grassFeet[i].xy;
    float weight=(1.-smoothstep(.036,.24,length(delta)))*grassFeet[i].z;
    if(weight>bend.z){
      vec2 walking=vec2(cos(grassFeet[i].w),sin(grassFeet[i].w));
      vec2 away=delta+walking*.08;
      bend=vec3(away/max(.03,length(away))*weight,weight);
    }
  }
  return bend;
}
`;

// Only four recent steps can affect the same tuft. Once it has straightened,
// the grass shaders return immediately, regardless of how far the player walks.
export function grassPressure(){
  const feet=Array.from({length:4},()=>new Vector4(0,0,0,0));
  const born=Array(4).fill(-Infinity),active={value:0};
  let next=0,last=null,time=0;
  function press(x,z){
    const slot=next;next=(next+1)%feet.length;
    const heading=last?Math.atan2(z-last.y,x-last.x):0;
    feet[slot].set(x,z,0,heading);born[slot]=time;last=feet[slot];
  }
  function tick(now){
    time=now;active.value=0;
    for(let i=0;i<feet.length;i++){
      const age=Math.max(0,now-born[i]),release=Math.min(1,Math.max(0,(age-.17)/1.27));
      feet[i].z=Math.min(1,age/.065)*(1-release*release*(3-2*release));
      if(feet[i].z>.001)active.value=1;
    }
  }
  return {press,tick,uniforms:{grassFeet:{value:feet},grassNearFeet:active}};
}

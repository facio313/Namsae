import {Vector3} from 'three';

// Refracted sunlight converges where the curved surfaces of two crossing
// ripples focus it. Only the direct diffuse term receives this concentration,
// so a rock in the bridge shadow stays in shade.
const concentration=`
  uniform float creekTime,creekSunlight;
  uniform vec3 creekSolar;
  float creekConcentration(vec3 surface){
    float depth=-.70-surface.y;
    if(depth<=.012||depth>1.30||creekSunlight<.015||abs(surface.x)>39.)return 1.;
    float centre=-10.+1.55*sin(surface.x*.145+.4)+.45*sin(surface.x*.35);
    if(abs(surface.z-centre)>2.76)return 1.;
    vec3 ray=refract(-creekSolar,vec3(0.,1.,0.),.7502);
    vec2 top=surface.xz-ray.xz*depth/max(.10,-ray.y);
    float t=creekTime;
    float bend=.63*sin(top.y*2.5+top.x*.74-t*.53)+.39*sin(top.x*3.1-top.y*1.9);
    float a=dot(top,vec2(14.7,5.1))+2.1*bend-t*2.15;
    float b=dot(top,vec2(-5.6,11.4))+1.4*sin(top.x*1.6+top.y*.94+t*.31)-t*1.51;
    float c=dot(top,vec2(10.1,-13.4))+bend+1.1*sin(a*.37)-t*1.74;
    float detail=1.-smoothstep(.34,1.23,max(fwidth(a),max(fwidth(b),fwidth(c))));
    float k1=1.60*depth*cos(a),k2=1.20*depth*cos(b),k3=.62*depth*cos(c);
    // The determinant of the refracted footprint gives its change in area.
    float xx=1.-(.893*k1+.194*k2+.362*k3);
    float zz=1.-(.107*k1+.806*k2+.638*k3);
    float xz=-.310*k1+.396*k2+.481*k3;
    float density=clamp(.92/max(.32,abs(xx*zz-xz*xz)),.47,2.18);
    return mix(1.,density,creekSunlight*detail*smoothstep(.012,.12,depth)*exp(-.66*depth));
  }
`;

export function addCreekSunlight(material,worldPosition){
  const previous=material.onBeforeCompile,draw=material.onBeforeRender;
  const key=material.customProgramCacheKey();
  const lamp={creekTime:{value:0},creekSunlight:{value:0},creekSolar:{value:new Vector3(0,1,0)}};
  material.onBeforeRender=function(renderer,scene,...rest){
    draw.call(this,renderer,scene,...rest);
    const sky=scene.userData.gardenSky;
    if(!sky){lamp.creekSunlight.value=0;return;}
    const up=Math.max(0,sky.solar.value.y);
    lamp.creekTime.value=sky.seconds.value;
    lamp.creekSolar.value.copy(sky.solar.value);
    lamp.creekSunlight.value=sky.sunlight.value*Math.min(1,up*2.8)*Math.max(0,1-sky.clouds.value*1.12);
  };
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    Object.assign(shader.uniforms,lamp);
    shader.fragmentShader=concentration+shader.fragmentShader.replace('#include <lights_fragment_end>',
      '#include <lights_fragment_end>\nreflectedLight.directDiffuse*=creekConcentration('+worldPosition+');');
  };
  material.customProgramCacheKey=()=>key+'-refracted-creek';
  return material;
}

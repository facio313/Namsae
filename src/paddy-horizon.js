import * as THREE from 'three';

const tau=Math.PI*2,w=256,h=64,low=-.10,range=1.48,far=129;
// Range is stored with each silhouette for parallax across a six-metre field.
// R and G store illumination and vegetation cover, B is distance, A coverage.
export function paddyHorizon(plot,land){
  if(!land)return null;
  const pixels=new Uint8Array(w*h*4),distance=new Float32Array(w*h).fill(Infinity);
  const eye=plot.bedY+.14,wrap=i=>(i%w+w)%w;
  const viewY=y=>(y-low)/range*h;
  const put=(i,j,d,light,green,coverage)=>{
    if(j<0||j>=h)return;
    const k=j*w+wrap(i);if(d>=distance[k])return;distance[k]=d;
    pixels[k*4]=255*light;pixels[k*4+1]=255*green;pixels[k*4+2]=255*Math.sqrt(Math.min(1,d/far));pixels[k*4+3]=255*coverage;
  };
  for(let i=0;i<w;i++){
    const a=(i+.5)/w*tau,dx=Math.cos(a),dz=Math.sin(a);
    for(let d=2.7;d<=far;d+=.85+d*.06){
      const x=plot.x+dx*d,z=plot.z+dz*d;
      // Outside the playable terrain only the actual far hills contribute.
      const near=Math.max(Math.abs(x),Math.abs(z))<38.9?land.groundHeight(x,z):-Infinity;
      const distant=land.distantGround?.(x,z)??-Infinity,y=Math.max(near,distant);
      if(!Number.isFinite(y))continue;
      const high=viewY(Math.atan2(y-eye,d));
      for(let j=0;j<Math.min(h,Math.ceil(high));j++){
        const cover=Math.min(1,high-j);
        put(i,j,d,.37+.14*(.5+.5*dx),.34,cover);
      }
    }
  }
  for(const tree of land.trees){
    const dx=tree.x-plot.x,dz=tree.z-plot.z,dist=Math.hypot(dx,dz);
    if(dist<.8||dist>far||tree.h<.42)continue;
    const yaw=Math.atan2(dz,dx),mid=(yaw/tau)*w;
    const base=land.groundHeight(tree.x,tree.z)-eye;
    const tall=tree.h,rad=tall*(tree.pine?.235:.34),arc=Math.atan2(rad,dist)*w/tau;
    const bottom=Math.max(0,Math.floor(viewY(Math.atan2(base,dist)))),top=Math.min(h-1,Math.ceil(viewY(Math.atan2(base+tall*1.05,dist))));
    const seed=tree.x*.82+tree.z*.71;
    for(let i=Math.floor(mid-arc-1);i<=Math.ceil(mid+arc+1);i++){
      const x=(i+.5-mid)/Math.max(.1,arc);
      for(let j=bottom;j<=top;j++){
        const e=low+(j+.5)/h*range,y=(dist*Math.tan(e)-base)/tall;
        if(y<0||y>1.03)continue;
        const edge=tree.pine?Math.max(0,1.-y)*1.36*(.92+.16*Math.sin(y*41+seed)):
          Math.sqrt(Math.max(0,1-((y-.71)/.32)**2));
        const detail=.08*Math.sin(x*11+y*22+seed)+.04*Math.sin(x*29-y*36);
        const leaf=y>(tree.pine?.19:.35)&&Math.abs(x)<edge+detail;
        if(!leaf&&Math.abs(x)>.061)continue;
        const coverage=leaf?Math.min(1,.47+(edge+detail-Math.abs(x))*arc):.71;
        const mottling=.045*Math.sin(x*14-y*19+seed)+.033*Math.cos(x*21+y*33);
        put(i,j,dist,leaf?.35+.25*y+.063*x+mottling:.26,leaf?1:.13,coverage);
      }
    }
  }
  const tex=new THREE.DataTexture(pixels,w,h);tex.name='논둑에서 본 실제 숲의 거리와 윤곽';
  tex.wrapS=THREE.RepeatWrapping;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
}
export const reflectedHorizon=`
  uniform sampler2D paddyBanks;uniform float banksAvailable,autumnBank,winterBank;
  vec2 bankUv(vec3 d){
    return vec2(atan(d.z,d.x)*.1591549431,(asin(clamp(d.y,-1.,1.))+.10)/1.48);
  }
  vec3 shoreReflection(vec3 ray,vec2 at,vec3 sky,float day){
    if(banksAvailable<.5||ray.y>.96)return sky;
    vec4 first=texture2D(paddyBanks,bankUv(ray),.5);
    float distanceToBank=mix(18.,max(2.8,first.b*first.b*129.),first.a);
    vec3 parallax=normalize(vec3(at.x,0.,at.y)+ray*distanceToBank);
    vec2 uv=bankUv(parallax);if(uv.y>=1.)return sky;
    vec4 hit=texture2D(paddyBanks,uv,.45);
    vec3 shaded=mix(vec3(.17,.14,.083),vec3(.094,.173,.078),hit.g);
    shaded=mix(shaded,vec3(.209,.177,.077),autumnBank*(.34+.48*hit.g));
    shaded=mix(shaded,vec3(.30,.335,.30),winterBank*(1.-.72*hit.g));
    shaded*=(.57+hit.r*1.26)*(.18+.90*day);
    shaded=mix(shaded,waterHorizon,smoothstep(31.,117.,hit.b*hit.b*129.)*.60);
    return mix(sky,shaded,hit.a*.90);
  }`;

import * as THREE from 'three';

export function glazingMaterial(){
  const m=new THREE.MeshPhysicalMaterial({name:'원예용 유리',vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.17,
    roughness:.16,metalness:.055,clearcoat:.76,clearcoatRoughness:.19,specularIntensity:.81,ior:1.51,depthWrite:false});
  m.forceSinglePass=true;const rain={value:0},cold={value:0},time={value:0};
  m.userData.climate=(conditions={},t=0)=>{
    rain.value=conditions.weatherId==='rain'?1:conditions.weatherId==='mist'?.29:0;
    cold.value=conditions.weatherId==='snow'?.77:conditions.seasonId==='winter'?.37:0;time.value=t;
  };
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{paneRain:rain,paneCold:cold,paneTime:time});
    s.vertexShader='attribute vec3 paneCoord; varying vec3 panePoint;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npanePoint=paneCoord;');
    s.fragmentShader=`varying vec3 panePoint;uniform float paneRain,paneCold,paneTime;
      float paneHash(vec2 p){return fract(sin(dot(p,vec2(75.91,171.38)))*36234.19);}\n`+s.fragmentShader;
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      float angle=1.-abs(dot(normal,normalize(vViewPosition)));
      vec2 sideDist=min(panePoint.xy,1.-panePoint.xy);
      float rim=1.-smoothstep(.006,.061,min(sideDist.x,sideDist.y));
      vec2 xy=panePoint.xy*vec2(42.,47.);xy.y+=paneTime*.078;
      float seed=paneHash(floor(xy)+panePoint.z);
      vec2 drop=(fract(xy)-vec2(.17+.62*seed,.49))*vec2(.78,1.);
      float water=paneRain*step(.76,seed)*(1.-smoothstep(.030,.16,length(drop)));
      float frost=paneCold*rim*(.30+.7*paneHash(floor(panePoint.xy*230.)));
      normal=normalize(normal+vec3(drop.x,-drop.y,0.)*water*.77);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.81,.88,.84),frost*.59);
      diffuseColor.a*=.32+1.57*pow(angle,2.65)+.22*rim+water*.87+frost*1.51;
    `);
  };
  m.customProgramCacheKey=()=>'horticultural-glass-2';
  return m;
}

export function paneCoordinates(geometry,indicesPerQuad){
  const count=geometry.attributes.position.count,values=new Float32Array(count*3);
  const pattern=indicesPerQuad===4?[[0,0],[1,0],[1,1],[0,1]]:[[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]];
  for(let i=0;i<count;i++){
    const p=pattern[i%indicesPerQuad];values[i*3]=p[0];values[i*3+1]=p[1];values[i*3+2]=(Math.floor(i/indicesPerQuad)*.618)%1;
  }
  geometry.setAttribute('paneCoord',new THREE.BufferAttribute(values,3));
}

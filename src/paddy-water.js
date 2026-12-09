import * as THREE from 'three';
import {paddyHorizon,reflectedHorizon} from './paddy-horizon.js';
import {createMarineSky,marineSky} from './ocean-waves.js';
import {stemMeniscus} from './paddy-water-contact.js';
import {paddyReflections,reflectedRice} from './paddy-reflections.js';

export function paddyWater(p,land){
  const reflection=paddyReflections(p),horizon=paddyHorizon(p,land),skyLight=createMarineSky();
  const uniforms={clock:{value:0},sky:{value:new THREE.Color('#98beb4')},deep:{value:new THREE.Color('#567b69')},
    paddyBanks:{value:horizon},banksAvailable:{value:horizon?1:0},autumnBank:{value:0},winterBank:{value:0},
    depth:{value:.5},weather:{value:.4},rainfall:{value:0},flow:{value:0},light:{value:1},span:{value:new THREE.Vector2(p.width,p.depth)},
    waterHorizon:{value:new THREE.Color()},...skyLight.uniforms,...reflection.uniforms};
  const m=new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:THREE.FrontSide,
    vertexShader:`varying vec2 vUv,local;varying vec3 waterPoint;
      void main(){vUv=uv;local=position.xz;vec4 world=modelMatrix*vec4(position,1.);
        waterPoint=world.xyz;gl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader:`uniform float clock,depth,weather,rainfall,flow,light;
    uniform vec2 span;uniform vec3 sky,deep,waterHorizon;varying vec2 vUv,local;varying vec3 waterPoint;
    ${marineSky}
    ${reflectedRice}
    ${stemMeniscus}
    ${reflectedHorizon}
    float randomAt(vec2 id){return fract(sin(dot(id,vec2(21.73,92.61)))*17327.213);}
    void main(){
      if(vUv.x<0.&&abs(flow)<.1)discard;
      vec2 p=local,towardGate=p+vec2(span.x*.5,0.);
      float t=clock,range=length(cameraPosition-waterPoint);
      float wind=sin(p.x*3.21+p.y*2.49-t*.82)+.65*cos(p.y*4.67-p.x*2.38-t*.91);
      float phase=p.x*12.24+p.y*5.3+sin(p.y*3.71-t*.49)*.7-t*1.61;
      float smaller=cos(phase)*(1.-smoothstep(.55,2.5,fwidth(phase)));
      vec2 slope=vec2(wind*.009+smaller*.011,wind*.006-smaller*.004)*(.58+weather*.69);
      vec3 contact=waterAtStems(p,range,max(fwidth(p.x),fwidth(p.y)));
      slope+=contact.xy;
      float distanceToGate=length(towardGate*vec2(.82,1.62));
      float current=exp(-distanceToGate*1.83)*abs(flow);
      vec2 away=towardGate/(distanceToGate+.019);
      float pulse=distanceToGate*26.-t*(flow<0.?-4.4:4.7);
      slope+=away*current*.059*cos(pulse)*(1.-smoothstep(.52,2.3,fwidth(pulse)));
      if(rainfall>.01){
        vec2 lattice=p*3.61,cell=floor(lattice);
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
          vec2 id=cell+vec2(float(i),float(j));
          vec2 offset=lattice-id-vec2(.12+.76*randomAt(id),.12+.76*randomAt(id+8.9));
          float r=length(offset),age=fract(t*.96+randomAt(id+36.));
          float front=r-age*.86;
          float ring=exp(-front*front*112.)*sin(front*35.)*(1.-age)*smoothstep(.02,.12,age);
          slope+=offset/(r+.04)*ring*.042*rainfall;
        }
      }
      vec3 viewdir=normalize(cameraPosition-waterPoint),n=normalize(vec3(slope.x,1.,slope.y));
      float facing=clamp(dot(n,viewdir),0.,1.);
      vec3 reflected=reflect(-viewdir,n);
      vec3 environment=sky;
      if(skyAvailable>.5)environment=openSky(reflected,range,.24+current*.36+rainfall*.35);
      environment=shoreReflection(reflected,p,environment,light);
      vec4 stems=reflectedHill(p,reflected,t,rainfall);
      environment=environment*(1.-stems.a*.88)+stems.rgb*(.23+.80*light)*.88;
      // A low view reflects the sky. Looking directly down through shallow
      // water leaves most of the photographed mud visible beneath the film.
      float fresnel=.023+.977*pow(1.-facing,5.);
      float bank=min(min(vUv.x,1.-vUv.x)*span.x,min(vUv.y,1.-vUv.y)*span.y);
      float murk=1.-exp(-2.36*max(0.,aboveMud)/max(.19,facing));
      float absorption=(1.-fresnel)*murk*(.64+.07*current);
      vec3 sediment=mix(deep,vec3(.168,.146,.073)*(.21+.79*light),.54);
      sediment*=.85+.15*smoothstep(-.09,.26,bank);
      float shade=contact.z*(1.-fresnel),layer=min(.99,fresnel+absorption);
      float alpha=layer+(1.-layer)*shade;
      vec3 rgb=(environment*fresnel+sediment*absorption)*(1.-shade)/max(.001,alpha);
      gl_FragColor=vec4(rgb,alpha*smoothstep(.0,.032,depth));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  // One surface includes a narrow runnel through the gate even when the
  // flooded area is small. Shared UVs keep ripples continuous across the lip.
  const w=p.width+.042,d=p.depth+.042,geom=new THREE.BufferGeometry(),vertices=[],uv=[],indices=[];
  function rectangle(left,right,front,back){
    const base=vertices.length/3;
    for(const [x,z] of [[left,back],[right,back],[right,front],[left,front]]){
      vertices.push(x,0,z);uv.push(x/w+.5,.5-z/d);
    }
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  rectangle(-w/2,w/2,-d/2,d/2);rectangle(-w/2-.52,-w/2,-.21,.21);
  geom.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geom.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geom.setIndex(indices);
  const mesh=new THREE.Mesh(geom,m);
  mesh.name=p.name+' 논물';mesh.position.set(p.x,p.bedY+.018,p.z);mesh.renderOrder=1;
  mesh.onBeforeRender=(_,scene)=>skyLight.bind(scene,uniforms.waterHorizon.value);
  return {mesh,uniforms,reflection,horizon};
}


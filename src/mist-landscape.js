import {gardenDaylight} from './sky-orbit.js';
import * as THREE from 'three';
import {createSceneryQuality} from './scenery-quality.js';
import {Triangles,Scenery,seeded,pick,TAU,clamp,smooth,disposeGroup,lightSceneryShapes} from './world-geometry.js';
import {walkingGround} from './trail-ground-finish.js';
import {landscapeAtlas} from './landscape-atlas.js';
import {createMarineSky,marineSky} from './ocean-waves.js';
import {keepGardenerVisible} from './foliage-visibility.js';
import {MIST_STREAMS,mistEarthHeight,mistWaterY,mistChannelWidth,mistChannelX,mistBankDistance,mistPathDistance,mistBasinRadius} from './mist-layout.js';
import {createMistStructures} from './mist-architecture.js';
import {createMistFlora} from './mist-flora.js';
import {mistCliffFinish,MistBankRocks} from './mist-bank-rocks.js';

const fallingWater=landscapeAtlas(new URL('./art/mist-cascade.webp',import.meta.url),'물소리 쉼터의 가는 폭포');

function floorMesh(root,tops){
  const step=.51,countX=123,countZ=125,positions=[],colors=[],groundMix=[],index=[],r=seeded(126334);
  const moss=new THREE.Color('#648453'),shadow=new THREE.Color('#315f4e'),loam=new THREE.Color('#8e7959'),shale=new THREE.Color('#405b55'),alluvium=new THREE.Color('#77877b'),tint=new THREE.Color();
  for(let j=0;j<countZ;j++)for(let i=0;i<countX;i++){
    const x=(i-(countX-1)/2)*step,z=(j-(countZ-1)/2)*step,y=mistEarthHeight(x,z),edge=mistBankDistance(x,z),track=mistPathDistance(x,z),rim=mistBasinRadius(x,z);
    const fleck=clamp(.50+.19*Math.sin(x*1.75+z*.33)+.17*Math.sin(z*.79-x*.63)+.12*Math.cos(x*.44+z*.61)+.085*r());
    tint.copy(shadow).lerp(moss,fleck);
    tint.lerp(shale,.57*smooth(.85,1.17,rim));
    tint.lerp(loam,.84*(1-smooth(.59,1.21,track+.08*Math.cos(z*2.3-x*1.23))));
    tint.lerp(shale,.77*(1-smooth(.04,.72,edge)));tint.lerp(alluvium,.42*(1-smooth(-.7,.01,edge)));
    tint.multiplyScalar(.91+.09*r()+.08*Math.sin(x*.42+z*.11)*Math.sin(z*.21+x*.12));
    groundMix.push(1-smooth(.58,1.29,track),1-smooth(-.75,-.05,edge),Math.max(1-smooth(-.04,.78,edge),.63*smooth(.84,1.17,rim)),.42+.48*fleck);
    positions.push(x,y,z);colors.push(tint.r,tint.g,tint.b);
    if(i<countX-1&&j<countZ-1){const a=j*countX+i;
      if((i+j)%2)index.push(a,a+countX,a+1,a+1,a+countX,a+countX+1);
      else index.push(a,a+countX,a+countX+1,a,a+countX+1,a+1);
    }
  }
  const first=index.length,offset=positions.length/3;
  positions.push(...tops.positions);colors.push(...tops.colors);
  for(let i=0;i<tops.positions.length/3;i++){index.push(offset+i);groundMix.push(0,0,0,0);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setAttribute('groundMix',new THREE.Float32BufferAttribute(groundMix,4));
  g.setIndex(index);g.addGroup(0,first,0);g.addGroup(first,index.length-first,1);g.computeVertexNormals();g.computeBoundingSphere();
  const ground=walkingGround('mist');
  const landing=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.69});
  const mesh=new THREE.Mesh(g,[ground,landing]);mesh.name='비안개숲 흙길·나무다리·돌계단';mesh.receiveShadow=true;
  root.add(mesh);return mesh;
}

const noise=`
float mistHash(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.0973,.1099));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float mistNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mistHash(i),mistHash(i+vec2(1,0)),f.x),mix(mistHash(i+vec2(0,1)),mistHash(i+1.),f.x),f.y);}
`;
const colorEnd=`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
`;
function river(root){
  const pos=[],uv=[],indices=[],bands=8;
  for(let stream=0;stream<MIST_STREAMS.length;stream++){
    const line=MIST_STREAMS[stream],start=line[0][1],end=line.at(-1)[1],rows=Math.ceil((end-start)/.26),first=pos.length/3;
    for(let j=0;j<=rows;j++){
      const z=start+(end-start)*j/rows,cx=mistChannelX(line,z),w=mistChannelWidth(stream,z);
      for(let i=0;i<=bands;i++){
        const u=(i/bands*2-1),x=cx+u*(w+.38),y=mistWaterY(z)+stream*.0008;
        pos.push(x,y,z);uv.push(u,z);
        if(i<bands&&j<rows){const a=first+j*(bands+1)+i;indices.push(a,a+bands+1,a+1,a+1,a+bands+1,a+bands+2);}
      }
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeBoundingSphere();
  const sky=createMarineSky(),uniforms={...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),...sky.uniforms,waterHorizon:{value:new THREE.Color('#a9c2ba')},streamTime:{value:0},streamDay:{value:1},wetSky:{value:0}};
  const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,fog:true,uniforms,
    vertexShader:`#include <fog_pars_vertex>
      varying vec3 vStream;varying float streamAcross;uniform float streamTime;
      void main(){vStream=position;streamAcross=uv.x;vec3 p=position;
      p.y+=.012*sin(p.x*3.7+p.z*1.7-streamTime*2.05)*sin(p.z*1.25-streamTime*.72);
      vec4 mvPosition=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader:`#include <fog_pars_fragment>
      varying vec3 vStream;varying float streamAcross;uniform float streamTime,streamDay,wetSky;uniform vec3 waterHorizon;
      ${marineSky}
      ${noise}
      void main(){
        vec2 p=vStream.xz;float t=streamTime;
        float reflected=mistNoise(vec2(p.x*.77+.18*sin(p.y*.81-t*.48),p.y*.30-t*.032));
        float current=mistNoise(vec2(p.x*4.6+1.3*reflected,p.y*1.09-t*.95));
        float folds=sin(p.y*12.5+p.x*3.4+current*6.9-t*3.4);
        vec3 look=normalize(cameraPosition-vStream);float reflectance=pow(1.-clamp(look.y,0.,1.),2.);
        vec3 green=mix(vec3(.027,.108,.089),vec3(.103,.260,.177),reflected);
        green=mix(green,vec3(.192,.309,.254),abs(streamAcross)*.19+.36*reflectance);
        float gleam=smoothstep(.79,.93,current+.083*folds)*(.16+.23*reflectance)*smoothstep(.12,.88,folds);
        float aa=1.-smoothstep(.028,.16,max(fwidth(p.x),fwidth(p.y)));
        green+=vec3(.42,.50,.421)*gleam*(.40+.6*aa);
        float bank=abs(streamAcross)*smoothstep(.3,2.3,abs(p.y+9.));
        green+=vec3(.15,.17,.12)*bank*smoothstep(.92,1.,folds)*.38*aa;
        vec2 pool=vec2(p.x+1.91,(p.y+15.57)*1.09);float radius=length(pool);
        float impact=1.-smoothstep(.25,1.74,radius),ang=atan(pool.y,pool.x);
        float slip=mistNoise(pool*3.7+vec2(.17*t,-.41*t));
        float wave=radius*17.-t*3.72+2.9*slip+.61*sin(ang*3.+radius*2.);
        float rim=smoothstep(.61,.96,sin(wave))*smoothstep(.43,.82,slip+.13*sin(ang*4.2-t*.40));
        float bubble=mistNoise(pool*22.+vec2(t*.44,t*-.51));
        green=mix(green,vec3(.34,.49,.43),impact*(.14+.23*current));
        green+=vec3(.21,.27,.23)*impact*(rim*.71+smoothstep(.77,.92,bubble)*slip*.60)*aa;
        green=mix(green,green*.86+vec3(.022,.028,.033),wetSky*.72);
        green*=mix(vec3(.20,.29,.34),vec3(1.),streamDay);
        vec3 normal=normalize(vec3((current-.51)*.13+.049*cos(p.x*3.2-t*1.08),1.,.058*cos(p.y*6.14+2.7*reflected-t*1.26)));
        vec3 direction=reflect(-look,normal);
        if(skyAvailable>.5){vec3 cloud=openSky(direction,length(cameraPosition-vStream),.54+wetSky*.26);
          float opening=smoothstep(.12,.84,direction.y)*(.27+.17*smoothstep(-1.1,.6,streamAcross));
          green=mix(green,cloud,opening*(.11+.51*reflectance)*(1.-impact*.68));}
        gl_FragColor=vec4(green,mix(.91,.61,smoothstep(.34,.90,abs(streamAcross))));
        ${colorEnd}
      }`});
  const mesh=new THREE.Mesh(g,material);mesh.name='두 물길에 비친 대숲';mesh.onBeforeRender=(_renderer,scene)=>sky.bind(scene,uniforms.waterHorizon.value);root.add(mesh);return material.uniforms;
}

function escarpment(root,rocks){
  const r=seeded(893731),t=new Triangles(),columns=[],n=84;
  // An unbroken wall carries dark bedding planes, weathered lips and small moss shelves.
  // Placing the upper notch precisely behind the cascade keeps water attached to its source.
  const rows=[[0,.33],[.22,.50],[.24,.28],[.42,.36],[.45,.061],[.66,.12],[.69,-.10],[.89,-.13],[.96,-.20],[1,-.34],[1.01,-.98]];
  for(let i=0;i<=n;i++){
    const x=(i/n-.5)*47,z=-17.92+.41*Math.sin(x*.42)+.30*Math.cos(x*.73);
    const notch=1-smooth(.66,3.65,Math.abs(x+2)),zz=THREE.MathUtils.lerp(z,-17.02,notch);
    // Measure the foot on the pool side of the actual notch. The untouched
    // ridge behind it is several metres higher and cannot serve as its foot.
    const base=mistEarthHeight(x,zz+.77)-.53;
    let peak=mistEarthHeight(x,z+.77)-.53+3.6+.95*(1+Math.sin(.32*x))+.61*Math.sin(.92*x);
    peak=THREE.MathUtils.lerp(peak,5.59,notch);
    columns.push(rows.map(([y,depth],j)=>{
      const lip=notch*smooth(.80,1.,y),rough=(1-lip*.92)*(.14*Math.sin(i*.82+j*1.41)+.075*Math.cos(i*1.27-j*.91));
      const seam=Math.sin(y*Math.PI)*(.16*Math.sin(x*.83+y*1.46)+.071*Math.cos(x*2.9-y*.85));
      return [x+.092*Math.sin(i*.64+j*.77)*(1-lip*.81),base+(peak-base)*y+rough+seam,zz+depth+rough*1.43];
    }));
  }
  const dark=['#344d48','#3d514b','#3b504c','#43594e'],middle=['#4b5c51','#48594f','#506256','#4a5d53'],top=['#526d46','#627b49','#536f47','#6d824e'];
  for(let i=0;i<n;i++)for(let j=1;j<rows.length;j++){
    const a=columns[i][j-1],b=columns[i+1][j-1],c=columns[i+1][j],d=columns[i][j];
    const colors=j>=9?top:[2,4,6].includes(j)?middle:dark;
    const face=pick(colors,r),edge=pick(colors,r);t.tri(a,b,c,face,face,edge);t.tri(a,c,d,face,edge,edge);
  }
  // The plunge pool has exposed layers where the narrow channel
  // cuts its steep banks. The upper and lower ends feather into the real bed.
  for(const side of [-1,1]){
    const slabs=[];
    for(let i=0;i<=33;i++){
      const z=-17.06+i*.153,centre=mistChannelX(MIST_STREAMS[0],z),width=mistChannelWidth(0,z),shelf=[];
      const fade=smooth(0,4,i)*(1-smooth(25,33,i)),bend=.15*Math.sin(z*3.8+side)+.09*Math.cos(z*6.7);
      const outcrop=.59+.26*Math.cos(z*1.67+side)+.17*Math.sin(z*3.3-side*.9);
      for(let j=0;j<=8;j++){
        const u=j/8,offset=width-.20+u*(.75+outcrop*.90+bend*.76);
        const x=centre+side*offset,ground=mistEarthHeight(x,z);
        const edge=Math.sin(u*Math.PI),seam=.068*Math.cos(j*2.73+z*.78)+.044*Math.cos(i*.78-j*.91);
        const height=ground+fade*edge*(.12+outcrop*.35+seam)-.14;
        shelf.push([x,height,z]);
      }
      slabs.push(shelf);
    }
    for(let i=1;i<slabs.length;i++)for(let j=0;j<8;j++){
      const a=slabs[i-1][j],b=slabs[i][j],c=slabs[i][j+1],d=slabs[i-1][j+1];
      const shade=j<2?'#485e58':j>5?'#677257':'#606b5c',joint=j%3===0?'#777f6f':shade;
      if(side>0){t.tri(a,b,c,shade,shade,joint);t.tri(a,c,d,shade,joint,joint);}
      else {t.tri(c,b,a,joint,shade,shade);t.tri(d,c,a,joint,joint,shade);}
    }
  }
  const rock=t.mesh(root,{name:'비바람에 패인 상류의 이끼 절벽',cast:true});
  mistCliffFinish(rock.material);
  // Large fallen ledges project outwards in irregular clusters. Their backs disappear into bedrock.
  for(let i=0;i<69;i++){
    const x=(r()-.5)*45;if(Math.abs(x+2)<1.22)continue;
    const j=Math.floor((x/47+.5)*n),layer=1+Math.floor(r()*6),p=columns[j][layer];
    const w=.37+r()*1.05,h=.24+r()*.45,d=.36+r()*.54,angle=r()*.50;
    const tone=pick(middle,r),ax=.11*r(),az=(r()-.5)*.24,moss=r()<.71?.74+.22*r():.27;
    rocks.add(p[0],p[1]-.04,p[2]-.19*d,w*1.16,h*.96,d,tone,ax,angle,az,moss);
  }
  const ledges=[],epiphytes=seeded(930313);
  // The mossy side of the falls gets trailing spleenwort, with small isolated
  // colonies farther out. No frond grows in the strip carrying falling water.
  for(let i=0;i<40;i++){
    const x=(epiphytes()-.5)*25.0,d=Math.abs(x+2);
    if(d<1.24||d>5.6&&epiphytes()<.64)continue;
    const j=Math.round((x/47+.5)*n),layer=2+2*Math.floor(epiphytes()*4);
    const p=columns[j][layer];ledges.push([p[0],p[1]+.044,p[2]+.073,.52+.62*epiphytes()]);
  }
  // Detached rocks frame the pool without filling the bright falling water.
  for(const side of [-1,1])for(let i=0;i<6;i++){
    const x=-2+side*(1.29+r()*1.72),z=-15.1-r()*1.75,y=mistEarthHeight(x,z);
    const width=.37+r()*.44;
    rocks.add(x,y+.12,z,width*1.14,width*.72,width*.84,'#66776b',0,r()*TAU,0,.66+.29*r());
  }
  return ledges;
}

function waterFall(root){
  const g=new THREE.BufferGeometry(),pos=[],uv=[],indices=[],cols=20,rows=28;
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const u=i/cols,v=j/rows,w=(.57+.36*v)*(1+.035*Math.sin(v*11)),x=-2+(u-.5)*2*w+.19*Math.sin(v*2.91);
    const y=5.64-(5.64-mistWaterY(-15.64))*v**1.55,z=-17.18+v*1.54+Math.sin(v*Math.PI)*.34+.05*Math.sin(u*16+v*2);
    pos.push(x,y,z);uv.push(u,v);
    if(i<cols&&j<rows){const a=j*(cols+1)+i;indices.push(a,a+cols+1,a+1,a+1,a+cols+1,a+cols+2);}
  }
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeBoundingSphere();
  const fallUniforms={...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),fallTime:{value:0},fallDay:{value:1},fallWet:{value:.5},fallSheet:{value:fallingWater()}};
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,fog:true,uniforms:fallUniforms,
    vertexShader:`#include <fog_pars_vertex>
     varying vec2 curtain;uniform float fallTime,fallWet;
     void main(){curtain=uv;vec3 v=position;float f=sin(uv.y*3.14159);
      v.x+=(uv.x-.5)*(.53*fallWet-.12)*(.55+.45*uv.y)+f*.033*sin(19.*uv.x+9.*uv.y-fallTime*2.1);
      vec4 mvPosition=modelViewMatrix*vec4(v,1.);gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
     }`,
    fragmentShader:`#include <fog_pars_fragment>
     varying vec2 curtain;uniform float fallTime,fallDay,fallWet;uniform sampler2D fallSheet;
     ${noise}
     void main(){
      vec2 p=curtain;float t=fallTime;
      float lanes=mistNoise(vec2(p.x*17.4+.79*sin(p.y*7.-t*.86),p.y*4.2-t*1.37));
      float micro=mistNoise(vec2(p.x*44.2+.63*sin(p.y*9.-t),p.y*14.2-t*4.35));
      // The lip stays attached. Down the cliff, the white strands separate
      // and accelerate, then dissolve into the splash at the real water level.
      vec2 st=vec2(clamp(p.x+(.012+.015*p.y)*(lanes-.5),.001,.999),1.-p.y);
      float drift=.016*sin(t*1.27+st.y*9.3)+.018*(lanes-.5);
      st.y=clamp(st.y+drift*sin(p.y*3.14159),.001,.999);
      vec4 fibres=texture2D(fallSheet,st);
      float light=dot(fibres.rgb,vec3(.25,.65,.10)),impact=smoothstep(.81,.99,p.y);
      float alpha=fibres.a*(.51+.36*fallWet+.22*lanes)*(.58+.48*micro);
      vec3 silver=mix(vec3(.24,.40,.35),vec3(.86,.94,.90),clamp(light*.80+.12*lanes+.12*impact,0.,1.));
      silver*=mix(vec3(.23,.36,.42),vec3(1.),fallDay);
      gl_FragColor=vec4(silver,clamp(alpha,0.,.94));
      ${colorEnd}
     }`});
  const curtain=new THREE.Mesh(g,m);curtain.name='풀빛 절벽에서 떨어지는 실폭포';curtain.renderOrder=1;root.add(curtain);
  const foam=new THREE.BufferGeometry(),xy=[],phase=[],r=seeded(4589);
  for(let i=0;i<67;i++){
    xy.push(-1.91+(r()-.5)*1.84,mistWaterY(-15.63)+.015,-15.60+(r()-.5)*.70);phase.push(r(),r(),r(),0);
  }
  // Low drifting spray is broad and translucent while larger drops have a short arc.
  // Both use the existing points draw and independent phases, including reduced motion.
  for(let i=0;i<38;i++){
    xy.push(-1.90+(r()-.5)*1.72,mistWaterY(-15.63)+.014,-15.66+(r()-.5)*.28);
    phase.push(r(),r(),r(),1);
  }
  const impactCount=phase.length/4;
  // Mist collects above the actual cold stream. Taller banks, plots and the
  // path stay clear. Drops, spray and the veils share a single points pass.
  for(let i=0;i<83;i++){
    const lower=i%5!==0,id=lower?1+i%2:0,z=lower?-8.4+r()*28.1:-15.5+6.3*r();
    const x=mistChannelX(MIST_STREAMS[id],z)+(r()-.5)*mistChannelWidth(id,z)*1.42;
    xy.push(x,mistWaterY(z)+.10+.13*r(),z);phase.push(r(),r(),r(),2);
  }
  foam.setAttribute('position',new THREE.Float32BufferAttribute(xy,3));foam.setAttribute('life',new THREE.Float32BufferAttribute(phase,4));foam.computeBoundingSphere();foam.boundingSphere.radius+=2.8;
  const mist=new THREE.ShaderMaterial({transparent:true,depthWrite:false,fog:true,uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{sprayTime:{value:0},sprayDay:{value:1},sprayWet:{value:.5},streamMist:{value:0},mistTint:{value:new THREE.Color('#b7c9b9')}}]),
    vertexShader:`#include <fog_pars_vertex>
      attribute vec4 life;varying float strength,haze,lowFog,seed;uniform float sprayTime,sprayWet,streamMist;void main(){
      haze=min(1.,life.w);lowFog=step(1.5,life.w);seed=life.y;
      if(lowFog>.5&&streamMist<.004){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
      float t=fract(life.x+sprayTime*mix(.65+.3*life.z,.13+.09*life.z,haze));
      strength=smoothstep(.0,.16,t)*(1.-smoothstep(.50,1.,t));
      vec3 drop=vec3((life.y-.5)*t*.8,sin(t*3.14159)*(.16+.48*life.y),t*(.21+.52*life.z));
      vec3 drift=vec3(t*(life.y-0.39)*2.5,.15+t*(.44+.86*life.y)+.09*sin(t*5.+life.x*4.),t*(.76+life.z*1.4));
      vec3 p=position+mix(drop,drift,haze);
      if(lowFog>.5){
        float wave=sin(sprayTime*.097+life.y*9.43),advection=sin(sprayTime*.069+life.z*7.71);
        p=position+vec3(wave*.39,.09*advection,advection*.63);
        strength=(.68+.32*sin(sprayTime*.084+life.x*10.5))*streamMist;
      }
      vec4 mvPosition=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mvPosition;
      gl_PointSize=clamp(mix(31.+life.y*30.,(180.+life.z*150.)*(.53+t*.86+sprayWet*.11),haze)/-mvPosition.z,1.,mix(7.,70.,haze));
      if(lowFog>.5){gl_PointSize=clamp((860.+370.*life.z)/max(.1,-mvPosition.z),.1,112.);
        strength*=smoothstep(1.6,4.8,-mvPosition.z);}
      #include <fog_vertex>
      }`,
    fragmentShader:`#include <fog_pars_fragment>
      varying float strength,haze,lowFog,seed;uniform float sprayDay,sprayWet;uniform vec3 mistTint;
      ${noise}
      void main(){vec2 point=gl_PointCoord-.5;
      float f=1.-smoothstep(mix(.12,.0,haze),.50,length(point*vec2(1.,1.+.31*haze)));
      gl_FragColor=vec4(mix(vec3(.14,.26,.26),vec3(.66,.79,.71),sprayDay),f*f*strength*mix(.55,.093+.042*sprayWet,haze));
      if(lowFog>.5){
        vec2 p=point*vec2(1.,2.1);p.y+=.09*sin(p.x*6.+seed*6.28);
        float edge=1.-smoothstep(.04,.49,length(p));
        float wisps=.48+.52*mistNoise(vec2(p.x*4.1+8.3*seed,p.y*2.7+5.7*seed));
        gl_FragColor=vec4(mistTint,strength*.22*edge*edge*wisps);
      }
      ${colorEnd}
      }`});
  const plume=new THREE.Points(foam,mist);plume.renderOrder=2;plume.name='물보라';root.add(plume);
  plume.onBeforeRender=(renderer,scene)=>{if(scene.fog)mist.uniforms.mistTint.value.copy(scene.fog.color);};
  plume.userData.setSceneryLight=light=>foam.setDrawRange(0,light?impactCount+31:phase.length/4);
  return (t,day,wet,morningFog)=>{mist.uniforms.streamMist.value=morningFog;mist.uniforms.sprayWet.value=wet;m.uniforms.fallTime.value=t;m.uniforms.fallDay.value=day;m.uniforms.fallWet.value=wet;mist.uniforms.sprayTime.value=t;mist.uniforms.sprayDay.value=day;};
}

export function createMistLandscape(scene){
  const object=new THREE.Group();object.name='비안개숲 · 두 물길의 분지';scene.add(object);
  const scenery=new Scenery(object),tops=new Triangles();
  // Broad planar faces read as fractured shale; one shared hull also serves the moss caps.
  scenery.geometries.rock.dispose();
  const stone=new THREE.DodecahedronGeometry(1,0),v=stone.attributes.position;
  for(let i=0;i<v.count;i++){
    const x=v.getX(i),y=v.getY(i),z=v.getZ(i),w=1+.10*Math.sin(x*3.19-z*1.6)+.07*Math.cos(y*3.6+x);
    v.setXYZ(i,x*w,Math.max(-.75,y*w),z*w);
  }
  stone.computeVertexNormals();scenery.geometries.rock=stone;
  scenery.geometries.limb.dispose();scenery.geometries.limb=lightSceneryShapes.get('scenery-limb')();
  const structures=createMistStructures(object,scenery,tops);
  const ground=floorMesh(object,tops),water=river(object),spray=waterFall(object);
  const rocks=new MistBankRocks(),ledges=escarpment(object,rocks);
  const wind=createMistFlora(object,scenery,rocks,ledges);rocks.finish(object);scenery.finish();
  const updateCamera=keepGardenerVisible(object),reduce=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
  const weather=[];object.traverse(mesh=>{if(!mesh.material)return;
    for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material])if(m.userData.weather&&!weather.includes(m.userData.weather))weather.push(m.userData.weather);
  });
  let disposed=false;
  function update(dt,time,conditions={},state){
    if(disposed)return;
    const fixed=!!reduce?.matches,t=fixed?0:time;
    const day=gardenDaylight(conditions,'meadow'),rain=conditions.weatherId==='rain',wet=clamp(conditions.wetness??(rain?.91:.42));
    water.streamTime.value=t;water.streamDay.value=day;water.wetSky.value=wet;
    for(const w of weather){w.weatherWet.value=wet;w.weatherRain.value=rain?1:0;w.weatherTime.value=t;}
    const morningFog=conditions.weatherId==='mist'?.94:rain?.40:wet*.55*(1.-smooth(.21,.88,day));
    spray(t,day,wet,morningFog);wind(t);structures.update(dt,state,fixed);
  }
  const quality=createSceneryQuality(object);
  return {setSceneryLight:quality.setLight,object,ground,rainSurface:structures.rainSurface,walkingHeight:structures.walkingHeight,soilMesh:structures.soilMesh,shadeMesh:structures.shadeMesh,shadeFrame:structures.shadeFrame,updateCamera,update,dispose(){if(disposed)return;disposed=true;quality.dispose();disposeGroup(object);}};
}

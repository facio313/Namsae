import * as THREE from 'three';
import {Form,makeMaterial,point} from './model-form.js';
import {Stonework} from './stonework.js';
import {paintedTimber,TimberForm} from './marine-timber.js';
import {surfaceMap} from './surface-maps.js';
import {terrainHeight} from './world-terrain.js';

const tau=Math.PI*2,steps=64;
const radius=y=>.862-.077*Math.min(4,Math.max(0,y))+.033*Math.exp(-Math.max(0,y-.2)*5);
const radial=(a,r,y)=>point(Math.sin(a)*r,y,Math.cos(a)*r);
const door={lo:.20,hi:1.38,half:3},port={lo:2.04,hi:2.52,half:2};
function shell(){
  const pos=[],norm=[],uv=[],color=[],idx=[];
  const bands=[[.12,.20],[.20,.47],[.47,1.31],[1.31,1.38],[1.38,1.72],[1.72,2.04],[2.04,2.52],[2.52,2.74],[2.74,3.12],[3.12,3.95]];
  const c=new THREE.Color();
  for(const [lo,hi] of bands)for(let i=0;i<steps;i++){
    const j=i>=steps/2?i-steps:i;
    if([door,port].some(hole=>lo>=hole.lo&&hi<=hole.hi&&j>=-hole.half&&j<hole.half))continue;
    c.set(lo>=1.31&&lo<1.72||lo>=2.74&&lo<3.12?'#bd7963':lo<.47?'#cccbc0':'#e4dfcc');
    const k=pos.length/3;
    for(const [n,y] of [[i,lo],[i+1,lo],[i+1,hi],[i,hi]]){
      const a=n/steps*tau,r=radius(y),p=radial(a,r,y);
      pos.push(p.x,p.y,p.z);norm.push(Math.sin(a),.077,Math.cos(a));uv.push(n/steps*4.35,y*.82);
      color.push(c.r,c.g,c.b);
    }
    idx.push(k,k+1,k+3,k+1,k+2,k+3);
  }
  const g=new THREE.BufferGeometry();
  for(const [id,values,n] of [['position',pos,3],['normal',norm,3],['color',color,3],['uv',uv,2]])
    g.setAttribute(id,new THREE.Float32BufferAttribute(values,n));
  g.setIndex(idx);
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.93,normalMap:surfaceMap('plaster','surface'),map:surfaceMap('plaster')});
  m.normalScale.setScalar(.34);
  m.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
      vec3 lime=texture2D(map,vMapUv).rgb;float fleck=dot(lime,vec3(.24,.61,.15));
      float runoff=texture2D(map,vMapUv*vec2(3.1,.17)).r;
      diffuseColor.rgb*=clamp(.66+.92*fleck,.65,1.26)*(.91+.18*runoff);
      #endif`);
  };m.customProgramCacheKey=()=>'limewashed-beacon';
  return new THREE.Mesh(g,m);
}
function band(f,y,profile,color,segments=40){
  for(let i=0;i<segments;i++)for(let n=1;n<profile.length;n++){
    const a=i/segments*tau,b=(i+1)/segments*tau,p=profile[n-1],q=profile[n];
    const a0=radial(a,p[0],p[1]+y),b0=radial(b,p[0],p[1]+y),a1=radial(a,q[0],q[1]+y),b1=radial(b,q[0],q[1]+y);
    f.triangle(a0,b0,a1,color);f.triangle(b0,b1,a1,color);
  }
}
function jambs(f,doors,rnd){
  for(const opening of [door,port]){
    const {lo,hi,half}=opening;
    const width=2*radius((lo+hi)/2)*Math.sin(half*tau/steps),edge=radius(lo)*Math.cos(half*tau/steps),height=hi-lo;
    const z=edge-.060;
    for(const side of [-1,1]){
      f.box(point(side*width*.50,(lo+hi)/2,z),point(.071,height+.072,.224),'#b5aa91');
      f.box(point(side*width*.48,(lo+hi)/2,z-.058),point(.044,height,.106),'#797c70');
    }
    f.box(point(0,lo-.005,z),point(width+.141,.086,.25),'#aba48d',null,true);
    f.box(point(0,hi+.022,z-.035),point(width+.17,.105,.25),'#c9c0a7',null,true);
    if(opening===door){
      for(let i=0;i<5;i++){
        const x=width*((i+.5)/5-.5);
        doors.box(point(x,(lo+hi)/2,z-.097),point(width/5-.004,height-.035,.067),rnd()>.5?'#628279':'#68847b');
      }
      for(const y of [lo+.21,hi-.21])f.box(point(-width*.14,y,z-.055),point(width*.59,.033,.015),'#68675d');
      f.oval(point(width*.30,lo+.48,z-.040),point(.025,.026,.022),'#9e8a69');
    }else{
      f.box(point(0,(lo+hi)/2,z-.096),point(width,height,.035),'#455952');
      for(const y of [lo+.145,hi-.13])f.box(point(0,y,z-.063),point(width,.021,.027),'#8d9287');
      f.box(point(0,(lo+hi)/2,z-.062),point(.023,height,.028),'#9e9e8c');
    }
  }
}
export function coastBeacon(parent,rnd){
  const base=terrainHeight('coast',-2.24,-16.9),group=new THREE.Group();
  group.name='파도곶 항로표지';group.position.set(-2.24,base,-16.9);group.rotation.y=.48;parent.add(group);
  const plinth=new Stonework(rnd);
  // Extra foundation courses descend into the steep seaward side. Each
  // piece reaches local rock, even where the ground falls half a metre.
  for(let j=1;j<=4;j++)for(let i=0;i<15;i++){
    const a=(i+(j%2)*.5)/15*tau,r=.913+.012*j,y=-.14-.207*j;
    const floor=terrainHeight('coast',-2.24+Math.sin(a+.48)*r,-16.9+Math.cos(a+.48)*r)-base;
    if(y+.112<floor-.058)continue;
    plinth.block(Math.sin(a)*r,y,Math.cos(a)*r,.390,.223,.317,'#9aab9c',{yaw:a,wear:.72});
  }
  for(let j=0;j<2;j++)for(let i=0;i<15;i++){
    const a=(i+j*.5)/15*tau,r=j?.849:.913;
    plinth.block(Math.sin(a)*r,-.14+.21*j,Math.cos(a)*r,.385+(j?.005:.019),.218,.31,j?'#c6c2ad':'#a4ab9b',{yaw:a,wear:.72});
  }
  for(let i=0;i<3;i++)plinth.block(0,.128-.094*i,1.01+.19*i,.73+.09*i,.154,.25,'#b8baa7',{wear:.70});
  plinth.mesh(group,'간조 때 젖는 석조 기단',.61);
  const tower=shell();tower.name='염풍에 바랜 등탑 회벽';tower.castShadow=tower.receiveShadow=true;group.add(tower);
  const bronze=new Form(),paint=new TimberForm(),iron='#5b6861',verdigris='#738d80',rust='#96774f';
  jambs(bronze,paint,rnd);
  band(bronze,3.94,[[.56,-.10],[.59,-.08],[.66,-.022],[.71,.029],[.78,.041],[.78,.115],[.75,.12],[.0,.12]],iron);
  for(let i=0;i<12;i++){
    const a=i/12*tau,b=(i+1)/12*tau;
    bronze.stem(radial(a,.718,4.045),radial(a,.718,4.45),.015,.017,iron,8);
    for(const y of [4.215,4.445])bronze.stem(radial(a,.718,y),radial(b,.718,y),.014,.014,verdigris,8);
    bronze.stem(radial(a,.54,3.84),radial(a,.70,3.985),.023,.028,iron,7);
  }
  const frames=10,glazing=new Form();
  for(let i=0;i<frames;i++){
    const a=i/frames*tau,b=(i+1)/frames*tau;
    bronze.stem(radial(a,.481,4.115),radial(a,.481,4.80),.022,.019,iron,8);
    for(const y of [4.14,4.455,4.78])bronze.stem(radial(a,.483,y),radial(b,.483,y),.013,.013,verdigris,6);
    const p=radial(a,.476,4.165),q=radial(b,.476,4.165),u=radial(b,.476,4.77),v=radial(a,.476,4.77);
    glazing.triangle(p,q,u,'#d3e4d8');glazing.triangle(p,u,v,'#d3e4d8');
  }
  band(bronze,4.08,[[.48,0],[.507,.020],[.51,.066],[.47,.087]],verdigris,frames);
  band(bronze,4.79,[[.45,0],[.56,.016],[.61,.046],[.61,.079],[.56,.081],[.49,.174],[.35,.285],[.16,.371],[.07,.405]],verdigris,20);
  for(let i=0;i<10;i++){
    const a=i/10*tau;bronze.stem(radial(a,.57,4.875),radial(a,.12,5.167),.009,.007,'#92a595',7);
  }
  band(bronze,5.19,[[.086,-.008],[.094,.015],[.054,.076],[.049,.118],[.016,.152]],iron,18);
  bronze.stem(point(0,5.32,0),point(0,5.48,0),.013,.007,rust,10);
  bronze.stem(point(0,4.10,0),point(0,4.31,0),.097,.07,iron,16);
  for(const y of [4.31,4.65])band(bronze,y,[[.045,0],[.148,0],[.162,.018],[.142,.035]],rust,24);
  const brassMat=makeMaterial();brassMat.metalness=.47;brassMat.roughness=.58;
  group.add(bronze.mesh(brassMat,'발코니 난간과 구리 지붕'),paint.mesh(paintedTimber(),'등탑 출입문'));
  const glass=new THREE.MeshPhysicalMaterial({vertexColors:true,transparent:true,opacity:.18,roughness:.22,metalness:.06,clearcoat:.75,side:THREE.DoubleSide,depthWrite:false});
  const panes=glazing.mesh(glass,'염막이 낀 등실 유리');panes.castShadow=false;group.add(panes);
  const lensForm=new Form();
  const profile=[[.075,-.168]];
  for(let i=0;i<11;i++){const y=-.152+i*.029,r=.164-.050*(y/.16)**2;profile.push([r-.012,y],[r,y+.017]);}
  profile.push([.08,.171]);band(lensForm,4.49,profile,'#f5e6bc',32);
  const lensMat=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.20,metalness:.16,clearcoat:1,emissive:'#ffd389',emissiveIntensity:0});
  const opticAngle={value:0};
  lensMat.onBeforeCompile=shader=>{
    shader.uniforms.opticAngle=opticAngle;
    shader.vertexShader='varying vec3 beaconSight;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      beaconSight=transpose(mat3(modelMatrix))*(cameraPosition-(modelMatrix*vec4(0.,4.49,0.,1.)).xyz);`);
    shader.fragmentShader='varying vec3 beaconSight;uniform float opticAngle;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        float flash=pow(abs(dot(normalize(beaconSight.xz),vec2(sin(opticAngle),cos(opticAngle)))),36.);
        totalEmissiveRadiance*=.39+2.75*flash;`);
  };
  lensMat.customProgramCacheKey=()=>'rotating-sector-lens';
  const lens=lensForm.mesh(lensMat,'동심 유리띠가 포개진 집광 렌즈');lens.castShadow=false;group.add(lens);
  // The visible sector is fixed to the rotating optic. Visibility peaks twice
  // a turn, only for an observer in the illuminated sector above the horizon.
  const rays=new THREE.ShaderMaterial({uniforms:{angle:{value:0},strength:{value:0}},transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    vertexShader:'varying vec3 local;void main(){local=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float angle,strength;varying vec3 local;void main(){
      float h=length(local.xz),d=dot(normalize(local.xz),vec2(sin(angle),cos(angle)));
      float sector=smoothstep(.968,1.,abs(d)),slice=1.-smoothstep(0.,.025+.040*h,abs(local.y));
      gl_FragColor=vec4(.91,.74,.44,strength*sector*slice*exp(-.42*h)*.19);
      #include <colorspace_fragment>
    }`});
  // Wedges through the horizontal plane carry the volumetric falloff in fog.
  const sheets=[];for(let j=0;j<32;j++){
    const a=j/32*Math.PI,dx=Math.cos(a)*8.8,dz=Math.sin(a)*8.8;
    sheets.push(-dx,-.37,-dz,dx,-.37,dz,dx,.37,dz,-dx,-.37,-dz,dx,.37,dz,-dx,.37,-dz);
  }
  const beamGeometry=new THREE.BufferGeometry();beamGeometry.setAttribute('position',new THREE.Float32BufferAttribute(sheets,3));
  const shaft=new THREE.Mesh(beamGeometry,rays);
  shaft.name='등화가 지나는 해무';shaft.position.y=4.49;shaft.renderOrder=4;group.add(shaft);
  return (t,climate={})=>{
    const hour=(climate.hour??12)+(climate.minute??0)/60;
    const elevation=Math.sin(Math.PI*(hour-6)/12),dark=1-THREE.MathUtils.smoothstep(elevation,-.055,.22);
    const mist=climate.weatherId==='mist'?.95:climate.weatherId==='rain'?.64:.17;
    lensMat.emissiveIntensity=dark*2.25+.025;rays.uniforms.strength.value=dark*mist;
    rays.uniforms.angle.value=opticAngle.value=t*.67;shaft.visible=dark>.023;
  };
}

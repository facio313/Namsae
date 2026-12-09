import * as THREE from 'three';
import {TAU,Triangles,pick,seeded} from './world-geometry.js';
import {Form,point} from './model-form.js';
import {createFerryHull} from './ferry-hull.js';
export {createFerryHull} from './ferry-hull.js';
import {finishSurface} from './world-surface.js';
import {landscapeAtlas} from './landscape-atlas.js';
const basaltSurface=landscapeAtlas(new URL('./art/volcanic-rock.webp',import.meta.url),'돌담을 쌓은 다공질 현무암',4);

const timber=['#94785b','#a08766','#997d60','#8e775c','#aa9070'];
const rock=['#464849','#4f4e4b','#55534f','#555654','#484b50','#5b5750'];
function patch(tri,a,b,c,d,tint){tri.tri(a,b,c,tint);tri.tri(a,c,d,tint);}

function windbreaks(root,s,l){
  const stone=new Triangles(),r=seeded(67219);
  l.pits.forEach((p,id)=>{
    const angle0=.16*Math.PI,angle1=1.84*Math.PI,span=angle1-angle0;
    // A long crescent has a high windward spine; overlapping joints
    // step down to the two ends of the opening facing the footpath.
    for(let layer=0;layer<4;layer++){
      const count=25-layer*2,trim=.09*layer,begin=angle0+trim,end=angle1-trim,delta=(end-begin)/count;
      const weights=Array.from({length:count},()=>.63+r()*.78);
      const total=weights.reduce((sum,w)=>sum+w,0);let edge=begin;
      for(let i=0;i<count;i++){
        const aa=edge,bb=edge+weights[i]/total*(end-begin);edge=bb;
        const mid=(aa+bb)*.5;
        if(layer>1&&Math.sin((mid-angle0)/span*Math.PI)<.15*layer)continue;
        const shift=layer%2*.42*delta,angle=a=>Math.min(end,Math.max(begin,a+shift));
        const a=angle(aa)+.007,b=angle(bb)-.006;if(b-a<.036)continue;
        const depth=.263+r()*.028-layer*.024,rad=p.r-.147+layer*.003+(r()-.5)*.029;
        const low=layer*.135-.023,high=low+.137+.030*r();
        const pts=(radius,y,aa)=>{
          const x=p.x+Math.sin(aa)*radius,z=p.z+Math.cos(aa)*radius;
          return [x,l.ground(x,z)+y,z];
        };
        const o=rad+depth*.50,inside=rad-depth*.5;
        const lower=[pts(o,low,a),pts(o,low,b),pts(inside,low,b),pts(inside,low,a)];
        const upper=[pts(o+.012,high-.029,a+.004),pts(o-.008,high-.025,b),pts(inside,high-.025,b),pts(inside-.011,high-.029,a)];
        const crown=()=>high+.034*r();
        const cap=[pts(o-.021-r()*.013,crown(),a+.008+r()*.009),pts(o-.028,crown(),b-.006-r()*.01),
          pts(inside+.018,crown(),b-.007),pts(inside+.021+r()*.014,crown(),a+.008)];
        const body=pick(rock,r),face=pick(['#666860','#656562','#5c5e5d','#707062'],r);
        for(let n=0;n<4;n++){
          const j=(n+1)%4;patch(stone,lower[n],lower[j],upper[j],upper[n],body);patch(stone,upper[n],upper[j],cap[j],cap[n],face);
        }
        patch(stone,cap[0],cap[1],cap[2],cap[3],face);
      }
    }
    // A flat enamel marker is on the masonry inside the unwalkable pit.
    const a=.29*Math.PI,x=p.x+Math.sin(a)*(p.r-.15),z=p.z+Math.cos(a)*(p.r-.15),y=l.ground(x,z)+.29;
    s.frame(x,y,z,a,()=>{
      s.part('box',0,.067,.153,.28,.14,.021,'#93794f',-.16);
      for(let n=0;n<=id;n++)s.part('round',(n-id*.5)*.054,.074,.172,.015,.012,.015,'#e1c795',Math.PI/2);
    });
  });
  const wall=stone.mesh(root,{name:'돌담밭 세 곳의 바람막이 현무암',cast:true});
  const mat=finishSurface(wall.material,'rock',false),original=mat.onBeforeCompile;
  mat.onBeforeCompile=(sh,renderer)=>{
    original(sh,renderer);sh.uniforms.islandStone={value:basaltSurface()};
    sh.fragmentShader='uniform sampler2D islandStone;\n'+sh.fragmentShader.replace('#include <alphamap_fragment>',`
      vec3 lava=texture2D(islandStone,surfacePaper()*.74+vPaintPoint.y*.06).rgb;
      float vesicle=dot(lava,vec3(.25,.61,.14));
      diffuseColor.rgb*=clamp(.62+vesicle*3.34,.64,1.38);
      float bloom=smoothstep(.59,.85,paintNoise(vPaintWorld.xz*4.21+vPaintWorld.y))*
        smoothstep(.37,.94,vPaintNormal.y)*smoothstep(.042,.23,vesicle);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.185,.193,.11),bloom*.21);
      #include <alphamap_fragment>`);
  };
  mat.customProgramCacheKey=()=>'dry-laid-island-basalt';
}

function jetty(s,l){
  const d=l.dock,r=seeded(8121),lo=d.z-d.length/2,cols=34;
  for(let k=0;k<cols;k++){
    const z=lo+(k+.5)*d.length/cols;
    s.part('box',d.x,d.y-.050+r()*.007,z,d.width-.030+r()*.045,.11,d.length/cols-.018,pick(timber,r),0,(r()-.5)*.013);
    if(k%3===0)for(const side of [-1,1])s.part('leaf',d.x+side*.83,d.y+.016,z,.022,.009,.016,'#655d50');
  }
  for(const side of [-1,1]){
    const x=d.x+side*.87;
    s.part('box',x,d.y-.20,d.z,.16,.24,d.length,'#6e5946');
    for(const t of [0,.26,.52,.78,.995]){
      const z=lo+t*d.length,tip=d.y+.23+(t>.51?.11:0);
      s.beam(x,l.seaY-.8,z,x,tip,z,.115,'#755f48');
      s.part('round',x,tip+.006,z,.095,.023,.096,'#a38c70');
      if(t>.50){s.part('round',x,tip-.12,z,.112,.060,.112,'#8f8167');s.part('round',x,tip-.18,z,.114,.025,.114,'#afa083');}
    }
  }
  for(const t of [.27,.53,.77])s.beam(d.x-.85,d.y-.56,lo+d.length*t,d.x+.85,d.y-.19,lo+d.length*t,.055,'#87745a');
}

function skiff(root,l){
  const hull=createFerryHull(),m=hull.children[3].material,d=l.dock,x=d.x-1.88,z=d.z+2.17;root.add(hull);
  const tether=new Form();let last=point(x+.03,l.seaY+.50,z+1.85),end=point(d.x-.87,d.y+.04,d.z+d.length*.49);
  const start=last.clone();for(let j=1;j<=10;j++){
    const t=j/10,next=start.clone().lerp(end,t);next.y-=.20*Math.sin(Math.PI*t);
    tether.stem(last,next,.016,.016,'#af9c7e',5);last=next;
  }
  root.add(tether.mesh(m,'매어 둔 삼밧줄'));hull.position.set(x,l.seaY+.102,z);
  return (t,wind)=>{hull.position.y=l.seaY+.102+.024*Math.sin(t*1.15);hull.rotation.set(.011*Math.sin(t*.97),-.036,.012*wind*Math.sin(t*1.31+.4));};
}

function fogCloth(root,n,base){
  const u={clothTime:{value:0},clothWind:{value:1},waterBeads:{value:0},daylight:{value:1}};
  const width=3.13,height=1.62,g=new THREE.PlaneGeometry(width,height,16,9),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),u=(x+width/2)/width,v=(y+height/2)/height;
    p.setXYZ(i,x,y-.15*Math.sin(Math.PI*u)+.026*Math.sin(Math.PI*u*3.0)*(1-v),.13*Math.sin(Math.PI*u)*Math.sin(v*Math.PI));
  }
  const mat=new THREE.ShaderMaterial({uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,u]),fog:true,side:THREE.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`#include <fog_pars_vertex>
varying vec2 vWeave;uniform float clothTime,clothWind;void main(){vWeave=uv;vec3 p=position;
p.z+=sin(uv.x*6.2832+clothTime*1.6)*sin(uv.x*3.14159)*sin(uv.y*3.14159)*.066*clothWind;
vec4 mvPosition=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
    fragmentShader:`#include <fog_pars_fragment>
varying vec2 vWeave;uniform float clothTime,waterBeads,daylight;
void main(){vec2 cells=vec2(vWeave.x*34.+vWeave.y*5.,vWeave.y*15.-vWeave.x*3.);
vec2 grid=abs(fract(cells-.5)-.5)/max(fwidth(cells),vec2(.001));float fiber=1.-smoothstep(.28,1.01,min(grid.x,grid.y));
float sel=fract(sin(dot(floor(cells),vec2(14.73,37.12)))*25938.4);
float drop=(1.-smoothstep(.03,.21,length(fract(cells)-vec2(.09,.06))))*step(.86,sel)*waterBeads;
vec3 col=mix(vec3(.076,.116,.113),vec3(.24,.315,.279),fiber)*(.31+.69*daylight)+drop*vec3(.48,.60,.55);
gl_FragColor=vec4(col,.17+.56*fiber+.15*drop);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}`});
  const mesh=new THREE.Mesh(g,mat);mesh.position.set(n.x-.56,base+1.50,n.z);mesh.name='바람을 받는 안개 그물의 날실과 씨실';root.add(mesh);return mat.uniforms;
}

function fogStation(root,s,l){
  const n=l.net,y=l.ground(n.x,n.z),left=n.x-2.18,right=n.x+1.07,z=n.z;
  for(const x of [left,right]){
    s.beam(x,l.ground(x,z)-.13,z,x,y+2.69,z,.115,'#83745a');
    s.part('round',x,y+2.68,z,.111,.046,.112,'#b8a084');
    for(const h of [.65,2.35])s.part('round',x,y+h,z,.12,.073,.12,'#b8a685');
    for(const side of [-1,1])s.beam(x,y+1.89,z,x+.14*side,l.ground(x,z)-.06,z+.40*side,.025,'#857b64');
  }
  s.beam(left,y+2.32,z,right,y+2.32,z,.033,'#a18d69');
  s.beam(left,y+.53,z+.08,right,y+.43,z+.08,.054,'#778e7d', 'limb',.084);
  s.beam(right,y+.43,z+.08,n.x+1.70,y+.38,z+.08,.044,'#8b9175');
  // A stone cistern sits inside the same protected footprint as the net.
  const cx=n.x+1.79,cz=n.z+.025,base=l.ground(cx,cz),r=.48;
  for(let layer=0;layer<3;layer++)for(let k=0;k<12;k++){
    const a=(k+layer*.5)*TAU/12;
    s.part('masonry',cx+Math.sin(a)*r,base+.101+layer*.18,cz+Math.cos(a)*r,.255,.177,.13,pick(rock,seeded(438+layer*13+k)),0,a);
  }
  s.part('round',cx,base+.43,cz,.409,.025,.409,'#5e8b85');
  for(const side of [-1,1])s.part('box',cx+side*.28,base+.593,cz-.10,.125,.041,.56,'#9c8969',0,.09);
  s.beam(cx,base+.47,cz+.41,cx,base+.44,cz+.57,.029,'#938660');
  const uniforms=fogCloth(root,n,y);
  return (time,weather,light,wind)=>{uniforms.clothTime.value=time;uniforms.clothWind.value=wind;uniforms.daylight.value=light;uniforms.waterBeads.value=weather==='rain'?1:weather==='mist'?.83:.22;};
}

function lookout(s,l){
  const p=l.lookout,y=l.ground(p.x,p.z);
  // The flush compass lets the player stand at the observation point itself.
  s.part('round',p.x,y+.018,p.z,.53,.038,.53,'#777563');
  s.part('round',p.x,y+.046,p.z,.426,.021,.426,'#a0956e');
  for(let j=0;j<8;j++){
    const a=j*TAU/8;
    s.part('box',p.x+Math.sin(a)*.316,y+.061,p.z+Math.cos(a)*.316,j%2?.022:.034,.012,j%2?.070:.118,'#5e665e',0,a);
  }
  // A fixed survey pillar and brass sight give the headland a silhouette.
  const cx=-14.65,cz=-13.75,base=l.ground(cx,cz);
  for(let layer=0;layer<6;layer++){
    const rad=.43-layer*.037;
    for(let j=0;j<9;j++){
      const a=TAU*(j+(layer%2)*.5)/9;
      s.part('masonry',cx+Math.sin(a)*rad,base+.093+layer*.153,cz+Math.cos(a)*rad,
        rad*.78,.157,rad*.49,pick(['#6f706b','#5e6263','#6b6b63','#626769'],seeded(3403+layer*9+j)),0,a);
    }
  }
  s.part('round',cx,base+.96,cz,.336,.089,.336,'#908b76');
  s.part('round',cx,base+1.026,cz,.210,.055,.21,'#8b8064');
  s.beam(cx,base+1.024,cz,cx,base+1.30,cz,.055,'#887b5a');
  s.beam(cx+.21,base+1.22,cz+.17,cx-.31,base+1.41,cz-.29,.063,'#a0926d','limb',.078);
  s.beam(cx-.29,base+1.402,cz-.27,cx-.36,base+1.43,cz-.33,.105,'#716c56');
  s.part('box',p.x,y+.066,p.z,.042,.018,.448,'#60695e',0,.38);
  s.part('leaf',p.x-.071,y+.077,p.z-.17,.072,.016,.105,'#805e48',0,.38);
}

export function historicSites(root,scenery,layout){
  windbreaks(root,scenery,layout);jetty(scenery,layout);lookout(scenery,layout);
  const boat=skiff(root,layout),net=fogStation(root,scenery,layout);
  return (t,weather,light,wind)=>{boat(t,wind);net(t,weather,light,wind);};
}

import * as THREE from 'three';
import {Scenery,Triangles,TAU,pick,seeded} from './world-geometry.js';

// A short channel has a pine-covered lee shore at one end and rows of
// exposed basalt at the other. Both piers are built at the moving hull's scale.
function headland(s,tri,sgn,basalt){
  const rnd=seeded(basalt?60476:41397),reach=basalt?18:16.8;
  const edge=[],width=28,near=sgn*reach;
  for(let i=0;i<=24;i++){
    const x=-9+i*width/24,d=.82*Math.cos(x*.44)+1.55*Math.sin(x*.23+.5),z=near+sgn*d;
    const h=basalt?.38+.19*rnd():.34+.28*rnd();
    edge.push([[x,-.48,z-sgn*1.70],[x,h,z],[x,h+1.00+1.48*(.5+.5*Math.sin(x*.39+.5)),z+sgn*3.1],[x,2.6+1.10*Math.sin(x*.28),z+sgn*10]]);
  }
  for(let i=1;i<edge.length;i++)for(let j=0;j<3;j++){
    const a=edge[i-1][j],b=edge[i][j],c=edge[i][j+1],d=edge[i-1][j+1];
    const tint=basalt?['#6b716c','#51565b','#616855'][j]:['#b4a887','#96977a','#788763'][j];
    tri.tri(a,b,c,tint);tri.tri(a,c,d,tint);
  }
  if(basalt){
    const ash=['#53585a','#5a5d60','#62676a','#52565b'];
    for(let i=0;i<80;i++){
      const x=-7.6+rnd()*24;if(x>-2&&x<4.4)continue;
      const z=near+sgn*(.96*Math.cos(x*.34)+1.5*Math.sin(x*.23+.5)-1.84+rnd()*1.8);
      const y=.82+.85*(.5+.5*Math.cos(x*.7))+.54*rnd();
      s.part('limb',x,y*.38-.14,z,.36+rnd()*.11,y*1.28,.42,pick(ash,rnd),0,0,(rnd()-.5)*.04);
    }
    for(const [x,z,h] of [[-18,1,3.5],[18,4,3.0],[19,4.5,2.1]]){
      for(let k=0;k<11;k++){
        const a=rnd()*TAU,d=rnd()*1.31;
        s.part('limb',x+Math.cos(a)*d,h*.37-d*.29,sgn*z+Math.sin(a)*d,.50,h*(1-.20*d),.50,pick(ash,rnd));
      }
    }
  }else for(let j=0;j<24;j++){
    const x=-8+rnd()*26,z=near+sgn*(4.25+rnd()*4.8),y=1.6+1.55*(.5+.5*Math.sin(x*.39+.5)),h=1.48+rnd()*2.38;
    s.part('limb',x,y+h*.40,z,.10,h,.10,'#736350');
    for(let k=0;k<3;k++)s.part('pine',x,y+h*(.49+k*.21),z,h*(.25-.045*k),h*.65,h*(.25-.046*k),['#536b5c','#607565','#687c69'][k]);
  }
  const z0=sgn*5.1;
  for(let i=0;i<44;i++)s.part('box',1.95,.345,z0+sgn*i*.26,1.68,.11,.248,i%3?'#9f8667':'#b19877');
  for(let i=0;i<8;i++)for(const side of [-1,1])s.part('limb',1.95+side*.72,.09,z0+sgn*i*1.54,.105,1.68,.105,'#817057');
  for(let i=0;i<2;i++)s.part('box',1.95+(i-.5)*1.28,.19,z0+sgn*5.6,.13,.21,11.55,'#79614d');
}

function water(scene){
  const geometry=new THREE.PlaneGeometry(188,188,63,63);geometry.rotateX(-Math.PI/2);
  const clock={value:0},chop={value:1},hull={value:new THREE.Vector2()};
  const material=new THREE.MeshStandardMaterial({color:'#527f86',roughness:.52,metalness:.10});
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{ferrySeconds:clock,ferryWind:chop,ferryHull:hull});
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 channelPoint;uniform float ferrySeconds,ferryWind;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
channelPoint=position.xz;transformed.y+=(.028*sin(position.x*.9+position.z*.48+ferrySeconds*1.15)+.023*cos(position.z*1.1-position.x*.64-ferrySeconds*.9))*ferryWind;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 channelPoint;uniform float ferrySeconds;uniform vec2 ferryHull;')
      .replace('#include <color_fragment>',`#include <color_fragment>
vec2 p=channelPoint;float t=ferrySeconds;float bend=sin(p.y*.7+p.x*.57+t*.7)+.42*cos(p.x*.88-p.y*.29-t*.48);
float phase=p.x*8.30+p.y*3.6+3.35*bend+t*1.25;
float crest=smoothstep(.89,.996,sin(phase))*(1.-smoothstep(.22,1.72,fwidth(phase)));
float fleck=smoothstep(.54,.84,.48+.32*sin(1.73*p.x-2.89*p.y+t*.42)+.22*cos(p.x*2.03+p.y*3.41));
float sand=smoothstep(11.8,16.6,abs(p.y)+.7*bend);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.29,.46,.43),sand*.62)*(.90+.047*bend);
diffuseColor.rgb+=crest*fleck*vec3(.082,.093,.077);
vec2 local=p-ferryHull;float keel=length(local*vec2(1.61,.65));
diffuseColor.rgb*=.74+.26*smoothstep(.55,1.50,keel);
float brim=1.-smoothstep(.012,.083,abs(keel-.98-.025*bend));
diffuseColor.rgb+=brim*(.025+.095*fleck)*vec3(.72,.79,.66);`);
  };
  material.customProgramCacheKey=()=>'ferry-channel-v1';
  const mesh=new THREE.Mesh(geometry,material);mesh.receiveShadow=false;mesh.name='해협의 물결';scene.add(mesh);
  return (t,conditions,boat)=>{clock.value=t;chop.value=conditions?.weatherId==='rain'?1.4:.86;hull.value.set(boat.x,boat.z);};
}

function wake(scene){
  const lines=new Triangles(),rnd=seeded(5269);
  for(const side of [-1,1])for(let k=0;k<4;k++){
    const lag=k*.35,fade=1-k*.11;
    for(let j=0;j<18;j++){
      if(rnd()<(k===0?.14:.29))continue;
      const a=j/18,b=(j+.58+rnd()*.31)/18;
      const edge=t=>[side*(.37+(k*.074)+t*(1.31-.31*t)+.022*Math.sin(28*t+k)),.076+.018*t, .23+lag+t*4.50];
      const p=edge(a),q=edge(b),w=.012+.054*(1-a)*fade;
      lines.tri(p,q,[q[0]+side*w,q[1],q[2]-.05],'#d8dcc1');
      lines.tri(p,[q[0]+side*w,q[1],q[2]-.05],[p[0]+side*w,p[1],p[2]-.05],'#c5d4c4');
    }
  }
  const marks=lines.mesh(scene,{name:'뱃전에서 퍼지는 물살',lit:false,cast:false,receive:false});
  marks.material.transparent=true;marks.material.depthWrite=false;marks.renderOrder=1;
  return marks;
}

export function addFerryChannel(scene,from){
  const s=new Scenery(scene),banks=new Triangles();
  headland(s,banks,1,from==='island');headland(s,banks,-1,from==='coast');
  banks.mesh(scene,{name:'검은모래섬과 파도곶 사이 양쪽 물가',cast:false});
  s.finish();return {water:water(scene),wake:wake(scene)};
}

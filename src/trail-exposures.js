import * as THREE from 'three';
import {TAU,seeded,smooth} from './world-geometry.js';
import {surfaceMap} from './surface-maps.js';

// Stream incision exposes the bedding beneath the path. Its upper lip ends
// inside the existing ground and its foot extends beneath the moving water.
export function addTrailExposures(root,field){
  const pass=field.spec.id==='pass';
  if(!pass&&field.spec.id!=='headland')return;
  const rnd=seeded(field.spec.seed+983),pos=[],col=[],uv=[],geology=[],indices=[],lightIndices=[];
  const layers=pass?['#635e53','#7b7867','#929280','#7a7b6d','#919488']:['#615e58','#81766b','#8f8a78','#77796e','#8f9787'];
  const pigment=new THREE.Color();
  function connect(target,k,from,side){
    if(side<0)target.push(from-1,k-1,k,from-1,k,from);
    else target.push(from-1,k,k-1,from-1,from,k);
  }
  function shelf(center,length,side){
    const x0=center-length*.5,n=Math.ceil(length/.43)+1;
    const shelves=pass?6:5,phase=rnd()*TAU;
    for(let i=0;i<=n;i++){
      const x=x0+length*i/n,t=i/n,fade=smooth(0,.15,t)*(1-smooth(.83,1,t));
      const m=field.creekZ(x),w=field.creekWidth(x),water=field.water(x);
      const edge=field.land(x,m+side*(w+1.21)),rise=edge-water;
      for(let j=0;j<=shelves;j++)for(let lip=0;lip<2;lip++){
        const v=Math.min(1,(j+(lip?.74:0))/shelves);
        // The upper edge is irregular along strike. A heather-topped promontory
        // leaves a different strip of rock visible from the opposing bank.
        const joint=.12*Math.sin(x*.71+phase)+.06*Math.sin(x*1.84+v*.6);
        const val=v+.035*Math.sin(t*5.8+phase)*Math.sin(Math.PI*v);
        const reach=(.13+(.17+.17*Math.sin(t*6.7+phase)**2)*Math.sin(v*Math.PI))*(lip?1:.41);
        const rawD=-.62+(1.91+joint)*val;
        const rr=w+rawD,ground=field.land(x,m+side*rr);
        const faceY=ground-.11+.27*fade*(.35+.65*Math.sin(v*Math.PI))+.045*Math.sin(x*2.5+v*12);
        const z=m+side*(rr-reach*fade+.14*(1-fade)+.085*smooth(.84,1,v));
        const y=field.onDeck(x,z)?Math.min(faceY,field.deck(z)-.18):faceY;
        pos.push(x,y,z);uv.push(x*.44+.12*z,y*.49+.13*z);
        const bedLayer=Math.floor((j+Math.sin(x*.31+phase)*.64+layers.length)%layers.length);
        pigment.set(layers[bedLayer]).multiplyScalar((lip?.90:1.05)*(.88+.14*Math.sin(x*.61+v*6+phase)**2));
        col.push(pigment.r,pigment.g,pigment.b);
        geology.push(y-water,rise,Math.sin(t*Math.PI)*fade);
        if(i===0||j===0&&lip===0)continue;
        const k=pos.length/3-1,stride=(shelves+1)*2,b=k-stride;
        connect(indices,k,b,side);
        if(i%2===0||i===n)connect(lightIndices,k,k-(i%2===0?2:1)*stride,side);
      }
    }
  }
  for(const side of [-1,1]){
    let x=-25+rnd()*1.7;
    while(x<27){
      const length=3.1+rnd()*5.5,center=x+.5*length;
      const z=field.creekZ(center)+side*field.creekWidth(center);
      if((!field.coastal||field.seaDistance(center,z)<-.90)&&
        field.land(center,z+side*1.26)>field.water(center)+1.45)shelf(center,length,side);
      x+=length*(.73+.12*rnd());
    }
  }
  if(!indices.length)return;
  const g=new THREE.BufferGeometry();
  for(const [name,values,size] of [['position',pos,3],['color',col,3],['uv',uv,2],['exposure',geology,3]]){
    g.setAttribute(name,new THREE.Float32BufferAttribute(values,size));
  }
  g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
  const stone=surfaceMap(pass?'stone':'sandstone');
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.93,side:THREE.DoubleSide});
  const weather={weatherWet:{value:0},weatherSnow:{value:0},weatherRain:{value:0},weatherTime:{value:0},weatherSky:{value:new THREE.Color()}};
  mat.userData.weather=weather;
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,weather);
    if(stone)shader.uniforms.stoneScan={value:stone};
    shader.vertexShader='attribute vec3 exposure;varying vec3 gorge;varying vec3 bedPoint;varying vec2 cliffUV;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n gorge=exposure;bedPoint=position;cliffUV=uv;');
    shader.fragmentShader='varying vec3 gorge;varying vec3 bedPoint;varying vec2 cliffUV;uniform float weatherWet,weatherSnow;\n'+
      (stone?'uniform sampler2D stoneScan;\n':'')+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 p=bedPoint;
        float lens=sin(.65*p.x+.27*p.z+1.9*p.y)+.52*sin(1.9*p.x-.40*p.y);
        float lamina=sin(p.y*18.4+p.x*1.59+p.z*.91+1.96*lens);
        float resolve=1.-smoothstep(.72,2.,fwidth(p.y)*18.4+fwidth(p.x)*1.59);
        float layer=smoothstep(.52,.98,lamina)*resolve;
        ${stone?`vec3 chip=texture2D(stoneScan,cliffUV).rgb;
        diffuseColor.rgb*=clamp(.32+1.97*dot(chip,vec3(.24,.65,.11)),.54,1.51);`:''}
        diffuseColor.rgb*=.93+.10*layer+.055*lens;
        float wet=1.-smoothstep(.09,.93,gorge.x+.10*lens);wet=max(wet,weatherWet*.54);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.46,.58,.59),wet);
        float vein=smoothstep(.88,.98,lamina)*smoothstep(-.12,1.22,lens)*resolve;
        diffuseColor.rgb+=vec3(.08,.071,.053)*vein;
        float lichen=smoothstep(.48,.95,gorge.x/max(gorge.y,.3))*smoothstep(.31,1.33,lens+layer*.5);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.24,.12),lichen*.62);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.61,.70,.72),weatherSnow*lichen*.75);`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(.91,.52,wet);');
  };
  mat.customProgramCacheKey=()=>'trail-rock-shelf-v1-'+field.spec.id;
  const wall=new THREE.Mesh(g,mat),full=g.index,light=new THREE.Uint16BufferAttribute(lightIndices,1);
  wall.userData.setSceneryLight=on=>{const next=on?light:full;if(g.index!==next){g.dispose();g.setIndex(next);}};
  wall.name='물가에 드러난 기반암';wall.receiveShadow=true;root.add(wall);
}

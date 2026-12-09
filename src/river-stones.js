import {addCreekSunlight} from './creek-sunlight.js';
import * as THREE from 'three';
import {surfaceMap} from './surface-maps.js';

export function washedStoneGeometry(sides=14,light=false) {
  const rows=light?[[-.65,.67],[.025,1.01],[.68,.58]]:[[-.71,.50],[-.52,.78],[-.29,.94],[.045,1.0],[.29,.94],[.50,.83],[.67,.65],[.765,.37]],pts=[],indices=[];
  for(let j=0;j<rows.length;j++){
    const [height,radius]=rows[j];
    for(let i=0;i<sides;i++){
      const a=i/sides*2*Math.PI,rot=a+.102*Math.sin(height*1.46+1.08*a);
      const lobe=1+.077*Math.sin(a*3+.3)+.054*Math.sin(a*5-1);
      const top=height+.054*Math.sin(a*3+height*.81)+.032*Math.cos(a*2-height*.84);
      pts.push(Math.cos(rot)*radius*lobe+.080*height,top,Math.sin(rot)*radius*lobe-.052*height);
      if(j>0){const b=(j-1)*sides+i,c=(j-1)*sides+(i+1)%sides;indices.push(b,b+sides,c,c,b+sides,c+sides);}
    }
  }
  const cap=pts.length/3;pts.push(.095,.825,-.072,0,-.72,0);
  for(let i=0;i<sides;i++){const next=(i+1)%sides;indices.push(cap,(rows.length-1)*sides+next,(rows.length-1)*sides+i,cap+1,i,next);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));g.setIndex(indices);g.computeVertexNormals();return g;
}

export function washedStoneFinish(material) {
  material.flatShading=false;material.roughness=.82;
  const scan=surfaceMap('stone'),shape=surfaceMap('stone','surface');
  const weather={weatherWet:{value:0},weatherSnow:{value:0},weatherTime:{value:0},weatherRain:{value:0},weatherSky:{value:new THREE.Color()}};
  material.userData.weather=weather;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,weather);
    if(scan){shader.uniforms.boulderGrain={value:scan};shader.uniforms.boulderShape={value:shape};}
    shader.vertexShader='varying vec3 streamStone;varying vec3 stoneWorld;varying float facingUp;varying vec3 mineralNormal;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      vec3 scl=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      streamStone=position*scl+instanceMatrix[3].xyz*.57; stoneWorld=(instanceMatrix*vec4(position,1.)).xyz;
      mineralNormal=normal/scl;facingUp=(normalize(mat3(instanceMatrix)*(normal/max(scl*scl,vec3(.0001))))).y;
    `);
    shader.fragmentShader=(scan?`uniform sampler2D boulderGrain,boulderShape;
      vec3 stoneRelief(vec2 st,vec2 tilt,vec3 n,vec3 eyeX,vec3 eyeY){
        vec3 a=cross(eyeY,n),b=cross(n,eyeX);vec2 dx=dFdx(st),dy=dFdy(st);
        vec3 t=a*dx.x+b*dy.x,s=a*dx.y+b*dy.y;
        return (tilt.x*t+tilt.y*s)*inversesqrt(max(.0000000001,max(dot(t,t),dot(s,s))));
      }
      `:'')+'uniform float weatherWet,weatherSnow; varying vec3 streamStone;varying vec3 stoneWorld;varying float facingUp;varying vec3 mineralNormal;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 p=streamStone;
      float coarse=sin(p.x*10.+p.z*6.3+sin(p.y*14.))*sin(p.z*8.-p.y*11.+p.x*3.);
      float grain=sin(p.x*48.-p.z*29.+p.y*27.)*sin(p.y*51.+p.z*36.);
      float canResolve=1.-smoothstep(.3,2.,length(fwidth(p))*48.);
      float creekAxis=-10.+1.55*sin(stoneWorld.x*.145+.4)+.45*sin(stoneWorld.x*.35);
      float waterMargin=1.-smoothstep(2.45,3.05,abs(stoneWorld.z-creekAxis));
      float bandHeight=stoneWorld.y+.70+.012*coarse;
      float inWet=(1.-smoothstep(-.022,.105,bandHeight))*waterMargin;
      diffuseColor.rgb*=.91+.071*coarse+.051*grain*canResolve;
      float mineralRough=.82;
      ${scan?`// Project the mineral photograph along the local normal of the rock.
      // A single diagonal projection stretches into streaks on one flank.
      vec3 weight=pow(abs(normalize(mineralNormal)),vec3(4.));
      weight/=max(.000001,weight.x+weight.y+weight.z);
      vec2 faceX=p.zy*.98+vec2(.37,.21),faceY=p.xz*.98,faceZ=p.xy*.98+vec2(.16,.53);
      vec3 mineral=weight.x*texture2D(boulderGrain,faceX).rgb+weight.y*texture2D(boulderGrain,faceY).rgb+weight.z*texture2D(boulderGrain,faceZ).rgb;
      vec3 cutX=texture2D(boulderShape,faceX).rgb,cutY=texture2D(boulderShape,faceY).rgb,cutZ=texture2D(boulderShape,faceZ).rgb;
      float quartz=clamp(.38+2.77*dot(mineral,vec3(.24,.65,.11)),.40,1.67);
      diffuseColor.rgb*=quartz;diffuseColor.rgb+=.16*(mineral-mineral.g);
      mineralRough=.61+.34*dot(weight,vec3(cutX.b,cutY.b,cutZ.b));`:''}
      inWet=max(inWet,weatherWet*(.45+.46*max(0.,facingUp)));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.57,.70,.72),inWet);
      float moss=smoothstep(.40,.78,coarse*.64+grain*.12*canResolve+.38*max(0.,facingUp))*smoothstep(.11,.73,facingUp)*(1.-inWet);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.167,.073),moss*.66);
      float lee=.50+.24*sin(p.x*4.2+p.z*2.7)+.19*cos(p.z*3.8-p.y*1.6)+coarse*.23;
      float film=waterMargin*(1.-smoothstep(-.24,.095,bandHeight))*
        smoothstep(.32,.78,lee)*smoothstep(-.16,.74,facingUp);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.51,.67,.33),film*.71);
      float frost=smoothstep(.27,.84,facingUp)*smoothstep(.88-weatherSnow*.98,1.05-weatherSnow*.97,.55+.32*coarse+.12*grain*canResolve);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.72,.76),frost*.85*weatherSnow);
    `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(mineralRough,.35,inWet);');
    if(scan)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec3 stoneX=dFdx(-vViewPosition),stoneY=dFdy(-vViewPosition);
      vec3 relief=weight.x*stoneRelief(faceX,cutX.rg*2.-1.,normal,stoneX,stoneY)
        +weight.y*stoneRelief(faceY,cutY.rg*2.-1.,normal,stoneX,stoneY)
        +weight.z*stoneRelief(faceZ,cutZ.rg*2.-1.,normal,stoneX,stoneY);
      normal=normalize(normal+relief*mix(.86,.40,inWet));`);
  };
  material.customProgramCacheKey=()=>'water-washed-stone-v4';return addCreekSunlight(material,'stoneWorld');
}

// Keep the rounded outline on arm's-length stones. Upstream stones use a
// simpler hull while retaining their measured place, colour and wet line.
export function riverStoneDetail(group){
  const high=group.getObjectByName('scenery-bankstone');if(!high?.isInstancedMesh||high.count<12)return ()=>{};
  const count=high.count,positions=high.instanceMatrix.array.slice(),colours=high.instanceColor.array.slice(),close=new Uint8Array(count);
  const far=new THREE.InstancedMesh(washedStoneGeometry(9,true),high.material,count);
  far.name=high.name;far.castShadow=high.castShadow;far.receiveShadow=high.receiveShadow;far.boundingSphere=high.boundingSphere.clone();
  far.setColorAt(0,new THREE.Color(1,1,1));far.count=0;group.add(far);
  for(const m of [high,far]){m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.instanceColor.setUsage(THREE.DynamicDrawUsage);}
  const last=new THREE.Vector3(Infinity,0,0);
  return camera=>{
    const p=camera.position;if(last.distanceToSquared(p)<.27**2)return;last.copy(p);high.count=far.count=0;
    for(let i=0;i<count;i++){
      const o=i*16,x=positions[o+12]-p.x,y=positions[o+13]-p.y,z=positions[o+14]-p.z;
      const width=Math.hypot(positions[o],positions[o+1],positions[o+2]);
      // A large erratic still occupies several pixels farther upstream than a pebble.
      const reach=(2.7+width*4.9)*(close[i]?1.12:.96);
      close[i]=Number(x*x+y*y+z*z<reach*reach);
      const m=close[i]?high:far,n=m.count++;
      m.instanceMatrix.array.set(positions.subarray(o,o+16),n*16);m.instanceColor.array.set(colours.subarray(i*3,i*3+3),n*3);
    }
    for(const m of [high,far]){
      m.visible=m.count>0;if(!m.visible)continue;
      m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,m.count*16);m.instanceMatrix.needsUpdate=true;
      m.instanceColor.clearUpdateRanges();m.instanceColor.addUpdateRange(0,m.count*3);m.instanceColor.needsUpdate=true;
    }
  };
}

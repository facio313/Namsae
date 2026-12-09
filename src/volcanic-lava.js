import * as THREE from 'three';
import {landscapeAtlas} from './landscape-atlas.js';
import {volcanicSurfLine} from './volcanic-surf-line.js';
import {Triangles,TAU,pick,seeded,smooth} from './world-geometry.js';

const shale=['#454746','#3b4243','#53504e','#4c4f4c','#534f4a'];
const crust=['#494a47','#57534c','#454743','#534e49'];
const tuff=['#877366','#786b62','#756864','#806f60'];
const distant=['#63787b','#697c80','#526870','#718083'];
function facet(tri,a,b,c,d,ink){tri.tri(a,c,b,ink);tri.tri(b,c,d,ink);}

// Thin cooled flow fronts follow the local slope, including the underside on
// the downhill edge. The walkable sand remains continuous across each crust.
export function lavaBenches(tri,layout){
  const rnd=seeded(7432551),contains=(x,z)=>layout.pathDistance(x,z)>1.46&&layout.radius(x,z)<1.041&&
    layout.ground(x,z)>layout.seaY-.05&&layout.pits.every(p=>Math.hypot(x-p.x,z-p.z)>p.r+.85)&&
    Math.hypot(x-layout.net.x,z-layout.net.z)>3.50&&Math.hypot(x-layout.lookout.x,z-layout.lookout.z)>2.5;
  for(const [cx,cz,sweep,length] of [[-9.5,16.8,1.18,5.8],[.9,18.9,-.82,5.3],
    [-10.0,4.8,2.19,4.8],[5.9,-8.3,-.81,4.4],[-11.2,-16.5,-.54,5.3],[7.2,6.4,-.69,3.8]]){
    const a=Math.cos(sweep),s=Math.sin(sweep);
    for(let i=0;i<18;i++){
      const along=(rnd()-.5)*length,across=(rnd()-.5)*2.1, x=cx+a*along-s*across,z=cz+s*along+a*across;
      const len=.26+.79*rnd(),width=.21+.40*rnd(),height=.032+.063*rnd(),spin=sweep+.53*Math.sin(along*.73)+.55*(rnd()-.5);
      const contour=Array.from({length:8},(_,j)=>{
        const az=TAU*j/8+(rnd()-.5)*.26,shrink=.74+.37*rnd(),u=Math.cos(az)*len*shrink,v=Math.sin(az)*width*shrink;
        return [x+u*Math.cos(spin)-v*Math.sin(spin),z+u*Math.sin(spin)+v*Math.cos(spin)];
      });
      if(!contains(x,z)||!contour.every(([px,pz])=>contains(px,pz)))continue;
      const core=[x,layout.ground(x,z)+height,z],crown=contour.map(([px,pz])=>[px,layout.ground(px,pz)+height*(.18+.20*rnd()),pz]);
      for(let j=0;j<contour.length;j++){
        const n=(j+1)%contour.length,edge=crown[j],next=crown[n],low=contour[j],lowNext=contour[n];
        const bottom=[low[0],layout.ground(...low)-.055,low[1]],bottomNext=[lowNext[0],layout.ground(...lowNext)-.055,lowNext[1]];
        tri.tri(edge,core,next,pick(crust,rnd));facet(tri,bottom,bottomNext,edge,next,pick(shale,rnd));
      }
    }
  }
}

// A breached caldera has an open sea-facing notch and an inward-facing crater
// wall. A lower, flat-topped tuff bank, an eroded sea arch and teeth occupy
// other bearings so the island skyline reveals how far the player has turned.
function caldera(tri,cx,cz,radius,height,heading,light){
  const n=light?54:108,rings=[],sea=-1.3;
  const outline=[[1.08,0],[1.01,.026],[.95,.10],[.91,.18],[.84,.21],[.80,.31],[.775,.325],
    [.74,.43],[.718,.46],[.69,.53],[.66,.58],[.637,.68],[.61,.70],[.592,.82],
    [.565,.95],[.537,1],[.511,.97],[.482,.79],[.457,.69],[.41,.53],[.37,.34],[.32,.19],[.24,.093],[.16,.046],[.084,.020]];
  const profile=light?outline.filter((_,i)=>i%2===0||i===15):outline;
  for(const [rr,hh] of profile){
    const ring=[];
    for(let i=0;i<n;i++){
      const a=i/n*TAU,c=Math.cos(a),s=Math.sin(a);
      const rough=1+.021*Math.sin(17*a-.24)+.016*Math.sin(28*a+.90)+.008*Math.cos(41*a);
      const flank=.80+.17*Math.sin(a*2-1.13)+.13*Math.cos(a*3+.44)+.066*Math.sin(a*7-.4)+.029*Math.sin(14*a+.3)+.016*Math.cos(23*a);
      const notch=.85*smooth(.61,.985,Math.cos(a-1.24));
      const channel=1-Math.abs(Math.sin(7*a+.81*Math.sin(3*a)+3.04*rr))**.54;
      const radii=rough*(1-.092*Math.cos(a*6+hh*.84)*(1-hh)-.047*Math.sin(a*9+hh)-.044*channel);
      const erosion=channel*(.12+.55*Math.sin(Math.PI*hh)**.83);
      const u=c*radius*rr*radii+(1-rr)*radius*.15,v=s*radius*rr*.64*radii;
      const relief=height*(flank-notch)*hh*(1-.48*erosion);
      const grit=(.19*Math.sin(a*29+rr*11)+.14*Math.cos(a*13+rr*14))*(.11+.89*Math.sin(hh*Math.PI)**2);
      const y=sea+Math.max(-.36,relief)+grit*smooth(.10,.31,rr);
      ring.push([cx+u*Math.cos(heading)-v*Math.sin(heading),y,cz+u*Math.sin(heading)+v*Math.cos(heading)]);
    }
    rings.push(ring);
  }
  const dark=new THREE.Color('#737674'),rust=new THREE.Color('#b38569'),lichen=new THREE.Color('#87957a');
  const shade=(row,i)=>{
    const v=rings[row][i],ridge=profile[row][1],patch=Math.sin(v[0]*.63+.62*Math.cos(v[2]*.44))+.75*Math.cos(v[2]*.55-v[1]);
    return dark.clone().lerp(rust,smooth(-.37,.96,patch)*(.32+.34*Math.cos(v[1]*1.49)**2))
      .lerp(lichen,smooth(.66,.90,ridge)*smooth(-.28,1.13,patch)*.55)
      .multiplyScalar(.90+.13*Math.cos(v[1]*2.82+v[0]*.29));
  };
  for(let j=1;j<rings.length;j++)for(let i=0;i<n;i++){
    const k=(i+1)%n,A=rings[j-1],B=rings[j],a=shade(j-1,i),b=shade(j-1,k),c=shade(j,i),d=shade(j,k);
    tri.tri(A[i],B[i],A[k],a,c,b);tri.tri(A[k],B[i],B[k],b,c,d);
  }
  // The flooded crater is still a continuous basin. An unclosed inner ring
  // made the original caldera look like a second arch from the lookout.
  const last=rings.at(-1),floor=[cx+radius*.15*Math.cos(heading),sea+.08,cz+radius*.15*Math.sin(heading)];
  for(let i=0;i<n;i++)tri.tri(last[i],floor,last[(i+1)%n],dark);
}
function tuffBank(tri,cx,cz,length,depth,height,heading,rnd,light){
  const n=light?30:60,rings=[],outline=Array.from({length:n},(_,i)=>.98+.046*Math.sin(i/n*TAU*5)+.029*Math.cos(i/n*TAU*9)+.032*(rnd()-.5));
  for(const [width,h] of [[1,0],[.98,.08],[.94,.23],[.89,.26],[.84,.36],[.81,.44],[.78,.46],[.75,.62],[.72,.69],[.69,.74],[.61,.80],[.46,.85],[.29,.89],[.075,.90]]){
    rings.push(outline.map((v,i)=>{
      const t=TAU*i/n,c=Math.cos(t),s=Math.sin(t),u=c*length*width*v,w=s*depth*width*v;
      const throat=1-Math.abs(Math.sin(8*t+1.6*width+.61*Math.cos(3*t)))**.65;
      const h0=(.73+.16*c+.075*Math.sin(3*t)+.055*Math.cos(t*6)-.11*throat)*height*h;
      return [cx+u*Math.cos(heading)-w*Math.sin(heading),-1.47+h0,cz+u*Math.sin(heading)+w*Math.cos(heading)];
    }));
  }
  for(let j=1;j<rings.length;j++)for(let i=0;i<n;i++){const k=(i+1)%n;
    facet(tri,rings[j-1][i],rings[j-1][k],rings[j][i],rings[j][k],pick(j===3?tuff:j>5?['#7d8780','#727d75']:distant,rnd));}
}
function seaArch(tri,cx,cz,heading,rnd,light){
  const px=(u,y,v)=>[cx+u*Math.cos(heading)-v*Math.sin(heading),y,cz+u*Math.sin(heading)+v*Math.cos(heading)];
  const n=light?19:35,sections=Array.from({length:n},(_,i)=>{
    const u=(i/(n-1)-.5)*12.75,opening=Math.max(0,1-((u+.17)/3.23)**2),base=-1.47;
    const underside=base+opening**.61*(4.14+.27*Math.cos(u*2.31)+.15*Math.sin(u*3.39)),peak=base+.24+6.49*(1-Math.abs((u+.31)/7.35)**1.8)+.36*Math.sin(u*2.4)+.24*rnd();
    const v=1.31-.42*opening+.20*Math.cos(u*1.3)+.17*rnd(),offset=.28*Math.sin(u*.80);
    const side=v*(.91+.13*Math.cos(u*2.1));
    return [px(u,underside,offset-v*.85),px(u,underside+(peak-underside)*.27,offset-side),
      px(u,underside+(peak-underside)*.66,offset-side*.91),px(u,peak-.35,offset-v*.81),px(u,peak,offset),
      px(u,peak-.48,offset+v*.78),px(u,underside+(peak-underside)*.54,offset+side),px(u,underside,offset+v*.87)];
  });
  for(let i=1;i<sections.length;i++)for(let j=0;j<sections[i].length;j++){
    const n=(j+1)%sections[i].length;facet(tri,sections[i-1][j],sections[i][j],sections[i-1][n],sections[i][n],pick(j===3||j===4?distant:shale,rnd));}
  for(const end of [sections[0],sections.at(-1)]){
    for(let k=1;k<end.length-1;k++)tri.tri(end[0],end[k],end[k+1],shale[0]);
  }
}
const rockImage=new URL('./art/volcanic-rock.webp',import.meta.url);
const volcanicRock=landscapeAtlas(rockImage,'다공질 현무암과 응회암',4);

function horizonGeometry(light){
  const tri=new Triangles(),r=seeded(6920415);
  caldera(tri,-34,-51,19.8,10.8,-.19,light);
  tuffBank(tri,-60,-22,10.8,6.1,6.4,-.59,r,light);
  tuffBank(tri,53,-53,13.7,5.3,4.7,-.19,r,light);
  tuffBank(tri,71,25,9.6,4.6,5.5,-.81,r,light);
  seaArch(tri,-45,34,.91,r,light);
  const g=new THREE.BufferGeometry(),p=new THREE.Float32BufferAttribute(tri.positions,3);
  g.setAttribute('position',p);g.setAttribute('color',new THREE.Float32BufferAttribute(tri.colors,3));
  g.computeVertexNormals();g.computeBoundingSphere();
  const n=g.attributes.normal,old=n.array.slice(),groups=new Map(),keys=[];
  for(let i=0;i<p.count;i++){
    const key=Math.round(p.getX(i)*1000)+','+Math.round(p.getY(i)*1000)+','+Math.round(p.getZ(i)*1000);
    keys.push(key);if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(i*3);
  }
  // Weathered scree catches light across several small facets. Only sharp
  // joints in the crater lip or the underside of the arch retain a hard edge.
  for(let i=0;i<p.count;i++){
    const k=i*3,ox=old[k],oy=old[k+1],oz=old[k+2];let x=ox*1.15,y=oy*1.15,z=oz*1.15;
    for(const j of groups.get(keys[i])){
      const dot=ox*old[j]+oy*old[j+1]+oz*old[j+2];
      if(dot<.77)continue;x+=old[j]*dot;y+=old[j+1]*dot;z+=old[j+2]*dot;
    }
    const len=Math.hypot(x,y,z)||1;n.setXYZ(i,x/len,y/len,z/len);
  }
  return g;
}

export function volcanicHorizon(root,seaLevel=-.66){
  const tex=volcanicRock();tex.wrapS=tex.wrapT=THREE.MirroredRepeatWrapping;
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.93,metalness:.016});
  const wet={value:0};mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{volcanicStone:{value:tex},volcanicWet:wet});
    shader.vertexShader='varying vec3 basaltPoint;varying float basaltUp;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n basaltPoint=position;basaltUp=normal.y;');
    shader.fragmentShader='uniform sampler2D volcanicStone;uniform float volcanicWet;varying vec3 basaltPoint;varying float basaltUp;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 p=basaltPoint;float up=clamp(abs(basaltUp),0.,1.);
        vec2 vertical=vec2(.74*p.x+.45*p.z,.92*p.y+.065*p.z);
        vec3 face=texture2D(volcanicStone,vertical*.28).rgb,cap=texture2D(volcanicStone,p.xz*.31).rgb;
        vec3 rock=mix(face,cap,up*up);
        float cracks=dot(rock,vec3(.25,.61,.14)),pits=smoothstep(.020,.105,cracks);
        float bed=p.y*4.9+.31*p.x-.12*p.z+1.2*sin(p.x*.49+p.z*.15);
        float narrow=smoothstep(.75,.99,sin(bed))*(1.-smoothstep(.46,2.,fwidth(bed)));
        float drape=.55+.27*sin(p.z*1.23+p.x*.31+p.y*.24)+.18*sin(p.x*.88+p.z*.63);
        float rillPhase=p.x*1.69-.52*p.z+.24*p.y+1.45*sin(p.y*.63+p.z*.21)+.53*sin(p.x*.48);
        float rill=smoothstep(.46,.985,cos(rillPhase))*(1.-smoothstep(.48,2.1,fwidth(rillPhase)))*(1.-smoothstep(.60,.92,up));
        diffuseColor.rgb*=clamp(.51+5.13*cracks+.38*(pits-.5),.34,1.76)*(.91+.17*drape+.12*narrow-.19*rill);
        diffuseColor.rgb+=.47*(rock-vec3(cracks));
        float salt=1.-smoothstep(-.36,.62,p.y+.16*drape);
        float red=smoothstep(.54,.83,drape)*(1.-smoothstep(.58,.92,up))*(1.-salt);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.208,.108,.075)*(.69+.55*pits),red*.23);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.52,.65,.70),max(salt*.84,volcanicWet*.44));
      `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
        vec3 rx=cross(sy,normal),ry=cross(normal,sx);float determinant=dot(sx,rx);
        float grain=cracks*.39+.060*narrow-.085*rill;
        vec3 gradient=dFdx(grain)*rx+dFdy(grain)*ry;
        normal=normalize(abs(determinant)*normal-sign(determinant)*gradient);
      `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(.95,.49,max(salt*.78,volcanicWet*.36));');
  };
  mat.customProgramCacheKey=()=>'volcanic-horizon-v1';
  const high=horizonGeometry(false),mesh=new THREE.Mesh(high,mat);
  let low=null;
  mesh.userData.setSceneryLight=on=>{
    if(on&&!low)low=horizonGeometry(true);const next=on?low:high;
    if(mesh.geometry!==next){mesh.geometry.dispose();mesh.geometry=next;}
  };
  mesh.name='수평선 너머 침식된 화산섬';root.add(mesh);
  const tide=volcanicSurfLine(root,high,seaLevel);
  return (time,weather,day)=>{wet.value=weather==='rain'?.9:weather==='mist'?.42:0;tide(time,weather,day);};
}

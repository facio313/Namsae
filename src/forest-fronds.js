import * as THREE from 'three';
import {treeFernCrown} from './forest-tree-fern.js';
import {landscapeAtlas} from './landscape-atlas.js';
import {TAU,seeded} from './world-geometry.js';

const image=new URL('./art/forest-fronds.webp',import.meta.url);
const atlas=landscapeAtlas(image,'mist forest fronds',2);

// Every sheet bends along the rachis and folds gently across it. The translucent
// spaces between pinnae belong to the photographed silhouette at every angle.
export class ForestFronds {
  constructor(){
    this.pos=[];this.uv=[];this.normal=[];this.shade=[];this.index=[];this.sparseIndex=[];this.sheets=0;
  }
  add(origin,angle,reach,rise,dip,width,twist,tile,brightness=1,rows=7){
    const retain=this.sheets++%2===0;
    const ca=Math.cos(angle),sa=Math.sin(angle),start=this.pos.length/3,tx=(tile%2)*.5,ty=tile<2?.5:0;
    for(let j=0;j<=rows;j++){
      const t=j/rows;
      const lift=Math.sin(t*Math.PI)*rise+t*dip;
      const slope=(Math.PI*Math.cos(t*Math.PI)*rise+dip)/Math.max(.04,reach);
      for(let i=0;i<3;i++){
        const side=i-1,across=side*width,forward=reach*t;
        const fold=width*.29*Math.abs(side)*(.32+.68*Math.sin(t*Math.PI));
        const lean=twist*t*t;
        this.pos.push(origin[0]+ca*forward-sa*(across+lean),origin[1]+lift-fold,origin[2]+sa*forward+ca*(across+lean));
        this.uv.push(tx+.002+.496*i*.5,ty+.002+.496*t);
        const ndx=-.57*slope*ca+side*sa*.17,ndz=-.57*slope*sa-side*ca*.17,n=Math.hypot(ndx,1,ndz);
        this.normal.push(ndx/n,1/n,ndz/n);
        const tone=brightness*(.70+.30*t);
        this.shade.push(tone*.94,tone,tone*.92);
        if(i<2&&j<rows){
          const a=start+j*3+i;this.index.push(a,a+3,a+1,a+1,a+3,a+4);
          if(retain)this.sparseIndex.push(a,a+3,a+1,a+1,a+3,a+4);
        }
      }
    }
  }
  mesh(){
    const g=new THREE.BufferGeometry();
    for(const [k,a,n] of [['position',this.pos,3],['uv',this.uv,2],['normal',this.normal,3],['color',this.shade,3]]){
      g.setAttribute(k,new THREE.Float32BufferAttribute(a,n));a.length=0;
    }
    g.setIndex(this.index);this.index.length=0;g.computeBoundingSphere();
    const m=new THREE.MeshLambertMaterial({map:atlas(),vertexColors:true,side:THREE.DoubleSide,alphaTest:.27});
    const mesh=new THREE.Mesh(g,m),full=g.index,Index=full.array.constructor;
    const sparse=new THREE.BufferAttribute(new Index(this.sparseIndex),1);
    this.sparseIndex.length=0;
    mesh.userData.setSceneryLight=light=>{
      const target=light?sparse:full;
      if(g.index!==target){g.dispose();g.setIndex(target);}
    };
    return mesh;
  }
}

export function forestFrondCrown(kind,seed){
  if(kind==='treeFern')return treeFernCrown(seed);
  const r=seeded(seed),sheets=new ForestFronds(),strap=kind==='birdNest',n=strap?9:8;
  for(let i=0;i<n;i++){
    const a=(i*2.399963+r()*.29)%TAU,reach=strap?.34+.32*r():.52+.32*r();
    const lift=strap?.24+.17*r():.23+.15*r(),dip=strap?.33+.27*r():.09+.18*r();
    const width=strap?.30+.09*r():.20+.065*r();
    sheets.add([Math.cos(a)*.03,0,Math.sin(a)*.03],a,reach,lift,dip,width,(r()-.5)*.17,strap?2:i%3?3:0,.88+.30*r(),strap?7:4);
  }
  return sheets.mesh();
}

export function forestLeafMotion(material,wind,instanced=false){
  const move=`#include <begin_vertex>
    ${instanced?`float tipReach=min(1.5,dot(position.xz,position.xz));
      transformed.y+=tipReach*.022*sin(instanceMatrix[3].x*.7+instanceMatrix[3].z*.4+frondWind*1.45+position.z);
      transformed.x+=tipReach*.010*sin(frondWind*1.21+instanceMatrix[3].z*.5);`:`float tipReach=pow(fract(2.*uv.y),2.);
      transformed.x+=tipReach*.025*sin(position.x*.8+position.z*.57+frondWind*1.38);
      transformed.z+=tipReach*.017*sin(position.y*.74-frondWind*.97);`}
    `;
  const bind=(s,shadow)=>{
    s.uniforms.frondWind=wind;s.vertexShader='uniform float frondWind;\n'+s.vertexShader.replace('#include <begin_vertex>',move);
    if(!shadow&&material.userData.treeFernPinnae){
      s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        float ridge=dot(texture2D(map,vMapUv).rgb,vec3(.25,.63,.12))*.00078;
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition),a=cross(dy,normal),b=cross(normal,dx);
        float det=dot(dx,a);
        if(abs(det)>1e-12)normal=normalize(abs(det)*normal-sign(det)*(dFdx(ridge)*a+dFdy(ridge)*b));`)
        .replace('#include <opaque_fragment>',`
          #if NUM_DIR_LIGHTS > 0
            float underside=max(0.,-dot(normal,directionalLights[0].direction));
            float glow=pow(max(0.,dot(-normalize(vViewPosition),directionalLights[0].direction)),2.4);
            outgoingLight+=diffuseColor.rgb*(vec3(.076,.099,.043)+directionalLights[0].color*vec3(.89,1.07,.58)*(.16*underside+.22*glow));
          #endif
          #include <opaque_fragment>`);
    }
    if(!shadow)s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec3 fern=diffuseColor.rgb*vec3(.77,.91,1.03);
      float highlight=smoothstep(.19,.58,max(fern.r,max(fern.g,fern.b)));
      // Wet fronds keep their midrib, while waxy peaks scatter into surrounding green.
      diffuseColor.rgb=mix(fern,vec3(fern.r*.88,fern.g*.86+.008,fern.b*.98+.009),highlight*.53);
      // The broad bird's-nest frond carries a reflected white streak in the
      // scan. Compress that photographed shine into leaf pigment so weather
      // and the actual skylight can still describe the curl and midrib.
      if(${material.userData.treeFernPinnae?'false':'vMapUv.x<.5&&vMapUv.y<.5'}){
        float luma=dot(fern,vec3(.25,.64,.11));
        float wax=smoothstep(.18,.70,min(fern.r,fern.b)/max(.021,fern.g));
        vec3 pigment=mix(fern/max(.021,luma),vec3(.44,1.24,.37),.30+.65*wax);
        diffuseColor.rgb=(.013+.256*(1.-exp(-3.75*luma)))*pigment;
      }
    `).replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;');
  };
  material.onBeforeCompile=s=>bind(s,false);
  material.customProgramCacheKey=()=>'mist-forest-leaves-'+(material.userData.treeFernPinnae?'pinnae':instanced?'crown':'bank');
  const depth=new THREE.MeshDepthMaterial({map:material.map,alphaTest:material.alphaTest,depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});
  depth.onBeforeCompile=s=>bind(s,true);depth.customProgramCacheKey=()=>'mist-forest-shadow-'+(instanced?'crown':'bank');
  material.addEventListener('dispose',()=>depth.dispose());return depth;
}

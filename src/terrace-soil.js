import * as THREE from 'three';
import {scannedMaterial,surfaceMap} from './surface-maps.js';
import {basins,MIST_PLANTING_SITES,mistBasinDepth,mistSoilHeight} from './mist-bed-soil.js';
import {Form,point} from './model-form.js';

// Normal and roughness maps share the photographed colours' scale. A wet
// planting patch reflects sky on its horizontal faces and stays dark in pits.
export function terraceSoilMaterial(island=false){
  const m=scannedMaterial(island?'soil':'wet-forest',{vertexColors:true,relief:island?.67:.81});
  if(island){m.transparent=true;m.depthWrite=false;}
  const original=m.onBeforeCompile,hydration={value:0};
  m.userData.hydration=hydration;
  m.onBeforeCompile=(s,renderer)=>{
    original(s,renderer);
    s.uniforms.plotMoisture=hydration;
    s.vertexShader=(island?'attribute float plotWet;':'uniform float plotMoisture;')+'varying float terraceWet;\n'+s.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nterraceWet='+ (island?'plotWet;':'plotMoisture;'));
    s.fragmentShader='varying float terraceWet;\n'+s.fragmentShader;
    if(island){
      s.uniforms.scoria={value:surfaceMap('dark-shore')};
      s.vertexShader='attribute float ashFringe;varying float edgeRadius;\n'+s.vertexShader
        .replace('#include <color_vertex>','#include <color_vertex>\nedgeRadius=ashFringe;');
      s.fragmentShader='varying float edgeRadius;\n'+s.fragmentShader;
      s.fragmentShader='uniform sampler2D scoria;\n'+s.fragmentShader
        .replace('#include <map_fragment>',THREE.ShaderChunk.map_fragment+`
          vec3 chippings=texture2D(scoria,vMapUv*1.71+.27).rgb;
          float grains=dot(chippings,vec3(.24,.64,.12));
          float cinders=.24+smoothstep(.13,.39,grains)*.44+.24*smoothstep(.63,1.,edgeRadius);
          diffuseColor.a*=1.-smoothstep(.67,.98,edgeRadius+(grains-.16)*.27);
          diffuseColor.rgb=mix(diffuseColor.rgb,chippings*vec3(.68,.55,.48),cinders);
        `);
    }
    s.fragmentShader=s.fragmentShader.replace('#include <metalnessmap_fragment>',`
      roughnessFactor=mix(roughnessFactor,.32,terraceWet*terraceWet*(.58+.39*texelRoughness.b));
      #include <metalnessmap_fragment>`);
  };
  m.customProgramCacheKey=()=>island?'scoria-cultivated-soil':'forest-terrace-soil';
  return m;
}

export function forestSoil(b,id,r){
  const f=new Form(),cols=28,rows=18,grid=[],width=b.width-.085,depth=b.depth-.10;
  for(let j=0;j<=rows;j++){
    const row=[];
    for(let i=0;i<=cols;i++){
      const x=(i/cols-.5)*width+(i&&i<cols?(r()-.5)*.052:0),z=(j/rows-.5)*depth+(j&&j<rows?(r()-.5)*.048:0);
      row.push(point(x,mistSoilHeight(x,z),z));
    }
    grid.push(row);
  }
  const light=new THREE.Color();
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const a=grid[j][i],d=grid[j+1][i],c=grid[j+1][i+1],e=grid[j][i+1];
    const value=.88+r()*.12;
    light.setRGB(value,value*.96,value*.87);
    f.triangle(a,d,e,light);f.triangle(e,d,c,light);
  }
  // Exposed aggregate sits on the bed. The flooded depressions stay open.
  for(let n=0;n<69;n++){
    const x=(r()-.5)*(width-.12),z=(r()-.5)*(depth-.12);
    if(mistBasinDepth(x,z)>.32)continue;
    const size=.009+r()*.035,chip=n%5===0,tint=chip?'#b0a186':'#e2d5c2';
    const turn=r()*6.28;
    if(MIST_PLANTING_SITES.some(([cx,cz])=>Math.hypot(cx-x,cz-z)<.062+size*2.1))continue;
    f.rock(point(x,mistSoilHeight(x,z)-.003,z),point(size*(chip?2.1:1.2),size*.49,size*.76),tint,false,[0,turn,0]);
  }
  const soil=f.mesh(terraceSoilMaterial(),'강물 머금은 두둑 흙 '+id),g=soil.geometry,uv=[],p=g.attributes.position;
  for(let k=0;k<p.count;k++)uv.push((p.getX(k)+b.x)*.66+.33,(p.getZ(k)+b.z)*.66+.43);
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));soil.receiveShadow=true;
  soil.position.set(b.x,b.y,b.z);
  const water=new Form();
  // The clipped shore is made by the actual bed intersecting the rising film.
  for(const [cx,cz,rx,rz] of basins){
    const c=point(cx,0,cz),ring=[];
    for(let k=0;k<24;k++){
      const angle=k*Math.PI/12;
      ring.push(point(cx+rx*1.04*Math.cos(angle),0,cz+rz*1.04*Math.sin(angle)));
    }
    for(let k=0;k<24;k++)water.triangle(c,ring[(k+1)%24],ring[k],'#9daea2');
  }
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.16,metalness:.02,transparent:true,opacity:0,depthWrite:false});
  const puddle=water.mesh(m,'물 고인 자리 '+id);puddle.position.copy(soil.position);puddle.castShadow=false;puddle.visible=false;puddle.renderOrder=1;
  return {soil,puddle};
}

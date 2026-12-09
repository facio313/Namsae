import * as THREE from 'three';
import {careBacklightGLSL,mergedCareLight} from './care-lens-light.js';
import {Form, makeMaterial} from './model-form.js';
import {installCropStudies,cropStudyTexture,prepareCropStudyShader,sampleCropStudy} from './crop-surface-studies.js';
import {rainShader} from './botanical-rain.js';
import {detailPatch} from './botanical-detail.js';

// Small, neutral surface studies shared by every cultivar. The living colours
// come from the cultivar's vertices. These maps contain only tissue detail.
// No transparency or outlines are baked into them; each leaf has a shaped rim.
const tile = 96;
const columns = 4;
const rows = 7;
const patterns = {plain:0, feather:1, parallel:2, palmate:3, velvet:4, leaflets:5, wax:6, rind:7, fruit:8, berry:9, cuticle:10, bloom:11, peltate:12, vine:13, bark:14, petal:15, pome:16, tomato:17, stalk:18, hull:19, corm:20, rhizome:21, lettuce:22, prunus:23, 'smooth-bark':24, 'apple-bark':25,'pad-wax':27};
const roughness=[.94,.79,.78,.85,.97,.82,.57,.86,.49,.60,.70,.94,.67,.77,.98,.87,.48,.51,.88,.81,.96,.87,.82,.84,.80,.93,.75,.73];
const bounds = x => Math.max(0,Math.min(1,x));
const ridge = (distance,width) => {
  const t=bounds(1-Math.abs(distance)/width);
  return t*t*(3-2*t);
};
let atlas = null;
let pixels = null;
const ringCache=new Map();
const ink=new THREE.Color();
let users = 0;

// Jittered glands and lenticels never form a regular dot grid. The wrap in
// longitude places their two halves together at the seam of a fruit.
function hash(x,y,seed){
  let n=Math.imul(x+seed,0x1f1f7b1b)^Math.imul(y+31,0x439dbb3d);
  n=Math.imul(n^(n>>>16),0x45d9f3b);
  return ((n^(n>>>15))>>>0)/4294967296;
}
function pore(u,v,nx,ny,seed){
  const x=u*nx,y=v*ny,i=Math.floor(x),j=Math.floor(y),k=i%nx;
  const dx=x-i-.22-.56*hash(k,j,seed),dy=y-j-.22-.56*hash(k,j,seed+13);
  const r=Math.hypot(dx,dy*(.76+.36*hash(k,j,seed+71)));
  return {r,size:.064+.10*hash(k,j,seed+43)};
}

function paintTissue(bytes,at,pattern,u,v,grain){
  if(pattern===26){
    const face=pore(u,v,6,8,29),fine=pore(u,v,13,16,137);
    const dome=dot=>Math.sqrt(Math.max(0,1-(dot.r/(dot.size+.083))**2));
    const h=Math.max(dome(face),.43*dome(fine));
    const s=h<=.00313?12.92*h:1.055*h**(1/2.4)-.055;
    bytes[at]=bytes[at+1]=bytes[at+2]=255*s;
    return;
  }
  if(pattern===patterns.plain){
    bytes[at]=bytes[at+1]=bytes[at+2]=255;
    return;
  }
  const s=u*2-1,x=Math.abs(s),side=s<0?-1:1;
  const center=.014+.024*(1-v);
  const spine=ridge(s,center)*(1-.77*v);
  const undulation=Math.sin(x*11+v*19)*.46+Math.sin(x*19-v*32)*.27;
  let light=0,body=0;
  if(pattern===patterns.parallel){
    const along=x*(16.7-v*2)+.11*Math.sin(v*9+side);
    const line=ridge(along-Math.round(along),.13);
    light=spine*21+line*6;body=undulation+grain*3-x*5;
  }else if(pattern===patterns.lettuce){
    // Blisters sit between the oblique secondary ribs. They stay shallow at
    // the fleshy base, then fan and divide as the thin blade broadens.
    const midWidth=.016+.090*(1-v)**2;
    const midrib=ridge(s,midWidth);
    const node=(v-.074*x-.190*x*x)*5.6+side*.11,nearest=Math.round(node);
    const rib=ridge(node-nearest,.052+.042*(1-x))*bounds(x*14);
    const minor=(x*7.4+1.2*v+.52*Math.cos(node*Math.PI*2)+side*.25);
    const cell=minor-Math.floor(minor);
    const pillow=Math.sin(Math.PI*(node-Math.floor(node)))**2*Math.sin(Math.PI*cell)**2;
    const fork=ridge(cell-.05*Math.sin(node*7),.085)+ridge(1-cell,.080);
    light=midrib*(29-17*v)+rib*(25-10*x)+fork*bounds(x*7)*7;
    body=grain*3+5*pillow-3.8*fork+undulation*2.2-3*x;
  }else if(pattern===patterns.palmate){
    // Five primary ribs leave the same insertion, then branch towards the margin.
    const y=v-.20,angle=Math.atan2(s,y),r=Math.hypot(s,y);
    const closest=Math.min(Math.abs(angle),Math.abs(Math.abs(angle)-.91),Math.abs(Math.abs(angle)-1.72),Math.abs(Math.abs(angle)-2.46));
    const rib=ridge(closest*r,.018*(1-.55*v)+.004);
    const fork=r*7.5+Math.sin(angle*3.9)*.38;
    const smaller=ridge(fork-Math.round(fork),.07)*bounds(r*3);
    light=rib*27+smaller*9;body=undulation*4.5+grain*3-x*6-2;
  }else if(pattern===patterns.peltate){
    // From the petiole's peltate insertion two posterior ribs curve back
    // into the basal lobes, while laterals branch off the forward midrib.
    const cross=x/1.84,y=v*1.39-.38;
    const spine=ridge(cross,.012+.014*(1-v))*(y>0?1:.23);
    const rear=ridge(y+.70*cross-.15*cross*cross,.015+.005*(1-x))*(1-bounds((cross-.41)*11));
    const segment=(y-.38*cross-.28*cross*cross)*5.9;
    const sideVein=ridge(segment-Math.round(segment),.067+.033*(1-x))*bounds(y*14+.15)*bounds(cross*19);
    const meshes=x*14.5+.44*Math.cos(segment*Math.PI*2)+v*3;
    const minor=ridge(meshes-Math.round(meshes),.08)*ridge(Math.sin(segment*6.283),.88);
    light=31*spine*(1-.51*v)+rear*23*(1-.42*x)+sideVein*20*(1-.50*x)+minor*6;
    body=undulation*3.5+grain*3.0-x*8-2;
  }else if(pattern===patterns.vine){
    // These coordinates are the same as the 3-D blade. Five major
    // veins fan from the petiole, with finer branches ending at teeth.
    const across=x/1.442,along=1.23*v-.218;
    const base=ridge(across,.010+.009*(1-v))*bounds((along+.025)*24);
    const upper=ridge(across-(.50*along+.28*along*along),.011+.004*(1-v))*bounds(along*9);
    const side=ridge(along-.45*across+.22*across*across,.011+.006*(1-v))*bounds(across*14);
    const basal=ridge(along+.82*across-.64*across*across,.012)*bounds(across*14);
    const forks=(along-.59*across-.23*across*across)*7.8;
    const secondary=ridge(forks-Math.round(forks),.072+.026*(1-x))*bounds(across*17)*bounds((along+.050)*12);
    const cells=(across*12.9+.37*Math.cos(forks*6.283)+along*2.7);
    const network=ridge(cells-Math.round(cells),.08)*bounds(across*10);
    const major=Math.max(base,upper,side,basal);
    light=major*(43-14*v)+secondary*23+network*6;
    body=grain*3.7+undulation*4.0-5.4*x+2.4*Math.cos(forks*6.283);
  }else if(pattern===patterns['pad-wax']){
    const mark=pore(u,v,12,19,67),fine=pore(u,v,24,33,157);
    const crease=Math.sin(v*28+.61*Math.cos(u*Math.PI*6))**2;
    const bloom=.5+.5*Math.cos(3.1*Math.cos(u*6.283)+3.6*v)*Math.cos(v*8.7);
    light=4.8*bloom+1.4*crease;
    body=3.2*grain-7*ridge(mark.r,mark.size)-3*ridge(fine.r,fine.size);
  }else if(pattern===patterns.prunus){
    const row=v*11,j=Math.floor(row),gx=u*7+.43*(j%2),i=Math.floor(gx);
    const x=gx-i-.49+.22*(hash(i%7,j,17)-.5),y=row-j-.48+.45*(hash(i%7,j,19)-.5)+.10*x*x;
    const w=.20+.17*hash(i%7,j,23);
    const mark=Math.exp(-((x/w)**4+(y/.061)**2)),edge=Math.exp(-((x/w)**4+((y+.061)/.035)**2));
    light=23*mark+7*Math.sin(v*45+.52*Math.sin(u*12.57));
    body=grain*7-12*edge+2.8*Math.sin(u*25.13+v*19);
  }else if(pattern===patterns['smooth-bark']){
    const fleck=pore(u,v,14,18,61);
    const notch=ridge(fleck.r,fleck.size);
    body=4+grain*5.6+3.4*Math.cos(u*Math.PI*12+.41*Math.sin(v*13));
    light=notch*11+.90*Math.sin(v*42+u*12.57);
  }else if(pattern===patterns['apple-bark']){
    const seam=u*11+.40*Math.sin(v*16.2+u*6.28)+.16*Math.sin(v*29-u*12.57),d=seam-Math.round(seam);
    const split=ridge(d,.12)*(.40+.60*Math.sin(v*10+u*15)**2);
    const plate=(Math.cos(v*18+u*6.28)*.65+Math.cos(v*39-u*12.57)*.35);
    body=grain*9-16*split+4.9*plate;
    light=ridge(d+.13,.11)*9+ridge(Math.sin(v*37+u*31),.09)*3;
  }else if(pattern===patterns.bark){
    light=ridge(Math.sin(u*21+v*2+.57*Math.sin(v*12)),.20)*7;
    body=grain*4+undulation*3;
  }else if(pattern===patterns.petal){
    light=8+Math.cos(s*24*.6+v*1.8)*1.7;
    body=grain*1.4;
  }else if(pattern===patterns.stalk){
    const flute=Math.sin(u*Math.PI*12+.23*Math.sin(v*8))+.40*Math.sin(u*Math.PI*24-v*.6);
    body=4.2*flute+grain*3.5;light=ridge(Math.sin(u*Math.PI*20+.25*Math.sin(v*11)),.21)*5.9;
  }else if(pattern===patterns.hull){
    const ridgeAt=Math.abs(s)-.52+.38*(v-.46)**2;
    light=spine*15+ridge(ridgeAt,.052)*10;
    body=grain*4.8+Math.sin(s*11)*2.1-1.5;
  }else if(pattern===patterns.corm){
    const annulus=v*8.2+.13*Math.sin(2*Math.PI*u*2+v*4)+.08*Math.sin(2*Math.PI*u*5-v*3);
    const furrow=ridge(annulus-Math.round(annulus),.17);
    const lip=ridge(annulus-.17-Math.round(annulus-.17),.11);
    const fibres=u*40+.36*Math.sin(17*v+u*12.6);
    light=lip*19+ridge(fibres-Math.round(fibres),.15)*6;
    body=grain*11-furrow*18+Math.sin(2*Math.PI*u*5+v*19)*2.6;
  }else if(pattern===patterns.rhizome){
    const stripe=v*4.8+.080*Math.sin(u*Math.PI*4)+.036*Math.cos(3.1+u*Math.PI*6);
    const poreAt=pore(u,v,18,8,15);
    light=ridge(stripe-.09-Math.round(stripe-.09),.073)*11;
    body=4.0+grain*5.7-ridge(stripe-Math.round(stripe),.11)*13-ridge(poreAt.r,poreAt.size)*8;
  }else if(pattern===patterns.pome){
    const fleck=pore(u,v,22,17,37),core=ridge(fleck.r,fleck.size);
    const stripe=Math.cos(u*Math.PI*26+Math.sin(v*9+1.1)*.59+Math.sin(u*Math.PI*12)*.38);
    const patch=Math.cos(u*Math.PI*6+v*11)*Math.cos(v*9.2-u*Math.PI*2);
    body=1.7+grain*3.2+stripe*2.1+patch*2.7;light=core*26;
  }else if(pattern===patterns.tomato){
    const dot=pore(u,v,31,23,103);
    const shoulder=.24+.76*v*v,marble=Math.sin(u*Math.PI*10+.77*Math.sin(v*13))*.49+Math.cos(u*Math.PI*6-v*7.6)*.37;
    light=2.6+shoulder*marble*5.0;
    body=grain*4.4+ridge(dot.r,dot.size)*5.4;
  }else if(pattern>=patterns.fruit){
    const oily=pattern===patterns.cuticle,dust=pattern===patterns.bloom;
    const spot=pore(u,v,oily?19:30,oily?14:22,91);
    const center=ridge(spot.r,spot.size),lip=ridge(spot.r-spot.size*1.08,spot.size*.55);
    const powder=Math.cos(u*Math.PI*6+.80*Math.sin(v*10))*Math.cos(v*7.3+Math.sin(u*Math.PI*4));
    body=4.6+grain*(dust?5.1:pattern===patterns.berry?4.6:3.0)-center*(oily?16:4);
    light=oily?5.1*lip:dust?3.9+4.6*powder:2.3;
  }else if(pattern===patterns.rind){
    const stripe=.4*Math.sin(u*Math.PI*18)+.2*Math.sin(u*Math.PI*36)+.15*Math.sin(u*21+v*7);
    light=2.5+stripe*4;body=grain*2.3;
  }else{
    const pairs=pattern===patterns.leaflets?6.5:pattern===patterns.velvet?4.1:pattern===patterns.wax?6:5;
    // Each lateral starts at the midrib and bends forward. Avoid ruler-straight
    // diagonals, particularly on the broad strawberry and eggplant laminae.
    const level=(v-.12*x-.115*x*x)*pairs+side*.025;
    const lateral=ridge(level-Math.round(level),.05+.038*(1-x));
    const reticulation=level*2.4+x*4+.2*Math.sin(v*24+x*9);
    const fine=ridge(reticulation-Math.round(reticulation),.07);
    light=spine*28+lateral*bounds(x*17)*(1-.60*x)*21+fine*x*5.1;
    body=undulation*(pattern===patterns.velvet?4:2.5)+grain*(pattern===patterns.velvet?5:2.5)-x*4;
  }
  const value=231+body;
  bytes[at]=Math.max(0,Math.min(255,Math.round(value-3+light)));
  bytes[at+1]=Math.max(0,Math.min(255,Math.round(value+3+light*.83)));
  bytes[at+2]=Math.max(0,Math.min(255,Math.round(value-4+light*.57)));
}

function tissuePixels(){
  const w=columns*tile,h=rows*tile,bytes=new Uint8Array(w*h*4);
  let noise=0x91e10da5;
  const coordinate=Array.from({length:tile},(_,i)=>bounds((i-2)/(tile-5)));
  let at=0;
  for(let y=0;y<h;y++){
    const row=columns*Math.floor(y/tile),v=coordinate[y%tile];
    for(let col=0;col<columns;col++)for(let x=0;x<tile;x++){
      noise=(Math.imul(noise,1664525)+1013904223)>>>0;
      const cell=row+col,grain=noise/4294967296-.5;
      paintTissue(bytes,at,cell,coordinate[x],v,grain);
      bytes[at+3]=Math.round(255*bounds(roughness[cell]+(cell===patterns.plain?0:grain*.036)));
      at+=4;
    }
  }
  return bytes;
}

function makeAtlas(){
  pixels??=tissuePixels();
  const result=new THREE.DataTexture(pixels,columns*tile,rows*tile,THREE.RGBAFormat);
  result.name='잎맥과 과피';result.colorSpace=THREE.SRGBColorSpace;
  result.generateMipmaps=true;result.magFilter=THREE.LinearFilter;result.minFilter=THREE.LinearMipmapLinearFilter;
  result.anisotropy=2;result.needsUpdate=true;return result;
}

const rainShelter=new WeakMap();
export function setBotanicalExposure(material,amount){
  const exposure=rainShelter.get(material);
  if(exposure)exposure.value=amount;
}

export function botanicalMaterial(water,exposure=1){
  const material=makeMaterial();material.metalness=0;material.roughness=1;
  const level={value:exposure};
  if(water)rainShelter.set(material,level);
  let ownsAtlas=false;
  function acquire(){
    if(ownsAtlas)return;
    // Context recovery disposes and recompiles the same CPU material. Join
    // the currently shared atlas even when other plants have since been made.
    if(!atlas)atlas=makeAtlas();
    material.map=atlas;users++;ownsAtlas=true;
  }
  acquire();
  // The same lookup carries the microsurface in alpha. A waxy aubergine,
  // a matte pumpkin rind and a velvety leaf reflect the same sun differently.
  material.onBeforeCompile=shader=>{
    acquire();
    if(typeof shader.fragmentShader!=='string')return;
    const cropSheet=cropStudyTexture(material);
    if(cropSheet)prepareCropStudyShader(shader,cropSheet);
    if(water){
      shader.uniforms.plantRain=water;shader.uniforms.plantRainExposure=level;
      shader.fragmentShader='uniform float plantRain,plantRainExposure;\n'+shader.fragmentShader;
    }
    shader.uniforms.mergedCareLight=mergedCareLight;
    shader.fragmentShader='uniform bool mergedCareLight;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
        #ifdef USE_MAP
          diffuseColor.a=opacity;
          float tissueTile=floor(vMapUv.x*${columns.toFixed(1)})+${columns.toFixed(1)}*floor(vMapUv.y*${rows.toFixed(1)});
          float thinBlade=step(.5,tissueTile)*(1.-step(6.5,tissueTile))+step(11.5,tissueTile)*(1.-step(13.5,tissueTile))+.74*step(14.5,tissueTile)*(1.-step(15.5,tissueTile))+step(21.5,tissueTile)*(1.-step(22.5,tissueTile));
        #endif`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        #ifdef USE_MAP
          ${cropSheet?sampleCropStudy:''}
          // The sheltered face is a little paler and more diffuse, with
          // the cultivar pigment still visible in a turned leaf or petal.
          float lowerFace=gl_FrontFacing?0.:thinBlade;
          float lowerLuma=dot(diffuseColor.rgb,vec3(.24,.65,.11));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(lowerLuma)*vec3(.99,1.025,.98),.16*lowerFace)*(1.+.088*lowerFace);
        #endif`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        #ifdef USE_MAP
          // Real millimetre-scale relief. Mip filtering flattens it naturally
          // as each planted specimen shrinks to a few screen pixels.
          ${water?rainShader:''}
          float relief=dot(sampledDiffuseColor.rgb,vec3(.25,.55,.20))*mix(.00029,.00078,thinBlade)${cropSheet?'+cropStudy.g*.0022':''}${water?'+rainRelief':''};
          vec3 dp1=dFdx(-vViewPosition),dp2=dFdy(-vViewPosition);
          vec3 r1=cross(dp2,normal),r2=cross(normal,dp1);
          float determinant=dot(dp1,r1);
          normal=normalize(max(abs(determinant),1e-12)*normal-sign(determinant)*(dFdx(relief)*r1+dFdy(relief)*r2));
        #endif`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n#ifdef USE_MAP\nroughnessFactor=clamp(roughness*sampledDiffuseColor.a+.044*lowerFace,.26,1.);\n#endif')
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        #ifdef USE_MAP
          vec3 backIrradiance=vec3(0.);
          #if NUM_HEMI_LIGHTS > 0
            ${careBacklightGLSL}
            backIrradiance+=.14*getHemisphereLightIrradiance(backLight,-geometryNormal);
          #endif
          #if NUM_DIR_LIGHTS > 0
            backIrradiance+=.21*max(0.,-dot(geometryNormal,directionalLights[0].direction))*directionalLights[0].color;
          #endif
          reflectedLight.indirectDiffuse+=thinBlade*BRDF_Lambert(material.diffuseColor)*backIrradiance*vec3(1.04,1.13,.84);
        #endif`);
  };
  function release(){
    if(!ownsAtlas)return;
    ownsAtlas=false;
    if(--users===0){atlas.dispose();atlas=null;}
  }
  material.addEventListener('dispose',release);
  const defaultKey=material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey=()=>defaultKey()+(water?'-botanical-rain-v1':'-botanical-still-v1')+(cropStudyTexture(material)?'-crop-study-v1':'');
  return material;
}

/** Append tissue UVs only to authored surfaces. Unmapped geometry samples
 * the neutral tile, keeping one material and draw per plant. */
export class BotanicalForm extends Form{
  constructor(palette){super(palette);this.surfacePatches=[];this.cropStudies=[];}
  studySurface(start,kind,coordinates,heading){this.cropStudies.push({start,kind,coordinates,heading});}
  surface(start,pattern,coordinates){
    if(coordinates.length)this.surfacePatches.push({start,pattern:patterns[pattern],coordinates});
  }
  mappedShape(geometry,position,scale,tint,rotation,pattern){
    const start=this.positions.length/3;
    this.shape(geometry,position,scale,tint,rotation);
    const uv=geometry.getAttribute('uv');
    if(uv)this.surface(start,pattern,uv.array);
  }
  stem(from,to,r0,r1,tint,segments=6){
    // An internode or pedicel is normally joined at both ends. Two indexed
    // rings suffice; the cut end of a thick cane also needs a flat cap.
    const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,length=Math.hypot(dx,dy,dz);
    if(length<.0001)return;
    const x=dx/length,y=dy/length,z=dz/length;
    let ux,uy,uz;
    if(Math.abs(y)>.85){const n=Math.hypot(y,z);ux=0;uy=-z/n;uz=y/n;}
    else{const n=Math.hypot(x,z);ux=-z/n;uy=0;uz=x/n;}
    const vx=uy*z-uz*y,vy=uz*x-ux*z,vz=ux*y-uy*x;
    let ring=ringCache.get(segments);
    if(!ring){
      ring=Array.from({length:segments},(_,i)=>[Math.cos(Math.PI*2*i/segments),Math.sin(Math.PI*2*i/segments)]);
      ringCache.set(segments,ring);
    }
    const start=this.positions.length/3,first=this.indices.length,slope=(r0-r1)/length,normalScale=1/Math.hypot(1,slope);
    ink.set(this.palette?.[tint]??tint);
    for(let j=0;j<2;j++){
      const p=j?to:from,r=j?r1:r0;
      for(const [c,s] of ring){
        const nx=ux*c+vx*s,ny=uy*c+vy*s,nz=uz*c+vz*s;
        this.positions.push(p.x+nx*r,p.y+ny*r,p.z+nz*r);
        this.normals.push((nx+x*slope)*normalScale,(ny+y*slope)*normalScale,(nz+z*slope)*normalScale);
        this.colors.push(ink.r,ink.g,ink.b);
      }
    }
    for(let i=0;i<segments;i++){
      const a=start+i,b=start+(i+1)%segments;
      this.indices.push(a,a+segments,b,a+segments,b+segments,b);
    }
    if(r1>=.009){
      const cap=this.positions.length/3;
      this.positions.push(to.x,to.y,to.z);this.normals.push(x,y,z);this.colors.push(ink.r,ink.g,ink.b);
      for(let i=0;i<segments;i++)this.indices.push(cap,start+segments+(i+1)%segments,start+segments+i);
    }
    if(this.detailPatches&&segments>=5&&Math.max(r0,r1)<.014){
      const count=Math.max(r0,r1)<.009?3:4,far=[];
      for(let i=0;i<count;i++){
        const a=start+Math.floor(i*segments/count),b=start+Math.floor(((i+1)%count)*segments/count);
        far.push(a,a+segments,b,a+segments,b+segments,b);
        if(r1>=.009)far.push(start+2*segments,b+segments,a+segments);
      }
      detailPatch(this,first,far);
    }
  }
  mesh(material,name){
    const mesh=super.mesh(material,name);
    if(this.cropStudies.length)installCropStudies(mesh.geometry,material,this.cropStudies);
    if(!material?.map&&!this.surfacePatches.length)return mesh;
    const count=mesh.geometry.attributes.position.count;
    const uv=new Float32Array(count*2);
    const w=columns*tile,h=rows*tile,inner=tile-5;
    // Default to the centre of the flat white tile so slender buds and twigs
    // retain their pigment when the camera pulls out.
    for(let i=0;i<uv.length;i+=2){uv[i]=.5/columns;uv[i+1]=.5/rows;}
    for(const {start,pattern,coordinates} of this.surfacePatches){
      const x=(pattern%columns)*tile+2.5,y=Math.floor(pattern/columns)*tile+2.5;
      for(let i=0;i<coordinates.length;i+=2){
        uv[start*2+i]=(x+coordinates[i]*inner)/w;
        uv[start*2+i+1]=(y+coordinates[i+1]*inner)/h;
      }
    }
    mesh.geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    return mesh;
  }
}

import {Color, DoubleSide, MeshStandardMaterial, NoColorSpace} from 'three';
import {careTissueMaterial} from './care-lens-optics.js';
import {surfaceMap} from './surface-maps.js';
import {landscapeAtlas} from './landscape-atlas.js';
import plates from './crop-study-layout.json' with {type:'json'};

const orchardPhoto = landscapeAtlas(new URL('./art/orchard-leaf-tissue.webp', import.meta.url), '과수 잎 조직', 8);
const macroPlates = ['strawberry','tomato','eggplant','lettuce','squash','pea','corn','taro','ginger','rice','lavender','grape','cactus-pad','stipule'];
const barkPhoto = landscapeAtlas(new URL('./art/orchard-bark-studies.webp', import.meta.url), '과수 수피 조직', 8);
const orchardTiles = {apple: 0, plum: 1, satsuma: 2};
const equivalents = {rye:'rice', pink:'lavender', clover:'pea', carrot:'pea', cotyledon:'pea', monstera:'taro', olive:'ginger', rosemary:'lavender', basil:'strawberry', daisy:'tomato', gentian:'eggplant', buckwheat:'taro', cactus:'cactus-pad'};
const pigments = {cotyledon:0x6f8d43,lettuce:0x6b9637, corn:0x4b792d, rice:0x749133, rye:0x688b3c, taro:0x476d44, ginger:0x638235,
  strawberry:0x466e2d, apple:0x4d732c, plum:0x4d7032, satsuma:0x355a26, lavender:0x809384, cactus:0x56836a,
  monstera:0x315f39,olive:0x536e47,rosemary:0x56694b,basil:0x45842e,carrot:0x568238, tomato:0x4c722c, eggplant:0x597644, grape:0x517234, squash:0x4e7837};

// uv contains normalized transverse position and insertion-to-tip distance on an
// individual blade. The photograph, shape, and truncation share this coordinate system.
export function leafTissue(cropId, organ) {
  const tree = Object.hasOwn(orchardTiles, cropId);
  const [col,row,span] = tree ? [orchardTiles[cropId], Math.abs(organ.seed % 5) === 0 ? 1 : 0, 1] :
    plates[equivalents[cropId] ?? cropId] ?? plates.strawberry;
  const atlas = tree ? orchardPhoto() : surfaceMap('cultivated-tissues','surface');
  if (atlas) atlas.colorSpace = NoColorSpace;
  const macroWood = tree || cropId==='olive' || cropId==='basil';
  const tile = macroWood ? (orchardTiles[cropId] ?? (cropId==='basil'?3:2)) :
    Math.max(0,macroPlates.indexOf(equivalents[cropId] ?? cropId));
  const colorPlate=surfaceMap(macroWood?'macro-orchard':'macro-leaves','color',!macroWood);
  const macroCols=macroWood?3:4, macroRows=macroWood?2:4;
  const inset=macroWood?.105:8.5/768;
  const cell = tree ? 400 : 320, columns = tree ? 3 : 4, rows = tree ? 2 : 5;
  const green = new Color(pigments[cropId] ?? 0x4b7934);
  const seed = (organ.seed >>> 0) % 10007 / 10007;
  green.offsetHSL((seed - .5) * .032, (seed - .5) * .13, (.55 - organ.maturity) * .052 + (seed - .5) * .066);
  const m = new MeshStandardMaterial({name:'잎 표피와 엽맥',side:DoubleSide,color:green,roughness:['monstera','satsuma','basil'].includes(cropId) ? .33 : .55});
  if (!atlas) return m;
  const waxy = cropId === 'satsuma' || cropId === 'cactus' || cropId === 'taro' || cropId === 'monstera' || cropId === 'olive';
  const parallel = ['rye','rice','corn','ginger','lavender','pink','rosemary','olive'].includes(cropId);
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      tissueAtlas:{value:atlas}, macroPlate:{value:colorPlate}, leafSeed:{value:seed},
      macroRect:{value:[(tile%macroCols+inset)/macroCols,1-(Math.floor(tile/macroCols)+inset)/macroRows,
        (1-2*inset)/macroCols,-(1-2*inset)/macroRows]}, rectified:{value:macroWood?1:0},
      cactusPad:{value:cropId==='cactus'?1:0},
      plateRect:{value:[(col*cell+8.5)/(columns*cell),1-(row*cell+8.5)/(rows*cell),
        (span*cell-17)/(columns*cell),-(cell-17)/(rows*cell)]},
      leafCondition:{value:[organ.yellow,organ.rot]}, parallelVeins:{value:parallel ? 1 : 0},
      waxLevel:{value:waxy ? 1 : 0}, tissueSize:{value:organ.length},
      wound:{value:[organ.cut?organ.retained:-1,organ.scarAge??0,((organ.seed>>>0)%1369/1369-.5)*.086]}
    });
    shader.vertexShader = 'attribute vec2 bladeUv; attribute float organFraction; varying float vOrganT; varying vec2 vBlade; varying vec2 vPlate;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBlade=bladeUv; vPlate=uv; vOrganT=organFraction;');
    shader.fragmentShader = `
      varying vec2 vBlade; varying vec2 vPlate;
      uniform sampler2D tissueAtlas,macroPlate;
      uniform vec4 macroRect; uniform float rectified,cactusPad;
      uniform vec4 plateRect; uniform vec2 leafCondition; uniform vec3 wound; varying float vOrganT;
      uniform float leafSeed,parallelVeins,tissueSize,waxLevel;
      float tissueHash(vec2 p){
        vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);
      }
      float tissueNoise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(tissueHash(i),tissueHash(i+vec2(1,0)),f.x),
          mix(tissueHash(i+vec2(0,1)),tissueHash(i+vec2(1,1)),f.x),f.y);
      }
      float leafAreole(vec2 p){
        vec2 cell=floor(p),f=fract(p);
        float d1=9.,d2=9.;
        for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
          vec2 n=vec2(float(x),float(y));
          vec2 site=vec2(tissueHash(cell+n),tissueHash(cell+n+19.23));
          vec2 offset=n+.17+.66*site-f;float d=dot(offset,offset);
          if(d<d1){d2=d1;d1=d;}else{d2=min(d2,d);}
        }
        return 1.-smoothstep(.012,.096,sqrt(d2)-sqrt(d1));
      }
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 xy=vec2(vBlade.x*.48,vBlade.y), phase=vec2(leafSeed*71.,leafSeed*37.);
      float edge=abs(vBlade.x);
      vec2 sampleAt=plateRect.xy+plateRect.zw*clamp(vPlate,0.,1.);
      vec3 study=texture2D(tissueAtlas,sampleAt).rgb-.5;
      float warp=tissueNoise(xy*8.+phase);
      float mottling=tissueNoise(xy*3.7+phase)*.52+warp*.30+tissueNoise(xy*23.+phase)*.18;
      float granules=tissueNoise(xy*287.+phase)-.5;
      vec2 chromaUv=mix(vPlate,vec2(vBlade.x*.5+.5,vBlade.y),rectified);
      vec2 colorAt=macroRect.xy+chromaUv*macroRect.zw;
      vec3 photo=texture2D(macroPlate,colorAt).rgb;
      float grain=dot(photo,vec3(.22,.67,.11));
      vec2 cells=vec2(vBlade.x*20.,vBlade.y*64.)+vec2(warp*2.6,mottling*3.9);
      float reticulum=leafAreole(cells+phase)*(1.-parallelVeins)*(1.-cactusPad);
      float midrib=(1.-smoothstep(.003,.018+.06*pow(1.-vBlade.y,1.8),edge))*(1.-cactusPad);
      float ribs=mix(.0, .5+.5*cos((vBlade.x*32.+.45*warp)*6.283), parallelVeins);
      float paling=smoothstep(.53,.80,leafCondition.x*.96+edge*.14+mottling*.38+vBlade.y*.05);
      float islands=tissueNoise(xy*vec2(5.3,7.5)+phase*1.4)*.48+
        tissueNoise(xy*17.+phase)*.26+tissueNoise(xy*47.+phase)*.11;
      float blight=leafCondition.y*.91+islands+edge*.16;
      float halo=smoothstep(.91,1.02,blight),necrosis=smoothstep(.998,1.07,blight);
      float photoTone=clamp(.46+2.0*sqrt(grain),.48,1.56);
      float detail=exp2(study.r*2.96)*(.71+mottling*.31+granules*.060)*photoTone;
      vec3 photoPigment=clamp((photo+.023)/(grain+.023),vec3(.38),vec3(1.8));
      vec3 living=diffuseColor.rgb*detail*vec3(1.+study.b*.64,1.-study.b*.35,1.-study.b*.39);
      living*=mix(vec3(1.),photoPigment,.38);
      living=mix(living,photo*.87,.24);
      living*=1.+(.042+.09*max(0.,study.r))*reticulum;
      living=mix(living,vec3(.48,.47,.142)*(.51+detail*.46),midrib*(.38-.21*vBlade.y));
      living+=vec3(.027,.036,.007)*(ribs*.5+max(0.,study.g)*.65);
      vec3 senescent=mix(vec3(.285,.193,.021),vec3(.69,.48,.057),mottling)*detail;
      vec3 rotten=mix(vec3(.026,.012,.006),vec3(.148,.068,.014),warp)*(.60+detail*.65);
      diffuseColor.rgb=mix(mix(mix(living,senescent,paling),vec3(.41,.259,.035)*detail, halo*.81),rotten,necrosis);
      if(wound.x>0.){
        float plane=wound.x+vBlade.x*wound.z*min(1.,min(wound.x*8.,(1.-wound.x)*8.));
        float border=1.-smoothstep(.0003,.003+min(wound.y,4.)*.003,abs(vOrganT-plane));
        vec3 lip=mix(vec3(.51,.60,.25),vec3(.19,.088,.031),clamp(wound.y*.44,0.,1.));
        diffuseColor.rgb=mix(diffuseColor.rgb,lip*(.74+grain*.47),border*.84);
      }
      if (!gl_FrontFacing) diffuseColor.rgb=diffuseColor.rgb*vec3(1.19,1.12,1.07)+vec3(.018,.026,.008);
    `).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.052*waxLevel+.15*mottling+.16*paling-.15*necrosis,.36,.94);
    `).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 bx=cross(dy,normal),by=cross(normal,dx);
      float det=dot(dx,bx);
      float relief=tissueSize*mix(1.,.54,waxLevel)*(study.g*.0035+midrib*.0027+grain*.0020+ribs*.0003+granules*.00016+reticulum*.00027-necrosis*.0012);
      if(abs(det)>1.e-16)normal=normalize(abs(det)*normal-sign(det)*(dFdx(relief)*bx+dFdy(relief)*by));
    `).replace('#include <opaque_fragment>', `
      #if NUM_DIR_LIGHTS > 0
        float through=max(0.,-dot(normal,directionalLights[0].direction));
        outgoingLight+=diffuseColor.rgb*vec3(.71,.98,.35)*directionalLights[0].color*(.18*through+.021)*(1.-.8*necrosis);
      #endif
      #include <opaque_fragment>
    `);
  };
  m.customProgramCacheKey=()=>'plant-organ-photographic-lamina-v1';
  return careTissueMaterial(m);
}

export function shootTissue(woody,organ) {
  const {seed}=organ;
  const bark = woody ? barkPhoto() : null;
  if (bark) bark.colorSpace=NoColorSpace;
  const tint=new Color(woody?0x796346:0x739048);
  if(!woody)tint.lerp(new Color(0xb9ae5c),organ.yellow*.69).lerp(new Color(0x897251),organ.rot*.49);
  const m=new MeshStandardMaterial({name:woody?'수피':'줄기 표피',color:tint,roughness:woody?.92:.66});
  m.onBeforeCompile=s=>{
    s.uniforms.woodPhase={value:(seed>>>0)%853/853};
    s.uniforms.shootStudy={value:surfaceMap('cultivated-tissues','surface')};
    if(bark){
      s.uniforms.barkPlate={value:bark};
      s.uniforms.barkColor={value:surfaceMap('macro-orchard','color')};
    }
    s.vertexShader='varying vec2 vStemUv;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvStemUv=uv;');
    s.fragmentShader=(bark?'uniform sampler2D barkPlate,barkColor;\n':'')+'uniform sampler2D shootStudy; uniform float woodPhase; varying vec2 vStemUv;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float ring=6.283*(vStemUv.x*12.+woodPhase+.22*sin(vStemUv.y*7.+woodPhase*9.));
        diffuseColor.rgb*=.96+.054*cos(ring)+.018*sin(ring*3.+vStemUv.y*29.);
        ${bark?`vec2 tile=vec2(floor(woodPhase*3.)/3.,.5);
          vec3 b=texture2D(barkPlate,tile+vec2(.005+vStemUv.x*.32,.011+vStemUv.y*.477)).rgb-.5;
          vec2 raw=vec2(.681+vStemUv.x*.299,.474-vStemUv.y*.44);
          vec3 pigment=texture2D(barkColor,raw).rgb;
          diffuseColor.rgb=mix(diffuseColor.rgb*exp2(b.r*2.1),pigment,.57)*vec3(1.+b.b*.34,1.-b.b*.10,1.-b.b*.21);`:`
          vec2 fiberUv=vec2(.636+vStemUv.x*.098,.194-vStemUv.y*.178);
          vec3 sheath=texture2D(shootStudy,fiberUv).rgb-.5;
          float twist=sin((vStemUv.y+.11*woodPhase)*18.)*.28;
          float fibres=.5+.5*cos(ring*2.29+twist);
          float pores=fract(sin(dot(floor(vec2(vStemUv.x*96.,vStemUv.y*273.)),vec2(13.03,57.41)))*873.43);
          diffuseColor.rgb*=exp2(sheath.r*2.8)*(.88+.11*fibres+.065*pores);
          diffuseColor.rgb+=vec3(.021,.018,.008)*smoothstep(.92,.99,pores);
        `}`);
  };
  m.customProgramCacheKey=()=>woody?'organ-wood-photograph':'organ-green-shoot';
  return careTissueMaterial(m);
}

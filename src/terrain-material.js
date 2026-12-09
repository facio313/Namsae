import * as THREE from 'three';
import {addCreekSunlight} from './creek-sunlight.js';
import {finishSurface} from './world-surface.js';
import {surfaceMap} from './surface-maps.js';
import {groundScanGLSL} from './ground-scan.js';

const declarations=`
varying vec4 groundCover;varying float basinStorage;
uniform sampler2D turfPhoto,turfShape,duffPhoto,duffShape,lanePhoto,laneShape,trackPhoto,trackShape,gritPhoto,gritShape,bankPhoto,bankShape;
uniform vec2 turfScale;
`+groundScanGLSL;

const groundColor=`
  vec3 groundPosition=vPaintWorld;
  vec3 gx=dFdx(groundPosition),gy=dFdy(groundPosition);
  vec3 geoNormal=normalize(vPaintNormal);
  vec2 groundXZ=groundPosition.xz;
  float broad=paintNoise(groundXZ*.56),seam=paintNoise(groundXZ*4.8);
  float scatter=(broad-.5)*.18+(seam-.5)*.20;
  float garden=smoothstep(.12,.92,groundCover.w+scatter);
  float lane=smoothstep(.16,.89,groundCover.x+scatter)*(1.-garden);
  float bank=smoothstep(.18,.87,groundCover.z+scatter);
  float steep=1.-smoothstep(.51,.92,geoNormal.y);
  float exposure=max(bank*.97,steep*.83);
  float wild=max(0.,1.-lane-garden);
  float duff=smoothstep(.15,.88,DUFF_AMOUNT+scatter*.67);
  float tuft=wild*(1.-duff)*(1.-exposure);
  float leafBed=wild*duff*(1.-exposure);
  // Frequent traffic compacts the middle of each aisle. Loose pale chips and
  // crumbs of earth collect at the feet of the boards and at path shoulders.
  vec2 beds=vec2(abs(groundXZ.x)-3.,abs(groundXZ.y-1.9)-1.9);
  vec2 fromEdge=max(abs(beds)-vec2(2.13,1.09),vec2(0.));
  float nearBoards=1.-smoothstep(.015,.40,length(fromEdge)+.065*(seam-.5));
  float traffic=1.-smoothstep(.20,.95,min(abs(groundXZ.x),abs(groundXZ.y-1.9))+.12*(broad-.5));
  float loose=clamp(.15+.18*(1.-traffic)+.25*nearBoards+.17*(broad-.5),.07,.64);
  float washed=smoothstep(.12,.87,bank)*(.39+.51*(1.-smoothstep(-.88,-.43,groundPosition.y)));
  float shingle=wild*exposure*washed*(.78+.20*broad);
  float chippings=garden*loose+wild*bank*.14*(1.-washed);
  float packed=garden*(1.-loose);
  float bankEarth=max(0.,wild*exposure-wild*bank*.14*(1.-washed)-shingle);
  // Loose turf admits rain. Compacted ground can hold a shallow sheet only
  // where neighbouring vertices form a level hollow with no downhill outlet.
  float groundRetention=basinStorage*clamp(.14+.71*garden+.63*lane+.33*bankEarth,0.,1.);
  vec3 groundPigment=vec3(0.),groundTilt=vec3(0.);
  float scanRough=0.;
  SoilSample s;
  vec3 seasonal=clamp(vColor.rgb/vec3(.28,.32,.15),vec3(.44),vec3(1.84));
  if(tuft>.003){
    s=TURF_SAMPLE;
    float grey=dot(s.pigment,vec3(.24,.64,.12));
    groundPigment+=tuft*mix(vec3(grey),s.pigment,.81)*mix(vec3(.94,1.,.91),seasonal,.43);
    groundTilt+=tuft*vec3(s.tilt.x,0.,s.tilt.y)*.47;
    scanRough+=tuft*s.roughness;
  }
  if(leafBed>.003){
    s=FLOOR_SAMPLE;
    groundPigment+=leafBed*s.pigment*mix(vec3(1.),seasonal,.17);
    groundTilt+=leafBed*vec3(s.tilt.x,0.,s.tilt.y)*.61;
    scanRough+=leafBed*s.roughness;
  }
  if(packed>.003){
    s=groundScan(trackPhoto,trackShape,groundXZ/3.,gx.xz/3.,gy.xz/3.);
    groundPigment+=packed*s.pigment*vec3(1.12,1.04,.93);
    groundTilt+=packed*vec3(s.tilt.x,0.,s.tilt.y)*.73;
    scanRough+=packed*s.roughness;
  }
  if(chippings>.003){
    s=groundLayer(gritPhoto,gritShape,groundXZ*.50+.37,gx.xz*.50,gy.xz*.50,0.);
    groundPigment+=chippings*s.pigment*vec3(1.02,.94,.81);
    groundTilt+=chippings*vec3(s.tilt.x,0.,s.tilt.y)*.68;
    scanRough+=chippings*s.roughness;
  }
  if(shingle>.003){
    s=groundLayer(gritPhoto,gritShape,groundXZ/2.16,gx.xz/2.16,gy.xz/2.16,1.);
    groundPigment+=shingle*s.pigment;
    groundTilt+=shingle*vec3(s.tilt.x,0.,s.tilt.y)*.88;
    scanRough+=shingle*s.roughness;
  }
  if(lane>.003){
    s=groundScan(lanePhoto,laneShape,groundXZ/2.17,gx.xz/2.17,gy.xz/2.17);
    groundPigment+=lane*s.pigment*vec3(1.14,1.07,.95);
    groundTilt+=lane*vec3(s.tilt.x,0.,s.tilt.y)*.64;
    scanRough+=lane*s.roughness;
  }
  if(bankEarth>.003){
    // The three projections are stationary in metres. Blending them using
    // the smoothed bank normal leaves no triangle seams on a curved cut.
    vec3 axis=pow(abs(geoNormal),vec3(4.));
    axis*=bankEarth/dot(axis,vec3(1.));
    if(axis.y>.003){
      s=groundScan(bankPhoto,bankShape,groundXZ*(1./3.15),gx.xz*(1./3.15),gy.xz*(1./3.15));
      groundPigment+=axis.y*s.pigment;
      groundTilt+=axis.y*vec3(s.tilt.x,0.,s.tilt.y)*.71;
      scanRough+=axis.y*s.roughness;
    }
    if(axis.z>.003){
      s=groundScan(bankPhoto,bankShape,groundPosition.xy*(1./3.15)+.31,gx.xy*(1./3.15),gy.xy*(1./3.15));
      groundPigment+=axis.z*s.pigment;
      groundTilt+=axis.z*vec3(s.tilt.x,s.tilt.y,0.)*.71;
      scanRough+=axis.z*s.roughness;
    }
    if(axis.x>.003){
      s=groundScan(bankPhoto,bankShape,groundPosition.zy*(1./3.15)-.21,gx.zy*(1./3.15),gy.zy*(1./3.15));
      groundPigment+=axis.x*s.pigment;
      groundTilt+=axis.x*vec3(0.,s.tilt.y,s.tilt.x)*.71;
      scanRough+=axis.x*s.roughness;
    }
  }
  float waterline=bank*(1.-smoothstep(-.70,-.42,groundPosition.y));
  diffuseColor.rgb=groundPigment*(1.-garden*nearBoards*(.10+.13*seam))*(1.-.22*waterline);
`;

const coastTurf='coastal-grass',coastDuff='woodland-and-shore';
export function coastGroundApproach(){
  const pending=[];
  for(const layer of [coastTurf,coastDuff])for(const channel of ['color','surface']){
    const texture=surfaceMap(layer,channel);
    if(texture)pending.push(texture);
  }
  // Spread ready destination photographs across the walk instead of uploading
  // all four in the first render of the coastal terrain.
  return renderer=>{
    for(let i=pending.length-1;i>=0;i--){
      const texture=pending[i];
      if(!texture.image?.width||!texture.version)continue;
      pending.splice(i,1);
      if(renderer.properties.get(texture).__version===texture.version)continue;
      renderer.initTexture(texture);break;
    }
    return pending.length>0;
  };
}

export function terrainMaterial(region){
  const m=finishSurface(new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}),'ground',false,false);
  m.defines={...m.defines,SURVEYED_SOIL:1};
  // Fetch the active garden's ground scans during construction. Creating
  // their uniforms on first draw can queue all twelve uploads behind an input.
  const layers={turf:region==='highland'?'upland-turf':region==='coast'?coastTurf:'grass',
    duff:region==='coast'?coastDuff:'litter',lane:'woodland-path',track:'garden-track',
    grit:'garden-and-river-gravel',bank:'exposed-earth'};
  const groundMaps={};
  for(const [slot,name] of Object.entries(layers)){
    groundMaps[slot+'Photo']={value:surfaceMap(name,'color',true)};
    groundMaps[slot+'Shape']={value:surfaceMap(name,'surface',true)};
  }
  const parent=m.onBeforeCompile;
  m.onBeforeCompile=shader=>{
    parent(shader);
    Object.assign(shader.uniforms,groundMaps);
    const turfMetres=region==='coast'?2.51:2;
    shader.uniforms.turfScale={value:new THREE.Vector2(1/turfMetres,1/turfMetres)};
    shader.vertexShader='attribute vec4 substrate;attribute float hollow;varying vec4 groundCover;varying float basinStorage;\n'+shader.vertexShader.replace('#include <color_vertex>','#include <color_vertex>\ngroundCover=substrate;basinStorage=hollow;');
    const turfArgs='turfPhoto,turfShape,groundXZ*turfScale,gx.xz*turfScale,gy.xz*turfScale';
    const turf=region==='highland'?'groundLayer('+turfArgs+',2.79-.26*smoothstep(.18,1.26,groundPosition.y)-.12*broad)':'groundScan('+turfArgs+')';
    const floorScale=region==='coast'?'(groundCover.y<0.?.4673:.4032)':'.4673';
    const floorArgs='duffPhoto,duffShape,groundXZ*'+floorScale+'+vec2(.17,.45),gx.xz*'+floorScale+',gy.xz*'+floorScale;
    const floor=region==='coast'?'groundLayer('+floorArgs+',step(0.,groundCover.y))':'groundScan('+floorArgs+')';
    shader.fragmentShader=declarations+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+groundColor.replace('TURF_SAMPLE',turf).replace('FLOOR_SAMPLE',floor).replace('DUFF_AMOUNT',region==='coast'?'abs(groundCover.y)':'groundCover.y'))
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(.51,.99,scanRough),.57,waterline*.62);')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 tilt=groundTilt-geoNormal*dot(groundTilt,geoNormal);
        normal=normalize(normal+mat3(viewMatrix)*tilt);
      `);
  };
  m.customProgramCacheKey=()=>'soil-grass-and-footpaths-'+region;
  return addCreekSunlight(m,'vPaintWorld');
}

import * as THREE from 'three';
import {shootSightCost} from './care-lens-canopy.js';
import {landscapeAtlas} from './landscape-atlas.js';
import {shootFrame} from './woodland-shoot-cloud.js';
import {liveShootBatch} from './woodland-shoot-batch.js';

const scanned=landscapeAtlas(new URL('./art/woodland-leaf-scans.webp',import.meta.url),'photographed leaf blades',4);
const relief=landscapeAtlas(new URL('./art/woodland-leaf-surface.webp',import.meta.url),'leaf veins and cuticle',4);
const cellSize=5,maximumShoots=315,closeShoots=72;
const cell=(x,z)=>Math.floor(x/cellSize)+','+Math.floor(z/cellSize);

function bladeMaterial(clock,winter){
  const surface=relief();surface.colorSpace=THREE.NoColorSpace;
  const material=new THREE.MeshStandardMaterial({map:scanned(),normalMap:surface,normalScale:new THREE.Vector2(.48,.48),
    vertexColors:true,side:THREE.DoubleSide,roughness:.79,metalness:0,alphaTest:.27});
  const displacement=`
    vec3 shootCentre=instanceMatrix[3].xyz+.51*instanceMatrix[2].xyz;
    woodlandOrgan=shootOrgan;
    #ifdef USE_BATCHING
      woodlandTree=vec2(floor(vColor.a),fract(vColor.a));vColor.a=1.;
    #else
      woodlandTree=shootHabit;
    #endif
    float reach=clamp(position.z+.24*abs(position.x),0.,1.18);
    float phase=dot(shootCentre.xz,vec2(.44,.61))+woodlandTime*.96;
    float flutter=sin(phase*1.16+woodlandTime*1.74+7.*shootOrgan.z);
    transformed.y+=.024*reach*reach*sin(phase)+.008*shootOrgan.y*flutter;
    transformed.x+=.018*reach*reach*sin(phase*.81+.44*position.z);
  `;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{woodlandTime:clock,woodlandWinter:winter});
    shader.vertexShader='#ifdef USE_BATCHING\n#define instanceMatrix batchingMatrix\n#endif\nattribute vec3 shootOrgan;attribute vec2 shootHabit; varying vec2 woodlandTree; varying vec3 woodlandOrgan; uniform float woodlandTime;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+displacement);
    shader.fragmentShader='varying vec2 woodlandTree; varying vec3 woodlandOrgan; uniform float woodlandWinter;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      float organ=woodlandOrgan.x;
      bool wood=organ<.5, ever=organ>2.5;
      float kept=mix(woodlandTree.y,woodlandOrgan.z,.10),threshold=abs(woodlandTree.x-1.)<.25?.91:.985;
      if(!wood && !ever && kept<woodlandWinter*threshold)discard;
      vec4 leafSample=texture2D(map,vMapUv);
      if(!gl_FrontFacing && vMapUv.x<.25 && vMapUv.y>.75){
        vec4 underside=texture2D(map,vMapUv+vec2(.25,0.));
        leafSample.rgb=mix(leafSample.rgb*vec3(1.17,1.16,1.13),underside.rgb,underside.a);
      }
      diffuseColor.a*=leafSample.a*(organ>1.5&&organ<3.5?1.35:1.);
      float lum=dot(leafSample.rgb,vec3(.24,.65,.11));
        // Remove the scan's overall exposure while keeping lamina pigment,
        // insect damage, midrib, cross veins and the thin illuminated edge.
        float value=clamp(.50+1.48*sqrt(max(0.,lum)),.51,1.54);
        vec3 chroma=clamp((leafSample.rgb+.045)/(lum+.045),vec3(.47),vec3(1.61));
        diffuseColor.rgb*=value*mix(vec3(1.),chroma,.39);
      `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        if(wood)diffuseColor.rgb=mix(vec3(.156,.109,.067),vec3(.254,.227,.122),.32+woodlandOrgan.y*.30);
        else if(!ever&&woodlandWinter>.01)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.255,.145,.062)*(.57+value*.43),woodlandWinter);
        else if(!gl_FrontFacing)diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.13,1.12,.89)+.017,.57);
      `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=wood?.86:clamp(.36+.64*texture2D(normalMap,vNormalMapUv).a,.45,.94);
      `).replace('#include <opaque_fragment>',`
        #if NUM_DIR_LIGHTS > 0
          vec3 lightDir=directionalLights[0].direction;
          float behind=pow(max(0.,dot(-normalize(vViewPosition),lightDir)),2.7);
          float exposed=clamp(dot(reflectedLight.directDiffuse,vec3(.26,.61,.13))*2.85+.24,.24,1.);
          float across=max(0.,-dot(normal,lightDir));
          if(!wood)outgoingLight+=diffuseColor.rgb*(directionalLights[0].color*vec3(.97,1.12,.59)*((.17*across+behind*exposed*(organ>1.5?.12:.27)))+vec3(.032,.047,.026));
        #endif
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>'woodland-live-shoot-v4';return material;
}

// Three updates LOD objects with the viewing lens before collecting either
// the colour or shadow draw list. Thus a photo, a walk and their shadows all
// select exactly the same terminal shoots, even on their first frame.
export function nearbyWoodland(root,records,coarse,clock,winter,eye){
  if(!records.length)return;
  const observer=new THREE.LOD();observer.name='terminal-shoot-detail';root.add(observer);
  const bins=new Map();
  const material=bladeMaterial(clock,winter),batch=liveShootBatch(observer,records,material,maximumShoots);
  // Instanced shoot meshes are created on their first visible frame in WebKit.
  observer.userData.shootMaterial=material;
  // Three traverses LOD objects in child order. Select the true shoots before
  // the photographic cells build their single colour and shadow draw ranges.
  root.children.splice(root.children.indexOf(observer),1);root.children.unshift(observer);
  const colors=coarse.geometry.getAttribute('color');
  for(const record of records){
    const key=cell(record.x,record.z);
    record.bound=.62*Math.hypot(...record.axis)+1.05*Math.hypot(...record.side);
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(record);
  }
  const eyeLocal=new THREE.Vector3(),aimLocal=new THREE.Vector3();
  root.userData.inspectCanopySight=(from,to)=>shootSightCost(bins,cellSize,root.worldToLocal(eyeLocal.copy(from)),root.worldToLocal(aimLocal.copy(to)),winter.value);
  let light=false,lastColor=-1;
  const cameraAt=new THREE.Vector3(),previous=new THREE.Vector3(Infinity,Infinity,Infinity);
  const matrix=new THREE.Matrix4(),clip=new THREE.Matrix4(),frustum=new THREE.Frustum();
  const forward=new THREE.Vector3(),lastForward=new THREE.Vector3();let lastFov=-1,lastAspect=-1;
  const tint=new THREE.Color(),tip=new THREE.Color(),near=[];
  observer.userData.setSceneryLight=on=>{light=on;previous.x=Infinity;};
  observer.update=camera=>{
    if(!camera.isPerspectiveCamera)return;
    cameraAt.setFromMatrixPosition(camera.matrixWorld);observer.worldToLocal(cameraAt);
    camera.getWorldDirection(forward);
    if(!batch.changed && cameraAt.distanceToSquared(previous)<.12**2 && colors.version===lastColor && lastForward.dot(forward)>.9995 && lastFov===camera.fov && lastAspect===camera.aspect)return;
    previous.copy(cameraAt);lastForward.copy(forward);lastFov=camera.fov;lastAspect=camera.aspect;lastColor=colors.version;
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(observer.matrixWorld);
    frustum.setFromProjectionMatrix(clip);
    const radius=light?5.5:7.8,limit=light?76:maximumShoots;
    for(const r of near)r.live=false;
    near.length=0;
    for(let ix=Math.floor((cameraAt.x-radius)/cellSize);ix<=Math.floor((cameraAt.x+radius)/cellSize);ix++)
      for(let iz=Math.floor((cameraAt.z-radius)/cellSize);iz<=Math.floor((cameraAt.z+radius)/cellSize);iz++){
        for(const r of bins.get(ix+','+iz)??[]){
          r.dist=(r.x-cameraAt.x)**2+(r.y-cameraAt.y)**2+(r.z-cameraAt.z)**2;
          const retain=radius*(.88+.12*r.choice);if(r.dist>=retain*retain)continue;
          // Include the whole projecting branch and a small margin for a turn.
          const guard=r.bound+.27+Math.sqrt(r.dist)*.058;
          if(frustum.planes.every(p=>p.normal.x*r.x+p.normal.y*r.y+p.normal.z*r.z+p.constant>=-guard))near.push(r);
        }
      }
    near.sort((a,b)=>a.dist-b.dist);
    if(near.length>limit)near.length=limit;
    eye.revision++;
    batch.begin();
    for(let i=0;i<near.length;i++){
      const r=near[i],fine=i<(light?16:closeShoots)&&r.dist<(light?2.7:4.3)**2;
      r.live=true;
      tint.fromBufferAttribute(r.colours,r.vertex);tip.fromBufferAttribute(r.colours,r.vertex+2);tint.lerp(tip,.58);
      const atLens=r.needlesForm!==undefined&&i<(light?3:12)&&r.dist<(light?1.5:2.35)**2;
      batch.add(atLens?r.needlesForm:fine?r.fineForm:r.middleForm,r,shootFrame(r,matrix),tint);
    }
    batch.finish();
  };
}

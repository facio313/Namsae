import * as THREE from 'three';
import {POT_YARD} from './pot-yard-layout.js';

const editUniforms='varying vec3 sightFragmentView; uniform vec4 potYardCut; uniform vec2 editGroundHalf; uniform mat4 potYardCamera;\n';
const editorCut=`
  if(potYardCut.w>.5){
    vec3 sightRay=mat3(potYardCamera)*sightFragmentView;
    float toGround=(potYardCut.z-cameraPosition.y)/min(-.0001,sightRay.y);
    vec2 ground=cameraPosition.xz+sightRay.xz*toGround;
    vec2 edge=abs(ground-potYardCut.xy)-editGroundHalf;
    float cover=1.-smoothstep(0.,.85,max(edge.x,edge.y));
    if(toGround>.98 && fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<cover)discard;
  }`;

// Shoots keep their opaque leaf surfaces. Where a close shoot crosses the
// line of sight its tip bends gently aside and its attachment stays in place.
function shootMotion(cloud,detail,wild){
  const anchor=cloud?'modelViewMatrix*vec4(shootCentre128.xyz/128.,1.)':
    detail?'modelViewMatrix*instanceMatrix*vec4(0.,0.,.51,1.)':'mvPosition';
  const tip=cloud?'clamp(shootCentre128.w/1024.,0.,1.)':detail?'clamp(position.z,0.,1.)':'.64';
  const protectedTree=wild?'false':'orchardPhotoTree.z>.5 && distance(modelMatrix[3].xz,orchardPhotoTree.xy)<.025';
  return `
    vec3 line=photoFoliageDepth>0.?photoFoliageAim:gardenerSightPoint;
    if(potYardCut.w<.5 && dot(line,line)>.04 && !(${protectedTree})){
      vec3 shootView=(${anchor}).xyz;
      float progress=dot(shootView,line)/dot(line,line);
      if(progress>.008 && progress<.998){
        vec2 offset=shootView.xy-line.xy*progress;
        float radius=mix(.20,photoFoliageDepth>0.?.42:.53,progress);
        float inside=1.-smoothstep(radius*.28,radius,length(offset));
        float clear=inside*(1.-smoothstep(.82,.998,progress));
        vec2 away=normalize(offset+vec2(.022,.043));
        mvPosition.xy+=away*clear*(.36+.10*progress)*${tip};
        gl_Position=projectionMatrix*mvPosition;
      }
    }`;
}

export function keepGardenerVisible(root){
  const target={value:new THREE.Vector3()},materials=new Set();
  const wild=!root.name.startsWith('orchard-'),photoDepth={value:0},photoAim={value:new THREE.Vector3()};
  const orchardFocus=wild?null:{value:new THREE.Vector3()};
  const yard={value:new THREE.Vector4(POT_YARD.x,POT_YARD.z,0,0)},cameraWorld={value:new THREE.Matrix4()},half={value:new THREE.Vector2()};
  root.traverse(mesh=>{
    const timber=mesh.name==='scenery-wildwood'||mesh.name==='wild-tree-boles';
    const futureShoots=mesh.userData.shootMaterial;
    const leaf=['scenery-crown','scenery-wildcrown','scenery-pine','outer-canopy-leaves','scenery-leaf'].includes(mesh.name);
    if(!futureShoots&&(!mesh.isMesh||!timber&&!leaf))return;
    const material=futureShoots??mesh.material;
    if(materials.has(material))return;
    materials.add(material);
    const compile=material.onBeforeCompile.bind(material),cacheKey=material.customProgramCacheKey();
    const bend=timber?'':shootMotion(!!mesh.geometry?.getAttribute('shootCentre128'),!!futureShoots||!!mesh.userData.specimenShoots,wild);
    material.onBeforeCompile=(shader,renderer)=>{
      compile(shader,renderer);
      Object.assign(shader.uniforms,{gardenerSightPoint:target,photoFoliageDepth:photoDepth,photoFoliageAim:photoAim,
        editGroundHalf:half,potYardCut:yard,potYardCamera:cameraWorld});
      if(orchardFocus)shader.uniforms.orchardPhotoTree=orchardFocus;
      shader.vertexShader=(wild?'':'uniform vec3 orchardPhotoTree;\n')+
        'varying vec3 sightFragmentView; uniform vec3 gardenerSightPoint,photoFoliageAim; uniform float photoFoliageDepth; uniform vec4 potYardCut;\n'+
        shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
          ${bend}
          sightFragmentView=mvPosition.xyz;`);
      shader.fragmentShader=editUniforms+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+editorCut);
    };
    material.customProgramCacheKey=()=>cacheKey+'-garden-sight-v6-'+(wild?'wild':'orchard')+(timber?'-wood':'-leaf');material.needsUpdate=true;
  });
  return function update(camera,position,yardHeight=null,extent=null){
    yard.value.w=Number.isFinite(yardHeight)?1:0;
    if(yard.value.w){
      yard.value.set(extent?.x??POT_YARD.x,extent?.z??POT_YARD.z,yardHeight,1);
      half.value.set(extent?.halfWidth??POT_YARD.width/2+.38,extent?.halfDepth??POT_YARD.depth/2+.38);
      cameraWorld.value.copy(camera.matrixWorld);
    }
    const focus=camera.userData.gardenPhotoFocus;
    if(orchardFocus)orchardFocus.value.set(focus?.x??0,focus?.z??0,focus&&camera.userData.plantFocusDistance>0?1:0);
    photoDepth.value=wild&&focus&&!yard.value.w?-photoAim.value.copy(focus).applyMatrix4(camera.matrixWorldInverse).z:0;
    if(!position){target.value.set(0,0,0);return;}
    target.value.copy(position);target.value.y+=.94;target.value.applyMatrix4(camera.matrixWorldInverse);
  };
}

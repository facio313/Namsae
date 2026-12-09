import {updateSceneryRange} from './scenery-buffer-ranges.js';
import {pressedGrassGLSL} from './grass-pressure.js';
import * as THREE from 'three';

function bladeGeometry(){
  // Sheath, swelling blade, taper and tip. A folded midrib continues through
  // the bend, including when the wind turns a blade edge-on to the viewer.
  const p=[],c=[],index=[];
  const ribs=[[0,.25,-.016], [.25,1,.010], [.55,.79,.095], [.78,.41,.26]];
  for(const [y,w,z] of ribs){
    for(const side of [-1,0,1]){
      p.push(side*w,y,z+Math.abs(side)*.017*w);
      const f=.65+.31*y+(side===0?.065:0);
      c.push(f*.94,f,f*.85);
    }
  }
  const tip=p.length/3;p.push(.29,.91,.52);c.push(1.04,1.05,.91);
  function section(a,b){
    index.push(a,b,a+1,a+1,b,b+1,a+1,b+1,a+2,a+2,b+1,b+2);
  }
  function tipFrom(i){index.push(i,tip,i+1,i+1,tip,i+2);}
  section(0,3);section(3,6);section(6,9);tipFrom(9);
  const full=index.length;
  section(0,6);tipFrom(6);
  const medium=index.length-full;
  index.push(0,tip,2);
  const g=new THREE.BufferGeometry();g.setIndex(index);g.setDrawRange(0,full);
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  g.computeVertexNormals();g.computeBoundingSphere();
  return {g,full,medium};
}

export function foldedGrass(pressure){
  const tiles=new Map(),clock={value:0},strength={value:1};
  const form=bladeGeometry(),pose=new THREE.Object3D(),c=new THREE.Color();
  const pigments=new Map();
  function bladeColour(tint,shade){
    if(typeof tint!=='string'||typeof shade!=='string')return new THREE.Color(tint).lerp(c.set(shade),.21);
    let shades=pigments.get(tint);
    if(!shades){shades=new Map();pigments.set(tint,shades);}
    let colour=shades.get(shade);
    if(!colour){colour=new THREE.Color(tint).lerp(c.set(shade),.21);shades.set(shade,colour);}
    return colour;
  }
  const mat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.grassTime=clock;shader.uniforms.grassWind=strength;Object.assign(shader.uniforms,pressure.uniforms);
    shader.vertexShader=pressedGrassGLSL+'uniform float grassTime,grassWind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec2 root=instanceMatrix[3].xz;
      float wind=sin(root.x*.88+root.y*.46+grassTime*1.44)+.34*sin(root.y*1.62+grassTime*2.33);
      float bow=position.y*position.y*wind*grassWind*.096;
      transformed.z+=bow*dot(normalize(instanceMatrix[2].xz),vec2(.94,.33));
      transformed.y-=abs(bow)*position.y*.17;
      vec3 stepBend=grassImpression(root);
      float bladespan=position.y*position.y;
      float thickness=length(instanceMatrix[1].xyz)/max(.002,length(instanceMatrix[0].xyz));
      transformed.x+=dot(stepBend.xy,normalize(instanceMatrix[0].xz))*.36*bladespan*thickness;
      transformed.z+=dot(stepBend.xy,normalize(instanceMatrix[2].xz))*.36*bladespan;
      transformed.y-=stepBend.z*.46*bladespan;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      normal=normalize(mix(normal,mat3(viewMatrix)*vec3(0.,1.,0.),.48));`);
  };
  mat.customProgramCacheKey=()=>'folded-meadow-grass';
  let light=false,frame=()=>{};
  function blade(x,y,z,angle,width,height,tint,shade){
    const tx=Math.floor(x/4),tz=Math.floor(z/4),k=tx*64+tz;
    let tile=tiles.get(k);
    if(!tile){tile={tx,tz,plants:[]};tiles.set(k,tile);}
    pose.position.set(x,y-.006,z);pose.rotation.set(0,Math.PI*.5-angle,0);
    pose.scale.set(width,height,height);pose.updateMatrix();
    tile.plants.push([pose.matrix.clone(),bladeColour(tint,shade)]);
  }
  function finish(parent){
    const root=new THREE.Group(),bins=[],batches=[];
    root.name='grass-and-reeds';parent.add(root);
    const total=Array.from(tiles.values()).reduce((n,t)=>n+t.plants.length,0);
    if(!total){mat.dispose();form.g.dispose();return;}
    const colours=new THREE.InstancedBufferAttribute(new Float32Array(total*3),3),position=new THREE.Vector3();
    root.userData.seasonalColors=colours;
    let begin=0;
    for(const {tx,tz,plants} of tiles.values()){
      const matrices=new Float32Array(plants.length*16),box=new THREE.Box3();
      for(const [i,[matrix,tint]] of plants.entries()){
        matrix.toArray(matrices,i*16);tint.toArray(colours.array,(begin+i)*3);
        box.expandByPoint(position.setFromMatrixPosition(matrix));
      }
      box.expandByScalar(.69);
      bins.push({lastFrame:-1,level:-1,at:0,matrices,begin,n:plants.length,bounds:box.getBoundingSphere(new THREE.Sphere()),x:(tx+.5)*4,z:(tz+.5)*4});begin+=plants.length;
    }
    tiles.clear();pigments.clear();
    for(const [level,[start,count]] of [[0,form.full],[form.full,form.medium],[form.full+form.medium,3]].entries()){
      const geometry=level===0?form.g:form.g.clone();geometry.setDrawRange(start,count);
      const mesh=new THREE.InstancedMesh(geometry,mat,total);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(total*3),3).setUsage(THREE.DynamicDrawUsage);
      mesh.name='folded-grass-blades';mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.count=0;root.add(mesh);
      for(const a of [mesh.instanceMatrix,mesh.instanceColor])a.onUpload(()=>a.clearUpdateRanges());
      batches.push({mesh,first:Infinity,end:0});
    }
    const previous=new THREE.Vector3(Infinity,0,0),facing=new THREE.Vector3(),direction=new THREE.Vector3();
    const lens=new THREE.Matrix4();let lastColour=-1,lastLight=light,revision=0;
    const clip=new THREE.Matrix4(),frustum=new THREE.Frustum();
    root.userData.setSceneryLight=on=>{light=on;previous.x=Infinity;};
    frame=camera=>{
      camera.getWorldDirection(direction);
      if(camera.position.distanceToSquared(previous)<.24**2&&facing.dot(direction)>.9992&&
        lens.equals(camera.projectionMatrix)&&lastColour===colours.version)return;
      const recolour=lastColour!==colours.version,density=lastLight!==light;
      previous.copy(camera.position);facing.copy(direction);lens.copy(camera.projectionMatrix);
      lastColour=colours.version;lastLight=light;revision++;
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(clip);
      const near=(light?4.1:6.7)**2,middle=(light?11:15.5)**2;
      for(const b of batches){b.mesh.count=0;b.first=Infinity;b.end=0;}
      for(const tile of bins){
        if(!frustum.intersectsSphere(tile.bounds))continue;
        const d=(camera.position.x-tile.x)**2+(camera.position.z-tile.z)**2+(camera.position.y-tile.bounds.center.y)**2;
        const level=d<near?0:d<middle?1:2,b=batches[level],mesh=b.mesh;
        const at=mesh.count,n=light?Math.ceil(tile.n*.59):tile.n;
        const moved=density||tile.lastFrame!==revision-1||tile.level!==level||tile.at!==at;
        if(moved){
          mesh.instanceMatrix.array.set(tile.matrices.subarray(0,n*16),at*16);
          b.first=Math.min(b.first,at);b.end=at+n;
        }
        if(moved||recolour)mesh.instanceColor.array.set(colours.array.subarray(tile.begin*3,(tile.begin+n)*3),at*3);
        tile.lastFrame=revision;tile.level=level;tile.at=at;mesh.count+=n;
      }
      for(const {mesh,first,end} of batches){
        mesh.visible=mesh.count>0;
        updateSceneryRange(mesh.instanceMatrix,first*16,end*16);
        updateSceneryRange(mesh.instanceColor,recolour?0:first*3,recolour?mesh.count*3:end*3);
      }
    };
  }
  return {blade,finish,frame(camera){frame(camera);},wind(time,weather,region){clock.value=time;strength.value=weather==='rain'?1.65:region==='coast'?1.16:.85;}};
}

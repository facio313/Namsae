import * as THREE from 'three';
import {landscapeAtlas} from './landscape-atlas.js';
import {ForestFronds} from './forest-fronds.js';
import {seeded,TAU} from './world-geometry.js';

const photograph=landscapeAtlas(new URL('./art/temperate-fern-pinnae.webp',import.meta.url),'고사리의 작은 깃잎과 마주난 갈래',4);
const up=new THREE.Vector3(0,1,0);

// Near the path, each pinna springs from a separate node, folds around its
// own rib and curls towards the frond tip. The distant plant follows precisely
// the same crown, central vein and droop with one photographed frond per stem.
function crown(seed){
  const r=seeded(seed),pos=[],uv=[],tint=[],kind=[],idx=[],distant=new ForestFronds();
  const rgb=new THREE.Color();
  function vertex(p,u,v,color,part){
    pos.push(p.x,p.y,p.z);uv.push(u,v);tint.push(color.r,color.g,color.b);kind.push(part);
  }
  function stem(path,thickness,tone,part){
    const start=pos.length/3;let side=new THREE.Vector3(0,0,1);
    for(let j=0;j<path.length;j++){
      const p=path[j],along=path[Math.min(j+1,path.length-1)].clone().sub(path[Math.max(0,j-1)]).normalize();
      const across=side.clone().addScaledVector(along,-side.dot(along)).normalize();
      const back=new THREE.Vector3().crossVectors(along,across).normalize(),radius=thickness*(1.-.78*j/(path.length-1));
      for(let k=0;k<5;k++){
        const angle=TAU*k/5;
        vertex(p.clone().addScaledVector(across,Math.cos(angle)*radius).addScaledVector(back,Math.sin(angle)*radius),.14,.48,tone,part);
        if(j){const i=start+j*5+k,b=start+j*5+(k+1)%5;idx.push(i-5,b-5,i,b-5,b,i);}
      }
      side=across;
    }
  }
  for(let j=0;j<7;j++){
    const a=r()*.48+j*2.39996,ax=new THREE.Vector3(Math.cos(a),0,Math.sin(a)),side=new THREE.Vector3(-ax.z,0,ax.x);
    const length=(j<3?.76:.60)+.23*r(),rise=(j<3?.26:.36)+.16*r(),end=(j<3?.14:.36)+.21*r();
    const width=(.125+r()*.054),bend=(r()-.5)*.17,lean=r()*.043,start=ax.clone().multiplyScalar(lean);
    const at=t=>start.clone().addScaledVector(ax,length*t).addScaledVector(side,bend*t*t).addScaledVector(up,rise*Math.sin(t*Math.PI)+end*t);
    const rachis=[];for(let k=0;k<=8;k++)rachis.push(at(k/8));
    stem(rachis,.0076+.002*r(),rgb.set(j%3?'#748043':'#686a3c'),1);
    distant.add(start.toArray(),a,length,rise,end,width*1.08,bend,0,.75+.18*r(),5);
    const n=10+Math.floor(r()*3),tone=.82+.19*r();
    for(let k=0;k<n;k++)for(const hand of [-1,1]){
      const t=.17+.80*(k+(hand>0?.0:.24)+.09*r())/n,center=at(t);
      const forward=at(t+.01).sub(at(t-.01)).normalize();
      const lengthP=width*(.18+.95*Math.sin(Math.PI*(.15+.83*t))**.85)*(1.-.54*t)*(.91+.15*r());
      const travel=side.clone().multiplyScalar(hand*lengthP).addScaledVector(forward,lengthP*(.14+.87*t));
      const sag=lengthP*(-.24-.22*r()),rib=lengthP*(.11+.11*r()),size=lengthP*(.182+.027*r());
      const bladeAxis=forward.clone().addScaledVector(travel,-forward.dot(travel)/travel.lengthSq()).normalize();
      const tile=Math.floor(r()*3),first=pos.length/3,twist=(r()-.43)*.55;
      for(const f of [0,.48,1]){
        const mid=center.clone().addScaledVector(travel,f).addScaledVector(up,rib*Math.sin(Math.PI*f)+sag*f*f);
        for(const w of [-1,0,1]){
          const p=mid.clone().addScaledVector(bladeAxis,w*size).addScaledVector(up,size*(w*twist*f-Math.abs(w)*.23));
          const light=tone*(.81+.19*t)*(1-.055*Math.abs(w));
          vertex(p,(tile+.013+.974*(w+1)*.5)/3,.984-.968*f,rgb.setRGB(light*.83,light,light*.79),0);
        }
      }
      for(let y=0;y<2;y++)for(let x=0;x<2;x++){
        const i=first+y*3+x;idx.push(i,i+1,i+3,i+1,i+4,i+3);
      }
    }
  }
  for(let j=0;j<2;j++){
    const a=r()*TAU,front=new THREE.Vector3(Math.cos(a),0,Math.sin(a)),path=[],h=.31+.14*r(),radius=.044+.015*r();
    const at=(f,y)=>front.clone().multiplyScalar(f).addScaledVector(up,y);
    for(let i=0;i<=5;i++){const t=i/5;path.push(at((.037+.032*t*t)*t,h*t));}
    const root=path.at(-1);for(let i=1;i<=18;i++){
      const a=i/18*TAU*1.44,rad=radius*(1.-.91*i/18);
      path.push(root.clone().addScaledVector(front,radius-rad*Math.cos(a)).addScaledVector(up,rad*Math.sin(a)));
    }
    stem(path,.013,rgb.set(j?'#748c4c':'#849a5c'),2);
  }
  const g=new THREE.BufferGeometry();
  for(const [name,data,size] of [['position',pos,3],['uv',uv,2],['color',tint,3],['fernPart',kind,1]])g.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
  g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
  const far=distant.mesh();
  // Every distant vertex is a blade. Use the same tissue attribute and lighting program at both distances.
  const bladeParts=new Float32Array(far.geometry.getAttribute('position').count);
  far.geometry.setAttribute('fernPart',new THREE.BufferAttribute(bladeParts,1));
  return {near:g,far};
}

function finish(material,weather,season){
  material.userData.weather=weather;
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,weather,{fernSeason:season});
    s.vertexShader='attribute float fernPart;varying float fernZone;\nuniform float fernSeason;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        fernZone=fernPart; if(fernPart>1.5&&fernSeason>.5)transformed*=.01;
        float fernReach=length(position.xz);
        transformed.y*=1.-max(0.,fernSeason-1.)*.15*fernReach;`);
    s.fragmentShader='varying float fernZone;\nuniform float fernSeason,weatherWet,weatherSnow;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`if(fernZone<.5){
        vec4 blade=texture2D(map,vMapUv);diffuseColor*=blade;
      }`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        float tissueLuma=dot(diffuseColor.rgb,vec3(.25,.63,.12));
        float aging=clamp(fernSeason-1.,0.,1.);
        diffuseColor.rgb=mix(diffuseColor.rgb,tissueLuma*vec3(1.30,.99,.59),aging*.59);
        diffuseColor.rgb*=1.-.16*weatherWet;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.73,.72),weatherSnow*.59);`)
      .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;');
  };
  material.customProgramCacheKey=()=>'native-wood-fern';
}

export function vergeFerns(group){
  const plants=[],random=seeded(673245);
  return {
    add(x,y,z,size){plants.push({x,y,z,size,angle:random()*TAU,variant:random()<.53?0:1});},
    finish(){
      if(!plants.length)return ()=>{};
      const weather={weatherWet:{value:0},weatherSnow:{value:0},weatherRain:{value:0},weatherTime:{value:0},weatherSky:{value:new THREE.Color()}};
      const season={value:0},mat=new THREE.MeshLambertMaterial({map:photograph(),alphaTest:.32,vertexColors:true,side:THREE.DoubleSide});
      finish(mat,weather,season);
      const root=new THREE.Group();root.name='숲그늘 고사리';group.add(root);let light=false,dirty=true;
      root.userData.setSeason=id=>{season.value=['spring','summer','autumn','winter'].indexOf(id);};
      root.userData.setSceneryLight=on=>{light=on;dirty=true;};
      const batches=[];
      for(let v=0;v<2;v++){
        const plant=crown(6174+396*v);
        finish(plant.far.material,weather,season);
        for(const [g,m,name] of [[plant.near,mat,'고사리 깃잎'],[plant.far.geometry,plant.far.material,'고사리 잎몸']]){
          const mesh=new THREE.InstancedMesh(g,m,plants.length);mesh.name=name;
          mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.count=0;root.add(mesh);batches.push(mesh);
        }
      }
      const eye=new THREE.Vector3(Infinity,0,0),dir=new THREE.Vector3(),facing=new THREE.Vector3(),lens=new THREE.Matrix4();
      const clip=new THREE.Matrix4(),frustum=new THREE.Frustum(),sphere=new THREE.Sphere(),dummy=new THREE.Object3D();
      for(const p of plants){
        dummy.rotation.y=p.angle;dummy.position.set(p.x,p.y-.011,p.z);dummy.scale.setScalar(p.size);dummy.updateMatrix();p.matrix=dummy.matrix.clone();
      }
      return camera=>{
        camera.getWorldDirection(dir);
        if(!dirty&&eye.distanceToSquared(camera.position)<.16**2&&facing.dot(dir)>.9993&&lens.equals(camera.projectionMatrix))return;
        dirty=false;eye.copy(camera.position);facing.copy(dir);lens.copy(camera.projectionMatrix);
        frustum.setFromProjectionMatrix(clip.multiplyMatrices(lens,camera.matrixWorldInverse));
        for(const b of batches)b.count=0;
        for(const p of plants){
          sphere.center.set(p.x,p.y+.24*p.size,p.z);sphere.radius=p.size*1.12;
          const d=eye.distanceToSquared(sphere.center);
          if(d>(light?15:23)**2||!frustum.intersectsSphere(sphere))continue;
          const near=d<(light?2.45:4.9)**2;
          const mesh=batches[2*p.variant+(near?0:1)];mesh.setMatrixAt(mesh.count++,p.matrix);
        }
        for(const b of batches){b.visible=b.count>0;if(b.count)b.instanceMatrix.needsUpdate=true;}
      };
    }
  };
}

import {updateSceneryRange} from './scenery-buffer-ranges.js';
import * as THREE from 'three';
import {woodlandAtlas} from './landscape-atlas.js';
import {setIndexedNormals} from './indexed-normals.js';

const TAU=Math.PI*2;

// Slightly twisted flutes and a widening foot give the silhouette a living
// centreline; bark detail is shaded in the axis of each branch, not world-up.
const barkColour=woodlandAtlas(new URL('./art/woodland-bark-colour.webp',import.meta.url),'photographed tree bark',4,true);
const barkSurface=woodlandAtlas(new URL('./art/woodland-bark-surface.webp',import.meta.url),'tree bark grooves and roughness',4);
const barkScans={oak:0,birch:1,willow:2,pine:3,fir:3,larch:3,shoot:4};

export function wildWoodGeometry(sides=7,rows=2){
  const points=[],indices=[],wrap=[];
  for(let row=0;row<=rows;row++){
    const t=row/rows;
    for(let j=0;j<=sides;j++){
      wrap.push(j/sides,t);
      const a=j/sides*TAU,twist=a+.095*Math.sin(t*2.8+a*2);
      const flute=.08*Math.cos(3*a+.16)+.046*Math.sin(5*a-.69);
      const root=(1-t)**3*.18*(.45+.55*Math.cos(3*a));
      const radius=(1-.35*t)*(1+flute)+root;
      points.push(Math.cos(twist)*radius+.058*Math.sin(t*4),t-.5,Math.sin(twist)*radius+.035*Math.sin(t*4.2));
      if(row<rows&&j<sides){
        const k=row*(sides+1)+j,n=k+sides+1;
        indices.push(k,n,k+1,k+1,n,n+1);
      }
    }
  }
  const lower=points.length/3;points.push(0,-.5,0,0,.5,0);wrap.push(0,0,0,1);
  for(let i=0;i<sides;i++){
    indices.push(lower,i,i+1,lower+1,rows*(sides+1)+i+1,rows*(sides+1)+i);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));g.setAttribute('barkWrap',new THREE.Float32BufferAttribute(wrap,2));g.setIndex(indices);g.computeVertexNormals();
  // Average the seam inside each ring so the branch can be lit from any side.
  const normals=g.attributes.normal,v=new THREE.Vector3(),other=new THREE.Vector3();
  for(let j=0;j<=rows;j++){
    const n=j*(sides+1);
    v.fromBufferAttribute(normals,n).add(other.fromBufferAttribute(normals,n+sides)).normalize();
    normals.setXYZ(n,v.x,v.y,v.z);normals.setXYZ(n+sides,v.x,v.y,v.z);
  }
  return g;
}

export function wildWoodFinish(material,continuous=false){
  const bark=barkColour(),surface=barkSurface();surface.colorSpace=THREE.NoColorSpace;
  material.flatShading=false;
  const weather={weatherWet:{value:0},weatherSnow:{value:0},weatherRain:{value:0},weatherTime:{value:0},weatherSky:{value:new THREE.Color()}};
  material.userData.weather=weather;
  const varyings='varying vec3 barkCoordinates; varying vec3 bolePoint; varying float mossFoot,slender;\n';
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,weather,{barkColour:{value:bark},barkSurface:{value:surface}});
    shader.vertexShader=(continuous?'attribute vec3 barkWrap;attribute float trunkRadius,boleFoot;\n':'attribute vec2 barkWrap;\n')+varyings+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      ${continuous?`bolePoint=position;mossFoot=boleFoot;slender=1.-smoothstep(.029,.115,trunkRadius);
          barkCoordinates=barkWrap;`:`
          vec3 lengths=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
          bolePoint=(instanceMatrix*vec4(position,1.)).xyz;mossFoot=0.;
          slender=1.-smoothstep(.029,.115,lengths.x);
          float sampleId=lengths.x<.062?4.:instanceColor.g>.32?1.:3.;
          float circumference=max(1.,floor(6.283185*lengths.x/.75+.5));
          barkCoordinates=vec3(barkWrap.x*circumference+dot(instanceMatrix[3].xz,vec2(.37,.71)),
                barkWrap.y*lengths.y/.87+dot(instanceMatrix[3].xz,vec2(.23,.59)),sampleId);`}
    `);
    shader.fragmentShader='uniform sampler2D barkColour,barkSurface;uniform float weatherWet,weatherSnow;\n'+varyings+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float species=floor(barkCoordinates.z+.5);
        vec2 cell=vec2(mod(species,3.),1.-floor(species/3.)),grid=vec2(3.,2.);
        const float margin=4./680.,span=672./680.;
        vec2 uvBark=(cell+margin+fract(barkCoordinates.xy)*span)/grid;
        vec2 du=dFdx(barkCoordinates.xy)*span/grid,dv=dFdy(barkCoordinates.xy)*span/grid;
        vec3 surfaceColour=textureGrad(barkColour,uvBark,du,dv).rgb;
        vec4 cuticle=textureGrad(barkSurface,uvBark,du,dv);
        float luma=dot(surfaceColour,vec3(.24,.64,.12));
        float moisture=weatherWet*(.15+.16*(1.-cuticle.a));
        // Bark is brighter on smooth leaders and cooler on old flanks. Its own
        // photographed patches and splits stay visible across the circumference.
        vec3 grown=surfaceColour*(species==1.?1.37:species==4.?.92:1.32);
        vec3 barkTint=diffuseColor.rgb/(.028+dot(diffuseColor.rgb,vec3(.24,.64,.12)));
        diffuseColor.rgb=grown*mix(vec3(1.),clamp(barkTint,vec3(.69),vec3(1.34)),.17)*(1.-moisture);
        float humid=mossFoot*(.71+.29*sin(bolePoint.x*3.82-bolePoint.z*4.37));
        float moss=clamp((humid-.13)*1.46,0.,1.)*(.45+.55*smoothstep(.11,.71,luma*2.8));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.090,.124,.051)*(.70+.87*luma),moss*.69);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.51,.60,.61),weatherSnow*.12*(.50+cuticle.a));
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(.25+.70*cuticle.a-weatherWet*.19,.31,.96);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 along=dFdx(-vViewPosition),away=dFdy(-vViewPosition);
        vec3 p=cross(away,normal),q=cross(normal,along);
        vec2 dx=dFdx(barkCoordinates.xy),dy=dFdy(barkCoordinates.xy);
        vec3 around=p*dx.x+q*dy.x,up=p*dx.y+q*dy.y;
        float basisSize=max(dot(around,around),dot(up,up));
        if(basisSize>1e-18){
          vec3 engraving=cuticle.xyz*2.-1.;engraving.xy*=mix(.76,.36,slender);
          float inv=inversesqrt(basisSize);
          normal=normalize(engraving.z*normal+(around*engraving.x+up*engraving.y)*inv);
        }`);
  };
  material.customProgramCacheKey=()=>'woodland-bark-photographs-v1-'+(continuous?'bole':'branch');
  return material;
}
function boleSection(count,sides){
  const stride=sides+1,cos=[],sin=[],flutes=[];
  for(let j=0;j<=count;j++)for(let i=0;i<=sides;i++){
    const a=i/sides*TAU,t=j/count;
    if(!j){cos.push(Math.cos(a));sin.push(Math.sin(a));}
    flutes.push(1+.066*Math.cos(a*5+.17*t)+.039*Math.sin(a*3-1.8*t));
  }
  const full=[],light=[];
  for(let j=0;j<count;j++)for(let i=0;i<sides;i++){
    const a=j*stride+i,b=a+stride;full.push(a,b,a+1,a+1,b,b+1);
  }
  // Keep each bend and a closed cross-section on the distant, narrow shoots.
  const rings=Math.max(2,Math.ceil(count*.54)),facets=Math.min(sides,Math.max(3,Math.ceil(sides*.52)));
  for(let j=1;j<=rings;j++)for(let i=1;i<=facets;i++){
    const lo=Math.round((j-1)*count/rings)*stride,hi=Math.round(j*count/rings)*stride;
    const a=Math.round((i-1)*sides/facets),b=Math.round(i*sides/facets);
    light.push(lo+a,hi+a,lo+b,lo+b,hi+a,hi+b);
  }
  return {cos,sin,flutes,full,light};
}

// A strongly curved trunk needs one continuous section. Separate capped poles
// create a flat step at the bend when a player stands beside the river.
export class CurvedBoles{
  constructor(tileSize=0,sections=new Map()){
    this.tileSize=tileSize;this.tiles=tileSize?new Map():null;this.sections=sections;
    this.branches=[];this.vertices=0;this.fullCount=0;this.lightCount=0;this.probes=[];
  }
  add(points,radii,colour,count=14,sides=13,obstacle=false,foot=false,species){
    if(this.tiles){
      const [x,,z]=points[0],id=Math.floor(x/this.tileSize)+','+Math.floor(z/this.tileSize);
      if(!this.tiles.has(id))this.tiles.set(id,new CurvedBoles(0,this.sections));
      return this.tiles.get(id).add(points,radii,colour,count,sides,obstacle,foot,species);
    }
    const controls=points.map(p=>new THREE.Vector3(...p));
    const line=new THREE.CatmullRomCurve3(controls,false,'catmullrom',.36);
    if(obstacle){
      const up=new THREE.Vector3(0,1,0),direction=new THREE.Vector3(),mid=new THREE.Vector3(),q=new THREE.Quaternion(),scale=new THREE.Vector3();
      // The lens probes the same bent centreline, using a few small bounds
      // per tree. A single giant forest bound would test every trunk each frame.
      for(let j=1;j<controls.length;j++){
        const radius=(radii[j-1]+radii[j])*.50,length=direction.subVectors(controls[j],controls[j-1]).length();
        if(radius<.055||length<.15)continue;
        q.setFromUnitVectors(up,direction.normalize());
        this.probes.push(new THREE.Matrix4().compose(mid.addVectors(controls[j],controls[j-1]).multiplyScalar(.5),q,scale.set(radius,length,radius)));
      }
    }
    const key=count+'/'+sides;
    let section=this.sections.get(key);
    if(!section){section=boleSection(count,sides);this.sections.set(key,section);}
    this.branches.push({line,radii:radii.slice(),colour,count,sides,foot,species,section});
    this.vertices+=(count+1)*(sides+1);this.fullCount+=section.full.length;this.lightCount+=section.light.length;
    return line;
  }
  writeBranch(branch,arrays,start,firstFull,firstLight){
    const {line,radii,colour,count,sides,foot,species,section}=branch,controls=line.points;
    const {positions,uv,color,radius,feet,index,lightIndices}=arrays;
    const tone=new THREE.Color(colour),root=foot&&controls.at(-1).y<controls[0].y;
    const sample=radii[0]<.051?4:barkScans[species]??(tone.g>.37?1:0);
    const width=[.84,.70,.85,1.22,1.10][sample],length=[1.68,.70,.85,1.22,1.10][sample];
    const around=Math.max(1,Math.round(TAU*radii[1]/width));
    const uPhase=controls[0].x*.43+controls[0].z*.37,vPhase=controls[0].z*.49-controls[0].x*.24;
    const reference=new THREE.Vector3(0,0,1),side=new THREE.Vector3(),other=new THREE.Vector3(),p=new THREE.Vector3(),dir=new THREE.Vector3();
    const previousDir=new THREE.Vector3(),rotate=new THREE.Quaternion();
    let accumulated=0,previous=controls[0],vertex=start;
    for(let j=0;j<=count;j++){
      const t=j/count,part=t*(radii.length-1),k=Math.min(radii.length-2,Math.floor(part)),mix=part-k;
      const rr=radii[k]*(1-mix)+radii[k+1]*mix;
      const centre=line.getPoint(t);line.getTangent(t,dir);accumulated+=centre.distanceTo(previous);previous=centre;
      if(j===0){
        if(Math.abs(dir.dot(reference))>.91)reference.set(1,0,0);
        side.crossVectors(dir,reference).normalize();
      }else side.applyQuaternion(rotate.setFromUnitVectors(previousDir,dir)).normalize();
      previousDir.copy(dir);other.crossVectors(side,dir).normalize();
      const footShade=foot?Math.exp(-Math.max(0,centre.y-controls[0].y)*3.15):0;
      for(let i=0;i<=sides;i++){
        const u=i/sides,flute=section.flutes[j*(sides+1)+i];
        p.copy(centre).addScaledVector(side,section.cos[i]*rr*flute).addScaledVector(other,section.sin[i]*rr*flute);
        if(root)p.y=centre.y+(p.y-centre.y)*.54;
        const at=vertex*3;
        positions[at]=p.x;positions[at+1]=p.y;positions[at+2]=p.z;
        color[at]=tone.r;color[at+1]=tone.g;color[at+2]=tone.b;
        uv[at]=uPhase+u*around;uv[at+1]=vPhase+accumulated/length;uv[at+2]=sample;
        radius[vertex]=rr;feet[vertex]=footShade;vertex++;
      }
    }
    for(let i=0;i<section.full.length;i++)index[firstFull+i]=start+section.full[i];
    for(let i=0;i<section.light.length;i++)lightIndices[firstLight+i]=start+section.light[i];
    const sphere=new THREE.Box3().setFromPoints(controls).getBoundingSphere(new THREE.Sphere());
    return {x:sphere.center.x,y:sphere.center.y,z:sphere.center.z,reach:sphere.radius+radii[0],
      width:radii[0],firstFull,nFull:section.full.length,firstLight,nLight:section.light.length};
  }
  finish(group,shared=null){
    if(this.tiles){
      if(!this.tiles.size)return;
      const material=wildWoodFinish(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92}),true);
      for(const tile of this.tiles.values())tile.finish(group,material);
      this.tiles.clear();this.sections.clear();return;
    }
    if(!this.vertices)return;
    // Each branch declares its rows before it is tessellated. Fill the final
    // GPU arrays directly instead of growing a second copy of every vertex.
    const g=new THREE.BufferGeometry(),Index=this.vertices>65535?Uint32Array:Uint16Array;
    const arrays={positions:new Float32Array(this.vertices*3),color:new Float32Array(this.vertices*3),uv:new Float32Array(this.vertices*3),
      radius:new Float32Array(this.vertices),feet:new Float32Array(this.vertices),index:new Index(this.fullCount),lightIndices:new Index(this.lightCount)};
    const segments=[];let start=0,firstFull=0,firstLight=0;
    for(const branch of this.branches){
      segments.push(this.writeBranch(branch,arrays,start,firstFull,firstLight));
      start+=(branch.count+1)*(branch.sides+1);firstFull+=branch.section.full.length;firstLight+=branch.section.light.length;
    }
    for(const [name,list,n] of [['position',arrays.positions,3],['color',arrays.color,3],['barkWrap',arrays.uv,3],['trunkRadius',arrays.radius,1],['boleFoot',arrays.feet,1]])
      g.setAttribute(name,new THREE.BufferAttribute(list,n));
    g.setIndex(new THREE.BufferAttribute(arrays.index,1));setIndexedNormals(g);g.computeBoundingSphere();
    const normals=g.attributes.normal,a=new THREE.Vector3(),b=new THREE.Vector3();
    start=0;
    for(const {count,sides} of this.branches)for(let j=0;j<=count;j++){
      const last=start+sides;
      a.fromBufferAttribute(normals,start).add(b.fromBufferAttribute(normals,last)).normalize();
      normals.setXYZ(start,a.x,a.y,a.z);normals.setXYZ(last,a.x,a.y,a.z);start=last+1;
    }
    const mat=shared??wildWoodFinish(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92}),true);
    const mesh=new THREE.Mesh(g,mat);mesh.name='wild-tree-boles';mesh.castShadow=mesh.receiveShadow=true;
    const full=g.index,light=new THREE.BufferAttribute(arrays.lightIndices,1);
    if(shared)spatialWood(group,mesh,full,light,segments);
    else{
      group.add(mesh);
      mesh.userData.setSceneryLight=on=>{
        const next=on?light:full;
        if(g.index!==next){g.dispose();g.setIndex(next);}
      };
    }
    if(this.probes.length){
      const probe=new THREE.InstancedMesh(new THREE.CylinderGeometry(.81,1.16,1,6),new THREE.MeshBasicMaterial(),this.probes.length);
      this.probes.forEach((matrix,i)=>probe.setMatrixAt(i,matrix));
      probe.name='scenery-wild-tree-probe';probe.visible=false;group.add(probe);
    }
  }
}

// A single draw per woodland cell. The dynamic prefix follows the camera in
// daylight. A fixed suffix casts a stable closed silhouette of the thick wood.
function spatialWood(parent,mesh,full,low,parts){
  const g=mesh.geometry,Index=full.array.constructor,shadowStart=full.count;
  // At the garden's 34 m / 2048 shadow resolution, even the broad end of
  // these tapered wands occupies around two texels. Their leaf shadows and
  // the complete fork stay in the map while the subpixel wood is omitted.
  const shadowWidth=.017,shadowCount=parts.reduce((sum,p)=>sum+(p.width>=shadowWidth?p.nLight:0),0);
  const indices=new Index(shadowStart+shadowCount);
  let cursor=shadowStart;
  for(const part of parts)if(part.width>=shadowWidth){
    indices.set(low.array.subarray(part.firstLight,part.firstLight+part.nLight),cursor);cursor+=part.nLight;
  }
  const attribute=new THREE.BufferAttribute(indices,1).setUsage(THREE.DynamicDrawUsage);
  attribute.onUpload(()=>attribute.clearUpdateRanges());
  g.setIndex(attribute);g.setDrawRange(0,0);
  const observer=new THREE.LOD();observer.name='woodland-bole-cell';observer.add(mesh);parent.add(observer);
  // The lens changes projection only for zoom or photos. Cache the two
  // hysteresis thresholds and keep branch bounds adjacent for camera turns.
  const bounds=new Float64Array(parts.length*6),tiers=new Int8Array(parts.length).fill(-1);
  const starts=new Uint32Array(parts.length);
  for(let i=0;i<parts.length;i++){
    const part=parts[i],k=i*6,fine=part.reach+Math.min(15.8,3.+part.width*58);
    bounds[k]=part.x;bounds[k+1]=part.y;bounds[k+2]=part.z;bounds[k+3]=fine*fine;
  }
  let light=false,amount=0,lastProjection=0;
  const at=new THREE.Vector3(),previous=new THREE.Vector3(Infinity,Infinity,Infinity);
  mesh.userData.setSceneryLight=on=>{light=on;previous.x=Infinity;};
  mesh.onBeforeShadow=()=>g.setDrawRange(shadowStart,shadowCount);
  mesh.onAfterShadow=()=>g.setDrawRange(0,amount);
  observer.update=camera=>{
    if(!camera.isPerspectiveCamera)return;
    at.setFromMatrixPosition(camera.matrixWorld);observer.worldToLocal(at);
    const projection=camera.projectionMatrix.elements[5];
    if(at.distanceToSquared(previous)<.46**2&&lastProjection===projection)return;
    previous.copy(at);
    if(projection!==lastProjection){
      const pixelScale=projection/.00053;lastProjection=projection;
      for(let i=0;i<parts.length;i++){
        const part=parts[i],k=i*6,span=part.width*pixelScale;
        const enter=part.reach+span*.96,stay=part.reach+span*1.04;
        bounds[k+4]=enter*enter;bounds[k+5]=stay*stay;
      }
    }
    // The broadest cross-section must cover less than 0.4 pixels on a
    // 720-high display before wood can disappear. Include the whole segment's
    // extent, so the strap of bark at the fork survives an approach.
    let first=parts.length,last=-1;
    for(let i=0;i<parts.length;i++){
      const k=i*6,dx=bounds[k]-at.x,dy=bounds[k+1]-at.y,dz=bounds[k+2]-at.z;
      const distance=dx*dx+dy*dy+dz*dz,previous=tiers[i];
      const tier=!light&&distance<bounds[k+3]?2:distance<bounds[k+(previous===0?4:5)]?1:0;
      if(previous!==tier){tiers[i]=tier;if(last<0)first=i;last=i;}
    }
    if(last>=0){
      // Identical leading branches still occupy the same index slots. Stop
      // as soon as the unchanged suffix also regains its previous offset.
      const begin=starts[first];let filled=begin,i=first;
      for(;i<parts.length;i++){
        if(i>last&&starts[i]===filled)break;
        starts[i]=filled;
        const part=parts[i],tier=tiers[i];if(!tier)continue;
        const detailed=tier===2,source=detailed?full.array:low.array;
        const offset=detailed?part.firstFull:part.firstLight,span=detailed?part.nFull:part.nLight;
        indices.set(source.subarray(offset,offset+span),filled);filled+=span;
      }
      updateSceneryRange(attribute,begin,filled);
      if(i===parts.length)amount=filled;
      g.setDrawRange(0,amount);
    }
  };
}

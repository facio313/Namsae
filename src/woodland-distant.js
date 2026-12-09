import * as THREE from 'three';
import views from './art/woodland-distant-planes.json' with {type:'json'};
import {woodlandAtlas} from './landscape-atlas.js';

const leaves=woodlandAtlas(new URL('./art/woodland-distant-views.webp',import.meta.url),'woodland shoots from seven angles',2);
const diagonal=1/Math.sqrt(3);

// Three axis views and four diagonals cover the shoot. The diagonal whose
// signs agree with the local eye has the largest absolute projection.
function shootView(x,y,z,previous){
  const ax=Math.abs(x),ay=Math.abs(y),az=Math.abs(z);
  let best=0,score=ay;
  if(ax>score){best=1;score=ax;}
  if(az>score){best=2;score=az;}
  const corner=(ax+ay+az)*diagonal;
  if(corner>score){
    const signX=y===0?x*z<0:x*y<0;
    best=3+Number(signX)+2*Number(z*y<0);score=corner;
  }
  if(previous<0||previous===best)return best;
  let retained;
  if(previous<3)retained=previous===0?ay:previous===1?ax:az;
  else{
    const right=previous===3||previous===5,front=previous<5;
    retained=Math.abs((right?x:-x)+y+(front?z:-z))*diagonal;
  }
  return score>retained+.072*Math.sqrt(x*x+y*y+z*z)?best:previous;
}


const canonicalUvs=new WeakMap();

// Every occurrence of a photographed shoot uses identical atlas corners.
// Quantize them once per view instead of for every branch on a camera move.
export function shootAtlasUvs(slice,columns,rows,inset){
  let coords=canonicalUvs.get(slice);
  if(!coords){
    const x=slice.tile%columns,y=rows-1-Math.floor(slice.tile/columns);
    coords=new Uint16Array(8);
    for(let i=0;i<4;i++){
      coords[i*2]=Math.round(65535*(x+(i===1||i===2?1-inset:inset))/columns);
      coords[i*2+1]=Math.round(65535*(y+(i>1?1-inset:inset))/rows);
    }
    canonicalUvs.set(slice,coords);
  }
  return coords;
}

// The renderer that photographs a shoot marks the timber with extra blue.
// Natural needle and lamina pigments keep their original channels. Recover
// the wood after filtering instead of mistaking bronze needles for a twig.
export const readShootTissue=`
  float woodMark=max(0.,leafAlbedo.b-max(leafAlbedo.r,leafAlbedo.g));
  float woody=smoothstep(.018,.48,woodMark);
  leafAlbedo.b=mix(leafAlbedo.b,min(leafAlbedo.r,leafAlbedo.g)*.62,smoothstep(.006,.094,woodMark));`;

export function distantLeaves(){
  const mat=new THREE.MeshLambertMaterial({map:leaves(),vertexColors:true,side:THREE.DoubleSide,alphaTest:.27});
  // The mist basin uses these photos on its own distant tree line.
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 leafAlbedo=texture2D(map,vMapUv);${readShootTissue}
      diffuseColor*=leafAlbedo;`);
  };
  mat.customProgramCacheKey=()=>'woodland-distant-pigment-v2';return mat;
}

function writeQuad(array,offset,start){
  array[offset]=start;array[offset+1]=start+1;array[offset+2]=start+2;
  array[offset+3]=start;array[offset+4]=start+2;array[offset+5]=start+3;
}

// The three tissue layers and their distant projection use the same layout.
// Allocate their final buffers once. Unit normals, atlas coordinates, wind
// flex and leaf retention have bounded domains independent of world size.
export function shootSurfaceGeometry(vertices){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices*3,3));
  geometry.setAttribute('normal',new THREE.Int16BufferAttribute(vertices*3,3,true));
  geometry.setAttribute('uv',new THREE.Uint16BufferAttribute(vertices*2,2,true));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(vertices*3,3));
  geometry.setAttribute('leafHabit',new THREE.Uint16BufferAttribute(vertices*2,2));
  geometry.setAttribute('shootBend',new THREE.Uint8BufferAttribute(vertices,1,true));
  const Index=vertices>65535?Uint32Array:Uint16Array;
  geometry.setIndex(new THREE.BufferAttribute(new Index(vertices/4*6),1).setUsage(THREE.DynamicDrawUsage));
  return geometry;
}

// The same shoot has one of seven photographed silhouettes in the distance,
// three disjoint layers at middle range and individual blades in reach. All
// cells keep the distant silhouette for their shadow, including a close twig.
export function shootCell(batch,layers,material,frame,eye=null){
  const count=batch.length,g=shootSurfaceGeometry(count*4);
  const {position,normal,uv,color,leafHabit,shootBend}=g.attributes;
  position.setUsage(THREE.DynamicDrawUsage);uv.setUsage(THREE.DynamicDrawUsage);
  const blockSize=32,changedBlocks=new Uint8Array(Math.ceil(count/blockSize));
  // r187 leaves updateRanges intact on the initial full bufferData upload.
  for(const attr of [position,uv])attr.onUpload(()=>attr.clearUpdateRanges());
  function uploadChanged(attr){
    const stride=4*attr.itemSize;
    // A culled cell may change again before the renderer consumes its ranges.
    for(const {start,count} of attr.updateRanges){
      changedBlocks.fill(1,Math.floor(start/(blockSize*stride)),Math.ceil((start+count)/(blockSize*stride)));
    }
    attr.clearUpdateRanges();
    for(let b=0;b<changedBlocks.length;b++){
      if(!changedBlocks[b])continue;
      const start=b*blockSize;
      while(b+1<changedBlocks.length&&changedBlocks[b+1])b++;
      attr.addUpdateRange(start*stride,(Math.min(count,(b+1)*blockSize)-start)*stride);
    }
    attr.needsUpdate=true;
  }
  const selected=new Int8Array(count).fill(-1),modes=new Int8Array(count).fill(-1);
  const matrix=new THREE.Matrix4(),inverse=new THREE.Matrix4(),frames=new Float32Array(count*16),toLocal=new Float32Array(count*9);
  // Camera turns scan every shoot in a cell. Keep its immutable centre and
  // seven atlas views together without chasing each tree record in that loop.
  const centres=new Float64Array(count*3),silhouettes=new Array(count);
  const bounds=new THREE.Box3(),p=new THREE.Vector3(),at=new THREE.Vector3(),last=new THREE.Vector3(Infinity,Infinity,Infinity);
  const base=new THREE.Color(),tip=new THREE.Color(),mixed=new THREE.Color();
  let extent=0;
  for(let i=0;i<count;i++){
    const r=batch[i],center=i*3;
    centres[center]=r.x;centres[center+1]=r.y;centres[center+2]=r.z;
    silhouettes[i]=views[r.kind][Math.floor(r.choice*3)%3];
    bounds.expandByPoint(p.set(r.x,r.y,r.z));base.set(r.baseTone);tip.set(r.tipTone);
    frame(r,matrix);frames.set(matrix.elements,i*16);inverse.copy(matrix).invert();
    const e=inverse.elements;toLocal.set([e[0],e[4],e[8],e[1],e[5],e[9],e[2],e[6],e[10]],i*9);
    extent=Math.max(extent,Math.hypot(...r.axis)+2.6*Math.hypot(...r.side));
    const sky=p.setFromMatrixColumn(matrix,1).normalize();if(sky.y<0)sky.negate();sky.y+=.41;sky.normalize();
    const retention=Math.round(r.choice*65535);
    const nx=Math.round(sky.x*32767),ny=Math.round(sky.y*32767),nz=Math.round(sky.z*32767);
    for(let row=0;row<2;row++){
      const t = row === 0 ? .17 : .86;
      mixed.copy(base).lerp(tip,t).multiplyScalar(r.sky??1);
      for(let corner=0;corner<2;corner++){
        const vertex=i*4+row*2+corner;
        color.setXYZ(vertex,mixed.r,mixed.g,mixed.b);
        leafHabit.setXY(vertex,r.habit,retention);shootBend.setX(vertex,t);
        const at=vertex*3;normal.array[at]=nx;normal.array[at+1]=ny;normal.array[at+2]=nz;
      }
    }
  }
  const indices=g.index.array;
  for(let i=0;i<count;i++)writeQuad(indices,i*6,4*i);
  g.boundingSphere=bounds.getBoundingSphere(new THREE.Sphere());g.boundingSphere.radius+=extent;
  const distance=new THREE.Mesh(g,material);distance.name='outer-canopy-leaves';distance.castShadow=true;distance.receiveShadow=true;distance.userData.lightCanopy=true;
  const group=new THREE.LOD();group.name='terminal-shoot-cell';if(layers)group.add(layers);group.add(distance);
  let simple=false,rerange=true,wasClose=null,revision=-1,visibleIndices=count*6,shadowIndices=count*6;
  distance.userData.setSceneryLight=on=>{simple=on;rerange=true;};
  // A single cheap shadow silhouette per shoot. The real blades and their
  // middle-distance layers can change without changing the ground shadow.
  distance.onBeforeShadow=()=>g.setDrawRange(0,shadowIndices);
  distance.onAfterShadow=()=>g.setDrawRange(0,visibleIndices);
  group.update=camera=>{
    if(!camera.isPerspectiveCamera)return;
    at.setFromMatrixPosition(camera.matrixWorld);group.worldToLocal(at);
    const distanceToBounds=bounds.distanceToPoint(at),range=simple?6.6:9.4,close=!!layers&&distanceToBounds<range+1;
    distance.receiveShadow=!simple&&distanceToBounds<22;
    if(rerange||wasClose!==close||close&&revision!==eye?.revision){
      let changed=rerange||wasClose!==close;
      for(let i=0;i<count;i++){
        const r=batch[i],previous=modes[i],dx=r.x-at.x,dy=r.y-at.y,dz=r.z-at.z;
        const threshold=range+.80*r.choice+(previous===1?.34:0);
        const mode=r.live?2:close&&dx*dx+dy*dy+dz*dz<threshold*threshold?1:0;
        const chosen=simple&&i%3===1&&mode!==2?-1:mode;
        if(previous!==chosen){modes[i]=chosen;changed=true;}
      }
      if(changed){
        let drawn=0,layerCount=0;
        for(let i=0;i<count;i++){
          if(modes[i]===0){writeQuad(indices,drawn,i*4);drawn+=6;}
          if(modes[i]===1){
            const b=i*12,index=layers.geometry.index.array;
            for(let j=0;j<3;j++)writeQuad(index,layerCount+j*6,b+j*4);
            layerCount+=18;
          }
        }
        visibleIndices=drawn;
        for(let i=0;i<count;i++)if(modes[i]>0){writeQuad(indices,drawn,i*4);drawn+=6;}
        shadowIndices=drawn;g.index.clearUpdateRanges();g.index.addUpdateRange(0,Math.max(1,drawn));g.index.needsUpdate=true;g.setDrawRange(0,visibleIndices);
        if(layers){
          const geom=layers.geometry;geom.index.clearUpdateRanges();geom.index.addUpdateRange(0,Math.max(1,layerCount));geom.index.needsUpdate=true;
          geom.setDrawRange(0,layerCount);layers.visible=layerCount>0;
        }
      }
      wasClose=close;revision=eye?.revision;rerange=false;
    }
    if(at.distanceToSquared(last)<Math.max(.85,distanceToBounds*.074)**2)return;
    last.copy(at);let changed=false;changedBlocks.fill(0);
    for(let i=0;i<count;i++){
      const center=i*3,k=i*9;
      const dx=at.x-centres[center],dy=at.y-centres[center+1],dz=at.z-centres[center+2];
      const x=toLocal[k]*dx+toLocal[k+1]*dy+toLocal[k+2]*dz;
      const y=toLocal[k+3]*dx+toLocal[k+4]*dy+toLocal[k+5]*dz;
      const z=toLocal[k+6]*dx+toLocal[k+7]*dy+toLocal[k+8]*dz;
      const previous=selected[i],best=shootView(x,y,z,previous);
      if(previous===best)continue;
      selected[i]=best;changed=true;changedBlocks[Math.floor(i/blockSize)]=1;
      const slice=silhouettes[i][best];
      uv.array.set(shootAtlasUvs(slice,14,12,.003),i*8);
      // shootFrame contains an affine basis and a translation.
      const f=i*16,vertices=position.array;
      for(let j=0;j<4;j++){
        const vertex=(i*4+j)*3,corner=slice.corners[j],x=corner[0],y=corner[1],z=corner[2];
        vertices[vertex]=frames[f]*x+frames[f+4]*y+frames[f+8]*z+frames[f+12];
        vertices[vertex+1]=frames[f+1]*x+frames[f+5]*y+frames[f+9]*z+frames[f+13];
        vertices[vertex+2]=frames[f+2]*x+frames[f+6]*y+frames[f+10]*z+frames[f+14];
      }
    }
    if(changed){uploadChanged(position);uploadChanged(uv);}
  };
  return {group,distance};
}

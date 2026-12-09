import * as THREE from 'three';
import planes from './art/woodland-shoot-planes.json' with {type:'json'};
import {woodlandAtlas} from './landscape-atlas.js';
import {distantLeaves,shootCell,shootSurfaceGeometry,shootAtlasUvs} from './woodland-distant.js';

const colour=woodlandAtlas(new URL('./art/woodland-shoot-scans.webp',import.meta.url),'baked woodland shoot layers',4);
const ridges=woodlandAtlas(new URL('./art/woodland-shoot-normals.webp',import.meta.url),'woodland shoot surface directions',4,true);
const axis=new THREE.Vector3(),side=new THREE.Vector3(),up=new THREE.Vector3();

// Shared by a full shoot that a player can approach and the three projected
// slices of that very same shoot seen farther along the path.
export function shootFrame(record,matrix){
  axis.fromArray(record.axis);side.fromArray(record.side).multiplyScalar(2.60);
  up.crossVectors(axis,side);
  if(up.y<0){side.negate();up.negate();}
  up.normalize().multiplyScalar(Math.sqrt(Math.max(.0001,axis.length()*side.length())));
  matrix.makeBasis(side,up,axis);return matrix.setPosition(record.root[0],record.root[1],record.root[2]);
}

function cloudTile(records,material){
  const g=shootSurfaceGeometry(records.length*12),indices=g.index.array;
  const {position,normal,color,uv,leafHabit,shootBend}=g.attributes;
  let vertex=0,index=0;
  const matrix=new THREE.Matrix4(),corners=[0,1,2,3].map(()=>new THREE.Vector3());
  const base=new THREE.Color(),tip=new THREE.Color(),mixed=new THREE.Color(),across=new THREE.Vector3(),out=new THREE.Vector3();
  for(let s=0;s<records.length;s++){
    const r=records[s];r.vertex=vertex;
    shootFrame(r,matrix);base.set(r.baseTone);tip.set(r.tipTone);
    const variant=Math.floor(r.choice*3)%3,retention=Math.round(r.choice*65535);
    // Each slice carries disjoint leaves from the actual branch. A viewer
    // passing underneath sees the spaces between its two sides and leader.
    for(const slice of planes[r.kind][variant]){
      const start=vertex;
      uv.array.set(shootAtlasUvs(slice,8,9,.002),vertex*2);
      for(let i=0;i<4;i++)corners[i].fromArray(slice.corners[i]).applyMatrix4(matrix);
      across.subVectors(corners[1],corners[0]);out.subVectors(corners[3],corners[0]);out.crossVectors(across,out).normalize();
      // All four corners of this scan share one signed 16-bit face normal.
      const nx=Math.round(out.x*32767),ny=Math.round(out.y*32767),nz=Math.round(out.z*32767);
      for(let i=0;i<4;i++){
        const p=corners[i],bend=slice.corners[i][2],t=THREE.MathUtils.clamp(bend,0,1);
        mixed.copy(base).lerp(tip,t).multiplyScalar(r.sky);
        position.setXYZ(vertex,p.x,p.y,p.z);
        const at=vertex*3;normal.array[at]=nx;normal.array[at+1]=ny;normal.array[at+2]=nz;
        color.setXYZ(vertex,mixed.r,mixed.g,mixed.b);
        leafHabit.setXY(vertex,r.habit,retention);shootBend.setX(vertex,t);
        vertex++;
      }
      indices[index++]=start;indices[index++]=start+1;indices[index++]=start+2;
      indices[index++]=start;indices[index++]=start+2;indices[index++]=start+3;
    }
  }
  g.computeBoundingSphere();
  const mesh=new THREE.Mesh(g,material);mesh.name='outer-canopy-leaves';mesh.receiveShadow=true;
  mesh.userData.lightCanopy=true;
  for(const r of records)r.colours=g.attributes.color;
  return mesh;
}

export function shootCloud(group,records,eye){
  const normals=ridges();normals.colorSpace=THREE.NoColorSpace;
  const material=new THREE.MeshLambertMaterial({map:colour(),normalMap:normals,normalScale:new THREE.Vector2(.76,.76),
    vertexColors:true,side:THREE.DoubleSide,alphaTest:.27});
  const longRange=distantLeaves(),tiles=new Map(),upper=new Map(),neighbours=new Map(),width=1.3;
  const key=(x,z)=>(x+240)*512+(z+240);
  for(const r of records){
    const k=key(Math.floor(r.x/width),Math.floor(r.z/width));
    upper.set(k,Math.max(upper.get(k)??-Infinity,r.y));
  }
  for(const r of records){
    // Lower shoots see less of the sky beneath overlying leaves. Keep the
    // same ambient colour through the physical, layered and distant forms.
    const ix=Math.floor(r.x/width),iz=Math.floor(r.z/width);let cover=0;
    const cellId=key(ix,iz);
    let tops=neighbours.get(cellId);
    if(!tops){
      tops=[];
      for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)tops.push(upper.get(key(ix+dx,iz+dz))??-Infinity);
      neighbours.set(cellId,tops);
    }
    for(let j=0;j<9;j++)cover+=THREE.MathUtils.clamp((tops[j]-r.y-.29)/2.45,0,1)*(j===4?2:1);
    r.sky=1.-.034*cover;
    const cell=Math.floor(r.x/34)+','+Math.floor(r.z/34);
    if(!tiles.has(cell))tiles.set(cell,[]);tiles.get(cell).push(r);
  }
  const meshes=[];
  for(const batch of tiles.values()){
    const mesh=cloudTile(batch,material),cell=shootCell(batch,mesh,longRange,shootFrame,eye);
    group.add(cell.group);meshes.push(mesh,cell.distance);
  }
  return meshes;
}

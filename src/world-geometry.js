import * as THREE from 'three';
import {washedStoneGeometry,washedStoneFinish} from './river-stones.js';
import {wildWoodGeometry,wildWoodFinish} from './woodland-bark.js';
import { finishSurface } from './world-surface.js';

export const TAU = Math.PI * 2;
export const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
export function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
export function seeded(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
export function pick(array, random) { return array[Math.floor(random() * array.length)]; }

function gableGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([
    -.5,-.5,-.5, -.5,-.5,.5, -.5,.5,0,
     .5,-.5,-.5,  .5,-.5,.5,  .5,.5,0,
  ],3));
  g.setIndex([0,1,2, 3,5,4, 0,2,3, 3,2,5, 1,4,2, 2,4,5, 0,3,1, 1,3,4]);
  const faceted=g.toNonIndexed();
  faceted.computeVertexNormals();
  g.dispose();
  return faceted;
}

function pineGeometry(n = 21) {
  const verts=[],idx=[];
  const radial=[.055,.47,.78,1];
  for(let j=0;j<4;j++)for(let i=0;i<=n;i++){
    const k=i%n,a=k/n*TAU,rough=.10*Math.sin(5*a+.4)+.07*Math.cos(8*a);
    const radius=radial[j]*(1+rough+.07*Math.sin(a*7+j*.8));
    const y=.5-j*.302+(j===3?.13*Math.cos(7*a+.3)+.055*Math.sin(5*a):.029*Math.cos(5*a+j));
    verts.push(Math.cos(a)*radius,y,Math.sin(a)*radius);
    if(j>0 && i<n) {
      const b=(j-1)*(n+1)+i,c=b+n+1;
      idx.push(b,b+1,c,c,b+1,c+1);
    }
  }
  const tip=verts.length/3;verts.push(0,.52,0,0,-.43,0);
  for(let i=0;i<n;i++)idx.push(tip,i+1,i,tip+1,3*(n+1)+i,3*(n+1)+i+1);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setIndex(idx);g.computeVertexNormals();
  return g;
}
function crownGeometry(detail = 1) {
  const g=new THREE.IcosahedronGeometry(1,detail);
  const pos=g.attributes.position,norm=g.attributes.normal;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const lobe=1+.084*Math.sin(5.1*x+2.8*z)+.061*Math.sin(6.9*z-4.6*y)+.035*Math.sin(7.5*y+2.3*x);
    pos.setXYZ(i,x*lobe,y*lobe+.075*Math.sin(x*6.4+z*2.3),z*lobe);
    const ax=x+.24*Math.sin(x*5.1+z*2.8),ay=y+.13*Math.cos(3.3*y+x*2),az=z+.18*Math.cos(z*6-y*2.3);
    const length=Math.hypot(ax,ay,az);
    norm.setXYZ(i,ax/length,ay/length,az/length);
  }
  return g;
}
function stoneGeometry(detail = 1) {
  const geometry = new THREE.IcosahedronGeometry(1, detail);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const noise = 1 + 0.08 * Math.sin(3 * x + 1.9 * z) + 0.06 * Math.sin(4 * y - z);
    pos.setXYZ(i, x * noise, Math.max(-0.73, y * noise), z * noise);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// All world positions, instance colors and materials are shared by both
// landscape detail levels. The simpler hulls use the same painted profiles.
export const lightSceneryShapes = new Map([
  ['scenery-crown', () => crownGeometry(0)],
  ['scenery-pine', () => pineGeometry(10)],
  ['scenery-rock', () => stoneGeometry(0)],
  ['scenery-bankstone', () => washedStoneGeometry(6,true)],
  ['scenery-wildwood', () => wildWoodGeometry(5,1)],
  ['scenery-limb', () => new THREE.CylinderGeometry(.73, 1, 1, 5)],
]);

// One matrix and color per prop. Trees, buildings and tiny pebbles share shape batches.
export class Scenery {
  constructor(group) {
    this.group = group;
    this.geometries = {
      box: new THREE.BoxGeometry(1, 1, 1),
      gable: gableGeometry(),
      rock: stoneGeometry(),
      crown: crownGeometry(),
      wildcrown: crownGeometry(0),
      wildwood: wildWoodGeometry(),
      bankstone: washedStoneGeometry(),
      leaf: new THREE.IcosahedronGeometry(1, 0),
      limb: new THREE.CylinderGeometry(0.73, 1, 1, 7),
      round: new THREE.CylinderGeometry(1, 1, 1, 12),
      cone: new THREE.ConeGeometry(1, 1, 9),
      pine: pineGeometry(),
    };
    this.geometries.timber=this.geometries.box;
    this.geometries.shingle=this.geometries.box;
    this.geometries.plaster=this.geometries.box;
    this.geometries.masonry=this.geometries.box;
    this.batches = new Map();
    this.material = new THREE.MeshStandardMaterial({roughness: 0.98, flatShading: true});
    this.matrix = new THREE.Matrix4();
    this.local = new THREE.Matrix4();
    this.position = new THREE.Vector3();
    this.rotation = new THREE.Quaternion();
    this.scale = new THREE.Vector3();
    this.euler = new THREE.Euler();
  }
  frame(x,y,z,yaw,fn) {
    const prev = this.local.clone();
    this.local.multiply(new THREE.Matrix4().makeTranslation(x,y,z));
    this.local.multiply(new THREE.Matrix4().makeRotationY(yaw));
    try { fn(); } finally { this.local.copy(prev); }
  }
  write(shape, color) {
    let batch = this.batches.get(shape);
    if (!batch) this.batches.set(shape, batch = {matrices:[], colors:[]});
    this.matrix.compose(this.position, this.rotation, this.scale).premultiply(this.local);
    batch.matrices.push(this.matrix.clone());
    batch.colors.push(color);
  }
  part(shape,x,y,z,sx,sy,sz,color,rx=0,ry=0,rz=0) {
    this.position.set(x,y,z);
    this.euler.set(rx,ry,rz,'YXZ');
    this.rotation.setFromEuler(this.euler);
    this.scale.set(sx,sy,sz);
    this.write(shape,color);
  }
  beam(ax,ay,az,bx,by,bz,r,color,shape='limb',wide=r) {
    const direction = new THREE.Vector3(bx-ax,by-ay,bz-az);
    const length = direction.length();
    if (!length) return;
    this.position.set((ax+bx)/2,(ay+by)/2,(az+bz)/2);
    this.rotation.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
    this.scale.set(r,length,wide);
    this.write(shape,color);
  }
  finish() {
    const c = new THREE.Color();
    for (const [shape, batch] of this.batches) {
      const finish={timber:'timber',box:'plank',rock:'rock',crown:'crown',wildcrown:'crown',pine:'crown',limb:'bark',masonry:'rock',plaster:'plaster',shingle:'shingle',gable:'plaster'}[shape];
      let material=this.material;
      if(shape==='wildwood')material=wildWoodFinish(this.material.clone());
      else if(shape==='bankstone')material=washedStoneFinish(this.material.clone());
      else if(finish)material=finishSurface(this.material.clone(),finish);
      if(shape==='crown' || shape==='wildcrown' || shape==='pine') material.flatShading=false;
      const mesh=new THREE.InstancedMesh(this.geometries[shape],material,batch.matrices.length);
      for(let i=0;i<batch.matrices.length;i++){
        mesh.setMatrixAt(i,batch.matrices[i]);mesh.setColorAt(i,c.set(batch.colors[i]));
      }
      mesh.castShadow=mesh.receiveShadow=true;mesh.computeBoundingSphere();
      mesh.name='scenery-'+shape;this.group.add(mesh);
    }
    for (const [key, geometry] of Object.entries(this.geometries)) {
      if (!this.batches.has(key)) geometry.dispose();
    }
    this.batches.clear();
  }
}

export class Triangles {
  constructor() {
    this.positions = [];
    this.colors = [];
    this.c = new THREE.Color();
    this.palette = new Map();
  }
  point(point, color) {
    this.positions.push(...point);
    if(typeof color==='string'){
      let tint=this.palette.get(color);
      if(!tint){tint=new THREE.Color(color);this.palette.set(color,tint);}
      this.c.copy(tint);
    }else this.c.set(color);
    this.colors.push(this.c.r,this.c.g,this.c.b);
  }
  tri(a,b,c,colorA,colorB=colorA,colorC=colorA) {
    this.point(a,colorA);
    this.point(b,colorB);
    this.point(c,colorC);
  }
  mesh(group, {name, lit=true, double=true, cast=false, receive=true}={}) {
    if (!this.positions.length) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(this.positions,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,3));
    if(lit) geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const params = {vertexColors:true, side:double ? THREE.DoubleSide : THREE.FrontSide};
    const material = lit ? new THREE.MeshStandardMaterial({...params,roughness:1,flatShading:true}) : new THREE.MeshBasicMaterial(params);
    const mesh = new THREE.Mesh(geometry,material);
    mesh.castShadow=cast;
    mesh.receiveShadow=receive;
    this.positions.length=0;
    this.colors.length=0;
    this.palette.clear();
    mesh.name = name ?? 'scenery-detail';
    group.add(mesh);
    return mesh;
  }
}

export function disposeGroup(group,beforeMaterialDispose) {
  const materials = new Set(), geometries = new Set();
  group.traverse(obj => {
    if(obj.userData.sharedScannedProp)return;
    if (obj.geometry && !obj.isBatchedMesh) geometries.add(obj.geometry);
    if (Array.isArray(obj.material)) obj.material.forEach(m=>materials.add(m));
    else if (obj.material) materials.add(obj.material);
    if (obj.isInstancedMesh || obj.isBatchedMesh) obj.dispose();
  });
  for (const g of geometries) g.dispose();
  for (const m of materials) {beforeMaterialDispose?.(m);m.dispose();}
  group.removeFromParent();
  group.clear();
}

import {Float32BufferAttribute,Group} from 'three';
import {TimberForm,paintedTimber} from './marine-timber.js';
import { point } from './model-form.js';
import { BEDS, cellPosition } from './navigation.js';
import { climbsTrellis } from './trellis.js';

const TAU = Math.PI * 2;
const BACK = -.794, TOP = 1.721, SOIL = .351;
const END = 1.69, POLES = [-END, 0, END];
const flax = '#b79d73', lightFlax = '#d7bf89', darkFlax = '#9a805c';
const oak = ['#956c49', '#a27b53', '#aa8057', '#99714b', '#7c5e42', '#886646', '#aa8056', '#af8960'];

class TrellisForm extends TimberForm{
  constructor(){super();this.bindings=[];}
  mesh(material,name){
    const mesh=super.mesh(material,name),mask=new Float32Array(this.positions.length/3);
    for(const [start,end] of this.bindings)mask.fill(1,start,end);
    mesh.geometry.setAttribute('isTwine',new Float32BufferAttribute(mask,1));return mesh;
  }
}
function frameMaterial(){
  const m=paintedTimber(),wood=m.onBeforeCompile;
  m.onBeforeCompile=shader=>{
    wood(shader);
    shader.vertexShader='attribute float isTwine;varying float hemp;varying vec3 frameAt;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhemp=isTwine;frameAt=position;');
    shader.fragmentShader='varying float hemp;varying vec3 frameAt;\n'+shader.fragmentShader.replace('#include <alphamap_fragment>',`#include <alphamap_fragment>
      if(hemp>.5){
        float twist=vMapUv.x*1520.+vMapUv.y*228.;
        float thread=.94+.11*cos(twist)*(1.-smoothstep(.36,2.1,fwidth(twist)));
        diffuseColor.rgb=vColor.rgb*thread;
      }else diffuseColor.rgb*=.83+.17*smoothstep(.33,.59,frameAt.y);`);
  };
  m.customProgramCacheKey=()=>'garden-trellis-timber-and-hemp';return m;
}
// Flat sawn faces and chamfered edges use the same direction of grain. It
// follows the axis even when the whole frame is folded behind the bed.
function timber(f, a, b, width, depth) {
  const axis=b.clone().sub(a).normalize(),outward=Math.abs(axis.z)<.88?point(0,0,1):point(0,1,0);
  const right=axis.clone().cross(outward).normalize(),front=right.clone().cross(axis).normalize();
  const profile=[[-.38,-.5],[.38,-.5],[.5,-.38],[.5,.38],[.38,.5],[-.38,.5],[-.5,.38],[-.5,-.38]];
  const corner=(origin,x,z)=>origin.clone().addScaledVector(right,x*width).addScaledVector(front,z*depth);
  const off=(a.x*.43+a.z*.18+a.y*.32)%1;
  for(let i=0;i<8;i++){
    const j=(i+1)%8,a0=corner(a,...profile[i]),a1=corner(a,...profile[j]),b0=corner(b,...profile[i]),b1=corner(b,...profile[j]);
    const transverse=i===0||i===4?right:front;
    const grain=p=>[p.dot(axis)*.71+off,p.dot(transverse)*.67+off*.57];
    f.triangle(a0,b0,a1,oak[i],null,grain);f.triangle(a1,b0,b1,oak[i],null,grain);
    const end=p=>[p.dot(right)*.82+off,p.dot(front)*.82+off];
    f.triangle(b,b1,b0,'#bda176',null,end);f.triangle(a,a0,a1,'#877050',null,end);
  }
}
function cord(f,points,radius=.007,color=flax){
  const from=f.positions.length/3;
  for(let i=1;i<points.length;i++)f.stem(points[i-1],points[i],radius,radius,color,5);
  f.bindings.push([from,f.positions.length/3]);
}

function lash(f, center, radiusX, radiusZ, count = 2) {
  const points = [];
  for (let i = 0; i <= count * 9; i++) {
    const a = i * TAU / 9;
    points.push(point(center.x + Math.cos(a) * radiusX, center.y + i * .0014, center.z + Math.sin(a) * radiusZ));
  }
  cord(f, points, .006, lightFlax);
}

function uprightFrame(material) {
  const f = new TrellisForm();
  POLES.forEach((x, i) => {
    timber(f, point(x, SOIL - .025, BACK), point(x + (i - 1) * .014, TOP + .071, BACK - .006), .092, .086);
    // Stub braces at the end posts keep the sides and the walking lanes open.
    if (i !== 1) {
      const dir = i === 0 ? 1 : -1;
      timber(f, point(x, TOP - .23, BACK + .010), point(x + dir * .28, TOP - .012, BACK + .010), .046, .048, false);
    }
    lash(f, point(x, TOP - .031, BACK + .014), .058, .070);
  });
  timber(f, point(-1.791, TOP, BACK + .039), point(1.791, TOP + .004, BACK + .039), .093, .073);
  for (let col = -7; col <= 7; col++) {
    const x = col * .213;
    cord(f, [point(x, .408, BACK + .072), point(x + .007, 1.022, BACK + .062), point(x, TOP - .007, BACK + .075)], .0052);
    if (col !== 0) {
      f.stem(point(x, .364, BACK + .056), point(x, .426, BACK + .074), .014, .012, '#867250', 6);
    }
  }
  for (const y of [.548,.777,1.003,1.232,1.463]) {
    const row = [];
    for (let i = 0; i <= 8; i++) row.push(point((i - 4) * .423, y - (i % 4 === 0 ? 0 : .014), BACK + .062));
    cord(f,row,.0058);
    for(let k=-7;k<=7;k++){
      const x=k*.213,cy=y-.012*Math.abs(Math.sin(x/END*Math.PI));
      cord(f,[point(x-.010,cy+.010,BACK+.063),point(x+.003,cy+.005,BACK+.077),point(x+.010,cy-.005,BACK+.071),point(x+.002,cy-.013,BACK+.062)],.0047,k%3?flax:lightFlax);
    }
    for (const x of [-END, END]) lash(f, point(x, y - .003, BACK), .049, .050, 1);
  }
  return f.mesh(material, 'Upright oak trellis and open flax net');
}

function foldedFrame(material) {
  const f = new TrellisForm();
  for (const x of [-1.42, 1.42]) {
    f.box(point(x,.429,-.848), point(.101,.15,.234), '#896c4f', undefined, true);
  }
  timber(f, point(-1.790,.502,-.883), point(1.790,.509,-.883), .086, .080);
  for (const [x, y, z, length] of [[-.92,.525,-.788,1.43],[.74,.516,-.794,1.43],[.03,.592,-.866,1.43]]) {
    timber(f, point(x - length / 2,y,z), point(x + length / 2,y + .009,z + .014), .080, .076);
  }
  for (const x of [-1.39, 1.38]) {
    const wraps = [];
    for (let i = 0; i <= 30; i++) {
      const a = i * TAU / 10;
      wraps.push(point(x + i * .0018, .514 + Math.cos(a) * .069, -.838 + Math.sin(a) * .091));
    }
    cord(f, wraps, .0095, lightFlax);
  }
  const loose = [];
  for (let i = 0; i <= 56; i++) {
    const a = i * TAU / 14;
    loose.push(point(-.48 + .110 * Math.cos(a), .637 + i * .00075 + .009 * Math.sin(a), -.860 + .062 * Math.sin(a)));
  }
  cord(f, loose, .009, flax);
  return f.mesh(material, 'Oak rails folded against the back board');
}

function climbingTie(f, anchor, at, frontRow) {
  const x = at.x, z = at.z, railZ = BACK + .065;
  let overhead;
  if (frontRow) {
    // A pegged cross-stick projects over this specific front-row plant only.
    const endX = x + .050;
    const start = point(endX, TOP + .040, BACK - .035), end = point(endX, TOP - .060, z + .078);
    f.stem(start, end, .025, .019, '#ac8a62', 8);
    f.stem(point(x - .191, TOP - .008, railZ), point(x + .050, TOP + .010, -.44), .016, .014, '#8c6c4c', 7);
    lash(f, point(endX, TOP + .003, railZ), .034, .039, 2);
    overhead = point(endX, TOP - .057, z + .049);
    cord(f, [overhead.clone().add(point(-.021,.007,-.007)), overhead.clone().add(point(0,.026,-.001)),
      overhead.clone().add(point(.021,.006,.003)), overhead], .006, darkFlax);
  } else {
    overhead = point(x + .035, TOP - .025, railZ);
    cord(f, [point(x + .025, TOP + .032, BACK + .011), point(x + .046, TOP + .052, BACK + .030),
      point(x + .043, TOP + .025, railZ), overhead], .006, darkFlax);
  }
  const knot = anchor.clone().add(point(.026,.002,.006));
  const midpoint = overhead.clone().lerp(knot, .60).add(point(.012,-.012,.011));
  cord(f, [overhead, midpoint, knot], .0086, lightFlax);
  const cuff = [];
  for (let i = 0; i <= 16; i++) {
    const angle = i * TAU / 8;
    cuff.push(point(anchor.x + Math.cos(angle) * .029, anchor.y - .008 + i * .0012 + .004 * Math.cos(angle),
      anchor.z + Math.sin(angle) * .024));
  }
  cord(f, cuff, .0065, lightFlax);
  const bow = [knot, knot.clone().add(point(.030,.028,.004)), knot.clone().add(point(.044,.017,.004)),
    knot.clone().add(point(.022,.002,.003)), knot, knot.clone().add(point(.039,-.043,.011))];
  cord(f, bow, .0055, flax);
}

export function createTrellises(gardenLayer) {
  const frames = new Map(), placed = new Map();
  let material = null, disposed = false;

  function removeBed(index) {
    const bed = placed.get(index);
    if (!bed) return;
    bed.group.removeFromParent();
    bed.ties?.geometry.dispose();
    placed.delete(index);
  }

  function clearFrames() {
    for (const frame of frames.values()) frame.geometry.dispose();
    frames.clear();
    material?.dispose();
    material = null;
  }

  function getFrame(state) {
    if (!material) { material = frameMaterial(); }
    if (!frames.has(state)) frames.set(state, state === 'up' ? uprightFrame(material) : foldedFrame(material));
    return frames.get(state);
  }

  function sync(farm) {
    if (disposed) return;
    const garden = farm.regions[farm.regionId];
    for (let index = 0; index < BEDS.length; index++) {
      const state = garden.care?.[index]?.trellis;
      if (state !== 'up' && state !== 'folded') { removeBed(index); continue; }
      const [cx, cz] = BEDS[index];
      let bed = placed.get(index);
      if (bed?.state !== state) {
        removeBed(index);
        const group = new Group();
        group.name = 'Training frame on bed ' + (index + 1);
        group.position.set(cx, 0, cz);
        group.add(getFrame(state).clone());
        gardenLayer.add(group);
        bed = { group, state, key: '', ties: null };
        placed.set(index, bed);
      }
      if (state === 'folded') continue;
      const ties = [];
      garden.beds[index].forEach((cell, c) => {
        if (!cell.trained || !climbsTrellis(cell.cropId)) return;
        const at = cellPosition(index, c);
        const plant = gardenLayer.children.find(o => o.name === cell.cropId && o.position.x === at.x && o.position.z === at.z && o.userData.trellisAnchor);
        if (plant) ties.push({ plant, c, at });
      });
      const key = ties.map(({ plant }) => plant.id).join(',');
      if (bed.key === key) continue;
      bed.key = key;
      if (bed.ties) { bed.ties.removeFromParent(); bed.ties.geometry.dispose(); bed.ties = null; }
      if (!ties.length) continue;
      const form = new TrellisForm();
      for (const { plant, at, c } of ties) {
        plant.updateMatrix();
        const anchor = plant.userData.trellisAnchor.clone().applyMatrix4(plant.matrix).sub(bed.group.position);
        climbingTie(form, anchor, { x: at.x - cx, z: at.z - cz }, c >= 3);
      }
      bed.ties = form.mesh(material, 'Hemp ties at the living stems');
      bed.group.add(bed.ties);
    }
    if (!placed.size && frames.size) clearFrames();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const index of Array.from(placed.keys())) removeBed(index);
    clearFrames();
  }
  return { sync, dispose, get frames(){return [...placed.values()].map(b=>b.group);} };
}

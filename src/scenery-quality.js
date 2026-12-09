import { Uint16BufferAttribute, Uint32BufferAttribute } from 'three';
import { lightSceneryShapes } from './world-geometry.js';

const sparseCover = {
  'outer-canopy-leaves': { vertices: 6, stride: 3 },
  'grass-and-reeds': { vertices: 3, stride: 2 },
  'trail-grass': { vertices: 3, stride: 2 },
  'streambed-gravel': { vertices: 18, stride: 2 },
  'fallen-leaves': { vertices: 6, stride: 3 },
  'floating-brookweed': { vertices: 6, stride: 2 },
};

// Each blade is one triangle, each outer leaflet and fallen leaf is a complete
// pair. Selecting whole pieces leaves the same tint, wind and season attributes
// on exactly the same tree or clump. No placement changes as the camera moves.
function sparseIndex(geometry, { vertices, stride }) {
  const count = geometry.attributes.position.count;
  const pieces = Math.floor(count / vertices), length = Math.ceil(pieces / stride) * vertices;
  const Index = count > 65535 ? Uint32BufferAttribute : Uint16BufferAttribute;
  const out = new Index(length, 1);
  let next = 0;
  for (let piece = 0; piece < pieces; piece += stride) {
    const start = piece * vertices;
    for (let i = 0; i < vertices; i++) out.array[next++] = start + i;
  }
  return out;
}

export function createSceneryQuality(world) {
  const shapes = [], foliage = [], leafShadows = [], localDetails = [];
  world.traverse(mesh => {
    if(mesh.userData.setSceneryLight)localDetails.push(mesh.userData.setSceneryLight);
    if (!mesh.isMesh) return;
    const makeHull = lightSceneryShapes.get(mesh.name);
    if (mesh.isInstancedMesh && makeHull) shapes.push({ mesh, high: mesh.geometry, makeHull, low: null });
    const pattern = mesh.userData.lightCanopy ? {vertices:6,stride:2} : mesh.userData.coverPiece??sparseCover[mesh.name];
    if (pattern && !mesh.geometry.index) foliage.push({ geometry: mesh.geometry, pattern, index: null });
    if ((mesh.name === 'scenery-leaf' || mesh.userData.lightCanopy) && mesh.castShadow) leafShadows.push(mesh);
  });
  let light = false;
  function setLight(on) {
    if (on === light) return;
    light = on;
    for(const setDetail of localDetails)setDetail(on);
    const replaced=new Set(),hulls=new Map();
    for(const entry of shapes){
      if(on){
        if(!hulls.has(entry.high))hulls.set(entry.high,entry.makeHull());
        entry.low=hulls.get(entry.high);entry.mesh.geometry=entry.low;
        replaced.add(entry.high);
      }else{
        entry.mesh.geometry=entry.high;replaced.add(entry.low);entry.low=null;
      }
    }
    for(const geometry of replaced)geometry.dispose();
    for (const entry of foliage) {
      if (on) {
        entry.index ??= sparseIndex(entry.geometry, entry.pattern);
        entry.geometry.setIndex(entry.index);
      } else {
        // Release the low-detail index and its VAO before restoring the full
        // non-indexed geometry. Three uploads the original attributes on demand.
        entry.geometry.dispose();
        entry.geometry.setIndex(null);
      }
    }
    for (const mesh of leafShadows) mesh.castShadow = !on;
  }
  return { setLight, dispose() { setLight(false); } };
}

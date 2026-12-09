import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const cache = new Map();

function primitive(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

const cube = primitive('cube', () => new THREE.BoxGeometry());
const panel = primitive('panel', () => new RoundedBoxGeometry(1, 1, 1, 2, 0.13));
const pebble = primitive('pebble', () => new THREE.IcosahedronGeometry(1, 0));
const stone = primitive('stone', () => new THREE.IcosahedronGeometry(1, 1));
const ball = primitive('ball', () => new THREE.SphereGeometry(1, 12, 8));
const yAxis = new THREE.Vector3(0, 1, 0);
const color = new THREE.Color();

export {randomSource} from './random-source.js';

export const point = (x, y, z) => new THREE.Vector3(x, y, z);
export const polar = (a, radius, y) => point(Math.cos(a) * radius, y, Math.sin(a) * radius);

export function makeMaterial() {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.87, metalness: 0.035, side: THREE.DoubleSide });
}

// Each rigid or articulated part becomes a single draw call. Indexing preserves
// smooth normals on ceramic, fruit and tubing and hard seams on the boards.
export class Form {
  constructor(palette) {
    this.positions = [];
    this.normals = [];
    this.colors = [];
    this.indices = [];
    this.transform = new THREE.Matrix4();
    this.normalTransform = new THREE.Matrix3();
    this.vector = new THREE.Vector3();
    this.quaternion = new THREE.Quaternion();
    this.palette = palette;
  }

  shape(geometry, position, scale, tint, rotation) {
    const quaternion = rotation?.isQuaternion ? rotation : this.quaternion;
    if (!rotation) quaternion.identity();
    else if (!rotation.isQuaternion) quaternion.setFromEuler(new THREE.Euler(...rotation));
    this.transform.compose(position, quaternion, scale);
    this.normalTransform.getNormalMatrix(this.transform);
    const points = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    const start = this.positions.length / 3;
    color.set(this.palette?.[tint] ?? tint);
    for (let i = 0; i < points.count; i++) {
      this.vector.fromBufferAttribute(points, i).applyMatrix4(this.transform);
      this.positions.push(this.vector.x, this.vector.y, this.vector.z);
      this.vector.fromBufferAttribute(normals, i).applyNormalMatrix(this.normalTransform);
      this.normals.push(this.vector.x, this.vector.y, this.vector.z);
      this.colors.push(color.r, color.g, color.b);
    }
    const idx = geometry.index;
    for (let i = 0, len = idx ? idx.count : points.count; i < len; i++) {
      this.indices.push(start + (idx ? idx.getX(i) : i));
    }
  }

  box(p, s, tint, rotation, rounded = false) { this.shape(rounded ? panel : cube, p, s, tint, rotation); }
  oval(p, s, tint, rotation) { this.shape(ball, p, s, tint, rotation); }
  rock(p, s, tint, detailed = false, rotation) { this.shape(detailed ? stone : pebble, p, s, tint, rotation); }

  triangle(a, b, c, tint, normals) {
    const i = this.positions.length / 3;
    const faceNormal = normals ? null : b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    color.set(this.palette?.[tint] ?? tint);
    for (const [j, p] of [a, b, c].entries()) {
      const n = normals ? normals[j] : faceNormal;
      this.positions.push(p.x, p.y, p.z);
      this.normals.push(n.x, n.y, n.z);
      this.colors.push(color.r, color.g, color.b);
    }
    this.indices.push(i, i + 1, i + 2);
  }

  stem(from, to, bottomRadius, topRadius, tint, segments = 7) {
    const delta = to.clone().sub(from);
    const length = delta.length();
    if (length < 0.0001) return;
    const ratio = Math.round(topRadius / bottomRadius * 100) / 100;
    const geometry = primitive('tube-' + segments + '-' + ratio, () => new THREE.CylinderGeometry(ratio, 1, 1, segments));
    const q = new THREE.Quaternion().setFromUnitVectors(yAxis, delta.divideScalar(length));
    const middle = from.clone().lerp(to, 0.5);
    this.shape(geometry, middle, point(bottomRadius, length, bottomRadius), tint, q);
  }

  // A leaf blade has a lifted midrib and two bent shoulders. Its tip and
  // side profiles differ from an ellipse when seen from above or edge-on.
  leaf(base, angle, length, width, rise, tint, { arch = 0.29, curl = 0, narrow = false } = {}) {
    const forward = point(Math.cos(angle), 0, Math.sin(angle));
    const across = point(-forward.z, 0, forward.x);
    const sections = narrow ? [0, 0.38, 0.72, 1] : [0, 0.22, 0.5, 0.77, 1];
    const start = this.positions.length / 3;
    color.set(this.palette?.[tint] ?? tint);
    const leafTint = color.clone();
    for (const t of sections) {
      const envelope = Math.sin(Math.PI * t) ** 0.82;
      const center = base.clone().addScaledVector(forward, length * t).addScaledVector(across, curl * t * t);
      center.y += rise * t + arch * length * Math.sin(Math.PI * t);
      for (const side of [-1, 0, 1]) {
        const vertex = center.clone().addScaledVector(across, width * envelope * side);
        vertex.y -= Math.abs(side) * width * envelope * 0.42;
        this.positions.push(vertex.x, vertex.y, vertex.z);
        const normal = point(-forward.x * rise / length + across.x * side * 0.4, 1, -forward.z * rise / length + across.z * side * 0.4).normalize();
        this.normals.push(normal.x, normal.y, normal.z);
        const shade = side === 0 ? 1.14 : side === -1 ? 0.81 : 0.96;
        this.colors.push(leafTint.r * shade, leafTint.g * shade, leafTint.b * shade);
      }
    }
    for (let j = 0; j < sections.length - 1; j++) for (let s = 0; s < 2; s++) {
      const i = start + j * 3 + s;
      this.indices.push(i, i + 1, i + 3, i + 1, i + 4, i + 3);
    }
  }

  mesh(material, name) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

export function withDispose(object, material) {
  object.userData.dispose = () => {
    object.traverse(child => child.geometry?.dispose());
    material.dispose();
  };
  return object;
}

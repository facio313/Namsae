import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSceneryQuality } from '../src/scenery-quality.js';

test('light scenery retains entire painted leaves and restores the full geometry and shadows', () => {
  const root = new THREE.Group(), material = new THREE.MeshBasicMaterial();
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), material, 1);
  crown.name = 'scenery-crown';
  const location = new THREE.Matrix4().makeTranslation(8, 3, -5);
  crown.setMatrixAt(0, location);
  const original = crown.geometry, seasonal = new THREE.BufferGeometry();
  // Four two-triangle leaves, each with its own vertices and seasonal colors.
  seasonal.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(72), 3));
  seasonal.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(72), 3));
  const cover = new THREE.Mesh(seasonal, material); cover.name = 'outer-canopy-leaves';
  const shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(), material); shrub.name = 'scenery-leaf'; shrub.castShadow = true;
  const crop = new THREE.Mesh(new THREE.SphereGeometry(), material); crop.name = 'tomato foliage';
  const cropGeometry = crop.geometry;
  root.add(crown, cover, shrub, crop);
  const quality = createSceneryQuality(root);

  quality.setLight(true);
  assert.ok(crown.geometry.attributes.position.count < original.attributes.position.count);
  const after = new THREE.Matrix4(); crown.getMatrixAt(0, after);
  assert.deepEqual(after.elements, location.elements);
  assert.deepEqual(Array.from(seasonal.index.array), [0, 1, 2, 3, 4, 5, 18, 19, 20, 21, 22, 23]);
  assert.equal(shrub.castShadow, false);
  assert.equal(crop.geometry, cropGeometry);
  const color = seasonal.attributes.color;
  color.setX(18, .625);
  quality.setLight(false);
  assert.equal(crown.geometry, original);
  assert.equal(seasonal.index, null);
  assert.equal(seasonal.attributes.color.getX(18), .625);
  assert.equal(shrub.castShadow, true);

  quality.setLight(true);
  quality.dispose();
  assert.equal(crown.geometry, original);
  assert.equal(seasonal.index, null);
  root.children.forEach(mesh => { mesh.geometry.dispose(); if (mesh.isInstancedMesh) mesh.dispose(); });
  material.dispose();
});

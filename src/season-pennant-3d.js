import { Group } from 'three';
import { Form, makeMaterial, point } from './model-form.js';
import { HOME, cottageFloor } from './world-terrain.js';

const TAU = Math.PI * 2;
const railPaint = { meadow: '#62776a', coast: '#577f80', highland: '#77735f' };
const hookXs = [-.615, -.205, .205, .615];
const brass = '#ac8f59';
const deepBrass = '#796640';

function line(form, a, b, width, color, sides = 6) {
  form.stem(a, b, width, width, color, sides);
}

function pegRail(form, regionId) {
  const plate = railPaint[regionId];
  form.box(point(0, 0, 0), point(1.63, .112, .057), '#876947', undefined, true);
  form.box(point(0, .039, .030), point(1.65, .034, .033), '#b1966f');
  form.box(point(0, -.015, .029), point(1.56, .041, .014), plate);
  for (const side of [-1, 1]) {
    const x = side * .747;
    form.rock(point(x, .003, .043), point(.019, .019, .010), deepBrass, true);
    line(form, point(x - .007, .007, .052), point(x + .006, -.001, .052), .002, '#c3ad7f', 4);
  }
  for (const x of hookXs) {
    form.stem(point(x, -.010, .032), point(x, -.010, .069), .024, .016, brass, 9);
    line(form, point(x, -.010, .064), point(x, -.031, .089), .009, deepBrass);
    line(form, point(x, -.031, .089), point(x, -.019, .106), .009, brass);
  }
}

function radialOutline(segments, radius) {
  return Array.from({ length: segments }, (_, i) => {
    const angle = Math.PI / 2 + i * TAU / segments;
    const r = radius(angle, i);
    return [r * Math.cos(angle), r * Math.sin(angle)];
  });
}

const blossom = radialOutline(50, angle => .123 + .026 * Math.cos(5 * (angle - Math.PI / 2)));
const sun = radialOutline(36, (_, i) => [.147, .147, .107][i % 3]);
const autumnLeaf = [
  [0, .157], [-.040, .096], [-.069, .120], [-.075, .068], [-.122, .083],
  [-.104, .025], [-.151, .032], [-.121, -.012], [-.140, -.024],
  [-.082, -.067], [-.072, -.084], [-.018, -.095], [.020, -.143],
  [.048, -.108], [.065, -.075], [.113, -.056], [.098, -.046], [.138, -.012],
  [.106, -.006], [.142, .047], [.100, .049], [.113, .096], [.065, .080], [.047, .126],
];
const ice = [[0, .162], [-.097, .088], [-.133, .020], [-.089, -.089],
  [0, -.153], [.095, -.090], [.134, .021], [.097, .086]];

const seals = [
  { outline: blossom, color: '#dc938e', light: '#e7aaa0' },
  { outline: sun, color: '#d9a34e', light: '#e9bf6c' },
  { outline: autumnLeaf, color: '#b86242', light: '#cb7854' },
  { outline: ice, color: '#6b9eac', light: '#87acbb' },
];

function enamelSeal(form, x, season) {
  const y = -.203;
  const { outline, color, light } = seals[season];
  const pos = ([px, py], scale, z) => point(x + px * scale, y + py * scale, z);
  // A thick cut wood blank, a narrow brass lip and slightly domed enamel.
  const layers = [[.96, .055], [1, .068], [.99, .087], [.89, .097]];
  const edge = ['#805d40', '#b18a58', '#d1ae72'];
  for (let i = 0; i < outline.length; i++) {
    const src = outline[i], next = outline[(i + 1) % outline.length];
    for (let ring = 1; ring < layers.length; ring++) {
      const a = pos(src, ...layers[ring - 1]), b = pos(next, ...layers[ring - 1]);
      const d = pos(src, ...layers[ring]), e = pos(next, ...layers[ring]);
      form.triangle(a, b, e, edge[ring - 1]);
      form.triangle(a, e, d, edge[ring - 1]);
    }
    form.triangle(point(x, y, .109), pos(src, .89, .097), pos(next, .89, .097),
      src[0] + src[1] < -.05 ? color : light);
  }

  const top = Math.max(...outline.map(p => p[1]));
  // Cord passes behind the wood with a small ferrule at its front eyelet.
  line(form, point(x - .020, y + top - .013, .070), point(x, -.026, .080), .006, '#987b55');
  line(form, point(x, -.026, .080), point(x + .019, y + top - .013, .083), .006, '#c2a478');
  form.rock(point(x, y + top - .020, .100), point(.010, .010, .006), brass);

  const front = (dx, dy) => point(x + dx, y + dy, .114);
  if (season === 0) {
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + i * TAU / 5;
      form.oval(front(Math.cos(a) * .044, Math.sin(a) * .044), point(.021, .039, .007),
        '#f4d4ba', [0, 0, a - Math.PI / 2]);
    }
    form.oval(point(x, y, .124), point(.024, .024, .009), '#c59b4f');
  } else if (season === 1) {
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      line(form, front(Math.cos(a) * .053, Math.sin(a) * .053),
        front(Math.cos(a) * .080, Math.sin(a) * .080), .005, '#9f733d', 5);
    }
    form.oval(front(0, 0), point(.048, .048, .012), '#937447');
    form.oval(point(x - .003, y + .002, .121), point(.035, .035, .009), '#e9c16c');
  } else if (season === 2) {
    const vein = '#e7ae7d';
    line(form, front(.022, -.098), front(-.004, .101), .006, vein);
    for (const side of [-1, 1]) {
      line(form, front(.012, -.032), front(side * .089, .027), .005, vein);
      line(form, front(.003, .013), front(side * .060, .068), .004, vein);
    }
  } else {
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 2 + i * TAU / 6, dx = Math.cos(a), dy = Math.sin(a);
      line(form, front(0, 0), front(dx * .094, dy * .094), .006, '#e4eddc');
      for (const sign of [-1, 1]) {
        line(form, front(dx * .055, dy * .055),
          front(dx * .069 + sign * dy * .022, dy * .069 - sign * dx * .022), .004, '#d2e6de');
      }
    }
  }
}

export function createSeasonPennant(gardenLayer) {
  const root = new Group(), material = makeMaterial();
  root.name = 'Cottage seasonal seal rail';
  // A 40 cm band between the front window lintel and eaves, across from the seed cabinet.
  const yaw = .32, x = .82, z = 1.826;
  root.position.set(HOME[0] + Math.cos(yaw) * x + Math.sin(yaw) * z,
    cottageFloor('meadow') + 2.495, HOME[1] - Math.sin(yaw) * x + Math.cos(yaw) * z);
  root.rotation.y = yaw;
  gardenLayer.add(root);

  let mesh = null, lastMask = -1, lastRegion = '', disposed = false;
  function sync(mask, regionId) {
    if (disposed || !Object.hasOwn(railPaint, regionId)) return;
    root.position.y=cottageFloor(regionId)+2.495;
    const bits = Number.isInteger(mask) ? mask & 15 : 0;
    if (bits === lastMask && regionId === lastRegion) return;
    const form = new Form();
    pegRail(form, regionId);
    for (let season = 0; season < 4; season++) {
      if (bits & (1 << season)) enamelSeal(form, hookXs[season], season);
    }
    if (mesh) { mesh.removeFromParent(); mesh.geometry.dispose(); }
    mesh = form.mesh(material, 'Timber rail and earned seasonal seals');
    root.add(mesh);
    lastMask = bits; lastRegion = regionId;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    root.removeFromParent();
    mesh?.geometry.dispose();
    material.dispose();
  }
  return { sync, dispose };
}

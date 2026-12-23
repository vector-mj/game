// The helmets, plates and backpacks: how they look lying about, in the backpack and on a soldier.
import * as THREE from '../../vendor/three.js';
import { box, rod, strap, mold, paint, lodMesh, BLACK, STEEL, IRON, PARK, DARK, OLIVE, TAN, RUBBER, CANVAS, POLY, LEATHER, GLASS, WOODS, RED } from './gunkit.js';
import { OBJECTS, objectShapes, curvedSlab, cord, disc, text } from './objects.js';

const { sin, cos, PI, min, max, acos, sign, abs } = Math, V = THREE.Vector3;
const pow = (x, e) => sign(x) * abs(x) ** e, clamp = (x, a, b) => min(b, max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const WEB = paint(CANVAS, 0x3d3f2c), THREAD = paint(CANVAS, 0xb4ac88), EDGE = paint(CANVAS, 0x24261c), FOAM = paint(RUBBER, 0x1a1a1a),
  SAGE = paint(POLY, 0x8b8f7c), COVER = paint(WOODS, 0x66704a), HARD = paint(PARK, 0x3a3f36), TILE = paint(PARK, 0x565d66), STRIPE = paint(PARK, 0xd2a22c),
  VISOR = paint(GLASS, 0x3a6488), COYOTE = paint(CANVAS, 0x8a7750), RANGER = paint(CANVAS, 0x565c3c), RUCK = paint(WOODS, 0x5c6644), ROLL = paint(CANVAS, 0x6a5a48);

// ---------- small things ----------
// a row of stitches along points: the thread shows only close up
function stitch(pts, m = THREAD, step = 0.008) {
  return mold(lod => {
    const pos = [], nor = [], g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal;
    const q = new THREE.Quaternion(), mat = new THREE.Matrix4(), X = new V(1, 0, 0), v = new V();
    if (!lod) for (let i = 0; i + 1 < pts.length; i++) {
      const a = new V(...pts[i]), b = new V(...pts[i + 1]), len = a.distanceTo(b), dir = b.clone().sub(a).divideScalar(len);
      q.setFromUnitVectors(X, dir);
      for (let at = step / 2; at < len; at += step) {
        mat.compose(a.clone().addScaledVector(dir, at), q, new V(step * 0.6, 0.0014, 0.0014));
        for (let k = 0; k < p.count; k++) { pos.push(...v.fromBufferAttribute(p, k).applyMatrix4(mat).toArray()); nor.push(...v.fromBufferAttribute(n, k).applyQuaternion(q).toArray()); }
      }
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return out;
  }, m);
}
// a side-release buckle facing +z, or turned to face the sides
const buckle = (x, y, z, k = 1, m = DARK) => [box(0.026 * k, 0.02 * k, 0.008 * k, x, y, z, m, { b: 0.002 }), box(0.018 * k, 0.012 * k, 0.012 * k, x, y - 0.012 * k, z, m, { b: 0.002 }),
  box(0.012 * k, 0.003 * k, 0.002, x, y + 0.002 * k, z + 0.005 * k, FOAM, { b: 0 }), [-1, 1].map(s => box(0.003 * k, 0.014 * k, 0.012 * k, x + s * 0.012 * k, y, z, m, { b: 0.001 }))];
// any surface given as a function of two numbers from 0 to 1, lit smoothly
function surface(nu, nv, at, m) {
  return mold(lod => {
    const a = lod ? Math.ceil(nu / (lod + 1)) : nu, b = lod ? Math.ceil(nv / (lod + 1)) : nv, pos = [], idx = [];
    for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) pos.push(...at(i / a, j / b));
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const p = j * (a + 1) + i, q = p + a + 1; idx.push(p, q, p + 1, q, q + 1, p + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }, m);
}

// ---------- helmets, built round the head of a standing soldier ----------
// a shell: half sizes, how low its edge comes all round (t from the front), and a flare at the rim
function shell({ cy = 1.79, rx, ry, rz, edge, flare = 0 }) {
  const at = (t, v, grow = 0) => {
    const f = acos(clamp(pow((edge(t) - cy) / ry, 1 / 0.85), -1, 1)) * v, out = (1 + flare * v ** 6) * sin(f) ** 0.8;
    return [(rx + grow) * sin(t) * out, cy + (ry + grow) * pow(cos(f), 0.85), (rz + grow) * cos(t) * out];
  };
  return {
    at, rim: (r, m, v = 1, grow = 0.001) => cord(Array.from({ length: 41 }, (_, i) => at(i / 40 * PI * 2, v, grow)), r * 2, r * 2, m),
    skin: m => [surface(48, 16, (u, v) => at(u * PI * 2, v), m), surface(48, 16, (u, v) => at(-u * PI * 2, v, -0.006), FOAM)],
  };
}
// the chin straps: down past each ear to a cup, with a buckle on one side
const chin = () => [[-1, 1].map(k => [strap([[0.092 * k, 1.83, 0.045], [0.093 * k, 1.72, 0.045], [0.06 * k, 1.668, 0.085], [0.018 * k, 1.652, 0.1]], 0.012, 0.004, WEB),
  strap([[0.092 * k, 1.825, -0.04], [0.092 * k, 1.73, -0.005], [0.093 * k, 1.718, 0.038]], 0.01, 0.004, WEB)]),
  box(0.044, 0.016, 0.012, 0, 1.651, 0.103, FOAM, { b: 0.005 }), buckle(0.082, 1.69, 0.072, 0.7)];

const around = (from, to, f) => Array.from({ length: 9 }, (_, i) => f(lerp(from, to, i / 8)));
function bump() { // a thin high-cut shell with slots to let the heat out, and a dial at the back
  const S = shell({ rx: 0.097, ry: 0.102, rz: 0.114, edge: t => cos(t) > 0.5 ? 1.832 : cos(t) > -0.5 ? 1.813 : 1.795 });
  return [S.skin(SAGE), S.rim(0.004, FOAM),
    [-1, 1].map(k => [[0.34, 0.5], [0.78, 0.62], [2.45, 0.62]].map(([t, v]) => cord(around(v - 0.2, v + 0.16, w => S.at(k * t, w, 0.001)), 0.011, 0.004, BLACK))),
    cord(around(-0.75, 0.75, w => S.at(w > 0 ? 0 : PI, abs(w), 0.002)), 0.022, 0.006, SAGE), // the ridge
    [-1, 1].map(k => [box(0.007, 0.018, 0.05, k * 0.096, 1.829, 0, DARK, { b: 0.002 }), disc(0.004, 1.836, 0.004, STEEL, { x: k * 0.098, z: 0.016 })]),
    disc(0.017, 1.792, 0.012, BLACK, { z: -0.112 }), [-1, 1].map(k => cord([[0.09 * k, 1.815, -0.055], [0.058 * k, 1.8, -0.098], [0.008 * k, 1.794, -0.115]], 0.009, 0.009, DARK)),
    chin()];
}
function combat() { // the full helmet in a cloth cover, over the ears, with a band and a mount at the front
  const S = shell({ rx: 0.104, ry: 0.112, rz: 0.122, flare: 0.075, edge: t => cos(t) > 0.55 ? 1.812 : cos(t) > -0.1 ? lerp(1.748, 1.812, max(0, cos(t)) / 0.55) : 1.74 });
  const seam = t0 => around(0, 0.96, v => S.at(t0, v, 0.0016));
  return [S.skin(COVER), S.rim(0.0055, EDGE), S.rim(0.009, WEB, 0.66),
    [0, PI / 2, PI, -PI / 2].map(t => stitch(seam(t))), stitch(around(0, PI * 2, t => S.at(t, 0.9, 0.0018))),
    around(-2.6, 2.6, t => box(0.006, 0.03, 0.006, ...S.at(t, 0.66, 0.008), EDGE, { b: 0.001 })), // loops on the band
    box(0.044, 0.048, 0.012, 0, 1.853, 0.12, BLACK, { a: -0.5, b: 0.004 }), box(0.022, 0.026, 0.008, 0, 1.854, 0.128, IRON, { a: -0.5, b: 0.002 }),
    [-1, 1].map(k => [disc(0.005, 1.85, 0.004, STEEL, { x: k * 0.017, z: 0.124 }), box(0.007, 0.022, 0.085, k * 0.106, 1.815, -0.006, DARK, { b: 0.003 }), [-0.035, 0.02].map(z => rod(0.004, k * 0.104, k * 0.112, STEEL, { y: 1.815, z, axis: 'x' }))]),
    box(0.05, 0.03, 0.006, -0.045, 1.868, -0.102, TAN, { a: 0.55, b: 0.001 }), chin()];
}
function assault() { // a deep hard shell with a face visor, ear shields, a neck guard and side rails
  const S = shell({ rx: 0.113, ry: 0.122, rz: 0.13, edge: t => cos(t) > 0.45 ? 1.818 : cos(t) > -0.35 ? 1.728 : 1.712 });
  const glass = (u, v, r = 0) => { const t = (u - 0.5) * 2.5; return [(0.114 + r) * sin(t), lerp(1.83, 1.672 + 0.03 * (t / 1.25) ** 2, v), (0.137 + r) * cos(t) + 0.008 * sin(v * PI)]; };
  const edge = v => Array.from({ length: 17 }, (_, i) => glass(i / 16, v, 0.002));
  return [S.skin(HARD), S.rim(0.006, FOAM),
    surface(32, 10, (u, v) => glass(u, v), VISOR), surface(32, 10, (u, v) => glass(1 - u, v, -0.004), VISOR),
    cord(edge(0), 0.011, 0.011, BLACK), cord(edge(1), 0.011, 0.011, BLACK), [0, 1].map(u => cord([0, 0.5, 1].map(v => glass(u, v, 0.002)), 0.011, 0.011, BLACK)),
    [-1, 1].map(k => [
      disc(0.016, 1.806, 0.016, IRON, { x: k * 0.11, z: 0.05 }), rod(0.009, k * 0.1, k * 0.128, STEEL, { y: 1.814, z: 0.05, axis: 'x' }), // the visor's hinge
      rod(0.036, k * 0.096, k * 0.122, HARD, { y: 1.758, z: -0.008, axis: 'x' }), rod(0.022, k * 0.12, k * 0.128, FOAM, { y: 1.758, z: -0.008, axis: 'x' }),
      box(0.01, 0.022, 0.11, k * 0.116, 1.815, -0.02, DARK, { b: 0.003 }), [-0.06, -0.035, -0.01, 0.015].map(z => box(0.012, 0.01, 0.012, k * 0.119, 1.815, z, BLACK, { b: 0.001 })),
    ]),
    surface(20, 5, (u, v) => { const t = PI + (u - 0.5) * 1.9; return [(0.103 + 0.006 * v) * sin(t), lerp(1.718, 1.668, v), (0.12 + 0.008 * v) * cos(t)]; }, HARD), // neck guard
    cord(around(-0.9, 0.9, t => [0.1 * sin(PI + t), 1.69, 0.126 * cos(PI + t)]), 0.008, 0.004, BLACK),
    cord(around(-1.15, 1.15, w => S.at(w > 0 ? 0 : PI, abs(w) * 0.7, 0.002)), 0.03, 0.006, STRIPE),
    box(0.03, 0.02, 0.012, 0, 1.892, 0.075, BLACK, { a: -0.8, b: 0.003 }), text('III', 0.014, [0, 1.846, 0.1275], STRIPE),
    chin()];
}

// ---------- plates, seen from the front, bottom edge on y = 0 ----------
const SHAPES = [null,
  [[-0.112, 0], [0.112, 0], [0.125, 0.014], [0.125, 0.286], [0.112, 0.3], [-0.112, 0.3], [-0.125, 0.286], [-0.125, 0.014]], // square
  [[-0.112, 0], [0.112, 0], [0.128, 0.016], [0.128, 0.215], [0.07, 0.31], [-0.07, 0.31], [-0.128, 0.215], [-0.128, 0.016]], // shoulders cut
  [[-0.1, 0], [0.1, 0], [0.108, 0.07], [0.135, 0.09], [0.135, 0.16], [0.11, 0.19], [0.062, 0.3], [0.035, 0.315], [-0.035, 0.315], [-0.062, 0.3], [-0.11, 0.19], [-0.135, 0.16], [-0.135, 0.09], [-0.108, 0.07]], // waist and deep cuts
];
const inset = (s, k) => s.map(([x, y]) => [x * k, 0.155 + (y - 0.155) * k]);
const BEND = [0, 0.7, 1.1, 1.6];
const bend = (lv, x, z) => z - x * x * BEND[lv];
const along = (lv, pts, z) => pts.flatMap(([x, y], i) => { // a line on the face, following its curve
  const [x2, y2] = pts[(i + 1) % pts.length];
  return [0, 1, 2, 3].map(j => { const t = j / 4, px = lerp(x, x2, t); return [px, lerp(y, y2, t), bend(lv, px, z)]; });
});
const loop = (lv, pts, z) => { const l = along(lv, pts, z); return [...l, l[0]]; };
const slab = (lv, pts, d, z, m, bevel) => curvedSlab(pts, d, BEND[lv], z, m, bevel);
const line = (lv, x0, x1, y, z) => Array.from({ length: 7 }, (_, i) => { const x = lerp(x0, x1, i / 6); return [x, y, bend(lv, x, z)]; });
function steel() { // a flat-pressed steel plate, painted, scratched and riveted
  const S = SHAPES[1];
  return [slab(1, S, 0.01, 0, OLIVE, 0.004), cord(loop(1, S, 0), 0.012, 0.014, FOAM), slab(1, inset(S, 0.8), 0.004, 0.0065, OLIVE, 0.0025),
    [0.075, 0.225].map(y => cord(line(1, -0.075, 0.075, y, 0.0115), 0.012, 0.005, HARD)),
    [-1, 1].flatMap(k => [0.035, 0.265].map(y => disc(0.008, y - 0.004, 0.008, STEEL, { x: k * 0.095, z: bend(1, 0.095, 0.007) }))),
    text('I', 0.05, [0, 0.155, 0.0122], STRIPE), text('LEVEL', 0.012, [0, 0.11, 0.0122], THREAD),
    [-1, 1].map(k => strap([[k * 0.07, 0.29, 0], [k * 0.07, 0.325, -0.006], [k * 0.07, 0.3, -0.016]], 0.034, 0.005, WEB))];
}
function composite() { // shoulders cut away, sewn into a cloth sleeve with rows of webbing
  const S = SHAPES[2];
  return [slab(2, S, 0.022, 0, COYOTE, 0.008), cord(loop(2, S, 0.001), 0.009, 0.02, EDGE),
    stitch(loop(2, inset(S, 0.91), 0.0196)), stitch(loop(2, inset(S, 0.87), 0.0196)),
    [0.05, 0.092, 0.134].map(y => [slab(2, [[-0.102, y], [0.102, y], [0.102, y + 0.028], [-0.102, y + 0.028]], 0.004, 0.0215, WEB, 0.001),
      stitch(line(2, -0.098, 0.098, y + 0.005, 0.0242)), stitch(line(2, -0.098, 0.098, y + 0.023, 0.0242)),
      [-0.068, -0.034, 0, 0.034, 0.068].map(x => box(0.004, 0.03, 0.003, x, y + 0.014, bend(2, x, 0.025), EDGE, { b: 0 }))]),
    slab(2, [[-0.04, 0.185], [0.04, 0.185], [0.04, 0.235], [-0.04, 0.235]], 0.003, 0.021, RANGER, 0.001), stitch(loop(2, [[-0.035, 0.19], [0.035, 0.19], [0.035, 0.23], [-0.035, 0.23]], 0.0235)),
    text('II', 0.028, [0, 0.21, 0.0232], THREAD),
    [-1, 1].map(k => [strap([[k * 0.052, 0.3, 0.008], [k * 0.056, 0.34, -0.004], [k * 0.058, 0.33, -0.024]], 0.036, 0.007, WEB), buckle(k * 0.053, 0.298, 0.018, 1.2),
      strap([[k * 0.122, 0.09, -0.006], [k * 0.15, 0.09, -0.03], [k * 0.146, 0.09, -0.06]], 0.006, 0.05, WEB)])];
}
function ceramic() { // thick, curved two ways, with a face of tiles and a bright rim
  const S = SHAPES[3], tiles = [];
  for (let row = 0; row < 9; row++) for (let col = -4; col <= 4; col++) {
    const x = col * 0.028 + (row % 2) * 0.014, y = 0.028 + row * 0.0245, wide = y < 0.175 ? 0.095 : lerp(0.095, 0.03, (y - 0.175) / 0.11);
    if (abs(x) < wide && !(y > 0.1 && y < 0.17 && abs(x) < 0.05)) tiles.push(rod(0.0135, bend(3, x, 0.018), bend(3, x, 0.027), TILE, { x, y }));
  }
  return [slab(3, S, 0.028, 0, DARK, 0.009), cord(loop(3, inset(S, 0.94), 0.023), 0.006, 0.006, STRIPE), cord(loop(3, S, -0.008), 0.012, 0.014, FOAM), tiles,
    slab(3, [[-0.05, 0.103], [0.05, 0.103], [0.05, 0.167], [-0.05, 0.167]], 0.006, 0.026, HARD, 0.002), text('III', 0.032, [0, 0.142, 0.0315], STRIPE), text('CERAMIC', 0.009, [0, 0.113, 0.0315], THREAD),
    [-1, 1].map(k => [strap([[k * 0.036, 0.308, 0.006], [k * 0.04, 0.345, -0.006], [k * 0.042, 0.335, -0.028]], 0.028, 0.008, EDGE), buckle(k * 0.037, 0.302, 0.02, 1.1),
      strap([[k * 0.132, 0.12, -0.012], [k * 0.16, 0.12, -0.04], [k * 0.154, 0.12, -0.075]], 0.008, 0.06, EDGE), buckle(k * 0.122, 0.135, bend(3, 0.122, 0.022), 1),
      disc(0.006, 0.02, 0.008, STEEL, { x: k * 0.082, z: bend(3, 0.082, 0.017) })])];
}

// ---------- backpacks: the side against the back is at z = 0, the pockets face +z, the bottom is on y = 0 ----------
// a stuffed bag: a box with all its edges rounded, a little fuller in the middle
function bag(w, h, d, x, y, z, m, e = 0.35) {
  return surface(40, 22, (u, v) => {
    const a = u * PI * 2, b = (0.5 - v) * PI, full = 1 + 0.05 * cos(b) ** 2 * sin(a * 3 + y * 40) ** 2;
    return [x + w / 2 * pow(cos(b), e) * pow(sin(a), e), y + h / 2 * pow(sin(b), e), z + d / 2 * pow(cos(b), e) * pow(cos(a), e) * full];
  }, m);
}
// a zip across the front of a pocket, with its pull
const zip = (w, y, z, x = 0) => {
  const pts = [[x - w / 2, y - 0.022, z - 0.012], [x - w * 0.36, y, z], [x + w * 0.36, y, z], [x + w / 2, y - 0.022, z - 0.012]];
  return [cord(pts, 0.008, 0.008, BLACK), stitch(pts.map(([a, b, c]) => [a, b + 0.009, c - 0.001])), box(0.006, 0.028, 0.004, x + w * 0.3, y - 0.016, z + 0.004, STEEL, { b: 0.001 }), box(0.01, 0.014, 0.006, x + w * 0.3, y - 0.033, z + 0.004, WEB)];
};
// a strap drawn tight down the front, buckled
const binder = (x, y0, y1, z, m = WEB, w = 0.024) => [strap([[x, y0, z - 0.02], [x, y0 + 0.03, z], [x, y1 - 0.03, z], [x, y1, z - 0.025]], w, 0.005, m), buckle(x, lerp(y0, y1, 0.62), z + 0.005, w / 0.024),
  stitch([[x - w * 0.32, y0 + 0.03, z + 0.003], [x - w * 0.32, y0 + 0.09, z + 0.003]]), stitch([[x + w * 0.32, y0 + 0.03, z + 0.003], [x + w * 0.32, y0 + 0.09, z + 0.003]])];
const molle = (w, y, z, rows) => Array.from({ length: rows }, (_, i) => [box(w, 0.018, 0.005, 0, y + i * 0.036, z, WEB, { b: 0.001 }), [-1, -1 / 3, 1 / 3, 1].map(k => box(0.004, 0.02, 0.006, k * w * 0.46, y + i * 0.036, z + 0.001, EDGE, { b: 0 }))]);
const handle = (y, z) => cord([[-0.04, y - 0.01, z], [-0.028, y + 0.028, z], [0.028, y + 0.028, z], [0.04, y - 0.01, z]], 0.018, 0.009, WEB);
// the padded straps and pad that lie against the back
const rest = (w, h) => [bag(w * 0.82, h * 0.8, 0.022, 0, h * 0.5, 0.008, EDGE), [-1, 1].map(k => strap([[k * w * 0.2, h * 0.93, 0], [k * w * 0.34, h * 0.7, -0.03], [k * w * 0.4, h * 0.35, -0.028], [k * w * 0.36, h * 0.08, 0]], 0.042, 0.016, WEB))];
function daypack() { // small and soft: one pocket, one zip each
  return [bag(0.22, 0.29, 0.096, 0, 0.145, 0.05, COYOTE, 0.5), bag(0.17, 0.14, 0.04, 0, 0.09, 0.105, COYOTE, 0.45),
    zip(0.15, 0.135, 0.127), zip(0.18, 0.24, 0.1), handle(0.285, 0.035),
    box(0.15, 0.016, 0.004, 0, 0.19, 0.098, WEB), stitch([[-0.072, 0.196, 0.101], [0.072, 0.196, 0.101]]),
    box(0.04, 0.026, 0.004, 0, 0.07, 0.126, RED), text('I', 0.016, [0, 0.07, 0.129], THREAD),
    stitch([[-0.07, 0.035, 0.125], [0.07, 0.035, 0.125]]), rest(0.22, 0.29)];
}
function patrol() { // two pockets, sides for bottles, webbing and straps to draw it tight
  return [bag(0.29, 0.4, 0.14, 0, 0.2, 0.072, RANGER, 0.34), bag(0.21, 0.16, 0.06, 0, 0.11, 0.16, RANGER, 0.34), bag(0.2, 0.09, 0.04, 0, 0.29, 0.148, RANGER, 0.4),
    [-1, 1].map(k => [bag(0.07, 0.19, 0.1, k * 0.17, 0.11, 0.07, COYOTE, 0.45), cord([[k * 0.208, 0.2, 0.03], [k * 0.212, 0.21, 0.07], [k * 0.208, 0.2, 0.11]], 0.012, 0.012, EDGE),
      strap([[k * 0.15, 0.27, 0.02], [k * 0.158, 0.27, 0.08], [k * 0.13, 0.27, 0.14]], 0.005, 0.022, WEB), buckle(k * 0.135, 0.272, 0.146, 0.8), binder(k * 0.078, 0.21, 0.385, 0.146)]),
    zip(0.19, 0.172, 0.186), zip(0.16, 0.318, 0.171), zip(0.23, 0.372, 0.13), molle(0.18, 0.05, 0.193, 3), handle(0.395, 0.04),
    text('II', 0.022, [0, 0.29, 0.171], THREAD), stitch([[-0.11, 0.015, 0.11], [0.11, 0.015, 0.11]]), rest(0.29, 0.4)];
}
function ruck() { // a tall frame pack: a lid on two straps, a bed roll, pockets all round and a belt
  return [bag(0.34, 0.45, 0.18, 0, 0.245, 0.095, RUCK, 0.32), bag(0.35, 0.1, 0.21, 0, 0.475, 0.105, RUCK, 0.45), bag(0.24, 0.19, 0.08, 0, 0.14, 0.21, RUCK, 0.34),
    [-1, 1].map(k => [bag(0.09, 0.22, 0.12, k * 0.205, 0.15, 0.085, RUCK, 0.38), bag(0.096, 0.05, 0.126, k * 0.206, 0.262, 0.085, RANGER, 0.45), buckle(k * 0.206, 0.245, 0.154, 0.9),
      bag(0.07, 0.11, 0.09, k * 0.196, 0.35, 0.08, COYOTE, 0.4), binder(k * 0.135, 0.22, 0.5, 0.213, LEATHER, 0.028),
      rod(0.008, 0.01, 0.55, STEEL, { x: k * 0.13, z: -0.012, axis: 'y' }), bag(0.09, 0.07, 0.04, k * 0.19, 0.04, 0.02, EDGE, 0.45)]),
    rod(0.008, -0.13, 0.13, STEEL, { y: 0.55, z: -0.012, axis: 'x' }),
    rod(0.062, -0.19, 0.19, ROLL, { y: 0.585, z: 0.085, axis: 'x' }), [-0.19, 0.19].map(x => [rod(0.05, x - 0.008 * sign(x), x + 0.006 * sign(x), EDGE, { y: 0.585, z: 0.085, axis: 'x' }), rod(0.026, x, x + 0.01 * sign(x), ROLL, { y: 0.585, z: 0.085, axis: 'x' })]),
    [-0.11, 0.11].map(x => [cord(Array.from({ length: 17 }, (_, i) => { const t = i / 16 * PI * 2; return [x, 0.585 + 0.066 * sin(t), 0.085 + 0.066 * cos(t)]; }), 0.022, 0.006, LEATHER), buckle(x, 0.59, 0.155, 1, IRON)]),
    zip(0.2, 0.2, 0.249), zip(0.24, 0.485, 0.21), molle(0.2, 0.065, 0.255, 3), handle(0.53, 0.0),
    text('III', 0.028, [0, 0.4, 0.188], THREAD), stitch([[-0.15, 0.44, 0.195], [0.15, 0.44, 0.195]]), stitch([[-0.13, 0.03, 0.18], [0.13, 0.03, 0.18]]), rest(0.34, 0.47)];
}
// shoulder straps as they go over a soldier, in the pack's own frame: -z is forward through the body
const BACK = -0.135; // how far behind the middle of the body a pack sits
const harness = (y0, top) => () => [-1, 1].map(k => {
  const at = (x, y, z) => [-x * k, y - y0, BACK - z]; // body coordinates
  const pts = [at(0.085, y0 + top - 0.03, -0.14), at(0.105, 1.545, -0.105), at(0.115, 1.585, -0.02), at(0.11, 1.545, 0.09), at(0.12, 1.43, 0.163), at(0.15, 1.3, 0.14), at(0.17, 1.2, 0.06), at(0.13, y0 + 0.05, -0.135)];
  return [strap(pts, 0.042, 0.012, WEB), buckle(...at(0.121, 1.4, 0.172), 1)];
});

// ---------- one list of all, with where each is worn ----------
const lift = (parts, y) => [parts].flat(9).map(({ paint: m, make }) => ({ paint: m, make: lod => make(lod).map(([p, n, e]) => [new V(p.x, p.y - y, p.z), n, e]) }));
const HELMETS = [null, [bump, 1.645], [combat, 1.645], [assault, 1.645]], PLATES = [null, steel, composite, ceramic], PACKS = [null, [daypack, 1.17, 0.27], [patrol, 1.11, 0.37], [ruck, 1.08, 0.44]];
for (const lv of [1, 2, 3]) {
  OBJECTS['helmet' + lv] = () => lift(HELMETS[lv][0](), HELMETS[lv][1]);
  OBJECTS['plate' + lv] = PLATES[lv];
  OBJECTS['pack' + lv] = PACKS[lv][0];
  OBJECTS['harness' + lv] = harness(PACKS[lv][1], PACKS[lv][2]);
}
OBJECTS.plate = OBJECTS.plate2; // the one in your hand as it goes in

// Puts on a soldier what is worn. at: bone heights when standing. Returns the meshes, each a child of its bone
export const PACK_DEPTH = [0, 0.11, 0.17, 0.23];
export function dressGear(head, chest, helmet, plates, pack) {
  const out = [], put = (bone, name, at, turn = 0) => {
    const m = lodMesh(objectShapes(name));
    m.position.copy(at); m.rotation.y = turn; bone.add(m); out.push(m);
  };
  if (helmet) put(head.bone, 'helmet' + helmet, new V(0, HELMETS[helmet][1] - head.y, 0.002));
  const [front, back] = [...plates].sort((a, b) => b - a);
  if (front) put(chest.bone, 'plate' + front, new V(0, 1.135 - chest.y, [0, 0.172, 0.164, 0.158][front]));
  if (back) put(chest.bone, 'plate' + back, new V(0, 1.16 - chest.y, [0, -0.162, -0.152, -0.146][back]), PI);
  if (pack) for (const name of ['pack', 'harness']) put(chest.bone, name + pack, new V(0, PACKS[pack][1] - chest.y, BACK - (back ? 0.03 : 0)), PI);
  return out;
}

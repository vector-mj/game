// Everything that is carried, thrown, put down or found, built from the same parts as the guns: our own designs.
// Each stands on y = 0, facing +z, in metres.
import * as THREE from '../../vendor/three.js';
import { prism, lathe, rod, screw, strap, mold, box, rect, paint, levels, lodMesh, BLACK, STEEL, WORN, BRASS, COPPER, PARK, DARK, OLIVE, BONE, TAN, RUBBER, CANVAS, POLY, BEECH, WALNUT, GLASS, RED, LEATHER, IRON, CHECKED, WOODS, SAND } from './gunkit.js';
import { fit, BAND } from './gunart.js';

const YELLOW = paint(PARK, 0xd2a22c), WHITE = paint(PARK, 0xd8d6cc), GREEN = paint(PARK, 0x2f8a55), BLUE = paint(CANVAS, 0x3a6a92), NAVY = paint(CANVAS, 0x2c5272),
  CASE = paint(CANVAS, 0xb23a2e), SMOKE = paint(PARK, 0x9a9e92), PALE = paint(PARK, 0xc9ccc6), NOTE = paint(CANVAS, 0x9dbd8e), INK = paint(CANVAS, 0x35603e), AMBER = paint(BONE, 0xffb830),
  ORANGE = paint(POLY, 0xd8601c), CERAMIC = paint(PARK, 0x5d666e), WOODLID = paint(BEECH, 0x6a4c28), KHAKI = paint(PARK, 0x565f40);
const TAU = Math.PI * 2;

// ---------- printing: a small block lettering of our own, flat on a face or bent round a can ----------
const GLYPH = { A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', H: '101101111101101', I: '111010010010111', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', X: '101101010101101', Y: '101101010010010',
  0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', $: '011110010011110', ' ': '000000000000000' };
// h: letter height. on: [x, y, z] of its middle. face: 'z' front, 'y' lying on top. r: bent round an upright can of that radius
export function text(str, h, [x, y, z], ink, { face = 'z', r = 0 } = {}) {
  const u = h / 5, w = (str.length * 4 - 1) * u;
  return mold(lod => {
    const pos = [], nor = [];
    const at = (a, b) => {
      if (r) { const t = a / r; return [[x + r * Math.sin(t), y + b, z + r * Math.cos(t)], [Math.sin(t), 0, Math.cos(t)]]; }
      return face === 'y' ? [[x + a, y, z - b], [0, 1, 0]] : [[x + a, y + b, z], [0, 0, 1]];
    };
    const quad = (a0, a1, b0, b1) => { for (const [a, b] of [[a0, b0], [a1, b0], [a1, b1], [a0, b0], [a1, b1], [a0, b1]]) { const [p, n] = at(a, b); pos.push(...p); nor.push(...n); } };
    [...str].forEach((c, i) => { for (let row = 0; row < 5; row++) for (let col = 0; col < 3; col++) if (GLYPH[c][row * 3 + col] === '1') { const a = -w / 2 + (i * 4 + col) * u, b = h / 2 - row * u; quad(a, a + u, b - u, b); } });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return g;
  }, ink);
}

// ---------- shared pieces ----------
const up = (pts, m, { x = 0, y = 0, z = 0, sides } = {}) => lathe(pts.map(([r, h]) => [h, r]), m, { x, y, z, axis: 'y', sides }); // points [radius, height]
export const disc = (r, y, h, m, at = {}) => up([[0, y], [r - h * 0.2, y], [r, y + h * 0.2], [r, y + h * 0.8], [r - h * 0.2, y + h], [0, y + h]], m, at);
const hoop = (R, t, m, x, y, z, { flat = false, turn = 0, n = 22 } = {}) => mold(lod => { const g = new THREE.TorusGeometry(R, t, lod || n < 16 ? 4 : 8, lod ? 8 : n); if (flat) g.rotateX(Math.PI / 2); return g.rotateY(turn).translate(x, y, z); }, m);
// a flat cord through points: handles that run across, which a ribbon cannot
export const cord = (pts, w, t, m) => mold(lod => {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(curve, lod ? 8 : 20, 1, lod ? 4 : 8), p = g.attributes.position, at = new THREE.Vector3(), v = new THREE.Vector3();
  const rings = lod ? 8 : 20, round = lod ? 4 : 8;
  for (let i = 0; i <= rings; i++) { curve.getPointAt(i / rings, at); for (let j = 0; j <= round; j++) { const k = i * (round + 1) + j; v.fromBufferAttribute(p, k).sub(at); p.setXYZ(k, at.x + v.x * t / 2, at.y + v.y * t / 2, at.z + v.z * w / 2); } }
  g.computeVertexNormals();
  return g;
}, m);
const bent = (geo, k, lift = 0) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + lift - p.getX(i) ** 2 * k); geo.computeVertexNormals(); return geo; };
// a slab cut to an outline seen from the front, curved round; points [x, y]
export const curvedSlab = (pts, d, k, lift, m, bevel = 0.004) => mold(lod => {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p)));
  let g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: !lod, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1 }).translate(0, 0, -d / 2);
  // cut finer across, so the faces bend with it
  g = split(g.index ? g.toNonIndexed() : g, lod ? 0.09 : 0.045);
  return bent(g, k, lift);
}, m);
function split(g, most) {
  const p = g.attributes.position, out = [], V = THREE.Vector3;
  const cut = (a, b, c, depth) => {
    const e = [[a, b, c], [b, c, a], [c, a, b]].map(t => ({ t, w: Math.abs(t[0].x - t[1].x) })).sort((q, r) => r.w - q.w)[0];
    if (e.w <= most || depth > 6) return out.push(a, b, c);
    const [s, t, o] = e.t, mid = s.clone().add(t).multiplyScalar(0.5);
    cut(s, mid, o, depth + 1); cut(mid, t, o, depth + 1);
  };
  for (let i = 0; i < p.count; i += 3) cut(...[0, 1, 2].map(k => new V().fromBufferAttribute(p, i + k)), 0);
  return new THREE.BufferGeometry().setFromPoints(out);
}

// the fuse on top of a grenade: a collar, the striker, a spoon down its back and a pin with its ring
const fuse = (y, r, reach, drop, m = PARK) => [disc(r * 1.15, y, 0.008, m), disc(r * 0.8, y + 0.008, 0.016, STEEL), box(r * 1.5, 0.012, r * 1.6, 0, y + 0.028, 0, m, { b: 0.003 }),
  strap([[0, y + 0.033, 0.006], [0, y + 0.036, -r * 0.9], [0, y + 0.024, -reach], [0, y - drop * 0.45, -reach - 0.003], [0, y - drop, -reach + 0.001]], 0.014, 0.0028, STEEL),
  rod(0.002, -r * 1.3, r * 1.3, STEEL, { y: y + 0.026, z: -0.001, axis: 'x' }), hoop(0.015, 0.0022, BRASS, -r * 1.3 - 0.011, y + 0.022, 0.004, { turn: 0.5 })];
// a can-shaped grenade: its body, rolled rims and a label band
const can = (r, h, m) => up([[0, 0], [r - 0.003, 0], [r, 0.004], [r + 0.0016, 0.006], [r + 0.0016, 0.012], [r, 0.014], [r, h - 0.014], [r + 0.0016, h - 0.012], [r + 0.0016, h - 0.006], [r, h - 0.004], [r - 0.003, h], [0, h]], m, { sides: 24 });
const sleeve = (r, y0, y1, m) => up([[r, y0], [r + 0.0008, y0], [r + 0.0008, y1], [r, y1]], m, { sides: 24 });

function frag() {
  const R = 0.034, H = 0.04;
  const egg = lod => { // an egg cut into squares by deep grooves
    const g = new THREE.SphereGeometry(1, [48, 12, 6][lod], [36, 9, 5][lod]), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const t = Math.atan2(v.x, v.z), f = Math.acos(THREE.MathUtils.clamp(v.y, -1, 1));
      const cut = lod ? 0 : Math.max(Math.pow(Math.abs(Math.cos(t * 4)), 24), Math.pow(Math.abs(Math.cos(f * 6)), 24) ) * Math.min(1, Math.sin(f) * 2.2);
      const k = 1 - 0.09 * cut;
      p.setXYZ(i, v.x * R * k, H + v.y * H * (1 - 0.04 * cut), v.z * R * k);
    }
    g.computeVertexNormals();
    return g;
  };
  return [mold(egg, OLIVE), up([[0.0342, H - 0.004], [0.0348, H - 0.0032], [0.0348, H + 0.0032], [0.0342, H + 0.004]], YELLOW, { sides: 32 }), fuse(2 * H - 0.004, 0.012, 0.037, 0.05)];
}
function smoke() {
  const r = 0.031, h = 0.11;
  return [can(r, h, SMOKE), sleeve(r, 0.078, 0.094, GREEN), sleeve(r, 0.03, 0.062, WHITE), text('SMOKE', 0.012, [0, 0.046, 0], BLACK, { r: r + 0.0012 }), text('FM4', 0.008, [0, 0.022, 0], BLACK, { r: r + 0.0005 }),
    [0, 1, 2, 3].map(i => disc(0.004, h, 0.0015, BLACK, { x: Math.cos(i * TAU / 4 + 0.8) * 0.021, z: Math.sin(i * TAU / 4 + 0.8) * 0.021 })), fuse(h, 0.012, 0.035, 0.075)];
}
function stun() {
  const r = 0.028, holes = [];
  for (let k = 0; k < 6; k++) for (let j = 0; j < 3; j++) {
    const a = k / 6 * TAU + TAU / 12, y = 0.034 + j * 0.022, d = r * 0.866;
    holes.push(mold(lod => new THREE.CircleGeometry(0.0072, lod ? 6 : 14).translate(0, 0, d + 0.0006).rotateY(a).translate(0, y, 0), BLACK),
      hoop(0.0074, 0.0011, WORN, Math.sin(a) * (d + 0.0004), y, Math.cos(a) * (d + 0.0004), { turn: a, n: 12 }));
  }
  const cap = (y, h) => [up([[0, y], [0.033, y], [0.035, y + 0.003], [0.035, y + h - 0.003], [0.033, y + h], [0, y + h]], PARK, { sides: 6 }), up([[0.0352, y + h / 2 - 0.0025], [0.0352, y + h / 2 + 0.0025]], YELLOW, { sides: 6 })];
  return [up([[r, 0.014], [r, 0.096]], IRON, { sides: 6 }), holes, cap(0, 0.018), cap(0.094, 0.018), fuse(0.112, 0.012, 0.037, 0.08)];
}
function flash() {
  const r = 0.024, h = 0.108;
  return [can(r, h, PALE), up([[0, -0.001], [0.028, -0.001], [0.029, 0.002], [0.029, 0.016], [0.026, 0.019], [r, 0.019]], DARK, { sides: 8 }), up([[r, h - 0.019], [0.026, h - 0.019], [0.029, h - 0.016], [0.029, h - 0.002], [0.026, h + 0.001], [0, h + 0.001]], DARK, { sides: 8 }),
    sleeve(r, 0.066, 0.076, BLACK), text('FLASH', 0.01, [0, 0.046, 0], BLACK, { r: r + 0.0005 }), text('7B', 0.008, [0, 0.03, 0], BLACK, { r: r + 0.0005 }), fuse(h, 0.011, 0.031, 0.075)];
}
function fire() {
  const r = 0.035, h = 0.096;
  return [can(r, h, RED), sleeve(r, 0.016, 0.028, YELLOW), sleeve(r, 0.07, 0.082, YELLOW), [...Array(14)].map((_, i) => { const a = i / 14 * TAU; return mold(() => new THREE.PlaneGeometry(0.005, 0.015).rotateZ(0.7).translate(0, 0.076, r + 0.0013).rotateY(a), BLACK); }),
    mold(() => new THREE.CircleGeometry(0.012, 3, Math.PI / 2).scale(1, 1.3, 1).translate(0, 0.052, r + 0.001), YELLOW), text('TH', 0.01, [0, 0.036, 0], WHITE, { r: r + 0.0005 }),
    disc(0.02, h, 0.01, STEEL), fuse(h + 0.008, 0.012, 0.042, 0.072)];
}
function mine() { // a curved charge on scissor legs, sights on top, its wire to a clicker
  const W = 0.19, shell = (s, z0, z1) => curvedSlab([[-W * s, 0.1], [W * s, 0.1], [W * s, 0.1 + 0.155 * s], [-W * s, 0.1 + 0.155 * s]], z1 - z0, 1.5, (z0 + z1) / 2, OLIVE, 0.008);
  const leg = x => [-1, 1].map(s => [box(0.008, 0.125, 0.012, x, 0.056, s * 0.028 - x * x * 1.5, PARK, { a: s * -0.5 }), box(0.012, 0.006, 0.022, x, 0.003, s * 0.058 - x * x * 1.5, PARK)]);
  return [shell(1, -0.022, 0.022),
    curvedSlab([[-0.172, 0.118], [0.172, 0.118], [0.172, 0.237], [-0.172, 0.237]], 0.005, 1.5, 0.026, KHAKI, 0.002),
    curvedSlab([[-0.12, 0.2], [0.12, 0.2], [0.12, 0.222], [-0.12, 0.222]], 0.003, 1.5, 0.032, YELLOW, 0.001),
    [-0.09, -0.03, 0.03, 0.09].map(x => screw(0.13, 0.026 - x * x * 1.5, 0, 0.001)),
    frontText(), leg(-0.13), leg(0.13),
    box(0.05, 0.02, 0.03, 0, 0.268, -0.002, PARK, { b: 0.004 }), box(0.012, 0.012, 0.022, -0.014, 0.283, -0.002, BLACK), box(0.012, 0.012, 0.022, 0.014, 0.283, -0.002, BLACK),
    [-0.11, 0.11].map(x => up([[0, 0.255], [0.011, 0.255], [0.011, 0.275], [0.007, 0.28], [0, 0.28]], BRASS, { x, z: -x * x * 1.5 })),
    strap([[0.11, 0.278, -0.018], [0.17, 0.2, -0.09], [0.14, 0.02, -0.13], [0.2, 0.008, -0.08], [0.24, 0.012, 0.01]], 0.006, 0.005, BLACK),
    box(0.05, 0.028, 0.085, 0.245, 0.016, 0.055, DARK, { b: 0.01, k: 2 }), box(0.042, 0.008, 0.06, 0.245, 0.036, 0.06, RED, { a: -0.18 })];
}
const frontText = () => [text('FRONT', 0.028, [0, 0.17, 0.0335], YELLOW), text('STAND CLEAR', 0.012, [0, 0.142, 0.0325], YELLOW)];
function beacon() { // a six-sided case on three feet, a mast with its rings and an amber lamp
  return [up([[0, 0.04], [0.13, 0.04], [0.15, 0.06], [0.15, 0.13], [0.11, 0.17], [0, 0.17]], KHAKI, { sides: 6 }),
    up([[0.152, 0.075], [0.153, 0.079], [0.153, 0.089], [0.152, 0.093]], YELLOW, { sides: 6 }),
    [0, 1, 2].map(k => { const a = k / 3 * TAU, c = Math.cos(a), s = Math.sin(a); return [strap([[c * 0.11, 0.085, s * 0.11], [c * 0.21, 0.07, s * 0.21], [c * 0.25, 0.012, s * 0.25]], 0.03, 0.014, PARK), disc(0.03, 0, 0.014, RUBBER, { x: c * 0.25, z: s * 0.25 }), disc(0.012, 0.075, 0.03, STEEL, { x: c * 0.12, z: s * 0.12 })]; }),
    box(0.11, 0.07, 0.016, 0, 0.11, 0.128, DARK, { b: 0.004 }), text('SOS', 0.022, [0, 0.116, 0.1375], AMBER), [-0.03, 0, 0.03].map(x => disc(0.006, 0.17, 0.008, x ? STEEL : RED, { x, z: 0.07 })),
    disc(0.045, 0.17, 0.024, PARK), rod(0.012, 0.19, 0.46, STEEL, { axis: 'y' }), [0.29, 0.36].map(y => [hoop(0.055, 0.006, BRASS, 0, y, 0, { flat: true }), [0, 1, 2].map(k => rod(0.003, -0.055, 0.055, STEEL, { y, axis: k ? 'x' : 'z' }))]),
    rod(0.0035, 0.17, 0.42, BLACK, { x: -0.08, z: -0.04, axis: 'y' }), disc(0.008, 0.42, 0.016, RED, { x: -0.08, z: -0.04 }),
    disc(0.038, 0.45, 0.02, PARK), mold(lod => new THREE.SphereGeometry(0.038, lod ? 8 : 18, lod ? 5 : 10).scale(1, 1.15, 1).translate(0, 0.5, 0), AMBER),
    [0, 1, 2, 3].map(k => rod(0.003, 0.47, 0.548, PARK, { x: Math.cos(k * TAU / 4 + 0.78) * 0.041, z: Math.sin(k * TAU / 4 + 0.78) * 0.041, axis: 'y' })), hoop(0.041, 0.004, PARK, 0, 0.546, 0, { flat: true })];
}
// a round of rifle ammunition, standing (or lying along z)
const cartridge = (x, y, z, s = 1, lying = false) => {
  const l = (pts, m) => lathe(pts.map(([t, r]) => [t * s, r * s]), m, { x, y, z, axis: lying ? 'z' : 'y', sides: 8 });
  return [l([[0, 0], [0, 0.0062], [0.003, 0.0062], [0.004, 0.0052], [0.006, 0.0062], [0.038, 0.0058], [0.044, 0.0042], [0.05, 0.0042]], BRASS), l([[0.05, 0.004], [0.058, 0.0034], [0.066, 0.0014], [0.068, 0]], COPPER)];
};
function ammobox() { // an open wooden chest of rounds, iron at its corners
  const W = 0.52, H = 0.2, D = 0.28;
  const plank = (y, h) => [box(W, h - 0.004, 0.022, 0, y, D / 2 - 0.011, BEECH, { b: 0.003 }), box(W, h - 0.004, 0.022, 0, y, -D / 2 + 0.011, BEECH, { b: 0.003 }), [-1, 1].map(k => box(0.022, h - 0.004, D - 0.044, k * (W / 2 - 0.011), y, 0, BEECH, { b: 0.003 }))];
  return [box(W - 0.04, 0.02, D - 0.04, 0, 0.03, 0, BEECH), [0.04, 0.1, 0.16].map(y => plank(y + 0.01, 0.06)),
    [-1, 1].flatMap(sx => [-1, 1].map(sz => box(0.04, H + 0.012, 0.04, sx * (W / 2 - 0.014), H / 2 + 0.006, sz * (D / 2 - 0.014), PARK, { b: 0.006 }))),
    [-1, 1].flatMap(sx => [0.02, H - 0.01].map(y => screw(y, D / 2 - 0.012, 2 * (sx * 0.246), 0.006))),
    text('AMMO', 0.05, [-0.06, 0.105, D / 2 + 0.0008], WHITE), [0.1, 0.13, 0.16].map(x => box(0.012, 0.07, 0.0015, x, 0.105, D / 2 + 0.0005, YELLOW, { b: 0 })),
    box(W - 0.05, 0.11, D - 0.06, 0, 0.095, 0, DARK), [...Array(9)].map((_, i) => [-0.066, 0, 0.066].map(z => cartridge(-0.19 + i * 0.047, 0.14 + (i % 3) * 0.002, z, 1.3))),
    // the lid, swung back on its hinges
    prism([[-D / 2 - 0.012, H], [-D / 2 + 0.01, H + 0.006], [-D / 2 - 0.085, H + 0.25], [-D / 2 - 0.108, H + 0.245]], W, WOODLID, { b: 0.006 }),
    [-0.17, 0.17].map(x => [prism([[-D / 2 + 0.014, H + 0.004], [-D / 2 - 0.08, H + 0.254], [-D / 2 - 0.092, H + 0.25], [-D / 2 + 0.002, H]], 0.03, PARK, { x }), rod(0.009, x - 0.03, x + 0.03, STEEL, { y: H, z: -D / 2, axis: 'x' })]),
    [-1, 1].map(s => [box(0.012, 0.03, 0.11, s * (W / 2 + 0.014), 0.13, 0, CANVAS), [-0.055, 0.055].map(z => box(0.014, 0.045, 0.022, s * (W / 2 + 0.006), 0.135, z, PARK))])];
}
function ammo() { // a steel can with its lid shut, a few rounds beside it
  const W = 0.24, H = 0.14, D = 0.11;
  return [prism(rect(-D / 2, D / 2, 0, H), W, KHAKI, { x: -0.03, b: 0.01, k: 2 }), prism(rect(-D / 2 - 0.004, D / 2 + 0.004, H, H + 0.028), W + 0.008, KHAKI, { x: -0.03, b: 0.009, k: 2 }),
    [-1, 1].map(s => box(W - 0.05, 0.006, 0.004, -0.03, H / 2 + s * 0.045, D / 2 + 0.001, KHAKI)), [-1, 1].map(s => box(0.006, 0.1, 0.004, -0.03 + s * 0.092, H / 2, D / 2 + 0.001, KHAKI)),
    text('AMMO', 0.03, [-0.03, 0.082, D / 2 + 0.0008], YELLOW), text('60', 0.022, [-0.03, 0.044, D / 2 + 0.0008], YELLOW),
    [-0.11, 0.05].map(x => rod(0.005, x - 0.015, x + 0.015, STEEL, { y: H + 0.001, z: -D / 2 - 0.004, axis: 'x' })),
    box(0.02, 0.045, 0.012, W / 2 - 0.022, H - 0.004, 0, STEEL, { b: 0.003 }), box(0.014, 0.03, 0.06, W / 2 - 0.024, H - 0.028, 0, PARK),
    cord([[-0.1, H + 0.028, 0], [-0.085, H + 0.046, 0], [-0.03, H + 0.05, 0], [0.025, H + 0.046, 0], [0.04, H + 0.028, 0]], 0.022, 0.009, PARK),
    cartridge(0.125, 0, 0.04, 1.3), cartridge(0.15, 0, 0.012, 1.3), cartridge(0.12, 0.009, -0.03, 1.3, true)];
}
// a small carton of one kind of round, its band telling which
const rounds = kind => () => {
  const BANDED = paint(PARK, BAND[kind]);
  return [box(0.11, 0.05, 0.07, 0, 0.025, 0, TAN, { b: 0.004 }), box(0.1115, 0.016, 0.0715, 0, 0.028, 0, BANDED, { b: 0.001 }),
    text({ subsonic: 'SUB', piercing: 'AP', burning: 'FIRE' }[kind], 0.012, [0, 0.0122, 0.0353], BLACK),
    [-0.036, -0.012, 0.012, 0.036].map((x, i) => [cartridge(x, 0.036 + (i % 2) * 0.004, -0.008, 1.05), up([[0.0038, 0.099 + (i % 2) * 0.004], [0.0022, 0.1045 + (i % 2) * 0.004], [0, 0.1085 + (i % 2) * 0.004]], BANDED, { x, z: -0.008 })]),
    cartridge(-0.02, 0.008, 0.052, 1.05, true)];
};
function repair() { // a blue tool roll with a wrench, pliers and a spare strip of plate
  return [box(0.3, 0.15, 0.1, 0, 0.075, 0, BLUE, { b: 0.025, k: 2 }), box(0.308, 0.055, 0.108, 0, 0.145, 0, NAVY, { b: 0.016, k: 2 }),
    [-0.095, 0.095].map(x => [box(0.028, 0.176, 0.114, x, 0.088, 0, CANVAS, { b: 0.012 }), box(0.036, 0.024, 0.008, x, 0.12, 0.059, BLACK, { b: 0.002 })]),
    box(0.11, 0.06, 0.012, 0, 0.055, 0.052, NAVY, { b: 0.006 }), rod(0.0025, -0.055, 0.055, STEEL, { y: 0.087, z: 0.058, axis: 'x' }),
    // the wrench, tucked in slantwise
    mold(lod => new THREE.BoxGeometry(0.018, 0.115, 0.008).rotateZ(0.65).translate(0.004, 0.066, 0.064), STEEL),
    mold(lod => new THREE.TorusGeometry(0.018, 0.0075, lod ? 4 : 8, lod ? 8 : 18, 4.6).rotateZ(2.95).translate(-0.038, 0.12, 0.064), STEEL),
    hoop(0.012, 0.005, STEEL, 0.041, 0.018, 0.064),
    prism([[-0.03, 0.172], [0.03, 0.172], [0.022, 0.19], [-0.022, 0.19]], 0.13, CERAMIC, { x: 0.02, b: 0.004 }), [-0.02, 0.06].map(x => disc(0.005, 0.19, 0.003, BRASS, { x })),
    cord([[-0.05, 0.17, -0.02], [-0.04, 0.212, -0.02], [0, 0.22, -0.02], [0.04, 0.212, -0.02], [0.05, 0.17, -0.02]], 0.022, 0.012, BLACK)];
}
function med() { // a zipped red case with a carry handle
  const W = 0.26, H = 0.17, D = 0.09;
  return [box(W, H, D / 2 - 0.004, 0, H / 2, D / 4 + 0.002, CASE, { b: 0.02, k: 3 }), box(W, H, D / 2 - 0.004, 0, H / 2, -D / 4 - 0.002, CASE, { b: 0.02, k: 3 }),
    box(W - 0.008, H - 0.008, 0.012, 0, H / 2, 0, BLACK, { b: 0.004 }), [...Array(18)].map((_, i) => box(0.006, 0.004, 0.014, -0.11 + i * 0.013, H - 0.003, 0, STEEL, { b: 0 })),
    box(0.01, 0.026, 0.004, 0.09, H - 0.012, D / 2 - 0.004, STEEL), hoop(0.006, 0.0018, STEEL, 0.09, H - 0.028, D / 2 - 0.002),
    cord([[-0.05, H - 0.004, 0.004], [-0.042, H + 0.03, 0.004], [0, H + 0.038, 0.004], [0.042, H + 0.03, 0.004], [0.05, H - 0.004, 0.004]], 0.022, 0.013, BLACK),
    mold(lod => new THREE.CircleGeometry(0.05, lod ? 10 : 32).translate(0, H / 2, D / 2 + 0.0008), WHITE), box(0.02, 0.066, 0.003, 0, H / 2, D / 2 + 0.002, GREEN, { b: 0.0008 }), box(0.066, 0.02, 0.003, 0, H / 2, D / 2 + 0.0022, GREEN, { b: 0.0008 }),
    [-0.092, 0.092].map(x => [box(0.018, H - 0.03, 0.004, x, H / 2, D / 2 + 0.001, BONE, { b: 0.001 }), box(0.022, 0.016, 0.008, x, H - 0.04, D / 2 + 0.002, BLACK)]),
    text('MED', 0.018, [0, 0.022, D / 2 + 0.0008], WHITE)];
}
function syringe() { // the needle goes toward +z
  return [lathe([[-0.052, 0], [-0.052, 0.012], [-0.044, 0.014], [0.028, 0.014], [0.034, 0.011]], WHITE, { sides: 18 }), lathe([[-0.064, 0], [-0.064, 0.0145], [-0.05, 0.0145], [-0.05, 0.012]], ORANGE, { sides: 18 }),
    lathe([[-0.02, 0.0143], [0.012, 0.0143]], GREEN, { sides: 18 }), box(0.008, 0.002, 0.026, 0, 0.0142, -0.034, RED), lathe([[0.034, 0.011], [0.046, 0.008], [0.048, 0.004]], STEEL), rod(0.0014, 0.046, 0.082, STEEL)];
}
const PLATE = [[-0.115, 0], [0.115, 0], [0.13, 0.015], [0.13, 0.2], [0.075, 0.3], [-0.075, 0.3], [-0.13, 0.2], [-0.13, 0.015]];
function plate() { // a curved ceramic plate with cut shoulders, in its cover
  const face = (k, y) => PLATE.map(([x, v]) => [x * k, y + v * k]);
  return [curvedSlab(PLATE, 0.018, 0.9, 0, DARK, 0.006), curvedSlab(face(0.84, 0.025), 0.004, 0.9, 0.0135, CERAMIC, 0.002),
    curvedSlab([[-0.075, 0.085], [0.075, 0.085], [0.075, 0.13], [-0.075, 0.13]], 0.002, 0.9, 0.0172, YELLOW, 0.0008), text('TYPE 4', 0.022, [0, 0.107, 0.0196], BLACK), text('THIS SIDE OUT', 0.01, [0, 0.062, 0.0182], BONE),
    [-0.06, 0.06].map(x => disc(0.005, 0.255, 0.008, STEEL, { x, z: 0.012 - x * x * 0.9 }))];
}
const goggles = lens => () => { // two tubes on one body, a head strap, their glass tinted
  const GLASSY = paint(GLASS, lens), tube = x => [lathe([[-0.02, 0], [-0.02, 0.026], [0.03, 0.026], [0.033, 0.03], [0.055, 0.031], [0.058, 0.029], [0.082, 0.029], [0.084, 0.027], [0.084, 0.022]], BLACK, { x, y: 0.036, sides: 24 }),
    lathe([[0.082, 0.022], [0.086, 0.012], [0.087, 0]], GLASSY, { x, y: 0.036, sides: 24 }), [0.039, 0.044, 0.049].map(z => lathe([[z, 0.031], [z + 0.0015, 0.033], [z + 0.003, 0.031]], RUBBER, { x, y: 0.036, sides: 24 })),
    lathe([[-0.055, 0], [-0.055, 0.016], [-0.044, 0.02], [-0.02, 0.018]], RUBBER, { x, y: 0.036 })];
  return [tube(-0.035), tube(0.035), box(0.11, 0.046, 0.05, 0, 0.04, 0.004, KHAKI, { b: 0.012, k: 2 }), box(0.03, 0.02, 0.07, 0, 0.07, 0.012, PARK, { b: 0.005 }), disc(0.01, 0.078, 0.012, STEEL, { x: 0, z: 0 }),
    rod(0.008, 0.055, 0.075, PARK, { y: 0.05, z: 0.005, axis: 'x' }), rod(0.011, -0.075, -0.06, PARK, { y: 0.04, z: 0.005, axis: 'x' }), screw(0.04, 0.012, 0.113, 0.004),
    [-1, 1].map(s => strap([[s * 0.056, 0.036, -0.005], [s * 0.086, 0.03, -0.05], [s * 0.07, 0.018, -0.12], [s * 0.01, 0.012, -0.145]], 0.008, 0.022, CANVAS))];
};
function cash() { // three banded bundles of notes
  return [[-0.012, 0, -0.008, 0.12], [0.014, 0.024, 0.004, -0.14], [-0.002, 0.048, 0, 0.28]].map(([x, y, z, a]) => {
    const at = (geo, m, dy) => mold(() => geo().translate(0, dy, 0).rotateY(a).translate(x, y, z), m);
    const B = (w, h, d, m, dy, dx = 0, dz = 0) => at(() => new THREE.BoxGeometry(w, h, d).translate(dx, 0, dz), m, dy);
    return [B(0.156, 0.022, 0.07, NOTE, 0.011), [0.005, 0.011, 0.017].map(h => B(0.1564, 0.0012, 0.0704, INK, h)),
      [-1, 1].map(k => [B(0.142, 0.001, 0.004, INK, 0.0224, 0, k * 0.028), B(0.004, 0.001, 0.056, INK, 0.0224, k * 0.069)]),
      at(() => new THREE.CircleGeometry(0.018, 16).rotateX(-Math.PI / 2).translate(-0.042, 0, 0), INK, 0.0226), at(() => new THREE.CircleGeometry(0.015, 16).rotateX(-Math.PI / 2).translate(-0.042, 0, 0), NOTE, 0.0228),
      B(0.03, 0.0236, 0.0716, BONE, 0.0112, 0.012)];
  }).concat([text('$50', 0.018, [0.038, 0.0722, -0.002], INK, { face: 'y' })]);
}
// a suit or a mask rolled up and strapped
const bundle = (cloth, r, l) => () => [lathe([[-l / 2, 0], [-l / 2 + 0.01, r * 0.75], [-l / 2 + 0.03, r], [-0.02, r * 0.95], [0.04, r * 1.04], [l / 2 - 0.03, r * 0.98], [l / 2 - 0.01, r * 0.72], [l / 2, 0]], cloth, { y: r, axis: 'x', sides: 16 }),
  [-1, 1].map(k => [lathe([[-0.012, r * 1.05], [0.012, r * 1.05]], LEATHER, { x: k * l * 0.26, y: r, axis: 'x', sides: 16 }), box(0.03, 0.012, 0.024, k * l * 0.26, 2 * r + 0.004, 0.01, BRASS)]),
  cord([[-l * 0.26, 2 * r, 0], [-l * 0.1, 2 * r + 0.03, 0], [l * 0.1, 2 * r + 0.03, 0], [l * 0.26, 2 * r, 0]], 0.022, 0.008, LEATHER),
  strap([[-l / 2 - 0.004, r * 1.2, 0], [-l / 2 - 0.012, r * 0.6, r * 0.4], [-l / 2 - 0.02, 0.008, r * 0.9]], 0.06, 0.006, cloth)];
// iron over the eight corners of a case
const corners = (W, H, D, s, m) => [-1, 1].flatMap(x => [-1, 1].flatMap(z => [s / 2, H - s / 2].map(y => box(s, s, s, x * (W - s) / 2 + x * 0.004, y, z * (D - s) / 2 + z * 0.004, m, { b: s * 0.2 }))));
const latch = (x, y, z, k = 1) => [box(0.05 * k, 0.07 * k, 0.012 * k, x, y, z, STEEL, { b: 0.003 }), box(0.034 * k, 0.03 * k, 0.016 * k, x, y - 0.012 * k, z + 0.004 * k, PARK, { b: 0.004 }), rod(0.007 * k, x - 0.03 * k, x + 0.03 * k, WORN, { y: y + 0.03 * k, z: z + 0.004, axis: 'x' })];
const handle = (s, x, y) => [strap([[x, y, -0.09], [x + s * 0.035, y - 0.006, -0.07], [x + s * 0.035, y - 0.006, 0.07], [x, y, 0.09]], 0.02, 0.014, BLACK), [-0.09, 0.09].map(z => box(0.014, 0.045, 0.035, x, y, z, PARK))];
function crate() { // the footlocker someone left behind
  const W = 0.62, H = 0.3, D = 0.36, Y = 0.24;
  return [box(W, Y, D, 0, Y / 2, 0, KHAKI, { b: 0.014, k: 2 }), box(W + 0.014, 0.09, D + 0.014, 0, Y + 0.047, 0, OLIVE, { b: 0.022, k: 3 }), box(W - 0.02, 0.012, D - 0.02, 0, Y, 0, BLACK),
    box(W + 0.018, 0.026, D + 0.018, 0, Y + 0.032, 0, YELLOW, { b: 0.002 }), [-0.21, 0.21].map(x => [box(0.05, Y - 0.02, D + 0.01, x, Y / 2, 0, PARK), box(0.05, 0.012, D + 0.026, x, H + 0.04, 0, PARK), latch(x, Y + 0.01, D / 2 + 0.012)]),
    corners(W, Y, D, 0.05, IRON), [-1, 1].map(s => handle(s, s * (W / 2 + 0.006), 0.15)), text('FIELD KIT', 0.034, [0, 0.13, D / 2 + 0.0008], BONE), text('27 B', 0.022, [0, 0.075, D / 2 + 0.0008], BONE),
    text('THIS SIDE UP', 0.016, [0, H + 0.0385, 0.02], BONE, { face: 'y' })];
}
// the same lettering on the far side
const behind = (h, y, z) => { const t = text('SUPPLY', h, [0, y, z], WHITE).make(0), g = new THREE.BufferGeometry(); g.setFromPoints(t.map(v => v[0])); g.computeVertexNormals(); return g.rotateY(Math.PI); };
function airdrop() { // a big case under a red cover, strapped down on skids
  const W = 1.7, D = 1.2;
  return [box(W, 0.95, D, 0, 0.6, 0, paint(PARK, 0x41617a), { b: 0.05, k: 2 }), box(W + 0.12, 0.3, D + 0.12, 0, 1.19, 0, paint(CANVAS, 0xb9342a), { b: 0.09, k: 3 }),
    box(W + 0.135, 0.035, D + 0.135, 0, 1.07, 0, YELLOW, { b: 0.008 }),
    [-0.8, 0.8].flatMap(x => [-0.55, 0.55].map(z => [box(0.14, 0.98, 0.14, x, 0.57, z, IRON, { b: 0.025 }), [0.2, 0.55, 0.9].map(y => screw(y, z, 2 * (x + Math.sign(x) * 0.07), 0.022))])),
    [-0.5, 0.5].map(y => box(W - 0.24, 0.045, 0.03, 0, 0.6 + y * 0.6, D / 2 + 0.004, paint(PARK, 0x4d7090), { b: 0.006 })), [-0.5, 0.5].map(y => box(W - 0.24, 0.045, 0.03, 0, 0.6 + y * 0.6, -D / 2 - 0.004, paint(PARK, 0x4d7090), { b: 0.006 })),
    [-0.42, 0.42].map(x => [box(0.09, 0.012, D + 0.15, x, 1.346, 0, CANVAS), [-1, 1].map(s => [box(0.09, 1.3, 0.012, x, 0.69, s * (D / 2 + 0.066), CANVAS), box(0.13, 0.11, 0.03, x, 0.95, s * (D / 2 + 0.078), STEEL, { b: 0.008 }), box(0.07, 0.05, 0.034, x, 0.95, s * (D / 2 + 0.08), BLACK)])]),
    [-0.6, 0.6].map(x => [box(0.22, 0.09, 1.34, x, 0.045, 0, WALNUT, { b: 0.012 }), box(0.2, 0.05, 0.16, x, 0.115, -0.4, PARK), box(0.2, 0.05, 0.16, x, 0.115, 0.4, PARK)]),
    text('SUPPLY', 0.135, [0, 0.62, D / 2 + 0.003], WHITE), mold(() => behind(0.135, 0.62, D / 2 + 0.003), WHITE),
    [-1, 1].map(s => [-0.7, 0.7].map(x => hoop(0.05, 0.014, STEEL, x, 1.36, s * 0.4)))];
}
function station() { // the buy station's shell, round the block that stands in the world
  const front = 0.3, FRAME = paint(PARK, 0x3c4a40);
  return [box(1.02, 0.14, 0.76, 0, 0.07, 0.01, IRON, { b: 0.025 }), [-1, 1].map(s => [box(0.09, 1.78, 0.09, s * 0.445, 1.02, 0.285, FRAME, { b: 0.02, k: 2 }), box(0.09, 1.78, 0.09, s * 0.445, 1.02, -0.285, FRAME, { b: 0.02, k: 2 }),
    [...Array(6)].map((_, i) => box(0.012, 0.022, 0.36, s * 0.456, 0.45 + i * 0.07, 0, BLACK)), [0.3, 1.0, 1.75].map(y => screw(y, 0.285, s * 0.985, 0.012))]),
    box(1.04, 0.14, 0.78, 0, 1.94, 0.02, FRAME, { b: 0.04, k: 2 }), prism([[0.3, 1.87], [0.56, 1.84], [0.56, 1.865], [0.36, 1.93]], 0.98, YELLOW, { b: 0.006 }), text('BUY', 0.085, [0, 1.94, 0.4108], paint(BONE, 0xf0e8c0)),
    // round the screen
    [1.02, 1.73].map(y => box(0.74, 0.06, 0.09, 0, y, front + 0.045, BLACK, { b: 0.012 })), [-0.345, 0.345].map(x => box(0.055, 0.66, 0.09, x, 1.375, front + 0.045, BLACK, { b: 0.012 })),
    text('SUPPLIES', 0.07, [0, 1.56, 0.3615], BLACK), [1.42, 1.34, 1.26, 1.18].map((y, i) => [box(0.34 - (i % 2) * 0.08, 0.028, 0.004, -0.09 - (i % 2) * 0.04, y, 0.362, DARK), box(0.11, 0.028, 0.004, 0.19, y, 0.362, DARK)]),
    // keys, a slot for notes and the tray under it
    prism([[front, 0.72], [front + 0.13, 0.76], [front + 0.075, 0.96], [front, 0.98]], 0.62, FRAME, { b: 0.012 }),
    [...Array(12)].map((_, i) => box(0.05, 0.016, 0.038, -0.17 + (i % 3) * 0.068, 0.916 - (i / 3 | 0) * 0.042, front + 0.092 + (i / 3 | 0) * 0.011, i === 11 ? GREEN : i === 9 ? RED : BONE, { a: -1.25 })),
    box(0.15, 0.1, 0.03, 0.17, 0.85, front + 0.105, STEEL, { a: -0.27, b: 0.006 }), box(0.11, 0.014, 0.01, 0.17, 0.85, front + 0.123, BLACK, { a: -0.27 }),
    box(0.44, 0.17, 0.05, 0, 0.46, front + 0.02, BLACK, { b: 0.02 }), box(0.46, 0.035, 0.1, 0, 0.365, front + 0.05, STEEL, { b: 0.008 }),
    box(0.58, 0.04, 0.012, 0, 0.64, front + 0.004, YELLOW), text('CASH ONLY', 0.035, [0, 0.245, front + 0.002], BONE),
    rod(0.008, 1.98, 2.3, BLACK, { x: -0.36, z: -0.2, axis: 'y' }), disc(0.028, 2.28, 0.04, AMBER, { x: -0.36, z: -0.2 })];
}
// the parts that go on a gun, as they lie on the ground
const laid = make => () => { const p = make(), box3 = new THREE.Box3(), v = new THREE.Box3();
  for (const q of p) { v.makeEmpty(); for (const t of q.make(0)) v.expandByPoint(t[0]); box3.union(v); }
  const c = box3.getCenter(new THREE.Vector3()), y = box3.min.y;
  return p.map(({ paint, make }) => ({ paint, make: lod => make(lod).map(([a, n, e]) => [a.clone().set(a.x - c.x, a.y - y, a.z - c.z), n, e]) })); };
const O = [0, 0, 0];
const longMag = () => [prism([[-0.018, 0.17], [0.018, 0.17], [0.03, 0.08], [0.052, 0.004], [0.012, -0.006], [-0.008, 0.06]], 0.022, PARK, { b: 0.004 }), [-0.006, 0.006].map(d => prism([[d - 0.003, 0.16], [d + 0.003, 0.16], [d + 0.018, 0.08], [d + 0.03, 0.02], [d + 0.022, 0.018], [d + 0.01, 0.08]], 0.0245, PARK, { b: 0.001 })),
  prism([[0.008, -0.004], [0.056, 0.008], [0.058, -0.006], [0.01, -0.018]], 0.028, DARK, { b: 0.003 }), cartridge(0, 0.172, -0.03, 0.8, true)].flat(9);

export const OBJECTS = {
  frag, smoke, stun, flash, fire, mine, beacon, ammobox, repair, med, plate, syringe, ammo, cash, crate, airdrop, station,
  nv: goggles(0x3fd85e), heat: goggles(0xf08a24),
  suit: bundle(WOODS, 0.075, 0.36), mask: bundle(SAND, 0.045, 0.2),
  att_dot: laid(() => fit.dot(O).parts), att_holo: laid(() => fit.holo(O).parts),
  ...Object.fromEntries([2, 4, 6, 8].map(n => ['att_x' + n, laid(() => fit.scope(O, n, true).parts)])),
  att_silencer: laid(() => fit.silencer(O).parts), att_comp: laid(() => fit.comp(O).parts), att_flashhider: laid(() => fit.flashhider(O).parts),
  att_extmag: laid(longMag), att_quickmag: laid(() => [...longMag(), ...fit.quickmag([0, 0.14, 0.008], false)]), att_drum: laid(() => fit.drum()),
  att_grip: laid(() => fit.grip(0, 0)), att_anglegrip: laid(() => fit.anglegrip(0, 0)), att_stock: laid(() => fit.stock(O)),
  att_subsonic: rounds('subsonic'), att_piercing: rounds('piercing'), att_burning: rounds('burning'),
};

// what glows: small unlit pieces on top of the mesh
const GLOW = { beacon: [0xffc24a, [[0, 0.5, 0.0385]], 0.016], nv: [0x6dff8a, [[-0.035, 0.036, 0.0872], [0.035, 0.036, 0.0872]], 0.008], heat: [0xff9a30, [[-0.035, 0.036, 0.0872], [0.035, 0.036, 0.0872]], 0.008], station: [0xffc24a, [[-0.36, 2.3, -0.171]], 0.016] };
const glows = {};
const made = new Map(); // one shape for each, a fixed few
export const haveObject = (name, sets) => { if (!made.has(name)) made.set(name, sets); };
export function objectShapes(name) {
  if (!made.has(name)) made.set(name, levels([OBJECTS[name]()].flat(9)));
  return made.get(name);
}
export function makeObject(name, shadow = true) {
  const mesh = lodMesh(objectShapes(name));
  mesh.castShadow = shadow;
  if (GLOW[name]) {
    const [color, at, r] = GLOW[name], g = glows[name] ??= { geo: new THREE.CircleGeometry(r, 12), mat: new THREE.MeshBasicMaterial({ color, toneMapped: false }) };
    for (const p of at) { const dot = new THREE.Mesh(g.geo, g.mat); dot.position.set(...p); mesh.add(dot); }
  }
  return mesh;
}

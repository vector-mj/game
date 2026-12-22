// Things you put on: a suit over the body and a mask on the face. All our own shapes, made in code.
// They are skinned to the soldier's skeleton, so they follow every pose.
import * as THREE from '../../vendor/three.js';

export const WEAR = {
  ghillie: { name: 'Ghillie suit', slot: 'suit', hide: 0.45 }, // hide: how near bots must be, as a share of their usual range
  veil: { name: 'Sniper veil', slot: 'suit', hide: 0.65 },
  ghost: { name: 'Ghost mask', slot: 'mask' }, // masks are for looks only
  shade: { name: 'Shade shroud', slot: 'mask' },
  bone: { name: 'Bone half-mask', slot: 'mask' },
};

// How well what a person wears hides them: the share of a bot's range at which it still notices. 1: not at all
export function conceal(a, now, grass) {
  const h = WEAR[a.s.suit]?.hide;
  if (!h || (a.state !== 'ground' && a.state !== 'down') || now - (a.shotT ?? -9) < 3) return 1; // firing gives you away
  if (Math.hypot(a.s.vel.x, a.s.vel.z) > 1) return (1 + h) / 2;
  return (a.crouch || a.prone) && grass ? h * 0.75 : h;
}

// bones by number, as in soldier.js; TAIL and TIP are two more that the drape swings on
const HIPS = 1, SPINE = 2, CHEST = 3, NECK = 4, HEAD = 5, TAIL = 18, TIP = 19;

function random(seed) { return () => (seed = seed * 16807 % 2147483647) / 2147483647; }
function mesh() { // collects triangles, each corner with its own colour and bones
  const pos = [], nor = [], col = [], idx = [], wt = [], c = new THREE.Color(), a = new THREE.Vector3(), b = new THREE.Vector3();
  return {
    tri(p, colour, weights, out) { // weights: per corner [bone, bone, share of the second]; out: which way it faces
      a.fromArray(p[1]).sub(b.fromArray(p[0])); const n = new THREE.Vector3().fromArray(p[2]).sub(b).crossVectors(a, new THREE.Vector3().fromArray(p[2]).sub(b)).normalize();
      if (out && n.dot(out) < 0) n.negate();
      c.set(colour);
      p.forEach((q, i) => { const [m, k, s] = weights[i]; pos.push(...q); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); idx.push(m, k, 0, 0); wt.push(1 - s, s, 0, 0); });
    },
    quad(p, colour, w, out) { this.tri([p[0], p[1], p[2]], colour, [w[0], w[1], w[2]], out); this.tri([p[0], p[2], p[3]], colour, [w[0], w[2], w[3]], out); },
    done() {
      const g = new THREE.BufferGeometry();
      for (const [name, list, n] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['skinWeight', wt, 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
      return g;
    },
  };
}
// a torn strip hanging from p, leaning out along n: a band and a point
function strip(m, r, p, n, w, len, width, colour) {
  const t = new THREE.Vector3(n.z, 0, -n.x).normalize(), d = new THREE.Vector3(n.x * 0.45 + (r() - 0.5) * 0.7, -1, n.z * 0.45 + (r() - 0.5) * 0.7).normalize();
  const at = (along, side) => [p[0] + d.x * len * along + t.x * width * side, p[1] + d.y * len * along, p[2] + d.z * len * along + t.z * width * side];
  const a = at(0, -0.5), b = at(0, 0.5), c = at(0.6, 0.5 * r()), e = at(0.55, -0.6 * r() - 0.1), four = [w, w, w, w];
  m.quad([a, b, c, e], colour, four, n); m.tri([e, c, at(1, (r() - 0.5) * 0.8)], colour, four, n);
}

const LEAVES = [0x4d5a2c, 0x6b6a38, 0x3c4724, 0x7d7044, 0x5a4a30, 0x58672f];
// what a ghillie suit covers: [from, to, bone at the start, bone at the end, radius x, radius z, strips around, rows]
const LIMBS = [
  [[0, 1.55, 0], [0, 1.28, 0], CHEST, CHEST, 0.2, 0.13, 11, 4], [[0, 1.26, 0], [0, 1.02, 0], SPINE, HIPS, 0.17, 0.12, 10, 3], [[0, 1.0, 0], [0, 0.86, 0], HIPS, HIPS, 0.17, 0.12, 9, 2],
  [[0, 1.5, -0.24], [0, 1.28, -0.24], CHEST, CHEST, 0.13, 0.07, 7, 3], // over the pack
  [[0, 1.9, 0], [0, 1.72, -0.01], HEAD, HEAD, 0.12, 0.13, 9, 3],
  ...[1, -1].flatMap(k => {
    const x = 0.2 * k, arm = k > 0 ? 6 : 9, leg = k > 0 ? 12 : 15, lx = 0.1 * k;
    return [[[x, 1.53, 0], [x, 1.24, 0], arm, arm, 0.06, 0.062, 5, 4], [[x, 1.21, 0], [x, 1.02, 0], arm + 1, arm + 1, 0.05, 0.05, 5, 3],
      [[lx, 0.9, 0], [lx, 0.55, 0.01], leg, leg, 0.09, 0.095, 6, 4], [[lx, 0.5, 0.01], [lx, 0.18, 0], leg + 1, leg + 1, 0.065, 0.07, 6, 4]];
  }),
];
function ghillie() {
  const m = mesh(), r = random(11);
  for (const [a, b, b0, b1, rx, rz, around, rows] of LIMBS) for (let j = 0; j < rows; j++) for (let i = 0; i < around; i++) {
    const u = (j + 0.3 * r()) / rows, t = (i + (j % 2) / 2 + 0.3 * r()) / around * Math.PI * 2, n = new THREE.Vector3(Math.sin(t), 0, Math.cos(t));
    if (b0 === HEAD && n.z > 0.5 && j > 0) continue; // the face stays clear
    const p = [a[0] + (b[0] - a[0]) * u + n.x * rx, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u + n.z * rz];
    strip(m, r, p, n, [u < 0.5 ? b0 : b1, u < 0.5 ? b0 : b1, 0], 0.11 + 0.12 * r(), 0.055 + 0.05 * r(), LEAVES[Math.floor(r() * LEAVES.length)]);
  }
  return m.done();
}

const RAGS = [0x3a3f2a, 0x4a452c, 0x2a2e20, 0x57553a, 0x313026, 0x5a4c38];
// the drape, top to bottom: height, half width, half depth, middle (forward), how far round from the back it closes (1: all round), bones
const DRAPE = [
  [1.955, 0.02, 0.03, -0.02, 1, [HEAD, HEAD, 0]], [1.915, 0.125, 0.17, 0.012, 1, [HEAD, HEAD, 0]], [1.865, 0.168, 0.2, 0.025, 1, [HEAD, HEAD, 0]], [1.74, 0.17, 0.19, 0.015, 0.83, [HEAD, HEAD, 0]],
  [1.63, 0.155, 0.17, -0.005, 0.83, [HEAD, NECK, 0.6]], [1.53, 0.29, 0.2, -0.04, 0.73, [CHEST, CHEST, 0]], [1.38, 0.3, 0.27, -0.05, 0.6, [CHEST, CHEST, 0]], [1.2, 0.27, 0.3, -0.04, 0.55, [SPINE, CHEST, 0.3]],
  [1.02, 0.26, 0.27, -0.03, 0.52, [HIPS, SPINE, 0.3]], [0.82, 0.29, 0.28, -0.03, 0.5, [HIPS, TAIL, 0.7]], [0.62, 0.31, 0.29, -0.04, 0.48, [TAIL, TIP, 0.4]], [0.4, 0.33, 0.31, -0.05, 0.47, [TIP, TIP, 0]],
];
const COLS = 14;
function veil(face) { // face: the dark inside the hood, left out when a mask is worn
  const m = mesh(), r = random(29);
  const rows = DRAPE.map(([y, rx, rz, cz, round, w], j) => Array.from({ length: COLS + 1 }, (_, i) => {
    const t = Math.PI + (i / COLS - 0.5) * 2 * Math.PI * round, fold = 1 + (i % 2 ? 0.09 : -0.05) * (j > 1) + (r() - 0.5) * 0.08 * (j > 1);
    const ragged = j === DRAPE.length - 1 ? (r() - 0.3) * 0.16 : j > 1 ? (r() - 0.5) * 0.03 : 0;
    const brow = j === 2 ? 0.045 * Math.max(0, Math.cos(t)) : 0; // the hood hangs over the eyes
    return { p: [Math.sin(t) * rx * fold, y + ragged - brow, cz + Math.cos(t) * rz * fold], w, n: new THREE.Vector3(Math.sin(t), 0, Math.cos(t)) };
  }));
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < COLS; i++) {
    if (j > 7 && r() < 0.09) continue; // holes, low down
    const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i + 1], d = rows[j + 1][i];
    m.quad([a.p, b.p, c.p, d.p], RAGS[Math.floor(r() * RAGS.length)], [a.w, b.w, c.w, d.w], a.n);
  }
  rows.forEach((row, j) => row.forEach((v, i) => { // torn strips at the edges, the brim, the shoulders and the hem
    const edge = (i === 0 || i === COLS) && j > 1, hem = j === rows.length - 1, brim = j === 2 && (Math.abs(i - COLS / 2) > 2), over = j >= 5 && r() < 0.3;
    if (!(edge || hem || brim || over)) return;
    strip(m, r, v.p, v.n, v.w, hem ? 0.1 + 0.2 * r() : brim ? 0.07 : 0.09 + 0.13 * r(), 0.04 + 0.05 * r(), RAGS[Math.floor(r() * RAGS.length)]);
  }));
  if (face) { // nothing to see in there: black, deep under the brim
    const W = [HEAD, HEAD, 0], out = new THREE.Vector3(0, 0, 1), rim = [[-0.085, 1.82, 0.122], [0.085, 1.82, 0.122], [0.112, 1.73, 0.122], [0.085, 1.58, 0.1], [-0.085, 1.58, 0.1], [-0.112, 1.73, 0.122]];
    rim.forEach((p, i) => m.tri([[0, 1.73, 0.142], p, rim[(i + 1) % rim.length]], 0x040404, [W, W, W], out));
  }
  return m.done();
}

// ---------- masks: a shell over the face, painted cell by cell ----------
const within = (x, y, cx, cy, rx, ry, turn = 0) => { const c = Math.cos(turn), s = Math.sin(turn), dx = x - cx, dy = y - cy; return ((dx * c + dy * s) / rx) ** 2 + ((dy * c - dx * s) / ry) ** 2 < 1; };
const PAINT = { // the colour at x (to the wearer's left) and y, or null for nothing there
  ghost(x, y) { // a pale smooth face on black: hollow eyes that run down, no mouth
    const k = Math.abs(x), face = within(x, y, 0, 1.722, 0.076, 0.098);
    if (!face) return 0x070708;
    if (within(k, y, 0.033, 1.748, 0.024, 0.017, 0.35)) return 0x020202;
    if (Math.abs(k - 0.036) < 0.006 && y < 1.74 && y > 1.675 + 0.03 * (x > 0)) return 0x23242a;
    return y > 1.775 || k > 0.062 ? 0x9a9a92 : 0xd9d8ce;
  },
  shade(x, y) { return (Math.round(x * 60) + Math.round(y * 45)) % 3 ? 0x0b0b10 : 0x14141b; }, // a dark weave; the eyes are apart
  bone(x, y) { // the upper half of a face in old bone, cracked, over a bare chin
    const k = Math.abs(x);
    if (y < 1.708 + 0.014 * (k > 0.03) - 0.008 * (k < 0.012) || y > 1.8) return null;
    if (within(k, y, 0.034, 1.747, 0.022, 0.015, 0.2)) return 0x100c0a;
    const crack = (ax, ay, bx, by) => { const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2))); return Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t) < 0.0045; };
    if (crack(0.015, 1.8, 0.03, 1.775) || crack(0.03, 1.775, 0.018, 1.762) || crack(-0.04, 1.73, -0.062, 1.712) || crack(0.03, 1.775, 0.058, 1.772)) return 0x3a2c1e;
    return (Math.round(x * 90) * 7 + Math.round(y * 90) * 3) % 5 ? 0xcdbf9c : 0xb3a47f;
  },
};
const UP = 24, ACROSS = 22;
function mask(kind) {
  const m = mesh(), W = [HEAD, HEAD, 0], paint = PAINT[kind];
  const at = (i, j) => { // the shell: round like the face, narrower at the chin
    const y = 1.625 + 0.18 * j / UP, t = (i / ACROSS - 0.5) * 2.5, chin = Math.min(1, 0.55 + (y - 1.625) * 7);
    return [Math.sin(t) * 0.112 * chin, y, 0.012 + Math.cos(t) * (0.118 + 0.012 * chin)];
  };
  for (let j = 0; j < UP; j++) for (let i = 0; i < ACROSS; i++) {
    const p = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], x = (p[0][0] + p[2][0]) / 2, y = (p[0][1] + p[2][1]) / 2, colour = paint(x, y);
    if (colour !== null) m.quad(p, colour, [W, W, W, W], new THREE.Vector3(x, 0, 0.1));
  }
  if (kind !== 'bone') { // the cloth round the rest of the head and down the neck
    const cloth = kind === 'ghost' ? 0x08080a : 0x0c0c11, ring = (y, r, cz, gap = 1.1) => Array.from({ length: 13 }, (_, i) => { const t = gap + i / 12 * (Math.PI * 2 - 2 * gap); return [Math.sin(t) * r, y, cz + Math.cos(t) * r]; }); // closed round the neck, open at the face
    const rows = [ring(1.57, 0.07, 0, 0), ring(1.645, 0.084, 0.01, 0), ring(1.71, 0.113, 0.012), ring(1.79, 0.11, 0.012), ring(1.855, 0.07, 0.008)];
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < 12; i++) {
      const w = j ? W : [NECK, NECK, 0];
      m.quad([rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]], cloth, [w, w, W, W], new THREE.Vector3(rows[j][i][0], 0, rows[j][i][2]));
    }
  }
  return m.done();
}
function eyes() { // the shade's: two faint slits that no light touches
  const m = mesh(), W = [HEAD, HEAD, 0], out = new THREE.Vector3(0, 0, 1);
  for (const k of [1, -1]) m.quad([[0.018 * k, 1.743, 0.1425], [0.046 * k, 1.752, 0.1385], [0.044 * k, 1.758, 0.1385], [0.02 * k, 1.75, 0.1425]], 0x9fc4bd, [W, W, W, W], out);
  return m.done();
}

const made = {}, CLOTH = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), LIT = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
// what to draw for one thing: a list of [geometry, material]
export function wearParts(name, face = true) {
  if (name === 'veil') return [[made['veil' + face] ??= veil(face), CLOTH]];
  if (name === 'ghillie') return [[made.ghillie ??= ghillie(), CLOTH]];
  const parts = [[made[name] ??= mask(name), CLOTH]];
  if (name === 'shade') parts.push([made.eyes ??= eyes(), LIT]);
  return parts;
}

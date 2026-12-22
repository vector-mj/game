// Things you put on: a suit over the body and a mask on the face. All our own shapes, made in code.
// They are skinned to the soldier's skeleton, so they follow every pose.
import * as THREE from '../../vendor/three.js';
import { builder } from './body.js';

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

const V = THREE.Vector3, { sin, cos, PI, abs, max, min, exp, hypot, round, floor } = Math;
function random(seed) { return () => (seed = seed * 16807 % 2147483647) / 2147483647; }

// ---------- the leaves and rags, painted in code: six columns of one small picture, clear where there is nothing ----------
const STRANDS = 0, LEAVES_ = 1, TWIG = 2, RAG = 3, NET = 4, SOLID = 5, COL = 64, TALL = 256, WIDE = COL * 6;
function atlas() {
  const px = new Uint8Array(WIDE * TALL * 4), r = random(5);
  for (let i = 0; i < px.length; i += 4) px.set([170, 170, 170, 0], i);
  const dot = (c, x, y, light) => { x = round(x); y = round(y); if (x >= 1 && x < COL - 1 && y >= 0 && y < TALL) px.set([light, light, light, 255], (y * WIDE + c * COL + x) * 4); };
  const line = (c, x0, y0, x1, y1, w0, w1, light) => { const n = hypot(x1 - x0, y1 - y0) | 0; for (let i = 0; i <= n; i++) { const t = i / (n || 1), w = w0 + (w1 - w0) * t; for (let d = -w / 2; d <= w / 2; d += 0.7) dot(c, x0 + (x1 - x0) * t + d, y0 + (y1 - y0) * t, light + (d > 0 ? 18 : -12)); } };
  const leaf = (c, x, y, angle, len, light) => { const dx = sin(angle), dy = cos(angle); for (let t = 0; t <= len; t += 0.6) { const w = sin(PI * t / len) * len * 0.24; for (let d = -w; d <= w; d += 0.6) dot(c, x + dx * t + dy * d, y + dy * t - dx * d, abs(d) < 0.7 ? light - 60 : light + (d > 0 ? 20 : -15)); } };
  for (let s = 0; s < 11; s++) { // thin strands of jute and dry grass
    let x = 8 + 48 * r(), y = 0; const len = 110 + 140 * r(), light = 160 + 80 * r() | 0, w = 1.6 + 2 * r();
    while (y < len) { const nx = x + (r() - 0.5) * 9, ny = y + 18; line(STRANDS, x, y, nx, min(ny, len), w * (1 - 0.6 * y / len), w * (1 - 0.6 * ny / len), light); x = nx; y = ny; }
  }
  line(LEAVES_, 32, 0, 32, 190, 2.5, 1, 100);
  for (let i = 0; i < 26; i++) { const y = 4 + i * 8 + 6 * r(), side = i % 2 ? 1 : -1; leaf(LEAVES_, 32 + side * 2, y, side * (0.5 + 0.8 * r()), 20 + 20 * r(), 175 + 75 * r() | 0); }
  let x = 32; // a dry twig with its side shoots
  for (let y = 0; y < 230; y += 22) { const nx = 32 + (r() - 0.5) * 16; line(TWIG, x, y, nx, y + 22, 5 - y / 60, 5 - (y + 22) / 60, 105); const side = r() < 0.5 ? 1 : -1, ex = nx + side * (14 + 14 * r()), ey = y + 20 + 26 * r(); line(TWIG, nx, y + 14, ex, ey, 2.4, 1.2, 120); if (r() < 0.8) leaf(TWIG, ex, ey, side * 0.7, 14 + 8 * r(), 220); x = nx; }
  for (let y = 0; y < TALL; y++) { // a torn strip of cloth: frayed edges, narrowing, a few holes
    const t = y / TALL, half = (25 - 17 * t * t) * (0.85 + 0.15 * sin(y * 0.11) * sin(y * 0.047 + 2));
    for (let i = 0; i < COL; i++) {
      const d = abs(i - 32 - 4 * sin(y * 0.031)), fray = d > half - 6 && r() < (d - half + 6) / 7, hole = t > 0.3 && sin(i * 0.33 + 1) * sin(y * 0.19) * sin((i + y) * 0.07) > 0.62;
      if (d < half && !fray && !hole && !(y > TALL - 40 && r() < (y - TALL + 40) / 40 && i % 5 < 3)) dot(RAG, i, y, 175 + (i % 3 ? 25 : 0) + (y % 3 ? 20 : 0) + 30 * r() | 0);
    }
  }
  for (let y = 0; y < TALL; y++) for (let i = 0; i < COL; i++) {
    const a = (i + y + 1.5 * sin(y * 0.2)) % 13, b = (i - y + 1300 + 1.5 * sin(i * 0.3)) % 13;
    if (a < 2.6 || b < 2.6) dot(NET, i, y, a < 2.6 && b < 2.6 ? 140 : 215 + 40 * r() | 0); // cords and knots
    px.set((v => [v, v, v, 255])(190 + (i % 4 < 2 === y % 4 < 2 ? 35 : 0) + 25 * r() | 0), (y * WIDE + SOLID * COL + i) * 4);
  }
  const t = new THREE.DataTexture(px, WIDE, TALL);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
let leafy = null;
const foliage = () => leafy ??= new THREE.MeshLambertMaterial({ map: atlas(), vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.35 });

function mesh() { // cards: flat pieces with a part of the picture on them, each corner with its own colour and bones
  const pos = [], nor = [], col = [], uv = [], idx = [], idx2 = [], wt = [], c = new THREE.Color(), a = new V(), b = new V(), f = new V();
  return {
    // four corners (top left, top right, bottom right, bottom left), the column, the stretch of it, per corner colour light and [bone, bone, share]; out: which way it faces
    quad(p, column, v0, v1, colour, weights, out, shade = [1, 1, 1, 1], u0 = 0.02, u1 = 0.98) {
      const base = pos.length / 3; c.set(colour);
      f.fromArray(p[2]).sub(a.fromArray(p[0])); b.fromArray(p[1]).sub(a); const front = f.cross(b).dot(out) >= 0;
      const n = a.copy(out); n.y += 0.35; n.normalize();
      p.forEach((q, i) => {
        const [m, k, s] = weights[i]; pos.push(...q); nor.push(n.x, n.y, n.z); col.push(c.r * shade[i], c.g * shade[i], c.b * shade[i]); idx.push(m, k, 0, 0); wt.push(1 - s, s, 0, 0);
        uv.push((column + (i === 1 || i === 2 ? u1 : u0)) / 6, i < 2 ? v0 : v1);
      });
      for (const i of front ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) idx2.push(base + i);
    },
    done() {
      const g = new THREE.BufferGeometry();
      for (const [name, list, n] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uv, 2], ['skinWeight', wt, 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4)); g.setIndex(idx2);
      return g;
    },
  };
}
// something hanging from p: it leans out along n and down
function hang(m, r, p, n, w, len, width, column, colour, lean = 0.45, rise = -1) {
  const d = new V(n.x * lean + (r() - 0.5) * 0.7, rise, n.z * lean + (r() - 0.5) * 0.7).normalize(), t = new V(n.z, (r() - 0.5) * 0.5, -n.x).normalize().multiplyScalar(width / 2);
  const q = new V(...p), e = q.clone().addScaledVector(d, len);
  m.quad([q.clone().sub(t).toArray(), q.clone().add(t).toArray(), e.clone().add(t).toArray(), e.clone().sub(t).toArray()], column, 0, 1, colour, [w, w, w, w], n, [0.72, 0.72, 1.12, 1.12]);
}

// ---------- the ghillie suit: net, then layer on layer of jute, leaves, rags and twigs ----------
const LEAVES = [0x6b7a36, 0x8a8440, 0x4a5a2a, 0xa08c50, 0x75603a, 0x7c9040, 0xb8a266, 0x55622f];
// what it covers: [from, to, bone at the start, bone at the end, radius x, radius z, pieces around, rows]
const LIMBS = [
  [[0, 1.56, 0], [0, 1.28, 0], CHEST, CHEST, 0.2, 0.135, 11, 4], [[0, 1.28, 0], [0, 1.02, 0], SPINE, HIPS, 0.17, 0.125, 10, 3], [[0, 1.02, 0], [0, 0.86, 0], HIPS, HIPS, 0.175, 0.13, 9, 2],
  [[0, 1.52, -0.2], [0, 1.22, -0.2], CHEST, CHEST, 0.15, 0.09, 8, 3], // over the pack
  [[0, 1.92, 0], [0, 1.72, -0.01], HEAD, HEAD, 0.112, 0.128, 10, 3],
  [[0, 1.68, -0.03], [0, 1.54, -0.02], NECK, CHEST, 0.09, 0.1, 8, 2],
  ...[1, -1].flatMap(k => {
    const x = 0.2 * k, arm = k > 0 ? 6 : 9, leg = k > 0 ? 12 : 15, lx = 0.1 * k;
    return [[[x, 1.54, 0], [x, 1.24, 0], arm, arm, 0.062, 0.066, 5, 4], [[x, 1.22, 0], [x, 1.02, 0], arm + 1, arm + 1, 0.05, 0.05, 5, 3],
      [[lx, 0.92, 0], [lx, 0.55, 0.01], leg, leg, 0.095, 0.1, 6, 4], [[lx, 0.52, 0.01], [lx, 0.2, 0], leg + 1, leg + 1, 0.065, 0.07, 6, 4]];
  }),
];
function ghillie(lod) {
  const m = mesh(), r = random(11), pick = a => a[r() * a.length | 0];
  const many = [4.6, 1.9, 0.6][lod], big = [1, 1.35, 2][lod];
  for (const [a, b, b0, b1, rx, rz, around, rows] of LIMBS) {
    const at = (u, t, out = 1) => [a[0] + (b[0] - a[0]) * u + sin(t) * rx * out, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u + cos(t) * rz * out];
    const W = u => [u < 0.5 ? b0 : b1, u < 0.5 ? b0 : b1, 0];
    const count = round(around * rows * many);
    for (let i = 0; i < count; i++) {
      // spread evenly by the golden ratio, roughened
      const u = min(1, ((i + 0.5) / count) + (r() - 0.5) * 0.12), t = i * 2.39996 + r() * 0.5, n = new V(sin(t), 0, cos(t));
      if ((b0 === HEAD && n.z > 0.45 && u > 0.2) || (b0 === NECK && n.z > 0.3)) continue; // the face stays clear
      const k = r(), column = k < 0.55 ? STRANDS : k < 0.84 ? LEAVES_ : k < 0.93 ? RAG : TWIG, p = at(u, t, 0.98 + 0.22 * r());
      if (column === TWIG && b0 > CHEST + 2 && b0 < 12) continue;
      if (column === TWIG) hang(m, r, p, n, W(u), (0.14 + 0.1 * r()) * big, (0.07 + 0.03 * r()) * big, TWIG, pick([0x8a7048, 0x6f6a3c, 0x9a8258]), 1.1, 0.7 - r());
      else hang(m, r, p, n, W(u), (0.09 + 0.14 * r()) * big * (b0 > CHEST + 2 && b0 < 12 ? 0.65 : 1), // shorter on the arms, out of your own view
         (0.06 + 0.05 * r()) * big, column, pick(LEAVES), column === LEAVES_ ? 0.7 : 0.4);
    }
    if (lod < 2) for (let j = 0; j < rows; j++) for (let i = 0; i < around; i++) { // the net they are tied to
      const t0 = i / around * PI * 2, t1 = (i + 1) / around * PI * 2, u0 = j / rows, u1 = (j + 1) / rows;
      if ((b0 === HEAD && cos((t0 + t1) / 2) > 0.45 && j > 0) || (b0 === NECK && cos((t0 + t1) / 2) > 0.3)) continue;
      m.quad([at(u0, t0, 1.02), at(u0, t1, 1.02), at(u1, t1, 1.02), at(u1, t0, 1.02)], NET, (j % 3) / 4, (j % 3 + 1) / 4, pick([0x5a5c34, 0x6e6238]), [W(u0), W(u0), W(u1), W(u1)], new V(sin((t0 + t1) / 2), 0, cos((t0 + t1) / 2)));
    }
  }
  return m.done();
}

// ---------- the sniper veil: a dark hood and cloak, a net over it and across the face, and rags by the hundred ----------
const RAGS = [0x4a5034, 0x5c5638, 0x383d2a, 0x6e6a48, 0x3e3c2e, 0x73603f, 0x2e3026];
// the drape, top to bottom: height, half width, half depth, middle (forward), how far round from the back it closes (1: all round), bones
const DRAPE = [
  [1.95, 0.02, 0.03, -0.02, 1, [HEAD, HEAD, 0]], [1.93, 0.085, 0.11, 0.0, 1, [HEAD, HEAD, 0]], [1.875, 0.135, 0.165, 0.022, 1, [HEAD, HEAD, 0]], [1.74, 0.14, 0.165, 0.012, 0.83, [HEAD, HEAD, 0]],
  [1.63, 0.135, 0.155, -0.008, 0.83, [HEAD, NECK, 0.6]], [1.53, 0.29, 0.2, -0.04, 0.73, [CHEST, CHEST, 0]], [1.38, 0.3, 0.29, -0.06, 0.6, [CHEST, CHEST, 0]], [1.2, 0.27, 0.32, -0.05, 0.55, [SPINE, CHEST, 0.3]],
  [1.02, 0.26, 0.28, -0.03, 0.52, [HIPS, SPINE, 0.3]], [0.82, 0.29, 0.29, -0.03, 0.5, [HIPS, TAIL, 0.7]], [0.62, 0.31, 0.3, -0.04, 0.48, [TAIL, TIP, 0.4]], [0.4, 0.33, 0.32, -0.05, 0.47, [TIP, TIP, 0]],
];
function veil(face, lod) { // face: the dark inside the hood, left out when a mask is worn
  const m = mesh(), r = random(29), pick = a => a[r() * a.length | 0], COLS = [24, 16, 9][lod], R = DRAPE.length;
  const layer = (grow, drop, seed) => { const q = random(seed); return DRAPE.map(([y, rx, rz, cz, rnd, w], j) => Array.from({ length: COLS + 1 }, (_, i) => {
    const t = PI + (i / COLS - 0.5) * 2 * PI * rnd, fold = grow + (j > 1) * (0.1 * sin(i * 2.1 + j * 0.4 + seed) + (q() - 0.5) * 0.09);
    const ragged = j === R - 1 ? (q() - 0.4) * 0.2 - drop : j > 1 ? (q() - 0.5) * 0.04 : 0, brow = j === 2 ? 0.05 * max(0, cos(t)) : 0; // the hood hangs over the eyes
    return { p: [sin(t) * rx * fold, y + ragged - brow, cz + cos(t) * rz * fold], w, n: new V(sin(t), j < 2 ? 0.8 : 0.1, cos(t)).normalize() };
  })); };
  const sheet = (rows, column, colour, light, skip = () => false) => {
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < COLS; i++) {
      if (skip(i, j)) continue;
      const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i + 1], d = rows[j + 1][i], v = (j % 4) / 5;
      m.quad([a.p, b.p, c.p, d.p], column, v, v + 0.2, colour(), [a.w, b.w, c.w, d.w], a.n, [light(j, i), light(j, i + 1), light(j + 1, i + 1), light(j + 1, i)]);
    }
  };
  const cloth = layer(1, 0, 3);
  sheet(cloth, SOLID, () => pick([0x2c3020, 0x33301f, 0x262a1c]), (j, i) => i % 2 ? 1.25 : 0.7, (i, j) => j > 7 && r() < 0.1); // the cloak, in deep folds, holed low down
  if (lod < 2) { const net = layer(1.07, 0.08, 17); sheet(net, NET, () => pick([0x77764a, 0x8a7a50, 0x5c6038]), () => 1); }
  if (lod < 1) { const net = layer(1.13, 0.02, 23); sheet(net.slice(3, 10), NET, () => pick([0x6a6240, 0x4e5434]), () => 1, (i, j) => (i + j) % 3 === 0); }
  // rags in layers all over, long at the edges, the brim, the shoulders and the hem
  const per = [2.6, 1.1, 0.45][lod], big = [1, 1.3, 1.9][lod];
  for (let j = 1; j < R; j++) for (let i = 0; i <= COLS; i++) {
    const v = cloth[j][i], edge = (i === 0 || i === COLS) && j > 1, hem = j === R - 1, brim = j === 2 && abs(i - COLS / 2) > COLS * 0.14;
    const front = j < 5 && abs(i - COLS / 2) > COLS * 0.36 && j !== 2 && DRAPE[j][4] === 1;
    if (front || (j === 2 && !brim)) continue;
    const next = cloth[j][min(COLS, i + 1)];
    for (let k = per + r(); k >= 1; k--) {
      const u = r(), p = v.p.map((x, a) => (x + (next.p[a] - x) * u) * (a === 1 ? 1 : 1.06));
      const len = (hem ? 0.14 + 0.24 * r() : brim ? 0.05 + 0.08 * r() : j < 5 ? 0.08 + 0.1 * r() : 0.11 + 0.2 * r()) * (edge ? 1.25 : 1);
      hang(m, r, p, v.n, v.w, len * (lod > 1 ? 1.25 : 1), (0.035 + 0.045 * r()) * big, r() < 0.7 ? RAG : STRANDS, pick(RAGS), brim ? 0.2 : 0.35);
    }
  }
  const W = [HEAD, HEAD, 0], out = new V(0, 0, 1);
  if (face) { // nothing to see in there: black, deep under the brim
    const ring = [[-0.088, 1.825], [0, 1.855], [0.088, 1.825], [0.1, 1.73], [0.078, 1.62], [0, 1.585], [-0.078, 1.62], [-0.1, 1.73]].map(([x, y]) => [x, y, 0.118]);
    for (let i = 0; i < 8; i += 2) m.quad([[0, 1.73, 0.138], ring[i], ring[i + 1], ring[(i + 2) % 8]], SOLID, 0, 0.1, 0x040404, [W, W, W, W], out);
  }
  if (lod < 2) for (let i = 0; i < 6; i++) { // the net that hangs before the face: all on the head, gone with it in first person
    const x0 = -0.12 + 0.04 * i, x1 = x0 + 0.04, z = x => 0.19 - 2.6 * x * x, low = () => 1.57 + 0.07 * r();
    m.quad([[x0, 1.85, z(x0)], [x1, 1.85, z(x1)], [x1 * 0.9, low(), z(x1) - 0.035], [x0 * 0.9, low(), z(x0) - 0.035]], NET, 0, 0.5, 0x50543a, [W, W, W, W], new V(x0 * 3, 0, 1).normalize(), undefined, 0.1, 0.7);
  }
  return m.done();
}

// ---------- masks: a moulded shell over the face, painted point by point, with straps; cloth round the rest ----------
const bump = (x, y, cx, cy, rx, ry) => exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
const within = (x, y, cx, cy, rx, ry, turn = 0) => { const c = cos(turn), s = sin(turn), dx = x - cx, dy = y - cy; return ((dx * c + dy * s) / rx) ** 2 + ((dy * c - dx * s) / ry) ** 2 < 1; };
const speck = (x, y) => { const s = sin(x * 9137.3 + y * 7311.7) * 43758.5453; return s - floor(s); };
const near = (x, y, lines, w) => lines.some(([ax, ay, bx, by]) => { const t = max(0, min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2))); return hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t) < w; });
const tone = (hex, k) => { const c = new THREE.Color(hex).multiplyScalar(k); return c.getHex(); };
const MASKS = {
  ghost: { // pale moulded face: long hollow eyes that run down, a seam for a mouth, chips and grime
    half: y => 0.079 * Math.sqrt(max(0, 1 - ((y - 1.728) / 0.106) ** 2)), from: 1.624, to: 1.832,
    relief: (k, y) => -0.022 * bump(k, y, 0.032, 1.768, 0.017, 0.013) + 0.011 * bump(k, y, 0.03, 1.793, 0.028, 0.008) + 0.012 * bump(k, y, 0, 1.75, 0.0075, 0.026) + 0.009 * bump(k, y, 0, 1.732, 0.009, 0.007)
      + 0.006 * bump(k, y, 0.046, 1.735, 0.016, 0.014) - 0.008 * bump(k, y, 0.044, 1.695, 0.018, 0.022) - 0.006 * bump(k, y, 0, 1.69, 0.028, 0.0028) + 0.008 * bump(k, y, 0, 1.655, 0.022, 0.014),
    paint(x, y) {
      const k = abs(x), grime = speck(round(x * 300), round(y * 300));
      if (within(k, y, 0.033, 1.768, 0.022, 0.0135, 0.3)) return 0x030303;
      if (abs(k - 0.035 - 0.006 * sin(y * 210)) < 0.0035 * (y - 1.66) * 12 && y < 1.758 && y > 1.672 + 0.028 * (x > 0)) return 0x1c1d22;
      if (within(k, y, 0, 1.69, 0.028, 0.0026) || (k < 0.026 && y < 1.699 && y > 1.681 && abs((x + 1) % 0.009 - 0.0045) < 0.0011)) return 0x17161a; // stitched shut
      if (near(x, y, [[-0.02, 1.832, -0.012, 1.8], [-0.012, 1.8, -0.028, 1.787], [0.05, 1.72, 0.072, 1.708], [0.05, 1.72, 0.04, 1.7]], 0.0016)) return 0x3a3834;
      const dirt = 1 - 0.3 * bump(k, y, 0.075, 1.73, 0.025, 0.06) - 0.25 * bump(k, y, 0.02, 1.64, 0.04, 0.02) - 0.2 * bump(k, y, 0.033, 1.768, 0.03, 0.022) - 0.08 * grime;
      return tone(grime > 0.985 ? 0x77746a : 0xd8d5ca, dirt);
    },
  },
  bone: { // the upper half of a skull, worn like a half-mask, its teeth over your own chin
    half: y => y < 1.722 ? 0.048 : 0.082 * Math.sqrt(max(0, 1 - ((y - 1.758) / 0.082) ** 2)), from: 1.706, to: 1.837,
    relief: (k, y) => -0.024 * bump(k, y, 0.034, 1.766, 0.018, 0.015) + 0.015 * bump(k, y, 0.034, 1.789, 0.028, 0.007) - 0.006 * bump(k, y, 0, 1.737, 0.008, 0.01) + 0.01 * bump(k, y, 0, 1.762, 0.008, 0.016)
      + 0.012 * bump(k, y, 0.058, 1.742, 0.015, 0.01) - 0.008 * bump(k, y, 0.052, 1.716, 0.014, 0.012) + 0.005 * bump(k, y, 0, 1.712, 0.035, 0.008),
    paint(x, y) {
      const k = abs(x), grain = speck(round(x * 260), round(y * 260));
      if (within(k, y, 0.034, 1.765, 0.021, 0.0165, 0.25)) return 0x0b0807;
      if (within(k, y - 0.6 * k, 0.0045, 1.736, 0.0038, 0.0105, -0.35)) return 0x100b09;
      if (near(x, y, [[0.012, 1.836, 0.028, 1.808], [0.028, 1.808, 0.018, 1.795], [0.028, 1.808, 0.055, 1.8], [-0.045, 1.737, -0.067, 1.72], [-0.052, 1.806, -0.034, 1.815]], 0.0015)) return 0x3a2c1e;
      return tone(grain > 0.9 ? 0xa8946c : 0xd2c4a0, 1 - 0.32 * bump(k, y, 0.075, 1.75, 0.022, 0.05) - 0.28 * bump(k, y, 0.035, 1.765, 0.03, 0.025) - 0.12 * grain);
    },
  },
};
// the masks in two materials: the shell takes a shine, cloth and straps do not
function mask(kind, lod) {
  const M = builder(lod), W = [HEAD, HEAD, 0], K = MASKS[kind], deep = kind === 'shade';
  const zAt = (x, y) => (kind === 'bone' ? 0.025 : 0.012) + 0.114 * Math.sqrt(max(0.05, 1 - (x / 0.096) ** 2)) - 0.012 * ((y - 1.74) / 0.11) ** 2;
  let hard = 0;
  if (K) {
    const nu = [64, 32, 14][lod], nv = [72, 36, 16][lod];
    M.grid(nu, nv, (u, v) => {
      const y = K.to - (K.to - K.from) * v, w = max(0.006, K.half(min(K.to - 0.002, max(K.from + 0.002, y)))), x = (u * 2 - 1) * w, rim = abs(u * 2 - 1) ** 8;
      return [x, y, zAt(x, y) + K.relief(abs(x), y) - 0.006 * rim];
    }, W, ([x, y]) => [K.paint(x, y)], false);
    if (kind === 'bone' && lod < 2) for (let i = -4; i <= 4; i++) { // teeth
      const x = i * 0.0095, len = 0.014 - 0.0007 * i * i + 0.005 * (abs(i) === 2);
      M.sweep([[x, 1.708, zAt(x, 1.708) + 0.004], [x, 1.708 - len * 0.6, zAt(x, 1.69) + 0.004], [x, 1.708 - len, zAt(x, 1.69) + 0.002]], [[0.0042, 0.003], [0.0036, 0.0026], [0.0012, 0.001]], W, [abs(i) % 3 ? 0xd8cba6 : 0xbba979], { n: 6 });
    }
    hard = 1;
  }
  const marks = M.count();
  const strap = (y0, side, back, r, c) => { if (lod < 2) M.sweep([...Array(13)].map((_, i) => { const t = side + i / 12 * (PI * 2 - 2 * side); return [sin(t) * 0.101, y0 + back * (1 - cos(t - PI)) * -0.5 + back, 0.006 + cos(t) * 0.118]; }), r, W, c, { n: 5, flat: [0, 1, 0], round: 0.2 }); };
  if (kind !== 'bone') { // the cloth round the rest of the head and down the neck, gathered in folds
    const colour = kind === 'ghost' ? 0x141418 : 0x15141c, nu = [36, 22, 12][lod];
    const rows = [[1.548, 0.085, 0.085, -0.008, 0], [1.6, 0.07, 0.07, -0.004, 0], [1.65, 0.082, 0.085, 0.008, 0.2], [1.7, 0.098, 0.112, 0.01, 0.9], [1.76, 0.103, 0.118, 0.008, 1.02], [1.815, 0.09, 0.105, 0.006, 0.9], [1.858, 0.064, 0.076, 0.002, 0], [1.876, 0.004, 0.004, 0, 0]];
    M.grid(nu, rows.length - 1, (u, v) => {
      const [y, rx, rz, cz, gap] = rows[round(v * (rows.length - 1))], open = deep ? 0 : gap, t = open + u * (PI * 2 - 2 * open), f = 1 + 0.05 * sin(t * 9 + y * 60) * (lod < 2);
      return [sin(t) * rx * f, y, cz + cos(t) * (rz + (deep && y > 1.64 && y < 1.8 && cos(t) > 0 ? 0.01 * cos(t) : 0)) * f];
    }, p => p[1] < 1.62 ? [NECK, CHEST, p[1] < 1.56 ? 0.6 : 0] : W, (p, u) => [colour, 4, 0.8 + 0.45 * speck(round(u * 37), 1)], false);
  }
  if (deep) { // shade: the face wound in bands of dark cloth, a slit left for the eyes, the ends hanging
    const q = random(41), bands = [1.628, 1.649, 1.67, 1.691, 1.712, 1.733, 1.8];
    for (const [j, y] of bands.entries()) {
      const rx = y > 1.69 ? 0.101 : 0.081 + (y - 1.65) * 0.5, rz = y > 1.69 ? 0.127 : 0.1 + (y - 1.65) * 0.66, tilt = (q() - 0.5) * 0.016;
      M.sweep([...Array(lod > 1 ? 11 : 25)].map((_, i, a) => { const t = i / (a.length - 1) * PI * 2 - PI; return [sin(t) * rx, y + tilt * sin(t) + 0.003 * sin(t * 4 + j), 0.01 + cos(t) * rz]; }), [0.016, 0.0035], W, [[0x22212c, 0x15141b, 0x2b2a36][j % 3], 4], { n: lod ? 5 : 7, flat: [0, 1, 0], round: 0 });
    }
    M.grid([16, 10, 6][lod], 2, (u, v) => { const t = (u - 0.5) * 1.9; return [sin(t) * 0.095, 1.788 - 0.042 * v, 0.012 + cos(t) * 0.127]; }, W, [0x050407], false);
    if (lod < 2) for (const k of [1, -1]) M.sweep([[0.07 * k, 1.66, -0.07], [0.095 * k, 1.6, -0.1], [0.11 * k, 1.5, -0.15], [0.105 * k, 1.42, -0.2]], [[0.018, 0.005], [0.022, 0.004], [0.017, 0.003], [0.004, 0.002]], k > 0 ? [NECK, CHEST, 0.6] : [CHEST, CHEST, 0], [0x1c1b25, 4], { n: 6 });
  } else {
    for (const k of [1, -1]) M.blob([0.096 * k, 1.766, 0.04], 0.006, 0.013, 0.012, W, [kind === 'bone' ? 0x6a5030 : 0x2a2a2e], { e: 0.5, nu: 8, nv: 6 }); // strap fixings
    strap(1.775, 1.02, 0, [0.009, 0.0028], [kind === 'bone' ? 0x4a3018 : 0x222226, 5]);
    strap(1.712, 1.1, 0.012, [0.008, 0.0028], [kind === 'bone' ? 0x4a3018 : 0x222226, 5]);
    if (lod < 2) M.sweep([[0, 1.832, 0.1], [0, 1.884, 0.04], [0, 1.892, -0.04], [0, 1.84, -0.11], [0, 1.775, -0.122]], [0.008, 0.0028], W, [kind === 'bone' ? 0x4a3018 : 0x222226, 5], { n: 5 });
    if (kind === 'bone' && lod < 1) for (const k of [1, -1]) { // a cord with beads and a feather
      M.sweep([[0.094 * k, 1.75, 0.045], [0.104 * k, 1.69, 0.04], [0.098 * k, 1.63, 0.05]], 0.0022, W, [0x3a2414], { n: 4 });
      for (const y of [1.7, 1.66]) M.blob([0.1 * k, y, 0.043], 0.006, 0.007, 0.006, W, [y > 1.68 ? 0x8a2a20 : 0xc8b890], { nu: 7, nv: 5 });
      M.sweep([[0.098 * k, 1.63, 0.05], [0.102 * k, 1.59, 0.06], [0.1 * k, 1.55, 0.062]], [[0.003, 0.002], [0.013, 0.0022], [0.002, 0.001]], W, [0x2a2620], { n: 6, flat: [k, 0, 0] });
    }
  }
  const g = M.done(0);
  if (hard) { g.addGroup(0, marks, 0); g.addGroup(marks, g.index.count - marks, 1); } else g.addGroup(0, g.index.count, 1);
  return g;
}
function eyes() { // the shade's: two faint slits that no light touches
  const M = builder(0), W = [HEAD, HEAD, 0];
  for (const k of [1, -1]) M.blob([0.031 * k, 1.769, 0.141], 0.012, 0.0032, 0.003, W, [0x9fe8da], { nu: 10, nv: 6, turn: [0, 0.25 * k, 0.16 * k] });
  return M.done(0);
}

const made = {}, CLOTH = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), LIT = new THREE.MeshBasicMaterial({ vertexColors: true });
const SHELL = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x3a3a38, shininess: 22, side: THREE.DoubleSide });
// what to draw for one thing at a level of detail (0 near, 2 far): a list of [geometry, material]
export function wearParts(name, face = true, lod = 0) {
  const key = name + face + lod;
  if (name === 'veil') return [[made[key] ??= veil(face, lod), foliage()]];
  if (name === 'ghillie') return [[made[key] ??= ghillie(lod), foliage()]];
  const parts = [[made[name + lod] ??= mask(name, lod), [SHELL, CLOTH]]];
  if (name === 'shade') parts.push([made.eyes ??= eyes(), LIT]);
  return parts;
}

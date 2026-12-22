// The island, made from one seed: ground, water, trees, rocks, plants and towns.
// Also where you can stand and what stops you or a bullet.
import * as ST from './streets.js';
import * as THREE from '../../vendor/three.js';
import { S, materials, time } from './look.js';
import { building, router, carveRivers, bridgeRoads, drawBridge, harbourSite, harbour, LOTS, DECK, SPAN } from './places.js';
import { pickSites, onSite, buildSite } from './big.js';
import { makeJail } from './jail.js';
import * as A from './furnish.js';

export const SIZE = 2048, CELL = 8, N = SIZE / CELL, CHUNK = 32, HALF = SIZE / 2, STEP = 0.45;
// what a box is made of, by its surface: bullets and blasts care
const MAT = { [S.plaster]: 'plaster', [S.brick]: 'brick', [S.tiles]: 'tiles', [S.metal]: 'metal', [S.planks]: 'wood', [S.bark]: 'wood', [S.concrete]: 'concrete', [S.glass]: 'glass', [S.grain]: 'wood', [S.cloth]: 'plaster', [S.enamel]: 'metal', [S.glaze]: 'tiles' };
const W = N + 1, G = 8; // G: size of a cell of the lookup grid
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function noise(x, y, s) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const h00 = hash(i, j, s), h10 = hash(i + 1, j, s), h01 = hash(i, j + 1, s), h11 = hash(i + 1, j + 1, s);
  return h00 + (h10 - h00) * a + (h01 - h00) * b + (h00 - h10 - h01 + h11) * a * b;
}
const fbm = (x, y, s) => { let t = 0, a = 0.5; for (let k = 0; k < 4; k++, x *= 2.03, y *= 2.03, a /= 2) t += a * noise(x, y, s + k); return t / 0.9375; };
const FLAT = { x: 0, z: 0, turn: 0 }; // the island's own frame, for furnish.js
export const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const COL = Object.fromEntries(Object.entries({
  wet: 0x8a7b5a, sand: 0xb9a87d, grass: 0x5c7a31, grass2: 0x44622a, dry: 0x8c8046, rock: 0x77726a, rock2: 0x8b867d, snow: 0xe8edf0, town: 0x868070, road: 0x5f5b53,
}).map(([k, v]) => [k, new THREE.Color(v)]));

export function makeWorld(seed = 7, { grass: GRASS = 55, rich = true } = {}) { // grass: how far the grass carpet reaches; rich: leaf cards and relief
  const H = new Float32Array(W * W), rnd = random(seed);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = i * CELL - HALF, z = j * CELL - HALF;
    const d = Math.hypot(x, z) / HALF + (fbm(x / 380, z / 380, seed + 7) - 0.5) * 0.25;
    const land = 1 - smooth(0.58, 0.84, d);
    const hills = fbm(x / 260, z / 260, seed) * 28;
    const ridge = 1 - Math.abs(fbm(x / 330, z / 330, seed + 3) * 2 - 1);
    const range = smooth(0.55, 0.75, fbm(x / 700, z / 700, seed + 5));
    const lake = smooth(0.62, 0.74, fbm(x / 170, z / 170, seed + 9)) * 30;
    H[j * W + i] = land * (5 + hills + ridge ** 3 * range * 180 - lake) - (1 - land) * 16;
  }
  const raw = (x, z) => H[clamp(Math.round((z + HALF) / CELL), 0, N) * W + clamp(Math.round((x + HALF) / CELL), 0, N)];

  // towns on flat ground, far apart, joined by roads
  const towns = [];
  for (let k = 0; k < 600 && towns.length < 8; k++) {
    const x = (rnd() - 0.5) * SIZE * 0.66, z = (rnd() - 0.5) * SIZE * 0.66, h = raw(x, z);
    if (h < 4 || h > 60 || towns.some(t => Math.hypot(t.x - x, t.z - z) < 330)) continue;
    let rough = 0;
    for (let a = 0; a < 8; a++) rough = Math.max(rough, Math.abs(raw(x + 60 * Math.cos(a * 0.785), z + 60 * Math.sin(a * 0.785)) - h));
    if (rough < 14) towns.push({ x, z, y: h, r: 60 + rnd() * 45 });
  }
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) for (const t of towns) {
    const w = 1 - smooth(t.r, t.r + 40, Math.hypot(i * CELL - HALF - t.x, j * CELL - HALF - t.z));
    if (w > 0) H[j * W + i] += (t.y - H[j * W + i]) * w;
  }
  // the airfield: a long flat strip away from the towns
  let field = null;
  for (let k = 0, ra = random(seed + 555), least = 45; k < 900; k++) { // the flattest place
    const x = (ra() - 0.5) * SIZE * 0.6, z = (ra() - 0.5) * SIZE * 0.6, h = raw(x, z);
    if (h < 4 || h > 80 || towns.some(t => Math.hypot(t.x - x, t.z - z) < t.r + 180)) continue;
    let rough = 0;
    for (let a = -1; a <= 1; a += 0.25) for (const b of [-1, 0, 1]) rough = Math.max(rough, Math.abs(raw(x + a * 230, z + b * 60) - h));
    if (rough < least) { least = rough; field = { x, z, y: h }; }
  }
  if (field) for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const dx = Math.abs(i * CELL - HALF - field.x) - 230, dz = Math.abs(j * CELL - HALF - field.z) - 60, w = 1 - smooth(0, 45, Math.hypot(Math.max(dx, 0), Math.max(dz, 0)));
    if (w > 0) H[j * W + i] += (field.y - H[j * W + i]) * w;
  }
  const roads = [];
  for (const [k, t] of towns.entries()) if (k) { // each town to the nearest one before it
    const o = towns.slice(0, k).reduce((a, b) => Math.hypot(b.x - t.x, b.z - t.z) < Math.hypot(a.x - t.x, a.z - t.z) ? b : a);
    roads.push([o.x, o.z, t.x, t.z]);
  }
  if (field) { const o = towns.reduce((a, b) => Math.hypot(b.x - field.x, b.z - field.z) < Math.hypot(a.x - field.x, a.z - field.z) ? b : a); roads.push([o.x, o.z, field.x, field.z + 40]); }
  const land = { H, W, CELL, HALF, towns, field }, rivers = carveRivers(land, roads), site = harbourSite(land, rivers), bridges = bridgeRoads(land, rivers, roads);
  const sites = pickSites(land, rivers, site, roads);
  const road = (x, z) => roads.reduce((m, [ax, az, bx, bz]) => {
    const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    return Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }, Infinity);
  const inField = (x, z, pad = 0) => !!field && Math.abs(x - field.x) < 230 + pad && Math.abs(z - field.z) < 60 + pad;
  const runway = (x, z) => !!field && Math.abs(x - field.x) < 210 && Math.abs(z - field.z) < 12;
  const town = (x, z, pad = 0) => towns.some(t => Math.hypot(x - t.x, z - t.z) < t.r + pad) || !!site && Math.hypot(x - site.x, z - site.z) < 90 + pad || inField(x, z, pad) || onSite(sites, x, z, pad);

  // ground height under any point, on the same triangles that are drawn
  function height(x, z) {
    const gx = clamp((x + HALF) / CELL, 0, N - 1e-6), gz = clamp((z + HALF) / CELL, 0, N - 1e-6);
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, o = j * W + i;
    const a = H[o], b = H[o + 1], c = H[o + W], d = H[o + W + 1];
    return fx + fz < 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }

  // things that block: boxes [x0, y0, z0, x1, y1, z1] and upright circles { x, z, r, y, top }
  const boxes = new Map(), posts = new Map(), doorAt = new Map(), key = (i, j) => i * 4096 + j;
  const cellsOf = (x0, z0, x1, z1, f) => { for (let i = Math.floor((x0 + HALF) / G); i <= Math.floor((x1 + HALF) / G); i++) for (let j = Math.floor((z0 + HALF) / G); j <= Math.floor((z1 + HALF) / G); j++) f(key(i, j)); };
  const file = (map, k, v) => (map.get(k) ?? map.set(k, []).get(k)).push(v);
  const solid = b => { boxes.last = b; b.low = b[1]; b.high = b[4]; cellsOf(b[0], b[2], b[3], b[5], k => file(boxes, k, b)); };
  const post = c => cellsOf(c.x - c.r, c.z - c.r, c.x + c.r, c.z + c.r, k => file(posts, k, c));
  const near = (map, x, z, f) => { const i = Math.floor((x + HALF) / G), j = Math.floor((z + HALF) / G); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) map.get(key(i + a, j + b))?.forEach(f); };

  // where you stand: the ground, or the top of a box you can step onto
  function floor(x, z, y) {
    let f = height(x, z);
    near(boxes, x, z, b => { if (x >= b[0] && x <= b[3] && z >= b[2] && z <= b[5] && b[4] <= y + STEP && b[4] > f) f = b[4]; });
    return f;
  }

  // ---------- what is drawn: each chunk has its ground, one mesh with everything standing on it, and its leaf cards ----------
  const WHITE = new THREE.Color(), V = () => new THREE.Vector3(), va = V(), vb = V(), vc = V();
  // a part of a plant: triangles with their colour and surface; crown: lit as a ball around that height
  const part = (geo, color, surf = S.leaf, crown) => {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position.array;
    if (crown === undefined) g.computeVertexNormals();
    const n = crown === undefined ? g.attributes.normal.array : p.slice();
    if (crown !== undefined) for (let v = 0; v < p.length; v += 3) va.set(p[v], (p[v + 1] - crown) * 0.8 + 0.5, p[v + 2]).normalize().toArray(n, v);
    return { p, n, c: new THREE.Color(color), surf };
  };
  const tris = list => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); return g; };
  const trunk = (r, h) => part(new THREE.CylinderGeometry(r * 0.6, r, h, 6, 1, true).translate(0, h / 2, 0), 0x6b5140, S.bark);
  const limb = (r, h, turn, lean, y) => part(new THREE.CylinderGeometry(r * 0.5, r, h, 4, 1, true).translate(0, h / 2, 0).rotateZ(lean).rotateY(turn).translate(0, y, 0), 0x604a3a, S.bark);
  const lg = random(seed + 4343);
  const blob = (r, x, y, z, color, sy = 1, crown = y - r) => { // a lumpy ball of leaves
    const g = new THREE.IcosahedronGeometry(r, 0), p = g.attributes.position, bent = new Map();
    for (let v = 0; v < p.count; v++) {
      const k = [p.getX(v), p.getY(v), p.getZ(v)].map(n => n.toFixed(2)).join();
      if (!bent.has(k)) bent.set(k, 0.72 + lg() * 0.56);
      const s = bent.get(k); p.setXYZ(v, p.getX(v) * s, p.getY(v) * s * sy, p.getZ(v) * s);
    }
    return part(g.rotateY(lg() * 6).translate(x, y, z), color, S.leaf, crown);
  };
  const skirt = (r, h, y, n, color) => { // one tier of a fir: a ragged, drooping cone
    const p = [], turn = lg() * 6, rim = k => { const a = turn + k / (n * 2) * 6.283, q = k % 2 ? r * 0.55 : r * (0.9 + 0.2 * hash(k, n, Math.round(y * 9))); return [Math.sin(a) * q, k % 2 ? y + 0.25 : y - 0.2, Math.cos(a) * q]; };
    for (let k = 0; k < n * 2; k++) p.push(0, y + h, 0, ...rim(k), ...rim((k + 1) % (n * 2)));
    const g = part(tris(p), color, S.leaf, y - 0.6);
    if (!rich) return g;
    const u = [], col = [], at = (x, z) => [0.5 + x / r * 0.47, 0.5 + z / r * 0.47];
    for (let v = 0; v < p.length; v += 3) { u.push(...at(p[v], p[v + 2])); const tone = p[v + 1] > y + h / 2 ? 0.8 : 1.35; col.push(g.c.r * tone, g.c.g * tone, g.c.b * tone); }
    return { p: g.p, n: g.n, c: col, u };
  };
  const frond = (turn, long, high, color) => { const x = Math.sin(turn), z = Math.cos(turn), m = long * 0.6, q = long * 0.22; return part(tris([0, 0, 0, x * m + z * q, high, z * m - x * q, x * long, high * 0.45, z * long, 0, 0, 0, x * long, high * 0.45, z * long, x * m - z * q, high, z * m + x * q]), color, S.leaf, -1); };
  // cards with a spray of leaves on them, scattered over a crown
  const cards = (n, cy, rx, ry, size, color) => {
    const p = [], nr = [], c = [], u = [], base = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const a = k * 2.4 + lg(), up = 1 - 2 * (k + 0.5) / n * 0.85, side = Math.sqrt(1 - up * up), deep = 0.5 + 0.5 * Math.sqrt(lg());
      const out = V().set(Math.sin(a) * side, up, Math.cos(a) * side), at = V().set(out.x * rx * deep, cy + out.y * ry * deep, out.z * rx * deep);
      const face = V().set(lg() - 0.5, lg() - 0.5, lg() - 0.5).multiplyScalar(1.8).add(out).normalize();
      const r = V().set(lg() - 0.5, lg() - 0.5, lg() - 0.5).cross(face).normalize().multiplyScalar(size / 2 * (0.8 + lg() * 0.4)), t = V().crossVectors(face, r);
      const q = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, -1, 0, 0], [1, 1, 1, 1], [-1, 1, 0, 1]], tone = (0.75 + 0.45 * (up + 0.7) / 1.7 + lg() * 0.15) * (0.6 + 0.4 * deep);
      for (const [i, j, s, t2] of q) { va.copy(at).addScaledVector(r, i).addScaledVector(t, j); p.push(va.x, va.y, va.z); vb.copy(out).setY(out.y * 0.7 + 0.45).normalize(); nr.push(vb.x, vb.y, vb.z); c.push(base.r * tone, base.g * tone, base.b * tone); u.push(s, t2); }
    }
    return { p, n: nr, c, u };
  };
  const rockGeo = new THREE.IcosahedronGeometry(1, rich ? 1 : 0), rp = rockGeo.attributes.position, rr = random(seed + 99), bent = new Map();
  for (let v = 0; v < rp.count; v++) { // dent each corner once, so the faces stay joined
    const k = [rp.getX(v), rp.getY(v), rp.getZ(v)].map(n => n.toFixed(3)).join();
    if (!bent.has(k)) bent.set(k, 0.72 + rr() * 0.55);
    const s = bent.get(k); rp.setXYZ(v, rp.getX(v) * s * 1.25, rp.getY(v) < 0.1 ? rp.getY(v) * s * 1.4 - 0.6 : rp.getY(v) * s * 0.7, rp.getZ(v) * s); // deep underneath, so none float on a slope
  }
  const chip = (r, x, y, z) => part(new THREE.DodecahedronGeometry(r, 0).scale(1.2, 0.65, 1).rotateY(x * 7).translate(x, y, z), 0x8a847a, S.boulder);
  const PINE = rich
    ? [[2.3, 1.5, 1.8, 7], [2.05, 1.5, 2.6, 7], [1.8, 1.5, 3.4, 6], [1.55, 1.4, 4.2, 6], [1.25, 1.4, 5, 5], [0.95, 1.3, 5.7, 5], [0.65, 1.3, 6.4, 4]]
    : [[2.1, 2.2, 1.9, 5], [1.6, 2.1, 3.3, 5], [1.15, 2, 4.6, 4], [0.7, 1.9, 5.8, 3]];
  const oakBlobs = rich
    ? [blob(1.25, 0, 4.1, 0, 0x456326, 0.85, 3.6), blob(0.85, 0.9, 4.5, 0.45, 0x4e6d2a, 0.9, 3.6), blob(0.8, -0.8, 4.3, -0.5, 0x405c24, 0.9, 3.6)]
    : [blob(2, 0, 4.1, 0, 0x4a6a28, 0.85, 3.4), blob(1.45, 1, 4.8, 0.5, 0x5a7d31, 0.9, 3.4), blob(1.35, -0.9, 4.4, -0.5, 0x45622a, 0.9, 3.4)];
  const KIND = {
    pine: [trunk(0.24, 5), ...PINE.map(([r, h, y, n], k) => skirt(r, h, y, n, [0x294a28, 0x2f522c, 0x365b2f, 0x3d6432, 0x456d35, 0x4e7738, 0x57803b][k + (rich ? 0 : 1)]))],
    oak: [trunk(0.3, 3.2), ...rich ? [limb(0.11, 1.9, 0.4, 0.75, 2.3), limb(0.1, 1.8, 3.6, 0.85, 2.5)] : [], ...oakBlobs],
    bush: [blob(0.75, 0, 0.4, 0, 0x45632a, 0.7, 0), blob(0.55, 0.5, 0.35, 0.25, 0x4f6f2d, 0.8, 0)],
    fern: Array.from({ length: 7 }, (_, k) => frond(k * 0.9 + lg() * 0.5, 0.6 + lg() * 0.35, 0.35 + lg() * 0.25, k % 2 ? 0x6c9238 : 0x567c30)),
    shrub: [trunk(0.09, 0.7), blob(0.85, 0, 0.95, 0, 0x3f5c27, 0.8, 0.3), blob(0.65, 0.55, 0.75, 0.3, 0x4d6c2c, 0.85, 0.3), blob(0.6, -0.5, 0.8, -0.35, 0x385324, 0.85, 0.3)],
    clump: [0, 1.25, 2.5, 3.75, 5].map(a => part(new THREE.ConeGeometry(0.07, 0.75 + (a % 2) * 0.25, 3, 1, true).translate(0, 0.4, 0).rotateZ(0.3).rotateY(a).translate(Math.sin(a) * 0.12, 0, Math.cos(a) * 0.12), a % 2 ? 0x7f9a46 : 0x6a8838)),
    flowers: [[0, 0, 0.42, 0xe8cf3e], [0.15, 0.1, 0.36, 0xf2ece2], [-0.12, -0.08, 0.33, 0xb06ac4]].flatMap(([x, z, y, head]) => [part(new THREE.ConeGeometry(0.03, y, 3, 1, true).translate(x, y / 2, z), 0x5c7a33), part(new THREE.OctahedronGeometry(0.075).scale(1, 0.6, 1).translate(x, y, z), head, S.plain)]),
    log: [part(new THREE.CylinderGeometry(0.28, 0.32, 4.2, 8).rotateZ(Math.PI / 2).translate(0, 0.25, 0), 0x6e5644, S.bark), part(new THREE.IcosahedronGeometry(0.3, 0).translate(2.1, 0.3, 0), 0x8a6c4a, S.planks)],
    rock: [part(rockGeo, 0x8f897e, S.boulder), ...rich ? [chip(0.2, 1.2, 0.12, 0.5), chip(0.14, -1.15, 0.08, 0.75), chip(0.11, 0.3, 0.06, -1.3)] : []],
  };
  const LEAVES = !rich ? {} : {
    oak: cards(30, 4.35, 2.05, 1.65, 1.8, 0x5a8030),
    bush: cards(7, 0.55, 0.75, 0.4, 0.8, 0x557a2e),
    shrub: cards(10, 0.95, 0.95, 0.6, 0.9, 0x4f7229),
  };
  const meshes = Array.from({ length: (N / CHUNK) ** 2 }, () => ({ p: [], c: [], n: [], s: [], g: [], lp: [], lc: [], ln: [], lu: [], q: { p: [], n: [], c: [], s: [] } }));
  const chunkOf = (x, z) => meshes[clamp(Math.floor((z + HALF) / (CHUNK * CELL)), 0, N / CHUNK - 1) * (N / CHUNK) + clamp(Math.floor((x + HALF) / (CHUNK * CELL)), 0, N / CHUNK - 1)];
  const put = (kind, x, y, z, turn, s) => {
    const m = chunkOf(x, z), cs = Math.cos(turn), sn = Math.sin(turn);
    const add = (P, Nm, p, n) => { for (let v = 0; v < p.length; v += 3) { const a = p[v] * s, b = p[v + 2] * s; P.push(x + a * cs + b * sn, y + p[v + 1] * s, z - a * sn + b * cs); Nm.push(n[v] * cs + n[v + 2] * sn, n[v + 1], n[v + 2] * cs - n[v] * sn); } };
    let tint = 1;
    for (const { p, n, c, surf, u } of KIND[kind]) {
      tint = 0.86 + rnd() * 0.28;
      if (u) { add(m.lp, m.ln, p, n); for (let v = 0; v < c.length; v += 3) m.lc.push(c[v] * tint, c[v + 1] * tint, c[v + 2] * tint); m.lu.push(...u); continue; }
      add(m.p, m.n, p, n);
      for (let v = 0; v < p.length; v += 3) { m.c.push(c.r * tint, c.g * tint, c.b * tint); m.s.push(surf); }
    }
    const L = LEAVES[kind];
    if (L) { add(m.lp, m.ln, L.p, L.n); for (let v = 0; v < L.c.length; v += 3) m.lc.push(L.c[v] * tint, L.c[v + 1] * tint, L.c[v + 2] * tint * 0.96); for (const u of L.u) m.lu.push(u); }
  };
  const UNIT = new THREE.BoxGeometry(1, 1, 1).toNonIndexed().attributes, tmp = new THREE.Color();
  // things that can go: doors, windows, wood. Their triangles sit in the chunk's mesh and are folded away when they do
  const pieces = [], doors = [], nav = router();
  let cur = null; // the piece being built
  // fine parts: only looks, kept as a list per cell of 48 m and made into one mesh when first seen near
  const cells = new Map(), CELLS = 48;
  const fine = (x, z, part) => {
    const k = key(Math.floor(x / CELLS), Math.floor(z / CELLS));
    let c = cells.get(k);
    if (!c) cells.set(k, c = { x: (Math.floor(x / CELLS) + 0.5) * CELLS, z: (Math.floor(z / CELLS) + 0.5) * CELLS, parts: [], mesh: null });
    part.P = cur; if (cur) (cur.fine ??= new Set()).add(c);
    c.parts.push(part);
  };
  const soft = (x0, y0, z0, x1, y1, z1, color, surf = S.plain) => fine((x0 + x1) / 2, (z0 + z1) / 2, { b: [x0, y0, z0, x1, y1, z1], color, surf });
  const turn = (x, y, z, rings, color, surf = S.glaze, sides = 12) => fine(x, z, { at: [x, y, z], rings, color, surf, sides });
  const n3 = new THREE.Matrix3(), mould = (list, geo, m, color, surf) => {
    const P = geo.attributes.position, Nm = geo.attributes.normal; tmp.set(color); n3.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      va.fromBufferAttribute(P, i).applyMatrix4(m); list.p.push(va.x, va.y, va.z); va.fromBufferAttribute(Nm, i).applyMatrix3(n3).normalize(); list.n.push(va.x, va.y, va.z);
      list.c.push(tmp.r, tmp.g, tmp.b); list.s.push(surf);
    }
  };
  // a placed shape, looks only: fine as a rule, or in the chunk when far
  const shape = (geo, m, color, surf, far) => { const x = m.elements[12], z = m.elements[14]; if (far) mould(cur?.m ?? chunkOf(x, z), geo, m, color, surf); else fine(x, z, { geo, m, color, surf }); };
  const stop = (x0, y0, z0, x1, y1, z1, mat) => { solid([x0, y0, z0, x1, y1, z1, mat, cur]); cur?.boxes.push(boxes.last); }; // solid, and drawn by what is put round it
  const piece = (x, z, y, hp, fn) => {
    const m = chunkOf(x, z), P = cur = { m, x, y: y + 0.5, z, hp, max: hp, boxes: [], p: [m.p.length], g: [m.g.length], q: [m.q.p.length], gone: false };
    fn(); cur = null; P.p.push(m.p.length); P.g.push(m.g.length); P.q.push(m.q.p.length); pieces.push(P);
    return P;
  };
  const pane = (x0, y0, z0, x1, y1, z1) => { // a sheet of glass: two triangles, and a box until it breaks
    const X = x1 - x0 > z1 - z0, a = X ? [x0, y0, (z0 + z1) / 2] : [(x0 + x1) / 2, y0, z0], b = X ? [x1, y0, a[2]] : [a[0], y0, z1], c = [b[0], y1, b[2]], d = [a[0], y1, a[2]];
    cur.m.g.push(...a, ...b, ...c, ...a, ...c, ...d);
    solid([x0, y0, z0, x1, y1, z1, 'glass', cur]); cur.boxes.push(boxes.last);
    const glass = cur; cur = null; A.windowFrame(K, x0, y0, z0, x1, y1, z1); cur = glass; // the frame stays when the glass goes
  };
  const cube = (m, x0, y0, z0, x1, y1, z1, color, surf, seen) => {
    const u = UNIT.position.array, ao = y1 - y0 > 1.5 ? 0.78 : 1; tmp.set(color); // walls are darker near the ground
    for (let v = 0; v < u.length; v += 3) {
      if (seen && !seen(v / 18 | 0)) continue;
      const k = u[v + 1] < 0 ? ao : 1;
      m.p.push(x0 + (u[v] + 0.5) * (x1 - x0), y0 + (u[v + 1] + 0.5) * (y1 - y0), z0 + (u[v + 2] + 0.5) * (z1 - z0));
      m.n.push(UNIT.normal.array[v], UNIT.normal.array[v + 1], UNIT.normal.array[v + 2]); m.c.push(tmp.r * k, tmp.g * k, tmp.b * k); m.s.push(surf);
    }
  };
  const block = (x0, y0, z0, x1, y1, z1, color, blocks = true, surf = S.concrete, seen, mat = MAT[surf] ?? 'concrete') => {
    cube(cur?.m ?? chunkOf((x0 + x1) / 2, (z0 + z1) / 2), x0, y0, z0, x1, y1, z1, color, surf, seen);
    if (!blocks) return;
    solid([x0, y0, z0, x1, y1, z1, mat, cur]); cur?.boxes.push(boxes.last);
  };
  // furniture, in its own mesh per chunk that throws no shadow: it stands indoors
  const hard = (x0, y0, z0, x1, y1, z1, color, surf, mat = MAT[surf] ?? 'concrete') => {
    cube((cur?.m ?? chunkOf((x0 + x1) / 2, (z0 + z1) / 2)).q, x0, y0, z0, x1, y1, z1, color, surf);
    solid([x0, y0, z0, x1, y1, z1, mat, cur]); cur?.boxes.push(boxes.last);
  };
  const strut = (a, b, r, color, surf = S.metal) => { // a square bar from a to b, any way up: looks only
    const m = cur?.m ?? chunkOf((a[0] + b[0]) / 2, (a[2] + b[2]) / 2), d = va.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const p = vb.set(0, 1, 0).cross(d); if (p.lengthSq() < 1e-4) p.set(1, 0, 0); p.normalize();
    const q = vc.crossVectors(d, p), side = [[p.x, p.y, p.z], [q.x, q.y, q.z], [-p.x, -p.y, -p.z], [-q.x, -q.y, -q.z]];
    tmp.set(color);
    for (let k = 0; k < 4; k++) {
      const n = side[k], l = side[(k + 3) % 4], h = side[(k + 1) % 4];
      const at = (end, e) => [end[0] + (n[0] + e[0]) * r, end[1] + (n[1] + e[1]) * r, end[2] + (n[2] + e[2]) * r];
      const A = at(a, l), B = at(a, h), C = at(b, h), D = at(b, l);
      for (const v of [A, B, C, A, C, D]) { m.p.push(...v); m.n.push(...n); m.c.push(tmp.r, tmp.g, tmp.b); m.s.push(surf); }
    }
  };
  function roof(x0, z0, x1, z1, y, rise, color, wall, surf) { // a gable along the longer side
    const m = chunkOf((x0 + x1) / 2, (z0 + z1) / 2), X = x1 - x0 >= z1 - z0, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2;
    const a = [x0, y, z0], b = X ? [x1, y, z0] : [x0, y, z1], c = X ? [x1, y + rise, zm] : [xm, y + rise, z1], d = X ? [x0, y + rise, zm] : [xm, y + rise, z0], e = X ? [x0, y, z1] : [x1, y, z0], f = [x1, y, z1];
    const face = (q, col, sf) => {
      tmp.set(col);
      for (let i = 0; i < q.length; i += 3) {
        va.fromArray(q[i]); vb.fromArray(q[i + 1]).sub(va); vc.fromArray(q[i + 2]).sub(va); vb.cross(vc).normalize();
        if (vb.y < -0.01 || (Math.abs(vb.y) < 0.01 && (va.x - xm) * vb.x + (va.z - zm) * vb.z < 0)) vb.negate();
        for (const p of q.slice(i, i + 3)) { m.p.push(...p); m.n.push(vb.x, vb.y, vb.z); m.c.push(tmp.r, tmp.g, tmp.b); m.s.push(sf); }
      }
    };
    face([a, b, c, a, c, d, e, d, c, e, c, f], color, S.tiles);
    const in_ = p => X ? [p[0] + (p[0] < xm ? 0.4 : -0.4), p[1], p[2]] : [p[0], p[1], p[2] + (p[2] < zm ? 0.4 : -0.4)]; // the ends stand over the walls
    face([a, d, e, b, f, c].map(in_), wall, surf);
    if (X) { block(x0, y + rise - 0.05, zm - 0.14, x1, y + rise + 0.09, zm + 0.14, 0x4a3a34, false, S.tiles); for (const z of [z0, z1]) block(x0, y - 0.14, z - 0.05, x1, y + 0.03, z + 0.05, TRIM, false, S.planks); }
    else { block(xm - 0.14, y + rise - 0.05, z0, xm + 0.14, y + rise + 0.09, z1, 0x4a3a34, false, S.tiles); for (const x of [x0, x1]) block(x - 0.05, y - 0.14, z0, x + 0.05, y + 0.03, z1, TRIM, false, S.planks); }
  }
  const WALLS = [0xd9ceb4, 0xc9b896, 0xaab4ae, 0xe2d8c2, 0xb8a08a], ROOFS = [0x8a3f2a, 0x5a6068, 0x76543a, 0x96492f], BOXES = [0x9a3a28, 0x2b6086, 0x4b7038, 0xb89038, 0x737678], GLASS = 0x1c262e;
  const BRICKS = [0xa4553c, 0x96614a, 0xb0714e], TRIM = 0xe6e0d2, DARK = 0x4a4038;
  function walls(x0, z0, x1, z1, y, h, t, color, doors, surf) { // doors: [side, width, height], sides 0 south, 1 north, 2 west, 3 east
    for (let s = 0; s < 4; s++) {
      const door = doors.find(d => d[0] === s), alongX = s < 2, a = alongX ? x0 : z0, b = alongX ? x1 : z1, c = s === 0 ? z0 : s === 1 ? z1 - t : s === 2 ? x0 : x1 - t;
      const piece = (p, q, y0, y1) => alongX ? block(p, y0, c, q, y1, c + t, color, true, surf) : block(c, y0, p, c + t, y1, q, color, true, surf);
      if (!door) { piece(a, b, y, y + h); continue; }
      const m = (a + b) / 2, w = door[1] / 2;
      piece(a, m - w, y, y + h); piece(m + w, b, y, y + h); piece(m - w, m + w, y + door[2], y + h);
    }
  }
  // thin things on the outside of side s of a building, u along the wall and d out from it: looks only
  // on low only the front of a thin piece is drawn
  const facade = (x0, z0, x1, z1, s) => (u0, u1, y0, y1, d0, d1, color, surf = S.plain) => {
    const front = [5, 4, 1, 0][s], seen = !rich && d1 - d0 < 0.2 ? f => f === front : f => f !== (front ^ 1);
    if (s === 0) block(u0, y0, z0 - d1, u1, y1, z0 - d0, color, false, surf, seen); else if (s === 1) block(u0, y0, z1 + d0, u1, y1, z1 + d1, color, false, surf, seen);
    else if (s === 2) block(x0 - d1, y0, u0, x0 - d0, y1, u1, color, false, surf, seen); else block(x1 + d0, y0, u0, x1 + d1, y1, u1, color, false, surf, seen);
  };
  const glass = (x0, z0, x1, z1, y0, y1, gap, w, trim) => { // painted windows along the walls
    for (let s = 0; s < 4; s++) {
      const F = facade(x0, z0, x1, z1, s), a = s < 2 ? x0 : z0, b = s < 2 ? x1 : z1;
      for (let u = a + gap / 2; u < b - 1; u += gap) {
        F(u - w, u + w, y0, y1, 0, 0.03, GLASS, S.glass);
        F(u - w - 0.09, u + w + 0.09, y1, y1 + 0.12, 0, 0.08, trim); F(u - w - 0.15, u + w + 0.15, y0 - 0.1, y0, 0, 0.14, trim);
      }
    }
  };
  const ring = (x0, z0, x1, z1, y0, y1, out, color, surf) => { for (let s = 0; s < 4; s++) facade(x0, z0, x1, z1, s)((s < 2 ? x0 : z0) - out, (s < 2 ? x1 : z1) + out, y0, y1, 0, out, color, surf); };
  const doorway = (x0, z0, x1, z1, y, [s, w, h], trim) => { // the frame round a door
    const F = facade(x0, z0, x1, z1, s), m = s < 2 ? (x0 + x1) / 2 : (z0 + z1) / 2;
    F(m - w / 2 - 0.13, m - w / 2, y, y + h, 0, 0.07, trim, S.planks); F(m + w / 2, m + w / 2 + 0.13, y, y + h, 0, 0.07, trim, S.planks); F(m - w / 2 - 0.13, m + w / 2 + 0.13, y + h, y + h + 0.14, 0, 0.09, trim, S.planks);
  };
  const pick = (r, list) => list[Math.floor(r() * list.length)], spots = []; // spots: where loot lies
  function crate(x0, y0, z0, x1, y1, z1) { // the battens on a crate
    for (const [a, b] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) block(a - 0.03, y0, b - 0.03, a + 0.03, y1, b + 0.03, 0x5a4230, false, S.planks);
    ring(x0, z0, x1, z1, y1 - 0.09, y1 + 0.01, 0.025, 0x5a4230, S.planks);
    ST.crate(K, x0, y0, z0, x1, y1, z1);
  }
  const box1 = (x, y, z, h, tall) => piece(x, z, y, 90, () => { block(x - h, y, z - h, x + h, y + tall, z + h, 0x8d6a44, true, S.planks); crate(x - h, y, z - h, x + h, y + tall, z + h); });
  const ladders = [], moorings = [], K = { rich, shape, stop, soft, turn, hard, strut, ladder: L => ladders.push(L), block, piece, pane, roof, spots, moorings, box1, shed: (...a) => shed(...a), containers: (...a) => containers(...a), enter: b => nav.add(b), door: (x, y, z, shut, ajar, open) => { const d = { x, y, z, shut, ajar, open, start: open }; shut.door = ajar.door = d; doors.push(d); file(doorAt, key(Math.floor((x + HALF) / G), Math.floor((z + HALF) / G)), d); } };
  function shed(r, cx, cz, w, d, y) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, side = Math.floor(r() * 4);
    block(x0 - 0.2, y - 0.8, z0 - 0.2, x1 + 0.2, y, z1 + 0.2, 0x7d786e);
    const wall = pick(r, [0x8f9a98, 0x9a7a5c, 0x6f8476]), doors = [[side, 4.2, 4.2], [side ^ 1, 1.3, 2.2]];
    walls(x0, z0, x1, z1, y, 5.6, 0.3, wall, doors, S.metal);
    for (const door of doors) doorway(x0, z0, x1, z1, y, door, 0x54524c);
    ST.shedTrim(K, x0, z0, x1, z1, y, side);
    for (const [a, b] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) block(a - 0.1, y, b - 0.1, a + 0.1, y + 5.6, b + 0.1, 0x5e605d, false, S.metal);
    for (let s = 0; s < 4; s++) { const F = facade(x0, z0, x1, z1, s); for (let u = (s < 2 ? x0 : z0) + 2; u < (s < 2 ? x1 : z1) - 1.5; u += 3) F(u - 0.6, u + 0.6, y + 4.4, y + 5, 0, 0.04, GLASS, S.glass); }
    block(x0 - 0.3, y + 5.6, z0 - 0.3, x1 + 0.3, y + 5.9, z1 + 0.3, 0x6a6e6c, true, S.metal);
    ring(x0 - 0.3, z0 - 0.3, x1 + 0.3, z1 + 0.3, y + 5.86, y + 6, 0.06, 0x4c4e4c, S.metal);
    for (let k = 0; k < 3; k++) { const x = x0 + 1.5 + r() * (w - 3), z = z0 + 1.5 + r() * (d - 3); box1(x, y, z, 0.6, 1.1); }
    spots.push({ x: cx - w / 4, y, z: cz }, { x: cx + w / 4, y, z: cz + 1 });
    for (let s = 0; s < 4; s++) for (const k of [-1, 1]) { // racks, a bench and drums by the walls without doors, so none makes a pocket
      if (s === side || s === (side ^ 1)) continue;
      const along = (s < 2 ? w : d) / 2 - 1.9, u = s < 2 ? cx + k * along : s === 2 ? x0 + 0.3 : x1 - 0.3, v = s > 1 ? cz + k * along : s === 0 ? z0 + 0.3 : z1 - 0.3;
      const T = A.stand(K, FLAT, y, u, v, [2, 0, 3, 1][s]), what = (s * 2 + (k + 1) / 2 + Math.floor(w * 7)) % 4;
      if (what < 2) A.shelving(T, 2.2, 2.2, 0.55, true, 160); else if (what === 2) A.workbench(T, 2.2); else { A.barrel(T, -0.5, 0.35); A.barrel(T, 0.2, 0.33); }
    }
    for (const a of [-w / 4, w / 4]) for (const c of [-d / 4, d / 4]) A.pendant(K, cx + a, y, cz + c, 5.5, true);
    A.litter(K, x0 + 0.8, z0 + 0.8, x1 - 0.8, z1 - 0.8, y, 24);
  }
  function containers(r, cx, cz, y) { // some stacked
    for (let k = 0, n = 1 + Math.floor(r() * 4); k < n; k++) {
      const along = r() < 0.5, x = cx + (r() - 0.5) * 10, z = cz + (r() - 0.5) * 10, hx = along ? 3.05 : 1.22, hz = along ? 1.22 : 3.05;
      const y0 = k && r() < 0.4 ? floor(x, z, y + 3) : y, color = pick(r, BOXES), rib = new THREE.Color(color).multiplyScalar(0.6);
      block(x - hx, y0, z - hz, x + hx, y0 + 2.6, z + hz, color, true, S.metal);
      for (const [a, b] of [[x - hx, z - hz], [x + hx, z - hz], [x - hx, z + hz], [x + hx, z + hz]]) block(a - 0.07, y0, b - 0.07, a + 0.07, y0 + 2.62, b + 0.07, rib, false, S.metal);
      ring(x - hx, z - hz, x + hx, z + hz, y0 + 2.45, y0 + 2.62, 0.04, rib, S.metal); ring(x - hx, z - hz, x + hx, z + hz, y0, y0 + 0.16, 0.04, rib, S.metal);
      const F = facade(x - hx, z - hz, x + hx, z + hz, along ? 3 : 1), m = along ? z : x; // the doors at one end
      for (const u of [-0.55, -0.12, 0.12, 0.55]) F(m + u - 0.025, m + u + 0.025, y0 + 0.16, y0 + 2.45, 0, 0.05, 0xb8b6ae, S.metal);
      ST.container(K, x, y0, z, along, color);
    }
    spots.push({ x: cx + 7, y: height(cx + 7, cz), z: cz });
  }
  const house = (r, x, z, y, turn) => {
    const brick = r() < 0.4, floors = r() < 0.45 ? 2 : 1;
    building(K, r, { x, z, y, turn, floors, w: 8 + r() * 3, d: 9 + r() * 3, wall: pick(r, brick ? BRICKS : WALLS), surf: brick ? S.brick : S.plaster, trim: r() < 0.7 ? TRIM : DARK, roofColor: pick(r, ROOFS), back: r() < 0.6 });
  };
  const tower = (r, x, z, y, turn) => {
    const brick = r() < 0.5;
    building(K, r, { x, z, y, turn, floors: 2 + Math.floor(r() * 2), w: 9 + r() * 2, d: 9 + r() * 2, wall: pick(r, brick ? BRICKS : WALLS), surf: brick ? S.brick : S.concrete, roof: 'flat', back: true });
  };
  // each town is a place of its own: the biggest keeps the mix, the others are a works, barracks and villages
  [...towns].sort((a, b) => b.r - a.r).forEach((t, i) => [t.kind, t.name] = [['city', 'Central'], ['factory', 'Ironworks'], ['base', 'Fort Ash'], ['village', 'Millbrook'], ['city', 'Crossing'], ['village', 'Oakvale'], ['factory', 'Kilns'], ['village', 'Hollow']][i]);
  for (const t of towns) {
    const r = random(seed + Math.round(t.x * 7 + t.z * 13)), n = Math.floor(t.r / 26), y = t.y + 0.3;
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
      if (!a || !b) continue; // the two main streets
      const x = t.x + a * 26 + (r() - 0.5) * 4, z = t.z + b * 26 + (r() - 0.5) * 4, k = r();
      if (Math.hypot(x - t.x, z - t.z) > t.r) continue;
      const front = Math.abs(a) < Math.abs(b) ? (a > 0 ? 3 : 1) : (b > 0 ? 0 : 2); // the door towards the nearer main street
      if (t.kind !== 'city') LOTS[t.kind](K, r, x, z, y, front);
      else if (k < 0.55) house(r, x, z, y, front);
      else if (k < 0.7) shed(r, x, z, 14 + r() * 4, 15 + r() * 4, y);
      else if (k < 0.82) tower(r, x, z, y, front);
      else containers(r, x, z, t.y);
    }
  }

  for (const b of bridges) { drawBridge(K, b); ST.bridgeTrim(K, b, DECK, SPAN); }
  for (const b of bridges) { // a boat tied up in the river a little way from each bridge
    const [line, k] = rivers.flatMap(l => l.map((p, k) => [l, k])).reduce((a, c) => Math.hypot(c[0][c[1]][0] - b.x, c[0][c[1]][1] - b.z) < Math.hypot(a[0][a[1]][0] - b.x, a[0][a[1]][1] - b.z) ? c : a);
    const spot = [3, -3, 4, -4].map(n => line[k + n] && [line[k + n], line[k + n - 1]]).find(q => q && height(...q[0]) < -1.5);
    if (spot) moorings.push({ x: spot[0][0], z: spot[0][1], yaw: Math.atan2(spot[0][0] - spot[1][0], spot[0][1] - spot[1][1]) });
  }
  if (site) harbour(K, random(seed + 557), site);
  for (const s of sites) buildSite(K, s, random(seed + 911 + Math.round(s.x)));

  // on the airfield: hangars, a control tower with the desk that calls the gunship, parked planes, fuel tanks
  if (field) {
    const { x: fx, z: fz } = field, y = field.y, r = random(seed + 556);
    for (let x = -190; x <= 190; x += 20) block(fx + x - 5, y + 0.01, fz - 0.35, fx + x + 5, y + 0.04, fz + 0.35, 0xe8e6dc, false);
    for (const hx of [fx - 125, fx - 80]) {
      const x0 = hx - 17, x1 = hx + 17, z0 = fz + 30, z1 = fz + 56;
      walls(x0, z0, x1, z1, y, 11, 0.4, 0x8d9794, [[0, 22, 9], [1, 1.3, 2.2]], S.metal);
      block(x0 - 0.4, y + 11, z0 - 0.4, x1 + 0.4, y + 11.5, z1 + 0.4, 0x6a706e, true, S.metal);
      for (let k = 0; k < 3; k++) block(hx - 12 + k * 9, y, z1 - 5, hx - 10 + k * 9, y + 1.2, z1 - 2, 0x8d6a44, true, S.planks);
      spots.push({ x: hx - 6, y, z: z1 - 8 }, { x: hx + 7, y, z: z0 + 9 });
      for (let k = 0; k < 2; k++) { // along the side walls: benches, racks and drums
        A.workbench(A.stand(K, FLAT, y, x0 + 0.4, z0 + 7 + k * 8, 3), 2.4); A.shelving(A.stand(K, FLAT, y, x1 - 0.4, z0 + 7 + k * 8, 1), 2.6, 2.4, 0.6, true, 160);
        A.barrel(A.stand(K, FLAT, y, x0 + 0.4, z0 + 11 + k * 8, 3), 0, 0.4); A.lockers(A.stand(K, FLAT, y, x1 - 0.4, z0 + 11.5 + k * 8, 1), 1.8);
      }
      for (const a of [-8, 8]) for (const c of [8, 18]) A.pendant(K, hx + a, y, z0 + c, 10.9, true);
      block(x0, y, z0, x1, y + 0.012, z1, 0x8d897f, false, S.concrete);
      A.litter(K, x0 + 1, z0 + 1, x1 - 1, z1 - 1, y, 40);
    }
    const tx = fx + 45, tz = fz + 46, tw = 0xc9c3b4;
    block(tx - 4, y - 0.5, tz - 4, tx + 4, y + 6, tz + 4, tw);
    glass(tx - 4, tz - 4, tx + 4, tz + 4, y + 2, y + 4, 3, 0.6, TRIM);
    for (let i = 1; i <= 14; i++) block(tx - 6, y, tz + 4 - i * 0.55, tx - 4, y + i * 0.4, tz + 4 - (i - 1) * 0.55, 0x8f897d); // the stair up the west side
    block(tx - 6, y, tz - 6, tx + 1, y + 6, tz - 3.7, 0x8f897d); // the walkway to the door
    walls(tx - 4, tz - 4, tx + 4, tz + 4, y + 6, 1.1, 0.25, tw, [[0, 1.6, 1.1]], S.concrete);
    for (const [a, b] of [[tx - 4, tz - 4], [tx + 3.7, tz - 4], [tx - 4, tz + 3.7], [tx + 3.7, tz + 3.7]]) block(a, y + 7.1, b, a + 0.3, y + 8.8, b + 0.3, tw);
    block(tx - 4.3, y + 8.8, tz - 4.3, tx + 4.3, y + 9.1, tz + 4.3, 0x5b5b5b);
    block(tx + 0.3, y + 9.1, tz + 0.3, tx + 0.45, y + 13, tz + 0.45, 0x9a9a9a, false);
    ST.airTrim(K, tx, y + 9.1, tz);
    ST.towerTrim(K, tx, tz, y);
    block(tx + 1.6, y + 6, tz - 1.2, tx + 3.2, y + 6.9, tz + 1.2, 0x4a4f55); // the desk
    block(tx + 2.4, y + 6.9, tz - 0.9, tx + 2.5, y + 7.4, tz + 0.9, 0x5fd38a, false);
    field.desk = { x: tx + 1, y: y + 6, z: tz };
    field.tower = { x: tx, z: tz };
    for (const [px, pz] of [[fx - 20, fz + 32], [fx - 45, fz + 48]]) { // small parked planes, for cover
      block(px - 5, y + 0.6, pz - 1, px + 5, y + 2.4, pz + 1, 0xb9bcbc); block(px + 0.5, y + 1.7, pz - 6, px + 2.5, y + 2, pz + 6, 0xa7aaaa); block(px - 5, y + 2.4, pz - 0.15, px - 3.5, y + 4.2, pz + 0.15, 0xa7aaaa);
    }
    containers(r, fx + 75, fz + 40, y); containers(r, fx - 160, fz + 22, y);
    field.tanks = [0, 1, 2].map(k => ({ x: fx + 110 + k * 11, z: fz + 48, y, r: 3.8, h: 7 }));
    for (const t of field.tanks) post({ x: t.x, z: t.z, r: t.r, y, top: y + t.h });
    field.park = { x: fx + 10, y, z: fz + 24 };
  }

  // a buy station in each town, by the crossing
  const stations = towns.map(t => { const x = t.x + 5, z = t.z + 5, y = floor(x, z, t.y + 2); block(x - 0.45, y, z - 0.3, x + 0.45, y + 1.9, z + 0.3, 0x2f3a33); block(x - 0.32, y + 1.05, z + 0.3, x + 0.32, y + 1.7, z + 0.36, 0x5fd38a, false); return { x, y, z }; });
  ST.roadside(K, { towns, roads, height, road, clear: (x, z, sign) => height(x, z) > 1.5 && !onSite(sites, x, z, 10) && !inField(x, z, 40) && (sign || !town(x, z, 6)) && !bridges.some(b => Math.hypot(b.x - x, b.z - z) < SPAN + 8) });
  // lamps for the night: by each buy station, round the towns, and a bulb in some of the rooms (night.js lights them)
  const lamps = [], post1 = (x, z) => {
    const y = height(x, z);
    if (y < 0.3 || floor(x, z, y + 30) > y + 0.1 || road(x, z) < 4.5) return; // not in the sea, in a house or on a road
    ST.lampPost(K, x, y, z);
    lamps.push({ x, y: y + 3.12, z, floor: y + 0.3, r: 5 });
  };
  for (const t of stations) post1(t.x - 2, t.z + 1);
  for (const t of towns) for (let k = 0; k < 10; k++) { const a = k * 2.4 + 0.8, r = t.r * (0.25 + 0.07 * k); post1(t.x + Math.sin(a) * r, t.z + Math.cos(a) * r); }
  spots.forEach((sp, k) => {
    if (k % 3) return;
    const up = ray(va.set(sp.x, sp.y + 0.6, sp.z), vb.set(0, 1, 0), 5);
    if (up.what === 'wall') lamps.push({ x: sp.x, y: sp.y + 0.6 + up.t - 0.12, z: sp.z, floor: sp.y + 0.2, r: 2.6 });
  });

  // the jail: a ruined washroom on a platform out at sea, where the fallen fight for a second chance (jail.js)
  const jail = { x: HALF - 140, y: 1.5, z: -(HALF - 140) };
  jail.a = { x: jail.x - 15, z: jail.z }; jail.b = { x: jail.x + 15, z: jail.z };
  block(jail.x - 18.4, -18, jail.z - 15.1, jail.x + 18.4, jail.y, jail.z + 12.4, 0x8a8a84);
  const room = makeJail(jail, b => { solid([...b, null]); });
  jail.seats = room.seats; jail.room = room.mesh;
  const JS = 0.5, JX = 72, JZ = 48, steps = new Int16Array(JX * JZ);
  let shut = null, goalAt = -1;
  const jcell = q => clamp(Math.floor((q.x - jail.x + 18) / JS), 0, JX - 1) + JX * clamp(Math.floor((q.z - jail.z + 12) / JS), 0, JZ - 1);
  const jmid = c => ({ x: jail.x - 18 + (c % JX + 0.5) * JS, z: jail.z - 12 + (Math.floor(c / JX) + 0.5) * JS });
  const jnext = c => [c % JX ? c - 1 : -1, c % JX < JX - 1 ? c + 1 : -1, c - JX, c + JX < steps.length ? c + JX : -1].filter(n => n >= 0);
  jail.way = (p, g) => { // for bots: the next bit of the shortest way across the room's floor, round what is in it
    shut ??= Array.from({ length: steps.length }, (_, c) => { const m = jmid(c), q = va.set(m.x, jail.y, m.z); push(q, 0.38, 1.8); return Math.hypot(q.x - m.x, q.z - m.z) > 0.01; });
    const to = jcell(g);
    if (to !== goalAt) {
      goalAt = to; steps.fill(32767); steps[to] = 0;
      for (let q = [to], k = 0; k < q.length; k++) for (const n of jnext(q[k])) if (steps[n] === 32767 && !shut[n]) { steps[n] = steps[q[k]] + 1; q.push(n); }
    }
    let c = jcell(p);
    for (let k = 0; k < 2; k++) c = jnext(c).reduce((a, n) => steps[n] < steps[a] ? n : a, c);
    return steps[c] ? jmid(c) : g;
  };

  // trees, plants and rocks, thick in the forests
  for (let ci = 0; ci < N / CHUNK; ci++) for (let cj = 0; cj < N / CHUNK; cj++) {
    const r = random(seed * 977 + ci * 31 + cj), x0 = ci * CHUNK * CELL - HALF, z0 = cj * CHUNK * CELL - HALF;
    for (let k = 0; k < 650; k++) {
      const x = x0 + r() * CHUNK * CELL, z = z0 + r() * CHUNK * CELL, h = height(x, z);
      if (h < 2.5 || town(x, z, 12) || road(x, z) < 6) continue;
      const slope = Math.abs(height(x + 2, z) - h) + Math.abs(height(x, z + 2) - h), p = r(), turn = r() * 6.3;
      const rock = s => { put('rock', x, h - 0.3 * s, z, turn, s); post({ x, z, r: s * 1.05, y: h, top: h + s * 0.5 }); };
      if (slope > 2.4) { if (p < 0.3) rock(0.8 + r() * 2.2); continue; }
      const forest = smooth(0.45, 0.62, fbm(x / 200, z / 200, seed + 21)); // thick woods, and lone trees in the fields
      if (p < 0.05 + forest * 0.8) {
        const s = 0.75 + r() * 0.6;
        put(h > 60 || r() < 0.45 ? 'pine' : 'oak', x, h - 0.2, z, turn, s);
        post({ x, z, r: 0.3 * s, y: h, top: h + 8 * s });
      } else if (p < 0.62) { const q = r(); put(q < 0.3 ? 'bush' : q < 0.5 ? 'fern' : q < 0.7 ? 'shrub' : q < 0.92 ? 'clump' : 'flowers', x, h - 0.05, z, turn, 0.7 + r() * 0.7); }
      else if (p < 0.64 && forest > 0.3) put('log', x, h - 0.1, z, turn, 0.8 + r() * 0.4);
      else if (p < 0.68) rock(0.4 + r() * 0.8);
    }
  }

  // ---------- the ground ----------
  const grassAt = new Float32Array(N * N * 4); // per cell: grass (1), thin town grass (2) or none, and the ground's colour
  const MAP = 512, splat = new Uint8Array(MAP * MAP * 4); // r: metres to a road / 8, g: town, b: runway, a: woods
  for (let j = 0; j < MAP; j++) for (let i = 0; i < MAP; i++) {
    const x = (i + 0.5) / MAP * SIZE - HALF, z = (j + 0.5) / MAP * SIZE - HALF;
    let way = road(x, z), built = inField(x, z) ? 1 : 0;
    for (const t of towns) { const d = Math.hypot(x - t.x, z - t.z); if (d > t.r + 14) continue; built = Math.max(built, 1 - smooth(t.r - 4, t.r + 14, d)); if (d < t.r) way = Math.min(way, Math.abs(x - t.x), Math.abs(z - t.z)); }
    splat.set([clamp(way / 8, 0, 1) * 255, built * 255, runway(x, z) ? 255 : 0, smooth(0.45, 0.62, fbm(x / 200, z / 200, seed + 21)) * 255], (j * MAP + i) * 4);
  }
  const lookup = (px, size) => Object.assign(new THREE.DataTexture(px, size, size), { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
  const deep = new Uint8Array(W * W * 4);
  H.forEach((h, k) => deep.fill(clamp((h + 16) / 32, 0, 1) * 255, k * 4, k * 4 + 4));
  const GLAZE = new THREE.MeshPhongMaterial({ color: 0x9cc3d6, specular: 0xffffff, shininess: 90, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide });
  const M = materials({ rich, size: rich ? 512 : 256, map: lookup(splat, MAP), depth: lookup(deep, W), half: HALF });

  const group = new THREE.Group(), c = new THREE.Color();
  group.add(room.mesh);
  // small numbers, to spare a phone's memory
  const small = (T, l, k) => { const a = new T(l.length); for (let i = 0; i < l.length; i++) a[i] = Math.min(1, l[i]) * k; return a; }; // a loop: map() took most of the time
  const PACK = { position: l => new THREE.Float32BufferAttribute(l, 3), color: l => new THREE.BufferAttribute(small(Uint16Array, l, 65535), 3, true), normal: l => new THREE.BufferAttribute(small(Int8Array, l, 127), 3, true), surf: l => new THREE.Uint8BufferAttribute(l, 1), uv: l => new THREE.BufferAttribute(small(Uint8Array, l, 255), 2, true) };
  const geometry = lists => { const g = new THREE.BufferGeometry(); for (const [name, list] of Object.entries(lists)) g.setAttribute(name, PACK[name](list)); g.computeBoundingSphere(); return g; };
  const H_ = (i, j) => H[clamp(j, 0, N) * W + clamp(i, 0, N)];
  for (let ci = 0; ci < N / CHUNK; ci++) for (let cj = 0; cj < N / CHUNK; cj++) {
    const p = [], col = [], nor = [], v = (i, j) => [i * CELL - HALF, H[j * W + i], j * CELL - HALF, i, j];
    const meadow = (x, y, z) => c.copy(COL.grass).lerp(COL.grass2, smooth(0.4, 0.6, fbm(x / 90, z / 90, seed + 13))).lerp(COL.dry, smooth(60, 130, y) * 0.8);
    for (let j = cj * CHUNK; j < (cj + 1) * CHUNK; j++) for (let i = ci * CHUNK; i < (ci + 1) * CHUNK; i++) {
      const a = v(i, j), b = v(i + 1, j), cc = v(i, j + 1), d = v(i + 1, j + 1);
      for (const [k, t] of [[0, [a, cc, b]], [1, [b, cc, d]]]) {
        va.fromArray(t[0]); vb.fromArray(t[1]).sub(va); vc.fromArray(t[2]).sub(va);
        const ny = vb.cross(vc).normalize().y, x = (t[0][0] + t[1][0] + t[2][0]) / 3, h = (t[0][1] + t[1][1] + t[2][1]) / 3, z = (t[0][2] + t[1][2] + t[2][2]) / 3;
        if (!k && h >= 2.3 && ny >= 0.74 && !(h > 150 && ny > 0.82) && !town(x, z, 9) && !runway(x, z) && road(x, z) > 7) { meadow(x, h, z); grassAt.set([1, c.r, c.g, c.b], (j * N + i) * 4); }
        else if (!k && h >= 2.3 && ny >= 0.9 && town(x, z, 9) && !inField(x, z, 9) && !onSite(sites, x, z, 9)) { meadow(x, h, z).lerp(COL.dry, 0.6); grassAt.set([2, c.r, c.g, c.b], (j * N + i) * 4); }
        for (const [px, py, pz, gi, gj] of t) { // smooth light and colour, so the grid does not show
          p.push(px, py, pz); meadow(px, py, pz); col.push(c.r, c.g, c.b);
          va.set(H_(gi - 1, gj) - H_(gi + 1, gj), 2 * CELL, H_(gi, gj - 1) - H_(gi, gj + 1)).normalize(); nor.push(va.x, va.y, va.z);
        }
      }
    }
    const chunk = new THREE.Group(), ground = new THREE.Mesh(geometry({ position: p, color: col, normal: nor }), M.ground), m = meshes[cj * (N / CHUNK) + ci];
    ground.receiveShadow = true; chunk.add(ground);
    if (m.p.length) { const props = new THREE.Mesh(geometry({ position: m.p, color: m.c, normal: m.n, surf: m.s }), M.prop); props.castShadow = props.receiveShadow = true; chunk.add(props); m.pa = props.geometry.attributes.position; }
    if (m.q.p.length) { const f = chunk.userData.inner = new THREE.Mesh(geometry({ position: m.q.p, color: m.q.c, normal: m.q.n, surf: m.q.s }), M.prop); f.receiveShadow = true; chunk.add(f); m.qa = f.geometry.attributes.position; }
    if (m.g.length) { const g = geometry({ position: m.g }); g.computeVertexNormals(); const panes = chunk.userData.panes = new THREE.Mesh(g, GLAZE); chunk.add(panes); m.ga = g.attributes.position; }
    Object.assign(chunk.userData, { x: (ci + 0.5) * CHUNK * CELL - HALF, z: (cj + 0.5) * CHUNK * CELL - HALF });
    if (m.lp.length) { const leaves = new THREE.Mesh(geometry({ position: m.lp, color: m.lc, normal: m.ln, uv: m.lu }), M.leaf); leaves.castShadow = leaves.receiveShadow = true; chunk.add(leaves); chunk.userData.leaves = leaves; }
    group.add(chunk);
  }
  for (const m of meshes) m.p = m.c = m.n = m.s = m.g = m.q = m.lp = m.lc = m.ln = m.lu = null; // the lists are on the card now
  meshes.length = 0;
  for (const P of pieces) for (const k of ['p', 'g', 'q']) if (P[k][1] > P[k][0]) (P.keep ??= {})[k] = P.m[k + 'a'].array.slice(...P[k]);

  // ---------- the fine parts, made when first near ----------
  const lathe = (m, [x, y, z], rings, color, surf, sides) => {
    tmp.set(color);
    const vert = (a, r, h, nr, ny) => { m.p.push(x + Math.cos(a) * r, y + h, z + Math.sin(a) * r); m.n.push(Math.cos(a) * nr, ny, Math.sin(a) * nr); m.c.push(tmp.r, tmp.g, tmp.b); m.s.push(surf); };
    for (let i = 0; i + 1 < rings.length; i++) {
      const [r0, h0] = rings[i], [r1, h1] = rings[i + 1], l = Math.hypot(r1 - r0, h1 - h0) || 1, nr = (h1 - h0) / l, ny = (r0 - r1) / l;
      for (let k = 0; k < sides; k++) {
        const a = k / sides * Math.PI * 2, b = (k + 1) / sides * Math.PI * 2;
        vert(a, r0, h0, nr, ny); vert(a, r1, h1, nr, ny); vert(b, r1, h1, nr, ny); vert(a, r0, h0, nr, ny); vert(b, r1, h1, nr, ny); vert(b, r0, h0, nr, ny);
      }
    }
  };
  function hide(P, c) { c.mesh.geometry.attributes.position.array.fill(0, ...P.at.get(c).range); }
  function make(c) {
    const m = { p: [], n: [], c: [], s: [] }, seen = new Map(); // seen: piece -> where its parts lie
    for (let i = 0; i < c.parts.length;) {
      const P = c.parts[i].P, from = m.p.length;
      for (; i < c.parts.length && c.parts[i].P === P; i++) {
        const q = c.parts[i];
        if (q.b) cube(m, ...q.b, q.color, q.surf); else if (q.geo) mould(m, q.geo, q.m, q.color, q.surf); else lathe(m, q.at, q.rings, q.color, q.surf, q.sides);
      }
      if (P) seen.set(P, [from, m.p.length]); // a piece is built in one go, so its parts lie together
    }
    c.mesh = new THREE.Mesh(geometry({ position: m.p, color: m.c, normal: m.n, surf: m.s }), M.prop);
    c.mesh.receiveShadow = true; fineGroup.add(c.mesh);
    for (const [P, range] of seen) {
      (P.at ??= new Map()).set(c, { range, keep: c.mesh.geometry.attributes.position.array.slice(...range) });
      if (P.off) hide(P, c);
    }
  }
  const fineGroup = new THREE.Group(), NEAR = rich ? 55 : 28;
  function detail(x, z, far = NEAR) {
    for (const c of cells.values()) {
      const near = Math.hypot(c.x - x, c.z - z) < far + CELLS * 0.7;
      if (near && !c.mesh) make(c);
      if (c.mesh) c.mesh.visible = near;
    }
  }

  // ---------- doors, windows and what breaks ----------
  function show(P, on) {
    P.off = !on;
    for (const c of P.fine ?? []) {
      const at = P.at?.get(c);
      if (!at) continue;
      const a = c.mesh.geometry.attributes.position;
      if (on) a.array.set(at.keep, at.range[0]); else hide(P, c);
      a.addUpdateRange(at.range[0], at.range[1] - at.range[0]); a.needsUpdate = true;
    }
    for (const b of P.boxes) { b[1] = on ? b.low : -1e4; b[4] = on ? b.high : -1e4; }
    for (const k in P.keep) {
      const a = P.m[k + 'a'], [from, to] = P[k];
      if (on) a.array.set(P.keep[k], from); else a.array.fill(0, from, to);
      a.addUpdateRange(from, to - from); a.needsUpdate = true;
    }
  }
  let told = () => {}; // who to tell when something gives way
  const watch = f => told = f;
  const swing = (d, open = !d.open) => { if (d.broken) return; d.open = open; show(d.shut, !open); show(d.ajar, open); };
  const smash = (P, list) => {
    P.gone = true; show(P, false);
    if (P.door) { P.door.broken = true; show(P.door.shut, false); show(P.door.ajar, false); }
    const info = { x: P.x, y: P.y, z: P.z, mat: P.boxes[0]?.[6], box: P.boxes[0] };
    list.push(info); told(info);
  };
  // a bullet's way, w from ray, stopped at t: it breaks the glass before that and wears at what it stops in
  function shot(w, t, dmg) {
    const broke = [];
    for (const g of w.glass) if (g.t < t && !g.piece.gone) smash(g.piece, broke);
    const P = w.box?.[7];
    if (P && !P.gone && t > w.t - 1e-6 && (P.hp -= dmg) <= 0) smash(P, broke);
    return broke;
  }
  function blast(at, r) {
    const broke = [];
    for (const P of pieces) if (!P.gone && Math.abs(P.x - at.x) < r && Math.abs(P.z - at.z) < r && Math.hypot(P.x - at.x, P.y - at.y, P.z - at.z) < r) smash(P, broke);
    for (const P of pieces) if (!P.gone && P.boxes[0]?.[6] === 'glass' && Math.hypot(P.x - at.x, P.y - at.y, P.z - at.z) < r * 2.2) told({ crack: true, box: P.boxes[0] }); // further off a pane only stars
    return broke;
  }
  function reset() { // as it was made
    for (const P of pieces) { P.hp = P.max; if (P.gone) { P.gone = false; show(P, true); } }
    for (const d of doors) { d.broken = false; swing(d, d.start); }
  }
  function ram(p, r) { // something heavy at speed goes through wood
    const broke = [];
    near(boxes, p.x, p.z, b => { if (b[6] === 'wood' && b[7] && !b[7].gone && b[1] < p.y + 1.2 && b[4] > p.y + STEP && Math.hypot(p.x - clamp(p.x, b[0], b[3]), p.z - clamp(p.z, b[2], b[5])) < r) smash(b[7], broke); });
    return broke;
  }
  // the door in reach of someone at p, looking along yaw
  function door(p, yaw) {
    let best = null, bd = 1.9;
    near(doorAt, p.x, p.z, d => {
      const dx = d.x - p.x, dz = d.z - p.z, far = Math.hypot(dx, dz);
      if (!d.broken && far < bd && Math.abs(d.y - p.y) < 1.2 && (far < 0.9 || (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / far > 0.35)) { best = d; bd = far; }
    });
    return best;
  }
  const open = p => near(doorAt, p.x, p.z, d => { if (!d.open && !d.broken && Math.abs(d.y - p.y) < 1.2 && Math.hypot(d.x - p.x, d.z - p.z) < 1.3) swing(d, true); });
  group.add(fineGroup);
  reset();

  const water = new THREE.Mesh(new THREE.PlaneGeometry(SIZE * 3, SIZE * 3, 150, 150).rotateX(-Math.PI / 2), M.water);

  // moves an upright body of radius r and height tall (feet at p.y) out of walls and trunks
  function push(p, r, tall) {
    const lo = p.y + STEP, hi = p.y + tall;
    near(boxes, p.x, p.z, b => {
      if (b[4] <= lo || b[1] >= hi) return;
      const dx = p.x - clamp(p.x, b[0], b[3]), dz = p.z - clamp(p.z, b[2], b[5]), d2 = dx * dx + dz * dz;
      if (d2 >= r * r) return;
      if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; return; }
      const e = [p.x - b[0], b[3] - p.x, p.z - b[2], b[5] - p.z], m = Math.min(...e);
      if (m === e[0]) p.x = b[0] - r; else if (m === e[1]) p.x = b[3] + r; else if (m === e[2]) p.z = b[2] - r; else p.z = b[5] + r;
    });
    near(posts, p.x, p.z, c => {
      if (c.top <= lo || c.y >= hi) return;
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
      if (d < m && d > 1e-6) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; }
    });
  }
  // the first thing a ray from o along the unit vector d hits within max: { t, what }
  function ray(o, d, max) {
    let best = max, what = null, box = null;
    const glassed = [], seen = new Set(), slab = b => {
      let t0 = 0, t1 = Infinity;
      for (let a = 0; a < 3; a++) {
        const oa = a ? a > 1 ? o.z : o.y : o.x, da = a ? a > 1 ? d.z : d.y : d.x;
        if (Math.abs(da) < 1e-9) { if (oa < b[a] || oa > b[a + 3]) return Infinity; continue; }
        let p = (b[a] - oa) / da, q = (b[a + 3] - oa) / da;
        if (p > q) [p, q] = [q, p];
        t0 = Math.max(t0, p); t1 = Math.min(t1, q);
        if (t0 > t1) return Infinity;
      }
      return t0;
    };
    for (let s = 0; s <= max + G && s <= best + G; s += G / 2) {
      const x = o.x + d.x * Math.min(s, max), z = o.z + d.z * Math.min(s, max);
      near(boxes, x, z, b => {
        if (seen.has(b)) return; seen.add(b); const t = slab(b);
        if (t >= best) return;
        if (b[6] === 'glass') glassed.push({ t, piece: b[7] }); // sight and bullets go through it
        else { best = t; what = 'wall'; box = b; }
      });
      near(posts, x, z, c => {
        if (seen.has(c)) return; seen.add(c);
        const fx = o.x - c.x, fz = o.z - c.z, a = d.x * d.x + d.z * d.z, b = fx * d.x + fz * d.z, q = b * b - a * (fx * fx + fz * fz - c.r * c.r);
        if (a < 1e-9 || q < 0) return;
        const t = (-b - Math.sqrt(q)) / a, y = o.y + d.y * t;
        if (t >= 0 && t < best && y >= c.y && y <= c.top) { best = t; what = 'tree'; }
      });
    }
    for (let t = 0.5, prev = 0; prev < best; prev = t, t += 1) {
      const u = Math.min(t, best);
      if (o.y + d.y * u >= height(o.x + d.x * u, o.z + d.z * u)) continue;
      let a = prev, b = u;
      for (let k = 0; k < 12; k++) { const m = (a + b) / 2; if (o.y + d.y * m >= height(o.x + d.x * m, o.z + d.z * m)) a = m; else b = m; }
      best = b; what = 'ground';
      break;
    }
    const mat = what === 'wall' ? box[6] : what === 'tree' ? 'wood' : what === 'ground' ? 'earth' : null;
    return { t: best, what, mat, box: what === 'wall' ? box : null, glass: glassed };
  }

  // ---------- grass: tufts near the eye only, put down again as it moves, swaying in the wind ----------
  const TUFT = (() => {
    const p = [], col = [], rg = random(seed + 4242);
    for (let b = 0, n = rich ? 11 : 8; b < n; b++) { // thin blades leaning out, dark at the root and light at the tip
      const a = b / n * 6.3 + rg(), lean = 0.3 + rg() * 0.5, h = 0.18 + rg() * 0.22, w = 0.028, out = 0.06 + rg() * 0.28, ox = Math.sin(a) * out, oz = Math.cos(a) * out, tx = ox + Math.sin(a) * lean * h, tz = oz + Math.cos(a) * lean * h;
      const l = [ox - Math.cos(a) * w, 0, oz + Math.sin(a) * w], rr = [ox + Math.cos(a) * w, 0, oz - Math.sin(a) * w], t = [tx, h, tz];
      p.push(...l, ...rr, ...t, ...rr, ...l, ...t); // both faces, each lit from above (a double-sided material would darken the back)
      for (let f = 0; f < 2; f++) col.push(0.62, 0.66, 0.6, 0.62, 0.66, 0.6, 1.3, 1.28, 0.95);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); // lit as the ground is
    return g;
  })();
  const grassMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  grassMat.onBeforeCompile = sh => {
    sh.uniforms.uTime = time;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 gw = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);\nfloat gs = sin(uTime * 1.6 + gw.x * 0.19 + gw.z * 0.13) * 0.6 + sin(uTime * 3.1 + gw.x * 0.7) * 0.25 + max(0.0, sin(uTime * 0.8 - gw.x * 0.05 - gw.z * 0.03)) * 0.8;\ntransformed.xz += vec2(0.22, 0.12) * gs * position.y;');
  };
  const SPACE = 0.85, most = Math.ceil(Math.PI * (GRASS / SPACE) ** 2), grass = new THREE.InstancedMesh(TUFT, grassMat, most), gm = new THREE.Matrix4(), gq = new THREE.Quaternion(), gv = new THREE.Vector3(), gsz = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  grass.frustumCulled = false; grass.receiveShadow = true; grass.count = 0; grass.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  grass.setColorAt(0, c); group.add(grass);
  const pebble = new THREE.DodecahedronGeometry(1, 0).scale(1.25, 0.6, 1), most2 = Math.ceil(most / 6);
  const stones = new THREE.InstancedMesh(pebble, new THREE.MeshLambertMaterial({ flatShading: true }), most2), PEBBLE = [0x6e695f, 0x575046, 0x73664f, 0x5c5d58].map(h => new THREE.Color(h));
  stones.frustumCulled = false; stones.receiveShadow = true; stones.count = 0; stones.instanceMatrix.setUsage(THREE.DynamicDrawUsage); stones.setColorAt(0, c); group.add(stones);
  let grassX = 1e9, grassZ = 1e9;
  const plant = (x, z) => { // every 1.1 m a tuft, or not: each one always in the same place
    grassX = x; grassZ = z;
    let n = 0, stoned = 0;
    const i0 = Math.floor((x - GRASS) / SPACE), i1 = Math.ceil((x + GRASS) / SPACE), j0 = Math.floor((z - GRASS) / SPACE), j1 = Math.ceil((z + GRASS) / SPACE);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const gx = (i + hash(i, j, 61)) * SPACE, gz = (j + hash(i, j, 62)) * SPACE, d = Math.hypot(gx - x, gz - z);
      if (d > GRASS) continue;
      const ci = Math.floor((gx + HALF) / CELL), cj = Math.floor((gz + HALF) / CELL);
      if (ci < 0 || cj < 0 || ci >= N || cj >= N) continue;
      const o = (cj * N + ci) * 4;
      if (hash(i, j, 67) < 0.07 && stoned < most2) { // a stone or two, not in the sea, on a street or a floor
        const u = Math.floor((gx + HALF) / SIZE * MAP), v = Math.floor((gz + HALF) / SIZE * MAP), y = height(gx, gz);
        if (y > 0.2 && splat[(v * MAP + u) * 4] > 100 && floor(gx, gz, y) < y + 0.05 && !inField(gx, gz)) {
          const q = hash(i, j, 68), s = (0.035 + q * q * q * 0.15) * Math.min(1, (GRASS - d) / 8);
          gm.compose(gv.set(gx, y + s * 0.15, gz), gq.setFromAxisAngle(up, q * 40), gsz.setScalar(s));
          stones.setMatrixAt(stoned, gm); stones.setColorAt(stoned++, PEBBLE[Math.floor(hash(i, j, 69) * 4)]);
        }
      }
      if (!grassAt[o] || hash(i, j, 63) < 0.12) continue;
      let k = hash(i, j, 64), s = (0.8 + k * 0.8) * Math.min(1, (GRASS - d) / 10);
      if (grassAt[o] === 2) { // in town: here and there, never on a street or a floor
        const u = Math.floor((gx + HALF) / SIZE * MAP), v = Math.floor((gz + HALF) / SIZE * MAP), y = height(gx, gz);
        if (hash(i, j, 66) < 0.7 || splat[(v * MAP + u) * 4] < 215 || floor(gx, gz, y) > y + 0.05) continue;
        s *= 0.6;
      }
      gm.compose(gv.set(gx, height(gx, gz) - 0.03, gz), gq.setFromAxisAngle(up, k * 40), gsz.set(s, s * (0.8 + hash(i, j, 65) * 0.6), s));
      grass.setMatrixAt(n, gm);
      grass.setColorAt(n, c.setRGB(grassAt[o + 1], grassAt[o + 2], grassAt[o + 3]).multiplyScalar(0.92 + k * 0.2));
      if (++n >= most) break;
    }
    grass.count = n; grass.instanceMatrix.needsUpdate = true; grass.instanceColor.needsUpdate = true;
    stones.count = stoned; stones.instanceMatrix.needsUpdate = true; stones.instanceColor.needsUpdate = true;
  };

  const home = towns.reduce((a, b) => b.r > a.r ? b : a, towns[0] ?? { x: 0, z: 0, y: height(0, 0) });
  const cell = v => clamp(Math.floor((v + HALF) / CELL), 0, N - 1), grassy = (x, z) => grassAt[(cell(z) * N + cell(x)) * 4] > 0;
  return {
    detail, cells, grassy, rivers, bridges, moorings, sites, ladders, harbour: site, height, floor, push, ray, shot, blast, ram, watch, reset, door, swing, open, way: nav.way, doors, pieces, towns, roads, group, water, spots, stations, jail, lamps, field,
    spawn: { x: home.x, y: floor(home.x, home.z + 4, home.y + 1), z: home.z + 4 },
    show(x, z, dist, y = 0) {
      for (const ch of group.children) if (ch !== grass && ch !== stones && ch !== fineGroup) { const far = Math.hypot(ch.userData.x - x, ch.userData.z - z); ch.visible = far < dist + 182; if (ch.userData.leaves) ch.userData.leaves.visible = far < 330; if (ch.userData.panes) ch.userData.panes.visible = far < (rich ? 420 : 240); if (ch.userData.inner) ch.userData.inner.visible = far < (rich ? 460 : 300); }
      grass.visible = stones.visible = fineGroup.visible = y - height(x, z) < 40; // not from the air
      if (fineGroup.visible) detail(x, z);
      if (grass.visible && Math.hypot(x - grassX, z - grassZ) > 5) plant(x, z);
    },
    tick(dt) { time.value += dt; },
  };
}

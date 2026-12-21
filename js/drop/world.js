// The island, made from one seed: ground, water, trees, rocks, plants and towns.
// Also where you can stand and what stops you or a bullet.
import * as THREE from '../../vendor/three.js';

export const SIZE = 2048, CELL = 8, N = SIZE / CELL, CHUNK = 32, HALF = SIZE / 2, STEP = 0.45;
const W = N + 1, G = 16; // G: size of a cell of the lookup grid
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function noise(x, y, s) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const h00 = hash(i, j, s), h10 = hash(i + 1, j, s), h01 = hash(i, j + 1, s), h11 = hash(i + 1, j + 1, s);
  return h00 + (h10 - h00) * a + (h01 - h00) * b + (h00 - h10 - h01 + h11) * a * b;
}
const fbm = (x, y, s) => { let t = 0, a = 0.5; for (let k = 0; k < 4; k++, x *= 2.03, y *= 2.03, a /= 2) t += a * noise(x, y, s + k); return t / 0.9375; };
export const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const COL = Object.fromEntries(Object.entries({
  wet: 0x8a7b5a, sand: 0xb9a87d, grass: 0x5a7936, grass2: 0x4a682d, dry: 0x7f7c48, rock: 0x77726a, rock2: 0x8b867d, snow: 0xe8edf0, town: 0x868070, road: 0x5f5b53,
}).map(([k, v]) => [k, new THREE.Color(v)]));

export function makeWorld(seed = 7, { grass: GRASS = 55 } = {}) { // grass: how far the grass carpet reaches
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
  const road = (x, z) => roads.reduce((m, [ax, az, bx, bz]) => {
    const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    return Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }, Infinity);
  if (field) { const o = towns.reduce((a, b) => Math.hypot(b.x - field.x, b.z - field.z) < Math.hypot(a.x - field.x, a.z - field.z) ? b : a); roads.push([o.x, o.z, field.x, field.z + 40]); }
  const inField = (x, z, pad = 0) => !!field && Math.abs(x - field.x) < 230 + pad && Math.abs(z - field.z) < 60 + pad;
  const runway = (x, z) => !!field && Math.abs(x - field.x) < 210 && Math.abs(z - field.z) < 12;
  const town = (x, z, pad = 0) => towns.some(t => Math.hypot(x - t.x, z - t.z) < t.r + pad) || inField(x, z, pad);

  // ground height under any point, on the same triangles that are drawn
  function height(x, z) {
    const gx = clamp((x + HALF) / CELL, 0, N - 1e-6), gz = clamp((z + HALF) / CELL, 0, N - 1e-6);
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, o = j * W + i;
    const a = H[o], b = H[o + 1], c = H[o + W], d = H[o + W + 1];
    return fx + fz < 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }

  // things that block: boxes [x0, y0, z0, x1, y1, z1] and upright circles { x, z, r, y, top }
  const boxes = new Map(), posts = new Map(), key = (i, j) => i * 4096 + j;
  const cellsOf = (x0, z0, x1, z1, f) => { for (let i = Math.floor((x0 + HALF) / G); i <= Math.floor((x1 + HALF) / G); i++) for (let j = Math.floor((z0 + HALF) / G); j <= Math.floor((z1 + HALF) / G); j++) f(key(i, j)); };
  const file = (map, k, v) => (map.get(k) ?? map.set(k, []).get(k)).push(v);
  const solid = b => cellsOf(b[0], b[2], b[3], b[5], k => file(boxes, k, b));
  const post = c => cellsOf(c.x - c.r, c.z - c.r, c.x + c.r, c.z + c.r, k => file(posts, k, c));
  const near = (map, x, z, f) => { const i = Math.floor((x + HALF) / G), j = Math.floor((z + HALF) / G); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) map.get(key(i + a, j + b))?.forEach(f); };

  // where you stand: the ground, or the top of a box you can step onto
  function floor(x, z, y) {
    let f = height(x, z);
    near(boxes, x, z, b => { if (x >= b[0] && x <= b[3] && z >= b[2] && z <= b[5] && b[4] <= y + STEP && b[4] > f) f = b[4]; });
    return f;
  }

  // ---------- what is drawn: each chunk has its ground, and one mesh with everything standing on it ----------
  const flat = g => g.index ? g.toNonIndexed() : g;
  const parts = (...list) => list.map(([geo, color]) => ({ p: flat(geo).attributes.position.array, c: new THREE.Color(color) }));
  const cone = (r, h, y, n = 7) => new THREE.ConeGeometry(r, h, n).translate(0, y, 0);
  const trunk = (r, h) => new THREE.CylinderGeometry(r * 0.7, r, h, 5).translate(0, h / 2, 0);
  const blob = (r, x, y, z, sy = 1) => new THREE.IcosahedronGeometry(r, 0).scale(1, sy, 1).translate(x, y, z);
  const rockGeo = new THREE.DodecahedronGeometry(1, 0), rp = rockGeo.attributes.position, rr = random(seed + 99), bent = new Map();
  for (let v = 0; v < rp.count; v++) { // dent each corner once, so the faces stay joined
    const k = [rp.getX(v), rp.getY(v), rp.getZ(v)].map(n => n.toFixed(3)).join();
    if (!bent.has(k)) bent.set(k, 0.75 + rr() * 0.5);
    const s = bent.get(k); rp.setXYZ(v, rp.getX(v) * s * 1.25, rp.getY(v) * s * 0.7, rp.getZ(v) * s);
  }
  const KIND = {
    pine: parts([trunk(0.22, 2.4), 0x5b4433], [cone(2, 3.4, 3.2), 0x2e4a2b], [cone(1.55, 2.9, 4.9), 0x325030], [cone(1, 2.4, 6.4), 0x37582f]),
    oak: parts([trunk(0.26, 2.8), 0x5e4834], [blob(2, 0, 4, 0, 0.85), 0x4d6b2b], [blob(1.45, 0.9, 4.7, 0.5), 0x577830], [blob(1.35, -0.9, 4.4, -0.5), 0x48652a]),
    bush: parts([blob(0.8, 0, 0.4, 0, 0.7), 0x4c6a2c], [blob(0.6, 0.5, 0.35, 0.25, 0.8), 0x55742f]),
    fern: parts([cone(0.45, 0.6, 0.25, 5), 0x5f7f36], [cone(0.3, 0.5, 0.2, 5).translate(0.35, 0, 0.2), 0x6a8a3b]),
    shrub: parts([trunk(0.08, 0.5), 0x5a4532], [blob(0.95, 0, 0.95, 0, 0.8), 0x46632a], [blob(0.7, 0.55, 0.75, 0.3, 0.85), 0x50702d], [blob(0.65, -0.5, 0.8, -0.35, 0.85), 0x3f5c27]),
    clump: parts(...[0, 1.25, 2.5, 3.75, 5].map(a => [cone(0.07, 0.75 + (a % 2) * 0.25, 0.4, 3).rotateZ(0.3).rotateY(a).translate(Math.sin(a) * 0.12, 0, Math.cos(a) * 0.12), a % 2 ? 0x6d8a3c : 0x5c7a33])),
    flowers: parts([cone(0.05, 0.4, 0.2, 3), 0x5c7a33], [blob(0.07, 0, 0.42, 0), 0xd8c84a], [cone(0.05, 0.35, 0.17, 3).translate(0.15, 0, 0.1), 0x5c7a33], [blob(0.06, 0.15, 0.36, 0.1), 0xe8e4dc], [blob(0.06, -0.12, 0.33, -0.08), 0xa66bb5]),
    log: parts([new THREE.CylinderGeometry(0.28, 0.32, 4.2, 6).rotateZ(Math.PI / 2).translate(0, 0.25, 0), 0x5b4636], [blob(0.3, 2.1, 0.3, 0), 0x4f3d2f]),
    rock: parts([rockGeo, 0x7a756d]),
  };
  const meshes = Array.from({ length: (N / CHUNK) ** 2 }, () => ({ p: [], c: [] }));
  const chunkOf = (x, z) => meshes[clamp(Math.floor((z + HALF) / (CHUNK * CELL)), 0, N / CHUNK - 1) * (N / CHUNK) + clamp(Math.floor((x + HALF) / (CHUNK * CELL)), 0, N / CHUNK - 1)];
  const put = (kind, x, y, z, turn, s) => {
    const m = chunkOf(x, z), cs = Math.cos(turn), sn = Math.sin(turn);
    for (const { p, c } of KIND[kind]) {
      const tint = 0.88 + rnd() * 0.24;
      for (let v = 0; v < p.length; v += 3) { const a = p[v] * s, b = p[v + 2] * s; m.p.push(x + a * cs + b * sn, y + p[v + 1] * s, z - a * sn + b * cs); m.c.push(c.r * tint, c.g * tint, c.b * tint); }
    }
  };
  const UNIT = new THREE.BoxGeometry(1, 1, 1).toNonIndexed().attributes.position.array, tmp = new THREE.Color();
  const block = (x0, y0, z0, x1, y1, z1, color, blocks = true) => {
    const m = chunkOf((x0 + x1) / 2, (z0 + z1) / 2); tmp.set(color);
    for (let v = 0; v < UNIT.length; v += 3) { m.p.push(x0 + (UNIT[v] + 0.5) * (x1 - x0), y0 + (UNIT[v + 1] + 0.5) * (y1 - y0), z0 + (UNIT[v + 2] + 0.5) * (z1 - z0)); m.c.push(tmp.r, tmp.g, tmp.b); }
    if (blocks) solid([x0, y0, z0, x1, y1, z1]);
  };
  function roof(x0, z0, x1, z1, y, rise, color) { // a gable along the longer side
    const m = chunkOf((x0 + x1) / 2, (z0 + z1) / 2), X = x1 - x0 >= z1 - z0, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2; tmp.set(color);
    const a = [x0, y, z0], b = X ? [x1, y, z0] : [x0, y, z1], c = X ? [x1, y + rise, zm] : [xm, y + rise, z1], d = X ? [x0, y + rise, zm] : [xm, y + rise, z0], e = X ? [x0, y, z1] : [x1, y, z0], f = [x1, y, z1];
    for (const q of [a, b, c, a, c, d, e, d, c, e, c, f, a, d, e, b, f, c]) { m.p.push(...q); m.c.push(tmp.r, tmp.g, tmp.b); }
  }
  const WALLS = [0xd2c9b6, 0xc9bfa9, 0xb9b3a6, 0xd8d0bf, 0xa9a196], ROOFS = [0x7b3d2e, 0x5b5b5b, 0x6b4f3b, 0x834a33], BOXES = [0x8b3b2c, 0x2f5c7a, 0x4b6a3b, 0xa88a3f, 0x6c6c6c], GLASS = 0x2d3a43;
  function walls(x0, z0, x1, z1, y, h, t, color, doors) { // doors: [side, width, height], sides 0 south, 1 north, 2 west, 3 east
    for (let s = 0; s < 4; s++) {
      const door = doors.find(d => d[0] === s), alongX = s < 2, a = alongX ? x0 : z0, b = alongX ? x1 : z1, c = s === 0 ? z0 : s === 1 ? z1 - t : s === 2 ? x0 : x1 - t;
      const piece = (p, q, y0, y1) => alongX ? block(p, y0, c, q, y1, c + t, color) : block(c, y0, p, c + t, y1, q, color);
      if (!door) { piece(a, b, y, y + h); continue; }
      const m = (a + b) / 2, w = door[1] / 2;
      piece(a, m - w, y, y + h); piece(m + w, b, y, y + h); piece(m - w, m + w, y + door[2], y + h);
    }
  }
  const glass = (x0, z0, x1, z1, y0, y1, gap, w) => { // dark windows on the outside of the walls
    for (let x = x0 + gap / 2; x < x1 - 1; x += gap) { block(x - w, y0, z0 - 0.05, x + w, y1, z0, GLASS, false); block(x - w, y0, z1, x + w, y1, z1 + 0.05, GLASS, false); }
    for (let z = z0 + gap / 2; z < z1 - 1; z += gap) { block(x0 - 0.05, y0, z - w, x0, y1, z + w, GLASS, false); block(x1, y0, z - w, x1 + 0.05, y1, z + w, GLASS, false); }
  };
  const pick = (r, list) => list[Math.floor(r() * list.length)], spots = []; // spots: where loot lies
  function house(r, cx, cz, w, d, y) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, wall = pick(r, WALLS);
    block(x0 - 0.15, y - 0.8, z0 - 0.15, x1 + 0.15, y, z1 + 0.15, 0x8f897d);
    walls(x0, z0, x1, z1, y, 2.9, 0.22, wall, [[Math.floor(r() * 4), 1.3, 2.2]]);
    glass(x0, z0, x1, z1, y + 1, y + 2.1, 3.2, 0.5);
    block(x0, y + 2.9, z0, x1, y + 3.02, z1, wall);
    roof(x0 - 0.4, z0 - 0.4, x1 + 0.4, z1 + 0.4, y + 3.02, 1.6, pick(r, ROOFS));
    block(x0 + 0.5, y, z1 - 1.5, x0 + 1.5, y + 0.9, z1 - 0.5, 0x7b5a3a);
    spots.push({ x: cx + (r() - 0.5) * 3, y, z: cz + (r() - 0.5) * 3 });
  }
  function shed(r, cx, cz, w, d, y) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, side = Math.floor(r() * 4);
    block(x0 - 0.2, y - 0.8, z0 - 0.2, x1 + 0.2, y, z1 + 0.2, 0x7d786e);
    walls(x0, z0, x1, z1, y, 5.6, 0.3, pick(r, [0x8a8f8b, 0x7d6f5e, 0x6f7a72]), [[side, 4.2, 4.2], [side ^ 1, 1.3, 2.2]]);
    block(x0 - 0.3, y + 5.6, z0 - 0.3, x1 + 0.3, y + 5.9, z1 + 0.3, 0x5e605d);
    for (let k = 0; k < 3; k++) { const x = x0 + 1.5 + r() * (w - 3), z = z0 + 1.5 + r() * (d - 3); block(x - 0.6, y, z - 0.6, x + 0.6, y + 1.1, z + 0.6, 0x7b5a3a); }
    spots.push({ x: cx - w / 4, y, z: cz }, { x: cx + w / 4, y, z: cz + 1 });
  }
  function tower(r, cx, cz, w, d, y, h) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, wall = pick(r, WALLS);
    block(x0, y - 0.8, z0, x1, y + h, z1, wall);
    for (let f = y + 1; f < y + h - 1; f += 3) glass(x0, z0, x1, z1, f, f + 1.2, Math.max(w, d) * 2, Math.max(w, d) / 2 - 0.5);
    for (const [a, b, c, e] of [[x0, z0, x1, z0 + 0.25], [x0, z1 - 0.25, x1, z1], [x0, z0, x0 + 0.25, z1], [x1 - 0.25, z0, x1, z1]]) block(a, y + h, b, c, y + h + 0.8, e, wall);
  }
  function containers(r, cx, cz, y) { // some stacked
    for (let k = 0, n = 1 + Math.floor(r() * 4); k < n; k++) {
      const along = r() < 0.5, x = cx + (r() - 0.5) * 10, z = cz + (r() - 0.5) * 10, hx = along ? 3.05 : 1.22, hz = along ? 1.22 : 3.05;
      const y0 = k && r() < 0.4 ? floor(x, z, y + 3) : y;
      block(x - hx, y0, z - hz, x + hx, y0 + 2.6, z + hz, pick(r, BOXES));
    }
    spots.push({ x: cx + 7, y: height(cx + 7, cz), z: cz });
  }
  for (const t of towns) {
    const r = random(seed + Math.round(t.x * 7 + t.z * 13)), n = Math.floor(t.r / 26), y = t.y + 0.3;
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
      if (!a || !b) continue; // the two main streets
      const x = t.x + a * 26 + (r() - 0.5) * 4, z = t.z + b * 26 + (r() - 0.5) * 4, k = r();
      if (Math.hypot(x - t.x, z - t.z) > t.r) continue;
      if (k < 0.55) house(r, x, z, 8 + r() * 3, 9 + r() * 3, y);
      else if (k < 0.7) shed(r, x, z, 14 + r() * 4, 15 + r() * 4, y);
      else if (k < 0.82) tower(r, x, z, 9 + r() * 2, 9 + r() * 2, y, 6 + Math.floor(r() * 3) * 3);
      else containers(r, x, z, t.y);
    }
  }

  // on the airfield: hangars, a control tower with the desk that calls the gunship, parked planes, fuel tanks
  if (field) {
    const { x: fx, z: fz } = field, y = field.y, r = random(seed + 556);
    for (let x = -190; x <= 190; x += 20) block(fx + x - 5, y + 0.01, fz - 0.35, fx + x + 5, y + 0.04, fz + 0.35, 0xe8e6dc, false);
    for (const hx of [fx - 125, fx - 80]) {
      const x0 = hx - 17, x1 = hx + 17, z0 = fz + 30, z1 = fz + 56;
      walls(x0, z0, x1, z1, y, 11, 0.4, 0x7f8784, [[0, 22, 9], [1, 1.3, 2.2]]);
      block(x0 - 0.4, y + 11, z0 - 0.4, x1 + 0.4, y + 11.5, z1 + 0.4, 0x5b605e);
      for (let k = 0; k < 3; k++) block(hx - 12 + k * 9, y, z1 - 5, hx - 10 + k * 9, y + 1.2, z1 - 2, 0x7b5a3a);
      spots.push({ x: hx - 6, y, z: z1 - 8 }, { x: hx + 7, y, z: z0 + 9 });
    }
    const tx = fx + 45, tz = fz + 46, tw = 0xc9c3b4;
    block(tx - 4, y - 0.5, tz - 4, tx + 4, y + 6, tz + 4, tw);
    glass(tx - 4, tz - 4, tx + 4, tz + 4, y + 2, y + 4, 3, 0.6);
    for (let i = 1; i <= 14; i++) block(tx - 6, y, tz + 4 - i * 0.55, tx - 4, y + i * 0.4, tz + 4 - (i - 1) * 0.55, 0x8f897d); // the stair up the west side
    block(tx - 6, y, tz - 6, tx + 1, y + 6, tz - 3.7, 0x8f897d); // the walkway to the door
    walls(tx - 4, tz - 4, tx + 4, tz + 4, y + 6, 1.1, 0.25, tw, [[0, 1.6, 1.1]]);
    for (const [a, b] of [[tx - 4, tz - 4], [tx + 3.7, tz - 4], [tx - 4, tz + 3.7], [tx + 3.7, tz + 3.7]]) block(a, y + 7.1, b, a + 0.3, y + 8.8, b + 0.3, tw);
    block(tx - 4.3, y + 8.8, tz - 4.3, tx + 4.3, y + 9.1, tz + 4.3, 0x5b5b5b);
    block(tx + 0.3, y + 9.1, tz + 0.3, tx + 0.45, y + 13, tz + 0.45, 0x9a9a9a, false);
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
  // the jail: a walled yard on a platform out at sea, where the fallen fight for a second chance
  const jail = { x: HALF - 140, y: 1.5, z: -(HALF - 140) };
  jail.a = { x: jail.x - 15, z: jail.z }; jail.b = { x: jail.x + 15, z: jail.z };
  block(jail.x - 18, -18, jail.z - 12, jail.x + 18, jail.y, jail.z + 12, 0x8a8a84);
  walls(jail.x - 18, jail.z - 12, jail.x + 18, jail.z + 12, jail.y, 3.2, 0.4, 0x6e6e68, []);
  for (const [dx, dz, w, d, h] of [[-8, -4, 3, 1, 1.2], [8, 4, 3, 1, 1.2], [0, 0, 1.2, 4, 1.6], [-4, 6, 1, 3, 1.2], [4, -6, 1, 3, 1.2]]) block(jail.x + dx - w / 2, jail.y, jail.z + dz - d / 2, jail.x + dx + w / 2, jail.y + h, jail.z + dz + d / 2, 0x7b5a3a);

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

  const grassAt = new Float32Array(N * N * 4); // per cell: may grass grow (0 or 1), and the ground's colour
  const group = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ vertexColors: true }), propMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const n0 = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), c = new THREE.Color();
  const geometry = (p, col) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g; };
  for (let ci = 0; ci < N / CHUNK; ci++) for (let cj = 0; cj < N / CHUNK; cj++) {
    const p = [], col = [], v = (i, j) => [i * CELL - HALF, H[j * W + i], j * CELL - HALF];
    for (let j = cj * CHUNK; j < (cj + 1) * CHUNK; j++) for (let i = ci * CHUNK; i < (ci + 1) * CHUNK; i++) {
      const a = v(i, j), b = v(i + 1, j), cc = v(i, j + 1), d = v(i + 1, j + 1);
      for (const [k, t] of [[0, [a, cc, b]], [1, [b, cc, d]]]) {
        e1.fromArray(t[1]).sub(n0.fromArray(t[0])); e2.fromArray(t[2]).sub(n0);
        const ny = e1.cross(e2).normalize().y, x = (t[0][0] + t[1][0] + t[2][0]) / 3, h = (t[0][1] + t[1][1] + t[2][1]) / 3, z = (t[0][2] + t[1][2] + t[2][2]) / 3;
        if (h < 0.4) c.copy(COL.wet);
        else if (h < 2.3) c.copy(COL.sand);
        else if (ny < 0.74) c.copy(COL.rock).lerp(COL.rock2, hash(i, j, 5));
        else if (h > 150 && ny > 0.82) c.copy(COL.snow);
        else if (runway(x, z) || road(x, z) < 3.5) c.copy(COL.road);
        else if (town(x, z)) c.copy(COL.town);
        else { c.copy(COL.grass).lerp(COL.grass2, smooth(0.4, 0.6, fbm(x / 90, z / 90, seed + 13))).lerp(COL.dry, smooth(60, 130, h) * 0.8); if (!k && i < N && j < N && road(x, z) > 7 && !runway(x, z)) grassAt.set([1, c.r, c.g, c.b], (j * N + i) * 4); }
        c.multiplyScalar(0.94 + hash(i * 2 + k, j, 3) * 0.12);
        for (const q of t) { p.push(...q); col.push(c.r, c.g, c.b); }
      }
    }
    const chunk = new THREE.Group(), ground = new THREE.Mesh(geometry(p, col), mat), m = meshes[cj * (N / CHUNK) + ci];
    ground.receiveShadow = true; chunk.add(ground);
    if (m.p.length) { const props = new THREE.Mesh(geometry(m.p, m.c), propMat); props.castShadow = props.receiveShadow = true; chunk.add(props); }
    chunk.userData = { x: (ci + 0.5) * CHUNK * CELL - HALF, z: (cj + 0.5) * CHUNK * CELL - HALF };
    group.add(chunk);
  }

  const time = { value: 0 }, waterMat = new THREE.MeshPhongMaterial({ color: 0x2b5e73, specular: 0x9cc4d4, shininess: 80, flatShading: true, transparent: true, opacity: 0.84 });
  waterMat.onBeforeCompile = s => {
    s.uniforms.uTime = time;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += sin(position.x * 0.045 + uTime * 0.9) * 0.35 + cos(position.z * 0.06 + uTime * 1.2) * 0.25;');
  };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(SIZE * 3, SIZE * 3, 150, 150).rotateX(-Math.PI / 2), waterMat);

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
    let best = max, what = null;
    const seen = new Set(), slab = b => {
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
      near(boxes, x, z, b => { if (seen.has(b)) return; seen.add(b); const t = slab(b); if (t < best) { best = t; what = 'wall'; } });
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
    return { t: best, what };
  }

  // ---------- grass: tufts near the eye only, put down again as it moves, swaying in the wind ----------
  const TUFT = (() => {
    const p = [], col = [], rg = random(seed + 4242);
    for (let b = 0; b < 9; b++) { // thin blades leaning out, dark at the root and light at the tip
      const a = b / 9 * 6.3 + rg(), lean = 0.2 + rg() * 0.35, h = 0.2 + rg() * 0.22, w = 0.04, ox = Math.sin(a) * 0.08, oz = Math.cos(a) * 0.08, tx = ox + Math.sin(a) * lean * h, tz = oz + Math.cos(a) * lean * h;
      const l = [ox - Math.cos(a) * w, 0, oz + Math.sin(a) * w], rr = [ox + Math.cos(a) * w, 0, oz - Math.sin(a) * w], t = [tx, h, tz];
      p.push(...l, ...rr, ...t, ...rr, ...l, ...t); // both faces, each lit from above (a double-sided material would darken the back)
      for (let f = 0; f < 2; f++) col.push(0.78, 0.8, 0.74, 0.78, 0.8, 0.74, 1.18, 1.18, 1.06);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); // lit as the ground is
    return g;
  })();
  const grassMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  grassMat.onBeforeCompile = sh => {
    sh.uniforms.uTime = time;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 gw = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);\nfloat gs = sin(uTime * 1.6 + gw.x * 0.19 + gw.z * 0.13) * 0.6 + sin(uTime * 3.1 + gw.x * 0.7) * 0.25;\ntransformed.xz += vec2(0.22, 0.12) * gs * position.y;');
  };
  const SPACE = 0.85, most = Math.ceil(Math.PI * (GRASS / SPACE) ** 2), grass = new THREE.InstancedMesh(TUFT, grassMat, most), gm = new THREE.Matrix4(), gq = new THREE.Quaternion(), gv = new THREE.Vector3(), gsz = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  grass.frustumCulled = false; grass.receiveShadow = true; grass.count = 0; grass.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  grass.setColorAt(0, c); group.add(grass);
  let grassX = 1e9, grassZ = 1e9;
  const plant = (x, z) => { // every 1.1 m a tuft, or not: each one always in the same place
    grassX = x; grassZ = z;
    let n = 0;
    const i0 = Math.floor((x - GRASS) / SPACE), i1 = Math.ceil((x + GRASS) / SPACE), j0 = Math.floor((z - GRASS) / SPACE), j1 = Math.ceil((z + GRASS) / SPACE);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const gx = (i + hash(i, j, 61)) * SPACE, gz = (j + hash(i, j, 62)) * SPACE, d = Math.hypot(gx - x, gz - z);
      if (d > GRASS) continue;
      const ci = Math.floor((gx + HALF) / CELL), cj = Math.floor((gz + HALF) / CELL);
      if (ci < 0 || cj < 0 || ci >= N || cj >= N) continue;
      const o = (cj * N + ci) * 4;
      if (!grassAt[o] || hash(i, j, 63) < 0.12) continue;
      const k = hash(i, j, 64), s = (0.8 + k * 0.8) * Math.min(1, (GRASS - d) / 10);
      gm.compose(gv.set(gx, height(gx, gz) - 0.03, gz), gq.setFromAxisAngle(up, k * 40), gsz.set(s, s * (0.8 + hash(i, j, 65) * 0.6), s));
      grass.setMatrixAt(n, gm);
      grass.setColorAt(n, c.setRGB(grassAt[o + 1], grassAt[o + 2], grassAt[o + 3]).multiplyScalar(0.92 + k * 0.2));
      if (++n >= most) break;
    }
    grass.count = n; grass.instanceMatrix.needsUpdate = true; grass.instanceColor.needsUpdate = true;
  };

  const home = towns.reduce((a, b) => b.r > a.r ? b : a, towns[0] ?? { x: 0, z: 0, y: height(0, 0) });
  return {
    height, floor, push, ray, towns, roads, group, water, spots, stations, jail, field,
    spawn: { x: home.x, y: floor(home.x, home.z + 4, home.y + 1), z: home.z + 4 },
    show(x, z, dist, y = 0) {
      for (const ch of group.children) if (ch !== grass) ch.visible = Math.hypot(ch.userData.x - x, ch.userData.z - z) < dist + 182;
      grass.visible = y - height(x, z) < 40; // not from the air
      if (grass.visible && Math.hypot(x - grassX, z - grassZ) > 5) plant(x, z);
    },
    tick(dt) { time.value += dt; },
  };
}

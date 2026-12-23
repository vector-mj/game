// Trees, plants, rocks and logs: their shapes, the leaf pictures, and which are drawn how, by distance.
// Looks only. What blocks a body or a bullet is set in world.js.
import * as THREE from '../../vendor/three.js';
import { S, time } from './look.js';
import { random } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const spot = (x, z, k) => { let h = Math.imul(Math.round(x * 16), 374761393) + Math.imul(Math.round(z * 16), 668265263) + Math.imul(k, 1442695041) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

// ---------- the pictures: one sheet of 4 x 4, drawn here ----------
const CELL = { spruce: 0, tuft: 1, oak: 2, birch: 3, leaves: 4, willow: 5, fern: 6, blades: 7, reeds: 8, flowers: 9, iSpruce: 10, iPine: 11, iOak: 12, iBirch: 13, iWillow: 14, iBush: 15 };

function atlas(size) { // size: of one picture
  const N = size * 4, px = new Uint8Array(N * N * 4), rnd = random(71);
  let ox = 0, oy = 0;
  const dot = (x, y, c, k) => { const o = ((oy + y) * N + ox + x) * 4; px[o] = c[0] * k; px[o + 1] = c[1] * k; px[o + 2] = c[2] * k; px[o + 3] = 255; };
  const within = v => Math.max(3, Math.min(size - 4, v | 0));
  // a leaf: middle, half length and half width (all in parts of the picture), turned
  const leaf = (cx, cy, long, wide, turn, c) => {
    cx *= size; cy *= size; long *= size; wide *= size;
    const cs = Math.cos(turn), sn = Math.sin(turn);
    for (let y = within(cy - long); y <= within(cy + long); y++) for (let x = within(cx - long); x <= within(cx + long); x++) {
      const u = (x - cx) * cs + (y - cy) * sn, v = (y - cy) * cs - (x - cx) * sn;
      if ((u / long) ** 2 + (v / wide) ** 2 <= 1) dot(x, y, c, Math.abs(v) < size / 400 ? 1.18 : v > 0 ? 0.86 : 1);
    }
  };
  const line = (x0, y0, x1, y1, w0, w1, c) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * size) + 1;
    for (let k = 0; k <= n; k++) {
      const t = k / n, cx = (x0 + (x1 - x0) * t) * size, cy = (y0 + (y1 - y0) * t) * size, r = Math.max(0.6, (w0 + (w1 - w0) * t) * size / 2);
      for (let y = within(cy - r); y <= within(cy + r); y++) for (let x = within(cx - r); x <= within(cx + r); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) dot(x, y, c, 1);
    }
  };
  const shade = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
  const vary = (c, by = 0.35) => shade(c, 1 - by / 2 + rnd() * by);
  const cell = i => { ox = i % 4 * size; oy = Math.floor(i / 4) * size; };
  const scatter = (n, f) => { for (let k = 0; k < n; k++) f(k / n); };
  const inRound = (cx, cy, rx, ry) => { const a = rnd() * 6.283, d = Math.sqrt(rnd()); return [cx + Math.cos(a) * d * rx, cy + Math.sin(a) * d * ry, a]; };
  const WOOD = [88, 64, 44];

  // a fir bough seen from above, its stem at the left
  cell(CELL.spruce);
  const bough = (x0, y0, x1, y1, wide) => {
    line(x0, y0, x1, y1, 0.018, 0.006, WOOD);
    const along = Math.atan2(y1 - y0, x1 - x0);
    scatter(190, k => {
      const x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k, l = wide * (0.35 + 0.65 * (1 - k)) * (0.7 + rnd() * 0.6);
      for (const side of [-1, 1]) { const a = along + side * (0.75 + rnd() * 0.5); line(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.011, 0.006, vary([46, 82 + k * 30, 42], 0.5)); }
    });
  };
  for (const [t, side] of [[0.12, 1], [0.12, -1], [0.34, 1], [0.34, -1], [0.56, 1], [0.56, -1]]) bough(0.04 + t * 0.85, 0.5, 0.04 + t * 0.85 + 0.24, 0.5 + side * (0.36 - t * 0.3), 0.09);
  bough(0.04, 0.5, 0.95, 0.5, 0.13);

  // a tuft of long needles
  cell(CELL.tuft);
  scatter(13, () => {
    const [cx, cy] = inRound(0.5, 0.5, 0.3, 0.26);
    line(0.5, 0.62, cx, cy, 0.016, 0.01, WOOD);
    scatter(46, () => { const a = rnd() * 6.283, l = 0.09 + rnd() * 0.09; line(cx, cy, cx + Math.cos(a) * l, cy + Math.sin(a) * l * 0.8, 0.008, 0.005, vary([62, 96, 54], 0.55)); });
  });

  // sprays of leaves: n of them, how big, how round, what colour
  const spray = (i, n, long, fat, colour, twigs = 7) => {
    cell(i);
    const tips = Array.from({ length: twigs }, (_, k) => { const a = k / twigs * 6.283 + rnd(); return [0.5 + Math.cos(a) * 0.32, 0.5 + Math.sin(a) * 0.32]; });
    for (const [x, y] of tips) line(0.5, 0.5, x, y, 0.016, 0.006, WOOD);
    scatter(n, k => {
      const t = tips[k * n * 7 % twigs | 0], f = 0.25 + rnd() * 0.85;
      const [x, y] = inRound(0.5 + (t[0] - 0.5) * f, 0.5 + (t[1] - 0.5) * f, 0.13, 0.13);
      const l = long * (0.7 + rnd() * 0.6);
      leaf(x, y, l, l * fat, Math.atan2(y - 0.5, x - 0.5) + (rnd() - 0.5) * 2.4, vary(shade(colour, 0.78 + k * 0.42), 0.3));
    });
  };
  spray(CELL.oak, 230, 0.062, 0.56, [84, 122, 44]);
  spray(CELL.birch, 270, 0.038, 0.72, [102, 138, 52], 9);
  spray(CELL.leaves, 330, 0.045, 0.6, [78, 116, 44], 9);

  cell(CELL.willow); // hanging whips
  line(0.05, 0.04, 0.95, 0.04, 0.02, 0.02, WOOD);
  scatter(17, k => {
    const x0 = 0.05 + k * 0.9 + rnd() * 0.04, len = 0.6 + rnd() * 0.34, sway = (rnd() - 0.5) * 0.12;
    line(x0, 0.04, x0 + sway, len, 0.008, 0.004, [110, 116, 56]);
    scatter(34, t => { const x = x0 + sway * t, y = 0.04 + (len - 0.04) * t, side = rnd() < 0.5 ? -1 : 1; leaf(x + side * 0.018, y + 0.02, 0.034, 0.009, 1.57 - side * (0.4 + rnd() * 0.5), vary([104, 134, 54], 0.4)); });
  });

  cell(CELL.fern); // one frond, along the picture
  line(0.03, 0.5, 0.96, 0.5, 0.014, 0.004, [86, 108, 40]);
  scatter(22, k => {
    const x = 0.08 + k * 0.86, l = 0.2 * Math.sin(Math.PI * (0.18 + k * 0.8)) + 0.02;
    for (const side of [-1, 1]) {
      const c = vary([92, 134, 48], 0.3);
      scatter(8, t => leaf(x + t * l * 0.45, 0.5 + side * (0.02 + t * l), 0.024 * (1 - t * 0.6), 0.013 * (1 - t * 0.5), side * 1.1, c));
    }
  });

  const blade = (x0, lean, h, w, c) => { let x = x0, y = 0.99; scatter(5, t => { const x2 = x0 + lean * ((t + 0.2) ** 2), y2 = 0.99 - h * (t + 0.2); line(x, y, x2, y2, w * (1 - t), w * (1 - t - 0.2) + 0.002, shade(c, 0.6 + t * 0.7)); x = x2; y = y2; }); };
  cell(CELL.blades); // meadow grass gone to seed
  scatter(60, () => blade(0.3 + rnd() * 0.4, (rnd() - 0.5) * 0.45, 0.35 + rnd() * 0.45, 0.022, vary([128, 148, 62], 0.4)));
  scatter(11, () => { const x = 0.3 + rnd() * 0.4, tip = x + (rnd() - 0.5) * 0.3, y = 0.08 + rnd() * 0.25; line(x, 0.99, tip, y, 0.008, 0.005, [168, 156, 96]); scatter(12, t => leaf(tip + (rnd() - 0.5) * 0.04, y + t * 0.1, 0.018, 0.008, 1.3 + rnd() * 0.5, vary([186, 166, 104], 0.3))); });

  cell(CELL.reeds);
  scatter(34, () => blade(0.25 + rnd() * 0.5, (rnd() - 0.5) * 0.4, 0.5 + rnd() * 0.45, 0.03, vary([116, 140, 66], 0.4)));
  scatter(7, () => { const x = 0.25 + rnd() * 0.5, y = 0.06 + rnd() * 0.25; line(x, 0.99, x, y, 0.012, 0.008, [130, 132, 70]); line(x, y + 0.03, x, y + 0.17, 0.042, 0.042, [104, 68, 40]); });

  cell(CELL.flowers);
  scatter(36, () => blade(0.25 + rnd() * 0.5, (rnd() - 0.5) * 0.35, 0.2 + rnd() * 0.25, 0.024, vary([96, 128, 48], 0.4)));
  scatter(15, k => {
    const x = 0.14 + rnd() * 0.72, y = 0.16 + rnd() * 0.5, c = [[236, 208, 62], [242, 238, 228], [176, 108, 196], [214, 74, 58]][k * 15 % 4 | 0];
    line(0.3 + x * 0.4, 0.99, x, y, 0.009, 0.007, [92, 122, 46]);
    scatter(6, p => leaf(x + Math.cos(p * 6.283) * 0.026, y + Math.sin(p * 6.283) * 0.02, 0.028, 0.015, p * 6.283, vary(c, 0.15)));
    leaf(x, y, 0.014, 0.012, 0, [196, 148, 30]);
  });

  // whole trees for far away: the ground is the bottom edge
  const clumps = (n, cx, cy, rx, ry, l, colour) => scatter(n, () => { const [x, y] = inRound(cx, cy, rx, ry); leaf(x, y, l, l * 0.7, rnd() * 6.3, vary(shade(colour, 1.28 - (y - cy + ry) / ry * 0.3), 0.3)); });
  cell(CELL.iSpruce);
  line(0.5, 0.99, 0.5, 0.2, 0.05, 0.02, [74, 54, 40]);
  scatter(14, k => { // tier by tier, from the bottom up
    const y = 0.8 - k * 0.76, half = 0.36 * (1 - k * 0.86);
    scatter(90, () => { const t = rnd() * 2 - 1; leaf(0.5 + t * half, y + Math.abs(t) * 0.07 - rnd() * 0.05, 0.035, 0.014, t * 0.5 + (rnd() - 0.5), vary([48, 80 + k * 24, 44], 0.5)); });
  });
  cell(CELL.iPine);
  line(0.5, 0.99, 0.52, 0.22, 0.06, 0.02, [128, 86, 58]);
  for (const [x, y, r] of [[0.5, 0.14, 0.16], [0.34, 0.27, 0.15], [0.67, 0.25, 0.16], [0.46, 0.37, 0.18], [0.64, 0.45, 0.13], [0.33, 0.46, 0.11]]) { line(0.51, y + 0.1, x, y, 0.018, 0.008, [112, 80, 56]); clumps(150, x, y, r, r * 0.6, 0.026, [60, 92, 52]); }
  cell(CELL.iOak);
  line(0.5, 0.99, 0.5, 0.45, 0.085, 0.05, [84, 64, 48]);
  for (const x of [0.28, 0.45, 0.72]) line(0.5, 0.62, x, 0.35, 0.035, 0.012, [84, 64, 48]);
  for (const [x, y, r] of [[0.5, 0.2, 0.2], [0.3, 0.31, 0.19], [0.7, 0.3, 0.2], [0.5, 0.4, 0.22], [0.26, 0.46, 0.14], [0.73, 0.47, 0.15]]) clumps(260, x, y, r, r * 0.8, 0.026, [82, 118, 44]);
  cell(CELL.iBirch);
  line(0.5, 0.99, 0.5, 0.2, 0.06, 0.015, [208, 204, 192]);
  scatter(20, () => { const y = 0.45 + rnd() * 0.52; line(0.48, y, 0.52, y + 0.004, 0.008, 0.008, [52, 48, 44]); });
  for (const [x, y, r] of [[0.5, 0.13, 0.12], [0.39, 0.27, 0.14], [0.62, 0.3, 0.14], [0.47, 0.43, 0.17], [0.64, 0.5, 0.11], [0.34, 0.5, 0.11]]) clumps(150, x, y, r, r * 0.9, 0.02, [100, 134, 52]);
  cell(CELL.iWillow);
  line(0.5, 0.99, 0.5, 0.5, 0.1, 0.06, [90, 74, 56]);
  clumps(420, 0.5, 0.36, 0.38, 0.2, 0.028, [96, 126, 52]);
  scatter(120, () => { const t = rnd() * 2 - 1, x = 0.5 + t * 0.4, y = 0.36 + t * t * 0.14; line(x, y, x + t * 0.03, y + 0.18 + rnd() * 0.24, 0.012, 0.004, vary([102, 130, 52], 0.4)); });
  cell(CELL.iBush);
  clumps(520, 0.5, 0.68, 0.4, 0.29, 0.033, [80, 116, 44]);

  return texture(px, N);
}

// mips that keep leaves from thinning out: the see-through parts do not count in the colour, and each step is made a bit more solid
function texture(px, N) {
  const mips = [{ data: px, width: N, height: N }];
  for (let n = N >> 1, k = 1; n; n >>= 1, k++) {
    const a = mips[k - 1].data, b = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let r = 0, g = 0, bl = 0, w = 0;
      for (let q = 0; q < 4; q++) { const o = ((y * 2 + (q >> 1)) * n * 2 + x * 2 + (q & 1)) * 4, m = a[o + 3]; r += a[o] * m; g += a[o + 1] * m; bl += a[o + 2] * m; w += m; }
      const o = (y * n + x) * 4;
      if (w) b.set([r / w, g / w, bl / w, Math.min(255, w / 4 * 1.22)], o);
    }
    mips.push({ data: b, width: n, height: n });
  }
  for (const m of mips) for (let o = 0; o < m.data.length; o += 4) if (!m.data[o + 3]) m.data.set([70, 96, 40], o); // no dark fringes
  return Object.assign(new THREE.DataTexture(px, N, N), { mipmaps: mips, generateMipmaps: false, colorSpace: THREE.SRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, needsUpdate: true });
}

// ---------- shapes ----------
function builder() {
  const solid = { p: [], n: [], c: [], s: [] }, card = { p: [], n: [], c: [], u: [] }, col = new THREE.Color();
  const corner = (p, n, color, surf) => { solid.p.push(p.x, p.y, p.z); solid.n.push(n.x, n.y, n.z); solid.c.push(color.r, color.g, color.b); solid.s.push(surf); };
  // a round stem through points, with a radius at each; surf and colour
  const tube = (pts, radii, sides, hex, surf = S.bark) => {
    const color = new THREE.Color(hex), rings = pts.map((p, i) => {
      const along = V().subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize(), side = Math.abs(along.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
      const a = V().crossVectors(along, side).normalize(), b = V().crossVectors(along, a);
      return Array.from({ length: sides }, (_, k) => { const t = k / sides * 6.283, n = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)); return [p.clone().addScaledVector(n, radii[i]), n]; });
    });
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) {
      const a = rings[i][k], b = rings[i][(k + 1) % sides], c = rings[i + 1][(k + 1) % sides], d = rings[i + 1][k];
      for (const [p, n] of [a, b, c, a, c, d]) corner(p, n, color, surf);
    }
  };
  const disc = (at, normal, r, sides, hex, surf) => { // a cut end, with rings
    const a = V().crossVectors(normal, Math.abs(normal.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).normalize(), b = V().crossVectors(normal, a);
    const rim = (k, q) => at.clone().addScaledVector(a, Math.cos(k / sides * 6.283) * r * q).addScaledVector(b, Math.sin(k / sides * 6.283) * r * q);
    [[0, 0.3, 1], [0.3, 0.55, 0.72], [0.55, 0.82, 1.05], [0.82, 1, 0.6]].forEach(([q0, q1, tone]) => {
      col.set(hex).multiplyScalar(tone);
      for (let k = 0; k < sides; k++) for (const p of [rim(k, q0), rim(k, q1), rim(k + 1, q1), rim(k, q0), rim(k + 1, q1), rim(k + 1, q0)]) corner(p, normal, col, surf);
    });
  };
  const geo = (g, hex, surf, flat = true) => {
    const m = g.index ? g.toNonIndexed() : g;
    if (flat) m.computeVertexNormals();
    const p = m.attributes.position, n = m.attributes.normal;
    col.set(hex);
    for (let i = 0; i < p.count; i++) corner(V().fromBufferAttribute(p, i), V().fromBufferAttribute(n, i), col, surf);
  };
  // a leaf card. o: its foot or middle; u, v: its full width and height as vectors; bend: the far half droops by this
  const quad = (cell, o, u, v, normal, tone, bend, box = [0, 0, 1, 1]) => {
    const parts = bend ? 2 : 1;
    for (let i = 0; i < parts; i++) {
      const at = (s, t) => { const p = o.clone().addScaledVector(u, s - 0.5).addScaledVector(v, t - 0.5); if (bend) p.y -= bend * s * s; return [p, s, t]; };
      const a = at(i / parts, 0), b = at((i + 1) / parts, 0), c = at((i + 1) / parts, 1), d = at(i / parts, 1);
      for (const [p, s, t] of [a, b, c, a, c, d]) {
        card.p.push(p.x, p.y, p.z);
        const n = typeof normal === 'function' ? normal(p) : normal;
        card.n.push(n.x, n.y, n.z);
        const k = tone * (0.86 + 0.28 * t);
        card.c.push(k, k, k);
        card.u.push((cell % 4 + 0.012 + 0.976 * (box[0] + (box[2] - box[0]) * s)) / 4, (Math.floor(cell / 4) + 0.012 + 0.976 * (box[1] + (box[3] - box[1]) * (1 - t))) / 4);
      }
    }
  };
  const make = () => {
    const g = lists => {
      if (!lists.p.length) return null;
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.Float32BufferAttribute(lists.p, 3));
      out.setAttribute('normal', new THREE.Float32BufferAttribute(lists.n, 3));
      out.setAttribute('color', new THREE.Float32BufferAttribute(lists.c, 3));
      if (lists.u) out.setAttribute('uv', new THREE.Float32BufferAttribute(lists.u, 2));
      if (lists.s) out.setAttribute('surf', new THREE.Uint8BufferAttribute(lists.s, 1));
      return out;
    };
    return { solid: g(solid), card: g(card) };
  };
  return { tube, disc, geo, quad, make };
}

// cards scattered through a ball of leaves, lit as one round crown
function crown(B, rnd, cell, at, rx, ry, n, size, tone = 1) {
  const round = p => V(p.x - at.x, (p.y - at.y) * 0.9 + ry * 0.45, p.z - at.z).normalize();
  for (let k = 0; k < n; k++) {
    const a = k * 2.4 + rnd() * 0.8, up = 1 - 2 * (k + 0.5) / n, side = Math.sqrt(1 - up * up), deep = 0.45 + 0.55 * Math.sqrt(rnd());
    const out = V(Math.sin(a) * side, up, Math.cos(a) * side), o = V(at.x + out.x * rx * deep, at.y + out.y * ry * deep, at.z + out.z * rx * deep);
    const face = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(1.4).add(out).normalize();
    const u = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(face).normalize().multiplyScalar(size * (0.8 + rnd() * 0.4)), v = V().crossVectors(face, u);
    B.quad(cell, o, u, v, round, tone * (0.62 + 0.3 * (up + 1) / 2 + 0.16 * deep + rnd() * 0.12));
  }
}

const TRUNK = [[0, 0.46], [0.35, 0.36], [0.9, 0.31], [2, 0.29]]; // at head height as thick as what stops bullets (0.3)
// a trunk: the foot ring, then on up, with a slight lean above head height
function trunk(B, rnd, sides, top, topR, hex, surf, far) {
  const rings = [...far ? [[0, 0.36]] : TRUNK, [(top + 2) / 2, (0.29 + topR) / 2 * 1.05], [top, topR]], lean = (rnd() - 0.5) * 0.25, lean2 = (rnd() - 0.5) * 0.25;
  const at = y => V(lean * Math.max(0, y - 2) / 4, y, lean2 * Math.max(0, y - 2) / 4);
  B.tube(rings.map(r => at(r[0])), rings.map(r => r[1]), sides, hex, surf);
  return at;
}

// each tree: (level) -> geometry. level 0 near, 1 further off
const TREES = {
  spruce(level) {
    const B = builder(), rnd = random(11), near = !level, at = trunk(B, rnd, near ? 8 : 5, 7.4, 0.04, 0x8d6f5c, S.bark, level);
    const tiers = near ? 12 : 6;
    for (let k = 0; k < tiers; k++) {
      const t = k / (tiers - 1), y = 1.75 + t * 5.3, long = 2.35 * (1 - t) + 0.6, n = near ? 7 - Math.round(t * 2) : 5, turn = rnd() * 6.3;
      for (let i = 0; i < n; i++) {
        const a = turn + i / n * 6.283 + (rnd() - 0.5) * 0.4, out = V(Math.sin(a), 0, Math.cos(a)), l = long * (0.85 + rnd() * 0.3), rise = 0.12 + t * 0.35 - rnd() * 0.12;
        const u = V(out.x, rise, out.z).normalize().multiplyScalar(l), v = V(out.z, (rnd() - 0.5) * 0.5, -out.x).multiplyScalar(l * (near ? 0.72 : 1));
        const o = at(y + rnd() * 0.25).addScaledVector(u, 0.5);
        const lit = V(out.x * 0.35, 0.94, out.z * 0.35).normalize(), tone = 0.62 + t * 0.35 + rnd() * 0.2;
        B.quad(CELL.spruce, o, u, v, lit, tone, l * 0.34);
        if (near) B.quad(CELL.spruce, o.clone().add(V(0, -l * 0.1, 0)), u, V(out.z * 0.15, l * 0.42, -out.x * 0.15), lit, tone * 0.8, l * 0.34);
      }
    }
    // the dark heart of it, and the leader
    B.geo(new THREE.ConeGeometry(near ? 0.6 : 1.15, 4.9, near ? 7 : 5, 1, true).translate(0, 4.4, 0), near ? 0x1d3420 : 0x2f5230, S.leaf);
    for (let i = 0; i < 3; i++) { const a = i * 2.09; B.quad(CELL.spruce, V(0, 7.45, 0).add(at(7.4).setY(0)), V(0, 1.2, 0), V(Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8), V(Math.cos(a), 0.6, -Math.sin(a)).normalize(), 1); }
    return B.make();
  },
  pine(level) { // tall and bare below, its needles in clouds at the top
    const B = builder(), rnd = random(23), near = !level, at = trunk(B, rnd, near ? 8 : 5, 6.8, 0.09, 0xc08a66, S.bark, level);
    const tops = [[0, 7.2, 0, 1], [1.3, 6.2, 0.4, 1.15], [-1.2, 6, -0.5, 1.2], [0.2, 5.4, 1.3, 1.05], [-0.3, 4.9, -1.2, 0.95], [1.1, 4.5, -0.7, 0.8], [-1, 4.2, 0.8, 0.75]];
    for (const [x, y, z, r] of tops) {
      const c = V(x, y, z).add(at(y).setY(0));
      if (near && y < 7) B.tube([at(y - 0.9), c.clone().setY(y - 0.1)], [0.09, 0.03], 4, 0xc08a66);
      crown(B, rnd, CELL.tuft, c, r, r * 0.55, near ? 17 : 6, near ? r * 1.15 : r * 1.65);
    }
    if (near) for (let k = 0; k < 5; k++) { const a = k * 2.3, y = 2 + k * 0.45, p = at(y); B.tube([p, p.clone().add(V(Math.sin(a) * 0.65, 0.05, Math.cos(a) * 0.65))], [0.06, 0.015], 3, 0x6e5242); } // dead stubs
    return B.make();
  },
  oak(level) {
    const B = builder(), rnd = random(37), near = !level, at = trunk(B, rnd, near ? 9 : 5, 3.6, 0.2, 0xa89480, S.bark, level);
    const limbs = [[1.7, 5, 0.5], [-1.5, 4.8, -0.9], [0.3, 5.3, -1.7], [-0.8, 5.5, 1.5], [0.2, 6.3, 0.1], [1.5, 3.9, -1.2], [-1.8, 3.8, 0.4]];
    for (const [i, [x, y, z]] of limbs.entries()) {
      const c = V(x, y, z), from = at(2.3 + i % 3 * 0.45);
      if (near) B.tube([from, from.clone().lerp(c, 0.55).add(V(0, 0.45, 0)), c], [0.15, 0.085, 0.03], 5, 0x968270);
      else if (i < 4) B.tube([from, c], [0.15, 0.05], 3, 0x968270);
      crown(B, rnd, CELL.oak, c, 1.2, 0.95, near ? 21 : 6, near ? 1.3 : 1.95);
    }
    crown(B, rnd, CELL.oak, V(0, 4.7, 0), 1.7, 1.25, near ? 26 : 8, near ? 1.35 : 2, 0.8);
    return B.make();
  },
  birch(level) {
    const B = builder(), rnd = random(41), near = !level, at = trunk(B, rnd, near ? 8 : 5, 7, 0.06, 0xdcd8cc, S.birch, level);
    const tufts = [[0, 7.2, 0, 0.75], [0.8, 6.3, 0.3, 0.95], [-0.9, 6, -0.3, 0.95], [0.1, 5.4, -1, 1], [-0.4, 4.9, 0.95, 0.95], [1.1, 4.6, -0.3, 0.8], [-1.1, 4.1, 0.2, 0.7], [0.5, 3.6, 0.8, 0.65]];
    for (const [x, y, z, r] of tufts) {
      const c = V(x, y, z).add(at(y).setY(0));
      if (near && y < 7) B.tube([at(y - 0.8), c], [0.07, 0.015], 4, 0x8c8478, S.bark);
      crown(B, rnd, CELL.birch, c, r, r * 0.85, near ? 12 : 4, near ? r * 0.95 : r * 1.7);
    }
    return B.make();
  },
  willow(level) {
    const B = builder(), rnd = random(53), near = !level, at = trunk(B, rnd, near ? 9 : 5, 3, 0.26, 0x998a72, S.bark, level);
    const n = near ? 9 : 5;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + rnd() * 0.4, out = V(Math.sin(a), 0, Math.cos(a)), tip = out.clone().multiplyScalar(1.7 + rnd() * 0.5).add(V(0, 4.3 + rnd() * 0.9, 0));
      const from = at(2.4 + rnd() * 0.5);
      if (near) B.tube([from, from.clone().lerp(tip, 0.5).add(V(0, 1, 0)), tip], [0.14, 0.08, 0.025], 5, 0x8a7a62);
      crown(B, rnd, CELL.birch, tip.clone().multiplyScalar(0.85).setY(tip.y + 0.1), 1.1, 0.7, near ? 7 : 2, near ? 1.1 : 1.8, 0.95);
      for (let k = 0; k < (near ? 4 : 2); k++) { // the whips
        const p = tip.clone().multiplyScalar(0.55 + k * 0.17).setY(tip.y + 0.35 - k * 0.12), long = 1.9 + rnd() * 1.1, turn = a + (rnd() - 0.5) * 1.6;
        const u = V(Math.cos(turn), 0, -Math.sin(turn)).multiplyScalar(near ? 1.15 : 1.8);
        B.quad(CELL.willow, p.addScaledVector(V(0, 1, 0), -long / 2), u, V(out.x * -0.25, long, out.z * -0.25), V(out.x, 0.55, out.z).normalize(), 0.8 + rnd() * 0.3);
      }
    }
    crown(B, rnd, CELL.birch, V(0, 5, 0), 1.6, 1, near ? 14 : 4, near ? 1.3 : 2.2, 0.85);
    return B.make();
  },
};

// low plants: the same way, standing on y = 0
function fronds(B, rnd, n, long, wide, rise, cell, segs) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + rnd(), out = V(Math.sin(a), 0, Math.cos(a)), l = long * (0.75 + rnd() * 0.5), u = V(out.x * l, rise * (0.6 + rnd() * 0.8), out.z * l);
    B.quad(cell, V(0, 0.05, 0).addScaledVector(u, 0.5), u, V(out.z, 0, -out.x).multiplyScalar(wide), V(out.x * 0.35, 1, out.z * 0.35).normalize(), 0.8 + rnd() * 0.4, segs ? u.y * 0.85 : 0);
  }
}
function crossed(B, cell, n, w, h, tone, turn = 0) {
  for (let i = 0; i < n; i++) { const a = turn + i / n * 3.1416; B.quad(cell, V(0, h / 2 - 0.02, 0), V(Math.cos(a) * w, 0, Math.sin(a) * w), V(0, h, 0), V(0, 1, 0), tone); }
}
const PLANTS = {
  bush(level) {
    const B = builder(), rnd = random(61), near = !level;
    if (near) for (let i = 0; i < 6; i++) { const a = i * 1.05 + rnd(); B.tube([V(0, 0, 0), V(Math.sin(a) * 0.5, 0.45 + rnd() * 0.3, Math.cos(a) * 0.5)], [0.035, 0.012], 3, 0x6a5a44); }
    crown(B, rnd, CELL.leaves, V(0, 0.45, 0), 0.75, 0.5, near ? 26 : 8, near ? 0.62 : 1.05);
    crown(B, rnd, CELL.leaves, V(0.5, 0.32, 0.25), 0.45, 0.36, near ? 10 : 2, near ? 0.5 : 0.8);
    return B.make();
  },
  shrub(level) {
    const B = builder(), rnd = random(67), near = !level;
    for (let i = 0; i < (near ? 5 : 2); i++) { const a = i * 1.26 + rnd(); B.tube([V(0, 0, 0), V(Math.sin(a) * 0.25, 0.6, Math.cos(a) * 0.25), V(Math.sin(a) * 0.55, 1.1 + rnd() * 0.3, Math.cos(a) * 0.55)], [0.055, 0.035, 0.012], near ? 4 : 3, 0x72604a); }
    for (const [x, y, z, r] of [[0, 1.05, 0, 0.75], [0.55, 0.75, 0.3, 0.55], [-0.5, 0.82, -0.35, 0.55], [0, 0.5, -0.4, 0.45]]) crown(B, rnd, CELL.leaves, V(x, y, z), r, r * 0.72, near ? 12 : 3, near ? r * 0.85 : r * 1.55, 0.92);
    return B.make();
  },
  fern(level) { const B = builder(); fronds(B, random(71), level ? 7 : 13, 0.85, 0.46, 0.85, CELL.fern, !level); return B.make(); },
  clump() { const B = builder(); crossed(B, CELL.blades, 3, 0.95, 0.85, 1.05); return B.make(); },
  flowers() { const B = builder(); crossed(B, CELL.flowers, 3, 0.75, 0.55, 1.1); return B.make(); },
  reeds() { const B = builder(); crossed(B, CELL.reeds, 3, 0.95, 1.15, 1.05); return B.make(); },
  stump(level) { // low enough to step over
    const B = builder(), rnd = random(79), sides = level ? 6 : 11;
    B.tube([V(0, -0.1, 0), V(0, 0.12, 0), V(0.01, 0.4, 0)], [0.4, 0.29, 0.25], sides, 0x8d735e);
    B.disc(V(0.01, 0.4, 0), V(0, 1, 0), 0.25, sides, 0xb59470, S.planks);
    if (!level) {
      for (let i = 0; i < 5; i++) { const a = i * 1.3 + rnd() * 0.5; B.tube([V(Math.sin(a) * 0.18, 0.16, Math.cos(a) * 0.18), V(Math.sin(a) * 0.5, 0.04, Math.cos(a) * 0.5), V(Math.sin(a) * 0.75, -0.08, Math.cos(a) * 0.75)], [0.1, 0.06, 0.02], 4, 0x7d6450); }
      for (let i = 0; i < 4; i++) { const a = i * 1.7; B.tube([V(Math.sin(a) * 0.18, 0.38, Math.cos(a) * 0.18), V(Math.sin(a) * 0.2, 0.45 + rnd() * 0.12, Math.cos(a) * 0.2)], [0.06, 0.005], 3, 0x9a7a5a); }
    }
    return B.make();
  },
  log(level) { // lying along x
    const B = builder(), rnd = random(83), sides = level ? 6 : 11;
    const pts = [V(-2.1, 0.27, 0), V(-0.7, 0.24, 0.05), V(0.7, 0.26, -0.04), V(2.1, 0.25, 0)], radii = [0.33, 0.3, 0.29, 0.27];
    B.tube(pts, radii, sides, 0x8a6f5a);
    B.disc(pts[0], V(-1, 0, 0), radii[0], sides, 0xac8b68, S.planks); B.disc(pts[3], V(1, 0, 0), radii[3], sides, 0x9a7c5c, S.planks);
    if (!level) {
      for (const [x, a, l] of [[-1.1, 0.5, 0.45], [0.3, -0.9, 0.3], [1.3, 0.15, 0.55]]) { const to = V(x + 0.18, 0.27 + Math.cos(a) * l, Math.sin(a) * (l + 0.2)); B.tube([V(x, 0.27, 0), to], [0.11, 0.05], 5, 0x7d6450); B.disc(to, V().subVectors(to, V(x, 0.27, 0)).normalize(), 0.05, 5, 0x9a7c5c, S.planks); }
      for (let i = 0; i < 4; i++) { const x = -1.6 + i * 1.05 + rnd() * 0.3; B.geo(new THREE.IcosahedronGeometry(0.2, 0).scale(1.6, 0.35, 1).translate(x, 0.5, rnd() * 0.16 - 0.08), 0x4c6426, S.leaf); } // moss
    }
    return B.make();
  },
};

// A rock fills the upright cylinder that stops bodies and bullets: radius 1.05, its top 0.8 above where it is set.
function rockShape(detail, seed) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, rnd = random(seed), seen = new Map();
  const bump = (v, f) => Math.sin(v.x * f + seed) * Math.sin(v.y * f * 1.3 + 2) * Math.sin(v.z * f * 0.9 + 4);
  const cuts = Array.from({ length: 9 }, () => [V(rnd() - 0.5, rnd() * 0.6 - 0.15, rnd() - 0.5).normalize(), 0.86 + rnd() * 0.2]);
  const v = V(), tones = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const key = v.x.toFixed(3) + v.y.toFixed(3) + v.z.toFixed(3);
    if (!seen.has(key)) {
      const d = v.clone().normalize(), flat = Math.hypot(d.x, d.z), q = V(d.x, 0, d.z).multiplyScalar(flat > 1e-6 ? Math.pow(flat, 0.42) * 1.12 / flat : 0);
      q.y = Math.sign(d.y) * Math.pow(Math.abs(d.y), 0.62) * 0.86;
      for (const [n, far] of cuts) { const s = q.dot(n); if (s > far) q.addScaledVector(n, (far - s) * 0.9); } // broken faces
      const rough = 1 + bump(d, 3.1) * 0.14 + bump(d, 7.3) * 0.08 + bump(d, 17) * 0.035;
      q.x *= rough; q.z *= rough; q.y *= 1 + (rough - 1) * 0.6;
      if (q.y < 0) q.y *= 1.5; // deep underneath, so none float on a slope
      seen.set(key, q);
    }
    const q = seen.get(key); p.setXYZ(i, q.x, q.y, q.z);
    tones.push(q.y);
  }
  return g;
}
const rock = seed => (level, rich) => {
  const B = builder(), detail = [rich ? 3 : 2, 1, 0][level];
  B.geo(rockShape(detail, seed), 0x8b857a, S.boulder);
  if (!level) { const rnd = random(seed + 1); for (let i = 0; i < 6; i++) { const a = rnd() * 6.3, r = 1.05 + rnd() * 0.3, s = 0.07 + rnd() * 0.13; B.geo(new THREE.DodecahedronGeometry(s, 0).scale(1.2, 0.7, 1).rotateY(a * 3).translate(Math.sin(a) * r, 0.28, Math.cos(a) * r), 0x7a7468, S.boulder); } }
  return B.make();
};

// far away a tree is two crossed pictures and one seen from above
function impostor(cell, w, h, lid, span) {
  const B = builder();
  for (let i = 0; i < 2; i++) { const a = i * 1.5708; B.quad(cell, V(0, h / 2 + 0.1, 0), V(Math.cos(a) * w, 0, Math.sin(a) * w), V(0, h, 0), V(Math.sin(a) * 0.5, 0.82, Math.cos(a) * 0.5).normalize(), 0.82); }
  B.quad(cell, V(0, lid, 0), V(span, 0, 0), V(0, 0, -span), V(0, 1, 0), 0.9, 0, [0.25, 0.1, 0.75, 0.6]);
  return B.make();
}
const FAR = { // picture, width, height, how high the top one lies and how wide
  spruce: [CELL.iSpruce, 5.6, 8.1, 3, 2.6], pine: [CELL.iPine, 5.6, 8.1, 5.6, 2.4], oak: [CELL.iOak, 7, 7.3, 5, 4], birch: [CELL.iBirch, 5, 8, 5.4, 2.2], willow: [CELL.iWillow, 6.6, 6.8, 4.4, 4],
  bush: [CELL.iBush, 2, 1.45, 0.55, 1.2], shrub: [CELL.iBush, 2.2, 2.3, 1.1, 1.3],
};
const ROCKS = { rock: rock(5), rock2: rock(17), rock3: rock(29) };
const pebble = (level, rich) => { const B = builder(); B.geo(rockShape(rich ? 1 : 0, 41), 0x877e6c, S.boulder); return B.make(); }; // too low to matter to anyone

// how far each kind is drawn: [near, further, furthest], metres; null: as far as anything
const REACH = rich => ({
  tree: rich ? [42, 135, null] : [22, 75, null], bush: rich ? [30, 90, null] : [16, 55, null], small: rich ? [55] : [30], fern: rich ? [26, 60] : [14, 34],
  reeds: rich ? [110] : [70], pebble: rich ? [45] : [26], stump: rich ? [30, 110] : [18, 60], log: rich ? [45, 200] : [25, 120], rock: rich ? [40, 160, null] : [22, 100, null],
});
const GROUPOF = kind => TREES[kind] ? 'tree' : ROCKS[kind] ? 'rock' : kind === 'bush' || kind === 'shrub' ? 'bush' : kind === 'clump' || kind === 'flowers' ? 'small' : kind;

export function makeNature({ prop, rich }) {
  const map = atlas(rich ? 256 : 128);
  const foliage = new THREE.MeshLambertMaterial({ vertexColors: true, map, alphaTest: 0.42, side: THREE.DoubleSide, alphaToCoverage: rich });
  foliage.onBeforeCompile = s => {
    s.uniforms.uTime = time;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  vec3 foot = instanceMatrix[3].xyz;
  float sway = clamp(position.y * 0.35, 0.0, 1.0);
  transformed.x += (sin(uTime * 1.5 + foot.x * 0.3 + position.y + position.z * 1.7) + 0.4 * sin(uTime * 3.7 + position.x * 3.0 + foot.z)) * 0.045 * sway;
  transformed.z += sin(uTime * 1.2 + foot.z * 0.3 + position.x * 1.3) * 0.035 * sway;
#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = normalize(vNormal); totalEmissiveRadiance += diffuseColor.rgb * 0.13; // lit as a round crown, with some light through`);
  };
  foliage.customProgramCacheKey = () => 'foliage';

  const group = new THREE.Group(), reach = REACH(rich), kinds = {}, items = new Map(), GRID = 32;
  const shapes = { ...TREES, ...PLANTS, ...ROCKS, pebble };
  for (const kind in shapes) {
    const set = reach[GROUPOF(kind)], levels = set.map((far, level) => {
      if (FAR[kind] && level === 2) return impostor(...FAR[kind]);
      return shapes[kind](level, rich);
    });
    kinds[kind] = { set, levels, total: 0, meshes: null };
  }
  const put = (kind, x, y, z, turn, s, tint) => {
    const k = Math.floor(x / GRID) * 4096 + Math.floor(z / GRID);
    (items.get(k) ?? items.set(k, { x: (Math.floor(x / GRID) + 0.5) * GRID, z: (Math.floor(z / GRID) + 0.5) * GRID, list: [] }).get(k)).list.push({ kind, x, y, z, turn, s, tint: tint ?? 0.84 + spot(x, z, 3) * 0.3 });
    kinds[kind].total++;
  };
  // what the island calls a pine, an oak or a rock becomes one of several
  function plant(kind, x, y, z, turn, s) {
    const h = spot(x, z, 1);
    if (kind === 'pine') kind = spot(Math.floor(x / 60), Math.floor(z / 60), 2) < 0.3 ? (h < 0.85 ? 'pine' : 'spruce') : h < 0.92 ? 'spruce' : 'pine';
    else if (kind === 'oak') kind = y < 5 && h < 0.75 ? 'willow' : spot(Math.floor(x / 45), Math.floor(z / 45), 4) < 0.3 ? (h < 0.85 ? 'birch' : 'oak') : h < 0.93 ? 'oak' : 'birch';
    else if (kind === 'rock') kind = h < 0.34 ? 'rock' : h < 0.67 ? 'rock2' : 'rock3';
    else if (kind === 'clump' && h < 0.14) { kind = 'stump'; s = 0.7 + spot(x, z, 5) * 0.4; }
    else if (kind === 'fern' && h < 0.2) kind = 'clump';
    put(kind, x, y, z, turn, s);
  }

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = V(), Sc = V(), UP = V(0, 1, 0), tilt = new THREE.Quaternion();
  const matrix = it => { // kept once worked out
    if (it.m) return it.m;
    Q.setFromAxisAngle(UP, it.turn);
    if (it.kind === 'log' || it.kind === 'fern') Q.premultiply(tilt.setFromAxisAngle(P.set(Math.cos(it.turn * 3), 0, Math.sin(it.turn * 3)), 0.05));
    return it.m = M.compose(P.set(it.x, it.y, it.z), Q, Sc.set(it.s, it.s, it.s)).elements.slice();
  };

  let extra = 0, ready = false;
  function build() { // the meshes, once everything has been put down
    ready = true;
    for (const [kind, K] of Object.entries(kinds)) {
      const room = Math.max(1, K.total + (kind === 'clump' || kind === 'flowers' ? extra : 0));
      const matrices = K.levels.map(() => new THREE.InstancedBufferAttribute(new Float32Array(room * 16), 16).setUsage(THREE.DynamicDrawUsage));
      const colours = K.levels.map(() => new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3).setUsage(THREE.DynamicDrawUsage));
      K.meshes = K.levels.map((g, level) => {
        const list = [g.solid && [g.solid, prop], g.card && [g.card, foliage]].filter(Boolean).map(([geometry, material]) => {
          const mesh = new THREE.InstancedMesh(geometry, material, 1);
          mesh.instanceMatrix = matrices[level]; mesh.instanceColor = colours[level];
          mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false;
          mesh.castShadow = level === 0 && kind !== 'clump' && kind !== 'flowers' || rich && level === 1 && !!TREES[kind];
          mesh.receiveShadow = level < 2; if (kind === 'pebble') mesh.castShadow = false;
          mesh.name = kind + level;
          group.add(mesh);
          return mesh;
        });
        return { list, m: matrices[level], c: colours[level], n: 0 };
      });
    }
  }

  // reeds in the shallows, stones and driftwood along every shore; nothing here blocks or hides
  function shore(half, height, clear) {
    const STEP = 2.2;
    for (let j = -Math.floor(half / STEP); j < half / STEP; j++) for (let i = -Math.floor(half / STEP); i < half / STEP; i++) {
      const r = spot(i, j, 21);
      if (r > 0.75) continue;
      const x = (i + spot(i, j, 22)) * STEP, z = (j + spot(i, j, 23)) * STEP, y = height(x, z);
      if (y < -0.7 || y > 1.3) continue;
      const q = spot(i, j, 24), turn = q * 40, inland = Math.hypot(x, z) < half * 0.55;
      if (y < 0.35 && spot(Math.floor(x / 17), Math.floor(z / 17), 25) < (inland ? 0.5 : 0.1)) { if (clear(x, z)) for (const [a, b, s] of [[0, 0, 1], [0.8, 0.3, 0.75], [-0.4, -0.7, 0.6]]) { const h = height(x + a, z + b); if (h < 0.4 && h > -0.7) put('reeds', x + a, h - 0.05, z + b, turn + a * 3, s * (0.85 + q * 0.6)); } }
      else if (r < 0.1 && y > -0.3) { const s = 0.08 + q * q * 0.2; if (clear(x, z)) put('pebble', x, y + s * 0.1, z, turn, s); }
      else if (r > 0.744 && y > 0.2 && clear(x, z)) put('log', x, y - 0.05, z, turn, 0.22 + q * 0.25); // driftwood
    }
  }

  // tufts of seeding grass and flowers in the meadows, near the eye only; always the same places
  let meadow = () => {};
  const scatter = (grassy, height, floor) => {
    const STEP = 3.1, far = reach.small[0] * 0.8;
    extra = Math.ceil(3.2 * (far / STEP) ** 2);
    const kept = new Map();
    meadow = (x, z, add) => {
      for (let j = Math.floor((z - far) / STEP); j <= (z + far) / STEP; j++) for (let i = Math.floor((x - far) / STEP); i <= (x + far) / STEP; i++) {
        const key = i * 65536 + j;
        let it = kept.get(key);
        if (it === undefined) {
          it = null;
          const px = (i + spot(i, j, 6)) * STEP, pz = (j + spot(i, j, 7)) * STEP, patch = spot(Math.floor(px / 11), Math.floor(pz / 11), 8), r = spot(i, j, 9);
          if (grassy(px, pz) && r < (patch < 0.35 ? 0.65 : 0.1)) {
            const y = height(px, pz);
            if (floor(px, pz, y) < y + 0.05) {
              const bloom = patch < 0.13 && r < 0.4;
              it = { kind: bloom ? 'flowers' : 'clump', x: px, y: y - 0.04, z: pz, turn: r * 40, s: bloom ? 0.55 + r * 0.6 : 0.4 + spot(i, j, 10) * 0.45, tint: 0.85 + spot(i, j, 11) * 0.3 };
            }
          }
          kept.set(key, it);
          if (kept.size > 40000) kept.clear();
        }
        if (it && Math.hypot(it.x - x, it.z - z) < far) add(it);
      }
    };
  };

  let lastX = 1e9, lastZ = 1e9, lastDist = 0, lastAir = false;
  function show(x, z, dist, air) {
    if (!ready) build();
    if (Math.hypot(x - lastX, z - lastZ) < 8 && Math.abs(dist - lastDist) < 60 && air === lastAir) return;
    lastX = x; lastZ = z; lastDist = dist; lastAir = air;
    for (const K of Object.values(kinds)) for (const L of K.meshes) L.n = 0;
    const add = it => {
      const K = kinds[it.kind], dx = it.x - x, dz = it.z - z, d = Math.sqrt(dx * dx + dz * dz), top = K.set.length - 1;
      let level = 0;
      if (air) { level = top; if (!FAR[it.kind] && !ROCKS[it.kind]) return; }
      else while (level <= top && d > (K.set[level] ?? 1e9)) level++;
      if (level > top) return;
      const L = K.meshes[level];
      L.m.array.set(matrix(it), L.n * 16);
      const c = L.c.array, o = L.n * 3;
      c[o] = it.tint * (it.warm ??= 0.96 + 0.08 * spot(it.x, it.z, 12)); c[o + 1] = it.tint; c[o + 2] = it.tint * 0.95;
      L.n++;
    };
    const far = (dist + 182) ** 2, mid = v => (Math.floor(v / 256) + 0.5) * 256; // only over chunks that are drawn
    for (const cell of items.values()) if ((mid(cell.x) - x) ** 2 + (mid(cell.z) - z) ** 2 < far) for (const it of cell.list) add(it);
    if (!air) meadow(x, z, add);
    for (const K of Object.values(kinds)) for (const L of K.meshes) {
      for (const a of [L.m, L.c]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, L.n) * a.itemSize); a.needsUpdate = true; }
      for (const mesh of L.list) { mesh.count = L.n; mesh.visible = L.n > 0; }
    }
  }

  return { items, group, plant, put, scatter, shore, show, map, texBytes: map.mipmaps.reduce((a, m) => a + m.data.length, 0) };
}

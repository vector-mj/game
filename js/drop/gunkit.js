// What the guns are built from: shaped parts, one material with textures made here, and three levels of detail.
import * as THREE from '../../vendor/three.js';

// paints: c colour, t texture, m how metallic, r how rough, w how much the edges wear
const P = (c, t, m, r, w = 1) => ({ c, t, m, r, w });
const T = { blued: 0, park: 1, wood: 2, poly: 3, check: 4, weave: 5, camo: 6, turned: 7, stone: 8 };
const TILE = [0.16, 0.09, 0.26, 0.05, 0.02, 0.012, 0.22, 0.08, 0.11]; // metres across each texture
export const BLUED = P(0x363a43, T.blued, 0.85, 0.34), PARK = P(0x454844, T.park, 0.6, 0.55), BLACK = P(0x26282a, T.park, 0.5, 0.5),
  STEEL = P(0x8b9096, T.turned, 0.95, 0.3, 0.5), WORN = P(0x6d6b66, T.blued, 0.9, 0.4), BRASS = P(0xc59a48, T.turned, 1, 0.3, 0.3), COPPER = P(0xb5714a, T.turned, 1, 0.34, 0.3),
  WALNUT = P(0x55301a, T.wood, 0, 0.6, 0.5), BIRCH = P(0x7e4a24, T.wood, 0, 0.58, 0.5), BEECH = P(0x683a1e, T.wood, 0, 0.62, 0.5),
  POLY = P(0x353833, T.poly, 0.05, 0.62, 0.5), DARK = P(0x1d1f20, T.poly, 0.1, 0.58, 0.5), TAN = P(0x7a6a4a, T.poly, 0.05, 0.6, 0.5), OLIVE = P(0x4f5839, T.park, 0.35, 0.55), BONE = P(0xd6cfae, T.park, 0, 0.5),
  RUBBER = P(0x202121, T.check, 0, 0.85, 0.2), GRIPWOOD = P(0x5c3419, T.check, 0, 0.5, 0.5), CHECKED = P(0x30322f, T.check, 0.05, 0.65, 0.4),
  CANVAS = P(0x6e6a48, T.weave, 0, 0.95, 0.2), LEATHER = P(0x4a3020, T.poly, 0, 0.7, 0.3), TAPE = P(0xb89a5a, T.weave, 0, 0.85, 0),
  WOODS = P(0x4e5938, T.camo, 0.1, 0.6, 0.4), SAND = P(0x7f6d4c, T.camo, 0.1, 0.62, 0.4),
  GLASS = P(0x2d4f74, T.turned, 1, 0.04, 0), RED = P(0x8c2f28, T.park, 0.3, 0.45), HULL = P(0xa8261c, T.poly, 0, 0.45, 0), EDGED = P(0xd3d9de, T.turned, 1, 0.18, 0),
  IRON = P(0x37393c, T.park, 0.75, 0.5), CLAY = P(0x8a3e28, T.stone, 0, 0.95, 0), MORTAR = P(0x948876, T.stone, 0, 1, 0), STONE = P(0x726e66, T.stone, 0, 0.9, 0), STONE2 = P(0x55524b, T.stone, 0, 0.95, 0);
export const paint = (of, c) => ({ ...of, c });

// ---------- shapes ----------
// A part is a function of the level of detail (0 full, 2 crude) that returns triangles: [position, normal, is an edge] three times over.
const V = (x, y, z) => new THREE.Vector3(x, y, z), _a = V(), _b = V(), _n = V();
function tri(out, a, b, c) { // turned to face the way its normals say
  _n.subVectors(b[0], a[0]).cross(_a.subVectors(c[0], a[0]));
  if (_n.lengthSq() < 1e-16) return;
  if (_n.dot(_b.copy(a[1]).add(b[1]).add(c[1])) < 0) out.push(a, c, b); else out.push(a, b, c);
}
const quad = (out, a, b, c, d) => { tri(out, a, b, c); tri(out, a, c, d); };
const part = (paint, make) => ({ paint, make });
export const sight = parts => parts.map(p => ({ ...p, sight: true }));
// the same parts, smaller, about a point of the gun's middle line
export const shrink = (parts, k, y, z) => parts.map(({ paint, make }) => ({ paint, make: lod => make(lod).map(([p, n, e]) => [V(p.x * k, y + (p.y - y) * k, z + (p.z - z) * k), n, e]) }));
export const each = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();

// a side view, points [z, y], made `w` thick with its edges rounded by `b` in `k` steps
export function prism(pts, w, paint, { x = 0, b = 0.0018, k = 1 } = {}) {
  return part(paint, lod => {
    const n = pts.length, out = [];
    let area = 0;
    pts.forEach(([z, y], i) => { const [z2, y2] = pts[(i + 1) % n]; area += z * y2 - z2 * y; });
    const turn = Math.sign(area) || 1;
    const edge = pts.map(([z, y], i) => { const [z2, y2] = pts[(i + 1) % n], l = Math.hypot(z2 - z, y2 - y) || 1; return [(y2 - y) / l * turn, -(z2 - z) / l * turn]; }); // outward
    const miter = pts.map((_, i) => { const p = edge[(i + n - 1) % n], q = edge[i], d = Math.max(0.35, 1 + p[0] * q[0] + p[1] * q[1]); return [(p[0] + q[0]) / d, (p[1] + q[1]) / d]; });
    const bev = lod ? 0 : Math.min(b, w * 0.42), steps = bev ? k : 0, rings = []; // from one face to the other: [x, inset, lean of the normal]
    for (let s = steps; s >= 0; s--) { const a = steps ? s / steps * Math.PI / 2 : 0; rings.push([-(w / 2 - bev + bev * Math.sin(a)), bev * (1 - Math.cos(a)), -a]); }
    for (let s = 0; s <= steps; s++) { const a = steps ? s / steps * Math.PI / 2 : 0; rings.push([w / 2 - bev + bev * Math.sin(a), bev * (1 - Math.cos(a)), a]); }
    const at = (r, i) => V(x + r[0], pts[i][1] - miter[i][1] * r[1], pts[i][0] - miter[i][0] * r[1]);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, soft = (p, q) => (p[0] * q[0] + p[1] * q[1] > 0.8 ? [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] : null);
      const ni = soft(edge[(i + n - 1) % n], edge[i]) ?? edge[i], nj = soft(edge[i], edge[j]) ?? edge[i];
      for (let r = 0; r + 1 < rings.length; r++) {
        const p = rings[r], q = rings[r + 1], wall = p[2] * q[2] <= 0 && p[1] === 0 && q[1] === 0, bevel = !wall;
        const lean = s => (steps === 1 && bevel ? Math.sign(p[2] + q[2]) * Math.PI / 4 : s[2]);
        const nor = (e, s) => V(Math.sin(lean(s)), e[1] * Math.cos(lean(s)), e[0] * Math.cos(lean(s)));
        quad(out, [at(p, i), nor(ni, p), bevel], [at(p, j), nor(nj, p), bevel], [at(q, j), nor(nj, q), bevel], [at(q, i), nor(ni, q), bevel]);
      }
    }
    for (const r of [rings[0], rings.at(-1)]) {
      const cap = pts.map((_, i) => at(r, i)), nor = V(Math.sign(r[0]) || 1, 0, 0);
      for (const f of THREE.ShapeUtils.triangulateShape(cap.map(p => new THREE.Vector2(p.z, p.y)), [])) tri(out, ...f.map(i => [cap[i], nor, false]));
    }
    return out;
  });
}
export const rect = (z0, z1, y0, y1) => [[z0, y0], [z1, y0], [z1, y1], [z0, y1]];
// a block, leaning by `a` about its middle
export function box(w, h, d, x, y, z, paint, { a = 0, b, k } = {}) {
  const s = Math.sin(a), c = Math.cos(a);
  return prism([[-d / 2, -h / 2], [d / 2, -h / 2], [d / 2, h / 2], [-d / 2, h / 2]].map(([u, v]) => [z + u * c + v * s, y - u * s + v * c]), w, paint, { x, b: b ?? Math.min(0.0016, h * 0.25, d * 0.25), k });
}
export const lean = (pts, z, y, a) => pts.map(([u, v]) => [z + u * Math.cos(a) + v * Math.sin(a), y - u * Math.sin(a) + v * Math.cos(a)]); // points turned as a grip leans

// turned on a lathe: points [along, radius]. axis z runs down the gun, x across it, y up
export function lathe(pts, paint, { x = 0, y = 0, z = 0, axis = 'z', sides } = {}) {
  return part(paint, lod => {
    const out = [], most = Math.max(...pts.map(p => p[1])), n = lod === 2 ? 5 : lod === 1 ? 8 : sides ?? (most > 0.045 ? 28 : most > 0.014 ? 18 : 10);
    const put = (t, r, c, s, nr, nt) => {
      const p = [r * c, r * s, t], m = [nr * c, nr * s, nt];
      const to = v => (axis === 'x' ? V(v[2], v[1], -v[0]) : axis === 'y' ? V(v[0], v[2], -v[1]) : V(v[0], v[1], v[2]));
      return [to(p).add(V(x, y, z)), to(m)];
    };
    for (let i = 0; i + 1 < pts.length; i++) {
      const [t0, r0] = pts[i], [t1, r1] = pts[i + 1], dt = t1 - t0, dr = r1 - r0, l = Math.hypot(dt, dr);
      if (!l || (!r0 && !r1)) continue;
      const nr = dt / l, nt = -dr / l, chamfer = Math.abs(dt) > 1e-6 && Math.abs(dr) > 1e-6 && l < 0.006;
      for (let s = 0; s < n; s++) {
        const q = [s, s + 1].map(k => { const a = k / n * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; });
        quad(out, ...[[t0, r0, 0], [t0, r0, 1], [t1, r1, 1], [t1, r1, 0]].map(([t, r, k]) => [...put(t, r, q[k][0], q[k][1], nr, nt), chamfer]));
      }
    }
    return out;
  });
}
// a profile for one side or the other: kept running forward, so it still faces out
export const side = (pts, s) => (s < 0 ? pts.map(([t, r]) => [-t, r]).reverse() : pts);
// a plain round bar with its ends taken off
export const rod = (r, z0, z1, paint, at = {}) => { const e = Math.min(r * 0.25, (z1 - z0) / 4); return lathe([[z0, 0], [z0, r - e], [z0 + e, r], [z1 - e, r], [z1, r - e], [z1, 0]], paint, at); };
// the end of a barrel, with a hole down it
export const bore = (z0, z1, r, y, paint, hole = r * 0.55) => [lathe([[z0, r], [z1 - 0.002, r], [z1, r - 0.0015], [z1, hole]], paint, { y }), lathe([[z1, hole], [z1 - 0.02, hole * 0.9], [z1 - 0.02, 0]], DARK, { y })];
// pins and screws show on both sides; `w` is the thickness of what they go through
export const screw = (y, z, w, r = 0.0045, paint = STEEL) => [-1, 1].flatMap(s => [lathe(side([[0, 0], [0, r], [0.0012, r * 0.85], [0.0012, 0]], s), paint, { x: s * w / 2, y, z, axis: 'x', sides: 10 }),
  box(0.0006, r * 0.32, r * 1.5, s * (w / 2 + 0.0014), y, z, DARK, { a: 0.6 + z * 40 % 1, b: 0 })]);
// a mounting rail: a bar with its teeth
export const rail = (z0, z1, y, paint = BLACK, w = 0.019) => [prism(rect(z0, z1, y - 0.007, y - 0.002), w * 0.75, paint, { b: 0.001 }),
  ...each(Math.floor((z1 - z0) / 0.0095), i => box(w, 0.0045, 0.0052, 0, y, z0 + 0.005 + i * 0.0095, paint, { b: 0.0012 }))];
// shallow cuts seen on both sides of something `w` wide
export const slots = (n, z, dz, y, h, w, len, paint = DARK, a = 0) => each(n, i => box(w + 0.0012, h, len, 0, y, z + i * dz, paint, { a, b: 0 }));
// a ribbon through points [x, y, z]: slings, belts, springs of leather
export function strap(pts, w, t, paint) {
  return part(paint, lod => {
    const out = [], curve = new THREE.CatmullRomCurve3(pts.map(p => V(...p))), n = lod ? 8 : 24, side = V(), up = V(), rings = [];
    for (let i = 0; i <= n; i++) {
      const at = curve.getPoint(i / n), along = curve.getTangent(i / n);
      side.set(1, 0, 0).addScaledVector(along, -along.x).normalize(); up.crossVectors(along, side).normalize();
      rings.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at.clone().addScaledVector(side, a * w / 2).addScaledVector(up, b * t / 2)));
      rings.at(-1).n = [up.clone().negate(), side.clone(), up.clone(), side.clone().negate()];
    }
    for (let i = 0; i < n; i++) for (let f = 0; f < 4; f++) {
      const g = (f + 1) % 4, p = rings[i], q = rings[i + 1];
      quad(out, [p[f], p.n[f], false], [p[g], p.n[f], false], [q[g], q.n[f], false], [q[f], q.n[f], false]);
    }
    return out;
  });
}
// any three.js shape, with flat faces
export function solid(geometry, paint) {
  return part(paint, () => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position, out = [];
    g.computeVertexNormals();
    for (let i = 0; i < p.count; i += 3) out.push(...[0, 1, 2].map(k => [V().fromBufferAttribute(p, i + k), V().fromBufferAttribute(g.attributes.normal, i + k), false]));
    return out;
  });
}

// any three.js shape made for a level, keeping its own normals: smooth where it is smooth
export function mold(shape, paint) {
  return part(paint, lod => {
    let g = shape(lod);
    if (g.index) g = g.toNonIndexed();
    const p = g.attributes.position, n = g.attributes.normal, out = [];
    for (let i = 0; i < p.count; i++) out.push([V().fromBufferAttribute(p, i), V().fromBufferAttribute(n, i), false]);
    return out;
  });
}

// ---------- one mesh out of many parts ----------
const LONG = [0, 0.028, 0.075], MID = [0, 0.0075, 0.017]; // what is too small to be worth drawing, at each level
function geometry(parts, lod) {
  const pos = [], nor = [], uv = [], col = [], mr = [], c = new THREE.Color(), box3 = new THREE.Box3(), size = V();
  for (const { paint: m, make } of parts) {
    const t = make(lod);
    if (lod) {
      box3.makeEmpty(); for (const v of t) box3.expandByPoint(v[0]);
      const [a, b] = box3.getSize(size).toArray().sort((p, q) => q - p);
      if (a < LONG[lod] || b < MID[lod]) continue;
    }
    c.set(m.c);
    for (let i = 0; i < t.length; i += 3) {
      _n.copy(t[i][1]).add(t[i + 1][1]).add(t[i + 2][1]);
      const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z), side = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
      for (let k = i; k < i + 3; k++) {
        const [p, n, edge] = t[k], s = 1 / TILE[m.t];
        pos.push(p.x, p.y, p.z); _b.copy(n).normalize(); nor.push(_b.x, _b.y, _b.z);
        uv.push((side === 2 ? p.x : p.z) * s, (side === 1 ? p.x : p.y) * s);
        col.push(c.r, c.g, c.b); mr.push(m.t / 255, m.m, m.r, edge ? m.w : 0);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  // packed small: a match holds many of these
  for (const [name, a, n, Type, one] of [['position', pos, 3, Float32Array, 0], ['normal', nor, 3, Int16Array, 32767], ['uv', uv, 2, Float32Array, 0], ['color', col, 3, Uint16Array, 65535], ['mr', mr, 4, Uint8Array, 255]])
    g.setAttribute(name, new THREE.BufferAttribute(Type.from(a, one ? v => Math.round(v * one) : v => v), n, !!one));
  return g;
}
export const levels = parts => [0, 1, 2].map(lod => geometry(parts, lod));

// ---------- textures, made here: red shade, green roughness, blue height, alpha where the finish is gone ----------
function textures() {
  const N = 256, layers = TILE.length, px = new Uint8Array(N * N * 4 * layers);
  let seed = 5;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const noise = (nx, ny) => { // repeating value noise, u and v from 0 to 1
    const g = Array.from({ length: nx * ny }, rnd), ease = t => t * t * (3 - 2 * t);
    return (u, v) => {
      const x = (u % 1 + 1) % 1 * nx, y = (v % 1 + 1) % 1 * ny, i = x | 0, j = y | 0, a = ease(x - i), b = ease(y - j);
      const at = (p, q) => g[q % ny * nx + p % nx];
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    };
  };
  const scratches = (n, len) => { // thin bright lines, mostly along the gun
    const m = new Float32Array(N * N);
    for (let i = 0; i < n; i++) {
      let x = rnd() * N, y = rnd() * N; const a = (rnd() - 0.5) * (rnd() < 0.2 ? 3 : 0.5), l = len * (0.3 + rnd()), s = 0.4 + rnd() * 0.6;
      for (let k = 0; k < l; k++, x += Math.cos(a), y += Math.sin(a)) m[((y | 0) + N) % N * N + ((x | 0) + N) % N] = s * Math.sin(Math.PI * k / l);
    }
    return m;
  };
  const make = (layer, f) => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const v = f(x / N, y / N, y * N + x);
      for (let k = 0; k < 4; k++) px[((layer * N + y) * N + x) * 4 + k] = Math.max(0, Math.min(255, v[k] * (k < 2 ? 128 : 255)));
    }
  };
  const cloud = noise(5, 5), mid = noise(19, 19), fine = noise(96, 96), grit = noise(256, 256), streak = noise(4, 90);
  const s0 = scratches(170, 46), s1 = scratches(70, 24);
  make(T.blued, (u, v, i) => { const s = s0[i], c = cloud(u, v), m = mid(u, v), pit = fine(u, v) > 0.8 ? 1 : 0; return [0.88 + 0.22 * c + 0.1 * (streak(u, v) - 0.5) - 0.12 * pit + 0.9 * s, 0.85 + 0.45 * m - 0.35 * s + 0.2 * pit, 0.5 - 0.15 * pit - 0.2 * s, 0.6 * c + 0.4 * m + s]; });
  make(T.park, (u, v, i) => { const s = s1[i], g = grit(u, v), c = cloud(u, v); return [0.86 + 0.2 * g + 0.14 * (c - 0.5) + 0.6 * s, 0.92 + 0.2 * mid(u, v) - 0.2 * s, g * 0.7, 0.55 * c + 0.35 * fine(u, v) + s]; });
  const warp = noise(3, 5), warp2 = noise(11, 16), pore = noise(40, 220);
  make(T.wood, (u, v, i) => {
    const w = v * 14 + warp(u, v) * 3.2 + warp2(u, v) * 0.7, ring = Math.pow(0.5 + 0.5 * Math.sin(w * Math.PI * 2), 3), dark = Math.max(0, pore(u, v) - 0.66) * 2.4, s = s1[i];
    return [1.14 - 0.3 * ring - 0.28 * dark + 0.3 * (cloud(u, v) - 0.5) + 0.35 * s, 0.85 + 0.3 * ring + 0.5 * dark, 0.6 - 0.35 * dark - 0.1 * ring, 0.5 * mid(u, v) + 0.5 * cloud(v, u) + s * 0.7];
  });
  make(T.poly, (u, v, i) => { const g = fine(u, v), h = grit(u, v); return [0.93 + 0.12 * g + 0.04 * h + 0.35 * s1[i], 0.9 + 0.2 * mid(u, v), g * 0.8 + h * 0.2, 0.6 * cloud(u, v) + 0.4 * mid(u, v) + s1[i] * 0.6]; });
  make(T.check, (u, v) => { const tooth = t => Math.abs((t % 1 + 1) % 1 - 0.5) * 2, h = Math.min(tooth((u + v) * 8), tooth((u - v) * 8)); return [0.72 + 0.5 * h + 0.1 * (grit(u, v) - 0.5), 1.1 - 0.25 * h, h, h * (0.4 + mid(u, v))]; });
  make(T.weave, (u, v) => { const a = Math.sin(u * Math.PI * 32) ** 2, b = Math.sin(v * Math.PI * 32) ** 2, h = ((Math.floor(u * 32) + Math.floor(v * 32)) % 2 ? a : b); return [0.7 + 0.45 * h + 0.2 * (fine(u, v) - 0.5), 1, h, mid(u, v)]; });
  const blot = noise(6, 6), blot2 = noise(7, 5), edge = noise(28, 28);
  make(T.camo, (u, v, i) => { const e = (edge(u, v) - 0.5) * 0.22, k = blot(u, v) + e, k2 = blot2(u, v) + e; return [0.92 + 0.16 * grit(u, v) + 0.4 * s1[i], 0.95 + 0.2 * mid(u, v), grit(u, v) * 0.6, k > 0.62 ? 0.1 : k2 > 0.64 ? 0.9 : 0.5]; });
  const lump = noise(13, 13), speck = noise(70, 70);
  make(T.stone, (u, v) => { const l = lump(u, v), f = fine(u, v), k = speck(u, v), pit = Math.max(0, k - 0.68) * 3; return [0.72 + 0.34 * l + 0.2 * f - 0.3 * pit + 0.25 * Math.max(0, grit(u, v) - 0.8) * 4, 1, 0.55 * l + 0.45 * f - 0.3 * pit, 0]; });
  const turnl = noise(3, 200);
  make(T.turned, (u, v, i) => [0.93 + 0.14 * turnl(u, v) + 0.06 * (cloud(u, v) - 0.5) + 0.3 * s1[i], 0.85 + 0.35 * turnl(u, v), 0.5 + 0.2 * turnl(u, v), 0.3 * cloud(u, v) + s1[i]]);
  return Object.assign(new THREE.DataArrayTexture(px, N, N, layers), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
}
function studio() { // what the metal mirrors: sky, ground and two lamps
  const W = 128, H = 64, px = new Uint16Array(W * H * 4), h = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const up = y / (H - 1) * 2 - 1, u = x / W, lamp = (at, hi, wide, tall) => Math.max(0, 1 - ((Math.min(Math.abs(u - at), 1 - Math.abs(u - at)) / wide) ** 2 + ((up - hi) / tall) ** 2));
    const sky = up > 0 ? [0.75 - 0.4 * up, 0.85 - 0.35 * up, 0.95 - 0.2 * up] : [0.3 + 0.12 * up, 0.25 + 0.1 * up, 0.2 + 0.08 * up];
    const l = lamp(0.2, 0.55, 0.09, 0.3) * 4 + lamp(0.68, 0.25, 0.04, 0.5) * 2.5 + lamp(0.45, 0.8, 0.2, 0.15) * 1.5;
    px.set([h(sky[0] + l), h(sky[1] + l * 0.95), h(sky[2] + l * 0.9), h(1)], (y * W + x) * 4);
  }
  return Object.assign(new THREE.DataTexture(px, W, H, THREE.RGBAFormat, THREE.HalfFloatType), { mapping: THREE.EquirectangularReflectionMapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
}

export const METAL = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1, envMap: studio() });
const uGun = { value: textures() };
METAL.onBeforeCompile = s => {
  s.uniforms.uGun = uGun;
  s.vertexShader = 'attribute vec4 mr; varying vec4 vMr; varying vec2 vSkin;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMr = mr; vSkin = uv;');
  s.fragmentShader = 'uniform highp sampler2DArray uGun; varying vec4 vMr; varying vec2 vSkin;\n' + s.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
      float layer = floor(vMr.x * 255.0 + 0.5);
      vec4 skin = texture(uGun, vec3(vSkin, layer));
      float bare = 0.0;
      if (abs(layer - 6.0) < 0.5) diffuseColor.rgb *= skin.a < 0.3 ? 0.35 : skin.a > 0.7 ? 1.9 : 1.0;
      else bare = vMr.w * smoothstep(0.42, 0.85, skin.a);
      diffuseColor.rgb *= skin.r * 1.9921875;
      diffuseColor.rgb = mix(diffuseColor.rgb, vMr.y > 0.3 ? vec3(0.42, 0.43, 0.45) : diffuseColor.rgb * 2.1 + 0.012, bare);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vMr.z * skin.g * 1.9921875 - 0.12 * bare, 0.04, 1.0);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(vMr.y, vMr.y > 0.3 ? 1.0 : vMr.y, bare);')
    .replace('#include <normal_fragment_maps>', `{
      vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
      float det = dot(sx, r1), bump = skin.b * (abs(vMr.x * 255.0 - 4.5) < 1.0 ? 0.0007 : vMr.x * 255.0 > 7.5 ? 0.0018 : 0.00016);
      vec3 g = sign(det) * (dFdx(bump) * r1 + dFdy(bump) * r2);
      normal = normalize(abs(det) * normal - g);
    }`);
};
METAL.customProgramCacheKey = () => 'gun';

// ---------- a mesh that draws as much of itself as the distance is worth ----------
let near = 6, mid = 22;
export const gunDetail = low => { near = low ? 3.5 : 7; mid = low ? 13 : 26; };
export function lodMesh(sets) {
  const mesh = new THREE.Mesh(sets[0], METAL), eye = new THREE.Object3D();
  eye.isLOD = eye.autoUpdate = true; // the renderer then asks it, camera in hand, on every frame it is seen
  eye.update = camera => {
    const a = mesh.matrixWorld.elements, b = camera.matrixWorld.elements;
    const d = camera.isPerspectiveCamera ? Math.hypot(a[12] - b[12], a[13] - b[13], a[14] - b[14]) * Math.tan(camera.fov * Math.PI / 360) / 0.7 : 0;
    mesh.geometry = mesh.levels[d < near ? 0 : d < mid ? 1 : 2];
  };
  mesh.add(eye); mesh.levels = sets; mesh.castShadow = true;
  return mesh;
}

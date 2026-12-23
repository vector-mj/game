// What a soldier looks like: one skinned shape made in code, different for every seed, in three levels of detail.
// The model faces +z, its left is +x, and it stands as the skeleton in soldier.js does.
import * as THREE from '../../vendor/three.js';

const V = THREE.Vector3, { sin, cos, PI, abs, max, min, sqrt, exp, sign } = Math;
const clamp = (x, a, b) => min(b, max(a, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bump = (x, y, cx, cy, rx, ry) => exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
const pow = (x, e) => sign(x) * abs(x) ** e;

// ---------- cloth: patterns painted by the graphics card, from where a point is on the standing body ----------
// aCloth: kind (0 smooth, 1 blotches, 2 small squares, 3 stripes, 4 plain cloth, 5 webbing, 6 skin, 7 leather), where the pattern starts
export const BODYMAT = new THREE.MeshLambertMaterial({ vertexColors: true });
BODYMAT.onBeforeCompile = s => {
  s.vertexShader = 'attribute vec2 aCloth; varying vec2 vCloth; varying vec3 vBind;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = aCloth; vBind = position;');
  s.fragmentShader = `varying vec2 vCloth; varying vec3 vBind;
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { float k = floor(vCloth.x + 0.5); vec3 p = vBind + vCloth.y;
    float fine = 1.0 - smoothstep(0.002, 0.012, length(fwidth(vBind))); // detail finer than a pixel fades out
    if (k == 1.0) { float a = vn(p * vec3(17.0, 12.0, 17.0)) + 0.35 * vn(p * 47.0), b = vn(p * vec3(14.0, 10.0, 14.0) + 7.3) + 0.35 * vn(p * 51.0 + 3.1);
      diffuseColor.rgb *= a > 0.84 ? vec3(0.55, 0.55, 0.5) : b > 0.86 ? vec3(1.45, 1.36, 1.12) : b < 0.44 ? vec3(0.9, 0.76, 0.6) : vec3(1.0); }
    if (k == 2.0) { vec3 q = floor(p * 75.0); float a = vn(q * 0.23) + 0.3 * h3(q), b = vn(q * 0.19 + 9.1) + 0.3 * h3(q + 5.0);
      diffuseColor.rgb *= a > 0.8 ? vec3(0.62) : b > 0.8 ? vec3(1.38, 1.34, 1.22) : b < 0.42 ? vec3(0.82, 0.8, 0.72) : vec3(1.0); }
    if (k == 3.0) { float a = sin(p.y * 62.0 + 9.0 * vn(p * 13.0) + 3.0 * sin(p.x * 31.0 + p.z * 24.0));
      diffuseColor.rgb *= a > 0.7 && vn(p * 19.0) > 0.45 ? vec3(0.64, 0.62, 0.55) : a < -0.85 && vn(p * 23.0) > 0.4 ? vec3(1.18, 1.13, 0.98) : vec3(1.0); }
    if (k >= 1.0 && k <= 4.0) { float crease = vn(p * vec3(16.0, 58.0, 16.0)) - 0.5; diffuseColor.rgb *= 1.0 + 0.26 * crease + fine * 0.16 * (vn(p * 420.0) - 0.5); }
    if (k == 5.0) diffuseColor.rgb *= 1.0 + 0.2 * (vn(p * 60.0) - 0.5) + fine * (0.2 * sin(p.y * 900.0) * sin((p.x + p.z) * 900.0));
    if (k == 6.0) diffuseColor.rgb *= (1.0 + 0.1 * (vn(p * 90.0) - 0.5) + 0.07 * (vn(p * 25.0) - 0.5) + fine * 0.14 * (vn(p * 520.0) - 0.5)) * mix(vec3(1.0), vec3(1.07, 0.93, 0.9), smoothstep(0.45, 0.8, vn(p * 48.0 + 5.0)));
    if (k == 7.0) diffuseColor.rgb *= 1.0 + 0.3 * (vn(p * 75.0) - 0.5) + fine * (0.45 * (vn(p * 480.0) - 0.5) + 0.25 * (vn(p * vec3(260.0, 90.0, 260.0)) - 0.5));
  }`);
};

// ---------- who this is ----------
function random(seed) { let s = (Math.imul(seed + 1, 2654435761) >>> 0) % 2147483647 || 1; const r = () => (s = s * 16807 % 2147483647) / 2147483647; r(); r(); return r; }
export const HEADGEAR = ['helmet', 'highcut', 'goggled', 'boonie', 'cap', 'beanie', 'wrap', 'bare'];
export const BOOTS = ['combat', 'leather', 'jungle', 'mountain', 'trail'];
export const PACKS = ['assault', 'ruck', 'slim', 'radio', 'medic', 'none'];
export const VESTS = ['carrier', 'rig', 'armour', 'harness'];
export const HAIRS = ['buzz', 'short', 'crop', 'curly', 'tail', 'bun', 'bob', 'braid', 'bald'];
const HAIRCOL = [0x17120e, 0x2b1d12, 0x47301b, 0x6b4a26, 0x9a7440, 0x7a3a1c, 0x55524e, 0x0e0d0d];
export function person(seed) {
  const r = random(seed), pick = a => a[r() * a.length | 0], range = (a, b) => a + (b - a) * r();
  const female = r() < 0.4, build = pick(['slim', 'medium', 'medium', 'muscular', 'muscular', 'heavy']);
  return {
    seed, female, build,
    headW: range(0.93, 1.07), jaw: female ? range(0.82, 0.9) : range(0.93, 1.08), chin: range(0.6, 1.35) * (female ? 0.6 : 1), noseL: range(0.8, 1.2), noseW: range(0.8, 1.3) * (female ? 0.85 : 1),
    brow: female ? range(0.3, 0.7) : range(0.7, 1.5), eyes: range(0.028, 0.033), lips: range(0.8, 1.2) * (female ? 1.25 : 0.9), cheek: range(0.5, 1.6), eyeCol: pick([0x2a1a10, 0x3a2614, 0x4a5a3a, 0x3a5570, 0x20140c]),
    hair: female ? pick(['tail', 'tail', 'bun', 'bob', 'braid', 'crop']) : pick(['buzz', 'buzz', 'short', 'short', 'crop', 'curly', 'bald']), hairCol: pick(HAIRCOL),
    face: female ? 'clean' : pick(['clean', 'clean', 'stubble', 'stubble', 'beard', 'beard', 'moustache', 'goatee']), scar: r() < 0.12, paint: r() < 0.14,
    head: pick(HEADGEAR), headset: r() < 0.45, glasses: r() < 0.22,
    vest: pick(['carrier', 'carrier', 'carrier', 'rig', 'armour', 'harness']), pack: pick(PACKS), boots: pick(BOOTS), gloves: pick(['black', 'tan', 'fingerless', 'leather', 'fingerless', 'none']),
    sleeves: r() < (build === 'muscular' ? 0.75 : 0.2) ? 'rolled' : 'long', camo: pick([1, 1, 1, 2, 2, 3, 4]), offset: range(0, 9),
    knees: r() < 0.6, elbows: r() < 0.3, scarf: r() < 0.25, holster: r() < 0.6, nades: r() < 0.5, knife: r() < 0.4, tags: r() < 0.3, patch: r() * 4 | 0, rank: r() * 4 | 0,
  };
}

// ---------- shapes ----------
export function builder(lod) {
  // round things get fewer sides with distance, and the smallest are left out
  const few = (n, least) => max(least, Math.round(n * [0.8, 0.55, 0.45][lod])), thick = r => Array.isArray(r) ? max(...r.map(thick)) : r;
  const pos = [], col = [], idx = [], wt = [], ind = [], cloth = [], nor = [], c = new THREE.Color(), gone = new Set(), mv = [];
  let morphs = false;
  // A sheet of nu round (or across) by nv down. at(u, v) gives the point; u goes like the angle from +z toward +x, v goes down.
  // w: bones [a, b, share of b] and paint: [colour, kind of cloth], each for the whole sheet or per point
  function grid(nu, nv, at, w, paint, closed = true, at2) { // at2: a second shape to morph into
    const base = pos.length / 3, cols = closed ? nu : nu + 1, P = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) {
      const u = i / nu, v = j / nv, p = at(u, v), how = typeof paint === 'function' ? paint(p, u, v) : paint; // none: a hole in the sheet
      const [hex, kind = 0, shade = 1] = how ?? [0], b = typeof w === 'function' ? w(p, u, v) : w;
      if (at2) { const q = at2(u, v); mv.push(q[0] - p[0], q[1] - p[1], q[2] - p[2]); morphs = true; } else mv.push(0, 0, 0);
      P.push(p); if (!how) gone.add(base + P.length - 1); pos.push(p[0], p[1], p[2]); c.set(hex); col.push(c.r * shade, c.g * shade, c.b * shade); cloth.push(kind, 0);
      ind.push(b[0], b[1], 0, 0); wt.push(1 - b[2], b[2], 0, 0);
    }
    const N = P.map(() => [0, 0, 0]), id = (i, j) => j * cols + (closed ? i % nu : i);
    const tri = (a, b, d) => {
      if (gone.has(base + a) || gone.has(base + b) || gone.has(base + d)) return;
      const A = P[a], B = P[b], D = P[d], x1 = B[0] - A[0], y1 = B[1] - A[1], z1 = B[2] - A[2], x2 = D[0] - A[0], y2 = D[1] - A[1], z2 = D[2] - A[2];
      const n = [y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2];
      if (n[0] * n[0] + n[1] * n[1] + n[2] * n[2] < 1e-18) return;
      for (const q of [a, b, d]) for (let k = 0; k < 3; k++) N[q][k] += n[k];
      idx.push(base + a, base + b, base + d);
    };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = id(i, j), b = id(i, j + 1), d = id(i + 1, j), e = id(i + 1, j + 1); tri(a, b, d); tri(d, b, e); }
    for (const n of N) { const l = Math.hypot(...n) || 1; nor.push(n[0] / l, n[1] / l, n[2] / l); }
  }
  // a rounded block: e near 0 is a box, 1 a ball
  function blob([cx, cy, cz], rx, ry, rz, w, paint, { e = 1, nu = 12, nv = 8, turn, open } = {}) {
    const size = max(rx, ry, rz);
    if ((lod === 1 && size < 0.007) || (lod === 2 && size < 0.024)) return;
    nu = few(nu, 5); nv = few(nv, 4);
    const m = turn && new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)), q = new V();
    const at = (c) => (u, v) => {
      const t = u * PI * 2, f = v * PI, r = pow(sin(f), e);
      q.set(rx * pow(sin(t), e) * r, ry * pow(cos(f), e), rz * pow(cos(t), e) * r);
      if (m) q.applyMatrix4(m);
      return [c[0] + q.x, c[1] + q.y, c[2] + q.z];
    };
    grid(nu, nv, at([cx, cy, cz]), w, paint, true, open && at(open));
  }
  // a tube along a line of points, with round ends; radius: one, or [across flat, through] per point
  function sweep(points, radius, w, paint, { n = 8, flat = [0, 0, 1], round = 1, open, openFlat = flat } = {}) {
    const size = thick(radius);
    if ((lod === 1 && size < 0.0036) || (lod === 2 && size < 0.009)) return;
    n = few(n, 3);
    const shape = (points, flat) => {
    const P = points.map(p => new V(...p)), R = P.map((_, i) => { const r = Array.isArray(radius[0]) ? radius[i] : Array.isArray(radius) ? radius : [radius, radius]; return r; });
    const T = P.map((p, i) => P[min(i + 1, P.length - 1)].clone().sub(P[max(i - 1, 0)]).normalize()), F = new V(...flat);
    const cap = (i, s) => { const r = R[i], k = min(r[0], r[1]) * 0.7 * round; return { p: P[i].clone().addScaledVector(T[i], s * k), t: T[i], r: [1e-4, 1e-4] }; };
    const rings = [cap(0, -1), ...P.map((p, i) => ({ p, t: T[i], r: R[i] })), cap(P.length - 1, 1)];
    const frames = rings.map(({ t }) => { const a = F.clone().addScaledVector(t, -F.dot(t)).normalize(); return [a, new V().crossVectors(a, t)]; });
    return [rings.length - 1, (u, v) => {
      const i = Math.round(v * (rings.length - 1)), g = rings[i], [a, b] = frames[i], t = u * PI * 2, ct = cos(t) * g.r[1], st = sin(t) * g.r[0];
      return [g.p.x + a.x * ct + b.x * st, g.p.y + a.y * ct + b.y * st, g.p.z + a.z * ct + b.z * st];
    }];
    };
    const [nv, at] = shape(points, flat);
    grid(n, nv, at, w, paint, true, open && shape(open, openFlat)[1]);
  }
  function done(offset) {
    const g = new THREE.BufferGeometry(), f = (name, a, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    for (let i = 1; i < cloth.length; i += 2) cloth[i] = offset;
    f('position', pos, 3); f('normal', nor, 3); f('color', col, 3); f('skinWeight', wt, 4); f('aCloth', cloth, 2);
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ind, 4)); g.setIndex(idx);
    if (morphs) { g.morphAttributes.position = [new THREE.Float32BufferAttribute(mv, 3)]; g.morphTargetsRelative = true; }
    return g;
  }
  return { grid, blob, sweep, done, count: () => idx.length };
}

// rows of numbers looked up by height: [y, ...values], top first; smooth between rows
export function profile(rows, y) {
  let i = 0;
  while (i < rows.length - 2 && y < rows[i + 1][0]) i++;
  const a = rows[i], b = rows[i + 1], p = rows[max(0, i - 1)], n = rows[min(rows.length - 1, i + 2)], t = clamp((a[0] - y) / (a[0] - b[0] || 1), 0, 1);
  return a.map((v, k) => { const m0 = (b[k] - p[k]) / 2, m1 = (n[k] - v) / 2, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * m1; });
}
// which bones carry a point of the trunk at height y
const trunk = y => y > 1.36 ? [3, 3, 0] : y > 1.2 ? [2, 3, smooth(1.2, 1.36, y)] : y > 1.0 ? [1, 2, smooth(1.02, 1.18, y)] : [1, 1, 0];

// ---------- the head ----------
const HC = 1.764, HZ = 0.012; // its middle
function headShape(P) {
  const A = 0.079 * P.headW, up = 0.11, dn = 0.122, C = 0.097;
  const width = y => lerp(1, P.jaw * 0.8, smooth(1.748, 1.65, y) ** 1.4) * lerp(1, 0.93, smooth(1.79, 1.87, y));
  // what stands out of or sinks into the front of the face at x, y
  const relief = (x, y) => {
    const k = abs(x);
    return -0.011 * bump(k, y, P.eyes, 1.772, 0.014, 0.011) + 0.0075 * P.brow * bump(k, y, 0.024, 1.791, 0.024, 0.0075) + 0.006 * P.cheek * bump(k, y, 0.047, 1.742, 0.017, 0.014)
      - 0.004 * bump(k, y, 0.043, 1.705, 0.018, 0.018) + 0.008 * P.chin * bump(x, y, 0, 1.668, 0.02, 0.012) + 0.004 * bump(x, y, 0, 1.704, 0.024, 0.013) - 0.003 * bump(x, y, 0, 1.684, 0.015, 0.005);
  };
  const point = (t, f, grow = 0) => { // t round from the front, f down from the crown
    const y = HC + (cos(f) > 0 ? up : dn) * pow(cos(f), 0.92), s = sin(f) ** 0.86, front = cos(t) > 0;
    const x = (A + grow) * sin(t) * s * width(y);
    let z = (C + grow) * pow(cos(t), 0.88) * s;
    if (front) z = z * lerp(1, 0.95, smooth(1.73, 1.66, y)) + relief(x, y) * smooth(0.1, 0.55, cos(t));
    else z *= 1 - 0.42 * smooth(1.76, 1.66, y);
    return [x, y, HZ + z];
  };
  const front = (x, y, lift = 0) => { // the face's surface there
    const cf = clamp((y - HC) / (y > HC ? up : dn), -1, 1), s = sqrt(max(0, 1 - cf * cf)), sx = clamp(x / (A * width(y) * (s || 1)), -0.98, 0.98);
    return [x, y, HZ + C * sqrt(1 - sx * sx) ** 0.88 * s ** 0.86 * lerp(1, 0.95, smooth(1.73, 1.66, y)) + relief(x, y) + lift];
  };
  return { point, front };
}
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

export function head(M, P, look, lod) {
  const { grid, blob, sweep } = M, H = headShape(P), skin = look.skin, W = [5, 5, 0], hair = P.hairCol;
  const lip = mix(skin, P.female ? 0xa03a48 : 0x8a4440, P.female ? 0.55 : 0.34), shadow = mix(skin, hair, P.face === 'stubble' || P.face === 'beard' ? 0.45 : 0);
  const scalp = mix(skin, hair, P.hair === 'bald' ? 0.08 : P.hair === 'buzz' ? 0.62 : 0.9);
  const hairline = (x, z) => z > HZ + 0.02 ? 1.833 + 0.012 * bump(abs(x), 0, 0.035, 0, 0.02, 1) - (abs(x) > 0.052 ? 0.03 : 0) : z > HZ - 0.02 ? (abs(x) > 0.06 ? 1.8 : 1.82) : 1.72;
  const nu = [36, 18, 10][lod], nv = [34, 16, 9][lod];
  grid(nu, nv, (u, v) => {
    const s = u * 2 - 1, t = PI * (s - 0.5 * sin(PI * s) / PI); // closer together on the face
    return H.point(t, PI * (v + 0.06 * sin(2 * PI * v)));
  }, W, ([x, y, z]) => {
    const k = abs(x), front = z > HZ + 0.04;
    if (y > hairline(x, z)) return [scalp, 6];
    if (front) {
      if (lod && bump(k, y, P.eyes, 1.772, 0.013, 0.007) > 0.4) return [0x33221a];
      if (lod && bump(k, y, P.eyes, 1.792, 0.02, 0.006) > 0.4) return [mix(skin, hair, 0.7)];
      if (lod && bump(x, y, 0, 1.7, 0.02, 0.006) > 0.5) return [lip];
      if (P.paint && abs(y - 1.748 - x * 0.35) < 0.007 && k > 0.012) return [0x2f3a22, 6];
      if (P.scar && abs(x - 0.038 - (y - 1.74) * 0.3) < 0.0018 && y > 1.71 && y < 1.76) return [mix(skin, 0xc88a80, 0.45), 6];
    }
    const jawArea = y < 1.722 - 0.02 * bump(x, 0, 0, 0, 0.04, 1) && z > HZ - 0.02;
    if (jawArea && (P.face === 'beard' || (P.face === 'goatee' && k < 0.03))) return [mix(skin, hair, 0.85), 6];
    if (jawArea && P.face === 'stubble') return [shadow, 6];
    const flush = bump(k, y, 0.045, 1.738, 0.02, 0.016) * 0.16 + bump(x, y, 0, 1.737, 0.012, 0.012) * 0.14;
    return [mix(skin, 0xa8503e, front ? flush : 0), 6, 1 - 0.18 * bump(k, y, P.eyes, 1.774, 0.016, 0.012)];
  });
  if (lod > 1) return H;
  const hi = !lod, n = hi ? 8 : 5, f = H.front;
  // nose: the bridge down to the tip, and a wing on each side
  const nw = P.noseW, out = 0.019 * P.noseL, tip = 1.736 - 0.004 * P.noseL;
  sweep([f(0, 1.778, -0.004), f(0, 1.76, out * 0.28), f(0, tip + 0.008, out * 0.7), f(0, tip, out * 0.78), f(0, tip - 0.01, -0.002)],
    [[0.004, 0.003], [0.0058 * nw, 0.0045], [0.0072 * nw, 0.0062], [0.0085 * nw, 0.007], [0.005, 0.004]], W, [skin, 6], { n, flat: [0, 0, 1] });
  for (const k of [1, -1]) {
    blob(f(0.0085 * nw * k, tip - 0.002, -0.0015), 0.0052 * nw, 0.0048, 0.0062, W, [mix(skin, 0xa8503e, 0.12), 6], { nu: n, nv: hi ? 6 : 4 });
    const ex = P.eyes * k, eye = f(ex, 1.772, -0.005);
    blob(eye, 0.0125, 0.0092, 0.0095, W, [0xc9c3bc], { nu: n + 2, nv: hi ? 8 : 4 });
    blob([eye[0] - 0.001 * k, eye[1], eye[2] + 0.0085], 0.0056, 0.0056, 0.0022, W, [P.eyeCol], { nu: n, nv: 4 });
    if (hi) blob([eye[0] - 0.001 * k, eye[1], eye[2] + 0.0102], 0.0024, 0.0024, 0.001, W, [0x08070a], { nu: 6, nv: 4 });
    const lid = (y, lift) => [[ex - 0.0135 * k, y - 0.002, eye[2] + 0.002], [ex - 0.005 * k, y + 0.001, eye[2] + lift], [ex + 0.004 * k, y + 0.001, eye[2] + lift], [ex + 0.0135 * k, y - 0.0022, eye[2] + 0.001]];
    sweep(lid(1.7788, 0.0095), [0.0022, 0.0028], W, [mix(skin, 0x3a2018, P.female ? 0.6 : 0.4), 6], { n: hi ? 6 : 4 });
    if (hi) sweep(lid(1.7652, 0.008).map(([x, y, z]) => [x, y + (y > 1.764 ? -0.0025 : 0), z]), [0.0013, 0.0016], W, [mix(skin, 0x6a3020, 0.22), 6], { n: 5 });
    const th = P.female ? 0.0018 : 0.0034 * min(1.3, P.brow);
    sweep([f((P.eyes - 0.016) * k, 1.788, 0.0008), f((P.eyes - 0.002) * k, 1.7925 + (P.female ? 0.002 : 0), 0.0012), f((P.eyes + 0.012) * k, 1.7915, 0.001), f((P.eyes + 0.022) * k, 1.787, 0)],
      [[th, 0.0016], [th, 0.0018], [th * 0.85, 0.0016], [th * 0.45, 0.001]], W, [mix(hair, skin, 0.15)], { n: hi ? 6 : 4, flat: [0, 0, 1] });
    // ear
    const ear = [(0.077 * P.headW + 0.003) * k, 1.758, -0.004];
    blob(ear, 0.0075, 0.028, 0.017, W, [mix(skin, 0xa8503e, 0.16), 6], { e: 0.9, nu: n + 2, nv: hi ? 8 : 4, turn: [-0.12, 0.18 * k, -0.08 * k] });
    if (hi) blob([ear[0] + 0.0065 * k, ear[1] - 0.001, ear[2] + 0.002], 0.0025, 0.016, 0.0085, W, [mix(skin, 0x40201a, 0.35)], { nu: 8, nv: 6, turn: [-0.12, 0.18 * k, -0.08 * k] });
  }
  // mouth
  const lw = 0.021 * (0.6 + 0.4 * P.lips);
  const arc = (y, dy, lift) => [-1, -0.55, 0, 0.55, 1].map(s => f(s * lw, y + dy[abs(s) === 1 ? 2 : abs(s) ? 0 : 1], lift - 0.0022 * s * s));
  sweep(arc(1.7045, [0.0012, 0, -0.0035], 0.001), [[0.001, 0.001], [0.0032 * P.lips, 0.0028], [0.0026 * P.lips, 0.003], [0.0032 * P.lips, 0.0028], [0.001, 0.001]], W, [mix(lip, 0x301010, 0.18)], { n: hi ? 6 : 4 });
  sweep(arc(1.6965, [-0.0008, -0.0015, 0.0045], 0.001), [[0.001, 0.001], [0.0036 * P.lips, 0.003], [0.0042 * P.lips, 0.0034], [0.0036 * P.lips, 0.003], [0.001, 0.001]], W, [lip], { n: hi ? 6 : 4 });
  if (P.face === 'beard' || P.face === 'moustache' || P.face === 'goatee') sweep(arc(1.7105, [0.0015, 0.0005, -0.01], 0.0035), [[0.0015, 0.0015], [0.0045, 0.0035], [0.0035, 0.003], [0.0045, 0.0035], [0.0015, 0.0015]], W, [mix(hair, skin, 0.1), 6], { n: hi ? 6 : 4 });
  if (P.face === 'beard') sweep([f(-0.047, 1.71, -0.004), f(-0.03, 1.677, 0.001), f(0, 1.665, 0.004), f(0.03, 1.677, 0.001), f(0.047, 1.71, -0.004)], [[0.008, 0.005], [0.015, 0.009], [0.017, 0.011], [0.015, 0.009], [0.008, 0.005]], W, [mix(hair, skin, 0.12), 6], { n });
  return H;
}

function hairdo(M, P, H, lod, covered) {
  const { grid, blob, sweep } = M, W = [5, 5, 0], paint = [P.hairCol, 6], long = ['tail', 'bun', 'bob', 'braid'].includes(P.hair), style = P.hair;
  if (style === 'bald' || style === 'buzz' || (covered && !long)) return;
  const nu = [30, 18, 10][lod], nv = [14, 9, 5][lod];
  // a layer over the skull, down to a hem that depends on which way you face; under headgear only what shows below it
  const thick = { short: 0.004, crop: 0.008, curly: 0.016, tail: 0.007, bun: 0.007, bob: 0.014, braid: 0.008 }[style], hem = t => {
    const c = cos(t);
    return c > 0.55 ? (style === 'bob' ? 1.822 : 1.834) : style === 'bob' ? (c > 0.2 ? lerp(1.69, 1.822, smooth(0.2, 0.55, c)) : 1.675) : c > 0.1 ? lerp(1.775, 1.83, smooth(0.1, 0.55, c)) : c > -0.3 ? 1.775 : 1.72;
  };
  const top = covered ? 1.815 : 1.9;
  grid(nu, nv, (u, v) => {
    const t = u * PI * 2 - PI, y0 = hem(t), fMax = Math.acos(clamp(pow((y0 - HC) / (y0 > HC ? 0.11 : 0.122), 1 / 0.92), -1, 1)), fMin = top > 1.87 ? 0 : Math.acos(clamp((top - HC) / 0.11, -1, 1));
    const f = lerp(min(fMin, fMax), fMax, v), rough = style === 'curly' ? 0.006 * sin(t * 13 + f * 7) * sin(f * 17) : 0.0016 * sin(t * 23) * sin(f * 3);
    const p = H.point(t, f, (covered ? min(thick, 0.008) : thick) * (1 - 0.55 * v * v * v) + rough);
    if (!covered) p[1] += thick * cos(f) * 0.8;
    return p;
  }, W, paint);
  const n = lod ? 5 : 8;
  if (style === 'tail') sweep([[0, 1.775, -0.085], [0, 1.77, -0.125], [0, 1.73, -0.138], [0, 1.68, -0.128], [0, 1.63, -0.128]], [[0.018, 0.018], [0.027, 0.024], [0.027, 0.022], [0.02, 0.016], [0.004, 0.004]], W, paint, { n });
  if (style === 'braid') for (let i = 0; i < (lod > 1 ? 2 : 7); i++) blob([0.004 * (i % 2 ? 1 : -1), 1.732 - i * (lod > 1 ? 0.07 : 0.022), -0.095 - min(i, 3) * 0.008], 0.022 - i * 0.0018, lod > 1 ? 0.04 : 0.018, 0.018 - i * 0.0014, i < 4 ? W : [4, 3, 0.5], paint, { nu: n + 2, nv: 6 });
  if (style === 'bun') blob([0, 1.745, -0.105], 0.038, 0.035, 0.03, W, paint, { nu: n + 4, nv: n });
  if (long && style !== 'bob' && !lod) sweep([[0, 1.772, -0.092], [0, 1.765, -0.106]], 0.02, W, [0x1c1c1c], { n: 8, round: 0.3 });
}

function headgear(M, P, look, lod) {
  const { grid, blob, sweep } = M, W = [5, 5, 0], n = [28, 18, 10][lod], m = [10, 6, 3][lod], kind = P.head, hi = !lod;
  const cloth = [look.helmet, P.camo], dark = [0x1d1e1c, 5], trim = [mix(look.helmet, 0x000000, 0.35), 5];
  // a shell: its middle, half sizes, and how low its edge comes all round (t from the front)
  const dome = (cy, cz, rx, ry, rz, edge, paint, flare = 0) => {
    const at = (t, f) => [rx * sin(t) * sin(f) ** 0.8, cy + ry * pow(cos(f), 0.85), cz + rz * cos(t) * sin(f) ** 0.8];
    const fEdge = t => Math.acos(clamp(pow((edge(t) - cy) / ry, 1 / 0.85), -1, 1));
    grid(n, m, (u, v) => { const t = u * PI * 2, p = at(t, fEdge(t) * v); if (v === 1) { p[0] *= 1 + flare; p[2] = cz + (p[2] - cz) * (1 + flare); } return p; }, W, paint);
    return t => at(t, fEdge(t));
  };
  const rim = (at, r, paint, k = n) => sweep(Array.from({ length: k + 1 }, (_, i) => at(i / k * PI * 2)), r, W, paint, { n: hi ? 6 : 4, flat: [0, 1, 0], round: 0.1 });
  const headset = () => {
    for (const k of [1, -1]) { blob([0.088 * k, 1.757, -0.004], 0.017, 0.035, 0.029, W, dark, { e: 0.6, nu: hi ? 12 : 6, nv: hi ? 8 : 4 }); if (hi) blob([0.104 * k, 1.757, -0.004], 0.005, 0.018, 0.015, W, trim, { nu: 8, nv: 5 }); }
    if (hi) sweep([[0.095, 1.74, 0.004], [0.087, 1.707, 0.055], [0.048, 1.696, 0.104], [0.022, 1.695, 0.114]], 0.0026, W, dark, { n: 5 });
    if (hi) blob([0.018, 1.695, 0.115], 0.011, 0.006, 0.006, W, dark, { nu: 8, nv: 5 });
  };
  const strap = () => {
    if (lod > 1) return;
    for (const k of [1, -1]) {
      sweep([[0.092 * k, 1.79, 0.038], [0.082 * k, 1.72, 0.035], [0.05 * k, 1.672, 0.068], [0.014 * k, 1.655, 0.092]], [0.006, 0.0022], W, dark, { n: 4, flat: [k, 0, 0.6] });
      sweep([[0.09 * k, 1.785, -0.035], [0.082 * k, 1.72, 0.026]], [0.005, 0.002], W, dark, { n: 4, flat: [k, 0, 0.6] });
    }
    blob([0, 1.652, 0.093], 0.022, 0.009, 0.008, W, dark, { e: 0.5, nu: 8, nv: 5 });
  };
  if (kind === 'helmet' || kind === 'highcut' || kind === 'goggled') {
    const low = kind === 'helmet';
    const edge = t => { const c = cos(t), side = abs(sin(t)); return c > 0.6 ? 1.808 : low ? (c > -0.1 ? lerp(1.75, 1.808, smooth(-0.1, 0.6, c)) : lerp(1.75, 1.74, -c)) : (c > 0.1 ? lerp(1.793, 1.808, smooth(0.1, 0.6, c)) + 0.008 * side : c > -0.45 ? 1.8 : 1.748); };
    const at = dome(1.79, 0.002, 0.099, 0.11, 0.115, edge, cloth, low ? 0.07 : 0.02);
    rim(t => { const p = at(t); if (low) { p[0] *= 1.07; p[2] *= 1.07; } return p; }, 0.0048, trim);
    if (lod < 2) {
      sweep([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4].map(i => { const t = i * PI / 2; return [0.1015 * sin(t), 1.838, 0.002 + 0.1165 * cos(t)]; }), [0.011, 0.0028], W, trim, { n: 4, flat: [0, 1, 0] }); // band round the cover
      blob([0, 1.842, 0.104], 0.023, 0.026, 0.008, W, dark, { e: 0.4, nu: 8, nv: 6, turn: [-0.5, 0, 0] }); // mount
      for (const k of [1, -1]) sweep([[0.094 * k, 1.826, 0.052], [0.101 * k, 1.815, -0.002], [0.094 * k, 1.82, -0.05]], [0.009, 0.0045], W, dark, { n: 5, flat: [k, 0, 0] });
      if (low) blob([0, 1.81, -0.112], 0.038, 0.024, 0.016, W, trim, { e: 0.5, nu: 10, nv: 6 });
    }
    if (kind === 'goggled') {
      sweep([...Array(13)].map((_, i) => { const t = i / 12 * PI * 2; return [0.104 * sin(t), 1.832 - 0.01 * (1 - cos(t)), 0.002 + 0.119 * cos(t)]; }), [0.012, 0.003], W, dark, { n: 4, flat: [0, 1, 0] });
      for (const k of [1, -1]) {
        blob([0.033 * k, 1.836, 0.114], 0.034, 0.023, 0.013, W, dark, { e: 0.55, nu: n > 18 ? 14 : 8, nv: 8, turn: [-0.28, 0.24 * k, 0] });
        blob([0.033 * k, 1.836, 0.122], 0.027, 0.017, 0.008, W, [0x6a5a34], { e: 0.6, nu: 10, nv: 6, turn: [-0.28, 0.24 * k, 0] });
      }
    }
    strap(); if (P.headset && !low) headset();
  } else if (kind === 'boonie') {
    dome(1.812, 0, 0.092, 0.08, 0.104, () => 1.815, cloth);
    grid(n, lod > 1 ? 1 : 4, (u, v) => { const t = u * PI * 2, s = 1 + 0.55 * v, wave = 0.008 * sin(t * 3 + P.seed) * v; return [0.092 * sin(t) * s, 1.817 - 0.022 * v * v + wave, 0.104 * cos(t) * s]; }, W, cloth);
    grid(n, lod > 1 ? 1 : 4, (u, v) => { const t = u * PI * 2, s = 1 + 0.55 * (1 - v), wave = 0.008 * sin(t * 3 + P.seed) * (1 - v); return [0.092 * sin(t) * s, 1.812 - 0.022 * (1 - v) ** 2 + wave, 0.104 * cos(t) * s]; }, W, [look.helmet, P.camo, 0.6]);
    if (lod < 2) rim(t => [0.094 * sin(t), 1.835, 0.106 * cos(t)], [0.01, 0.0025], trim);
    if (P.headset) headset();
  } else if (kind === 'cap') {
    dome(1.808, -0.002, 0.089, 0.082, 0.107, t => cos(t) < -0.8 ? 1.822 : 1.808 - 0.012 * (1 - cos(t)) / 2, cloth);
    const peak = (up, paint) => grid(10, 3, (u, v) => { const s = (u - 0.5) * 2, side = up ? s : -s, d = v * 0.085 * (1 - 0.35 * side * side); return [0.075 * side * (1 + 0.08 * v), 1.822 - 0.024 * v - 0.018 * side * side + (up ? 0.003 : -0.003), 0.085 - 0.028 * side * side + d]; }, W, paint, false);
    peak(true, cloth); peak(false, trim);
    if (hi) blob([0, 1.89, -0.004], 0.008, 0.005, 0.008, W, trim);
    if (lod < 2) headset();
  } else if (kind === 'beanie') {
    const knit = [mix(look.helmet, 0x202020, 0.45), 5];
    const at = dome(1.797, -0.004, 0.087, 0.098, 0.108, t => cos(t) > 0.5 ? 1.812 : cos(t) > -0.3 ? 1.782 : 1.745, knit);
    if (lod < 2) rim(t => { const p = at(t); p[1] += 0.014; return p; }, [0.016, 0.0055], [mix(look.helmet, 0x101010, 0.55), 5]);
    if (P.headset) headset();
  } else if (kind === 'wrap') {
    const c = [mix(look.pouch, P.seed % 2 ? 0x6a4a30 : 0x202428, 0.45), 4];
    const at = dome(1.797, -0.003, 0.086, 0.094, 0.105, t => cos(t) > 0.5 ? 1.815 : cos(t) > -0.3 ? 1.79 : 1.765, c);
    if (lod < 2) { rim(at, [0.009, 0.004], c); for (const k of [1, -1]) sweep([[0.012 * k, 1.775, -0.108], [0.03 * k, 1.74, -0.122], [0.045 * k, 1.69, -0.118]], [[0.014, 0.008], [0.012, 0.004], [0.004, 0.002]], W, c, { n: 5 }); }
    if (P.headset) headset();
  } else if (P.headset) {
    headset();
    sweep([[0.09, 1.775, -0.005], [0.072, 1.86, -0.005], [0, 1.888, -0.005], [-0.072, 1.86, -0.005], [-0.09, 1.775, -0.005]], [0.009, 0.004], W, dark, { n: 4 });
  }
  if (P.glasses && kind !== 'goggled' && lod < 2) {
    for (const k of [1, -1]) {
      blob([0.031 * k, 1.773, 0.109], 0.024, 0.013, 0.004, W, [0x14181c], { e: 0.6, nu: 12, nv: 6, turn: [0, 0.3 * k, 0] });
      sweep([[0.052 * k, 1.777, 0.102], [0.078 * k, 1.777, 0.06], [0.082 * k, 1.772, 0.008]], 0.0022, W, dark, { n: 4 });
    }
    sweep([[-0.01, 1.778, 0.111], [0, 1.781, 0.116], [0.01, 1.778, 0.111]], 0.002, W, dark, { n: 4 });
  }
}

// ---------- hands: fingers curled round where the gun is ----------
export const GRIPQ = (() => {
  const point = (down, front) => { const y = down.clone().negate().normalize(), z = front.clone().addScaledVector(y, -front.dot(y)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V().crossVectors(y, z), y, z)); };
  return [point(new V(-0.25, -0.25, 0.93), new V(0, 1, 0)), point(new V(0, -0.955, -0.296), new V(0, 0.3, 1))]; // how each hand turns on the gun
})();
// the grip bent less or more, joint by joint. line: the joints, from the wrist. curl: 1 as it grips, 0 straight
function bend(line, curl) {
  const p = line.map(v => new V(...v)), R = new THREE.Quaternion(), first = p[0].clone().normalize(), was = first.clone(), at = p[0].clone(), out = [line[0]];
  for (let i = 1; i < p.length; i++) {
    const d = p[i].clone().sub(p[i - 1]), len = d.length(), q = new THREE.Quaternion().setFromUnitVectors(was, d.normalize());
    q.premultiply(R.clone().invert()).multiply(R); // the same turn, as the finger is turned now
    const half = Math.acos(clamp(q.w, -1, 1)), axis = new V(q.x, q.y, q.z).normalize();
    R.multiply(q.setFromAxisAngle(axis, 2 * half * curl[i - 1])); was.copy(d);
    out.push(at.addScaledVector(d.copy(first).applyQuaternion(R), len).toArray());
  }
  return out;
}
// s: 0 left, 1 right. pose: null as it grips, or { fingers: curl for each of the four, thumb: 'open' | 'pinch' }
export function hand(M, P, look, lod, s, pose) {
  const { sweep, blob } = M, k = s ? -1 : 1, bone = s ? 11 : 8, W = [bone, bone, 0], at = [0.2 * k, 0.945, 0], inv = GRIPQ[s].clone().invert(), q = new V();
  const thin = P.female ? 0.87 : P.build === 'muscular' || P.build === 'heavy' ? 1.08 : 1;
  const bind = ([x, y, z]) => { q.set(x, y, z).applyQuaternion(inv); return [at[0] + q.x, at[1] + q.y, at[2] + q.z]; }; // from the wrist, in the gun's frame
  const glove = { black: 0x1f1f1e, tan: 0x8a7452, fingerless: 0x2c2b27, leather: 0x4a2f1c, none: null }[P.gloves];
  const palm = glove === null ? [look.skin, 6] : [glove, 7], tips = glove === null || P.gloves === 'fingerless' ? [look.skin, 6] : [glove, 5];
  const flatN = () => { q.set(s ? 1 : 0, s ? 0 : 1, 0).applyQuaternion(inv); return [q.x, q.y, q.z]; }; // which way the palm is thin
  // where the gun is from each wrist: the pistol grip for the right hand, the fore-end for the left
  const C = s ? [0.03, -0.052, -0.01] : [-0.04, 0.008, 0.055], rel = (x, y, z) => [C[0] + x, C[1] + y, C[2] + z];
  const palmLine = s ? [[0, 0, 0], rel(-0.025, 0.028, -0.006), rel(-0.028, 0.012, 0.01)] : [[0, 0, 0], rel(0.02, -0.027, -0.024), rel(0.002, -0.042, 0.002)];
  // the same hand laid open, for the ground: fingers straight down, palm in, thumb forward
  const flatAt = ([y, z]) => [at[0], at[1] + y, z], openPalm = [[0, 0], [-0.042, 0.002], [-0.086, 0.004]].map(flatAt), inX = [1, 0, 0];
  const openFinger = i => { const z = 0.029 - 0.02 * i, short = i === 3 ? 0.012 : 0; return [[-0.088, z], [-0.117, z * 1.07], [-0.142 + short, z * 1.14], [-0.162 + short * 2, z * 1.18]].map(flatAt); };
  const openThumb = [[-0.012, 0.022], [-0.036, 0.046], [-0.058, 0.062], [-0.08, 0.07]].map(flatAt);
  const n = [10, 6, 4][lod], between = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  // a smooth curve through the joints: each stretch gets a point in its middle
  const curl = p => p.slice(0, -1).flatMap((a, i) => [a, a.map((v, k) => 0.5625 * (v + p[i + 1][k]) - 0.0625 * (p[max(0, i - 1)][k] + p[min(p.length - 1, i + 2)][k]))]).concat([p.at(-1)]);
  sweep(palmLine.map(bind), [[0.023 * thin, 0.016 * thin], [0.036 * thin, 0.015 * thin], [0.038 * thin, 0.012 * thin]], W, palm, { n: n + 2, flat: flatN(), open: openPalm, openFlat: inX });
  const fingers = [0, 1, 2, 3].map(i => {
    const r = (i === 3 ? 0.0082 : 0.0097) * thin;
    if (!s) { const z = 0.029 - 0.0205 * i; return { r, line: [rel(-0.002, -0.043, z), rel(-0.033, -0.03, z), rel(-0.042, -0.004, z), rel(-0.034, 0.017 - 0.004 * (i === 3), z)] }; }
    if (!i) return { r, line: [rel(-0.028, 0.038, 0.006), rel(-0.022, 0.044, 0.042), rel(-0.006, 0.037, 0.064), rel(0.002, 0.026, 0.058)] }; // the trigger finger
    const y = 0.02 - 0.0215 * (i - 1);
    return { r, line: [rel(-0.028, y + 0.006, 0.008), rel(-0.014, y - 0.002, 0.034), rel(0.012, y - 0.006, 0.033), rel(0.024, y - 0.006, 0.012)] };
  });
  const held = fingers.map(f => f.line.map(bind)); // the grip: the backs of the fingers are told from it
  if (pose) fingers.forEach((f, i) => { f.line = bend(f.line, pose.fingers[i]); });
  if (lod > 1) { // too far to count them: a curled slab
    const mid = fingers[1].line.map((p, i) => p.map((v, a) => (v + fingers[2].line[i][a]) / 2));
    sweep(mid.map(bind), [0.022, 0.016], W, palm, { n: 4, open: openFinger(1.5), openFlat: inX });
  } else for (const [i, { r, line }] of fingers.entries()) {
    const pts = line.map(bind), flatPts = openFinger(i);
    if (lod) {
      sweep(pts.slice(0, 3), [[r * 1.12, r * 1.12], [r, r], [r * 0.93, r * 0.93]], W, palm, { n, flat: flatN(), round: 0.5, open: flatPts.slice(0, 3), openFlat: inX });
      sweep(pts.slice(2), [[r * 0.9, r * 0.9], [r * 0.76, r * 0.76]], W, tips, { n, flat: flatN(), round: 1.2, open: flatPts.slice(2), openFlat: inX });
      continue;
    }
    const c = curl(pts), f = curl(flatPts), thick = [1.14, 0.96, 1.08, 0.9, 1, 0.83, 0.74].map(k => [r * k, r * k]); // swelling at each joint
    sweep(c.slice(0, 5), thick.slice(0, 5), W, palm, { n, flat: flatN(), round: 0.5, open: f.slice(0, 5), openFlat: inX });
    sweep(c.slice(4), thick.slice(4), W, tips, { n, flat: flatN(), round: 1.2, open: f.slice(4), openFlat: inX });
    const was = curl(held[i]), out = k => turned(was[k].map((x, j) => x - bind(C)[j]), was[4], was[6], c[4], c[6]); // the back of a finger looks away from what it holds
    if (tips[1] === 6) { // a nail
      const o = out(5);
      sweep([between(c[4], c[6], 0.45), between(c[4], c[6], 0.95)].map(p => p.map((v, i) => v + o[i] * r * 0.68)), [r * 0.55, r * 0.22], W, [mix(look.skin, 0xe8b0a8, 0.45), 0], { n: 6, flat: o, open: [between(f[4], f[6], 0.45), between(f[4], f[6], 0.95)], openFlat: inX });
    } else { const o = out(4); sweep([c[4], c[5]], [r * 1.04, r * 1.04], W, [mix(glove, 0x000000, 0.35), 5], { n, flat: o, round: 0.2, open: [f[4], f[5]], openFlat: inX }); } // the hem of a glove's finger
  }
  if (!lod && glove !== null) { // a padded guard over the knuckles and a seam down to the wrist
    const knuckles = fingers.map(f => bind(f.line[0])), grip = bind(C), lift = p => { const d = p.map((x, i) => x - grip[i]), l = Math.hypot(...d) || 1; return p.map((x, i) => x + d[i] / l * 0.008); };
    const guard = [mix(glove, 0x000000, 0.45), 7], flatK = fingers.map((_, i) => openFinger(i)[0]);
    sweep(knuckles.map(lift), [0.0095, 0.0048], W, guard, { n: 8, flat: lift(knuckles[1]).map((v, i) => v - knuckles[1][i]), open: flatK, openFlat: inX });
    for (const [i, p] of knuckles.entries()) blob(lift(p), 0.0072, 0.0072, 0.0072, W, guard, { nu: 8, nv: 5, open: flatK[i] });
    for (const i of [0, 2]) sweep([at, between(at, lift(knuckles[i]), 0.55), lift(knuckles[i])], 0.0019, W, [mix(glove, 0x9a9a90, 0.25), 5], { n: 4, open: [at, between(at, flatK[i], 0.55), flatK[i]] });
  }
  let thumb = s ? [[0.008, -0.012, -0.008], rel(0.002, 0.052, -0.03), rel(0.026, 0.042, -0.008), rel(0.027, 0.03, 0.02)] : [[-0.004, 0.006, 0.02], rel(0.03, -0.012, -0.014), rel(0.032, 0.008, 0.016), rel(0.03, 0.018, 0.045)];
  const was = thumb.map(bind);
  if (pose?.thumb) { // open: swung out from the gun. pinch: its tip to the first finger's
    const p = thumb.map(v => new V(...v));
    if (pose.thumb === 'open') { const c = new V(...C), away = new V(); for (let i = 1, at = p[0].clone(); i < 4; i++) thumb[i] = at.add(away.copy(p[i]).sub(c).normalize().multiplyScalar(0.8).add(p[i].clone().sub(p[i - 1]).normalize()).setLength(p[i].distanceTo(p[i - 1]))).toArray(); }
    else { const tip = new V(...fingers[0].line[3]), away = p[0].clone().lerp(tip, 0.5).sub(new V(...C)).normalize(); for (let i = 1, at = p[0].clone(); i < 4; i++) thumb[i] = at.add(tip.clone().addScaledVector(away, [0.035, 0.014, 0][i - 1]).sub(at).setLength(p[i].distanceTo(p[i - 1]))).toArray(); } // no longer than it is
  }
  const t = thumb.map(bind);
  if (!lod && tips[1] === 6) { const o = turned([0, 1, 2].map(i => was[3][i] - bind(C)[i]), was[2], was[3], t[2], t[3]); sweep([0.45, 0.95].map(k => between(t[2], t[3], k).map((v, i) => v + o[i] * 0.0054 * thin)), [0.0046 * thin, 0.0019], W, [mix(look.skin, 0xe8b0a8, 0.45), 0], { n: 6, flat: o, open: [0.45, 0.95].map(k => between(openThumb[2], openThumb[3], k)), openFlat: inX }); }
  sweep(t.slice(0, 3), [[0.015 * thin, 0.014 * thin], [0.012 * thin, 0.011 * thin], [0.01 * thin, 0.0098 * thin]], W, palm, { n, flat: flatN(), round: 0.6, open: openThumb.slice(0, 3), openFlat: inX });
  sweep(t.slice(2), [[0.0094 * thin, 0.0094 * thin], [0.0076 * thin, 0.007 * thin]], W, tips, { n, flat: flatN(), open: openThumb.slice(2), openFlat: inX });
  if (lod > 1 || glove === null) return;
  // the glove's cuff round the wrist, its strap and tab
  const arm = [bone - 1, bone - 1, 0], ring = (y, rx, rz) => [...Array(13)].map((_, i) => { const a = i / 12 * PI * 2; return [at[0] + rx * sin(a), y, rz * cos(a)]; });
  sweep(ring(0.962, 0.0285 * thin, 0.0235 * thin), [0.0025, 0.012], arm, [mix(glove, 0x808078, 0.12), 5], { n: 6, flat: [0, 1, 0], round: 0 });
  if (!lod) { blob([at[0] + 0.031 * k * thin, 0.962, 0.002], 0.004, 0.011, 0.017, arm, [mix(glove, 0x808078, 0.35), 5], { e: 0.3, nu: 10, nv: 6 }); }
}

// a direction carried round as the stretch a0-b0 turns into a-b
function turned(o, a0, b0, a, b) {
  const dir = (p, q) => new V(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
  return new V(...o).normalize().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(dir(a0, b0), dir(a, b))).toArray();
}

// ---------- boots ----------
export function boots(M, P, look, lod, s) {
  const { grid, sweep, blob } = M, k = s ? -1 : 1, x = 0.1 * k, foot = s ? 17 : 14, shin = foot - 1, kind = P.boots, hi = !lod, W = [foot, foot, 0];
  const [main, accent, sole] = { combat: [0x8a7250, 0x6e5a3e, 0x4a3c2a], leather: [0x1c1a18, 0x26221e, 0x0e0d0c], jungle: [0x4c5236, 0x1d1b18, 0x17140f], mountain: [0x5a3420, 0x2e2a26, 0x191613], trail: [0x55524a, 0x3a3f44, 0x4a453c] }[kind];
  const fat = kind === 'mountain' ? 1.08 : kind === 'leather' ? 0.96 : 1, size = P.female ? 0.92 : 1;
  const nu = [20, 12, 7][lod], nv = [14, 8, 5][lod];
  // the foot, heel to toe: how far along, half width, top, middle
  const rows = [[-0.075, 0.02, 0.075], [-0.066, 0.042, 0.108], [-0.035, 0.048, 0.118], [0.01, 0.049, 0.112], [0.05, 0.052, 0.088], [0.095, 0.055, 0.072], [0.135, 0.052, 0.064], [0.165, 0.04, 0.052], [0.177, 0.012, 0.038]];
  const line = v => { const i = min(rows.length - 2, v * (rows.length - 1) | 0), t = v * (rows.length - 1) - i; return rows[i].map((a, c) => lerp(a, rows[i + 1][c], t)); };
  const soleY = kind === 'mountain' ? 0.03 : 0.024;
  grid(nu, nv, (u, v) => {
    const [z, w, top] = line(v), t = u * PI * 2, mid = (top + soleY - 0.004) / 2, h = (top - soleY + 0.004) / 2, end = v === 0 || v === 1 ? 0 : 1;
    return [x + w * 0.92 * fat * size * pow(sin(t), 0.8) * end, mid + h * pow(cos(t), 0.8) * end, z * size];
  }, W, ([, y, z]) => [(z > 0.13 && kind === 'jungle') || (y < 0.062 && (kind === 'trail' || kind === 'combat')) || (z < -0.05 && kind !== 'leather') ? accent : main, kind === 'jungle' ? 5 : 6]);
  grid(nu, 3, (u, v) => { // the sole, a little wider, with a heel
    const t = u * PI * 2, c = cos(t), heel = kind !== 'trail';
    const z = (c > 0 ? 0.05 + 0.135 * pow(c, 0.62) : 0.05 + 0.132 * pow(c, 0.62)) * size, w = (0.053 * fat - 0.007 * bump(z, 0, 0.0, 0, 0.035, 1)) * size;
    const notch = heel && z > -0.01 && z < 0.035 ? 0.009 : 0, y = [soleY + 0.004, soleY - 0.004, 0.004 + notch, 0.001 + notch][Math.round(v * 3)], shrink = [0.95, 1.04, 1.02, 0.6][Math.round(v * 3)];
    return [x + w * pow(sin(t), 0.75) * shrink, y, 0.05 * size + (z - 0.05 * size) * (v > 0.9 ? 0.85 : 1)];
  }, W, [sole]);
  // the shaft up the ankle
  const high = { combat: 0.255, leather: 0.33, jungle: 0.285, mountain: 0.2, trail: 0.14 }[kind];
  const sw = y => y > 0.14 ? [shin, shin, 0] : [shin, foot, smooth(0.14, 0.06, y)];
  grid(nu, lod > 1 ? 3 : 7, (u, v) => {
    const t = u * PI * 2, y = lerp(high, 0.055, v), r = lerp(0.056, 0.05, smooth(high, 0.11, y)) * fat * size * (v === 0 ? 1.03 : 1), c = cos(t);
    return [x + r * sin(t), y + (kind !== 'leather' ? 0.012 * (1 - c) * (v === 0 ? 0.6 : 0) : 0), -0.005 + r * 1.1 * c];
  }, p => sw(p[1]), ([, y, z]) => [kind === 'jungle' && z < 0.04 ? main : y > high - 0.022 ? accent : main, kind === 'jungle' ? 5 : 6, y > high - 0.012 ? 0.75 : 1]);
  if (lod > 1) return;
  // tongue and laces
  const lace = [kind === 'combat' ? 0x4a3c28 : 0x161412];
  const up = [[x, 0.079, 0.094 * size], [x, 0.1, 0.066 * size], [x, 0.125, 0.052], [x, high - 0.02, 0.055 * fat]];
  sweep(up, [0.02, 0.006], p => p[1] > 0.14 ? [shin, shin, 0] : [shin, foot, smooth(0.14, 0.06, p[1])], [accent, 6], { n: 6, flat: [0, 0.3, 1] });
  const count = kind === 'leather' ? 7 : kind === 'trail' ? 3 : 5;
  for (let i = 0; i < count; i++) {
    const t = (i + 0.3) / count * (up.length - 1), j = min(up.length - 2, t | 0), y = lerp(up[j][1], up[j + 1][1], t - j), z = lerp(up[j][2], up[j + 1][2], t - j) + 0.0065;
    sweep([[x - 0.024, y - 0.003, z - 0.008], [x, y + 0.001, z + 0.001], [x + 0.024, y - 0.003, z - 0.008]], 0.0032, sw(y), lace, { n: hi ? 5 : 3, flat: [0, 0, 1] });
  }
  if (hi && (kind === 'mountain' || kind === 'combat')) for (let i = 0; i < 4; i++) for (const e of [1, -1]) blob([x + e * 0.05 * fat * size, 0.013, (-0.045 + i * 0.058) * size], 0.009, 0.008, 0.015, W, [sole], { e: 0.3, nu: 6, nv: 4 });
}

// ---------- the whole of one ----------
export function buildBody(look, seed, lod) {
  const P = person(seed), M = builder(lod), { grid, blob, sweep, done } = M, F = P.female, hi = !lod, far = lod > 1;
  if (look.bare) { // in a match the helmet and the backpack are things you find
    if (['helmet', 'highcut', 'goggled', 'boonie', 'cap'].includes(P.head)) P.head = ['beanie', 'wrap', 'bare'][seed % 3];
    P.pack = 'none'; if (P.vest === 'armour') P.vest = 'carrier';
  }
  const B = { slim: [0.93, 0.9, 0.93], medium: [1, 1, 1], muscular: [1.07, 1.15, 1.06], heavy: [1.09, 1.09, 1.11] }[P.build], [wide, limb, thick] = B, muscle = P.build === 'muscular' ? 1 : P.build === 'medium' ? 0.4 : 0.15, fat = P.build === 'heavy' ? 1 : 0;
  const skin = look.skin, shirt = [look.shirt, P.camo], pants = [look.pants, P.camo], vestC = [look.vest, P.camo === 3 ? 1 : 5], pouch = [look.pouch, 5], belt = [look.belt, 5], dark = [0x1c1d1b, 5];
  const n = [26, 14, 8][lod], round = n => [n, max(6, n * 0.55 | 0), max(4, n * 0.4 | 0)][lod];

  // ----- trunk: height, half width, half depth, forward, squareness
  const trunkRows = [[1.625, 0.058, 0.056, -0.008, 1], [1.598, 0.082, 0.07, -0.014, 1], [1.562, 0.14, 0.086, -0.016, 0.85], [1.522, 0.176, 0.098, -0.012, 0.75], [1.47, 0.182, 0.112, -0.004, 0.72], [1.4, 0.167, 0.118, 0.006, 0.75], [1.33, 0.158, 0.113, 0.008, 0.8], [1.25, 0.143, 0.102, 0.006, 0.85],
    [1.17, 0.134, 0.096, 0.005, 0.85], [1.09, 0.14, 0.1, 0.004, 0.85], [1.02, 0.153, 0.107, 0, 0.82], [0.96, 0.162, 0.113, -0.004, 0.82], [0.9, 0.157, 0.111, -0.006, 0.85], [0.855, 0.125, 0.092, -0.003, 0.9], [0.825, 0.055, 0.05, 0, 1]];
  const sex = y => !F ? [1, 1] : [profile([[1.62, 0.86], [1.5, 0.87], [1.35, 0.9], [1.17, 0.84], [1.05, 0.98], [0.95, 1.08], [0.82, 1.06]].map(r => [r[0], r[1]]), y)[1], lerp(0.9, 1.02, smooth(1.2, 0.95, y))];
  // the trunk's skin of cloth at height y, t round from the front, out by d
  const body = (t, y, d = 0) => {
    const [, rx, rz, cz, sq] = profile(trunkRows, y), [sx, sz] = sex(y), c = cos(t), front = max(0, c), back = max(0, -c), belly = bump(y, 0, 1.14, 0, 0.1, 1);
    const gx = sx * wide * (1 + 0.05 * muscle * bump(y, 0, 1.45, 0, 0.1, 1)) * (1 + 0.14 * fat * belly), gz = sz * thick;
    let z = rz * gz * pow(cos(t), sq);
    z += front * (muscle * 0.012 * bump(abs(sin(t)), y, 0.45, 1.42, 0.35, 0.045) + (F ? 0.04 * bump(abs(sin(t)), y, 0.42, 1.375, 0.3, 0.045) : 0) + fat * 0.035 * belly);
    z -= back * (0.014 * bump(y, 0, 0.93, 0, 0.07, 1) * (F ? 1.4 : 1) * bump(abs(sin(t)), 0, 0.45, 0, 0.4, 1) - 0.006 * bump(sin(t), 0, 0, 0, 0.15, 1) * smooth(1.05, 1.2, y));
    const x = rx * gx * pow(sin(t), sq), l = Math.hypot(x, z) || 1;
    return [x + x / l * d, y, cz + z + z / l * d];
  };
  const fold = (y, t, a, b) => a * bump(y, 0, b, 0, 0.045, 1) * sin(t * 5 + y * 90 + seed);
  const ys = far ? [1.625, 1.562, 1.47, 1.33, 1.17, 1.02, 0.9, 0.825] : lod ? [1.625, 1.6, 1.562, 1.52, 1.47, 1.42, 1.375, 1.31, 1.22, 1.12, 1.045, 1.02, 0.98, 0.93, 0.87, 0.825]
    : [1.625, 1.61, 1.59, 1.562, 1.53, 1.5, 1.47, 1.44, 1.415, 1.395, 1.375, 1.35, 1.325, 1.29, 1.25, 1.21, 1.17, 1.13, 1.1, 1.075, 1.052, 1.038, 1.02, 0.99, 0.975, 0.962, 0.93, 0.9, 0.875, 0.85, 0.825];
  grid(n, ys.length - 1, (u, v) => { const y = ys[Math.round(v * (ys.length - 1))], t = u * PI * 2; return body(t, y, hi ? fold(y, t, 0.004, 1.09) + fold(y, t, 0.003, 1.22) : 0); },
    p => trunk(p[1]), ([, y]) => y > 1.04 ? shirt : y > 0.972 ? belt : pants);
  // neck
  const nk = (F ? 0.85 : 1) * (1 + 0.1 * muscle);
  sweep([[0, 1.545, -0.012], [0, 1.6, -0.006], [0, 1.65, 0], [0, 1.705, 0.008]], [[0.082 * nk, 0.072 * nk], [0.068 * nk, 0.064 * nk], [0.06 * nk, 0.06 * nk], [0.053 * nk, 0.055 * nk]], p => p[1] < 1.58 ? [3, 4, 0.4] : p[1] < 1.62 ? [4, 3, 0.2] : p[1] < 1.67 ? [4, 4, 0] : [4, 5, 0.6], [skin, 6], { n: round(14), round: 0.1 });

  if (lod < 2) sweep([...Array(15)].map((_, i) => { const t = 0.28 + i / 14 * (PI * 2 - 0.56); return [0.072 * nk * sin(t), 1.6 - 0.016 * max(0, cos(t)), -0.01 + 0.068 * nk * cos(t)]; }), [0.019, 0.007], [3, 4, 0.25], [look.shirt, P.camo, 0.85], { n: round(8), flat: [0, 1, 0], round: 0.3 });

  // ----- arms
  const rolled = P.sleeves === 'rolled', arm = (F ? 0.84 : 1) * limb;
  for (const s of [0, 1]) {
    const k = s ? -1 : 1, b = s ? 9 : 6, x = 0.2 * k, sh = F ? 0.012 : 0;
    // height, sideways, radius across, deep, forward
    const rows = [[1.565, 0.12, 0.018, 0.02, -0.01], [1.55, 0.168 - sh, 0.046, 0.052, -0.008], [1.515, 0.198 - sh, 0.058, 0.063, -0.006], [1.46, 0.207 - sh, 0.055 + 0.006 * muscle, 0.058, -0.002], [1.4, 0.204 - sh * 0.7, 0.048 + 0.006 * muscle, 0.053 + 0.007 * muscle, 0.002],
      [1.33, 0.202, 0.047 + 0.006 * muscle, 0.051 + 0.008 * muscle, 0.004], [1.26, 0.2, 0.041, 0.043, 0], [1.22, 0.2, 0.039, 0.041, -0.006], [1.17, 0.2, 0.044 + 0.004 * muscle, 0.046, 0.001], [1.11, 0.2, 0.044 + 0.005 * muscle, 0.043, 0.003], [1.04, 0.2, 0.033, 0.032, 0.001], [0.98, 0.2, 0.027, 0.023, 0], [0.945, 0.2, 0.028, 0.022, 0], [0.925, 0.2, 0.012, 0.01, 0]];
    const w = y => y > 1.55 ? [3, b, 0.45] : y > 1.515 ? [3, b, 0.75] : y > 1.29 ? [b, b, 0] : y > 1.15 ? [b, b + 1, smooth(1.29, 1.15, y)] : y > 0.99 ? [b + 1, b + 1, 0] : [b + 1, b + 2, smooth(0.985, 0.93, y) * 0.6];
    const rows2 = rows.map(r => [r[0], r[1] * k, r[2] * arm * (r[0] < 1.0 ? (F ? 1.02 : 1) / limb ** 0.5 : 1), r[3] * arm * (r[0] < 1.0 ? (F ? 1.02 : 1) / limb ** 0.5 : 1), r[4]]);
    const hem = 1.235, ay = far ? [1.565, 1.515, 1.4, 1.22, 1.11, 0.98, 0.925] : lod ? [1.565, 1.55, 1.515, 1.44, 1.36, 1.28, hem + 0.001, hem - 0.001, 1.19, 1.12, 1.04, 0.98, 0.945, 0.925]
      : [1.565, 1.555, 1.54, 1.515, 1.48, 1.44, 1.4, 1.36, 1.32, 1.29, 1.265, hem + 0.001, hem - 0.001, 1.215, 1.195, 1.17, 1.14, 1.1, 1.06, 1.025, 1.0, 0.975, 0.96, 0.945, 0.925];
    grid(round(22), ay.length - 1, (u, v) => {
      const y = ay[Math.round(v * (ay.length - 1))], [, cx, rx, rz, cz] = profile(rows2, y), t = u * PI * 2, sleeve = !rolled || y > hem;
      const loose = sleeve ? 1.07 + 0.02 * bump(y, 0, 0.99, 0, 0.012, 1) * 6 : 0.97, f = 1 + (hi && sleeve ? fold(y, t, 0.07, 1.22) + fold(y, t, 0.035, 1.5) + fold(y, t, 0.06, 1.045) : 0);
      return [cx + rx * loose * f * sin(t), y, cz + rz * loose * f * cos(t)];
    }, p => w(p[1]), ([, y]) => rolled && y <= hem ? [skin, 6] : y < (rolled ? hem : 0.958) ? [skin, 6] : y < 0.995 && !rolled ? [look.shirt, P.camo, 0.72] : shirt);
    if (rolled && lod < 2) sweep([...Array(11)].map((_, i) => { const t = i / 10 * PI * 2; return [x + 0.043 * arm * sin(t), 1.24, -0.002 + 0.044 * arm * cos(t)]; }), [0.017, 0.009], w(1.24), [look.shirt, P.camo, 0.85], { n: round(8), flat: [0, 1, 0], round: 0 });
    if (!rolled && lod < 2) { // the sleeve's hem at the wrist, with its tab
      sweep([...Array(13)].map((_, i) => { const t = i / 12 * PI * 2; return [x + 0.0305 * arm * sin(t), 0.99, 0.0255 * arm * cos(t)]; }), [0.0028, 0.009], w(0.99), [look.shirt, P.camo, 0.86], { n: round(8), flat: [0, 1, 0], round: 0 });
      if (hi) { blob([x + 0.034 * k * arm, 0.992, -0.004], 0.004, 0.011, 0.015, w(0.99), [look.shirt, 5, 0.78], { e: 0.3, nu: 8, nv: 4 }); }
    }
    // shoulder patch: a small flag of our own, and a stripe or two
    if (lod < 2) {
      const px = x + (0.056 * arm * 1.07 + 0.002 - sh) * k;
      blob([px, 1.45, -0.002], 0.006, 0.032, 0.028, [b, b, 0], [[0x2c3a58, 0x5a2a22, 0x33402a, 0x6a5a30][P.patch]], { e: 0.25, nu: 10, nv: 6 });
      blob([px + 0.005 * k, 1.45, -0.002], 0.003, 0.009, 0.02, [b, b, 0], [[0xc8b87a, 0xb8b4a8, 0xc88a3a, 0x8aa0b8][P.patch]], { e: 0.3, nu: 8, nv: 4, turn: [P.patch * 0.4, 0, 0] });
      if (hi) for (let i = 0; i < P.rank; i++) sweep([[px + 0.001 * k, 1.404 - i * 0.011, -0.022], [px + 0.003 * k, 1.394 - i * 0.011, 0], [px + 0.001 * k, 1.404 - i * 0.011, 0.022]], [0.004, 0.0022], [b, b, 0], [0xb8a860], { n: 4, flat: [k, 0, 0] });
    }
    if (P.elbows && lod < 2) { blob([x, 1.22, -0.05 * arm], 0.036, 0.055, 0.018, [b + 1, b, 0.4], dark, { e: 0.7, nu: round(12), nv: 6 }); if (hi) sweep([[x - 0.043 * arm, 1.2, -0.02], [x, 1.19, 0.049 * arm], [x + 0.043 * arm, 1.2, -0.02]], [0.011, 0.003], [b + 1, b, 0.3], belt, { n: 4 }); }
    hand(M, P, look, lod, s);
    // a watch on the left wrist
    if (!s && hi && P.seed % 3) { blob([x + 0.029, 0.985, 0], 0.006, 0.018, 0.018, [b + 1, b + 1, 0], [0x0e0f10], { e: 0.5, nu: 8, nv: 6 }); sweep([...Array(9)].map((_, i) => { const t = i / 8 * PI * 2; return [x + 0.031 * sin(t), 0.985, 0.027 * cos(t)]; }), [0.009, 0.003], [b + 1, b + 1, 0], dark, { n: 4, flat: [0, 1, 0] }); }
  }

  // ----- legs
  const leg = (F ? 1.02 : 1.09) * lerp(1, limb, 0.6), tucked = P.boots !== 'trail' && P.boots !== 'mountain';
  for (const s of [0, 1]) {
    const k = s ? -1 : 1, l = s ? 15 : 12, x = 0.1 * k;
    const rows = [[1.0, 0.082, 0.066, 0.092, -0.004], [0.93, 0.094, 0.086, 0.1, -0.004], [0.86, 0.098, 0.088, 0.097, 0], [0.75, 0.1, 0.078, 0.086, 0.008], [0.64, 0.101, 0.064, 0.069, 0.008], [0.55, 0.102, 0.056, 0.061, 0.012], [0.5, 0.102, 0.055, 0.06, 0.004], [0.43, 0.101, 0.058, 0.066, -0.012],
      [0.36, 0.1, 0.053, 0.059, -0.009], [0.3, 0.1, 0.051, 0.055, -0.003], [0.265, 0.1, 0.064, 0.069, -0.003], [0.235, 0.1, 0.06, 0.065, -0.004], [0.205, 0.1, 0.047, 0.05, -0.004], [0.1, 0.1, 0.044, 0.047, -0.004]];
    const bottom = tucked ? 0.215 : 0.12;
    const ly = far ? [1.0, 0.9, 0.75, 0.55, 0.43, 0.265, bottom] : lod ? [1.0, 0.95, 0.88, 0.79, 0.68, 0.57, 0.5, 0.43, 0.34, 0.28, 0.245, bottom]
      : [1.0, 0.965, 0.93, 0.89, 0.84, 0.79, 0.73, 0.67, 0.61, 0.57, 0.53, 0.5, 0.47, 0.43, 0.39, 0.345, 0.31, 0.285, 0.262, 0.24, bottom];
    grid(round(20), ly.length - 1, (u, v) => {
      const y = ly[Math.round(v * (ly.length - 1))], [, cx, rx, rz, cz] = profile(rows, y), t = u * PI * 2, loose = tucked || y > 0.3 ? 1 : 0.9, last = !tucked && y < 0.27;
      const f = 1 + (hi ? fold(y, t, 0.06, 0.52) + fold(y, t, 0.08, 0.29) + fold(y, t, 0.035, 0.84) : 0), r = last ? [0.058, 0.063] : [rx * leg * loose, rz * leg * loose];
      return [cx * k + r[0] * f * sin(t), y, cz + r[1] * f * cos(t) + (hi ? 0 : 0)];
    }, p => p[1] > 0.93 ? [1, l, smooth(1.02, 0.9, p[1])] : p[1] > 0.58 ? [l, l, 0] : p[1] > 0.43 ? [l, l + 1, smooth(0.58, 0.43, p[1])] : [l + 1, l + 1, 0], pants);
    // cargo pocket
    if (lod < 2) {
      const pw = 0.084 * leg;
      blob([x + pw * k, 0.7, 0.004], 0.02, 0.078, 0.055, [l, l, 0], [look.pants, P.camo, 0.92], { e: 0.35, nu: round(12), nv: 8 });
      blob([x + (pw + 0.006) * k, 0.765, 0.004], 0.019, 0.02, 0.058, [l, l, 0], [look.pants, P.camo, 0.8], { e: 0.3, nu: 8, nv: 5 });
    }
    if (P.knees) {
      const z = 0.012 + 0.061 * leg;
      blob([x, 0.505, z + 0.004], 0.047, 0.072, 0.024, [l + 1, l, 0.35], dark, { e: 0.7, nu: round(14), nv: round(10) });
      if (lod < 2) { blob([x, 0.505, z + 0.022], 0.032, 0.05, 0.012, [l + 1, l, 0.35], [look.pad, 5], { e: 0.55, nu: 10, nv: 6 }); for (const y of [0.555, 0.455]) sweep([...Array(9)].map((_, i) => { const t = i / 8 * PI * 2, [, , rx, rz, cz] = profile(rows, y); return [x + (rx * leg + 0.001) * sin(t), y, cz + (rz * leg + 0.001) * cos(t)]; }), [0.011, 0.0028], [y > 0.5 ? l : l + 1, l + 1, y > 0.5 ? 0.35 : 0], belt, { n: 4, flat: [0, 1, 0] }); }
    }
    boots(M, P, look, lod, s);
  }
  // holster on the right thigh, where the second gun rides
  if (P.holster) {
    blob([-0.188, 0.83, 0.0], 0.026, 0.085, 0.048, [15, 15, 0], dark, { e: 0.45, nu: round(12), nv: 8 });
    for (const y of [0.86, 0.79]) if (lod < 2) sweep([...Array(11)].map((_, i) => { const t = i / 10 * PI * 2; return [-0.1 + 0.092 * leg * sin(t), y, 0.004 + 0.096 * leg * cos(t)]; }), [0.014, 0.0028], [15, 15, 0], belt, { n: 4, flat: [0, 1, 0] });
    if (lod < 2) sweep([[-0.19, 0.86, -0.01], [-0.172, 0.99, -0.01]], [0.016, 0.004], [15, 1, 0.5], belt, { n: 4, flat: [-1, 0, 0] });
  }

  // ----- on the belt
  const band = (y, h, d, paint, t0 = 0, t1 = PI * 2, k = n) => grid(k, 3, (u, v) => { const t = lerp(t0, t1, u), j = Math.round(v * 3); return body(t, y + h * [0.5, 0.36, -0.36, -0.5][j], d * [0.2, 1, 1, 0.2][j]); }, p => trunk(p[1]), paint, t1 - t0 < PI * 2);
  band(1.008, 0.05, 0.012, belt);
  // a thing lying on the trunk at (angle, height), turned to face out
  const on = (t, y, d, w, h, depth, paint, e = 0.4) => { const p = body(t, y, d + depth / 2), q = body(t, y, d + depth / 2 + 0.05); blob(p, w / 2, h / 2, depth / 2, trunk(y), paint, { e, nu: round(12), nv: round(8), turn: [0, Math.atan2(q[0] - p[0], q[2] - p[2]), 0] }); };
  on(0, 1.008, 0.012, 0.05, 0.038, 0.012, [0x55574e], 0.25);
  if (!far) {
    on(1.25, 0.975, 0.01, 0.075, 0.1, 0.045, pouch); on(-1.3, 0.97, 0.01, 0.06, 0.085, 0.04, pouch); on(2.45, 0.975, 0.01, 0.1, 0.11, 0.055, pouch); on(-2.5, 0.985, 0.01, 0.07, 0.08, 0.04, pouch);
    if (P.knife) { on(2.0, 0.9, 0.02, 0.035, 0.18, 0.025, dark, 0.3); on(2.0, 1.02, 0.02, 0.022, 0.075, 0.022, [0x3a2a1a], 0.6); }
  }

  // ----- vest
  const plate = (back, y0, y1, a, d) => grid(round(20), round(14), (u, v) => {
    const s = u * 2 - 1, y = lerp(y1, y0, v), cut = 1 - 0.34 * smooth(y1 - 0.13, y1, y), t = (back ? PI : 0) + s * a * cut, edge = min(1, (1 - abs(s)) * 7, min(v, 1 - v) * 9);
    return body(t, y, lerp(0.002, d, edge ** 0.5));
  }, p => trunk(p[1]), vestC, false);
  const strapOver = (x, z0, z1, w, paint) => sweep([body(Math.asin(x / 0.165), z0, 0.02), [x * 0.95, 1.515, 0.096 * thick], [x * 0.92, 1.553 + 0.004 * muscle, 0.045], [x * 0.92, 1.562 + 0.004 * muscle, -0.03], [x, 1.53, -0.1 * thick], body(PI - Math.asin(x / 0.165), z1, 0.02)], [w, 0.009], p => trunk(p[1]), paint, { n: round(8), flat: [0, 0.6, 1], round: 0.2 });
  const webbing = (back, ys, a, d) => { if (lod < 2) for (const y of ys) band(y, 0.02, d, [look.vest, 5, 0.66], (back ? PI : 0) - a, (back ? PI : 0) + a, round(14)); };
  let chestD = 0.012;
  if (P.vest === 'carrier') {
    plate(false, 1.13, 1.49, 1.0, 0.03); plate(true, 1.13, 1.51, 1.05, 0.032); chestD = 0.03;
    for (const k of [1, -1]) strapOver(0.096 * k * (F ? 0.9 : 1), 1.47, 1.49, 0.03, vestC);
    band(1.19, 0.11, 0.017, [look.vest, 5, 0.82]);
    webbing(false, [1.335], 0.68, 0.036); webbing(true, [1.22, 1.3, 1.38], 0.7, 0.034);
    if (!far) { for (const t of [-0.5, 0, 0.5]) { on(t, 1.21, 0.028, 0.068, 0.125, 0.045, pouch); on(t, 1.282, 0.045, 0.045, 0.04, 0.028, dark, 0.35); } on(0.26, 1.4, 0.032, 0.12, 0.08, 0.025, pouch); }
  } else if (P.vest === 'rig') {
    chestD = 0.012;
    for (const k of [1, -1]) strapOver(0.092 * k * (F ? 0.9 : 1), 1.3, 1.22, 0.024, pouch);
    band(1.22, 0.14, 0.02, vestC);
    if (!far) for (const t of [-0.85, -0.42, 0, 0.42, 0.85]) { on(t, 1.215, 0.022, 0.062, 0.13, 0.048, t ? pouch : [look.pouch, 5, 0.8]); on(t, 1.285, 0.05, 0.05, 0.022, 0.026, pouch, 0.3); }
    else on(0, 1.22, 0.02, 0.24, 0.12, 0.04, pouch);
  } else if (P.vest === 'armour') {
    grid(round(28), round(16), (u, v) => { const t = u * PI * 2, y = lerp(1.535 - 0.035 * max(0, cos(t)) ** 8, 1.075, v), edge = min(1, min(v, 1 - v) * 10); return body(t, y, lerp(0.004, 0.026, edge ** 0.5) * (y > 1.5 ? 0.6 : 1)); }, p => trunk(p[1]), vestC);
    chestD = 0.026;
    sweep([...Array(13)].map((_, i) => { const t = i / 12 * PI * 2; return [0.078 * sin(t), 1.563 - 0.012 * cos(t), -0.014 + 0.074 * cos(t)]; }), [0.018, 0.012], [3, 4, 0.3], vestC, { n: round(8), flat: [0, 1, 0], round: 0 });
    webbing(false, [1.14, 1.2, 1.26], 1.25, 0.031); webbing(true, [1.16, 1.24, 1.32, 1.4], 1.0, 0.031);
    if (!far) { on(0, 1.33, 0.026, 0.014, 0.3, 0.008, dark, 0.3); for (const t of [-0.55, 0.55]) on(t, 1.17, 0.026, 0.1, 0.11, 0.045, pouch); on(0.45, 1.39, 0.026, 0.085, 0.09, 0.03, pouch); }
  } else {
    chestD = 0.008;
    for (const k of [1, -1]) strapOver(0.09 * k * (F ? 0.9 : 1), 1.3, 1.1, 0.02, belt);
    for (const k of [1, -1]) if (!far) sweep([body(0.55 * k, 1.01, 0.012), body(0.55 * k, 1.15, 0.01), body(0.55 * k, 1.31, 0.012)], [0.018, 0.005], p => trunk(p[1]), belt, { n: 5 });
    if (!far) { band(1.375, 0.028, 0.012, belt); on(-0.48, 1.37, 0.014, 0.07, 0.09, 0.03, pouch); on(0.48, 1.36, 0.014, 0.085, 0.1, 0.035, pouch); }
    // shirt front: buttons and two breast pockets
    if (hi) for (let y = 1.07; y < 1.49; y += 0.07) on(0, y, 0.001, 0.014, 0.014, 0.006, [look.shirt, 0, 0.55], 1);
    if (!far) for (const t of [-0.55, 0.55]) on(t, 1.44, -0.002, 0.085, 0.022, 0.012, [look.shirt, P.camo, 0.8], 0.3);
  }
  if (!far) {
    on(-0.62, 1.43, chestD, 0.05, 0.1, 0.04, dark, 0.35); // radio
    if (hi) { sweep([body(-0.66, 1.475, chestD + 0.02), [-0.11, 1.58, 0.1], [-0.125, 1.68, 0.08]], 0.0032, [3, 3, 0], dark, { n: 4 }); on(-0.62, 1.45, chestD + 0.04, 0.018, 0.012, 0.004, [0x6a9a58], 0.3); }
    if (P.nades) for (const t of [0.95, 1.2]) { const p = body(t, 1.19, chestD + 0.028); blob(p, 0.027, 0.033, 0.027, trunk(1.19), [0x3c4a2a, 5], { nu: round(10), nv: round(8) }); blob([p[0], p[1] + 0.04, p[2]], 0.011, 0.012, 0.011, trunk(1.23), [0x55564e], { e: 0.4, nu: 6, nv: 5 }); if (hi) sweep([[p[0], p[1] + 0.05, p[2]], [p[0] + 0.02, p[1] + 0.04, p[2] + 0.012], [p[0] + 0.02, p[1] - 0.005, p[2] + 0.026]], [0.006, 0.002], trunk(1.2), [0x8a8a80], { n: 4 }); }
    // ornaments: a tourniquet, a name tape, a carabiner, tags on a chain
    on(0.72, 1.43, chestD, 0.03, 0.11, 0.028, [0x141414, 5], 0.45);
    if (hi) {
      on(0.72, 1.46, chestD + 0.028, 0.032, 0.014, 0.004, [0xa03428], 0.3);
      on(-0.22, 1.445, chestD + 0.004, 0.085, 0.022, 0.006, [0x23251c], 0.2); for (let i = 0; i < 5; i++) on(-0.22 + (i - 2) * 0.085, 1.445, chestD + 0.01, 0.006, 0.01, 0.002, [0xb8b498], 0.3);
      sweep([...Array(9)].map((_, i) => { const t = i / 8 * PI * 2, p = body(-0.95, 1.1, chestD + 0.02); return [p[0] + 0.003 * sin(t), p[1] - 0.026 * cos(t), p[2] + 0.016 * sin(t)]; }), 0.0032, trunk(1.1), [0x9a9c9e], { n: 4, flat: [1, 0, 0] });
      if (P.tags) { sweep([body(0.3, 1.56, 0.004), body(0.05, 1.49, chestD + 0.006), body(-0.02, 1.47, chestD + 0.008), body(-0.3, 1.56, 0.004)], 0.0016, [3, 3, 0], [0xa8aaac], { n: 3 }); on(0.03, 1.455, chestD + 0.006, 0.02, 0.032, 0.003, [0xb4b6b8], 0.4); }
    }
  }
  if (P.scarf && !far) {
    const c = [mix(look.pouch, 0xa89870, 0.5), 2];
    for (const [y, r, tilt] of [[1.585, 0.066, 0.018], [1.605, 0.059, 0.01], [1.566, 0.076, 0.024]]) sweep([...Array(13)].map((_, i) => { const t = i / 12 * PI * 2; return [r * sin(t), y - tilt * cos(t), -0.01 + r * cos(t)]; }), [0.016, 0.012], [3, 4, 0.45], c, { n: round(8), flat: [0, 1, 0], round: 0 });
    sweep([[0.012, 1.55, 0.08], [0.02, 1.5, 0.112 * thick + chestD], [0.015, 1.45, 0.11 * thick + chestD]], [[0.04, 0.012], [0.028, 0.01], [0.004, 0.004]], [3, 3, 0], c, { n: round(8) });
  }

  // ----- on the back
  const pc = [look.pack, P.camo === 3 ? 1 : 5], back = -0.108 * thick - (P.vest === 'harness' || P.vest === 'rig' ? 0.008 : 0.03), C = [3, 3, 0];
  const bag = (y, w, h, d, z = back, paint = pc, e = 0.42, x = 0) => blob([x, y, z - d / 2], w / 2, h / 2, d / 2, C, paint, { e, nu: round(20), nv: round(14) });
  const zip = (y, z, w) => { if (hi) sweep([[-w / 2, y - 0.015, z + 0.01], [-w / 4, y, z], [w / 4, y, z], [w / 2, y - 0.015, z + 0.01]], 0.0035, C, dark, { n: 4 }); };
  if (P.pack !== 'none') {
    for (const k of [1, -1]) strapOver(0.118 * k * (F ? 0.9 : 1), 1.3, 1.45, 0.018, [look.pack, 5, 0.75]);
    if (P.pack === 'assault') { bag(1.33, 0.26, 0.33, 0.12); bag(1.28, 0.2, 0.18, 0.05, back - 0.105); zip(1.37, back - 0.158, 0.16); zip(1.45, back - 0.11, 0.2); }
    if (P.pack === 'ruck') {
      bag(1.3, 0.3, 0.4, 0.14, back, pc, 0.55); bag(1.46, 0.28, 0.09, 0.16, back - 0.005, [look.pack, 5, 0.85], 0.6); bag(1.2, 0.22, 0.14, 0.045, back - 0.125);
      for (const k of [1, -1]) bag(1.25, 0.07, 0.2, 0.09, back - 0.03, pouch, 0.55, 0.168 * k);
      sweep([[-0.19, 1.535, back - 0.075], [0.19, 1.535, back - 0.075]], 0.05, C, [mix(look.pack, 0x6a5a3a, 0.5), 4], { n: round(14), round: 0.25, flat: [0, 1, 0] });
      if (!far) for (const x of [-0.1, 0.1]) sweep([...Array(9)].map((_, i) => { const t = i / 8 * PI * 2; return [x, 1.535 + 0.054 * sin(t), back - 0.075 - 0.054 * cos(t)]; }), [0.01, 0.003], C, belt, { n: 4, flat: [1, 0, 0] });
    }
    if (P.pack === 'slim') { bag(1.33, 0.19, 0.36, 0.065); if (hi) sweep([[0.05, 1.49, back - 0.04], [0.12, 1.56, -0.08], [0.13, 1.545, 0.06], [0.07, 1.48, 0.13 * thick + 0.02]], 0.0065, p => trunk(p[1]), dark, { n: 5 }); zip(1.45, back - 0.068, 0.13); }
    if (P.pack === 'radio') {
      bag(1.33, 0.21, 0.29, 0.1, back, [0x39402c, 5], 0.2); bag(1.42, 0.17, 0.06, 0.02, back - 0.095, dark, 0.3);
      if (!far) { for (const x of [-0.05, 0.02, 0.07]) blob([x, 1.49, back - 0.06], 0.012, 0.022, 0.012, C, [0x22241e], { e: 0.3, nu: 8, nv: 6 }); sweep([[0.075, 1.47, back - 0.05], [0.09, 1.66, back - 0.07], [0.11, 1.88, back - 0.11]], [0.0045, 0.0045], C, dark, { n: 4 }); }
      for (const y of [1.25, 1.4]) if (!far) sweep([[-0.11, y, back - 0.02], [-0.09, y, back - 0.108], [0.09, y, back - 0.108], [0.11, y, back - 0.02]], [0.012, 0.004], C, belt, { n: 4, flat: [0, 1, 0] });
    }
    if (P.pack === 'medic') {
      bag(1.32, 0.27, 0.29, 0.125, back, pc, 0.35); zip(1.42, back - 0.128, 0.2);
      for (const [w, h] of [[0.09, 0.03], [0.03, 0.09]]) bag(1.31, w, h, 0.008, back - 0.124, [0x3f8a52], 0.15);
      for (const k of [1, -1]) bag(1.27, 0.05, 0.14, 0.07, back - 0.03, pouch, 0.45, 0.15 * k);
    }
    if (!far) { on(PI - 0.2, 1.09, 0.02, 0.05, 0.06, 0.035, pouch); if (P.seed % 2) sweep([[0.09, 1.2, back - 0.135], [0.1, 1.13, back - 0.14], [0.094, 1.1, back - 0.135]], [0.006, 0.006], C, [[0xc86a28, 0x7a2a22, 0x3a5a7a][P.seed % 3], 5], { n: 4 }); }
  }

  const H = head(M, P, { ...look, skin }, lod);
  hairdo(M, P, H, lod, P.head !== 'bare' || look.bare);
  headgear(M, P, look, lod);
  return done(P.offset);
}

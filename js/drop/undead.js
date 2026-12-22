// What the dead look like and how they move. One draw call for each look: the bones of everyone lie in a
// texture and the graphics card bends the bodies, so a limb that is shot away is only a bone folded to nothing.
import * as THREE from '../../vendor/three.js';
import { builder } from './body.js';

const V = THREE.Vector3, { sin, cos, PI, abs, max, min, exp, sign } = Math;
const clamp = (x, a, b) => min(b, max(a, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bump = (x, y, cx, cy, rx, ry) => exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
const rand = seed => { let s = (Math.imul(seed + 1, 2654435761) >>> 0) % 2147483647 || 1; return () => (s = s * 16807 % 2147483647) / 2147483647; };
const hash = (x, y, z) => { const v = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };

// bones: pelvis, chest, head, jaw, left arm and forearm, right arm and forearm, left thigh and shin, right thigh and shin
export const PELVIS = 0, CHEST = 1, HEAD = 2, JAW = 3, LARM = 4, LFORE = 5, RARM = 6, RFORE = 7, LTHIGH = 8, LSHIN = 9, RTHIGH = 10, RSHIN = 11, BONES = 12;
const PARENT = [-1, 0, 1, 2, 1, 4, 1, 6, 0, 8, 0, 10];
const PIVOT = [[0, 0.95, 0], [0, 1.1, 0], [0, 1.55, 0], [0, 1.665, 0.01], [0.21, 1.45, 0], [0.23, 1.15, 0], [-0.21, 1.45, 0], [-0.23, 1.15, 0], [0.1, 0.92, 0], [0.11, 0.5, 0], [-0.1, 0.92, 0], [-0.11, 0.5, 0]].map(p => new V(...p));

// kinds of surface, read by the shader
const CLOTH = 4, SKIN = 7, FLESH = 8, EYE = 9, SAC = 10, BONE = 11, METAL = 12;
const BONEC = 0xc9bd96, DARK = 0x14100e, RED = 0x2a0706, MEAT = 0x4c100c, NAIL = 0x2a221a, TOOTH = 0x8f7c4e;

// every look: skin and cloth colours, wounds and what it carries
const LOOKS = {
  walker: [
    { seed: 1, skin: 0x8a9278, shirt: 0x4c5660, pants: 0x34302a, wound: 'ribs', hair: 26, hairCol: 0x1a1612, bone: 0 },
    { seed: 2, skin: 0x9a8a7c, shirt: 0x7a6248, pants: 0x2c3440, wound: 'face', hair: 70, long: true, female: true, hairCol: 0x2b1d12, bone: 1 },
    { seed: 3, skin: 0x768068, shirt: 0x8a8578, pants: 0x403a30, wound: 'guts', hair: 0, bone: -1 },
    { seed: 4, skin: 0x8c8494, shirt: 0x3c4a34, pants: 0x2a2622, wound: 'back', hair: 18, hairCol: 0x6a675e, bone: 0 },
  ],
  runner: [
    { seed: 5, skin: 0xa0887a, shirt: 0x4e2a26, pants: 0x222428, wound: 'face', hair: 10, hairCol: 0x241a10, thin: 0.84, maw: true },
    { seed: 6, skin: 0x93998a, shirt: 0x26282a, pants: 0x55482e, wound: 'ribs', hair: 55, long: true, female: true, hairCol: 0x0e0d0d, thin: 0.8, maw: true },
  ],
  brute: [{ seed: 7, skin: 0x7c7a84, shirt: 0x4a4238, pants: 0x23201c, wound: 'guts', hair: 0, thick: 1.55, wide: 1.4, apron: true, stitches: true, maw: true }],
  giant: [{ seed: 8, skin: 0x857078, shirt: 0x2e2a26, pants: 0x2a2420, wound: 'ribs', hair: 8, hairCol: 0x1a1612, thick: 1.45, wide: 1.3, huge: true, spine: true, growths: 14, maw: true }],
  crawler: [
    { seed: 9, skin: 0x8d8f86, shirt: 0x50504a, pants: 0x2b2b30, wound: 'back', hair: 60, long: true, hairCol: 0x0e0d0d, thin: 0.82, spine: true, claws: 1.7, maw: true },
  ],
  half: [{ seed: 10, skin: 0x84907a, shirt: 0x6a5a44, pants: 0x2a2622, wound: 'face', hair: 30, hairCol: 0x47301b, legless: true, claws: 1.4, maw: true }],
  wielder: [
    { seed: 11, skin: 0x92887c, shirt: 0x2f3c4c, pants: 0x3a3428, wound: 'face', hair: 14, hairCol: 0x17120e, tool: 'pipe' },
    { seed: 12, skin: 0x7e8a72, shirt: 0xb4ab9c, pants: 0x2c2c30, wound: 'guts', hair: 0, apron: true, stitches: true, tool: 'cleaver', thick: 1.15 },
    { seed: 13, skin: 0x988478, shirt: 0x47302a, pants: 0x34363a, wound: 'ribs', hair: 22, hairCol: 0x6b4a26, tool: 'axe' },
  ],
  spitter: [{ seed: 14, skin: 0x8f9a5c, shirt: 0x3a3c30, pants: 0x2a2a22, wound: 'guts', hair: 12, hairCol: 0x2a2a1a, sacs: true, maw: true }],
};
export const VARIANTS = Object.fromEntries(Object.entries(LOOKS).map(([k, a]) => [k, a.length]));

// ---------- building a body ----------
function build(L, lod) {
  const M = builder(lod), { grid, blob, sweep, done } = M, r = rand(L.seed), hi = !lod, far = lod > 1;
  const wide = L.wide ?? 1, thick = (L.thick ?? 1) * (L.thin ?? 1), limb = (L.thick ?? 1) ** 0.8 * (L.thin ?? 1);
  const skin = [L.skin, SKIN], meat = [MEAT, FLESH], deep = [RED, FLESH], bone = [BONEC, BONE];
  const W = b => [b, b, 0];
  const n = [34, 16, 8][lod], few = (a, b, c) => [a, b, c][lod];
  const tube = (pts, rad, w, paint, more) => sweep(pts, rad, w, paint, { n: few(9, 6, 4), ...more });
  const ragged = (x, y, z, s) => hash(Math.floor(x * s), Math.floor(y * s), Math.floor(z * s));

  // ----- trunk
  const rows = [[1.565, 0.055, 0.055], [1.52, 0.165, 0.085], [1.46, 0.19, 0.11], [1.38, 0.18, 0.125], [1.3, 0.162, 0.118], [1.22, 0.135, 0.095], [1.15, 0.12, 0.082], [1.08, 0.125, 0.085], [1.0, 0.15, 0.1], [0.93, 0.162, 0.11], [0.87, 0.14, 0.1], [0.83, 0.06, 0.055]];
  const at = y => { let i = 0; while (i < rows.length - 2 && y < rows[i + 1][0]) i++; const a = rows[i], b = rows[i + 1], t = clamp((a[0] - y) / (a[0] - b[0]), 0, 1); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
  const trunkW = y => y > 1.24 ? W(CHEST) : y < 1.02 ? W(PELVIS) : [PELVIS, CHEST, smooth(1.02, 1.24, y)];
  // where each wound is: angle round from the front, height, half sizes
  const WOUND = { ribs: [0.75, 1.32, 0.75, 0.13], guts: [-0.15, 1.1, 0.8, 0.12], back: [PI, 1.3, 0.6, 0.2], face: [0.9, 1.45, 0.45, 0.07] }[L.wound];
  const hurtAt = (t, y) => { if (!WOUND) return 0; const d = Math.atan2(sin(t - WOUND[0]), cos(t - WOUND[0])) / WOUND[2], e = (y - WOUND[1]) / WOUND[3]; return clamp(1.25 - (d * d + e * e) + (ragged(t, y * 6, 0, 7) - 0.5) * 0.7, 0, 1); };
  const surf = (t, y, out = 0) => {
    const [rx, rz] = at(y), c = cos(t), s = sin(t), w = hurtAt(t, y);
    const belly = (L.thick ?? 1) > 1.3 ? bump(y, 0, 1.1, 0, 0.14, 1) * max(0, c) * 0.07 : 0;
    const sink = -w * 0.045 + (lod < 2 ? (ragged(t, y, 1, 14) - 0.5) * 0.012 + sin(t * 7 + y * 40 + L.seed) * 0.004 + sin(y * 75 + t * 3) * 0.003 : 0);
    return [s * (rx * wide + sink + out), y, c * (rz * thick + sink + out) + belly + (y > 1.3 ? 0.012 : 0)];
  };
  const ys = few([1.565, 1.545, 1.52, 1.49, 1.46, 1.43, 1.4, 1.37, 1.34, 1.31, 1.28, 1.25, 1.22, 1.19, 1.16, 1.13, 1.1, 1.07, 1.04, 1.01, 0.98, 0.95, 0.91, 0.87, 0.83], [1.565, 1.52, 1.46, 1.4, 1.34, 1.28, 1.22, 1.16, 1.1, 1.04, 0.98, 0.93, 0.87, 0.83], [1.565, 1.46, 1.3, 1.15, 1.0, 0.83]);
  grid(n, ys.length - 1, (u, v) => surf(u * PI * 2, ys[Math.round(v * (ys.length - 1))]), p => trunkW(p[1]), (p, u, v) => {
    const t = u * PI * 2, y = p[1], w = hurtAt(t, y);
    if (w > 0.45) return w > 0.8 ? [DARK, FLESH] : deep;
    if (w > 0.12) return meat;
    return y > 0.99 ? [L.shirt, CLOTH] : [L.pants, CLOTH];
  });
  if (L.wound === 'ribs' && !far) for (let i = 0; i < few(5, 4, 0); i++) { // bare ribs across the hole
    const y = 1.41 - i * 0.045;
    tube([0.05, 0.4, 0.75, 1.1, 1.5].map(t => surf(t, y - (t - 0.75) ** 2 * 0.02, 0.022 - 0.014 * abs(t - 0.75))), [0.0065, 0.0065], W(CHEST), bone, { n: few(6, 4, 3) });
  }
  if (L.wound === 'guts') for (let k = 0; k < few(3, 2, 1); k++) { // the insides coming out
    const x0 = -0.08 + k * 0.07, len = 0.22 + r() * 0.3;
    tube([...Array(few(12, 7, 4))].map((_, i, a) => { const f = i / (a.length - 1); return [x0 + sin(f * 9 + k * 2) * 0.05, 1.12 - f * len + sin(f * 13 + k) * 0.02, 0.085 * thick + sin(f * PI) * 0.07 + cos(f * 11) * 0.015]; }),
      [0.022, 0.022], p => trunkW(p[1]), [k % 2 ? 0x5e2a28 : 0x46100e, FLESH], { n: few(8, 5, 4) });
  }
  if (L.spine || L.wound === 'back') for (let i = 0; i < few(10, 6, 3); i++) { // knobs of the spine standing out
    const y = 1.5 - i * few(0.052, 0.085, 0.17), p = surf(PI, y, 0.004);
    blob(p, 0.022, 0.017, 0.028, trunkW(y), bone, { nu: 8, nv: 5 });
    if (L.spine && lod < 2 && i % 2 === 0) tube([p, [0, y + 0.03, p[2] - (L.huge ? 0.14 : 0.075)]], [[0.014, 0.014], [0.001, 0.001]], trunkW(y), bone, { n: 5 });
  }
  if (L.apron) grid(few(10, 6, 3), few(10, 6, 3), (u, v) => { const t = (u - 0.5) * 1.9, y = lerp(1.3, 0.6, v), p = surf(t, max(0.93, y), 0.012); return [p[0] * (1 + v * 0.15), y - (ragged(u * 9, 0, 0, 1) - 0.5) * (v > 0.95 ? 0.09 : 0), y < 0.93 ? p[2] + 0.015 : p[2]]; }, p => trunkW(p[1]), [0x6a6252, CLOTH], false);
  if (L.stitches && !far) { const line = [...Array(8)].map((_, i) => surf(-0.7 + i * 0.09, 1.44 - i * 0.04, 0.008)); tube(line, [0.005, 0.005], p => trunkW(p[1]), [DARK, METAL]); for (const p of line) tube([[p[0] - 0.02, p[1] - 0.018, p[2] + 0.004], [p[0] + 0.02, p[1] + 0.018, p[2] + 0.004]], [0.0035, 0.0035], trunkW(p[1]), [DARK, METAL], { n: 3 }); }
  for (let i = 0; i < (L.growths ?? 0); i++) { // lumps, some with a wet crown
    const t = r() * PI * 2, y = 1.02 + r() * 0.55, s = 0.03 + r() * 0.055, p = surf(t, min(y, 1.52), 0.008);
    blob(p, s, s * (0.8 + r() * 0.5), s, trunkW(y), r() < 0.3 ? meat : skin, { nu: few(10, 7, 5), nv: few(8, 5, 4) });
  }
  // flaps of torn cloth
  if (!far) for (let i = 0; i < few(9, 5, 0); i++) {
    const t = r() * PI * 2, y = r() < 0.6 ? 0.96 : 1.1 + r() * 0.25, a = surf(t, y, 0.006), b = surf(t + 0.2, y, 0.006), c = surf(t + 0.1, y, 0.03);
    grid(1, 1, (u, v) => v ? [c[0] * 1.05, y - 0.08 - r() * 0.08, c[2] * 1.05] : u ? b : a, trunkW(y), [y > 0.99 ? L.shirt : L.pants, CLOTH, 0.8], false);
  }

  // ----- neck and its stump
  tube([[0, 1.53, -0.01], [0, 1.6, 0], [0, 1.66, 0.008]], [[0.062 * limb, 0.06 * limb], [0.048 * limb, 0.05 * limb], [0.046, 0.048]], p => p[1] < 1.56 ? W(CHEST) : W(HEAD), skin);
  blob([0, 1.548, -0.004], 0.047, 0.012, 0.047, W(CHEST), meat); blob([0, 1.56, -0.018], 0.016, 0.016, 0.016, W(CHEST), bone, { nu: 6, nv: 4 });
  if (!far) for (const [x, c] of [[0.026, MEAT], [-0.02, RED]]) tube([[x, 1.56, 0.046], [x * 1.4, 1.61, 0.05], [x * 0.6, 1.65, 0.044]], [0.007, 0.007], p => p[1] < 1.58 ? W(CHEST) : W(HEAD), [c, FLESH], { n: 5 }); // cords of the neck

  // ----- head
  const half = L.wound === 'face', HC = [0, 1.712, 0.012];
  const rot = (x, y) => half && x > 0.008 && y < 1.73 + (ragged(x * 9, y * 9, 0, 9) - 0.5) * 0.04; // the torn side of a face
  const skullAt = (u, v) => {
    const t = (u * 2 - 1) * PI, f = v * PI, s = sin(f) ** 0.85, front = max(0, cos(t));
    const y0 = HC[1] + cos(f) * (cos(f) > 0 ? 0.108 : 0.092);
    let x = sin(t) * s * 0.083 * lerp(1, 0.72, smooth(1.7, 1.63, y0));
    let z = cos(t) * s * (cos(t) > 0 ? 0.092 : 0.098), y = y0;
    if (front > 0.2) {
      const k = abs(x);
      z += -0.04 * bump(k, y, 0.031, 1.722, 0.017, 0.015) + 0.012 * bump(k, y, 0.028, 1.746, 0.033, 0.009) + 0.012 * bump(k, y, 0.05, 1.694, 0.016, 0.012) // sockets, brow, cheekbones
        - 0.016 * bump(k, y, 0.047, 1.665, 0.017, 0.02) - 0.022 * bump(x, y, 0, 1.692, 0.008, 0.011) - (y < 1.66 ? 0.045 : 0); // hollow cheeks, nose hole, open mouth
      if (rot(x, y)) z -= 0.008;
    }
    const lump = 1 + (lod < 2 ? (ragged(t * 3, f * 4, L.seed, 1.6) - 0.5) * 0.07 + sin(t * 9 + f * 13 + L.seed) * 0.018 : 0);
    return [x * lump, max(y, 1.628), HC[2] + z * lump];
  };
  grid(few(30, 18, 9), few(26, 15, 8), skullAt, W(HEAD), ([x, y, z]) => {
    const k = abs(x), front = z > 0.05;
    if (front && bump(k, y, 0.031, 1.722, 0.019, 0.017) > 0.4) return [DARK, FLESH];
    if (front && bump(x, y, 0, 1.69, 0.01, 0.012) > 0.4) return [DARK, FLESH];
    if (z > 0.01 && y < 1.662) return [y > 1.648 ? MEAT : DARK, FLESH]; // gums and throat
    if (front && rot(x, y)) return bump(k, y, 0.05, 1.69, 0.02, 0.018) > 0.45 ? bone : ragged(x, y, z, 120) > 0.55 ? deep : meat;
    return [L.skin, SKIN, 1 - 0.55 * bump(k, y, 0.031, 1.722, 0.028, 0.024)];
  });
  for (const s of [1, -1]) { // eyes, deep in their sockets and lit from within
    if (half && s > 0 && L.seed % 2) continue;
    blob([0.031 * s, 1.72, 0.0715], 0.0068, 0.0052, 0.0045, W(HEAD), [0xb9bba4, EYE], { nu: 8, nv: 6 });
    if (hi) blob([0.031 * s, 1.72, 0.076], 0.002, 0.002, 0.001, W(HEAD), [0x100808], { nu: 6, nv: 4 });
    if (!far) blob([0.085 * s, 1.712, 0], 0.008, 0.024, 0.014, W(HEAD), skin, { nu: 8, nv: 6 });
  }
  if (!far) for (const s of [1, -1]) tube([[0.004 * s, 1.716, 0.09], [0.009 * s, 1.697, 0.097]], [[0.004, 0.004], [0.0055, 0.005]], W(HEAD), skin, { n: 5 }); // what is left of the nose
  // teeth: a row above on the skull and one below on the jaw
  const teeth = (y, dir, b, z0) => {
    const count = few(12, 8, 0);
    for (let i = 0; i < count; i++) {
      const a = (i / (count - 1) - 0.5) * 1.9, fang = (L.maw && (i === 2 || i === count - 3)) ? 1.9 : 0.3 + r() * r() * 1.3;
      if (r() < 0.25) continue;
      const x = sin(a) * 0.037 + (r() - 0.5) * 0.004, z = z0 + cos(a) * 0.034;
      tube([[x, y, z], [x * 1.02 + (r() - 0.5) * 0.007, y + dir * 0.016 * fang, z + (r() - 0.5) * 0.006]], [[0.0038, 0.0032], [0.0008, 0.0008]], W(b), [TOOTH, BONE, 0.75 + r() * 0.35], { n: 4, round: 0.3 });
    }
  };
  teeth(1.66, -1, HEAD, 0.043); teeth(L.maw ? 1.625 : 1.636, 1, JAW, 0.04);
  const drop = L.maw ? 0.012 : 0;
  tube([[0.062, 1.675, 0.005], [0.046, 1.63 - drop, 0.045], [0.022, 1.615 - drop, 0.08], [-0.022, 1.615 - drop, 0.08], [-0.046, 1.63 - drop, 0.045], [-0.062, 1.675, 0.005]],
    [[0.009, 0.012], [0.012, 0.015], [0.014, 0.016], [0.014, 0.016], [0.012, 0.015], [0.009, 0.012]], W(JAW), [L.skin, SKIN, 0.85]);
  if (!far) for (const k of [1, -1]) if (!(half && k > 0)) {
    tube([[0.064 * k, 1.705, 0.035], [0.058 * k, 1.668, 0.046], [0.047 * k, 1.63 - drop, 0.048]], [[0.012, 0.016], [0.007, 0.013], [0.01, 0.014]], p => p[1] > 1.67 ? W(HEAD) : W(JAW), [L.skin, SKIN, 0.7], { n: 6 }); // what is left of a cheek
    tube([[0.052 * k, 1.69, 0.062], [0.04 * k, 1.628 - drop, 0.07]], [0.0028, 0.0028], p => p[1] > 1.66 ? W(HEAD) : W(JAW), [MEAT, FLESH], { n: 4 });
  }
  blob([0, 1.622 - drop, 0.048], 0.028, 0.008, 0.036, W(JAW), deep, { nu: 8, nv: 5 }); // tongue and floor of the mouth
  if (L.maw && !far) tube([[0, 1.625, 0.05], [0.008, 1.6, 0.095], [-0.004, 1.565, 0.102]], [[0.015, 0.006], [0.012, 0.005], [0.002, 0.002]], W(JAW), [0x6a2830, FLESH], { n: 5 });
  // hair in clumps and strings, with bare patches
  const hairs = few(L.hair * 2, L.hair, L.hair ? 8 : 0);
  for (let i = 0; i < hairs; i++) {
    const t = PI * (0.3 + r() * 1.4), f = r() * 1.2 + 0.05, s = sin(f), root = [sin(t) * s * 0.082, HC[1] + cos(f) * 0.106, HC[2] + cos(t) * s * 0.092];
    const len = L.long ? 0.12 + r() * 0.2 : 0.02 + r() * 0.05, out = 1.22 + r() * 0.2;
    tube([root, [root[0] * out, root[1] - len * 0.35, (root[2] - 0.012) * out], [root[0] * out + (r() - 0.5) * 0.03, root[1] - len, (root[2] - 0.012) * out + (r() - 0.5) * 0.03]],
      [[0.0035 * (lod + 1), 0.0012], [0.003 * (lod + 1), 0.001], [0.0006, 0.0005]], W(HEAD), [L.hairCol, CLOTH], { n: 3, flat: [root[0], 0, root[2]], round: 0 });
  }

  // ----- arms
  for (const s of [0, 1]) {
    const k = s ? -1 : 1, up = s ? RARM : LARM, lo = s ? RFORE : LFORE, x = 0.215 * k * (wide > 1.2 ? wide * 0.93 : 1);
    const fat = 1.16 * limb * (L.huge && !s ? 1.8 : 1) * (L.claws ? 0.9 : 1), bare = L.bone === s || (L.huge && !s), sleeve = !bare && ragged(L.seed, s, 0, 1) > 0.2 && !L.sacs;
    {
      tube([[x * 0.82, 1.49, 0], [x, 1.44, 0], [x * 1.02, 1.3, 0.004], [x * 1.04, 1.16, 0]], [[0.045 * fat, 0.05 * fat], [0.055 * fat, 0.056 * fat], [0.042 * fat, 0.042 * fat], [0.031 * fat, 0.031 * fat]], p => p[1] > 1.47 ? [CHEST, up, 0.5] : W(up), sleeve ? [L.shirt, CLOTH] : skin);
      blob([x * 0.92, 1.45, 0], 0.03 * limb, 0.03 * limb, 0.03 * limb, W(CHEST), meat, { nu: 8, nv: 5 }); // stump
      blob([x * 1.04, 1.165, 0], 0.017 * fat, 0.014, 0.017 * fat, W(up), meat, { nu: 7, nv: 4 });
      const wrist = [x * 1.08, 0.87, 0.02];
      if (bare) { // flesh gone from the middle of the forearm
        tube([[x * 1.04, 1.16, 0], [x * 1.05, 1.08, 0.004]], [[0.033 * fat, 0.033 * fat], [0.025 * fat, 0.024 * fat]], W(lo), meat);
        for (const d of [0.012, -0.012]) tube([[x * 1.05 + d, 1.09, 0.004], [x * 1.07 + d * 0.6, 0.93, 0.016]], [0.0095 * fat, 0.0095 * fat], W(lo), bone, { n: few(6, 4, 3) });
        tube([[x * 1.07, 0.93, 0.016], wrist], [[0.021 * fat, 0.018 * fat], [0.022 * fat, 0.017 * fat]], W(lo), skin);
      } else tube([[x * 1.04, 1.16, 0], [x * 1.055, 1.05, 0.008], [x * 1.07, 0.95, 0.016], wrist], [[0.033 * fat, 0.033 * fat], [0.036 * fat, 0.035 * fat], [0.022 * fat, 0.02 * fat], [0.022 * fat, 0.017 * fat]], W(lo), skin);
      if (!sleeve && !far && ragged(L.seed, s, 3, 1) > 0.3) for (let i = 0; i < 3; i++) blob([x * 1.055 + k * 0.02 * fat, 1.09 - i * 0.05, 0.018 * fat], 0.012 * fat, 0.022, 0.012, W(lo), i % 2 ? deep : meat, { nu: 6, nv: 4 }); // bites and tears
      const claw = L.claws ?? 1, hs = L.huge && !s ? 1.8 : L.huge ? 1.2 : limb ** 0.5;
      tube([wrist, [x * 1.08, 0.82, 0.024]], [[0.028 * hs, 0.013 * hs], [0.034 * hs, 0.012 * hs]], W(lo), skin, { flat: [1, 0, 0] });
      for (let i = 0; i < few(4, 4, 1); i++) { // hooked fingers
        const z = far ? 0.02 : 0.05 - i * 0.02, fx = x * 1.08, len = (0.055 + (i === 1 || i === 2 ? 0.012 : 0)) * hs * claw;
        const pts = [[fx, 0.825, z * hs], [fx - k * 0.008, 0.825 - len * 0.6, z * 1.15 * hs], [fx - k * 0.03, 0.825 - len, z * 1.2 * hs + 0.012]];
        tube(pts.slice(0, 3), [[0.0095 * hs, 0.009 * hs], [0.0075 * hs, 0.0075 * hs], [0.0055 * hs, 0.0055 * hs]], W(lo), skin, { n: few(6, 4, 3), round: 0.3 });
        if (!far) tube([pts[2], [fx - k * 0.05, 0.825 - len - 0.022 * claw * hs, z * 1.2 * hs + 0.026]], [[0.0048 * hs, 0.0048 * hs], [0.0004, 0.0004]], W(lo), [NAIL, BONE], { n: 4, round: 0 });
      }
      if (!far) tube([[x * 1.06, 0.855, 0.04], [x * 0.98, 0.815, 0.072 * hs], [x * 0.93, 0.78, 0.078 * hs]], [[0.012 * hs, 0.011 * hs], [0.0085 * hs, 0.008 * hs], [0.003, 0.003]], W(lo), skin, { n: 5 });
      if (L.tool && s) { // what it swings, held in the right hand and lying forward from the fist
        const hx = x * 1.08, y = 0.8, steel = [0x8b8f90, METAL], rust = [0x6e4a34, METAL], wood = [0x5a3c22, CLOTH];
        if (L.tool === 'pipe') { tube([[hx, y, -0.12], [hx, y - 0.02, 0.62]], [0.021, 0.021], W(lo), rust); tube([[hx, y - 0.02, 0.62], [hx, y + 0.07, 0.66]], [0.024, 0.024], W(lo), rust); blob([hx, y - 0.018, 0.55], 0.027, 0.027, 0.09, W(lo), [0x4a0d0a, FLESH], { nu: 7, nv: 5 }); }
        if (L.tool === 'cleaver') { tube([[hx, y, -0.08], [hx, y, 0.1]], [0.018, 0.018], W(lo), wood); blob([hx, y + 0.035, 0.27], 0.007, 0.085, 0.17, W(lo), steel, { e: 0.2, nu: 10, nv: 6 }); blob([hx, y - 0.035, 0.29], 0.009, 0.018, 0.15, W(lo), [RED, FLESH], { e: 0.3, nu: 8, nv: 4 }); }
        if (L.tool === 'axe') { tube([[hx, y, -0.14], [hx, y + 0.01, 0.62]], [0.02, 0.02], W(lo), wood); blob([hx, y - 0.035, 0.6], 0.016, 0.1, 0.055, W(lo), [0x7a2018, METAL], { e: 0.3, nu: 10, nv: 6 }); blob([hx, y - 0.135, 0.6], 0.007, 0.025, 0.08, W(lo), steel, { e: 0.2, nu: 8, nv: 4 }); }
      }
    }
  }

  // ----- legs
  if (L.legless) { // torn in two: the spine and the rest trail behind
    blob([0, 0.86, 0], 0.13, 0.04, 0.09, W(PELVIS), meat);
    tube([[0, 0.92, -0.03], [0.02, 0.76, -0.03], [-0.01, 0.6, -0.02]], [0.018, 0.012], W(PELVIS), bone);
    for (let i = 0; i < few(7, 4, 2); i++) {
      const a = i * 2.4, len = 0.22 + r() * 0.42;
      tube([...Array(few(9, 6, 3))].map((_, j, l) => { const f = j / (l.length - 1); return [cos(a) * 0.075 * (1 - f * 0.4) + sin(f * 8 + i) * 0.035, 0.88 - f * len, sin(a) * 0.055 + cos(f * 7 + i) * 0.03]; }), [0.019 - (i % 3) * 0.004, 0.008], W(PELVIS), [i % 3 ? MEAT : 0x5e2a28, FLESH], { n: few(7, 5, 3) });
    }
  } else for (const s of [0, 1]) {
    const k = s ? -1 : 1, up = s ? RTHIGH : LTHIGH, lo = s ? RSHIN : LSHIN, x = 0.095 * k * (wide > 1.2 ? 1.25 : 1), fat = 1.14 * limb, shoe = ragged(L.seed, s, 5, 1) > 0.4;
    tube([[x, 0.93, 0], [x * 1.05, 0.72, 0.008], [x * 1.1, 0.5, 0.006]], [[0.084 * fat, 0.092 * fat], [0.072 * fat, 0.078 * fat], [0.052 * fat, 0.056 * fat]], p => p[1] > 0.86 ? [PELVIS, up, 0.6] : W(up), [L.pants, CLOTH]);
    tube([[x * 1.1, 0.5, 0.006], [x * 1.11, 0.36, -0.012], [x * 1.12, 0.09, -0.006]], [[0.054 * fat, 0.058 * fat], [0.052 * fat, 0.056 * fat], [0.04 * fat, 0.042 * fat]], W(lo), [L.pants, CLOTH]);
    blob([x, 0.875, 0], 0.04 * fat, 0.018, 0.04 * fat, W(PELVIS), meat, { nu: 8, nv: 4 });
    blob([x * 1.1, 0.515, 0.006], 0.022 * fat, 0.014, 0.022 * fat, W(up), meat, { nu: 7, nv: 4 });
    if (!far && ragged(L.seed, s, 7, 1) > 0.5) { blob([x * 1.1, 0.51, 0.045 * fat], 0.026, 0.038, 0.018, W(lo), meat, { nu: 7, nv: 5 }); }
    if (shoe) blob([x * 1.12, 0.045, 0.045], 0.052 * fat, 0.046, 0.12 * fat, W(lo), [0x1c1a18, CLOTH], { e: 0.6, nu: few(12, 9, 6), nv: few(8, 6, 4) });
    else {
      blob([x * 1.12, 0.035, 0.035], 0.042 * fat, 0.034, 0.095 * fat, W(lo), skin, { nu: few(10, 8, 5), nv: few(7, 5, 4) });
      if (!far) for (let i = 0; i < 4; i++) blob([x * 1.12 + (i - 1.5) * 0.021 * fat, 0.022, 0.128 * fat], 0.01, 0.01, 0.022, W(lo), [L.skin, SKIN, 0.8], { nu: 6, nv: 4 });
    }
  }
  if (L.sacs) { // swollen with what it spits
    for (const [[x, y, z], size, b] of [[[0, 1.583, 0.042], 0.042, HEAD], [[0.1, 1.49, 0.062], 0.044, CHEST], [[-0.06, 1.12, 0.07], 0.065, CHEST], [[0.08, 1.2, 0.068], 0.038, CHEST], [[-0.13, 1.42, -0.07], 0.06, CHEST], [[0.04, 1.33, -0.11], 0.05, CHEST]]) {
      for (let i = 0; i < few(5, 3, 1); i++) { // a cluster of swellings, not one ball
        const k = i ? 0.35 + r() * 0.3 : 0.9, o = () => (r() - 0.5) * size * 1.5 * (i ? 1 : 0);
        blob([x + o(), y + o(), z + o() * 0.4], size * k, size * k * (0.7 + r() * 0.7), size * k * 0.75, W(b), [i % 2 ? 0x8a9a2a : 0x6c7a20, SAC], { nu: few(11, 8, 6), nv: few(8, 6, 4), turn: [r(), r(), r()] });
      }
      if (!far) for (let i = 0; i < 4; i++) tube([[x - size, y + (i - 1.5) * size * 0.45, z], [x + (r() - 0.5) * size, y + (i - 1.5) * size * 0.4, z + size * 0.72], [x + size, y + (i - 1.5) * size * 0.2, z]], [0.0035, 0.0035], W(b), [0x33200f, FLESH], { n: 4 });
    }
    tube([[0.012, 1.63, 0.096], [0.02, 1.57, 0.112], [0.015, 1.5, 0.12]], [[0.006, 0.006], [0.004, 0.004], [0.002, 0.002]], W(JAW), [0xa8e030, SAC], { n: 4 }); // drool
  }
  return done(r() * 9);
}

// ---------- the shader: bones from a texture, rot, wounds and eyes ----------
const ROWS = 128;
function skinPatch(shader, U) {
  shader.uniforms.uBones = U.uBones;
  shader.vertexShader = 'uniform highp sampler2D uBones; attribute vec4 skinIndex; attribute vec4 skinWeight; attribute float aRow; attribute vec2 aCloth; varying vec2 vCloth; varying vec3 vBind;\n' +
    'mat4 boneAt(float b) { int x = int(b) * 4, y = int(aRow); return mat4(texelFetch(uBones, ivec2(x, y), 0), texelFetch(uBones, ivec2(x + 1, y), 0), texelFetch(uBones, ivec2(x + 2, y), 0), texelFetch(uBones, ivec2(x + 3, y), 0)); }\n' +
    shader.vertexShader.replace('void main() {', 'void main() {\n  mat4 bend = boneAt(skinIndex.x) * skinWeight.x + boneAt(skinIndex.y) * skinWeight.y; vCloth = aCloth; vBind = position;')
      .replace('#include <begin_vertex>', 'vec3 transformed = (bend * vec4(position, 1.0)).xyz;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mat3(bend) * normal + 1e-6);');
}
const NOISE = `uniform float uGore, uNight, uHot; varying vec2 vCloth; varying vec3 vBind;
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
const PAINT = `#include <color_fragment>
  { float k = floor(vCloth.x + 0.5); vec3 p = vBind + vCloth.y;
    float big = vn(p * 9.0), mid = vn(p * 27.0 + 3.0), small = vn(p * 90.0);
    vec3 blood = mix(vec3(0.05, 0.043, 0.035), vec3(0.042, 0.0035, 0.002), uGore);
    float fbm = 0.55 * vn(p * 13.0 + 31.0) + 0.3 * vn(p * 37.0 + 7.0) + 0.15 * small;
    if (k == 7.0) { // rotting skin: bruises, mould, veins, sores
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), 0.35) * (0.4 + 0.55 * mid + 0.3 * (small - 0.5));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.36, 0.55), smoothstep(0.55, 0.75, big));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.07, 0.025), smoothstep(0.66, 0.8, vn(p * 15.0 + 11.0)) * 0.8);
      diffuseColor.rgb *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.06, abs(vn(p * 34.0 + 5.0) - 0.5))) * step(0.42, big);
      diffuseColor.rgb = mix(diffuseColor.rgb, blood, smoothstep(0.6, 0.68, fbm));
    }
    if (k == 4.0) { // filthy cloth, soaked in places
      diffuseColor.rgb *= 0.55 + 0.6 * big + 0.3 * (small - 0.5) + 0.25 * (vn(p * vec3(20.0, 70.0, 20.0)) - 0.5);
      diffuseColor.rgb *= 0.75;
      diffuseColor.rgb = mix(diffuseColor.rgb, blood, smoothstep(0.5, 0.66, vn(p * 6.0 + 17.0) * 0.7 + fbm * 0.3));
      float hole = vn(p * vec3(19.0, 11.0, 19.0) + 41.0) + 0.25 * (vn(p * 70.0) - 0.5);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.05, 0.032) * (0.5 + mid), smoothstep(0.76, 0.78, hole));
      diffuseColor.rgb *= 1.0 - 0.6 * smoothstep(0.72, 0.76, hole) * (1.0 - smoothstep(0.76, 0.78, hole));
    }
    if (k == 8.0) { // raw meat: fibres and a wet shine
      float fibre = vn(p * vec3(160.0, 28.0, 160.0));
      diffuseColor.rgb *= 0.5 + 0.7 * mid + 0.5 * (fibre - 0.5);
      diffuseColor.rgb += vec3(0.16, 0.07, 0.06) * smoothstep(0.74, 0.86, vn(p * 75.0 + 9.0));
      diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.1, 0.12, 0.05))) * vec3(1.0, 0.95, 0.85), diffuseColor.rgb, uGore);
    }
    if (k == 11.0) diffuseColor.rgb = mix(diffuseColor.rgb * (0.6 + 0.55 * mid), blood * 1.6, smoothstep(0.55, 0.72, vn(p * 40.0)) * 0.8);
    if (k == 12.0) diffuseColor.rgb = mix(diffuseColor.rgb * (0.75 + 0.5 * mid), blood, smoothstep(0.62, 0.72, big));
    if (k == 10.0) { diffuseColor.rgb *= 0.35 + 1.1 * vn(p * 55.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.02, 0.01), smoothstep(0.55, 0.75, mid)); }
  }`;
const LAST = `#include <dithering_fragment>
  { float k = floor(vCloth.x + 0.5);
    if (k == 9.0) gl_FragColor = vec4(mix(vColor.rgb * vec3(0.55, 0.55, 0.5), vec3(1.0, 0.24, 0.08) * 1.6, uNight), 1.0); // eyes
    if (k == 10.0) gl_FragColor.rgb += diffuseColor.rgb * (0.15 + 1.4 * uNight);
    if (uHot > 0.5) gl_FragColor = vec4(vec3(min(1.0, vColor.g * 6.0)), 1.0); }`;

// ---------- how they move: the angle of every bone, from what the creature is doing ----------
const rot = Array.from({ length: BONES }, () => new THREE.Euler());
const set = (b, x = 0, y = 0, z = 0) => rot[b].set(x, y, z);
// z: { kind, K, yaw, s: { pos }, phase, v, reach, wind (1 to 0), style, flinch, dead, fall, crawl, seed }. Returns how the hips sit.
function pose(z) {
  const ph = z.phase, s = sin(ph), c = cos(ph), moving = min(1, (z.v ?? 0) / 0.6), reach = z.reach ?? 0, seed = z.seed ?? 0, low = z.crawl || z.kind === 'crawler' || z.kind === 'half';
  const twitch = sin(ph * 0.7 + seed * 7) > 0.93 ? sin(ph * 23) * 0.22 : 0;
  let y = 0.95, pitch = 0, roll = 0, fwd = 0;
  const w = z.wind > 0 ? 1 - z.wind : 0, up = smooth(0, 0.55, w), hit = smooth(0.6, 0.85, w); // an attack: draw back, then strike
  if (low) {
    y = 0.2 + 0.03 * abs(s) + (z.kind === 'crawler' && !z.crawl ? 0.1 : 0); pitch = 1.42; roll = 0.12 * s; fwd = -0.1;
    set(CHEST, -0.22 + 0.06 * c, 0.2 * s, 0); set(HEAD, -1.05, -0.15 * s + twitch, 0.2 * sin(seed)); set(JAW, 0.4 + 0.3 * abs(sin(ph * 1.7)));
    for (const [arm, fore, k] of [[LARM, LFORE, 1], [RARM, RFORE, -1]]) {
      const a = s * k; // one hand reaches while the other drags the body on
      set(arm, -2.35 - 0.5 * a * moving, 0, k * (0.42 - 0.15 * a)); set(fore, -0.35 - 0.7 * max(0, -c * k) * moving, 0, -k * 0.2);
    }
    set(LTHIGH, 0.15 * s, 0, 0.18); set(RTHIGH, -0.15 * s - (z.kind === 'crawler' ? 0.5 * max(0, s) : 0), 0, -0.2); set(LSHIN, 0.25 + 0.5 * max(0, c)); set(RSHIN, 0.25 + 0.5 * max(0, -c));
    if (w) { y += 0.12 * up; pitch -= 0.55 * up - 0.25 * hit; set(RARM, lerp(-2.3, -3.5, up) + 2.1 * hit, 0, -0.3 + 0.4 * hit); set(LARM, lerp(-2.3, -3.2, up) + 1.9 * hit, 0, 0.3 - 0.4 * hit); set(JAW, 0.9 * up); }
  } else if (z.kind === 'runner') {
    const g = moving;
    y += 0.06 * abs(c) * g - 0.05; fwd = 0.02;
    set(CHEST, 0.55 * g + 0.1, 0.3 * s * g, 0.06 * c); set(HEAD, -0.55 * g, twitch, 0.2 * sin(ph * 0.5 + seed)); set(JAW, 0.55 + 0.25 * sin(ph * 2));
    set(LTHIGH, -1.05 * s * g - 0.1); set(LSHIN, max(0.15, 1.7 * c) * g); set(RTHIGH, 1.05 * s * g - 0.1); set(RSHIN, max(0.15, -1.7 * c) * g);
    set(LARM, lerp(1.3 * s - 0.2, -1.5 + 0.2 * s, reach), 0, 0.3); set(LFORE, lerp(-1.3, -0.35, reach)); set(RARM, lerp(-1.3 * s - 0.2, -1.5 - 0.2 * s, reach), 0, -0.3); set(RFORE, lerp(-1.3, -0.35, reach));
  } else if (z.kind === 'brute' || z.kind === 'giant') {
    y += 0.04 * abs(c) - 0.06; roll = 0.11 * s * moving;
    set(CHEST, 0.3 + 0.05 * c, 0.16 * s, 0); set(HEAD, -0.2 + twitch, 0.15 * sin(ph * 0.3), 0.1); set(JAW, 0.35 + 0.2 * abs(s));
    set(LTHIGH, -0.5 * s * moving - 0.12, 0, 0.12); set(LSHIN, 0.25 + 0.7 * max(0, c) * moving); set(RTHIGH, 0.5 * s * moving - 0.12, 0, -0.12); set(RSHIN, 0.25 + 0.7 * max(0, -c) * moving);
    set(LARM, -0.25 + 0.35 * s - 0.7 * reach, 0, 0.42); set(LFORE, -0.6); set(RARM, -0.25 - 0.35 * s - 0.7 * reach, 0, -0.42); set(RFORE, -0.6);
  } else {
    // the shamble: one good leg, one that is dragged, and a head too heavy to hold up
    const lame = seed % 2 ? 1 : -1, g = moving;
    y += 0.035 * s * g * lame - 0.07 - 0.02 * abs(c) * g; roll = 0.1 * s * g * lame;
    set(CHEST, 0.55 + 0.09 * sin(ph * 2) * g, 0.14 * s, 0.12 * sin(ph + 1) * lame); set(HEAD, -0.42 + 0.12 * sin(ph * 0.6 + seed), 0.25 * sin(ph * 0.33 + seed) + twitch, 0.32 * lame + 0.08 * s); set(JAW, 0.36 + 0.2 * max(0, sin(ph * 0.8 + seed)) + 0.4 * reach);
    const good = [-0.55 * s * g - 0.3, 0.45 + 0.85 * max(0, c) * g], bad = [0.3 * s * g - 0.12, 0.3];
    const [l, r] = lame > 0 ? [good, bad] : [bad, good];
    set(LTHIGH, l[0], 0, 0.05); set(LSHIN, l[1]); set(RTHIGH, r[0], 0, lame > 0 ? -0.16 : -0.05); set(RSHIN, r[1]);
    set(LARM, lerp(seed % 3 ? -1.45 + 0.14 * s : -0.55 + 0.3 * s, -1.95 + 0.1 * s, reach), 0, 0.2); set(LFORE, lerp(-0.4, -0.25, reach), 0, -0.15);
    set(RARM, lerp(-0.6 - 0.3 * s, -1.8 - 0.1 * s, reach), 0, -0.22); set(RFORE, lerp(-0.3, -0.3, reach), 0, 0.15);
    if (z.kind === 'wielder') { set(RARM, -0.55 - 0.3 * s * g - 0.5 * reach, 0, -0.3); set(RFORE, -0.85); set(CHEST, 0.3 + 0.25 * g, 0.2 * s, 0); set(HEAD, -0.3, twitch, 0.15 * lame); }
    if (z.kind === 'spitter') { set(CHEST, 0.45 + 0.05 * sin(ph), 0.1 * s, 0); set(HEAD, -0.35, twitch, 0.18 * lame); set(JAW, 0.5 + 0.15 * sin(ph * 1.3)); set(LARM, -0.3 + 0.2 * s, 0, 0.45); set(RARM, -0.3 - 0.2 * s, 0, -0.45); }
  }
  if (w && !low) {
    if (z.style === 'overhead') { // both hands, or the tool, high and then down
      set(RARM, lerp(-0.6, -3.0, up) + 2.35 * hit, 0, -0.15); set(RFORE, lerp(-0.6, -1.1, up) + 0.9 * hit);
      if (z.kind !== 'wielder') { set(LARM, lerp(-0.6, -2.9, up) + 2.25 * hit, 0, 0.15); set(LFORE, lerp(-0.6, -0.9, up) + 0.7 * hit); }
      rot[CHEST].x += -0.45 * up + 0.95 * hit; set(JAW, 0.9);
    } else if (z.style === 'spit') { // rears back, then throws the head forward
      rot[CHEST].x += -0.6 * up + 1.0 * hit; set(HEAD, -0.85 * up + 0.7 * hit - 0.2); set(JAW, 0.25 + 0.95 * up); set(LARM, -0.2, 0, 0.9 * up); set(RARM, -0.2, 0, -0.9 * up);
    } else if (z.style === 'grab') {
      set(LARM, lerp(-0.9, -1.75, up), 0, lerp(0.75, -0.2, hit)); set(RARM, lerp(-0.9, -1.75, up), 0, lerp(-0.75, 0.2, hit)); set(LFORE, -0.2 - 0.8 * hit); set(RFORE, -0.2 - 0.8 * hit); rot[CHEST].x += 0.45 * hit; set(HEAD, -0.3 + 0.55 * hit, 0, 0.2); set(JAW, 0.95);
    } else { // a swipe across, one arm
      set(RARM, lerp(-0.6, -2.1, up) + 0.9 * hit, lerp(0, -0.9, up) + 1.9 * hit, -0.5); set(RFORE, -0.5); rot[CHEST].y += -0.6 * up + 1.3 * hit; rot[CHEST].x += 0.2 * hit; set(JAW, 0.8);
    }
    fwd += 0.14 * hit;
  }
  const f = z.flinch ?? 0;
  if (f > 0) { rot[CHEST].x -= f * 2.6; rot[HEAD].x -= f * 3; rot[CHEST].y += f * 2 * sin(seed * 5); fwd -= f * 0.4; }
  if (z.dead) {
    const k = min(1, z.dead * 1.7), e = k * k, how = z.fall ?? 0;
    if (!low) {
      if (how === 0) { pitch = -1.53 * e; y = lerp(y, 0.16, e); fwd -= 0.3 * e; } // over backwards
      else if (how === 1) { pitch = 1.5 * e; y = lerp(y, 0.18, e); fwd += 0.25 * e; } // on its face
      else { const knees = min(1, k * 2), tip = smooth(0.4, 1, k); y = lerp(y, 0.5, knees) - 0.36 * tip; pitch = 0.2 * knees; roll = 1.45 * tip * (seed % 2 ? 1 : -1); set(LSHIN, 1.9 * knees); set(RSHIN, 1.7 * knees); set(LTHIGH, -0.9 * knees); set(RTHIGH, -0.7 * knees); } // folds up
    } else { y = lerp(y, 0.14, e); roll *= 1 - e; }
    set(HEAD, lerp(rot[HEAD].x, how === 1 ? -0.5 : low ? -0.3 : 0.25, e), 0.5 * sin(seed * 3), 0.3 * cos(seed)); set(JAW, 0.7);
    if (how < 2 && !low) { set(LARM, lerp(rot[LARM].x, -0.3, e), 0, 0.9 * e); set(RARM, lerp(rot[RARM].x, how ? -2.6 : -0.5, e), 0, -0.8 * e); set(LFORE, -0.4); set(RFORE, -0.9); set(LTHIGH, -0.1, 0, 0.2); set(RTHIGH, how ? 0.1 : -0.7 * sin(k * PI), 0, -0.2); set(LSHIN, 0.2); set(RSHIN, how ? 0.7 : 0.3); set(CHEST, 0.1, 0, 0.15); }
    if (z.dead < 1.4 && !low) { const j = (1.4 - z.dead) * 0.12; rot[LSHIN].x += sin(z.dead * 31) * j; rot[RARM].x += sin(z.dead * 27) * j * 2; }
  }
  return { y, pitch, roll, fwd };
}

const world = Array.from({ length: BONES }, () => new THREE.Matrix4()), m = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new V(), size = new V(), UP = new V(0, 1, 0), e = new THREE.Euler();
// Where a creature's bones are now, into `world`. Also notes on it where its head, hips, hands and feet are.
function bones(z) {
  const P = pose(z), k = z.K.size, w = k * (z.K.wide ?? 1);
  const sink = z.dead > 5 ? (z.dead - 5) * 0.18 : 0;
  m.compose(at.set(z.s.pos.x, z.s.pos.y - sink * k, z.s.pos.z), q.setFromAxisAngle(UP, z.yaw), size.set(w, k, w));
  // the hips: where they are, then how the whole body is tipped about them
  world[0].makeRotationFromEuler(e.set(P.pitch + rot[0].x, rot[0].y, P.roll, 'YXZ')).setPosition(0, P.y, P.fwd).premultiply(m).multiply(m2.makeTranslation(-PIVOT[0].x, -PIVOT[0].y, -PIVOT[0].z));
  for (let b = 1; b < BONES; b++) {
    const p = PIVOT[b];
    world[b].copy(world[PARENT[b]]).multiply(m2.makeTranslation(p.x, p.y, p.z)).multiply(m3.makeRotationFromEuler(rot[b])).multiply(m2.makeTranslation(-p.x, -p.y, -p.z));
  }
  const J = z.joints ??= Object.fromEntries(['head', 'neck', 'chest', 'hips', 'lelbow', 'lhand', 'relbow', 'rhand', 'lknee', 'lfoot', 'rknee', 'rfoot'].map(n => [n, new V()]));
  J.head.set(0, 1.705, 0.02).applyMatrix4(world[HEAD]); J.neck.copy(PIVOT[HEAD]).applyMatrix4(world[CHEST]); J.chest.set(0, 1.34, 0).applyMatrix4(world[CHEST]); J.hips.set(0, 0.95, 0).applyMatrix4(world[PELVIS]);
  J.lelbow.copy(PIVOT[LFORE]).applyMatrix4(world[LARM]); J.relbow.copy(PIVOT[RFORE]).applyMatrix4(world[RARM]); J.lhand.set(0.23, 0.84, 0.02).applyMatrix4(world[LFORE]); J.rhand.set(-0.23, 0.84, 0.02).applyMatrix4(world[RFORE]);
  J.lknee.copy(PIVOT[LSHIN]).applyMatrix4(world[LTHIGH]); J.rknee.copy(PIVOT[RSHIN]).applyMatrix4(world[RTHIGH]); J.lfoot.set(0.11, 0.06, 0.03).applyMatrix4(world[LSHIN]); J.rfoot.set(-0.11, 0.06, 0.03).applyMatrix4(world[RSHIN]);
}
const m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4();

// ---------- drawing them ----------
const geos = new Map(); // shared by the match and the lobby, built when first needed
const geo = (kind, v, lod) => {
  const key = kind + v + ':' + lod;
  if (!geos.has(key)) geos.set(key, build(LOOKS[kind][v], lod));
  return geos.get(key);
};
export function makeUndead(scene, { low = false, shadows = true, room = 64 } = {}) {
  const data = new Float32Array(BONES * 16 * ROWS), tex = new THREE.DataTexture(data, BONES * 4, ROWS, THREE.RGBAFormat, THREE.FloatType);
  const U = { uBones: { value: tex }, uGore: { value: 1 }, uNight: { value: 0 }, uHot: { value: 0 } };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = s => {
    skinPatch(s, U); Object.assign(s.uniforms, U);
    s.fragmentShader = NOISE + s.fragmentShader.replace('#include <color_fragment>', PAINT).replace('#include <dithering_fragment>', LAST);
  };
  mat.customProgramCacheKey = () => 'undead';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = s => skinPatch(s, U); depth.customProgramCacheKey = () => 'undead-depth';
  // eye beams, brightest at the eye and gone at the far end (they add light, so black is nothing)
  const beam = x => {
    const g = new THREE.ConeGeometry(0.2, 2.6, 7, 1, true).translate(0, -1.3, 0).rotateX(-PI / 2 + 0.07).translate(x, 1.721, 0.085).toNonIndexed(), p = g.attributes.position, c = [];
    for (let i = 0; i < p.count; i++) { const k = p.getZ(i) < 0.6 ? 1 : 0; c.push(k, k * 0.22, k * 0.06); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    return g;
  };
  const two = [beam(-0.03), beam(0.03)], beamGeo = new THREE.BufferGeometry();
  for (const k of ['position', 'color']) beamGeo.setAttribute(k, new THREE.Float32BufferAttribute(two.flatMap(g => [...g.attributes[k].array]), 3));
  const shine = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
  const beams = new THREE.InstancedMesh(beamGeo, shine, room); beams.count = 0; beams.frustumCulled = false; scene.add(beams);
  const meshes = new Map(), col = new THREE.Color();
  function mesh(kind, v, lod) {
    const key = kind + v + ':' + lod;
    let o = meshes.get(key);
    if (!o) {
      const g = new THREE.BufferGeometry(), src = geo(kind, v, lod); // the same numbers, with a row list of its own
      for (const n in src.attributes) g.setAttribute(n, src.attributes[n]);
      g.setIndex(src.index);
      const row = new THREE.InstancedBufferAttribute(new Float32Array(room), 1); row.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aRow', row);
      o = new THREE.InstancedMesh(g, mat, room);
      for (let i = 0; i < room; i++) { o.setMatrixAt(i, m3.identity()); o.setColorAt(i, col.setRGB(1, 1, 1)); }
      o.count = 0; o.frustumCulled = false; o.customDepthMaterial = depth; o.castShadow = shadows && lod < 2; o.userData.row = row;
      meshes.set(key, o); scene.add(o);
    }
    return o;
  }
  const near = low ? [0, 14] : [10, 30];
  return {
    meshes: () => [...meshes.values(), beams],
    // list: creatures and loose limbs. eye: where you look from. o: { night 0..1, hot, gore, dim }
    draw(list, eye, o) {
      for (const x of meshes.values()) x.count = 0;
      U.uGore.value = o.gore ? 1 : 0; U.uNight.value = o.night; U.uHot.value = o.hot ? 1 : 0;
      shine.opacity = 0.055 * o.night * (o.dim ?? 1); beams.visible = o.night > 0.1;
      let row = 0, lit = 0, close = 0;
      for (const z of list) {
        if (row >= ROWS) break;
        const d = z.s.pos.distanceTo(eye), lod = d < near[0] && close < 8 ? (close++, 0) : d < near[1] ? 1 : 2;
        const x = mesh(z.look ?? z.kind, z.v0 ?? 0, lod);
        if (x.count >= room) continue;
        if (z.gib !== undefined) { // a part that came off: only its own bones, turning as it flies
          const p = PIVOT[z.gib];
          m.compose(at.copy(z.s.pos), q.setFromEuler(e.set(z.spin.x, z.spin.y, z.spin.z)), size.setScalar(z.K.size));
          for (let b = 0; b < BONES; b++) {
            let own = false; for (let a = b; a >= 0; a = PARENT[a]) if (a === z.gib) own = true;
            world[b].copy(m);
            if (own) world[b].multiply(m2.makeTranslation(-p.x, -p.y, -p.z)); else world[b].multiply(m2.makeScale(0, 0, 0));
          }
        } else {
          bones(z);
          if (z.lost) for (let b = 1; b < BONES; b++) if (z.lost >> b & 1 || z.lost >> PARENT[b] & 1) { // folded away into its joint
            const p = PIVOT[b];
            z.lost |= 1 << b;
            at.copy(p).applyMatrix4(world[PARENT[b]]);
            world[b].makeScale(0, 0, 0).setPosition(at);
          }
          if (o.night > 0.1 && !z.dead && !(z.lost >> HEAD & 1) && lit < room) beams.setMatrixAt(lit++, world[HEAD]);
        }
        for (let b = 0; b < BONES; b++) data.set(world[b].elements, row * BONES * 16 + b * 16);
        x.userData.row.array[x.count] = row;
        x.setColorAt(x.count, col.setScalar(z.flash > 0 ? 2.2 : o.hot && z.dead ? 0.06 : 1));
        x.count++; row++;
      }
      beams.count = lit; beams.instanceMatrix.needsUpdate = true;
      tex.needsUpdate = true;
      for (const x of meshes.values()) if (x.count) { x.userData.row.needsUpdate = true; x.instanceColor.needsUpdate = true; }
    },
    pose: bones,
    warm() { for (const [kind, a] of Object.entries(LOOKS)) a.forEach((_, v) => { for (let lod = low ? 1 : 0; lod < 3; lod++) mesh(kind, v, lod); }); }, // built before the first round, not in it
    dispose() {
      for (const x of meshes.values()) { scene.remove(x); x.geometry.dispose(); x.dispose(); }
      scene.remove(beams); beams.dispose(); beamGeo.dispose(); shine.dispose(); mat.dispose(); depth.dispose(); tex.dispose();
    },
  };
}

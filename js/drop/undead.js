// What the dead look like and how they move. One draw call for each look: the bones of everyone lie in a
// texture and the graphics card bends the bodies, so a limb that is shot away is only a bone folded to nothing.
import * as THREE from '../../vendor/three.js';
import { builder, person, profile, head, hand, boots } from './body.js';

const V = THREE.Vector3, { sin, cos, PI, abs, max, min, exp, sign } = Math;
const clamp = (x, a, b) => min(b, max(a, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bump = (x, y, cx, cy, rx, ry) => exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
const rand = seed => { let s = (Math.imul(seed + 1, 2654435761) >>> 0) % 2147483647 || 1; return () => (s = s * 16807 % 2147483647) / 2147483647; };
const hash = (x, y, z) => { const v = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
const pow = (x, e) => sign(x) * abs(x) ** e;

// bones: pelvis, chest, head, jaw, left arm and forearm, right arm and forearm, left thigh and shin, right thigh and shin
export const PELVIS = 0, CHEST = 1, HEAD = 2, JAW = 3, LARM = 4, LFORE = 5, RARM = 6, RFORE = 7, LTHIGH = 8, LSHIN = 9, RTHIGH = 10, RSHIN = 11, BONES = 12;
const PARENT = [-1, 0, 1, 2, 1, 4, 1, 6, 0, 8, 0, 10];
const PIVOT = [[0, 0.95, 0], [0, 1.1, 0], [0, 1.57, -0.005], [0, 1.722, 0.01], [0.2, 1.49, 0], [0.2, 1.22, 0], [-0.2, 1.49, 0], [-0.2, 1.22, 0], [0.1, 0.93, 0], [0.102, 0.5, 0], [-0.1, 0.93, 0], [-0.102, 0.5, 0]].map(p => new V(...p));

// kinds of surface, read by the shader
const CLOTH = 4, SKIN = 7, FLESH = 8, EYE = 9, SAC = 10, BONE = 11, METAL = 12, HAIR = 13;
const BONEC = 0xc9bd96, DARK = 0x14100e, RED = 0x2a0706, MEAT = 0x4c100c, NAIL = 0x2a221a, PUPIL = 0x1a0503, TOOTH = 0xbfa66c, LOWER = 0xae945c;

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

// ---------- building a body: a person (body.js), dressed, then spoiled ----------
// the soldiers' bones in ours: hips, spine and chest, neck and head, arms with their hands, legs with their feet
const MAP = [0, 0, 1, 1, 2, 2, 4, 5, 5, 6, 7, 7, 8, 9, 9, 10, 11, 11];
const noise = (x, y, z) => { // smooth, 0 to 1
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - ix), v = f(y - iy), w = f(z - iz);
  const h = (a, b, c) => hash(ix + a, iy + b, iz + c);
  return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w);
};
const col = new THREE.Color();
const same = (c, i, hex) => { col.set(hex); return abs(c[i] - col.r) < 0.012 && abs(c[i + 1] - col.g) < 0.012 && abs(c[i + 2] - col.b) < 0.012; };
const Y = (lod, a, b, c) => [a, b, c][lod];
const steps = (top, bottom, n) => [...Array(n + 1)].map((_, i) => top + (bottom - top) * i / n);

export function build(kind, variant, lod) {
  const L = LOOKS[kind][variant], M = builder(lod), { grid, blob, sweep, done } = M, r = rand(L.seed), hi = !lod, far = lod > 1;
  const P = { ...person(L.seed * 31), female: !!L.female, build: 'medium', face: 'clean', gloves: 'none', paint: false, scar: true, brow: 1.4, cheek: 2.2, chin: 1.1, lips: 0.6, eyes: 0.031, headW: 0.95 + r() * 0.08, jaw: 0.9 + r() * 0.16, noseW: 1.25 + r() * 0.3, noseL: 0.3 + r() * 0.35, hair: 'bald', boots: ['combat', 'leather', 'trail', 'mountain'][r() * 4 | 0], hairCol: L.hairCol ?? 0x1a1612 };
  const thick = (L.thick ?? 1) * (L.thin ?? 1), wide = L.wide ?? 1, limb = (L.thick ?? 1) ** 0.75 * (L.thin ?? 1), F = P.female;
  const look = { skin: L.skin, shirt: L.shirt, pants: L.pants, vest: L.shirt, pouch: L.pants, belt: 0x241c14, pack: L.shirt, pad: 0x222222 };
  const skin = [L.skin, SKIN], meat = [MEAT, FLESH], deep = [RED, FLESH], bone = [BONEC, BONE], W = b => [b, b, 0];
  const n = Y(lod, 40, 20, 9);

  // ----- wounds: where each is, on the standing body
  const wounds = {
    ribs: [[0.11, 1.33, 0.09, 0.075, 0.1, 0.11]], guts: [[-0.02, 1.11, 0.09, 0.1, 0.085, 0.09]], back: [[0.03, 1.33, -0.1, 0.09, 0.15, 0.09]], face: [[0.046, 1.715, 0.075, 0.03, 0.04, 0.045]],
  }[L.wound] ?? [];
  for (let i = 0; i < (far ? 0 : 3); i++) { // and bites wherever they fell
    const s = r() < 0.5 ? 1 : -1;
    wounds.push(r() < 0.5 ? [s * 0.2, 1.05 + r() * 0.4, (r() - 0.5) * 0.08, 0.05, 0.05, 0.06] : [s * 0.1, 0.35 + r() * 0.45, 0.05, 0.05, 0.06, 0.05]);
  }
  const hurt = (x, y, z) => { let w = -9; for (const [cx, cy, cz, rx, ry, rz] of wounds) { const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2; w = max(w, 1 - d + (noise(x * 60, y * 60, z * 60) - 0.5) * 0.9); } return w; };

  // ----- trunk, neck, arms and legs, with the same proportions as the living
  const trunkRows = [[1.625, 0.058, 0.056, -0.008, 1], [1.598, 0.082, 0.07, -0.014, 1], [1.562, 0.14, 0.086, -0.016, 0.85], [1.522, 0.176, 0.098, -0.012, 0.75], [1.47, 0.182, 0.112, -0.004, 0.72], [1.4, 0.167, 0.118, 0.006, 0.75], [1.33, 0.158, 0.113, 0.008, 0.8], [1.25, 0.143, 0.102, 0.006, 0.85],
    [1.17, 0.126, 0.086, 0.005, 0.85], [1.09, 0.128, 0.088, 0.004, 0.85], [1.02, 0.15, 0.104, 0, 0.82], [0.96, 0.162, 0.113, -0.004, 0.82], [0.9, 0.157, 0.111, -0.006, 0.85], [0.855, 0.125, 0.092, -0.003, 0.9], [0.825, 0.055, 0.05, 0, 1]];
  const trunkW = y => y > 1.36 ? [3, 3, 0] : y > 1.2 ? [2, 3, smooth(1.2, 1.36, y)] : y > 1.0 ? [1, 2, smooth(1.02, 1.18, y)] : [1, 1, 0];
  const body = (t, y, d = 0) => {
    const [, rx, rz, cz, sq] = profile(trunkRows, y), c = cos(t), belly = bump(y, 0, 1.1, 0, 0.12, 1) * max(0, c);
    const gut = (L.thick ?? 1) > 1.3 ? belly * 0.09 : -belly * 0.018; // bloated, or wasted
    const ribs = (L.thick ?? 1) < 1.2 ? sin(y * 130) * 0.0045 * bump(y, 0, 1.28, 0, 0.09, 1) * min(1, abs(sin(t)) * 2) : 0;
    let z = rz * thick * pow(c, sq) + gut + max(0, c) * (F ? 0.03 * bump(abs(sin(t)), y, 0.42, 1.375, 0.3, 0.045) : 0);
    const x = rx * wide * pow(sin(t), sq), l = Math.hypot(x, z) || 1, k = d + ribs - (y < 1.5 ? 0.004 : 0);
    return [x + x / l * k, y, cz + z + z / l * k];
  };
  const trunkYs = Y(lod, steps(1.625, 0.825, 54), [1.625, 1.6, 1.562, 1.52, 1.47, 1.42, 1.37, 1.31, 1.25, 1.19, 1.12, 1.05, 0.98, 0.91, 0.86, 0.825], [1.625, 1.562, 1.47, 1.33, 1.17, 1.02, 0.9, 0.825]);
  const nk = F ? 0.82 : 0.92;
  const arms = [0, 1].map(s => {
    const k = s ? -1 : 1, b = s ? 9 : 6, x = 0.2 * k, a = (F ? 0.84 : 0.97) * limb * (L.huge && !s ? 1.75 : 1);
    const rows = [[1.565, 0.12, 0.018, 0.02, -0.01], [1.55, 0.165, 0.044, 0.05, -0.008], [1.515, 0.196, 0.055, 0.06, -0.006], [1.46, 0.206, 0.052, 0.055, -0.002], [1.4, 0.203, 0.043, 0.048, 0.002], [1.33, 0.202, 0.041, 0.046, 0.004], [1.26, 0.2, 0.033, 0.035, 0], [1.22, 0.2, 0.035, 0.038, -0.006], [1.17, 0.2, 0.042, 0.043, 0.001], [1.11, 0.2, 0.038, 0.037, 0.003], [1.04, 0.2, 0.028, 0.027, 0.001], [0.98, 0.2, 0.023, 0.019, 0], [0.945, 0.2, 0.027, 0.02, 0], [0.925, 0.2, 0.012, 0.01, 0]]
      .map(q => [q[0], q[1] * k * (wide > 1.2 ? wide * 0.92 : 1), q[2] * a, q[3] * a, q[4]]);
    const w = y => y > 1.55 ? [3, b, 0.45] : y > 1.515 ? [3, b, 0.75] : y > 1.29 ? [b, b, 0] : y > 1.15 ? [b, b + 1, smooth(1.29, 1.15, y)] : y > 0.99 ? [b + 1, b + 1, 0] : [b + 1, b + 2, smooth(0.985, 0.93, y) * 0.6];
    const at = (t, y, d = 0) => { const [, cx, rx, rz, cz] = profile(rows, y); return [cx + (rx + d) * sin(t), y, cz + (rz + d) * cos(t)]; };
    return { s, k, b, x, w, at, a, bare: L.bone === s };
  });
  const armYs = Y(lod, steps(1.565, 0.925, 36), [1.565, 1.55, 1.515, 1.44, 1.36, 1.28, 1.23, 1.19, 1.12, 1.04, 0.98, 0.945, 0.925], [1.565, 1.515, 1.4, 1.22, 1.11, 0.98, 0.925]);
  const legs = [0, 1].map(s => {
    const k = s ? -1 : 1, l = s ? 15 : 12, fat = 1.05 * lerp(1, limb, 0.8), out = wide > 1.2 ? 1.25 : 1;
    const rows = [[1.0, 0.082, 0.066, 0.092, -0.004], [0.93, 0.094, 0.082, 0.096, -0.004], [0.86, 0.098, 0.082, 0.092, 0], [0.75, 0.1, 0.069, 0.078, 0.008], [0.64, 0.101, 0.055, 0.061, 0.008], [0.55, 0.102, 0.048, 0.055, 0.012], [0.5, 0.102, 0.05, 0.056, 0.004], [0.43, 0.101, 0.05, 0.058, -0.012],
      [0.36, 0.1, 0.046, 0.054, -0.009], [0.3, 0.1, 0.039, 0.043, -0.003], [0.2, 0.1, 0.031, 0.034, -0.004], [0.1, 0.1, 0.034, 0.038, -0.004], [0.06, 0.1, 0.03, 0.034, -0.004]];
    const w = y => y > 0.93 ? [1, l, smooth(1.02, 0.9, y)] : y > 0.58 ? [l, l, 0] : y > 0.43 ? [l, l + 1, smooth(0.58, 0.43, y)] : [l + 1, l + 1, 0];
    const at = (t, y, d = 0) => { const [, cx, rx, rz, cz] = profile(rows, y); return [cx * k * out + (rx * fat + d) * sin(t), y, cz + (rz * fat + d) * cos(t)]; };
    return { s, k, l, w, at, x: 0.1 * k * out, fat };
  });
  const legYs = Y(lod, steps(1.0, 0.06, 42), [1.0, 0.95, 0.88, 0.79, 0.68, 0.57, 0.5, 0.43, 0.34, 0.26, 0.16, 0.06], [1.0, 0.9, 0.75, 0.5, 0.3, 0.06]);
  const sheet = (ys, nu, at, w, paint) => grid(nu, ys.length - 1, (u, v) => at(u * PI * 2, ys[Math.round(v * (ys.length - 1))]), p => w(p[1]), paint);

  // the flesh underneath
  sheet(trunkYs, n, (t, y) => body(t, y), trunkW, skin);
  sweep([[0, 1.545, -0.012], [0, 1.6, -0.006], [0, 1.65, 0], [0, 1.705, 0.008]], [[0.075 * nk, 0.066 * nk], [0.058 * nk, 0.056 * nk], [0.05 * nk, 0.052 * nk], [0.047 * nk, 0.05 * nk]], p => p[1] < 1.58 ? [3, 4, 0.4] : p[1] < 1.62 ? [4, 3, 0.2] : p[1] < 1.67 ? [4, 4, 0] : [4, 5, 0.6], skin, { n: Y(lod, 16, 9, 6), round: 0.1 });
  if (!far) for (const x of [-1, 1]) sweep([body(0.1 * x, 1.53, 0.002), body(0.5 * x, 1.525, 0.003), body(0.95 * x, 1.52, 0.001)], [0.009, 0.008], [3, 3, 0], skin, { n: 6 }); // collar bones
  for (const A of arms) {
    sheet(armYs, Y(lod, 20, 11, 6), (t, y) => y < 1.17 && y > 0.99 && A.bare ? A.at(t, y, -0.012) : A.at(t, y), A.w, A.bare ? ([, y]) => y < 1.17 && y > 0.99 ? deep : skin : skin);
    if (A.bare) for (const d of [0.011, -0.011]) sweep([[A.x * 1.0 + d, 1.175, 0.008], [A.x + d, 1.09, 0.022], [A.x + d * 0.6, 0.985, 0.008]], [0.0085, 0.0075], A.w(1.08), bone, { n: 5 });
    hand(M, P, look, lod, A.s);
  }
  if (!L.legless) for (const G of legs) sheet(legYs, Y(lod, 22, 12, 7), (t, y) => G.at(t, y), G.w, skin);

  // ----- clothes over it: really torn, with holes you see the flesh through and hems hanging in points
  const rags = (x, y, z, open) => noise(x * 17 + L.seed, y * 11, z * 17) * 0.75 + noise(x * 55, y * 40, z * 55) * 0.25 > 1 - open;
  const cloth = (hex, open, cut) => p => {
    const [x, y, z] = p;
    if (hurt(x, y, z) > -0.25 || rags(x, y, z, open) || cut?.(x, y, z)) return null;
    const near = hurt(x, y, z) > -0.7 || rags(x, y, z, open + 0.045);
    return [hex, CLOTH, near ? 0.45 : 0.85 + 0.3 * noise(x * 9, y * 9, z * 9)];
  };
  const jag = (x, z, size) => (noise(Math.atan2(z, x) * 7 + L.seed, 0, 0) - 0.5) * size + (noise(Math.atan2(z, x) * 23, 3, 0) - 0.5) * size * 0.6;
  const open = 0.17 + r() * 0.1, fold = (t, y) => 0.004 * sin(t * 7 + y * 60 + L.seed) * bump(y, 0, 1.12, 0, 0.09, 1) + 0.0025 * sin(t * 11 - y * 90);
  if (!L.topless) sheet(trunkYs, Y(lod, 52, 24, 10), (t, y) => body(t, y, 0.02 + fold(t, y) * 2 + (y < 1.05 ? 0.012 : 0)), trunkW, cloth(L.shirt, open, (x, y, z) => y < 0.99 + jag(x, z, 0.13) || y > 1.555 - (z > 0.03 ? 0.05 : 0)));
  const sleeveless = r() * 2 | 0;
  for (const A of arms) {
    if (L.topless || (L.sacs && A.s) || A.bare) continue;
    const end = A.s === sleeveless ? 1.36 + r() * 0.08 : r() < 0.5 ? 1.2 + r() * 0.1 : 0.99;
    sheet(armYs, Y(lod, 26, 12, 7), (t, y) => A.at(t, y, 0.013 + 0.005 * sin(t * 5 + y * 85)), A.w, cloth(L.shirt, open * 0.9, (x, y, z) => y < end + jag(x - A.x, z, 0.09)));
  }
  if (!L.legless) for (const G of legs) {
    const end = 0.13 + r() * (r() < 0.3 ? 0.4 : 0.08);
    sheet(legYs, Y(lod, 30, 14, 8), (t, y) => G.at(t, y, 0.017 + (hi ? 0.004 * sin(t * 5 + y * 75) * bump(y, 0, 0.5, 0, 0.12, 1) + 0.003 * sin(y * 120 + t * 3) * bump(y, 0, 0.2, 0, 0.08, 1) : 0)), G.w, cloth(L.pants, open * 0.8, (x, y, z) => y > 0.985 || y < end + jag(x - G.x, z, 0.1)));
    if (r() < 0.62) boots(M, P, look, lod, G.s);
    else { // bare and black with dirt
      blob([G.x * 1.02, 0.035, 0.035], 0.042, 0.033, 0.1, W(G.l + 2), [L.skin, SKIN, 0.6], { nu: 12, nv: 8 });
      if (!far) for (let i = 0; i < 5; i++) blob([G.x + (i - 2) * 0.0175, 0.018, 0.128 - abs(i - 2) * 0.006], 0.0095, 0.009, 0.022, W(G.l + 2), [L.skin, SKIN, 0.55], { nu: 7, nv: 5 });
    }
  }
  if (!L.legless) sheet(steps(1.01, 0.825, Y(lod, 10, 5, 2)), Y(lod, 40, 20, 9), (t, y) => body(t, y, 0.017), trunkW, [L.pants, CLOTH, 0.9]); // the seat of the trousers
  if (!L.topless && !L.legless) sheet([1.035, 1.02, 0.99, 0.975], Y(lod, 40, 18, 9), (t, y) => body(t, y, 0.026), trunkW, [0x241a12, CLOTH]); // a belt
  if (L.apron) grid(Y(lod, 20, 10, 4), Y(lod, 22, 10, 4), (u, v) => { const t = (u - 0.5) * 2.1, y = lerp(1.34, 0.56, v), p = body(t, max(0.93, y), 0.032); return [p[0] * (1 + v * 0.2), y + jag(u * 3, 1, v > 0.93 ? 0.14 : 0), y < 0.93 ? p[2] + 0.02 + sin(u * 17) * 0.008 : p[2]]; }, p => trunkW(p[1]), ([x, y, z]) => rags(x, y, z, 0.1) ? null : [0x5c5340, CLOTH], false);

  // ----- stumps, inside the joints until the limb is gone
  blob([0, 1.552, -0.006], 0.038, 0.012, 0.038, [3, 3, 0], meat); blob([0, 1.565, -0.02], 0.013, 0.013, 0.013, [3, 3, 0], bone, { nu: 7, nv: 5 });
  for (const A of arms) { blob([A.x * 0.93, 1.45, 0], 0.028 * A.a, 0.028 * A.a, 0.028 * A.a, [3, 3, 0], meat, { nu: 9, nv: 6 }); blob([A.x, 1.222, -0.006], 0.016 * A.a, 0.014, 0.017 * A.a, W(A.b), meat, { nu: 8, nv: 5 }); }
  for (const G of legs) { blob([G.x, 0.89, 0], 0.035, 0.016, 0.035, [1, 1, 0], meat, { nu: 9, nv: 5 }); if (!L.legless) blob([G.x * 1.02, 0.505, 0.005], 0.02 * G.fat, 0.013, 0.022 * G.fat, W(G.l), meat, { nu: 8, nv: 5 }); }

  // ----- what the wounds show
  if (L.wound === 'ribs' && !far) for (let i = 0; i < 6; i++) { const y = 1.4 - i * 0.03; sweep([0.05, 0.35, 0.65, 0.95, 1.25].map(t => body(t, y - (t - 0.65) ** 2 * 0.022, -0.012 - 0.012 * abs(t - 0.65))), [0.0055, 0.0055], [3, 3, 0], bone, { n: Y(lod, 7, 4, 3) }); }
  if (L.wound === 'guts') for (let k = 0; k < Y(lod, 4, 2, 1); k++) {
    const x0 = -0.075 + k * 0.045, len = 0.16 + r() * 0.32;
    sweep([...Array(Y(lod, 16, 8, 5))].map((_, i, a) => { const f = i / (a.length - 1); return [x0 + sin(f * 11 + k * 2) * 0.035, 1.14 - f * len + sin(f * 17 + k) * 0.014, 0.062 * thick + sin(f * PI) * 0.062 + cos(f * 13 + k) * 0.014]; }),
      [0.015, 0.015], p => trunkW(p[1]), [k % 2 ? 0x5e2a28 : 0x46100e, FLESH], { n: Y(lod, 9, 5, 4) });
  }
  if (L.spine || L.wound === 'back') for (let i = 0; i < Y(lod, 11, 6, 3); i++) {
    const y = 1.51 - i * Y(lod, 0.047, 0.08, 0.17), p = body(PI, y, 0.006);
    blob(p, 0.017, 0.013, 0.022, trunkW(y), bone, { nu: 9, nv: 6 });
    if (L.spine && lod < 2 && i % 2 === 0) sweep([p, [0, y + 0.035, p[2] - (L.huge ? 0.15 : 0.085)]], [[0.012, 0.012], [0.001, 0.001]], trunkW(y), bone, { n: 6, round: 0 });
  }
  for (let i = 0; i < (L.growths ?? 0); i++) {
    const t = r() * PI * 2, y = 1.02 + r() * 0.55, size = 0.025 + r() * 0.05, p = body(t, min(y, 1.52), 0.01);
    for (let j = 0; j < Y(lod, 4, 2, 1); j++) { const s = size * (j ? 0.45 + r() * 0.3 : 1), o = () => (r() - 0.5) * size * (j ? 1.6 : 0); blob([p[0] + o(), p[1] + o(), p[2] + o()], s, s * (0.7 + r() * 0.6), s, trunkW(y), r() < 0.3 ? meat : skin, { nu: 10, nv: 7 }); }
  }
  if (L.stitches && !far) { const line = [...Array(9)].map((_, i) => body(-0.75 + i * 0.09, 1.45 - i * 0.04, 0.016)); sweep(line, [0.004, 0.004], [3, 3, 0], [DARK, METAL], { n: 4 }); for (const p of line) sweep([[p[0] - 0.016, p[1] - 0.014, p[2] + 0.003], [p[0] + 0.016, p[1] + 0.014, p[2] + 0.003]], [0.0026, 0.0026], trunkW(p[1]), [DARK, METAL], { n: 3 }); }
  if (L.legless) {
    blob([0, 0.86, 0], 0.125, 0.045, 0.085, [1, 1, 0], meat);
    sweep([[0, 0.92, -0.03], [0.02, 0.76, -0.03], [-0.01, 0.6, -0.02]], [0.017, 0.012], [1, 1, 0], bone);
    for (let i = 0; i < Y(lod, 8, 5, 2); i++) { const a = i * 2.4, len = 0.2 + r() * 0.42; sweep([...Array(Y(lod, 10, 6, 3))].map((_, j, l) => { const f = j / (l.length - 1); return [cos(a) * 0.072 * (1 - f * 0.4) + sin(f * 9 + i) * 0.03, 0.88 - f * len, sin(a) * 0.052 + cos(f * 7 + i) * 0.028]; }), [0.017 - (i % 3) * 0.004, 0.007], [1, 1, 0], [i % 3 ? MEAT : 0x5e2a28, FLESH], { n: Y(lod, 7, 5, 3) }); }
  }

  // ----- the head: the soldiers' face, with its lips and the front of the mouth taken out
  const side = L.seed % 2 ? 1 : -1; // the torn cheek
  const inMouth = (x, y, z) => z > 0.05 && ((x / 0.031) ** 2 + ((y - 1.699) / (L.maw ? 0.019 : 0.012)) ** 2 < 0.8 + 0.6 * noise(x * 260, y * 260, L.seed) ||
    ((x * side - 0.036) / 0.019) ** 2 + ((y - 1.703 - (x * side - 0.036) * 0.25) / 0.0085) ** 2 < 0.55 + noise(x * 200, y * 300, 3));
  const noseless = L.seed % 3 !== 0, cut = {
    ...M,
    grid: (nu, nv, at, w, paint, closed) => grid(lod ? nu : 48, lod ? nv : 46, at, w, (p, u, v) => inMouth(...p) || (L.wound === 'face' && hurt(...p) > 0.55) ? null : paint(p, u, v), closed),
    sweep: (pts, ...more) => { if (!(noseless && pts.length === 5 && pts.every(([x, y, z]) => !x && y > 1.715 && y < 1.785 && z > 0.06)) && !pts.every(([, y, z]) => z > 0.05 && ((y > 1.686 && y < 1.718) || (y > 1.784 && y < 1.8)))) sweep(pts, ...more); },
    blob: (c, rx, ry, rz, w, paint, opt) => { if (rx === 0.0125) { blob([c[0], c[1], c[2] - 0.006], 0.01, 0.0074, 0.009, w, paint, opt); blob([c[0] * 0.97, c[1] - 0.001, c[2] + 0.0041], 0.0028, 0.0028, 0.0016, w, [PUPIL, METAL], { nu: 7, nv: 5 }); } else if (!(c[2] > 0.06 && c[1] > 1.76 && rx < 0.006) && !(noseless && c[2] > 0.08 && c[1] > 1.72 && c[1] < 1.74 && rx < 0.008)) blob(c, rx, ry, rz, w, paint, opt); },
  };
  const H = head(cut, P, { ...look }, lod);
  if (noseless && !far) for (const x of [-1, 1]) blob(H.front(0.006 * x, 1.737, 0.0005), 0.0045, 0.008, 0.003, [5, 5, 0], [PUPIL, METAL], { nu: 7, nv: 5 }); // the holes where it was
  blob([0, 1.697, 0.032], 0.03, 0.024, 0.03, [5, 5, 0], [0x120303, FLESH], { nu: 12, nv: 8 }); // the dark of the mouth
  if (L.wound === 'face') blob([0.034, 1.716, 0.058], 0.026, 0.034, 0.03, [5, 5, 0], deep, { nu: 12, nv: 10 });
  const teeth = (y, dir) => { // long, crooked, some gone
    const count = Y(lod, 11, 7, 0);
    for (let i = 0; i < count; i++) {
      const a = (i / (count - 1) - 0.5) * 2, fang = L.maw && (i === 2 || i === count - 3) ? 1.25 : 0.35 + r() * r() * 0.6;
      if (r() < 0.16) continue;
      const q = H.front(sin(a) * 0.026, y, -0.0035), x = q[0], z = q[2];
      sweep([[x, y, z], [x + (r() - 0.5) * 0.004, y + dir * 0.0095 * fang, z + 0.002 + (r() - 0.5) * 0.003]], [[0.0033, 0.0028], [0.0007, 0.0007]], [5, 5, 0], [dir < 0 ? TOOTH : LOWER, METAL, 0.85 + r() * 0.35], { n: 5, round: 0.2 });
    }
    sweep([-0.026, -0.013, 0, 0.013, 0.026].map(x => H.front(x, y - dir * 0.001, -0.008)), [0.0035, 0.003], [5, 5, 0], [0x3a0a08, FLESH], { n: 5 }); // gums
  };
  teeth(L.maw ? 1.716 : 1.71, -1); teeth(L.maw ? 1.681 : 1.686, 1);
  if (L.maw && !far) sweep([[0, 1.688, 0.07], [0.006, 1.66, 0.11], [-0.004, 1.615, 0.112]], [[0.012, 0.005], [0.01, 0.004], [0.0015, 0.0015]], [5, 5, 0], [0x57222a, FLESH], { n: 6 });
  // hair in lank strips that hang in clumps, with the scalp showing between
  const locks = L.hair ? Y(lod, L.hair * 3, L.hair, 7) : 0;
  for (let i = 0; i < locks; i++) {
    const t = PI * (0.32 + r() * 1.36), f = 0.12 + r() * 1.05, root = H.point(t, f, 0.004), len = L.long ? 0.14 + r() * 0.2 : 0.03 + r() * 0.06;
    const wd = (0.008 + r() * 0.011) * (1 + lod * 0.8), nx = sin(t), nz = cos(t), sway = (r() - 0.5) * 0.04, drop = [1, 0.55, 0.3];
    const line = [0, 0.33, 0.66, 1].map(k => [root[0] + nx * 0.02 * sin(k * 2) + sway * k * k, root[1] - len * k * k - len * 0.1 * k, root[2] + nz * 0.022 * sin(k * 2) + (r() - 0.5) * 0.008]);
    grid(2, 3, (u, v) => { const p = line[Math.round(v * 3)], k = 1 - v * v * 0.8, o = (u - 0.5) * 2 * wd * k; return [p[0] + nz * o, p[1] + (u - 0.5) * 0.004, p[2] - nx * o]; }, () => [5, 5, 0], [P.hairCol, HAIR, 0.6 + r() * 0.8], false);
  }

  // ----- what a butcher swings, held in the right fist and lying forward from it
  if (L.tool) {
    const x = -0.205, y = 0.885, w = [11, 11, 0], steel = [0x777b7c, METAL], rust = [0x5c3a26, METAL], wood = [0x45301c, CLOTH];
    if (L.tool === 'pipe') { sweep([[x, y, -0.14], [x, y - 0.02, 0.62]], [0.02, 0.02], w, rust); sweep([[x, y - 0.02, 0.62], [x, y + 0.075, 0.665]], [0.023, 0.023], w, rust); blob([x, y - 0.018, 0.55], 0.027, 0.027, 0.09, w, [0x360806, FLESH], { nu: 9, nv: 6 }); }
    if (L.tool === 'cleaver') { sweep([[x, y, -0.09], [x, y, 0.1]], [0.017, 0.017], w, wood); blob([x, y + 0.035, 0.28], 0.006, 0.085, 0.175, w, steel, { e: 0.2, nu: 14, nv: 8 }); blob([x, y - 0.038, 0.3], 0.008, 0.018, 0.15, w, [RED, FLESH], { e: 0.3, nu: 10, nv: 5 }); }
    if (L.tool === 'axe') { sweep([[x, y, -0.16], [x, y + 0.01, 0.62]], [0.019, 0.019], w, wood); blob([x, y - 0.035, 0.6], 0.015, 0.1, 0.055, w, [0x33130e, METAL], { e: 0.3, nu: 12, nv: 8 }); blob([x, y - 0.138, 0.6], 0.006, 0.028, 0.085, w, steel, { e: 0.2, nu: 10, nv: 5 }); }
  }
  if (L.sacs) {
    for (const [[x, y, z], size, b] of [[[0, 1.6, 0.04], 0.038, 4], [[0.11, 1.49, 0.065], 0.044, 3], [[-0.06, 1.12, 0.075], 0.062, 2], [[0.08, 1.2, 0.07], 0.038, 3], [[-0.13, 1.42, -0.075], 0.06, 3], [[0.04, 1.33, -0.11], 0.05, 3]]) {
      for (let i = 0; i < Y(lod, 6, 3, 1); i++) { const k = i ? 0.3 + r() * 0.3 : 0.85, o = () => (r() - 0.5) * size * (i ? 1.8 : 0); blob([x + o(), y + o(), z + o() * 0.4], size * k, size * k * (0.7 + r() * 0.7), size * k * 0.72, [b, b, 0], [i % 2 ? 0x59601c : 0x3b4216, SAC], { nu: 11, nv: 8, turn: [r(), r(), r()] }); }
    }
    sweep([[0.012, 1.68, 0.1], [0.02, 1.6, 0.118], [0.015, 1.52, 0.125]], [[0.0028, 0.0028], [0.0022, 0.0022], [0.0008, 0.0008]], [5, 5, 0], [0x66761f, SAC], { n: 5 });
  }
  return spoil(done(r() * 9), L, hurt, inMouth);
}

// What makes it dead: the face falls in, wounds sink, the frame goes crooked; then the bones are ours.
function spoil(g, L, hurt) {
  const pos = g.attributes.position.array, c = g.attributes.color.array, k = g.attributes.aCloth.array, ind = g.attributes.skinIndex.array, wt = g.attributes.skinWeight.array;
  for (let v = 0, i = 0; v < pos.length / 3; v++, i += 3) {
    let x = pos[i], y = pos[i + 1], z = pos[i + 2], kind = k[v * 2], shade = 1;
    const head = ind[v * 4] === 5 && y > 1.64, ax = abs(x);
    if (kind === 6 || kind === 0) { if (same(c, i, 0xc9c3bc)) { kind = EYE; col.set(0xb4ae92); c.set([col.r, col.g, col.b], i); } else kind = kind === 6 || ind[v * 4] === 5 ? SKIN : CLOTH; }
    else if (kind < CLOTH) kind = CLOTH;
    const w = kind === SKIN ? hurt(x, y, z) : -1;
    if (head && kind !== EYE && !same(c, i, PUPIL)) {
      const front = smooth(0.02, 0.07, z);
      const socket = bump(ax, y, 0.031, 1.772, 0.019, 0.016) * front, cheek = bump(ax, y, 0.047, 1.718, 0.019, 0.024) * front, temple = bump(ax, y, 0.074, 1.795, 0.02, 0.03);
      z += -0.014 * socket - 0.016 * cheek + 0.011 * bump(ax, y, 0.03, 1.791, 0.032, 0.009) * front - 0.016 * bump(x, y, 0, 1.737, 0.012, 0.012) * front;
      x *= 1 - 0.17 * cheek - 0.09 * temple;
      shade *= 1 - 0.82 * socket - 0.6 * bump(x, y, 0, 1.732, 0.011, 0.008) * front - 0.35 * cheek - 0.55 * bump(ax, y, 0, 1.698, 0.035, 0.02) * front;
      y -= x > 0 ? 0.006 * bump(ax, y, 0.03, 1.77, 0.05, 0.05) : 0; // one side of the face has slid
    }
    if (kind === SKIN || kind === CLOTH) { const q = (noise(x * 38, y * 38, z * 38) - 0.5) * 0.008; x += x * q * 1.5; z += q; }
    if (w > 0) {
      const d = min(1, w * 2.2), cz = y > 1.62 ? 0.012 : 0;
      x *= 1 - 0.22 * d * (ax > 0.02 ? 1 : 0); z = cz + (z - cz) * (1 - 0.3 * d);
      kind = FLESH; col.set(w > 0.55 ? 0x190302 : w > 0.18 ? RED : MEAT); c.set([col.r, col.g, col.b], i);
    }
    // crooked: one shoulder low, the upper back rounded
    y -= 0.028 * smooth(1.2, 1.45, y) * smooth(0, 0.2, L.seed % 2 ? x : -x) * (y < 1.62 ? 1 : 0);
    z -= 0.035 * bump(y, 0, 1.47, 0, 0.1, 1) * (z < 0 ? 1 : 0);
    pos[i] = x; pos[i + 1] = y; pos[i + 2] = z; c[i] *= shade; c[i + 1] *= shade; c[i + 2] *= shade; k[v * 2] = kind;
    // ours: and whatever is under the mouth belongs to the jaw
    let a = MAP[ind[v * 4]], b = MAP[ind[v * 4 + 1]];
    if (a === HEAD && y < 1.699 - 0.3 * (z < 0.06 ? 0.06 - z : 0) && y > 1.63 && z > 0.01 && !(kind === FLESH && same(c, i, 0x120303))) a = b = JAW;
    if (same(c, i, LOWER)) a = b = JAW; else if (same(c, i, TOOTH)) a = b = HEAD;
    ind[v * 4] = a; ind[v * 4 + 1] = b;
  }
  g.computeVertexNormals();
  return g;
}

// ---------- the shader: bones from a texture, rot, wounds and eyes ----------
const ROWS = 128;
function skinPatch(shader, U) {
  shader.uniforms.uBones = U.uBones;
  shader.vertexShader = 'uniform highp sampler2D uBones; attribute vec4 skinIndex; attribute vec4 skinWeight; attribute float aRow; attribute vec2 aCloth; varying vec2 vCloth; varying vec3 vBind, vBindN;\n' +
    'mat4 boneAt(float b) { int x = int(b) * 4, y = int(aRow); return mat4(texelFetch(uBones, ivec2(x, y), 0), texelFetch(uBones, ivec2(x + 1, y), 0), texelFetch(uBones, ivec2(x + 2, y), 0), texelFetch(uBones, ivec2(x + 3, y), 0)); }\n' +
    shader.vertexShader.replace('void main() {', 'void main() {\n  mat4 bend = boneAt(skinIndex.x) * skinWeight.x + boneAt(skinIndex.y) * skinWeight.y; vCloth = aCloth; vBind = position; vBindN = normal;')
      .replace('#include <begin_vertex>', 'vec3 transformed = (bend * vec4(position, 1.0)).xyz;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mat3(bend) * normal + 1e-6);');
}
// Generated pictures, wrapped round the body from three sides: skin (brightness, veins, blood, bumps) and cloth (grime, blood, weave, bumps)
function picture(size, at) {
  const d = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) d.set(at(x / size, y / size).map(v => clamp(v, 0, 1) * 255), i);
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
function tiled(u, v, f, k) { // smooth noise that meets itself at the edges
  const x = u * f, y = v * f, ix = Math.floor(x), iy = Math.floor(y), s = t => t * t * (3 - 2 * t), a = s(x - ix), b = s(y - iy), h = (i, j) => hash((ix + i) % f, (iy + j) % f, k);
  return lerp(lerp(h(0, 0), h(1, 0), a), lerp(h(0, 1), h(1, 1), a), b);
}
const fbm = (u, v, f, k) => 0.55 * tiled(u, v, f, k) + 0.3 * tiled(u, v, f * 2, k + 1) + 0.15 * tiled(u, v, f * 4, k + 2);
let pictures = null;
function textures() {
  return pictures ??= {
    skin: picture(384, (u, v) => {
      const wu = u + (fbm(u, v, 6, 3) - 0.5) * 0.11, wv = v + (fbm(u, v, 6, 7) - 0.5) * 0.11;
      const vein = max(1 - smooth(0, 0.035, abs(tiled((wu + 1) % 1, (wv + 1) % 1, 7, 11) - 0.5)), 0.7 * (1 - smooth(0, 0.05, abs(tiled((wu + 1) % 1, (wv + 1) % 1, 17, 13) - 0.5)))) * smooth(0.35, 0.65, tiled(u, v, 4, 17));
      const pore = tiled(u, v, 64, 19), sore = smooth(0.7, 0.8, fbm(u, v, 9, 23)), bright = 0.35 + 0.8 * fbm(u, v, 5, 29) - 0.3 * sore + 0.16 * (pore - 0.5);
      return [bright, vein, smooth(0.6, 0.72, fbm(u, v, 7, 31) + 0.14 * (tiled(u, v, 48, 37) - 0.5)), 0.5 + 0.08 * (pore - 0.5) + 0.34 * (fbm(u, v, 24, 41) - 0.5) - 0.3 * sore + 0.12 * vein];
    }),
    cloth: picture(384, (u, v) => {
      const weave = 0.5 + 0.5 * sin(u * PI * 190) * sin(v * PI * 190), grime = fbm(u, v, 5, 43), streak = fbm(u, v * 0.25, 14, 47), crease = fbm(u, v * 0.4, 11, 53);
      return [0.25 + 1.0 * grime + 0.35 * (streak - 0.5) - 0.16 * weave, 0, smooth(0.55, 0.68, fbm(u, v, 4, 59) * 0.75 + tiled(u, v, 40, 61) * 0.25), 0.5 + 0.18 * (weave - 0.5) + 0.75 * (crease - 0.5)];
    }),
  };
}
const NOISE = `uniform float uGore, uNight, uHot; uniform sampler2D uSkin, uCloth; varying vec2 vCloth; varying vec3 vBind, vBindN; float relief = 0.0;
vec4 round3(sampler2D t, vec3 p) { vec3 w = abs(vBindN); w *= w; w /= w.x + w.y + w.z + 1e-4; return texture2D(t, p.zy) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z; }
`;
const PAINT = `#include <color_fragment>
  { float k = floor(vCloth.x + 0.5); vec3 p = vBind + vCloth.y * 0.37;
    vec3 blood = mix(vec3(0.05, 0.043, 0.035), vec3(0.05, 0.004, 0.002), uGore);
    vec4 s = round3(uSkin, p * 2.7), c = round3(uCloth, p * 3.7);
    float big = round3(uSkin, p * 1.3 + 0.37).r;
    if (k == 7.0) { // rotting skin
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), 0.35) * (0.2 + 0.75 * s.r);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.55, 0.38, 0.55), smoothstep(0.62, 0.9, big));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.025, 0.035, 0.04), s.g * 0.75);
      diffuseColor.rgb = mix(diffuseColor.rgb, blood, s.b * smoothstep(0.45, 0.65, big) * 0.95);
      relief = s.a * 0.0035;
    }
    if (k == 4.0) { // filthy, soaked cloth
      diffuseColor.rgb *= 0.25 + 0.95 * c.r;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.038, 0.022), smoothstep(0.55, 0.3, big) * 0.6);
      diffuseColor.rgb = mix(diffuseColor.rgb, blood, c.b * 0.92);
      relief = c.a * 0.01;
    }
    if (k == 8.0) { // raw meat: fibres and a wet shine
      float fibre = round3(uSkin, p * vec3(14.0, 3.5, 14.0)).r;
      diffuseColor.rgb *= 0.35 + 0.75 * s.r + 0.6 * (fibre - 0.5);
      diffuseColor.rgb += vec3(0.2, 0.09, 0.08) * smoothstep(0.66, 0.8, round3(uSkin, p * 11.0).a);
      diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), diffuseColor.rgb, uGore);
      relief = (fibre + s.a) * 0.008;
    }
    if (k == 11.0) { diffuseColor.rgb *= 0.45 + 0.75 * s.r; diffuseColor.rgb = mix(diffuseColor.rgb, blood, s.b * 0.7); relief = s.a * 0.005; }
    if (k == 12.0) diffuseColor.rgb = mix(diffuseColor.rgb * (0.4 + 0.8 * c.r), blood, c.b);
    if (uGore < 0.5 && (k == 8.0 || k == 11.0)) diffuseColor.rgb = vec3(0.012 + 0.02 * s.r); // no blood: wounds are only shadow
    if (k == 13.0) diffuseColor.rgb *= 0.4 + 1.3 * round3(uCloth, p * vec3(30.0, 3.0, 30.0)).r;
    if (k == 10.0) { diffuseColor.rgb *= 0.3 + 1.0 * s.r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.02, 0.01), s.g); relief = s.a * 0.01; }
  }`;
const BUMP = `#include <normal_fragment_maps>
  { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
    normal = normalize(abs(det) * normal - sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2)); }`;
const LAST = `#include <dithering_fragment>
  { float k = floor(vCloth.x + 0.5);
    if (k == 9.0) gl_FragColor = vec4(mix(vColor.rgb * 0.8, vec3(1.0, 0.24, 0.08) * 1.6, uNight), 1.0); // eyes
    if (k == 10.0) gl_FragColor.rgb += diffuseColor.rgb * (0.05 + 0.6 * uNight);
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
  const P = pose(z), k = z.K.size * 0.955, w = k * (z.K.wide ?? 1);
  const sink = z.dead > 5 ? (z.dead - 5) * 0.18 : 0;
  m.compose(at.set(z.s.pos.x, z.s.pos.y - sink * k, z.s.pos.z), q.setFromAxisAngle(UP, z.yaw), size.set(w, k, w));
  // the hips: where they are, then how the whole body is tipped about them
  world[0].makeRotationFromEuler(e.set(P.pitch + rot[0].x, rot[0].y, P.roll, 'YXZ')).setPosition(0, P.y, P.fwd).premultiply(m).multiply(m2.makeTranslation(-PIVOT[0].x, -PIVOT[0].y, -PIVOT[0].z));
  for (let b = 1; b < BONES; b++) {
    const p = PIVOT[b];
    world[b].copy(world[PARENT[b]]).multiply(m2.makeTranslation(p.x, p.y, p.z)).multiply(m3.makeRotationFromEuler(rot[b])).multiply(m2.makeTranslation(-p.x, -p.y, -p.z));
  }
  const J = z.joints ??= Object.fromEntries(['head', 'neck', 'chest', 'hips', 'lelbow', 'lhand', 'relbow', 'rhand', 'lknee', 'lfoot', 'rknee', 'rfoot'].map(n => [n, new V()]));
  J.head.set(0, 1.76, 0.015).applyMatrix4(world[HEAD]); J.neck.copy(PIVOT[HEAD]).applyMatrix4(world[CHEST]); J.chest.set(0, 1.36, 0).applyMatrix4(world[CHEST]); J.hips.set(0, 0.95, 0).applyMatrix4(world[PELVIS]);
  J.lelbow.copy(PIVOT[LFORE]).applyMatrix4(world[LARM]); J.relbow.copy(PIVOT[RFORE]).applyMatrix4(world[RARM]); J.lhand.set(0.2, 0.89, 0.01).applyMatrix4(world[LFORE]); J.rhand.set(-0.2, 0.89, 0.01).applyMatrix4(world[RFORE]);
  J.lknee.copy(PIVOT[LSHIN]).applyMatrix4(world[LTHIGH]); J.rknee.copy(PIVOT[RSHIN]).applyMatrix4(world[RTHIGH]); J.lfoot.set(0.1, 0.06, 0.03).applyMatrix4(world[LSHIN]); J.rfoot.set(-0.1, 0.06, 0.03).applyMatrix4(world[RSHIN]);
}
const m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4();

// ---------- drawing them ----------
const geos = new Map(), asked = new Set(); // shared by the match and the lobby
// In a match the two finer levels are built in the soldiers' worker; until one arrives the coarse one stands in.
let worker;
function hire() {
  if (worker !== undefined) return worker;
  worker = typeof Worker === 'function' && typeof document !== 'undefined' ? new Worker(new URL('./shapeworker.js', import.meta.url), { type: 'module' }) : null;
  if (worker) {
    worker.onerror = () => { worker = null; asked.clear(); }; // then they are built here
    worker.onmessage = ({ data: { key, attributes, index } }) => {
      const g = new THREE.BufferGeometry();
      for (const [name, array, size, normalized] of attributes) g.setAttribute(name, new THREE.BufferAttribute(array, size, normalized));
      g.setIndex(new THREE.BufferAttribute(index, 1));
      geos.set(key, g); asked.delete(key);
    };
  }
  return worker;
}
function geo(kind, v, lod) {
  const key = kind + v + ':' + lod;
  let g = geos.get(key);
  if (g) return g;
  if (lod < 2 && hire()) { if (!asked.has(key)) { asked.add(key); worker.postMessage({ key, dead: [kind, v, lod] }); } return null; }
  geos.set(key, g = build(kind, v, lod));
  return g;
}
export function makeUndead(scene, { low = false, shadows = true, room = 64 } = {}) {
  const data = new Float32Array(BONES * 16 * ROWS), tex = new THREE.DataTexture(data, BONES * 4, ROWS, THREE.RGBAFormat, THREE.FloatType);
  const T = textures(), U = { uBones: { value: tex }, uSkin: { value: T.skin }, uCloth: { value: T.cloth }, uGore: { value: 1 }, uNight: { value: 0 }, uHot: { value: 0 } };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = s => {
    skinPatch(s, U); Object.assign(s.uniforms, U);
    s.fragmentShader = NOISE + s.fragmentShader.replace('#include <color_fragment>', PAINT).replace('#include <normal_fragment_maps>', BUMP).replace('#include <dithering_fragment>', LAST);
  };
  mat.customProgramCacheKey = () => 'undead';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = s => skinPatch(s, U); depth.customProgramCacheKey = () => 'undead-depth';
  // eye beams, brightest at the eye and gone at the far end (they add light, so black is nothing)
  const beam = x => {
    const g = new THREE.ConeGeometry(0.2, 2.6, 7, 1, true).translate(0, -1.3, 0).rotateX(-PI / 2 + 0.07).translate(x, 1.772, 0.095).toNonIndexed(), p = g.attributes.position, c = [];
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
      const src = geo(kind, v, lod);
      if (!src) return mesh(kind, v, 2);
      const g = new THREE.BufferGeometry(); // the same numbers, with a row list of its own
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
        const d = z.s.pos.distanceTo(eye), lod = d < near[0] && close < 6 ? (close++, 0) : d < near[1] ? 1 : 2;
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
    warm() { for (const [kind, a] of Object.entries(LOOKS)) a.forEach((_, v) => { for (let lod = low ? 1 : 0; lod < 3; lod++) geo(kind, v, lod); }); }, // built before the first round, not in it
    dispose() {
      for (const x of meshes.values()) { scene.remove(x); x.geometry.dispose(); x.dispose(); }
      scene.remove(beams); beams.dispose(); beamGeo.dispose(); shine.dispose(); mat.dispose(); depth.dispose(); tex.dispose();
    },
  };
}

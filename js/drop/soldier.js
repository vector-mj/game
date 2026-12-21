// A soldier: a low-poly body on a skeleton, posed by code each frame.
// The feet step on the real ground, the gun follows the aim, the hands stay on the gun,
// and the body reacts: recoil, reload, hits, falling, the parachute and death.
import * as THREE from '../../vendor/three.js';

const V = THREE.Vector3, Q = THREE.Quaternion;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const eul = new THREE.Euler(), rot = (q, yaw, pitch = 0, roll = 0) => q.setFromEuler(eul.set(pitch, yaw, roll, 'YXZ')); // pitch > 0 tips forward
const spring = (s, to, k, c, dt) => { s.v += (k * (to - s.x) - c * s.v) * dt; s.x += s.v * dt; return s.x; };
export const ANKLE = 0.08, THIGH = 0.44, SHIN = 0.43, UPPER = 0.3, FORE = 0.28;

// Our guns. dmg per bullet, rate in seconds between shots, spread when not aiming and when aiming, kick up and to the side.
export const GUNS = {
  rifle: { name: 'Rifle', dmg: 27, rate: 0.1, mag: 30, reload: 2.3, spread: 0.035, ads: 0.004, kick: 0.012, side: 0.005, auto: true, range: 450, rank: 4 },
  smg: { name: 'SMG', dmg: 21, rate: 0.068, mag: 32, reload: 1.9, spread: 0.04, ads: 0.009, kick: 0.009, side: 0.007, auto: true, range: 160, rank: 3 },
  shotgun: { name: 'Shotgun', dmg: 15, pellets: 8, rate: 0.8, mag: 6, reload: 2.8, spread: 0.07, ads: 0.05, kick: 0.05, side: 0.01, auto: false, range: 45, rank: 2 },
  sniper: { name: 'Sniper', dmg: 120, head: 2, rate: 1.25, mag: 5, reload: 3, spread: 0.08, ads: 0, kick: 0.07, side: 0.01, auto: false, range: 900, zoom: 4, rank: 5 },
  pistol: { name: 'Pistol', dmg: 24, rate: 0.17, mag: 12, reload: 1.5, spread: 0.03, ads: 0.006, kick: 0.02, side: 0.006, auto: false, range: 120, rank: 1 },
};

// name, parent, offset from the parent. The model faces +z, its left is +x.
const BONES = [
  ['root', -1, [0, 0, 0]], ['hips', 0, [0, 1, 0]], ['spine', 1, [0, 0.1, 0]], ['chest', 2, [0, 0.22, 0]], ['neck', 3, [0, 0.26, 0]], ['head', 4, [0, 0.09, 0]],
  ['armL', 3, [0.2, 0.2, 0]], ['foreL', 6, [0, -UPPER, 0]], ['handL', 7, [0, -FORE, 0]],
  ['armR', 3, [-0.2, 0.2, 0]], ['foreR', 9, [0, -UPPER, 0]], ['handR', 10, [0, -FORE, 0]],
  ['legL', 1, [0.1, -0.05, 0]], ['shinL', 12, [0, -THIGH, 0]], ['footL', 13, [0, -SHIN, 0]],
  ['legR', 1, [-0.1, -0.05, 0]], ['shinR', 15, [0, -THIGH, 0]], ['footR', 16, [0, -SHIN, 0]],
];
const PARENT = BONES.map(b => b[1]), OFFSET = BONES.map(b => new V(...b[2]));
const flat = g => g.index ? g.toNonIndexed() : g, box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 6) => new THREE.CylinderGeometry(a, b, h, n);
const PARTS = [ // bone, shape, where it sits when standing, colour
  [1, box(0.33, 0.2, 0.21), [0, 0.99, 0], 'pants'], [2, box(0.3, 0.22, 0.19), [0, 1.17, 0], 'shirt'], [3, box(0.36, 0.3, 0.22), [0, 1.42, 0], 'shirt'],
  [3, box(0.385, 0.29, 0.27), [0, 1.41, 0.005], 'vest'], [3, box(0.1, 0.11, 0.05), [0.095, 1.33, 0.155], 'pouch'], [3, box(0.08, 0.11, 0.05), [0, 1.33, 0.155], 'pouch'], [3, box(0.1, 0.11, 0.05), [-0.095, 1.33, 0.155], 'pouch'],
  [3, box(0.27, 0.3, 0.12), [0, 1.43, -0.19], 'pack'], [4, box(0.1, 0.1, 0.1), [0, 1.61, 0], 'skin'],
  [5, new THREE.IcosahedronGeometry(0.115, 0).scale(0.85, 1, 0.95), [0, 1.755, 0.01], 'skin'], [5, new THREE.SphereGeometry(0.135, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.9, 1.05), [0, 1.785, -0.005], 'helmet'],
  [5, box(0.15, 0.035, 0.03), [0, 1.765, 0.105], 'glasses'],
  ...[1, -1].flatMap(s => {
    const x = s * 0.2, k = s > 0 ? 0 : 3;
    return [[6 + k, cyl(0.058, 0.05, UPPER), [x, 1.37, 0], 'shirt'], [7 + k, cyl(0.048, 0.04, FORE), [x, 1.08, 0], 'shirt'], [8 + k, box(0.075, 0.1, 0.045), [x, 0.885, 0], 'glove'],
      [12 + k, cyl(0.088, 0.066, THIGH), [s * 0.1, 0.73, 0], 'pants'], [13 + k, box(0.1, 0.1, 0.05), [s * 0.1, 0.51, 0.07], 'pad'], [13 + k, cyl(0.064, 0.05, SHIN), [s * 0.1, 0.295, 0], 'pants'], [14 + k, box(0.105, 0.11, 0.28), [s * 0.1, 0.055, 0.055], 'boot']];
  }),
];
export const LOOK = { pants: 0x86846a, shirt: 0x938d70, vest: 0x62664c, pouch: 0x6c7052, pack: 0x716c52, skin: 0xc69c7d, helmet: 0x6b6f52, glasses: 0x1d1f20, glove: 0x2f2c27, pad: 0x3a3a33, boot: 0x3b3128 };
export const LOOKS = { // camo for squads, and the two sides in War
  wood: {}, sand: { pants: 0xa8977a, shirt: 0xb5a588, vest: 0x8c7a5c, pouch: 0x947f5e, pack: 0x8f7d60, helmet: 0x9a8868 },
  urban: { pants: 0x6f7276, shirt: 0x8a8d90, vest: 0x45484c, pouch: 0x55585c, pack: 0x5c5f63, helmet: 0x55585c }, night: { pants: 0x4d5560, shirt: 0x5d6570, vest: 0x2f343b, pouch: 0x3a4048, pack: 0x3c424a, helmet: 0x3a4048 },
  blue: { vest: 0x34507c, pouch: 0x3d5a88, helmet: 0x3a5078, pack: 0x3a4c6a }, red: { vest: 0x7c3434, pouch: 0x883d3d, helmet: 0x783a3a, pack: 0x6a3a3a },
};
export const SKINS = [0xc69c7d, 0x8d5e45, 0xe0b89a, 0x6b4532, 0xa97a5c];
const bodies = new Map(), MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
function body(look) {
  const key = JSON.stringify(look);
  if (bodies.has(key)) return bodies.get(key);
  const pos = [], col = [], idx = [], wt = [], c = new THREE.Color();
  for (const [bone, shape, at, colour] of PARTS) {
    const p = flat(shape.clone()).translate(...at).attributes.position.array; c.set(look[colour]);
    for (let i = 0; i < p.length; i += 3) { pos.push(p[i], p[i + 1], p[i + 2]); col.push(c.r, c.g, c.b); idx.push(bone, 0, 0, 0); wt.push(1, 0, 0, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4));
  g.computeVertexNormals();
  bodies.set(key, g);
  return g;
}

// ---------- guns: each faces +z; sight, butt and muzzle, and where each wrist goes ----------
const M = 0x2a2c2e, P = 0x3a3b36, D = 0x1f2021, WOOD = 0x5c402a;
const B = (w, h, d, x, y, z, c) => [box(w, h, d), [x, y, z], c], C = (r, l, x, y, z, c) => [cyl(r, r, l).rotateX(Math.PI / 2), [x, y, z], c], grip = (y, z, c = P) => [box(0.032, 0.1, 0.045).rotateX(0.3), [0, y, z], c];
const MODELS = {
  rifle: { parts: [B(0.055, 0.075, 0.32, 0, 0, 0, M), B(0.058, 0.064, 0.28, 0, 0.002, 0.3, P), B(0.028, 0.012, 0.52, 0, 0.044, 0.12, D), C(0.011, 0.14, 0, 0.005, 0.5, M), C(0.017, 0.06, 0, 0.005, 0.59, D), C(0.016, 0.12, 0, 0.012, -0.2, M), B(0.045, 0.085, 0.16, 0, -0.01, -0.25, P), B(0.05, 0.115, 0.022, 0, -0.018, -0.34, D), grip(-0.075, -0.06)],
    sight: [0, 0.087, 0.02], butt: [0, -0.018, -0.35], muzzle: [0, 0.005, 0.62], wl: [0.04, 0.005, 0.12], wr: [-0.03, -0.02, -0.05], mag: [[0.028, 0.15, 0.072], [0, -0.035, 0.09], 0.18], optic: 'dot' },
  smg: { parts: [B(0.05, 0.07, 0.24, 0, 0, 0, M), B(0.046, 0.055, 0.12, 0, 0, 0.17, P), C(0.011, 0.08, 0, 0, 0.27, M), C(0.015, 0.04, 0, 0, 0.31, D), B(0.026, 0.05, 0.17, 0, -0.005, -0.2, D), B(0.04, 0.09, 0.02, 0, -0.015, -0.29, D), B(0.026, 0.01, 0.3, 0, 0.04, 0.03, D), grip(-0.07, -0.04)],
    sight: [0, 0.078, 0], butt: [0, -0.01, -0.3], muzzle: [0, 0, 0.33], wl: [0.035, -0.03, 0.1], wr: [-0.03, -0.02, -0.03], mag: [[0.026, 0.17, 0.05], [0, -0.035, 0.06], 0.05], optic: 'dot' },
  shotgun: { parts: [B(0.05, 0.07, 0.24, 0, 0, 0, M), C(0.014, 0.56, 0, 0.015, 0.4, M), C(0.012, 0.42, 0, -0.022, 0.33, D), B(0.056, 0.05, 0.16, 0, -0.022, 0.3, WOOD), B(0.045, 0.095, 0.27, 0, -0.03, -0.26, WOOD), grip(-0.075, -0.05, WOOD), B(0.006, 0.008, 0.006, 0, 0.03, 0.66, 0xd0c8a0)],
    sight: [0, 0.04, 0.05], butt: [0, -0.03, -0.4], muzzle: [0, 0.015, 0.68], wl: [0.04, -0.045, 0.3], wr: [-0.03, -0.03, -0.05], mag: [[0.02, 0.02, 0.06], [0, -0.02, 0.05], 0] },
  sniper: { parts: [B(0.055, 0.075, 0.32, 0, 0, 0, M), C(0.013, 0.6, 0, 0.005, 0.46, M), C(0.02, 0.07, 0, 0.005, 0.78, D), B(0.05, 0.1, 0.3, 0, -0.025, -0.28, 0x4b513c), B(0.055, 0.13, 0.025, 0, -0.03, -0.43, D), grip(-0.075, -0.06),
    C(0.02, 0.26, 0, 0.09, 0.02, D), C(0.027, 0.06, 0, 0.09, 0.16, D), C(0.025, 0.05, 0, 0.09, -0.11, D), B(0.02, 0.03, 0.02, 0, 0.055, 0.08, D), B(0.02, 0.03, 0.02, 0, 0.055, -0.05, D), B(0.04, 0.012, 0.012, -0.035, 0.02, -0.06, M)],
    sight: [0, 0.09, 0.02], butt: [0, -0.025, -0.44], muzzle: [0, 0.005, 0.8], wl: [0.04, -0.035, 0.22], wr: [-0.03, -0.025, -0.06], mag: [[0.03, 0.08, 0.07], [0, -0.035, 0.06], 0] },
  pistol: { parts: [B(0.03, 0.035, 0.19, 0, 0.03, 0.04, D), B(0.028, 0.025, 0.15, 0, 0.005, 0.03, M), [box(0.028, 0.11, 0.045).rotateX(0.25), [0, -0.05, -0.03], P], B(0.004, 0.01, 0.004, 0, 0.052, 0.12, D), B(0.02, 0.008, 0.006, 0, 0.052, -0.04, D)],
    sight: [0, 0.055, 0], butt: [0, 0, -0.4], muzzle: [0, 0.03, 0.14], wl: [0.03, -0.065, -0.04], wr: [-0.025, -0.04, -0.055], mag: [[0.022, 0.1, 0.035], [0, -0.03, -0.025], 0.25] },
};
const gunGeo = new Map(), DOT = new THREE.MeshBasicMaterial({ color: 0xff2a1a, side: THREE.DoubleSide }), MAGMAT = new THREE.MeshLambertMaterial({ color: 0x2f302c });
function geometry(parts) {
  const pos = [], col = [], c = new THREE.Color();
  for (const [shape, at, colour] of parts) { const p = flat(shape.clone()).translate(...at).attributes.position.array; c.set(colour); for (let i = 0; i < p.length; i++) { pos.push(p[i]); if (i % 3 === 0) col.push(c.r, c.g, c.b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}
export function makeGun(kind) {
  const m = MODELS[kind], s = m.sight;
  if (!gunGeo.has(kind)) {
    const parts = [...m.parts];
    if (m.optic === 'dot') parts.push(B(0.024, 0.02, 0.05, 0, s[1] - 0.03, s[2], D), B(0.046, 0.006, 0.07, 0, s[1] + 0.021, s[2], D), B(0.046, 0.006, 0.07, 0, s[1] - 0.021, s[2], D), B(0.006, 0.042, 0.07, 0.021, s[1], s[2], D), B(0.006, 0.042, 0.07, -0.021, s[1], s[2], D));
    const [size, , tilt] = m.mag;
    gunGeo.set(kind, [geometry(parts), box(...size).translate(0, -size[1] / 2, 0).rotateX(tilt)]);
  }
  const [g, mg] = gunGeo.get(kind), obj = new THREE.Mesh(g, MAT), mag = new THREE.Mesh(mg, MAGMAT);
  mag.position.fromArray(m.mag[1]); obj.add(mag);
  if (m.optic === 'dot') { const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0016, 8), DOT); dot.position.set(0, s[1], s[2] + 0.034); obj.add(dot); }
  obj.castShadow = mag.castShadow = true;
  return { obj, mag, kind, sight: new V(...s), butt: new V(...m.butt), muzzle: new V(...m.muzzle), wrist: [new V(...m.wl), new V(...m.wr)], magAt: new V(...m.mag[1]) };
}

const _m = new THREE.Matrix4(), _x = new V(), _y = new V(), _z = new V();
function point(q, down, front) { // turns a bone so its -y runs along down, and its +z as near front as it can
  _y.copy(down).negate().normalize();
  _z.copy(front).addScaledVector(_y, -front.dot(_y)).normalize();
  _x.crossVectors(_y, _z);
  return q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}
const GRIP = [point(new Q(), new V(-0.25, -0.25, 0.93), new V(0, 1, 0)), point(new Q(), new V(0, -0.955, -0.296), new V(0, 0.3, 1))]; // how each hand turns on the gun

// Two bones from a toward t, with lengths l1 and l2, bending toward pole. Puts the middle joint in j.
export function twoBone(a, t, l1, l2, pole, j) {
  const dir = j.subVectors(t, a), dist = clamp(dir.length(), 1e-4, l1 + l2 - 1e-4);
  dir.normalize();
  const cos = clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1), side = _z.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  return j.multiplyScalar(l1 * cos).add(a).addScaledVector(side, l1 * Math.sqrt(1 - cos * cos));
}

// How the legs move at each speed: speed, stride (two steps), share of time a foot is down, lift, bob, sway, lean
const GAIT = [[0, 1, 0.65, 0.07, 0.01, 0.02, 0], [1.6, 1.45, 0.62, 0.11, 0.022, 0.025, 0.03], [4.6, 2.5, 0.4, 0.2, 0.045, 0.012, 0.1], [6.8, 3.2, 0.34, 0.3, 0.05, 0.008, 0.2]];
function gait(v) {
  let i = 1;
  while (i < GAIT.length - 1 && v > GAIT[i][0]) i++;
  const a = GAIT[i - 1], b = GAIT[i], t = clamp((v - a[0]) / (b[0] - a[0]), 0, 1);
  return a.map((x, k) => lerp(x, b[k], t));
}
// where the left hand goes while reloading: [progress, place]
const RELOAD = [[0, 'guard'], [0.15, 'well'], [0.3, 'out'], [0.48, 'pouch'], [0.7, 'out'], [0.8, 'well'], [0.88, 'top'], [1, 'guard']];
const SOUNDS = [[0.2, 'magOut'], [0.78, 'magIn'], [0.9, 'bolt']];
const CANOPY = (() => { const g = new THREE.SphereGeometry(3.4, 9, 3, 0, Math.PI * 2, 0, 1.1).scale(1, 0.5, 0.7).toNonIndexed(), n = g.attributes.position.count, c = [], a = new THREE.Color(0x56603f), b = new THREE.Color(0x6d7a52); for (let i = 0; i < n; i++) { const k = Math.floor(i / 6) % 2 ? a : b; c.push(k.r, k.g, k.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g; })();
const CHUTEMAT = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), MARK = new THREE.MeshBasicMaterial({ color: 0x5ab0ff, depthTest: false, transparent: true, opacity: 0.9 });
const _n1 = new V(), _n2 = new V(), _n3 = new V(), _n4 = new V(), NADE = new THREE.SphereGeometry(0.05, 8, 6).scale(1, 1.25, 1), NADEMAT = new THREE.MeshLambertMaterial({ color: 0x4b5a30 });
const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _e = new V(), _f = new V(), _l = new V(), _p = new V(), _g = new V(), _q = new Q(), _r = new Q(), _s = new Q(), _t = new Q(), _u = new Q();

export class Soldier {
  constructor(look = {}) {
    const bones = BONES.map((b, i) => { const n = new THREE.Bone(); n.position.copy(OFFSET[i]); return n; });
    PARENT.forEach((p, i) => p >= 0 && bones[p].add(bones[i]));
    this.obj = new THREE.Group();
    this.mesh = new THREE.SkinnedMesh(body({ ...LOOK, ...look }), MAT);
    this.mesh.add(bones[0]); this.mesh.bind(new THREE.Skeleton(bones));
    this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    this.mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0).scale(1, 1.4, 1), MARK); this.mark.position.y = 2.3; this.mark.renderOrder = 10; this.mark.visible = false;
    this.obj.add(this.mesh, this.mark);
    Object.assign(this, { bones, Wq: bones.map(() => new Q()), Wp: bones.map(() => new V()), pos: this.obj.position, eye: new V(), muzzle: new V(), gq: new Q(), guns: {}, gun: null });
    // set by the game each frame
    Object.assign(this, { vel: new V(), vy: 0, grounded: true, aimYaw: 0, aimPitch: 0, crouch: 0, ads: 0, sprint: 0, fp: false, mode: 'stand', reload: null, act: null, onStep: null, onSound: null });
    // memory of the animation
    Object.assign(this, { t: 0, phase: 0, legYaw: 0, turning: false, moving: false, blend: 0, mw: 0, wasGrounded: true, fallSpeed: 0, lastSpeed: 0, lastYaw: 0, lastPitch: 0, placed: false, deadT: 0, fallDir: new V(0, 0, 1), sounded: 0, low: 0 });
    this.feet = [0, 1].map(() => ({ at: new V(), rest: new V(), yaw: 0, restYaw: 0, pitch: 0, step: null, was: 0 }));
    for (const k of ['dip', 'lean', 'swayX', 'swayY', 'kick', 'rise', 'hitX', 'hitZ']) this[k] = { x: 0, v: 0 };
    this.setGun('pistol');
  }

  setGun(kind) {
    if (this.gun) this.obj.remove(this.gun.obj);
    this.gun = this.guns[kind] ??= makeGun(kind);
    this.obj.add(this.gun.obj);
  }
  fire(kick = 0.01) { this.kick.v += 0.35 + kick * 5; this.rise.v += 0.5 + kick * 40; }
  hit(dir, head) { // pushed by a bullet going along dir
    const f = Math.sin(this.legYaw) * dir.x + Math.cos(this.legYaw) * dir.z, s = Math.cos(this.legYaw) * dir.x - Math.sin(this.legYaw) * dir.z;
    this.hitX.v += f * (head ? 9 : 5); this.hitZ.v -= s * 5;
  }
  die(dir) { this.mode = 'dead'; this.deadT = 0; this.reload = this.act = null; if (dir) this.fallDir.set(dir.x, 0, dir.z).normalize(); }
  throwHand(t, grip, sh, chest, fwd, left) { // pull the pin at the chest, wind back over the shoulder, throw
    const P1 = _n1.copy(chest).addScaledVector(fwd, 0.3), P2 = _n2.copy(sh).addScaledVector(fwd, -0.2).addScaledVector(left, -0.1), P3 = _n3.copy(sh).addScaledVector(fwd, 0.6);
    P1.y += 0.02; P2.y += 0.32; P3.y += 0.18;
    if (t < 0.3) return _n4.copy(grip).lerp(P1, ease(t / 0.3));
    if (t < 0.55) return P1.lerp(P2, ease((t - 0.3) / 0.25));
    if (t < 0.7) return P2.lerp(P3, ease((t - 0.55) / 0.15));
    return P3.lerp(grip, ease((t - 0.7) / 0.3));
  }
  get chute() {
    if (!this._chute) {
      const c = this._chute = new THREE.Group(), lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Array(24).fill(0), 3)), new THREE.LineBasicMaterial({ color: 0x2a2a24 }));
      const canopy = new THREE.Mesh(CANOPY, CHUTEMAT); canopy.castShadow = true;
      c.add(canopy); this.obj.add(c, lines); c.userData.lines = lines; lines.frustumCulled = false;
    }
    return this._chute;
  }

  update(dt, world) {
    if (!dt) return;
    const { Wq, Wp, pos, vel, feet } = this, mode = this.mode, dead = mode === 'dead', down = mode === 'down', air = mode === 'fall' || mode === 'chute';
    const speed = air || dead ? 0 : Math.hypot(vel.x, vel.z), crouch = down ? 1 : this.crouch, g = gait(speed);
    const stride = g[1] * (1 - 0.25 * crouch), duty = g[2], lift = g[3] * (1 - 0.3 * crouch), moving = this.grounded && speed > 0.3 && !dead;
    this.t += dt;
    if (dead) this.deadT += dt;
    if (!this.placed) this.legYaw = this.lastYaw = this.aimYaw;

    // the legs face where you go, or near where you aim; walking backwards they face the aim
    if (dead) { /* stay */ } else if (speed > 0.3) {
      let rel = wrap(Math.atan2(vel.x, vel.z) - this.aimYaw);
      if (Math.abs(rel) > 1.75) rel = wrap(rel + Math.PI);
      this.legYaw += wrap(this.aimYaw + clamp(rel, -1.1, 1.1) - this.legYaw) * Math.min(1, dt * 8);
      this.turning = false;
    } else {
      if (Math.abs(wrap(this.aimYaw - this.legYaw)) > (air ? 0 : 0.95)) this.turning = true;
      if (this.turning) { this.legYaw += wrap(this.aimYaw - this.legYaw) * Math.min(1, dt * 5); if (Math.abs(wrap(this.aimYaw - this.legYaw)) < 0.1) this.turning = false; }
    }
    const fwd = _f.set(Math.sin(this.legYaw), 0, Math.cos(this.legYaw)), left = _l.set(fwd.z, 0, -fwd.x);

    // hips: lower when crouched, bob and sway with the steps, dip on landing, slump when dying
    if (moving) this.phase = (this.phase + speed / stride * dt) % 1;
    this.mw += ((moving ? 1 : 0) - this.mw) * Math.min(1, dt * 6);
    if (this.grounded && !this.wasGrounded) this.dip.v += clamp(this.fallSpeed, 0, 14) * 0.12;
    const ph = this.phase, off = lerp(0, duty, clamp((speed - 2) / 2, 0, 1)); // walking is highest over the foot, running lowest
    const bob = -g[4] * Math.cos(2 * Math.PI * (2 * ph - off)) * this.mw, sway = g[5] * Math.cos(2 * Math.PI * (ph - duty / 2)) * this.mw;
    const accel = (speed - this.lastSpeed) / dt; this.lastSpeed = speed;
    const slump = dead ? ease(clamp(this.deadT / 0.35, 0, 1)) : 0;
    const lean = spring(this.lean, g[6] * (1 - 0.6 * this.ads) + crouch * 0.18 + (down ? 0.35 : 0) + slump * 0.5 + clamp(accel * 0.012, -0.12, 0.12) * this.mw, 60, 12, dt);
    const twist = Math.sin(2 * Math.PI * ph) * 0.1 * this.mw, hx = spring(this.hitX, 0, 120, 9, dt), hz = spring(this.hitZ, 0, 120, 9, dt);
    const hipY = air ? 1 : lerp(0.98, 0.7, crouch) - (down ? 0.2 : 0) - slump * 0.35 - 0.04 * this.mw * Math.min(1, speed / 4) + bob - spring(this.dip, 0, 180, 16, dt);
    Wp[1].set(pos.x, pos.y + hipY, pos.z).addScaledVector(left, sway + Math.sin(this.t * 0.7) * 0.012 * (1 - this.mw));
    rot(Wq[1], this.legYaw + twist, lean * 0.35 + hx * 0.3, sway * 2);

    // feet
    const floorAt = (x, z) => world.floor(x, z, pos.y + 0.3) + ANKLE;
    if (!this.placed && !air) { this.rests(fwd, left, floorAt); feet.forEach(f => { f.at.copy(f.rest); f.yaw = f.restYaw; }); }
    this.placed = true;
    if (air) { // in free fall the legs spread and bend; under the parachute they hang
      const fall = mode === 'fall', swing = Math.sin(this.t * 1.3) * 0.06;
      feet.forEach((f, s) => { const k = s ? -1 : 1; f.at.copy(Wp[1]).addScaledVector(left, k * (fall ? 0.24 : 0.12)).addScaledVector(fwd, fall ? -0.32 : 0.1 + k * swing); f.at.y -= fall ? 0.62 : 0.86; f.pitch = fall ? -0.4 : 0.35; f.yaw = this.legYaw + k * 0.2; f.step = null; });
    } else if (moving) {
      if (!this.moving) this.blend = 0.15;
      const dir = _a.set(vel.x / speed, 0, vel.z / speed), D = stride * duty, w = lerp(0.11, 0.07, clamp((speed - 1.5) / 3, 0, 1));
      feet.forEach((f, s) => {
        const p = (ph + s * 0.5) % 1; let along, up, pitch;
        if (p < duty) { along = D / 2 - D * p / duty; up = 0; pitch = Math.max(0, (p - duty + 0.15) / 0.15) * 0.4; }
        else { const t = (p - duty) / (1 - duty), e = ease(t); along = -D / 2 + D * e; up = lift * Math.sin(Math.PI * t ** 0.8); pitch = lerp(0.5, -0.25, e); }
        if (p < f.was) this.onStep?.(s, clamp(speed / 6, 0.3, 1));
        f.was = p;
        const x = pos.x + dir.x * along + left.x * w * (s ? -1 : 1), z = pos.z + dir.z * along + left.z * w * (s ? -1 : 1);
        _b.set(x, floorAt(x, z) + up, z);
        if (this.blend > 0) f.at.lerp(_b, 1 - this.blend / 0.15); else f.at.copy(_b);
        f.yaw = this.legYaw; f.pitch = pitch; f.step = null;
      });
      this.blend = Math.max(0, this.blend - dt);
    } else if (this.grounded) {
      this.rests(fwd, left, floorAt);
      if (this.moving || !this.wasGrounded) feet.forEach(f => { if (f.at.y - floorAt(f.at.x, f.at.z) > 0.03) f.step = { from: f.at.clone(), yaw: f.yaw, t: 0 }; else f.at.y = floorAt(f.at.x, f.at.z); });
      if (!dead && !feet.some(f => f.step)) { // step to stay balanced, or to turn
        let worst = null, most = 0.2;
        for (const f of feet) { const e = Math.hypot(f.at.x - f.rest.x, f.at.z - f.rest.z) + Math.abs(wrap(f.yaw - f.restYaw)) * 0.3; if (e > most) { most = e; worst = f; } }
        if (worst) worst.step = { from: worst.at.clone(), yaw: worst.yaw, t: 0 };
      }
      feet.forEach((f, s) => {
        if (!f.step) { f.pitch = 0; return; }
        const st = f.step; st.t = Math.min(1, st.t + dt / 0.22);
        const e = ease(st.t);
        f.at.lerpVectors(st.from, f.rest, e); f.at.y += Math.sin(Math.PI * st.t) * 0.07;
        f.yaw = st.yaw + wrap(f.restYaw - st.yaw) * e; f.pitch = Math.sin(Math.PI * st.t) * 0.2;
        if (st.t >= 1) { f.step = null; this.onStep?.(s, 0.25); }
      });
    } else { // jumping: legs tucked, reaching down when falling fast
      const reach = clamp(-this.vy / 8, 0, 1);
      feet.forEach((f, s) => {
        _b.copy(Wp[1]).addScaledVector(left, s ? -0.11 : 0.11).addScaledVector(fwd, s ? -0.12 : 0.14); _b.y -= 0.6 + 0.25 * reach;
        f.at.lerp(_b, Math.min(1, dt * 12)); f.pitch = 0.3; f.yaw = this.legYaw; f.step = null;
      });
    }
    if (!this.grounded) this.fallSpeed = -this.vy;
    this.moving = moving; this.wasGrounded = this.grounded;

    // standing on uneven ground: lower the hips until both feet reach
    if (!air) for (let k = 0; k < 2; k++) {
      let low = 0;
      feet.forEach((f, s) => { const hip = _c.copy(OFFSET[12 + s * 3]).applyQuaternion(Wq[1]).add(Wp[1]), over = hip.distanceTo(f.at) - (THIGH + SHIN) * 0.995 - (moving ? 0.06 : 0); if (over > low && f.at.y < hip.y) low = over; });
      Wp[1].y -= low;
    }

    // body and head turn to the aim; the chest is bladed a little, as when holding a rifle
    const aim = dead ? this.legYaw : this.aimYaw, pitch = dead ? -0.3 * slump : air ? (mode === 'fall' ? -0.9 : 0.1) : this.aimPitch, blade = air || dead ? 0 : 0.3 * (1 - this.sprint), breathe = Math.sin(this.t * 1.7);
    rot(Wq[2], this.legYaw + twist + wrap(aim - blade - this.legYaw - twist) * 0.5, lean * 0.8 - pitch * 0.2 + hx * 0.6, hz * 0.5);
    rot(Wq[3], aim - blade, lean * (1 - 0.5 * this.ads) - pitch * 0.4 + breathe * 0.012 + hx, -sway + hz);
    rot(Wq[4], aim - blade * 0.5, -pitch * 0.7 + hx * 0.5);
    rot(Wq[5], aim, -pitch * 0.95 + hx * 0.7);
    for (const i of [2, 3, 4, 5, 6, 9, 12, 15]) Wp[i].copy(OFFSET[i]).applyQuaternion(Wq[PARENT[i]]).add(Wp[PARENT[i]]);

    // legs reach their feet
    for (const s of [0, 1]) {
      const b = 12 + s * 3, f = feet[s], pole = _p.set(Math.sin(f.yaw), 0, Math.cos(f.yaw)).addScaledVector(left, s ? -0.15 : 0.15);
      twoBone(Wp[b], f.at, THIGH, SHIN, pole, Wp[b + 1]);
      point(Wq[b], _c.subVectors(Wp[b + 1], Wp[b]), pole);
      point(Wq[b + 1], _c.subVectors(f.at, Wp[b + 1]), pole);
      Wp[b + 2].copy(Wp[b + 1]).addScaledVector(_c.normalize(), SHIN);
      rot(Wq[b + 2], f.yaw, f.pitch);
    }

    // the gun: at the hip, at the eye when aiming, across the chest when sprinting or busy; then sway, bob and recoil
    const G = this.gun, holding = !air && !dead;
    G.obj.visible = holding && !this.scoped; // through a scope the gun would fill the view
    this.eye.set(0, 0.1, 0.08).applyQuaternion(Wq[5]).add(Wp[5]);
    const aimQ = rot(_q, aim, -pitch), gq = rot(_r, aim + 0.03, -pitch + 0.05), gp = _d.copy(G.butt).applyQuaternion(gq).negate().add(_c.set(-0.13, 0.17, 0.1).applyQuaternion(Wq[3]).add(Wp[3]));
    gp.lerp(_e.copy(G.sight).applyQuaternion(aimQ).negate().add(_c.set(0, 0, 0.3).applyQuaternion(aimQ).add(this.eye)), this.ads); gq.slerp(aimQ, this.ads);
    this.low += ((this.act || down ? 0.7 : 0) - this.low) * Math.min(1, dt * 8);
    const away = Math.max(this.sprint, this.low);
    if (away > 0.01) {
      const sq = _s.copy(Wq[3]).multiply(rot(_t, 0.9, 0.5, 0.3));
      gp.lerp(_e.set(-0.06, 0.02, 0.24).applyQuaternion(Wq[3]).add(Wp[3]), away); gq.slerp(sq, away);
    }
    const r = this.reload, tilt = r === null ? 0 : Math.sin(Math.PI * clamp(r * 1.1 - 0.05, 0, 1));
    if (tilt) { gq.multiply(rot(_t, 0.15 * tilt, -0.25 * tilt, 0.55 * tilt)); gp.y -= 0.05 * tilt; }
    const yawRate = wrap(aim - this.lastYaw) / dt, pitchRate = (pitch - this.lastPitch) / dt, k = 1 - 0.75 * this.ads;
    this.lastYaw = aim; this.lastPitch = pitch;
    const sx = spring(this.swayX, clamp(-yawRate * 0.025, -0.15, 0.15), 140, 14, dt), sy = spring(this.swayY, clamp(pitchRate * 0.025, -0.12, 0.12), 140, 14, dt);
    const kick = spring(this.kick, 0, 300, 22, dt), rise = spring(this.rise, 0, 160, 15, dt), jog = Math.sin(4 * Math.PI * ph) * 0.008 * this.mw * k;
    gq.multiply(rot(_t, sx * k, sy * k - rise, sx * 0.6 * k));
    gp.add(_c.set(sx * 0.04 * k, jog, -kick).applyQuaternion(gq));
    this.gq.copy(gq);

    // arms: on the gun; the left hand does the reload, the plates and the med kit; in the air they spread or hold the lines
    for (const s of [0, 1]) {
      const b = 6 + s * 3, at = _a.copy(G.wrist[s]).applyQuaternion(gq).add(gp), pole = _p.set(s ? -0.8 : 0.3, s ? -0.6 : -1, s ? -0.1 : 0.1).applyQuaternion(Wq[3]);
      let free = false;
      if (!holding) {
        free = true;
        const k2 = s ? -1 : 1;
        if (mode === 'fall') { at.copy(Wp[b]).addScaledVector(left, k2 * 0.5).addScaledVector(fwd, 0.15); at.y += 0.12; }
        else if (mode === 'chute') { at.copy(Wp[b]).addScaledVector(left, k2 * 0.08); at.y += 0.5; }
        else { at.copy(Wp[b]).addScaledVector(fwd, 0.12); at.y -= 0.52; }
        pole.set(0, -1, -0.3);
      } else if (!s && r !== null) at.copy(this.reloadHand(r, gq, gp, Wq[3], Wp[3]));
      else if (s && this.act?.kind === 'throw') at.copy(this.throwHand(this.act.t, at, Wp[b], Wp[3], fwd, left));
      else if (!s && this.act && this.act.kind !== 'throw') { const w = Math.sin(Math.PI * this.act.t); _g.set(0.06, -0.08 - (this.act.kind === 'heal' ? 0.25 : 0), 0.2).applyQuaternion(Wq[3]).add(Wp[3]); at.lerp(_g, w); }
      twoBone(Wp[b], at, UPPER, FORE, pole, Wp[b + 1]);
      point(Wq[b], _c.subVectors(Wp[b + 1], Wp[b]), pole);
      point(Wq[b + 1], _c.subVectors(at, Wp[b + 1]), pole);
      Wp[b + 2].copy(Wp[b + 1]).addScaledVector(_c.normalize(), FORE);
      if (free) point(Wq[b + 2], _c, fwd); else Wq[b + 2].multiplyQuaternions(gq, GRIP[s]);
    }
    const held = this.act?.kind === 'throw' && this.act.t < 0.62;
    if (held && !this._held) { this._held = new THREE.Mesh(NADE, NADEMAT); this.obj.add(this._held); }
    if (this._held) { this._held.visible = held; if (held) this._held.position.copy(Wp[11]).sub(pos); }
    if (r !== null) { // the magazine leaves with the hand, and comes back with it
      const inHand = r > 0.2 && r < 0.8, gone = r > 0.3 && r < 0.5;
      G.mag.visible = !gone;
      if (inHand) G.mag.position.copy(Wp[8]).sub(gp).applyQuaternion(_u.copy(gq).invert()).add(_c.set(0, 0.06, 0));
      else G.mag.position.copy(G.magAt);
      for (const [at, name] of SOUNDS) if (r >= at && this.sounded < at) this.onSound?.(name);
      this.sounded = r;
    } else { G.mag.visible = true; G.mag.position.copy(G.magAt); this.sounded = 0; }

    // the whole body turns: face down in free fall, swinging under the parachute, falling when dead
    let R = null, pivot = Wp[1];
    if (mode === 'fall') R = rot(_t, 0, 1.25, Math.sin(this.t * 2.1) * 0.06);
    else if (mode === 'chute') R = rot(_t, 0, 0, Math.sin(this.t * 1.1) * 0.05);
    else if (dead && this.deadT > 0.3) {
      const t = clamp((this.deadT - 0.3) / 0.55, 0, 1), a = t < 1 ? t * t * 1.5 : 1.5 - 0.06 * Math.sin(Math.min(1, (this.deadT - 0.85) * 3) * Math.PI);
      pivot = _g.copy(feet[0].at).add(feet[1].at).multiplyScalar(0.5); pivot.y -= ANKLE;
      R = _t.setFromAxisAngle(_c.crossVectors(_e.set(0, 1, 0), this.fallDir).normalize(), a);
    }
    if (R) {
      if (pivot === Wp[1]) pivot = _g.copy(Wp[1]);
      for (let i = 1; i < Wp.length; i++) { Wp[i].sub(pivot).applyQuaternion(R).add(pivot); Wq[i].premultiply(R); }
      this.eye.sub(pivot).applyQuaternion(R).add(pivot);
    }
    G.obj.position.copy(gp).sub(pos); G.obj.quaternion.copy(gq);
    this.muzzle.copy(G.muzzle).applyQuaternion(gq).add(gp);
    if (mode === 'chute') { // the canopy above, with its lines to the shoulders
      const c = this.chute, lp = c.userData.lines.geometry.attributes.position;
      c.visible = c.userData.lines.visible = true; c.position.set(0, 6.4, 0); c.rotation.set(0, this.legYaw, Math.sin(this.t * 1.1) * 0.04);
      [[2.2, 0.9], [-2.2, 0.9], [2.2, -0.9], [-2.2, -0.9]].forEach(([x, z], i) => {
        _c.set(x, 0, z).applyAxisAngle(_e.set(0, 1, 0), this.legYaw); lp.setXYZ(i * 2, _c.x, 5.6, _c.z);
        const sh = Wp[x > 0 ? 6 : 9]; lp.setXYZ(i * 2 + 1, sh.x - pos.x, sh.y - pos.y + 0.1, sh.z - pos.z);
      });
      lp.needsUpdate = true;
    } else if (this._chute) this._chute.visible = this._chute.userData.lines.visible = false;

    // world turns become each bone's own
    this.bones[1].position.copy(Wp[1]).sub(pos);
    for (let i = 1; i < this.bones.length; i++) this.bones[i].quaternion.copy(_u.copy(Wq[PARENT[i]]).invert()).multiply(Wq[i]);
    this.bones[5].scale.setScalar(this.fp ? 1e-4 : 1);
  }

  reloadHand(r, gq, gp, cq, cp) { // the left hand's place at reload progress r
    let i = 0;
    while (i < RELOAD.length - 2 && r > RELOAD[i + 1][0]) i++;
    const [a, pa] = RELOAD[i], [b, pb] = RELOAD[i + 1], t = ease(clamp((r - a) / (b - a), 0, 1)), G = this.gun;
    const place = (name, out) => {
      if (name === 'guard') return out.copy(G.wrist[0]).applyQuaternion(gq).add(gp);
      if (name === 'pouch') return out.set(0.1, -0.12, 0.18).applyQuaternion(cq).add(cp);
      return out.copy(G.magAt).add(_c.set(0.03, name === 'top' ? 0.12 : name === 'out' ? -0.26 : -0.1, name === 'top' ? -0.12 : 0)).applyQuaternion(gq).add(gp);
    };
    return place(pa, _b).lerp(place(pb, _e), t);
  }

  rests(fwd, left, floorAt) { // where the feet stand when still: apart, the left one forward
    this.feet.forEach((f, s) => {
      f.rest.copy(this.pos).addScaledVector(left, s ? -0.14 : 0.14).addScaledVector(fwd, s ? -0.08 : 0.1);
      f.rest.y = floorAt(f.rest.x, f.rest.z); f.restYaw = this.legYaw + (s ? -0.35 : 0.1);
    });
  }
}

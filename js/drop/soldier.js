// A soldier: a low-poly body on a skeleton, posed by code each frame.
// The feet step on the real ground, the gun follows the aim, and the hands stay on the gun.
import * as THREE from '../../vendor/three.js';

const V = THREE.Vector3, Q = THREE.Quaternion;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const eul = new THREE.Euler(), rot = (q, yaw, pitch = 0, roll = 0) => q.setFromEuler(eul.set(pitch, yaw, roll, 'YXZ')); // pitch > 0 tips forward
const spring = (s, to, k, c, dt) => { s.v += (k * (to - s.x) - c * s.v) * dt; s.x += s.v * dt; return s.x; };
export const ANKLE = 0.08, THIGH = 0.44, SHIN = 0.43, UPPER = 0.3, FORE = 0.28;

// name, parent, offset from the parent. The model faces +z, its left is +x.
const BONES = [
  ['root', -1, [0, 0, 0]], ['hips', 0, [0, 1, 0]], ['spine', 1, [0, 0.1, 0]], ['chest', 2, [0, 0.22, 0]], ['neck', 3, [0, 0.26, 0]], ['head', 4, [0, 0.09, 0]],
  ['armL', 3, [0.2, 0.2, 0]], ['foreL', 6, [0, -UPPER, 0]], ['handL', 7, [0, -FORE, 0]],
  ['armR', 3, [-0.2, 0.2, 0]], ['foreR', 9, [0, -UPPER, 0]], ['handR', 10, [0, -FORE, 0]],
  ['legL', 1, [0.1, -0.05, 0]], ['shinL', 12, [0, -THIGH, 0]], ['footL', 13, [0, -SHIN, 0]],
  ['legR', 1, [-0.1, -0.05, 0]], ['shinR', 15, [0, -THIGH, 0]], ['footR', 16, [0, -SHIN, 0]],
];
const PARENT = BONES.map(b => b[1]), OFFSET = BONES.map(b => new V(...b[2]));
const flat = g => g.index ? g.toNonIndexed() : g, box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 6);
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

// The rifle faces +z. Points on it, in its own frame:
const SIGHT = new V(0, 0.087, 0.02), BUTT = new V(0, -0.018, -0.35), MUZZLE = new V(0, 0.005, 0.62);
const WRIST = [new V(0.04, 0.005, 0.12), new V(-0.03, -0.02, -0.05)]; // left on the handguard, right on the grip
const _m = new THREE.Matrix4(), _x = new V(), _y = new V(), _z = new V();
function point(q, down, front) { // turns a bone so its -y runs along down, and its +z as near front as it can
  _y.copy(down).negate().normalize();
  _z.copy(front).addScaledVector(_y, -front.dot(_y)).normalize();
  _x.crossVectors(_y, _z);
  return q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}
const GRIP = [point(new Q(), new V(-0.25, -0.25, 0.93), new V(0, 1, 0)), point(new Q(), new V(0, -0.955, -0.296), new V(0, 0.3, 1))]; // how each hand turns on the gun
function gun() {
  const metal = 0x2a2c2e, poly = 0x3a3b36, dark = 0x1f2021, s = SIGHT, parts = [
    [box(0.055, 0.075, 0.32), [0, 0, 0], metal], [box(0.058, 0.064, 0.28), [0, 0.002, 0.3], poly], [box(0.028, 0.012, 0.52), [0, 0.044, 0.12], dark],
    [cyl(0.011, 0.011, 0.14).rotateX(Math.PI / 2), [0, 0.005, 0.5], metal], [cyl(0.017, 0.017, 0.06).rotateX(Math.PI / 2), [0, 0.005, 0.59], dark],
    [cyl(0.016, 0.016, 0.12).rotateX(Math.PI / 2), [0, 0.012, -0.2], metal], [box(0.045, 0.085, 0.16), [0, -0.01, -0.25], poly], [box(0.05, 0.115, 0.022), [0, -0.018, -0.34], dark],
    [box(0.032, 0.1, 0.045).rotateX(0.3), [0, -0.075, -0.06], poly], [box(0.024, 0.02, 0.05), [0, 0.057, s.z], dark],
    [box(0.046, 0.006, 0.07), [0, s.y + 0.021, s.z], dark], [box(0.046, 0.006, 0.07), [0, s.y - 0.021, s.z], dark], [box(0.006, 0.042, 0.07), [0.021, s.y, s.z], dark], [box(0.006, 0.042, 0.07), [-0.021, s.y, s.z], dark],
  ];
  const pos = [], col = [], c = new THREE.Color();
  for (const [shape, at, colour] of parts) { const p = flat(shape).translate(...at).attributes.position.array; c.set(colour); for (let i = 0; i < p.length; i++) { pos.push(p[i]); if (i % 3 === 0) col.push(c.r, c.g, c.b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const obj = new THREE.Mesh(g, MAT), mag = new THREE.Mesh(box(0.028, 0.15, 0.072).translate(0, -0.075, 0).rotateX(0.18), new THREE.MeshLambertMaterial({ color: 0x2f302c }));
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0016, 8), new THREE.MeshBasicMaterial({ color: 0xff2a1a, side: THREE.DoubleSide }));
  mag.position.set(0, -0.035, 0.09); dot.position.set(0, s.y, s.z + 0.034);
  obj.add(mag, dot); obj.castShadow = mag.castShadow = true;
  return { obj, mag };
}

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
const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _e = new V(), _f = new V(), _l = new V(), _p = new V(), _q = new Q(), _r = new Q(), _s = new Q(), _t = new Q();

export class Soldier {
  constructor(look = {}) {
    const bones = BONES.map((b, i) => { const n = new THREE.Bone(); n.position.copy(OFFSET[i]); return n; });
    PARENT.forEach((p, i) => p >= 0 && bones[p].add(bones[i]));
    this.obj = new THREE.Group();
    this.mesh = new THREE.SkinnedMesh(body({ ...LOOK, ...look }), MAT);
    this.mesh.add(bones[0]); this.mesh.bind(new THREE.Skeleton(bones));
    this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    this.gun = gun();
    this.obj.add(this.mesh, this.gun.obj);
    Object.assign(this, { bones, Wq: bones.map(() => new Q()), Wp: bones.map(() => new V()), pos: this.obj.position, eye: new V(), muzzle: new V() });
    // set by the game each frame
    Object.assign(this, { vel: new V(), vy: 0, grounded: true, aimYaw: 0, aimPitch: 0, crouch: 0, ads: 0, sprint: 0, fp: false, onStep: null });
    // memory of the animation
    Object.assign(this, { t: 0, phase: 0, legYaw: 0, turning: false, moving: false, blend: 0, mw: 0, wasGrounded: true, fallSpeed: 0, lastSpeed: 0, lastYaw: 0, lastPitch: 0, placed: false });
    this.feet = [0, 1].map(() => ({ at: new V(), rest: new V(), yaw: 0, restYaw: 0, pitch: 0, step: null, was: 0 }));
    for (const k of ['dip', 'lean', 'swayX', 'swayY', 'kick', 'rise']) this[k] = { x: 0, v: 0 };
  }

  update(dt, world) {
    if (!dt) return;
    const { Wq, Wp, pos, vel, feet } = this, speed = Math.hypot(vel.x, vel.z), crouch = this.crouch, g = gait(speed);
    const stride = g[1] * (1 - 0.25 * crouch), duty = g[2], lift = g[3] * (1 - 0.3 * crouch), moving = this.grounded && speed > 0.3;
    this.t += dt;
    if (!this.placed) this.legYaw = this.lastYaw = this.aimYaw;

    // the legs face where you go, or near where you aim; walking backwards they face the aim
    if (speed > 0.3) {
      let rel = wrap(Math.atan2(vel.x, vel.z) - this.aimYaw);
      if (Math.abs(rel) > 1.75) rel = wrap(rel + Math.PI);
      this.legYaw += wrap(this.aimYaw + clamp(rel, -1.1, 1.1) - this.legYaw) * Math.min(1, dt * 8);
      this.turning = false;
    } else {
      if (Math.abs(wrap(this.aimYaw - this.legYaw)) > 0.95) this.turning = true;
      if (this.turning) { this.legYaw += wrap(this.aimYaw - this.legYaw) * Math.min(1, dt * 5); if (Math.abs(wrap(this.aimYaw - this.legYaw)) < 0.1) this.turning = false; }
    }
    const fwd = _f.set(Math.sin(this.legYaw), 0, Math.cos(this.legYaw)), left = _l.set(fwd.z, 0, -fwd.x);

    // hips: lower when crouched, bob and sway with the steps, dip on landing
    if (moving) this.phase = (this.phase + speed / stride * dt) % 1;
    this.mw += ((moving ? 1 : 0) - this.mw) * Math.min(1, dt * 6);
    if (this.grounded && !this.wasGrounded) this.dip.v += clamp(this.fallSpeed, 0, 14) * 0.12;
    const ph = this.phase, off = lerp(0, duty, clamp((speed - 2) / 2, 0, 1)); // walking is highest over the foot, running lowest
    const bob = -g[4] * Math.cos(2 * Math.PI * (2 * ph - off)) * this.mw, sway = g[5] * Math.cos(2 * Math.PI * (ph - duty / 2)) * this.mw;
    const accel = (speed - this.lastSpeed) / dt; this.lastSpeed = speed;
    const lean = spring(this.lean, g[6] * (1 - 0.6 * this.ads) + crouch * 0.18 + clamp(accel * 0.012, -0.12, 0.12) * this.mw, 60, 12, dt);
    const twist = Math.sin(2 * Math.PI * ph) * 0.1 * this.mw;
    Wp[1].set(pos.x, pos.y + lerp(0.98, 0.7, crouch) - 0.04 * this.mw * Math.min(1, speed / 4) + bob - spring(this.dip, 0, 180, 16, dt), pos.z)
      .addScaledVector(left, sway + Math.sin(this.t * 0.7) * 0.012 * (1 - this.mw));
    rot(Wq[1], this.legYaw + twist, lean * 0.35, sway * 2);

    // feet
    const floorAt = (x, z) => world.floor(x, z, pos.y + 0.3) + ANKLE;
    if (!this.placed) { this.rests(fwd, left, floorAt); feet.forEach(f => { f.at.copy(f.rest); f.yaw = f.restYaw; }); this.placed = true; }
    if (moving) {
      if (!this.moving) this.blend = 0.15;
      const dir = _a.set(vel.x / speed, 0, vel.z / speed), D = stride * duty, w = lerp(0.11, 0.07, clamp((speed - 1.5) / 3, 0, 1));
      feet.forEach((f, s) => {
        const p = (ph + s * 0.5) % 1; let along, up, pitch;
        if (p < duty) { along = D / 2 - D * p / duty; up = 0; pitch = Math.max(0, (p - duty + 0.15) / 0.15) * 0.4; }
        else { const t = (p - duty) / (1 - duty), e = t * t * (3 - 2 * t); along = -D / 2 + D * e; up = lift * Math.sin(Math.PI * t ** 0.8); pitch = lerp(0.5, -0.25, e); }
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
      if (!feet.some(f => f.step)) { // step to stay balanced, or to turn
        let worst = null, most = 0.2;
        for (const f of feet) { const e = Math.hypot(f.at.x - f.rest.x, f.at.z - f.rest.z) + Math.abs(wrap(f.yaw - f.restYaw)) * 0.3; if (e > most) { most = e; worst = f; } }
        if (worst) worst.step = { from: worst.at.clone(), yaw: worst.yaw, t: 0 };
      }
      feet.forEach((f, s) => {
        if (!f.step) { f.pitch = 0; return; }
        const st = f.step; st.t = Math.min(1, st.t + dt / 0.22);
        const e = st.t * st.t * (3 - 2 * st.t);
        f.at.lerpVectors(st.from, f.rest, e); f.at.y += Math.sin(Math.PI * st.t) * 0.07;
        f.yaw = st.yaw + wrap(f.restYaw - st.yaw) * e; f.pitch = Math.sin(Math.PI * st.t) * 0.2;
        if (st.t >= 1) { f.step = null; this.onStep?.(s, 0.25); }
      });
    } else { // in the air: legs tucked, reaching down when falling fast
      const reach = clamp(-this.vy / 8, 0, 1);
      feet.forEach((f, s) => {
        _b.copy(Wp[1]).addScaledVector(left, s ? -0.11 : 0.11).addScaledVector(fwd, s ? -0.12 : 0.14); _b.y -= 0.6 + 0.25 * reach;
        f.at.lerp(_b, Math.min(1, dt * 12)); f.pitch = 0.3; f.yaw = this.legYaw; f.step = null;
      });
    }
    if (!this.grounded) this.fallSpeed = -this.vy;
    this.moving = moving; this.wasGrounded = this.grounded;

    // standing on uneven ground: lower the hips until both feet reach
    for (let k = 0; k < 2; k++) {
      let low = 0;
      feet.forEach((f, s) => { const hip = _c.copy(OFFSET[12 + s * 3]).applyQuaternion(Wq[1]).add(Wp[1]), over = hip.distanceTo(f.at) - (THIGH + SHIN) * 0.995 - (moving ? 0.06 : 0); if (over > low && f.at.y < hip.y) low = over; });
      Wp[1].y -= low;
    }

    // body and head turn to the aim; the chest is bladed a little, as when holding a rifle
    const aim = this.aimYaw, pitch = this.aimPitch, blade = 0.3 * (1 - this.sprint), breathe = Math.sin(this.t * 1.7);
    rot(Wq[2], this.legYaw + twist + wrap(aim - blade - this.legYaw - twist) * 0.5, lean * 0.8 - pitch * 0.2);
    rot(Wq[3], aim - blade, lean * (1 - 0.5 * this.ads) - pitch * 0.4 + breathe * 0.012, -sway);
    rot(Wq[4], aim - blade * 0.5, -pitch * 0.7);
    rot(Wq[5], aim, -pitch * 0.95);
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

    // the gun: at the hip, at the eye when aiming, across the chest when sprinting; then sway, bob and recoil
    this.eye.set(0, 0.1, 0.08).applyQuaternion(Wq[5]).add(Wp[5]);
    const aimQ = rot(_q, aim, -pitch), gq = rot(_r, aim + 0.03, -pitch + 0.05), gp = _d.copy(BUTT).applyQuaternion(gq).negate().add(_c.set(-0.13, 0.17, 0.1).applyQuaternion(Wq[3]).add(Wp[3]));
    gp.lerp(_e.copy(SIGHT).applyQuaternion(aimQ).negate().add(_c.set(0, 0, 0.3).applyQuaternion(aimQ).add(this.eye)), this.ads); gq.slerp(aimQ, this.ads);
    if (this.sprint > 0.01) {
      const sq = _s.copy(Wq[3]).multiply(rot(_t, 0.9, 0.5, 0.3));
      gp.lerp(_e.set(-0.06, 0.02, 0.24).applyQuaternion(Wq[3]).add(Wp[3]), this.sprint); gq.slerp(sq, this.sprint);
    }
    const yawRate = wrap(aim - this.lastYaw) / dt, pitchRate = (pitch - this.lastPitch) / dt, k = 1 - 0.75 * this.ads;
    this.lastYaw = aim; this.lastPitch = pitch;
    const sx = spring(this.swayX, clamp(-yawRate * 0.025, -0.15, 0.15), 140, 14, dt), sy = spring(this.swayY, clamp(pitchRate * 0.025, -0.12, 0.12), 140, 14, dt);
    const kick = spring(this.kick, 0, 300, 22, dt), rise = spring(this.rise, 0, 160, 15, dt), jog = Math.sin(4 * Math.PI * ph) * 0.008 * this.mw * k;
    gq.multiply(rot(_t, sx * k, sy * k - rise, sx * 0.6 * k));
    gp.add(_c.set(sx * 0.04 * k, jog, -kick).applyQuaternion(gq));
    this.gun.obj.position.copy(gp).sub(pos); this.gun.obj.quaternion.copy(gq);
    this.muzzle.copy(MUZZLE).applyQuaternion(gq).add(gp);

    // arms reach the gun
    for (const s of [0, 1]) {
      const b = 6 + s * 3, at = _a.copy(WRIST[s]).applyQuaternion(gq).add(gp), pole = _p.set(s ? -0.8 : 0.3, s ? -0.6 : -1, s ? -0.1 : 0.1).applyQuaternion(Wq[3]);
      twoBone(Wp[b], at, UPPER, FORE, pole, Wp[b + 1]);
      point(Wq[b], _c.subVectors(Wp[b + 1], Wp[b]), pole);
      point(Wq[b + 1], _c.subVectors(at, Wp[b + 1]), pole);
      Wp[b + 2].copy(Wp[b + 1]).addScaledVector(_c.normalize(), FORE);
      Wq[b + 2].multiplyQuaternions(gq, GRIP[s]);
    }

    // world turns become each bone's own
    this.bones[1].position.copy(Wp[1]).sub(pos);
    for (let i = 1; i < this.bones.length; i++) this.bones[i].quaternion.copy(_t.copy(Wq[PARENT[i]]).invert()).multiply(Wq[i]);
    this.bones[5].scale.setScalar(this.fp ? 1e-4 : 1);
  }

  rests(fwd, left, floorAt) { // where the feet stand when still: apart, the left one forward
    this.feet.forEach((f, s) => {
      f.rest.copy(this.pos).addScaledVector(left, s ? -0.14 : 0.14).addScaledVector(fwd, s ? -0.08 : 0.1);
      f.rest.y = floorAt(f.rest.x, f.rest.z); f.restYaw = this.legYaw + (s ? -0.35 : 0.1);
    });
  }
}

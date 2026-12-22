// Cars, helicopters and boats: their shapes, seats and how they move. The game puts people in the seats, and hurts them.
// Each faces +z, its left is +x, and y = 0 is where it stands on the ground.
import * as THREE from '../../vendor/three.js';
import { time } from './look.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export const KINDS = {
  car: {
    name: 'car', hp: 700, seats: ['Driver', 'Front seat', 'Back left', 'Back right'],
    seatAt: [[0.42, 0.95, 0.2], [-0.42, 0.95, 0.2], [0.42, 0.98, -0.85], [-0.42, 0.98, -0.85]], seatYaw: [0, 0, 0, 0],
    hands: [0.42, 1.28, 0.66], // the wheel
    hull: [0.45, -0.45].flatMap(x => [-1.45, 0, 1.45].map(z => [x, 0.55, z, 0.66])), // the body below the windows: people above it can be shot
    rings: [[0, 1.1, 1.1], [0, -1.1, 1.1]], // circles that bump into walls, trees and people: x, z, r
  },
  heli: {
    name: 'helicopter', hp: 900, seats: ['Pilot', 'Front seat', 'Left door', 'Right door'],
    seatAt: [[0.42, 1.0, 1.05], [-0.42, 1.0, 1.05], [0.62, 1.0, -0.45], [-0.62, 1.0, -0.45]], seatYaw: [0, 0, Math.PI / 2, -Math.PI / 2], // the back seats look out of the open doors
    hands: [0.42, 1.2, 1.5], // the stick
    hull: [[0, 0.65, 0.6, 0.85], [0, 0.65, -0.6, 0.85], [0, 1.1, 1.75, 0.7], [0, 1.3, -2.8, 0.55], [0, 1.4, -4.4, 0.45], [0, 1.6, -5.8, 0.5]],
    rings: [[0, 0.2, 1.9], [0, -3.4, 0.7]],
  },
  boat: {
    name: 'boat', hp: 600, seats: ['Skipper', 'Front seat', 'Left side', 'Right side'],
    seatAt: [[0.4, 0.95, -0.9], [-0.4, 0.95, 0.7], [0.5, 0.95, -0.05], [-0.5, 0.95, -0.05]], seatYaw: [0, 0, Math.PI / 2, -Math.PI / 2],
    hands: [0.4, 1.2, -0.3],
    hull: [[0, 0.4, -1.3, 0.75], [0, 0.4, 0, 0.8], [0, 0.4, 1.3, 0.65]],
    rings: [[0, 1.4, 1], [0, -1.3, 1.1]],
  },
};

// ---------- shapes ----------
const mats = new Map(), mat = c => mats.get(c) ?? mats.set(c, new THREE.MeshLambertMaterial({ color: c })).get(c);
export const BURNT = new THREE.MeshLambertMaterial({ color: 0x23201d });
const PAINTED = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), GLASS = new THREE.MeshBasicMaterial({ color: 0xdfeaf0, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _c = new THREE.Color();
function builder(g) { // the parts that never move are joined into one mesh with colours at the corners: one draw for the whole body
  const pos = [], nor = [], col = [];
  const add = (geo, color, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const q = geo.index ? geo.toNonIndexed() : geo.clone();
    q.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s));
    pos.push(...q.attributes.position.array); nor.push(...q.attributes.normal.array); _c.set(color);
    for (let i = 0; i < q.attributes.position.count; i++) col.push(_c.r, _c.g, _c.b);
  };
  add.done = () => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(geo, PAINTED); m.castShadow = m.receiveShadow = true; g.add(m);
  };
  return add;
}
const part = (g, geo, color, x, y, z) => { const m = new THREE.Mesh(geo, color === null ? GLASS : mat(color)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
const PAINT = [0x5d6243, 0x8a7d5c, 0x4f5559, 0x6b4f3a];

function makeCar(paint) { // an open four-seat off-roader with a roll bar
  const g = new THREE.Group(), add = builder(g), dark = 0x24262a, trim = 0x3a3c3e;
  add(box(1.9, 0.5, 4.1), paint, 0, 0.78, 0); // the tub
  add(box(1.86, 0.32, 1.45), paint, 0, 1.1, 1.3); // the bonnet
  add(box(1.7, 0.18, 0.6), dark, 0, 0.86, 2.08); // the grille and bumper
  add(box(2.0, 0.12, 0.32), trim, 0, 0.6, 2.15);
  add(box(2.0, 0.12, 0.3), trim, 0, 0.6, -2.12);
  for (const x of [0.62, -0.62]) add(box(0.26, 0.14, 0.05), 0xe8e2c8, x, 1.08, 2.04); // lamps
  add(box(1.86, 0.06, 0.08), dark, 0, 1.74, 0.52, -0.35);
  for (const x of [0.88, -0.88]) { add(box(0.07, 0.95, 0.07), dark, x, 1.5, -0.35); add(box(0.07, 0.07, 1.3), dark, x, 1.96, -0.35); add(box(0.07, 0.07, 1.0), dark, x, 1.55, -1.3, -0.75); } // roll bar
  add(box(1.83, 0.07, 0.07), dark, 0, 1.96, 0.3); add(box(1.83, 0.07, 0.07), dark, 0, 1.96, -1.0);
  for (const [x, z] of [[0.42, 0.15], [-0.42, 0.15], [0.42, -0.9], [-0.42, -0.9]]) { add(box(0.5, 0.14, 0.5), 0x3b3a34, x, 0.86, z); add(box(0.5, 0.55, 0.12), 0x3b3a34, x, 1.15, z - 0.3); } // seats
  add(cyl(0.36, 0.36, 0.25, 14), dark, 0, 1.25, -2.18, Math.PI / 2); // spare wheel
  add.done();
  part(g, box(1.8, 0.48, 0.04), null, 0, 1.5, 0.6).rotation.x = -0.35; // the windscreen: glass you see through from the seat
  const steer = part(g, cyl(0.18, 0.18, 0.04, 12), dark, 0.42, 1.28, 0.66); steer.rotation.x = -1.1; // it turns about its own tilted axis
  const wheels = [];
  for (const [x, z] of [[0.95, 1.35], [-0.95, 1.35], [0.95, -1.35], [-0.95, -1.35]]) {
    const w = new THREE.Group(); w.position.set(x, 0.42, z); g.add(w);
    const t = new THREE.Mesh(cyl(0.42, 0.42, 0.3, 14).rotateZ(Math.PI / 2), mat(0x1c1d1e)); t.castShadow = true; w.add(t);
    t.add(new THREE.Mesh(box(0.31, 0.18, 0.18), mat(0x6c6e70))); // the hub turns with the tyre
    wheels.push(w);
  }
  g.userData = { wheels, steer };
  return g;
}

function makeHeli(paint) { // a light helicopter with open doors
  const g = new THREE.Group(), add = builder(g), dark = 0x26292c;
  const shell = (p0, pl, t0, tl) => new THREE.SphereGeometry(1.15, 18, 12, p0, pl, t0, tl).scale(0.95, 0.85, 1.55); // the cabin: a roof, a belly and a back, glass in front, the sides open for the doors
  add(shell(0, 7, 0, 0.6), paint, 0, 1.25, 0.15); add(shell(0, 7, 2.15, 1), paint, 0, 1.25, 0.15); add(shell(Math.PI + 0.7, Math.PI - 1.4, 0.6, 1.55), paint, 0, 1.25, 0.15);
  add(box(1.9, 0.12, 2.6), dark, 0, 0.5, 0.1); // the floor
  add(cyl(0.32, 0.18, 4.6, 10), paint, 0, 1.45, -3.6, Math.PI / 2); // the tail boom
  add(box(0.12, 1.2, 0.7), paint, 0, 2.0, -5.85, 0.25); // the fin
  add(box(1.5, 0.08, 0.5), paint, 0, 1.45, -5.2);
  add(box(0.9, 0.5, 1.4), paint, 0, 2.28, -0.3); // engine
  add(cyl(0.09, 0.09, 0.5), dark, 0, 2.72, -0.1); // the mast
  for (const x of [0.75, -0.75]) { // skids
    add(cyl(0.05, 0.05, 3.2, 6), dark, x, 0.06, 0.15, Math.PI / 2);
    for (const z of [0.9, -0.7]) add(cyl(0.04, 0.04, 0.55, 6), dark, x * 0.85, 0.32, z, 0, 0, x > 0 ? 0.35 : -0.35);
  }
  for (const [x, z] of [[0.42, 1.05], [-0.42, 1.05]]) { add(box(0.48, 0.12, 0.46), 0x3b3a34, x, 0.9, z); add(box(0.48, 0.55, 0.1), 0x3b3a34, x, 1.2, z - 0.27); }
  add(box(1.5, 0.12, 0.55), 0x3b3a34, 0, 0.9, -0.45); add(box(0.1, 0.55, 0.55), 0x3b3a34, 0, 1.2, -0.45); // the back bench, back to back
  add.done();
  part(g, shell(0.7, Math.PI - 1.4, 0.6, 1.55), null, 0, 1.25, 0.15); // the nose glass
  const rotor = new THREE.Group(); rotor.position.set(0, 2.95, -0.1); g.add(rotor);
  for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(box(0.28, 0.05, 4.9).translate(0, 0, 2.45), mat(dark)); b.rotation.y = k * Math.PI * 2 / 3; b.castShadow = true; rotor.add(b); }
  const tail = new THREE.Group(); tail.position.set(0.12, 2.1, -5.95); g.add(tail);
  for (let k = 0; k < 2; k++) { const b = new THREE.Mesh(box(0.04, 1.3, 0.14), mat(dark)); b.rotation.x = k * Math.PI / 2; tail.add(b); }
  g.userData = { rotor, tail };
  return g;
}

function makeBoat(paint) { // an open launch with a pointed bow and a motor at the back
  const g = new THREE.Group(), add = builder(g), dark = 0x26292c, wood = 0x8a6a48;
  add(box(1.9, 0.16, 3.4), dark, 0, 0.22, -0.3); // the bottom
  for (const x of [0.98, -0.98]) add(box(0.14, 0.55, 3.5), paint, x, 0.5, -0.3);
  add(box(2.1, 0.55, 0.14), paint, 0, 0.5, -2.02);
  for (const x of [0.51, -0.51]) add(box(0.14, 0.55, 1.75), paint, x, 0.5, 2.14, 0, x > 0 ? -0.58 : 0.58, 0); // the bow
  add(box(1.0, 0.16, 1.0), dark, 0, 0.22, 1.85);
  for (const x of [0.98, -0.98]) add(box(0.2, 0.07, 3.5), wood, x, 0.8, -0.3);
  for (const [x, , z] of KINDS.boat.seatAt) add(box(0.5, 0.45, 0.45), 0x3b3a34, x, 0.52, z - (x * z ? 0 : 0.1)); // benches
  add(box(0.5, 0.75, 0.3), 0x4a4f55, 0.4, 0.65, -0.3); // the helm
  add(box(0.45, 0.6, 0.45), dark, 0, 0.85, -2.3); add(box(0.12, 0.8, 0.12), dark, 0, 0.3, -2.3); // the motor
  add.done();
  g.userData = {};
  return g;
}

export function makeRide(kind, x, y, z, yaw, k = 0) {
  const T = KINDS[kind], mesh = kind === 'car' ? makeCar(PAINT[k % PAINT.length]) : kind === 'boat' ? makeBoat([0x8a3f2a, 0x2f4f5c, 0xd8d2c0][k % 3]) : makeHeli([0x55604a, 0x4c5358, 0x7a6b52][k % 3]);
  mesh.traverse(m => { if (m.isMesh) m.userData.paint = m.material; });
  const R = { kind, T, mesh, home: { x, y, z, yaw }, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw, speed: 0, steer: 0, vy: 0, hp: T.hp, crew: [null, null, null, null], dead: 0, wait: 0, landed: true, spin: 0, smoke: 0, pitch: 0, roll: 0, hull: T.hull.map(() => new THREE.Vector3()) };
  reset(R);
  return R;
}
export function reset(R) { // back home, as new
  R.flares = R.kind === 'heli' ? 3 : 0; R.flareT = 0;
  const h = R.home;
  Object.assign(R, { yaw: h.yaw, speed: 0, steer: 0, vy: 0, hp: R.T.hp, dead: 0, wait: 0, landed: true, spin: 0, pitch: 0, roll: 0 });
  R.pos.set(h.x, h.y, h.z); R.vel.set(0, 0, 0); R.crew.fill(null);
  R.mesh.visible = true; R.mesh.traverse(m => { if (m.isMesh) m.material = m.userData.paint; });
  place(R);
}
export const point = (R, l, o) => o.set(l[0], l[1], l[2]).applyEuler(R.mesh.rotation).add(R.pos); // a point of the ride, in the world
export function place(R) {
  R.mesh.position.copy(R.pos); R.mesh.rotation.set(R.pitch, R.yaw, R.roll, 'YXZ');
  R.T.hull.forEach((h, i) => point(R, h, R.hull[i]));
}

// ---------- moving ----------
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
// c: the driver's controls, or null. Gives back how hard it hit something (m/s), for the game to turn into damage.
export function drive(R, dt, c, world) {
  const p = R.pos, fx = Math.sin(R.yaw), fz = Math.cos(R.yaw), lx = fz, lz = -fx;
  const at = (f, l) => world.floor(p.x + fx * f + lx * l, p.z + fz * f + lz * l, p.y + 1.2);
  const hf = at(1.35, 0), hb = at(-1.35, 0), hl = at(0, 0.9), hr = at(0, -0.9), on = p.y - Math.max(hf, hb, world.floor(p.x, p.z, p.y + 1.2)) < 0.25;
  const gas = c ? clamp(c.az || 0, -1, 1) : 0, turn = c ? clamp(c.ax || 0, -1, 1) : 0, hand = !c || !!c.up, wet = world.height(p.x, p.z) < -1.2;
  let acc = 0;
  if (on && !wet) {
    if (hand) acc = -Math.sign(R.speed) * Math.min(Math.abs(R.speed) / dt, 14);
    else if (gas > 0.1) acc = R.speed < -0.5 ? 16 * gas : 9 * gas * (1 - R.speed / (c.run ? 34 : 28));
    else if (gas < -0.1) acc = R.speed > 0.5 ? 16 * gas : 6 * gas * (1 + R.speed / 9);
    else acc = -Math.sign(R.speed) * Math.min(Math.abs(R.speed) / dt, 2.2);
    if (!hand || Math.abs(R.speed) > 1) acc -= clamp((hf - hb) / 2.7, -0.8, 0.8) * 9.8; // uphill slows, downhill pulls; the handbrake holds it still
  }
  if (wet) R.speed *= Math.exp(-dt * 3);
  R.speed = clamp(R.speed + acc * dt, -10, 36);
  R.steer += (turn * 0.55 * (1 - Math.min(0.6, Math.abs(R.speed) / 40)) - R.steer) * Math.min(1, dt * 6);
  if (on) R.yaw -= R.speed * Math.tan(R.steer) / 2.7 * dt;
  const ox = p.x, oz = p.z, oy = p.y;
  p.x += Math.sin(R.yaw) * R.speed * dt; p.z += Math.cos(R.yaw) * R.speed * dt;
  let bump = 0;
  for (const [x, z, r] of R.T.rings) { // walls and trees push it back
    _a.set(p.x + Math.sin(R.yaw) * z + Math.cos(R.yaw) * x, p.y + 0.3, p.z + Math.cos(R.yaw) * z - Math.sin(R.yaw) * x); _b.copy(_a);
    if (Math.abs(R.speed) > 5) world.ram(_a, r + 0.2);
    world.push(_b, r, 1.2);
    const dx = _b.x - _a.x, dz = _b.z - _a.z;
    if (dx || dz) { p.x += dx; p.z += dz; bump = Math.max(bump, Math.abs(R.speed)); }
  }
  if (world.floor(p.x, p.z, oy + 0.8) - oy > 0.8) { p.x = ox; p.z = oz; bump = Math.max(bump, Math.abs(R.speed)); } // a step too high: like a wall
  if (bump) R.speed *= -0.25;
  const floor = world.floor(p.x, p.z, p.y + 0.8);
  let fall = 0;
  if (p.y > floor + 0.05) { R.vy -= 17 * dt; p.y += R.vy * dt; } // over a crest, or off a ledge
  if (p.y <= floor + 0.05) { fall = Math.max(0, -R.vy - 9); p.y = floor; R.vy = 0; }
  R.pitch += (-Math.atan2(hf - hb, 2.7) - R.pitch) * Math.min(1, dt * 8);
  R.roll += (Math.atan2(hl - hr, 1.8) - R.roll) * Math.min(1, dt * 8);
  R.vel.set(Math.sin(R.yaw) * R.speed, R.vy, Math.cos(R.yaw) * R.speed);
  const W = R.mesh.userData.wheels;
  for (const w of W) w.children[0].rotation.x += R.speed / 0.42 * dt;
  W[0].rotation.y = W[1].rotation.y = -R.steer;
  R.mesh.userData.steer.rotation.y = -R.steer * 3;
  place(R);
  return Math.max(bump > 7 ? bump : 0, fall);
}

// A boat rides the waves the water draws. It turns when it moves, and stops against the shore and the jetties.
const wave = (x, z) => Math.sin(x * 0.045 + time.value * 0.9) * 0.3 + Math.cos(z * 0.06 + time.value * 1.2) * 0.22;
export function sail(R, dt, c, world) {
  const p = R.pos, gas = c ? clamp(c.az || 0, -1, 1) : 0, turn = c ? clamp(c.ax || 0, -1, 1) : 0, top = c?.run ? 22 : 17;
  const to = gas > 0 ? top * gas : 5 * gas;
  R.speed += clamp(to - R.speed, -dt * (c?.up ? 14 : gas ? 7 : 3), dt * 7);
  R.yaw -= turn * clamp(R.speed / 7, -1, 1) * 1.1 * dt;
  const ox = p.x, oz = p.z;
  p.x += Math.sin(R.yaw) * R.speed * dt; p.z += Math.cos(R.yaw) * R.speed * dt; p.y = 0;
  let bump = 0;
  for (const [x, z, r] of R.T.rings) {
    _a.set(p.x + Math.sin(R.yaw) * z + Math.cos(R.yaw) * x, 0.3, p.z + Math.cos(R.yaw) * z - Math.sin(R.yaw) * x); _b.copy(_a);
    world.push(_b, r, 1.2);
    const dx = _b.x - _a.x, dz = _b.z - _a.z;
    if (dx || dz) { p.x += dx; p.z += dz; bump = Math.max(bump, Math.abs(R.speed)); }
    if (world.height(_a.x, _a.z) > -0.7) { p.x = ox; p.z = oz; bump = Math.max(bump, Math.abs(R.speed)); } // aground
  }
  if (bump) R.speed *= -0.2;
  p.y = wave(p.x, p.z) + 0.04;
  R.pitch = -Math.min(0.09, Math.max(0, R.speed) * 0.006); R.roll += (turn * R.speed * 0.008 - R.roll) * Math.min(1, dt * 4);
  R.vel.set(Math.sin(R.yaw) * R.speed, 0, Math.cos(R.yaw) * R.speed);
  place(R);
  return bump > 9 ? bump : 0;
}

// The helicopter flies where the pilot looks: forward, back and to the sides, up with jump, down with crouch.
export function fly(R, dt, c, P, world) {
  const p = R.pos, v = R.vel, on = !!c;
  R.spin += ((on ? 1 : R.landed ? 0 : 0.6) - R.spin) * Math.min(1, dt * (on ? 0.9 : 0.3)); // the rotor takes a while to come up to speed
  let tx = 0, tz = 0, ty = R.landed ? 0 : -4;
  if (on && R.spin > 0.75) {
    R.yaw += wrap(P.yaw - R.yaw) * Math.min(1, dt * 1.8);
    const top = R.landed ? 4 : c.run ? 68 : 46;
    tx = c.mx * top; tz = c.mz * top; ty = (c.up ? 11 : 0) - (c.down ? 9 : 0);
  }
  v.x += (tx - v.x) * Math.min(1, dt * 0.9); v.z += (tz - v.z) * Math.min(1, dt * 0.9); v.y += (ty - v.y) * Math.min(1, dt * 1.6);
  if (R.spin < 0.5 && !R.landed) v.y -= 9.8 * dt * (1 - R.spin * 2); // no lift: it drops
  p.addScaledVector(v, dt);
  let hit = 0;
  _a.set(p.x, p.y + 1.2, p.z); _b.copy(_a); world.push(_b, 2.2, 2.2);
  if (_b.x !== _a.x || _b.z !== _a.z) { p.x += _b.x - _a.x; p.z += _b.z - _a.z; hit = Math.hypot(v.x, v.z); v.x *= -0.3; v.z *= -0.3; }
  const g = world.floor(p.x, p.z, p.y + 0.6);
  if (p.y < g) { hit = Math.max(hit, -v.y); p.y = g; v.y = Math.max(0, v.y); v.x *= 0.5; v.z *= 0.5; }
  p.y = Math.min(p.y, g + 420);
  R.landed = p.y - g < 0.12;
  const fwd = Math.sin(R.yaw) * v.x + Math.cos(R.yaw) * v.z, side = Math.cos(R.yaw) * v.x - Math.sin(R.yaw) * v.z;
  R.pitch += (clamp(fwd * 0.006, -0.35, 0.35) * (R.landed ? 0 : 1) - R.pitch) * Math.min(1, dt * 3); // nose down going forward, banking into the sideways drift
  R.roll += (clamp(-side * 0.012, -0.4, 0.4) * (R.landed ? 0 : 1) - R.roll) * Math.min(1, dt * 3);
  R.speed = Math.hypot(v.x, v.z);
  R.mesh.userData.rotor.rotation.y += dt * 28 * R.spin; R.mesh.userData.tail.rotation.x += dt * 50 * R.spin;
  place(R);
  return hit > 9 ? hit : 0;
}

// The Gunship: a grey four-engine transport with guns out of both sides and a bomb bay. Its nose points along +z.
import * as THREE from '../../vendor/three.js';
import { kit, loft, foil, cracks, materials, detail, DISC } from './rides.js';

export const SEATS = ['Pilot', 'Left cannon', 'Right cannon', 'Bombs', 'Engineer'];
export const SEAT_AT = [[0, 1.2, 11.5], [2, 0, 4], [-2, 0, 4], [0, -1.8, -2], [0, 2.6, -4]]; // +x is the left side
export const GUN_AT = [[0, -1.6, 12], [3.4, -0.4, 4], [-3.4, -0.4, 4], [0, -2.4, -2], [0, 2.8, -4]];
// balls that bullets and blasts can hit, in the ship's own space: body, tail, then the wing out to each tip
export const HULL = [[0, 0, 11, 2.4], [0, 0, 6, 2.6], [0, 0, 0, 2.6], [0, 0, -6, 2.6], [0, 0.6, -11, 2.2], [0, 3.5, -15, 2.2],
  ...[5, 10, 15, 19.5].flatMap(x => [[x, 2.4, 1.5, 2.2], [-x, 2.4, 1.5, 2.2]])];
export const BOMB = new THREE.CylinderGeometry(0.25, 0.25, 1.4, 8).rotateX(Math.PI / 2);

const _m = new THREE.Matrix4();
export const ENGINE = [6.5, 1.9, 3]; // where it smokes and burns

export function makeShip(low = false) {
  const g = new THREE.Group(), K = kit(low, 4), n = K.n, add = K.batch(), fine = K.batch(), lamp = K.batch(), glass = K.batch(), mark = K.decals(), P = Math.PI;
  const grey = 0x80878c, pale = 0x969da1, deep = 0x6b7277, dark = 0x484e53, black = 0x1b1d20, steel = 0x8b9095, olive = 0x55604a, soot = 0x4d4640, rubber = 0x1b1c1d;
  // the fuselage, as one skin from the nose to the tail cone
  const body = [[-17, 0.45, 0.55, 1.45], [-16, 0.72, 0.12, 1.68], [-15, 1.0, -0.35, 1.9], [-13.5, 1.38, -0.9, 2.05], [-12, 1.75, -1.4, 2.15], [-10.5, 2.02, -1.85, 2.19], [-9, 2.2, -2.2, 2.2], [-6, 2.2, -2.2, 2.2], [-3, 2.2, -2.2, 2.2], [0, 2.2, -2.2, 2.2], [3, 2.2, -2.2, 2.2], [6, 2.2, -2.2, 2.2], [8, 2.2, -2.2, 2.2], [9.3, 2.19, -2.19, 2.19], [10.5, 2.15, -2.15, 2.15], [11.5, 1.98, -2.02, 1.93], [12.3, 1.75, -1.85, 1.6], [13, 1.42, -1.6, 1.22], [13.5, 1.05, -1.3, 0.8], [13.9, 0.62, -0.98, 0.34], [14.1, 0.1, -0.55, -0.2]];
  add(loft(body, { seg: n(36, 16), cap: true }), grey);
  const nose = z => { const i = Math.max(1, body.findIndex(s => s[0] >= z)), a = body[i - 1], b = body[i], t = (z - a[0]) / (b[0] - a[0]); return a.map((v, k) => v + (b[k] - v) * t); };
  const skin = (zs, grow, a0, a1, col, seg) => add(loft(zs.map(z => { const [, w, y0, y1] = nose(z); return [z, w * grow, y0 * grow, y1 * grow]; }), { a0, a1, seg }), col);
  skin([-12, -10.5, -9, -6, -3, 0, 3, 6, 8, 9.3, 10.5, 11.5], 1.006, P * 1.3, P * 1.7, pale, n(10, 4)); // a pale belly
  skin([12.3, 13, 13.5, 13.9, 14.1], 1.008, 0, P * 2, dark, n(36, 16)); // the radome
  for (const z of n([-9, -5.5, -2, 1.5, 5, 8.5], [-9, -2, 5])) add(loft([[z, 2.212, -2.212, 2.212], [z + 0.06, 2.212, -2.212, 2.212]], { seg: n(36, 16) }), deep); // panel joints
  // cockpit windows: panes over the nose with their frames between, and two low ones by the pilot's feet
  const panes = (zs, a0, a1, col, grow = 1.02) => glass(loft(zs.map(z => { const [, w, y0, y1] = nose(z); return [z, w * grow, y0 * grow, y1 * grow + 0.02]; }), { a0, a1, seg: n(5, 3) }), col);
  for (let i = 0; i < 4; i++) panes([11.25, 11.8, 12.4], P * (0.16 + 0.17 * i) + 0.025, P * (0.16 + 0.17 * (i + 1)) - 0.025, 0x25414f);
  for (const a of [0.2, 0.68]) panes([12.52, 12.95], P * a, P * (a + 0.12), 0x25414f, 1.025);
  for (const [a0, a1] of [[-0.14, -0.04], [1.04, 1.14]]) panes([11.5, 12.1], P * a0, P * a1, 0x25414f);
  for (let i = 0; i <= 4; i++) { const a = P * (0.16 + 0.17 * i); add.path([11.15, 11.8, 12.45].map(z => { const [, w, y0, y1] = nose(z); return [Math.cos(a) * w * 1.03, (y0 + y1) / 2 + Math.sin(a) * ((y1 - y0) / 2 * 1.03 + 0.02), z]; }), 0.05, deep); }
  for (const x of [1, -1]) {
    for (let z = -5; z <= 9; z += n(2.8, 5.6)) { add.ring(0.27, 0.045, dark, x * 2.2, 0.55, z, 0, P / 2); glass.cyl(0.23, 0.23, 0.06, 0x25414f, x * 2.19, 0.55, z, 0, 0, P / 2); }
    add.round(0.08, 1.95, 1.05, deep, x * 2.19, -0.35, -6.2); fine.box(0.1, 0.04, 1.1, dark, x * 2.19, 0.65, -6.2); fine.box(0.1, 2, 0.04, dark, x * 2.19, -0.35, -5.65); fine.box(0.1, 2, 0.04, dark, x * 2.19, -0.35, -6.75); // jump doors
    glass.cyl(0.2, 0.2, 0.04, 0x25414f, x * 2.24, 0.2, -6.2, 0, 0, P / 2); fine.box(0.06, 0.08, 0.25, steel, x * 2.25, -0.3, -5.9);
    add(loft([[-2.8, 0.08, -1.65, -1.35], [-1.9, 0.62, -2.2, -0.98], [-0.8, 0.78, -2.32, -0.88], [0.8, 0.78, -2.32, -0.88], [1.9, 0.62, -2.2, -0.98], [2.9, 0.08, -1.65, -1.35]], { seg: n(18, 8), x: x * 1.75 }), grey); // bulges that hold the main wheels
    add(new THREE.SphereGeometry(0.5, n(16, 8), n(10, 5)), deep, x * 2.05, 0.25, 7.4); glass.ball(0.36, 0x25414f, x * 2.34, 0.25, 7.4); // the observer's blister
    const flat = x * P / 2, at = 2.235;
    mark('badge', 1.5, 1.5, x * at, 0.1, -3.4, 0, flat); mark('gunship', 2.6, 1.3, x * at, 0.35, -8, 0, flat);
    mark('rescue', 2.2, 0.55, x * at, -0.5, 9.2, 0, flat); mark('hazard', 1.1, 0.27, x * at, 0.8, -6.2, 0, flat); mark('arrow', 0.5, 0.5, x * at, -0.3, -5.2, 0, flat);
    mark('n27', 1.5, 0.75, x * 0.215, 4.6, -14.7, 0, flat);
    mark('danger', 1.6, 0.53, x * at, -0.9, 5.2, 0, flat);
  }
  // wing with its fairing, flaps and ailerons, the black boots on the leading edges
  const half = [[0, 3.95, 4.9, 2.6, 0.72], [3, 3.9, 4.8, 2.6, 0.68], [6, 3.8, 4.55, 2.58, 0.6], [9.5, 3.62, 3.9, 2.58, 0.52], [13, 3.45, 3.35, 2.6, 0.42], [16.5, 3.28, 2.85, 2.62, 0.34], [19.4, 3.13, 2.45, 2.63, 0.26], [20.1, 2.85, 1.9, 2.63, 0.08]];
  const span = [...half.slice(1).reverse().map(([s, ...r]) => [-s, ...r]), ...half];
  add(foil(span, n(10, 5)), grey);
  add(foil(span.slice(1, -1).map(([s, le, , y, th]) => [s, le + 0.03, 0.38, y - 0.01, th * 0.9]), n(6, 3)), black);
  add(loft([[-1.7, 0.2, 2.1, 2.55], [-0.6, 1.3, 1.95, 2.9], [1, 1.6, 1.85, 3.12], [3, 1.6, 1.85, 3.12], [4.3, 0.9, 2.05, 2.95], [4.9, 0.2, 2.35, 2.75]], { seg: n(22, 9), cap: true }), grey);
  for (const x of [1, -1]) {
    add.box(5.5, 0.035, 0.05, dark, x * 15.6, 2.76, 1.25, 0, x * 0.045); add.box(3.8, 0.035, 0.05, dark, x * 4.2, 2.9, 0.1); // aileron and flap slots
    for (const s of [3.4, 5.1, 8.2, 10.8]) fine.box(0.03, 0.03, 1.1, dark, x * s, 2.83 - s * 0.008, 0.4);
    for (const at of [9.5, 16]) add(loft([[-1.8, 0.03, 2.3, 2.4], [-0.8, 0.15, 2.05, 2.44], [0.5, 0.18, 2.05, 2.46], [1.6, 0.05, 2.2, 2.4]], { seg: n(10, 5), x: x * at, cap: true }), deep); // flap tracks
    for (let i = 0; i < 4; i++) fine.tube([x * (17 + i), 2.62, 0.55 + i * 0.1], [x * (17 + i), 2.55, 0.05 + i * 0.1], 0.012, black, 4); // static wicks
    lamp.box(0.2, 0.12, 0.4, x > 0 ? 0xff3326 : 0x35e05a, x * 20.12, 2.63, 2.4);
    mark('badge', 2, 2, x * 15, 2.99, 1.9, -P / 2, x > 0 ? 0 : P);
  }
  // tail: swept fin with its rudder, the dorsal strake and the tailplane
  add(foil([[1.3, -12.2, 5.2, 0, 0.5], [3, -13.1, 4.3, 0, 0.42], [6.6, -14.9, 2.6, 0, 0.26], [7.2, -15.4, 2, 0, 0.1]], n(9, 4)).rotateZ(P / 2), grey);
  add.box(0.34, 5.2, 0.05, dark, 0, 4.2, -16.3, -0.1); add(foil([[2, -9.5, 3.4, 0, 0.06], [2.9, -12.6, 1, 0, 0.04]], 3).rotateZ(P / 2), grey);
  const tail = [[0, -13.4, 3.5, 1.55, 0.34], [3, -14.4, 2.7, 1.62, 0.24], [6.4, -15.6, 1.5, 1.7, 0.12], [6.8, -16, 1, 1.7, 0.04]];
  const back = [...tail.slice(1).reverse().map(([s, ...r]) => [-s, ...r]), ...tail];
  add(foil(back, n(8, 4)), grey); add(foil(back.slice(1, -1).map(([s, le, , y, th]) => [s, le + 0.02, 0.24, y, th * 0.9]), 3), black);
  for (const x of [1, -1]) add.box(5.2, 0.03, 0.04, dark, x * 3.4, 1.72, -16.05, 0, x * -0.05);
  lamp.box(0.2, 0.2, 0.2, 0xff3326, 0, 7.35, -16.4); lamp.box(0.16, 0.16, 0.16, 0xffffff, 0, 1.0, -17.1);
  // four engines: nacelle, intake lip, oil cooler, exhaust and its soot
  const xs = [-12.5, -6.5, 6.5, 12.5];
  for (const x of xs) {
    const out = Math.sign(x);
    add(loft([[-1.6, 0.04, 2.1, 2.3], [-0.6, 0.34, 1.7, 2.45], [0.8, 0.64, 1.33, 2.57], [2.4, 0.82, 1.05, 2.66], [3.6, 0.87, 1.02, 2.76], [4.4, 0.86, 1.04, 2.76], [4.9, 0.78, 1.12, 2.68], [5.1, 0.68, 1.22, 2.58]], { seg: n(24, 10), x }), grey);
    add.ring(0.62, 0.09, steel, x, 1.9, 5.1); add.cyl(0.6, 0.6, 0.1, black, x, 1.9, 4.95, P / 2);
    add.ring(0.86, 0.02, dark, x, 1.9, 3.7); add.ring(0.83, 0.02, dark, x, 1.88, 2.3);
    for (let i = 0; i < n(10, 0); i++) { const a = i / 10 * P * 2; fine.box(0.3, 0.04, 0.34, dark, x + Math.cos(a) * 0.86, 1.9 + Math.sin(a) * 0.86, 2.95, 0, 0, a + P / 2); } // cooling flaps
    add.round(0.55, 0.3, 0.95, deep, x, 1.0, 4.3, 0, 0, 0, 0.09); add.box(0.38, 0.19, 0.05, black, x, 0.99, 4.79);
    add.cyl(0.2, 0.25, 1.3, soot, x + out * 0.62, 1.45, 1.0, P / 2); add.ring(0.21, 0.035, soot, x + out * 0.62, 1.45, 0.36); add.cyl(0.17, 0.17, 0.05, black, x + out * 0.62, 1.45, 0.34, P / 2);
    add.box(0.04, 0.5, 2.0, soot, x + out * 0.83, 1.9, 2.3);
    mark('noStep', 0.7, 0.35, x, 2.76, 2.2, -P / 2); mark('hazard', 0.8, 0.2, x + out * 0.88, 1.9, 4.3, 0, out * P / 2);
  }
  // guns out of both sides: a framed port, the mounting ball, a sleeved barrel and its brake
  for (const [x, z] of [[3.4, 4], [3.4, 2], [-3.4, 4]]) {
    const o = Math.sign(x), across = [0, 0, P / 2];
    add.round(0.14, 1.1, 1.1, dark, o * 2.19, -0.4, z, 0, 0, 0, 0.05); fine.box(0.16, 0.92, 0.92, black, o * 2.19, -0.4, z);
    for (const [a, b] of [[-0.49, -0.49], [-0.49, 0.49], [0.49, -0.49], [0.49, 0.49]]) fine.ball(0.035, steel, o * 2.27, -0.4 + a, z + b, 6);
    add(new THREE.SphereGeometry(0.38, n(16, 8), n(11, 6)), deep, o * 2.3, -0.4, z);
    add.cyl(0.17, 0.2, 0.9, dark, o * 2.95, -0.4, z, ...across); add.cyl(0.11, 0.13, 1.8, black, o * 3.6, -0.4, z, ...across);
    for (let i = 0; i < n(4, 2); i++) add.ring(0.13, 0.025, dark, o * (3.5 + i * 0.22), -0.4, z, 0, P / 2);
    add.cyl(0.17, 0.17, 0.34, black, o * 4.55, -0.4, z, ...across); for (const d of [4.48, 4.62]) fine.cyl(0.175, 0.175, 0.04, steel, o * d, -0.4, z, ...across);
    fine.tube([o * 2.3, -0.75, z + 0.25], [o * 3.0, -0.52, z + 0.05], 0.035, steel);
  }
  add(new THREE.SphereGeometry(0.55, n(18, 9), n(12, 6)), dark, 0, -1.55, 11.4); for (const x of [-0.12, 0.12]) { add.cyl(0.06, 0.08, 1.6, black, x, -1.65, 12.2, P / 2 + 0.05); add.cyl(0.085, 0.085, 0.14, dark, x, -1.69, 12.95, P / 2 + 0.05); } // the chin turret
  add.ball(0.3, black, 0.9, -1.85, 9.8); glass.ball(0.16, 0x25414f, 0.9, -1.95, 10.05); // the sighting ball
  // the bomb bay, its doors hanging open on their arms
  add.box(1.9, 0.08, 4, black, 0, -2.2, -2);
  for (const x of [1, -1]) {
    add.round(0.07, 0.75, 4, dark, x * 1.12, -2.45, -2, 0, 0, x * 0.35); add.box(0.09, 0.1, 4.1, deep, x * 0.98, -2.16, -2);
    for (const z of [-0.6, -3.4]) fine.tube([x * 0.9, -2.22, z], [x * 1.12, -2.5, z], 0.03, steel);
  }
  for (const [x, z] of [[-0.5, -1], [0.5, -1], [-0.5, -3], [0.5, -3]]) {
    add.lathe([[0.001, -0.75], [0.1, -0.68], [0.22, -0.4], [0.24, 0.25], [0.18, 0.55], [0.001, 0.72]], olive, x, -2.34, z, P / 2, 0, 0, n(14, 8));
    fine.cyl(0.245, 0.245, 0.07, 0xd9b43a, x, -2.34, z + 0.3, P / 2);
    for (const a of [0.78, -0.78]) fine.box(0.56, 0.025, 0.3, olive, x, -2.34, z - 0.68, 0, 0, a);
  }
  // wheels down, on their legs, doors beside them
  for (const [x, z, r] of [[1.85, 0.6, 0.55], [-1.85, 0.6, 0.55], [1.85, -0.8, 0.55], [-1.85, -0.8, 0.55], [0.3, 9.5, 0.4], [-0.3, 9.5, 0.4]]) {
    const y = -2.6 + r, o = Math.sign(x);
    add(new THREE.TorusGeometry(r * 0.68, r * 0.32, n(10, 5), n(22, 10)), rubber, x, y, z, 0, P / 2);
    add.cyl(r * 0.45, r * 0.45, 0.22, steel, x, y, z, 0, 0, P / 2); for (const d of [-0.13, 0.13]) fine.cyl(r * 0.16, r * 0.2, 0.06, dark, x + d, y, z, 0, 0, P / 2);
    add.tube([x, y, z], [x * 0.8, -1.7, z], 0.09, steel); fine.tube([x, y, z], [x * 0.8, -1.9, z + 0.3], 0.03, dark);
  }
  add.tube([0.3, -2.2, 9.5], [-0.3, -2.2, 9.5], 0.07, steel);
  for (const x of [-0.6, 0.6]) add.round(0.05, 0.75, 1.1, deep, x, -2.25, 10.0);
  for (const x of [1, -1]) add.box(0.06, 0.5, 2.4, deep, x * 2.5, -2.05, -0.1, 0, 0, x * 0.18);
  // aerials, pitot tubes and the long wire
  add(foil([[2.15, 7.2, 0.6, 0, 0.06], [2.8, 6.9, 0.3, 0, 0.03]], 3).rotateZ(P / 2), dark); add.box(0.05, 0.4, 0.35, dark, 0, 2.38, -5, -0.4);
  add.tube([0, 2.75, 6.8], [0, 6.9, -15.6], 0.012, black); for (const x of [1, -1]) fine.path([[x * 1.45, -0.4, 12.9], [x * 1.65, -0.4, 13.1], [x * 1.65, -0.4, 14]], 0.03, steel);
  const M = materials(low), near = detail(g, low ? 160 : 320), hull = add.mesh(g, M.plate), lamps = lamp.mesh(g, M.lamp, false), pane = glass.mesh(g, M.shine, false);
  const extra = fine.mesh(near, M.plate, false), marks = mark.mesh(near, M.decal);
  M.ready();
  // the propellers: one shape drawn four times, and a faint disc for each when they turn
  const b = K.batch();
  b.lathe([[0.42, -0.45], [0.41, -0.1], [0.33, 0.25], [0.2, 0.5], [0.001, 0.66]], deep, 0, 0, 0.35, P / 2);
  for (let k = 0; k < 4; k++) {
    const blade = (r0, r1, c0, c1, t0, t1, col) => b(foil([[r0, c0 / 2, c0, 0, t0], [(r0 + r1) / 2, (c0 + c1) / 2 * 0.56, (c0 + c1) / 2 * 1.08, 0, (t0 + t1) / 2], [r1, c1 / 2, c1, 0, t1]], n(6, 3)).rotateX(P / 2 - 0.55).rotateZ(P / 2 + k * P / 2), col);
    blade(0.3, 0.75, 0.2, 0.3, 0.16, 0.11, steel); blade(0.75, 2.12, 0.3, 0.36, 0.09, 0.05, black); blade(2.12, 2.34, 0.36, 0.3, 0.05, 0.03, 0xd9b43a);
  }
  const props = new THREE.InstancedMesh(b.geometry(), M.plate, 4), discs = new THREE.InstancedMesh(new THREE.CircleGeometry(2.4, n(32, 16)), DISC, 4);
  g.add(props, discs); discs.visible = false;
  xs.forEach((x, i) => discs.setMatrixAt(i, _m.makeTranslation(x, 1.9, 5.3)));
  g.userData = {
    props, discs, turn: 0,
    dmg: { skin: hull, more: [extra, marks], glass: pane, lamps, decals: [marks], cracks: cracks(K, g, [[0.7, 1.45, 12.75, 0.5, -0.9, 0.4], [-0.9, 1.6, 12.2, 0.45, -0.7, -0.4]]), core: 0, hot: [6.5, 2, 3, 4.5],
      dents: [[2.2, 0.4, 3, 1.8, 0.4, 1], [6.5, 2.4, 3.5, 1.8, 0.35, 1], [-2.2, -0.5, -7, 2.2, 0.6, 2], [1.0, 2.1, -10, 2.0, 0.5, 2], [-12, 2.6, 2, 2.6, 0.5, 3], [1.5, -1.8, 9, 2.2, 0.55, 3]] },
  };
  spinProps(g, 0);
  return g;
}
export function spinProps(g, by) {
  const u = g.userData;
  u.turn = (u.turn + by) % (Math.PI * 2);
  [-12.5, -6.5, 6.5, 12.5].forEach((x, i) => u.props.setMatrixAt(i, _m.makeRotationZ(u.turn + i).setPosition(x, 1.9, 5.25)));
  u.props.instanceMatrix.needsUpdate = true;
  u.discs.visible = by !== 0 && u.props.visible;
}

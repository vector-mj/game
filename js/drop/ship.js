// The Gunship: a grey four-engine transport with guns out of both sides and a bomb bay. Its nose points along +z.
import * as THREE from '../../vendor/three.js';
import { kit, loft, side, plan, cracks, materials, DISC } from './rides.js';

export const SEATS = ['Pilot', 'Left guns', 'Right guns', 'Bombs'];
export const SEAT_AT = [[0, 1.2, 11.5], [2, 0, 4], [-2, 0, 4], [0, -1.8, -2]]; // +x is the left side
export const GUN_AT = [[0, -1.6, 12], [3.4, -0.4, 4], [-3.4, -0.4, 4], [0, -2.4, -2]];
// balls that bullets and blasts can hit, in the ship's own space: body, tail, then the wing out to each tip
export const HULL = [[0, 0, 11, 2.4], [0, 0, 6, 2.6], [0, 0, 0, 2.6], [0, 0, -6, 2.6], [0, 0.6, -11, 2.2], [0, 3.5, -15, 2.2],
  ...[5, 10, 15, 19.5].flatMap(x => [[x, 2.4, 1.5, 2.2], [-x, 2.4, 1.5, 2.2]])];
export const BOMB = new THREE.CylinderGeometry(0.25, 0.25, 1.4, 8).rotateX(Math.PI / 2);

const _m = new THREE.Matrix4();
export const ENGINE = [6.5, 1.9, 3]; // where it smokes and burns

export function makeShip(low = false) {
  const g = new THREE.Group(), K = kit(low), n = K.n, add = K.batch(), lamp = K.batch(), glass = K.batch(), P = Math.PI;
  const grey = 0x80878c, pale = 0x969da1, deep = 0x6b7277, dark = 0x484e53, black = 0x1b1d20, steel = 0x9aa0a5;
  // the fuselage, as one skin from the nose to the tail cone
  const body = [[-17, 0.45, 0.55, 1.45], [-15, 1.0, -0.35, 1.9], [-12, 1.75, -1.4, 2.15], [-9, 2.2, -2.2, 2.2], [-4, 2.2, -2.2, 2.2], [2, 2.2, -2.2, 2.2], [8, 2.2, -2.2, 2.2], [10.5, 2.15, -2.15, 2.15], [12.3, 1.75, -1.85, 1.6], [13.5, 1.05, -1.3, 0.8], [14.1, 0.1, -0.55, -0.2]];
  add(loft(body, { seg: n(28, 14), cap: true }), grey);
  add(loft(body.slice(2, 8).map(([z, w, y0, y1]) => [z, w * 1.006, y0 * 1.006, y1 * 1.006]), { a0: P * 1.3, a1: P * 1.7, seg: n(8, 4) }), pale); // a pale belly
  for (const z of n([-9, -5.5, -2, 1.5, 5, 8.5], [-9, -2, 5])) add(loft([[z, 2.215, -2.215, 2.215], [z + 0.07, 2.215, -2.215, 2.215]], { seg: n(28, 14) }), deep); // panel joints
  // cockpit windows: a band of panes over the nose
  const nose = z => { const i = body.findIndex(s => s[0] >= z), a = body[i - 1], b = body[i], t = (z - a[0]) / (b[0] - a[0]); return a.map((v, k) => v + (b[k] - v) * t); };
  glass(loft([11.2, 12.3, 13.1].map(z => { const [, w, y0, y1] = nose(z); return [z, w * 1.02, y0 * 1.02, y1 * 1.02 + 0.02]; }), { a0: P * 0.14, a1: P * 0.86, seg: n(14, 8) }), 0x25414f);
  for (let i = 0; i <= 4; i++) { const a = P * (0.14 + 0.18 * i); add.path([11.2, 12.3, 13.1].map(z => { const [, w, y0, y1] = nose(z); return [Math.cos(a) * w * 1.035, (y0 + y1) / 2 + Math.sin(a) * ((y1 - y0) / 2 * 1.035 + 0.02), z]; }), 0.06, dark); }
  for (const x of [1, -1]) {
    for (let z = -7; z <= 9; z += n(2.6, 5.2)) { add.cyl(0.3, 0.3, 0.06, dark, x * 2.19, 0.55, z, 0, 0, P / 2); glass.cyl(0.22, 0.22, 0.08, 0x25414f, x * 2.2, 0.55, z, 0, 0, P / 2); }
    add.box(0.08, 2.0, 1.1, deep, x * 2.17, -0.35, -6.2); // jump doors
    add.box(0.06, 0.08, 0.25, steel, x * 2.23, -0.3, -5.9);
    // bulges that hold the main wheels
    add(loft([[-2.6, 0.1, -1.7, -1.3], [-1.6, 0.75, -2.3, -0.9], [1.6, 0.75, -2.3, -0.9], [2.6, 0.1, -1.7, -1.3]], { seg: n(14, 8), x: x * 1.75 }), grey);
  }
  // wing, with flaps and slats drawn on
  add(plan([[-20, 0.7], [-20, 3.1], [-6, 3.8], [6, 3.8], [20, 3.1], [20, 0.7], [6, -0.8], [-6, -0.8]], 0.42), grey, 0, 2.5, 0);
  add(loft([[-1.4, 0.3, 2.0, 2.6], [0, 1.5, 1.9, 2.95], [3.2, 1.5, 1.9, 2.95], [4.4, 0.3, 2.2, 2.7]], { seg: n(16, 8), cap: true }), grey);
  for (const x of [1, -1]) {
    add.box(5.5, 0.04, 0.06, dark, x * 15.5, 2.73, 1.25); add.box(3.8, 0.04, 0.06, dark, x * 4.2, 2.73, 0.3); add.box(13, 0.06, 0.14, dark, x * 13, 2.5, 3.45, 0, x * 0.05);
    for (const at of [9.5, 16]) add(loft([[-1.4, 0.04, 2.12, 2.24], [0, 0.18, 1.95, 2.32], [1.6, 0.1, 2.05, 2.3]], { seg: n(8, 5), x: x * at, cap: true }), deep);
    lamp.box(0.25, 0.14, 0.4, x > 0 ? 0xff3326 : 0x35e05a, x * 20.1, 2.5, 2.4);
  }
  // tail: fin, rudder line, tailplane
  add(side([[-12.2, 1.6], [-15.4, 7.2], [-17.4, 7.2], [-17.0, 1.2]], 0.34, low ? 0 : 0.05), grey);
  add.box(0.42, 5.4, 0.07, dark, 0, 4.2, -16.55, -0.04);
  add(plan([[-6.5, -16.9], [-6.5, -15.6], [-0.8, -13.6], [0.8, -13.6], [6.5, -15.6], [6.5, -16.9], [0, -16.6]], 0.26), grey, 0, 1.55, 0);
  lamp.box(0.2, 0.2, 0.2, 0xff3326, 0, 7.35, -16.4); lamp.box(0.16, 0.16, 0.16, 0xffffff, 0, 1.0, -17.1);
  // four engines
  const xs = [-12.5, -6.5, 6.5, 12.5];
  for (const x of xs) {
    add(loft([[-1.0, 0.1, 1.9, 2.3], [0.8, 0.62, 1.35, 2.55], [2.4, 0.82, 1.05, 2.65], [4.4, 0.86, 1.04, 2.76], [5.1, 0.7, 1.2, 2.6]], { seg: n(18, 9), x, cap: true }), grey);
    add(new THREE.TorusGeometry(0.62, 0.09, n(6, 4), n(18, 9)), steel, x, 1.9, 5.1);
    add.box(0.5, 0.28, 0.9, deep, x, 1.0, 4.3); add.box(0.34, 0.18, 0.05, black, x, 1.0, 4.76); // the oil cooler
    add.cyl(0.2, 0.24, 1.2, 0x4d4640, x + 0.6, 1.4, 0.9, P / 2);
    add.box(0.04, 0.5, 2.0, deep, x + Math.sign(x) * 0.84, 1.9, 2.8);
  }
  // guns out of both sides, in their mounts
  for (const [x, z] of [[3.4, 4], [3.4, 2], [-3.4, 4]]) {
    const o = Math.sign(x);
    add.box(0.14, 1.0, 1.0, dark, o * 2.2, -0.4, z);
    add(new THREE.SphereGeometry(0.38, n(12, 7), n(8, 5)), deep, o * 2.3, -0.4, z);
    add.cyl(0.11, 0.14, 2.2, black, o * 3.4, -0.4, z, 0, 0, P / 2);
    for (const d of [3.0, 3.5]) add.cyl(0.17, 0.17, 0.12, dark, o * d, -0.4, z, 0, 0, P / 2);
    add.cyl(0.16, 0.16, 0.3, black, o * 4.5, -0.4, z, 0, 0, P / 2);
  }
  add(new THREE.SphereGeometry(0.55, n(14, 8), n(10, 6)), dark, 0, -1.55, 11.4); add.cyl(0.09, 0.11, 1.6, black, 0, -1.65, 12.2, P / 2 + 0.05); // the chin turret
  // the bomb bay, its doors hanging open
  add.box(1.9, 0.08, 4, black, 0, -2.2, -2);
  for (const x of [1, -1]) add.box(0.07, 0.75, 4, dark, x * 1.12, -2.45, -2, 0, 0, x * 0.35);
  for (const [x, z] of [[-0.5, -1], [0.5, -1], [-0.5, -3], [0.5, -3]]) { add.cyl(0.24, 0.24, 1.2, 0x55604a, x, -2.28, z, P / 2); add(new THREE.SphereGeometry(0.24, 8, 6), 0x55604a, x, -2.28, z + 0.6); }
  // wheels down
  for (const [x, z, r] of [[1.85, 0.6, 0.55], [-1.85, 0.6, 0.55], [1.85, -0.8, 0.55], [-1.85, -0.8, 0.55], [0.3, 9.5, 0.4], [-0.3, 9.5, 0.4]]) {
    const y = -2.6 + r;
    add(new THREE.TorusGeometry(r * 0.68, r * 0.32, n(8, 5), n(18, 10)), black, x, y, z, 0, P / 2);
    add.cyl(r * 0.45, r * 0.45, 0.22, steel, x, y, z, 0, 0, P / 2);
    add.tube([x, y, z], [x * 0.8, -1.7, z], 0.09, steel);
  }
  add.tube([0.3, -2.2, 9.5], [-0.3, -2.2, 9.5], 0.07, steel); add.box(0.06, 0.7, 1.0, deep, 0.55, -2.2, 10.0);
  // aerials
  add.box(0.05, 0.55, 0.5, dark, 0, 2.45, 7); add.box(0.05, 0.4, 0.35, dark, 0, 2.38, -5); add.tube([0, 2.7, 7], [0, 6.9, -15.6], 0.012, black); add.tube([1.5, -0.4, 13], [1.7, -0.4, 14], 0.03, steel);
  const M = materials(low), skin = add.mesh(g, M.skin), lamps = lamp.mesh(g, M.lamp, false), pane = glass.mesh(g, M.shine, false);
  // the propellers: one shape drawn four times, and a faint disc for each when they turn
  const b = K.batch();
  b(new THREE.ConeGeometry(0.42, 0.9, n(14, 8)).rotateX(P / 2), dark, 0, 0, 0.35);
  for (let k = 0; k < 4; k++) {
    const a = k * P / 2, at = (w, h, r, col) => b(new THREE.BoxGeometry(w, h, 0.07).rotateY(0.35).translate(0, r, 0).rotateZ(a), col);
    at(0.2, 0.6, 0.5, steel); at(0.34, 1.5, 1.45, black); at(0.34, 0.2, 2.28, 0xd9b43a);
  }
  const props = new THREE.InstancedMesh(b.geometry(), M.skin, 4), discs = new THREE.InstancedMesh(new THREE.CircleGeometry(2.4, n(28, 14)), DISC, 4);
  g.add(props, discs); discs.visible = false;
  xs.forEach((x, i) => discs.setMatrixAt(i, _m.makeTranslation(x, 1.9, 5.3)));
  g.userData = {
    props, discs, turn: 0,
    dmg: { skin, glass: pane, lamps, cracks: cracks(K, g, [[0.7, 1.45, 12.75, 0.5, -0.9, 0.4], [-0.9, 1.6, 12.2, 0.45, -0.7, -0.4]]), core: 0, hot: [6.5, 2, 3, 4.5],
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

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
    engine: [0, 1.3, 1.5], // where it smokes and burns
    hull: [0.45, -0.45].flatMap(x => [-1.45, 0, 1.45].map(z => [x, 0.55, z, 0.66])), // the body below the windows: people above it can be shot
    rings: [[0, 1.1, 1.1], [0, -1.1, 1.1]], // circles that bump into walls, trees and people: x, z, r
  },
  heli: {
    name: 'helicopter', hp: 900, seats: ['Pilot', 'Front seat', 'Left door', 'Right door'],
    seatAt: [[0.42, 1.0, 1.05], [-0.42, 1.0, 1.05], [0.62, 1.0, -0.45], [-0.62, 1.0, -0.45]], seatYaw: [0, 0, Math.PI / 2, -Math.PI / 2], // the back seats look out of the open doors
    hands: [0.42, 1.2, 1.5], // the stick
    engine: [0, 2.5, -0.6],
    hull: [[0, 0.65, 0.6, 0.85], [0, 0.65, -0.6, 0.85], [0, 1.1, 1.75, 0.7], [0, 1.3, -2.8, 0.55], [0, 1.4, -4.4, 0.45], [0, 1.6, -5.8, 0.5]],
    rings: [[0, 0.2, 1.9], [0, -3.4, 0.7]],
  },
  boat: {
    name: 'boat', hp: 600, seats: ['Skipper', 'Front seat', 'Left side', 'Right side'],
    seatAt: [[0.4, 0.95, -0.9], [-0.4, 0.95, 0.7], [0.5, 0.95, -0.05], [-0.5, 0.95, -0.05]], seatYaw: [0, 0, Math.PI / 2, -Math.PI / 2],
    hands: [0.4, 1.2, -0.3],
    engine: [0, 1.15, -2.35],
    hull: [[0, 0.4, -1.3, 0.75], [0, 0.4, 0, 0.8], [0, 0.4, 1.3, 0.65]],
    rings: [[0, 1.4, 1], [0, -1.3, 1.1]],
  },
};

// ---------- damage stages: light smoke, heavy dark smoke, fire, and a few seconds later the blast ----------
export const FUSE = 5; // seconds on fire before it blows up
export const stage = (hp, max) => hp <= 0 ? 3 : hp < max * 0.35 ? 2 : hp < max * 0.65 ? 1 : 0; // 4 is the wreck

// ---------- shapes ----------
const PHONG = (o = {}) => new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shininess: 70, specular: 0x3c3c3c, ...o });
const LAMBERT = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o });
export const BURNT = new THREE.MeshLambertMaterial({ color: 0x453c34, side: THREE.DoubleSide });
const see = { transparent: true, depthWrite: false };
const SKIN = [LAMBERT(), PHONG()], GLASS = [LAMBERT({ ...see, opacity: 0.2 }), PHONG({ ...see, opacity: 0.24, shininess: 140, specular: 0xffffff })];
const LAMP = new THREE.MeshBasicMaterial({ vertexColors: true }), SHINE = PHONG({ shininess: 150, specular: 0xaaaaaa });
export const materials = low => ({ skin: SKIN[+!low], lamp: LAMP, glass: GLASS[+!low], shine: low ? SKIN[0] : SHINE });
const CRACK = new THREE.MeshBasicMaterial({ color: 0xe4eef2, side: THREE.DoubleSide });
export const DISC = new THREE.MeshBasicMaterial({ color: 0x1a1c1e, side: THREE.DoubleSide, opacity: 0.16, ...see });
const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);

export function kit(low) { // parts are joined into one mesh with colours at the corners: one draw for each material
  const n = (hi, lo) => low ? lo : hi;
  const batch = () => {
    const pos = [], nor = [], col = [];
    const add = (geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      const q = geo.index ? geo.toNonIndexed() : geo.clone();
      q.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s));
      const P = q.attributes.position.array, N = q.attributes.normal.array; _c.set(color);
      for (let i = 0; i < P.length; i++) { pos.push(P[i]); nor.push(N[i]); }
      for (let i = 0; i < P.length / 3; i++) col.push(_c.r, _c.g, _c.b);
    };
    add.box = (w, h, d, color, x, y, z, rx, ry, rz) => add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz);
    add.cyl = (a, b, h, color, x, y, z, rx, ry, rz, seg = n(14, 8)) => add(new THREE.CylinderGeometry(a, b, h, seg), color, x, y, z, rx, ry, rz);
    add.tube = (a, b, r, color, seg = n(8, 5)) => { // a rod from one point to another
      _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const g = new THREE.CylinderGeometry(r, r, _d.length(), seg, 1, true).applyQuaternion(_q.setFromUnitVectors(UP, _d.normalize()));
      add(g, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    };
    add.path = (pts, r, color) => pts.slice(1).forEach((p, i) => add.tube(pts[i], p, r, color));
    add.geometry = () => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      return geo;
    };
    add.mesh = (parent, mat, shadow = true) => { const m = new THREE.Mesh(add.geometry(), mat); m.castShadow = m.receiveShadow = shadow; parent.add(m); return m; };
    return add;
  };
  return { n, batch };
}
// A skin over cross sections along z: [z, half width, bottom, top]. a0..a1 is the part of the way round (0 is the left side, a quarter turn the top).
// k under 1 makes the sections boxy. cap closes the two ends.
export function loft(secs, { a0 = 0, a1 = Math.PI * 2, k = 1, seg = 16, cap = false, x = 0 } = {}) {
  const full = a1 - a0 > 6.28, N = full ? seg : seg + 1, pos = [], idx = [], pw = v => Math.sign(v) * Math.abs(v) ** k;
  for (const [z, w, y0, y1] of secs) for (let j = 0; j < N; j++) { const a = a0 + (a1 - a0) * j / seg; pos.push(x + w * pw(Math.cos(a)), (y0 + y1) / 2 + (y1 - y0) / 2 * pw(Math.sin(a)), z); }
  for (let i = 0; i < secs.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * N + j, b = i * N + (j + 1) % N, c = a + N, d = b + N;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  if (!cap) return g;
  const out = g.toNonIndexed(), P = [...out.attributes.position.array], Nn = [...out.attributes.normal.array];
  for (const [i, dir] of [[0, -1], [secs.length - 1, 1]]) {
    const [z, , y0, y1] = secs[i], at = j => pos.slice((i * N + j % N) * 3, (i * N + j % N) * 3 + 3);
    for (let j = 0; j < seg; j++) { P.push(x, (y0 + y1) / 2, z, ...at(dir > 0 ? j : j + 1), ...at(dir > 0 ? j + 1 : j)); for (let v = 0; v < 3; v++) Nn.push(0, 0, dir); }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
}
// a flat panel cut to an outline: side on (points are [z, y], thick along x), or seen from above ([x, z], thick along y)
export function side(pts, t, bevel = 0) { const s = !Array.isArray(pts) ? pts : new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: !!bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6, steps: 1 }).rotateY(-Math.PI / 2).translate(t / 2, 0, 0); }
export function plan(pts, t) { return new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: t, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, t / 2, 0); }

// ---------- damage: dents, cracked then broken glass, scorch ----------
// g.userData.dmg = { skin, glass, cracks, lamps, dents: [[x, y, z, radius, depth, from level]], hot: [x, y, z, radius], core: y }
export function wear(g, level) {
  const D = g.userData.dmg, geo = D.skin.geometry, P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color;
  D.pos ??= P.array.slice(); D.nor ??= N.array.slice(); D.col ??= C.array.slice();
  P.array.set(D.pos); N.array.set(D.nor); C.array.set(D.col);
  if (level > 0) {
    const p = P.array, moved = new Uint8Array(P.count), [hx, hy, hz, hr] = D.hot;
    for (let i = 0; i < P.count; i++) {
      const x = D.pos[i * 3], y = D.pos[i * 3 + 1], z = D.pos[i * 3 + 2];
      for (const [cx, cy, cz, r, depth, from] of D.dents) {
        const k = 1 - Math.hypot(x - cx, y - cy, z - cz) / r;
        if (level < from || k <= 0) continue;
        const dx = -x, dy = D.core - y, l = Math.hypot(dx, dy) || 1, by = depth * Math.min(1, k * 1.7) * (level > 3 ? 1.5 : 1); // pushed in towards the long axis
        p[i * 3] += dx / l * by; p[i * 3 + 1] += dy / l * by; moved[i] = 1;
      }
      const near = Math.max(0, 1 - Math.hypot(x - hx, y - hy, z - hz) / (hr * (0.5 + level * 0.3))), patchy = Math.sin(x * 9.1 + z * 4.3) * Math.sin(y * 7.7 - z * 6.1);
      const dark = Math.max(0, 1 - Math.min(0.92, near * level * 0.55 + (level > 1 && patchy > 0.45 ? 0.45 : 0)));
      for (let c = 0; c < 3; c++) C.array[i * 3 + c] *= dark;
    }
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < P.count; i += 3) if (moved[i] || moved[i + 1] || moved[i + 2]) { // new facets, so the light shows the dent
      a.fromArray(p, i * 3); b.fromArray(p, i * 3 + 3).sub(a); c.fromArray(p, i * 3 + 6).sub(a); b.cross(c).normalize();
      for (let v = 0; v < 3; v++) b.toArray(N.array, (i + v) * 3);
    }
  }
  P.needsUpdate = N.needsUpdate = C.needsUpdate = true;
  if (D.glass) D.glass.visible = level < 2;
  if (D.cracks) D.cracks.visible = level === 1;
  if (D.lamps) D.lamps.visible = level < 3;
}
// stars of cracks on panes of glass: [x, y, z, size, tilt of the pane]
export function cracks(K, g, spots) {
  const add = K.batch();
  for (const [x, y, z, r, rx = 0, ry = 0] of spots) for (let i = 0; i < K.n(9, 5); i++) {
    const a = i * 2.4 + x * 3, len = r * (0.45 + 0.55 * Math.abs(Math.sin(i * 5.3 + z)));
    const q = new THREE.BoxGeometry(len, 0.008, 0.004).translate(len / 2, 0, 0).rotateZ(a).applyQuaternion(_q.setFromEuler(_e.set(rx, ry, 0)));
    add(q, 0xffffff, x, y, z);
  }
  const m = add.mesh(g, CRACK, false); m.visible = false;
  return m;
}
const PAINT = [0x5d6243, 0x8a7d5c, 0x4f5559, 0x6b4f3a];
const DARK = 0x26292c, BLACK = 0x17181a, TRIM = 0x3a3c3e, STEEL = 0x8b9095, SEAT = 0x3b3a34, LEATHER = 0x4a3a2c;
const shade = (c, k) => _c.set(c).multiplyScalar(k).getHex();

function seat(add, x, y, z, w = 0.5, turn = 0) { // a padded seat with its back and head rest, facing the way `turn` says
  const s = Math.sin(turn), c = Math.cos(turn), at = (f, u, l, W, H, D, col, lean = 0) => add.box(W, H, D, col, x + s * f + c * l, y + u, z + c * f - s * l, lean, turn, 0);
  at(0, 0, 0, w, 0.11, 0.46, SEAT); at(-0.27, 0.3, 0, w, 0.52, 0.11, SEAT, -0.12); at(-0.33, 0.65, 0, w * 0.5, 0.16, 0.08, LEATHER);
  for (const l of [-1, 1]) { at(0, 0.07, l * w * 0.46, 0.06, 0.08, 0.42, LEATHER); at(-0.25, 0.33, l * w * 0.46, 0.07, 0.4, 0.09, LEATHER, -0.12); }
}

function makeCar(paint, low) { // an open four-seat off-roader with a roll cage
  const g = new THREE.Group(), K = kit(low), n = K.n, add = K.batch(), lamp = K.batch(), glass = K.batch();
  const lightPaint = shade(paint, 1.25), dim = shade(paint, 0.7);
  // the sides, with the wheel arches cut out and the door tops dipped
  const s = new THREE.Shape();
  s.moveTo(-2.05, 0.56); s.lineTo(-1.88, 0.45); s.absarc(-1.35, 0.42, 0.53, Math.PI, 0, true); s.lineTo(0.82, 0.42); s.absarc(1.35, 0.42, 0.53, Math.PI, 0, true); s.lineTo(2.05, 0.55);
  for (const [z, y] of [[2.05, 0.98], [1.9, 1.17], [0.72, 1.27], [0.55, 1.12], [0.1, 0.96], [-0.45, 0.96], [-0.62, 1.12], [-1.95, 1.14], [-2.07, 1.0]]) s.lineTo(z, y);
  const panel = side(s, 0.09, low ? 0 : 0.025);
  for (const x of [0.9, -0.9]) {
    const o = Math.sign(x);
    add(panel, paint, x);
    add.box(0.02, 0.05, 3.3, lightPaint, x + o * 0.065, 0.92, -0.05); // a crease along the flank
    add.box(0.03, 0.03, 1.2, dim, x + o * 0.06, 0.62, -0.02);
    for (const z of [0.6, -0.02, -0.66]) add.box(0.012, 0.42, 0.02, BLACK, x + o * 0.072, 0.74, z); // door seams
    for (const z of [0.14, -0.52]) add.box(0.035, 0.035, 0.14, STEEL, x + o * 0.085, 0.89, z); // handles
    for (const z of [1.35, -1.35]) { // flares over the wheels, and the wells behind them
      add(new THREE.TorusGeometry(0.54, 0.055, n(6, 4), n(14, 7), Math.PI).rotateY(Math.PI / 2), TRIM, x + o * 0.09, 0.42, z);
      add.box(0.05, 0.5, 0.95, BLACK, o * 0.72, 0.68, z);
    }
    add.box(0.22, 0.06, 1.35, TRIM, x + o * 0.1, 0.42, 0); // the step
    add.tube([x + o * 0.22, 0.43, -0.66], [x + o * 0.22, 0.43, 0.66], 0.035, STEEL);
    add.tube([o * 0.9, 1.2, 0.62], [o * 1.12, 1.38, 0.58], 0.016, DARK); add.box(0.14, 0.17, 0.06, DARK, o * 1.16, 1.43, 0.57); add.box(0.12, 0.14, 0.01, 0x9fb4bd, o * 1.16, 1.43, 0.534); // mirrors
  }
  // bonnet, nose, tail
  add(loft([[0.62, 0.86, 0.95, 1.29], [1.2, 0.87, 0.95, 1.29], [1.85, 0.85, 0.95, 1.21], [2.03, 0.82, 0.95, 1.12]], { k: 0.28, seg: n(20, 12), cap: true }), paint);
  add.box(0.5, 0.035, 0.85, dim, 0, 1.29, 1.3); // the bulge
  if (!low) for (const x of [0.45, -0.45]) for (let i = 0; i < 4; i++) add.box(0.28, 0.02, 0.05, BLACK, x, 1.292, 1.0 + i * 0.1);
  add.box(1.0, 0.36, 0.05, BLACK, 0, 0.9, 2.05);
  for (let i = 0; i < n(7, 4); i++) add.box(0.045, 0.32, 0.05, STEEL, -0.42 + i * 0.84 / n(6, 3), 0.9, 2.08);
  for (const x of [0.68, -0.68]) {
    add.box(0.4, 0.36, 0.08, paint, x, 0.9, 2.03);
    add.cyl(0.13, 0.13, 0.08, TRIM, x, 0.99, 2.08, Math.PI / 2); lamp.cyl(0.095, 0.095, 0.03, 0xfff4cf, x, 0.99, 2.13, Math.PI / 2); lamp.box(0.14, 0.05, 0.02, 0xffa531, x, 0.8, 2.08);
  }
  for (const [z, o] of [[2.19, 1], [-2.17, -1]]) { // bumpers, tow hooks
    add.box(1.96, 0.17, 0.17, TRIM, 0, 0.58, z); add.box(1.2, 0.07, 0.2, DARK, 0, 0.47, z - o * 0.05);
    for (const x of [0.6, -0.6]) add(new THREE.TorusGeometry(0.055, 0.018, 5, n(10, 6)), 0xb5392c, x, 0.55, z + o * 0.11);
  }
  add.path([[-0.6, 0.62, 2.25], [-0.55, 1.05, 2.3], [0.55, 1.05, 2.3], [0.6, 0.62, 2.25]], 0.04, DARK); // the bull bar
  add.box(1.8, 0.58, 0.09, paint, 0, 0.82, -2.03); add.box(1.5, 0.03, 0.03, dim, 0, 1.0, -2.085);
  for (const x of [0.76, -0.76]) { add.box(0.18, 0.26, 0.05, TRIM, x, 0.95, -2.09); lamp.box(0.12, 0.11, 0.02, 0xd8261c, x, 1.0, -2.125); lamp.box(0.12, 0.07, 0.02, 0xffa531, x, 0.88, -2.125); }
  add.box(1.86, 0.12, 0.45, paint, 0, 1.1, -1.83); // the back deck
  // inside: floor, firewall, dash, pedals, gear stick, seats
  add.box(1.72, 0.08, 3.9, DARK, 0, 0.55, 0);
  for (let i = -3; i <= 3; i++) add.box(0.05, 0.012, 2.4, TRIM, i * 0.22, 0.6, -0.4);
  add.box(1.76, 0.68, 0.08, DARK, 0, 0.9, 0.68);
  add.box(1.74, 0.17, 0.26, BLACK, 0, 1.18, 0.74);
  for (const x of [0.55, 0.3]) { add.cyl(0.075, 0.075, 0.02, STEEL, x, 1.2, 0.605, Math.PI / 2); add.cyl(0.062, 0.062, 0.022, 0xd9e2d6, x, 1.2, 0.602, Math.PI / 2); add.box(0.008, 0.055, 0.004, 0xc03020, x, 1.215, 0.588, 0, 0, 0.7); }
  for (let i = 0; i < 4; i++) add.box(0.05, 0.035, 0.03, i ? STEEL : 0xb5392c, -0.1 - i * 0.09, 1.16, 0.6);
  add.box(0.5, 0.03, 0.02, TRIM, -0.45, 1.14, 0.602);
  add.tube([0.42, 1.28, 0.66], [0.42, 1.05, 0.95], 0.035, DARK); // the steering column
  for (const x of [0.28, 0.46, 0.6]) add.box(0.07, 0.14, 0.03, STEEL, x, 0.68, 0.6, -0.5);
  add.box(0.26, 0.2, 1.1, DARK, 0, 0.68, -0.05); add.tube([0, 0.75, 0.2], [0, 1.02, 0.12], 0.02, STEEL); add(new THREE.SphereGeometry(0.045, n(8, 5), n(6, 4)), BLACK, 0, 1.03, 0.115);
  for (const [x, , z] of KINDS.car.seatAt) seat(add, x, 0.84, z - 0.03);
  for (const x of [0.42, -0.42]) add.box(0.34, 0.3, 0.5, DARK, x, 0.68, -0.9);
  // the windscreen frame and the roll cage
  for (const x of [0.87, -0.87]) {
    add.tube([x, 1.22, 0.69], [x, 1.76, 0.5], 0.042, paint);
    add.path([[x, 1.1, -0.42], [x, 1.93, -0.45], [x, 1.93, -1.0], [x, 1.12, -1.92]], 0.042, DARK);
    add.tube([x, 1.93, -0.45], [x, 1.76, 0.5], 0.036, DARK);
  }
  for (const [y, z] of [[1.77, 0.5], [1.93, -0.45], [1.93, -1.0]]) add.tube([0.89, y, z], [-0.89, y, z], 0.04, DARK);
  add.tube([0.87, 1.93, -1.0], [-0.87, 1.12, -1.92], 0.028, DARK);
  add.tube([0, 1.22, 0.69], [0, 1.77, 0.5], 0.02, paint);
  for (const x of [0.3, -0.45]) add.tube([x, 1.29, 0.72], [x + 0.32, 1.45, 0.66], 0.01, BLACK); // wipers
  lamp.box(0.8, 0.06, 0.06, 0xfff4cf, 0, 1.99, -0.45); add.box(0.86, 0.09, 0.09, DARK, 0, 1.98, -0.46); // the light bar
  // on the back: spare wheel, fuel can, aerial, exhaust, axles
  add(new THREE.TorusGeometry(0.27, 0.11, n(8, 5), n(18, 10)), BLACK, -0.2, 1.13, -2.2); add.cyl(0.19, 0.19, 0.14, STEEL, -0.2, 1.13, -2.2, Math.PI / 2); add.cyl(0.07, 0.07, 0.2, DARK, -0.2, 1.13, -2.22, Math.PI / 2);
  add.box(0.26, 0.42, 0.16, 0x586038, 0.52, 1.1, -2.16); add.box(0.14, 0.05, 0.06, BLACK, 0.52, 1.34, -2.16);
  add.cyl(0.05, 0.05, 0.03, STEEL, 0.965, 0.98, -1.75, 0, 0, Math.PI / 2);
  add.tube([-0.8, 1.15, -1.95], [-0.86, 2.55, -2.05], 0.008, BLACK);
  add.tube([-0.55, 0.42, -1.6], [-0.55, 0.42, -2.3], 0.055, 0x55504a);
  for (const z of [1.35, -1.35]) { add.tube([-0.85, 0.42, z], [0.85, 0.42, z], 0.06, BLACK); add(new THREE.SphereGeometry(0.14, n(10, 6), n(8, 5)), BLACK, 0, 0.42, z); }
  glass.box(1.7, 0.5, 0.02, 0xbfd8e4, 0, 1.49, 0.6, -0.34);
  const skin = add.mesh(g, SKIN[+!low]), lamps = lamp.mesh(g, LAMP, false), pane = glass.mesh(g, GLASS[+!low], false);
  // the steering wheel turns about its own tilted axis
  const st = K.batch(); st(new THREE.TorusGeometry(0.17, 0.022, n(8, 5), n(18, 10)).rotateX(Math.PI / 2), BLACK);
  for (const a of [0, 2.1, -2.1]) st.box(0.035, 0.015, 0.17, DARK, Math.sin(a) * 0.085, 0, Math.cos(a) * 0.085, 0, a);
  st.cyl(0.04, 0.04, 0.04, TRIM);
  const steer = st.mesh(g, SKIN[+!low], false); steer.position.set(0.42, 1.28, 0.66); steer.rotation.x = -1.1;
  // the wheels: one shape, drawn four times at once
  const w = K.batch();
  w(new THREE.TorusGeometry(0.3, 0.11, n(8, 5), n(20, 10)).scale(1, 1, 1.35).rotateY(Math.PI / 2), BLACK);
  for (let i = 0; i < n(18, 9); i++) { const a = i / n(18, 9) * Math.PI * 2; w.box(0.26, 0.035, 0.07, 0x222325, 0, Math.cos(a) * 0.405, Math.sin(a) * 0.405, a); }
  w.cyl(0.22, 0.22, 0.25, TRIM, 0, 0, 0, 0, 0, Math.PI / 2);
  for (const x of [0.13, -0.13]) {
    w(new THREE.TorusGeometry(0.19, 0.022, n(6, 4), n(16, 8)).rotateY(Math.PI / 2), STEEL, x);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; w.box(0.03, 0.17, 0.055, STEEL, x, Math.cos(a) * 0.1, Math.sin(a) * 0.1, a); }
    w.cyl(0.065, 0.065, 0.05, STEEL, x * 1.1, 0, 0, 0, 0, Math.PI / 2);
  }
  const wheels = new THREE.InstancedMesh(w.geometry(), SKIN[0], 4); wheels.castShadow = true; g.add(wheels);
  g.userData = {
    wheels, steer, roll: 0, turn: 0,
    dmg: { skin, glass: pane, lamps, cracks: cracks(K, g, [[0.4, 1.55, 0.565, 0.3, -0.34], [-0.55, 1.42, 0.615, 0.22, -0.34]]), core: 0.8, hot: [0, 1.25, 1.5, 1.6],
      dents: [[0.5, 1.3, 1.5, 0.75, 0.14, 1], [0.98, 0.8, 0.2, 0.65, 0.13, 1], [-0.95, 0.9, -1.8, 0.7, 0.16, 2], [-0.7, 0.9, 2.1, 0.8, 0.2, 2], [0.9, 1.1, -1.4, 0.8, 0.18, 3]] },
  };
  wheelsAt(g.userData, 0, 0);
  return g;
}
function wheelsAt(u, roll, steer, flat = 0) { // flat: burnt out, the car sits on its rims
  u.roll = (u.roll + roll) % (Math.PI * 2);
  [[0.95, 1.35], [-0.95, 1.35], [0.95, -1.35], [-0.95, -1.35]].forEach(([x, z], i) => {
    u.wheels.setMatrixAt(i, _m.compose(_p.set(x, 0.42 - flat * 0.1, z), _q.setFromEuler(_e.set(u.roll, z > 0 ? -steer : 0, flat * (x > 0 ? 0.12 : -0.12), 'YXZ')), _d.set(1, 1 - flat * 0.25, 1 - flat * 0.1)));
  });
  u.wheels.instanceMatrix.needsUpdate = true;
}

function makeHeli(paint, low) { // a light helicopter, its doors slid back
  const g = new THREE.Group(), K = kit(low), n = K.n, add = K.batch(), lamp = K.batch(), glass = K.batch(), stripe = shade(paint, 1.5), dim = shade(paint, 0.65);
  const seg = a => Math.max(3, Math.round(n(26, 14) * a / (Math.PI * 2))), D = Math.PI / 180;
  // the cabin: sections of one egg, so that roof, belly, back and glass meet
  const egg = (z0, z1, steps = n(8, 4)) => Array.from({ length: steps + 1 }, (_, i) => {
    const z = z0 + (z1 - z0) * i / steps, t = (z - 0.15) / 1.8, r = Math.max(0.02, Math.sqrt(Math.max(0, 1 - t * t))) ** 0.8;
    return [z, 1.09 * r, 1.25 - 0.95 * r, 1.25 + 0.99 * r];
  });
  const skin = (secs, from, to, col, k = 0.9) => add(loft(secs, { a0: from * D, a1: to * D, seg: seg((to - from) * D), k }), col);
  skin(egg(-1.6, 0.95, n(12, 6)), 52, 128, paint); // roof
  skin(egg(-1.6, 1.95, n(16, 8)), 215, 325, paint); // belly
  skin(egg(-1.6, -0.9, n(5, 3)), -35, 215, paint); // back
  skin(egg(0.95, 1.95), -35, 0, paint); skin(egg(0.95, 1.95), 180, 215, paint); // below the front glass
  for (const [a, b] of [[0, 18], [162, 180]]) skin(egg(-1.6, 0.95), a - 35, b - 35, stripe); // a stripe under each door
  glass(loft(egg(0.95, 1.95), { a0: 0, a1: Math.PI, seg: seg(Math.PI), k: 0.9 }), 0x9fc4d8);
  const rib = (a, z0, z1, r, col) => add.path(egg(z0, z1, n(7, 4)).map(([z, w, y0, y1]) => [w * Math.sign(Math.cos(a * D)) * Math.abs(Math.cos(a * D)) ** 0.9, (y0 + y1) / 2 + (y1 - y0) / 2 * Math.sign(Math.sin(a * D)) * Math.abs(Math.sin(a * D)) ** 0.9, z]), r, col);
  for (const a of [52, 90, 128]) rib(a, 0.95, 1.93, 0.028, DARK); // window frames
  rib(0, 0.95, 1.93, 0.03, paint); rib(180, 0.95, 1.93, 0.03, paint);
  for (const a of [52, 128, -35, 215]) rib(a, -0.92, 0.95, 0.04, dim); // the door openings
  for (const z of [0.95, -0.92]) for (const [a, b] of [[-35, 52], [128, 215]]) add.path(Array.from({ length: n(6, 3) + 1 }, (_, i) => { const u = (a + (b - a) * i / n(6, 3)) * D, [, w, y0, y1] = egg(z, z, 1)[0]; return [w * Math.sign(Math.cos(u)) * Math.abs(Math.cos(u)) ** 0.9, (y0 + y1) / 2 + (y1 - y0) / 2 * Math.sign(Math.sin(u)) * Math.abs(Math.sin(u)) ** 0.9, z]; }), 0.038, dim);
  for (const x of [1, -1]) { // the doors, slid back along their rails
    add.box(0.04, 0.78, 0.8, paint, x * 1.12, 1.18, -1.32, 0, x * 0.12);
    glass.box(0.05, 0.36, 0.5, 0x5e7f92, x * 1.125, 1.32, -1.32, 0, x * 0.12);
    add.tube([x * 1.08, 1.6, -1.75], [x * 1.08, 1.6, 0.0], 0.018, STEEL);
    add.box(0.04, 0.04, 0.14, STEEL, x * 1.16, 1.02, -1.05);
  }
  // inside
  add(plan([[-0.55, -1.25], [0.55, -1.25], [0.93, -0.7], [0.93, 0.95], [0.62, 1.55], [-0.62, 1.55], [-0.93, 0.95], [-0.93, -0.7]], 0.1), DARK, 0, 0.5, 0);
  for (const x of [0.42, -0.42]) seat(add, x, 0.9, 1.02, 0.46);
  for (const x of [0.62, -0.62]) seat(add, x * 0.8, 0.9, -0.45, 0.44, Math.sign(x) * Math.PI / 2);
  add.box(0.12, 0.75, 0.62, DARK, 0, 1.25, -0.45);
  add.box(1.0, 0.3, 0.18, BLACK, 0, 1.08, 1.68, -0.25);
  for (let i = 0; i < n(6, 3); i++) add.cyl(0.055, 0.055, 0.03, i % 2 ? 0x9fd8b0 : 0xd9e2d6, -0.36 + (i % 3) * 0.14 + 0.22, 1.14 - (i > 2 ? 0.13 : 0), 1.585 - (i > 2 ? 0.03 : 0), Math.PI / 2 - 0.25);
  add.box(0.26, 0.1, 0.5, DARK, 0, 0.62, 1.25); add.box(0.26, 0.45, 0.2, DARK, 0, 0.78, 1.62);
  for (const x of [0.42, -0.42]) { add.tube([x, 0.55, 1.4], [x, 1.18, 1.5], 0.022, BLACK); add.cyl(0.035, 0.035, 0.11, BLACK, x, 1.22, 1.505, 0.15); for (const o of [0.14, -0.14]) add.box(0.1, 0.02, 0.16, STEEL, x + o, 0.6, 1.62, -0.4); }
  // engine deck: cowling, intakes, exhaust, mast
  add(loft([[-1.55, 0.2, 2.0, 2.3], [-1.1, 0.48, 1.95, 2.62], [0.1, 0.5, 1.95, 2.68], [0.55, 0.36, 2.0, 2.5], [0.75, 0.08, 2.05, 2.3]], { k: 0.6, seg: n(18, 10), cap: true }), paint);
  for (const x of [0.46, -0.46]) { add.box(0.06, 0.24, 0.42, BLACK, x, 2.33, 0.15); if (!low) for (let i = 0; i < 4; i++) add.box(0.03, 0.025, 0.4, STEEL, x * 1.08, 2.25 + i * 0.055, 0.15); }
  add.cyl(0.12, 0.14, 0.45, 0x55504a, 0, 2.42, -1.55, 1.3); add.cyl(0.09, 0.09, 0.1, BLACK, 0, 2.48, -1.75, 1.3);
  add.cyl(0.075, 0.1, 0.5, STEEL, 0, 2.75, -0.1); for (const x of [0.2, -0.2]) add.tube([x, 2.62, -0.1], [x * 0.4, 2.93, -0.1], 0.018, DARK);
  // the tail
  add(loft([[-6.05, 0.1, 1.45, 1.75], [-4.0, 0.2, 1.3, 1.72], [-2.4, 0.28, 1.2, 1.8], [-1.4, 0.45, 1.05, 2.05]], { seg: n(16, 8), cap: true }), paint);
  for (const z of [-2.6, -4.3]) add(new THREE.TorusGeometry(0.27 - (z < -3 ? 0.06 : 0), 0.012, 4, n(16, 8)), dim, 0, 1.5, z);
  add.tube([0, 1.8, -2.0], [0, 1.74, -5.6], 0.035, DARK); // the drive shaft cover
  add(side([[-5.4, 1.65], [-6.05, 2.75], [-6.45, 2.75], [-6.25, 1.6]], 0.09, low ? 0 : 0.02), paint);
  add(side([[-5.55, 1.5], [-6.2, 1.5], [-6.3, 0.95], [-6.0, 0.95]], 0.07), paint);
  add.box(0.1, 0.16, 0.34, stripe, 0, 2.55, -6.25);
  add.tube([0, 1.0, -6.15], [0, 0.75, -6.45], 0.02, STEEL);
  add(plan([[-1.1, -5.05], [-1.1, -5.4], [-0.1, -5.5], [0.1, -5.5], [1.1, -5.4], [1.1, -5.05], [0.1, -4.9], [-0.1, -4.9]], 0.06), paint, 0, 1.46, 0);
  for (const x of [1.1, -1.1]) add.box(0.05, 0.4, 0.45, paint, x, 1.55, -5.25);
  add.cyl(0.07, 0.07, 0.14, DARK, 0.09, 2.1, -5.95, 0, 0, Math.PI / 2);
  lamp.box(0.06, 0.06, 0.1, 0xff3326, 1.14, 1.76, -5.2); lamp.box(0.06, 0.06, 0.1, 0x35e05a, -1.14, 1.76, -5.2); lamp.cyl(0.05, 0.06, 0.08, 0xff3326, 0, 2.8, -6.25);
  lamp.cyl(0.09, 0.09, 0.04, 0xfff4cf, 0, 0.32, 1.35); add.cyl(0.12, 0.12, 0.06, DARK, 0, 0.35, 1.35);
  add.tube([0, 2.25, 0.9], [0, 2.55, 1.0], 0.01, BLACK); add.tube([0.3, 1.0, 1.85], [0.3, 0.85, 2.15], 0.012, STEEL);
  for (const x of [0.92, -0.92]) { // skids with turned up toes, and the cross tubes
    add.path([[x, 0.3, 2.0], [x, 0.1, 1.75], [x, 0.06, 1.4], [x, 0.06, -1.3], [x, 0.1, -1.55]], 0.055, DARK);
    for (const z of [0.9, -0.7]) add.path([[x, 0.08, z], [x * 0.88, 0.42, z], [x * 0.5, 0.5, z], [0, 0.52, z]], 0.045, STEEL);
    add.box(0.16, 0.04, 0.5, TRIM, x * 1.02, 0.35, 0.1);
  }
  const body = add.mesh(g, SKIN[+!low]), lamps = lamp.mesh(g, LAMP, false), pane = glass.mesh(g, GLASS[+!low], false);
  const rb = K.batch(); // the rotor: head, grips and three blades with yellow tips
  rb.cyl(0.16, 0.16, 0.14, DARK); rb.cyl(0.07, 0.11, 0.14, STEEL, 0, 0.13, 0);
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI * 2 / 3, at = (geo, col, r, y = 0, pitch = 0) => rb(geo.rotateZ(pitch).translate(0, y, r).rotateY(a), col);
    at(new THREE.BoxGeometry(0.12, 0.08, 0.5), STEEL, 0.35); at(new THREE.BoxGeometry(0.28, 0.04, 3.9, 1, 1, n(8, 3)), DARK, 2.5, 0, 0.07); at(new THREE.BoxGeometry(0.28, 0.042, 0.4), 0xd9b43a, 4.65, 0, 0.07); at(new THREE.BoxGeometry(0.2, 0.03, 0.14), TRIM, 4.92);
  }
  const rotor = rb.mesh(g, SKIN[0]); rotor.position.set(0, 3.0, -0.1);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(4.95, n(32, 16)).rotateX(-Math.PI / 2), DISC); disc.position.set(0, 3.01, -0.1); disc.visible = false; g.add(disc);
  const tb = K.batch(); tb.cyl(0.07, 0.07, 0.1, STEEL, 0, 0, 0, 0, 0, Math.PI / 2);
  for (const o of [1, -1]) { tb.box(0.03, 0.5, 0.13, DARK, 0, o * 0.32, 0); tb.box(0.032, 0.12, 0.13, 0xd9b43a, 0, o * 0.63, 0); }
  const tail = tb.mesh(g, SKIN[0]); tail.position.set(0.18, 2.1, -5.95);
  g.userData = {
    rotor, tail, disc,
    dmg: { skin: body, glass: pane, lamps, cracks: cracks(K, g, [[0.45, 1.75, 1.66, 0.35, -0.7, 0.35], [-0.5, 1.5, 1.82, 0.3, -0.35, -0.4]]), core: 1.3, hot: [0, 2.4, -0.7, 2],
      dents: [[1.0, 0.8, 0.4, 0.8, 0.14, 1], [-0.3, 1.5, -3.2, 0.7, 0.12, 1], [-1.0, 1.0, -1.3, 0.9, 0.2, 2], [0.4, 2.5, -0.6, 0.8, 0.2, 2], [0.2, 1.6, -4.6, 0.9, 0.2, 3]] },
  };
  return g;
}

function makeBoat(paint, low) { // an open launch with a pointed bow and an outboard motor
  const g = new THREE.Group(), K = kit(low), n = K.n, add = K.batch(), lamp = K.batch(), glass = K.batch(), wood = 0x8a6a48, pale = paint === 0xd8d2c0 ? 0x2f4f5c : 0xd8d2c0, TOP = 0.8, P = Math.PI;
  const secs = [[-2.08, 0.96, 0.18], [-1.2, 1.04, 0.1], [0.3, 1.05, 0.1], [1.2, 0.99, 0.12], [1.85, 0.76, 0.18], [2.45, 0.42, 0.32], [2.95, 0.03, 0.58]];
  const hull = (scale, up, a0, a1, col, seg) => add(loft(secs.map(([z, w, y]) => [z, w * scale, y + up, TOP * 2 - y - up]), { a0, a1, seg, k: 0.55 }), col);
  hull(1, 0, P, 2 * P, paint, n(20, 10)); // the hull
  hull(0.93, 0.07, P, 2 * P, shade(pale, 0.75), n(14, 8)); // the lining inside
  hull(1.008, 0, P + 0.22, P + 0.34, pale, 1); hull(1.008, 0, 2 * P - 0.34, 2 * P - 0.22, pale, 1); // a stripe along each side
  hull(1.004, 0, P * 1.32, P * 1.68, 0x6e2e24, n(6, 3)); // under the water line
  const [z0, w0, y0] = secs[0], stern = new THREE.Shape(Array.from({ length: n(12, 7) + 1 }, (_, i) => { const a = P + P * i / n(12, 7); return new THREE.Vector2(w0 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.55, TOP + (TOP - y0) * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.55); }));
  add(new THREE.ShapeGeometry(stern), paint, 0, 0, z0);
  for (const o of [1, -1]) {
    add.path(secs.map(([z, w]) => [o * w, TOP, z]), 0.06, wood); // the gunwale
    add.path(secs.slice(0, -2).map(([z, w]) => [o * (w + 0.04), TOP - 0.17, z]), 0.035, BLACK); // the rubbing strake
    for (const z of [-1.5, 0.2, 1.4]) add.cyl(0.085, 0.085, 0.36, 0xe6e2d8, o * 1.07, 0.55, z); // fenders
    for (const z of [-1.75, 0.95]) add.box(0.05, 0.05, 0.2, STEEL, o * 0.96, TOP + 0.08, z); // cleats
    add.path([[o * 0.92, TOP, 1.3], [o * 0.78, TOP + 0.28, 1.75], [o * 0.4, TOP + 0.3, 2.45], [0, TOP + 0.3, 2.85]], 0.02, STEEL); // the bow rail
    add.tube([o * 0.78, TOP + 0.28, 1.75], [o * 0.74, TOP, 1.82], 0.016, STEEL);
  }
  add.tube([0.96, TOP, -2.08], [-0.96, TOP, -2.08], 0.06, wood);
  for (let i = -3; i <= 3; i++) add.box(0.24, 0.05, 3.45, i % 2 ? wood : shade(wood, 0.82), i * 0.25, 0.28, -0.3); // floor boards
  add(plan([[-0.95, 1.45], [0.95, 1.45], [0.75, 1.88], [0.4, 2.45], [0.02, 2.92], [-0.02, 2.92], [-0.4, 2.45], [-0.75, 1.88]], 0.05), pale, 0, TOP - 0.03, 0);
  add.box(0.5, 0.02, 0.4, DARK, 0, TOP + 0.01, 1.9); add.box(0.12, 0.03, 0.03, STEEL, 0, TOP + 0.03, 2.05);
  for (const [x, , z] of KINDS.boat.seatAt) { // benches with cushions
    const zz = z - (x * z ? 0 : 0.1);
    add.box(0.52, 0.36, 0.46, shade(pale, 0.85), x, 0.47, zz); add.box(0.54, 0.1, 0.48, LEATHER, x, 0.7, zz);
  }
  add.box(0.54, 0.44, 0.08, LEATHER, 0.4, 0.95, -1.18, -0.1);
  // the helm
  add.box(0.55, 0.72, 0.3, pale, 0.4, 0.66, -0.2); add.box(0.52, 0.06, 0.3, BLACK, 0.4, 1.04, -0.22, 0.3);
  add(new THREE.TorusGeometry(0.15, 0.022, n(6, 4), n(16, 8)), BLACK, 0.4, 1.17, -0.4); add.tube([0.4, 1.17, -0.4], [0.4, 1.0, -0.2], 0.025, STEEL);
  for (const x of [0.25, 0.42]) add.cyl(0.055, 0.055, 0.02, 0xd9e2d6, x, 1.08, -0.25, 0.3);
  add.tube([0.62, 1.0, -0.3], [0.66, 1.22, -0.36], 0.018, STEEL); add(new THREE.SphereGeometry(0.035, 6, 5), 0xb5392c, 0.66, 1.23, -0.363);
  for (const [x, o] of [[0.69, 1], [0.11, -1]]) add.tube([x, 1.02, -0.1], [x + o * 0.02, 1.46, -0.17], 0.018, STEEL);
  add.tube([0.71, 1.46, -0.17], [0.09, 1.46, -0.17], 0.018, STEEL);
  glass.box(0.6, 0.38, 0.02, 0xbfd8e4, 0.4, 1.26, -0.13, -0.15);
  // fittings
  add(new THREE.TorusGeometry(0.2, 0.055, n(8, 5), n(16, 8)), 0xd8602c, -0.93, 0.62, -1.4, 0, Math.PI / 2);
  add.box(0.34, 0.3, 0.45, 0xb5392c, -0.6, 0.46, -1.65); add.box(0.2, 0.06, 0.1, BLACK, -0.6, 0.63, -1.65);
  add.tube([-0.85, TOP, -1.95], [-0.95, 1.75, -2.15], 0.014, STEEL); add.box(0.01, 0.24, 0.38, paint, -0.95, 1.6, -2.34);
  add.cyl(0.045, 0.055, 0.1, DARK, 0, TOP + 0.05, 2.62); lamp.box(0.05, 0.05, 0.05, 0xff3326, 0.06, TOP + 0.13, 2.6); lamp.box(0.05, 0.05, 0.05, 0x35e05a, -0.06, TOP + 0.13, 2.6); lamp.box(0.07, 0.07, 0.07, 0xfff4cf, -0.95, 1.79, -2.15);
  // the outboard
  add(loft([[-2.62, 0.14, 0.86, 1.12], [-2.45, 0.24, 0.8, 1.24], [-2.2, 0.24, 0.8, 1.22], [-2.1, 0.14, 0.86, 1.1]], { k: 0.6, seg: n(14, 8), cap: true }), DARK);
  add.box(0.4, 0.05, 0.3, STEEL, 0, 0.98, -2.38); add.box(0.14, 0.75, 0.16, TRIM, 0, 0.45, -2.34); add.box(0.3, 0.03, 0.34, TRIM, 0, 0.14, -2.4);
  add.cyl(0.06, 0.04, 0.3, DARK, 0, 0.02, -2.36, Math.PI / 2);
  for (let k = 0; k < 3; k++) add.box(0.06, 0.17, 0.015, STEEL, Math.sin(k * 2.09) * 0.09, 0.02 + Math.cos(k * 2.09) * 0.09, -2.53, 0, 0, -k * 2.09);
  add.box(0.3, 0.22, 0.1, TRIM, 0, TOP - 0.05, -2.14);
  const body = add.mesh(g, SKIN[+!low]), lamps = lamp.mesh(g, LAMP, false), pane = glass.mesh(g, GLASS[+!low], false);
  g.userData = {
    dmg: { skin: body, glass: pane, lamps, cracks: cracks(K, g, [[0.4, 1.27, -0.148, 0.2, -0.15]]), core: 0.7, hot: [0, 1.0, -2.3, 1.6],
      dents: [[1.05, 0.55, 0.4, 0.8, 0.14, 1], [-1.0, 0.6, -1.0, 0.7, 0.15, 2], [0.6, 0.6, 2.0, 0.7, 0.16, 2], [0, 1.1, -2.4, 0.6, 0.18, 3]] },
  };
  return g;
}

export function makeRide(kind, x, y, z, yaw, k = 0, low = false) {
  const T = KINDS[kind], mesh = kind === 'car' ? makeCar(PAINT[k % PAINT.length], low) : kind === 'boat' ? makeBoat([0x8a3f2a, 0x2f4f5c, 0xd8d2c0][k % 3], low) : makeHeli([0x55604a, 0x4c5358, 0x7a6b52][k % 3], low);
  mesh.traverse(m => { if (m.isMesh) m.userData.paint = m.material; });
  const R = { kind, T, mesh, home: { x, y, z, yaw }, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw, speed: 0, steer: 0, vy: 0, hp: T.hp, crew: [null, null, null, null], dead: 0, wait: 0, landed: true, spin: 0, smoke: 0, stage: 0, burn: 0, by: null, pitch: 0, roll: 0, hull: T.hull.map(() => new THREE.Vector3()) };
  reset(R);
  return R;
}
export function reset(R) { // back home, as new
  R.flares = R.kind === 'heli' ? 3 : 0; R.flareT = 0;
  const h = R.home;
  Object.assign(R, { yaw: h.yaw, speed: 0, steer: 0, vy: 0, hp: R.T.hp, dead: 0, wait: 0, landed: true, spin: 0, stage: 0, burn: 0, by: null, going: null, pitch: 0, roll: 0 });
  R.pos.set(h.x, h.y, h.z); R.vel.set(0, 0, 0); R.crew.fill(null);
  R.mesh.visible = true; R.mesh.traverse(m => { if (m.isMesh) m.material = m.userData.paint; });
  wear(R.mesh, 0);
  const u = R.mesh.userData;
  if (u.wheels) wheelsAt(u, 0, 0);
  if (u.rotor) { u.rotor.scale.set(1, 1, 1); u.rotor.rotation.set(0, 0, 0); u.tail.visible = true; u.disc.visible = false; }
  place(R);
}
export function burnOut(R) { // what is left after the blast: black, broken, sat down
  wear(R.mesh, R.stage = 4);
  R.mesh.traverse(m => { if (m.isMesh) m.material = BURNT; });
  const u = R.mesh.userData;
  if (u.wheels) { wheelsAt(u, 0, 0.3, 1); R.roll += 0.06; R.pos.y -= 0.08; }
  if (u.rotor) { u.rotor.scale.set(0.45, 1, 0.45); u.rotor.rotation.z = 0.2; u.tail.visible = false; u.disc.visible = false; R.roll += 0.16; R.pos.y -= 0.05; }
  if (R.kind === 'boat') R.roll += 0.25;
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
  const gas = c ? clamp(c.az || 0, -1, 1) : 0, turn = c ? clamp(c.ax || 0, -1, 1) : 0, hand = !c || !!c.up, wet = p.y < -0.2 && world.height(p.x, p.z) < -1.2; // on a bridge the water is only underneath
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
  wheelsAt(R.mesh.userData, R.speed / 0.42 * dt, R.steer);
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
  const u = R.mesh.userData;
  u.rotor.rotation.y += dt * 28 * R.spin; u.tail.rotation.x += dt * 50 * R.spin; u.disc.visible = R.spin > 0.6;
  place(R);
  return hit > 9 ? hit : 0;
}

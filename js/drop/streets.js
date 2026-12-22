// What stands out of doors: cover, street things, the harbour, bridges and what is fixed to the outside of buildings.
// What stops feet and bullets is a plain box; the shapes over it that are fine work are made when you come near.
import * as THREE from '../../vendor/three.js';
import { S } from './look.js';

const IRON = 0x3c4038, DARK = 0x2c302a, STEEL = 0x8d9294, RUST = 0x7a4630, STONE = 0x9a968c, ZINC = 0x7d868a, TIMBER = 0x5a4230, RUBBER = 0x23241f, YELLOW = 0xc99a2e, PALE = 0xdedbd2;
const at = (a, b, k = 0) => { const s = Math.sin(a * 12.9898 + b * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };

// ---------- shapes of size one, made once ----------
const flat = g => g.index ? g.toNonIndexed() : g;
// a ball squared off: e below 1 fills the corners out, as a filled sack or a bale does
const pillow = (e, around, down) => {
  const g = new THREE.SphereGeometry(1, around, down), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)].map((n, k) => Math.sign(n) * Math.abs(n) ** (k === 1 ? e * 1.4 : e));
    p.setXYZ(i, ...v);
  }
  g.computeVertexNormals();
  return flat(g);
};
const BAG = pillow(0.45, 10, 6), BAG_LOW = pillow(0.45, 6, 4), BALE = pillow(0.16, 12, 8), BOX = flat(new THREE.BoxGeometry(2, 2, 2));
const DRUM = flat(new THREE.CylinderGeometry(1, 1, 2, 12)), CONE = flat(new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4)), DOME = flat(new THREE.SphereGeometry(1, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2));
const TYRE = flat(new THREE.TorusGeometry(0.72, 0.28, 6, 14));

const E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Z = new THREE.Vector3();
const place = (x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), Z.set(sx, sy, sz));
// half sizes; far: seen from any distance
const put = (K, geo, x, y, z, sx, sy, sz, color, surf = S.enamel, { ry, rx, rz, far } = {}) => K.shape(geo, place(x, y, z, sx, sy, sz, ry, rx, rz), color, surf, far);
const far = (K, x0, y0, z0, x1, y1, z1, color, surf = S.metal) => K.block(x0, y0, z0, x1, y1, z1, color, false, surf);
// a frame along x or along z: a the way it runs, c across
const frame = (K, x, z, alongX) => {
  const map = (a0, c0, a1, c1) => alongX ? [x + a0, z + c0, x + a1, z + c1] : [x + c0, z + a0, x + c1, z + a1];
  return {
    at: (a, c) => alongX ? [x + a, z + c] : [x + c, z + a],
    soft(a0, y0, c0, a1, y1, c1, color, surf) { const [p, q, r, s] = map(a0, c0, a1, c1); K.soft(p, y0, q, r, y1, s, color, surf); },
    far(a0, y0, c0, a1, y1, c1, color, surf) { const [p, q, r, s] = map(a0, c0, a1, c1); far(K, p, y0, q, r, y1, s, color, surf); },
    solid(a0, y0, c0, a1, y1, c1, color, surf = S.concrete) { const [p, q, r, s] = map(a0, c0, a1, c1); K.block(p, y0, q, r, y1, s, color, true, surf); },
  };
};

// ---------- cover ----------
export function sandbags(K, x, z, y, alongX) {
  const F = frame(K, x, z, alongX), geo = K.rich ? BAG : BAG_LOW, ry = alongX ? 0 : Math.PI / 2, CLOTH = [0x9a8a64, 0x8a7b58, 0x93855f, 0xa3936c];
  for (let k = 0; k < 4; k++) {
    const h = 1.45 - k * 0.1, t = 0.42 - k * 0.04, y0 = y + k * 0.26, n = 5 - (k % 2), len = h * 2 / n;
    const [hx, hz] = alongX ? [h, t] : [t, h];
    K.stop(x - hx, y0, z - hz, x + hx, y0 + 0.26, z + hz, 'plaster');
    F.far(-h + 0.12, y0, -t + 0.11, h - 0.12, y0 + 0.23, t - 0.11, 0x75694c, S.cloth);
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
      const q = at(x + i * 3 + side, z + k, y), [px, pz] = F.at(-h + (i + 0.5) * len, side * t / 2);
      put(K, geo, px, y0 + 0.13 + (q - 0.5) * 0.015, pz, len / 2 + 0.015, 0.15, t / 2 + 0.015, CLOTH[Math.floor(q * 4)], S.cloth, { ry: ry + (q - 0.5) * 0.14, rz: (at(z, i, k) - 0.5) * 0.08 });
    }
  }
}
export function bale(K, a, c, y) { // 1.6 by 1 by 1.1 of straw, tied twice
  const q = at(a, c);
  K.stop(a - 0.8, y, c - 0.55, a + 0.8, y + 1, c + 0.55, 'wood');
  far(K, a - 0.72, y, c - 0.47, a + 0.72, y + 0.93, c + 0.47, 0xb0933f, S.cloth);
  put(K, BALE, a, y + 0.5, c, 0.82, 0.51, 0.57, q < 0.5 ? 0xb89e4a : 0xab9244, S.cloth);
  for (const u of [-0.4, 0.4]) {
    for (const s of [-0.572, 0.56]) K.soft(a + u - 0.012, y + 0.08, c + s, a + u + 0.012, y + 0.92, c + s + 0.012, 0x5a4a28);
    K.soft(a + u - 0.012, y + 1.0, c - 0.5, a + u + 0.012, y + 1.014, c + 0.5, 0x5a4a28);
  }
  for (let k = 0, n = K.rich ? 40 : 10; k < n; k++) { // straw that has come loose
    const x = a + (at(k, a) - 0.5) * 2.2, z = c + (at(k, c) - 0.5) * 1.6, top = k % 3 === 0 && Math.abs(x - a) < 0.7 && Math.abs(z - c) < 0.45;
    const h = top ? y + 1.005 : Math.abs(x - a) > 0.85 || Math.abs(z - c) > 0.6 ? y + 0.015 : y + 0.04;
    put(K, BOX, x, h, z, 0.09 + at(k, 2) * 0.08, 0.004, 0.006, k % 2 ? 0xd8c070 : 0x9a8038, S.plain, { ry: at(k, 5) * 3.14 });
  }
  for (let k = 0, n = K.rich ? 150 : 40; k < n; k++) { // cut ends and stalks on the faces
    const face = k % 5, u = at(k, a, 1) * 2 - 1, v = at(k, c, 2) * 2 - 1, len = 0.04 + at(k, 3) * 0.07, tone = [0xdcc574, 0xc9ae58, 0x8a7030][k % 3], lean = (at(k, 4) - 0.5) * 0.7;
    if (face < 2) put(K, BOX, a + u * 0.66, y + 0.5 + v * 0.38, c + (face ? 0.572 : -0.572), len, 0.005, 0.003, tone, S.plain, { rz: lean });
    else if (face < 4) put(K, BOX, a + (face === 2 ? 0.822 : -0.822), y + 0.5 + v * 0.38, c + u * 0.42, 0.003, 0.005, len, tone, S.plain, { rx: lean });
    else put(K, BOX, a + u * 0.66, y + 1.008, c + v * 0.42, len, 0.003, 0.005, tone, S.plain, { ry: lean });
  }
}
export function crate(K, x0, y0, z0, x1, y1, z1) { // on the battens: a brace across each side, boards on the lid, nails and a mark
  const w = x1 - x0, h = y1 - y0, d = z1 - z0, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, ym = (y0 + y1) / 2;
  for (const s of [-1, 1]) {
    const lean = Math.atan2(h - 0.2, w - 0.14) * s, z = s < 0 ? z0 - 0.012 : z1 + 0.012, x = s < 0 ? x0 - 0.012 : x1 + 0.012;
    put(K, BOX, xm, ym, z, Math.hypot(w - 0.14, h - 0.2) / 2, 0.045, 0.014, TIMBER, S.grain, { rz: lean });
    put(K, BOX, x, ym, zm, 0.014, 0.045, Math.hypot(d - 0.14, h - 0.2) / 2, TIMBER, S.grain, { rx: -Math.atan2(h - 0.2, d - 0.14) * s });
    far(K, x0, y0, s < 0 ? z0 - 0.025 : z1, x1, y0 + 0.09, s < 0 ? z0 : z1 + 0.025, TIMBER, S.planks);
    far(K, s < 0 ? x0 - 0.025 : x1, y0, z0, s < 0 ? x0 : x1 + 0.025, y0 + 0.09, z1, TIMBER, S.planks);
    for (const u of [-1, 1]) for (const v of [y0 + 0.045, y1 - 0.045]) {
      K.soft(xm + u * (w / 2 - 0.01) - 0.012, v - 0.012, z - 0.022, xm + u * (w / 2 - 0.01) + 0.012, v + 0.012, z + 0.022, STEEL, S.enamel);
      K.soft(x - 0.022, v - 0.012, zm + u * (d / 2 - 0.01) - 0.012, x + 0.022, v + 0.012, zm + u * (d / 2 - 0.01) + 0.012, STEEL, S.enamel);
    }
    K.soft(x0 + 0.1, y1 + 0.002, zm + s * d * 0.28 - 0.06, x1 - 0.1, y1 + 0.016, zm + s * d * 0.28 + 0.06, 0x6e5034, S.planks);
  }
  if (at(x0, z0) < 0.6) for (let k = 0; k < 4; k++) K.soft(xm - 0.22 + k * 0.12, y0 + 0.16, z1 + 0.026, xm - 0.15 + k * 0.12, y0 + 0.27, z1 + 0.028, 0x231c14);
}
export function fencePost(K, x, z, y) { put(K, CONE, x, y + 1.09, z, 0.11, 0.09, 0.11, TIMBER, S.grain); for (const h of [0.51, 0.89]) K.soft(x - 0.082, y + h - 0.012, z - 0.012, x + 0.082, y + h + 0.012, z + 0.012, DARK, S.enamel); }

// ---------- containers: ribbed steel, castings at the corners, the locking gear at one end ----------
export function container(K, x, y, z, along, color) {
  const F = frame(K, x, z, along), L = 3.05, W = 1.22, rib = new THREE.Color(color).multiplyScalar(0.82).getHex(), hi = new THREE.Color(color).multiplyScalar(1.1).getHex(), step = K.rich ? 0.3 : 0.6;
  for (let a = -L + 0.24; a < L - 0.2; a += step) {
    for (const s of [-1, 1]) F.soft(a, y + 0.16, Math.min(s * W, s * (W + 0.035)), a + step * 0.42, y + 2.45, Math.max(s * W, s * (W + 0.035)), color, S.enamel);
    F.soft(a, y + 2.6, -W + 0.08, a + step * 0.42, y + 2.615, W - 0.08, hi, S.enamel);
  }
  for (let c = -W + 0.16; c < W - 0.2; c += step) F.soft(-L - 0.035, y + 0.16, c, -L, y + 2.45, c + step * 0.42, color, S.enamel); // the closed end
  for (const a of [-L, L - 0.18]) for (const c of [-W, W - 0.16]) for (const h of [0, 2.46]) {
    F.far(a - 0.015, y + h, c - 0.015, a + 0.195, y + h + 0.16, c + 0.175, rib);
    F.soft(a + 0.06, y + h + 0.05, c < 0 ? c - 0.025 : c + 0.16, a + 0.12, y + h + 0.11, c < 0 ? c : c + 0.185, DARK);
  }
  F.far(L, y + 0.16, -0.012, L + 0.012, y + 2.45, 0.012, DARK); // where the two doors meet
  for (const c of [-0.55, -0.12, 0.12, 0.55]) {
    F.soft(L + 0.05, y + 1.05, c - 0.02, L + 0.085, y + 1.11, c + (c > 0 ? -0.3 : 0.3), 0xb8b6ae, S.enamel);
    for (const h of [0.2, 1.3, 2.36]) F.soft(L, y + h, c - 0.055, L + 0.06, y + h + 0.07, c + 0.055, DARK, S.enamel);
  }
  for (const c of [-W + 0.02, W - 0.12]) for (const h of [0.35, 0.95, 1.55, 2.15]) F.soft(L, y + h, c, L + 0.06, y + h + 0.14, c + 0.1, rib, S.enamel);
  F.soft(L, y + 1.7, 0.22, L + 0.014, y + 2.05, 0.45, PALE, S.plain);
  for (let k = 0; k < 4; k++) F.soft(L + 0.014, y + 1.75 + k * 0.07, 0.25, L + 0.016, y + 1.78 + k * 0.07, 0.42 - (k % 2) * 0.06, DARK);
  for (const s of [-1, 1]) for (let k = 0, a = -L + 0.6; k < 7; k++) { // the owner's mark
    const q = at(x + k, z + s, color), wide = 0.08 + q * 0.14;
    F.soft(a, y + 1.75, s < 0 ? -W - 0.04 : W + 0.035, a + wide, y + 2.05, s < 0 ? -W - 0.035 : W + 0.04, PALE, S.plain);
    a += wide + 0.07;
  }
}

// ---------- the street ----------
export function lampPost(K, x, y, z) {
  K.stop(x - 0.06, y, z - 0.06, x + 0.06, y + 3.2, z + 0.06, 'metal');
  far(K, x - 0.045, y, z - 0.045, x + 0.045, y + 3.0, z + 0.045, IRON);
  far(K, x - 0.14, y, z - 0.14, x + 0.14, y + 0.16, z + 0.14, 0x6e6a62, S.concrete);
  far(K, x - 0.1, y + 3.02, z - 0.1, x + 0.1, y + 3.24, z + 0.1, 0x3a3420, S.glass);
  put(K, CONE, x, y + 3.33, z, 0.27, 0.16, 0.27, DARK, S.enamel, { far: true });
  K.turn(x, y + 0.16, z, [[0.12, 0], [0.115, 0.05], [0.075, 0.12], [0.07, 0.55], [0.085, 0.58], [0.062, 0.64], [0.055, 1.6]], IRON, S.enamel, 10);
  K.turn(x, y + 2.86, z, [[0.05, 0], [0.085, 0.05], [0.05, 0.09], [0.14, 0.15], [0.15, 0.18], [0.001, 0.18]], DARK, S.enamel, 10);
  for (const i of [-1, 1]) for (const j of [-1, 1]) K.soft(x + i * 0.1 - 0.013, y + 3.02, z + j * 0.1 - 0.013, x + i * 0.1 + 0.013, y + 3.25, z + j * 0.1 + 0.013, DARK, S.enamel);
  K.turn(x, y + 3.4, z, [[0.035, 0], [0.02, 0.04], [0.045, 0.08], [0.001, 0.13]], DARK, S.enamel, 8);
  K.soft(x - 0.24, y + 2.62, z - 0.012, x + 0.24, y + 2.65, z + 0.012, DARK, S.enamel); // where a ladder is leant
}

// 3 by 5 letters, a row in each number
const FONT = { A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', H: '55755', I: '72227', K: '55655', L: '44447', M: '57555', N: '65555', O: '25552', R: '65655', S: '34216', T: '72222', V: '55552', W: '55575', G: '34553', P: '65644', U: '55557', Y: '55222' };
function sign(K, x, z, y, name, alongX, face) { // the board's face is towards face along the road
  const F = frame(K, x, z, !alongX), word = name.toUpperCase().slice(0, 12), px = 0.055, wide = word.length * 4 * px + 0.2;
  for (const s of [-1, 1]) { const [a, c] = F.at(s * (wide / 2 - 0.12), 0); K.block(a - 0.045, y, c - 0.045, a + 0.045, y + 1.5, c + 0.045, ZINC, true, S.metal); }
  F.solid(-wide / 2, y + 1.5, -0.03, wide / 2, y + 2.02, 0.03, 0x2f4a40, S.metal);
  for (const h of [1.5, 1.995]) F.soft(-wide / 2, y + h, -0.04, wide / 2, y + h + 0.025, 0.04, PALE, S.plain);
  for (const s of [-1, 1]) F.soft(s * wide / 2 - 0.02, y + 1.5, -0.04, s * wide / 2 + 0.02, y + 2.02, 0.04, PALE, S.plain);
  for (const side of [face, -face]) {
    const dir = (alongX ? -side : side), c0 = side * 0.03, c1 = side * 0.036;
    [...word].forEach((ch, i) => [...FONT[ch] ?? ''].forEach((row, r) => {
      for (let b = 0; b < 3; b++) if (+row & 4 >> b) {
        const a = dir * ((i * 4 + b) * px - (word.length * 4 - 1) * px / 2);
        F.soft(a - px / 2, y + 1.88 - r * px - px, Math.min(c0, c1), a + px / 2, y + 1.88 - r * px, Math.max(c0, c1), PALE, S.plain);
      }
    }));
  }
}

// poles and wires along the roads between places, and a name board where each road comes into one
export function roadside(K, { towns, roads, height, clear, road }) {
  const wire = (a, b) => {
    const n = K.rich ? 5 : 3, p = k => { const t = k / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 2.4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; };
    for (let k = 0; k < n; k++) K.strut(p(k), p(k + 1), 0.011, 0x222420);
  };
  const boards = new Set();
  for (const [ax, az, bx, bz] of roads) {
    const long = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / long, dz = (bz - az) / long;
    let last = null;
    for (let s = 20; s < long - 10; s += 34) {
      const x = ax + dx * s - dz * 5.4, z = az + dz * s + dx * 5.4;
      if (!clear(x, z) || road(x, z) < 5) { last = null; continue; }
      const y = height(x, z), top = y + 7;
      K.block(x - 0.11, y - 0.6, z - 0.11, x + 0.11, top, z + 0.11, 0x6e5a48, true, S.bark);
      const across = Math.abs(dx) > Math.abs(dz), F = frame(K, x, z, !across);
      F.far(-0.75, top - 0.35, -0.05, 0.75, top - 0.23, 0.05, TIMBER, S.planks);
      F.soft(-0.05, top - 0.9, 0.11, 0.05, top - 0.8, 0.2, DARK, S.enamel);
      const ends = [-0.65, 0, 0.65].map(c => { const [u, v] = F.at(c, 0); K.turn(u, top - 0.23, v, [[0.05, 0], [0.035, 0.06], [0.055, 0.08], [0.03, 0.14], [0.001, 0.15]], 0x6fa8a0, S.glaze, 8); return [u, top - 0.11, v]; });
      for (const c of [-0.05, 0.05]) K.soft(x - 0.12, top - 0.5 + c, z - 0.12, x + 0.12, top - 0.46 + c, z + 0.12, ZINC, S.enamel);
      if (last) ends.forEach((e, k) => (K.rich || k !== 1) && wire(last[across === last.across ? k : 2 - k], e));
      last = ends; last.across = across;
    }
    for (const [t, sx, sz, ux, uz] of [...towns.map(t => [t, ax, az, dx, dz]), ...towns.map(t => [t, bx, bz, -dx, -dz])]) {
      if (boards.has(t) || Math.hypot(sx - t.x, sz - t.z) > 1) continue;
      for (let s = t.r + 6; s < t.r + 40 && s < long - 30; s += 6) {
        const x = sx + ux * s - uz * 5.9, z = sz + uz * s + ux * 5.9;
        if (!clear(x, z, true) || road(x, z) < 5) continue;
        const alongX = Math.abs(ux) > Math.abs(uz);
        sign(K, x, z, height(x, z), t.name, alongX, Math.sign(alongX ? ux : uz));
        boards.add(t);
        break;
      }
    }
  }
}

// ---------- bridges: girders under the deck, kerbs, joints and capped posts over it ----------
export function bridgeTrim(K, b, deck, span) {
  const F = frame(K, b.x, b.z, b.alongX), R = span - 5;
  for (const c of [-4.2, -1.6, 1.6, 4.2]) F.far(-span - 1.8, deck - 0.8, c - 0.22, span + 1.8, deck - 0.45, c + 0.22, 0x5e605d, S.metal);
  for (const a of [-11, 11]) { F.solid(a - 1, deck - 1.15, -4.9, a + 1, deck - 0.8, 4.9, STONE); F.far(a - 0.95, -4, -3.65, a + 0.95, 0.5, 3.65, 0x55534c, S.stones); }
  for (const s of [-1, 1]) {
    const edge = s * 5, out = (c0, c1) => [Math.min(s * c0, s * c1), Math.max(s * c0, s * c1)];
    const [k0, k1] = out(4.5, 4.75), [f0, f1] = out(5, 5.06);
    F.far(-span - 2, deck + 0.02, k0, span + 2, deck + 0.05, k1, STONE, S.concrete); // the kerb
    F.far(-span - 2, deck - 0.3, f0, span + 2, deck - 0.14, f1, STONE, S.concrete);
    const c = s < 0 ? edge : edge - 0.25;
    for (let a = -R; a <= R; a += R / 3) {
      F.far(a - 0.22, deck + 1, c - 0.04, a + 0.22, deck + 1.07, c + 0.29, STONE, S.concrete);
      F.soft(a - 0.2, deck, c - 0.03, a + 0.2, deck + 0.16, c + 0.28, 0x77736a, S.concrete);
      F.soft(a - 0.07, deck + 0.3, s < 0 ? c + 0.25 : c - 0.02, a + 0.07, deck + 0.6, s < 0 ? c + 0.27 : c, 0x55534c, S.concrete);
    }
    for (let a = -R + 1.3; a < R; a += R / 3) F.soft(a - 0.14, deck - 0.3, f0 - 0.001, a + 0.14, deck - 0.22, f1 + 0.02, RUST, S.enamel); // drains
  }
  for (const a of [-span, -11, 11, span]) { F.soft(a - 0.12, deck + 0.02, -4.5, a + 0.12, deck + 0.027, 4.5, DARK, S.enamel); for (let c = -4.3; c < 4.4; c += 0.4) F.soft(a - 0.1, deck + 0.027, c, a + 0.1, deck + 0.033, c + 0.14, ZINC, S.enamel); }
  for (let a = -span + 1; a < span - 1; a += 3.2) F.soft(a, deck + 0.021, -0.07, a + 1.6, deck + 0.025, 0.07, PALE, S.plain);
}

// ---------- the harbour ----------
export function bollard(K, x, y, z) { // over a post 25 cm square and 50 high
  K.stop(x - 0.125, y, z - 0.125, x + 0.125, y + 0.5, z + 0.125, 'metal');
  far(K, x - 0.085, y, z - 0.085, x + 0.085, y + 0.44, z + 0.085, DARK);
  put(K, DOME, x, y + 0.43, z, 0.15, 0.08, 0.15, DARK, S.enamel, { far: true });
  K.turn(x, y, z, [[0.17, 0], [0.17, 0.035], [0.12, 0.06], [0.1, 0.3], [0.13, 0.4], [0.15, 0.44]], DARK, S.enamel, 12);
}
const tyre = (K, x, y, z, ry, r = 0.45) => put(K, TYRE, x, y, z, r, r, r, RUBBER, S.enamel, { ry, far: true });
// box(u0, y0, v0, u1, y1, v1, color, blocks, surf) and at(u, v), in the harbour's frame; turn: its quarter turn
export function quayside(K, box, spot, y, turn, jetties) {
  const across = turn * Math.PI / 2, side = across + Math.PI / 2;
  box(-58, y, -1, 58, y + 0.02, -0.55, STONE, false, S.concrete); // the coping
  for (let u = -57; u < 57; u += 3) box(u, y + 0.02, -0.98, u + 0.05, y + 0.024, -0.57, 0x55534c, false, S.concrete);
  box(-58, y - 0.45, -1.06, 58, y - 0.3, -1, TIMBER, false, S.planks);
  for (let u = -52; u <= 52; u += 8) {
    if (jetties.some(j => Math.abs(u - j) < 4)) continue;
    const [x, z] = spot(u, -1.14);
    tyre(K, x, y - 0.75, z, across);
    for (const e of [-0.2, 0.2]) box(u + e - 0.015, y - 0.45, -1.13, u + e + 0.015, y + 0.03, -1.06, DARK, false, S.metal);
  }
  for (const j of jetties) for (const e of [-1, 1]) {
    const face = j + e * 3, out = (a, b) => [Math.min(face + e * a, face + e * b), Math.max(face + e * a, face + e * b)];
    const [c0, c1] = out(-0.3, 0);
    box(c0, y, -34, c1, y + 0.02, -1, 0x8a6a48, false, S.planks);
    for (let v = -31; v < -2; v += 5) {
      const [a, b] = out(0, 0.22);
      box(a, -2.5, v - 0.14, b, y - 0.02, v + 0.14, TIMBER, false, S.planks); // piles
      const [x, z] = spot(face + e * 0.14, v + 2.5);
      if (v < -6) tyre(K, x, y - 0.7, z, side, 0.4);
    }
    for (const h of [y - 0.5, y - 1.5]) { const [a, b] = out(0, 0.08); box(a, h, -34, b, h + 0.16, -1, TIMBER, false, S.planks); }
  }
  for (let u = -55; u <= 55; u += 11) if (!jetties.some(j => Math.abs(u - j) < 4)) { const [x, z] = spot(u, 0.2); bollard(K, x, y, z); }
}
// a gantry crane over its four legs (at u - 2 and u + 1.6, v 4 and 9): braces, wheels and rails, the cab, the trolley and hook
export function craneTrim(K, box, spot, y, u) {
  const p = (du, h, v) => { const [x, z] = spot(u + du, v); return [x, y + h, z]; };
  for (const du of [-1.8, 1.8]) {
    for (let h = 0.3, k = 0; h < 11.5; h += 2.8, k++) {
      K.strut(p(du, h, k % 2 ? 9.2 : 4.2), p(du, h + 2.8, k % 2 ? 4.2 : 9.2), 0.06, 0xb8881f);
      K.strut(p(du, h + 2.8, 4.2), p(du, h + 2.8, 9.2), 0.05, 0xb8881f);
    }
    box(u + du - 0.06, y, 0.4, u + du + 0.06, y + 0.05, 14, STEEL, false, S.metal); // rail
    for (const v of [4.2, 9.2]) {
      box(u + du - 0.3, y + 0.05, v - 0.55, u + du + 0.3, y + 0.45, v + 0.55, DARK, true, S.metal);
      for (const e of [-0.34, 0.34]) { const [x, , z] = p(du, 0, v + e); K.soft(x - 0.13, y + 0.05, z - 0.13, x + 0.13, y + 0.25, z + 0.13, ZINC, S.enamel); }
      box(u + du - 0.31, y + 0.45, v - 0.3, u + du + 0.31, y + 0.62, v + 0.3, RUST, false, S.metal);
    }
  }
  for (const v of [4, 9]) for (const h of [3.1, 8.7]) K.strut(p(-1.8, h, v + 0.2), p(1.8, h, v + 0.2), 0.055, 0xb8881f);
  box(u - 2.9, y + 10.4, 6.2, u - 1.9, y + 12, 8.2, PALE, true, S.metal); // the cab, hung beside the gantry
  box(u - 2.95, y + 11, 6.15, u - 2.9, y + 11.8, 8.25, 0x1c262e, false, S.glass);
  box(u - 2.9, y + 11, 6.15, u - 1.9, y + 11.8, 6.2, 0x1c262e, false, S.glass);
  box(u - 1.6, y + 13.4, 8, u + 1.6, y + 14.4, 9.5, 0x55534e, true, S.concrete); // the counterweight
  box(u - 0.9, y + 13.4, 4.4, u + 0.9, y + 14.1, 6.2, ZINC, true, S.metal); // the winch house
  for (let v = -17; v < 3; v += 2.6) { K.strut(p(-0.35, 13.2, v), p(0, 14, v + 1.3), 0.04, 0xb8881f); K.strut(p(0, 14, v + 1.3), p(0.35, 13.2, v + 2.6), 0.04, 0xb8881f); K.strut(p(0, 14, v + 1.3), p(0, 14, v + 3.9 > 3.8 ? 3.8 : v + 3.9), 0.035, 0xb8881f); }
  K.strut(p(0, 14, -15.7), p(0, 16, 6), 0.025, DARK); K.strut(p(0, 14, 3.8), p(0, 16, 6), 0.08, 0xb8881f); K.strut(p(0, 13.4, 9.4), p(0, 16, 6), 0.08, 0xb8881f);
  box(u - 0.6, y + 12.35, -17.5, u + 0.6, y + 12.6, -16.4, DARK, false, S.metal); // the trolley
  box(u - 0.3, y + 5.45, -17.2, u + 0.3, y + 6, -16.7, YELLOW, true, S.metal); // the block and its hook
  K.strut(p(0, 5.45, -16.95), p(0, 4.95, -16.95), 0.045, DARK); K.strut(p(0, 4.95, -16.95), p(0.28, 5.05, -16.95), 0.045, DARK);
  K.strut(p(0.04, 6, -17.1), p(0.04, 12.4, -17.1), 0.012, DARK);
  const [x, z] = spot(u, -16.95);
  for (let k = 0; k < 4; k++) K.soft(x - 0.31, y + 5.5 + k * 0.13, z - 0.31, x + 0.31, y + 5.56 + k * 0.13, z + 0.31, DARK, S.enamel);
}

// ---------- works: tanks with hoops and rungs, pipes, a chimney with iron bands ----------
export function tankTrim(K, x0, y, z0, x1, top, z1) {
  const xm = (x0 + x1) / 2, zm = (z0 + z1) / 2;
  far(K, x0 - 0.12, y, z0 - 0.12, x1 + 0.12, y + 0.7, z1 + 0.12, 0x6e6a62, S.concrete);
  for (const h of [1.9, 3.4]) far(K, x0 - 0.04, y + h, z0 - 0.04, x1 + 0.04, y + h + 0.1, z1 + 0.04, 0x54585a);
  put(K, DOME, xm, top + 0.25, zm, 2.3, 0.7, 2.3, ZINC, S.metal, { far: true });
  put(K, DRUM, xm, top + 1, zm, 0.3, 0.12, 0.3, DARK, S.enamel);
  for (const s of [-1, 1]) K.soft(xm + s * 0.22 - 0.025, y + 0.5, z1, xm + s * 0.22 + 0.025, top + 0.2, z1 + 0.14, DARK, S.enamel);
  for (let h = y + 0.8; h < top; h += 0.3) K.soft(xm - 0.22, h, z1 + 0.09, xm + 0.22, h + 0.03, z1 + 0.13, DARK, S.enamel);
  for (let u = x0 + 0.2; u < x1; u += 0.45) for (const h of [1.95, 3.45, 4.85]) for (const [a, b] of [[z0 - 0.055, z0 - 0.03], [z1 + 0.03, z1 + 0.055]]) K.soft(u, y + h, a, u + 0.04, y + h + 0.04, b, DARK, S.enamel);
  put(K, DRUM, x1 - 0.7, y + 1.2, z0 - 0.16, 0.14, 1.2, 0.14, 0x9a5844, S.enamel, { far: true });
  put(K, TYRE, x1 - 0.7, y + 2.5, z0 - 0.3, 0.2, 0.2, 0.2, 0xb03a2e, S.enamel);
}
export function chimneyTrim(K, x, y, z, half, top) {
  for (let h = 3; h < top; h += 3.6) { far(K, x - half - 0.035, y + h, z - half - 0.035, x + half + 0.035, y + h + 0.12, z + half + 0.035, DARK); K.soft(x - half - 0.06, y + h + 0.02, z - 0.07, x + half + 0.06, y + h + 0.1, z + 0.07, RUST, S.enamel); }
  far(K, x - half - 0.1, y, z - half - 0.1, x + half + 0.1, y + 0.9, z + half + 0.1, 0x6e6a62, S.concrete);
  for (const u of [-0.45, 0.45]) { put(K, DRUM, x + u, y + top + 0.7, z, 0.3, 0.35, 0.3, 0x3a2f28, S.metal, { far: true }); put(K, DRUM, x + u, y + top + 1.08, z, 0.36, 0.05, 0.36, DARK, S.enamel); }
  for (const s of [-0.22, 0.22]) K.soft(x + s - 0.02, y + 0.6, z - half - 0.12, x + s + 0.02, y + top, z - half - 0.08, DARK, S.enamel);
  for (let h = 0.9; h < top; h += 0.34) K.soft(x - 0.22, y + h, z - half - 0.11, x + 0.22, y + h + 0.03, z - half - 0.08, DARK, S.enamel);
}

// ---------- the outsides of buildings ----------
// a gabled roof over (x0, z0)..(x1, z1) at y: gutters, pipes down to the ground, and a chimney through one slope
export function gableTrim(K, x0, z0, x1, z1, y, rise, ground, color) {
  const alongX = x1 - x0 >= z1 - z0, F = frame(K, (x0 + x1) / 2, (z0 + z1) / 2, alongX), L = (alongX ? x1 - x0 : z1 - z0) / 2, W = (alongX ? z1 - z0 : x1 - x0) / 2;
  for (const s of [-1, 1]) {
    const c = s * (W + 0.05);
    F.far(-L, y - 0.13, c - 0.06, L, y - 0.05, c + 0.06, ZINC);
    F.soft(-L, y - 0.055, c - 0.065, L, y - 0.035, c - 0.045, DARK, S.enamel); F.soft(-L, y - 0.055, c + 0.045, L, y - 0.035, c + 0.065, DARK, S.enamel);
    for (let a = -L + 0.4; a < L; a += 1.1) F.soft(a, y - 0.15, c - 0.075, a + 0.04, y - 0.04, c + 0.075, DARK, S.enamel);
    const a = s * (L - 0.5), [px, pz] = F.at(a, s * (W - 0.34)), [ex, ez] = F.at(a, c); // the pipe stands on the wall, the eave is 40 cm out
    K.strut([ex, y - 0.12, ez], [px, y - 0.55, pz], 0.035, ZINC);
    put(K, DRUM, px, (ground + y - 0.55) / 2, pz, 0.045, (y - 0.55 - ground) / 2, 0.045, ZINC, S.enamel, { far: true });
    for (let h = ground + 0.5; h < y - 0.7; h += 1.3) put(K, DRUM, px, h, pz, 0.062, 0.03, 0.062, DARK);
    K.strut([px, ground + 0.16, pz], [ex, ground + 0.05, ez], 0.035, ZINC);
  }
  const a = -L * 0.45, c = W * 0.3, top = y + rise + 0.45, [x, z] = F.at(a, c);
  K.block(x - 0.3, y + rise * 0.4, z - 0.3, x + 0.3, top, z + 0.3, color === 0x76543a ? 0x8f897d : 0x96614a, true, S.brick);
  far(K, x - 0.38, top, z - 0.38, x + 0.38, top + 0.09, z + 0.38, STONE, S.concrete);
  K.soft(x - 0.34, y + rise * 0.69, z - 0.34, x + 0.34, y + rise * 0.69 + 0.1, z + 0.34, ZINC, S.enamel);
  for (const e of [-0.13, 0.13]) { const [u, v] = F.at(a + e, c); K.turn(u, top + 0.09, v, [[0.095, 0], [0.07, 0.3], [0.088, 0.33], [0.06, 0.34], [0.001, 0.3]], 0x9a5238, S.glaze, 9); }
}
// a flat roof from (x0, z0) to (x1, z1) at y: a cooling unit and vents along one corner, coping on the wall round it
export function roofUnits(K, x, z, y) {
  K.stop(x - 0.55, y, z - 0.35, x + 0.55, y + 0.75, z + 0.35, 'metal');
  far(K, x - 0.55, y + 0.08, z - 0.35, x + 0.55, y + 0.75, z + 0.35, 0xaab0b4);
  for (const e of [-0.45, 0.37]) far(K, x + e, y, z - 0.33, x + e + 0.08, y + 0.08, z + 0.33, DARK);
  put(K, DRUM, x - 0.22, y + 0.755, z, 0.26, 0.012, 0.26, DARK);
  for (let k = -3; k <= 3; k++) { const h = Math.sqrt(1 - (k / 3.6) ** 2) * 0.27; K.soft(x - 0.22 - h, y + 0.768, z + k * 0.075 - 0.008, x - 0.22 + h, y + 0.782, z + k * 0.075 + 0.008, STEEL, S.enamel); }
  for (let h = 0.16; h < 0.68; h += 0.07) for (const s of [-1, 1]) K.soft(x - 0.45, y + h, z + s * 0.35 - 0.012, x + 0.45, y + h + 0.025, z + s * 0.35 + 0.012, ZINC, S.enamel);
  K.strut([x + 0.5, y + 0.3, z], [x + 0.95, y + 0.05, z], 0.035, DARK);
  put(K, DRUM, x + 0.95, y + 0.22, z, 0.1, 0.22, 0.1, ZINC, S.metal, { far: true });
  put(K, CONE, x + 0.95, y + 0.53, z, 0.2, 0.12, 0.2, DARK, S.enamel, { far: true });
}
export function coping(K, x0, z0, x1, z1, y) {
  for (const z of [z0, z1 - 0.25]) far(K, x0 - 0.05, y, z - 0.05, x1 + 0.05, y + 0.07, z + 0.3, STONE, S.concrete);
  for (const x of [x0, x1 - 0.25]) far(K, x - 0.05, y, z0 + 0.3, x + 0.3, y + 0.069, z1 - 0.3, STONE, S.concrete);
}
// beside a front door: a lamp, a meter box and its pipe, a vent. F(u0, u1, y0, y1, d0, d1, color, surf) lays on that wall
export function frontage(F, y, w) {
  F(-1.0, -0.86, y + 1.86, y + 1.92, 0, 0.14, DARK, S.enamel);
  F(-1.02, -0.84, y + 1.68, y + 1.86, 0.07, 0.19, 0xfff0c0, S.glaze);
  F(-1.05, -0.81, y + 1.86, y + 1.9, 0.04, 0.22, DARK, S.enamel);
  F(0.92, 1.24, y + 1.15, y + 1.6, 0, 0.1, 0x8d9294, S.enamel);
  F(0.97, 1.19, y + 1.36, y + 1.52, 0.1, 0.108, 0x1c262e, S.glaze);
  F(1.06, 1.1, y, y + 1.15, 0, 0.035, DARK, S.enamel);
  F(-w / 2 + 0.3, -w / 2 + 0.62, y + 0.2, y + 0.42, 0, 0.02, ZINC, S.enamel);
  for (let k = 0; k < 4; k++) F(-w / 2 + 0.33, -w / 2 + 0.59, y + 0.23 + k * 0.045, y + 0.245 + k * 0.045, 0.02, 0.028, DARK, S.enamel);
}
// a big steel shed from (x0, z0) to (x1, z1) on floor y: downpipes, vents on the roof, a track and lamp over the wide door
export function shedTrim(K, x0, z0, x1, z1, y, door) {
  for (const [a, b] of [[x0, z0], [x1, z1], [x0, z1], [x1, z0]]) {
    const x = a + Math.sign(a - (x0 + x1) / 2) * 0.16, z = b - Math.sign(b - (z0 + z1) / 2) * 0.35;
    put(K, DRUM, x, y + 2.8, z, 0.07, 2.8, 0.07, ZINC, S.enamel, { far: true });
    for (let h = 0.6; h < 5.4; h += 1.5) put(K, DRUM, x, y + h, z, 0.09, 0.03, 0.09, DARK);
  }
  for (const k of [-0.25, 0.25]) {
    const x = (x0 + x1) / 2 + (x1 - x0) * k, z = (z0 + z1) / 2;
    K.stop(x - 0.35, y + 5.9, z - 0.35, x + 0.35, y + 6.5, z + 0.35, 'metal');
    put(K, DRUM, x, y + 6.1, z, 0.28, 0.22, 0.28, ZINC, S.metal, { far: true });
    put(K, CONE, x, y + 6.45, z, 0.5, 0.26, 0.5, DARK, S.enamel, { far: true });
  }
  const alongX = door < 2, F = frame(K, (x0 + x1) / 2, (z0 + z1) / 2, alongX), c = (alongX ? z1 - z0 : x1 - x0) / 2, s = door % 2 ? 1 : -1;
  const lay = (a0, h0, d0, a1, h1, d1, color, surf) => F.soft(a0, y + h0, Math.min(s * (c + d0), s * (c + d1)), a1, y + h1, Math.max(s * (c + d0), s * (c + d1)), color, surf);
  lay(-2.6, 4.28, 0, 2.6, 4.4, 0.12, DARK, S.enamel);
  for (const a of [-1.9, 1.8]) lay(a, 4.2, 0.02, a + 0.1, 4.3, 0.1, RUST, S.enamel);
  lay(-0.2, 4.75, 0, 0.2, 4.85, 0.3, DARK, S.enamel); lay(-0.12, 4.68, 0.14, 0.12, 4.75, 0.3, 0xfff0c0, S.glaze);
  for (const a of [-2.3, 2.18]) for (let k = 0; k < 7; k++) lay(a, k * 0.3, 0.075, a + 0.12, k * 0.3 + 0.15, 0.085, YELLOW, S.plain);
}
// a length of high wall: a pier every few metres and the joints between its slabs
export function wallPiers(K, x0, z0, x1, z1, y, tall) {
  const alongX = x1 - x0 > z1 - z0, F = frame(K, x0, z0, alongX), long = alongX ? x1 - x0 : z1 - z0, t = alongX ? z1 - z0 : x1 - x0;
  for (let a = 0.2; a < long - 0.3; a += 4.2) {
    F.far(a, y - 1, -0.07, a + 0.4, y + tall, t + 0.07, 0xa5a29a, S.concrete);
    for (const c of [-0.004, t]) for (const h of [1.6, 3.3]) F.soft(a + 0.4, y + h, c, Math.min(long, a + 4.2), y + h + 0.025, c + 0.004, 0x55534c, S.concrete);
  }
}
// on the works by a radio mast: its cable, drum aerials and the cabinet's doors
export function mastTrim(K, box, spot, y, top, turn) {
  for (let h = 0.1; h < top; h += 3) box(1.52, h, -1.3, 1.58, h + 3, -1.24, DARK, false, S.plain);
  for (let h = 1.5; h < top; h += 3) box(1.4, h, -1.34, 1.6, h + 0.06, -1.2, STEEL, false, S.metal);
  for (const [u, v, h, ry] of [[-1.75, -1.4, 31, Math.PI / 2], [1.4, -1.75, 24.5, 0], [1.75, 1.4, 14, Math.PI / 2]]) {
    const [x, z] = spot(u, v);
    put(K, DRUM, x, y + h, z, 0.45, 0.14, 0.45, PALE, S.enamel, { rx: Math.PI / 2, ry: ry + turn * Math.PI / 2, far: true });
  }
  for (let k = 0; k < 5; k++) box(2.05 + k * 0.2, 0.25, 1.585, 2.17 + k * 0.2, 1.05, 1.6, 0x46524a, false, S.metal);
  box(2.45, 0.6, 1.56, 2.55, 0.75, 1.59, YELLOW, false, S.plain);
}
// the control tower's roof: a dish, whip aerials and floodlights
export function airTrim(K, x, y, z) {
  for (const [u, v, h] of [[-3, -3, 2.2], [3, -3.4, 1.4], [-3.4, 2.6, 3]]) { far(K, x + u - 0.025, y, z + v - 0.025, x + u + 0.025, y + h, z + v + 0.025, STEEL); K.soft(x + u - 0.2, y + h * 0.7, z + v - 0.012, x + u + 0.2, y + h * 0.7 + 0.025, z + v + 0.012, STEEL, S.enamel); }
  put(K, DRUM, x - 1.4, y + 0.25, z - 1.4, 0.1, 0.25, 0.1, DARK, S.enamel, { far: true });
  put(K, DOME, x - 1.4, y + 1, z - 1.4, 0.9, 0.3, 0.9, PALE, S.enamel, { rx: -1.9, far: true });
  for (const [u, v] of [[-4.3, -4.3], [4.1, -4.3], [-4.3, 4.1], [4.1, 4.1]]) { far(K, x + u, y - 0.55, z + v, x + u + 0.2, y - 0.35, z + v + 0.2, DARK); K.soft(x + u + 0.03, y - 0.57, z + v + 0.03, x + u + 0.17, y - 0.55, z + v + 0.17, 0xfff0c0, S.glaze); }
}
// the control tower's outer faces, its walkway among them: bands, slit windows, a door and pipes; y is the ground
export function towerTrim(K, x, z, y) {
  // which way the face runs, where it stands, from and to, and which side is out
  for (const [alongX, c, a, b, out] of [[true, 4, -4, 4, 1], [false, 4, -3.7, 4, 1], [true, -6, -6, 1, -1], [false, -6, -6, -3.7, -1], [false, 1, -6, -4, 1]]) {
    const F = frame(K, x, z, alongX), lay = (a0, h0, a1, h1, d, color, surf, seen) => F[seen](a0, y + h0, Math.min(c, c + out * d), a1, y + h1, Math.max(c, c + out * d), color, surf);
    for (const h of [0, 3, 5.8]) lay(a - 0.05, h, b + 0.05, h + 0.2, 0.07, h ? 0xa9a498 : 0x6e6a62, S.concrete, 'far');
    if (c !== 4) for (let u = a + (b - a > 4 ? 1.4 : 0.9); u < b - 0.6; u += 2.6) for (const h of [1.5, 4.2]) { // the tower's own faces have their windows
      lay(u - 0.3, h, u + 0.3, h + 0.8, 0.02, 0x1c262e, S.glass, 'far');
      lay(u - 0.4, h - 0.08, u + 0.4, h, 0.1, 0xe6e0d2, S.concrete, 'soft'); lay(u - 0.4, h + 0.8, u + 0.4, h + 0.9, 0.08, 0xe6e0d2, S.concrete, 'soft');
      lay(u - 0.015, h, u + 0.015, h + 0.8, 0.03, 0xe6e0d2, S.plain, 'soft');
    }
  }
  far(K, x + 4, y, z + 0.2, x + 4.04, y + 2.3, z + 1.5, 0x46524a);
  K.soft(x + 4, y + 2.3, z + 0.1, x + 4.35, y + 2.38, z + 1.6, DARK, S.enamel); K.soft(x + 4.04, y + 1.05, z + 1.25, x + 4.09, y + 1.15, z + 1.35, STEEL, S.enamel);
  for (const h of [0.45, 1.3]) K.soft(x + 4.04, y + h, z + 0.4, x + 4.06, y + h + 0.45, z + 1.3, 0x3a443e, S.enamel);
  put(K, DRUM, x + 4.1, y + 3, z + 3.6, 0.06, 3, 0.06, ZINC, S.enamel, { far: true });
  for (let h = 0.5; h < 6; h += 1.4) put(K, DRUM, x + 4.1, y + h, z + 3.6, 0.08, 0.03, 0.08, DARK);
}
// a fuel tank as a match draws it: a domed lid, hoops, a ladder and a pipe
export function fuelTank(r, h) {
  const parts = [new THREE.SphereGeometry(r, 16, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.22, 1).translate(0, h, 0), new THREE.CylinderGeometry(0.4, 0.4, 0.3, 10).translate(0, h + r * 0.22, 0),
    ...[0.15, h * 0.33, h - 0.15].map(y => new THREE.CylinderGeometry(r + 0.06, r + 0.06, 0.18, 16, 1, true).translate(0, y, 0)),
    ...[-0.25, 0.25].map(x => new THREE.BoxGeometry(0.06, h + 0.4, 0.06).translate(x, (h + 0.4) / 2, -r - 0.14)),
    ...Array.from({ length: Math.floor(h / 0.35) }, (_, k) => new THREE.BoxGeometry(0.5, 0.04, 0.04).translate(0, 0.3 + k * 0.35, -r - 0.14)),
    new THREE.CylinderGeometry(0.16, 0.16, 2.4, 8).translate(r + 0.2, 1.2, 0), new THREE.TorusGeometry(0.3, 0.05, 6, 12).translate(r + 0.2, 2.45, 0)].map(flat);
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) g.setAttribute(name, new THREE.Float32BufferAttribute(parts.flatMap(p => Array.from(p.attributes[name].array)), 3));
  return g;
}

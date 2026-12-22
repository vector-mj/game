// The drop plane: a high-winged military transport of our own design, four propellers, rear ramp open.
// Its nose points along +z, +x is its left. Shapes are made in code; the skin is painted on a canvas (in the worker).
import * as THREE from '../../vendor/three.js';

const V = THREE.Vector3, { PI, sin, cos, abs, max, min, sign, sqrt, hypot, floor } = Math;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => min(b, max(a, x)), pow = (x, e) => sign(x) * abs(x) ** e;

// ---------- the sheet the skin is painted on: where each part lies on it, as shares of its width and height ----------
const AREA = { hull: [0, 0, 1, 0.5], wing: [0, 0.5, 1, 0.25], pod: [0, 0.75, 0.5, 0.25], dark: [0.5, 0.75, 0.125, 0.125], metal: [0.625, 0.75, 0.125, 0.125], lining: [0.75, 0.75, 0.25, 0.125], floor: [0.75, 0.875, 0.25, 0.125], rubber: [0.5, 0.875, 0.125, 0.125], red: [0.625, 0.875, 0.125, 0.125] };
const SPAN = 41, NOSE = 17.5, TAIL = -18;

// ---------- the hull: [z, half width, bottom, top, squareness], nose first ----------
const HULL = [[17.5, 0.05, -0.55, -0.45, 1], [17.2, 0.55, -1.1, 0.1, 1], [16.4, 1.15, -1.62, 0.65, 0.95], [15.2, 1.68, -1.98, 1.12, 0.9], [14, 1.98, -2.15, 1.95, 0.85], [12.6, 2.2, -2.25, 2.38, 0.8], [10, 2.32, -2.3, 2.45, 0.75], [4, 2.32, -2.3, 2.45, 0.75],
  [-3, 2.32, -2.3, 2.45, 0.75], [-5, 2.3, -2.22, 2.45, 0.75], [-8, 2.15, -1.45, 2.45, 0.8], [-11, 1.8, -0.35, 2.45, 0.85], [-14, 1.22, 0.75, 2.4, 0.9], [-16.5, 0.65, 1.45, 2.32, 1], [-18, 0.18, 1.82, 2.18, 1]];
function hullAt(z) {
  let i = 0;
  while (i < HULL.length - 2 && z < HULL[i + 1][0]) i++;
  const a = HULL[i], b = HULL[i + 1], t = clamp((a[0] - z) / (a[0] - b[0]), 0, 1);
  return a.map((v, k) => lerp(v, b[k], t));
}
// t: round from the top, toward +x
const hullPoint = (z, t, grow = 0) => { const [, w, y0, y1, sq] = hullAt(z), cy = (y0 + y1) / 2, ry = (y1 - y0) / 2; return [(w + grow) * pow(sin(t), sq), cy + (ry + grow) * pow(cos(t), sq), z]; };
const RAMP = [-12.6, -5], OPEN = 0.74; // the stretch cut out of the belly, and how far round from the bottom

function maker() {
  const pos = [], uv = [], idx = [];
  // a sheet of nu by nv; at(u, v) gives a point, area where on the painting, uvs(p, u, v) where in that area
  function sheet(nu, nv, at, area, uvs = (p, u, v) => [u, v], flip = false, skip) {
    const base = pos.length / 3, [ax, ay, aw, ah] = AREA[area];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = at(u, v), [s, t] = uvs(p, u, v);
      pos.push(...p); uv.push(ax + clamp(s, 0.002, 0.998) * aw, ay + clamp(t, 0.002, 0.998) * ah);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (skip?.((i + 0.5) / nu, (j + 0.5) / nv)) continue;
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      idx.push(...(flip ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
    }
  }
  // a rounded tube along z: [z, radius x, radius y, centre x, centre y] from front to back
  function tube(rows, area, n = 20, uvs, flip) {
    sheet(n, rows.length - 1, (u, v) => { const [z, rx, ry, cx = 0, cy = 0] = rows[Math.round(v * (rows.length - 1))], t = u * PI * 2; return [cx + sin(t) * rx, cy + cos(t) * ry, z]; }, area, uvs ?? ((p, u, v) => [v, u]), flip);
  }
  function box(cx, cy, cz, w, h, d, area, turn) {
    const g = new THREE.BoxGeometry(w, h, d), q = new V(), e = turn && new THREE.Euler(...turn), base = pos.length / 3, [ax, ay, aw, ah] = AREA[area];
    for (let i = 0; i < g.attributes.position.count; i++) { q.fromBufferAttribute(g.attributes.position, i); if (e) q.applyEuler(e); pos.push(q.x + cx, q.y + cy, q.z + cz); uv.push(ax + (0.05 + 0.9 * g.attributes.uv.getX(i)) * aw, ay + (0.05 + 0.9 * g.attributes.uv.getY(i)) * ah); }
    for (const i of g.index.array) idx.push(base + i);
  }
  // a rod from a to b
  function rod(a, b, r, area, n = 6) {
    const A = new V(...a), d = new V(...b).sub(A), x = new V(0, 1, 0).cross(d).normalize(), y = d.clone().cross(x).normalize();
    if (!x.lengthSq()) x.set(1, 0, 0), y.set(0, 0, 1);
    sheet(n, 1, (u, v) => { const t = u * PI * 2; return A.clone().addScaledVector(d, v).addScaledVector(x, cos(t) * r).addScaledVector(y, sin(t) * r).toArray(); }, area);
  }
  function done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  return { sheet, tube, box, rod, done };
}

// ---------- the parts ----------
function airframe(low) {
  const M = maker(), n = low ? 0.55 : 1, seg = k => max(4, Math.round(k * n));
  const zs = [...new Set([...HULL.map(r => r[0]), ...RAMP, 16.8, 15.8, 14.6, 13.3, 11.3, 8, 6, 2, 0, -1.5, -6.5, -9.5, -12.6, -15.2])].sort((a, b) => b - a);
  const inRamp = (z, t) => z < RAMP[1] && z > RAMP[0] && cos(t) < -OPEN;
  const hullUV = (p, u) => [(p[2] - TAIL) / (NOSE - TAIL), u];
  // the skin, seam along the belly so both sides are painted whole
  M.sheet(seg(56), zs.length - 1, (u, v) => hullPoint(zs[Math.round(v * (zs.length - 1))], (u - 0.5) * PI * 2), 'hull', hullUV, false,
    (u, v) => { const k = floor(v * (zs.length - 1)), z = (zs[k] + zs[k + 1]) / 2; return inRamp(z, (u - 0.5) * PI * 2); });
  // the cargo hold: a lining inside, a floor, ribs, seats, and a bulkhead ahead
  const hold = zs.filter(z => z <= 8 && z >= -12.6);
  M.sheet(seg(32), hold.length - 1, (u, v) => hullPoint(hold[Math.round(v * (hold.length - 1))], (u - 0.5) * PI * 2, -0.14), 'lining', (p, u) => [(p[2] + 13) / 21, u], true,
    (u, v) => { const k = floor(v * (hold.length - 1)), z = (hold[k] + hold[k + 1]) / 2; return inRamp(z, (u - 0.5) * PI * 2); });
  const deck = z => max(-1.55, hullAt(z)[2] + 0.55);
  M.sheet(1, 8, (u, v) => { const z = lerp(8, -5, v); return [(u - 0.5) * 3.7, -1.55, z]; }, 'floor', (p, u, v) => [v, u], true);
  M.box(0, 0.1, 8, 4.3, 3.9, 0.1, 'lining'); M.box(0.7, -0.45, 7.93, 0.8, 1.8, 0.06, 'dark'); // the way to the cockpit
  for (let z = 7; z >= -12; z -= low ? 2.6 : 1.3) M.sheet(seg(24), 1, (u, v) => { const t = (u - 0.5) * PI * 2 * (z < RAMP[1] ? 0.72 : 0.86); return hullPoint(z + v * 0.12, t, -0.2); }, 'metal', undefined, true);
  for (const x of [-1, 1]) {
    M.box(x * 1.78, -1.05, 1.5, 0.45, 0.06, 11, 'red'); M.box(x * 2.02, -0.55, 1.5, 0.06, 0.95, 11, 'red'); // webbing benches
    if (!low) for (let z = -3.5; z <= 7; z += 1.3) M.rod([x * 1.6, -1.08, z], [x * 1.8, -1.55, z], 0.035, 'metal', 4);
    M.rod([x * 1.1, 1.75, 7.5], [x * 1.1, 1.75, -5], 0.025, 'metal', 4); // static line
    // cut edges of the opening
    M.sheet(1, 6, (u, v) => { const z = lerp(RAMP[1], RAMP[0], v), t = x * (PI - Math.acos(OPEN)); return hullPoint(z, t, -0.14 * u); }, 'metal', undefined, x < 0);
  }
  M.box(0, 1.55, -4.7, 0.5, 0.22, 0.14, 'dark'); // jump lights housing
  // the ramp, let down from the floor's end, and the door above it drawn up inside
  const hinge = [-1.55, RAMP[1]], slope = 0.24, len = 4.9;
  const ramp = (u, v, up) => [(u - 0.5) * lerp(3.6, 2.9, v), hinge[0] - sin(slope) * len * v + up, hinge[1] - cos(slope) * len * v];
  M.sheet(4, 6, (u, v) => ramp(u, v, 0), 'floor', (p, u, v) => [v, u], true);
  M.sheet(4, 6, (u, v) => ramp(u, v, -0.22), 'hull', (p, u, v) => [0.18 - v * 0.14, 0.5 + (u - 0.5) * 0.16]);
  for (const x of [-1, 1]) {
    M.sheet(6, 1, (u, v) => ramp(x > 0 ? 1 : 0, u, -0.22 * v), 'metal', undefined, x > 0);
    M.rod([x * 1.95, -0.2, -6.2], ramp(x > 0 ? 0.97 : 0.03, 0.75, 0.02), 0.05, 'metal'); // its arms
  }
  M.sheet(4, 1, (u, v) => ramp(u, 1, -0.22 * v), 'metal');
  M.sheet(4, 6, (u, v) => { const z = lerp(-6.5, -12.4, v); return [(u - 0.5) * lerp(2.9, 1.8, v), lerp(1.35, 1.75, v) - 0.1 * (2 * u - 1) ** 2, z]; }, 'lining');

  // wing: an airfoil from tip to tip, thicker at the root, tips a little low; flaps and ailerons apart, a little down
  const wingAt = x => { const s = abs(x) / (SPAN / 2); return { y: 2.72 - 0.55 * s, le: 4.2 - 0.9 * s, chord: abs(x) < 6 ? 5 : lerp(5, 2.3, (abs(x) - 6) / (SPAN / 2 - 6)), th: lerp(0.66, 0.24, s) }; };
  const foil = (c, side) => (0.6 * sqrt(c) - 0.13 * c - 0.36 * c * c + 0.1 * c ** 3 - 0.21 * c ** 4) * 2.2 * (side > 0 ? 1 : -0.55);
  const xs = [-20.5, -19.6, -17, -14, -12.4, -11, -9.6, -7, -5.6, -4.2, -2.3, 0, 2.3, 4.2, 5.6, 7, 9.6, 11, 12.4, 14, 17, 19.6, 20.5];
  const surface = (side, from, to, drop) => M.sheet(seg(10), xs.length - 1, (u, v) => {
    const x = xs[Math.round(v * (xs.length - 1))], W = wingAt(x), c = lerp(from, to, u), tip = abs(x) > 20 ? 0.25 : 1, end = u === 1 && to === 1 ? 0.1 : 1;
    const behind = max(0, c - 0.74);
    return [x, W.y + foil(c, side) * W.th * tip * end - behind * drop * W.chord, W.le - c * W.chord];
  }, 'wing', (p, u) => [p[0] / SPAN + 0.5, lerp(from, to, u)], side < 0);
  for (const side of [1, -1]) {
    surface(side, 0, 0.735, 0);
    for (let k = 0; k < xs.length - 1; k++) { // the moving parts, each a sheet of its own, with a slot between
      const a = xs[k], b = xs[k + 1], mid = abs((a + b) / 2), flap = mid > 2.3 && mid < 12.4, drop = flap ? 0.2 : mid < 19.6 && mid > 12.4 ? 0.05 : 0;
      M.sheet(3, 1, (u, v) => { const x = lerp(a, b, v), W = wingAt(x), c = lerp(0.75, 1, u), tip = abs(x) > 20 ? 0.25 : 1; return [x, W.y + foil(c, side) * W.th * tip - (c - 0.74) * drop * W.chord, W.le - c * W.chord - (flap ? 0.08 : 0.02)]; }, 'wing', (p, u) => [p[0] / SPAN + 0.5, lerp(0.75, 1, u)], side < 0);
    }
  }
  M.tube([[6, 0.1, 0.1, 0, 2.45], [5, 1.3, 0.5, 0, 2.5], [3, 2.0, 0.72, 0, 2.45], [0, 2.0, 0.66, 0, 2.45], [-2, 1.2, 0.45, 0, 2.4], [-3.6, 0.1, 0.1, 0, 2.35]], 'pod', seg(24)); // the fairing over the wing root
  for (const x of [-8.3, -3.4, 3.4, 8.3]) { const W = wingAt(x), z = W.le - W.chord * 0.72; M.tube([[z + 1.3, 0.02, 0.02, x, W.y - 0.2], [z + 0.3, 0.15, 0.24, x, W.y - 0.42], [z - 1.3, 0.13, 0.2, x, W.y - 0.55], [z - 2.4, 0.02, 0.02, x, W.y - 0.5]], 'pod', seg(10)); } // flap tracks

  // engines: nacelle, intake, exhaust
  const props = [];
  for (const x of [-11.6, -6.2, 6.2, 11.6]) {
    const W = wingAt(x), y = W.y - 0.42, f = W.le + 2.5;
    M.tube([[f, 0.5, 0.5, x, y], [f - 0.12, 0.62, 0.64, x, y - 0.02], [f - 0.8, 0.7, 0.78, x, y - 0.08], [f - 2, 0.68, 0.8, x, y - 0.08], [f - 3.4, 0.56, 0.62, x, y], [f - 5, 0.34, 0.36, x, y + 0.12], [f - 6, 0.05, 0.05, x, y + 0.2]], 'pod', seg(22), (p, u, v) => [v, u]);
    M.tube([[f - 0.01, 0.5, 0.5, x, y], [f - 0.35, 0.34, 0.34, x, y]], 'dark', seg(22), undefined, true); // inside the lip
    M.tube([[f - 0.3, 0.34, 0.34, x, y], [f - 0.32, 0.02, 0.02, x, y]], 'dark', seg(16), undefined, true);
    M.box(x, y - 0.82, f - 0.9, 0.5, 0.3, 0.9, 'dark'); // oil cooler intake
    const out = sign(x);
    M.tube([[f - 2.7, 0.2, 0.22, x + out * 0.62, y - 0.1], [f - 3.7, 0.25, 0.27, x + out * 0.66, y - 0.14]], 'metal', seg(12)); // exhaust
    M.tube([[f - 3.7, 0.2, 0.22, x + out * 0.66, y - 0.14], [f - 3.4, 0.02, 0.02, x + out * 0.66, y - 0.14]], 'dark', seg(12), undefined, true);
    props.push([x, y, f + 0.28]);
  }
  // wheel houses along the lower sides
  for (const x of [-1, 1]) M.tube([[6.5, 0.05, 0.05, x * 2.1, -1.6], [5, 0.6, 0.7, x * 2.22, -1.6], [2.5, 0.85, 0.85, x * 2.3, -1.62], [-2.5, 0.85, 0.85, x * 2.3, -1.62], [-4.6, 0.5, 0.6, x * 2.15, -1.55], [-6, 0.05, 0.05, x * 2, -1.45]], 'pod', seg(22), (p, u, v) => [v, u]);
  for (const x of [-1, 1]) for (const [y, z0, z1] of [[-1.3, -2.4, 2.2]]) { // main gear doors
    const o = x * 3.09, q = x * 3.11;
    M.rod([o, y, z0], [o, y, z1], 0.022, 'dark', 4); M.rod([o, y - 0.64, z0], [o, y - 0.64, z1], 0.022, 'dark', 4);
    for (const z of [z0, (z0 + z1) / 2, z1]) { M.rod([o, y, z], [q + x * 0.05, y - 0.32, z], 0.022, 'dark', 4); M.rod([q + x * 0.05, y - 0.32, z], [o, y - 0.64, z], 0.022, 'dark', 4); }
  }
  // tail: a swept fin with its rudder, the tailplane on top with its elevators
  const slab = (area, span, le, chord, place, th, uvs, hingeAt) => { for (const side of [1, -1]) for (const [c0, c1] of [[0, hingeAt - 0.008], [hingeAt + 0.008, 1]]) M.sheet(seg(8), 8, (u, v) => { const c = lerp(c0, c1, u); return place(v * span, le(v) - c * chord(v), foil(c, side) * th * (v === 1 ? 0.3 : 1) * 0.5); }, area, (p, u, v) => uvs(lerp(c0, c1, u), v, side), side < 0 !== place.mirrored); };
  const fin = (s, z, t) => [t, 2.15 + s, z]; fin.mirrored = false;
  slab('wing', 6.4, v => lerp(-10.2, -15.6, v), v => lerp(5.6, 2.7, v), fin, 0.6, (c, v) => [0.86 + v * 0.13, c], 0.68);
  M.tube([[-6.5, 0.02, 0.02, 0, 2.4], [-10.5, 0.16, 0.35, 0, 2.5], [-13, 0.12, 0.2, 0, 2.5]], 'pod', 8); // dorsal strake
  for (const k of [1, -1]) { const tail = (s, z, t) => [k * s, 8.55 + t - s * 0.012, z]; tail.mirrored = k > 0; slab('wing', 7.6, v => lerp(-15.2, -17.4, v), v => lerp(2.9, 1.4, v), tail, 0.42, (c, v) => [0.5 - k * (0.04 + v * 0.18), c], 0.64); }
  M.tube([[-14.6, 0.03, 0.03, 0, 8.55], [-15.8, 0.3, 0.34, 0, 8.55], [-18, 0.24, 0.26, 0, 8.55], [-19.2, 0.02, 0.02, 0, 8.55]], 'pod', seg(14));
  // odds and ends: aerials, pitot tubes, wires, lights' housings, a refuelling probe's blister
  for (const [z, h] of [[12, 0.45], [8.6, 0.3], [-4.5, 0.55], [-7, 0.3]]) M.box(0, hullAt(z)[3] + h / 2 - 0.05, z, 0.05, h, 0.35, 'dark', [-0.45, 0, 0]);
  for (const [z, h] of [[13, 0.3], [7, 0.45]]) M.box(0, hullAt(z)[2] - h / 2 + 0.05, z, 0.05, h, 0.3, 'dark', [0.45, 0, 0]);
  for (const x of [-1, 1]) { const p = hullPoint(15.4, x * 1.9); M.rod(p, [p[0] * 1.12, p[1], p[2] + 0.1], 0.03, 'metal'); M.rod([p[0] * 1.12, p[1], p[2] + 0.1], [p[0] * 1.12, p[1], p[2] + 0.7], 0.025, 'metal'); }
  M.rod([0, 2.95, 11], [0, 8.2, -15.6], 0.008, 'dark', 3); // long wire
  if (!low) for (let i = 0; i < 6; i++) for (const k of [1, -1]) { const x = k * (13 + i * 1.3), W = wingAt(x), z = W.le - W.chord; M.rod([x, W.y - 0.02, z], [x, W.y - 0.05, z - 0.45], 0.012, 'dark', 3); } // static wicks
  return { skin: M.done(), props, lights: [[20.5, wingAt(20.5).y, wingAt(20.5).le - 0.3, 0xff3020], [-20.5, wingAt(20.5).y, wingAt(20.5).le - 0.3, 0x30ff70], [0, 8.55, -19.25, 0xffffff], [0, 3.3, 0.5, 0xff5030], [-0.12, 1.55, -4.62, 0x30ff50]] };
}

// cockpit windows: two rows of panes wrapped round the nose, frames left between them
function glazing() {
  const M = maker(), pane = (t0, t1, z0, z1, z2, z3) => M.sheet(4, 4, (u, v) => hullPoint(lerp(lerp(z0, z2, u), lerp(z1, z3, u), v), lerp(t0, t1, u), 0.03), 'dark');
  for (const k of [1, -1]) {
    const q = (a, b, z0, z1, z2, z3) => k > 0 ? pane(a, b, z0, z1, z2, z3) : pane(-b, -a, z2, z3, z0, z1);
    q(0.025, 0.3, 15.25, 14.1, 15.2, 14.05); q(0.33, 0.66, 15.2, 14.05, 14.95, 13.85); q(0.69, 1.02, 14.9, 13.8, 14.3, 13.4); q(1.05, 1.34, 14.2, 13.4, 13.6, 13.0);
    q(1.0, 1.38, 15.3, 14.65, 14.85, 14.4); // the low window by the pilot's feet
  }
  return M.done();
}

// one propeller: six swept blades on a spinner, facing +z
function propeller(low) {
  const M = maker();
  M.tube([[0.75, 0.02, 0.02], [0.6, 0.18, 0.18], [0.3, 0.33, 0.33], [-0.05, 0.4, 0.4], [-0.3, 0.38, 0.38]], 'metal', low ? 10 : 18);
  for (let b = 0; b < 6; b++) {
    const a = b / 6 * PI * 2, c = cos(a), s = sin(a);
    for (const face of [1, -1]) M.sheet(low ? 1 : 3, low ? 3 : 7, (u, v) => {
      const r = 0.3 + v * 2.25, w = 0.16 + 0.2 * sin(PI * min(1, v * 0.85 + 0.12)), twist = lerp(1.15, 0.38, v), sweep = 0.22 * v * v;
      const e = (u - 0.5) * w - sweep, x = e * cos(twist), z = e * sin(twist) + face * 0.018 * sin(PI * u) * (1 - 0.6 * v);
      return [c * r - s * x, s * r + c * x, z];
    }, 'rubber', (p, u, v) => [u, v], face < 0);
    M.rod([c * 0.25, s * 0.25, 0], [c * 0.5, s * 0.5, 0], 0.11, 'dark', 6);
  }
  return M.done();
}

// ---------- painting ----------
export function paintSkin(size) { // size: width of the colour sheet; gives colour, bumps (as normals) and roughness
  const S = size, half = S / 2, make = w => { const c = new OffscreenCanvas(w, w), g = c.getContext('2d'); return [c, g]; };
  const [color, C] = make(S), [rough, R] = make(half), [high, H] = make(half);
  let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  H.fillStyle = '#808080'; H.fillRect(0, 0, half, half); R.fillStyle = 'rgb(0,150,0)'; R.fillRect(0, 0, half, half);
  const at = name => { const [x, y, w, h] = AREA[name]; return [x * S, y * S, w * S, h * S]; };
  const fill = (name, col, r) => { const [x, y, w, h] = at(name); C.fillStyle = col; C.fillRect(x, y, w, h); R.fillStyle = `rgb(0,${r},0)`; R.fillRect(x / 2, y / 2, w / 2, h / 2); };
  const paint = '#939d98';
  fill('hull', paint, 150); fill('wing', '#8d9792', 145); fill('pod', paint, 150); fill('dark', '#171b1e', 60); fill('metal', '#8a8f92', 95); fill('lining', '#8a8f78', 225); fill('floor', '#3e4140', 180); fill('rubber', '#1f2021', 140); fill('red', '#7a2a24', 235);
  // patches of newer and older paint, and grain
  for (const name of ['hull', 'wing', 'pod', 'lining']) {
    const [x, y, w, h] = at(name);
    C.save(); C.beginPath(); C.rect(x, y, w, h); C.clip();
    for (let i = 0; i < w * h / 4200; i++) { C.fillStyle = rnd() < 0.5 ? `rgba(30,36,30,${0.03 + 0.08 * rnd()})` : `rgba(190,196,180,${0.03 + 0.07 * rnd()})`; C.fillRect(x + rnd() * w, y + rnd() * h, S / 90 * (0.3 + 2 * rnd()), S / 140 * (0.3 + 2 * rnd())); }
    for (let i = 0; i < w * h / 90; i++) { C.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,240,0.1)'; C.fillRect(x + rnd() * w, y + rnd() * h, 1.5, 1.5); }
    C.restore();
  }
  // a seam: a dark line, a groove, and rivets along both sides
  const k = S / 2048;
  const seam = (x0, y0, x1, y1, rivets = true) => {
    C.strokeStyle = 'rgba(20,24,20,0.55)'; C.lineWidth = max(1, 1.4 * k); C.beginPath(); C.moveTo(x0, y0); C.lineTo(x1, y1); C.stroke();
    C.strokeStyle = 'rgba(220,225,210,0.16)'; C.beginPath(); C.moveTo(x0 + 1.5 * k, y0 + 1.5 * k); C.lineTo(x1 + 1.5 * k, y1 + 1.5 * k); C.stroke();
    H.strokeStyle = '#303030'; H.lineWidth = max(1, 1.2 * k); H.beginPath(); H.moveTo(x0 / 2, y0 / 2); H.lineTo(x1 / 2, y1 / 2); H.stroke();
    if (!rivets) return;
    const len = hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
    for (let d = 3 * k; d < len; d += 7 * k) for (const side of [-4.5, 4.5]) {
      const x = x0 + (x1 - x0) * d / len + nx * side * k, y = y0 + (y1 - y0) * d / len + ny * side * k;
      C.fillStyle = 'rgba(25,30,25,0.5)'; C.fillRect(x, y, 2 * k, 2 * k); C.fillStyle = 'rgba(225,230,215,0.3)'; C.fillRect(x - k, y - k, 1.5 * k, 1.5 * k);
      H.fillStyle = '#c8c8c8'; H.fillRect(x / 2 - 0.5, y / 2 - 0.5, max(1, 1.6 * k), max(1, 1.6 * k));
    }
  };
  // hull: frames round it and stringers along it. x = along (tail at the left), y = round (top in the middle)
  const [hx, hy, hw, hh] = at('hull'), X = z => hx + (z - TAIL) / (NOSE - TAIL) * hw, Y = t => hy + (t / (PI * 2) + 0.5) * hh;
  for (const z of [16.4, 15.6, 13.1, 11.4, 9.6, 8, 6.4, 4.6, 3, 1.2, -0.6, -2.4, -4, -5, -6.8, -8.6, -10.4, -12.6, -14.2, -15.8]) seam(X(z), hy, X(z), hy + hh);
  for (const t of [-2.75, -2.2, -1.65, -1.05, -0.5, 0, 0.5, 1.05, 1.65, 2.2, 2.75]) seam(hx, Y(t), hx + hw, Y(t), abs(t) > 0.2);
  for (let i = 0; i < 90; i++) { // hatches with their fasteners
    const x = hx + rnd() * (hw - 90 * k), y = hy + rnd() * (hh - 70 * k), w = (16 + 50 * rnd()) * k, h = (12 + 36 * rnd()) * k;
    C.fillStyle = `rgba(${rnd() < 0.5 ? '40,48,40' : '170,178,160'},0.1)`; C.fillRect(x, y, w, h);
    C.strokeStyle = 'rgba(20,24,20,0.6)'; C.lineWidth = max(1, k); C.strokeRect(x, y, w, h); H.strokeStyle = '#404040'; H.strokeRect(x / 2, y / 2, w / 2, h / 2);
    C.fillStyle = 'rgba(30,34,30,0.8)'; for (const [u, v] of [[0.1, 0.12], [0.9, 0.12], [0.1, 0.88], [0.9, 0.88]]) C.fillRect(x + u * w, y + v * h, 2.5 * k, 2.5 * k);
  }
  // words, the right way round on both sides
  const word = (text, z, t, px, col, width) => {
    C.save(); C.translate(X(z), Y(t)); if (t > 0) C.scale(-1, 1); else C.scale(1, -1); if (abs(t) < 0.3) C.rotate(PI / 2);
    C.font = `700 ${px * k}px sans-serif`; C.textAlign = 'center'; C.textBaseline = 'middle'; C.fillStyle = col; C.fillText(text, 0, 0, width && width * k); C.restore();
  };
  for (const side of [1, -1]) {
    const t = side * 1.55;
    const door = (z, w, t0, t1) => { const x = X(z - w / 2), y = min(Y(side * t0), Y(side * t1)), dw = w / (NOSE - TAIL) * hw, dh = abs(Y(t1) - Y(t0)); C.strokeStyle = '#1c211c'; C.lineWidth = 3 * k; C.strokeRect(x, y, dw, dh); C.strokeStyle = 'rgba(205,190,90,0.8)'; C.lineWidth = 2 * k; C.strokeRect(x - 5 * k, y - 5 * k, dw + 10 * k, dh + 10 * k); H.strokeStyle = '#202020'; H.lineWidth = 2 * k; H.strokeRect(x / 2, y / 2, dw / 2, dh / 2); C.fillStyle = '#20262b'; C.beginPath(); C.arc(x + dw / 2, side > 0 ? y + dh * 0.28 : y + dh * 0.72, 9 * k, 0, 2 * PI); C.fill(); };
    door(-3.4, 1.0, 1.2, 2.2); door(9.4, 1.1, 1.25, 2.25); // troop door and crew door
    for (let z = -1; z <= 9; z += 2.5) { C.fillStyle = '#9aa29a'; C.beginPath(); C.arc(X(z), Y(side * 1.2), 9 * k, 0, 7); C.fill(); C.fillStyle = '#182026'; C.beginPath(); C.arc(X(z), Y(side * 1.2), 6.5 * k, 0, 7); C.fill(); }
    C.fillStyle = '#a8332a'; C.fillRect(X(7.55), min(Y(side * 0.6), Y(side * 2.5)), 7 * k, abs(Y(2.5) - Y(0.6))); // propeller line
    word('DANGER  PROPELLER', 7.55, side * 2.62, 13, '#d8cfae');
    word('417', -9, t * 0.9, 60, '#262c28'); word('TX-417', -3.4, side * 0.9, 20, '#262c28');
    word('RESCUE ▶', 12, side * 1.35, 17, '#d8b83a'); word('CUT HERE IN EMERGENCY', 2, side * 0.75, 12, '#d8b83a');
    for (const z of [12.2, -7.4, 5]) word('NO STEP', z, side * 0.55, 10, '#2a302a');
    word('EXT PWR 28V DC', 10.8, side * 2.45, 10, '#e0ddc8'); word('JACK HERE', -1.5, side * 2.75, 10, '#e0ddc8');
    C.strokeStyle = '#d8cfae'; C.lineWidth = 2 * k; C.setLineDash([10 * k, 8 * k]); C.strokeRect(X(1.2), min(Y(side * 0.45), Y(side * 1.0)), 90 * k, abs(Y(1.0) - Y(0.45))); C.setLineDash([]);
  }
  C.fillStyle = '#2c332e'; C.beginPath(); C.moveTo(X(17.5), hy + hh * 0.34); C.quadraticCurveTo(X(15.3), hy + hh * 0.38, X(15.7), hy + hh * 0.5); C.quadraticCurveTo(X(15.3), hy + hh * 0.62, X(17.5), hy + hh * 0.66); C.fill(); // glare panel
  for (const y of [hy, hy + hh - 14 * k]) { C.strokeStyle = '#161a16'; C.lineWidth = 3 * k; C.strokeRect(X(11), y, X(13.2) - X(11), 14 * k); C.strokeRect(X(13.3), y, X(14) - X(13.3), 14 * k); } // nose gear doors, either side of the belly's middle
  C.fillStyle = '#5a615d'; C.fillRect(X(16.2), hy, X(17.5) - X(16.2), hh); seam(X(16.2), hy, X(16.2), hy + hh); // radome
  // dirt that runs down from seams and openings (down is away from the middle row), and a grimy belly
  const streak = (x, y, len, a, wide, col) => { const g = C.createLinearGradient(x, y, x, y + len); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); C.fillStyle = g; C.fillRect(x, min(y, y + len), wide, abs(len)); };
  for (let i = 0; i < 520; i++) { const x = hx + rnd() * hw, side = rnd() < 0.5 ? 1 : -1, y = Y(side * (0.6 + 2 * rnd())); streak(x, y, side * (20 + 110 * rnd()) * k, 0.1 + 0.22 * rnd(), (1 + 4 * rnd()) * k, rnd() < 0.8 ? '22,24,18' : '96,70,44'); }
  for (const [y0, y1] of [[hy, hy + hh * 0.14], [hy + hh, hy + hh * 0.86]]) { const g = C.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(20,20,14,0.6)'); g.addColorStop(1, 'rgba(20,20,14,0)'); C.fillStyle = g; C.fillRect(hx, min(y0, y1), hw, abs(y1 - y0)); }
  // wing and tail: x = along the span, y = leading edge to trailing edge
  const [wx, wy, ww, wh] = at('wing'), U = x => wx + (x / SPAN + 0.5) * ww, W = c => wy + c * wh;
  for (let x = -20; x <= 20; x += 1.6) seam(U(x), wy, U(x), wy + wh);
  for (const c of [0.14, 0.38, 0.56, 0.72]) seam(wx, W(c), wx + ww, W(c));
  C.fillStyle = '#25282a'; C.fillRect(wx, wy, ww, wh * 0.055); C.fillStyle = 'rgba(190,195,200,0.55)'; for (let i = 0; i < 1600; i++) C.fillRect(wx + rnd() * ww, wy + wh * (0.05 + 0.03 * rnd() * rnd()), 2.5 * k, 2.5 * k); // boot, and paint chipped behind it
  for (const x of [-11.6, -6.2, 6.2, 11.6]) { // soot and oil drawn back from the engines
    for (let i = 0; i < 46; i++) { const off = (rnd() - 0.5) * 1.6; streak(U(x + sign(x) * 0.6 + off) , W(0.2 + 0.25 * rnd()), wh * (0.35 + 0.55 * rnd()), (0.16 + 0.2 * rnd()) * (1 - abs(off)), (3 + 9 * rnd()) * k, '18,16,12'); }
  }
  for (let i = 0; i < 200; i++) streak(wx + rnd() * ww, W(0.56 + 0.2 * rnd()), wh * 0.25 * rnd(), 0.15, (1 + 3 * rnd()) * k, '24,26,20');
  for (const x of [-4, 4]) { C.fillStyle = 'rgba(24,26,26,0.75)'; C.fillRect(U(x) - 2 * k, W(0.1), 4 * k, wh * 0.6); } // walkway lines
  C.font = `700 ${13 * k}px sans-serif`; C.textAlign = 'center'; C.fillStyle = '#262c28';
  for (const x of [-15, -9, 9, 15]) { C.fillText('NO STEP', U(x), W(0.66)); C.fillText('FUEL', U(x * 0.6), W(0.3)); C.beginPath(); C.arc(U(x * 0.6), W(0.34), 6 * k, 0, 7); C.stroke(); }
  // nacelles and fairings: x = front to back, y = round
  const [px, py, pw, ph] = at('pod');
  for (const u of [0.1, 0.24, 0.42, 0.62, 0.8]) seam(px + u * pw, py, px + u * pw, py + ph);
  for (const v of [0.25, 0.5, 0.75]) seam(px, py + v * ph, px + pw, py + v * ph, false);
  C.fillStyle = '#9aa0a2'; C.fillRect(px, py, pw * 0.045, ph); R.fillStyle = 'rgb(0,80,0)'; R.fillRect(px / 2, py / 2, pw * 0.022, ph / 2); // bare intake lip
  C.fillStyle = '#c8a832'; C.fillRect(px + pw * 0.07, py, 4 * k, ph);
  for (let i = 0; i < 260; i++) { const y = py + rnd() * ph, x = px + (0.35 + 0.5 * rnd()) * pw, len = (40 + 200 * rnd()) * k, g = C.createLinearGradient(x, 0, x + len, 0); g.addColorStop(0, 'rgba(16,14,10,0.3)'); g.addColorStop(1, 'rgba(16,14,10,0)'); C.fillStyle = g; C.fillRect(x, y, len, (1 + 4 * rnd()) * k); }
  // the hold: ribs, stringers, quilted lining, cables and labels; the floor: tracks, tread and tie-down rings
  const [lx, ly, lw, lh] = at('lining');
  for (let x = 0; x <= lw; x += lw / 21) { C.fillStyle = '#7b8070'; C.fillRect(lx + x, ly, 4 * k, lh); C.fillStyle = 'rgba(0,0,0,0.4)'; C.fillRect(lx + x + 4 * k, ly, 3 * k, lh); }
  for (let y = 0; y <= lh; y += lh / 14) { C.fillStyle = 'rgba(20,22,16,0.5)'; C.fillRect(lx, ly + y, lw, 2 * k); }
  for (const [v, col] of [[0.3, '#b8a44a'], [0.34, '#20221c'], [0.66, '#a03c30'], [0.7, '#20221c']]) { C.fillStyle = col; C.fillRect(lx, ly + v * lh, lw, 3 * k); }
  const [fx, fy, fw, fh] = at('floor');
  for (let v = 0.08; v < 1; v += 0.14) { C.fillStyle = '#6a6e70'; C.fillRect(fx, fy + v * fh, fw, 5 * k); for (let x = 0; x < fw; x += 14 * k) { C.fillStyle = '#25282a'; C.fillRect(fx + x, fy + v * fh + k, 6 * k, 3 * k); } }
  for (let i = 0; i < 2500; i++) { C.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.1)'; C.fillRect(fx + rnd() * fw, fy + rnd() * fh, 3 * k, 2 * k); }
  C.fillStyle = '#c8a832'; C.fillRect(fx, fy, fw, 6 * k); C.fillRect(fx, fy + fh - 6 * k, fw, 6 * k);
  const [bx, by, bw, bh] = at('rubber'); C.fillStyle = '#d8c23a'; C.fillRect(bx, by + bh * 0.9, bw, bh * 0.08); // blade tips
  const [mx, my, mw, mh] = at('metal'); for (let i = 0; i < 400; i++) { C.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.12)'; C.fillRect(mx + rnd() * mw, my + rnd() * mh, 20 * k, k); }
  // bumps to normals
  const h = H.getImageData(0, 0, half, half).data, out = H.createImageData(half, half), o = out.data;
  for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) {
    const i = (y * half + x) * 4, dx = (h[y * half * 4 + min(half - 1, x + 1) * 4] - h[y * half * 4 + max(0, x - 1) * 4]) / 255, dy = (h[min(half - 1, y + 1) * half * 4 + x * 4] - h[max(0, y - 1) * half * 4 + x * 4]) / 255;
    const nx = -dx * 1.6, ny = -dy * 1.6, l = hypot(nx, ny, 1);
    o[i] = (nx / l + 1) * 127.5; o[i + 1] = (ny / l + 1) * 127.5; o[i + 2] = (1 / l + 1) * 127.5; o[i + 3] = 255;
  }
  H.putImageData(out, 0, 0);
  return [color, high, rough].map(c => c.transferToImageBitmap());
}

// ---------- the whole plane ----------
export const SKIN = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0.18, side: THREE.DoubleSide });
const GLASS = new THREE.MeshPhongMaterial({ color: 0x1d3342, emissive: 0x0a131a, specular: 0xbcd4ec, shininess: 120, side: THREE.DoubleSide });
const BLUR = new THREE.MeshBasicMaterial({ color: 0x2a2c2e, transparent: true, opacity: 0.17, side: THREE.DoubleSide, depthWrite: false });
export function wearSkin(maps) { // the painted sheets, once they are made
  const [map, normalMap, roughnessMap] = maps.map(image => { const t = new THREE.Texture(image); t.flipY = false; t.anisotropy = 4; t.needsUpdate = true; return t; });
  map.colorSpace = THREE.SRGBColorSpace;
  Object.assign(SKIN, { map, normalMap, roughnessMap, emissiveMap: map }); SKIN.emissive.set(0x262a2e); // the sky's light under the wings SKIN.needsUpdate = true;
}
let asked = false, made = null;
export function makeTransport({ low = false } = {}) {
  made ??= { ...airframe(low), glass: glazing(), prop: propeller(low), disc: new THREE.RingGeometry(0.42, 2.55, 28) };
  if (!asked && typeof OffscreenCanvas === 'function') { // the worker paints it; only if that fails is it painted here
    asked = true;
    const size = low ? 1024 : 2048;
    if (typeof Worker === 'function') {
      const w = new Worker(new URL('./shapeworker.js', import.meta.url), { type: 'module' });
      w.onmessage = ({ data }) => wearSkin(data.maps); // kept alive: ending it empties the pictures it made
      w.onerror = () => { wearSkin(paintSkin(size)); w.terminate(); };
      w.postMessage({ plane: size });
    } else wearSkin(paintSkin(size));
  }
  const g = new THREE.Group(), skin = new THREE.Mesh(made.skin, SKIN), glass = new THREE.Mesh(made.glass, GLASS);
  const n = made.props.length, props = new THREE.InstancedMesh(made.prop, SKIN, n), discs = new THREE.InstancedMesh(made.disc, BLUR, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new V(0, 0, 1), one = new V(1, 1, 1), p = new V();
  let turn = 0;
  const spin = dt => {
    turn += dt * 26;
    made.props.forEach((at, i) => { props.setMatrixAt(i, m.compose(p.set(...at), q.setFromAxisAngle(z, turn + i * 0.7), one)); discs.setMatrixAt(i, m.compose(p.set(at[0], at[1], at[2] + 0.02), q.identity(), one)); });
    props.instanceMatrix.needsUpdate = true;
  };
  spin(0);
  const dot = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial(), made.lights.length), c = new THREE.Color();
  made.lights.forEach(([x, y, zz, col], i) => { dot.setMatrixAt(i, m.makeTranslation(x, y, zz)); dot.setColorAt(i, c.set(col)); });
  skin.castShadow = skin.receiveShadow = true; props.frustumCulled = discs.frustumCulled = false; discs.renderOrder = 2;
  g.add(skin, glass, props, discs, dot); g.userData.spin = spin;
  return g;
}

// The jail: a ruined prison washroom out at sea, where the fallen duel for a second chance. All drawn and lit here, once:
// its material takes no light from the world, so the hour and the weather never change it. One mesh, one draw.
import * as THREE from '../../vendor/three.js';

const W = 18, D = 12, H = 4.4; // half the length, half the width, the height of the roof
const C = c => new THREE.Color(c);
// [x, y, z, colour, strength]: where the light comes from
const LAMPS = [[-9, 4, 0, 0xcfe8d4, 1.5], [0, 4, 0, 0xcfe8d4, 1.1], [9, 4, 0, 0xcfe8d4, 1.5], [-5, 3.9, 8.6, 0xffc37a, 1.3], [6, 3.9, 8.6, 0xffc37a, 0.9],
  [-6, 3.9, -8.6, 0x9fc4ff, 0.9], [7, 3.9, -8.6, 0x9fc4ff, 1.2], [13, 3.6, -11.4, 0xff4a30, 0.8], [-13, 3.6, 11.4, 0xff4a30, 0.6], [-4, 4.1, -13.4, 0xffe2b0, 0.7], [5, 4.1, -13.4, 0xffe2b0, 0.7]];
const AMBIENT = C(0x8a98a0).multiplyScalar(0.3);

export function makeJail(at, solid) { // solid: files a box [x0, y0, z0, x1, y1, z1, material] for feet, bullets and eyes
  let seed = 41;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, between = (a, b) => a + rnd() * (b - a);
  const boxes = [], tris = []; // boxes in the room's own metres; tris: [a, b, c, colour, glows]
  const wall = (x0, y0, z0, x1, y1, z1, mat = 'concrete') => { boxes.push([x0, y0, z0, x1, y1, z1]); solid([at.x + x0, at.y + y0, at.z + z0, at.x + x1, at.y + y1, at.z + z1, mat, null]); };
  const tri = (a, b, c, col, glows) => tris.push([a, b, c, col, glows]);
  const quad = (a, b, c, d, col, glows) => { tri(a, b, c, col, glows); tri(a, c, d, col, glows); };
  const shade = (hex, k = 0.1) => C(hex).multiplyScalar(1 - k + rnd() * k * 2);
  // a flat rectangle cut in cells, so lamps and shadows show on it: corner o, sides u and v (u x v is the way it faces)
  const sheet = (o, u, v, step, colour, gap = 0, lift = 0) => {
    const nu = Math.max(1, Math.round(Math.hypot(...u) / step)), nv = Math.max(1, Math.round(Math.hypot(...v) / step));
    const n = new THREE.Vector3(...u).cross(new THREE.Vector3(...v)).normalize(), eu = gap / Math.hypot(...u), ev = gap / Math.hypot(...v);
    const p = (s, t) => [o[0] + u[0] * s + v[0] * t + n.x * lift, o[1] + u[1] * s + v[1] * t + n.y * lift, o[2] + u[2] * s + v[2] * t + n.z * lift];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const s0 = i / nu + eu, s1 = (i + 1) / nu - eu, t0 = j / nv + ev, t1 = (j + 1) / nv - ev, col = colour(i, j, p((s0 + s1) / 2, (t0 + t1) / 2));
      if (col) quad(p(s0, t0), p(s1, t0), p(s1, t1), p(s0, t1), col);
    }
  };
  // the six faces of a box, one colour
  const box = (x0, y0, z0, x1, y1, z1, hex, step = 0.7, glows) => {
    const X = x1 - x0, Y = y1 - y0, Z = z1 - z0, base = C(hex);
    for (const [o, u, v] of [[[x0, y0, z1], [X, 0, 0], [0, Y, 0]], [[x1, y0, z0], [-X, 0, 0], [0, Y, 0]], [[x1, y0, z1], [0, 0, -Z], [0, Y, 0]], [[x0, y0, z0], [0, 0, Z], [0, Y, 0]], [[x0, y1, z1], [X, 0, 0], [0, 0, -Z]], [[x0, y0, z0], [X, 0, 0], [0, 0, Z]]]) {
      if (o[1] === y0 && v[1] === 0 && y0 < 0.02) continue; // the underside of what stands on the floor
      if (glows) quad(o, [o[0] + u[0], o[1] + u[1], o[2] + u[2]], [o[0] + u[0] + v[0], o[1] + u[1] + v[1], o[2] + u[2] + v[2]], [o[0] + v[0], o[1] + v[1], o[2] + v[2]], base, true);
      else sheet(o, u, v, step, () => shade(hex, 0.06));
    }
  };
  const thing = (x0, y0, z0, x1, y1, z1, hex, mat) => { box(x0, y0, z0, x1, y1, z1, hex); wall(x0, y0, z0, x1, y1, z1, mat); };
  const round = (geo, hex, glows) => { // any three.js shape, already in place
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position.array, col = C(hex);
    for (let i = 0; i < p.length; i += 9) tri([p[i], p[i + 1], p[i + 2]], [p[i + 3], p[i + 4], p[i + 5]], [p[i + 6], p[i + 7], p[i + 8]], col, glows);
  };
  const pipe = (a, b, r, hex = 0x6d5a48) => {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
    round(new THREE.CylinderGeometry(r, r, len, 6, Math.ceil(len / 1.5), true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), hex);
  };

  // ---------- floor: small tiles over grout, some gone, some broken ----------
  const grout = C(0x4a4a42);
  sheet([-W, 0, D], [2 * W, 0, 0], [0, 0, -2 * D], 1, () => grout, 0, 0.008);
  sheet([-W, 0, D], [2 * W, 0, 0], [0, 0, -2 * D], 0.5, (i, j, [x, , z]) => {
    const bare = Math.sin(x * 0.7 + 1) * Math.sin(z * 0.9) + Math.sin(x * 0.23 + z * 0.31) > 1.05;
    if (bare || rnd() < 0.035) return rnd() < 0.5 ? shade(0x605a50, 0.2) : null;
    return shade((i + j) % 2 ? 0x8d9a92 : 0xb4b8a8, rnd() < 0.08 ? 0.35 : 0.08);
  }, 0.012, 0.016);

  // ---------- walls: tiles to head height, stained plaster above; [corner, along] for each inward face ----------
  const faces = [[[-W, 0, D], [0, 0, -2 * D]], [[W, 0, -D], [0, 0, 2 * D]], [[W, 0, D], [-2 * W, 0, 0]], [[-W, 0, -D], [8, 0, 0]], [[10, 0, -D], [8, 0, 0]], [[-10, 0, -D], [20, 0, 0]]];
  faces.forEach(([o, u], k) => {
    const low = k === 5 ? 2.3 : 2.2;
    sheet(o, u, [0, low, 0], 1, () => grout, 0, 0.004);
    sheet(o, u, [0, low, 0], 0.37, (i, j) => rnd() < 0.045 ? shade(rnd() < 0.5 ? 0x8a4a38 : 0x6c665c, 0.2) : shade(j === 4 ? 0x3f6a62 : 0xc3cbbb, rnd() < 0.1 ? 0.3 : 0.07), 0.01, 0.012);
    if (k < 5) sheet([o[0], low, o[2]], u, [0, H - low, 0], 0.55, (i, j, [x, y, z]) => {
      const damp = Math.max(0, Math.sin(x * 1.3 + z * 1.1) + Math.sin(x * 0.4 - z * 0.53 + 2)) * 0.25 + (y > 3.9 ? 0.15 : 0);
      return shade(0x9d9a86, 0.06).multiplyScalar(1 - damp);
    });
  });
  wall(-W - 0.4, 0, -D - 0.4, -W, H, D + 0.4, 'tiles'); wall(W, 0, -D - 0.4, W + 0.4, H, D + 0.4, 'tiles'); wall(-W, 0, D, W, H, D + 0.4, 'tiles');
  wall(-W, 0, -D - 0.4, -10, H, -D, 'tiles'); wall(10, 0, -D - 0.4, W, H, -D, 'tiles'); wall(-10, 0, -D - 0.4, 10, 2.3, -D, 'tiles'); wall(-10, 3.9, -D - 0.4, 10, H, -D);
  // the outside of the walls, seen only from the sea
  for (const [o, u] of [[[-W - 0.4, 0, -D - 0.4], [0, 0, 2 * D + 0.8]], [[W + 0.4, 0, D + 0.4], [0, 0, -2 * D - 0.8]], [[-W - 0.4, 0, D + 0.4], [2 * W + 0.8, 0, 0]], [[W + 0.4, 0, -D - 0.4], [-7.9, 0, 0]], [[-10.5, 0, -D - 0.4], [-7.9, 0, 0]]]) sheet(o, u, [0, H + 0.4, 0], 2, () => shade(0x77766e));

  // ---------- roof: stained slabs, beams, and a place where it has given way to the bars in it ----------
  sheet([-W, H, -D], [2 * W, 0, 0], [0, 0, 2 * D], 0.8, (i, j, [x, , z]) => Math.hypot((x - 3) * 0.8, z + 4) < 1.3 ? C(0x1c1a17) : shade(0x8b877a, 0.08).multiplyScalar(Math.sin(x * 0.9) * Math.sin(z * 0.7 + x * 0.2) > 0.5 ? 0.7 : 1));
  box(-W - 0.4, H + 0.01, -15.1, W + 0.4, H + 0.4, D + 0.4, 0x6a6862, 4);
  wall(-W - 0.4, H, -15.1, W + 0.4, H + 0.4, D + 0.4);
  for (let x = -13.5; x <= 14; x += 4.5) box(x - 0.17, H - 0.28, -D, x + 0.17, H - 0.002, D, 0x6f6c62, 1.2);
  for (let k = 0; k < 9; k++) { const x = 1.7 + rnd() * 2.6, z = -5 + rnd() * 2; pipe([x, H, z], [x + between(-0.5, 0.5), H - between(0.2, 0.9), z + between(-0.4, 0.4)], 0.015, 0x6a3a24); }

  // ---------- pipes along the walls and under the roof, valves, drips of rust ----------
  for (const [a, b, r] of [[[-W, 3.5, D - 0.15], [W, 3.5, D - 0.15], 0.07], [[-W, 3.25, D - 0.12], [W, 3.25, D - 0.12], 0.045], [[-W + 0.15, 3.6, -D], [-W + 0.15, 3.6, D], 0.09], [[W - 0.15, 3.6, -D], [W - 0.15, 3.6, D], 0.09], [[-W, H - 0.4, 3.2], [W, H - 0.4, 3.2], 0.11]]) pipe(a, b, r);
  for (const [x, z] of [[-17.8, -11.8], [17.8, 11.8], [17.8, -11.8], [-17.8, 11.8], [-10.6, -11.85], [10.6, -11.85]]) pipe([x, 0, z], [x, H, z], 0.08);
  for (const x of [-12, -2, 9]) round(new THREE.TorusGeometry(0.16, 0.025, 4, 10).translate(x, 3.5, D - 0.26), 0x8a2a1c);

  // ---------- barred windows, high up, with a cold nowhere-light behind ----------
  const win = (o, u) => { // o: the low corner just off the wall; u: along it, 1.6 m
    const p = (s, t, off) => [o[0] + u[0] * s + Math.sign(-o[0]) * (Math.abs(u[2]) ? off : 0), o[1] + t, o[2] + u[2] * s - (Math.abs(u[0]) ? off : 0)];
    quad(p(-0.06, -0.08, 0.02), p(1.06, -0.08, 0.02), p(1.06, 0.88, 0.02), p(-0.06, 0.88, 0.02), C(0x23231f), true);
    quad(p(0, 0, 0.03), p(1, 0, 0.03), p(1, 0.4, 0.03), p(0, 0.4, 0.03), C(0x2c3c50), true);
    quad(p(0, 0.4, 0.03), p(1, 0.4, 0.03), p(1, 0.8, 0.03), p(0, 0.8, 0.03), C(0x55708c), true);
    for (let s = 0.12; s < 1; s += 0.19) pipe(p(s, -0.02, 0.09), p(s, 0.82, 0.09), 0.018, 0x2a2622);
    pipe(p(0, 0.4, 0.09), p(1, 0.4, 0.09), 0.018, 0x2a2622);
  };
  for (const z of [-8, -3, 1.5, 6]) { win([-W, 2.6, z + 1.6], [0, 0, -1.6]); win([W, 2.6, z], [0, 0, 1.6]); }
  for (const x of [-15, -10, -5, 0, 5, 10, 15]) win([x + 0.8, 2.55, D], [-1.6, 0, 0]);
  for (const x of [-15.5, 13.9]) win([x, 2.6, -D], [1.6, 0, 0]);
  // a steel door at each end, shut for good
  for (const s of [-1, 1]) { box(s > 0 ? W - 0.08 : -W, 0, -10.4, s > 0 ? W : -W + 0.08, 2.5, -9.1, 0x4a504c, 0.5); box(s > 0 ? W - 0.11 : -W + 0.08, 1.7, -9.95, s > 0 ? W - 0.08 : -W + 0.11, 1.95, -9.55, 0x0e1012); }

  // ---------- the washstand down the middle: basins on both sides of a wall of cracked mirrors ----------
  thing(-0.16, 0, -3.2, 0.16, 2.05, 3.2, 0x9aa89c, 'tiles');
  for (const s of [-1, 1]) {
    wall(Math.min(s * 0.16, s * 0.75), 0, -3.2, Math.max(s * 0.16, s * 0.75), 0.92, 3.2, 'tiles');
    for (let k = 0; k < 6; k++) {
      const z = -2.65 + k * 1.06, x = s * 0.45, gone = (s > 0 ? k === 4 : k === 1);
      if (!gone) {
        round(new THREE.CylinderGeometry(0.3, 0.18, 0.2, 10, 1, true).scale(1, 1, 1.35).translate(x, 0.83, z), 0xd8d8cc);
        round(new THREE.CylinderGeometry(0.27, 0.15, 0.17, 10, 1, true).scale(-1, 1, 1.35).translate(x, 0.845, z), 0xa8a89a);
        round(new THREE.CircleGeometry(0.16, 10).rotateX(-Math.PI / 2).scale(1, 1, 1.35).translate(x, 0.77, z), 0x55554a);
      }
      pipe([s * 0.3, 0, z], [s * 0.3, 0.75, z], 0.045);
      pipe([s * 0.16, 1.08, z], [s * 0.34, 1.08, z], 0.022, 0x9a9c98);
      // the mirror: two tones of glass, some pieces fallen out, cracks from a blow
      const mx = s * 0.172, y0 = 1.2, y1 = 1.9, z0 = z - 0.38, z1 = z + 0.38, cy = between(1.35, 1.75), cz = z + between(-0.2, 0.2);
      const ring = [[y0, z0], [y0, z], [y0, z1], [1.55, z1], [y1, z1], [y1, z], [y1, z0], [1.55, z0]];
      ring.forEach(([ya, za], i) => {
        const [yb, zb] = ring[(i + 1) % 8], a = [mx, ya, za], b = [mx, yb, zb], c = [mx, cy, cz];
        const col = rnd() < 0.1 ? C(0x35332c) : shade(i % 2 ? 0x6f8890 : 0x8aa2a8, 0.2);
        if (s > 0) tri(c, b, a, col, true); else tri(c, a, b, col, true);
        pipe([mx + s * 0.004, cy, cz], [mx + s * 0.004, ya, za], 0.004, 0xd6e2e4);
      });
    }
  }
  // ---------- toilet stalls along the south wall ----------
  for (let x = -9; x <= 9; x += 3) thing(x - 0.05, 0, 9.7, x + 0.05, 2.05, D, 0x52706a, 'wood');
  for (let k = 0; k < 6; k++) {
    const x = -7.5 + k * 3, door = [0.9, 0, 0.35, 0, 0.9, 0.15][k];
    if (door) thing(x - 1.45, 0.22, 9.7, x - 1.45 + 1.5 * door, 2.0, 9.78, 0x5a7a70, 'wood');
    else if (k === 3) box(x - 0.7, 0.03, 8.2, x + 0.6, 0.1, 9.5, 0x4e665c); // torn off and lying there
    pipe([x - 1.45, 2.1, 9.74], [x + 1.45, 2.1, 9.74], 0.035, 0x55584e);
    if (k === 4) { for (let i = 0; i < 6; i++) box(x + between(-0.6, 0.4), 0, between(10.6, 11.4), x + between(0.45, 0.7), between(0.08, 0.25), between(11.45, 11.8), 0xcfcfc2); continue; }
    round(new THREE.CylinderGeometry(0.24, 0.15, 0.4, 10, 1, true).translate(x, 0.2, 11.3), 0xd4d4c6);
    round(new THREE.TorusGeometry(0.2, 0.05, 5, 12).rotateX(Math.PI / 2).scale(1, 1, 1.2).translate(x, 0.43, 11.3), 0xc8c8ba);
    round(new THREE.CircleGeometry(0.18, 12).rotateX(-Math.PI / 2).translate(x, 0.38, 11.3), rnd() < 0.5 ? 0x2c3020 : 0x3a2c1c);
    box(x - 0.27, 0.5, 11.68, x + 0.27, 1.0, 11.94, 0xcfcfc0); pipe([x, 0.4, 11.75], [x, 0.55, 11.75], 0.05, 0xb8b8aa);
    wall(x - 0.27, 0, 11.1, x + 0.27, 0.6, D, 'tiles');
  }
  // ---------- showers along the north wall ----------
  for (const x of [-9.8, -6.3, -2.8, 0.7, 4.2, 7.7]) thing(x - 0.09, 0, -D, x + 0.09, 1.55, -9.9, 0x9fb0a6, 'tiles');
  for (let k = 0; k < 6; k++) {
    const x = -11.55 + k * 3.5, bent = k === 2;
    pipe([x, 0.9, -11.9], [x, 2.15, -11.9], 0.028, 0x8c8e88);
    pipe([x, 2.15, -11.9], [bent ? x + 0.35 : x, bent ? 1.6 : 2.2, -11.55], 0.028, 0x8c8e88);
    if (!bent) round(new THREE.CylinderGeometry(0.04, 0.11, 0.09, 8).rotateX(-0.5).translate(x, 2.15, -11.5), 0x8c8e88);
    round(new THREE.TorusGeometry(0.07, 0.015, 4, 8).translate(x, 1.15, -11.85), 0x8a2a1c);
    round(new THREE.CircleGeometry(0.13, 8).rotateX(-Math.PI / 2).translate(x, 0.02, -10.9), 0x15150f);
  }

  // ---------- cover: the same weight on both sides ----------
  for (const s of [-1, 1]) {
    thing(s * 8 - 0.15, 0, s > 0 ? 1.6 : -5, s * 8 + 0.15, 1.35, s > 0 ? 5 : -1.6, 0xaebcae, 'tiles'); // a half wall
    for (let k = 0; k < 9; k++) { const z = (s > 0 ? 1.7 : -4.9) + k * 0.37; box(s * 8 - 0.12, 1.35, z, s * 8 + 0.12, 1.35 + between(0.03, 0.3), z + 0.3, 0x8a4a38); } // its broken top
    thing(s * 9.5 - 0.35, 0, -s * 5 - 0.35, s * 9.5 + 0.35, H, -s * 5 + 0.35, 0xa8aa9a); // a pillar
    thing(s * 12.6 - 1.1, 0, s * 6.4 - 0.3, s * 12.6 + 1.1, 0.55, s * 6.4 + 0.3, 0x6a5440, 'wood'); // a bench
  }
  thing(-6.2, 0, 3.8, -3.8, 0.95, 5.3, 0x8c8a7e); // a fallen piece of roof
  quad([-6.4, 0.96, 3.7], [-3.6, 1.5, 3.9], [-3.8, 0.97, 5.4], [-6.3, 0.96, 5.2], C(0x7e7c70));
  thing(3.8, 0, -5.4, 6.2, 1.05, -4.4, 0x4c5e58, 'metal'); // lockers on their side
  for (let x = 4.4; x < 6; x += 0.6) box(x - 0.015, 0.05, -4.4, x + 0.015, 1.0, -4.385, 0x222a28);
  thing(-13.2, 0, -5.9, -11.8, 0.75, -5.1, 0xc4c6ba, 'metal'); box(-13.08, 0.76, -5.8, -11.92, 0.762, -5.2, 0x33362c); // an old tub
  thing(11.8, 0, 4.9, 13.2, 1.25, 5.7, 0x4c5e58, 'metal'); // a laundry cart
  // rubble: heaps to get behind, and crumbs everywhere
  const chunk = (x, y, z, r, hex) => round(new THREE.TetrahedronGeometry(r).rotateY(rnd() * 6).rotateX(rnd() * 3).translate(x, y, z), hex);
  for (const [x, z] of [[0, 6.6], [0, -6.6], [3, -3.9]]) {
    wall(x - 0.8, 0, z - 0.5, x + 0.8, 0.7, z + 0.5);
    for (let k = 0; k < 55; k++) { const a = rnd() * 6.3, d = Math.sqrt(rnd()); chunk(x + Math.sin(a) * d * 1.1, (1 - d) * 0.6 + 0.05, z + Math.cos(a) * d * 0.7, between(0.15, 0.36), [0x8c887c, 0x77746a, 0x8a4a38, 0xb4b8a8][k % 4]); }
  }
  for (let k = 0; k < 420; k++) chunk(between(-W, W), 0.04, rnd() < 0.5 ? between(-D, D) : (rnd() < 0.5 ? -1 : 1) * between(D - 1.5, D), between(0.03, 0.1), [0x8c887c, 0xb4b8a8, 0x8a4a38, 0x5c5850][k % 4]);
  // puddles, with the lamps lying in them
  for (const [x, z, r] of [[-11, 1, 2.1], [-2.5, -7.5, 1.6], [2.2, 1.5, 1.2], [10, -7, 1.8], [6, 7.4, 1.5], [-7, 8, 1], [14, 2, 1.3]]) {
    const edge = [...Array(16)].map((_, i) => r * (0.65 + 0.35 * rnd()));
    const p = (i, k) => { const a = i / 16 * 6.2832; return [x + Math.sin(a) * edge[i % 16] * k, 0.022, z + Math.cos(a) * edge[i % 16] * k * 0.75]; };
    const wet = q => { const c = C(0x26332e); for (const [lx, , lz, col, s] of LAMPS) c.add(C(col).multiplyScalar(s * 0.5 * Math.exp(-((q[0] - lx * 0.8 - x * 0.2) ** 2 + (q[2] - lz * 0.8 - z * 0.2) ** 2) * 0.35))); return c; };
    for (let i = 0; i < 16; i++) for (const [k0, k1] of [[0, 0.4], [0.4, 0.7], [0.7, 1]]) {
      const a = p(i, k0), b = p(i, k1), c = p(i + 1, k1), d = p(i + 1, k0), col = wet(p(i, (k0 + k1) / 2));
      tri(a, b, c, col, true); if (k0) tri(a, c, d, col, true);
    }
  }

  // ---------- the gallery: those waiting for their turn look down through the bars ----------
  sheet([-10.4, 2.3, -D], [20.8, 0, 0], [0, 0, -2.6], 0.6, () => shade(0x66645c, 0.1), 0, 0.002);
  sheet([-10.4, 2.3, -14.6], [20.8, 0, 0], [0, H - 2.3, 0], 0.6, () => shade(0x8a8674, 0.1));
  for (const s of [-1, 1]) sheet([s * 10, 2.3, s > 0 ? -D : -14.6], [0, 0, s > 0 ? -2.6 : 2.6], [0, H - 2.3, 0], 0.7, () => shade(0x7a7668, 0.1));
  wall(-10.4, 2.0, -14.9, 10.4, 2.3, -D - 0.4); wall(-10.4, 2.3, -14.9, 10.4, H, -14.6); wall(-10.4, 2.3, -14.6, -10, H, -D - 0.4); wall(10, 2.3, -14.6, 10.4, H, -D - 0.4);
  box(-10.4, 0, -15.1, 10.4, 2.29, -14.61, 0x6e6c64, 2); // what holds it up, from outside
  box(-10.4, 2.3, -15.1, 10.4, H, -14.91, 0x6e6c64, 2);
  for (let x = -9.9; x < 10; x += 0.3) pipe([x, 2.3, -D - 0.05], [x, 3.9, -D - 0.05], 0.022, 0x3a342c);
  pipe([-10, 3.35, -D - 0.05], [10, 3.35, -D - 0.05], 0.035, 0x3a342c);
  box(-10, 2.22, -D - 0.04, 10, 2.36, -D + 0.09, 0x8a7a2a);

  // ---------- the lamps themselves ----------
  for (const [x, y, z, col] of LAMPS) {
    const long = y === 4;
    box(x - (long ? 0.85 : 0.18), y + 0.05, z - 0.16, x + (long ? 0.85 : 0.18), y + 0.13, z + 0.16, 0x33362f);
    box(x - (long ? 0.8 : 0.1), y - 0.03, z - 0.1, x + (long ? 0.8 : 0.1), y + 0.05, z + 0.1, col, 1, true);
    if (Math.abs(z) < 12) pipe([x, y + 0.1, z], [x, H, z], 0.012, 0x222222);
  }
  pipe([2.5, H, 2], [2.9, 2.9, 2.4], 0.012, 0x222222); box(2.75, 2.75, 2.3, 3.05, 2.92, 2.5, 0x4a4a40); // a dead one, hanging

  return { mesh: bake(tris, boxes, at), seats: [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].map(x => ({ x: at.x + x, y: at.y + 2.3, z: at.z - 13 })) };
}

// Lamp light on every corner, shadows and all. Faces are lit from both sides, so winding never matters.
function bake(tris, boxes, at) {
  const P = new Float32Array(tris.length * 9), K = new Float32Array(tris.length * 9), seen = new Map();
  const lamps = LAMPS.map(([x, y, z, c, s]) => ({ p: [x, y - 0.1, z], c: C(c).multiplyScalar(s) }));
  const hid = (o, d) => boxes.some(b => { // is the way from o to o+d barred
    let t0 = 0.001, t1 = 0.98;
    for (let a = 0; a < 3; a++) {
      if (Math.abs(d[a]) < 1e-9) { if (o[a] <= b[a] || o[a] >= b[a + 3]) return false; continue; }
      let p = (b[a] - o[a]) / d[a], q = (b[a + 3] - o[a]) / d[a];
      if (p > q) [p, q] = [q, p];
      if (p > t0) t0 = p; if (q < t1) t1 = q;
      if (t0 >= t1) return false;
    }
    return true;
  });
  const light = (v, n) => {
    const key = `${v[0].toFixed(1)},${v[1].toFixed(1)},${v[2].toFixed(1)},${n[0].toFixed(0)}${n[1].toFixed(0)}${n[2].toFixed(0)}`;
    let c = seen.get(key);
    if (c) return c;
    const o = [v[0] + n[0] * 0.05, v[1] + n[1] * 0.05, v[2] + n[2] * 0.05];
    const low = 0.55 + 0.45 * Math.min(1, v[1] / 1.2), corner = 0.6 + 0.4 * Math.min(1, Math.min(W - Math.abs(v[0]), v[2] > -D ? D - Math.abs(v[2]) : 1) / 1.1 + (v[1] > 0.1 && v[1] < H - 0.1 ? 0.6 : 0));
    c = AMBIENT.clone().multiplyScalar(low * corner);
    for (const L of lamps) {
      const d = [L.p[0] - o[0], L.p[1] - o[1], L.p[2] - o[2]], l = Math.hypot(...d), face = (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) / l;
      const k = (0.2 + 0.8 * Math.max(0, face)) / (1 + (l / 3.6) ** 2);
      if (k > 0.04 && face > -0.3 && !hid(o, d)) c.add(tmp.copy(L.c).multiplyScalar(k * 1.25));
    }
    seen.set(key, c);
    return c;
  };
  const tmp = new THREE.Color(), a = new THREE.Vector3(), b = new THREE.Vector3(), mid = new THREE.Vector3();
  tris.forEach(([p, q, r, col, glows], i) => {
    a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); b.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]); a.cross(b).normalize();
    // the lit side is the one towards the middle of the room, for what was not built facing it
    mid.set(-(p[0] + q[0] + r[0]) / 3, 2.2 - (p[1] + q[1] + r[1]) / 3, -(p[2] + q[2] + r[2]) / 3);
    const n = a.toArray();
    if (n[0] * mid.x + n[1] * mid.y + n[2] * mid.z < 0 && Math.abs(n[1]) < 0.9) for (let k = 0; k < 3; k++) n[k] = -n[k] * 1;
    [p, q, r].forEach((v, j) => {
      const l = glows ? null : light(v, n);
      P.set([at.x + v[0], at.y + v[1], at.z + v[2]], i * 9 + j * 3);
      K.set(glows ? [col.r, col.g, col.b] : [col.r * l.r, col.g * l.g, col.b * l.b], i * 9 + j * 3);
    });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(K, 3));
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false, fog: false }));
  mesh.userData = { x: at.x, z: at.z };
  return mesh;
}

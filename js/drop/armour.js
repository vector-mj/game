// The Bulwark armoured car: unpacks its two models and makes its wheels. Stands on y = 0 and faces +z.
import * as THREE from '../../vendor/three.js';
import * as HI from './armour-hi.js';
import * as LO from './armour-lo.js';

export const PIVOT = -0.9; // where the turret turns, along the hull
const SHIFT = [-0.095, 2.41, 0], WX = [-1.04, 1.23], WY = -1.81, WZ = [-2.26, -0.92, 0.62, 1.95], made = new Map();

function unpack(M, part) {
  const raw = atob(M.DATA[part]); let at = 0;
  const get = () => { let n = 0, s = 0, b; do { b = raw.charCodeAt(at++); n |= (b & 127) << s; s += 7; } while (b & 128); return n & 1 ? -(n + 1) / 2 : n / 2; };
  const nv = get(), nf = get(), p = [], last = [0, 0, 0], idx = [];
  for (let i = 0; i < nv * 3; i++) p.push((last[i % 3] += get()) * 0.004 + SHIFT[i % 3] - (part && i % 3 === 2 ? PIVOT : 0));
  for (let i = 0, top = 0; i < nf * 3; i++) { const r = top - get(); if (r === top) top++; idx.push(r); }
  const pos = new Float32Array(nf * 9), col = new Float32Array(nf * 9), nor = new Float32Array(nf * 9), c = new THREE.Color();
  const near = Array.from({ length: nv }, () => []), face = [], a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  for (let f = 0; f < nf; f++) {
    a.fromArray(p, idx[f * 3] * 3); b.fromArray(p, idx[f * 3 + 1] * 3).sub(a); d.fromArray(p, idx[f * 3 + 2] * 3).sub(a);
    face.push(new THREE.Vector3().crossVectors(b, d));
    for (let k = 0; k < 3; k++) near[idx[f * 3 + k]].push(f);
  }
  for (let f = 0; f < nf; f++) {
    c.setHex(M.PAL[raw.charCodeAt(at + f)]);
    const own = face[f].clone().normalize();
    for (let k = 0; k < 3; k++) {
      const v = idx[f * 3 + k], o = f * 9 + k * 3; a.set(0, 0, 0);
      for (const g of near[v]) if (face[g].dot(own) > 0.76 * face[g].length()) a.add(face[g]); // smooth, but keep hard edges
      pos.set([p[v * 3], p[v * 3 + 1], p[v * 3 + 2]], o); c.toArray(col, o); a.normalize().toArray(nor, o);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}

function wheel(rimColor) { // axle along x, the outer face toward +x
  const g = new THREE.Group(), mat = color => new THREE.MeshLambertMaterial({ color: new THREE.Color(color).multiplyScalar(1.5) });
  const rubber = mat(0x222220), rim = mat(rimColor), steel = mat(0x55574f);
  const lathe = (pts, n, m) => { const q = new THREE.LatheGeometry(pts.map(([r, x]) => new THREE.Vector2(r, x)), n); q.rotateZ(-Math.PI / 2); g.add(new THREE.Mesh(q, m)); };
  lathe([[0.36, -0.17], [0.5, -0.19], [0.555, -0.165], [0.57, -0.12], [0.57, 0.12], [0.555, 0.165], [0.5, 0.19], [0.36, 0.17]], 32, rubber);
  lathe([[0.36, 0.17], [0.33, 0.11], [0.25, 0.09], [0.17, 0.115], [0.15, 0.185], [0.09, 0.2], [0, 0.2]], 24, rim);
  lathe([[0, -0.17], [0.36, -0.17]], 16, rim);
  const lug = new THREE.BoxGeometry(0.15, 0.04, 0.062), nut = new THREE.CylinderGeometry(0.02, 0.022, 0.035, 6).rotateZ(Math.PI / 2);
  const place = (geo, m, n, fn) => { const q = new THREE.InstancedMesh(geo, m, n), o = new THREE.Object3D(); for (let i = 0; i < n; i++) { fn(o, i / n * Math.PI * 2, i); o.updateMatrix(); q.setMatrixAt(i, o.matrix); } g.add(q); };
  place(lug, rubber, 44, (o, t, i) => { const a = (i >> 1) / 22 * Math.PI * 2 + (i & 1) * 0.07; o.position.set(i & 1 ? 0.077 : -0.077, Math.cos(a) * 0.578, Math.sin(a) * 0.578); o.rotation.set(a, i & 1 ? 0.3 : -0.3, 0); });
  place(nut, steel, 10, (o, t) => o.position.set(0.13, Math.cos(t) * 0.215, Math.sin(t) * 0.215));
  place(nut, steel, 8, (o, t) => o.position.set(0.205, Math.cos(t) * 0.065, Math.sin(t) * 0.065));
  return g;
}

function model(M) { // one detail level: hull, turret, wheels
  if (!made.has(M)) made.set(M, { hull: unpack(M, 0), turret: unpack(M, 1) });
  const geo = made.get(M), g = new THREE.Group(), paint = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color(1.7, 1.75, 1.6) }); // lifted to sit with the other vehicles
  const hull = new THREE.Mesh(geo.hull, paint), turret = new THREE.Group(), gun = new THREE.Mesh(geo.turret, paint), wheels = [];
  turret.position.z = PIVOT; turret.add(gun); g.add(hull, turret);
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1c1a, roughness: 0.7 });
  for (const [x, y, z, h] of M.RODS) { // antennas
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.016, h, 5), dark);
    rod.position.set(x + SHIFT[0], y + h / 2 + SHIFT[1], z); g.add(rod);
  }
  const one = wheel(M.RIM);
  for (const x of WX) for (const z of WZ) {
    const w = one.clone(); w.position.set(x + SHIFT[0], WY + SHIFT[1], z); w.rotation.order = 'YXZ'; w.userData = { left: x < 0, front: z > 0 };
    w.rotation.y = x < 0 ? Math.PI : 0; wheels.push(w); g.add(w);
  }
  return { g, hull, turret, gun, wheels };
}

export function makeArmour(low) {
  const g = new THREE.Group(), levels = (low ? [LO] : [HI, LO]).map(model);
  if (low) g.add(levels[0].g);
  else { const lod = new THREE.LOD(); levels.forEach((l, i) => lod.addLevel(l.g, i * 60)); g.add(lod); }
  const skins = levels.flatMap(l => [l.hull, l.gun]);
  g.userData = {
    turrets: levels.map(l => l.turret), tyres: levels.flatMap(l => l.wheels), roll: 0,
    dmg: { skin: skins[0], more: skins.slice(1), decals: [], core: 1.4, hot: [0, 2.2, -2.2, 2.2], dents: [[0.9, 1.8, 2.4, 0.9, 0.14, 1], [-1.3, 1.5, -0.5, 0.8, 0.14, 2], [1.2, 2, -2.2, 0.9, 0.18, 3]] },
  };
  return g;
}
export function turnWheels(u, roll, steer) {
  u.roll = (u.roll + roll) % (Math.PI * 2);
  for (const w of u.tyres) w.rotation.set(w.userData.left ? -u.roll : u.roll, (w.userData.left ? Math.PI : 0) - (w.userData.front ? steer : 0), 0);
}

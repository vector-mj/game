// Cars, helicopters and boats: their shapes, seats and how they move. The game puts people in the seats, and hurts them.
// Each faces +z, its left is +x, and y = 0 is where it stands on the ground.
import * as THREE from '../../vendor/three.js';
import { time } from './look.js';
import { paintLivery, DECAL } from './livery.js';
import { makeArmour, turnWheels, PIVOT } from './armour.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export const KINDS = {
  car: {
    name: 'car', ground: true, hp: 700, seats: ['Driver', 'Front seat', 'Back left', 'Back right'],
    seatAt: [[0.42, 0.95, 0.2], [-0.42, 0.95, 0.2], [0.42, 0.98, -0.85], [-0.42, 0.98, -0.85]], seatYaw: [0, 0, 0, 0],
    hands: [0.42, 1.28, 0.66], // the wheel
    engine: [0, 1.3, 1.5], // where it smokes and burns
    hull: [0.45, -0.45].flatMap(x => [-1.45, 0, 1.45].map(z => [x, 0.55, z, 0.66])), // the body below the windows: people above it can be shot
    rings: [[0, 1.1, 1.1], [0, -1.1, 1.1]], // circles that bump into walls, trees and people: x, z, r
  },
  armor: { // swims, climbs, shrugs off most fire, and has a gun
    name: 'armoured car', ground: true, hp: 1800, take: 0.4, gun: PIVOT, shells: 40, swims: true, top: 24, pull: 0.3, step: 1.6, half: [2.2, 1.15], base: 4.2,
    seats: ['Driver', 'Gunner', 'Left hatch', 'Right hatch'],
    seatAt: [[0.5, 1.15, 1.7], [-0.5, 1.2, PIVOT], [0.75, 2.25, -2.4], [-0.75, 2.25, -2.4]], seatYaw: [0, 0, 0, 0],
    hands: [0.5, 1.45, 2.1], engine: [0, 2.2, -2.6],
    hull: [0.6, -0.6].flatMap(x => [-2.5, -1.25, 0, 1.25, 2.5].map(z => [x, 1.4, z, 1.05])),
    rings: [[0, 2.4, 1.5], [0, 0, 1.6], [0, -2.4, 1.5]],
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

// ---------- surfaces ----------
const see = { transparent: true, depthWrite: false };
export const BURNT = new THREE.MeshLambertMaterial({ color: 0x453c34, side: THREE.DoubleSide });
// each corner carries its roughness, its bareness of metal, and whether it is painted (only paint chips)
function worn(mat) {
  mat.onBeforeCompile = s => {
    s.vertexShader = 'attribute vec3 surf; varying vec3 vSurf;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;');
    s.fragmentShader = 'varying vec3 vSurf;\n' + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n#ifdef USE_ROUGHNESSMAP\nfloat bare = texture2D(roughnessMap, vRoughnessMapUv).b * vSurf.z;\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.19, 0.18), bare);\n#endif')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(vSurf.x * (roughnessFactor + 0.22), 0.05, 1.0);\n#ifdef USE_ROUGHNESSMAP\nroughnessFactor = mix(roughnessFactor, 0.35, bare);\n#endif')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vSurf.y;');
  };
  return mat;
}
function fresnel(mat) { // glass is clear face on and bright at a slant
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float rim = pow(1.0 - abs(dot(normal, geometryViewDir)), 3.0);\ndiffuseColor.a = min(1.0, diffuseColor.a + rim * 0.55);\noutgoingLight += vec3(0.16, 0.21, 0.26) * rim;\n#include <opaque_fragment>'); };
  return mat;
}
const both = o => ({ vertexColors: true, side: THREE.DoubleSide, ...o });
const paintwork = low => low ? new THREE.MeshLambertMaterial(both()) : worn(new THREE.MeshStandardMaterial(both({ roughness: 1, metalness: 0 })));
const marking = () => new THREE.MeshLambertMaterial(both({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
const LAMP = new THREE.MeshBasicMaterial({ vertexColors: true }), MADE = [];
const CRACK = new THREE.MeshBasicMaterial({ color: 0xe4eef2, side: THREE.DoubleSide });
export const DISC = new THREE.MeshBasicMaterial({ color: 0x24272a, side: THREE.DoubleSide, opacity: 0.5, ...see });
{ // the smear of turning blades: streaks round the disc, thick towards the tips
  const S = 128, d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + 0.5) / S * 2 - 1, v = (y + 0.5) / S * 2 - 1, r = Math.hypot(u, v), a = Math.atan2(v, u);
    const k = r > 1 || r < 0.1 ? 0 : 0.16 + 0.3 * Math.max(0, Math.cos(a * 3 + r * 1.4)) ** 6 + 0.1 * Math.max(0, Math.sin(r * 40)) * r + (r > 0.92 && r < 0.97 ? 0.3 : 0);
    d.set([255, 255, 255, k * 255], (y * S + x) * 4);
  }
  DISC.map = new THREE.DataTexture(d, S, S); DISC.map.magFilter = THREE.LinearFilter; DISC.map.needsUpdate = true;
}
function wearMaps(S, maps) {
  const tex = (image, repeat = true) => { const t = new THREE.Texture(image); t.flipY = false; t.anisotropy = 4; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
  const [c0, n0, r0, c1, n1, r1, d] = maps.map((m, i) => tex(m, i < 6));
  c0.colorSpace = c1.colorSpace = d.colorSpace = THREE.SRGBColorSpace;
  for (const [mat, map, normalMap, roughnessMap] of [[S.skin, c0, n0, r0], [S.plate, c1, n1, r1]]) {
    Object.assign(mat, S.low ? { map } : { map, normalMap, roughnessMap });
    mat.color.setScalar(1.5); mat.needsUpdate = true; // the sheet is a little under white, so chips can be lighter than the paint
  }
  S.decal.map = d; S.decal.needsUpdate = true;
  BURNT.map = c0; BURNT.needsUpdate = true;
}
export function materials(low) {
  return MADE[+!low] ??= (() => {
    const S = {
      low, skin: paintwork(low), plate: paintwork(low), decal: marking(), lamp: LAMP,
      glass: fresnel(low ? new THREE.MeshLambertMaterial(both({ ...see, opacity: 0.2 })) : new THREE.MeshPhongMaterial(both({ ...see, opacity: 0.22, shininess: 160, specular: 0xffffff }))),
    };
    S.shine = low ? new THREE.MeshLambertMaterial(both()) : new THREE.MeshPhongMaterial(both({ shininess: 150, specular: 0xaaaaaa })); // the gunship's windows, which are not see-through
    S.ready = () => { // painted in the worker, only once a vehicle is wanted; here if that fails
      S.ready = () => {};
      if (typeof OffscreenCanvas !== 'function') return;
      const size = low ? 512 : 1024;
      if (typeof Worker !== 'function') return wearMaps(S, paintLivery(size));
      const w = new Worker(new URL('./shapeworker.js', import.meta.url), { type: 'module' });
      w.onmessage = ({ data }) => wearMaps(S, data.maps);
      w.onerror = () => { wearMaps(S, paintLivery(size)); w.terminate(); };
      w.postMessage({ livery: size });
    };
    return S;
  })();
}

// ---------- shapes ----------
const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
const DARK = 0x26292c, BLACK = 0x17181a, TRIM = 0x3a3c3e, STEEL = 0x8b9095, SEAT = 0x45443a, LEATHER = 0x4a3a2c, CANVAS = 0x6d6a4c, RUBBER = 0x1b1c1d, CHROME = 0xb4bac0, RUST = 0x5c4c40;
// roughness, metal, paint. A colour not named here is paint
const SURF = new Map([[DARK, [0.72, 0.15, 0.5]], [BLACK, [0.85, 0, 0]], [TRIM, [0.7, 0.1, 0.4]], [STEEL, [0.45, 0.55, 0]], [CHROME, [0.25, 0.75, 0]], [SEAT, [1, 0, 0]], [LEATHER, [0.75, 0, 0]], [CANVAS, [1, 0, 0]], [RUBBER, [0.95, 0, 0]], [RUST, [0.7, 0.4, 0]], [0x8a6a48, [0.7, 0, 0]]]);
const DUST = new THREE.Color(0x7d6b4c);
const shade = (c, k) => _c.set(c).multiplyScalar(k).getHex();

function roundBox(w, h, d, r) { // a box with its edges rounded off
  const g = new THREE.BoxGeometry(2, 2, 2, 3, 3, 3), P = g.attributes.position, N = g.attributes.normal, half = [w / 2, h / 2, d / 2];
  r = Math.min(r, ...half);
  const v = [0, 0, 0], c = [0, 0, 0];
  for (let i = 0; i < P.count; i++) {
    for (let a = 0; a < 3; a++) { const t = P.array[i * 3 + a], inner = half[a] - r; v[a] = Math.sign(t) * (Math.abs(t) > 0.5 ? half[a] : inner); c[a] = clamp(v[a], -inner, inner); }
    _d.set(v[0] - c[0], v[1] - c[1], v[2] - c[2]).normalize();
    P.setXYZ(i, c[0] + _d.x * r, c[1] + _d.y * r, c[2] + _d.z * r); N.setXYZ(i, _d.x, _d.y, _d.z);
  }
  return g;
}

export function kit(low, tile = 2.4) { // parts are joined into one mesh with colours at the corners: one draw for each material
  const n = (hi, lo) => low ? lo : hi;
  const batch = () => {
    const pos = [], nor = [], col = [], uv = [], surf = [];
    const add = (geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      const q = geo.index ? geo.toNonIndexed() : geo.clone();
      q.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s));
      const P = q.attributes.position.array, N = q.attributes.normal.array, mat = SURF.get(color) ?? [0.55, 0.08, 1], dirt = add.dirt; _c.set(color);
      for (let i = 0; i < P.length; i += 9) { // the paint lies flat on whichever side the face looks to
        const ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], az = P[i + 5] - P[i + 2], bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], bz = P[i + 8] - P[i + 2];
        const nx = Math.abs(ay * bz - az * by), ny = Math.abs(az * bx - ax * bz), nz = Math.abs(ax * by - ay * bx), U = nx > ny && nx > nz ? 2 : 0, V = ny > nx && ny >= nz ? 2 : 1;
        for (let v = i; v < i + 9; v += 3) {
          pos.push(P[v], P[v + 1], P[v + 2]); nor.push(N[v], N[v + 1], N[v + 2]); uv.push(P[v + U] / tile, P[v + V] / tile); surf.push(mat[0], mat[1], mat[2]);
          const k = dirt ? clamp((dirt[0] - P[v + 1]) / dirt[0], 0, 1) * dirt[1] * (0.75 + 0.25 * Math.sin(P[v] * 7 + P[v + 2] * 5)) : 0; // road dust, thickest low down
          col.push(_c.r + (DUST.r - _c.r) * k, _c.g + (DUST.g - _c.g) * k, _c.b + (DUST.b - _c.b) * k);
        }
      }
    };
    add.box = (w, h, d, color, x, y, z, rx, ry, rz) => add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz);
    add.round = (w, h, d, color, x, y, z, rx, ry, rz, r = 0.035) => add(low || Math.min(w, h, d) < 0.045 ? new THREE.BoxGeometry(w, h, d) : roundBox(w, h, d, r), color, x, y, z, rx, ry, rz);
    add.cyl = (a, b, h, color, x, y, z, rx, ry, rz, seg = n(16, 8)) => add(new THREE.CylinderGeometry(a, b, h, seg), color, x, y, z, rx, ry, rz);
    add.ball = (r, color, x, y, z, seg = n(12, 7)) => add(new THREE.SphereGeometry(r, seg, Math.max(4, seg * 2 / 3 | 0)), color, x, y, z);
    add.ring = (r, t, color, x, y, z, rx, ry, rz, arc) => add(new THREE.TorusGeometry(r, t, n(7, 4), n(18, 9), arc), color, x, y, z, rx, ry, rz);
    add.lathe = (pts, color, x, y, z, rx, ry, rz, seg = n(24, 12)) => add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg), color, x, y, z, rx, ry, rz);
    add.tube = (a, b, r, color, seg = n(8, 5)) => { // a rod from one point to another
      _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const g = new THREE.CylinderGeometry(r, r, _d.length(), seg, 1, true).applyQuaternion(_q.setFromUnitVectors(UP, _d.normalize()));
      add(g, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    };
    add.path = (pts, r, color) => pts.slice(1).forEach((p, i) => add.tube(pts[i], p, r, color));
    add.geometry = () => {
      const geo = new THREE.BufferGeometry(), set = (name, a, k) => geo.setAttribute(name, new THREE.Float32BufferAttribute(a, k));
      set('position', pos, 3); set('normal', nor, 3); set('color', col, 3); set('uv', uv, 2); set('surf', surf, 3);
      return geo;
    };
    add.mesh = (parent, mat, shadow = true) => { const m = new THREE.Mesh(add.geometry(), mat); m.castShadow = shadow; m.receiveShadow = mat !== LAMP; parent.add(m); return m; };
    return add;
  };
  const decals = () => { // markings from the decal sheet, laid just off the surface; each faces +z before it is turned
    const add = batch();
    const put = (name, w, h, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const [cx, cy, cw, ch] = DECAL[name], g = new THREE.PlaneGeometry(w, h), t = g.attributes.uv.array, at = [];
      for (const i of g.index.array) at.push((cx + t[i * 2] * cw) / 8, (cy + (1 - t[i * 2 + 1]) * ch) / 8);
      _e.set(rx, ry, rz, 'YXZ'); g.applyQuaternion(_q.setFromEuler(_e)); _e.order = 'XYZ';
      add(g, 0xffffff, x, y, z); put.uv.push(...at);
    };
    put.uv = [];
    put.mesh = (parent, mat) => { const m = add.mesh(parent, mat, false); m.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(put.uv, 2)); return m; };
    return put;
  };
  return { n, batch, decals };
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
// A wing, a tail or a blade: an airfoil through stations [out along the span, leading edge, chord, height, thickness].
// The span runs along +x, the leading edge is towards +z.
export function foil(stations, n = 8) {
  const ring = [], pos = [], idx = [], N = n * 2;
  for (let i = 0; i < N; i++) { const top = i <= n, c = (top ? n - i : i - n) / n, t = 0.6 * Math.sqrt(c) - 0.13 * c - 0.36 * c * c + 0.1 * c ** 3 - 0.21 * c ** 4; ring.push([c, t * (top ? 2.2 : -1.2)]); }
  for (const [s, le, chord, y, th] of stations) for (const [c, t] of ring) pos.push(s, y + t * th, le - c * chord);
  for (let i = 0; i < stations.length - 1; i++) for (let j = 0; j < N; j++) { const a = i * N + j, b = i * N + (j + 1) % N; idx.push(a, b, a + N, b, b + N, a + N); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const out = g.toNonIndexed(), P = [...out.attributes.position.array], Nn = [...out.attributes.normal.array];
  for (const [i, dir] of [[0, -1], [stations.length - 1, 1]]) for (let j = 1; j < N - 1; j++) for (const v of dir < 0 ? [0, j + 1, j] : [0, j, j + 1]) { P.push(...pos.slice((i * N + v) * 3, (i * N + v) * 3 + 3)); Nn.push(dir, 0, 0); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
}
// a flat panel cut to an outline: side on (points are [z, y], thick along x), or seen from above ([x, z], thick along y)
export function side(pts, t, bevel = 0) { const s = !Array.isArray(pts) ? pts : new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: !!bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6, steps: 1 }).rotateY(-Math.PI / 2).translate(t / 2, 0, 0); }
export function plan(pts, t) { return new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: t, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, t / 2, 0); }

// fine parts are not drawn from far off
export function detail(g, far) {
  const lod = new THREE.LOD(), near = new THREE.Group();
  lod.addLevel(near, 0); lod.addLevel(new THREE.Object3D(), far); g.add(lod);
  return near;
}

// ---------- damage: dents, cracked then broken glass, scorch ----------
// g.userData.dmg = { skin, more: [other meshes that dent], glass, cracks, lamps, decals, dents: [[x, y, z, radius, depth, from level]], hot: [x, y, z, radius], core: y }
export function wear(g, level) {
  const D = g.userData.dmg;
  for (const mesh of [D.skin, ...D.more ?? []]) dent(D, mesh.geometry, level);
  if (D.glass) D.glass.visible = level < 2;
  if (D.cracks) D.cracks.visible = level === 1;
  if (D.lamps) D.lamps.visible = level < 3;
  for (const m of D.decals ?? []) m.visible = level < 4;
}
function dent(D, geo, level) {
  const P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color;
  const was = geo.userData.was ??= [P.array.slice(), N.array.slice(), C.array.slice()];
  P.array.set(was[0]); N.array.set(was[1]); C.array.set(was[2]);
  if (level > 0) {
    const p = P.array, moved = new Uint8Array(P.count), [hx, hy, hz, hr] = D.hot;
    for (let i = 0; i < P.count; i++) {
      const x = was[0][i * 3], y = was[0][i * 3 + 1], z = was[0][i * 3 + 2];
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
}
// stars of cracks on panes of glass: [x, y, z, size, tilt of the pane]
export function cracks(K, g, spots) {
  const add = K.batch();
  for (const [x, y, z, r, rx = 0, ry = 0] of spots) {
    for (let i = 0; i < K.n(11, 6); i++) {
      const a = i * 2.4 + x * 3, len = r * (0.45 + 0.55 * Math.abs(Math.sin(i * 5.3 + z)));
      const q = new THREE.BoxGeometry(len, 0.006, 0.003).translate(len / 2, 0, 0).rotateZ(a).applyQuaternion(_q.setFromEuler(_e.set(rx, ry, 0)));
      add(q, 0xffffff, x, y, z);
    }
    for (const k of [0.22, 0.5]) add(new THREE.RingGeometry(r * k, r * k + 0.006, K.n(11, 6), 1, k * 9, 5).applyQuaternion(_q.setFromEuler(_e.set(rx, ry, 0))), 0xffffff, x, y, z);
  }
  const m = add.mesh(g, CRACK, false); m.visible = false;
  return m;
}
const PAINT = [0x5d6243, 0x8a7d5c, 0x4f5559, 0x6b4f3a];

function seat(add, x, y, z, w = 0.5, turn = 0) { // a padded seat with bolsters, stitched ribs, a head rest and a belt, facing the way `turn` says
  const s = Math.sin(turn), c = Math.cos(turn), at = (f, u, l, W, H, D, col, lean = 0, r = 0.04) => add.round(W, H, D, col, x + s * f + c * l, y + u, z + c * f - s * l, lean, turn, 0, r);
  at(0, 0, 0, w * 0.82, 0.11, 0.46, SEAT); at(-0.27, 0.3, 0, w * 0.8, 0.52, 0.11, SEAT, -0.12);
  at(-0.33, 0.65, 0, w * 0.48, 0.15, 0.09, LEATHER);
  for (const l of [-1, 1]) {
    at(0, 0.04, l * w * 0.45, 0.08, 0.13, 0.46, LEATHER); at(-0.25, 0.31, l * w * 0.45, 0.09, 0.46, 0.13, LEATHER, -0.12);
    at(-0.33, 0.57, l * 0.06, 0.02, 0.09, 0.02, STEEL);
  }
  for (const u of [0.17, 0.3, 0.43]) at(-0.21 - (u - 0.3) * 0.12, u, 0, w * 0.7, 0.012, 0.012, LEATHER, -0.12);
  at(-0.2, 0.32, -w * 0.22, 0.05, 0.5, 0.014, BLACK, -0.12); at(0.02, 0.065, 0, w * 0.8, 0.014, 0.05, BLACK);
  at(-0.02, -0.09, 0, w * 0.6, 0.08, 0.3, DARK);
}
// a wheel about the x axis: tyre with shoulder and blocks of tread, a dished rim, hub and nuts
function tyre(add, K, low) {
  const n = K.n, P = Math.PI;
  add.lathe([[0.25, -0.155], [0.3, -0.19], [0.375, -0.185], [0.405, -0.14], [0.405, 0.14], [0.375, 0.185], [0.3, 0.19], [0.25, 0.155]], RUBBER, 0, 0, 0, 0, 0, P / 2, n(24, 10));
  for (let i = 0, N = n(18, 8); i < N; i++) for (const o of [-1, 1]) {
    const a = (i + (o > 0 ? 0.5 : 0)) / N * P * 2;
    add.box(0.165, 0.028, 0.07, RUBBER, o * 0.085, Math.cos(a) * 0.415, Math.sin(a) * 0.415, a, o * 0.22);
  }
  add.lathe([[0.25, -0.155], [0.235, -0.12], [0.235, 0.12], [0.25, 0.155]], TRIM, 0, 0, 0, 0, 0, P / 2, n(20, 10));
  for (const o of [-1, 1]) {
    add.lathe([[0.06, o * 0.07], [0.12, o * 0.055], [0.17, o * 0.07], [0.22, o * 0.13], [0.245, o * 0.165]], TRIM, 0, 0, 0, 0, 0, P / 2, n(20, 10));
    add.ring(0.243, 0.014, STEEL, o * 0.163, 0, 0, 0, P / 2);
    if (!low) add.ring(0.31, 0.008, TRIM, o * 0.19, 0, 0, 0, P / 2);
    for (let i = 0, N = n(6, 4); i < N; i++) {
      const a = i / N * P * 2, c = Math.cos(a), s = Math.sin(a), h = a + P / 6;
      add.box(0.035, 0.15, 0.05, STEEL, o * 0.108, c * 0.14, s * 0.14, a);
      if (!low) { add.cyl(0.035, 0.035, 0.02, BLACK, o * 0.075, Math.cos(h) * 0.16, Math.sin(h) * 0.16, 0, 0, P / 2, 8); add.cyl(0.014, 0.014, 0.03, CHROME, o * 0.14, c * 0.055, s * 0.055, 0, 0, P / 2, 6); }
    }
    add.lathe([[0.001, o * 0.175], [0.035, o * 0.165], [0.05, o * 0.135], [0.085, o * 0.11], [0.09, o * 0.07]], STEEL, 0, 0, 0, 0, 0, P / 2, n(14, 8));
  }
}
// a lamp: bowl, rim, lens and the bright spot behind it, facing +z
function lamp(add, light, K, x, y, z, r, color = 0xfff4cf) {
  const P = Math.PI;
  add.lathe([[0.001, -r * 0.9], [r * 0.75, -r * 0.7], [r * 1.12, -r * 0.1], [r * 1.2, r * 0.25], [r, r * 0.3]], TRIM, x, y, z, P / 2, 0, 0, K.n(18, 10));
  add.ring(r * 1.03, r * 0.13, CHROME, x, y, z + r * 0.3);
  light.lathe([[0.001, r * 0.36], [r * 0.6, r * 0.3], [r * 0.93, r * 0.16]], shade(color, 0.72), x, y, z, P / 2, 0, 0, K.n(18, 10));
  light.cyl(r * 0.36, r * 0.36, 0.01, color, x, y, z + r * 0.38, P / 2);
}

function makeCar(paint, low) { // an open four-seat off-roader with a roll cage
  const g = new THREE.Group(), K = kit(low), n = K.n, add = K.batch(), fine = K.batch(), light = K.batch(), glass = K.batch(), mark = K.decals(), M = materials(low), P = Math.PI;
  const lightPaint = shade(paint, 1.22), dim = shade(paint, 0.66);
  add.dirt = fine.dirt = [0.95, 0.6];
  // the sides, with the wheel arches cut out and the door tops dipped
  const s = new THREE.Shape();
  s.moveTo(-2.05, 0.56); s.lineTo(-1.88, 0.45); s.absarc(-1.35, 0.42, 0.53, P, 0, true); s.lineTo(0.82, 0.42); s.absarc(1.35, 0.42, 0.53, P, 0, true); s.lineTo(2.05, 0.55);
  for (const [z, y] of [[2.05, 0.98], [1.9, 1.17], [0.72, 1.27], [0.55, 1.12], [0.1, 0.96], [-0.45, 0.96], [-0.62, 1.12], [-1.95, 1.14], [-2.07, 1.0]]) s.lineTo(z, y);
  const panel = side(s, 0.09, low ? 0 : 0.03);
  const flare = new THREE.Shape(); flare.absarc(0, 0, 0.62, P * 0.97, P * 0.03, true); flare.absarc(0, 0, 0.5, P * 0.03, P * 0.97, false);
  const arch = side(flare, 0.19, low ? 0 : 0.025);
  for (const x of [0.9, -0.9]) {
    const o = Math.sign(x), out = x + o * 0.076;
    add(panel, paint, x);
    add.round(0.03, 0.045, 3.3, lightPaint, out - o * 0.01, 0.985 - 0.09, -0.05); // a crease along the flank
    add.round(0.05, 0.1, 1.15, dim, out, 0.56, -0.02);
    add.round(0.02, 0.33, 1.16, paint, out - o * 0.004, 0.74, -0.03, 0, 0, 0, 0.01); // the door skin
    for (const z of [0.6, -0.02, -0.66]) fine.box(0.012, 0.48, 0.018, BLACK, out + o * 0.006, 0.74, z);
    for (const y of [0.52, 0.93]) fine.box(0.012, 0.014, 1.26, BLACK, out + o * 0.004, y, -0.03);
    for (const z of [0.12, -0.54]) { fine.round(0.035, 0.035, 0.13, CHROME, out + o * 0.026, 0.86, z); for (const d of [-0.05, 0.05]) fine.box(0.03, 0.025, 0.02, STEEL, out + o * 0.012, 0.86, z + d); }
    for (const z of [0.57, -0.06]) for (const y of [0.6, 0.86]) fine.cyl(0.014, 0.014, 0.1, TRIM, out + o * 0.016, y, z);
    for (const z of [1.35, -1.35]) { // wide flares over the wheels, and the wells behind them
      add(arch, TRIM, x + o * 0.12, 0.42, z);
      for (let i = 1; i < 6; i++) { const a = i / 6 * P; fine.ball(0.014, STEEL, x + o * 0.226, 0.42 + Math.sin(a) * 0.56, z + Math.cos(a) * 0.56, 6); }
      add.round(0.05, 0.5, 0.98, BLACK, o * 0.7, 0.7, z);
      fine.round(0.26, 0.3, 0.02, RUBBER, x + o * 0.05, 0.42, z - 0.55, 0.06); // mud flaps
    }
    add.round(0.26, 0.05, 1.36, TRIM, x + o * 0.13, 0.4, 0); // the step
    for (let i = -4; i <= 4; i++) fine.box(0.17, 0.008, 0.035, STEEL, x + o * 0.14, 0.429, i * 0.14);
    add.tube([x + o * 0.27, 0.41, -0.68], [x + o * 0.27, 0.41, 0.68], 0.032, BLACK);
    fine.tube([o * 0.92, 1.18, 0.62], [o * 1.12, 1.36, 0.58], 0.018, BLACK); fine.tube([o * 0.92, 1.3, 0.62], [o * 1.12, 1.45, 0.58], 0.012, BLACK); // mirrors
    add.round(0.17, 0.22, 0.09, BLACK, o * 1.17, 1.45, 0.57); fine.box(0.14, 0.19, 0.008, 0x9fb4bd, o * 1.17, 1.45, 0.52);
    mark(o > 0 ? 'badge' : 'n27', o > 0 ? 0.4 : 0.44, o > 0 ? 0.4 : 0.22, out + o * 0.016, o > 0 ? 0.72 : 0.76, -0.32, 0, o * P / 2);
    mark(o > 0 ? 'n27' : 'badge', o > 0 ? 0.4 : 0.36, o > 0 ? 0.2 : 0.36, out + o * 0.016, 0.74, o > 0 ? 0.3 : 0.29, 0, o * P / 2);
    fine.cyl(0.022, 0.022, 0.02, 0xffa531, x + o * 0.09, 0.98, 1.85, 0, 0, P / 2);
  }
  // bonnet, scuttle, nose
  add(loft([[0.62, 0.86, 0.95, 1.29], [1.2, 0.87, 0.95, 1.295], [1.6, 0.865, 0.95, 1.27], [1.88, 0.85, 0.95, 1.2], [2.04, 0.82, 0.95, 1.11]], { k: 0.28, seg: n(28, 14), cap: true }), paint);
  add.round(0.62, 0.06, 1.05, paint, 0, 1.28, 1.24, 0.012, 0, 0, 0.03); // the bulge
  add.round(0.4, 0.035, 0.09, BLACK, 0, 1.285, 1.76, 0.05);
  for (const x of [0.52, -0.52]) {
    fine.box(0.014, 0.008, 1.2, dim, x * 1.4, 1.295, 1.3);
    mark('louvres', 0.3, 0.42, x, 1.3, 1.12, -P / 2);
    fine.round(0.05, 0.03, 0.09, BLACK, x * 1.42, 1.245, 1.8, 0.2); fine.cyl(0.012, 0.012, 0.14, STEEL, x * 0.9, 1.31, 0.66, 0, 0, P / 2); // latches and hinges
  }
  add.round(1.04, 0.42, 0.06, TRIM, 0, 0.89, 2.035);
  mark('grille', 0.86, 0.34, 0, 0.89, 2.071);
  for (let i = 0; i < n(7, 5); i++) add.round(0.042, 0.33, 0.035, paint, -0.39 + i * 0.78 / n(6, 4), 0.89, 2.085, 0, 0, 0, 0.012);
  for (const x of [0.68, -0.68]) {
    add.round(0.42, 0.4, 0.09, paint, x, 0.9, 2.015);
    lamp(add, light, K, x, 0.97, 2.085, 0.1);
    light.round(0.15, 0.055, 0.03, 0xffa531, x, 0.77, 2.07);
    if (!low) { for (const d of [-0.07, 0, 0.07]) fine.tube([x + d, 0.84, 2.16], [x + d, 1.1, 2.16], 0.006, BLACK); for (const y of [0.84, 1.1]) fine.tube([x - 0.12, y, 2.16], [x + 0.12, y, 2.16], 0.007, BLACK); }
  }
  for (const [z, o] of [[2.2, 1], [-2.18, -1]]) { // bumpers with end caps, tow hooks
    add.round(1.98, 0.17, 0.16, TRIM, 0, 0.58, z, 0, 0, 0, 0.045); add.round(1.2, 0.08, 0.2, DARK, 0, 0.46, z - o * 0.06);
    for (const x of [0.93, -0.93]) add.round(0.16, 0.2, 0.22, BLACK, x, 0.58, z - o * 0.02);
    for (const x of [0.62, -0.62]) { add.ring(0.055, 0.018, 0xb5392c, x, 0.53, z + o * 0.12, 0, P / 2); fine.box(0.07, 0.07, 0.07, DARK, x, 0.56, z + o * 0.07); }
  }
  add.cyl(0.08, 0.08, 0.34, STEEL, 0, 0.7, 2.24, 0, 0, P / 2); add.cyl(0.062, 0.062, 0.22, RUST, 0, 0.7, 2.24, 0, 0, P / 2); // the winch
  for (const x of [0.19, -0.19]) add.round(0.06, 0.19, 0.17, TRIM, x, 0.69, 2.24);
  add.path([[-0.62, 0.62, 2.27], [-0.57, 1.02, 2.33], [-0.4, 1.09, 2.33], [0.4, 1.09, 2.33], [0.57, 1.02, 2.33], [0.62, 0.62, 2.27]], 0.04, BLACK); // the bull bar
  add.tube([-0.58, 0.82, 2.31], [0.58, 0.82, 2.31], 0.028, BLACK);
  mark('plate', 0.34, 0.17, 0, 0.56, 2.285); mark('plate', 0.34, 0.17, 0.42, 0.72, -2.083, 0, P);
  // tail
  add.round(1.8, 0.58, 0.09, paint, 0, 0.82, -2.02);
  fine.box(1.5, 0.03, 0.02, dim, 0, 1.02, -2.07); fine.box(0.02, 0.45, 0.02, BLACK, 0.55, 0.8, -2.07); fine.box(0.02, 0.45, 0.02, BLACK, -0.75, 0.8, -2.07);
  for (const x of [0.76, -0.76]) { add.round(0.2, 0.28, 0.05, TRIM, x, 0.95, -2.085); light.round(0.13, 0.12, 0.03, 0xc8231a, x, 1.0, -2.112); light.round(0.13, 0.07, 0.03, 0xffa531, x, 0.88, -2.112); }
  add.round(1.86, 0.12, 0.45, paint, 0, 1.1, -1.83);
  // under it: rails, springs, axles, shafts and pipes
  for (const x of [0.5, -0.5]) add.box(0.1, 0.14, 4.0, BLACK, x, 0.47, 0);
  for (const z of [1.35, -1.35]) {
    add.tube([-0.85, 0.42, z], [0.85, 0.42, z], 0.06, BLACK); add.ball(0.15, BLACK, 0, 0.42, z);
    for (const x of [0.55, -0.55]) for (let k = 0; k < 3; k++) fine.box(0.08, 0.016, 0.86 - k * 0.2, RUST, x, 0.4 - k * 0.018, z);
  }
  fine.tube([0, 0.42, -1.25], [0, 0.48, 1.25], 0.035, DARK);
  add.path([[-0.55, 0.45, 0.9], [-0.55, 0.38, 0.2], [-0.58, 0.4, -1.6], [-0.55, 0.42, -2.3]], 0.045, RUST); add.cyl(0.11, 0.11, 0.6, RUST, -0.56, 0.4, -0.55, P / 2);
  add.round(0.5, 0.22, 0.55, DARK, 0.3, 0.43, -1.75);
  // inside: floor, mats, firewall, dash, pedals, levers, seats
  add.box(1.72, 0.08, 3.9, DARK, 0, 0.55, 0);
  for (let i = -3; i <= 3; i++) fine.box(0.05, 0.012, 2.4, TRIM, i * 0.22, 0.596, -0.4);
  for (const x of [0.45, -0.45]) fine.round(0.6, 0.014, 0.62, RUBBER, x, 0.6, 0.35);
  add.box(1.76, 0.68, 0.08, DARK, 0, 0.9, 0.68);
  add.round(1.74, 0.19, 0.25, BLACK, 0, 1.19, 0.74, 0, 0, 0, 0.07);
  add.round(0.5, 0.11, 0.1, BLACK, 0.42, 1.27, 0.64, -0.2); // the hood over the clocks
  mark('dial', 0.13, 0.13, 0.5, 1.2, 0.603, 0, P); mark('dial2', 0.13, 0.13, 0.34, 1.2, 0.603, 0, P);
  mark('radio', 0.3, 0.15, -0.12, 1.16, 0.603, 0, P); mark('switches', 0.3, 0.15, 0.12, 1.02, 0.63, 0, P);
  add.round(0.34, 0.16, 0.03, DARK, -0.55, 1.06, 0.63); fine.box(0.08, 0.02, 0.02, CHROME, -0.55, 1.12, 0.61);
  fine.path([[-0.34, 1.22, 0.6], [-0.36, 1.22, 0.55], [-0.62, 1.22, 0.55], [-0.64, 1.22, 0.6]], 0.016, BLACK); // the grab handle
  add.tube([0.42, 1.28, 0.66], [0.42, 1.05, 0.95], 0.035, DARK);
  for (const x of [0.28, 0.46, 0.6]) { fine.tube([x, 0.62, 0.66], [x, 0.7, 0.6], 0.016, STEEL); fine.round(0.075, 0.12, 0.03, RUBBER, x, 0.71, 0.58, -0.5); }
  add.round(0.28, 0.2, 1.1, DARK, 0, 0.68, -0.05);
  for (const [x, z, h, c] of [[0, 0.2, 1.03, BLACK], [-0.09, 0.02, 0.92, 0xb5392c]]) { fine.lathe([[0.055, 0], [0.028, 0.05], [0.015, 0.07]], RUBBER, x, 0.775, z); fine.tube([x, 0.8, z], [x, h, z - 0.08], 0.013, STEEL); fine.ball(0.035, c, x, h, z - 0.08); }
  fine.tube([0.09, 0.79, -0.25], [0.09, 0.9, -0.42], 0.018, BLACK); // the handbrake
  for (const [x, , z] of KINDS.car.seatAt) seat(add, x, 0.84, z - 0.03);
  for (const x of [0.42, -0.42]) add.round(0.36, 0.3, 0.5, DARK, x, 0.68, -0.9);
  for (const x of [0.82, -0.82]) { fine.round(0.03, 0.3, 0.9, CANVAS, x, 0.8, -0.05); fine.round(0.02, 0.1, 0.4, BLACK, x * 0.975, 0.76, -0.1); } // door cards and pockets
  add.round(0.3, 0.26, 0.5, 0x586038, -0.62, 0.74, -1.62); fine.box(0.32, 0.02, 0.1, STEEL, -0.62, 0.88, -1.62); // a locker and a box
  add.round(0.5, 0.2, 0.3, CANVAS, 0.25, 0.72, -1.65, 0, 0.3);
  // the windscreen frame and the roll cage, its bars padded
  for (const x of [0.87, -0.87]) {
    add.tube([x, 1.22, 0.69], [x, 1.77, 0.5], 0.045, paint);
    add.path([[x, 1.1, -0.42], [x, 1.86, -0.445], [x * 0.98, 1.93, -0.52], [x * 0.98, 1.93, -0.93], [x, 1.86, -1.05], [x, 1.12, -1.92]], 0.045, DARK);
    add.tube([x * 0.98, 1.93, -0.5], [x, 1.76, 0.5], 0.036, DARK);
    fine.tube([x * 0.99, 1.45, -0.433], [x, 1.8, -0.444], 0.062, BLACK);
    fine.tube([x * 0.9, 1.6, -0.45], [x * 0.55, 1.15, -0.6], 0.012, BLACK); // a belt, from the hoop
  }
  for (const [y, z] of [[1.77, 0.5], [1.93, -0.45], [1.93, -1.0]]) add.tube([0.87, y, z], [-0.87, y, z], 0.04, DARK);
  fine.tube([0.6, 1.93, -0.45], [-0.6, 1.93, -0.45], 0.058, BLACK);
  add.tube([0.87, 1.93, -1.0], [-0.87, 1.12, -1.92], 0.028, DARK);
  add.round(1.76, 0.07, 0.09, paint, 0, 1.245, 0.69); add.tube([0, 1.22, 0.69], [0, 1.77, 0.5], 0.022, paint);
  for (const x of [0.3, -0.45]) { fine.tube([x, 1.29, 0.72], [x + 0.32, 1.45, 0.66], 0.01, BLACK); fine.tube([x + 0.18, 1.41, 0.67], [x + 0.46, 1.5, 0.64], 0.008, RUBBER); }
  add.cyl(0.11, 0.11, 1.62, CANVAS, 0, 2.02, -0.98, 0, 0, P / 2, n(14, 7)); // the hood, rolled up and strapped
  for (const x of [0.55, -0.55, 0]) fine.ring(0.112, 0.014, BLACK, x, 2.02, -0.98, 0, P / 2);
  for (const x of [-0.45, -0.15, 0.15, 0.45]) { add.round(0.2, 0.11, 0.1, TRIM, x, 2.0, -0.43); lamp(add, light, K, x, 2.0, -0.39, 0.055); }
  // on the back: spare wheel, cans, aerial, tools
  const spare = K.batch(); tyre(spare, K, low);
  add(spare.geometry().rotateY(P / 2), RUBBER, -0.2, 1.1, -2.27);
  add.ring(0.2, 0.02, STEEL, -0.2, 1.1, -2.47);
  for (const x of [0.42, 0.64]) { add.round(0.2, 0.42, 0.15, 0x586038, x, 1.1, -2.15); fine.round(0.1, 0.04, 0.07, BLACK, x, 1.34, -2.15); for (const r of [-0.55, 0.55]) fine.box(0.02, 0.36, 0.012, 0x49502f, x, 1.1, -2.23, 0, 0, r); }
  fine.box(0.48, 0.03, 0.2, BLACK, 0.53, 0.88, -2.15); fine.box(0.48, 0.03, 0.02, BLACK, 0.53, 1.15, -2.235);
  fine.cyl(0.055, 0.055, 0.03, CHROME, 0.975, 0.98, -1.75, 0, 0, P / 2);
  fine.tube([-0.8, 1.15, -1.95], [-0.86, 2.6, -2.05], 0.008, BLACK); fine.cyl(0.03, 0.04, 0.12, DARK, -0.802, 1.2, -1.952);
  fine.tube([0.99, 1.02, -0.9], [0.99, 1.02, -1.85], 0.018, 0x8a6a48); fine.round(0.02, 0.17, 0.24, STEEL, 0.99, 1.02, -1.92); // a shovel on the left flank
  for (const z of [-1.1, -1.7]) fine.box(0.05, 0.08, 0.04, BLACK, 0.975, 1.02, z);
  // the screen
  glass.box(0.8, 0.48, 0.012, 0xbfd8e4, 0.43, 1.5, 0.595, -0.33); glass.box(0.8, 0.48, 0.012, 0xbfd8e4, -0.43, 1.5, 0.595, -0.33);
  const near = detail(g, low ? 40 : 90), skin = add.mesh(g, M.skin), lamps = light.mesh(g, M.lamp, false), pane = glass.mesh(g, M.glass, false);
  const extra = fine.mesh(near, M.skin, false), marks = mark.mesh(near, M.decal);
  // the steering wheel turns about its own tilted axis
  const st = K.batch(); st(new THREE.TorusGeometry(0.17, 0.022, n(8, 5), n(22, 11)).rotateX(P / 2), BLACK);
  for (const a of [0, 2.1, -2.1]) st.box(0.035, 0.015, 0.17, DARK, Math.sin(a) * 0.085, 0, Math.cos(a) * 0.085, 0, a);
  st.cyl(0.045, 0.045, 0.045, TRIM);
  const steer = st.mesh(g, M.skin, false); steer.position.set(0.42, 1.28, 0.66); steer.rotation.x = -1.1;
  // the wheels: one shape, drawn four times at once
  const w = K.batch(); w.dirt = null; tyre(w, K, low);
  const wheels = new THREE.InstancedMesh(w.geometry(), M.skin, 4); wheels.castShadow = wheels.receiveShadow = true; g.add(wheels);
  g.userData = {
    wheels, steer, roll: 0, turn: 0,
    dmg: { skin, more: [extra, marks], glass: pane, lamps, decals: [marks], cracks: cracks(K, g, [[0.4, 1.55, 0.565, 0.3, -0.34], [-0.55, 1.42, 0.615, 0.22, -0.34]]), core: 0.8, hot: [0, 1.25, 1.5, 1.6],
      dents: [[0.5, 1.3, 1.5, 0.75, 0.14, 1], [0.98, 0.8, 0.2, 0.65, 0.13, 1], [-0.95, 0.9, -1.8, 0.7, 0.16, 2], [-0.7, 0.9, 2.1, 0.8, 0.2, 2], [0.9, 1.1, -1.4, 0.8, 0.18, 3]] },
  };
  wheelsAt(g.userData, 0, 0);
  return g;
}
function wheelsAt(u, roll, steer, flat = 0) { // flat: burnt out, the car sits on its rims
  u.roll = (u.roll + roll) % (Math.PI * 2);
  [[0.97, 1.35], [-0.97, 1.35], [0.97, -1.35], [-0.97, -1.35]].forEach(([x, z], i) => {
    u.wheels.setMatrixAt(i, _m.compose(_p.set(x, 0.43 - flat * 0.1, z), _q.setFromEuler(_e.set(u.roll, z > 0 ? -steer : 0, flat * (x > 0 ? 0.12 : -0.12), 'YXZ')), _d.set(1, 1 - flat * 0.25, 1 - flat * 0.1)));
    _e.order = 'XYZ';
  });
  u.wheels.instanceMatrix.needsUpdate = true;
}

function makeHeli(paint, low) { // a light helicopter, its doors slid back
  const g = new THREE.Group(), K = kit(low), n = K.n, add = K.batch(), fine = K.batch(), light = K.batch(), glass = K.batch(), mark = K.decals(), M = materials(low), P = Math.PI, stripe = shade(paint, 1.5), dim = shade(paint, 0.62);
  add.dirt = [0.7, 0.35];
  const seg = a => Math.max(3, Math.round(n(36, 16) * a / (P * 2))), D = P / 180;
  // the cabin: sections of one egg, so that roof, belly, back and glass meet
  const egg = (z0, z1, steps = n(10, 4)) => Array.from({ length: steps + 1 }, (_, i) => {
    const z = z0 + (z1 - z0) * i / steps, t = (z - 0.15) / 1.8, r = Math.max(0.02, Math.sqrt(Math.max(0, 1 - t * t))) ** 0.8;
    return [z, 1.09 * r, 1.25 - 0.95 * r, 1.25 + 0.99 * r];
  });
  const on = (z, a, grow = 1) => { const [, w, y0, y1] = egg(z, z, 1)[0], c = Math.cos(a * D), s = Math.sin(a * D); return [w * grow * Math.sign(c) * Math.abs(c) ** 0.9, (y0 + y1) / 2 + (y1 - y0) / 2 * grow * Math.sign(s) * Math.abs(s) ** 0.9, z]; };
  const skin = (secs, from, to, col, k = 0.9) => add(loft(secs, { a0: from * D, a1: to * D, seg: seg((to - from) * D), k }), col);
  skin(egg(-1.6, 0.95, n(14, 6)), 52, 128, paint); // roof
  skin(egg(-1.6, 1.95, n(18, 8)), 215, 325, paint); // belly
  skin(egg(-1.6, -0.9, n(6, 3)), -35, 215, paint); // back
  skin(egg(0.95, 1.95), -35, 0, paint); skin(egg(0.95, 1.95), 180, 215, paint); // below the front glass
  for (const [a, b] of [[0, 18], [162, 180]]) skin(egg(-1.6, 0.95), a - 35, b - 35, stripe); // a stripe under each door
  glass(loft(egg(0.95, 1.95), { a0: 0, a1: P, seg: seg(P), k: 0.9 }), 0x9fc4d8);
  const rib = (a, z0, z1, r, col) => add.path(egg(z0, z1, n(9, 4)).map(([z]) => on(z, a)), r, col);
  for (const a of [52, 90, 128]) rib(a, 0.95, 1.93, 0.026, DARK);
  rib(0, 0.95, 1.93, 0.032, paint); rib(180, 0.95, 1.93, 0.032, paint);
  for (const a of [52, 128, -35, 215]) rib(a, -0.92, 0.95, 0.042, dim); // the door openings
  for (const z of [0.95, -0.92]) for (const [a, b] of [[-35, 52], [128, 215]]) add.path(Array.from({ length: n(8, 3) + 1 }, (_, i) => on(z, a + (b - a) * i / n(8, 3))), 0.04, dim);
  add.path(Array.from({ length: n(10, 5) + 1 }, (_, i) => on(1.5, i * 180 / n(10, 5))), 0.02, DARK);
  for (const x of [1, -1]) { // the doors, slid back along their rails
    add.round(0.05, 0.8, 0.82, paint, x * 1.12, 1.17, -1.34, 0, x * 0.12, 0, 0.022);
    glass.box(0.06, 0.34, 0.52, 0x5e7f92, x * 1.126, 1.33, -1.34, 0, x * 0.12);
    fine.box(0.062, 0.02, 0.6, BLACK, x * 1.125, 1.52, -1.34, 0, x * 0.12); fine.box(0.062, 0.02, 0.6, BLACK, x * 1.125, 1.14, -1.34, 0, x * 0.12);
    add.tube([x * 1.08, 1.6, -1.78], [x * 1.08, 1.6, 0.0], 0.018, STEEL); fine.tube([x * 1.07, 0.75, -1.75], [x * 1.07, 0.75, -0.3], 0.014, STEEL);
    fine.round(0.035, 0.04, 0.14, CHROME, x * 1.17, 1.02, -1.04);
    mark(x > 0 ? 'badge' : 'n54', x > 0 ? 0.34 : 0.4, x > 0 ? 0.34 : 0.2, x * 1.158, 0.98, -1.34, 0, x * (P / 2 + 0.12));
    mark('rescue', 0.62, 0.155, x * 1.02, 0.86, 0.38, 0, x * P / 2, 0);
    add.round(0.26, 0.05, 0.62, TRIM, x * 0.98, 0.42, 0.05); // the step
  }
  // inside
  add(plan([[-0.55, -1.25], [0.55, -1.25], [0.93, -0.7], [0.93, 0.95], [0.62, 1.55], [-0.62, 1.55], [-0.93, 0.95], [-0.93, -0.7]], 0.1), DARK, 0, 0.5, 0);
  for (const x of [0.42, -0.42]) seat(add, x, 0.9, 1.02, 0.46);
  for (const x of [0.62, -0.62]) seat(add, x * 0.8, 0.9, -0.45, 0.44, Math.sign(x) * P / 2);
  add.round(0.14, 0.75, 0.62, DARK, 0, 1.25, -0.45); add.round(0.12, 0.3, 0.3, 0xb5392c, -0.14, 0.72, -1.05); fine.cyl(0.04, 0.04, 0.3, 0xb5392c, 0.16, 0.74, -1.08); // the fire bottle
  add.round(1.04, 0.32, 0.2, BLACK, 0, 1.08, 1.69, -0.25, 0, 0, 0.06); add.round(1.1, 0.05, 0.3, BLACK, 0, 1.26, 1.66, -0.1); // the panel and its shade
  for (const [name, x, y, w, h] of [['screen', 0.3, 1.1, 0.34, 0.17], ['dial', -0.04, 1.14, 0.11, 0.11], ['dial2', -0.17, 1.14, 0.11, 0.11], ['dial', -0.3, 1.14, 0.11, 0.11], ['radio', -0.1, 1.01, 0.24, 0.12], ['switches', -0.36, 1.01, 0.22, 0.11]]) mark(name, w, h, x, y, 1.59 - (y - 1.08) * 0.25 - 0.004, 0.25, P);
  add.round(0.28, 0.12, 0.55, DARK, 0, 0.62, 1.25); mark('switches', 0.24, 0.4, 0, 0.684, 1.22, -P / 2, 0, P / 2);
  add.round(0.26, 0.45, 0.18, DARK, 0, 0.78, 1.62); add.round(0.4, 0.07, 0.6, DARK, 0, 2.08, 0.65, -0.08); mark('switches', 0.34, 0.3, 0, 2.04, 0.65, P / 2 - 0.08);
  for (const x of [0.42, -0.42]) {
    add.tube([x, 0.55, 1.4], [x, 1.18, 1.5], 0.022, BLACK); add.round(0.06, 0.13, 0.07, BLACK, x, 1.22, 1.505, 0.15); fine.ball(0.014, 0xb5392c, x, 1.28, 1.48, 6); // the stick
    add.tube([x + 0.3, 0.6, 0.75], [x + 0.3, 0.82, 1.15], 0.018, DARK); fine.cyl(0.03, 0.03, 0.14, RUBBER, x + 0.3, 0.84, 1.18, 1.1); // the collective
    for (const o of [0.13, -0.13]) { fine.round(0.1, 0.03, 0.17, STEEL, x + o, 0.62, 1.62, -0.4); fine.tube([x + o, 0.55, 1.68], [x + o, 0.62, 1.62], 0.014, DARK); }
  }
  // engine deck: cowling, intakes, exhaust, mast
  add(loft([[-1.6, 0.14, 2.02, 2.24], [-1.1, 0.48, 1.95, 2.62], [-0.5, 0.52, 1.95, 2.69], [0.1, 0.5, 1.95, 2.68], [0.55, 0.36, 2.0, 2.5], [0.78, 0.06, 2.07, 2.28]], { k: 0.6, seg: n(24, 10), cap: true }), paint);
  for (const x of [0.49, -0.49]) {
    const o = Math.sign(x);
    add.round(0.09, 0.26, 0.44, BLACK, x, 2.33, 0.13); if (!low) for (let i = 0; i < 5; i++) fine.box(0.03, 0.02, 0.42, STEEL, x + o * 0.045, 2.23 + i * 0.05, 0.13);
    mark('louvres', 0.5, 0.26, x + o * 0.035, 2.32, -0.6, 0, o * P / 2);
    fine.box(0.012, 0.42, 0.014, dim, x + o * 0.035, 2.32, -0.25); fine.box(0.012, 0.014, 1.5, dim, x + o * 0.02, 2.14, -0.4);
  }
  add.cyl(0.13, 0.15, 0.45, RUST, 0, 2.42, -1.55, 1.3); add.ring(0.11, 0.025, RUST, 0, 2.48, -1.77, 1.3 - P / 2); add.cyl(0.09, 0.09, 0.1, BLACK, 0, 2.475, -1.75, 1.3);
  add.cyl(0.075, 0.1, 0.5, STEEL, 0, 2.75, -0.1); add.cyl(0.19, 0.19, 0.05, TRIM, 0, 2.77, -0.1);
  for (const x of [0.2, -0.2]) { add.tube([x, 2.62, -0.1], [x * 0.4, 2.93, -0.1], 0.02, DARK); fine.tube([x * 0.7, 2.66, 0.12], [x * 0.5, 2.96, 0.04], 0.012, CHROME); }
  // the tail
  add(loft([[-6.05, 0.1, 1.45, 1.75], [-5.2, 0.14, 1.38, 1.74], [-4.0, 0.2, 1.3, 1.72], [-2.4, 0.28, 1.2, 1.8], [-1.4, 0.45, 1.05, 2.05]], { seg: n(22, 8), cap: true }), paint);
  for (const z of [-2.6, -3.5, -4.3, -5.2]) add.ring(0.29 - (-z - 2.6) * 0.047, 0.01, dim, 0, 1.5 + (z + 2.6) * 0.012, z);
  add.tube([0, 1.8, -2.0], [0, 1.74, -5.6], 0.038, DARK); for (const z of [-2.6, -3.5, -4.4, -5.3]) fine.box(0.11, 0.06, 0.07, TRIM, 0, 1.78, z); // the drive shaft cover
  add(side([[-5.4, 1.65], [-6.05, 2.75], [-6.45, 2.75], [-6.25, 1.6]], 0.09, low ? 0 : 0.025), paint);
  add(side([[-5.55, 1.5], [-6.2, 1.5], [-6.3, 0.95], [-6.0, 0.95]], 0.07, low ? 0 : 0.02), paint);
  add.box(0.14, 0.18, 0.34, stripe, 0, 2.52, -6.25);
  add.tube([0, 1.0, -6.15], [0, 0.75, -6.45], 0.02, STEEL);
  add(foil([[-1.12, -5.05, 0.34, 1.46, 0.07], [-0.5, -4.95, 0.5, 1.46, 0.09], [0.5, -4.95, 0.5, 1.46, 0.09], [1.12, -5.05, 0.34, 1.46, 0.07]], n(7, 4)), paint);
  for (const x of [1.13, -1.13]) add.round(0.05, 0.44, 0.44, paint, x, 1.55, -5.24);
  for (const x of [1, -1]) {
    mark('n54', 0.62, 0.31, x * 0.235, 1.52, -3.3, 0, x * (P / 2 - 0.035));
    mark('danger', 0.66, 0.22, x * 0.17, 1.5, -4.6, 0, x * (P / 2 - 0.035));
    mark('arrow', 0.2, 0.2, x * 0.14, 1.55, -5.4, 0, x * P / 2);
  }
  add.cyl(0.07, 0.07, 0.14, DARK, 0.09, 2.1, -5.95, 0, 0, P / 2);
  add.path([[0.12, 1.75, -5.55], [0.3, 1.75, -5.95], [0.3, 2.1, -6.55], [0.12, 2.55, -6.4]], 0.018, STEEL); // the guard by the tail rotor
  light.round(0.05, 0.06, 0.12, 0xff3326, 1.17, 1.76, -5.2); light.round(0.05, 0.06, 0.12, 0x35e05a, -1.17, 1.76, -5.2); light.ball(0.055, 0xff3326, 0, 2.82, -6.25); light.ball(0.04, 0xfff4cf, 0, 1.62, -6.1);
  lamp(add, light, K, 0, 0.36, 1.35, 0.09); light.ball(0.045, 0xff3326, 0, 0.28, -0.6);
  fine.tube([0, 2.25, 0.9], [0, 2.55, 1.0], 0.01, BLACK); fine.tube([0.3, 1.0, 1.85], [0.3, 0.85, 2.18], 0.012, STEEL); fine.tube([0, 0.4, -1.0], [0, 0.0, -1.35], 0.008, BLACK); // aerials and the air speed tube
  add(side([[1.55, 2.02], [1.95, 2.4], [1.62, 2.12]], 0.03), BLACK); add(side([[1.6, 0.5], [2.0, 0.16], [1.68, 0.42]], 0.03), BLACK); // wire cutters
  for (const x of [0.92, -0.92]) { // skids with turned up toes, and the cross tubes
    add.path([[x, 0.36, 2.06], [x, 0.16, 1.88], [x, 0.07, 1.6], [x, 0.06, 1.4], [x, 0.06, -1.3], [x, 0.1, -1.55]], 0.055, DARK);
    for (const z of [1.2, -1.0]) fine.cyl(0.068, 0.068, 0.3, RUST, x, 0.058, z, P / 2);
    for (const z of [0.9, -0.7]) { add.path([[x, 0.08, z], [x * 0.9, 0.38, z], [x * 0.75, 0.47, z], [x * 0.5, 0.5, z], [0, 0.52, z]], 0.046, STEEL); fine.cyl(0.07, 0.07, 0.1, TRIM, x * 0.97, 0.16, z, 0, 0, x * 0.3); }
  }
  const near = detail(g, low ? 55 : 130), body = add.mesh(g, M.plate), lamps = light.mesh(g, M.lamp, false), pane = glass.mesh(g, M.glass, false);
  const extra = fine.mesh(near, M.plate, false), marks = mark.mesh(near, M.decal);
  const rb = K.batch(); // the rotor: hub, links and three drooping blades with yellow tips
  rb.cyl(0.17, 0.17, 0.1, DARK); rb.cyl(0.07, 0.11, 0.14, STEEL, 0, 0.11, 0); rb.lathe([[0.1, 0.17], [0.07, 0.23], [0.001, 0.25]], TRIM);
  const blade = (r0, r1, chord, col) => foil(Array.from({ length: n(5, 2) }, (_, i) => { const r = r0 + (r1 - r0) * i / (n(5, 2) - 1); return [r, chord / 2, chord, -0.004 * (r - 0.6) ** 2, 0.045]; }), n(5, 3)).rotateY(-P / 2).rotateZ(0.07);
  for (let k = 0; k < 3; k++) {
    const a = k * P * 2 / 3, at = (geo, col, x = 0, y = 0, r = 0) => rb(geo.translate(x, y, r).rotateY(a), col);
    at(new THREE.BoxGeometry(0.13, 0.055, 0.34), STEEL, 0, 0, 0.3); at(new THREE.CylinderGeometry(0.05, 0.05, 0.3, n(10, 6)).rotateX(P / 2), DARK, 0, 0, 0.55);
    for (const d of [-0.05, 0.05]) at(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 6), CHROME, d, 0, 0.66);
    at(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 5), CHROME, 0.11, -0.11, 0.33); // the pitch link
    at(blade(0.65, 4.45, 0.29), DARK); at(blade(4.45, 4.88, 0.29), 0xd9b43a); at(blade(4.88, 4.97, 0.24), TRIM);
  }
  const rotor = rb.mesh(g, M.plate); rotor.position.set(0, 3.0, -0.1);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(4.95, n(40, 20)).rotateX(-P / 2), DISC); disc.position.set(0, 2.96, -0.1); disc.visible = false; g.add(disc);
  const tb = K.batch(); tb.cyl(0.075, 0.075, 0.11, STEEL, 0, 0, 0, 0, 0, P / 2); tb.cyl(0.03, 0.03, 0.18, CHROME, 0, 0, 0, 0, 0, P / 2);
  for (const o of [1, -1]) { tb.round(0.028, 0.52, 0.125, DARK, 0, o * 0.33, 0, 0, o * 0.12, 0, 0.012); tb.box(0.032, 0.11, 0.128, 0xd9b43a, 0, o * 0.645, 0, 0, o * 0.12); }
  const tail = tb.mesh(g, M.plate); tail.position.set(0.18, 2.1, -5.95);
  g.userData = {
    rotor, tail, disc,
    dmg: { skin: body, more: [extra, marks], glass: pane, lamps, decals: [marks], cracks: cracks(K, g, [[0.45, 1.75, 1.66, 0.35, -0.7, 0.35], [-0.5, 1.5, 1.82, 0.3, -0.35, -0.4]]), core: 1.3, hot: [0, 2.4, -0.7, 2],
      dents: [[1.0, 0.8, 0.4, 0.8, 0.14, 1], [-0.3, 1.5, -3.2, 0.7, 0.12, 1], [-1.0, 1.0, -1.3, 0.9, 0.2, 2], [0.4, 2.5, -0.6, 0.8, 0.2, 2], [0.2, 1.6, -4.6, 0.9, 0.2, 3]] },
  };
  return g;
}

function makeBoat(paint, low) { // an open launch with a pointed bow and an outboard motor
  const g = new THREE.Group(), K = kit(low), n = K.n, add = K.batch(), fine = K.batch(), light = K.batch(), glass = K.batch(), mark = K.decals(), M = materials(low);
  const wood = 0x8a6a48, pale = paint === 0xd8d2c0 ? 0x2f4f5c : 0xd8d2c0, TOP = 0.8, P = Math.PI, ORANGE = 0xd8602c;
  const secs = [[-2.08, 0.96, 0.18], [-1.2, 1.04, 0.1], [-0.4, 1.055, 0.1], [0.3, 1.05, 0.1], [1.2, 0.99, 0.12], [1.85, 0.76, 0.18], [2.45, 0.42, 0.32], [2.75, 0.2, 0.44], [2.95, 0.03, 0.58]];
  const hull = (scale, up, a0, a1, col, seg) => add(loft(secs.map(([z, w, y]) => [z, w * scale, y + up, TOP * 2 - y - up]), { a0, a1, seg, k: 0.55 }), col);
  const rim = (w, y, a) => [w * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.55, TOP + (TOP - y) * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.55];
  hull(1, 0, P, 2 * P, paint, n(30, 12)); // the hull
  hull(0.93, 0.07, P, 2 * P, shade(pale, 0.75), n(20, 8)); // the lining inside
  hull(1.008, 0, P + 0.22, P + 0.34, pale, 1); hull(1.008, 0, 2 * P - 0.34, 2 * P - 0.22, pale, 1); // a stripe along each side
  hull(1.005, 0, P * 1.32, P * 1.68, 0x6e2e24, n(8, 3)); // under the water line
  for (const a of [P * 1.32, P * 1.68, P * 1.5]) add.path(secs.map(([z, w, y]) => { const [x, yy] = rim(w, y, a); return [x * 1.01, yy, z]; }), 0.022, a === P * 1.5 ? TRIM : BLACK); // chines and keel
  const [z0, w0, y0] = secs[0], stern = new THREE.Shape(Array.from({ length: n(16, 7) + 1 }, (_, i) => new THREE.Vector2(...rim(w0, y0, P + P * i / n(16, 7)))));
  add(new THREE.ShapeGeometry(stern), paint, 0, 0, z0); add(new THREE.ShapeGeometry(stern), shade(pale, 0.75), 0, 0, z0 + 0.06);
  for (const o of [1, -1]) mark('name', 0.86, 0.21, o * 0.985, 0.64, -1.55, 0, o * (P / 2 - 0.06));
  for (const o of [1, -1]) {
    add.path(secs.map(([z, w]) => [o * w, TOP, z]), 0.065, wood); // the gunwale
    fine.path(secs.map(([z, w]) => [o * w * 0.945, TOP + 0.025, z]), 0.028, shade(wood, 1.15));
    add.path(secs.slice(0, -3).map(([z, w]) => [o * (w + 0.04), TOP - 0.17, z]), 0.038, RUBBER); // the rubbing strake
    for (const z of [-1.5, 0.2, 1.4]) { // fenders on their lines
      const x = o * (z > 1 ? 1.01 : 1.11);
      add.lathe([[0.001, -0.23], [0.05, -0.2], [0.09, -0.14], [0.09, 0.14], [0.05, 0.2], [0.02, 0.23]], 0xe6e2d8, x, 0.55, z, 0, 0, 0, n(14, 8));
      fine.cyl(0.092, 0.092, 0.04, 0x2f4f5c, x, 0.43, z); fine.tube([x, 0.77, z], [o * 0.95, TOP + 0.06, z], 0.007, 0xd8d2c0);
    }
    for (const z of [-1.75, 0.95]) { fine.round(0.05, 0.035, 0.24, CHROME, o * 0.95, TOP + 0.11, z); for (const d of [-0.05, 0.05]) fine.cyl(0.016, 0.02, 0.06, CHROME, o * 0.95, TOP + 0.07, z + d); }
    add.path([[o * 0.92, TOP, 1.3], [o * 0.78, TOP + 0.28, 1.75], [o * 0.4, TOP + 0.3, 2.45], [0, TOP + 0.3, 2.85]], 0.022, CHROME); // the bow rail
    add.tube([o * 0.78, TOP + 0.28, 1.75], [o * 0.74, TOP, 1.82], 0.016, CHROME); add.tube([o * 0.4, TOP + 0.3, 2.45], [o * 0.38, TOP, 2.45], 0.016, CHROME);
    mark('n08', 0.56, 0.28, o * 0.912, 0.66, 1.52, 0, o * (P / 2 - 0.33));
    fine.tube([o * 0.8, 0.42, -1.55], [o * 0.82, 0.42, 1.1], 0.025, wood); fine.round(0.03, 0.14, 0.4, wood, o * 0.82, 0.43, 1.28); // an oar on each side
    for (let z = -1.7; z < 1.4; z += n(0.42, 0.85)) fine.box(0.05, 0.6, 0.06, shade(pale, 0.68), o * 0.93, 0.5, z); // ribs
    fine.cyl(0.03, 0.035, 0.22, CHROME, o * 0.82, TOP + 0.08, -1.93, -0.35, 0, -o * 0.3); // rod holders
  }
  add.tube([0.96, TOP, -2.08], [-0.96, TOP, -2.08], 0.065, wood);
  for (let i = -5; i <= 5; i++) add.round(0.155, 0.05, 3.45, i % 2 ? wood : shade(wood, 0.82), i * 0.165, 0.28, -0.3, 0, 0, 0, 0.012); // floor boards
  if (!low) for (const z of [-1.6, -0.6, 0.4, 1.2]) for (let i = -5; i <= 5; i += 2) fine.ball(0.008, STEEL, i * 0.165, 0.308, z, 5);
  add(plan([[-0.95, 1.45], [0.95, 1.45], [0.75, 1.88], [0.4, 2.45], [0.02, 2.92], [-0.02, 2.92], [-0.4, 2.45], [-0.75, 1.88]], 0.05), pale, 0, TOP - 0.03, 0);
  for (let x = -0.6; x <= 0.61; x += 0.2) fine.box(0.008, 0.008, 1.45 - Math.abs(x) * 1.6, shade(pale, 0.6), x, TOP, 1.45 + (1.45 - Math.abs(x) * 1.6) / 2);
  add.round(0.52, 0.04, 0.42, DARK, 0, TOP + 0.01, 1.9, 0, 0, 0, 0.012); fine.round(0.13, 0.03, 0.035, CHROME, 0, TOP + 0.045, 2.05); // the hatch
  add.tube([0, TOP + 0.04, 2.35], [0, TOP + 0.04, 2.72], 0.018, STEEL); fine.path([[-0.11, TOP + 0.04, 2.45], [0, TOP + 0.04, 2.35], [0.11, TOP + 0.04, 2.45]], 0.016, STEEL); // the anchor
  for (let k = 0; k < 4; k++) fine.ring(0.16 - k * 0.022, 0.018, 0xc8b98a, -0.42, TOP + 0.015 + k * 0.022, 1.66, P / 2); // a coiled line
  for (const [x, , z] of KINDS.boat.seatAt) { // benches with cushions
    const zz = z - (x * z ? 0 : 0.1);
    add.round(0.52, 0.36, 0.46, shade(pale, 0.85), x, 0.47, zz); add.round(0.55, 0.11, 0.49, LEATHER, x, 0.7, zz, 0, 0, 0, 0.05);
    for (const d of [-0.13, 0.13]) fine.box(0.01, 0.006, 0.45, shade(LEATHER, 0.6), x + d, 0.756, zz);
    fine.box(0.2, 0.1, 0.012, TRIM, x, 0.46, zz + 0.232);
  }
  add.round(0.54, 0.44, 0.1, LEATHER, 0.4, 0.97, -1.18, -0.1, 0, 0, 0.05); for (const x of [0.22, 0.58]) fine.tube([x, 0.66, -1.14], [x, 0.85, -1.17], 0.018, CHROME);
  // the helm
  add.round(0.56, 0.72, 0.3, pale, 0.4, 0.66, -0.2, 0, 0, 0, 0.05); add.round(0.56, 0.08, 0.32, BLACK, 0.4, 1.04, -0.22, 0.3);
  mark('dial2', 0.11, 0.11, 0.5, 1.09, -0.245, -P / 2 + 0.3, P); mark('dial', 0.11, 0.11, 0.36, 1.09, -0.245, -P / 2 + 0.3, P); mark('switches', 0.18, 0.09, 0.4, 0.9, -0.355, 0, P);
  add.ring(0.15, 0.022, BLACK, 0.4, 1.17, -0.4); for (const a of [0, 2.1, -2.1]) fine.tube([0.4, 1.17, -0.4], [0.4 + Math.sin(a) * 0.15, 1.17 + Math.cos(a) * 0.15, -0.4], 0.012, CHROME); add.tube([0.4, 1.17, -0.4], [0.4, 1.0, -0.2], 0.025, STEEL);
  fine.ball(0.05, DARK, 0.2, 1.1, -0.19); // the compass
  add.tube([0.62, 1.0, -0.3], [0.66, 1.22, -0.36], 0.018, CHROME); add.ball(0.035, 0xb5392c, 0.66, 1.23, -0.363);
  for (const [x, o] of [[0.69, 1], [0.11, -1]]) add.path([[x, 1.02, -0.08], [x + o * 0.02, 1.47, -0.17]], 0.02, CHROME);
  add.tube([0.71, 1.47, -0.17], [0.09, 1.47, -0.17], 0.02, CHROME);
  glass.box(0.6, 0.4, 0.012, 0xbfd8e4, 0.4, 1.26, -0.13, -0.15);
  // fittings
  const ring = [-0.91, 0.62, -1.4];
  add.ring(0.2, 0.06, ORANGE, ...ring, 0, P / 2); for (let k = 0; k < 4; k++) fine.ring(0.062, 0.012, 0xe8e4d8, ring[0], ring[1] + Math.sin(k * P / 2 + 0.78) * 0.2, ring[2] + Math.cos(k * P / 2 + 0.78) * 0.2, k * -P / 2 - 0.78 + P / 2);
  for (const z of [0.3, 0.62]) { fine.round(0.1, 0.3, 0.26, ORANGE, 0.86, 0.55, z, 0, 0, -0.12); fine.box(0.11, 0.03, 0.27, BLACK, 0.86, 0.5, z, 0, 0, -0.12); } // life jackets
  add.round(0.34, 0.3, 0.45, 0xb5392c, -0.6, 0.46, -1.65, 0, 0, 0, 0.06); fine.round(0.2, 0.05, 0.08, BLACK, -0.6, 0.64, -1.65); fine.path([[-0.55, 0.62, -1.8], [-0.3, 0.35, -2.0], [-0.05, 0.75, -2.1]], 0.014, BLACK); // the fuel tank and its line
  add.tube([-0.85, TOP, -1.95], [-0.95, 1.75, -2.15], 0.014, CHROME); add.box(0.008, 0.24, 0.38, paint, -0.95, 1.6, -2.34);
  add.cyl(0.045, 0.055, 0.1, DARK, 0, TOP + 0.05, 2.62); light.ball(0.032, 0xff3326, 0.05, TOP + 0.13, 2.6); light.ball(0.032, 0x35e05a, -0.05, TOP + 0.13, 2.6); light.ball(0.042, 0xfff4cf, -0.95, 1.79, -2.15);
  // the outboard
  add(loft([[-2.68, 0.1, 0.9, 1.1], [-2.55, 0.2, 0.84, 1.22], [-2.38, 0.25, 0.8, 1.28], [-2.2, 0.23, 0.8, 1.22], [-2.09, 0.13, 0.86, 1.1]], { k: 0.6, seg: n(20, 8), cap: true }), DARK);
  add(loft([[-2.69, 0.11, 0.97, 1.01], [-2.55, 0.205, 0.98, 1.03], [-2.38, 0.256, 0.98, 1.035], [-2.2, 0.235, 0.98, 1.03], [-2.085, 0.135, 0.97, 1.02]], { k: 0.6, seg: n(20, 8) }), ORANGE);
  add.round(0.4, 0.05, 0.3, STEEL, 0, 0.8, -2.38); add.round(0.13, 0.75, 0.17, TRIM, 0, 0.44, -2.36); add.round(0.34, 0.025, 0.36, TRIM, 0, 0.19, -2.42);
  add.cyl(0.065, 0.04, 0.34, TRIM, 0, 0.02, -2.37, P / 2); add(side([[-2.45, -0.02], [-2.3, -0.02], [-2.35, -0.2], [-2.44, -0.2]], 0.02), TRIM);
  for (let k = 0; k < 3; k++) { const a = k * 2.09; add.round(0.085, 0.17, 0.012, CHROME, Math.sin(a) * 0.09, 0.02 + Math.cos(a) * 0.09, -2.55, 0, 0.5, -a); }
  add.round(0.32, 0.24, 0.1, TRIM, 0, TOP - 0.05, -2.14); fine.tube([0.14, 1.0, -2.14], [0.4, 0.86, -1.9], 0.016, BLACK);
  const near = detail(g, low ? 45 : 100), body = add.mesh(g, M.skin), lamps = light.mesh(g, M.lamp, false), pane = glass.mesh(g, M.glass, false);
  const extra = fine.mesh(near, M.skin, false), marks = mark.mesh(near, M.decal);
  g.userData = {
    dmg: { skin: body, more: [extra, marks], glass: pane, lamps, decals: [marks], cracks: cracks(K, g, [[0.4, 1.27, -0.148, 0.2, -0.15]]), core: 0.7, hot: [0, 1.0, -2.3, 1.6],
      dents: [[1.05, 0.55, 0.4, 0.8, 0.14, 1], [-1.0, 0.6, -1.0, 0.7, 0.15, 2], [0.6, 0.6, 2.0, 0.7, 0.16, 2], [0, 1.1, -2.4, 0.6, 0.18, 3]] },
  };
  return g;
}

// each kind in each colour is built once; the others are copies that share all but the parts that dent
const BUILT = new Map();
function copy(t) {
  const u = t.userData, D = u.dmg;
  t.userData = {};
  const g = t.clone(true), from = [], to = [];
  t.userData = u;
  t.traverse(o => from.push(o)); g.traverse(o => to.push(o));
  const of = o => o && to[from.indexOf(o)];
  for (const m of [D.skin, ...D.more]) of(m).geometry = m.geometry.clone();
  g.userData = { ...u, turrets: u.turrets?.map(of), tyres: u.tyres?.map(of), wheels: of(u.wheels), steer: of(u.steer), rotor: of(u.rotor), tail: of(u.tail), disc: of(u.disc), dmg: { ...D, skin: of(D.skin), more: D.more.map(of), glass: of(D.glass), cracks: of(D.cracks), lamps: of(D.lamps), decals: D.decals.map(of) } };
  return g;
}
export function makeRide(kind, x, y, z, yaw, k = 0, low = false) {
  materials(low).ready();
  const colours = kind === 'car' ? PAINT : kind === 'boat' ? [0x8a3f2a, 0x2f4f5c, 0xd8d2c0] : [0x55604a, 0x4c5358, 0x7a6b52], paint = colours[k % colours.length], key = kind + paint + low;
  if (!BUILT.has(key)) BUILT.set(key, kind === 'armor' ? makeArmour(low) : (kind === 'car' ? makeCar : kind === 'boat' ? makeBoat : makeHeli)(paint, low));
  const T = KINDS[kind], mesh = copy(BUILT.get(key));
  mesh.traverse(m => { if (m.isMesh) m.userData.paint = m.material; });
  const R = { kind, T, mesh, home: { x, y, z, yaw }, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw, speed: 0, slip: 0, steer: 0, vy: 0, pv: 0, rv: 0, turning: 0, ax: 0, az: 0, hp: T.hp, crew: [null, null, null, null], dead: 0, wait: 0, landed: true, spin: 0, smoke: 0, stage: 0, burn: 0, by: null, pitch: 0, roll: 0, hull: T.hull.map(() => new THREE.Vector3()) };
  reset(R);
  return R;
}
export function reset(R) { // back home, as new
  R.flares = R.kind === 'heli' ? 3 : 0; R.flareT = 0;
  const h = R.home;
  Object.assign(R, { yaw: h.yaw, speed: 0, slip: 0, steer: 0, vy: 0, pv: 0, rv: 0, turning: 0, ax: 0, az: 0, hp: R.T.hp, dead: 0, wait: 0, landed: true, spin: 0, stage: 0, burn: 0, by: null, going: null, pitch: 0, roll: 0 });
  R.pos.set(h.x, h.y, h.z); R.vel.set(0, 0, 0); R.crew.fill(null);
  R.mesh.visible = true; R.mesh.traverse(m => { if (m.isMesh) m.material = m.userData.paint; });
  wear(R.mesh, 0);
  const u = R.mesh.userData;
  if (u.wheels) wheelsAt(u, 0, 0);
  if (u.tyres) { turnWheels(u, 0, 0); for (const t of u.turrets) t.rotation.y = 0; }
  R.shells = R.T.shells ?? 0; R.cool = 0;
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
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector2();
// Takes the part of the speed that goes into the thing pushing back; gives how hard that was. A glancing touch slides.
function bounce(v, dx, dz) {
  _n.set(dx, dz).normalize();
  const into = -(v.x * _n.x + v.z * _n.y);
  if (into <= 0) return 0;
  v.x += _n.x * into * 1.25; v.z += _n.y * into * 1.25;
  return into;
}
const ease = (rate, dt) => Math.min(1, dt * rate);
const BRAKE = 12, GRIP = 11; // m/s², what the tyres can do stopping and cornering
// c: the driver's controls, or null. Gives back how hard it hit something (m/s), for the game to turn into damage.
// speed is along the nose, slip is sideways, to the left.
export function drive(R, dt, c, world) {
  const p = R.pos, fx = Math.sin(R.yaw), fz = Math.cos(R.yaw), lx = fz, lz = -fx;
  const T = R.T, [long, wide] = T.half ?? [1.35, 0.9], sea = T.swims ? -1.5 : -1e9; // a swimmer floats this deep
  const floorAt = (x, z, y) => Math.max(sea, world.floor(x, z, y)), at = (f, l) => floorAt(p.x + fx * f + lx * l, p.z + fz * f + lz * l, p.y + 1.2);
  const hf = at(long, 0), hb = at(-long, 0), hl = at(0, wide), hr = at(0, -wide), on = p.y - Math.max(hf, hb, floorAt(p.x, p.z, p.y + 1.2)) < 0.25;
  const gas = c ? clamp(c.az || 0, -1, 1) : 0, turn = c ? clamp(c.ax || 0, -1, 1) : 0, hand = !c || !!c.up, wet = !T.swims && p.y < -0.2 && world.height(p.x, p.z) < -1.2, afloat = T.swims && p.y < -0.8 && world.height(p.x, p.z) < -1.7; // on a bridge the water is only underneath
  const was = R.speed, v = Math.abs(was), stop = a => -Math.sign(was) * Math.min(v / dt, a);
  let acc = 0;
  if (on && !wet) {
    if (hand) acc = stop(BRAKE);
    else if (gas > 0.1) acc = was < -0.5 ? BRAKE * gas : 8.5 * gas * (1 - (was / (T.top ?? (c.run ? 46 : 40))) ** 2); // the pull fades near the top speed
    else if (gas < -0.1) acc = was > 0.5 ? BRAKE * gas : 5 * gas * (1 + was / 11);
    else acc = stop(1.2 + 0.0015 * v * v); // rolling and the air
    if (!hand || v > 1) acc -= clamp((hf - hb) / (long * 2), -0.8, 0.8) * 9.8 * (T.pull ?? 1); // uphill slows, downhill pulls; the handbrake holds it still
  }
  if (wet) { R.speed *= Math.exp(-dt * 3); R.slip *= Math.exp(-dt * 3); }
  R.speed = clamp(R.speed + acc * dt, -11, T.top ?? 46);
  if (afloat) R.speed = clamp(R.speed, -4, 8); // paddling
  const want = turn * 0.6 / (1 + v / 35);
  R.steer += (want - R.steer) * ease(turn ? 7 : 10, dt);
  if (on) { // the nose turns as fast as the tyres allow; the handbrake lets the tail come round
    const most = (hand && c ? 1.7 : 1) * GRIP / Math.max(3, Math.abs(R.speed)), dy = -clamp(R.speed * Math.tan(R.steer) / (T.base ?? 2.7), -most, most) * dt, cy = Math.cos(dy), sy = Math.sin(dy), f = R.speed;
    R.yaw += dy; R.speed = f * cy + R.slip * sy; R.slip = R.slip * cy - f * sy;
    R.slip -= Math.sign(R.slip) * Math.min(Math.abs(R.slip), (hand && c ? 4 : GRIP * 1.3) * dt);
    R.turning = dy / dt;
  } else R.turning = 0;
  const ox = p.x, oz = p.z, oy = p.y, sin = Math.sin(R.yaw), cos = Math.cos(R.yaw), V = R.vel;
  V.set(sin * R.speed + cos * R.slip, 0, cos * R.speed - sin * R.slip);
  p.x += V.x * dt; p.z += V.z * dt;
  let bump = 0;
  for (const [x, z, r] of R.T.rings) { // walls and trees push it back
    _a.set(p.x + sin * z + cos * x, p.y + 0.3, p.z + cos * z - sin * x); _b.copy(_a);
    if (Math.abs(R.speed) > 5) world.ram(_a, r + 0.2);
    world.push(_b, r, 1.2);
    const dx = _b.x - _a.x, dz = _b.z - _a.z;
    if (!dx && !dz) continue;
    p.x += dx; p.z += dz; bump = Math.max(bump, bounce(V, dx, dz));
    R.yaw += clamp((dx * cos - dz * sin) * z * 0.25, -0.08, 0.08); // a knock on a corner swings it away
  }
  if (world.floor(p.x, p.z, oy + (T.step ?? 0.8)) - oy > Math.max(T.step ?? 0.8, Math.hypot(p.x - ox, p.z - oz))) { p.x = ox; p.z = oz; bump = Math.max(bump, Math.abs(R.speed)); V.multiplyScalar(-0.25); } // a step too high: like a wall
  if (bump) { R.speed = V.x * sin + V.z * cos; R.slip = V.x * cos - V.z * sin; }
  const floor = floorAt(p.x, p.z, p.y + (T.step ?? 0.8));
  let fall = 0;
  if (p.y > floor + 0.05) { R.vy -= 17 * dt; p.y += R.vy * dt; } // over a crest, or off a ledge
  if (p.y <= floor + 0.05) { fall = Math.max(0, -R.vy - 9); p.y = floor; R.vy = clamp((floor - oy) / dt, -6, 6); } // a fast crest throws it
  // the body on its springs: the nose dips under the brakes and lifts with the gas, and it leans out of a turn
  const gp = -Math.atan2(hf - hb, long * 2) - clamp(acc, -BRAKE, BRAKE) * 0.006, gr = Math.atan2(hl - hr, wide * 2) + clamp(R.turning * R.speed, -GRIP, GRIP) * 0.009;
  const h = Math.min(dt, 1 / 30);
  R.pv += ((gp - R.pitch) * 90 - R.pv * 12) * h; R.pitch += R.pv * h;
  R.rv += ((gr - R.roll) * 90 - R.rv * 12) * h; R.roll += R.rv * h;
  V.y = R.vy;
  const u = R.mesh.userData;
  if (u.tyres) turnWheels(u, R.speed / 0.58 * dt, R.steer);
  else { wheelsAt(u, R.speed / 0.42 * dt, R.steer); u.steer.rotation.y = -R.steer * 3; }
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
// It tips the way it wants to go and builds up speed; let go and it brakes itself to a hover.
export function fly(R, dt, c, P, world) {
  const p = R.pos, v = R.vel, on = !!c, was = R.landed;
  R.spin += ((on ? 1 : R.landed ? 0 : 0.6) - R.spin) * ease(on ? 0.6 : 0.3, dt); // the rotor takes a while to come up to speed
  const low = p.y - world.floor(p.x, p.z, p.y + 0.6);
  let tx = 0, tz = 0, ty = R.landed ? 0 : -4, most = 4;
  if (on && R.spin > 0.75) {
    R.yaw += clamp(wrap(P.yaw - R.yaw) * 2.6, -1.9, 1.9) * dt;
    const top = R.landed ? 4 : c.run ? 70 : 50;
    tx = c.mx * top; tz = c.mz * top; ty = (c.up ? 13 : 0) - (c.down ? Math.min(12, 4 + low * 0.5) : 0); // it eases off near the ground
    most = 13;
  }
  let ax = (tx - v.x) * 1.1, az = (tz - v.z) * 1.1;
  const k = Math.min(1, most / (Math.hypot(ax, az) || 1));
  R.ax += (ax * k - R.ax) * ease(3.5, dt); R.az += (az * k - R.az) * ease(3.5, dt); // tipping over takes a moment
  v.x += R.ax * dt; v.z += R.az * dt; v.y += clamp((ty - v.y) * 2.2, -10, 10) * dt;
  if (R.spin < 0.5 && !R.landed) v.y -= 9.8 * dt * (1 - R.spin * 2); // no lift: it drops
  p.addScaledVector(v, dt);
  let hit = 0;
  _a.set(p.x, p.y + 1.2, p.z); _b.copy(_a); world.push(_b, 2.2, 2.2);
  if (_b.x !== _a.x || _b.z !== _a.z) { p.x += _b.x - _a.x; p.z += _b.z - _a.z; hit = bounce(v, _b.x - _a.x, _b.z - _a.z); }
  const g = world.floor(p.x, p.z, p.y + 0.6);
  if (p.y < g) { hit = Math.max(hit, -v.y, was ? 0 : Math.hypot(v.x, v.z) * 0.5); p.y = g; v.y = Math.max(0, v.y); v.x *= 0.5; v.z *= 0.5; R.ax = R.az = 0; } // a fast skid on to the ground hurts too
  p.y = Math.min(p.y, g + 420);
  R.landed = p.y - g < 0.12;
  const s = Math.sin(R.yaw), co = Math.cos(R.yaw), flat = R.landed ? 0 : 1;
  R.pitch += (clamp(Math.atan((s * R.ax + co * R.az) / 9.8) * 0.6 + (s * v.x + co * v.z) * 0.003, -0.45, 0.45) * flat - R.pitch) * ease(4, dt); // nose down going forward
  R.roll += (clamp(-Math.atan((co * R.ax - s * R.az) / 9.8) * 0.8 - (co * v.x - s * v.z) * 0.003, -0.6, 0.6) * flat - R.roll) * ease(4, dt); // banked into the turn
  R.speed = Math.hypot(v.x, v.z);
  const u = R.mesh.userData;
  u.rotor.rotation.y += dt * 28 * R.spin; u.tail.rotation.x += dt * 50 * R.spin; u.disc.visible = R.spin > 0.6;
  place(R);
  return hit > 9 ? hit : 0;
}

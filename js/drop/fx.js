// Effects: bullet trails, flashes, smoke and fire, rubble, glass, marks, and every sound, all made by code.
import * as THREE from '../../vendor/three.js';
import { waveAt } from './look.js';
import { makeGunSounds } from './gunsound.js';

const V = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// A firefight must not pile up: only so many shots sound at once, fewer of them yours or far off. A fresh near bang outranks an old tail.
export function shotRoom(S, own, far, gain) {
  const now = S.ac.currentTime, rank = v => v.own ? 10 : v.gain * (now - v.from > 0.25 ? 0.4 : 1);
  S.shots = S.shots.filter(v => v.to > now);
  const group = S.shots.filter(v => own ? v.own : far && v.far), pool = (own || far) && group.length >= (own ? 4 : 3) ? group : S.shots.length >= 12 ? S.shots : null;
  if (!pool) return true;
  const low = pool.reduce((a, b) => rank(b) < rank(a) ? b : a);
  if (!own && gain <= rank(low)) return false;
  low.g.gain.setTargetAtTime(0, now, 0.015); low.src.stop(now + 0.08);
  S.shots.splice(S.shots.indexOf(low), 1);
  return true;
}

// ---------- pictures for the puffs and the marks, made once ----------
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const grain = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
const step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// cells in a row, each drawn by f(x, y, cell) -> [shade, alpha], x and y from -1 to 1
function sheet(cells, size, f) {
  const d = new Uint8Array(cells * size * size * 4), w = cells * size;
  for (let c = 0; c < cells; c++) for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const [v, a] = f((i + 0.5) / size * 2 - 1, (j + 0.5) / size * 2 - 1, c), o = (j * w + c * size + i) * 4;
    d[o] = d[o + 1] = d[o + 2] = clamp(v, 0, 1) * 255; d[o + 3] = clamp(a, 0, 1) * 255;
  }
  const t = new THREE.DataTexture(d, w, size);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
const lumps = (x, y, c) => grain(x * 3 + c * 17, y * 3) * 0.6 + grain(x * 7 + c * 31, y * 7 + 9) * 0.3 + grain(x * 15, y * 15 + c * 5) * 0.1;
// four clouds lit from above, then four tongues of flame
const puffSheet = low => sheet(8, low ? 64 : 128, (x, y, c) => {
  if (c < 4) {
    const r = Math.hypot(x, y), n = lumps(x, y, c), m = lumps(x - 0.06, y - 0.12, c);
    return [0.72 + 0.22 * y + (n - 0.5) * 0.45 + (n - m) * 1.6, step(1, 0.35, r + (0.5 - n) * 0.9) * step(1, 0.85, r) * (0.82 + 0.36 * grain(x * 9 + c, y * 9))];
  }
  const h = (y + 1) / 2, sway = (grain(y * 3 + c * 7, c) - 0.5) * 0.7 * h, w = 0.62 * Math.sin(Math.PI * Math.min(1, h * 0.82 + 0.14)) * (1 - 0.55 * h), n = lumps(x * 1.4, y * 0.7 - c, c);
  const q = Math.abs(x - sway) / Math.max(0.05, w) + (0.5 - n) * 1.5;
  return [0.75 + (1 - q) * 0.3, step(1.1, 0.3, q) * step(1, 0.75, Math.abs(y)) * step(1, 0.8, Math.abs(x))];
});
// the flash at a muzzle: a jet seen from the side, and the star seen down the barrel
const flashSheet = () => sheet(2, 64, (x, y, c) => {
  if (c === 0) { // x across, y from the muzzle (-1) to the tip
    const h = (y + 1) / 2, w = (0.2 + 0.75 * Math.sin(Math.PI * Math.min(1, h * 1.25))) * (1 - h * 0.7), q = Math.abs(x) / Math.max(0.03, w) + (0.5 - grain(x * 7, h * 5)) * 0.9;
    return [1.25 - q * 0.6 - h * 0.25, step(1, 0.2, q) * step(1, 0.6, h)];
  }
  const r = Math.hypot(x, y), a = Math.atan2(y, x), ray = 0.34 + 0.62 * Math.abs(Math.cos(a * 2.5 + 0.4)) ** 6 + 0.25 * grain(a * 5 + 9, 2);
  return [1.3 - r * 1.1, step(1, 0.3, r / Math.min(1, ray))];
});
// shade 0.5 is the mark's own colour, more is lighter
const HOLE = 0, DENT = 1, SPLINTER = 2, CRACK = 3, SCORCH = 4, BLOOD = 5, CRATER = 6, SPATTER = 7, POOL = 8, CELLS = 9;
const markSheet = low => sheet(CELLS, low ? 64 : 128, (x, y, c) => {
  const r = Math.hypot(x, y), a = Math.atan2(y, x), n = lumps(x, y, c), fine = grain(x * 24 + c * 3, y * 24);
  if (c === HOLE) { // the bore, a broken ring where the face came away, hair cracks and dust
    const q = r + (n - 0.5) * 0.55, k = a / 6.283 * 7 + 7 + grain(r * 6, 3) * 0.9, hair = step(0.05, 0.012, Math.abs(k - Math.round(k)) * r) * step(0.95, 0.4, r);
    if (q < 0.2) return [0.02 + fine * 0.04, 1];
    if (q < 0.46) return [0.5 + (fine - 0.5) * 0.5 - y * 0.55 * (q - 0.2) * 3, 0.97];
    return hair > 0.3 ? [0.1, hair] : [0.6 + (n - 0.5) * 0.9, step(0.95, 0.46, q) * (n > 0.46 ? 0.6 : 0.15)];
  }
  if (c === DENT) { // a pushed in pock, its lip catching the light, paint scraped off round it
    const q = r + (n - 0.5) * 0.14, k = a / 6.283 * 13 + 13, ray = step(0.06, 0.02, Math.abs(k - Math.round(k)) * r) * step(0.95, 0.4, r + grain(Math.round(k) * 3, 1) * 0.4);
    if (q < 0.2) return [0.06 + Math.max(0, -y) * 0.5, 1];
    if (q < 0.42) return [0.62 - y * 1.4 + (fine - 0.5) * 0.3, 1];
    return ray > 0.2 ? [1, ray * 0.8] : [0.3, step(0.75, 0.42, q) * 0.7];
  }
  if (c === SPLINTER) { // torn fibres along the grain
    const fibre = grain(x * 19, y * 2.4), q = Math.hypot(x * 2.3, y * 1.05) + (fibre - 0.5) * 1.2;
    return q < 0.34 ? [0.03 + fibre * 0.08, 1] : [0.35 + fibre * 0.75, step(1, 0.75, q) * (fibre > 0.34 ? 1 : 0.2)];
  }
  if (c === CRACK) { // spokes and rings
    const k = a / 6.283 * 11 + 11 + grain(r * 5, 3) * 0.7, spoke = Math.abs(k - Math.round(k)) * r * 0.57, ring = Math.min(Math.abs(r - 0.32 - grain(a * 3, 1) * 0.12), Math.abs(r - 0.62 - grain(a * 4, 7) * 0.16));
    return r < 0.09 ? [0.2, 0.9] : [0.55, Math.max(step(0.035, 0.012, spoke) * step(1, 0.7, r), step(0.03, 0.01, ring) * 0.7, step(0.3, 0, r) * 0.35)];
  }
  if (c === SCORCH) { const q = r + (n - 0.5) * 0.9 - grain(a * 6, 2) * 0.18, k = a / 6.283 * 17 + 17; return [0.15 + n * 0.7 + (fine - 0.5) * 0.4, Math.max(step(1, 0.2, q) * 0.93, step(0.16, 0.04, Math.abs(k - Math.round(k))) * step(1, 0.45, r + grain(Math.round(k), 5) * 0.4) * 0.7) * step(1, 0.9, r)]; }
  if (c === BLOOD) { // a wet middle, fingers thrown out and drops beyond
    const q = r + (grain(a * 4 + 9, 5) - 0.5) * 0.55 + (n - 0.5) * 0.45, drop = grain(x * 9 + 40, y * 9 + 40) > 0.76 && r < 0.96 && r > 0.45;
    return [0.34 + n * 0.3 + (q > 0.48 && q < 0.6 ? -0.1 : 0), Math.max(step(0.7, 0.6, q), drop ? 0.95 : 0) * step(1, 0.92, r)];
  }
  if (c === SPATTER) { // flung drops, drawn out from the middle
    const k = a / 6.283 * 21 + 21, i = Math.round(k), d = 0.2 + hash(i, 3) * 0.6, len = 0.05 + hash(i, 7) * 0.2, e = Math.hypot(Math.abs(k - i) * r * 3.4, (r - d) / len * 0.14);
    return [0.36 + n * 0.3, Math.max(step(0.13, 0.08, e), step(0.26, 0.18, r + (n - 0.5) * 0.3), grain(x * 13, y * 13) > 0.82 && r < 0.85 ? 0.9 : 0)];
  }
  if (c === POOL) { // smooth edged, darker and thicker to the middle, a wet glint
    const q = r + (grain(x * 2.2 + 3, y * 2.2) - 0.5) * 0.55, glint = step(0.22, 0.05, Math.hypot(x + 0.22, (y - 0.25) * 2)) * grain(x * 9, y * 9);
    return [0.38 + step(0.2, 0.75, q) * 0.14 + glint * 0.5, step(0.82, 0.74, q) * 0.96];
  }
  const q = r + (n - 0.5) * 0.8, clod = grain(x * 9 + 5, y * 9); return q < 0.35 ? [0.14 + fine * 0.2, 0.95] : [0.55 + n * 0.5 + (clod - 0.5) * 0.6, step(1, 0.45, q) * step(1, 0.9, r)];
});

// every puff, flame and wisp is one of these squares, turned to the eye and drawn in one go: colour times alpha, plus light when add is 1
const PUFF_VERT = `attribute vec3 iPos; attribute vec4 iA, iCol; attribute float iFloor;
varying vec2 vUv; varying vec4 vCol; varying float vA, vY, vFloor, vSize, vNear;
#include <fog_pars_vertex>
void main() {
  vec2 o = position.xy * iA.x; float c = cos(iA.y), s = sin(iA.y); o = vec2(c * o.x - s * o.y, s * o.x + c * o.y);
  vec4 mvPosition = viewMatrix * vec4(iPos, 1.0); mvPosition.xy += o;
  gl_Position = projectionMatrix * mvPosition;
  vUv = vec2((position.x * 0.5 + 0.5 + iA.w) / 8.0, position.y * 0.5 + 0.5);
  vCol = iCol; vA = iA.z; vFloor = iFloor; vSize = iA.x; vY = iPos.y + dot(o, viewMatrix[1].xy); vNear = -mvPosition.z;
  #include <fog_vertex>
}`;
const PUFF_FRAG = `uniform sampler2D map;
varying vec2 vUv; varying vec4 vCol; varying float vA, vY, vFloor, vSize, vNear;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(map, vUv);
  float a = t.a * vA * smoothstep(vFloor - 0.05, vFloor + vSize * 0.45 + 0.01, vY) * smoothstep(0.15, 0.9, vNear);
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol.rgb * mix(t.r * 1.25, 1.0, vCol.a * 0.6), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vCol.a));
}`;
const MARK_VERT = `attribute float cell; varying vec2 vUv; varying vec3 vCol;
#include <fog_pars_vertex>
void main() {
  vUv = vec2((uv.x + cell) / 9.0, uv.y); vCol = instanceColor;
  vec4 mvPosition = viewMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const MARK_FRAG = `uniform sampler2D map; varying vec2 vUv; varying vec3 vCol;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(map, vUv);
  if (t.a < 0.02) discard;
  gl_FragColor = vec4(vCol * t.r * 2.0, t.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
// what each thing throws when hit: dust, chips, mark picture, mark colour and size
const STUFF = {
  plaster: [0xcfc6b4, 0x938a7a, HOLE, 0x6a6458, 0.09], brick: [0xb8765c, 0x8a4234, HOLE, 0x5a2f24, 0.09], concrete: [0xa8a49a, 0x6f6b64, HOLE, 0x55524c, 0.085],
  tiles: [0x9a6a58, 0x6e382c, HOLE, 0x3a201a, 0.08], wood: [0xb09066, 0xa87a44, SPLINTER, 0x7a5530, 0.09], metal: [0, 0x777b80, DENT, 0x8a9096, 0.055],
};
// a box with its corners knocked about
function lumpGeo() {
  const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.55 + hash(x * 7 + z * 3 + 5, y * 11 + z * 5 + 9) * 0.7; p.setXYZ(i, x * k, y * k, z * k); }
  g.computeVertexNormals();
  return g;
}
const TAU = Math.PI * 2, rand = (a = 1) => (Math.random() - 0.5) * a;

export function makeFx(scene, { low = false } = {}) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new V(), sc = new V(), c = new THREE.Color(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const up = new V(0, 0, 1), sky = new V(0, 1, 0), nrm = new V(), at2 = new V(), dirV = new V(), eject = new V();
  const fog = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
  const many = (n, f) => Array.from({ length: n }, f);

  // flying pieces in one mesh each: nothing is made while the game runs, the oldest is used again
  function pieces(n, geo, mat, stretch = 0) { // stretch: they point where they fly, and draw out with speed
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n; i++) { mesh.setMatrixAt(i, zero); mesh.setColorAt(i, c.set(0xffffff)); }
    scene.add(mesh);
    mesh.count = 0; // only as many as have been used since all were last gone are drawn
    let next = 0;
    const list = many(n, () => ({ on: false, rest: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wz: 0, sx: 0, sy: 0, sz: 0, t: 0, life: 1, g: 9.8, floor: 0 }));
    const put = (i, p, k) => {
      s.set(p.x, p.y, p.z);
      const v = stretch && !p.rest ? Math.hypot(p.vx, p.vy, p.vz) : 0;
      if (v > 0.01) return mesh.setMatrixAt(i, m.compose(s, q.setFromUnitVectors(up, dirV.set(p.vx / v, p.vy / v, p.vz / v)), sc.set(p.sx * k, p.sy * k, p.sz * (1 + v * stretch) * k)));
      const flat = stretch > 0; // a drop that has landed is a splash
      mesh.setMatrixAt(i, m.compose(s, q.setFromEuler(e.set(flat ? 0 : p.rx, p.ry, flat ? 0 : p.rz)), sc.set(p.sx * (flat ? 2 : 1) * k, p.sy * (flat ? 0.25 : 1) * k, p.sz * (flat ? 1.6 : 1) * k)));
    };
    return {
      mesh,
      add(x, y, z, color, sx, sy, sz, life, floor, g = 9.8) {
        const i = next++ % n, p = list[i];
        mesh.count = Math.max(mesh.count, i + 1);
        p.on = true; p.rest = false; p.x = x; p.y = y; p.z = z; p.sx = sx; p.sy = sy; p.sz = sz; p.t = 0; p.life = life * (0.6 + Math.random() * 0.8); p.g = g; p.floor = floor;
        p.vx = p.vy = p.vz = 0; p.rx = Math.random() * TAU; p.ry = Math.random() * TAU; p.rz = Math.random() * TAU; p.wx = rand(14); p.wz = rand(14);
        put(i, p, 1); mesh.setColorAt(i, c.set(color).multiplyScalar(0.85 + Math.random() * 0.3)); mesh.instanceColor.needsUpdate = true; mesh.instanceMatrix.needsUpdate = true;
        return p;
      },
      clear() { next = mesh.count = 0; for (let i = 0; i < n; i++) { list[i].on = false; mesh.setMatrixAt(i, zero); } mesh.instanceMatrix.needsUpdate = true; },
      get live() { let k = 0; for (const p of list) if (p.on) k++; return k; },
      update(dt) {
        let moved = false, any = false;
        for (let i = 0; i < mesh.count; i++) {
          const p = list[i];
          if (!p.on) continue;
          any = true;
          if ((p.t += dt) > p.life) { p.on = false; mesh.setMatrixAt(i, zero); moved = true; continue; }
          const fade = Math.min(1, (p.life - p.t) / (p.life * 0.25));
          if (p.rest && fade >= 1) continue; // lying still costs nothing
          if (!p.rest) {
            p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.wx * dt; p.rz += p.wz * dt;
            if (p.y <= p.floor) { // one small bounce, then it lies flat
              p.y = p.floor + Math.min(p.sy, p.sz) * 0.5;
              if (p.vy < -3) { p.vy *= -0.25; p.vx *= 0.5; p.vz *= 0.5; p.wx *= 0.5; p.wz *= 0.5; } else { p.rest = true; p.rx = p.sy > p.sz ? -Math.PI / 2 : 0; p.rz = 0; }
            }
          }
          put(i, p, fade); moved = true;
        }
        if (moved) mesh.instanceMatrix.needsUpdate = true;
        if (!any) next = mesh.count = 0;
      },
    };
  }
  const bits = pieces(low ? 300 : 550, new THREE.TetrahedronGeometry(1, 0), new THREE.MeshBasicMaterial()); // chips and clods
  const streaks = pieces(low ? 200 : 400, new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ toneMapped: false }), 0.5); // sparks and drops of blood
  // spent cases: a tube with a rim, lying along z
  const caseGeo = new THREE.LatheGeometry([[0, -0.5], [0.56, -0.5], [0.56, -0.43], [0.45, -0.4], [0.5, -0.35], [0.5, 0.3], [0.38, 0.4], [0.38, 0.5], [0.28, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), low ? 6 : 10).rotateX(Math.PI / 2);
  const cases = pieces(low ? 60 : 150, caseGeo, new THREE.MeshPhongMaterial({ shininess: 90, specular: 0xfff0c0, emissive: 0x1a1206, side: THREE.DoubleSide }));
  const chunks = pieces(low ? 90 : 200, lumpGeo(), new THREE.MeshLambertMaterial({ flatShading: true })); // rubble and planks that stay a while
  const shardGeo = new THREE.BufferGeometry().setFromPoints([new V(-0.5, 0, 0), new V(0.5, 0, 0), new V(0.15, 1, 0)]);
  const glassMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false });
  const shards = pieces(low ? 100 : 240, shardGeo, glassMat);
  const TE = low ? 120 : 260, teeth = new THREE.InstancedMesh(shardGeo, Object.assign(glassMat.clone(), { opacity: 0.32 }), TE); // what is left standing in a frame
  let teNext = 0;
  teeth.frustumCulled = false;
  for (let i = 0; i < TE; i++) teeth.setMatrixAt(i, zero);
  scene.add(teeth);
  const floorUnder = (x, y, z) => fx.floorAt ? fx.floorAt(x, z, y) : y - 1.5;
  function burst(at, n, color, { dir = null, speed = 3, spread = 1, size = 0.03, life = 0.7, g = 9.8, floor, long = 1, into = bits } = {}) {
    floor ??= floorUnder(at.x + (dir?.x ?? 0) * 0.4, at.y + 0.1, at.z + (dir?.z ?? 0) * 0.4); // where they will come down
    for (let k = 0; k < n; k++) {
      dirV.set(rand(), rand(), rand()).normalize().multiplyScalar(spread);
      if (dir) dirV.add(dir);
      dirV.normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      const z = size * (0.6 + Math.random() * 0.8), thin = long > 1 ? 0.45 : 1;
      const p = into.add(at.x, at.y, at.z, color, z * thin, z * thin, z * long, life, floor, g);
      p.vx = dirV.x; p.vy = dirV.y; p.vz = dirV.z;
    }
  }
  // a thrown piece comes down somewhere else than where it starts
  const land = (p, y) => p.floor = floorUnder(p.x + p.vx * 0.4, y, p.z + p.vz * 0.4);
  // rubble thrown out: stuff lands and lies there
  function rubble(x, y, z, n, color, { size = 0.09, speed = 3, out = null, plank = false, life = 22, spread = 0.6 } = {}) {
    for (let k = 0; k < n; k++) {
      const px = x + rand(spread), py = y + rand(spread), pz = z + rand(spread), w = size * (0.5 + Math.random());
      const p = chunks.add(px, py, pz, color, plank ? w * 0.6 : w * (0.8 + Math.random() * 0.8), plank ? w * 0.35 : w * 0.4, plank ? w * (3 + Math.random() * 4) : w, life, 0);
      p.vx = rand(speed) + (out?.x ?? 0); p.vy = Math.random() * speed * 0.8 + (out?.y ?? 0); p.vz = rand(speed) + (out?.z ?? 0);
      land(p, y);
    }
  }

  // ---------- water: drops, rings on the surface, bubbles below ----------
  const bubbles = pieces(low ? 70 : 160, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }));
  const ringGeo = new THREE.RingGeometry(0.82, 1, 20).rotateX(-Math.PI / 2);
  const rings = many(low ? 14 : 28, () => { const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xe4f2f4, transparent: true, depthWrite: false })); r.visible = false; scene.add(r); return r; });
  let ringNext = 0;
  function ripple(x, z, size, a = 0.45, life = 1.4) {
    const r = rings[ringNext++ % rings.length];
    Object.assign(r.userData, { t: 0, life, size, a }); r.position.set(x, 0, z); r.visible = true; r.material.opacity = 0;
  }
  function bubble(x, y, z, n, spread = 0.15) {
    for (let k = 0; k < n; k++) {
      const by = y + rand(spread), size = 0.008 + Math.random() * 0.022, p = bubbles.add(x + rand(spread), by, z + rand(spread), 0xcfeaf2, size, size, size, 1, -99, 0);
      p.vy = 0.45 + Math.random() * 0.6; p.vx = rand(0.2); p.vz = rand(0.2); p.life = Math.max(0.1, Math.min(1.8, -by / p.vy)); // they end at the top
    }
  }
  function spray(x, z, n, speed, size) {
    const y = waveAt(x, z);
    burst(s.set(x, y + 0.05, z), n, 0xdcecef, { dir: sky, speed, spread: 0.75, size, life: 0.7, floor: y - 0.1, into: streaks });
  }
  function tickWater(dt) {
    bubbles.update(dt);
    for (const r of rings) {
      if (!r.visible) continue;
      const u = r.userData, k = (u.t += dt) / u.life;
      if (k >= 1) { r.visible = false; continue; }
      r.position.y = waveAt(r.position.x, r.position.z) + 0.03;
      r.scale.setScalar(u.size * (0.25 + 0.75 * Math.sqrt(k))); r.material.opacity = u.a * Math.min(1, k * 8) * (1 - k);
    }
  }

  // ---------- puffs ----------
  const PN = low ? 260 : 600, CLOUDS = 10, CK = low ? 22 : 40, ALL = PN + CLOUDS * CK;
  const one = () => ({ d: -1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 0, size: 1, grow: 0, r: 0, g: 0, b: 0, a: 0, add: 0, rot: 0, spin: 0, drag: 1, lift: 0, floor: -1e5, frame: 0, fire: false, seen: 0, sa: 0, ss: 0, ox: 0, oy: 0, oz: 0 });
  const parts = many(PN, one), puffsIn = many(CLOUDS * CK, one), order = parts.concat(puffsIn);
  let pNext = 0;
  for (let i = 0; i < puffsIn.length; i++) { // where each puff of a smoke cloud sits in it, and keeps sitting
    const p = puffsIn[i], k = i % CK, y = 1 - 2 * (k + 0.5) / CK, h = Math.sqrt(1 - y * y), a = k * 2.39996, r = k % 5 === 0 ? 0.15 : 0.62;
    p.ox = Math.cos(a) * h * r; p.oy = y * r; p.oz = Math.sin(a) * h * r; p.frame = k % 4; p.rot = Math.random() * TAU; p.spin = rand(0.5); p.r = 0.8 + Math.random() * 0.35;
  }
  const geo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
  geo.index = quad.index; geo.setAttribute('position', quad.attributes.position);
  const attr = (name, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(ALL * k), k).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  const iPos = attr('iPos', 3), iA = attr('iA', 4), iCol = attr('iCol', 4), iFloor = attr('iFloor', 1);
  geo.instanceCount = 0;
  const smokes = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { ...fog(), map: { value: puffSheet(low) } }, vertexShader: PUFF_VERT, fragmentShader: PUFF_FRAG, fog: true, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  smokes.frustumCulled = false; smokes.renderOrder = 5; scene.add(smokes);
  function puff(x, y, z, color, size, grow, life, a, { vx = 0, vy = 0, vz = 0, drag = 1, lift = 0, add = 0, delay = 0, fire = false, flame = false, floor = -1e5 } = {}) {
    const p = parts[pNext++ % PN];
    c.set(color);
    p.x = x; p.y = y; p.z = z; p.r = c.r; p.g = c.g; p.b = c.b; p.size = size; p.grow = grow; p.life = life; p.a = a; p.t = -delay;
    p.vx = vx; p.vy = vy; p.vz = vz; p.drag = drag; p.lift = lift; p.add = add; p.fire = fire; p.floor = floor;
    p.rot = flame ? rand(0.5) : Math.random() * TAU; p.spin = rand(flame ? 0.3 : 0.8); p.frame = (Math.random() * 4 | 0) + (flame ? 4 : 0);
  }
  const HOT = [new THREE.Color(0xfff0c0).multiplyScalar(3), new THREE.Color(0xff7a18).multiplyScalar(2), new THREE.Color(0x6a1c04), new THREE.Color(0x2a2623)];
  let drawn = 0;
  function drawPuffs(dt) {
    const eye = fx.ears;
    for (const p of parts) {
      p.d = -1;
      if (p.t >= p.life) continue;
      p.t += dt;
      if (p.t < 0 || p.t >= p.life) continue;
      const slow = Math.exp(-dt * p.drag), k = p.t / p.life;
      p.vx *= slow; p.vz *= slow; p.vy = p.vy * slow + p.lift * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      p.ss = p.size * (1 + p.grow * Math.sqrt(k));
      p.sa = p.a * Math.min(1, p.t * (p.fire ? 40 : 7)) * (1 - k * k);
      p.d = (p.x - eye.x) ** 2 + (p.y - eye.y) ** 2 + (p.z - eye.z) ** 2;
    }
    const list = fx.clouds;
    for (let j = 0; j < CLOUDS; j++) {
      const cl = list?.[j], on = cl && cl.r > 0.4;
      for (let k = 0; k < CK; k++) {
        const p = puffsIn[j * CK + k];
        if (!on) { p.d = -1; continue; }
        // the cloud that is drawn is the ball the bots cannot see through
        const t = fx.time * 0.25 + k, r = cl.r;
        p.x = cl.x + (p.ox + Math.sin(t) * 0.04) * r; p.y = Math.max(cl.y - 1.1, cl.y + (p.oy + Math.sin(t * 1.3) * 0.04) * r); p.z = cl.z + (p.oz + Math.cos(t) * 0.04) * r;
        p.rot += p.spin * dt; p.ss = r * (low ? 0.62 : 0.52); p.sa = 0.93 * Math.min(1, r / 2) * (cl.a ?? 1) ** 2.2; p.floor = cl.y - 1.5;
        p.d = (p.x - eye.x) ** 2 + (p.y - eye.y) ** 2 + (p.z - eye.z) ** 2;
      }
    }
    order.sort(farFirst);
    let n = 0;
    const P = iPos.array, A = iA.array, C = iCol.array, F = iFloor.array;
    for (; n < ALL && order[n].d >= 0; n++) {
      const p = order[n];
      P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z;
      A[n * 4] = p.ss; A[n * 4 + 1] = p.rot; A[n * 4 + 2] = p.sa; A[n * 4 + 3] = p.frame; F[n] = p.floor;
      let r = p.r, g = p.g, b = p.b, add = p.add;
      if (p.oy || p.ox) { g = r * 0.99; b = r * 0.95; r *= 0.66; g *= 0.66; b *= 0.66; add = 0; } // cloud puffs: pale grey
      else if (p.fire) { // white, orange, dull red, then soot
        const k = p.t / p.life * 3, i = Math.min(2, k | 0), u = Math.min(1, k - i), a = HOT[i], z = HOT[i + 1];
        r = a.r + (z.r - a.r) * u; g = a.g + (z.g - a.g) * u; b = a.b + (z.b - a.b) * u; add = p.add * clamp(1.6 - k * 0.7, 0, 1);
      }
      C[n * 4] = r; C[n * 4 + 1] = g; C[n * 4 + 2] = b; C[n * 4 + 3] = add;
    }
    geo.instanceCount = drawn = n;
    if (n) for (const a of [iPos, iA, iCol, iFloor]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
  const farFirst = (a, b) => b.d - a.d;

  // bullet trails: short bright streaks that fly at bullet speed
  const TR = 96, trails = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, depthWrite: false }), TR), tr = [];
  trails.frustumCulled = false;
  let trNext = 0;
  for (let i = 0; i < TR; i++) { trails.setMatrixAt(i, zero); trails.setColorAt(i, c.set(0xffe0a0)); tr.push({ a: new V(), b: new V(), t: 0, len: 0, w: 0, on: false }); }
  // muzzle flashes: two crossed jets along the barrel and a star across it, glowing
  const flashTex = flashSheet(), leaf = (cell, w, h, turn) => { const g = new THREE.PlaneGeometry(w, h), t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setX(i, (t.getX(i) + cell) / 2); return turn(g); };
  const leaves = [leaf(0, 0.17, 0.46, g => g.translate(0, 0.23, 0).rotateX(Math.PI / 2)), leaf(0, 0.17, 0.46, g => g.translate(0, 0.23, 0).rotateX(Math.PI / 2).rotateZ(Math.PI / 2)), leaf(1, 0.27, 0.27, g => g.translate(0, 0, 0.05))];
  const flashGeo = new THREE.BufferGeometry();
  for (const a of ['position', 'uv']) flashGeo.setAttribute(a, new THREE.Float32BufferAttribute(leaves.flatMap(g => [...g.toNonIndexed().attributes[a].array]), a === 'uv' ? 2 : 3));
  const flashMat = new THREE.MeshBasicMaterial({ map: flashTex, color: 0xffb448, side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const flashes = many(12, () => { const f = new THREE.Mesh(flashGeo, flashMat); f.visible = false; f.userData.t = 0; scene.add(f); return f; });
  let fNext = 0;
  const light = new THREE.PointLight(0xffb050, 0, 9, 2); scene.add(light);
  // marks on the ground and walls: holes, cracks, scorch and blood
  const MK = low ? 200 : 360, markGeo = new THREE.PlaneGeometry(2, 2), cells = new THREE.InstancedBufferAttribute(new Float32Array(MK), 1);
  markGeo.setAttribute('cell', cells);
  const marks = new THREE.InstancedMesh(markGeo, new THREE.ShaderMaterial({ uniforms: { ...fog(), map: { value: markSheet(low) } }, vertexShader: MARK_VERT, fragmentShader: MARK_FRAG, fog: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), MK);
  const mk = many(MK, () => ({ on: false, p: new V(), q: new THREE.Quaternion(), size: 0, grow: 0, t: 0, box: null }));
  marks.frustumCulled = false;
  let mNext = 0;
  for (let i = 0; i < MK; i++) { marks.setMatrixAt(i, zero); marks.setColorAt(i, c.set(0)); }
  scene.add(trails, marks);
  // box: the wall or pane the mark is on. It goes when that does
  function mark(at, n, color, size, cell, grow = 0, box = null) {
    const i = mNext++ % MK, k = mk[i];
    k.on = true; k.p.copy(at).addScaledVector(n, 0.012 + Math.random() * 0.008); k.q.setFromUnitVectors(up, n).multiply(q.setFromAxisAngle(up, cell === SPLINTER ? rand(0.5) : Math.random() * TAU));
    k.size = size; k.grow = grow; k.t = 0; k.box = box;
    marks.setColorAt(i, c.set(color)); marks.instanceColor.needsUpdate = true; cells.array[i] = cell; cells.needsUpdate = true;
    marks.setMatrixAt(i, m.compose(k.p, k.q, sc.setScalar(size * (grow ? 0.3 : 1)))); marks.instanceMatrix.needsUpdate = true;
  }
  // the face of a box that a point lies on, and how far it is from the edge of that face
  function face(p, b) {
    let best = 1e9, axis = 0, sign = 1;
    for (let a = 0; a < 3; a++) {
      const v = a ? a > 1 ? p.z : p.y : p.x;
      if (Math.abs(v - b[a]) < best) { best = Math.abs(v - b[a]); axis = a; sign = -1; }
      if (Math.abs(v - b[a + 3]) < best) { best = Math.abs(v - b[a + 3]); axis = a; sign = 1; }
    }
    nrm.set(0, 0, 0).setComponent(axis, sign);
    let room = 1e9;
    for (let a = 0; a < 3; a++) if (a !== axis) { const v = a ? a > 1 ? p.z : p.y : p.x; room = Math.min(room, v - b[a], b[a + 3] - v); }
    return Math.max(0, room);
  }
  const CASES = { short: [0xc8a24a, 0.014, 0.026], long: [0xc8a24a, 0.015, 0.052], big: [0xd4ac50, 0.026, 0.09], hull: [0xb0291d, 0.026, 0.07] }; // colour, across, long
  // a pane breaks: a jagged edge stays in the frame, the rest flies, falls and lies there
  function shatter(b, out) {
    const low_ = b.low ?? b[1], high = b.high ?? b[4], along = b[3] - b[0] > b[5] - b[2], a0 = along ? b[0] : b[2], w = (along ? b[3] : b[5]) - a0, h = high - low_, mid = along ? (b[2] + b[5]) / 2 : (b[0] + b[3]) / 2;
    const X = a => along ? a : mid, Z = a => along ? mid : a, yaw = along ? 0 : -Math.PI / 2, n = low ? 3 : 5;
    for (let side = 0; side < 4; side++) for (let k = 0; k < n; k++) {
      const u = (k + 0.2 + Math.random() * 0.6) / n, flat = side < 2, span = flat ? w : h, a = a0 + (flat ? u * w : side === 2 ? 0 : w), y = flat ? (side ? high : low_) : low_ + u * h;
      teeth.setMatrixAt(teNext++ % TE, m.compose(s.set(X(a), y, Z(a)), q.setFromEuler(e.set(0, yaw, [0, Math.PI, -Math.PI / 2, Math.PI / 2][side] + rand(0.5))), sc.set(span / n * (0.5 + Math.random()) * (Math.random() < 0.5 ? -1 : 1), 0.02 + Math.random() ** 3 * 0.3, 1)));
    }
    teeth.instanceMatrix.needsUpdate = true;
    for (let k = 0, N = low ? 10 : 24; k < N; k++) {
      const a = a0 + Math.random() * w, y = low_ + Math.random() * h, size = 0.05 + Math.random() * 0.13;
      const p = shards.add(X(a), y, Z(a), 0xcfe6ee, size * (0.6 + Math.random()), size, 0.01, 24, 0);
      p.vx = rand(1.2) + (out?.x ?? 0) * (0.3 + Math.random()); p.vy = rand(1) + (out?.y ?? 0); p.vz = rand(1.2) + (out?.z ?? 0) * (0.3 + Math.random());
      land(p, low_);
    }
    at2.set(X(a0 + w / 2), low_ + h / 2, Z(a0 + w / 2));
    burst(at2, low ? 10 : 22, 0xeaf6fa, { dir: out, speed: 3, spread: 1, size: 0.014, life: 0.6 });
    fx.play('glass', at2, 0.9, { far: 14 });
  }

  const fx = {
    ears: new V(), right: new V(1, 0, 0), sound: null, blood: true, indoor: false,
    floorAt: null, clouds: null, time: 0, // the floor under a point; the smoke grenade clouds to draw
    get drawn() { return drawn; }, get rubble() { return { bits: bits.live + streaks.live, chunks: chunks.live, shards: shards.live, cases: cases.live }; },
    tracer(a, b, color = 0xffe0a0, w = 0.012) { const i = trNext++ % TR, t = tr[i]; t.a.copy(a); t.b.copy(b); t.len = a.distanceTo(b); t.t = 0; t.w = w; t.on = true; trails.setColorAt(i, c.set(color)); trails.instanceColor.needsUpdate = true; },
    firing: () => flashes.filter(f => f.visible).map(f => f.position), // for the night goggles' bloom
    flash(at, quat, near, size = 1) {
      const f = flashes[fNext++ % flashes.length];
      f.position.copy(at); f.quaternion.copy(quat).multiply(q.setFromEuler(e.set(0, 0, Math.random() * TAU))); const k = size * (0.75 + Math.random() * 0.55); f.scale.set(k, k, k * (0.8 + Math.random() * 0.5)); f.visible = true; f.userData.t = 0.045;
      puff(at.x, at.y, at.z, 0xffa040, 0.11 * size, 0.6, 0.06, 0.5, { add: 1 });
      if (near) { light.position.copy(at); light.distance = 9; light.intensity = 6 * size; }
    },
    shell(at, quat, type) {
      const clip = type === 'clip', k = CASES[type];
      if (!k && !clip) return;
      eject.set(-1, clip ? 1.8 : 0.6 + rand(0.4), -0.2 + rand(0.3)).applyQuaternion(quat).normalize();
      if (clip) return burst(at, 1, 0x8a8d90, { dir: eject, speed: 3.5, spread: 0.3, size: 0.02, life: 1.4, long: 2.2 });
      const p = cases.add(at.x, at.y, at.z, k[0], k[1], k[1], k[2], 4, floorUnder(at.x + eject.x, at.y, at.z + eject.z)), v = 2 + Math.random();
      p.vx = eject.x * v; p.vy = eject.y * v; p.vz = eject.z * v;
    },
    gunSmoke(at, quat, n = 1) { // a thin wisp at the muzzle
      const f = at2.set(0, 0, 1).applyQuaternion(quat);
      for (let k = 0; k < Math.min(3, n); k++) {
        const d = 0.08 + k * 0.12, v = 1.5 - k * 0.3;
        puff(at.x + f.x * d, at.y + f.y * d, at.z + f.z * d, 0xb9b6ae, 0.035 + n * 0.008, 5, 0.35 + n * 0.12, 0.34, { vx: f.x * v, vy: f.y * v, vz: f.z * v, drag: 5, lift: 0.5 });
      }
    },
    // a bullet in something. n faces out; for a wall, mat and box say what and which
    impact(at, n, what, mat, box) {
      if (what === 'ground') {
        burst(at, 9, 0x6e5c42, { dir: n, speed: 3, spread: 0.6, size: 0.028, life: 0.7, floor: at.y - 0.05 });
        for (let k = 0; k < 3; k++) puff(at.x + rand(0.08), at.y + 0.06, at.z + rand(0.08), k ? 0x9a8a6c : 0x6e5f46, 0.07 + k * 0.02, 2.8, 0.45 + k * 0.35, 0.65, { vx: rand(0.5), vy: 2.6 - k * 0.8, vz: rand(0.5), drag: 4, floor: at.y - 0.02 });
        mark(at, n, 0x57492f, 0.09, CRATER);
        return;
      }
      if (what === 'tree') { mat = 'wood'; box = null; }
      const [dust, chip, cell, dark, size] = STUFF[mat] ?? STUFF.concrete;
      let room = 1;
      if (box) { room = face(at, box); n = nrm; }
      const out = at2.copy(at).addScaledVector(n, 0.04);
      if (mat === 'metal') {
        burst(out, 14, 0xffc860, { dir: n, speed: 6, spread: 0.8, size: 0.007, life: 0.32, g: 8, long: 3, into: streaks });
        burst(out, 3, 0xfff6d8, { dir: n, speed: 9, spread: 0.5, size: 0.006, life: 0.16, g: 8, long: 5, into: streaks });
        puff(out.x, out.y, out.z, 0xffd890, 0.14, 0.6, 0.07, 1, { add: 1 });
        puff(out.x, out.y, out.z, 0x8c8a86, 0.05, 3, 0.6, 0.35, { vx: n.x, vy: n.y + 0.3, vz: n.z, drag: 4 });
      } else {
        const wood = mat === 'wood';
        burst(out, wood ? 8 : 7, chip, { dir: n, speed: 2.4, spread: 0.7, size: wood ? 0.016 : 0.022, life: 0.9, long: wood ? 4.5 : 1 });
        for (const [v, sz, life, a] of [[3.4, 0.045, 0.3, 0.8], [1.3, 0.1, 1.1, 0.55], [0.5, 0.13, 1.6, 0.3]]) puff(out.x, out.y, out.z, dust, sz, 2.8, life * (0.8 + Math.random() * 0.4), a, { vx: n.x * v + rand(0.3), vy: n.y * v + 0.2, vz: n.z * v + rand(0.3), drag: 4, lift: -0.25 });
        if (mat === 'concrete' || mat === 'brick') { burst(out, 3, 0xffd890, { dir: n, speed: 5, spread: 0.7, size: 0.005, life: 0.18, g: 8, long: 4, into: streaks }); puff(out.x, out.y, out.z, 0xffe0b0, 0.06, 0.5, 0.05, 0.8, { add: 1 }); }
        if (mat === 'brick' || mat === 'concrete' || mat === 'plaster') if (Math.random() < 0.35) rubble(at.x + n.x * 0.1, at.y, at.z + n.z * 0.1, 1, chip, { size: 0.035, speed: 1.4, life: 12, spread: 0 });
      }
      if (what !== 'tree') mark(at, n, dark, Math.min(size * (0.8 + Math.random() * 0.45), Math.max(0.035, room + 0.02)), cell, 0, box);
    },
    // a helmet or plate giving way: dark bits and a spray of sparks
    armorBreak(at, dir) {
      burst(at, low ? 8 : 16, 0x4a4e46, { dir, speed: 3.2, spread: 0.9, size: 0.024, life: 0.9 });
      burst(at, low ? 5 : 12, 0xffd890, { dir, speed: 6, spread: 1, size: 0.006, life: 0.25, g: 8, long: 4, into: streaks });
    },
    // what a blast does to a wall it reaches: soot, pits and dust. size 1 is a grenade close by
    scar(at, box, size) {
      const room = face(at, box), n = nrm, mat = box[6], [dust, chip, cell, dark] = STUFF[mat] ?? STUFF.concrete;
      mark(at, n, 0x1c1814, Math.max(0.45 * Math.min(1, size + 0.3), Math.min(1.3 * size, room + 0.2)), SCORCH, 0, box);
      for (let k = 0; k < (low ? 3 : 6) * size; k++) { // pits thrown round it
        s.copy(at); s.x += rand(1.4) * (1 - Math.abs(n.x)); s.y += rand(1.2) * (1 - Math.abs(n.y)); s.z += rand(1.4) * (1 - Math.abs(n.z));
        if (s.x >= box[0] && s.x <= box[3] && s.y >= box[1] && s.y <= box[4] && s.z >= box[2] && s.z <= box[5]) mark(s, n, dark, 0.05 + Math.random() * 0.08, cell, 0, box);
      }
      if (mat !== 'metal') {
        rubble(at.x + n.x * 0.2, at.y, at.z + n.z * 0.2, Math.round((low ? 4 : 9) * size), chip, { size: 0.07, speed: 2.5, out: dirV.set(n.x * 2, 0.5, n.z * 2), plank: mat === 'wood' });
        for (let k = 0; k < 3; k++) puff(at.x + n.x * 0.3 + rand(0.6), at.y + rand(0.6), at.z + n.z * 0.3 + rand(0.6), dust, 0.35, 2.5, 2 + Math.random(), 0.55, { vx: n.x * 2, vy: rand(0.6), vz: n.z * 2, drag: 2.5, lift: -0.15 });
      }
    },
    // something gave way (from the world): a pane, a door, a crate, a fence. dir pushes the pieces
    broke(what, dir) {
      const b = what.box;
      if (!b) return;
      const low_ = b.low ?? b[1], high = b.high ?? b[4], x = (b[0] + b[3]) / 2, z = (b[2] + b[5]) / 2, y = (low_ + high) / 2;
      if (what.crack) { // still standing, starred
        const along = b[3] - b[0] > b[5] - b[2], w = along ? b[3] - b[0] : b[5] - b[2], size = Math.min(w, high - low_) * 0.3;
        for (const k of [-1, 1]) {
          at2.set(x, y + rand(0.3), z); if (along) { at2.z += k * 0.02; at2.x += rand(w - size * 2); } else { at2.x += k * 0.02; at2.z += rand(w - size * 2); }
          mark(at2, dirV.set(along ? 0 : k, 0, along ? k : 0), 0xc4d8e0, size, CRACK, 0, b);
        }
        fx.play('glass', at2, 0.25, { far: 10, rate: 1.7 });
        return;
      }
      if (b[6] === 'glass') return shatter(b, dir);
      const wood = b[6] === 'wood', [dust, chip] = STUFF[b[6]] ?? STUFF.concrete, wx = b[3] - b[0], wz = b[5] - b[2];
      const n = Math.round(clamp((wx + wz) * (high - low_) * 5, 6, 22) * (low ? 0.5 : 1));
      for (let k = 0; k < n; k++) {
        const px = b[0] + Math.random() * wx, pz = b[2] + Math.random() * wz;
        rubble(px, low_ + Math.random() * (high - low_), pz, 1, chip, { size: 0.11, speed: 2.5, out: dir && dirV.copy(dir).multiplyScalar(0.6), plank: wood, spread: 0 });
      }
      for (let k = 0; k < (low ? 3 : 6); k++) puff(x + rand(wx), low_ + Math.random() * (high - low_), z + rand(wz), dust, 0.3, 2.5, 1.5 + Math.random(), 0.55, { vx: rand(1.5), vy: rand(0.8), vz: rand(1.5), drag: 2 });
      burst(at2.set(x, y, z), 10, chip, { speed: 3.5, size: 0.025, life: 1, long: wood ? 3.5 : 1 });
      fx.play('crunch', at2, 0.9, { far: 14 });
    },
    hurt(at, dir, floorY, big) { // blood when on, a grey puff when off
      if (!this.blood) { burst(at, 6, 0x9a9a92, { dir, speed: 1.5, spread: 0.8, size: 0.03, life: 0.4, g: 1 }); puff(at.x, at.y, at.z, 0xa8a8a0, 0.07, 2.5, 0.35, 0.4, { vx: dir.x, vy: dir.y, vz: dir.z, drag: 6 }); return; }
      const back = dir.clone().negate();
      burst(at, big ? 18 : 10, 0x7c0a0a, { dir, speed: big ? 3.8 : 2.8, spread: 0.55, size: 0.014, life: 0.8, floor: floorY, into: streaks });
      burst(at, 5, 0xa01212, { dir: back, speed: 1.4, spread: 0.6, size: 0.01, life: 0.5, floor: floorY, into: streaks });
      puff(at.x, at.y, at.z, 0x8c1010, 0.07, 2.6, 0.22, 0.75, { vx: dir.x * 1.5, vy: dir.y * 1.5, vz: dir.z * 1.5, drag: 7 });
      puff(at.x + dir.x * 0.15, at.y + dir.y * 0.15, at.z + dir.z * 0.15, 0x540808, big ? 0.15 : 0.1, 2.4, 0.5, 0.4, { vx: dir.x * 2, vy: dir.y * 2, vz: dir.z * 2, drag: 5, lift: -0.5 });
      if (big || Math.random() < 0.6) mark(s.set(at.x + dir.x * 0.7, floorY, at.z + dir.z * 0.7), sky, 0x5c0a0a, 0.18 + Math.random() * 0.16, Math.random() < 0.6 ? SPATTER : BLOOD, big ? 0 : 0.25);
    },
    drip(at, floorY) { if (!this.blood) return; burst(at, 1, 0x7a0c0c, { speed: 0.3, size: 0.011, life: 1, floor: floorY, into: streaks }); if (Math.random() < 0.3) mark(s.set(at.x, floorY, at.z), sky, 0x5c0a0a, 0.06 + Math.random() * 0.06, BLOOD); },
    pool(at) { if (this.blood) mark(at, sky, 0x500808, 0.45, POOL, 0.9); },
    blast(at, size = 1, floorY = at.y) { // size 1 is a grenade
      const near = at.y - floorY < 1.5, r = Math.sqrt(size), x = at.x, y = at.y, z = at.z, floor = near ? floorY : -1e5;
      puff(x, y + 0.3, z, 0xffe8b0, 2.6 * size, 0.5, 0.1, 1, { add: 1 }); // the flash
      for (let k = 0, n = low ? 7 : 14; k < n; k++) { // fire that rolls out and turns to soot
        const vx = rand(9 * r), vy = Math.random() * 5 * r, vz = rand(9 * r);
        puff(x + vx * 0.06, y + vy * 0.06, z + vz * 0.06, 0xffffff, (0.4 + Math.random() * 0.4) * size, 1.6, 0.4 + Math.random() * 0.45, 0.95, { vx, vy, vz, drag: 5, lift: 1.5, add: 0.9, fire: true, floor });
      }
      for (let k = 0, n = low ? 7 : 14; k < n; k++) // the dark cloud that goes up after
        puff(x + rand(1.6 * size), y + Math.random() * 1.2 * size, z + rand(1.6 * size), k % 3 ? 0x3c3732 : 0x6a6058, (0.6 + Math.random() * 0.5) * size, 2.2, 3 + Math.random() * 3, 0.75, { vx: rand(3 * size), vy: (0.8 + Math.random() * 2.2) * r, vz: rand(3 * size), drag: 1.2, lift: 0.15, delay: 0.12 + Math.random() * 0.2, floor });
      if (near) {
        for (let k = 0, n = low ? 8 : 16; k < n; k++) { // dust that runs out along the ground
          const a = k / n * TAU + rand(0.4), v = (6 + Math.random() * 4) * r;
          puff(x, floorY + 0.25, z, 0x9c8c70, 0.45 * size, 3, 1.6 + Math.random(), 0.6, { vx: Math.cos(a) * v, vy: 0.3, vz: Math.sin(a) * v, drag: 3.5, floor: floorY - 0.05 });
        }
        mark(s.set(x, floorY, z), sky, 0x15120e, 1.9 * size, SCORCH);
        mark(s.set(x, floorY, z), sky, 0x2c241a, 0.8 * size, CRATER);
        for (let k = 0; k < 5; k++) mark(s.set(x + rand(3.5 * size), floorY, z + rand(3.5 * size)), sky, 0x221d16, (0.15 + Math.random() * 0.25) * size, SCORCH);
        rubble(x, floorY + 0.3, z, Math.round((low ? 8 : 18) * size), 0x5a4a34, { size: 0.08 * r, speed: 7 * r, out: dirV.set(0, 2.5 * r, 0), life: 14 });
      }
      burst(at, Math.round((low ? 16 : 34) * size), 0x6b5a42, { dir: sky, speed: 12 * r, spread: 0.9, size: 0.06, life: 1.8, floor: floorY });
      burst(at, Math.round((low ? 14 : 32) * size), 0xffb050, { dir: sky, speed: 14, spread: 1.3, size: 0.02, life: 0.7, g: 7, floor: floorY, long: 3, into: streaks });
      for (let k = 0, n = low ? 3 : 7; k < n; k++) { // bits still burning, each with smoke behind it
        const vx = rand(10 * r), vy = 4 + Math.random() * 5, vz = rand(10 * r);
        for (let j = 1; j <= 4; j++) { const t = j * 0.09; puff(x + vx * t, y + vy * t - 4.9 * t * t, z + vz * t, 0x55504a, 0.09 * size * (1.4 - j * 0.2), 2.5, 1 + Math.random(), 0.55, { delay: t, drag: 1.5, floor }); }
      }
      light.position.copy(at); light.position.y += 1; light.distance = 40 * size; light.intensity = 60;
    },
    fireball(at, size = 1) { // fuel going up: a rolling ball of fire, then a black mushroom
      for (let k = 0, n = Math.round((low ? 14 : 34) * Math.min(1.4, size)); k < n; k++) {
        const vx = rand(14 * size), vy = 1 + Math.random() * 7 * size, vz = rand(14 * size);
        puff(at.x + vx * 0.1, at.y + 1 + vy * 0.1, at.z + vz * 0.1, 0xffffff, (1.7 + Math.random() * 1.7) * size, 1.4, 1.4 + Math.random() * 1.6, 0.9, { vx, vy, vz, drag: 2.2, lift: 2.5, add: 0.35, fire: true });
      }
      for (let k = 0, n = Math.round((low ? 10 : 26) * Math.min(1.4, size)); k < n; k++) puff(at.x + rand(5 * size), at.y + 5 * size + Math.random() * 4 * size, at.z + rand(5 * size), 0x1d1a17, (2 + Math.random() * 2) * size, 1.8, 6 + Math.random() * 5, 0.85, { vx: rand(3), vy: 3 + Math.random() * 5 * size, vz: rand(3), drag: 0.45, delay: 0.7 + Math.random() });
      light.position.copy(at); light.position.y += 4; light.distance = 90 * size; light.intensity = 140;
    },
    bang(at) {
      burst(at, 24, 0xffffff, { speed: 8, spread: 1, size: 0.02, life: 0.4, g: 2 });
      puff(at.x, at.y, at.z, 0xffffff, 1.8, 0.4, 0.12, 1, { add: 1 });
      for (let k = 0; k < 4; k++) puff(at.x + rand(0.4), at.y + rand(0.4), at.z + rand(0.4), 0xdedede, 0.4, 3, 2 + Math.random(), 0.5, { vx: rand(2), vy: 0.4, vz: rand(2), drag: 2.5 });
      light.position.copy(at); light.distance = 30; light.intensity = 50;
    },
    trail(at) { puff(at.x + rand(0.15), at.y, at.z + rand(0.15), 0xdedad2, 0.28, 2.4, 1.4, 0.55, { vy: 0.15 }); }, // behind a rocket
    // one puff of coloured smoke: flares, damaged machines
    smoke(at, color, size = 1.5) {
      for (let k = 0; k < 2; k++) puff(at.x + rand(size * 0.6), at.y + rand(size * 0.4), at.z + rand(size * 0.6), color, size * (0.55 + Math.random() * 0.25), 1.8, 5 + Math.random() * 3, 0.7, { vx: rand(1), vy: 0.3 + Math.random() * 0.5, vz: rand(1), drag: 0.8 });
    },
    fire(at) { // flames, a spark now and then, and soot over them
      for (let k = 0; k < 2; k++) puff(at.x + rand(0.6), at.y + 0.15 + rand(0.2), at.z + rand(0.6), 0xffffff, 0.34 + Math.random() * 0.36, 0.7, 0.4 + Math.random() * 0.4, 0.9, { vx: rand(0.4), vy: 1 + Math.random() * 1.4, vz: rand(0.4), add: 0.85, fire: true, flame: true });
      if (Math.random() < 0.4) burst(at, 1, 0xffb040, { dir: sky, speed: 2.5, spread: 0.6, size: 0.009, life: 1.2, g: -1, floor: at.y - 1, into: streaks });
      if (Math.random() < 0.4) puff(at.x + rand(0.5), at.y + 1.2, at.z + rand(0.5), 0x2e2a26, 0.55, 2.4, 3 + Math.random() * 2, 0.5, { vx: rand(0.8), vy: 1.6, vz: rand(0.8), drag: 0.5 });
    },
    clear() { // a new match: nothing left lying about
      for (const p of parts) p.t = p.life;
      for (const k of [bits, streaks, cases, chunks, shards, bubbles]) k.clear();
      for (const r of rings) r.visible = false;
      for (let i = 0; i < TE; i++) teeth.setMatrixAt(i, zero);
      for (let i = 0; i < MK; i++) { mk[i].on = false; marks.setMatrixAt(i, zero); }
      teeth.instanceMatrix.needsUpdate = marks.instanceMatrix.needsUpdate = true; geo.instanceCount = drawn = 0;
    },
    update(dt) {
      this.time += dt;
      tickWater(dt); bits.update(dt); streaks.update(dt); cases.update(dt); chunks.update(dt); shards.update(dt);
      drawPuffs(dt);
      for (let i = 0; i < TR; i++) {
        const t = tr[i];
        if (!t.on) continue;
        t.t += dt;
        const gone = t.t * 700, head = Math.min(t.len, gone), tail = Math.max(0, gone - 6); // the tail runs out past the end
        if (tail >= t.len) { t.on = false; trails.setMatrixAt(i, zero); trails.instanceMatrix.needsUpdate = true; continue; }
        const d = s.subVectors(t.b, t.a).normalize();
        trails.setMatrixAt(i, m.compose(sc.copy(t.a).addScaledVector(d, tail), q.setFromUnitVectors(up, d), at2.set(t.w, t.w, Math.max(0.01, head - tail))));
        trails.instanceMatrix.needsUpdate = true;
      }
      for (const f of flashes) if (f.visible && (f.userData.t -= dt) <= 0) f.visible = false;
      light.intensity = Math.max(0, light.intensity - dt * 160);
      for (let i = 0; i < MK; i++) {
        const k = mk[i];
        if (!k.on) continue;
        const gone = k.box && k.box[4] < -9e3; // its wall broke, or its door swung away
        if (!gone && !k.grow) continue;
        k.t += dt;
        const g = Math.min(1, k.t / ((k.grow || 1) * 4));
        if (gone) { k.on = false; marks.setMatrixAt(i, zero); }
        else { marks.setMatrixAt(i, m.compose(k.p, k.q, sc.setScalar(k.size * (0.3 + 0.7 * g)))); if (g >= 1) k.grow = 0; }
        marks.instanceMatrix.needsUpdate = true;
      }
    },
    // ---------- damaged vehicles ----------
    engineSmoke(at, stage, size = 1) { // 1 light smoke, 2 heavy and dark, 3 fire, 4 a wreck smouldering; gives the wait for the next puff
      const drift = k => rand(size * k);
      if (stage === 3) {
        for (let k = 0; k < 2; k++) puff(at.x + drift(0.8), at.y + 0.2 * size, at.z + drift(0.8), 0xffffff, 0.42 * size, 0.7, 0.5, 0.95, { vy: 2.2, vx: rand(0.5), vz: rand(0.5), add: 0.85, fire: true, flame: true });
        if (Math.random() < 0.3) burst(at, 1, 0xffb040, { dir: sky, speed: 3, spread: 0.7, size: 0.011 * Math.min(2, size), life: 1, g: -1, floor: at.y - 2, into: streaks });
        if (Math.random() < 0.45) puff(at.x + drift(0.6), at.y + size, at.z + drift(0.6), 0x1c1a18, 0.6 * size, 2.4, 3.4, 0.75, { vy: 2, vx: rand(0.8), vz: rand(0.8), drag: 0.5 });
        return 0.08;
      }
      const light = stage === 1;
      puff(at.x + drift(0.3), at.y, at.z + drift(0.3), light ? 0xbab7b0 : 0x262320, (light ? 0.22 : 0.45) * size, light ? 2.2 : 2.6, light ? 2 : 3.6, light ? 0.45 : 0.82, { vy: light ? 1.1 : 1.5, vx: rand(0.5), vz: rand(0.5), drag: 0.5 });
      return light ? 0.24 : stage === 2 ? 0.14 : 0.45;
    },
    shards(at) { burst(at, 26, 0xcfe4ee, { speed: 4, spread: 1, size: 0.035, life: 1.1, floor: at.y - 1.8 }); this.play('clink', at, 0.8, { far: 12 }); },
    // ---------- water ----------
    splash(at, power = 0.5, mine = false) { // going in, going under, coming up
      spray(at.x, at.z, Math.round(6 + 26 * power), 1.5 + 3.5 * power, 0.022);
      ripple(at.x, at.z, 0.8 + 1.8 * power, 0.6, 1.8); if (power > 0.5) ripple(at.x, at.z, 0.7, 0.6, 1);
      if (at.y < -1) bubble(at.x, -0.5, at.z, Math.round(4 + 20 * power), 0.6);
      this.play('splashIn', mine ? null : at, 0.25 + 0.6 * power, { far: 14 });
    },
    stroke(style, at, feet, mine = false) { // one arm pull or kick; 'breath' lets out air
      const under = feet < -1.65, from = mine ? null : at;
      if (style === 'breath') { if (under) { bubble(at.x, at.y, at.z, 6, 0.08); this.play('bubbles', from, 0.35, { far: 6 }); } return; }
      if (under) { bubble(at.x, Math.min(at.y, -0.15), at.z, 3); this.play('strokeDeep', from, 0.35, { far: 6 }); return; }
      ripple(at.x, at.z, style === 'tread' ? 0.9 : 0.55, style === 'tread' ? 0.25 : 0.45);
      if (style === 'tread') return;
      spray(at.x, at.z, style === 'crawl' ? 8 : 2, style === 'crawl' ? 2.2 : 1, 0.016);
      this.play('stroke', from, style === 'crawl' ? 0.45 : 0.25, { far: 8 });
    },
    underwater(on) { // all sound goes dull below the surface
      const S = this.sound;
      if (!S || on === !!S.wet) return;
      S.wet = on; S.muffle.frequency.setTargetAtTime(on ? 700 : 20000, S.ac.currentTime, 0.08);
    },
    // ---------- sound ----------
    async start() {
      if (this.sound) return this.sound.ac.resume();
      const ac = new AudioContext(), master = ac.createGain(), comp = ac.createDynamicsCompressor(), verb = ac.createConvolver(), wet = ac.createGain();
      this.sound = { ac, master, verb, buf: {}, loops: {}, shots: [] };
      document.addEventListener('visibilitychange', () => document.hidden ? ac.suspend() : ac.resume()); // no frames in a hidden tab, so nothing would turn the engines down
      const muffle = this.sound.muffle = ac.createBiquadFilter(); muffle.frequency.value = 20000;
      master.gain.value = 0.9; master.connect(muffle).connect(comp);
      const top = ac.createWaveShaper(); // a soft ceiling: whatever slips past the compressor bends instead of clipping
      top.curve = Float32Array.from({ length: 2049 }, (_, i) => { const v = i / 1024 - 1, a = Math.abs(v); return a < 0.7 ? v : Math.sign(v) * (0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25)); });
      comp.connect(top).connect(ac.destination); wet.gain.value = 0.4; verb.connect(wet).connect(master);
      const ir = ac.createBuffer(2, ac.sampleRate * 2, ac.sampleRate); // open air: a soft wash and one late echo off the hills
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) { const t = i / ac.sampleRate; d[i] = (Math.random() * 2 - 1) * (Math.exp(-t * 3.5) * Math.min(1, t / 0.05) + 0.7 * Math.exp(-((t - 0.38 - ch * 0.03) ** 2) / 0.003)); } }
      verb.buffer = ir;
      const room = this.sound.room = ac.createConvolver(), walls = ac.createBuffer(2, ac.sampleRate * 0.5 | 0, ac.sampleRate); // indoors: quick, thick echoes off walls and ceiling
      for (let ch = 0; ch < 2; ch++) { const d = walls.getChannelData(ch); for (let i = 0; i < d.length; i++) { const t = i / ac.sampleRate; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 13) * (t < 0.006 ? 0 : 1); } }
      room.buffer = walls; room.connect(master);
      this.sound.buf = await makeSounds(ac.sampleRate);
      await makeGunSounds((name, waves, hz) => { // one gun at a time, so the game never stalls
        this.sound.buf[name] = waves.map(w => { const b = ac.createBuffer(1, w.length, hz); b.copyToChannel(w, 0); return b; });
      });
      await this.recorded(); // after the made sounds: they stand in if the file does not come
    },
    async recorded() { // real shots and footsteps, cut from one small file (see assets/drop/LICENSES.txt)
      const S = this.sound;
      let all;
      try { const r = await fetch('assets/drop/sounds.mp3'); if (!r.ok) return; all = await S.ac.decodeAudioData(await r.arrayBuffer()); } catch { return; }
      const hz = all.sampleRate, cut = (from, len) => { const b = S.ac.createBuffer(1, len * hz | 0, hz); b.copyToChannel(all.getChannelData(0).subarray(from * hz | 0, (from * hz | 0) + b.length), 0); return b; };
      const shots = Object.fromEntries(['pistol', 'revolver', 'rifle', 'bolt', 'shotgun'].map((n, i) => [n, cut(i * 1.1, 1.1)]));
      S.tune = {};
      for (const [gun, [take, rate]] of Object.entries(TAKES)) { S.buf[gun] = shots[take]; S.tune[gun] = rate; }
      ['grass', 'concrete', 'wood'].forEach((s, k) => { S.buf['step_' + s] = Array.from({ length: 5 }, (_, n) => cut(5.5 + (k * 5 + n) * 0.3, 0.3)); });
    },
    play(name, at, vol = 1, opt = {}) {
      const S = this.sound;
      let list = S?.buf[name] ?? (name.startsWith('step_') ? S?.buf.step : null), tune = S?.tune?.[name] ?? 1;
      if (!list) return;
      const d = at ? at.distanceTo(this.ears) : 0, far = d > 70, gain = vol / (1 + d / (opt.far ?? 15)) * (opt.shot && far ? 0.6 : 1);
      if (gain < 0.004 || (opt.shot && !shotRoom(S, !at, far, gain))) return;
      if (d > 70 && S.buf[name + 'Far']) { list = S.buf[name + 'Far']; tune = 1; } // far off, only the thud and the echo are left
      const { ac } = S, src = ac.createBufferSource(), g = ac.createGain(), lp = ac.createBiquadFilter(), pan = ac.createStereoPanner();
      src.buffer = Array.isArray(list) ? list[Math.floor(Math.random() * list.length)] : list;
      src.playbackRate.value = (opt.rate ?? (0.95 + Math.random() * 0.1)) * tune;
      // behind you it sounds duller, and so does what has a wall in the way
      const behind = at && d > 1 ? clamp(-((at.x - this.ears.x) * this.right.z - (at.z - this.ears.z) * this.right.x) / d, 0, 1) : 0;
      g.gain.value = gain * (1 - 0.15 * behind) * (opt.walled ? 0.6 : 1);
      lp.frequency.value = clamp(22000 / (1 + d / 40) * (1 - 0.6 * behind) * (opt.walled ? 0.15 : 1), 400, 20000);
      pan.pan.value = at && d > 0.5 ? clamp(s.subVectors(at, this.ears).normalize().dot(this.right), -1, 1) * 0.8 : 0;
      src.connect(lp).connect(g).connect(pan).connect(S.master);
      const inside = this.indoor || opt.indoor;
      if (opt.echo) { const send = ac.createGain(); send.gain.value = Math.min(1.5, 0.3 + d / 120) * opt.echo * (inside ? 0.3 : 1); pan.connect(send).connect(S.verb); }
      if (inside && at !== undefined) { const send = ac.createGain(); send.gain.value = opt.echo ? 0.9 : 0.35; pan.connect(send).connect(S.room); }
      const from = ac.currentTime + (at && opt.delay ? Math.min(2, d / 343) : 0);
      src.start(from);
      if (opt.shot) S.shots.push({ own: !at, far, gain, from, to: from + src.buffer.duration / src.playbackRate.value, g, src });
    },
    deafen(t, hz = 350) { // a blast close by: everything goes dull, and the ears ring
      const S = this.sound;
      if (!S) return;
      const f = S.muffle.frequency, now = S.ac.currentTime;
      f.cancelScheduledValues(now); f.setValueAtTime(hz, now); if (hz < 350) f.setValueAtTime(hz, now + t * 0.4); f.exponentialRampToValueAtTime(20000, now + t);
      this.play('ring', null, 0.5, { rate: 1 });
    },
    hush() { for (const n in this.sound?.loops) this.loop(n, 0); },
    loop(name, vol, rate = 1) { // plane, wind, engines: vol 0 quiets it
      const S = this.sound;
      if (!S?.buf[name]) return;
      let l = S.loops[name];
      if (!l) { const src = S.ac.createBufferSource(), g = S.ac.createGain(); src.buffer = S.buf[name]; src.loop = true; g.gain.value = 0; src.connect(g).connect(S.master); src.start(); l = S.loops[name] = g; g.src = src; }
      l.gain.setTargetAtTime(vol, S.ac.currentTime, 0.25); l.src.playbackRate.setTargetAtTime(rate, S.ac.currentTime, 0.2);
    },
  };
  return fx;
}

// which recording each gun is, and how much faster or slower it is played
const TAKES = {
  pistol: ['pistol', 1], smg: ['pistol', 1.14], tubesmg: ['pistol', 0.94], drumsmg: ['pistol', 1.04], oldpistol: ['revolver', 1.12], revolver: ['revolver', 0.92],
  rifle: ['rifle', 1], bullpup: ['rifle', 1.1], heavyar: ['rifle', 0.86], lmg: ['rifle', 0.94], oldlmg: ['rifle', 0.8], carbine: ['bolt', 1.12],
  dmr: ['bolt', 1.04], boltrifle: ['bolt', 0.96], sniper: ['bolt', 0.86], heavysniper: ['bolt', 0.68], shotgun: ['shotgun', 1], double: ['shotgun', 0.84], autoshot: ['shotgun', 1.1],
};

// Every other sound is drawn once, offline, from noise and tones.
async function makeSounds(rate) {
  const render = (dur, build) => { const o = new OfflineAudioContext(1, Math.ceil(rate * dur), rate); build(o, o.destination); return o.startRendering(); };
  const noise = (o, dur) => { const b = o.createBuffer(1, Math.ceil(rate * dur), rate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = o.createBufferSource(); s.buffer = b; return s; };
  const env = (o, at, peak, decay, attack = 0.001) => { const g = o.createGain(); g.gain.setValueAtTime(0, 0); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + attack); g.gain.setTargetAtTime(0, at + attack, decay); return g; };
  const filt = (o, type, f, Q = 0.7) => { const b = o.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; return b; };
  const tone = (o, type, f0, f1, dur) => { const s = o.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, 0); s.frequency.exponentialRampToValueAtTime(f1, dur); return s; };
  const drive = (o, k) => { const w = o.createWaveShaper(), c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } w.curve = c; return w; };
  const play = (src, ...chain) => { chain.reduce((a, b) => a.connect(b), src); src.start(0); };
  const hold = (o, k) => { const g = o.createGain(); g.gain.value = k; return g; }; // loops start at full level, so they do not tick when they repeat
  const lfo = (o, f, depth) => { const l = o.createOscillator(), g = o.createGain(), am = o.createGain(); l.frequency.value = f; g.gain.value = depth; am.gain.value = 1 - depth; l.connect(g).connect(am.gain); l.start(); return am; };
  const many = (n, f) => Promise.all(Array.from({ length: n }, f));
  const click = (o, at, f, k, decay = 0.006) => play(noise(o, 0.06), filt(o, 'bandpass', f, 3), env(o, at, k, decay), o.destination);
  const [step] = await Promise.all([
    many(6, () => render(0.14, (o, out) => { // a soft heel, then a little grit
      play(noise(o, 0.1), filt(o, 'lowpass', 200 + Math.random() * 140), env(o, 0, 0.9, 0.02, 0.004), out);
      for (let k = 0; k < 3; k++) play(noise(o, 0.03), filt(o, 'bandpass', 2200 + Math.random() * 2200, 1.2), env(o, 0.01 + k * 0.014 + Math.random() * 0.006, 0.05, 0.005), out);
    })),
  ]);
  const one = render;
  const [hit, marker, kill, plate, heal, cash, pickup, chute, land, whiz, plane, wind, buzz] = await Promise.all([
    one(0.2, o => { play(noise(o, 0.12), filt(o, 'lowpass', 500), env(o, 0, 1, 0.025), o.destination); play(tone(o, 'sine', 120, 55, 0.1), env(o, 0, 0.7, 0.035), o.destination); }),
    one(0.1, o => { play(tone(o, 'sine', 3400, 3000, 0.03), env(o, 0, 0.22, 0.008), o.destination); click(o, 0, 5000, 0.3, 0.003); }),
    one(0.3, o => { for (const at of [0, 0.09]) { play(tone(o, 'sine', 2600, 2400, 0.04), env(o, at, 0.28, 0.012), o.destination); click(o, at, 4500, 0.25, 0.003); } }),
    one(0.8, o => { play(noise(o, 0.5), filt(o, 'bandpass', 2600, 0.8), lfo(o, 70, 0.5), env(o, 0, 0.45, 0.12, 0.02), o.destination); click(o, 0.5, 900, 1.2, 0.02); click(o, 0.51, 300, 1, 0.03); }),
    one(0.6, o => { const b = filt(o, 'bandpass', 1500, 2); b.frequency.setValueAtTime(1500, 0); b.frequency.exponentialRampToValueAtTime(4500, 0.35); play(noise(o, 0.5), b, env(o, 0, 0.5, 0.1, 0.03), o.destination); }),
    one(0.5, o => { for (let k = 0; k < 4; k++) play(noise(o, 0.05), filt(o, 'highpass', 3500), env(o, k * 0.045, 0.14, 0.01), o.destination); for (const f of [2637, 3951]) play(tone(o, 'sine', f, f, 0.4), env(o, 0.12, 0.07, 0.07), o.destination); }),
    one(0.25, o => { click(o, 0, 2200, 0.6, 0.01); play(noise(o, 0.1), filt(o, 'bandpass', 3000, 1), env(o, 0.02, 0.15, 0.03), o.destination); }),
    one(1, o => { const b = filt(o, 'bandpass', 300, 1); b.frequency.setValueAtTime(300, 0); b.frequency.exponentialRampToValueAtTime(1400, 0.5); play(noise(o, 0.9), b, lfo(o, 22, 0.6), env(o, 0, 1, 0.2, 0.05), o.destination); }),
    one(0.35, o => { play(noise(o, 0.2), filt(o, 'lowpass', 280), env(o, 0, 1.2, 0.05), o.destination); play(tone(o, 'sine', 90, 42, 0.15), env(o, 0, 0.7, 0.05), o.destination); }),
    one(0.2, o => { const b = filt(o, 'bandpass', 5000, 2); b.frequency.setValueAtTime(5000, 0); b.frequency.exponentialRampToValueAtTime(1800, 0.12); play(noise(o, 0.15), b, env(o, 0, 0.6, 0.025, 0.01), o.destination); click(o, 0, 6000, 0.5, 0.002); }),
    one(2, o => { for (const [f, k] of [[61, 0.3], [122, 0.2], [183, 0.12], [244, 0.06]]) { const s = o.createOscillator(); s.type = 'sawtooth'; s.frequency.value = f; play(s, filt(o, 'lowpass', 500), hold(o, k), o.destination); } play(noise(o, 2), filt(o, 'lowpass', 380), hold(o, 0.3), o.destination); }),
    one(4, o => play(noise(o, 4), filt(o, 'bandpass', 520, 0.5), lfo(o, 0.5, 0.6), hold(o, 0.6), o.destination)),
    one(0.3, o => { const s = o.createOscillator(); s.type = 'square'; s.frequency.value = 220; play(s, filt(o, 'lowpass', 900), env(o, 0, 0.12, 0.1), o.destination); }),
  ]);
  // blasts: a crack, a roar of noise that darkens, a deep drop in pitch, and a long low tail
  const boom = (k, len) => render(len + 0.6, (o, out) => {
    const sum = o.createGain(); sum.gain.value = 0.6; sum.connect(drive(o, 3)).connect(out);
    play(noise(o, 0.05), filt(o, 'highpass', 1500), env(o, 0, 0.9 * k, 0.01), sum);
    const lp = filt(o, 'lowpass', 2600 * k); lp.frequency.setValueAtTime(2600 * k, 0); lp.frequency.exponentialRampToValueAtTime(90, len * 0.6);
    play(noise(o, len + 0.5), lp, env(o, 0, 2, len * 0.15, 0.004), sum);
    play(tone(o, 'sine', 90 * k, 24, len * 0.5), env(o, 0, 1.6, len * 0.12, 0.003), sum);
    play(noise(o, len + 0.5), filt(o, 'lowpass', 220), env(o, 0.06, 0.9, len * 0.3, 0.08), sum);
  });
  const [blast, pop, rumble, ring, fire, pin, clink, toss, hiss, bang, alarm, slide, engine, rotor, launcher, beep] = await Promise.all([
    many(2, () => boom(1, 2.6)),
    many(3, () => boom(1.5, 0.9)),
    one(3.2, o => { play(noise(o, 3.2), filt(o, 'lowpass', 150), env(o, 0, 1.5, 0.8, 0.12), o.destination); play(tone(o, 'sine', 48, 26, 2), env(o, 0, 0.6, 0.6, 0.08), o.destination); }),
    one(2.6, o => { for (const f of [3700, 3765]) play(tone(o, 'sine', f, f * 0.97, 2.6), env(o, 0, 0.12, 0.9, 0.06), o.destination); }),
    one(2, o => { play(noise(o, 2), filt(o, 'lowpass', 420), hold(o, 0.45), o.destination); for (let k = 0; k < 45; k++) click(o, Math.random() * 1.95, 1200 + Math.random() * 3500, 0.15 + Math.random() * 0.45, 0.004); }),
    one(0.3, o => { click(o, 0, 4200, 0.5, 0.004); click(o, 0.09, 2400, 0.45); play(tone(o, 'triangle', 2300, 2100, 0.1), env(o, 0.09, 0.1, 0.03), o.destination); }),
    many(2, () => one(0.4, o => { for (const f of [1700 + Math.random() * 300, 2900, 4300]) play(tone(o, 'sine', f, f * 0.99, 0.4), env(o, 0, 0.12, 0.05), o.destination); click(o, 0, 3000, 0.4, 0.003); })),
    one(0.4, o => { const b = filt(o, 'bandpass', 900, 1.5); b.frequency.setValueAtTime(900, 0); b.frequency.exponentialRampToValueAtTime(300, 0.3); play(noise(o, 0.35), b, env(o, 0, 0.5, 0.08, 0.04), o.destination); }),
    one(2.4, o => play(noise(o, 2.4), filt(o, 'bandpass', 4200, 0.5), env(o, 0, 0.35, 1.4, 0.12), o.destination)),
    one(1.6, o => { const sum = o.createGain(); sum.connect(drive(o, 4)).connect(o.destination); play(noise(o, 0.6), filt(o, 'highpass', 900), env(o, 0, 2, 0.07), sum); play(tone(o, 'square', 1900, 1300, 1.2), filt(o, 'lowpass', 5000), env(o, 0, 0.25, 0.3), sum); }),
    one(2, o => { const s = o.createOscillator(); s.type = 'square'; for (let k = 0; k < 4; k++) s.frequency.setValueAtTime(k % 2 ? 520 : 660, k * 0.5); play(s, filt(o, 'lowpass', 1800), hold(o, 0.22), o.destination); }),
    one(0.9, o => { const b = filt(o, 'bandpass', 1100, 0.7); b.frequency.setValueAtTime(1100, 0); b.frequency.exponentialRampToValueAtTime(450, 0.8); play(noise(o, 0.9), b, env(o, 0, 0.5, 0.5, 0.03), o.destination); }),
    one(2, o => { for (const [f, k] of [[42, 0.35], [84, 0.25], [126, 0.12], [168, 0.07]]) { const s = o.createOscillator(); s.type = 'sawtooth'; s.frequency.value = f; play(s, filt(o, 'lowpass', 420), lfo(o, 14, 0.35), hold(o, k), o.destination); } play(noise(o, 2), filt(o, 'lowpass', 260), hold(o, 0.25), o.destination); }), // an engine: a growl that pulses
    one(2, o => { for (let k = 0; k < 12; k++) play(noise(o, 0.2), filt(o, 'bandpass', 140, 0.9), env(o, k / 6, 1.4, 0.05, 0.008), o.destination); play(tone(o, 'sine', 430, 430, 2), hold(o, 0.04), o.destination); play(noise(o, 2), filt(o, 'lowpass', 700), hold(o, 0.18), o.destination); }), // rotor blades beating the air, and the turbine's whine
    one(1.3, o => { const b = filt(o, 'bandpass', 380, 0.8); b.frequency.setValueAtTime(380, 0); b.frequency.exponentialRampToValueAtTime(2600, 1); play(noise(o, 1.3), b, env(o, 0, 0.9, 1.1, 0.02), o.destination); play(noise(o, 0.35), filt(o, 'lowpass', 280), env(o, 0, 1.3, 0.3, 0.004), o.destination); }), // a rocket leaves the tube
    one(0.09, o => play(tone(o, 'sine', 1250, 1250, 0.09), env(o, 0, 0.3, 0.07, 0.004), o.destination)), // the lock beep
  ]);
  // a pane: the crack, then a shower of small ringing bits. Wood and stone: a dull snap and a clatter
  const [glass, crunch] = await Promise.all([
    many(3, () => one(1.3, o => { click(o, 0, 3200, 1.4, 0.03); play(noise(o, 0.3), filt(o, 'highpass', 2500), env(o, 0, 0.7, 0.07), o.destination); for (let k = 0; k < 28; k++) { const at = 0.02 + Math.random() ** 2 * 0.9, f = 2200 + Math.random() * 5500; play(tone(o, 'sine', f, f * 0.98, 1.3), env(o, at, 0.03 + Math.random() * 0.09 * (1 - at), 0.02), o.destination); } })),
    many(2, () => one(0.7, o => { play(noise(o, 0.2), filt(o, 'lowpass', 900), env(o, 0, 1.3, 0.05), o.destination); for (let k = 0; k < 9; k++) click(o, Math.random() ** 2 * 0.5, 500 + Math.random() * 1600, 0.5 + Math.random(), 0.012); })),
  ]);
  // water: a plunge, an arm through it, bubbles, a gasp for air, choking, and the hum down there
  const sweep = (o, type, f0, f1, dur, Q = 0.8) => { const b = filt(o, type, f0, Q); b.frequency.setValueAtTime(f0, 0); b.frequency.exponentialRampToValueAtTime(f1, dur); return b; };
  const blub = (o, at, f) => { const s = o.createOscillator(); s.frequency.setValueAtTime(f, at); s.frequency.exponentialRampToValueAtTime(f * 2.2, at + 0.06); s.start(at); s.stop(at + 0.09); s.connect(env(o, at, 0.3, 0.02, 0.005)).connect(o.destination); };
  const [splashIn, stroke, strokeDeep, bubbles, gasp, choke, deep] = await Promise.all([
    many(2, () => one(1, o => { play(noise(o, 0.8), sweep(o, 'lowpass', 5000, 500, 0.6), env(o, 0, 0.9, 0.12, 0.01), o.destination); for (let k = 0; k < 8; k++) blub(o, 0.08 + Math.random() * 0.6, 180 + Math.random() * 400); })),
    many(3, () => one(0.5, o => play(noise(o, 0.45), sweep(o, 'bandpass', 700 + Math.random() * 500, 2600, 0.3, 1.4), env(o, 0, 0.5, 0.08, 0.09), o.destination))),
    many(2, () => one(0.6, o => { play(noise(o, 0.55), sweep(o, 'lowpass', 250, 650, 0.3), env(o, 0, 0.8, 0.12, 0.15), o.destination); blub(o, 0.2 + Math.random() * 0.2, 250 + Math.random() * 200); })),
    many(3, () => one(0.7, o => { for (let k = 0; k < 7; k++) blub(o, Math.random() * 0.55, 300 + Math.random() * 600); })),
    one(0.8, o => { play(noise(o, 0.6), sweep(o, 'bandpass', 800, 2200, 0.35, 2), env(o, 0, 0.9, 0.09, 0.2), o.destination); play(noise(o, 0.3), filt(o, 'bandpass', 700, 1.5), env(o, 0.55, 0.3, 0.06, 0.04), o.destination); }),
    one(0.7, o => { for (let k = 0; k < 10; k++) blub(o, k * 0.04 + Math.random() * 0.03, 140 + Math.random() * 180); play(tone(o, 'sine', 150, 80, 0.5), env(o, 0, 0.35, 0.15, 0.03), o.destination); }),
    one(3, o => play(noise(o, 3), filt(o, 'lowpass', 260), lfo(o, 0.4, 0.4), hold(o, 0.9), o.destination)),
  ]);
  return { splashIn, stroke, strokeDeep, bubbles, gasp, choke, deep, glass, crunch, blast, pop, rumble, ring, fire, pin, clink, toss, hiss, bang, alarm, slide, engine, rotor, launcher, beep, step, hit, marker, kill, plate, heal, cash, pickup, chute, land, whiz, plane, wind, buzz };
}

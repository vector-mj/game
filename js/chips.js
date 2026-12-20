// Poker chips. Piles slide to where they belong, and piles that are gone get swept to whoever takes them.
import * as THREE from '../vendor/three.js';
import { scene, ticks, wake, snap, drawn, calm } from './table.js';

const R = .17, T = .032, TALL = 10, MOST = 240;
// value, colour, and the amount a pile must reach before this chip is used (so piles look like piles)
const KINDS = [[5000, '#c9772b', 2e4], [1000, '#d8b02a', 4000], [500, '#5d2f8e', 2000], [100, '#1c1c22', 100], [25, '#1d7a44', 25], [5, '#b01e2b', 5], [1, '#e8e2d4', 1]];
const SPOTS = [[0, 0], [1, 0], [.5, .87], [-.5, .87], [-1, 0], [-.5, -.87], [.5, -.87], [2, 0], [1.5, .87]].map(([x, z]) => [x * R * 2.12, z * R * 2.12]);

const shape = new THREE.CylinderGeometry(R, R, T, 40);
const meshes = KINDS.map(([value, color]) => {
  const side = drawn(512, 32, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    g.fillStyle = value === 1 ? '#3c5a8c' : '#f4efe2';
    for (let i = 0; i < 6; i++) g.fillRect(i * w / 6, 0, w / 15, h);
    g.fillStyle = '#0003'; g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3);
  });
  const top = drawn(256, 256, (g, w) => {
    g.fillStyle = color; g.fillRect(0, 0, w, w);
    g.translate(128, 128);
    g.fillStyle = value === 1 ? '#3c5a8c' : '#f4efe2';
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 140, i * Math.PI / 3, i * Math.PI / 3 + .42); g.fill(); }
    g.fillStyle = color; g.beginPath(); g.arc(0, 0, 98, 0, 7); g.fill();
    g.strokeStyle = '#fff8'; g.lineWidth = 3; g.setLineDash([9, 7]); g.beginPath(); g.arc(0, 0, 88, 0, 7); g.stroke();
    g.fillStyle = '#f4efe2'; g.beginPath(); g.arc(0, 0, 70, 0, 7); g.fill();
    g.fillStyle = '#221a14'; g.font = `600 ${value > 999 ? 50 : 62}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(value, 0, 4);
  });
  const look = map => new THREE.MeshPhysicalMaterial({ map, roughness: .5, clearcoat: .25, clearcoatRoughness: .5 });
  const m = new THREE.InstancedMesh(shape, [look(side), look(top), look(top)], MOST);
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  m.count = 0;
  scene.add(m);
  return m;
});

function chipsFor(n) { // biggest first, as indexes into KINDS
  const out = [], total = n;
  KINDS.forEach(([value, , from], k) => { if (total >= from) while (n >= value && out.length < 60) { out.push(k); n -= value; } });
  return out;
}

const piles = new Map();
let serial = 0;
// list: [{ id, at: [x, z], n, from?: [x, z] }]. Piles no longer listed slide to `sweep` and disappear.
export function setChips(list, sweep) {
  const ids = new Set(list.map(p => p.id));
  for (const [id, p] of piles) {
    if (ids.has(id) || p.gone) continue;
    piles.delete(id);
    if (sweep && !calm) piles.set('gone' + serial++, { ...p, goal: sweep, gone: true });
  }
  for (const { id, at, n, from = at } of list) {
    const old = piles.get(id);
    if (n <= 0) { piles.delete(id); continue; }
    if (old) Object.assign(old, { goal: at, kinds: old.n === n ? old.kinds : chipsFor(n), n });
    else piles.set(id, { pos: calm ? [...at] : [...from], goal: at, n, kinds: chipsFor(n) });
    if (old?.n !== n && !calm) snap(.07, 4200);
  }
  moved = true;
  wake();
}

let moved = false;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
ticks.push(dt => {
  if (!moved) return false;
  let busy = false;
  for (const [id, p] of piles) {
    const dx = p.goal[0] - p.pos[0], dz = p.goal[1] - p.pos[1], far = Math.hypot(dx, dz), k = calm ? 1 : 1 - Math.exp(-dt * 7);
    if (far > .01) { p.pos[0] += dx * k; p.pos[1] += dz * k; busy = true; } else { p.pos = [...p.goal]; if (p.gone) piles.delete(id); }
  }
  meshes.forEach(m => { m.count = 0; });
  for (const { pos, kinds } of piles.values()) kinds.forEach((kind, i) => {
    const m = meshes[kind], [x, z] = SPOTS[(i / TALL | 0) % SPOTS.length], wobble = Math.sin(i * 91.7) * .012;
    if (m.count >= MOST) return;
    P.set(pos[0] + x + wobble, T / 2 + (i % TALL) * T, pos[1] + z + Math.cos(i * 53.3) * .012);
    m.setMatrixAt(m.count++, M.compose(P, Q.setFromAxisAngle(UP, i * 2.4), ONE));
  });
  meshes.forEach(m => { m.instanceMatrix.needsUpdate = true; });
  moved = busy;
  return busy;
});

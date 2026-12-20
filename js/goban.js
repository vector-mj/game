// The Go board: a block of pale wood with ruled lines, shell and slate stones, and two bowls. Knows nothing about the rules.
import * as THREE from '../vendor/three.js';
import { scene, camera, canvas, ticks, wake, snap, drawn, calm, isPortrait } from './table.js';

const W = 4.24, D = 4.54, H = .42, FLAT = .42, MOST = 1100; // a real board is 42 x 45 cm
const group = new THREE.Group();
group.visible = false;
scene.add(group);
const add = (geometry, material, parent = group) => {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
};
const shake = n => { const x = Math.sin(n * 78.23 + 1.7) * 43758.5453; return x - Math.floor(x) - .5; };

function grain(g, w, h) { // straight-grained wood, drawn line by line
  g.fillStyle = '#dcae66'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w / 3; i++) {
    const x = (i + shake(i)) * 3, bow = shake(i >> 4) * 26;
    g.strokeStyle = shake(i + 500) > .1 ? `rgba(122,74,24,${.05 + Math.abs(shake(i + 900)) * .22})` : `rgba(255,226,160,${.1 + Math.abs(shake(i + 300)) * .2})`;
    g.lineWidth = 1 + Math.abs(shake(i + 77)) * 3;
    g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + bow, h * .3, x - bow, h * .7, x + bow * .4, h); g.stroke();
  }
}
const side = new THREE.MeshPhysicalMaterial({ map: drawn(1024, 256, grain), roughness: .55, clearcoat: .2, clearcoatRoughness: .5 });
const tops = new Map();
const stepX = n => W / (n - 1 + 1.28), stepZ = n => D / (n - 1 + 1.16);
function topFor(n) {
  if (tops.has(n)) return tops.get(n);
  const map = drawn(1600, Math.round(1600 * D / W), (g, w, h) => {
    grain(g, w, h);
    const sx = stepX(n) / W * w, sz = stepZ(n) / D * h, x0 = (w - sx * (n - 1)) / 2, z0 = (h - sz * (n - 1)) / 2;
    g.strokeStyle = g.fillStyle = '#23160a';
    for (let i = 0; i < n; i++) {
      g.lineWidth = i % (n - 1) ? 3 : 5;
      g.beginPath();
      g.moveTo(x0 + i * sx, z0); g.lineTo(x0 + i * sx, z0 + sz * (n - 1));
      g.moveTo(x0, z0 + i * sz); g.lineTo(x0 + sx * (n - 1), z0 + i * sz);
      g.stroke();
    }
    const edge = n < 13 ? 2 : 3, marks = n > 13 ? [edge, n >> 1, n - 1 - edge] : [edge, n - 1 - edge];
    for (const x of marks) for (const z of marks) { g.beginPath(); g.arc(x0 + x * sx, z0 + z * sz, 9, 0, 7); g.fill(); }
    if (n <= 13) { g.beginPath(); g.arc(x0 + (n >> 1) * sx, z0 + (n >> 1) * sz, 9, 0, 7); g.fill(); }
  });
  const material = new THREE.MeshPhysicalMaterial({ map, roughness: .5, clearcoat: .25, clearcoatRoughness: .45 });
  tops.set(n, material);
  return material;
}
const block = add(new THREE.BoxGeometry(W, H, D), [side, side, side, side, side, side]);
block.position.y = H / 2;

const lens = new THREE.SphereGeometry(1, 36, 18).scale(1, FLAT, 1);
const LOOK = [
  new THREE.MeshPhysicalMaterial({ color: 0x17171b, roughness: .48, clearcoat: .25, clearcoatRoughness: .5 }),
  new THREE.MeshPhysicalMaterial({ color: 0xf1ecdf, roughness: .32, clearcoat: .6, clearcoatRoughness: .25 }),
];
const stones = LOOK.map(material => {
  const m = new THREE.InstancedMesh(lens, material, MOST);
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  group.add(m);
  return m;
});
const ghosts = LOOK.map(look => {
  const m = add(lens, Object.assign(look.clone(), { transparent: true, opacity: .6 }));
  m.visible = m.castShadow = false;
  return m;
});
const ring = add(new THREE.TorusGeometry(.42, .055, 8, 40).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc8202c, roughness: .5 }));
ring.castShadow = false;

const bowlShape = new THREE.LatheGeometry([[0, .02], [.4, .02], [.56, .16], [.62, .34], [.54, .5], [.5, .5], [.55, .34], [.5, .2], [0, .16]].map(p => new THREE.Vector2(...p)), 56);
const lidShape = new THREE.LatheGeometry([[0, .05], [.4, .05], [.5, .11], [.53, .1], [.44, .01], [0, .01]].map(p => new THREE.Vector2(...p)), 56);
const bowlWood = new THREE.MeshPhysicalMaterial({ color: 0x5a2a16, roughness: .35, clearcoat: .7, clearcoatRoughness: .2, side: THREE.DoubleSide });
const bowls = [0, 1].map(() => ({ bowl: add(bowlShape, bowlWood), lid: add(lidShape, bowlWood) }));
bowls.forEach(b => { b.bowl.receiveShadow = b.lid.receiveShadow = false; }); // walls this thin would shade themselves in stripes
// Yours is on your right; on a tall screen it goes below the board.
export const bowlSpot = mine => isPortrait() ? [mine ? 1.35 : -1.35, mine ? 3.35 : -3.15] : [mine ? 3.15 : -3.15, mine ? .9 : -1.2];
const lidSpot = mine => { const [x, z] = bowlSpot(mine); return isPortrait() ? [x + (mine ? -1.2 : 1.2), z] : [x, z + 1.15]; };

// ---------- what's on the board ----------
let spec = null, fall = 0, radius = .1;
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const place = (color, x, y, z, r, turn = 0) => {
  const m = stones[color - 1];
  if (m.count < MOST) m.setMatrixAt(m.count++, M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, turn), S.setScalar(r)));
};
const spot = (i, n) => [(i % n - (n - 1) / 2) * stepX(n), ((i / n | 0) - (n - 1) / 2) * stepZ(n)];

function draw() {
  const { size: n, cells, last, owners, dead = [], caught, mine } = spec;
  stones.forEach(m => { m.count = 0; });
  cells.forEach((c, i) => {
    const [x, z] = spot(i, n), y = H + radius * FLAT + (i === last ? fall : 0);
    if (c) place(c, x + shake(i) * radius * .1, y, z + shake(i + 400) * radius * .1, radius, i);
    const owner = owners?.[i];
    if (owner && (!c || dead.includes(i))) place(owner, x, H + (c ? radius * FLAT * 2.15 : radius * .16), z, radius * .4);
  });
  ring.visible = last >= 0 && !owners && fall < .02;
  if (last >= 0) { const [x, z] = spot(last, n); ring.position.set(x, H + radius * FLAT * 1.9, z); ring.scale.setScalar(radius); }
  bowls.forEach(({ bowl, lid }, i) => {
    bowl.visible = lid.visible = !!caught;
    if (!caught) return;
    const own = i === 0, color = own ? mine : 3 - mine, [x, z] = bowlSpot(own), [lx, lz] = lidSpot(own);
    bowl.position.set(x, 0, z);
    lid.position.set(lx, 0, lz);
    for (let k = 0; k < 46; k++) { const a = k * 2.4, far = Math.sqrt(k / 46) * .42; place(color, x + Math.cos(a) * far, .4 + (1 - k / 46) * .09 + shake(k) * .03, z + Math.sin(a) * far, .1); }
    for (let k = 0; k < Math.min(caught[i], 60); k++) { const a = k * 2.4, far = Math.sqrt((k % 12 + .4) / 12) * .32; place(3 - color, lx + Math.cos(a) * far, .1 + (k / 12 | 0) * .075, lz + Math.sin(a) * far, .1); }
  });
  stones.forEach(m => { m.instanceMatrix.needsUpdate = true; });
}

// { size, cells, last, owners, dead, caught: [by you, by them], mine: your colour, at: [x, z], scale } or null to put it away
export function setBoard(next) {
  group.visible = !!next;
  if (!next) { spec = null; return wake(); }
  const played = spec && next.caught && next.last >= 0 && next.last !== spec.last && spec.size === next.size;
  spec = next;
  radius = Math.min(stepX(spec.size), stepZ(spec.size)) * .485;
  block.material[2] = topFor(spec.size);
  const [x, z] = spec.at ?? [0, 0];
  group.position.set(x, 0, z);
  group.scale.setScalar(spec.scale ?? 1);
  fall = played && !calm ? .55 : 0;
  draw();
  wake();
}
ticks.push(dt => {
  if (!spec || !fall) return false;
  fall = Math.max(0, fall - dt * 4.2);
  if (!fall) { snap(.5, 2300); snap(.35, 420); }
  draw();
  return fall > 0;
});

// ---------- choosing a point ----------
export const on = { point() {} };
let can = null, ghostColor = 0, picked = -1;
export function aim(points, color = 0, chosen = -1) {
  can = points;
  ghostColor = color;
  picked = chosen;
  hint(chosen);
}
function hint(i) {
  ghosts.forEach((m, k) => { m.visible = !!can?.has(i) && ghostColor === k + 1; });
  if (can?.has(i) && ghostColor) {
    const [x, z] = spot(i, spec.size);
    ghosts[ghostColor - 1].position.set(x, H + radius * FLAT, z);
    ghosts[ghostColor - 1].scale.setScalar(radius);
  }
  wake();
}
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -H), hit = new THREE.Vector3();
function nearest(e) {
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  if (!spec || !ray.ray.intersectPlane(plane, hit)) return -1;
  const n = spec.size, x = Math.round(hit.x / stepX(n) + (n - 1) / 2), y = Math.round(hit.z / stepZ(n) + (n - 1) / 2);
  return x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x;
}
canvas.addEventListener('pointermove', e => {
  if (!can) return;
  const i = nearest(e);
  canvas.style.cursor = can.has(i) ? 'pointer' : '';
  if (e.pointerType === 'mouse' || e.buttons) hint(can.has(i) ? i : picked);
});
canvas.addEventListener('pointerup', e => {
  const i = can ? nearest(e) : -1;
  if (can?.has(i)) on.point(i, e.pointerType === 'mouse');
});

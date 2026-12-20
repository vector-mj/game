// The backgammon board: 24 points, checkers that slide and can be dragged, dice that tumble, and the doubling cube. Knows nothing about the rules.
// Points are numbered for whoever is looking: your home, 1 to 6, is at the bottom right. 0 is the tray for checkers borne off, 25 the bar.
import * as THREE from '../vendor/three.js';
import { scene, canvas, ticks, wake, snap, drawn, calm, cast } from './table.js';
import { on, grain } from './goban.js';

const COL = .304, R = .143, THICK = .075, EDGE = .22, SIDE = .1, BAR = .32, TRAY = .34, W = COL * 12 + BAR + TRAY + SIDE * 3, D = 4.4, H = .12, WALL = .09, V = THREE.Vector3;
const LEFT = -W / 2 + SIDE, IN = D / 2 - EDGE, LONG = 1.66, MID = LEFT + 6 * COL + BAR / 2, OFF = W / 2 - SIDE - TRAY / 2, TIME = .4, ROLL = .75;
const column = p => p < 7 ? LEFT + BAR + (12.5 - p) * COL : p < 13 ? LEFT + (12.5 - p) * COL : p < 19 ? LEFT + (p - 12.5) * COL : LEFT + BAR + (p - 12.5) * COL;

const group = new THREE.Group();
group.visible = false;
scene.add(group);
const add = m => { group.add(m); m.castShadow = m.receiveShadow = true; return m; };
const gloss = (color, roughness = .5, clearcoat = .3, map = null) => new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat, clearcoatRoughness: .35, map }); // the same kind everywhere: every other kind takes a phone longer to prepare

// ---------- the box ----------
const field = drawn(1600, Math.round(1600 * D / W), (g, w, h) => {
  const k = w / W, x = v => (v + W / 2) * k, y = v => (v + D / 2) * k;
  g.fillStyle = '#1d3b36'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { g.fillStyle = i % 2 ? '#ffffff08' : '#0000000e'; g.fillRect(i * 7919 % w, i * 104729 % h, 3, 2); } // felt
  for (let p = 1; p < 25; p++) {
    const up = p < 13 ? 1 : -1, c = column(p);
    g.beginPath(); g.moveTo(x(c - COL * .46), y(IN * up)); g.lineTo(x(c), y((IN - LONG) * up)); g.lineTo(x(c + COL * .46), y(IN * up)); g.closePath();
    g.fillStyle = p % 2 ? '#a3502c' : '#e3cda0'; g.fill();
    g.strokeStyle = '#0003'; g.lineWidth = 3; g.stroke();
  }
  g.fillStyle = '#12211f'; g.fillRect(x(OFF - TRAY / 2), 0, TRAY * k, h);
});
const wood = drawn(512, 512, (g, w, h) => { grain(g, w, h); g.fillStyle = '#4a2413cc'; g.fillRect(0, 0, w, h); });
const frame = gloss(0xffffff, .85, .02, wood);
add(new THREE.Mesh(new THREE.BoxGeometry(W, H, D), [frame, frame, gloss(0xffffff, .95, .01, field), frame, frame, frame])).position.y = H / 2;
for (const [w, d, x, z] of [[W, EDGE, 0, D / 2 - EDGE / 2], [W, EDGE, 0, EDGE / 2 - D / 2], [SIDE, D, SIDE / 2 - W / 2, 0], [SIDE, D, W / 2 - SIDE / 2, 0], [SIDE, D, OFF - TRAY / 2 - SIDE / 2, 0], [BAR * .92, D, MID, 0], [TRAY, .12, OFF, 0]])
  add(new THREE.Mesh(new THREE.BoxGeometry(w, WALL, d), frame)).position.set(x, H + WALL / 2, z);
const numbers = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: drawn(1600, Math.round(1600 * D / W), (g, w) => {
  const k = w / W;
  g.fillStyle = '#ecd9b0'; g.font = `600 ${.135 * k}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let p = 1; p < 25; p++) g.fillText(p, (column(p) + W / 2) * k, ((p < 13 ? D - EDGE / 2 : EDGE / 2)) * k);
}) }));
numbers.position.y = H + WALL + .002;
group.add(numbers);

// ---------- checkers ----------
const disc = new THREE.LatheGeometry([[0, 0], [.94, 0], [1, .06], [1, .44], [.94, .5], [.8, .5], [.74, .43], [.5, .43], [.45, .48], [0, .48]].map(([r, y]) => new THREE.Vector2(r * R * .98, y * THICK * 2)), 40);
const discs = [gloss(0xd8c8a2), gloss(0x2a1512, .34)].map(look => { const m = add(new THREE.InstancedMesh(disc, look, 15)); m.frustumCulled = false; m.boundingSphere = new THREE.Sphere(new V(), 40); return m; });
const flat = (shape, color, opacity, most) => { const m = new THREE.InstancedMesh(shape.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }), most); m.frustumCulled = false; m.count = 0; group.add(m); return m; };
const lit = flat(new THREE.PlaneGeometry(COL * .96, LONG + .08), 0x59e07c, .38, 26), ring = flat(new THREE.RingGeometry(R * .98, R * 1.16, 40), 0xffd24a, .95, 26), fresh = flat(new THREE.CircleGeometry(R * .3, 24), 0xd99a1c, .95, 8);

let spec = null, men = [], clock = 0, finish = 0, can = null, to = new Set(), picked = -1, drag = null, dropped = null, rolled = 0, spin = ROLL;
const M = new THREE.Matrix4(), POS = new V(), Q = new THREE.Quaternion(), ONE = new V(1, 1, 1), UP = new V(0, 1, 0), FLAT = new THREE.Quaternion(), EDGEWISE = new THREE.Quaternion().setFromAxisAngle(new V(1, 0, 0), Math.PI / 2);
const seen = (side, p) => side && p > 0 && p < 25 ? 25 - p : p; // their point, as you number it
function place(side, p, k) { // where the k-th checker on this point lies
  const low = side ? -1 : 1;
  if (p === 0) return [OFF, H + R, low * (IN - .04 - k * (THICK + .014))];
  if (p === 25) return [MID, H + WALL + (k / 3 | 0) * THICK, low * (.5 + k % 3 * R * 2.02)];
  const layer = k < 5 ? 0 : k < 9 ? 1 : 2, at = k < 5 ? k : k < 9 ? k - 4.5 : k - 8;
  return [column(p), H + layer * THICK, (p < 13 ? 1 : -1) * (IN - R - .01 - at * R * 2.02)];
}
const tops = (side, p) => men.filter(m => m.side === side && m.p === p).sort((a, b) => b.k - a.k)[0];
function draw() {
  for (const m of discs) m.count = 0;
  for (const m of men) {
    const t = calm ? 1 : Math.min(1, Math.max(0, clock - m.late) / TIME), e = t * t * (3 - 2 * t), held = drag?.moved && drag.man === m, up = !held && picked >= 0 && tops(0, picked) === m ? .09 : 0;
    const [x, y, z] = held ? [drag.x, H + .3, drag.z] : m.to.map((v, i) => m.from[i] + (v - m.from[i]) * e);
    const mesh = discs[spec.white ? m.side : 1 - m.side];
    POS.set(x, y + up + (held ? 0 : Math.sin(Math.PI * e) * m.hop), z);
    mesh.setMatrixAt(mesh.count++, M.compose(POS, m.p === 0 ? Q.slerpQuaternions(FLAT, EDGEWISE, e) : FLAT, ONE));
  }
  const spots = (mesh, list) => { mesh.count = 0; for (const [x, y, z] of list) mesh.setMatrixAt(mesh.count++, M.makeTranslation(x, y, z)); mesh.instanceMatrix.needsUpdate = true; };
  for (const m of discs) m.instanceMatrix.needsUpdate = true;
  spots(lit, [...to].map(p => [p ? column(p) : OFF, H + .004, (p < 13 ? 1 : -1) * (IN - LONG / 2)]));
  const above = p => { const m = tops(0, p); return m && clock >= finish ? [m.to[0], m.to[1] + THICK + (p === picked ? .09 : 0) + .004, m.to[2]] : null; };
  spots(ring, [...can ?? []].filter(p => p > 0 && (picked < 0 || p === picked)).map(above).filter(Boolean));
  spots(fresh, clock < finish ? [] : (spec.marks ?? []).map(p => men.filter(m => m.side === 1 && m.p === seen(1, p)).sort((a, b) => b.k - a.k)[0]).filter(m => m?.p > 0).map(m => [m.to[0], m.to[1] + THICK + .004, m.to[2]]));
  drawDice();
}

// ---------- dice and the doubling cube ----------
const SIZE = .25, PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }, FACES = [3, 4, 1, 6, 2, 5];
const face = (n, back, dot) => drawn(128, 128, g => { g.fillStyle = back; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#0002'; g.lineWidth = 6; g.strokeRect(0, 0, 128, 128); g.fillStyle = dot; for (const i of PIPS[n]) { g.beginPath(); g.arc(28 + i % 3 * 36, 28 + (i / 3 | 0) * 36, 13, 0, 7); g.fill(); } });
const LOOKS = [['#f6eedb', '#1a1a1a'], ['#35191a', '#f3e6c8']].map(([back, dot]) => FACES.map(n => face(n, back, dot))).map(maps => [0xffffff, 0x77716a].map(color => maps.map(map => gloss(color, .35, .5, map))));
const TURN = [[0, 0, 1], [0, 0, -1], [0, 1, 0], [2, 0, 0], [-1, 0, 0], [1, 0, 0]]; // quarter turns that bring each face to the top
const dice = Array.from({ length: 4 }, () => { const m = add(new THREE.Mesh(new THREE.BoxGeometry(SIZE, SIZE, SIZE), LOOKS[0][0])); m.visible = false; return m; });
const faceUp = (n, yaw) => { const [x, y, z] = TURN[FACES.indexOf(n)]; return new THREE.Quaternion().setFromAxisAngle(UP, yaw).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x * Math.PI / 2, 0, z * Math.PI / 2))); };
function drawDice() {
  const all = spec.dice?.all ?? [], t = calm ? 1 : Math.min(1, spin / ROLL), e = 1 - (1 - t) ** 3;
  dice.forEach((m, i) => {
    m.visible = i < all.length;
    if (!m.visible) return;
    const side = spec.dice.mine ? 1 : -1, seed = rolled * 3.7 + i * 1.9, x = column(side > 0 ? 3.5 : 9.5) + (i - (all.length - 1) / 2) * (all.length > 2 ? .33 : .42);
    m.material = LOOKS[spec.dice.mine === spec.white ? 0 : 1][spec.dice.used[i] ? 1 : 0];
    m.position.set(x + (1 - e) * side * 1.1, H + SIZE / 2 + Math.abs(Math.sin(e * Math.PI * 2.5)) * (1 - e) * .9, Math.sin(seed) * .05 + (1 - e) * side * .9);
    m.quaternion.setFromAxisAngle(POS.set(Math.sin(seed), .3, Math.cos(seed * 2)).normalize(), (1 - e) * 11).multiply(faceUp(all[i], Math.sin(seed * 5) * .35));
  });
}
const cubeFaces = {}, number = n => cubeFaces[n] ??= drawn(128, 128, g => { g.fillStyle = '#f6eedb'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#8a1c1c'; g.lineWidth = 8; g.strokeRect(6, 6, 116, 116); g.fillStyle = '#8a1c1c'; g.font = `700 ${n > 9 ? 66 : 82}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 64, 69); });
const cube = add(new THREE.Mesh(new THREE.BoxGeometry(.29, .29, .29), gloss(0xe6e6e6, .8, .02, number(1))));

// { men: [yours, theirs], white: you have the light ones, dice: { all, used, mine, id }, cube: { value, at: 1 yours, -1 theirs, 0 nobody's }, marks, at: [x, z], scale } or null
function setBoard(next) {
  const first = !spec || !next || !!spec.at !== !!next.at;
  group.visible = !!next;
  spec = next;
  if (!next) { men = []; return wake(); }
  if (first) men = [0, 1].flatMap(side => Array.from({ length: 15 }, () => ({ side, p: -1, k: 0, to: null })));
  for (const side of [0, 1]) {
    const want = next.men[side], ours = men.filter(m => m.side === side), spare = [];
    for (let p = -1; p < 26; p++) { const here = ours.filter(m => m.p === p).sort((a, b) => a.k - b.k); spare.push(...here.slice(want[p] ?? 0)); }
    for (let p = 0; p < 26; p++) {
      const here = ours.filter(m => m.p === p && !spare.includes(m)).sort((a, b) => a.k - b.k);
      while (here.length < want[p]) { const m = spare.pop(); Object.assign(m, { p, moved: true }); here.push(m); }
      here.forEach((m, k) => { m.k = k; });
    }
  }
  for (const m of men) {
    const at = place(m.side, seen(m.side, m.p), m.k), hit = m.moved && m.p === 25;
    m.from = first || !m.to ? at : dropped && m.moved && m.side === 0 ? dropped : m.to;
    Object.assign(m, { to: at, hop: m.moved && !first ? .3 : 0, late: hit ? TIME * .6 : 0, moved: false });
  }
  drag = dropped = null;
  clock = 0;
  finish = !first && men.some(m => m.from.some((v, i) => v !== m.to[i])) ? TIME * 1.6 : 0;
  if (next.dice && next.dice.id !== rolled) { rolled = next.dice.id; spin = calm || first && next.at ? ROLL : 0; }
  cube.visible = !!next.cube;
  if (next.cube) { cube.material.map = number(next.cube.value); cube.position.set(MID, H + WALL + .145, next.cube.at * 1.75); }
  group.position.set(next.at?.[0] ?? 0, 0, next.at?.[1] ?? 0);
  group.scale.setScalar(next.scale ?? 1);
  draw();
  wake();
}
ticks.push(dt => {
  if (!spec || (clock >= finish && spin >= ROLL)) return false;
  const before = clock, turning = spin;
  clock += dt;
  if (spin < ROLL) { spin += dt; if (turning < .3 && spin >= .3) snap(.35, 2600); if (spin >= ROLL) snap(.25, 2100); }
  if (before < TIME && clock >= TIME && finish) snap(.4, 1300);
  draw();
  return clock < finish || spin < ROLL;
});

// ---------- choosing and dragging ----------
function aim(points, _, at = -1, targets = []) {
  if (!points && !can) return;
  can = points;
  picked = at;
  to = new Set(points ? targets : []);
  if (!can) drag = null;
  if (spec) draw();
  wake();
}
const ray = new THREE.Raycaster(), plane = new THREE.Plane(UP, -H - THICK / 2), hit = new V();
const floor = e => { cast(e, ray); return ray.ray.intersectPlane(plane, hit); };
function under(e) {
  if (!floor(e) || Math.abs(hit.x) > W / 2 || Math.abs(hit.z) > D / 2) return -1;
  if (can.has('roll')) return 'roll';
  const x = hit.x, low = hit.z > 0;
  if (x > OFF - TRAY / 2 - SIDE / 2) return low ? 0 : -1;
  if (Math.abs(x - MID) < BAR / 2) return low ? 25 : -1;
  const i = Math.max(0, Math.min(11, Math.floor((x - LEFT - (x > MID ? BAR : 0)) / COL)));
  return low ? 12 - i : 13 + i;
}
canvas.addEventListener('pointerdown', e => {
  if (!can || !spec) return;
  const at = under(e);
  if (at === 'roll' || to.has(at) || !can.has(at)) return;
  drag = { man: tops(0, at), at, again: at === picked, x: 0, z: 0, sx: e.clientX, sy: e.clientY, moved: false };
  canvas.setPointerCapture(e.pointerId);
  if (!drag.again) on.point(at, true);
});
canvas.addEventListener('pointermove', e => {
  if (!can || !spec) return;
  if (!drag) { if (e.pointerType === 'mouse') canvas.style.cursor = can.has(under(e)) ? 'pointer' : ''; return; }
  if ((!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 9) || !floor(e)) return;
  Object.assign(drag, { moved: true, x: hit.x, z: hit.z });
  draw();
  wake();
});
function release(e) {
  if (!can || !spec) return;
  const was = drag, at = e.type === 'pointerup' ? under(e) : -1;
  if (at === 'roll' || to.has(at)) {
    dropped = was?.moved ? [was.x, H + .3, was.z] : null;
    drag = null;
    return on.point(at, true);
  }
  drag = null;
  if (was?.again && !was.moved) on.point(was.at, true); // tapping it again puts it back
  else if (was?.moved) { draw(); wake(); }
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
export const backgammonBoard = { setBoard, aim };

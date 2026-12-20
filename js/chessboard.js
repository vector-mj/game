// The chess board: inlaid wood and turned pieces that slide, hop and can be dragged. Knows nothing about the rules.
import * as THREE from '../vendor/three.js';
import { scene, canvas, ticks, wake, snap, drawn, calm, cast } from './table.js';
import { on, grain } from './goban.js';

const CELL = .49, W = CELL * 8 + .36, H = .2, SLIDE = .34, V = THREE.Vector3;

// ---------- pieces, in squares: everything is turned on a lathe, except the knight's head ----------
function join(parts) { // one geometry per piece. A part is [geometry, shade]
  const out = new THREE.BufferGeometry(), lists = { position: [], normal: [], color: [] };
  for (const [g, shade = 1] of parts) {
    const flat = g.index ? g.toNonIndexed() : g;
    for (const k of ['position', 'normal']) for (const x of flat.attributes[k].array) lists[k].push(x);
    for (let i = 0; i < flat.attributes.position.array.length; i++) lists.color.push(shade);
  }
  for (const [k, list] of Object.entries(lists)) out.setAttribute(k, new THREE.Float32BufferAttribute(list, 3));
  return out;
}
const turned = (points, ...arc) => [new THREE.LatheGeometry(points.map(p => new THREE.Vector2(...p)), 36, ...arc)];
const ball = (r, y, x = 0, z = 0) => [new THREE.SphereGeometry(r, 18, 12).translate(x, y, z)];
const box = (w, h, d, y, shade) => [new THREE.BoxGeometry(w, h, d).translate(0, y, 0), shade];
const foot = k => [[0, 0], [.36, 0], [.375, .03], [.375, .07], [.35, .1], [.3, .12], [.31, .15], [.3, .18], [.25, .21]].map(([r, y]) => [r * k, y]);
const around = (n, f) => Array.from({ length: n }, (_, i) => f(i * Math.PI * 2 / n));
function horse() {
  const s = new THREE.Shape();
  s.moveTo(.25, .2);
  s.bezierCurveTo(.33, .55, .3, .95, .04, 1.1); // the mane
  s.lineTo(.03, 1.25); s.lineTo(-.07, 1.12); // an ear
  s.bezierCurveTo(-.17, 1.06, -.24, .92, -.37, .8); // forehead and nose
  s.bezierCurveTo(-.43, .74, -.41, .62, -.33, .61); // muzzle
  s.bezierCurveTo(-.27, .6, -.24, .67, -.14, .67); // mouth and jaw
  s.bezierCurveTo(-.02, .66, -.04, .56, -.11, .48); // throat
  s.bezierCurveTo(-.2, .39, -.25, .32, -.25, .2);
  return new THREE.ExtrudeGeometry(s, { depth: .13, bevelEnabled: true, bevelThickness: .06, bevelSize: .035, bevelSegments: 4, curveSegments: 14 }).translate(0, 0, -.065);
}
const SHAPES = [null,
  [turned([...foot(.84), [.15, .33], [.105, .48], [.1, .54], [.17, .575], [.17, .6], [.09, .63], [0, .63]]), ball(.16, .74)],
  [turned([...foot(.97), [.25, .25], [0, .25]]), [horse()], ...[-1, 1].map(z => [new THREE.SphereGeometry(.026, 10, 8).translate(-.14, .95, z * .125), .12])],
  [turned([...foot(.92), [.19, .32], [.125, .55], [.11, .7], [.19, .745], [.19, .77], [.1, .8], [.15, .88], [.18, .97], [.165, 1.07], [.1, 1.19], [.045, 1.24], [0, 1.25]]), ball(.05, 1.28),
    [new THREE.BoxGeometry(.03, .16, .2).rotateZ(-.6).translate(.105, 1.08, 0), .12]],
  [turned([...foot(1), [.23, .3], [.19, .5], [.185, .66], [.26, .73], [.275, .77], [.275, .85], [.17, .85], [.16, .78], [0, .78]]), ...around(5, a => turned([[.175, .84], [.275, .84], [.275, .96], [.175, .96], [.175, .84]], a, .85))],
  [turned([...foot(1.05), [.23, .32], [.145, .6], [.12, .86], [.21, .91], [.21, .94], [.125, .97], [.14, 1.08], [.235, 1.29], [.22, 1.31], [.16, 1.27], [0, 1.27]]), ...around(8, a => ball(.045, 1.31, Math.cos(a) * .215, Math.sin(a) * .215)), ball(.075, 1.34)],
  [turned([...foot(1.08), [.24, .34], [.16, .64], [.135, .93], [.23, .98], [.23, 1.02], [.135, 1.05], [.155, 1.16], [.235, 1.35], [.215, 1.4], [.1, 1.45], [0, 1.46]]), box(.075, .27, .06, 1.56), box(.2, .075, .06, 1.6)],
].map(parts => parts && join(parts));
const LOOK = [[0xe3bd7d, .38], [0x2b1611, .3]].map(([color, roughness]) => new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: .5, clearcoatRoughness: .25, vertexColors: true }));

const group = new THREE.Group();
group.visible = false;
scene.add(group);
const add = m => { group.add(m); return m; };
const pieces = LOOK.map(look => SHAPES.map(shape => {
  if (!shape) return null;
  const m = add(new THREE.InstancedMesh(shape, look, 10)); // nine queens at most
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  m.boundingSphere = new THREE.Sphere(new V(), 40);
  m.squares = [];
  return m;
}));

// ---------- the board ----------
const top = drawn(1600, 1600, (g, w) => {
  const unit = w / W, edge = (W / 2 - CELL * 4) * unit, size = CELL * unit;
  grain(g, w, w);
  g.fillStyle = '#4a2413d8'; g.fillRect(0, 0, w, w);
  g.save(); g.beginPath(); g.rect(edge, edge, size * 8, size * 8); g.clip(); grain(g, w, w); g.restore();
  for (let i = 0; i < 64; i++) if ((i + (i >> 3)) & 1) { g.fillStyle = `rgba(${94 + i * 7 % 5},${50 + i * 5 % 4},25,.88)`; g.fillRect(edge + (i & 7) * size, edge + (i >> 3) * size, size, size); }
  else { g.fillStyle = '#fff0cf40'; g.fillRect(edge + (i & 7) * size, edge + (i >> 3) * size, size, size); }
  g.strokeStyle = '#d9b27c'; g.lineWidth = 5; g.strokeRect(edge - 7, edge - 7, size * 8 + 14, size * 8 + 14);
  g.fillStyle = '#e8cf9f'; g.font = '600 40px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const turn of [0, Math.PI]) { // each player can read their own side
    g.save(); g.translate(w / 2, w / 2); g.rotate(turn); g.translate(-w / 2, -w / 2);
    for (let i = 0; i < 8; i++) { const k = turn ? 7 - i : i, at = edge + (i + .5) * size; g.fillText('abcdefgh'[k], at, w - edge / 2 + 2); g.fillText(8 - k, edge / 2 - 2, at); }
    g.restore();
  }
});
const rim = new THREE.MeshPhysicalMaterial({ color: 0x4a2413, roughness: .45, clearcoat: .5, clearcoatRoughness: .3 });
const block = add(new THREE.Mesh(new THREE.BoxGeometry(W, H, W), [rim, rim, new THREE.MeshPhysicalMaterial({ map: top, roughness: .42, clearcoat: .35, clearcoatRoughness: .35 }), rim, rim, rim]));
block.position.y = H / 2;
block.castShadow = block.receiveShadow = true;

const flat = (shape, color, opacity, most) => { const m = add(new THREE.InstancedMesh(shape.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }), most)); m.frustumCulled = false; m.count = 0; return m; };
const square = () => new THREE.PlaneGeometry(CELL, CELL), glow = flat(square(), 0xf2c230, .34, 2), alarm = flat(square(), 0xe01818, .55, 1), chosen = flat(square(), 0x4fc46a, .45, 1);
const DOT = .17, dots = flat(new THREE.CircleGeometry(CELL * DOT, 24), 0x1c8a3c, .7, 32), rings = flat(new THREE.RingGeometry(CELL * .4, CELL * .49, 36), 0xc8202c, .75, 32);

dots.material.depthTest = false; // a tall piece must not hide where you can go
dots.renderOrder = 5;

// ---------- what's on it ----------
let spec = null, can = null, picked = -1, slides = new Map(), gone = [], clock = 0, finish = 0, drag = null, dropped = null;
const M = new THREE.Matrix4(), POS = new V(), Q = new THREE.Quaternion(), S = new V(), UP = new V(0, 1, 0);
const spot = i => { const k = spec.flip ? -1 : 1; return [((i & 7) - 3.5) * CELL * k, ((i >> 3) - 3.5) * CELL * k]; };
const mine = i => spec.cells[i] * spec.mine > 0;
function put(p, i, x, y, z) {
  const black = p < 0, k = Math.abs(p), m = pieces[+black][k], away = black === !spec.flip; // knights look across the board, a little to the side
  m.squares[m.count] = i;
  m.setMatrixAt(m.count++, M.compose(POS.set(x, y, z), Q.setFromAxisAngle(UP, k === 2 ? (away ? .55 : -.55) : k === 3 ? .5 : 0), S.setScalar(CELL)));
}
function lay(m, squares) {
  m.count = 0;
  for (const i of squares) { const [x, z] = spot(i); m.setMatrixAt(m.count++, M.makeTranslation(x, H + .003 + m.material.opacity * .002, z)); }
  m.instanceMatrix.needsUpdate = true;
}
function draw() {
  for (const list of pieces) for (const m of list) if (m) m.count = 0;
  const t = finish ? Math.min(1, clock / SLIDE) : 1, e = t * t * (3 - 2 * t);
  spec.cells.forEach((p, i) => {
    if (!p) return;
    let [x, z] = spot(i), y = H;
    if (slides.has(i)) {
      const [fx, fz] = slides.get(i);
      y += Math.sin(Math.PI * e) * (Math.abs(p) === 2 ? .75 : .12);
      [x, z] = [fx + (x - fx) * e, fz + (z - fz) * e];
    }
    if (drag?.moved && drag.at === i) [x, y, z] = [drag.x, H + .22, drag.z];
    else if (picked === i) y += .07;
    put(p, i, x, y, z);
  });
  if (t < .8) for (const [p, i] of gone) put(p, -1, spot(i)[0], H, spot(i)[1]);
  for (const list of pieces) for (const m of list) if (m) m.instanceMatrix.needsUpdate = true;
  const to = [...can ?? []].filter(i => !mine(i));
  lay(glow, spec.last ?? []);
  lay(alarm, spec.check >= 0 ? [spec.check] : []);
  lay(chosen, picked >= 0 ? [picked] : []);
  lay(dots, to.filter(i => !spec.cells[i]));
  lay(rings, to.filter(i => spec.cells[i]));
}

// { cells, last: [from, to], check: the square of a king in check or -1, mine: 1 or -1, flip, at: [x, z], scale } or null to put it away
function setBoard(next) {
  group.visible = !!next;
  const old = spec;
  spec = next;
  if (!next) return wake();
  slides = new Map();
  gone = [];
  if (old && !old.at && !next.at && !calm && old.flip === next.flip) {
    const left = [], changed = next.cells.flatMap((p, i) => p !== old.cells[i] ? [i] : []);
    if (changed.length < 5) { // one move, not a new position
      for (const i of changed) if (old.cells[i] && !next.cells[i]) left.push(i);
      for (const i of changed) {
        const p = next.cells[i];
        if (p) { const k = Math.max(left.findIndex(x => old.cells[x] === p), left.findIndex(x => old.cells[x] === Math.sign(p))), [from] = k < 0 ? [] : left.splice(k, 1); if (from !== undefined) slides.set(i, dropped?.to === i ? dropped.from : spot(from)); } // a new queen comes from where the pawn was
        if (p && old.cells[i]) gone.push([old.cells[i], i]);
      }
      for (const i of left) gone.push([old.cells[i], i]);
    }
  }
  dropped = null;
  clock = 0;
  finish = slides.size ? SLIDE : 0;
  block.rotation.y = next.flip ? Math.PI : 0;
  const [x, z] = next.at ?? [0, 0];
  group.position.set(x, 0, z);
  group.scale.setScalar(next.scale ?? 1);
  draw();
  wake();
}
ticks.push(dt => {
  if (!spec || clock >= finish) return false;
  clock += dt;
  if (clock >= finish) { snap(.4, 900); if (gone.length) snap(.3, 1700); }
  draw();
  return clock < finish;
});

// ---------- choosing and dragging ----------
function aim(squares, _, at = -1) {
  if (!squares && !can) return;
  [can, picked] = [squares, at];
  if (!can) drag = null;
  if (spec) draw();
  wake();
}
const ray = new THREE.Raycaster(), plane = new THREE.Plane(UP, -H), hit = new V();
function under(e) { // the square you point at: a dot, or the piece you can see there, or the square itself
  cast(e, ray);
  const k = spec.flip ? -1 : 1, floor = ray.ray.intersectPlane(plane, hit), u = hit.x * k / CELL + 4, v = hit.z * k / CELL + 4, x = Math.floor(u), y = Math.floor(v);
  const on = !floor || x < 0 || y < 0 || x > 7 || y > 7 ? -1 : y * 8 + x;
  if (can.has(on) && !spec.cells[on] && Math.hypot(u - x - .5, v - y - .5) < DOT * 1.3) return on; // right on a dot
  const seen = ray.intersectObjects(pieces.flat().filter(m => m?.count), false)[0], i = seen ? seen.object.squares[seen.instanceId] : -1;
  return can.has(i) ? i : on;
}
canvas.addEventListener('pointerdown', e => {
  if (!can || !spec) return;
  const at = under(e);
  if (!can.has(at) || !mine(at)) return;
  drag = { at, x: 0, z: 0, sx: e.clientX, sy: e.clientY, moved: false };
  canvas.setPointerCapture(e.pointerId);
  if (at !== picked) on.point(at, true);
});
canvas.addEventListener('pointermove', e => {
  if (!can || !spec) return;
  if (!drag) { if (e.pointerType === 'mouse') canvas.style.cursor = can.has(under(e)) ? 'pointer' : ''; return; }
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 9) return;
  cast(e, ray);
  if (!ray.ray.intersectPlane(plane, hit)) return;
  Object.assign(drag, { moved: true, x: hit.x, z: hit.z });
  draw();
  wake();
});
function release(e) {
  if (!can || !spec) return;
  const from = drag, at = e.type === 'pointerup' ? under(e) : -1;
  drag = null;
  if (can.has(at) && !mine(at)) {
    if (from?.moved) dropped = { to: at, from: [from.x, from.z] };
    return on.point(at, true);
  }
  if (from?.moved) { draw(); wake(); }
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
export const chessBoard = { setBoard, aim };

// The notepad for the paper games: a page with a hand-drawn grid, with dots, or empty to draw on, and a coloured pencil for every player that really draws.
import * as THREE from '../vendor/three.js';
import { scene, canvas, ticks, wake, snap, drawn, calm, isPortrait, cast } from './table.js';
import { on } from './goban.js';
import { sides, ends } from './games/dots.js';
import { COLORS, RUBBER, SIZES } from './games/sketch.js';

const W = 4.2, D = 4.5, TOP = .1, PX = 1024, PY = Math.round(PX * D / W), UNIT = W / PX, GRID = 940; // the page in table units, and in pixels
const shake = n => { const x = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x) - .5; };
const loop = (n, at) => Array.from({ length: n + 1 }, (_, i) => at(i / n));
const heart = t => [.98 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16.5];
const SHAPES = [ // name, colour, and the strokes, with corners between -1 and 1
  ['cross', '#1f4fb0', [[-.85, -.9], [.85, .9]], [[.85, -.9], [-.85, .9]]],
  ['circle', '#c62a2a', loop(34, t => [Math.cos(-1.9 - t * 6.6) * (.9 + t * .06), Math.sin(-1.9 - t * 6.6) * (.9 + t * .06)])],
  ['triangle', '#1b8443', [[0, -.95], [.95, .75], [-.95, .75], [.03, -1]]],
  ['square', '#d8740c', [[-.8, -.8], [.8, -.8], [.8, .8], [-.8, .8], [-.8, -.86]]],
  ['star', '#7a35b0', loop(5, t => [Math.sin(t * 5 * 2.5133), .06 - Math.cos(t * 5 * 2.5133)])],
  ['heart', '#d4388a', loop(36, t => heart(t * 6.2832))],
  ['diamond', '#7a4a21', [[0, -1], [.78, 0], [0, 1], [-.78, 0], [.04, -1.03]]],
  ['zigzag', '#26262c', [[-.95, .6], [-.48, -.7], [0, .6], [.48, -.7], [.95, .6]]],
];
export const MARKS = SHAPES.map(([name]) => name);

// A hand-drawn way through these corners: a little bent, and never quite the same.
function trace(corners, x, y, r, seed) {
  const untidy = corners.length > 9 ? .02 : .1, at = corners.map(([a, b], i) => [x + (a + shake(seed + i) * untidy) * r, y + (b + shake(seed + i + 50) * untidy) * r]), out = [at[0]];
  for (let i = 1; i < at.length; i++) {
    const [ax, ay] = at[i - 1], dx = at[i][0] - ax, dy = at[i][1] - ay, steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 12)), bow = shake(seed + i + 90) * .05;
    for (let k = 1; k <= steps; k++) { const t = k / steps, off = Math.sin(Math.PI * t) * bow; out.push([ax + dx * t - dy * off, ay + dy * t + dx * off]); }
  }
  return out;
}
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const along = (way, part) => { const n = part * (way.length - 1), i = Math.min(Math.floor(n), way.length - 2); return mix(way[i], way[i + 1], n - i); };
function pencil(g, { way, color, wide, tint }, part = 1, faint = 1) { // three passes, like a real lead that wears unevenly
  if (tint) { g.fillStyle = color; g.globalAlpha = .13 * part; g.fillRect(...tint); } // a won box
  const whole = Math.floor(part * (way.length - 1)), end = along(way, part);
  g.strokeStyle = color;
  g.lineCap = g.lineJoin = 'round';
  for (const [off, size, alpha] of [[0, 1, .78], [.24, .5, .5], [-.27, .4, .5]]) {
    const o = off * wide;
    g.globalAlpha = alpha * faint;
    g.lineWidth = size * wide;
    g.beginPath();
    g.moveTo(way[0][0] + o, way[0][1] - o);
    for (let i = 1; i <= whole; i++) g.lineTo(way[i][0] + o, way[i][1] - o);
    g.lineTo(end[0] + o, end[1] - o);
    g.stroke();
  }
  g.globalAlpha = 1;
}

const icons = [];
export function icon(seat) { // a player's mark as a small picture, for the score card
  if (!icons[seat]) {
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), [, color, ...strokes] = SHAPES[seat];
    strokes.forEach(s => pencil(c.getContext('2d'), { way: trace(s, 32, 32, 23, 3), color, wide: 8 }));
    icons[seat] = c.toDataURL();
  }
  return icons[seat];
}

// ---------- the pad ----------
const sheet = () => Object.assign(document.createElement('canvas'), { width: PX, height: PY }).getContext('2d');
const blank = sheet(), grain = sheet(), still = sheet(); // still: everything that's already drawn
blank.fillStyle = '#f6f2e6';
blank.fillRect(0, 0, PX, PY);
blank.strokeStyle = '#7fa3cf';
blank.globalAlpha = .28;
for (let i = 1; i < 35; i++) { blank.beginPath(); blank.moveTo(i * 32 - 16, 0); blank.lineTo(i * 32 - 16, PY); blank.moveTo(0, i * 32 - 12); blank.lineTo(PX, i * 32 - 12); blank.stroke(); }
grain.fillStyle = '#f6f2e6'; // tiny gaps where the lead skips over the paper
for (let i = 0; i < 30000; i++) { grain.globalAlpha = .25 + Math.random() * .5; grain.fillRect(Math.random() * PX, Math.random() * PY, 1 + Math.random() * 1.6, 1 + Math.random() * 1.6); }

const group = new THREE.Group();
group.visible = false;
scene.add(group);
const add = (geometry, material, parent = group) => {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
};
let page, torn; // what's drawn on the page you see, and on the one being torn off
const matte = map => // white paper picks up light from everywhere, so shadows on it stay soft
   new THREE.MeshPhysicalMaterial({ map, roughness: .95, specularIntensity: .2, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .16 });
const face = matte(drawn(PX, PY, g => { page = g; })), old = matte(drawn(PX, PY, g => { torn = g; }));
const edge = matte(drawn(8, 64, g => { for (let i = 0; i < 64; i++) { g.fillStyle = i % 4 ? '#ece6d6' : '#b9b2a0'; g.fillRect(0, i, 8, 1); } }));
add(new THREE.BoxGeometry(W, TOP, D), [edge, edge, face, edge, edge, edge]).position.y = TOP / 2;
const loose = add(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), old);

const THIN = .07, wood = new THREE.MeshPhysicalMaterial({ color: 0xd9b27c, roughness: .8 });
const parts = [[.07, .07, 1.7, 6, 1.13], [.07, .022, .2, 6, .18], [.022, .004, .08, 8, .04]].map(([a, b, h, n, y]) => new THREE.CylinderGeometry(a, b, h, n).translate(0, y, 0));
const pencils = [...SHAPES, ['any', '#26262c']].map(([, color]) => { // the tip is at the origin. The last one takes the colour of whoever draws a picture
  const p = new THREE.Group(), paint = new THREE.MeshPhysicalMaterial({ color, roughness: .4, clearcoat: .6, clearcoatRoughness: .3 });
  parts.forEach((shape, i) => add(shape, i === 1 ? wood : paint, p));
  group.add(p);
  return Object.assign(p, { paint });
});
const crayon = pencils.pop();

// ---------- what's on the page ----------
const REACH = .24, GAP = .07, TEAR = .55;
let spec = null, fresh = [], clock = 0, finish = 0, slide = 1, scratch = 0; // fresh: the strokes being drawn now, each with a start and an end
const V = THREE.Vector3, UP = new V(0, 1, 0), WRITING = new V(.5, .85, .5).normalize();
const cell = () => GRID / spec.size;
const middle = at => [PX / 2 - GRID / 2 + (at % spec.size + .5) * cell(), PY / 2 - GRID / 2 + ((at / spec.size | 0) + .5) * cell()];
const width = () => spec.lines ? Math.max(3.5, Math.min(13, cell() * .065)) : Math.max(6, Math.min(16, cell() * .055));
const marks = (seat, at) => { // in a square
  const [, color, ...strokes] = SHAPES[seat], [x, y] = middle(at), c = cell(), tint = spec.lines && [x - c * .46, y - c * .46, c * .92, c * .92];
  return strokes.map((s, i) => ({ way: trace(s, x, y, c * (tint ? .27 : .31), spec.round * 97 + at * 7 + i), color, wide: width(), ...(tint && !i && { tint }) }));
};
const dot = ([x, y]) => [PX / 2 - GRID / 2 + x * cell(), PY / 2 - GRID / 2 + y * cell()];
const between = (seat, at) => { // a line from one dot to the next
  const [a, b] = ends(spec.size, at).map(dot), c = cell();
  return [{ way: trace([[(a[0] - b[0]) / c / 2, (a[1] - b[1]) / c / 2], [(b[0] - a[0]) / c / 2, (b[1] - a[1]) / c / 2]], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, c, at * 3), color: SHAPES[seat][1], wide: width() * 1.15 }];
};
const onPage = ([x, y]) => new V((x - PX / 2) * UNIT, TOP, (y - PY / 2) * UNIT);

function rest(i) { // the pencils lie in a row: beside the page, or above it on a tall screen
  if (spec.at) return [new V(-.3, TOP + THIN, 1.3), new V(.8, 0, -.5).normalize()];
  const skew = shake(i + 7) * .1;
  return isPortrait() ? [new V(.75 + shake(i) * .3, THIN, -2.5 - i * .155), new V(-1, 0, skew).normalize()] : [new V(2.55 + i * .2, THIN, -.5 + shake(i) * .3), new V(skew, 0, 1).normalize()];
}
const ease = t => t * t * (3 - 2 * t);
const hop = (a, b, t, high) => { const p = a.clone().lerp(b, ease(t)); p.y += Math.sin(Math.PI * t) * high; return p; };
function drawingPose(home, flat) { // where the pencil that's drawing is now, and which way it leans
  let from = home, lean = flat, start = 0;
  for (const s of fresh) {
    const t = (clock - start) / (s.start - start);
    if (clock < s.start) return [hop(from, onPage(s.way[0]), t, start ? .12 : .5), lean.clone().lerp(WRITING, t).normalize()];
    if (clock < s.end) return [onPage(along(s.way, (clock - s.start) / (s.end - s.start))), WRITING];
    [from, lean, start] = [onPage(s.way.at(-1)), WRITING, s.end];
  }
  const t = Math.min(1, (clock - start) / (finish - start));
  return [hop(from, home, t, .5), WRITING.clone().lerp(flat, t).normalize()];
}
function tear() { // the old page flies off
  loose.visible = slide < 1;
  loose.position.set(-9 * slide * slide, TOP + .01 + Math.sin(Math.PI * slide) * .8, slide * .6);
  loose.rotation.z = slide * .5;
}
function draw() {
  crayon.visible = !!spec.ops && !spec.mine;
  if (spec.ops) return drawSketch();
  page.drawImage(still.canvas, 0, 0);
  for (const s of fresh) if (clock > s.start) pencil(page, s, Math.min(1, (clock - s.start) / (s.end - s.start)));
  const at = can?.has(hover) ? hover : can?.has(picked) ? picked : -1;
  if (at >= 0 && clock >= finish) (spec.lines ? between : marks)(who, at).forEach(s => {
    if (spec.lines) pencil(page, { ...s, color: '#ffcf3f', wide: Math.max(32, cell() * .2) }, 1, .75); // easy to find on a huge page
    pencil(page, s, 1, spec.lines ? .7 : .35);
  });
  page.drawImage(grain.canvas, 0, 0);
  face.map.needsUpdate = true;
  tear();
  const artist = clock < finish ? (spec.lines ?? spec.cells)[spec.last] - 1 : -1;
  pencils.forEach((p, i) => {
    p.visible = spec.at ? i === 0 : i < spec.players;
    if (!p.visible) return;
    const lying = rest(i), [tip, lean] = i === artist ? drawingPose(...lying) : lying;
    p.position.copy(tip);
    p.quaternion.setFromUnitVectors(UP, lean);
  });
}

// { size, cells, last, line, round, players, at: [x, z], scale, lines, pace } or null to put it away. With lines, it's dots and boxes
const used = s => (s.lines ?? s.cells).some(Boolean);
function setBoard(next) {
  if (next?.ops) return setSketch(next);
  const before = spec?.at || spec?.ops ? null : spec, newPage = before && (before.round !== next?.round || (used(before) && !used(next)));
  group.visible = !!next;
  spec = next;
  if (!next) return wake();
  slide = newPage && !calm ? 0 : 1;
  if (!slide) { torn.drawImage(page.canvas, 0, 0); old.map.needsUpdate = true; }
  const animate = before && !newPage && !calm, done = [], wide = Math.max(4, width() * .7), lists = next.lines ? [['lines', between], ['cells', marks]] : [['cells', marks]];
  const goesOn = before && !newPage && !before.line && before.size === next.size && !before.lines === !next.lines && lists.every(([k]) => before[k].every((c, at) => !c || next[k][at] === c)); // then only what's new has to be drawn
  if (goesOn) done.push(...fresh);
  fresh = [];
  if (!goesOn && !next.lines) for (let i = 1; i < next.size; i++) for (const upright of [true, false]) { // the grid
    const seed = next.round * 31 + i * 2 + upright, off = i * cell() - GRID / 2, way = loop(70, t => [off + Math.sin(t * 5 + seed) * 2 + shake(seed) * 7 * (t - .5), (t - .5) * GRID]);
    done.push({ way: way.map(([a, b]) => upright ? [PX / 2 + a, PY / 2 + b] : [PX / 2 + b, PY / 2 + a]), color: '#4c4c55', wide });
  }
  for (const [k, strokes] of lists) next[k].forEach((c, at) => { if (c && !(goesOn && before[k][at])) (animate && !before[k]?.[at] ? fresh : done).push(...strokes(c - 1, at)); });
  if (next.line) {
    const a = middle(next.line[0]), b = middle(next.line.at(-1)), past = cell() * .36 / Math.hypot(b[0] - a[0], b[1] - a[1]);
    (animate && !before.line ? fresh : done).push({ way: trace([mix(a, b, -past), mix(a, b, 1 + past)], 0, 0, 1, 5), color: SHAPES[next.cells[next.line[0]] - 1][1], wide: width() * 1.5 });
  }
  let t = REACH;
  for (const s of fresh) {
    s.start = t;
    s.end = t + Math.max(.1, Math.min(.42, s.way.length / 160));
    t = s.end + GAP;
  }
  clock = 0;
  finish = fresh.length ? t + REACH : 0;
  if (!goesOn) {
    still.drawImage(blank.canvas, 0, 0);
    still.fillStyle = '#3c3c46';
    if (next.lines) for (let i = 0; i < (next.size + 1) ** 2; i++) { still.beginPath(); still.arc(...dot([i % (next.size + 1), i / (next.size + 1) | 0]), width() * .95 + shake(i), 0, 7); still.fill(); }
  }
  done.forEach(s => pencil(still, s));
  const [x, z] = next.at ?? [0, 0];
  group.position.set(x, 0, z);
  group.scale.setScalar(next.scale ?? 1);
  hover = -1;
  draw();
  wake();
}
ticks.push(dt => {
  if (spec?.ops) return sketching(dt);
  if (!spec || (clock >= finish && slide >= 1)) return false;
  if (slide < 1) {
    if (!slide) snap(.3, 2600);
    slide = Math.min(1, slide + dt / TEAR);
  } else {
    clock += dt * (spec.pace ?? 1);
    if (fresh.some(s => clock > s.start && clock < s.end) && (scratch += dt) > .045) { scratch = 0; snap(.06, 3600); }
  }
  draw();
  return clock < finish || slide < 1;
});

// ---------- an empty page to draw a picture on ----------
// spec: { ops, round, mine }. ops is a list that only grows; see games/sketch.js for what's in it. Your own lines appear at once, other people's as if they were drawn now.
const ink = sheet(), tool = { color: 0, size: 1 };
let strokes = [], read = [0, 0], rush = false, rested = 1, tip = null; // read: how far we are in ops. rested: how long since the last line moved
const thick = ({ color, size }) => SIZES[size] * (color === RUBBER ? 2.4 : 1);
function closeLine(g, s) { // from the last of those middles to the last point. It's not part of the line while that still goes on, or corners would get spikes
  const d = s?.dots;
  if (!(d?.length > 2)) return;
  g.globalCompositeOperation = s.color === RUBBER ? 'destination-out' : 'source-over';
  g.globalAlpha = 1;
  g.strokeStyle = COLORS[s.color] ?? '#000';
  g.lineCap = 'round';
  g.lineWidth = thick(s);
  g.beginPath();
  g.moveTo((d.at(-4) + d.at(-2)) / 2, (d.at(-3) + d.at(-1)) / 2);
  g.lineTo(d.at(-2), d.at(-1));
  g.stroke();
}
function paint({ color, size, dots }, from = 0) { // smoothly through the middle between each two points
  const wide = thick({ color, size }), n = dots.length / 2, x = i => dots[Math.max(0, i) * 2], y = i => dots[Math.max(0, i) * 2 + 1], mid = (f, i) => (f(i) + f(i - 1)) / 2;
  ink.globalCompositeOperation = color === RUBBER ? 'destination-out' : 'source-over';
  ink.strokeStyle = ink.fillStyle = COLORS[color] ?? '#000';
  ink.lineCap = ink.lineJoin = 'round';
  ink.lineWidth = wide;
  ink.beginPath();
  if (n === 1) { ink.arc(dots[0], dots[1], wide / 2, 0, 7); return ink.fill(); }
  const first = Math.max(1, from);
  ink.moveTo(first > 1 ? mid(x, first - 1) : x(0), first > 1 ? mid(y, first - 1) : y(0));
  for (let i = first; i < n; i++) ink.quadraticCurveTo(x(i - 1), y(i - 1), mid(x, i), mid(y, i));
  ink.stroke();
}
function repaint() {
  ink.globalCompositeOperation = 'source-over';
  ink.clearRect(0, 0, PX, PY);
  strokes.slice(strokes.findLastIndex(s => s.wipe) + 1).forEach(s => { paint(s); closeLine(ink, s); });
}
function follow(most) { // reads on in ops, for at most this many points
  for (; read[0] < spec.ops.length && most > 0; read = [read[0] + 1, 0]) {
    const [kind, ...n] = spec.ops[read[0]];
    if (kind === 'u' || kind === 'c') { if (kind === 'u') strokes.pop(); else strokes.push({ wipe: true }); repaint(); continue; }
    const spots = kind === 's' ? n.slice(2) : n, left = spots.slice(read[1]), part = left.slice(0, Math.max(1, Math.ceil(most)) * 2);
    if (kind === 's' && !read[1]) { closeLine(ink, strokes.at(-1)); strokes.push({ color: n[0], size: n[1], dots: [] }); }
    const now = strokes.at(-1);
    if (!now?.dots) continue;
    const had = now.dots.length / 2;
    now.dots.push(...part);
    paint(now, had);
    most -= part.length / 2;
    [tip, rested] = [part.slice(-2), 0];
    crayon.paint.color.set(COLORS[now.color] ?? '#f2a0a0');
    if (part.length < left.length) { read[1] += part.length; return; }
  }
}
const unread = () => spec.ops.slice(read[0]).reduce((sum, op) => sum + op.length / 2, -read[1] / 2);
function drawSketch() {
  const last = strokes.at(-1);
  if (last?.color === RUBBER) closeLine(ink, last);
  for (const { canvas } of [blank, ink]) page.drawImage(canvas, 0, 0);
  if (last?.color !== RUBBER) closeLine(page, last);
  page.drawImage(grain.canvas, 0, 0);
  face.map.needsUpdate = true;
  tear();
}
function setSketch(next) {
  const before = spec?.ops ? spec : null, same = before?.ops === next.ops;
  group.visible = true;
  pencils.forEach(p => { p.visible = false; });
  spec = next;
  if (!same) {
    slide = before && before.round !== next.round && !calm ? 0 : 1;
    if (!slide) { torn.drawImage(page.canvas, 0, 0); old.map.needsUpdate = true; }
    [strokes, read, rush, clock, finish, fresh] = [[], [0, 0], true, 0, 0, []];
    repaint();
  }
  group.position.set(0, 0, 0);
  group.scale.setScalar(1);
  canvas.style.cursor = next.mine ? 'crosshair' : '';
  if (!next.mine) down = null;
  draw();
  wake();
}
const lying = [new V(2.4, THIN, 1), new V(-.1, 0, -1).normalize()];
function sketching(dt) {
  const left = unread();
  if (left > 0) {
    follow(rush || spec.mine ? Infinity : Math.max(1, left * Math.min(1, dt / .11)));
    if (!spec.mine && (scratch += dt) > .05) { scratch = 0; snap(.05, 3600); }
  }
  rush = false;
  rested += dt;
  if (slide < 1) { if (!slide) snap(.3, 2600); slide = Math.min(1, slide + dt / TEAR); }
  const [spot, lean] = tip && rested < .7 ? [onPage(tip), WRITING] : lying, near = calm ? 1 : 1 - Math.exp(-dt * 22);
  crayon.position.lerp(spot, near);
  crayon.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(UP, lean), near);
  drawSketch();
  return left > 0 || slide < 1 || rested < .7 || (!spec.mine && crayon.position.distanceTo(spot) > .01);
}
let down = null; // the line you're drawing: null, or { last: [x, y] }, where last is null while you're off the page
function spotsOf(e) {
  return (e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]).map(c => {
    cast(c, ray);
    return ray.ray.intersectPlane(plane, hit) && [Math.round(hit.x / UNIT + PX / 2), Math.round(hit.z / UNIT + PY / 2)];
  }).map(p => p && p[0] >= 0 && p[1] >= 0 && p[0] <= PX && p[1] <= PY ? p : null);
}
function move(e) {
  for (const p of spotsOf(e)) {
    if (p && down.last && Math.hypot(p[0] - down.last[0], p[1] - down.last[1]) < 3) continue;
    if (p) on.ink(down.last ? ['m', ...p] : ['s', tool.color, tool.size, ...p]);
    down.last = p;
  }
  wake();
}
canvas.addEventListener('pointerdown', e => {
  if (!spec?.mine || down || e.button) return;
  canvas.setPointerCapture(e.pointerId);
  down = { last: null, id: e.pointerId };
  move(e);
});
canvas.addEventListener('pointermove', e => {
  if (spec?.mine) canvas.style.cursor = 'crosshair';
  if (down && spec?.mine && e.pointerId === down.id) move(e);
});
for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, e => { if (e.pointerId === down?.id) down = null; });

// ---------- choosing a square ----------
let can = null, who = 0, picked = -1, hover = -1;
function aim(cells, color = 0, chosen = -1) {
  if (!cells && !can) return;
  [can, who, picked] = [cells, color - 1, chosen];
  if (spec) draw();
  wake();
}
const ray = new THREE.Raycaster(), plane = new THREE.Plane(UP, -TOP), hit = new V();
function nearest(e) {
  cast(e, ray);
  if (!spec || !ray.ray.intersectPlane(plane, hit)) return -1;
  const px = (hit.x / UNIT + GRID / 2) / cell(), py = (hit.z / UNIT + GRID / 2) / cell(), x = Math.floor(px), y = Math.floor(py);
  if (spec.lines) { // the closest free side of the box you point at, or of the one at the edge
    const [i, j] = [x, y].map(k => Math.max(0, Math.min(spec.size - 1, k))), far = [py - j, i + 1 - px, j + 1 - py, px - i].map(Math.abs);
    const [at, away] = sides(spec.size, j * spec.size + i).map((l, k) => [l, far[k]]).filter(([l]) => can.has(l)).sort((a, b) => a[1] - b[1])[0] ?? [-1];
    return away < .6 && Math.hypot(px - i - .5, py - j - .5) < 1 ? at : -1;
  }
  return x < 0 || y < 0 || x >= spec.size || y >= spec.size ? -1 : y * spec.size + x;
}
canvas.addEventListener('pointermove', e => {
  if (!can || !spec) return;
  const at = nearest(e), over = can.has(at) ? at : -1;
  canvas.style.cursor = over < 0 ? '' : 'pointer';
  if (over === hover || (e.pointerType !== 'mouse' && !e.buttons)) return;
  hover = over;
  draw();
  wake();
});
canvas.addEventListener('pointerup', e => {
  const at = can ? nearest(e) : -1;
  if (e.pointerType !== 'mouse') hover = -1; // a finger doesn't stay over the page
  if (can?.has(at)) on.point(at, e.pointerType === 'mouse');
});
export const paper = { setBoard, aim, tool, wake };

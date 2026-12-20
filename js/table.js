// The 3D table: room light, felt, cards, coins. Knows nothing about any game's rules.
// 1 unit = 10 cm. A card lies flat facing up (+Y) with its top towards -Z.
import * as THREE from '../vendor/three.js';

const V3 = THREE.Vector3, Quat = THREE.Quaternion;
const X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1), TAU = Math.PI * 2;
const CARD_W = .63, CARD_H = .915, CARD_T = .0035, MAX_CARDS = 220, FELT_R = 5;
const coarse = matchMedia('(pointer: coarse)').matches;
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const turn = (axis, a) => new Quat().setFromAxisAngle(axis, a);
// Stable small untidiness in -.5 .. .5, so cards don't twitch between redraws.
const jitter = n => { const x = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x) - .5; };

// ---------- room, light, table ----------
export const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0705);
export const camera = new THREE.PerspectiveCamera(36, 1, 1.5, 60);
let portrait = false, stage = 'cards';
const room = { left: 0, top: 0 }; // kept free beside or above the table, for a lesson
const wide = () => innerWidth - room.left, high = () => innerHeight - room.top;
const low = e => e.clientY - room.top > high() * .68; // over your own hand
export const cast = (e, ray) => ray.setFromCamera(new THREE.Vector2((e.clientX - room.left) / wide() * 2 - 1, 1 - (e.clientY - room.top) / high() * 2), camera);

let lit = false; // the first picture waits for the light, or everything would have to be prepared twice
const light = () => { if (!lit) { lit = true; wake(); } };
setTimeout(light, 2500); // unless it's slow
new THREE.HDRLoader().load('assets/room.hdr', t => {
  t.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = t;
  scene.environmentIntensity = .8;
  wake();
  light();
}, undefined, light);

const lamp = new THREE.SpotLight(0xffe8cc, 600, 0, .78, .9, 2);
lamp.position.set(-2.2, 12, -2.4);
lamp.castShadow = true;
lamp.shadow.mapSize.setScalar(coarse ? 1024 : 2048);
lamp.shadow.camera.near = 5;
lamp.shadow.camera.far = 18;
lamp.shadow.bias = -.0004;
lamp.shadow.normalBias = .02;
lamp.shadow.radius = 5;
scene.add(lamp, lamp.target);

const textures = new THREE.TextureLoader();
function tex(name, repeat = [1, 1], isColor = false) {
  const t = textures.load(`assets/${name}.webp`, wake);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function solid(geometry, material, y = 0) {
  const m = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial(material));
  m.position.y = y;
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  return m;
}

solid(new THREE.CircleGeometry(FELT_R + .2, 96).rotateX(-Math.PI / 2), {
  map: tex('felt', [4, 4], true), normalMap: tex('felt_n', [4, 4]), normalScale: new THREE.Vector2(.9, .9),
  color: 0x2aa06a, roughness: 1, sheen: .6, sheenColor: 0x3f8f68, sheenRoughness: .6,
});
solid(new THREE.TorusGeometry(FELT_R + .03, .035, 12, 160).rotateX(Math.PI / 2),
  { color: 0xc9b184, metalness: 1, roughness: .34 }, .02);
solid(new THREE.TorusGeometry(FELT_R + .5, .46, 28, 160).rotateX(Math.PI / 2).scale(1, .62, 1), {
  map: tex('leather', [26, 2], true), normalMap: tex('leather_n', [26, 2]), normalScale: new THREE.Vector2(1.2, 1.2),
  color: 0xb98a66, roughness: .5, clearcoat: .15, clearcoatRoughness: .5,
}, .04);
const edge = [[.9, -.5], [.9, .1], [.95, .17], [1.05, .2], [1.45, .2], [1.56, .16], [1.6, .06], [1.6, -.5]];
solid(new THREE.LatheGeometry(edge.map(([r, y]) => new THREE.Vector2(FELT_R + r, y)), 160), {
  map: tex('wood', [10, 1], true), roughnessMap: tex('wood_r', [10, 1]),
  color: 0x8f5a3a, roughness: .7, clearcoat: .7, clearcoatRoughness: .18, side: THREE.DoubleSide,
});
solid(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
  { map: tex('wood', [9, 9], true), color: 0x6a4630, roughness: .8 }, -7.4);

// ---------- cards: one instanced mesh, so the whole deck is a single draw call ----------
function cardGeometry() {
  const r = .042, W = CARD_W / 2, H = CARD_H / 2, COLS = 8;
  const top = [0, 1, 2, 3, 4].map(i => {
    const a = i * Math.PI / 8;
    return [-(H - r + r * Math.cos(a)), W - r + r * Math.sin(a)];
  });
  const rows = [...top, [-(H - r) / 2, W], [0, W], [(H - r) / 2, W], ...top.map(([z, w]) => [-z, w]).reverse()];
  const pos = [], nor = [], uv = [], side = [], idx = [];
  const add = (x, y, z, n, s) => {
    pos.push(x, y, z); nor.push(...n); uv.push(x / CARD_W + .5, .5 - z / CARD_H); side.push(s);
    return side.length - 1;
  };
  for (const s of [0, 1]) {
    const y = s ? -CARD_T / 2 : CARD_T / 2, n = [0, s ? -1 : 1, 0];
    const grid = rows.map(([z, w]) => Array.from({ length: COLS + 1 }, (_, c) => add(w * (c / COLS * 2 - 1), y, z, n, s)));
    for (let i = 0; i < rows.length - 1; i++) for (let c = 0; c < COLS; c++) {
      const [a, b, d, e] = [grid[i][c], grid[i + 1][c], grid[i + 1][c + 1], grid[i][c + 1]];
      idx.push(...(s ? [a, d, b, a, e, d] : [a, b, d, a, d, e]));
    }
  }
  const rim = [...rows.map(([z, w]) => [w, z]), ...[...rows].reverse().map(([z, w]) => [-w, z])];
  rim.forEach(([x, z], i) => {
    const [x2, z2] = rim[(i + 1) % rim.length], l = Math.hypot(x2 - x, z2 - z) || 1;
    const n = [(z2 - z) / l, 0, -(x2 - x) / l], t = CARD_T / 2;
    const [a, b, c, d] = [add(x, t, z, n, 2), add(x, -t, z, n, 2), add(x2, -t, z2, n, 2), add(x2, t, z2, n, 2)];
    idx.push(a, c, b, a, d, c);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  g.setAttribute('aFace', new THREE.InstancedBufferAttribute(new Float32Array(MAX_CARDS), 1));
  g.setAttribute('aBend', new THREE.InstancedBufferAttribute(new Float32Array(MAX_CARDS), 1));
  g.setAttribute('aLit', new THREE.InstancedBufferAttribute(new Float32Array(MAX_CARDS), 1));
  g.setIndex(idx);
  return g;
}

const cardMaterial = new THREE.MeshPhysicalMaterial({
  roughness: .55, clearcoat: .12, clearcoatRoughness: .4,
});
const faces = tex('faces', [1, 1], true), back = tex('back', [1, 1], true);
cardMaterial.onBeforeCompile = s => {
  s.uniforms.faces = { value: faces };
  s.uniforms.back = { value: back };
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>
      attribute float aSide, aFace, aBend, aLit; varying vec2 vCard; varying float vSide, vFace, vLit;`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      objectNormal.x -= objectNormal.y * aBend * 20.16 * position.x;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.y += aBend * (position.x * position.x * 10.08 - .5);
      vCard = uv; vSide = aSide; vFace = aFace; vLit = aLit;`)
    .replace('#include <project_vertex>', `#include <project_vertex>
      if (aSide > 1.5) gl_Position.z += .0005 * gl_Position.w; // paper-thin edges must not bleed through the card above`);
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>
      uniform sampler2D faces, back; varying vec2 vCard; varying float vSide, vFace, vLit;`)
    .replace('#include <map_fragment>', `
      vec2 m = (vCard - .5) * vec2(1.13, 1.09) + .5, q = mix(vec2(.012), vec2(.988), m); // trims the printed outline and leaves a white edge
      float f = floor(vFace + .5), suit = floor(f / 13.);
      vec3 faceCol = texture2D(faces, (vec2(f - suit * 13., 3. - suit) + q) / vec2(13., 4.)).rgb;
      if (m != clamp(m, 0., 1.)) faceCol = vec3(1.);
      vec3 backCol = texture2D(back, vCard).rgb;
      diffuseColor.rgb *= vSide < .5 ? faceCol : vSide < 1.5 ? backCol : vec3(.82, .79, .72);`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * vLit * .95; // reading light on the cards you hold`);
};
const cards = new THREE.InstancedMesh(cardGeometry(), cardMaterial, MAX_CARDS);
cards.castShadow = cards.receiveShadow = true;
cards.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
cards.customDepthMaterial.onBeforeCompile = s => { // cards held up to the camera don't shade the table
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nif (aLit > .5) gl_Position = vec4(2., 2., 2., 1.);');
};
cards.frustumCulled = false;
cards.boundingSphere = new THREE.Sphere(new V3(), 40); // cards move every frame; never cull a raycast
cards.count = 0;
scene.add(cards);

const bodies = [];
const white = new THREE.Color(1, 1, 1), dim = new THREE.Color(.42, .4, .38);

function newBody() {
  const b = {
    face: null, shown: 0, zone: null, t: 1, dur: 0, arc: 0, bend: 0, lift: 0, lit: 0, up: false, dim: false, loud: false, held: null,
    pos: new V3(0, .1, -9), q: turn(Z, Math.PI), s: 1,
    from: { p: new V3(), q: new Quat(), s: 1 }, to: { p: new V3(0, .1, -9), q: turn(Z, Math.PI), s: 1, bend: 0 },
  };
  bodies.push(b);
  return b;
}

function send(b, pose, delay) {
  const to = { bend: 0, s: 1, ...pose };
  if (!b.held && b.to.p.distanceToSquared(to.p) < 1e-6 && b.to.q.angleTo(to.q) < 1e-3 && b.to.s === to.s) return;
  b.from = { p: b.pos.clone(), q: b.q.clone(), s: b.s };
  b.to = to;
  const far = b.pos.distanceTo(to.p);
  b.held = null;
  b.t = calm ? 1 : -delay;
  b.dur = calm ? 0 : .26 + Math.min(far, 8) * .045;
  b.arc = Math.min(.12 + far * .09, .6);
  b.loud = far > 1;
}

// zones: [{ id, cards: [face | null], pose: i => pose, from?: i => zoneId }]
// A null is a card we can't see. `from` says which zone a card that is new to this one came from.
let current = [];
export function arrange(zones, { stagger = 0 } = {}) {
  current = zones;
  const free = new Set(bodies), slots = [];
  const byFace = new Map(bodies.filter(b => b.face !== null).map(b => [b.face, b]));
  for (const z of zones) z.cards.forEach((face, i) => slots.push({ z, i, face, b: null }));
  const claim = (slot, b) => { if (b && free.delete(b)) slot.b = b; };
  const find = test => { for (const b of free) if (test(b)) return b; };
  for (const s of slots) if (s.face !== null) claim(s, byFace.get(s.face));
  for (const s of slots) if (!s.b) claim(s, find(b => b.zone === s.z.id && b.face === null));
  for (const s of slots) if (!s.b && s.z.from) claim(s, find(b => b.zone === s.z.from(s.i)));
  for (const s of slots) if (!s.b) {
    s.b = find(b => b.zone === 'stock') ?? find(() => true) ?? newBody();
    free.delete(s.b);
  }
  let n = 0;
  for (const { z, i, face, b } of slots) {
    const moved = b.zone !== z.id;
    b.face = face;
    if (face !== null) b.shown = face % 52; // a second pack looks the same
    b.zone = z.id;
    if (moved) b.up = false;
    send(b, z.pose(i), moved ? n++ * stagger : 0);
  }
  for (const b of free) bodies.splice(bodies.indexOf(b), 1);
  wake();
}

export const forget = () => bodies.forEach(b => { b.face = null; }); // before a reshuffle
export const dimCards = test => { bodies.forEach(b => { b.dim = test(b.face, b.zone); }); wake(); };
export const liftCards = test => { bodies.forEach(b => { b.up = b.zone === 'me' && test(b.face); }); wake(); };

// How far a card's lowest corner hangs below its middle, so nothing ever dips into the table.
function drop({ x, y, z, w }, s, bend) {
  const flat = Math.abs(1 - 2 * (x * x + z * z));
  return s * (Math.abs(x * y + z * w) * CARD_W + Math.abs(y * z - x * w) * CARD_H + flat * (CARD_T + bend) / 2);
}

// ---------- where things go. `at` is a seat's place round the table: 0 = you, .25 = right, .5 = opposite ----------
const reachX = () => portrait ? 2.5 : 4, reachZ = () => portrait ? 3.9 : 3.5;
export const isPortrait = () => portrait;

export function mine(i, n) {
  const d = 4, vh = 2 * d * Math.tan(camera.fov * Math.PI / 360), vw = vh * camera.aspect;
  const rows = portrait && n > 7 ? 2 : 1, per = Math.ceil(n / rows);
  const row = i / per | 0, k = i - row * per, count = row < rows - 1 ? per : n - per * (rows - 1);
  const h = vh * (portrait ? .17 : .25), w = h * CARD_W / CARD_H;
  const step = Math.min(w * (portrait ? .8 : .5), (vw * .95 - w) / Math.max(count - 1, 1));
  const t = count > 1 ? k / (count - 1) * 2 - 1 : 0;
  const p = new V3((k - (count - 1) / 2) * step, -vh / 2 + h * .53 - t * t * h * .06 + (rows - 1 - row) * h * .6, -d + i * .012);
  const q = turn(Z, -t * (portrait ? .04 : .12)).multiply(turn(X, Math.PI / 2));
  return { p: p.applyMatrix4(camera.matrixWorld), q: q.premultiply(camera.quaternion), s: h / CARD_H, bend: .012 };
}

export function held(at, i, n) {
  const a = at * TAU, gap = Math.min(.15, (portrait ? 1.3 : 1.7) / n), edge = (n - 1) / 2 * gap, off = i * gap - edge;
  // leaning back against the rail, turned a little towards the camera so the backs catch the light
  const tilt = off => turn(Y, a + Math.sin(a) * .5).multiply(turn(X, Math.PI / 2 + (portrait ? .85 : .6))).multiply(turn(Y, -off * .42));
  const y = drop(tilt(edge), 1, .015) + .02 + (edge * edge - off * off) * .12; // the outermost cards rest on the felt
  const p = new V3(Math.sin(a) * reachX() + Math.cos(a) * off, y, Math.cos(a) * reachZ() - Math.sin(a) * off);
  p.add(new V3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(i * .006));
  return { p, q: tilt(off), bend: .015 };
}

// A spot on the felt between the middle (0) and a player's cards (1), shifted sideways by `aside`.
export function toward(at, k, aside = 0) {
  const a = at * TAU;
  return [Math.sin(a) * reachX() * k + Math.cos(a) * aside, Math.cos(a) * reachZ() * k - Math.sin(a) * aside];
}

export const fan = (x, z, i, n, s = 1) => { // face up, spread from one hand
  const t = (i - (n - 1) / 2) * .26;
  return { s, p: new V3(x + Math.sin(t) * 1.15 * s, .012 + i * .006 * s, z + (1 - Math.cos(t)) * 1.15 * s), q: turn(Y, -t) };
};

export function thrown(at, i, seed, n = 4) { // more than four cards need a wider ring
  const a = at * TAU, wide = n > 4 ? 1.65 : 1;
  return {
    p: new V3(Math.sin(a) * .85 * wide + jitter(seed) * .1, .012 + i * .012, Math.cos(a) * .66 * wide - .5 + jitter(seed + 9) * .1),
    q: turn(Y, Math.sin(a) * .45 + jitter(seed + 5) * .3), s: portrait ? 1.6 : 1.35,
  };
}

export function won(ours, i, n = 4) {
  const trick = i / n | 0, x = (ours ? .62 : -.62) * reachX(), z = ours ? (portrait ? 1.3 : 1.5) : (portrait ? -2.6 : -2.3);
  return {
    p: new V3(x + trick * (ours ? .17 : -.17), .006 + i * .0042, z),
    q: turn(Y, jitter(trick + (ours ? 3 : 40)) * .22 + jitter(i) * .04).multiply(turn(Z, Math.PI)),
  };
}

export const stack = (x, z, i, s = 1) => ({
  s, p: new V3(x + jitter(i) * .012, .004 + i * .0042 * s, z + jitter(i + 70) * .012),
  q: turn(Y, jitter(i + 30) * .03).multiply(turn(Z, Math.PI)),
});

// A face-up row on the felt; slots may be fractional to leave gaps.
export const row = (slot, n, z, s = 1) => ({
  s, p: new V3((slot - (n - 1) / 2) * Math.min(.42 * s, reachX() * 1.8 / n), .012 + slot * .005, z), q: turn(Y, jitter(slot) * .05),
});
// An untidy face-down pile in the middle.
export const heap = (x, z, i, s = 1) => ({
  s, p: new V3(x + jitter(i * 3) * .7, .006 + i * .0045 * s, z + jitter(i * 5 + 1) * .5),
  q: turn(Y, jitter(i * 7 + 2) * 2.4).multiply(turn(Z, Math.PI)),
});

export const faceUp = (x, z, i, seed, s = 1) => ({ s, p: new V3(x, .006 + i * .0042 * s, z), q: turn(Y, jitter(seed) * .5) });

export function seatSpot(at) { // beside a player's cards, never on top of them
  const a = at * TAU, side = Math.abs(Math.sin(a));
  return [Math.sin(a) * reachX(), .1, Math.cos(a) * (reachZ() - .8) + side * 1.35];
}

// ---------- brass coins (trump) ----------
export function drawn(w, h, paint) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

const coinShape = new THREE.CylinderGeometry(.4, .4, .07, 64);
const brass = { color: 0xd2a656, metalness: 1, roughness: .3 };
const coinMeshes = [0, 1, 2, 3, 4].map(suit => { // four trump coins, then the white dealer button
  const face = drawn(256, 256, (g, w) => {
    g.fillStyle = suit > 3 ? '#fffdf6' : '#fff3d6'; g.fillRect(0, 0, w, w);
    g.lineWidth = 7; g.strokeStyle = suit > 3 ? '#26304f' : '#8a6427';
    g.beginPath(); g.arc(128, 128, 112, 0, TAU); g.stroke();
    g.fillStyle = suit % 2 ? '#8d1016' : '#17110c';
    if (suit > 3) { g.font = '600 46px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; return g.fillText('DEALER', 128, 132); }
    g.font = '170px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('♠♥♣♦'[suit] + '\uFE0E', 128, 138);
  });
  const top = new THREE.MeshStandardMaterial({ color: suit > 3 ? 0xffffff : brass.color, map: face, metalness: suit > 3 ? 0 : .2, roughness: .6 });
  const m = new THREE.Mesh(coinShape, [new THREE.MeshStandardMaterial(suit > 3 ? { color: 0xf6f1e4, roughness: .5 } : brass), top, top]);
  if (suit > 3) m.scale.setScalar(.62);
  m.rotation.y = Math.PI / 2;
  m.castShadow = m.receiveShadow = true;
  m.visible = false;
  scene.add(m);
  return m;
});
export function coins(spots) { // { suit: [x, y, z] }
  coinMeshes.forEach((m, suit) => {
    m.visible = !!spots[suit];
    if (m.visible) m.position.set(...spots[suit]);
  });
  wake();
}
export const coinSpot = suit => [(suit - 1.5) * 1.05, .04, .6];
export const trumpSpot = () => portrait ? [1.75, .04, -2.5] : [2.9, .04, -2];


// ---------- HTML pinned to points on the table, so labels are real text and real buttons ----------
const pins = new Map();
export const pin = (el, spot) => { pins.set(el, new V3(...spot)); wake(); };
export const unpin = el => { pins.delete(el); el.remove(); };
function placePins() {
  for (const [el, p] of pins) {
    const v = p.clone().project(camera), half = el.offsetWidth / 2 + 6;
    const x = Math.max(half, Math.min(wide() - half, (v.x + 1) / 2 * wide())); // names stay on screen
    el.style.transform = `translate(-50%, -50%) translate(${x}px, ${Math.max(18, (1 - v.y) / 2 * high())}px)`;
  }
}

// ---------- sound: filtered noise, no audio files ----------
let audio, noise;
export function snap(volume, pitch = 1500 + Math.random() * 1300) {
  if (!audio || audio.state !== 'running') return;
  const src = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain(), now = audio.currentTime;
  src.buffer = noise;
  src.playbackRate.value = .8 + Math.random() * .5;
  filter.type = 'bandpass';
  filter.frequency.value = pitch;
  filter.Q.value = .7;
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(.001, now + .07 + Math.random() * .04);
  src.connect(filter).connect(gain).connect(audio.destination);
  src.start(now, 0, .15);
}
addEventListener('pointerdown', () => { // browsers only allow sound after a touch
  if (audio) { audio.resume(); return; }
  audio = new AudioContext();
  noise = audio.createBuffer(1, audio.sampleRate * .3, audio.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
});

// ---------- frame loop: only runs while something moves, to spare phone batteries ----------
let raf = 0, then = 0;
export function wake() {
  if (raf) return;
  then = performance.now();
  raf = requestAnimationFrame(frame);
}
export const ticks = []; // other things that move: each gets the time passed and says whether it's still moving
const M = new THREE.Matrix4(), S = new V3(), P = new V3(), camUp = new V3();

function frame(now) {
  raf = 0;
  const dt = Math.max(0, Math.min((now - then) / 1000, .1));
  then = now;
  let busy = false;
  const { aFace, aBend, aLit } = cards.geometry.attributes;
  camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
  cards.count = bodies.length;
  bodies.forEach((b, i) => {
    let bend = b.to.bend;
    if (b.held) {
      busy = true;
      b.pos.lerp(b.held.p, 1 - Math.exp(-dt * 24));
      b.q.slerp(b.held.q, 1 - Math.exp(-dt * 16));
      bend = .035;
    } else if (b.t < b.dur) {
      busy = true;
      const before = b.t;
      b.t += dt;
      if (b.t > 0) {
        const k = Math.min(b.t / b.dur, 1), e = 1 - (1 - k) ** 3, hop = Math.sin(Math.PI * e);
        b.pos.lerpVectors(b.from.p, b.to.p, e).y += hop * b.arc;
        b.q.slerpQuaternions(b.from.q, b.to.q, e);
        b.s = b.from.s + (b.to.s - b.from.s) * e;
        bend += hop * .05;
        if (b.loud && k > .75 && before / b.dur <= .75) snap(.16);
      }
    } else {
      b.pos.copy(b.to.p); b.q.copy(b.to.q); b.s = b.to.s;
    }
    b.pos.y = Math.max(b.pos.y, drop(b.q, b.s, bend));
    const want = b.up || (b === hovered && b.zone === 'me') ? 1 : 0;
    if (Math.abs(want - b.lift) > .01) { b.lift += (want - b.lift) * (1 - Math.exp(-dt * 18)); busy = true; } else b.lift = want;
    const lit = b.zone === 'me' ? 1 : 0;
    if (Math.abs(lit - b.lit) > .01) { b.lit += (lit - b.lit) * (1 - Math.exp(-dt * 9)); busy = true; } else b.lit = lit;
    P.copy(b.pos).addScaledVector(camUp, b.lift * .13 * b.s);
    cards.setMatrixAt(i, M.compose(P, b.q, S.setScalar(b.s)));
    cards.setColorAt(i, b.dim ? dim : white);
    aFace.setX(i, b.shown);
    aBend.setX(i, bend);
    aLit.setX(i, b.lit);
  });
  cards.instanceMatrix.needsUpdate = aFace.needsUpdate = aBend.needsUpdate = aLit.needsUpdate = true;
  if (cards.instanceColor) cards.instanceColor.needsUpdate = true;
  for (const tick of ticks) if (tick(dt)) busy = true;
  placePins();
  if (lit) renderer.render(scene, camera);
  if (busy) raf = requestAnimationFrame(frame);
  else landed.splice(0).forEach(done => done());
}
const landed = [];
export const settled = () => new Promise(done => { landed.push(done); wake(); }); // resolves when nothing is moving

// ---------- touch and mouse: your cards can be tapped or dragged onto the table; "hot" zones can be tapped ----------
export const on = { tap() {}, drop() {}, sort() {}, resize() {} };
const ray = new THREE.Raycaster();
let hovered = null, grab = null, hotZones = new Set();
export const hot = zones => { hotZones = new Set(zones); };
const aim = e => cast(e, ray);
function pick(e) {
  aim(e);
  const hit = ray.intersectObject(cards)[0], b = hit && bodies[hit.instanceId];
  return b && (b.zone === 'me' || hotZones.has(b.zone)) ? b : null;
}
canvas.addEventListener('pointerdown', e => {
  const b = pick(e);
  if (!b) return;
  grab = { b, x: e.clientX, y: e.clientY, moved: false };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!grab) {
    const b = e.pointerType === 'mouse' ? pick(e) : null;
    canvas.style.cursor = !b ? '' : b.zone === 'me' ? 'grab' : 'pointer';
    if (b !== hovered) { hovered = b; wake(); }
    return;
  }
  if (grab.b.zone !== 'me') return;
  if (!grab.moved && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 9) return;
  grab.moved = true;
  if (low(e)) moveCard(grab.b.face, slotAt(e)); // the others make room while you drag
  aim(e);
  const sway = Math.max(-.5, Math.min(.5, e.movementX * .03));
  grab.b.held = {
    p: ray.ray.at(3.5, new V3()),
    q: camera.quaternion.clone().multiply(turn(Z, -sway)).multiply(turn(X, Math.PI / 2 - .25)),
  };
  wake();
});
function release(e) {
  if (!grab) return;
  const { b, moved } = grab;
  grab = null;
  hovered = null;
  if (e.type === 'pointercancel') return relayout();
  if (!moved) return on.tap(b.face, e.pointerType, b.zone);
  if (low(e) || !on.drop(b.face)) relayout();
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

const relayout = () => arrange(current);
const myCards = () => current.find(z => z.id === 'me')?.cards ?? [];
export function moveCard(face, to) { // change the order of the cards in your hand
  const mine = myCards(), from = mine.indexOf(face);
  if (from < 0 || from === to || to < 0 || to >= mine.length) return;
  mine.splice(to, 0, ...mine.splice(from, 1));
  relayout();
  on.sort(mine);
}
function slotAt(e) { // the place in your hand closest to the pointer
  const { length: n } = myCards();
  const far = i => { const v = mine(i, n).p.project(camera); return Math.hypot((v.x + 1) / 2 * wide() + room.left - e.clientX, (1 - v.y) / 2 * high() + room.top - e.clientY); };
  return Array.from({ length: n }, (_, i) => i).reduce((a, b) => far(b) < far(a) ? b : a, 0);
}
export function setStage(kind) { // 'cards' looks across the table, 'board' looks down at a Go board, 'pieces' from lower, so you can tell them apart
  if (stage === kind) return;
  stage = kind;
  aimCamera();
}
function aimCamera() {
  const board = stage !== 'cards', tall = stage === 'pieces';
  camera.fov = portrait ? 46 : 36;
  camera.position.set(0, portrait ? 12.4 : 9, portrait ? 5.4 : 8.2);
  camera.lookAt(0, 0, portrait ? 1.2 : .7);
  camera.updateProjectionMatrix();
  for (let far = 6; board && far < 30; far += .2) { // step back until the whole board is in view
    const tilt = tall ? (portrait ? 1.08 : .9) : portrait ? 1.25 : 1.08, low = portrait ? .95 : .12;
    camera.position.set(0, Math.sin(tilt) * far, low + Math.cos(tilt) * far);
    camera.lookAt(0, 0, low);
    camera.updateMatrixWorld();
    const fits = [-1, 1].every(x => [-1, 1].every(z => {
      const v = new V3(x * 2.2, tall && z < 0 ? .95 : .45, z * 2.35).project(camera);
      return Math.abs(v.x) < .97 && v.y < (portrait ? .8 : .93) && v.y > -.93;
    }));
    if (fits) break;
  }
  camera.updateMatrixWorld();
  wake();
}
export function setRoom(left, top) {
  if (room.left === left && room.top === top) return;
  Object.assign(room, { left, top });
  for (const [k, v] of Object.entries({ '--left': left, '--top': top })) document.documentElement.style.setProperty(k, v + 'px');
  resize();
}
function resize() {
  const w = wide(), h = high();
  portrait = innerWidth / innerHeight < .8;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  aimCamera();
  on.resize();
  wake();
}
addEventListener('resize', resize);
resize();

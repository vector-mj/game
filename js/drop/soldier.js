// A soldier: a body from body.js on a skeleton, posed by code each frame.
// The feet step on the real ground, the gun follows the aim, the hands stay on the gun,
// and the body reacts: recoil, reload, hits, falling, the parachute and death.
import { makeChute } from './parachute.js';
import * as THREE from '../../vendor/three.js';
import { gunDetail } from './gunkit.js';
import { GUNS, RELOADS, TWIN, makeGun, geometry, B, C, haveShapes, KICK, heft } from './guns.js';
import { WEAR, wearParts } from './wear.js';
import { dressGear, PACK_DEPTH } from './gearmodels.js';
import { makeObject, haveObject } from './objects.js';
import { buildBody, BODYMAT, GRIPQ as GRIP, person } from './body.js';
import { fingers, showHands } from './hands.js';
export { GUNS, makeGun, person, heft };

const V = THREE.Vector3, Q = THREE.Quaternion;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const eul = new THREE.Euler(), rot = (q, yaw, pitch = 0, roll = 0) => q.setFromEuler(eul.set(pitch, yaw, roll, 'YXZ')); // pitch > 0 tips forward
// how low the gun still is, v of the way through drawing it: up fast, a little past, then settled
const raising = (v, h) => v >= 1 ? 0 : v < 0.7 ? (1 - v / 0.7) ** 2 : -(0.04 + 0.05 * h) * Math.sin(Math.PI * (v - 0.7) / 0.3);
const spring = (s, to, k, c, dt) => { for (let n = Math.ceil(dt / 0.02), h = dt / n; n-- > 0;) { s.v += (k * (to - s.x) - c * s.v) * h; s.x += s.v * h; } return s.x; }; // in small steps: one long one blows up
export const SPRINT_HEAD = 0.2; // how far a sprinter's head is out in front, for the hit boxes too
export const PEEK = { hips: 0.06, chest: 0.16, head: 0.28 }; // how far out each gets in a full lean, for the hit boxes too
export const ANKLE = 0.08, THIGH = 0.44, SHIN = 0.43, UPPER = 0.3, FORE = 0.28;

// name, parent, offset from the parent. The model faces +z, its left is +x.
const BONES = [
  ['root', -1, [0, 0, 0]], ['hips', 0, [0, 1, 0]], ['spine', 1, [0, 0.1, 0]], ['chest', 2, [0, 0.22, 0]], ['neck', 3, [0, 0.26, 0]], ['head', 4, [0, 0.09, 0]],
  ['armL', 3, [0.2, 0.2, 0]], ['foreL', 6, [0, -UPPER, 0]], ['handL', 7, [0, -FORE, 0]],
  ['armR', 3, [-0.2, 0.2, 0]], ['foreR', 9, [0, -UPPER, 0]], ['handR', 10, [0, -FORE, 0]],
  ['legL', 1, [0.1, -0.05, 0]], ['shinL', 12, [0, -THIGH, 0]], ['footL', 13, [0, -SHIN, 0]],
  ['legR', 1, [-0.1, -0.05, 0]], ['shinR', 15, [0, -THIGH, 0]], ['footR', 16, [0, -SHIN, 0]],
];
const PARENT = BONES.map(b => b[1]), OFFSET = BONES.map(b => new V(...b[2]));
// two more, only for what is worn: the veil's drape swings on them, behind the hips
const TAILS = [new V(0, 0, -0.17), new V(0, -0.3, -0.03)];
const BIND = (() => { const at = []; BONES.forEach(([, p], i) => at.push(OFFSET[i].clone().add(at[p] ?? new V()))); at.push(at[1].clone().add(TAILS[0])); at.push(at.at(-1).clone().add(TAILS[1])); return at.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)); })();
// where a hand or foot is on a ladder, up from the body: it holds its rung, then goes two rungs on. y: how high the body is; o: whose turn
const rung = (y, o) => { const t = y / 0.6 + o, n = Math.floor(t), u = Math.min(1, (t - n) * 2); return (n + u * u * (3 - 2 * u) - o) * 0.6 - y + 0.15; };
export const LOOK = { pants: 0x86846a, shirt: 0x938d70, vest: 0x62664c, pouch: 0x6c7052, pack: 0x716c52, skin: 0xc69c7d, helmet: 0x6b6f52, glasses: 0x1d1f20, glove: 0x2f2c27, pad: 0x3a3a33, boot: 0x3b3128, belt: 0x2b2a26, sole: 0x1e1b18 };
export const LOOKS = { // camo for squads, and the two sides in War
  wood: {}, sand: { pants: 0xa8977a, shirt: 0xb5a588, vest: 0x8c7a5c, pouch: 0x947f5e, pack: 0x8f7d60, helmet: 0x9a8868 },
  urban: { pants: 0x6f7276, shirt: 0x8a8d90, vest: 0x45484c, pouch: 0x55585c, pack: 0x5c5f63, helmet: 0x55585c }, night: { pants: 0x4d5560, shirt: 0x5d6570, vest: 0x2f343b, pouch: 0x3a4048, pack: 0x3c424a, helmet: 0x3a4048 },
  blue: { vest: 0x34507c, pouch: 0x3d5a88, helmet: 0x3a5078, pack: 0x3a4c6a }, red: { vest: 0x7c3434, pouch: 0x883d3d, helmet: 0x783a3a, pack: 0x6a3a3a },
};
export const SKINS = [0xc69c7d, 0x8d5e45, 0xe0b89a, 0x6b4532, 0xa97a5c];
const MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
// Shapes are made when first seen and kept: 48 different people in each uniform, three levels of detail each.
const bodies = new Map(), PEOPLE = 48, EMPTY = new THREE.BufferGeometry();
// In a match (lazy) the two finer levels are built in a worker; until one arrives this gives nothing.
const waiting = new Set(), dressed = new Map();
let worker = typeof Worker === 'function' ? new Worker(new URL('./shapeworker.js', import.meta.url), { type: 'module' }) : null;
if (worker) {
  worker.onerror = () => { worker = null; waiting.clear(); }; // then they are built here, as before
  const unpack = ({ attributes, index, morph }) => {
    const g = new THREE.BufferGeometry();
    for (const [name, array, size, normalized] of attributes) g.setAttribute(name, new THREE.BufferAttribute(array, size, normalized));
    if (index) g.setIndex(new THREE.BufferAttribute(index, 1));
    if (morph) { g.morphAttributes.position = [new THREE.BufferAttribute(morph, 3)]; g.morphTargetsRelative = true; }
    return g;
  };
  worker.onmessage = ({ data }) => {
    if (data.gun) return haveShapes(data.gun, data.sets.map(set => set?.map(unpack)));
    if (data.object) return haveObject(data.object, data.sets.map(unpack));
    (data.key[0] === '{' ? bodies : dressed).set(data.key, unpack(data)); waiting.delete(data.key);
  };
  worker.postMessage({ guns: true }); // every gun, ahead of the match
}
function ask(key, job) { if (!waiting.has(key)) { waiting.add(key); worker.postMessage({ key, ...job }); } }
function body(look, seed, lod, lazy) {
  const key = JSON.stringify(look) + seed + ':' + lod;
  let g = bodies.get(key);
  if (g) return g;
  if (lazy && worker && lod < 2) return ask(key, { look, seed, lod });
  bodies.set(key, g = buildBody(look, seed, lod));
  return g;
}
function clothes(name, face, lod, k, lazy) {
  const key = name + face + lod + ':' + k;
  const g = dressed.get(key);
  if (g) return g;
  if (lazy && worker && lod < 2) return ask(key, { name, face, lod, k });
  return wearParts(name, face, lod)[k][0];
}
export const LODS = [0, 9, 30]; // metres at which each level of detail takes over
let finest = 0, serial = 0;
const REACH = new THREE.Sphere(new V(0, 1, 0), 2.6); // round the soldier's feet; what the camera cannot see is not drawn
export function setDetail(low) { finest = low ? 1 : 0; gunDetail(low); } // the low graphics setting never builds the finest

const _m = new THREE.Matrix4(), _x = new V(), _y = new V(), _z = new V();
function point(q, down, front) { // turns a bone so its -y runs along down, and its +z as near front as it can
  _y.copy(down).negate().normalize();
  _z.copy(front).addScaledVector(_y, -front.dot(_y)).normalize();
  _x.crossVectors(_y, _z);
  return q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

// Two bones from a toward t, with lengths l1 and l2, bending toward pole. Puts the middle joint in j.
export function twoBone(a, t, l1, l2, pole, j) {
  const dir = j.subVectors(t, a), dist = clamp(dir.length(), 1e-4, l1 + l2 - 1e-4);
  dir.normalize();
  const cos = clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1), side = _z.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  return j.multiplyScalar(l1 * cos).add(a).addScaledVector(side, l1 * Math.sqrt(1 - cos * cos));
}

// How the legs move at each speed: speed, stride (two steps), share of time a foot is down, lift, bob, sway, lean
const GAIT = [[0, 1, 0.65, 0.07, 0.01, 0.02, 0], [1.6, 1.45, 0.62, 0.11, 0.022, 0.025, 0.03], [4.6, 2.5, 0.4, 0.2, 0.045, 0.012, 0.1], [6.8, 3.2, 0.34, 0.3, 0.05, 0.008, 0.34]];
function gait(v) {
  let i = 1;
  while (i < GAIT.length - 1 && v > GAIT[i][0]) i++;
  const a = GAIT[i - 1], b = GAIT[i], t = clamp((v - a[0]) / (b[0] - a[0]), 0, 1);
  return a.map((x, k) => lerp(x, b[k], t));
}
// where the left hand goes while reloading: [progress, place]
const RELOAD = [[0, 'guard'], [0.15, 'well'], [0.3, 'out'], [0.48, 'pouch'], [0.7, 'out'], [0.8, 'well'], [0.88, 'top'], [1, 'guard']];
const TOP = [[0, 'guard'], [0.2, 'pouch'], [0.4, 'over'], [0.52, 'seat'], [0.66, 'over'], [0.82, 'top'], [0.92, 'top'], [1, 'guard']]; // a clip, pressed in from above
// where the left hand goes for a plate and for the med kit: [progress, place]. Places are in the chest's frame, but grip (on the gun) and thigh.
// a throw: the share of its time when the grenade leaves the hand, and how long it takes (s)
export const THROW = { rel: 0.56, over: 1.1, under: 0.9 };
// the trunk: [time, [twist (+ to the left), lean forward, hips forward]]
const TRUNK = {
  over: [[0, [0, 0, 0]], [0.24, [-0.15, 0.08, 0]], [0.46, [-0.85, -0.2, -0.08]], [0.56, [0, 0.14, 0.06]], [0.72, [0.75, 0.65, 0.18]], [0.84, [0.4, 0.35, 0.1]], [1, [0, 0, 0]]],
  under: [[0, [0, 0, 0]], [0.24, [-0.1, 0.1, 0]], [0.46, [-0.4, 0.3, -0.04]], [0.66, [0.2, 0.22, 0.08]], [1, [0, 0, 0]]],
};
// the hands, from their own shoulder: [time, forward, left, up]. Right throws; left takes the pin and points the way
const HANDS = {
  over: [
    [[0.18, 0.28, 0.2, -0.2], [0.26, 0.28, 0.2, -0.2], [0.46, -0.3, -0.16, 0.2], [0.66, 0.3, 0.34, -0.44], [0.8, 0.02, 0.36, -0.52]],
    [[0.18, 0.28, -0.14, -0.19], [0.26, 0.3, 0.06, -0.22], [0.46, 0.5, -0.04, 0.02], [0.58, 0.28, 0.08, -0.2], [0.76, 0.06, 0.1, -0.36]],
  ],
  under: [
    [[0.18, 0.28, 0.2, -0.2], [0.26, 0.28, 0.2, -0.2], [0.46, -0.34, -0.08, -0.42], [0.66, 0.42, 0.04, -0.1], [0.78, 0.36, 0.04, -0.14]],
    [[0.18, 0.28, -0.14, -0.19], [0.26, 0.3, 0.06, -0.22], [0.46, 0.28, 0.06, -0.3], [0.7, 0.12, 0.1, -0.38]],
  ],
  prone: [
    [[0.18, 0.36, 0.18, -0.06], [0.26, 0.36, 0.18, -0.06], [0.46, -0.16, -0.18, 0.4], [0.66, 0.5, 0.14, -0.1], [0.78, 0.48, 0.14, -0.14]],
    [[0.18, 0.36, -0.16, -0.06], [0.26, 0.42, 0, -0.1], [0.5, 0.44, -0.04, -0.14], [0.76, 0.4, 0, -0.15]],
  ],
};
// the same seen from the eyes: [time, left, up, forward] of them
const VIEW_HANDS = {
  over: [
    [[0.18, -0.03, -0.2, 0.42], [0.26, -0.03, -0.2, 0.42], [0.46, -0.4, -0.08, 0.4], [0.66, 0.1, -0.34, 0.48], [0.78, 0.12, -0.4, 0.44]],
    [[0.18, 0.06, -0.21, 0.42], [0.26, 0.18, -0.22, 0.42], [0.46, 0.22, -0.12, 0.55], [0.58, 0.26, -0.3, 0.4], [0.76, 0.3, -0.48, 0.28]],
  ],
  under: [
    [[0.18, -0.03, -0.2, 0.42], [0.26, -0.03, -0.2, 0.42], [0.46, -0.3, -0.4, 0.18], [0.66, -0.08, -0.12, 0.54], [0.78, -0.1, -0.16, 0.5]],
    [[0.18, 0.06, -0.21, 0.42], [0.26, 0.18, -0.22, 0.42], [0.46, 0.24, -0.32, 0.36], [0.7, 0.3, -0.46, 0.28]],
  ],
};
VIEW_HANDS.prone = VIEW_HANDS.over;
// between the wind-up and the follow-through the right hand goes round: this takes it through the release
const ROUND = { over: [0.42, -0.11, 0.5], under: [0.4, 0, -0.22], prone: [0.3, 0.02, 0.2], overV: [-0.1, 0.18, 0.16], underV: [-0.03, -0.1, 0.14], proneV: [-0.1, 0.18, 0.16] };
const ACTS = {
  plate: [[0, 'grip'], [0.16, 'side'], [0.4, 'front'], [0.6, 'top'], [0.8, 'in'], [0.88, 'in'], [1, 'grip']], // from the pouch at the hip, up, and down into the vest
  heal: [[0, 'grip'], [0.1, 'pouch'], [0.28, 'front'], [0.42, 'thigh'], [0.74, 'thigh'], [0.86, 'front'], [1, 'grip']], // a syringe from the chest pouch into the thigh
};
const SPOTS = { side: [0.21, -0.3, -0.02], front: [0.05, 0.02, 0.36], top: [0.01, 0.21, 0.2], in: [0.01, 0.08, 0.175], pouch: [0.1, -0.08, 0.2] };
// seen from the eyes, the same places have to be in view: from the eyes, x left, y up, z ahead
const VIEW = { side: [0.24, -0.4, 0.28], front: [0.07, -0.17, 0.46], top: [0.03, -0.1, 0.44], in: [0.03, -0.34, 0.3], pouch: [0.16, -0.36, 0.32], thigh: [0.05, -0.2, 0.44] };
const PROPS = { // in the left hand: when it shows, what, and where its middle hangs from the hand
  plate: [0.16, 0.82, 'plate', [0, -0.28, 0.02]],
  heal: [0.1, 0.86, 'syringe', [0, -0.07, 0.015], Math.PI / 2], // the needle points along the fingers
};
const MARK = new THREE.MeshBasicMaterial({ color: 0x5ab0ff, depthTest: false, transparent: true, opacity: 0.9 });
const _n1 = new V(), _n2 = new V(), _n3 = new V(), _n4 = new V();
// a thing in a hand, held about its middle
function inHand(name, [x, y, z], tip = 0) {
  const g = new THREE.Group(), m = GUNS[name] ? makeGun(name).obj : makeObject(name);
  m.position.set(x, y, z); m.rotation.x = tip; if (['mine', 'beacon', 'ammobox'].includes(name)) m.scale.setScalar(0.6); g.add(m);
  return g;
}
const ZERO = new V(), _a = new V(), _b = new V(), _c = new V(), _d = new V(), _e = new V(), _f = new V(), _l = new V(), _p = new V(), _g = new V(), _q = new Q(), _r = new Q(), _s = new Q(), _t = new Q(), _u = new Q();

// The ragdoll: when killed the body goes limp. A point at each joint, and five more past the head, toes and fingers,
// held apart by sticks; they fall, tumble and slide on the ground. Each bone then turns to lie along its points.
const TIPS = [[5, 0, 0.2, 0.02], [14, 0, -0.05, 0.19], [17, 0, -0.05, 0.19], [8, 0, -0.11, 0.01], [11, 0, -0.11, 0.01]]; // bone, where its tip is
const STICKS = [...PARENT.map((q, i) => [q, i, 1]).filter(([q]) => q > 0), ...TIPS.map(([b], i) => [b, 18 + i, 1]),
  ...[[1, 3], [1, 4], [2, 4], [6, 9], [12, 15], [6, 1], [9, 1], [6, 2], [9, 2], [12, 2], [15, 2], [12, 3], [15, 3], [6, 4], [9, 4], [6, 12], [9, 15]].map(([a, b]) => [a, b, 1]), // the torso keeps its shape
  [3, 18, 0.25], [3, 5, 0.5], [13, 19, 0.5], [16, 20, 0.5], [7, 21, 0.2], [10, 22, 0.2]]; // soft: the head on the chest, feet and hands on their limbs
const RADIUS = [0, 0.13, 0.13, 0.14, 0.07, 0.11, 0.07, 0.05, 0.05, 0.07, 0.05, 0.05, 0.08, 0.06, 0.05, 0.08, 0.06, 0.05, 0.09, 0.04, 0.04, 0.03, 0.03];
(() => { // each stick's length, from the body standing, kept on the stick
  const P = OFFSET.map(() => new V()); for (let i = 1; i < OFFSET.length; i++) P[i].copy(OFFSET[i]).add(P[PARENT[i]] ?? new V());
  TIPS.forEach(([b, x, y, z]) => P.push(new V(x, y, z).add(P[b])));
  for (const s of STICKS) s.push(P[s[0]].distanceTo(P[s[1]]));
})();
const UPPER_BODY = new Set([3, 4, 5, 6, 7, 8, 9, 10, 11, 18, 21, 22]);
const basis = (q, x, y) => { _x.copy(x).normalize(); _z.crossVectors(_x, y).normalize(); _y.crossVectors(_z, _x); return q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };
const SLUNG = basis(new Q(), new V(0.85, -0.5, 0), new V(0, 0, -1)), HOLSTER = basis(new Q(), new V(1, 0, 0), new V(0, 0, 1)); // muzzle up and to the left, top out; muzzle down, top forward

// hands and weapon at the back of a blow and at its end, from the chest
const SWINGS = {
  chop: [[-0.24, 0.34, 0.02], [0.2, -1.5, -0.3], [0.04, -0.14, 0.46], [0.5, 0.9, 0.3]],
  slash: [[-0.42, 0.06, 0.08], [-1.5, -0.2, -1.2], [0.3, -0.04, 0.4], [1.3, 0.15, 1.2]],
  stab: [[-0.2, -0.04, -0.04], [0, 0, 0], [-0.04, 0.04, 0.62], [0.1, 0, 0]],
};

// three.js works out every matrix each frame, seen or not: what is hidden is left out until it shows
function whenSeen(force) { if (this.visible) THREE.Object3D.prototype.updateMatrixWorld.call(this, force); }
export const skipHidden = o => { o.updateMatrixWorld = whenSeen; return o; };

// swimming strokes as points in time: [when, [along the body, out to the side, ahead of the chest, pull]]
const BREAST = [[0, [0.54, 0.05, 0.06, 0]], [0.28, [0.54, 0.05, 0.06, 0]], [0.5, [0.2, 0.42, 0.2, 1]], [0.68, [0.08, 0.1, 0.27, 0]], [1, [0.54, 0.05, 0.06, 0]]];
const FROG = [[0, [-0.86, 0.09, 0.02]], [0.45, [-0.86, 0.09, 0.02]], [0.7, [-0.42, 0.22, 0.14]], [0.83, [-0.66, 0.44, 0.06]], [1, [-0.86, 0.09, 0.02]]];
const track = (keys, t) => { const i = keys.findIndex(k => k[0] > t), [t0, a] = keys[i - 1], [t1, b] = keys[i], u = ease((t - t0) / (t1 - t0)); return a.map((v, j) => lerp(v, b[j], u)); };

export class Soldier {
  constructor(look = {}) {
    const bones = BONES.map((b, i) => { const n = new THREE.Bone(); n.position.copy(OFFSET[i]); return n; });
    PARENT.forEach((p, i) => p >= 0 && bones[p].add(bones[i]));
    const { seed = ++serial, ...colours } = look;
    this.seed = seed % PEOPLE;
    const skeleton = new THREE.Skeleton(bones, BIND.slice(0, bones.length).map(m => m.clone()));
    // one mesh per level of detail, on the same bones; only the one in view is drawn
    const full = { ...LOOK, ...colours };
    this.skin = skeleton;
    this.look = full; this.shape = (i, lazy) => body(full, this.seed, i, lazy);
    const lod = this.levels(skeleton, BODYMAT, this.shape);
    this.mesh = lod.levels[1].object;
    this.obj = skipHidden(new THREE.Group());
    this.mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0).scale(1, 1.4, 1), MARK); this.mark.position.y = 2.3; this.mark.renderOrder = 10; this.mark.visible = false;
    this.obj.add(bones[0], lod, this.mark);
    Object.assign(this, { bones, Wq: bones.map(() => new Q()), Wp: bones.map(() => new V()), pos: this.obj.position, eye: new V(), muzzle: new V(), gq: new Q(), guns: {}, gun: null });
    // set by the game each frame
    Object.assign(this, { vel: new V(), vy: 0, grounded: true, aimYaw: 0, aimPitch: 0, crouch: 0, prone: 0, swim: 0, ads: 0, sprint: 0, slide: 0, fp: false, first: false, mode: 'stand', seatYaw: 0, wheel: null, reload: null, act: null, vault: null, peek: 0, dive: false, cycle: null, help: null, grab: null, slungKind: null, onStep: null, onSound: null, onStroke: null });
    // memory of the animation
    Object.assign(this, { t: 0, phase: 0, legYaw: 0, turning: false, moving: false, blend: 0, mw: 0, wasGrounded: true, fallSpeed: 0, lastSpeed: 0, lastYaw: 0, lastPitch: 0, placed: false, deadT: 0, downT: 0, landT: 0, fallDir: new V(0, 0, 1), sounded: 0, low: 0, stroke: 0, strokeMove: 0, strokeFast: 0, strokePitch: 0, breath: 0 });
    this.feet = [0, 1].map(() => ({ at: new V(), rest: new V(), yaw: 0, restYaw: 0, pitch: 0, step: null, was: 0 }));
    for (const k of ['dip', 'lean', 'swayX', 'swayY', 'kick', 'rise', 'roll', 'hitX', 'hitY', 'hitZ', 'bank', 'cant']) this[k] = { x: 0, v: 0 };
    this.tail = TAILS.map(at => { const n = new THREE.Bone(); n.position.copy(at); return n; });
    bones[1].add(this.tail[0]); this.tail[0].add(this.tail[1]);
    this.suit = this.mask = null; this.worn = []; this.kitted = []; this.kitKey = '00'; this.packDepth = 0;
    this.setGun('pistol');
  }

  setSuit(name) { this.suit = WEAR[name]?.slot === 'suit' ? name : null; this.redress(); } // 'ghillie', 'veil' or null
  setMask(name) { this.mask = WEAR[name]?.slot === 'mask' ? name : null; this.redress(); } // 'ghost', 'shade', 'bone' or null
  setProtection(helmet, plates, pack) { // levels: the helmet, the worn plates, the backpack. 0: none
    const key = `${helmet}${plates.join('')}${pack}`;
    if (key === this.kitKey) return;
    this.kitKey = key; this.packDepth = PACK_DEPTH[pack];
    for (const m of this.kitted) m.removeFromParent();
    this.kitted = dressGear({ bone: this.bones[5], y: 1.67 }, { bone: this.bones[3], y: 1.32 }, helmet, plates, pack);
  }
  redress() {
    for (const m of this.worn) this.obj.remove(m);
    this.skeleton ??= new THREE.Skeleton([...this.bones, ...this.tail], BIND);
    this.worn = [this.suit, this.mask].filter(Boolean).flatMap(name => wearParts(name, !this.mask, 2).map((_, k) => {
      const face = !this.mask;
      const lod = this.levels(this.skeleton, wearParts(name, face, 2)[k][1], (i, lazy) => clothes(name, face, i, k, lazy));
      this.obj.add(lod); return lod;
    }));
  }
  // one mesh per level of detail, on the same bones; only the one in view is drawn, and its shape made when first seen
  levels(skeleton, material, shape) {
    const lod = new THREE.LOD();
    LODS.forEach((far, i) => {
      const m = new THREE.SkinnedMesh(EMPTY, material);
      m.bind(skeleton, new THREE.Matrix4()); m.castShadow = true; m.boundingSphere = REACH; // wide enough for any pose
      lod.addLevel(m, far, 0.08);
    });
    lod.update = camera => {
      THREE.LOD.prototype.update.call(lod, camera);
      const i = lod.getCurrentLevel(), m = lod.levels[i].object;
      if (m.geometry === EMPTY || m.userData.stand) {
        const want = Math.max(i, finest), g = shape(want, this.lazy);
        m.userData.stand = !g; m.geometry = g ?? (m.geometry === EMPTY ? shape(2) : m.geometry);
        m.updateMorphTargets();
      }
      if (m.morphTargetInfluences?.length) m.morphTargetInfluences[0] = this.flatHands ?? 0; // fingers laid open on the ground
      if (shape === this.shape) showHands(this, m);
    };
    return lod;
  }
  setGun(kind) {
    if (this.gun?.kind !== kind) { this.raise = GUNS[kind].swing ? 1 : 0; this.fired = 1; } // a blade is out at once
    if (this.gun) this.obj.remove(this.gun.obj);
    this.gun = this.guns[kind] ??= this.adorn(makeGun(kind));
    this.obj.add(this.gun.obj); this.cycle = null;
  }
  adorn(gun) { // each one's own touch on a gun: a tag on a cord
    const P = person(this.seed), [x, y, z] = gun.wrist[0].toArray(), parts = [];
    if (GUNS[gun.kind].sidearm || gun.kind === 'launcher') return gun;
    const tag = [0xc86a28, 0x3f8a52, 0xb8b4a8, 0x8a2a22][P.rank];
    if (this.seed % 2) parts.push(B(0.003, 0.075, 0.003, 0.034, y - 0.045, z - 0.14, 0x1c1c1a), B(0.006, 0.03, 0.02, 0.035, y - 0.095, z - 0.14, tag));
    if (parts.length) gun.obj.add(new THREE.Mesh(geometry(parts), MAT));
    return gun;
  }
  pickUp(at) { this.grab = { t: 0, at: at.clone() }; } // a reach down to the ground
  sling() { // the other gun: a pistol in the thigh holster, a long gun across the back
    const k = this.slungKind;
    if (this._slung?.kind !== k) { if (this._slung) this.obj.remove(this._slung.obj); this._slung = k ? makeGun(k) : null; if (k) this.obj.add(this._slung.obj); }
    const g = this._slung; if (!g) return;
    const pistol = GUNS[k].sidearm, b = pistol ? 15 : 3;
    g.obj.quaternion.copy(this.Wq[b]).multiply(pistol ? HOLSTER : SLUNG);
    g.obj.position.copy(pistol ? _c.set(-0.13, -0.13, 0.01) : _c.set(0, 0.03, -0.27 - this.packDepth)).applyQuaternion(this.Wq[b]).add(this.Wp[b]).sub(this.pos);
  }
  fire(kick = 0.01) { // only what is seen: the camera and the aim are the game's business
    const [flip, back, k, usual] = KICK[GUNS[this.gun.kind].cls] ?? KICK.rifle, a = clamp(kick / usual, 0.6, 1.8) * (1 - 0.6 * this.ads) * Math.sqrt(k) / 0.45;
    this.rise.v += flip * a; this.kick.v += back * a; this.side = -(this.side ?? 1); this.roll.v += this.side * flip * a * 0.3;
    this.pulled = 1; this.fired = 0; this.raise = 1;
  }
  hit(dir, head) { // pushed by a bullet going along dir
    const f = Math.sin(this.legYaw) * dir.x + Math.cos(this.legYaw) * dir.z, s = Math.cos(this.legYaw) * dir.x - Math.sin(this.legYaw) * dir.z;
    this.hitX.v += f * (head ? 9 : 5); this.hitZ.v -= s * 5;
    this.hitH = head; this.hitY.v += (s || 0.3) * 6; this.dip.v += head ? 0.2 : 0.6; // the shoulder is knocked round and the knees give
  }
  die(dir) {
    this.mode = 'dead'; this.deadT = 0; this.reload = this.act = this.vault = null; this.rag = null; this.headshot = this.hitH;
    this.dieVel = this.vel.clone().setY(this.vy || 0); if (dir) this.fallDir.set(dir.x, 0, dir.z).normalize();
  }
  fling(v) { // a blast throws the body; limbs a little more or less than the trunk
    if (!this.rag) { this.pushV = (this.pushV ?? new V()).add(v); return; }
    this.rag.v.forEach((u, i) => i && u.addScaledVector(v, 0.75 + Math.random() * 0.5));
    this.rag.still = 0; this.rag.sleep = false;
  }
  limp(dt, world) {
    const { Wp, Wq, pos } = this;
    if (!this.rag && Wp[1].distanceTo(pos) > 3) { this.mode = 'stand'; this.placed = false; this.update(1 / 60, world); this.mode = 'dead'; } // never posed yet
    if (!this.rag) { // start from the last pose, moving as the body moved, pushed by the shot; the knees give
      const P = Wp.map(w => w.clone()), v = P.map(() => this.dieVel?.clone() ?? new V()), push = this.fallDir, fw = _f.set(Math.sin(this.legYaw), 0, Math.cos(this.legYaw));
      TIPS.forEach(([b, x, y, z]) => P.push(_c.set(x, y, z).applyQuaternion(Wq[b]).add(Wp[b]).clone()) && v.push(this.dieVel?.clone() ?? new V()));
      v.forEach((u, i) => { u.addScaledVector(push, UPPER_BODY.has(i) ? 1.9 : i < 3 ? 0.7 : 0.2); u.x += (Math.random() - 0.5) * 0.6; u.z += (Math.random() - 0.5) * 0.6; });
      for (const k of [13, 16]) v[k].addScaledVector(fw, 1.3).y -= 0.6;
      if (this.headshot) for (const k of [5, 18]) v[k].addScaledVector(push, 2.5);
      if (this.pushV) { const q = this.pushV; this.pushV = null; v.forEach((u, i) => i && u.addScaledVector(q, 0.75 + Math.random() * 0.5)); }
      this.rag = { P, v, o: P.map(w => w.clone()), still: 0, sleep: false, fl: P.map(() => 0) };
    }
    const R = this.rag, { P, v, o, fl } = R;
    if (!R.sleep) {
      for (let i = 1; i < P.length; i++) { world.push(P[i], RADIUS[i], 0.2); fl[i] = Math.max(world.floor(P[i].x, P[i].z, P[i].y + 0.4), -1.3) + RADIUS[i]; }
      const n = Math.ceil(Math.min(dt, 0.1) / 0.017), h = Math.min(dt, 0.1) / n;
      let most = 0;
      for (let k = 0; k < n; k++) {
        for (let i = 1; i < P.length; i++) { o[i].copy(P[i]); v[i].y -= 12 * h; v[i].multiplyScalar(1 - 0.4 * h); P[i].addScaledVector(v[i], h); }
        for (let it = 0; it < 8; it++) {
          for (const [a, b, stiff, rest] of STICKS) {
            const d = _c.subVectors(P[b], P[a]), len = d.length() || 1e-6, e = (len - rest) / len * 0.5 * stiff;
            P[a].addScaledVector(d, e); P[b].addScaledVector(d, -e);
          }
          for (let i = 1; i < P.length; i++) if (P[i].y < fl[i]) P[i].y = fl[i];
        }
        // knees only bend forward
        const fwd = _a.crossVectors(_b.subVectors(P[12], P[15]), _c.subVectors(P[2], P[1])).normalize();
        for (const s of [0, 1]) { const hip = P[12 + s * 3], knee = P[13 + s * 3], ank = P[14 + s * 3], off = _c.addVectors(hip, ank).multiplyScalar(0.5).sub(knee).dot(fwd); if (off > 0) knee.addScaledVector(fwd, off + 0.01); }
        for (let i = 1; i < P.length; i++) {
          v[i].subVectors(P[i], o[i]).divideScalar(h);
          if (P[i].y <= fl[i] + 0.01) { const f = Math.max(0, 1 - 9 * h); v[i].x *= f; v[i].z *= f; if (v[i].y < 0) v[i].y = 0; }
          most = Math.max(most, v[i].lengthSq());
        }
      }
      R.still = most < 0.04 ? R.still + dt : 0;
      if (R.still > 1) R.sleep = true;
    }
    // bones lie along their points
    const left = _a.subVectors(P[6], P[9]), hipsL = _b.subVectors(P[12], P[15]);
    basis(Wq[1], hipsL, _c.subVectors(P[2], P[1])); basis(Wq[2], _d.addVectors(left, hipsL), _c.subVectors(P[3], P[2]));
    basis(Wq[3], left, _c.subVectors(P[4], P[3])); basis(Wq[4], left, _c.subVectors(P[5], P[4])); basis(Wq[5], left, _c.subVectors(P[18], P[5]));
    const chestF = _e.set(0, 0, 1).applyQuaternion(Wq[3]), hipF = _g.set(0, 0, 1).applyQuaternion(Wq[1]);
    for (const [b, end, front] of [[6, 7, chestF], [7, 8, chestF], [8, 21, chestF], [9, 10, chestF], [10, 11, chestF], [11, 22, chestF], [12, 13, hipF], [13, 14, hipF], [15, 16, hipF], [16, 17, hipF]]) point(Wq[b], _c.subVectors(P[end], P[b]), front);
    for (const [b, knee, toe] of [[14, 13, 19], [17, 16, 20]]) point(Wq[b], _c.subVectors(P[b], P[knee]), _d.subVectors(P[toe], P[b]));
    Wp[1].copy(P[1]);
    pos.x = P[1].x; pos.z = P[1].z; pos.y = Math.min(pos.y, P[1].y);
    this.gun.obj.visible = false; if (this._chute) { this._chute.visible = false; this._chute.userData.fold(); } if (this._held) this._held.visible = false; if (this._prop) this._prop.visible = false; if (this._slung) this._slung.obj.visible = false;
    this.bones[1].position.copy(Wp[1]).sub(pos);
    for (let i = 1; i < this.bones.length; i++) this.bones[i].quaternion.copy(_u.copy(Wq[PARENT[i]]).invert()).multiply(Wq[i]);
    this.bones[5].scale.setScalar(1);
    for (const b of [12, 15]) this.bones[b].position.copy(OFFSET[b]);
    for (const b of this.tail) { b.rotation.set(0, 0, 0); b.scale.setScalar(1); }
  }
  throwHand(s, style, t, at, sh, yaw) { // s 1: the throwing hand. at holds the grip on the gun, where the hand starts and ends
    const fp = this.first, keys = (fp ? VIEW_HANDS : HANDS)[style][s ? 0 : 1], end = keys.at(-1);
    const place = (k, out) => fp ? this.seen([k[1], k[2], k[3]], out) : out.set(k[1] * Math.sin(yaw) + k[2] * Math.cos(yaw), k[3], k[1] * Math.cos(yaw) - k[2] * Math.sin(yaw)).add(sh);
    if (t >= end[0]) return at.lerp(place(end, _n1), 1 - ease((t - end[0]) / (1 - end[0])));
    const i = keys.findIndex(k => k[0] > t), a = keys[i - 1], b = keys[i], u = ease((t - (a ? a[0] : 0)) / (b[0] - (a ? a[0] : 0)));
    if (a) place(a, _n1); else _n1.copy(at);
    _n1.lerp(place(b, _n2), u);
    if (s && a?.[0] === 0.46) {
      const r = ROUND[style + (fp ? 'V' : '')], w = Math.sin(Math.PI * u);
      if (fp) _n1.add(_n2.set(...r).applyQuaternion(this.viewQ).multiplyScalar(w)); else _n1.add(place([0, ...r], _n2).sub(sh).multiplyScalar(w));
    }
    return at.copy(_n1);
  }
  get chute() {
    if (!this._chute) this.obj.add(this._chute = makeChute(this.seed));
    return this._chute;
  }

  update(dt, world) {
    if (!dt) return;
    const { Wq, Wp, pos, vel, feet } = this, mode = this.mode, dead = mode === 'dead', down = mode === 'down', air = mode === 'fall' || mode === 'chute', sit = mode === 'sit', climb = !!this.climb && !dead && !down; // sit: in a seat, set by the game: seatYaw, and wheel for the driver's hands
    const speed = air || sit || climb ? 0 : Math.hypot(vel.x, vel.z), kneel = this.downT += ((down ? 1 : 0) - this.downT) * Math.min(1, dt * 4.5), crouch = down ? lerp(this.crouch, 1, kneel) : this.crouch, g = gait(speed);
    const swim = air || sit ? 0 : this.swim, prone = down || air || sit || climb ? 0 : this.prone, lie = prone, flat = lie > 0.5, sliding = this.slide > 0.3 && this.grounded, stride = flat ? 0.8 : g[1] * (1 - 0.25 * crouch), duty = g[2], lift = g[3] * (1 - 0.3 * crouch), moving = this.grounded && speed > 0.3 && !sliding && swim < 0.5;
    this.t += dt; this.fired += dt;
    if (dead) { this.deadT += dt; return this.limp(dt, world); }
    this.rag = null; if (this._slung) this._slung.obj.visible = true;
    if (this.grab && (this.grab.t += dt / 0.55) >= 1) this.grab = null;
    if (!this.placed) this.legYaw = this.lastYaw = this.aimYaw;

    // the legs face where you go, or near where you aim; walking backwards they face the aim
    const V_ = this.vault, up = V_ ? Math.sin(Math.PI * V_.u) : 0; // going over or up something
    if (sit) this.legYaw = this.seatYaw;
    else if (V_) this.legYaw = V_.yaw;
    else if (climb) { this.legYaw = this.aimYaw; this.turning = false; }
    else if (flat || swim > 0.5 && speed <= 0.3) { this.legYaw += wrap(this.aimYaw - this.legYaw) * Math.min(1, dt * 6); this.turning = false; }
    else if (speed > 0.3) {
      let rel = wrap(Math.atan2(vel.x, vel.z) - this.aimYaw);
      if (Math.abs(rel) > 1.75) rel = wrap(rel + Math.PI);
      this.legYaw += wrap(this.aimYaw + clamp(rel, -1.1, 1.1) - this.legYaw) * Math.min(1, dt * 8);
      this.turning = false;
    } else {
      if (Math.abs(wrap(this.aimYaw - this.legYaw)) > (air ? 0 : 0.95)) this.turning = true;
      if (this.turning) { this.legYaw += wrap(this.aimYaw - this.legYaw) * Math.min(1, dt * 5); if (Math.abs(wrap(this.aimYaw - this.legYaw)) < 0.1) this.turning = false; }
    }
    const fwd = _f.set(Math.sin(this.legYaw), 0, Math.cos(this.legYaw)), left = _l.set(fwd.z, 0, -fwd.x);

    // hips: lower when crouched, bob and sway with the steps, dip on landing, slump when dying
    if (moving) this.phase = (this.phase + speed / stride * dt) % 1;
    this.mw += ((moving ? 1 : 0) - this.mw) * Math.min(1, dt * 6);
    if (this.grounded && !this.wasGrounded) { this.dip.v += clamp(this.fallSpeed, 0, 14) * 0.12; this.landT = clamp((this.fallSpeed - 6) / 6, 0, 1); }
    this.landT = Math.max(0, this.landT - dt * 1.6);
    const ph = this.phase, off = lerp(0, duty, clamp((speed - 2) / 2, 0, 1)); // walking is highest over the foot, running lowest
    const bob = -g[4] * Math.cos(2 * Math.PI * (2 * ph - off)) * this.mw, sway = g[5] * Math.cos(2 * Math.PI * (ph - duty / 2)) * this.mw;
    const accel = (speed - this.lastSpeed) / dt; this.lastSpeed = speed;
    const lean = spring(this.lean, sit ? -0.1 : g[6] * (1 - 0.6 * this.ads) + crouch * 0.18 + up * 0.5 + (down ? 0.35 * kneel : 0) - this.slide * 0.55 + this.stoop() + clamp(accel * 0.012, -0.12, 0.12) * this.mw, 60, 12, dt);
    const head = Math.atan2(vel.x, vel.z), turn = speed > 1.5 && this.grounded ? wrap(head - (this.lastHead ?? head)) / dt : 0; this.lastHead = head;
    const bank = spring(this.bank, clamp(-turn * speed * 0.03, -0.3, 0.3), 50, 10, dt); // lean into turns
    const twist = Math.sin(2 * Math.PI * ph) * 0.1 * this.mw, hx = spring(this.hitX, 0, 120, 9, dt), hz = spring(this.hitZ, 0, 120, 9, dt), hy = spring(this.hitY, 0, 90, 8, dt);
    // throwing: the trunk coils and drives, the gun hangs on its sling meanwhile
    const thr = this.act?.kind === 'throw' && !dead && !down ? this.act : null, style = !thr ? null : prone > 0.5 ? 'prone' : thr.under ? 'under' : 'over';
    const [coil, pitched, shift] = thr ? track(TRUNK[thr.under ? 'under' : 'over'], Math.min(thr.t, 0.999)) : [0, 0, 0];
    const tw = coil * (1 - 0.65 * prone), tp = pitched * (1 - crouch * 0.4) - (prone > 0.5 ? 0.35 * Math.sin(Math.PI * Math.min(1, thr?.t ?? 0)) + pitched : 0);
    const slung = thr ? ease(clamp(Math.min(thr.t / 0.16, (1 - thr.t) / 0.18), 0, 1)) : 0;
    // swimming: tread when still, front crawl when fast, else breaststroke; under the water the body lies along the way it goes
    let W = null;
    if (swim > 0.01) {
      const vy = this.vy || 0, sp = Math.hypot(speed, vy), k = Math.min(1, dt * 5), under = clamp((-1.4 - pos.y) / 0.4, 0, 1);
      const move = this.strokeMove += (clamp((sp - 0.3) / 0.7, 0, 1) - this.strokeMove) * k, fast = this.strokeFast += (clamp((sp - 2.5) / 0.5, 0, 1) - this.strokeFast) * k;
      this.strokePitch += (clamp(Math.atan2(vy, Math.max(speed, 0.4)), -1.35, 1.35) * under - this.strokePitch) * k;
      const tread = 1 - move, crawl = move * fast * (1 - under), kick = move * fast * under, breast = move * (1 - fast), along = 1.57 - this.strokePitch;
      const was = this.stroke, ph = this.stroke = (was + dt * (0.8 * tread + 0.85 * crawl + 0.7 * breast + 0.65 * kick)) % 1;
      const tilt = tread * lerp(0.15, 0.55, under) + crawl * 1.45 + breast * lerp(1.05, along, under) + kick * along;
      const cy = lerp(0.86 * tread + 1.2 * crawl + 1.08 * (breast + kick), 1.05, under) + 0.035 * Math.sin(2 * Math.PI * ph) * (1 - under);
      W = { under, tread, crawl, kick, breast, ph, was, tilt, cy, sin: Math.sin(tilt), cos: Math.cos(tilt), roll: 0.4 * crawl * Math.sin(2 * Math.PI * ph) };
    }
    // a point a along the body, side out to the left, front ahead of the chest
    const inBody = (o, base, a, side, front) => { o.copy(base).addScaledVector(fwd, a * W.sin + front * W.cos).addScaledVector(left, side); o.y += a * W.cos - front * W.sin; return o; };
    let hipY = air ? 1 : lerp(0.98, down ? lerp(0.56, 0.7, kneel) : 0.56, crouch) - (down ? 0.2 * kneel : 0) - 0.04 * this.mw * Math.min(1, speed / 4) + bob - spring(this.dip, 0, 180, 16, dt);
    hipY = sit ? 0.35 : lerp(hipY, 0.5, this.slide);
    hipY = lerp(lerp(hipY, 0.2, prone), W?.cy ?? hipY, swim);
    Wp[1].set(pos.x, pos.y + hipY, pos.z).addScaledVector(left, sway + Math.sin(this.t * 0.7) * 0.012 * (1 - this.mw)).addScaledVector(fwd, -0.25 * lie - (W ? 0.28 * W.sin * swim : 0));
    const pk = air || sit ? 0 : this.peek * (1 - lie); // leaning out to a side: -1 left, 1 right
    Wp[1].addScaledVector(left, -PEEK.hips * pk);
    Wp[1].addScaledVector(fwd, shift * (1 - prone) * (moving ? 0.3 : 1));
    const sw = W ? swim : 0, mix = (a, b) => W ? lerp(a, b, sw) : a; // from the pose on land to the swimming one
    rot(Wq[1], this.legYaw + twist + tw * 0.3, mix(lerp(lean * 0.35 + hx * 0.3, 1.45, lie) + tp * 0.2, W?.tilt), mix(sway * 2 + bank * 0.7 + this.slide * 0.15 + pk * 0.08 + (V_?.kind === 'vault' ? 0.6 * up : 0), W?.roll));

    // feet
    const floorAt = (x, z) => (swim > 0.01 ? pos.y : world.floor(x, z, pos.y + 0.3)) + ANKLE; // nothing to stand on in deep water
    if (!this.placed && !air && !climb) { this.rests(fwd, left, floorAt); feet.forEach(f => { f.at.copy(f.rest); f.yaw = f.restYaw; }); }
    this.placed = true;
    if (sit) feet.forEach((f, s) => { // feet on the floor in front of the seat
      f.at.copy(pos).addScaledVector(fwd, 0.46).addScaledVector(left, s ? -0.15 : 0.15); f.at.y = pos.y + 0.35 - 0.42 + ANKLE;
      f.pitch = 0; f.yaw = this.legYaw + (s ? -0.1 : 0.1); f.step = null;
    });
    else if (V_) feet.forEach((f, s) => { // vaulting, the legs swing out to one side; climbing, one knee comes up and the other follows
      const k = s ? -1 : 1, over = V_.kind === 'vault';
      _b.copy(Wp[1]).addScaledVector(left, k * 0.12 - (over ? 0.5 * up : 0)).addScaledVector(fwd, over ? (s ? -0.15 : 0.25) * up : s ? -0.15 : 0.3 * up); _b.y -= 0.85 - (over ? 0.35 : s ? 0.2 : 0.45) * up;
      if (Math.hypot(_b.x - V_.edge.x, _b.z - V_.edge.z) < 0.5) _b.y = Math.max(_b.y, V_.edge.y + ANKLE);
      f.at.copy(_b); f.pitch = 0.5 * up; f.yaw = this.legYaw; f.step = null;
    });
    else if (climb) feet.forEach((f, s) => { // on the rungs: one foot and the other hand move up together
      f.at.copy(pos).addScaledVector(fwd, 0.2).addScaledVector(left, s ? -0.13 : 0.13); f.at.y += 0.06 + rung(pos.y, s ? 0.5 : 0);
      f.pitch = 0.15; f.yaw = this.legYaw + (s ? -0.15 : 0.15); f.step = null;
    });
    else if (air) { // in free fall the legs spread and bend; under the parachute they hang
      const fall = mode === 'fall', swing = Math.sin(this.t * 1.3) * 0.06;
      feet.forEach((f, s) => { const k = s ? -1 : 1; f.at.copy(Wp[1]).addScaledVector(left, k * (fall ? 0.24 : 0.12)).addScaledVector(fwd, fall ? -0.32 : 0.1 + k * swing); f.at.y -= fall ? 0.62 : 0.86; f.pitch = fall ? -0.4 : 0.35; f.yaw = this.legYaw + k * 0.2; f.step = null; });
    } else if (flat) { // lying: legs out behind, one knee drawing up at a time when crawling
      feet.forEach((f, s) => {
        const k = s ? -1 : 1, draw = Math.max(0, Math.sin(2 * Math.PI * ph) * k) * this.mw;
        _b.copy(pos).addScaledVector(fwd, -1.05 + 0.3 * draw).addScaledVector(left, k * (0.16 + 0.12 * draw)); _b.y = this.dive && !this.grounded ? Wp[1].y + 0.05 + k * 0.06 : floorAt(_b.x, _b.z); // in a dive they trail in the air
        f.at.lerp(_b, Math.min(1, dt * 14)); f.pitch = 1.3; f.yaw = this.legYaw + k * (0.3 + 0.6 * draw); f.step = null;
      });
    } else if (sliding) { // the front leg out straight, the other folded under
      const e = Math.min(1, dt * 14);
      feet.forEach((f, s) => {
        _b.copy(pos).addScaledVector(fwd, s ? -0.12 : 0.75).addScaledVector(left, s ? -0.17 : 0.09); _b.y = floorAt(_b.x, _b.z) + (s ? 0.03 : 0.02);
        f.at.lerp(_b, e); f.pitch = s ? 1.1 : -0.5; f.yaw = this.legYaw + (s ? -0.5 : 0.1); f.step = null;
      });
    } else if (moving) {
      if (!this.moving) this.blend = 0.15;
      const dir = _a.set(vel.x / speed, 0, vel.z / speed), D = stride * duty, w = lerp(0.11, 0.07, clamp((speed - 1.5) / 3, 0, 1));
      feet.forEach((f, s) => {
        const p = (ph + s * 0.5) % 1; let along, up, pitch;
        if (p < duty) { along = D / 2 - D * p / duty; up = 0; pitch = Math.max(0, (p - duty + 0.15) / 0.15) * 0.4; }
        else { const t = (p - duty) / (1 - duty), e = ease(t); along = -D / 2 + D * e; up = lift * Math.sin(Math.PI * t ** 0.8); pitch = lerp(0.5, -0.25, e); }
        if (p < f.was) this.onStep?.(s, clamp(speed / 6, 0.3, 1));
        f.was = p;
        const x = pos.x + dir.x * along + left.x * w * (s ? -1 : 1), z = pos.z + dir.z * along + left.z * w * (s ? -1 : 1);
        _b.set(x, floorAt(x, z) + up, z);
        if (this.blend > 0) f.at.lerp(_b, 1 - this.blend / 0.15); else f.at.copy(_b);
        f.yaw = this.legYaw; f.pitch = pitch; f.step = null;
      });
      this.blend = Math.max(0, this.blend - dt);
    } else if (this.grounded) {
      this.rests(fwd, left, floorAt);
      if (style === 'over' && crouch < 0.5 && thr.t > 0.18 && thr.t < 0.84) feet.forEach((f, s) => { f.rest.addScaledVector(fwd, s ? -0.14 : 0.36); f.rest.y = floorAt(f.rest.x, f.rest.z); }); // the other foot steps out
      if (this.moving || !this.wasGrounded) feet.forEach(f => { if (f.at.y - floorAt(f.at.x, f.at.z) > 0.03) f.step = { from: f.at.clone(), yaw: f.yaw, t: 0 }; else f.at.y = floorAt(f.at.x, f.at.z); });
      if (!feet.some(f => f.step)) { // step to stay balanced, or to turn
        let worst = null, most = 0.2;
        for (const f of feet) { const e = Math.hypot(f.at.x - f.rest.x, f.at.z - f.rest.z) + Math.abs(wrap(f.yaw - f.restYaw)) * 0.3; if (e > most) { most = e; worst = f; } }
        if (worst) worst.step = { from: worst.at.clone(), yaw: worst.yaw, t: 0 };
      }
      feet.forEach((f, s) => {
        if (!f.step) { f.pitch = s ? 0.55 * this.crouch : 0; return; }
        const st = f.step; st.t = Math.min(1, st.t + dt / 0.22);
        const e = ease(st.t);
        f.at.lerpVectors(st.from, f.rest, e); f.at.y += Math.sin(Math.PI * st.t) * 0.07;
        f.yaw = st.yaw + wrap(f.restYaw - st.yaw) * e; f.pitch = Math.sin(Math.PI * st.t) * 0.2;
        if (st.t >= 1) { f.step = null; this.onStep?.(s, 0.25); }
      });
    } else { // jumping: legs tucked, reaching down when falling fast
      const reach = clamp(-this.vy / 8, 0, 1);
      feet.forEach((f, s) => {
        _b.copy(Wp[1]).addScaledVector(left, s ? -0.11 : 0.11).addScaledVector(fwd, s ? -0.12 : 0.14); _b.y -= 0.6 + 0.25 * reach;
        f.at.lerp(_b, Math.min(1, dt * 12)); f.pitch = 0.3; f.yaw = this.legYaw; f.step = null;
      });
    }
    if (W) feet.forEach((f, s) => { // flutter kick, frog kick, or the treading circle
      const k = s ? -1 : 1, v = 2 * Math.PI * (2 * W.ph) + s * Math.PI, frog = track(FROG, W.ph);
      const flutter = W.crawl + W.kick, a = -0.85 * flutter + frog[0] * W.breast + (-0.7 + 0.08 * Math.sin(v)) * W.tread;
      const side = k * (0.11 * flutter + frog[1] * W.breast + (0.22 + 0.06 * Math.cos(v)) * W.tread);
      const front = 0.2 * Math.sin(2 * Math.PI * 3 * W.ph + s * Math.PI) * flutter + frog[2] * W.breast + (0.2 + 0.16 * Math.cos(v)) * W.tread;
      f.at.lerp(inBody(_b, Wp[1], a, side, front), sw); f.pitch = lerp(f.pitch, W.tilt, sw); f.yaw = this.legYaw + k * (0.15 + 0.5 * W.breast); f.step = null;
    });
    if (!this.grounded) this.fallSpeed = -this.vy;
    this.moving = moving; this.wasGrounded = this.grounded;

    // standing on uneven ground: lower the hips until both feet reach
    if (!air && !flat && !V_ && !W) for (let k = 0; k < 2; k++) {
      let low = 0;
      feet.forEach((f, s) => { const hip = _c.copy(OFFSET[12 + s * 3]).applyQuaternion(Wq[1]).add(Wp[1]), over = hip.distanceTo(f.at) - (THIGH + SHIN) * 0.995 - (moving ? 0.06 : 0); if (over > low && f.at.y < hip.y) low = over; });
      Wp[1].y -= low;
    }

    // body and head turn to the aim; the chest is bladed a little, as when holding a rifle
    const aim = sit ? this.legYaw + clamp(wrap(this.aimYaw - this.legYaw), -1.5, 1.5) : this.aimYaw, pitch = air ? (mode === 'fall' ? -0.9 : 0.1) : flat ? clamp(this.aimPitch, -0.3, 0.6) : this.aimPitch, blade = air ? 0 : 0.3 * (1 - this.sprint) * (1 - prone), breathe = Math.sin(this.t * 1.7);
    const L = this.legYaw, turnTo = (yaw, k) => W ? yaw + wrap(L - yaw) * sw * k : yaw, T = W?.tilt, look = (surface, k) => W && lerp(surface, T - k, W.under);
    rot(Wq[2], turnTo(L + twist + wrap(aim - blade - L - twist) * 0.5, 1) + tw * 0.7, mix(lerp(lean * 0.8 - pitch * 0.2 + hx * 0.6, 1.4, lie) + tp * 0.6, T - 0.08), mix(hz * 0.5 + bank * 0.5 + pk * 0.28, W?.roll));
    rot(Wq[3], turnTo(aim - blade + hy * 0.6, 1) + tw, mix(lerp(lean * (1 - 0.5 * this.ads) - pitch * 0.4 + breathe * 0.012 + hx, 1.25 - pitch * 0.3, lie) + tp, T - 0.15), mix(-sway + hz + bank * 0.3 + pk * 0.45, W?.roll));
    const face = W && look(1 * W.crawl + 0.2 * W.breast + 0.05 * W.tread, 1.15), gulp = W ? Math.max(0, W.roll) * 1.6 : 0; // in the crawl the face turns up to breathe
    rot(Wq[4], turnTo(aim - blade * 0.5, 0.7), mix(-pitch * 0.7 + hx * 0.5 + 0.5 * prone, face + 0.15), mix(pk * 0.3, gulp * 0.4));
    rot(Wq[5], turnTo(aim + hy, 0.7), mix(-pitch * 0.95 + hx * 0.7, face), mix(hz * 0.8 + pk * 0.15, gulp));
    for (const i of [2, 3, 4, 5, 6, 9, 12, 15]) Wp[i].copy(OFFSET[i]).applyQuaternion(Wq[PARENT[i]]).add(Wp[PARENT[i]]);

    // legs reach their feet
    for (const s of [0, 1]) {
      const b = 12 + s * 3, f = feet[s], pole = _p.set(Math.sin(f.yaw), 0, Math.cos(f.yaw)).addScaledVector(left, s ? -0.15 : 0.15);
      if (swim > 0.5) inBody(pole, ZERO, 0, (s ? -2 : 2) * W.breast + (s ? -0.2 : 0.2), 1); else if (flat) pole.copy(left).multiplyScalar(s ? -1 : 1).setY(-0.25); // knees out to the sides
      twoBone(Wp[b], f.at, THIGH, SHIN, pole, Wp[b + 1]);
      point(Wq[b], _c.subVectors(Wp[b + 1], Wp[b]), pole);
      point(Wq[b + 1], _c.subVectors(f.at, Wp[b + 1]), pole);
      Wp[b + 2].copy(Wp[b + 1]).addScaledVector(_c.normalize(), SHIN);
      rot(Wq[b + 2], f.yaw, f.pitch);
    }

    // the gun: at the hip, at the eye when aiming, across the chest when sprinting or busy; then sway, bob and recoil
    const G = this.gun, holding = !air && !this.wheel && !climb && swim < 0.5 && !(V_?.kind === 'climb' && up > 0.3);
    G.obj.visible = holding && !this.scoped && !this.help; // both hands on the one you pick up // through a scope the gun would fill the view
    this.eye.set(0, 0.1, 0.08).applyQuaternion(Wq[5]).add(Wp[5]);
    rot(this.viewQ ??= new Q(), this.aimYaw, -pitch);
    const aimQ = rot(_q, this.aimYaw, -pitch), gq = rot(_r, this.aimYaw + 0.03, -pitch + 0.05), gp = _d.copy(G.butt).applyQuaternion(gq).negate().add(_c.set(-0.13, 0.17, 0.1).applyQuaternion(Wq[3]).add(Wp[3]));
    if (this.first) { rot(gq, this.aimYaw + 0.05, -pitch + 0.03, -0.07); gp.copy(G.sight).applyQuaternion(gq).negate().add(_c.set(-0.1, -0.1, 0.3).applyQuaternion(aimQ).add(this.eye)); } // seen from the eyes: low on the right, all of it in view
    gp.lerp(_e.copy(G.sight).applyQuaternion(aimQ).negate().add(_c.set(0, 0, 0.3).applyQuaternion(aimQ).add(this.eye)), this.first ? this.ads : Math.max(this.ads, prone)); gq.slerp(aimQ, this.first ? this.ads : Math.max(this.ads, prone)); // lying, the rifle stays at the shoulder
    this.low += (((this.act && !thr && this.act.kind !== 'swap' && this.act.kind !== 'swing') || down || this.help || this.grab || V_ ? 0.7 : 0) - this.low) * Math.min(1, dt * 8);
    const run = this.sprint * (1 - this.low) * (1 - slung), pump = -Math.cos(2 * Math.PI * ph); // pump: the left arm, -1 back and 1 forward
    if (run > 0.01) { // sprinting: the gun up in the right hand alone, muzzle to the sky, pumping against the free arm
      const sq = _s.copy(this.first ? this.viewQ : Wq[3]).multiply(rot(_t, 0.2, -1.25, -0.2)), jolt = 0.03 * Math.cos(4 * Math.PI * ph) * (1 + 0.6 * heft(G.kind)); // a heavy gun jolts more
      if (this.first) this.seen([-0.34, -0.27 + jolt, 0.5 - 0.04 * pump], _e); else _e.set(-0.27, 0.13 + jolt, 0.17 - 0.07 * pump).applyQuaternion(Wq[3]).add(Wp[3]);
      gp.lerp(_g.copy(G.wrist[1]).applyQuaternion(sq).negate().add(_e), run); gq.slerp(sq, run);
    }
    if (this.low > 0.01) {
      const sq = _s.copy(Wq[3]).multiply(rot(_t, 0.9, 0.5, 0.3));
      gp.lerp(_e.set(-0.06, 0.02, 0.24).applyQuaternion(Wq[3]).add(Wp[3]), this.low); gq.slerp(sq, this.low);
    }
    if (this.act?.kind === 'swing') { // a blow: back, then through. Chop from over the head, slash across, stab ahead
      const u = this.act.t, up = u < 0.4 ? ease(u / 0.4) : u < 0.6 ? 1 - ease((u - 0.4) / 0.2) : 0, down = u < 0.4 ? 0 : u < 0.6 ? ease((u - 0.4) / 0.2) : 1 - ease((u - 0.6) / 0.4);
      const [a, ar, b, br] = SWINGS[this.act.style] ?? SWINGS.chop;
      const base = this.first ? this.viewQ : Wq[3], at = p => this.first ? this.seen([p[0] - 0.06, p[1] - 0.2, p[2] + 0.34], _e) : _e.fromArray(p).applyQuaternion(Wq[3]).add(Wp[3]); // from the eyes the blow crosses the view
      gp.lerp(at(a), up); gq.slerp(_s.copy(base).multiply(rot(_t, ...ar)), up);
      gp.lerp(at(b), down); gq.slerp(_s.copy(base).multiply(rot(_t, ...br)), down);
    }
    if (slung) { // across the chest, muzzle down; lying, laid beside; from the eyes, out of sight
      const sq = this.first ? _s.copy(this.viewQ).multiply(rot(_t, 0.9, 0.8, 0)) : flat ? rot(_s, this.aimYaw, 0, 1.4) : _s.copy(Wq[3]).multiply(rot(_t, 1.5, 0.95, 0));
      if (this.first) this.seen([-0.1, -0.62, 0.3], _e); else if (flat) _e.copy(Wp[3]).addScaledVector(left, 0.34).setY(pos.y + 0.1); else _e.set(-0.02, -0.14, 0.2).applyQuaternion(Wq[3]).add(Wp[3]);
      gp.lerp(_e, slung); gq.slerp(sq, slung);
    }
    // changing guns: the old one goes down and away, the new one is drawn up and settles; the same for one just picked up
    const h = heft(G.kind), A = this.act?.kind === 'swap' ? this.act : null;
    if (A) this.raise = Math.max(0, A.t * 2 - 1); else this.raise = Math.min(1, this.raise + dt / (0.3 + 0.35 * h));
    const swap = A && A.t < 0.5 ? (A.t * 2) ** 2 : raising(this.raise, h);
    if (swap) {
      gq.multiply(rot(_t, 0.7 * swap, -0.15 * swap, 0.35 * swap));
      gp.add(_c.set(-0.05, -0.3, -0.08).multiplyScalar(swap).applyQuaternion(this.first ? this.viewQ : Wq[3]));
    }
    if (flat) gp.y = Math.max(gp.y, pos.y + 0.12); // not into the ground
    const r = this.reload, tilt = r === null ? 0 : Math.sin(Math.PI * clamp(r * 1.1 - 0.05, 0, 1));
    if (tilt) { gq.multiply(rot(_t, 0.15 * tilt, -0.25 * tilt, 0.55 * tilt)); if (this.first) gp.add(_c.set(0.06, 0.08, 0.04).multiplyScalar(tilt).applyQuaternion(this.viewQ)); else gp.y -= 0.05 * tilt; } // from the eyes, brought up where you see it
    const yawRate = wrap(aim - this.lastYaw) / dt, pitchRate = (pitch - this.lastPitch) / dt, k = 1 - 0.75 * this.ads;
    this.lastYaw = aim; this.lastPitch = pitch;
    // a heavy gun lags further behind the view and comes to rest later
    const stiff = 160 - 90 * h, damp = 1.2 * Math.sqrt(stiff), loose = 1 + 0.8 * h;
    const sx = spring(this.swayX, clamp(-yawRate * 0.025, -0.15, 0.15) * loose, stiff, damp, dt), sy = spring(this.swayY, clamp(pitchRate * 0.025 - (this.vy || 0) * 0.008, -0.12, 0.12) * loose, stiff, damp, dt);
    const cant = spring(this.cant, clamp(-(vel.x * Math.cos(aim) - vel.z * Math.sin(aim)) * 0.025, -0.12, 0.12), 60, 11, dt); // strafing tilts the gun
    const [, , hard] = KICK[GUNS[G.kind]?.cls] ?? KICK.rifle, give = 1.3 * Math.sqrt(hard);
    const kick = spring(this.kick, 0, hard, give, dt), rise = spring(this.rise, 0, hard, give, dt), roll = spring(this.roll, 0, hard, give, dt);
    // breathing when still; the steps swing it, further and lower when it is heavy
    const still = (1 - this.mw) * k, br = Math.sin(this.t * 1.6), step = this.mw * k * (1 + 0.8 * h) * (1 - this.sprint);
    const jog = Math.sin(4 * Math.PI * ph) * 0.008 * step, stride_ = Math.sin(2 * Math.PI * ph) * step;
    _g.copy(G.wrist[1]).applyQuaternion(gq); gp.add(_g); // the muzzle turns about the hand that holds it
    gq.multiply(rot(_t, sx * k + stride_ * 0.012, sy * k - rise + Math.sin(this.t * 1.6 - 0.7) * 0.008 * still, (sx * 0.6 + cant) * k + roll + stride_ * 0.03));
    gp.sub(_g.copy(G.wrist[1]).applyQuaternion(gq));
    gp.add(_c.set(sx * 0.04 * k * loose + stride_ * 0.009 + Math.sin(this.t * 0.73) * 0.003 * still, jog + br * 0.004 * still, -kick).applyQuaternion(gq));
    if (G.slide) { // the slide, the bolt or the pump
      const act = GUNS[G.kind].action, u = this.cycle;
      const back = act === 'pump' ? (u === null ? 0 : Math.sin(Math.PI * clamp(u * 1.6, 0, 1))) : act === 'bolt' ? (u > 0.25 && u < 0.7 ? Math.sin(Math.PI * (u - 0.25) / 0.45) : 0) : this.fired < 0.03 ? this.fired / 0.03 : Math.max(0, 1 - (this.fired - 0.03) / 0.07);
      G.slide.position.z = -back * (act === 'pump' ? 0.1 : act === 'bolt' ? 0.075 : 0.04);
    }
    this.gq.copy(gq);

    // arms: on the gun; the left hand does the reload, the plates and the med kit; in the air they spread or hold the lines
    for (const s of [0, 1]) {
      const b = 6 + s * 3, at = _a.copy(G.wrist[s]).applyQuaternion(gq).add(gp), pole = _p.set(s ? -0.8 : 0.3, s ? -0.6 : -1, s ? -0.1 : 0.1).applyQuaternion(Wq[3]);
      let free = false;
      if (V_ && (V_.kind === 'climb' || !s) && V_.u > 0.05 && V_.u < 0.75) { // a hand, or both, on the top edge
        free = true; const k2 = s ? -1 : 1;
        at.set(V_.edge.x, V_.edge.y + 0.04, V_.edge.z).addScaledVector(left, k2 * 0.22); pole.set(k2, -0.3, -0.5).applyQuaternion(Wq[3]);
        if (this.first) at.lerp(this.seen([k2 * 0.24, -0.25, 0.44], _g), 0.85); // planted where you can see it
      } else if (!holding) {
        free = true;
        const k2 = s ? -1 : 1;
        if (climb) { at.copy(pos).addScaledVector(fwd, 0.3).addScaledVector(left, k2 * 0.2); at.y += 1.3 + rung(pos.y, s ? 0 : 0.5); pole.set(k2, -1, -0.2).applyQuaternion(Wq[3]); }
        else if (this.wheel) { at.copy(this.wheel).addScaledVector(left, k2 * 0.16); pole.set(k2 * 0.6, -1, 0).applyQuaternion(Wq[3]); } // both hands on the wheel
        else if (mode === 'fall') { at.copy(Wp[b]).addScaledVector(left, k2 * 0.5).addScaledVector(fwd, 0.15); at.y += 0.12; }
        else if (mode === 'chute') { at.copy(Wp[b]).addScaledVector(left, k2 * 0.08); at.y += 0.5; }
        else { at.copy(Wp[b]).addScaledVector(fwd, 0.12); at.y -= 0.52; }
        if (!this.wheel && !climb) pole.set(0, -1, -0.3);
      }
      if (thr) {
        free = true;
        this.throwHand(s, style, thr.t, at, Wp[b], aim);
        if (flat) { at.y = Math.max(at.y, pos.y + 0.1); pole.set(s ? -1 : 1, -0.4, 0).applyQuaternion(Wq[3]); }
        else pole.set(s ? -1 : 0.5, s ? -0.35 : -1, s ? -0.1 : 0).applyQuaternion(Wq[3]); // the throwing elbow high and out
      } else if (free) ; else if (!s && r !== null) at.copy(this.reloadHand(r, gq, gp, Wq[3], Wp[3]));
      else if (!s && run > 0.01) { // the free arm swings opposite the left leg, elbow bent
        const u = ease((pump + 1) / 2);
        if (this.first) this.seen([lerp(0.27, 0.15, u), lerp(-0.5, -0.13, u), lerp(0.2, 0.46, u)], _g); else _g.set(lerp(0.24, 0.08, u), lerp(-0.22, 0.2, u), lerp(-0.34, 0.33, u)).applyQuaternion(Wq[3]).add(Wp[3]);
        at.lerp(_g, run);
        if (run > 0.5) { free = true; pole.set(0.4, -0.3, -1).applyQuaternion(Wq[3]); }
      }
      if (free && !s && holding && !run && !V_) pole.set(0.5, -0.4, -0.6).applyQuaternion(Wq[3]); // the elbow out and back
      else if (!s && ACTS[this.act?.kind]) { this.actHand(this.act, at); free = this.act.t > 0.08 && this.act.t < 0.93; }
      else if (!s && swap > 0) { at.lerp(this.first ? this.seen([0.12, -0.3, 0.38], _g) : _g.set(0.2, -0.26, 0.08).applyQuaternion(Wq[3]).add(Wp[3]), swap * 0.6); } // the left hand leaves it on the way down
      else if (this.help || (!s && this.grab)) { // both hands pumping on the mate or working the desk; one down to the loot
        const w = this.help ? 1 : Math.sin(Math.PI * this.grab.t), push = this.help ? 0.05 * Math.sin(this.t * 9) : 0, k2 = s ? -1 : 1;
        _g.copy(this.help ?? this.grab.at);
        if (this.help) { _g.addScaledVector(left, k2 * 0.07); _g.y += 0.1 + push; }
        if (this.first) _g.lerp(this.seen([this.help ? k2 * 0.11 : 0.08, this.help ? -0.24 + push : -0.17, 0.46], _b), 0.85);
        at.lerp(_g, w); free = w > 0.5;
      }
      else if (this.cycle !== null && GUNS[G.kind].action === 'bolt' && s) { // the right hand works the bolt
        const u = this.cycle, k = u < 0.25 ? ease(u / 0.25) : u > 0.7 ? 1 - ease((u - 0.7) / 0.3) : 1, back = u > 0.25 && u < 0.7 ? Math.sin(Math.PI * (u - 0.25) / 0.45) : 0;
        at.lerp(_g.set(-0.05, 0.03 + 0.02 * back, -0.06 - 0.09 * back).applyQuaternion(gq).add(gp), k);
      }
      else if (this.cycle !== null && GUNS[G.kind].action === 'pump' && !s) at.add(_g.set(0, 0, -0.1 * Math.sin(Math.PI * clamp(this.cycle * 1.6, 0, 1))).applyQuaternion(gq)); // the pump
      if (W) { // the arms: hand over hand, the sweep of the breaststroke, or sculling
        const k = s ? -1 : 1, u = 2 * Math.PI * ((W.ph + s * 0.5) % 1), v = 2 * Math.PI * (1.5 * W.ph), B = track(BREAST, W.ph), other = W.breast + W.kick;
        const a = 0.54 * Math.cos(u) * W.crawl + (B[0] - 0.35 * W.under * B[3]) * other - 0.22 * W.tread;
        const side = k * ((0.07 + 0.24 * Math.max(0, -Math.sin(u))) * W.crawl + B[1] * other + (0.28 + 0.14 * Math.cos(v)) * W.tread);
        const front = 0.34 * Math.sin(u) * W.crawl + B[2] * other + (0.3 + 0.07 * Math.sin(v)) * W.tread;
        at.lerp(inBody(_g, Wp[b], a, side, front), sw);
        if (sw > 0.5) { free = true; inBody(pole, ZERO, -0.3, k, 0.3 * other - 0.8 * (W.crawl + 0.5 * W.tread)); }
      }
      twoBone(Wp[b], at, UPPER, FORE, pole, Wp[b + 1]);
      point(Wq[b], _c.subVectors(Wp[b + 1], Wp[b]), pole);
      point(Wq[b + 1], _c.subVectors(at, Wp[b + 1]), pole);
      Wp[b + 2].copy(Wp[b + 1]).addScaledVector(_c.normalize(), FORE);
      if (free) point(Wq[b + 2], _c, fwd); else Wq[b + 2].multiplyQuaternions(gq, GRIP[s]);
    }
    if (W && this.onStroke && swim > 0.5) {
      const hit = at => W.was < at && W.ph >= at || W.ph < W.was && (at > W.was || at <= W.ph);
      if (W.crawl > 0.5) { if (hit(0)) this.onStroke('crawl', Wp[8]); if (hit(0.5)) this.onStroke('crawl', Wp[11]); }
      else if (W.tread > 0.5) { if (hit(0)) this.onStroke('tread', Wp[3]); }
      else if (hit(0.35)) this.onStroke('breast', _e.addVectors(Wp[8], Wp[11]).multiplyScalar(0.5));
      if ((this.breath += dt) > 2.6) { this.breath = 0; this.onStroke('breath', this.eye); }
    }
    const held = this.act?.kind === 'throw' && this.act.t < THROW.rel;
    if (held && this._held?.userData.kind !== this.act.nk) { if (this._held) this.obj.remove(this._held); const n = this.act.nk; this._held = inHand(n, GUNS[n] ? [0, 0, n === 'pan' ? -0.02 : -0.04] : [0, -0.07, 0]); this._held.userData.kind = n; this.obj.add(this._held); }
    if (this._held) { this._held.visible = held; if (held) this._held.position.set(0, -0.075, 0.02).applyQuaternion(Wq[11]).add(Wp[11]).sub(pos); }
    const prop = PROPS[this.act?.kind], shows = prop && this.act.t > prop[0] && this.act.t < prop[1], what = shows && (this.act.gear ?? prop[2]);
    if (shows && this._prop?.userData.kind !== what) { if (this._prop) this.obj.remove(this._prop); this._prop = this.act.gear ? inHand(what, [0, -0.2, 0.03]) : inHand(what, prop[3], prop[4]); if (what === 'plate') this._prop.children[0].rotation.y = Math.PI; else if (what === 'syringe') this._prop.children[0].scale.setScalar(1.3); this._prop.userData.kind = what; this.obj.add(this._prop); }
    if (this._prop) { this._prop.visible = !!shows; if (shows) { this._prop.position.copy(Wp[8]).sub(pos); this._prop.quaternion.copy(this.act.kind === 'plate' ? Wq[3] : Wq[8]); } }
    this.sling();
    fingers(this, dt);
    const { feed, loads, how = 'mag' } = GUNS[G.kind];
    if (r !== null) {
      let shown, held;
      if (feed === 'hand') { const u = (r * loads) % 1; shown = held = u < 0.55 && r < 0.95; } // a few at a time from the pouch into the gun
      else if (feed === 'top') shown = held = r > 0.2 && r < 0.55;
      else { held = r > 0.2 && r < 0.8; shown = !(r > 0.3 && r < 0.5); } // the magazine leaves with the hand, and comes back with it
      G.mag.visible = shown;
      if (held) G.mag.position.copy(Wp[8]).sub(gp).applyQuaternion(_u.copy(gq).invert()).add(_c.set(0, feed ? 0 : 0.06 * G.up, 0));
      else G.mag.position.copy(G.magAt);
      for (const [at, name] of RELOADS[how]) if (r >= at && this.sounded < at) this.onSound?.(name);
      this.sounded = r;
    } else { G.mag.visible = !feed; G.mag.position.copy(G.magAt); this.sounded = 0; }

    // the whole body turns: face down in free fall, swinging under the parachute
    let R = null, pivot = Wp[1];
    if (mode === 'fall') R = rot(_t, 0, 1.25, Math.sin(this.t * 2.1) * 0.06);
    else if (mode === 'chute') R = rot(_t, 0, 0, Math.sin(this.t * 1.1) * 0.05);
    if (R) {
      if (pivot === Wp[1]) pivot = _g.copy(Wp[1]);
      for (let i = 1; i < Wp.length; i++) { Wp[i].sub(pivot).applyQuaternion(R).add(pivot); Wq[i].premultiply(R); }
      this.eye.sub(pivot).applyQuaternion(R).add(pivot);
    }
    const all4 = this.downT < 0.01 ? 0 : ease(Math.min(1, this.downT * 1.02));
    this.crawl(dt, world, all4);
    if (all4 > 0.25) G.obj.visible = false; // no gun in the hands of one who is down
    G.obj.position.copy(gp).sub(pos); G.obj.quaternion.copy(gq);
    if (G.wrist[0].x > 0.15 && G.extra) // two pistols: the second one goes where the left hand goes
      G.extra.children.at(-1).position.copy(Wp[8]).sub(gp).applyQuaternion(_t.copy(gq).invert()).sub(G.wrist[0]).add(_g.set(TWIN, 0, -0.04));
    this.muzzle.copy(G.muzzle).applyQuaternion(gq).add(gp);
    (this.port ??= new V()).set(-0.04, 0.03, 0.02).applyQuaternion(gq).add(gp); // where the empty cases come out
    if (mode === 'chute') { this.chute.visible = true; this.chute.userData.update(dt, this.t, this.legYaw, pos, Wp, Wq); } // the canopy above
    else if (this._chute?.visible) { this._chute.visible = false; this._chute.userData.fold(); }

    // world turns become each bone's own
    this.bones[1].position.copy(Wp[1]).sub(pos);
    for (let i = 1; i < this.bones.length; i++) this.bones[i].quaternion.copy(_u.copy(Wq[PARENT[i]]).invert()).multiply(Wq[i]);
    this.bones[5].scale.setScalar(this.fp ? 1e-4 : 1);
    if (this.suit === 'veil') { // the drape: it lifts off the ground as you get low, and swings as you move
      const up_ = Wp[1].y - pos.y, tip = air || lie > 0.5 ? 0 : Math.max(0, Math.acos(clamp((up_ - 0.04) / 0.66, 0, 1)) - lean * 0.35);
      const go = air ? 0 : Math.min(1, speed / 5), wave = Math.sin(this.t * (2 + speed) + ph * 2) * (0.03 + 0.09 * go);
      this.tail[0].rotation.set(sit ? 0.15 : tip * 0.65 + go * 0.2 + wave * 0.5, 0, sway * 1.5 + bank * 0.4);
      this.tail[1].rotation.set(sit ? 0 : tip * 0.45 + go * 0.25 + wave, 0, sway * 2 + bank * 0.3);
      this.tail[0].scale.set(1, sit ? 0.45 : 1, 1); // in a seat it is bunched up
    }
  }

  // Knocked down: on hands and knees. Knees and hands are put on the ground and stay there until they are
  // picked up; the trunk hangs between them. k: how far from the other pose into this one
  crawl(dt, world, k) {
    const { Wq, Wp, pos, vel, bones } = this;
    this.flatHands = k;
    if (!k) {
      if (this.limbs) { this.limbs = null; for (const b of [12, 15]) bones[b].position.copy(OFFSET[b]); }
      return;
    }
    const fwd = _f.set(Math.sin(this.legYaw), 0, Math.cos(this.legYaw)), left = _l.set(fwd.z, 0, -fwd.x);
    const floor = p => world.floor(p.x, p.z, pos.y + 0.5), place = (out, ahead, side) => { out.copy(pos).addScaledVector(fwd, ahead).addScaledVector(left, side); out.y = floor(out); return out; };
    const speed = Math.hypot(vel.x, vel.z), moving = speed > 0.15, stride = 0.6, duty = 0.65, D = stride * duty;
    const SPOT = [[-0.22, 0.12], [-0.22, -0.12], [0.33, 0.2], [0.33, -0.2]]; // left knee, right knee, left hand, right hand
    if (!this.limbs) this.limbs = SPOT.map(([z, x]) => ({ at: place(new V(), z, x), from: new V(), step: null, was: 0, up: 0 }));
    this.cphase = ((this.cphase ?? 0) + (moving ? speed / stride * dt : 0)) % 1;
    this.going = moving ? (this.going ?? 0) + dt : 0;
    const ph = this.cphase, rest = _n1;
    this.limbs.forEach((m, i) => {
      place(rest, ...SPOT[i]);
      if (moving) { // a knee goes with the other side's hand
        const p = (ph + [0, 0.5, 0.58, 0.08][i]) % 1;
        let along, up = 0;
        if (p < duty) along = D / 2 - D * p / duty;
        else { const t = (p - duty) / (1 - duty); along = -D / 2 + D * ease(t); up = (i < 2 ? 0.045 : 0.08) * Math.sin(Math.PI * t); }
        if (p < m.was) this.onStep?.(i % 2, 0.2);
        m.was = p;
        _n2.copy(rest).addScaledVector(_n3.set(vel.x / speed, 0, vel.z / speed), along); _n2.y = floor(_n2);
        if (this.going < 0.2) m.at.lerp(_n2, this.going * 5); else m.at.copy(_n2); // ease in from where they rested
        m.at.y = _n2.y; m.up = up; m.step = null;
      } else {
        if (!m.step && !this.limbs.some(o => o.step) && Math.hypot(m.at.x - rest.x, m.at.z - rest.z) > 0.11) { m.step = { t: 0 }; m.from.copy(m.at); }
        m.up = 0;
        if (m.step) { const t = m.step.t = Math.min(1, m.step.t + dt / 0.3); m.at.lerpVectors(m.from, rest, ease(t)); m.up = 0.05 * Math.sin(Math.PI * t); if (t >= 1) m.step = null; }
        m.at.y = floor(m.at);
      }
    });
    const [kl, kr, hl, hr] = this.limbs, slope = Math.atan2((hl.at.y + hr.at.y - kl.at.y - kr.at.y) / 2, 0.55);
    const breathe = Math.sin(this.t * 2.4) * (moving ? 0.012 : 0.045), strain = moving ? 0 : Math.sin(this.t * 0.9) * 0.035, sway = moving ? Math.sin(2 * Math.PI * ph) : 0;
    const Tq = this.Tq ??= bones.map(() => new Q()), knee = [_a, _b], root = [_c, _d], P1 = _e;
    const yaw = this.legYaw + sway * 0.07, roll = sway * 0.05 + strain;
    rot(Tq[1], yaw, 1.38 - slope, roll);
    rot(Tq[2], this.legYaw, 1.46 - slope + breathe, roll * 0.6);
    rot(Tq[3], this.legYaw - sway * 0.07, 1.52 - slope + breathe, -roll * 0.4);
    const look = this.legYaw + clamp(wrap(this.aimYaw - this.legYaw), -0.9, 0.9), hang = moving ? 0.1 : 0.18 + 0.2 * Math.sin(this.t * 0.55);
    rot(Tq[4], (look + this.legYaw) / 2, 0.85 - slope * 0.5);
    rot(Tq[5], look, hang + breathe * 2, strain);
    // the hips sit as high as the thighs put them over the knees
    place(P1, -0.22, 0).addScaledVector(left, strain * 0.6);
    let high = 0;
    [kl, kr].forEach((m, s) => {
      knee[s].copy(m.at); knee[s].y += 0.075 + m.up;
      const hip = root[s].copy(OFFSET[12 + s * 3]).applyQuaternion(Tq[1]).add(P1), d = Math.hypot(hip.x - knee[s].x, hip.z - knee[s].z);
      high += (m.at.y + 0.075 + Math.sqrt(Math.max(0.01, THIGH * THIGH - d * d))) / 2;
    });
    P1.y = high + 0.05 * Math.cos(1.38 - slope);
    for (const s of [0, 1]) {
      const b = 12 + s * 3, side = s ? -1 : 1;
      root[s].copy(OFFSET[b]).applyQuaternion(Tq[1]).add(P1);
      root[s].sub(knee[s]).setLength(THIGH).add(knee[s]); // the hip joint gives a little inside the pelvis
      point(Tq[b], _n1.subVectors(knee[s], root[s]), fwd);
      // the shin lies back along the ground, toes down
      _n2.copy(knee[s]).addScaledVector(fwd, -SHIN).addScaledVector(left, side * 0.02); _n2.y = floor(_n2) + 0.075 + (s ? kr : kl).up;
      _n2.sub(knee[s]).normalize();
      point(Tq[b + 1], _n2, _n3.set(0, -1, 0));
      rot(Tq[b + 2], this.legYaw + side * 0.08, 1.45);
      this.feet[s].at.copy(knee[s]).addScaledVector(_n2, SHIN); this.feet[s].yaw = this.legYaw; this.feet[s].step = null; // to rise from
    }
    // arms straight down to the hands, elbows a little out and back
    _n4.set(0, 0.2, 0);
    Wp[2].copy(OFFSET[2]).applyQuaternion(Tq[1]).add(P1);
    Wp[3].copy(OFFSET[3]).applyQuaternion(Tq[2]).add(Wp[2]);
    [hl, hr].forEach((m, s) => {
      const b = 6 + s * 3, side = s ? -1 : 1, sh = _n1.copy(OFFSET[b]).applyQuaternion(Tq[3]).add(Wp[3]), at = _n2.copy(m.at);
      at.y += 0.027 + m.up;
      const pole = _n4.copy(fwd).multiplyScalar(-1).addScaledVector(left, side * 0.45);
      twoBone(sh, at, UPPER, FORE, pole, Wp[b + 1]);
      point(Tq[b], _n3.subVectors(Wp[b + 1], sh), fwd);
      point(Tq[b + 1], _n3.subVectors(at, Wp[b + 1]), fwd);
      _n3.copy(fwd).addScaledVector(left, -side * 0.12).normalize();
      point(Tq[b + 2], _n3, _n4.crossVectors(_n3, _y.set(0, 1, 0)).multiplyScalar(side).clone());
    });
    // turn every bone from where it was toward this, then lay the chain out again
    for (let i = 1; i < bones.length; i++) Wq[i].slerp(Tq[i], k);
    Wp[1].lerp(P1, k);
    for (const s of [0, 1]) {
      const b = 12 + s * 3, own = _n1.copy(root[s]).sub(P1).applyQuaternion(_u.copy(Tq[1]).invert());
      bones[b].position.copy(OFFSET[b]).lerp(own, k);
    }
    for (let i = 2; i < bones.length; i++) Wp[i].copy(i === 12 || i === 15 ? bones[i].position : OFFSET[i]).applyQuaternion(Wq[PARENT[i]]).add(Wp[PARENT[i]]);
    this.eye.set(0, 0.1, 0.08).applyQuaternion(Wq[5]).add(Wp[5]);
  }

  seen(at, out) { return out.fromArray(at).applyQuaternion(this.viewQ).add(this.eye); } // a place in front of the eyes
  stoop() { // bending over: the needle into the thigh, a hand on a mate, a reach to the ground
    const A = this.act;
    return 0.55 * Math.sin(Math.PI * this.landT) + (A?.kind === 'heal' ? 0.3 * Math.sin(Math.PI * clamp((A.t - 0.25) / 0.6, 0, 1)) : 0) + (this.help ? 0.35 : 0) + (this.grab ? 0.6 * Math.sin(Math.PI * this.grab.t) : 0);
  }
  actHand(act, at) { // the left hand's place in a plate or med kit: at holds the grip on the gun, and gets the answer
    const keys = ACTS[act.kind], { Wq, Wp } = this, t = act.t;
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const [a, pa] = keys[i], [b, pb] = keys[i + 1], k = ease(clamp((t - a) / (b - a), 0, 1));
    const place = (name, out) => name === 'grip' ? out.copy(at) : this.first ? this.seen(VIEW[name], out) : name === 'thigh' ? out.set(0.02, -0.14, 0.1).applyQuaternion(Wq[12]).add(Wp[12]) : out.fromArray(SPOTS[name]).applyQuaternion(Wq[3]).add(Wp[3]); // seen from the eyes, it comes up into view
    return at.copy(place(pa, _n1).lerp(place(pb, _n2), k));
  }
  reloadHand(r, gq, gp, cq, cp) { // the left hand's place at reload progress r
    const { feed, loads } = GUNS[this.gun.kind];
    if (feed === 'hand') { // to the pouch and to where it loads, again and again
      const u = (r * loads) % 1, w = Math.min(1, r / 0.06, (1 - r) / 0.06), e = ease(u < 0.5 ? u / 0.5 : 1 - (u - 0.5) / 0.5);
      _b.set(0.14, -0.16, 0.16).applyQuaternion(cq).add(cp).lerp(_e.copy(this.gun.magAt).add(_c.set(0.01, -0.04, 0.05)).applyQuaternion(gq).add(gp), e);
      return _b.lerp(_e.copy(this.gun.wrist[0]).applyQuaternion(gq).add(gp), 1 - w);
    }
    let i = 0;
    const path = feed === 'top' ? TOP : RELOAD;
    while (i < path.length - 2 && r > path[i + 1][0]) i++;
    const [a, pa] = path[i], [b, pb] = path[i + 1], t = ease(clamp((r - a) / (b - a), 0, 1)), G = this.gun;
    const place = (name, out) => {
      if (name === 'guard') return out.copy(G.wrist[0]).applyQuaternion(gq).add(gp);
      if (name === 'pouch' && this.first) return this.seen(VIEW.pouch, out);
      if (name === 'pouch') return out.set(0.1, -0.12, 0.18).applyQuaternion(cq).add(cp);
      if (name === 'over' || name === 'seat') return out.copy(G.magAt).add(_c.set(0.01, name === 'over' ? 0.1 : 0.04, -0.02)).applyQuaternion(gq).add(gp);
      return out.copy(G.magAt).add(_c.set(0.03, name === 'top' ? 0.12 : (name === 'out' ? -0.26 : -0.1) * G.up, name === 'top' ? -0.12 : 0)).applyQuaternion(gq).add(gp);
    };
    return place(pa, _b).lerp(place(pb, _e), t);
  }

  rests(fwd, left, floorAt) { // where the feet stand when still: apart, the left one forward
    this.feet.forEach((f, s) => {
      const c = this.crouch;
      f.rest.copy(this.pos).addScaledVector(left, s ? -0.14 - 0.03 * c : 0.14 + 0.03 * c).addScaledVector(fwd, s ? -0.08 - 0.14 * c : 0.1 + 0.2 * c);
      f.rest.y = floorAt(f.rest.x, f.rest.z) + (s ? 0.03 * c : 0); f.restYaw = this.legYaw + (s ? -0.35 - 0.2 * c : 0.1);
    });
  }
}

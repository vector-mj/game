// The fingers, seen from your own eyes: the hands are their own mesh, with a shape to morph into
// for each pose. Poses: 'grip', 'open', 'pinch', 'trigger'.
import * as THREE from '../../vendor/three.js';
import { builder, hand, person, BODYMAT } from './body.js';
import { GUNS } from './guns.js';
import { handKeys, handAt, magState } from './reload.js';

const open = { fingers: [[0.2, 0.15, 0.15], [0.15, 0.1, 0.1], [0.2, 0.15, 0.15], [0.3, 0.2, 0.2]], thumb: 'open' };
const pinch = { fingers: [[0.8, 0.9, 0.8], [0.6, 0.65, 0.6], [0.7, 0.8, 0.8], [0.8, 0.85, 0.85]], thumb: 'pinch' };
const pull = { fingers: [[1.2, 1.45, 1.55], [1, 1, 1], [1, 1, 1], [1, 1, 1]] };
// morph targets after the first (fingers laid flat): which hand, and its shape
const SHAPES = [[0, open], [1, open], [0, pinch], [1, pinch], [1, pull]];

// Ask for a pose this frame, from code that runs before fingers(). s: 0 left, 1 right. amount: 0 (grip) to 1
export function setHand(soldier, s, name, amount = 1) { (soldier.asked ??= [])[s] = [name, amount]; }

// what the hands do on their own: [progress, pose, amount], held until the next one
const step = (keys, t) => keys.findLast(k => k[0] <= t) ?? keys[0];
// the left hand in a reload, from the same path that moves it: on the gun, holding the magazine, or reaching
function reloading(u, g, r) {
  const how = g.how ?? (g.feed === 'top' ? 'clip' : 'mag'), [from, to, k] = handAt(handKeys(how, u.dry, u.gun), r);
  if (from === 'guard' && k < 0.3 || to === 'guard' && k > 0.8) return [0, 'grip'];
  return [0, magState(how, r, u.dry)?.[0] === 'hand' ? 'pinch' : 'open'];
}
const PLATE = [[0, 'grip'], [0.04, 'open'], [0.14, 'grip'], [0.8, 'open'], [0.95, 'grip']];
const HEAL = [[0, 'grip'], [0.03, 'open'], [0.09, 'pinch'], [0.86, 'open'], [0.96, 'grip']];
const BOLT = [[0, 'grip'], [0.06, 'open', 0.6], [0.2, 'pinch'], [0.74, 'open', 0.6], [0.9, 'grip']];
const PIN = [[0, 'grip'], [0.08, 'pinch'], [0.34, 'open', 0.6], [0.9, 'grip']];

function wanted(u, s) {
  const g = GUNS[u.gun.kind], r = u.reload, a = u.act;
  if (a?.kind === 'throw') return !s ? step(PIN, a.t) : a.t < 0.5 ? [0, 'grip'] : a.t < 0.85 ? [0, 'open'] : [0, 'grip'];
  if (s) return g.action === 'bolt' && u.cycle !== null ? step(BOLT, u.cycle) : [0, 'grip'];
  if (r !== null) return g.feed === 'hand' ? [0, (r * g.loads) % 1 < 0.55 ? 'pinch' : 'open', 0.7] : reloading(u, g, r);
  if (a?.kind === 'plate') return step(PLATE, a.t);
  if (a?.kind === 'heal') return step(HEAL, a.t);
  if (a?.kind === 'swap') return [0, 'open', Math.sin(Math.PI * a.t)];
  if (u.help) return [0, 'open', 0.7];
  if (u.grab) return u.grab.t < 0.5 ? [0, 'open'] : [0, 'grip'];
  if (u.sprint > 0.5) return [0, 'open', 0.3];
  return [0, 'grip'];
}

// once a frame: ease the weight of every shape toward what is wanted
export function fingers(u, dt) {
  const w = u.curls ??= SHAPES.map(() => 0), edge = u.vault?.kind === 'climb' || u.mode === 'fall';
  u.handT = (u.handT ?? 0) + dt;
  const want = [0, 1].map(s => {
    const [, name, amount = 1] = wanted(u, s), [n, k] = u.asked?.[s] ?? (edge ? ['open', 0.8] : [name, amount]);
    return { name: n, k };
  });
  const breath = 0.035 + 0.035 * Math.sin(u.handT * 1.7); // never quite still
  u.pulled = Math.max(0, (u.pulled ?? 0) - dt * 9);
  SHAPES.forEach(([s, shape], i) => {
    const { name, k } = want[s];
    let to = shape === open ? (name === 'open' ? k : breath * (s ? 0.4 : 1)) : shape === pinch ? (name === 'pinch' ? k : 0) : Math.max(u.pulled > 0 ? 1 : 0, name === 'trigger' ? k : 0);
    if (u.flatHands) to = 0; // on the ground the hands lie flat
    const fast = shape === pull && to > w[i] ? 60 : 16;
    w[i] += (to - w[i]) * Math.min(1, dt * fast);
  });
  u.asked = null;
}

// both hands of one soldier, with every shape
export function handShapes(look, seed) {
  const P = person(seed), build = (which, pose) => {
    const M = builder(0);
    for (const s of [0, 1]) hand(M, P, look, 0, s, s === which ? pose : null);
    return M.done(P.offset);
  };
  const g = build(), flat = g.morphAttributes.position[0], less = (a, b) => new THREE.Float32BufferAttribute(a.array.map((v, i) => v - b.array[i]), 3);
  const posed = SHAPES.map(([s, shape]) => build(s, shape));
  g.morphAttributes.position = [flat, ...posed.map(p => less(p.attributes.position, g.attributes.position))];
  g.morphAttributes.normal = [new THREE.Float32BufferAttribute(flat.count * 3, 3), ...posed.map(p => less(p.attributes.normal, g.attributes.normal))];
  return g;
}

// the body without its hands: the same points, fewer triangles
const bare = new WeakMap();
function handless(g) {
  let out = bare.get(g);
  if (out) return out;
  const ind = g.attributes.skinIndex, wt = g.attributes.skinWeight, idx = g.index.array, keep = [];
  const ofHand = v => [0, 1].some(k => { const b = ind.getComponent(v, k); return (b === 8 || b === 11) && wt.getComponent(v, k) > 0.99; });
  for (let i = 0; i < idx.length; i += 3) if (!ofHand(idx[i])) keep.push(idx[i], idx[i + 1], idx[i + 2]);
  out = new THREE.BufferGeometry();
  Object.assign(out, { attributes: g.attributes, morphAttributes: g.morphAttributes, morphTargetsRelative: g.morphTargetsRelative });
  out.setIndex(keep);
  bare.set(g, out);
  return out;
}

// as a body mesh is about to be drawn: from your own eyes, swap its hands for the ones that move
export function showHands(u, m) {
  const mine = u.fp && m.geometry.index;
  if (mine) {
    if (!u.hands) {
      const h = u.hands = new THREE.SkinnedMesh(handShapes(u.look, u.seed), BODYMAT);
      h.bind(u.skin, new THREE.Matrix4()); h.castShadow = true; h.frustumCulled = false;
      u.obj.add(h);
    }
    if (!m.userData.full || m.geometry !== bare.get(m.userData.full)) m.userData.full = m.geometry;
    m.geometry = handless(m.userData.full);
  } else if (m.userData.full) { m.geometry = m.userData.full; m.userData.full = null; }
  if (u.hands) {
    u.hands.visible = !!mine;
    const w = u.hands.morphTargetInfluences;
    w[0] = u.flatHands ?? 0; u.curls?.forEach((k, i) => { w[i + 1] = k; });
  }
}

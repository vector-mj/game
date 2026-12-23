// How a reload moves, all by r: how far through it we are, 0 to 1. The gun, the left hand, the magazine
// and the right hand on a bolt. Times come from the sounds in RELOADS, so both stay together.
import { RELOADS } from './guns.js';

const clamp = x => Math.min(1, Math.max(0, x)), ease = x => x * x * (3 - 2 * x);
function track(keys, r) { // [time, numbers], eased from each to the next
  let i = 0;
  while (i < keys.length - 2 && r > keys[i + 1][0]) i++;
  const [a, p] = keys[i], [b, q] = keys[i + 1], k = ease(clamp((r - a) / (b - a)));
  return p.map((v, j) => v + (q[j] - v) * k);
}
const bump = (r, at, w = Math.min(0.07, 0.999 - at)) => { const u = (r - at) / w; return u > 0 && u < 1 ? Math.sin(Math.PI * u) * (1 - u) * 1.8 : 0; }; // a knock, gone fast
const when = how => RELOADS[how].map(s => s[0]);
export const silent = (name, how, dry) => !dry && name === 'bolt' && how !== 'belt'; // rounds left: nothing to rack

// The gun: [muzzle down, turn left, roll (+ shows its underside to the left hand), left, up, forward]
const STILL = [0, 0, 0, 0, 0, 0];
const UP = [-0.3, 0.2, 0.55, 0.06, 0.09, -0.02], RACK = [-0.15, 0.12, -0.4, 0.05, 0.08, -0.02], DIP = [0.06, 0, -0.08, -0.01, -0.012, 0];
const ends = (...mid) => [[0, STILL], [0.05, DIP], ...mid, [0.96, [0.04, 0, -0.06, -0.004, -0.01, 0]], [1, STILL]];
export function gunPose(how, r, dry) {
  const t = when(how);
  let keys, knocks; // knocks: [time, what it adds at its strongest]
  if (how === 'mag' || how === 'drum' || how === 'pan') {
    const [out, into, rack] = t, up = how === 'pan' ? [-0.12, 0.15, -0.3, 0.06, 0.05, -0.03] : UP;
    keys = ends([out - 0.02, up], [into, up], ...(dry ? [[rack - 0.06, RACK], [rack + 0.02, RACK]] : [[into + 0.08, up]]));
    knocks = [[out, [0.07, 0, 0, 0, -0.012, 0]], [into, [-0.12, 0, 0.05, 0, 0.025, 0]], ...(dry ? [[rack, [-0.09, 0, 0, 0, 0, -0.025]]] : [])];
  } else if (how === 'belt') {
    const [open, out, into, belt, shut, rack] = t, top = [0.12, 0.1, -0.35, 0.07, 0.03, -0.02], side = [-0.2, 0.2, 0.4, 0.07, 0.05, -0.02];
    keys = ends([open + 0.06, top], [out - 0.04, side], [into, side], [belt, top], [shut + 0.02, top], [rack, RACK]);
    knocks = [[out, [0.08, 0, 0, 0, -0.02, 0]], [into, [-0.1, 0, 0, 0, 0.02, 0]], [shut, [0.12, 0, 0, 0, -0.025, 0]], [rack, [-0.09, 0, 0, 0, 0, -0.025]]];
  } else if (how === 'clip' || how === 'enbloc') {
    const into = t.at(-2), home = t.at(-1), top = [-0.12, 0.12, -0.3, 0.05, 0.05, -0.02];
    keys = ends([0.14, top], [home, top]);
    knocks = [[into + 0.03, [0.12, 0, 0, 0, -0.025, 0]], [home, [-0.08, 0, 0, 0, 0, -0.025]], ...(how === 'clip' ? [[t[0] + 0.05, [-0.04, 0, 0, 0, 0, -0.02]]] : [])];
  } else if (how === 'cylinder') {
    const eject = [-0.9, 0.2, 0.5, 0.06, 0.04, -0.02], load = [0.3, 0.25, -0.5, 0.07, 0.06, -0.05];
    keys = ends([0.09, eject], [0.13, eject], [0.2, load], [0.9, load]);
    knocks = [[t[1], [0.05, 0, 0, 0, -0.01, 0]], [t[2], [0.05, 0, 0, 0, -0.01, 0]], [t[3], [0.05, 0, 0, 0, -0.01, 0]], [t[4] - 0.02, [-0.05, 0, 0.3, 0, 0, 0]]];
  } else if (how === 'shells') {
    const load = [-0.22, 0.15, 0.75, 0.06, 0.07, -0.03];
    keys = ends([0.09, load], [0.9, load]);
    knocks = [...t.slice(0, -1).map(at => [at, [-0.05, 0, 0.04, 0, 0.012, 0]]), ...(dry ? [[t.at(-1), [-0.08, 0, 0, 0, 0, -0.03]]] : [])];
  } else { // break
    const open = [0.55, 0.15, 0.2, 0.06, 0.07, -0.03];
    keys = ends([0.14, open], [0.86, open], [t.at(-1), [-0.15, 0.05, 0, 0.02, 0.03, 0]]);
    knocks = [[t[0], [0.14, 0, 0, 0, -0.015, 0]], [t[1], [0.05, 0, 0, 0, -0.008, 0]], [t[2], [0.05, 0, 0, 0, -0.008, 0]], [t[3] - 0.01, [-0.12, 0, 0, 0, 0.012, 0]]];
  }
  const out = track(keys, r);
  for (const [at, k] of knocks) { const s = bump(r, at); if (s) for (let j = 0; j < 6; j++) out[j] += k[j] * s; }
  return out;
}

// The left hand: 'guard' (its place on the gun), 'pouch', or a place [x, y, z] in the gun's frame.
// A magazine's top rides 6 cm above the wrist (below it, for a pan), so 'seat' is exactly where it goes in.
export function handKeys(how, dry, { magAt: [, y, z], up, kind, sidearm, sight }) {
  const t = when(how), seat = [0, y - 0.06 * up, z], low = d => [0, y - (0.06 + d) * up, z];
  const rack = sidearm ? [0.05, sight.y - 0.045, -0.07] : [0.07, 0, -0.01], pulled = [rack[0], rack[1], rack[2] - (sidearm ? 0.05 : 0.09)];
  if (how === 'mag' || how === 'drum' || how === 'pan') {
    const [out, into, bolt] = t, keys = [[0, 'guard'], [out - 0.05, seat]];
    if (dry && how !== 'pan') keys.push([out, seat], [0.42, 'pouch']); // the empty one is left to fall
    else keys.push([out, seat], [out + 0.1, low(0.14)], [0.44, 'pouch']);
    keys.push([0.52, 'pouch'], [into - 0.1, low(0.13)], [into - 0.05, low(0.04)], [into, seat]);
    if (kind === 'launcher') keys.push([1, 'guard']);
    else if (!dry) keys.push([into + 0.04, low(0.05)], [into + 0.07, seat], [1, 'guard']); // a slap to make sure
    else if (kind === 'sniper' || kind === 'heavysniper') keys.push([1, 'guard']); // the right hand works that bolt
    else keys.push([into + 0.03, seat], [bolt - 0.05, rack], [bolt, pulled], [bolt + 0.025, [pulled[0] + 0.03, pulled[1], pulled[2] - 0.01]], [1, 'guard']);
    return keys;
  }
  if (how === 'belt') {
    const [open, out, into, belt, shut, bolt] = t, lid = [0.02, y + 0.13, z], tray = [0.03, y + 0.11, z];
    return [[0, 'guard'], [open, lid], [open + 0.07, [0.02, y + 0.18, z - 0.04]], [out - 0.04, seat], [out, seat], [out + 0.1, low(0.16)], [0.4, 'pouch'], [0.46, 'pouch'],
      [into - 0.07, low(0.12)], [into, seat], [belt - 0.05, [0.08, y + 0.02, z]], [belt, tray], [shut - 0.05, [0.02, y + 0.19, z - 0.04]], [shut, lid], [shut + 0.03, lid],
      [bolt - 0.04, rack], [bolt, pulled], [1, 'guard']];
  }
  const into = t.at(-2), over = [0.01, y + 0.1, z - 0.02], down = [0.01, y + 0.03, z - 0.02]; // a clip, pressed in from above
  return [[0, 'guard'], [0.2, 'pouch'], [0.26, 'pouch'], [into - 0.09, over], [into, down], [into + 0.07, down], [into + 0.16, over], [0.94, 'guard'], [1, 'guard']];
}
export function handAt(keys, r) { // the two places it is between, and how far
  let i = 0;
  while (i < keys.length - 2 && r > keys[i + 1][0]) i++;
  const [a, from] = keys[i], [b, to] = keys[i + 1];
  return [from, to, ease(clamp((r - a) / (b - a)))];
}

// The magazine at r: 'gun' (in its place), 'hand', 'fall' with how far it has dropped, or null (out of sight)
export function magState(how, r, dry) {
  const [a, b, c] = when(how);
  if (how === 'clip' || how === 'enbloc') { const into = how === 'clip' ? b : a; return r > 0.2 && r < into + 0.1 ? ['hand'] : null; }
  const out = how === 'belt' ? b : a, into = how === 'belt' ? c : b;
  if (r < out) return ['gun'];
  if (r >= into) return ['gun'];
  if (dry && how !== 'belt' && how !== 'pan') return r < out + 0.16 ? ['fall', (r - out) / 0.16] : r < 0.42 ? null : ['hand'];
  return r > 0.43 && r < 0.5 ? null : ['hand']; // the old one goes in the pouch, the new one comes out
}

// The right hand on a bolt: [its place in the gun's frame, how much of the way there]
export function boltHand(how, r, dry, kind) {
  const t = when(how), work = (at, place, pull, lead = 0.07) => {
    const w = ease(clamp((r - at + lead) / 0.05)) * (1 - ease(clamp((r - at - 0.04) / 0.06)));
    return w > 0 ? [[place[0], place[1], place[2] - pull * ease(clamp((r - at + 0.02) / 0.03)) * (1 - ease(clamp((r - at - 0.02) / 0.03)))], w] : null;
  };
  if (how === 'clip') return r < 0.5 ? work(t[0] + 0.05, [-0.05, 0.03, -0.06], 0.09) : work(t[2], [-0.05, 0.03, -0.06], -0.09);
  if (how === 'enbloc') return work(t[1], [-0.045, 0.02, 0.06], 0.04);
  if (how === 'mag' && dry && (kind === 'sniper' || kind === 'heavysniper')) return work(t[2], [-0.05, 0.03, -0.06], 0.09);
  return null;
}

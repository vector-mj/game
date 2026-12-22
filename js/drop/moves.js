// Getting over things. Only asks the world where you can stand (floor) and what is in the way (ray).
import { STEP } from './world.js';

export const VAULT = 1.35, CLIMB = 1.7; // the highest to go over, and to get up onto
// What is just ahead at p facing yaw: null, or how to get over it or up onto it
export function findLedge(world, p, yaw) {
  const dx = Math.sin(yaw), dz = Math.cos(yaw), y = p.y;
  const at = d => world.floor(p.x + dx * d, p.z + dz * d, y + CLIMB - STEP); // tops higher than CLIMB are walls
  let d0 = 0.35;
  while (d0 <= 1.1 && at(d0) - y < 0.6) d0 += 0.1;
  if (d0 > 1.1) return null;
  const top = at(d0 + 0.05);
  if (top - world.height(p.x + dx * (d0 + 0.05), p.z + dz * (d0 + 0.05)) < 0.3) return null; // a slope, not a thing
  let past = 0;
  for (let d = d0 + 0.1; d <= d0 + 1.2 && !past; d += 0.1) if (at(d) < top - 0.35) past = d;
  const over = past > 0 && top - y <= VAULT, far = over ? past + 0.4 : d0 + 0.45, x = p.x + dx * far, z = p.z + dz * far;
  const end = Math.max(at(far), -1.3);
  if (over ? end > top - 0.35 || y - end > 3 : Math.abs(end - top) > 0.25) return null; // nor off a roof
  const clear = (from, to, h) => { const len = Math.hypot(to.x - from.x, to.z - from.z); return world.ray({ x: from.x, y: h, z: from.z }, { x: (to.x - from.x) / len, y: 0, z: (to.z - from.z) / len }, len).t >= len - 1e-3; };
  const land = { x, y: end, z };
  if (!clear(p, land, top + 0.25) || !clear(p, land, top + 0.7)) return null; // a gap too small to go through
  if (world.ray({ x, y: end + 0.1, z }, { x: 0, y: 1, z: 0 }, 1.1).t < 1.1) return null; // no room to crouch there
  return { kind: over ? 'vault' : 'climb', from: { x: p.x, y, z: p.z }, to: land, top, edge: { x: p.x + dx * (d0 + 0.1), y: top, z: p.z + dz * (d0 + 0.1) }, yaw, t: 0, dur: over ? 0.6 : 0.9 };
}
const ease = t => t * t * (3 - 2 * t), clamp = t => Math.min(1, Math.max(0, t));
export function ledgePos(v, p) { // where the body is at v.t
  const t = clamp(v.t), { from: a, to: b } = v;
  let k, y;
  if (v.kind === 'vault') { k = t; y = a.y + (b.y - a.y) * t; y += Math.max(0, v.top - 0.4 - y) * Math.sin(Math.PI * t); }
  else { k = ease(clamp((t - 0.4) / 0.6)); y = a.y + (b.y - a.y) * ease(clamp(t / 0.7)); }
  p.x = a.x + (b.x - a.x) * k; p.y = y; p.z = a.z + (b.z - a.z) * k;
  return p;
}

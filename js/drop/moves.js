// Getting over things. Only asks the world where you can stand (floor) and what is in the way (ray).
import { STEP } from './world.js';

export const VAULT = 1.35, CLIMB = 1.7; // the highest to go over, and to get up onto
// What is just ahead at p facing yaw, moving at speed: null, or how to get over it or up onto it
export function findLedge(world, p, yaw, speed = 0) {
  const dx = Math.sin(yaw), dz = Math.cos(yaw), y = p.y, reach = 1.1 + Math.max(0, speed - 2) * 0.2; // at a run you take off sooner
  const at = d => world.floor(p.x + dx * d, p.z + dz * d, y + CLIMB - STEP); // tops higher than CLIMB are walls
  let d0 = 0.2;
  while (d0 <= reach && at(d0) - y < 0.6) d0 += 0.04; // fine steps: a fence rail is thin
  if (d0 > reach) return null;
  let top = at(d0);
  for (let d = d0 + 0.04; d <= d0 + 0.3; d += 0.04) top = Math.max(top, at(d));
  if (top - world.height(p.x + dx * d0, p.z + dz * d0) < 0.3) return null; // a slope, not a thing
  let past = 0;
  for (let d = d0 + 0.04; d <= d0 + 1.2 && !past; d += 0.04) if (at(d) < top - 0.35) past = d;
  const over = past > 0 && top - y <= VAULT, far = over ? past + 0.4 : d0 + 0.45, x = p.x + dx * far, z = p.z + dz * far;
  let end = Math.max(at(far), -1.3);
  if (over ? end > top - 0.35 : Math.abs(end - top) > 0.25) return null;
  if (over && y - end > 0.6) { // lower on the far side: out into the air, and fall
    const inFrame = world.ray({ x: p.x + dx * (d0 + 0.05), y: top + 0.1, z: p.z + dz * (d0 + 0.05) }, { x: 0, y: 1, z: 0 }, 2).t < 2;
    if (y - end > 3 && !inFrame && world.height(x, z) > -1.25) return null; // a window or into water, yes; the open edge of a roof, no
    end = y;
  }
  const land = { x, y: end, z }, dir = { x: dx, y: 0, z: dz };
  const way = h => world.ray({ x: p.x, y: h, z: p.z }, dir, far);
  const low = way(top + 0.25);
  if (low.t < far - 1e-3 || way(top + 0.7).t < far - 1e-3) return null; // a gap too small to go through
  if (world.ray({ x, y: end + 0.1, z }, { x: 0, y: 1, z: 0 }, 1.1).t < 1.1) return null; // no room to crouch there
  return { kind: over ? 'vault' : 'climb', from: { x: p.x, y, z: p.z }, to: land, top, edge: { x: p.x + dx * (d0 + 0.05), y: top, z: p.z + dz * (d0 + 0.05) }, mid: over ? d0 / far : 0.5, way: low, len: far, yaw, speed, t: 0, u: 0, dur: over ? Math.max(0.55 - speed * 0.015, far / 6) : 0.9 };
}
const ease = t => t * t * (3 - 2 * t), clamp = t => Math.min(1, Math.max(0, t));
export function ledgePos(v, p) { // where the body is at v.t; v.u is how far through the move, halfway being over the thing
  const t = clamp(v.t), { from: a, to: b } = v, m = Math.min(0.75, Math.max(0.25, v.mid));
  let k, y;
  v.u = v.kind === 'vault' ? (t < m ? 0.5 * t / m : 0.5 + 0.5 * (t - m) / (1 - m)) : t;
  if (v.kind === 'vault') { k = t; y = a.y + (b.y - a.y) * t; y += Math.max(0, v.top - 0.4 - y) * Math.sin(Math.PI * v.u); }
  else { k = ease(clamp((t - 0.4) / 0.6)); y = a.y + (b.y - a.y) * ease(clamp(t / 0.7)); }
  p.x = a.x + (b.x - a.x) * k; p.y = y; p.z = a.z + (b.z - a.z) * k;
  return p;
}

// is nothing solid between the two points (glass can be seen through)
export function clear(world, from, to) {
  const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z, len = Math.hypot(x, y, z);
  return len < 0.01 || world.ray(from, { x: x / len, y: y / len, z: z / len }, len).t >= len - 0.01;
}
// pull the point `to` back toward `from` until it is gap short of anything solid: for what sticks out of a body
export function keepIn(world, from, to, gap) {
  const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z, len = Math.hypot(x, y, z);
  if (len < 1e-4) return to;
  const t = world.ray(from, { x: x / len, y: y / len, z: z / len }, len + gap).t, k = Math.max(0, t - gap) / len;
  if (t > 0 && t < len + gap) { to.x = from.x + x * k; to.y = from.y + y * k; to.z = from.z + z * k; } // from inside something (a ladder, a sill underfoot) it is left alone
  return to;
}

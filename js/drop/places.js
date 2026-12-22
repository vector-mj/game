// Buildings you can fight through, and the way in and up for those who do not know it.
import { S } from './look.js';

export const FLOOR = 3, SILL = 0.95, TOPW = 2.2; // a storey; a window's bottom and top above its floor
const T = 0.22, RISE = 0.3, TREAD = 0.36, STAIR = 1.15, RUN = TREAD * FLOOR / RISE, FROM = 1.3; // walls; stairs, and how far in from the front they start

// a building's own frame: u along its front, v back from it; turn 0..3 quarter turns
const out = (b, u, v) => b.turn === 0 ? [b.x + u, b.z + v] : b.turn === 1 ? [b.x + v, b.z - u] : b.turn === 2 ? [b.x - u, b.z - v] : [b.x - v, b.z + u];
const into = (b, x, z) => { const a = x - b.x, c = z - b.z; return b.turn === 0 ? [a, c] : b.turn === 1 ? [-c, a] : b.turn === 2 ? [-a, -c] : [c, -a]; };
export const span = (b, u0, v0, u1, v1) => { const p = out(b, u0, v0), q = out(b, u1, v1); return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]; };
const stairSide = (b, k) => k % 2 ? b.w / 2 - T - STAIR / 2 : STAIR / 2 + T - b.w / 2; // left wall, then right, turn about

// o: { x, z, y, w, d, floors, turn, wall, surf, trim, roof: 'gable' or 'flat', roofColor, back, furnish, loot }
export function building(K, r, o) {
  const b = { turn: 0, floors: 1, surf: S.plaster, trim: 0xe6e0d2, roof: 'gable', roofColor: 0x8a3f2a, furnish: true, loot: true, ...o };
  const { w, d, y, floors, wall, surf, trim, rich } = { ...b, rich: K.rich }, hw = w / 2, hd = d / 2, flat = b.roof === 'flat';
  b.flights = flat ? floors : floors - 1; // a flat roof has its own flight up
  const box = (u0, y0, v0, u1, y1, v1, color, blocks = true, sf = surf, mat) => { const [x0, z0, x1, z1] = span(b, u0, v0, u1, v1); K.block(x0, y0, z0, x1, y1, z1, color, blocks, sf, undefined, mat); };
  const centre = (u0, v0, u1, v1) => out(b, (u0 + u1) / 2, (v0 + v1) / 2);
  const thing = (u0, y0, v0, u1, y1, v1, color, sf, hp) => K.piece(...centre(u0, v0, u1, v1), y0, hp, () => box(u0, y0, v0, u1, y1, v1, color, true, sf));
  // the four walls: how long, and a box along each from s0 to s1, from d0 to d1 in from its outer face
  const SIDES = [
    [w, (s0, s1, d0, d1) => [s0, -hd + d0, s1, -hd + d1]], [w, (s0, s1, d0, d1) => [s0, hd - d1, s1, hd - d0]],
    [d - 2 * T, (s0, s1, d0, d1) => [-hw + d0, s0, -hw + d1, s1]], [d - 2 * T, (s0, s1, d0, d1) => [hw - d1, s0, hw - d0, s1]],
  ];
  const along = (side, s0, s1, y0, y1, d0, d1, color, blocks, sf, mat) => { const [u0, v0, u1, v1] = SIDES[side][1](s0, s1, d0, d1); box(u0, y0, v0, u1, y1, v1, color, blocks, sf, mat); };

  box(-hw - 0.15, y - 0.8, -hd - 0.15, hw + 0.15, y, hd + 0.15, 0x8f897d, true, S.concrete);
  box(-hw + T, y, -hd + T, hw - T, y + 0.012, hd - T, 0x8a6a4a, false, S.planks);
  const doors = [];
  for (let f = 0; f < floors; f++) {
    const y0 = y + f * FLOOR;
    for (let side = 0; side < 4; side++) {
      const len = SIDES[side][0], door = f === 0 && (side === 0 || side === 1 && b.back), open = [];
      const n = Math.max(1, Math.floor((len - 1) / 3.2));
      for (let k = 0; k < n; k++) { const s = (k + 0.5) / n * len - len / 2; if (!door || Math.abs(s) > 1.9) open.push([s - 0.55, s + 0.55, SILL, TOPW]); }
      if (door && n < 2) for (const s of [-len / 2 + 1.2, len / 2 - 1.2]) if (s < -1.3 || s > 1.3) open.push([s - 0.5, s + 0.5, SILL, TOPW]);
      if (door) open.push([-0.65, 0.65, 0, TOPW]);
      open.sort((a, c) => a[0] - c[0]);
      // one band under the windows (cut by the door), one over them all, and the piers between
      let from = -len / 2, sill = -len / 2;
      along(side, -len / 2, len / 2, y0 + TOPW, y0 + FLOOR, 0, T, wall, true, surf);
      for (const [s0, s1, low] of open) {
        along(side, from, s0, y0 + SILL, y0 + TOPW, 0, T, wall, true, surf);
        from = s1;
        if (!low) { along(side, sill, s0, y0, y0 + SILL, 0, T, wall, true, surf); sill = s1; doors.push(side); continue; }
        const [u0, v0, u1, v1] = SIDES[side][1](s0, s1, T / 2 - 0.02, T / 2 + 0.02), [x0, z0, x1, z1] = span(b, u0, v0, u1, v1);
        K.piece(...centre(u0, v0, u1, v1), y0 + low, 1, () => {
          K.pane(x0, y0 + low, z0, x1, y0 + TOPW, z1);
          if (rich) along(side, (s0 + s1) / 2 - 0.025, (s0 + s1) / 2 + 0.025, y0 + low, y0 + TOPW, T / 2 - 0.03, T / 2 + 0.03, trim, false, S.planks);
        });
        if (rich) along(side, s0 - 0.08, s1 + 0.08, y0 + low - 0.08, y0 + low, -0.1, T + 0.04, trim, false, S.planks); // sill
      }
      along(side, sill, len / 2, y0, y0 + SILL, 0, T, wall, true, surf);
      along(side, from, len / 2, y0 + SILL, y0 + TOPW, 0, T, wall, true, surf);
    }
  }
  for (const side of doors) { // a leaf that shuts the way, and the same swung in
    const v = side ? hd - T / 2 : -hd + T / 2, to = side ? -1 : 1, paint = [0x5a3b2a, 0x2f4f5c, 0x6b2f28, 0x3f5438][Math.floor(r() * 4)];
    const leaf = (u0, v0, u1, v1) => K.piece(...centre(u0, v0, u1, v1), y, 150, () => box(u0, y, v0, u1, y + TOPW - 0.02, v1, paint, true, S.planks));
    const at = out(b, 0, v);
    K.door(at[0], y, at[1], leaf(-0.65, v - 0.04, 0.65, v + 0.04), leaf(0.57, v + to * 0.12, 0.65, v + to * 1.38), r() < 0.35);
  }
  // the floors above, with a hole over each flight, and the flights
  for (let f = 1; f <= floors; f++) {
    const top = y + f * FLOOR, hole = f <= b.flights, col = f === floors ? (flat ? 0x77736a : 0xb89a74) : 0x8a6a4a, sf = flat && f === floors ? S.concrete : S.planks;
    const slab = (u0, v0, u1, v1) => box(u0, top - 0.12, v0, u1, top, v1, col, true, sf);
    if (!hole) { slab(-hw + T, -hd + T, hw - T, hd - T); continue; }
    const c = stairSide(b, f - 1), a = c - STAIR / 2, e = c + STAIR / 2, v0 = -hd + T + FROM;
    if (c < 0) slab(e, -hd + T, hw - T, hd - T); else slab(-hw + T, -hd + T, a, hd - T);
    slab(a, -hd + T, e, v0); slab(a, v0 + RUN, e, hd - T);
    for (let i = 0; i < FLOOR / RISE; i++) box(a, top - FLOOR, v0 + i * TREAD, e, top - FLOOR + (i + 1) * RISE, v0 + (i + 1) * TREAD, 0x9a8a6e, true, S.planks);
  }
  const top = y + floors * FLOOR;
  if (flat) for (let side = 0; side < 4; side++) { // a low wall round the roof: over it or behind it
    const len = SIDES[side][0];
    along(side, -len / 2, len / 2, top, top + 0.95, 0, 0.25, wall, true, surf);
    if (rich) along(side, -len / 2, len / 2, top + 0.95, top + 1.05, -0.06, 0.31, 0xcfc8b8, true, S.concrete);
  } else { const [x0, z0, x1, z1] = span(b, -hw - 0.4, -hd - 0.4, hw + 0.4, hd + 0.4); K.roof(x0, z0, x1, z1, top, 1.6, b.roofColor, wall, surf); }
  if (rich) { const F = (s0, s1, y0, y1, d0, d1, color) => along(0, s0, s1, y0, y1, d0, d1, color, false, S.planks); F(-0.78, -0.65, y, y + TOPW, -0.07, 0, trim); F(0.65, 0.78, y, y + TOPW, -0.07, 0, trim); F(-1.05, 1.05, y + TOPW + 0.2, y + TOPW + 0.3, -0.7, 0, trim); }

  if (b.furnish) for (let f = 0; f < floors; f++) { // things to hide behind, all of them wood that breaks
    const y0 = y + f * FLOOR, k = r();
    if (f === 0) {
      thing(hw * 0.25, y0, hd * 0.1, hw * 0.25 + 1.5, y0 + 0.85, hd * 0.1 + 0.8, 0x8d6a44, S.planks, 70); // table
      thing(hw - T - 0.5, y0, -hd + 0.9, hw - T, y0 + 1.8, -hd + 2.3, 0x6b4a30, S.planks, 90); // shelves
    } else {
      if (k < 0.7) { thing(-0.5, y0, hd - T - 2, 0.6, y0 + 0.55, hd - T, 0x6a7a8a, S.plain, 60); } // bed
      thing(-hw * 0.1, y0, -hd + T, -hw * 0.1 + 1.6, y0 + 1.1, -hd + T + 0.5, 0x7a5636, S.planks, 70); // cabinet, under the front window
      if (k > 0.35) thing(-0.8, y0, -0.4, 0.4, y0 + 0.8, 0.4, 0x8d6a44, S.planks, 60);
    }
  }
  if (b.loot) {
    const [gx, gz] = out(b, (r() - 0.5) * 2, hd * 0.55);
    K.spots.push({ x: gx, y, z: gz });
    if (floors > 1 || flat) { const [x, z] = out(b, (r() - 0.5) * 2, hd * 0.45); K.spots.push({ x, y: y + FLOOR * (1 + Math.floor(r() * b.flights)), z }); }
  }
  K.enter(b);
  return b;
}

// where to walk next to get from p to goal, through the doors and up the stairs of the buildings between
export function router() {
  const cells = new Map(), C = 16, way = { x: 0, y: 0, z: 0 };
  const add = b => { const [x0, z0, x1, z1] = span(b, -b.w / 2, -b.d / 2, b.w / 2, b.d / 2); for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) (cells.get(i * 4096 + j) ?? cells.set(i * 4096 + j, []).get(i * 4096 + j)).push(b); };
  const at = q => cells.get(Math.floor(q.x / C) * 4096 + Math.floor(q.z / C))?.find(b => { const [u, v] = into(b, q.x, q.z); return Math.abs(u) < b.w / 2 && Math.abs(v) < b.d / 2 && (!q.y || q.y > b.y - 1); });
  const level = (b, y) => Math.max(0, Math.min(b.flights, Math.floor((y - b.y + 0.4) / FLOOR)));
  const go = (b, u, v) => { [way.x, way.z] = out(b, u, v); return way; };
  return {
    add,
    way(p, goal) {
      const here = at(p), there = at(goal);
      if (!here && !there) return goal;
      const b = here ?? there, [u, v] = into(b, p.x, p.z), hd = b.d / 2;
      if (here) {
        if (Math.abs(u) < 0.66 && v < -hd + 0.6 && (there === here ? true : Math.abs(u) < 0.3)) return go(here, 0, there === here ? -hd + 1.1 : -hd - 1.2); // in the doorway: straight through, clear of the frame
        const at_ = level(here, p.y), want = there === here ? level(here, goal.y) : 0;
        if (want !== at_) {
          const up = want > at_, k = up ? at_ : at_ - 1, c = stairSide(here, k), v0 = -hd + T + FROM, lined = Math.abs(u - c) < 0.3;
          if (up) return lined && v > v0 - 0.8 && v < v0 + RUN + 0.5 ? go(here, c, v0 + RUN + 0.9) : go(here, c, v0 - 0.6);
          return lined && v > v0 - 0.4 && v < v0 + RUN + 0.9 ? go(here, c, v0 - 0.8) : go(here, c, v0 + RUN + 0.6);
        }
        if (there === here) return goal;
        return Math.abs(u) < 0.3 && v < -hd + 1.1 ? go(here, 0, -hd - 1.2) : go(here, 0, -hd + 0.9); // out by the front door
      }
      if (Math.abs(u) < 0.3 && v > -hd - 1.6) return go(there, 0, -hd + 0.9);
      if (v > -hd - 0.3) { const s = Math.sign(u) || 1, wide = b.w / 2 + 0.9; return Math.abs(u) < wide - 0.3 ? go(there, s * wide, v) : go(there, s * wide, -hd - 1); } // round to the front
      return go(there, 0, -hd - 0.9);
    },
  };
}

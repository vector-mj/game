// Buildings you can fight through, and the way in and up for those who do not know it.
import * as ST from './streets.js';
import { S } from './look.js';
import * as A from './furnish.js';

export const FLOOR = 3, SILL = 0.95, TOPW = 2.2; // a storey; a window's bottom and top above its floor
const T = 0.22, RISE = 0.3, TREAD = 0.36, STAIR = 1.15, RUN = TREAD * FLOOR / RISE, FROM = 1.3; // walls; stairs, and how far in from the front they start

// a building's own frame: u along its front, v back from it; turn 0..3 quarter turns
export const out = (b, u, v) => b.turn === 0 ? [b.x + u, b.z + v] : b.turn === 1 ? [b.x + v, b.z - u] : b.turn === 2 ? [b.x - u, b.z - v] : [b.x - v, b.z + u];
export const into = (b, x, z) => { const a = x - b.x, c = z - b.z; return b.turn === 0 ? [a, c] : b.turn === 1 ? [-c, a] : b.turn === 2 ? [-a, -c] : [c, -a]; };
export const span = (b, u0, v0, u1, v1) => { const p = out(b, u0, v0), q = out(b, u1, v1); return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]; };
const stairSide = (b, k) => k % 2 ? b.w / 2 - T - STAIR / 2 : STAIR / 2 + T - b.w / 2; // left wall, then right, turn about

// o: { x, z, y, w, d, floors, turn, wall, surf, trim, roof: 'gable' or 'flat', roofColor, back, furnish, loot }
export function building(K, r, o) {
  const b = { turn: 0, floors: 1, surf: S.plaster, trim: 0xe6e0d2, roof: 'gable', roofColor: 0x8a3f2a, furnish: true, loot: true, ...o };
  const { w, d, y, floors, wall, surf, trim, rich } = { ...b, rich: K.rich }, hw = w / 2, hd = d / 2, flat = b.roof === 'flat';
  b.flights = flat ? floors : floors - 1; // a flat roof has its own flight up
  K.plans.push(span(b, -hw, -hd, hw, hd));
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
  const doors = [], holes = [];
  for (let f = 0; f < floors; f++) {
    const y0 = y + f * FLOOR;
    for (let side = 0; side < 4; side++) {
      const len = SIDES[side][0], door = f === 0 && (side === 0 || side === 1 && b.back), open = [];
      const n = Math.max(1, Math.floor((len - 1) / 3.2));
      for (let k = 0; k < n; k++) { const s = (k + 0.5) / n * len - len / 2; if (!door || Math.abs(s) > 1.9) open.push([s - 0.55, s + 0.55, SILL, TOPW]); }
      if (door && n < 2) for (const s of [-len / 2 + 1.2, len / 2 - 1.2]) if (s < -1.3 || s > 1.3) open.push([s - 0.5, s + 0.5, SILL, TOPW]);
      if (door) open.push([-0.65, 0.65, 0, TOPW]);
      open.sort((a, c) => a[0] - c[0]);
      (holes[f] ??= [])[side] = open;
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
      for (let [s, k] = [-len / 2 + (side < 2 ? T : 0), 0]; k <= open.length; k++) { // skirting boards, broken at the doors
        const gap = open[k], to = gap ? gap[0] : len / 2 - (side < 2 ? T : 0);
        if (!gap || !gap[2]) { if (to > s) { const [u0, v0, u1, v1] = SIDES[side][1](s, to, T, T + 0.018), [x0, z0, x1, z1] = span(b, u0, v0, u1, v1); K.soft(x0, y0, z0, x1, y0 + 0.11, z1, 0x5e4a34, S.grain); } s = gap ? gap[1] : to; }
      }
      along(side, from, len / 2, y0 + SILL, y0 + TOPW, 0, T, wall, true, surf);
    }
  }
  for (const side of doors) { // a leaf that shuts the way, and the same swung in
    const v = side ? hd - T / 2 : -hd + T / 2, to = side ? -1 : 1, paint = [0x5a3b2a, 0x2f4f5c, 0x6b2f28, 0x3f5438][Math.floor(r() * 4)];
    const leaf = (u0, v0, u1, v1) => K.piece(...centre(u0, v0, u1, v1), y, 150, () => { box(u0, y, v0, u1, y + TOPW - 0.02, v1, paint, true, S.planks); const [x0, z0, x1, z1] = span(b, u0, v0, u1, v1); A.doorTrim(K, x0, y, z0, x1, y + TOPW - 0.02, z1, paint); });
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
    for (let i = 0; i < FLOOR / RISE; i++) {
      box(a, top - FLOOR, v0 + i * TREAD, e, top - FLOOR + (i + 1) * RISE, v0 + (i + 1) * TREAD, 0x9a8a6e, true, S.planks);
      const [x0, z0, x1, z1] = span(b, a, v0 + i * TREAD - 0.03, e, v0 + i * TREAD + 0.05), h = top - FLOOR + (i + 1) * RISE;
      K.soft(x0, h - 0.045, z0, x1, h + 0.006, z1, 0x5e4a34, S.grain); // the nose of the tread
    }
    const wallU = c < 0 ? a + 0.07 : e - 0.07, rail = (h, v) => { const [x, z] = out(b, wallU, v); return [x, h, z]; };
    K.strut(rail(top - FLOOR + 1.15, v0 + 0.1), rail(top + 0.9, v0 + RUN), 0.028, 0x4a3426, S.grain);
    for (let k = 0; k < 4; k++) { const t = k / 3, h = top - FLOOR + 1.15 + t * (FLOOR - 0.25), v = v0 + 0.1 + t * (RUN - 0.1); K.strut(rail(h, v), [...((([x, z]) => [x, h - 0.06, z])(out(b, c < 0 ? a : e, v)))], 0.012, 0x44484c); }
  }
  const top = y + floors * FLOOR;
  if (flat) for (let side = 0; side < 4; side++) { // a low wall round the roof: over it or behind it
    const len = SIDES[side][0];
    along(side, -len / 2, len / 2, top, top + 1, 0, 0.25, wall, true, surf);
  } else { const [x0, z0, x1, z1] = span(b, -hw - 0.4, -hd - 0.4, hw + 0.4, hd + 0.4); K.roof(x0, z0, x1, z1, top, 1.6, b.roofColor, wall, surf); ST.gableTrim(K, x0, z0, x1, z1, top, 1.6, y, b.roofColor); }
  if (flat) {
    const [x0, z0, x1, z1] = span(b, -hw, -hd, hw, hd);
    ST.coping(K, x0, z0, x1, z1, top + 1);
    // a front corner, away from the top of the last flight
    if (w > 7) { const [x, z] = out(b, -Math.sign(stairSide(b, b.flights - 1)) * (hw - 1.4), -hd + 0.9); ST.roofUnits(K, x, z, top); }
  }
  if (b.furnish) ST.frontage((s0, s1, y0, y1, d0, d1, color, surf) => { const [u0, v0, u1, v1] = SIDES[0][1](s0, s1, -d1, -d0), [x0, z0, x1, z1] = span(b, u0, v0, u1, v1); K.soft(x0, y0, z0, x1, y1, z1, color, surf); }, y, w);
  if (rich) { const F = (s0, s1, y0, y1, d0, d1, color) => along(0, s0, s1, y0, y1, d0, d1, color, false, S.planks); F(-0.78, -0.65, y, y + TOPW, -0.07, 0, trim); F(0.65, 0.78, y, y + TOPW, -0.07, 0, trim); F(-1.05, 1.05, y + TOPW + 0.2, y + TOPW + 0.3, -0.7, 0, trim); }

  if (b.furnish) for (let f = 0; f < floors; f++) furnish(K, b, f, r(), holes[f]);
  if (b.loot) {
    const [gx, gz] = out(b, (r() - 0.5) * 2, hd * 0.55);
    K.spots.push({ x: gx, y, z: gz });
    if (floors > 1 || flat) { const [x, z] = out(b, (r() - 0.5) * 2, hd * 0.45); K.spots.push({ x, y: y + FLOOR * (1 + Math.floor(r() * b.flights)), z }); }
  }
  K.enter(b);
  return b;
}

// The things of one floor. Wall things go only where the wall is free: clear of the windows and doors (so they can
// still be got through), of the flights and the way round them, and of the middle of the room.
function furnish(K, b, f, k, holes) {
  const { w, d, floors, use = 'home' } = b, hw = w / 2, hd = d / 2, y = b.y + f * FLOOR, taken = [];
  const keep = (u0, v0, u1, v1) => taken.push([u0, v0, u1, v1]);
  // a rectangle against a side: s along it, this wide, this far into the room
  const rect = (side, s, wide, deep) => side === 0 ? [s - wide / 2, -hd + T, s + wide / 2, -hd + T + deep] : side === 1 ? [s - wide / 2, hd - T - deep, s + wide / 2, hd - T]
    : side === 2 ? [-hw + T, s - wide / 2, -hw + T + deep, s + wide / 2] : [hw - T - deep, s - wide / 2, hw - T, s + wide / 2];
  const windows = holes.flatMap((list, side) => list.map(([s0, s1, low]) => rect(side, (s0 + s1) / 2, s1 - s0 + (low ? 0.1 : 0.7), low ? 0.85 : 1.6)));
  const free = q => !taken.some(t => q[0] < t[2] && q[2] > t[0] && q[1] < t[3] && q[3] > t[1]);
  for (const flight of [f - 1, f]) if (flight >= 0 && flight < b.flights) {
    const c = stairSide(b, flight), e = -hd + T + FROM + RUN + 1.5;
    keep(c < 0 ? -hw : c - 1.8, -hd, c < 0 ? c + 1.8 : hw, e);
    if (f) keep(-hw, e - 1.3, hw, e);
  }
  keep(-1.4, -hd, 1.4, hd - T - 0.9); // where one comes in, and where loot lies
  // stands it against the first of these sides with room, and returns where: [side, s]
  const put = (sides, wide, deep, fn, tall = true) => {
    for (const side of sides) {
      const len = side < 2 ? w - 2 * T : d - 2 * T, n = Math.floor((len - wide) / 0.15), back = k * 7 % 1 < 0.5;
      for (let i = 0; i <= n; i++) {
        const s = (back ? n - i : i) * 0.15 - (len - wide) / 2, q = rect(side, s, wide, deep);
        if (!free(q) || tall && windows.some(t => q[0] < t[2] && q[2] > t[0] && q[1] < t[3] && q[3] > t[1])) continue;
        keep(...q);
        const [u, v] = side === 0 ? [s, -hd + T] : side === 1 ? [s, hd - T] : side === 2 ? [-hw + T, s] : [hw - T, s];
        fn(A.stand(K, b, y, u, v, [2, 0, 3, 1][side]));
        return [side, s];
      }
    }
  };
  const stand = (u, v, face) => A.stand(K, b, y, u, v, face);
  const hang = (sides, y0, wide, fn) => put(sides, wide, 0.06, fn);
  if (use === 'home' && !f) {
    keep(hw * 0.25 - 0.1, hd * 0.1 - 0.55, hw * 0.25 + 1.6, hd * 0.1 + 1.35); keep(hw - T - 0.5, -hd + 0.9, hw - T, -hd + 2.3);
    A.table(stand(hw * 0.25 + 0.75, hd * 0.1 + 0.8, 0), 1.5, 0.8, 0.85);
    A.chair(stand(hw * 0.25 + 1.05, hd * 0.1 + 1.3, 0)); A.chair(stand(hw * 0.25 + 0.95, hd * 0.1 - 0.5, 2));
    A.shelving(stand(hw - T, -hd + 1.6, 1), 1.4, 1.8, 0.45);
    put([1, 3, 2], 1.3, 0.62, T_ => A.counter(T_, 1.3)); put([1, 3, 2], 0.62, 0.62, A.stove); put([1, 3, 2], 0.68, 0.65, A.fridge);
    put([2, 3, 1], 1.7, 0.82, A.sofa, false) ?? put([2, 3, 1], 1.1, 0.82, T_ => A.sofa(T_, 1.1), false);
    put([3, 2, 0, 1], 0.55, 0.42, A.nightstand, false);
    A.rug(stand(0, -0.9, 2), 2, 1.5);
  } else if (use === 'home') {
    if (k < 0.7) { A.bed(stand(0.05, hd - T, 0), 1.1, 2); keep(-0.5, hd - T - 2, 0.6, hd - T); put([1], 0.52, 0.45, A.nightstand, false); A.rug(stand(1.25, hd - T - 2.1, 2), 1.1, 1.4); }
    A.cabinet(stand(1.7, hd - T, 0), 1.6, 1.1, 0.5); keep(0.9, hd - T - 0.5, 2.5, hd - T);
    if (k > 0.35 && b.flights < 2) { A.table(stand(-0.2, 0.4, 0), 1.2, 0.8, 0.8, 60); A.chair(stand(-0.1, 0.9, 0)); }
    if (f === 1) { put([3, 2, 1], 0.5, 0.75, A.toilet, false); put([3, 2, 1], 0.6, 0.48, T_ => A.basin(T_)); }
    else put([3, 2, 1], 1.4, 0.45, T_ => A.shelving(T_, 1.4, 1.6));
    put([2, 3], 0.9, 0.5, T_ => A.cabinet(T_, 0.9, 1.85, 0.5, 0x6b4a30, 90));
  } else if (use === 'works') {
    for (let n = 0; n < 3; n++) put([3, 2, 1], 2, 0.55, T_ => A.shelving(T_, 2, 2.2, 0.55, true, 160));
    put([1, 2, 3, 0], 2.2, 0.75, T_ => A.workbench(T_, 2.2)); put([0, 1, 2, 3], 2, 0.75, T_ => A.workbench(T_, 2));
    for (let n = 0; n < 5; n++) put([(n + 1) % 4, 1, 0], 0.72, 0.68, T_ => A.barrel(T_));
    put([0, 1], 1.8, 0.45, T_ => A.lockers(T_, 1.8), false);
  } else if (use === 'barracks') {
    for (let n = 0; n < 4; n++) put([n % 2 ? 3 : 2, 1], 1, 2.02, T_ => A.bed(T_, 0.95, 2, 0x5b6444), false);
    put([1, 2, 3], 1.8, 0.47, T_ => A.lockers(T_, 1.8, 0.45, 1.9, 0x646e50)); put([3, 2, 1], 1.35, 0.47, T_ => A.lockers(T_, 1.35, 0.45, 1.9, 0x646e50));
    put([1, 2, 3, 0], 1.6, 0.5, T_ => A.cabinet(T_, 1.6, 0.9, 0.5, 0x5a6040));
    put([0, 1], 0.72, 0.68, T_ => A.barrel(T_, 0, 0.33, 0x55603c), false);
  } else { // an office
    for (let n = 0; n < 2; n++) put([n ? 3 : 2, 1], 1.5, 0.75, T_ => A.desk(T_, 1.5, 0.75, 0.76));
    put([1, 2, 3], 1.35, 0.47, T_ => A.lockers(T_, 1.35, 0.45, 1.5, 0x8a8e88)); put([1, 3, 2], 1.4, 0.45, T_ => A.shelving(T_, 1.4, 1.8));
    put([2, 3, 1, 0], 1.1, 0.5, T_ => A.cabinet(T_, 1.1, 1.1, 0.5));
    A.chair(stand(-1.9, -0.2, 3)); A.chair(stand(1.9, 0.4, 1));
  }
  // on the walls, over the floor and from the ceiling
  hang([2, 3, 1], 1.5, 0.8, T_ => A.picture(T_, 0, 1.55, 0.7, 0.5));
  if (use === 'home' && !f) hang([1, 2, 3], 2.3, 0.45, T_ => A.clock(T_, 0, 2.25));
  else if (k > 0.4) hang([3, 1, 2], 1.5, 0.6, T_ => A.picture(T_, 0, 1.65, 0.45, 0.6));
  for (let n = 0; n < (use === 'home' ? 2 : 3); n++) put([(Math.floor(k * 10) + n) % 4, 2, 1, 3], 0.9, 0.05, T_ => A.wear(T_, 0, 1.5));
  const lamp = (u, v) => A.pendant(K, ...((([x, z]) => [x, y, z])(out(b, u, v))), FLOOR - 0.12, use !== 'home');
  if (use === 'works') { lamp(-hw / 2, 0); lamp(hw / 2, 0); } else lamp(0, k * 1.6 - 0.8);
  const [x0, z0, x1, z1] = span(b, -hw + T + 0.3, f && b.flights ? 0.6 : -hd + T + 0.3, hw - T - 0.3, hd - T - 0.3);
  A.litter(K, x0, z0, x1, z1, y, Math.round(w * d / 9));
}

// where to walk next to get from p to goal, through the doors and up the stairs of the buildings between
export function router() {
  const cells = new Map(), C = 16, way = { x: 0, y: 0, z: 0 };
  const add = b => { const [x0, z0, x1, z1] = span(b, -b.w / 2, -b.d / 2, b.w / 2, b.d / 2); for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) (cells.get(i * 4096 + j) ?? cells.set(i * 4096 + j, []).get(i * 4096 + j)).push(b); };
  const at = q => cells.get(Math.floor(q.x / C) * 4096 + Math.floor(q.z / C))?.find(b => { const [u, v] = into(b, q.x, q.z); return Math.abs(u) < b.w / 2 && Math.abs(v) < b.d / 2 && (!q.y || q.y > b.y - 1); });
  const level = (b, y) => Math.max(0, Math.min(b.flights, Math.floor((y - b.y + 0.15) / FLOOR)));
  const go = (b, u, v) => { [way.x, way.z] = out(b, u, v); return way; };
  return {
    add,
    way(p, goal) {
      const here = at(p), there = at(goal);
      if (!here && !there) return goal;
      if ((here ?? there).route) return (here ?? there).route(p, goal);
      const b = here ?? there, [u, v] = into(b, p.x, p.z), hd = b.d / 2;
      if (here) {
        if (Math.abs(u) < 0.66 && v < -hd + 0.6 && (there === here ? true : Math.abs(u) < 0.3)) return go(here, 0, there === here ? -hd + 1.1 : -hd - 1.2); // in the doorway: straight through, clear of the frame
        const at_ = level(here, p.y), want = there === here ? level(here, goal.y) : 0;
        if (want !== at_) {
          const up = want > at_, k = up ? at_ : at_ - 1, c = stairSide(here, k), v0 = -hd + T + FROM, lined = Math.abs(u - c) < 0.3;
          const room = c - Math.sign(c) * 1.3; // come at a flight from the room side, not through its flank
          if (up && k && Math.abs(u + c) < 0.8 && v < v0 + RUN + 0.4) return go(here, -c, v0 + RUN + 0.9); // right off the last flight before turning
          if (up) return lined && v > v0 - 0.8 && v < v0 + RUN + 0.5 ? go(here, c, v0 + RUN + 0.9) : v > v0 - 0.3 && Math.abs(u - room) > 0.3 && (u - room) * Math.sign(c) < 1 ? go(here, room, v0 - 0.7) : go(here, c, v0 - 0.6);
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

// ---------- the land: two rivers down to the sea, bridges where the roads meet them, and a flat quay for the harbour ----------
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const toLine = (line, x, z) => {
  let best = 1e9;
  for (let k = 1; k < line.length; k++) {
    const [ax, az] = line[k - 1], dx = line[k][0] - ax, dz = line[k][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
};
const BED = -2.5, HALF_WIDE = 11;
export const DECK = 2.8, SPAN = 22; // a bridge's top, and half its length
// g: { H, W, CELL, HALF, towns, field }. A river crosses the middle of each long road, and runs both ways down to the sea
export function carveRivers(g, roads) {
  const { H, W, CELL, HALF, towns, field } = g, n = 64, step = 2 * HALF / n, rivers = [];
  const at = k => [(k % n + 0.5) * step - HALF, (Math.floor(k / n) + 0.5) * step - HALF];
  const built = (x, z, pad) => towns.some(t => Math.hypot(t.x - x, t.z - z) < t.r + pad) || !!field && Math.abs(x - field.x) < 240 + pad && Math.abs(z - field.z) < 70 + pad;
  const cost = Float64Array.from({ length: n * n }, (_, k) => {
    const [x, z] = at(k), h = H[Math.round((z + HALF) / CELL) * W + Math.round((x + HALF) / CELL)];
    return h < -4 && Math.hypot(x, z) > HALF * 0.62 ? 0 : 1 + (Math.max(h, 0) / 12) ** 2 + (built(x, z, 60) ? 1000 : 0);
  });
  const down = (start, wanted) => { // the cheapest way from a cell to the sea, on a wanted side
    const far = new Float64Array(n * n).fill(1e12), from = new Int32Array(n * n).fill(-1), done = new Uint8Array(n * n);
    far[start] = 0;
    for (;;) {
      let k = -1;
      for (let j = 0; j < n * n; j++) if (!done[j] && (k < 0 || far[j] < far[k])) k = j;
      done[k] = 1;
      if (!cost[k] && wanted(at(k))) { const line = []; for (; k >= 0; k = from[k]) line.push(at(k)); return line.reverse(); }
      const i = k % n, j = Math.floor(k / n);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if (i + a < 0 || j + b < 0 || i + a >= n || j + b >= n) continue;
        const q = k + b * n + a, d = far[k] + Math.hypot(a, b) * (cost[q] || (wanted(at(q)) ? 0.1 : 500));
        if (d < far[q]) { far[q] = d; from[q] = k; }
      }
    }
  };
  const starts = [];
  for (const [ax, az, bx, bz] of [...roads].sort((a, b) => Math.hypot(b[2] - b[0], b[3] - b[1]) - Math.hypot(a[2] - a[0], a[3] - a[1]))) {
    const x = (ax + bx) / 2, z = (az + bz) / 2;
    if (starts.length < 2 && !built(x, z, 70) && !starts.some(s => Math.hypot(s[0] - x, s[1] - z) < 300)) starts.push([x, z]);
  }
  const penalise = (line, start) => { for (let k = 0; k < n * n; k++) if (cost[k] && Math.hypot(at(k)[0] - start[0], at(k)[1] - start[1]) > 70 && toLine(line, ...at(k)) < 150) cost[k] += 60; };
  for (const [sx, sz] of starts) {
    const start = Math.floor((sz + HALF) / step) * n + Math.floor((sx + HALF) / step), one = down(start, () => true), end = one.at(-1);
    penalise(one, [sx, sz]);
    let line = [...one.slice().reverse(), ...down(start, p => p[0] * end[0] + p[1] * end[1] < -0.3 * Math.hypot(...p) * Math.hypot(...end)).slice(1)];
    for (let pass = 0; pass < 3; pass++) line = line.map((p, k) => k && k < line.length - 1 ? [(line[k - 1][0] + 2 * p[0] + line[k + 1][0]) / 4, (line[k - 1][1] + 2 * p[1] + line[k + 1][1]) / 4] : p);
    rivers.push(line);
    penalise(line, [1e9, 0]);
  }
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, h = H[k];
    if (h <= BED) continue;
    const x = i * CELL - HALF, z = j * CELL - HALF, d = Math.min(...rivers.map(l => toLine(l, x, z)));
    H[k] = BED + (h - BED) * smooth(HALF_WIDE, HALF_WIDE + Math.max(16, h * 1.8), d);
  }
  return rivers;
}
// where each road meets a river: level the banks, and bend the road over an axis-true bridge
export function bridgeRoads(g, rivers, roads) {
  const { H, W, CELL, HALF } = g, bridges = [], list = [...roads];
  roads.length = 0;
  const meet = ([ax, az, bx, bz]) => {
    for (const line of rivers) for (let k = 1; k < line.length; k++) {
      const [cx, cz] = line[k - 1], [dx, dz] = line[k], den = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
      if (!den) continue;
      const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / den, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / den;
      if (t > 0 && t < 1 && u >= 0 && u < 1) { const i = Math.max(1, k - 3), j = Math.min(line.length - 1, k + 3); return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, alongX: Math.abs(line[j][1] - line[i - 1][1]) > Math.abs(line[j][0] - line[i - 1][0]) }; }
    }
  };
  while (list.length) {
    const road = list.shift(), [ax, az, bx, bz] = road, m = Math.hypot(bx - ax, bz - az) > 2 * SPAN && meet(road);
    if (!m) { roads.push(road); continue; }
    const sign = Math.sign(m.alongX ? bx - ax : bz - az) || 1, ex = m.alongX ? SPAN * sign : 0, ez = m.alongX ? 0 : SPAN * sign;
    if (!bridges.some(b => Math.hypot(b.x - m.x, b.z - m.z) < 2 * SPAN)) bridges.push(m);
    const b = bridges.find(b => Math.hypot(b.x - m.x, b.z - m.z) < 2 * SPAN), s = b.alongX ? Math.sign(bx - ax) || 1 : 0, t = b.alongX ? 0 : Math.sign(bz - az) || 1;
    const p = [b.x - s * SPAN, b.z - t * SPAN], q = [b.x + s * SPAN, b.z + t * SPAN];
    roads.push([ax, az, ...p], [...p, ...q]);
    const rest = [...q, bx, bz];
    if ((bx - q[0]) * s + (bz - q[1]) * t > SPAN) list.unshift(rest); else roads.push(rest);
  }
  for (const b of bridges) for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = i * CELL - HALF - b.x, z = j * CELL - HALF - b.z, a = Math.abs(b.alongX ? x : z), c = Math.abs(b.alongX ? z : x);
    if (a < 11 || a > 70 || c > 26) continue;
    if (Math.min(...rivers.map(l => toLine(l, x + b.x, z + b.z))) < HALF_WIDE + 1) continue;
    const w = (1 - smooth(34, 70, a)) * (1 - smooth(10, 26, c)), k = j * W + i;
    H[k] += (DECK - H[k]) * w;
  }
  for (const b of bridges) { // the roads up to each end stand on solid ground, even where the river bends close
    const end = (x, z) => Math.abs(Math.abs(b.alongX ? x - b.x : z - b.z) - SPAN) < 1 && Math.abs(b.alongX ? z - b.z : x - b.x) < 1;
    const ways = roads.flatMap(([ax, az, bx, bz]) => end(ax, az) !== end(bx, bz) ? [[[ax, az], [bx, bz]]] : []);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const x = i * CELL - HALF, z = j * CELL - HALF, a = Math.abs(b.alongX ? x - b.x : z - b.z), k = j * W + i;
      if (a < SPAN - 2 * CELL || a > 55 || H[k] >= DECK) continue;
      const d = Math.min(...ways.map(l => toLine(l, x, z)));
      if (d < 12) H[k] += (DECK - H[k]) * (1 - smooth(34, 55, a)) * (1 - smooth(6, 12, d));
    }
  }
  return bridges;
}
export function drawBridge(K, b) {
  const box = (a0, y0, c0, a1, y1, c1, color, sf) => b.alongX ? K.block(b.x + a0, y0, b.z + c0, b.x + a1, y1, b.z + c1, color, true, sf) : K.block(b.x + c0, y0, b.z + a0, b.x + c1, y1, b.z + a1, color, true, sf);
  box(-SPAN - 2, DECK - 0.45, -5, SPAN + 2, DECK + 0.02, 5, 0x8d897f, S.concrete);
  const R = SPAN - 5; // the ends stay open, for roads that turn off right there
  for (const side of [-5, 4.75]) {
    box(-R, DECK + 0.85, side, R, DECK + 1, side + 0.25, 0x9a968c, S.concrete); // the rail, low enough to get over
    for (let a = -R; a <= R; a += R / 3) box(a - 0.15, DECK, side, a + 0.15, DECK + 0.85, side + 0.25, 0x77736a, S.concrete);
  }
  for (const a of [-11, 11]) box(a - 0.8, -4, -3.5, a + 0.8, DECK - 0.45, 3.5, 0x77736a, S.concrete);
}

// the harbour: the flattest free stretch of shore, seen from inland. turn: its quarter turn, as a building's
export function harbourSite(g, rivers) {
  const { H, W, CELL, HALF, towns, field } = g;
  const high = (x, z) => H[Math.round((z + HALF) / CELL) * W + Math.round((x + HALF) / CELL)];
  let best = null, score = 1e9;
  for (let turn = 0; turn < 4; turn++) for (let a = -480; a <= 480; a += 24) {
    const f = { turn, x: 0, z: 0 };
    let v = -HALF + 80;
    while (v < 0 && high(...out(f, a, v)) < 0.5) v += 8;
    if (v >= -200) continue;
    [f.x, f.z] = out(f, a, v);
    if (towns.some(t => Math.hypot(t.x - f.x, t.z - f.z) < t.r + 130) || field && Math.hypot(field.x - f.x, field.z - f.z) < 330) continue;
    let rough = 0;
    for (let u = -48; u <= 48; u += 24) for (let d = 8; d <= 72; d += 16) rough += Math.abs(high(...out(f, u, d)) - 3) + (rivers.some(l => toLine(l, ...out(f, u, d)) < 40) ? 100 : 0);
    if (rough < score) { score = rough; best = f; }
  }
  if (!best) return null;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const [u, v] = into(best, i * CELL - HALF, j * CELL - HALF), k = j * W + i, side = 1 - smooth(60, 90, Math.abs(u));
    if (v >= 0 && v < 100) H[k] += (1.6 - H[k]) * side * (1 - smooth(68, 100, v));
    else if (v < 0 && v > -90 && H[k] > -3.5) H[k] += (-3.5 - H[k]) * side * (1 - smooth(60, 90, -v));
  }
  return best;
}

// ---------- the lots that make each place its own ----------
const SAND = 0x9a8a64;
function fence(K, x0, z0, x1, z1, y) { // posts and two rails: you see and shoot between them
  const X = x1 - x0 > z1 - z0, len = X ? x1 - x0 : z1 - z0, n = Math.ceil(len / 2.4);
  for (let k = 0; k < n; k++) {
    const a = k * len / n, e = (k + 1) * len / n, box = (s0, s1, y0, y1, t) => X ? K.block(x0 + s0, y0, z0 - t, x0 + s1, y1, z0 + t, 0x8a6a48, true, S.planks) : K.block(x0 - t, y0, z0 + s0, x0 + t, y1, z0 + s1, 0x8a6a48, true, S.planks);
    K.piece(X ? x0 + a : x0, X ? z0 : z0 + a, y, 60, () => { box(a, a + 0.14, y, y + 1.05, 0.07); box(a, e, y + 0.45, y + 0.57, 0.03); box(a, e, y + 0.83, y + 0.95, 0.03); ST.fencePost(K, X ? x0 + a + 0.07 : x0, X ? z0 : z0 + a + 0.07, y); });
  }
}
export const LOTS = {
  village(K, r, x, z, y, turn) {
    const k = r();
    if (k < 0.68) {
      building(K, r, { x, z, y, turn, floors: r() < 0.3 ? 2 : 1, w: 7.5 + r() * 2, d: 8.5 + r() * 2, wall: [0xe2d8c2, 0xc9b896, 0xd8b89a, 0xbfc7b0][Math.floor(r() * 4)], roofColor: r() < 0.5 ? 0x8a3f2a : 0x76543a, back: r() < 0.5 });
      const g = y - 0.3;
      for (const [a, b, c, e] of [[-10, -10, -2.5, -10], [2.5, -10, 10, -10], [-10, 10, 10, 10], [-10, -10, -10, 10], [10, -10, 10, 10]]) if (r() < 0.6) fence(K, x + a, z + b, x + c, z + e, g);
    } else if (k < 0.84) K.shed(r, x, z, 11 + r() * 3, 13 + r() * 3, y);
    else for (let n = 0; n < 5; n++) { const a = x + (r() - 0.5) * 16, c = z + (r() - 0.5) * 16; K.piece(a, c, y - 0.3, 90, () => ST.bale(K, a, c, y - 0.3)); }
  },
  factory(K, r, x, z, y, turn) {
    const k = r();
    if (k < 0.45) building(K, r, { x, z, y, turn, floors: 2, w: 15 + r() * 4, d: 16 + r() * 4, wall: r() < 0.5 ? 0x8f9a98 : 0xa4553c, surf: r() < 0.5 ? S.metal : S.brick, trim: 0x4a4f52, roof: 'flat', back: true, use: 'works' });
    else if (k < 0.62) K.shed(r, x, z, 16, 18, y);
    else if (k < 0.82) { // tanks, a pipe between them and a chimney
      for (const a of [-6, 2]) { K.block(x + a, y - 0.5, z - 3, x + a + 5, y + 5, z + 2, 0x7d868a, true, S.metal); K.block(x + a - 0.1, y + 5, z - 3.1, x + a + 5.1, y + 5.25, z + 2.1, 0x54585a, true, S.metal); }
      K.block(x - 1, y + 3.2, z - 0.8, x + 2, y + 3.6, z - 0.4, 0x9a5844, true, S.metal);
      for (const a of [-6, 2]) ST.tankTrim(K, x + a, y - 0.3, z - 3, x + a + 5, y + 5, z + 2);
      ST.chimneyTrim(K, x, y - 0.3, z + 6.1, 1.1, 19.3);
      K.block(x - 1.1, y - 0.5, z + 5, x + 1.1, y + 19, z + 7.2, 0x9a5844, true, S.brick); K.block(x - 1.25, y + 19, z + 4.85, x + 1.25, y + 19.4, z + 7.35, 0x4a4038, false, S.concrete);
    } else K.containers(r, x, z, y - 0.3);
  },
  base(K, r, x, z, y, turn) {
    const k = r(), g = y - 0.3;
    if (k < 0.4) building(K, r, { x, z, y, turn, floors: 2, w: 8.5, d: 14, wall: 0x8a8a6a, surf: S.concrete, trim: 0x54524c, roofColor: 0x4f5548, back: true, use: 'barracks' });
    else if (k < 0.58) building(K, r, { x, z, y, turn, floors: 2, w: 6, d: 7, wall: 0x6f7560, surf: S.metal, trim: 0x3a3c3e, roof: 'flat', furnish: false }); // a watch tower
    else if (k < 0.85) {
      for (const [a, b, c] of [[0, -5, true], [-6, 0, false], [6, 1, false], [1, 6, true]]) ST.sandbags(K, x + a, z + b, g, c);
      for (let n = 0; n < 3; n++) K.box1(x + (r() - 0.5) * 8, g, z + (r() - 0.5) * 8, 0.6, 1.1);
      K.spots.push({ x, y: g, z });
    } else K.containers(r, x, z, g);
  },
};
export function harbour(K, r, site) {
  const y = 1.6, box = (u0, y0, v0, u1, y1, v1, color, blocks = true, sf = S.concrete) => { const [x0, z0, x1, z1] = span(site, u0, v0, u1, v1); K.block(x0, y0, z0, x1, y1, z1, color, blocks, sf); };
  const at = (u, v) => out(site, u, v);
  box(-56, y - 0.06, 0, 56, y + 0.015, 66, 0x8d897f, false);
  box(-58, -5, -1, 58, y, 1.5, 0x6e6a62); // the quay wall
  ST.quayside(K, box, at, y, site.turn, [-30, 30]);
  for (const u of [-30, 30]) {
    box(u - 3, -5, -34, u + 3, y, 0, 0x7d786e); // a jetty
    for (let v = -32; v < 0; v += 8) for (const e of [-2.7, 2.45]) { const [x, z] = at(u + e + 0.125, v + 0.125); ST.bollard(K, x, y, z); }
    for (const e of [-4.6, 4.6]) { const [x, z] = at(u + e, -18); K.moorings.push({ x, z, yaw: Math.PI - site.turn * Math.PI / 2 }); }
  }
  for (const u of [-10, 12]) { // cranes, their arms out over the water
    for (const a of [u - 2, u + 1.6]) for (const v of [4, 9]) box(a, y, v, a + 0.4, y + 12, v + 0.4, 0xc99a2e, true, S.metal);
    box(u - 2.2, y + 12, 3.8, u + 2.2, y + 13.4, 9.6, 0xc99a2e, true, S.metal);
    box(u - 0.35, y + 12.6, -18, u + 0.35, y + 13.2, 3.8, 0xc99a2e, true, S.metal);
    box(u - 0.04, y + 6, -17, u + 0.04, y + 12.6, -16.9, 0x2a2a2a, false, S.metal);
    ST.craneTrim(K, box, at, y, u);
  }
  { const [x, z] = at(-34, 44); K.shed(r, x, z, 18, 18, y); }
  { const [x, z] = at(32, 42); building(K, r, { x, z, y: y + 0.3, turn: site.turn, floors: 3, w: 10, d: 10, wall: 0xaab4ae, surf: S.plaster, roof: 'flat', back: true, use: 'office' }); }
  for (const [u, v] of [[-32, 17], [0, 30], [8, 52], [34, 16]]) K.containers(r, ...at(u, v), y);
}

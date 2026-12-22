// The landmarks away from the towns: a school, a prison and radio towers, and where each one stands.
import * as ST from './streets.js';
import { S } from './look.js';
import { out, into, span, FLOOR, SILL, TOPW } from './places.js';
import * as A from './furnish.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// w, d: the ground each one needs, along its front and back from it
const KINDS = [
  { kind: 'prison', name: 'Stonegate Prison', w: 74, d: 60, n: 1 },
  { kind: 'school', name: 'Hollowbrook School', w: 74, d: 40, n: 1 },
  { kind: 'tower', w: 14, d: 14, n: 4, high: true },
];

// the flattest free places, then the land under each made level. land: { H, W, CELL, HALF, towns, field }
export function pickSites({ H, W, CELL, HALF, towns, field }, rivers, harbour, roads) {
  const high = (x, z) => H[Math.round((z + HALF) / CELL) * W + Math.round((x + HALF) / CELL)];
  const toLine = (line, x, z) => line.reduce((m, p) => Math.min(m, Math.hypot(x - p[0], z - p[1])), 1e9); // its points lie 32 m apart
  const sites = [];
  for (const K of KINDS) for (let n = 0; n < K.n; n++) {
    const R = Math.hypot(K.w, K.d) / 2;
    let best = null, score = 1e9;
    for (let x = -HALF * 0.64; x < HALF * 0.64; x += 24) for (let z = -HALF * 0.64; z < HALF * 0.64; z += 24) {
      const h = high(x, z);
      if (h < 4 || h > (K.high ? 110 : 70)) continue;
      if (towns.some(t => Math.hypot(t.x - x, t.z - z) < t.r + R + 25) || harbour && Math.hypot(harbour.x - x, harbour.z - z) < R + 120) continue;
      if (field && Math.abs(x - field.x) < 240 + R && Math.abs(z - field.z) < 70 + R || rivers.some(l => toLine(l, x, z) < R + 30)) continue;
      if (sites.some(s => Math.hypot(s.x - x, s.z - z) < (s.kind === K.kind ? 420 : s.r + R + 60))) continue;
      const near = towns.reduce((a, t) => Math.hypot(t.x - x, t.z - z) < Math.hypot(a.x - x, a.z - z) ? t : a, towns[0] ?? { x: 0, z: 0 });
      // the front looks at the nearest town
      const dx = near.x - x, dz = near.z - z, turn = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 3 : 1) : (dz > 0 ? 2 : 0);
      let rough = 0;
      for (let u = -1; u <= 1; u += 0.5) for (let v = -1; v <= 1; v += 0.5) rough = Math.max(rough, Math.abs(high(...out({ x, z, turn }, u * K.w / 2, v * K.d / 2)) - h));
      const s = K.high ? rough * 2 - h * 0.25 : rough * 3 + Math.hypot(dx, dz) * 0.03;
      if (s < score) { score = s; best = { kind: K.kind, name: K.name, x, z, y: h, turn, w: K.w, d: K.d, r: R }; }
    }
    if (best) sites.push(best);
  }
  for (const s of sites) {
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const [u, v] = into(s, i * CELL - HALF, j * CELL - HALF), far = Math.hypot(Math.max(Math.abs(u) - s.w / 2 - 6, 0), Math.max(Math.abs(v) - s.d / 2 - 6, 0));
      if (far < 40) H[j * W + i] += (s.y - H[j * W + i]) * (1 - smooth(0, 40, far));
    }
    if (s.kind !== 'tower') { // a road up to the front, where no river is in the way
      const [gx, gz] = out(s, 0, -s.d / 2), t = towns.reduce((a, t) => Math.hypot(t.x - gx, t.z - gz) < Math.hypot(a.x - gx, a.z - gz) ? t : a);
      if (![...Array(21).keys()].some(k => rivers.some(l => toLine(l, t.x + (gx - t.x) * k / 20, t.z + (gz - t.z) * k / 20) < 34))) roads.push([t.x, t.z, gx, gz]);
    }
    s.y += 0.3; // the floor, a step above the ground
  }
  return sites;
}
export const onSite = (sites, x, z, pad) => sites.some(s => { const [u, v] = into(s, x, z); return Math.abs(u) < s.w / 2 + pad && Math.abs(v) < s.d / 2 + pad; });

// ---------- a site's own frame: u along its front, v back from it, h up from its floor ----------
function frame(K, s, site = s) {
  const box = (u0, h0, v0, u1, h1, v1, color, blocks = true, surf = S.concrete, seen) => { const [x0, z0, x1, z1] = span(s, u0, v0, u1, v1); K.block(x0, s.y + h0, z0, x1, s.y + h1, z1, color, blocks, surf, seen); };
  const at = (u, v) => out(s, u, v);
  const point = (u, h, v) => { const [x, z] = at(u, v); return [x, s.y + h, z]; };
  const piece = (u, h, v, hp, fn) => K.piece(...at(u, v), s.y + h, hp, fn);
  const strut = (a, b, r, color, surf = S.metal) => K.strut(point(...a), point(...b), r, color, surf);
  const spot = (u, h, v, more) => { const [x, z] = at(u, v); K.spots.push({ x, y: s.y + h, z, ...more }); };
  // a ladder at (u, v), climbed from the side (nu, nv), from floor h0; stops: [h, u, v] where you step off
  const ladder = (u, v, nu, nv, h0, stops, color = 0x55585a) => {
    const [x, z] = at(u, v), [x1, z1] = at(u + nu, v + nv), top = stops.at(-1)[0];
    for (const k of [-0.27, 0.27]) strut([u - nv * k, h0, v + nu * k], [u - nv * k, top + 1.1, v + nu * k], 0.035, color);
    for (let h = h0 + 0.3; h <= top + 0.01; h += 0.3) strut([u - nv * 0.27, h, v + nu * 0.27], [u + nv * 0.27, h, v - nu * 0.27], 0.018, color);
    const step = ([h, su, sv]) => { const [sx, sz] = at(su, sv); return { y: s.y + h, x: sx, z: sz }; };
    K.ladder({ x, z, nx: x1 - x, nz: z1 - z, y0: s.y + h0, y1: s.y + top, stops: [step([h0, u + nu * 0.32, v + nv * 0.32]), ...stops.map(step)] });
  };
  return { s, at0: site, K, box, at, point, piece, strut, spot, ladder, rich: K.rich };
}

// ---------- the way about inside: rooms are rectangles on a floor, doors and flights join them ----------
function graph() {
  const rooms = [], links = [], way = { x: 0, y: 0, z: 0 };
  let next = null, hops = null;
  const room = (u0, v0, u1, v1, h) => rooms.push({ u0, v0, u1, v1, h, to: [] });
  const link = (a, b) => links.push({ a, b }); // [u, h, v]
  const inside = (u, h, v) => {
    let best = null, bd = 1.5;
    for (const r of rooms) if (u >= r.u0 - 0.05 && u <= r.u1 + 0.05 && v >= r.v0 - 0.05 && v <= r.v1 + 0.05 && Math.abs(h - r.h) < bd) { best = r; bd = Math.abs(h - r.h); }
    return best;
  };
  const nearest = (u, h, v) => inside(u, h, v) ?? rooms.reduce((m, r) => {
    const d = Math.hypot(Math.max(r.u0 - u, 0, u - r.u1), Math.max(r.v0 - v, 0, v - r.v1)) + Math.abs(h - r.h) * 8;
    return d < m[0] ? [d, r] : m;
  }, [1e9, null])[1];
  const build = () => {
    next = rooms; hops = new Map();
    for (const l of links) {
      l.A = inside(...l.a); l.B = inside(...l.b);
      if (!l.A || !l.B) throw new Error('a way to nowhere: ' + l.a + ' ' + l.b);
      l.A.to.push([l, l.B]); l.B.to.push([l, l.A]);
    }
  };
  const far = goal => { // how many doors and flights from each room to this one
    let d = hops.get(goal);
    if (!d) {
      d = new Map([[goal, 0]]);
      for (const r of [goal, ...d.keys()]) for (const [, o] of r.to) if (!d.has(o)) d.set(o, d.get(r) + 1);
      for (const r of d.keys()) for (const [, o] of r.to) if (!d.has(o)) d.set(o, d.get(r) + 1);
      hops.set(goal, d);
    }
    return d;
  };
  // where to walk next from p to q, both [u, h, v]; null when q itself
  const from = (p, q) => {
    if (!next) build();
    const goal = nearest(...q), d = far(goal), here = inside(...p), D = r => d.get(r) ?? 1e9;
    const along = (a, b) => { const x = b[0] - a[0], z = b[2] - a[2], n = x * x + z * z, t = ((p[0] - a[0]) * x + (p[2] - a[2]) * z) / n; return [t, Math.abs((p[0] - a[0]) * z - (p[2] - a[2]) * x) / Math.sqrt(n)]; };
    for (const l of links) { // half through a door: all the way, clear of its frame
      const [t, side] = along(l.a, l.b);
      if (side < 0.5 && t > 0.22 && t < 0.78 && Math.abs(p[1] - l.a[1]) < 0.6 && l.a[1] === l.b[1] && D(l.A) !== D(l.B)) return D(l.A) < D(l.B) ? l.a : l.b;
    }
    if (here === goal) return null;
    if (here) {
      let best = null, bd = 1e9;
      for (const [l, o] of here.to) {
        const [a, b] = l.A === here ? [l.a, l.b] : [l.b, l.a], s = D(o) * 1000 + Math.hypot(p[0] - a[0], p[2] - a[2]) + Math.hypot(q[0] - b[0], q[2] - b[2]);
        if (s < bd) { bd = s; best = [a, b]; }
      }
      if (!best) return null;
      const [t, side] = along(...best);
      return side < 0.3 && t > -0.2 ? best[1] : best[0];
    }
    for (const l of links) { // between rooms: in a doorway or on a flight
      const [t, side] = along(l.a, l.b);
      if (side < 0.7 && t > -0.1 && t < 1.1 && Math.abs(p[1] - l.a[1] - (l.b[1] - l.a[1]) * Math.max(0, Math.min(1, t))) < 0.75) return D(l.A) <= D(l.B) ? l.a : l.b;
    }
    return null;
  };
  return { room, link, from, rooms, links };
}

// takes a site into the router: frame F, its outline about the site's own middle
function routed(F, G, w, d) {
  const way = { x: 0, y: 0, z: 0 }, f = F.s, local = p => { const [u, v] = into(f, p.x, p.z); return [u, p.y - f.y, v]; };
  F.K.enter({ x: F.at0.x, z: F.at0.z, y: f.y, turn: f.turn, w, d, route(p, goal) {
    const to = G.from(local(p), local(goal.y ? goal : { x: goal.x, y: f.y, z: goal.z }));
    if (!to) return goal;
    [way.x, way.z] = out(f, to[0], to[2]); way.y = f.y + to[1];
    return way;
  } });
}

// ---------- walls with their doors and windows ----------
const PAINT = [0x5a3b2a, 0x2f4f5c, 0x6b2f28, 0x3f5438], TRIM = 0xd8d2c4, IRON = 0x4a4e52;
// along 'u' or 'v', standing at c, from s0 to s1, floor h0 to h1. opens: [middle, width, kind, way it swings]
function wall(F, G, r, along, c, s0, s1, h0, h1, opens, color, surf = S.plaster, t = 0.2) {
  const U = along === 'u', pt = (s, h, d) => U ? [s, h, c + d] : [c + d, h, s];
  const seg = (a, b, ha, hb, d0, d1, col, blocks, sf) => U ? F.box(a, ha, c + d0, b, hb, c + d1, col, blocks, sf) : F.box(c + d0, ha, a, c + d1, hb, b, col, blocks, sf);
  const run = (a, b, ha, hb) => { if (b - a > 0.001 && hb - ha > 0.001) seg(a, b, ha, hb, -t / 2, t / 2, color, true, surf); };
  let from = s0;
  for (const [m, wide, kind, swing = 1] of [...opens].sort((a, b) => a[0] - b[0])) {
    const a = m - wide / 2, b = m + wide / 2, [low, high] = kind === 'win' ? [SILL, TOPW] : kind === 'high' ? [1.8, 2.45] : [0, kind === 'gap' ? 2.5 : TOPW];
    run(from, a, h0, h1); run(a, b, h0, h0 + low); run(a, b, h0 + high, h1);
    from = b;
    if (low) {
      F.piece(...pt(m, h0 + low, 0), 1, () => {
        const [x0, y0, z0] = F.point(...pt(a, h0 + low, -0.02)), [x1, y1, z1] = F.point(...pt(b, h0 + high, 0.02));
        F.K.pane(Math.min(x0, x1), y0, Math.min(z0, z1), Math.max(x0, x1), y1, Math.max(z0, z1));
        if (F.rich) seg(m - 0.025, m + 0.025, h0 + low, h0 + high, -0.03, 0.03, TRIM, false, S.planks);
      });
      if (F.rich) seg(a - 0.08, b + 0.08, h0 + low - 0.08, h0 + low, -t / 2 - 0.08, t / 2 + 0.04, TRIM, false, S.planks);
      continue;
    }
    G.link(pt(m, h0, -0.75), pt(m, h0, 0.75));
    if (kind !== 'door') continue;
    const paint = PAINT[Math.floor(r() * PAINT.length)], leaf = fn => F.piece(...pt(m, h0, 0), 150, fn);
    const trimmed = (a0, a1, d0, d1) => () => {
      seg(a0, a1, h0, h0 + high - 0.02, d0, d1, paint, true, S.planks);
      const p = F.point(...pt(a0, h0, d0)), q = F.point(...pt(a1, h0, d1));
      A.doorTrim(F.K, Math.min(p[0], q[0]), p[1], Math.min(p[2], q[2]), Math.max(p[0], q[0]), p[1] + high - 0.02, Math.max(p[2], q[2]), paint);
    };
    const swung = [swing * (t / 2 + 0.02), swing * (t / 2 + wide - 0.06)].sort((p, q) => p - q);
    const [x, y, z] = F.point(...pt(m, h0, 0));
    F.K.door(x, y, z,
      leaf(trimmed(a, b, -0.04, 0.04)),
      leaf(trimmed(b - 0.08, b, ...swung)), r() < 0.35);
    if (F.rich) { seg(a - 0.09, a, h0, h0 + high, -t / 2 - 0.02, t / 2 + 0.02, TRIM, false, S.planks); seg(b, b + 0.09, h0, h0 + high, -t / 2 - 0.02, t / 2 + 0.02, TRIM, false, S.planks); }
  }
  run(from, s1, h0, h1);
}
// upright iron bars: you see and shoot between them
const sides = face => face !== 2 && face !== 3; // an upright's ends are never seen
function bars(F, along, c, s0, s1, h0, h1, step = 0.17) {
  const seg = (a, b, ha, hb, r, blocks = true, seen) => along === 'u' ? F.box(a, ha, c - r, b, hb, c + r, IRON, blocks, S.metal, seen) : F.box(c - r, ha, a, c + r, hb, b, IRON, blocks, S.metal, seen);
  const n = Math.max(1, Math.round((s1 - s0) / step));
  for (let k = 0; k <= n; k++) { const x = s0 + 0.025 + (s1 - s0 - 0.05) * k / n; seg(x - 0.022, x + 0.022, h0, h1, 0.022, true, sides); }
  for (const h of [h0 + 0.1, h0 + 1.1, h1 - 0.1]) seg(s0, s1, h, h + 0.06, 0.035, false);
}
// a handrail: posts and two bars
function rail(F, u0, v0, u1, v1, h, color = IRON) {
  const flat = u1 - u0 > v1 - v0, long = flat ? u1 - u0 : v1 - v0, n = Math.max(1, Math.ceil(long / 1.3));
  for (const r of [0.55, 1.05]) F.box(u0 - 0.03, h + r - 0.05, v0 - 0.03, u1 + 0.03, h + r, v1 + 0.03, color, true, S.metal);
  for (let k = 0; k <= n; k++) { const u = u0 + (u1 - u0) * k / n, v = v0 + (v1 - v0) * k / n; F.box(u - 0.03, h, v - 0.03, u + 0.03, h + 1.05, v + 0.03, color, true, S.metal); }
  if (!F.rich) return;
  for (let s = 0.13; s < long - 0.1; s += 0.26) F.strut([u0 + (u1 - u0) * s / long, h, v0 + (v1 - v0) * s / long], [u0 + (u1 - u0) * s / long, h + 0.52, v0 + (v1 - v0) * s / long], 0.01, color);
}
const slab = (F, u0, v0, u1, v1, h, color = 0x8a8478, surf = S.concrete) => F.box(u0, h - 0.12, v0, u1, h, v1, color, true, surf);

// a stair well: flights turn about, one up each side, a way between them and a landing at both ends
const RISE = 0.3, TREAD = 0.36, RUN = TREAD * FLOOR / RISE, LANE = 1.3;
function stairs(F, G, u0, u1, v0, v1, flights, floor = 0x8a8478) {
  const va = (v0 + v1 - RUN) / 2, vb = va + RUN, um = (u0 + u1) / 2, lane = k => k ? [u1 - LANE, u1] : [u0, u0 + LANE];
  for (let f = 0; f <= flights; f++) {
    const h = f * FLOOR;
    G.room(u0, v0, u1, va, h); G.room(u0, vb, u1, v1, h);
    G.link([um, h, va - 0.5], [um, h, vb + 0.5]);
    if (f) {
      const k = (f - 1) % 2, [a, b] = lane(k), inner = k ? a : b;
      slab(F, u0, v0, u1, va, h, floor); slab(F, u0, vb, u1, v1, h, floor);
      slab(F, k ? u0 : b, va, k ? a : u1, vb, h, floor);
      rail(F, inner, va, inner, vb, h); // round the hole, open where the flight comes up
      rail(F, a, k ? vb : va, b, k ? vb : va, h);
    }
    if (f === flights) continue;
    const [a, b] = lane(f % 2), back = f % 2;
    for (let i = 0; i < FLOOR / RISE; i++) {
      F.box(a, h, back ? vb - (i + 1) * TREAD : va + i * TREAD, b, h + (i + 1) * RISE, back ? vb - i * TREAD : va + (i + 1) * TREAD, 0x9a948a, true, S.concrete);
      const nose = back ? vb - i * TREAD : va + i * TREAD, [x0, z0, x1, z1] = span(F.s, a, nose - 0.04, b, nose + 0.04), y = F.s.y + h + (i + 1) * RISE;
      F.K.soft(x0, y - 0.04, z0, x1, y + 0.006, z1, 0x3c3e40, S.enamel);
    }
    const wu = f % 2 ? b - 0.08 : a + 0.08, lo = back ? vb : va, hi = back ? va : vb;
    F.strut([wu, h + 1.15, lo], [wu, h + FLOOR + 0.9, hi], 0.028, IRON);
    G.link([(a + b) / 2, h, back ? vb + 0.5 : va - 0.5], [(a + b) / 2, h + FLOOR, back ? va - 0.5 : vb + 0.5]);
  }
}

// ---------- furniture, all of it cover; the wood breaks (furnish.js has the things) ----------
const WOOD = 0x8d6a44;
const stand = (F, u, v, h, face) => A.stand(F.K, F.s, F.s.y + h, u, v, face);
function desk(F, u, v, h, w = 0.9, d = 0.6, tall = 0.75) { A.desk(stand(F, u, v + d / 2, h, 0), w, d, tall); }
// a chair at (u, v); face: where its back is
const seat = (F, u, v, h, face = 3) => A.chair(stand(F, u - (face === 3 ? 0.21 : face === 1 ? -0.21 : 0), v - (face === 2 ? 0.21 : face === 0 ? -0.21 : 0), h, face), 0, 0, 0x8a7a5a);
// open shelves in a box, their fronts away from the side given by face; no face: a stack read from both sides
function shelves(F, u0, v0, u1, v1, h, face) {
  const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, n = Math.ceil((v1 - v0) / 2.2), w = (v1 - v0) / n;
  for (let k = 0; k < n; k++) {
    const v = v0 + (k + 0.5) * w;
    if (face === 1) A.shelving(stand(F, u1, v, h, 1), w, 1.9, u1 - u0, false, 110);
    else { A.shelving(stand(F, um, v, h, 1), w, 1.9, (u1 - u0) / 2, false, 110); A.shelving(stand(F, um, v, h, 3), w, 1.9, (u1 - u0) / 2, false, 110); }
  }
}
function lockers(F, u0, u1, v0, v1, h, face = 0) { A.lockers(stand(F, (u0 + u1) / 2, face ? v0 : v1, h, face), u1 - u0, v1 - v0, 1.9, 0x5f7480); }
// a strip lamp under the ceiling, and litter over a floor
const lamp = (F, u, v, h, tall = FLOOR - 0.12) => A.pendant(F.K, ...F.point(u, h, v), tall, true);
function litter(F, u0, v0, u1, v1, h, n) { const [x0, z0, x1, z1] = span(F.s, u0, v0, u1, v1); A.litter(F.K, x0, z0, x1, z1, F.s.y + h, n); }

// ---------- a school: three floors of rooms off a long corridor, two stair wells, a gym and the roof ----------
function school(K, s0_, r) {
  const [cx, cz] = out(s0_, 9, 0), F = frame(K, { ...s0_, x: cx, z: cz }, s0_), G = graph(), { box } = F;
  const BRICK = 0xa4553c, CREAM = 0xecd9ab, TILE = 0xb0a58c, W = 22, D = 9.8, C = 1.6, top = 3 * FLOOR;
  const ex = (along, c, a, b, h, opens, t = 0.25, hh = FLOOR) => wall(F, G, r, along, c, a, b, h, h + hh, opens, BRICK, S.brick, t);
  const inn = (along, c, a, b, h, opens) => wall(F, G, r, along, c, a, b, h, h + FLOOR, opens, CREAM, S.plaster, 0.2);
  const panes = (a, b, gap = 2.9) => { const n = Math.floor((b - a) / gap); return Array.from({ length: n }, (_, k) => [a + (k + 0.5) * (b - a) / n, 1.2, 'win']); };
  box(-W - 0.15, -1.2, -D - 0.15, W + 0.15, 0, D + 0.15, 0x8f897d);
  box(-W, 0, -D, W, 0.012, D, TILE, false, S.planks);
  const FRONT = [-W, -13, -4, 4, 13, W], BACK = [-W, -17.4, -8.7, 0, 8.7, 17.4, W];
  for (let f = 0; f < 3; f++) {
    const h = f * FLOOR, front = [], back = [];
    for (let k = 0; k < 5; k++) {
      const a = FRONT[k], b = FRONT[k + 1], lobby = !f && k === 2;
      if (lobby) { front.push([0, 5, 'gap']); G.room(a, -D, b, -C, h); } else { front.push([a + 1.3, 1.3, 'door', -1]); G.room(a, -D, b, -C, h); }
      ex('u', -D + 0.12, a, b, h, lobby ? [[-1.4, 1.3, 'door'], [1.4, 1.3, 'door'], [-3.2, 1, 'win'], [3.2, 1, 'win']] : panes(a, b));
      if (k) inn('v', a, -D + 0.25, -C, h, []);
    }
    for (let k = 0; k < 6; k++) {
      const a = BACK[k], b = BACK[k + 1], well = k === 0 || k === 5;
      back.push(well ? [(a + b) / 2, 2.4, 'gap'] : [a + 1.3, 1.3, 'door', 1]);
      if (!well) G.room(a, C, b, D, h);
      ex('u', D - 0.12, a, b, h, well ? [[(a + b) / 2, 1.2, 'win']] : panes(a, b));
      if (k) inn('v', a, C, D - 0.25, h, []);
    }
    inn('u', -C, -W + 0.25, W - 0.25, h, front); inn('u', C, -W + 0.25, W - 0.25, h, back);
    G.room(-W, -C, W, C, h);
    for (const u of [-W + 0.12, W - 0.12]) ex('v', u, -D, D, h, [[-6.4, 1.2, 'win'], f ? [0, 1.2, 'win'] : [0, 1.3, 'door', u < 0 ? 1 : -1], [6.4, 1.2, 'win']]);
    for (const [u, c] of [[-10, 0x2f4f3a], [8.6, 0x7a4a2a]]) if (F.rich) { box(u, h + 1.1, -C + 0.1, u + 1.8, h + 2.1, -C + 0.14, c, false, S.plain); for (let k = 0; k < 4; k++) box(u + 0.15 + k * 0.42, h + 1.3 + (k % 2) * 0.25, -C + 0.14, u + 0.45 + k * 0.42, h + 1.7 + (k % 2) * 0.25, -C + 0.15, 0xe8e2cc, false, S.plain); } // notice boards
    // lockers down the corridor, clear of the doors
    for (let k = 1; k < 5; k++) { lockers(F, BACK[k] + 2.4, BACK[k] + 6, C - 0.55, C - 0.1, h); }
    for (const a of [-13, 4]) lockers(F, a + 2.6, a + 6.2, -C + 0.1, -C + 0.55, h, 2);
    for (let u = -18; u <= 18; u += 7.2) lamp(F, u, 0, h);
    litter(F, -W + 1, -C + 0.7, W - 1, C - 0.7, h, 40);
  }
  // the rooms: the corner ones are the library and the staff room, the rest teach
  const classroom = (a, b, side, h) => { // side -1: in front of the corridor, +1: behind it
    const v0 = side < 0 ? -D + 0.3 : C + 0.2;
    box(b - 0.14, h + 0.9, v0 + 1.6, b - 0.1, h + 2.2, v0 + 6, 0x24423a, false, S.plain); // the board
    box(b - 0.18, h + 0.85, v0 + 1.6, b - 0.1, h + 0.9, v0 + 6, TRIM, false, S.planks);
    A.desk(stand(F, b - 1.75, v0 + 3.8, h, 3), 1.4, 0.7, 0.8); seat(F, b - 0.6, v0 + 3.8, h, 1);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const u = a + 2.6 + i * 1.5, v = v0 + 1.3 + j * 2.4; A.desk(stand(F, u + 0.3, v, h, 1), 0.9, 0.6, 0.72); seat(F, u - 0.55, v, h); }
    for (let row = 0; F.rich && row < 5; row++) for (let at = v0 + 1.9, k = 0; at < v0 + 4.6 + (row * 7 % 3) * 0.3; k++) { // chalk, a line of words at a time
      const long = 0.07 + ((row * 13 + k * 7 + h) % 5) * 0.045;
      box(b - 0.147, h + 1.98 - row * 0.19, at, b - 0.14, h + 2.01 - row * 0.19, at + long, 0xc4ccc4, false, S.plain); at += long + 0.07;
    }
    A.clock(stand(F, b - 0.1, v0 + 6.6, h, 1), 0, 2.45);
    A.picture(stand(F, b - 0.1, v0 + 7.4, h, 1), 0, 1.55, 0.8, 0.6);
    for (const u of [a + 3, b - 3]) lamp(F, u, v0 + 3.8, h);
    litter(F, a + 0.5, v0 + 0.3, b - 0.5, v0 + 8, h, 16);
  };
  const library = (a, h) => {
    for (let k = 0; k < 3; k++) shelves(F, a + 2.4 + k * 2.2, -D + 1.4, a + 2.9 + k * 2.2, -4.2, h);
    A.table(stand(F, a + 5, -2.4, h, 0), 2.2, 0.8, 0.75, 45); seat(F, a + 4.4, -3.4, h, 2); seat(F, a + 5.6, -3.4, h, 2);
    for (const u of [a + 2.6, a + 6.6]) lamp(F, u, -5.5, h); litter(F, a + 0.5, -D + 0.6, a + 8.4, -C - 0.4, h, 24);
  };
  const staff = (a, h) => {
    for (const [u, v] of [[3, -6.5], [6, -6.5], [4.5, -4]]) { desk(F, a + u, v, h, 1.6, 0.9); seat(F, a + u, v - 0.8, h, 2); }
    shelves(F, a + 8.3, -8.5, a + 8.8, -4.5, h, 1);
    A.counter(stand(F, a + 0.3, -8.3, h, 3), 1.6); A.sofa(stand(F, a + 0.3, -3.4, h, 3), 1.7);
    A.rug(stand(F, a + 4.5, -5.8, h, 2), 3, 1.4); A.clock(stand(F, a + 4, -D + 0.25, h, 2), 0, 2.55);
    lamp(F, a + 4.5, -5.5, h); litter(F, a + 0.5, -D + 0.6, a + 8.4, -C - 0.4, h, 14);
  };
  for (let f = 0; f < 3; f++) {
    const h = f * FLOOR;
    for (let k = 1; k < 5; k++) classroom(BACK[k], BACK[k + 1], 1, h);
    classroom(-13, -4, -1, h); classroom(4, 13, -1, h);
    if (f === 0) { library(-W, h); staff(13, h); A.counter(stand(F, 2.6, -4.15, h, 0), 1.8); lamp(F, 0, -5, h); A.bench(stand(F, -3.7, -6, h, 3), 2.4); A.picture(stand(F, 3.9, -6, h, 1), 0, 1.6, 1.4, 0.9); }
    else { if (f === 1) staff(-W, h); else library(-W, h); classroom(13, W, -1, h); classroom(-4, 4.6, -1, h); }
  }
  // stairs, the floors, and the roof the right hand well comes out on
  stairs(F, G, -W + 0.25, -17.5, C + 0.1, D - 0.25, 2);
  stairs(F, G, 17.5, W - 0.25, C + 0.1, D - 0.25, 3);
  for (let f = 1; f <= 3; f++) {
    const h = f * FLOOR, col = f === 3 ? 0x6f6c66 : TILE, sf = f === 3 ? S.concrete : S.planks;
    slab(F, -W, -D, W, C + 0.1, h, col, sf);
    slab(F, -17.5, C + 0.1, 17.5, D, h, col, sf);
    if (f === 3) slab(F, -W, C + 0.1, -17.5, D, h, col, sf);
  }
  G.room(-W, -D, W, C, top); G.room(-W, C, 17.3, D, top); G.link([0, top, C - 0.5], [0, top, C + 0.5]);
  wall(F, G, r, 'u', C + 0.1, 17.4, W, top, top + 2.6, [[(17.5 + W - 0.25) / 2, 1.4, 'door', -1]], BRICK, S.brick, 0.2);
  for (const [al, c, a, b] of [['v', 17.4, C + 0.2, D], ['v', W - 0.12, C + 0.2, D], ['u', D - 0.12, 17.5, W - 0.25]]) wall(F, G, r, al, c, a, b, top, top + 2.6, [], BRICK, S.brick, 0.2);
  box(17.2, top + 2.6, C - 0.1, W + 0.1, top + 2.8, D + 0.1, 0x55534e);
  const low = (u0, v0, u1, v1) => { box(u0, top, v0, u1, top + 1, v1, BRICK, true, S.brick); box(u0 - 0.05, top + 1, v0 - 0.05, u1 + 0.05, top + 1.08, v1 + 0.05, TRIM, false, S.concrete); };
  low(-W, -D, W, -D + 0.25); low(-W, D - 0.25, 17.4, D); low(W - 0.25, -D, W, C); low(-W, -D, -W + 0.25, -3.8); low(-W, -2.6, -W + 0.25, D);
  F.ladder(-W - 0.08, -3.2, -1, 0, -0.3, [[top, -W + 0.85, -3.2]]);
  for (const [u, v] of [[-12, -3], [2, 3], [9, -4]]) { box(u, top, v, u + 2.4, top + 0.9, v + 1.6, 0x8d9294, true, S.metal); box(u + 0.3, top + 0.9, v + 0.3, u + 1.3, top + 1.05, v + 1.3, IRON, false, S.metal); }
  box(-19, top, 4, -16.5, top + 1.8, 6.5, 0x7d868a, true, S.metal); // the water tank
  // the way in: steps, a porch roof on posts, flag, benches and the name board
  box(-3.2, 2.7, -D - 2.4, 3.2, 2.9, -D, 0x6f6c66);
  for (const u of [-3, 2.8]) box(u, -0.3, -D - 2.3, u + 0.2, 2.7, -D - 2.1, TRIM, true, S.concrete);
  box(-2.4, 3.1, -D - 0.06, 2.4, 3.7, -D + 0.02, 0x2f3f5c, false, S.plain);
  box(8, -0.3, -16, 8.14, 7, -15.86, 0x9a9c9e, true, S.metal); box(8.14, 5.7, -15.95, 9.6, 6.8, -15.91, 0x3f6a8a, false, S.plain);
  for (const u of [-14, -9, 13]) { box(u, -0.3, -14, u + 1.8, 0.2, -13.5, WOOD, true, S.planks); box(u, 0.2, -13.6, u + 1.8, 0.75, -13.5, WOOD, true, S.planks); }
  gym(F, G, r);
  // round the outside, so that someone coming from anywhere finds a door
  const o = -0.3;
  G.room(-46, -20, 28, -D, o); G.room(-46, D, 28, 20, o); G.room(-46, -D, -40.1, D, o); G.room(-24.9, -D, -W - 0.1, D, o); G.room(W + 0.1, -D, 28, D, o);
  for (const u of [-43, -23.6, 25]) for (const k of [-1, 1]) G.link([u, o, k * (D + 1.5)], [u, o, k * (D - 1.5)]);
  routed(F, G, 76, 42);
  const spot = (u, v, f, more) => F.spot(u, f * FLOOR, v, more);
  spot(-17, -5.5, 0); spot(18, -5, 0); spot(0, -4, 0); spot(-4.5, 6, 0);
  spot(-8.5, -5.5, 1); spot(4.5, 6, 1); spot(18, -6, 1); spot(-13, 6, 1);
  spot(-17, -5, 2); spot(0, -5, 2); spot(13, 6, 2); spot(-20, -6, 3); spot(10, 4, 3);
}
function gym(F, G, r) {
  const { box } = F, a = -40, b = -25, D = 9.8, H = 6.4, BRICK = 0x96614a;
  box(a - 0.1, -1.2, -D - 0.1, b + 0.1, 0, D + 0.1, 0x8f897d);
  box(a, 0, -D, b, 0.012, D, 0xb58a54, false, S.planks);
  const high = (from, to) => [0, 1, 2, 3].map(k => [from + (k + 0.5) * (to - from) / 4, 1.6, 'high']);
  wall(F, G, r, 'u', -D + 0.12, a, b, 0, H, [[-32.5, 1.4, 'door'], [-37, 1.6, 'high'], [-28, 1.6, 'high']], BRICK, S.brick, 0.25);
  wall(F, G, r, 'u', D - 0.12, a, b, 0, H, high(a, b), BRICK, S.brick, 0.25);
  wall(F, G, r, 'v', a + 0.12, -D + 0.25, D - 0.25, 0, H, high(-D, D), BRICK, S.brick, 0.25);
  wall(F, G, r, 'v', b - 0.12, -D + 0.25, D - 0.25, 0, H, [[0, 1.4, 'door', -1], [-5.5, 1.6, 'high'], [5.5, 1.6, 'high']], BRICK, S.brick, 0.25);
  box(a - 0.15, H, -D - 0.15, b + 0.15, H + 0.25, D + 0.15, 0x6a6e6c, true, S.metal);
  for (let k = 0; k < 3; k++) box(a + 3, 0, 6.6 + k, b - 3, 0.35 * (k + 1), 7.6 + k, 0x8a6a48, true, S.planks); // the benches up the back
  for (const [v, k] of [[-D + 0.3, 1], [D - 0.3 - 3.2, -1]]) { // hoops
    const at = k > 0 ? v : D - 0.4;
    box(-33.4, 2.9, at - 0.03, -31.6, 4, at + 0.03, 0xe8e6dc, false, S.plain);
    box(-32.75, 3.05, Math.min(at, at + k * 0.5), -32.25, 3.09, Math.max(at, at + k * 0.5), 0xd8622a, false, S.metal);
  }
  for (const v of [-6, 0, 5]) box(-37, 0.012, v - 0.04, -28, 0.016, v + 0.04, 0xe8e6dc, false, S.plain);
  for (const u of [-36, -29]) for (const v of [-4.5, 4]) lamp(F, u, v, 0, H);
  if (F.rich) for (const [at, k] of [[-D + 0.8, 1], [D - 0.9, -1]]) for (let j = 0; j <= 4; j++) { // the nets
    const a = j / 4 * Math.PI * 2; F.strut([-32.5 + Math.cos(a) * 0.25, 3.06, at + Math.sin(a) * 0.25 * k], [-32.5 + Math.cos(a + 0.8) * 0.15, 2.62, at + Math.sin(a + 0.8) * 0.15 * k], 0.006, 0xd8d8d0);
  }
  litter(F, a + 2.5, -D + 0.6, b - 0.6, 6, 0, 18);
  A.bench(stand(F, b - 0.3, -3.2, 0, 1), 2.2); A.bench(stand(F, b - 0.3, 3.2, 0, 1), 2.2);
  // a gallery along the far wall, up a ladder
  const g = 3.6;
  box(a + 0.25, g - 0.12, -D + 0.25, a + 1.9, g, 6, IRON, true, S.metal);
  rail(F, a + 1.87, -D + 0.3, a + 1.87, -5.6, g); rail(F, a + 1.87, -4.4, a + 1.87, 6, g); rail(F, a + 0.3, 5.97, a + 1.87, 5.97, g);
  F.ladder(a + 1.92, -5, 1, 0, 0, [[g, a + 1.0, -5]]);
  G.room(a, -D, b, D, 0);
  F.spot(-29, 0, 2); F.spot(-35, 0, -4); F.spot(a + 1, g, 1, { high: true });
}

// ---------- a prison: a walled yard with four watch towers, and three tiers of cells round an open hall ----------
function prison(K, s, r) {
  const F = frame(K, s), G = graph(), { box } = F, o = -0.3, CON = 0xbdbab0, BLOCK = 0xd4ccb4, FLOORS = 3, top = FLOORS * FLOOR, W = 19, D = 9.5, CELL = 2.6;
  const ex = (along, c, a, b, h, opens) => wall(F, G, r, along, c, a, b, h, h + FLOOR, opens, CON, S.concrete, 0.3);
  const inn = (along, c, a, b, h, opens) => wall(F, G, r, along, c, a, b, h, h + FLOOR, opens, BLOCK, S.plaster, 0.2);
  box(-W - 0.15, -1.2, -D - 0.15, W + 0.15, 0, D + 0.15, 0x8f897d);
  box(-W, 0, -D, W, 0.012, D, 0x77736a, false);
  for (let f = 0; f < FLOORS; f++) {
    const h = f * FLOOR;
    // the hall on the ground, galleries above it, and a bridge across
    if (!f) G.room(-13, -6, 13, 6, h);
    else {
      for (const k of [-1, 1]) {
        G.room(-13, Math.min(4.4 * k, 6 * k), 13, Math.max(4.4 * k, 6 * k), h);
        slab(F, -13, Math.min(4.4 * k, 9.5 * k), 13, Math.max(4.4 * k, 9.5 * k), h);
        rail(F, -13, 4.43 * k, -0.9, 4.43 * k, h); rail(F, 0.9, 4.43 * k, 13, 4.43 * k, h);
      }
      slab(F, -0.9, -4.4, 0.9, 4.4, h, 0x5f6366, S.metal);
      for (const u of [-0.87, 0.87]) rail(F, u, -4.4, u, 4.4, h);
      G.room(-0.9, -4.4, 0.9, 4.4, h);
      G.link([0, h, -3.9], [0, h, -5.2]); G.link([0, h, 3.9], [0, h, 5.2]);
    }
    for (const k of [-1, 1]) { // ten cells a side: bars and a barred door in front, a bunk, a basin, a small high window
      for (let i = 0; i < 10; i++) {
        const u = -13 + i * CELL, a = u + 0.35, b = u + 1.45, front = 6 * k, mid = u + CELL / 2;
        bars(F, 'u', front, u + 0.1, a, h, h + 2.3); bars(F, 'u', front, b, u + CELL - 0.1, h, h + 2.3);
        box(u, h + 2.3, front - 0.08, u + CELL, h + FLOOR - 0.12, front + 0.08, IRON, true, S.metal);
        const [x, y, z] = F.point((a + b) / 2, h, front), leaf = fn => F.piece((a + b) / 2, h, front, 450, fn);
        K.door(x, y, z, leaf(() => bars(F, 'u', front, a, b, h, h + 2.25)), leaf(() => bars(F, 'v', b, Math.min(front + 0.1 * k, front + 1.1 * k), Math.max(front + 0.1 * k, front + 1.1 * k), h, h + 2.25)), r() < 0.45);
        G.room(u, Math.min(front, 9.3 * k), u + CELL, Math.max(front, 9.3 * k), h);
        G.link([(a + b) / 2, h, 5.25 * k], [(a + b) / 2, h, 6.75 * k]);
        ex('u', (D - 0.15) * k, u, u + CELL, h, [[mid, 0.8, 'high']]);
        if (F.rich) for (const e of [-0.2, 0, 0.2]) box(mid + e - 0.012, h + 1.8, (D - 0.1) * k - 0.03, mid + e + 0.012, h + 2.45, (D - 0.1) * k + 0.03, IRON, false, S.metal);
        A.bunk(stand(F, u + CELL - 0.12, 8.15 * k, h, 1));
        A.toilet(stand(F, u + 0.42, 9.18 * k, h, k > 0 ? 0 : 2)); A.basin(stand(F, u + 1.15, 9.18 * k, h, k > 0 ? 0 : 2), false);
        if (i % 3 === 1) litter(F, u + 0.3, Math.min(6.4 * k, 8.4 * k), u + 1.5, Math.max(6.4 * k, 8.4 * k), h, 5);
      }
      for (let i = 1; i < 10; i++) inn('v', -13 + i * CELL, Math.min(6 * k, 9.2 * k), Math.max(6 * k, 9.2 * k), h, []);
    }
    for (const e of [-1, 1]) { // each end: a passage joining the galleries, the stair well, and a room to either side of it
      const at = k => e * k, v = (k, a, b, opens) => wall(F, G, r, 'v', at(k), a, b, h, h + FLOOR, opens, BLOCK, S.plaster, 0.2);
      G.room(Math.min(at(13), at(14.6)), -9.3, Math.max(at(13), at(14.6)), 9.3, h);
      for (const k of f ? [-5.2, 5.2] : [0]) G.link([at(12.2), h, k], [at(13.7), h, k]);
      for (const k of [-1, 1]) {
        inn('v', at(13), Math.min(6 * k, 9.2 * k), Math.max(6 * k, 9.2 * k), h, []);
        inn('u', 4 * k, Math.min(at(14.6), at(18.7)), Math.max(at(14.6), at(18.7)), h, []);
        ex('u', (D - 0.15) * k, Math.min(at(13), at(W)), Math.max(at(13), at(W)), h, f ? [[at(13.8), 0.9, 'high'], [at(16.6), 1.2, 'win']] : [[at(13.8), 1.3, 'door', -k], [at(16.6), 1.2, 'win']]);
        G.room(Math.min(at(14.6), at(18.7)), Math.min(4 * k, 9.2 * k), Math.max(at(14.6), at(18.7)), Math.max(4 * k, 9.2 * k), h);
      }
      v(14.6, -9.3, 9.3, [[-6.7, 1.2, 'door', e], [-2.9, 1.5, 'gap'], [2.9, 1.5, 'gap'], [6.7, 1.2, 'door', e]]);
      ex('v', at(W - 0.15), -9.3, 9.3, h, [[-6.7, 1.2, 'win'], [0, 1, 'high'], [6.7, 1.2, 'win']]);
    }
    // what is in the end rooms: desks and arms lockers one end, washing and stores the other
    desk(F, -17.6, -6.4, h, 1.3, 0.8); seat(F, -17.6, -7.3, h, 2); lockers(F, -18.6, -16, 8.7, 9.2, h);
    A.bed(stand(F, -18.4, 5.3, h, 3), 0.95, 2); A.table(stand(F, -16.4, 7.4, h, 0), 1.2, 0.8, 0.8, 45);
    lockers(F, 16, 18.6, -9.2, -8.7, h, 2); shelves(F, 17.9, 4.4, 18.5, 7, h, 1);
    for (const u of [15.4, 16.3, 17.2]) { A.basin(stand(F, u, 4.1, h, 2)); A.toilet(stand(F, u + 0.3, -4.1, h, 0)); }
    for (const e of [-16.5, 16.5]) { for (const v of [-6.5, 6.5]) { lamp(F, e, v, h); litter(F, e - 1.8, v - 2.3, e + 1.8, v + 2.3, h, 8); } }
    for (const e of [-13.8, 13.8]) lamp(F, e, 0, h);
    for (const u of [-8, 0, 8]) for (const k of [-1, 1]) { lamp(F, u, 5.3 * k, h); litter(F, u - 4, Math.min(4.6 * k, 5.8 * k), u + 4, Math.max(4.6 * k, 5.8 * k), h, 8); }
  }
  for (const [u, v] of [[-8, -1.6], [-3, 1.6], [3, -1.6], [8, 1.6]]) { A.table(stand(F, u, v + 0.45, 0, 0), 2.2, 0.9, 0.78, 60); for (const k of [-0.8, 0.8]) A.bench(stand(F, u, v + k + 0.15, 0, 0), 2.2); } // mess tables
  litter(F, -12, -4, 12, 4, 0, 60);
  stairs(F, G, -18.7, -14.7, -3.9, 3.9, 2);
  stairs(F, G, 14.7, 18.7, -3.9, 3.9, 3);
  for (let f = 1; f <= FLOORS; f++) {
    const h = f * FLOOR, col = f === FLOORS ? 0x6f6c66 : 0x8a8478;
    for (const e of [-1, 1]) {
      const x = (a, b) => [Math.min(e * a, e * b), Math.max(e * a, e * b)], put = (a, b, v0, v1) => slab(F, x(a, b)[0], v0, x(a, b)[1], v1, h, col);
      put(13, 14.7, -D, D); put(14.7, W, -D, -3.9); put(14.7, W, 3.9, D); put(18.7, W, -3.9, 3.9);
      if (f === FLOORS && e < 0) put(14.7, 18.7, -3.9, 3.9);
    }
    if (f === FLOORS) slab(F, -13, -D, 13, D, h, col);
  }
  // the roof: a way out of the east stair, a wall round it, and a ladder up the end
  G.room(-W, -D, 14.6, D, top); G.room(14.6, -D, W, -4, top); G.room(14.6, 4, W, D, top);
  G.link([14, top, -5], [16, top, -5]); G.link([14, top, 5], [16, top, 5]);
  wall(F, G, r, 'v', 14.6, -4, 4, top, top + 2.6, [[-2.9, 1.3, 'door', -1]], CON, S.concrete, 0.2);
  for (const [al, c, a, b] of [['v', 18.75, -4, 4], ['u', -3.95, 14.7, 18.7], ['u', 3.95, 14.7, 18.7]]) wall(F, G, r, al, c, a, b, top, top + 2.6, [], CON, S.concrete, 0.2);
  box(14.4, top + 2.6, -4.1, 19, top + 2.8, 4.1, 0x55534e);
  const low = (u0, v0, u1, v1) => box(u0, top, v0, u1, top + 1, v1, CON);
  low(-W, -D, W, -D + 0.25); low(-W, D - 0.25, W, D); low(-W, -D, -W + 0.25, D); low(W - 0.25, -D, W, 6.1); low(W - 0.25, 7.3, W, D);
  F.ladder(W + 0.08, 6.7, 1, 0, o, [[top, W - 0.85, 6.7]]);
  for (const u of [-10, -2, 6]) box(u, top, -2, u + 2.5, top + 0.8, 0, 0x8d9294, true, S.metal);
  // the wall round it all, wire along the top, a gate in the front
  const Y = 30, Z = 24, tall = 5, run = (u0, v0, u1, v1) => {
    box(u0, -1, v0, u1, tall, v1, CON);
    box(u0 - 0.08, tall, v0 - 0.08, u1 + 0.08, tall + 0.18, v1 + 0.08, 0x77746e, false);
    { const [x0, z0, x1, z1] = span(s, u0, v0, u1, v1); ST.wallPiers(K, x0, z0, x1, z1, s.y, tall); }
    const flat = u1 - u0 > v1 - v0, long = flat ? u1 - u0 : v1 - v0, n = Math.round(long / (F.rich ? 0.7 : 1.4));
    for (let k = 0; k < n; k++) { // the coil of wire
      const at = (j, up) => flat ? [u0 + long * j / n, tall + up, (v0 + v1) / 2 + (up > 0.4 ? 0.15 : -0.15)] : [(u0 + u1) / 2 + (up > 0.4 ? 0.15 : -0.15), tall + up, v0 + long * j / n];
      F.strut(at(k, 0.25), at(k + 0.5, 0.65), 0.022, 0xc4c8cc); F.strut(at(k + 0.5, 0.65), at(k + 1, 0.25), 0.022, 0xc4c8cc);
    }
  };
  run(-Y, -Z, -3, -Z + 0.6); run(3, -Z, Y, -Z + 0.6); run(-Y, Z - 0.6, Y, Z); run(-Y, -Z + 0.6, -Y + 0.6, Z - 0.6); run(Y - 0.6, -Z + 0.6, Y, Z - 0.6);
  for (const e of [-3.5, 3]) box(e, -0.3, -Z - 0.1, e + 0.5, 6, -Z + 0.7, 0x6f6c66);
  box(-3.5, 6, -Z - 0.05, 3.5, 6.5, -Z + 0.65, 0x6f6c66);
  for (const e of [-1, 1]) bars(F, 'v', 2.9 * e, -Z + 0.6, -Z + 3.4, o, 3.2, 0.2); // the gates stand open
  // watch towers in the corners, up a ladder each
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const cu = 27 * a, cv = 21 * b, g = 6, E = 1.8, x = (p, q) => [Math.min(p, q), Math.max(p, q)];
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      box(cu + i * E - 0.15, o, cv + j * E - 0.15, cu + i * E + 0.15, g, cv + j * E + 0.15, 0x6f6c66);
      box(cu + i * E - 0.08, g, cv + j * E - 0.08, cu + i * E + 0.08, g + 2.4, cv + j * E + 0.08, IRON, true, S.metal);
    }
    box(cu - E - 0.15, g - 0.2, cv - E - 0.15, cu + E + 0.15, g, cv + E + 0.15, CON);
    box(cu - E - 0.4, g + 2.4, cv - E - 0.4, cu + E + 0.4, g + 2.65, cv + E + 0.4, 0x55534e);
    const lip = (u0, v0, u1, v1) => box(u0, g, v0, u1, g + 0.95, v1, CON);
    lip(cu - E, cv - E - 0.1, cu + E, cv - E + 0.1); lip(cu - E, cv + E - 0.1, cu + E, cv + E + 0.1);
    lip(...[x(cu + a * E - 0.1, cu + a * E + 0.1)].flatMap(([p, q]) => [p, cv - E, q, cv + E]));
    const inner = cu - a * E;
    lip(inner - 0.1, cv - E, inner + 0.1, cv - 0.6); lip(inner - 0.1, cv + 0.6, inner + 0.1, cv + E);
    F.ladder(inner - a * 0.17, cv, -a, 0, o, [[g, inner + a * 0.85, cv]]);
    F.spot(cu, g, cv, { high: true });
  }
  // the yard
  for (const [u, v] of [[-14, -17], [13, -15]]) { box(u, o, v, u + 2.4, 0.2, v + 0.5, WOOD, true, S.planks); box(u, o, v + 1.6, u + 2.4, 0.2, v + 2.1, WOOD, true, S.planks); box(u, o, v + 0.7, u + 2.4, 0.5, v + 1.4, WOOD, true, S.planks); }
  for (const v of [-19, 19]) { box(-0.1, o, v - 0.1, 0.1, 3.2, v + 0.1, IRON, true, S.metal); box(-0.9, 2.6, v - 0.04, 0.9, 3.7, v + 0.04, 0xe8e6dc, false, S.plain); }
  for (const [u, v] of [[-22, -4], [22, 3], [-10, 15], [11, 16]]) box(u - 1.2, o, v - 0.5, u + 1.2, 0.85, v + 0.5, 0x8a8a84);
  G.room(-29.4, -23.4, 29.4, -10, o); G.room(-29.4, 10, 29.4, 23.4, o); G.room(-29.4, -10, -19.4, 10, o); G.room(19.4, -10, 29.4, 10, o);
  for (const u of [-24, 24]) for (const k of [-1, 1]) G.link([u, o, 11.5 * k], [u, o, 8.5 * k]);
  G.room(-38, -31, 38, -24.6, o); G.room(-38, 24.6, 38, 31, o); G.room(-38, -24.6, -30.6, 24.6, o); G.room(30.6, -24.6, 38, 24.6, o);
  for (const u of [-34, 34]) for (const k of [-1, 1]) G.link([u, o, 26 * k], [u, o, 23 * k]);
  G.link([0, o, -22.6], [0, o, -25.6]);
  routed(F, G, 78, 64);
  const spot = (u, v, f, more) => F.spot(u, f * FLOOR, v, more);
  spot(-6, 0, 0); spot(6, 0, 0); spot(-16.5, -4.8, 0); spot(16.5, 5, 0); spot(-10.4, 7.6, 0); spot(5.2, -7.6, 0);
  spot(-16.5, 6, 1); spot(7.8, 7.6, 1); spot(-7.8, -7.6, 1); spot(0, 0, 1);
  spot(-16.5, -6, 2); spot(16.5, -6, 2); spot(2.6, 7.6, 2); spot(-9, 2, 3); spot(10, -2, 3);
}

// ---------- a radio tower: a square mast of steel, four decks, a ladder up its front ----------
const SECTION = 9, DECKS = 4;
function radioTower(K, s) {
  const F = frame(K, s), { box, strut, rich } = F, top = SECTION * DECKS, RED = 0xb0382a, WHITE = 0xdedbd2, STEEL = 0x6c7072, L = 1.4, E = 2.4;
  box(-3.2, -1.2, -3.4, 3.2, 0, 3.2, 0x8d897f);
  const corners = [[-L, -L], [L, -L], [L, L], [-L, L]];
  for (let h = 0, k = 0; h < top; h += 3, k++) {
    const paint = k % 2 ? WHITE : RED;
    for (const [u, v] of corners) box(u - 0.11, h, v - 0.11, u + 0.11, h + 3, v + 0.11, paint, true, S.metal);
    for (let c = 0; c < 4; c++) {
      const [a, b] = [corners[c], corners[(c + 1) % 4]];
      strut([a[0], h + 3, a[1]], [b[0], h + 3, b[1]], 0.045, paint);
      strut([a[0], h, a[1]], [b[0], h + 3, b[1]], 0.028, STEEL);
      if (rich) strut([b[0], h, b[1]], [a[0], h + 3, a[1]], 0.028, STEEL);
    }
  }
  for (let n = 1; n <= DECKS; n++) {
    const h = n * SECTION;
    box(-E, h - 0.12, -E, E, h, E, 0x595d5f, true, S.metal);
    for (const c of corners) strut([c[0], h - 1.5, c[1]], [c[0] * E / L, h - 0.12, c[1] * E / L], 0.05, STEEL); // braces under the deck
    // rails on every side, with a way through at the ladder
    for (const [u0, v0, u1, v1] of [[-E, -E, -0.6, -E], [0.6, -E, E, -E], [-E, E, E, E], [-E, -E, -E, E], [E, -E, E, E]]) {
      for (const r of [0.55, 1.05]) box(u0 - 0.03, h + r - 0.05, v0 - 0.03, u1 + 0.03, h + r, v1 + 0.03, STEEL, true, S.metal);
      const long = Math.max(u1 - u0, v1 - v0), m = Math.ceil(long / 1.2);
      for (let k = 0; k <= m; k++) { const u = u0 + (u1 - u0) * k / m, v = v0 + (v1 - v0) * k / m; box(u - 0.035, h, v - 0.035, u + 0.035, h + 1.05, v + 0.035, STEEL, true, S.metal); }
    }
    // steel plate to lie behind: the back, and on the top deck half of each side
    box(-E, h, E - 0.05, E, h + 0.55, E, 0x7d8466, true, S.metal);
    if (n === DECKS) for (const u of [-E, E - 0.05]) box(u, h, 0, u + 0.05, h + 0.55, E, 0x7d8466, true, S.metal);
  }
  F.ladder(0, -E - 0.02, 0, -1, 0, Array.from({ length: DECKS }, (_, n) => [(n + 1) * SECTION, 0, -1.6]));
  // the mast above, with its aerials, dishes and lamp
  box(-0.09, top, -0.09, 0.09, top + 9, 0.09, RED, false, S.metal);
  for (const c of corners) strut([c[0], top + 2.6, c[1]], [0, top + 7, 0], 0.03, STEEL);
  for (const c of corners) box(c[0] - 0.11, top, c[1] - 0.11, c[0] + 0.11, top + 2.6, c[1] + 0.11, WHITE, true, S.metal);
  for (const [u, v] of [[-0.5, 0], [0.38, 0], [0, -0.5], [0, 0.38]]) box(u, top + 5.5, v, u + 0.12, top + 7.4, v + 0.12, WHITE, false, S.plain);
  box(-0.12, top + 9, -0.12, 0.12, top + 9.28, 0.12, 0xff3020, false, S.glass);
  for (const [h, side] of [[top - 4, 1], [top - 13, -1]]) { // dishes on the flanks
    const u = side * (L + 0.3);
    for (const [a, b] of [[0.55, 0.3], [0.4, 0.55], [0.3, 0.62]]) box(u - 0.06, h - b, -a, u + 0.06, h + b, a, WHITE, false, S.metal);
    strut([side * L, h, 0], [u, h, 0], 0.05, STEEL);
  }
  // the shed for the works, at the foot
  box(1.9, 0, 1.6, 3.1, 1.3, 3, 0x56625a, true, S.metal); box(1.85, 1.3, 1.55, 3.15, 1.38, 3.05, 0x3a3f3c, true, S.metal);
  ST.mastTrim(K, box, (u, v) => out(s, u, v), s.y, top, s.turn);
  F.spot(0, top, 0.6, { gun: 'sniper', high: true });
  F.spot(0, SECTION * 2, 0.6, { high: true });
}

const BUILD = { prison, school, tower: radioTower };
export const buildSite = (K, s, r) => BUILD[s.kind](K, s, r);

// The landmarks away from the towns: radio towers, and where each one stands.
import { S } from './look.js';
import { out, into, span } from './places.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// w, d: the ground each one needs, along its front and back from it
const KINDS = [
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
function frame(K, s) {
  const box = (u0, h0, v0, u1, h1, v1, color, blocks = true, surf = S.concrete) => { const [x0, z0, x1, z1] = span(s, u0, v0, u1, v1); K.block(x0, s.y + h0, z0, x1, s.y + h1, z1, color, blocks, surf); };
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
  return { s, K, box, at, point, piece, strut, spot, ladder, rich: K.rich };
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
  F.spot(0, top, 0.6, { gun: 'sniper', high: true });
  F.spot(0, SECTION * 2, 0.6, { high: true });
}

const BUILD = { tower: radioTower };
export const buildSite = (K, s) => BUILD[s.kind](K, s);

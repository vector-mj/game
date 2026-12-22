// What stands and lies in the buildings. Solid parts stop feet, eyes and bullets and are seen from any distance;
// fine parts are only looks, and are made when you come near.
import { S } from './look.js';

const WOOD = 0x8d6a44, DARKWOOD = 0x5e4129, PALE = 0xb89a6e, IRON = 0x44484c, STEEL = 0xaab0b4, CHINA = 0xdcded6,
  LINEN = 0xd9d5c6, PAINTED = 0xcfc9b4, RUST = 0x7a4630, PAPER = 0xe4dfcc, BRASS = 0xb59a54;
const CLOTHS = [0x7a3430, 0x35526e, 0x55683c, 0x7d6540, 0x5b4a68, 0x8a8f88], SPINES = [0x8a3a30, 0x2f5a7a, 0x4b6a38, 0xa88a3a, 0x5a3d5e, 0xcfc4a4, 0x3a3f44, 0x9a5a34];
// a number from a place, the same every time
const at = (a, b, k = 0) => { const s = Math.sin(a * 12.9898 + b * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
const pick = (list, q) => list[Math.floor(q * list.length) % list.length];
const turned = (b, u, v) => b.turn === 0 ? [b.x + u, b.z + v] : b.turn === 1 ? [b.x + v, b.z - u] : b.turn === 2 ? [b.x - u, b.z - v] : [b.x - v, b.z + u];

// A place to build at, in a building's frame b, on the floor y. The prop's own x runs along its back, z out from it.
// face: its back is towards 0 +v, 1 +u, 2 -v, 3 -u
export function stand(K, b, y, u, v, face = 0) {
  const map = (x, z) => turned(b, ...(face === 0 ? [u + x, v - z] : face === 1 ? [u - z, v - x] : face === 2 ? [u - x, v + z] : [u + z, v + x]));
  const span = (x0, z0, x1, z1) => { const p = map(x0, z0), q = map(x1, z1); return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]; };
  const [hx, hz] = map(0, 0);
  const T = {
    rich: K.rich, q: k => at(hx + y, hz, k),
    hard(x0, y0, z0, x1, y1, z1, color, surf = S.grain, mat) { const [a, c, d, e] = span(x0, z0, x1, z1); K.hard(a, y + y0, c, d, y + y1, e, color, surf, mat); },
    soft(x0, y0, z0, x1, y1, z1, color, surf = S.plain) { const [a, c, d, e] = span(x0, z0, x1, z1); K.soft(a, y + y0, c, d, y + y1, e, color, surf); },
    // turned on a lathe about an upright: rings of [radius, height]
    turn(x, y0, z, rings, color, surf = S.glaze, sides = 14) { const [a, c] = map(x, z); K.turn(a, y + y0, c, rings, color, surf, K.rich ? sides : 7); },
    piece(x, z, hp, fn) { K.piece(...map(x, z), y, hp, fn); },
  };
  return T;
}

// ---------- small things ----------
const mug = (T, x, y, z, c) => { T.turn(x, y, z, [[0.035, 0], [0.04, 0.09], [0.033, 0.09], [0.03, 0.012]], c, S.glaze, 10); T.soft(x + 0.038, y + 0.025, z - 0.008, x + 0.065, y + 0.07, z + 0.008, c, S.glaze); };
const plate = (T, x, y, z) => T.turn(x, y, z, [[0.001, 0.006], [0.085, 0.008], [0.12, 0.024]], CHINA);
const bottle = (T, x, y, z, c) => T.turn(x, y, z, [[0.035, 0], [0.038, 0.15], [0.014, 0.2], [0.014, 0.26], [0.001, 0.262]], c, S.glaze, 9);
const sheet = (T, x, y, z, c = PAPER, w = 0.11, d = 0.15) => T.soft(x - w, y, z - d, x + w, y + 0.004, z + d, c);
const book = (T, x, y, z, c) => { T.soft(x - 0.09, y, z - 0.12, x + 0.09, y + 0.035, z + 0.12, c, S.cloth); T.soft(x - 0.085, y + 0.006, z - 0.115, x + 0.094, y + 0.029, z + 0.115, PAPER); };
const knob = (T, x, y, z, c = BRASS) => T.soft(x - 0.018, y - 0.018, z, x + 0.018, y + 0.018, z + 0.035, c, S.enamel);
const pull = (T, x, y, z, c = STEEL) => { for (const s of [-0.06, 0.06]) T.soft(x + s - 0.008, y - 0.008, z, x + s + 0.008, y + 0.008, z + 0.028, c, S.enamel); T.soft(x - 0.085, y - 0.011, z + 0.022, x + 0.085, y + 0.011, z + 0.038, c, S.enamel); };
// a raised panel with a lip, on the front at depth z
const panel = (T, x0, y0, x1, y1, z, c, surf = S.grain) => {
  T.soft(x0, y0, z, x1, y1, z + 0.012, c, surf);
  if (T.rich && x1 - x0 > 0.14 && y1 - y0 > 0.14) T.soft(x0 + 0.045, y0 + 0.045, z + 0.012, x1 - 0.045, y1 - 0.045, z + 0.02, c, surf);
};
const legs = (T, w, z0, z1, h, t = 0.06, c = DARKWOOD, surf = S.grain) => { for (const x of [-w / 2, w / 2 - t]) for (const z of [z0, z1 - t]) T.hard(x, 0, z, x + t, h, z + t, c, surf); };

// ---------- furniture. Each stands with its back at z = 0, its middle at x = 0 ----------
export function table(T, w = 1.5, d = 0.8, h = 0.8, hp = 70) {
  T.piece(0, d / 2, hp, () => {
    T.hard(-w / 2, h - 0.05, 0, w / 2, h, d, WOOD);
    legs(T, w - 0.1, 0.05, d - 0.05, h - 0.05, 0.07);
    for (const z of [0.08, d - 0.1]) T.soft(-w / 2 + 0.11, h - 0.13, z, w / 2 - 0.11, h - 0.05, z + 0.02, DARKWOOD, S.grain);
    for (const x of [-w / 2 + 0.08, w / 2 - 0.1]) T.soft(x, h - 0.13, 0.11, x + 0.02, h - 0.05, d - 0.11, DARKWOOD, S.grain);
    for (let k = 1; k < 4; k++) T.soft(-w / 2 + 0.005, h, d * k / 4 - 0.004, w / 2 - 0.005, h + 0.001, d * k / 4 + 0.004, DARKWOOD); // the seams of the boards
    if (!T.rich) return;
    const s = T.q(1) < 0.5 ? -1 : 1;
    plate(T, s * w * 0.25, h, d * 0.35); mug(T, s * w * 0.25 + 0.2, h, d * 0.55, pick(CLOTHS, T.q(2)));
    if (T.q(3) < 0.7) bottle(T, -s * w * 0.28, h, d * 0.4, 0x3a5a3a);
    if (T.q(4) < 0.6) sheet(T, -s * w * 0.1, h + 0.001, d * 0.62);
  });
}
// a chair; its back is at z = 0, you sit facing +z
export function chair(T, x = 0, z = 0, paint = WOOD, surf = S.grain, hp = 25) {
  T.piece(x, z + 0.21, hp, () => {
    T.hard(x - 0.21, 0.42, z, x + 0.21, 0.47, z + 0.42, paint, surf);
    T.hard(x - 0.2, 0.68, z, x + 0.2, 0.9, z + 0.035, paint, surf);
    for (const a of [-0.2, 0.16]) { T.hard(x + a, 0.47, z, x + a + 0.04, 0.9, z + 0.04, paint, surf); T.hard(x + a, 0, z, x + a + 0.04, 0.42, z + 0.04, paint, surf); T.hard(x + a, 0, z + 0.37, x + a + 0.04, 0.42, z + 0.41, paint, surf); }
    if (!T.rich) return;
    for (const a of [-0.09, 0.0, 0.09]) T.soft(x + a - 0.012, 0.47, z + 0.008, x + a + 0.012, 0.68, z + 0.028, paint, surf);
    for (const a of [-0.19, 0.17]) T.soft(x + a, 0.16, z + 0.04, x + a + 0.02, 0.19, z + 0.37, paint, surf);
    T.soft(x - 0.19, 0.47, z + 0.05, x + 0.19, 0.485, z + 0.4, pick(CLOTHS, T.q(5)), S.cloth);
  });
}
export function bed(T, w = 1.1, len = 2, cloth, hp = 60) {
  cloth ??= pick(CLOTHS, T.q(6));
  T.piece(0, len / 2, hp, () => {
    T.hard(-w / 2, 0.16, 0.05, w / 2, 0.34, len - 0.05, DARKWOOD);
    for (const x of [-w / 2, w / 2 - 0.08]) { T.hard(x, 0, 0, x + 0.08, 0.95, 0.08, DARKWOOD); T.hard(x, 0, len - 0.08, x + 0.08, 0.55, len, DARKWOOD); }
    T.hard(-w / 2 + 0.08, 0.5, 0.015, w / 2 - 0.08, 0.86, 0.055, WOOD); T.hard(-w / 2 + 0.08, 0.3, len - 0.06, w / 2 - 0.08, 0.5, len - 0.02, WOOD);
    T.hard(-w / 2 + 0.04, 0.34, 0.08, w / 2 - 0.04, 0.52, len - 0.08, LINEN, S.cloth);
    T.hard(-w / 2 + 0.02, 0.4, len * 0.36, w / 2 - 0.02, 0.55, len - 0.075, cloth, S.cloth); // the blanket
    T.soft(-w / 2 + 0.02, 0.55, len * 0.36, w / 2 - 0.02, 0.575, len * 0.36 + 0.2, LINEN, S.cloth); // turned down
    T.soft(-w / 2 + 0.13, 0.52, 0.13, w / 2 - 0.13, 0.62, 0.48, 0xebe7da, S.cloth); T.soft(-w / 2 + 0.18, 0.62, 0.17, w / 2 - 0.18, 0.645, 0.44, 0xebe7da, S.cloth);
    for (const x of [-w / 2 + 0.008, w / 2 - 0.028]) T.soft(x, 0.22, len * 0.4 + T.q(7) * 0.2, x + 0.02, 0.42, len * 0.8, cloth, S.cloth); // hanging over the side
  });
}
// a cupboard or chest: doors on a tall one, drawers on a low one
export function cabinet(T, w = 1.6, h = 1.1, d = 0.5, paint = 0x7a5636, hp = 70) {
  T.piece(0, d / 2, hp, () => {
    T.hard(-w / 2 + 0.02, 0, 0, w / 2 - 0.02, 0.08, d - 0.05, DARKWOOD);
    T.hard(-w / 2, 0.08, 0, w / 2, h - 0.04, d - 0.02, paint);
    T.hard(-w / 2 - 0.02, h - 0.04, 0, w / 2 + 0.02, h, d, DARKWOOD);
    const n = Math.max(1, Math.round(w / 0.55)), cw = w / n;
    for (let k = 0; k < n; k++) {
      const x0 = -w / 2 + k * cw + 0.025, x1 = x0 + cw - 0.05;
      if (h < 1.3) for (const [y0, y1] of [[0.12, 0.42], [0.45, 0.72], [0.75, h - 0.08]]) { panel(T, x0, y0, x1, y1, d - 0.02, paint); pull(T, (x0 + x1) / 2, (y0 + y1) / 2, d, BRASS); }
      else { panel(T, x0, 0.13, x1, h - 0.1, d - 0.02, paint); knob(T, k % 2 ? x0 + 0.06 : x1 - 0.06, h * 0.52, d); }
    }
    if (!T.rich || h > 1.3) return;
    T.turn(-w * 0.3, h, d * 0.5, [[0.04, 0], [0.085, 0.08], [0.05, 0.19], [0.03, 0.23], [0.045, 0.26], [0.001, 0.26]], pick(CLOTHS, T.q(8)));
    book(T, w * 0.22, h, d * 0.5, pick(SPINES, T.q(9)));
  });
}
// open shelves with books, or with tins and boxes (stores)
export function shelving(T, w = 1.4, h = 1.8, d = 0.45, stores = false, hp = 90, paint = stores ? IRON : DARKWOOD) {
  const surf = stores ? S.enamel : S.grain, n = Math.max(2, Math.round(h / 0.45)), step = (h - 0.06) / n;
  T.piece(0, d / 2, hp, () => {
    for (const x of [-w / 2, w / 2 - 0.04]) T.hard(x, 0, 0, x + 0.04, h, d, paint, surf);
    T.hard(-w / 2 + 0.04, 0.04, 0, w / 2 - 0.04, h - 0.02, 0.025, paint, surf);
    for (let k = 0; k <= n; k++) T.hard(-w / 2 + 0.04, 0.04 + k * step - 0.015, 0.025, w / 2 - 0.04, 0.04 + k * step + 0.015, d, paint, surf);
    for (let k = 0; k < n; k++) {
      const y = 0.055 + k * step, room = step - 0.03;
      let x = -w / 2 + 0.06;
      // what is on a shelf is solid in a few runs, so it stops what you see it stop
      for (let run = 0; x < w / 2 - 0.3; run++) {
        const q = T.q(k * 7 + run), len = Math.min(w / 2 - 0.06 - x, 0.3 + q * 0.5), c = stores ? pick([0x6a6a52, 0x8d6a44, 0x55606a, RUST], T.q(k + run * 3)) : pick(SPINES, q);
        if (T.q(k * 11 + run * 5) < 0.2) { x += len; continue; } // a gap
        const tall = room * (0.55 + 0.35 * T.q(k * 3 + run));
        T.hard(x, y, 0.05, x + len - 0.03, y + tall, d - 0.07, c, S.cloth);
        if (T.rich) if (stores) {
          T.soft(x + len * 0.25, y + tall * 0.35, d - 0.07, x + len * 0.65, y + tall * 0.75, d - 0.064, PAPER);
          T.soft(x, y + tall, 0.05, x + len - 0.03, y + tall + 0.012, d - 0.07, 0xa89070, S.cloth);
        } else for (let a = x, j = 0; a < x + len - 0.07; j++) {
          const t = 0.028 + T.q(k * 31 + run * 13 + j) * 0.035, hh = tall * (0.9 + 0.25 * T.q(j + k)), sc = pick(SPINES, T.q(j * 3 + run + k));
          T.soft(a + 0.003, y, d - 0.07, a + t, y + hh, d - 0.035, sc, S.cloth);
          T.soft(a + 0.003, y + hh * 0.72, d - 0.035, a + t, y + hh * 0.8, d - 0.032, BRASS);
          a += t;
        }
        x += len;
      }
    }
  });
}
// a school or office desk on two side boards, with a drawer
export function desk(T, w = 0.9, d = 0.6, h = 0.75, hp = 45) {
  T.piece(0, d / 2, hp, () => {
    T.hard(-w / 2, h - 0.045, 0, w / 2, h, d, PALE);
    for (const k of [-1, 1]) { const x = k * (w / 2 - 0.05); T.hard(x - 0.02, 0, 0.05, x + 0.02, h - 0.045, d - 0.05, DARKWOOD); T.soft(x - 0.035, 0, 0.03, x + 0.035, 0.035, d - 0.03, IRON, S.enamel); }
    T.hard(-w / 2 + 0.07, h - 0.4, 0.06, w / 2 - 0.07, h - 0.13, 0.085, DARKWOOD);
    T.soft(-w * 0.3, h - 0.16, 0.09, w * 0.3, h - 0.045, d - 0.04, DARKWOOD, S.grain); panel(T, -w * 0.28, h - 0.15, w * 0.28, h - 0.06, d - 0.04, WOOD); pull(T, 0, h - 0.105, d - 0.022);
    if (!T.rich) return;
    const s = T.q(1) < 0.5 ? -1 : 1;
    if (T.q(2) < 0.75) sheet(T, s * w * 0.18, h, d * 0.55, PAPER, 0.1, 0.13);
    if (T.q(3) < 0.45) book(T, -s * w * 0.22, h, d * 0.42, pick(SPINES, T.q(4)));
    if (T.q(5) < 0.3) mug(T, -s * w * 0.3, h, d * 0.75, pick(CLOTHS, T.q(6)));
    if (T.q(7) < 0.4) T.soft(s * w * 0.18 - 0.01, h + 0.004, d * 0.3, s * w * 0.18 + 0.14, h + 0.016, d * 0.3 + 0.012, 0xc89a30, S.enamel); // a pencil
  });
}
// steel lockers in a row, w wide
export function lockers(T, w, d = 0.45, h = 1.9, paint = 0x5f7480) {
  const n = Math.max(1, Math.round(w / 0.45)), cw = w / n;
  T.hard(-w / 2, 0.08, 0, w / 2, h - 0.03, d - 0.02, paint, S.enamel);
  T.hard(-w / 2 + 0.02, 0, 0, w / 2 - 0.02, 0.08, d - 0.06, 0x2f3a40, S.enamel);
  T.hard(-w / 2, h - 0.03, 0, w / 2, h, d, 0x4a5a64, S.enamel);
  for (let k = 0; k < n; k++) {
    const x0 = -w / 2 + k * cw + 0.018, x1 = x0 + cw - 0.036, z = d - 0.02;
    const c = T.q(k + 3) < 0.15 ? 0x7a6a5a : paint;
    T.soft(x0, 0.11, z, x1, h - 0.06, z + 0.012, c, S.enamel);
    if (!T.rich) continue;
    for (let j = 0; j < 4; j++) for (const top of [h - 0.32, 0.22]) T.soft(x0 + 0.06, top + j * 0.035, z + 0.012, x1 - 0.06, top + j * 0.035 + 0.012, z + 0.016, 0x1e262c);
    T.soft(x1 - 0.07, h * 0.52, z + 0.012, x1 - 0.035, h * 0.6, z + 0.035, STEEL, S.enamel);
    T.soft((x0 + x1) / 2 - 0.045, h * 0.72, z + 0.012, (x0 + x1) / 2 + 0.045, h * 0.76, z + 0.015, PAPER);
  }
}
// a kitchen run: cupboards with a worktop, a sink let in and pans on top
export function counter(T, w = 1.4, hp = 90) {
  T.piece(0, 0.3, hp, () => {
    const paint = pick([PAINTED, 0x8a9a86, 0x9a7a5a, 0xb8bcb4], T.q(1));
    T.hard(-w / 2, 0.1, 0, w / 2, 0.86, 0.56, paint, S.enamel); T.hard(-w / 2 + 0.02, 0, 0, w / 2 - 0.02, 0.1, 0.5, DARKWOOD);
    T.hard(-w / 2, 0.86, 0, w / 2, 0.91, 0.62, 0x6a665e, S.glaze);
    T.hard(-w / 2, 0.91, 0, w / 2, 1.04, 0.025, CHINA, S.glaze); // the splash board
    const n = Math.max(1, Math.round(w / 0.55)), cw = w / n;
    for (let k = 0; k < n; k++) { const x0 = -w / 2 + k * cw + 0.025, x1 = x0 + cw - 0.05; panel(T, x0, 0.14, x1, 0.64, 0.56, paint, S.enamel); pull(T, (x0 + x1) / 2, 0.58, 0.575); panel(T, x0, 0.68, x1, 0.83, 0.56, paint, S.enamel); pull(T, (x0 + x1) / 2, 0.755, 0.575); }
    // the sink: a dark hollow with a rim round it, and the tap
    T.soft(-w * 0.4, 0.911, 0.12, -w * 0.4 + 0.46, 0.914, 0.5, 0x55585a, S.enamel);
    for (const [a, c, e, g] of [[0, 0.1, 0.48, 0.13], [0, 0.49, 0.48, 0.52], [0, 0.13, 0.025, 0.49], [0.455, 0.13, 0.48, 0.49]]) T.soft(-w * 0.4 - 0.01 + a, 0.91, c, -w * 0.4 - 0.01 + e, 0.935, g, STEEL, S.enamel);
    T.turn(-w * 0.4 + 0.23, 0.91, 0.075, [[0.018, 0], [0.018, 0.22], [0.001, 0.22]], STEEL, S.enamel, 8);
    T.soft(-w * 0.4 + 0.215, 1.09, 0.075, -w * 0.4 + 0.245, 1.12, 0.24, STEEL, S.enamel);
    if (!T.rich) return;
    T.turn(w * 0.28, 0.91, 0.3, [[0.11, 0], [0.12, 0.13], [0.108, 0.13], [0.1, 0.02], [0.001, 0.02]], 0x5a5e62, S.enamel); T.soft(w * 0.28 + 0.11, 1.01, 0.29, w * 0.28 + 0.27, 1.03, 0.31, 0x222426);
    bottle(T, w * 0.08, 0.91, 0.12, 0x6a4a2a); bottle(T, w * 0.16, 0.91, 0.14, 0x3a5a3a); plate(T, w * 0.08, 0.91, 0.42);
  });
}
export function stove(T, hp = 110) {
  T.piece(0, 0.3, hp, () => {
    T.hard(-0.3, 0.04, 0, 0.3, 0.88, 0.58, CHINA, S.enamel); T.hard(-0.28, 0, 0.02, 0.28, 0.04, 0.54, IRON, S.enamel);
    T.hard(-0.3, 0.88, 0, 0.3, 0.91, 0.6, 0x26282a, S.enamel); T.hard(-0.3, 0.91, 0, 0.3, 1.05, 0.05, CHINA, S.enamel);
    for (const x of [-0.14, 0.14]) for (const z of [0.2, 0.44]) { T.turn(x, 0.91, z, [[0.095, 0], [0.09, 0.012], [0.04, 0.012], [0.035, 0.004], [0.001, 0.004]], 0x17181a, S.enamel, 12); }
    T.soft(-0.25, 0.2, 0.58, 0.25, 0.62, 0.592, 0x1c2226, S.glaze); pull(T, 0, 0.67, 0.58);
    for (let k = 0; k < 4; k++) knob(T, -0.2 + k * 0.133, 0.79, 0.58, IRON);
    if (T.rich && T.q(2) < 0.7) T.turn(-0.14, 0.922, 0.2, [[0.001, 0], [0.11, 0], [0.125, 0.06], [0.11, 0.06], [0.095, 0.012], [0.001, 0.012]], 0x2c2e30, S.enamel);
  });
}
export function fridge(T, hp = 130) {
  T.piece(0, 0.31, hp, () => {
    const c = pick([CHINA, 0xc4ccc4, 0xd8d0ae], T.q(1));
    T.hard(-0.33, 0.06, 0, 0.33, 1.75, 0.58, c, S.enamel); T.hard(-0.3, 0, 0.02, 0.3, 0.06, 0.55, IRON, S.enamel);
    T.soft(-0.325, 0.09, 0.58, 0.325, 1.14, 0.625, c, S.enamel); T.soft(-0.325, 1.16, 0.58, 0.325, 1.73, 0.625, c, S.enamel);
    for (const [y0, y1] of [[0.72, 1.08], [1.22, 1.52]]) { T.soft(0.24, y0, 0.66, 0.27, y1, 0.685, STEEL, S.enamel); for (const y of [y0, y1 - 0.03]) T.soft(0.245, y, 0.625, 0.265, y + 0.03, 0.66, STEEL, S.enamel); }
    if (!T.rich) return;
    for (let k = 0; k < 3; k++) { const x = -0.22 + T.q(k + 2) * 0.3, y = 1.2 + T.q(k + 5) * 0.4; T.soft(x, y, 0.625, x + 0.09, y + 0.1, 0.629, pick([PAPER, 0xd8c060, 0x9ac0d0], T.q(k))); }
  });
}
export function toilet(T, hp = 80) {
  T.piece(0, 0.35, hp, () => {
    T.hard(-0.2, 0.5, 0, 0.2, 0.86, 0.17, CHINA, S.glaze); T.soft(-0.22, 0.86, 0, 0.22, 0.89, 0.19, CHINA, S.glaze);
    T.hard(-0.1, 0, 0.18, 0.1, 0.24, 0.45, CHINA, S.glaze); T.hard(-0.17, 0.24, 0.17, 0.17, 0.4, 0.55, CHINA, S.glaze);
    T.turn(0, 0, 0.34, [[0.14, 0], [0.11, 0.12], [0.12, 0.22], [0.2, 0.34], [0.215, 0.42], [0.165, 0.43], [0.12, 0.33], [0.001, 0.3]], CHINA);
    T.turn(0, 0.425, 0.34, [[0.225, 0], [0.22, 0.025], [0.16, 0.025], [0.165, 0.005]], 0x3a3c3a, S.glaze);
    T.soft(-0.03, 0.4, 0.04, 0.03, 0.5, 0.2, CHINA, S.glaze); knob(T, -0.14, 0.78, 0.17, STEEL);
  });
}
// a washbasin on its foot, with a mirror over it
export function basin(T, mirror = true, hp = 80) {
  T.piece(0, 0.22, hp, () => {
    T.hard(-0.07, 0, 0.05, 0.07, 0.7, 0.2, CHINA, S.glaze); T.hard(-0.27, 0.7, 0, 0.27, 0.86, 0.42, CHINA, S.glaze);
    for (const [a, c, e, g] of [[-0.29, 0, 0.29, 0.07], [-0.29, 0.39, 0.29, 0.45], [-0.29, 0.07, -0.23, 0.39], [0.23, 0.07, 0.29, 0.39]]) T.soft(a, 0.84, c, e, 0.89, g, CHINA, S.glaze);
    T.soft(-0.22, 0.861, 0.08, 0.22, 0.864, 0.38, 0x9a9e96, S.glaze);
    T.soft(-0.015, 0.89, 0.02, 0.015, 0.99, 0.05, STEEL, S.enamel); T.soft(-0.012, 0.96, 0.05, 0.012, 0.985, 0.15, STEEL, S.enamel);
    for (const x of [-0.1, 0.1]) knob(T, x, 0.92, 0.03, STEEL);
    if (T.rich) { T.turn(0.16, 0.89, 0.04, [[0.028, 0], [0.028, 0.1], [0.012, 0.12], [0.001, 0.13]], 0x5a8a9a); T.turn(0, 0.02, 0.12, [[0.03, 0], [0.03, 0.7]], STEEL, S.enamel, 8); }
  });
  if (!mirror) return;
  T.soft(-0.27, 1.12, 0, 0.27, 1.72, 0.02, IRON, S.enamel); T.soft(-0.24, 1.15, 0.02, 0.24, 1.69, 0.028, 0x8fa6ae, S.glaze);
  T.soft(-0.2, 1.42, 0.028, -0.13, 1.64, 0.029, 0xc4d4d8, S.glaze); T.soft(-0.1, 1.5, 0.028, -0.08, 1.66, 0.029, 0xc4d4d8, S.glaze);
}
export function sofa(T, w = 1.7, hp = 90) {
  const c = pick(CLOTHS, T.q(1));
  T.piece(0, 0.4, hp, () => {
    T.hard(-w / 2, 0.08, 0.02, w / 2, 0.36, 0.8, c, S.cloth);
    T.hard(-w / 2, 0.36, 0, w / 2, 0.85, 0.22, c, S.cloth);
    for (const x of [-w / 2, w / 2 - 0.18]) T.hard(x, 0.36, 0.22, x + 0.18, 0.6, 0.8, c, S.cloth);
    for (const x of [-w / 2 + 0.03, w / 2 - 0.09]) for (const z of [0.06, 0.7]) T.hard(x, 0, z, x + 0.06, 0.08, z + 0.06, DARKWOOD);
    const n = w > 1.3 ? 2 : 1, cw = (w - 0.36) / n;
    for (let k = 0; k < n; k++) { const x = -w / 2 + 0.18 + k * cw; T.soft(x + 0.012, 0.36, 0.24, x + cw - 0.012, 0.47, 0.81, c, S.cloth); T.soft(x + 0.03, 0.47, 0.22, x + cw - 0.03, 0.78, 0.33, c, S.cloth); }
    if (T.rich) T.soft(w / 2 - 0.46, 0.47, 0.34, w / 2 - 0.2, 0.69, 0.44, pick(CLOTHS, T.q(3)), S.cloth);
  });
}
export function nightstand(T, hp = 40) {
  T.piece(0, 0.22, hp, () => {
    T.hard(-0.23, 0.14, 0, 0.23, 0.52, 0.4, WOOD); T.hard(-0.25, 0.52, 0, 0.25, 0.56, 0.43, DARKWOOD);
    for (const x of [-0.22, 0.18]) for (const z of [0.02, 0.34]) T.hard(x, 0, z, x + 0.04, 0.14, z + 0.04, DARKWOOD);
    panel(T, -0.2, 0.34, 0.2, 0.49, 0.4, WOOD); knob(T, 0, 0.415, 0.415);
    if (!T.rich) return;
    T.turn(-0.06, 0.56, 0.18, [[0.07, 0], [0.02, 0.025], [0.014, 0.19]], BRASS, S.enamel, 10);
    T.turn(-0.06, 0.73, 0.18, [[0.11, 0], [0.065, 0.14]], 0xd8c49a, S.cloth, 12);
    if (T.q(1) < 0.5) mug(T, 0.14, 0.56, 0.26, pick(CLOTHS, T.q(2))); else book(T, 0.12, 0.56, 0.25, pick(SPINES, T.q(3)));
  });
}
export function workbench(T, w = 2, hp = 90) {
  T.piece(0, 0.35, hp, () => {
    T.hard(-w / 2, 0.82, 0, w / 2, 0.9, 0.7, 0x8a6a48); legs(T, w - 0.1, 0.05, 0.65, 0.82, 0.07, IRON, S.enamel);
    T.hard(-w / 2 + 0.1, 0.25, 0.1, w / 2 - 0.1, 0.29, 0.6, IRON, S.enamel); T.hard(-w / 2, 0.9, 0, w / 2, 1.45, 0.03, 0x6a5a44);
    if (!T.rich) return;
    T.soft(-w * 0.45, 0.9, 0.45, -w * 0.45 + 0.16, 1.04, 0.68, 0x3a5a7a, S.enamel); T.soft(-w * 0.45 + 0.06, 1.04, 0.5, -w * 0.45 + 0.1, 1.07, 0.8, STEEL, S.enamel); // a vice
    T.soft(w * 0.1, 0.9, 0.3, w * 0.1 + 0.34, 1.05, 0.5, 0x9a3a28, S.enamel); T.soft(w * 0.1 + 0.1, 1.05, 0.38, w * 0.1 + 0.24, 1.08, 0.42, IRON, S.enamel);
    for (let k = 0; k < 5; k++) { const x = -w * 0.4 + k * w * 0.19, len = 0.2 + T.q(k) * 0.18; T.soft(x, 1.38 - len, 0.03, x + 0.03, 1.38, 0.05, k % 2 ? STEEL : DARKWOOD, S.enamel); T.soft(x - 0.03, 1.34, 0.03, x + 0.06, 1.4, 0.055, IRON, S.enamel); }
  });
}
export function barrel(T, x = 0, z = 0.33, paint, hp = 120) {
  paint ??= pick([0x4b6a48, 0x2b5a7a, 0x8a3a28, 0x6a6a66], T.q(x * 7 + z));
  T.piece(x, z, hp, () => {
    T.hard(x - 0.27, 0, z - 0.27, x + 0.27, 0.9, z + 0.27, paint, S.enamel, 'metal');
    T.turn(x, 0, z, [[0.31, 0], [0.325, 0.03], [0.305, 0.06], [0.305, 0.28], [0.33, 0.3], [0.305, 0.33], [0.305, 0.58], [0.33, 0.6], [0.305, 0.63], [0.305, 0.86], [0.325, 0.89], [0.31, 0.93], [0.27, 0.91], [0.001, 0.91]], paint, S.enamel, 16);
    T.turn(x + 0.12, 0.91, z, [[0.035, 0], [0.035, 0.018], [0.001, 0.02]], IRON, S.enamel, 8);
  });
}

// two steel bunks, one over the other
export function bunk(T, len = 1.9, d = 0.83) {
  const blanket = pick([0x6a7a8a, 0x7a7466, 0x66705a], T.q(1));
  for (const y of [0.4, 1.4]) {
    T.hard(-len / 2, y, 0, len / 2, y + 0.06, d, IRON, S.enamel);
    T.hard(-len / 2 + 0.03, y + 0.06, 0.02, len / 2 - 0.03, y + 0.15, d - 0.02, LINEN, S.cloth);
    T.soft(-len / 2 + 0.55, y + 0.15, 0.015, len / 2 - 0.02, y + 0.175, d - 0.015, blanket, S.cloth);
    T.soft(-len / 2 + 0.55, y + 0.02, d - 0.02, len / 2 - 0.02, y + 0.16, d + 0.008, blanket, S.cloth);
    T.soft(-len / 2 + 0.08, y + 0.15, 0.12, -len / 2 + 0.42, y + 0.23, d - 0.12, 0xe4e0d4, S.cloth);
  }
  if (!T.rich) return;
  for (const x of [-len / 2, len / 2 - 0.05]) for (const z of [0, d - 0.05]) T.soft(x, 0, z, x + 0.05, 1.75, z + 0.05, IRON, S.enamel);
  T.soft(-len / 2, 1.68, d - 0.04, len / 2, 1.72, d - 0.01, IRON, S.enamel);
  for (let y = 0.2; y < 1.4; y += 0.28) T.soft(len / 2 - 0.45, y, d + 0.02, len / 2 - 0.12, y + 0.03, d + 0.045, IRON, S.enamel); // the rungs
  for (const x of [len / 2 - 0.47, len / 2 - 0.12]) T.soft(x, 0.1, d + 0.015, x + 0.03, 1.55, d + 0.05, IRON, S.enamel);
}
export function bench(T, w = 2.2, hp = 40) {
  T.piece(0, 0.15, hp, () => {
    T.hard(-w / 2, 0.4, 0, w / 2, 0.45, 0.3, WOOD);
    for (const x of [-w / 2 + 0.1, w / 2 - 0.16]) { T.hard(x, 0, 0.03, x + 0.06, 0.4, 0.27, IRON, S.enamel); T.soft(x - 0.03, 0, 0.01, x + 0.09, 0.03, 0.29, IRON, S.enamel); }
    T.soft(-w / 2 + 0.16, 0.14, 0.13, w / 2 - 0.16, 0.18, 0.17, IRON, S.enamel);
  });
}

// ---------- on the walls, ceilings and floors: looks only ----------
// a crack in the plaster, or a damp stain: T stands at the wall
export function wear(T, x = 0, y = 1.6) {
  if (T.q(x + y) < 0.5) {
    let a = x, b = y + 0.6;
    for (let k = 0; k < 9; k++) {
      const dx = (T.q(k + x) - 0.5) * 0.2, dy = -0.07 - T.q(k * 3 + y) * 0.1;
      T.soft(Math.min(a, a + dx) - 0.004, b + dy, 0.001, Math.max(a, a + dx) + 0.004, b + 0.004, 0.003, 0x2a2420);
      if (k % 4 === 2) T.soft(a, b - 0.006, 0.001, a + (dx < 0 ? 0.14 : -0.14), b, 0.003, 0x2a2420);
      a += dx; b += dy;
    }
  } else for (let k = 0; k < 7; k++) { // damp, patch upon patch
    const a = x + (T.q(k) - 0.5) * 0.5, b = y + (T.q(k + 9) - 0.5) * 0.4, s = 0.05 + T.q(k + 3) * 0.13;
    T.soft(a - s, b - s * 0.7, 0.001, a + s, b + s * 0.7, 0.0015 + k * 0.0001, k % 2 ? 0x6a5c46 : 0x5c5240, S.concrete);
    T.soft(a - 0.008, b - s * 0.7 - T.q(k + 5) * 0.35, 0.001, a + 0.008, b - s * 0.7, 0.0015 + k * 0.0001, 0x5c5240, S.concrete);
  }
}
// a hanging lamp; h: the ceiling over the floor
export function pendant(K, x, y, z, h = 2.88, strip = false) {
  if (strip) { K.soft(x - 0.6, y + h - 0.09, z - 0.13, x + 0.6, y + h, z + 0.13, 0x6a6e6c, S.enamel); for (const s of [-0.06, 0.06]) K.soft(x - 0.56, y + h - 0.12, z + s - 0.025, x + 0.56, y + h - 0.085, z + s + 0.025, 0xf4f0d8, S.plain); return; }
  K.turn(x, y + h - 0.03, z, [[0.07, 0], [0.06, 0.03]], IRON, S.enamel, 8);
  K.soft(x - 0.008, y + h - 0.34, z - 0.008, x + 0.008, y + h - 0.02, z + 0.008, 0x222222);
  K.turn(x, y + h - 0.52, z, [[0.2, 0], [0.17, 0.07], [0.07, 0.17], [0.03, 0.18]], 0x3f5a50, S.enamel, K.rich ? 14 : 8);
  K.turn(x, y + h - 0.55, z, [[0.001, 0], [0.045, 0.035], [0.035, 0.09]], 0xfff0c0, S.plain, 8);
}
// a picture or poster flat on a wall: T stands at the wall
export function picture(T, x = 0, y = 1.5, w = 0.7, h = 0.5) {
  T.soft(x - w / 2, y - h / 2, 0.002, x + w / 2, y + h / 2, 0.03, DARKWOOD, S.grain);
  T.soft(x - w / 2 + 0.04, y - h / 2 + 0.04, 0.03, x + w / 2 - 0.04, y + h / 2 - 0.04, 0.033, 0xbfd0d4);
  T.soft(x - w / 2 + 0.04, y - h / 2 + 0.04, 0.033, x + w / 2 - 0.04, y - h * 0.08, 0.035, pick([0x5a7a48, 0x8a7a4a, 0x4a6a7a], T.q(x + 1)));
  T.soft(x - w * 0.18, y - h * 0.08, 0.033, x + w * 0.08, y + h * 0.14, 0.035, pick([0x6a5a50, 0x44603c], T.q(x + 2)));
}
export function clock(T, x = 0, y = 2.3) {
  T.soft(x - 0.2, y - 0.14, 0, x + 0.2, y + 0.14, 0.04, IRON, S.enamel); T.soft(x - 0.14, y - 0.2, 0, x + 0.14, y + 0.2, 0.038, IRON, S.enamel);
  T.soft(x - 0.17, y - 0.11, 0.04, x + 0.17, y + 0.11, 0.045, PAPER); T.soft(x - 0.11, y - 0.17, 0.038, x + 0.11, y + 0.17, 0.044, PAPER);
  T.soft(x - 0.008, y - 0.01, 0.045, x + 0.008, y + 0.13, 0.05, 0x1a1a1a); T.soft(x - 0.008, y - 0.008, 0.045, x + 0.09, y + 0.008, 0.052, 0x1a1a1a);
}
export function rug(T, w = 1.8, d = 1.2) {
  const c = pick(CLOTHS, T.q(11)), e = pick([0xc8b88a, 0x4a3a34, 0x9a9a8a], T.q(12));
  T.soft(-w / 2, 0.012, 0, w / 2, 0.018, d, e, S.cloth); T.soft(-w / 2 + 0.1, 0.018, 0.1, w / 2 - 0.1, 0.022, d - 0.1, c, S.cloth);
  T.soft(-w / 2 + 0.24, 0.022, 0.24, w / 2 - 0.24, 0.024, d - 0.24, e, S.cloth); T.soft(-w / 2 + 0.3, 0.024, 0.3, w / 2 - 0.3, 0.026, d - 0.3, c, S.cloth);
  for (let x = -w / 2 + 0.03; x < w / 2; x += 0.09) { T.soft(x, 0.012, -0.08, x + 0.025, 0.016, 0, e); T.soft(x, 0.012, d, x + 0.025, 0.016, d + 0.08, e); }
}
// litter, fallen plaster and stains over a floor
export function litter(K, x0, z0, x1, z1, y, n) {
  if (!K.rich) n = Math.ceil(n / 3);
  for (let k = 0; k < n; k++) {
    const q = i => at(x0 + k * 1.37, z0 + y, i), x = x0 + q(1) * (x1 - x0), z = z0 + q(2) * (z1 - z0), kind = q(3), s = 0.03 + q(4) * 0.05, lift = 0.0125 + (k % 5) * 0.0004;
    if (kind < 0.3) { const a = q(5) < 0.5, w = a ? 0.105 : 0.15, d = a ? 0.15 : 0.105; K.soft(x - w, y + lift, z - d, x + w, y + lift + 0.003, z + d, pick([PAPER, 0xc8c0a4, 0xb4ac94], q(6))); if (K.rich) for (let j = -2; j < 3; j++) K.soft(x - w * 0.7, y + lift + 0.003, z + j * d * 0.25, x + w * (0.3 + q(j + 9) * 0.4), y + lift + 0.004, z + j * d * 0.25 + 0.012, 0x55544e); }
    else if (kind < 0.62) for (let j = 0; j < 4; j++) { const a = x + (q(j + 7) - 0.5) * 0.4, c = z + (q(j + 12) - 0.5) * 0.4, t = s * (0.3 + q(j + 17) * 0.6); K.soft(a - t, y + 0.012, c - t * 0.7, a + t, y + 0.012 + t * 0.8, c + t * 0.7, pick([0x9a948a, 0x7a746a, 0x8a5a44, 0xb4ae9c], q(j + 3)), S.concrete); }
    else if (kind < 0.8) { const c = pick([0x55503f, 0x5c4a38, 0x45453c], q(6)); for (let j = 0; j < 3; j++) { const a = x + (q(j + 7) - 0.5) * 0.25, b = z + (q(j + 12) - 0.5) * 0.25, t = s * (1.2 + q(j) * 1.6); K.soft(a - t, y + lift + j * 0.0002, b - t * 0.6, a + t, y + lift + j * 0.0002 + 0.001, b + t * 0.6, c, S.concrete); } }
    else if (kind < 0.9) K.turn(x, y + 0.012, z, [[0.033, 0], [0.036, 0.01], [0.036, 0.1], [0.028, 0.115], [0.001, 0.115]], pick([0x9a3a28, 0x3a5a7a, 0x8a8a82], q(6)), S.enamel, 8);
    else { K.soft(x - s * 3, y + 0.012, z - 0.025, x + s * 3, y + 0.035, z + 0.025, DARKWOOD, S.grain); K.soft(x - s, y + 0.012, z + 0.045, x + s * 4, y + 0.026, z + 0.08, WOOD, S.grain); }
  }
}

// ---------- the joinery, drawn onto what the walls already are ----------
// a shut or open door leaf: the box given. Panels, a handle each side and the hinges
export function doorTrim(K, x0, y0, z0, x1, y1, z1, paint) {
  const alongX = x1 - x0 > z1 - z0, a0 = alongX ? x0 : z0, a1 = alongX ? x1 : z1, c0 = alongX ? z0 : x0, c1 = alongX ? z1 : x1;
  const put = (s0, s1, h0, h1, d0, d1, col, surf) => alongX ? K.soft(s0, h0, d0, s1, h1, d1, col, surf) : K.soft(d0, h0, s0, d1, h1, s1, col, surf);
  for (const [face, k] of [[c0, -1], [c1, 1]]) {
    const out = (s0, s1, h0, h1, t0, t1, col, surf) => put(s0, s1, h0, h1, Math.min(face + k * t0, face + k * t1), Math.max(face + k * t0, face + k * t1), col, surf);
    const m = (a0 + a1) / 2;
    for (const [s0, s1] of [[a0 + 0.12, m - 0.05], [m + 0.05, a1 - 0.12]]) for (const [h0, h1] of [[0.14, 0.86], [1.16, y1 - y0 - 0.14]]) {
      out(s0, s1, y0 + h0, y0 + h1, 0, 0.008, paint, S.grain);
      if (K.rich) out(s0 + 0.04, s1 - 0.04, y0 + h0 + 0.04, y0 + h1 - 0.04, 0.008, 0.016, paint, S.grain);
    }
    out(a1 - 0.13, a1 - 0.05, y0 + 0.93, y0 + 1.09, 0, 0.008, BRASS, S.enamel);
    out(a1 - 0.105, a1 - 0.075, y0 + 0.995, y0 + 1.025, 0.008, 0.055, BRASS, S.enamel);
    out(a1 - 0.2, a1 - 0.075, y0 + 0.995, y0 + 1.025, 0.04, 0.062, BRASS, S.enamel);
    if (K.rich) for (const h of [0.2, 1, 1.85]) out(a0 + 0.004, a0 + 0.035, y0 + h, y0 + h + 0.12, 0, 0.014, IRON, S.enamel);
  }
}
// the wooden frame in a window opening, about a pane: the box given
export function windowFrame(K, x0, y0, z0, x1, y1, z1, color = 0xd8d2c4) {
  const alongX = x1 - x0 > z1 - z0, a0 = alongX ? x0 : z0, a1 = alongX ? x1 : z1, m = alongX ? (z0 + z1) / 2 : (x0 + x1) / 2;
  const put = (s0, s1, h0, h1, t) => alongX ? K.soft(s0, h0, m - t, s1, h1, m + t, color, S.grain) : K.soft(m - t, h0, s0, m + t, h1, s1, color, S.grain);
  put(a0, a0 + 0.045, y0, y1, 0.045); put(a1 - 0.045, a1, y0, y1, 0.045); put(a0 + 0.045, a1 - 0.045, y1 - 0.045, y1, 0.045); put(a0 + 0.045, a1 - 0.045, y0, y0 + 0.035, 0.045);
  if (!K.rich) return;
  for (const t of [-0.15, 0.15]) { // the casing on both faces of the wall
    const d = m + t, c = (s0, s1, h0, h1) => alongX ? K.soft(s0, h0, d - 0.012, s1, h1, d + 0.012, color, S.grain) : K.soft(d - 0.012, h0, s0, d + 0.012, h1, s1, color, S.grain);
    if (y1 - y0 > 0.8) { c(a0 - 0.08, a0, y0, y1); c(a1, a1 + 0.08, y0, y1); c(a0 - 0.11, a1 + 0.11, y1, y1 + 0.1); }
  }
}

// The computer's chess: looks at every move, then every answer, deeper each time until the time is up. Runs in a worker, so the table never stutters.
import { packed, make, rough, inCheck, keyOf } from './chess.js';

const VALUE = [0, 100, 320, 330, 500, 900, 0];
// Where each piece likes to stand, seen from white, in hundredths of a pawn.
const LIKES = [null,
  [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 22, 22, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -22, -22, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
];
const centre = i => 7 - Math.abs((i & 7) - 3.5) - Math.abs((i >> 3) - 3.5); // 0 in a corner, 6 in the middle
const PASSED = [0, 5, 12, 25, 45, 75, 120, 0];

export function judge({ cells: c, side }) { // above zero is good for the side to move
  let sum = 0, wood = 0, white = 0, black = 0, pawns = 0, kings = [0, 0];
  const own = [new Int8Array(10), new Int8Array(10)], front = [new Int8Array(10).fill(-1), new Int8Array(10).fill(8)], bishops = [0, 0]; // pawns on each file, and how far back the hindmost one stands
  for (let i = 0; i < 64; i++) {
    const p = c[i];
    if (!p) continue;
    const k = p > 0 ? p : -p, w = p > 0 ? 0 : 1, sign = w ? -1 : 1, x = (i & 7) + 1, y = i >> 3;
    if (k === 6) { kings[w] = i; continue; }
    sum += sign * (VALUE[k] + LIKES[k][w ? i ^ 56 : i]);
    if (k > 1) { wood += VALUE[k]; if (w) black += VALUE[k]; else white += VALUE[k]; } else { pawns++; own[w][x]++; front[w][x] = w ? Math.min(front[w][x], y) : Math.max(front[w][x], y); }
    if (k === 3) bishops[w]++;
  }
  const late = Math.max(0, Math.min(1, (3200 - wood) / 2400)); // 0 with most pieces on the board, 1 near the end
  sum += (bishops[0] > 1 ? 30 : 0) - (bishops[1] > 1 ? 30 : 0);
  for (let i = 0; i < 64; i++) {
    const p = c[i], w = p > 0 ? 0 : 1, sign = w ? -1 : 1, x = (i & 7) + 1, y = i >> 3;
    if (p === 1 || p === -1) {
      if (own[w][x] > 1) sum -= sign * 9;
      if (!own[w][x - 1] && !own[w][x + 1]) sum -= sign * 11;
      const blocked = f => w ? front[0][f] > y : front[1][f] < y; // an enemy pawn still in the way
      if (!blocked(x) && !blocked(x - 1) && !blocked(x + 1)) {
        const row = w ? y : 7 - y, ahead = i - 8 * sign, far = q => Math.max(Math.abs((q & 7) - (i & 7)), Math.abs((q >> 3) - (w ? 7 : 0)));
        sum += sign * PASSED[row] * (.6 + late) * (c[ahead] ? .6 : 1) + sign * late * 6 * row * Math.sign(far(kings[1 - w]) - far(kings[w]));
      }
    } else if (p === 4 || p === -4) { if (!own[w][x]) sum += sign * (own[1 - w][x] ? 10 : 20); }
  }
  for (const w of [0, 1]) {
    const i = kings[w], sign = w ? -1 : 1, x = (i & 7) + 1;
    let cover = 0;
    for (const f of [x - 1, x, x + 1]) if (f > 0 && f < 9 && !own[w][f]) cover -= 14;
    sum += sign * ((1 - late) * (LIKES[6][w ? i ^ 56 : i] + cover) + late * centre(i) * 8);
  }
  if (!pawns && Math.abs(white - black) > 400) { // drive the bare king to the edge, and come closer with your own
    const sign = white > black ? 1 : -1, weak = kings[sign > 0 ? 1 : 0], strong = kings[sign > 0 ? 0 : 1];
    sum += sign * ((6 - centre(weak)) * 22 + 10 * (14 - Math.abs((weak & 7) - (strong & 7)) - Math.abs((weak >> 3) - (strong >> 3))));
  }
  return sum * side;
}

const MATE = 1e6, OUT = Symbol();
// { board, seen, depth, ms, stray, blur } -> { move, value, deep }. rate: give every move a value of its own, for the tests.
export function think({ board, seen = {}, depth = 40, ms = 1500, stray = 0, blur = 0, rate = false }, rng = Math.random) {
  const until = Date.now() + ms, table = new Map(), killers = [], past = new Set(Object.keys(seen));
  let nodes = 0, best = null;
  const moves = packed(board);
  if (moves.length === 1 && !rate) return { move: moves[0], value: 0, deep: 0 };
  if (rng() < stray) return { move: moves[rng() * moves.length | 0], value: 0, deep: 0 };

  const rank = (b, m, first, ply) => {
    if (m === first) return 1e6;
    const taken = Math.abs(b.cells[m >> 6 & 63]), promo = m >> 12;
    return taken || promo ? 1e4 + VALUE[taken] * 10 + VALUE[promo] - VALUE[Math.abs(b.cells[m & 63])] / 10 : killers[ply]?.includes(m) ? 5e3 : 0;
  };
  const sorted = (b, list, first, ply) => list.map(m => [m, rank(b, m, first, ply)]).sort((x, y) => y[1] - x[1]);
  function calm(b, low, high, ply) { // only captures, until nothing is hanging
    if (!(++nodes & 1023) && Date.now() > until) throw OUT;
    const still = judge(b);
    if (still >= high || ply > 40) return still;
    low = Math.max(low, still);
    for (const [m] of sorted(b, rough(b, true), 0, ply)) {
      if (still + VALUE[Math.abs(b.cells[m >> 6 & 63])] + VALUE[m >> 12] + 200 < low) continue; // can't catch up any more
      const next = make(b, m);
      if (inCheck(next, b.side)) continue;
      const v = -calm(next, -high, -low, ply + 1);
      if (v >= high) return v;
      low = Math.max(low, v);
    }
    return low;
  }
  function search(b, depth, low, high, ply, quiet = true) {
    const check = inCheck(b);
    if (check) depth++; // never stop in the middle of a check
    if (depth <= 0) return calm(b, low, high, ply);
    if (!(++nodes & 1023) && Date.now() > until) throw OUT;
    const key = keyOf(b);
    if (past.has(key)) return 0; // been here before: that leads to a draw
    const known = table.get(key);
    if (known && known.depth >= depth) {
      const v = known.value > MATE / 2 ? known.value - ply : known.value < -MATE / 2 ? known.value + ply : known.value;
      if (known.kind === 0 || (known.kind > 0 ? v >= high : v <= low)) return v;
    }
    if (quiet && !check && depth > 2 && Math.abs(high) < MATE / 2 && b.cells.some(p => p * b.side > 1 && p * b.side < 6)) { // so good that even missing a turn would do
      const v = -search({ ...b, side: -b.side, pass: -1 }, depth - 3, -high, -high + 1, ply + 1, false);
      if (v >= high) return high;
    }
    past.add(key);
    const from = low;
    let top = -Infinity, move = 0, n = 0;
    try {
      for (const [m, worth] of sorted(b, rough(b), known?.move, ply)) {
        const next = make(b, m);
        if (inCheck(next, b.side)) continue;
        n++;
        let v;
        if (n === 1) v = -search(next, depth - 1, -high, -low, ply + 1);
        else { // the first move is usually best: check quickly that the others are worse
          const less = n > 4 && depth > 2 && !worth && !check ? 1 : 0;
          v = -search(next, depth - 1 - less, -low - 1, -low, ply + 1);
          if (v > low && (less || v < high)) v = -search(next, depth - 1, -high, -low, ply + 1);
        }
        if (v > top) { top = v; move = m; }
        low = Math.max(low, v);
        if (low >= high) { if (!worth) killers[ply] = [m, killers[ply]?.[0]]; break; }
      }
    } finally { past.delete(key); }
    if (!n) return check ? ply - MATE : 0;
    if (table.size > 4e5) table.clear();
    table.set(key, { depth, move, kind: top >= high ? 1 : top <= from ? -1 : 0, value: top > MATE / 2 ? top + ply : top < -MATE / 2 ? top - ply : top });
    return top;
  }

  let order = moves.map(m => [m, rank(board, m, 0, 0)]).sort((x, y) => y[1] - x[1]);
  const off = new Map(moves.map(m => [m, (rng() - .5) * 2 * blur]));
  best = { move: order[0][0], value: 0, deep: 0 };
  past.add(keyOf(board));
  try {
    for (let d = 1; d <= depth; d++) {
      let low = -Infinity;
      const rated = [];
      for (const [m] of order) {
        const wide = rate || blur ? -Infinity : low, next = make(board, m), v = -search(next, d - 1, -Infinity, -wide, 1) + (d > 1 || depth === 1 ? off.get(m) : 0);
        rated.push([m, v]);
        if (v > low) { low = v; best = { ...best, move: m, value: v }; } // good even if the time runs out now
      }
      order = rated.sort((x, y) => y[1] - x[1]);
      best = { move: order[0][0], value: order[0][1], deep: d, ...(rate && { rated: order }) };
      if (Math.abs(best.value) > MATE / 2 && !rate && d > 2) break;
    }
  } catch (e) { if (e !== OUT) throw e; }
  return best;
}

if (typeof WorkerGlobalScope !== 'undefined') self.onmessage = e => self.postMessage(think(e.data));

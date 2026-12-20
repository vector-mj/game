// Othello: 8 by 8, black moves first. A disc must trap at least one straight line of the other colour, and every trapped disc flips.
// If you can't move you miss a turn; when nobody can, most discs wins. Cells hold 0, 1 (black) or 2 (white).
export const SIZE = 8;
const AROUND = [-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => [x, y])).filter(([x, y]) => x || y);
// Every straight line out of every square, worked out once.
const LINES = Array.from({ length: 64 }, (_, i) => AROUND.map(([dx, dy]) => {
  const line = [];
  for (let x = i % 8 + dx, y = (i >> 3) + dy; x >= 0 && y >= 0 && x < 8 && y < 8; x += dx, y += dy) line.push(y * 8 + x);
  return line;
}).filter(line => line.length > 1));

export function flips(cells, at, color) { // the discs this move would turn over
  if (cells[at]) return [];
  const out = [];
  for (const line of LINES[at]) {
    let n = 0;
    while (n < line.length && cells[line[n]] === 3 - color) n++;
    if (n && n < line.length && cells[line[n]] === color) for (let k = 0; k < n; k++) out.push(line[k]);
  }
  return out;
}
export const places = (cells, color) => { const out = []; for (let i = 0; i < 64; i++) if (!cells[i] && flips(cells, i, color).length) out.push(i); return out; };
export const colorOf = (s, seat) => seat === s.black ? 1 : 2;
export const count = (cells, color) => cells.reduce((n, c) => n + (c === color), 0);

export function setup(game, rng = Math.random, players = 2, rules) {
  const s = { game, players: 2, rules: { level: 'normal', black: 'host', ...rules }, score: [0, 0], round: 1, phase: 'play', last: null, at: -1, flipped: [], skipped: false, result: null };
  s.cells = Array(64).fill(0);
  s.cells[27] = s.cells[36] = 2;
  s.cells[28] = s.cells[35] = 1;
  s.black = { host: 0, guest: 1 }[s.rules.black] ?? (rng() * 2 | 0);
  s.turn = s.black;
  return s;
}

export function legal(s, seat, m) {
  if (seat !== s.turn || s.phase !== 'play') return false;
  return m?.t === 'resign' || (m?.t === 'place' && Number.isInteger(m.at) && m.at >= 0 && m.at < 64 && flips(s.cells, m.at, colorOf(s, seat)).length > 0);
}

export function apply(s, seat, m) {
  if (!legal(s, seat, m)) throw Error('illegal move');
  const color = colorOf(s, seat), other = 1 - seat, end = (winner, why) => Object.assign(s, { phase: 'over', turn: winner ?? seat, result: { winner, why } });
  s.last = { n: (s.last?.n ?? 0) + 1, t: m.t, seat };
  if (m.t === 'resign') return end(other, 'resign');
  s.flipped = flips(s.cells, m.at, color);
  for (const i of [m.at, ...s.flipped]) s.cells[i] = color;
  s.at = m.at;
  const theirs = places(s.cells, 3 - color).length > 0;
  s.skipped = !theirs; // the other player can't move, so it's your turn again
  s.turn = theirs ? other : seat;
  if (!theirs && !places(s.cells, color).length) {
    const lead = count(s.cells, color) - count(s.cells, 3 - color);
    end(lead ? lead > 0 ? seat : other : null, 'count');
  }
  return s;
}
export const view = s => ({ ...s });

// ---------- computer player: looks a few moves ahead. Corners are worth a lot, and the squares beside them are dangerous ----------
const WORTH = [
  120, -20, 20, 5, 5, 20, -20, 120, -20, -40, -5, -5, -5, -5, -40, -20, 20, -5, 15, 3, 3, 15, -5, 20, 5, -5, 3, 3, 3, 3, -5, 5,
  5, -5, 3, 3, 3, 3, -5, 5, 20, -5, 15, 3, 3, 15, -5, 20, -20, -40, -5, -5, -5, -5, -40, -20, 120, -20, 20, 5, 5, 20, -20, 120,
];
const BESIDE = [[0, [1, 8, 9]], [7, [6, 14, 15]], [56, [48, 49, 57]], [63, [54, 55, 62]]];
function judge(cells, color, mine, theirs) { // above zero is good for color
  let sum = 0;
  for (let i = 0; i < 64; i++) if (cells[i]) sum += cells[i] === color ? WORTH[i] : -WORTH[i];
  for (const [corner, near] of BESIDE) if (cells[corner]) for (const i of near) if (cells[i]) sum -= cells[i] === color ? WORTH[i] : -WORTH[i]; // harmless once the corner is gone
  return sum + 8 * (mine - theirs);
}
function search(cells, color, depth, low, high, until) {
  const moves = places(cells, color);
  if (!moves.length) {
    const theirs = places(cells, 3 - color);
    if (!theirs.length) return 10000 * Math.sign(count(cells, color) - count(cells, 3 - color)) + count(cells, color) - count(cells, 3 - color);
    if (depth <= 0) return judge(cells, color, 0, theirs.length);
    return -search(cells, 3 - color, depth - 1, -high, -low, until);
  }
  if (depth <= 0) return judge(cells, color, moves.length, places(cells, 3 - color).length);
  if (Date.now() > until) throw search;
  for (const at of moves.sort((a, b) => WORTH[b] - WORTH[a])) {
    low = Math.max(low, -search(after(cells, at, color), 3 - color, depth - 1, -high, -low, until));
    if (low >= high) break;
  }
  return low;
}
function after(cells, at, color) {
  const next = cells.slice();
  for (const i of flips(cells, at, color)) next[i] = color;
  next[at] = color;
  return next;
}
export const LEVELS = { easy: { depth: 1, stray: .35 }, normal: { depth: 3, stray: 0 }, hard: { depth: 60, stray: 0 } };
// ponytail: thinks on the page itself for at most `ms`, between animations. Move it to a worker if it ever needs longer.
export function bot(v, seat, rng = Math.random, ms = 350) {
  const color = colorOf(v, seat), moves = places(v.cells, color), { depth, stray } = LEVELS[v.rules.level], until = Date.now() + ms;
  let best = moves[rng() * moves.length | 0];
  if (rng() < stray) return { t: 'place', at: best };
  try {
    for (let d = 1; d <= Math.min(depth, 64); d++) { // deeper each time, until the time is up
      const rated = moves.map(at => [at, -search(after(v.cells, at, color), 3 - color, d - 1, -Infinity, Infinity, until) + rng()]);
      best = rated.reduce((a, b) => b[1] > a[1] ? b : a)[0];
      moves.sort((a, b) => (b === best) - (a === best));
    }
  } catch (e) { if (e !== search) throw e; }
  return { t: 'place', at: best };
}

// Tic-tac-toe for 2 to 8 players on a square board of any size. Everyone has a mark of their own, and enough of them in a
// straight line wins the round. The player who starts changes every round, and most rounds won takes the match.
// Cells hold 0, or the seat that drew there plus 1. turn is -1 between rounds: the table then moves on by itself with { t: 'next' }.
export const usualRow = ({ size, players }) => size === 3 ? 3 : (size < 8 ? 3 : 4) + (players === 2); // harder to block for two, so they need one more

const WAYS = [[1, 0], [0, 1], [1, 1], [1, -1]];
export function lineAt(cells, size, need, at) { // the winning line through this cell, or null
  for (const [dx, dy] of WAYS) {
    const line = [at];
    for (const way of [1, -1]) {
      for (let x = at % size + dx * way, y = (at / size | 0) + dy * way; x >= 0 && y >= 0 && x < size && y < size && cells[y * size + x] === cells[at]; x += dx * way, y += dy * way) {
        if (way > 0) line.push(y * size + x); else line.unshift(y * size + x);
      }
    }
    if (line.length >= need) return line;
  }
  return null;
}
const known = new Map();
function rowsOf(size, need) { // every place where a line could be, and those through each cell
  const key = size * 100 + need;
  if (known.has(key)) return known.get(key);
  const all = [], through = Array.from({ length: size * size }, () => []);
  for (let at = 0; at < size * size; at++) for (const [dx, dy] of WAYS) {
    const x = at % size, y = at / size | 0, ex = x + dx * (need - 1), ey = y + dy * (need - 1);
    if (ex < size && ey < size && ey >= 0) all.push(Array.from({ length: need }, (_, k) => (y + dy * k) * size + x + dx * k));
  }
  for (const row of all) for (const at of row) through[at].push(row);
  known.set(key, { all, through });
  return known.get(key);
}
function missing(cells, row) { // [whose row it still can be (0 = anyone's), how many marks it needs], or null when it's blocked
  let mark = 0, left = row.length;
  for (const at of row) if (cells[at]) { if (mark && cells[at] !== mark) return null; mark = cells[at]; left--; }
  return [mark, left];
}

const page = (s, first) => Object.assign(s, { first, turn: first, cells: Array(s.rules.size ** 2).fill(0), at: -1, line: null, phase: 'play', last: null, result: null, round: s.round + 1 });

export function setup(game, rng = Math.random, players = 2, rules) {
  const all = { size: 3, row: 'auto', level: 'normal', first: 'host', rounds: 5, ...rules };
  const s = { game, players, rules: all, need: all.row === 'auto' ? usualRow({ size: all.size, players }) : Math.min(all.row, all.size), score: Array(players).fill(0), round: 0, events: 0 };
  return page(s, all.first === 'host' ? 0 : rng() * players | 0);
}

export function legal(s, seat, m) {
  if (m?.t === 'next') return s.turn === -1 && seat === -1;
  return s.phase === 'play' && seat === s.turn && m?.t === 'place' && s.cells[m.at] === 0;
}

export function apply(s, seat, m) {
  if (!legal(s, seat, m)) throw Error('illegal move');
  const { size, rounds } = s.rules;
  if (m.t === 'next') return page(s, (s.first + 1) % s.players);
  s.cells[m.at] = seat + 1;
  s.at = m.at;
  s.last = { n: ++s.events, t: m.t, seat };
  s.turn = (seat + 1) % s.players;
  s.line = lineAt(s.cells, size, s.need, m.at);
  if (!s.line && rowsOf(size, s.need).all.some(row => missing(s.cells, row))) return s; // a draw as soon as every row is blocked
  if (s.line) s.score[seat]++;
  const [top, second] = [...s.score].sort((a, b) => b - a), left = rounds - s.round, ahead = top > second ? s.score.indexOf(top) : null;
  s.result = { winner: s.line ? seat : null, match: ahead };
  return Object.assign(s, left && top - second <= left ? { phase: 'handover', turn: -1 } : { phase: 'over', turn: ahead ?? 0 }); // over once nobody can catch up
}
export const view = s => ({ ...s });

// ---------- computer player: rates the empty cells, then looks ahead from the best ones as if all the others play against it ----------
const WORTH = [0, 1e6, 1000, 45, 6, 1]; // a row that needs 1, 2, 3... more marks
function ranked(b, seat) { // empty cells, the most useful first
  const some = b.cells.some(Boolean), { size, cells } = b, rated = [];
  for (let at = 0; at < cells.length; at++) {
    if (cells[at] || (some && size > 5 && !near(cells, size, at))) continue;
    let sum = 0;
    for (const row of b.rows.through[at]) {
      const m = missing(cells, row);
      if (m) sum += WORTH[m[1]] * (m[0] === seat + 1 ? 2.2 : 1); // blocking counts too
    }
    rated.push([at, sum]);
  }
  return rated.sort((x, y) => y[1] - x[1]).slice(0, size < 5 ? 16 : 10).map(r => r[0]);
}
function near(cells, size, at) {
  const x = at % size, y = at / size | 0;
  for (let j = Math.max(0, y - 2); j <= Math.min(size - 1, y + 2); j++) for (let i = Math.max(0, x - 2); i <= Math.min(size - 1, x + 2); i++) if (cells[j * size + i]) return true;
  return false;
}
function judge(b, next) { // above zero is good for b.seat
  let sum = 0;
  for (const row of b.rows.all) {
    const m = missing(b.cells, row);
    if (m?.[0]) sum += (m[0] === b.seat + 1 ? 1 : -1) * (m[1] > 1 ? WORTH[m[1]] : m[0] === next + 1 ? 1e5 : 3000);
  }
  return sum;
}
const WIN = 1e9;
function search(b, turn, depth, low, high) {
  if (Date.now() > b.until) throw search;
  if (!depth) return judge(b, turn);
  const mine = turn === b.seat;
  let value = mine ? -Infinity : Infinity;
  for (const at of ranked(b, turn)) {
    const v = after(b, at, turn, depth, low, high);
    if (mine) low = Math.max(low, value = Math.max(value, v)); else high = Math.min(high, value = Math.min(value, v));
    if (low >= high) break;
  }
  return Number.isFinite(value) ? value : 0; // a full board
}
function after(b, at, turn, depth, low, high) {
  b.cells[at] = turn + 1;
  const v = lineAt(b.cells, b.size, b.need, at) ? (turn === b.seat ? 1 : -1) * (WIN + depth) : search(b, (turn + 1) % b.players, depth - 1, low, high); // sooner is better, or worse
  b.cells[at] = 0;
  return v;
}
export const LEVELS = { easy: { depth: 1, stray: .4 }, normal: { depth: 2, stray: .12 }, hard: { depth: 30, stray: 0 } }; // stray: how often it just draws anywhere
// ponytail: thinks on the page itself for at most `ms`, between animations. Move it to a worker if it ever needs longer.
export function bot(v, seat, rng = Math.random, ms = 350) {
  const { size, level } = v.rules, { depth, stray } = LEVELS[level], open = v.cells.flatMap((c, i) => c ? [] : [i]);
  if (rng() < stray) return { t: 'place', at: open[rng() * open.length | 0] };
  const b = { cells: [...v.cells], size, need: v.need, players: v.players, seat, rows: rowsOf(size, v.need), until: Date.now() + ms };
  const moves = ranked(b, seat);
  let best = moves[0];
  try {
    for (let d = 1; d <= Math.min(depth, open.length); d++) { // deeper each time, until the time is up
      const rated = moves.map(at => [at, after(b, at, seat, d, -Infinity, Infinity) + rng() * .5]);
      const [at, value] = rated.reduce((x, y) => y[1] > x[1] ? y : x);
      best = at;
      if (Math.abs(value) >= WIN) break; // nothing left to find out
      moves.sort((x, y) => (y === best) - (x === best));
    }
  } catch (e) { if (e !== search) throw e; }
  return { t: 'place', at: best };
}

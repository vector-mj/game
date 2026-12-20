// Go with area scoring: you can't repeat an earlier position, and two passes end the game.
// cells is the board row by row: 0 empty, 1 black, 2 white. black is the seat that plays black.
import { Board, estimate } from './go-bot.js';

const LEVELS = { easy: { ms: 1500, games: 250 }, normal: { ms: 1200 }, hard: { ms: 4000 } };
export const colorOf = (s, seat) => seat === s.black ? 1 : 2;

// The usual marked points: corners first, then the centre, then the sides.
export function stars(n) {
  const a = n < 13 ? 2 : 3, b = n - 1 - a, m = n >> 1, p = (x, y) => y * n + x;
  return [p(b, a), p(a, b), p(b, b), p(a, a), p(m, m), ...(n > 13 ? [p(a, m), p(b, m), p(m, a), p(m, b)] : [])];
}

export function setup(game, rng = Math.random, players = 2, rules) {
  const s = { game, players: 2, rules: { size: 9, komi: 7.5, handicap: 0, black: 'host', level: 'normal', ...rules }, score: [0, 0], round: 0, events: 0 };
  return deal(s, rng);
}

function deal(s, rng = Math.random) {
  const { size, black, handicap } = s.rules, cells = Array(size * size).fill(0);
  stars(size).slice(0, handicap).forEach(p => { cells[p] = 1; });
  Object.assign(s, {
    cells, black: black === 'host' ? 0 : black === 'guest' ? 1 : rng() * 2 | 0, komi: handicap ? .5 : s.rules.komi,
    caught: [0, 0], history: [cells.join('')], banned: [], passes: 0, dead: [], agreed: null, owners: null,
    phase: 'play', last: null, at: -1, result: null, round: s.round + 1, count: 0,
  });
  s.turn = handicap ? 1 - s.black : s.black;
  return s;
}

const board = s => Board.from(s.cells, s.rules.size);
const placeable = (s, b, i, color) => s.cells[i] === 0 && !s.banned.includes(i) && b.legal(b.at(i), color);

// Every point a player may play on.
export function points(s, seat) {
  if (s.phase !== 'play' || seat !== s.turn) return [];
  const b = board(s);
  return s.cells.map((_, i) => i).filter(i => placeable(s, b, i, colorOf(s, seat)));
}

export function legal(s, seat, m) {
  if (seat !== s.turn || s.phase === 'over') return false;
  if (m?.t === 'resign') return true;
  if (s.phase === 'play') return m?.t === 'pass' || (m?.t === 'place' && Number.isInteger(m.at) && placeable(s, board(s), m.at, colorOf(s, seat)));
  return m?.t === 'agree' || m?.t === 'resume' || (m?.t === 'mark' && s.cells[m.at] > 0); // counting
}

function group(s, at) {
  const n = s.rules.size, seen = new Set([at]);
  for (const p of seen) for (const q of beside(p, n)) if (s.cells[q] === s.cells[at]) seen.add(q);
  return [...seen];
}
const beside = (p, n) => [p % n ? p - 1 : -1, (p + 1) % n ? p + 1 : -1, p - n, p + n].filter(q => q >= 0 && q < n * n);

// Who owns each point once dead stones are lifted: 1, 2, or 0 for nobody.
export function territory(s) {
  const n = s.rules.size, cells = s.cells.map((c, i) => s.dead.includes(i) ? 0 : c), out = [...cells];
  cells.forEach((c, i) => {
    if (out[i] || c) return;
    const area = new Set([i]), touching = new Set();
    for (const p of area) for (const q of beside(p, n)) if (cells[q]) touching.add(cells[q]); else area.add(q);
    const mine = touching.size === 1 ? [...touching][0] : -1; // -1 marks "looked at, nobody's"
    area.forEach(p => { out[p] = mine; });
  });
  return out.map(x => Math.max(0, x));
}

function count(s) {
  s.owners = territory(s);
  const area = c => s.owners.filter(x => x === c).length;
  s.lead = area(1) - area(2) - s.komi; // above zero, black is ahead
}

function end(s, winner, why) {
  s.score[winner]++;
  Object.assign(s, { phase: 'over', turn: winner, result: { winner, why, by: Math.abs(s.lead ?? 0) } });
  return s;
}

export function apply(s, seat, m) {
  if (!legal(s, seat, m)) throw Error('illegal move');
  const color = colorOf(s, seat), other = 1 - seat;
  s.last = { n: ++s.events, t: m.t, seat };
  if (m.t === 'resign') return end(s, other, 'resign');
  if (m.t === 'place') {
    const b = board(s);
    s.caught[seat] += b.play(b.at(m.at), color);
    b.ko = 0; // the repetition check below covers it
    Object.assign(s, { cells: b.cells(), at: m.at, passes: 0, turn: other, count: s.count + 1 });
    s.history.push(s.cells.join(''));
    const past = new Set(s.history), after = new Board(s.rules.size);
    s.banned = s.cells.flatMap((c, i) => {
      if (c || !b.legal(b.at(i), 3 - color)) return [];
      after.copy(b).play(b.at(i), 3 - color);
      return past.has(after.cells().join('')) ? [i] : [];
    });
  }
  if (m.t === 'pass') {
    Object.assign(s, { at: -1, turn: other, banned: [] });
    if (++s.passes === 2) { // suggest which stones are dead, then let both players agree
      const own = estimate(s.cells, s.rules.size, color), seen = new Set();
      Object.assign(s, { phase: 'count', agreed: null, dead: [] });
      s.cells.forEach((c, i) => {
        if (!c || seen.has(i)) return;
        const stones = group(s, i), sure = stones.reduce((n, p) => n + own[p], 0) / stones.length * (c === 1 ? 1 : -1);
        stones.forEach(p => seen.add(p));
        if (sure < -.15) s.dead.push(...stones);
      });
      count(s);
    }
  }
  if (m.t === 'mark') {
    const stones = group(s, m.at), gone = s.dead.includes(m.at);
    s.dead = gone ? s.dead.filter(p => !stones.includes(p)) : [...s.dead, ...stones];
    s.agreed = null; // a change needs both players again
    count(s);
  }
  if (m.t === 'resume') Object.assign(s, { phase: 'play', passes: 0, dead: [], owners: null, agreed: null });
  if (m.t === 'agree') {
    if (s.agreed === other) return end(s, s.lead > 0 ? s.black : 1 - s.black, 'count');
    s.agreed = seat;
    s.turn = other;
  }
  return s;
}

export const view = ({ history, ...s }) => ({ ...s });

let worker = null;
export async function bot(v, seat) {
  if (v.phase === 'count') return { t: 'agree' };
  const color = colorOf(v, seat), job = {
    cells: v.cells, size: v.rules.size, color, komi: v.komi, last: v.at, banned: v.banned, passed: v.passes === 1, ...LEVELS[v.rules.level],
  };
  worker ??= new Worker(new URL('./go-bot.js', import.meta.url), { type: 'module' });
  const { at, win } = await new Promise((done, fail) => { worker.onmessage = e => done(e.data); worker.onerror = fail; worker.postMessage(job); });
  if (win < .04 && v.count > v.cells.length / 2) return { t: 'resign' };
  return at < 0 ? { t: 'pass' } : { t: 'place', at };
}

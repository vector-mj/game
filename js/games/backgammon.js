// Backgammon. Everyone counts points from their own side: men[seat][p] is how many checkers that player has on their point p, from 1 to 24,
// with 0 for the ones borne off and 25 for the bar. Checkers only move down, and your point p is the other player's point 25 - p.
// A board is [mine, theirs], seen by whoever is moving. With the cube on, a game can count double, and the Crawford rule holds.
import { bot as think, fan } from './backgammon-bot.js';

export const lay = (...pairs) => { const men = Array(26).fill(0); for (const [p, n] of pairs) men[p] = n; men[0] = 15 - men.reduce((a, b) => a + b); return men; };
export { fan };
export const pips = men => men.reduce((sum, n, p) => sum + n * p, 0);
export const boardOf = (s, seat) => [s.men[seat], s.men[1 - seat]];

// ---------- moving ----------
function land([me, them], from, die) { // where a checker ends up with this die, or -1 if it can't move
  const to = from - die;
  if (!me[from] || (me[25] && from < 25)) return -1;
  if (to > 0) return them[25 - to] > 1 ? -1 : to;
  for (let p = 7; p < 26; p++) if (me[p]) return -1; // bearing off only starts when everyone is home
  if (to < 0) for (let p = from + 1; p < 7; p++) if (me[p]) return -1; // a bigger number takes the checker furthest back
  return 0;
}
export function step([me, them], from, to) {
  const a = [...me], b = [...them];
  a[from]--;
  a[to]++;
  if (to && b[25 - to]) { b[25 - to] = 0; b[25]++; }
  return [a, b];
}
const rest = (dice, die) => { const left = [...dice]; left.splice(left.indexOf(die), 1); return left; };
const hops = (b, dice) => [...new Set(dice)].flatMap(die => { const out = []; for (let from = 25; from; from--) { const to = land(b, from, die); if (to >= 0) out.push([from, to, die]); } return out; });
function most(b, dice) { // how many of these dice can be played
  let best = 0;
  for (const [from, to, die] of hops(b, dice)) {
    best = Math.max(best, 1 + (dice.length > 1 ? most(step(b, from, to), rest(dice, die)) : 0));
    if (best === dice.length) break;
  }
  return best;
}
export function steps(b, dice) { // what you may do next, as [from, to, die]: you must use as many dice as you can, and the bigger one if you can use only one
  const all = hops(b, dice).map(h => [...h, dice.length > 1 ? most(step(b, h[0], h[1]), rest(dice, h[2])) : 0]), n = Math.max(...all.map(h => h[3]));
  const big = n === 0 && dice.length === 2 ? Math.max(...all.map(h => h[2])) : 0;
  return all.filter(h => h[3] === n && h[2] >= big).map(h => h.slice(0, 3));
}
// { from: { to: [steps] } }. One checker may use several dice at once, unless it matters which way it goes.
export function routes(b, dice) {
  const out = {};
  const walk = (b, dice, start, at, way) => {
    for (const s of steps(b, dice).sort((x, y) => x[2] - y[2])) { // the smallest die that does it
      if (at && s[0] !== at) continue;
      const [from, to, die] = s, next = step(b, from, to), key = String(next), all = out[start ?? from] ??= {}, old = all[to], now = [...way, s];
      if (!old || now.length < old.way.length) all[to] = { way: now, key };
      else if (now.length === old.way.length && now.length > 1 && key !== old.key) old.unsure = true;
      if (to && dice.length > 1) walk(next, rest(dice, die), start ?? from, to, now);
    }
  };
  walk(b, dice, 0 || undefined, 0, []);
  return Object.fromEntries(Object.entries(out).map(([from, all]) => [from, Object.fromEntries(Object.entries(all).filter(([, r]) => !r.unsure).map(([to, r]) => [to, r.way]))]));
}

// ---------- a match ----------
const die = rng => 1 + Math.floor(rng() * 6), other = seat => 1 - seat;
export const START = () => lay([24, 2], [13, 5], [8, 3], [6, 5]);
export function setup(game, rng = Math.random, players = 2, rules) {
  return deal({ game, players: 2, rules: { level: 'normal', target: 3, cube: 'on', ...rules }, score: [0, 0], round: 0, crawford: 'before', last: null }, rng);
}
function deal(s, rng) { // each rolls one die; the higher one starts, and plays both
  const a = die(rng), b = 1 + (a + Math.floor(rng() * 5)) % 6, seat = a > b ? 0 : 1;
  Object.assign(s, { round: s.round + 1, men: [START(), START()], cube: { value: 1, owner: null }, result: null, last: { n: (s.last?.n ?? 0) + 1, t: 'start', seat } });
  return rolled(s, seat, [a, b]);
}
function rolled(s, seat, dice) {
  const unused = fan(dice), stuck = !hops(boardOf(s, seat), unused).length;
  return Object.assign(s, { dice, unused, rolls: (s.rolls ?? 0) + 1, trail: [], mover: seat, before: s.men, phase: stuck ? 'stuck' : 'move', turn: stuck ? -1 : seat });
}
export function start(s, men, dice, seat = 0) { // any position, with the dice already rolled or not: for lessons and tests
  Object.assign(s, { men, last: { n: s.last.n + 1, t: 'set' }, dice: null, unused: [], trail: [], turn: seat, mover: seat, phase: 'roll' });
  return dice ? rolled(s, seat, dice) : s;
}
const pass = s => Object.assign(s, { dice: null, unused: [], turn: other(s.mover), mover: other(s.mover), phase: 'roll' });
function won(s, seat, why, times = 1) {
  const points = s.cube.value * times, over = why === 'resign' || (s.score[seat] += points) >= s.rules.target;
  if (s.crawford === 'now') s.crawford = 'after';
  else if (s.crawford === 'before' && Math.max(...s.score) === s.rules.target - 1) s.crawford = 'now'; // one game without the cube
  return Object.assign(s, { phase: over ? 'over' : 'handover', turn: seat, result: { winner: seat, why, times, points } });
}
export const mayDouble = (s, seat) => s.phase === 'roll' && s.turn === seat && s.rules.cube === 'on' && s.crawford !== 'now' && [null, seat].includes(s.cube.owner) && s.score[seat] + s.cube.value < s.rules.target;

export function legal(s, seat, m) {
  if (s.phase === 'handover') return m?.t === 'next';
  if (s.phase === 'over' || seat !== s.turn) return false;
  switch (m?.t) {
    case 'next': return s.phase === 'stuck';
    case 'resign': return seat >= 0;
    case 'roll': return s.phase === 'roll';
    case 'double': return mayDouble(s, seat);
    case 'take': case 'drop': return s.phase === 'answer';
    case 'undo': return s.phase === 'move' && s.unused.length < fan(s.dice).length;
    case 'done': return s.phase === 'move' && !hops(boardOf(s, seat), s.unused).length;
    case 'move': return s.phase === 'move' && Number.isInteger(m.from) && Number.isInteger(m.to) && !!routes(boardOf(s, seat), s.unused)[m.from]?.[m.to];
  }
  return false;
}

export function apply(s, seat, m, rng = Math.random) {
  if (!legal(s, seat, m)) throw Error('illegal move');
  const n = s.last.n + 1;
  if (m.t === 'next') return s.phase === 'stuck' ? pass(Object.assign(s, { last: { n, t: 'stuck', seat: s.mover, dice: s.dice } })) : deal(s, rng);
  s.last = { n, t: m.t, seat, dice: s.dice };
  switch (m.t) {
    case 'resign': return won(s, other(seat), 'resign');
    case 'roll': return rolled(s, seat, (s.next?.length ? s.next.shift() : null) ?? [die(rng), die(rng)]); // next: lessons prepare their dice
    case 'double': return Object.assign(s, { phase: 'answer', turn: other(seat) });
    case 'drop': return won(s, other(seat), 'drop');
    case 'take': return Object.assign(s, { cube: { value: s.cube.value * 2, owner: seat }, phase: 'roll', turn: other(seat) });
    case 'undo': return Object.assign(s, { men: s.before, unused: fan(s.dice), trail: [] });
    case 'done': return pass(s);
  }
  let b = boardOf(s, seat);
  for (const [from, to, d] of routes(b, s.unused)[m.from][m.to]) { s.last.hit ||= to > 0 && b[1][25 - to] > 0; b = step(b, from, to); s.unused = rest(s.unused, d); }
  Object.assign(s.last, { from: m.from, to: m.to });
  s.trail.push([m.from, m.to]);
  s.men = seat ? [b[1], b[0]] : b;
  if (b[0][0] < 15) return s;
  return won(s, seat, 'off', b[1][0] ? 1 : b[1].some((k, p) => k && p > 18) ? 3 : 2); // nothing off yet: a gammon, or a backgammon if someone is still far behind
}
export const view = ({ next, ...s }) => s;
export const bot = think;

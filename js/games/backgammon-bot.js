// The computer's judgement: a small neural network that learned by playing against itself. It sees a board just after someone moved and says
// how likely that player is to win, to win a gammon (double), and to lose one. Everything else is trying moves and asking it.
import { WEIGHTS } from './backgammon-net.js';

export const INPUTS = 199, HIDDEN = 48;
export function look([me, them]) { // what the network sees: [[input, strength], ...]
  const out = [[198, 1]];
  let far = 0;
  for (const [men, at] of [[me, 0], [them, 99]]) {
    let pips = men[25] * 25, back = men[25] ? 25 : 0;
    for (let p = 1; p < 25; p++) {
      const n = men[p], i = at + p * 4 - 4;
      if (!n) continue;
      pips += n * p;
      if (p > back) back = p;
      out.push([i, 1]);
      if (n > 1) out.push([i + 1, 1]);
      if (n > 2) out.push([i + 2, 1]);
      if (n > 3) out.push([i + 3, (n - 3) / 2]);
    }
    if (men[25]) out.push([at + 96, men[25] / 2]);
    if (men[0]) out.push([at + 97, men[0] / 15]);
    out.push([at + 98, pips / 100]);
    far += back;
  }
  if (far < 25) out[0][1] = -1; // they have passed each other: now it's only a race
  return out;
}
const squash = x => 1 / (1 + Math.exp(-x));
export function ask(net, seen, hidden = new Float64Array(HIDDEN + 1)) { // [win, win a gammon, lose a gammon]
  hidden.fill(0);
  for (const [i, x] of seen) for (let h = 0, k = i * HIDDEN; h < HIDDEN; h++, k++) hidden[h] += net[k] * x;
  for (let h = 0; h < HIDDEN; h++) hidden[h] = squash(hidden[h]);
  hidden[HIDDEN] = 1;
  return [0, 1, 2].map(o => { let sum = 0; for (let h = 0, k = INPUTS * HIDDEN + o * (HIDDEN + 1); h <= HIDDEN; h++, k++) sum += net[k] * hidden[h]; return squash(sum); });
}
export const worth = ([win, gammon, lost]) => 2 * win - 1 + gammon - lost; // in points, from -2 to 2
export const flip = ([win, gammon, lost]) => [1 - win, lost, gammon];

const KEY = Array.from({ length: 52 }, (_, i) => Math.floor((Math.sin(i * 78.233 + 1) * 43758.5453 % 1 + 1) * 2 ** 43)); // positions as one number, to skip the ones we've had
export const fan = ([a, b]) => a === b ? [a, a, a, a] : [a, b]; // doubles are played four times
export function plays(board, dice) { // every position you can end up in: [mine, theirs, the first from, its to, its die]
  const me = [...board[0]], them = [...board[1]], two = dice.length === 2 && dice[0] !== dice[1], seen = new Set();
  let out = [], deep = 0, key = 0, first;
  const walk = (dice, used, below) => {
    if (used > deep) { deep = used; out = []; }
    if (used && used === deep && !seen.has(key * 5 + used)) { seen.add(key * 5 + used); out.push([me.slice(), them.slice(), ...first]); }
    if (used === dice.length) return;
    const d = dice[used];
    let high = 25;
    while (!me[high]) high--;
    for (let from = high === 25 ? 25 : Math.min(below, high); from > (high === 25 ? 24 : 0); from--) { // from the bar first
      const to = Math.max(0, from - d), hit = to && them[25 - to];
      if (!me[from] || hit > 1 || (!to && (high > 6 || (from < d && from < high)))) continue;
      me[from]--; me[to]++;
      if (hit) { them[25 - to] = 0; them[25]++; }
      const old = key;
      key += KEY[to] - KEY[from] + (hit ? KEY[51] - KEY[51 - to] : 0);
      if (!used) first = [from, to, d];
      if (me[0] === 15) { out = [[me.slice(), them.slice(), ...first]]; deep = 9; } else if (deep < 9) walk(dice, used + 1, two ? 24 : from);
      key = old;
      if (hit) { them[25 - to] = 1; them[25]--; }
      me[from]++; me[to]--;
    }
  };
  walk(dice, 0, 24);
  if (two) { walk([dice[1], dice[0]], 0, 24); if (deep === 1) out = out.filter(o => o[4] === Math.max(...out.map(x => x[4]))); }
  return out;
}

// ---------- deciding ----------
const bytes = Uint8Array.from(atob(WEIGHTS), c => c.charCodeAt(0));
export const NET = Float64Array.from(new Int16Array(bytes.buffer), x => x / 1500);
const chances = b => b[0][0] === 15 ? [1, b[1][0] ? 0 : 1, 0] : ask(NET, look(b)); // for b[0], who just moved
const ROLLS = [1, 2, 3, 4, 5, 6].flatMap(a => [1, 2, 3, 4, 5, 6].slice(0, a).map(b => [[a, b], a === b ? 1 : 2]));
const best = (b, dice) => { let top = -9, out; for (const p of plays(b, dice)) { const c = chances(p), v = worth(c); if (v > top) [top, out] = [v, c]; } return out ?? chances(b); };
export function soon(b) { // for b[0], who is about to roll: every roll, played well
  const sum = [0, 0, 0];
  for (const [roll, times] of ROLLS) best(b, fan(roll)).forEach((c, i) => { sum[i] += c * times / 36; });
  return sum;
}
export function rate(b, dice, deep = 0) { // all your plays, best first, as [value, play]. deep: how many of them to look at one roll further
  const all = plays(b, dice).map(p => [worth(chances(p)), p]).sort((x, y) => y[0] - x[0]);
  return [...all.slice(0, deep).map(([, p]) => [p[0][0] === 15 ? worth(chances(p)) : -worth(soon([p[1], p[0]])), p]).sort((x, y) => y[0] - x[0]), ...all.slice(deep)];
}

// How likely you are to win a match when you still need `mine` points and they need `theirs` (a well-known rule of thumb).
const match = (mine, theirs) => mine <= 0 ? 1 : theirs <= 0 ? 0 : .5 + Math.sign(theirs - mine) * .85 * Math.abs(theirs - mine) / (Math.max(mine, theirs) + 6);
export function cube(s, seat, [win, gammon, lost]) { // should `seat`, about to roll, double? And should the other one take?
  const stake = s.cube.value, after = n => match(s.rules.target - s.score[seat] - Math.max(n, 0), s.rules.target - s.score[1 - seat] + Math.min(n, 0));
  const play = (w, n) => (w - gammon) * after(n) + gammon * after(2 * n) + (1 - w - lost) * after(-n) + lost * after(-2 * n), drop = after(stake), own = .035; // own: what it's worth to have the cube on your side
  const close = play(win + .09 - own, 2 * stake) >= drop, good = play(win, stake) > drop; // close: soon they would drop. good: better to play on for a gammon
  return { double: !good && (close || after(-stake) === 0), take: play(win - own, 2 * stake) <= drop };
}

const ERROR = { easy: .3, normal: .07, hard: 0 };
export function bot(v, seat, rng = Math.random) {
  const off = ERROR[v.rules.level] ?? 0, slip = () => (rng() + rng() - 1) * off, b = [v.men[seat], v.men[1 - seat]];
  if (v.phase === 'roll' || v.phase === 'answer') {
    const mover = v.phase === 'roll' ? seat : 1 - seat, dead = v.phase === 'roll' && (v.rules.cube !== 'on' || v.crawford === 'now' || v.cube.owner === 1 - seat || v.score[seat] + v.cube.value >= v.rules.target);
    if (dead) return { t: 'roll' };
    const [win, ...more] = soon([v.men[mover], v.men[1 - mover]]), say = cube(v, mover, [win + slip() / 2, ...more]);
    return { t: v.phase === 'roll' ? say.double ? 'double' : 'roll' : say.take ? 'take' : 'drop' };
  }
  if (v.phase === 'stuck') return { t: 'next' };
  const top = rate(b, v.unused, off ? 0 : 5).map(([value, p]) => [value + slip(), p]).sort((x, y) => y[0] - x[0])[0];
  return top ? { t: 'move', from: top[1][2], to: top[1][3] } : { t: 'done' };
}

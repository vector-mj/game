// Gin Rummy: ten cards, knock on ten or less, 25 for gin or an undercut, first to 100. Knock limit and target can change.
// Up to four can play (with more, too few cards are left to draw from), four with 7 cards each. Whoever knocks collects the difference from everyone, unless somebody has as little or less.
import { suitOf, rankOf, shuffle, same } from './tricks.js';

const BONUS = 25, REUSE = 3;
const worth = c => Math.min(rankOf(c), 10);
const sum = cards => cards.reduce((n, c) => n + worth(c), 0);
const without = (cards, ...gone) => cards.filter(c => !gone.includes(c));

function possibleMelds(cards) {
  const out = [];
  for (let r = 1; r <= 13; r++) {
    const set = cards.filter(c => rankOf(c) === r);
    if (set.length >= 3) out.push(set);
    if (set.length === 4) set.forEach(c => out.push(without(set, c)));
  }
  for (const c of cards) { // runs of 3, 4 or 5 starting at c; longer ones are two of these
    const run = [c];
    while (run.length < 5 && rankOf(run.at(-1)) < 13 && cards.includes(run.at(-1) + 1)) {
      run.push(run.at(-1) + 1);
      if (run.length >= 3) out.push([...run]);
    }
  }
  return out;
}

// The layout with the least deadwood. `trim` lets a defender lay cards off first.
export function arrange(cards, trim = dead => dead) {
  const options = possibleMelds(cards);
  let best = null;
  (function search(from, left, melds) {
    const dead = trim(left), points = sum(dead);
    if (!best || points < best.points) best = { melds, dead, laid: without(left, ...dead), points };
    for (let i = from; i < options.length; i++) {
      if (options[i].every(c => left.includes(c))) search(i + 1, without(left, ...options[i]), [...melds, options[i]]);
    }
  })(0, cards, []);
  return best;
}

function fits(c, meld) {
  const ranks = meld.map(rankOf);
  if (ranks[0] === ranks[1]) return rankOf(c) === ranks[0];
  return suitOf(c) === suitOf(meld[0]) && (rankOf(c) === Math.min(...ranks) - 1 || rankOf(c) === Math.max(...ranks) + 1);
}

function layOff(dead, melds) {
  const open = melds.map(m => [...m]);
  let left = dead;
  for (let found = true; found;) {
    found = false;
    for (const c of left) {
      const meld = open.find(m => fits(c, m));
      if (meld) { meld.push(c); left = without(left, c); found = true; break; }
    }
  }
  return left;
}

export const cardsFor = players => players < 4 ? 10 : 7;
export const setup = (game, rng = Math.random, players = 2, rules) =>
  deal({ game, players, rules: { target: 100, knock: 10, ...rules }, score: Array(players).fill(0), round: 0, events: 0, dealer: rng() * players | 0 }, rng);
const next = (s, seat) => (seat + 1) % s.players;

function deal(s, rng) {
  const stock = shuffle([...Array(52).keys()], rng);
  return Object.assign(s, {
    hands: Array.from({ length: s.players }, () => stock.splice(0, cardsFor(s.players))), pile: stock.splice(0, 1), stock,
    phase: 'upcard', turn: next(s, s.dealer), passes: 0, reused: 0, taken: null, last: null, result: null, round: s.round + 1,
  });
}

export function moves(s, seat) {
  if (s.phase === 'handover') return [{ t: 'next' }];
  if (s.phase === 'over' || seat !== s.turn) return [];
  if (s.phase === 'upcard') return [{ t: 'draw', from: 'pile' }, { t: 'pass' }];
  if (s.phase === 'draw') return [{ t: 'draw', from: 'stock' }, ...(s.passes === s.players ? [] : [{ t: 'draw', from: 'pile' }])];
  const hand = s.hands[seat], out = without(hand, s.taken); // a card taken from the pile can't go straight back
  return [
    ...out.map(card => ({ t: 'discard', card })),
    ...out.filter(card => arrange(without(hand, card)).points <= s.rules.knock).map(card => ({ t: 'knock', card })),
  ];
}
export const legal = (s, seat, m) => moves(s, seat).some(x => same(x, m));

export function apply(s, seat, m, rng) {
  if (!legal(s, seat, m)) throw Error('illegal move');
  if (m.t === 'next') return deal(s, rng);
  s.last = { n: ++s.events, t: m.t, seat, from: m.from };
  if (m.t === 'pass') {
    s.turn = next(s, seat);
    if (++s.passes === s.players) s.phase = 'draw'; // everyone refused the upcard: the first player draws from the stock
    return s;
  }
  if (m.t === 'draw') {
    const card = s[m.from].pop();
    s.hands[seat].push(card);
    s.taken = m.from === 'pile' ? card : null;
    s.phase = 'discard';
    s.passes = 0;
    return s;
  }
  s.hands[seat] = without(s.hands[seat], m.card);
  s.pile.push(m.card);
  s.taken = null;
  s.turn = next(s, seat);
  s.phase = 'draw';
  if (m.t === 'knock') finish(s, seat);
  else if (s.stock.length <= 2) {
    if (s.players === 2 || s.reused === REUSE) end(s, { winner: null, points: 0, why: 'stock' });
    else { // a bigger table gets there too soon, so the discards are used again, but not for ever: players can block each other
      s.reused++;
      s.stock.unshift(...shuffle(s.pile.splice(0, s.pile.length - 1), rng));
    }
  }
  return s;
}

function finish(s, knocker) {
  const mine = arrange(s.hands[knocker]), gin = mine.points === 0;
  const shown = s.hands.map((h, i) => i === knocker ? mine : arrange(h, gin ? undefined : dead => layOff(dead, mine.melds)));
  const others = s.hands.map((_, k) => (knocker + 1 + k) % s.players).slice(0, -1), low = others.reduce((a, b) => shown[b].points < shown[a].points ? b : a);
  const caught = !gin && shown[low].points <= mine.points;
  end(s, {
    winner: caught ? low : knocker, why: gin ? 'gin' : caught ? 'undercut' : 'knock', knocker, shown,
    points: (caught ? mine.points - shown[low].points : others.reduce((sum, i) => sum + shown[i].points - mine.points, 0)) + (gin || caught ? BONUS : 0),
  });
}

function end(s, result) {
  s.result = result;
  s.dealer = next(s, s.dealer);
  if (result.winner !== null) s.score[result.winner] += result.points;
  s.phase = Math.max(...s.score) >= s.rules.target ? 'over' : 'handover';
}

export const view = (s, seat) => ({
  ...s,
  stock: s.stock.length,
  hands: s.hands.map((h, i) => i === seat || s.result?.shown ? [...h] : h.map(() => null)),
});

export function bot(v, seat) {
  const hand = v.hands[seat], opts = moves(v, seat);
  if (opts.length < 2) return opts[0];
  if (v.phase !== 'discard') {
    const useful = arrange([...hand, v.pile.at(-1)]).melds.flat().includes(v.pile.at(-1));
    return opts.find(m => (m.from === 'pile') === useful);
  }
  const left = new Map(hand.map(c => [c, arrange(without(hand, c)).points]));
  const best = opts.filter(m => m.t === 'discard')
    .reduce((a, b) => left.get(b.card) - worth(b.card) / 100 < left.get(a.card) - worth(a.card) / 100 ? b : a);
  const points = left.get(best.card);
  return points <= Math.min(5, v.rules.knock) || (points <= v.rules.knock && v.stock < 20) ? { t: 'knock', card: best.card } : best;
}

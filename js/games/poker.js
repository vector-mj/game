// No-limit Texas Hold'em, played until one player has every chip.
// turn is -1 while nobody has a decision: the table then moves on by itself with { t: 'next' } from seat -1.
import { suitOf, rankOf, shuffle } from './tricks.js';

const DECK = [...Array(52).keys()], SIZE = 15 ** 5;
const NAMES = ['high card', 'a pair', 'two pair', 'three of a kind', 'a straight', 'a flush', 'a full house', 'four of a kind', 'a straight flush'];
const sum = a => a.reduce((n, x) => n + x, 0);
const seats = (s, test) => s.stacks.map((_, i) => i).filter(test);

// ---------- hand strength ----------
const high = c => rankOf(c) === 1 ? 14 : rankOf(c);
function straight(ranks) {
  const has = new Set(ranks);
  if (has.has(14)) has.add(1);
  for (let top = 14; top >= 5; top--) if ([0, 1, 2, 3, 4].every(i => has.has(top - i))) return top;
  return 0;
}
// The best five of up to seven cards as one number. Bigger wins, equal splits.
export function evaluate(cards) {
  const down = (a, b) => b - a, ranks = cards.map(high).sort(down);
  const suit = [0, 1, 2, 3].find(x => cards.filter(c => suitOf(c) === x).length >= 5);
  const flush = suit === undefined ? [] : cards.filter(c => suitOf(c) === suit).map(high).sort(down);
  const [[n, a], [m, b] = [0, 0]] = [...new Set(ranks)].map(r => [ranks.filter(x => x === r).length, r]).sort((x, y) => y[0] - x[0] || y[1] - x[1]);
  const rest = (count, ...used) => ranks.filter(r => !used.includes(r)).slice(0, count);
  const hand = straight(flush) ? [8, straight(flush)]
    : n === 4 ? [7, a, ...rest(1, a)]
    : n === 3 && m >= 2 ? [6, a, b]
    : flush.length ? [5, ...flush.slice(0, 5)]
    : straight(ranks) ? [4, straight(ranks)]
    : n === 3 ? [3, a, ...rest(2, a)]
    : n === 2 && m === 2 ? [2, a, b, ...rest(1, a, b)]
    : n === 2 ? [1, a, ...rest(3, a)] : [0, ...ranks.slice(0, 5)];
  return Array.from({ length: 6 }, (_, i) => hand[i] ?? 0).reduce((total, x) => total * 15 + x, 0);
}
const WORDS = [, , 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
export function nameOf(value) {
  const kind = value / SIZE | 0, top = WORDS[(value / 15 ** 4 | 0) % 15];
  return kind === 0 ? `${top} high` : kind === 1 ? `a pair of ${top}${top === 'six' ? 'es' : 's'}` : kind === 8 && top === 'ace' ? 'a royal flush' : NAMES[kind];
}

// ---------- the table ----------
export function setup(game, rng = Math.random, players = 6, rules) {
  const s = { game, players, rules: { chips: 1000, blind: 20, rise: 10, ...rules }, round: 0, events: 0, dealer: rng() * players | 0 };
  return deal(Object.assign(s, { stacks: Array(players).fill(s.rules.chips), place: Array(players).fill(0) }), rng);
}

function pay(s, seat, n) {
  n = Math.min(n, s.stacks[seat]);
  s.stacks[seat] -= n;
  s.bets[seat] += n; // this betting round
  s.put[seat] += n;  // this whole hand
}

function deal(s, rng) {
  const after = i => { do i = (i + 1) % s.players; while (!s.stacks[i]); return i; };
  const stock = shuffle([...DECK], rng), zeros = () => Array(s.players).fill(0), dealer = after(s.dealer);
  Object.assign(s, {
    dealer, stock, board: [], muck: [], hands: s.stacks.map(n => n ? stock.splice(0, 2) : []), folded: s.stacks.map(n => !n),
    bets: zeros(), put: zeros(), acted: s.stacks.map(() => false), phase: 'play', open: false, last: null, result: null, round: s.round + 1,
  });
  s.blind = s.rules.blind * 2 ** (s.rules.rise ? (s.round - 1) / s.rules.rise | 0 : 0);
  const small = s.stacks.filter(Boolean).length === 2 ? dealer : after(dealer), big = after(small);
  pay(s, small, s.blind / 2);
  pay(s, big, s.blind);
  s.bet = s.raise = s.blind; // what to match, and the smallest amount to raise by
  s.turn = big;
  return advance(s);
}

// Give the turn to the next player with a decision, or move the hand on.
function advance(s) {
  const live = seats(s, i => !s.folded[i]), able = live.filter(i => s.stacks[i]);
  if (live.length === 1) return finish(s);
  const alone = able.length === 1 && s.bets[able[0]] >= Math.max(...s.bets); // everyone else is all in
  if (!alone) for (let k = 1; k <= s.players; k++) {
    const i = (s.turn + k) % s.players;
    if (able.includes(i) && (!s.acted[i] || s.bets[i] < s.bet)) { s.turn = i; return s; }
  }
  if (able.length > 1) return street(s);
  Object.assign(s, { phase: 'run', open: true, turn: -1 }); // no more betting: hands face up, then the rest of the board
  return s;
}

function street(s) {
  s.bets.fill(0);
  if (s.board.length === 5) return finish(s);
  s.board.push(...s.stock.splice(0, s.board.length ? 1 : 3));
  if (s.phase === 'run') return s;
  s.bet = 0;
  s.raise = s.blind;
  s.acted.fill(false);
  s.turn = s.dealer;
  return advance(s);
}

function finish(s) {
  const live = seats(s, i => !s.folded[i]), shown = live.length > 1, won = Array(s.players).fill(0);
  const value = s.hands.map((h, i) => shown && live.includes(i) ? evaluate([...h, ...s.board]) : 0);
  const left = i => (i - s.dealer - 1 + s.players) % s.players; // odd chips go to the first winner after the dealer
  let below = 0;
  for (const level of [...new Set(live.map(i => s.put[i]))].sort((a, b) => a - b)) { // main pot, then side pots
    const pot = sum(s.put.map(x => Math.max(0, Math.min(x, level) - below)));
    const rivals = live.filter(i => s.put[i] >= level), best = Math.max(...rivals.map(i => value[i]));
    const winners = rivals.filter(i => value[i] === best).sort((a, b) => left(a) - left(b));
    const alone = s.put.filter(x => x > below).length === 1; // a bet nobody could match simply comes back
    winners.forEach((i, k) => {
      const share = (pot / winners.length | 0) + (k < pot % winners.length ? 1 : 0);
      s.stacks[i] += share;
      if (!alone) won[i] += share;
    });
    below = level;
  }
  const standing = seats(s, i => s.stacks[i] > 0);
  live.filter(i => !s.stacks[i]).forEach(i => { s.place[i] = standing.length + 1; });
  s.result = { won, shown, value };
  s.put.fill(0);
  s.bets.fill(0);
  s.phase = standing.length === 1 ? 'over' : 'handover';
  s.turn = standing.length === 1 ? standing[0] : -1;
  return s;
}

// What a player may do: how much it costs to stay in, and how far they can raise to.
export function terms(s, seat) {
  const all = s.bets[seat] + s.stacks[seat], rivals = seats(s, i => i !== seat && !s.folded[i] && s.stacks[i] > 0);
  return {
    owed: Math.min(s.bet - s.bets[seat], s.stacks[seat]), min: Math.min(all, s.bet + s.raise), max: all,
    canRaise: !s.acted[seat] && all > s.bet && rivals.length > 0, // a short all-in doesn't reopen the betting
  };
}

export function legal(s, seat, m) {
  if (m?.t === 'next') return s.turn === -1 && seat === -1;
  if (s.phase !== 'play' || seat !== s.turn) return false;
  const { owed, min, max, canRaise } = terms(s, seat);
  return m?.t === 'fold' || (m?.t === 'check' && !owed) || (m?.t === 'call' && owed > 0)
    || (m?.t === 'raise' && canRaise && Number.isInteger(m.to) && m.to >= min && m.to <= max);
}

export function apply(s, seat, m, rng) {
  if (!legal(s, seat, m)) throw Error('illegal move');
  if (m.t === 'next') return s.phase === 'run' ? street(s) : deal(s, rng);
  const opened = s.bet > 0;
  if (m.t === 'fold') {
    s.folded[seat] = true;
    s.muck.push(...s.hands[seat].splice(0));
  }
  if (m.t === 'call') pay(s, seat, s.bet - s.bets[seat]);
  if (m.t === 'raise') {
    const by = m.to - s.bet;
    pay(s, seat, m.to - s.bets[seat]);
    s.bet = m.to;
    if (by >= s.raise) { s.raise = by; s.acted.fill(false); }
  }
  s.acted[seat] = true;
  s.last = { n: ++s.events, t: m.t === 'raise' && !opened ? 'bet' : m.t, seat, to: s.bets[seat], allIn: !s.stacks[seat] && m.t !== 'fold' };
  return advance(s);
}

export const view = (s, seat) => ({
  ...s,
  stock: s.stock.length,
  muck: s.muck.map(() => null),
  hands: s.hands.map((h, i) => i === seat || s.open || s.result?.shown ? [...h] : h.map(() => null)),
});

// ---------- computer player: deals out the unseen cards many times and counts how often it wins ----------
export function chance(hand, board, rivals, rng = Math.random, tries = 160) {
  const unseen = DECK.filter(c => !hand.includes(c) && !board.includes(c)), need = 5 - board.length + rivals * 2;
  let wins = 0;
  for (let t = 0; t < tries; t++) {
    for (let i = 0; i < need; i++) {
      const j = i + (rng() * (unseen.length - i) | 0);
      [unseen[i], unseen[j]] = [unseen[j], unseen[i]];
    }
    const all = [...board, ...unseen.slice(rivals * 2, need)], mine = evaluate([...hand, ...all]);
    let ties = 1;
    for (let r = 0; r < rivals && ties; r++) {
      const theirs = evaluate([unseen[r * 2], unseen[r * 2 + 1], ...all]);
      if (theirs > mine) ties = 0; else if (theirs === mine) ties++;
    }
    if (ties) wins += 1 / ties;
  }
  return wins / tries;
}

export function bot(v, seat, rng = Math.random) {
  const { owed, min, max, canRaise } = terms(v, seat), rivals = seats(v, i => i !== seat && !v.folded[i]).length;
  const pot = sum(v.put), win = chance(v.hands[seat], v.board, rivals, rng), fair = 1 / (rivals + 1);
  const worth = win - (owed > v.blind ? .05 + .1 * owed / (pot + owed) : 0); // someone betting big holds better than random cards
  const mood = rng(), size = pot * (.45 + rng() * .5) + v.bet;
  const raise = canRaise && (worth > fair + (1 - fair) * .34 ? mood < .8 : !owed && mood < .09); // value, or now and then a bluff
  if (raise) {
    const to = Math.round(size / (v.blind / 2)) * (v.blind / 2);
    return { t: 'raise', to: Math.round(to > max * .7 ? max : Math.min(max, Math.max(min, to))) };
  }
  if (!owed) return { t: 'check' };
  return worth > owed / (pot + owed) + .03 ? { t: 'call' } : { t: 'fold' };
}

// Russian Bluff: 36 cards, six up to Ace, or two such packs for a big table. The leader names a rank and everyone after must claim the same one.
import { rankOf, shuffle } from './tricks.js';

export const RANKS = [6, 7, 8, 9, 10, 11, 12, 13, 1];
const DECK = [...Array(52).keys()].filter(c => RANKS.includes(rankOf(c)));
export const packsFor = players => players > 5 ? 2 : 1;

export const setup = (game, rng = Math.random, players = 4, rules) =>
  deal({ game, players, packs: packsFor(players), rules: { target: 3, most: 4, ...rules }, score: Array(players).fill(0), round: 0, events: 0, turn: rng() * players | 0 }, rng);

function deal(s, rng) {
  const hands = Array.from({ length: s.players }, () => []);
  const cards = [...DECK, ...(s.packs > 1 ? DECK.map(c => c + 52) : [])];
  shuffle(cards, rng).forEach((c, i) => hands[i % s.players].push(c));
  // stack: face down on the table. put: who played last and how many. out: cards gone for good.
  return Object.assign(s, { hands, stack: [], put: null, rank: null, out: [], phase: 'play', last: null, result: null, round: s.round + 1 });
}

export function legal(s, seat, m) {
  if (m?.t === 'next') return s.phase === 'handover';
  if (s.phase !== 'play' || seat !== s.turn) return false;
  if (m?.t === 'believe' || m?.t === 'doubt') return !!s.put;
  return m?.t === 'put' && Array.isArray(m.cards) && m.cards.length >= 1 && m.cards.length <= s.rules.most
    && new Set(m.cards).size === m.cards.length && m.cards.every(c => s.hands[seat].includes(c))
    && (s.put ? m.rank === s.rank : RANKS.includes(m.rank));
}

export function apply(s, seat, m, rng) {
  if (!legal(s, seat, m)) throw Error('illegal move');
  if (m.t === 'next') return deal(s, rng);
  const before = s.put, next = (seat + 1) % s.players;

  if (m.t === 'put') {
    s.hands[seat] = s.hands[seat].filter(c => !m.cards.includes(c));
    s.stack.push(...m.cards);
    s.rank = m.rank;
    s.put = { seat, count: m.cards.length };
    s.last = { n: ++s.events, t: 'put', seat, count: m.cards.length, rank: m.rank };
    s.turn = next;
    if (before && !s.hands[before.seat].length) win(s, before.seat); // nobody questioned their last cards
    return s;
  }

  // "Believe" or "don't believe": turn over the last cards played. A correct "believe" removes the stack;
  // otherwise whoever was wrong (or caught) takes it. Being right earns the lead.
  const cards = s.stack.slice(-before.count), honest = cards.every(c => rankOf(c) === s.rank);
  const right = (m.t === 'believe') === honest;
  const taker = !right ? seat : honest ? null : before.seat;
  s.last = { n: ++s.events, t: m.t, seat, from: before.seat, cards, honest, taker, rank: s.rank, size: s.stack.length };
  (taker === null ? s.out : s.hands[taker]).push(...s.stack);
  s.stack = [];
  s.put = s.rank = null;
  s.turn = right ? seat : next;
  if (!s.hands[before.seat].length) win(s, before.seat);
  return s;
}

function win(s, seat) {
  s.score[seat]++;
  s.result = { winner: seat };
  s.turn = seat;
  s.phase = s.score[seat] >= s.rules.target ? 'over' : 'handover';
}

export const view = (s, seat) => ({
  ...s,
  stack: s.stack.map(() => null),
  out: s.out.map(() => null),
  hands: s.hands.map((h, i) => i === seat ? [...h] : h.map(() => null)),
});

export function bot(v, seat, rng = Math.random) {
  const hand = v.hands[seat], of = r => hand.filter(c => rankOf(c) === r);
  if (!v.put) {
    const rank = RANKS.reduce((a, b) => of(b).length > of(a).length ? b : a);
    return { t: 'put', cards: of(rank).slice(0, v.rules.most), rank };
  }
  const mine = of(v.rank), finishing = !v.hands[v.put.seat].length;
  const impossible = v.stack.length + mine.length > 4 * v.packs; // more claimed than exist
  const doubt = impossible ? .9 : finishing ? .6 : .06 + .1 * v.put.count + .04 * v.stack.length;
  if (rng() < doubt) return { t: 'doubt' };
  if (finishing) return { t: 'believe' }; // saying nothing would hand them the round
  if (mine.length) return { t: 'put', cards: mine.slice(0, v.rules.most), rank: v.rank };
  if (rng() < .15) return { t: 'believe' };
  const odd = hand.reduce((a, b) => of(rankOf(b)).length < of(rankOf(a)).length ? b : a);
  return { t: 'put', cards: [odd], rank: v.rank };
}

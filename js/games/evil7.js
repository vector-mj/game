// Evil 7: match the suit or rank on the pile, first to empty their hand wins the round.
// 7 = next player draws two (7s add up), 8 = play again, 10 = reverse, Ace = skip,
// Jack = play on anything and name a suit, 2 = another player takes a card from your hand.
import { suitOf, rankOf, shuffle, same } from './tricks.js';

const SPECIAL = [1, 2, 7, 8, 10, 11];
const PENALTY = { 1: 11, 11: 20, 12: 3, 13: 4 }; // everything else costs its own number
export const penalty = c => PENALTY[rankOf(c)] ?? rankOf(c);

export const packsFor = (players, hand = 7) => players * hand > 36 ? 2 : 1;

export const setup = (game, rng = Math.random, players = 4, rules) =>
  deal({ game, players, rules: { target: 100, hand: 7, ...rules }, score: Array(players).fill(0), round: 0, events: 0, dealer: rng() * players | 0 }, rng);

function deal(s, rng) {
  const { hand } = s.rules, stock = shuffle([...Array(52 * packsFor(s.players, hand)).keys()], rng);
  const hands = Array.from({ length: s.players }, () => stock.splice(0, hand));
  const pile = stock.splice(stock.findIndex(c => !SPECIAL.includes(rankOf(c))), 1);
  const dealer = (s.dealer + 1) % s.players;
  return Object.assign(s, {
    hands, stock, pile, dealer, turn: (dealer + 1) % s.players, dir: 1, suit: suitOf(pile[0]),
    owe: 0, again: false, drew: false, phase: 'play', last: null, result: null, round: s.round + 1,
  });
}

const step = (s, seat, n = 1) => (seat + s.dir * n + s.players * n) % s.players;

export function moves(s, seat) {
  if (s.phase === 'handover') return [{ t: 'next' }];
  if (s.phase === 'over' || seat !== s.turn) return [];
  if (s.phase === 'give') return s.hands.map((_, to) => ({ t: 'give', to })).filter(m => m.to !== seat);
  const top = rankOf(s.pile.at(-1));
  const fits = c => s.owe ? rankOf(c) === 7 : rankOf(c) === 11 || rankOf(c) === top || suitOf(c) === s.suit;
  const plays = s.hands[seat].filter(fits).flatMap(card => rankOf(card) === 11
    ? [0, 1, 2, 3].map(suit => ({ t: 'play', card, suit })) : [{ t: 'play', card }]);
  return [...plays, { t: s.drew ? 'pass' : 'draw' }];
}
export const legal = (s, seat, m) => moves(s, seat).some(x => same(x, m));

function take(s, seat, n, rng) {
  while (n--) {
    if (!s.stock.length) s.stock = shuffle(s.pile.splice(0, s.pile.length - 1), rng); // all but the top card
    if (s.stock.length) s.hands[seat].push(s.stock.pop());
  }
}

export function apply(s, seat, m, rng = Math.random) {
  if (!legal(s, seat, m)) throw Error('illegal move');
  if (m.t === 'next') return deal(s, rng);
  s.last = { n: ++s.events, t: m.t, seat, card: m.card, suit: m.suit, to: m.to };
  const endTurn = (n = 1) => { s.drew = s.again = false; s.turn = step(s, seat, n); };

  if (m.t === 'pass') endTurn();
  if (m.t === 'draw') {
    const forced = s.owe || s.again; // a 7 you can't answer, or an 8 you can't cover, also ends your turn
    s.last.count = s.owe || 1;
    take(s, seat, s.last.count, rng);
    s.owe = 0;
    s.drew = true;
    if (forced || moves(s, seat).length === 1) endTurn();
  }
  if (m.t === 'give') {
    const hand = s.hands[seat];
    s.hands[m.to].push(...hand.splice(rng() * hand.length | 0, 1));
    s.phase = 'play';
    endTurn();
    if (!hand.length) finish(s, seat, 1);
  }
  if (m.t === 'play') {
    const rank = rankOf(m.card);
    s.hands[seat].splice(s.hands[seat].indexOf(m.card), 1);
    s.pile.push(m.card);
    s.suit = m.suit ?? suitOf(m.card);
    if (!s.hands[seat].length && rank !== 8) { // an 8 must be covered, so it can't be your last card
      finish(s, seat, rank === 11 ? 2 : 1);
    } else if (rank === 8) {
      s.again = true;
      s.drew = false;
    } else if (rank === 2) {
      s.phase = 'give';
    } else {
      if (rank === 7) s.owe += 2;
      if (rank === 10) s.dir = -s.dir;
      endTurn(rank === 1 ? 2 : 1);
    }
  }
  return s;
}

function finish(s, winner, times) { // going out on a Jack doubles everyone else's penalty
  const lost = s.hands.map(h => times * h.reduce((n, c) => n + penalty(c), 0));
  lost.forEach((n, i) => { s.score[i] += n; });
  s.result = { winner, lost, doubled: times === 2 };
  s.phase = Math.max(...s.score) >= s.rules.target ? 'over' : 'handover'; // lowest total wins the match
}

export const view = (s, seat) => ({
  ...s,
  stock: s.stock.length,
  hands: s.hands.map((h, i) => i === seat ? [...h] : h.map(() => null)),
});

export function bot(v, seat) {
  const opts = moves(v, seat), hand = v.hands[seat];
  const size = i => v.hands[i].length, held = suit => hand.filter(c => suitOf(c) === suit).length;
  if (v.phase === 'give') return opts.reduce((a, b) => size(b.to) < size(a.to) ? b : a);
  const threatened = size(step(v, seat)) <= 2;
  const value = m => {
    if (m.t !== 'play') return 0;
    const rank = rankOf(m.card);
    if (rank === 11) return 1 + held(m.suit) / 10; // keep Jacks for when nothing else fits
    if (rank === 8) return held(suitOf(m.card)) > 1 ? 7 : .5;
    if (rank === 2) return 6;
    if ([7, 1, 10].includes(rank)) return threatened ? 9 : 4;
    return 5 + held(suitOf(m.card)) / 10;
  };
  return opts.reduce((a, b) => value(b) > value(a) ? b : a);
}

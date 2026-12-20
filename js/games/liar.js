// Russian Bluff, seven-card style. Every card you put down is meant to be the round's main symbol.
// Whoever is wrong about a bluff draws from seven cards: six numbers and one Ace, the bullet. Safe cards stay out.
// turn is -1 between rounds: the table moves on by itself.
import { suitOf, rankOf, shuffle } from './tricks.js';

const SEVEN = [0, 14, 15, 16, 17, 18, 19].map(c => c + 156); // an Ace and 2 to 7, numbered apart from the cards in play
const load = rng => shuffle([...SEVEN], rng);
export const isBullet = c => rankOf(c) === 1;

export function setup(game, rng = Math.random, players = 2, rules) {
  const s = { game, players, rules: { aces: 3, hand: 5, most: 3, ...rules }, score: Array(players).fill(0), round: 0, events: 0, seven: load(rng) };
  return deal(Object.assign(s, { turn: rng() * players | 0 }), rng);
}

const alive = (s, seat) => -s.score[seat] < s.rules.aces;
const after = (s, seat) => { do seat = (seat + 1) % s.players; while (!alive(s, seat)); return seat; };

function deal(s, rng = Math.random) {
  if (!s.seven.some(c => c && isBullet(c))) s.seven = load(rng); // the Ace is gone: start again with seven
  const packs = s.players * s.rules.hand > 52 ? 2 : 1, cards = shuffle([...Array(52 * packs).keys()], rng);
  return Object.assign(s, {
    hands: s.score.map((_, i) => alive(s, i) ? cards.splice(0, s.rules.hand) : []), suit: rng() * 4 | 0,
    stack: [], put: null, phase: 'play', last: null, result: null, round: s.round + 1,
  });
}

export function legal(s, seat, m) {
  if (m?.t === 'next') return s.turn === -1 && seat === -1;
  if (seat !== s.turn || s.phase === 'over') return false;
  if (s.phase === 'pick') return m?.t === 'pick' && Number.isInteger(m.at) && !!s.seven[m.at];
  if (s.put) return m?.t === 'accept' || m?.t === 'doubt';
  return m?.t === 'put' && Array.isArray(m.cards) && m.cards.length >= 1 && m.cards.length <= s.rules.most
    && new Set(m.cards).size === m.cards.length && m.cards.every(c => s.hands[seat].includes(c));
}

export function apply(s, seat, m, rng = Math.random) {
  if (!legal(s, seat, m)) throw Error('illegal move');
  if (m.t === 'next') { // whoever drew starts the next round, if they're still in
    const { seat: drew } = s.last;
    s.turn = alive(s, drew) ? drew : after(s, drew);
    return deal(s, rng);
  }
  const from = s.put?.seat;
  s.last = { n: ++s.events, t: m.t, seat, from };
  const mustDraw = loser => Object.assign(s, { phase: 'pick', turn: loser, put: null });

  if (m.t === 'put') {
    s.hands[seat] = s.hands[seat].filter(c => !m.cards.includes(c));
    s.stack.push(...m.cards);
    s.put = { seat, count: m.cards.length };
    s.last.count = m.cards.length;
    s.turn = after(s, seat);
  }
  if (m.t === 'accept') {
    if (!s.hands[from].length) { s.last.safe = true; mustDraw(seat); } // they got rid of everything unchallenged
    else s.put = null; // now it's your turn to put cards down
  }
  if (m.t === 'doubt') {
    const cards = s.stack.slice(-s.put.count), honest = cards.every(c => suitOf(c) === s.suit);
    Object.assign(s.last, { cards, honest, size: s.stack.length });
    mustDraw(honest ? seat : from);
  }
  if (m.t === 'pick') {
    const card = s.seven[m.at], hit = isBullet(card);
    s.seven[m.at] = null; // its place stays empty
    if (hit) s.score[seat]--;
    Object.assign(s.last, { card, at: m.at, hit, out: !alive(s, seat) });
    Object.assign(s, { phase: 'handover', turn: -1 });
    const left = s.score.map((_, i) => i).filter(i => alive(s, i));
    if (left.length === 1) Object.assign(s, { phase: 'over', turn: left[0], result: { winner: left[0] } });
  }
  return s;
}

export const view = (s, seat) => ({
  ...s,
  stack: s.stack.map(() => null),
  seven: s.seven.map(Boolean), // which places still hold a card
  hands: s.hands.map((h, i) => i === seat ? [...h] : h.map(() => null)),
});

export function bot(v, seat, rng = Math.random) {
  if (v.phase === 'pick') return { t: 'pick', at: shuffle(v.seven.flatMap((here, i) => here ? [i] : []), rng)[0] };
  const hand = v.hands[seat], real = hand.filter(c => suitOf(c) === v.suit);
  if (v.put) { // the more cards they claim, and the more of that symbol I hold, the less I believe it
    const last = !v.hands[v.put.seat].length;
    return { t: rng() < .12 + .2 * (v.put.count - 1) + .07 * real.length + (last ? .4 : 0) ? 'doubt' : 'accept' };
  }
  const fake = hand.filter(c => !real.includes(c));
  if (!real.length) return { t: 'put', cards: fake.slice(0, rng() < .25 ? Math.min(2, v.rules.most) : 1) };
  const cards = real.slice(0, 1 + (rng() * v.rules.most | 0));
  if (cards.length < v.rules.most && fake.length && rng() < .25) cards.push(fake[0]); // slip one in among the real ones
  return { t: 'put', cards };
}

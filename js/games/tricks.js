// Court Piece family: one engine, five games. Only card order and trump differ.
// Cards are 0..51: suit = c/13|0 (spades, hearts, clubs, diamonds), rank 1 = Ace ... 13 = King. A second pack is 52..103.
// Seats 0..3 in playing order; partners sit opposite (seat % 2 is the team).
export const suitOf = c => (c / 13 | 0) % 4;
export const rankOf = c => c % 13 + 1;

const aceHigh = r => r === 1 ? 14 : r;
// Bigger wins within a suit.
export const POWER = {
  courtpiece: aceHigh,                        // A K Q ... 2, plus trump
  notrumpace: aceHigh,                    // A K Q ... 2
  notrump: r => r,                        // K Q J ... 2 A (use aceHigh if Ace should be on top)
  lownotrump: r => r === 1 ? 0 : 14 - r,      // 2 3 4 ... K A
  lownotrumpace: r => r === 1 ? 14 : 14 - r,  // A 2 3 ... K
};

const TRICKS_TO_WIN = 7;
const DECK = [...Array(52).keys()];
const best = (list, score) => list.reduce((a, b) => score(b) > score(a) ? b : a);

export function shuffle(a, rng = Math.random) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng() * (i + 1) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// The match opens with cards dealt face up, one at a time, until someone gets an Ace. That player is the king:
// they name trump, and lead. Nobody has a decision yet, so turn is -1 and the table moves on by itself.
export function setup(game, rng = Math.random, players = 4, rules) {
  if (!Object.hasOwn(POWER, game)) throw Error('unknown game');
  const stock = shuffle([...DECK], rng), first = rng() * 4 | 0, ace = stock.findIndex(c => rankOf(c) === 1);
  return {
    game, rules: { target: 7, ...rules }, caller: (first + ace) % 4, score: [0, 0], round: 1, phase: 'draw', turn: -1,
    drawn: stock.splice(0, ace + 1).map((card, i) => ({ seat: (first + i) % 4, card })), stock,
    hands: [[], [], [], []], trump: null, trick: [], last: null, played: [], piles: [[], []], taken: [0, 0], result: null,
  };
}

const dealOut = (s, n) => s.hands.forEach(h => h.push(...s.stock.splice(0, n)));

function deal(s, rng) {
  Object.assign(s, {
    hands: [[], [], [], []], stock: shuffle([...DECK], rng), trump: null, turn: s.caller,
    phase: s.game === 'courtpiece' ? 'trump' : 'play',
    drawn: [], trick: [], last: null, played: [], piles: [[], []], taken: [0, 0], result: null, round: s.round + 1,
  });
  dealOut(s, s.phase === 'trump' ? 5 : 13); // the caller names trump from five cards
  return s;
}

function strength(s, card, led) {
  const p = POWER[s.game](rankOf(card)), suit = suitOf(card);
  return suit === s.trump ? 100 + p : suit === led ? p : -1;
}

export function winning(s, trick = s.trick) {
  const led = suitOf(trick[0].card);
  return best(trick, t => strength(s, t.card, led));
}

export function moves(s, seat) {
  if (s.phase === 'handover' || (s.phase === 'draw' && seat === -1)) return [{ t: 'next' }];
  if (seat !== s.turn || s.phase === 'over') return [];
  if (s.phase === 'trump') return [0, 1, 2, 3].map(suit => ({ t: 'trump', suit }));
  const hand = s.hands[seat];
  const follow = s.trick.length ? hand.filter(c => suitOf(c) === suitOf(s.trick[0].card)) : [];
  return (follow.length ? follow : hand).map(card => ({ t: 'play', card }));
}

export const same = (a, b) => ['t', 'card', 'suit', 'from', 'to'].every(k => a?.[k] === b?.[k]);
export const legal = (s, seat, m) => moves(s, seat).some(x => same(x, m));

// Moves arrive from other people's browsers, so anything not in moves() is rejected.
export function apply(s, seat, m, rng) {
  if (!legal(s, seat, m)) throw Error('illegal move');
  if (m.t === 'next') return deal(s, rng);
  if (m.t === 'trump') {
    s.trump = m.suit;
    s.phase = 'play';
    dealOut(s, 8);
    return s;
  }
  s.hands[seat].splice(s.hands[seat].indexOf(m.card), 1);
  s.trick.push({ seat, card: m.card });
  s.played.push(m.card);
  s.turn = (seat + 1) % 4;
  if (s.trick.length === 4) endTrick(s);
  return s;
}

function endTrick(s) {
  const { seat } = winning(s), team = seat % 2, callerTeam = s.caller % 2;
  s.last = { n: s.round * 100 + s.played.length, trick: s.trick, winner: seat };
  s.piles[team].push(...s.trick.map(t => t.card));
  s.trick = [];
  s.turn = seat;
  if (++s.taken[team] < TRICKS_TO_WIN) return;
  // A court (7-0) is worth 2, or 3 against the caller's own team.
  const points = s.taken[1 - team] ? 1 : team === callerTeam ? 2 : 3;
  s.score[team] += points;
  s.result = { team, points };
  if (team !== callerTeam) s.caller = (s.caller + 1) % 4;
  s.phase = s.score[team] >= s.rules.target ? 'over' : 'handover';
}

// What one seat is allowed to see. Only this ever leaves the host.
export const view = (s, seat) => ({
  ...s,
  stock: s.stock.length,
  hands: s.hands.map((h, i) => i === seat ? [...h] : h.map(() => null)),
});

// Plays from a view, so computer players can't peek either.
export function bot(v, seat) {
  const opts = moves(v, seat), mine = v.hands[seat];
  if (opts.length < 2) return opts[0];
  const pow = c => POWER[v.game](rankOf(c));
  const inSuit = suit => mine.filter(c => suitOf(c) === suit);
  if (v.phase === 'trump') return best(opts, m => inSuit(m.suit).reduce((n, c) => n + 10 + pow(c), 0));

  const known = new Set([...v.played, ...mine]);
  const isBoss = c => !DECK.some(d => suitOf(d) === suitOf(c) && !known.has(d) && pow(d) > pow(c));
  const cost = m => pow(m.card) + (suitOf(m.card) === v.trump ? 100 : 0);
  const cheapest = list => best(list, m => -cost(m));

  if (!v.trick.length) {
    return opts.find(m => suitOf(m.card) !== v.trump && isBoss(m.card))
      ?? best(opts, m => inSuit(suitOf(m.card)).length * 20 - cost(m));
  }
  const top = winning(v), isLast = v.trick.length === 3;
  if (top.seat % 2 === seat % 2 && (isLast || isBoss(top.card))) return cheapest(opts);
  const wins = opts.filter(m => winning(v, [...v.trick, { seat, card: m.card }]).seat === seat);
  if (!wins.length) return cheapest(opts);
  return (!isLast && wins.find(m => isBoss(m.card))) || cheapest(wins);
}

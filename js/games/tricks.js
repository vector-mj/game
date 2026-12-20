// Court Piece family: one engine, five games. Only card order and trump differ.
// Cards are 0..51: suit = c/13|0 (spades, hearts, clubs, diamonds), rank 1 = Ace ... 13 = King. A second pack is 52..103.
// Two to eight can play, in seat order. Four, six or eight make two teams of every other seat; otherwise everyone is on their own side.
// A side is seat % (number of sides). Everyone gets 13 cards, and a side wins the round with more tricks than an equal share: 7 for two sides.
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

export const sidesFor = players => players > 2 && players % 2 === 0 ? 2 : players;
export const toWin = sides => (12 / sides | 0) + 1; // so there's always a winner, and only one
export const packsFor = players => players > 4 ? 2 : 1; // of two equal cards, the one played first wins
const deckFor = players => [...Array(52 * packsFor(players)).keys()], empty = n => Array.from({ length: n }, () => []);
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
  const sides = sidesFor(players), stock = shuffle(deckFor(players), rng), first = rng() * players | 0, ace = stock.findIndex(c => rankOf(c) === 1);
  return {
    game, players, rules: { target: 7, ...rules }, caller: (first + ace) % players, score: Array(sides).fill(0), round: 1, phase: 'draw', turn: -1,
    drawn: stock.splice(0, ace + 1).map((card, i) => ({ seat: (first + i) % players, card })), stock,
    hands: empty(players), trump: null, trick: [], last: null, played: [], piles: empty(sides), taken: Array(sides).fill(0), result: null,
  };
}

const dealOut = (s, n) => s.hands.forEach(h => h.push(...s.stock.splice(0, n)));

function deal(s, rng) {
  const { players } = s, sides = s.score.length;
  Object.assign(s, {
    hands: empty(players), stock: shuffle(deckFor(players), rng).slice(0, 13 * players), trump: null, turn: s.caller,
    phase: s.game === 'courtpiece' ? 'trump' : 'play',
    drawn: [], trick: [], last: null, played: [], piles: empty(sides), taken: Array(sides).fill(0), result: null, round: s.round + 1,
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
  s.turn = (seat + 1) % s.players;
  if (s.trick.length === s.players) endTrick(s);
  return s;
}

function endTrick(s) {
  const { seat } = winning(s), sides = s.score.length, team = seat % sides, callerTeam = s.caller % sides;
  s.last = { n: s.round * 200 + s.played.length, trick: s.trick, winner: seat };
  s.piles[team].push(...s.trick.map(t => t.card));
  s.trick = [];
  s.turn = seat;
  if (++s.taken[team] < toWin(sides)) return;
  // Between two sides, a court (7-0) is worth 2, or 3 against the caller's own.
  const points = sides > 2 || s.taken[1 - team] ? 1 : team === callerTeam ? 2 : 3;
  s.score[team] += points;
  s.result = { team, points };
  if (team !== callerTeam) s.caller = (s.caller + 1) % s.players;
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

  const known = new Set([...v.played, ...mine]), deck = deckFor(v.players), sides = v.score.length;
  const isBoss = c => !deck.some(d => suitOf(d) === suitOf(c) && !known.has(d) && pow(d) > pow(c));
  const cost = m => pow(m.card) + (suitOf(m.card) === v.trump ? 100 : 0);
  const cheapest = list => best(list, m => -cost(m));

  if (!v.trick.length) {
    return opts.find(m => suitOf(m.card) !== v.trump && isBoss(m.card))
      ?? best(opts, m => inSuit(suitOf(m.card)).length * 20 - cost(m));
  }
  const top = winning(v), isLast = v.trick.length === v.players - 1;
  if (top.seat % sides === seat % sides && (isLast || isBoss(top.card))) return cheapest(opts);
  const wins = opts.filter(m => winning(v, [...v.trick, { seat, card: m.card }]).seat === seat);
  if (!wins.length) return cheapest(opts);
  return (!isLast && wins.find(m => isBoss(m.card))) || cheapest(wins);
}

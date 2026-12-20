// Run: node test.mjs
import assert from 'node:assert/strict';
import * as T from './js/games/tricks.js';
import * as Gin from './js/games/gin.js';
import * as Bluff from './js/games/bluff.js';
import * as Evil from './js/games/evil7.js';

const order = game => [...Array(13).keys()].map(i => i + 1)
  .sort((a, b) => T.POWER[game](b) - T.POWER[game](a))
  .map(r => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' })[r] ?? r).join(' ');
assert.equal(order('courtpiece'), 'A K Q J 10 9 8 7 6 5 4 3 2');
assert.equal(order('notrumpace'), 'A K Q J 10 9 8 7 6 5 4 3 2');
assert.equal(order('notrump'), 'K Q J 10 9 8 7 6 5 4 3 2 A');
assert.equal(order('lownotrump'), '2 3 4 5 6 7 8 9 10 J Q K A');
assert.equal(order('lownotrumpace'), 'A 2 3 4 5 6 7 8 9 10 J Q K');

// Lowest trump beats the highest card of the suit led; an off-suit card never wins.
const trick = [0, 1, 14, 26].map((card, seat) => ({ seat, card })); // As 2s 2h Ac
assert.equal(T.winning({ game: 'courtpiece', trump: 1, trick }).seat, 2);
assert.equal(T.winning({ game: 'notrumpace', trump: null, trick }).seat, 0);
assert.equal(T.winning({ game: 'lownotrump', trump: null, trick }).seat, 1);

const random = (v, seat) => { const m = T.moves(v, seat); return m[Math.random() * m.length | 0]; };

function playMatch(game, players) {
  const s = T.setup(game);
  for (let i = 0; s.phase !== 'over'; i++) {
    assert(i < 5000, 'match never ends');
    const cards = [...s.hands.flat(), ...s.stock, ...s.played];
    assert.equal(new Set(cards).size, 52);
    assert.equal(cards.length, 52);
    const seat = s.turn, v = T.view(s, seat);
    v.hands.forEach((h, j) => j === seat || assert(h.every(c => c === null), 'hidden hand leaked'));
    assert.equal(typeof v.stock, 'number');
    T.apply(s, seat, players[seat % 2](v, seat));
  }
  return s.score[0] > s.score[1] ? 0 : 1;
}

for (const game of Object.keys(T.POWER)) {
  let won = 0;
  for (let i = 0; i < 200; i++) won += playMatch(game, [T.bot, random]) === 0;
  assert(won > 140, `${game}: bot only won ${won}/200 against random play`);
  console.log(`${game}: 200 matches ok, bot beat random play ${won}/200`);
}

// Bad input from a peer is refused and changes nothing.
const s = T.setup('lownotrump'), before = JSON.stringify(s), other = (s.turn + 1) % 4;
const bad = [null, {}, { t: 'play' }, { t: 'trump', suit: 0 }, { t: 'next' }, { t: 'play', card: s.hands[other][0] }];
for (const m of bad) assert.throws(() => T.apply(s, s.turn, m), /illegal/);
assert.throws(() => T.apply(s, other, { t: 'play', card: s.hands[other][0] }), /illegal/);
assert.equal(JSON.stringify(s), before);
// Every other game: full matches between computer players, checking no card is lost, copied or leaked.
const cardsIn = {
  gin: s => [...s.hands.flat(), ...s.stock, ...s.pile],
  bluff: s => [...s.hands.flat(), ...s.stack, ...s.out],
  evil7: s => [...s.hands.flat(), ...s.stock, ...s.pile],
};
function match(name, E, players, deck) {
  const s = E.setup(name, Math.random, players), seen = new Set();
  let steps = 0;
  for (; s.phase !== 'over'; steps++) {
    assert(steps < 20000, `${name}/${players}: match never ends`);
    const cards = cardsIn[name](s);
    assert.equal(new Set(cards).size, deck, `${name}: cards lost or copied`);
    assert.equal(cards.length, deck);
    const seat = s.turn, v = E.view(s, seat);
    if (!s.result) v.hands.forEach((h, i) => i === seat || assert(h.every(c => c === null), 'hidden hand leaked'));
    assert(v.stock === undefined || typeof v.stock === 'number', 'stock leaked');
    assert(!v.stack?.some(c => c !== null), 'face-down cards leaked');
    const m = s.phase === 'handover' ? { t: 'next' } : E.bot(v, seat);
    assert(E.legal(s, seat, m), `${name}: bot tried ${JSON.stringify(m)}`);
    assert.throws(() => E.apply(s, (seat + 1) % s.hands.length, { t: 'play', card: 0 }), /illegal/);
    seen.add(s.result?.why ?? m.t);
    E.apply(s, seat, m);
  }
  return { steps, seen };
}
for (const [name, E, sizes, deck] of [['gin', Gin, [2], 52], ['bluff', Bluff, [2, 3, 4, 5, 6], 36], ['evil7', Evil, [2, 3, 4, 5], 52]]) {
  const seen = new Set(), longest = sizes.map(players => Math.max(...Array.from({ length: 60 }, () => {
    const r = match(name, E, players, deck);
    r.seen.forEach(x => seen.add(x));
    return r.steps;
  })));
  console.log(`${name}: 60 matches each with ${sizes} players ok, longest ${longest} moves; saw ${[...seen].sort()}`);
}

// Gin: melds, deadwood, gin, undercut and laying off.
const C = t => t.split(' ').map(x => 'SHCD'.indexOf(x.at(-1)) * 13 + ['A', 2, 3, 4, 5, 6, 7, 8, 9, 10, 'J', 'Q', 'K'].map(String).indexOf(x.slice(0, -1)));
assert.equal(Gin.arrange(C('AS 2S 3S 7H 7C 7D KS QD 5C 4C')).points, 29);
assert.equal(Gin.arrange(C('7S 8S 9S 9H 9C 9D')).points, 0, 'shared nine goes to the better meld');
assert.equal(Gin.arrange(C('QS KS AS')).points, 21, 'no round-the-corner runs');
const knock = (mine, card, theirs) => {
  const g = Gin.setup('gin');
  Object.assign(g, { hands: [C(mine + ' ' + card), C(theirs)], phase: 'discard', turn: 0, taken: null });
  return Gin.apply(g, 0, { t: 'knock', card: C(card)[0] }).result;
};
const three = 'AS 2S 3S 7H 7C 7D JS JH JC';
let r = knock(three + ' 4D', 'KD', '4S 5S 8H 9C QD QH 2C 3H 6D 10C');
assert.deepEqual([r.why, r.winner, r.points], ['knock', 0, 58 - 4], '4S and 5S are laid off on the run');
r = knock(three + ' 10D', 'KD', '4S 5S 6S 8H 8C 8D KH KC KS 5D');
assert.deepEqual([r.why, r.winner, r.points], ['undercut', 1, 5 + 25]);
r = knock('AS 2S 3S 4S 7H 7C 7D JS JH JC', 'KD', '5S 6S 8H 9C QD QH 2C 3H 6D 10C');
assert.deepEqual([r.why, r.winner, r.points], ['gin', 0, 69 + 25], 'nothing can be laid off against gin');

// Russian Bluff: who takes the stack.
const bluff = (cards, call) => {
  const g = Bluff.setup('bluff', Math.random, 3);
  Object.assign(g, { turn: 0, hands: [C(cards + ' 6S'), C('KS KH'), C('QS QH')] });
  Bluff.apply(g, 0, { t: 'put', cards: C(cards), rank: 7 });
  Bluff.apply(g, 1, { t: call });
  return [g.last.taker, g.turn];
};
assert.deepEqual(bluff('7S 7H', 'doubt'), [1, 2], 'wrong doubt: doubter takes the stack and loses the turn');
assert.deepEqual(bluff('7S 8H', 'doubt'), [0, 1], 'caught: the liar takes it and the doubter leads');
assert.deepEqual(bluff('7S 7H', 'believe'), [null, 1], 'right belief: the stack is removed');
assert.deepEqual(bluff('7S 8H', 'believe'), [1, 2], 'fooled: the believer takes it');

// Evil 7: the special cards.
const evil = (hand, play, suit) => {
  const g = Evil.setup('evil7', Math.random, 4);
  Object.assign(g, { turn: 0, dir: 1, pile: C('3S'), suit: 0, owe: 0, hands: [C(hand), C('7H 4C'), C('4D 5D'), C('9C KC')] });
  return Evil.apply(g, 0, { t: 'play', card: C(play)[0], ...(suit === undefined ? {} : { suit }) });
};
assert.equal(evil('AS 4H', 'AS').turn, 2, 'Ace skips');
assert.equal(evil('10S 4H', '10S').turn, 3, '10 reverses');
assert.equal(evil('8S 4H', '8S').turn, 0, '8 plays again');
assert.equal(evil('8S', '8S').result, null, 'an 8 cannot be the last card');
assert.deepEqual(Evil.moves(evil('JD 4H', 'JD', 2), 1).map(m => m.t), ['play', 'draw'], 'Jack: next must follow clubs');
assert.equal(evil('JD', 'JD', 2).result.lost[1], 22, 'going out on a Jack doubles penalties');
let e = evil('7S 4H', '7S');
Evil.apply(e, 1, { t: 'play', card: C('7H')[0] });
Evil.apply(e, 2, { t: 'draw' });
assert.deepEqual([e.hands[2].length, e.turn], [6, 3], 'two 7s make the third player draw four');
e = evil('2S 4H 5H', '2S');
Evil.apply(e, 0, { t: 'give', to: 2 });
assert.deepEqual(e.hands.map(h => h.length), [1, 2, 3, 2]);
console.log('all ok');

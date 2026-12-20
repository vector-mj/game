// Run: node test.mjs
import assert from 'node:assert/strict';
import * as T from './js/games/tricks.js';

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
console.log('all ok');

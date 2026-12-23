// Run: node test.mjs
import assert from 'node:assert/strict';
import * as T from './js/games/tricks.js';
import * as Gin from './js/games/gin.js';
import * as Bluff from './js/games/bluff.js';
import * as Evil from './js/games/evil7.js';
import * as Liar from './js/games/liar.js';
import * as Poker from './js/games/poker.js';
import * as Go from './js/games/go.js';
import * as Othello from './js/games/othello.js';
import * as Tic from './js/games/tictactoe.js';
import * as Dots from './js/games/dots.js';
import * as Sketch from './js/games/sketch.js';
import * as Spy from './js/games/spy.js';
import * as Chess from './js/games/chess.js';
import { think as chessThink } from './js/games/chess-bot.js';
import * as Gammon from './js/games/backgammon.js';
import * as Dice from './js/games/backgammon-bot.js';
import * as Lessons from './js/lessons.js';
import { Board, think, estimate } from './js/games/go-bot.js';
import { makeWorld } from './js/drop/world.js';
import { findLedge, ledgePos, keepIn } from './js/drop/moves.js';
import { conceal } from './js/drop/wear.js';
import { Soldier, twoBone, PEEK, SPRINT_HEAD, ANKLE, THIGH, SHIN } from './js/drop/soldier.js';
import { makeGame, STAGES, NADES } from './js/drop/game.js';
import { makeFx } from './js/drop/fx.js';
import { AIR, FLOAT, headUnder, breathe } from './js/drop/swim.js';
import { makeRide, sail, drive, fly } from './js/drop/rides.js';
import { into, out } from './js/drop/places.js';
import { step, engage, autopilot, cues, burn, VR, STALL, SOFT, GEAR_H, FUEL, RING } from './js/drop/flight.js';
import { mount, climb } from './js/drop/ladders.js';
import * as THREE from './vendor/three.js';
import { ACTIONS, usual, load, bind, keyName } from './js/drop/controls.js';
import { protect, absorb, strip, insert, stow, cap, canPlate, fresh, lootLevel, HELMET, PLATE, PACK } from './js/drop/protect.js';
import { drawMarks, clickMarks, sector, WHEEL } from './js/drop/marks.js';
import { makeGlows, warmth, sunk, HEAT_RANGE } from './js/drop/heat.js';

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

function playMatch(game, players, n = 4) { // players: one for each side
  const s = T.setup(game, Math.random, n, { target: 5 }), sides = T.sidesFor(n);
  const { drawn, caller } = s; // the king is whoever got the first Ace
  assert.deepEqual([T.rankOf(drawn.at(-1).card), drawn.at(-1).seat], [1, caller]);
  assert(drawn.slice(0, -1).every((d, i) => T.rankOf(d.card) !== 1 && drawn[i + 1].seat === (d.seat + 1) % n));
  assert.throws(() => T.apply(s, caller, { t: 'next' }), /illegal/, 'no player can skip the opening deal');
  T.apply(s, -1, { t: 'next' });
  assert.equal(s.turn, caller);
  for (let i = 0; s.phase !== 'over'; i++) {
    assert(i < 5000, 'match never ends');
    const cards = [...s.hands.flat(), ...s.stock, ...s.played];
    assert.equal(new Set(cards).size, 13 * n);
    assert.equal(cards.length, 13 * n);
    const seat = s.turn, v = T.view(s, seat);
    v.hands.forEach((h, j) => j === seat || assert(h.every(c => c === null), 'hidden hand leaked'));
    assert.equal(typeof v.stock, 'number');
    T.apply(s, seat, players[seat % sides](v, seat));
    if (s.result) assert(s.taken[s.result.team] === T.toWin(sides) && s.taken.every((t, i) => i === s.result.team || t < T.toWin(sides)));
  }
  assert(Math.max(...s.score) >= 5 && Math.max(...s.score) < 8);
  return s.score.indexOf(Math.max(...s.score));
}

for (const game of Object.keys(T.POWER)) {
  let won = 0;
  for (let i = 0; i < 200; i++) won += playMatch(game, [T.bot, random]) === 0;
  assert(won > 140, `${game}: bot only won ${won}/200 against random play`);
  console.log(`${game}: 200 matches ok, bot beat random play ${won}/200`);
}

// Any number from two to eight: the first side plays well, the others at random.
assert.deepEqual([2, 3, 4, 5, 6, 7, 8].map(n => [T.sidesFor(n), T.toWin(T.sidesFor(n))].join()), ['2,7', '3,5', '2,7', '5,3', '2,7', '7,2', '2,7']);
console.log('trick games, bot’s wins against random play in 60 matches:', [2, 3, 5, 6, 7, 8].map(n => {
  const games = Object.keys(T.POWER), won = Array.from({ length: 60 }, (_, i) => playMatch(games[i % 5], [T.bot, ...Array(n).fill(random)], n)).filter(w => w === 0).length;
  assert(won > 90 / T.sidesFor(n), `${n} players: bot only won ${won}/60`);
  return `${won} with ${n}`;
}).join(', '));

// Bad input from a peer is refused and changes nothing.
const s = T.apply(T.setup('lownotrump'), -1, { t: 'next' }), before = JSON.stringify(s), other = (s.turn + 1) % 4;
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
for (const [name, E, sizes, deck] of [['gin', Gin, [2, 3, 4], 52], ['bluff', Bluff, [2, 3, 4, 5, 6, 7, 8], 36], ['evil7', Evil, [2, 3, 4, 5, 6, 7, 8], 52]]) {
  const seen = new Set(), longest = sizes.map(players => Math.max(...Array.from({ length: 40 }, () => {
    const r = match(name, E, players, deck * (E.packsFor?.(players) ?? 1));
    r.seen.forEach(x => seen.add(x));
    return r.steps;
  })));
  console.log(`${name}: 40 matches each with ${sizes} players ok, longest ${longest} moves; saw ${[...seen].sort()}`);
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

// With more than two, the knocker collects from everyone, or the lowest hand does.
const among = (...hands) => {
  const g = Gin.setup('gin', Math.random, hands.length);
  Object.assign(g, { hands: hands.map((h, i) => C(i ? h : h + ' KD')), phase: 'discard', turn: 0, taken: null });
  const r = Gin.apply(g, 0, { t: 'knock', card: C('KD')[0] }).result;
  assert.equal(g.score[r.winner], r.points);
  return [r.why, r.winner, r.points];
};
assert.deepEqual(among('7H 7C 7D JS JH JC 4D', '2S 4S 9H 9C QD QH 6C', 'AS AH AD 8C 8D 8S KC'), ['knock', 0, 50 - 4 + (10 - 4)]);
assert.deepEqual(among('7H 7C 7D JS JH JC 9D', '8S 8H 8C 3S 4S 5S 9H', '2S 2H 2C QS QH QC 4D'), ['undercut', 2, 9 - 4 + 25]);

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

// Russian Bluff with seven cards: who has to draw, and what the Ace does.
const gun = (cards, call, size = 2) => {
  const g = Liar.setup('bluff', Math.random, size, { aces: 2 });
  Object.assign(g, { turn: 0, suit: 1, hands: g.hands.map((h, i) => C(i ? '2S 3S' : cards + ' KS')) }); // hearts
  Liar.apply(g, 0, { t: 'put', cards: C(cards) });
  assert(!Liar.legal(g, 1, { t: 'put', cards: C('2S') }), 'answer first');
  return Liar.apply(g, 1, { t: call });
};
assert.deepEqual(['phase', 'turn'].map(k => gun('4H 5H', 'doubt')[k]), ['pick', 1], 'it was true, so the doubter draws');
assert.deepEqual(['phase', 'turn'].map(k => gun('4H 5C', 'doubt')[k]), ['pick', 0], 'a lie, so the liar draws');
let l = gun('4H 5C', 'accept');
assert.deepEqual([l.phase, l.turn, l.put], ['play', 1, null], 'accepted: play goes on');
Liar.apply(l, 1, { t: 'put', cards: C('2S 3S') });
Liar.apply(l, 0, { t: 'accept' });
assert.deepEqual([l.phase, l.turn], ['pick', 0], 'letting someone go out means you draw');
assert(Liar.view(l, 0).seven.every(c => c === true) && Liar.view(l, 0).stack.every(c => c === null));
for (const at of [-1, 7, 1.5, '0', undefined]) assert(!Liar.legal(l, 0, { t: 'pick', at }));
Liar.apply(l, 0, { t: 'pick', at: l.seven.findIndex(c => !Liar.isBullet(c)) });
Liar.apply(l, -1, { t: 'next' });
assert.deepEqual([l.score, l.seven.filter(Boolean).length, l.turn], [[0, 0], 6, 0], 'a number is safe and stays out');
for (let k = 0; k < 2; k++) { // two Aces end a match of two
  Object.assign(l, { phase: 'pick', turn: 1 });
  Liar.apply(l, 1, { t: 'pick', at: l.seven.findIndex(c => c && Liar.isBullet(c)) });
  if (!k) assert.equal(Liar.apply(l, -1, { t: 'next' }).seven.filter(Boolean).length, 7, 'reloaded');
}
assert.deepEqual([l.phase, l.score, l.result.winner], ['over', [0, -2], 0]);
for (const size of [2, 3, 5, 8]) for (let k = 0; k < 40; k++) {
  const g = Liar.setup('bluff', Math.random, size, { hand: [4, 5, 6, 8][k % 4] });
  for (let i = 0; g.phase !== 'over'; i++) {
    assert(i < 20000, 'seven-card bluff never ends');
    assert.equal(g.seven.filter(c => c && Liar.isBullet(c)).length, g.last?.hit ? 0 : 1);
    Liar.apply(g, g.turn, g.turn < 0 ? { t: 'next' } : Liar.bot(Liar.view(g, g.turn), g.turn));
  }
  assert.equal(g.score.filter(n => n > -3).length, 1);
}
console.log('bluff with seven cards: 40 matches each with 2,3,5,8 players ok');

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

// Hold'em: hand order, who is paid what, and no chip ever made or lost.
const better = (a, b) => assert(Poker.evaluate(C(a)) > Poker.evaluate(C(b)), `${a} should beat ${b}`);
const ladder = ['AS KS QS JS 10S 2H 3H', '9S 8S 7S 6S 5S AH AC', '2S 2H 2C 2D 3H', 'KS KH KC 2S 2H 3D 3C', 'AS QS 9S 4S 2S KH KD', '10S 9H 8C 7D 6S 6H',
  'AS 2H 3C 4D 5S KH QH', 'QS QH QC AS 2D', 'AS AH KS KH 2C', 'JS JH 10S 10H AC', 'AS AH 3C 4D 9S', 'AS KH 9C 5D 3S'];
ladder.slice(1).forEach((hand, i) => better(ladder[i], hand));
better('KS KH KC 5S 5H 4D 4C', 'KS KH KC 4D 4C 2S 3H');
assert.equal(Poker.evaluate(C('AS KH 9C 5D 3S 2H 2D')), Poker.evaluate(C('AH KS 9D 5C 2S 2C 3D')), 'same five cards split');
assert.equal(Poker.nameOf(Poker.evaluate(C(ladder[0]))), 'a royal flush');
const allIn = (stacks, hands, folds = []) => { // everyone who hasn't folded ends up all in before the flop
  const g = Poker.setup('poker', Math.random, stacks.length, { blind: 20 });
  Object.assign(g, { stacks: stacks.map((n, i) => n - g.bets[i]), dealer: g.dealer, hands: hands.map(C), stock: C('2C 7D 9H JS 4C') });
  while (g.phase === 'play') {
    const t = Poker.terms(g, g.turn), i = g.turn;
    Poker.apply(g, i, folds.includes(i) ? { t: 'fold' } : t.canRaise ? { t: 'raise', to: t.max } : t.owed ? { t: 'call' } : { t: 'check' });
  }
  while (g.phase === 'run') Poker.apply(g, -1, { t: 'next' });
  return g;
};
let h = allIn([100, 300, 500], ['AS AH', 'KS KH', 'QS QH']);
assert.deepEqual([h.stacks, h.result.won], [[300, 400, 200], [300, 400, 0]], 'main pot, side pot, and the unmatched 200 comes back');
h = allIn([400, 400, 400], ['AS KD', 'AH KC', 'QS 3H']);
assert.deepEqual([h.stacks, h.place], [[600, 600, 0], [0, 0, 3]], 'equal hands split; the third player is out');
h = allIn([300, 300, 300], ['2S 3S', 'AH KC', 'QS 3H'], [1, 2]);
assert.deepEqual([h.result.shown, h.stacks.reduce((a, b) => a + b)], [false, 900], 'nobody has to show when the rest fold');
{
  const g = Poker.setup('poker', Math.random, 3), [i, j] = [g.turn, (g.turn + 1) % 3];
  for (const m of [{ t: 'check' }, { t: 'raise', to: 30 }, { t: 'raise', to: 1001 }, { t: 'raise', to: 50.5 }, { t: 'raise' }, { t: 'next' }, null]) assert.throws(() => Poker.apply(g, i, m), /illegal/);
  assert.throws(() => Poker.apply(g, j, { t: 'fold' }), /illegal/);
  Poker.apply(g, i, { t: 'raise', to: 100 });
  assert.equal(Poker.terms(g, j).min, 180, 'a raise must be at least as big as the last one');
  Poker.view(g, i).hands.forEach((cards, k) => k === i || assert(cards.every(c => c === null)));
  assert.equal(Poker.view(g, i).muck.length + Poker.view(g, i).stock, 52 - 6);
}
const anything = (v, seat) => {
  const t = Poker.terms(v, seat), x = Math.random();
  return t.canRaise && x < .2 ? { t: 'raise', to: Math.min(t.max, t.min) } : !t.owed ? { t: 'check' } : x < .85 ? { t: 'call' } : { t: 'fold' };
};
let wins = 0, fair = 0;
for (const players of [2, 3, 6, 8]) {
  let first = 0, hands = 0;
  const runs = 14;
  for (let k = 0; k < runs; k++) {
    const g = Poker.setup('poker', Math.random, players, { rise: 5 });
    for (let i = 0; g.phase !== 'over'; i++) {
      assert(i < 20000, 'poker never ends');
      assert.equal([...g.stacks, ...g.put].reduce((a, b) => a + b), players * 1000, 'chips made or lost');
      assert.equal(new Set([...g.hands.flat(), ...g.stock, ...g.board, ...g.muck]).size, 52 );
      if (g.turn < 0) { Poker.apply(g, -1, { t: 'next' }); continue; }
      Poker.apply(g, g.turn, (g.turn ? anything : Poker.bot)(Poker.view(g, g.turn), g.turn));
    }
    first += g.stacks[0] > 0;
    hands += g.round;
  }
  wins += first;
  fair += runs / players;
  console.log(`poker: ${runs} matches with ${players} players ok, about ${hands / runs | 0} hands each, bot won ${first} against loose play`);
}
assert(wins > fair * 1.4, `poker bot won ${wins} matches; luck alone gives ${fair}`);

// Go: capture, suicide, repetition, territory, and the computer player.
const put = (g, ...spots) => spots.forEach(at => Go.apply(g, g.turn, at < 0 ? { t: 'pass' } : { t: 'place', at }));
let g = Go.setup('go', Math.random, 2, { size: 9 });
put(g, 1, 0, 9); // black takes the corner stone
assert.deepEqual([g.cells[0], g.caught], [0, [1, 0]]);
assert(!Go.legal(g, 1, { t: 'place', at: 0 }), 'no suicide');
assert.throws(() => Go.apply(g, 0, { t: 'place', at: 40 }), /illegal/, 'not your turn');
for (const at of [-1, 81, 1, 2.5, '5', null]) assert(!Go.legal(g, 1, { t: 'place', at }));
g = Go.setup('go', Math.random, 2, { size: 9 });
put(g, 1, 2, 9, 12, 19, 20, 11, 10); // white takes one stone in a ko
assert.deepEqual([g.cells[11], g.banned], [0, [11]], 'black may not take straight back');
put(g, 60, 70);
assert(Go.legal(g, 0, { t: 'place', at: 11 }), 'after a move elsewhere it is allowed');
g = Go.setup('go', Math.random, 2, { size: 9 }); // walls on columns 4 and 5, plus a lost white stone in black's side
for (let y = 0; y < 9; y++) put(g, y * 9 + 4, y * 9 + 5);
put(g, 38, 37, 47, -1, -1);
assert.deepEqual([g.phase, g.dead, g.lead], ['count', [37], 45 - 36 - 7.5]);
Go.apply(g, g.turn, { t: 'mark', at: 37 });
assert.equal(g.dead.length, 0);
assert(g.lead < 0, 'a living stone spoils the territory');
Go.apply(g, g.turn, { t: 'mark', at: 37 });
Go.apply(g, g.turn, { t: 'agree' });
Go.apply(g, g.turn, { t: 'agree' });
assert.deepEqual([g.phase, g.result], ['over', { winner: 0, why: 'count', by: 1.5 }]);
assert.equal(Go.setup('go', Math.random, 2, { size: 19, handicap: 9 }).cells.filter(Boolean).length, 9);
assert(!('history' in Go.view(g, 0)));
{ // the fast board agrees with a slow, obvious one over random games
  const n = 7, around = p => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => [p % n + x, (p / n | 0) + y]).filter(([x, y]) => x >= 0 && y >= 0 && x < n && y < n).map(([x, y]) => y * n + x);
  const alive = (cells, p) => { const seen = new Set([p]); for (const q of seen) for (const r of around(q)) { if (!cells[r]) return null; if (cells[r] === cells[p]) seen.add(r); } return [...seen]; };
  for (let k = 0; k < 60; k++) {
    const fast = new Board(n); let slow = Array(n * n).fill(0);
    for (let i = 0, c = 1; i < 150; i++, c = 3 - c) {
      const p = Math.random() * n * n | 0, next = [...slow];
      if (slow[p]) continue;
      next[p] = c;
      for (const q of around(p)) if (next[q] === 3 - c) alive(next, q)?.forEach(x => { next[x] = 0; });
      const fine = !alive(next, p);
      if (fast.ko !== fast.at(p)) assert.equal(fast.legal(fast.at(p), c), fine);
      if (!fast.legal(fast.at(p), c)) continue;
      fast.play(fast.at(p), c);
      slow = next;
      assert.deepEqual(fast.cells(), slow);
      slow.forEach((v, q) => { if (v) { const libs = new Set(); const seen = new Set([q]); for (const r of seen) for (const t of around(r)) { if (!slow[t]) libs.add(t); if (slow[t] === v) seen.add(t); } assert.equal(fast.lastLiberty(fast.at(q)), libs.size === 1 ? fast.at([...libs][0]) : 0); } });
    }
  }
}
const duel = (size, black, white) => { // returns black's lead
  const g = Go.setup('go', Math.random, 2, { size, komi: 5.5 });
  for (let i = 0; g.phase === 'play' && i < 3000; i++) { // a random player never passes by choice, so games can drag on
    const color = Go.colorOf(g, g.turn), opts = (color === 1 ? black : white)(g);
    const at = opts === 'random' ? Go.points(g, g.turn)[Math.random() * Go.points(g, g.turn).length | 0] ?? -1
      : think({ cells: g.cells, size, color, komi: g.komi, last: g.at, banned: g.banned, passed: g.passes === 1, ...opts }).at;
    assert(Go.legal(g, g.turn, at < 0 ? { t: 'pass' } : { t: 'place', at }), 'bot tried an illegal move');
    put(g, at);
  }
  assert.equal(g.phase, 'count', 'go never ends');
  return g.lead;
};
const quick = { ms: 1e6, games: 120 }, leads = [duel(9, () => quick, () => 'random'), -duel(9, () => 'random', () => quick)];
assert(Math.min(...leads) > 25, `even a quick search crushes random play: ${leads}`);
duel(7, () => quick, () => quick);
console.log(`go: rules ok; computer beat random play by ${leads.join(' and ')} points`);

// Othello: the number of positions after n moves is known, and a better level beats a worse one.
{
  const after = (cells, color, n) => n ? Othello.places(cells, color).reduce((sum, at) => { const next = [...cells]; for (const i of [at, ...Othello.flips(cells, at, color)]) next[i] = color; return sum + after(next, 3 - color, n - 1); }, 0) : 1;
  assert.deepEqual([1, 2, 3, 4, 5].map(n => after(Othello.setup('othello').cells, 1, n)), [4, 12, 56, 244, 1396]);
  let won = 0;
  for (let g = 0; g < 12; g++) {
    const s = Othello.setup('othello', undefined, 2, { black: g % 2 ? 'guest' : 'host' });
    for (let n = 0; s.phase === 'play'; n++) {
      assert(n < 61 && Othello.places(s.cells, Othello.colorOf(s, s.turn)).length);
      for (const at of [-1, 64, 1.5, 27, undefined]) assert(!Othello.legal(s, s.turn, { t: 'place', at }));
      const seat = s.turn, before = s.cells.filter(Boolean).length, others = [...s.cells];
      Othello.apply(s, seat, Othello.bot({ ...s, rules: { level: seat ? 'easy' : 'normal' } }, seat));
      assert.equal(s.cells.filter(Boolean).length, before + 1);
      assert(s.flipped.length && s.flipped.every(i => others[i] === 3 - Othello.colorOf(s, seat)));
    }
    won += s.result.winner === 0;
  }
  assert(won > 9, `normal beat easy only ${won} of 12 times`);
  const s = Othello.setup('othello');
  s.cells.fill(0); // black takes the last white disc, so nobody can move and black wins
  s.cells[0] = 1; s.cells[1] = 2;
  Othello.apply(s, 0, { t: 'place', at: 2 });
  assert.deepEqual([s.phase, s.result.winner, Othello.count(s.cells, 1)], ['over', 0, 3]);
  console.log(`othello: rules ok; normal beat easy ${won}/12`);
}
// Tic-tac-toe: hard never loses on 3 x 3 whatever you try, every size and number of players comes to an end, and better levels win more.
{
  const game = (players, rules) => Tic.setup('tictactoe', undefined, players, rules), fixed = () => .5;
  const tryAll = (s, seat) => { // seat plays every possible move against the computer; returns how many games that makes
    if (s.phase !== 'play') { assert.notEqual(s.result.winner, seat, 'hard lost: ' + s.cells); return 1; }
    if (s.turn !== seat) return tryAll(Tic.apply(structuredClone(s), s.turn, Tic.bot(s, s.turn, fixed, 1e6)), seat);
    return s.cells.reduce((n, c, at) => c ? n : n + tryAll(Tic.apply(structuredClone(s), seat, { t: 'place', at }), seat), 0);
  };
  const games = [0, 1].map(seat => tryAll(game(2, { level: 'hard', rounds: 1 }), seat));
  assert(Math.min(...games) > 20);
  const wins = (players, rules, n) => { // the first player is better than the others
    let won = 0;
    for (let g = 0; g < n; g++) {
      const s = game(players, { ...rules, rounds: 1 });
      while (s.phase === 'play') {
        for (const at of [-1, s.cells.length, 1.5, undefined, s.cells.findIndex(Boolean)]) assert(!Tic.legal(s, s.turn, { t: 'place', at }));
        assert(!Tic.legal(s, (s.turn + 1) % players, { t: 'place', at: s.cells.indexOf(0) }));
        Tic.apply(s, s.turn, Tic.bot({ ...s, rules: { ...s.rules, level: s.turn ? 'easy' : 'hard' } }, s.turn, undefined, 25));
      }
      if (s.line) assert(s.line.length >= s.need && s.line.every(at => s.cells[at] === s.result.winner + 1));
      won += s.result.winner === 0;
    }
    return won;
  };
  const two = wins(2, { size: 8 }, 8), four = wins(4, { size: 6 }, 24);
  assert(two >= 6 && four >= 9, `hard won ${two} of 8 for two, ${four} of 24 for four`);
  for (const [size, players] of [[4, 3], [5, 4], [6, 5], [8, 7], [10, 8], [15, 8]]) for (const row of ['auto', 3, 5]) { // random play, a whole match
    const s = game(players, { size, row, rounds: 3, first: 'random' }), begins = [];
    while (s.phase !== 'over') {
      if (s.turn < 0) { assert(!Tic.legal(s, 0, { t: 'next' })); Tic.apply(s, -1, { t: 'next' }); continue; }
      if (!s.cells.some(Boolean)) begins.push(s.turn);
      const open = s.cells.flatMap((c, i) => c ? [] : [i]);
      Tic.apply(s, s.turn, { t: 'place', at: open[Math.random() * open.length | 0] });
    }
    assert(begins.every((x, i) => !i || x === (begins[i - 1] + 1) % players) && s.score.reduce((x, y) => x + y) <= s.round && s.round <= 3);
    assert(s.need === (row === 'auto' ? Tic.usualRow({ size, players }) : Math.min(row, size)));
  }
  const s = game(2, {}); // nobody can win any more, though a cell is empty
  for (const at of [0, 1, 2, 4, 3, 6, 7, 5]) Tic.apply(s, s.turn, { t: 'place', at });
  assert.deepEqual([s.phase, s.result.winner, s.cells[8]], ['handover', null, 0]);
  console.log(`tic-tac-toe: hard survived all ${games.join(' + ')} games on 3 x 3; beat easy ${two}/8 for two, ${four}/24 for four (6 would be luck)`);
}
// Dots and boxes: whoever closes a box draws again, every size and number of players comes to an end, better levels win more,
// and near the end the hard player can't be beaten.
{
  const play = (players, rules, levels) => {
    const s = Dots.setup('dots', undefined, players, { first: 'random', ...rules }), { size } = s.rules;
    for (let drawn = 0; s.phase === 'play'; drawn++) {
      const seat = s.turn, { at } = Dots.bot({ ...s, rules: { ...s.rules, level: levels[seat] ?? levels.at(-1) } }, seat), won = Dots.closes(size, s.lines, at), had = s.score[seat];
      for (const bad of [null, {}, { t: 'next' }, ...[-1, s.lines.length, .5, undefined, s.lines.findIndex(Boolean)].map(at => ({ t: 'place', at }))]) assert(!Dots.legal(s, seat, bad));
      assert(!Dots.legal(s, (seat + 1) % players, { t: 'place', at }));
      Dots.apply(s, seat, { t: 'place', at });
      assert(s.score[seat] === had + won.length && won.every(b => s.boxes[b] === seat + 1) && s.lines.filter(Boolean).length === drawn + 1);
      assert(s.phase === 'over' || s.turn === (won.length ? seat : (seat + 1) % players));
      assert(s.boxes.every((b, i) => !!b === Dots.sides(size, i).every(l => s.lines[l])));
    }
    assert(s.lines.every(Boolean) && s.score.reduce((a, b) => a + b) === size * size && s.result.winners.every(i => s.score[i] === Math.max(...s.score)));
    return s.result.winners.includes(0);
  };
  for (const n of [1, 3, 20]) { const beside = Array(2 * n * (n + 1)).fill(0); for (let b = 0; b < n * n; b++) Dots.sides(n, b).forEach(l => beside[l]++); assert(beside.every(x => x === 1 || x === 2) && beside.filter(x => x === 1).length === 4 * n); }
  assert.deepEqual([0, 11, 12, 23].map(l => Dots.ends(3, l)), [[[0, 0], [1, 0]], [[2, 3], [3, 3]], [[0, 0], [0, 1]], [[3, 2], [3, 3]]]);
  const won = (...args) => Array.from({ length: 40 }, () => play(...args)).filter(Boolean).length, hard = won(2, { size: 5 }, ['hard', 'normal']), normal = won(2, { size: 5 }, ['normal', 'easy']), four = won(4, { size: 5 }, ['hard', 'easy']);
  assert(hard > 30 && normal > 30 && four > 25, `${hard} ${normal} ${four}`);
  for (const [size, players] of [[3, 3], [4, 5], [5, 8], [8, 7], [12, 2], [20, 8], [20, 2]]) play(players, { size }, ['hard', 'normal', 'easy']);
  const known = new Map(), best = (n, lines) => { // tries everything: how many more boxes the player to move can get
    const key = lines.map(c => c ? 1 : 0).join('');
    if (!known.has(key)) known.set(key, lines.includes(0) ? Math.max(...lines.flatMap((c, at) => c ? [] : [worth(n, lines, at)])) : 0);
    return known.get(key);
  }, worth = (n, lines, at) => { const won = Dots.closes(n, lines, at).length, rest = best(n, lines.with(at, 1)); return won ? won + rest : -rest; };
  let checked = 0;
  for (let k = 0; k < 36; k++) {
    const s = Dots.setup('dots', undefined, 2, { size: 3 + k % 2 }), { size } = s.rules;
    while (s.phase === 'play') {
      const { at } = Dots.bot({ ...s, rules: { size, level: 'hard' } }, s.turn), open = s.lines.filter(c => !c).length;
      if (open < 15) { checked++; assert(worth(size, s.lines, at) === best(size, s.lines), `${size}: ${s.lines}, not ${at}`); }
      Dots.apply(s, s.turn, Dots.bot({ ...s, rules: { size, level: k % 3 ? 'normal' : 'hard' } }, s.turn));
    }
  }
  console.log(`dots and boxes: rules ok; hard beat normal ${hard}/40, normal beat easy ${normal}/40, hard won ${four}/40 against three; ${checked} last moves all perfect`);
}
// Draw and Guess: the word stays secret, points and hints follow the clock, whoever is gone holds nobody up, and no bad line gets onto the page.
{
  const all = Object.values(Sketch.WORDS).flat(), real = Date.now;
  let now = 1e12;
  Date.now = () => now;
  try {
    assert.equal(new Set(all).size, all.length);
    for (const w of all) { assert(/^[A-Z][A-Za-z -]{2,24}(\/[A-Z][A-Za-z -]+)*$/.test(w), w); for (const n of w.split('/')) assert.equal(Sketch.judge(n, w), 'right'); }
    const sure = new Map(all.flatMap(w => w.split('/').map(n => [n, w])));
    for (const [n, w] of sure) for (const other of all) if (other !== w) assert.notEqual(Sketch.judge(n, other), 'right', `${n} counts for ${other}`);
    assert.deepEqual(['  The ICE-cream ', 'a bike', 'cats', 'elefant', 'hosre', 'cot', 'dog'].map((t, i) => Sketch.judge(t, ['Ice cream', 'Bicycle/Bike', 'Cat', 'Elephant', 'Horse', 'Cat', 'Cat'][i])), ['right', 'right', 'right', 'near', 'near', 'wrong', 'wrong']);
    const tick = s => { now = Math.max(now, Sketch.due(s)); return Sketch.apply(s, -1, { t: 'next' }); }, guess = (s, seat, text) => Sketch.apply(s, seat, { t: 'guess', text });
    const secret = s => { for (let i = 0; i < s.players; i++) { const v = Sketch.view(s, i), text = JSON.stringify(v).toLowerCase(), name = s.word?.split('/')[0].toLowerCase(), knows = i === s.drawer || s.got.includes(i) || ['show', 'over'].includes(s.phase); assert(!('ink' in v) && !('hints' in v) && !('open' in v)); assert.equal(v.words !== null, s.phase === 'pick' && i === s.drawer); if (name) { assert.equal(v.word?.toLowerCase() ?? null, knows ? name : null); assert(knows || !text.includes('"' + name + '"')); } } };
    let s = Sketch.setup('sketch', undefined, 4, { rounds: 2, seconds: 80, words: 'mixed' });
    secret(s);
    for (const [seat, m] of [[1, { t: 'pick', word: 0 }], [0, { t: 'pick', word: 3 }], [0, { t: 'guess', text: 'cat' }], [1, { t: 'guess', text: 'cat' }], [0, { t: 'next' }], [0, null]]) assert(!Sketch.legal(s, seat, m));
    s.words[1] = 'Elephant';
    Sketch.apply(s, 0, { t: 'pick', word: 1 });
    for (const [seat, text] of [[0, 'elephant'], [1, ''], [1, ' !'], [1, 'x'.repeat(41)], [1, 7], [-1, 'cat'], [1, undefined]]) assert(!Sketch.legal(s, seat, { t: 'guess', text }));
    guess(guess(s, 1, 'lion'), 2, 'elefant');
    assert.deepEqual([0, 1, 2, 3].map(i => Sketch.view(s, i).said.map(x => x.text)), [['lion', 'elefant'], ['lion', null], ['lion', 'elefant'], ['lion', null]]);
    secret(s);
    guess(s, 2, 'elephants');
    assert.deepEqual([s.gained[2], s.phase, Sketch.legal(s, 2, { t: 'guess', text: 'cat' })], [12, 'draw', false]);
    secret(s);
    let shown = 0;
    for (; s.hints.length; shown++) { const before = now; tick(s); assert(now > before && s.phase === 'draw'); secret(s); }
    assert.deepEqual([shown, s.open.length, Sketch.view(s, 1).hint.filter(Boolean).length], [2, 2, 2]);
    now = s.ends - 40000; guess(s, 1, 'Elephant');
    assert.equal(s.gained[1], 8, 'half of the time left');
    tick(s);
    assert.deepEqual([s.phase, s.gained, s.score], ['show', [7, 8, 12, 0], [7, 8, 12, 0]]);
    secret(s);
    const line = ['s', 0, 1, 5, 5, 9, 9];
    tick(s);
    assert(s.drawer === 1 && s.phase === 'pick' && !Sketch.draw(s, 1, 2, [line]));
    tick(s); // the time to choose is up: the game picks a word
    for (const [seat, round, ops] of [[0, 2, [line]], [1, 1, [line]], [1, 2, 'no'], [1, 2, [['s', 0, 1]]], [1, 2, [['s', 99, 1, 5, 5]]], [1, 2, [['s', 0, 3, 5, 5]]], [1, 2, [['m', 5]]], [1, 2, [['m', -1, 5]]], [1, 2, [['m', 5, 1e9]]], [1, 2, [['m', .5, 1]]], [1, 2, [['x']]], [1, 2, [['u', 1]]], [1, 2, Array(81).fill(['u'])], [1, 2, [null]]]) assert(!Sketch.draw(s, seat, round, ops), JSON.stringify(ops)?.slice(0, 50));
    assert(Sketch.draw(s, 1, 2, [line, ['m', 1, 2], ['u'], ['c']]) && s.ink.length === 4);
    const big = ['m', ...Array(400).fill(7)]; let sent = 0;
    while (Sketch.draw(s, 1, 2, Array(20).fill(big))) sent++;
    assert(sent > 3 && sent < 10, 'a drawing has an end');
    Sketch.here(s, [true, false, true, true]); // whoever draws is gone: ten seconds, unless they come back
    assert.equal(s.ends, now + 10000);
    Sketch.here(s, [true, true, true, false]);
    assert(s.ends === s.full && s.phase === 'draw');
    const name = s.word.split('/')[0]; guess(guess(s, 0, name), 2, name);
    assert.equal(s.phase, 'show', 'nobody waits for someone who is gone');
    tick(s); tick(s); Sketch.here(s, [true, true, true, false]); assert.equal(s.drawer, 2); tick(s); while (s.phase === 'draw') tick(s);
    tick(s);
    assert(s.drawer === 0 && s.page === 4, 'their turn to draw is skipped');
    let n = 0;
    while (s.phase !== 'over') { assert(n++ < 100); secret(s); tick(s); }
    assert(s.turn === 0 && s.result.winners.every(i => s.score[i] === Math.max(...s.score)) && s.score.every(Number.isInteger));
    secret(s);
    for (const words of ['easy', 'hard']) { const s = Sketch.setup('sketch', undefined, 3, { words }); assert(new Set(s.words).size === 3 && s.words.every(w => Sketch.WORDS[words].includes(w))); }
    console.log(`draw and guess: ${all.length} words, kept secret all the way; points, hints and people who leave are right`);
  } finally { Date.now = real; }
}
// Spy: nothing secret leaves the host before the end, bad votes are refused, and each way to win works.
{
  const all = Object.values(Spy.WORDS).flat(), rules = { spies: 2, minutes: 5 }, vote = (seats, word) => ({ t: 'vote', seats, ...(word && { word }) });
  assert.equal(new Set(all).size, all.length);
  assert.equal(new Set(all.map(() => Spy.setup('spy', undefined, 5, rules).word)).size, all.length, 'a word came back too soon');
  assert.deepEqual([3, 4, 5, 12].map(Spy.mostSpies), [1, 1, 2, 5]);
  const round = (found, guess) => { // the others all vote for the spies, or each for somebody else
    const s = Spy.setup('spy', undefined, 5, rules), honest = [0, 1, 2, 3, 4].filter(i => !s.spies.includes(i)), [a, b] = s.spies;
    const secret = () => [0, 1, 2, 3, 4].forEach(i => {
      const v = Spy.view(s, i), text = JSON.stringify(v);
      assert.deepEqual(Object.keys(v), ['players', 'rules', 'round', 'phase', 'turn', 'voted', 'result', 'spy', 'word', 'left']);
      assert.deepEqual([v.spy, v.word, v.result, text.includes(s.word)], [s.spies.includes(i), v.spy ? null : s.word, null, !v.spy]);
    });
    secret();
    assert(!Spy.legal(s, 1, { t: 'next' }) && !Spy.legal(s, 0, vote([])), 'only the host ends the talk, and nobody votes before that');
    Spy.apply(s, found ? -1 : 0, { t: 'next' });
    for (const m of [null, {}, { t: 'next' }, { t: 'vote' }, vote([0]), vote([1, 1]), vote([1, 2, 3]), vote([5]), vote([-1]), vote([1.5]), vote(['1']), vote('12'), vote([1], 'Nonsense'), { t: 'vote', seats: [], word: ['Zoo'] }]) assert.throws(() => Spy.apply(s, 0, m), /illegal/);
    assert(!Spy.legal(s, -1, vote([])) && !Spy.legal(s, 9, vote([])));
    Spy.apply(s, a, vote([b], guess ? s.word : all.find(w => w !== s.word)));
    assert(!Spy.legal(s, a, vote([])), 'one vote each');
    honest.forEach((i, k) => { secret(); Spy.apply(s, i, vote(found ? [a, b] : [honest[(k + 1) % 3]], s.word)); }); // only a spy's guess counts
    assert.equal(s.turn, b);
    Spy.apply(s, b, Spy.bot());
    assert.deepEqual([s.phase, s.result.found, s.result.guesses.length, Spy.view(s, a).word], ['over', found, 1, s.word]);
    return s.result.winner;
  };
  for (let i = 0; i < 50; i++) assert.deepEqual([round(true, false), round(true, true), round(false, true), round(false, false)], ['players', 'spies', 'spies', 'spies']);
  console.log(`spy: ${all.length} words, secrets kept, every ending checked`);
}
// Chess: the number of move sequences from these positions is known, and every kind of draw is called.
{
  for (const [fen, ...counts] of [
    ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', 20, 400, 8902], ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', 48, 2039, 97862], ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', 14, 191, 2812, 43238],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -', 6, 264, 9467], ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -', 44, 1486, 62379],
  ]) assert.deepEqual(counts.map((_, n) => Chess.perft(Chess.read(fen), n + 1)), counts);
  const game = fen => Chess.start(Chess.setup('chess', undefined, 2, { white: 'host' }), fen), go = (s, ...moves) => { for (const m of moves) Chess.apply(s, s.turn, { t: 'move', from: Chess.squareAt(m), to: Chess.squareAt(m.slice(2)), ...(m[4] && { promo: 5 }) }); return s; };
  assert.deepEqual(go(game('k7/8/1K6/8/8/8/8/2Q5 w - -'), 'c1c7').result, { winner: null, why: 'stalemate' });
  assert.deepEqual(go(game('4k3/8/8/8/8/8/3r4/4K3 w - -'), 'e1d2').result, { winner: null, why: 'few' });
  const s = game('4k3/7r/8/8/8/8/7R/4K3 w - -');
  go(s, 'h2g2', 'h7g7', 'g2h2', 'g7h7', 'h2g2', 'h7g7', 'g2h2');
  assert.equal(s.result, null);
  assert.equal(go(s, 'g7h7').result.why, 'again');
  const slow = Object.assign(game('4k3/7r/8/8/8/8/7R/4K3 w - -'), { quiet: 99 });
  assert.equal(go(slow, 'h2g2').result.why, 'quiet');
  const fresh = game('4k3/3P4/8/8/8/8/8/4K3 w - -'), before = JSON.stringify(fresh);
  for (const m of [null, {}, { t: 'move' }, { t: 'move', from: 60, to: 44 }, { t: 'move', from: 4, to: 3 }, { t: 'move', from: 60.5, to: 52 }, { t: 'move', from: 11, to: 3, promo: 6 }, { t: 'move', from: 11, to: 3 }, { t: 'move', from: 60, to: 52, promo: 5 }]) assert.throws(() => Chess.apply(fresh, 0, m), /illegal/);
  assert(!Chess.legal(fresh, 1, { t: 'resign' }) && JSON.stringify(fresh) === before);
  let points = 0; // a better level beats a worse one
  for (let n = 0; n < 4; n++) {
    const s = Chess.setup('chess', undefined, 2, { white: n % 2 ? 'guest' : 'host' });
    for (let i = 0; !s.result && i < 300; i++) {
      const m = chessThink({ board: s.board, seen: s.seen, ...Chess.LEVELS[s.turn ? 'easy' : 'normal'], ms: 40 }).move;
      Chess.apply(s, s.turn, { t: 'move', from: m & 63, to: m >> 6 & 63, ...(m >> 12 && { promo: m >> 12 }) });
      assert.equal(s.board.cells.filter(p => Math.abs(p) === 6).length, 2);
    }
    points += s.result?.winner === 0 ? 1 : s.result?.winner === 1 ? 0 : .5;
  }
  assert(points >= 3, `normal scored only ${points} of 4 against easy`);
  console.log(`chess: rules ok; normal scored ${points}/4 against easy`);
}
// Backgammon: two ways of finding all moves agree, hitting odds match the well-known table, and every way to score and double.
{
  const { lay, START } = Gammon, die = () => 1 + Math.floor(Math.random() * 6), put = (mine, theirs, dice, more, rules) => Object.assign(Gammon.start(Gammon.setup('backgammon', undefined, 2, { target: 5, ...rules }), [mine, theirs], dice), more);
  const ends = (b, dice, out = new Set()) => { const next = Gammon.steps(b, dice); if (!next.length || b[0][0] === 15) out.add(b[0][0] === 15 ? 'won' : String(b)); else for (const [f, t, d] of next) { const left = [...dice]; left.splice(left.indexOf(d), 1); ends(Gammon.step(b, f, t), left, out); } return out; };
  for (let n = 0, b = [START(), START()]; n < 1500; n++) {
    const dice = Dice.fan([die(), die()]), fast = Dice.plays(b, dice), some = fast[Math.random() * fast.length | 0] ?? b;
    if (dice.length < 4 || n % 10 === 0) { const slow = ends(b, dice), quick = new Set(fast.length ? fast.map(p => p[0][0] === 15 ? 'won' : String(p.slice(0, 2))) : [String(b)]); assert.deepEqual(slow.has('won') ? 'won' : [...slow].sort(), quick.has('won') ? 'won' : [...quick].sort()); }
    b = some[0][0] === 15 ? [START(), START()] : [some[1], some[0]];
  }
  const hit = far => { let n = 0; for (let a = 1; a < 7; a++) for (let c = 1; c < 7; c++) n += Dice.plays([lay([24, 1]), lay([1 + far, 1])], Dice.fan([a, c])).some(p => p[1][25]); return n; };
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 18, 20].map(hit), [11, 12, 14, 15, 15, 17, 6, 6, 5, 3, 2, 3, 1, 1, 1]);
  const all = (mine, theirs, dice) => Gammon.steps([lay(...mine), lay(...theirs)], dice).map(s => s.join('-')).sort();
  assert.deepEqual(all([[10, 1]], [[25 - 4, 2], [25 - 1, 2]], [6, 3]), ['10-7-3']); // both dice can't be used together here, 6 lands on a block
  assert.deepEqual(all([[10, 1]], [[25 - 1, 2]], [6, 3]), ['10-4-6']); // either die fits but not both: the bigger one
  assert.deepEqual(all([[25, 1], [6, 2]], [[6, 2]], [6, 2]), ['25-23-2']); // the bar comes first, and 6 is blocked
  assert.deepEqual(all([[5, 1], [3, 1]], [[1, 1]], [6]), ['5-0-6']);
  assert.deepEqual(all([[7, 1], [3, 1]], [[1, 1]], [4]), ['7-3-4']); // not everyone is home
  const two = Gammon.routes([lay([13, 1]), lay([25 - 10, 1])], [3, 1]); assert.deepEqual(Object.keys(two[13]), ['10', '12']); // going on to 9 hits or not, depending on the way: choose step by step
  for (let n = 0; n < 200; n++) { const s = Gammon.setup('backgammon'); assert(s.dice[0] !== s.dice[1] && (s.dice[0] > s.dice[1]) === (s.turn === 0)); }

  const finish = (theirs, more, rules) => { const s = put(lay([1, 1]), theirs, [2, 1], more, rules); return Gammon.apply(s, 0, { t: 'move', from: 1, to: 0 }); };
  for (const [theirs, times] of [[lay([1, 14]), 1], [lay([6, 15]), 2], [lay([6, 14], [19, 1]), 3], [lay([6, 14], [25, 1]), 3], [lay([6, 14], [18, 1]), 2]]) { const s = finish(theirs); assert.deepEqual([s.result.times, s.score[0], s.phase], [times, times, 'handover']); }
  assert.deepEqual(finish(lay([6, 15]), { cube: { value: 4, owner: 0 } }).phase, 'over');
  const s = put(START(), START(), null);
  for (const m of [null, {}, { t: 'move', from: 13, to: 7 }, { t: 'take' }, { t: 'done' }, { t: 'next' }, { t: 'undo' }]) assert.throws(() => Gammon.apply(s, 0, m), /illegal/);
  assert(Gammon.mayDouble(s, 0) && !Gammon.legal(s, 1, { t: 'double' }));
  Gammon.apply(s, 0, { t: 'double' });
  assert(!Gammon.legal(s, 0, { t: 'roll' }) && !Gammon.legal(s, 0, { t: 'take' }));
  Gammon.apply(s, 1, { t: 'take' });
  assert(s.turn === 0 && s.cube.value === 2 && s.cube.owner === 1 && !Gammon.mayDouble(s, 0));
  Object.assign(s, { turn: 1, mover: 1 });
  Gammon.apply(s, 1, { t: 'double' });
  Gammon.apply(s, 0, { t: 'drop' });
  assert.deepEqual([s.score, s.result.why, s.phase], [[0, 2], 'drop', 'handover']);
  const last = finish(lay([1, 14]), { score: [3, 0] }); // 4 of 5: one game without doubling, and then it's allowed again
  assert.equal(last.crawford, 'now');
  Gammon.apply(last, 1, { t: 'next' });
  assert(last.round === 2 && !Gammon.mayDouble(Object.assign(last, { phase: 'roll', turn: 1 }), 1));
  const after = Gammon.apply(Gammon.start(last, [lay([6, 15]), lay([1, 1])], [2, 1], 1), 1, { t: 'move', from: 1, to: 0 });
  assert(after.crawford === 'after' && after.score[1] === 2);
  Gammon.apply(after, 0, { t: 'next' });
  assert(Gammon.mayDouble(Object.assign(after, { phase: 'roll', turn: 1 }), 1) && !Gammon.mayDouble(Object.assign(after, { turn: 0 }), 0));
  assert(!Gammon.mayDouble(put(START(), START(), null, {}, { target: 1 }), 0) && !Gammon.mayDouble(put(START(), START(), null, {}, { cube: 'off' }), 0));
  const back = put(START(), START(), [3, 1]);
  for (const m of [{ from: 8, to: 5 }, { from: 6, to: 5 }]) Gammon.apply(back, 0, { t: 'move', ...m });
  assert(!('next' in Gammon.view({ ...back, next: [[1, 1]] })));
  Gammon.apply(back, 0, { t: 'undo' });
  assert(String(back.men[0]) === String(START()) && back.unused.length === 2 && !Gammon.legal(back, 0, { t: 'done' }));

  const start = Dice.soon([START(), START()]);
  assert(Math.abs(start[0] - .525) < .03 && Math.abs(start[1] - .15) < .04, `the first roll is worth ${start}`); // known from long studies
  let sum = 0, games = 0, doubles = 0;
  while (games < 120) { // whole matches through the real rules
    const s = Gammon.setup('backgammon', undefined, 2, { target: 5 });
    for (let i = 0; s.phase !== 'over'; i++) {
      const quiet = s.phase === 'handover' || s.phase === 'stuck', m = quiet ? { t: 'next' } : Gammon.bot({ ...Gammon.view(s), rules: { ...s.rules, level: s.turn ? 'easy' : 'normal' } }, s.turn);
      Gammon.apply(s, s.turn, m);
      doubles += m.t === 'take';
      if (s.phase === 'handover' || s.phase === 'over') { games++; sum += s.result.winner ? -s.result.points : s.result.points; }
      assert(i < 5000 && s.men.every(men => men.reduce((a, b) => a + b) === 15 && men.every(n => n >= 0)));
    }
  }
  assert(sum > 0 && doubles > 5, `normal: ${sum} points ahead of easy, ${doubles} doubles`);
  console.log(`backgammon: rules ok; first roll wins ${(start[0] * 100).toFixed(1)}%; normal won ${sum} points more than easy in ${games} games`);
}
// The lessons: play each one from start to end. Every move must be allowed, the wanted move must count and others must not,
// what the text claims must be true, and going back must give the same position.
{
  const engines = { gin: Gin, bluff: Bluff, seven: Liar, evil7: Evil, holdem: Poker, go: Go, othello: Othello, tictactoe: Tic, dots: Dots, chess: Chess, 'chess+': Chess, backgammon: Gammon, 'backgammon+': Gammon };
  const settings = { target: 7, aces: 3, style: 'classic' }, plain = s => JSON.stringify(s, (k, v) => k === 'dead' || k === 'lead' ? undefined : v);
  let taught = 0, wrong = 0;
  for (const key of [...Object.keys(T.POWER), ...Object.keys(engines)]) {
    const engine = engines[key] ?? T, more = key.endsWith('+'), id = key === 'seven' ? 'bluff' : key.replace('+', ''), lesson = Lessons.lessonFor(id, { ...settings, style: key === 'seven' ? 'seven' : 'classic' }, more), { steps } = lesson;
    let s = Lessons.position(engine, id, lesson, 0);
    for (const [i, step] of steps.entries()) {
      const about = `${key}, step ${i + 1}: `;
      if (step.set) s = Lessons.position(engine, id, lesson, i);
      assert.equal(plain(Lessons.position(engine, id, lesson, i)), plain(s), about + 'going back gives another position');
      step.auto?.forEach(a => Lessons.others(engine, s, a));
      assert(!step.expect || step.expect(s), about + 'the text claims something that is not true');
      assert(step.text.length < 216 && !/[{}]|undefined/.test(step.text), about + 'text');
      const faces = (s.hands ?? []).flat().concat(s.stock ?? [], s.pile ?? [], s.trick?.map(t => t.card) ?? [], s.board ?? []).filter(Number.isInteger);
      assert.equal(new Set(faces).size, faces.length, about + 'the same card twice');
      if (step.ladder) { const p = step.lay.flatMap(([, cards]) => cards).map(x => T.POWER[id](T.rankOf(x))); assert(p.every((x, k) => !k || x < p[k - 1]), about + 'order'); }
      if (step.sets) assert.equal(Gin.arrange(step.lay.flatMap(([, cards]) => cards)).points, 0);
      if (step.hands) step.lay.forEach(([name, cards]) => { const is = Poker.nameOf(Poker.evaluate(cards)); assert(is.includes(name.toLowerCase()) || (name === 'High card' && is.endsWith('high')), about + is); });
      if (step.eyes) for (const at of step.eyes) assert(!Go.legal(s, 1, { t: 'place', at }), about + 'an eye can be filled');
      if (!step.want) continue;
      assert.equal(s.turn, 0, about + 'not your turn');
      assert(engine.legal(s, 0, step.want) && Lessons.isRight(step, step.want) && step.hint, about + 'the wanted move');
      if (key === 'othello') { const sizes = Othello.places(s.cells, 1).map(at => Othello.flips(s.cells, at, 1).length).sort((a, b) => b - a); if (step.best) assert(sizes[0] === step.best && sizes[1] < step.best, about + sizes); }
      if (id === 'chess' && step.best) { // is it really the move to play?
        const { rated } = chessThink({ board: s.board, ms: 1e5, depth: s.board.cells.every(p => p % 6 < 2 && p % 6 > -2) ? 12 : s.board.cells.filter(Boolean).length < 9 ? 6 : 4, rate: true }), move = step.want.from + step.want.to * 64 + (step.want.promo ?? 0) * 4096;
        const value = rated.find(r => r[0] === move)[1], next = rated.find(r => r[0] !== move)?.[1] ?? -Infinity;
        assert(value > rated[0][1] - 60 && (step.best !== 'only' || value > next), `${about}worth ${value}, the best is ${rated[0]}`);
      }
      if (key === 'dots' && step.best) assert(Lessons.isRight(step, Dots.bot({ ...s, rules: { ...s.rules, level: 'hard' } }, 0)), about + 'the computer would draw another line');
      if (id === 'backgammon') {
        assert(s.men.every(men => men[0] >= 0) && s.men[0].every((n, p) => !n || p < 1 || p > 24 || !s.men[1][25 - p]), about + 'both on one point');
        if (step.want.t === 'double' && s.men[1][0] === 14) assert.equal([1, 2, 3, 4, 5, 6].flatMap(a => [1, 2, 3, 4, 5, 6].map(c => Dice.plays(Gammon.boardOf(s, 0), Dice.fan([a, c])).some(p => p[0][0] === 15))).filter(Boolean).length, 19);
        if (step.best && step.want.t !== 'move') {
          const mover = s.phase === 'roll' ? 0 : 1, chance = Dice.soon(Gammon.boardOf(s, mover)), say = Dice.cube(s, mover, chance);
          assert({ double: say.double, roll: !say.double, take: say.take, drop: !say.take }[step.want.t], `${about}${JSON.stringify(say)}, ${chance}`);
        } else if (step.best) { // the best way to go on after this move, against the best way without it
          const b = Gammon.boardOf(s, 0), left = [...s.unused], after = Gammon.routes(b, left)[step.want.from][step.want.to].reduce((b, [from, to, die]) => { left.splice(left.indexOf(die), 1); return Gammon.step(b, from, to); }, b);
          const key = p => String(p.slice(0, 2)), mine = new Set(left.length ? Dice.plays(after, left).map(key) : [key(after)]), all = Dice.rate(b, s.unused, 12), worth = all.find(([, p]) => mine.has(key(p)))[0], next = all.find(([, p]) => !mine.has(key(p)))?.[0] ?? -9;
          assert(worth > next - (step.best === 'only' ? 0 : .06), `${about}worth ${worth}, without it ${next}`);
        }
      }
      const tries = engine.moves?.(s, 0) ?? (id === 'chess' ? Chess.movesFrom(s.board) : [{ t: 'fold' }, { t: 'check' }, { t: 'call' }, { t: 'raise', to: 900 }, { t: 'believe' }, { t: 'doubt' }, { t: 'accept' }, { t: 'pass' }, { t: 'resign' }, { t: 'put', cards: [s.hands?.[0]?.at(-1)], rank: 6 }].filter(m => engine.legal(s, 0, m)));
      wrong += tries.filter(m => !Lessons.isRight(step, m)).length;
      Lessons.yours(engine, s, step);
      taught++;
    }
    assert(!steps.at(-1).want, key + ': the last step must not wait for a move');
  }
  const hands = Lessons.lessonFor('holdem', settings).steps.filter(s => s.hands).flatMap(s => s.lay.map(([, cards]) => Poker.evaluate(cards)));
  assert(hands.length === 9 && hands.every((x, i) => !i || x < hands[i - 1])); // best first
  assert(wrong > 100);
  console.log(`lessons: ${taught} moves taught, every claim checked`);
}
// Deadzone: the same island from one seed, you stand on what is drawn, walls stop you, feet stay put while walking
{
  const t0 = Date.now(), w = makeWorld(7), s = w.spawn;
  assert(Date.now() - t0 < 10000 && w.towns.length >= 4, 'towns: ' + w.towns.length);
  assert.equal(makeWorld(7).height(123.4, -55.5), w.height(123.4, -55.5));
  for (const ch of w.group.children.slice(20, 24)) { // the middle of each drawn triangle is at the height we stand on
    const p = ch.children[0].geometry.attributes.position.array;
    for (let i = 0; i < p.length; i += 9 * 37) assert(Math.abs(w.height((p[i] + p[i + 3] + p[i + 6]) / 3, (p[i + 2] + p[i + 5] + p[i + 8]) / 3) - (p[i + 1] + p[i + 4] + p[i + 7]) / 3) < 1e-3);
  }
  assert(Math.abs(w.ray({ x: 300, y: 500, z: 200 }, { x: 0, y: -1, z: 0 }, 1000).t - (500 - w.height(300, 200))) < 0.01);
  let walls = 0;
  for (let a = 0; a < 6.28; a += 0.2) { // just inside a wall, a body is pushed out, and stays out
    const d = { x: Math.sin(a), y: 0, z: Math.cos(a) }, o = { x: s.x, y: s.y + 1, z: s.z }, hit = w.ray(o, d, 60);
    if (hit.what !== 'wall') continue;
    walls++;
    const p = { x: o.x + d.x * (hit.t + 0.1), y: s.y, z: o.z + d.z * (hit.t + 0.1) }, q = { ...p };
    w.push(p, 0.32, 1.8);
    assert(Math.hypot(p.x - q.x, p.z - q.z) > 0.2);
    const r = { ...p }; w.push(r, 0.32, 1.8);
    assert(Math.hypot(r.x - p.x, r.z - p.z) < 1e-6);
  }
  assert(walls > 3, 'walls ' + walls);
  const me = new Soldier(), go = (n, vx, vz, f) => { for (let i = 0; i < n; i++) { me.pos.x += vx / 60; me.pos.z += vz / 60; me.pos.y = w.floor(me.pos.x, me.pos.z, me.pos.y + 0.3); me.vel.set(vx, 0, vz); me.update(1 / 60, w); f?.(); } };
  const ground = f => w.floor(f.at.x, f.at.z, me.pos.y + 0.3) + ANKLE;
  me.pos.set(s.x, s.y, s.z); go(30, 0, 0);
  for (const f of me.feet) assert(Math.abs(f.at.y - ground(f)) < 0.01);
  for (const speed of [1.6, 4.6, 6.8]) {
    let slide = 0, was = null, steps = 0;
    me.onStep = () => steps++;
    go(20, speed, 0);
    go(150, speed, 0, () => { const f = me.feet[0], down = f.at.y - ground(f) < 0.002; if (down && was) slide = Math.max(slide, Math.hypot(f.at.x - was.x, f.at.z - was.z)); was = down ? f.at.clone() : null; });
    assert(slide < 0.005 && steps > 3, `${speed} m/s: slide ${slide}, steps ${steps}`);
  }
  go(60, 0, 0); me.peek = 0; go(30, 0, 0); const upright = me.Wp[5].clone(); // a lean moves the head as far as its hit box
  for (const k of [-1, 1]) { me.peek = k; go(30, 0, 0); const moved = me.Wp[5].clone().sub(upright), right = -moved.x * Math.cos(me.aimYaw) + moved.z * Math.sin(me.aimYaw); assert(Math.abs(right - k * PEEK.head) < 0.06, `lean ${k}: head moved ${right}`); }
  me.peek = 0; go(30, 0, 0);
  const ahead = () => { const d = me.Wp[5].clone().sub(me.pos); return Math.sin(me.aimYaw) * d.x + Math.cos(me.aimYaw) * d.z; }, stood = ahead();
  me.sprint = 1; go(90, Math.sin(me.aimYaw) * 6.8, Math.cos(me.aimYaw) * 6.8); // a sprinter's head, over a stride, is where its hit box is
  let out = 0, hand = 9, free = 0; go(60, Math.sin(me.aimYaw) * 6.8, Math.cos(me.aimYaw) * 6.8, () => { out += (ahead() - stood) / 60; hand = Math.min(hand, me.Wp[11].y - me.Wp[3].y); free = Math.max(free, me.Wp[8].y - me.Wp[3].y); });
  assert(Math.abs(out - SPRINT_HEAD) < 0.08, `sprint head ${out}`); assert(hand > 0 && free > 0, `gun hand ${hand}, free arm ${free}`);
  me.sprint = 0; go(30, 0, 0);
  const a = me.pos.clone().set(0, 1, 0), t = a.clone().set(0.3, 0.4, 0.2), j = a.clone();
  twoBone(a, t, THIGH, SHIN, a.clone().set(0, 0, 1), j);
  assert(Math.abs(j.distanceTo(a) - THIGH) < 1e-6 && Math.abs(j.distanceTo(t) - SHIN) < 1e-6 && j.z > 0.1);
  console.log(`deadzone: ${w.towns.length} towns, ${walls} walls tried, made in ${Date.now() - t0} ms`);
}
// Deadzone throwables and gear: each does its job, and bots react to it
{
  const w = makeWorld(7), scene = new THREE.Scene(), fx = makeFx(scene), cam = new THREE.PerspectiveCamera(), Q = { vis: 200, anim: 90, items: 60 }, seen = {};
  const ui = new Proxy({}, { get: (_, k) => v => { seen[k] = v; } });
  const pc = { mx: 0, mz: 0, run: false, aim: false, jump: false, crouch: false, prone: false, fire: false, firePressed: false, reload: false, swap: false, slot: -1, plate: false, med: false, use: false, usePressed: false, yaw: 0, pitch: 0, aimO: new THREE.Vector3(), aimD: new THREE.Vector3(0, 0, 1) };
  const T = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = T.me, foe = T.agents[5], t0 = w.towns[0];
  const tick = (n = 1) => { for (let f = 0; f < n; f++) { cam.position.copy(me.s.pos); T.tick(1 / 30, pc); } };
  const stand = (a, dx = 0, dz = 0) => { const x = t0.x + dx, z = t0.z + dz; a.s.pos.set(x, w.floor(x, z, w.height(x, z) + 1.5), z); Object.assign(a, { state: 'ground', hp: 100, armor: 0, slow: 0 }); a.s.mode = 'stand'; a.s.placed = false; Object.assign(a.p, { vx: 0, vz: 0, vy: 0, grounded: true }); };
  const clear = () => { for (const a of T.agents) if (a !== me) { a.state = 'out'; a.s.pos.set(9999, -50, 9999); } T.nades.length = T.fires.length = 0; for (const it of T.items.splice(0)) scene.remove(it.mesh); };
  const pop = (nk, at, by = me) => T.nades.push({ nk, by, pos: at.clone(), vel: new THREE.Vector3(), t: 9, mesh: new THREE.Group(), rest: true });
  T.judgeT = 1e9; clear(); stand(me, 0, -60); stand(foe);
  { // incendiary
    const d0 = foe.s.pos.clone(); foe.hp = 1000; pop('fire', d0); tick(2);
    assert(T.fires.length && foe.hp < 1000, `incendiary burns: ${foe.hp}`);
    tick(90);
    assert(foe.s.pos.distanceTo(d0) > 3.5, `a bot gets out of the fire: ${foe.s.pos.distanceTo(d0).toFixed(1)}`);
    T.fires.length = 0;
  }
  { // flashbang blinds (white screen for you, lost bot), the stun only slows
    clear(); stand(me, 0, -60); stand(foe); foe.yaw = 0; foe.bot.stun = 0;
    const by = foe.s.pos.clone().add(new THREE.Vector3(0, 1.4, 3));
    pop('flash', by); tick(1); assert(foe.bot.stun > 1 && !(foe.slow > 0), `flashed: ${foe.bot.stun} ${foe.slow}`);
    foe.bot.stun = 0; pop('stun', by); tick(1); assert(foe.slow > 1 && !foe.bot.stun, `stunned: ${foe.slow} ${foe.bot.stun}`);
    stand(me); cam.position.copy(me.s.pos).y += 1.6; cam.lookAt(me.s.pos.x, me.s.pos.y + 1.4, me.s.pos.z + 5);
    delete seen.flash; T.nades.push({ nk: 'flash', by: foe, pos: me.s.pos.clone().add(new THREE.Vector3(0, 1.4, 3)), vel: new THREE.Vector3(), t: 9, mesh: new THREE.Group(), rest: true });
    T.tick(1 / 30, pc); assert(seen.flash > 1, `your screen: ${seen.flash}`);
    const run = () => { const x = me.s.pos.x, z = me.s.pos.z; pc.mz = 1; tick(20); pc.mz = 0; return Math.hypot(me.s.pos.x - x, me.s.pos.z - z); };
    stand(me); const free = run(); stand(me); me.slow = 5; const slowed = run();
    assert(slowed < free * 0.7, `slowed: ${slowed.toFixed(1)} of ${free.toFixed(1)} m`);
  }
  { // the repair kit makes worn armor whole; bought, carried and put down for good
    clear(); stand(me); me.armor = 20; me.cash = 9999;
    assert.equal(T.buy('repair'), 'ok'); assert(me.kit.repair === 1 && me.kitPick === 'repair' && T.carried().some(e => e.kind === 'gear'));
    pc.gear = true; tick(1); pc.gear = false; assert(me.armor === 20, 'it takes a while'); tick(100);
    assert(me.armor === 50 && me.kit.repair === 0, `repaired: ${me.armor} ${me.kit.repair}`);
  }
  { // the claymore: only what walks in front of it, and a bot that sees it goes round
    const set = () => { clear(); stand(me); me.kit.mine = 1; me.kitPick = 'mine'; me.yaw = 0; pc.yaw = 0; pc.gear = true; tick(1); pc.gear = false; tick(90); return T.placed[0]; };
    let m = set(); assert(m && me.kit.mine === 0, 'a claymore is put down');
    stand(foe, 0, -1.5); foe.bot.goal.copy(foe.s.pos); foe.bot.think = 99; tick(3); assert(T.placed.length === 1 && foe.hp === 100, 'not from behind');
    const z = m.pos.z - t0.z; stand(foe, 0, z + 3); foe.bot.goal.copy(foe.s.pos); tick(2);
    assert(!T.placed.length && (foe.state === 'dead' || foe.hp < 50), `it goes off: ${T.placed.length} ${foe.hp}`);
    let went = 0; const random = Math.random; Math.random = () => 0; // this bot notices it
    try { m = set(); stand(me, 40, 0); stand(foe, 0, m.pos.z - t0.z + 9); foe.yaw = Math.PI;
      for (let f = 0; f < 120; f++) { foe.bot.goal.set(m.pos.x, 0, m.pos.z + 0.5); foe.bot.think = 99; foe.bot.target = null; tick(1); went = Math.max(went, m.pos.z + 9 - foe.s.pos.z); }
    } finally { Math.random = random; }
    assert(went > 2 && T.placed.length === 1 && foe.hp === 100, `a bot keeps off a claymore it sees: walked ${went.toFixed(1)} m, ${foe.hp} hp`);
    T.explode(m.pos.clone(), { by: foe }); assert(!T.placed.length, 'a blast breaks it');
  }
  { // the beacon: you come back to it, twice at most, and an enemy can break it
    const set = () => { clear(); stand(me); me.kit.beacon = 1; me.kitPick = 'beacon'; pc.gear = true; tick(1); pc.gear = false; tick(90); return T.placed.at(-1); };
    const die = () => { stand(foe, 0, 300); stand(me, 30, 0); T.explode(me.s.pos.clone(), { by: me, dmg: 900 }); assert.equal(me.state, 'dead'); tick(120); };
    let o = set(); assert(o?.kind === 'beacon' && o.uses === 2, 'a beacon stands');
    T.judgeT = 0; die(); assert(me.state === 'ground' && me.s.pos.distanceTo(o.pos) < 1 && !T.over, `back at the beacon: ${me.state}`);
    T.judgeT = 1e9; die(); assert(me.state === 'ground' && !T.placed.length, 'the second time uses it up');
    o = set(); stand(me, 40, 0); stand(foe, o.pos.x - t0.x, o.pos.z - t0.z); foe.bot.goal.copy(o.pos); foe.bot.think = 99; tick(60); assert(!T.placed.length, 'an enemy breaks it');
  }
  { // the ammo box feeds your side only, and runs out
    clear(); stand(me); me.kit.ammobox = 1; me.kitPick = 'ammobox'; pc.gear = true; tick(1); pc.gear = false; tick(40);
    const o = T.placed.at(-1); assert(o?.kind === 'ammobox');
    me.ammo = 0; stand(me, o.pos.x - t0.x, o.pos.z - t0.z - 1); tick(40); assert(me.ammo >= 60 && me.ammo <= 120, `a handful a second: ${me.ammo}`);
    for (let k = 0; k < 12; k++) { me.ammo = 0; tick(35); }
    assert(!T.placed.includes(o), 'it runs out');
  }
  T.dispose();
  { // in zombie mode: the claymore kills them, the beacon keeps the match alive; pan mode sells no gear
    const Z = makeGame({ world: w, scene, fx, cam, mode: 'zombie', Q, ui }), z = Z.me, run = n => { for (let f = 0; f < n; f++) { cam.position.copy(z.s.pos); Z.tick(1 / 30, pc); } };
    z.kit.mine = 1; z.kitPick = 'mine'; pc.yaw = z.yaw = 0; pc.gear = true; run(1); pc.gear = false; run(90);
    const m = Z.placed[0]; assert(m, 'a claymore in zombie mode');
    const walker = Z.horde.add('walker', m.pos.clone().add(new THREE.Vector3(0, 0, 3))); run(2);
    assert(!Z.placed.length && walker.state === 'dead', `it gets the dead too: ${walker.hp}`);
    z.kit.beacon = 1; z.kitPick = 'beacon'; pc.gear = true; run(1); pc.gear = false; run(90);
    for (const a of Z.agents) if (a !== z) { a.state = 'out'; a.s.pos.set(9999, -50, 9999); }
    z.s.pos.x += 8; Z.judgeT = 0; Z.explode(z.s.pos.clone(), { by: z, dmg: 900 }); run(200);
    assert(z.state === 'ground' && !Z.over, `back at the beacon among the dead: ${z.state} ${!!Z.over}`);
    Z.dispose();
    const P = makeGame({ world: w, scene, fx, cam, mode: 'pan', Q, ui }), shelf = P.wares().map(x => x[0]);
    assert(!shelf.some(id => ['repair', 'mine', 'beacon', 'ammobox', 'fire', 'flash'].includes(id)) && !P.items.some(i => i.kind === 'gear'), `pans only: ${shelf}`);
    P.dispose();
  }
}
// Deadzone buildings: in by the door and up the stairs to the loot there; doors, glass and what breaks
{
  const w = makeWorld(7), up = w.spots.filter(s => !s.high && !w.sites.some(a => Math.hypot(a.x - s.x, a.z - s.z) < a.r) && s.y > w.height(s.x, s.z) + 2.5); // the landmarks have their own walk, further down
  let got = 0;
  for (const to of up) { // from the street, by the way it is told, opening what is shut
    const p = { x: to.x, y: 0, z: to.z };
    for (let k = 0; k < 40 && Math.abs(p.y - w.height(p.x, p.z)) > 0.1; k++) { p.x += 3; p.y = w.floor(p.x, p.z, w.height(p.x, p.z) + 0.2); }
    for (let i = 0; i < 60 * 25; i++) {
      const at = w.way(p, to), dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz);
      if (Math.hypot(to.x - p.x, to.z - p.z) < 1.2 && Math.abs(to.y - p.y) < 0.5) { got++; break; }
      if (d > 0.05) { p.x += dx / d * 4 / 60; p.z += dz / d * 4 / 60; }
      w.open(p); w.push(p, 0.32, 1.8); p.y = w.floor(p.x, p.z, p.y);
    }
  }
  assert(up.length > 20 && got > up.length * 0.7, `upstairs reached: ${got} of ${up.length}`);
  w.reset();
  const d = w.doors.find(d => !d.open), across = () => { const p = { x: d.x, y: d.y, z: d.z }; w.push(p, 0.32, 1.8); return Math.hypot(p.x - d.x, p.z - d.z); };
  const shut = across(); w.swing(d, true);
  assert(shut > 0.2 && across() < 0.1, `a shut door stops you, an open one does not: ${shut}`);
  const pane = w.pieces.find(P => P.boxes[0]?.[6] === 'glass'), b = pane.boxes[0], thin = b[3] - b[0] < b[5] - b[2];
  const o = { x: (b[0] + b[3]) / 2 - (thin ? 0.6 : 0), y: (b[1] + b[4]) / 2 + 0.2, z: (b[2] + b[5]) / 2 - (thin ? 0 : 0.6) }, dir = { x: +thin, y: 0, z: +!thin };
  const hit = w.ray(o, dir, 3);
  assert(hit.glass.length === 1 && hit.t > 0.7, 'sight goes through glass');
  assert.equal(w.shot(hit, hit.t, 20).length, 1); assert.equal(w.ray(o, dir, 3).glass.length, 0, 'broken');
  assert(w.blast(pane, 3).every(x => x.mat)); w.reset(); assert.equal(w.ray(o, dir, 3).glass.length, 1, 'whole again');
  console.log(`deadzone buildings: ${got}/${up.length} upstairs rooms reached, ${w.doors.length} doors, ${w.pieces.length} things that break`);
}
// Deadzone sight: nobody sees through a wall or a shut door, follows you behind one, throws from beyond one, or puts a head through a ceiling
{
  const w = makeWorld(7), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), ui = new Proxy({}, { get: () => () => {} });
  const G = makeGame({ world: w, scene, fx: makeFx(scene), cam, mode: 'solo', Q: { vis: 200, anim: 90, items: 60 }, ui }), me = G.me, foe = G.agents[9];
  const pc = { mx: 0, mz: 0, run: false, aim: false, jump: false, crouch: false, prone: false, lean: 0, fire: false, firePressed: false, reload: false, swap: false, slot: -1, plate: false, med: false, use: false, usePressed: false, yaw: 0, pitch: 0, aimO: new THREE.Vector3(), aimD: new THREE.Vector3(0, 0, 1) };
  const put = (a, p) => { a.s.pos.set(p.x, p.y, p.z); Object.assign(a, { state: 'ground', inJail: false, prone: false }); Object.assign(a.s, { peek: 0, crouch: 0 }); a.p.grounded = true; a.p.vx = a.p.vy = a.p.vz = 0; };
  let doors = 0, leaks = 0, leant = 0, thrown = 0, followed = 0;
  for (const d of w.doors) {
    const B = d.shut.boxes[0], nx = B[3] - B[0] < B[5] - B[2] ? 1 : 0, nz = 1 - nx;
    if (d.shut.boxes.length > 1) continue; // a barred gate: you do see between the bars
    for (const k of [-1, 1]) {
      w.swing(d, false);
      const p = { x: d.x + nx * k * 0.05, y: d.y, z: d.z + nz * k * 0.05 }, o = { x: d.x - nx * k * 2, y: d.y, z: d.z - nz * k * 2 };
      w.push(p, 0.32, 1.8);
      if ((p.x - d.x) * nx * k + (p.z - d.z) * nz * k < 0.3) continue;
      put(me, p); put(foe, o);
      doors++;
      if (G.los(foe, me)) leaks++;
      me.yaw = Math.atan2(nz * k, -nx * k); // side on to the door, leaning into it
      me.s.peek = -Math.cos(me.yaw) * nx * -k + Math.sin(me.yaw) * nz * -k > 0 ? 1 : -1;
      if (G.los(foe, me)) leant++;
      me.s.peek = 0;
      const to = G.toss(me, new THREE.Vector3(-nx * k, -0.15, -nz * k)).o;
      if ((to.x - d.x) * nx * k + (to.z - d.z) * nz * k < 0) thrown++;
      if (followed < 1 && doors % 9 === 0) { // the bot had you in view, then the door shut: not one more round, give or take the one in hand
        Object.assign(foe, { guns: ['rifle', null], mag: { rifle: 30 }, slot: 0, yaw: Math.atan2(nx * k, nz * k), pitch: 0, cool: 0 }); foe.s.setGun('rifle');
        Object.assign(foe.bot, { target: me, vis: true, react: 0, think: 0.4, lost: 0, track: 3, rest: 0, burst: 0, nadeT: 99, at: null });
        for (let f = 0; f < 10; f++) { Object.assign(foe.bot, { strafeT: 9, strafe: 0 }); G.tick(1 / 30, pc); w.swing(d, false); put(foe, o); put(me, p); }
        followed += 30 - foe.mag.rifle + 1;
      }
    }
  }
  assert(doors > 100, 'doors tried ' + doors);
  assert.deepEqual([leaks, leant, thrown, followed], [0, 0, 0, 1], `of ${doors} shut doors: seen through ${leaks}, leaning ${leant}, grenade beyond ${thrown}, rounds fired ${followed - 1}`);
  // a jump from a table under a ceiling stops at the ceiling
  const roofed = w.spots.find(s => !s.high && w.ray(new THREE.Vector3(s.x, s.y + 1, s.z), new THREE.Vector3(0, 1, 0), 2.2).what === 'wall'), under = w.ray(new THREE.Vector3(roofed.x, roofed.y + 1, roofed.z), new THREE.Vector3(0, 1, 0), 2.2).t + 1;
  put(me, { x: roofed.x, y: roofed.y + under - 1.9, z: roofed.z });
  let top = 0;
  for (let f = 0; f < 6; f++) { cam.position.copy(me.s.pos); G.tick(1 / 30, { ...pc, jump: f === 0 }); me.p.vy ||= 0; top = Math.max(top, G.eyeOf(me, new THREE.Vector3()).y - roofed.y); }
  assert(top < under, `eye ${top.toFixed(2)} under a ceiling at ${under.toFixed(2)}`);
  // a head lying down reaches further out than the body is held from a wall: the camera there is pulled back
  const wall = { ray: (o, d, max) => ({ t: d.z > 0 && o.z < 0.32 ? Math.min(max, (0.32 - o.z) / d.z) : max }) };
  assert(Math.abs(keepIn(wall, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0.44 }, 0.12).z - 0.2) < 1e-9);
  w.reset(); G.dispose();
  console.log(`deadzone sight: ${doors} shut doors tried`);
}
// Deadzone rescue: one teammate comes for the fallen from far off, another takes over, and nobody bleeds out while being picked up
{
  const w = makeWorld(7), scene = new THREE.Scene(), said = [], ui = new Proxy({}, { get: (_, n) => t => { if (n === 'toast') said.push(t); } });
  const G = makeGame({ world: w, scene, fx: makeFx(scene), cam: new THREE.PerspectiveCamera(), mode: 'squad', Q: { vis: 200, anim: 90, items: 60 }, ui }), me = G.me;
  const pc = { mx: 0, mz: 0, run: false, aim: false, jump: false, crouch: false, prone: false, lean: 0, fire: false, firePressed: false, reload: false, swap: false, slot: -1, plate: false, med: false, use: false, usePressed: false, yaw: 0, pitch: 0 };
  const open = (x, z) => { const p = { x, y: w.floor(x, z, w.height(x, z) + 1.5), z }, q = { ...p }; w.push(q, 0.4, 1.8); return p.y > 1 && p.y < w.height(x, z) + 0.3 && Math.hypot(q.x - x, q.z - z) < 0.01 ? p : null; };
  const put = (a, p) => { a.s.pos.set(p.x, p.y, p.z); Object.assign(a, { state: 'ground', hp: 100, inJail: false }); a.s.mode = 'stand'; a.p.grounded = true; a.p.vx = a.p.vy = a.p.vz = 0; };
  let at, from;
  for (const t of w.towns) for (let k = 0; !from && k < 600; k++) {
    const a = k * 2.4, p = open(t.x + Math.sin(a) * (t.r + k % 40), t.z + Math.cos(a) * (t.r + k % 40)), q = p && open(p.x + Math.sin(k) * 70, p.z + Math.cos(k) * 70);
    if (q && Math.abs(q.y - p.y) < 6) { at = p; from = q; }
  }
  const mates = G.agents.filter(a => a !== me && a.team === me.team), run = (s, until) => { for (let f = 0; f < s * 30; f++) { G.tick(1 / 30, pc); if (until()) return true; } return false; };
  for (const a of G.agents) if (a.team !== me.team) a.state = 'out';
  Object.assign(G.zone, { x: 0, z: 0, r: 5000, wait: 1e9, t: 0 }); G.plane = null;
  put(me, at); mates.forEach((a, i) => put(a, { ...from, x: from.x + i * 1.5 }));
  G.hurt(me, null, 500, new THREE.Vector3(0, 0, 1), me.s.pos.clone(), false, 'rifle');
  assert.equal(me.state, 'down');
  run(1, () => false);
  const first = me.helper;
  assert(first && first.bot.aid === me && mates.filter(a => a.bot.aid).length === 1, 'one helper');
  assert(said.some(t => t === first.name + ' is coming to help'), 'told: ' + said);
  G.hurt(first, null, 500, new THREE.Vector3(0, 0, 1), first.s.pos.clone(), false, 'rifle');
  run(1, () => false);
  assert(me.helper && me.helper !== first && me.helper.state === 'ground', 'another takes over');
  me.timer = 40;
  assert(run(40, () => me.helper?.reviving === me), 'reached');
  me.timer = 0.5;
  assert(run(8, () => me.state !== 'down') && me.state === 'ground', 'picked up: ' + me.state);
  w.reset(); G.dispose();
  console.log('deadzone rescue: picked up from 70 m');
}
// Deadzone ladders: up a radio tower deck by deck in a real match, off at a floor, no climbing when down, a jump hurts
{
  const w = makeWorld(7), scene = new THREE.Scene(), H = makeGame({ world: w, scene, fx: makeFx(scene), cam: new THREE.PerspectiveCamera(), mode: 'solo', Q: { vis: 200, anim: 90, items: 60 }, ui: new Proxy({}, { get: () => () => {} }) }), me = H.me;
  const towers = w.sites.filter(s => s.kind === 'tower'), L = w.ladders.find(l => l.y1 - l.y0 > 30);
  assert(towers.length >= 3 && w.spots.filter(s => s.high && s.gun === 'sniper').length === towers.length, 'towers: ' + towers.length);
  const pc = { mx: 0, mz: 0, run: false, aim: false, jump: false, crouch: false, fire: false, firePressed: false, reload: false, swap: false, slot: -1, plate: false, med: false, use: false, usePressed: false, yaw: Math.atan2(-L.nx, -L.nz), pitch: 0, aimO: new THREE.Vector3(), aimD: new THREE.Vector3(0, 0, 1) };
  const step = (n, fwd = 0, set = {}) => { for (let f = 0; f < n; f++) { Object.assign(pc, { jump: false, usePressed: false }, set, { mx: Math.sin(pc.yaw) * fwd, mz: Math.cos(pc.yaw) * fwd }); H.tick(1 / 30, pc); } };
  const stand = () => { me.s.pos.set(L.x + L.nx * 1.2, L.y0, L.z + L.nz * 1.2); Object.assign(me, { state: 'ground', climb: null, hp: 100, armor: 0 }); me.s.mode = 'stand'; Object.assign(me.p, { vx: 0, vz: 0, vy: 0, grounded: true }); };
  stand(); step(60, 1);
  assert(me.climb && me.s.climb && me.s.pos.y > L.y0 + 2, `on the ladder and going up: ${me.s.pos.y - L.y0}`);
  const rail = new THREE.Vector3(L.x, 0, L.z), off = i => { const h = me.s.Wp[i]; return Math.hypot(h.x - rail.x, h.z - rail.z); };
  assert(off(8) < 0.25 && off(11) < 0.25 && !me.s.gun.obj.visible, `hands on the rungs: ${off(8).toFixed(2)} ${off(11).toFixed(2)}`);
  for (let i = 0; i < 400 && me.s.pos.y < L.stops[1].y - 0.2; i++) step(1, 1);
  step(1, 0, { usePressed: true });
  assert(!me.climb && Math.abs(me.s.pos.y - L.stops[1].y) < 0.01, 'off at the first deck');
  step(30); assert(Math.abs(me.s.pos.y - L.stops[1].y) < 0.01, 'and standing on it');
  pc.yaw += Math.PI; step(20, 0.7); assert(me.climb, 'walking out to the ladder gets on it from the top');
  step(120, 0.7); assert(me.s.pos.y < L.stops[1].y - 3, 'and goes down');
  pc.yaw -= Math.PI; step(2); for (let i = 0; i < 400 && me.climb; i++) step(1, -1); assert(!me.climb && Math.abs(me.s.pos.y - L.y0) < 0.5, 'to the ground: ' + (me.s.pos.y - L.y0));
  stand(); step(700, 1); assert(!me.climb && Math.abs(me.s.pos.y - L.y1) < 0.01, `to the top: ${me.s.pos.y - L.y0} of ${L.y1 - L.y0}`);
  stand(); step(200, 1); const high = me.s.pos.y; step(1, 0, { jump: true }); step(120);
  assert(!me.climb && me.s.pos.y < L.y0 + 0.1 && me.hp < 100, `let go from ${(high - L.y0).toFixed(1)} m: hp ${me.hp}`);
  stand(); me.state = 'down'; me.s.mode = 'down'; me.timer = 30; me.downHp = 100; step(60, 1);
  assert(!me.climb && me.s.pos.y < L.y0 + 0.1, 'no climbing when down');
  console.log(`deadzone ladders: ${towers.length} radio towers, ${w.ladders.length} ladders climbed`);
}
// Deadzone landmarks: from every side, in and up to each loot spot by the way told; every ladder to its top; the same from one seed
{
  const w = makeWorld(7), low = makeWorld(7, { grass: 32, rich: false }), where = w => JSON.stringify([w.sites, w.ladders, w.spots]);
  assert.equal(where(w), where(low));
  { // furniture: the same solid things on every quality; its fine parts go with a broken piece and come back
    const solid = w => JSON.stringify(w.pieces.map(p => p.boxes.map(b => b.slice(0, 7))));
    assert.equal(solid(w), solid(low), 'the same things stand on low and high');
    for (let k = 0; k < 4000; k++) { // trees and rocks too: a ray meets the same ones
      const x = (k * 137 % 1201) - 600, z = (k * 89 % 1187) - 590, from = { x, y: w.height(x, z) + 0.6, z }, way = { x: Math.sin(k), y: 0, z: Math.cos(k) };
      assert.equal(w.ray(from, way, 30).t, low.ray(from, way, 30).t, `low and high differ at ${x} ${z}`);
    }
    w.detail(0, 0, 1e9);
    for (const c of w.cells.values()) assert(c.mesh.geometry.attributes.position.array.every(Number.isFinite), 'furniture: bad corners');
    const P = w.pieces.find(p => p.fine && p.boxes.length > 3), [c] = P.fine, seen = () => c.mesh.geometry.attributes.position.array.slice(...P.at.get(c).range);
    const was = seen();
    w.blast({ x: P.x, y: P.y, z: P.z }, 0.1);
    assert(P.gone && seen().every(v => !v), 'a broken thing is still drawn');
    w.reset();
    assert.deepEqual(seen(), was);
  }
  const big = w.sites.filter(s => s.kind !== 'tower');
  assert(big.length && w.sites.length > big.length, 'landmarks: ' + w.sites.map(s => s.kind));
  let got = 0, all = 0;
  for (const s of big) {
    const mine = w.spots.filter(q => { const [u, v] = into(s, q.x, q.z); return !q.high && Math.abs(u) < s.w / 2 && Math.abs(v) < s.d / 2; });
    assert(mine.length > 10 && mine.some(q => q.y > s.y + 5), s.kind + ' loot ' + mine.length);
    for (const [u, v] of [[0, -s.d / 2 - 8], [0, s.d / 2 + 8], [-s.w / 2 - 8, 0], [s.w / 2 + 8, 0]]) for (const to of mine) {
      const [x, z] = out(s, u, v), p = { x, y: w.height(x, z), z };
      let last = { x, z }, detour = 0, turn = 1;
      w.reset(); all++;
      for (let i = 0; i < 60 * 90; i++) {
        if (Math.hypot(to.x - p.x, to.z - p.z) < 1.3 && Math.abs(to.y - p.y) < 0.6) { got++; break; }
        const at = w.way(p, to), d = Math.hypot(at.x - p.x, at.z - p.z);
        if (d > 0.05) {
          let dx = (at.x - p.x) / d, dz = (at.z - p.z) / d;
          if (detour > 0) { detour -= 1 / 60; [dx, dz] = [dx * 0.3 - dz * turn, dz * 0.3 + dx * turn]; }
          p.x += dx * 4 / 60; p.z += dz * 4 / 60;
        }
        if (i % 36 === 35) { if (Math.hypot(p.x - last.x, p.z - last.z) < 0.5) { detour = 0.8; turn = Math.floor(i / 36) % 3 ? 1 : -1; } last = { x: p.x, z: p.z }; }
        w.open(p); w.push(p, 0.32, 1.8); p.y = w.floor(p.x, p.z, p.y);
      }
    }
  }
  assert(got >= all * 0.97, `rooms reached: ${got} of ${all}`);
  w.reset();
  for (const L of w.ladders) {
    const p = { x: L.x + L.nx * 0.45, y: L.y0, z: L.z + L.nz * 0.45 };
    p.y = w.floor(p.x, p.z, L.y0 + 0.3);
    const on = mount(w.ladders, p, -L.nx, -L.nz, true);
    let end = null;
    for (let i = 0; on && !end && i < 3000; i++) end = climb(on, p, 1 / 60, 1, 0, false, false);
    assert(end && Math.abs(end.y - L.y1) < 0.01 && Math.abs(w.floor(end.x, end.z, end.y) - end.y) < 0.02, `ladder at ${L.x}, ${L.z}: its top is stood on`);
    const q = { x: end.x, y: end.y, z: end.z }; w.push(q, 0.32, 1.8);
    assert(Math.hypot(q.x - end.x, q.z - end.z) < 0.01, 'and there is room there');
  }
  console.log(`deadzone landmarks: ${w.sites.map(s => s.kind).join(', ')}; ${got}/${all} trips to their loot, ${w.ladders.length} ladders`);
}
// Deadzone streets: nothing put beside the roads between places stands in them
{
  const w = makeWorld(7);
  let tried = 0, hit = [];
  for (const [ax, az, bx, bz] of w.roads) {
    const long = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / long, dz = (bz - az) / long;
    for (let d = 0; d < long; d += 1) for (const e of [-3, 0, 3]) {
      const x = ax + dx * d - dz * e, z = az + dz * d + dx * e;
      if (w.towns.some(t => Math.hypot(t.x - x, t.z - z) < t.r + 4) || w.bridges.some(b => Math.hypot(b.x - x, b.z - z) < 30) || w.sites.some(a => Math.hypot(a.x - x, a.z - z) < a.r + 10) || w.harbour && Math.hypot(w.harbour.x - x, w.harbour.z - z) < 100 || w.field && Math.abs(w.field.x - x) < 240 && Math.abs(w.field.z - z) < 80) continue;
      const p = { x, y: w.height(x, z), z };
      w.push(p, 0.6, 1.8); tried++;
      if (Math.hypot(p.x - x, p.z - z) > 0.01) hit.push([Math.round(x), Math.round(z)]);
    }
  }
  assert(tried > 500 && !hit.length, `in the road: ${hit.length} of ${tried}, ${JSON.stringify(hit.slice(0, 5))}`);
}
// Deadzone boats: tied up on water, they sail, stop at the shore, and you step off onto the jetty
{
  const w = makeWorld(7), R = makeRide('boat', w.moorings[0].x, 0, w.moorings[0].z, w.moorings[0].yaw);
  assert(w.moorings.length >= 4 && w.moorings.every(m => w.height(m.x, m.z) < -1), 'moorings on water');
  for (let f = 0; f < 60 * 4; f++) sail(R, 1 / 60, { az: 1, ax: 0 }, w);
  assert(Math.hypot(R.pos.x - R.home.x, R.pos.z - R.home.z) > 20, 'it sails out from the harbour');
  R.yaw += Math.PI;
  for (let f = 0; f < 60 * 20; f++) { sail(R, 1 / 60, { az: 1, ax: 0 }, w); assert(w.height(R.pos.x, R.pos.z) < -0.6, 'never onto the land'); }
}
// Deadzone diving: hold to go down, breath runs out and hurts, you come up by yourself or on the button; bots stay up
{
  const d = { air: AIR, choke: 0, swim: true, s: { pos: { y: -4 } } };
  let lost = 0; for (let f = 0; f < 30 * (AIR + 3.5); f++) lost += breathe(d, 1 / 30);
  assert(d.air === 0 && lost >= 30 && lost <= 50, `out of breath: ${lost}`);
  d.s.pos.y = FLOAT; for (let f = 0; f < 120; f++) assert.equal(breathe(d, 1 / 30), 0);
  assert(d.air === AIR, 'breath comes back at the top');
  const w = makeWorld(7), scene = new THREE.Scene(), ui = new Proxy({}, { get: () => () => {} });
  const G = makeGame({ world: w, scene, fx: makeFx(scene), cam: new THREE.PerspectiveCamera(), mode: 'solo', Q: { vis: 200, anim: 90, items: 60 }, ui }), me = G.me, bot = G.agents[9];
  const pc = { mx: 0, mz: 0, yaw: 0, pitch: 0, aimO: new THREE.Vector3(), aimD: new THREE.Vector3(0, 0, 1) };
  let x = 0; while (w.height(x, 0) > -8) x += 8;
  const put = (a, z) => { a.s.pos.set(x, FLOAT, z); Object.assign(a, { state: 'ground' }); a.s.mode = 'stand'; a.p.grounded = true; };
  put(me, 0); put(bot, 20);
  const step = (s, more) => { for (let f = 0; f < s * 30; f++) { Object.assign(pc, { down: false, up: false }, more); G.zone.t = 0; G.tick(1 / 30, pc); } };
  step(1); assert(me.swim && !headUnder(me.s.pos.y) && me.air === AIR, 'afloat');
  step(3, { down: true }); assert(headUnder(me.s.pos.y) && me.s.pos.y < -4 && me.air < AIR - 2 && me.s.gun.obj.visible === false, `dived to ${me.s.pos.y}`);
  step(6, { up: true }); assert(!headUnder(me.s.pos.y) && me.air === AIR, `up again at ${me.s.pos.y}`);
  step(AIR + 6, { down: true }); assert(me.air === 0 && me.hp < 100 && me.hp > 0, `drowning: ${me.hp}`);
  let died = false; for (let k = 0; k < 14 * 30 && !died; k++) { step(1 / 30, { down: true }); died = me.state === 'dead'; }
  assert(died && me.killedBy === null, 'no air left: ' + me.state);
  assert(bot.swim ? !headUnder(bot.s.pos.y) && bot.air === AIR : true, 'a bot keeps its head up');
  G.dispose();
}

// Deadzone matches: bots drop, loot, fight, go down and to the jail; the zone closes; your shot hits what the sight is on
{
  const w = makeWorld(7), scene = new THREE.Scene(), fx = makeFx(scene), cam = new THREE.PerspectiveCamera(), feed = [], Q = { vis: 200, anim: 90, items: 60 };
  const ui = new Proxy({}, { get: (_, k) => k === 'feed' ? e => feed.push(e) : () => {} });
  const pc = { mx: 0, mz: 0, run: false, aim: false, jump: false, crouch: false, fire: false, firePressed: false, reload: false, swap: false, slot: -1, plate: false, med: false, use: false, usePressed: false, yaw: 0, pitch: 0, aimO: new THREE.Vector3(), aimD: new THREE.Vector3(0, 0, 1) };
  const t0 = Date.now(), G = makeGame({ world: w, scene, fx, cam, mode: 'squad', Q, ui });
  G.t = 3000; G.zone.t = 400; // late in a long match: daylight, bots at full sight and aim, the circle about to close
  for (let f = 0; f < 30 * 180; f++) { cam.position.copy(G.watch().s.pos); G.tick(1 / 30, pc); }
  const kills = feed.filter(e => !e.down).length, downs = feed.length - kills;
  assert(kills > 20 && downs > 5 && G.zone.stage >= 1 && G.agents.some(a => a.jailed), `squad: ${kills} kills, ${downs} downs, stage ${G.zone.stage}`);
  assert(G.agents.every(a => Number.isFinite(a.s.pos.x + a.s.pos.y + a.s.pos.z)));
  G.dispose();
  const H = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = H.me, foe = H.agents[9], s = w.spawn; // everyone else is still in the plane
  const put = (a, z) => { a.s.pos.set(s.x, w.floor(s.x, z, w.height(s.x, z) + 1.5), z); Object.assign(a, { state: 'ground', armor: 0 }); a.s.mode = 'stand'; a.p.grounded = true; };
  put(me, s.z); put(foe, s.z + 10); Object.assign(foe.bot, { react: 99, think: 99 }); foe.bot.goal.copy(foe.s.pos);
  Object.assign(me, { guns: ['rifle', null], mag: { rifle: 30 }, slot: 0 }); me.s.setGun('rifle');
  const aim = () => { H.eyeOf(me, pc.aimO); pc.aimD.set(foe.s.pos.x, foe.s.pos.y + 1.25, foe.s.pos.z).sub(pc.aimO).normalize(); pc.yaw = Math.atan2(pc.aimD.x, pc.aimD.z); };
  pc.aim = true; for (let f = 0; f < 30; f++) { aim(); H.tick(1 / 30, pc); }
  pc.fire = true; for (let f = 0; f < 20; f++) { aim(); H.tick(1 / 30, pc); }
  Object.assign(pc, { aim: false, fire: false });
  assert(foe.state === 'dead' && me.kills === 1 && me.mag.rifle < 30, `shot: foe ${foe.state} hp ${foe.hp}`);
  { // the hands do the work: a gun change takes time, a plate goes into the vest, the needle into the thigh, the pump after a shot
    const step = (n, set = {}) => { Object.assign(pc, set); for (let f = 0; f < n; f++) { H.tick(1 / 30, pc); Object.assign(pc, { swap: false, plate: false, med: false, firePressed: false }); } };
    Object.assign(me, { guns: ['rifle', 'shotgun'], mag: { rifle: 30, shotgun: 6 }, slot: 0, plates: 2, armor: 0, meds: 1, hp: 50 });
    step(1, { swap: true }); assert(me.slot === 0 && me.s.act?.kind === 'swap', 'the gun change has begun');
    step(18); assert(me.slot === 1 && me.s.gun.kind === 'shotgun' && !me.s.act && me.s.slungKind === 'rifle', `the shotgun is out, the rifle on the back: ${me.slot} ${me.s.gun.kind}`);
    step(1, { fire: true, firePressed: true }); pc.fire = false; step(3); assert(me.s.cycle !== null && me.mag.shotgun === 5, 'the pump after a shot');
    step(40); step(1, { plate: true });
    let vest = 9, shown = false; const chest = new THREE.Vector3();
    for (let f = 0; f < 34; f++) { step(1); chest.set(0.01, 0.08, 0.175).applyQuaternion(me.s.Wq[3]).add(me.s.Wp[3]); vest = Math.min(vest, me.s.Wp[8].distanceTo(chest)); shown ||= !!me.s._prop?.visible; }
    assert(vest < 0.06 && shown && me.armor === 50, `the plate goes into the vest: hand ${vest.toFixed(2)} m off, plate seen ${shown}, armor ${me.armor}`);
    step(1, { med: true }); let thigh = 9;
    for (let f = 0; f < 72; f++) { step(1); thigh = Math.min(thigh, me.s.Wp[8].distanceTo(chest.set(0.02, -0.14, 0.1).applyQuaternion(me.s.Wq[12]).add(me.s.Wp[12]))); }
    assert(thigh < 0.1 && me.hp === 100, `the needle into the thigh: hand ${thigh.toFixed(2)} m off, hp ${me.hp}`);
  }
  { // a rifle bullet goes through a house wall with less on it
    const H2 = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = H2.me, foe = H2.agents[9];
    let tried = 0, hit = 0;
    for (const p of w.spots) {
      const o = new THREE.Vector3(p.x, p.y + 1.2, p.z), d = new THREE.Vector3(1, 0, 0), r = w.ray(o, d, 8);
      if (r.what !== 'wall' || w.ray(o.clone().setX(o.x + r.t + 0.23), d, 1.5).what) continue; // a single wall with room behind it
      const stand = (a, x) => { a.s.pos.set(x, p.y, p.z); Object.assign(a, { state: 'ground', armor: 0, hp: 100 }); a.s.mode = 'stand'; a.s.crouch = 0; a.p.grounded = true; };
      stand(foe, p.x); stand(me, p.x + r.t + 1.2);
      Object.assign(me, { guns: ['rifle', null], mag: { rifle: 30 }, slot: 0, cool: 0 }); me.s.setGun('rifle'); me.s.ads = 1;
      H2.eyeOf(me, pc.aimO); pc.aimD.set(p.x, p.y + 1, p.z).sub(pc.aimO).normalize();
      me.s.reload = me.s.act = null; H2.fire(me, { ...pc, fire: true, firePressed: true });
      if (foe.hp < 100) { hit++; assert(100 - foe.hp < 23, `through a wall it does less: ${100 - foe.hp}`); }
      if (++tried === 12) break;
    }
    assert(tried > 3 && hit >= tried - 2, `through walls: ${hit} of ${tried}`);
    let pane = null, from = null; // and a bullet fired at a window breaks it
    for (const p of w.spots) {
      for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const o = new THREE.Vector3(p.x, p.y + 1.6, p.z), d = new THREE.Vector3(x, 0, z), g = w.ray(o, d, 8).glass?.[0];
        if (g && !g.piece.gone) { pane = g.piece; from = [o, d]; break; }
      }
      if (pane) break;
    }
    assert(pane, 'a window in sight of a loot spot');
    Object.assign(me, { mag: { rifle: 30 }, cool: 0 }); me.s.pos.set(from[0].x, from[0].y - 1.6, from[0].z); me.s.ads = 1;
    pc.aimO.copy(from[0]); pc.aimD.copy(from[1]); me.s.reload = me.s.act = null; H2.fire(me, { ...pc, fire: true, firePressed: true });
    assert(pane.gone, 'the shot breaks the glass');
    H2.dispose();
  }
  { // a part found is fitted, taken off in the backpack, and put back; the magazine gives back what no longer fits
    const H3 = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = H3.me;
    Object.assign(me, { state: 'ground', guns: ['rifle', null], mag: { rifle: 30 }, att: {}, parts: { extmag: 1 }, slot: 0, ammo: 60 }); me.s.setGun('rifle');
    assert(H3.fit('extmag', 0) && H3.stats(me).mag === 45 && !me.parts.extmag);
    me.mag.rifle = 45; assert(H3.unfit(0, 'mag') && me.mag.rifle === 30 && me.ammo === 75 && me.parts.extmag === 1);
    assert(!H3.fit('extmag', 1) && !H3.fit('dot', 0), 'no gun there, or it does not fit');
    assert(H3.carried().some(e => e.kind === 'att' && e.fit[0] && !e.fit[1]));
    H3.dispose();
  }
  { // the sounds know where they are: boards and a room inside a house, grass or road outside
    const H4 = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), kinds = new Set(w.spots.map(p => H4.surface(new THREE.Vector3(p.x, p.y, p.z))));
    assert(kinds.has('wood') && w.spots.some(p => H4.indoors(new THREE.Vector3(p.x, p.y, p.z))), `under a roof: ${[...kinds]}`);
    assert(!H4.indoors(new THREE.Vector3(w.field.x, w.field.y, w.field.z + 48)) || !H4.indoors(new THREE.Vector3(w.field.x, w.field.y + 40, w.field.z)), 'the open air');
    assert(H4.surface(new THREE.Vector3(0, -0.5, 999)) === 'water');
    H4.dispose();
  }
  { // piercing rounds get past armor, fire rounds go on burning, a drum slows you
    const H5 = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = H5.me, foe = H5.agents[9];
    Object.assign(me, { state: 'ground', guns: ['rifle', null], mag: { rifle: 30 }, att: {}, parts: { piercing: 1, drum: 1 }, slot: 0 }); me.s.setGun('rifle');
    assert(H5.fit('piercing', 0) && H5.fit('drum', 0) && H5.stats(me).through && H5.stats(me).drag < 1);
    me.s.pos.set(w.field.x, w.field.y, w.field.z); foe.s.pos.set(w.field.x + 30, w.field.y, w.field.z);
    Object.assign(foe, { state: 'ground', hp: 100, armor: 100, burn: { left: 6, t: 0.5, by: me, kind: 'rifle' } });
    foe.bot = null; for (let i = 0; i < 120; i++) H5.tick(1 / 30, pc);
    assert(!foe.burn && Math.round(foe.armor * 10) === 916 && Math.round(foe.hp * 10) === 964, `burnt: ${foe.armor} ${foe.hp}`);
    H5.dispose();
  }
  { // a second pistol goes in the other hand; it can be put away again, and bots never get the pair
    const H6 = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = H6.me;
    Object.assign(me, { state: 'ground', guns: ['pistol', null], mag: { pistol: 12 }, att: {}, parts: {}, slot: 0 }); me.s.setGun('pistol'); me.s.pos.set(w.field.x, w.field.y, w.field.z);
    H6.items.push({ kind: 'gun', gun: 'pistol', pos: me.s.pos.clone(), base: me.s.pos.y + 0.12, mesh: new THREE.Group() });
    assert(H6.nearby().find(e => e.v === 'pistol').take() && me.att.pistol.dual === 'both' && me.mag.pistol === 24 && H6.stats(me).both && !me.guns[1]);
    for (let i = 0; i < 30; i++) H6.tick(1 / 30, { ...pc, aim: true });
    assert(me.s.ads < 0.01 && me.s.gun.wrist[0].x > 0.2, 'no aiming, and a gun in each hand');
    assert(!H6.unfit(0, 'dual') && H6.dual(0) && !H6.stats(me).both && me.mag.pistol === 12);
    H6.dispose();
  }
  H.dispose();
  { // the parachute cuts away and opens again; a bot far off can't shred you
    const C = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = C.me, foe = C.agents[9], g = () => w.height(me.s.pos.x, me.s.pos.z), tick = jump => { pc.jump = jump; C.tick(1 / 30, pc); pc.jump = false; };
    me.s.pos.set(s.x, w.height(s.x, s.z) + 200, s.z); Object.assign(me, { state: 'chute' }); me.s.mode = 'chute';
    tick(true); assert.equal(me.state, 'fall', 'cut the chute');
    while (me.state === 'fall') tick(false);
    assert(me.state === 'chute' && me.s.pos.y - g() < 31 && me.s.pos.y - g() > 20, `opens again low: ${me.state} ${me.s.pos.y - g()}`);
    me.s.pos.y = g() + 150; tick(true); tick(true); assert.equal(me.state, 'chute', 'cut and open by hand');
    put(me, s.z); put(foe, s.z + 50); foe.yaw = Math.PI; foe.bot.goal.copy(foe.s.pos);
    Object.assign(foe, { guns: ['rifle', null], mag: { rifle: 30 }, ammo: 999, slot: 0 }); foe.s.setGun('rifle');
    let lost = 0; for (let f = 0; f < 180; f++) { me.hp = 100; tick(false); lost += 100 - me.hp; }
    assert(lost < 90, `bot at 50 m took ${lost} hp in 6 s`);
    const near = C.agents[10], far = C.agents[11], at = new THREE.Vector3(s.x, w.height(s.x, s.z + 5) + 0.3, s.z + 5); // a blast: plates break, bodies fly, far off is safe
    put(near, s.z + 5.5); put(far, s.z + 30); near.armor = 50; me.hp = 100;
    C.explode(at, { by: me });
    assert(near.state === 'dead' && near.armor === 0 && far.hp === 100 && me.hp < 100 && me.hp > 40 && me.kills === 1, `blast: ${near.state} ${near.armor} ${far.hp} ${me.hp}`);
    for (let f = 0; f < 60; f++) tick(false);
    const hips = near.s.Wp[1], low = hips.y - w.floor(hips.x, hips.z, hips.y + 1);
    assert(near.s.pos.distanceTo(at) > 3 && low < 0.35, `the body flies and lands: ${near.s.pos.distanceTo(at).toFixed(1)} m away, hips ${low.toFixed(2)} m up`);
    // grenades: a frag rests on the ground, then blows up; a stun blinds those facing it; smoke hides what is behind it
    const throwOne = (nk, dy) => { put(me, s.z); me.hp = 100; Object.assign(me, { nades: { frag: 1, smoke: 1, stun: 1 }, nk }); pc.aimD.set(0, dy, 1).normalize(); pc.nade = true; tick(false); pc.nade = false; for (let f = 0; f < 21; f++) tick(false); return C.nades.at(-1); };
    const foe2 = C.agents[12]; put(foe2, s.z + 60); foe2.bot.skill = 0.3;
    let n = throwOne('frag', -0.3);
    assert(n && me.nades.frag === 0, 'a frag is thrown');
    for (let f = 0; f < 55 && !n.rest; f++) tick(false);
    assert(n.rest && Math.abs(n.pos.y - w.floor(n.pos.x, n.pos.z, n.pos.y + 0.3)) < 0.2 && n.pos.z - s.z > 3, `the frag lies on the ground: ${n.rest} ${n.pos.z - s.z}`);
    n.t = Math.max(n.t, 3.8); put(foe2, n.pos.z + 1.5); foe2.s.pos.x = n.pos.x;
    for (let f = 0; f < 150 && C.nades.length; f++) tick(false);
    assert(!C.nades.length && (foe2.state === 'dead' || foe2.hp < 60), `the frag hurts: ${foe2.state} ${foe2.hp}`);
    const foe3 = C.agents[13]; put(foe3, s.z + 9); foe3.yaw = Math.PI;
    n = throwOne('stun', -0.3);
    for (let f = 0; f < 150 && C.nades.length; f++) tick(false);
    assert(foe3.slow > 1, `stunned for ${foe3.slow}`);
    n = throwOne('smoke', 0);
    for (let f = 0; f < 210; f++) tick(false);
    const back = C.agents[14], front = C.agents[15]; put(me, n.pos.z - 16); put(back, n.pos.z - 30); put(front, n.pos.z + 20); // the watcher stands outside the wide cloud
    front.s.pos.x = back.s.pos.x = me.s.pos.x;
    assert(C.smokes.length === 1 && C.smokes[0].r > 5 && C.los(me, back) && !C.los(me, front), `smoke: ${C.smokes[0]?.r} back ${C.los(me, back)} front ${C.los(me, front)}`);
    const thick = C.smokes[0].r; n.t += 37; tick(false); assert(C.smokes[0].r >= thick && C.smokes[0].a > 0 && C.smokes[0].a < 1, `late smoke thins at full size: ${C.smokes[0].r} ${C.smokes[0].a}`);
    n.t += 12; tick(false); assert(!C.smokes.length, 'then it is gone');
    put(me, s.z);
    const R = C.rides[0], driver = C.agents[16]; put(driver, s.z); C.enter(driver, R); R.hp = 1e6; C.explode(driver.s.pos.clone(), { by: me, dmg: 900 });
    assert(driver.state === 'dead' && !R.crew[0] && !driver.ride, `a dead driver lets go of the wheel: ${driver.state} ${!!R.crew[0]}`);
    C.dispose();
  }
  { // the airfield: hold the tower, board the gunship, fly, shoot, bomb, jump out; it can be shot down; fuel tanks blow up
    const D = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = D.me, S = D.ship, F = w.field, tick = (n = 1) => { for (let f = 0; f < n; f++) { cam.position.copy(me.s.pos); D.tick(1 / 30, pc); } };
    const stand = (a, x, z, y) => { a.s.pos.set(x, y ?? w.floor(x, z, w.height(x, z) + 1.5), z); Object.assign(a, { state: 'ground' }); a.s.mode = 'stand'; a.p.grounded = true; };
    assert(F && S && S.landed && S.team === -1 && D.tanks.length === 3, 'the airfield and its gunship');
    stand(me, F.desk.x, F.desk.z, F.desk.y); pc.use = true; tick(5);
    assert.equal(D.prompt?.kind, 'tower'); tick(250); pc.use = false;
    assert.equal(S.team, me.team, 'held the tower');
    stand(me, S.pos.x + 3, S.pos.z + 3); tick(4); assert.equal(D.prompt?.kind, 'ship');
    pc.usePressed = true; tick(); pc.usePressed = false;
    assert(me.state === 'ship' && me.seat === 0 && S.crew[0] === me, 'in the pilot seat');
    pc.az = 1; tick(30); pc.az = 0;
    assert(S.speed > 0.5 && S.landed && S.fuel < 100, `taxiing: ${S.speed}`);
    pc.az = 1; for (let f = 0; f < 600 && S.speed < VR; f++) tick(); pc.az = 0;
    assert(S.landed && S.speed >= VR && S.pos.x - F.park.x < 215, `the run: ${S.speed} after ${S.pos.x - F.park.x} m`);
    pc.up = true; tick(150); pc.up = false; tick(60);
    const g0 = w.height(S.pos.x, S.pos.z);
    assert(!S.landed && S.pos.y - g0 > 30 && S.speed > 30, `flying: ${S.pos.y - g0} at ${S.speed}`);
    assert(S.info && S.info.alt > 20 && S.info.thr === 1, 'the instruments');
    const had = S.flares, onE = Object.entries(load(null)).filter(([, codes]) => codes.includes('KeyE')).map(([id]) => id);
    for (const id of onE) pc[id] = true; tick(); for (const id of onE) delete pc[id];
    assert(had > 0 && S.flares === had - 1 && D.flares.length > 0, `E drops the gunship's flares: ${S.flares}`);
    const foe = D.agents[9]; stand(foe, S.pos.x + 25, S.pos.z); foe.bot.skill = 0.3;
    D.eyeOf(me, pc.aimO); pc.aimD.set(foe.s.pos.x, foe.s.pos.y + 1, foe.s.pos.z).sub(pc.aimO).normalize();
    pc.fire = true; tick(); pc.fire = false;
    assert(foe.state === 'dead' && me.kills === 1, `the cannon: ${foe.state} ${foe.hp}`);
    pc.slot = 3; tick(); pc.slot = -1; assert(me.seat === 3 && S.crew[0] === null, 'to the bombs');
    pc.fire = true; tick(); pc.fire = false; assert(D.bombs.length === 1 && S.ammo.napalm === 3, 'a bomb falls');
    tick(150); assert(!D.bombs.length && D.fires.length === 8, `fire on the ground: ${D.fires.length}`);
    pc.usePressed = true; tick(); pc.usePressed = false; assert(me.state === 'fall' && !S.crew.some(Boolean), 'jumped out');
    S.hp = 50; D.explode(S.pos.clone().setY(S.pos.y - 3), { by: D.agents[10] });
    assert(S.hp === 0 && S.wait === 0 && S.mesh.visible, 'shot down, on fire');
    tick(360); assert(S.wait > 105 && S.mesh.visible && S.stage === 4 && S.team === -1, `a few seconds later it blows up, and the wreck stays: ${S.wait}`);
    D.explode(new THREE.Vector3(D.tanks[0].x + 2, D.tanks[0].y + 1, D.tanks[0].z), { dmg: 400, by: me }); tick(10);
    assert(D.tanks.every(t => t.hp <= 0), `the tanks blow up one after another: ${D.tanks.map(t => t.hp)}`);
    D.dispose();
  }
  { // the gunship's crew: no clock on it, bot teammates, the autopilot, flares, repairs, napalm, going down
    const D = makeGame({ world: w, scene, fx, cam, mode: 'squad', Q, ui }), me = D.me, S = D.ship, c = { ...pc };
    const tick = (n = 1) => { for (let f = 0; f < n; f++) { cam.position.copy(me.s.pos); D.tick(1 / 30, c); } }, tap = k => { Object.assign(c, k); tick(); for (const n in k) c[n] = pc[n]; };
    const stand = (a, x, z) => { a.s.pos.set(x, w.floor(x, z, w.height(x, z) + 1.5), z); Object.assign(a, { state: 'ground', hp: 100 }); a.s.mode = 'stand'; a.p.grounded = true; };
    for (const a of D.agents) if (a.bot) { a.bot.skill = 0; if (a.team !== me.team) { stand(a, -900, -900 + a.i); a.bot.stun = 1e9; } } // the enemy sits this one out
    const mate = D.agents.find(a => a !== me && a.team === me.team);
    S.team = me.team; tick(3000); assert.equal(S.team, me.team, 'no boarding window');
    stand(me, S.pos.x + 3, S.pos.z + 3); stand(mate, S.pos.x - 6, S.pos.z); D.board(me); tick(40);
    assert(me.seat === 0 && mate.state === 'ship' && mate.seat > 0, `a bot takes a seat: ${mate.state} ${mate.seat}`);
    assert(S.flares === 20 && S.crew.length === 5, 'twenty flares, five seats');
    S.pos.y += 120; Object.assign(S, { landed: false, speed: 50, thr: 0.6 }); tap({ slot: 4 }); assert(me.seat === 4, 'to the engineer');
    let low = 1e9; for (let k = 0; k < 90; k++) { tick(30); low = Math.min(low, S.pos.y - w.height(S.pos.x, S.pos.z)); }
    assert(S.ap && !S.landed && S.hp === 1500 && low > 40, `the autopilot: ${low} m at least, ${S.landed} ${S.hp}`);
    tap({ flare: true }); assert(S.flares === 19, `a flare: ${S.flares}`);
    S.hp = 900; S.fixCool = 0; tap({ reload: true }); tick(160); assert(S.hp > 1150, `repaired: ${S.hp}`);
    tap({ slot: 3 }); if (me.seat !== 3) tap({ slot: 3 });
    assert(me.seat === 3, 'to the bombs'); tap({ fire: true }); assert(D.bombs.length === 1 && S.ammo.napalm === 3, 'napalm away');
    for (let k = 0; k < 600 && D.bombs.length; k++) tick();
    assert(D.fires.length === 8 && D.fires[0].r === 15 && D.fires[0].h === 20 && S.napalm === undefined, 'a wall of fire');
    const foe = D.agents.find(a => a.team !== me.team), f = D.fires[3]; D.fires.forEach(g => { g.t = 12; });
    stand(foe, f.x + 10, f.z); foe.plates = 3; foe.armor = 100; for (let k = 0; k < 75; k++) { foe.s.pos.set(f.x + 10, f.y, f.z); tick(); } // held where it is assert(foe.state === 'dead' || foe.state === 'down', `10 m from the middle of it: ${foe.state} ${foe.hp}`);
    D.fires.length = 0; c.usePressed = false;
    D.shipHurt(5000, null); tick(40); assert(S.hp === 0 && S.broke && S.wait === 0, 'on fire, a wing gone');
    const y = S.pos.y; tick(30); assert(S.pos.y < y - 8, `it dives: ${y - S.pos.y}`);
    tap({ usePressed: true }); assert(me.state === 'fall', `jumped: ${me.state}`);
    for (let k = 0; k < 900 && S.wait <= 0; k++) tick();
    assert(S.wait > 0 && S.stage === 4 && D.fires.length >= 6 && mate.state !== 'ship', 'it came down and burns');
    S.wait = 0.01; tick(5); assert(!S.broke && S.hp === 1500 && S.flares === 20 && S.mesh.visible && S.landed, 'a new one');
    D.dispose();
    console.log('deadzone gunship: crew, autopilot, flares, repairs, napalm and the crash');
  }
  { // you lean out, and lying down at a run is a dive that lands you flat and unhurt
    const D = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = D.me, c = { ...pc }, tick = n => { for (let f = 0; f < n; f++) D.tick(1 / 30, c); };
    const x = w.towns[0].x, z = w.towns[0].z - 25; me.s.pos.set(x, w.floor(x, z, w.height(x, z) + 0.2), z); Object.assign(me, { state: 'ground' }); me.s.mode = 'stand'; me.p.grounded = true; tick(10);
    c.lean = 1; tick(15); assert(me.s.peek > 0.9, 'leaning'); c.lean = 0; c.mz = 1; c.run = true; tick(30); assert(me.s.peek < 0.05 && me.sprinting, 'running upright');
    const from = me.s.pos.z; c.prone = true; tick(2); assert(me.dive && me.prone, 'dives'); tick(40);
    assert(!me.dive && me.p.grounded && me.hp === 100 && me.s.pos.z - from > 2.5, 'lands ' + (me.s.pos.z - from));
    D.dispose();
  }
  { // how they handle, on flat ground: grip, braking, drift, sliding off a wall, tipping into a turn and hovering
    const flat = { floor: () => 0, height: () => 5, push() {}, ram() {} }, dt = 1 / 60, car = makeRide('car', 0, 0, 0, 0), run = (s, c, world = flat) => { for (let f = 0; f < s * 60; f++) drive(car, dt, c, world); };
    run(4, { az: 1 }); assert(car.speed > 25 && car.speed < 40, `0 to ${car.speed} m/s in 4 s`);
    const v = car.speed, yaw = car.yaw; run(1, { az: 1, ax: -1 }); assert((car.yaw - yaw) * v < 14 && car.yaw - yaw > 0.2 && car.roll > 0.02, `grip limits a fast turn and the body leans out: ${car.yaw - yaw} rad, roll ${car.roll}`);
    run(0.5, { up: true, ax: -1 }); assert(Math.abs(car.slip) > 1, `the handbrake drifts: ${car.slip}`);
    run(3, { up: true }); assert(Math.abs(car.speed) < 0.5 && Math.abs(car.slip) < 0.5, 'and stops');
    car.yaw = 0.25; car.speed = 20; car.slip = 0; car.pos.set(0, 0, 0); run(1, { az: 1 }, { ...flat, push: p => { p.x = Math.min(p.x, 2); } });
    assert(car.speed > 15 && car.pos.z > 15 && car.pos.x < 2.5, `a glancing wall is slid along: ${car.speed} m/s`);
    const heli = makeRide('heli', 0, 0, 0, 0), up = (s, c) => { for (let f = 0; f < s * 60; f++) fly(heli, dt, { mx: 0, mz: 0, ...c }, { yaw: 0 }, flat); };
    up(5, { up: true }); up(1, { mz: 1 }); assert(heli.vel.z > 6 && heli.vel.z < 15 && heli.pitch > 0.2, `it tips and gathers speed: ${heli.vel.z} m/s, ${heli.pitch}`);
    up(3, { mz: 1 }); up(0.5, { mx: -1 }); assert(heli.roll > 0.15, `banked into a right turn: ${heli.roll}`);
    up(8, {}); const y = heli.pos.y; up(2, {}); assert(Math.hypot(heli.vel.x, heli.vel.z) < 0.5 && Math.abs(heli.pos.y - y) < 0.2, 'let go and it hovers');
    up(20, { down: true }); assert(heli.landed && heli.hp === 900, 'and comes down softly');
  }
  { // cars and helicopters: get in, drive, steer, shoot them, run people over, blow them up; fly, land, jump out, shot down
    const D = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = D.me, tick = (n = 1) => { for (let f = 0; f < n; f++) { cam.position.copy(me.s.pos); D.tick(1 / 30, pc); } };
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), HALF = 1024;
    const stand = (a, x, z) => { a.s.pos.set(x, w.floor(x, z, w.height(x, z) + 1.5), z); Object.assign(a, { state: 'ground', hp: 100 }); a.s.mode = 'stand'; a.p.grounded = true; };
    const cars = D.rides.filter(R => R.kind === 'car'), helis = D.rides.filter(R => R.kind === 'heli');
    assert(cars.length >= 6 && helis.length >= 2, `rides on the island: ${cars.length} cars, ${helis.length} helicopters`);
    const car = cars.find(R => [10, 25, 40, 55].every(d => w.height(R.pos.x + Math.sin(R.yaw) * d, R.pos.z + Math.cos(R.yaw) * d) > 1 && w.ray(new THREE.Vector3(R.pos.x, R.pos.y + 0.8, R.pos.z), new THREE.Vector3(Math.sin(R.yaw), 0, Math.cos(R.yaw)), 60).what === null)) ?? cars[0]; // one with a clear road ahead
    stand(me, car.pos.x + 2.5, car.pos.z); tick(4); assert.equal(D.prompt?.kind, 'ride', 'by the car');
    pc.usePressed = true; tick(); pc.usePressed = false;
    assert(me.state === 'ride' && me.ride === car && me.seat === 0 && me.s.mode === 'sit', 'in the driver seat');
    const from = car.pos.clone(), yaw0 = car.yaw; pc.az = 1; tick(60); pc.az = 0;
    assert(car.pos.distanceTo(from) > 15 && car.speed > 8, `it drives: ${car.pos.distanceTo(from).toFixed(1)} m, ${car.speed.toFixed(1)} m/s`);
    assert(me.s.pos.distanceTo(car.pos) < 2 && me.s.wheel, 'the driver goes with it, hands on the wheel');
    pc.ax = 1; tick(30); pc.ax = 0; assert(Math.abs(wrap(car.yaw - yaw0)) > 0.3, 'it steers');
    pc.up = true; tick(75); pc.up = false; assert(Math.abs(car.speed) < 0.5, 'the brake stops it');
    pc.seat = true; tick(); pc.seat = false; assert(me.seat === 1 && !me.s.wheel && car.crew[0] === null, 'to the front seat');
    pc.usePressed = true; tick(); pc.usePressed = false;
    assert(me.state === 'ground' && car.crew.every(c => !c) && me.s.pos.distanceTo(car.pos) > 1.5, 'out of the car');
    // a bullet into the body stops there; a driver runs a bot over; a blast with people inside leaves a burning wreck, then a new car
    const foe = D.agents[9], mate = D.agents[8]; mate.team = me.team;
    car.pos.set(car.home.x, car.home.y, car.home.z); car.yaw = car.home.yaw; car.speed = 0; // back by the road, where the way ahead is clear
    stand(foe, car.pos.x + Math.sin(car.yaw) * 30, car.pos.z + Math.cos(car.yaw) * 30);
    const hp0 = car.hp, o = new THREE.Vector3(car.pos.x - Math.cos(car.yaw) * 8, car.pos.y + 0.6, car.pos.z + Math.sin(car.yaw) * 8);
    pc.aimO.copy(o); pc.aimD.set(car.pos.x, car.pos.y + 0.6, car.pos.z).sub(o).normalize();
    Object.assign(me, { guns: ['rifle', null], mag: { rifle: 30 }, slot: 0 }); me.s.setGun('rifle'); me.cool = 0; pc.fire = pc.firePressed = true; tick(); pc.fire = pc.firePressed = false;
    assert(car.hp < hp0, `a bullet into the car: ${hp0} to ${car.hp}`);
    stand(me, car.pos.x + 2.5, car.pos.z); tick(4); pc.usePressed = true; tick(); pc.usePressed = false; stand(mate, car.pos.x - 2.5, car.pos.z); D.enter(mate, car);
    assert(me.state === 'ride' && me.seat === 0 && mate.seat === 1, 'back at the wheel, a friend beside');
    const fp = foe.s.pos.clone(); let hitFoe = false; pc.az = 1;
    for (let f = 0; f < 200 && !hitFoe; f++) { const dx = fp.x - car.pos.x, dz = fp.z - car.pos.z; pc.ax = Math.max(-1, Math.min(1, -wrap(Math.atan2(dx, dz) - car.yaw) * 3)); foe.s.pos.copy(fp); foe.p.vx = foe.p.vz = 0; tick(); hitFoe = foe.hp < 100 || foe.state !== 'ground'; } // the bot stands still
    pc.az = pc.ax = 0; pc.up = true; tick(40); pc.up = false;
    assert(hitFoe, `ran the bot over: ${foe.state} ${foe.hp}`);
    D.explode(car.pos.clone().setY(car.pos.y + 0.5), { by: foe, dmg: 400, r: 6 });
    assert(!car.dead && car.burn > 0 && me.state === 'dead', 'the car is on fire');
    for (let f = 0; f < 200 && !car.dead; f++) tick();
    assert(car.dead, 'the car blows up');
    for (let f = 0; f < 160 * 30 && car.dead; f += 30) tick(30);
    assert(!car.dead && car.hp === car.T.hp && car.pos.distanceTo(new THREE.Vector3(car.home.x, car.home.y, car.home.z)) < 0.5, 'a new car at home');
    // the helicopter: in, the rotor comes up to speed, climb, fly, then out with a fall; shot down, it falls and burns
    const heli = helis[0]; stand(me, heli.pos.x + 3, heli.pos.z); me.hp = 100; tick(4); assert.equal(D.prompt?.kind, 'ride', 'by the helicopter');
    pc.usePressed = true; tick(); pc.usePressed = false; assert(me.state === 'ride' && me.ride === heli, 'in the pilot seat');
    pc.up = true; tick(150); pc.up = false; const h0 = heli.pos.y - w.height(heli.pos.x, heli.pos.z);
    assert(heli.spin > 0.9 && h0 > 15, `it lifts off: rotor ${heli.spin.toFixed(2)}, ${h0.toFixed(1)} m up`);
    const at = heli.pos.clone(); pc.yaw = heli.yaw; pc.mx = Math.sin(heli.yaw); pc.mz = Math.cos(heli.yaw); tick(90); pc.mx = pc.mz = 0;
    assert(heli.pos.distanceTo(at) > 40 && Math.abs(heli.pitch) > 0.02, `it flies forward, nose down: ${heli.pos.distanceTo(at).toFixed(0)} m`);
    pc.usePressed = true; tick(); pc.usePressed = false; assert(me.state === 'fall' || me.state === 'chute', `out of a flying helicopter: ${me.state}`);
    const heli2 = helis[1]; stand(mate, heli2.pos.x + 3, heli2.pos.z); mate.hp = 100; D.enter(mate, heli2);
    heli2.pos.y += 60; heli2.landed = false; heli2.spin = 1;
    for (const R of [heli2]) { R.hp = 5; D.explode(R.pos.clone(), { by: foe, dmg: 50, r: 8 }); }
    assert(heli2.going && !heli2.dead, 'shot down, it falls');
    for (let f = 0; f < 450 && !heli2.dead; f++) tick();
    assert(heli2.dead, 'it hits the ground and blows up');
    // a bot with far to go takes a free car and drives off; its friends near by ride along
    const bc = cars.find(R => !R.dead && !R.crew.some(Boolean) && R !== car && w.height(R.pos.x, R.pos.z) > 1 && Math.abs(R.pos.y - R.home.y) < 0.5), bot = D.agents.find(a => a.bot && a.team !== me.team && a !== foe), pal = D.agents.find(a => a.bot && a !== bot && a !== foe && a !== mate); pal.team = bot.team;
    for (const a of D.agents) if (a !== me && a !== bot && a !== pal) { a.state = 'out'; a.s.pos.set(9999, -50, 9999); }
    Object.assign(D.zone, { x: 0, z: 0, r: 1250, stage: -1, t: 0 }); // the circle back to the whole island
    { const t = w.towns.reduce((x, y) => Math.hypot(y.x - bc.pos.x, y.z - bc.pos.z) < Math.hypot(x.x - bc.pos.x, x.z - bc.pos.z) ? x : y); stand(me, t.x - 300 * Math.sign(t.x || 1), t.z); } // you, far off
    stand(bot, bc.pos.x + 6, bc.pos.z); stand(pal, bc.pos.x - 6, bc.pos.z + 2); bot.bot.goalT = 99; pal.bot.goalT = 99; for (const x of D.items) { bot.bot.bad.add(x); pal.bot.bad.add(x); } // no loot to stop for
    const far = D.world?.towns ?? w.towns, goal = far.reduce((x, y) => Math.hypot(y.x - bc.pos.x, y.z - bc.pos.z) > Math.hypot(x.x - bc.pos.x, x.z - bc.pos.z) ? y : x);
    bot.bot.goal.set(goal.x, 0, goal.z); pal.bot.goal.set(goal.x, 0, goal.z);
    const bc0 = bc.pos.clone(); let rode = false;
    for (let f = 0; f < 30 * 30; f++) { tick(); bot.bot.goal.set(goal.x, 0, goal.z); if (bot.ride === bc && pal.ride === bc) rode = true; if (bc.pos.distanceTo(bc0) > 60) break; }
    assert(rode && bc.crew[0]?.team === bot.team, `the bot drives, its friend aboard: ${bot.state} ${pal.state}`);
    assert(bc.pos.distanceTo(bc0) > 60, `and goes: ${bc.pos.distanceTo(bc0).toFixed(0)} m`);
    D.dispose();
  }
  { // the launcher: hold the sight on a car to lock on, the rocket follows it and blows it up; flares pull a rocket off a helicopter; bots fire at what you fly
    const D = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = D.me, tick = (n = 1) => { for (let f = 0; f < n; f++) { cam.position.copy(me.s.pos); D.tick(1 / 30, pc); } };
    const stand = (a, x, z) => { a.s.pos.set(x, w.floor(x, z, w.height(x, z) + 1.5), z); Object.assign(a, { state: 'ground', hp: 100 }); a.s.mode = 'stand'; a.p.grounded = true; };
    for (const a of D.agents) if (a !== me) { a.state = 'out'; a.s.pos.set(9999, -50, 9999); }
    const F = w.field, heli = D.rides.find(R => R.kind === 'heli');
    assert(D.items.filter(it => it.gun === 'launcher').length === 2, 'a launcher in each hangar');
    const car = D.rides.find(R => R.kind === 'car' && w.height(R.pos.x, R.pos.z) > 1);
    const ang = [0, 1, 2, 3, 4, 5].map(k => k * 1.05).find(u => { const x = car.pos.x + Math.cos(u) * 90, z = car.pos.z + Math.sin(u) * 90; return w.height(x, z) > 1 && w.ray(new THREE.Vector3(x, w.floor(x, z, w.height(x, z) + 1.5) + 1.6, z), new THREE.Vector3(car.pos.x - x, car.pos.y + 1.1 - w.floor(x, z, w.height(x, z) + 1.5) - 1.6, car.pos.z - z).normalize(), 95).t > 86; });
    assert(ang !== undefined, 'a clear view of a car');
    stand(me, car.pos.x + Math.cos(ang) * 90, car.pos.z + Math.sin(ang) * 90);
    me.guns = ['launcher', 'rifle']; me.mag = { launcher: 1, rifle: 30 }; me.rockets = 2; me.slot = 0; me.s.setGun('launcher'); me.cool = 0;
    const aimAt = p => { pc.aimO.copy(me.s.pos).setY(me.s.pos.y + 1.6); pc.aimD.copy(p).sub(pc.aimO).normalize(); pc.yaw = Math.atan2(pc.aimD.x, pc.aimD.z); pc.pitch = Math.asin(pc.aimD.y); };
    pc.aim = true; for (let f = 0; f < 60; f++) { aimAt(new THREE.Vector3(car.pos.x, car.pos.y + 1.1, car.pos.z)); tick(); }
    assert(D.lock.T === car && D.lock.ok, `locked on the car: ${D.lock.T?.kind} ${D.lock.t.toFixed(2)} ads ${me.s.ads.toFixed(2)}`);
    pc.fire = pc.firePressed = true; tick(); pc.fire = pc.firePressed = false;
    assert(D.rockets.length === 1 && D.rockets[0].T === car && me.mag.launcher === 0, 'a rocket follows the car');
    for (let f = 0; f < 300 && !car.dead; f++) tick();
    assert(car.dead, `one rocket wrecks a car: ${car.hp}`);
    pc.aim = false; pc.reload = true; tick(); pc.reload = false; tick(110);
    assert(me.mag.launcher === 1 && me.rockets === 1, `reloaded from the rockets you carry: ${me.mag.launcher} ${me.rockets}`);
    // you fly; a bot with a launcher locks on and fires; you drop flares and the rocket misses
    stand(me, heli.pos.x + 3, heli.pos.z); D.enter(me, heli); heli.pos.y += 70; heli.landed = false; heli.spin = 1;
    const bot = D.agents[5]; stand(bot, heli.pos.x + 120, heli.pos.z + 20); bot.team = 77; bot.guns = ['launcher', 'pistol']; bot.mag = { launcher: 1, pistol: 12 }; bot.rockets = 3; bot.slot = 1; bot.s.setGun('pistol'); Object.assign(bot.bot, { skill: 0.9, target: me, vis: true, react: 0, think: 99 });
    let warned = false, fired = null;
    for (let f = 0; f < 30 * 8 && !fired; f++) { pc.up = heli.pos.y - w.height(heli.pos.x, heli.pos.z) < 60; bot.bot.target = me; bot.bot.vis = true; bot.bot.think = 99; tick(); warned ||= D.warn === 'Locking'; fired = D.rockets.find(r => r.by === bot); }
    pc.up = false;
    assert(fired && fired.T === heli && warned, `the bot locks on and fires at your helicopter: ${!!fired} warned ${warned} slot ${bot.slot}`);
    tick(); assert.equal(D.warn, 'Missile', 'a missile warning');
    const hp0 = heli.hp, onE = Object.entries(load(null)).filter(([, codes]) => codes.includes('KeyE')).map(([id]) => id), pressE = on => { for (const id of onE) pc[id] = on; };
    pressE(true); tick(); pressE(false);
    assert(heli.flares === 2 && D.flares.length === 8, 'flares out');
    for (let f = 0; f < 120 && D.rockets.includes(fired); f++) tick();
    assert(fired.T === null && heli.hp > hp0 - 150, `the rocket goes for the flares: ${heli.hp}/${hp0}`);
    D.dispose();
  }
  { // damaged vehicles: light smoke, heavy smoke, fire with time to get out, then the blast and a wreck
    const D = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = D.me, smoke = [], was = fx.engineSmoke, tick = (s = 1 / 30) => { for (let f = 0; f < s * 30; f++) { cam.position.copy(me.s.pos); D.tick(1 / 30, pc); } };
    for (const a of D.agents) if (a !== me) { a.state = 'out'; a.s.pos.set(9999, -50, 9999); }
    fx.engineSmoke = (at, st, k) => { smoke.push(st); return was.call(fx, at, st, k); };
    for (const R of ['car', 'heli', 'boat'].map(k => D.rides.find(R => R.kind === k && (k === 'boat' || w.height(R.pos.x, R.pos.z) > 1)))) {
      const u = R.mesh.userData, D0 = u.dmg.skin.geometry.attributes.position.array.slice();
      Object.assign(me, { state: 'ground', hp: 100 }); me.s.mode = 'stand'; me.s.pos.set(R.pos.x + 3, R.pos.y, R.pos.z); D.enter(me, R); cam.position.copy(R.pos);
      const at = (part, stage) => { D.rideHurt(R, R.hp - R.T.hp * part, null); smoke.length = 0; tick(0.5); assert(R.stage === stage && !R.dead && (stage ? smoke.length && smoke.every(x => x === stage) : !smoke.length), `${R.kind} at ${part}: stage ${R.stage}, smoke ${smoke.slice(0, 3)}`); };
      at(0.9, 0); assert(u.dmg.glass.visible && !u.dmg.cracks.visible);
      at(0.5, 1); assert(u.dmg.cracks.visible && u.dmg.skin.geometry.attributes.position.array.some((v, i) => v !== D0[i]), `${R.kind}: cracked and dented`);
      at(0.2, 2); assert(!u.dmg.glass.visible && !u.dmg.cracks.visible, `${R.kind}: the glass is gone`);
      at(0, 3);
      pc.usePressed = true; tick(); pc.usePressed = false; assert(me.state !== 'ride', `${R.kind}: out of the burning one`);
      me.s.pos.set(R.pos.x + 40, R.pos.y, R.pos.z); me.state = 'ground'; D.enter(me, R); assert(me.state === 'ground', 'no getting back in');
      tick(3); assert(!R.dead, `${R.kind}: still burning`);
      tick(3); assert(R.dead && R.stage === 4 && R.mesh.visible && me.hp === 100, `${R.kind}: blown up, the wreck stays, you got away: ${R.dead} ${me.hp}`);
      R.wait = 0; me.s.pos.set(R.home.x + 40, R.home.y, R.home.z); tick();
      assert(R.stage === 0 && R.hp === R.T.hp && u.dmg.glass.visible && u.dmg.skin.geometry.attributes.position.array.every((v, i) => v === D0[i]), `${R.kind}: a whole new one`);
    }
    const S = D.ship; cam.position.copy(S.pos); me.s.pos.set(S.pos.x + 60, S.pos.y, S.pos.z);
    for (const [hp, st] of [[900, 1], [400, 2], [0, 3]]) { D.shipHurt(S.hp - hp, null); cam.position.copy(S.pos); me.s.pos.set(S.pos.x + 60, S.pos.y - 2.6, S.pos.z); tick(0.2); assert(S.stage === st && S.wait === 0, `gunship at ${hp}: stage ${S.stage}`); }
    D.board(me); assert.notEqual(me.state, 'ship', 'no boarding a burning gunship');
    tick(7); assert(S.wait > 0 && S.stage === 4, 'the gunship blows up'); tick(65); assert(!S.mesh.visible, 'the wreck goes');
    S.wait = 0.01; tick(0.2); assert(S.stage === 0 && S.hp === 1500 && S.mesh.visible && S.mesh.userData.dmg.glass.visible, 'a new gunship');
    fx.engineSmoke = was; D.dispose();
    console.log('deadzone vehicles: smoke, heavy smoke, fire, blast and wreck for car, helicopter, boat and gunship');
  }
  { // the bag: a box is looked through, what you drop stays for others, the last gun stays with you
    const D = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = D.me, tick = (n = 1) => { for (let f = 0; f < n; f++) { cam.position.copy(me.s.pos); D.tick(1 / 30, pc); } };
    for (const a of D.agents) if (a !== me) { a.state = 'out'; a.s.pos.set(9999, -50, 9999); }
    D.judgeT = 1e9; D.items.length = 0;
    const t = w.towns[0]; me.s.pos.set(t.x, w.floor(t.x, t.z, w.height(t.x, t.z) + 1.5), t.z); Object.assign(me, { state: 'ground', hp: 100, guns: ['rifle', 'launcher'], slot: 1, mag: { rifle: 30, launcher: 1 }, rockets: 2, ammo: 90, plates: 2, meds: 0, cash: 0 }); me.s.mode = 'stand'; me.p.grounded = true; me.s.setGun('launcher');
    tick(5);
    const drop = name => D.carried().find(e => e.name.startsWith(name)).drop(), take = name => D.nearby().find(e => e.name.startsWith(name))?.take();
    assert(drop('Launcher'), 'the launcher is put down'); tick(10);
    assert.deepEqual([me.guns, me.slot, me.rockets, D.nearby().length], [['rifle', null], 0, 0, 1]);
    assert.equal(drop('Kestrel'), false, 'the last gun stays');
    assert(take('Launcher') && me.rockets === 2, `no free rockets from dropping it: ${me.rockets}`);
    assert(drop('Composite plate') && drop('Ammo')); tick(10);
    assert.deepEqual([me.plates, me.ammo, D.items.length], [1, 30, 2], 'what you dropped is not picked up again by walking');
    D.items.push({ kind: 'crate', pos: me.s.pos.clone(), base: me.s.pos.y + 0.12, mesh: new THREE.Group(), cash: 300, ammo: 40, plates: 0, meds: 1, nades: { frag: 1, smoke: 0, stun: 0 } }); tick(10);
    assert.equal(me.cash, 0, 'a box is not emptied by walking over it');
    assert(take('Box: $300') && me.cash === 300 && me.meds === 0, 'one thing at a time');
    assert(take('Box: Med') && take('Box: Ammo') && take('Box: Frag') && !D.items.some(i => i.kind === 'crate'), 'an empty box is gone');
    D.dispose();
  }
  { // deep water is swum in: the head stays out, and no gun
    const D = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = D.me, tick = (n = 1) => { for (let f = 0; f < n; f++) { cam.position.copy(me.s.pos); D.tick(1 / 30, pc); } };
    for (const a of D.agents) if (a !== me) { a.state = 'out'; a.s.pos.set(9999, -50, 9999); }
    D.judgeT = 1e9;
    let x = -900; while (w.height(x, 0) > -4) x++;
    me.s.pos.set(x, -1.3, 0); Object.assign(me, { state: 'ground', hp: 100, guns: ['rifle', null], slot: 0, mag: { rifle: 30 } }); me.s.mode = 'stand'; me.s.setGun('rifle'); me.p.grounded = true;
    tick(5);
    Object.assign(pc, { fire: true, firePressed: true, crouch: true, prone: true, mz: 1 }); tick(60); Object.assign(pc, { fire: false, firePressed: false, crouch: false, prone: false, mz: 0 });
    assert(me.swim && !me.crouch && !me.prone && me.mag.rifle === 30, 'it swims, and cannot shoot, duck or lie down');
    assert(me.s.eye.y > 0.05 && D.eyeOf(me, new THREE.Vector3()).y > 0, `the head is out of the water: ${me.s.eye.y.toFixed(2)}`);
    assert(!me.s.gun.obj.visible && Math.min(...me.s.feet.map(f => f.at.y)) > w.height(me.s.pos.x, me.s.pos.z) + 1, 'gun away, feet off the sea bed');
    D.dispose();
  }
  { // lying down is low and slow; a grenade goes where its line in the air showed
  const D = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = D.me, tick = (n = 1) => { for (let f = 0; f < n; f++) { cam.position.copy(me.s.pos); D.tick(1 / 60, pc); } };
  for (const a of D.agents) if (a !== me) { a.state = 'out'; a.s.pos.set(9999, -50, 9999); }
  D.judgeT = 1e9;
  const t = w.towns[0]; me.s.pos.set(t.x, w.floor(t.x, t.z, w.height(t.x, t.z) + 1.5), t.z); Object.assign(me, { state: 'ground', hp: 100 }); me.s.mode = 'stand'; me.p.grounded = true;
  tick(30); const up = D.eyeOf(me, new THREE.Vector3()).y - me.s.pos.y;
  pc.prone = true; tick(60);
  assert(me.prone && up > 1.5 && D.eyeOf(me, new THREE.Vector3()).y - me.s.pos.y < 0.6 && me.s.eye.y - me.s.pos.y < 0.75, `lying, the eyes are low: ${me.s.eye.y - me.s.pos.y}`);
  const from = me.s.pos.clone(); pc.mz = 1; tick(60); pc.mz = 0; const crawled = me.s.pos.distanceTo(from);
  assert(crawled > 0.4 && crawled < 1.3, `it crawls: ${crawled.toFixed(2)} m in a second`);
  pc.prone = false; tick(60);
  me.nades.frag = 1; me.nk = 'frag'; pc.aimD.set(0, 0.1, 1).normalize();
  const end = D.arc(pc.aimD).pop();
  pc.nade = true; tick(); pc.nade = false; let g = null;
  for (let f = 0; f < 400; f++) { tick(); if (D.nades[0]) g = D.nades[0].pos.clone(); else if (g) break; }
  assert(g && g.distanceTo(end) < 0.6, `the grenade lands where the line ends: ${g?.distanceTo(end).toFixed(2)} m off`);
  { // reach on flat ground: a soldier's throw, more on the run, less low down, a lob when you look down; a heavy thing goes less far
    const { floor, ray } = w, h = me.s.pos.y, fuse = NADES.frag.fuse; w.floor = () => h; w.ray = () => ({ t: Infinity }); NADES.frag.fuse = 8;
    const reach = (up, { run = 0, crouch = 0, prone = false, nk = 'frag' } = {}) => {
      Object.assign(me, { nk, prone }); me.s.crouch = crouch; Object.assign(me.p, { vx: Math.sin(me.yaw) * run, vz: Math.cos(me.yaw) * run });
      const pts = D.arc(new THREE.Vector3(Math.sin(me.yaw) * Math.cos(up), Math.sin(up), Math.cos(me.yaw) * Math.cos(up))), far = q => Math.hypot(q.x - me.s.pos.x, q.z - me.s.pos.z), d = far(pts.hit), i = pts.findIndex(q => far(q) >= d - 0.01);
      return { d, t: i * 0.05, up: Math.max(...pts.slice(i).map(q => q.y - h)), roll: far(pts.at(-1)) - d };
    };
    const stand = reach(0.7), run = reach(0.7, { run: 6 }), crouched = reach(0.7, { crouch: 1 }), lying = reach(0.7, { prone: true }), lob = reach(-0.2), level = reach(0), pan = reach(0.7, { nk: 'pan' });
    assert(stand.d > 40 && stand.d < 50 && stand.t <= 3.2, `a frag thrown high: ${stand.d.toFixed(1)} m in ${stand.t.toFixed(1)} s`);
    assert(run.d > stand.d + 6 && crouched.d < stand.d * 0.75 && lying.d < stand.d * 0.5, `run ${run.d.toFixed(1)}, crouched ${crouched.d.toFixed(1)}, lying ${lying.d.toFixed(1)}`);
    assert(lob.d < 6 && level.d > lob.d + 4 && pan.d < stand.d * 0.7, `lob ${lob.d.toFixed(1)}, level ${level.d.toFixed(1)}, pan ${pan.d.toFixed(1)}`);
    assert(stand.up > 0.4 && stand.roll > 4 && stand.roll < 14, `it bounces ${stand.up.toFixed(1)} m and goes on ${stand.roll.toFixed(1)} m`);
    Object.assign(w, { floor, ray }); NADES.frag.fuse = fuse;
  }
  D.dispose();
}
  { // a long drop hurts; a supply drop comes down with the best gear; the air strike you buy lands where you aim; the most wanted shows
    const D = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = D.me, tick = (n = 1) => { for (let f = 0; f < n; f++) { cam.position.copy(me.s.pos); D.tick(1 / 30, pc); } };
    for (const a of D.agents) if (a !== me) { a.state = 'out'; a.s.pos.set(9999, -50, 9999); }
    const t0 = w.towns[0]; me.s.pos.set(t0.x, w.floor(t0.x, t0.z, w.height(t0.x, t0.z) + 1.5) + 12, t0.z); Object.assign(me, { state: 'ground', hp: 100, armor: 0 }); me.s.mode = 'stand'; me.p.grounded = false; me.p.vy = 0;
    { const ft = w.towns.reduce((x, y) => Math.hypot(y.x - t0.x, y.z - t0.z) > Math.hypot(x.x - t0.x, x.z - t0.z) ? y : x); for (const a of [D.agents[5], D.agents[6]]) { a.s.pos.set(ft.x, w.floor(ft.x, ft.z, w.height(ft.x, ft.z) + 1.5), ft.z); Object.assign(a, { state: 'ground', hp: 100 }); a.s.mode = 'stand'; a.p.grounded = true; } } // two far off, so the match goes on
    tick(40); assert(me.hp < 85 && me.hp > 30 && me.state === 'ground', `a 12 m drop hurts: ${me.hp}`);
    me.hp = 100; me.p.vy = 5.4; me.p.grounded = false; tick(30); assert.equal(me.hp, 100, 'a jump does not');
    me.s.pos.y += 3.4; me.p.grounded = false; me.p.vy = 0; tick(30); assert(me.hp < 97 && me.hp > 85, `out of an upstairs window stings: ${me.hp}`);
    const hold = () => { Object.assign(D.zone, { x: 0, z: 0, r: 1250, t: 0, stage: -1 }); me.hp = 100; }; // the circle stays open
    for (let f = 0; f < 280 * 30 && !D.drops.length; f += 30) { hold(); tick(30); }
    assert(D.drops.length === 1, 'a supply drop comes');
    const d0 = D.drops[0]; for (let f = 0; f < 40 * 30 && !d0.landed; f += 30) { hold(); tick(30); }
    const near = D.items.map(it => [it, Math.hypot(it.pos.x - d0.x, it.pos.z - d0.z)]);
    assert(d0.landed && near.some(([it, d]) => it.kind === 'crate' && d < 0.01) && near.filter(([it, d]) => it.kind === 'gun' && Math.abs(d - 1.2) < 0.01 && Math.abs(it.pos.z - d0.z) < 0.01).length === 2, 'it lands with a crate and two guns');
    me.cash = 5000; me.s.pos.set(t0.x, w.floor(t0.x, t0.z, w.height(t0.x, t0.z) + 1.5), t0.z); me.p.grounded = true;
    assert.equal(D.buy('strike'), 'ok'); assert.equal(me.strikes, 1);
    const at = new THREE.Vector3(t0.x + 40, 0, t0.z); at.y = w.floor(at.x, at.z, w.height(at.x, at.z) + 1.5);
    const bot = D.agents[3]; bot.s.pos.set(at.x + 3, at.y, at.z); Object.assign(bot, { state: 'ground', hp: 100, armor: 0, team: 99 }); bot.s.mode = 'stand'; bot.p.grounded = true;
    pc.aimO.set(t0.x, at.y + 30, t0.z); pc.aimD.copy(at).sub(pc.aimO).normalize(); pc.strike = true; tick(); pc.strike = false;
    assert(me.strikes === 0 && D.strikes.length === 1, 'the strike is called');
    for (let f = 0; f < 10 * 30 && bot.hp === 100 && bot.state === 'ground'; f++) { bot.s.pos.set(at.x + 3, at.y, at.z); tick(); }
    for (let k = 0; k < 8 && bot.hp === 100 && bot.state === 'ground'; k++) { // the bombs scatter: call again until one finds him
      me.strikes = 1; pc.aimD.copy(at).sub(pc.aimO).normalize(); pc.strike = true; tick(); pc.strike = false;
      for (let f = 0; f < 10 * 30 && bot.hp === 100 && bot.state === 'ground'; f++) { bot.s.pos.set(at.x + 3, at.y, at.z); tick(); }
    }
    assert(bot.hp < 100 || bot.state !== 'ground', `it lands on the spot: ${bot.hp} ${bot.state}`);
    me.kills = 5; bot.kills = 1; for (let f = 0; f < 245 * 30 && !D.wanted; f += 30) { hold(); tick(30); }
    assert(D.wanted?.a === me, 'you are the most wanted');
    D.dispose();
  }
  console.log(`deadzone match: ${kills} kills and ${downs} downs in 180 s of squads, run in ${Date.now() - t0} ms`);
}
{ // Deadzone long matches and War's wide front
  const w = makeWorld(7), scene = new THREE.Scene(), fx = makeFx(scene), cam = new THREE.PerspectiveCamera(), Q = { vis: 200, anim: 90, items: 60 }, ui = new Proxy({}, { get: () => () => {} });
  const pc = { mx: 0, mz: 0, run: false, aim: false, jump: false, crouch: false, prone: false, fire: false, firePressed: false, reload: false, swap: false, slot: -1, plate: false, med: false, use: false, usePressed: false, yaw: 0, pitch: 0, aimO: new THREE.Vector3(), aimD: new THREE.Vector3(0, 0, 1) };
  const run = (G, s) => { for (let f = 0; f < 30 * s; f++) { cam.position.copy(G.me.s.pos); G.tick(1 / 30, pc); } };
  const mins = STAGES.reduce((t, s) => t + s[0] + s[1], 0) / 60;
  assert(mins > 27 && mins < 31, `a match is about half an hour: ${mins} min`);
  const S = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui });
  run(S, 120);
  assert(S.alive > 75, `two minutes in, most are still alive: ${S.alive}`);
  S.dispose();
  const W = makeGame({ world: w, scene, fx, cam, mode: 'war', Q, ui });
  const busiest = () => { const L = W.agents.filter(a => a.state === 'ground' || a.state === 'ride'); return Math.max(...L.map(a => L.filter(b => Math.hypot(a.s.pos.x - b.s.pos.x, a.s.pos.z - b.s.pos.z) < 50).length)); };
  const first = busiest();
  run(W, 90);
  const later = busiest();
  assert(first < 30 && later < 40, `War is spread out: ${first} and then ${later} of 100 in one 50 m circle`);
  assert(W.agents.every(a => a.state === 'dead' || Number.isFinite(a.s.pos.x + a.s.pos.z + a.yaw)), 'no one is lost to a broken pose');
  console.log(`deadzone long matches: ${mins.toFixed(0)} min of circles, ${S.alive} alive at 2 min; War: ${first} then ${later} in the busiest 50 m`);
}
{ // Deadzone guns: each has a look and a sound that does not clip, and can be fired dry and loaded again
  const { GUNS, RELOADS, MODELS, makeGun } = await import('./js/drop/guns.js'), { shot, hand, HAND_NAMES, SHOT_NAMES } = await import('./js/drop/gunsound.js');
  const loud = d => d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  for (const n of HAND_NAMES) assert(loud(hand(n)) > 0.2 && loud(hand(n)) < 1, n);
  for (const [k, g] of Object.entries(GUNS)) {
    assert(MODELS[k] && makeGun(k).obj.geometry.attributes.position.count > 0, k + ' has a model');
    for (const [, n] of RELOADS[g.how ?? 'mag']) assert(HAND_NAMES.includes(n), `${k}: no sound ${n}`);
    assert(['hush', 'hushBig', 'step_water'].every(n => HAND_NAMES.includes(n)));
    if (g.rocket || g.melee) continue;
    assert(SHOT_NAMES.includes(k), k + ' has a shot');
    for (const far of [false, true]) { const peak = loud(shot(k, far)); assert(peak > 0.3 && peak < 1, `${k} peaks at ${peak}`); }
  }
}

// Deadzone reload: the magazine goes in as its sound plays, only an empty gun is racked, and it ends where it began
{
  const { GUNS, RELOADS, makeGun } = await import('./js/drop/guns.js'), R = await import('./js/drop/reload.js');
  for (const [k, g] of Object.entries(GUNS)) {
    if (g.melee) continue;
    const how = g.how ?? (g.feed === 'top' ? 'clip' : 'mag'), G = makeGun(k);
    for (const dry of [false, true]) {
      for (const r of [0, 1]) assert(R.gunPose(how, r, dry).every(v => Math.abs(v) < 1e-6), `${k} at rest`);
      if (g.feed === 'hand') continue;
      const keys = R.handKeys(how, dry, G);
      assert(keys.every(([t], i) => !i || t > keys[i - 1][0]) && keys[0][0] === 0 && keys.at(-1)[0] === 1, `${k}: hand times in order`);
      if (g.feed === 'top') continue;
      const into = RELOADS[how][how === 'belt' ? 2 : 1][0], [from, to, t] = R.handAt(keys, into), at = t < 0.5 ? from : to;
      assert(Math.abs(at[1] - (G.magAt.y - 0.06 * G.up)) < 1e-9 && at[2] === G.magAt.z, `${k}: seated on the sound`);
      if (how === 'mag' && k !== 'launcher') assert(dry !== R.silent('bolt', how, dry), k);
    }
  }
  assert(R.magState('mag', 0.25, true)[0] === 'fall' && R.magState('mag', 0.25, false)[0] === 'hand', 'only the empty one is left to fall');
}

{ // Deadzone sniper mode: every gun on anyone, on the ground, for sale or dropped is a sniper rifle
  const w = makeWorld(7), scene = new THREE.Scene(), fx = makeFx(scene), cam = new THREE.PerspectiveCamera(), Q = { vis: 200, anim: 90, items: 60 };
  const ui = new Proxy({}, { get: () => () => {} }), pc = { mx: 0, mz: 0, slot: -1, yaw: 0, pitch: 0, aimO: new THREE.Vector3(), aimD: new THREE.Vector3(0, 0, 1) };
  const G = makeGame({ world: w, scene, fx, cam, mode: 'sniper', Q, ui }), { GUNS } = await import('./js/drop/guns.js'), sniper = g => !g || GUNS[g].cls === 'sniper' || GUNS[g].melee;
  G.t = 3000; // late in a match, when bots fight in earnest
  for (let f = 0; f < 30 * 240; f++) { cam.position.copy(G.watch().s.pos); G.tick(1 / 30, pc); }
  assert(G.agents.every(a => a.guns.every(sniper)), 'a bot holds something else');
  assert(G.items.some(i => i.kind === 'gun') && G.items.every(i => i.kind !== 'gun' || sniper(i.gun)), 'loot');
  assert(G.wares().every(([id]) => !GUNS[id] || sniper(id)) && !G.ship && G.buy('rifle') === '', 'station');
  assert(G.agents.filter(a => a.state === 'dead' || a.state === 'out').length > 10, 'bots still fight');
  G.dispose();
}

{ // Deadzone jail: the duel is fought in the washroom, unseen at the start, walled in and roofed; the bot finds you wherever you stand
  const w = makeWorld(7), scene = new THREE.Scene(), fx = makeFx(scene), cam = new THREE.PerspectiveCamera(), Q = { vis: 200, anim: 90, items: 60 }, J = w.jail, V = THREE.Vector3;
  const ui = new Proxy({}, { get: () => () => {} }), pc = { mx: 0, mz: 0, slot: -1, yaw: 0, pitch: 0, aimO: new V(), aimD: new V(0, 0, 1) };
  assert(w.ray(new V(J.a.x, J.y + 1.5, J.a.z), new V(1, 0, 0), 40).t < 29, 'the two can see each other at the start');
  for (const [x, z] of [[-15, 0], [0, 5], [13, -5]]) assert(w.ray(new V(J.x + x, J.y + 1.6, J.z + z), new V(0, 1, 0), 9).what === 'wall', 'no roof');
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = new V(J.x + dx * 17, J.y, J.z + dz * 11); for (let k = 0; k < 60; k++) { p.x += dx * 0.1; p.z += dz * 0.1; w.push(p, 0.35, 1.8); } assert(Math.abs(p.x - J.x) < 18 && Math.abs(p.z - J.z) < 12, `out through a wall: ${p.x - J.x} ${p.z - J.z}`); }
  for (const [x, z] of [[-15, 0], [-7.5, 10.6], [-8, -11], [13, 8], [16, -10]]) {
    const G = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = G.me, other = G.agents.filter(a => a.team !== me.team);
    other[0].state = 'jail'; other[1].state = 'jail'; other[2].state = 'jail'; for (const a of other.slice(0, 3)) a.timer = 1e9;
    Object.assign(me, { state: 'dead', timer: 99, jailed: false }); G.jailOpen = true; G.t = 300; me.vision = 'nv';
    G.tick(1 / 30, pc);
    const foe = G.duel?.foe;
    assert(foe && me.inJail && me.state === 'ground' && foe.inJail && !me.vision, 'the duel starts');
    assert(me.s.pos.distanceTo(new V(J.a.x, J.y, J.a.z)) < 0.1, 'my end');
    G.tick(1 / 30, pc);
    const seated = G.agents.filter(a => a.seated);
    assert(seated.length === 2 && seated.every(a => Math.abs(a.s.pos.y - J.y - 2.3) < 0.01 && a.s.pos.z < J.z - 12), 'two wait in the gallery');
    cam.position.copy(me.s.pos);
    for (let f = 0; f < 100; f++) G.tick(1 / 30, pc);
    assert(seated.every(a => a.s.obj.visible && Math.abs(a.s.pos.y - J.y - 2.3) < 0.01), 'they are seen there');
    me.s.pos.set(J.x + x, J.y, J.z + z); w.push(me.s.pos, 0.35, 1.8);
    let f = 0; for (; f < 30 * 60 && G.duel && !G.duel.done; f++) G.tick(1 / 30, pc);
    assert(G.duel?.done?.loser === me, `the bot does not reach ${x},${z}: it is at ${(foe.s.pos.x - J.x).toFixed(1)},${(foe.s.pos.z - J.z).toFixed(1)}`);
    for (let k = 0; k < 90; k++) G.tick(1 / 30, pc);
    assert(!G.duel && !foe.inJail && me.state === 'out', 'the winner drops back in');
    G.dispose();
  }
}

{ // Deadzone night: day turns to night and back, goggles lie indoors, are picked up, switched and left behind
  const { darkAt, indoor } = await import('./js/drop/night.js');
  assert.deepEqual([0, 150, 180, 210, 450, 480, 510, 600, 780].map(darkAt), [0, 0, 0.5, 1, 1, 0.5, 0, 0, 0.5]);
  const w = makeWorld(7), scene = new THREE.Scene(), fx = makeFx(scene), cam = new THREE.PerspectiveCamera(), Q = { vis: 200, anim: 90, items: 60 };
  const ui = new Proxy({}, { get: () => () => {} }), pc = { mx: 0, mz: 0, slot: -1, yaw: 0, pitch: 0, aimO: new THREE.Vector3(), aimD: new THREE.Vector3(0, 0, 1) };
  const G = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = G.me, found = G.items.filter(i => i.kind === 'goggle');
  assert(found.length >= 4 && found.every(i => indoor(w, { x: i.pos.x - 0.6, y: i.base - 0.12, z: i.pos.z - 0.6 })) && new Set(found.map(i => i.gk)).size === 2, `${found.length} goggles indoors`);
  const press = () => { pc.goggles = true; G.tick(1 / 30, pc); pc.goggles = false; return me.vision; };
  assert.equal(press(), null, 'nothing to switch on yet');
  const it = found[0]; Object.assign(me, { state: 'ground' }); me.s.mode = 'stand'; me.s.pos.set(it.pos.x, it.base - 0.12, it.pos.z); me.p.grounded = true;
  for (let f = 0; f < 10; f++) G.tick(1 / 30, pc);
  assert(me.gear[it.gk] && !G.items.includes(it), 'walked over: taken');
  const far = G.agents[5], seen = () => { far.state = 'ground'; far.s.pos.copy(me.s.pos).x += Q.vis * 1.5; cam.position.copy(me.s.pos); G.tick(1 / 30, pc); return far.s.obj.visible; };
  me.vision = null; assert(!seen(), 'too far for bare eyes'); me.vision = it.gk; assert(seen(), 'goggles reach farther'); me.vision = null;
  assert.deepEqual([press(), press(), press()], [it.gk, null, it.gk]);
  G.t = 300; G.tick(1 / 30, pc); assert.equal(G.dark, 0, 'a long match is still light'); G.t = 750; G.tick(1 / 30, pc); assert.equal(G.dark, 1);
  G.carried().find(e => e.kind === 'goggle').drop();
  assert(!me.vision && !me.gear[it.gk] && G.items.some(i => i.kind === 'goggle' && i.gk === it.gk && i.from === me), 'put down');
  G.dispose();
}

{ // Deadzone pans: no guns anywhere, a swing and a thrown brick hurt, what was thrown can be picked up, bots fight with them
  const w = makeWorld(7), scene = new THREE.Scene(), fx = makeFx(scene), cam = new THREE.PerspectiveCamera(), Q = { vis: 200, anim: 90, items: 60 }, feed = [];
  const ui = new Proxy({}, { get: (_, k) => k === 'feed' ? e => feed.push(e) : () => {} }), pc = { mx: 0, mz: 0, slot: -1, yaw: 0, pitch: 0, aimO: new THREE.Vector3(), aimD: new THREE.Vector3(0, 0, 1) };
  const { GUNS } = await import('./js/drop/guns.js'), { NADES } = await import('./js/drop/game.js'), G = makeGame({ world: w, scene, fx, cam, mode: 'pan', Q, ui }), me = G.me, foe = G.agents[9], s = w.spawn;
  const melee = g => !g || GUNS[g].melee;
  assert(G.agents.every(a => a.guns.every(melee)) && G.items.every(i => i.kind !== 'gun' || melee(i.gun)) && !G.ship && !G.rides.length, 'guns or cars about');
  assert(G.items.every(i => i.kind !== 'nade' || NADES[i.nk].thrown) && G.wares().every(([id]) => !['rifle', 'ammo', 'frag', 'strike'].includes(id)), 'grenades or ammo about');
  const put = (a, z) => { a.s.pos.set(s.x, w.floor(s.x, z, w.height(s.x, z) + 1.5), z); Object.assign(a, { state: 'ground', armor: 0, hp: 100 }); a.s.mode = 'stand'; a.p.grounded = true; };
  put(me, s.z); put(foe, s.z + 1.6); Object.assign(foe.bot, { react: 99, think: 99 }); foe.bot.goal.copy(foe.s.pos);
  const tick = (n, set = {}) => { Object.assign(pc, set); for (let f = 0; f < n; f++) { G.tick(1 / 30, pc); Object.assign(pc, { nade: false, firePressed: false }); } };
  tick(1, { fire: true }); pc.fire = false;
  assert(me.s.act?.kind === 'swing' && foe.hp === 100, 'the swing takes a moment');
  tick(20); assert(foe.hp < 60, `the skillet hurts: ${foe.hp}`);
  put(foe, s.z + 8); const hp = 100;
  me.nk = 'brick'; pc.aimD.set(0, -0.06, 1).normalize(); let low = 100; for (let f = 0; f < 46; f++) { put(foe, s.z + 8); tick(1, { nade: !f }); low = Math.min(low, foe.hp); }
  assert(me.nades.brick === 0 && low <= 50, `the brick hits: ${low}`);
  assert(foe.nades.brick > 1 || G.items.some(i => i.kind === 'nade' && i.nk === 'brick' && i.life !== undefined), 'the brick lies there, or was picked up');
  G.dispose();
  const H = makeGame({ world: w, scene, fx, cam, mode: 'pan', Q, ui }); feed.length = 0;
  for (let f = 0; f < 30 * 240; f++) { cam.position.copy(H.watch().s.pos); H.tick(1 / 30, pc); }
  assert(feed.filter(e => !e.down).length > 10, `pans: ${feed.length} fell`);
  H.dispose();
}

{ // Deadzone close weapons: found lying about, held beside the guns, swung with their own key, each with its own reach
  const w = makeWorld(7), scene = new THREE.Scene(), fx = makeFx(scene), cam = new THREE.PerspectiveCamera(), Q = { vis: 200, anim: 90, items: 60 };
  const ui = new Proxy({}, { get: () => () => {} }), pc = { mx: 0, mz: 0, slot: -1, yaw: 0, pitch: 0, aimO: new THREE.Vector3(), aimD: new THREE.Vector3(0, 0, 1) };
  const { GUNS } = await import('./js/drop/guns.js'), { BLADES, meleeSound } = await import('./js/drop/melee.js');
  for (const k of ['clang', 'chop', 'thunk', 'stab', 'whoosh']) { const peak = meleeSound(k, 22050).reduce((m, v) => Math.max(m, Math.abs(v)), 0); assert(peak > 0.2 && peak <= 0.96, `${k} ${peak}`); }
  const G = makeGame({ world: w, scene, fx, cam, mode: 'solo', Q, ui }), me = G.me, foe = G.agents[9], s = w.spawn;
  assert(BLADES.every(k => G.items.some(i => i.gun === k)), 'each kind lies somewhere');
  const put = (a, z) => { a.s.pos.set(s.x, w.floor(s.x, z, w.height(s.x, z) + 1.5), z); Object.assign(a, { state: 'ground', armor: 0, hp: 100 }); a.s.mode = 'stand'; a.p.grounded = true; };
  const blow = (z, blade) => { // the lowest the target gets from one blow at that distance
    put(me, s.z); me.blade = blade; me.cool = 0; let low = 100;
    for (let f = 0; f < 40; f++) { put(foe, s.z + z); pc.melee = !f; G.tick(1 / 30, pc); low = Math.min(low, foe.hp); }
    return low;
  };
  Object.assign(foe.bot, { react: 99, think: 99 });
  assert.equal(blow(1.5, null), 100, 'bare hands: nothing');
  assert.equal(blow(2.6, 'knife'), 100, 'the knife is short');
  assert(blow(2.6, 'cleaver') <= 0, 'the cleaver reaches and fells');
  assert(me.guns[0] === 'pistol' && me.s.gun.kind === 'pistol', 'the gun comes back');
  G.dispose();
}

{ // Deadzone zombies: rounds grow, they come and hurt, bullets, blades and blasts fell them, the squad fights, all drawn in five calls
  const { roundOf, LAST } = await import('./js/drop/zombies.js'), sum = n => Object.values(roundOf(n)).reduce((a, b) => a + b);
  for (let n = 2; n <= LAST; n++) assert(sum(n) > sum(n - 1) && roundOf(n).walker > 0, `round ${n}`);
  assert(roundOf(1).brute === 0 && roundOf(3).brute === 1 && roundOf(5).giant === 1 && roundOf(10).giant === 2);
  const w = makeWorld(7), scene = new THREE.Scene(), fx = makeFx(scene), cam = new THREE.PerspectiveCamera(), Q = { vis: 200, anim: 90, items: 60, ratio: 1, horde: 28 };
  let ended = null;
  const ui = new Proxy({}, { get: (_, k) => k === 'end' ? r => { ended = r; } : () => {} }), pc = { mx: 0, mz: 0, run: false, aim: false, jump: false, crouch: false, fire: false, firePressed: false, reload: false, swap: false, plate: false, med: false, use: false, usePressed: false, slot: -1, yaw: 0, pitch: 0, aimO: new THREE.Vector3(), aimD: new THREE.Vector3(0, 0, 1) };
  const before = scene.children.length, G = makeGame({ world: w, scene, fx, cam, mode: 'zombie', Q, ui }), me = G.me, H = G.horde;
  assert(G.agents.length === 4 && G.agents.every(a => a.team === me.team && a.state === 'ground') && !G.ship && !G.rides.length && !G.plane);
  assert(G.wares().some(([id]) => id === 'rifle') && !G.wares().some(([id]) => id === 'uav'));
  const tick = n => { for (let f = 0; f < n; f++) { cam.position.copy(G.watch().s.pos); G.tick(1 / 30, pc); } };
  tick(30 * 11); assert(H.round === 1 && H.list.length > 0, 'round 1');
  let most = 0;
  for (let f = 0; f < 30 * 150 && H.round < 3 && !G.over; f++) { me.hp = 100; tick(1); most = Math.max(most, H.list.length); }
  assert(H.round >= 2 && me.cash > 500, `the squad clears round 1: round ${H.round}, ${H.left()} left`);
  H.queue.length = 0; H.list.length = 0; H.phase = 'break'; H.t = 1e9;
  const z = H.add('brute', me.s.pos.clone().add(new THREE.Vector3(0, 0, 1.3))), hp = z.hp;
  me.hp = 100; me.armor = 0; me.blade = 'cleaver'; me.cool = 0; me.s.act = null; me.yaw = pc.yaw = 0;
  for (const a of G.agents.slice(1)) a.state = 'out';
  pc.melee = true; tick(1); pc.melee = false; tick(80);
  assert(z.hp < hp && me.hp < 100, `a blow each: ${z.hp} of ${hp}, you ${me.hp}`);
  const o = z.joints.head.clone().add(new THREE.Vector3(0, 0, 10)), h = H.hit(o, new THREE.Vector3(0, 0, -1), 50);
  assert(h?.z === z && h.head, 'a head shot lands');
  G.explode(z.s.pos.clone().setY(z.s.pos.y + 1), { dmg: 2000, by: me });
  assert(z.state === 'dead', 'a blast fells it');
  tick(330); assert(!H.list.length, 'and it is cleared away');
  { // upstairs in a house: it comes in by the door and up the stairs
    const home = me.s.pos.clone(); let got = false;
    Object.assign(me, { state: 'ground' }); me.s.mode = 'stand'; G.over = null; ended = null; // that blast took you with it
    for (const to of w.spots.filter(s => s.y > w.height(s.x, s.z) + 2.5).slice(0, 6)) {
      w.reset(); H.list.length = 0; me.hp = 100; me.armor = 0; me.s.pos.set(to.x, to.y, to.z);
      const p = new THREE.Vector3(to.x, 0, to.z);
      for (let k = 0; k < 40 && Math.abs(p.y - w.height(p.x, p.z)) > 0.1; k++) { p.x += 3; p.y = w.floor(p.x, p.z, w.height(p.x, p.z) + 0.2); }
      H.add('brute', p);
      for (let f = 0; f < 30 * 40 && me.hp === 100; f++) tick(1);
      if ((got = me.hp < 100)) break;
    }
    assert(got, 'a zombie reaches you upstairs');
    H.list.length = 0; me.s.pos.copy(home); w.reset();
  }
  { // every kind can get at you; acid flies in an arc you can step out of; limbs come off, unless blood is off
    const { KINDS } = await import('./js/drop/zombies.js'), spot = me.s.pos.clone();
    const clean = () => { H.list.length = H.gibs.length = H.globs.length = 0; for (const p of H.pools) scene.remove(p.mesh); H.pools.length = 0; Object.assign(me, { state: 'ground', hp: 100, armor: 0, acid: 0, slow: 0 }); me.s.mode = 'stand'; me.s.pos.copy(spot); G.over = null; };
    const front = d => { for (let k = 0; k < 32; k++) { const a = k * 0.2, p = new THREE.Vector3(spot.x + Math.sin(a) * d, spot.y, spot.z + Math.cos(a) * d), eye = spot.clone().setY(spot.y + 1.2), to = p.clone().setY(spot.y + 1.2).sub(eye), n = to.length(); if (Math.abs(w.floor(p.x, p.z, spot.y + 0.6) - spot.y) < 0.4 && w.ray(eye, to.divideScalar(n), n).t >= n - 0.1) return p; } return null; };
    for (const kind of Object.keys(KINDS)) {
      clean(); H.add(kind, front(kind === 'spitter' ? 9 : 2.2));
      for (let f = 0; f < 30 * 12 && me.hp === 100; f++) { tick(1); me.s.pos.copy(spot); }
      assert(me.hp < 100, `the ${kind} gets at you`);
    }
    const spat = () => { clean(); const z = H.add('spitter', front(9)); for (let f = 0; f < 30 * 8 && !H.globs.length; f++) { tick(1); me.s.pos.copy(spot); } assert(H.globs.length, 'it spits'); z.cool = 99; return z; };
    spat(); for (let f = 0; f < 90; f++) { tick(1); me.s.pos.copy(spot); }
    const after = me.hp; assert(after < 90 && H.pools.length, `acid splashes and pools: ${after}`); for (let f = 0; f < 45; f++) { tick(1); me.s.pos.copy(spot); }
    assert(me.hp < after && H.threat(spot), 'and burns on');
    const z = spat(), aside = H.globs[0].land.clone(); me.s.pos.set(aside.x + 4, aside.y - 0.9, aside.z); for (let f = 0; f < 90; f++) tick(1); assert.equal(me.hp, 100, 'stepped out of its way');
    const legs = blood => { clean(); fx.blood = blood; const v = H.add('walker', front(6)); v.stun = 99; v.hp = 1e4; H.damage(Object.assign(v, { part: 9 }), 60, me, false, v.joints.lfoot, new THREE.Vector3(0, 0, 1)); tick(2); return v; };
    let v = legs(true); assert(v.crawl && H.gibs.length === 1 && v.lost, 'a leg shot off: it crawls');
    v = legs(false); assert(!v.crawl && !H.gibs.length && !v.lost, 'no gore with blood off'); fx.blood = true;
    clean();
  }
  me.armor = 0; me.hp = 1; H.add('walker', me.s.pos.clone().add(new THREE.Vector3(0, 0, 0.8))); tick(90);
  assert(G.over?.zombie && !G.over.win && ended === G.over, 'all down: over');
  G.dispose();
  assert.equal(scene.children.length >= before, true);
  assert(H.meshes.every(m => !m.parent) && H.meshes.length > 1, 'all taken away');
}

{ // Deadzone ballistics: a bullet goes through a thin wall or a floor and not a thick one; a recoil pattern repeats
  const { GUNS, piercing, recoilOf } = await import('./js/drop/guns.js');
  assert(piercing(GUNS.rifle, 0.22) > 0.3 && piercing(GUNS.rifle, 0.12) > piercing(GUNS.rifle, 0.22) && !piercing(GUNS.rifle, 0.7) && !piercing(GUNS.shotgun, 0.22), 'what stops a bullet');
  assert(Object.values(GUNS).every(g => g.rocket || g.melee || g.speed > 300), 'every gun has a muzzle speed');
  assert.deepEqual(recoilOf('rifle', 3), recoilOf('rifle', 3)); assert(recoilOf('rifle', 9)[0] > recoilOf('rifle', 0)[0] && recoilOf('rifle', 4)[1] !== recoilOf('rifle', 12)[1]);
}

{ // Deadzone attachments: they fit what they should, change the numbers, and show on the gun
  const { GUNS, PARTS, fits, fitted, dress, makeGun } = await import('./js/drop/guns.js');
  assert(fits('silencer', 'rifle') && !fits('silencer', 'shotgun') && !fits('silencer', 'revolver') && !fits('extmag', 'lmg') && !fits('dot', 'rifle') && fits('dot', 'pistol'));
  const g = fitted('rifle', { mag: 'extmag', grip: 'grip', muzzle: 'silencer', sight: 'x4' });
  assert(g.mag === 45 && g.kick < GUNS.rifle.kick && g.quiet && g.zoom === 4 && g.aim < 1 && fitted('rifle', {}) === GUNS.rifle && GUNS.rifle.mag === 30);
  const f = (slot, p) => fitted('rifle', { [slot]: p }), R = GUNS.rifle;
  assert(f('muzzle', 'comp').side < R.side && f('muzzle', 'flashhider').dark && !f('muzzle', 'flashhider').quiet && f('mag', 'drum').mag === 60 && f('mag', 'drum').drag < 1 && f('grip', 'anglegrip').aim > 1 && f('grip', 'grip').kick < R.kick);
  assert(f('ammo', 'subsonic').sub && f('ammo', 'subsonic').speed <= 320 && f('ammo', 'piercing').through === 0.5 && f('ammo', 'burning').burns && f('ammo', 'burning').dmg < R.dmg);
  assert(f('sight', 'x2').aim > f('sight', 'x4').aim && f('sight', 'x4').aim < f('sight', 'holo').aim && fits('x8', 'sniper') && !fits('x8', 'smg'));
  for (const kind of Object.keys(GUNS)) for (const [p, { slot }] of Object.entries(PARTS)) if (fits(p, kind)) {
    const gun = makeGun(kind), was = gun.muzzle.z;
    dress(gun, { [slot]: p }); assert(gun.extra || p === 'extmag' || gun.drum, `${p} is not seen on the ${kind}`);
    dress(gun, {}); assert(!gun.extra && !gun.drum && gun.muzzle.z === was && gun.mag.scale.y === 1, `${p} comes off the ${kind}`);
  }
}

{ // Deadzone controls: one key does one thing, saved keys survive junk, no usual key is shared
  const codes = ACTIONS.flatMap(a => a[2]), b = usual();
  assert.deepEqual(codes.filter((c, i) => codes.indexOf(c) !== i), ['KeyE'], 'only E is shared: lean on foot, flares in the air');
  for (const saved of [null, b, { ...b, flare: ['CapsLock'] }, { ...b, flare: ['KeyE'], leanr: [] }]) assert(load(saved).flare.includes('KeyE'), 'E drops flares, whatever was saved before');
  assert.deepEqual(load({ ...b, flare: ['KeyK'] }).flare, ['KeyK'], 'your own flare key stays');
  assert.deepEqual(load({ ...b, flare: ['CapsLock'], use: ['KeyE'], leanr: [] }).flare, ['CapsLock'], 'E given to something else stays there');
  bind(b, 'jump', 'KeyF');
  assert.deepEqual([b.jump, b.use], [['KeyF'], []]);
  assert.deepEqual(load(JSON.parse(JSON.stringify(b))), b);
  assert.deepEqual(load({ swap: ['KeyQ'] }).leanl, [], 'a saved key is not also the new usual one');
  assert.deepEqual(load({ jump: 'x', nope: ['KeyP'], fire: [1, 'KeyP'] }), { ...usual(), fire: ['KeyP'] });
  assert.deepEqual(['KeyW', 'Digit3', 'ShiftLeft', 'ControlRight', 'Mouse0'].map(keyName), ['W', '3', 'Left Shift', 'Right Ctrl', 'Left mouse']);
}
{ // vault and climb: a low wall is gone over, a wide crate is got up onto, a high wall is just a wall
  const world = boxes => ({
    height: () => 0,
    floor: (x, z, y) => Math.max(0, ...boxes.filter(b => x >= b[0] && x <= b[3] && z >= b[2] && z <= b[5] && b[4] <= y + 0.45).map(b => b[4])),
    ray: (o, d, max) => { for (let t = 0; t < max; t += 0.02) if (boxes.some(([a, b, c, e, f, g]) => o.x + d.x * t >= a && o.x + d.x * t <= e && o.y + d.y * t >= b && o.y + d.y * t <= f && o.z + d.z * t >= c && o.z + d.z * t <= g)) return { t }; return { t: max }; },
  });
  // boxes as the game has them: [x0, y0, z0, x1, y1, z1]
  const solid = bs => findLedge(world(bs), { x: 0, y: 0, z: 0 }, 0);
  const low = solid([[-2, 0, 0.8, 2, 1, 1]]), crate = solid([[-2, 0, 0.8, 2, 1.2, 4]]);
  assert(low?.kind === 'vault' && low.to.z > 1.2 && low.to.y === 0, 'over a low wall');
  assert(crate?.kind === 'climb' && crate.to.y === 1.2, 'up onto a crate');
  assert.equal(solid([[-2, 0, 0.8, 2, 2.9, 1]]), null, 'not through a high wall');
  assert.equal(solid([]), null, 'nothing there');
  assert.equal(findLedge({ ...world([[-2, 5, 0.8, 2, 6, 1], [-9, 0, -9, 9, 5, 0.9]]), height: () => 0 }, { x: 0, y: 5, z: 0 }, 0), null, 'no vault off a roof');
  assert.equal(solid([[-2, 0, 0.8, 2, 1, 1], [-2, 1.4, 0.8, 2, 2.9, 1]]), null, 'not through a slit');
  assert.equal(solid([[-2, 0.83, 0.81, 2, 0.95, 0.87]])?.kind, 'vault', 'a thin fence rail');
  assert(findLedge(world([[-2, 0, 0.8, 2, 1, 1]]), { x: 0, y: 0, z: -0.8 }, 0, 6.8), 'from further off at a run');
  const up = bs => findLedge({ ...world(bs), height: () => -0.5 }, { x: 0, y: 6, z: 0 }, 0), floor = [-9, 0, -9, 9, 6, 0.9], sill = [-2, 6, 0.6, 2, 6.95, 0.9];
  assert(up([floor, sill, [-2, 8.2, 0.6, 2, 9, 0.9]]), 'out of an upstairs window');
  assert.equal(up([floor, sill]), null, 'but not over the open edge of a roof');
  const p = ledgePos({ ...low, t: 0.5 }, {}), q = ledgePos({ ...low, t: 1 }, {});
  assert(p.y > 0.5 && q.z === low.to.z && Math.abs(q.y) < 1e-9, 'the body passes over the top and ends on the far side');
}
{ // things to wear: hidden more when still and low in grass, not at all after firing; on the body and off again
  const a = { state: 'ground', s: new Soldier(), crouch: false, prone: false }, f = grass => conceal(a, 100, grass);
  assert.equal(f(true), 1);
  a.s.setSuit('veil'); const veil = f(false); a.s.setSuit('ghillie');
  assert(f(false) < veil && veil < 1, 'ghillie hides more than the veil');
  a.prone = true; assert(f(true) < f(false), 'better lying in grass'); a.s.vel.set(3, 0, 0); assert(f(true) > 0.7, 'moving shows');
  a.shotT = 99; assert.equal(f(true), 1, 'firing gives you away'); a.shotT = 0;
  a.s.setMask('ghost'); assert.equal(a.s.worn.length, 2);
  a.s.setMask('shade'); a.s.setSuit(null); assert.equal(a.s.worn.length, 2); assert.equal(a.s.mask, 'shade');
  a.s.setMask('nothing'); assert(a.s.mask === null && a.s.worn.length === 0);
}
{ // Deadzone looks: seeded, both sexes, lighter the farther off, nothing broken
  const { person, buildBody } = await import('./js/drop/body.js'), { wearParts, WEAR } = await import('./js/drop/wear.js');
  const all = Array.from({ length: 48 }, (_, i) => person(i));
  assert.deepEqual(person(5), all[5]);
  for (const k of ['female', 'head', 'vest', 'pack', 'boots', 'gloves', 'hair']) assert(new Set(all.map(p => p[k])).size > 1, `deadzone looks: ${k} varies`);
  const sound = g => g.index.count > 0 && g.attributes.position.array.every(Number.isFinite), lighter = list => list.every((g, i) => sound(g) && (!i || g.index.count < list[i - 1].index.count));
  for (const seed of [0, 7, 23]) assert(lighter([0, 1, 2].map(l => buildBody({ skin: 0xc69c7d }, seed, l))), 'deadzone looks: a body');
  for (const name in WEAR) assert(lighter([0, 1, 2].map(l => wearParts(name, true, l)[0][0])), `deadzone looks: ${name}`);
}
{ // Deadzone fingers: the grip at rest, a pull on a shot, the pose asked for, and hands of their own with a shape each
  const { handShapes, setHand } = await import('./js/drop/hands.js'), flat = { floor: () => 0, push() {} }, s = new Soldier(), step = n => { for (let i = 0; i < n; i++) s.update(1 / 60, flat); };
  step(30);
  assert(s.curls.every(w => w < 0.1), 'deadzone fingers: at rest they grip');
  s.fire(); step(2); assert(s.curls[4] > 0.8, 'deadzone fingers: the trigger is pulled'); step(30); assert(s.curls[4] < 0.1);
  for (let i = 0; i < 30; i++) { setHand(s, 0, 'open'); step(1); }
  assert(s.curls[0] > 0.9 && s.curls[1] < 0.1, 'deadzone fingers: one hand opens');
  const g = handShapes({ skin: 0xc69c7d }, 1);
  assert.equal(g.morphAttributes.position.length, s.curls.length + 1);
  for (const m of g.morphAttributes.position) assert(m.array.every(Number.isFinite) && m.array.some(v => Math.abs(v) > 0.005), 'deadzone fingers: every shape moves something');
}
{ // Deadzone downed: on hands and knees, which stay where they are put, and nothing under the ground
  const flat = { floor: () => 0, push() {} }, s = new Soldier(), step = (n, vz) => { for (let i = 0; i < n; i++) { s.pos.z += vz / 60; s.vel.set(0, 0, vz); s.update(1 / 60, flat); } };
  step(10, 0); s.mode = 'down'; step(120, 0);
  assert(!s.gun.obj.visible && s.Wp[1].y < 0.65 && s.Wp[1].y > 0.4, 'deadzone downed: hips low, no gun');
  for (const b of [8, 11, 13, 16]) assert(s.Wp[b].y > 0 && s.Wp[b].y < 0.12, `deadzone downed: joint ${b} on the ground, ${s.Wp[b].y}`);
  step(60, 0.8);
  let slid = 0, was = null;
  for (let i = 0; i < 90; i++) {
    step(1, 0.8);
    const now = [8, 11, 13, 16].map(b => s.Wp[b].clone());
    if (was) now.forEach((p, i) => { const down = i < 2 ? 0.028 : 0.076; assert(p.y > 0 && p.y < 0.2, 'deadzone downed: crawling on the ground'); if (p.y < down && was[i].y < down) slid = Math.max(slid, Math.hypot(p.x - was[i].x, p.z - was[i].z)); });
    was = now;
  }
  assert(slid < 0.006, `deadzone downed: planted hands and knees stay put, slid ${slid}`);
  s.mode = 'stand'; step(120, 0); assert(s.Wp[1].y > 0.9 && s.gun.obj.visible, 'deadzone downed: up again');
  s.mode = 'chute'; step(10, 0); const c = s.chute, sail = c.children[0]; assert(c.visible && sail.morphTargetInfluences[0] > 0.3, 'deadzone chute: still bundled');
  step(120, 0); assert(Math.abs(sail.morphTargetInfluences[0]) < 0.01 && sail.position.y > 6, 'deadzone chute: open');
  s.mode = 'stand'; step(1, 0); assert(!c.visible, 'deadzone chute: gone on landing');
}
console.log('all ok');
{ // Deadzone sound: shots share a few voices; yours always sounds, a faint one is left out
  const { shotRoom } = await import('./js/drop/fx.js'), v = (own, gain) => ({ own, far: false, gain, from: 0, to: 2, g: { gain: { setTargetAtTime() {} } }, src: { stop() {} } });
  const S = { ac: { currentTime: 0.1 }, shots: [v(true, 0.8), ...Array.from({ length: 11 }, () => v(false, 0.5))] };
  assert(!shotRoom(S, false, false, 0.1) && S.shots.length === 12, 'a faint shot is left out');
  assert(shotRoom(S, true, false, 0.8) && S.shots.length === 11 && S.shots[0].own, 'yours takes a place from another');
}
{ // Deadzone lobby: every gun has a full sheet in the armory, and the squad has a dry, open walk
  const { gunSheet } = await import('./js/drop/armory.js'), { findLoop, MODE_LIST } = await import('./js/drop/lobby.js');
  const { GUNS } = await import('./js/drop/guns.js'), { MODES } = await import('./js/drop/game.js');
  assert(MODE_LIST.every(m => MODES[m.id]), 'each menu button starts a mode there is');
  assert.equal(MODE_LIST[0].id, 'squad', 'squad is first on the menu');
  for (const k in GUNS) {
    const d = gunSheet(k);
    assert(d.found !== 'Not found on the island' && d.rows.length >= 6, k + ' can be found and has numbers');
    assert(d.rows.every(([, v, f]) => !/NaN|undefined/.test(v) && (f === null || (f >= 0 && f <= 1))), k + ' numbers are whole');
  }
  const world = makeWorld(7, { rich: false }), L = findLoop(world);
  assert(L.r > 10, 'a real walk was found, not the last resort');
  const { findClearing } = await import('./js/drop/stages.js'), C = findClearing(world);
  assert(C.x !== world.spawn.x && world.height(C.x, C.z) > 1.5, 'dry open ground for the standing scenes');
  for (let a = 0; a < 6.28; a += 0.05) assert(world.height(L.x + Math.sin(a) * L.r, L.z + Math.cos(a) * L.r) > 1, 'the walk is dry');
}

{ // Deadzone tracers: every streak is gone soon after the shot
  const scene = new THREE.Scene(), fx = makeFx(scene), m = new THREE.Matrix4();
  for (const len of [0.5, 4, 200]) fx.tracer(new THREE.Vector3(), new THREE.Vector3(0, 0, len));
  const shown = () => { let n = 0; for (const o of scene.children) if (o.count === 96 && o.material.transparent) for (let i = 0; i < 96; i++) { o.getMatrixAt(i, m); if (m.determinant()) n++; } return n; };
  fx.update(0.001); assert.equal(shown(), 3, 'seen as they fly');
  for (let f = 0; f < 30; f++) fx.update(1 / 30);
  assert.equal(shown(), 0, 'and then gone');
}
{ // Deadzone loot window: the number keys take what is numbered, and keep their usual job otherwise
  const { lootPick } = await import('./js/drop/lootbox.js');
  assert.equal(lootPick('Digit1', 0, 6, 3), 0);
  assert.equal(lootPick('Numpad2', 6, 6, 14), 7, 'numbers count from the top of the view');
  assert.equal(lootPick('Digit4', 0, 6, 3), null, 'no fourth thing: the key puts in a plate as usual');
  assert.equal(lootPick('Digit0', 0, 9, 12), 'page');
  assert.equal(lootPick('KeyQ', 0, 9, 12), null);
}

{ // Deadzone effects: a smoke cloud is drawn as it is tested, glass falls and lies, marks go with their wall, all from fixed pools
const scene = new THREE.Scene(), fx = makeFx(scene), m = new THREE.Matrix4(), meshes = scene.children.length;
const run = n => { for (let i = 0; i < n; i++) fx.update(1 / 30); };
fx.clouds = [{ x: 0, y: 1.5, z: 0, r: 6 }]; fx.ears.set(20, 2, 0); run(1);
const puffs = scene.children.find(o => o.geometry?.isInstancedBufferGeometry), at = puffs.geometry.attributes.iPos.array, n = puffs.geometry.instanceCount;
assert(n >= 30, 'a cloud of puffs: ' + n);
for (let i = 0; i < n; i++) assert(Math.hypot(at[i * 3], at[i * 3 + 1] - 1.5, at[i * 3 + 2]) < 6, 'no puff outside the ball the bots test');
fx.clouds = [];
const box = [1, 0, -0.02, 2.2, 2, 0.02, 'glass'];
fx.floorAt = () => 0; run(1); fx.broke({ box }, null); run(90);
assert(fx.rubble.shards > 5, 'shards lie about');
for (let i = 0; i < 40; i++) { fx.blast(new THREE.Vector3(0, 0.2, 0), 1, 0); fx.impact(new THREE.Vector3(1.5, 1, 0.02), null, 'wall', 'glass', box); }
run(400);
assert.equal(scene.children.length, meshes, 'nothing new in the scene');
assert.equal(puffs.geometry.instanceCount, 0, 'the smoke clears');
fx.clear(); fx.scar(new THREE.Vector3(1.5, 1, 0.02), box, 1);
const marks = scene.children.find(o => o.geometry?.attributes.cell), shown = () => { let k = 0; for (let i = 0; i < marks.count; i++) { marks.getMatrixAt(i, m); if (m.determinant()) k++; } return k; };
assert(shown() > 0, 'soot on the wall'); box[1] = box[4] = -1e4; run(1); assert.equal(shown(), 0, 'gone with the wall');
console.log('deadzone effects ok');
}
// Deadzone goggles: far warm things show, but not through walls, hills or water
{
  assert.equal(warmth(HEAT_RANGE + 1, 1.8, 70, 720, 1, false), null, 'really far: nothing');
  assert.equal(warmth(30, 1.8, 70, 720, 1, true), null, 'near: the drawn body is enough');
  const a = warmth(150, 1.8, 70, 720, 1, false), b = warmth(1000, 1.8, 70, 720, 1, false);
  assert(a.px >= 11 && b.px === 11 && b.glow < a.glow && b.glow > 0.5, 'fainter with distance, never too small to find');
  assert(sunk({ swim: 1, s: { pos: { y: -2.5 } } }) && !sunk({ swim: 1, s: { pos: { y: -1.2 } } }) && !sunk({ s: { pos: { y: 5 } } }), 'under water or not');
  let wall = false;
  const world = { ray: (o, d, max) => ({ what: wall ? 'wall' : null, t: max }) }, renderer = { getDrawingBufferSize: v => v.set(1280, 720), getPixelRatio: () => 1 };
  const glows = makeGlows({ scene: new THREE.Scene(), renderer, world }), cam = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 100);
  cam.position.set(0, 2, 0); cam.lookAt(0, 2, 10);
  const foe = { state: 'ground', vis: false, s: { pos: new THREE.Vector3(0, 0, 500) } }, G = { me: {}, agents: [foe] };
  const shown = () => { for (let f = 0; f < 3; f++) glows.update(G, cam, 'heat', 0); return glows.warm.count; };
  assert.equal(shown(), 1, 'past the far plane it still shows');
  wall = true; assert.equal(shown(), 0, 'not through a wall');
  wall = false; foe.swim = 1; foe.s.pos.y = -2.5; assert.equal(shown(), 0, 'not under water');
  glows.update(G, cam, null, 0); assert.equal(glows.warm.count, 0, 'goggles off');
}

// Deadzone nature: trunks and rocks are drawn where they stop bullets
{
  const { makeNature } = await import('./js/drop/nature.js'), ray = new THREE.Raycaster(), solid = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  for (const rich of [true, false]) {
    const N = makeNature({ prop: solid, rich });
    ['spruce', 'pine', 'oak', 'birch', 'willow', 'rock', 'rock2', 'rock3'].forEach((k, i) => N.put(k, i * 20, 0, 0, 0, 1));
    N.show(70, 0, 500, false);
    N.group.updateMatrixWorld();
    ['spruce', 'pine', 'oak', 'birch', 'willow', 'rock', 'rock2', 'rock3'].forEach((k, i) => {
      const rock = k.startsWith('rock'), mesh = N.group.children.find(m => m.name.startsWith(k) && m.count && m.material === solid);
      const reach = (x, y, z, d) => { ray.set(new THREE.Vector3(x, y, z), d); const hit = ray.intersectObject(mesh)[0]; return hit ? hit.distance : Infinity; };
      // a rock's post: radius 1.05, its top 0.8 above where it is set (0.3 of that below the ground). A trunk's: radius 0.3
      let sum = 0;
      for (let a = 0; a < 16; a++) { const s = Math.sin(a * 0.3927), c = Math.cos(a * 0.3927), r = 5 - reach(i * 20 + s * 5, rock ? 0.45 : 1.5, c * 5, new THREE.Vector3(-s, 0, -c)); assert(rock ? r > 0.7 && r < 1.4 : r > 0.2 && r < 0.45, `${k} radius ${r.toFixed(2)}`); sum += r; }
      assert(Math.abs(sum / 16 - (rock ? 1.05 : 0.3)) < (rock ? 0.15 : 0.06), `${k} mean radius ${(sum / 16).toFixed(2)}`);
      if (rock) { const top = 5 - reach(i * 20, 5, 0, new THREE.Vector3(0, -1, 0)); assert(top > 0.55 && top < 1.05, `${k} top ${top.toFixed(2)}`); }
    });
  }
}
console.log('deadzone nature ok');

{ // Deadzone bridges: a car drives the whole way over every one, engine pulling, with water underneath
  const { makeWorld } = await import('./js/drop/world.js'), { makeRide, drive } = await import('./js/drop/rides.js'), w = makeWorld(7);
  assert(w.bridges.length, 'bridges');
  for (const b of w.bridges) for (const dir of [1, -1]) {
    const at = a => b.alongX ? [b.x + a * dir, b.z] : [b.x, b.z + a * dir], [x, z] = at(-20);
    const R = makeRide('car', x, w.floor(x, z, 9), z, b.alongX ? dir * Math.PI / 2 : dir > 0 ? 0 : Math.PI);
    let a = -20;
    for (let f = 0; f < 300 && a < 20; f++) { drive(R, 1 / 30, { az: 0.6, ax: 0 }, w); a = (b.alongX ? R.pos.x - b.x : R.pos.z - b.z) * dir; }
    assert(a >= 20, `stuck on a bridge at ${a.toFixed(1)}`);
  }
}

// Deadzone gear: helmets meet head hits, plates the rest, both drain and break, the backpack sets what you carry
{
  const made = () => protect({});
  const a = made();
  assert(a.armor === 0 && !a.helmet && !a.pack && !a.plates, 'you start with nothing');
  const taken = lv => { const b = made(); b.vest = [fresh(PLATE, lv)]; return absorb(b, 20, false).flesh; };
  assert(20 > taken(1) && taken(1) > taken(2) && taken(2) > taken(3), 'a better plate stops more');
  const head = lv => { const b = made(); b.helmet = fresh(HELMET, lv); return absorb(b, 40, true).flesh; };
  assert(40 > head(1) && head(1) > head(2) && head(2) > head(3), 'a better helmet stops more');
  a.vest = [fresh(PLATE, 3)]; assert.equal(absorb(a, 40, true).flesh, 40, 'a plate does nothing for the head');
  a.helmet = fresh(HELMET, 1); assert.equal(absorb(a, 40, false).broke.length, 0); assert.equal(a.helmet.hp, 40, 'nor a helmet for the body');
  const r = absorb(a, 500, false); assert(!a.vest.length && r.broke[0].kind === 'plate' && Math.abs(r.flesh - (500 - PLATE[3].hp + 40 * 0.85)) < 1e-9, 'a plate breaks, and the rest goes through');
  assert.equal(absorb(a, 200, true).broke[0].kind, 'helmet'); assert.equal(a.helmet, null);
  a.vest = [fresh(PLATE, 1), fresh(PLATE, 2)]; assert.equal(strip(a, 40).length, 1, 'a blast tears them off in turn');
  a.vest = [fresh(PLATE, 1), fresh(PLATE, 3), fresh(PLATE, 3)]; stow(a, 1); assert(!canPlate(a), 'no point swapping like for like');
  stow(a, 3); assert(canPlate(a) && insert(a).lv === 1 && a.vest[0].lv === 3, 'the best spare takes the place of the worst');
  assert(PACK.every((p, k) => !k || (p.ammo > PACK[k - 1].ammo && p.plates >= PACK[k - 1].plates)), 'a bigger backpack holds more');

  const w = makeWorld(7), scene = new THREE.Scene(), T = makeGame({ world: w, scene, fx: makeFx(scene), cam: new THREE.PerspectiveCamera(), mode: 'solo', Q: { vis: 200, anim: 90, items: 60 }, ui: new Proxy({}, { get: () => () => {} }) }), me = T.me;
  assert(T.agents.every(b => !b.helmet && !b.pack && !b.armor && !b.plates), 'bots too');
  assert.deepEqual([0.3, 0.7, 0.95].map(r => lootLevel(r)), [1, 2, 3]);
  for (const k of ['helmet', 'plate', 'pack']) {
    const n = [1, 2, 3].map(lv => T.items.filter(it => it.kind === k && it.lv === lv).length);
    assert(n[0] + n[1] > n[2] * 2 && n[0] > n[2], `${k} on the island, the best is the rarest: ${n}`);
  }
  for (const it of T.items.splice(0)) scene.remove(it.mesh);
  const t = w.towns[0]; me.s.pos.set(t.x, w.floor(t.x, t.z, w.height(t.x, t.z) + 1.5), t.z); me.state = 'ground';
  const take = (kind, lv) => { T.addItem(kind, me.s.pos.x, me.s.pos.y, me.s.pos.z, { lv }); return T.nearby().find(e => e.kind === kind && e.v === lv).take(); };
  const lying = kind => T.items.filter(it => it.kind === kind).map(it => it.lv);
  assert(take('helmet', 1) !== false && take('helmet', 3) !== false); assert.equal(me.helmet.lv, 3); assert.deepEqual(lying('helmet'), [1], 'the old one is left');
  assert.equal(cap(me, 'ammo'), PACK[0].ammo); take('pack', 3); assert.equal(cap(me, 'ammo'), PACK[3].ammo);
  me.ammo = 300; me.plates = 5; take('pack', 1); assert.deepEqual([me.pack, me.ammo, me.plates], [1, PACK[1].ammo, PACK[1].plates], 'what does not fit is left');
  assert(lying('pack').includes(3) && lying('ammo').length === 1 && lying('plate').length === 3);
  T.dispose();
  console.log('deadzone gear ok');
}
// Deadzone hotbar: what is chosen lasts until it runs out, and every kind can be used from the hand
{
  const { has, choose, settle, setDefault, swapGuns } = await import('./js/drop/hotbar.js');
  const a = { state: 'ground', guns: ['rifle', 'pistol'], slot: 0, blade: null, meds: 0, nades: { frag: 2, smoke: 1, stun: 0 }, nk: 'frag', kit: { repair: 0, mine: 2 }, kitPick: 'repair' };
  settle(a); assert.deepEqual([a.nk, a.kitPick], ['frag', 'mine']);
  assert(!has(a, 'blade') && !has(a, 'med') && !choose(a, 'med'), 'no slot for what you do not carry');
  assert(choose(a, 'nade') && a.hand === 'nade' && a.nk === 'frag', 'the first press takes it in hand');
  choose(a, 'nade'); assert.equal(a.nk, 'smoke', 'the next press changes the kind');
  setDefault(a, 'nade', 'stun'); assert.equal(a.nk, 'smoke', 'not one you do not have');
  setDefault(a, 'nade', 'frag'); a.nades.frag--; settle(a); assert.equal(a.nk, 'frag', 'it stays while there are more');
  a.nades.frag--; settle(a); assert.equal(a.nk, 'smoke', 'then the next of its type');
  a.nades.smoke = 0; settle(a); assert.equal(a.hand, null, 'none left: back to the gun');
  swapGuns(a); assert.deepEqual([a.guns, a.slot], [['pistol', 'rifle'], 1]);
  a.state = 'ride'; a.seat = 0; a.hand = 'gear'; settle(a); assert.equal(a.hand, null, 'hands on the wheel');

  const { makeWorld } = await import('./js/drop/world.js'), { makeFx } = await import('./js/drop/fx.js'), THREE = await import('./vendor/three.js');
  const w = makeWorld(7), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), ui = new Proxy({}, { get: () => () => {} });
  const D = makeGame({ world: w, scene, fx: makeFx(scene), cam, mode: 'solo', Q: { vis: 200, anim: 90, items: 60 }, ui }), me = D.me;
  const pc = { mx: 0, mz: 0, aimD: new THREE.Vector3(0, 0, 1), aimO: new THREE.Vector3() }, tick = (n = 1) => { for (let f = 0; f < n; f++) { cam.position.copy(me.s.pos); D.tick(1 / 30, pc); } };
  for (const o of D.agents) if (o !== me) { o.state = 'out'; o.s.pos.set(9999, -50, 9999); }
  D.judgeT = 1e9;
  const t = w.towns[0]; me.s.pos.set(t.x, w.floor(t.x, t.z, w.height(t.x, t.z) + 1.5), t.z); Object.assign(me, { state: 'ground', hp: 50, meds: 1, blade: 'knife' }); me.s.mode = 'stand'; me.p.grounded = true;
  me.kit.mine = 1; tick(5);
  const use = slot => { assert(choose(me, slot), slot); tick(30); const rounds = me.mag[me.guns[0]]; Object.assign(pc, { fire: true, firePressed: true }); tick(); pc.firePressed = false; const act = me.s.act?.kind; tick(90); pc.fire = false; assert.equal(me.mag[me.guns[0]], rounds, `${slot} in hand: the gun stays quiet`); return act; };
  assert.equal(use('blade'), 'swing'); assert.equal(me.s.gun.kind, 'knife', 'the blade stays in your hand');
  assert.equal(use('gear'), 'heal'); assert.deepEqual([D.placed.length, me.kit.mine], [1, 0], 'the claymore is down');
  assert.equal(use('med'), 'heal'); assert.deepEqual([me.hp, me.meds, me.hand], [100, 0, null]);
  assert.equal(me.s.gun.kind, me.guns[0], 'the gun is back');
  me.nades.smoke = 1; me.nades.frag = 1; me.nk = 'smoke'; tick();
  D.carried().find(e => e.kind === 'nade' && e.v === 'smoke').drop(); assert.equal(me.nk, 'frag', 'dropping the chosen one chooses the next');
  D.dispose();
}
console.log('deadzone hotbar ok');
// Deadzone fuses: four seconds from the pin, in the hand, in the air or on the ground; the pin can go back
{
  const w = makeWorld(7), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), ui = new Proxy({}, { get: () => () => {} });
  const D = makeGame({ world: w, scene, fx: makeFx(scene), cam, mode: 'solo', Q: { vis: 200, anim: 90, items: 60 }, ui }), me = D.me, foe = D.agents[5], t0 = w.towns[0];
  const pc = { mx: 0, mz: 0, run: false, aim: false, jump: false, crouch: false, prone: false, fire: false, firePressed: false, reload: false, swap: false, slot: -1, plate: false, med: false, use: false, yaw: 0, pitch: 0, aimD: new THREE.Vector3(0, 0, 1), aimO: new THREE.Vector3() }, tick = (s, set = {}) => { for (let f = 0; f < Math.round(s * 30); f++) { Object.assign(pc, { pin: false, nade: false, unpin: false }, set); cam.position.copy(me.s.pos); D.tick(1 / 30, pc); } };
  const stand = (a, nk) => { a.s.pos.set(t0.x, w.floor(t0.x, t0.z, w.height(t0.x, t0.z) + 1.5), t0.z); Object.assign(a, { state: 'ground', hp: 100, armor: 0, slow: 0, burn: null, cook: null, nk, nades: { frag: 0, smoke: 0, stun: 0, flash: 0, fire: 0, [nk]: 1 } }); a.s.mode = 'stand'; a.s.act = null; a.p.grounded = true; };
  const clear = () => { for (const a of D.agents) if (a !== me) { a.state = 'out'; a.s.pos.set(9999, -50, 9999); } D.nades.length = D.fires.length = 0; for (const s of D.smokes.splice(0)) s.r = 0; };
  D.judgeT = 1e9;
  for (const nk of ['frag', 'fire', 'smoke', 'stun', 'flash']) { // held too long
    clear(); stand(me, nk); tick(0.1, { pin: true }); tick(3.7);
    assert(me.cook && me.nades[nk] === 0 && me.hp === 100 && !D.nades.length, `${nk} still in hand`);
    tick(0.5); assert(!me.cook, `${nk} has gone off`);
    if (nk === 'frag') assert(me.hp < 30, `frag in hand: ${me.hp}`);
    if (nk === 'fire') { tick(1); assert(me.state !== 'ground' || me.hp < 30, `fire in hand: ${me.hp}`); }
    if (nk === 'smoke') assert(me.hp < 100 && me.hp > 70 && D.smokes.length === 1, `smoke in hand: ${me.hp}`);
    if (nk === 'stun') assert(me.slow > 1, 'stunned by your own');
  }
  clear(); stand(me, 'frag'); tick(0.1, { pin: true }); tick(1); tick(0.1, { unpin: true });
  assert(!me.cook && me.nades.frag === 1, 'the pin goes back in'); tick(5); assert(me.hp === 100 && !D.nades.length, 'and it stays safe');
  clear(); stand(me, 'smoke'); tick(0.1, { pin: true }); tick(2); tick(1 / 30, { nade: true }); tick(1);
  assert(D.nades.length === 1 && !D.smokes.length, 'thrown late, still flying'); tick(1); assert(D.smokes.length === 1, 'it goes off four seconds after the pin');
  clear(); stand(me, 'frag'); tick(0.1, { pin: true }); tick(1); me.state = 'down'; me.downHp = 1e4; me.timer = 30; tick(0.1);
  assert(!me.cook && D.nades.length === 1 && me.downHp === 1e4, 'going down drops it'); tick(3); assert(!D.nades.length && me.downHp < 1e4, 'and it still goes off');
  clear(); stand(me, 'frag'); tick(0.1, { pin: true }); D.enter(me, D.rides[0], 0); tick(0.2);
  assert(!me.cook && me.nades.frag === 1, 'at the wheel the pin is back in');
  for (const nk of ['frag', 'fire']) { // bots throw at once, and the fuse they started does not catch them
    clear(); stand(me, 'frag'); stand(foe, nk); me.hp = foe.hp = 1000;
    for (let k = 0; k < 16; k++) { const x = t0.x + Math.sin(k * 0.4) * 14, z = t0.z + Math.cos(k * 0.4) * 14; me.s.pos.set(x, w.floor(x, z, w.height(x, z) + 1.5), z); if (D.los(foe, me)) break; }
    tick(0.2);
    Object.assign(foe.bot, { target: me, vis: true, react: 9, think: 99, lost: 0, stun: 0 });
    for (let f = 0; f < 90 && !foe.cook; f++) { Object.assign(foe.bot, { nadeT: 0, vis: true, think: 99, react: 9 }); tick(1 / 30); } // it throws one chance in three
    assert(foe.cook && foe.s.act?.kind === 'throw', `a bot pulls the pin of its ${nk} and throws`);
    tick(1); assert(!foe.cook && D.nades.length === 1, 'and lets it go'); tick(5); assert(foe.hp === 1000, `unhurt by its own ${nk}: ${foe.hp}`);
  }
  D.dispose();
}
console.log('deadzone fuses ok');
// Deadzone marks: what is under the sight, one place and one thing each, only your side reacts, loot marks go with the loot, the map toggles
{
  const w = makeWorld(7), scene = new THREE.Scene(), fx = makeFx(scene), cam = new THREE.PerspectiveCamera(), said = [], Q = { vis: 200, anim: 90, items: 60 };
  const ui = new Proxy({}, { get: (_, k) => k === 'mark' ? m => said.push(m) : () => {} });
  const G = makeGame({ world: w, scene, fx, cam, mode: 'squad', Q, ui }), M = G.marking, me = G.me, mate = G.agents.find(a => a !== me && a.team === me.team), foe = G.agents.find(a => a.team !== me.team), s = w.spawn;
  const put = (a, x, z) => { a.s.pos.set(x, w.floor(x, z, w.height(x, z) + 1.5), z); Object.assign(a, { state: 'ground' }); a.s.mode = 'stand'; a.p.grounded = true; };
  put(me, s.x, s.z); put(foe, s.x, s.z + 8);
  const eye = G.eyeOf(me, new THREE.Vector3()), toward = p => p.clone().sub(eye).normalize();
  const enemy = M.ping(me, eye, toward(new THREE.Vector3(foe.s.pos.x, foe.s.pos.y + 1.2, foe.s.pos.z)));
  assert.equal(enemy?.kind, 'enemy', 'an enemy under the sight');
  const was = enemy.z; foe.s.pos.z += 30; G.marking.tick(1); assert.equal(enemy.z, was, 'it does not follow them');
  for (let i = G.items.length - 1; i >= 0; i--) G.items.splice(i, 1);
  const it = G.addItem('gun', s.x + 3, me.s.pos.y, s.z, { gun: 'rifle' });
  const loot = M.ping(me, eye, toward(it.pos.clone()));
  assert(loot.kind === 'loot' && /Rifle/.test(loot.text), `a gun by name: ${loot.kind} ${loot.text}`);
  G.items.splice(G.items.indexOf(it), 1); M.tick(0.1);
  assert(!G.marks.includes(loot), 'gone when the thing is taken');
  assert.equal(M.ping(me, eye, new THREE.Vector3(0, -1, 0)).kind, 'spot');
  assert.equal(M.ping(me, eye, new THREE.Vector3(0, 1, 0)), null, 'nothing in the sky');
  const own = () => G.marks.filter(m => m.by === me).map(m => m.kind).join();
  for (const k of ['go', 'loot', 'danger', 'loot', 'defend']) M.add(me, k, M.ground(s.x + 10, s.z));
  assert.equal(own(), 'loot,defend', 'one place and one thing');
  for (let k = 0; k < 4; k++) M.add(mate, 'go', M.ground(s.x + k * 10, s.z - 30));
  assert.equal(G.marks.filter(m => m.by === mate).length, 1, 'bots too');
  G.marks.length = 0;
  const far10 = M.add(me, 'go', M.ground(s.x + 10, s.z)), at = toward(new THREE.Vector3(far10.x, far10.y, far10.z));
  M.ping(me, eye, at); assert.equal(own(), '', 'marked again: gone');
  M.ping(me, eye, at); M.ping(me, eye, at, 'remove'); assert.equal(own(), '', 'Remove on the one under the sight');
  M.add(me, 'go', M.ground(s.x + 10, s.z)); M.add(me, 'loot', M.ground(s.x - 10, s.z));
  assert(M.ping(me, eye, new THREE.Vector3(0, 1, 0), 'remove') && own() === '', 'Remove at nothing takes all yours');
  assert.equal(M.ping(me, eye, at, 'remove'), null);
  assert.equal(G.marks.filter(m => m.by === mate).length, 0);
  M.add(me, 'go', M.ground(s.x + 10, s.z));
  M.tick(100); assert.equal(G.marks.length, 0, 'they run out');
  // the map: a transform that is turned and scaled
  const toScreen = (x, z) => [200 - (z - s.z) * 2, 100 + (x - s.x) * 2];
  clickMarks(M, toScreen, 180, 140);
  const go = G.marks[0]; assert(go.kind === 'go' && Math.abs(go.x - s.x - 20) < 1e-6 && Math.abs(go.z - s.z - 10) < 1e-6, `placed at ${go.x - s.x} ${go.z - s.z}`);
  clickMarks(M, toScreen, 182, 141); assert.equal(G.marks.length, 0, 'a second click removes it');
  const drawn = [], g = new Proxy({}, { get: (_, k) => k === 'fillText' ? t => drawn.push(t) : () => {}, set: () => true });
  M.add(me, 'go', M.ground(s.x, s.z + 60)); M.add(foe, 'danger', M.ground(s.x, s.z));
  drawMarks(g, toScreen, G.marks, me, { size: 400, labels: true });
  assert(drawn.length === 2 && drawn[1].startsWith('Go here 60 m'), 'only your side is drawn: ' + drawn);
  // a teammate with nothing to do goes there; one who has a downed friend does not
  put(mate, s.x + 2, s.z); G.marks.length = 0; G.zone = null; foe.state = 'dead';
  const far = M.add(me, 'go', M.ground(s.x - 60, s.z - 40)), think = () => { Object.assign(mate.bot, { think: 0, target: null }); G.tick(1 / 30, pc); return Math.hypot(mate.bot.goal.x - far.x, mate.bot.goal.z - far.z); };
  const pc = { mx: 0, mz: 0, yaw: 0, pitch: 0, slot: -1, aimO: new THREE.Vector3(), aimD: new THREE.Vector3(0, 0, 1) };
  assert(think() < 6, 'the bot heads for the mark');
  put(me, s.x + 6, s.z); Object.assign(me, { state: 'down', downHp: 100, timer: 30 });
  for (let k = 0; k < 9; k++) think(); // a helper is picked within a quarter second
  assert(think() > 20 && Math.hypot(mate.bot.goal.x - me.s.pos.x, mate.bot.goal.z - me.s.pos.z) < 6, 'the downed come first');
  assert(sector(0, 0) === -1 && WHEEL[sector(0, -80)] === 'enemy' && WHEEL[sector(80, -25)] === 'loot' && WHEEL[sector(-80, -25)] === 'remove' && WHEEL[sector(-80, 45)] === 'defend');
  assert(said.length > 5);
  G.dispose();
  console.log('deadzone marks ok');
}
// Deadzone map: a point goes to the screen and back, the full view stays on the island, and the chart has something to draw
{
  const { makeWorld, HALF } = await import('./js/drop/world.js'), M = await import('./js/drop/map.js'), w = makeWorld(7);
  const v = { cx: 120, cz: -40, k: 1.7, w: 900 }, [x, z] = M.toWorld(v, ...M.toScreen(v, 333, -512));
  assert(Math.abs(x - 333) < 1e-9 && Math.abs(z + 512) < 1e-9, 'there and back');
  const s = M.clampView({ cx: 5000, cz: -5000, zoom: 4 });
  assert(s.cx === HALF * 0.75 && s.cz === -HALF * 0.75 && M.clampView({ cx: 90, cz: 9, zoom: 0.2 }).cx === 0, 'clamped');
  assert(M.square(-HALF, -HALF) === 'A1' && M.square(HALF, HALF) === 'H8', 'squares');
  const c = M.contours(w.height);
  assert(c.shore.length > 400 && c.thin.length > c.thick.length && c.thick.length, 'contours');
  assert(w.plans.length > 100 && [...w.trees.values()].some(t => t.list.some(i => i.kind === 'oak')), 'buildings and trees');
}

// Deadzone armoured car: it swims, climbs, takes little harm, and its gun works
{
  const { makeWorld, HALF } = await import('./js/drop/world.js'), { makeFx } = await import('./js/drop/fx.js'), { makeGame } = await import('./js/drop/game.js'), THREE = await import('./vendor/three.js');
  const w = makeWorld(7), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), ui = new Proxy({}, { get: () => () => {} });
  const D = makeGame({ world: w, scene, fx: makeFx(scene), cam, mode: 'solo', Q: { vis: 200, anim: 90, items: 60 }, ui }), me = D.me;
  const R = D.rides.find(r => r.kind === 'armor'), car = D.rides.find(r => r.kind === 'car');
  assert(R && R.mesh.userData.turrets.length === 2, 'it is on the map, with a near and a far model');
  const pc = { mx: 0, mz: 0, ax: 0, az: 0, aimD: new THREE.Vector3(0, 0, 1), aimO: new THREE.Vector3() }, tick = n => { for (let f = 0; f < n; f++) { cam.position.copy(me.s.pos); D.tick(1 / 30, pc); } };
  for (const o of D.agents) if (o !== me) { o.state = 'out'; o.s.pos.set(9999, -50, 9999); }
  D.judgeT = 1e9;
  me.state = 'ground'; D.enter(me, R);
  D.rideHurt(R, 500, null); assert.equal(R.hp, R.T.hp - 200, 'armour takes most of it');
  D.hurt(me, me, 500, pc.aimD, me.s.pos, false, 'Gun'); assert.equal(me.hp, 100, 'the crew inside is safe');
  pc.aimO.set(R.pos.x, R.pos.y + 3, R.pos.z); pc.aimD.set(1, -0.1, 0).normalize(); pc.fire = true; tick(2); pc.fire = false;
  assert.equal(R.shells, R.T.shells - 1, 'the driver fires the gun');
  assert(Math.abs(R.mesh.userData.turrets[0].rotation.y - (Math.PI / 2 - R.yaw)) < 0.1, 'and the turret turns to the aim');
  let x = HALF - 60; while (w.height(x, 0) > -4) x += 2;
  R.pos.set(x, 0, 0); R.yaw = Math.PI / 2; tick(90);
  assert(R.pos.y >= -1.55 && R.hp > 0, `it floats: ${R.pos.y}`);
  pc.az = 1; const from = R.pos.x; tick(90); assert(R.pos.x - from > 5, `and paddles: ${R.pos.x - from}`);
  D.dispose();
  console.log('deadzone armoured car ok');
}

// Deadzone flying: the take-off run, landing, the stall, fuel and the autopilot, on land made up for the test
{
  const flat = { half: 1024, ground: () => 10, wet: () => false, rough: () => false }, field = { x: 0, z: 0 };
  const plane = more => ({ pos: new THREE.Vector3(0, 10 + GEAR_H, 0), vel: new THREE.Vector3(), yaw: Math.PI / 2, speed: 0, climb: 0, bank: 0, thr: 0, landed: true, stall: false, fuel: FUEL, ...more });
  const run = (S, secs, i, env = flat) => { let out = null; for (let f = 0; f < secs * 30 && !out; f++) out = step(S, 1 / 30, typeof i === 'function' ? i(S) : i, env); return out; };
  const S = plane();
  let t = 0; while (S.speed < VR && t < 30) { step(S, 1 / 30, { thr: 1 }, flat); t += 1 / 30; }
  assert(S.landed && t < 14 && S.pos.x < 200, `take-off run: ${t} s, ${S.pos.x} m`);
  run(S, 2, {}); assert(S.landed, 'it stays down until you pull up');
  run(S, 8, { up: true }); assert(!S.landed && S.pos.y > 50 && S.speed > STALL && !S.stall, `climbing: ${S.pos.y}`);
  run(S, 3, { turn: 1 }); assert(S.bank > 0.6 && S.yaw < Math.PI / 2 - 0.4, `a banked turn: ${S.yaw}`);
  run(S, 6, {}); assert(Math.abs(S.bank) < 0.05 && Math.abs(S.climb) < 0.05, 'hands off it flies level');
  S.pos.y = 300; S.thr = 0; let stalled = 1e9; run(S, 16, s => { if (s.stall) stalled = Math.min(stalled, s.climb); return { up: true }; }); assert(stalled < -0.2, `the stall: ${stalled} at ${S.speed}`);
  run(S, 6, { thr: 1 }); assert(!S.stall && S.speed > STALL, 'and out of it');
  // landing: throttle closed, hold the nose up close to the ground
  const L = plane({ landed: false, speed: 42, pos: new THREE.Vector3(0, 70, 0) });
  const down = run(L, 60, s => ({ up: s.pos.y - 10 - GEAR_H < 9 }));
  assert(down && !down.crash && down.sink <= SOFT && down.hurt === 0 && L.landed, `a flared landing: ${JSON.stringify(down)}`);
  const from = L.pos.x; run(L, 30, { down: true }); assert(L.speed === 0 && L.pos.x - from < 140, `braking: ${L.pos.x - from} m`);
  const H = plane({ landed: false, speed: 50, pos: new THREE.Vector3(0, 90, 0) }), hit = run(H, 30, { down: true });
  assert(hit?.crash === 'hit' && hit.sink > 9, `flown into the ground: ${JSON.stringify(hit)}`);
  const C = plane({ landed: false, speed: 40, pos: new THREE.Vector3(0, 45, 0) });
  assert(cues(C, flat, field).list.length && cues(plane({ speed: 36 }), flat, field).list[0].startsWith('PULL UP'), 'cues');
  // fuel goes with the throttle, and empty it glides
  const F1 = plane({ landed: false, speed: 55, thr: 1, pos: new THREE.Vector3(0, 300, 0) }), F2 = plane({ landed: false, speed: 55, thr: 0.6, pos: new THREE.Vector3(0, 300, 0) });
  run(F1, 60, { turn: 0.5 }); run(F2, 60, { turn: 0.5 });
  assert(Math.abs(FUEL - F1.fuel - 30) < 0.5 && F2.fuel > F1.fuel && Math.abs(FUEL / burn(0.6) - 300) < 10, `fuel: ${F1.fuel} ${F2.fuel}`);
  const E = plane({ landed: false, speed: 45, thr: 1, fuel: 0, pos: new THREE.Vector3(0, 300, 0) });
  run(E, 20, {}); const h = E.pos.y; run(E, 10, {});
  assert(E.speed > 30 && !E.stall && h - E.pos.y > 20 && h - E.pos.y < 60, `gliding: ${(h - E.pos.y) / 10} m/s down at ${E.speed}`);
  // the autopilot over hills
  const hills = { ...flat, ground: (x, z) => 110 * Math.exp(-((x - 250) ** 2 + (z + 200) ** 2) / 40000) + 70 * Math.max(0, Math.sin(x / 90) * Math.sin(z / 110)) };
  for (const yaw of [0, 1.6, 3.1, 4.7]) {
    const A = plane({ landed: false, speed: 40, thr: 0.4, yaw, pos: new THREE.Vector3(0, 120, 0) }), ring = engage(A, hills);
    let low = 1e9, out = null, far = 0;
    for (let f = 0; f < 30 * 180 && !out; f++) { out = step(A, 1 / 30, autopilot(A, ring, hills), hills); low = Math.min(low, A.pos.y - hills.ground(A.pos.x, A.pos.z)); if (f > 30 * 90) far = Math.max(far, Math.abs(Math.hypot(A.pos.x - ring.x, A.pos.z - ring.z) - RING)); }
    assert(!out && low > 15 && far < 120, `autopilot from ${yaw}: ${low} m over the hills, ${far} m off the circle, ${JSON.stringify(out)}`);
  }
  console.log('deadzone flying: take-off, landing, stall, fuel and autopilot ok');
}

// Deadzone gun handling: a heavy gun is drawn slower than a pistol, a shot flips the muzzle and settles, the slide goes back and shuts
{
  const { Soldier } = await import('./js/drop/soldier.js'), flat = { floor: () => 0, height: () => 0, push() {} };
  const s = new Soldier(), run = n => { for (let i = 0; i < n; i++) s.update(1 / 60, flat); }, up = () => s.muzzle.y - s.pos.y;
  const drawn = kind => { s.setGun(kind); let n = 0; while (s.raise < 1) { run(1); n++; } return n; };
  const lmg = drawn('lmg'), pistol = drawn('pistol');
  assert(pistol < 24 && lmg > pistol + 12, `drawn in ${pistol} and ${lmg} frames`);
  run(90);
  const rest = up(); s.fire(0.02); run(3);
  assert(up() > rest + 0.012 && s.gun.slide.position.z < -0.02, `flip ${up() - rest}, slide ${s.gun.slide.position.z}`);
  run(30);
  assert(Math.abs(up() - rest) < 0.01 && Math.abs(s.gun.slide.position.z) < 1e-9, `left at ${up() - rest}`);
  console.log('deadzone gun handling: draw by weight, kick and slide ok');
}

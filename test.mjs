// Run: node test.mjs
import assert from 'node:assert/strict';
import * as T from './js/games/tricks.js';
import * as Gin from './js/games/gin.js';
import * as Bluff from './js/games/bluff.js';
import * as Evil from './js/games/evil7.js';
import * as Liar from './js/games/liar.js';
import * as Poker from './js/games/poker.js';
import * as Go from './js/games/go.js';
import { lessonFor, parse } from './js/lessons.js';
import { Board, think, estimate } from './js/games/go-bot.js';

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
  const s = T.setup(game, Math.random, 4, { target: 5 });
  const { drawn, caller } = s; // the king is whoever got the first Ace
  assert.deepEqual([T.rankOf(drawn.at(-1).card), drawn.at(-1).seat], [1, caller]);
  assert(drawn.slice(0, -1).every((d, i) => T.rankOf(d.card) !== 1 && drawn[i + 1].seat === (d.seat + 1) % 4));
  assert.throws(() => T.apply(s, caller, { t: 'next' }), /illegal/, 'no player can skip the opening deal');
  T.apply(s, -1, { t: 'next' });
  assert.equal(s.turn, caller);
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
  assert(Math.max(...s.score) >= 5 && Math.max(...s.score) < 8);
  return s.score[0] > s.score[1] ? 0 : 1;
}

for (const game of Object.keys(T.POWER)) {
  let won = 0;
  for (let i = 0; i < 200; i++) won += playMatch(game, [T.bot, random]) === 0;
  assert(won > 140, `${game}: bot only won ${won}/200 against random play`);
  console.log(`${game}: 200 matches ok, bot beat random play ${won}/200`);
}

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
for (const [name, E, sizes, deck] of [['gin', Gin, [2], 52], ['bluff', Bluff, [2, 3, 4, 5, 6, 7, 8], 36], ['evil7', Evil, [2, 3, 4, 5, 6, 7, 8], 52]]) {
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

// The tutorials: every example shown, and every answer to a practice question, must be true under the real rules.
const ids = x => parse(x).filter(c => !c.gap).map(c => c.card), marked = x => parse(x).filter(c => c.win).map(c => c.card);
const chosen = step => step.choices.find(c => c.endsWith('*')).slice(0, -1);
const inTrick = (game, step, hand = []) => ({ game, phase: 'play', trump: step.trump ?? null, turn: 3, trick: ids(step.cards ?? step.tap).map((card, seat) => ({ seat, card })), hands: [[], [], [], hand], played: ids(step.cards ?? step.tap) });
const most = (list, score) => list.reduce((a, b) => score(b) > score(a) ? b : a);
const CLAIMS = { Jack: 11, Queen: 12, King: 13 };
// Seat 0 is Emma and seat 1 is you.
const bluffed = (step, rank, left) => Object.assign(Bluff.setup('bluff', Math.random, 3), { turn: 1, rank, stack: ids(step.cards), put: { seat: 0, count: ids(step.cards).length }, hands: [left, [20], [21]] });
const groupRoom = (b, p) => { const seen = new Set([p]), free = new Set(); for (const x of seen) for (const d of b.near) if (b.color[x + d] === b.color[p]) seen.add(x + d); else if (!b.color[x + d]) free.add(x + d); return free.size; };
const boardOf = rows => Board.from([...rows.join('')].map(ch => ({ X: 1, O: 2 })[ch] ?? 0), rows.length);
const spotsOf = (rows, ch) => [...rows.join('')].flatMap((x, i) => x === ch ? [i] : []);
const check = {
  strongest: (s, id) => assert.deepEqual(marked(s.tap), [most(ids(s.tap), c => T.POWER[id](T.rankOf(c)))]),
  legal: (s, id) => assert.deepEqual(T.moves({ ...inTrick(id, s, ids(s.tap)) }, 3).map(m => m.card), marked(s.tap)),
  trump: s => assert.equal(chosen(s).toLowerCase(), ['spades', 'hearts', 'clubs', 'diamonds'][T.bot({ game: 'courtpiece', phase: 'trump', turn: 0, hands: [ids(s.cards)] }, 0).suit]),
  wins: (s, id) => assert.deepEqual([T.winning(inTrick(id, s)).card], marked(s.tap)),
  partner(s, id) { // the marked card belongs to your partner, and the computer would play the same card
    const state = inTrick(id, s, ids(s.tap));
    assert.equal(T.winning(state).seat, 1);
    assert.deepEqual(marked(s.cards), [state.trick[1].card]);
    assert.deepEqual([T.bot(state, 3).card], marked(s.tap));
  },
  meld: s => assert.deepEqual(ids(s.tap).filter(c => !Gin.arrange([...ids(s.cards), c]).points), marked(s.tap)),
  cost: s => assert.equal(String(Gin.arrange(ids(s.cards)).points), chosen(s)),
  throw: s => assert.deepEqual([most(ids(s.tap), c => -Gin.arrange(ids(s.tap).filter(x => x !== c)).points)], marked(s.tap)),
  undercut(s) {
    const state = Object.assign(Gin.setup('gin'), { phase: 'discard', turn: 0, taken: null, hands: [ids('7S 7H 7C 4D 5D 6D 10S JS QS 6C KD'), ids('8H 8C 8D KH KC KS 3C 4C 5C 4H')] });
    Gin.apply(state, 0, { t: 'knock', card: ids('KD')[0] });
    assert.deepEqual([state.result.winner, state.result.points, state.result.shown.map(x => x.points), chosen(s)], [1, 27, [6, 4], 'The other player']);
  },
  stack(s) {
    const state = Bluff.apply(bluffed(s, CLAIMS.King, [30]), 1, { t: s.move });
    assert.equal(chosen(s), ['Emma', 'You'][state.last.taker]);
    assert.equal(state.turn, s.move === 'doubt' ? 1 : 2); // being right earns the lead
  },
  claim: s => assert(s.claimed + ids(s.cards).filter(c => T.rankOf(c) === CLAIMS.King).length > 4 && chosen(s) === 'Don’t believe'),
  last(s) {
    const moves = { 'Say one Queen': { t: 'put', cards: [20], rank: CLAIMS.Queen }, Believe: { t: 'believe' }, 'Don’t believe': { t: 'doubt' } };
    for (const c of s.choices) assert.equal(Bluff.apply(bluffed({ cards: '9C' }, CLAIMS.Queen, []), 1, moves[c.replace('*', '')]).result?.winner === 0, !c.endsWith('*'));
  },
  true: s => assert.deepEqual(ids(s.tap).filter(c => T.suitOf(c) === s.suit), marked(s.tap)),
  picker(s) {
    const stack = ids(s.cards ?? 'XX'), state = Object.assign(Liar.setup('bluff', Math.random, 2), { suit: s.suit, turn: 1, stack, put: { seat: 0, count: stack.length }, hands: [s.last ? [] : [1], [2]] });
    Liar.apply(state, 1, { t: s.move });
    assert.deepEqual([state.phase, ['Emma', 'You'][state.turn]], ['pick', chosen(s)]);
  },
  odds: s => assert.equal(chosen(s), `1 in ${7 - s.gone}`),
  fits(s) {
    const [top] = ids(s.cards), state = { phase: 'play', turn: 0, owe: s.owe ?? 0, pile: [top], suit: T.suitOf(top), hands: [ids(s.tap)] };
    assert.deepEqual([...new Set(Evil.moves(state, 0).flatMap(m => m.card ?? []))], marked(s.tap));
  },
  eight(s) {
    const [top] = ids(s.cards), cards = ids(s.tap), [first] = marked(s.tap), second = cards.find(c => c !== first);
    const play = order => order.reduce((x, card) => Evil.legal(x, 0, { t: 'play', card }) ? Evil.apply(x, 0, { t: 'play', card }) : x, Object.assign(Evil.setup('evil7', Math.random, 2), { turn: 0, pile: [top], suit: T.suitOf(top), hands: [[...cards], [9]] }));
    assert.equal(play([first, second]).result?.winner, 0);
    assert.equal(play([second, first]).result, null);
  },
  costly: s => assert.deepEqual([most(ids(s.tap), Evil.penalty)], marked(s.tap)),
  hand: s => assert.equal(Poker.nameOf(Poker.evaluate(ids(s.cards))).includes(chosen(s).toLowerCase()), true),
  best: s => assert.equal(most(s.rows, ([, two]) => Poker.evaluate([...ids(s.cards), ...ids(two)]))[0], chosen(s)),
  free(s) {
    const state = Poker.setup('holdem', Math.random, 2);
    Poker.apply(state, state.turn, { t: 'call' }); // everyone has paid the same, so checking is free
    assert(Poker.legal(state, state.turn, { t: 'check' }) && chosen(s) === 'Check');
  },
  place(s) {
    const b = boardOf(s.board), p = b.at(spotsOf(s.board, '*')[0]);
    assert.equal(b.play(p, s.color), s.captures);
    assert.deepEqual(b.cells(), boardOf(s.then).cells());
    if (s.room) assert.equal(groupRoom(b, p), s.room);
  },
  more(s) {
    const own = Go.territory({ rules: { size: s.board.length }, cells: boardOf(s.board).cells(), dead: [] }), area = c => own.filter(x => x === c).length;
    assert.deepEqual([area(1), area(2), chosen(s)], [10, 15, 'White']);
  },
};
let asked = 0;
const games = [...Object.keys(T.POWER), 'gin', 'bluff', 'evil7', 'holdem', 'go'].map(id => [id, lessonFor(id)]).concat([['seven', lessonFor('bluff', { style: 'seven' })]]);
for (const [id, steps] of games) {
  for (const s of steps.filter(x => x.q)) {
    assert(s.why && s.hint && [s.tap, s.choices, s.board].some(Boolean), `${id}: ${s.q} is incomplete`);
    try { check[s.q](s, id); } catch (e) { e.message = `${id}, "${s.text}": ${e.message}`; throw e; }
    asked++;
  }
  assert(steps.every(s => !/[{}]/.test(s.text)));
}
for (const game of Object.keys(T.POWER)) {
  const steps = lessonFor(game), order = ids(steps.find(x => x.order).cards).map(c => T.POWER[game](T.rankOf(c)));
  assert(order.every((p, i) => !i || p < order[i - 1]), `${game}: card order shown wrongly`);
  const tricks = steps.filter(x => !x.q && x.cards?.includes('*') && !x.cards.includes('AD*'));
  assert.equal(tricks.length, 2);
  for (const step of tricks) assert.deepEqual([T.winning(inTrick(game, step)).card], marked(step.cards), `${game}: wrong winner shown`);
}
const example = (id, key, rules) => lessonFor(id, rules).find(x => key in x);
assert.equal(Gin.arrange(ids(example('gin', 'meld').cards)).points, 0);
assert.equal(Gin.arrange(ids(example('gin', 'cost').cards)).points, example('gin', 'cost').cost);
assert(lessonFor('gin', { knock: 5, target: 50 }).some(x => x.text.includes('here 5')) && lessonFor('gin').some(x => x.text.includes('usually 10')));
const hands = example('holdem', 'rows').rows.map(([name, cards]) => [name.toLowerCase(), Poker.evaluate(ids(cards))]);
hands.forEach(([name, value], i) => {
  assert(!i || value < hands[i - 1][1], `${name} is listed in the wrong place`);
  assert(name === 'high card' ? Poker.nameOf(value).endsWith('high') : Poker.nameOf(value).includes(name), `${name} is really ${Poker.nameOf(value)}`);
});
assert.deepEqual(ids(example('bluff', 'seven', { style: 'seven' }).cards).map(Liar.isBullet), [true, false, false, false, false, false, false]);
for (const { board: rows, captures, area, ko } of lessonFor('go').filter(x => x.board && !x.q)) {
  const n = rows.length, b = boardOf(rows), spots = ch => spotsOf(rows, ch);
  if (ko) { // put the white stone back, let Black capture it, and the marked point must be closed to White
    const s = Go.setup('go', Math.random, 2, { size: n });
    s.cells = b.cells();
    s.cells[ko] = 0;
    s.cells[spots('!')[0]] = 2;
    s.history = [s.cells.join('')];
    Go.apply(s, s.turn, { t: 'place', at: ko });
    assert.deepEqual([s.cells, s.banned], [b.cells(), spots('!')]);
  } else for (const i of spots('!')) assert(!b.legal(b.at(i), 2));
  if (captures) assert.equal(b.play(b.at(spots('+')[0]), 1), captures);
  else if (spots('+').length) { // the marked points are exactly the free points beside the stones
    const free = new Set([...spots('X'), ...spots('O')].flatMap(i => b.near.map(d => b.at(i) + d)).filter(p => !b.color[p]).map(p => b.index(p)));
    assert.deepEqual([...free].sort(), spots('+').sort());
  }
  if (area) assert.deepEqual([1, 2].map(c => Go.territory({ rules: { size: n }, cells: b.cells(), dead: [] }).filter(x => x === c).length), area);
}
console.log(`${asked} practice questions checked`);
console.log('tutorials: every example matches the rules');
console.log('all ok');

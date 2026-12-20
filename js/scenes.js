// How each game sits on the table: where its cards go, what you can do now, and what to say about it.
//   draw(v, me, at, names)          -> { mine, zones, score, scoreAt?, coins?, crown?, chips?, sweep?, board?, spots?, stagger?, during?, clock? }
//   flash(v, prev, names, me)       -> { view, say?, ms } shown briefly before the new view, or null
//   options(v, me, names, picked)   -> { say, cards?, play?(card), toggle?, taps?, buttons?, coins?, slider?, label?(card), stone?, now?, to?, menu?, paper? }
//   result(v, me, names)            -> { title, text, watch? }, or null to carry on without stopping
//                                      score: { title?, rows: [[name, value, mark?]], turn? }
//   tag(v, seat, me)                -> small text beside a player's name. teams(players): whether every other seat is on your team
//   board                           -> played on a board, seen from above ('pieces': from a bit lower). spots: null when the score card names everyone
//   studio(v, me, names)            -> what's around the page while somebody draws a picture. Such a game is shown at once, without waiting for anything to settle
//   think                           -> how long a computer player waits before moving, when it's not the usual time
//   clock                           -> where to show the time left until v.ends
//   paper                           -> a sheet only you may see: { label, title, text }, and for a vote also { suspects, most, guess? }
//   pause(v)                        -> how long to wait before the table moves on by itself (when v.turn is -1)
import * as table from './table.js';
import { bowlSpot } from './goban.js';
import { MARKS } from './paper.js';
import * as tricks from './games/tricks.js';
import * as gin from './games/gin.js';
import * as bluff from './games/bluff.js';
import * as evil7 from './games/evil7.js';
import * as liar from './games/liar.js';
import * as holdem from './games/poker.js';
import * as go from './games/go.js';
import * as othello from './games/othello.js';
import * as chess from './games/chess.js';
import * as backgammon from './games/backgammon.js';
import * as dots from './games/dots.js';
import { due } from './games/sketch.js';

const { suitOf, rankOf } = tricks;
export const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
const SIGNS = ['♠', '♥', '♣', '♦'].map(s => s + '\uFE0E');
const RANKS = [, 'Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'];
const COUNT = ['no', 'one', 'two', 'three', 'four'];
export const cardName = c => `${RANKS[rankOf(c)]} of ${SUITS[suitOf(c)]}`;
const claim = (n, rank) => `${COUNT[n]} ${RANKS[rank]}${n === 1 ? '' : 's'}`;
const who = (seat, me, names) => seat === me ? 'You' : names[seat];
const whom = (seat, me, names) => seat === me ? 'you' : names[seat];

const bySuit = power => (a, b) => suitOf(a) - suitOf(b) || power(rankOf(b)) - power(rankOf(a));
const byRank = (a, b) => rankOf(a) - rankOf(b) || a - b;
const big = () => table.isPortrait() ? 1.55 : 1.3;
const zoneOf = (seat, me) => seat === me ? 'me' : 'hand' + seat;
// `from` is where a card that just arrived in someone's hand came from.
const hands = (v, me, at, mine, from = 'stock') => v.hands.map((h, s) => ({
  id: zoneOf(s, me), cards: s === me ? mine : h, from: () => from,
  pose: i => s === me ? table.mine(i, mine.length) : table.held(at(s), i, h.length),
}));
const deck = (n, x, z, s) => ({ id: 'stock', cards: Array(n).fill(null), pose: i => table.stack(x, z, i, s) });
const scores = (title, v, me, names, value = n => n) => ({ title, rows: names.map((n, s) => [s === me ? 'You' : n, value(v.score[s])]) });
const held = (v, seat) => v.hands[seat].length;

// ---------- Court Piece and the no-trump games ----------
const team = (seat, me, names, and = ' and ') => { // up to four players, or alone
  const n = names.length, sides = tricks.sidesFor(n);
  if (n > 4 && sides === 2) return (seat - me) % 2 ? 'The other team' : 'Your team';
  return names.map((_, s) => s).filter(s => s % sides === seat % sides).sort((a, b) => (b === me) - (a === me)).map(s => who(s, me, names)).join(and);
};
const trick = {
  teams: n => n > 3 && n % 2 === 0,
  tag: (v, i, me) => !trick.teams(v.players) ? '' : (i - me) % 2 ? 'opponent' : 'partner',
  pause: () => 2800,
  draw(v, me, at, names) {
    const mine = [...v.hands[me]].sort(bySuit(tricks.POWER[v.game])), n = v.players, sides = v.score.length, us = me % sides, king = v.phase !== 'draw';
    const count = (s, few = sides > 2) => few ? `${v.taken[s]}/${tricks.toWin(sides)} · ${v.score[s]}` : `${v.taken[s]} of 7 tricks, ${v.score[s]} point${v.score[s] === 1 ? '' : 's'}`;
    return {
      mine, stagger: king ? undefined : Math.min(.3, 6 / v.drawn.length), during: king ? '' : 'The first Ace makes the king',
      zones: [
        { id: 'drawn', cards: v.drawn.map(d => d.card), from: () => 'stock', pose: i => {
          const [x, z] = table.toward(at(v.drawn[i].seat), .48, (i / n | 0) * .13);
          return table.faceUp(x, z - .2, i, v.drawn[i].card, big());
        } },
        { id: 'trick', cards: v.trick.map(t => t.card), from: i => 'hand' + v.trick[i].seat,
          pose: i => table.thrown(at(v.trick[i].seat), i, v.trick[i].card, n) },
        ...hands(v, me, at, mine),
        ...v.piles.map((p, team) => ({ id: 'pile' + team, cards: p, pose: i => n > 4 && sides === 2 && table.isPortrait() ? table.stack(team === us ? 1.9 : -1.9, 2.4, i, .6)
          : team === us || sides === 2 ? table.won(team === us, i, n) : table.stack(...table.toward(at(team), .72), i, .7) })),
        deck(v.stock, 0, -.5),
      ],
      score: king && { title: sides > 2 && 'Tricks · points', rows: v.score.map((_, k) => (us + k) % sides).map(s => [team(s, me, names, ' & '), count(s)]) },
      coins: v.trump === null ? {} : { [v.trump]: n > 4 ? [0, .04, -.5] : table.trumpSpot() }, scoreAt: n > 4 ? [0, 1.75] : undefined, // a full table has room in the middle
      crown: king ? v.caller : null,
    };
  },
  flash(v) { // let everyone see the fourth card land
    if (!v.last || v.trick.length) return null;
    const gone = v.last.trick.map(t => t.card);
    return { view: { ...v, trick: v.last.trick, piles: v.piles.map(p => p.filter(c => !gone.includes(c))) }, ms: 650 };
  },
  options(v, me, names) {
    const legal = tricks.moves(v, me);
    if (v.phase === 'draw') {
      const job = v.game === 'courtpiece' ? 'choose trump' : 'lead first';
      return { say: v.caller === me ? `You got the first Ace. You’re the king and ${job}` : `${names[v.caller]} got the first Ace. ${names[v.caller]} is king and will ${job}` };
    }
    if (!legal.length) return { say: v.phase === 'trump' ? `${names[v.turn]} is choosing trump` : '' };
    if (legal[0].t === 'trump') return { say: 'Choose the trump suit', coins: legal };
    return { say: v.trick.length ? 'Your turn' : 'You lead', cards: legal.map(m => m.card), play: card => ({ t: 'play', card }) };
  },
  result(v, me, names) {
    const { points } = v.result, sides = v.score.length, name = side => team(side, me, names);
    return {
      title: `${name(v.result.team)} won the ${v.phase === 'over' ? 'match' : 'round'}`,
      text: `${points === 1 ? 'One point' : `Seven tricks to none! ${points} points`}. The score: ${v.score.map((_, k) => (me + k) % sides).map(side => `${name(side)} ${v.score[side]}`).join(', ')}.`,
    };
  },
};

// ---------- Gin Rummy ----------
const ginRummy = {
  draw(v, me, at, names) {
    const best = gin.arrange(v.hands[me]), mine = [...best.melds.flat(), ...[...best.dead].sort(byRank)];
    const pile = { id: 'pile', cards: v.pile, from: () => zoneOf(v.last?.seat, me), pose: i => table.faceUp(.8, -.35, i, v.pile[i], big()) };
    const zones = [pile, deck(v.stock, -.8, -.35, big())], score = scores(`Points, first to ${v.rules.target}`, v, me, names);
    if (!v.result?.shown) {
      return { mine, zones: [...hands(v, me, at, mine, v.last?.from), ...zones], score };
    }
    const n = v.players, spots = {}, gap = Math.min(1.5, 5.4 / (n - 1)); // more than two hands lie in rows, yours in front, each with its name
    if (n > 2) zones.length = 0;
    v.result.shown.forEach(({ melds, dead, laid }, seat) => { // all hands face up, with a gap after each meld
      const z = n > 2 ? 3 - (seat - me + n) % n * gap : seat === me ? 3.1 : -2.1, size = n > 2 ? Math.min(1.1, gap * .9) : 1.15;
      if (n > 2) spots[seat] = [0, .1, z - .5 * size];
      const groups = [...melds, laid.filter(c => !melds.flat().includes(c)), dead].filter(g => g.length);
      const cards = groups.flat(), slot = groups.flatMap((g, k) => g.map(() => k * .9)).map((gap, i) => i + gap);
      zones.unshift({ id: 'shown' + seat, cards, from: () => 'hand' + seat,
        pose: i => table.row(slot[i], slot.at(-1) + 1, z, size) });
    });
    return { mine: [], zones, score, ...(n > 2 && { spots }) };
  },
  options(v, me, names) {
    const legal = gin.moves(v, me), top = v.pile.at(-1), take = { t: 'draw', from: 'pile' }, draw = { t: 'draw', from: 'stock' };
    if (!legal.length) {
      const did = { pass: 'passed', draw: v.taken === null ? 'drew from the deck' : `took the ${cardName(v.taken ?? top)}` }[v.last?.t];
      return { say: did && v.last.seat !== me ? `${names[v.last.seat]} ${did}` : `${names[v.turn]}’s turn` };
    }
    if (v.phase === 'upcard') {
      return { say: `Take the ${cardName(top)}?`, taps: { pile: take }, buttons: [{ label: 'Take it', move: take }, { label: 'Pass', move: { t: 'pass' } }] };
    }
    if (v.phase === 'draw') {
      const canTake = legal.length > 1;
      return {
        say: canTake ? 'Draw from the deck or take the discard' : 'Draw from the deck',
        taps: { stock: draw, ...(canTake && { pile: take }) },
        buttons: [{ label: 'Draw from the deck', move: draw, quiet: true }, ...(canTake ? [{ label: `Take the ${cardName(top)}`, move: take, quiet: true }] : [])],
      };
    }
    const left = card => gin.arrange(v.hands[me].filter(c => c !== card)).points;
    const knock = legal.filter(m => m.t === 'knock').map(m => ({ m, points: left(m.card) })).sort((a, b) => a.points - b.points)[0];
    return {
      say: 'Discard a card', cards: legal.filter(m => m.t === 'discard').map(m => m.card), play: card => ({ t: 'discard', card }),
      buttons: knock ? [{ label: knock.points ? `Knock with ${knock.points}` : 'Gin!', move: knock.m }] : [],
    };
  },
  result(v, me, names) {
    const { winner, why, points, knocker } = v.result;
    if (winner === null) return { title: 'Nobody wins', text: 'The deck ran out, so this hand scores nothing.' };
    const name = who(winner, me, names);
    return {
      title: v.phase === 'over' ? `${name} won the match` : why === 'gin' ? `${name} went gin`
        : why === 'undercut' ? `${name} undercut ${whom(knocker, me, names)}` : `${name} won the hand`,
      text: `${points} points. The score: ${v.score.map((_, k) => (me + k) % names.length).map(s => `${who(s, me, names)} ${v.score[s]}`).join(', ')}.`,
    };
  },
};

// ---------- Russian Bluff ----------
const russianBluff = {
  tag: held,
  draw(v, me, at, names) {
    const mine = [...v.hands[me]].sort(byRank), open = v.open ?? 0, closed = v.stack.length - open, [x, , z] = table.trumpSpot();
    return {
      mine,
      zones: [
        { id: 'stack', cards: v.stack, from: () => zoneOf(v.last?.seat, me),
          pose: i => i < closed ? table.heap(0, -.5, i, big()) : table.row(i - closed, open, .5, big() * 1.15) },
        ...hands(v, me, at, mine, 'stack'),
        { id: 'out', cards: v.out, from: () => 'stack', pose: i => table.stack(x, z, i) },
      ],
      score: scores(`Rounds won, first to ${v.rules.target}`, v, me, names),
    };
  },
  flash(v, prev, names, me) { // turn the questioned cards over before the stack moves
    const l = v.last;
    if (!l?.cards || !prev) return null;
    return {
      view: { ...prev, stack: [...Array(l.size - l.cards.length).fill(null), ...l.cards], open: l.cards.length }, ms: 2000,
      say: `${who(l.seat, me, names)} ${l.t === 'believe' ? 'believed' : 'didn’t believe'} ${whom(l.from, me, names)}. ${l.honest ? 'It was true.' : 'It was a bluff!'}`,
    };
  },
  options(v, me, names, picked) {
    const l = v.last, put = rank => ({ t: 'put', cards: [...picked], rank });
    if (v.turn !== me) {
      return { say: !l ? `${names[v.turn]} leads` : l.t === 'put' ? `${l.seat === me ? 'You say' : `${names[l.seat]} says`} ${claim(l.count, l.rank)}`
        : l.taker === null ? 'The stack is out of the game' : `${who(l.taker, me, names)} took ${l.size} cards` };
    }
    const base = { cards: v.hands[me], toggle: v.rules.most };
    if (!v.put) {
      return { ...base, say: picked.size ? 'Name a rank, true or not' : `You lead. Pick up to ${COUNT[v.rules.most]} cards`,
        buttons: picked.size ? bluff.RANKS.map(r => ({ label: r > 10 || r === 1 ? RANKS[r][0] : RANKS[r], aria: `Say ${claim(picked.size, r)}`, move: put(r), small: true })) : [] };
    }
    return { ...base, say: `${names[v.put.seat]} says ${claim(v.put.count, v.rank)}`, buttons: [
      ...(picked.size ? [{ label: `Say ${claim(picked.size, v.rank)}`, move: put(v.rank) }] : []),
      { label: 'Believe', move: { t: 'believe' } }, { label: 'Don’t believe', move: { t: 'doubt' } },
    ] };
  },
  result(v, me, names) {
    const name = who(v.result.winner, me, names);
    return { title: v.phase === 'over' ? `${name} won the match` : `${name} won the round`, text: `${name} got rid of every card. First to ${v.rules.target} wins the match.` };
  },
};

// ---------- Russian Bluff, seven-card style ----------
const sevenCards = {
  pause: v => v.last.hit ? 3600 : 2600,
  tag: (v, i) => v.hands[i].length || (-v.score[i] >= v.rules.aces ? 'out' : 0),
  draw(v, me, at, names) {
    const mine = [...v.hands[me]].sort(bySuit(r => r)), open = v.open ?? 0, closed = v.stack.length - open, picking = v.phase === 'pick' && !open;
    const tall = table.isPortrait(), [x, , z] = table.trumpSpot(), size = big(), gap = Math.min(.72 * size, (tall ? 4.4 : 7) / 7);
    return {
      mine,
      zones: [
        ...v.seven.map((here, i) => ({ id: 'seven' + i, cards: here ? [null] : [], // seven separate zones, so each card can be tapped
          pose: () => picking ? table.stack((i - 3) * gap, .5, i, size) : table.stack(tall ? -1.7 : -2.9, z, i) })),
        ...(v.phase === 'handover' || v.phase === 'over' ? [{ id: 'drawn', cards: [v.last.card], from: () => 'seven' + v.last.at, pose: () => table.faceUp(0, .5, 3, 4, size * 1.35) }] : []),
        { id: 'stack', cards: v.stack, from: () => zoneOf(v.last?.seat, me),
          pose: i => i < closed ? table.heap(0, picking || v.phase === 'handover' ? -1.35 : -.5, i, size) : table.row((i - closed) * 1.2, open * 1.2, .5, size * 1.15) },
        ...hands(v, me, at, mine), deck(0, 0, 0),
      ],
      score: scores(`Aces drawn, out at ${v.rules.aces}`, v, me, names, n => Math.abs(n)), coins: { [v.suit]: [x, .04, z] },
    };
  },
  flash(v, prev, names, me) {
    const l = v.last;
    if (!l?.cards || !prev) return null;
    const loser = l.honest ? l.seat : l.from;
    return {
      view: { ...prev, stack: [...Array(l.size - l.cards.length).fill(null), ...l.cards], open: l.cards.length }, ms: 2400,
      say: `${who(l.seat, me, names)} called ${l.from === me ? 'your' : `${names[l.from]}’s`} bluff. ${l.honest ? 'It was true' : 'It was a lie'}, so ${whom(loser, me, names)} must draw`,
    };
  },
  options(v, me, names, picked) {
    const l = v.last, claims = n => `${COUNT[n]} ${SUITS[v.suit].slice(0, n === 1 ? -1 : undefined)}`;
    if (v.phase === 'handover') return { say: `${who(l.seat, me, names)} drew ${l.hit ? `the Ace and ${l.seat === me ? 'lose' : 'loses'} a point${l.out ? '. Out of the match' : ''}` : `${rankOf(l.card) === 8 ? 'an' : 'a'} ${RANKS[rankOf(l.card)]}. Safe`}` };
    if (v.phase === 'pick') {
      const why = l.safe ? `${who(l.from, me, names)} got rid of every card. ` : '', left = `1 in ${v.seven.filter(Boolean).length}`;
      if (v.turn !== me) return { say: `${why}${names[v.turn]} must draw. The Ace is ${left}` };
      const pick = v.seven.flatMap((here, at) => here ? [{ t: 'pick', at }] : []);
      return { say: `${why}Pick a card. The Ace is ${left}`, taps: Object.fromEntries(pick.map(m => ['seven' + m.at, m])), buttons: pick.map(m => ({ label: `Draw card ${m.at + 1}`, move: m, quiet: true })) };
    }
    if (v.turn !== me) {
      return { say: v.put ? `${who(v.put.seat, me, names)} ${v.put.seat === me ? 'say' : 'says'} ${claims(v.put.count)}` : `${names[v.turn]} ${l?.t === 'accept' ? 'accepted and ' : ''}plays next` };
    }
    if (v.put) {
      return { say: `${names[v.put.seat]} says ${claims(v.put.count)}${v.hands[v.put.seat].length ? '' : ', and has no cards left'}`, buttons: [{ label: 'Accept', move: { t: 'accept' } }, { label: 'Call the bluff', move: { t: 'doubt' } }] };
    }
    return { cards: v.hands[me], toggle: v.rules.most, say: picked.size ? 'True or not, you decide' : `Main symbol: ${SUITS[v.suit]}. Pick up to ${COUNT[v.rules.most]} cards`,
      buttons: picked.size ? [{ label: `Say ${claims(picked.size)}`, move: { t: 'put', cards: [...picked] } }] : [] };
  },
  result(v, me, names) {
    if (v.phase === 'over') return { title: `${who(v.result.winner, me, names)} won the match`, text: v.players > 2 ? 'Everyone else drew too many Aces.' : `${who(v.last.seat, me, names)} drew the Ace.` };
    return -v.score[me] >= v.rules.aces ? { title: 'You’re out', text: 'You drew the Ace once too often.', watch: true } : null;
  },
};

// ---------- Evil 7 ----------
const evilSeven = {
  tag: held,
  draw(v, me, at, names) {
    const mine = [...v.hands[me]].sort(bySuit(r => r)), giver = v.last?.t === 'give' ? zoneOf(v.last.seat, me) : 'stock';
    return {
      mine,
      zones: [
        { id: 'pile', cards: v.pile, from: () => zoneOf(v.last?.seat, me), pose: i => table.faceUp(.8, -.35, i, v.pile[i], big()) },
        ...hands(v, me, at, mine, giver), deck(v.stock, -.8, -.35, big()),
      ],
      score: scores(`Penalty points, ends at ${v.rules.target}`, v, me, names),
      coins: rankOf(v.pile.at(-1)) === 11 ? { [v.suit]: [.8, .04, -1.55] } : {}, // the suit a Jack called for
    };
  },
  options(v, me, names, picked) {
    const legal = evil7.moves(v, me), l = v.last;
    if (!legal.length) {
      const name = l && who(l.seat, me, names);
      return { say: l?.t === 'draw' ? `${name} drew ${l.count === 1 ? 'a card' : `${l.count} cards`}`
        : l?.t === 'give' ? `${name} gave ${whom(l.to, me, names)} a card`
        : Number.isInteger(l?.suit) ? `${name} called ${SUITS[l.suit]}` : `${names[v.turn]}’s turn` };
    }
    if (v.phase === 'give') return { say: 'Who takes a card from your hand?', buttons: legal.map(m => ({ label: names[m.to], move: m })) };
    const cards = [...new Set(legal.filter(m => m.t === 'play').map(m => m.card))], end = legal.at(-1);
    const play = card => rankOf(card) === 11 ? null : { t: 'play', card }; // a Jack needs a suit first
    const jack = [...picked].find(c => rankOf(c) === 11);
    if (jack !== undefined) {
      return { say: 'Call a suit', cards, play,
        buttons: [0, 1, 2, 3].map(suit => ({ label: SIGNS[suit], aria: SUITS[suit], move: { t: 'play', card: jack, suit }, small: true })) };
    }
    return {
      say: v.owe ? (cards.length ? `Play a 7 or draw ${v.owe}` : `Draw ${v.owe} cards`) : v.again ? 'Cover your 8 or draw a card'
        : v.drew ? 'Play a card or pass' : cards.length ? 'Your turn' : 'Nothing fits. Draw a card',
      cards, play, taps: end.t === 'draw' ? { stock: end } : {},
      buttons: [{ label: end.t === 'pass' ? 'Pass' : v.owe ? `Draw ${v.owe}` : 'Draw a card', move: end, quiet: end.t === 'draw' && cards.length > 0 }],
    };
  },
  result(v, me, names) {
    const best = v.score.indexOf(Math.min(...v.score)), name = who(v.result.winner, me, names);
    return {
      title: v.phase === 'over' ? `${who(best, me, names)} won the match` : `${name} went out`,
      text: `${v.result.doubled ? `${name} finished on a Jack, so penalties count double. ` : ''}You took ${v.result.lost[me]} penalty points. Lowest total wins when someone reaches ${v.rules.target}.`,
    };
  },
};

// ---------- Texas Hold'em ----------
const money = n => n.toLocaleString('en');
const list = words => words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
const poker = {
  pause: v => v.phase === 'run' ? 1500 : v.result.shown ? 4500 : 2200,
  tag: (v, i) => v.place[i] ? 'out' : v.folded[i] ? 'folded' : v.stacks[i] ? money(v.stacks[i]) : 'all in',
  draw(v, me, at, names) {
    const tall = table.isPortrait(), open = v.open || v.result?.shown, size = tall ? 1.35 : 1.4, total = v.put.reduce((a, b) => a + b, 0);
    // Chips sit beside each player's cards on the side nearer you; bets and shown cards go in front, clear of the shared cards.
    const side = i => Math.sign(Math.sin(at(i) * Math.PI * 2 + 1e-9)), rear = i => Math.cos(at(i) * Math.PI * 2) < -.3;
    // A tall screen is too narrow for that, so there the shared cards get a band of their own and only your chips are piled up.
    const stack = i => i === me ? (tall ? [1.5, 2.35] : [1.95, 2.4]) : table.toward(at(i), .8, tall ? 0 : side(i) * -1.15), pot = tall ? [0, -.5] : [0, .6];
    const front = i => i === me ? (tall ? [.75, 1.75] : [1.85, 1.5]) : tall && !rear(i) ? [side(i) * 1.55, 1.5]
      : table.toward(at(i), .62, side(i) * (!rear(i) ? -.65 : tall && Math.abs(Math.sin(at(i) * Math.PI * 2)) < .8 ? -.35 : .4));
    const band = z => tall && z > -.5 && z < 1.35 ? (z < .4 ? -.5 : 1.35) : z; // names stay out of it
    const winner = v.result ? v.result.won.indexOf(Math.max(...v.result.won)) : -1, mine = [...v.hands[me]].sort((a, b) => holdem.evaluate([b]) - holdem.evaluate([a]));
    return {
      mine, stagger: v.board.length || v.last ? undefined : .12,
      zones: [
        { id: 'board', cards: v.board, pose: i => table.row(i * 1.66, 7.64, tall ? .42 : -.6, size) },
        ...hands(v, me, at, mine).map((z, i) => i === me || !open ? z : { ...z, pose: k => {
          const [x, z] = front(i);
          return table.faceUp(x + (k - .5) * .5, z, k + 1, k * 9 + i, 1.1);
        } }),
        { id: 'muck', cards: v.muck, from: () => zoneOf(v.last?.seat, me), pose: i => table.stack(tall ? .5 : 1.2, tall ? -1.25 : .6, i) },
        deck(v.stock, tall ? -.5 : -1.2, tall ? -1.25 : .6),
      ],
      score: { title: 'Chips', rows: [['Pot', money(v.result ? v.result.won.reduce((a, b) => a + b, 0) : total)], ['You have', money(v.stacks[me])], ['Blinds', `${money(v.blind / 2)} and ${money(v.blind)}`]] },
      chips: [
        { id: 'pot', at: pot, n: total - v.bets.reduce((a, b) => a + b, 0) },
        ...v.bets.map((n, i) => ({ id: 'bet' + i, at: front(i), n, from: stack(i) })),
        ...v.stacks.map((n, i) => ({ id: 'stack' + i, at: stack(i), n: tall && i !== me ? 0 : n })),
      ],
      sweep: winner < 0 ? pot : stack(winner),
      coins: { 4: (([x, z]) => [x, .03, z])(v.dealer === me ? (tall ? [.8, 2.35] : [1.9, 3]) : tall ? [front(v.dealer)[0] + (front(v.dealer)[0] > .1 ? -.5 : .5), front(v.dealer)[1]] : table.toward(at(v.dealer), .7, side(v.dealer) * -.55)) },
      spots: Object.fromEntries(v.stacks.map((_, i) => { const [x, z] = table.toward(at(i), .87); return [i, [x, .1, band(z)]]; })), // names on the card backs
      scoreAt: [-.35, 1.95],
    };
  },
  options(v, me, names) {
    const l = v.last, name = l && who(l.seat, me, names);
    if (v.result) {
      const { won, value, shown } = v.result, paid = won.map((n, i) => [n, i]).filter(([n]) => n).sort((a, b) => b[0] - a[0]);
      return { say: list(paid.map(([n, i]) => `${i === me ? 'You win' : `${names[i]} wins`} ${money(n)}`)) + (shown && paid.length ? ` with ${holdem.nameOf(value[paid[0][1]])}` : '') };
    }
    if (v.phase === 'run') return { say: 'All in. Cards on the table' };
    if (v.turn !== me) {
      const did = l && { fold: 'folded', check: 'checked', call: 'called', bet: `bet ${money(l.to)}`, raise: `raised to ${money(l.to)}` }[l.t];
      return { say: did && l.seat !== me ? `${name} ${l.allIn ? 'is all in' : did}` : `${names[v.turn]}’s turn` };
    }
    const t = holdem.terms(v, me), all = v.stacks[me] <= t.owed, verb = v.bet ? 'Raise to' : 'Bet';
    return {
      say: `${l && l.seat !== me && l.t !== 'fold' && t.owed ? `${t.owed ? money(t.owed) : ''} to call.` : 'Your turn.'} You have ${holdem.nameOf(holdem.evaluate([...v.hands[me], ...v.board]))}`,
      buttons: [
        ...(t.owed ? [{ label: 'Fold', move: { t: 'fold' } }] : []),
        t.owed ? { label: all ? `All in ${money(t.owed)}` : `Call ${money(t.owed)}`, move: { t: 'call' } } : { label: 'Check', move: { t: 'check' } },
      ],
      slider: t.canRaise && { min: t.min, max: t.max, step: v.blind / 2, name: 'Amount', label: n => n === t.max ? `All in ${money(n)}` : `${verb} ${money(n)}`, move: to => ({ t: 'raise', to }) },
    };
  },
  result(v, me, names) {
    if (v.phase === 'over') {
      const winner = v.turn;
      return { title: `${who(winner, me, names)} won the match`, text: `${winner === me ? 'You have' : `${names[winner]} has`} every chip after ${v.round} hands.` };
    }
    return v.place[me] ? { title: 'You’re out of chips', text: `You finished number ${v.place[me]} of ${v.players}.`, watch: true } : null;
  },
};

// ---------- Go ----------
const goGame = {
  board: true,
  tag: (v, i) => go.colorOf(v, i) === 1 ? 'black' : 'white',
  draw(v, me, at, names) {
    const caught = [v.caught[me], v.caught[1 - me]], mine = go.colorOf(v, me), [x, z] = bowlSpot(false);
    return {
      mine: v.cells.map((_, i) => i), zones: [],
      score: { title: 'Stones captured', rows: [['You', caught[0]], [names[1 - me], caught[1]], ['White’s bonus', v.komi]] }, scoreAt: [-1.35, 3.4],
      board: { size: v.rules.size, cells: v.cells, last: v.at, owners: v.phase === 'play' ? null : v.owners, dead: v.dead, caught, mine },
      spots: { [1 - me]: table.isPortrait() ? [x + 1.5, .1, z - .75] : [x, .1, z - .95] },
    };
  },
  options(v, me, names, picked) {
    const other = names[1 - me], n = v.rules.size, label = i => `${'ABCDEFGHJKLMNOPQRST'[i % n]}${n - (i / n | 0)}`, menu = resign;
    const passed = v.last?.t === 'pass' && v.last.seat !== me ? `${other} passed. ` : '';
    if (v.phase === 'play') {
      if (v.turn !== me) return { say: `${other} is thinking` };
      const spot = [...picked][0];
      return {
        say: passed + 'Your turn', cards: go.points(v, me), play: at => ({ t: 'place', at }), stone: go.colorOf(v, me), label: i => `Place on ${label(i)}`, menu,
        buttons: [...(spot === undefined ? [] : [{ label: 'Place stone', move: { t: 'place', at: spot } }]), { label: 'Pass', move: { t: 'pass' } }],
      };
    }
    const black = v.lead > 0, ahead = `${who(black ? v.black : 1 - v.black, me, names)} ${(black ? v.black : 1 - v.black) === me ? 'lead' : 'leads'} by ${Math.abs(v.lead)}`;
    if (v.turn !== me) return { say: `${ahead}. Waiting for ${other} to agree` };
    return {
      say: `${ahead}. Tap any stones that are dead`, cards: v.cells.flatMap((c, i) => c ? [i] : []), play: at => ({ t: 'mark', at }), stone: 0, menu,
      label: i => `${v.dead.includes(i) ? 'Mark alive' : 'Mark dead'}: ${label(i)}`,
      buttons: [{ label: 'Agree', move: { t: 'agree' } }, { label: 'Keep playing', move: { t: 'resume' } }],
    };
  },
  result(v, me, names) {
    const { winner, why, by } = v.result;
    return { title: `${who(winner, me, names)} won`, text: why === 'resign' ? `${who(1 - winner, me, names)} resigned.` : `By ${by} points, including ${v.komi} for white going second.` };
  },
};

// ---------- Othello ----------
const resign = [{ label: 'Resign', move: { t: 'resign' } }];
const othelloGame = {
  board: true,
  tag: (v, i) => othello.colorOf(v, i) === 1 ? 'black' : 'white',
  draw: (v, me, at, names) => ({
    mine: v.cells.map((_, i) => i), zones: [], board: { size: othello.SIZE, cells: v.cells, last: v.at },
    score: { title: 'Discs', rows: [['You', othello.count(v.cells, othello.colorOf(v, me))], [names[1 - me], othello.count(v.cells, othello.colorOf(v, 1 - me))]] },
    spots: { [1 - me]: table.isPortrait() ? [0, .1, -3.1] : [-3.05, .1, -1.5] },
  }),
  options(v, me, names, picked) {
    const other = names[1 - me], spot = [...picked][0];
    if (v.turn !== me) return { say: v.skipped ? `You can’t move. ${other} goes again` : `${other} is thinking` };
    const color = othello.colorOf(v, me);
    return {
      say: `${v.skipped ? `${other} can’t move. Go again` : 'Your turn'}. You’re ${color === 1 ? 'black' : 'white'}`, cards: othello.places(v.cells, color), play: at => ({ t: 'place', at }), stone: color,
      label: i => `Place on ${'abcdefgh'[i % 8]}${(i >> 3) + 1}`, menu: resign, buttons: spot === undefined ? [] : [{ label: 'Place disc', move: { t: 'place', at: spot } }],
    };
  },
  result(v, me, names) {
    const { winner, why } = v.result, discs = seat => othello.count(v.cells, othello.colorOf(v, seat));
    if (winner === null) return { title: 'It’s a draw', text: 'You both have 32 discs.' };
    return { title: `${who(winner, me, names)} won`, text: why === 'resign' ? `${who(1 - winner, me, names)} resigned.` : `${discs(winner)} discs to ${discs(1 - winner)}.` };
  },
};

// ---------- Tic-tac-toe ----------
const belowPad = players => [0, 2.75 + .13 * (players > 3 ? Math.ceil(players / 2) : players)]; // where the score card goes
const ticTacToe = {
  board: true,
  think: 150,
  pause: () => 2200,
  draw: (v, me, at, names) => ({
    mine: v.cells.map((_, i) => i), zones: [], spots: null, scoreAt: belowPad(v.players),
    board: { size: v.rules.size, cells: v.cells, last: v.at, line: v.line, round: v.round, players: v.players },
    score: { title: `${v.rules.rounds > 1 ? `Round ${v.round} of ${v.rules.rounds}. ` : ''}${v.need} in a row wins`, rows: v.score.map((n, i) => [who(i, me, names), n, i]), turn: v.turn },
  }),
  options(v, me, names, picked) {
    if (v.turn < 0) { const w = v.result.winner; return { say: w === null ? 'Every row is blocked. A draw' : `${who(w, me, names)} ${w === me ? 'win' : 'wins'} this round` }; }
    if (v.turn !== me) return { say: `${names[v.turn]} is thinking` };
    const { size } = v.rules, spot = [...picked][0], now = size < 7; // on big boards a tap shows your mark first
    return {
      say: `Your turn. Draw a ${MARKS[me]}`, cards: v.cells.flatMap((c, i) => c ? [] : [i]), play: i => ({ t: 'place', at: i }), stone: me + 1, now,
      label: i => `Draw in row ${(i / size | 0) + 1}, column ${i % size + 1}`, buttons: now || spot === undefined ? [] : [{ label: 'Draw here', move: { t: 'place', at: spot } }],
    };
  },
  result(v, me, names) {
    if (v.phase !== 'over') return null;
    const { winner, match } = v.result, one = v.rules.rounds === 1, all = v.score.map((n, i) => [n, i]).sort((a, b) => b[0] - a[0]).map(([n, i]) => `${who(i, me, names)} ${n}`);
    return { title: match === null ? 'It’s a draw' : `${who(match, me, names)} won${one ? '' : ' the match'}`, text: !one ? `Rounds won: ${all.join(', ')}.` : winner === null ? 'Every row is blocked.' : `${v.need} in a row.` };
  },
};

// ---------- Chess ----------
const MEN = ['', '♟', '♞', '♝', '♜', '♛'].map(s => s + '\uFE0E'), WORTH = [0, 1, 3, 3, 5, 9];
const chessGame = {
  board: 'pieces',
  think: 500,
  tag: (v, i) => chess.sideOf(v, i) > 0 ? 'white' : 'black',
  draw(v, me, at, names) {
    const { board, last, check, lost } = v, took = seat => [...lost[1 - seat]].sort((a, b) => b - a), lead = took(me).concat(took(1 - me).map(p => -p)).reduce((n, p) => n + Math.sign(p) * WORTH[Math.abs(p)], 0);
    const row = (seat, ahead) => `${took(seat).map(p => MEN[p]).join('')}${ahead > 0 ? ` +${ahead}` : ''}` || 'nothing';
    return {
      mine: board.cells.map((_, i) => i), zones: [],
      board: { cells: board.cells, last: last?.to === undefined ? null : [last.from, last.to], check: check ? board.cells.indexOf(board.side * 6) : -1, mine: chess.sideOf(v, me), flip: chess.sideOf(v, me) < 0 },
      score: { title: 'Captured', rows: [['You', row(me, lead)], [names[1 - me], row(1 - me, -lead)]] }, scoreAt: [0, 3.35],
      spots: { [1 - me]: table.isPortrait() ? [0, .1, -2.95] : [-3.05, .1, -1.5] },
    };
  },
  options(v, me, names, picked) {
    const other = names[1 - me], l = v.last, { cells } = v.board, did = l?.seat === 1 - me && l.to !== undefined
      ? l.castled ? `${other} castled. ` : `${other}: ${chess.NAMES[l.piece]} ${l.taken ? `takes ${chess.NAMES[l.taken]} on` : 'to'} ${chess.squareName(l.to)}. ` : '';
    if (v.turn !== me) return { say: `${v.check ? 'Check! ' : ''}${other} is thinking` };
    const legal = chess.movesFrom(v.board), from = [...picked][0], mine = legal.filter(m => m.from === from), small = mine.filter(m => m.promo && m.promo < 5), one = small.length < 4;
    return {
      say: small.length ? 'Tap the square for a queen, or:' : `${did}${v.check ? 'You’re in check' : 'Your turn'}`, menu: resign, stone: 0,
      cards: [...new Set([...legal.map(m => m.from), ...mine.map(m => m.to)])],
      play: at => { const m = mine.find(m => m.to === at); return m ? { ...m } : null; }, // a queen comes first in the list
      label: i => mine.some(m => m.to === i) ? `${cells[i] ? `Take the ${chess.NAMES[Math.abs(cells[i])]} on` : 'Move to'} ${chess.squareName(i)}` : `Pick the ${chess.NAMES[Math.abs(cells[i])]} on ${chess.squareName(i)}`,
      buttons: small.map(m => ({ label: `${chess.NAMES[m.promo][0].toUpperCase()}${chess.NAMES[m.promo].slice(1)}${one ? '' : ` on ${chess.squareName(m.to)}`}`, move: m })),
    };
  },
  result(v, me, names) {
    const { winner, why } = v.result, loser = who(1 - winner, me, names);
    if (winner === null) return { title: 'It’s a draw', text: { stalemate: `${who(1 - v.turn, me, names)} can’t move, and it isn’t check. That’s stalemate.`, again: 'The same position came up three times.', quiet: 'Fifty moves each without a capture or a pawn move.', few: 'Neither side has enough pieces left to win.' }[why] };
    return { title: `${who(winner, me, names)} won`, text: why === 'resign' ? `${loser} resigned.` : `Checkmate after ${Math.ceil(v.last.n / 2)} moves.` };
  },
};

// ---------- Backgammon ----------
const spot = p => p === 25 ? 'the bar' : `point ${p}`, plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const backgammonGame = {
  board: true,
  think: 550,
  pause: () => 1700,
  tag: (v, i) => `${i ? 'black' : 'white'}, ${backgammon.pips(v.men[i])} steps`,
  draw(v, me, at, names) {
    const [mine, theirs] = backgammon.boardOf(v, me), { cube, dice, unused } = v, left = [...unused], goal = v.rules.target;
    const all = dice ? backgammon.fan(dice) : [], used = all.map(n => { const i = left.indexOf(n); if (i >= 0) left.splice(i, 1); return i < 0; });
    const moved = v.mover === me ? [] : (v.trail ?? []).map(([, to]) => to).filter((to, i) => to > 0 && !v.trail.slice(i + 1).some(([from]) => from === to));
    return {
      mine: [...mine.keys()], zones: [],
      board: {
        men: [mine, theirs], white: me === 0, dice: dice && { all, used, mine: v.mover === me, id: v.rolls }, marks: [...new Set(moved)].map(p => 25 - p),
        cube: v.rules.cube === 'on' && goal > 1 && { value: v.phase === 'answer' ? cube.value * 2 : cube.value, at: cube.owner === null ? 0 : cube.owner === me ? 1 : -1 },
      },
      score: { title: goal > 1 ? `First to ${goal}` : 'Steps to go', rows: [me, 1 - me].map(i => [i === me ? 'You' : names[i], goal > 1 ? v.score[i] : backgammon.pips(v.men[i])]) }, scoreAt: [0, 3.35],
      spots: { [1 - me]: table.isPortrait() ? [0, .1, -2.85] : [-3.25, .1, -1.5] },
    };
  },
  options(v, me, names, picked) {
    const other = names[1 - me], l = v.last, rolled = v.dice && (v.dice[0] === v.dice[1] ? `double ${v.dice[0]}` : v.dice.join(' and ')), stake = v.cube.value, n = plural(stake, 'point');
    if (v.phase === 'stuck') return { say: `${v.mover === me ? 'You' : other} rolled ${rolled}, but can’t move` };
    if (v.turn !== me) return { say: v.phase === 'answer' ? `${other} is thinking about your offer` : v.phase === 'roll' ? `${other}’s turn` : `${other} rolled ${rolled}` };
    if (v.phase === 'answer') return { say: `${other} wants to double. Play on for ${stake * 2} points?`, menu: resign, buttons: [{ label: 'Take it', move: { t: 'take' } }, { label: `Give up ${n}`, move: { t: 'drop' } }] };
    if (v.phase === 'roll') {
      const did = l.t === 'take' ? `${other} takes it. ` : l.t === 'stuck' && l.seat !== me ? `${other} couldn’t move. ` : '';
      return { say: `${did}Your turn`, menu: resign, stone: 0, cards: ['roll'], play: () => ({ t: 'roll' }), buttons: [{ label: 'Roll the dice', move: { t: 'roll' } }, ...(backgammon.mayDouble(v, me) ? [{ label: `Double to ${stake * 2}`, move: { t: 'double' } }] : [])] };
    }
    const ways = backgammon.routes(backgammon.boardOf(v, me), v.unused), from = [...picked][0], to = Object.keys(ways[from] ?? {}).map(Number), from0 = Object.keys(ways).map(Number), began = v.unused.length < backgammon.fan(v.dice).length;
    return {
      say: !from0.length ? 'Done, or play it differently?' : l.t === 'start' ? `You start, with ${rolled}` : v.men[me][25] ? `You rolled ${rolled}. Come in from the bar` : `You rolled ${rolled}`, menu: resign, stone: 0, to,
      cards: [...new Set([...from0, ...to])],
      play: at => to.includes(at) ? { t: 'move', from, to: at } : null,
      label: p => to.includes(p) ? p ? `Move to ${spot(p)}` : 'Take it off the board' : p === from ? 'Put it back' : `Pick a checker on ${spot(p)}`,
      buttons: [...(from0.length ? [] : [{ label: 'Done', move: { t: 'done' } }]), ...(began ? [{ label: 'Undo', move: { t: 'undo' } }] : [])],
    };
  },
  result(v, me, names) {
    const { winner, why, times, points } = v.result, over = v.phase === 'over', [w, l] = [winner, 1 - winner].map(i => who(i, me, names)), had = l === 'You' ? 'You hadn’t' : `${l} hadn’t`;
    if (why === 'resign') return { title: `${w} won`, text: `${l} resigned.` };
    const how = why === 'drop' ? `${l} turned down the double.` : times === 1 ? `${w} took the last checker off first.` : times === 2 ? `A gammon counts double: ${had} taken any checker off.` : `A backgammon counts three times: ${had} taken any checker off, and still had one far behind.`;
    return { title: over && v.rules.target > 1 ? `${w} won the match` : `${w} won`, text: v.rules.target === 1 ? how : `${how} ${w} got ${plural(points, 'point')}. ${over ? 'Final score' : 'The score'}: ${v.score[me]} to ${v.score[1 - me]}.${!over && v.crawford === 'now' ? ' Nobody may double in the next game, because someone needs only one more point.' : ''}` };
  },
};

// ---------- Spy ----------
const spyGame = {
  think: 15000, // someone who dropped out has this long to come back before their vote is left blank
  pause: v => v.ends - Date.now(),
  tag: (v, i) => v.result ? (v.result.spies.includes(i) ? 'spy' : '') : v.phase === 'vote' && v.voted[i] ? 'voted' : '',
  draw: (v, me, at, names) => ({
    mine: [], clock: v.phase === 'talk' ? [0, .05, -.6] : null,
    zones: names.map((_, i) => ({ id: 'hand' + i, cards: [null], pose: () => i === me ? table.stack(0, table.isPortrait() ? 4 : 3.4, 0, big()) : table.held(at(i), 0, 1) })),
  }),
  options(v, me, names) { // what you see before you open your paper must not show whether you're a spy
    const { spies } = v.rules, left = names.filter((_, i) => !v.voted[i]);
    if (v.phase === 'talk') {
      return {
        say: 'Who doesn’t know the word?', buttons: me ? [] : [{ label: 'Vote now', move: { t: 'next' } }],
        paper: { label: 'See your word', ...(v.spy
          ? { title: 'You’re a spy', text: `${spies === 1 ? 'Everyone else knows' : `There are ${spies} spies. Everyone else knows`} a secret word. Blend in, listen, and work out what it is.` }
          : { title: v.word, text: `${spies === 1 ? 'One of you is a spy and doesn’t' : `${spies} of you are spies and don’t`} know this word. Show that you know it, but don’t give it away.` }) },
      };
    }
    if (v.voted[me]) return { say: `Waiting for ${left.length > 3 ? `${left.length} players` : list(left)} to vote` };
    return { say: 'Time to vote', paper: {
      label: 'Vote', title: spies === 1 ? 'Who is the spy?' : 'Who are the spies?', text: spies === 1 ? 'Pick one player.' : `Pick up to ${spies} players.`,
      suspects: names.map((name, seat) => ({ name, seat })).filter(x => x.seat !== me), most: spies, guess: v.spy,
    } };
  },
  result(v, me, names) {
    const { winner, found, spies, guesses, tally } = v.result, one = spies.length === 1, votes = tally.map((n, i) => [n, i]).filter(([n]) => n).sort((a, b) => b[0] - a[0]);
    return {
      title: winner === 'players' ? 'The players win' : one ? 'The spy wins' : 'The spies win',
      text: [
        `The word was “${v.word}”. The ${one ? 'spy was' : 'spies were'} ${list(spies.map(i => whom(i, me, names)))}.`,
        `The vote ${found ? 'found' : 'didn’t find'} ${one ? 'the spy' : found ? 'every spy' : 'all of them'}.`,
        ...(guesses.length ? [`${list(guesses.map(([i, word]) => `${who(i, me, names)} guessed “${word}”`))}.`] : []),
        ...(votes.length ? [`Votes: ${votes.map(([n, i]) => `${whom(i, me, names)} ${n}`).join(', ')}.`] : []),
      ].join(' '),
    };
  },
};

// ---------- Dots and Boxes ----------
const dotsAndBoxes = {
  board: true,
  think: 150,
  draw: (v, me, at, names) => ({
    mine: v.lines.map((_, i) => i), zones: [], spots: null, scoreAt: belowPad(v.players),
    board: { size: v.rules.size, cells: v.boxes, lines: v.lines, last: v.at, line: null, round: v.round, players: v.players, pace: v.again ? 2 : 1.5 },
    score: { title: `${v.boxes.filter(b => !b).length} of ${v.boxes.length} boxes left`, rows: v.score.map((n, i) => [who(i, me, names), n, i]), turn: v.turn },
  }),
  options(v, me, names, picked) {
    const closed = v.again === 1 ? 'a box' : `${COUNT[v.again]} boxes`, { size } = v.rules, spot = [...picked][0], now = size < 6; // on big pages a tap shows your line first
    if (v.turn !== me) return { say: v.again ? `${names[v.turn]} closed ${closed} and goes on` : `${names[v.turn]} is thinking` };
    return {
      say: v.again ? `You closed ${closed}. Draw again` : 'Your turn. Draw a line', cards: v.lines.flatMap((c, i) => c ? [] : [i]), play: i => ({ t: 'place', at: i }), stone: me + 1, now,
      label(i) {
        const [[x, y], [, down]] = dots.ends(size, i), flat = down === y, last = (flat ? y : x) === size, done = dots.closes(size, v.lines, i).length;
        return `Draw the ${flat ? last ? 'bottom' : 'top' : last ? 'right side' : 'left side'} of row ${y + !(flat && last)}, column ${x + !(!flat && last)}${done ? `, closes ${done === 1 ? 'a box' : 'two boxes'}` : ''}`;
      },
      buttons: now || spot === undefined ? [] : [{ label: 'Draw this line', move: { t: 'place', at: spot } }],
    };
  },
  result(v, me, names) {
    const { winners } = v.result, all = v.score.map((n, i) => [n, i]).sort((a, b) => b[0] - a[0]).map(([n, i]) => `${who(i, me, names)} ${n}`);
    return { title: winners.length > 1 ? 'It’s a draw' : `${who(winners[0], me, names)} won`, text: `${winners.length > 1 ? `${winners.length} players share the first place. ` : ''}Boxes: ${all.join(', ')}.` };
  },
};

// ---------- Draw and Guess ----------
const sketchGame = {
  board: true,
  pause: s => due(s) - Date.now(),
  draw: (v, me) => ({ mine: [], zones: [], spots: null, board: v.ops && { ops: v.ops, round: v.round, mine: v.phase === 'draw' && v.drawer === me } }),
  options: () => ({ say: '' }),
  studio(v, me, names) {
    const mine = v.drawer === me, artist = names[v.drawer], got = v.got.includes(me), last = v.said.findLast(x => x.seat === me);
    return {
      task: v.phase === 'pick' ? mine ? 'Choose a word to draw' : `${artist} is choosing a word`
        : v.phase === 'show' ? `It was “${v.word}”` : v.phase === 'over' ? '' : mine ? `Draw “${v.word}”` : got ? `You got it: ${v.word}` : null,
      letters: v.phase === 'draw' && !mine && !got ? v.hint : null, clock: v.phase === 'pick' || v.phase === 'draw',
      words: v.words, draws: mine && v.phase === 'draw', guesses: !mine && !got && v.phase === 'draw',
      tip: !last?.text ? 'Type your guess' : last.is === 'near' ? `${last.text}: so close!` : `Not ${last.text}`,
      page: `Drawing ${Math.min(v.page + 1, v.rules.rounds * v.players)} of ${v.rules.rounds * v.players}`,
      folk: names.map((name, i) => ({ name: who(i, me, names), score: v.score[i], gain: v.phase === 'show' ? v.gained[i] : 0, draws: i === v.drawer, got: v.got.includes(i), away: !v.here[i] })),
      talk: v.said.map(x => {
        const name = who(x.seat, me, names), be = x.seat === me ? 'are' : 'is';
        return { id: x.id, is: x.is, text: x.is === 'right' ? `${name} got it: ${x.points} points` : x.is === 'near' ? `${x.text ? `${name}: ${x.text}. ` : ''}${x.text ? 'So close!' : `${name} ${be} very close`}` : `${name}: ${x.text}` };
      }),
    };
  },
  result(v, me, names) {
    const { winners } = v.result, all = v.score.map((n, i) => [n, i]).sort((a, b) => b[0] - a[0]).map(([n, i]) => `${who(i, me, names)} ${n}`);
    return { title: winners.length > 1 ? 'It’s a draw' : `${who(winners[0], me, names)} won`, text: `Points: ${all.join(', ')}.` };
  },
};

export const scenes = { sketch: sketchGame, dots: dotsAndBoxes, backgammon: backgammonGame, chess: chessGame, spy: spyGame, ticTacToe, othello: othelloGame, trick, ginRummy, russianBluff, sevenCards, evilSeven, poker, go: goGame };

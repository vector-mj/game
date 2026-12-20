// How each game sits on the table: where its cards go, what you can do now, and what to say about it.
//   draw(v, me, at, names)          -> { mine, zones, pad, coins?, crown? }
//   flash(v, prev, names, me)       -> { view, say?, ms } shown briefly before the new view, or null
//   options(v, me, names, picked)   -> { say, cards?, play?(card), toggle?, taps?, buttons?, coins? }
//   result(v, me, names)            -> { title, text }
import * as table from './table.js';
import * as tricks from './games/tricks.js';
import * as gin from './games/gin.js';
import * as bluff from './games/bluff.js';
import * as evil7 from './games/evil7.js';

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
const scores = (v, me, names) => names.map((n, s) => [s === me ? 'You' : n, v.score[s]]);

// ---------- Court Piece and the no-trump games ----------
const trick = {
  draw(v, me, at) {
    const mine = [...v.hands[me]].sort(bySuit(tricks.POWER[v.game])), us = me % 2;
    return {
      mine,
      zones: [
        { id: 'trick', cards: v.trick.map(t => t.card), from: i => 'hand' + v.trick[i].seat,
          pose: i => table.thrown(at(v.trick[i].seat), i, v.trick[i].card) },
        ...hands(v, me, at, mine),
        ...v.piles.map((p, team) => ({ id: 'pile' + team, cards: p, pose: i => table.won(team === us, i) })),
        deck(v.stock, 0, -.5),
      ],
      pad: [['Us', v.score[us]], ['Them', v.score[1 - us]], ['Tricks', `${v.taken[us]}–${v.taken[1 - us]}`]],
      coins: v.trump === null ? {} : { [v.trump]: table.trumpSpot() },
      crown: v.caller,
    };
  },
  flash(v) { // let everyone see the fourth card land
    if (!v.last || v.trick.length) return null;
    const gone = v.last.trick.map(t => t.card);
    return { view: { ...v, trick: v.last.trick, piles: v.piles.map(p => p.filter(c => !gone.includes(c))) }, ms: 650 };
  },
  options(v, me, names) {
    const legal = tricks.moves(v, me);
    if (!legal.length) return { say: v.phase === 'trump' ? `${names[v.turn]} is choosing trump` : '' };
    if (legal[0].t === 'trump') return { say: 'Choose the trump suit', coins: legal };
    return { say: v.trick.length ? 'Your turn' : 'You lead', cards: legal.map(m => m.card), play: card => ({ t: 'play', card }) };
  },
  result(v, me) {
    const us = me % 2, won = v.result.team === us, { points } = v.result;
    return {
      title: v.phase === 'over' ? (won ? 'You won the match' : 'They won the match') : won ? 'Your hand' : 'Their hand',
      text: `${points === 1 ? 'One point' : `A court! ${points} points`}. The score is ${v.score[us]}–${v.score[1 - us]}.`,
    };
  },
};

// ---------- Gin Rummy ----------
const ginRummy = {
  draw(v, me, at, names) {
    const best = gin.arrange(v.hands[me]), mine = [...best.melds.flat(), ...[...best.dead].sort(byRank)];
    const pile = { id: 'pile', cards: v.pile, from: () => zoneOf(1 - me, me), pose: i => table.faceUp(.8, -.35, i, v.pile[i], big()) };
    const zones = [pile, deck(v.stock, -.8, -.35, big())];
    if (!v.result?.shown) {
      return { mine, zones: [...hands(v, me, at, mine, v.last?.from), ...zones], pad: scores(v, me, names) };
    }
    v.result.shown.forEach(({ melds, dead, laid }, seat) => { // both hands face up, with a gap after each meld
      const groups = [...melds, laid.filter(c => !melds.flat().includes(c)), dead].filter(g => g.length);
      const cards = groups.flat(), slot = groups.flatMap((g, k) => g.map(() => k * .9)).map((gap, i) => i + gap);
      zones.unshift({ id: 'shown' + seat, cards, from: () => 'hand' + seat,
        pose: i => table.row(slot[i], slot.at(-1) + 1, seat === me ? 1.5 : -2.1, 1.15) });
    });
    return { mine: [], zones, pad: scores(v, me, names) };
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
      text: `${points} points. The score is ${v.score[me]}–${v.score[1 - me]}.`,
    };
  },
};

// ---------- Russian Bluff ----------
const russianBluff = {
  count: true,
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
      pad: scores(v, me, names),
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
    const base = { cards: v.hands[me], toggle: 4 };
    if (!v.put) {
      return { ...base, say: picked.size ? 'Name a rank, true or not' : 'You lead. Pick up to four cards',
        buttons: picked.size ? bluff.RANKS.map(r => ({ label: r > 10 || r === 1 ? RANKS[r][0] : RANKS[r], aria: `Say ${claim(picked.size, r)}`, move: put(r), small: true })) : [] };
    }
    return { ...base, say: `${names[v.put.seat]} says ${claim(v.put.count, v.rank)}`, buttons: [
      ...(picked.size ? [{ label: `Say ${claim(picked.size, v.rank)}`, move: put(v.rank) }] : []),
      { label: 'Believe', move: { t: 'believe' } }, { label: 'Don’t believe', move: { t: 'doubt' } },
    ] };
  },
  result(v, me, names) {
    const name = who(v.result.winner, me, names);
    return { title: v.phase === 'over' ? `${name} won the match` : `${name} won the round`, text: `${name} got rid of every card. First to three rounds wins.` };
  },
};

// ---------- Evil 7 ----------
const evilSeven = {
  count: true,
  draw(v, me, at, names) {
    const mine = [...v.hands[me]].sort(bySuit(r => r)), giver = v.last?.t === 'give' ? zoneOf(v.last.seat, me) : 'stock';
    return {
      mine,
      zones: [
        { id: 'pile', cards: v.pile, from: () => zoneOf(v.last?.seat, me), pose: i => table.faceUp(.8, -.35, i, v.pile[i], big()) },
        ...hands(v, me, at, mine, giver), deck(v.stock, -.8, -.35, big()),
      ],
      pad: scores(v, me, names),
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
      text: `${v.result.doubled ? `${name} finished on a Jack, so penalties count double. ` : ''}You took ${v.result.lost[me]} penalty points. Lowest total wins when someone reaches 100.`,
    };
  },
};

export const scenes = { trick, ginRummy, russianBluff, evilSeven };

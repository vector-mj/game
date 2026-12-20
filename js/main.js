// Catalog, seats and turn flow. The host's browser owns the real state; everyone else gets view().
import * as table from './table.js';
import * as tricks from './games/tricks.js';

const GAMES = {
  courtpiece: { name: 'Court Piece', about: 'Call trump, then win seven tricks.', seats: 4, engine: tricks },
  notrump: { name: 'No Trump', about: 'High cards win. Ace is lowest.', seats: 4, engine: tricks },
  notrumpace: { name: 'No Trump, Ace High', about: 'High cards win. Ace is highest.', seats: 4, engine: tricks },
  lownotrump: { name: 'Low No Trump', about: 'Low cards win. 2 is highest.', seats: 4, engine: tricks },
  lownotrumpace: { name: 'Low No Trump, Ace High', about: 'Ace is highest, then 2, 3, 4.', seats: 4, engine: tricks },
};
const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
const RANKS = [, 'Ace', 2, 3, 4, 5, 6, 7, 8, 9, 10, 'Jack', 'Queen', 'King'];
const BOTS = ['Emma', 'Jack', 'Nora', 'Leo', 'Ruby'];
const cardName = c => `${RANKS[tricks.rankOf(c)]} of ${SUITS[tricks.suitOf(c)]}`;

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
const settle = max => Promise.race([table.settled(), wait(max)]); // capped, because hidden tabs stop animating
function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids); // strings become text nodes, so other players' names can't inject HTML
  return e;
}

// ---------- a game in progress ----------
let game = null; // { id, engine, state, seats: [{ name, bot }], me, view, shown, locked }

function start(id) {
  const { engine, seats } = GAMES[id];
  clearPins();
  game = {
    id, engine, me: 0, view: null, shown: 0, locked: true, state: engine.setup(id),
    seats: Array.from({ length: seats }, (_, i) => i ? { name: BOTS[i - 1], bot: true } : { name: 'You', bot: false }),
  };
  $('menu').hidden = false;
  publish();
}

async function publish() {
  const g = game;
  await show(g, g.engine.view(g.state, g.me));
  if (g !== game || !g.seats[g.state.turn].bot) return;
  if (g.state.phase !== 'play' && g.state.phase !== 'trump') return;
  await wait(650);
  if (g !== game) return;
  g.engine.apply(g.state, g.state.turn, g.engine.bot(g.engine.view(g.state, g.state.turn), g.state.turn));
  publish();
}

function play(move) {
  const g = game;
  if (!g || g.locked || !g.engine.moves(g.view, g.me).some(m => JSON.stringify(m) === JSON.stringify(move))) return false;
  g.locked = true;
  g.engine.apply(g.state, g.me, move);
  publish();
  return true;
}

// ---------- drawing a view ----------
async function show(g, v) {
  const fresh = v.round !== g.view?.round, again = !!g.view;
  g.view = v;
  g.locked = true;
  drawActions(g, v);
  if (fresh) {
    table.forget();
    table.arrange([{ id: 'stock', cards: Array(52).fill(null), pose: i => table.stack(0, -.5, i) }]);
    await settle(again ? 1200 : 900);
    if (g !== game) return;
    g.shown = 0;
  }
  if (v.last && !v.trick.length && v.played.length !== g.shown) { // let everyone see the fourth card land
    const gone = v.last.trick.map(t => t.card);
    layout(g, { ...v, trick: v.last.trick, piles: v.piles.map(p => p.filter(c => !gone.includes(c))) });
    await settle(900);
    await wait(650);
    if (g !== game) return;
  }
  g.shown = v.played.length;
  layout(g, v, fresh);
  await settle(fresh ? 3000 : 900);
  if (g !== game) return;
  g.locked = false;
  drawActions(g, v);
}

const place = (g, seat) => (seat - g.me + g.seats.length) % g.seats.length / g.seats.length;

function layout(g, v, dealing) {
  const power = tricks.POWER[v.game], order = [0, 1, 3, 2]; // black, red, black, red
  const sorted = [...v.hands[g.me]].sort((a, b) =>
    order[tricks.suitOf(a)] - order[tricks.suitOf(b)] || power(tricks.rankOf(b)) - power(tricks.rankOf(a)));
  const hands = v.hands.map((h, s) => s === g.me
    ? { id: 'me', cards: sorted, pose: i => table.mine(i, sorted.length) }
    : { id: 'hand' + s, cards: h, pose: i => table.held(place(g, s), i, h.length) });
  table.arrange([
    { id: 'trick', cards: v.trick.map(t => t.card), from: i => 'hand' + v.trick[i].seat,
      pose: i => table.thrown(place(g, v.trick[i].seat), i, v.trick[i].card) },
    ...hands,
    ...v.piles.map((p, team) => ({ id: 'pile' + team, cards: p, pose: i => table.won(team === g.me % 2, i) })),
    { id: 'stock', cards: Array(v.stock).fill(null), pose: i => table.stack(0, -.5, i) },
  ], { stagger: dealing ? .035 : 0 });
  g.sorted = sorted;
  drawSeats(g, v);
  const us = g.me % 2;
  table.score([['Us', v.score[us]], ['Them', v.score[1 - us]], ['Tricks', `${v.taken[us]}–${v.taken[1 - us]}`]]);
  table.coins(v.trump === null ? {} : { [v.trump]: table.trumpSpot() });
}

const pinned = new Set();
function pin(e, spot) { $('pins').append(e); pinned.add(e); table.pin(e, spot); return e; }
function clearPins() { pinned.forEach(table.unpin); pinned.clear(); }

function drawSeats(g, v) {
  clearPins();
  g.seats.forEach((s, i) => {
    if (i === g.me) return;
    const tag = pin(el('div', { className: 'seat' }, s.name), table.seatSpot(place(g, i)));
    tag.classList.toggle('turn', v.turn === i && v.phase !== 'over');
    if (v.caller === i) tag.append(el('b', { title: 'Caller' }, ' ♛'));
  });
}

// Real buttons for every legal move: this is what keyboards and screen readers use.
function drawActions(g, v) {
  const legal = g.locked ? [] : g.engine.moves(v, g.me);
  const playable = new Set(legal.filter(m => m.t === 'play').map(m => m.card));
  table.dimCards((face, zone) => zone === 'me' && playable.size > 0 && !playable.has(face));
  $('moves').replaceChildren(...(g.sorted ?? []).filter(c => playable.has(c)).map(c => {
    const b = el('button', { onclick: () => play({ t: 'play', card: c }) }, `Play ${cardName(c)}`);
    b.onfocus = () => table.liftCards(f => f === c);
    b.onblur = () => table.liftCards(() => false);
    return b;
  }));
  const choosing = legal.some(m => m.t === 'trump');
  if (choosing) {
    table.coins(Object.fromEntries([0, 1, 2, 3].map(s => [s, table.coinSpot(s)])));
    legal.forEach(m => pin(el('button', {
      className: 'coin', ariaLabel: `Trump: ${SUITS[m.suit]}`, onclick: () => play(m),
    }), table.coinSpot(m.suit)));
  }
  const us = g.me % 2, won = v.result?.team === us;
  $('say').textContent = g.locked ? '' : choosing ? 'Choose the trump suit'
    : playable.size ? (v.played.length ? 'Your turn' : 'You lead') : '';
  if (!g.locked && (v.phase === 'handover' || v.phase === 'over')) {
    const over = v.phase === 'over';
    sheet(
      el('h2', {}, over ? (won ? 'You win the match' : 'They win the match') : won ? 'Your hand' : 'Their hand'),
      el('p', {}, `${v.result.points === 1 ? 'One point' : `A court! ${v.result.points} points`}. Score ${v.score[us]}–${v.score[1 - us]}.`),
      el('button', { className: 'main', onclick: () => { closeSheet(); over ? start(g.id) : play({ t: 'next' }); } }, over ? 'Play again' : 'Deal next hand'),
      el('button', { onclick: () => { closeSheet(); catalog(); } }, 'Back to games'),
    );
  }
}

let raised = null;
table.on.drop = card => play({ t: 'play', card });
table.on.tap = (card, pointer) => {
  if (pointer === 'mouse' || raised === card) { raised = null; play({ t: 'play', card }); return; }
  raised = card; // on touch, the first tap lifts the card and the second plays it
  table.liftCards(f => f === card);
};

// ---------- catalog and menus ----------
const sheetEl = $('sheet');
function sheet(...kids) { sheetEl.replaceChildren(...kids); if (!sheetEl.open) sheetEl.showModal(); }
const closeSheet = () => sheetEl.close();

function catalog() {
  game = null;
  $('menu').hidden = true;
  $('say').textContent = '';
  $('moves').replaceChildren();
  table.score(null);
  table.coins({});
  table.dimCards(() => false);
  drawCatalog();
}

function drawCatalog() {
  clearPins();
  const narrow = table.isPortrait(), ids = Object.keys(GAMES), tops = [0, 12, 13, 1, 39, 27, 49, 6];
  const size = narrow ? 1.4 : 1.75, cols = narrow ? 2 : Math.min(4, Math.ceil(ids.length / 2)), rows = Math.ceil(ids.length / cols);
  const spots = ids.map((_, i) => {
    const row = i / cols | 0, inRow = Math.min(cols, ids.length - row * cols);
    return [(i % cols - (inRow - 1) / 2) * (narrow ? 2.5 : 2.35), (row - (rows - 1) / 2) * (narrow ? 2.4 : 3.05) + (narrow ? -.1 : .1)];
  });
  table.forget();
  table.arrange(spots.flatMap(([x, z], i) => [
    { id: 'deck' + i, cards: Array(14).fill(null), pose: k => table.stack(x, z, k, size) },
    { id: 'top' + i, cards: [tops[i]], pose: () => table.faceUp(x + .19 * size, z + .06, 16, i * 7 + 2, size) },
  ]));
  ids.forEach((id, i) => pin(
    el('button', { className: 'pick', onclick: () => choose(id) }, el('span', {}, GAMES[id].name, el('small', {}, GAMES[id].about))),
    [spots[i][0] + .17, 0, spots[i][1] + .2],
  ));
}

function choose(id) {
  sheet(
    el('h2', {}, GAMES[id].name),
    el('p', {}, GAMES[id].about),
    el('button', { className: 'main', onclick: () => { closeSheet(); start(id); } }, 'Play with the computer'),
    el('button', { onclick: closeSheet }, 'Back'),
  );
}

$('menu').onclick = () => {
  if (!game.locked && game.view.result) return drawActions(game, game.view); // the score sheet was dismissed
  sheet(
    el('h2', {}, GAMES[game.id].name), el('p', {}, GAMES[game.id].about),
    el('button', { className: 'main', onclick: closeSheet }, 'Keep playing'),
    el('button', { onclick: () => { closeSheet(); catalog(); } }, 'Leave the table'),
  );
};
$('full').hidden = !document.documentElement.requestFullscreen;
$('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();

table.on.resize = () => {
  if (!game) return drawCatalog();
  if (!game.view) return;
  layout(game, game.view);
  drawActions(game, game.view);
};
catalog();

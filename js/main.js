// Catalog, seats and turn flow. One browser hosts and owns the real state; everyone else gets view().
import * as table from './table.js';
import * as tricks from './games/tricks.js';
import * as gin from './games/gin.js';
import * as bluff from './games/bluff.js';
import * as liar from './games/liar.js';
import * as evil7 from './games/evil7.js';
import * as poker from './games/poker.js';
import * as go from './games/go.js';
import { scenes, cardName, SUITS } from './scenes.js';
import { lessonFor, parse } from './lessons.js';
import { setChips } from './chips.js';
import * as goban from './goban.js';

// A setting: [label, choices, usual choice, how to write one, when it applies]. "players" is how many sit down; the rest go to the rules.
const upTo = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const points = label => (values, usual) => [label, values, usual, n => `${n} points`];
const seatsFor = (from, to, usual, packs = () => 1) => ['Players', upTo(from, to), usual, n => `${n} players${packs(n) > 1 ? ', two packs' : ''}`];
const trickGame = (title, about, face) => ({ title, about, face, engine: tricks, scene: scenes.trick, settings: { target: points('First to')([1, 3, 5, 7, 10, 15], 7) } });
const GAMES = {
  courtpiece: trickGame('Court Piece', 'Call trump, then win seven tricks.', 0),
  notrump: trickGame('No Trump', 'High cards win. Ace is lowest.', 12),
  notrumpace: trickGame('No Trump, Ace High', 'High cards win. Ace is highest.', 13),
  lownotrump: trickGame('Low No Trump', 'Low cards win. 2 is highest.', 1),
  lownotrumpace: trickGame('Low No Trump, Ace High', 'Ace is highest, then 2, 3, 4.', 39),
  gin: { title: 'Gin Rummy', about: 'Collect sets and runs, then knock.', face: 24, engine: gin, scene: scenes.ginRummy, settings: {
    target: points('First to')([25, 50, 100, 150, 250], 100), knock: ['You can knock with', [10, 5, 0], 10, n => n ? `${n} points or less` : 'Gin only'],
  } },
  bluff: { title: 'Russian Bluff', about: 'Play face down. Lie if you dare.', face: 49, engine: bluff, scene: scenes.russianBluff, settings: {
    players: seatsFor(2, 8, 4, bluff.packsFor), style: ['Style', ['classic', 'seven'], 'classic', x => ({ classic: 'Classic', seven: 'Seven cards' })[x]],
    target: ['First to win', [1, 2, 3, 5], 3, n => n === 1 ? 'One round' : `${n} rounds`, r => r.style !== 'seven'],
    aces: ['You’re out after', [1, 2, 3, 5], 3, n => n === 1 ? 'One Ace' : `${n} Aces`, r => r.style === 'seven'],
    hand: ['Cards each', [4, 5, 6, 8], 5, n => `${n} cards`, r => r.style === 'seven'], most: ['Cards at a time', [1, 2, 3, 4], 4, n => n === 1 ? 'One' : `Up to ${n}`],
  }, style: rules => rules.style === 'seven' ? { engine: liar, scene: scenes.sevenCards, about: 'Put cards down as the main symbol, true or not. Whoever is wrong draws one of seven cards. The Ace is the bullet.' }
    : { engine: bluff, scene: scenes.russianBluff, about: 'Play face down. Lie if you dare.' } },
  evil7: { title: 'Evil 7', about: 'Match the pile. Beware the sevens.', face: 6, engine: evil7, scene: scenes.evilSeven, settings: {
    players: seatsFor(2, 8, 4, evil7.packsFor), target: points('Ends when someone has')([50, 100, 200, 300], 100), hand: ['Cards each', [5, 7, 9], 7, n => `${n} cards`],
  } },
  holdem: { title: 'Texas Hold’em', about: 'No limit. Win every chip at the table.', group: 'holdem', engine: poker, scene: scenes.poker, settings: {
    players: seatsFor(2, 8, 6), chips: ['Chips each', [500, 1000, 2000, 5000, 10000], 1000, n => n.toLocaleString('en')],
    blind: ['Blinds', [10, 20, 50, 100], 20, n => `${n / 2} and ${n}`], rise: ['Blinds double', [0, 5, 10, 20], 10, n => n ? `Every ${n} hands` : 'Never'],
  } },
  go: { title: 'Go', about: 'Surround more of the board.', group: 'go', engine: go, scene: scenes.go, settings: {
    size: ['Board', [9, 13, 19], 9, n => `${n} × ${n}`], level: ['Computer plays', ['easy', 'normal', 'hard'], 'normal', x => ({ easy: 'Easy', normal: 'Normal', hard: 'Hard, thinks longer' })[x]],
    black: ['You play', ['host', 'guest', 'random'], 'host', x => ({ host: 'Black, moves first', guest: 'White', random: 'Either, at random' })[x]],
    komi: ['White’s bonus (komi)', [.5, 5.5, 6.5, 7.5], 7.5, n => `${n} points`], handicap: ['Black’s head start', [0, 2, 3, 4, 5], 0, n => n ? `${n} stones` : 'None'],
  } },
};
const GROUPS = { cards: ['Card Games', 'Eight classics, from Court Piece to Evil 7.'], holdem: [GAMES.holdem.title, GAMES.holdem.about], go: [GAMES.go.title, GAMES.go.about] };
const CARD_GAMES = Object.keys(GAMES).filter(id => !GAMES[id].group);
const BOTS = ['Emma', 'Oscar', 'Nora', 'Leo', 'Ruby', 'Max', 'Alice'];

// Settings are remembered for next time. Anything that isn't one of the choices falls back to the usual one.
const tidy = (id, rules) => Object.fromEntries(Object.entries(GAMES[id].settings).map(([k, [, values, usual]]) => [k, values.includes(rules?.[k]) ? rules[k] : usual]));
function myRules(id) { try { return tidy(id, JSON.parse(localStorage.getItem('rules-' + id))); } catch { return tidy(id); } }
const settingsFor = (id, rules) => Object.entries(GAMES[id].settings).filter(([, [, , , , when]]) => !when || when(rules));
const describe = (id, rules) => settingsFor(id, rules).map(([k, [label, , , text]]) => `${label}: ${text(rules[k])}`).join(' · ');

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
const settle = max => Promise.race([table.settled(), wait(max)]); // capped, because hidden tabs stop animating
function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids); // strings become text nodes, so other players' names can't inject HTML
  return e;
}
const button = (text, onclick, className = '') => el('button', { type: 'button', onclick, className }, text);
const clean = name => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Player';
const myName = () => clean(localStorage.getItem('name'));

// ---------- a game in progress ----------
let game = null;
const computer = i => ({ name: BOTS[i - 1], bot: true, user: null }); // user: the person whose seat this is
const newGame = (id, rules, host) => ({
  id, ...GAMES[id], ...GAMES[id].style?.(rules), rules, host, seats: host ? newSeats(rules.players ?? (id === 'gin' || id === 'go' ? 2 : 4)) : [], me: 0, state: null, view: null, lastN: null, locked: true,
  options: {}, picked: new Set(), queue: Promise.resolve(), step: 0, net: null, lobby: null,
});
const newSeats = size => Array.from({ length: size }, (_, i) => i ? computer(i) : { name: myName(), bot: false, user: null });
const namesOf = g => g.seats.map(s => s.name);

function start(g) { // host only
  game = g;
  g.lobby?.close();
  g.lobby = null;
  g.out = false;
  const { players, ...rules } = g.rules;
  g.state = g.engine.setup(g.id, undefined, g.seats.length, rules);
  clearPins();
  $('menu').hidden = false;
  publish(g);
}

const messageFor = (g, seat) => ({
  k: 'table', me: seat, rules: g.rules, seats: g.seats.map(({ name, bot }) => ({ name, bot })),
  view: g.state && g.engine.view(g.state, seat),
});

function publish(g) { // host only: show everyone the new state, then let a computer player move if it's their turn
  const step = ++g.step;
  g.seats.forEach((s, i) => { if (s.user && !s.bot) g.net?.send(messageFor(g, i), s.user); });
  if (!g.state) return;
  present(g, structuredClone(g.engine.view(g.state, g.me))).then(async () => {
    const seat = g.state.turn, stale = () => g !== game || step !== g.step;
    if (stale()) return;
    if (seat < 0) { // nobody has a decision: give everyone time to look, then move on
      await wait(g.scene.pause(g.state));
      return stale() || act(g, seat, { t: 'next' });
    }
    if (!g.seats[seat].bot || g.state.result) return;
    const [move] = await Promise.all([g.engine.bot(g.engine.view(g.state, seat), seat), wait(650)]);
    if (!stale()) act(g, seat, move);
  }).catch(e => console.error(e));
}

function act(g, seat, move) { // host only
  try { g.engine.apply(g.state, seat, move); } catch { return false; }
  publish(g);
  return true;
}

function play(move) {
  const g = game;
  if (!g || g.locked || !g.engine.legal(g.view, g.me, move)) return false;
  g.locked = true;
  g.picked.clear();
  drawOptions(g);
  if (g.host) act(g, g.me, move);
  else g.net.send({ k: 'move', move }, g.hostUser);
  return true;
}

// ---------- drawing a view ----------
const present = (g, v) => g.queue = g.queue.then(() => g === game && show(g, v)).catch(e => console.error(e));

async function show(g, v) {
  const prev = g.view, fresh = v.round !== prev?.round || (prev.result && !v.result);
  const n = v.last?.n ?? null, flash = !fresh && n !== g.lastN && g.scene.flash?.(v, prev, namesOf(g), g.me);
  g.view = v;
  g.lastN = n;
  g.locked = true;
  g.picked.clear();
  if (fresh || prev?.phase === 'trump') g.order = null; // new cards: sorted for you until you move one
  if (fresh) {
    if (!reading && (!g.out || v.round === 1)) { g.out = false; closeSheet(); }
    drawOptions(g);
    table.forget();
    const total = g.scene.draw(v, g.me, place(g), namesOf(g)).zones.reduce((sum, z) => sum + z.cards.length, 0);
    table.arrange([{ id: 'stock', cards: Array(total).fill(null), pose: i => table.stack(0, -.5, i) }]);
    await settle(1000);
    if (g !== game) return;
  }
  if (flash) {
    layout(g, flash.view);
    drawOptions(g, flash.say);
    await settle(900);
    await wait(flash.ms);
    if (g !== game) return;
  }
  const { during } = layout(g, v, fresh || prev?.phase === 'trump');
  drawOptions(g, during);
  await settle(fresh ? 9000 : 1200);
  if (g !== game) return;
  g.locked = false;
  drawOptions(g);
  const end = v.result && g.scene.result(v, g.me, namesOf(g));
  if (!end || (end.watch && g.out)) return;
  await wait(v.result.shown ? 2800 : 600);
  if (g === game && !reading) drawResult(g);
}

// Seats run anticlockwise from you: 0 = you, .25 = right, .5 = opposite.
const RING = { 2: [0, .5], 3: [0, .3, .7], 4: [0, .25, .5, .75], 5: [0, .22, .41, .59, .78], 6: [0, .22, .36, .5, .64, .78], 7: [0, .2, .32, .44, .56, .68, .8], 8: [0, .19, .3, .4, .5, .6, .7, .81] };
const place = g => seat => RING[g.seats.length][(seat - g.me + g.seats.length) % g.seats.length];

function layout(g, v, dealing) {
  table.setStage(g.id === 'go' ? 'board' : 'cards');
  document.body.dataset.game = g.id;
  $('back').hidden = true;
  const s = g.scene.draw(v, g.me, place(g), namesOf(g));
  if (g.order) s.mine.sort((a, b) => (g.order.indexOf(a) + 1 || 99) - (g.order.indexOf(b) + 1 || 99)); // your own order, new cards last
  g.mine = s.mine;
  table.arrange(s.zones, { stagger: dealing ? s.stagger ?? .035 : 0 });
  setChips(s.chips ?? [], s.sweep);
  goban.setBoard(s.board ?? null);
  table.coins(s.coins ?? {});
  clearPins();
  if (s.score) { // in a corner, or where there's room on the table when the screen is tall
    const card = scoreCard(s.score, g.scene.teams), at = s.scoreAt ?? (g.seats.length > 4 ? [0, 1.9] : null);
    if (table.isPortrait() && g.scene.teams) pin(card, table.seatSpot(.75)); // hangs below the name on the left
    else if (table.isPortrait() && at) pin(card, [at[0], .03, at[1]]);
    else { card.classList.add('corner'); $('pins').append(card); pinned.add(card); }
  }
  g.seats.forEach((seat, i) => {
    if (i === g.me) return;
    const tag = pin(el('div', { className: 'seat' }, seat.name), s.spots?.[i] ?? table.seatSpot(place(g)(i)));
    tag.classList.toggle('turn', v.turn === i && !v.result);
    if (g.scene.teams) tag.classList.add((i - g.me) % 2 ? 'theirs' : 'ours');
    if (g.scene.tag) tag.append(el('small', {}, ` ${g.scene.tag(v, i, g.me)}`));
    if (s.crown === i) tag.append(el('b', { title: 'King' }, ' ♛'));
  });
  return s;
}

function scoreCard({ title, rows }, teams) {
  const card = el('div', { className: teams ? 'score teams' : 'score' }, ...(title ? [el('b', {}, title)] : []),
    ...rows.flatMap(([name, value], i) => [el('span', { className: teams ? i ? 'theirs' : 'ours' : '' }, name), el('span', { className: 'n' }, String(value))]));
  if (!teams) card.style.gridTemplateColumns = `repeat(${rows.length > 3 ? 4 : 2}, auto)`; // a big table gets two players to a line
  return card;
}

const pinned = new Set();
function pin(e, spot) { $('pins').append(e); pinned.add(e); table.pin(e, spot); return e; }
function clearPins() { pinned.forEach(table.unpin); pinned.clear(); }

// What you can do now. Every move is also a real button, which is what keyboards and screen readers use.
function drawOptions(g, say) {
  const o = g.options = g.locked || (g.view.result && g.view.turn >= 0) ? {} : g.scene.options(g.view, g.me, namesOf(g), g.picked);
  const cards = new Set(o.cards), focused = document.activeElement?.dataset.card;
  table.dimCards((face, zone) => zone === 'me' && cards.size > 0 && !cards.has(face));
  table.liftCards(face => g.picked.has(face));
  table.hot(Object.keys(o.taps ?? {}));
  const acts = (o.buttons ?? []).map(b => {
    const e = button(b.label, () => play(b.move), b.small ? 'small' : '');
    if (b.aria) e.ariaLabel = b.aria;
    return [b.quiet, e];
  });
  const cardButtons = (g.mine ?? []).filter(c => cards.has(c)).map(c => {
    const b = button(o.label?.(c) ?? `${o.toggle ? (g.picked.has(c) ? 'Put back' : 'Pick') : 'Play'} ${cardName(c)}`, () => useCard(c, true));
    b.dataset.card = c;
    b.onfocus = () => table.liftCards(f => f === c || g.picked.has(f));
    b.onblur = () => table.liftCards(f => g.picked.has(f));
    b.onkeydown = e => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (by) table.moveCard(c, g.mine.indexOf(c) + by); };
    return b;
  });
  $('moves').replaceChildren(...cardButtons, ...acts.filter(a => a[0]).map(a => a[1]));
  $('acts').replaceChildren(...acts.filter(a => !a[0]).map(a => a[1]), ...(o.slider ? amount(o.slider) : []));
  goban.aim(o.stone === undefined ? null : cards, o.stone, [...g.picked][0]);
  if (focused) $('moves').querySelector(`[data-card="${focused}"]`)?.focus();
  $('say').textContent = say ?? o.say ?? '';
  if (o.coins) {
    table.coins(Object.fromEntries(o.coins.map(m => [m.suit, table.coinSpot(m.suit)])));
    o.coins.forEach(m => {
      const b = pin(button('', () => play(m), 'coin'), table.coinSpot(m.suit));
      b.ariaLabel = `Trump: ${SUITS[m.suit]}`;
    });
  }
}

function amount({ min, max, step, name, label, move }) { // a slider whose steps start at min, with max always reachable
  const at = () => Math.min(max, min + Number(range.value) * step), go = button('', () => play(move(at())));
  const show = () => { go.textContent = label(at()); range.ariaValueText = label(at()); };
  const range = el('input', { type: 'range', min: 0, max: Math.ceil((max - min) / step), value: 0, ariaLabel: name, oninput: show });
  show();
  return max > min ? [go, range] : [go];
}

// `sure`: a mouse click or a button. On touch the first tap only lifts the card; the second plays it.
function useCard(card, sure) {
  const g = game, o = g?.options;
  if (!o?.cards?.includes(card)) return false;
  if (o.toggle) {
    if (!g.picked.delete(card) && g.picked.size < o.toggle) g.picked.add(card);
  } else {
    const move = o.play(card);
    if (move && (sure || g.picked.has(card))) return play(move);
    g.picked.clear();
    g.picked.add(card);
  }
  drawOptions(g);
  return false;
}
goban.on.point = (at, sure) => useCard(at, sure || game.options.stone === 0);
table.on.sort = cards => {
  game.order = [...cards];
  if (!game.options.coins) drawOptions(game);
};
table.on.drop = card => useCard(card, true);
table.on.tap = (card, pointer, zone) => {
  if (zone === 'me') useCard(card, pointer === 'mouse');
  else if (game?.options.taps?.[zone]) play(game.options.taps[zone]);
};

function drawResult(g) {
  const end = g.scene.result(g.view, g.me, namesOf(g));
  if (!end) return;
  const { title, text, watch } = end, over = g.view.phase === 'over', alone = g.host && !g.seats.some(s => s.user);
  g.out = !!watch;
  if (watch) {
    return sheet(el('h2', {}, title), el('p', {}, text), ...(alone ? [button('Start a new match', () => { closeSheet(); start(g); }, 'main')] : []),
      button('Keep watching', closeSheet), button('Leave the table', leave));
  }
  const again = () => { closeSheet(); over ? start(g) : play({ t: 'next' }); };
  sheet(
    el('h2', {}, title), el('p', {}, text),
    over && !g.host ? el('p', {}, `Waiting for ${g.seats[0].name} to start again.`) : button(over ? 'Play again' : 'Deal again', again, 'main'),
    button('Leave the table', leave),
  );
}

// ---------- playing online ----------
async function hostTable(id, anyone = false) {
  const g = game = newGame(id, myRules(id), true), size = g.seats.length;
  sheet(el('h2', {}, 'Setting up your table'), el('p', {}, 'One moment.'), button('Cancel', leave));
  const { newCode, openTable } = await import('./net.js');
  g.code = newCode();
  const changed = () => { publish(g); if (!g.state) drawRoom(g); };
  const net = await openTable(g.code, size, {
    join() {}, // they say hello first
    leave(user) {
      const i = g.seats.findIndex(s => s.user === user);
      if (i < 0) return;
      if (g.state) g.seats[i].bot = true; // the computer covers, and the seat stays theirs if they come back
      else g.seats[i] = computer(i);
      changed();
    },
    message(msg, user) {
      if (msg.k === 'hello') {
        const s = g.seats.find(x => x.user === user) ?? g.seats.find(x => x.bot && !x.user);
        if (!s) return g.net?.send({ k: 'full' }, user);
        Object.assign(s, { user, bot: false, name: clean(msg.name) });
        return changed();
      }
      const seat = g.seats.findIndex(s => s.user === user && !s.bot);
      if (msg.k === 'move' && g.state && seat >= 0 && !act(g, seat, msg.move)) g.net.send(messageFor(g, seat), user);
    },
    error(code) { if (code === 'relay-failed' && g === game && !g.state) drawRoom(g, 'Having trouble reaching the network. Still trying.'); },
  });
  if (g !== game) return net.close();
  g.net = net;
  if (anyone) g.lobby = (await import('./net.js')).openLobby();
  changed();
}

async function drawRoom(g, warning = '') {
  if (!g.net) return;
  const link = `${location.origin}${location.pathname}#${g.id}.${g.code}.${g.net.me}`;
  const { default: qrcode } = await import('../vendor/qr.js');
  if (g !== game || g.state) return;
  const qr = qrcode(0, 'M');
  qr.addData(link);
  qr.make();
  const share = button(navigator.share ? 'Send the link' : 'Copy the link', async () => {
    try {
      if (navigator.share) return await navigator.share({ title: g.title, url: link });
      await navigator.clipboard.writeText(link);
      share.textContent = 'Link copied';
    } catch (e) { if (e.name !== 'AbortError') prompt('Copy this link', link); }
  });
  const open = el('input', { type: 'checkbox', checked: !!g.lobby, onchange: async () => {
    if (!open.checked) { g.lobby?.close(); g.lobby = null; return; }
    g.lobby = (await import('./net.js')).openLobby();
    advertise(g);
  } });
  advertise(g);
  sheet(
    el('h2', {}, g.title),
    el('p', {}, warning || 'Send friends the link, or let them scan this code. They join you here, then you start. The computer plays any empty seat.'),
    el('img', { src: qr.createDataURL(5, 10), alt: 'QR code for the invite link', className: 'qr' }),
    seatList(g),
    el('label', { className: 'check' }, open, el('span', {}, 'Let anyone join', el('small', {}, 'Lists your table under “Join an open table” for everyone.'))),
    el('p', { className: 'fine' }, describe(g.id, g.rules)),
    button('Start the game', () => { closeSheet(); start(g); }, 'main'), share, button('Leave the table', leave),
  );
}
const advertise = g => g.lobby?.post({ game: g.id, code: g.code, host: g.net.me, name: myName(), free: g.seats.filter(s => s.bot).length });
const seatList = g => el('ul', {}, ...g.seats.map((s, i) => el('li', {}, i === g.me ? `${s.name} (you)` : s.bot ? 'Computer' : s.name)));

async function joinTable(id, code, hostUser) {
  const g = game = newGame(id, myRules(id), false);
  g.hostUser = hostUser;
  const status = (title, text) => {
    if (g !== game) return;
    g.notice = true;
    sheet(el('h2', {}, title), el('p', {}, text), button('Leave the table', leave));
  };
  status('Finding the table', 'This can take a few seconds.');
  const slow = setTimeout(() => status('Still looking', 'Ask your friend to keep the game open on their screen.'), 20000);
  const hello = () => g.net?.send({ k: 'hello', name: myName() }, hostUser);
  const { openTable } = await import('./net.js');
  const net = await openTable(code, 8, {
    join(user) { if (user === hostUser) hello(); },
    leave(user) { if (user === hostUser) status('The host left', 'Wait here in case they come back, or leave the table.'); },
    message(msg, user) {
      if (user !== hostUser || g !== game) return; // only the host speaks for the table
      clearTimeout(slow);
      if (msg.k === 'full') return status('This table is full', 'Ask your friend to open another one.');
      if (msg.k !== 'table' || !Array.isArray(msg.seats) || !msg.seats[msg.me]) return;
      g.seats = msg.seats.map(s => ({ name: clean(s.name), bot: !!s.bot }));
      g.me = msg.me;
      g.rules = tidy(id, msg.rules);
      Object.assign(g, GAMES[id].style?.(g.rules));
      $('menu').hidden = !msg.view;
      if (msg.view) {
        if (g.notice) closeSheet();
        g.notice = false;
        return present(g, msg.view);
      }
      sheet(el('h2', {}, g.title), el('p', {}, `Waiting for ${g.seats[0].name} to start.`), seatList(g), el('p', { className: 'fine' }, describe(id, g.rules)), button('Leave the table', leave));
    },
    error(code) {
      if (code === 'room-full') status('This table is full', 'Ask your friend to open another one.');
      if (code === 'peer-connect-failed') status('Couldn’t connect', 'One of your networks blocks direct connections. Try mobile data or another Wi-Fi.');
    },
  });
  if (g !== game) return net.close();
  g.net = net;
  hello();
}

async function findTables(id) {
  const list = el('div'), note = el('p', { className: 'fine', role: 'status' }, 'Looking… Tables appear here as soon as someone opens one.');
  let lobby = null, open = true;
  const done = () => { if (open) lobby?.close(); open = false; };
  sheet(
    el('h2', {}, 'Open tables'),
    el('p', {}, `People around the world who opened a ${GAMES[id].title} table to anyone. Pick one to sit down.`), list, note,
    button('Open a table for anyone', () => { done(); hostTable(id, true); }), el('p', { className: 'fine' }, 'Nobody here yet? Open your own. Other people looking will see it and can join you.'),
    button('Back', () => { done(); choose(id); }),
  );
  sheetEl.addEventListener('close', done, { once: true });
  const { openLobby } = await import('./net.js');
  if (!open) return;
  lobby = openLobby(ads => {
    const good = ads.filter(a => a.game === id && a.free > 0 && /^[a-z0-9]{10}$/.test(a.code) && /^[\w-]+$/.test(a.host));
    note.hidden = good.length > 0;
    list.replaceChildren(...good.map(a => button(`${clean(a.name)}’s table, ${Number(a.free)} free`, () => { done(); joinTable(id, a.code, a.host); }, 'main')));
  });
}

function leave() {
  const g = game;
  g?.net?.close();
  g?.lobby?.close();
  if (location.hash) history.replaceState(null, '', location.pathname);
  closeSheet();
  catalog(g && !GAMES[g.id].group ? 'cards' : null);
}
addEventListener('beforeunload', e => { if (game?.host && game.seats.some(s => s.user && !s.bot)) e.preventDefault(); });

// ---------- catalog and menus ----------
const sheetEl = $('sheet');
let reading = false; // a lesson stays open while the game goes on behind it
function sheet(...kids) { reading = false; sheetEl.replaceChildren(...kids); if (!sheetEl.open) sheetEl.showModal(); }
function closeSheet() { if (sheetEl.open) sheetEl.close(); }
sheetEl.addEventListener('close', () => { reading = false; });
sheetEl.addEventListener('cancel', e => { if (game && !game.view) e.preventDefault(); }); // Escape must not strand you in a waiting room

let group = null; // which part of the catalog is open: null is the front page
function catalog(which = null) {
  game = null;
  group = which;
  $('back').hidden = !which;
  delete document.body.dataset.game;
  table.setStage('cards');
  $('menu').hidden = true;
  $('say').textContent = '';
  $('moves').replaceChildren();
  $('acts').replaceChildren();
  table.coins({});
  table.hot([]);
  table.dimCards(() => false);
  drawCatalog();
}

function drawFront() {
  const tall = table.isPortrait(), size = tall ? 1.25 : 1.6, spots = [-1, 0, 1].map(i => tall ? [0, i * 2.75 - .55] : [i * 2.95, -.35]);
  const [[cx, cz], [px, pz], [gx, gz]] = spots;
  table.arrange([
    { id: 'fan', cards: [10, 24, 38, 51, 26], pose: i => table.fan(cx, cz - .1, i, 5, size) },
    { id: 'aces', cards: [0, 13], pose: i => table.fan(px - .3, pz - .1, i, 2, size) },
  ]);
  setChips([['a', .55, .25, 1500], ['b', 1, -.2, 575], ['c', .95, .75, 180]].map(([id, x, z, n]) => ({ id, at: [px + x, pz + z], n })));
  const cells = Array(81).fill(0);
  [[2, 2], [6, 3], [4, 5], [3, 6], [5, 6], [2, 4]].forEach(([x, y]) => { cells[y * 9 + x] = 1; });
  [[6, 2], [2, 6], [5, 5], [6, 5], [3, 2], [6, 7]].forEach(([x, y]) => { cells[y * 9 + x] = 2; });
  goban.setBoard({ size: 9, cells, last: -1, at: [gx, gz + .05], scale: tall ? .42 : .47 });
  Object.entries(GROUPS).forEach(([id, [title, about]], i) => {
    const b = pin(button('', () => id === 'cards' ? catalog('cards') : choose(id), 'pick big'), [spots[i][0], 0, spots[i][1] + .3]);
    b.append(el('span', {}, title, el('small', {}, about)));
  });
}

function drawCatalog() {
  clearPins();
  table.forget();
  setChips([]);
  goban.setBoard(null);
  goban.aim(null);
  if (!group) return drawFront();
  const narrow = table.isPortrait(), ids = CARD_GAMES, size = narrow ? 1.4 : 1.75, cols = narrow ? 2 : 4, rows = Math.ceil(ids.length / cols);
  const spots = ids.map((_, i) => [(i % cols - (cols - 1) / 2) * (narrow ? 2.45 : 2.15), ((i / cols | 0) - (rows - 1) / 2) * (narrow ? 2.4 : 3.05) + (narrow ? -.1 : .1)]);
  table.arrange(spots.flatMap(([x, z], i) => [
    { id: 'deck' + i, cards: Array(14).fill(null), pose: k => table.stack(x, z, k, size) },
    { id: 'top' + i, cards: [GAMES[ids[i]].face], pose: () => table.faceUp(x + .19 * size, z + .06, 16, i * 7 + 2, size) },
  ]));
  ids.forEach((id, i) => {
    const b = pin(button('', () => choose(id), 'pick'), [spots[i][0] + .17, 0, spots[i][1] + .2]);
    b.append(el('span', {}, GAMES[id].title, el('small', {}, GAMES[id].about)));
  });
}

const nameField = () => el('label', {}, 'Your name', el('input', {
  value: localStorage.getItem('name') ?? '', maxLength: 16, autocomplete: 'nickname', oninput() { localStorage.setItem('name', this.value); },
}));

// ---------- how to play: short steps and practice questions. answer(element, right) makes a picture tappable ----------
function cardRow(text, answer) {
  return el('div', { className: 'row' }, ...parse(text).map(({ card, label, suit, win, gap }) => {
    if (gap) return el('i');
    const name = card === null ? 'Face-down card' : cardName(card), look = `card${card === null ? ' down' : suit % 2 ? ' red' : ''}`;
    const face = card === null ? [] : [el('b', {}, label), el('span', {}, '♠♥♣♦'[suit] + '\ufe0e')];
    return answer ? el('button', { type: 'button', className: look, ariaLabel: name, onclick() { answer(this, win); } }, ...face)
      : el('span', { role: 'img', className: look + (win ? ' win' : ''), ariaLabel: name + (win ? ', marked' : '') }, ...face);
  }));
}
function boardPicture(rows, answer) {
  const n = rows.length, at = i => i * 10 + 10, size = n * 10 + 10, end = at(n - 1);
  const lines = rows.map((_, i) => `M${at(i)} 10V${end}M10 ${at(i)}H${end}`).join('');
  const spot = { X: [4.7, '#17171b'], O: [4.7, '#f6f2e8'], x: [1.7, '#17171b'], o: [1.7, '#f6f2e8'], '+': [1.7, '#6a1018'] };
  const marks = rows.flatMap((row, y) => [...row].map((ch, x) => spot[ch] ? `<circle cx="${at(x)}" cy="${at(y)}" r="${spot[ch][0]}" fill="${spot[ch][1]}"/>`
    : ch === '!' ? `<path d="M${at(x) - 3} ${at(y) - 3}l6 6m0-6l-6 6" stroke="#b01e2b" stroke-width="1.8"/>` : '')).join('');
  const where = ch => rows.flatMap((row, y) => [...row].flatMap((c, x) => c === ch ? [`${x + 1}-${y + 1}`] : [])).join(', ') || 'none';
  const svg = el('div', { role: 'img', ariaLabel: `Board, column and row. Black stones: ${where('X')}. White stones: ${where('O')}.`,
    innerHTML: `<svg viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="2" fill="#dcae66"/><path d="${lines}" stroke="#23160a" stroke-width=".5"/>${marks}</svg>` });
  if (!answer) return el('div', { className: 'mini' }, svg);
  const grid = el('div', { className: 'points' }, ...rows.flatMap((row, y) => [...row].map((ch, x) => 'XO'.includes(ch) ? el('i')
    : el('button', { type: 'button', ariaLabel: `Column ${x + 1}, row ${y + 1}`, onclick() { answer(this, ch === '*'); } }))));
  grid.style.cssText = `inset: ${500 / size}%; grid-template-columns: repeat(${n}, 1fr)`;
  return el('div', { className: 'mini big' }, svg, grid);
}

function teach(id, rules, back, at = 0) {
  const steps = lessonFor(id, rules), { q, text, cards, rows, tap, choices, board, then, note, why, hint } = steps[at], last = at === steps.length - 1;
  const next = button(last ? 'Got it' : 'Next', () => last ? back() : teach(id, rules, back, at + 1), 'main');
  const said = el('p', { className: 'note', role: 'status' }, note ?? '');
  let left = (tap ?? choices?.join() ?? board?.join() ?? '').split('*').length - 1; // right answers still to find
  const answer = (e, right) => {
    e.disabled = true;
    e.classList.add(right ? 'win' : 'wrong');
    said.textContent = !right ? `Not that one. ${hint}` : --left ? `Right. There’s ${left === 1 ? 'one' : left} more.` : `Right! ${why}`;
    if (left) return;
    task.querySelectorAll('button').forEach(b => { b.disabled = true; });
    if (then) task.querySelector('.mini > div').replaceWith(boardPicture(then).firstChild);
    next.disabled = false;
    next.focus();
  };
  const task = el('div', { className: 'lesson' }, el('p', {}, text), ...(cards ? [cardRow(cards)] : []),
    ...(rows ?? []).map(([name, cards]) => el('div', { className: 'hand' }, el('span', {}, name), cardRow(cards))),
    ...(tap ? [cardRow(tap, answer)] : []), ...(board ? [boardPicture(board, q && !choices && answer)] : []),
    ...(choices ? [el('div', { className: 'choices' }, ...choices.map(c => button(c.replace('*', ''), e => answer(e.currentTarget, c.endsWith('*')))))] : []), said);
  sheet(
    el('h2', {}, GAMES[id].title), el('p', { className: 'fine' }, `${q ? 'Try it' : 'How to play'}, ${at + 1} of ${steps.length}`), task, next,
    el('div', { className: 'choices' }, ...(at ? [button('Back', () => teach(id, rules, back, at - 1))] : []), ...(last ? [] : [button('Close', back)])),
  );
  reading = true;
  next.disabled = !!q;
  (q ? task.querySelector('button') : next).focus();
}

function choose(id) {
  const rules = myRules(id), { title, about, style } = { ...GAMES[id], ...GAMES[id].style?.(myRules(id)) };
  const fields = settingsFor(id, rules).map(([k, [label, values, , text]]) => {
    const pick = el('select', { name: k, onchange() {
      rules[k] = values[this.value];
      localStorage.setItem('rules-' + id, JSON.stringify(rules));
      if (k === 'style') { choose(id); sheetEl.querySelector('[name=style]').focus(); } // other settings apply now
    } },
      ...values.map((x, i) => el('option', { value: i, selected: x === rules[k] }, text(x))));
    return el('label', {}, label, pick);
  });
  const way = (name, about, onclick, className) => { const b = button(name, onclick, className); b.append(el('small', {}, about)); return b; };
  sheet(
    el('h2', {}, title), el('p', {}, about), button('New to this? Learn how to play', () => teach(id, rules, () => choose(id)), 'learn'),
    el('div', { className: 'fields' }, ...fields, nameField()),
    way('Play with the computer', 'Starts right away', () => { closeSheet(); start(newGame(id, myRules(id), true)); }, 'main'),
    way('Invite friends', 'Get a link to send them', () => hostTable(id)),
    way('Join an open table', 'Play with someone who is waiting online', () => findTables(id)),
    button('Back', closeSheet),
  );
}

function openInvite() {
  const [, id, code, host] = /^#(\w+)\.([a-z0-9]{10})\.([\w-]+)$/.exec(location.hash) ?? [];
  if (!Object.hasOwn(GAMES, id ?? '')) return;
  if (game) leave(); // this also clears the link, so the screen below can't be read from it again
  (function show() {
    sheet(
      el('h2', {}, GAMES[id].title), el('p', {}, 'You’ve been invited to a table.'), nameField(),
      button('Join the table', () => joinTable(id, code, host), 'main'), button('How to play', () => teach(id, null, show)), button('Not now', leave),
    );
  })();
}
addEventListener('hashchange', openInvite);

function resume() { // back to the game after a lesson, which may have hidden the end of a hand
  closeSheet();
  if (game?.view?.result && !game.locked && game.view.turn >= 0) drawResult(game);
}
$('menu').onclick = () => {
  if (!game.locked && game.view.result && game.view.turn >= 0) return drawResult(game); // the score sheet was dismissed
  sheet(
    el('h2', {}, game.title), el('p', {}, game.about), el('p', { className: 'fine' }, describe(game.id, game.rules)),
    button('Keep playing', closeSheet, 'main'), ...(game.order ? [button('Sort my cards for me', () => { closeSheet(); game.order = null; table.on.resize(); })] : []), button('How to play', () => teach(game.id, game.rules, resume)), ...(game.options.menu ?? []).map(m => button(m.label, () => { closeSheet(); play(m.move); })), button('Leave the table', leave),
  );
};
$('back').onclick = () => catalog();
$('full').hidden = !document.documentElement.requestFullscreen;
$('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();

table.on.resize = () => {
  if (!game) return drawCatalog();
  if (!game.view) return;
  layout(game, game.view);
  drawOptions(game);
};
catalog();
openInvite();

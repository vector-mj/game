// Catalog, seats and turn flow. One browser hosts and owns the real state; everyone else gets view().
import * as table from './table.js';
import * as tricks from './games/tricks.js';
import * as gin from './games/gin.js';
import * as bluff from './games/bluff.js';
import * as evil7 from './games/evil7.js';
import { scenes, cardName, SUITS } from './scenes.js';

const trickGame = (title, about, face) => ({ title, about, face, sizes: [4], engine: tricks, scene: scenes.trick });
const GAMES = {
  courtpiece: trickGame('Court Piece', 'Call trump, then win seven tricks.', 0),
  notrump: trickGame('No Trump', 'High cards win. Ace is lowest.', 12),
  notrumpace: trickGame('No Trump, Ace High', 'High cards win. Ace is highest.', 13),
  lownotrump: trickGame('Low No Trump', 'Low cards win. 2 is highest.', 1),
  lownotrumpace: trickGame('Low No Trump, Ace High', 'Ace is highest, then 2, 3, 4.', 39),
  gin: { title: 'Gin Rummy', about: 'Collect sets and runs, then knock.', face: 24, sizes: [2], engine: gin, scene: scenes.ginRummy },
  bluff: { title: 'Russian Bluff', about: 'Play face down. Lie if you dare.', face: 49, sizes: [3, 4, 5, 6], engine: bluff, scene: scenes.russianBluff },
  evil7: { title: 'Evil 7', about: 'Match the pile. Beware the sevens.', face: 6, sizes: [2, 3, 4, 5], engine: evil7, scene: scenes.evilSeven },
};
const BOTS = ['Emma', 'Oscar', 'Nora', 'Leo', 'Ruby'];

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
const newGame = (id, seats, host) => ({
  id, ...GAMES[id], seats, host, me: 0, state: null, view: null, lastN: null, locked: true,
  options: {}, picked: new Set(), queue: Promise.resolve(), step: 0, net: null, lobby: null,
});
const newSeats = size => Array.from({ length: size }, (_, i) => i ? computer(i) : { name: myName(), bot: false, user: null });
const namesOf = g => g.seats.map(s => s.name);

function start(g) { // host only
  game = g;
  g.lobby?.close();
  g.lobby = null;
  g.state = g.engine.setup(g.id, undefined, g.seats.length);
  clearPins();
  $('menu').hidden = false;
  publish(g);
}

const messageFor = (g, seat) => ({
  k: 'table', me: seat, seats: g.seats.map(({ name, bot }) => ({ name, bot })),
  view: g.state && g.engine.view(g.state, seat),
});

function publish(g) { // host only: show everyone the new state, then let a computer player move if it's their turn
  const step = ++g.step;
  g.seats.forEach((s, i) => { if (s.user && !s.bot) g.net?.send(messageFor(g, i), s.user); });
  if (!g.state) return;
  present(g, structuredClone(g.engine.view(g.state, g.me))).then(async () => {
    const seat = g.state.turn;
    if (!g.seats[seat].bot || g.state.result) return;
    await wait(650);
    if (g !== game || step !== g.step) return;
    g.engine.apply(g.state, seat, g.engine.bot(g.engine.view(g.state, seat), seat));
    publish(g);
  });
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
  if (fresh) {
    closeSheet();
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
  layout(g, v, fresh);
  drawOptions(g);
  await settle(fresh ? 3000 : 900);
  if (g !== game) return;
  g.locked = false;
  drawOptions(g);
  if (!v.result) return;
  await wait(v.result.shown ? 2800 : 600);
  if (g === game) drawResult(g);
}

// Seats run anticlockwise from you: 0 = you, .25 = right, .5 = opposite.
const RING = { 2: [0, .5], 3: [0, .3, .7], 4: [0, .25, .5, .75], 5: [0, .22, .41, .59, .78], 6: [0, .22, .36, .5, .64, .78] };
const place = g => seat => RING[g.seats.length][(seat - g.me + g.seats.length) % g.seats.length];

function layout(g, v, dealing) {
  const s = g.scene.draw(v, g.me, place(g), namesOf(g));
  g.mine = s.mine;
  table.arrange(s.zones, { stagger: dealing ? .035 : 0 });
  table.score(s.pad);
  table.coins(s.coins ?? {});
  clearPins();
  g.seats.forEach((seat, i) => {
    if (i === g.me) return;
    const tag = pin(el('div', { className: 'seat' }, seat.name), table.seatSpot(place(g)(i)));
    tag.classList.toggle('turn', v.turn === i && !v.result);
    if (g.scene.count) tag.append(el('small', { title: 'Cards left' }, ` ${v.hands[i].length}`));
    if (s.crown === i) tag.append(el('b', { title: 'Caller' }, ' ♛'));
  });
}

const pinned = new Set();
function pin(e, spot) { $('pins').append(e); pinned.add(e); table.pin(e, spot); return e; }
function clearPins() { pinned.forEach(table.unpin); pinned.clear(); }

// What you can do now. Every move is also a real button, which is what keyboards and screen readers use.
function drawOptions(g, say) {
  const o = g.options = g.locked || g.view.result ? {} : g.scene.options(g.view, g.me, namesOf(g), g.picked);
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
    const b = button(`${o.toggle ? (g.picked.has(c) ? 'Put back' : 'Pick') : 'Play'} ${cardName(c)}`, () => useCard(c, true));
    b.dataset.card = c;
    b.onfocus = () => table.liftCards(f => f === c || g.picked.has(f));
    b.onblur = () => table.liftCards(f => g.picked.has(f));
    return b;
  });
  $('moves').replaceChildren(...cardButtons, ...acts.filter(a => a[0]).map(a => a[1]));
  $('acts').replaceChildren(...acts.filter(a => !a[0]).map(a => a[1]));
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
table.on.drop = card => useCard(card, true);
table.on.tap = (card, pointer, zone) => {
  if (zone === 'me') useCard(card, pointer === 'mouse');
  else if (game?.options.taps?.[zone]) play(game.options.taps[zone]);
};

function drawResult(g) {
  const { title, text } = g.scene.result(g.view, g.me, namesOf(g)), over = g.view.phase === 'over';
  const again = () => { closeSheet(); over ? start(g) : play({ t: 'next' }); };
  sheet(
    el('h2', {}, title), el('p', {}, text),
    over && !g.host ? el('p', {}, `Waiting for ${g.seats[0].name} to start again.`) : button(over ? 'Play again' : 'Deal again', again, 'main'),
    button('Leave the table', leave),
  );
}

// ---------- playing online ----------
async function hostTable(id, size) {
  const g = game = newGame(id, newSeats(size), true);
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
    el('p', {}, warning || 'Friends can scan this or open your link. The computer plays any empty seat.'),
    el('img', { src: qr.createDataURL(5, 10), alt: 'QR code for the invite link', className: 'qr' }),
    seatList(g), el('label', { className: 'check' }, open, ' Let anyone join'),
    button('Start the game', () => { closeSheet(); start(g); }, 'main'), share, button('Leave the table', leave),
  );
}
const advertise = g => g.lobby?.post({ game: g.id, code: g.code, host: g.net.me, name: myName(), free: g.seats.filter(s => s.bot).length });
const seatList = g => el('ul', {}, ...g.seats.map((s, i) => el('li', {}, i === g.me ? `${s.name} (you)` : s.bot ? 'Computer' : s.name)));

async function joinTable(id, code, hostUser) {
  const g = game = newGame(id, [], false);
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
  const net = await openTable(code, Math.max(...g.sizes), {
    join(user) { if (user === hostUser) hello(); },
    leave(user) { if (user === hostUser) status('The host left', 'Wait here in case they come back, or leave the table.'); },
    message(msg, user) {
      if (user !== hostUser || g !== game) return; // only the host speaks for the table
      clearTimeout(slow);
      if (msg.k === 'full') return status('This table is full', 'Ask your friend to open another one.');
      if (msg.k !== 'table' || !Array.isArray(msg.seats) || !msg.seats[msg.me]) return;
      g.seats = msg.seats.map(s => ({ name: clean(s.name), bot: !!s.bot }));
      g.me = msg.me;
      $('menu').hidden = !msg.view;
      if (msg.view) {
        if (g.notice) closeSheet();
        g.notice = false;
        return present(g, msg.view);
      }
      sheet(el('h2', {}, g.title), el('p', {}, `Waiting for ${g.seats[0].name} to start.`), seatList(g), button('Leave the table', leave));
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
  const list = el('div'), note = el('p', {}, 'Looking for open tables. New ones appear here.');
  let lobby = null, open = true;
  const done = () => { if (open) lobby?.close(); open = false; };
  sheet(el('h2', {}, GAMES[id].title), note, list, button('Back', () => { done(); choose(id); }));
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
  catalog();
}
addEventListener('beforeunload', e => { if (game?.host && game.seats.some(s => s.user && !s.bot)) e.preventDefault(); });

// ---------- catalog and menus ----------
const sheetEl = $('sheet');
function sheet(...kids) { sheetEl.replaceChildren(...kids); if (!sheetEl.open) sheetEl.showModal(); }
function closeSheet() { if (sheetEl.open) sheetEl.close(); }
sheetEl.addEventListener('cancel', e => { if (game && !game.view) e.preventDefault(); }); // Escape must not strand you in a waiting room

function catalog() {
  game = null;
  $('menu').hidden = true;
  $('say').textContent = '';
  $('moves').replaceChildren();
  $('acts').replaceChildren();
  table.score(null);
  table.coins({});
  table.hot([]);
  table.dimCards(() => false);
  drawCatalog();
}

function drawCatalog() {
  clearPins();
  const narrow = table.isPortrait(), ids = Object.keys(GAMES), size = narrow ? 1.4 : 1.75, cols = narrow ? 2 : 4, rows = Math.ceil(ids.length / cols);
  const spots = ids.map((_, i) => [(i % cols - (cols - 1) / 2) * (narrow ? 2.45 : 2.15), ((i / cols | 0) - (rows - 1) / 2) * (narrow ? 2.4 : 3.05) + (narrow ? -.1 : .1)]);
  table.forget();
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

function choose(id) {
  const { title, about, sizes } = GAMES[id];
  const size = el('select', {}, ...sizes.map(n => el('option', { value: n, selected: n === 4 }, `${n} players`)));
  sheet(
    el('h2', {}, title), el('p', {}, about),
    ...(sizes.length > 1 ? [el('label', {}, 'At the table', size)] : []), nameField(),
    button('Play with the computer', () => { closeSheet(); start(newGame(id, newSeats(Number(size.value)), true)); }, 'main'),
    button('Invite friends', () => hostTable(id, Number(size.value))),
    button('Find an open table', () => findTables(id)),
    button('Back', closeSheet),
  );
}

function openInvite() {
  const [, id, code, host] = /^#(\w+)\.([a-z0-9]{10})\.([\w-]+)$/.exec(location.hash) ?? [];
  if (!Object.hasOwn(GAMES, id ?? '')) return;
  if (game) leave();
  sheet(
    el('h2', {}, GAMES[id].title), el('p', {}, 'You’ve been invited to a table.'), nameField(),
    button('Join the table', () => joinTable(id, code, host), 'main'), button('Not now', leave),
  );
}
addEventListener('hashchange', openInvite);

$('menu').onclick = () => {
  if (!game.locked && game.view.result) return drawResult(game); // the score sheet was dismissed
  sheet(
    el('h2', {}, game.title), el('p', {}, game.about),
    button('Keep playing', closeSheet, 'main'), button('Leave the table', leave),
  );
};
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

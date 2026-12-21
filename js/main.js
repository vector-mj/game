// Catalog, seats and turn flow. One browser hosts and owns the real state; everyone else gets view().
import * as table from './table.js';
import * as tricks from './games/tricks.js';
import * as gin from './games/gin.js';
import * as bluff from './games/bluff.js';
import * as liar from './games/liar.js';
import * as evil7 from './games/evil7.js';
import * as poker from './games/poker.js';
import * as go from './games/go.js';
import * as othello from './games/othello.js';
import * as tictactoe from './games/tictactoe.js';
import * as dots from './games/dots.js';
import * as sketch from './games/sketch.js';
import * as spy from './games/spy.js';
import * as chess from './games/chess.js';
import * as backgammon from './games/backgammon.js';
import { scenes, cardName, SUITS } from './scenes.js';
import { lessonFor, hasMore, position, isRight, others, yours } from './lessons.js';
import { setChips } from './chips.js';
import { goBoard, othelloBoard, on as boards } from './goban.js';
import { paper, icon, MARKS } from './paper.js';
import { chessBoard } from './chessboard.js';
import { backgammonBoard } from './backgammonboard.js';

// A setting: [label, choices, usual choice, how to write one, when it applies, which choices fit the settings above it]. "players" is how many sit down; the rest go to the rules.
const upTo = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const points = label => (values, usual) => [label, values, usual, n => `${n} points`];
const seatsFor = (from, to, usual, packs = () => 1, also = () => '') => ['Players', upTo(from, to), usual, n => `${n} players${also(n)}${packs(n) > 1 ? ', two packs' : ''}`];
const sitting = n => n < 3 ? '' : n % 2 ? ', each alone' : `, teams of ${n / 2}`;
const trickGame = (title, about, face) => ({ title, about, face, engine: tricks, scene: scenes.trick, settings: { players: seatsFor(2, 8, 4, tricks.packsFor, sitting), target: points('First to')([1, 3, 5, 7, 10, 15], 7) } });
const GAMES = {
  courtpiece: trickGame('Court Piece', 'Call trump, then win the most tricks.', 0),
  notrump: trickGame('No Trump', 'High cards win. Ace is lowest.', 12),
  notrumpace: trickGame('No Trump, Ace High', 'High cards win. Ace is highest.', 13),
  lownotrump: trickGame('Low No Trump', 'Low cards win. 2 is highest.', 1),
  lownotrumpace: trickGame('Low No Trump, Ace High', 'Ace is highest, then 2, 3, 4.', 39),
  gin: { title: 'Gin Rummy', about: 'Collect sets and runs, then knock.', face: 24, engine: gin, scene: scenes.ginRummy, settings: {
    players: seatsFor(2, 4, 2, undefined, n => `, ${gin.cardsFor(n)} cards each`), target: points('First to')([25, 50, 100, 150, 250], 100), knock: ['You can knock with', [10, 5, 0], 10, n => n ? `${n} points or less` : 'Gin only'],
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
  backgammon: { title: 'Backgammon', seats: 2, about: 'Race your checkers home.', group: 'backgammon', engine: backgammon, scene: scenes.backgammon, settings: {
    level: ['Computer plays', ['easy', 'normal', 'hard'], 'normal', x => ({ easy: 'Easy', normal: 'Normal', hard: 'Hard' })[x]],
    target: ['First to', [1, 3, 5, 7], 3, x => x === 1 ? '1 point' : `${x} points`],
    cube: ['Doubling', ['on', 'off'], 'on', x => ({ on: 'Allowed', off: 'Off' })[x], r => r.target > 1],
  } },
  go: { title: 'Go', seats: 2, about: 'Surround more of the board.', group: 'go', engine: go, scene: scenes.go, settings: {
    size: ['Board', [9, 13, 19], 9, n => `${n} × ${n}`], level: ['Computer plays', ['easy', 'normal', 'hard'], 'normal', x => ({ easy: 'Easy', normal: 'Normal', hard: 'Hard, thinks longer' })[x]],
    black: ['You play', ['host', 'guest', 'random'], 'host', x => ({ host: 'Black, moves first', guest: 'White', random: 'Either, at random' })[x]],
    komi: ['White’s bonus (komi)', [.5, 5.5, 6.5, 7.5], 7.5, n => `${n} points`], handicap: ['Black’s head start', [0, 2, 3, 4, 5], 0, n => n ? `${n} stones` : 'None'],
  } },
  othello: { title: 'Othello', seats: 2, about: 'Trap discs and flip them.', group: 'othello', engine: othello, scene: scenes.othello, settings: {
    level: ['Computer plays', ['easy', 'normal', 'hard'], 'normal', x => ({ easy: 'Easy', normal: 'Normal', hard: 'Hard' })[x]],
    black: ['You play', ['host', 'guest', 'random'], 'host', x => ({ host: 'Black, moves first', guest: 'White', random: 'Either, at random' })[x]],
  } },
  tictactoe: { title: 'Tic-Tac-Toe', about: 'Draw your marks in a row.', group: 'paper', engine: tictactoe, scene: scenes.ticTacToe, settings: {
    players: seatsFor(2, 8, 2), size: ['Board', [3, 4, 5, 6, 8, 10, 15], 3, n => `${n} × ${n}`, null, (n, r) => n > r.players],
    row: ['To win', ['auto', 3, 4, 5], 'auto', (n, r) => n === 'auto' ? `Usual: ${tictactoe.usualRow(r)} in a row` : `${n} in a row`, r => r.size > 3, (n, r) => n === 'auto' || (n <= r.size && n !== tictactoe.usualRow(r))],
    level: ['Computer plays', ['easy', 'normal', 'hard'], 'normal', x => ({ easy: 'Easy', normal: 'Normal', hard: 'Hard' })[x]],
    first: ['Who starts', ['host', 'random'], 'host', x => ({ host: 'You, then in turn', random: 'Anyone, then in turn' })[x]], rounds: ['Rounds', [1, 3, 5, 9], 5, String],
  } },
  dots: { title: 'Dots and Boxes', about: 'Close a box and draw again.', group: 'paper', engine: dots, scene: scenes.dots, settings: {
    players: seatsFor(2, 8, 2), size: ['Paper', [3, 4, 5, 8, 12, 20], 5, n => `${{ 3: 'Tiny', 4: 'Small', 5: 'Medium', 8: 'Large', 12: 'Giant', 20: 'Huge' }[n]}, ${n} × ${n}`, null, (n, r) => n * n >= r.players * 3],
    level: ['Computer plays', ['easy', 'normal', 'hard'], 'normal', x => ({ easy: 'Easy', normal: 'Normal', hard: 'Hard' })[x]],
    first: ['Who starts', ['host', 'random'], 'host', x => ({ host: 'You', random: 'Anyone' })[x]],
  } },
  sketch: { title: 'Draw and Guess', about: 'One draws, the others guess the word.', group: 'paper', people: true, least: () => 2, engine: sketch, scene: scenes.sketch, settings: {
    players: seatsFor(2, 12, 8), rounds: ['Everyone draws', [1, 2, 3, 4, 5], 2, n => ['', 'Once', 'Twice'][n] ?? `${n} times`], seconds: ['Time to draw', [40, 60, 80, 100, 120, 180], 80, n => `${n} seconds`],
    words: ['Words', ['easy', 'mixed', 'hard'], 'mixed', x => ({ easy: 'Easy', mixed: 'Easy and hard', hard: 'Hard' })[x]], hints: ['Letters as hints', ['on', 'off'], 'on', x => ({ on: 'Yes', off: 'No' })[x]],
  }, how: [
    'Everyone plays on their own phone or computer. You take turns drawing.',
    'When it’s your turn, choose one of three words and draw it on the paper with your finger, a pen or the mouse. Don’t write letters or say the word!',
    'The others watch your picture grow and type what they think it is. Spelling has to be right, but the game tells you when you’re very close.',
    'From halfway through the time, some letters of the word appear, one by one.',
    'A right guess is worth 5 to 10 points: the faster, the more. The first one to get it earns 2 extra. Whoever draws gets the average of what all the others got, so draw clearly.',
    'When everyone has drawn as often as you agreed, the most points win.',
  ] },
  chess: { title: 'Chess', seats: 2, about: 'Trap the other king.', group: 'chess', engine: chess, scene: scenes.chess, settings: {
    level: ['Computer plays', ['easy', 'normal', 'hard'], 'normal', x => ({ easy: 'Easy', normal: 'Normal', hard: 'Hard' })[x]],
    white: ['You play', ['host', 'guest', 'random'], 'host', x => ({ host: 'White', guest: 'Black', random: 'Either' })[x]],
  } },
  spy: { title: 'Spy', about: 'Spot who’s faking it.', group: 'spy', people: true, least: r => 2 * r.spies + 1, engine: spy, scene: scenes.spy, settings: { // people: no computer players, so everyone joins with their own phone
    players: seatsFor(3, 12, 5), spies: ['Spies', upTo(1, 5), 1, n => n === 1 ? '1 spy' : `${n} spies`, null, (n, r) => n <= spy.mostSpies(r.players)],
    minutes: ['Time to talk', [1, 2, 3, 5, 8, 10, 15, 20, 30], 5, n => n === 1 ? '1 minute' : `${n} minutes`],
  }, how: [
    'Everyone plays on their own phone and talks out loud, in one room or on a call.',
    'You all get the same secret word, except the spies. They only know that they’re spies.',
    'Take turns asking and answering questions about the word. Show the others that you know it, without helping the spies.',
    'When the time is up, or when the host calls it, everyone votes for who they think the spies are. At the same moment, each spy can guess the word.',
    'The players win if every spy gets more votes than anyone else. The spies win if one of them guesses the word, or if they aren’t all found.',
  ] },
};
const BOARDS = { go: goBoard, othello: othelloBoard, tictactoe: paper, dots: paper, sketch: paper, chess: chessBoard, backgammon: backgammonBoard };
const GROUPS = { cards: ['Card Games', 'Eight classics.'], holdem: [GAMES.holdem.title, 'Win every chip.'], chess: [GAMES.chess.title, GAMES.chess.about], backgammon: [GAMES.backgammon.title, GAMES.backgammon.about], go: [GAMES.go.title, 'Surround more space.'], othello: [GAMES.othello.title, GAMES.othello.about], paper: ['Paper Games', 'Draw, guess, Xs and Os.'], spy: [GAMES.spy.title, GAMES.spy.about] };
const CARD_GAMES = Object.keys(GAMES).filter(id => !GAMES[id].group);
const BOTS = ['Emma', 'Oscar', 'Nora', 'Leo', 'Ruby', 'Max', 'Alice'];

// Settings are remembered for next time. Anything that isn't one of the choices falls back to the usual one.
const choices = ([, values, , , , fits], rules) => fits ? values.filter(x => fits(x, rules)) : values;
function tidy(id, rules) {
  const out = {};
  for (const [k, setting] of Object.entries(GAMES[id].settings)) { const fit = choices(setting, out); out[k] = [rules?.[k], setting[2], ...fit].find(x => fit.includes(x)); }
  return out;
}
function myRules(id) { try { return tidy(id, JSON.parse(localStorage.getItem('rules-' + id))); } catch { return tidy(id); } }
const settingsFor = (id, rules) => Object.entries(GAMES[id].settings).filter(([, [, , , , when]]) => !when || when(rules));
const describe = (id, rules) => settingsFor(id, rules).map(([k, [label, , , text]]) => `${label}: ${text(rules[k], rules)}`).join(' · ');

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
  id, ...GAMES[id], ...GAMES[id].style?.(rules), rules, host, seats: host ? newSeats(rules.players ?? GAMES[id].seats ?? 4) : [], me: 0, state: null, view: null, lastN: null, locked: true,
  options: {}, picked: new Set(), queue: Promise.resolve(), step: 0, net: null, lobby: null,
});
const newSeats = size => Array.from({ length: size }, (_, i) => i ? computer(i) : { name: myName(), bot: false, user: null });
const namesOf = g => g.seats.map(s => s.name);

function start(g) { // host only
  game = g;
  g.lobby?.close();
  g.lobby = null;
  g.out = false;
  if (g.people) g.seats = g.seats.filter(s => !s.bot); // nobody sits in the empty chairs
  const { players, ...rules } = g.rules;
  g.state = g.engine.setup(g.id, undefined, g.seats.length, rules);
  clearPins();
  $('menu').hidden = false;
  publish(g);
}

const later = (g, then) => g.queue = g.queue.then(() => { if (g === game) then(); }).catch(e => console.error(e)); // after whatever is still being shown
const reopen = g => later(g, () => { // back to the waiting room, so people can come and go between rounds
  g.state = g.view = null;
  g.seats = g.seats.filter(s => !s.bot);
  while (g.seats.length < g.rules.players) g.seats.push(computer(g.seats.length));
  publish(g);
  drawRoom(g);
});

const messageFor = (g, seat) => ({
  k: 'table', me: seat, rules: g.rules, seats: g.seats.map(({ name, bot }) => ({ name, bot })),
  view: g.state && g.engine.view(g.state, seat),
});

const here = g => g === game || (g === game?.lesson?.paused && !!g.net); // at the table, or in a lesson while friends play on

function publish(g) { // host only: show everyone the new state, then let a computer player move if it's their turn
  const step = ++g.step;
  if (g.state) g.engine.here?.(g.state, g.seats.map(s => !s.bot));
  g.seats.forEach((s, i) => { if (s.user && !s.bot) g.net?.send(messageFor(g, i), s.user); });
  if (!g.state) return;
  present(g, structuredClone(g.engine.view(g.state, g.me))).then(async () => {
    const seat = g.state.turn, stale = () => !here(g) || step !== g.step;
    if (stale()) return;
    if (seat < 0) { // nobody has a decision: give everyone time to look, then move on
      await wait(g.scene.pause(g.state));
      return stale() || act(g, seat, { t: 'next' });
    }
    if (!g.seats[seat].bot || g.state.result) return;
    const [move] = await Promise.all([g.engine.bot(g.engine.view(g.state, seat), seat), wait(g.scene.think ?? 650)]);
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
  if (g.lesson) return answer(g, move);
  if (!g.scene.studio) {
    g.locked = true;
    g.picked.clear();
    drawOptions(g);
  }
  if (g.host) act(g, g.me, move);
  else g.net.send({ k: 'move', move }, g.hostUser);
  return true;
}

// ---------- drawing a view ----------
const present = (g, v) => {
  if (v.left !== undefined) v.ends = Date.now() + v.left; // by this device's own clock
  return g.queue = g.queue.then(() => { if (g === game) return show(g, v); g.missed = v; }).catch(e => console.error(e)); // missed: while you were in a lesson
};

async function show(g, v) {
  const prev = g.view, fresh = v.round !== prev?.round || (prev.result && !v.result);
  if (g.scene.studio) return showStudio(g, v, fresh);
  const n = v.last?.n ?? null, flash = !fresh && n !== g.lastN && g.scene.flash?.(v, prev, namesOf(g), g.me);
  if (fresh || n !== g.lastN || v.turn !== prev.turn) g.picked.clear(); // someone reconnecting doesn't make you pick again
  g.view = v;
  g.lastN = n;
  g.locked = true;
  if (fresh || prev?.phase === 'trump') g.order = null; // new cards: sorted for you until you move one
  if (fresh) {
    if (!g.notice && (!g.out || v.round === 1)) { g.out = false; closeSheet(); }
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
  if (g.lesson) return; // the coach decides when it's your move
  g.locked = false;
  drawOptions(g);
  if (g.options.paper?.suspects && v.phase !== prev?.phase) drawPaper(g); // the vote opens by itself
  const end = v.result && g.scene.result(v, g.me, namesOf(g));
  if (!end || (end.watch && g.out)) return;
  await wait(v.result.shown ? 2800 : 600);
  if (g === game) drawResult(g);
}

// Seats run anticlockwise from you: 0 = you, .25 = right, .5 = opposite.
const RING = { 2: [0, .5], 3: [0, .3, .7], 4: [0, .25, .5, .75], 5: [0, .22, .41, .59, .78], 6: [0, .22, .36, .5, .64, .78], 7: [0, .2, .32, .44, .56, .68, .8], 8: [0, .19, .3, .4, .5, .6, .7, .81] };
const ring = n => RING[n] ?? Array.from({ length: n }, (_, i) => i && .18 + (i - 1) * .64 / (n - 2));
const place = g => seat => ring(g.seats.length)[(seat - g.me + g.seats.length) % g.seats.length];

function layout(g, v, dealing) {
  table.setStage(!g.scene.board ? 'cards' : g.scene.board === true ? 'board' : g.scene.board);
  document.body.dataset.game = g.id;
  document.body.classList.toggle('board', !!g.scene.board);
  $('back').hidden = true;
  const s = g.scene.draw(v, g.me, place(g), namesOf(g)), teams = g.scene.teams?.(g.seats.length);
  if (g.order) s.mine.sort((a, b) => (g.order.indexOf(a) + 1 || 99) - (g.order.indexOf(b) + 1 || 99)); // your own order, new cards last
  g.mine = s.mine;
  table.arrange(s.zones, { stagger: dealing ? s.stagger ?? .035 : 0 });
  setChips(s.chips ?? [], s.sweep);
  setBoard(s.board ?? null, g.id);
  table.coins(s.coins ?? {});
  clearPins();
  if (!g.scene.studio) $('studio').hidden = true;
  if (s.score) { // in a corner, or where there's room on the table when the screen is tall
    const card = scoreCard(s.score, teams), at = s.scoreAt ?? (g.seats.length > 4 ? [0, 1.9] : null);
    if (table.isPortrait() && teams && g.seats.length < 5) { card.classList.add('hangs'); pin(card, table.seatSpot(.75)); } // hangs below the name on the left
    else if (table.isPortrait() && at) pin(card, [at[0], .03, at[1]]);
    else { card.classList.add('corner'); $('pins').append(card); pinned.add(card); }
  }
  if (s.clock) { tick(); pin(clock, s.clock); }
  g.seats.forEach((seat, i) => {
    if (i === g.me || s.spots === null) return;
    const tag = pin(el('div', { className: 'seat' }, seat.name), s.spots?.[i] ?? table.seatSpot(place(g)(i)));
    tag.classList.toggle('turn', v.turn === i && !v.result);
    if (teams) tag.classList.add((i - g.me) % 2 ? 'theirs' : 'ours');
    if (g.scene.tag) tag.append(el('small', {}, ` ${g.scene.tag(v, i, g.me)}`));
    if (s.crown === i) tag.append(el('b', { title: 'King' }, ' ♛'));
  });
  return s;
}

// ---------- Draw and Guess: the page, and everything around it ----------
const pen = { batch: [], timer: 0 };
async function showStudio(g, v, fresh) {
  if (fresh && !g.notice) closeSheet();
  if (g.ink?.round !== v.round) { g.ink = { round: v.round, ops: [] }; pen.batch = []; }
  v.ops = g.ink.ops;
  Object.assign(g, { view: v, locked: false });
  layout(g, v);
  drawOptions(g);
  drawStudio(g, v);
  if (!v.result) return;
  await wait(600);
  if (g === game && g.view === v) drawResult(g);
}
function drawStudio(g, v) {
  const s = g.scene.studio(v, g.me, namesOf(g)), talk = $('talk'), guess = $('guess'), input = guess.elements[0], typed = guess.hidden;
  $('studio').hidden = false;
  $('task').replaceChildren(s.letters ? el('p', { className: 'letters', ariaLabel: `A word with ${s.letters.filter(c => c === null || /[a-z]/i.test(c)).length} letters: ${s.letters.map(c => c ?? 'blank').join(' ')}` }, ...s.letters.map(c => el('span', { className: c === ' ' ? 'gap' : '' }, c ?? '_')))
    : el('p', {}, s.task), ...(s.clock ? [clock] : []));
  if (s.clock) tick();
  $('choose').replaceChildren(...(s.words ?? []).map((w, i) => button(w, () => play({ t: 'pick', word: i }))));
  $('choose').hidden = !s.words;
  guess.hidden = !s.guesses;
  input.placeholder = s.tip;
  if (s.guesses && typed) { input.value = ''; if (matchMedia('(pointer: fine)').matches && !sheetEl.open) input.focus(); }
  $('kit').hidden = !s.draws;
  if (Number(talk.dataset.round) !== v.round) { talk.replaceChildren(); talk.dataset.round = v.round; talk.dataset.last = 0; }
  for (const t of s.talk) if (t.id > talk.dataset.last) { talk.append(el('li', { className: t.is }, t.text)); talk.dataset.last = t.id; }
  while (talk.children.length > 30) talk.firstChild.remove();
  talk.scrollTop = talk.scrollHeight;
  $('folk').replaceChildren(el('li', { className: 'head' }, s.page), ...s.folk.map(f => el('li', { className: `${f.draws ? 'draws' : ''} ${f.got ? 'got' : ''} ${f.away ? 'away' : ''}` },
    el('span', {}, f.draws ? '✎ ' : f.got ? '✓ ' : '', f.name), el('b', {}, String(f.score)), ...(f.gain ? [el('i', {}, `+${f.gain}`)] : []))));
}
$('guess').onsubmit = e => {
  e.preventDefault();
  const input = e.target.elements[0];
  if (play({ t: 'guess', text: input.value.trim() })) input.value = '';
};
{ // the pencil case
  const tool = paper.tool, pick = (key, value) => { tool[key] = value; mark(); }, all = [];
  const add = (key, value, name, className, style = '') => { const b = button('', () => pick(key, value), className); b.ariaLabel = b.title = name; b.style = style; all.push([b, key, value]); return b; };
  const mark = () => all.forEach(([b, key, value]) => { b.ariaPressed = tool[key] === value; });
  $('kit').append(
    el('div', { className: 'colors' }, ...sketch.COLORS.map((c, i) => add('color', i, sketch.COLOR_NAMES[i], 'color', `--c: ${c}`)), add('color', sketch.RUBBER, 'Rubber', 'color rubber', '--c: #f2a0a0')),
    el('div', { className: 'tools' }, ...['Thin', 'Medium', 'Thick'].map((name, i) => add('size', i, name, 'size', `--s: ${[5, 11, 20][i]}px`)), button('Undo', () => boards.ink(['u'])), button('Clear', () => boards.ink(['c']))),
  );
  mark();
}
boards.ink = op => { // a piece of your own picture: on your page at once, and to the others a few times a second
  const g = game, v = g?.view;
  if (v?.phase !== 'draw' || v.drawer !== g.me || !g.ink) return;
  if (op[0] === 'u' && !g.ink.ops.length) return;
  g.ink.ops.push(op);
  paper.wake();
  const last = pen.batch.at(-1);
  if (op[0] === 'm' && last && last[0] !== 'u' && last[0] !== 'c' && last.length < 400) last.push(...op.slice(1)); else pen.batch.push([...op]);
  pen.timer ||= setTimeout(() => {
    pen.timer = 0;
    const ops = pen.batch.splice(0);
    if (!ops.length || !here(g)) return;
    if (g.host) passOn(g, g.me, v.round, ops); else g.net.send({ k: 'ink', round: v.round, ops }, g.hostUser);
  }, 90);
};
function passOn(g, seat, round, ops) { // host only
  const at = g.state?.ink?.length;
  if (!g.engine.draw?.(g.state, seat, round, ops)) return;
  g.seats.forEach((s, i) => { if (s.user && !s.bot && i !== seat) g.net?.send({ k: 'ink', round, at, ops }, s.user); });
  if (seat !== g.me) takeInk(g, { round, at, ops });
}
function takeInk(g, { round, at, ops }) { // false: a piece is missing
  if (g.ink?.round === round && g.ink.ops.length === at) g.ink.ops.push(...ops);
  else if (at === 0) g.ink = { round, ops };
  else return false;
  if (g !== game || g.view?.round !== round) return true;
  g.view.ops = g.ink.ops;
  setBoard(g.scene.draw(g.view, g.me).board, g.id);
  return true;
}

const clock = el('div', { className: 'clock', role: 'timer' });
function tick() {
  const left = Math.max(0, Math.ceil((game.view.ends - Date.now()) / 1000));
  clock.textContent = `${left / 60 | 0}:${String(left % 60).padStart(2, '0')}`;
}
setInterval(() => { if (clock.isConnected && game?.view) tick(); }, 250);

function scoreCard({ title, rows, turn }, teams) { // a row is [name, value, whose mark to show]
  const card = el('div', { className: teams ? 'score teams' : 'score' }, ...(title ? [el('b', {}, title)] : []),
    ...rows.flatMap(([name, value, mark], i) => [el('span', { className: teams ? i ? 'theirs' : 'ours' : i === turn ? 'now' : '' }, ...(mark === undefined ? [] : [el('img', { src: icon(mark), alt: `${MARKS[mark]}, ` })]), name), el('span', { className: 'n' }, String(value))]));
  if (!teams) card.style.gridTemplateColumns = `repeat(${rows.length > 3 ? 4 : 2}, auto)`; // a big table gets two players to a line
  return card;
}

function setBoard(spec, id) { for (const b of new Set(Object.values(BOARDS))) b.setBoard(b === BOARDS[id] ? spec : null); }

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
  $('acts').replaceChildren(...(o.paper ? [button(o.paper.label, () => drawPaper(g))] : []), ...acts.filter(a => !a[0]).map(a => a[1]), ...(o.slider ? amount(o.slider) : []));
  for (const b of new Set(Object.values(BOARDS))) b.aim(o.stone === undefined || b !== BOARDS[g.id] ? null : cards, o.stone, [...g.picked][0], o.to);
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

function drawPaper(g) {
  const { title, text, suspects, most, guess } = g.options.paper;
  if (!suspects) return sheet(el('h2', {}, title), el('p', {}, text), button('Hide it', closeSheet, 'main'));
  const chosen = new Set(), boxes = new Map(suspects.map(({ seat }) => [seat, el('input', { type: 'checkbox', onchange() {
    if (!chosen.delete(seat)) chosen.add(seat);
    if (chosen.size > most) { const [first] = chosen; chosen.delete(first); boxes.get(first).checked = false; }
    vote.textContent = chosen.size ? 'Vote' : 'Vote for nobody';
  } })]));
  const word = el('select', {}, el('option', { value: '' }, 'I don’t know'), ...Object.entries(spy.WORDS).map(([label, words]) => el('optgroup', { label }, ...words.map(w => el('option', {}, w)))));
  const vote = button('Vote for nobody', () => {
    const move = { t: 'vote', seats: [...chosen], ...(guess && word.value && { word: word.value }) };
    later(g, () => { if (play(move)) closeSheet(); }); // other votes may be arriving just now
  }, 'main');
  sheet(
    el('h2', {}, title), el('p', {}, text), el('div', { className: 'fields' }, ...suspects.map(({ name, seat }) => el('label', { className: 'check' }, boxes.get(seat), name))),
    ...(guess ? [el('label', {}, 'You’re a spy. What’s the word?', word)] : []), vote,
  );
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
    const again = g.picked.has(card); // the same one again puts it back
    g.picked.clear();
    if (!again) g.picked.add(card);
  }
  drawOptions(g);
  return false;
}
boards.point = (at, sure) => useCard(at, sure || game.options.stone === 0 || game.options.now);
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
  const again = () => { closeSheet(); over ? (g.people ? reopen : start)(g) : play({ t: 'next' }); };
  sheet(
    el('h2', {}, title), el('p', {}, text),
    over && !g.host ? el('p', {}, `Waiting for ${g.seats[0].name} to start again.`) : button(over ? 'Play again' : 'Deal again', again, 'main'),
    button('Leave the table', leave),
  );
}

// ---------- playing online ----------
// The phone app serves this page to the phones around it and passes their messages on, with no internet. Its lan.json says so.
let nearby = null;
fetch('lan.json').then(r => r.json()).then(j => { if (j.port) nearby = j; }, () => {});
const inApp = () => !!nearby && ['127.0.0.1', 'localhost'].includes(location.hostname);
const onWifi = () => !!nearby && !inApp(); // this page came from a friend's phone, so tables go through it

async function hostTable(id, anyone = false, wifi = onWifi()) {
  const g = game = newGame(id, myRules(id), true), size = g.seats.length;
  g.wifi = wifi;
  stayAwake();
  sheet(el('h2', {}, 'Setting up your table'), el('p', {}, 'One moment.'), button('Cancel', leave));
  const { newCode } = await import('./net.js'), { openTable } = await import(wifi ? './wifi.js' : './net.js');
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
        changed();
        if (g.state?.ink) g.net.send({ k: 'ink', round: g.state.round, at: 0, ops: g.state.ink }, user);
        return;
      }
      const seat = g.seats.findIndex(s => s.user === user && !s.bot);
      if (msg.k === 'ink' && g.state && seat >= 0) return passOn(g, seat, msg.round, msg.ops);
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
  const lan = g.wifi && inApp() && await fetch('lan.json').then(r => r.json()).catch(() => ({})); // the hotspot may have come on since
  const site = !inApp() ? location.origin + location.pathname : g.wifi ? `http://${lan.ips?.[0]}:${lan.port}/` : 'https://vector-mj.github.io/game/';
  const link = `${site}#${g.id}.${g.code}.${g.net.me}`;
  const { default: qrcode } = await import('../vendor/qr.js');
  if (g !== game || g.state) return;
  if (lan && !lan.ips?.length) return sheet(el('h2', {}, g.title), el('p', {}, 'Turn on Wi-Fi or your hotspot, so the phones around you can reach yours.'), button('Try again', () => drawRoom(g), 'main'), button('Leave the table', leave));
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
  const people = g.seats.filter(s => !s.bot).length, missing = (g.least?.(g.rules) ?? 0) - people;
  const go = button(missing > 0 ? `Waiting for ${missing} more` : g.people ? `Start with ${people} players` : 'Start the game', () => { closeSheet(); start(g); }, 'main');
  go.disabled = missing > 0;
  const open = el('input', { type: 'checkbox', checked: !!g.lobby, onchange: async () => {
    if (!open.checked) { g.lobby?.close(); g.lobby = null; return; }
    g.lobby = (await import('./net.js')).openLobby();
    advertise(g);
  } });
  advertise(g);
  sheet(
    el('h2', {}, g.title),
    el('p', {}, warning || `${g.wifi ? 'Friends on this Wi-Fi or your hotspot scan this code with their camera. No internet needed.' : 'Send friends the link, or let them scan this code.'} They join you here, then you start. ${g.people ? 'Everyone needs their own phone.' : 'The computer plays any empty seat.'}`),
    el('img', { src: qr.createDataURL(5, 10), alt: 'QR code for the invite link', className: 'qr' }),
    seatList(g),
    ...(g.people || g.wifi ? [] : [el('label', { className: 'check' }, open, el('span', {}, 'Let anyone join', el('small', {}, 'Lists your table under “Join an open table” for everyone.')))]), // strangers couldn't talk to each other
    el('p', { className: 'fine' }, describe(g.id, g.rules)),
    go, share, button('Leave the table', leave),
  );
}
const advertise = g => g.lobby?.post({ game: g.id, code: g.code, host: g.net.me, name: myName(), free: g.seats.filter(s => s.bot).length });
const seatList = g => el('ul', {}, ...g.seats.map((s, i) => el('li', {}, i === g.me ? `${s.name} (you)` : s.bot ? (g.people ? 'Empty seat' : 'Computer') : s.name)));

async function joinTable(id, code, hostUser) {
  const g = game = newGame(id, myRules(id), false);
  g.hostUser = hostUser;
  stayAwake();
  const status = (title, text) => {
    if (!here(g)) return;
    if (g !== game) endLesson(game);
    g.notice = true;
    sheet(el('h2', {}, title), el('p', {}, text), button('Leave the table', leave));
  };
  status('Finding the table', 'This can take a few seconds.');
  const slow = setTimeout(() => status('Still looking', 'Ask your friend to keep the game open on their screen.'), 20000);
  let asked = 0;
  const hello = () => g.net?.send({ k: 'hello', name: myName() }, hostUser);
  const { openTable } = await import(onWifi() ? './wifi.js' : './net.js');
  const net = await openTable(code, 12, { // the host keeps to the real number of seats
    join(user) { if (user === hostUser) hello(); },
    leave(user) { if (user === hostUser) status('The host left', 'Wait here in case they come back, or leave the table.'); },
    message(msg, user) {
      if (user !== hostUser || !here(g)) return; // only the host speaks for the table
      clearTimeout(slow);
      if (msg.k === 'full') return g.people ? status('You can’t sit down yet', 'They’re in the middle of a round, or every seat is taken. Open the link again when the round is over.') : status('This table is full', 'Ask your friend to open another one.');
      if (msg.k === 'ink') {
        if (g.engine.readable?.(msg.ops, 1e5) && !takeInk(g, msg) && Date.now() - asked > 1500) { asked = Date.now(); hello(); } // the host then sends all of it
        return;
      }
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
      later(g, () => {
        g.view = null;
        sheet(el('h2', {}, g.title), el('p', {}, `Waiting for ${g.seats[0].name} to start.`), seatList(g), el('p', { className: 'fine' }, describe(id, g.rules)), button('Leave the table', leave));
      });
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

// In Spy people mostly talk, and in Draw and Guess they mostly watch, so nobody touches their screen. A phone that goes to sleep drops out of the table.
let awake = null;
function stayAwake() {
  if (!game?.people || document.hidden) return;
  navigator.wakeLock?.request('screen').then(lock => { awake?.release(); awake = lock; if (!game?.people) lock.release(); }, () => {}); // refused when the battery is low
}
document.addEventListener('visibilitychange', stayAwake);

function leave() {
  const g = game?.lesson?.paused ?? game;
  awake?.release();
  g?.net?.close();
  g?.lobby?.close();
  if (location.hash) history.replaceState(null, '', location.pathname);
  closeSheet();
  catalog(g && !GAMES[g.id].group ? 'cards' : null);
}
addEventListener('beforeunload', e => { const g = game?.lesson?.paused ?? game; if (g?.host && g.seats.some(s => s.user && !s.bot)) e.preventDefault(); });

// ---------- catalog and menus ----------
const sheetEl = $('sheet');
function sheet(...kids) { sheetEl.replaceChildren(...kids); if (!sheetEl.open) sheetEl.showModal(); }
function closeSheet() { if (sheetEl.open) sheetEl.close(); }
sheetEl.addEventListener('cancel', e => { if (game && !game.view) e.preventDefault(); }); // Escape must not strand you in a waiting room

let group = null; // which part of the catalog is open: null is the front page
function catalog(which = null) {
  game = null;
  closeCoach();
  group = which;
  $('back').hidden = !which;
  $('studio').hidden = true;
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
  const tall = table.isPortrait(), size = tall ? .74 : 1, k = size / 1.6, scale = tall ? .25 : .32, cols = tall ? 2 : 4;
  const spots = Object.fromEntries(Object.keys(GROUPS).map((id, i) => [id, [(i % cols - (cols - 1) / 2) * (tall ? innerWidth / innerHeight * 5.44 : 2.25), (i / cols | 0) * (tall ? 2.14 : 3.5) - (tall ? 3.1 : 1.8)]]));
  const { cards: [cx, cz], holdem: [px, pz], go: [gx, gz], othello: [ox, oz], paper: [tx, tz], spy: [sx, sz], chess: [hx, hz], backgammon: [bx, bz] } = spots;
  table.arrange([
    { id: 'fan', cards: [10, 24, 38, 51, 26], pose: i => table.fan(cx, cz - .1, i, 5, size) },
    { id: 'aces', cards: [0, 13], pose: i => table.fan(px - .3 * k, pz - .1, i, 2, size) },
    { id: 'spies', cards: [null, 23, null], pose: i => (i === 1 ? table.faceUp : table.stack)(sx + (i - 1) * .7 * size, sz, 0, i === 1 ? 2 : size, size) },
  ]);
  setChips([['a', .55, .25, 1500], ['b', 1, -.2, 575], ['c', .95, .75, 180]].map(([id, x, z, n]) => ({ id, at: [px + x * k * 1.15, pz + z * k * 1.15], n })));
  const cells = Array(81).fill(0);
  [[2, 2], [6, 3], [4, 5], [3, 6], [5, 6], [2, 4]].forEach(([x, y]) => { cells[y * 9 + x] = 1; });
  [[6, 2], [2, 6], [5, 5], [6, 5], [3, 2], [6, 7]].forEach(([x, y]) => { cells[y * 9 + x] = 2; });
  goBoard.setBoard({ size: 9, cells, last: -1, at: [gx, gz + .05], scale });
  const discs = Array(64).fill(0);
  [[3, 2], [2, 3], [3, 3], [3, 4], [5, 4], [4, 5]].forEach(([x, y]) => { discs[y * 8 + x] = 1; });
  [[4, 2], [4, 3], [5, 3], [2, 4], [4, 4], [3, 5]].forEach(([x, y]) => { discs[y * 8 + x] = 2; });
  othelloBoard.setBoard({ size: 8, cells: discs, last: -1, at: [ox, oz + .05], scale });
  paper.setBoard({ size: 3, cells: [1, 0, 2, 0, 1, 2, 2, 0, 1], last: -1, line: [0, 4, 8], round: 1, at: [tx, tz + .05], scale });
  backgammonBoard.setBoard({ men: [backgammon.lay([24, 2], [13, 4], [8, 3], [6, 4], [5, 2]), backgammon.START()], white: true, at: [bx, bz + .05], scale });
  chessBoard.setBoard({ cells: chess.read('r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R').cells, check: -1, mine: 1, at: [hx, hz + .05], scale });
  Object.entries(GROUPS).forEach(([id, [title, about]]) => {
    const b = pin(button('', () => id === 'cards' ? catalog('cards') : id === 'paper' ? paperGames() : choose(id), 'pick big'), [spots[id][0], 0, spots[id][1] + (tall ? .42 : .3)]);
    b.append(el('span', {}, title, el('small', {}, about)));
  });
}

function drawCatalog() {
  clearPins();
  table.forget();
  setChips([]);
  setBoard(null);
  for (const b of Object.values(BOARDS)) b.aim(null);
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

// ---------- lessons: a real game with prepared cards, and a coach who explains every move ----------
const coach = $('coach');
function learn(id, rules, back, more = false) { // back: where to go afterwards. Without it, back to the game you were in
  const { title, how } = GAMES[id];
  if (how) return sheet(el('h2', {}, title), ...how.map(text => el('p', {}, text)), button('Back', back ?? closeSheet, 'main')); // learned faster by reading
  const paused = game, lesson = lessonFor(id, rules, more), g = newGame(id, lesson.rules, true);
  closeSheet();
  clearPins();
  game = g;
  g.lesson = { ...lesson, more, at: -1, run: 0, paused, back };
  $('menu').hidden = $('back').hidden = true;
  coach.hidden = false;
  makeRoom();
  teach(g, 0);
}
function makeRoom() { // the coach sits beside a wide table and above a tall one, and never covers it
  const beside = innerWidth / innerHeight > 1.6;
  coach.className = beside ? 'beside' : '';
  table.setRoom(beside ? Math.min(330, Math.round(innerWidth * .29)) : 0, beside ? 0 : innerHeight < 700 ? 188 : 196);
}
function closeCoach() {
  coach.hidden = true;
  table.setRoom(0, 0);
}

async function teach(g, at) {
  const L = g.lesson, step = L.steps[at], run = ++L.run, stale = () => g !== game || run !== L.run;
  if (step.set || at !== L.at + 1) { // a new position, or a jump back
    g.state = position(g.engine, g.id, L, at);
    g.view = null;
  }
  L.at = at;
  g.locked = true;
  speak(g, { ready: false });
  const draw = () => present(g, structuredClone(g.engine.view(g.state, g.me)));
  if (step.lay) layCards(step.lay);
  else await draw();
  for (const move of step.auto ?? []) {
    await wait(600);
    if (stale()) return;
    others(g.engine, g.state, move);
    await draw();
  }
  if (stale()) return;
  if (step.want) g.locked = false;
  if (!step.lay) drawOptions(g);
  if (step.look) table.dimCards(face => face !== null && !step.look.includes(face));
  if (step.glow) document.querySelectorAll(`#pins ${step.glow}`).forEach(e => e.classList.add('glow'));
  speak(g, { ready: true });
}
function answer(g, move) { // the learner made a move
  const L = g.lesson, step = L.steps[L.at];
  g.picked.clear();
  if (!isRight(step, move)) {
    drawOptions(g);
    speak(g, { ready: true, note: step.hint });
    return false;
  }
  g.locked = true;
  drawOptions(g);
  yours(g.engine, g.state, step, move);
  teach(g, L.at + 1);
  return true;
}
function speak(g, { ready, note = '' }) {
  const { steps, at, back } = g.lesson, { text, want } = steps[at], last = at === steps.length - 1;
  const next = button(last ? 'Done' : 'Next', () => last ? graduate(g) : teach(g, at + 1), 'main');
  next.disabled = !ready;
  coach.replaceChildren(
    el('small', {}, `${g.title}, step ${at + 1} of ${steps.length}`), el('p', {}, text), el('p', { className: 'hint' }, note),
    el('div', {}, ...(want ? [el('b', {}, ready ? 'Your move' : 'Watch')] : [next]), ...(at ? [button('Back', () => teach(g, at - 1))] : []), button(back ? 'Leave' : 'Back to my game', () => endLesson(g))),
  );
  if (ready && !want) next.focus({ preventScroll: true });
}
function layCards(rows) { // cards to look at, in labelled rows
  const tall = table.isPortrait(), size = tall ? 1.35 : 1.6, z = r => (r - (rows.length - 1) / 2) * 1.95 - .2, x = (i, n) => (i - (n - 1) / 2) * size * .71;
  table.setStage('cards');
  setBoard(null);
  setChips([]);
  table.coins({});
  clearPins();
  $('say').textContent = '';
  $('acts').replaceChildren();
  table.arrange(rows.map(([, cards], r) => ({ id: 'lay' + r, cards, from: () => 'stock', pose: i => table.fan(x(i, cards.length), z(r), 0, 1, size) })), { stagger: .04 });
  table.dimCards(() => false);
  rows.forEach(([label, cards], r) => pin(el('div', { className: 'seat' }, label), tall ? [0, .05, z(r) - .97] : [x(0, cards.length) - 1.7, .05, z(r)]));
}
function graduate(g) {
  const { paused, back, more } = g.lesson, { id, rules } = g, next = hasMore(id) && !more;
  sheet(
    el('h2', {}, 'Well done!'), el('p', {}, more ? `You know the techniques of strong ${g.title} players. Now find them in your own games.` : `You know how to play ${g.title}. ${next ? 'You can go on with the techniques of strong players, or just play.' : 'The best way to get better is to play.'}`),
    ...(paused ? [] : [button('Play with the computer', () => { endLesson(g, false); start(newGame(id, myRules(id), true)); }, 'main')]),
    ...(next ? [button('Learn advanced techniques', () => { game = paused; learn(id, rules, back, true); })] : []),
    button('Take the lesson again', () => { closeSheet(); teach(g, 0); }), button(back ? 'Back' : 'Back to my game', () => endLesson(g), paused ? 'main' : ''),
  );
}
function endLesson(g, show = true) {
  const { paused, back } = g.lesson;
  g.lesson.run++;
  closeSheet();
  closeCoach();
  if (!paused) {
    catalog(GAMES[g.id].group ? null : 'cards');
    return show && back();
  }
  game = paused; // carry on where it stopped, or where the others have got to
  clearPins();
  $('menu').hidden = false;
  const now = paused.missed ?? paused.view;
  paused.missed = paused.view = null;
  if (paused.host) publish(paused); else present(paused, now);
  if (back) paused.queue.then(back); // an invite you were looking at
}

const way = (name, about, onclick, className) => { const b = button(name, onclick, className); b.append(el('small', {}, about)); return b; };
function paperGames() {
  sheet(el('h2', {}, 'Paper Games'), ...Object.keys(GAMES).filter(id => GAMES[id].group === 'paper').map(id => way(GAMES[id].title, GAMES[id].about, () => choose(id))), button('Back', closeSheet));
}

function choose(id) {
  const rules = myRules(id), { title, about, style } = { ...GAMES[id], ...GAMES[id].style?.(myRules(id)) };
  const fields = settingsFor(id, rules).map(([k, setting]) => {
    const [label, , , text] = setting, fit = choices(setting, rules);
    const pick = el('select', { name: k, onchange() {
      rules[k] = fit[this.value];
      localStorage.setItem('rules-' + id, JSON.stringify(rules));
      choose(id); // other settings may apply now
      sheetEl.querySelector(`[name=${k}]`).focus();
    } },
      ...fit.map((x, i) => el('option', { value: i, selected: x === rules[k] }, text(x, rules))));
    return el('label', {}, label, pick);
  });
  sheet(
    el('h2', {}, title), el('p', {}, about), button(GAMES[id].how ? 'How to play' : 'New to this? Learn by playing', () => learn(id, rules, () => choose(id)), 'learn'), ...(hasMore(id) ? [button('Advanced techniques', () => learn(id, rules, () => choose(id), true), 'learn')] : []),
    el('div', { className: fields.length > 1 && rules.players ? 'fields wide' : 'fields' }, ...fields, nameField()),
    ...(GAMES[id].people ? [way('Invite friends', 'Get a link to send them', () => hostTable(id), 'main')] : [
      way('Play with the computer', 'Starts right away', () => { closeSheet(); start(newGame(id, myRules(id), true)); }, 'main'),
      way('Invite friends', 'Get a link to send them', () => hostTable(id)),
      ...(onWifi() ? [] : [way('Join an open table', 'Play with someone who is waiting online', () => findTables(id))]),
    ]),
    ...(inApp() ? [way('Play on this Wi-Fi', 'Friends nearby join with no internet', () => hostTable(id, false, true))] : []),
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
      button('Join the table', () => joinTable(id, code, host), 'main'), button('Learn how to play first', () => learn(id, tidy(id), show)), button('Not now', leave),
    );
  })();
}
addEventListener('hashchange', openInvite);

$('menu').onclick = () => {
  if (!game.locked && game.view.result && game.view.turn >= 0) return drawResult(game); // the score sheet was dismissed
  sheet(
    el('h2', {}, game.title), el('p', {}, game.about), el('p', { className: 'fine' }, describe(game.id, game.rules)),
    button('Keep playing', closeSheet, 'main'), ...(game.order ? [button('Sort my cards for me', () => { closeSheet(); game.order = null; table.on.resize(); })] : []), button('How to play', () => learn(game.id, game.rules)), ...(hasMore(game.id) ? [button('Advanced techniques', () => learn(game.id, game.rules, undefined, true))] : []), ...(game.options.menu ?? []).map(m => button(m.label, () => { closeSheet(); play(m.move); })), button('Leave the table', leave),
  );
};
$('back').onclick = () => catalog();
$('full').hidden = !document.documentElement.requestFullscreen;
$('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();

table.on.resize = () => {
  if (!game) return drawCatalog();
  if (game.lesson) {
    makeRoom();
    const { lay } = game.lesson.steps[game.lesson.at] ?? {};
    if (lay) return layCards(lay);
  }
  if (!game.view) return;
  layout(game, game.view);
  drawOptions(game);
};
catalog();
openInvite();

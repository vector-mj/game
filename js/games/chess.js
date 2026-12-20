// Chess. Cells run from a8 (0) to h1 (63). White pieces are 1 to 6 (pawn, knight, bishop, rook, queen, king), black ones the same below zero.
// A move is { t: 'move', from, to }, with promo: 2 to 5 when a pawn reaches the last row. A draw is called as soon as the rules allow one.
export const NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
export const squareName = i => 'abcdefgh'[i & 7] + (8 - (i >> 3));
export const squareAt = name => 'abcdefgh'.indexOf(name[0]) + (8 - name[1]) * 8;
const [P, N, B, R, Q, K] = [1, 2, 3, 4, 5, 6];

// Every line out of every square, worked out once: first the four straight ones, then the four diagonal ones.
const walk = (i, dx, dy, most = 7) => { const out = []; for (let x = (i & 7) + dx, y = (i >> 3) + dy; x >= 0 && y >= 0 && x < 8 && y < 8 && out.length < most; x += dx, y += dy) out.push(y * 8 + x); return out; };
const each = f => Array.from({ length: 64 }, (_, i) => f(i));
const RAYS = each(i => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(d => walk(i, ...d)));
const LEAPS = each(i => [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].flatMap(d => walk(i, ...d, 1)));
const STEPS = each(i => RAYS[i].flatMap(r => r.slice(0, 1)));
const TAKES = { 1: each(i => [[1, -1], [-1, -1]].flatMap(d => walk(i, ...d, 1))), [-1]: each(i => [[1, 1], [-1, 1]].flatMap(d => walk(i, ...d, 1))) }; // where a pawn captures
const HOMES = { 63: 1, 56: 2, 7: 4, 0: 8, 60: 3, 4: 12 }; // castling rights that end when something leaves or lands here

export function attacked(c, at, by) { // can the side `by` (1 or -1) take what's on this square?
  for (const i of TAKES[-by][at]) if (c[i] === by * P) return true;
  for (const i of LEAPS[at]) if (c[i] === by * N) return true;
  for (const i of STEPS[at]) if (c[i] === by * K) return true;
  for (let d = 0; d < 8; d++) for (const i of RAYS[at][d]) {
    if (!c[i]) continue;
    const p = c[i] * by;
    if (p === Q || p === (d < 4 ? R : B)) return true;
    break;
  }
  return false;
}
export const inCheck = (b, side = b.side) => attacked(b.cells, b.cells.indexOf(side * K), -side);

// A board is { cells, side, castle, pass }: whose move it is, which castling is still possible, and the square a pawn just jumped over (or -1).
// Moves are packed into one number: from + to * 64 + promo * 4096.
function rough(b, loud) { // without looking at what happens to your own king. loud: only captures and promotions
  const { cells: c, side, castle, pass } = b, out = [];
  for (let from = 0; from < 64; from++) {
    const p = c[from] * side;
    if (p <= 0) continue;
    const put = to => { if (c[to] * side <= 0 && (!loud || c[to])) out.push(from + to * 64); };
    if (p === P) {
      const last = side > 0 ? to => to < 8 : to => to > 55, add = to => { if (last(to)) for (const x of [Q, N, R, B]) out.push(from + to * 64 + x * 4096); else out.push(from + to * 64); };
      const one = from - 8 * side;
      if (!c[one] && (!loud || last(one))) { add(one); if (!loud && (from >> 3) === (side > 0 ? 6 : 1) && !c[one - 8 * side]) out.push(from + (one - 8 * side) * 64); }
      for (const to of TAKES[side][from]) if (c[to] * side < 0 || to === pass) add(to);
    } else if (p === N) LEAPS[from].forEach(put);
    else if (p === K) {
      STEPS[from].forEach(put);
      const mine = side > 0 ? castle & 3 : castle >> 2;
      if (loud || !mine || attacked(c, from, -side)) continue;
      if (mine & 1 && !c[from + 1] && !c[from + 2] && !attacked(c, from + 1, -side)) out.push(from + (from + 2) * 64);
      if (mine & 2 && !c[from - 1] && !c[from - 2] && !c[from - 3] && !attacked(c, from - 1, -side)) out.push(from + (from - 2) * 64);
    } else for (let d = p === B ? 4 : 0; d < (p === R ? 4 : 8); d++) for (const to of RAYS[from][d]) { put(to); if (c[to]) break; }
  }
  return out;
}
function make(b, m) { // returns a new board
  const from = m & 63, to = m >> 6 & 63, promo = m >> 12, c = b.cells.slice(), { side } = b, p = c[from] * side;
  c[to] = promo ? promo * side : c[from];
  c[from] = 0;
  if (p === P && to === b.pass) c[to + 8 * side] = 0;
  if (p === K && Math.abs(to - from) === 2) { const rook = to > from ? to + 1 : to - 2; c[(from + to) / 2] = c[rook]; c[rook] = 0; }
  return { cells: c, side: -side, castle: b.castle & ~((HOMES[from] ?? 0) | (HOMES[to] ?? 0)), pass: p === P && Math.abs(to - from) === 16 ? (from + to) / 2 : -1 };
}
function all(b, loud) { return rough(b, loud).filter(m => !inCheck(make(b, m), b.side)); }
export const perft = (b, n) => n ? all(b).reduce((sum, m) => sum + perft(make(b, m), n - 1), 0) : 1;

export function read(fen) { // a position in the usual notation
  const [rows, side, castle, pass] = fen.split(' '), cells = [];
  for (const x of rows.replaceAll('/', '')) if (x > 0) cells.push(...Array(+x).fill(0)); else { const p = 'pnbrqk'.indexOf(x.toLowerCase()) + 1; cells.push(x < 'a' ? p : -p); }
  return { cells, side: side === 'b' ? -1 : 1, castle: [...(castle ?? '')].reduce((n, x) => n | ({ K: 1, Q: 2, k: 4, q: 8 })[x], 0), pass: pass && pass !== '-' ? squareAt(pass) : -1 };
}
export const movesFrom = b => all(b).map(m => ({ t: 'move', from: m & 63, to: m >> 6 & 63, ...(m >> 12 && { promo: m >> 12 }) }));
export const sideOf = (s, seat) => seat === s.white ? 1 : -1;
// The same position again? Then pieces, player, castling and a possible en passant capture are all the same.
export const keyOf = b => [b.cells.join(''), b.side, b.castle, b.pass >= 0 && TAKES[-b.side][b.pass].some(i => b.cells[i] === b.side) ? b.pass : ''].join();
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';

export function setup(game, rng = Math.random, players = 2, rules) {
  const all = { level: 'normal', white: 'host', ...rules }, white = { host: 0, guest: 1 }[all.white] ?? (rng() * 2 | 0);
  return start({ game, players: 2, rules: all, score: [0, 0], round: 1, white }, START);
}
export function start(s, fen) { // lessons start from positions of their own
  const board = read(fen), turn = board.side > 0 ? s.white : 1 - s.white;
  return Object.assign(s, { board, turn, phase: 'play', quiet: 0, seen: { [keyOf(board)]: 1 }, last: null, check: inCheck(board), lost: [[], []], result: null });
}

export function legal(s, seat, m) {
  if (seat !== s.turn || s.phase !== 'play') return false;
  return m?.t === 'resign' || (m?.t === 'move' && movesFrom(s.board).some(x => x.from === m.from && x.to === m.to && x.promo === m.promo));
}

export function apply(s, seat, m) {
  if (!legal(s, seat, m)) throw Error('illegal move');
  const other = 1 - seat, end = (winner, why) => Object.assign(s, { phase: 'over', turn: winner ?? seat, result: { winner, why } }), n = (s.last?.n ?? 0) + 1;
  if (m.t === 'resign') { s.last = { n, t: m.t, seat }; return end(other, 'resign'); }
  const before = s.board.cells, piece = Math.abs(before[m.from]), b = s.board = make(s.board, m.from + m.to * 64 + (m.promo ?? 0) * 4096);
  const taken = piece === P && m.from % 8 !== m.to % 8 && !before[m.to] ? P : Math.abs(before[m.to]);
  if (taken) s.lost[other].push(taken);
  s.last = { n, t: m.t, seat, from: m.from, to: m.to, piece, taken, promo: m.promo, castled: piece === K && Math.abs(m.to - m.from) === 2 };
  s.turn = other;
  s.check = inCheck(b);
  s.quiet = taken || piece === P ? 0 : s.quiet + 1;
  if (!s.quiet) s.seen = {}; // nothing from before can come back
  const key = keyOf(b), again = s.seen[key] = (s.seen[key] ?? 0) + 1;
  if (!all(b).length) return s.check ? end(seat, 'mate') : end(null, 'stalemate');
  if (again > 2) return end(null, 'again');
  if (s.quiet > 99) return end(null, 'quiet');
  return tooFew(b.cells) ? end(null, 'few') : s;
}
function tooFew(c) { // nobody can give mate any more: at most one knight or bishop, or only bishops on squares of one colour
  const left = c.flatMap((p, i) => p && Math.abs(p) !== K ? [[Math.abs(p), (i + (i >> 3)) & 1]] : []);
  return left.length < 2 ? left.every(([p]) => p === N || p === B) : left.every(([p, shade]) => p === B && shade === left[0][1]);
}
export const view = s => ({ ...s });
export { all as packed, make, rough };

export const LEVELS = { easy: { depth: 1, stray: .3, blur: 90, ms: 400 }, normal: { depth: 3, stray: 0, blur: 30, ms: 900 }, hard: { depth: 40, stray: 0, blur: 0, ms: 1600 } };
let worker = null;
export async function bot(v) {
  worker ??= new Worker(new URL('./chess-bot.js', import.meta.url), { type: 'module' });
  const m = await new Promise((done, fail) => { worker.onmessage = e => done(e.data.move); worker.onerror = fail; worker.postMessage({ board: v.board, seen: v.seen, ...LEVELS[v.rules.level] }); });
  return { t: 'move', from: m & 63, to: m >> 6 & 63, ...(m >> 12 && { promo: m >> 12 }) };
}

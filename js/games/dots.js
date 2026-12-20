// Dots and Boxes for 2 to 8 players on size x size boxes. Draw one line a turn; whoever draws the fourth side of a box
// gets it and draws again. Most boxes wins once every line is there.
// Lines are numbered row by row: first all the flat ones, then the upright ones. They hold 0, or the seat that drew them plus 1; so do boxes.
const grids = new Map();
function grid(n) { // the four sides of every box (top, right, bottom, left), and the one or two boxes beside every line
  if (!grids.has(n)) {
    const flat = n * (n + 1), beside = Array.from({ length: 2 * flat }, () => []);
    const sides = Array.from({ length: n * n }, (_, b) => { const left = flat + b + (b / n | 0); return [b, left + 1, b + n, left]; });
    sides.forEach((list, b) => list.forEach(l => beside[l].push(b)));
    grids.set(n, { sides, beside });
  }
  return grids.get(n);
}
export const sides = (n, box) => grid(n).sides[box];
export function ends(n, line) { // the two dots, as [column, row]
  const flat = n * (n + 1), k = line - flat, [x, y] = k < 0 ? [line % n, line / n | 0] : [k % (n + 1), k / (n + 1) | 0];
  return [[x, y], k < 0 ? [x + 1, y] : [x, y + 1]];
}
export const closes = (n, lines, at) => grid(n).beside[at].filter(b => grid(n).sides[b].every(l => l === at || lines[l])); // the boxes this line would finish

export function setup(game, rng = Math.random, players = 2, rules) {
  const all = { size: 5, level: 'normal', first: 'host', ...rules }, { size } = all;
  return {
    game, players, rules: all, lines: Array(2 * size * (size + 1)).fill(0), boxes: Array(size * size).fill(0), score: Array(players).fill(0),
    turn: all.first === 'host' ? 0 : rng() * players | 0, at: -1, again: 0, phase: 'play', last: null, result: null, round: 1, events: 0, // again: how many boxes the last line closed
  };
}
export const legal = (s, seat, m) => s.phase === 'play' && seat === s.turn && m?.t === 'place' && s.lines[m.at] === 0;

export function apply(s, seat, m) {
  if (!legal(s, seat, m)) throw Error('illegal move');
  const won = closes(s.rules.size, s.lines, m.at);
  s.lines[m.at] = seat + 1;
  won.forEach(b => { s.boxes[b] = seat + 1; });
  s.score[seat] += won.length;
  Object.assign(s, { at: m.at, again: won.length, last: { n: ++s.events, t: m.t, seat } });
  if (!won.length) s.turn = (seat + 1) % s.players;
  if (s.boxes.every(Boolean)) {
    const winners = s.score.flatMap((n, i) => n === Math.max(...s.score) ? [i] : []);
    Object.assign(s, { phase: 'over', turn: winners[0], result: { winners } });
  }
  return s;
}
export const view = s => ({ ...s });

// ---------- computer player ----------
// A line is safe while it gives no box a third side. Once no line is, the boxes left form chains (and loops), and opening one gives it all away.
const openOf = (g, lines, b) => g.sides[b].filter(l => !lines[l]);
export const safeLines = (n, lines) => { const g = grid(n); return lines.flatMap((c, l) => c || g.beside[l].some(b => openOf(g, lines, b).length < 3) ? [] : [l]); };

function walk(g, lines, box, line, seen) { // from box to box through the open sides, as long as they have no more than two
  const way = [], start = box;
  let count = 0, shut = false;
  for (;;) {
    way.push(line);
    const next = g.beside[line].find(b => b !== box), open = next === undefined ? [] : openOf(g, lines, next);
    if (next === start || open.length < 1 || open.length > 2) return { way, count, shut: next === start }; // the edge, a crossing, or round again
    seen.add(next);
    count++;
    if (open.length === 1) return { way, count, shut: true };
    [box, line] = [next, open.find(l => l !== line)];
  }
}
function ready(g, lines) { // rows of boxes that can be closed now, one after the other. shut: they can be closed from both ends
  const seen = new Set(), out = [];
  g.sides.forEach((_, b) => {
    const open = openOf(g, lines, b);
    if (open.length !== 1 || seen.has(b)) return;
    seen.add(b);
    const { way, count, shut } = walk(g, lines, b, open[0], seen);
    out.push({ way, boxes: count + 1, shut });
  });
  return out;
}
function chains(g, lines) { // when nothing can be closed. The line in the middle opens a pair so that it can't be used for the trick below
  const seen = new Set(), out = [];
  g.sides.forEach((_, b) => {
    const open = openOf(g, lines, b);
    if (open.length !== 2 || seen.has(b)) return;
    seen.add(b);
    const one = walk(g, lines, b, open[0], seen), two = one.shut ? { way: [], count: 0 } : walk(g, lines, b, open[1], seen), way = [...two.way.reverse(), ...one.way];
    out.push({ way, boxes: one.count + two.count + 1, loop: one.shut, middle: way[way.length >> 1] });
  });
  return out.sort((a, b) => a.boxes - b.boxes);
}
// For two players: how many more boxes the one who need not open a chain gets, and which one to open.
// They take it all and must open the next one, or leave the last two (four in a loop), so that the other has to go on opening.
function outlook(list) {
  const kinds = [list.filter(c => !c.loop), list.filter(c => c.loop)], known = new Map();
  const from = (i, j) => {
    const key = i * 1000 + j;
    if (!known.has(key)) known.set(key, [0, 1].flatMap(kind => {
      const chain = kinds[kind][kind ? j : i];
      if (!chain) return [];
      const rest = from(i + !kind, j + kind).value, n = chain.boxes, value = Math.max(n - rest, n > 2 ? n - (kind ? 8 : 4) + rest : -Infinity);
      return [{ value, chain }];
    }).reduce((a, b) => b.value < a.value ? b : a, { value: Infinity }));
    return i === kinds[0].length && j === kinds[1].length ? { value: 0 } : known.get(key);
  };
  return from(0, 0);
}
const FEW = 10, LAST = 14; // with this many safe lines left, or lines of any kind, every order of drawing them can be tried
function ahead(n, lines, known = new Map(), safe = safeLines(n, lines), all = safe) { // for two: how many more boxes the player to move gets from here
  if (!safe.length) return -outlook(chains(grid(n), lines)).value;
  const key = all.reduce((k, l, i) => lines[l] ? k | 1 << i : k, 0);
  if (!known.has(key)) known.set(key, Math.max(...safe.map(l => -drawn(lines, l, () => ahead(n, lines, known, safeLines(n, lines), all)))));
  return known.get(key);
}
function drawn(lines, at, then) { lines[at] = 9; const out = then(); lines[at] = 0; return out; }

function perfect(n, lines, at) { // tries everything that can still happen: this line if none gets more boxes, or else one that does
  const open = lines.flatMap((c, l) => c ? [] : [l]), known = new Map();
  const worth = (i, gone) => { const won = closes(n, lines, open[i]).length, rest = drawn(lines, open[i], () => most(gone | 1 << i)); return won ? won + rest : -rest; };
  const most = gone => {
    if (!known.has(gone)) known.set(gone, open.reduce((top, _, i) => gone >> i & 1 ? top : Math.max(top, worth(i, gone)), gone + 1 === 1 << open.length ? 0 : -Infinity));
    return known.get(gone);
  };
  return worth(open.indexOf(at), 0) === most(0) ? at : open.find((_, i) => worth(i, 0) === most(0));
}

export const LEVELS = { easy: .35, normal: .06, hard: 0 }; // how often it just draws anywhere
export function bot(v, seat, rng = Math.random) {
  const { size: n, level } = v.rules, lines = [...v.lines], open = lines.flatMap((c, l) => c ? [] : [l]), clever = level === 'hard' && v.players === 2;
  const at = rng() < LEVELS[level] ? open[rng() * open.length | 0] : choose(n, lines, clever, rng);
  return { t: 'place', at: clever && open.length <= LAST ? perfect(n, lines, at) : at };
}
function choose(n, lines, clever, rng) {
  const g = grid(n), any = list => list[rng() * list.length | 0], rows = ready(g, lines);
  if (rows.length) {
    if (clever) {
      const after = [...lines];
      for (let more = rows; more.length; more = ready(g, after)) more.forEach(r => r.way.forEach(l => { after[l] = 9; }));
      const last = rows.filter(r => r.boxes >= (r.shut ? 4 : 2)).sort((a, b) => a.shut - b.shut)[0], gift = last?.shut ? 4 : 2; // the row to leave the end of
      if (last && after.includes(0) && safeLines(n, after).length <= FEW && ahead(n, after) < -gift) {
        const other = rows.find(r => r !== last);
        return other ? other.way[0] : last.way[last.boxes === gift ? 1 : 0];
      }
    }
    return rows[0].way[0];
  }
  const safe = safeLines(n, lines);
  if (!safe.length) { const list = chains(g, lines); return (clever ? outlook(list).chain : list[0]).middle; }
  if (!clever || safe.length > FEW) return any(safe);
  const known = new Map(), rated = safe.map(l => [l, -drawn(lines, l, () => ahead(n, lines, known, safeLines(n, lines), safe))]), top = Math.max(...rated.map(r => r[1]));
  return any(rated.filter(r => r[1] === top))[0];
}

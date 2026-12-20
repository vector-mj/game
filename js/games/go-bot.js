// A fast Go board, and a computer player that plays games out on it thousands of times (Monte Carlo tree search).
// Runs as a web worker in the browser so the table keeps moving while it thinks.
// Colours: 0 empty, 1 black, 2 white, 3 off the board. Points are indexes into a board with a border round it.
const EDGE = 3;

export class Board {
  constructor(n) {
    const w = n + 1, size = w * (n + 2) + 1;
    Object.assign(this, { n, w, ko: 0, count: 0, near: [1, -1, w, -w], corner: [w + 1, w - 1, -w - 1, 1 - w] });
    this.color = new Uint8Array(size).fill(EDGE);
    for (const k of ['head', 'next', 'libs', 'where']) this[k] = new Int16Array(size); // groups are rings of stones
    this.sum = new Int32Array(size); // sum and sum of squares of a group's liberties: equal to one point's when it has one
    this.sq = new Float64Array(size);
    this.empty = new Int16Array(n * n);
    for (let i = 0; i < n * n; i++) { const p = this.at(i); this.color[p] = 0; this.free(p); }
  }
  static from(cells, n) {
    const b = new Board(n);
    cells.forEach((c, i) => c && b.play(b.at(i), c));
    b.ko = 0;
    return b;
  }
  copy(o) {
    for (const k of ['color', 'head', 'next', 'libs', 'where', 'sum', 'sq', 'empty']) this[k].set(o[k]);
    this.ko = o.ko;
    this.count = o.count;
    return this;
  }
  at(i) { return ((i / this.n | 0) + 1) * this.w + i % this.n + 1; }
  index(p) { return ((p / this.w | 0) - 1) * this.n + p % this.w - 1; }
  cells() { return Array.from({ length: this.n ** 2 }, (_, i) => this.color[this.at(i)]); }
  free(p) { this.where[p] = this.count; this.empty[this.count++] = p; }

  // A group's last liberty, or 0 if it has more than one.
  lastLiberty(p) { const h = this.head[p], l = this.libs[h]; return l * this.sq[h] === this.sum[h] ** 2 ? this.sum[h] / l : 0; }

  legal(p, c) {
    if (this.color[p] || p === this.ko) return false;
    for (const d of this.near) {
      const q = p + d, k = this.color[q];
      if (!k || (k !== EDGE && (k === c) === !this.lastLiberty(q))) return true; // breathing space, a safe friend, or a capture
    }
    return false;
  }

  play(p, c) { // returns how many stones were captured
    const { color, head, next, libs, sum, sq, near } = this, last = this.empty[--this.count], gap = this.where[p];
    this.empty[gap] = last;
    this.where[last] = gap;
    color[p] = c;
    head[p] = next[p] = p;
    libs[p] = sum[p] = sq[p] = 0;
    for (const d of near) {
      const q = p + d, k = color[q];
      if (!k) { libs[p]++; sum[p] += q; sq[p] += q * q; }
      else if (k !== EDGE && q !== p) { const h = head[q]; libs[h]--; sum[h] -= p; sq[h] -= p * p; }
    }
    let taken = 0, where = 0;
    for (const d of near) {
      const q = p + d;
      if (color[q] === 3 - c && !libs[head[q]]) { taken += this.remove(head[q]); where = q; }
    }
    for (const d of near) {
      const q = p + d;
      if (color[q] !== c || head[q] === head[p]) continue;
      const a = head[q], b = head[p];
      libs[a] += libs[b]; sum[a] += sum[b]; sq[a] += sq[b];
      for (let x = b; ;) { head[x] = a; x = next[x]; if (x === b) break; }
      [next[a], next[b]] = [next[b], next[a]];
    }
    this.ko = taken === 1 && next[p] === p && libs[p] === 1 ? where : 0;
    return taken;
  }

  remove(h) {
    let s = h, n = 0;
    do {
      this.color[s] = 0;
      this.free(s);
      for (const d of this.near) {
        const q = s + d, k = this.color[q];
        if (k === 1 || k === 2) { const g = this.head[q]; this.libs[g]++; this.sum[g] += s; this.sq[g] += s * s; }
      }
      n++;
      s = this.next[s];
    } while (s !== h);
    return n;
  }

  eye(p, c) { // a point no sensible player fills
    for (const d of this.near) { const k = this.color[p + d]; if (k !== c && k !== EDGE) return false; }
    let bad = 0, side = 0;
    for (const d of this.corner) { const k = this.color[p + d]; if (k === EDGE) side = 1; else if (k === 3 - c) bad++; }
    return bad + side < 2;
  }
}

// ---------- local shapes worth playing, as used by most Monte Carlo programs ----------
// X and O are the two sides, . empty, x not X, o not O, ? anything, space is the edge. The centre is the move.
const SHAPES = [
  'XOX ... ???', 'XO. ... ?.?', 'XO? X.. x.?', '.O. X.. ...', 'XO? O.o ?o?', 'XO? O.X ???', '?X? O.O ooo', 'OX? o.O ???',
  'X.? O.? ___', 'OX? X.O ___', '?X? x.O ___', '?XO x.x ___', '?OX X.O ___',
];
const shapes = new Uint8Array(65536);
const AROUND = [0, 1, 2, 3, 5, 6, 7, 8]; // square 4 is the move itself
{
  const any = { '.': [0], X: [1], O: [2], _: [3], x: [0, 2, 3], o: [0, 1, 3], '?': [0, 1, 2, 3] };
  const spin = a => [6, 3, 0, 7, 4, 1, 8, 5, 2].map(i => a[i]), flip = a => [2, 1, 0, 5, 4, 3, 8, 7, 6].map(i => a[i]);
  for (const text of SHAPES) {
    let a = [...text.replaceAll(' ', '')].map(ch => any[ch]);
    for (let k = 0; k < 8; k++) {
      (function fill(i, code, swapped) {
        if (i === 8) { shapes[code] = shapes[swapped] = 1; return; }
        for (const v of a[AROUND[i]]) fill(i + 1, code * 4 + v, swapped * 4 + (v === 1 ? 2 : v === 2 ? 1 : v));
      })(0, 0, 0);
      a = k === 3 ? flip(spin(a)) : spin(a);
    }
  }
}
function shaped(b, p) {
  const { color, w } = b;
  return shapes[color[p - w - 1] * 16384 + color[p - w] * 4096 + color[p - w + 1] * 1024 + color[p - 1] * 256
    + color[p + 1] * 64 + color[p + w - 1] * 16 + color[p + w] * 4 + color[p + w + 1]];
}

// ---------- playing a game out ----------
const random = n => Math.random() * n | 0;

function room(b, p, c) { // does a stone here have breathing space?
  let n = 0;
  for (const d of b.near) {
    const q = p + d, k = b.color[q];
    if (!k) n++; else if (k === c && !b.lastLiberty(q)) return true;
  }
  return n > 1;
}

function choose(b, c, last) {
  if (last) {
    if (Math.random() < .9) {
      const prey = b.color[last] === 3 - c && b.lastLiberty(last);
      if (prey && b.legal(prey, c)) return prey;
      for (const d of b.near) {
        const q = last + d, way = b.color[q] === c && b.lastLiberty(q);
        if (way && b.legal(way, c) && room(b, way, c)) return way;
      }
    }
    if (Math.random() < .9) {
      const start = random(8);
      for (let i = 0; i < 8; i++) {
        const k = (start + i) % 8, p = last + (k < 4 ? b.near[k] : b.corner[k - 4]);
        if (!b.color[p] && shaped(b, p) && b.legal(p, c) && room(b, p, c)) return p;
      }
    }
  }
  for (let i = 0, start = random(b.count); i < b.count; i++) {
    const p = b.empty[(start + i) % b.count];
    if (!b.eye(p, c) && b.legal(p, c)) return p;
  }
  return 0;
}

function playOut(b, c, last, first) { // first: who was first to play each point, or null
  for (let passes = 0, limit = b.n * b.n * 3; passes < 2 && limit--; c = 3 - c) {
    last = choose(b, c, last);
    if (!last) { passes++; b.ko = 0; continue; }
    passes = 0;
    b.play(last, c);
    if (first && !first[last]) first[last] = c;
  }
}

function owner(b, p) {
  if (b.color[p]) return b.color[p];
  for (const d of b.near) { const k = b.color[p + d]; if (k === 1 || k === 2) return k; }
  return 0;
}

// How surely each point ends up black (1) or white (-1) if play goes on from here.
export function estimate(cells, n, turn, games = 150) {
  const root = Board.from(cells, n), b = new Board(n), own = new Float32Array(n * n);
  for (let g = 0; g < games; g++) {
    playOut(b.copy(root), g % 2 ? turn : 3 - turn, 0, null);
    for (let i = 0; i < own.length; i++) { const k = owner(b, b.at(i)); own[i] += k === 1 ? 1 : k === 2 ? -1 : 0; }
  }
  return own.map(x => x / games);
}

// ---------- the search ----------
const EXPAND = 6, TRUST = 3000, HINT = .4; // visits before a move gets its own branches; how long to trust the quick statistics; weight of rules of thumb
const newNode = p => ({ p, v: 0, w: 0, pv: 10, pw: 5, av: 0, aw: 0, kids: null });

function branch(node, b, c, last, banned) {
  const kids = [], test = new Board(b.n), n = b.n;
  for (let i = 0; i < b.count; i++) {
    const p = b.empty[i];
    if (b.eye(p, c) || !b.legal(p, c) || banned?.has(p)) continue;
    const kid = newNode(p), x = p % b.w - 1, y = (p / b.w | 0) - 1, line = Math.min(x, y, n - 1 - x, n - 1 - y);
    const hint = (games, good) => { games *= HINT; kid.pv += games; if (good) kid.pw += games; };
    const taken = test.copy(b).play(p, c);
    if (taken) hint(taken > 1 ? 30 : 15, true);
    if (test.lastLiberty(p) && !(taken === 1 && test.ko)) hint(12, false); // walks into capture
    for (const d of b.near) if (b.color[p + d] === c && b.lastLiberty(p + d) && !test.lastLiberty(p)) { hint(15, true); break; }
    if (shaped(b, p)) hint(8, true);
    if (last) {
      const far = Math.max(Math.abs(last % b.w - 1 - x), Math.abs((last / b.w | 0) - 1 - y));
      if (far < 4) hint([0, 14, 10, 5][far], true);
    }
    if (n > 5 && line < 4) { // open areas: the third and fourth lines are good, the first two are not
      let lonely = true;
      for (let dy = -2; dy <= 2 && lonely; dy++) for (let dx = -2; dx <= 2; dx++) {
        const X = x + dx, Y = y + dy;
        if (X >= 0 && Y >= 0 && X < n && Y < n && b.color[(Y + 1) * b.w + X + 1]) { lonely = false; break; }
      }
      if (lonely) hint(line < 2 ? 12 : 10, line >= 2);
    }
    kids.push(kid);
  }
  for (let i = kids.length - 1; i > 0; i--) { const j = random(i + 1); [kids[i], kids[j]] = [kids[j], kids[i]]; }
  return kids;
}

function value(k) {
  const v = k.v + k.pv, plain = (k.w + k.pw) / v;
  if (!k.av) return plain;
  const beta = k.av / (k.av + v + v * k.av / TRUST);
  return beta * k.aw / k.av + (1 - beta) * plain;
}

// job: { cells, size, color, komi, last, banned, passed, ms, games }. Returns { at, win }: at -1 means pass.
export function think({ cells, size, color, komi, last = -1, banned = [], passed = false, ms = 1000, games = Infinity }) {
  const root = Board.from(cells, size), b = new Board(size), first = new Uint8Array(root.color.length), own = new Float32Array(size * size);
  const tree = newNode(0), lastAt = last < 0 ? 0 : root.at(last), end = Date.now() + ms;
  tree.kids = branch(tree, root, color, lastAt, new Set(banned.map(i => root.at(i))));
  if (!tree.kids.length) return { at: -1, win: .5 };
  let played = 0;
  for (; played < games && (played % 16 || Date.now() < end); played++) {
    b.copy(root);
    first.fill(0);
    const path = [tree];
    let node = tree, c = color, prev = lastAt;
    while (node.kids?.length) {
      let best = null, top = -1;
      for (const k of node.kids) { const x = value(k); if (x > top) { top = x; best = k; } }
      node = best;
      path.push(node);
      b.play(prev = node.p, c);
      first[prev] ||= c;
      c = 3 - c;
      if (!node.kids && node.v >= EXPAND) node.kids = branch(node, b, c, prev);
    }
    playOut(b, c, prev, first);
    let lead = -komi;
    for (let i = 0; i < own.length; i++) { const k = owner(b, b.at(i)), x = k === 1 ? 1 : k === 2 ? -1 : 0; lead += x; own[i] += x; }
    const winner = lead > 0 ? 1 : 2;
    path.forEach((x, depth) => {
      const mover = depth % 2 ? color : 3 - color; // whoever's move led to this node
      x.v++;
      if (winner === mover) x.w++;
      x.kids?.forEach(k => { if (first[k.p] === 3 - mover) { k.av++; if (winner !== mover) k.aw++; } });
    });
  }
  const byVisits = [...tree.kids].sort((x, y) => y.v - x.v), win = byVisits[0].w / Math.max(1, byVisits[0].v);
  const me = color === 1 ? 1 : -1, sure = p => Math.abs(own[root.index(p)] / played);
  // Stop when nothing is left to fight over, so it doesn't fill in its own territory.
  const open = byVisits.filter(k => k.v > 0 && sure(k.p) < .93);
  const lead = own.reduce((n, x) => n + Math.sign(Math.abs(x / played) > .3 ? x : 0), -komi) * me;
  if (!open.length || (passed && lead > 0 && sure(open[0].p) > .6)) return { at: -1, win };
  return { at: root.index(open[0].p), win };
}

if (typeof WorkerGlobalScope !== 'undefined') self.onmessage = e => self.postMessage(think(e.data));

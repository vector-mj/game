// Deadzone's map, north up: a chart drawn from the island itself. The minimap follows you; the full map zooms and pans.
import { drawMarks } from './marks.js';
import { SIZE, HALF } from './world.js';

const GRID = 256, COLS = 'ABCDEFGH', NEAR = 520, MAXZOOM = 8; // metres a grid square and the minimap cover
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// a view: the world point in the middle, k canvas pixels a metre, w canvas pixels a side
export const toScreen = (v, x, z) => [(x - v.cx) * v.k + v.w / 2, (z - v.cz) * v.k + v.w / 2];
export const toWorld = (v, px, py) => [(px - v.w / 2) / v.k + v.cx, (py - v.w / 2) / v.k + v.cz];
export function clampView(s) { // keeps the island under the whole of the full map
  s.zoom = clamp(s.zoom, 1, MAXZOOM);
  const m = HALF - HALF / s.zoom;
  s.cx = clamp(s.cx, -m, m); s.cz = clamp(s.cz, -m, m);
  return s;
}
export const square = (x, z) => COLS[clamp(Math.floor((x + HALF) / GRID), 0, 7)] + (clamp(Math.floor((z + HALF) / GRID), 0, 7) + 1);

// colours
const SEA = '#2d5873', CANOPY = { pine: '#3f6b45', spruce: '#38604a', oak: '#56803f', birch: '#74954a', willow: '#6d9254' };
// drawn by the processor: the graphics card is far slower at thousands of small shapes, and busy with the island
const SOFT = { willReadFrequently: true };
const BANDS = [[0, [150, 204, 208]], [2.5, [112, 176, 196]], [7, [78, 143, 175]], [14, [45, 88, 115]]]; // by depth
const LAND = [[0, [226, 209, 160]], [2, [222, 207, 158]], [3.2, [172, 190, 122]], [30, [184, 194, 128]], [65, [194, 180, 126]], [110, [172, 156, 126]], [160, [196, 190, 180]], [200, [240, 240, 236]]];
function ramp(stops, v) {
  let i = 1;
  while (i < stops.length - 1 && stops[i][0] < v) i++;
  const [a, p] = stops[i - 1], [b, q] = stops[i], t = clamp((v - a) / (b - a), 0, 1);
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
}

// the ground seen from above: colour by surface, lit from the north-west
function terrain(world, trees, n) {
  const step = SIZE / n, H = new Float32Array(n * n), at = i => (i + 0.5) * step - HALF;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = world.height(at(i), at(j));
  const W = 256, cell = SIZE / W, wood = new Float32Array(W * W); // how thick the trees stand
  for (const t of trees) {
    const i = clamp(Math.floor((t.x + HALF) / cell), 0, W - 1), j = clamp(Math.floor((t.z + HALF) / cell), 0, W - 1);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (i + a >= 0 && i + a < W && j + b >= 0 && j + b < W) wood[(j + b) * W + i + a] += (2 - Math.abs(a)) * (2 - Math.abs(b)) / 4;
  }
  const woodAt = (x, z) => {
    const gx = clamp((x + HALF) / cell - 0.5, 0, W - 1.001), gz = clamp((z + HALF) / cell - 0.5, 0, W - 1.001), i = gx | 0, j = gz | 0, fx = gx - i, fz = gz - j, o = j * W + i;
    return (wood[o] * (1 - fx) + wood[o + 1] * fx) * (1 - fz) + (wood[o + W] * (1 - fx) + wood[o + W + 1] * fx) * fz;
  };
  const img = new ImageData(n, n), d = img.data, r = Math.max(1, Math.round(5 / step));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, h = H[k], x = at(i), z = at(j);
    let c;
    if (h < 0) c = ramp(BANDS, -h);
    else {
      const sx = (H[j * n + Math.min(n - 1, i + r)] - H[j * n + Math.max(0, i - r)]) / (2 * r * step), sz = (H[Math.min(n - 1, j + r) * n + i] - H[Math.max(0, j - r) * n + i]) / (2 * r * step);
      c = ramp(LAND, h);
      const mix = (to, t) => { if (t > 0) c = [c[0] + (to[0] - c[0]) * t, c[1] + (to[1] - c[1]) * t, c[2] + (to[2] - c[2]) * t]; };
      if (h > 2.3) {
        mix([112, 148, 86], clamp((woodAt(x, z) - 0.5) / 2.2, 0, 0.9));
        mix([180, 168, 150], clamp((Math.hypot(sx, sz) - 0.7) * 1.5, 0, 0.75)); // bare rock where it is steep
      }
      for (const t of world.towns) if (Math.abs(x - t.x) < t.r + 20 && Math.abs(z - t.z) < t.r + 20) mix([206, 198, 180], clamp((t.r + 14 - Math.hypot(x - t.x, z - t.z)) / 18, 0, 0.85));
      // the sun from the north-west: slopes that face it are light, those away from it dark
      const lit = (2.2 * (sx + sz) + 1.4) / Math.hypot(2.2 * sx, 2.2 * sz, 1) / Math.hypot(1, 1, 1.4), shade = clamp(1 + (lit - 0.707) * 0.5, 0.72, 1.2);
      c = [c[0] * shade, c[1] * shade, c[2] * shade];
    }
    d[k * 4] = c[0]; d[k * 4 + 1] = c[1]; d[k * 4 + 2] = c[2]; d[k * 4 + 3] = 255;
  }
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  cv.getContext('2d', SOFT).putImageData(img, 0, 0);
  return cv;
}

// lines of equal height over an 8 m grid: the shore, thin contours every 10 m, heavy ones every 50
export function contours(height, step = 8) {
  const n = SIZE / step, H = new Float32Array((n + 1) * (n + 1)), out = { shore: [], thin: [], thick: [] };
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) H[j * (n + 1) + i] = height(i * step - HALF, j * step - HALF);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const o = j * (n + 1) + i, x = i * step - HALF, z = j * step - HALF;
    const v = [H[o], H[o + 1], H[o + n + 2], H[o + n + 1]], p = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]];
    const low = Math.min(...v), high = Math.max(...v);
    for (let level = Math.max(0, Math.ceil(low / 10) * 10); level < high; level += 10) {
      const cut = [];
      for (let e = 0; e < 4; e++) {
        const a = v[e], b = v[(e + 1) % 4];
        if ((a > level) !== (b > level)) { const t = (level - a) / (b - a), P = p[e], Q = p[(e + 1) % 4]; cut.push(P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t); }
      }
      const list = out[!level ? 'shore' : level % 50 ? 'thin' : 'thick'];
      for (let k = 0; k + 3 < cut.length; k += 4) list.push(cut[k], cut[k + 1], cut[k + 2], cut[k + 3]);
    }
  }
  return out;
}

const CSS = `
#map { position: fixed; top: 10px; left: 10px; width: 160px; height: 160px; border: 2px solid rgba(255, 255, 255, .35); border-radius: 8px; background: ${SEA}; cursor: pointer; touch-action: none; }
body.touch #map { width: 104px; height: 104px; top: 6px; left: 6px; }
#map.big, body.touch #map.big { top: 50%; left: 50%; width: min(94vmin, 900px); height: min(94vmin, 900px); transform: translate(-50%, -50%); z-index: 5; cursor: grab; margin: 0; padding: 0; }
#mapui { position: fixed; top: 50%; left: 50%; width: min(94vmin, 900px); height: min(94vmin, 900px); transform: translate(-50%, -50%); z-index: 5; pointer-events: none; }
#mapui[hidden], #maplegend[hidden] { display: none; }
#mapbtns { position: absolute; top: 20px; right: 6px; display: flex; flex-direction: column; gap: 4px; pointer-events: auto; }
#mapbtns button { width: 34px; height: 34px; padding: 0; border: 1px solid rgba(255, 255, 255, .5); border-radius: 8px; background: rgba(14, 22, 26, .78); color: #fff; font: 700 17px/1 system-ui, sans-serif; cursor: pointer; }
#maplegend { position: absolute; left: 20px; bottom: 34px; display: grid; grid-template-columns: auto auto; gap: 3px 12px; margin: 0; padding: 7px 9px; list-style: none; border-radius: 8px; background: rgba(14, 22, 26, .84); color: #fff; font: 11px/1.3 system-ui, sans-serif; }
#maplegend i { display: inline-block; width: 12px; height: 8px; margin-right: 5px; }`;
const LEGEND = [['You', '#ffd84a'], ['Squad', '#6cb8ff'], ['Threat', '#ff4b3a'], ['Shop', '#5fd38a'], ['Safe zone', '#4f8cff'], ['Next zone', '#fff'], ['Flight path', '#ffe680'], ['Vehicle', '#e8e2c8'],
  ['Building', '#8b6a5a'], ['Road', '#f6ecc8'], ['Woods', '#709456'], ['Water', '#5f9cb6'], ['Sand', '#e2d1a0'], ['Contour, 10 m', '#8a6a3c'], ['Radio tower ▲', 'transparent']];

export function makeMap({ world, canvas, coarse = false, toggle }) {
  const t0 = performance.now(), mg = canvas.getContext('2d');
  const trees = [], cells = [];
  for (const cell of world.trees.values()) { const list = cell.list.filter(t => CANOPY[t.kind]); if (list.length) { trees.push(...list); cells.push({ x: cell.x, z: cell.z, list }); } }
  const N = coarse ? 1024 : 2048, ground = terrain(world, trees, 1024), lines = {};
  for (const [name, list] of Object.entries(contours(world.height))) {
    const p = lines[name] = new Path2D();
    for (let k = 0; k < list.length; k += 4) { p.moveTo(list[k], list[k + 1]); p.lineTo(list[k + 2], list[k + 3]); }
  }
  const seg = (p, ax, az, bx, bz) => { p.moveTo(ax, az); p.lineTo(bx, bz); };
  const roads = new Path2D(), streets = new Path2D(), F = world.field;
  for (const r of world.roads) seg(roads, ...r);
  for (const t of world.towns) { seg(streets, t.x - t.r, t.z, t.x + t.r, t.z); seg(streets, t.x, t.z - t.r, t.x, t.z + t.r); }

  // everything that stays put, at k pixels a metre with the world's origin at (ox, oy). f: the screen's pixel ratio
  function paint(g, w, k, ox, oy, f, canopies) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = SEA; g.fillRect(0, 0, w, w);
    g.setTransform(k, 0, 0, k, ox, oy);
    g.imageSmoothingQuality = 'high';
    g.drawImage(ground, -HALF, -HALF, SIZE, SIZE);
    const x0 = -ox / k - 16, z0 = -oy / k - 16, x1 = (w - ox) / k + 16, z1 = (w - oy) / k + 16; // what shows
    const px = n => n * f / k, stroke = (path, colour, width) => { g.strokeStyle = colour; g.lineWidth = width; g.stroke(path); };
    g.lineCap = g.lineJoin = 'round';
    stroke(lines.thin, 'rgba(122,88,48,.32)', px(0.6));
    stroke(lines.thick, 'rgba(112,78,40,.6)', px(1.1));
    stroke(lines.shore, '#2f6a86', px(1.2));
    if (canopies) {
      const paths = {};
      for (const c of cells) {
        if (c.x < x0 || c.x > x1 || c.z < z0 || c.z > z1) continue;
        for (const t of c.list) { const p = paths[t.kind] ??= new Path2D(), r = 2.7 * t.s; p.moveTo(t.x + r, t.z); p.arc(t.x, t.z, r, 0, 7); }
      }
      g.save(); g.translate(1.4, 1.4); g.fillStyle = 'rgba(20,40,20,.28)'; for (const p of Object.values(paths)) g.fill(p); g.restore();
      for (const [kind, p] of Object.entries(paths)) { g.fillStyle = CANOPY[kind]; g.fill(p); }
    }
    if (F) {
      g.fillStyle = 'rgba(190,186,170,.75)'; g.fillRect(F.x - 225, F.z - 58, 450, 116);
      g.fillStyle = '#585c60'; g.fillRect(F.x - 210, F.z - 12, 420, 24);
      g.setLineDash([10, 10]); g.strokeStyle = '#e8e6dc'; g.lineWidth = Math.max(0.8, px(0.6)); g.beginPath(); g.moveTo(F.x - 190, F.z); g.lineTo(F.x + 190, F.z); g.stroke(); g.setLineDash([]);
    }
    for (const [path, m, least] of [[roads, 7, 2], [streets, 6, 1.2]]) {
      const width = Math.max(m, px(least));
      stroke(path, '#6d5a3e', width + px(1.4)); stroke(path, '#f6ecc8', width);
    }
    // buildings: thin things are walls, the rest roofs with a shadow to the south-east
    const seen = world.plans.filter(([a, b, c, d]) => c > x0 && a < x1 && d > z0 && b < z1), solid = seen.filter(([a, b, c, d]) => Math.min(c - a, d - b) > 2);
    g.fillStyle = '#6a5348'; for (const [a, b, c, d] of seen) if (Math.min(c - a, d - b) <= 2) g.fillRect(a, b, Math.max(c - a, px(0.8)), Math.max(d - b, px(0.8)));
    g.fillStyle = 'rgba(30,24,18,.35)'; for (const [a, b, c, d] of solid) g.fillRect(a + 2.2, b + 2.2, c - a, d - b);
    g.fillStyle = '#9b7563'; for (const [a, b, c, d] of solid) g.fillRect(a, b, c - a, d - b);
    if (k > 1.1 * f) { g.strokeStyle = '#4e382e'; g.lineWidth = px(0.8); for (const [a, b, c, d] of solid) g.strokeRect(a, b, c - a, d - b); }
    for (const b of world.bridges) {
      const hx = b.alongX ? 24 : Math.max(5, px(2.2)), hz = b.alongX ? Math.max(5, px(2.2)) : 24;
      g.fillStyle = '#3f3a33'; g.fillRect(b.x - hx, b.z - hz, hx * 2, hz * 2);
      const ix = b.alongX ? hx : hx - px(1.3), iz = b.alongX ? hz - px(1.3) : hz;
      g.fillStyle = '#d8d2c0'; g.fillRect(b.x - ix, b.z - iz, ix * 2, iz * 2);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  const bake = document.createElement('canvas'), bk = N / SIZE;
  bake.width = bake.height = N;
  paint(bake.getContext('2d', SOFT), N, bk, N / 2, N / 2, 1, true);

  // ---------- the page: buttons and legend for the full map ----------
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: CSS }));
  const ui = Object.assign(document.createElement('div'), { id: 'mapui', hidden: true });
  ui.innerHTML = `<div id="mapbtns"><button data-do="close" aria-label="Close the map">✕</button><button data-do="in" aria-label="Zoom in">+</button><button data-do="out" aria-label="Zoom out">−</button><button data-do="me" aria-label="Centre on me">◎</button><button data-do="key" aria-label="Legend">?</button></div>`
    + `<ul id="maplegend" hidden>${LEGEND.map(([name, c]) => `<li><i style="background:${c}"></i>${name}</li>`).join('')}</ul>`;
  canvas.after(ui);
  const legend = ui.querySelector('ul');

  const view = { cx: 0, cz: 0, k: 1, w: 1 }, full = { cx: 0, cz: 0, zoom: 1 };
  const cache = document.createElement('canvas'), cg = cache.getContext('2d', SOFT);
  let kept = null, moving = false, big = false, last = null, queued = false;

  const api = {
    view, ms: 0, onTap: null,
    toScreen: (x, z) => toScreen(view, x, z), toWorld: (px, py) => toWorld(view, px, py), // canvas pixels
    eventToWorld(e) { const r = canvas.getBoundingClientRect(), s = view.w / canvas.clientWidth; return toWorld(view, (e.clientX - r.left - canvas.clientLeft) * s, (e.clientY - r.top - canvas.clientTop) * s); },
    draw(G, yaw, open) {
      last = [G, yaw];
      if (open !== big) {
        big = open; ui.hidden = !big; canvas.classList.toggle('big', big);
        if (big) { Object.assign(full, { cx: 0, cz: 0, zoom: 1 }); legend.hidden = canvas.clientWidth < 540; pointers.clear(); moving = false; }
      }
      const f = devicePixelRatio, W = Math.round(canvas.clientWidth * f);
      if (!W) return;
      if (canvas.width !== W) canvas.width = canvas.height = W;
      const me = G.me, w = G.watch(), p = w.state === 'plane' && G.plane ? G.plane.pos : w.s.pos;
      if (big) {
        clampView(full);
        Object.assign(view, { cx: full.cx, cz: full.cz, k: W / SIZE * full.zoom, w: W });
        const fresh = kept && kept.cx === view.cx && kept.cz === view.cz && kept.k === view.k && kept.w === W;
        if (!fresh && !(moving && kept)) { // a sharp drawing for this view; while a finger moves, the last one is stretched
          if (cache.width !== W) cache.width = cache.height = W;
          paint(cg, W, view.k, W / 2 - view.cx * view.k, W / 2 - view.cz * view.k, f, view.k > 0.9 * f);
          kept = { ...view };
        }
        const s = view.k / kept.k, [ax, ay] = toScreen(view, ...toWorld(kept, 0, 0));
        mg.fillStyle = SEA; mg.fillRect(0, 0, W, W);
        mg.drawImage(cache, ax, ay, kept.w * s, kept.w * s);
      } else {
        Object.assign(view, { cx: p.x, cz: p.z, k: W / NEAR, w: W });
        mg.fillStyle = SEA; mg.fillRect(0, 0, W, W);
        mg.drawImage(bake, (p.x - NEAR / 2 + HALF) * bk, (p.z - NEAR / 2 + HALF) * bk, NEAR * bk, NEAR * bk, 0, 0, W, W);
      }
      if (big) { grid(f); names(f); }
      overlays(G, yaw, f);
      if (big) furniture(G, f);
    },
  };

  function text(s, x, y, size, f, colour = '#fff', align = 'center') {
    mg.font = `600 ${size * f}px system-ui, sans-serif`; mg.textAlign = align; mg.textBaseline = 'middle'; mg.lineJoin = 'round';
    mg.lineWidth = 3 * f; mg.strokeStyle = 'rgba(12,22,28,.75)'; mg.strokeText(s, x, y); mg.fillStyle = colour; mg.fillText(s, x, y);
  }

  function grid(f) {
    const { w } = view, lines = (step, style, width) => {
      mg.strokeStyle = style; mg.lineWidth = width; mg.beginPath();
      for (let v = -HALF; v <= HALF; v += step) {
        const [x, y] = toScreen(view, v, v);
        mg.moveTo(x, 0); mg.lineTo(x, w); mg.moveTo(0, y); mg.lineTo(w, y);
      }
      mg.stroke();
    };
    if (full.zoom >= 3) lines(GRID / 4, 'rgba(20,30,40,.13)', f);
    lines(GRID, 'rgba(20,30,40,.35)', f);
    for (let i = 0; i < 8; i++) { // letters along the top, numbers down the side, kept on screen
      const [a, c] = toScreen(view, i * GRID - HALF, i * GRID - HALF), b = a + GRID * view.k, d = c + GRID * view.k;
      if (b > 24 * f && a < w - 24 * f) text(COLS[i], (Math.max(a, 16 * f) + Math.min(b, w)) / 2, 9 * f, 11, f);
      if (d > 24 * f && c < w - 24 * f) text(i + 1, 9 * f, (Math.max(c, 16 * f) + Math.min(d, w)) / 2, 11, f);
    }
  }

  const places = [
    ...world.towns.map(t => [t.name, t.x, t.z - t.r * 0.75, 13]),
    ...(world.harbour ? [['Harbour', world.harbour.x, world.harbour.z, 12]] : []),
    ...(F ? [['Airfield', F.x, F.z - 70, 12]] : []),
    ['Jail', world.jail.x, world.jail.z + 40, 11],
    ...world.sites.filter(s => s.name).map(s => [s.name, s.x, s.z - s.d / 2 - 8, 11, true]),
  ];
  function names(f) {
    const taken = [], small = view.w < 500 * f ? 0.85 : 1;
    for (const [name, x, z, size, minor] of places) { // towns first: a name with no free room is left out
      if (minor && small < 1 && full.zoom < 1.8) continue;
      let [px, py] = toScreen(view, x, z);
      mg.font = `600 ${size * small * f}px system-ui, sans-serif`;
      const half = mg.measureText(name).width / 2 + 3 * f, tall = size * small * f * 0.6;
      if (px < -half || px > view.w + half) continue;
      px = clamp(px, half, view.w - half);
      const free = [0, -2, 2].map(n => py + n * tall).find(y => !taken.some(t => Math.abs(t[0] - px) < t[2] + half && Math.abs(t[1] - y) < t[3] + tall));
      if (free === undefined) continue;
      taken.push([px, free, half, tall]);
      text(name, px, free, size * small, f);
    }
  }

  const here = G => G.me.state === 'plane' && G.plane ? G.plane.pos : G.me.s.pos;

  // ---------- what moves. Marks from other features are drawn at the end of here ----------
  function overlays(G, yaw, f) {
    const W = view.w, k = view.k, me = G.me;
    const X = x => toScreen(view, x, 0)[0], Z = z => toScreen(view, 0, z)[1];
    const dot = (x, z, r, c) => { mg.fillStyle = c; mg.strokeStyle = 'rgba(0,0,0,.65)'; mg.lineWidth = f; mg.beginPath(); mg.arc(X(x), Z(z), r, 0, 7); mg.fill(); mg.stroke(); };
    const tag = (s, x, z, dy) => big && text(s, X(x), Z(z) + dy * f, 10, f);
    for (const s of world.sites) if (!s.name) text('▲', X(s.x), Z(s.z), big ? 12 : 9, f);
    for (const s of world.stations) { mg.fillStyle = '#5fd38a'; mg.strokeStyle = '#0b2a17'; mg.lineWidth = f; mg.fillRect(X(s.x) - 3 * f, Z(s.z) - 3 * f, 6 * f, 6 * f); mg.strokeRect(X(s.x) - 3 * f, Z(s.z) - 3 * f, 6 * f, 6 * f); }
    const S = G.ship;
    if (S && S.wait <= 0 && S.landed && !S.crew.some(Boolean)) { // the tower, on every map, while the gunship can be taken
      const tx = X(F.tower.x), tz = Z(F.tower.z), r = 6 * f; mg.fillStyle = S.taking && Math.floor(G.t * 4) % 2 ? '#ff4b3a' : '#ffd84a';
      mg.beginPath(); mg.moveTo(tx, tz - r); mg.lineTo(tx + r, tz); mg.lineTo(tx, tz + r); mg.lineTo(tx - r, tz); mg.fill();
    }
    if (S && S.wait <= 0 && !S.landed) dot(S.pos.x, S.pos.z, 5 * f, S.team === me.team ? '#6cb8ff' : '#ff4b3a');
    for (const d of G.drops) { dot(d.x, d.z, 6 * f, '#ff4b3a'); dot(d.x, d.z, 3 * f, '#ffe680'); tag('Supply', d.x, d.z, 13); } // supply drops
    if (G.wanted && G.wanted.a !== me) { const p = G.wanted.a.s.pos; dot(p.x, p.z, 7 * f, '#ffd84a'); dot(p.x, p.z, 3.5 * f, '#ff4b3a'); }
    for (const R of G.rides) if (!R.dead) { const t = R.crew.find(Boolean)?.team; dot(R.pos.x, R.pos.z, (R.kind === 'heli' ? 3.5 : 2.5) * f, t === undefined ? '#e8e2c8' : t === me.team ? '#6cb8ff' : '#ff4b3a'); } // cars and helicopters
    const z = G.zone;
    if (z) {
      const r = Math.max(0, z.r * k);
      mg.fillStyle = 'rgba(50,110,255,.28)'; mg.beginPath(); mg.rect(0, 0, W, W); mg.moveTo(X(z.x) + r, Z(z.z)); mg.arc(X(z.x), Z(z.z), r, 0, Math.PI * 2); mg.fill('evenodd');
      mg.lineWidth = 2.5 * f; mg.strokeStyle = '#3f7cff'; mg.beginPath(); mg.arc(X(z.x), Z(z.z), r, 0, 7); mg.stroke();
      if (z.to) for (const [width, c] of [[3.5, 'rgba(0,0,0,.5)'], [1.8, '#fff']]) { mg.lineWidth = width * f; mg.strokeStyle = c; mg.beginPath(); mg.arc(X(z.to.x), Z(z.to.z), Math.max(0, z.to.r * k), 0, 7); mg.stroke(); }
    }
    if (G.plane) {
      const P = G.plane;
      mg.setLineDash([6 * f, 5 * f]);
      for (const [width, c] of [[3.5, 'rgba(0,0,0,.5)'], [1.8, '#ffe680']]) { mg.lineWidth = width * f; mg.strokeStyle = c; mg.beginPath(); mg.moveTo(X(P.start.x), Z(P.start.z)); mg.lineTo(X(P.start.x + P.dir.x * P.len), Z(P.start.z + P.dir.z * P.len)); mg.stroke(); }
      mg.setLineDash([]);
      dot(P.pos.x, P.pos.z, 4 * f, '#ffe680');
    }
    for (const a of G.agents) {
      if (a === me || a.state === 'out' || a.state === 'plane' || a.state === 'jail' || a.inJail !== me.inJail) continue;
      if (a.team === me.team) { dot(a.s.pos.x, a.s.pos.z, (a.state === 'dead' ? 2 : 3.5) * f, a.state === 'down' ? '#ff9c6a' : '#6cb8ff'); if (a.state !== 'dead') tag(a.name, a.s.pos.x, a.s.pos.z, -10); }
      else if (G.uav > 0 && a.state !== 'dead') dot(a.s.pos.x, a.s.pos.z, 3 * f, '#ff4b3a');
    }
    for (const z of G.horde?.list ?? []) if (z.state !== 'dead') dot(z.s.pos.x, z.s.pos.z, 2.5 * z.K.size * f, '#ff4b3a');
    drawMarks(mg, (x, z) => toScreen(view, x, z), G.marks, me, { size: W, f, labels: big });
    const mp = here(G), ax = X(mp.x), az = Z(mp.z), s = Math.sin(yaw), c = Math.cos(yaw), r = 9 * f;
    mg.fillStyle = '#ffd84a'; mg.strokeStyle = '#111'; mg.lineWidth = 1.5 * f; mg.lineJoin = 'round'; mg.beginPath();
    mg.moveTo(ax + s * r, az + c * r); mg.lineTo(ax - s * r * 0.7 + c * r * 0.65, az - c * r * 0.7 - s * r * 0.65); mg.lineTo(ax - s * r * 0.25, az - c * r * 0.25); mg.lineTo(ax - s * r * 0.7 - c * r * 0.65, az - c * r * 0.7 + s * r * 0.65); mg.closePath(); mg.fill(); mg.stroke();
  }

  // the scale bar, north, and the square you are in
  function furniture(G, f) {
    const { w, k } = view, m = [25, 50, 100, 200, 250, 500, 1000].findLast(m => m * k <= w * 0.3) ?? 25, len = m * k, x = w - 12 * f - len, y = w - 12 * f;
    mg.fillStyle = 'rgba(14,22,26,.7)'; mg.fillRect(x - 8 * f, y - 20 * f, len + 16 * f, 28 * f);
    for (let i = 0; i < 4; i++) { mg.fillStyle = i % 2 ? '#222' : '#fff'; mg.fillRect(x + len * i / 4, y - 3 * f, len / 4, 5 * f); }
    text(m < 1000 ? `${m} m` : '1 km', x + len / 2, y - 12 * f, 11, f);
    text('N', 24 * f, 36 * f, 12, f); text('▲', 24 * f, 24 * f, 11, f);
    const p = here(G);
    text(`You: ${square(p.x, p.z)}`, 20 * f, w - 14 * f, 12, f, '#ffd84a', 'left');
  }

  // ---------- fingers, mouse and wheel ----------
  const pointers = new Map();
  let travel = 0;
  const redraw = () => { if (queued || !last) return; queued = true; requestAnimationFrame(() => { queued = false; api.draw(...last, big); }); };
  const local = e => { const r = canvas.getBoundingClientRect(), s = view.w / canvas.clientWidth; return [(e.clientX - r.left - canvas.clientLeft) * s, (e.clientY - r.top - canvas.clientTop) * s]; };
  function zoomAt(px, py, by) { // the point under the finger stays put
    const [x, z] = toWorld(view, px, py), zoom = clamp(full.zoom * by, 1, MAXZOOM), k = view.w / SIZE * zoom;
    Object.assign(full, { zoom, cx: x - (px - view.w / 2) / k, cz: z - (py - view.w / 2) / k });
    Object.assign(view, { cx: clampView(full).cx, cz: full.cz, k });
    redraw();
  }
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    if (!big) return toggle(true);
    canvas.setPointerCapture?.(e.pointerId);
    if (!pointers.size) travel = 0; else travel = 99;
    pointers.set(e.pointerId, local(e));
  });
  canvas.addEventListener('pointermove', e => {
    const was = pointers.get(e.pointerId);
    if (!was || !big) return;
    const now = local(e), other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
    travel += Math.hypot(now[0] - was[0], now[1] - was[1]) / devicePixelRatio;
    if (travel < 6) return;
    moving = true;
    pointers.set(e.pointerId, now);
    const mid = a => other ? [(a[0] + other[0]) / 2, (a[1] + other[1]) / 2] : a, p = mid(was), q = mid(now);
    full.cx -= (q[0] - p[0]) / view.k; full.cz -= (q[1] - p[1]) / view.k;
    Object.assign(view, { cx: clampView(full).cx, cz: full.cz });
    if (other) zoomAt(...q, Math.hypot(now[0] - other[0], now[1] - other[1]) / (Math.hypot(was[0] - other[0], was[1] - other[1]) || 1));
    else redraw();
  });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => {
    if (!pointers.delete(e.pointerId) || pointers.size) return;
    // a tap or click on the full map that was no drag: the one place they are handled
    if (ev === 'pointerup' && travel < 6 && e.button === 0) api.onTap?.(...api.eventToWorld(e));
    moving = false; redraw();
  });
  canvas.addEventListener('wheel', e => {
    if (!big) return;
    e.preventDefault(); e.stopPropagation();
    zoomAt(...local(e), Math.exp(-clamp(e.deltaY, -120, 120) * 0.0025));
  }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  ui.addEventListener('pointerdown', e => {
    e.stopPropagation();
    const what = e.target.dataset?.do;
    if (what === 'close') toggle(false);
    else if (what === 'in' || what === 'out') zoomAt(view.w / 2, view.w / 2, what === 'in' ? 1.6 : 1 / 1.6);
    else if (what === 'key') legend.hidden = !legend.hidden;
    else if (what === 'me' && last) { const me = here(last[0]); Object.assign(full, { zoom: Math.max(full.zoom, 3), cx: me.x, cz: me.z }); redraw(); }
  });

  api.ms = Math.round(performance.now() - t0);
  return api;
}

// What the vehicles are painted with, drawn on canvases (in the worker): worn paint, riveted plate, and a sheet of dials and markings.
// The two paint sheets repeat. In their roughness picture, green is roughness and blue is where the paint is gone.
const { min, max, hypot, PI, sin, cos, floor } = Math;

// marks on the decal sheet, as cells of an 8 by 8 grid: [column, row, across, down]
export const DECAL = {
  dial: [0, 0, 1, 1], dial2: [1, 0, 1, 1], screen: [2, 0, 2, 1], radio: [4, 0, 2, 1], switches: [6, 0, 2, 1],
  star: [0, 1, 2, 2], n27: [2, 1, 2, 1], n54: [4, 1, 2, 1], n08: [6, 1, 2, 1], danger: [2, 2, 3, 1], noStep: [5, 2, 2, 1], arrow: [7, 2, 1, 1],
  hazard: [0, 3, 4, 1], grille: [4, 3, 2, 2], plate: [6, 3, 2, 1], name: [0, 4, 4, 1], rescue: [0, 5, 4, 1], louvres: [6, 4, 2, 2], gunship: [0, 6, 4, 2],
};

function sheet(S, seams) {
  const half = S / 2, k = S / 1024, make = w => { const c = new OffscreenCanvas(w, w), g = c.getContext('2d', { willReadFrequently: true }); return [c, g]; };
  const [color, C] = make(S), [high, H] = make(half), [rough, R] = make(half);
  let s = seams ? 11 : 5; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  C.fillStyle = 'rgb(214,214,212)'; C.fillRect(0, 0, S, S); H.fillStyle = '#808080'; H.fillRect(0, 0, half, half); R.fillStyle = 'rgb(0,200,0)'; R.fillRect(0, 0, half, half);
  // everything is drawn again across the edges, so the sheet repeats with no join
  const wrap = (g, size, x, y, r, draw) => { for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) if (x + dx + r > 0 && x + dx - r < size && y + dy + r > 0 && y + dy - r < size) { g.save(); g.translate(x + dx, y + dy); draw(g); g.restore(); } };
  const blot = (g, size, x, y, r, rgb, a, sy = 1) => wrap(g, size, x, y, r * max(1, sy), g => { g.scale(1, sy); const f = g.createRadialGradient(0, 0, 0, 0, 0, r); f.addColorStop(0, `rgba(${rgb},${a})`); f.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = f; g.fillRect(-r, -r, 2 * r, 2 * r); });
  for (let i = 0; i < 260; i++) blot(C, S, rnd() * S, rnd() * S, (20 + 90 * rnd()) * k, rnd() < 0.5 ? '136,130,110' : '255,255,250', 0.16 + 0.26 * rnd());
  for (let i = 0; i < 26000 * k; i++) { C.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.11)' : 'rgba(255,255,255,0.16)'; C.fillRect(rnd() * S, rnd() * S, 1.5 * k, 1.5 * k); }
  for (let i = 0; i < 130; i++) { // dirt washed down (down the side of a vehicle is up the sheet)
    const x = rnd() * S, y = rnd() * S, len = (30 + 170 * rnd()) * k, w = (1.5 + 5 * rnd()) * k, a = 0.12 + 0.24 * rnd(), rust = rnd() < 0.25;
    wrap(C, S, x, y, len, g => { const f = g.createLinearGradient(0, 0, 0, -len); f.addColorStop(0, `rgba(${rust ? '150,92,48' : '92,84,64'},${a})`); f.addColorStop(1, 'rgba(92,84,64,0)'); g.fillStyle = f; g.fillRect(0, -len, w, len); });
  }
  for (let i = 0; i < 180; i++) { // scratches, down to the metal
    const x = rnd() * S, y = rnd() * S, a = (rnd() - 0.5) * 1.1, len = (6 + 46 * rnd() * rnd()) * k, bare = rnd() < 0.35;
    wrap(C, S, x, y, len, g => { g.strokeStyle = bare ? 'rgba(250,250,250,0.75)' : 'rgba(255,255,255,0.28)'; g.lineWidth = max(0.7, k * (bare ? 1 : 0.8)); g.beginPath(); g.moveTo(0, 0); g.lineTo(cos(a) * len, sin(a) * len); g.stroke(); });
    if (bare) wrap(R, half, x / 2, y / 2, len / 2, g => { g.strokeStyle = 'rgb(0,110,190)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, 0); g.lineTo(cos(a) * len / 2, sin(a) * len / 2); g.stroke(); });
  }
  const line = (x0, y0, x1, y1) => { C.fillStyle = 'rgba(40,42,36,0.6)'; H.fillStyle = '#383838'; if (x0 === x1) { C.fillRect(x0, y0, 2 * k, y1 - y0); C.fillStyle = 'rgba(255,255,250,0.3)'; C.fillRect(x0 + 2 * k, y0, 1.5 * k, y1 - y0); H.fillRect(x0 / 2, y0 / 2, max(1, k), (y1 - y0) / 2); } else { C.fillRect(x0, y0, x1 - x0, 2 * k); C.fillStyle = 'rgba(255,255,250,0.3)'; C.fillRect(x0, y0 + 2 * k, x1 - x0, 1.5 * k); H.fillRect(x0 / 2, y0 / 2, (x1 - x0) / 2, max(1, k)); } };
  const rivet = (x, y) => { C.fillStyle = 'rgba(40,40,34,0.55)'; C.beginPath(); C.arc(x, y, 3 * k, 0, 7); C.fill(); C.fillStyle = 'rgba(255,255,250,0.55)'; C.beginPath(); C.arc(x - k, y - k, 1.6 * k, 0, 7); C.fill(); H.fillStyle = '#d8d8d8'; H.beginPath(); H.arc(x / 2, y / 2, max(0.8, 1.5 * k), 0, 7); H.fill(); };
  if (seams) { // plates with rows of rivets, and a few hatches
    const xs = [0.02, 0.36, 0.68].map(v => v * S), ys = [0.04, 0.27, 0.55, 0.78].map(v => v * S);
    for (const x of xs) { line(x, 0, x, S); for (let y = 8 * k; y < S; y += 21 * k) { rivet(x - 9 * k, y); rivet(x + 12 * k, y); } }
    for (const y of ys) { line(0, y, S, y); for (let x = 10 * k; x < S; x += 21 * k) rivet(x, y + 11 * k); }
    for (const [x, y, w, h] of [[0.1, 0.1, 0.16, 0.11], [0.46, 0.62, 0.12, 0.09], [0.76, 0.33, 0.17, 0.15]].map(a => a.map(v => v * S))) {
      line(x, y, x + w, y); line(x, y + h, x + w, y + h); line(x, y, x, y + h); line(x + w, y, x + w, y + h);
      for (const [u, v] of [[0.08, 0.12], [0.5, 0.12], [0.92, 0.12], [0.08, 0.88], [0.5, 0.88], [0.92, 0.88]]) rivet(x + u * w, y + v * h);
      for (let i = 0; i < 30; i++) blot(C, S, x + rnd() * w, y + h * rnd(), (5 + 14 * rnd()) * k, '120,112,90', 0.16);
    }
  }
  for (let i = 0; i < 230; i++) { // chips: bare metal with a brown edge
    const x = rnd() * S, y = rnd() * S, r = (1.8 + 11 * rnd() * rnd() * rnd()) * k, shape = Array.from({ length: 9 }, () => 0.35 + rnd());
    const blob = (g, q) => { g.beginPath(); shape.forEach((v, j) => g[j ? 'lineTo' : 'moveTo'](cos(j / 9 * 2 * PI) * r * v * q, sin(j / 9 * 2 * PI) * r * v * q)); g.fill(); };
    wrap(C, S, x, y, r * 3, g => { g.fillStyle = 'rgba(104,62,34,0.75)'; blob(g, 1.6); g.fillStyle = '#f4f2ee'; blob(g, 1); });
    wrap(R, half, x / 2, y / 2, r, g => { g.fillStyle = 'rgb(0,100,255)'; blob(g, 0.5); });
    wrap(H, half, x / 2, y / 2, r, g => { g.fillStyle = '#5c5c5c'; blob(g, 0.5); });
  }
  for (let i = 0; i < 40; i++) { const x = rnd() * S, y = rnd() * S; for (let j = 0; j < 9; j++) blot(C, S, x + (rnd() - 0.5) * 34 * k, y + (rnd() - 0.5) * 34 * k, (2 + 9 * rnd()) * k, '128,74,36', 0.5); } // rust coming through
  for (let i = 0; i < 90; i++) blot(R, half, rnd() * half, rnd() * half, (10 + 45 * rnd()) * k, rnd() < 0.5 ? '0,130,0' : '0,255,0', 0.4);
  // heights to normals, joined at the edges
  const h = H.getImageData(0, 0, half, half).data, out = H.createImageData(half, half), o = out.data, at = (x, y) => h[((y + half) % half * half + (x + half) % half) * 4];
  for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) {
    const i = (y * half + x) * 4, nx = -(at(x + 1, y) - at(x - 1, y)) / 255 * 1.5, ny = -(at(x, y + 1) - at(x, y - 1)) / 255 * 1.5, l = hypot(nx, ny, 1);
    o[i] = (nx / l + 1) * 127.5; o[i + 1] = (ny / l + 1) * 127.5; o[i + 2] = (1 / l + 1) * 127.5; o[i + 3] = 255;
  }
  H.putImageData(out, 0, 0);
  return [color, high, rough];
}

function decals(S) {
  const c = new OffscreenCanvas(S, S), g = c.getContext('2d'), u = S / 8;
  let s = 3; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  const cell = (name, draw) => { const [x, y, w, h] = DECAL[name]; g.save(); g.translate(x * u, y * u); g.beginPath(); g.rect(1, 1, w * u - 2, h * u - 2); g.clip(); g.scale(u / 100, u / 100); draw(w * 100, h * 100); g.restore(); };
  const box = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const disc = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const word = (text, x, y, px, col, width) => { g.font = `700 ${px}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(text, x, y, width); };
  for (const [name, needle] of [['dial', 4.1], ['dial2', 5.3]]) cell(name, () => {
    disc(50, 50, 48, '#9aa0a2'); disc(50, 50, 42, '#14171a');
    for (let i = 0; i <= 24; i++) { const a = 0.75 * PI + i / 24 * 1.5 * PI; g.strokeStyle = i > 19 ? '#d8422c' : '#e8ece4'; g.lineWidth = i % 4 ? 1.5 : 3.5; g.beginPath(); g.moveTo(50 + cos(a) * (i % 4 ? 35 : 31), 50 + sin(a) * (i % 4 ? 35 : 31)); g.lineTo(50 + cos(a) * 39, 50 + sin(a) * 39); g.stroke(); }
    g.strokeStyle = '#ffb030'; g.lineWidth = 4; g.beginPath(); g.moveTo(50, 50); g.lineTo(50 + cos(needle) * 32, 50 + sin(needle) * 32); g.stroke(); disc(50, 50, 6, '#777'); word(name === 'dial' ? 'km/h' : 'rpm', 50, 70, 13, '#cfd6cc');
  });
  cell('screen', () => { box(0, 0, 200, 100, '#22282a'); box(8, 8, 184, 84, '#0c2420'); g.strokeStyle = '#48d890'; g.lineWidth = 2; for (const r of [14, 26, 38]) { g.beginPath(); g.arc(60, 50, r, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(60, 50); g.lineTo(90, 26); g.stroke(); disc(78, 62, 3, '#c8ffd8'); for (let i = 0; i < 5; i++) box(112, 18 + i * 14, 30 + 40 * rnd(), 5, '#48d890'); });
  cell('radio', () => { box(0, 0, 200, 100, '#2a2e2c'); box(12, 14, 96, 34, '#1a2a14'); word('118.40', 60, 32, 26, '#b8e060'); for (const x of [132, 172]) { disc(x, 34, 18, '#111'); disc(x, 34, 12, '#555c5e'); box(x - 1, 20, 3, 12, '#eee'); } for (let i = 0; i < 6; i++) box(14 + i * 30, 66, 20, 18, i === 1 ? '#a83828' : '#8a9092'); });
  cell('switches', () => { box(0, 0, 200, 100, '#23262a'); for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) { const x = 18 + i * 27, y = 28 + j * 44; disc(x, y, 9, '#0c0d0e'); box(x - 3, y - (i + j) % 2 * 14 - 2, 6, 16, '#c8ccce'); box(x - 10, y + 13, 20, 4, '#d8d8c8'); } });
  const star = (x, y, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -PI / 2 + i * PI / 5, q = i % 2 ? r * 0.42 : r; g[i ? 'lineTo' : 'moveTo'](x + cos(a) * q, y + sin(a) * q); } g.fill(); };
  cell('star', () => { g.strokeStyle = 'rgba(228,226,208,0.9)'; g.lineWidth = 11; g.beginPath(); g.arc(100, 100, 86, 0, 7); g.stroke(); g.fillStyle = 'rgba(228,226,208,0.9)'; star(100, 104, 74); });
  for (const n of ['27', '54', '08']) cell('n' + n, () => word(n, 100, 54, 92, 'rgba(232,230,214,0.92)'));
  cell('danger', () => { box(6, 14, 288, 72, '#d8b02c'); box(12, 20, 276, 60, '#1c1d18'); word('DANGER ROTOR', 150, 52, 36, '#e8c038', 260); });
  cell('noStep', () => word('NO STEP', 100, 52, 36, 'rgba(236,232,210,0.85)'));
  cell('arrow', () => { g.fillStyle = '#d8b02c'; g.beginPath(); g.moveTo(10, 36); g.lineTo(54, 36); g.lineTo(54, 14); g.lineTo(94, 50); g.lineTo(54, 86); g.lineTo(54, 64); g.lineTo(10, 64); g.fill(); });
  cell('hazard', () => { box(0, 0, 400, 100, '#d8ac24'); g.fillStyle = '#1a1b18'; for (let x = -100; x < 420; x += 70) { g.beginPath(); g.moveTo(x, 100); g.lineTo(x + 35, 100); g.lineTo(x + 135, 0); g.lineTo(x + 100, 0); g.fill(); } });
  cell('grille', () => { box(0, 0, 200, 200, '#0e0f10'); g.strokeStyle = '#7c8286'; g.lineWidth = 4; for (let i = 8; i < 200; i += 15) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 200); g.moveTo(0, i); g.lineTo(200, i); g.stroke(); } });
  cell('louvres', () => { for (let y = 14; y < 196; y += 24) { box(14, y, 172, 9, 'rgba(8,9,8,0.9)'); box(14, y + 9, 172, 4, 'rgba(235,238,225,0.3)'); } });
  cell('plate', () => { box(8, 10, 184, 80, '#d8d8cc'); box(14, 16, 172, 68, '#20262c'); word('PF 4172', 100, 52, 40, '#e8e8dc', 160); });
  cell('name', () => word('KINGFISHER', 200, 54, 66, 'rgba(236,232,214,0.95)', 380));
  cell('rescue', () => { word('RESCUE', 160, 54, 62, '#e0bc38'); g.fillStyle = '#e0bc38'; g.beginPath(); g.moveTo(300, 24); g.lineTo(360, 50); g.lineTo(300, 76); g.fill(); word('PULL', 45, 54, 30, '#e0bc38'); });
  cell('gunship', () => { word('GS-61', 200, 80, 108, 'rgba(34,38,40,0.92)'); word('STORM PETREL', 200, 160, 42, 'rgba(34,38,40,0.85)', 360); });
  g.globalCompositeOperation = 'destination-out'; // the paint of the markings has worn too
  for (let i = 0; i < 2600; i++) { const x = rnd() * S, y = u + rnd() * (S - u), r = 0.5 + rnd() * rnd() * S / 240; g.fillStyle = `rgba(0,0,0,${0.4 + 0.6 * rnd()})`; g.fillRect(x, y, r, r); }
  return c;
}

export function paintLivery(size) { // size: width of the paint sheets
  return [...sheet(size, false), ...sheet(size, true), decals(floor(size / 2))].map(c => c.transferToImageBitmap());
}

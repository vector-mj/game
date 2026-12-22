// The sounds of every gun, computed sample by sample from noise and tones: no files.
// A shot is a crack, a body of noise that darkens, a low thump, the ring of metal, the action working,
// the roll of open air and two echoes off the hills. Far off it has its own, duller sound.

const RATE = 32000, FAR = 16000;

// crack [level, seconds, above Hz] · body [Hz, width Q, seconds, level] · thump [from Hz, to Hz, seconds, level]
// ring [Hz, seconds, level] · act: the action, as clicks [at, Hz, Q, seconds, level] · tail [seconds, below Hz, level] · hard: how hard it is driven
const SHOTS = {
  pistol: { crack: [1.2, 0.003, 2800], body: [1500, 0.9, 0.022, 1.5], thump: [210, 70, 0.03, 0.6], act: [[0.035, 3200, 4, 0.006, 0.3], [0.07, 2300, 4, 0.008, 0.25]], tail: [0.13, 900, 0.22], hard: 2.2, peak: 0.72 },
  oldpistol: { crack: [0.9, 0.003, 3400], body: [2200, 2.4, 0.034, 1.5], thump: [280, 100, 0.025, 0.4], ring: [1150, 0.07, 0.34], act: [[0.045, 1900, 5, 0.012, 0.55], [0.095, 2700, 6, 0.01, 0.5]], tail: [0.15, 1100, 0.2], hard: 1.8, peak: 0.7 },
  revolver: { crack: [1.3, 0.004, 2000], body: [780, 0.8, 0.05, 1.7], thump: [170, 42, 0.07, 1.3], ring: [2350, 0.14, 0.18], act: [[0.012, 5200, 2, 0.03, 0.18]], tail: [0.36, 700, 0.5], hard: 2.8, peak: 0.9 },

  smg: { crack: [1, 0.0025, 3000], body: [1900, 1, 0.018, 1.4], thump: [190, 80, 0.022, 0.5], act: [[0.022, 2600, 5, 0.007, 0.45], [0.048, 3600, 4, 0.004, 0.25]], tail: [0.1, 1200, 0.18], hard: 2, peak: 0.66 },
  drumsmg: { crack: [0.7, 0.003, 2200], body: [900, 0.9, 0.028, 1.6], thump: [160, 60, 0.035, 0.9], ring: [430, 0.05, 0.12], act: [[0.024, 1300, 3, 0.012, 0.6], [0.05, 850, 3, 0.012, 0.35]], tail: [0.13, 750, 0.25], hard: 2.4, peak: 0.72 },
  tubesmg: { crack: [0.8, 0.003, 2600], body: [1200, 2.2, 0.024, 1.5], thump: [180, 75, 0.025, 0.5], ring: [540, 0.09, 0.28], act: [[0.02, 1700, 6, 0.014, 0.65], [0.055, 1100, 5, 0.014, 0.5]], tail: [0.1, 1000, 0.16], hard: 2, peak: 0.66 },

  rifle: { crack: [1.4, 0.004, 2500], body: [1300, 0.8, 0.04, 1.6], thump: [160, 46, 0.055, 0.9], act: [[0.03, 2900, 4, 0.006, 0.3], [0.062, 2100, 4, 0.007, 0.22]], tail: [0.26, 750, 0.45], hard: 2.4, peak: 0.84 },
  heavyar: { crack: [1.2, 0.005, 1900], body: [720, 0.7, 0.062, 1.8], thump: [130, 38, 0.075, 1.4], ring: [320, 0.07, 0.14], act: [[0.04, 1500, 3, 0.012, 0.45], [0.085, 1000, 3, 0.012, 0.3]], tail: [0.34, 620, 0.55], hard: 3, peak: 0.9 },
  bullpup: { crack: [1.3, 0.003, 3100], body: [1700, 1.1, 0.033, 1.5], thump: [200, 60, 0.04, 0.7], ring: [900, 0.025, 0.1], act: [[0.014, 3300, 6, 0.009, 0.7], [0.038, 2400, 5, 0.008, 0.45]], tail: [0.2, 950, 0.34], hard: 2.2, peak: 0.8 },
  carbine: { crack: [1.5, 0.005, 2200], body: [860, 0.9, 0.055, 1.7], thump: [145, 40, 0.07, 1.2], ring: [1620, 0.09, 0.1], act: [[0.05, 1800, 5, 0.014, 0.4], [0.1, 1350, 5, 0.014, 0.35]], tail: [0.45, 800, 0.6], hard: 2.6, peak: 0.92 },
  boltrifle: { crack: [1.7, 0.006, 1800], body: [620, 0.7, 0.075, 1.8], thump: [120, 32, 0.1, 1.4], tail: [0.75, 560, 0.75], hard: 3, peak: 0.95 },
  dmr: { crack: [1.6, 0.0045, 2900], body: [1050, 1, 0.05, 1.5], thump: [150, 44, 0.06, 0.9], ring: [760, 0.05, 0.12], act: [[0.045, 2500, 5, 0.008, 0.35]], tail: [0.55, 850, 0.65], hard: 2.2, peak: 0.88 },

  shotgun: { crack: [0.8, 0.006, 1500], body: [480, 0.45, 0.1, 2.1], thump: [115, 30, 0.11, 1.7], tail: [0.4, 520, 0.6], hard: 3.4, peak: 0.95 },
  double: { crack: [0.9, 0.007, 1200], body: [360, 0.45, 0.13, 2.2], thump: [92, 26, 0.15, 2], ring: [210, 0.12, 0.22], act: [[0.004, 3800, 4, 0.004, 0.4], [0.014, 3100, 4, 0.004, 0.4]], tail: [0.5, 430, 0.7], hard: 3.8, peak: 0.98 },
  autoshot: { crack: [0.9, 0.004, 2000], body: [650, 0.55, 0.066, 2], thump: [135, 44, 0.065, 1.3], act: [[0.05, 1150, 3, 0.02, 0.6], [0.12, 1600, 4, 0.016, 0.55]], tail: [0.28, 650, 0.42], hard: 3, peak: 0.9 },

  lmg: { crack: [1.1, 0.004, 2400], body: [1000, 0.75, 0.045, 1.7], thump: [140, 50, 0.055, 1.2], act: [[0.028, 2300, 4, 0.008, 0.45], [0.042, 4300, 7, 0.006, 0.3], [0.066, 3700, 7, 0.006, 0.22]], tail: [0.24, 700, 0.42], hard: 2.6, peak: 0.86 },
  oldlmg: { crack: [0.9, 0.005, 1700], body: [680, 1.2, 0.055, 1.8], thump: [125, 46, 0.065, 1.3], ring: [1150, 0.1, 0.11], act: [[0.05, 950, 4, 0.018, 0.65], [0.09, 1450, 6, 0.012, 0.35]], tail: [0.3, 600, 0.45], hard: 2.6, peak: 0.88 },

  sniper: { crack: [2.2, 0.006, 2600], body: [1100, 0.8, 0.065, 1.6], thump: [135, 34, 0.1, 1.4], tail: [1, 760, 0.85], hard: 3, peak: 0.97, snap: 0.009 },
  heavysniper: { crack: [2, 0.009, 1300], body: [340, 0.55, 0.16, 2.3], thump: [80, 20, 0.22, 2.4], ring: [150, 0.25, 0.3], act: [[0.09, 700, 3, 0.03, 0.4]], tail: [1.3, 420, 1], hard: 4, peak: 0.99, snap: 0.014 },
};

// the hands: clicks as above, swish [at, from Hz, to Hz, seconds, level], ring [at, Hz, seconds, level]
const HANDS = {
  magOut: { click: [[0, 3000, 3, 0.006, 0.6], [0.025, 1500, 3, 0.01, 0.35]], swish: [[0.02, 2200, 900, 0.16, 0.18]], peak: 0.4 },
  magIn: { click: [[0, 1100, 2, 0.014, 0.8], [0.014, 3500, 3, 0.005, 0.5], [0.07, 800, 2, 0.02, 0.6]], ring: [[0, 880, 0.02, 0.15]], peak: 0.55 },
  bolt: { click: [[0, 2600, 3, 0.008, 0.7], [0.09, 1900, 3, 0.01, 0.9], [0.1, 4200, 3, 0.005, 0.4]], swish: [[0, 1500, 2600, 0.09, 0.2]], peak: 0.55 },
  drumOut: { click: [[0, 2100, 3, 0.01, 0.6], [0.05, 700, 2, 0.02, 0.6]], swish: [[0.05, 1200, 500, 0.2, 0.3]], ring: [[0.05, 390, 0.09, 0.2]], peak: 0.45 },
  drumIn: { click: [[0.05, 600, 2, 0.03, 1], [0.13, 2400, 4, 0.008, 0.7]], swish: [[0, 700, 1500, 0.07, 0.3]], ring: [[0.05, 310, 0.11, 0.3], [0.13, 1300, 0.03, 0.15]], peak: 0.6 },
  boxOpen: { click: [[0, 1600, 3, 0.012, 0.7], [0.11, 900, 3, 0.016, 0.8]], ring: [[0.11, 640, 0.07, 0.2]], peak: 0.5 },
  boxShut: { click: [[0, 700, 2, 0.025, 1], [0.012, 2600, 3, 0.008, 0.5]], ring: [[0, 420, 0.09, 0.3]], peak: 0.65 },
  belt: { click: [0, 1, 2, 3, 4, 5, 6].map(k => [k * 0.043, 3900 + (k % 3) * 500, 7, 0.005, 0.5]), swish: [[0, 3000, 2200, 0.3, 0.12]], peak: 0.4 },
  boltBack: { click: [[0, 2400, 4, 0.008, 0.8], [0.14, 1300, 3, 0.014, 0.9]], swish: [[0.03, 900, 2000, 0.1, 0.35]], peak: 0.55 },
  boltHome: { click: [[0.08, 1500, 3, 0.012, 0.9], [0.15, 800, 2, 0.02, 1], [0.152, 3200, 4, 0.006, 0.4]], swish: [[0, 1900, 900, 0.09, 0.35]], ring: [[0.15, 1050, 0.03, 0.15]], peak: 0.65 },
  boltWork: { click: [[0, 2400, 4, 0.007, 0.7], [0.15, 1200, 3, 0.012, 0.8], [0.29, 1600, 3, 0.012, 0.8], [0.39, 800, 2, 0.018, 0.9]], swish: [[0.04, 900, 2100, 0.09, 0.3], [0.19, 2000, 900, 0.09, 0.3]], peak: 0.55 },
  pump: { click: [[0, 1000, 2, 0.02, 0.9], [0.09, 700, 2, 0.025, 1], [0.2, 1400, 3, 0.016, 0.9], [0.205, 3000, 4, 0.006, 0.4]], swish: [[0.01, 700, 1600, 0.08, 0.5], [0.12, 1700, 700, 0.08, 0.45]], peak: 0.65 },
  clipIn: { click: [[0.02, 2700, 5, 0.006, 0.5], [0.07, 1900, 5, 0.008, 0.6], [0.12, 1200, 3, 0.02, 1]], swish: [[0, 3200, 1500, 0.13, 0.3]], ring: [[0.12, 1750, 0.03, 0.15]], peak: 0.55 },
  ping: { click: [[0, 3500, 3, 0.004, 0.5]], ring: [[0, 2870, 0.22, 0.5], [0, 4730, 0.16, 0.35], [0.001, 7010, 0.09, 0.2], [0.21, 3050, 0.06, 0.12], [0.34, 3010, 0.04, 0.06]], peak: 0.5 },
  cylOpen: { click: [[0, 3100, 4, 0.006, 0.7], [0.08, 1700, 4, 0.01, 0.6]], ring: [[0.08, 2100, 0.04, 0.15]], peak: 0.45 },
  round: { click: [[0, 4200, 5, 0.004, 0.5], [0.05, 2600, 5, 0.007, 0.7], [0.11, 3600, 5, 0.004, 0.3]], ring: [[0.05, 3300, 0.025, 0.12]], peak: 0.35 },
  cylShut: { click: [[0, 1900, 3, 0.012, 1], [0.008, 3900, 4, 0.005, 0.5]], ring: [[0, 1450, 0.05, 0.25]], peak: 0.55 },
  shell: { click: [[0, 1800, 3, 0.008, 0.5], [0.06, 950, 2, 0.018, 0.9]], swish: [[0.005, 800, 1400, 0.06, 0.25]], peak: 0.45 },
  breakOpen: { click: [[0, 2500, 4, 0.008, 0.8], [0.12, 650, 2, 0.03, 1]], swish: [[0.02, 600, 1100, 0.11, 0.3]], ring: [[0.12, 520, 0.07, 0.2]], peak: 0.6 },
  breakShut: { click: [[0, 750, 1.5, 0.028, 1], [0.008, 2200, 3, 0.012, 0.7]], ring: [[0, 360, 0.08, 0.35], [0, 1250, 0.03, 0.2]], peak: 0.75 },
  // a silenced shot: the cough of the gas and the action working, little else
  hush: { click: [[0, 750, 0.8, 0.02, 1.4], [0.004, 2600, 2, 0.008, 0.25], [0.035, 2300, 4, 0.006, 0.3], [0.06, 1500, 3, 0.008, 0.25]], swish: [[0, 1800, 500, 0.11, 0.5]], peak: 0.4 },
  hushBig: { click: [[0, 380, 0.7, 0.035, 2], [0.003, 1800, 2, 0.01, 0.3], [0.05, 1700, 4, 0.008, 0.3]], swish: [[0, 1300, 300, 0.2, 0.7]], ring: [[0.002, 180, 0.04, 0.25]], peak: 0.55 },
  step_water: { click: [[0.02, 900, 1, 0.03, 0.5]], swish: [[0, 2600, 500, 0.22, 0.8], [0.06, 1400, 3200, 0.12, 0.3]], peak: 0.6 },
  dry: { click: [[0, 3300, 5, 0.004, 0.8], [0.018, 1400, 4, 0.006, 0.4]], ring: [[0, 2500, 0.012, 0.12]], peak: 0.35 },
};

let seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, noise = () => rnd() * 2 - 1;
function biquad(type, hz, q, rate) { // one sample in, one out
  const w = 2 * Math.PI * Math.min(hz, rate * 0.45) / rate, cos = Math.cos(w), a = Math.sin(w) / (2 * q), a0 = 1 + a;
  const [b0, b1, b2] = type === 'low' ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2] : type === 'high' ? [(1 + cos) / 2, -1 - cos, (1 + cos) / 2] : [a, 0, -a];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return x => { const y = (b0 * x + b1 * x1 + b2 * x2 + 2 * cos * y1 - (1 - a) * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
// adds gen(seconds) to the sound from `at`, rising for `up` seconds and dying away with time `decay`
function layer(d, rate, at, level, decay, up, gen) {
  const from = Math.round(at * rate), to = Math.min(d.length, from + Math.ceil((up + decay * 7) * rate));
  for (let i = from; i < to; i++) { const t = (i - from) / rate; d[i] += level * gen(t) * (t < up ? t / up : Math.exp(-(t - up) / decay)); }
}
const hiss = (type, hz, q, rate) => { const f = biquad(type, hz, q, rate); return () => f(noise()); };
function sweep(from, to, over) { let p = 0, last = 0; return t => { const dt = t - last; last = t; p += 2 * Math.PI * from * (to / from) ** Math.min(1, t / over) * dt; return Math.sin(p); }; }
const sine = hz => t => Math.sin(2 * Math.PI * hz * t);
function finish(d, rate, peak) { // as loud as asked, never over, and no tick at the end
  let max = 0;
  for (const v of d) max = Math.max(max, Math.abs(v));
  const fade = Math.floor(rate * 0.04);
  for (let i = 0; i < d.length; i++) d[i] *= peak / (max || 1) * Math.min(1, (d.length - 1 - i) / fade);
  return d;
}

export function shot(name, far = false) {
  const g = SHOTS[name], rate = far ? FAR : RATE, [tail, cut, roll] = g.tail, d = new Float32Array(Math.ceil(rate * Math.min(2.6, 0.45 + tail * (far ? 2.1 : 1.7))));
  const [hz, q, len, k] = g.body, [f0, f1, td, tk] = g.thump;
  const band = biquad('band', far ? Math.min(hz, 500) : hz, far ? 0.6 : q, rate), open = hiss('low', 500, 0.7, rate);
  let soft = 0;
  layer(d, rate, 0, k * (far ? 1.2 : 2), len * (far ? 2.5 : 1), far ? 0.012 : 0.0005, t => { // the blast of the muzzle, darkening as it goes
    const n = noise(), a = 1 - Math.exp(-2 * Math.PI * (far ? 700 : 700 + 8000 * Math.exp(-t / (len * 0.8))) / rate);
    return soft += a * (band(n) * 1.6 + n * 0.25 - soft);
  });
  layer(d, rate, 0, tk * (far ? 0.7 : 0.8), td * (far ? 1.6 : 1), far ? 0.01 : 0.002, sweep(f0, f1, td * 3));
  if (!far) {
    const [ck, cd, above] = g.crack;
    layer(d, rate, 0, ck, cd, 0.0002, hiss('high', above, 0.7, rate));
    if (g.snap) layer(d, rate, g.snap, ck * 0.6, cd * 0.5, 0.0002, hiss('high', above * 1.3, 0.7, rate)); // the second snap of a very fast bullet
  }
  for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * g.hard * (far ? 0.5 : 1)); // overdriven, as a real shot is to the ear
  if (!far) {
    if (g.ring) { const [rz, rd, rk] = g.ring; for (const [m, a] of [[1, 1], [2.32, 0.5]]) layer(d, rate, 0.004, rk * a, rd, 0.002, sine(rz * m)); }
    for (const [at, f, cq, decay, level] of g.act ?? []) layer(d, rate, at, level * cq * 0.6, decay, 0.0003, hiss('band', f, cq, rate));
  }
  layer(d, rate, far ? 0.04 : 0.012, roll * (far ? 1.6 : 1), tail * (far ? 1 : 0.55), far ? 0.08 : 0.03, open);
  for (const [at, level] of [[0.13, 0.5], [0.31, 0.3]]) layer(d, rate, at * (0.6 + tail * 0.6), roll * level * (far ? 1.8 : 1), tail * 0.2 + 0.02, 0.015, hiss('band', hz * 0.45, 0.8, rate));
  return finish(d, rate, far ? g.peak * 0.7 : g.peak);
}

export function hand(name) {
  const g = HANDS[name], rate = RATE;
  const end = Math.max(...(g.click ?? []).map(c => c[0] + c[3] * 7), ...(g.swish ?? []).map(s => s[0] + s[3]), ...(g.ring ?? []).map(r => r[0] + r[2] * 6));
  const d = new Float32Array(Math.ceil(rate * (end + 0.05)));
  for (const [at, hz, q, decay, level] of g.click ?? []) layer(d, rate, at, level * q, decay, 0.0003, hiss('band', hz, q, rate));
  for (const [at, from, to, len, level] of g.swish ?? []) {
    const a = hiss('band', from, 1.5, rate), b = hiss('band', to, 1.5, rate);
    layer(d, rate, at, level * 2, len * 0.3, len * 0.4, t => { const u = Math.min(1, t / len); return a() * (1 - u) + b() * u; });
  }
  for (const [at, hz, decay, level] of g.ring ?? []) layer(d, rate, at, level, decay, 0.0005, sine(hz));
  return finish(d, rate, g.peak);
}

export const SHOT_NAMES = Object.keys(SHOTS), HAND_NAMES = Object.keys(HANDS);
export async function makeGunSounds(add) {
  const rest = () => new Promise(r => setTimeout(r));
  for (const name of HAND_NAMES) add(name, [hand(name)], RATE);
  for (const name of SHOT_NAMES) {
    await rest();
    const one = shot(name); await rest(); add(name, [one, shot(name)], RATE); await rest(); add(name + 'Far', [shot(name, true)], FAR); // in pieces: each takes a while
  }
}

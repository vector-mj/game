// The sounds of the dead, made from numbers like the rest.
const rand = () => Math.random() * 2 - 1;
// a throat: a rough buzz with a moving pitch, through two hollow places, with breath in it
function voice(sr, len, f0, f1, { rough = 0.4, breath = 0.3, form = [500, 1100], wet = 0 } = {}) {
  const n = Math.floor(sr * len), out = new Float32Array(n);
  let ph = 0, jitter = 0, bub = 0;
  const res = form.map(f => ({ c: 2 * Math.cos(2 * Math.PI * f / sr) * 0.97, a: 0, b: 0 }));
  for (let i = 0; i < n; i++) {
    const k = i / n;
    if (i % 90 === 0) { jitter = rand() * rough; if (wet && Math.random() < wet) bub = 1; }
    ph = (ph + (f0 + (f1 - f0) * k) * (1 + jitter * 0.5 + 0.08 * Math.sin(i / sr * 31)) / sr) % 1;
    const src = (ph < 0.35 ? ph / 0.35 : (1 - ph) / 0.65) - 0.5 + rand() * breath;
    let y = 0;
    for (const r of res) { const v = src * 0.06 + r.c * r.a - 0.9409 * r.b; r.b = r.a; r.a = v; y += v; }
    bub *= 0.996;
    out[i] = Math.tanh(y * 2.2) * Math.min(1, k * 9, (1 - k) * 4) * (1 - 0.6 * bub * Math.sin(i / sr * 260));
  }
  return out;
}
function noise(sr, len, { low = 0.3, drops = 0, fade = 3 } = {}) { // wet things: tearing, spitting, splashing
  const n = Math.floor(sr * len), out = new Float32Array(n);
  let v = 0, d = 0;
  for (let i = 0; i < n; i++) {
    v += (rand() - v) * low;
    if (drops && Math.random() < drops / sr) d = 1;
    d *= 0.992;
    out[i] = (v + d * rand() * 0.7) * Math.min(1, i / (sr * 0.005)) * Math.exp(-i / n * fade);
  }
  return out;
}
const SOUNDS = {
  groan: sr => voice(sr, 1.3, 92, 66, { form: [420, 900], breath: 0.45 }),
  growl: sr => voice(sr, 0.8, 70, 95, { rough: 0.9, form: [360, 820] }),
  snarl: sr => voice(sr, 0.5, 130, 90, { rough: 1.2, breath: 0.7, form: [700, 1700] }),
  shriek: sr => voice(sr, 0.9, 520, 340, { rough: 0.7, breath: 0.6, form: [1300, 2600] }),
  gurgle: sr => voice(sr, 0.9, 80, 60, { rough: 0.6, wet: 0.12, form: [300, 700] }),
  roar: sr => voice(sr, 1.6, 62, 40, { rough: 1, breath: 0.5, form: [260, 620] }),
  death: sr => voice(sr, 0.9, 150, 45, { rough: 0.8, wet: 0.08, form: [500, 1000] }),
  spit: sr => noise(sr, 0.35, { low: 0.5, drops: 90, fade: 4 }),
  splash: sr => noise(sr, 1.1, { low: 0.18, drops: 160, fade: 3.5 }),
  rip: sr => noise(sr, 0.4, { low: 0.12, drops: 220, fade: 4.5 }),
};
export const horrorSound = (name, sr) => SOUNDS[name](sr);
export const HORRORS = Object.keys(SOUNDS);
export function loadHorror(fx) { // beside the other sounds, once audio is running
  const S = fx.sound;
  if (!S?.buf || S.buf.gurgle) return;
  for (const name of HORRORS) { const d = horrorSound(name, S.ac.sampleRate), b = S.ac.createBuffer(1, d.length, S.ac.sampleRate); b.copyToChannel(d, 0); S.buf[name] = b; }
}

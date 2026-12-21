// Effects: bullet trails, flashes, blood, dust, sparks, shells and marks, and every sound, all made by code.
import * as THREE from '../../vendor/three.js';

const V = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function makeFx(scene) {
  // small flying pieces: blood drops, dust, sparks, chips and shells
  const MAX = 700, bits = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), MAX), live = [], free = [];
  bits.frustumCulled = false; bits.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new V(), sc = new V(), c = new THREE.Color(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MAX; i++) { free.push(i); bits.setMatrixAt(i, zero); bits.setColorAt(i, c.set(0xffffff)); }
  function burst(at, n, color, { dir = null, speed = 3, spread = 1, size = 0.03, life = 0.7, g = 9.8, floor = -Infinity, shade = 0.25 } = {}) {
    for (let k = 0; k < n && free.length; k++) {
      const i = free.pop(), v = new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(spread);
      if (dir) v.add(dir);
      v.normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      live.push({ i, p: at.clone(), v, t: 0, life: life * (0.6 + Math.random() * 0.8), size: size * (0.6 + Math.random() * 0.8), g, floor, spin: new V(Math.random() * 9, Math.random() * 9, 0), r: new V(Math.random() * 6, Math.random() * 6, 0) });
      bits.setColorAt(i, c.set(color).multiplyScalar(1 - shade / 2 + Math.random() * shade));
    }
    bits.instanceColor.needsUpdate = true;
  }

  // bullet trails: short bright streaks that fly at bullet speed
  const TR = 48, trails = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.85 }), TR), tr = [];
  trails.frustumCulled = false;
  let trNext = 0;
  for (let i = 0; i < TR; i++) { trails.setMatrixAt(i, zero); tr.push({ a: new V(), b: new V(), t: 0, len: 0, on: false }); }
  // muzzle flashes: three crossed leaves, glowing
  const flashGeo = new THREE.BufferGeometry().setFromPoints([0, 1, 2].flatMap(k => { const a = k * Math.PI / 3, x = Math.cos(a) * 0.07, y = Math.sin(a) * 0.07; return [new V(0, 0, 0), new V(x, y, 0.16), new V(-x, -y, 0.16), new V(0, 0, 0), new V(x * 0.5, y * 0.5, 0.3), new V(-x * 0.5, -y * 0.5, 0.3)]; }));
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffc860, side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const flashes = Array.from({ length: 12 }, () => { const f = new THREE.Mesh(flashGeo, flashMat); f.visible = false; f.userData.t = 0; scene.add(f); return f; });
  let fNext = 0;
  const light = new THREE.PointLight(0xffb050, 0, 9, 2); scene.add(light);
  // marks on the ground and walls: blood pools and bullet holes
  const MK = 240, marks = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 6), new THREE.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false, transparent: true, opacity: 0.92 }), MK), mk = [];
  marks.frustumCulled = false;
  let mNext = 0;
  for (let i = 0; i < MK; i++) { marks.setMatrixAt(i, zero); marks.setColorAt(i, c.set(0)); mk.push(null); }
  scene.add(bits, trails, marks);
  const up = new V(0, 0, 1);
  function mark(at, n, color, size, grow = 0) {
    const i = mNext++ % MK;
    mk[i] = { p: at.clone().addScaledVector(n, 0.02), q: new THREE.Quaternion().setFromUnitVectors(up, n).multiply(q.setFromAxisAngle(up, Math.random() * 6)), size, grow, t: 0 };
    marks.setColorAt(i, c.set(color)); marks.instanceColor.needsUpdate = true;
  }

  return {
    ears: new V(), right: new V(1, 0, 0), sound: null, blood: true,
    tracer(a, b) { const t = tr[trNext++ % TR]; t.a.copy(a); t.b.copy(b); t.len = a.distanceTo(b); t.t = 0; t.on = true; },
    flash(at, quat, near) {
      const f = flashes[fNext++ % flashes.length];
      f.position.copy(at); f.quaternion.copy(quat).multiply(q.setFromEuler(e.set(0, 0, Math.random() * 3))); f.scale.setScalar(0.8 + Math.random() * 0.6); f.visible = true; f.userData.t = 0.045;
      if (near) { light.position.copy(at); light.intensity = 6; }
    },
    shell(at, quat) { burst(at, 1, 0xc8a24a, { dir: new V(-1, 0.6, -0.2).applyQuaternion(quat), speed: 3, spread: 0.3, size: 0.012, life: 0.9, floor: at.y - 1.6, shade: 0.1 }); },
    impact(at, n, what) {
      if (what === 'ground') { burst(at, 7, 0x8d7d62, { dir: n, speed: 2.4, spread: 0.7, size: 0.035, life: 0.6, floor: at.y - 0.05 }); mark(at, n, 0x3e3628, 0.05); }
      else if (what === 'tree') burst(at, 6, 0x6b4f33, { dir: n, speed: 2.5, spread: 0.8, size: 0.03, life: 0.6, floor: at.y - 3 });
      else { burst(at, 5, 0xffd27a, { dir: n, speed: 5, spread: 0.9, size: 0.012, life: 0.25, g: 4 }); burst(at, 4, 0xa8a090, { dir: n, speed: 1.6, spread: 0.6, size: 0.03, life: 0.5, floor: at.y - 3 }); mark(at, n, 0x2a2a2a, 0.035); }
    },
    hurt(at, dir, floorY, big) { // blood when on, a grey puff when off
      if (!this.blood) { burst(at, 6, 0x9a9a92, { dir, speed: 1.5, spread: 0.8, size: 0.03, life: 0.4, g: 1 }); return; }
      burst(at, big ? 16 : 9, 0x8a0f0f, { dir, speed: big ? 3.5 : 2.6, spread: 0.6, size: 0.028, life: 0.8, floor: floorY, shade: 0.4 });
      burst(at, 4, 0xb01818, { dir: dir.clone().negate(), speed: 1.2, spread: 0.5, size: 0.022, life: 0.5, floor: floorY });
      if (Math.random() < 0.6) mark(new V(at.x + dir.x * 0.6, floorY, at.z + dir.z * 0.6), new V(0, 1, 0), 0x5c0a0a, 0.12 + Math.random() * 0.12, 0.25);
    },
    drip(at, floorY) { if (!this.blood) return; burst(at, 1, 0x7a0c0c, { speed: 0.3, size: 0.018, life: 1, floor: floorY }); if (Math.random() < 0.3) mark(new V(at.x, floorY, at.z), new V(0, 1, 0), 0x5c0a0a, 0.05 + Math.random() * 0.05); },
    pool(at) { if (this.blood) mark(at, new V(0, 1, 0), 0x560909, 0.3, 0.9); },
    update(dt) {
      for (let k = live.length - 1; k >= 0; k--) {
        const b = live[k]; b.t += dt;
        if (b.t > b.life) { bits.setMatrixAt(b.i, zero); free.push(b.i); live.splice(k, 1); continue; }
        if (b.p.y > b.floor) { b.v.y -= b.g * dt; b.p.addScaledVector(b.v, dt); b.r.addScaledVector(b.spin, dt); if (b.p.y < b.floor) { b.p.y = b.floor; b.v.set(0, 0, 0); b.spin.set(0, 0, 0); } }
        bits.setMatrixAt(b.i, m.compose(b.p, q.setFromEuler(e.set(b.r.x, b.r.y, 0)), sc.setScalar(b.size * (1 - (b.t / b.life) ** 3))));
      }
      bits.instanceMatrix.needsUpdate = true;
      tr.forEach((t, i) => {
        if (!t.on) return;
        t.t += dt;
        const head = Math.min(t.len, t.t * 700), tail = Math.max(0, head - 6);
        if (tail >= t.len - 0.01) { t.on = false; trails.setMatrixAt(i, zero); return; }
        const d = s.subVectors(t.b, t.a).normalize();
        trails.setMatrixAt(i, m.compose(sc.copy(t.a).addScaledVector(d, tail), q.setFromUnitVectors(up, d), new V(0.012, 0.012, Math.max(0.01, head - tail))));
      });
      trails.instanceMatrix.needsUpdate = true;
      for (const f of flashes) if (f.visible && (f.userData.t -= dt) <= 0) f.visible = false;
      light.intensity = Math.max(0, light.intensity - dt * 160);
      mk.forEach((k, i) => { if (!k) return; k.t += dt; const g = k.grow ? Math.min(1, k.t / (k.grow * 4)) : 1, r = k.size * (0.3 + 0.7 * g); marks.setMatrixAt(i, m.compose(k.p, k.q, sc.set(r, r, 1))); if (g >= 1) { if (k.grow) k.grow = 0; else mk[i] = null; } });
      marks.instanceMatrix.needsUpdate = true;
    },
    // ---------- sound ----------
    async start() {
      if (this.sound) return this.sound.ac.resume();
      const ac = new AudioContext(), master = ac.createGain(), comp = ac.createDynamicsCompressor(), verb = ac.createConvolver(), wet = ac.createGain();
      this.sound = { ac, master, verb, buf: {}, loops: {} };
      master.gain.value = 0.9; master.connect(comp).connect(ac.destination); wet.gain.value = 0.4; verb.connect(wet).connect(master);
      const ir = ac.createBuffer(2, ac.sampleRate * 2, ac.sampleRate); // open air: a soft wash and one late echo off the hills
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) { const t = i / ac.sampleRate; d[i] = (Math.random() * 2 - 1) * (Math.exp(-t * 3.5) * Math.min(1, t / 0.05) + 0.7 * Math.exp(-((t - 0.38 - ch * 0.03) ** 2) / 0.003)); } }
      verb.buffer = ir;
      this.sound.buf = await makeSounds(ac.sampleRate);
    },
    play(name, at, vol = 1, opt = {}) {
      const S = this.sound, list = S?.buf[name];
      if (!list) return;
      const d = at ? at.distanceTo(this.ears) : 0, gain = vol / (1 + d / (opt.far ?? 15));
      if (gain < 0.004) return;
      const { ac } = S, src = ac.createBufferSource(), g = ac.createGain(), lp = ac.createBiquadFilter(), pan = ac.createStereoPanner();
      src.buffer = Array.isArray(list) ? list[Math.floor(Math.random() * list.length)] : list;
      src.playbackRate.value = opt.rate ?? (0.95 + Math.random() * 0.1);
      g.gain.value = gain;
      lp.frequency.value = clamp(22000 / (1 + d / 40), 400, 20000);
      pan.pan.value = at && d > 0.5 ? clamp(s.subVectors(at, this.ears).normalize().dot(this.right), -1, 1) * 0.8 : 0;
      src.connect(lp).connect(g).connect(pan).connect(S.master);
      if (opt.echo) { const send = ac.createGain(); send.gain.value = Math.min(1.5, 0.3 + d / 120) * opt.echo; pan.connect(send).connect(S.verb); }
      src.start(ac.currentTime + (at && opt.delay ? Math.min(2, d / 343) : 0));
    },
    loop(name, vol) { // plane, wind, engines: vol 0 quiets it
      const S = this.sound;
      if (!S?.buf[name]) return;
      let l = S.loops[name];
      if (!l) { const src = S.ac.createBufferSource(), g = S.ac.createGain(); src.buffer = S.buf[name]; src.loop = true; g.gain.value = 0; src.connect(g).connect(S.master); src.start(); l = S.loops[name] = g; }
      l.gain.setTargetAtTime(vol, S.ac.currentTime, 0.25);
    },
  };
}

// Every sound is drawn once, offline, from noise and tones.
async function makeSounds(rate) {
  const render = (dur, build) => { const o = new OfflineAudioContext(1, Math.ceil(rate * dur), rate); build(o, o.destination); return o.startRendering(); };
  const noise = (o, dur) => { const b = o.createBuffer(1, Math.ceil(rate * dur), rate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = o.createBufferSource(); s.buffer = b; return s; };
  const env = (o, at, peak, decay, attack = 0.001) => { const g = o.createGain(); g.gain.setValueAtTime(0, 0); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + attack); g.gain.setTargetAtTime(0, at + attack, decay); return g; };
  const filt = (o, type, f, Q = 0.7) => { const b = o.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; return b; };
  const tone = (o, type, f0, f1, dur) => { const s = o.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, 0); s.frequency.exponentialRampToValueAtTime(f1, dur); return s; };
  const drive = (o, k) => { const w = o.createWaveShaper(), c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } w.curve = c; return w; };
  const play = (src, ...chain) => { chain.reduce((a, b) => a.connect(b), src); src.start(0); };
  const hold = (o, k) => { const g = o.createGain(); g.gain.value = k; return g; }; // loops start at full level, so they do not tick when they repeat
  const lfo = (o, f, depth) => { const l = o.createOscillator(), g = o.createGain(), am = o.createGain(); l.frequency.value = f; g.gain.value = depth; am.gain.value = 1 - depth; l.connect(g).connect(am.gain); l.start(); return am; };
  // a gunshot: a sharp crack, a body of noise that darkens, a low thump, and a rolling tail
  const shot = ({ body, q = 0.8, len, thump, crack, tail, tailLen = 0.5, low = 9000 }) => render(tailLen + 0.5, (o, out) => {
    const sum = o.createGain(); sum.gain.value = 0.42; sum.connect(drive(o, 2.2)).connect(out);
    play(noise(o, 0.03), filt(o, 'highpass', 2500), env(o, 0, crack, 0.004), sum);
    const lp = filt(o, 'lowpass', low); lp.frequency.setValueAtTime(low, 0); lp.frequency.exponentialRampToValueAtTime(800, len * 3);
    play(noise(o, len * 6), filt(o, 'bandpass', body, q), lp, env(o, 0, 1.6, len), sum);
    play(tone(o, 'sine', 150, 36, 0.25), env(o, 0, thump, 0.06), sum);
    play(noise(o, tailLen + 0.4), filt(o, 'lowpass', 650), env(o, 0.015, tail, tailLen / 3, 0.03), sum);
    for (const [at, k] of [[0.11, 0.4], [0.27, 0.2]]) play(noise(o, 0.25), filt(o, 'bandpass', body * 0.6, 0.6), filt(o, 'lowpass', 1600), env(o, at, k * tail, 0.05, 0.01), sum);
  });
  const many = (n, f) => Promise.all(Array.from({ length: n }, f));
  const click = (o, at, f, k, decay = 0.006) => play(noise(o, 0.06), filt(o, 'bandpass', f, 3), env(o, at, k, decay), o.destination);
  const [rifle, smg, shotgun, sniper, pistol, step] = await Promise.all([
    many(3, () => shot({ body: 1300, len: 0.045, thump: 0.9, crack: 1.1, tail: 0.45, tailLen: 0.7 })),
    many(3, () => shot({ body: 1750, len: 0.03, thump: 0.6, crack: 0.9, tail: 0.3, tailLen: 0.5 })),
    many(2, () => shot({ body: 750, q: 0.6, len: 0.08, thump: 1.4, crack: 0.8, tail: 0.65, tailLen: 0.9, low: 6000 })),
    many(2, () => shot({ body: 1050, len: 0.06, thump: 1.5, crack: 1.4, tail: 0.85, tailLen: 1.5 })),
    many(3, () => shot({ body: 1500, len: 0.03, thump: 0.5, crack: 1, tail: 0.25, tailLen: 0.45 })),
    many(6, () => render(0.14, (o, out) => { // a soft heel, then a little grit
      play(noise(o, 0.1), filt(o, 'lowpass', 200 + Math.random() * 140), env(o, 0, 0.9, 0.02, 0.004), out);
      for (let k = 0; k < 3; k++) play(noise(o, 0.03), filt(o, 'bandpass', 2200 + Math.random() * 2200, 1.2), env(o, 0.01 + k * 0.014 + Math.random() * 0.006, 0.05, 0.005), out);
    })),
  ]);
  const one = render;
  const [magOut, magIn, bolt, hit, marker, kill, plate, heal, cash, pickup, chute, land, whiz, plane, wind, buzz] = await Promise.all([
    one(0.25, o => { click(o, 0, 3000, 0.5); play(noise(o, 0.15), filt(o, 'bandpass', 1800, 1), env(o, 0.01, 0.12, 0.04), o.destination); }),
    one(0.25, o => { click(o, 0, 1200, 0.8, 0.01); click(o, 0.012, 3500, 0.5); play(tone(o, 'triangle', 900, 700, 0.05), env(o, 0, 0.15, 0.015), o.destination); }),
    one(0.3, o => { click(o, 0, 2600, 0.7, 0.008); click(o, 0.09, 1900, 0.9, 0.01); click(o, 0.1, 4200, 0.4); }),
    one(0.2, o => { play(noise(o, 0.12), filt(o, 'lowpass', 500), env(o, 0, 1, 0.025), o.destination); play(tone(o, 'sine', 120, 55, 0.1), env(o, 0, 0.7, 0.035), o.destination); }),
    one(0.1, o => { play(tone(o, 'sine', 3400, 3000, 0.03), env(o, 0, 0.22, 0.008), o.destination); click(o, 0, 5000, 0.3, 0.003); }),
    one(0.3, o => { for (const at of [0, 0.09]) { play(tone(o, 'sine', 2600, 2400, 0.04), env(o, at, 0.28, 0.012), o.destination); click(o, at, 4500, 0.25, 0.003); } }),
    one(0.8, o => { play(noise(o, 0.5), filt(o, 'bandpass', 2600, 0.8), lfo(o, 70, 0.5), env(o, 0, 0.45, 0.12, 0.02), o.destination); click(o, 0.5, 900, 1.2, 0.02); click(o, 0.51, 300, 1, 0.03); }),
    one(0.6, o => { const b = filt(o, 'bandpass', 1500, 2); b.frequency.setValueAtTime(1500, 0); b.frequency.exponentialRampToValueAtTime(4500, 0.35); play(noise(o, 0.5), b, env(o, 0, 0.5, 0.1, 0.03), o.destination); }),
    one(0.5, o => { for (let k = 0; k < 4; k++) play(noise(o, 0.05), filt(o, 'highpass', 3500), env(o, k * 0.045, 0.14, 0.01), o.destination); for (const f of [2637, 3951]) play(tone(o, 'sine', f, f, 0.4), env(o, 0.12, 0.07, 0.07), o.destination); }),
    one(0.25, o => { click(o, 0, 2200, 0.6, 0.01); play(noise(o, 0.1), filt(o, 'bandpass', 3000, 1), env(o, 0.02, 0.15, 0.03), o.destination); }),
    one(1, o => { const b = filt(o, 'bandpass', 300, 1); b.frequency.setValueAtTime(300, 0); b.frequency.exponentialRampToValueAtTime(1400, 0.5); play(noise(o, 0.9), b, lfo(o, 22, 0.6), env(o, 0, 1, 0.2, 0.05), o.destination); }),
    one(0.35, o => { play(noise(o, 0.2), filt(o, 'lowpass', 280), env(o, 0, 1.2, 0.05), o.destination); play(tone(o, 'sine', 90, 42, 0.15), env(o, 0, 0.7, 0.05), o.destination); }),
    one(0.2, o => { const b = filt(o, 'bandpass', 5000, 2); b.frequency.setValueAtTime(5000, 0); b.frequency.exponentialRampToValueAtTime(1800, 0.12); play(noise(o, 0.15), b, env(o, 0, 0.6, 0.025, 0.01), o.destination); click(o, 0, 6000, 0.5, 0.002); }),
    one(2, o => { for (const [f, k] of [[61, 0.3], [122, 0.2], [183, 0.12], [244, 0.06]]) { const s = o.createOscillator(); s.type = 'sawtooth'; s.frequency.value = f; play(s, filt(o, 'lowpass', 500), hold(o, k), o.destination); } play(noise(o, 2), filt(o, 'lowpass', 380), hold(o, 0.3), o.destination); }),
    one(4, o => play(noise(o, 4), filt(o, 'bandpass', 520, 0.5), lfo(o, 0.5, 0.6), hold(o, 0.6), o.destination)),
    one(0.3, o => { const s = o.createOscillator(); s.type = 'square'; s.frequency.value = 220; play(s, filt(o, 'lowpass', 900), env(o, 0, 0.12, 0.1), o.destination); }),
  ]);
  return { rifle, smg, shotgun, sniper, pistol, step, magOut, magIn, bolt, hit, marker, kill, plate, heal, cash, pickup, chute, land, whiz, plane, wind, buzz };
}

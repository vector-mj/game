// Effects: bullet trails, flashes, blood, dust, sparks, shells and marks, and every sound, all made by code.
import * as THREE from '../../vendor/three.js';
import { makeGunSounds } from './gunsound.js';

const V = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// A firefight must not pile up: only so many shots sound at once, fewer of them yours or far off. A fresh near bang outranks an old tail.
export function shotRoom(S, own, far, gain) {
  const now = S.ac.currentTime, rank = v => v.own ? 10 : v.gain * (now - v.from > 0.25 ? 0.4 : 1);
  S.shots = S.shots.filter(v => v.to > now);
  const group = S.shots.filter(v => own ? v.own : far && v.far), pool = (own || far) && group.length >= (own ? 4 : 3) ? group : S.shots.length >= 12 ? S.shots : null;
  if (!pool) return true;
  const low = pool.reduce((a, b) => rank(b) < rank(a) ? b : a);
  if (!own && gain <= rank(low)) return false;
  low.g.gain.setTargetAtTime(0, now, 0.015); low.src.stop(now + 0.08);
  S.shots.splice(S.shots.indexOf(low), 1);
  return true;
}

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
  const TR = 96, trails = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, depthWrite: false }), TR), tr = [];
  trails.frustumCulled = false;
  let trNext = 0;
  for (let i = 0; i < TR; i++) { trails.setMatrixAt(i, zero); trails.setColorAt(i, c.set(0xffe0a0)); tr.push({ a: new V(), b: new V(), t: 0, len: 0, w: 0, on: false }); }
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
  const up = new V(0, 0, 1), sky = new V(0, 1, 0);
  // blasts: a fireball, smoke that rises and spreads; smoke grenades and fire use the same puffs
  const ballGeo = new THREE.IcosahedronGeometry(1, 2), puffGeo = new THREE.IcosahedronGeometry(1, 1), HOT = [new THREE.Color(0xfff2c0), new THREE.Color(0xff8a2a), new THREE.Color(0x3a1000)];
  const pool = (n, geo, mat) => Array.from({ length: n }, () => { const b = new THREE.Mesh(geo, mat()); b.visible = false; b.frustumCulled = false; scene.add(b); return b; });
  const balls = pool(24, ballGeo, () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
  const puffs = pool(160, puffGeo, () => new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, flatShading: true }));
  let bNext = 0, pNext = 0;
  function puff(at, { size = 1, grow = 2, life = 4, rise = 1, color = 0x56524a, opacity = 0.75, spread = 0, glow = 0, delay = 0 } = {}) {
    const b = puffs[pNext++ % puffs.length];
    b.position.copy(at); b.visible = true; b.rotation.set(Math.random() * 6, Math.random() * 6, 0); b.scale.setScalar(size);
    b.material.color.set(color); b.material.emissive.set(glow); b.material.opacity = opacity;
    b.userData = { t: -delay, life: life * (0.7 + Math.random() * 0.6), size, grow, op: opacity, v: new V((Math.random() - 0.5) * spread, rise * (0.6 + Math.random() * 0.8), (Math.random() - 0.5) * spread) };
  }
  function ball(at, size, life) {
    const b = balls[bNext++ % balls.length];
    b.position.copy(at); b.visible = true; b.scale.setScalar(0.01); b.userData = { t: 0, life, size };
  }
  function mark(at, n, color, size, grow = 0) {
    const i = mNext++ % MK;
    mk[i] = { p: at.clone().addScaledVector(n, 0.02), q: new THREE.Quaternion().setFromUnitVectors(up, n).multiply(q.setFromAxisAngle(up, Math.random() * 6)), size, grow, t: 0 };
    marks.setColorAt(i, c.set(color)); marks.instanceColor.needsUpdate = true;
  }

  // a thin wisp at the muzzle, apart from the big smoke so that shooting never uses it up
  const wisps = pool(28, puffGeo, () => new THREE.MeshBasicMaterial({ color: 0xb9b6ae, transparent: true, depthWrite: false }));
  let wNext = 0;
  for (const b of [...puffs, ...balls]) b.renderOrder = 3; // or the sea is painted over smoke and fire seen against it
  const CASES = { short: [0xc8a24a, 0.007], long: [0xc8a24a, 0.009], big: [0xd4ac50, 0.015], hull: [0xb0291d, 0.013], clip: [0x8a8d90, 0.016] };

  return {
    ears: new V(), right: new V(1, 0, 0), sound: null, blood: true, indoor: false,
    tracer(a, b, color = 0xffe0a0, w = 0.012) { const i = trNext++ % TR, t = tr[i]; t.a.copy(a); t.b.copy(b); t.len = a.distanceTo(b); t.t = 0; t.w = w; t.on = true; trails.setColorAt(i, c.set(color)); trails.instanceColor.needsUpdate = true; },
    flash(at, quat, near, size = 1) {
      const f = flashes[fNext++ % flashes.length];
      f.position.copy(at); f.quaternion.copy(quat).multiply(q.setFromEuler(e.set(0, 0, Math.random() * 3))); f.scale.setScalar(size * (0.8 + Math.random() * 0.6)); f.visible = true; f.userData.t = 0.045;
      if (near) { light.position.copy(at); light.distance = 9; light.intensity = 6 * size; }
    },
    shell(at, quat, type) { const k = CASES[type]; if (k) burst(at, 1, k[0], { dir: new V(-1, type === 'clip' ? 1.8 : 0.6, -0.2).applyQuaternion(quat), speed: type === 'clip' ? 3.5 : 2.6, spread: 0.3, size: k[1], life: 1.1, floor: at.y - 1.5, shade: 0.1 }); },
    gunSmoke(at, quat, n = 1) {
      const fwd = s.set(0, 0, 1).applyQuaternion(quat);
      for (let k = 0; k < Math.min(3, n); k++) {
        const b = wisps[wNext++ % wisps.length];
        b.position.copy(at).addScaledVector(fwd, 0.08 + k * 0.12); b.visible = true;
        b.userData = { t: 0, life: 0.35 + n * 0.12, size: 0.02 + n * 0.004, v: fwd.clone().multiplyScalar(1.5 - k * 0.3) };
      }
    },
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
    blast(at, size = 1, floorY = at.y) { // size 1 is a grenade
      for (let k = 0; k < 4; k++) ball(s.set(at.x + (Math.random() - 0.5) * size, at.y + Math.random() * size * 0.7, at.z + (Math.random() - 0.5) * size), size * (1.4 + Math.random()), 0.4 + Math.random() * 0.3);
      for (let k = 0; k < 7; k++) puff(s.set(at.x + (Math.random() - 0.5) * size * 2, at.y + Math.random() * size, at.z + (Math.random() - 0.5) * size * 2), { size: size * 0.9, grow: 2.5, life: 5, rise: 1.6, color: 0x857c70, opacity: 0.6, spread: 2 * size, delay: 0.25 });
      burst(at, Math.round(36 * size), 0x6b5a42, { dir: sky, speed: 13 * Math.sqrt(size), spread: 0.9, size: 0.08, life: 1.8, floor: floorY, shade: 0.4 });
      burst(at, Math.round(14 * size), 0xffb050, { dir: sky, speed: 10, spread: 1.2, size: 0.025, life: 0.7, g: 5 });
      if (at.y - floorY < 1.5) mark(s.set(at.x, floorY, at.z), sky, 0x14110e, 1.5 * size);
      light.position.copy(at); light.position.y += 1; light.distance = 40 * size; light.intensity = 60;
    },
    bang(at) { burst(at, 24, 0xffffff, { speed: 8, spread: 1, size: 0.02, life: 0.4, g: 2 }); puff(at, { size: 0.5, grow: 3, life: 2.5, rise: 0.4, color: 0xdedede, opacity: 0.55 }); light.position.copy(at); light.distance = 30; light.intensity = 50; },
    trail(at) { puff(at, { size: 0.3, grow: 2.4, life: 1.4, rise: 0.15, color: 0xdedad2, opacity: 0.55, spread: 0.15 }); }, // behind a rocket
    smoke(at, color, size = 1.5) { puff(at, { size, grow: 1.6, life: 7, rise: 0.35, color, opacity: 0.92, spread: 2.5 }); },
    fire(at) { puff(at, { size: 0.8, grow: 1.8, life: 0.9, rise: 2.5, color: 0xff7a20, opacity: 0.85, glow: 0xff5a10, spread: 0.6 }); if (Math.random() < 0.4) puff(s.copy(at).setY(at.y + 1), { size: 0.7, grow: 2, life: 3, rise: 1.8, color: 0x2e2a26, opacity: 0.5, spread: 1 }); },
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
        const gone = t.t * 700, head = Math.min(t.len, gone), tail = Math.max(0, gone - 6); // the tail runs out past the end
        if (tail >= t.len) { t.on = false; trails.setMatrixAt(i, zero); return; }
        const d = s.subVectors(t.b, t.a).normalize();
        trails.setMatrixAt(i, m.compose(sc.copy(t.a).addScaledVector(d, tail), q.setFromUnitVectors(up, d), new V(t.w, t.w, Math.max(0.01, head - tail))));
      });
      trails.instanceMatrix.needsUpdate = true;
      for (const f of flashes) if (f.visible && (f.userData.t -= dt) <= 0) f.visible = false;
      for (const b of wisps) if (b.visible) {
        const u = b.userData, k = (u.t += dt) / u.life;
        if (k >= 1) { b.visible = false; continue; }
        b.position.addScaledVector(u.v, dt); b.position.y += dt * 0.25; u.v.multiplyScalar(Math.exp(-dt * 5));
        b.scale.setScalar(u.size * (1 + 6 * Math.sqrt(k))); b.material.opacity = 0.3 * (1 - k);
      }
      for (const b of balls) if (b.visible) {
        const u = b.userData, k = (u.t += dt) / u.life;
        if (k >= 1) { b.visible = false; continue; }
        b.scale.setScalar(u.size * (k < 0.2 ? 0.2 + 4 * k : 1 + (k - 0.2) * 0.5)); b.position.y += dt * 2;
        b.material.color.lerpColors(k < 0.3 ? HOT[0] : HOT[1], k < 0.3 ? HOT[1] : HOT[2], k < 0.3 ? k / 0.3 : (k - 0.3) / 0.7); b.material.opacity = 1 - k * k;
      }
      for (const b of puffs) if (b.visible) {
        const u = b.userData, k = Math.max(0, u.t += dt) / u.life;
        if (k >= 1) { b.visible = false; continue; }
        if (u.t < 0) { b.material.opacity = 0; continue; }
        b.position.addScaledVector(u.v, dt); u.v.x *= Math.exp(-dt); u.v.z *= Math.exp(-dt);
        b.scale.setScalar(u.size * (1 + u.grow * Math.sqrt(k))); b.material.opacity = u.op * Math.min(1, u.t * 5) * (1 - k);
      }
      light.intensity = Math.max(0, light.intensity - dt * 160);
      mk.forEach((k, i) => { if (!k) return; k.t += dt; const g = k.grow ? Math.min(1, k.t / (k.grow * 4)) : 1, r = k.size * (0.3 + 0.7 * g); marks.setMatrixAt(i, m.compose(k.p, k.q, sc.set(r, r, 1))); if (g >= 1) { if (k.grow) k.grow = 0; else mk[i] = null; } });
      marks.instanceMatrix.needsUpdate = true;
    },
    // ---------- damaged vehicles ----------
    engineSmoke(at, stage, size = 1) { // 1 light smoke, 2 heavy and dark, 3 fire, 4 a wreck smouldering; gives the wait for the next puff
      if (stage === 3) {
        for (let k = 0; k < 2; k++) puff(s.set(at.x + (Math.random() - 0.5) * size, at.y, at.z + (Math.random() - 0.5) * size), { size: 0.36 * size, grow: 1.6, life: 0.55, rise: 2.4, color: k ? 0xffc23a : 0xff6a14, opacity: 0.9, glow: k ? 0xff8a10 : 0xd83c08, spread: 0.5 });
        if (Math.random() < 0.45) puff(s.copy(at).setY(at.y + size), { size: 0.6 * size, grow: 2.4, life: 3.4, rise: 2, color: 0x1c1a18, opacity: 0.75, spread: 0.8 });
        return 0.08;
      }
      if (stage === 1) puff(at, { size: 0.22 * size, grow: 2.2, life: 2, rise: 1.1, color: 0xbab7b0, opacity: 0.45, spread: 0.3 });
      else puff(at, { size: 0.45 * size, grow: 2.6, life: 3.6, rise: 1.5, color: 0x262320, opacity: 0.82, spread: 0.6 });
      return stage === 1 ? 0.24 : stage === 2 ? 0.14 : 0.45;
    },
    shards(at) { burst(at, 26, 0xcfe4ee, { speed: 4, spread: 1, size: 0.035, life: 1.1, floor: at.y - 1.8, shade: 0.15 }); this.play('clink', at, 0.8, { far: 12 }); },
    // ---------- sound ----------
    async start() {
      if (this.sound) return this.sound.ac.resume();
      const ac = new AudioContext(), master = ac.createGain(), comp = ac.createDynamicsCompressor(), verb = ac.createConvolver(), wet = ac.createGain();
      this.sound = { ac, master, verb, buf: {}, loops: {}, shots: [] };
      document.addEventListener('visibilitychange', () => document.hidden ? ac.suspend() : ac.resume()); // no frames in a hidden tab, so nothing would turn the engines down
      const muffle = this.sound.muffle = ac.createBiquadFilter(); muffle.frequency.value = 20000;
      master.gain.value = 0.9; master.connect(muffle).connect(comp);
      const top = ac.createWaveShaper(); // a soft ceiling: whatever slips past the compressor bends instead of clipping
      top.curve = Float32Array.from({ length: 2049 }, (_, i) => { const v = i / 1024 - 1, a = Math.abs(v); return a < 0.7 ? v : Math.sign(v) * (0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25)); });
      comp.connect(top).connect(ac.destination); wet.gain.value = 0.4; verb.connect(wet).connect(master);
      const ir = ac.createBuffer(2, ac.sampleRate * 2, ac.sampleRate); // open air: a soft wash and one late echo off the hills
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) { const t = i / ac.sampleRate; d[i] = (Math.random() * 2 - 1) * (Math.exp(-t * 3.5) * Math.min(1, t / 0.05) + 0.7 * Math.exp(-((t - 0.38 - ch * 0.03) ** 2) / 0.003)); } }
      verb.buffer = ir;
      const room = this.sound.room = ac.createConvolver(), walls = ac.createBuffer(2, ac.sampleRate * 0.5 | 0, ac.sampleRate); // indoors: quick, thick echoes off walls and ceiling
      for (let ch = 0; ch < 2; ch++) { const d = walls.getChannelData(ch); for (let i = 0; i < d.length; i++) { const t = i / ac.sampleRate; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 13) * (t < 0.006 ? 0 : 1); } }
      room.buffer = walls; room.connect(master);
      this.sound.buf = await makeSounds(ac.sampleRate);
      await makeGunSounds((name, waves, hz) => { // one gun at a time, so the game never stalls
        this.sound.buf[name] = waves.map(w => { const b = ac.createBuffer(1, w.length, hz); b.copyToChannel(w, 0); return b; });
      });
      await this.recorded(); // after the made sounds: they stand in if the file does not come
    },
    async recorded() { // real shots and footsteps, cut from one small file (see assets/drop/LICENSES.txt)
      const S = this.sound;
      let all;
      try { const r = await fetch('assets/drop/sounds.mp3'); if (!r.ok) return; all = await S.ac.decodeAudioData(await r.arrayBuffer()); } catch { return; }
      const hz = all.sampleRate, cut = (from, len) => { const b = S.ac.createBuffer(1, len * hz | 0, hz); b.copyToChannel(all.getChannelData(0).subarray(from * hz | 0, (from * hz | 0) + b.length), 0); return b; };
      const shots = Object.fromEntries(['pistol', 'revolver', 'rifle', 'bolt', 'shotgun'].map((n, i) => [n, cut(i * 1.1, 1.1)]));
      S.tune = {};
      for (const [gun, [take, rate]] of Object.entries(TAKES)) { S.buf[gun] = shots[take]; S.tune[gun] = rate; }
      ['grass', 'concrete', 'wood'].forEach((s, k) => { S.buf['step_' + s] = Array.from({ length: 5 }, (_, n) => cut(5.5 + (k * 5 + n) * 0.3, 0.3)); });
    },
    play(name, at, vol = 1, opt = {}) {
      const S = this.sound;
      let list = S?.buf[name] ?? (name.startsWith('step_') ? S?.buf.step : null), tune = S?.tune?.[name] ?? 1;
      if (!list) return;
      const d = at ? at.distanceTo(this.ears) : 0, far = d > 70, gain = vol / (1 + d / (opt.far ?? 15)) * (opt.shot && far ? 0.6 : 1);
      if (gain < 0.004 || (opt.shot && !shotRoom(S, !at, far, gain))) return;
      if (d > 70 && S.buf[name + 'Far']) { list = S.buf[name + 'Far']; tune = 1; } // far off, only the thud and the echo are left
      const { ac } = S, src = ac.createBufferSource(), g = ac.createGain(), lp = ac.createBiquadFilter(), pan = ac.createStereoPanner();
      src.buffer = Array.isArray(list) ? list[Math.floor(Math.random() * list.length)] : list;
      src.playbackRate.value = (opt.rate ?? (0.95 + Math.random() * 0.1)) * tune;
      // behind you it sounds duller, and so does what has a wall in the way
      const behind = at && d > 1 ? clamp(-((at.x - this.ears.x) * this.right.z - (at.z - this.ears.z) * this.right.x) / d, 0, 1) : 0;
      g.gain.value = gain * (1 - 0.15 * behind) * (opt.walled ? 0.6 : 1);
      lp.frequency.value = clamp(22000 / (1 + d / 40) * (1 - 0.6 * behind) * (opt.walled ? 0.15 : 1), 400, 20000);
      pan.pan.value = at && d > 0.5 ? clamp(s.subVectors(at, this.ears).normalize().dot(this.right), -1, 1) * 0.8 : 0;
      src.connect(lp).connect(g).connect(pan).connect(S.master);
      const inside = this.indoor || opt.indoor;
      if (opt.echo) { const send = ac.createGain(); send.gain.value = Math.min(1.5, 0.3 + d / 120) * opt.echo * (inside ? 0.3 : 1); pan.connect(send).connect(S.verb); }
      if (inside && at !== undefined) { const send = ac.createGain(); send.gain.value = opt.echo ? 0.9 : 0.35; pan.connect(send).connect(S.room); }
      const from = ac.currentTime + (at && opt.delay ? Math.min(2, d / 343) : 0);
      src.start(from);
      if (opt.shot) S.shots.push({ own: !at, far, gain, from, to: from + src.buffer.duration / src.playbackRate.value, g, src });
    },
    deafen(t) { // a blast close by: everything goes dull, and the ears ring
      const S = this.sound;
      if (!S) return;
      const f = S.muffle.frequency, now = S.ac.currentTime;
      f.cancelScheduledValues(now); f.setValueAtTime(350, now); f.exponentialRampToValueAtTime(20000, now + t);
      this.play('ring', null, 0.5, { rate: 1 });
    },
    hush() { for (const n in this.sound?.loops) this.loop(n, 0); },
    loop(name, vol, rate = 1) { // plane, wind, engines: vol 0 quiets it
      const S = this.sound;
      if (!S?.buf[name]) return;
      let l = S.loops[name];
      if (!l) { const src = S.ac.createBufferSource(), g = S.ac.createGain(); src.buffer = S.buf[name]; src.loop = true; g.gain.value = 0; src.connect(g).connect(S.master); src.start(); l = S.loops[name] = g; g.src = src; }
      l.gain.setTargetAtTime(vol, S.ac.currentTime, 0.25); l.src.playbackRate.setTargetAtTime(rate, S.ac.currentTime, 0.2);
    },
  };
}

// which recording each gun is, and how much faster or slower it is played
const TAKES = {
  pistol: ['pistol', 1], smg: ['pistol', 1.14], tubesmg: ['pistol', 0.94], drumsmg: ['pistol', 1.04], oldpistol: ['revolver', 1.12], revolver: ['revolver', 0.92],
  rifle: ['rifle', 1], bullpup: ['rifle', 1.1], heavyar: ['rifle', 0.86], lmg: ['rifle', 0.94], oldlmg: ['rifle', 0.8], carbine: ['bolt', 1.12],
  dmr: ['bolt', 1.04], boltrifle: ['bolt', 0.96], sniper: ['bolt', 0.86], heavysniper: ['bolt', 0.68], shotgun: ['shotgun', 1], double: ['shotgun', 0.84], autoshot: ['shotgun', 1.1],
};

// Every other sound is drawn once, offline, from noise and tones.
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
  const many = (n, f) => Promise.all(Array.from({ length: n }, f));
  const click = (o, at, f, k, decay = 0.006) => play(noise(o, 0.06), filt(o, 'bandpass', f, 3), env(o, at, k, decay), o.destination);
  const [step] = await Promise.all([
    many(6, () => render(0.14, (o, out) => { // a soft heel, then a little grit
      play(noise(o, 0.1), filt(o, 'lowpass', 200 + Math.random() * 140), env(o, 0, 0.9, 0.02, 0.004), out);
      for (let k = 0; k < 3; k++) play(noise(o, 0.03), filt(o, 'bandpass', 2200 + Math.random() * 2200, 1.2), env(o, 0.01 + k * 0.014 + Math.random() * 0.006, 0.05, 0.005), out);
    })),
  ]);
  const one = render;
  const [hit, marker, kill, plate, heal, cash, pickup, chute, land, whiz, plane, wind, buzz] = await Promise.all([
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
  // blasts: a crack, a roar of noise that darkens, a deep drop in pitch, and a long low tail
  const boom = (k, len) => render(len + 0.6, (o, out) => {
    const sum = o.createGain(); sum.gain.value = 0.6; sum.connect(drive(o, 3)).connect(out);
    play(noise(o, 0.05), filt(o, 'highpass', 1500), env(o, 0, 0.9 * k, 0.01), sum);
    const lp = filt(o, 'lowpass', 2600 * k); lp.frequency.setValueAtTime(2600 * k, 0); lp.frequency.exponentialRampToValueAtTime(90, len * 0.6);
    play(noise(o, len + 0.5), lp, env(o, 0, 2, len * 0.15, 0.004), sum);
    play(tone(o, 'sine', 90 * k, 24, len * 0.5), env(o, 0, 1.6, len * 0.12, 0.003), sum);
    play(noise(o, len + 0.5), filt(o, 'lowpass', 220), env(o, 0.06, 0.9, len * 0.3, 0.08), sum);
  });
  const [blast, pop, rumble, ring, fire, pin, clink, toss, hiss, bang, alarm, slide, engine, rotor, launcher, beep] = await Promise.all([
    many(2, () => boom(1, 2.6)),
    many(3, () => boom(1.5, 0.9)),
    one(3.2, o => { play(noise(o, 3.2), filt(o, 'lowpass', 150), env(o, 0, 1.5, 0.8, 0.12), o.destination); play(tone(o, 'sine', 48, 26, 2), env(o, 0, 0.6, 0.6, 0.08), o.destination); }),
    one(2.6, o => { for (const f of [3700, 3765]) play(tone(o, 'sine', f, f * 0.97, 2.6), env(o, 0, 0.12, 0.9, 0.06), o.destination); }),
    one(2, o => { play(noise(o, 2), filt(o, 'lowpass', 420), hold(o, 0.45), o.destination); for (let k = 0; k < 45; k++) click(o, Math.random() * 1.95, 1200 + Math.random() * 3500, 0.15 + Math.random() * 0.45, 0.004); }),
    one(0.3, o => { click(o, 0, 4200, 0.5, 0.004); click(o, 0.09, 2400, 0.45); play(tone(o, 'triangle', 2300, 2100, 0.1), env(o, 0.09, 0.1, 0.03), o.destination); }),
    many(2, () => one(0.4, o => { for (const f of [1700 + Math.random() * 300, 2900, 4300]) play(tone(o, 'sine', f, f * 0.99, 0.4), env(o, 0, 0.12, 0.05), o.destination); click(o, 0, 3000, 0.4, 0.003); })),
    one(0.4, o => { const b = filt(o, 'bandpass', 900, 1.5); b.frequency.setValueAtTime(900, 0); b.frequency.exponentialRampToValueAtTime(300, 0.3); play(noise(o, 0.35), b, env(o, 0, 0.5, 0.08, 0.04), o.destination); }),
    one(2.4, o => play(noise(o, 2.4), filt(o, 'bandpass', 4200, 0.5), env(o, 0, 0.35, 1.4, 0.12), o.destination)),
    one(1.6, o => { const sum = o.createGain(); sum.connect(drive(o, 4)).connect(o.destination); play(noise(o, 0.6), filt(o, 'highpass', 900), env(o, 0, 2, 0.07), sum); play(tone(o, 'square', 1900, 1300, 1.2), filt(o, 'lowpass', 5000), env(o, 0, 0.25, 0.3), sum); }),
    one(2, o => { const s = o.createOscillator(); s.type = 'square'; for (let k = 0; k < 4; k++) s.frequency.setValueAtTime(k % 2 ? 520 : 660, k * 0.5); play(s, filt(o, 'lowpass', 1800), hold(o, 0.22), o.destination); }),
    one(0.9, o => { const b = filt(o, 'bandpass', 1100, 0.7); b.frequency.setValueAtTime(1100, 0); b.frequency.exponentialRampToValueAtTime(450, 0.8); play(noise(o, 0.9), b, env(o, 0, 0.5, 0.5, 0.03), o.destination); }),
    one(2, o => { for (const [f, k] of [[42, 0.35], [84, 0.25], [126, 0.12], [168, 0.07]]) { const s = o.createOscillator(); s.type = 'sawtooth'; s.frequency.value = f; play(s, filt(o, 'lowpass', 420), lfo(o, 14, 0.35), hold(o, k), o.destination); } play(noise(o, 2), filt(o, 'lowpass', 260), hold(o, 0.25), o.destination); }), // an engine: a growl that pulses
    one(2, o => { for (let k = 0; k < 12; k++) play(noise(o, 0.2), filt(o, 'bandpass', 140, 0.9), env(o, k / 6, 1.4, 0.05, 0.008), o.destination); play(tone(o, 'sine', 430, 430, 2), hold(o, 0.04), o.destination); play(noise(o, 2), filt(o, 'lowpass', 700), hold(o, 0.18), o.destination); }), // rotor blades beating the air, and the turbine's whine
    one(1.3, o => { const b = filt(o, 'bandpass', 380, 0.8); b.frequency.setValueAtTime(380, 0); b.frequency.exponentialRampToValueAtTime(2600, 1); play(noise(o, 1.3), b, env(o, 0, 0.9, 1.1, 0.02), o.destination); play(noise(o, 0.35), filt(o, 'lowpass', 280), env(o, 0, 1.3, 0.3, 0.004), o.destination); }), // a rocket leaves the tube
    one(0.09, o => play(tone(o, 'sine', 1250, 1250, 0.09), env(o, 0, 0.3, 0.07, 0.004), o.destination)), // the lock beep
  ]);
  return { blast, pop, rumble, ring, fire, pin, clink, toss, hiss, bang, alarm, slide, engine, rotor, launcher, beep, step, hit, marker, kill, plate, heal, cash, pickup, chute, land, whiz, plane, wind, buzz };
}

// Zombie mode: rounds that grow, four kinds, eyes like torches. All of them are drawn in five instanced calls.
import * as THREE from '../../vendor/three.js';
import { HOT } from './night.js';

export const KINDS = {
  walker: { name: 'Shambler', hp: 80, speed: 2.3, dmg: 13, size: 1, wide: 1, pay: 60, skin: 0x8fa672, eye: 0xfff2a0 },
  runner: { name: 'Sprinter', hp: 55, speed: 5.1, dmg: 9, size: 0.94, wide: 0.82, pay: 80, skin: 0xb08f80, eye: 0xffb040 },
  brute: { name: 'Brute', hp: 480, speed: 2.7, dmg: 30, size: 1.6, wide: 1.35, pay: 250, skin: 0x7e8a99, eye: 0xff5030 },
  giant: { name: 'Colossus', hp: 2200, speed: 3.1, dmg: 55, size: 2.5, wide: 1.25, pay: 1500, skin: 0x8d6a9c, eye: 0xff2020 },
};
export const LAST = 10, BREAK = 25;
export function roundOf(n) { // who comes in round n
  const all = 8 + 4 * (n - 1), runner = n > 1 ? Math.floor(all * Math.min(0.35, 0.1 * (n - 1))) : 0, brute = Math.max(0, n - 2), giant = n % 5 ? 0 : n / 5;
  return { walker: all - runner - brute - giant, runner, brute, giant };
}

const V = THREE.Vector3, rnd = Math.random, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const ROOM = 96, ARM = 0.66, HIP = 0.9, SHOULDER = 1.42;
function merge(parts) { // [geometry, shade]: one mesh, darker clothes under the instance's skin colour
  const pos = [], nor = [], col = [];
  for (const [g, shade] of parts) {
    const flat = g.index ? g.toNonIndexed() : g;
    pos.push(...flat.attributes.position.array); nor.push(...flat.attributes.normal.array);
    for (let i = 0; i < flat.attributes.position.count; i++) col.push(shade, shade, shade);
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
  return g;
}
export function shapes(rich) {
  const block = (w, h, d) => rich ? new THREE.CapsuleGeometry(w / 2, Math.max(0.01, h - w), 3, 8).scale(1, 1, d / w) : new THREE.BoxGeometry(w, h, d);
  const head = rich ? new THREE.SphereGeometry(0.15, 10, 8).scale(1, 1.15, 1) : new THREE.BoxGeometry(0.26, 0.31, 0.27);
  const body = merge([[block(0.44, 0.62, 0.26).rotateX(0.25).translate(0, 1.2, 0.02), 0.42], [block(0.34, 0.24, 0.22).translate(0, 0.93, -0.03), 0.25], [head.translate(0, 1.64, 0.13), 1]]);
  const arm = merge([[block(0.12, ARM, 0.12).translate(0, -ARM / 2, 0), 0.8], [block(0.09, 0.16, 0.11).translate(0, -ARM - 0.05, 0), 1]]);
  const leg = merge([[block(0.17, HIP, 0.19).translate(0, -HIP / 2, 0), 0.3], [new THREE.BoxGeometry(0.16, 0.09, 0.28).translate(0, -HIP + 0.04, 0.05), 0.15]]);
  const dot = x => new THREE.BoxGeometry(0.055, 0.035, 0.02).translate(x, 1.67, 0.285);
  const eyes = merge([[dot(-0.06), 1], [dot(0.06), 1]]);
  // two beams from the eyes, brightest at the eye and gone at the far end (they add light, so black is nothing)
  const beam = x => {
    const g = new THREE.ConeGeometry(0.75, 5, 8, 1, true).translate(0, -2.5, 0).rotateX(-Math.PI / 2 + 0.09).translate(x, 1.67, 0.3).toNonIndexed(), p = g.attributes.position, c = [];
    for (let i = 0; i < p.count; i++) { const k = p.getZ(i) < 0.8 ? 1 : 0; c.push(k, k, k); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    return g;
  };
  const beams = new THREE.BufferGeometry(), two = [beam(-0.06), beam(0.06)];
  for (const k of ['position', 'color']) beams.setAttribute(k, new THREE.Float32BufferAttribute(two.flatMap(g => [...g.attributes[k].array]), 3));
  return { body, arm, leg, eyes, beams };
}

// the rest is what the match lends
export function makeHorde({ world, scene, fx, cam, ui, G, Q, town, agents, me, hurt, addItem, restock }) {
  const rich = Q.ratio > 1, S = shapes(rich), list = [], cap = Q.horde ?? 40;
  const skin = new THREE.MeshLambertMaterial({ vertexColors: true });
  const glow = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false });
  const shine = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
  const M4 = new THREE.Matrix4(), NONE = new THREE.Matrix4().makeScale(0, 0, 0), root = new THREE.Matrix4(), turn = new THREE.Quaternion(), lean = new THREE.Quaternion(), at3 = new V(), size = new V(), col = new THREE.Color(), UP = new V(0, 1, 0), X = new V(1, 0, 0);
  const mesh = (g, m, n, cast) => {
    const o = new THREE.InstancedMesh(g, m, n);
    for (let i = 0; i < n; i++) o.setColorAt(i, col.setRGB(1, 1, 1));
    o.count = 0; o.frustumCulled = false; o.castShadow = cast && rich; scene.add(o);
    return o;
  };
  const body = mesh(S.body, skin, ROOM, true), arms = mesh(S.arm, skin, ROOM * 2, true), legs = mesh(S.leg, skin, ROOM * 2, true), eyes = mesh(S.eyes, glow, ROOM), beams = mesh(S.beams, shine, ROOM);
  const all = [body, arms, legs, eyes, beams];
  const H = { list, round: 0, phase: 'break', t: 10, queue: [], spawnT: 0, hot: false, meshes: all };
  const up = a => a.state === 'ground' || a.state === 'down';
  H.alive = () => list.reduce((n, z) => n + (z.state !== 'dead'), 0);
  H.left = () => H.queue.length + H.alive();

  function findSpot(out, near) { // out of reach, on land, at street level
    for (let k = 0; k < 24; k++) {
      const a = rnd() * 6.283, r = 26 + rnd() * 28, x = near.x + Math.sin(a) * r, z = near.z + Math.cos(a) * r, h = world.height(x, z);
      if (h < 0.6 || world.floor(x, z, h + 1) > h + 0.6 || agents.some(m => up(m) && Math.hypot(m.s.pos.x - x, m.s.pos.z - z) < 18)) continue;
      out.set(x, h, z); world.push(out, 0.6, 2);
      out.y = Math.max(world.floor(out.x, out.z, h + 1), -1.3);
      return true;
    }
    return false;
  }
  function add(kind, pos) {
    const K = KINDS[kind], hp = K.hp * (1 + 0.08 * Math.max(0, H.round - 1));
    const z = { kind, K, hp, s: { pos: pos.clone(), vel: new V(), crouch: 0 }, state: 'ground', team: -1, inJail: false, swim: false, prone: false, yaw: rnd() * 6.28, target: null, think: 0, cool: 1, wind: 0, phase: rnd() * 6, dead: 0, flash: 0, stun: 0, last: pos.clone(), stuckT: 0, near: Infinity, since: 0, detour: 0, side: 1, voice: 2 + rnd() * 8 };
    list.push(z);
    return z;
  }
  H.add = add;
  function spawn(kind) {
    const who = agents.filter(up), pos = new V();
    if (!findSpot(pos, who.length && rnd() < 0.8 ? who[Math.floor(rnd() * who.length)].s.pos : town)) return false;
    add(kind, pos);
    return true;
  }

  H.damage = (z, n, by, head, at, dir) => {
    if (z.state === 'dead') return;
    z.hp -= by?.bot ? n * 0.6 : n; z.flash = 0.12; // your squad does the lighter work
    if (at && at.distanceTo(cam.position) < 100) { fx.hurt(at, dir ?? UP, z.s.pos.y, head); fx.play('hit', at, 0.5, { far: 8 }); }
    const dead = z.hp <= 0;
    if (by === me) { ui.marker(head, dead, false); if (dead) fx.play('kill', null, 0.4, { rate: 1 }); }
    if (!dead) return;
    z.state = 'dead'; z.dead = 0;
    if (!by) return;
    by.kills++; by.cash += z.K.pay;
    const p = z.s.pos;
    if (z.kind === 'giant') { ui.banner(`The ${z.K.name} is down`, 3); addItem('gun', p.x, p.y, p.z, { gun: 'lmg' }); }
    else if (rnd() < 0.14) { const k = rnd() < 0.6 ? 'ammo' : rnd() < 0.5 ? 'plate' : 'med'; addItem(k, p.x, p.y, p.z, { n: k === 'ammo' ? 45 : 1, life: 45 }); }
  };
  H.hit = (o, d, max) => { // the nearest one a bullet meets: a head ball over a body column
    let best = null, t = max;
    for (const z of list) {
      if (z.state === 'dead') continue;
      const p = z.s.pos, k = z.K.size, ex = p.x - o.x, ey = p.y + k - o.y, ez = p.z - o.z, al = ex * d.x + ey * d.y + ez * d.z;
      if (al < 0 || al > t + 2 * k || ex * ex + ey * ey + ez * ez - al * al > 2 * k * k) continue;
      const hx = p.x + Math.sin(z.yaw) * 0.13 * k - o.x, hy = p.y + 1.64 * k - o.y, hz = p.z + Math.cos(z.yaw) * 0.13 * k - o.z, hb = hx * d.x + hy * d.y + hz * d.z, r = 0.19 * k;
      const q = hb * hb - (hx * hx + hy * hy + hz * hz - r * r), th = q >= 0 ? hb - Math.sqrt(q) : -1;
      if (th > 0 && th < t) { t = th; best = { z, t, head: true }; continue; }
      const flat = d.x * d.x + d.z * d.z;
      if (flat < 1e-6) continue;
      const u = (ex * d.x + ez * d.z) / flat, cx = o.x + d.x * u - p.x, cz = o.z + d.z * u - p.z, R = 0.3 * k * z.K.wide, c = cx * cx + cz * cz;
      if (c >= R * R) continue;
      const s = u - Math.sqrt((R * R - c) / flat), y = o.y + d.y * s - p.y;
      if (s > 0 && s < t && y > 0 && y < 1.5 * k) { t = s; best = { z, t, head: false }; }
    }
    return best;
  };
  H.swing = (a, g) => { // a blow from a close weapon: the nearest one in front
    const p = a.s.pos;
    let best = null, bd = Infinity;
    for (const z of list) {
      const dx = z.s.pos.x - p.x, dz = z.s.pos.z - p.z, d = Math.hypot(dx, dz), edge = d - 0.3 * z.K.size;
      if (z.state !== 'dead' && edge < g.range && d < bd && Math.abs(z.s.pos.y - p.y) < 1.6 && Math.abs(wrap(Math.atan2(dx, dz) - a.yaw)) < 1.1) { bd = d; best = z; }
    }
    if (!best) return false;
    const d = new V().subVectors(best.s.pos, p).setY(0).normalize(), at = new V(best.s.pos.x, best.s.pos.y + 1.2 * best.K.size, best.s.pos.z);
    fx.play(g.sound, at, 0.9, { far: 10 });
    H.damage(best, g.dmg * 1.3, a, false, at, d);
    best.s.pos.addScaledVector(d, 0.5 / best.K.size); world.push(best.s.pos, 0.3, 1.7);
    return true;
  };
  H.blast = (at, r, dmg, by, face) => {
    for (const z of list) {
      const d = Math.hypot(z.s.pos.x - at.x, z.s.pos.y + z.K.size - at.y, z.s.pos.z - at.z);
      if (d < r && !(face && (z.s.pos.x - at.x) * face.x + (z.s.pos.z - at.z) * face.z < d * 0.3)) H.damage(z, dmg * (1.6 - d / r), by, false);
    }
  };
  H.stun = (at, t) => { for (const z of list) if (z.s.pos.distanceTo(at) < 14) z.stun = t; };
  H.burn = f => { for (const z of list) if (Math.hypot(z.s.pos.x - f.x, z.s.pos.z - f.z) < f.r && Math.abs(z.s.pos.y - f.y) < 2.5) H.damage(z, 25, f.by, false); };
  H.heat = on => { if (on !== H.hot) { H.hot = on; for (const m of [body, arms, legs]) m.material = on ? HOT : skin; } };

  function unseen(z) {
    const to = new V(z.s.pos.x, z.s.pos.y + 1.4 * z.K.size, z.s.pos.z).sub(cam.position), len = to.length();
    return len > 45 || world.ray(cam.position, to.divideScalar(len), len).t < len - 0.5;
  }
  function move(z, dt) {
    const p = z.s.pos, K = z.K;
    if ((z.think -= dt) <= 0 || !z.target || !up(z.target)) {
      z.think = 0.5 + rnd() * 0.5;
      let bd = Infinity; z.target = null;
      for (const a of agents) if (up(a)) { const d = a.s.pos.distanceToSquared(p) * (a.state === 'down' ? 4 : 1); if (d < bd) { bd = d; z.target = a; } }
    }
    const t = z.target;
    z.cool -= dt;
    if (!t || z.stun > 0) { z.stun -= dt; z.s.vel.set(0, 0, 0); return; }
    const dx = t.s.pos.x - p.x, dz = t.s.pos.z - p.z, d = Math.hypot(dx, dz), reach = 0.7 + 0.55 * K.size, close = d < reach && Math.abs(t.s.pos.y - p.y) < 1.2 * K.size + 0.6;
    const to = world.way(p, t.s.pos), gx = to.x - p.x, gz = to.z - p.z, gd = Math.hypot(gx, gz) || 1; // by the doors and stairs
    z.yaw += wrap((close ? Math.atan2(dx, dz) : Math.atan2(gx, gz)) - z.yaw) * Math.min(1, dt * 6);
    if (z.wind > 0) { // the arm is up: it lands if you are still there
      if ((z.wind -= dt) <= 0 && close) {
        const at = new V(t.s.pos.x, t.s.pos.y + 1.2, t.s.pos.z), from = new V(p.x, p.y + Math.min(1.5, 1.2 * K.size), p.z), dir = new V().subVectors(at, from), len = dir.length();
        dir.divideScalar(len || 1);
        if (world.ray(from, dir, len).t >= len - 0.3) hurt(t, null, K.dmg, dir, at, false, K.name); // not through a wall
      }
    } else if (close && z.cool <= 0) { z.wind = 0.4; z.cool = 1.2; }
    let mx = 0, mz = 0;
    if (!close || d > reach * 0.8) { mx = gx / gd; mz = gz / gd; }
    if (z.detour > 0) { z.detour -= dt; const k = z.side; [mx, mz] = [mx * 0.2 - mz * k, mz * 0.2 + mx * k]; }
    if ((z.stuckT += dt) > 0.7) {
      if ((mx || mz) && p.distanceTo(z.last) < 0.5) { z.detour = 0.8 + rnd() * 1.2; z.side = rnd() < 0.5 ? 1 : -1; }
      z.last.copy(p); z.stuckT = 0;
      if (d < z.near - 2 || d < reach + 1) { z.near = d; z.since = 0; } else z.since += 0.7;
      // lost or caught behind something: it turns up elsewhere, where you are not looking
      if ((z.since > 15 || d > 90) && unseen(z) && findSpot(p, t.s.pos)) { z.since = 0; z.near = Infinity; z.last.copy(p); }
    }
    const speed = K.speed * (z.wind > 0 ? 0.25 : 1), ox = p.x, oz = p.z;
    p.x += mx * speed * dt; p.z += mz * speed * dt;
    if (mx || mz) world.open(p);
    world.push(p, Math.min(0.32, 0.3 * K.size * K.wide), Math.min(1.9, 1.7 * K.size)); // all as slim as a bot, or doors and stairs stop them
    const y = Math.max(world.floor(p.x, p.z, p.y + 0.6), -1.3);
    p.y = y > p.y ? y : Math.max(y, p.y - dt * 9);
    z.s.vel.set((p.x - ox) / dt, 0, (p.z - oz) / dt);
  }
  function crowd() { // they do not stand in one another
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.state === 'dead' || b.state === 'dead') continue;
      const dx = b.s.pos.x - a.s.pos.x, dz = b.s.pos.z - a.s.pos.z, m = 0.3 * (a.K.size * a.K.wide + b.K.size * b.K.wide), d2 = dx * dx + dz * dz;
      if (d2 > m * m || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), k = (m - d) / d / 2;
      a.s.pos.x -= dx * k; a.s.pos.z -= dz * k; b.s.pos.x += dx * k; b.s.pos.z += dz * k;
    }
  }

  function draw(dt) {
    let n = 0;
    shine.opacity = 0.11 * G.dark * (me.vision ? 0.2 : 1);
    beams.visible = G.dark > 0.1;
    for (const z of list) {
      if (n >= ROOM) break;
      const p = z.s.pos, K = z.K, dead = z.state === 'dead', fall = dead ? Math.min(1, z.dead * 2.2) : 0, v = Math.hypot(z.s.vel.x, z.s.vel.z);
      z.phase += v * dt * 2.6 / K.size;
      turn.setFromAxisAngle(UP, z.yaw).multiply(lean.setFromAxisAngle(X, dead ? -fall * fall * 1.5 : v > 4 ? 0.3 : 0.05 * Math.sin(z.phase)));
      root.compose(at3.set(p.x, p.y - Math.max(0, z.dead - 2.5) * 0.4 * K.size + fall * 0.12 * K.size, p.z), turn, size.set(K.size * K.wide, K.size, K.size * K.wide));
      body.setMatrixAt(n, root); eyes.setMatrixAt(n, dead ? NONE : root); beams.setMatrixAt(n, dead ? NONE : root);
      const swing = dead ? 0 : Math.sin(z.phase) * Math.min(0.8, v * 0.25), strike = z.wind > 0 ? Math.sin(Math.PI * (1 - z.wind / 0.4)) : 0;
      for (let k = 0; k < 2; k++) {
        const side = k ? -1 : 1;
        M4.makeRotationX(dead ? -0.4 : -1.35 + side * swing * 0.25 - strike * 1.1).setPosition(side * 0.29, SHOULDER, 0.08); arms.setMatrixAt(n * 2 + k, M4.premultiply(root));
        M4.makeRotationX(side * swing).setPosition(side * 0.12, HIP, -0.02); legs.setMatrixAt(n * 2 + k, M4.premultiply(root));
      }
      if (H.hot) col.setRGB(1, 1, 1).multiplyScalar(dead ? 0.35 : 1); else { col.setHex(K.skin); if (z.flash > 0) col.multiplyScalar(2.2); }
      body.setColorAt(n, col); for (let k = 0; k < 2; k++) { arms.setColorAt(n * 2 + k, col); legs.setColorAt(n * 2 + k, col); }
      eyes.setColorAt(n, col.setHex(K.eye)); beams.setColorAt(n, col);
      n++;
    }
    body.count = eyes.count = beams.count = n; arms.count = legs.count = n * 2;
    for (const m of all) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }

  function begin() {
    H.round++; H.phase = 'fight';
    const R = roundOf(H.round);
    H.queue = Object.entries(R).flatMap(([k, n]) => Array(n).fill(k)).sort(() => rnd() - 0.5);
    ui.banner(`Round ${H.round}` + (R.giant ? ': a Colossus is coming' : ''), 3);
    fx.play('alarm', null, 0.25);
  }
  function clear() {
    for (const a of agents) if (a.state !== 'out') a.cash += 300 + 100 * H.round;
    if (H.round >= LAST) { G.over = { win: true, zombie: true, round: H.round, kills: me.kills }; ui.end(G.over); return; }
    H.phase = 'break'; H.t = BREAK;
    restock(H.round);
    ui.banner(`Round ${H.round} cleared: buy and gather before the next`, 4);
  }
  H.tick = dt => {
    if (!G.over) {
      if (H.phase === 'break') { if ((H.t -= dt) <= 0) begin(); }
      else {
        if ((H.spawnT -= dt) <= 0 && H.queue.length && H.alive() < cap) { H.spawnT = 0.3; if (spawn(H.queue[0])) H.queue.shift(); }
        if (!H.left()) clear();
      }
    }
    for (let k = list.length - 1; k >= 0; k--) {
      const z = list[k];
      z.flash -= dt;
      if (z.state === 'dead') { if ((z.dead += dt) > 4) list.splice(k, 1); continue; }
      move(z, dt);
      if ((z.voice -= dt) <= 0) { z.voice = 6 + rnd() * 10; if (z.s.pos.distanceTo(cam.position) < 40) fx.play('slide', z.s.pos, 0.5, { far: 9, rate: 0.35 / Math.sqrt(z.K.size) }); }
    }
    crowd();
    draw(dt);
  };
  H.dispose = () => { for (const m of all) { scene.remove(m); m.dispose(); } for (const k in S) S[k].dispose(); };
  return H;
}

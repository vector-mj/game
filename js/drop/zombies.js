// Zombie mode: rounds that grow, eight kinds of the dead, what they do to you and what you can shoot off them.
import * as THREE from '../../vendor/three.js';
import { makeUndead, VARIANTS, HEAD, LARM, LFORE, RARM, RFORE, LTHIGH, LSHIN, RTHIGH, RSHIN } from './undead.js';
import { loadHorror } from './horror.js';

export const KINDS = {
  walker: { name: 'Shambler', hp: 80, speed: 2.2, dmg: 13, size: 1, wide: 1, pay: 60, moves: ['swipe', 'grab'], voice: 'groan', turn: 3.5, accel: 4, lurch: 0.45 },
  runner: { name: 'Sprinter', hp: 55, speed: 5.1, dmg: 9, size: 0.96, wide: 0.85, pay: 80, moves: ['swipe', 'grab'], voice: 'shriek', turn: 5, accel: 9, lurch: 0 },
  crawler: { name: 'Crawler', hp: 60, speed: 3.2, dmg: 11, size: 1, wide: 1, pay: 80, moves: ['swipe'], voice: 'snarl', low: true, turn: 3.5, accel: 8, lurch: 0.35 },
  half: { name: 'Half-body', hp: 50, speed: 1.6, dmg: 12, size: 1, wide: 1, pay: 60, moves: ['swipe'], voice: 'gurgle', low: true, turn: 2.6, accel: 4, lurch: 0.6 },
  wielder: { name: 'Butcher', hp: 140, speed: 3.4, dmg: 22, size: 1.06, wide: 1.1, pay: 140, moves: ['overhead', 'overhead', 'swipe'], voice: 'growl', turn: 3.5, accel: 6, lurch: 0.15 },
  spitter: { name: 'Spitter', hp: 110, speed: 1.9, dmg: 10, size: 1.03, wide: 1.1, pay: 160, moves: ['swipe'], voice: 'gurgle', turn: 2.8, accel: 4, lurch: 0.25 },
  brute: { name: 'Brute', hp: 480, speed: 2.7, dmg: 30, size: 1.45, wide: 1.4, pay: 250, moves: ['overhead', 'swipe'], voice: 'growl', turn: 2.2, accel: 3.5, lurch: 0.3 },
  giant: { name: 'Colossus', hp: 2200, speed: 3.1, dmg: 45, size: 2.4, wide: 1.3, pay: 1500, moves: ['overhead', 'swipe'], voice: 'roar', turn: 1.6, accel: 2.5, lurch: 0.25 },
};
export const LAST = 10, BREAK = 25;
export function roundOf(n) { // who comes in round n
  const all = 8 + 4 * (n - 1);
  const some = {
    runner: n > 1 ? Math.floor(all * Math.min(0.2, 0.07 * (n - 1))) : 0, crawler: n > 1 ? Math.floor(all * 0.1) : 0, half: n > 2 ? Math.floor(all * 0.07) : 0,
    wielder: n > 2 ? Math.min(6, Math.floor(n / 2)) : 0, spitter: n > 3 ? Math.min(4, Math.floor((n - 2) / 2)) : 0, brute: n > 2 ? Math.floor((n - 1) / 2) : 0, giant: n % 5 ? 0 : n / 5,
  };
  return { walker: all - Object.values(some).reduce((a, b) => a + b), ...some };
}

const V = THREE.Vector3, rnd = Math.random, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), pick = a => a[Math.floor(rnd() * a.length)];
const ROOM = 64, GIBS = 14, CORPSES = 14;
// what a bullet can meet: a line between two joints, how thick, and the bone that goes if it is shot through
const PARTS = [['chest', 'hips', 0.2, 0], ['chest', 'neck', 0.16, 0], ['neck', 'lelbow', 0.075, LARM], ['lelbow', 'lhand', 0.07, LFORE], ['neck', 'relbow', 0.075, RARM], ['relbow', 'rhand', 0.07, RFORE],
  ['hips', 'lknee', 0.11, LTHIGH], ['lknee', 'lfoot', 0.09, LSHIN], ['hips', 'rknee', 0.11, RTHIGH], ['rknee', 'rfoot', 0.09, RSHIN]];
const UNDER = { [LARM]: LFORE, [RARM]: RFORE, [LTHIGH]: LSHIN, [RTHIGH]: RSHIN };

const _u = new V(), _w = new V();
// how far along a ray (unit d) it first comes within r of the segment a-b, or -1
function meets(o, d, a, b, r) {
  _u.subVectors(b, a); _w.subVectors(o, a);
  const uu = _u.dot(_u), ud = _u.dot(d), uw = _u.dot(_w), dw = d.dot(_w), den = uu - ud * ud;
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (uw - ud * dw) / den)) : 0;
  const t = s * ud - dw;
  const near = _w.addScaledVector(d, t).addScaledVector(_u, -s).length();
  return near < r ? t - Math.sqrt(r * r - near * near) * 0.8 : -1;
}

// the rest is what the match lends
export function makeHorde({ world, scene, fx, cam, ui, G, Q, town, agents, me, hurt, addItem, restock }) {
  const low = Q.ratio <= 1, list = [], gibs = [], globs = [], pools = [], cap = Q.horde ?? 40;
  const U = makeUndead(scene, { low, shadows: !low, room: ROOM });
  U.warm();
  const H = { list, gibs, globs, pools, round: 0, phase: 'break', t: 10, queue: [], spawnT: 0, hot: false };
  Object.defineProperty(H, 'meshes', { get: () => U.meshes() });
  const up = a => a.state === 'ground' || a.state === 'down';
  H.alive = () => list.reduce((n, z) => n + (z.state !== 'dead'), 0);
  H.left = () => H.queue.length + H.alive();
  const say = (name, at, vol = 0.6, rate = 1, far = 9) => { loadHorror(fx); if (at.distanceTo(cam.position) < 60) fx.play(name, at, vol, { far, rate }); };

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
    const z = { kind, K, hp, max: hp, v0: Math.floor(rnd() * VARIANTS[kind]), s: { pos: pos.clone(), vel: new V(), crouch: 0 }, state: 'ground', team: -1, inJail: false, swim: false, prone: !!K.low, seed: Math.floor(rnd() * 97),
      yaw: rnd() * 6.28, target: null, think: 0, cool: 1, wind: 0, windT: 1, style: '', phase: rnd() * 6, v: 0, reach: 0, flinch: 0, hit: 0, trip: 0, go: 0, mx: 0, mz: 0, pace: 0.9 + rnd() * 0.2, dead: 0, fall: 0, flash: 0, stun: 0, lost: 0, crawl: false, limbs: {}, last: pos.clone(), stuckT: 0, near: Infinity, since: 0, detour: 0, side: 1, voice: 1 + rnd() * 7, part: 0 };
    list.push(z);
    U.pose(z);
    return z;
  }
  H.add = add;
  function spawn(kind) {
    const who = agents.filter(up), pos = new V();
    if (!findSpot(pos, who.length && rnd() < 0.8 ? pick(who).s.pos : town)) return false;
    add(kind, pos);
    return true;
  }

  // ----- being shot to pieces
  function sever(z, bone, dir) {
    if (!fx.blood || z.lost >> bone & 1 || z.kind === 'giant') return;
    const J = z.joints, from = { [HEAD]: J.head, [LARM]: J.lelbow, [LFORE]: J.lelbow, [RARM]: J.relbow, [RFORE]: J.relbow, [LTHIGH]: J.lknee, [LSHIN]: J.lknee, [RTHIGH]: J.rknee, [RSHIN]: J.rknee }[bone];
    z.lost |= 1 << bone | (UNDER[bone] !== undefined ? 1 << UNDER[bone] : 0);
    if (bone >= LTHIGH && !z.K.low) { z.crawl = true; z.prone = true; }
    say('rip', from, 0.9);
    if (from.distanceTo(cam.position) < 80) for (let i = 0; i < 3; i++) fx.hurt(from, dir ?? _w.set(0, 1, 0), z.s.pos.y, true);
    if (gibs.length >= GIBS) gibs.shift();
    gibs.push({ look: z.kind, v0: z.v0, gib: bone, K: z.K, s: { pos: from.clone() }, t: 0, spin: new V(rnd() * 3, rnd() * 6, rnd() * 3), turn: new V(rnd() * 12 - 6, rnd() * 8 - 4, rnd() * 12 - 6),
      vel: new V((dir?.x ?? 0) * 3 + rnd() * 2 - 1, 2.5 + rnd() * 2.5, (dir?.z ?? 0) * 3 + rnd() * 2 - 1) });
  }
  H.damage = (z, n, by, head, at, dir, blown) => {
    if (z.state === 'dead') return;
    const bone = head ? HEAD : z.part, limb = bone >= LARM && !head;
    z.hp -= (by?.bot ? n * 0.6 : n) * (limb ? 0.65 : 1); z.flash = 0.1; // your squad does the lighter work
    z.flinch = Math.min(0.22, 0.06 + n / z.max * 0.5) * (z.K.size > 1.2 ? 0.35 : 1);
    if (dir) z.hit = wrap(z.yaw - Math.atan2(-dir.x, -dir.z)); // 0 from the front
    if (head && z.K.size < 1.2) z.stun = Math.max(z.stun, 0.25);
    if (at && at.distanceTo(cam.position) < 100) { fx.hurt(at, dir ?? _w.set(0, 1, 0), z.s.pos.y, head); fx.play('hit', at, 0.5, { far: 8 }); }
    if (limb) { z.limbs[bone] = (z.limbs[bone] ?? 0) + n; if (z.limbs[bone] > z.K.hp * 0.28) sever(z, bone, dir); }
    const dead = z.hp <= 0;
    if (by === me) { ui.marker(head, dead, false); if (dead) fx.play('kill', null, 0.4, { rate: 1 }); }
    if (!dead) return;
    z.state = 'dead'; z.dead = 0; z.wind = 0; z.flinch = 0;
    z.fall = dir && Math.sin(z.yaw) * dir.x + Math.cos(z.yaw) * dir.z > 0.3 ? 1 : rnd() < 0.7 ? 0 : 2; // shot from behind they go on their faces
    if (head && n > 45) sever(z, HEAD, dir);
    if (blown) for (const b of [LARM, RARM, LTHIGH, RTHIGH, HEAD, LFORE]) if (rnd() < 0.4) sever(z, b, dir);
    say(z.K.size > 1.2 ? 'roar' : 'death', z.joints.head, 0.7, 1.2 / z.K.size);
    if (z.s.pos.distanceTo(cam.position) < 60) fx.pool(z.s.pos);
    const corpses = list.filter(c => c.state === 'dead');
    if (corpses.length > CORPSES) list.splice(list.indexOf(corpses[0]), 1);
    if (!by) return;
    by.kills++; by.cash += z.K.pay;
    const p = z.s.pos;
    if (z.kind === 'giant') { ui.banner(`The ${z.K.name} is down`, 3); addItem('gun', p.x, p.y, p.z, { gun: 'lmg' }); }
    else if (rnd() < 0.14) { const k = rnd() < 0.6 ? 'ammo' : rnd() < 0.5 ? 'plate' : 'med'; addItem(k, p.x, p.y, p.z, { n: k === 'ammo' ? 45 : 1, life: 45 }); }
  };
  H.hit = (o, d, max) => { // the nearest one a bullet meets, and where: the head, the trunk or a limb
    let best = null, t = max;
    for (const z of list) {
      if (z.state === 'dead') continue;
      const J = z.joints, k = z.K.size, fat = z.K.wide > 1.2 ? 1.25 : 1;
      _u.subVectors(J.hips, o);
      const al = _u.dot(d);
      if (al < -2 * k || al > t + 2 * k || _u.lengthSq() - al * al > 4 * k * k) continue;
      const th = z.lost >> HEAD & 1 ? -1 : meets(o, d, J.head, J.head, 0.15 * k);
      if (th > 0 && th < t) { t = th; best = { z, t, head: true, part: HEAD }; continue; }
      for (const [a, b, r, bone] of PARTS) {
        if (bone && z.lost >> bone & 1) continue;
        const s = meets(o, d, J[a], J[b], r * k * (bone ? 1 : fat));
        if (s > 0 && s < t) { t = s; best = { z, t, head: false, part: bone }; }
      }
    }
    if (best) best.z.part = best.part;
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
    const d = new V().subVectors(best.s.pos, p).setY(0).normalize(), at = best.joints.chest.clone();
    best.part = g.cls === 'melee' && g.dmg > 50 && rnd() < 0.35 ? pick([LARM, RARM, LFORE, RFORE]) : 0;
    fx.play(g.sound, at, 0.9, { far: 10 });
    H.damage(best, g.dmg * 1.3, a, best.part === 0 && rnd() < 0.2, at, d);
    best.s.pos.addScaledVector(d, 0.5 / best.K.size); world.push(best.s.pos, 0.3, 1.7);
    return true;
  };
  H.blast = (at, r, dmg, by, face) => {
    for (const z of list) {
      const d = Math.hypot(z.s.pos.x - at.x, z.s.pos.y + z.K.size - at.y, z.s.pos.z - at.z);
      if (d < r && !(face && (z.s.pos.x - at.x) * face.x + (z.s.pos.z - at.z) * face.z < d * 0.3)) { z.part = 0; H.damage(z, dmg * (1.6 - d / r), by, false, null, null, d < r * 0.6); }
    }
  };
  H.stun = (at, t) => { for (const z of list) if (z.s.pos.distanceTo(at) < 14) z.stun = t; };
  H.burn = f => { for (const z of list) if (Math.hypot(z.s.pos.x - f.x, z.s.pos.z - f.z) < f.r && Math.abs(z.s.pos.y - f.y) < 2.5) { z.part = 0; H.damage(z, 25, f.by, false); } };
  H.heat = on => { H.hot = on; };

  // ----- acid: lobbed in an arc at where you are, so step aside; it splashes, burns on and lies about
  const GLOB = new THREE.IcosahedronGeometry(0.13, 1), GOO = new THREE.MeshBasicMaterial({ color: 0xa4e62c, toneMapped: false });
  const DISC = new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2), POOL = new THREE.MeshBasicMaterial({ color: 0x74b81c, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false });
  const clear = (from, to) => { const d = _u.subVectors(to, from), len = d.length(); return world.ray(from, d.divideScalar(len || 1), len).t >= len - 0.3; };
  function spit(z, t) {
    const from = z.joints.head.clone(), to = t.s.pos.clone().setY(t.s.pos.y + (t.prone || t.state === 'down' ? 0.2 : 0.9)), time = Math.min(1.5, Math.max(0.55, from.distanceTo(to) / 12));
    const vel = to.clone().sub(from).divideScalar(time); vel.y += 4.9 * time;
    const mesh = new THREE.Mesh(GLOB, GOO); mesh.position.copy(from); scene.add(mesh);
    globs.push({ mesh, pos: mesh.position, vel, land: to, t: 0, trail: 0 });
    say('spit', from, 0.9);
  }
  function splash(at) {
    say('splash', at, 1);
    for (let i = 0; i < 4; i++) fx.smoke(_w.set(at.x + rnd() - 0.5, at.y + rnd() * 0.5, at.z + rnd() - 0.5), 0x86c424, 0.6);
    const from = new V(at.x, at.y + 0.35, at.z);
    for (const a of agents) if (up(a) && Math.hypot(a.s.pos.x - at.x, a.s.pos.z - at.z) < 1.7 && Math.abs(a.s.pos.y + 0.9 - at.y) < 1.8 && clear(from, _w.set(a.s.pos.x, a.s.pos.y + 0.7, a.s.pos.z).clone())) { a.acid = 4; hurt(a, null, 10, new V(0, -1, 0), from, false, 'Acid'); }
    const floor = Math.max(world.floor(at.x, at.z, at.y + 0.4), -1.3);
    if (at.y - floor > 2) return; // too high up to leave a pool
    if (pools.length >= 8) scene.remove(pools.shift().mesh);
    const mesh = new THREE.Mesh(DISC, POOL); mesh.position.set(at.x, floor + 0.04, at.z); mesh.scale.setScalar(1.3); scene.add(mesh);
    pools.push({ mesh, pos: mesh.position, t: 5 });
  }
  let burnT = 0;
  function acidTick(dt) {
    for (let i = globs.length - 1; i >= 0; i--) {
      const g = globs[i], step = _u.copy(g.vel).multiplyScalar(dt), len = step.length(), dir = step.clone().divideScalar(len || 1);
      const w = world.ray(g.pos, dir, len);
      g.pos.addScaledVector(dir, Math.min(len, w.t)); g.vel.y -= 9.8 * dt; g.t += dt;
      if ((g.trail -= dt) <= 0) { g.trail = 0.05; fx.smoke(g.pos.clone(), 0x86c424, 0.18); }
      const struck = agents.some(a => up(a) && Math.hypot(a.s.pos.x - g.pos.x, a.s.pos.z - g.pos.z) < 0.5 && g.pos.y - a.s.pos.y > 0 && g.pos.y - a.s.pos.y < (a.prone || a.state === 'down' ? 0.7 : 1.8));
      const floor = Math.max(world.floor(g.pos.x, g.pos.z, g.pos.y + 0.3), -1.3);
      if (w.t < len || struck || g.pos.y <= floor || g.t > 4) { if (g.pos.y < floor) g.pos.y = floor; splash(g.pos.clone().addScaledVector(dir, -0.15)); scene.remove(g.mesh); globs.splice(i, 1); }
    }
    const bite = (burnT -= dt) <= 0;
    if (bite) burnT = 0.5;
    for (let i = pools.length - 1; i >= 0; i--) {
      const P = pools[i];
      if ((P.t -= dt) <= 0) { scene.remove(P.mesh); pools.splice(i, 1); continue; }
      P.mesh.scale.setScalar(1.3 * Math.min(1, P.t));
      for (const a of agents) if (up(a) && Math.hypot(a.s.pos.x - P.pos.x, a.s.pos.z - P.pos.z) < 1.2 && Math.abs(a.s.pos.y - P.pos.y) < 0.6) a.acid = Math.max(a.acid ?? 0, 0.6);
    }
    for (const a of agents) if (a.acid > 0) {
      a.acid -= dt;
      if (bite && up(a)) { hurt(a, null, 3.5, new V(0, -1, 0), a.s.pos.clone().setY(a.s.pos.y + 1), false, 'Acid'); if (a.s.pos.distanceTo(cam.position) < 40) fx.smoke(_w.set(a.s.pos.x, a.s.pos.y + 1, a.s.pos.z).clone(), 0x9ccc40, 0.3); }
    }
  }
  // where acid lies or is about to land, if someone at p should get away from it
  H.threat = p => pools.find(P => Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < 2 && Math.abs(p.y - P.pos.y) < 1)?.pos ?? globs.find(g => Math.hypot(p.x - g.land.x, p.z - g.land.z) < 2)?.land ?? null;

  function unseen(z) {
    const to = new V(z.s.pos.x, z.s.pos.y + 1.4 * z.K.size, z.s.pos.z).sub(cam.position), len = to.length();
    return len > 45 || world.ray(cam.position, to.divideScalar(len), len).t < len - 0.5;
  }
  function move(z, dt) {
    const p = z.s.pos, K = z.K, flat = K.low || z.crawl;
    if ((z.think -= dt) <= 0 || !z.target || !up(z.target)) {
      z.think = 0.5 + rnd() * 0.5;
      let bd = Infinity; const had = z.target; z.target = null;
      for (const a of agents) if (up(a)) { const d = a.s.pos.distanceToSquared(p) * (a.state === 'down' ? 4 : 1); if (d < bd) { bd = d; z.target = a; } }
      if (z.kind === 'runner' && !had && z.target) say('shriek', z.joints.head, 0.8, 1, 16);
    }
    const t = z.target;
    z.cool -= dt;
    if (!t || z.stun > 0) { z.stun -= dt; z.s.vel.set(0, 0, 0); z.v = 0; z.go = 0; z.wind = 0; return; }
    const dx = t.s.pos.x - p.x, dz = t.s.pos.z - p.z, d = Math.hypot(dx, dz), reach = 0.7 + 0.55 * K.size, level = Math.abs(t.s.pos.y - p.y) < 1.2 * K.size + 0.6, close = d < reach && level;
    const to = world.way(p, t.s.pos), gx = to.x - p.x, gz = to.z - p.z, gd = Math.hypot(gx, gz) || 1; // by the doors and stairs
    let see = false;
    if (z.kind === 'spitter' && d < 17 && d > 3) see = clear(z.joints.head, _w.set(t.s.pos.x, t.s.pos.y + 1, t.s.pos.z).clone());
    const rate = K.turn * (z.wind > 0 && z.wind < 0.4 ? 0.3 : 1) * dt; // heavy things come round slowly, and a blow once thrown does not follow you
    z.yaw += Math.max(-rate, Math.min(rate, wrap((close || see ? Math.atan2(dx, dz) : Math.atan2(gx, gz)) - z.yaw) * Math.min(1, dt * 6)));
    z.reach += ((d < 4.5 && level ? 1 : 0) - z.reach) * Math.min(1, dt * 4);
    if (z.wind > 0) { // drawing back, then the blow: it lands if you are still there
      const before = z.wind;
      z.wind -= dt / z.windT;
      if (before > 0.3 && z.wind <= 0.3) {
        if (z.style === 'spit') spit(z, t);
        else if (close) {
          const at = new V(t.s.pos.x, t.s.pos.y + 1.2, t.s.pos.z), from = new V(p.x, p.y + (flat ? 0.4 : Math.min(1.5, 1.2 * K.size)), p.z), dir = new V().subVectors(at, from), len = dir.length();
          dir.divideScalar(len || 1);
          if (world.ray(from, dir, len).t >= len - 0.3) { // not through a wall
            hurt(t, null, K.dmg * (z.style === 'grab' ? 0.7 : 1), dir, at, false, K.name);
            if (z.style === 'grab') { t.slow = Math.max(t.slow ?? 0, 1.3); if (t === me) ui.toast(`A ${K.name} has hold of you`); }
          }
        }
      }
      if (z.wind <= 0) z.wind = 0;
    } else if (z.cool <= 0 && (close || see && d > 4)) {
      z.style = see && d > 4 ? 'spit' : pick(K.moves);
      z.windT = z.style === 'spit' ? 1.3 : z.style === 'overhead' ? 0.95 : 0.6; z.wind = 1; z.cool = z.style === 'spit' ? 3.5 + rnd() * 2 : z.windT + 0.6 + rnd() * 0.4;
      say(z.style === 'spit' ? 'gurgle' : pick(['growl', 'snarl']), z.joints.head, 0.6, 1.1 / K.size);
    }
    let mx = 0, mz = 0;
    if (z.kind === 'spitter' && see && d < 13) { if (d < 5.5) { mx = -dx / d; mz = -dz / d; } } // it stands off
    else if (!close || d > reach * 0.8) { mx = gx / gd; mz = gz / gd; }
    if (z.detour > 0) { z.detour -= dt; const k = z.side; [mx, mz] = [mx * 0.2 - mz * k, mz * 0.2 + mx * k]; }
    if ((z.stuckT += dt) > 0.7) {
      if ((mx || mz) && p.distanceTo(z.last) < 0.5) { z.detour = 0.8 + rnd() * 1.2; z.side = rnd() < 0.5 ? 1 : -1; }
      z.last.copy(p); z.stuckT = 0;
      const at = d < reach + 1 && clear(z.joints.chest, _w.set(t.s.pos.x, t.s.pos.y + 1, t.s.pos.z).clone()); // near with a wall between is not there
      if (d < z.near - 2 || at || see) { z.near = d; z.since = 0; } else z.since += 0.7;
      // lost or caught behind something: it turns up elsewhere, where you are not looking
      if ((z.since > 15 || d > 90) && unseen(z) && findSpot(p, t.s.pos)) { z.since = 0; z.near = Infinity; z.last.copy(p); }
    }
    if ((z.trip -= dt) < -4 && rnd() < dt * 0.12 && z.kind !== 'runner' && !flat) z.trip = 0.45; // a stumble
    let want = mx || mz ? K.speed * z.pace * (z.crawl ? 0.45 : 1) * (z.wind > 0 ? 0.25 : 1) * (z.flinch > 0 ? 0.3 : 1) * (z.trip > 0 ? 0.4 : 1) : 0;
    z.go += Math.max(-K.accel * 2 * dt, Math.min(K.accel * dt, want - z.go)); // gets going, and pulls up
    if (mx || mz) { z.mx = mx; z.mz = mz; }
    const lurch = z.g && K.lurch ? 1 + K.lurch * Math.sin(z.g.u * Math.PI * 4) : 1, speed = z.go * lurch, ox = p.x, oz = p.z; // surges with each step
    p.x += z.mx * speed * dt; p.z += z.mz * speed * dt;
    if (speed > 0.05) world.open(p);
    world.push(p, Math.min(0.32, 0.3 * K.size * K.wide), flat ? 0.7 : Math.min(1.9, 1.7 * K.size)); // all as slim as a bot, or doors and stairs stop them
    const y = Math.max(world.floor(p.x, p.z, p.y + 0.6), -1.3);
    p.y = y > p.y ? y : Math.max(y, p.y - dt * 9);
    z.s.vel.set((p.x - ox) / dt, 0, (p.z - oz) / dt);
    z.v = z.s.vel.length();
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
  function gibTick(dt) {
    for (let i = gibs.length - 1; i >= 0; i--) {
      const g = gibs[i], p = g.s.pos;
      if ((g.t += dt) > 9) { gibs.splice(i, 1); continue; }
      const floor = Math.max(world.floor(p.x, p.z, p.y + 0.3), -1.3) + 0.07;
      if (p.y > floor || g.vel.y > 0) {
        p.addScaledVector(g.vel, dt); g.vel.y -= 9.8 * dt; g.spin.addScaledVector(g.turn, dt);
        if (p.y <= floor) { p.y = floor; g.vel.set(0, 0, 0); g.spin.x = Math.PI / 2; if (p.distanceTo(cam.position) < 40) fx.pool(p); }
      }
    }
  }

  function begin() {
    H.round++; H.phase = 'fight';
    const R = roundOf(H.round);
    H.queue = Object.entries(R).flatMap(([k, n]) => Array(n).fill(k)).sort(() => rnd() - 0.5);
    ui.banner(`Round ${H.round}` + (R.giant ? ': a Colossus is coming' : ''), 3);
    fx.play('alarm', null, 0.25);
  }
  function clearRound() {
    for (const a of agents) if (a.state !== 'out') a.cash += 300 + 100 * H.round;
    if (H.round >= LAST) { G.over = { win: true, zombie: true, round: H.round, kills: me.kills }; ui.end(G.over); return; }
    H.phase = 'break'; H.t = BREAK;
    restock(H.round);
    ui.banner(`Round ${H.round} cleared: buy and gather before the next`, 4);
  }
  H.tick = dt => {
    loadHorror(fx);
    if (!G.over) {
      if (H.phase === 'break') { if ((H.t -= dt) <= 0) begin(); }
      else {
        if ((H.spawnT -= dt) <= 0 && H.queue.length && H.alive() < cap) { H.spawnT = 0.3; if (spawn(H.queue[0])) H.queue.shift(); }
        if (!H.left()) clearRound();
      }
    }
    for (let k = list.length - 1; k >= 0; k--) {
      const z = list[k];
      z.flash -= dt; z.flinch = Math.max(0, z.flinch - dt);
      if (z.state === 'dead') { if ((z.dead += dt) > 10) list.splice(k, 1); continue; }
      move(z, dt);
      z.phase += z.v * dt * (z.K.low || z.crawl ? 4 : 2.6) / z.K.size + dt * 0.6;
      if ((z.voice -= dt) <= 0) { z.voice = 4 + rnd() * 9; say(z.K.voice, z.joints.head, 0.5, (0.9 + rnd() * 0.25) / Math.sqrt(z.K.size)); }
    }
    crowd();
    acidTick(dt);
    gibTick(dt);
    U.draw(gibs.length ? list.concat(gibs) : list, cam.position, { night: G.dark, hot: H.hot, gore: fx.blood, dim: me.vision ? 0.2 : 1 });
  };
  H.dispose = () => { U.dispose(); for (const x of [...globs, ...pools]) scene.remove(x.mesh); for (const x of [GLOB, DISC, GOO, POOL]) x.dispose(); };
  return H;
}

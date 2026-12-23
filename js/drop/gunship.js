// The gunship in a match: the tower, its five seats, the bot crew, damage, the crash and the wreck. flight.js flies it, ship.js draws it.
import * as THREE from '../../vendor/three.js';
import { makeShip, spinProps, SEATS, SEAT_AT, GUN_AT, HULL, BOMB, ENGINE } from './ship.js';
import { stage, wear, BURNT, FUSE } from './rides.js';
import { HALF } from './world.js';
import { step, engage, autopilot, cues, FUEL, GEAR_H, VR } from './flight.js';
import { makeNapalm, WALL } from './napalm.js';

const V = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), rnd = Math.random, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const HP = 1500, FLARES = 20;
const CUT = 5, TIP = [12, 2.5, 1.6]; // where a wing breaks off, and the middle of the piece
const up = new V(0, 1, 0);

export function makeGunship(X) {
  const { G, world, scene, fx, cam, ui, me, agents, F, lean, ground, explode, hurt, kill, place, hitTest, sphere, tankHit, popFlares, ail, chestOf, bombMat, alive } = X;
  const S = {
    mesh: makeShip(lean), stage: 0, burn: 0, by: null, pos: new V(), vel: new V(), yaw: 0, speed: 0, climb: 0, bank: 0, thr: 0, landed: true, stall: false, fuel: 0, hp: 0,
    team: -1, crew: SEATS.map(() => null), wait: 0, alarm: 0, taking: null, takeT: 0, ammo: {}, bomb: 'napalm', cool: SEATS.map(() => 0), hull: HULL.map(() => new V()), smoke: 0,
    ap: null, sight: new V(), fallFor: 0, info: null, broke: 0, fix: 0, fixCool: 0,
  };
  const env = {
    half: HALF, ground,
    wet: (x, z) => world.height(x, z) < 0.2,
    rough: (x, z) => !(Math.abs(x - F.x) < 230 && Math.abs(z - F.z) < 60) && Math.abs(world.height(x + 4, z) - world.height(x, z)) + Math.abs(world.height(x, z + 4) - world.height(x, z)) > 1.4,
  };
  const napalm = makeNapalm(scene, ground, lean);
  const _a = new V(), _b = new V(), _d = new V(), _e = new V();
  const at = (l, o) => o.set(l[0], l[1], l[2]).applyEuler(S.mesh.rotation).add(S.pos);
  const aboard = () => S.crew.includes(me);

  // ---------- pieces: what comes off it ----------
  const bitGeo = new THREE.BoxGeometry(1, 1, 1), bitMat = [0x80878c, 0x2c2825].map(c => new THREE.MeshLambertMaterial({ color: c }));
  const debris = Array.from({ length: lean ? 14 : 34 }, (_, i) => {
    const m = new THREE.Mesh(bitGeo, bitMat[i % 2]); m.visible = false; scene.add(m);
    return { m, v: new V(), w: new V(), t: 0, rest: false, smokes: i % 4 === 0 };
  });
  let nextBit = 0;
  function shed(from, n, kick) {
    for (let k = 0; k < n; k++) {
      const d = debris[nextBit++ % debris.length], size = 0.25 + rnd() * rnd() * 1.6;
      d.m.position.copy(from).add(_e.set(rnd() - 0.5, rnd() - 0.3, rnd() - 0.5).multiplyScalar(5));
      d.m.scale.set(size * (0.6 + rnd()), size * 0.15, size * (0.4 + rnd() * 1.4)); d.m.visible = true;
      d.v.set(rnd() - 0.5, rnd() * 0.8, rnd() - 0.5).multiplyScalar(kick).addScaledVector(S.vel, 0.45); d.w.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(12);
      d.t = 0; d.rest = false; d.puff = 0;
    }
  }
  const wing = { group: new THREE.Group(), v: new V(), side: 0, rest: false };
  wing.group.visible = false; scene.add(wing.group);
  const solid = () => { const D = S.mesh.userData.dmg; return [D.skin, ...D.more ?? [], D.lamps].filter(Boolean); };
  // the outer wing with its engine comes away: the same corners, shared between the two pieces
  function breakWing(side) {
    if (S.broke) return;
    S.broke = side;
    const piece = new THREE.Group(), pivot = [TIP[0] * side, TIP[1], TIP[2]];
    piece.position.set(-pivot[0], -pivot[1], -pivot[2]);
    for (const mesh of solid()) {
      const geo = mesh.geometry, p = geo.attributes.position, idx = geo.index?.array ?? Uint32Array.from({ length: p.count }, (_, i) => i), stay = [], go = [];
      for (let i = 0; i < idx.length; i += 3) ((p.getX(idx[i]) + p.getX(idx[i + 1]) + p.getX(idx[i + 2])) / 3 * side > CUT ? go : stay).push(idx[i], idx[i + 1], idx[i + 2]);
      if (!go.length) continue;
      const half = list => { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(list); g.boundingSphere = null; return g; };
      piece.add(new THREE.Mesh(half(go), mesh.material));
      mesh.userData.whole = geo; mesh.geometry = half(stay);
    }
    wing.group.clear(); wing.group.add(piece); wing.group.visible = true; wing.side = side; wing.rest = false;
    at(pivot, wing.group.position); wing.group.quaternion.copy(S.mesh.quaternion);
    wing.v.copy(S.vel).multiplyScalar(0.6).add(_e.set(Math.cos(S.yaw) * side * 9, 3, -Math.sin(S.yaw) * side * 9));
    shed(at([CUT * side, 2.6, 1.6], _b), lean ? 5 : 12, 12);
    fx.fireball?.(_b, 0.5); fx.play('crunch', _b, 1.6, { far: 120 }); fx.play('blast', _b, 1, { far: 60, delay: true });
    if (aboard()) ui.shake(3);
  }
  function mend() {
    for (const mesh of solid()) if (mesh.userData.whole) { mesh.geometry = mesh.userData.whole; delete mesh.userData.whole; }
    S.broke = 0; wing.group.visible = false; wing.group.clear();
    S.mesh.userData.discs.instanceMatrix.needsUpdate = true;
    [-12.5, -6.5, 6.5, 12.5].forEach((x, i) => S.mesh.userData.discs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 1.9, 5.3)));
  }
  function props(by) {
    spinProps(S.mesh, by);
    if (!S.broke) return;
    const none = new THREE.Matrix4().makeScale(0, 0, 0), u = S.mesh.userData;
    for (const i of S.broke > 0 ? [2, 3] : [0, 1]) { u.props.setMatrixAt(i, none); u.discs.setMatrixAt(i, none); } // both engines go with the wing
    u.props.instanceMatrix.needsUpdate = u.discs.instanceMatrix.needsUpdate = true;
  }
  function pieces(dt) {
    for (const d of debris) {
      const m = d.m;
      if (!m.visible) continue;
      if ((d.t += dt) > 60) { m.visible = false; continue; }
      if (d.rest) continue;
      d.v.y -= 9.8 * dt; d.v.multiplyScalar(1 - dt * 0.25); m.position.addScaledVector(d.v, dt);
      m.rotation.x += d.w.x * dt; m.rotation.y += d.w.y * dt; m.rotation.z += d.w.z * dt;
      if (d.smokes && d.t < 2.5 && (d.puff -= dt) <= 0) { d.puff = 0.08; fx.smoke(m.position, 0x2a2623, 0.45); }
      const h = ground(m.position.x, m.position.z) + 0.1;
      if (m.position.y <= h) { m.position.y = h; if (d.v.y < -6) { d.v.y *= -0.3; d.v.x *= 0.5; d.v.z *= 0.5; } else { d.rest = true; m.rotation.x = m.rotation.z = 0; } }
    }
    if (!wing.group.visible || wing.rest) return;
    const g = wing.group;
    wing.v.y -= 7 * dt; wing.v.x *= 1 - dt * 0.4; wing.v.z *= 1 - dt * 0.4; g.position.addScaledVector(wing.v, dt);
    g.rotateZ(wing.side * 3.4 * dt); g.rotateY(dt * 1.3);
    if ((wing.puff = (wing.puff ?? 0) - dt) <= 0) { wing.puff = 0.05; fx.engineSmoke(g.position, 2, 2); }
    const h = ground(g.position.x, g.position.z) + 0.8;
    if (g.position.y <= h) { wing.rest = true; g.position.y = h; g.rotation.set(0.05, rnd() * 6.3, 0.08 * wing.side); g.traverse(m => { if (m.isMesh) m.material = BURNT; }); fx.blast(g.position, 1.5, h - 0.8); fx.play('blast', g.position, 0.9, { far: 40, delay: true }); }
  }

  // ---------- park, board, leave ----------
  S.mesh.traverse(m => { if (m.isMesh) m.userData.paint = m.material; });
  scene.add(S.mesh);
  function park() { // a new gunship waits on the apron, locked until someone takes the tower
    mend();
    S.mesh.traverse(m => { if (m.isMesh) m.material = m.userData.paint; }); wear(S.mesh, 0); S.mesh.userData.props.visible = true;
    Object.assign(S, { stage: 0, burn: 0, by: null, smoke: 0, flares: FLARES, flareT: 0, hp: HP, fuel: FUEL, team: -1, landed: true, stall: false, wait: 0, taking: null, takeT: 0, ammo: { napalm: 4, cluster: 2 }, bomb: 'napalm', speed: 0, climb: 0, bank: 0, thr: 0, ap: null, fallFor: 0, dry: 0, empty: 0, fix: 0, fixCool: 0 });
    S.pos.set(F.park.x, F.park.y + GEAR_H, F.park.z); S.vel.set(0, 0, 0); S.yaw = Math.PI / 2; S.crew.fill(null); S.mesh.visible = true;
    pose(0);
  }
  function pose(raise) {
    S.mesh.position.copy(S.pos); S.mesh.rotation.set(-(S.climb + raise), S.yaw, S.bank, 'YXZ'); S.mesh.updateMatrix();
    HULL.forEach((h, i) => at(h, S.hull[i]));
  }
  function seated(a) { if (a === me) { ui.toast(SEATS[a.seat]); ui.seat?.(a.seat); } }
  function board(a, from = 0) {
    const k = S.crew.indexOf(null, from);
    if (k < 0 || S.hp <= 0 || S.wait > 0) return;
    S.crew[k] = a; Object.assign(a, { state: 'ship', seat: k }); a.s.reload = a.s.act = null; a.jumpIn = undefined;
    seated(a);
  }
  function move(a, k) { // to a free seat; you may also change places with a bot
    if (k === a.seat || k < 0 || k >= SEATS.length) return;
    const other = S.crew[k];
    if (other && !(other.bot && a === me)) return;
    S.crew[a.seat] = other; if (other) other.seat = a.seat;
    S.crew[k] = a; a.seat = k; seated(a);
  }
  function leave(a) {
    S.crew[a.seat] = null;
    const side = new V(Math.cos(S.yaw), 0, -Math.sin(S.yaw)), p = a.s.pos;
    if (S.landed) { p.copy(S.pos).addScaledVector(side, -4 - (a.i % 3)); place(a, p.x, p.z); a.state = 'ground'; a.s.mode = 'stand'; Object.assign(a.p, { vx: 0, vz: 0, vy: 0, grounded: true }); }
    else {
      p.copy(S.pos).addScaledVector(side, (rnd() - 0.5) * 8); p.y = Math.max(S.pos.y - 5, ground(p.x, p.z) + 1);
      Object.assign(a, { state: 'fall', cut: false }); a.s.mode = 'fall'; a.s.placed = false; Object.assign(a.p, { vx: S.vel.x * 0.4, vz: S.vel.z * 0.4, vy: 0, grounded: false });
    }
  }

  // ---------- damage and the end ----------
  function hullHit(o, d, max) {
    if (S.wait > 0) return null;
    const ex = S.pos.x - o.x, ey = S.pos.y - o.y, ez = S.pos.z - o.z, al = ex * d.x + ey * d.y + ez * d.z;
    if (al < -25 || al > max + 25 || ex * ex + ey * ey + ez * ez - al * al > 625) return null;
    let best = null;
    HULL.forEach((h, i) => { if (S.broke && h[0] * S.broke > CUT) return; const c = S.hull[i], t = sphere(o, d, c.x, c.y, c.z, h[3]); if (t !== null && t < max && (best === null || t < best)) best = t; });
    return best;
  }
  function damage(n, by) {
    if (S.wait > 0 || S.hp <= 0 || (by && by.team === S.team) || !(n > 0)) return;
    const was = stage(S.hp, HP);
    S.hp = Math.max(0, S.hp - n);
    if (by === me) { ui.marker(false, S.hp <= 0, false); fx.play(S.hp <= 0 ? 'kill' : 'marker', null, 0.5, { rate: 1 }); }
    if (aboard()) ui.shake(Math.min(1, n / 60));
    if (stage(S.hp, HP) > was) { shed(at(ENGINE, _b), lean ? 3 : 6, 8); fx.blast(_b, 0.8, ground(_b.x, _b.z)); fx.play('pop', _b, 1.2, { far: 60 }); if (aboard() && S.hp > 0) ui.banner(S.hp < HP * 0.35 ? 'Engine on fire: she pulls to the left' : 'We are hit: engine smoking', 3); }
    if (S.hp <= 0) { S.burn = FUSE; S.by = by; S.fallFor = 0; if (aboard()) ui.banner(S.landed ? 'On fire: get out!' : 'Going down: jump!', 5); }
  }
  function wreck(by) { // it hits the ground or blows up where it stands; no one aboard lives
    S.hp = 0;
    const h = ground(S.pos.x, S.pos.z), boom = new V(S.pos.x, h + 1.5, S.pos.z);
    explode(boom.clone(), { r: 18, dmg: 170, by, kind: 'Gunship', size: 4 });
    for (const k of [[7, 3], [-6, -5]]) fx.blast(_b.set(boom.x + k[0], h + 0.5, boom.z + k[1]), 1.8, h);
    fx.fireball?.(boom, 3); // last, so nothing above takes its puffs
    fx.fireball?.(_b.set(boom.x - Math.sin(S.yaw) * 9, h + 2, boom.z - Math.cos(S.yaw) * 9), 1.8);
    for (const a of S.crew) if (a) { a.s.pos.set(S.pos.x, h, S.pos.z); a.state = 'ground'; kill(a, by, null, 'Gunship'); }
    const d = S.pos.distanceTo(cam.position);
    if (aboard() || d < 600) ui.banner('The gunship is down', 3);
    ui.shake(clamp(3 - d / 120, 0, 3));
    S.crew.fill(null); S.wait = 180; S.team = -1; S.landed = true; S.thr = 0; S.info = null;
    breakWing(S.broke || (rnd() < 0.5 ? 1 : -1)); shed(boom, debris.length, 24);
    wear(S.mesh, S.stage = 4); S.mesh.traverse(m => { if (m.isMesh) m.material = BURNT; }); S.mesh.userData.discs.visible = false;
    napalm.scorch(S.pos.x, S.pos.z, 46, 58, S.yaw);
    for (let k = 0; k < 6; k++) { const z = 10 - k * 5, x = S.pos.x + Math.sin(S.yaw) * z + (rnd() - 0.5) * 7, zz = S.pos.z + Math.cos(S.yaw) * z + (rnd() - 0.5) * 7; G.fires.push({ x, z: zz, y: ground(x, zz), r: 3.5, t: 25 + rnd() * 20, by, emit: 0, loud: !k }); }
    S.speed = 0; S.vel.set(0, 0, 0);
  }
  function wreckage(dt) { // the burnt hull lies where it came down for a minute
    if (!S.mesh.visible) return;
    if (S.wait < 120) { S.mesh.visible = false; return; }
    const low = ground(S.pos.x, S.pos.z) + 1.5; // on its belly, the wheels gone under
    S.pos.y = Math.max(low, S.pos.y - 12 * dt);
    S.mesh.position.copy(S.pos); S.mesh.rotation.set(0.06, S.yaw, 0.14 * -S.broke, 'YXZ');
    if ((S.smoke -= dt) <= 0 && S.pos.distanceTo(cam.position) < 600) { // flames all along it, then only smoke
      const burning = S.wait > 135;
      S.smoke = fx.engineSmoke(at(ENGINE, _b), burning ? 3 : 4, 5);
      if (burning) for (let k = 0; k < (lean ? 1 : 2); k++) fx.engineSmoke(at([(rnd() - 0.5) * 7, 0.5, 9 - rnd() * 20], _b), 3, 5);
      fx.engineSmoke(at([-1, 1, -4], _b), 2, 4);
    }
  }
  function falling(dt) { // no control left: it rolls onto the broken side and dives
    S.fallFor += dt;
    if (S.fallFor > 0.7) breakWing(1);
    const k = Math.min(1, S.fallFor / 2);
    S.bank -= (0.5 + 2.4 * k) * dt; S.yaw += 0.9 * k * dt;
    S.climb = Math.max(-1.15, S.climb - (0.15 + 0.3 * k) * dt);
    S.speed = clamp(S.speed - (9.8 * Math.sin(S.climb) * 0.6 + S.speed * 0.08) * dt, 12, 85);
    S.vel.set(Math.sin(S.yaw) * Math.cos(S.climb) * S.speed, Math.sin(S.climb) * S.speed, Math.cos(S.yaw) * Math.cos(S.climb) * S.speed);
    S.pos.addScaledVector(S.vel, dt);
    if (S.pos.y <= ground(S.pos.x, S.pos.z) + 2) wreck(S.by);
  }

  // ---------- the guns, the bombs and the engineer ----------
  function shoot(a, from, o, d, dmg) {
    const w = world.ray(o, d, 800);
    let t = w.t, victim = null;
    for (const b of agents) { if (b.team === a.team || !alive(b) || b.state === 'ship' || b.inJail) continue; const h = hitTest(b, o, d, t); if (h) { t = h.t; victim = b; } }
    const end = o.clone().addScaledVector(d, t);
    if (victim) hurt(victim, a, dmg, d, end, false, 'Gunship');
    if (w.what === 'tree' && t === w.t) tankHit(end, a, 120);
    if (t < 799) explode(end, { r: 4, dmg: 70, by: a, kind: 'Gunship', size: 0.45 });
    fx.tracer(from, end); fx.play('sniper', from, 1, { far: 60, echo: 1, shot: true });
  }
  function drop(a) {
    if (S.ammo[S.bomb] <= 0) { if (a === me) ui.toast('No ' + (S.bomb === 'napalm' ? 'napalm' : 'cluster bombs') + ' left'); S.cool[3] = 0.5; return; }
    S.ammo[S.bomb]--; S.cool[3] = S.bomb === 'napalm' ? 1.5 : 3;
    const mesh = new THREE.Mesh(BOMB, bombMat); at(GUN_AT[3], mesh.position); scene.add(mesh);
    G.bombs.push({ kind: S.bomb, by: a, pos: mesh.position, vel: S.vel.clone(), mesh });
    fx.play('toss', mesh.position, 0.8, { far: 20 });
  }
  function ignite(p, h, vel, by) { // napalm lands: a short blast, then a wall of fire on along the way it fell
    const l = Math.hypot(vel.x, vel.z), dx = l > 2 ? vel.x / l : Math.sin(S.yaw), dz = l > 2 ? vel.z / l : Math.cos(S.yaw);
    explode(new V(p.x, h + 0.3, p.z), { r: 9, dmg: 90, by, kind: 'Napalm', size: 1.6 });
    for (let n = 0; n < 8; n++) {
      const k = WALL.from + WALL.half + n * (WALL.to - WALL.from - 2 * WALL.half) / 7, x = p.x + dx * k, z = p.z + dz * k;
      G.fires.push({ x, z, y: ground(x, z), r: WALL.half, h: WALL.high, dmg: 34, t: WALL.life - 1, by, emit: 1e9, loud: n % 3 === 0, far: 60 });
    }
    napalm.burst(p.x, p.z, dx, dz);
    fx.play('rumble', p, 1.5, { far: 500, delay: true });
    const d = Math.hypot(p.x - cam.position.x, p.z - cam.position.z);
    ui.shake(clamp(2.5 - d / 80, 0, 2.5));
  }
  function repair(a) {
    if (S.fixCool > 0 || S.hp >= HP) { if (a === me) ui.toast(S.hp >= HP ? 'Nothing to repair' : `Tools ready in ${Math.ceil(S.fixCool)} s`); return; }
    S.fix = 5; S.fixCool = 25;
    if (a === me) ui.toast('Repairing');
    fx.play('plate', a === me ? null : S.pos, 0.8, { far: 20 });
  }
  const seen = (from, b) => { chestOf(b, _d).sub(from); const l = _d.length(); return world.ray(from, _d.divideScalar(l || 1), l).t > l - 1; };
  const enemy = (a, b) => b.team !== a.team && (b.state === 'ground' || b.state === 'down' || b.state === 'ride') && !b.inJail;
  function crewTick(a, dt, c) {
    const k = a.seat;
    at(SEAT_AT[k], a.s.pos); a.s.pos.y -= 1.5; a.s.vel.set(0, 0, 0);
    if (a.bot) return botCrew(a, k);
    if (c.usePressed) return leave(a);
    if (c.seat || c.swap) { const j = [1, 2, 3, 4].map(n => (k + n) % SEATS.length).find(j => !S.crew[j]) ?? (k + 1) % SEATS.length; return move(a, j); }
    if (c.slot >= 0 && c.slot !== k && c.slot < SEATS.length) return move(a, c.slot);
    if (S.hp <= 0) return;
    if (k === 3 && c.reload) S.bomb = S.bomb === 'napalm' ? 'cluster' : 'napalm';
    if (k === 4) {
      if (c.reload) repair(a);
      if (c.flare && !popFlares(S)) ui.toast(S.flares ? 'Flares are out' : 'No flares');
      if (c.firePressed || (c.fire && S.cool[4] <= 0)) { S.cool[4] = 0.8; if (!G.marking.ping(a, c.aimO, c.aimD, 'enemy') && a === me) ui.toast('Nothing there to mark'); }
      return;
    }
    if (S.cool[k] > 0 || !c.fire) return;
    if (k === 3) return drop(a);
    S.cool[k] = k ? 0.25 : 0.35;
    const from = at(GUN_AT[k], new V());
    shoot(a, from, a === me ? c.aimO : from, a === me ? c.aimD : _e.set(Math.sin(a.yaw), Math.sin(a.pitch), Math.cos(a.yaw)).normalize(), 60);
  }
  // your teammates in the other seats
  function botCrew(a, k) {
    if (S.hp <= 0 || S.cool[k] > 0) return;
    if (k === 1 || k === 2) {
      const from = at(GUN_AT[k], new V()), side = k === 1 ? 1 : -1;
      let best = null, far = 220;
      for (const b of agents) {
        if (!enemy(a, b)) continue;
        const d = b.s.pos.distanceTo(from), across = ((b.s.pos.x - S.pos.x) * Math.cos(S.yaw) - (b.s.pos.z - S.pos.z) * Math.sin(S.yaw)) * side;
        if (d < far && across > 8 && seen(from, b)) { best = b; far = d; }
      }
      S.cool[k] = best ? 1.1 : 0.5;
      if (!best) return;
      const aim = chestOf(best, new V()), off = 1 + far / 60 * (1.2 - a.bot.skill);
      aim.x += (rnd() - 0.5) * off * 2; aim.z += (rnd() - 0.5) * off * 2;
      shoot(a, from, from, aim.sub(from).normalize(), 35);
    } else if (k === 3) { // napalm only where there are enemies and none of ours
      S.cool[3] = 0.4;
      if (S.landed || S.ammo.napalm <= 0 || S.pos.y - ground(S.pos.x, S.pos.z) < 35) return;
      const dx = Math.sin(S.yaw), dz = Math.cos(S.yaw), off = (b, k0) => Math.hypot(b.s.pos.x - S.sight.x - dx * k0, b.s.pos.z - S.sight.z - dz * k0);
      if (!agents.some(b => enemy(a, b) && off(b, 30) < 25)) return;
      if (agents.some(b => b.team === a.team && alive(b) && b.state !== 'ship' && Math.min(off(b, 0), off(b, 40), off(b, 80)) < 40)) return;
      S.bomb = 'napalm'; drop(a); S.cool[3] = 14;
    } else if (k === 4) {
      S.cool[4] = 0.3;
      if (G.rockets.some(r => r.T === S)) popFlares(S);
      if (S.hp < HP * 0.6 && S.fixCool <= 0) repair(a);
      if ((a.spot = (a.spot ?? 0) - 0.3) > 0) return;
      const from = at(SEAT_AT[4], new V()), b = agents.find(b => enemy(a, b) && b.s.pos.distanceTo(from) < 260 && seen(from, b));
      if (b) { G.marking.add(a, 'enemy', chestOf(b, new V())); a.spot = 7; }
    }
  }
  function bots(dt) {
    const human = S.crew.some(a => a && !a.bot), still = S.landed && S.speed < 2;
    S.alone = human || !still ? 0 : (S.alone ?? 0) + dt;
    if (still && human && S.hp > 0 && S.crew.includes(null)) for (const a of agents) if (a.bot && a.team === me.team && a.state === 'ground' && !a.inJail && a.s.pos.distanceTo(S.pos) < 60) board(a, 1);
    for (const a of S.crew) {
      if (!a?.bot) continue;
      const doomed = S.hp <= 0 || (S.fuel <= 0 && !S.crew[0] && !S.landed && S.pos.y - ground(S.pos.x, S.pos.z) < 130);
      if (doomed) { if ((a.jumpIn = (a.jumpIn ?? 0.6 + rnd() * 1.8) - dt) <= 0) leave(a); }
      else if (S.alone > 4) leave(a);
    }
  }

  // ---------- the bomb sight: where it would come down now ----------
  const sightMat = new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const sight = new THREE.Group();
  sight.add(new THREE.Mesh(new THREE.RingGeometry(3, 3.7, 32).rotateX(-Math.PI / 2), sightMat), new THREE.Mesh(new THREE.PlaneGeometry(0.6, WALL.to).rotateX(-Math.PI / 2).translate(0, 0, WALL.to / 2 + 3.7), sightMat));
  sight.visible = false; sight.renderOrder = 20; scene.add(sight);
  function aimBombs() {
    const from = at(GUN_AT[3], _a), v = S.vel;
    let h = ground(from.x, from.z), t = 0;
    for (let n = 0; n < 3; n++) { t = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 19.6 * (from.y - h)))) / 9.8; h = ground(from.x + v.x * t, from.z + v.z * t); }
    S.sight.set(from.x + v.x * t, Math.max(0, h) + 0.4, from.z + v.z * t); S.fall = t;
    sight.visible = me.state === 'ship' && me.seat === 3 && !S.landed;
    sight.position.copy(S.sight); sight.rotation.y = Math.atan2(v.x, v.z);
    sight.scale.setScalar(1 + from.distanceTo(S.sight) / 400);
  }

  // ---------- every frame ----------
  function tick(dt, pc) {
    napalm.update(dt, cam.position); pieces(dt);
    if (S.wait > 0) { sight.visible = false; if ((S.wait -= dt) <= 0) park(); else wreckage(dt); return; }
    const down = S.hp <= 0;
    let holder = null; // the tower: hold the desk for 8 s, and everyone hears the alarm
    if (!down && S.landed && !S.crew.some(Boolean)) for (const a of agents) if (a.using && a.state === 'ground' && a.team !== S.team && Math.hypot(a.s.pos.x - F.desk.x, a.s.pos.z - F.desk.z) < 1.8 && Math.abs(a.s.pos.y - F.desk.y) < 1.2) { holder = a; break; }
    if (holder) {
      if (S.taking !== holder) { S.taking = holder; S.takeT = 0; }
      S.alarm = 1;
      if ((S.takeT += dt) >= 8) {
        Object.assign(S, { team: holder.team, taking: null, takeT: 0 });
        ui.banner(holder.team === me.team ? 'The gunship is yours: get in on the airfield' : 'Enemies took the tower: the gunship will fly', 4);
      }
    } else { S.taking = null; S.takeT = 0; }
    S.alarm = Math.max(0, S.alarm - dt);
    fx.loop('alarm', S.alarm > 0 ? 0.25 : 0);
    for (let k = 0; k < S.cool.length; k++) S.cool[k] -= dt;
    S.fixCool -= dt;
    if (S.fix > 0 && !down) { S.fix -= dt; S.hp = Math.min(HP, S.hp + 60 * dt); }

    const P = S.crew[0]?.bot ? null : S.crew[0], c = P ? (P === me ? pc : P.c) : null, air = !S.landed;
    let raise = 0;
    if (down && air) falling(dt);
    else {
      let i;
      if (down) i = { power: 0, park: true };
      else if (c) {
        i = { turn: c.ax ?? 0, thr: c.az ?? 0, up: !!c.up, down: !!c.down, power: 1 };
        S.ap = null;
      } else if (air) {
        S.ap ??= engage(S, env);
        i = autopilot(S, S.ap, env);
        if (S.fuel <= 0) i.up = false;
      } else { S.thr = 0; i = { power: 0, park: true }; }
      if (air && !down) { // the edge of the map turns it back, and damage pulls it about
        const lim = HALF - 220;
        if (Math.abs(S.pos.x) > lim || Math.abs(S.pos.z) > lim) { const e = wrap(S.yaw - Math.atan2(-S.pos.x, -S.pos.z)); if (Math.abs(e) > 0.7) i.turn = clamp(e * 2, -1, 1); }
        const hurtStage = stage(S.hp, HP);
        if (hurtStage) i.power *= hurtStage > 1 ? 0.68 : 0.86;
        if (hurtStage > 1) i.turn = (i.turn ?? 0) - 0.16 - 0.06 * Math.sin(G.t * 2.3);
      }
      const was = S.fuel, out = step(S, dt, i, env);
      S.pos.x = clamp(S.pos.x, -HALF + 40, HALF - 40); S.pos.z = clamp(S.pos.z, -HALF + 40, HALF - 40);
      if (aboard()) {
        if (was > 0 && S.fuel <= 0) ui.banner('Out of fuel: glide her down', 4);
        else if (was > FUEL * 0.2 && S.fuel <= FUEL * 0.2) ui.toast('Fuel low: 20%');
      }
      if (out?.crash) { if (aboard()) ui.shake(3); wreck(S.by); return; }
      if (out && air) { // touchdown
        if (aboard()) { ui.shake(Math.min(2, 0.2 + out.sink * 0.25)); ui.toast(out.hurt > 0 ? 'Hard landing' : 'Smooth landing'); }
        fx.play('land', S.pos, 1, { far: 80 }); for (const x of [2, -2]) fx.smoke(at([x, -2.4, 0], _b), 0xb8b2a6, 1.2);
      }
      if (out?.hurt > 0) damage(out.hurt, null);
      if (S.landed && i.up && S.speed > VR - 6) raise = 0.09;
      else if (!S.landed) raise = clamp((46 - S.speed) * 0.006, 0, 0.11);
    }
    if (S.wait > 0) return;
    pose(raise);
    const running = !down && S.fuel > 0 && (P || !S.landed);
    props(running ? dt * (14 + 34 * S.thr) : 0);
    ail(S, HP, at(ENGINE, _b), dt, 2.6);
    const st = stage(S.hp, HP);
    if (st > 1 && S.pos.distanceTo(cam.position) < 700 && (S.trail = (S.trail ?? 0) - dt) <= 0) {
      S.trail = down ? 0.035 : 0.11;
      if (!S.broke) fx.engineSmoke(at([-6.5, 1.9, 1], _b), 2, down ? 4 : 2);
      if (down) { fx.engineSmoke(at([CUT * (S.broke || 1), 2.4, 1], _b), 3, 3); fx.engineSmoke(at([1, 1, -5], _b), 2, 4); }
    }
    if (down) { G.burning.push({ x: S.pos.x, y: ground(S.pos.x, S.pos.z), z: S.pos.z, r: 15 }); if (S.landed && (S.burn -= dt) <= 0) wreck(S.by); }
    bots(dt);
    aimBombs();
    S.info = aboard() ? cues(S, env, F) : null;
    // dry on the ground and empty: it is towed away, and another comes
    S.dry = S.landed && S.fuel <= 0 && S.speed < 1 && !S.crew.some(Boolean) ? (S.dry ?? 0) + dt : 0;
    if (S.dry > 20) { S.mesh.visible = false; S.wait = 180; S.team = -1; }
  }
  function dispose() {
    napalm.dispose();
    for (const d of debris) scene.remove(d.m);
    bitGeo.dispose(); scene.remove(wing.group, sight);
  }
  park();
  return { ship: S, tick, crewTick, board, leave, damage, hullHit, ignite, dispose, napalm, wreck };
}
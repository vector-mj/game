// What goes on behind the menu: one scene for each mode. lobby.js builds the chosen one and drops the last.
// A scene is { night, tick(dt), dispose() }. tick moves the people and says where the camera wants to be.
import * as THREE from '../../vendor/three.js';
import { Soldier, LOOKS, SKINS } from './soldier.js';
import { GUNS, B, geometry } from './guns.js';
import { KINDS, shapes } from './zombies.js';

const V = THREE.Vector3, rnd = Math.random;
const PAINT = [new THREE.MeshLambertMaterial({ vertexColors: true }), new THREE.MeshLambertMaterial({ vertexColors: true })];

// metres behind the leader, to the side, where each one watches, gun, camouflage
const SQUAD = [[0, 0.3, 0, 'rifle', 'wood'], [2.3, -1.6, -0.85, 'lmg', 'sand'], [2.9, 1.6, 0.9, 'dmr', 'wood'], [5.2, -0.2, 1.1, 'smg', 'urban']];
const PATROL = { solo: [1, 4.4, 0.4], duo: [2, 5.8, 1.3], squad: [4, 7.2, 2.4] }; // how many, camera distance, how far behind the leader it looks
const PACE = 1.25;

// a flat bit of open ground near a town, for the scenes that stand still
export function findClearing(world, R = 8) {
  const p = new V();
  const fits = (cx, cz) => {
    const h0 = world.height(cx, cz);
    if (h0 < 1.5) return false;
    for (let r = 0; r <= R; r += 1.6) for (let a = 0; a < 6.28; a += 1.6 / Math.max(1.6, r)) {
      const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r, h = world.height(x, z);
      if (Math.abs(h - h0) > 0.3 + r * 0.06) return false;
      const y = world.floor(x, z, h + 1.2);
      p.set(x, y, z); world.push(p, 0.8, 1.8);
      if (y - h > 0.3 || Math.abs(p.x - x) + Math.abs(p.z - z) > 0.01) return false;
    }
    return true;
  };
  for (const r of [R, R * 0.75, 4]) { R = r; for (const t of world.towns) for (let d = 10; d <= 120; d += 10) for (let a = 0; a < 6.28; a += 0.4) {
    const x = t.x + Math.sin(a) * d, z = t.z + Math.cos(a) * d;
    if (fits(x, z)) return { x, z };
  } }
  return { x: world.spawn.x, z: world.spawn.z };
}

export function makeStages({ world, scene, fx, loop }) {
  const ground = (x, z) => world.floor(x, z, world.height(x, z) + 1.2);
  let site = null;

  // the people and things of one scene, so all of them can be taken away together
  function kit() {
    const men = [], things = [];
    const man = (look, skin, gun) => {
      const s = new Soldier({ ...LOOKS[look], skin: SKINS[skin % SKINS.length] });
      s.setGun(gun); men.push(s); scene.add(s.obj);
      return s;
    };
    const add = o => { things.push(o); scene.add(o); return o; };
    const dispose = () => {
      for (const s of men) { // body and gun shapes are shared with the match; a gun's red dot is its own
        scene.remove(s.obj); s.mesh.skeleton.dispose(); s.skeleton?.dispose();
        s.obj.traverse(m => m.geometry?.type === 'CircleGeometry' && m.geometry.dispose());
      }
      for (const o of things) { scene.remove(o); o.traverse(m => { m.geometry?.dispose(); if (m.isInstancedMesh) m.dispose(); if (m.userData.own) m.material.dispose(); }); }
    };
    return { man, add, dispose };
  }

  // a standing scene: x is left, z is ahead, both from the middle of the clearing
  function place(K, turn = 0) {
    site ??= findClearing(world);
    const c = Math.cos(turn), s = Math.sin(turn), y0 = ground(site.x, site.z);
    const at = (x, z, out = new V()) => { const wx = site.x + x * c + z * s, wz = site.z - x * s + z * c; return out.set(wx, ground(wx, wz), wz); };
    const stand = (m, x, z, tx, tz) => { at(x, z, m.pos); m.placed = false; const p = at(tx, tz); m.aimYaw = Math.atan2(p.x - m.pos.x, p.z - m.pos.z); return m; };
    const props = (parts, x, z, yaw = 0) => { // [shape, place, paint], joined into one mesh
      const mesh = new THREE.Mesh(geometry(parts), PAINT);
      at(x, z, mesh.position); mesh.rotation.y = turn + yaw; mesh.castShadow = mesh.receiveShadow = true;
      return K.add(mesh);
    };
    const cam = { focus: at(0, 0).setY(y0 + 1), from: turn, far: 8, up: 0.4, sway: 0.12 };
    return { at, stand, props, cam, turn };
  }

  const bag = new THREE.CapsuleGeometry(0.14, 0.34, 2, 8).rotateZ(Math.PI / 2).scale(1, 0.62, 1);
  const wall = n => Array.from({ length: n * 2 - 1 }, (_, i) => { // sandbags: n below, one fewer on top
    const top = i >= n, k = top ? i - n + 0.5 : i;
    return [bag, [(k - (n - 1) / 2) * 0.6, top ? 0.25 : 0.08, (rnd() - 0.5) * 0.04], i % 2 ? 0xa89468 : 0x968259];
  });
  const crate = (x, y, z, s = 0.6) => [B(s, s, s, x, y + s / 2, z, 0x8a6a40), B(s + 0.02, 0.07, s + 0.02, x, y + s - 0.035, z, 0x5e4526), B(s + 0.02, 0.07, s + 0.02, x, y + 0.035, z, 0x5e4526)];
  const drum = (x, y, z, c = 0x6e3b2a) => [[new THREE.CylinderGeometry(0.29, 0.29, 0.86, 14), [x, y + 0.43, z], c], ...[0.2, 0.66].map(h => [new THREE.CylinderGeometry(0.305, 0.305, 0.04, 14), [x, y + h, z], 0x3b3b38])];

  // a shot: the kick, the flash and the streak; no sound behind a menu
  const aim = (s, p) => { s.aimYaw = Math.atan2(p.x - s.pos.x, p.z - s.pos.z); s.aimPitch = Math.atan2(p.y - s.pos.y - 1.2, Math.hypot(p.x - s.pos.x, p.z - s.pos.z)); };
  const shoot = (s, to) => { s.fire(0.012); fx.flash(s.muzzle, s.gq, false); fx.tracer(s.muzzle, to); fx.gunSmoke(s.muzzle, s.gq); };

  // ---------- solo, duo, squad: a walk round a loop, with a stop now and then to check around ----------
  function patrol(mode) {
    const K = kit(), [n, far, behind] = PATROL[mode] ?? PATROL.squad;
    let at = 0, speed = PACE, halt = false, left = 8, t = 0;
    const spot = (s, side, out) => { // s metres along the walk, side metres to the left
      const a = s / loop.r, r = loop.r - side;
      return out.set(loop.x + Math.sin(a) * r, 0, loop.z + Math.cos(a) * r);
    };
    const heading = s => s / loop.r + Math.PI / 2;
    const squad = SQUAD.slice(0, n).map(([back, side, watch, gun, look], i) => {
      const s = K.man(look, i, gun);
      s.setSuit?.([null, null, 'ghillie', 'veil'][i]); // the marksman and the last man
      if (i) s.setMask?.('ghost'); // all but the leader wear dark masks
      spot(-back, side, s.pos).y = ground(s.pos.x, s.pos.z); s.placed = false;
      return { s, back, side: n > 1 ? side : 0, watch, look: watch, want: watch, pitch: 0, tilt: 0, next: i, ads: 0, kneel: false };
    });
    const cam = { focus: new V(), from: 0, far, up: 0.3, sway: 0 };
    return {
      tick(dt) {
        t += dt;
        if ((left -= dt) <= 0) {
          halt = !halt; left = halt ? 4 + rnd() * 3 : 8 + rnd() * 6;
          squad.forEach((m, i) => { m.kneel = halt && (i === 1 || (i > 1 && rnd() < 0.4)); m.next = rnd() * 0.8; });
        }
        speed += ((halt ? 0 : PACE) - speed) * Math.min(1, dt * 2.5);
        at += speed * dt;
        for (const [i, m] of squad.entries()) {
          const { s } = m, a = at - m.back, x = s.pos.x, z = s.pos.z;
          if ((m.next -= dt) <= 0) { // a new place to look, inside this one's share of the circle
            m.next = 1.2 + rnd() * 2.2;
            m.want = (i === 3 && halt ? 2.6 : m.watch) + (rnd() - 0.5) * (halt ? 1.1 : 0.7);
            m.tilt = rnd() < 0.2 ? 0.22 : (rnd() - 0.5) * 0.1; // now and then up at the roofs
            m.sights = rnd() < (halt ? 0.5 : 0.2);
          }
          const e = Math.min(1, dt * 3);
          m.look += (m.want - m.look) * e; m.pitch += (m.tilt - m.pitch) * e; m.ads += ((m.sights ? 1 : 0) - m.ads) * Math.min(1, dt * 5);
          spot(a, m.side, s.pos);
          s.pos.y = ground(s.pos.x, s.pos.z);
          if (s.placed) s.vel.set((s.pos.x - x) / dt, 0, (s.pos.z - z) / dt); // the feet go by how far the body really went
          s.aimYaw = heading(a) + m.look; s.aimPitch = m.pitch; s.ads = m.ads;
          s.crouch += ((m.kneel ? 1 : 0.18) - s.crouch) * Math.min(1, dt * 4);
          s.update(dt, world);
        }
        // the camera backs away ahead of them, swinging slowly from one front corner to the other
        const c = at - behind;
        spot(c, 0, cam.focus); cam.focus.y = world.height(cam.focus.x, cam.focus.z) + 1.15;
        cam.from = heading(c) + 0.62 * Math.sin(t * 0.09); cam.far = far + Math.sin(t * 0.13) * 0.6; cam.up = 0.2 + 0.25 * Math.sin(t * 0.07);
        return cam;
      },
      dispose: K.dispose,
    };
  }

  // ---------- war: blue on one side, red on the other, sandbags and fire between ----------
  function war() {
    const K = kit(), P = place(K);
    const men = [];
    for (const side of [-1, 1]) {
      const look = side < 0 ? 'blue' : 'red';
      // x out from the middle, z, gun, crouch, prone
      [[3.3, -1.2, 'rifle', 0.8, 0], [3.4, 1.3, 'lmg', 0, 1], [4.6, 0.1, 'smg', 0.1, 0], [4.7, -2.7, 'dmr', 1, 0]].forEach(([x, z, gun, crouch, prone], i) => {
        const s = K.man(look, i + (side > 0 ? 2 : 0), gun);
        P.stand(s, x * side, z, -x * side, z); s.crouch = crouch; s.prone = prone; s.ads = 1;
        men.push({ s, side, wait: rnd() * 2, burst: 0, home: z, to: new V() });
      });
      for (const z of [-1.2, 1.3]) P.props(wall(3), 2.4 * side, z, Math.PI / 2);
      P.props([...crate(0, 0, 0), ...crate(0.1, 0.6, 0, 0.45), ...drum(-0.9, 0, 0.1)], 5.4 * side, 2.2, side * 0.3);
    }
    P.props([...drum(0, 0, 0, 0x3f4636), ...crate(0.8, 0, 0.4, 0.5)], 0, -3.6);
    for (const [x, z] of [[1.9, -2.9], [-1.8, 2.8]]) P.props(wall(2), x, z, 0.4);
    Object.assign(P.cam, { far: 9.6, up: 1.7, sway: 0.14 }); P.cam.focus.y -= 0.3;
    return {
      tick(dt) {
        for (const m of men) {
          if ((m.wait -= dt) <= 0) {
            if (!m.burst) { // a new mark over there
              m.burst = GUNS[m.s.gun.kind].auto ? 3 + Math.floor(rnd() * 4) : 1;
              P.at(-m.side * 3.6, m.home + (rnd() - 0.5) * 3, m.to).y += 0.6 + rnd() * 0.8; aim(m.s, m.to);
              m.wait = 0.35;
            } else { shoot(m.s, m.to); m.wait = --m.burst ? Math.max(0.1, GUNS[m.s.gun.kind].rate) : 0.8 + rnd() * 2; }
          }
          m.s.update(dt, world);
        }
        return P.cam;
      },
      dispose: K.dispose,
    };
  }

  // ---------- sniper: flat on the ground in a suit, a spotter beside, one slow shot ----------
  function sniper() {
    const K = kit(), P = place(K), far = P.at(0.4, 40);
    far.y += 0.6;
    const s = K.man('wood', 1, 'sniper');
    s.setSuit?.('ghillie'); P.stand(s, 0, 0, 0.3, 40); s.prone = 1; s.ads = 1;
    const spotter = K.man('wood', 3, 'dmr');
    spotter.setSuit?.('veil'); spotter.setMask?.('shade'); P.stand(spotter, -1.1, -2.2, 2, 40); spotter.crouch = 1; spotter.ads = 0.6;
    P.props([...wall(3)], 0.1, 1.45, 0);
    P.props([B(0.42, 0.2, 0.3, 0, 0.1, 0, 0x55603f), B(0.3, 0.03, 0.2, 0, 0.215, 0, 0x3c432c)], 0.9, -0.2, 0.3); // a pack
    P.props([...crate(0, 0, 0, 0.55), ...crate(0.62, 0, 0.1, 0.42)], -2.6, 0.6, 0.5);
    for (let i = 0; i < 22; i++) { // tufts to lie among
      const x = (rnd() - 0.5) * 9, z = 0.6 + rnd() * 3.5;
      if (Math.abs(x) < 0.8 && z < 2) continue;
      P.props([0, 1, 2, 3].map(k => [new THREE.ConeGeometry(0.012, 0.1 + rnd() * 0.14, 3), [(rnd() - 0.5) * 0.2, 0.1, (rnd() - 0.5) * 0.2], k % 2 ? 0x5f6a34 : 0x6f7038]), x, z);
    }
    Object.assign(P.cam, { from: P.turn + 1.0, far: 5, up: 0.9, sway: 0.16 }); P.at(-0.5, -0.4, P.cam.focus).y += 0.4;
    let wait = 2.5, look = 0;
    return {
      tick(dt) {
        aim(s, far);
        if ((wait -= dt) <= 0) { wait = 4 + rnd() * 4; shoot(s, far); }
        look += dt;
        spotter.aimYaw = s.aimYaw - 0.15 + Math.sin(look * 0.4) * 0.2;
        s.update(dt, world); spotter.update(dt, world);
        return P.cam;
      },
      dispose: K.dispose,
    };
  }

  // ---------- pans: two set about each other, two throw ----------
  function pan() {
    const K = kit(), P = place(K);
    const man = (look, i, w, x, z, tx, tz) => { const s = K.man(look, i, w); P.stand(s, x, z, tx, tz); return s; };
    const a = man('wood', 0, 'pan', 0.75, 0, -1, 0), b = man('sand', 2, 'pan', -0.75, 0.15, 1, 0);
    const c = man('urban', 4, 'rock', 2.6, -1.8, -2.6, -1), d = man('night', 1, 'brick', -2.5, -1.6, 2.5, -1);
    a.crouch = 0.3; b.crouch = 0.45; b.setMask?.('bone'); c.setMask?.('ghost');
    P.props([...drum(0, 0, 0), ...drum(0.65, 0, -0.2, 0x3f4636), ...crate(-0.9, 0, 0, 0.6)], 0.3, -3.2, 0.2);
    P.props([...crate(0, 0, 0, 0.7), ...crate(0, 0.7, 0, 0.5)], -3.8, -0.4, 0.5);
    for (const [x, z] of [[1.6, 1.1], [-1.9, 0.9], [0.2, -1.4], [2.9, 0.4]]) P.props([B(0.11, 0.075, 0.23, 0, 0.04, 0, 0x9c4a32), B(0.11, 0.075, 0.23, 0.17, 0.04, 0.03, 0x8a3f2b)], x, z, x * 2);
    Object.assign(P.cam, { from: P.turn, far: 6.4, up: 0.45, sway: 0.3 });
    const blow = (s, style, dur) => ({ s, wait: rnd(), make: () => ({ kind: 'swing', t: 0, dur, w: s.gun.kind, style }) });
    const toss = (s, nk) => ({ s, wait: 1 + rnd() * 2, make: () => ({ kind: 'throw', t: 0, dur: 0.8, nk }) });
    const who = [blow(a, 'slash', 0.75), blow(b, 'chop', 0.7), toss(c, 'rock'), toss(d, 'brick')];
    who[1].wait = 0.8;
    const hit = new V();
    return {
      tick(dt) {
        for (const m of who) {
          const { s } = m, act = s.act;
          if (act) {
            act.t += dt / act.dur;
            if (act.kind === 'swing' && !act.out && act.t >= 0.55) { // the other one feels it
              act.out = true;
              const o = s === a ? b : s === b ? a : null;
              if (o) o.hit(hit.subVectors(o.pos, s.pos).normalize(), rnd() < 0.3);
            }
            if (act.t >= 1) { s.act = null; m.wait = act.kind === 'throw' ? 1.5 + rnd() * 2 : 0.35 + rnd() * 0.8; }
          } else if ((m.wait -= dt) <= 0) s.act = m.make();
          s.update(dt, world);
        }
        return P.cam;
      },
      dispose: K.dispose,
    };
  }

  // ---------- zombies: night, a squad back to back round a fire, and what comes out of the dark ----------
  function zombie() {
    const K = kit(), P = place(K);
    const squad = ['rifle', 'shotgun', 'smg', 'lmg'].map((gun, i) => {
      const a = i * Math.PI / 2 + Math.PI / 4, s = K.man('urban', i, gun);
      P.stand(s, Math.sin(a) * 1.35, Math.cos(a) * 1.35, Math.sin(a) * 9, Math.cos(a) * 9);
      s.ads = 1; s.crouch = i % 2 ? 0.75 : 0.15; if (i) s.setMask?.('ghost');
      return { s, a, wait: 0.5 + rnd() * 2, burst: 0, z: null, to: new V() };
    });

    // the dead: the shapes the match draws, a few of them posed here
    const S = shapes(false), ROOM = 16;
    const skin = new THREE.MeshLambertMaterial({ vertexColors: true }), glow = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false });
    const many = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.userData.own = true; o.setColorAt(0, new THREE.Color()); return K.add(o); };
    const body = many(S.body, skin, ROOM), arms = many(S.arm, skin, ROOM * 2), legs = many(S.leg, skin, ROOM * 2), eyes = many(S.eyes, glow, ROOM);
    S.beams.dispose();
    const born = (z, near) => {
      z.a = rnd() * 6.28; z.r = near ? 3.6 + rnd() * 5 : 8 + rnd() * 3; z.dead = 0; z.kind = KINDS[z.i === 9 ? 'brute' : z.i % 3 === 2 ? 'runner' : 'walker']; z.phase = rnd() * 6;
    };
    const horde = Array.from({ length: ROOM }, (_, i) => { const z = { i, p: new V() }; born(z, true); z.a = (i + rnd() * 0.6) / ROOM * 6.28; return z; });

    // the fire: logs, flames that never rest and a glow on the ground, none of which needs a lamp
    P.props([0, 1, 2].map(k => [new THREE.CylinderGeometry(0.06, 0.07, 0.8, 7).rotateZ(Math.PI / 2).rotateY(k * 2.1), [0, 0.07 + k * 0.025, 0], 0x3a2718]), 0, 0);
    for (let i = 0; i < 9; i++) P.props([[new THREE.DodecahedronGeometry(0.11), [0, 0.06, 0], 0x55524c]], Math.sin(i * 0.7) * 0.48, Math.cos(i * 0.7) * 0.48);
    const lit = (geo, color, opacity) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
      m.userData.own = true; P.at(0, 0, m.position); return K.add(m);
    };
    const flames = [[0.2, 0.62, 0xff5a10], [0.13, 0.5, 0xff9420], [0.07, 0.34, 0xffd060]].map(([r, h, c]) => lit(new THREE.ConeGeometry(r, h, 7).translate(0, h / 2 + 0.05, 0), c, 0.55));
    const halo = [1.1, 2.3].map((r, i) => lit(new THREE.CircleGeometry(r, 28).rotateX(-Math.PI / 2).translate(0, 0.04 + i * 0.01, 0), 0xff7a20, 0.07));
    for (const x of [-1, 1]) P.props([...crate(0, 0, 0, 0.55), ...drum(0.75 * x, 0, 0.3, 0x3f4636)], x * 0.4, x * 4.6, x);
    Object.assign(P.cam, { far: 8.4, up: 3.6, sway: 0.5 }); P.cam.focus.y -= 0.35;

    const M = new THREE.Matrix4(), root = new THREE.Matrix4(), turn = new THREE.Quaternion(), lean = new THREE.Quaternion(), size = new V(), col = new THREE.Color();
    const UP = new V(0, 1, 0), X = new V(1, 0, 0), NONE = new THREE.Matrix4().makeScale(0, 0, 0);
    let t = 0;
    const walk = dt => horde.forEach((z, n) => {
      const k = z.kind, v = z.dead ? 0 : k.speed * 0.28;
      if (z.dead) { if ((z.dead += dt) > 3.5) born(z); }
      else if ((z.r -= v * dt) < 2.7) z.r = 2.7;
      z.phase += v * dt * 2.6 / k.size;
      P.at(Math.sin(z.a) * z.r, Math.cos(z.a) * z.r, z.p);
      const fall = Math.min(1, z.dead * 2.2), c = P.cam.focus;
      turn.setFromAxisAngle(UP, Math.atan2(c.x - z.p.x, c.z - z.p.z)).multiply(lean.setFromAxisAngle(X, z.dead ? -fall * fall * 1.5 : 0.08 * Math.sin(z.phase)));
      root.compose(z.p.setY(z.p.y - Math.max(0, z.dead - 2.5) * 0.4 * k.size + fall * 0.12 * k.size), turn, size.set(k.size * k.wide, k.size, k.size * k.wide));
      body.setMatrixAt(n, root); eyes.setMatrixAt(n, z.dead ? NONE : root);
      const swing = z.dead ? 0 : Math.sin(z.phase) * 0.35;
      for (let j = 0; j < 2; j++) {
        const side = j ? -1 : 1;
        M.makeRotationX(z.dead ? -0.4 : -1.35 + side * swing * 0.25).setPosition(side * 0.29, 1.42, 0.08); arms.setMatrixAt(n * 2 + j, M.premultiply(root));
        M.makeRotationX(side * swing).setPosition(side * 0.12, 0.9, -0.02); legs.setMatrixAt(n * 2 + j, M.premultiply(root));
      }
      col.setHex(k.skin); body.setColorAt(n, col); for (let j = 0; j < 2; j++) { arms.setColorAt(n * 2 + j, col); legs.setColorAt(n * 2 + j, col); }
      eyes.setColorAt(n, col.setHex(k.eye));
    });
    return {
      night: true,
      tick(dt) {
        t += dt;
        walk(dt);
        for (const m of [body, arms, legs, eyes]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
        for (const m of squad) {
          if ((m.wait -= dt) <= 0) {
            if (!m.burst) { // the nearest one in front of this one
              let best = null;
              for (const z of horde) if (!z.dead && Math.cos(z.a - m.a) > 0.6 && (!best || z.r < best.r)) best = z;
              m.z = best; m.burst = best ? m.s.gun.kind === 'shotgun' ? 1 : 3 + Math.floor(rnd() * 3) : 0;
              m.wait = 0.3;
            } else {
              shoot(m.s, m.to.copy(m.z.p).setY(m.z.p.y + 1.2 * m.z.kind.size));
              m.wait = 0.12;
              if (!--m.burst) { if (!m.z.dead) m.z.dead = 0.01; m.wait = 0.7 + rnd() * 1.8; }
            }
          }
          if (m.z && !m.z.dead) aim(m.s, m.to.copy(m.z.p).setY(m.z.p.y + 1.2 * m.z.kind.size));
          m.s.update(dt, world);
        }
        flames.forEach((f, i) => { f.scale.set(1, 0.85 + 0.2 * Math.sin(t * (9 + i * 4)) + 0.12 * rnd(), 1); f.rotation.y = t * (2 + i); });
        halo.forEach(h => h.material.opacity = 0.06 + 0.02 * Math.sin(t * 11) + 0.012 * rnd());
        return P.cam;
      },
      dispose: K.dispose,
    };
  }

  const MADE = { war, sniper, pan, zombie };
  return mode => MADE[mode]?.() ?? patrol(mode);
}

// Gear you use or put down. Bots never carry any of it: they only react to it.
import * as THREE from '../../vendor/three.js';
import { makeObject } from './objects.js';
import { cap, damaged, mend } from './protect.js';

export const GEAR = { // time: seconds your hands are busy; loot: how often it is found
  repair: { name: 'Repair kit', price: 900, max: 2, time: 3, loot: 3, col: 0x3f6d8f },
  mine: { name: 'Claymore', price: 700, max: 2, time: 1.2, loot: 3, col: 0x56603a, down: true },
  beacon: { name: 'Respawn beacon', price: 4000, max: 1, time: 2.5, loot: 1, col: 0xc9a24a, down: true, uses: 2 },
  ammobox: { name: 'Ammo box', price: 800, max: 1, time: 1, loot: 2, col: 0x6a5a30, down: true, uses: 480 },
};
export const noGear = () => Object.fromEntries(Object.keys(GEAR).map(k => [k, 0]));
const KINDS = Object.keys(GEAR), LOOTS = KINDS.flatMap(k => Array(GEAR[k].loot).fill(k));
export const lootGear = () => LOOTS[Math.floor(Math.random() * LOOTS.length)];
export const nextGear = a => { const i = KINDS.indexOf(a.kitPick); for (let j = 1; j <= KINDS.length; j++) { const k = KINDS[(i + j) % KINDS.length]; if (a.kit[k] > 0) return k; } return a.kitPick; };

export function makeGear({ G, M, MAX, me, ui, fx, world, scene, agents, explode }) {
  const placed = G.placed = [], V = THREE.Vector3;
  const ahead = o => ({ x: Math.sin(o.yaw), z: Math.cos(o.yaw) });
  const seesTo = (o, p, h) => { const from = new V(o.pos.x, o.pos.y + 0.3, o.pos.z), d = new V(p.x, p.y + h, p.z).sub(from), len = d.length(); return len < 0.5 || world.ray(from, d.divideScalar(len), len).t > len - 0.4; };
  function remove(o) { scene.remove(o.mesh); const k = placed.indexOf(o); if (k >= 0) placed.splice(k, 1); }
  function put(a, k) { // on the floor just ahead, facing the way you face
    const p = a.s.pos, at = new V(p.x + Math.sin(a.yaw) * 1.2, p.y, p.z + Math.cos(a.yaw) * 1.2);
    world.push(at, 0.2, 0.5);
    at.y = world.floor(at.x, at.z, p.y + 0.5);
    if (a.state !== 'ground' || a.swim || at.y < -0.5) return false;
    const mine = placed.filter(o => o.kind === k && (o.by === a || (k === 'beacon' && (M.br || M.zombie) && o.by.team === a.team))); // one beacon to a squad
    if (mine.length >= GEAR[k].max) remove(mine[0]); // the oldest one goes
    const mesh = makeObject(k);
    mesh.position.copy(at); mesh.rotation.y = a.yaw; scene.add(mesh);
    placed.push({ kind: k, by: a, pos: mesh.position, yaw: a.yaw, mesh, t: 0, seen: new Map(), uses: GEAR[k].uses, hit: 0 });
    fx.play('pickup', at, 0.6, { far: 6 });
    return true;
  }
  function tick(dt) {
    for (let i = placed.length - 1; i >= 0; i--) {
      const o = placed[i];
      if (!o) continue;
      o.t += dt;
      if (o.kind === 'ammobox') for (const v of agents) { // your side fills up beside it, a handful a second
        if (v.state !== 'ground' || v.team !== o.by.team || G.t - (v.fedAt ?? -9) < 1 || v.s.pos.distanceToSquared(o.pos) > 5) continue;
        const n = Math.min(60, o.uses, cap(v, 'ammo') - v.ammo), rocket = v.guns.includes('launcher') && v.rockets < MAX.rockets && o.uses - n >= 60;
        if (n <= 0 && !rocket) continue;
        v.fedAt = G.t; v.ammo += n; o.uses -= n; if (rocket) { v.rockets++; o.uses -= 60; }
        if (v === me) fx.play('pickup', null, 0.45);
        if (o.uses <= 0) { remove(o); break; }
      }
      if (!placed.includes(o)) continue;
      if (o.kind === 'beacon' || o.kind === 'ammobox') { // an enemy who stands by it breaks it
        o.hit = agents.some(v => v.state === 'ground' && v.team !== o.by.team && v.s.pos.distanceToSquared(o.pos) < 2.3) ? o.hit + dt : 0;
        if (o.hit > 1.5) { if (o.by.team === me.team) ui.toast(GEAR[o.kind].name + ' destroyed'); fx.play('clink', o.pos, 1, { far: 20 }); remove(o); continue; }
      }
      if (o.kind === 'mine' && o.t > 1.5) { // armed: the first enemy to walk in front of it sets it off
        const f = ahead(o);
        for (const v of [...agents, ...G.horde?.list ?? []]) {
          if ((v.state !== 'ground' && v.state !== 'down') || v.team === o.by.team || v.inJail) continue;
          const dx = v.s.pos.x - o.pos.x, dz = v.s.pos.z - o.pos.z, d = Math.hypot(dx, dz);
          if (d > 4 || Math.abs(v.s.pos.y - o.pos.y) > 1.5 || dx * f.x + dz * f.z < d * 0.5 || !seesTo(o, v.s.pos, 0.6)) continue;
          remove(o);
          explode(o.pos.clone().setY(o.pos.y + 0.4), { r: 7, dmg: 150, by: o.by, kind: 'Claymore', size: 0.7, face: new V(f.x, 0, f.z) });
          break;
        }
      }
    }
  }
  function blast(at, r) { for (const o of placed.slice()) if (at.distanceTo(o.pos) < r * 0.6) remove(o); } // a blast breaks what is put down
  function avoid(a, move) { // a bot that has noticed an enemy claymore goes round its front
    for (const o of placed) {
      if (o.kind !== 'mine' || o.by.team === a.team) continue;
      const nx = a.s.pos.x - o.pos.x, nz = a.s.pos.z - o.pos.z, d = Math.hypot(nx, nz) || 1;
      if (d > 10) continue;
      let seen = o.seen.get(a);
      if (seen === undefined) { // one look: the sharper the bot, the likelier it spots it
        if (-(nx * Math.sin(a.yaw) + nz * Math.cos(a.yaw)) < d * 0.3 || !seesTo(o, a.s.pos, 1.5)) continue;
        o.seen.set(a, seen = Math.random() < 0.2 + 0.6 * a.bot.skill);
      }
      const f = ahead(o), ux = nx / d, uz = nz / d;
      if (!seen || d > 6 || ux * f.x + uz * f.z < 0.3) continue;
      const side = -uz * f.x + ux * f.z > 0 ? -1 : 1; // round towards its back
      move.x = ux * 0.7 - uz * side; move.z = uz * 0.7 + ux * side;
    }
  }
  const beaconFor = a => placed.find(o => o.kind === 'beacon' && (M.br || M.zombie ? o.by.team === a.team : o.by === a) && (!G.zone || Math.hypot(o.pos.x - G.zone.x, o.pos.z - G.zone.z) < G.zone.r)); // no use outside the zone
  function used(o) { if (--o.uses <= 0) remove(o); }
  const dispose = () => { for (const o of placed.slice()) remove(o); };
  function start(a) { // hands busy; it happens when they are done
    const k = a.kitPick, s = a.s;
    if (k === 'repair' && !damaged(a)) { if (a === me) ui.toast('Your armor is whole'); return; }
    s.reload = null; s.act = { kind: k === 'repair' ? 'plate' : 'heal', gear: k, t: 0, dur: GEAR[k].time };
    if (a.near) fx.play(s.act.kind, s.pos, 0.6, { far: 6 });
  }
  function finish(a, k) {
    if (!(a.kit[k] > 0)) return;
    if (k === 'repair') mend(a);
    else if (!put(a, k)) { if (a === me) ui.toast('No room to place it here'); return; }
    a.kit[k]--;
    if (!a.kit[k]) a.kitPick = nextGear(a);
  }
  return { start, finish, tick, blast, avoid, beaconFor, used, dispose };
}

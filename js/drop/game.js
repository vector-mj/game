// The match: you and the bots, the plane and the drop, the zone, loot, guns and damage, the jail, and War.
import { HELMET, PLATE, gearName, lootLevel, fresh, better, cap, stow, protect, absorb, strip, canPlate, insert } from './protect.js';
import * as THREE from '../../vendor/three.js';
import { findLedge, ledgePos, clear, keepIn } from './moves.js';
import { WEAR, conceal } from './wear.js';
import { makeTransport } from './transport.js';
import { Soldier, PEEK, SPRINT_HEAD, GUNS, LOOKS, SKINS, makeGun, skipHidden, THROW } from './soldier.js';
import { piercing, recoilOf, PARTS, BURN, TWIN, pairs, fits, fitted, dress } from './guns.js';
import { HALF, STEP } from './world.js';
import { AIR, FLOAT, breathe, headUnder, rise } from './swim.js';
import { GEAR, noGear, lootGear, nextGear, makeGear } from './gear.js';
import { makeObject } from './objects.js';
import { makeShip, spinProps, SEATS, SEAT_AT, GUN_AT, HULL, BOMB, ENGINE } from './ship.js';
import { makeRide, reset as resetRide, point as ridePoint, place as placeRide, drive, fly, sail, stage, wear, burnOut, FUSE, BURNT } from './rides.js';
import { MODES, allowed, lootOf } from './modes.js';
import { mount, climb } from './ladders.js';
import { fuelTank } from './streets.js';
import { darkAt, GOGGLES, indoor } from './night.js';
import { THROWN, pickBlade, loadSounds } from './melee.js';
import { settle } from './hotbar.js';
import { makeHorde } from './zombies.js';
import { makeRescue } from './rescue.js';
import { makeMarks } from './marks.js';

const V = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), rnd = Math.random, pick = l => l[Math.floor(rnd() * l.length)];
export { MODES };
const CALLS = ['Fox', 'Raven', 'Bear', 'Wolf', 'Hawk', 'Viper', 'Moose', 'Otter', 'Lynx', 'Bison', 'Falcon', 'Badger', 'Rook', 'Ghost', 'Ash', 'Flint', 'Echo', 'Dusty', 'Tank', 'Sparrow', 'Pike', 'Jackal', 'Coyote', 'Heron', 'Gator', 'Mantis', 'Nomad', 'Ember', 'Frost', 'Moss'];
const CAMO = ['wood', 'sand', 'urban', 'night'], ALIVE = new Set(['ground', 'down', 'fall', 'chute', 'ship', 'ride']);
export const PLANE_Y = 420, WAR_KILLS = 100, WAR_TIME = 600, MAX = { plates: 5, meds: 3, ammo: 300, nades: 2, rockets: 4 };
export const NADE_FUSE = 4; // a grenade's time from the pin to the bang, in the hand or out of it
export const NADES = { frag: { name: 'Frag', fuse: NADE_FUSE, col: 0x4b5a30 }, smoke: { name: 'Smoke', fuse: NADE_FUSE, col: 0xc9c9c0 }, stun: { name: 'Stun', fuse: NADE_FUSE, col: 0x2f3338 }, flash: { name: 'Flash', fuse: NADE_FUSE, col: 0xd8d8d0 }, fire: { name: 'Incendiary', fuse: NADE_FUSE, col: 0x8a3a26 } };
export const nadeName = k => NADES[k].thrown ? NADES[k].name : NADES[k].name + ' grenade', nadeMax = k => NADES[k].max ?? MAX.nades;
Object.assign(NADES, THROWN);
// throwing: the hardest throw and gravity (m/s, m/s2); for each kind, how fast its weight lets it leave the hand and how soon it stops rolling
const TOP = 20.5, FALL = 9.81, HEFT = { frag: [1, 2.6], smoke: [0.92, 3], stun: [0.97, 2.8], flash: [1, 2.8], fire: [0.88, 4], rock: [1.02, 3], brick: [0.82, 7], pan: [0.76, 7] };
const hardest = (a, nk) => TOP * HEFT[nk][0] * (a.prone ? 0.65 : lerp(1, 0.82, a.s.crouch));
const lowThrow = (a, aim) => !a.prone && (aim ? aim.y < -0.12 : a.bot.throwV < 11);
// the speed that lands a throw d metres off, thrown at this angle from h above the mark
const lob = (d, up, h) => Math.sqrt(FALL * d * d / (2 * Math.cos(up) ** 2 * Math.max(0.3, d * Math.tan(up) + h)));
const none = () => Object.fromEntries(Object.keys(NADES).map(k => [k, 0]));
// the zone's wall: blue, thickest near the sea, with slow bands of light drifting up
const zoneSkin = () => new THREE.ShaderMaterial({
  transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { t: { value: 0 } },
  vertexShader: 'varying vec3 w; void main() { vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: 'uniform float t; varying vec3 w; void main() { float low = exp(-max(w.y, 0.0) / 90.0), band = sin((w.x + w.z) * 0.11 + sin(w.y * 0.07 - t * 0.9) * 2.0) * sin(w.y * 0.16 - t * 1.6); gl_FragColor = vec4(mix(vec3(0.10, 0.30, 0.95), vec3(0.45, 0.75, 1.0), low * 0.6 + band * 0.2), 0.14 + 0.22 * low + 0.06 * band); }',
});
// the red smoke over a supply drop: a column into the sky, seen from far off
const PLUME = new THREE.CylinderGeometry(7, 1, 260, 20, 40, true).translate(0, 130, 0);
const plumeSkin = () => new THREE.ShaderMaterial({
  transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { t: { value: 0 }, fade: { value: 1 } },
  vertexShader: 'uniform float t; varying vec3 q; void main() { vec3 p = position; float h = p.y / 260.0; p.xz *= 1.0 + 0.22 * sin(p.y * 0.21 - t * 2.2) + 0.14 * sin(p.y * 0.57 - t * 3.7 + atan(p.z, p.x) * 3.0); p.x += h * h * 22.0; q = vec3(atan(position.z, position.x), position.y, h); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
  fragmentShader: 'uniform float t; uniform float fade; varying vec3 q; void main() { float puff = sin(q.y * 0.16 - t * 2.6 + sin(q.x * 3.0 + q.y * 0.05) * 2.0) * sin(q.x * 5.0 + q.y * 0.09 - t); gl_FragColor = vec4(mix(vec3(0.72, 0.07, 0.04), vec3(1.0, 0.36, 0.26), 0.5 + 0.5 * puff), (0.62 + 0.2 * puff) * (1.0 - smoothstep(0.55, 1.0, q.z)) * fade); }',
});
function nadeMesh(nk) {
  if (NADES[nk].mesh) return NADES[nk].mesh();
  const g = new THREE.Group(), m = makeObject(nk, false);
  m.position.y = -0.075; g.add(m); g.scale.setScalar(1.35);
  return g;
}
// zone stages: seconds before it moves, seconds to close, size of the next circle, damage each second outside
export const STAGES = [[300, 180, 0.55, 1], [210, 150, 0.65, 2], [180, 120, 0.65, 3], [150, 105, 0.55, 5], [120, 80, 0.45, 8], [90, 75, 0, 12]]; // about half an hour in all
// a long match: at first bots notice each other late and shoot each other badly, less so as it goes on (with you it is as ever)
const CALM = 0.15, CALM_ENDS = 2100; // their sight and aim on each other at first (a part of the full), and when it is full (s)
const PREF = { melee: 1.5, pistol: 14, smg: 15, shotgun: 7, rifle: 32, lmg: 32, dmr: 55, sniper: 80 }; // the range a bot likes, by kind of gun
export const WARES = [['plates', 'Armor plates ×3', 800], ['med', 'Med kit', 500], ['ammo', 'Ammo', 300], ['uav', 'UAV: enemies on your map for 40 s', 3000], ['rifle', 'Kestrel Rifle', 1200], ['sniper', 'Farsight Sniper', 1500], ['rock', 'Rocks ×5', 100], ['brick', 'Bricks ×3', 200], ['pan', 'Throwing pan', 400], ['shotgun', 'Mauler Pump shotgun', 700], ['carbine', 'Homestead Eight, an old clip rifle', 900], ['lmg', 'Anvil LMG', 1800], ['frag', 'Frag grenade', 400], ['fire', 'Incendiary grenade', 500], ['flash', 'Flashbang', 400], ['smoke', 'Smoke grenade', 250], ['stun', 'Stun grenade', 300], ['rejoin', 'Bring back a teammate', 4000], ['launcher', 'Launcher: locks on to vehicles', 2500], ['strike', 'Air strike: cluster bombs where you aim (B)', 3500]];
WARES.push(...Object.entries(GEAR).map(([k, g]) => [k, g.name, g.price]));
const IDLE = { lean: 0, melee: false, mx: 0, mz: 0, run: false, aim: false, jump: false, crouch: false, prone: false, fire: false, firePressed: false, reload: false, swap: false, slot: -1, plate: false, med: false, use: false, usePressed: false, gear: false, gearNext: false, nade: false, nadeNext: false, seat: false, flare: false, strike: false, ax: 0, az: 0, up: false, down: false };

export const SUPPLY = [['sniper', 'heavysniper', 'lmg', 'launcher'], ['dmr', 'heavyar', 'oldlmg']], ROCKET_DMG = { blast: 130, vehicle: 420 }; // what a supply drop may hold, and what a rocket does
export function makeGame({ world, scene, fx, cam, mode, Q, ui }) {
  const M = MODES[mode], squad = M.size > 1 && (M.br || !!M.zombie), start = M.start ?? 'pistol', loot = lootOf(M), LOOTS = loot.reduce((t, k) => t + GUNS[k].loot, 0), agents = [], items = [], UP = new V(0, 1, 0);
  const _o = new V(), _d = new V(), _w = new V(), _e = new V(), _f = new V(), _g = new V(), _h = new V(), _n = new V(), _c = new V(), _u = new V(), _r = new V(), _v = new V();
  const G = { mode, M, dark: 0, auto: true, agents, items, marks: [], nades: [], smokes: [], fires: [], bombs: [], later: [], burnT: 0, plane: null, zone: null, over: null, t: 0, score: [0, 0], uav: 0, jailOpen: M.br, duel: null, prompt: null, alive: 100, teamsLeft: 0, bases: null, front: null, judgeT: 0, promptT: 0 };
  const gunOf = a => a.guns[a.slot], rankOf = a => Math.max(...a.guns.filter(Boolean).map(g => GUNS[g].rank));
  const out = (o, a, far) => { const k = (a.s.peek || 0) * far; o.x -= Math.cos(a.yaw) * k; o.z += Math.sin(a.yaw) * k; return o; }; // moved to the side by a lean; a zombie has none
  const eyeOf = (a, o) => out(o.set(a.s.pos.x, a.s.pos.y + (a.swim ? 1.5 : a.state === 'down' ? 0.7 : a.state === 'fall' || a.state === 'chute' ? 1.4 : a.prone ? 0.45 : lerp(1.62, 1.05, a.s.crouch)), a.s.pos.z), a, PEEK.head);
  const chestOf = (a, o) => out(o.set(a.s.pos.x, a.s.pos.y + (a.swim ? 1.2 : a.state === 'down' ? 0.45 : a.state === 'fall' || a.state === 'chute' ? 1 : a.prone ? 0.3 : lerp(1.3, 0.82, a.s.crouch)), a.s.pos.z), a, PEEK.chest);
  const ground = (x, z) => Math.max(world.floor(x, z, world.height(x, z) + 1.5), -1.3);

  function makeAgent(i, team, look) {
    const s = new Soldier({ ...look, bare: true });
    s.lazy = true;
    s.obj.visible = false; scene.add(s.obj);
    const a = { i, team, s, name: pick(CALLS) + '_' + (10 + Math.floor(rnd() * 90)), state: 'plane', hp: 100, meds: 0, blade: null, gear: {}, vision: null, cash: 0, ammo: 60, rockets: 0, strikes: 0, nades: { ...none(), ...M.throws }, nk: M.throws ? 'rock' : 'frag', kit: noGear(), kitPick: 'repair', guns: [start, null], slot: 0, mag: { [start]: GUNS[start].mag },
      p: { vx: 0, vz: 0, vy: 0, grounded: false }, c: { ...IDLE }, crouch: false, air: AIR, choke: 0, yaw: rnd() * 6.28, pitch: 0, cool: 0, kills: 0, hurtT: 9, att: {}, parts: {}, jailed: false, inJail: false, timer: 0, downHp: 0, revive: 0, vis: false, near: false,
      bot: { skill: 0.3 + rnd() * 0.55, goal: new V(), dest: new V(), goalT: 0, ride: null, join: false, wait: 0, rev: 0, slowT: 0, stuckN: 0, target: null, vis: false, lost: 0, seenAt: new V(), track: 0, think: rnd() * 0.4, react: 0, ex: 0, ey: 0, jit: 0, burst: 0, rest: 0, strafe: 1, strafeT: 0, crouch: false,
        stuckT: 0, last: new V(), detour: 0, side: 1, drop: new V(), jumpAt: Infinity, follow: false, offset: new V((rnd() - 0.5) * 10, 0, (rnd() - 0.5) * 10), cover: null, want: null, revive: false, heard: false, chase: null, chaseT: 0, bad: new Set(), nadeT: 3 + rnd() * 5, stun: 0, throwPitch: 0.3 } };
    protect(a);
    s.setGun(start);
    s.onStep = (side, v) => { if (a.near) fx.play('step_' + surface(s.pos), s.pos, (a === G.me ? 0.3 : 0.55) * v * (a.prone ? 0.25 : a.crouch ? 0.4 : 1), { far: 7 }); };
    s.onStroke = (style, at) => { if (a.near) fx.stroke(style, at, s.pos.y, a === G.me); };
    s.onSound = name => { if (!a.near) return; fx.play(name, s.pos, 0.55, { far: 5 }); if (name === 'cylOpen' || name === 'breakOpen') for (let k = name === 'cylOpen' ? 6 : 2; k--;) fx.shell(s.port, s.gq, name === 'cylOpen' ? 'short' : 'hull'); };
    return a;
  }
  const teams = M.br ? 100 / M.size : M.zombie ? 1 : 2;
  for (let k = 0; k < teams; k++) {
    const look = M.br || M.zombie ? LOOKS[M.zombie ? 'urban' : CAMO[k % 4]] : LOOKS[k ? 'red' : 'blue'];
    for (let j = 0; j < M.size; j++) agents.push(makeAgent(agents.length, k, { ...look, skin: SKINS[(agents.length * 7) % SKINS.length], seed: agents.length }));
  }
  const me = G.me = agents[0];
  const masks = Object.keys(WEAR).filter(k => WEAR[k].slot === 'mask');
  for (const a of agents.slice(1)) { // some bots dress up; no suits in War, where the two sides must be told apart
    if (M.br && a.i % 9 === 4) a.s.setSuit(a.i % 2 ? 'ghillie' : 'veil');
    if (a.i % 7 === 3) a.s.setMask(masks[a.i % masks.length]);
  }
  const gear = makeGear({ G, M, MAX, me, ui, fx, world, scene, agents, explode });
  me.name = 'You'; me.bot = null;
  const rescue = makeRescue({ G, agents, me, ui });
  const upright = m => m.state === 'ground' || m.state === 'ride'; // one in a seat can still come for you
  for (const a of agents) a.s.mark.visible = a.team === me.team && a !== me;
  G.marking = makeMarks({ G, world, me, items, chestOf, nameOf: it => it.kind === 'crate' ? 'Box' : itemName(it.kind, valueOf(it)), ui });

  // ---------- where people are ----------
  function place(a, x, z, y = ground(x, z)) { a.s.pos.set(x, y, z); a.s.placed = false; Object.assign(a.p, { vx: 0, vz: 0, vy: 0, grounded: true }); }
  function reset(a) { if (a.stripped) { a.s.setSuit(null); a.s.setMask(null); a.stripped = false; } a.s.climb = false; Object.assign(a, { climb: null, hp: 100, armor: 0, helmet: null, stock: [], pack: 0, crouch: false, prone: false, swim: false, air: AIR, choke: 0, hurtT: 9, revive: 0, timer: 0, slow: 0, slide: null, burn: null, cook: null, crouchWas: false, proneWas: false, dive: null, vault: null, ledge: null }); Object.assign(a.s, { reload: null, act: null, crouch: 0, prone: 0, swim: 0, mode: 'stand', deadT: 0 }); }
  function drop(a, x, z, y) { reset(a); a.cut = false; a.state = 'fall'; a.s.mode = 'fall'; a.s.pos.set(x, y, z); a.s.placed = false; Object.assign(a.p, { vx: 0, vz: 0, vy: 0, grounded: false }); if (a.bot) { a.bot.drop.set(x + (rnd() - 0.5) * 150, 0, z + (rnd() - 0.5) * 150); a.bot.follow = false; } }
  const statsOf = a => fitted(gunOf(a), a.att?.[gunOf(a)]); // the gun in hand, with what is on it
  function arm(a, guns) { a.att = {}; a.parts = {}; a.guns = guns; a.slot = 0; a.mag = {}; a.rockets = guns.includes('launcher') ? 3 : 0; for (const g of guns) if (g) a.mag[g] = GUNS[g].mag; a.s.setGun(guns[0]); }
  // War is fought along a wide front: each side has eight squads, each with a lane of its own that it changes now and then
  function orderOf(a) {
    const j = a.i % M.size % 8, o = (G.orders ??= [[], []])[a.team][j] ??= { lane: (j + 1) % 4, depth: 60, next: 40 + rnd() * 80 };
    if (G.t > o.next) Object.assign(o, { lane: clamp(o.lane + pick([-1, 0, 1]), 0, 3), depth: -30 + rnd() * 220, next: G.t + 60 + rnd() * 80 }); // depth: how far past the middle, towards the enemy
    return o;
  }
  function laneGoal(a, out) {
    const o = orderOf(a), L = G.lanes[o.lane], k = o.depth * (a.team ? -1 : 1);
    return out.set(L.x + G.axis.x * k + (rnd() - 0.5) * 90, 0, L.z + G.axis.z * k + (rnd() - 0.5) * 90);
  }
  function respawn(a) { // War: back behind your squad's lane, ready to fight
    reset(a);
    const L = G.lanes[orderOf(a).lane], back = a.team ? 210 : -210;
    let best = null, far = -1;
    for (let k = 0; k < 20 && far < 90; k++) { // out of the sea, and as far from any enemy as can be found
      const x = L.x + G.axis.x * back + (rnd() - 0.5) * 130, z = L.z + G.axis.z * back + (rnd() - 0.5) * 130;
      if (world.height(x, z) < 1) continue;
      const d = agents.reduce((m, e) => e.team !== a.team && ALIVE.has(e.state) ? Math.min(m, Math.hypot(e.s.pos.x - x, e.s.pos.z - z)) : m, 1e9);
      if (d > far) { far = d; best = { x, z }; }
    }
    best ??= G.bases[a.team];
    place(a, best.x, best.z);
    Object.assign(a, { state: 'ground', pack: 2, helmet: fresh(HELMET, 1), armor: 100, plates: 2, meds: 1, ammo: 150, nades: { ...none(), frag: 1, smoke: 1, stun: 1 } });
    arm(a, [a === me ? 'rifle' : pick(['rifle', 'rifle', 'heavyar', 'bullpup', 'carbine', 'smg', 'smg', 'drumsmg', 'tubesmg', 'lmg', 'shotgun', 'autoshot', 'double', 'boltrifle', 'sniper', 'dmr']), a !== me && rnd() < 0.12 ? 'launcher' : 'pistol']);
    a.yaw = Math.atan2(L.x - a.s.pos.x, L.z - a.s.pos.z);
    if (a.bot) { a.bot.target = a.bot.anchor = null; laneGoal(a, a.bot.goal); }
    else ui.face(a.yaw);
  }
  function comeBack(a, o) { // at your side's beacon instead of the jail or the town
    if (M.br || M.zombie) { reset(a); arm(a, [start, null]); Object.assign(a, { state: 'ground', ammo: 90, inJail: false }); } else respawn(a);
    place(a, o.pos.x, o.pos.z, o.pos.y);
    if (a.bot) a.bot.target = null;
    gear.used(o);
    if (a === me) ui.banner('Back at your beacon', 3);
  }
  function redeploy(a) { // back from the jail: a parachute drop over the zone, with a pistol
    const z = G.zone ?? { x: 0, z: 0, r: 600 };
    let x = z.x, zz = z.z;
    for (let k = 0; k < 20; k++) { const ang = rnd() * 6.283, r = Math.sqrt(rnd()) * z.r * 0.7; x = z.x + Math.cos(ang) * r; zz = z.z + Math.sin(ang) * r; if (world.height(x, zz) > 1) break; }
    Object.assign(a, { ammo: 60, inJail: false, ...M.throws && { nades: { ...none(), ...M.throws }, nk: 'rock' } });
    arm(a, [start, null]);
    drop(a, x, zz, 300);
  }

  // ---------- the plane and the zone, or the two sides of War ----------
  function nextStage() {
    const z = G.zone, st = STAGES[++z.stage];
    z.from = { x: z.x, z: z.z, r: z.r };
    const r = z.stage ? z.r * st[2] : 620;
    let to = { x: z.x, z: z.z, r };
    for (let k = 0; k < 30; k++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * Math.max(0, z.r - r) * 0.9; to = { x: z.x + Math.cos(a) * d, z: z.z + Math.sin(a) * d, r }; if (r < 1 || world.height(to.x, to.z) > 2) break; }
    Object.assign(z, { to, t: 0, wait: st[0], shrink: st[1], dps: st[3] });
  }
  if (M.br) {
    const th = rnd() * 6.283, d = new V(Math.cos(th), 0, Math.sin(th)), off = new V(-d.z, 0, d.x).multiplyScalar((rnd() - 0.5) * 500);
    G.plane = { start: off.addScaledVector(d, -1150).setY(PLANE_Y), pos: new V(), dir: d, t: 0, len: 2300, mesh: makeTransport({ low: Q.vis < 150 }), speed: 70 };
    G.plane.pos.copy(G.plane.start); G.plane.mesh.rotation.y = Math.atan2(d.x, d.z); scene.add(G.plane.mesh);
    const low = world.spots.filter(s => !s.high), taken = [], room = q => taken.reduce((m, o) => Math.min(m, Math.hypot(o.x - q.x, o.z - q.z)), 1e9);
    for (let k = 1; k < teams; k++) { // each team picks where to land, away from the others, and when to jump
      let sp = null;
      for (let n = 0; n < 6; n++) { const q = rnd() < 0.8 ? pick(low) : { x: (rnd() - 0.5) * 1300, z: (rnd() - 0.5) * 1300 }; if (!sp || room(q) > room(sp)) sp = q; }
      taken.push(sp);
      const along = clamp((sp.x - G.plane.start.x) * d.x + (sp.z - G.plane.start.z) * d.z - 100 - rnd() * 150, 40, 2250);
      for (const a of agents) if (a.team === k) { a.bot.drop.set(sp.x + (rnd() - 0.5) * 20, 0, sp.z + (rnd() - 0.5) * 20); a.bot.jumpAt = along + rnd() * 15; }
    }
    G.zone = { x: 0, z: 0, r: 1250, stage: -1, t: 0, wall: new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 80, 1, true), zoneSkin()) };
    G.zone.wall.renderOrder = 5; { const skin = G.zone.wall.material; G.zone.wall.onBeforeRender = () => { skin.uniforms.t.value = G.t; }; } scene.add(G.zone.wall);
    nextStage();
  } else if (!M.zombie) {
    let far = -1;
    for (const a of world.towns) for (const b of world.towns) { const d = a === b ? 1e9 : Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - 650); if (far < 0 || d < far) { far = d; G.bases = [a, b]; } } // two towns a short march apart
    G.front = new V((G.bases[0].x + G.bases[1].x) / 2, 0, (G.bases[0].z + G.bases[1].z) / 2);
    const [A, B] = G.bases, len = Math.hypot(B.x - A.x, B.z - A.z);
    G.axis = { x: (B.x - A.x) / len, z: (B.z - A.z) / len };
    G.lanes = [-285, -95, 95, 285].map(off => { // the lanes' middles, across the way from town to town, on dry land
      const x = G.front.x - G.axis.z * off, z = G.front.z + G.axis.x * off;
      for (let r = 0; r <= 120; r += 20) for (let k = 0; k < 8; k++) { const q = { x: x + Math.cos(k * 0.785) * r, z: z + Math.sin(k * 0.785) * r }; if (world.height(q.x, q.z) > 2) return q; }
      return { x: G.front.x, z: G.front.z };
    });
    for (const a of agents) respawn(a);
  }
  function leave(a) { // out of the plane door
    const P = G.plane;
    a.state = 'fall'; a.s.mode = 'fall'; a.s.placed = false; a.cut = false;
    a.s.pos.copy(P.pos).addScaledVector(P.dir, -8 - rnd() * 6); a.s.pos.y -= 3;
    Object.assign(a.p, { vx: P.dir.x * 25, vz: P.dir.z * 25, vy: 0, grounded: false });
    if (a === me) agents.forEach((m, k) => { if (m.team === me.team && m.state === 'plane') { m.bot.jumpAt = P.t * P.speed + 10 + k * 6; m.bot.follow = true; } });
  }
  function flyPlane(dt) {
    const P = G.plane;
    if (!P) return;
    P.t += dt;
    const along = P.t * P.speed;
    P.pos.copy(P.start).addScaledVector(P.dir, along); P.mesh.position.copy(P.pos); P.mesh.userData.spin(dt);
    for (const a of agents) if (a.state === 'plane') { a.s.pos.copy(P.pos); if (along > P.len) leave(a); }
    if (along > P.len + 500) { scene.remove(P.mesh); G.plane = null; }
  }
  function zoneTick(dt) {
    const z = G.zone;
    if (!z) return;
    z.t += dt;
    if (z.t > z.wait) {
      const u = Math.min(1, (z.t - z.wait) / z.shrink);
      z.x = lerp(z.from.x, z.to.x, u); z.z = lerp(z.from.z, z.to.z, u); z.r = lerp(z.from.r, z.to.r, u);
      if (u >= 1 && z.stage < STAGES.length - 1) nextStage();
    }
    G.jailOpen = z.stage < 3;
    z.wall.position.set(z.x, 250, z.z); z.wall.scale.set(Math.max(0.1, z.r), 700, Math.max(0.1, z.r));
    z.wall.visible = !me.inJail; // the zone does not reach into the jail
  }

  // ---------- what sounds need to know of the place ----------
  const _ha = new V(), _hd = new V();
  const roofed = p => world.ray(_ha.set(p.x, p.y + 1.5, p.z), UP, 5).what === 'wall';
  const indoors = p => roofed(p) || [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([x, z]) => world.ray(_ha.set(p.x, p.y + 1.5, p.z), _hd.set(x, 0, z), 9).what === 'wall').length > 2;
  function surface(p) { // what is under the feet
    const h = world.height(p.x, p.z);
    if (h < -0.05 && p.y < 0) return 'water';
    if (roofed(p)) return 'wood'; // boards in every house
    if (p.y - h > 0.25 || world.towns.some(t => Math.hypot(p.x - t.x, p.z - t.z) < t.r && Math.min(Math.abs(p.x - t.x), Math.abs(p.z - t.z)) < 3.5)) return 'concrete';
    for (const [ax, az, bx, bz] of world.roads) {
      const dx = bx - ax, dz = bz - az, k = clamp(((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      if (Math.hypot(p.x - ax - dx * k, p.z - az - dz * k) < 3.5) return 'concrete';
    }
    return h < 1.5 ? 'sand' : 'grass'; // sand has no recording: the soft made step serves
  }
  function heardAs(from) { // for a shot: is it inside a house, is there a wall between it and you
    const d = from.distanceTo(cam.position);
    if (d > 150) return {};
    return { indoor: indoors(from), walled: d > 3 && world.ray(cam.position, _hd.subVectors(from, cam.position).divideScalar(d), d - 1).what === 'wall' };
  }

  // ---------- loot ----------
  const GEARED = new Set(['helmet', 'plate', 'pack']);
  // how each thing lies: which model, how much larger than life so it is seen, and how it is tipped
  const LIE = { nade: ['', 1.7], ammo: ['ammo', 1.25], helmet: ['', 1.15], pack: ['', 1], plate: ['', 1, -1.35], med: ['med', 1.15], cash: ['cash', 1.4], att: ['att_', 1.5], wear: ['', 1], goggle: ['', 1.4], gear: ['', 1], crate: ['crate', 1] };
  function lying(kind, more) {
    if (kind === 'nade') return nadeMesh(more.nk);
    const [name, size, tip = 0] = LIE[kind];
    const m = makeObject(kind === 'att' ? name + more.part : kind === 'wear' ? WEAR[more.wear].slot : kind === 'goggle' || kind === 'gear' ? more.gk : GEARED.has(kind) ? kind + more.lv : name, kind === 'crate');
    m.scale.setScalar(size); m.rotation.x = tip;
    m.position.set(0, kind === 'crate' ? -0.21 : -0.12, 0); if (tip) m.position.set(0, -0.09, 0.14);
    return m;
  }
  function addItem(kind, x, y, z, more = {}) {
    if (GEARED.has(kind)) { more.lv ??= lootLevel(); if (kind !== 'pack') more.hp ??= (kind === 'helmet' ? HELMET : PLATE)[more.lv].hp; }
    if (kind === 'plate') more.n ??= 1;
    const mesh = skipHidden(new THREE.Group());
    if (kind === 'gun') { const g = dress(makeGun(more.gun), more.att).obj; g.rotation.z = Math.PI / 2; mesh.add(g); }
    else if (!more.plain) mesh.add(lying(kind, more));
    const base = y + (kind === 'crate' ? 0.21 : 0.12);
    mesh.position.set(x, base, z); mesh.rotation.y = rnd() * 6.28; mesh.visible = false; scene.add(mesh);
    const it = { kind, pos: mesh.position, base, mesh, ...more };
    items.push(it);
    return it;
  }
  G.addItem = addItem; G.dropNow = () => { dropT = 0; }; // for tests and pictures
  function removeItem(it) { scene.remove(it.mesh); const k = items.indexOf(it); if (k >= 0) items.splice(k, 1); }
  const lootGun = () => { let t = rnd() * LOOTS; for (const k of loot) if ((t -= GUNS[k].loot) < 0) return k; return 'rifle'; };
  for (const sp of world.spots) for (let n = 0; n < 3; n++) {
    const k = rnd(), at = new V(sp.x + (rnd() - 0.5) * 2.5, sp.y, sp.z + (rnd() - 0.5) * 2.5);
    world.push(at, 0.3, 1);
    if (k < 0.3) addItem('gun', at.x, at.y, at.z, { gun: lootGun() });
    else if (k < 0.5) M.throws ? addItem('nade', at.x, at.y, at.z, { nk: 'rock' }) : addItem('ammo', at.x, at.y, at.z, { n: 60 });
    else if (k < 0.68) addItem('plate', at.x, at.y, at.z);
    else if (k < 0.83) addItem('cash', at.x, at.y, at.z, { n: 100 + Math.floor(rnd() * 8) * 50 });
    else if (k < 0.92) addItem('nade', at.x, at.y, at.z, { nk: M.throws ? pick(['rock', 'brick', 'pan']) : pick(['frag', 'frag', 'smoke', 'stun', 'flash', 'fire']) });
    else addItem('med', at.x, at.y, at.z, { n: 1 });
  }
  if (!M.throws) for (const sp of world.spots) if (sp.gun && allowed(M, sp.gun)) addItem('gun', sp.x, sp.y, sp.z - 0.3, { gun: sp.gun });
  const PART_IDS = Object.keys(PARTS), PART_LOOTS = PART_IDS.reduce((t, k) => t + PARTS[k].loot, 0);
  const lootPart = () => { let t = rnd() * PART_LOOTS; for (const k of PART_IDS) if ((t -= PARTS[k].loot) < 0) return k; return 'dot'; };
  for (const sp of world.spots) if (!M.throws && rnd() < 0.55) { // attachments, on top of the rest
    const at = new V(sp.x + (rnd() - 0.5) * 2.5, sp.y, sp.z + (rnd() - 0.5) * 2.5);
    world.push(at, 0.3, 1);
    addItem('att', at.x, at.y, at.z, { part: lootPart() });
  }
  if (!M.throws) for (const sp of world.spots) if (rnd() < 0.18) addItem('gun', sp.x - 0.6, sp.y, sp.z - 0.6, { gun: pickBlade() }); // close weapons
  if (M.throws) for (const t of world.towns) for (let n = 0; n < 40; n++) { // rocks and bricks lie about the streets
    const x = t.x + (rnd() - 0.5) * t.r * 2, z = t.z + (rnd() - 0.5) * t.r * 2, at = new V(x, ground(x, z), z);
    world.push(at, 0.3, 1);
    addItem('nade', at.x, at.y, at.z, { nk: rnd() < 0.6 ? 'rock' : 'brick' });
  }
  world.spots.filter(sp => indoor(world, sp)).forEach((sp, k) => { // goggles lie in some of the buildings
    if (k % 6 < 2) addItem('goggle', sp.x + 0.6, sp.y, sp.z + 0.6, { gk: k % 6 ? 'heat' : 'nv' });
  });
  for (const sp of world.spots) for (const [kind, odds] of [['helmet', 0.14], ['pack', 0.12]]) if (rnd() < odds) { // helmets and backpacks, the better the rarer
    const at = new V(sp.x + (rnd() - 0.5) * 2.5, sp.y, sp.z + (rnd() - 0.5) * 2.5);
    world.push(at, 0.3, 1);
    addItem(kind, at.x, at.y, at.z);
  }
  if (!M.throws) for (const sp of world.spots) if (rnd() < 0.08) addItem('gear', sp.x + (rnd() - 0.5) * 2.5, sp.y, sp.z + (rnd() - 0.5) * 2.5, { gk: lootGear() });
  const SUITS = Object.keys(WEAR).filter(k => WEAR[k].slot === 'suit'), MASKS = Object.keys(WEAR).filter(k => WEAR[k].slot === 'mask');
  for (const sp of world.spots) for (const list of [SUITS, MASKS]) if (rnd() < 0.04) { // things to wear, now and then
    const at = new V(sp.x + (rnd() - 0.5) * 2.5, sp.y, sp.z + (rnd() - 0.5) * 2.5);
    world.push(at, 0.3, 1);
    addItem('wear', at.x, at.y, at.z, { wear: pick(list) });
  }
  const dressUp = (a, name) => WEAR[name].slot === 'suit' ? a.s.setSuit(name) : a.s.setMask(name);
  const useful = (a, it, rank) => it.kind === 'helmet' ? better(HELMET, it, a.helmet) : it.kind === 'pack' ? it.lv > a.pack : it.kind === 'att' || it.kind === 'gear' || it.kind === 'wear' ? false : it.kind === 'goggle' ? !a.gear[it.gk] : it.kind === 'gun' && GUNS[it.gun].melee && !M.throws ? !a.blade || GUNS[it.gun].rank > GUNS[a.blade].rank : it.kind === 'gun' ? GUNS[it.gun].rank > rank || (!a.guns[1] && !a.guns.includes(it.gun))
    : it.kind === 'cash' ? true : it.kind === 'ammo' ? a.ammo < Math.min(200, cap(a, 'ammo')) : it.kind === 'plate' ? a.plates < cap(a, 'plates') : it.kind === 'med' ? a.meds < cap(a, 'meds') : it.kind === 'nade' ? a.nades[it.nk] < room(a, it.nk)
    : it.cash > 0 || (it.nades && Object.keys(it.nades).some(k => it.nades[k] > 0 && a.nades[k] < room(a, k))) || (it.ammo > 0 && a.ammo < cap(a, 'ammo')) || (it.plates > 0 && a.plates < cap(a, 'plates')) || (it.meds > 0 && a.meds < cap(a, 'meds'));
  const PART_MAX = 3;
  const room = (a, nk) => cap(a, 'nade', nadeMax(nk)); // how many of a thrown thing the backpack holds
  const shed = (a, kind, more) => addItem(kind, a.s.pos.x - 0.6, a.s.pos.y, a.s.pos.z + (rnd() - 0.5) * 0.6, { ...more, from: a }); // what comes off stays here
  function spill(a) { // a smaller backpack: what no longer fits stays behind
    const over = a.ammo - cap(a, 'ammo');
    if (over > 0) { a.ammo -= over; shed(a, 'ammo', { n: over }); }
    while (a.plates > cap(a, 'plates')) shed(a, 'plate', a.stock.pop());
    while (a.meds > cap(a, 'meds')) { a.meds--; shed(a, 'med', { n: 1 }); }
    for (const nk in a.nades) while (a.nades[nk] > room(a, nk)) { a.nades[nk]--; shed(a, 'nade', { nk }); }
  }
  function fitPart(a, part, slot) { // from the backpack onto one of the guns; what was there goes back into it
    const kind = a.guns[slot], where = PARTS[part].slot;
    if (!(a.parts[part] > 0) || !kind || !fits(part, kind)) return false;
    const att = a.att[kind] ??= {};
    if (att[where] === part) return false;
    if (att[where]) a.parts[att[where]] = (a.parts[att[where]] ?? 0) + 1;
    a.parts[part]--; att[where] = part; trim(a, kind);
    return true;
  }
  function unfit(a, slot, where) {
    const kind = a.guns[slot], part = a.att[kind]?.[where];
    if (!PARTS[part]) return false;
    delete a.att[kind][where]; a.parts[part] = (a.parts[part] ?? 0) + 1; trim(a, kind);
    return true;
  }
  function trim(a, kind) { // a smaller magazine holds less: the rest goes back in the backpack
    const over = a.mag[kind] - fitted(kind, a.att[kind]).mag;
    if (over > 0) { a.mag[kind] -= over; a.ammo = Math.max(a.ammo, Math.min(cap(a, 'ammo'), a.ammo + over)); }
    if (gunOf(a) === kind) a.s.reload = null;
  }
  const autoFit = a => { // whatever has an empty place goes onto a gun, the one in your hands first
    for (const slot of [a.slot, 1 - a.slot]) for (const part in a.parts) {
      const kind = a.guns[slot], p = PARTS[part]; // rounds and drums are a choice, and a gun's own scope is better left on
      if (kind && p.slot !== 'ammo' && part !== 'drum' && !(p.slot === 'sight' && GUNS[kind].zoom) && !a.att[kind]?.[p.slot]) fitPart(a, part, slot);
    }
  };
  function dual(a, slot) { // both hands or one, once you have two of the same
    const kind = a.guns[slot], att = a.att[kind];
    if (!att?.dual) return false;
    att.dual = att.dual === 'both' ? 'one' : 'both'; trim(a, kind);
    return true;
  }
  function giveGun(a, g, mag, rockets = 3, att) {
    if (GUNS[g].melee && !M.throws) { // it has a place of its own, beside the two guns
      if (a.blade && a.blade !== g) addItem('gun', a.s.pos.x + 0.5, a.s.pos.y, a.s.pos.z, { gun: a.blade });
      a.blade = g; return;
    }
    if (g === 'launcher') a.rockets = Math.min(MAX.rockets, (a.rockets ?? 0) + rockets);
    if (a.guns.includes(g)) {
      const two = a === me && pairs(g) && !a.att[g]?.dual; // the second of a kind goes in the other hand
      if (two) { a.att[g] = { ...a.att[g], dual: 'both' }; a.mag[g] = Math.min(fitted(g, a.att[g]).mag, a.mag[g] + (mag ?? GUNS[g].mag)); if (gunOf(a) === g) a.s.reload = null; }
      if (g !== 'launcher') a.ammo = Math.max(a.ammo, Math.min(cap(a, 'ammo'), a.ammo + 30));
      for (const part of Object.values(att ?? {})) if (PARTS[part]) a.parts[part] = (a.parts[part] ?? 0) + 1; // what was on the spare one
      if (a === me) autoFit(a);
      return;
    }
    const slot = a.guns[1] ? a.slot : 1, old = a.guns[slot];
    if (old) addItem('gun', a.s.pos.x + 0.5, a.s.pos.y, a.s.pos.z, { gun: old, mag: a.mag[old], att: a.att[old] });
    a.guns[slot] = g; a.att[g] = { ...att }; a.mag[g] = mag ?? fitted(g, att).mag; a.slot = slot; a.s.reload = null; a.s.setGun(g); a.cool = 0.3;
    if (a.bot) { delete a.att[g].ammo; delete a.att[g].dual; } // special rounds and pairs are yours alone: bots fight as before
    if (a === me) autoFit(a);
  }
  function pocket(a, f, n, lv = 2) { if (f === 'plates') for (let k = 0; k < n; k++) stow(a, lv); else a[f] += n; } // out of a box
  function take(a, it) {
    const k = it.kind;
    if (a.vis) a.s.pickUp(it.mesh.position);
    if (k === 'crate') {
      let any = false;
      if (it.cash) { a.cash += it.cash; it.cash = 0; any = true; }
      for (const f of ['ammo', 'plates', 'meds']) { const n = Math.min(cap(a, f) - a[f], it[f] || 0); if (n > 0) { pocket(a, f, n, it.lv); it[f] -= n; any = true; } }
      for (const f in it.nades) { const n = Math.min(room(a, f) - a.nades[f], it.nades[f]); if (n > 0) { a.nades[f] += n; it.nades[f] -= n; any = true; if (!a.nades[a.nk]) a.nk = f; } }
      if (!it.cash && !it.ammo && !it.plates && !it.meds && !Object.values(it.nades ?? {}).some(Boolean)) removeItem(it);
      if (any && a === me) fx.play('cash', null, 0.5);
      return any;
    }
    if (k === 'ammo') { if (a.ammo >= cap(a, 'ammo')) return false; a.ammo = Math.min(cap(a, 'ammo'), a.ammo + it.n); }
    else if (k === 'plate') {
      if (a.plates >= cap(a, 'plates')) { // full: only a better one is worth the swap
        if (!better(PLATE, it, a.stock.at(-1))) return false;
        shed(a, 'plate', a.stock.pop());
      }
      stow(a, it.lv, it.hp);
      while (--it.n > 0 && a.plates < cap(a, 'plates')) stow(a, it.lv, it.hp);
      if (it.n > 0) return true;
    }
    else if (k === 'helmet') { if (a.helmet) shed(a, 'helmet', a.helmet); a.helmet = { lv: it.lv, hp: it.hp }; }
    else if (k === 'pack') { if (a.pack === it.lv) return false; if (a.pack) shed(a, 'pack', { lv: a.pack }); a.pack = it.lv; spill(a); }
    else if (k === 'med') { if (a.meds >= cap(a, 'meds')) return false; a.meds++; }
    else if (k === 'cash') a.cash += it.n;
    else if (k === 'nade') { if (a.nades[it.nk] >= room(a, it.nk)) return false; a.nades[it.nk]++; if (!a.nades[a.nk]) a.nk = it.nk; }
    else if (k === 'goggle') { if (a.gear[it.gk]) return false; a.gear[it.gk] = true; }
    else if (k === 'att') { if ((a.parts[it.part] ?? 0) >= PART_MAX) return false; a.parts[it.part] = (a.parts[it.part] ?? 0) + 1; if (a === me) autoFit(a); }
    else if (k === 'wear') {
      const old = a.s[WEAR[it.wear].slot]; if (old === it.wear) return false;
      if (old) addItem('wear', a.s.pos.x - 0.6, a.s.pos.y, a.s.pos.z, { wear: old, from: a }); // what you had on stays here
      dressUp(a, it.wear);
    }
    else if (k === 'gear') { if (a.kit[it.gk] >= GEAR[it.gk].max) return false; a.kit[it.gk]++; if (!a.kit[a.kitPick]) a.kitPick = it.gk; }
    else giveGun(a, it.gun, it.mag, it.rockets, it.att);
    removeItem(it);
    if (a === me) { fx.play(k === 'cash' ? 'cash' : 'pickup', null, 0.55); ui.toast(k === 'wear' ? WEAR[it.wear].name : k === 'att' ? PARTS[it.part].name : k === 'nade' ? nadeName(it.nk) : k === 'cash' ? '+$' + it.n : k === 'gun' ? GUNS[it.gun].name : GEARED.has(k) ? gearName(k, it.lv) : k === 'med' ? 'Med kit' : k === 'goggle' ? GOGGLES[it.gk].name : k === 'gear' ? GEAR[it.gk].name : 'Ammo'); }
    else if (a.near) fx.play('pickup', a.s.pos, 0.4, { far: 5 });
    return true;
  }
  function dropLoot(a) {
    const p = a.s.pos;
    for (const gk in a.gear) addItem('goggle', p.x - 0.5, p.y, p.z - 0.5, { gk, life: M.br ? undefined : 30 });
    a.gear = {}; a.vision = null;
    if (a.blade && M.br) addItem('gun', p.x, p.y, p.z - 0.8, { gun: a.blade });
    a.blade = null;
    if (M.br || M.zombie) { // what was worn and the spare plates lie where you fell; the body shows it until it is back
      if (a.helmet) addItem('helmet', p.x + 0.7, p.y, p.z - 0.3, { ...a.helmet });
      if (a.pack) addItem('pack', p.x - 0.8, p.y, p.z + 0.3, { lv: a.pack });
      [...a.vest, ...a.stock].forEach((q, k) => addItem('plate', p.x + 0.5 - (k % 4) * 0.35, p.y, p.z - 0.9 - (k > 3 ? 0.3 : 0), { ...q }));
    }
    Object.assign(a, { helmet: null, armor: 0, stock: [], pack: 0 });
    if (!M.br) { addItem('ammo', p.x, p.y, p.z, { n: 40, life: 30 }); return; }
    addItem('crate', p.x, p.y, p.z, { cash: a.cash, ammo: Math.min(a.ammo, 90), meds: a.meds, nades: { ...a.nades } });
    a.guns.forEach((g, k) => { if (g && g !== 'pistol') addItem('gun', p.x + (k ? 0.7 : -0.7), p.y, p.z + 0.6, { gun: g, mag: a.mag[g], att: a.att[g] }); });
    for (const part in a.parts) for (let n = 0; n < a.parts[part]; n++) addItem('att', p.x - 0.5, p.y, p.z - 0.6, { part });
    a.parts = {};
    for (const name of [a.s.suit, a.s.mask]) if (name) { addItem('wear', p.x, p.y, p.z - 0.8, { wear: name }); a.stripped = true; } // the body keeps them on until it is back
    for (const gk in a.kit) for (let n = 0; n < a.kit[gk]; n++) addItem('gear', p.x, p.y, p.z + 0.9, { gk });
    a.kit = noGear();
    Object.assign(a, { cash: 0, meds: 0, ammo: 60, rockets: 0, nades: none() });
  }

  // ---------- the bag: what is in reach, and what you carry ----------
  const reach = a => a.state !== 'ground' ? [] : items.filter(it => Math.hypot(it.pos.x - a.s.pos.x, it.pos.z - a.s.pos.z) < 2.2 && Math.abs(it.base - a.s.pos.y - 0.12) < 1.5);
  const PART = { ammo: 'ammo', plates: 'plate', meds: 'med' };
  const valueOf = it => it.kind === 'wear' ? it.wear : it.kind === 'gun' ? it.gun : it.kind === 'att' ? it.part : it.kind === 'goggle' ? it.gk : it.kind === 'nade' ? it.nk : it.kind === 'gear' ? it.gk : it.kind === 'med' ? 1 : GEARED.has(it.kind) ? it.lv : it.n;
  const itemName = (kind, v) => GEARED.has(kind) ? gearName(kind, v) : kind === 'wear' ? WEAR[v].name : kind === 'gear' ? GEAR[v].name : kind === 'att' ? PARTS[v].name : kind === 'goggle' ? GOGGLES[v].name : kind === 'gun' ? GUNS[v].name : kind === 'cash' ? '$' + v : kind === 'nade' ? nadeName(v) : kind === 'ammo' ? 'Ammo ×' + v : 'Med kit' + (v > 1 ? ' ×' + v : '');
  function takeFrom(a, box, f, nk) { // one kind of thing out of a box
    let n;
    if (f === 'cash') { n = box.cash; a.cash += n; box.cash = 0; }
    else if (nk) { n = Math.max(0, Math.min(room(a, nk) - a.nades[nk], box.nades[nk])); a.nades[nk] += n; box.nades[nk] -= n; if (n && !a.nades[a.nk]) a.nk = nk; }
    else { n = Math.max(0, Math.min(cap(a, f) - a[f], box[f])); pocket(a, f, n, box.lv); box[f] -= n; }
    if (!box.cash && !box.ammo && !box.plates && !box.meds && !Object.values(box.nades ?? {}).some(Boolean)) removeItem(box);
    if (n > 0 && a === me) { if (a.vis) a.s.pickUp(box.mesh.position); fx.play('pickup', null, 0.55); }
    return n > 0;
  }
  G.nearby = () => reach(me).flatMap(it => {
    const here = f => () => items.includes(it) && reach(me).includes(it) && f();
    const v = valueOf(it);
    if (it.kind !== 'crate') return [{ kind: it.kind, v, name: itemName(it.kind, v), take: here(() => take(me, it)) }];
    const box = (name, f, nk) => ({ box: true, kind: nk ? 'nade' : PART[f] ?? f, v: nk ?? (f === 'plates' ? it.lv ?? 2 : it[f]), name: 'Box: ' + name, take: here(() => takeFrom(me, it, f, nk)) });
    return [...it.cash ? [box('$' + it.cash, 'cash')] : [], ...Object.keys(PART).filter(f => it[f] > 0).map(f => box(f === 'plates' ? `${gearName('plate', it.lv)} ×${it[f]}` : itemName(PART[f], it[f]), f)), ...Object.keys(it.nades ?? {}).filter(k => it.nades[k] > 0).map(k => box(`${itemName('nade', k)} ×${it.nades[k]}`, 'nades', k))];
  });
  function putDown(a, kind, more) { // on the ground just ahead, for someone else
    const p = a.s.pos, at = new V(p.x + Math.sin(a.yaw) * 1.1, p.y, p.z + Math.cos(a.yaw) * 1.1);
    world.push(at, 0.2, 0.5);
    addItem(kind, at.x, world.floor(at.x, at.z, p.y + 0.5), at.z, { ...more, from: a });
    fx.play('pickup', null, 0.4);
  }
  G.fit = (part, slot) => me.state === 'ground' && fitPart(me, part, slot);
  G.unfit = (slot, where) => me.state === 'ground' && unfit(me, slot, where);
  G.dual = slot => me.state === 'ground' && dual(me, slot);
  G.stats = statsOf;
  G.cap = (kind, nk) => kind === 'nade' ? room(me, nk) : cap(me, { ammo: 'ammo', plate: 'plates', med: 'meds' }[kind]); // what the backpack holds
  G.carried = () => {
    const a = me, out = [], own = (name, kind, pay, more) => out.push({ name, kind, ...more, drop: () => { if (a.state !== 'ground') return false; const more = pay(); if (more) { putDown(a, kind, more); settle(a); } return !!more; } });
    a.guns.forEach((g, k) => { if (g) own(GUNS[g].name, 'gun', () => {
      if (a.guns[k] !== g || !a.guns[1 - k]) { ui.toast('You keep one gun'); return null; }
      const more = { gun: g, mag: a.mag[g], att: a.att[g] };
      if (g === 'launcher') { more.rockets = a.rockets; a.rockets = 0; }
      a.guns[k] = null; a.s.reload = a.s.act = null;
      if (a.slot === k) { a.slot = 1 - k; a.s.setGun(a.guns[a.slot]); }
      return more;
    }, { v: g, slot: k, att: a.att[g] }); });
    if (a.ammo > 0) own('Ammo ×' + a.ammo, 'ammo', () => { const n = Math.min(60, a.ammo); a.ammo -= n; return n ? { n } : null; }, { n: a.ammo, max: cap(a, 'ammo') });
    if (a.plates > 0) own(`${gearName('plate', a.stock[0].lv)} ×${a.plates}`, 'plate', () => a.stock.pop() ?? null, { v: a.stock[0].lv, n: a.plates, max: cap(a, 'plates') });
    if (a.helmet) own(gearName('helmet', a.helmet.lv), 'helmet', () => { const h = a.helmet; a.helmet = null; return h; }, { v: a.helmet.lv, worn: true });
    a.vest.forEach(q => own(gearName('plate', q.lv) + ' (worn)', 'plate', () => { const k = a.vest.indexOf(q); return k < 0 ? null : a.vest.splice(k, 1)[0]; }, { v: q.lv, worn: true }));
    if (a.pack) own(gearName('pack', a.pack), 'pack', () => { const lv = a.pack; if (!lv) return null; a.pack = 0; spill(a); return { lv }; }, { v: a.pack, worn: true });
    if (a.meds > 0) own('Med kit ×' + a.meds, 'med', () => a.meds > 0 ? (a.meds--, { n: 1 }) : null, { n: a.meds, max: cap(a, 'meds') });
    for (const part in a.parts) if (a.parts[part] > 0) own(PARTS[part].name, 'att', () => a.parts[part] > 0 ? (a.parts[part]--, { part }) : null, { v: part, n: a.parts[part], fit: [0, 1].map(k => !!a.guns[k] && fits(part, a.guns[k]) && a.att[a.guns[k]]?.[PARTS[part].slot] !== part) });
    for (const nk in a.nades) if (a.nades[nk] > 0) own(`${nadeName(nk)} ×${a.nades[nk]}`, 'nade', () => a.nades[nk] > 0 ? (a.nades[nk]--, { nk }) : null, { v: nk, n: a.nades[nk], max: room(a, nk) });
    if (a.blade) own(GUNS[a.blade].name, 'blade', () => { const gun = a.blade; if (!gun) return null; a.blade = null; return { gun }; }, { v: a.blade, slot: 2 });
    for (const gk in a.gear) own(GOGGLES[gk].name, 'goggle', () => a.gear[gk] ? (delete a.gear[gk], a.vision === gk && (a.vision = null), { gk }) : null, { v: gk, n: 1 });
    for (const gk in a.kit) if (a.kit[gk] > 0) own(GEAR[gk].name + ' ×' + a.kit[gk], 'gear', () => a.kit[gk] > 0 ? (a.kit[gk]--, { gk }) : null, { v: gk, n: a.kit[gk], max: GEAR[gk].max });
    for (const name of [a.s.suit, a.s.mask]) if (name) own(WEAR[name].name, 'wear', () => { WEAR[name].slot === 'suit' ? a.s.setSuit(null) : a.s.setMask(null); return { wear: name }; }, { v: name });
    if (a.cash > 0) own('$' + a.cash, 'cash', () => { const n = Math.min(200, a.cash); a.cash -= n; return n ? { n } : null; }, { n: a.cash });
    return out;
  };

  // ---------- guns ----------
  function cone(d, sp) {
    if (!sp) return _c.copy(d);
    _u.set(0, 1, 0); if (Math.abs(d.y) > 0.99) _u.set(1, 0, 0);
    _r.crossVectors(d, _u).normalize(); _u.crossVectors(_r, d);
    const t = rnd() * 6.283, m = Math.sqrt(rnd()) * sp;
    return _c.copy(d).addScaledVector(_r, Math.cos(t) * m).addScaledVector(_u, Math.sin(t) * m).normalize();
  }
  function sphere(o, d, x, y, z, r) { const fx = o.x - x, fy = o.y - y, fz = o.z - z, b = fx * d.x + fy * d.y + fz * d.z, q = b * b - (fx * fx + fy * fy + fz * fz - r * r); if (q < 0) return null; const t = -b - Math.sqrt(q); return t > 0 ? t : null; }
  function hitTest(b, o, d, max) { // head ball and body column, or one ball when falling or down
    const p = b.s.pos, st = b.state, ex = p.x - o.x, ey = p.y + 1 - o.y, ez = p.z - o.z, al = ex * d.x + ey * d.y + ez * d.z;
    if (al < -1 || al > max + 1.5 || ex * ex + ey * ey + ez * ez - al * al > 6) return null;
    if (b.swim) { // only what is near the surface: head and shoulders
      const f = 0.45, th = sphere(o, d, p.x + Math.sin(b.yaw) * f, p.y + 1.48, p.z + Math.cos(b.yaw) * f, 0.16), tb = sphere(o, d, p.x, p.y + 1.15, p.z, 0.35);
      if (th !== null && th < max && (tb === null || th <= tb + 0.1)) return { t: th, head: true };
      return tb !== null && tb < max ? { t: tb, head: false } : null;
    }
    if (st !== 'ground') { const t = sphere(o, d, p.x, p.y + (st === 'down' ? 0.42 : 1), p.z, st === 'down' ? 0.48 : 0.55); return t !== null && t < max ? { t, head: false } : null; }
    if (b.prone) { // head, back and legs in a line along the ground
      let near = null;
      for (const [along, y, r, head] of [[0.5, 0.42, 0.16, true], [0.1, 0.28, 0.3, false], [-0.6, 0.18, 0.25, false]]) { const t = sphere(o, d, p.x + Math.sin(b.yaw) * along, p.y + y, p.z + Math.cos(b.yaw) * along, r); if (t !== null && t < max && (!near || t < near.t)) near = { t, head }; }
      return near;
    }
    const c = b.s.crouch, top = lerp(1.47, 0.93, c), lx = -Math.cos(b.yaw) * b.s.peek, lz = Math.sin(b.yaw) * b.s.peek, f = SPRINT_HEAD * b.s.sprint, th = sphere(o, d, p.x + lx * PEEK.head + Math.sin(b.yaw) * f, p.y + lerp(1.74, 1.18, c) - 0.04 * b.s.sprint, p.z + lz * PEEK.head + Math.cos(b.yaw) * f, 0.15);
    let tb = null;
    const hh = d.x * d.x + d.z * d.z;
    if (hh > 1e-6) {
      const k = (ex * d.x + ez * d.z) / hh, cx = o.x + d.x * k - p.x - lx * PEEK.chest * 0.7, cz = o.z + d.z * k - p.z - lz * PEEK.chest * 0.7, q = cx * cx + cz * cz, R = 0.28;
      if (q < R * R) { const t = k - Math.sqrt((R * R - q) / hh), y = o.y + d.y * t - p.y; if (t > 0 && y > 0.1 && y < top) tb = t; }
    }
    if (th !== null && th < max && (tb === null || th <= tb + 0.1)) return { t: th, head: true };
    return tb !== null && tb < max ? { t: tb, head: false } : null;
  }
  const spare = (a, kind) => GUNS[kind].sidearm || (kind === 'launcher' ? a.rockets : a.ammo) > 0;
  function fire(a, c) {
    const kind = gunOf(a), g = statsOf(a), s = a.s;
    if (a.cool > 0 || s.reload !== null || s.act || a.sprinting) return;
    if (a.mag[kind] <= 0) { if (a.near && c.firePressed) fx.play('dry', a === me ? null : s.muzzle, 0.5, { far: 4 }); if (spare(a, kind)) s.reload = 0; else if (a === me) ui.toast('No ammo'); a.cool = 0.3; return; }
    a.cool = g.rate; a.mag[kind]--; a.shotT = G.t;
    if (g.rocket) { fireRocket(a, c); s.fire(g.kick); fx.play('launcher', a === me ? null : s.muzzle, 1, { far: 60, echo: 1, delay: true }); if (a === me) ui.recoil(g.kick, 0); return; }
    if (g.action && a.mag[kind] > 0) { s.cycle = 0; s.cycled = false; }
    const ads = s.ads > 0.6, moving = Math.hypot(s.vel.x, s.vel.z) > 1;
    const spread = (ads ? g.ads : g.spread) * (moving ? 1.6 : 1) * (a.prone ? (a === me ? 0.5 : 1.6) : a.crouch ? 0.75 : 1) * (a.p.grounded ? 1 : 2.5);
    if (a === me) { _o.copy(c.aimO); _d.copy(c.aimD); }
    else {
      eyeOf(a, _o); _d.set(Math.sin(a.yaw) * Math.cos(a.pitch), Math.sin(a.pitch), Math.cos(a.yaw) * Math.cos(a.pitch));
      const v = a.bot?.target;
      if (v) { // they hold over for the drop, and lead you as far as their skill goes
        const r = _o.distanceTo(v.s.pos), time = Math.max(0, r / g.speed - 1 / 30);
        _d.multiplyScalar(r).addScaledVector(v.s.vel, time * a.bot.skill).setY(_d.y + 4.9 * time * time).normalize();
      }
    }
    for (let k = 0; k < (g.pellets ?? 1); k++) shoot(a, _o, cone(_d, spread), g, kind);
    s.fire(g.kick);
    if (g.both) s.gun.muzzle.x = s.gun.muzzle.x ? 0 : TWIN; // the hands take turns
    const dist = s.pos.distanceTo(cam.position);
    if (a.vis) { if (!g.dark) fx.flash(s.muzzle, s.gq, dist < 30, g.flash); if (dist < 40) fx.gunSmoke(s.muzzle, s.gq, g.smoke); if (dist < 25 && !g.action) fx.shell(s.port, s.gq, g.eject); }
    if (!a.mag[kind] && g.how === 'enbloc' && a.near) { fx.play('ping', a === me ? null : s.muzzle, 0.6, { far: 9 }); fx.shell(s.port, s.gq, 'clip'); }
    if (g.quiet) fx.play(g.cls === 'pistol' || g.cls === 'smg' ? 'hush' : 'hushBig', a === me ? null : s.muzzle, 0.6, { far: 7, shot: true, ...a !== me && heardAs(s.muzzle) });
    else fx.play(kind, a === me ? null : s.muzzle, a === me ? 0.8 : 1, { far: 35, echo: 1, delay: true, shot: true, ...a !== me && heardAs(s.muzzle) });
    if (a === me) { // each gun climbs and swings its own way: it can be learnt and held down
      if (G.t - a.shotAt > g.rate + 0.2 || G.t < a.shotAt) a.burst = 0;
      const [up, side] = recoilOf(kind, a.burst = (a.burst ?? -1) + 1);
      a.shotAt = G.t;
      ui.recoil(g.kick * up * (ads ? 0.7 : 1) * (a.prone ? 0.6 : a.crouch ? 0.8 : 1), g.side * (side + (rnd() - 0.5) * 0.6));
    }
    for (const b of agents) if (b.bot && !b.bot.target && b.team !== a.team && b.inJail === a.inJail && b.s.pos.distanceToSquared(s.pos) < (g.heard ?? 60) ** 2) { b.bot.seenAt.copy(s.pos); b.bot.heard = true; }
  }
  function busyHands(a) { if (a.s.act?.kind === 'swing') a.s.setGun(a.guns[a.slot]); a.s.reload = a.s.act = null; } // the gun comes back if a blow is cut short
  function swing(a, w, told) {
    const s = a.s;
    if (!w) { if (told && a === me) ui.toast('No close weapon: look for one'); return; }
    if (a.cool > 0 || s.act) return;
    const g = GUNS[w];
    a.cool = g.rate; s.reload = null; s.setGun(w);
    s.act = { kind: 'swing', t: 0, dur: Math.min(0.8, g.rate), w, style: g.swing };
    if (a.near) { loadSounds(fx); fx.play('whoosh', a === me ? null : s.pos, 0.45, { far: 5, rate: 1.4 - g.rate * 0.6 }); }
  }
  function strike(a, kind) { // the blow lands on the nearest one in front
    const g = GUNS[kind], p = a.s.pos;
    let best = null, bd = g.range;
    for (const b of agents) {
      if (b.team === a.team || !ALIVE.has(b.state) || b.state === 'ship' || b.inJail !== a.inJail) continue;
      const dx = b.s.pos.x - p.x, dz = b.s.pos.z - p.z, d = Math.hypot(dx, dz);
      if (d < bd && Math.abs(b.s.pos.y - p.y) < 1.6 && Math.abs(wrap(Math.atan2(dx, dz) - a.yaw)) < 1.1 && los(eyeOf(a, _e), b)) { bd = d; best = b; }
    }
    if (!best) return G.horde?.swing(a, g);
    const d = new V().subVectors(best.s.pos, p).setY(0).normalize(), at = chestOf(best, new V()), head = rnd() < 0.2;
    loadSounds(fx); fx.play(g.sound, at, 0.9, { far: 10 });
    hurt(best, a, g.dmg * (head ? 1.5 : 1), d, at, head, kind);
    if (best.state === 'ground') { best.p.vx += d.x * 4; best.p.vz += d.z * 4; }
  }
  function thrownHit(n, from) { // a thrown thing meets someone
    const d = new V().subVectors(n.pos, from), len = d.length();
    if (len < 1e-4 || n.vel.lengthSq() < 30) return false;
    d.divideScalar(len);
    let t = len + 0.2, victim = null, head = false;
    for (const b of agents) {
      if (b === n.by || b.team === n.by.team || !ALIVE.has(b.state) || b.state === 'ship' || b.inJail !== n.by.inJail) continue;
      const h = hitTest(b, from, d, t);
      if (h) { t = h.t; victim = b; head = h.head; }
    }
    if (!victim) return false;
    const at = from.clone().addScaledVector(d, t);
    loadSounds(fx); fx.play(n.nk === 'pan' ? 'clang' : 'thunk', at, 0.9, { far: 10 });
    hurt(victim, n.by, NADES[n.nk].dmg * (head ? 1.6 : 1), d, at, head, NADES[n.nk].name);
    return true;
  }
  // ---------- bullets: they take time to arrive, drop on the way, and can go through one thin wall ----------
  const bullets = G.bullets = [], FIRST = 1 / 30, _bd = new V(), _be = new V(), _bf = new V(), _bg = new V(), THICK = 0.7;
  const flung = new V(), from = new V(); // which way what breaks is thrown: along a bullet, or away from a blast
  let blown = false;
  world.watch(b => fx.broke(b, blown ? flung.set(b.x - from.x, 0.3, b.z - from.z).normalize().multiplyScalar(3.5) : flung));
  world.reset();
  fx.clear(); fx.floorAt = (x, z, y) => world.floor(x, z, y); fx.clouds = G.smokes;
  function shoot(a, o, d, g, kind) {
    const b = { a, g, kind, p: o.clone(), v: d.clone().multiplyScalar(g.speed), own: a.ride, hull: a.state !== 'ship', gone: 0, mul: 1, first: true, pierced: false, whizzed: false,
      trace: a.vis && !g.sub && (g.pellets ? rnd() < 0.3 : !g.auto || a.mag[kind] % 2 === 0) };
    if (!advance(b, FIRST)) bullets.push(b); // the first stretch at once, so a fight up close is as quick as ever
  }
  // how much solid there is behind the point p going along d: look back from a little way in
  const thickness = (p, d) => THICK - world.ray(_bf.copy(p).addScaledVector(d, THICK), _bg.copy(d).negate(), THICK).t;
  function advance(b, dt) { // one step of a bullet; true when it is spent
    const { a, g, kind, p } = b, d = _bd.copy(b.v).multiplyScalar(dt);
    d.y -= 4.9 * dt * dt; b.v.y -= 9.8 * dt;
    let len = d.length();
    d.divideScalar(len);
    for (;;) {
      const w = world.ray(p, d, len);
      let t = w.t, victim = null, head = false;
      for (const v of agents) {
        if (v === a || v.team === a.team || !ALIVE.has(v.state) || v.state === 'ship' || v.inJail !== a.inJail) continue;
        const h = hitTest(v, p, d, t);
        if (h) { t = h.t; victim = v; head = h.head; }
      }
      const z = G.horde?.hit(p, d, t); // zombies are met by the same flying bullet
      if (z) { t = z.t; victim = null; head = z.head; }
      const hull = b.hull ? hullHit(p, d, t) : null;
      if (hull !== null) { t = hull; victim = null; }
      flung.copy(d).multiplyScalar(2.5); blown = false;
      world.shot(w, t, g.dmg * b.mul); // glass and cover on the way break
      const ride = rideHit(p, d, t, b.own);
      if (ride) { t = ride.t; victim = null; }
      const end = _be.copy(p).addScaledVector(d, t), far = end.distanceTo(cam.position), met = t < len;
      if (b.trace) fx.tracer(b.first ? a.s.muzzle : p, end, g.range >= 900 ? 0xfff2d0 : g.how || g.smoke > 2 ? 0xffb060 : 0xffe0a0, g.cls === 'sniper' ? 0.02 : 0.009);
      if (a !== me && victim !== me && !b.whizzed && me.state === 'ground') { // a bullet going past your head
        const e = eyeOf(me, _e), k = _f.subVectors(e, p).dot(d);
        if (k > (b.first ? 3 : 0) && k < t && _f.copy(p).addScaledVector(d, k).distanceTo(e) < 2.5) { b.whizzed = true; fx.play('whiz', _f, 0.8, { far: 3 }); }
      }
      b.first = false;
      if (hull !== null) { shipHurt(g.dmg * 0.35 * b.mul, a); if (far < 300) fx.impact(end, _n.copy(d).negate(), 'wall'); }
      if (ride) { rideHurt(ride.R, g.dmg * 0.5 * b.mul, a); if (far < 200) fx.impact(end, _n.copy(d).negate(), 'wall'); }
      if (victim) {
        const gone = b.gone + t;
        hurt(victim, a, g.dmg * b.mul * (head ? g.head ?? 1.5 : 1) * (gone > g.range ? Math.max(0.5, 1 - (gone - g.range) / g.range) : 1), d, end, head, kind, g.through);
        if (g.burns && ALIVE.has(victim.state)) victim.burn = { left: BURN.ticks, t: BURN.every, by: a, kind };
        return true;
      }
      if (z && t === z.t) {
        const gone = b.gone + t;
        G.horde.damage(z.z, g.dmg * b.mul * (head ? g.head ?? 1.5 : 1) * (gone > g.range ? Math.max(0.5, 1 - (gone - g.range) / g.range) : 1), a, head, end, d);
        return true;
      }
      if (!met) break;
      if (w.what === 'tree' && t === w.t) tankHit(end, a, g.dmg * b.mul);
      if (w.what && far < 120 && !(w.box && w.box[4] < -9e3)) fx.impact(end, w.what === 'ground' ? UP : _n.copy(d).negate(), w.what, w.mat, w.box); // not on what this shot broke
      if (w.what !== 'wall' || t !== w.t || b.pierced) return true;
      const thick = thickness(end, d), left = piercing(g, thick), step = t + thick + 0.02;
      if (!left) return true;
      p.addScaledVector(d, step); b.gone += step; len -= step; b.mul *= left; b.pierced = true;
      if (far < 120 && !(w.box[4] < -9e3)) fx.impact(_be.copy(p), d, 'wall', w.mat, w.box); // out of the far side
      if (len <= 0) return false;
    }
    p.addScaledVector(d, len); b.gone += len;
    return b.gone >= g.range * 1.6 || p.y < -5;
  }
  function shatter(v, broke, at, d) { // a helmet or a plate that gives way: bits fly and it is heard
    if (!broke.length) return;
    if (v.near) { fx.armorBreak(at, _n.copy(d).negate()); fx.play('crunch', at, 0.8, { far: 10, rate: 1.4 }); fx.play('clink', at, 0.9, { far: 10 }); }
    if (v === me) { ui.broke?.(broke); fx.play('crunch', null, 0.7, { rate: 1.3 }); ui.toast(gearName(broke[0].kind, broke[0].lv) + ' broke'); }
  }
  function hurt(v, by, n, d, at, head, kind, through = 0) { // through: the part that armor does not stop
    if (v.state === 'ride' && v.ride.T.gun !== undefined && v.seat < 2) return; // shut inside the armour
    const s = v.s;
    let flesh = n;
    if (v.state === 'down') v.downHp -= n;
    else {
      const hit = absorb(v, n * (1 - through), head);
      flesh = hit.flesh + n * through; v.hp -= flesh;
      shatter(v, hit.broke, at, d);
    }
    const stopped = n - flesh > flesh;
    v.hurtT = 0; s.hit(d, head);
    if (at.distanceTo(cam.position) < 120) { if (!stopped) fx.hurt(at, d, s.pos.y, head); else fx.impact(at, _n.copy(d).negate(), 'wall'); fx.play('hit', at, 0.6, { far: 8 }); }
    if (v.bot && by && (!v.bot.target || !v.bot.vis)) { v.bot.target = by; v.bot.react = 0.15 + rnd() * 0.25; v.bot.seenAt.copy(by.s.pos); v.bot.lost = 0; v.bot.track = 0; }
    if (v === me && by) ui.hurt(Math.atan2(by.s.pos.x - me.s.pos.x, by.s.pos.z - me.s.pos.z), n);
    const dead = v.state === 'down' ? v.downHp <= 0 : v.hp <= 0;
    if (by === me) { ui.marker(head, dead, stopped); fx.play(dead ? 'kill' : 'marker', null, 0.5, { rate: 1 }); }
    if (!dead) return;
    if (v.state === 'ground' && squad && !v.inJail && agents.some(m => m.team === v.team && m !== v && upright(m))) down(v, by, kind);
    else kill(v, by, d, kind);
  }
  function down(v, by, kind) {
    Object.assign(v, { state: 'down', downHp: 100, timer: 30, hp: 0, downBy: by, revive: 0 });
    Object.assign(v.s, { mode: 'down', reload: null, act: null });
    if (v.bot) v.bot.target = null;
    ui.feed({ by: by?.name ?? (kind === 'Drowned' ? 'The water' : 'The zone'), gun: GUNS[kind]?.name ?? kind, victim: v.name, mine: by === me || v === me, mate: v.team === me.team, down: true });
  }
  function unseat(a) { // the dead let go of their seat, or the engine runs on for ever
    if (a.state === 'ride') { a.ride.crew[a.seat] = null; a.ride = null; a.s.wheel = null; }
    else if (a.state === 'ship') G.ship.crew[a.seat] = null;
    else return;
    a.s.pos.y = ground(a.s.pos.x, a.s.pos.z);
  }
  function kill(v, by, d, kind) {
    unseat(v);
    Object.assign(v, { state: 'dead', timer: 0, hp: 0, killedBy: by });
    v.s.die(d ?? null);
    if (by && by !== v) { by.kills++; if (!M.br) G.score[by.team]++; }
    ui.feed({ by: by?.name ?? (kind === 'Drowned' ? 'The water' : 'The zone'), gun: GUNS[kind]?.name ?? kind, victim: v.name, mine: by === me || v === me, mate: v.team === me.team });
    if (v.inJail) return duelOver(v);
    dropLoot(v);
    if (v.near) fx.pool(v.s.pos);
    if (squad && !agents.some(a => a.team === v.team && upright(a))) for (const a of agents) if (a.team === v.team && a.state === 'down') kill(a, a.downBy, null, null);
  }

  // ---------- blasts: grenades, the gunship, fuel tanks ----------
  const SIDEWAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]], _se = new V(), _sd = new V(), _sp = new V();
  function explode(at, { r = 7, dmg = 140, by = null, kind = 'Grenade', size = 1, face = null } = {}) {
    gear.blast(at, r);
    const dc = at.distanceTo(cam.position);
    if (dc < 450) fx.blast(at, size, ground(at.x, at.z));
    fx.play(size < 0.7 ? 'pop' : 'blast', at, size < 0.7 ? 1 : 1.6, { far: 40, echo: 1.2, delay: true });
    if (dc > 80) fx.play('rumble', at, size, { far: 400, delay: true });
    if (me.state !== 'plane') { ui.shake(clamp(3 * size - dc / 12, 0, 3)); if (dc < r * 1.3) fx.deafen(1.5 + 2 * (1 - dc / (r * 1.3))); }
    for (const v of agents) {
      if (!ALIVE.has(v.state) || v.state === 'ship' || v.inJail) continue;
      if (v.bot && v.s.pos.distanceToSquared(at) < 3600) v.bot.heard = true;
      const c = chestOf(v, new V()), dir = new V().subVectors(c, at), d = dir.length();
      if (d > r || (by && v !== by && v.team === by.team)) continue; // your own side is safe, but not you
      dir.divideScalar(d || 1);
      if (face && dir.x * face.x + dir.z * face.z < 0.3) continue; // it only throws forward
      if (d > 0.6 && !clear(world, at, c)) continue; // behind a wall
      const k = 1 - d / r;
      shatter(v, strip(v, dmg * k), c, dir); // blasts break plates
      if (v.state === 'ground') { v.p.vx += dir.x * 10 * k; v.p.vz += dir.z * 10 * k; v.p.vy = Math.max(v.p.vy, 6 * k); v.p.grounded = false; }
      hurt(v, by, dmg * k, dir, c, false, kind);
      if (v.state === 'dead') v.s.fling(new V(dir.x * 9 * k, 3 + 5 * k, dir.z * 9 * k));
    }
    G.horde?.blast(at, r, dmg, by, face);
    from.copy(at); blown = true;
    world.blast(at, r * 0.7); blown = false;
    if (dc < 120) for (const [x, z] of SIDEWAYS) for (const h of [0.3, 1.5]) { // soot and pits on the walls it reaches
      const o = _se.set(at.x, at.y + h, at.z), reach = r * 0.6, hit = world.ray(o, _sd.set(x, 0, z), reach);
      if (hit.what === 'wall') fx.scar(_sp.copy(o).addScaledVector(_sd, hit.t), hit.box, size * (1 - 0.6 * hit.t / reach) * (h > 1 ? 0.7 : 1));
    }
    for (const t of G.tanks) if (t.hp > 0 && Math.hypot(at.x - t.x, at.z - t.z) < r + t.r) { t.hp -= dmg * 2; if (t.hp <= 0) blowTank(t, by); }
    const S = G.ship;
    if (S && S.wait <= 0) { const d = at.distanceTo(S.pos) - 6; if (d < r) shipHurt(dmg * (1 - Math.max(0, d) / r), by); }
    for (const R of G.rides) if (!R.dead) { const d = at.distanceTo(R.pos) - 2; if (d < r) rideHurt(R, dmg * 2.2 * (1 - Math.max(0, d) / r), by); }
  }

  // ---------- grenades: thrown, they bounce, then blow up, smoke or stun ----------
  function nextNade(a) { const ks = Object.keys(NADES), i = ks.indexOf(a.nk); for (let j = 1; j <= ks.length; j++) { const k = ks[(i + j) % ks.length]; if (a.nades[k] > 0) return k; } return a.nk; }
  function toss(a, aim, nk = a.nk) { // where a grenade leaves the hand and how fast
    const eye = eyeOf(a, new V()), o = eye.clone(), d = new V(), p = aim ? Math.asin(clamp(aim.y, -1, 1)) : a.bot.throwPitch, low = lowThrow(a, aim), fx_ = Math.sin(a.yaw), fz = Math.cos(a.yaw);
    if (aim) d.copy(aim).add(_u.set(0, 0.15, 0)).normalize();
    else d.set(fx_ * Math.cos(p), Math.sin(p), fz * Math.cos(p));
    o.x += fx_ * 0.45 - fz * 0.08; o.z += fz * 0.45 + fx_ * 0.08; o.y += low ? -0.7 : 0.3;
    keepIn(world, eye, _u.copy(o), 0.07); o.copy(_u); // not started on the far side of a door or a thin wall
    // the higher you look, the harder you throw (rocks and pans go hard even when level); running adds to it
    const speed = aim ? lerp(NADES[nk].thrown && !low ? 16 : 9, TOP, clamp((p + 0.25) / 0.7, 0, 1)) * hardest(a, nk) / TOP : Math.min(a.bot.throwV, hardest(a, nk));
    return { o, vel: d.multiplyScalar(speed).add(_u.set(a.p.vx * 0.5, 0, a.p.vz * 0.5)) };
  }
  function launch(a, nk, aim, t = 0) {
    const { o, vel } = toss(a, aim, nk);
    const mesh = nadeMesh(nk); mesh.position.copy(o); scene.add(mesh);
    G.nades.push({ nk, by: a, pos: mesh.position, vel, t, mesh, rest: false });
    if (a.near) fx.play('toss', a.s.pos, 0.5, { far: 6 });
  }
  // the pin is out from the click that readies it: thrown, put back, or gone off where it is
  function pull(a) {
    a.nades[a.nk]--; a.cook = { nk: a.nk, t: 0 };
    if (a.near) fx.play('pin', a.s.pos, 0.5, { far: 5 });
  }
  function cookTick(a, dt, c) {
    const k = a.cook, late = (k.t += dt) >= NADE_FUSE, fallen = a.state === 'dead' || a.state === 'down';
    if (late || fallen) return letGo(a, late && !fallen);
    const busy = a.swim || a.climb || !(a.state === 'ground' || (a.state === 'ride' && a.seat > 0));
    if (!busy && (a.s.act?.kind === 'throw' || (!a.bot && !c.unpin))) return;
    a.nades[k.nk]++; a.cook = null; // the pin goes back in
    if (a.s.act?.kind === 'throw') a.s.act = null;
    if (!a.nades[a.nk]) a.nk = k.nk;
    if (a.near) fx.play('pin', a.s.pos, 0.3, { far: 5, rate: 0.8 });
  }
  function letGo(a, inHand) { // it drops where its holder is, or time is up with it still in the hand
    const { nk, t } = a.cook, mesh = nadeMesh(nk);
    a.cook = null;
    if (a.s.act?.kind === 'throw') a.s.act = null;
    mesh.position.copy(a.s.pos).y += 1.1; scene.add(mesh);
    G.nades.push({ nk, by: a, pos: mesh.position, vel: new V(), t, mesh, rest: inHand });
    if (!inHand) return;
    const at = chestOf(a, new V()), sting = (n, kind) => hurt(a, a, n, _d.set(0, -1, 0), at, false, kind, 1); // armor is no help against what you hold
    if (nk === 'fire') { a.burn = { t: BURN.every, left: 8, by: a, kind: 'Incendiary' }; sting(60, 'Incendiary'); }
    if (nk === 'smoke') sting(15, 'Smoke');
  }
  function flyNade(n, dt, loud) { // one step of a grenade's flight
    const p = n.pos, v = n.vel;
    const oy = p.y, hs = Math.hypot(v.x, v.z) * dt;
    v.y -= FALL * dt;
    const h = hs > 1e-4 ? world.ray(p, _u.set(v.x, 0, v.z).normalize(), hs + 0.07) : null;
    if (h && h.what && h.what !== 'ground' && h.t < hs + 0.07) { // off a wall or a tree
      n.hit ??= p.clone();
      if (world.ray(p, _r.set(Math.sign(v.x) || 1, 0, 0), 0.35).t < 0.35) v.x *= -0.45; else v.z *= -0.45;
      if (loud && p.distanceTo(cam.position) < 60) fx.play('clink', p, 0.7, { far: 8 });
    } else { p.x += v.x * dt; p.z += v.z * dt; }
    if (v.y > 0 && world.ray(p, UP, v.y * dt + 0.07).what === 'wall') v.y *= -0.3; // a ceiling
    p.y += v.y * dt;
    const at = (x, z) => Math.max(world.floor(x, z, oy + 0.3), -1.3), fl = at(p.x, p.z) + 0.06;
    if (p.y <= fl) {
      p.y = fl; n.hit ??= p.clone();
      let gx = (at(p.x + 0.25, p.z) - at(p.x - 0.25, p.z)) * 2, gz = (at(p.x, p.z + 0.25) - at(p.x, p.z - 0.25)) * 2;
      if (Math.hypot(gx, gz) > 1.2) gx = gz = 0; // an edge, not a slope
      const up = _r.set(-gx, 1, -gz).normalize(), into = v.dot(up);
      v.addScaledVector(up, -into);
      if (into < -2.5) { // it bounces, and loses most of its way
        v.multiplyScalar(0.45).addScaledVector(up, -into * 0.3);
        if (loud && p.distanceTo(cam.position) < 60) fx.play('clink', p, 0.6, { far: 8 });
      } else { // it rolls, downhill on a slope
        v.multiplyScalar(Math.exp(-dt * HEFT[n.nk][1]));
        if (v.lengthSq() < 0.25 && Math.hypot(gx, gz) < 0.35) n.rest = true;
      }
    }
  }
  function nadesTick(dt) {
    for (let k = G.nades.length - 1; k >= 0; k--) {
      const n = G.nades[k], p = n.pos, v = n.vel, N = NADES[n.nk];
      n.t += dt;
      if (N.thrown) {
        const from = p.clone();
        flyNade(n, dt, true);
        n.mesh.rotation.x += dt * 9; n.mesh.rotation.y += dt * 7;
        const hit = thrownHit(n, from);
        if (hit || n.rest || n.t > N.fuse) { // then it lies there
          addItem('nade', p.x, Math.max(world.floor(p.x, p.z, p.y + 0.3), -1.3), p.z, { nk: n.nk, life: 90 });
          scene.remove(n.mesh); G.nades.splice(k, 1);
        }
        continue;
      }
      if (!n.rest) {
        flyNade(n, dt, true);
        n.mesh.rotation.x += dt * 9; n.mesh.rotation.z += dt * 5;
      }
      if (n.t < N.fuse) continue;
      if (n.nk === 'frag') { explode(new V(p.x, p.y + 0.25, p.z), { by: n.by, kind: 'Grenade' }); scene.remove(n.mesh); G.nades.splice(k, 1); continue; }
      if (n.nk === 'stun') { stun(new V(p.x, p.y + 0.3, p.z), n.by); scene.remove(n.mesh); G.nades.splice(k, 1); continue; }
      if (n.nk === 'flash') { flash(new V(p.x, p.y + 0.3, p.z), n.by); scene.remove(n.mesh); G.nades.splice(k, 1); continue; }
      if (n.nk === 'fire') { ignite(p, n.by); scene.remove(n.mesh); G.nades.splice(k, 1); continue; }
      if (!n.cloud) { n.cloud = { x: p.x, y: p.y + 1.5, z: p.z, r: 0 }; G.smokes.push(n.cloud); n.emit = 0; n.hiss = 0; }
      const e = n.t - N.fuse, cl = n.cloud;
      cl.r = Math.min(11, 1 + e * 2.5); cl.a = clamp((45 - e) / 12, 0, 1); // it thins away, it does not shrink
      if (e < 20 && (n.emit -= dt) <= 0 && p.distanceTo(cam.position) < 350) { n.emit = 0.6; fx.smoke(_r.set(p.x, p.y + 0.2, p.z), 0xb8b8b0, 0.35); } // the can spits; the cloud itself is drawn from G.smokes
      if (e < 15 && (n.hiss -= dt) <= 0) { n.hiss = 2; fx.play('hiss', p, 0.6, { far: 10 }); }
      if (e > 45) { G.smokes.splice(G.smokes.indexOf(cl), 1); scene.remove(n.mesh); G.nades.splice(k, 1); }
    }
  }
  function ignite(p, by) { // a burning patch: it stays a while and hurts whoever stands in it
    fx.play('pop', p, 0.9, { far: 30 });
    for (let k = 0; k < 4; k++) { // the middle one does the harm, the rest spread the look
      const x = p.x + (k ? Math.cos(k * 2.1) * 2.4 : 0), z = p.z + (k ? Math.sin(k * 2.1) * 2.4 : 0);
      if (k && world.ray(_r.set(p.x, p.y + 0.4, p.z), _u.set(x - p.x, 0, z - p.z).normalize(), 2.4).t < 2.3) continue; // not through walls
      G.fires.push({ x, z, y: world.floor(x, z, p.y + 0.5), r: k ? 1.6 : 3.8, t: 9, by, emit: 0, loud: !k, kind: 'Incendiary', walls: true });
    }
  }
  function smoked(e, c) { // a smoke cloud between two points
    for (const m of G.smokes) {
      if (m.r < 0.5 || m.a < 0.4) continue; // thin smoke hides nothing
      const dx = c.x - e.x, dy = c.y - e.y, dz = c.z - e.z, l2 = dx * dx + dy * dy + dz * dz || 1, t = clamp(((m.x - e.x) * dx + (m.y - e.y) * dy + (m.z - e.z) * dz) / l2, 0, 1);
      if ((e.x + dx * t - m.x) ** 2 + (e.y + dy * t - m.y) ** 2 + (e.z + dz * t - m.z) ** 2 < m.r * m.r) return true;
    }
    return false;
  }
  function inSight(at, far, f) { // everyone near enough to see a grenade go off
    for (const v of agents) {
      if (!ALIVE.has(v.state) || v.inJail || v.state === 'fall' || v.state === 'chute' || v.state === 'ship') continue;
      const e = eyeOf(v, new V()), dir = new V().subVectors(at, e), d = dir.length();
      if (d > far) continue;
      dir.divideScalar(d || 1);
      if (d > 0.6 && !clear(world, e, at)) continue;
      f(v, 1 - d / far, dir);
    }
  }
  const spotted = (v, by) => { if (by && v.team !== by.team) { v.bot.target = by; v.bot.seenAt.copy(by.s.pos); } };
  function stun(at, by) { // a dull thump: those caught by it stagger and move slowly
    fx.play('pop', at, 1.6, { far: 25, echo: 0.8 });
    if (at.distanceTo(cam.position) < 300) fx.bang(at);
    G.horde?.stun(at, 4);
    inSight(at, 11, (v, near) => {
      const t = 2 + 3.5 * near;
      v.slow = Math.max(v.slow ?? 0, t);
      if (v === me) { ui.shake(2.5); fx.deafen(t * 0.4); ui.toast('Stunned: you move slowly'); }
      else if (v.bot) { spotted(v, by); v.bot.track = 0; v.bot.react = Math.max(v.bot.react, 0.6); }
    });
  }
  function flash(at, by) { // a white flash and a bang: those who see it are blind and deaf for a while
    fx.play('bang', at, 1.4, { far: 25, echo: 0.8 });
    if (at.distanceTo(cam.position) < 300) fx.bang(at);
    G.horde?.stun(at, 4);
    inSight(at, 16, (v, near, dir) => {
      const look = v === me ? cam.getWorldDirection(new V()) : new V(Math.sin(v.yaw), 0, Math.cos(v.yaw)), t = 0.5 + 4.5 * near * (0.35 + 0.65 * Math.max(0, look.dot(dir)));
      if (v === me) { ui.flash(t); fx.deafen(t + 1.5, 160); }
      else if (v.bot) { v.bot.stun = Math.max(v.bot.stun, t); spotted(v, by); }
    });
  }

  // ---------- the airfield: fuel tanks, the tower and the gunship ----------
  const F = world.field, TRIMMAT = new THREE.MeshLambertMaterial({ color: 0x6c7072 }), TANKMAT = [new THREE.MeshLambertMaterial({ color: 0xd6d6d0 }), new THREE.MeshLambertMaterial({ color: 0xb03a2e }), new THREE.MeshLambertMaterial({ color: 0x2a2622 })];
  G.tanks = (F?.tanks ?? []).map(t => {
    const mesh = new THREE.Group(), body = new THREE.Mesh(new THREE.CylinderGeometry(t.r, t.r, t.h, 16).translate(0, t.h / 2, 0), TANKMAT[0]), band = new THREE.Mesh(new THREE.CylinderGeometry(t.r + 0.03, t.r + 0.03, 0.8, 16).translate(0, t.h * 0.6, 0), TANKMAT[1]);
    body.castShadow = true; mesh.add(body, band, new THREE.Mesh(fuelTank(t.r, t.h), TRIMMAT)); mesh.position.set(t.x, t.y, t.z); scene.add(mesh);
    return { ...t, hp: 250, mesh };
  });
  function tankHit(end, by, n) {
    for (const t of G.tanks) if (t.hp > 0 && Math.hypot(end.x - t.x, end.z - t.z) < t.r + 0.3 && end.y >= t.y - 0.2 && end.y <= t.y + t.h + 0.3) { t.hp -= n; if (t.hp <= 0) blowTank(t, by); return true; }
    return false;
  }
  function blowTank(t, by) {
    t.hp = 0; t.mesh.children.forEach(m => { m.material = TANKMAT[2]; }); t.mesh.scale.y = 0.55;
    G.later.push({ t: 0.05, at: new V(t.x, t.y + 3, t.z), r: 14, dmg: 160, size: 2.5, kind: 'Fuel tank', by });
    for (let k = 0; k < 4; k++) G.fires.push({ x: t.x + Math.cos(k * 1.6) * 5, z: t.z + Math.sin(k * 1.6) * 5, y: t.y, r: 3.5, t: 8, by, emit: 0, loud: !k });
  }
  const lean = Q.vis < 150; // the low graphics setting: plainer vehicles
  const S = G.ship = F && !M.cls && !M.noShip ? { // no gunship where only one kind of weapon is allowed
    mesh: makeShip(lean), stage: 0, burn: 0, by: null, pos: new V(), vel: new V(), yaw: 0, hp: 0, fuel: 0, team: -1, crew: [null, null, null, null], landed: true, wait: 0, alarm: 0, taking: null, takeT: 0, open: 0, ammo: {}, bomb: 'napalm', cool: [0, 0, 0, 0], hull: HULL.map(() => new V()), smoke: 0 } : null;
  if (S) { scene.add(S.mesh); S.mesh.traverse(m => { if (m.isMesh) m.userData.paint = m.material; }); park(); }
  function park() { // a new gunship waits on the apron, locked until someone takes the tower
    S.mesh.traverse(m => { if (m.isMesh) m.material = m.userData.paint; }); wear(S.mesh, 0); S.mesh.userData.props.visible = true;
    Object.assign(S, { stage: 0, burn: 0, by: null, smoke: 0, flares: 3, flareT: 0, hp: 1500, fuel: 90, team: -1, landed: true, wait: 0, taking: null, takeT: 0, open: 0, ammo: { napalm: 4, cluster: 2 }, bomb: 'napalm', flew: false });
    S.pos.set(F.park.x, F.park.y + 2.6, F.park.z); S.vel.set(0, 0, 0); S.yaw = Math.PI / 2; S.crew.fill(null); S.mesh.visible = true;
  }
  const shipPoint = (l, o) => o.set(l[0], l[1], l[2]).applyEuler(S.mesh.rotation).add(S.pos);
  // light smoke, heavy dark smoke, then fire; the dents and broken glass follow (V is a ride or the gunship)
  function ail(V, max, at, dt, size) {
    const st = stage(V.hp, max);
    if (st !== V.stage) { if (st > 1 && V.stage < 2) fx.shards(at); wear(V.mesh, V.stage = st); }
    if (!st || at.distanceTo(cam.position) > 500) return;
    if ((V.smoke -= dt) <= 0) V.smoke = fx.engineSmoke(at, st, size);
    if (st === 3 && (V.crackle = (V.crackle ?? 0) - dt) <= 0) { V.crackle = 1.8; fx.play('fire', at, 0.8, { far: 18 }); }
  }
  function hullHit(o, d, max) {
    if (!S || S.wait > 0) return null;
    const ex = S.pos.x - o.x, ey = S.pos.y - o.y, ez = S.pos.z - o.z, al = ex * d.x + ey * d.y + ez * d.z;
    if (al < -25 || al > max + 25 || ex * ex + ey * ey + ez * ez - al * al > 625) return null;
    let best = null;
    HULL.forEach((h, i) => { const c = S.hull[i], t = sphere(o, d, c.x, c.y, c.z, h[3]); if (t !== null && t < max && (best === null || t < best)) best = t; });
    return best;
  }
  function shipHurt(n, by) {
    if (!S || S.wait > 0 || S.hp <= 0 || (by && by.team === S.team)) return;
    S.hp = Math.max(0, S.hp - n);
    if (by === me) { ui.marker(false, S.hp <= 0, false); fx.play(S.hp <= 0 ? 'kill' : 'marker', null, 0.5, { rate: 1 }); }
    if (S.crew.includes(me)) ui.shake(Math.min(1, n / 60));
    if (S.hp <= 0) { S.burn = FUSE + 1; S.by = by; if (S.crew.includes(me)) ui.banner('On fire: get out!', 4); }
  }
  function wreck(by) { // it blows up, and no one aboard lives; what is left falls and burns
    explode(S.pos.clone(), { r: 12, dmg: 120, by, kind: 'Gunship', size: 3 });
    for (const a of S.crew) if (a) { const x = a.s.pos.x, z = a.s.pos.z; a.s.pos.set(x, ground(x, z), z); a.state = 'ground'; kill(a, by, null, 'Gunship'); }
    if (S.crew.includes(me) || S.pos.distanceTo(cam.position) < 600) ui.banner('The gunship is down', 3);
    S.crew.fill(null); S.wait = 180; S.team = -1;
    wear(S.mesh, S.stage = 4); S.mesh.traverse(m => { if (m.isMesh) m.material = BURNT; }); S.mesh.userData.discs.visible = false;
    G.fires.push({ x: S.pos.x, z: S.pos.z, y: ground(S.pos.x, S.pos.z), r: 6, t: 14, by, emit: 0, loud: true });
  }
  function wreckage(dt) { // the burnt hull lies where it came down for a minute
    if (!S.mesh.visible) return;
    if (S.wait < 120) { S.mesh.visible = false; return; }
    const low = ground(S.pos.x, S.pos.z) + 1.9; // on its belly, the wheels gone under
    if (S.pos.y > low) { S.vel.y -= 9.8 * dt; S.pos.addScaledVector(S.vel, dt); S.mesh.rotation.x += dt * 0.12; }
    if (S.pos.y <= low) { S.pos.y = low; S.vel.set(0, 0, 0); S.mesh.rotation.set(-0.02, S.yaw, 0.09, 'YXZ'); }
    S.mesh.position.copy(S.pos);
    if ((S.smoke -= dt) <= 0 && S.pos.distanceTo(cam.position) < 500) S.smoke = fx.engineSmoke(shipPoint(ENGINE, _r), 4, 2.5);
  }
  function board(a) {
    const k = S.crew.indexOf(null);
    if (k < 0 || S.hp <= 0) return;
    S.crew[k] = a; Object.assign(a, { state: 'ship', seat: k }); a.s.reload = a.s.act = null;
    if (a === me) { ui.toast(SEATS[k]); ui.seat?.(k); }
  }
  function leaveShip(a) {
    S.crew[a.seat] = null;
    const side = new V(Math.cos(S.yaw), 0, -Math.sin(S.yaw)), p = a.s.pos;
    if (S.landed) { p.copy(S.pos).addScaledVector(side, -4); place(a, p.x, p.z); a.state = 'ground'; a.s.mode = 'stand'; Object.assign(a.p, { vx: 0, vz: 0, vy: 0, grounded: true }); }
    else { shipPoint(SEAT_AT[3], p); p.y -= 3; Object.assign(a, { state: 'fall', cut: false }); a.s.mode = 'fall'; a.s.placed = false; Object.assign(a.p, { vx: S.vel.x * 0.5, vz: S.vel.z * 0.5, vy: 0, grounded: false }); }
    if (!S.crew.some(Boolean) && !S.landed) S.open = 0;
  }
  function crewTick(a, dt, c) {
    const k = a.seat;
    shipPoint(SEAT_AT[k], a.s.pos); a.s.pos.y -= 1.5; a.s.vel.set(0, 0, 0);
    if (c.usePressed) return leaveShip(a);
    const want = c.swap || c.seat ? [1, 2, 3, 0].map(j => (k + j) % 4).find(j => !S.crew[j]) ?? -1 : c.slot >= 0 ? c.slot : c.nadeNext ? 2 : c.plate ? 3 : -1;
    if (want >= 0 && want !== k && !S.crew[want]) { S.crew[k] = null; S.crew[want] = a; a.seat = want; if (a === me) { ui.toast(SEATS[want]); ui.seat?.(want); } return; }
    if (k === 3 && c.reload) S.bomb = S.bomb === 'napalm' ? 'cluster' : 'napalm';
    if ((S.cool[k] -= dt) > 0 || !c.fire) return;
    const from = shipPoint(GUN_AT[k], new V());
    if (k === 3) {
      if (S.ammo[S.bomb] <= 0) { if (a === me) ui.toast('No ' + (S.bomb === 'napalm' ? 'napalm' : 'cluster bombs') + ' left'); S.cool[k] = 0.5; return; }
      S.ammo[S.bomb]--; S.cool[k] = S.bomb === 'napalm' ? 1.5 : 3;
      const mesh = new THREE.Mesh(BOMB, TANKMAT[2]); mesh.position.copy(from); scene.add(mesh);
      G.bombs.push({ kind: S.bomb, by: a, pos: mesh.position, vel: S.vel.clone(), mesh });
      fx.play('toss', from, 0.8, { far: 20 });
      return;
    }
    S.cool[k] = k ? 0.25 : 0.35;
    const o = a === me ? c.aimO : from, d = a === me ? c.aimD : _d.set(Math.sin(a.yaw) * Math.cos(a.pitch), Math.sin(a.pitch), Math.cos(a.yaw) * Math.cos(a.pitch));
    const w = world.ray(o, d, 800);
    let t = w.t, victim = null;
    for (const b of agents) { if (b.team === a.team || !ALIVE.has(b.state) || b.state === 'ship' || b.inJail) continue; const h = hitTest(b, o, d, t); if (h) { t = h.t; victim = b; } }
    const end = o.clone().addScaledVector(d, t);
    if (victim) hurt(victim, a, 60, d, end, false, 'Gunship');
    if (w.what === 'tree' && t === w.t) tankHit(end, a, 120);
    if (t < 799) explode(end, { r: 4, dmg: 70, by: a, kind: 'Gunship', size: 0.45 });
    fx.tracer(from, end); fx.play('sniper', from, 1, { far: 60, echo: 1, shot: true });
  }
  function shipTick(dt, pc) {
    if (S.wait > 0) { if ((S.wait -= dt) <= 0) park(); else wreckage(dt); return; }
    const down = S.hp <= 0; // on fire: no engines, no lift
    let holder = null; // the tower: hold the desk for 8 s, and everyone hears the alarm
    if (!down && S.landed && !S.crew.some(Boolean)) for (const a of agents) if (a.using && a.state === 'ground' && a.team !== S.team && Math.hypot(a.s.pos.x - F.desk.x, a.s.pos.z - F.desk.z) < 1.8 && Math.abs(a.s.pos.y - F.desk.y) < 1.2) { holder = a; break; }
    if (holder) {
      if (S.taking !== holder) { S.taking = holder; S.takeT = 0; }
      S.alarm = 1;
      if ((S.takeT += dt) >= 8) {
        Object.assign(S, { team: holder.team, taking: null, takeT: 0, open: 60 });
        ui.banner(holder.team === me.team ? 'The gunship is yours: get in on the airfield' : 'Enemies took the tower: the gunship will fly', 4);
      }
    } else { S.taking = null; S.takeT = 0; }
    S.alarm = Math.max(0, S.alarm - dt);
    fx.loop('alarm', S.alarm > 0 ? 0.25 : 0);
    if (S.team >= 0 && S.landed && !S.flew && !S.crew.some(Boolean) && (S.open -= dt) <= 0) S.team = -1; // no one came: it locks again
    const P = S.crew[0], c = P ? (P === me ? pc : P.c) : null, fuel = S.fuel > 0 && !down;
    let tx = 0, tz = 0, ty = fuel ? 0 : down ? -9 : -6;
    if (down && !S.landed) S.yaw += dt * 0.35;
    if (c && fuel) {
      S.yaw += wrap(P.yaw - S.yaw) * Math.min(1, dt * 1.5);
      const top = S.landed ? 6 : c.run ? 55 : 38;
      tx = c.mx * top; tz = c.mz * top; ty = (c.up ? 12 : 0) - (c.down ? 10 : 0);
    }
    S.vel.x += (tx - S.vel.x) * Math.min(1, dt * 0.8); S.vel.z += (tz - S.vel.z) * Math.min(1, dt * 0.8); S.vel.y += (ty - S.vel.y) * Math.min(1, dt * 1.5);
    S.pos.addScaledVector(S.vel, dt);
    S.pos.x = clamp(S.pos.x, -HALF + 60, HALF - 60); S.pos.z = clamp(S.pos.z, -HALF + 60, HALF - 60);
    const g = ground(S.pos.x, S.pos.z) + 2.6;
    S.pos.y = clamp(S.pos.y, g, g + 300);
    S.landed = S.pos.y - g < 0.05;
    if (S.landed) { S.vel.y = Math.max(0, S.vel.y); if (!fuel && !down) { for (const a of S.crew) if (a) leaveShip(a); S.mesh.visible = false; S.wait = 180; S.team = -1; return; } }
    else if (fuel) { S.fuel -= dt; S.flew = true; if (S.fuel <= 0 && S.crew.includes(me)) ui.banner('Out of fuel: the gunship comes down', 3); else if (S.fuel <= 15 && S.fuel + dt > 15 && S.crew.includes(me)) ui.toast('Fuel low: 15 s'); }
    const fwd = Math.sin(S.yaw) * S.vel.x + Math.cos(S.yaw) * S.vel.z, side = Math.cos(S.yaw) * S.vel.x - Math.sin(S.yaw) * S.vel.z;
    S.mesh.position.copy(S.pos); S.mesh.rotation.set(-fwd * 0.004, S.yaw, -side * 0.012, 'YXZ');
    HULL.forEach((h, i) => shipPoint(h, S.hull[i]));
    spinProps(S.mesh, !down && (S.crew.some(Boolean) || !S.landed) ? dt * 45 : 0);
    ail(S, 1500, shipPoint(ENGINE, _r), dt, 2.2);
    if (down) { G.burning.push({ x: S.pos.x, y: S.pos.y - 2.6, z: S.pos.z, r: 13 }); if ((S.burn -= dt) <= 0) wreck(S.by); }
  }
  // ---------- cars and helicopters: anyone can get in; the first seat drives, the others can shoot ----------
  G.rides = [];
  {
    const spot = (kind, x, z, yaw) => {
      const h = world.height(x, z);
      if (h < 1 || Math.abs(world.height(x + 3, z) - h) + Math.abs(world.height(x, z + 3) - h) > 1.6) return false;
      if (kind === 'car' && [10, 20, 30, 40].some(d => world.height(x + Math.sin(yaw) * d, z + Math.cos(yaw) * d) < 0.5)) yaw += Math.PI; // facing land, not the sea
      const R = makeRide(kind, x, world.floor(x, z, h + 3), z, yaw, G.rides.length, lean); G.rides.push(R); scene.add(R.mesh); return true;
    };
    for (const [ax, az, bx, bz] of M.noRides ? [] : world.roads) for (const [x0, z0, x1, z1] of [[ax, az, bx, bz], [bx, bz, ax, az]]) { // a car by the road out of each town
      const l = Math.hypot(x1 - x0, z1 - z0), t = world.towns.find(t => Math.hypot(t.x - x0, t.z - z0) < 1), k = Math.min(0.4, ((t?.r ?? 25) + 12) / l), ux = (x1 - x0) / l, uz = (z1 - z0) / l;
      if (!t) continue; // a bend in the road, at a bridge
      spot('car', x0 + ux * l * k + uz * 2.4, z0 + uz * l * k - ux * 2.4, Math.atan2(ux, uz)); // in the lane: the trees start 6 m from the middle of the road
    }
    if (F && !M.cls && !M.zombie) for (const hx of [F.x - 125, F.x - 80]) addItem('gun', hx, F.y, F.z + 48, { gun: 'launcher' }); // one in each hangar
    if (F && !M.noRides) { spot('heli', F.park.x - 45, F.park.z, Math.PI / 2); spot('heli', F.park.x - 80, F.park.z, Math.PI / 2); spot('car', F.park.x + 30, F.park.z - 16, 0); spot('armor', F.park.x + 30, F.park.z - 30, 0); }
    const far = F && world.towns.reduce((a, b) => Math.hypot(b.x - F.x, b.z - F.z) > Math.hypot(a.x - F.x, a.z - F.z) ? b : a);
    if (far && !M.noRides) for (let k = 0; k < 8 && !spot('heli', far.x + Math.cos(k * 0.8) * (far.r + 18), far.z + Math.sin(k * 0.8) * (far.r + 18), k); k++);
    if (far && !M.noRides) for (let k = 0; k < 8 && !spot('armor', far.x + Math.cos(k * 0.8 + 3) * (far.r + 16), far.z + Math.sin(k * 0.8 + 3) * (far.r + 16), k); k++);
    for (const m of M.noRides ? [] : world.moorings) { const R = makeRide('boat', m.x, 0, m.z, m.yaw, G.rides.length, lean); G.rides.push(R); scene.add(R.mesh); }
  }
  const RIDE_KILL = { armor: 'Armoured car', car: 'Car', heli: 'Helicopter', boat: 'Boat' };
  function rideHit(o, d, max, own) { // the nearest body a bullet meets, below the windows
    let best = null;
    for (const R of G.rides) {
      if ((R.dead && !R.mesh.visible) || R === own) continue; // a wreck still stops bullets
      const ex = R.pos.x - o.x, ey = R.pos.y - o.y, ez = R.pos.z - o.z, al = ex * d.x + ey * d.y + ez * d.z;
      if (al < -8 || al > max + 8 || ex * ex + ey * ey + ez * ez - al * al > 64) continue;
      R.T.hull.forEach((h, i) => { const c = R.hull[i], t = sphere(o, d, c.x, c.y, c.z, h[3]); if (t !== null && t < (best?.t ?? max)) best = { R, t }; });
    }
    return best;
  }
  function rideHurt(R, n, by) {
    if (R.dead || R.hp <= 0 || n <= 0) return;
    n *= R.T.take ?? 1;
    const team = R.crew.find(Boolean)?.team;
    if (by && team !== undefined && by.team === team) return; // friends do no harm
    R.hp = Math.max(0, R.hp - n);
    if (by === me) { ui.marker(false, R.hp <= 0, false); fx.play(R.hp <= 0 ? 'kill' : 'marker', null, 0.4, { rate: 1 }); }
    if (R.crew.includes(me)) ui.shake(Math.min(1, n / 80));
    if (R.hp <= 0) { // on fire: a few seconds to get out; a helicopter in the air comes down
      R.burn = FUSE; R.by = by; R.going = R.kind === 'heli' && !R.landed;
      if (R.crew.includes(me)) ui.banner('On fire: get out!', 4);
    }
  }
  function wreckRide(R, by) { // it blows up, and no one aboard lives; the wreck burns, then a new one comes
    const kind = RIDE_KILL[R.kind];
    Object.assign(R, { dead: true, going: false, hp: 0, wait: 150, speed: 0, smoke: 0 });
    for (const a of R.crew) if (a) { R.crew[a.seat] = null; a.ride = null; a.s.wheel = null; a.s.vel.copy(R.vel); a.state = 'ground'; a.s.mode = 'stand'; kill(a, by, null, kind); }
    R.vel.set(0, 0, 0);
    burnOut(R);
    G.fires.push({ x: R.pos.x, z: R.pos.z, y: R.pos.y, r: 3, t: 14, by, emit: 0, loud: true });
    explode(new V(R.pos.x, R.pos.y + 1, R.pos.z), { r: 9, dmg: 110, by, kind, size: 2 });
  }
  function enter(a, R, from = 0) {
    const k = R.crew.indexOf(null, from);
    if (k < 0 || R.dead || R.hp <= 0) return;
    R.crew[k] = a; Object.assign(a, { state: 'ride', ride: R, seat: k }); Object.assign(a.s, { reload: null, act: null, mode: 'sit' });
    if (a === me) { ui.toast(R.T.seats[k]); if (!k) ui.face(R.yaw); }
    if (a.near) fx.play('pickup', a.s.pos, 0.4, { far: 6 });
  }
  function leaveRide(a) { // out of the door on your side; from a flying helicopter, a fall
    const R = a.ride, k = a.seat, s = a.s, side = R.T.seatAt[k][0] > 0 ? 1 : -1;
    R.crew[k] = null; a.ride = null; s.wheel = null; s.placed = false;
    const p = s.pos.copy(R.pos).add(_r.set(Math.cos(R.yaw) * side * 2.3, 0, -Math.sin(R.yaw) * side * 2.3));
    if (R.kind === 'boat') { // over whichever side has something to stand on, else into the water
      const at = k => [R.pos.x + Math.cos(R.yaw) * k, R.pos.z - Math.sin(R.yaw) * k], high = k => world.floor(...at(k), 2.2), k = high(2.3 * side) >= high(-2.3 * side) ? 2.3 * side : -2.3 * side;
      [p.x, p.z] = at(k); p.y = Math.max(high(k), -1.3); a.state = 'ground'; s.mode = 'stand'; Object.assign(a.p, { vx: R.vel.x * 0.3, vz: R.vel.z * 0.3, vy: 0, grounded: true });
      return;
    }
    if (R.kind === 'heli' && R.pos.y - ground(R.pos.x, R.pos.z) > 4) { p.y = R.pos.y; Object.assign(a, { state: 'fall', cut: false }); s.mode = 'fall'; Object.assign(a.p, { vx: R.vel.x * 0.6, vz: R.vel.z * 0.6, vy: 0, grounded: false }); }
    else { place(a, p.x, p.z); a.state = 'ground'; s.mode = 'stand'; Object.assign(a.p, { vx: R.vel.x * 0.3, vz: R.vel.z * 0.3, vy: 0, grounded: true }); }
  }
  function rideTick(a, dt, c) { // in a seat: it carries you; drivers drive, the others shoot, reload and plate up
    const R = a.ride, k = a.seat, s = a.s, T = R.T;
    ridePoint(R, T.seatAt[k], s.pos); s.pos.y -= 0.35; s.vel.set(0, 0, 0);
    Object.assign(s, { mode: 'sit', seatYaw: R.yaw + T.seatYaw[k], grounded: true, vy: 0, sprint: 0, slide: 0, crouch: 1 });
    s.wheel = k ? null : ridePoint(R, T.hands, s.wheel ?? new V());
    Object.assign(a, { sprinting: false, crouch: true }); a.p.grounded = true;
    if (c.usePressed) return leaveRide(a);
    if (c.seat) { // to the next free seat
      const j = [1, 2, 3].map(n => (k + n) % 4).find(n => !R.crew[n]);
      if (j !== undefined) { R.crew[k] = null; R.crew[j] = a; a.seat = j; s.wheel = null; if (a === me) { ui.toast(T.seats[j]); if (!j) ui.face(R.yaw); } }
      return;
    }
    Object.assign(s, { aimYaw: k ? a.yaw : R.yaw + clamp(wrap(a.yaw - R.yaw), -1.3, 1.3), aimPitch: k ? a.pitch : clamp(a.pitch, -0.5, 0.4) });
    s.ads += (+(c.aim && k > 0) - s.ads) * (1 - Math.exp(-dt * 8));
    if (T.gun !== undefined && k < 2) { if (k === 1 || !R.crew[1]) cannon(R, a, dt, c); return; }
    if (k) actions(a, dt, c);
  }
  function cannon(R, a, dt, c) { // the turret follows the aim; the driver works it while the gunner's seat is empty
    const o = a === me ? c.aimO : ridePoint(R, [0, 2.85, R.T.gun], new V()), d = a === me ? c.aimD : _d.set(Math.sin(a.yaw) * Math.cos(a.pitch), Math.sin(a.pitch), Math.cos(a.yaw) * Math.cos(a.pitch));
    const turn = Math.atan2(d.x, d.z) - R.yaw;
    for (const t of R.mesh.userData.turrets) t.rotation.y = turn;
    if ((R.cool -= dt) > 0 || !c.fire) return;
    if (!R.shells) { if (a === me) ui.toast('No shells left'); R.cool = 1; return; }
    R.shells--; R.cool = 2.2;
    let t = world.ray(o, d, 600).t;
    for (const b of agents) { if (b.team === a.team || !ALIVE.has(b.state) || b.inJail) continue; const h = hitTest(b, o, d, t); if (h) t = h.t; }
    t = rideHit(o, d, t, R)?.t ?? t;
    const end = o.clone().addScaledVector(d, t), from = ridePoint(R, [Math.sin(turn) * 4.7, 2.85, R.T.gun + Math.cos(turn) * 4.7], new V());
    if (t < 599) explode(end, { r: 5, dmg: 150, by: a, kind: 'Cannon', size: 0.9 });
    fx.tracer(from, end); fx.play('sniper', from, 1, { far: 80, echo: 1, shot: true });
    if (R.crew.includes(me)) ui.shake(0.3);
  }
  function bumpRides(p) { // people walk around them, not through
    for (const R of G.rides) {
      if ((R.dead && !R.mesh.visible) || Math.abs(R.pos.x - p.x) > 8 || Math.abs(R.pos.z - p.z) > 8 || Math.abs(p.y - R.pos.y) > 2) continue;
      for (const [x, z, r] of R.T.rings) {
        const cx = R.pos.x + Math.sin(R.yaw) * z + Math.cos(R.yaw) * x, cz = R.pos.z + Math.cos(R.yaw) * z - Math.sin(R.yaw) * x, dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), m = r + 0.32;
        if (d < m && d > 1e-4) { p.x = cx + dx / d * m; p.z = cz + dz / d * m; }
      }
    }
  }
  function ridesTick(dt, pc) {
    for (const R of G.rides) {
      if (R.dead) {
        if ((R.wait -= dt) <= 0) { if (agents.some(a => ALIVE.has(a.state) && a.s.pos.distanceTo(R.home) < 8)) R.wait = 5; else resetRide(R); }
        else if (R.wait < 90) R.mesh.visible = false;
        else {
          if (R.kind === 'boat') { R.pos.y -= dt * 0.022; placeRide(R); } // it settles into the water
          if (R.wait > 115 && (R.smoke -= dt) <= 0 && R.pos.distanceTo(cam.position) < 400) R.smoke = fx.engineSmoke(ridePoint(R, R.T.engine, _r), 4);
        }
        continue;
      }
      const D = R.hp <= 0 ? null : R.crew[0], // a burning engine takes no orders
         c = D ? (D === me ? pc : D.c) : null;
      if (R.going) { R.spin = Math.min(R.spin, 0.3); R.yaw += dt * 2.6; }
      const hit = R.T.ground ? drive(R, dt, c, world) : R.kind === 'boat' ? sail(R, dt, c, world) : fly(R, dt, c, D, world);
      if (R.hp <= 0 && (R.burn -= dt) <= 0 && (R.kind !== 'heli' || R.landed || R.burn < -8)) { wreckRide(R, R.by); continue; }
      if (hit) rideHurt(R, (hit - (R.kind === 'car' ? 6 : R.T.ground ? 9 : 8)) * 16, null);
      if (R.dead) continue;
      if (R.T.ground && D && Math.abs(R.speed) > 6) for (const b of agents) { // run over
        if ((b.state !== 'ground' && b.state !== 'down') || b.team === D.team) continue;
        const dx = b.s.pos.x - R.pos.x, dz = b.s.pos.z - R.pos.z, f = Math.sin(R.yaw) * dx + Math.cos(R.yaw) * dz, l = Math.cos(R.yaw) * dx - Math.sin(R.yaw) * dz;
        const [long, wide] = R.T.half ?? [1.35, 0.9];
        if (Math.abs(l) > wide + 0.35 || f * Math.sign(R.speed) < 0 || Math.abs(f) > long + 1.25 || Math.abs(b.s.pos.y - R.pos.y) > 1.5) continue;
        hurt(b, D, Math.abs(R.speed) * 9, _d.set(Math.sin(R.yaw), 0, Math.cos(R.yaw)).multiplyScalar(Math.sign(R.speed)), b.s.pos, false, 'Car');
        if (b.state === 'ground') { b.p.vx += R.vel.x * 0.8; b.p.vz += R.vel.z * 0.8; b.p.vy = 5; b.p.grounded = false; }
        else if (b.state === 'dead') b.s.fling(_e.copy(R.vel).setY(4));
        R.speed *= 0.85;
      }
      ail(R, R.T.hp, ridePoint(R, R.T.engine, _r), dt);
      if (R.hp <= 0) G.burning.push({ x: R.pos.x, y: R.pos.y, z: R.pos.z, r: 9 }); // people keep clear
      R.mesh.visible = R.pos.distanceTo(cam.position) < 900;
    }
  }

  // ---------- the launcher: hold the sight on a car, a helicopter or the gunship to lock on; the rocket follows it; pilots drop flares ----------
  G.rockets = []; G.flares = []; G.burning = []; G.lock = { T: null, t: 0, ok: false, beep: 0 }; G.warn = '';
  const ROCKET = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.75, 8).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x5a6048 })), FLARE = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff2c0 }));
  ROCKET.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc46a })).translateZ(-0.42)); // the motor's flame
  const _k1 = new V(), _k2 = new V(), _k3 = new V();
  const aimOf = (T, o) => T === G.ship ? o.copy(T.pos) : o.set(T.pos.x, T.pos.y + 1.1, T.pos.z);
  const alive = T => !!T && (T === G.ship ? T.wait <= 0 && T.hp > 0 : !T.dead);
  const vehicleOf = a => a?.state === 'ride' ? a.ride : a?.state === 'ship' ? G.ship : null;
  const crewTeam = T => T === G.ship ? (T.crew.some(Boolean) ? T.team : undefined) : T.crew.find(Boolean)?.team;
  function lockOn(o, d, team) { // the vehicle nearest the middle of the sight, in range and in view
    let best = null, bs = 0.07;
    for (const T of [...G.rides, G.ship]) {
      if (!alive(T) || crewTeam(T) === team) continue;
      const p = aimOf(T, _k1), dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z, dist = Math.hypot(dx, dy, dz);
      if (dist > 600 || dist < 8) continue;
      const off = Math.acos(clamp((dx * d.x + dy * d.y + dz * d.z) / dist, -1, 1));
      if (off < bs && world.ray(o, _k2.set(dx, dy, dz).divideScalar(dist), dist).t > dist - 3) { bs = off; best = T; }
    }
    return best;
  }
  function lockTick(dt, c) { // yours: 1.2 s on it locks; the beep quickens
    const L = G.lock, T = gunOf(me) === 'launcher' && me.state === 'ground' && me.s.ads > 0.8 && me.mag.launcher > 0 ? lockOn(c.aimO, c.aimD, me.team) : null;
    if (T !== L.T || (T && T.flareT > 0)) Object.assign(L, { T, t: 0, ok: false });
    if (!T) return;
    L.t += dt; L.ok = L.t >= 1.2;
    if ((L.beep -= dt) <= 0) { L.beep = L.ok ? 0.08 : 0.28; fx.play('beep', null, 0.3, { rate: L.ok ? 1.3 : 1 }); }
  }
  function fireRocket(a, c) {
    const s = a.s, o = a.vis ? keepIn(world, eyeOf(a, new V()), s.muzzle.clone(), 0.1) : eyeOf(a, new V()), T = a === me ? (G.lock.ok ? G.lock.T : null) : vehicleOf(a.bot.target), d = new V();
    if (T) aimOf(T, d).sub(o).normalize();
    else if (a === me) d.copy(c.aimO).addScaledVector(c.aimD, world.ray(c.aimO, c.aimD, 600).t).sub(o).normalize(); // straight to what the sight is on
    else d.set(Math.sin(a.yaw) * Math.cos(a.pitch), Math.sin(a.pitch), Math.cos(a.yaw) * Math.cos(a.pitch));
    const mesh = ROCKET.clone(); mesh.position.copy(o); mesh.lookAt(_k1.copy(o).add(d)); scene.add(mesh);
    G.rockets.push({ pos: mesh.position, vel: d.multiplyScalar(40), by: a, T, t: 0, mesh, puff: 0 });
    if (a === me) Object.assign(G.lock, { T: null, t: 0, ok: false });
  }
  function popFlares(T) { // helicopters and the gunship: three each; for 2.5 s no lock holds and rockets lose them
    if (!(T.flares > 0) || T.flareT > 0) return false;
    T.flares--; T.flareT = 2.5;
    for (let k = 0; k < 8; k++) { const m = FLARE.clone(), u = k / 8 * 6.283; m.position.copy(T.pos); scene.add(m); G.flares.push({ m, v: new V(Math.cos(u) * 9, 2 + rnd() * 4, Math.sin(u) * 9).add(T.vel), t: 0, puff: 0 }); }
    fx.play('pop', T.pos, 0.9, { far: 80 });
    return true;
  }
  function rocketsTick(dt) {
    const mine = vehicleOf(me);
    G.warn = '';
    for (let i = G.rockets.length - 1; i >= 0; i--) {
      const r = G.rockets[i], p = r.pos;
      r.t += dt;
      if (r.T && r.T.flareT > 0) r.decoy = G.flares.reduce((m, f) => !m || f.m.position.distanceToSquared(p) < m.m.position.distanceToSquared(p) ? f : m, null); // it goes for the nearest flare
      if (r.T && (!alive(r.T) || r.decoy)) r.T = null;
      if (r.decoy && !G.flares.includes(r.decoy)) r.decoy = null;
      const aim = r.T ? aimOf(r.T, _k1) : r.decoy ? _k1.copy(r.decoy.m.position) : null;
      const sp = Math.min(85, 40 + r.t * 70);
      if (aim && r.t > 0.12) { const want = aim.sub(p).normalize(), cur = _k2.copy(r.vel).normalize(), ang = Math.acos(clamp(cur.dot(want), -1, 1)); r.vel.copy(cur.lerp(want, Math.min(1, 2.4 * dt / (ang || 1))).normalize()); }
      else r.vel.normalize();
      r.vel.multiplyScalar(sp);
      if (r.T && r.T === mine) G.warn = 'Missile';
      const P = r.T?.crew[0];
      if (P?.bot && p.distanceTo(r.T.pos) < 240 && rnd() < dt * 4 * P.bot.skill) popFlares(r.T); // a bot pilot sees it coming
      const L = sp * dt, d = _k3.copy(r.vel).divideScalar(sp);
      let t = world.ray(p, d, L).t, hitR = null, hitS = false;
      const rh = rideHit(p, d, t, null); if (rh) { t = rh.t; hitR = rh.R; }
      const hh = hullHit(p, d, t); if (hh !== null && hh < t) { t = hh; hitS = true; hitR = null; }
      for (const b of agents) if (b !== r.by && ALIVE.has(b.state) && b.state !== 'ship' && b.state !== 'ride') { const h = hitTest(b, p, d, t); if (h) { t = h.t; hitR = null; hitS = false; } }
      const zh = G.horde?.hit(p, d, t); if (zh) t = zh.t;
      const hit = t < L || (r.decoy && r.decoy.m.position.distanceToSquared(p) < 9); // a rocket on a flare bursts there
      p.addScaledVector(d, Math.min(t, L)); r.mesh.lookAt(_k1.copy(p).add(d));
      if ((r.puff -= dt) <= 0 && r.t > 0.1 && p.distanceTo(cam.position) < 500) { r.puff = 0.025; fx.trail(p); }
      if (hit || r.t > 7) {
        if (hitR) rideHurt(hitR, ROCKET_DMG.vehicle, r.by);
        if (hitS) shipHurt(500, r.by);
        explode(p.clone(), { r: 6, dmg: ROCKET_DMG.blast, by: r.by, kind: 'Launcher', size: 1.3 });
        scene.remove(r.mesh); G.rockets.splice(i, 1);
      }
    }
    if (!G.warn && mine) for (const a of agents) if (a.bot && a.bot.lockT > 0.4 && vehicleOf(a.bot.target) === mine && gunOf(a) === 'launcher') { G.warn = 'Locking'; break; }
    for (let i = G.flares.length - 1; i >= 0; i--) { // the flares fall, burning
      const f = G.flares[i]; f.t += dt; f.v.y -= 6 * dt; f.v.multiplyScalar(1 - dt * 0.8); f.m.position.addScaledVector(f.v, dt);
      if ((f.puff -= dt) <= 0) { f.puff = 0.07; fx.smoke(f.m.position, 0xe8e4dc, 0.5); }
      if (f.t > 3) { scene.remove(f.m); G.flares.splice(i, 1); }
    }
    for (const T of [...G.rides, G.ship]) if (T?.flareT > 0) T.flareT -= dt;
  }

  // ---------- supply drops: a crate on a parachute every few minutes, red smoke where it lands, the best gear inside ----------
  G.drops = []; G.strikes = []; let dropT = M.br ? 270 : 150;
  const CRATEMAT = [0xb9342a, 0xe4ddc8].map(c => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }));
  function dropMesh() { // a steel case under a red cover, strapped down, hanging from a red and white chute
    const g = new THREE.Group().add(makeObject('airdrop'));
    const canopy = new THREE.Group();
    for (let k = 0; k < 8; k++) { const o = new THREE.Mesh(new THREE.SphereGeometry(3.4, 3, 6, k * Math.PI / 4, Math.PI / 4, 0, 1.1), CRATEMAT[k % 2]); o.position.y = 5.2; o.castShadow = true; canopy.add(o); }
    g.add(canopy); g.userData.canopy = canopy; scene.add(g);
    const smoke = new THREE.Mesh(PLUME, plumeSkin()); smoke.renderOrder = 6; smoke.frustumCulled = false; scene.add(smoke); g.userData.smoke = smoke;
    return g;
  }
  function dropsTick(dt) {
    if (!G.over && me.state !== 'plane' && (dropT -= dt) <= 0) {
      dropT = M.zombie ? 1e9 : (M.br ? 270 : 150) + rnd() * 60;
      const z = G.zone, L = M.br || M.zombie ? G.front : pick(G.lanes), s = M.br ? spotIn(z && z.t > z.wait - 20 ? z.to ?? z : z) : { x: L.x + (rnd() - 0.5) * 120, z: L.z + (rnd() - 0.5) * 120 };
      if (world.height(s.x, s.z) > 0.5) { G.drops.push({ x: s.x, z: s.z, y: ground(s.x, s.z) + 240, mesh: dropMesh(), landed: false, t: 0, smoke: 0 }); ui.toast('A supply drop is coming down: see the map'); fx.play('alarm', null, 0.25); }
    }
    for (let i = G.drops.length - 1; i >= 0; i--) {
      const d = G.drops[i];
      if (!d.landed) {
        d.y -= 8 * dt; const h = world.floor(d.x, d.z, d.y + 1);
        if (d.y <= h) { // down: the best guns, plates, meds and cash
          d.y = h; d.landed = true; d.mesh.userData.canopy.visible = false;
          addItem('crate', d.x, h, d.z, { plain: true, cash: 500, ammo: 120, plates: 3, lv: 3, meds: 2, nades: M.throws ? { rock: 6, brick: 4, pan: 2 } : { frag: 2, smoke: 1, stun: 1 } });
          addItem('helmet', d.x + 1.2, h, d.z + 1.4, { lv: 3 }); addItem('pack', d.x - 1.2, h, d.z + 1.4, { lv: 3 });
          addItem('wear', d.x, h, d.z + 2.2, { wear: pick(SUITS) }); addItem('wear', d.x, h, d.z - 2.2, { wear: pick(MASKS) });
          if (!M.throws) addItem('att', d.x, h, d.z + 1.2, { part: 'x4' }); if (!M.throws) addItem('att', d.x, h, d.z - 1.2, { part: 'silencer' });
          addItem('gun', d.x + 1.2, h, d.z, { gun: pick(M.cls ? loot : SUPPLY[0]) }); addItem('gun', d.x - 1.2, h, d.z, { gun: pick(M.cls ? loot : SUPPLY[1]) });
          fx.play('land', new V(d.x, h, d.z), 1, { far: 40 });
        }
      } else if ((d.t += dt) > 120) { scene.remove(d.mesh, d.mesh.userData.smoke); G.drops.splice(i, 1); continue; }
      d.mesh.position.set(d.x, d.y, d.z); d.mesh.rotation.y += dt * 0.3 * !d.landed;
      const plume = d.mesh.userData.smoke; plume.position.set(d.x, d.y + 1.2, d.z); // red smoke
      plume.material.uniforms.t.value = G.t; plume.material.uniforms.fade.value = clamp((100 - d.t) / 20, 0, 1);
    }
    for (let i = G.strikes.length - 1; i >= 0; i--) { // the air strike: red smoke on the spot, then a cluster bomb out of the sky
      const s = G.strikes[i];
      if ((s.smoke -= dt) <= 0) { s.smoke = 0.25; fx.smoke(s.at, 0xd8402e, 0.9); }
      if ((s.t -= dt) <= 0) { const mesh = new THREE.Mesh(BOMB, TANKMAT[2]); mesh.position.set(s.at.x, s.at.y + 140, s.at.z); scene.add(mesh); G.bombs.push({ kind: 'cluster', by: s.by, pos: mesh.position, vel: new V(0, -45, 0), mesh }); fx.play('rumble', s.at, 1, { far: 400 }); G.strikes.splice(i, 1); }
    }
  }
  function callStrike(a, at) { a.strikes--; G.strikes.push({ at, t: 5, by: a, smoke: 0 }); if (a === me) ui.toast('Air strike in 5 s'); fx.play('pin', at, 0.6, { far: 20 }); }
  // ---------- most wanted: now and then the one with the most kills shows on every map for 20 s ----------
  G.wanted = null; let wantT = 240;
  function wantedTick(dt) {
    if (G.wanted && (G.wanted.t -= dt) <= 0) G.wanted = null;
    if (G.over || M.zombie || (wantT -= dt) > 0) return;
    wantT = 240;
    const top = agents.filter(a => ALIVE.has(a.state) && a.state !== 'plane').sort((x, y) => y.kills - x.kills)[0];
    if (!top || top.kills < 3) return;
    G.wanted = { a: top, t: 20 };
    ui.toast(top === me ? 'You are most wanted: everyone sees you on the map for 20 s' : `${top.name} is most wanted: on your map for 20 s`); fx.play('alarm', null, 0.3);
  }

  const walled = (f, v) => { const from = new V(f.x, f.y + 0.6, f.z), at = chestOf(v, new V()); return from.distanceTo(at) > 0.6 && !clear(world, from, at); };
  function blastsTick(dt) { // bombs falling, blasts that wait, and fires burning
    for (let k = G.bombs.length - 1; k >= 0; k--) {
      const b = G.bombs[k], p = b.pos, h = ground(p.x, p.z);
      b.vel.y -= 9.8 * dt; p.addScaledVector(b.vel, dt); b.mesh.lookAt(_r.copy(p).add(b.vel));
      if (b.kind === 'cluster' && p.y - h < 25) { // it opens and scatters small bombs
        const t = (b.vel.y + Math.sqrt(b.vel.y * b.vel.y + 19.6 * (p.y - h))) / 9.8, cx = p.x + b.vel.x * t, cz = p.z + b.vel.z * t;
        for (let n = 0; n < 18; n++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 18, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; G.later.push({ t: t + rnd() * 0.6, at: new V(x, ground(x, z) + 0.3, z), r: 5, dmg: 85, size: 0.5, kind: 'Cluster bomb', by: b.by }); }
      } else if (p.y > h + 0.3) continue;
      else { // napalm: a short blast, then a line of fire along the way it fell
        explode(new V(p.x, h + 0.3, p.z), { r: 4, dmg: 40, by: b.by, kind: 'Napalm', size: 0.7 });
        const l = Math.hypot(b.vel.x, b.vel.z), dx = l > 2 ? b.vel.x / l : Math.sin(S.yaw), dz = l > 2 ? b.vel.z / l : Math.cos(S.yaw);
        for (let n = -1; n <= 6; n++) { const x = p.x + dx * n * 3.5, z = p.z + dz * n * 3.5; G.fires.push({ x, z, y: ground(x, z), r: 3.2, t: 8, by: b.by, emit: 0, loud: n === 0 }); }
      }
      scene.remove(b.mesh); G.bombs.splice(k, 1);
    }
    for (let k = G.later.length - 1; k >= 0; k--) { const l = G.later[k]; if ((l.t -= dt) <= 0) { G.later.splice(k, 1); explode(l.at, l); } }
    for (let k = G.fires.length - 1; k >= 0; k--) {
      const f = G.fires[k];
      if ((f.t -= dt) <= 0) { G.fires.splice(k, 1); continue; }
      if ((f.emit -= dt) <= 0 && Math.hypot(f.x - cam.position.x, f.z - cam.position.z) < 300) { f.emit = 0.1; fx.fire(_r.set(f.x + (rnd() - 0.5) * f.r * 1.4, f.y + 0.2, f.z + (rnd() - 0.5) * f.r * 1.4)); }
      if (f.loud && (f.snd = (f.snd ?? 0) - dt) <= 0) { f.snd = 2; fx.play('fire', _r.set(f.x, f.y, f.z), 0.6, { far: 14 }); }
    }
    if ((G.burnT -= dt) > 0 || !G.fires.length) return;
    G.burnT = 0.5;
    for (const f of G.fires) G.horde?.burn(f);
    for (const v of agents) {
      if (!ALIVE.has(v.state) || v.state === 'ship' || v.state === 'fall' || v.state === 'chute' || v.inJail) continue;
      const f = G.fires.find(f => Math.hypot(v.s.pos.x - f.x, v.s.pos.z - f.z) < f.r && Math.abs(v.s.pos.y - f.y) < 2.5 && !(f.walls && walled(f, v)));
      if (f && !(f.by && v !== f.by && v.team === f.by.team)) hurt(v, f.by, 9, UP, chestOf(v, new V()), false, f.kind ?? 'Napalm');
    }
  }

  // ---------- the jail: one duel for a second chance ----------
  function afterDeath(a) {
    const o = gear.beaconFor(a);
    if (o) return comeBack(a, o);
    if (M.zombie) { a.state = 'out'; return; } // back when the round is won
    if (!M.br) return respawn(a);
    if (!a.jailed && G.jailOpen) { a.jailed = true; if (a === me) startDuel(); else { a.state = 'jail'; a.timer = 25 + rnd() * 20; } }
    else a.state = 'out';
  }
  function startDuel() {
    const J = world.jail, foe = agents.find(a => a.state === 'jail' && a.team !== me.team) ?? agents.find(a => a.state === 'out' && a.team !== me.team), gun = M.cls ? pick(loot) : pick(['pistol', 'revolver', 'oldpistol', 'smg', 'drumsmg', 'carbine', 'shotgun', 'double', 'rifle']);
    for (const [a, at] of [[me, J.a], [foe, J.b]]) {
      if (!a) continue;
      reset(a); place(a, at.x, at.z, J.y);
      Object.assign(a, { state: 'ground', inJail: true, jailed: true, ammo: 90, ...M.throws && { nades: { ...none(), ...M.throws }, nk: 'rock' } });
      arm(a, [gun, null]);
      a.yaw = Math.atan2(J.x - at.x, J.z - at.z);
      if (a.bot) a.bot.target = me;
      a.vision = null;
    }
    ui.face(me.yaw);
    G.duel = { foe, t: 3 };
    ui.banner('Jail: win the duel to drop back in', 3);
  }
  function seat() { // those waiting their turn stand in the gallery and watch
    let k = 0;
    for (const a of agents) {
      const at = a.state === 'jail' && world.jail.seats[k];
      if (!at) { a.seated = false; continue; }
      k++;
      if (a.seated) continue;
      const wait = a.timer;
      reset(a); place(a, at.x, at.z, at.y);
      a.timer = wait; a.s.deadT = 0;
      a.seated = true; a.yaw = 0; a.s.yaw = 0; a.s.mode = 'stand';
    }
  }
  function duelOver(loser) {
    const D = G.duel;
    if (!D || D.done) return;
    const winner = loser === me ? D.foe : me;
    D.done = { winner, loser, t: 2.5 };
    ui.banner(winner === me ? 'You won the duel' : 'You lost the duel', 2.5);
  }
  function duelTick(dt) {
    const D = G.duel;
    if (!D) return;
    seat();
    if (D.t > 0) { if ((D.t -= dt) <= 0 && !D.foe) duelOver(null); return; }
    if (D.done && (D.done.t -= dt) <= 0) {
      const { winner, loser } = D.done;
      G.duel = null;
      if (loser) { loser.inJail = false; loser.state = 'out'; }
      if (winner) { redeploy(winner); if (winner === me) ui.banner('Back in: open your parachute with Jump', 3); }
    }
  }

  // ---------- bots ----------
  function los(e, t) { const c = chestOf(t, _g); return clear(world, e, c) && !smoked(e, c); }
  // a bot that has its target in view looks again often, and at once when the target changes: nothing is followed through a wall
  function watchTarget(a, dt) {
    const b = a.bot;
    if (b.target && b.vis && (b.at !== b.target || (b.look -= dt) <= 0)) { b.at = b.target; b.look = 0.1; b.vis = los(eyeOf(a, _e), b.target); }
  }
  function nearestMate(a, state, range = 60) {
    let best = null, bd = range * range;
    for (const m of agents) if (m !== a && m.team === a.team && m.state === state && m.inJail === a.inJail) { const d2 = m.s.pos.distanceToSquared(a.s.pos); if (d2 < bd) { bd = d2; best = m; } }
    return best;
  }
  const calmNow = () => M.br ? Math.min(1, CALM + (1 - CALM) * (G.t / CALM_ENDS) ** 2) : 1;
  function perceive(a) {
    const b = a.bot, p = a.s.pos, e = eyeOf(a, _e), range = (GUNS[gunOf(a)].range > 300 ? 170 : 115) * (a.gear.nv || a.gear.heat || M.zombie ? 1 : 1 - 0.55 * (a.inJail ? 0 : G.dark)) * (a.inJail ? 1 : world.sight ?? 1); // the night, rain and fog hide you, but not in the jail
    if (b.target && !ALIVE.has(b.target.state)) b.target = null;
    if (b.target) { if (b.target.s.pos.y > -2.2 && los(e, b.target)) { b.vis = true; b.lost = 0; b.seenAt.copy(b.target.s.pos); return; } b.vis = false; if ((b.lost += 0.4) > 6) b.target = null; }
    const calm = calmNow(), cands = [], slow = a.s.suit ? 0.8 : 1; // under their own hood a bot is slower to see you, so a suit on a bot never helps it
    for (const t of G.horde?.list ?? agents) {
      if (t.team === a.team || !ALIVE.has(t.state) || t.inJail !== a.inJail) continue;
      const dx = t.s.pos.x - p.x, dz = t.s.pos.z - p.z, d2 = dx * dx + dz * dz;
      const seen = conceal(t, G.t, world.grassy?.(t.s.pos.x, t.s.pos.z)) * (t === me ? slow : 1); // the one factor for what is worn
      if (t.s.pos.y < -2.2) continue; // deep under, not to be seen
      if (d2 > (t.state === 'ship' ? 250 * 250 : (range * seen * (t.bot ? calm : 1)) ** 2) || (d2 > 225 && !b.heard && t.state !== 'ship' && Math.abs(wrap(Math.atan2(dx, dz) - a.yaw)) > 1.9)) continue;
      cands.push([d2, t, seen]);
    }
    b.heard = false;
    cands.sort((x, y) => x[0] - y[0]);
    for (let k = 0; k < Math.min(3, cands.length); k++) {
      const [, t, seen] = cands[k];
      if (t === b.target || !los(e, t)) continue;
      G.marking.spotted(a, t); b.target = t; b.react = (0.4 + (1 - b.skill) * 0.6) * (t === me ? 1.6 : t.bot && !a.inJail ? 1 / calm : 1) / seen; b.track = 0; b.vis = true; b.lost = 0; b.seenAt.copy(t.s.pos); b.cover = null;
      return;
    }
  }
  function findCover(a, t) {
    const p = a.s.pos, te = eyeOf(t, _g), away = Math.atan2(p.x - te.x, p.z - te.z);
    for (let k = 0; k < 8; k++) for (const r of [4, 8]) {
      const ang = away + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.55, x = p.x + Math.sin(ang) * r, z = p.z + Math.cos(ang) * r, y = ground(x, z) + 1;
      if (Math.abs(y - 1 - p.y) > 2) continue;
      const dx = te.x - x, dy = te.y - y, dz = te.z - z, len = Math.hypot(dx, dy, dz);
      if (world.ray(_ha.set(x, y, z), _n.set(dx / len, dy / len, dz / len), len).t < len - 1) return new V(x, 0, z);
    }
    return null;
  }
  function spotIn(z) {
    for (let k = 0; k < 10; k++) { const s = pick(world.spots); if (s.high) continue; if (!z || Math.hypot(s.x - z.x, s.z - z.z) < z.r * 0.9) return s; }
    const ang = rnd() * 6.283, r = Math.sqrt(rnd()) * (z?.r ?? 500) * 0.7;
    return { x: (z?.x ?? 0) + Math.cos(ang) * r, z: (z?.z ?? 0) + Math.sin(ang) * r };
  }
  function plan(a) {
    const b = a.bot, p = a.s.pos;
    b.want = null; b.revive = false;
    if (G.lanes) { // War: one who has got nowhere for 15 s is freed, or if no one is there to see, sent back to start again
      if (!b.anchor || (b.target && b.vis) || a.state !== 'ground' || p.distanceTo(b.anchor) > 8) { (b.anchor ??= new V()).copy(p); b.since = G.t; }
      else if (G.t - b.since > 15) { if (p.distanceTo(me.s.pos) > 120) return respawn(a); if (b.chase) b.bad.add(b.chase); laneGoal(a, b.goal); b.since = G.t; }
    }
    if (a.state === 'down') { const f = a.helper ?? nearestMate(a, 'ground'); if (f) b.goal.copy(f.s.pos); return; }
    if (b.aid && rescue.plan(a)) return; // the pick-up comes before the fight, loot and the zone
    if (b.target && b.vis) { if (!M.throws && !M.zombie && !b.cover && (a.s.reload !== null || (a.hp + a.armor < 90 && a.hurtT < 2))) b.cover = findCover(a, b.target); return; }
    b.cover = null;
    if (b.target) { b.goal.copy(b.seenAt); return; }
    if (a.hurtT > 3) { if (a.hp < 75 && a.meds) b.want = 'med'; else if (canPlate(a)) b.want = 'plate'; }
    if (rescue.plan(a)) return;
    if (a.inJail) { b.goal.copy(me.s.pos); return; }
    const z = G.zone, ring = z && z.t > z.wait - 20 ? z.to : z;
    if (z && Math.hypot(p.x - ring.x, p.z - ring.z) > ring.r * 0.85 - 10) {
      if (Math.hypot(b.goal.x - ring.x, b.goal.z - ring.z) > ring.r * 0.7) { const s = spotIn(ring); b.goal.set(s.x, 0, s.z); }
      return;
    }
    const mk = G.marking.goal(a); // pointed out by the team
    if (mk) { b.goal.set(mk.x + b.offset.x * 0.6, 0, mk.z + b.offset.z * 0.6); if (p.distanceTo(b.goal) < 10) b.since = G.t; return; }
    const dr = G.drops.find(d => d.landed && d.t < 60 && Math.hypot(d.x - p.x, d.z - p.z) < 200 && b.skill > 0.45); // a supply drop near by
    if (dr && Math.hypot(dr.x - p.x, dr.z - p.z) > 20) { b.goal.set(dr.x, 0, dr.z); return; }
    const W = G.wanted?.a; if (W && W.team !== a.team && ALIVE.has(W.state) && W.s.pos.distanceTo(p) < (M.br ? 350 : 150) && b.skill > 0.35) { b.goal.copy(W.s.pos); return; } // the most wanted
    let it = null, bd = (M.br ? 45 : 20) ** 2;
    const rank = rankOf(a);
    for (const x of items) { const d2 = (x.pos.x - p.x) ** 2 + (x.pos.z - p.z) ** 2; if (d2 < bd && Math.abs(x.base - p.y) < 3.5 && !b.bad.has(x) && useful(a, x, rank)) { bd = d2; it = x; } }
    if (it) { // give up on loot it cannot reach, such as behind a wall
      if (b.chase !== it) { b.chase = it; b.chaseT = 0; } else if ((b.chaseT += 0.4) > 8) b.bad.add(it);
      b.goal.copy(it.pos); return;
    }
    b.chase = null;
    if (a.team === me.team && (M.br || M.zombie) && me.state === 'ground' && !me.inJail) { if (p.distanceTo(me.s.pos) > 12) b.goal.copy(me.s.pos).add(b.offset); return; }
    if (Math.hypot(b.goal.x - p.x, b.goal.z - p.z) < 3 || --b.goalT < 0) {
      b.goalT = 30;
      if (M.zombie) b.goal.set(G.front.x + (rnd() - 0.5) * 50, 0, G.front.z + (rnd() - 0.5) * 50);
      else if (!M.br) laneGoal(a, b.goal);
      else { // near by, inside the circle: they loot where they are and do not cross the island for nothing
        const near = world.spots.filter(s => !s.high && Math.hypot(s.x - p.x, s.z - p.z) < 90 && (!z || Math.hypot(s.x - z.x, s.z - z.z) < z.r * 0.8)), s = near.length ? pick(near) : spotIn(z);
        b.goal.set(s.x, 0, s.z);
      }
    }
  }
  function aimFire(a, dt, c, t) { // turn to the target, with this bot's error, and shoot when on it; gives back how far
    const b = a.bot, kind = gunOf(a), g = GUNS[kind];
    const e = eyeOf(a, _e), tp = chestOf(t, _f), dx = tp.x - e.x, dy = tp.y - e.y, dz = tp.z - e.z, dist = Math.hypot(dx, dz);
    b.track += dt;
    const err = ((0.3 * (1 - b.skill) + 0.08) * Math.exp(-b.track * (0.5 + b.skill)) + 0.03 + 0.03 * (1 - b.skill) + 0.012 * Math.hypot(t.s.vel.x, t.s.vel.z)) * (t === me ? (M.cls === 'sniper' ? 1.7 : 1.15) : t.bot && !a.inJail ? 1 / calmNow() : 1);
    if ((b.jit -= dt) <= 0) { b.jit = 0.25 + rnd() * 0.3; b.ex = (rnd() - 0.5) * 2 * err; b.ey = (rnd() - 0.5) * 2 * err; }
    const wy = Math.atan2(dx, dz) + b.ex, wp = Math.atan2(dy, dist) + b.ey, turn = Math.min(1, dt * (4 + b.skill * 6));
    a.yaw += wrap(wy - a.yaw) * turn; a.pitch += (wp - a.pitch) * turn;
    const off = Math.abs(wrap(wy - a.yaw)) + Math.abs(wp - a.pitch);
    c.aim = dist > 12 && g.cls !== 'shotgun' && !g.melee && !b.cover;
    if (g.rocket) { c.aim = true; b.lockT = off < 0.12 ? (b.lockT ?? 0) + dt : 0; if (b.lockT > 1.6 && b.react <= 0 && a.mag[kind] > 0 && alive(vehicleOf(t))) { c.fire = c.firePressed = true; b.lockT = 0; } if (!a.mag[kind]) c.reload = true; return dist; }
    if (b.react <= 0 && off < 0.06 + 0.5 / Math.max(dist, 1) && dist < g.range && a.mag[kind] > 0) {
      if (g.auto) { if (b.rest > 0) b.rest -= dt; else { c.fire = c.firePressed = true; if ((b.burst += dt) > (dist > 40 ? 0.25 : 0.6) + rnd() * 0.3) { b.burst = 0; b.rest = 0.15 + rnd() * 0.35 + dist / 150; } } }
      else if ((b.rest -= dt) <= 0) { c.fire = c.firePressed = true; b.rest = g.rate + 0.08 + rnd() * 0.25 + dist / 200; }
    }
    return dist;
  }
  function rideFor(a) { // a seat beside you when you drive, or a free car (a helicopter for the good ones) when it is far to go
    const b = a.bot, p = a.s.pos, R0 = me.ride;
    if (a.team === me.team && M.br && R0 && !R0.dead && R0.crew.indexOf(null, 1) > 0 && p.distanceTo(R0.pos) < 45) { b.join = true; return R0; }
    if (Math.hypot(b.goal.x - p.x, b.goal.z - p.z) < 220) return null;
    let best = null, bd = 35;
    for (const R of G.rides) { const d = R.pos.distanceTo(p); if (d < bd && !R.dead && R.hp > 0 && !R.crew.some(Boolean) && world.height(R.pos.x, R.pos.z) > 0.3 && R.kind !== 'boat' && (R.T.ground || b.skill > 0.6)) { bd = d; best = R; } }
    b.join = false; return best;
  }
  function leg(b, p) { // along the road it is on, to the town that brings it nearer where it goes; null: straight there
    let best = null, bd = Math.hypot(b.dest.x - p.x, b.dest.z - p.z) - 40;
    for (const [ax, az, bx, bz] of world.roads) {
      const ux = bx - ax, uz = bz - az, k = clamp(((p.x - ax) * ux + (p.z - az) * uz) / (ux * ux + uz * uz), 0, 1);
      if (Math.hypot(ax + ux * k - p.x, az + uz * k - p.z) > 15) continue;
      for (const [x, z] of [[ax, az], [bx, bz]]) { const d = Math.hypot(b.dest.x - x, b.dest.z - z); if (d < bd && Math.hypot(x - p.x, z - p.z) > 20) { bd = d; best = [x, z]; } }
    }
    return best;
  }
  function rideBrain(a, dt, c) { // drive or fly where it was going; ride along and shoot; out to fight, or when it is hurt
    const b = a.bot, R = a.ride, p = R.pos, D = R.crew[0], heli = R.kind === 'heli', still = heli ? R.landed : Math.abs(R.speed) < 1.5;
    if ((b.think -= dt) <= 0) { b.think = 0.3 + rnd() * 0.25; perceive(a); }
    watchTarget(a, dt);
    const t = b.target && b.vis ? b.target : null, out = () => { c.usePressed = true; b.ride = null; };
    if (R.hp <= 0) return out(); // on fire: bail out
    const v = rescue.near(a);
    if (v) { b.dest.copy(v.s.pos); if (a.seat && p.distanceTo(v.s.pos) < 30) return out(); } // a friend is down: drive over, get out
    if (a.seat) { if (t) aimFire(a, dt, c, t); if (!D && still || R.hp < R.T.hp * 0.25 && still) out(); return; }
    const dx = b.dest.x - p.x, dz = b.dest.z - p.z, d = Math.hypot(dx, dz);
    if (!heli) {
      if (d < 25 || (t && t.s.pos.distanceTo(p) < 60) || R.hp < R.T.hp * 0.3 || b.stuckN > 3) { c.up = true; if (still) out(); return; }
      if ((b.wait -= dt) > 0) { c.up = true; return; } // brakes on while the others get in
      if (b.leg === null || (b.leg && Math.hypot(b.leg[0] - p.x, b.leg[1] - p.z) < 20)) b.leg = leg(b, p) ?? false;
      const wx = b.leg ? b.leg[0] - p.x : dx, wz = b.leg ? b.leg[1] - p.z : dz, wd = Math.hypot(wx, wz);
      const dry = y => [8, 16, 10 + Math.abs(R.speed) * 1.4].every(k => world.floor(p.x + Math.sin(y) * k, p.z + Math.cos(y) * k, p.y + 1.5) > 0.4); // floor, so a bridge is dry
      let want = Math.atan2(wx, wz);
      if (!dry(want)) want = [0.5, -0.5, 1, -1, 1.6, -1.6].map(o => R.yaw + o).find(dry) ?? R.yaw + Math.PI; // not into the sea
      const reach = Math.min(wd, 8 + Math.abs(R.speed)), clear = y => [-1.2, 1.2].every(side => world.ray(_r.set(p.x + Math.cos(y) * side, p.y + 0.8, p.z - Math.sin(y) * side), _e.set(Math.sin(y), 0, Math.cos(y)), reach).t >= reach - 0.1);
      if (!clear(want)) want = [0.25, -0.25, 0.5, -0.5, 0.85, -0.85, 1.3, -1.3].map(o => want + o).find(y => dry(y) && clear(y)) ?? want; // round walls and trees
      const off = wrap(want - R.yaw); a.yaw = want;
      if (b.rev > 0) { b.rev -= dt; c.az = -1; c.ax = off > 0 ? 1 : -1; return; } // backing out of a tree, the nose swings round
      const pace = Math.abs(off) > 1.4 ? 7 : Math.min(wd < 50 ? 13 : 18, 20 - Math.abs(off) * 16); // slow for the corner
      c.ax = clamp(-off * 2, -1, 1); c.az = R.speed > pace + 5 ? -0.5 : R.speed > pace ? 0 : 1;
      if ((b.slowT = Math.abs(R.speed) < 1.5 ? b.slowT + dt : 0) > 1.5) { b.slowT = 0; b.rev = 1.2; b.stuckN = b.snag && Math.hypot(b.snag.x - p.x, b.snag.z - p.z) < 40 ? b.stuckN + 1 : 1; b.snag = { x: p.x, z: p.z }; } // tries in the same place
      return;
    }
    a.yaw = Math.atan2(dx, dz);
    if (d < 40 || R.hp < R.T.hp * 0.3) { c.down = true; if (R.landed) out(); return; } // down near the place, then out
    if ((b.wait -= dt) > 0) return;
    const h = k => world.height(p.x + dx / d * k, p.z + dz / d * k), cruise = Math.max(0, world.height(p.x, p.z), h(40), h(90), h(150), h(250)) + 50;
    c.up = p.y < cruise - 4; c.down = p.y > cruise + 10;
    if (p.y - world.height(p.x, p.z) > 20 || !c.up) { const k = Math.min(1, d / 260); c.mx = dx / d * k; c.mz = dz / d * k; c.run = d > 400; }
  }
  function brain(a, dt) {
    const b = a.bot, c = Object.assign(a.c, IDLE), p = a.s.pos;
    if ((M.cls || M.zombie) && a.ammo < 5) a.ammo = 30; // where only one kind of gun is, a bot never runs dry
    if (a.state === 'plane') { if (G.plane && G.plane.t * G.plane.speed >= b.jumpAt) c.jump = true; return; }
    if (a.state === 'fall' || a.state === 'chute') {
      const t = b.follow && (me.state === 'fall' || me.state === 'chute' || me.state === 'ground') ? _v.copy(me.s.pos).add(b.offset) : b.drop, dx = t.x - p.x, dz = t.z - p.z, dd = Math.hypot(dx, dz);
      if (dd > 4) { c.mx = dx / dd; c.mz = dz / dd; a.yaw = Math.atan2(dx, dz); }
      return;
    }
    if (a.state === 'ride') return rideBrain(a, dt, c);
    if (a.state !== 'ground' && a.state !== 'down') return;
    for (const f of G.fires) if (Math.hypot(p.x - f.x, p.z - f.z) < f.r + 1) { let dx = p.x - f.x, dz = p.z - f.z; if (dx * dx + dz * dz < 0.04) { dx = Math.sin(a.yaw); dz = Math.cos(a.yaw); } const d = Math.hypot(dx, dz); c.mx = dx / d; c.mz = dz / d; c.run = true; a.yaw = Math.atan2(dx, dz); return; }
    if (b.stun > 0) { b.stun -= dt; a.yaw += Math.sin(G.t * 2.3 + a.i) * dt * 2.5; c.mx = Math.sin(G.t * 0.9 + a.i) * 0.5; c.mz = Math.cos(G.t * 0.7 + a.i) * 0.5; return; }
    for (const f of G.burning.length ? [...G.fires, ...G.burning] : G.fires) if (Math.hypot(p.x - f.x, p.z - f.z) < f.r + 1) { const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz) || 1; c.mx = dx / d; c.mz = dz / d; c.run = true; a.yaw = Math.atan2(dx, dz); return; }
    for (const n of G.nades) if (n.nk === 'frag' && (n.by === a || b.skill > 0.45) && n.pos.distanceToSquared(p) < 49) { const dx = p.x - n.pos.x, dz = p.z - n.pos.z, d = Math.hypot(dx, dz) || 1; c.mx = dx / d; c.mz = dz / d; c.run = true; a.yaw = Math.atan2(dx, dz); return; }
    const acid = b.skill > 0.3 && G.horde?.threat(p);
    if (acid) { const dx = p.x - acid.x || 1, dz = p.z - acid.z, d = Math.hypot(dx, dz) || 1; c.mx = dx / d; c.mz = dz / d; c.run = true; a.yaw = Math.atan2(dx, dz); return; }
    if ((b.think -= dt) <= 0) { b.think = 0.3 + rnd() * 0.25; if (rescue.near(a)) b.heard = true; perceive(a); plan(a); if (!b.target && !b.aid && a.state === 'ground' && !b.ride) b.ride = rideFor(a); } // with a friend down they watch all round
    b.react -= dt;
    if (b.ride) { // a friend got to the wheel first: ride along
      const R = b.ride; if (R.crew[0]?.team === a.team) b.join = true;
      if (R.dead || R.hp <= 0 || a.state !== 'ground' || (b.join ? R.crew.indexOf(null, 1) < 0 || !R.crew.some(m => m?.team === a.team) : R.crew[0])) b.ride = null;
    }
    if (b.ride && p.distanceTo(b.ride.pos) < 3.6) { // in: a driver takes the place it was going and waits for its friends near by
      const R = b.ride; b.dest.copy(b.goal); Object.assign(b, { wait: 3, rev: 0, slowT: 0, stuckN: 0, snag: null, leg: null }); enter(a, R, b.join ? 1 : 0);
      if (!b.join) for (const m of agents) if (m.bot && m !== a && m.team === a.team && m.state === 'ground' && !m.bot.target && (!m.bot.ride || m.bot.ride === R) && m.s.pos.distanceTo(R.pos) < 30 && !(M.br && m.team === me.team)) Object.assign(m.bot, { ride: R, join: true });
      return;
    }
    watchTarget(a, dt);
    const t = b.target, kind = gunOf(a), g = GUNS[kind];
    let mx = 0, mz = 0;
    c.crouch = b.crouch && a.state === 'ground';
    c.prone = !!(b.prone && t && b.vis && a.state === 'ground');
    const aid = b.aid, fight = !!t && b.vis && a.state === 'ground';
    if (fight && !aid) {
      const dist = aimFire(a, dt, c, t), dx = t.s.pos.x - p.x, dz = t.s.pos.z - p.z;
      const ux = dx / (dist || 1), uz = dz / (dist || 1);
      if ((b.strafeT -= dt) <= 0) { b.strafeT = 0.5 + rnd() * 1.1; b.strafe = rnd() < 0.5 ? -1 : 1; b.crouch = rnd() < 0.25; b.prone = dist > 45 && b.skill > 0.5 && rnd() < 0.25; }
      const close = dist > PREF[g.cls] * 1.4 ? 1 : dist < PREF[g.cls] * 0.6 ? -0.7 : 0, side = g.melee ? 0.3 : 0.8;
      mx = ux * close + uz * b.strafe * side; mz = uz * close - ux * b.strafe * side;
      if (g.melee) { b.prone = b.crouch = false; c.run = dist > 5; }
      else if (a.blade && dist < GUNS[a.blade].range * 0.9) { c.melee = true; c.fire = false; }
      if (b.cover) { const cx = b.cover.x - p.x, cz = b.cover.z - p.z, cd = Math.hypot(cx, cz); if (cd > 0.8) { mx = cx / cd; mz = cz / cd; c.run = true; } else { mx = mz = 0; b.crouch = true; } }
      if (a.mag[kind] === 0) c.reload = true;
      if ((b.nadeT -= dt) <= 0 && !a.s.act && a.state === 'ground') {
        b.nadeT = 2 + rnd() * 3;
        const tk = M.throws && dist > 4 && dist < 30 ? ['pan', 'brick', 'rock'].find(k => a.nades[k] > 0) : null;
        const rise = p.y + 1.6 - b.seenAt.y, loft = dist < 9 ? 0.3 : 0.6; // grenades are thrown a little short: they roll on
        if (tk) { a.nk = tk; c.nade = true; b.throwPitch = loft + (rnd() - 0.5) * 0.08 * (1.4 - b.skill); b.throwV = lob(dist, loft, rise - 1); }
        const nk = a.hp < 45 && a.nades.smoke ? 'smoke' : a.nades.fire && dist > 9 && dist < 32 ? 'fire' : a.nades.frag && dist > 10 && dist < 40 ? 'frag' : a.nades.flash && dist > 6 && dist < 24 ? 'flash' : a.nades.stun && dist > 6 && dist < 24 ? 'stun' : null;
        if (nk && rnd() < 0.35) { a.nk = nk; c.nade = true; b.nadeT = 8 + rnd() * 8; b.throwPitch = nk === 'smoke' ? -0.7 : loft + (rnd() - 0.5) * 0.04; b.throwV = nk === 'smoke' ? 8 : lob(dist * 0.84, loft, rise); }
      }
    } else {
      b.track = 0; b.burst = 0;
      const to = b.ride?.pos ?? (a.inJail ? world.jail.way(p, b.goal) : world.way(p, b.goal)), gx = to.x - p.x, gz = to.z - p.z, gd = Math.hypot(gx, gz);
      if (gd > (to === b.goal || to === b.ride?.pos ? 1.2 : 0.1)) { mx = gx / gd; mz = gz / gd; c.run = gd > 15 && !t; }
      const look = t ? Math.atan2(b.seenAt.x - p.x, b.seenAt.z - p.z) : gd > 1.2 ? Math.atan2(mx, mz) : a.yaw;
      if (!aid || !fight) { a.yaw += wrap((aid && gd > 1.2 ? Math.atan2(mx, mz) : look) - a.yaw) * Math.min(1, dt * (aid ? 8 : 4)); a.pitch *= 1 - Math.min(1, dt * 3); }
      if (!t) {
        if (a.mag[kind] < g.mag * 0.5 && (a.ammo > 0 || g.sidearm)) c.reload = true;
        if (b.want === 'med') c.med = true; else if (b.want === 'plate') c.plate = true;
      }
      c.use = b.revive;
      if (aid) { // on the way they only shoot at what is close; at the body they stay and shoot from there
        if (fight && (b.revive || t.s.pos.distanceTo(p) < (M.zombie ? 8 : 25))) { aimFire(a, dt, c, t); if (a.mag[kind] === 0) c.reload = true; }
        c.run = gd > 2 && !c.fire;
        rescue.smoke(a, c, fight ? t : null);
      }
    }
    if (mx || mz) world.open(p);
    if (b.detour > 0) { b.detour -= dt; const k = b.side; [mx, mz] = [mx * 0.3 - mz * k, mz * 0.3 + mx * k]; }
    if ((b.stuckT += dt) > 0.6) { if ((mx || mz) && p.distanceTo(b.last) < 0.5) { b.detour = 0.7 + rnd() * 0.8; b.side = rnd() < 0.5 ? 1 : -1; c.jump = rnd() < 0.5; } b.last.copy(p); b.stuckT = 0; }
    const way = { x: mx, z: mz }; gear.avoid(a, way); mx = way.x; mz = way.z;
    const m = Math.hypot(mx, mz);
    c.mx = m > 1 ? mx / m : mx; c.mz = m > 1 ? mz / m : mz;
    const best = a.guns[1] && GUNS[a.guns[1]].rank > GUNS[a.guns[0]].rank ? 1 : 0;
    if (a.slot !== best && (a.mag[a.guns[best]] > 0 || a.ammo > 0)) c.slot = best;
    else if (a.mag[kind] === 0 && a.ammo === 0 && !g.sidearm && a.guns[1 - a.slot]) c.slot = 1 - a.slot;
    const L = a.guns.indexOf('launcher'), V0 = t && b.vis ? vehicleOf(t) : null; // the launcher out for a car, a helicopter or the gunship
    if (L >= 0 && alive(V0) && (a.mag.launcher > 0 || a.rockets > 0) && t.s.pos.distanceTo(p) < 500) c.slot = a.slot === L ? -1 : L;
  }

  // ---------- each person, each frame ----------
  function equip(a, slot) { // the gun goes down, the other comes up: it changes halfway
    if (!a.guns[slot] || slot === a.slot) return;
    a.s.reload = null; a.s.act = { kind: 'swap', t: 0, dur: 0.6, slot };
    if (a.near) fx.play('pickup', a.s.pos, 0.35, { far: 5 });
  }
  function actions(a, dt, c) {
    const s = a.s, kind = gunOf(a), g = statsOf(a);
    dress(s.gun, a.att[s.gun.kind]); if (s._slung) dress(s._slung, a.att[s._slung.kind]);
    if (s.cycle !== null && (s.cycle += dt / (g.rate * 0.85)) >= 1) s.cycle = null; // working the bolt or the pump
    if (s.cycle !== null && s.cycle > 0.3 && !s.cycled) { s.cycled = true; if (a.near) { fx.play(g.action === 'pump' ? 'pump' : 'boltWork', s.pos, 0.6, { far: 6 }); fx.shell(s.port, s.gq, g.eject); } }
    s.slungKind = a.guns[1 - a.slot] ?? null;
    if (s.reload !== null && (s.reload += dt / g.reload) >= 1) { s.reload = null; const pool = g.rocket ? 'rockets' : 'ammo', n = g.sidearm ? g.mag - a.mag[kind] : Math.min(g.mag - a.mag[kind], a[pool]); a.mag[kind] += n; if (!g.sidearm) a[pool] -= n; }
    if (s.act) {
      s.act.t += dt / s.act.dur;
      if (s.act.kind === 'throw' && !s.act.out && s.act.t >= THROW.rel) { s.act.out = true; launch(a, s.act.nk, s.act.aim, a.cook?.t); a.cook = null; }
      if (s.act.kind === 'swing' && !s.act.out && s.act.t >= 0.5) { s.act.out = true; strike(a, s.act.w); }
      if (s.act.kind === 'swap' && !s.act.out && s.act.t >= 0.5) { s.act.out = true; a.slot = s.act.slot; s.setGun(a.guns[a.slot]); if (a.near) fx.play('bolt', s.pos, 0.3, { far: 5 }); }
      if (s.act.t >= 1) { if (s.act.gear) gear.finish(a, s.act.gear); else if (s.act.kind === 'plate') { if (a.stock.length) { const old = insert(a); if (old) shed(a, 'plate', old); } } else if (s.act.kind === 'heal') { a.hp = 100; a.meds--; } s.act = null; }
    }
    if (a === me) settle(a);
    const shown = a.hand === 'blade' ? a.blade : gunOf(a), used = id => a.hand === id && c.firePressed; // what the bar put in your hand is used by firing
    if (!s.act && s.gun.kind !== shown) s.setGun(shown); // the gun comes back after a blow
    if (c.nadeNext || (c.nade && !a.nades[a.nk])) a.nk = nextNade(a);
    if ((c.pin || c.nade) && !s.act && !a.cook && a.nades[a.nk] > 0 && !NADES[a.nk].thrown) pull(a);
    if (c.nade && !s.act && (a.cook || (NADES[a.nk].thrown && a.nades[a.nk] > 0))) { const nk = a.cook?.nk ?? a.nk; s.reload = null; if (!a.cook) a.nades[nk]--; const aim = a === me ? c.aimD.clone() : null, under = lowThrow(a, aim); s.act = { kind: 'throw', t: 0, dur: under ? THROW.under : THROW.over, nk, aim, under }; if (!a.nades[a.nk]) a.nk = nextNade(a); if (a.near && NADES[nk].thrown) fx.play('pin', s.pos, 0.5, { far: 5 }); }
    if (c.gearNext || (c.gear && !a.kit[a.kitPick])) a.kitPick = nextGear(a);
    if ((c.gear || used('gear')) && !s.act && a.kit[a.kitPick] > 0) gear.start(a);
    if (!s.act && (c.swap || c.slot >= 0)) equip(a, c.swap ? 1 - a.slot : c.slot);
    if (c.reload && s.reload === null && !s.act && a.mag[kind] < g.mag && spare(a, kind)) s.reload = 0;
    if (g.rocket) s.gun.mag.visible = a.mag[kind] > 0 || (s.reload ?? 0) > 0.45; // the rocket's head shows when one is in
    if (c.plate && !s.act && canPlate(a)) { s.reload = null; s.act = { kind: 'plate', t: 0, dur: 1.1 }; if (a.near) fx.play('plate', s.pos, 0.6, { far: 6 }); }
    if (used('med') && a.hp >= 100) ui.toast('You are at full health');
    if ((c.med || used('med')) && !s.act && a.meds > 0 && a.hp < 100) { s.reload = null; s.act = { kind: 'heal', t: 0, dur: 2.2 }; if (a.near) fx.play('heal', s.pos, 0.6, { far: 6 }); }
    if (c.melee || (c.fire && (a.hand ? a.hand === 'blade' : g.melee))) swing(a, g.melee && !a.hand ? kind : a.blade, c.melee);
    else if (!a.hand && c.fire && (g.auto || c.firePressed)) fire(a, c);
    const mate = c.use && M.size > 1 ? nearestMate(a, 'down', 1.8) : null;
    if (mate && (mate.aided = G.t + 0.2, mate.revive += dt / 3.5) >= 1) { Object.assign(mate, { state: 'ground', hp: 35, revive: 0 }); mate.s.mode = 'stand'; if (mate === me || a === me) ui.toast(a === me ? 'You picked up ' + mate.name : a.name + ' picked you up'); }
    a.reviving = mate;
    s.help = mate ? chestOf(mate, s.help ?? new V()) : S && S.taking === a ? (s.help ?? new V()).set(F.desk.x, F.desk.y + 0.95, F.desk.z) : null;
  }
  function climbing(a, dt) { // over or up: the body follows the path, nothing pushes it
    const s = a.s, P = a.p, v = a.vault;
    v.t = Math.min(1, v.t + dt / v.dur); ledgePos(v, s.pos);
    P.vx = P.vz = P.vy = 0; s.vel.set(0, 0, 0); s.crouch = Math.sin(Math.PI * v.u) * 0.7;
    Object.assign(s, { vy: 0, grounded: true, sprint: 0, slide: 0, ads: 0, aimYaw: a.yaw, aimPitch: a.pitch, vault: v });
    if (v.t < 1) return;
    a.vault = s.vault = null; s.placed = false;
    P.grounded = s.pos.y - world.floor(s.pos.x, s.pos.z, s.pos.y) < 0.05;
    if (v.kind === 'vault') { const k = clamp(v.speed * 0.7, 2.5, 5); P.vx = Math.sin(v.yaw) * k; P.vz = Math.cos(v.yaw) * k; } // carry the run on
  }
  // on a ladder, nothing but the ladder: false when not on one
  function onLadder(a, dt, c) {
    const s = a.s, p = s.pos, P = a.p, fwd = c.mx * Math.sin(a.yaw) + c.mz * Math.cos(a.yaw);
    if (!a.climb && a === me && a.state === 'ground' && !a.prone && !a.swim && (a.climb = mount(world.ladders, p, c.mx, c.mz, P.grounded))) { s.reload = s.act = a.slide = null; a.climb.wait = true; }
    const on = a.climb;
    if (!on) return false;
    if (a.state !== 'ground' || Math.hypot(p.x - on.L.x, p.z - on.L.z) > 1.5) { a.climb = null; s.climb = false; P.grounded = false; return false; } // knocked off, or moved away
    if (!c.jump) on.wait = false;
    const oy = p.y, end = climb(on, p, dt, fwd, c.mx * Math.cos(a.yaw) - c.mz * Math.sin(a.yaw), c.usePressed, c.jump && !on.wait);
    Object.assign(P, { vx: 0, vz: 0, vy: 0, grounded: true });
    if (end) {
      a.climb = null; p.set(end.x, end.y, end.z);
      if (end.jump) Object.assign(P, { vx: on.L.nx * 3, vz: on.L.nz * 3, vy: 2, grounded: false }); // let go: it is as far down as it is
    }
    s.climb = !!a.climb; s.vel.set(0, (p.y - oy) / dt, 0); a.sprinting = a.crouch = false;
    Object.assign(s, { vy: 0, grounded: true, aimYaw: a.climb ? Math.atan2(-on.L.nx, -on.L.nz) : a.yaw, aimPitch: 0, crouch: 0, sprint: 0, slide: 0, ads: 0, prone: 0, swim: 0 });
    return true;
  }
  function walk(a, dt, c) {
    if (a.vault) return climbing(a, dt);
    if (onLadder(a, dt, c)) return;
    const s = a.s, p = s.pos, P = a.p, ox = p.x, oy = p.y, oz = p.z, down = a.state === 'down';
    const fwd = c.mx * Math.sin(a.yaw) + c.mz * Math.cos(a.yaw), depth = -world.height(p.x, p.z), deep = depth > 1.25, was = a.swim, swim = a.swim = deep && p.y < -0.9; // deep water, and not on something above it
    a.prone = !down && depth < 0.5 && !!c.prone && (P.grounded || a.prone); // no lying or ducking in water
    a.crouch = !down && !a.prone && !(depth > 0.7 && p.y < -0.5) && (c.crouch || !!a.reviving);
    const crawl = swim && !down && c.run && fwd > 0.5, sprint = c.run && !(a.slow > 0) && fwd > 0.5 && !a.crouch && !a.prone && !c.aim && !c.fire && P.grounded && s.reload === null && (!s.act || s.act.kind === 'swap') && !down && !swim, ads = c.aim && !sprint && !down && !swim && !s.act && !statsOf(a).both;
    const drag = (statsOf(a).drag ?? 1) * (a.slow > 0 ? 0.45 : 1), base = drag * (swim ? (down ? 0.7 : crawl ? 3.4 : 2.1) : down ? 0.8 : a.prone ? 1.1 : a.crouch ? 2.1 : ads ? 2.4 : s.act && s.act.kind !== 'swap' && s.act.kind !== 'swing' ? 3 : sprint ? 6.8 : 4.6), k = Math.min(1, dt * (swim ? 3 : P.grounded ? 9 : 1.2));
    if (c.crouch && !a.crouchWas && a.sprinting && P.grounded && !a.slide) { // crouch while sprinting: slide
      const v = Math.hypot(P.vx, P.vz) || 1; a.slide = { t: 0, x: P.vx / v, z: P.vz / v, v: 9.5 };
      if (a === me || a.near) fx.play('slide', a === me ? null : p, 0.8, { far: 15 });
    }
    a.crouchWas = c.crouch;
    if (a === me && c.prone && !a.proneWas && a.prone && a.sprinting && P.grounded) { // lie down at a run: a dive
      const v = Math.hypot(P.vx, P.vz) || 1; a.dive = { t: 0, x: P.vx / v, z: P.vz / v, v: 8 }; a.slide = null; busyHands(a); P.vy = 3.4; P.grounded = false;
    }
    a.proneWas = c.prone;
    a.slow = Math.max(0, (a.slow ?? 0) - dt);
    const sl = a.slide, dv = a.dive;
    if (dv) { // flying, then skidding to a stop
      dv.t += dt; dv.v = Math.max(0, dv.v - (P.grounded ? 22 : 2) * dt); P.vx = dv.x * dv.v; P.vz = dv.z * dv.v;
      if ((P.grounded && dv.v < 1.1) || !a.prone || swim || down) { a.dive = null; if (a.near) fx.play('slide', a === me ? null : p, 0.6, { far: 10 }); }
    } else if (sl) { // fast at first, slowing on the ground; it bends a little toward where you push
      sl.t += dt; sl.v -= 7 * dt;
      const tx = c.mx || sl.x, tz = c.mz || sl.z, e = Math.min(1, dt * 1.2), x = sl.x + (tx - sl.x) * e, z = sl.z + (tz - sl.z) * e, n = Math.hypot(x, z) || 1;
      sl.x = x / n; sl.z = z / n; P.vx = sl.x * sl.v; P.vz = sl.z * sl.v; a.crouch = true;
      if (sl.v < 3.5 || c.jump || !P.grounded || down || swim) a.slide = null;
    } else { P.vx += (c.mx * base - P.vx) * k; P.vz += (c.mz * base - P.vz) * k; }
    p.x += P.vx * dt; p.z += P.vz * dt;
    world.push(p, 0.32, a.crouch || down ? 1.25 : 1.8); bumpRides(p);
    const g0 = world.height(ox, oz), g1 = world.height(p.x, p.z);
    if (P.grounded && g1 > -1.4 && g1 - g0 > 0.02 && g1 - g0 > Math.hypot(p.x - ox, p.z - oz) * 1.3) { p.x = ox; p.z = oz; } // too steep
    p.x = clamp(p.x, -HALF + 40, HALF - 40); p.z = clamp(p.z, -HALF + 40, HALF - 40);
    a.ledge = a === me && P.grounded && !down && !swim && !a.prone ? findLedge(world, p, a.yaw, Math.hypot(P.vx, P.vz)) : null; // only you: bots do not climb
    if (c.jump && a.ledge) {
      a.vault = a.ledge; a.ledge = null; a.slide = null; a.crouch = false; busyHands(a);
      for (const b of world.shot?.(a.vault.way, a.vault.len, 0) ?? []) fx.trail?.(new V(b.x, b.y - 0.5, b.z)); // through a window: the pane goes, with a small puff that hides nothing
      if (a.near) fx.play('land', a === me ? null : p, 0.45, { far: 8 });
      return climbing(a, 0);
    }
    if (c.jump && P.grounded && !down && !swim && !a.prone) { P.vy = 5.4; P.grounded = false; }
    if (swim) { // the water drags: a fall is slowed, then you swim up, down or stay afloat
      const want = rise({ up: c.up || c.jump, dive: c.down, steer: a === me, down, y: p.y, fwd, pitch: a.pitch, speed: base });
      P.vy += (want - P.vy) * Math.min(1, dt * 3);
    } else P.vy -= 17 * dt;
    p.y += P.vy * dt;
    if (swim && p.y > FLOAT && P.vy > 0) { p.y = FLOAT; P.vy = 0; }
    if (P.vy > 0) { // a ceiling stops the head
      const up = world.ray(_ha.set(p.x, oy + 1, p.z), UP, p.y - oy + 0.85);
      if (up.what === 'wall' && up.t > 0 && up.t < p.y - oy + 0.85) { p.y = Math.max(oy, oy + up.t - 0.85); P.vy = 0; }
    }
    const f = Math.max(world.floor(p.x, p.z, Math.max(p.y, oy)), deep ? -99 : FLOAT); // over deep water you sink in
    if ((P.vy <= 0 || swim) && p.y <= f + (P.grounded && !swim ? STEP : 0)) {
      if (!P.grounded && P.vy < -9 && !swim) { hurt(a, null, (-P.vy - 9) * 6, _d.set(0, -1, 0), chestOf(a, new V()), false, 'Fall'); if (a === me || a.near) fx.play('land', a === me ? null : p, 1, { far: 10 }); } // a drop hurts from about one storey, more with height
      p.y = f; P.vy = 0; P.grounded = true;
    } else P.grounded = swim; // afloat counts as standing: you can push off
    if (a.swim && !was && a.near) fx.splash(p, Math.min(1, 0.3 - P.vy / 10), a === me);
    s.vel.set((p.x - ox) / dt, 0, (p.z - oz) / dt);
    Object.assign(s, { vy: P.vy, grounded: P.grounded, aimYaw: a.yaw, aimPitch: a.pitch });
    const peek = !down && !a.prone && !swim && !sprint && !a.slide && P.grounded ? c.lean || 0 : 0; // bots do not lean
    s.peek += (peek - s.peek) * (1 - Math.exp(-dt * 10));
    const e = 1 - Math.exp(-dt * 9);
    s.swim += (+swim - s.swim) * (1 - Math.exp(-dt * 7)); s.prone += (+a.prone - s.prone) * (1 - Math.exp(-dt * (a.dive ? 12 : 6))); s.dive = !!a.dive; s.crouch += (+a.crouch - s.crouch) * e; s.sprint += (+sprint - s.sprint) * e; s.slide += (+!!a.slide - s.slide) * (1 - Math.exp(-dt * 14)); s.ads += (+ads - s.ads) * (1 - Math.exp(-dt * 8 * (statsOf(a).aim ?? 1)));
    a.sprinting = sprint;
  }
  function drown(a, dt) {
    const under = a.swim && headUnder(a.s.pos.y), air = a.air, n = breathe(a, dt);
    if (under !== !!a.under && a.near) { a.under = under; fx.splash(a.s.pos, 0.25, a === me); if (!under && air < AIR * 0.7) fx.play('gasp', a === me ? null : a.s.pos, 0.7, { far: 8 }); }
    if (!n) return;
    if (a.state === 'down') a.downHp -= n; else a.hp -= n;
    a.hurtT = 0;
    if (a === me) { fx.play('choke', null, 0.6); ui.hurt(null, n); }
    if ((a.state === 'down' ? a.downHp : a.hp) > 0) return;
    if (a.state === 'ground' && squad && !a.inJail && agents.some(m => m.team === a.team && m !== a && m.state === 'ground')) down(a, null, 'Drowned'); else kill(a, null, null, 'Drowned');
  }
  function air(a, dt, c) {
    const s = a.s, p = s.pos, P = a.p, fall = a.state === 'fall', fwd = Math.max(0, c.mx * Math.sin(a.yaw) + c.mz * Math.cos(a.yaw));
    const hs = fall ? 24 + 14 * fwd : 11, k = Math.min(1, dt * (fall ? 0.9 : 1.6));
    P.vx += (c.mx * hs - P.vx) * k; P.vz += (c.mz * hs - P.vz) * k;
    P.vy += ((fall ? -(40 + 18 * fwd) : -6.5) - P.vy) * Math.min(1, dt * (fall ? 0.7 : 2.5));
    p.x = clamp(p.x + P.vx * dt, -HALF + 40, HALF - 40); p.z = clamp(p.z + P.vz * dt, -HALF + 40, HALF - 40); p.y += P.vy * dt;
    const h = Math.max(world.floor(p.x, p.z, p.y + 0.5), -1.3);
    if (fall && (p.y - h < (a.cut ? 30 : 100) || (c.jump && p.y - h < 380))) { a.state = 'chute'; s.mode = 'chute'; P.vy *= 0.3; if (a === me || a.near) fx.play('chute', a === me ? null : p, 0.8, { far: 20 }); }
    else if (!fall && c.jump && p.y - h > 40) { a.state = 'fall'; s.mode = 'fall'; a.cut = true; } // cut away; it opens again by itself at 30 m
    if (p.y <= h) { p.y = h; a.state = 'ground'; s.mode = 'stand'; Object.assign(P, { vy: 0, grounded: true }); s.placed = false; if (a === me || a.near) fx.play('land', a === me ? null : p, 0.7, { far: 10 }); }
    s.vel.set(P.vx, 0, P.vz); Object.assign(s, { vy: P.vy, grounded: false, aimYaw: a.yaw, aimPitch: 0, ads: 0, sprint: 0 });
  }
  function tickAgent(a, dt, c) {
    const s = a.s, st = a.state;
    a.cool -= dt; a.hurtT += dt;
    if (a.cook) cookTick(a, dt, c);
    if (st === 'out') return;
    if (st === 'plane') { if (c.jump && G.plane) leave(a); return; }
    a.using = c.use;
    if (st !== 'ground') { a.vault = a.ledge = a.dive = s.vault = null; s.peek = 0; s.dive = false; }
    if (a.vault || a.dive) c = { ...c, fire: false, firePressed: false, reload: false, swap: false, slot: -1, plate: false, med: false, nade: false, use: false, melee: false, gear: false, aim: false }; // both hands busy
    const b = a.burn;
    if (b && ALIVE.has(st) && (b.t -= dt) <= 0) {
      b.t += BURN.every; if (!--b.left) a.burn = null;
      const at = chestOf(a, new V());
      if (a.near) fx.fire(at, 0.5);
      hurt(a, b.by, BURN.dmg, _d.set(0, -1, 0), at, false, b.kind);
      if (!ALIVE.has(a.state)) return;
    }
    if (st !== 'ground') { a.prone = false; s.prone = 0; }
    if (st !== 'ground' && st !== 'down') { a.swim = false; s.swim = 0; }
    if (st === 'ship') return crewTick(a, dt, c);
    if (st === 'jail') { if ((a.timer -= dt) <= 0 || !G.jailOpen) { if (G.jailOpen && rnd() < 0.5) redeploy(a); else a.state = 'out'; } return; }
    if (st === 'dead') { s.vel.set(0, 0, 0); if ((a.timer += dt) > (M.br ? 3 : 5) && !a.inJail) afterDeath(a); return; }
    if (st === 'down' && !(a.aided > G.t) && (a.timer -= dt) <= 0) return kill(a, a.downBy, null, null);
    if (a.inJail && G.duel && G.duel.t > 0) c = IDLE;
    if (st === 'ground') { if (a.swim || a.climb) s.act = s.reload = null; else actions(a, dt, c); } // both arms are busy swimming
    if (st === 'ride') rideTick(a, dt, c); else if (st === 'fall' || st === 'chute') air(a, dt, c); else walk(a, dt, c);
    if (ALIVE.has(a.state)) drown(a, dt);
    const z = G.zone;
    a.outside = !!z && !a.inJail && Math.hypot(s.pos.x - z.x, s.pos.z - z.z) > z.r;
    if (a.outside && ALIVE.has(a.state) && a.state !== 'ship' && (a.gas = (a.gas ?? 0) + dt) > 1) {
      a.gas = 0;
      if (a.state === 'down') a.downHp -= z.dps * 3; else a.hp -= z.dps;
      if (a === me) { fx.play('buzz', null, 0.35); ui.hurt(null, z.dps); }
      if ((a.state === 'down' ? a.downHp : a.hp) <= 0) kill(a, null, null, null);
    }
    if (a.hp < 50 && a.state === 'ground' && a.near && (a.drip = (a.drip ?? 0) + dt) > 0.6) { a.drip = 0; fx.drip(_v.set(s.pos.x, s.pos.y + 0.95, s.pos.z), s.pos.y); }
  }

  // ---------- what you can do here: pick up, revive, buy ----------
  function promptFor(a) {
    const S = G.ship;
    if (a.state === 'ship') return { kind: 'leave', text: S.landed ? 'Get out' : 'Jump out' };
    if (a.state === 'ride') return { kind: 'leave', text: a.ride.kind === 'heli' && !a.ride.landed ? 'Jump out' : 'Get out' };
    if (a.state === 'ground') for (const R of G.rides) if (!R.dead && R.hp > 0 && R.crew.includes(null) && R.pos.distanceTo(a.s.pos) < (R.kind === 'heli' || R.T.gun !== undefined ? 4.5 : 3.6)) return { kind: 'ride', R, text: 'Get in the ' + R.T.name };
    if (S && a.state === 'ground') {
      const p = a.s.pos, k = F.desk;
      if (Math.hypot(p.x - k.x, p.z - k.z) < 1.8 && Math.abs(p.y - k.y) < 1.2) {
        if (S.wait <= 0 && S.hp <= 0) return { kind: 'info', text: 'The gunship is burning' };
        if (S.wait > 0) return { kind: 'info', text: `A new gunship comes in ${Math.floor(S.wait / 60)}:${String(Math.floor(S.wait % 60)).padStart(2, '0')}` };
        if (S.team === a.team) return { kind: 'info', text: 'The gunship is yours: get in on the airfield' };
        if (S.crew.some(Boolean)) return { kind: 'info', text: 'The gunship is out' };
        return { kind: 'tower', text: S.taking === a ? `Taking the tower: ${Math.ceil(8 - S.takeT)} s` : 'Hold to take the tower and the gunship' };
      }
      if (S.team === a.team && S.wait <= 0 && S.hp > 0 && S.landed && Math.hypot(p.x - S.pos.x, p.z - S.pos.z) < 9 && S.crew.includes(null)) return { kind: 'ship', text: 'Get in the gunship' };
    }
    if (a.state !== 'ground') return null;
    if (a.climb) return a.climb.L.stops.some(k => Math.abs(k.y - a.s.pos.y) < 0.7) ? { kind: 'off', text: 'Get off the ladder' } : null;
    const p = a.s.pos, door = world.door(p, a.yaw);
    if (door) return { kind: 'door', door, text: door.open ? 'Close the door' : 'Open the door' };
    let best = null, bd = 2.2 * 2.2;
    for (const it of items) if (it.kind === 'gun' || it.kind === 'wear') { const d2 = (it.pos.x - p.x) ** 2 + (it.pos.z - p.z) ** 2; if (d2 < bd && Math.abs(it.base - p.y) < 1.5) { bd = d2; best = it; } }
    if (best) return { kind: 'gun', item: best, text: best.kind === 'wear' ? 'Put on ' + WEAR[best.wear].name : (a.guns.includes(best.gun) && !GUNS[best.gun].melee ? pairs(best.gun) && !a.att[best.gun]?.dual ? 'Take a second ' : 'Take ammo: ' : 'Pick up ') + GUNS[best.gun].name };
    const mate = M.size > 1 ? nearestMate(a, 'down', 1.8) : null;
    if (mate) return { kind: 'revive', text: 'Hold to revive ' + mate.name };
    for (const st of world.stations) if (!a.inJail && Math.hypot(st.x - p.x, st.z - p.z) < 2.6 && Math.abs(st.y - p.y) < 2) return { kind: 'buy', text: 'Open the buy station' };
    return null;
  }
  G.wares = () => WARES.filter(([id]) => !(M.zombie && id === 'uav') && (M.throws ? id === 'plates' || id === 'med' || id === 'uav' || id === 'rejoin' || NADES[id]?.thrown : (!GUNS[id] || allowed(M, id)) && !NADES[id]?.thrown) && (id !== 'rejoin' || (M.br && M.size > 1 && agents.some(a => a.team === me.team && a.state === 'out'))));
  G.buy = id => {
    const w = G.wares().find(x => x[0] === id);
    if (!w || me.state !== 'ground') return '';
    if (me.cash < w[2]) return 'Not enough cash';
    if (id === 'plates') { if (me.plates >= cap(me, 'plates')) return 'You carry all the plates you can'; me.plates = Math.min(cap(me, 'plates'), me.plates + 3); }
    else if (id === 'med') { if (me.meds >= cap(me, 'meds')) return 'You carry all the med kits you can'; me.meds++; }
    else if (id === 'ammo') { if (me.ammo >= cap(me, 'ammo')) return 'You carry all the ammo you can'; me.ammo = Math.min(cap(me, 'ammo'), me.ammo + 120); }
    else if (id === 'uav') G.uav = 40;
    else if (id === 'strike') me.strikes = (me.strikes ?? 0) + 1;
    else if (NADES[id]) { if (me.nades[id] >= room(me, id)) return 'You carry all of these you can'; me.nades[id] = Math.min(room(me, id), me.nades[id] + (id === 'rock' ? 5 : id === 'brick' ? 3 : 1)); if (!me.nades[me.nk]) me.nk = id; }
    else if (GEAR[id]) { if (me.kit[id] >= GEAR[id].max) return 'You carry all of these you can'; me.kit[id]++; if (!me.kit[me.kitPick]) me.kitPick = id; }
    else if (id === 'rejoin') { const m = agents.find(a => a.team === me.team && a.state === 'out'); if (!m) return ''; m.jailed = true; redeploy(m); }
    else giveGun(me, id);
    me.cash -= w[2];
    fx.play('cash', null, 0.6);
    return 'ok';
  };
  G.watch = () => { // who the camera follows
    if (me.state !== 'out') return me;
    return agents.find(a => a.team === me.team && ALIVE.has(a.state)) ?? (me.killedBy && ALIVE.has(me.killedBy.state) ? me.killedBy : agents.find(a => ALIVE.has(a.state))) ?? me;
  };
  function judge() {
    G.alive = agents.filter(a => ALIVE.has(a.state) || a.state === 'plane').length;
    if (G.over) return;
    if (M.br) {
      const live = new Set();
      for (const a of agents) if (ALIVE.has(a.state) || a.state === 'plane' || a.state === 'jail' || a.inJail || (a.state === 'dead' && (gear.beaconFor(a) || (!a.jailed && G.jailOpen)))) live.add(a.team);
      G.teamsLeft = live.size;
      if (!live.has(me.team)) G.over = { win: false, place: live.size + 1, teams };
      else if (live.size === 1) G.over = { win: true, place: 1, teams };
    } else if (M.zombie) {
      if (!agents.some(a => a.state === 'ground' || (a.state === 'dead' && gear.beaconFor(a)))) G.over = { win: false, zombie: true, round: G.horde.round };
    } else if (G.score[0] >= WAR_KILLS || G.score[1] >= WAR_KILLS || G.t >= WAR_TIME) G.over = { win: G.score[me.team] > G.score[1 - me.team], draw: G.score[0] === G.score[1], score: G.score.slice() };
    if (G.over) { G.over.kills = me.kills; ui.end(G.over); }
  }

  // ---------- drawing: only those near are animated every frame ----------
  let frame = 0;
  const ahead = new V();
  function animate(dt) {
    frame++;
    const cp = cam.position, f = cam.getWorldDirection(ahead), zoom = Math.tan(cam.fov * Math.PI / 360) / 0.7; // through a scope, far is near
    for (const a of agents) {
      const s = a.s, st = a.state, d = s.pos.distanceTo(cp), vis = st !== 'plane' && (st !== 'jail' || me.inJail && a.seated) && st !== 'ship' && (d < Q.vis * (me.vision ? 2 : 1) || a === me);
      if (vis && !a.vis) s.placed = false;
      const falling = st === 'dead' && !s.rag?.sleep; // bodies fall and settle even when not drawn
      a.vis = s.obj.visible = vis; a.near = vis && (d < Q.anim || a === me); // you are always drawn: the first-person camera sits at your eyes
      if (!falling && (!vis || ((st === 'out' || st === 'dead') && s.deadT > 2 && s.placed))) continue;
      if (st !== 'dead' && st !== 'out') s.setProtection(a.helmet?.lv ?? 0, a.vest.map(q => q.lv), a.pack);
      s.mesh.castShadow = d < 45;
      // near and in front: posed every frame; further off or behind the camera: less often, with the time saved up
      const behind = d > 10 && (s.pos.x - cp.x) * f.x + (s.pos.y - cp.y) * f.y + (s.pos.z - cp.z) * f.z < d * 0.3;
      const every = a === me || !s.placed ? 1 : behind || !vis ? 4 : d * zoom < 25 ? 1 : d * zoom < 50 ? 2 : 3;
      a.owed = (a.owed || 0) + dt;
      if ((frame + a.i) % every === 0) { s.update(Math.min(0.09, a.owed), world); a.owed = 0; }
    }
    for (const it of items) if (it.mesh.visible) it.mesh.rotation.y += dt * 0.8;
  }
  let itemT = 0;
  function itemsTick(dt) {
    for (let k = items.length - 1; k >= 0; k--) if (items[k].life !== undefined && (items[k].life -= dt) < 0) removeItem(items[k]);
    if ((itemT -= dt) > 0) return;
    itemT = 0.15;
    const cp = cam.position, r2 = Q.items * Q.items;
    for (const it of items) it.mesh.visible = it.pos.distanceToSquared(cp) < r2;
    for (const a of agents) {
      if (a.state !== 'ground') continue;
      const p = a.s.pos, rank = a.bot ? rankOf(a) : 0;
      for (let k = items.length - 1; k >= 0; k--) {
        const it = items[k];
        if (!it || Math.abs(it.pos.x - p.x) > 1.4 || Math.abs(it.pos.z - p.z) > 1.4 || Math.abs(it.base - p.y - 0.12) > 1.2) continue;
        if (it.from === a || (a === me && (!G.auto || it.kind === 'crate'))) continue; // what you dropped stays; you look through boxes yourself
        if ((it.kind === 'helmet' || it.kind === 'pack') && !useful(a, it, rank)) continue;
        if ((it.kind !== 'gun' && !(a.bot && (it.kind === 'att' || it.kind === 'gear'))) || (a.bot && useful(a, it, rank))) take(a, it);
      }
    }
  }

  G.tick = (dt, pc) => {
    G.t += dt;
    if ((G.hearT = (G.hearT ?? 0) - dt) <= 0) { G.hearT = 0.3; fx.indoor = indoors(cam.position); }
    for (let k = bullets.length - 1; k >= 0; k--) if (advance(bullets[k], dt)) bullets.splice(k, 1);
    const was = G.dark;
    G.dark = darkAt(M.br ? G.t / 2.5 : G.t + (M.clock ?? 0)); // a long match has one slow night
    if (was < 0.15 && G.dark >= 0.15) ui.toast('Night is coming: goggles lie in the buildings');
    if (pc.goggles) { // off, then each pair you carry
      const have = [null, ...Object.keys(GOGGLES).filter(k => me.gear[k])];
      me.vision = have[(have.indexOf(me.vision) + 1) % have.length];
      if (have.length === 1) ui.toast('No goggles: look in the buildings'); else fx.play('pickup', null, 0.35);
    }
    G.burning.length = 0;
    flyPlane(dt); zoneTick(dt); duelTick(dt); nadesTick(dt); blastsTick(dt); gear.tick(dt);
    if (S) shipTick(dt, pc);
    G.horde?.tick(dt); rescue.tick(dt);
    ridesTick(dt, pc); rocketsTick(dt); lockTick(dt, pc); dropsTick(dt); wantedTick(dt); G.marking.tick(dt);
    if (pc.strike && me.strikes > 0 && me.state === 'ground') { const w = world.ray(pc.aimO, pc.aimD, 500); if (w.t > 499) ui.toast('Aim at the ground, nearer'); else callStrike(me, pc.aimO.clone().addScaledVector(pc.aimD, w.t)); }
    if (pc.flare) { const T = vehicleOf(me); if (T && me.seat === 0 && !popFlares(T)) ui.toast(T.flares ? 'Flares are out' : 'No flares'); }
    G.uav = Math.max(0, G.uav - dt);
    me.yaw = pc.yaw; me.pitch = pc.pitch;
    for (const a of agents) { if (a.bot) brain(a, dt); tickAgent(a, dt, a.bot ? a.c : pc); }
    if ((G.promptT -= dt) <= 0) { G.promptT = 0.1; G.prompt = promptFor(me); }
    if (pc.usePressed && G.prompt?.kind === 'ship') board(me);
    if (pc.usePressed && G.prompt?.kind === 'ride') enter(me, G.prompt.R);
    if (pc.usePressed && G.prompt?.kind === 'door') { world.swing(G.prompt.door); fx.play('bolt', null, 0.4); G.promptT = 0; }
    if (pc.usePressed && G.prompt) { if (G.prompt.kind === 'gun') { take(me, G.prompt.item); G.prompt = null; } else if (G.prompt.kind === 'buy') ui.openBuy(); }
    itemsTick(dt);
    animate(dt);
    if ((G.judgeT -= dt) <= 0) { G.judgeT = 0.5; judge(); }
  };
  G.dispose = () => { G.horde?.dispose(); gear.dispose(); for (const m of [...G.rides.map(R => R.mesh), ...(S ? [S.mesh] : [])]) { scene.remove(m); m.traverse(o => o.geometry?.dispose()); } for (const r of G.rockets) scene.remove(r.mesh); for (const f of G.flares) scene.remove(f.m); for (const d of G.drops) scene.remove(d.mesh, d.mesh.userData.smoke); for (const a of agents) scene.remove(a.s.obj); for (const it of items.slice()) removeItem(it); if (G.plane) scene.remove(G.plane.mesh); if (G.zone) scene.remove(G.zone.wall); for (const n of G.nades) scene.remove(n.mesh); for (const b of G.bombs) scene.remove(b.mesh); for (const t of G.tanks) scene.remove(t.mesh); if (S) { scene.remove(S.mesh); fx.loop('alarm', 0); } };
  G.arc = aim => { // the way your grenade would go if thrown now
    const { o, vel } = toss(me, aim), n = { pos: o, vel, rest: false }, pts = [o.clone()], fuse = NADES[me.nk].thrown ? NADES[me.nk].fuse : Math.max(0.2, NADES[me.nk].fuse - (me.cook?.t ?? 0) - THROW.rel); // what the fuse has left
    n.nk = me.nk;
    for (let i = 1; i / 60 < fuse && !n.rest; i++) { flyNade(n, 1 / 60, false); if (i % 3 === 0 || n.rest) pts.push(n.pos.clone()); }
    pts.push(n.pos.clone()); pts.hit = n.hit;
    return pts;
  };
  // ---------- zombie mode: a squad in a town, the horde, and what comes between rounds ----------
  if (M.zombie) {
    const near = t => world.spots.filter(s => Math.hypot(s.x - t.x, s.z - t.z) < t.r + 25), town = world.towns.reduce((a, b) => near(b).length > near(a).length ? b : a), spots = near(town);
    G.front = new V(town.x, town.y, town.z);
    dropT = 1e9;
    const stand = (a, x, z) => { reset(a); place(a, x, z); a.state = 'ground'; };
    agents.forEach((a, k) => {
      stand(a, town.x + (k - 1.5) * 1.8, town.z - 4);
      Object.assign(a, a === me ? { ammo: 90, cash: 500 } : { ammo: 120, nades: { ...none(), frag: 1 } });
      if (a !== me) arm(a, ['smg', 'pistol']);
    });
    const restock = n => { // the fallen are back, and there is more to find and to buy
      const who = agents.find(a => a.state === 'ground') ?? me, best = n >= 6 ? 'lmg' : n >= 3 ? 'rifle' : 'smg'; // your squad cannot shop: it is handed better guns
      for (const [k, a] of agents.entries()) {
        if (a.state === 'down') { Object.assign(a, { state: 'ground', hp: 60, revive: 0 }); a.s.mode = 'stand'; }
        else if (a.state !== 'ground') { const p = who.s.pos; stand(a, p.x + (k - 1.5) * 0.8, p.z + 1); arm(a, ['pistol', null]); a.ammo = 90; }
        if (a !== me) { a.hp = 100; a.ammo = 150; a.nades.frag = 1; if (a.guns[0] !== best) arm(a, [best, 'pistol']); }
      }
      for (let k = 0; k < 14; k++) {
        const s = pick(spots), r = rnd(), at = new V(s.x + (rnd() - 0.5) * 2, s.y, s.z + (rnd() - 0.5) * 2);
        if (r < 0.34) addItem('ammo', at.x, at.y, at.z, { n: 60, life: 200 });
        else if (r < 0.54) addItem('plate', at.x, at.y, at.z, { n: 1, life: 200 });
        else if (r < 0.68) addItem('med', at.x, at.y, at.z, { n: 1, life: 200 });
        else if (r < 0.86) addItem('gun', at.x, at.y, at.z, { gun: lootGun(), life: 200 });
        else addItem('nade', at.x, at.y, at.z, { nk: 'frag', life: 200 });
      }
      if (n % 2 === 0) dropT = 0; // a supply drop every second round
    };
    G.horde = makeHorde({ world, scene, fx, cam, ui, G, Q, town, agents, me, hurt, addItem, restock });
    me.yaw = 0;
  }
  G.fire = fire; G.hurt = hurt; G.surface = surface; G.indoors = indoors; G.gunOf = gunOf; G.eyeOf = eyeOf; G.toss = toss; G.explode = explode; G.los = (a, t) => los(eyeOf(a, new V()), t); G.board = board; G.enter = enter; G.rideHurt = rideHurt; G.shipHurt = shipHurt;
  return G;
}

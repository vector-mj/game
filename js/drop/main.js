// Deadzone: a light 3D shooter. Pick a mode, jump from the plane, find gear, fight, and be the last one standing.
import { makeProtectHud } from './protecthud.js';
import * as THREE from '../../vendor/three.js';
import { makeWorld, HALF, SIZE } from './world.js';
import { makeSky, SUN, HORIZON } from './look.js';
import { makeWeather, pick as pickWeather } from './weather.js';
import { GUNS, makeGun, setDetail } from './soldier.js';
import { PARTS, fitted } from './guns.js';
import { itemIcon, gunIcon } from './icons.js';
import { makeLootWindow } from './lootbox.js';
import { makeObject } from './objects.js';
import { makeFx } from './fx.js';
import { makeGame, MODES, NADES, nadeName } from './game.js';
import { keepIn } from './moves.js';
import { SEATS } from './ship.js';
import { GEAR } from './gear.js';
import { SLOTS, makeHotbar, has, choose, settle, handHint } from './hotbar.js';
import { makeNight, GOGGLES } from './night.js';
import { LAST } from './zombies.js';
import { ACTIONS, binds, keyName, editKeys, editLayout, loadLayout, stickLook } from './controls.js';
import { AIR, headUnder } from './swim.js';
import { makeLobby } from './lobby.js';
import { KINDS, drawMarks, clickMarks, makeMarkView, makePinger } from './marks.js';
loadLayout();

const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), fmt = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const touch = matchMedia('(pointer: coarse)').matches, low = (localStorage.getItem('drop-quality') ?? (touch ? 'low' : 'high')) === 'low';
const Q = low ? { aa: false, ratio: 1, shadow: 1024, range: 35, horde: 28, view: 480, vis: 110, anim: 55, items: 40 } : { aa: true, ratio: 2, shadow: 2048, range: 60, horde: 44, view: 950, vis: 220, anim: 100, items: 70 };
setDetail(low);
document.body.classList.toggle('touch', touch);

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: Q.aa, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.ratio));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(HORIZON, Q.view * 0.35, Q.view);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, Q.view + 200);
const sky = makeSky();
sky.scale.setScalar(Q.view + 100); sky.renderOrder = -1;
const sun = new THREE.DirectionalLight(0xffe4bc, 3.3), sc = sun.shadow.camera;
sun.castShadow = true; sun.shadow.mapSize.set(Q.shadow, Q.shadow); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
sc.left = sc.bottom = -Q.range; sc.right = sc.top = Q.range; sc.near = 1; sc.far = 450;
const hemi = new THREE.HemisphereLight(0xbcd6f5, 0x7d6a4a, 1.6), weather = makeWeather(scene, low ? 400 : 1400);
scene.add(sky, sun, sun.target, hemi);
// the hour of the day is one set of numbers here; change these three and the weather still lays over them
function setWeather(kind) { weather.set(kind); sun.intensity = 3.3 * weather.sun; hemi.intensity = 1.6 * weather.ambient; weather.haze(scene.fog.color.copy(HORIZON)); fogFar = Q.view * weather.range; chunksAt = 0; world.sight = weather.range; }

await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); // let "Making the island" show first
const world = makeWorld(7, { grass: low ? 32 : 55, rich: !low }), fx = makeFx(scene, { low });
scene.add(world.group, world.water);
for (const st of world.stations) { const m = makeObject('station'); m.position.set(st.x, st.y, st.z); scene.add(m); } // the shells round the buy stations
fx.blood = localStorage.getItem('drop-blood') !== 'off';
$('loading').hidden = true;
const night = makeNight({ scene, renderer, sun, hemi, canvas: renderer.domElement, world, vis: Q.vis });

let G = null, mode = 'solo', yaw = 0, pitch = 0, paused = false, buying = false, looting = false, debt = 0, shake = 0, flashT = 0, bigMap = false;

// ---------- controls: keyboard and mouse, touch, gamepad ----------
const keys = new Set(), stick = { id: null, x: 0, z: 0, ox: 0, oy: 0, run: false }, look = { id: null, x: 0, y: 0 };
const edge = { jump: false, fire: false, reload: false, swap: false, slot: -1, plate: false, med: false, use: false, nade: false, nadeNext: false, gear: false, gearNext: false, seat: false, flare: false, strike: false, goggles: false, melee: false, aim: false };
let pov = localStorage.getItem('drop-view') === 'first' ? 'first' : 'third'; // first or third person
const switchView = () => { pov = pov === 'first' ? 'third' : 'first'; localStorage.setItem('drop-view', pov); camY = null; ui.toast(pov === 'first' ? 'First person' : 'Third person'); };
let jumpHeld = false, downHeld = false, aimHeld = false, aimTap = false, crouch = false, prone = false, aiming = false, noFire = false, noAim = false, fireHeld = false, useHeld = false, padRun = false, padWas = [], wheelAt = 0, handWas = null, tilt = 0; // tilt: the lean held on by the phone buttons, -1 left, 1 right
const canvas = renderer.domElement, locked = () => document.pointerLockElement === canvas, lock = () => { if (!touch) canvas.requestPointerLock()?.catch?.(() => {}); };
const active = () => G && !paused && !buying;
const toggleCrouch = () => { crouch = prone || !crouch; prone = false; }, toggleProne = () => { prone = !prone; crouch = false; };
const SPEEDS = [0.5, 0.75, 1, 1.5, 2, 3]; let sens = +localStorage.getItem('drop-mouse') || 1;
function turn(dx, dy, pad) { if (!pad) { dx *= sens; dy *= sens; } const zm = G && G.stats(G.me).zoom, z = zm && G.me.s.ads > 0.8 ? 1 / zm : G?.me.s.ads > 0.5 ? 0.55 : 1; yaw -= dx * z; pitch = clamp(pitch - dy * z, -1.35, 1.35); }
const K = id => keyName(binds[id][0]), held = id => binds[id].some(c => keys.has(c)) ? 1 : 0, bound = c => Object.values(binds).some(v => v.includes(c));
const loot = makeLootWindow($('loot'), () => ui.toast('You carry all you can'));
function lootHud() { // opens by itself at a box; the match goes on and the mouse stays with the game
  const near = !looting && !paused && !buying && !G.over && G.me.state === 'ground' ? G.nearby() : [];
  loot.show(near.some(e => e.box) ? near : []);
}
function press(code) { // a key, mouse button or wheel step goes down
  keys.add(code);
  if (!active()) return;
  if (loot.key(code)) return lootHud();
  for (const id in binds) if (binds[id].includes(code)) {
    const slot = SLOTS.find(s => s[1] === id && !id.startsWith('slot'));
    if (slot && G.me.state !== 'ship') pick(slot[0]); // in the gunship the number keys are seats
    else if (id === 'jump' && prone) prone = false; // get up first
    else if (id in edge) edge[id] = true;
    else if (id === 'slot1' || id === 'slot2') edge.slot = +id[4] - 1;
    else if (id === 'crouch') toggleCrouch();
    else if (id === 'prone') toggleProne();
    else if (id === 'map') mapOpen(!bigMap);
    else if (id === 'ping' && G.me.state !== 'dead') pinger.down();
    else if (id === 'view') switchView();
    else if (id === 'bag') showBag(!looting);
  }
}
// the bar at the bottom: a slot takes its thing in hand, a gun slot brings that gun up
function pick(id) {
  if (!active()) return;
  const me = G.me;
  if (id === 'nade' && aiming && has(me, id)) me.hand = id; // already aiming: this changes the kind
  if (!choose(me, id)) return;
  if (id.startsWith('gun')) edge.slot = +id[3] - 1;
  aiming = aimTap = false;
}
function barSlots(me) {
  return SLOTS.filter(([id]) => has(me, id)).map(([id, action]) => {
    const gun = id.startsWith('gun') ? me.guns[+id[3] - 1] : id === 'blade' ? me.blade : null;
    const on = me.hand ? me.hand === id : (aiming && id === 'nade') || id === 'gun' + (me.slot + 1);
    return { id, on, key: touch ? '' : K(action),
      img: gun ? `<img alt="" src="${gunIcon(gun, me.att[gun])}">` : itemIcon(id, id === 'nade' ? me.nk : id === 'gear' ? me.kitPick : 1),
      n: id === 'nade' ? me.nades[me.nk] : id === 'gear' ? me.kit[me.kitPick] : id === 'med' ? me.meds : gun && !GUNS[gun].melee ? me.mag[gun] ?? 0 : '',
      name: gun ? GUNS[gun].name : id === 'nade' ? nadeName(me.nk) : id === 'gear' ? GEAR[me.kitPick].name : 'Med kit' };
  });
}
function barDraw() {
  if (!G || G.over || G.me.state === 'dead') return bar.hide();
  const me = G.me, slots = barSlots(me), held = slots.find(s => s.id === me.hand);
  bar.show(slots, held ? `${held.name} · ${handHint(me, touch ? 'Fire' : K('fire'))}` : '');
}
const bar = makeHotbar($('hotbar'), $('bagbox'), $('bagmenu'), {
  me: () => G.me, entry: i => kept[i], pick, use: k => { edge[k] = true; }, closeBag: () => showBag(false),
  refresh: () => { if (looting) fillBag(); barDraw(); },
});
addEventListener('keydown', e => {
  if (e.code === 'Escape' && buying) closeBuy();
  if (e.code === 'Escape' && looting) showBag(false);
  if (e.code === 'Escape' && bigMap && active() && !touch) { bigMap = false; pause(); }
  if (active() && bound(e.code)) e.preventDefault(); // Tab, Space and the like stay in the game
  if (!e.repeat) press(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); fireHeld = useHeld = jumpHeld = downHeld = false; });
canvas.addEventListener('mousedown', e => {
  if (!active() || touch) return;
  if (!locked()) { if (looting) showBag(false); bigMap = false; return lock(); }
  e.preventDefault(); press('Mouse' + e.button);
});
addEventListener('mouseup', e => { if (locked() && e.button > 2) e.preventDefault(); keys.delete('Mouse' + e.button); });
addEventListener('wheel', e => { if (!active() || !e.deltaY || performance.now() - wheelAt < 200) return; wheelAt = performance.now(); if (loot.wheel(e.deltaY)) return; const c = e.deltaY < 0 ? 'WheelUp' : 'WheelDown'; press(c); keys.delete(c); }, { passive: true });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => { if (!locked() || !active()) return; if (pinger.open) pinger.move(e.movementX, e.movementY); else turn(e.movementX * 0.0022, e.movementY * 0.0022); });
document.addEventListener('pointerlockchange', () => { if (!locked() && G && !paused && !buying && !looting && !bigMap && !G.over && !touch) pause(); });

const zone = $('stickzone'), ring = $('stick');
zone.addEventListener('pointerdown', e => { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; zone.setPointerCapture(e.pointerId); ring.style.cssText = `${stickLook()}display:block;left:${e.clientX}px;top:${e.clientY}px`; });
zone.addEventListener('pointermove', e => {
  if (e.pointerId !== stick.id) return;
  const dx = e.clientX - stick.ox, dy = e.clientY - stick.oy, d = Math.hypot(dx, dy), m = Math.min(d, 50) / (d || 1);
  stick.x = dx * m / 50; stick.z = -dy * m / 50; stick.run = dy < -80;
  $('knob').style.transform = `translate(${dx * m}px, ${dy * m}px)`;
});
const letGo = e => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.z = 0; stick.run = false; ring.style.display = 'none'; $('knob').style.transform = ''; };
zone.addEventListener('pointerup', letGo); zone.addEventListener('pointercancel', letGo);
const lookStart = e => Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY }), lookMove = e => { if (e.pointerId !== look.id || !active()) return; turn((e.clientX - look.x) * 0.006, (e.clientY - look.y) * 0.006); look.x = e.clientX; look.y = e.clientY; };
canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { bigMap = false; lookStart(e); } });
canvas.addEventListener('pointermove', lookMove);
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => { if (e.pointerId === look.id) look.id = null; });
const fireBtn = $('fire'); // hold to shoot, and drag it to aim at the same time
fireBtn.addEventListener('pointerdown', e => { fireHeld = true; edge.fire = true; fireBtn.setPointerCapture(e.pointerId); lookStart(e); });
fireBtn.addEventListener('pointermove', lookMove);
for (const ev of ['pointerup', 'pointercancel']) fireBtn.addEventListener(ev, e => { fireHeld = false; if (e.pointerId === look.id) look.id = null; });
const tap = (id, f) => $(id).addEventListener('pointerdown', e => { e.stopPropagation(); f(); });
tap('bag', () => showBag(!looting));
tap('jump', () => { if (prone) prone = false; else edge.jump = true; }); tap('prone', toggleProne); tap('reload', () => { edge.reload = true; }); tap('plate', () => { edge.plate = true; }); tap('med', () => { edge.med = true; });
tap('gear', () => { edge.gear = true; }); tap('gearNext', () => { edge.gearNext = true; }); tap('swap', () => { edge.swap = true; }); tap('seat', () => { edge.seat = true; }); tap('kind', () => { edge.nadeNext = true; });
tap('leanl', () => { tilt = tilt < 0 ? 0 : -1; }); tap('leanr', () => { tilt = tilt > 0 ? 0 : 1; }); tap('crouch', toggleCrouch); tap('pov', switchView); tap('flare', () => { edge.flare = true; }); tap('strike', () => { edge.strike = true; }); tap('goggles', () => { edge.goggles = true; }); tap('melee', () => { edge.melee = true; }); tap('aim', () => { if (aiming) edge.aim = true; else aimTap = !aimTap; }); if (touch) { tap('weapon', () => { edge.swap = true; }); }
// ---------- marks: the button, the wheel, the signs and the map ----------
let pingTouch = null, mapAt = null;
const pinger = makePinger($('wheel'), () => [pc.aimO.clone(), pc.aimD.clone()], (ray, kind) => { if (!G.marking.ping(G.me, ...ray, kind)) ui.toast('Nothing there to mark'); }), markView = makeMarkView($('hud'));
function mapOpen(on) { bigMap = on; if (!touch) { if (on) document.exitPointerLock?.(); else lock(); } } // open, the mouse is free to click on it
$('ping').addEventListener('pointerdown', e => { e.stopPropagation(); if (!active()) return; $('ping').setPointerCapture(e.pointerId); pingTouch = { id: e.pointerId, x: e.clientX, y: e.clientY }; pinger.down(); });
$('ping').addEventListener('pointermove', e => { if (e.pointerId !== pingTouch?.id) return; pinger.move(e.clientX - pingTouch.x, e.clientY - pingTouch.y); pingTouch.x = e.clientX; pingTouch.y = e.clientY; });
$('ping').addEventListener('pointerup', () => { pingTouch = null; });
$('ping').addEventListener('pointercancel', () => { pingTouch = null; pinger.cancel(); });
$('map').addEventListener('pointerdown', e => {
  e.stopPropagation(); e.preventDefault();
  if (!G || paused) return;
  const m = $('map'), k = m.width / m.clientWidth;
  if (bigMap) clickMarks(G.marking, mapAt, e.offsetX * k, e.offsetY * k, devicePixelRatio);
  else if (touch) mapOpen(true);
});
tap('use', () => { edge.use = true; useHeld = true; });
for (const [id, set] of [['jump', v => { jumpHeld = v; }], ['crouch', v => { downHeld = v; }]]) { $(id).addEventListener('pointerdown', () => set(true)); for (const ev of ['pointerup', 'pointercancel']) $(id).addEventListener(ev, () => set(false)); } tap('throw', () => { edge.nade = true; }); tap('nade', () => { edge.nadeNext = true; });
for (const ev of ['pointerup', 'pointercancel']) $('use').addEventListener(ev, () => { useHeld = false; });
$('pause').onclick = () => pause();

const pc = { mx: 0, mz: 0, run: false, aim: false, jump: false, crouch: false, fire: false, firePressed: false, reload: false, swap: false, slot: -1, plate: false, med: false, use: false, usePressed: false, gear: false, gearNext: false, nade: false, nadeNext: false, prone: false, up: false, down: false, yaw: 0, pitch: 0, aimO: new THREE.Vector3(), aimD: new THREE.Vector3(0, 0, 1) };
function controls(dt) {
  if (G?.me.state === 'ship' || G?.me.state === 'ride' || G?.me.swim) crouch = false; // in the water, hold it to dive
  if (G?.me.state !== 'ground') { prone = false; tilt = 0; }
  const g = navigator.getGamepads?.()[0], dz = v => Math.abs(v ?? 0) < 0.15 ? 0 : v, b = i => !!g?.buttons[i]?.pressed, hit = i => b(i) && !padWas[i];
  if (g) {
    turn(dz(g.axes[2]) * 3 * dt, dz(g.axes[3]) * 2.4 * dt, true);
    if (hit(0)) edge.jump = true; if (hit(1)) toggleCrouch(); if (hit(9)) toggleProne(); if (hit(6)) edge.aim = true; if (hit(3)) edge.swap = true; if (hit(4)) edge.plate = true; if (hit(5)) edge.med = true; if (hit(10)) padRun = true; if (hit(12)) mapOpen(!bigMap); if (hit(8)) switchView(); if (hit(15)) edge.seat = true; if (hit(11)) edge.flare = true; if (hit(13)) edge.nade = true; if (hit(14)) edge.nadeNext = true;
    if (hit(2)) { if (G?.prompt) edge.use = true; else edge.reload = true; }
    if (hit(7)) edge.fire = true;
    padWas = g.buttons.map(x => x.pressed);
  }
  let x = held('right') - held('left') + stick.x + dz(g?.axes[0]), z = held('forward') - held('back') + stick.z - dz(g?.axes[1]);
  const m = Math.hypot(x, z);
  if (m > 1) { x /= m; z /= m; }
  if (m < 0.3) padRun = false;
  const s = Math.sin(yaw), c = Math.cos(yaw), on = active();
  // the grenade: first press shows where it would go, then throw or fire sends it, aim puts it away
  const me = G?.me, able = on && !me.swim && (me.state === 'ground' || (me.state === 'ride' && me.seat > 0)) && Object.values(me.nades).some(Boolean);
  const fireIn = fireHeld || held('fire') || b(7), aimIn = aimHeld || held('aim') || b(6);
  let toss = false;
  if (on && me.hand && (edge.swap || edge.slot >= 0 || edge.reload || edge.aim)) { me.hand = null; aiming = edge.swap = false; noAim = noFire = true; } // back to the gun
  if (me) settle(me);
  if (handWas && !me?.hand) noFire = true; // the last one is gone: the held trigger does not fire the gun
  handWas = me?.hand;
  if (!able) aiming = false;
  else if (me.hand === 'nade') { aiming = !me.s.act; if (aiming && (edge.nade || edge.fire)) { aiming = false; toss = noFire = true; } }
  else if (!aiming) { if (edge.nade) { aiming = true; if (!me.nades[me.nk]) edge.nadeNext = true; } }
  else if (edge.aim || edge.swap || edge.slot >= 0 || edge.reload || edge.plate || edge.med || edge.gear) { aiming = false; noAim = noFire = true; }
  else if ((edge.nade || edge.fire) && !me.s.act) { aiming = false; toss = noFire = true; }
  if (!fireIn) noFire = false;
  if (!aimIn) noAim = false;
  Object.assign(pc, {
    mx: on ? s * z - c * x : 0, mz: on ? c * z + s * x : 0, ax: on ? x : 0, az: on ? z : 0, seat: on && edge.seat, lean: on ? held('leanr') - held('leanl') || tilt : 0, flare: on && edge.flare, strike: on && edge.strike, goggles: on && edge.goggles, melee: on && !aiming && edge.melee, run: held('sprint') || stick.run || padRun, aim: on && !aiming && !noAim && (aimIn || aimTap), crouch, prone,
    fire: on && !aiming && !noFire && fireIn, firePressed: on && !aiming && !toss && edge.fire, jump: on && edge.jump, reload: edge.reload, swap: edge.swap, slot: edge.slot, plate: edge.plate, med: edge.med, use: on && (useHeld || held('use') || b(2)), usePressed: on && edge.use, nade: toss, nadeNext: edge.nadeNext, gear: on && edge.gear, gearNext: on && edge.gearNext, up: on && (held('jump') || jumpHeld || b(0)), down: on && (held('crouch') || downHeld || b(1)), yaw, pitch,
  });
  Object.assign(edge, { jump: false, fire: false, reload: false, swap: false, slot: -1, plate: false, med: false, use: false, nade: false, nadeNext: false, gear: false, gearNext: false, seat: false, flare: false, strike: false, goggles: false, melee: false, aim: false });
  return pc;
}

// ---------- camera: from the plane, falling, over the shoulder, through the sight ----------
let sights = 0; // how far the camera is in to the sights
const cf = new THREE.Vector3(), cr = new THREE.Vector3(), piv = new THREE.Vector3(), dir = new THREE.Vector3(), tp = new THREE.Vector3(), eye = new THREE.Vector3();
const lockAt = new THREE.Vector3(), tags = [], SHOWN = new Set(['ground', 'down', 'ride', 'ship', 'fall', 'chute']);
let warnT = 0, camY = null, air = false, fogFar = Q.view, chunksAt = 0;
function view(dt) {
  let fov = 70;
  if (!G) {
    fov = lobby.view(dt); air = false;
  } else {
    G.me.s.fp = G.me.s.scoped = G.me.s.first = false;
    const me = G.me, w = G.watch(), mine = w === me, st = w.state, yw = mine ? yaw : w.yaw, pt = mine ? pitch : w.pitch * 0.5, p = w.s.pos;
    cf.set(Math.sin(yw) * Math.cos(pt), Math.sin(pt), Math.cos(yw) * Math.cos(pt)); cr.set(-Math.cos(yw), 0, Math.sin(yw));
    air = st === 'plane' || st === 'ship' || (st === 'ride' && w.ride.kind === 'heli' && p.y - world.height(p.x, p.z) > 40) || ((st === 'fall' || st === 'chute') && p.y - world.height(p.x, p.z) > 40);
    if (st === 'plane' && G.plane) { camera.position.copy(G.plane.pos).addScaledVector(cf, -55); camera.position.y += 8; camera.lookAt(G.plane.pos); camY = null; }
    else if (st === 'ship' && G.ship) {
      const S = G.ship, k = w.seat, sd = k === 1 ? 3.5 : -3.5;
      if (k === 0) { piv.copy(S.pos); piv.y += 3; camera.position.copy(piv).addScaledVector(cf, -32); camera.position.y += 7; camera.lookAt(dir.copy(piv).addScaledVector(cf, 14)); }
      else { piv.copy(p); piv.y += k === 3 ? -1.5 : 1.5; if (k < 3) { piv.x += Math.cos(S.yaw) * sd; piv.z -= Math.sin(S.yaw) * sd; } camera.position.copy(piv); camera.lookAt(dir.copy(piv).add(cf)); fov = mine && pc.aim ? 30 : 62; }
      camY = null;
    } else if (st === 'ride' && mine && w.seat === 0 && pov === 'third') { // behind the car or the helicopter you drive
      const R = w.ride, heli = R.kind === 'heli';
      piv.copy(R.pos); piv.y += heli ? 2.4 : 1.7;
      camera.position.copy(piv).addScaledVector(cf, heli ? -13 : -7.5); camera.position.y += heli ? 2.5 : 1.4;
      camera.position.y = Math.max(camera.position.y, world.floor(camera.position.x, camera.position.z, camera.position.y) + 0.5, 0.9); // nor under the sea
      camera.lookAt(dir.copy(piv).addScaledVector(cf, 6));
      fov = 70 + Math.min(14, Math.abs(R.speed) * 0.35); camY = null;
    } else if (st === 'fall' || st === 'chute') {
      piv.copy(p); piv.y += st === 'fall' ? 1 : 2.6;
      camera.position.copy(piv).addScaledVector(cf, st === 'fall' ? -6 : -10);
      camera.position.y = Math.max(camera.position.y, world.height(camera.position.x, camera.position.z) + 1);
      camera.lookAt(dir.copy(piv).addScaledVector(cf, 4));
      fov = st === 'fall' ? 80 : 72; camY = null;
    } else if (st === 'dead' && mine && !me.inJail) {
      orbit += dt * 0.4;
      camera.position.set(p.x + Math.sin(orbit) * 4, p.y + 2.6, p.z + Math.cos(orbit) * 4); camera.lookAt(p.x, p.y + 0.4, p.z);
    } else {
      const zoom = G.stats(w).zoom, first = mine && pov === 'first';
      // while aim is held the view stays at the sights, though the gun goes down to swap, plate, heal or throw
      const ads = sights = mine ? (pc.aim && st !== 'down' && !w.swim ? Math.max(sights, w.s.ads) : w.s.ads) : 0;
      if (first) { // at the eyes, the steps' bounce smoothed
        const e = w.s.eye;
        camY = camY === null ? e.y : camY + (e.y - camY) * Math.min(1, dt * 18);
        keepIn(world, piv.set(p.x, p.y + 0.6, p.z), camera.position.set(e.x, camY, e.z), 0.12); // a head can stick out past what stops the body
        fov = lerp(74, zoom ? 74 / zoom : 56, ads);
      } else {
        const h = st === 'down' ? 0.8 : lerp(lerp(lerp(1.62, 1.07, w.s.crouch), 0.7, w.s.prone), headUnder(p.y) ? 1.15 : 1.75, w.s.swim) - 0.15 * w.s.slide;
        camY = camY === null ? p.y + h : camY + (p.y + h - camY) * Math.min(1, dt * 14);
        let side = 0.35 + 0.5 * w.s.peek;
        side = Math.sign(side) * Math.min(Math.abs(side), Math.max(0, world.ray(piv.set(p.x, camY, p.z), dir.copy(cr).multiplyScalar(Math.sign(side)), 1.1).t - 0.2)); // not out through a wall
        piv.set(p.x, camY, p.z).addScaledVector(cr, side);
        dir.copy(cf).multiplyScalar(-2.1).addScaledVector(cr, 0.25);
        const len = dir.length(), hit = world.ray(piv, dir.normalize(), len + 0.3).t, k = clamp((ads - 0.15) / 0.7, 0, 1);
        tp.copy(piv).addScaledVector(dir, clamp(hit - 0.3, 0, len)); // back against a wall, the eye stays on this side of it
        tp.y -= 0.5; world.push(tp, 0.12, 0.6); tp.y += 0.5; // and a little off a wall beside it, or its edge would show the other side
        camera.position.lerpVectors(tp, keepIn(world, dir.set(p.x, p.y + 0.6, p.z), eye.copy(w.s.eye), 0.12), k * k * (3 - 2 * k));
        fov = lerp(70, zoom ? 70 / zoom : 52, ads);
      }
      if (w.swim) camera.position.y = headUnder(p.y) ? Math.max(Math.min(camera.position.y, -0.6), world.height(camera.position.x, camera.position.z) + 0.3) : Math.max(camera.position.y, 0.6); // on the same side of the surface as your head, clear of the waves
      camera.lookAt(dir.copy(camera.position).add(cf));
      const sway = mine ? (G.stats(w).sway ?? 0) * clamp((ads - 0.85) / 0.15, 0, 1) * (w.prone ? 0.35 : w.crouch ? 0.6 : 1) * 0.0025 : 0; // a fitted scope drifts; the shots go with it
      if (sway) { const t = performance.now() / 1000; camera.rotateX(Math.sin(t * 1.7) * sway); camera.rotateY(Math.sin(t * 1.1) * sway); }
      w.s.fp = first || (mine && ads > 0.55); w.s.first = first || (mine && ads > 0.55 && !!w.s.act); w.s.scoped = mine && !!zoom && ads > 0.85;
    }
    camera.getWorldDirection(pc.aimD);
    G.eyeOf(me, eye);
    pc.aimO.copy(camera.position).addScaledVector(pc.aimD, Math.max(0, tp.subVectors(eye, camera.position).dot(pc.aimD)));
    if (shake > 0.001) { camera.rotateX((Math.random() - 0.5) * shake * 0.02); camera.rotateY((Math.random() - 0.5) * shake * 0.02); shake *= Math.exp(-dt * (shake > 1 ? 4 : 12)); }
  }
  camera.fov += (fov * (G ? lobby.scale : 1) - camera.fov) * Math.min(1, dt * 12);
  camera.near = air ? 0.5 : G?.me.s.scoped ? 0.7 : 0.05; // through a low scope your own arms would show
  camera.far = air ? 2600 : Q.view + 200;
  camera.updateProjectionMatrix();
  fogFar += ((air ? 1700 * Math.min(1, weather.range * 1.4) : Q.view * weather.range) - fogFar) * Math.min(1, dt * 0.8);
  scene.fog.far = fogFar; scene.fog.near = fogFar * 0.35;
  if ((chunksAt -= dt) <= 0) { chunksAt = 0.4; world.show(camera.position.x, camera.position.z, Math.max(fogFar, Q.view), camera.position.y); }
  sky.position.copy(camera.position);
  weather.tick(dt, camera.position, world, G?.me.inJail);
  const at = G ? G.watch().s.pos : camera.position;
  sun.position.copy(at).addScaledVector(SUN, 220); sun.target.position.copy(at);
  fx.ears.copy(camera.position); fx.right.set(-Math.cos(yaw), 0, Math.sin(yaw));
}

// ---------- below the surface: blue-green haze, no sky, dull sounds ----------
const DEEP = new THREE.Color(0x0e4450), wetSea = new THREE.Color();
function underwater() { // after the night, which sets the haze afresh every frame
  const depth = -camera.position.y, under = !!G && depth > 0;
  sky.visible = !under; scene.background = under ? wetSea.copy(DEEP).multiplyScalar(Math.max(0.25, 1 - depth / 14) * (1 - 0.8 * G.dark)) : null;
  if (under) { scene.fog.color.copy(wetSea); scene.fog.near = 0.5; scene.fog.far = 28; }
  if (under && G.zone) G.zone.wall.visible = false; // its bands show as a hard strip down here
  $('under').hidden = !under;
  fx.underwater(under); fx.loop('deep', under && !paused && !G.over ? 0.5 : 0);
}

// ---------- the grenade's way through the air: dots, and a big one where it ends ----------
const dots = (n, size) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffe14a, size: size * devicePixelRatio, sizeAttenuation: false, depthTest: false, transparent: true, fog: false })); p.frustumCulled = false; p.visible = false; p.renderOrder = 9; scene.add(p); return p; };
const arcLine = dots(80, 4), arcEnd = dots(1, 10);
function drawArc() {
  arcLine.visible = arcEnd.visible = !!(G && aiming);
  if (!arcLine.visible) return;
  const pts = G.arc(pc.aimD), end = pts.pop(), a = arcLine.geometry.attributes.position;
  const n = Math.min(pts.length, a.count);
  for (let i = 0; i < n; i++) a.setXYZ(i, pts[i].x, pts[i].y, pts[i].z);
  a.needsUpdate = true; arcLine.geometry.setDrawRange(0, n);
  arcEnd.geometry.attributes.position.setXYZ(0, end.x, end.y, end.z); arcEnd.geometry.attributes.position.needsUpdate = true;
}

// ---------- the map: north up, around you, or the whole island ----------
const MAPN = 256, mapImg = document.createElement('canvas'), toMap = v => (v + HALF) / SIZE * MAPN;
const NAMES = ['Pinewatch', 'Saltmarsh', 'Redcliff', 'Millbrook', 'Stonegate', 'Ashford', 'Hollow Bay', 'Ironwood'];
mapImg.width = mapImg.height = MAPN;
{
  const g = mapImg.getContext('2d'), img = g.createImageData(MAPN, MAPN), c = new THREE.Color();
  for (let j = 0; j < MAPN; j++) for (let i = 0; i < MAPN; i++) {
    const x = (i + 0.5) / MAPN * SIZE - HALF, z = (j + 0.5) / MAPN * SIZE - HALF, h = world.height(x, z);
    if (h < 0) c.setRGB(0.22, 0.4, 0.5).multiplyScalar(clamp(1 + h / 50, 0.6, 1)); else if (h < 3) c.setRGB(0.78, 0.73, 0.55); else if (h > 95) c.setRGB(0.56, 0.54, 0.5); else c.setRGB(0.38, 0.5, 0.29).multiplyScalar(0.85 + h / 400);
    c.multiplyScalar(clamp(1 - (world.height(x + 8, z - 8) - h) * 0.03, 0.7, 1.3));
    img.data.set([c.r * 255, c.g * 255, c.b * 255, 255], (j * MAPN + i) * 4);
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = 'rgba(225,215,185,.7)'; g.lineWidth = 1;
  for (const [ax, az, bx, bz] of world.roads) { g.beginPath(); g.moveTo(toMap(ax), toMap(az)); g.lineTo(toMap(bx), toMap(bz)); g.stroke(); }
  g.fillStyle = 'rgba(205,200,190,.8)';
  for (const t of world.towns) { g.beginPath(); g.arc(toMap(t.x), toMap(t.z), t.r / SIZE * MAPN, 0, 7); g.fill(); }
  const Fd = world.field;
  if (Fd) { g.fillRect(toMap(Fd.x - 230), toMap(Fd.z - 60), 460 / SIZE * MAPN, 120 / SIZE * MAPN); g.fillStyle = 'rgba(70,70,70,.9)'; g.fillRect(toMap(Fd.x - 210), toMap(Fd.z - 12), 420 / SIZE * MAPN, Math.max(1, 24 / SIZE * MAPN)); }
}
const mapC = $('map'), mg = mapC.getContext('2d');
function drawMap() {
  mapC.classList.toggle('big', bigMap);
  const W = Math.round(mapC.clientWidth * devicePixelRatio);
  if (mapC.width !== W) mapC.width = mapC.height = W;
  const me = G.me, w = G.watch(), p = w.state === 'plane' && G.plane ? G.plane.pos : w.s.pos, span = bigMap ? SIZE : 520, cx = bigMap ? 0 : p.x, cz = bigMap ? 0 : p.z, k = W / span;
  const X = x => (x - cx) * k + W / 2, Z = z => (z - cz) * k + W / 2, dot = (x, z, r, c) => { mg.fillStyle = c; mg.beginPath(); mg.arc(X(x), Z(z), r, 0, 7); mg.fill(); };
  mg.fillStyle = '#2b4a58'; mg.fillRect(0, 0, W, W);
  mg.drawImage(mapImg, toMap(cx - span / 2), toMap(cz - span / 2), span / SIZE * MAPN, span / SIZE * MAPN, 0, 0, W, W);
  const f = devicePixelRatio;
  if (bigMap) { mg.font = `600 ${11 * f}px system-ui`; mg.textAlign = 'center'; mg.fillStyle = '#fff'; world.towns.forEach((t, i) => mg.fillText(t.name ?? NAMES[i % NAMES.length], X(t.x), Z(t.z) - t.r * k - 4 * f)); for (const s of world.sites) mg.fillText(s.name ?? '\u25b2', X(s.x), Z(s.z) - 4 * f); }
  for (const s of world.stations) { mg.fillStyle = '#5fd38a'; mg.fillRect(X(s.x) - 3 * f, Z(s.z) - 3 * f, 6 * f, 6 * f); }
  const S = G.ship, Fd = world.field;
  if (world.harbour && bigMap) mg.fillText('Harbour', X(world.harbour.x), Z(world.harbour.z) - 6 * f);
  if (Fd && bigMap) mg.fillStyle = '#fff', mg.fillText('Airfield', X(Fd.x), Z(Fd.z) - 64 * k - 4 * f);
  if (S && S.wait <= 0 && S.landed && !S.crew.some(Boolean)) { // the tower, on every map, while the gunship can be taken
    const tx = X(Fd.tower.x), tz = Z(Fd.tower.z), r = 6 * f; mg.fillStyle = S.taking && Math.floor(G.t * 4) % 2 ? '#ff4b3a' : '#ffd84a';
    mg.beginPath(); mg.moveTo(tx, tz - r); mg.lineTo(tx + r, tz); mg.lineTo(tx, tz + r); mg.lineTo(tx - r, tz); mg.fill();
  }
  if (S && S.wait <= 0 && !S.landed) dot(S.pos.x, S.pos.z, 5 * f, S.team === me.team ? '#6cb8ff' : '#ff4b3a');
  for (const d of G.drops) { dot(d.x, d.z, 6 * f, '#ff4b3a'); dot(d.x, d.z, 3 * f, '#ffe680'); } // supply drops
  if (G.wanted && G.wanted.a !== me) { const p = G.wanted.a.s.pos; dot(p.x, p.z, 7 * f, '#ffd84a'); dot(p.x, p.z, 3.5 * f, '#ff4b3a'); }
  for (const R of G.rides) if (!R.dead) { const t = R.crew.find(Boolean)?.team; dot(R.pos.x, R.pos.z, (R.kind === 'heli' ? 3.5 : 2.5) * f, t === undefined ? '#e8e2c8' : t === me.team ? '#6cb8ff' : '#ff4b3a'); } // cars and helicopters
  const z = G.zone;
  if (z) {
    mg.fillStyle = 'rgba(50,110,255,.34)'; mg.beginPath(); mg.rect(0, 0, W, W); mg.arc(X(z.x), Z(z.z), Math.max(0, z.r * k), 0, 7, true); mg.fill();
    mg.lineWidth = 2 * f; mg.strokeStyle = '#4f8cff'; mg.beginPath(); mg.arc(X(z.x), Z(z.z), Math.max(0, z.r * k), 0, 7); mg.stroke();
    if (z.to) { mg.lineWidth = 1.5 * f; mg.strokeStyle = '#fff'; mg.beginPath(); mg.arc(X(z.to.x), Z(z.to.z), Math.max(0, z.to.r * k), 0, 7); mg.stroke(); }
  }
  if (G.plane) {
    const P = G.plane; mg.strokeStyle = 'rgba(255,230,120,.8)'; mg.lineWidth = 1.5 * f; mg.setLineDash([6 * f, 5 * f]); mg.beginPath();
    mg.moveTo(X(P.start.x), Z(P.start.z)); mg.lineTo(X(P.start.x + P.dir.x * P.len), Z(P.start.z + P.dir.z * P.len)); mg.stroke(); mg.setLineDash([]);
    dot(P.pos.x, P.pos.z, 4 * f, '#ffe680');
  }
  for (const a of G.agents) {
    if (a === me || a.state === 'out' || a.state === 'plane' || a.state === 'jail' || a.inJail !== me.inJail) continue;
    if (a.team === me.team) dot(a.s.pos.x, a.s.pos.z, (a.state === 'dead' ? 2 : 3.5) * f, a.state === 'down' ? '#ff9c6a' : '#6cb8ff');
    else if (G.uav > 0 && a.state !== 'dead') dot(a.s.pos.x, a.s.pos.z, 3 * f, '#ff4b3a');
  }
  for (const z of G.horde?.list ?? []) if (z.state !== 'dead') dot(z.s.pos.x, z.s.pos.z, 2.5 * z.K.size * f, '#ff4b3a');
  mapAt = (x, z) => [X(x), Z(z)];
  drawMarks(mg, mapAt, G.marks, me, { size: W, f, labels: bigMap });
  const mp = me.state === 'plane' && G.plane ? G.plane.pos : me.s.pos, ax = X(mp.x), az = Z(mp.z), s = Math.sin(yaw), c = Math.cos(yaw), r = 7 * f;
  mg.fillStyle = '#ffd84a'; mg.strokeStyle = '#000'; mg.lineWidth = f; mg.beginPath();
  mg.moveTo(ax + s * r, az + c * r); mg.lineTo(ax - s * r * 0.6 + c * r * 0.6, az - c * r * 0.6 - s * r * 0.6); mg.lineTo(ax - s * r * 0.6 - c * r * 0.6, az - c * r * 0.6 + s * r * 0.6); mg.closePath(); mg.fill(); mg.stroke();
}

// ---------- the screen: health, armor, gun, zone, kills, prompts ----------
const show = (el, html) => { if (el._v !== html) { el._v = html; el.innerHTML = html; } };
const dirs = [...$('dirs').children], protectHud = makeProtectHud($('armor'));
let hurtA = 0, dirNext = 0, markT = 0, bannerT = 0, toastT = 0, hudT = 0, mapT = 0;
const ui = {
  broke(list) { protectHud.broke(list); },
  mark(m) {
    if (m.team !== G?.me.team) return;
    fx.play('beep', null, 0.3, { rate: m.kind === 'enemy' || m.kind === 'danger' ? 0.9 : 1.35 });
    ui.toast(`${m.by === G.me ? 'You' : m.by.name}: ${m.text === KINDS[m.kind][0] ? m.text : `${KINDS[m.kind][0]}, ${m.text}`}`);
  },
  shake(k) { shake = Math.min(3, shake + k); },
  seat(k) { const S = G.ship; if (k === 0) { yaw = S.yaw; pitch = -0.15; } else if (k === 3) pitch = -1.25; else { yaw = S.yaw + (k === 1 ? 1 : -1) * Math.PI / 2; pitch = -0.45; } },
  flash(t) { flashT = Math.max(flashT, t); },
  recoil(k, side) { pitch = clamp(pitch + k, -1.35, 1.35); yaw += side; debt += k * 0.65; shake = Math.min(1, shake + k * 10); },
  hurt(ang, n) { hurtA = Math.min(1, hurtA + n / 45); shake = Math.min(1, shake + n / 80); if (ang !== null) { const el = dirs[dirNext++ % dirs.length]; el._ang = ang; el._t = 1.3; } },
  marker(head, kill, armor) { const m = $('marker'); m.style.color = kill ? '#ff4b3a' : armor ? '#8fd0ff' : head ? '#ffd56a' : '#fff'; m.classList.add('on'); markT = kill ? 0.35 : 0.12; },
  feed(e) {
    const d = document.createElement('div');
    d.innerHTML = `<span class="${e.mine ? 'mine' : ''}">${e.by}</span><em>${e.down ? 'downed' : e.gun ?? ''}</em><span class="${e.mate ? 'mate' : e.mine ? 'mine' : ''}">${e.victim}</span>`;
    const f = $('feed'); f.prepend(d); while (f.children.length > 6) f.lastChild.remove();
    setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 1000); }, 6000);
  },
  banner(t, s) { $('banner').textContent = t; bannerT = s; },
  toast(t) { const el = $('toast'); el.textContent = t; el.style.opacity = 1; toastT = 1.4; },
  face(y) { yaw = y; pitch = 0; camY = null; },
  openBuy() { showBag(false); buying = true; document.exitPointerLock?.(); fillBuy(); $('buy').hidden = false; },
  end(r) {
    setTimeout(() => {
      if (!G || G.over !== r) return;
      const M = MODES[mode];
      if (r.zombie) {
        const best = Math.max(+localStorage.getItem('drop-zombie-best') || 0, r.win ? r.round : r.round - 1);
        localStorage.setItem('drop-zombie-best', best);
        $('endtitle').textContent = r.win ? 'You survived' : 'Overrun';
        $('endtext').textContent = `Round ${r.round} of ${LAST}. Zombies down by you: ${G.me.kills}. Most rounds held: ${best}.`;
        $('end').hidden = false; document.exitPointerLock?.();
        return;
      }
      $('endtitle').textContent = r.score ? (r.draw ? 'Draw' : r.win ? 'Blue wins' : 'Red wins') : r.win ? 'Winner' : '#' + r.place;
      $('endtext').textContent = r.score ? `${r.score[0]} to ${r.score[1]}. Your kills: ${r.kills}.` : r.win ? `${M.size > 1 ? 'Your squad is' : 'You are'} the last one standing. Kills: ${r.kills}.` : `Out of ${r.teams} ${M.size > 1 ? 'squads' : 'players'}. Kills: ${r.kills}.`;
      $('end').hidden = false; document.exitPointerLock?.();
    }, r.win ? 1500 : 2500);
  },
};
function hud(dt) {
  const me = G.me, w = G.watch(), gun = G.gunOf(w), g = G.stats(w), st = me.state;
  hurtA = Math.max(0, hurtA - dt * 0.8); $('hurt').style.opacity = hurtA;
  for (const el of dirs) { el._t = Math.max(0, (el._t ?? 0) - dt); el.style.opacity = Math.min(1, el._t); if (el._t) el.style.transform = `rotate(${-wrap(el._ang - yaw)}rad)`; }
  if ((markT -= dt) <= 0) $('marker').classList.remove('on');
  if ((bannerT -= dt) <= 0) $('banner').textContent = '';
  if ((toastT -= dt) <= 0) $('toast').style.opacity = 0;
  const ads = w === me ? me.s.ads : 0, ground = w.state === 'ground';
  $('cross').hidden = !ground || ads > 0.5 || w.swim;
  if (ground && ads <= 0.5) { const gap = 4 + (g.spread * (Math.hypot(w.s.vel.x, w.s.vel.z) > 1 ? 1.6 : 1) * (w.prone ? 0.5 : w.crouch ? 0.75 : 1)) * innerHeight * 0.9; [...$('cross').children].forEach((el, i) => { if (i < 4) el.style.transform = i === 0 ? `translateY(${-gap - 8}px)` : i === 1 ? `translateY(${gap}px)` : i === 2 ? `translateX(${-gap - 8}px)` : `translateX(${gap}px)`; }); }
  $('scope').hidden = !(g.zoom && ads > 0.85); if (g.zoom) $('scope').style.setProperty('--r', clamp(48 - g.zoom * 3, 22, 42) + 'vmin'); // the stronger the glass, the less you see round it
  $('gas').hidden = !w.outside;
  const act = (me.s.act?.kind === 'heal' ? me.s.act.t : null) ?? (me.reviving ? me.reviving.revive : null) ?? (st === 'down' && me.revive > 0 ? me.revive : null);
  $('bar').hidden = act === null; if (act !== null) $('bar').firstChild.style.width = act * 100 + '%';
  flashT = Math.max(0, flashT - dt); $('flash').style.opacity = Math.min(1, flashT / 1.2);
  if ((hudT -= dt) > 0 || document.body.classList.contains('editing')) return;
  hudT = 0.1;
  $('air').hidden = !(w.air < AIR - 0.05 && (w.state === 'ground' || w.state === 'down'));
  $('air').firstChild.style.width = w.air / AIR * 100 + '%'; $('air').classList.toggle('low', w.air < AIR * 0.25);
  const hp = w.state === 'down' ? w.downHp : Math.max(0, w.hp);
  $('hp').style.width = hp + '%'; $('hp').classList.toggle('low', hp < 35 || w.state === 'down');
  protectHud.show(w);
  show($('plates'), `Plates ${w.plates}`); show($('meds'), `Med kits ${w.meds}`); show($('cash'), `$${w.cash}`);
  show($('gunname'), g.name + (w.att[gun]?.ammo ? ' · ' + PARTS[w.att[gun].ammo].name : '')); show($('ammo'), g.melee ? '' : `${w.mag[gun] ?? 0}<small> / ${g.sidearm ? '∞' : gun === 'launcher' ? w.rockets : w.ammo}</small>`);
  show($('gun2'), '');
  const any = Object.values(w.nades).some(Boolean); show($('nade'), w.strikes ? `Air strike ×${w.strikes}` + (touch ? '' : ` (${K('strike')})`) : ''); $('strike').hidden = !(touch && w === me && w.strikes);
  show($('gearline'), '');
  if (w === me) barDraw(); else bar.hide();
  if (looting) { if (st !== 'ground') showBag(false); else fillBag(); }
  const pairs = Object.keys(me.gear), seeing = me.vision ? GOGGLES[me.vision].name + ' on' : '';
  show($('sky'), [G.dark > 0.5 ? 'Night' : G.dark > 0 ? 'The light is going' : '', pairs.length ? `${seeing || pairs.map(k => GOGGLES[k].name).join(', ')}${touch ? '' : ` (${K('goggles')})`}` : ''].filter(Boolean).join(' · '));
  $('goggles').hidden = !(touch && pairs.length && st !== 'dead');
  lootHud();
  if (st === 'ship' && G.ship) { const S = G.ship, k = me.seat; show($('gunname'), k === 3 ? (S.bomb === 'napalm' ? 'Napalm' : 'Cluster bomb') : 'Cannon'); show($('ammo'), k === 3 ? String(S.ammo[S.bomb]) : '∞'); show($('gun2'), SEATS[k] + (touch ? '' : ` (${K('seat')} to move)`)); show($('nade'), k === 3 ? (touch ? 'BOMB changes it' : `${K('reload')} changes bomb`) : ''); show($('gearline'), ''); }
  if (touch) { // only the buttons that do something here, named for what they do
    const mine = w === me, ride = st === 'ride', ship = st === 'ship', driver = ride && me.seat === 0, gunner = (ride || ship) && me.seat > 0, pilot = ship && me.seat === 0;
    const heli = driver && me.ride.kind === 'heli', hands = mine && !driver && !ship && (st === 'ground' || ride);
    const set = (id, on, label) => { $(id).hidden = !on; if (label) show($(id), label); };
    set('fire', !driver, aiming ? 'THROW' : me.hand ? handHint(me, '').slice(4).toUpperCase() : g.melee ? 'SWING' : 'FIRE'); set('aim', !driver && (!g.melee || aiming || me.hand), aiming || me.hand ? 'CANCEL' : 'AIM'); set('reload', !driver && !g.melee && (!ship || me.seat === 3), ship ? 'BOMB' : 'RELOAD');
    set('plate', !driver && !ship); set('med', !driver && !ship);
    set('jump', !gunner, heli || pilot ? 'UP' : driver ? 'BRAKE' : st === 'fall' || st === 'chute' ? 'CHUTE' : mine && st === 'ground' && me.ledge ? me.ledge.kind.toUpperCase() : 'JUMP');
    set('crouch', !gunner && (!driver || heli), heli || pilot ? 'DOWN' : 'CROUCH');
    const n = mine && st === 'ground' ? G.nearby().length : 0; // how much is in reach
    set('gear', hands && st === 'ground' && w.kit[w.kitPick] > 0, `${GEAR[w.kitPick].name.split(' ').pop().toUpperCase()}<br>×${w.kit[w.kitPick]}`); set('gearNext', hands && st === 'ground' && Object.values(w.kit).filter(Boolean).length > 1);
    set('ping', st !== 'dead');
    set('bag', mine && st === 'ground', n ? `BAG ${n}` : 'BAG');
    set('prone', mine && st === 'ground', prone ? 'STAND' : me.sprinting ? 'DIVE' : 'PRONE');
    const onFoot = mine && st === 'ground' && !prone && !w.swim;
    set('leanl', onFoot); set('leanr', onFoot); $('leanl').classList.toggle('on', tilt < 0); $('leanr').classList.toggle('on', tilt > 0);
    set('melee', mine && st === 'ground' && w.blade && !w.swim);
    set('swap', hands && w.guns[1]); set('seat', mine && (ride || ship));
    set('throw', any && mine && !driver && !ship); set('kind', hands && Object.values(w.nades).filter(Boolean).length > 1, g.melee ? 'NEXT' : 'NADE TYPE');
    if (w.swim) for (const id of ['fire', 'aim', 'reload', 'plate', 'med', 'throw', 'kind', 'gear', 'gearNext', 'swap', 'prone']) $(id).hidden = true;
    if (w.swim && mine && st === 'ground') { set('jump', true, 'UP'); set('crouch', true, 'DIVE'); }
    if (driver || w.swim) fireHeld = false;
  }
  const M = G.M, z = G.zone;
  const H = G.horde;
  show($('alive'), H ? `<b>Round ${H.round || 1}</b> of ${LAST} · ${H.phase === 'fight' ? H.left() + ' zombies' : 'quiet'} · ${me.kills} kills` : M.br ? `<b>${G.alive}</b> alive${M.size > 1 ? ` · ${G.teamsLeft} squads` : ''} · ${me.kills} kills` : `<b style="color:#8cc8ff">${G.score[0]}</b> blue · red <b style="color:#ff8f80">${G.score[1]}</b> · ${me.kills} kills`);
  show($('zone'), H ? (H.phase === 'break' ? `${H.round ? 'Next' : 'First'} round in ${fmt(Math.ceil(H.t))}${H.round ? ' · buy at the green station' : ''}` : '') : z ? (w.outside ? '<b style="color:#8fbcff">Get inside the zone</b>' : z.t < z.wait ? `Zone moves in ${fmt(z.wait - z.t)}` : z.to.r > 0.5 || z.r > 0.5 ? `Zone closing ${fmt(Math.max(0, z.wait + z.shrink - z.t))}` : '') : `Time left ${fmt(Math.max(0, 600 - G.t))}`);
  const hint = st === 'plane' ? (touch ? 'Tap JUMP to leave the plane' : `Press ${K('jump')} to jump`) : st === 'fall' ? (touch ? 'Tap JUMP to open the parachute' : `${K('jump')} opens the parachute`) : st === 'chute' && me.s.pos.y - world.height(me.s.pos.x, me.s.pos.z) > 40 ? (touch ? 'Tap JUMP to cut the parachute' : `${K('jump')} cuts the parachute`) : st === 'down' ? me.helper ? `Downed. ${me.helper.name} ${me.helper.reviving === me ? 'is helping you' : `is coming to help: ${Math.round(me.helper.s.pos.distanceTo(me.s.pos))} m`} · ${Math.ceil(me.timer)} s` : `Downed. Crawl to a friend: ${Math.ceil(me.timer)} s` : st === 'out' && G.watch() !== me ? `Watching ${G.watch().name}` : st === 'dead' && !G.M.br ? 'Back in a moment' : '';
  const pr = G.prompt && active() ? G.prompt.text : '';
  const wet = st === 'ground' && me.swim;
  const tossLine = aiming && !touch && !me.hand ? `${K('fire')} or ${K('nade')} throws · ${K('aim')} cancels` : ''; // phones: the buttons say it
  const R = me.ride, rideLine = st === 'ride' && R ? (R.hp <= 0 ? 'ON FIRE, get out · ' : '') + `${R.T.seats[me.seat]} · ${Math.max(0, Math.ceil(R.hp / R.T.hp * 100))}% · ${Math.round(R.speed * 3.6)} km/h` + (R.kind === 'heli' && me.seat === 0 && R.spin < 0.75 ? ' · starting up' : '') + (touch ? '' : (me.seat ? '' : R.kind === 'car' ? ` · ${K('jump')} brake` : ` · ${K('jump')} up, ${K('crouch')} down, ${K('sprint')} fast`) + ` · ${K('seat')} seat`) : '';
  const S = G.ship, line = rideLine || (st === 'ship' && S ? (S.hp <= 0 ? 'ON FIRE, get out · ' : '') + `Gunship ${Math.ceil(S.hp / 15)}% · fuel ${Math.ceil(Math.max(0, S.fuel))} s` + (me.seat === 0 ? (touch ? ' · hold UP to climb, DOWN to drop' : ` · ${K('jump')} climb, ${K('crouch')} drop, ${K('sprint')} fast`) : '') : '');
  const boxed = !touch && !looting && !pr && st === 'ground' && G.nearby().some(e => e.name.startsWith('Box:')) ? `<kbd>${K('bag')}</kbd>Look in the box` : '';
  show($('prompt'), wet && !pr ? (touch ? 'Swimming: hold DIVE to go under, UP to rise' : `Swimming: hold ${K('crouch')} to dive, ${K('jump')} to rise`) : tossLine ? tossLine : boxed ? boxed : line ? line + (pr && !touch ? ` · <kbd>${K('use')}</kbd>${pr}` : '') : pr ? (touch ? '' : `<kbd>${K('use')}</kbd>${pr}`) : hint);
  $('use').hidden = !(touch && pr); if (touch && pr) show($('use'), pr.replace('Open the ', ''));
  $('aim').classList.toggle('on', aimTap); $('crouch').classList.toggle('on', crouch); $('prone').classList.toggle('on', prone); $('throw').classList.toggle('on', aiming);
}

// ---------- the bag ----------
let near = [], kept = [], autoLoot = localStorage.getItem('drop-auto') !== 'off';
function showBag(on) {
  on = on && !!G && G.me.state === 'ground';
  if (on === looting) return;
  looting = on; $('bagbox').hidden = !on; document.body.classList.toggle('bagging', on); bar.close();
  if (on) { fillBag(); document.exitPointerLock?.(); } else lock();
}
// backpack: every thing is a card with its picture; the colour says what it is, or how good a gun is
const tier = g => { const r = GUNS[g].rank; return g === 'launcher' || r >= 4.7 ? 5 : r >= 4.2 ? 4 : r >= 3.5 ? 3 : r >= 2 ? 2 : 1; };
const CLASS = { melee: 'Close weapon', pistol: 'Sidearm', smg: 'Submachine gun', shotgun: 'Shotgun', rifle: 'Rifle', dmr: 'Marksman rifle', lmg: 'Machine gun', sniper: 'Sniper rifle', launcher: 'Launcher' };
const POCKETS = [['ammo', 'Ammo'], ['plate', 'Plates'], ['med', 'Med kits'], ['nade', 'Frag', 'frag'], ['nade', 'Smoke', 'smoke'], ['nade', 'Stun', 'stun'], ['nade', 'Flash', 'flash'], ['nade', 'Burner', 'fire'], ...Object.keys(GEAR).map(k => ['gear', GEAR[k].name, k]), ['cash', 'Cash']];
const stat = (name, v) => `<i>${name}<u><s style="width:${Math.round(clamp(v, 0.06, 1) * 100)}%"></s></u></i>`;
// pan mode carries things to throw where the others carry grenades
const pockets = () => G.M.throws ? POCKETS.filter(p => !p[2] && p[0] !== 'ammo').concat(Object.entries(NADES).filter(([, n]) => n.thrown).map(([k, n]) => ['nade', n.name, k])) : POCKETS;
function bladeSlot() {
  const g = G.me.blade, i = kept.findIndex(e => e.kind === 'blade');
  if (G.M.throws) return '';
  return i < 0 ? '<div class="slot empty blade"><span>No close weapon</span></div>' : `<button class="slot blade t${tier(g)}" data-drop="${i}"><span>${GUNS[g].name}</span><img class="gun" alt="" src="${gunIcon(g)}"><small>Close weapon${touch ? '' : ` · ${K('melee')}`}</small></button>`;
}
function fillBag() {
  near = G.nearby(); kept = G.carried();
  const me = G.me, gun = (g, att) => `<img class="gun" alt="" src="${gunIcon(g, att)}">`, icon = e => itemIcon(e.kind, e.v);
  const card = (e, i) => e.kind === 'gun' ? `<button class="card wide t${tier(e.v)}" data-take="${i}">${gun(e.v, e.att)}<span>${e.name}</span><small>${CLASS[GUNS[e.v].cls]}</small></button>`
    : `<button class="card k-${e.kind}" data-take="${i}">${itemIcon(e.kind, e.v)}<span>${e.name.replace('Box: ', '')}</span></button>`;
  const loose = near.map((e, i) => e.box ? '' : card(e, i)).join(''), boxed = near.map((e, i) => e.box ? card(e, i) : '').join('');
  show($('nearby'), loose + (boxed ? `<h4>${itemIcon('crate')}In the box</h4>${boxed}` : '') || '<p class="none">Nothing in reach</p>');
  const parts = kept.map((e, i) => e.kind !== 'att' ? '' : `<div class="part">${icon(e)}<span>${e.name}${e.n > 1 ? ' ×' + e.n : ''}<br><small>${PARTS[e.v].does}</small></span>${[0, 1].map(k => `<button data-fit="${e.v}:${k}"${e.fit[k] ? '' : ' disabled'} aria-label="Fit to gun ${k + 1}">Gun ${k + 1}</button>`).join('')}<button data-drop="${i}" aria-label="Drop">✕</button></div>`).join('');
  show($('carried'), kept.map((e, i) => e.worn ? `<button class="card k-${e.kind}" data-drop="${i}">${itemIcon(e.kind, e.v)}<span>${e.name}</span></button>` : '').join('') + pockets().map(([kind, label, nk]) => {
    const i = kept.findIndex(e => e.kind === kind && !e.worn && (!nk || e.v === nk)), e = kept[i], n = e?.n ?? 0, max = e?.max ?? (kind === 'gear' ? GEAR[nk].max : G.cap(kind, nk));
    const inside = `${itemIcon(kind, nk)}<b>${kind === 'cash' ? '$' + n : max ? `${n}<small>/${max}</small>` : n}</b><span>${label}</span>${max ? `<em><u style="width:${Math.min(1, n / max) * 100}%"></u></em>` : ''}`;
    return e ? `<button class="card k-${kind}" data-drop="${i}">${inside}</button>` : `<div class="card k-${kind} empty">${inside}</div>`;
  }).join('') + Object.keys(me.gear).map(gk => { const i = kept.findIndex(e => e.kind === 'goggle' && e.v === gk); return `<button class="card k-goggle" data-drop="${i}">${itemIcon('goggle', gk)}<span>${GOGGLES[gk].name}</span></button>`; }).join('') + kept.map((e, i) => e.kind !== 'wear' ? '' : `<button class="card k-wear" data-drop="${i}" aria-label="Take off the ${e.name}">${icon(e)}<span>${e.name}</span></button>`).join('') + parts);
  show($('slots'), [0, 1].map(k => {
    const i = kept.findIndex(e => e.slot === k), g = me.guns[k], w = GUNS[g];
    return i < 0 ? `<div class="slot empty"><em>${k + 1}</em><span>No gun</span></div>` : `<button class="slot t${tier(g)}${k === me.slot ? ' held' : ''}" data-drop="${i}"><em>${k + 1}</em><span>${w.name}</span>${gun(g, me.att[g])}<small>${CLASS[w.cls]}${w.melee ? '' : ` · <b>${me.mag[g] ?? 0}/${fitted(g, me.att[g]).mag}</b> · ${g === 'launcher' ? me.rockets + ' rockets' : me.ammo + ' spare'}`}</small>${stat('Damage', w.dmg * (w.pellets ?? 1) / 130)}${stat('Fire rate', 0.07 / w.rate)}${stat('Range', Math.sqrt(w.range / 900))}</button><div class="fits">${me.att[g]?.dual ? `<button data-dual="${k}" aria-pressed="${me.att[g].dual === 'both'}">${me.att[g].dual === 'both' ? 'Both hands' : 'One hand'}</button>` : ''}${Object.entries(me.att[g] ?? {}).filter(([where]) => where !== 'dual').map(([where, p]) => `<button data-off="${k}:${where}" title="${PARTS[p].name}" aria-label="Take off the ${PARTS[p].name}">${itemIcon('att', p)}<span>✕</span></button>`).join('')}</div>`;
  }).join('') + bladeSlot());
  $('autoloot').textContent = 'Auto pickup: ' + (autoLoot ? 'on' : 'off');
}
$('bagbox').onclick = e => {
  const b = e.target.closest('button');
  if (!b || !looting || bar.ate()) return;
  if (b.id === 'closebag') return showBag(false);
  if (b.id === 'autoloot') { autoLoot = !autoLoot; G.auto = autoLoot; localStorage.setItem('drop-auto', autoLoot ? 'on' : 'off'); }
  else if (b.dataset.take) { if (near[b.dataset.take]?.take() === false) ui.toast('You carry all you can'); }
  else if (b.dataset.drop) kept[b.dataset.drop]?.drop();
  else if (b.dataset.fit) { const [p, k] = b.dataset.fit.split(':'); G.fit(p, +k); }
  else if (b.dataset.dual) G.dual(+b.dataset.dual);
  else if (b.dataset.off) { const [k, where] = b.dataset.off.split(':'); G.unfit(+k, where); }
  fillBag();
};

// ---------- menus ----------
function setLabels() {
  $('keyhelp').textContent = ACTIONS.map(([id, name]) => `${binds[id].map(keyName).join(' or ') || 'none'}: ${name.toLowerCase()}`).join(' · ') + ' · Esc: pause';
  for (const id of ['quality', 'pquality']) $(id).textContent = 'Graphics: ' + (low ? 'low' : 'high');
  for (const id of ['blood', 'pblood']) $(id).textContent = 'Blood: ' + (fx.blood ? 'on' : 'off');
  for (const id of ['mouse', 'pmouse']) $(id).textContent = 'Mouse speed: ' + sens + '×';
}
setLabels();
for (const [id, from] of [['controls', 'menu'], ['pcontrols', 'pausemenu']]) $(id).onclick = () => { $(from).hidden = true; (touch ? editLayout : editKeys)(() => { $(from).hidden = false; keys.clear(); setLabels(); }); };
for (const id of ['quality', 'pquality']) $(id).onclick = () => { localStorage.setItem('drop-quality', low ? 'high' : 'low'); location.reload(); };
for (const id of ['mouse', 'pmouse']) $(id).onclick = () => { sens = SPEEDS[(SPEEDS.indexOf(sens) + 1) % SPEEDS.length] ?? 1; localStorage.setItem('drop-mouse', sens); setLabels(); };
for (const id of ['blood', 'pblood']) $(id).onclick = () => { fx.blood = !fx.blood; localStorage.setItem('drop-blood', fx.blood ? 'on' : 'off'); setLabels(); };
function start(m) {
  mode = m;
  lobby.leave();
  if (G) G.dispose();
  for (const id of ['menu', 'end', 'pausemenu', 'buy']) $(id).hidden = true;
  $('hud').hidden = false; $('feed').innerHTML = '';
  fx.start();
  setWeather(pickWeather());
  G = makeGame({ world, scene, fx, cam: camera, mode: m, Q, ui });
  bigMap = false; pingTouch = null; pinger.cancel();
  if (weather.kind !== 'clear') ui.toast({ cloudy: 'Cloudy', rain: 'Rain', fog: 'Fog' }[weather.kind]);
  G.auto = autoLoot; looting = false; $('bagbox').hidden = true; document.body.classList.remove('bagging'); bar.hide();
  yaw = G.M.br ? Math.atan2(G.plane.dir.x, G.plane.dir.z) : G.me.yaw; pitch = G.M.br ? -0.25 : 0;
  paused = buying = false; crouch = prone = aiming = aimTap = false; debt = 0; camY = null;
  ui.banner(G.M.br ? 'Jump when you are over the place you want' : G.M.zombie ? `Hold the town: ${LAST} rounds, and they grow` : 'Blue against red: first side to 100 kills', 4);
  lock();
}
function pause() { if (!G || G.over) return; showBag(false); pinger.cancel(); paused = true; aiming = aimHeld = fireHeld = false; $('pausemenu').hidden = false; }
function toMenu() { if (G) G.dispose(); G = null; looting = false; bar.hide(); document.body.classList.remove('bagging'); for (const id of ['end', 'pausemenu', 'buy', 'bagbox', 'hud']) $(id).hidden = true; $('menu').hidden = false; fx.hush(); document.exitPointerLock?.(); }
$('resume').onclick = () => { paused = false; $('pausemenu').hidden = true; lock(); };
$('leave').onclick = toMenu; $('tomenu').onclick = toMenu; $('again').onclick = () => start(mode);
function fillBuy() {
  show($('money'), `You have <b>$${G.me.cash}</b>`);
  const box = $('wares'); box.innerHTML = '';
  for (const [id, name, price] of G.wares()) {
    const b = document.createElement('button');
    b.innerHTML = `<span>${name}</span><b>$${price}</b>`; b.disabled = G.me.cash < price;
    b.onclick = () => { const r = G.buy(id); $('buymsg').textContent = r === 'ok' ? 'Bought: ' + name : r; fillBuy(); };
    box.append(b);
  }
}
function closeBuy() { buying = false; $('buy').hidden = true; $('buymsg').textContent = ''; lock(); }
$('closebuy').onclick = closeBuy;
function fit() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', fit); fit();
const lobby = makeLobby({ renderer, scene, camera, world, sun, fx, Q, start, weather: setWeather, fit });
const render = dt => { if (!lobby.draw(dt)) renderer.render(scene, camera); };

// ---------- each frame ----------
function frame(dt) {
  if (G && !paused) {
    const c = controls(dt);
    G.tick(dt, c);
    if (!c.fire && debt > 0) { const r = debt * Math.min(1, dt * 5); pitch -= r; debt -= r; }
    if (buying && (G.me.state !== 'ground' || !G.prompt || G.prompt.kind !== 'buy')) closeBuy();
    const L = G.lock, box = $('lock'), T = L.T, V0 = G.me.state === 'ride' ? G.me.ride : G.me.state === 'ship' ? G.ship : null; // the lock box on what you aim at, and the warning when you are the one locked
    if (T) { const q = lockAt.copy(T.pos); if (T !== G.ship) q.y += 1.1; q.project(camera); box.hidden = q.z > 1; box.style.left = (q.x + 1) / 2 * innerWidth + 'px'; box.style.top = (1 - q.y) / 2 * innerHeight + 'px'; box.className = L.ok ? 'ok' : ''; box.textContent = L.ok ? 'LOCKED' : ''; } else box.hidden = true;
    const wn = $('warn'), fl = V0 && G.me.seat === 0 && V0.flares > 0;
    wn.hidden = !G.warn; if (G.warn) wn.textContent = (G.warn === 'Missile' ? 'MISSILE' : 'LOCKED ON') + (fl ? (touch ? ' · FLARE' : ` · ${K('flare')} flares ×${V0.flares}`) : '');
    if (G.warn && (warnT -= dt) <= 0) { warnT = G.warn === 'Missile' ? 0.14 : 0.4; fx.play('beep', null, 0.35, { rate: 1.7 }); }
    $('flare').hidden = !(touch && fl);
    const help = G.me.state === 'down' ? G.me.helper : null; // the one coming for you is marked from any distance, even off screen
    let n = 0; // names over your teammates
    for (const a of G.agents) {
      if (a === G.me || a.team !== G.me.team || !SHOWN.has(a.state) || a.inJail !== G.me.inJail || n >= 8) continue;
      const d = a.s.pos.distanceTo(camera.position); if (a !== help && d > (G.M.br ? 150 : 50)) continue;
      const q = lockAt.set(a.s.pos.x, a.s.pos.y + 2.1, a.s.pos.z).project(camera);
      if (q.z > 1 || Math.abs(q.x) > 1.05 || Math.abs(q.y) > 1.05) { if (a !== help) continue; q.x = q.z > 1 ? (q.x > 0 ? -0.85 : 0.85) : clamp(q.x, -0.85, 0.85); q.y = q.z > 1 ? 0 : clamp(q.y, -0.8, 0.8); }
      const el = tags[n++] ??= $('hud').appendChild(Object.assign(document.createElement('div'), { className: 'tag' }));
      el.hidden = false; el.textContent = a === help ? `+ ${a.name} ${Math.round(a.s.pos.distanceTo(G.me.s.pos))} m` : a.name + (a.state === 'down' ? ' (down)' : ''); el.style.left = (q.x + 1) / 2 * innerWidth + 'px'; el.style.top = (1 - q.y) / 2 * innerHeight + 'px';
    }
    for (let k = n; k < tags.length; k++) tags[k].hidden = true;
    pinger.tick(dt, !!pingTouch || !!held('ping'));
  }
  view(dt);
  if (G) markView(camera, G.marks, G.me);
  night.update(G ?? lobby.night, weather);
  underwater();
  drawArc();
  fx.update(dt);
  world.tick(dt);
  if (G) {
    hud(dt);
    if ((mapT -= dt) <= 0) { mapT = 0.1; drawMap(); }
    const st = G.me.state, P = G.plane;
    const far = (o, m) => Math.max(0, 1 - o.distanceTo(camera.position) / m); // nothing is heard beyond m metres
    const S = G.ship, ship = S && S.wait <= 0 && (S.crew.some(Boolean) || !S.landed) ? (st === 'ship' ? 0.45 : 0.7 / (1 + S.pos.distanceTo(camera.position) / 150) * far(S.pos, 450)) : 0;
    fx.loop('plane', Math.max(ship, st === 'plane' ? 0.5 : P ? 0.5 / (1 + P.pos.distanceTo(camera.position) / 120) * far(P.pos, 700) : 0));
    fx.loop('wind', st === 'fall' ? 0.55 : st === 'chute' ? 0.15 : 0);
    let car = 0, carRate = 1, rotor = 0;
    for (const R of G.rides) { // the loudest car engine and rotor near you
      if (R.dead) continue;
      const mine = G.me.ride === R, k = mine ? 0.5 : 0.65 / (1 + R.pos.distanceTo(camera.position) / 50);
      const e = mine ? k : k * far(R.pos, 120) * (0.4 + 0.6 * Math.min(1, Math.abs(R.speed) / 10)); // idling is quiet
      if (R.kind !== 'heli' && R.crew[0] && R.hp > 0 && e > car) { car = e; carRate = 0.75 + Math.abs(R.speed) / 28; }
      if (R.kind === 'heli') rotor = Math.max(rotor, (mine ? k : k * far(R.pos, 350)) * 1.3 * R.spin);
    }
    fx.loop('engine', car, carRate); fx.loop('rotor', rotor, 0.7 + 0.3 * Math.min(1, rotor * 3));
    if (paused || G.over) fx.hush();
  }
}
let last = performance.now(), frames = 0, fpsAt = last;
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.05, (now - last) / 1000);
  if (dt <= 0) return;
  last = now;
  frame(dt);
  lobby.pace(G && !paused && !G.over ? dt : 0);
  render(dt);
  frames++;
  if (now - fpsAt > 1000) { $('fps').textContent = Math.round(frames * 1000 / (now - fpsAt)) + ' fps'; frames = 0; fpsAt = now; }
});
window.drop = { // for tests
  world, camera, renderer, scene, fx, pc, start, lobby, weather: setWeather, get G() { return G; }, aim(y, p) { yaw = y; pitch = p; },
  run(n, input = {}) { renderer.setAnimationLoop(null); for (let i = 0; i < n; i++) { Object.assign(edge, input.edge ?? {}); fireHeld = !!input.fire; aimHeld = !!input.aim; for (const k of input.keys ?? []) keys.add(k); frame(1 / 60); } keys.clear(); fireHeld = aimHeld = false; render(); },
};

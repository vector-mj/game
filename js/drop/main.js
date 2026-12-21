// Dropline: a light 3D shooter. This first step is the island, and a soldier who moves well on it.
import * as THREE from '../../vendor/three.js';
import { makeWorld, HALF, STEP } from './world.js';
import { Soldier } from './soldier.js';

const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const touch = matchMedia('(pointer: coarse)').matches, low = (localStorage.getItem('drop-quality') ?? (touch ? 'low' : 'high')) === 'low';
const Q = low ? { aa: false, ratio: 1, shadow: 1024, range: 35, view: 480 } : { aa: true, ratio: 2, shadow: 2048, range: 60, view: 950 };

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: Q.aa, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.ratio));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), HORIZON = new THREE.Color(0xc3d5df), TOP = new THREE.Color(0x5a8cc2);
scene.fog = new THREE.Fog(HORIZON, Q.view * 0.35, Q.view);
const camera = new THREE.PerspectiveCamera(70, 1, 0.03, Q.view + 200);

const skyGeo = new THREE.SphereGeometry(1, 24, 12), sp = skyGeo.attributes.position, skyCol = [], c = new THREE.Color();
for (let i = 0; i < sp.count; i++) { c.copy(HORIZON).lerp(TOP, clamp(sp.getY(i) / 0.6, 0, 1) ** 0.8); skyCol.push(c.r, c.g, c.b); }
skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(skyCol, 3));
const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
sky.scale.setScalar(Q.view + 100); sky.renderOrder = -1;
const sun = new THREE.DirectionalLight(0xfff0d8, 2.7), SUN = new THREE.Vector3(0.45, 0.8, 0.35).normalize(), sc = sun.shadow.camera;
sun.castShadow = true; sun.shadow.mapSize.set(Q.shadow, Q.shadow); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
sc.left = sc.bottom = -Q.range; sc.right = sc.top = Q.range; sc.near = 1; sc.far = 450;
scene.add(sky, sun, sun.target, new THREE.HemisphereLight(0xc9dcea, 0x6f6450, 1.7));

const world = makeWorld(7), me = new Soldier();
scene.add(world.group, world.water, me.obj);
me.pos.set(world.spawn.x, world.spawn.y, world.spawn.z);
let yaw = Math.atan2(-world.spawn.x, -world.spawn.z), pitch = -0.05;

// ---------- controls: keyboard and mouse, touch, gamepad ----------
const keys = new Set(), stick = { id: null, x: 0, z: 0, ox: 0, oy: 0, run: false }, look = { id: null, x: 0, y: 0 };
let aimHeld = false, aimTap = false, crouch = false, jump = false, playing = false, padRun = false, padWas = [];
const canvas = renderer.domElement, turn = (dx, dy) => { const k = me.ads > 0.5 ? 0.55 : 1; yaw -= dx * k; pitch = clamp(pitch - dy * k, -1.35, 1.35); };
addEventListener('keydown', e => {
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Space') jump = true;
  if (e.code === 'KeyC' || e.code === 'ControlLeft') crouch = !crouch;
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); aimHeld = false; });
canvas.addEventListener('mousedown', e => { if (!playing || touch) return; if (document.pointerLockElement !== canvas) canvas.requestPointerLock()?.catch?.(() => {}); if (e.button === 2) aimHeld = true; });
addEventListener('mouseup', e => { if (e.button === 2) aimHeld = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => { if (document.pointerLockElement === canvas) turn(e.movementX * 0.0022, e.movementY * 0.0022); });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && playing && !touch) pause(); });

const zone = $('stickzone'), ring = $('stick');
zone.addEventListener('pointerdown', e => { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; zone.setPointerCapture(e.pointerId); ring.style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY}px`; });
zone.addEventListener('pointermove', e => {
  if (e.pointerId !== stick.id) return;
  const dx = e.clientX - stick.ox, dy = e.clientY - stick.oy, d = Math.hypot(dx, dy), m = Math.min(d, 50) / (d || 1);
  stick.x = dx * m / 50; stick.z = -dy * m / 50; stick.run = dy < -80;
  $('knob').style.transform = `translate(${dx * m}px, ${dy * m}px)`;
});
const letGo = e => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.z = 0; stick.run = false; ring.style.display = 'none'; $('knob').style.transform = ''; };
zone.addEventListener('pointerup', letGo); zone.addEventListener('pointercancel', letGo);
canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY }); });
canvas.addEventListener('pointermove', e => { if (e.pointerId !== look.id) return; turn((e.clientX - look.x) * 0.006, (e.clientY - look.y) * 0.006); look.x = e.clientX; look.y = e.clientY; });
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => { if (e.pointerId === look.id) look.id = null; });
$('jump').onpointerdown = () => { jump = true; };
$('crouch').onpointerdown = () => { crouch = !crouch; };
$('aim').onpointerdown = () => { aimTap = !aimTap; };
$('pause').onclick = () => pause();

function controls(dt) {
  const g = navigator.getGamepads?.()[0], dz = v => Math.abs(v ?? 0) < 0.15 ? 0 : v, b = i => !!g?.buttons[i]?.pressed, tap = i => b(i) && !padWas[i];
  if (g) { turn(dz(g.axes[2]) * 3 * dt, dz(g.axes[3]) * 2.4 * dt); if (tap(0)) jump = true; if (tap(1)) crouch = !crouch; if (tap(10)) padRun = true; padWas = g.buttons.map(x => x.pressed); }
  const k = c => keys.has(c) ? 1 : 0;
  let x = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft') + stick.x + dz(g?.axes[0]), z = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown') + stick.z - dz(g?.axes[1]);
  const m = Math.hypot(x, z);
  if (m > 1) { x /= m; z /= m; }
  if (m < 0.3) padRun = false;
  return { x, z, run: k('ShiftLeft') || k('ShiftRight') || stick.run || padRun, aim: aimHeld || aimTap || b(6) };
}

// ---------- moving the player ----------
const P = { vx: 0, vz: 0, vy: 0, grounded: true, camY: null };
function move(dt, c) {
  const p = me.pos, ox = p.x, oy = p.y, oz = p.z;
  const sprint = c.run && c.z > 0.5 && !crouch && !c.aim && P.grounded, ads = c.aim && !sprint;
  const base = crouch ? 2.1 : ads ? 2.4 : sprint ? 6.8 : 4.6, fx = Math.sin(yaw), fz = Math.cos(yaw), k = Math.min(1, dt * (P.grounded ? 9 : 1.2));
  P.vx += ((fx * c.z - fz * c.x) * base - P.vx) * k; P.vz += ((fz * c.z + fx * c.x) * base - P.vz) * k;
  p.x += P.vx * dt; p.z += P.vz * dt;
  world.push(p, 0.32, crouch ? 1.25 : 1.8);
  const g0 = world.height(ox, oz), g1 = world.height(p.x, p.z);
  if (g1 < -1.4 || (P.grounded && g1 - g0 > 0.02 && g1 - g0 > Math.hypot(p.x - ox, p.z - oz) * 1.3)) { p.x = ox; p.z = oz; } // deep water, or too steep
  p.x = clamp(p.x, -HALF + 40, HALF - 40); p.z = clamp(p.z, -HALF + 40, HALF - 40);
  if (jump && P.grounded) { P.vy = 5.4; P.grounded = false; }
  jump = false;
  P.vy -= 17 * dt; p.y += P.vy * dt;
  const f = world.floor(p.x, p.z, Math.max(p.y, oy));
  if (P.vy <= 0 && p.y <= f + (P.grounded ? STEP : 0)) { p.y = f; P.vy = 0; P.grounded = true; } else P.grounded = false;
  me.vel.set((p.x - ox) / dt, 0, (p.z - oz) / dt);
  me.vy = P.vy; me.grounded = P.grounded; me.aimYaw = yaw; me.aimPitch = pitch;
  const e = 1 - Math.exp(-dt * 9);
  me.crouch += (+crouch - me.crouch) * e; me.sprint += (+sprint - me.sprint) * e; me.ads += (+ads - me.ads) * (1 - Math.exp(-dt * 8));
  me.fp = me.ads > 0.55;
}

// ---------- camera: over the shoulder, at the eye when aiming ----------
const cf = new THREE.Vector3(), cr = new THREE.Vector3(), piv = new THREE.Vector3(), dir = new THREE.Vector3(), tp = new THREE.Vector3();
function view(dt) {
  const p = me.pos, h = lerp(1.62, 1.22, me.crouch);
  P.camY = P.camY === null ? p.y + h : P.camY + (p.y + h - P.camY) * Math.min(1, dt * 14);
  cf.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  cr.set(-Math.cos(yaw), 0, Math.sin(yaw));
  piv.set(p.x, P.camY, p.z).addScaledVector(cr, 0.35);
  dir.copy(cf).multiplyScalar(-2.1).addScaledVector(cr, 0.25);
  const len = dir.length(), hit = world.ray(piv, dir.normalize(), len + 0.3).t;
  tp.copy(piv).addScaledVector(dir, clamp(hit - 0.3, 0.3, len));
  const w = clamp((me.ads - 0.15) / 0.7, 0, 1);
  camera.position.lerpVectors(tp, me.eye, w * w * (3 - 2 * w));
  camera.lookAt(dir.copy(camera.position).add(cf));
  camera.fov = lerp(70, 52, me.ads); camera.updateProjectionMatrix();
}

// ---------- sound: footsteps from noise ----------
const sound = {
  start() {
    if (this.ac) return this.ac.resume();
    this.ac = new AudioContext();
    const n = this.ac.sampleRate * 0.2, d = (this.buf = this.ac.createBuffer(1, n, this.ac.sampleRate)).getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  },
  step(v) {
    const ac = this.ac;
    if (!ac) return;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime;
    s.buffer = this.buf; f.type = 'lowpass'; f.frequency.value = 380 + Math.random() * 260;
    g.gain.setValueAtTime(0.5 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    s.connect(f).connect(g).connect(ac.destination); s.start(t); s.stop(t + 0.15);
  },
};
me.onStep = (side, v) => sound.step(v);

// ---------- menu and loop ----------
function play() { playing = true; $('menu').hidden = true; sound.start(); if (!touch) canvas.requestPointerLock()?.catch?.(() => {}); }
function pause() { playing = false; aimHeld = false; $('menu').hidden = false; $('play').textContent = 'Back to the game'; }
$('play').onclick = play;
$('quality').textContent = 'Graphics: ' + (low ? 'low' : 'high');
$('quality').onclick = () => { localStorage.setItem('drop-quality', low ? 'high' : 'low'); location.reload(); };
document.body.classList.toggle('touch', touch);
function fit() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', fit); fit();

function frame(dt) {
  move(dt, playing ? controls(dt) : { x: 0, z: 0, run: false, aim: false });
  me.update(dt, world);
  view(dt);
  sky.position.copy(camera.position);
  sun.position.copy(me.pos).addScaledVector(SUN, 220); sun.target.position.copy(me.pos);
  world.tick(dt);
  if ((chunksAt -= dt) <= 0) { chunksAt = 0.5; world.show(camera.position.x, camera.position.z, Q.view); }
  $('cross').hidden = !playing || me.ads > 0.5;
}
let last = performance.now(), frames = 0, fpsAt = last, chunksAt = 0;
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.05, (now - last) / 1000);
  if (dt <= 0) return;
  last = now;
  frame(dt);
  renderer.render(scene, camera);
  frames++;
  if (now - fpsAt > 1000) { $('fps').textContent = Math.round(frames * 1000 / (now - fpsAt)) + ' fps'; frames = 0; fpsAt = now; }
});
window.drop = { me, world, camera, renderer, scene, aim(y, p) { yaw = y; pitch = p; }, run(n) { renderer.setAnimationLoop(null); for (let i = 0; i < n; i++) frame(1 / 60); } }; // for tests

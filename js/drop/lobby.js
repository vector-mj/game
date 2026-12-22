// The lobby: a squad on patrol on the island behind the menu, the mode list and the graphics settings.
// It only runs while there is no match: main.js calls view() from its menu branch, and leave() at the start.
import * as THREE from '../../vendor/three.js';
import { Soldier, LOOKS, SKINS } from './soldier.js';
import { makeArmory } from './armory.js';

export const MODE_LIST = [ // one line for each button; id is a key of MODES in game.js
  { id: 'solo', name: 'Solo', text: '100 players, each on their own' },
  { id: 'duo', name: 'Duo', text: 'You and a partner against 49 pairs' },
  { id: 'squad', name: 'Squad', text: 'Four together, 25 squads in all' },
  { id: 'war', name: 'War', text: '50 blue against 50 red, first side to 100 kills' },
  { id: 'sniper', name: 'Sniper', text: 'Solo, and every gun is a sniper rifle' },
  { id: 'pan', name: 'Pans', text: 'No guns: swing and throw pans, rocks and bricks' },
  { id: 'zombie', name: 'Zombies', text: 'Four of you against ten growing rounds' },
];

// a round walk on dry, level, open ground near a town; big enough that the turn is hardly seen
export function findLoop(world) {
  const p = new THREE.Vector3();
  const fits = (cx, cz, r) => {
    for (const lane of [0, -2.2, 2.2]) for (let a = 0, last = null; a <= 6.29; a += 1.2 / r) {
      const x = cx + Math.sin(a) * (r + lane), z = cz + Math.cos(a) * (r + lane), h = world.height(x, z);
      if (h < 1 || (last !== null && Math.abs(h - last) > 0.35)) return false;
      const y = world.floor(x, z, h + 1.2);
      p.set(x, y, z); world.push(p, 0.6, 1.8);
      if (y - h > 0.3 || Math.abs(p.x - x) + Math.abs(p.z - z) > 0.01) return false;
      last = h;
    }
    return true;
  };
  for (const r of [24, 18, 13]) for (const t of world.towns) for (let d = 0; d <= 100; d += 10) for (let a = 0; a < 6.28; a += 0.45) {
    const x = t.x + Math.sin(a) * d, z = t.z + Math.cos(a) * d;
    if (fits(x, z, r)) return { x, z, r, town: t };
  }
  return { x: world.spawn.x, z: world.spawn.z, r: 10, town: world.spawn };
}

// metres behind the leader, to the side, where each one watches, gun, camouflage
const SQUAD = [[0, 0.3, 0, 'rifle', 'wood'], [2.3, -1.6, -0.85, 'lmg', 'sand'], [2.9, 1.6, 0.9, 'dmr', 'wood'], [5.2, -0.2, 1.1, 'smg', 'urban']];
const PACE = 1.25;

const GFX = { res: 1, shadows: true, fov: 70, light: 1.08, fps: true }, $ = id => document.getElementById(id);

export function makeLobby({ renderer, scene, camera, world, sun, Q, start, weather, fit }) {
  // ---------- graphics that change at once ----------
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('drop-gfx')) ?? {}; } catch { /* junk: the usual ones */ }
  const gfx = { ...GFX };
  for (const k in GFX) if (typeof saved[k] === typeof GFX[k]) gfx[k] = saved[k];
  const apply = () => {
    renderer.setPixelRatio(Math.max(0.5, Math.min(devicePixelRatio, Q.ratio) * gfx.res)); fit();
    renderer.toneMappingExposure = gfx.light;
    sun.castShadow = gfx.shadows;
    $('fps').hidden = !gfx.fps;
  };
  const pct = v => Math.round(v * 100) + '%';
  const rows = [['res', 'Resolution', 0.5, 1, 0.1, pct], ['fov', 'Field of view', 60, 90, 5, v => v + '°'], ['light', 'Brightness', 0.8, 1.5, 0.07, v => pct(v / GFX.light)], ['shadows', 'Shadows'], ['fps', 'Frame rate counter']];
  const drawRows = () => {
    $('gfxrows').innerHTML = rows.map(([k, name, min, max, step, text]) => text
      ? `<label><span>${name}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${gfx[k]}"><b>${text(gfx[k])}</b></label>`
      : `<label><span>${name}</span><input type="checkbox" data-k="${k}"${gfx[k] ? ' checked' : ''}><b>${gfx[k] ? 'on' : 'off'}</b></label>`).join('');
  };
  $('gfxrows').oninput = e => {
    const el = e.target, k = el.dataset.k, row = rows.find(r => r[0] === k);
    gfx[k] = el.type === 'checkbox' ? el.checked : +el.value;
    el.nextElementSibling.textContent = row[5] ? row[5](gfx[k]) : gfx[k] ? 'on' : 'off';
    localStorage.setItem('drop-gfx', JSON.stringify(gfx)); apply();
  };
  drawRows(); apply();

  // ---------- the menu ----------
  let chosen = localStorage.getItem('drop-mode');
  if (!MODE_LIST.some(m => m.id === chosen)) chosen = 'solo';
  const choose = id => {
    chosen = id; localStorage.setItem('drop-mode', id);
    for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.mode === id);
    $('modetext').textContent = MODE_LIST.find(m => m.id === id)?.text ?? '';
  };
  $('modes').insertAdjacentHTML('beforeend', MODE_LIST.map(m => `<button data-mode="${m.id}"><b>${m.name}</b><span>${m.text}</span></button>`).join(''));
  $('modes').onclick = e => { const b = e.target.closest('button'); if (b) choose(b.dataset.mode); };
  $('play').onclick = () => start(chosen);
  choose(chosen);
  const panel = id => {
    for (const p of document.querySelectorAll('#menu .panel')) p.hidden = p.id !== id;
    for (const b of $('tabs').children) b.setAttribute('aria-pressed', b.dataset.tab === id);
  };
  const armory = makeArmory({ renderer, close: () => { $('side').hidden = false; panel(null); } });
  $('tabs').onclick = e => {
    const id = e.target.closest('button')?.dataset.tab;
    if (!id) return;
    if (id === 'armory') { panel(null); $('side').hidden = true; armory.open(); } else panel($(id).hidden ? id : null);
  };
  for (const b of document.querySelectorAll('#menu .shut')) b.onclick = () => panel(null);

  // ---------- the patrol ----------
  let loop = null, squad = null, on = false, at = 0, speed = PACE, halt = false, left = 8, t = 0;
  const V = THREE.Vector3, eye = new V(), to = new V(), dir = new V(), mid = new V();
  const spot = (s, side, out) => { // s metres along the walk, side metres to the left
    const a = s / loop.r, r = loop.r - side;
    return out.set(loop.x + Math.sin(a) * r, 0, loop.z + Math.cos(a) * r);
  };
  const heading = s => s / loop.r + Math.PI / 2;
  function enter() {
    on = true; weather('clear');
    loop ??= findLoop(world);
    squad ??= SQUAD.map(([back, side, watch, gun, look], i) => {
      const s = new Soldier({ ...LOOKS[look], skin: SKINS[i] });
      s.setGun(gun);
      s.setSuit?.([null, null, 'ghillie', 'veil'][i]); // the marksman and the last man, where the suits are in
      if (i) s.setMask?.('ghost'); // all but the leader wear dark masks, where those are in
      return { s, back, side, watch, look: watch, want: watch, pitch: 0, tilt: 0, next: i, ads: 0, kneel: false };
    });
    for (const m of squad) {
      spot(at - m.back, m.side, m.s.pos); m.s.pos.y = world.floor(m.s.pos.x, m.s.pos.z, world.height(m.s.pos.x, m.s.pos.z) + 1.2);
      m.s.placed = false; scene.add(m.s.obj);
    }
  }
  function walk(dt) {
    t += dt;
    if ((left -= dt) <= 0) { // walk a while, then stop and check around
      halt = !halt; left = halt ? 4 + Math.random() * 3 : 8 + Math.random() * 6;
      squad.forEach((m, i) => { m.kneel = halt && (i === 1 || (i > 1 && Math.random() < 0.4)); m.next = Math.random() * 0.8; });
    }
    speed += ((halt ? 0 : PACE) - speed) * Math.min(1, dt * 2.5);
    at += speed * dt;
    for (const [i, m] of squad.entries()) {
      const { s } = m, a = at - m.back, x = s.pos.x, z = s.pos.z;
      if ((m.next -= dt) <= 0) { // a new place to look, inside this one's share of the circle
        m.next = 1.2 + Math.random() * 2.2;
        m.want = (i === 3 && halt ? 2.6 : m.watch) + (Math.random() - 0.5) * (halt ? 1.1 : 0.7);
        m.tilt = Math.random() < 0.2 ? 0.22 : (Math.random() - 0.5) * 0.1; // now and then up at the roofs
        m.sights = Math.random() < (halt ? 0.5 : 0.2);
      }
      const e = Math.min(1, dt * 3);
      m.look += (m.want - m.look) * e; m.pitch += (m.tilt - m.pitch) * e; m.ads += ((m.sights ? 1 : 0) - m.ads) * Math.min(1, dt * 5);
      spot(a, m.side, s.pos);
      s.pos.y = world.floor(s.pos.x, s.pos.z, world.height(s.pos.x, s.pos.z) + 1.2);
      if (s.placed) s.vel.set((s.pos.x - x) / dt, 0, (s.pos.z - z) / dt); // the feet go by how far the body really went
      s.aimYaw = heading(a) + m.look; s.aimPitch = m.pitch; s.ads = m.ads;
      s.crouch += ((m.kneel ? 1 : 0.18) - s.crouch) * Math.min(1, dt * 4);
      s.update(dt, world);
    }
    // the camera backs away ahead of them, swinging slowly from one front corner to the other
    const c = at - 2.4, h = heading(c), swing = 0.62 * Math.sin(t * 0.09), far = 7.2 + Math.sin(t * 0.13);
    spot(c, 0, mid); mid.y = world.height(mid.x, mid.z) + 1.15;
    to.set(mid.x + Math.sin(h + swing) * far, mid.y, mid.z + Math.cos(h + swing) * far);
    to.y = Math.max(world.height(to.x, to.z) + 0.7, mid.y + 0.2 + 0.25 * Math.sin(t * 0.07));
    const d = dir.subVectors(to, mid).length(), hit = world.ray(mid, dir.divideScalar(d), d);
    camera.position.copy(mid).addScaledVector(dir, hit.what ? Math.max(2.5, hit.t - 0.3) : d);
    camera.lookAt(eye.set(mid.x, mid.y + 0.1, mid.z));
    // the menu covers the left: the picture moves over to what is left of the screen
    const W = innerWidth, H = innerHeight, side = $('side').offsetWidth;
    camera.setViewOffset(W, H, -side / 2, 0, W, H);
  }

  return {
    get scale() { return gfx.fov / GFX.fov; },
    view(dt) { // the field of view it wants
      if (!on) enter();
      if (!armory.shown) walk(dt);
      return innerWidth / innerHeight > 1 ? 46 : 70;
    },
    draw(dt) { return armory.draw(dt); },
    get look() { return armory.look; }, // for tests
    leave() {
      if (!on) return;
      on = false; armory.shut(); panel(null);
      for (const m of squad) scene.remove(m.s.obj);
      camera.clearViewOffset();
    },
  };
}

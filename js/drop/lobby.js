// The lobby: a scene from the chosen mode on the island behind the menu, the mode list and the graphics settings.
// It only runs while there is no match: main.js calls view() from its menu branch, and leave() at the start.
import * as THREE from '../../vendor/three.js';
import { makeStages } from './stages.js';
import { makeArmory } from './armory.js';

export const MODE_LIST = [ // one line for each button; id is a key of MODES in game.js
  { id: 'squad', name: 'Squad', text: 'Four together, 25 squads in all' },
  { id: 'solo', name: 'Solo', text: '100 players, each on their own' },
  { id: 'duo', name: 'Duo', text: 'You and a partner against 49 pairs' },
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

const GFX = { res: 1, shadows: true, fov: 70, light: 1.08, fps: true, auto: true }, $ = id => document.getElementById(id);

export function makeLobby({ renderer, scene, camera, world, sun, fx, Q, start, weather, fit }) {
  // ---------- graphics that change at once ----------
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('drop-gfx')) ?? {}; } catch { /* junk: the usual ones */ }
  const gfx = { ...GFX };
  for (const k in GFX) if (typeof saved[k] === typeof GFX[k]) gfx[k] = saved[k];
  let level = 0, time = 0, count = 0, calm = 0, need = 5; // how far the picture is scaled down for speed
  const apply = () => {
    const full = Math.max(0.5, Math.min(devicePixelRatio, Q.ratio) * gfx.res);
    renderer.setPixelRatio(Math.max(Math.min(full, 0.8), full * [1, 0.85, 0.7][level])); fit();
    renderer.toneMappingExposure = gfx.light;
    sun.castShadow = gfx.shadows;
    $('fps').hidden = !gfx.fps;
  };
  // In a match, when frames stay long the picture is drawn smaller, and sharp again after a calm stretch.
  // ponytail: by frame time alone, so a slow processor steps down too; time the GPU if that ever matters
  const pace = dt => {
    if (!dt || !gfx.auto) { time = count = calm = 0; need = 5; if (level) { level = 0; apply(); } return; }
    time += dt; count++;
    if (time < 1) return;
    const avg = time / count;
    time = count = 0;
    if (avg > 0.021 && level < 2) { level++; calm = 0; need = Math.min(60, need * 2); apply(); }
    else if (avg < 0.018 && level && ++calm >= need) { level--; calm = 0; apply(); }
    else if (avg >= 0.018) calm = 0;
  };
  const pct = v => Math.round(v * 100) + '%';
  const rows = [['res', 'Resolution', 0.5, 1, 0.1, pct], ['fov', 'Field of view', 60, 90, 5, v => v + '°'], ['light', 'Brightness', 0.8, 1.5, 0.07, v => pct(v / GFX.light)], ['shadows', 'Shadows'], ['auto', 'Lower resolution when slow'], ['fps', 'Frame rate counter']];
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
  let stages = null, stage = null, on = false;
  let chosen = localStorage.getItem('drop-mode');
  if (!MODE_LIST.some(m => m.id === chosen)) chosen = 'squad';
  const choose = id => {
    chosen = id; localStorage.setItem('drop-mode', id);
    if (on) show();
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

  // ---------- the scene behind the menu ----------
  let t = 0;
  const V = THREE.Vector3, to = new V(), dir = new V(), NIGHT = { dark: 0.72, me: {}, agents: [] };
  function show() {
    stage?.dispose();
    stages ??= makeStages({ world, scene, fx, loop: findLoop(world) });
    stage = stages(chosen);
  }
  function enter() { on = true; weather('clear'); show(); }
  function frame(dt) {
    t += dt;
    const c = stage.tick(dt), az = c.from + c.sway * Math.sin(t * 0.11);
    to.set(c.focus.x + Math.sin(az) * c.far, 0, c.focus.z + Math.cos(az) * c.far);
    to.y = Math.max(world.height(to.x, to.z) + 0.7, c.focus.y + c.up);
    const d = dir.subVectors(to, c.focus).length(), hit = world.ray(c.focus, dir.divideScalar(d), d);
    camera.position.copy(c.focus).addScaledVector(dir, hit.what ? Math.max(2.5, hit.t - 0.3) : d);
    camera.lookAt(to.set(c.focus.x, c.focus.y + 0.1, c.focus.z));
    // the menu covers the left: the picture moves over to what is left of the screen
    const W = innerWidth, H = innerHeight, side = $('side').offsetWidth;
    camera.setViewOffset(W, H, -side / 2, 0, W, H);
  }

  return {
    get scale() { return gfx.fov / GFX.fov; },
    get night() { return on && stage.night && !armory.shown ? NIGHT : null; }, // what night.js needs to darken the island
    view(dt) { // the field of view it wants
      if (!on) enter();
      if (!armory.shown) frame(dt);
      return innerWidth / innerHeight > 1 ? 46 : 70;
    },
    draw(dt) { return armory.draw(dt); },
    get look() { return armory.look; }, // for tests
    pace,
    leave() {
      if (!on) return;
      on = false; armory.shut(); panel(null);
      stage.dispose(); stage = null;
      camera.clearViewOffset();
    },
  };
}

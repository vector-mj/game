// The armory: every gun with its numbers, and the gun itself to turn and look at. Only for looking.
import * as THREE from '../../vendor/three.js';
import { GUNS, PARTS, fits, makeGun } from './guns.js';
import { WARES, SUPPLY, ROCKET_DMG } from './game.js';
import { makeBench, makeStand } from './bench.js';

const CLASSES = { pistol: 'Pistols', smg: 'Submachine guns', rifle: 'Rifles', shotgun: 'Shotguns', lmg: 'Light machine guns', dmr: 'Marksman rifles', sniper: 'Sniper rifles', launcher: 'Launchers' };
const OLD = new Set(['oldpistol', 'tubesmg', 'drumsmg', 'carbine', 'boltrifle', 'oldlmg']); // war-era designs; `old` on a gun wins
const best = f => Math.max(...Object.values(GUNS).map(f));
const volley = g => g.dmg * (g.pellets ?? 1), dps = g => volley(g) / g.rate, recoil = g => g.kick + g.side * 3;

function found(k) {
  const g = GUNS[k], ways = [], ware = WARES.find(w => w[0] === k);
  if (k === 'pistol') ways.push('You land with it');
  if (g.loot) ways.push((g.loot >= 6 ? 'Common' : g.loot >= 3 ? 'Uncommon' : 'Rare') + ' loot');
  if (ware) ways.push(`Buy station $${ware[2]}`);
  if (SUPPLY.flat().includes(k)) ways.push('Supply drops');
  return ways.join(' · ') || 'Not found on the island';
}

// all that is shown of a gun: rows of [name, value, part of the best gun or null]
export function gunSheet(k) {
  const g = GUNS[k], bar = (f, v = f(g)) => Math.min(1, v / best(f));
  const rows = g.rocket ? [['Damage', `${ROCKET_DMG.blast} blast, ${ROCKET_DMG.vehicle} to vehicles`, 1]] : [
    ['Damage', g.pellets ? `${g.pellets} × ${g.dmg}` : String(g.dmg), bar(volley)],
    ['Head shot', `×${g.head ?? 1.5}`, null],
    ['Damage a second', String(Math.round(dps(g))), bar(dps)],
  ];
  rows.push(
    ['Fire rate', `${Math.round(60 / g.rate)} a minute, ${g.auto ? 'automatic' : g.action ? g.action + ' action' : 'one at a time'}`, bar(x => 1 / x.rate)],
    ['Magazine', `${g.mag}, reload ${g.reload} s`, bar(x => x.mag)],
    ['Range', `${g.range} m`, bar(x => x.range)],
    ['Bullet speed', g.speed ? `${g.speed} m/s` : 'Rocket', g.speed ? bar(x => x.speed ?? 0) : null],
    ['Recoil', recoil(g) < 0.04 ? 'Low' : recoil(g) < 0.075 ? 'Medium' : 'High', bar(recoil)],
  );
  const takes = Object.keys(PARTS).filter(p => fits(p, k)).map(p => PARTS[p].name);
  return { name: g.name, cls: CLASSES[g.cls] ?? g.cls, old: g.old ?? OLD.has(k), rows, found: found(k), takes };
}

export function makeArmory({ renderer, close }) {
  const $ = id => document.getElementById(id), box = $('armory'), stage = $('stage'), fingers = new Map();
  let view = null, gun = null, stand = null, kind = 'rifle', yaw, pitch, zoom, idle = true, apart = 0, size = 1;
  const studio = () => {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 0.02, 30), turn = new THREE.Group(), room = makeBench();
    scene.background = new THREE.Color(0x1b201d);
    const key = new THREE.DirectionalLight(0xfff0d8, 2.6), rim = new THREE.DirectionalLight(0x9fc4ff, 1.8);
    key.position.set(-1, 2.2, 1.6); rim.position.set(2, 1, -0.6);
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.01;
    Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.4, near: 0.5, far: 6 }).updateProjectionMatrix();
    const fill = new THREE.DirectionalLight(0xe8eeff, 1.1); // from the front, so dark guns stand out
    fill.position.set(0.4, 0.5, 2);
    scene.add(turn, room, key, rim, fill, new THREE.HemisphereLight(0xdde8ff, 0x6a5a44, 1.3));
    return { scene, camera, turn, room };
  };
  const reset = () => { yaw = 0; pitch = 0.26; zoom = 1; idle = true; };
  function pick(k) {
    kind = k; reset();
    // the gun's shapes are shared with the match; its red dot and the stand are not
    gun?.obj.traverse(m => m.geometry?.type === 'CircleGeometry' && m.geometry.dispose());
    stand?.traverse(m => m.geometry?.dispose());
    view.turn.clear();
    gun = makeGun(k);
    const mid = new THREE.Box3().setFromObject(gun.obj), s = mid.getSize(new THREE.Vector3());
    gun.obj.position.sub(mid.getCenter(new THREE.Vector3()));
    size = Math.max(s.z, s.y * 1.8);
    view.turn.rotation.set(0, 0, 0); view.turn.updateMatrixWorld(true); // the stand is measured with the gun square on
    stand = makeStand(gun.obj, s.z, s.y);
    view.turn.add(gun.obj, stand);
    view.room.position.y = -s.y / 2 - 0.08; // the bench top
    const d = gunSheet(k);
    $('sheet').innerHTML = `<h3>${d.name}</h3><p class="kind">${d.cls}${d.old ? ' <i>War-era</i>' : ''}</p>`
      + d.rows.map(([n, v, f]) => `<div class="stat"><span>${n}</span><b>${v}</b>${f === null ? '' : `<u><s style="width:${Math.round(f * 100)}%"></s></u>`}</div>`).join('')
      + `<p><span>Get it</span>${d.found}</p>` + (d.takes.length ? `<p><span>Takes</span>${d.takes.join(', ')}</p>` : '');
    for (const b of $('guns').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.gun === k);
  }
  $('guns').onclick = e => { const k = e.target.closest('button')?.dataset.gun; if (k) pick(k); };
  $('armoryback').onclick = () => { api.shut(); close(); };
  addEventListener('keydown', e => { if (e.code === 'Escape' && !box.hidden) { api.shut(); close(); } });

  // drag to turn, pinch or wheel to come closer
  const zoomBy = f => { zoom = Math.min(3.5, Math.max(0.6, zoom * f)); };
  const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  stage.addEventListener('pointerdown', e => { stage.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); idle = false; if (fingers.size === 2) apart = spread(); });
  stage.addEventListener('pointermove', e => {
    const p = fingers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (fingers.size === 1) { yaw += dx * 0.01; pitch = Math.min(1.25, Math.max(0.06, pitch + dy * 0.01)); }
    else if (fingers.size === 2) { const now = spread(); if (apart) zoomBy(now / apart); apart = now; }
  });
  for (const ev of ['pointerup', 'pointercancel']) stage.addEventListener(ev, e => { fingers.delete(e.pointerId); apart = 0; });
  stage.addEventListener('wheel', e => { e.preventDefault(); idle = false; zoomBy(Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
  stage.addEventListener('dblclick', reset);

  const api = {
    get shown() { return !box.hidden; },
    get look() { return { kind, yaw, pitch, zoom }; },
    open() {
      view ??= studio();
      $('guns').innerHTML = Object.entries(CLASSES).map(([cls, name]) => {
        const list = Object.entries(GUNS).filter(([, g]) => g.cls === cls);
        return list.length ? `<h4>${name}</h4>` + list.map(([k, g]) => `<button data-gun="${k}">${g.name}</button>`).join('') : '';
      }).join('');
      box.hidden = false; pick(kind);
    },
    shut() { box.hidden = true; fingers.clear(); },
    draw(dt = 1 / 60) { // true when the armory is up and has drawn the screen
      if (box.hidden) return false;
      const { scene, camera, turn } = view, W = innerWidth, H = innerHeight, r = stage.getBoundingClientRect();
      if (idle) yaw += dt * 0.35;
      turn.rotation.set(0, yaw + Math.PI / 2, 0); // side on at first
      // far enough that the whole gun is inside the middle part of the screen
      const t = Math.tan(14 * Math.PI / 180), dist = size * 0.6 / (t * Math.max(0.2, r.width / H)) / zoom;
      camera.position.set(0, Math.sin(pitch) * dist, Math.cos(pitch) * dist); camera.lookAt(0, 0, 0);
      camera.aspect = W / H;
      camera.setViewOffset(W, H, W / 2 - (r.left + r.width / 2), H / 2 - (r.top + r.height / 2), W, H);
      renderer.render(scene, camera);
      return true;
    },
  };
  return api;
}

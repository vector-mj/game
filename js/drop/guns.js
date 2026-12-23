// Our guns, with made-up names: numbers, how each is fed and worked, and putting one together.
import * as THREE from '../../vendor/three.js';
import { levels, lodMesh, shrink } from './gunkit.js';
import { MODELS, fit } from './gunart.js';

// dmg per bullet, rate in seconds between shots, spread when not aiming and when aiming, kick up and to the side.
// feed: 'mag' swaps a magazine, 'top' presses a clip in from above, 'hand' loads by hand `loads` times.
// action: worked by hand between shots. eject: the empty case thrown out. loot: how often it lies about.
export const GUNS = {
  pistol: { name: 'Wren Pistol', cls: 'pistol', sidearm: true, dmg: 24, rate: 0.17, mag: 12, reload: 1.5, spread: 0.03, ads: 0.006, kick: 0.02, side: 0.006, range: 120, rank: 1, loot: 5, eject: 'short', flash: 0.6 },
  oldpistol: { name: 'Heron Old Pistol', cls: 'pistol', sidearm: true, dmg: 27, rate: 0.22, mag: 8, reload: 1.6, spread: 0.03, ads: 0.005, kick: 0.024, side: 0.006, range: 120, rank: 1.2, loot: 5, eject: 'short', flash: 0.7, smoke: 2 },
  revolver: { name: 'Ironwood Revolver', cls: 'pistol', sidearm: true, dmg: 46, rate: 0.48, mag: 6, reload: 3, spread: 0.028, ads: 0.004, kick: 0.045, side: 0.009, range: 150, rank: 1.5, loot: 4, feed: 'hand', loads: 3, how: 'cylinder', flash: 1.1, smoke: 3 },

  smg: { name: 'Hornet SMG', cls: 'smg', dmg: 21, rate: 0.068, mag: 32, reload: 1.9, spread: 0.04, ads: 0.009, kick: 0.009, side: 0.007, auto: true, range: 160, rank: 3, loot: 10, eject: 'short', flash: 0.65 },
  drumsmg: { name: 'Rattler Drum SMG', cls: 'smg', dmg: 18, rate: 0.064, mag: 60, reload: 3.6, spread: 0.046, ads: 0.012, kick: 0.01, side: 0.008, auto: true, range: 140, rank: 3.1, loot: 8, eject: 'short', how: 'drum', flash: 0.8 },
  tubesmg: { name: 'Tinker SMG', cls: 'smg', dmg: 23, rate: 0.105, mag: 32, reload: 2, spread: 0.042, ads: 0.011, kick: 0.01, side: 0.007, auto: true, range: 140, rank: 2.9, loot: 8, eject: 'short', flash: 0.75 },

  rifle: { name: 'Kestrel Rifle', cls: 'rifle', dmg: 27, rate: 0.1, mag: 30, reload: 2.3, spread: 0.035, ads: 0.004, kick: 0.012, side: 0.005, auto: true, range: 450, rank: 4, loot: 9, eject: 'long' },
  heavyar: { name: 'Bramble Rifle', cls: 'rifle', dmg: 29, rate: 0.125, mag: 30, reload: 2.6, spread: 0.038, ads: 0.005, kick: 0.018, side: 0.008, auto: true, range: 450, rank: 4.1, loot: 6, eject: 'long', flash: 1.2, smoke: 2 },
  bullpup: { name: 'Vireo Rifle', cls: 'rifle', dmg: 23, rate: 0.09, mag: 30, reload: 2.7, spread: 0.03, ads: 0.0035, kick: 0.01, side: 0.004, auto: true, range: 420, rank: 4.05, loot: 5, eject: 'long', flash: 0.8 },
  carbine: { name: 'Homestead Eight', cls: 'rifle', dmg: 46, rate: 0.3, mag: 8, reload: 1.9, spread: 0.035, ads: 0.0025, kick: 0.032, side: 0.006, range: 500, rank: 3.9, loot: 5, eject: 'long', feed: 'top', how: 'enbloc', smoke: 2 },
  boltrifle: { name: 'Old Warden', cls: 'rifle', dmg: 80, head: 2, rate: 1.2, mag: 5, reload: 3, spread: 0.04, ads: 0.001, kick: 0.055, side: 0.008, range: 600, rank: 3.8, loot: 4, eject: 'long', feed: 'top', how: 'clip', action: 'bolt', flash: 1.3, smoke: 3 },
  dmr: { name: 'Longstride Marksman', cls: 'dmr', dmg: 46, head: 1.8, rate: 0.28, mag: 15, reload: 2.6, spread: 0.06, ads: 0.0015, kick: 0.03, side: 0.007, range: 600, zoom: 2.2, rank: 4.3, loot: 3, eject: 'long' },

  shotgun: { name: 'Mauler Pump', cls: 'shotgun', dmg: 15, pellets: 8, rate: 0.8, mag: 6, reload: 2.8, spread: 0.07, ads: 0.05, kick: 0.05, side: 0.01, range: 45, rank: 2, loot: 8, eject: 'hull', feed: 'hand', loads: 4, how: 'shells', action: 'pump', flash: 1.6, smoke: 3 },
  double: { name: 'Twin Gate', cls: 'shotgun', dmg: 14, pellets: 8, rate: 0.7, mag: 2, reload: 2.6, spread: 0.075, ads: 0.055, kick: 0.07, side: 0.014, range: 40, rank: 2.1, loot: 5, feed: 'hand', loads: 2, how: 'break', flash: 1.9, smoke: 5 },
  autoshot: { name: 'Thresher Auto', cls: 'shotgun', dmg: 9, pellets: 8, rate: 0.42, mag: 8, reload: 3, spread: 0.08, ads: 0.058, kick: 0.035, side: 0.012, range: 40, rank: 2.2, loot: 5, eject: 'hull', flash: 1.4, smoke: 2 },

  lmg: { name: 'Anvil LMG', cls: 'lmg', dmg: 24, rate: 0.09, mag: 75, reload: 4.8, spread: 0.06, ads: 0.008, kick: 0.012, side: 0.007, auto: true, range: 450, rank: 4.4, loot: 3, eject: 'long', how: 'belt', flash: 1.2, smoke: 2 },
  oldlmg: { name: 'Millstone LMG', cls: 'lmg', dmg: 30, rate: 0.125, mag: 47, reload: 4.2, spread: 0.058, ads: 0.008, kick: 0.015, side: 0.006, auto: true, range: 450, rank: 4.35, loot: 2, eject: 'long', how: 'pan', flash: 1.3, smoke: 2 },

  sniper: { name: 'Farsight Sniper', cls: 'sniper', dmg: 120, head: 2, rate: 1.25, mag: 5, reload: 3, spread: 0.08, ads: 0, kick: 0.07, side: 0.01, range: 900, zoom: 4, rank: 5, loot: 6, eject: 'big', action: 'bolt', flash: 1.5, smoke: 3 },
  heavysniper: { name: 'Mammoth Sniper', cls: 'sniper', dmg: 135, head: 2, rate: 1.9, mag: 5, reload: 3.8, spread: 0.1, ads: 0, kick: 0.12, side: 0.016, range: 1000, zoom: 5, rank: 4.8, loot: 2, eject: 'big', action: 'bolt', flash: 2.4, smoke: 7 },

  launcher: { name: 'Launcher', cls: 'launcher', dmg: 0, rate: 0.6, mag: 1, reload: 3.2, spread: 0.01, ads: 0.003, kick: 0.1, side: 0.012, range: 600, rank: 0, rocket: true }, // locks on to vehicles; rockets are carried apart from bullets
};

// muzzle speed in metres a second, and how well it goes through walls, by class of gun
const SPEED = { pistol: 340, smg: 380, shotgun: 330, rifle: 750, lmg: 720, dmr: 820, sniper: 880 }, PIERCE = { pistol: 0.7, smg: 0.7, shotgun: 0.35, rifle: 1, lmg: 1.1, dmr: 1.3, sniper: 1.4 };
for (const g of Object.values(GUNS)) { g.speed ??= SPEED[g.cls]; g.pierce ??= PIERCE[g.cls]; }
GUNS.heavysniper.pierce = 1.8;
// what is left of a bullet's damage after `thick` metres of wall or wood; 0: it stops there
export const piercing = (g, thick) => { const left = 1 - thick / (0.4 * g.pierce); return left >= 0.2 ? Math.min(0.75, left) : 0; };

// the recoil pattern of each gun: [how much the climb grows in a burst, pull to one side, shots in one swing from side to side]
const PATTERN = {
  pistol: [0.15, 0.2, 5], oldpistol: [0.2, -0.3, 4], revolver: [0.1, 0.5, 3], smg: [0.35, 0.25, 14], drumsmg: [0.25, -0.2, 22], tubesmg: [0.2, 0.55, 9],
  rifle: [0.45, 0.2, 16], heavyar: [0.55, -0.35, 11], bullpup: [0.35, 0.1, 20], lmg: [0.6, 0.15, 26], oldlmg: [0.4, -0.45, 18],
};
export function recoilOf(kind, n) { // shot n of a burst: [up, to the side], as parts of the gun's kick and side
  const [climb, drift, swing] = PATTERN[kind] ?? [0, 0.3, 3];
  return [0.85 + climb * Math.min(n, 8) / 8, drift + Math.sin(n * 2 * Math.PI / swing) * 0.8];
}

// what is seen at a shot: [muzzle flip (radians), push back (m), spring stiffness, the usual kick of the class]
export const KICK = { pistol: [0.17, 0.025, 500, 0.022], smg: [0.04, 0.022, 450, 0.01], shotgun: [0.14, 0.08, 200, 0.05], rifle: [0.055, 0.035, 320, 0.014], dmr: [0.09, 0.05, 240, 0.03], sniper: [0.13, 0.08, 180, 0.07], lmg: [0.045, 0.03, 300, 0.013], launcher: [0.1, 0.08, 150, 0.1] };
const HEFT = { pistol: 0, smg: 0.3, shotgun: 0.7, rifle: 0.65, dmr: 0.8, sniper: 0.9, lmg: 1, launcher: 1 };
export const heft = kind => HEFT[GUNS[kind]?.cls] ?? 0.2; // 0 a pistol, 1 the heaviest: how slowly it is drawn and swung

// the sounds of a reload: [how far through it, sound]
export const RELOADS = {
  mag: [[0.2, 'magOut'], [0.78, 'magIn'], [0.9, 'bolt']],
  drum: [[0.18, 'drumOut'], [0.75, 'drumIn'], [0.91, 'bolt']],
  pan: [[0.18, 'drumOut'], [0.76, 'drumIn'], [0.9, 'bolt']],
  belt: [[0.06, 'boxOpen'], [0.22, 'magOut'], [0.6, 'magIn'], [0.72, 'belt'], [0.83, 'boxShut'], [0.93, 'bolt']],
  clip: [[0.04, 'boltBack'], [0.48, 'clipIn'], [0.9, 'boltHome']],
  enbloc: [[0.5, 'clipIn'], [0.88, 'boltHome']],
  cylinder: [[0.03, 'cylOpen'], [0.17, 'round'], [0.5, 'round'], [0.83, 'round'], [0.96, 'cylShut']],
  shells: [[0.125, 'shell'], [0.375, 'shell'], [0.625, 'shell'], [0.875, 'shell'], [0.97, 'bolt']],
  break: [[0.04, 'breakOpen'], [0.25, 'shell'], [0.75, 'shell'], [0.96, 'breakShut']],
};

// ---------- looks: gunart.js; these plain blocks are still used for other things ----------
const fine = m => m.g || m.k, seg = n => Math.max(1, Math.ceil(n / 0.03));
const box = (w, h, d, m = {}) => fine(m) ? new THREE.BoxGeometry(w, h, d, 2, seg(h), seg(d)) : new THREE.BoxGeometry(w, h, d);
export const B = (w, h, d, x, y, z, m) => [box(w, h, d, m), [x, y, z], m]; // a block
export const C = (r, l, x, y, z, m, r2 = r) => [new THREE.CylinderGeometry(r, r2, l, 8, fine(m) ? seg(l) : 1).rotateX(Math.PI / 2), [x, y, z], m]; // a rod along the gun
export { MODELS };

// matte and shiny, one geometry each with two groups; grain and camouflage are painted on the corners
const MATS = [new THREE.MeshLambertMaterial({ vertexColors: true }), new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x8d98a8, shininess: 38 })];
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export function geometry(parts) {
  const pos = [], col = [], c = new THREE.Color(), g = new THREE.BufferGeometry();
  for (const shiny of [0, 1]) {
    const start = pos.length / 3;
    for (const [shape, at, paint] of parts) {
      const m = typeof paint === 'number' ? { c: paint } : paint; // a bare colour is matte
      if (!!m.s !== !!shiny) continue;
      const p = (shape.index ? shape.toNonIndexed() : shape.clone()).translate(...at).attributes.position.array;
      for (let i = 0; i < p.length; i += 9) {
        const mx = (p[i] + p[i + 3] + p[i + 6]) / 3, my = (p[i + 1] + p[i + 4] + p[i + 7]) / 3, mz = (p[i + 2] + p[i + 5] + p[i + 8]) / 3;
        const camo = m.k?.[Math.floor(hash(Math.floor(mx / 0.04 + my * 9), Math.floor(my / 0.035), Math.floor(mz / 0.05 + my * 7)) * m.k.length)];
        for (let v = i; v < i + 9; v += 3) {
          pos.push(p[v], p[v + 1], p[v + 2]);
          c.set(camo ?? m.c);
          if (m.g) c.multiplyScalar(1 + 0.3 * Math.sin(p[v + 1] * 260 + p[v] * 190 + 3 * Math.sin(p[v + 2] * 23)) + 0.18 * (hash(p[v], p[v + 1] * 3, p[v + 2]) - 0.5));
          col.push(c.r, c.g, c.b);
        }
      }
    }
    g.addGroup(start, pos.length / 3 - start, shiny);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}

const geos = new Map(), DOT = new THREE.MeshBasicMaterial({ color: 0xff2a1a, side: THREE.DoubleSide });
const RED = new THREE.CircleGeometry(0.0016, 8); // the point of light in a sight
// a gun's shapes at all distances, made once: [whole, magazine, without its own sight]
export const haveShapes = (kind, sets) => { if (!geos.has(kind)) geos.set(kind, sets); };
export function gunShapes(kind) {
  if (!geos.has(kind)) {
    const m = MODELS[kind], s = m.sight;
    const parts = m.optic === 'dot' ? [...m.parts, ...fit.dot([0, s[1] - 0.032, s[2]]).parts.map(p => ({ ...p, sight: true }))] : m.parts, full = parts.some(p => p.slide) ? null : levels(parts);
    const slide = parts.filter(p => p.slide), still = parts.filter(p => !p.slide), bare = still.filter(p => !p.sight);
    geos.set(kind, [slide.length ? levels(still) : full, levels(m.mag), bare.length < still.length ? levels(bare) : null, slide.length ? levels(slide) : null]);
  }
  return geos.get(kind);
}
export function makeGun(kind) {
  const m = MODELS[kind], s = m.sight, V = THREE.Vector3;
  const [g, mg, , sg] = gunShapes(kind), slide = sg && lodMesh(sg), obj = lodMesh(g), mag = m.mag.length ? lodMesh(mg) : new THREE.Object3D();
  mag.position.fromArray(m.magAt); obj.add(mag); mag.visible = !GUNS[kind].feed; // rounds are seen only while they go in
  if (m.optic === 'dot') { const dot = new THREE.Mesh(RED, DOT); dot.position.set(0, s[1], s[2] + 0.012); dot.userData.dot = true; obj.add(dot); }
  if (slide) obj.add(slide);
  return { obj, slide, mag, kind, sidearm: !!GUNS[kind].sidearm, up: m.up ? -1 : 1, sight: new V(...s), butt: new V(...m.butt), muzzle: new V(...m.muzzle), wrist: [new V(...m.wl), new V(...m.wr)], magAt: new V(...m.magAt) };
}

// ---------- attachments: found as loot, fitted in the backpack, seen on the gun ----------
// loot: how often each lies about. An 'ammo' part is a kind of round the gun is loaded with
const ALL = ['pistol', 'smg', 'shotgun', 'rifle', 'dmr', 'lmg', 'sniper'];
export const PARTS = {
  dot: { name: 'Dot sight', slot: 'sight', fits: ['pistol', 'smg', 'shotgun', 'rifle', 'lmg'], does: 'steadier aim', loot: 5 },
  holo: { name: 'Holo sight', slot: 'sight', fits: ['pistol', 'smg', 'shotgun', 'rifle', 'lmg'], does: 'tighter aim, a touch slower', loot: 4 },
  x2: { name: '2× scope', slot: 'sight', fits: ['smg', 'shotgun', 'rifle', 'lmg'], zoom: 2, aim: 0.85, ads: 0.55, does: 'sees a little further', loot: 4 },
  x4: { name: '4× scope', slot: 'sight', fits: ['smg', 'rifle', 'dmr', 'lmg'], zoom: 4, aim: 0.7, ads: 0.5, does: 'far, narrow view, slow to aim', loot: 3 },
  x6: { name: '6× scope', slot: 'sight', fits: ['rifle', 'dmr', 'lmg', 'sniper'], zoom: 6, aim: 0.58, ads: 0.45, does: 'very far, narrower, slower', loot: 1.5 },
  x8: { name: '8× scope', slot: 'sight', fits: ['dmr', 'sniper'], zoom: 8, aim: 0.48, ads: 0.4, does: 'farthest, narrowest, slowest', loot: 1 },
  silencer: { name: 'Suppressor', slot: 'muzzle', fits: ['pistol', 'smg', 'rifle', 'dmr', 'sniper'], does: 'quiet, no flash, shorter range', loot: 3 },
  comp: { name: 'Compensator', slot: 'muzzle', fits: ['pistol', 'smg', 'rifle', 'dmr', 'lmg', 'sniper'], does: 'less side recoil, bigger flash', loot: 3 },
  flashhider: { name: 'Flash hider', slot: 'muzzle', fits: ['pistol', 'smg', 'rifle', 'dmr', 'lmg', 'sniper'], does: 'no flash, heard less far', loot: 3 },
  extmag: { name: 'Long magazine', slot: 'mag', fits: ['pistol', 'smg', 'shotgun', 'rifle', 'dmr'], does: 'half as many again', loot: 4 },
  quickmag: { name: 'Quick magazine', slot: 'mag', fits: ['pistol', 'smg', 'shotgun', 'rifle', 'dmr', 'sniper'], does: 'reloads sooner', loot: 4 },
  drum: { name: 'Drum magazine', slot: 'mag', fits: ['smg', 'rifle'], does: 'twice as many, you walk slower', loot: 2 },
  grip: { name: 'Upright grip', slot: 'grip', fits: ['smg', 'shotgun', 'rifle', 'dmr', 'lmg'], does: 'climbs less', loot: 3 },
  anglegrip: { name: 'Angled grip', slot: 'grip', fits: ['smg', 'shotgun', 'rifle', 'dmr', 'lmg'], does: 'aims sooner', loot: 3 },
  stock: { name: 'Steady stock', slot: 'grip', fits: ['smg', 'shotgun', 'rifle', 'dmr', 'lmg', 'sniper'], does: 'less sway and spread', loot: 3 },
  subsonic: { name: 'Subsonic rounds', slot: 'ammo', fits: ['pistol', 'smg', 'rifle', 'dmr', 'sniper'], does: 'no tracer, quieter, slower bullet', loot: 3 },
  piercing: { name: 'Piercing rounds', slot: 'ammo', fits: ALL, does: 'half goes through armor', loot: 2 },
  burning: { name: 'Fire rounds', slot: 'ammo', fits: ALL, does: 'sets the target alight', loot: 2 },
};
export const pairs = kind => GUNS[kind].cls === 'pistol' || kind === 'smg' || kind === 'tubesmg'; // two can be held, one in each hand
export const TWIN = 0.26; // how far to the left the second one is held
export const BURN = { ticks: 6, every: 0.5, dmg: 2 }; // what a fire round leaves behind; a new hit starts it again
export function fits(part, kind) {
  const p = PARTS[part], g = GUNS[kind];
  if (!p.fits.includes(g.cls) || ((part === 'dot' || part === 'holo') && MODELS[kind].optic)) return false;
  if (p.slot === 'mag') return !g.feed && !g.how; // only a plain box magazine can be changed
  return p.slot !== 'muzzle' || kind !== 'revolver';
}
const made = {};
export function fitted(kind, att) { // the gun's numbers with what is on it
  const on = att ? Object.values(att) : [];
  if (!on.length) return GUNS[kind];
  return made[kind + on] ??= (() => {
    const g = { ...GUNS[kind] }, sight = PARTS[att.sight];
    if (att.sight === 'dot') g.ads *= 0.7;
    if (att.sight === 'holo') { g.ads *= 0.6; g.aim = 0.92; }
    if (sight?.zoom) { g.ads *= sight.ads; g.zoom = sight.zoom; g.aim = sight.aim; g.sway = 1; }
    if (att.grip === 'grip') g.kick *= 0.7;
    if (att.grip === 'anglegrip') g.aim = (g.aim ?? 1) * 1.35;
    if (att.grip === 'stock') { g.sway = (g.sway ?? 0) * 0.4; g.spread *= 0.85; g.side *= 0.85; }
    if (att.mag === 'extmag') g.mag = Math.round(g.mag * 1.5);
    if (att.mag === 'quickmag') g.reload *= 0.7;
    if (att.mag === 'drum') { g.mag *= 2; g.reload *= 1.3; g.drag = 0.88; }
    if (att.muzzle === 'silencer') { g.quiet = true; g.range *= 0.85; g.dark = true; g.heard = 12; }
    if (att.muzzle === 'comp') { g.side *= 0.55; g.flash = (g.flash ?? 1) * 1.3; }
    if (att.muzzle === 'flashhider') { g.dark = true; g.heard = 40; }
    if (att.ammo === 'subsonic') { g.sub = true; g.speed = Math.min(320, g.speed * 0.6); g.dmg *= 0.92; g.heard = (g.heard ?? 60) * 0.6; }
    if (att.ammo === 'piercing') { g.through = 0.5; g.dmg *= 0.92; g.pierce *= 1.5; }
    if (att.ammo === 'burning') { g.burns = true; g.dmg *= 0.88; }
    if (att.dual === 'both') { g.both = true; g.mag *= 2; g.rate *= 0.55; g.reload *= 1.7; g.spread *= 1.8; g.kick *= 0.8; g.side *= 1.3; } // no aiming with both hands full
    return g;
  })();
}
// What is fitted, one shape for each gun and set of parts. Only the latest are kept: there are thousands of sets.
const worn = new Map(), KEPT = 96;
function shared(key, parts) {
  const sets = worn.get(key) ?? levels(parts());
  worn.delete(key); worn.set(key, sets); // last used, last dropped
  if (worn.size > KEPT) { const [old, gone] = worn.entries().next().value; worn.delete(old); for (const g of gone) g.dispose(); } // one still in sight is sent to the card again
  return sets;
}
export function dress(gun, att) { // puts what is fitted onto a gun from makeGun, and takes off what is not
  const key = att ? Object.values(att).join() : '';
  if ((gun.on ?? '') === key) return gun;
  const [full, , bare] = geos.get(gun.kind), swap = bare && PARTS[att?.sight]?.zoom;
  gun.obj.levels = swap ? bare : full; gun.obj.geometry = gun.obj.levels[0];
  for (const c of gun.obj.children) if (c.userData.dot) c.visible = !swap;
  gun.on = key; gun.extra?.removeFromParent(); gun.drum?.removeFromParent(); gun.extra = gun.drum = null; gun.mag.scale.y = 1;
  const m = MODELS[gun.kind], s = m.sight, z = m.muzzle;
  gun.sight.set(...s); gun.muzzle.set(...z); gun.wrist[0].set(...m.wl);
  if (!key) return gun;
  const parts = [], dots = [], zoom = PARTS[att.sight]?.zoom;
  const small = !!GUNS[gun.kind].sidearm;
  if (att.sight === 'dot' || att.sight === 'holo') {
    const f = fit[att.sight](s), k = small ? 0.65 : 1, y0 = s[1] - 0.008;
    parts.push(...(small ? shrink(f.parts, k, y0, s[2]) : f.parts));
    gun.sight.y = y0 + (f.y - y0) * k; dots.push([gun.sight.y, s[2] + (f.dot - s[2]) * k]);
  }
  if (zoom) { const f = fit.scope(s, zoom, bare); parts.push(...f.parts); gun.sight.y = f.y; }
  if (att.grip === 'grip') parts.push(...fit.grip(m.wl[1], m.wl[2] + 0.02));
  if (att.grip === 'anglegrip') parts.push(...fit.anglegrip(m.wl[1] - 0.008, m.wl[2] + 0.02));
  if (att.grip === 'stock') parts.push(...fit.stock(m.butt));
  if (fit[att.muzzle]) { const f = fit[att.muzzle](z); parts.push(...f.parts); gun.muzzle.z += f.len; }
  if (att.mag === 'extmag') gun.mag.scale.y = 1.45;
  if (att.mag === 'quickmag') parts.push(...fit.quickmag(m.magAt, small));
  if (att.mag === 'drum') { gun.drum = lodMesh(shared('drum', fit.drum)); gun.mag.add(gun.drum); } // hung on the magazine, so it leaves with it at a reload
  if (att.ammo) parts.push(...fit.ammo(m.magAt, att.ammo, small));
  if (parts.length) {
    gun.extra = lodMesh(shared(gun.kind + key, () => parts)); gun.obj.add(gun.extra);
    for (const [y, dz] of dots) { const dot = new THREE.Mesh(RED, DOT); dot.position.set(0, y, dz); gun.extra.add(dot); }
  }
  if (att.dual === 'both') { // the second gun, the same as the first, and the left hand on its grip
    const two = dress(makeGun(gun.kind), { ...att, dual: 'one' }).obj;
    two.position.set(TWIN, 0, -0.04); (gun.extra ??= gun.obj.add(new THREE.Group()).children.at(-1)).add(two);
    gun.wrist[0].set(TWIN - m.wr[0], m.wr[1], m.wr[2]);
  }
  return gun;
}

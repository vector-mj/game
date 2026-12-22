// Our guns, with made-up names: numbers, how each is fed and worked, and how each one looks.
import * as THREE from '../../vendor/three.js';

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

// ---------- looks: each faces +z; sight, butt and muzzle, and where each wrist goes ----------
// materials: c colour, s shiny metal, g wood grain, k camouflage colours
const BLUED = { c: 0x364258, s: 1 }, STEEL = { c: 0x5c636b, s: 1 }, WORN = { c: 0x6a6a66, s: 1 }, BRASS = { c: 0xb08a3c, s: 1 };
const DARK = { c: 0x1f2123 }, POLY = { c: 0x383b36 }, TAN = { c: 0x8d7a55 }, OLIVE = { c: 0x4d5538 }, BONE = { c: 0xd0c8a0 };
const WALNUT = { c: 0x7a4820, g: 1 }, BIRCH = { c: 0xa86c34, g: 1 }, BEECH = { c: 0x915a2a, g: 1 };
const WOODS = { k: [0x55603a, 0x2f3a24, 0x6e5a39, 0x1f2119] }, SAND = { k: [0xa89268, 0x7c6a48, 0xbcae86, 0x5d5a40] };

const seg = n => Math.max(1, Math.ceil(n / 0.03)), fine = m => m.g || m.k;
const box = (w, h, d, m = {}) => fine(m) ? new THREE.BoxGeometry(w, h, d, 2, seg(h), seg(d)) : new THREE.BoxGeometry(w, h, d);
export const B = (w, h, d, x, y, z, m) => [box(w, h, d, m), [x, y, z], m]; // a block
export const C = (r, l, x, y, z, m, r2 = r) => [new THREE.CylinderGeometry(r, r2, l, 8, fine(m) ? seg(l) : 1).rotateX(Math.PI / 2), [x, y, z], m]; // a rod along the gun
const X = (r, l, x, y, z, m) => [new THREE.CylinderGeometry(r, r, l, 8).rotateZ(Math.PI / 2), [x, y, z], m]; // a rod across it
const T = (w, h, d, x, y, z, m, a) => [box(w, h, d, m).rotateX(a), [x, y, z], m]; // a tilted block
const W = (w, z0, y0, h0, z1, y1, h1, m) => { // a shaped piece of furniture: centre height and depth at each end
  const g = new THREE.BoxGeometry(w, 1, z1 - z0, 2, 3, seg(z1 - z0)), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getZ(i) / (z1 - z0) + 0.5; p.setY(i, y0 + (y1 - y0) * t + p.getY(i) * (h0 + (h1 - h0) * t)); }
  return [g, [0, 0, (z0 + z1) / 2], m];
};
const grip = (y, z, m = POLY) => T(0.032, 0.1, 0.045, 0, y, z, m, 0.3);
const guard = (y, z) => [B(0.008, 0.006, 0.08, 0, y - 0.028, z + 0.005, BLUED), T(0.008, 0.036, 0.006, 0, y - 0.01, z + 0.045, BLUED, -0.3), T(0.006, 0.028, 0.008, 0, y - 0.01, z, STEEL, 0.25)];
const posts = (z0, z1, y, base, m = BLUED) => [B(0.006, y - base, 0.008, 0, (y + base) / 2, z1, m), B(0.008, y - base, 0.012, 0.011, (y + base) / 2, z0, m), B(0.008, y - base, 0.012, -0.011, (y + base) / 2, z0, m)];
const scope = (y, z, l, r, m = DARK) => [C(r, l, 0, y, z, m), C(r * 1.4, 0.06, 0, y, z + l / 2, m, r), C(r, 0.05, 0, y, z - l / 2 - 0.02, m, r * 1.3), C(r * 0.9, 0.004, 0, y, z + l / 2 + 0.032, { c: 0x5a7fa8, s: 1 }),
  X(0.008, 0.05, 0, y, z, STEEL), B(0.02, 0.035, 0.022, 0, y - 0.03, z + l / 4, BLUED), B(0.02, 0.035, 0.022, 0, y - 0.03, z - l / 4, BLUED)];
const boltArm = (z, y = 0.018) => [C(0.014, 0.12, 0, y, z + 0.06, WORN), B(0.05, 0.012, 0.012, -0.038, y, z, WORN), X(0.012, 0.018, -0.066, y - 0.006, z, BLUED)];
// magazines and other things that leave the gun, hung from where they sit
const stick = (w, h, d, tilt, m = BLUED) => [[box(w, h, d, m).translate(0, -h / 2, 0).rotateX(tilt), [0, 0, 0], m]];
const curve = (w, m) => [[box(w, 0.08, 0.06).translate(0, -0.04, 0).rotateX(-0.14), [0, 0, 0], m], [box(w, 0.085, 0.058).translate(0, -0.038, 0).rotateX(-0.42), [0, -0.07, 0.01], m], [box(w * 1.15, 0.012, 0.066).rotateX(-0.42), [0, -0.152, 0.044], DARK]];

export const MODELS = {
  pistol: { parts: [B(0.03, 0.035, 0.19, 0, 0.03, 0.04, BLUED), B(0.028, 0.025, 0.15, 0, 0.005, 0.03, POLY), T(0.028, 0.11, 0.045, 0, -0.05, -0.03, POLY, 0.25), B(0.02, 0.01, 0.03, 0, 0.03, 0.12, STEEL), ...guard(-0.005, 0.015), ...posts(-0.045, 0.125, 0.056, 0.047, DARK)],
    sight: [0, 0.056, 0], butt: [0, 0, -0.4], muzzle: [0, 0.03, 0.14], wl: [0.03, -0.065, -0.04], wr: [-0.025, -0.04, -0.055], mag: stick(0.022, 0.1, 0.035, 0.25), magAt: [0, -0.03, -0.025] },
  oldpistol: { parts: [C(0.011, 0.13, 0, 0.03, 0.09, BLUED), B(0.028, 0.038, 0.1, 0, 0.026, -0.01, BLUED), X(0.011, 0.038, 0, 0.04, -0.055, STEEL), T(0.03, 0.105, 0.04, 0, -0.045, -0.05, BLUED, 0.42), T(0.036, 0.075, 0.03, 0, -0.045, -0.05, WALNUT, 0.42), ...guard(-0.003, -0.005), ...posts(-0.05, 0.145, 0.058, 0.04)],
    sight: [0, 0.058, 0], butt: [0, 0, -0.4], muzzle: [0, 0.03, 0.16], wl: [0.03, -0.065, -0.05], wr: [-0.025, -0.04, -0.065], mag: stick(0.022, 0.095, 0.03, 0.42), magAt: [0, -0.02, -0.04] },
  revolver: { parts: [C(0.012, 0.15, 0, 0.038, 0.12, STEEL), B(0.01, 0.012, 0.14, 0, 0.022, 0.115, STEEL), B(0.026, 0.012, 0.08, 0, 0.062, 0.015, STEEL), B(0.026, 0.02, 0.08, 0, -0.002, 0.015, STEEL), B(0.028, 0.05, 0.03, 0, 0.022, -0.035, STEEL), C(0.029, 0.052, 0, 0.028, 0.018, WORN), T(0.008, 0.03, 0.012, 0, 0.066, -0.05, BLUED, -0.5), T(0.034, 0.1, 0.042, 0, -0.045, -0.062, WALNUT, 0.5), ...guard(-0.006, -0.01), ...posts(-0.04, 0.19, 0.074, 0.048, BLUED)],
    sight: [0, 0.074, 0], butt: [0, 0, -0.4], muzzle: [0, 0.038, 0.2], wl: [0.03, -0.065, -0.05], wr: [-0.025, -0.04, -0.07], mag: [C(0.007, 0.03, 0.012, 0, 0, BRASS), C(0.007, 0.03, -0.012, 0, 0, BRASS)], magAt: [0, 0.028, 0.012] },

  smg: { parts: [B(0.05, 0.07, 0.24, 0, 0, 0, POLY), B(0.046, 0.055, 0.12, 0, 0, 0.17, DARK), C(0.011, 0.08, 0, 0, 0.27, BLUED), C(0.015, 0.04, 0, 0, 0.31, DARK), B(0.026, 0.05, 0.17, 0, -0.005, -0.2, DARK), B(0.04, 0.09, 0.02, 0, -0.015, -0.29, POLY), B(0.026, 0.01, 0.3, 0, 0.04, 0.03, BLUED), B(0.052, 0.018, 0.06, 0, 0.005, 0.02, STEEL), grip(-0.07, -0.04), ...guard(-0.035, 0)],
    sight: [0, 0.078, 0], butt: [0, -0.01, -0.3], muzzle: [0, 0, 0.33], wl: [0.035, -0.03, 0.1], wr: [-0.03, -0.02, -0.03], mag: stick(0.026, 0.17, 0.05, 0.05), magAt: [0, -0.035, 0.06], optic: 'dot' },
  drumsmg: { parts: [B(0.052, 0.062, 0.28, 0, 0.004, 0.01, BLUED), C(0.026, 0.25, 0, 0.008, 0.28, BLUED), ...[0.21, 0.25, 0.29, 0.33].map(z => X(0.008, 0.056, 0, 0.012, z, DARK)), C(0.012, 0.05, 0, 0.008, 0.43, STEEL), W(0.048, -0.14, -0.035, 0.05, 0.2, -0.03, 0.036, BIRCH), W(0.046, -0.4, -0.075, 0.12, -0.14, -0.026, 0.055, BIRCH), B(0.048, 0.125, 0.012, 0, -0.075, -0.406, STEEL), ...guard(-0.058, -0.01), ...posts(-0.09, 0.39, 0.076, 0.03)],
    sight: [0, 0.076, 0], butt: [0, -0.07, -0.41], muzzle: [0, 0.008, 0.45], wl: [0.04, -0.055, 0.17], wr: [-0.03, -0.045, -0.07], mag: [X(0.076, 0.052, 0, -0.082, 0, BLUED), X(0.022, 0.058, 0, -0.082, 0, WORN), B(0.028, 0.03, 0.044, 0, -0.008, 0, BLUED)], magAt: [0, -0.04, 0.075] },
  tubesmg: { parts: [C(0.025, 0.36, 0, 0.006, 0.05, STEEL), C(0.018, 0.1, 0, 0.006, 0.28, WORN), C(0.01, 0.07, 0, 0.006, 0.36, BLUED), X(0.009, 0.05, -0.03, 0.012, 0.03, BLUED), B(0.012, 0.012, 0.22, 0, 0.012, -0.23, STEEL), T(0.012, 0.012, 0.22, 0, -0.035, -0.23, STEEL, -0.36), B(0.035, 0.11, 0.014, 0, -0.028, -0.342, WORN), T(0.026, 0.09, 0.03, 0, -0.06, -0.06, BLUED, 0.35), B(0.036, 0.03, 0.09, 0, -0.022, 0.07, BLUED), ...guard(-0.03, -0.02), ...posts(-0.1, 0.22, 0.066, 0.025, STEEL)],
    sight: [0, 0.066, 0], butt: [0, -0.02, -0.35], muzzle: [0, 0.006, 0.4], wl: [0.04, -0.03, 0.17], wr: [-0.03, -0.02, -0.05], mag: stick(0.024, 0.2, 0.036, -0.05, WORN), magAt: [0, -0.035, 0.08] },

  rifle: { parts: [B(0.055, 0.075, 0.32, 0, 0, 0, BLUED), B(0.058, 0.064, 0.28, 0, 0.002, 0.3, POLY), ...[0.22, 0.28, 0.34, 0.4].map(z => B(0.06, 0.012, 0.018, 0, 0.004, z, DARK)), B(0.028, 0.012, 0.52, 0, 0.044, 0.12, DARK), C(0.011, 0.14, 0, 0.005, 0.5, STEEL), C(0.017, 0.06, 0, 0.005, 0.59, DARK), C(0.016, 0.12, 0, 0.012, -0.2, BLUED), W(0.045, -0.34, -0.018, 0.105, -0.17, 0, 0.055, POLY), B(0.05, 0.115, 0.022, 0, -0.018, -0.34, DARK), B(0.058, 0.014, 0.04, 0, 0.012, 0.03, STEEL), grip(-0.075, -0.06), ...guard(-0.037, -0.02)],
    sight: [0, 0.087, 0.02], butt: [0, -0.018, -0.35], muzzle: [0, 0.005, 0.62], wl: [0.04, 0.005, 0.12], wr: [-0.03, -0.02, -0.05], mag: stick(0.028, 0.15, 0.072, 0.18, POLY), magAt: [0, -0.035, 0.09], optic: 'dot' },
  heavyar: { parts: [B(0.054, 0.07, 0.3, 0, 0, 0, BLUED), B(0.056, 0.022, 0.2, 0, 0.044, -0.02, STEEL), W(0.064, 0.15, -0.012, 0.06, 0.36, -0.006, 0.05, BEECH), W(0.04, 0.15, 0.036, 0.026, 0.33, 0.034, 0.024, BEECH), C(0.009, 0.2, 0, 0.038, 0.42, BLUED), C(0.012, 0.3, 0, 0.004, 0.45, BLUED), C(0.018, 0.05, 0, 0.004, 0.62, STEEL), W(0.046, -0.38, -0.055, 0.115, -0.15, -0.004, 0.058, BEECH), B(0.05, 0.12, 0.014, 0, -0.055, -0.386, STEEL), T(0.034, 0.1, 0.046, 0, -0.072, -0.07, BEECH, 0.35), X(0.008, 0.05, -0.036, 0.018, 0.05, WORN), ...guard(-0.035, -0.02), ...posts(0.12, 0.5, 0.086, 0.015)],
    sight: [0, 0.086, 0.12], butt: [0, -0.055, -0.39], muzzle: [0, 0.004, 0.65], wl: [0.042, -0.025, 0.24], wr: [-0.03, -0.022, -0.06], mag: curve(0.03, BLUED), magAt: [0, -0.033, 0.085] },
  bullpup: { parts: [B(0.058, 0.09, 0.46, 0, -0.005, -0.09, TAN), W(0.056, 0.14, -0.005, 0.08, 0.3, 0.004, 0.05, TAN), B(0.06, 0.115, 0.025, 0, -0.015, -0.325, DARK), C(0.011, 0.14, 0, 0.005, 0.37, BLUED), C(0.017, 0.055, 0, 0.005, 0.45, DARK), B(0.03, 0.014, 0.4, 0, 0.047, 0.02, DARK), grip(-0.085, 0.07, DARK), T(0.026, 0.085, 0.03, 0, -0.07, 0.2, DARK, -0.15), B(0.01, 0.008, 0.11, 0, -0.092, 0.12, DARK), T(0.006, 0.028, 0.008, 0, -0.062, 0.105, STEEL, 0.25), X(0.008, 0.066, 0, 0.012, -0.1, STEEL)],
    sight: [0, 0.092, 0.04], butt: [0, -0.015, -0.34], muzzle: [0, 0.005, 0.48], wl: [0.038, -0.05, 0.19], wr: [-0.03, -0.035, 0.08], mag: stick(0.028, 0.14, 0.066, 0.16, DARK), magAt: [0, -0.045, -0.14], optic: 'dot' },
  carbine: { parts: [B(0.046, 0.05, 0.24, 0, 0.022, 0.02, BLUED), W(0.052, -0.14, -0.022, 0.05, 0.38, -0.012, 0.042, WALNUT), W(0.048, -0.42, -0.085, 0.13, -0.14, -0.018, 0.058, WALNUT), B(0.05, 0.134, 0.012, 0, -0.085, -0.426, STEEL), W(0.042, 0.16, 0.026, 0.024, 0.4, 0.024, 0.02, WALNUT), C(0.011, 0.32, 0, 0.012, 0.52, BLUED), C(0.008, 0.2, 0, -0.014, 0.5, BLUED), B(0.058, 0.022, 0.016, 0, 0.006, 0.39, STEEL), X(0.007, 0.052, -0.012, 0.03, 0.08, WORN), ...guard(-0.048, -0.03), ...posts(-0.06, 0.66, 0.076, 0.03)],
    sight: [0, 0.076, -0.06], butt: [0, -0.085, -0.43], muzzle: [0, 0.012, 0.69], wl: [0.042, -0.035, 0.2], wr: [-0.032, -0.035, -0.09], mag: [C(0.008, 0.06, 0.008, 0, 0, BRASS), C(0.008, 0.06, -0.008, 0.012, 0, BRASS), B(0.03, 0.03, 0.014, 0, 0.008, -0.026, STEEL)], magAt: [0, 0.025, 0.04] },
  boltrifle: { parts: [C(0.022, 0.2, 0, 0.02, 0.01, BLUED), C(0.012, 0.62, 0, 0.018, 0.4, BLUED), W(0.05, -0.14, -0.02, 0.055, 0.56, -0.004, 0.034, WALNUT), W(0.048, -0.43, -0.09, 0.14, -0.14, -0.018, 0.06, WALNUT), B(0.05, 0.142, 0.012, 0, -0.09, -0.436, STEEL), W(0.036, 0.14, 0.032, 0.02, 0.52, 0.03, 0.018, WALNUT), B(0.056, 0.05, 0.016, 0, 0.006, 0.4, STEEL), B(0.044, 0.04, 0.016, 0, 0.012, 0.55, STEEL), ...boltArm(-0.06, 0.028), B(0.028, 0.03, 0.08, 0, -0.055, 0.04, BLUED), ...guard(-0.05, -0.035), ...posts(0.11, 0.69, 0.072, 0.028)],
    sight: [0, 0.072, 0.11], butt: [0, -0.09, -0.44], muzzle: [0, 0.018, 0.72], wl: [0.042, -0.035, 0.24], wr: [-0.032, -0.035, -0.09], mag: [C(0.007, 0.06, 0, 0, 0, BRASS), C(0.007, 0.06, 0, 0.016, 0, BRASS), C(0.007, 0.06, 0, 0.032, 0, BRASS), B(0.012, 0.05, 0.008, 0, 0.016, -0.03, STEEL)], magAt: [0, 0.028, 0.03] },
  dmr: { parts: [B(0.055, 0.072, 0.32, 0, 0, 0, SAND), B(0.052, 0.058, 0.3, 0, 0.004, 0.31, SAND), C(0.012, 0.24, 0, 0.006, 0.58, BLUED), C(0.02, 0.09, 0, 0.006, 0.73, DARK), W(0.046, -0.38, -0.025, 0.12, -0.16, -0.004, 0.06, SAND), B(0.05, 0.13, 0.022, 0, -0.025, -0.385, DARK), B(0.03, 0.03, 0.1, 0, 0.042, -0.24, DARK), grip(-0.075, -0.06), ...guard(-0.037, -0.02), ...scope(0.09, 0.02, 0.18, 0.019)],
    sight: [0, 0.09, 0.02], butt: [0, -0.025, -0.4], muzzle: [0, 0.006, 0.78], wl: [0.04, -0.02, 0.22], wr: [-0.03, -0.022, -0.06], mag: stick(0.03, 0.12, 0.075, 0.08), magAt: [0, -0.033, 0.075] },

  shotgun: { parts: [B(0.05, 0.07, 0.24, 0, 0, 0, BLUED), C(0.014, 0.56, 0, 0.015, 0.4, BLUED), C(0.012, 0.42, 0, -0.022, 0.33, STEEL), W(0.056, 0.22, -0.024, 0.052, 0.38, -0.024, 0.048, WALNUT), ...[0.25, 0.29, 0.33].map(z => B(0.058, 0.006, 0.012, 0, -0.024, z, DARK)), W(0.045, -0.4, -0.06, 0.125, -0.11, -0.012, 0.06, WALNUT), B(0.048, 0.128, 0.014, 0, -0.06, -0.405, DARK), grip(-0.07, -0.06, WALNUT), ...guard(-0.035, -0.02), B(0.006, 0.014, 0.006, 0, 0.033, 0.66, BONE)],
    sight: [0, 0.04, 0.05], butt: [0, -0.06, -0.41], muzzle: [0, 0.015, 0.68], wl: [0.04, -0.045, 0.3], wr: [-0.03, -0.03, -0.05], mag: [C(0.011, 0.055, 0, 0, 0, { c: 0xa8261c }), C(0.012, 0.014, 0, 0, -0.034, BRASS)], magAt: [0, -0.02, 0.05] },
  double: { parts: [C(0.015, 0.56, 0.016, 0.016, 0.36, BLUED), C(0.015, 0.56, -0.016, 0.016, 0.36, BLUED), B(0.01, 0.008, 0.56, 0, 0.033, 0.36, BLUED), B(0.062, 0.066, 0.14, 0, 0, 0.01, WORN), W(0.058, 0.08, -0.018, 0.036, 0.3, -0.008, 0.026, WALNUT), W(0.046, -0.42, -0.072, 0.135, -0.06, -0.008, 0.055, WALNUT), B(0.048, 0.138, 0.012, 0, -0.072, -0.426, DARK), T(0.01, 0.03, 0.012, 0.016, 0.045, -0.055, BLUED, -0.6), T(0.01, 0.03, 0.012, -0.016, 0.045, -0.055, BLUED, -0.6), ...guard(-0.033, -0.01), B(0.006, 0.01, 0.006, 0, 0.042, 0.63, BRASS)],
    sight: [0, 0.047, 0], butt: [0, -0.072, -0.43], muzzle: [0, 0.016, 0.65], wl: [0.042, -0.035, 0.2], wr: [-0.03, -0.035, -0.08], mag: [C(0.012, 0.06, 0.016, 0, 0, { c: 0xa8261c }), C(0.012, 0.06, -0.016, 0, 0, { c: 0xa8261c })], magAt: [0, 0.016, 0.06] },
  autoshot: { parts: [B(0.062, 0.085, 0.34, 0, 0, 0, WOODS), C(0.017, 0.3, 0, 0.012, 0.32, DARK), B(0.058, 0.055, 0.2, 0, -0.008, 0.27, POLY), ...[0.21, 0.25, 0.29, 0.33].map(z => B(0.06, 0.02, 0.014, 0, -0.008, z, DARK)), C(0.026, 0.06, 0, 0.012, 0.49, BLUED), B(0.03, 0.012, 0.36, 0, 0.05, 0.04, DARK), W(0.048, -0.36, -0.022, 0.12, -0.17, -0.004, 0.065, POLY), B(0.052, 0.128, 0.022, 0, -0.022, -0.365, DARK), grip(-0.08, -0.06), ...guard(-0.043, -0.02)],
    sight: [0, 0.092, 0.02], butt: [0, -0.022, -0.38], muzzle: [0, 0.012, 0.53], wl: [0.042, -0.035, 0.26], wr: [-0.03, -0.025, -0.05], mag: stick(0.04, 0.13, 0.085, 0.1, POLY), magAt: [0, -0.042, 0.085], optic: 'dot' },

  lmg: { parts: [B(0.066, 0.09, 0.36, 0, 0, 0, OLIVE), B(0.07, 0.022, 0.18, 0, 0.055, 0.02, BLUED), C(0.016, 0.4, 0, 0.01, 0.38, BLUED), C(0.022, 0.06, 0, 0.01, 0.6, DARK), B(0.06, 0.045, 0.16, 0, -0.016, 0.27, POLY), B(0.012, 0.03, 0.12, 0, 0.07, 0.24, BLUED), B(0.012, 0.012, 0.12, 0, 0.09, 0.24, DARK), T(0.012, 0.012, 0.24, 0.022, -0.035, 0.45, STEEL, -0.08), T(0.012, 0.012, 0.24, -0.022, -0.035, 0.45, STEEL, -0.08), W(0.05, -0.38, -0.028, 0.125, -0.18, -0.004, 0.07, POLY), B(0.055, 0.135, 0.022, 0, -0.028, -0.385, DARK), grip(-0.085, -0.07), ...guard(-0.047, -0.03)],
    sight: [0, 0.108, 0.02], butt: [0, -0.028, -0.4], muzzle: [0, 0.01, 0.64], wl: [0.045, -0.035, 0.26], wr: [-0.03, -0.03, -0.06], mag: [B(0.1, 0.11, 0.11, 0.03, -0.06, 0, OLIVE), B(0.104, 0.012, 0.114, 0.03, -0.01, 0, DARK), ...[0, 1, 2].map(k => C(0.007, 0.05, 0.048, 0.006 + k * 0.014, 0, BRASS))], magAt: [0, -0.042, 0.08], optic: 'dot' },
  oldlmg: { parts: [B(0.05, 0.07, 0.3, 0, 0, 0, BLUED), C(0.031, 0.44, 0, 0.008, 0.37, STEEL), C(0.036, 0.05, 0, 0.008, 0.6, STEEL, 0.031), C(0.012, 0.05, 0, 0.008, 0.645, BLUED), C(0.01, 0.4, 0, -0.03, 0.35, BLUED), W(0.048, -0.4, -0.075, 0.13, -0.14, -0.006, 0.06, BEECH), B(0.05, 0.132, 0.012, 0, -0.075, -0.406, STEEL), grip(-0.075, -0.07, BEECH), W(0.052, 0.1, -0.035, 0.035, 0.24, -0.032, 0.03, BEECH), T(0.01, 0.2, 0.01, 0.045, -0.085, 0.5, STEEL, -0.5), T(0.01, 0.2, 0.01, -0.045, -0.085, 0.5, STEEL, -0.5), ...guard(-0.037, -0.035), ...posts(-0.14, 0.58, 0.096, 0.03)],
    sight: [0, 0.096, -0.14], butt: [0, -0.075, -0.41], muzzle: [0, 0.008, 0.67], wl: [0.045, -0.05, 0.19], wr: [-0.03, -0.03, -0.08], mag: [[new THREE.CylinderGeometry(0.098, 0.098, 0.032, 16), [0, 0.022, 0], BLUED], [new THREE.CylinderGeometry(0.03, 0.03, 0.044, 8), [0, 0.026, 0], WORN], ...[0, 1, 2, 3].map(k => [box(0.19, 0.006, 0.012).rotateY(k * Math.PI / 4), [0, 0.04, 0], STEEL])], magAt: [0, 0.038, 0.06], up: true },

  sniper: { parts: [B(0.055, 0.075, 0.32, 0, 0, 0, WOODS), C(0.013, 0.6, 0, 0.005, 0.46, BLUED), C(0.02, 0.07, 0, 0.005, 0.78, DARK), W(0.058, 0.15, -0.012, 0.05, 0.4, -0.006, 0.034, WOODS), W(0.05, -0.43, -0.03, 0.13, -0.13, -0.012, 0.06, WOODS), B(0.045, 0.028, 0.14, 0, 0.038, -0.26, DARK), B(0.055, 0.13, 0.025, 0, -0.03, -0.43, DARK), grip(-0.075, -0.06, DARK), ...guard(-0.037, -0.02), ...boltArm(-0.06), ...scope(0.09, 0.025, 0.26, 0.02)],
    sight: [0, 0.09, 0.02], butt: [0, -0.025, -0.44], muzzle: [0, 0.005, 0.8], wl: [0.04, -0.035, 0.22], wr: [-0.03, -0.025, -0.06], mag: stick(0.03, 0.08, 0.07, 0), magAt: [0, -0.035, 0.06] },
  heavysniper: { parts: [B(0.07, 0.095, 0.42, 0, 0, 0.02, SAND), C(0.022, 0.62, 0, 0.012, 0.54, BLUED), B(0.075, 0.05, 0.11, 0, 0.012, 0.9, DARK), B(0.09, 0.014, 0.03, 0, 0.012, 0.88, STEEL), B(0.09, 0.014, 0.03, 0, 0.012, 0.93, STEEL), T(0.014, 0.014, 0.3, 0.035, -0.04, 0.4, STEEL, -0.1), T(0.014, 0.014, 0.3, -0.035, -0.04, 0.4, STEEL, -0.1), B(0.03, 0.03, 0.2, 0, 0.012, -0.29, BLUED), B(0.03, 0.03, 0.2, 0, -0.07, -0.29, BLUED), B(0.062, 0.16, 0.045, 0, -0.03, -0.41, DARK), grip(-0.09, -0.08, DARK), ...guard(-0.052, -0.04), ...boltArm(-0.08, 0.025), ...scope(0.11, 0.05, 0.3, 0.026)],
    sight: [0, 0.11, 0.04], butt: [0, -0.03, -0.43], muzzle: [0, 0.012, 0.97], wl: [0.048, -0.045, 0.2], wr: [-0.032, -0.035, -0.08], mag: stick(0.045, 0.1, 0.1, 0, DARK), magAt: [0, -0.045, 0.09] },

  launcher: { parts: [C(0.056, 1.1, 0, 0.02, 0.2, OLIVE), C(0.068, 0.1, 0, 0.02, -0.33, DARK), C(0.064, 0.07, 0, 0.02, 0.74, DARK), B(0.01, 0.06, 0.01, 0, 0.1, 0.62, DARK), B(0.026, 0.01, 0.01, 0, 0.128, 0.62, DARK), grip(-0.075, -0.02), grip(-0.075, 0.28)],
    sight: [0, 0.16, 0.1], butt: [0, 0.02, -0.38], muzzle: [0, 0.02, 0.8], wl: [0.03, -0.1, 0.28], wr: [-0.03, -0.1, -0.02], mag: stick(0.09, 0.09, 0.2, 0, DARK), magAt: [0, 0.065, 0.86] }, // the mag is the rocket's head, out of the front
};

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
export function makeGun(kind) {
  const m = MODELS[kind], s = m.sight, V = THREE.Vector3;
  if (!geos.has(kind)) {
    const parts = [...m.parts];
    if (m.optic === 'dot') parts.push(B(0.024, 0.02, 0.05, 0, s[1] - 0.03, s[2], DARK), B(0.046, 0.006, 0.07, 0, s[1] + 0.021, s[2], DARK), B(0.046, 0.006, 0.07, 0, s[1] - 0.021, s[2], DARK), B(0.006, 0.042, 0.07, 0.021, s[1], s[2], DARK), B(0.006, 0.042, 0.07, -0.021, s[1], s[2], DARK));
    geos.set(kind, [geometry(parts), geometry(m.mag)]);
  }
  const [g, mg] = geos.get(kind), obj = new THREE.Mesh(g, MATS), mag = new THREE.Mesh(mg, MATS);
  mag.position.fromArray(m.magAt); obj.add(mag);
  if (m.optic === 'dot') { const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0016, 8), DOT); dot.position.set(0, s[1], s[2] + 0.034); obj.add(dot); }
  obj.castShadow = mag.castShadow = true;
  return { obj, mag, kind, up: m.up ? -1 : 1, sight: new V(...s), butt: new V(...m.butt), muzzle: new V(...m.muzzle), wrist: [new V(...m.wl), new V(...m.wr)], magAt: new V(...m.magAt) };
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
const BAND = { subsonic: 0x4f8a4a, piercing: 0x3f78c8, burning: 0xd8481c };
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
const worn = {}, TAPE = { c: 0xb89a5a };
export function dress(gun, att) { // puts what is fitted onto a gun from makeGun, and takes off what is not
  const key = att ? Object.values(att).join() : '';
  if ((gun.on ?? '') === key) return gun;
  gun.on = key; gun.extra?.removeFromParent(); gun.drum?.removeFromParent(); gun.extra = gun.drum = null; gun.mag.scale.y = 1;
  const m = MODELS[gun.kind], s = m.sight, z = m.muzzle;
  gun.sight.set(...s); gun.muzzle.set(...z); gun.wrist[0].set(...m.wl);
  if (!key) return gun;
  const parts = [], dots = [], zoom = PARTS[att.sight]?.zoom;
  if (att.sight === 'dot') {
    const y = s[1] + 0.032;
    parts.push(B(0.026, 0.026, 0.05, 0, y - 0.03, s[2], DARK), B(0.046, 0.006, 0.05, 0, y + 0.02, s[2], DARK), B(0.006, 0.042, 0.05, 0.022, y, s[2], DARK), B(0.006, 0.042, 0.05, -0.022, y, s[2], DARK));
    gun.sight.y = y; dots.push([y, s[2] + 0.024]);
  }
  if (att.sight === 'holo') { // a squat box with a wide window
    const y = s[1] + 0.036;
    parts.push(B(0.052, 0.022, 0.1, 0, y - 0.032, s[2], TAN), B(0.06, 0.008, 0.036, 0, y + 0.026, s[2] + 0.024, TAN), B(0.008, 0.052, 0.036, 0.027, y, s[2] + 0.024, TAN), B(0.008, 0.052, 0.036, -0.027, y, s[2] + 0.024, TAN));
    gun.sight.y = y; dots.push([y, s[2] + 0.044]);
  }
  if (zoom) { const y = s[1] + 0.04; parts.push(...scope(y, s[2], 0.07 + zoom * 0.022, 0.016 + zoom * 0.0022)); gun.sight.y = y; }
  if (att.grip === 'grip') parts.push(B(0.03, 0.09, 0.032, 0, m.wl[1] - 0.035, m.wl[2] + 0.02, DARK), B(0.036, 0.012, 0.038, 0, m.wl[1] - 0.084, m.wl[2] + 0.02, POLY));
  if (att.grip === 'anglegrip') parts.push(T(0.032, 0.03, 0.12, 0, m.wl[1] - 0.012, m.wl[2] + 0.02, TAN, 0.5));
  if (att.grip === 'stock') parts.push(B(0.05, 0.11, 0.1, 0, m.butt[1], m.butt[2] + 0.05, TAN), B(0.056, 0.13, 0.022, 0, m.butt[1], m.butt[2], DARK));
  const tip = (len, ...add) => { parts.push(...add); gun.muzzle.z += len; };
  if (att.muzzle === 'silencer') tip(0.17, C(0.022, 0.17, 0, z[1], z[2] + 0.08, DARK));
  if (att.muzzle === 'comp') tip(0.07, B(0.038, 0.038, 0.07, 0, z[1], z[2] + 0.03, STEEL), B(0.042, 0.008, 0.012, 0, z[1] + 0.018, z[2] + 0.02, DARK), B(0.042, 0.008, 0.012, 0, z[1] + 0.018, z[2] + 0.046, DARK));
  if (att.muzzle === 'flashhider') tip(0.09, C(0.014, 0.05, 0, z[1], z[2] + 0.02, BLUED), ...[[0.011, 0], [-0.011, 0], [0, 0.011], [0, -0.011]].map(([x, y]) => B(0.006, 0.006, 0.055, x, z[1] + y, z[2] + 0.065, BLUED)));
  if (att.mag === 'extmag') gun.mag.scale.y = 1.45;
  if (att.mag === 'quickmag') parts.push(B(0.038, 0.022, 0.082, 0, m.magAt[1] - 0.045, m.magAt[2] + 0.004, TAPE));
  if (att.mag === 'drum') { // hung on the magazine, so it leaves with it at a reload
    gun.drum = new THREE.Mesh(worn.drum ??= geometry([X(0.068, 0.062, 0, -0.1, 0.012, DARK), X(0.022, 0.068, 0, -0.1, 0.012, STEEL)]), MATS); gun.drum.castShadow = true; gun.mag.add(gun.drum);
  }
  if (att.ammo) parts.push(B(0.074, 0.016, 0.022, 0, m.magAt[1] + 0.03, m.magAt[2], { c: BAND[att.ammo] }));
  if (parts.length) {
    gun.extra = new THREE.Mesh(worn[gun.kind + key] ??= geometry(parts), MATS); gun.extra.castShadow = true; gun.obj.add(gun.extra);
    for (const [y, dz] of dots) { const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0016, 8), DOT); dot.position.set(0, y, dz); gun.extra.add(dot); }
  }
  if (att.dual === 'both') { // the second gun, the same as the first, and the left hand on its grip
    const two = dress(makeGun(gun.kind), { ...att, dual: 'one' }).obj;
    two.position.set(TWIN, 0, -0.04); (gun.extra ??= gun.obj.add(new THREE.Group()).children.at(-1)).add(two);
    gun.wrist[0].set(TWIN - m.wr[0], m.wr[1], m.wr[2]);
  }
  return gun;
}

// Close weapons, one system for every mode: their numbers, looks, swings and sounds, and what Pan mode throws.
import * as THREE from '../../vendor/three.js';
import { GUNS, MODELS, B, C } from './guns.js';

const IRON = { c: 0x2c2e31, s: 1 }, EDGE = { c: 0xc4cbd2, s: 1 }, STEEL = { c: 0x7d858e, s: 1 }, RED = { c: 0x8c2f28 }, TAPE = { c: 0x1f2123 }, HANDLE = { c: 0x6a4526, g: 1 };
const CLAY = { c: 0x9c4a32 }, MORTAR = { c: 0xb9ab97 }, STONE = { c: 0x77746c }, STONE2 = { c: 0x5f5c55 };

// reach in metres, rate: seconds between blows, swing: how the arms go, sound: what a hit sounds like
const held = (name, dmg, range, rate, swing, sound, rank, loot) => ({ name, cls: 'melee', melee: true, sidearm: true, dmg, range, rate, swing, sound, rank, loot, mag: 1, reload: 1, spread: 0, ads: 0, kick: 0, side: 0, flash: 0, smoke: 0 });
Object.assign(GUNS, {
  knife: held('Field Knife', 36, 1.8, 0.36, 'stab', 'stab', 1, 5),
  machete: held('Reed Machete', 56, 2.4, 0.56, 'slash', 'chop', 2.5, 4),
  crowbar: held('Yard Crowbar', 48, 2.5, 0.6, 'chop', 'thunk', 2, 4),
  pan: held('Skillet', 52, 2.2, 0.65, 'slash', 'clang', 2.2, 3),
  cleaver: held('Bone Cleaver', 105, 2.8, 1.15, 'chop', 'chop', 3, 1.5),
  brick: held('Brick', 42, 1.9, 0.55, 'chop', 'thunk', 1.5, 4),
  rock: held('Rock', 32, 1.8, 0.42, 'chop', 'thunk', 1, 4),
});
export const BLADES = ['knife', 'machete', 'crowbar', 'pan', 'cleaver']; // what lies about in ordinary matches
export const pickBlade = () => { let t = Math.random() * BLADES.reduce((n, k) => n + GUNS[k].loot, 0); for (const k of BLADES) if ((t -= GUNS[k].loot) < 0) return k; return 'knife'; };

const nothing = [B(0.004, 0.004, 0.004, 0, 0, 0, IRON)];
const flat = (r, r2, h, y, z, m) => [new THREE.CylinderGeometry(r, r2, h, 14), [0, y, z], m]; // the pan itself, facing up
const look = (parts, z) => ({ parts, sight: [0, 0.06, 0], butt: [0, 0, -0.4], muzzle: [0, 0.03, z], wl: [0.03, -0.05, -0.04], wr: [-0.025, -0.03, -0.05], mag: nothing, magAt: [0, 0, 0] });
const grip = (m = HANDLE) => B(0.032, 0.036, 0.17, 0, 0, -0.01, m);
Object.assign(MODELS, {
  knife: look([grip(TAPE), B(0.012, 0.07, 0.018, 0, 0.004, 0.085, IRON), B(0.008, 0.038, 0.16, 0, 0.006, 0.17, STEEL), B(0.004, 0.012, 0.15, 0, -0.016, 0.165, EDGE)], 0.26),
  machete: look([grip(TAPE), B(0.014, 0.06, 0.02, 0, 0, 0.085, IRON), B(0.008, 0.06, 0.34, 0, 0.012, 0.26, STEEL), B(0.008, 0.085, 0.16, 0, 0.022, 0.45, STEEL), B(0.004, 0.016, 0.44, 0, -0.022, 0.31, EDGE)], 0.54),
  crowbar: look([C(0.016, 0.62, 0, 0, 0.22, RED), B(0.028, 0.09, 0.03, 0, 0.04, 0.53, RED), B(0.026, 0.022, 0.08, 0, 0.082, 0.5, RED), B(0.034, 0.01, 0.05, 0, 0, -0.11, IRON), C(0.019, 0.17, 0, 0, -0.01, TAPE)], 0.57),
  pan: look([B(0.028, 0.02, 0.2, 0, 0, 0, HANDLE), B(0.03, 0.008, 0.06, 0, 0.004, 0.13, IRON), flat(0.14, 0.11, 0.035, 0.01, 0.29, IRON), flat(0.125, 0.125, 0.004, 0.029, 0.29, { c: 0x45484c, s: 1 })], 0.43),
  // as long and tall as a butcher's bone saw: a deep blade, a heavy spine, the edge and the hanging hole
  cleaver: look([B(0.042, 0.046, 0.24, 0, 0, -0.02, HANDLE), B(0.05, 0.056, 0.03, 0, 0, -0.15, IRON), B(0.022, 0.09, 0.05, 0, 0.01, 0.12, IRON),
    B(0.014, 0.22, 0.56, 0, 0.055, 0.42, STEEL), B(0.03, 0.035, 0.57, 0, 0.175, 0.42, IRON), B(0.006, 0.05, 0.56, 0, -0.08, 0.42, EDGE), B(0.018, 0.045, 0.045, 0, 0.11, 0.63, TAPE), B(0.016, 0.03, 0.12, 0, 0.02, 0.5, RED)], 0.7),
  brick: look([B(0.11, 0.075, 0.23, 0, 0.01, 0.04, CLAY), B(0.112, 0.012, 0.09, 0, 0.049, 0.06, MORTAR)], 0.16),
  rock: look([B(0.1, 0.09, 0.11, 0, 0.01, 0.03, STONE), B(0.08, 0.11, 0.07, 0.01, 0.02, 0.04, STONE2), B(0.12, 0.06, 0.08, -0.01, 0, 0.02, STONE)], 0.1),
});

// ---------- sounds, made from sines and noise the first time one is needed ----------
const SOUNDS = {
  clang: [0.7, (t, n) => [410, 1130, 1870, 2630].reduce((v, f, i) => v + Math.sin(6.283 * f * t) * Math.exp(-t * (5 + i * 3)), 0) * 0.2 + n * Math.exp(-t * 90) * 0.4],
  chop: [0.28, (t, n) => Math.sin(6.283 * (130 - 160 * t) * t) * Math.exp(-t * 16) * 0.6 + n * (Math.exp(-t * 45) * 0.45 + Math.sin(6.283 * 38 * t) ** 8 * Math.exp(-t * 14) * 0.3)],
  thunk: [0.22, (t, n) => Math.sin(6.283 * 170 * t) * Math.exp(-t * 26) * 0.7 + Math.sin(6.283 * 760 * t) * Math.exp(-t * 60) * 0.2 + n * Math.exp(-t * 120) * 0.3],
  stab: [0.16, (t, n) => n * Math.sin(Math.PI * Math.min(1, t / 0.09)) * Math.exp(-t * 22) * 0.8 + Math.sin(6.283 * 90 * t) * Math.exp(-t * 30) * 0.4],
  whoosh: [0.3, (t, n) => n * Math.sin(Math.PI * t / 0.3) ** 3 * 0.55],
};
export function meleeSound(name, rate) { // one sound as samples
  const [dur, f] = SOUNDS[name], out = new Float32Array(Math.ceil(dur * rate));
  let low = 0;
  for (let i = 0; i < out.length; i++) { low += (Math.random() * 2 - 1 - low) * (name === 'whoosh' ? 0.12 : 0.55); out[i] = Math.max(-0.95, Math.min(0.95, f(i / rate, name === 'whoosh' ? low * 3 : low))); }
  return out;
}
export function loadSounds(fx) { // into the same place the other sounds are, once audio is running
  const S = fx.sound;
  if (!S?.buf || S.buf.whoosh) return;
  for (const name in SOUNDS) { const d = meleeSound(name, S.ac.sampleRate), b = S.ac.createBuffer(1, d.length, S.ac.sampleRate); b.copyToChannel(d, 0); S.buf[name] = b; }
}

// ---------- Pan mode's throwables ----------
const lambert = color => new THREE.MeshLambertMaterial({ color, flatShading: true });
let made = null;
function thrownMesh(k) {
  made ??= {
    rock: [new THREE.DodecahedronGeometry(0.1), lambert(0x77746c)], brick: [new THREE.BoxGeometry(0.11, 0.075, 0.23), lambert(0x9c4a32)],
    pan: [new THREE.CylinderGeometry(0.15, 0.12, 0.045, 14), lambert(0x2c2e31)], handle: [new THREE.BoxGeometry(0.03, 0.025, 0.24).translate(0, 0, -0.25), lambert(0x6a4526)],
  };
  const g = new THREE.Group();
  g.add(new THREE.Mesh(...made[k]));
  if (k === 'pan') g.add(new THREE.Mesh(...made.handle));
  return g;
}
// what flies: it hurts what it meets, then lies there to be picked up again
export const THROWN = {
  rock: { name: 'Rock', thrown: true, dmg: 40, fuse: 5, max: 8, mesh: () => thrownMesh('rock') },
  brick: { name: 'Brick', thrown: true, dmg: 58, fuse: 5, max: 5, mesh: () => thrownMesh('brick') },
  pan: { name: 'Flying pan', thrown: true, dmg: 85, fuse: 5, max: 3, mesh: () => thrownMesh('pan') },
};

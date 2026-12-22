// Close weapons, one system for every mode: their numbers, looks, swings and sounds, and what Pan mode throws.
import * as THREE from '../../vendor/three.js';
import { GUNS, MODELS, makeGun } from './guns.js';
import { side, prism, lathe, strap, mold, slots, screw, rect, box, paint, BLUED, PARK, BLACK, BRASS, WORN, EDGED, IRON, RED, RUBBER, DARK, WALNUT, BEECH, CANVAS, LEATHER, CLAY, MORTAR, STONE, STONE2 } from './gunkit.js';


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

// a broken lump: a ball roughened all over, with flat faces knocked off it
const rough = (x, y, z) => Math.sin(x * 91 + z * 57) * Math.cos(y * 83 - x * 37) + 0.55 * Math.sin(y * 171 + z * 143) * Math.cos(x * 197) + 0.3 * Math.sin(x * 433 - y * 389 + z * 307);
function lumps(rx, ry, rz, x, y, z, seed) {
  return lod => {
    const g = new THREE.SphereGeometry(1, [28, 10, 6][lod], [20, 7, 4][lod]), p = g.attributes.position, v = new THREE.Vector3();
    const cuts = [...Array(9)].map((_, i) => [new THREE.Vector3(Math.sin(i * 2.4 + seed), Math.cos(i * 4.1 + seed * 2), Math.sin(i * 5.7 + seed * 3)).normalize(), 0.7 + 0.2 * Math.abs(Math.sin(i * 9.3 + seed))]);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      for (const [n, d] of cuts) { const over = v.dot(n) - d; if (over > 0) v.addScaledVector(n, -over * 0.93); }
      v.multiplyScalar(1 + 0.11 * rough(v.x * 0.05 + seed, v.y * 0.05, v.z * 0.05));
      p.setXYZ(i, x + v.x * rx, y + v.y * ry, z + v.z * rz);
    }
    g.computeVertexNormals();
    return g;
  };
}
function brickBody(lod) { // square, but chipped at its corners and worn at its edges
  const g = new THREE.BoxGeometry(0.11, 0.074, 0.23, ...[[10, 7, 18], [4, 3, 6], [1, 1, 1]][lod]), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const corner = Math.sign(v.x) * Math.sign(v.z), chip = (corner > 0 ? 0.2 : 0.212) - (Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z));
    if (chip < 0) v.multiplyScalar(1 + chip / v.length());
    const edges = (Math.abs(v.x) > 0.052) + (Math.abs(v.y) > 0.035) + (Math.abs(v.z) > 0.112), k = 0.0012 * rough(v.x, v.y, v.z) - (edges > 1 ? 0.0035 : 0);
    p.setXYZ(i, v.x + Math.sign(v.x) * k, v.y + Math.sign(v.y) * k + 0.01, v.z + Math.sign(v.z) * k + 0.04);
  }
  g.computeVertexNormals();
  return g;
}

// the close weapons, in the same parts the guns are made of
const look = (parts, z) => ({ parts: parts.flat(9), sight: [0, 0.06, 0], butt: [0, 0, -0.4], muzzle: [0, 0.03, z], wl: [0.03, -0.05, -0.04], wr: [-0.025, -0.03, -0.05], mag: [], magAt: [0, 0, 0] });
const haft = (m, z0 = -0.095, z1 = 0.075) => [ // a handle with swells for the fingers, its scales pinned through
  prism([[z0, -0.022], [z0 + 0.012, -0.024], [z0 + 0.04, -0.017], [z0 + 0.07, -0.022], [z0 + 0.1, -0.017], [z0 + 0.13, -0.02], [z1, -0.018], [z1, 0.018], [z0 + 0.03, 0.019], [z0, 0.016]], 0.028, m, { b: 0.01, k: 3 }),
  [z0 + 0.035, z0 + 0.085, z0 + 0.135].map(z => screw(0, z, 0.0285, 0.0042, BRASS))];
const blade = (spine, edge, w) => [prism([...spine, ...[...edge].reverse()], w, WORN, { b: w * 0.3 }), // the edge is ground bright
  prism([...edge, ...edge.slice(0, -1).reverse().map(([z, y]) => [z, y + 0.01])], w * 0.55, EDGED, { b: w * 0.2 })];
const HOOK = [[0.43, -0.014], [0.462, -0.014], [0.47, 0.006], [0.5, 0.02], [0.522, 0.05], [0.522, 0.078], [0.508, 0.092], [0.466, 0.094], [0.442, 0.08], [0.47, 0.08], [0.495, 0.074], [0.496, 0.052], [0.478, 0.03], [0.45, 0.016], [0.43, 0.016]];
Object.assign(MODELS, {
  knife: look([haft(RUBBER), prism(rect(0.075, 0.09, -0.032, 0.034), 0.02, BLUED, { b: 0.004 }), prism([[-0.108, -0.018], [-0.095, -0.022], [-0.095, 0.016], [-0.108, 0.012]], 0.03, PARK, { b: 0.006 }),
    blade([[0.09, 0.022], [0.19, 0.022], [0.262, 0.004]], [[0.09, -0.018], [0.2, -0.019], [0.235, -0.012], [0.262, 0.004]], 0.007),
    box(0.0076, 0.005, 0.095, 0, 0.01, 0.145, BLACK, { b: 0.001 }), slots(6, 0.1, 0.008, 0.023, 0.004, 0.007, 0.004), strap([[0, 0.0, -0.11], [0.008, -0.03, -0.14], [0.01, -0.06, -0.12]], 0.008, 0.002, CANVAS)], 0.26),
  machete: look([haft(RUBBER), prism(rect(0.075, 0.088, -0.03, 0.03), 0.018, BLACK, { b: 0.004 }),
    blade([[0.088, 0.02], [0.3, 0.036], [0.46, 0.06], [0.52, 0.052], [0.545, 0.02]], [[0.088, -0.016], [0.25, -0.022], [0.4, -0.034], [0.48, -0.03], [0.545, 0.02]], 0.007),
    [0.11, 0.14].map(z => screw(0.004, z, 0.007, 0.005)), strap([[0, 0.0, -0.1], [0.012, -0.05, -0.13], [0.014, -0.08, -0.1]], 0.012, 0.002, CANVAS)], 0.54),
  crowbar: look([lathe([[-0.11, 0], [-0.11, 0.012], [-0.1, 0.0155], [0.46, 0.0155]], RED, { sides: 8 }), prism([[-0.108, -0.011], [-0.11, 0.011], [-0.17, -0.002], [-0.172, -0.012]], 0.028, WORN, { b: 0.005 }),
    prism(HOOK, 0.024, RED, { b: 0.006, k: 2 }), prism([[0.442, 0.08], [0.47, 0.08], [0.466, 0.094], [0.43, 0.082], [0.415, 0.068]], 0.022, WORN, { b: 0.004 }),
    box(0.006, 0.004, 0.02, 0, 0.082, 0.45, DARK, { a: -0.5 }), [-0.075, -0.04, -0.005, 0.03].map(z => lathe([[z, 0.0155], [z + 0.003, 0.0185], [z + 0.03, 0.0185], [z + 0.033, 0.0155]], paint(RUBBER, 0x303030)))], 0.57),
  pan: look([haft(WALNUT), prism([[0.07, -0.008], [0.1, -0.006], [0.162, 0.006], [0.162, 0.022], [0.098, 0.01], [0.07, 0.008]], 0.026, IRON, { b: 0.004 }), [0.085, 0.14].map(z => screw(0.004, z, 0.027)),
    lathe([[0.01, 0], [0.01, 0.108], [0.016, 0.118], [0.046, 0.14], [0.046, 0.146], [0.04, 0.146], [0.022, 0.116], [0.017, 0.106], [0.017, 0]].map(([y, r]) => [y - 0.016, r]), IRON, { z: 0.29, axis: 'y', sides: 36 }),
    lathe([[0.0016, 0.1], [0.0022, 0]], paint(IRON, 0x24262a), { z: 0.29, axis: 'y', sides: 36 }), lathe([[-0.009, 0.07], [-0.008, 0.064]], BLACK, { z: 0.29, axis: 'y', sides: 36 }),
    lathe([[-0.015, 0.0045], [-0.001, 0.0045]], DARK, { z: -0.075, axis: 'x' }), strap([[0, 0, -0.09], [0.004, -0.02, -0.13], [0.006, -0.05, -0.115]], 0.006, 0.002, LEATHER)], 0.43),
  // as long and tall as a butcher's bone saw: a deep blade, a heavy spine, the edge and the hanging hole
  cleaver: look([haft(BEECH, -0.14, 0.1), lathe([[-0.16, 0], [-0.156, 0.026], [-0.14, 0.024]], IRON), prism(rect(0.1, 0.14, -0.035, 0.055), 0.022, IRON, { b: 0.005 }),
    prism([[0.135, -0.055], [0.14, 0.165], [0.69, 0.165], [0.705, 0.14], [0.7, -0.055]], 0.012, WORN, { b: 0.003 }),
    prism([[0.135, -0.055], [0.7, -0.055], [0.69, -0.1], [0.16, -0.1]], 0.0065, EDGED, { b: 0.0026 }),
    prism([[0.135, 0.158], [0.135, 0.19], [0.695, 0.19], [0.71, 0.175], [0.695, 0.158]], 0.028, IRON, { b: 0.006 }),
    [-1, 1].map(s => lathe(side([[0.0062, 0.026], [0.0064, 0]], s), DARK, { y: 0.11, z: 0.63, axis: 'x', sides: 20 })), box(0.0126, 0.026, 0.13, 0, 0.02, 0.5, paint(RED, 0x6a1c14), { b: 0.004 }),
    [0.18, 0.26].map(z => screw(0.12, z, 0.012, 0.008))], 0.7),
  brick: look([mold(brickBody, CLAY), [-0.012, 0.042, 0.096].map(z => lathe([[0.0472, 0.019], [0.0486, 0.017], [0.0486, 0]], paint(CLAY, 0x2c130d), { z, axis: 'y' })),
    mold(lumps(0.04, 0.008, 0.034, 0.018, 0.049, 0.03, 3), MORTAR), mold(lumps(0.026, 0.012, 0.02, -0.03, 0.046, 0.118, 8), MORTAR), mold(lumps(0.006, 0.022, 0.03, 0.055, 0.008, -0.035, 5), MORTAR)], 0.16),
  rock: look([mold(lumps(0.066, 0.052, 0.07, 0, 0.012, 0.025, 1), STONE), mold(lumps(0.036, 0.03, 0.04, 0.03, 0.028, 0.062, 4), STONE2), mold(lumps(0.03, 0.028, 0.038, -0.035, -0.008, -0.01, 6), STONE2)], 0.1),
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
const MIDDLE = { rock: 0.03, brick: 0.04, pan: 0.29 }; // where its middle is along the thing held
function thrownMesh(k) {
  const g = new THREE.Group(), it = makeGun(k).obj;
  it.position.z = -MIDDLE[k]; g.add(it);
  return g;
}
// what flies: it hurts what it meets, then lies there to be picked up again
export const THROWN = {
  rock: { name: 'Rock', thrown: true, dmg: 40, fuse: 5, max: 8, mesh: () => thrownMesh('rock') },
  brick: { name: 'Brick', thrown: true, dmg: 58, fuse: 5, max: 5, mesh: () => thrownMesh('brick') },
  pan: { name: 'Flying pan', thrown: true, dmg: 85, fuse: 5, max: 3, mesh: () => thrownMesh('pan') },
};

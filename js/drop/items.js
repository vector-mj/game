// Models of the things you carry, photographed for the backpack (icons.js).
import * as THREE from '../../vendor/three.js';
import { WEAR, wearParts } from './wear.js';

const mat = (color, roughness = 0.75, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
const BRASS = mat(0xc99a3c, 0.35, 0.55), COPPER = mat(0xb0673a, 0.35, 0.55), STEEL = mat(0x8d949a, 0.4, 0.5), DARK = mat(0x25282a, 0.6, 0.3), OLIVE = mat(0x56603a, 0.65, 0.15), TAN = mat(0xa89463, 0.9), YELLOW = mat(0xd8ac34, 0.6), WHITE = mat(0xd9d6cc, 0.5);

function put(g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), tube = (r, h, n = 20, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n), ring = (r, t) => new THREE.TorusGeometry(r, t, 8, 24);
const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 24);
function slab(pts, d, bevel) { // a flat outline given thickness, with rounded edges
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, steps: 1 }).translate(0, 0, -d / 2);
}
const block = (w, h, d, c = 0.05) => slab([[-w / 2 + c, -h / 2], [w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c]], d, c / 2);
function paint(w, h, draw) { // printed things: labels and notes
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
}
const label = (text, back, ink) => paint(256, 96, x => { x.fillStyle = back; x.fillRect(0, 0, 256, 96); x.fillStyle = ink; x.font = 'bold 52px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 52); });

function cartridge(g, x, z, tip = 0) {
  const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.z = tip; g.add(c);
  put(c, lathe([[0, 0], [0.062, 0], [0.062, 0.025], [0.048, 0.035], [0.058, 0.055], [0.058, 0.36], [0.038, 0.43], [0.038, 0.47]]), BRASS);
  put(c, lathe([[0.037, 0.46], [0.036, 0.52], [0.022, 0.6], [0, 0.645]]), COPPER);
}

const gogglesOf = lens => g => { // two tubes on a strapped body, their glass lit
  put(g, block(0.8, 0.3, 0.26, 0.06), OLIVE, 0, 0.3, -0.12);
  for (const x of [-0.2, 0.2]) { put(g, tube(0.17, 0.36, 24), DARK, x, 0.3, 0.14, Math.PI / 2); put(g, ring(0.14, 0.03), STEEL, x, 0.3, 0.33); put(g, tube(0.125, 0.02, 24), mat(lens, 0.3, 0.1, { emissive: lens, emissiveIntensity: 0.6 }), x, 0.3, 0.33, Math.PI / 2); }
  put(g, new THREE.TorusGeometry(0.44, 0.035, 8, 24, Math.PI), DARK, 0, 0.34, -0.2, -Math.PI / 2);
};
const MAKE = {
  nv: gogglesOf(0x4ee06a), heat: gogglesOf(0xf08a24),
  rock(g) { const stone = mat(0x77746c, 0.95); put(g, new THREE.DodecahedronGeometry(0.4), stone, 0, 0.34, 0, 0.4, 0.3).scale.set(1.15, 0.85, 1); put(g, new THREE.DodecahedronGeometry(0.17), mat(0x5f5c55, 0.95), 0.44, 0.14, 0.22); },
  brick(g) { const clay = mat(0x9c4a32, 0.95); put(g, block(0.96, 0.3, 0.46, 0.03), clay, 0, 0.15, 0); for (const x of [-0.26, 0, 0.26]) put(g, tube(0.075, 0.02, 14), DARK, x, 0.31, 0); put(g, box(0.5, 0.05, 0.47), mat(0xb9ab97, 1), 0.2, 0.3, 0); },
  pan(g) { const iron = mat(0x2c2e31, 0.55, 0.5); put(g, lathe([[0, 0], [0.4, 0], [0.5, 0.15], [0.47, 0.16], [0.38, 0.04], [0, 0.04]]), iron); put(g, box(0.62, 0.07, 0.12), mat(0x6a4526, 0.8), 0.78, 0.13, 0); },
  ammo(g) { // an open can, a belt of rounds showing, three loose ones in front
    put(g, block(0.9, 0.52, 0.44, 0.035), OLIVE, 0, 0.26, -0.1);
    put(g, box(0.82, 0.03, 0.36), DARK, 0, 0.535, -0.1);
    for (let k = 0; k < 8; k++) for (const z of [-0.2, -0.02]) { put(g, tube(0.042, 0.1), BRASS, -0.33 + k * 0.094, 0.57, z); put(g, tube(0.028, 0.09, 12, 0.004), COPPER, -0.33 + k * 0.094, 0.66, z); }
    put(g, box(0.92, 0.055, 0.46), OLIVE, 0, 0.56, -0.56, -1.9); // the lid, swung back
    put(g, box(0.55, 0.2, 0.01), label('5.56  ×60', '#4b5433', '#e8c04a'), 0, 0.27, 0.141);
    put(g, box(0.12, 0.16, 0.03), STEEL, 0.47, 0.4, -0.1, 0, Math.PI / 2);
    cartridge(g, 0.46, 0.36); cartridge(g, 0.58, 0.28); cartridge(g, 0.5, 0.52, Math.PI / 2);
  },
  plate(g) { // a curved ceramic armour plate with cut shoulders
    const shape = k => slab([[-0.36, -0.46], [0.36, -0.46], [0.4, -0.4], [0.4, 0.2], [0.22, 0.46], [-0.22, 0.46], [-0.4, 0.2], [-0.4, -0.4]].map(([x, y]) => [x * k, y * k]), 0.06, 0.028);
    const bend = (geo, lift) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + lift - p.getX(i) ** 2 * 0.75); geo.computeVertexNormals(); return geo; };
    put(g, bend(shape(1), 0), mat(0x3c4248, 0.55, 0.35));
    const face = mat(0x76828c, 0.8, 0.15);
    put(g, bend(new THREE.BoxGeometry(0.6, 0.66, 0.02, 16).translate(0, -0.06, 0), 0.075), face); // cut in strips, so the face bends with it
    put(g, bend(new THREE.BoxGeometry(0.36, 0.1, 0.02, 10).translate(0, 0.32, 0), 0.075), face);
    put(g, box(0.3, 0.11, 0.01), label('LEVEL IV', '#d8ac34', '#22262a'), 0, -0.12, 0.108);
  },
  med(g) { // a zipped red case with a carry handle
    put(g, block(0.92, 0.6, 0.34, 0.11), mat(0xb8362c, 0.7), 0, 0.3, 0);
    put(g, block(0.95, 0.63, 0.035, 0.11), DARK, 0, 0.3, 0);
    put(g, box(0.1, 0.035, 0.02), STEEL, 0.3, 0.615, 0.02);
    put(g, new THREE.TorusGeometry(0.17, 0.035, 8, 24, Math.PI), DARK, 0, 0.62, 0);
    put(g, tube(0.19, 0.02, 32), WHITE, 0, 0.3, 0.232, Math.PI / 2);
    const cross = mat(0x2f8f5a, 0.6); put(g, box(0.07, 0.24, 0.02), cross, 0, 0.3, 0.244); put(g, box(0.24, 0.07, 0.02), cross, 0, 0.3, 0.244);
    for (const x of [-0.34, 0.34]) put(g, box(0.055, 0.48, 0.02), WHITE, x, 0.3, 0.232);
  },
  frag(g) { // a ribbed iron egg, spoon and pin
    const body = mat(0x4f5e2e, 0.6, 0.25);
    put(g, lathe(Array.from({ length: 33 }, (_, i) => { const a = i / 32 * Math.PI; return [Math.sin(a) * (0.29 - (i % 6 === 0 ? 0.022 : 0)), 0.36 - Math.cos(a) * 0.36]; })), body);
    for (let k = 0; k < 8; k++) put(g, new THREE.TorusGeometry(0.29, 0.008, 6, 32, Math.PI), DARK, 0, 0.36, 0, 0, k * Math.PI / 4, -Math.PI / 2).scale.set(1.24, 1, 1);
    put(g, tube(0.085, 0.14), DARK, 0, 0.76, 0);
    put(g, box(0.09, 0.03, 0.2), STEEL, 0.06, 0.85, 0);
    put(g, box(0.035, 0.42, 0.09), STEEL, 0.23, 0.66, 0, 0, 0, 0.5);
    put(g, ring(0.11, 0.016), STEEL, -0.18, 0.82, 0.04, 0, 0.5);
    put(g, tube(0.3, 0.035, 32), YELLOW, 0, 0.36, 0);
  },
  smoke(g) { // a tall can with a colour band
    put(g, tube(0.24, 0.74, 32), mat(0xaeb0a6, 0.6, 0.3), 0, 0.37, 0);
    put(g, tube(0.245, 0.12, 32), mat(0x3f8f6a, 0.6), 0, 0.6, 0);
    put(g, box(0.3, 0.14, 0.02), label('SMOKE', '#d9d6cc', '#2c302c'), 0, 0.32, 0.235);
    for (const y of [0.02, 0.74]) put(g, ring(0.232, 0.022), DARK, 0, y, 0, Math.PI / 2);
    put(g, tube(0.09, 0.12), DARK, 0, 0.8, 0);
    put(g, box(0.035, 0.46, 0.09), STEEL, 0.27, 0.6, 0, 0, 0, 0.12);
    put(g, box(0.24, 0.03, 0.1), STEEL, 0.13, 0.86, 0);
    put(g, ring(0.11, 0.016), STEEL, -0.18, 0.86, 0.04, 0, 0.5);
  },
  stun(g) { // a six-sided tube full of holes, between two heavy caps
    put(g, tube(0.21, 0.56, 6), mat(0x4c545c, 0.5, 0.5), 0, 0.38, 0);
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; for (let j = 0; j < 3; j++) put(g, tube(0.052, 0.02, 14), DARK, Math.sin(a) * 0.178, 0.22 + j * 0.16, Math.cos(a) * 0.178, Math.PI / 2, 0, -a); }
    for (const y of [0.07, 0.69]) { put(g, tube(0.25, 0.11, 6), STEEL, 0, y, 0); put(g, tube(0.257, 0.025, 6), YELLOW, 0, y, 0); }
    put(g, tube(0.08, 0.13), DARK, 0, 0.8, 0);
    put(g, box(0.035, 0.44, 0.09), STEEL, 0.27, 0.62, 0, 0, 0, 0.14);
    put(g, box(0.24, 0.03, 0.1), STEEL, 0.13, 0.86, 0);
    put(g, ring(0.11, 0.016), STEEL, -0.18, 0.86, 0.04, 0, 0.5);
  },
  flash(g) { // a slim white can, black ends and a star burst
    put(g, tube(0.18, 0.66, 32), mat(0xd6d8d2, 0.45, 0.3), 0, 0.37, 0);
    for (const y of [0.05, 0.69]) put(g, tube(0.21, 0.1, 8), DARK, 0, y, 0);
    for (let k = 0; k < 4; k++) put(g, box(0.035, 0.24, 0.02), DARK, 0, 0.37, 0.185, 0, 0, k * Math.PI / 4);
    put(g, tube(0.07, 0.13), STEEL, 0, 0.8, 0);
    put(g, box(0.035, 0.42, 0.08), STEEL, 0.22, 0.62, 0, 0, 0, 0.14);
    put(g, ring(0.11, 0.016), STEEL, -0.16, 0.84, 0.04, 0, 0.5);
  },
  fire(g) { // a squat red canister with hazard bands and a screw top
    put(g, tube(0.26, 0.6, 32), mat(0x9a3b26, 0.55, 0.3), 0, 0.32, 0);
    for (const y of [0.16, 0.5]) put(g, tube(0.268, 0.07, 32), YELLOW, 0, y, 0);
    for (const y of [0.02, 0.62]) put(g, ring(0.25, 0.025), DARK, 0, y, 0, Math.PI / 2);
    put(g, tube(0.15, 0.1), STEEL, 0, 0.67, 0); put(g, tube(0.08, 0.14), DARK, 0, 0.78, 0);
    put(g, new THREE.ConeGeometry(0.085, 0.2, 3), YELLOW, 0, 0.33, 0.265); // a flame mark
    put(g, box(0.035, 0.44, 0.09), STEEL, 0.29, 0.58, 0, 0, 0, 0.14);
    put(g, ring(0.11, 0.016), STEEL, -0.18, 0.84, 0.04, 0, 0.5);
  },
  repair(g) { // a blue pouch with a wrench and a spare strip of plate
    put(g, block(0.84, 0.56, 0.3, 0.08), mat(0x3f6d8f, 0.75), 0, 0.28, 0);
    put(g, block(0.86, 0.2, 0.33, 0.05), mat(0x335a78, 0.75), 0, 0.5, 0);
    for (const x of [-0.27, 0.27]) put(g, box(0.07, 0.6, 0.34), DARK, x, 0.3, 0);
    put(g, box(0.09, 0.34, 0.03), STEEL, 0, 0.26, 0.19, 0, 0, 0.7);
    put(g, new THREE.TorusGeometry(0.08, 0.03, 8, 20, 4.6), STEEL, -0.13, 0.41, 0.19, 0, 0, 1.6);
    put(g, block(0.34, 0.14, 0.06, 0.03), mat(0x76828c, 0.6, 0.3), 0.2, 0.66, 0.05, 0, 0, -0.15);
  },
  mine(g) { // a curved claymore on four legs, a wire to its clicker
    const bend = geo => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - p.getX(i) ** 2 * 0.45); geo.computeVertexNormals(); return geo; };
    put(g, bend(new THREE.BoxGeometry(0.9, 0.42, 0.14, 12)), OLIVE, 0, 0.43, 0);
    put(g, bend(new THREE.BoxGeometry(0.7, 0.07, 0.02, 12).translate(0, 0, 0.08)), YELLOW, 0, 0.5, 0);
    for (const x of [-0.3, 0.3]) for (const z of [-0.09, 0.09]) put(g, tube(0.018, 0.3, 8), DARK, x, 0.11, z - 0.04, -z * 4);
    for (const x of [-0.18, 0.18]) put(g, tube(0.04, 0.08, 10), DARK, x, 0.67, -0.01);
    put(g, block(0.16, 0.1, 0.22, 0.03), DARK, 0.56, 0.05, 0.2);
  },
  beacon(g) { // a squat case on three feet, a mast and an amber lamp
    put(g, tube(0.3, 0.2, 8, 0.24), OLIVE, 0, 0.14, 0);
    for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3; put(g, box(0.36, 0.05, 0.08), DARK, Math.cos(a) * 0.34, 0.04, -Math.sin(a) * 0.34, 0, a); }
    put(g, tube(0.035, 0.66, 10), STEEL, 0, 0.56, 0);
    for (const y of [0.56, 0.72]) put(g, ring(0.13, 0.014), STEEL, 0, y, 0, Math.PI / 2);
    put(g, new THREE.SphereGeometry(0.085, 16, 10), mat(0xf0b43c, 0.3, 0, { emissive: 0xb06a10 }), 0, 0.92, 0);
    put(g, box(0.18, 0.08, 0.02), STEEL, 0, 0.16, 0.265);
  },
  ammobox(g) { // an open wooden chest of rounds with a white band
    const wood = mat(0x6a5a30, 0.85);
    put(g, block(1, 0.44, 0.56, 0.03), wood, 0, 0.22, 0);
    put(g, box(1.02, 0.09, 0.58), WHITE, 0, 0.24, 0);
    put(g, box(1, 0.07, 0.56), wood, 0, 0.55, -0.42, -1.1);
    for (let k = 0; k < 9; k++) for (const z of [-0.12, 0.06]) { put(g, tube(0.04, 0.14, 10), BRASS, -0.38 + k * 0.095, 0.47, z); put(g, tube(0.026, 0.08, 10, 0.004), COPPER, -0.38 + k * 0.095, 0.58, z); }
    for (const x of [-0.52, 0.52]) put(g, box(0.06, 0.1, 0.26), DARK, x, 0.3, 0);
  },
  cash(g) { // three banded bundles of notes
    const note = paint(256, 128, x => { x.fillStyle = '#8fb884'; x.fillRect(0, 0, 256, 128); x.strokeStyle = '#2f5a38'; x.lineWidth = 7; x.strokeRect(9, 9, 238, 110); x.lineWidth = 3; x.beginPath(); x.ellipse(128, 64, 40, 44, 0, 0, 7); x.stroke(); x.fillStyle = '#2f5a38'; x.font = 'bold 44px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('$', 128, 66); x.font = 'bold 24px serif'; for (const [px, py] of [[38, 32], [218, 32], [38, 98], [218, 98]]) x.fillText('50', px, py); });
    const edge = paint(64, 64, x => { x.fillStyle = '#c4d3ac'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#6f8a5c'; for (let y = 2; y < 64; y += 6) x.fillRect(0, y, 64, 2); });
    const sides = [edge, edge, note, edge, edge, edge];
    [[-0.1, 0.07, -0.08, 0.12], [0.1, 0.22, -0.02, -0.16], [-0.02, 0.37, 0.05, 0.3]].forEach(([x, y, z, ry]) => {
      const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.y = ry; g.add(b);
      put(b, box(0.78, 0.14, 0.4), sides);
      put(b, box(0.17, 0.148, 0.408), TAN, 0.02);
    });
  },
  crate(g) { // the box someone left behind
    put(g, block(1.1, 0.52, 0.6, 0.05), mat(0x454b3c, 0.7, 0.2), 0, 0.26, 0);
    put(g, block(1.14, 0.14, 0.64, 0.04), mat(0x565d48, 0.7, 0.2), 0, 0.57, 0);
    put(g, box(1.15, 0.07, 0.69), YELLOW, 0, 0.47, 0);
    for (const x of [-0.35, 0.35]) { put(g, box(0.1, 0.17, 0.04), STEEL, x, 0.46, 0.34); put(g, box(0.07, 0.62, 0.69), DARK, x * 1.4, 0.33, 0); }
  },
};

export function makeItem(kind) {
  if (WEAR[kind]) { // the thing itself, as worn; a suit is shown from behind, where there is most of it
    const g = new THREE.Group().add(...wearParts(kind).map(([geo, m]) => new THREE.Mesh(geo, m))); g.rotation.y = WEAR[kind].slot === 'suit' ? 2.6 : 0; g.updateMatrixWorld(); return g;
  }
  if (!MAKE[kind]) return null;
  const g = new THREE.Group(); MAKE[kind](g); return g;
}

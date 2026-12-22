// The armory's workshop: a bench with a gunsmith's things on it, a wall of tools behind, and the stand a gun
// sits on. All of it is made here. The room's zero is the top of the bench; the camera only ever looks from +z.
import * as THREE from '../../vendor/three.js';
import { B, geometry } from './guns.js';

const PAINT = [new THREE.MeshLambertMaterial({ vertexColors: true }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.75 })];
const STEEL = { c: 0x8d9296, s: 1 }, BRASS = { c: 0xc79a45, s: 1 }, BLUED = { c: 0x34383d, s: 1 }, WOOD = 0x7a5230, GREEN = 0x4a5434, DARK = 0x23241f;

// pictures drawn here: planks, and a map
function picture(w, h, draw, repeat) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d');
  let n = 7;
  draw(g, () => (n = (n * 16807) % 2147483647) / 2147483647); // the same picture every time
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const planks = (base, repeat) => picture(512, 256, (g, rnd) => {
  for (let i = 0; i < 4; i++) {
    g.fillStyle = `hsl(${base[0]} ${base[1]}% ${base[2] + (rnd() - 0.5) * 7}%)`; g.fillRect(0, i * 64, 512, 64);
    for (let k = 0; k < 46; k++) { g.fillStyle = `rgba(${rnd() < 0.7 ? '30,18,8' : '220,190,150'},${0.05 + rnd() * 0.13})`; g.fillRect(rnd() * 512 - 60, i * 64 + rnd() * 62, 40 + rnd() * 220, 1 + rnd() * 1.6); }
    g.fillStyle = 'rgba(10,6,3,.6)'; g.fillRect(0, i * 64, 512, 2); g.fillRect(rnd() * 500, i * 64, 2, 64);
  }
}, repeat);
const chart = () => picture(256, 192, (g, rnd) => {
  g.fillStyle = '#cdbf94'; g.fillRect(0, 0, 256, 192);
  g.fillStyle = '#8fa9ac'; g.beginPath(); g.moveTo(0, 130); g.bezierCurveTo(60, 110, 70, 170, 130, 192); g.lineTo(0, 192); g.fill();
  g.strokeStyle = 'rgba(110,80,40,.55)';
  for (let k = 0; k < 4; k++) { const x = 40 + rnd() * 180, y = 30 + rnd() * 110; for (let r = 8; r < 44; r += 7) { g.beginPath(); g.ellipse(x, y, r * 1.3, r, k, 0, 7); g.stroke(); } }
  g.strokeStyle = 'rgba(40,40,30,.3)'; for (let x = 0; x <= 256; x += 32) { g.strokeRect(x, 0, 0.5, 192); g.strokeRect(0, x, 256, 0.5); }
  g.strokeStyle = '#a03024'; g.lineWidth = 3; g.beginPath(); g.arc(150, 80, 15, 0, 7); g.stroke(); g.setLineDash([7, 5]); g.beginPath(); g.moveTo(30, 160); g.lineTo(90, 100); g.lineTo(138, 85); g.stroke();
});

const rod = (r, l, at, paint, axis = 'y', sides = 10, r2 = r) => {
  const g = new THREE.CylinderGeometry(r, r2, l, sides);
  if (axis === 'x') g.rotateZ(Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2);
  return [g, at, paint];
};
const block = (w, h, d, x, y, z, paint, turn = 0) => [new THREE.BoxGeometry(w, h, d).rotateY(turn), [x, y, z], paint];
const mesh = (parts, cast = true) => { const m = new THREE.Mesh(geometry(parts), PAINT); m.castShadow = cast; m.receiveShadow = true; return m; };

function things() {
  const P = [];
  // loose rounds in a row and two that rolled off
  const round = (x, z, turn) => {
    const at = d => [x + Math.cos(turn) * d, 0.0085, z - Math.sin(turn) * d];
    for (const [g, p, c] of [[new THREE.CylinderGeometry(0.0062, 0.0062, 0.043, 8), at(0), BRASS], [new THREE.CylinderGeometry(0.0012, 0.0052, 0.018, 8), at(0.03), { c: 0xb06a3a, s: 1 }]])
      P.push([g.rotateZ(-Math.PI / 2).rotateY(turn), p, c]);
  };
  for (let i = 0; i < 9; i++) round(-0.34 + (i % 3) * 0.004, 0.17 + i * 0.019, 0.1 + (i % 2) * 0.06);
  round(-0.24, 0.34, 1.2); round(-0.2, 0.25, -0.5);
  // an open box of rounds, standing in their tray
  P.push(B(0.17, 0.008, 0.11, -0.5, 0.004, 0.22, GREEN), B(0.17, 0.05, 0.006, -0.5, 0.025, 0.168, GREEN), B(0.17, 0.05, 0.006, -0.5, 0.025, 0.272, GREEN), B(0.006, 0.05, 0.11, -0.582, 0.025, 0.22, GREEN), B(0.006, 0.05, 0.11, -0.418, 0.025, 0.22, GREEN));
  for (let i = 0; i < 24; i++) P.push(rod(0.0065, 0.05, [-0.557 + (i % 6) * 0.023, 0.033, 0.19 + Math.floor(i / 6) * 0.02], BRASS, 'y', 8), rod(0.001, 0.012, [-0.557 + (i % 6) * 0.023, 0.064, 0.19 + Math.floor(i / 6) * 0.02], { c: 0xb06a3a, s: 1 }, 'y', 8, 0.0055));
  // two magazines lying on their sides
  for (const [x, z, t] of [[0.3, 0.27, 0.35], [0.39, 0.19, 0.15]]) {
    for (let i = 0; i < 4; i++) { const u = i * 0.042, v = i * i * 0.0035; P.push(block(0.046, 0.026, 0.064, x + Math.cos(t) * u + Math.sin(t) * v, 0.013, z - Math.sin(t) * u + Math.cos(t) * v, DARK, t - i * 0.14)); }
    P.push(block(0.012, 0.03, 0.07, x - Math.cos(t) * 0.026, 0.015, z + Math.sin(t) * 0.026, BLUED, t), rod(0.006, 0.05, [x + Math.cos(t) * 0.15, 0.018, z - Math.sin(t) * 0.15 + 0.03], BRASS, 'z', 8));
  }
  // screwdriver, punch, cleaning rod and a brush
  const driver = (x, z, len, grip) => P.push(rod(0.014, 0.085, [x, 0.014, z], grip, 'x'), rod(0.0045, len, [x + 0.042 + len / 2, 0.014, z], STEEL, 'x', 8), rod(0.0085, 0.012, [x + 0.047, 0.014, z], BLUED, 'x'));
  driver(0.06, 0.34, 0.11, 0x9a3526); driver(0.1, 0.39, 0.07, 0xc08a26);
  P.push(rod(0.0035, 0.56, [-0.02, 0.006, 0.43], STEEL, 'x', 6), rod(0.012, 0.07, [-0.33, 0.012, 0.43], DARK, 'x'), rod(0.008, 0.05, [0.27, 0.008, 0.43], BRASS, 'x', 7));
  // oil can with a spout
  P.push(rod(0.033, 0.075, [0.52, 0.038, 0.12], 0x8a2f24), rod(0.012, 0.02, [0.52, 0.085, 0.12], STEEL), rod(0.0022, 0.09, [0.552, 0.11, 0.12], STEEL, 'x', 6));
  // pliers
  for (const k of [-1, 1]) P.push(block(0.12, 0.009, 0.014, 0.53, 0.008, 0.33 + k * 0.016, 0x8a2f24, k * 0.2), block(0.06, 0.008, 0.008, 0.44, 0.008, 0.33 - k * 0.006, STEEL, -k * 0.18));
  // ammunition cans at the back
  for (const [x, z, t, h] of [[-0.95, -0.28, 0.25, 0.19], [-0.72, -0.42, -0.1, 0.13]]) P.push(block(0.26, h, 0.13, x, h / 2, z, GREEN, t), block(0.275, 0.025, 0.14, x, h + 0.008, z, 0x3d452b, t), block(0.1, 0.012, 0.022, x, h + 0.036, z, BLUED, t),
    block(0.012, 0.02, 0.022, x - 0.045, h + 0.026, z, BLUED), block(0.012, 0.02, 0.022, x + 0.045, h + 0.026, z, BLUED), block(0.11, 0.022, 0.002, x + Math.sin(t) * 0.067, h * 0.55, z + Math.cos(t) * 0.067, 0xd8c36a, t));
  // a mug
  P.push(rod(0.042, 0.095, [0.6, 0.048, -0.38], 0xd8d2c2, 'y', 14), rod(0.036, 0.002, [0.6, 0.097, -0.38], 0x3a2416, 'y', 14), [new THREE.TorusGeometry(0.027, 0.007, 6, 12), [0.648, 0.05, -0.38], 0xd8d2c2]);
  // the vice, at the far end
  P.push(B(0.14, 0.025, 0.14, -1.06, 0.012, 0.05, BLUED), rod(0.045, 0.07, [-1.06, 0.06, 0.05], 0x2f4a63), B(0.16, 0.05, 0.04, -1.06, 0.115, 0.01, 0x2f4a63), B(0.16, 0.05, 0.04, -1.06, 0.115, 0.1, 0x2f4a63),
    B(0.16, 0.012, 0.012, -1.06, 0.143, 0.033, STEEL), B(0.16, 0.012, 0.012, -1.06, 0.143, 0.077, STEEL), rod(0.012, 0.09, [-1.06, 0.105, 0.155], STEEL, 'z'), rod(0.005, 0.14, [-1.06, 0.105, 0.2], STEEL, 'x', 8));
  // the lamp: foot, two arms, a shade
  P.push(rod(0.09, 0.025, [0.95, 0.012, -0.32], DARK, 'y', 18), [new THREE.CylinderGeometry(0.012, 0.012, 0.4, 8).rotateZ(-0.3), [1.01, 0.21, -0.32], DARK], [new THREE.CylinderGeometry(0.012, 0.012, 0.34, 8).rotateZ(1.05), [0.93, 0.49, -0.32], DARK],
    rod(0.022, 0.03, [1.07, 0.4, -0.32], BLUED, 'z'), [new THREE.CylinderGeometry(0.035, 0.095, 0.11, 18, 1, true).rotateZ(-0.45), [0.76, 0.54, -0.32], 0x7c2a20],
    [new THREE.SphereGeometry(0.037, 14, 8), [0.783, 0.587, -0.32], 0x7c2a20]);
  return P;
}

function wallThings() { // on the wall, its face at z = 0
  const P = [B(1.7, 0.8, 0.025, -0.25, 0.62, 0.012, 0x5a5444)]; // a pegboard
  for (let x = -1.05; x <= 0.56; x += 0.1) for (let y = 0.28; y <= 0.97; y += 0.1) P.push(B(0.012, 0.012, 0.002, x, y, 0.026, 0x2a2118));
  const z = 0.045;
  // hammer
  P.push(B(0.035, 0.32, 0.025, -0.92, 0.57, z, WOOD), B(0.15, 0.055, 0.04, -0.92, 0.75, z, BLUED));
  // three screwdrivers
  for (const [x, c, l] of [[-0.72, 0x9a3526, 0.14], [-0.64, 0xc08a26, 0.11], [-0.56, 0x2f4a63, 0.09]]) P.push(rod(0.018, 0.09, [x, 0.78, z], c), rod(0.006, l, [x, 0.735 - l / 2, z], STEEL, 'y', 8));
  // spanners
  for (const [x, l] of [[-0.4, 0.26], [-0.32, 0.22], [-0.24, 0.18]]) P.push(B(0.024, l, 0.01, x, 0.8 - l / 2, z, STEEL), [new THREE.TorusGeometry(0.025, 0.011, 6, 12, 5), [x, 0.82, z], STEEL], [new THREE.TorusGeometry(0.02, 0.009, 6, 14), [x, 0.79 - l, z], STEEL]);
  // saw
  const blade = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.42, 0.035), new THREE.Vector2(0.42, 0.085), new THREE.Vector2(0, 0.13)]);
  P.push([new THREE.ExtrudeGeometry(blade, { depth: 0.004, bevelEnabled: false }), [-0.02, 0.6, z], STEEL], B(0.11, 0.14, 0.022, -0.07, 0.665, z, WOOD), B(0.045, 0.05, 0.024, -0.075, 0.665, z, 0x2a2118));
  // a coil of wire and a roll of tape
  P.push([new THREE.TorusGeometry(0.09, 0.012, 8, 24), [0.36, 0.42, z], 0x2b2d2a], [new THREE.TorusGeometry(0.075, 0.01, 8, 24), [0.37, 0.415, z + 0.012], 0x363833], [new THREE.TorusGeometry(0.05, 0.022, 8, 18), [-0.87, 0.36, z], 0x8a7a52]);
  // hearing guards
  P.push([new THREE.TorusGeometry(0.085, 0.01, 6, 18, Math.PI), [0.25, 0.77, z], DARK], B(0.055, 0.085, 0.05, 0.165, 0.75, z, 0x8a2f24), B(0.055, 0.085, 0.05, 0.335, 0.75, z, 0x8a2f24));
  // a shelf with tins and boxes
  P.push(B(0.75, 0.03, 0.22, 1.12, 0.68, 0.11, WOOD), B(0.02, 0.1, 0.16, 0.82, 0.62, 0.08, BLUED), B(0.02, 0.1, 0.16, 1.42, 0.62, 0.08, BLUED),
    B(0.22, 0.14, 0.14, 0.9, 0.765, 0.11, GREEN), B(0.2, 0.09, 0.14, 1.15, 0.74, 0.11, 0x8a6a40), B(0.2, 0.08, 0.14, 1.15, 0.825, 0.11, 0x76593a), rod(0.05, 0.15, [1.34, 0.77, 0.11], 0x2f4a63), rod(0.04, 0.11, [1.44, 0.75, 0.13], 0x8a2f24));
  // a rack of long boxes under the bench line, and a locker
  P.push(B(0.5, 1.7, 0.3, -1.65, 0.0, 0.16, 0x4d5b4c), B(0.01, 1.6, 0.004, -1.65, 0.0, 0.312, DARK), B(0.02, 0.09, 0.02, -1.6, 0.15, 0.32, STEEL), B(0.02, 0.09, 0.02, -1.7, 0.15, 0.32, STEEL));
  for (let i = 0; i < 4; i++) P.push(B(0.32, 0.012, 0.006, -1.65, 0.68 - i * 0.04, 0.312, DARK));
  return P;
}

export function makeBench() {
  const room = new THREE.Group();
  const plane = (w, h, map, x, y, z, rx = 0, color = 0xffffff, rough = 0.8) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, color, roughness: rough, metalness: 0 }));
    m.position.set(x, y, z); m.rotation.x = rx; m.receiveShadow = true; room.add(m);
    return m;
  };
  const wood = planks([27, 45, 27]);
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 1.05), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.6, metalness: 0 }));
  top.position.set(0, -0.031, 0); top.receiveShadow = true; room.add(top);
  plane(9, 4.4, planks([150, 9, 24], [4, 6]), 0, 0.9, -0.78);
  plane(9, 5, null, 0, -0.93, 1.5, -Math.PI / 2, 0x3b3c38, 0.95);
  const map = plane(0.44, 0.33, chart(), -0.32, 0.0022, -0.3, -Math.PI / 2); map.rotation.z = 0.22;
  // a mat under the stand, and a rag with folds in it
  plane(0.86, 0.34, null, 0, 0.0014, 0.0, -Math.PI / 2, 0x26332a, 0.95);
  const rag = plane(0.26, 0.22, null, 0.4, 0.012, -0.28, -Math.PI / 2, 0x9a5b45, 1);
  rag.geometry.dispose(); rag.geometry = new THREE.PlaneGeometry(0.26, 0.22, 12, 10);
  const p = rag.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, 0.012 * Math.sin(x * 46 + y * 21) * Math.cos(y * 38) * (1 - Math.abs(x) * 5)); }
  rag.geometry.computeVertexNormals(); rag.material.side = THREE.DoubleSide; rag.rotation.z = -0.4;

  const legs = [];
  for (const x of [-1.12, 1.12]) for (const z of [-0.45, 0.45]) legs.push(B(0.08, 0.86, 0.08, x, -0.49, z, 0x4a3320));
  legs.push(B(2.3, 0.09, 0.03, 0, -0.11, 0.47, 0x5e4128), B(2.2, 0.03, 0.85, 0, -0.62, 0, 0x5e4128), B(0.42, 0.2, 0.3, -0.6, -0.5, 0.1, GREEN), B(0.3, 0.14, 0.34, 0.1, -0.53, 0.05, 0x8a6a40), B(0.34, 0.24, 0.28, 0.68, -0.485, 0.08, 0x4d5b4c));
  const hung = mesh(wallThings()); hung.position.z = -0.78;
  room.add(mesh(things()), mesh(legs, false), hung);

  // the lamp's bulb, and the warm light it throws
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff1c4, toneMapped: false }));
  bulb.position.set(0.742, 0.502, -0.32); room.add(bulb);
  const lamp = new THREE.PointLight(0xffc070, 0.9, 4, 2); lamp.position.set(0.7, 0.46, -0.24); room.add(lamp);
  return room;
}

// the stand under a gun: a turntable on the bench and two padded posts up to wherever the gun's underside is
export function makeStand(gun, length, height) {
  const g = new THREE.Group(), top = -height / 2 - 0.08, ray = new THREE.Raycaster(), from = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const r = Math.min(0.2, Math.max(0.07, length * 0.3)), parts = [rod(r, 0.02, [0, 0.012, 0], 0x2b2d2a, 'y', 32), rod(r + 0.008, 0.006, [0, 0.003, 0], STEEL, 'y', 32)];
  gun.updateMatrixWorld(true);
  for (const side of [-1, 1]) for (const k of [0.24, 0.14, 0.05, 0]) { // the first place along the gun that has something over it
    const z = side * Math.min(k * length, r * 0.8);
    ray.set(from.set(0, -height, z), up);
    const hit = ray.intersectObject(gun, true)[0];
    if (!hit) continue;
    const h = hit.point.y - top;
    parts.push(rod(0.006, h - 0.02, [0, h / 2, z], STEEL, 'y', 8), B(0.04, 0.012, 0.022, 0, h - 0.012, z, DARK), B(0.008, 0.022, 0.022, -0.02, h, z, DARK), B(0.008, 0.022, 0.022, 0.02, h, z, DARK));
    break;
  }
  const m = mesh(parts); m.position.y = top; g.add(m);
  return g;
}

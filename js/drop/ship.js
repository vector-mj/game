// The Gunship: a grey four-engine transport with guns out of both sides and a bomb bay. Its nose points along +z.
import * as THREE from '../../vendor/three.js';

export const SEATS = ['Pilot', 'Left guns', 'Right guns', 'Bombs'];
export const SEAT_AT = [[0, 1.2, 11.5], [2, 0, 4], [-2, 0, 4], [0, -1.8, -2]]; // +x is the left side
export const GUN_AT = [[0, -1.6, 12], [3.4, -0.4, 4], [-3.4, -0.4, 4], [0, -2.4, -2]];
// balls that bullets and blasts can hit, in the ship's own space: body, tail, then the wing out to each tip
export const HULL = [[0, 0, 11, 2.4], [0, 0, 6, 2.6], [0, 0, 0, 2.6], [0, 0, -6, 2.6], [0, 0.6, -11, 2.2], [0, 3.5, -15, 2.2],
  ...[5, 10, 15, 19.5].flatMap(x => [[x, 2.4, 1.5, 2.2], [-x, 2.4, 1.5, 2.2]])];
export const BOMB = new THREE.CylinderGeometry(0.25, 0.25, 1.4, 8).rotateX(Math.PI / 2);

export function makeShip() {
  const g = new THREE.Group(), grey = new THREE.MeshLambertMaterial({ color: 0x80878c }), dark = new THREE.MeshLambertMaterial({ color: 0x484e53 }), glass = new THREE.MeshLambertMaterial({ color: 0x1e2a33 });
  const add = (geo, mat, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; g.add(m); return m; };
  add(new THREE.CylinderGeometry(2.2, 2.2, 20, 12), grey, 0, 0, 1, Math.PI / 2);
  add(new THREE.SphereGeometry(2.2, 12, 8).scale(1, 0.95, 1.5), grey, 0, 0, 11);
  add(new THREE.BoxGeometry(2.6, 0.7, 1.2), glass, 0, 1.25, 12.6, -0.5);
  add(new THREE.CylinderGeometry(0.7, 2.2, 8, 12), grey, 0, 0.7, -13, -Math.PI / 2);
  add(new THREE.BoxGeometry(0.35, 6, 4.5), grey, 0, 4, -15.5);
  add(new THREE.BoxGeometry(12, 0.3, 3), grey, 0, 1.6, -15.8);
  add(new THREE.BoxGeometry(40, 0.5, 4.6), grey, 0, 2.5, 1.5);
  add(new THREE.BoxGeometry(2.2, 0.2, 4), dark, 0, -2.2, -2);
  const props = [];
  for (const x of [-12.5, -6.5, 6.5, 12.5]) {
    add(new THREE.CylinderGeometry(0.75, 0.9, 4.2, 10), grey, x, 1.9, 3, Math.PI / 2);
    const p = new THREE.Group(); p.position.set(x, 1.9, 5.25);
    for (const turn of [0, Math.PI / 2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.4, 0.06), dark); b.rotation.z = turn; p.add(b); }
    g.add(p); props.push(p);
  }
  for (const [x, z] of [[3.4, 4], [3.4, 2], [-3.4, 4]]) add(new THREE.CylinderGeometry(0.13, 0.16, 2.4, 8), dark, x, -0.4, z).rotation.z = Math.PI / 2;
  for (const [x, z] of [[-1.6, 2], [1.6, 2], [0, 9]]) add(new THREE.BoxGeometry(0.7, 0.8, 1.4), dark, x, -2.3, z);
  g.userData.props = props;
  return g;
}

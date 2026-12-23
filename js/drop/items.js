// Things you carry, as photographed for the backpack (icons.js).
import * as THREE from '../../vendor/three.js';
import { WEAR, wearParts } from './wear.js';
import { OBJECTS, makeObject } from './objects.js';
import { makeGun } from './guns.js';
import './gearmodels.js';
import './melee.js'; // the throwables are made with the close weapons

const THROWS = ['rock', 'brick', 'pan'];
export function makeItem(kind) {
  if (WEAR[kind]) { // the thing itself, as worn; a suit is shown from behind, where there is most of it
    const g = new THREE.Group().add(...wearParts(kind).map(([geo, m]) => new THREE.Mesh(geo, m))); g.rotation.y = WEAR[kind].slot === 'suit' ? 2.6 : 0; g.updateMatrixWorld(); return g;
  }
  if (THROWS.includes(kind)) { const g = new THREE.Group().add(makeGun(kind).obj); g.rotation.y = -0.9; g.updateMatrixWorld(); return g; }
  return OBJECTS[kind] ? makeObject(kind) : null;
}

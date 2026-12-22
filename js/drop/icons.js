// Pictures for the backpack: guns are photographed from their own models, supplies are drawn.
import * as THREE from '../../vendor/three.js';
import { makeGun } from './soldier.js';

const svg = d => `<svg viewBox="0 0 32 32" aria-hidden="true">${d}</svg>`;
const NADE = { frag: '#6f8246', smoke: '#c9c9c0', stun: '#5d656c' };
const ITEMS = {
  ammo: svg([6, 13, 20].map(x => `<path fill="#d9a441" d="M${x} 12q3-10 6 0z"/><path fill="#b8862f" d="M${x} 13h6v14h-6z"/>`).join('')),
  plate: svg('<path fill="#8e989e" stroke="#454c52" stroke-width="2" d="M10 3h12l5 7v19H5V10z"/>'),
  med: svg('<rect x="3" y="8" width="26" height="20" rx="3" fill="#e9e6da"/><path fill="none" stroke="#e9e6da" stroke-width="2" d="M12 8V5h8v3"/><path fill="#c8302a" d="M13 12h6v4h4v6h-4v4h-6v-4H9v-6h4z"/>'),
  cash: svg('<rect x="2" y="9" width="28" height="15" rx="2" fill="#5f9a5a"/><circle cx="16" cy="16.5" r="5" fill="#cfe6c4"/>'),
};
export const itemIcon = (kind, v) => kind === 'goggle' ? svg(`<rect x="3" y="10" width="26" height="9" rx="3" fill="#59604c"/><circle cx="10" cy="20" r="6" fill="#59604c"/><circle cx="22" cy="20" r="6" fill="#59604c"/><g fill="${v === 'nv' ? '#6dff8a' : '#ff9a30'}"><circle cx="10" cy="20" r="3.5"/><circle cx="22" cy="20" r="3.5"/></g>`) : kind === 'nade' ? svg(`<rect x="12" y="3" width="8" height="6" fill="#9a9a8e"/><path fill="none" stroke="#9a9a8e" stroke-width="2" d="M20 5q7 1 5 11"/><ellipse cx="16" cy="19" rx="9" ry="11" fill="${NADE[v]}"/>`) : ITEMS[kind] ?? '';

const made = {};
let studio = null;
export function gunIcon(kind) { // a side view on a clear ground, made once for each gun
  if (made[kind]) return made[kind];
  if (!studio) {
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffffff, 2.5);
    r.setSize(256, 96, false); sun.position.set(-3, 4, 2); scene.add(new THREE.HemisphereLight(0xffffff, 0x55504a, 2.6), sun);
    studio = { r, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20) };
  }
  const { r, scene, cam } = studio, gun = makeGun(kind).obj, box = new THREE.Box3().setFromObject(gun), at = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const half = Math.max(size.z / 2, size.y * 4 / 3) * 1.05;
  Object.assign(cam, { left: -half, right: half, top: half * 3 / 8, bottom: -half * 3 / 8 }); cam.updateProjectionMatrix();
  cam.position.set(at.x - 5, at.y, at.z); cam.lookAt(at);
  scene.add(gun); r.render(scene, cam); scene.remove(gun);
  return made[kind] = r.domElement.toDataURL();
}

// Pictures for the backpack: guns are photographed from their own models, supplies are drawn.
import * as THREE from '../../vendor/three.js';
import { makeGun } from './soldier.js';
import { dress } from './guns.js';

const svg = d => `<svg viewBox="0 0 32 32" aria-hidden="true">${d}</svg>`;
const NADE = { frag: '#6f8246', smoke: '#c9c9c0', stun: '#5d656c' };
const ITEMS = {
  ammo: svg([6, 13, 20].map(x => `<path fill="#d9a441" d="M${x} 12q3-10 6 0z"/><path fill="#b8862f" d="M${x} 13h6v14h-6z"/>`).join('')),
  plate: svg('<path fill="#8e989e" stroke="#454c52" stroke-width="2" d="M10 3h12l5 7v19H5V10z"/>'),
  med: svg('<rect x="3" y="8" width="26" height="20" rx="3" fill="#e9e6da"/><path fill="none" stroke="#e9e6da" stroke-width="2" d="M12 8V5h8v3"/><path fill="#c8302a" d="M13 12h6v4h4v6h-4v4h-6v-4H9v-6h4z"/>'),
  cash: svg('<rect x="2" y="9" width="28" height="15" rx="2" fill="#5f9a5a"/><circle cx="16" cy="16.5" r="5" fill="#cfe6c4"/>'),
};
const PART_ART = {
  dot: '<path fill="none" stroke="#aab2b8" stroke-width="3" d="M8 8h16v14H8z"/><circle cx="16" cy="15" r="2.5" fill="#ff3b2a"/><path fill="#70787e" d="M6 22h20v5H6z"/>',
  scope: '<path fill="#8c949a" d="M2 11h7l2 2h10l2-3h7v12h-7l-2-3H11l-2 2H2z"/><path fill="#70787e" d="M11 19h4v7h-4zM18 19h4v7h-4z"/>',
  grip: '<path fill="#70787e" d="M7 5h18v5H7z"/><path fill="#aab2b8" d="M13 10h8l-3 18h-8z"/>',
  extmag: '<path fill="#8c949a" d="M10 2h10l1 14q1 8 5 13l-9 2q-6-8-6-17z"/>',
  quickmag: '<path fill="#8c949a" d="M9 3h10l1 12q1 6 4 10l-9 2q-5-7-5-14z"/><path fill="#d9a441" d="M9 14l12-2 1 5-12 2z"/>',
  silencer: '<rect x="2" y="12" width="24" height="9" rx="2" fill="#8c949a"/><path fill="#70787e" d="M26 14h4v5h-4zM6 12h2v9H6zM11 12h2v9h-2z"/>',
};
export const itemIcon = (kind, v) => kind === 'att' ? svg(PART_ART[v]) : kind === 'nade' ? svg(`<rect x="12" y="3" width="8" height="6" fill="#9a9a8e"/><path fill="none" stroke="#9a9a8e" stroke-width="2" d="M20 5q7 1 5 11"/><ellipse cx="16" cy="19" rx="9" ry="11" fill="${NADE[v]}"/>`) : ITEMS[kind] ?? '';

const made = {};
let studio = null;
export function gunIcon(kind, att) { // a side view on a clear ground, made once for each gun and what is on it
  const key = kind + Object.values(att ?? {}).join();
  if (made[key]) return made[key];
  if (!studio) {
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffffff, 2.5);
    r.setSize(256, 96, false); sun.position.set(-3, 4, 2); scene.add(new THREE.HemisphereLight(0xffffff, 0x55504a, 2.6), sun);
    studio = { r, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20) };
  }
  const { r, scene, cam } = studio, gun = dress(makeGun(kind), att).obj, box = new THREE.Box3().setFromObject(gun), at = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const half = Math.max(size.z / 2, size.y * 4 / 3) * 1.05;
  Object.assign(cam, { left: -half, right: half, top: half * 3 / 8, bottom: -half * 3 / 8 }); cam.updateProjectionMatrix();
  cam.position.set(at.x - 5, at.y, at.z); cam.lookAt(at);
  scene.add(gun); r.render(scene, cam); scene.remove(gun);
  return made[key] = r.domElement.toDataURL();
}

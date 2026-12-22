// Pictures for the backpack, all photographed from models: guns from their own, supplies from items.js.
import * as THREE from '../../vendor/three.js';
import { makeGun } from './soldier.js';
import { makeItem } from './items.js';
import { dress } from './guns.js';

const PART_ART = {
  dot: '<path fill="none" stroke="#aab2b8" stroke-width="3" d="M8 8h16v14H8z"/><circle cx="16" cy="15" r="2.5" fill="#ff3b2a"/><path fill="#70787e" d="M6 22h20v5H6z"/>',
  holo: '<path fill="none" stroke="#a89463" stroke-width="3" d="M7 6h18v15H7z"/><circle cx="16" cy="13" r="4" fill="none" stroke="#ff3b2a" stroke-width="1.5"/><path fill="#70787e" d="M4 21h24v6H4z"/>',
  ...Object.fromEntries([2, 4, 6, 8].map(n => ['x' + n, `<path fill="#8c949a" d="M2 5h7l2 2h10l2-3h7v12h-7l-2-3H11l-2 2H2z"/><text x="16" y="29" fill="#e8e4da" font-size="13" font-weight="700" text-anchor="middle">${n}×</text>`])),
  comp: '<path fill="#70787e" d="M2 13h10v7H2z"/><path fill="#aab2b8" d="M12 10h18v13H12z"/><path fill="#33383c" d="M15 10h3v5h-3zM21 10h3v5h-3z"/>',
  flashhider: '<path fill="#70787e" d="M2 13h12v7H2z"/><path fill="#aab2b8" d="M14 11h16v3H14zM14 15h16v3H14zM14 19h16v3H14z"/>',
  drum: '<path fill="#70787e" d="M13 2h7v10h-7z"/><circle cx="16" cy="20" r="11" fill="#8c949a"/><circle cx="16" cy="20" r="4" fill="#33383c"/>',
  grip: '<path fill="#70787e" d="M7 5h18v5H7z"/><path fill="#aab2b8" d="M12 10h8v18h-8z"/>',
  anglegrip: '<path fill="#70787e" d="M4 7h24v5H4z"/><path fill="#aab2b8" d="M6 12h20L12 25H6z"/>',
  stock: '<path fill="#aab2b8" d="M30 9H12L2 7v20l8-2 6-10h14z"/><path fill="#70787e" d="M2 7h3v20H2z"/>',
  ...Object.fromEntries(Object.entries({ subsonic: '#6fae68', piercing: '#5b96e0', burning: '#e8602e' }).map(([k, c]) => [k, [6, 14, 22].map(x => `<path fill="#c99a3c" d="M${x} 12h5v17h-5z"/><path fill="${c}" d="M${x} 12q0-7 2.500-10q2.500 3 2.500 10z"/>`).join('')])),
  extmag: '<path fill="#8c949a" d="M10 2h10l1 14q1 8 5 13l-9 2q-6-8-6-17z"/>',
  quickmag: '<path fill="#8c949a" d="M9 3h10l1 12q1 6 4 10l-9 2q-5-7-5-14z"/><path fill="#d9a441" d="M9 14l12-2 1 5-12 2z"/>',
  silencer: '<rect x="2" y="12" width="24" height="9" rx="2" fill="#8c949a"/><path fill="#70787e" d="M26 14h4v5h-4zM6 12h2v9H6zM11 12h2v9h-2z"/>',
};

const shots = {};
export function itemIcon(kind, v) { // seen from a little above and to one side
  if (kind === 'att') return `<svg class="item" viewBox="0 0 32 32" aria-hidden="true">${PART_ART[v]}</svg>`;
  const what = kind === 'nade' || kind === 'wear' || kind === 'goggle' || kind === 'gear' ? v : kind;
  if (!(what in shots)) {
    const obj = makeItem(what);
    if (!obj) return '';
    const { r, scene, cam } = stage(), box = new THREE.Box3().setFromObject(obj), at = box.getCenter(new THREE.Vector3());
    cam.position.set(2.2, 2.4, 4.4).add(at); cam.lookAt(at); cam.updateMatrixWorld();
    const seen = new THREE.Box3(), p = new THREE.Vector3();
    for (let i = 0; i < 8; i++) seen.expandByPoint(p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(cam.matrixWorldInverse));
    const half = Math.max(seen.max.x - seen.min.x, seen.max.y - seen.min.y) / 2 * 0.98, x = (seen.min.x + seen.max.x) / 2, y = (seen.min.y + seen.max.y) / 2;
    Object.assign(cam, { left: x - half, right: x + half, top: y + half, bottom: y - half }); cam.updateProjectionMatrix();
    r.setSize(160, 160, false); scene.add(obj); r.render(scene, cam); scene.remove(obj);
    shots[what] = r.domElement.toDataURL(); r.setSize(384, 144, false);
  }
  return `<img class="item" alt="" src="${shots[what]}">`;
}

const made = {};
let studio = null;
function stage() {
  if (!studio) {
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffffff, 2.5);
    r.setSize(384, 144, false); sun.position.set(-3, 4, 2); scene.add(new THREE.HemisphereLight(0xffffff, 0x55504a, 2.6), sun);
    studio = { r, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20) };
  }
  return studio;
}
export function gunIcon(kind, att) { // a side view on a clear ground, made once for each gun and what is on it
  const key = kind + Object.values(att ?? {}).join();
  if (made[key]) return made[key];
  const { r, scene, cam } = stage(), gun = dress(makeGun(kind), att).obj, box = new THREE.Box3().setFromObject(gun), at = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const half = Math.max(size.z / 2, size.y * 4 / 3) * 1.05;
  Object.assign(cam, { left: -half, right: half, top: half * 3 / 8, bottom: -half * 3 / 8 }); cam.updateProjectionMatrix();
  cam.position.set(at.x - 5, at.y, at.z); cam.lookAt(at);
  scene.add(gun); r.render(scene, cam); scene.remove(gun);
  return made[key] = r.domElement.toDataURL();
}

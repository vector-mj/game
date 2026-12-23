// Pictures for the backpack, all photographed from models: guns from their own, supplies from items.js.
import * as THREE from '../../vendor/three.js';
import { makeGun } from './soldier.js';
import { makeItem } from './items.js';
import { dress } from './guns.js';

const shots = {};
export function itemIcon(kind, v) { // seen from a little above and to one side
  const what = kind === 'helmet' || kind === 'plate' || kind === 'pack' ? kind + (v ?? 2) : kind === 'att' ? 'att_' + v : kind === 'nade' || kind === 'wear' || kind === 'goggle' || kind === 'gear' ? v : kind;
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
    const rim = new THREE.DirectionalLight(0xdfe8ff, 3.5); rim.position.set(3, 2.5, -3); scene.add(rim); // picks dark things out from dark tiles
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

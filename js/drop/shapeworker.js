// Builds shapes off the main thread: every gun as the page opens, and soldiers as they are first seen.
import { buildBody } from './body.js';
import { wearParts } from './wear.js';
import { MODELS, gunShapes } from './guns.js';
import './melee.js'; // adds its own to the guns
import { OBJECTS, objectShapes } from './objects.js';
import './gearmodels.js';
import { build } from './undead.js';
import { paintSkin } from './transport.js';
import { paintLivery } from './livery.js';

// copied, not handed over: some shapes are kept here and given out again
const pack = g => ({ attributes: Object.entries(g.attributes).map(([n, a]) => [n, a.array, a.itemSize, a.normalized]), index: g.index?.array, morph: g.morphAttributes.position?.[0].array });

onmessage = async ({ data: { plane, livery, guns, dead, key, look, seed, name, face, lod, k } }) => {
  if (plane) { const maps = paintSkin(plane); return postMessage({ maps }, maps); }
  if (livery) { const maps = paintLivery(livery); return postMessage({ maps }, maps); }
  if (dead) return postMessage({ key, ...pack(build(...dead)) });
  if (guns) {
    for (const gun in MODELS) {
      await new Promise(r => setTimeout(r)); // a soldier asked for meanwhile goes first
      postMessage({ gun, sets: gunShapes(gun).map(set => set && set.map(pack)) });
    }
    for (const object in OBJECTS) {
      await new Promise(r => setTimeout(r));
      postMessage({ object, sets: objectShapes(object).map(pack) });
    }
    return;
  }
  postMessage({ key, ...pack(name ? wearParts(name, face, lod)[k][0] : buildBody(look, seed, lod)) });
};

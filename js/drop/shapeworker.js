// Builds soldiers' shapes off the main thread: a near one takes a tenth of a second or more.
import { buildBody } from './body.js';
import { wearParts } from './wear.js';

onmessage = ({ data: { key, look, seed, name, face, lod, k } }) => {
  const g = name ? wearParts(name, face, lod)[k][0] : buildBody(look, seed, lod);
  const attributes = Object.entries(g.attributes).map(([n, a]) => [n, a.array, a.itemSize, a.normalized]), index = g.index?.array;
  postMessage({ key, attributes, index }, [...new Set([...attributes.map(a => a[1].buffer), ...(index ? [index.buffer] : [])])]);
};

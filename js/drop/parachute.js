// A ram-air parachute: a canopy of cells open at the front, ribs between them, lines gathered to four risers,
// the slider, and the harness on the jumper. It inflates as it opens and breathes in flight.
import * as THREE from '../../vendor/three.js';

const V = THREE.Vector3, { PI, sin, cos, min, max, sqrt, floor } = Math;
const CELLS = 9, SPAN = 7.8, CHORD = 3.1, ARC = 6.2;
const COLOURS = [[0x66724a, 0x7d8a5c], [0x8a7c56, 0xa3946a], [0x59636b, 0x727d86], [0x4f5a3c, 0x8a4a2c]];

// a point of the canopy: s across (-1..1), c from the front edge to the back, side 1 top, -1 bottom.
// open 0..1 takes it from a bundle to full width, sway lifts and twists the tips
function canopyPoint(s, c, side, open, sway, o) {
  const f = ((s + 1) / 2 * CELLS) % 1, bulge = sin(PI * (f < 1e-6 ? 0 : f)), foil = max(0, 0.6 * sqrt(c) - 0.13 * c - 0.36 * c * c + 0.1 * c ** 3 - 0.21 * c ** 4);
  const th = side > 0 ? foil * 3.9 + bulge * 0.15 * min(1, c * 5) * (1 - c * 0.7) : foil * 0.6 - bulge * 0.07 * (1 - c);
  const a = s * SPAN / 2 / ARC, r = ARC + th;
  o.set(r * sin(a), r * cos(a) - ARC + c * 0.18, (0.45 - c) * CHORD);
  o.y += sway * 0.14 * s * s; o.z += sway * 0.07 * s * (1 - c);
  if (open < 1) { // bunched up: narrow, folded, hanging loose
    const k = 1 - open, fold = sin(s * 17) * 0.5 + sin(c * 11 + s * 5) * 0.3;
    o.x *= 1 - 0.86 * k; o.y += k * (fold * 0.55 - 0.7 * sin(c * PI)) * (1 - 0.5 * open); o.z = o.z * (1 - 0.45 * k) + k * fold * 0.25;
  }
  return o;
}

function canopy(colours) {
  const pos = [], uv = [], col = [], idx = [], at = [], tint = new THREE.Color(), q = new V();
  function sheet(nu, nv, map, hex, u0 = 0) {
    const base = at.length; tint.set(hex);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      at.push(map(i / nu, j / nv)); uv.push(u0 + i / nu, j / nv); col.push(tint.r, tint.g, tint.b); pos.push(0, 0, 0);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i; idx.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2); }
  }
  const edge = k => k / CELLS * 2 - 1;
  for (let k = 0; k < CELLS; k++) {
    const hex = colours[k === 0 || k === CELLS - 1 || k === (CELLS - 1) / 2 ? 1 : 0], across = u => edge(k + u);
    sheet(6, 9, (u, v) => [across(u), v, 1], hex);
    sheet(6, 8, (u, v) => [across(u), 0.09 + v * 0.91, -1], hex); // the bottom starts behind the mouth
  }
  for (let k = 0; k <= CELLS; k++) sheet(1, 8, (u, v) => [edge(k), v, u * 2 - 1], 0x23261c); // ribs, seen in the mouths
  for (const s of [-1, 1]) sheet(5, 1, (u, v) => [s, 0.06 + u * 0.88, -1 - v * (1.4 * sin(PI * (0.15 + u * 0.7)))], colours[1]); // stabilisers
  const g = new THREE.BufferGeometry(), n = at.length;
  // the last part of a point's "side": below -1 hangs a stabiliser under the bottom skin
  const shape = (open, sway) => {
    const out = new Float32Array(n * 3);
    at.forEach(([s, c, side], i) => {
      if (side < -1.0001) { canopyPoint(s, c, -1, open, sway, q); q.y += side + 1; q.x *= 1.015; } else if (side > -1 && side < 1) { const a = canopyPoint(s, c, -1, open, sway, new V()); canopyPoint(s, c, 1, open, sway, q).lerp(a, (1 - side) / 2); } else canopyPoint(s, c, side, open, sway, q);
      q.toArray(out, i * 3);
    });
    return out;
  };
  const full = shape(1, 0);
  g.setAttribute('position', new THREE.BufferAttribute(full, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  g.morphAttributes.position = [new THREE.BufferAttribute(shape(0, 0), 3), new THREE.BufferAttribute(shape(1, 1), 3)];
  g.boundingSphere = new THREE.Sphere(new V(), 6);
  return g;
}

function cloth() { // ripstop squares, the seams of the panels and the tapes where lines are sewn on
  if (typeof OffscreenCanvas !== 'function') return null;
  const c = new OffscreenCanvas(256, 512), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, 256, 512);
  let s = 3; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 1400; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.12)'; g.fillRect(rnd() * 256, rnd() * 512, 3 + rnd() * 26, 2 + rnd() * 6); }
  g.fillStyle = 'rgba(0,0,0,0.13)';
  for (let x = 0; x < 256; x += 8) g.fillRect(x, 0, 1, 512);
  for (let y = 0; y < 512; y += 8) g.fillRect(0, y, 256, 1);
  g.fillStyle = 'rgba(0,0,0,0.4)';
  for (const x of [0, 125, 251]) g.fillRect(x, 0, 5, 512);
  for (const y of [0, 26, 180, 340, 505]) g.fillRect(0, y, 256, 5);
  g.fillStyle = 'rgba(255,255,255,0.45)';
  for (const x of [6, 118, 132, 244]) g.fillRect(x, 0, 1, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

let made = null;
function shared() {
  if (made) return made;
  const fabric = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: cloth() });
  fabric.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * 0.22;'); }; // light comes through it
  const web = new THREE.MeshLambertMaterial({ color: 0x2c2e24 });
  const strap = (pts, w = 0.045, t = 0.014) => band(new THREE.CatmullRomCurve3(pts.map(p => new V(...p))), pts.length * 5, w, t); // a flat band along points
  function band(curve, n, w, t) {
    const pos = [], idx = [], p = new V(), d = new V(), side = new V(), out = new V();
    for (let i = 0; i <= n; i++) {
      curve.getPointAt(i / n, p); curve.getTangentAt(i / n, d);
      out.set(p.x * 0.4, 0, p.z).normalize(); side.crossVectors(d, out).normalize(); out.crossVectors(side, d).normalize();
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pos.push(p.x + side.x * a * w / 2 + out.x * b * t / 2, p.y + side.y * a * w / 2 + out.y * b * t / 2, p.z + side.z * a * w / 2 + out.z * b * t / 2);
      if (i) for (let k = 0; k < 4; k++) { const a = (i - 1) * 4 + k, b = (i - 1) * 4 + (k + 1) % 4; idx.push(a, b, a + 4, b, b + 4, a + 4); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    return g.toNonIndexed();
  }
  const merge = list => {
    const g = new THREE.BufferGeometry(), all = list.map(x => (x.index ? x.toNonIndexed() : x).attributes.position.array), a = new Float32Array(all.reduce((n, x) => n + x.length, 0));
    all.reduce((n, x) => (a.set(x, n), n + x.length), 0);
    g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.computeVertexNormals();
    return g;
  };
  // the harness, in the chest's own space
  const harness = merge([
    ...[-1, 1].map(x => strap([[x * 0.1, -0.3, 0.15], [x * 0.11, -0.08, 0.17], [x * 0.12, 0.12, 0.165], [x * 0.14, 0.23, 0.08], [x * 0.15, 0.24, -0.06], [x * 0.11, 0.1, -0.17], [x * 0.08, -0.18, -0.16]])),
    strap([[-0.11, 0.02, 0.175], [0, 0.02, 0.19], [0.11, 0.02, 0.175]], 0.035),
    strap([[-0.17, -0.27, 0.05], [-0.09, -0.29, 0.155], [0.09, -0.29, 0.155], [0.17, -0.27, 0.05]], 0.055),
    new THREE.BoxGeometry(0.05, 0.035, 0.03).translate(0, 0.02, 0.2), new THREE.BoxGeometry(0.035, 0.07, 0.03).translate(-0.11, 0.1, 0.18), new THREE.BoxGeometry(0.035, 0.07, 0.03).translate(0.11, 0.1, 0.18),
  ]);
  made = { fabric, web, harness, loop: new THREE.TorusGeometry(0.1, 0.018, 5, 14).rotateX(PI / 2).scale(1, 2.2, 1.12), canopies: [], slider: new THREE.RingGeometry(0.3, 0.46, 4, 1, PI / 4).rotateX(-PI / 2).scale(1.2, 1, 0.8), sliderSkin: new THREE.MeshLambertMaterial({ color: 0x5c6644, emissive: 0x1c2014, side: THREE.DoubleSide }), line: new THREE.LineBasicMaterial({ color: 0x1d1e19 }) };
  return made;
}

// where the lines hang from: under four ribs each side, two along the chord at the front and two behind
const HOLDS = [], TIPS = [0.1, 0.33, 0.62, 0.9];
for (const s of [-1, 1]) for (const e of [1, 3, 5, 7, 9]) HOLDS.push(s * e / CELLS);

export function makeChute(seed = 0) {
  const M = shared(), k = (seed >>> 0) % COLOURS.length, g = new THREE.Group();
  const sail = new THREE.Mesh(M.canopies[k] ??= canopy(COLOURS[k]), M.fabric);
  sail.castShadow = true; sail.frustumCulled = false;
  const count = HOLDS.length * TIPS.length * 4 + 4 * 2; // to the gathers, on to the links, the risers' edges
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array((count) * 3), 3)), M.line);
  const risers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.web, 4), slider = new THREE.Mesh(M.slider, M.sliderSkin);
  const harness = new THREE.Mesh(M.harness, M.web), loops = new THREE.InstancedMesh(M.loop, M.web, 2);
  lines.frustumCulled = risers.frustumCulled = loops.frustumCulled = false;
  g.add(sail, lines, risers, slider, harness, loops);
  const P = new V(), Q = new V(), link = [0, 1, 2, 3].map(() => new V()), from = new V(), mid = new V(), m = new THREE.Matrix4(), turn = new THREE.Quaternion(), yawQ = new THREE.Quaternion(), UP = new V(0, 1, 0), one = new V();
  let age = 0;
  // all places are from the jumper's feet
  g.userData.update = (dt, t, yaw, pos, Wp, Wq) => {
    age += dt;
    const o = min(1, age / 1.5), open = o < 1 ? 1 - (1 - o) ** 2 * cos(o * 4) : 1, roll = sin(t * 1.1) * 0.045, breath = sin(t * 2.3) * 0.5 + sin(t * 3.7) * 0.35;
    sail.position.set(0, 3.4 + 3.3 * min(1, open), 0); sail.rotation.set(0.07 * sin(t * 0.7), yaw, roll);
    sail.morphTargetInfluences[0] = 1 - open; sail.morphTargetInfluences[1] = breath * min(1, open);
    sail.updateMatrix();
    yawQ.setFromAxisAngle(UP, yaw);
    // the four connector links, above the shoulders
    for (let i = 0; i < 4; i++) {
      const x = i < 2 ? 1 : -1, z = i % 2 ? -1 : 1, sh = Wp[x > 0 ? 6 : 9];
      link[i].set(x * 0.2, 0, z * 0.09).applyQuaternion(yawQ).add(sh).sub(pos); link[i].y += 0.55;
    }
    const lp = lines.geometry.attributes.position; let n = 0;
    const seg = (a, b) => { lp.setXYZ(n++, a.x, a.y, a.z); lp.setXYZ(n++, b.x, b.y, b.z); };
    HOLDS.forEach(s => TIPS.forEach((c, j) => {
      const L = (s > 0 ? 0 : 2) + (j < 2 ? 0 : 1);
      canopyPoint(s, c, -1, min(1, open), breath, P); if (Math.abs(s) === 1) P.y -= 0.5;
      P.applyMatrix4(sail.matrix);
      // pairs of neighbouring lines join part way down, then run on together
      canopyPoint(s - Math.sign(s) / CELLS, c, -1, min(1, open), breath, mid).applyMatrix4(sail.matrix).lerp(P, 0.5).lerp(link[L], 0.55);
      seg(P, mid); seg(mid, link[L]);
    }));
    link.forEach((l, i) => {
      from.copy(Wp[i < 2 ? 6 : 9]).sub(pos); from.y += 0.07;
      Q.subVectors(l, from); const len = Q.length();
      risers.setMatrixAt(i, m.compose(P.addVectors(from, l).multiplyScalar(0.5), turn.setFromUnitVectors(UP, Q.multiplyScalar(1 / len)), one.set(0.035, len, 0.012)));
      seg(from, l);
    });
    lines.geometry.setDrawRange(0, n); lp.needsUpdate = true; risers.instanceMatrix.needsUpdate = true;
    // the slider starts up at the canopy and slides down to the links as the cells fill
    slider.position.addVectors(link[0], link[3]).multiplyScalar(0.5); slider.position.y += 0.25 + 2.2 * (1 - o) ** 2; slider.rotation.set(sin(t * 9) * 0.06, yaw, sin(t * 7) * 0.05);
    harness.position.copy(Wp[3]).sub(pos); harness.quaternion.copy(Wq[3]);
    [12, 15].forEach((b, i) => loops.setMatrixAt(i, m.compose(P.set(0, -0.09, 0).applyQuaternion(Wq[b]).add(Wp[b]).sub(pos), Wq[b], one.set(1, 0.3, 1))));
    loops.instanceMatrix.needsUpdate = true;
  };
  g.userData.fold = () => { age = 0; };
  return g;
}

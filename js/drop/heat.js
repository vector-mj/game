// What the goggles add on top of the picture: warm stand-ins for what is too far to draw, and bloom round bright lights. Two draws.
import * as THREE from '../../vendor/three.js';
import { headUnder } from './swim.js';

export const HEAT_RANGE = 1200; // metres
const MIN_PX = 11, READ_PX = 16; // smallest shape, and the height at which a drawn body reads by itself
const MOST = 192, RAYS = 4; // shapes at once, and lines of sight tested in one frame

// the rule for one warm thing: null if nothing is added, else its height in pixels and its brightness
export function warmth(d, tall, fov, screenH, ratio, drawn) {
  if (d > HEAT_RANGE) return null;
  const px = tall / (d * 2 * Math.tan(fov * Math.PI / 360)) * screenH;
  if (drawn && px >= READ_PX * ratio) return null;
  return { px: Math.min(96 * ratio, Math.max(px, MIN_PX * ratio)), glow: 1 - 0.4 * THREE.MathUtils.smoothstep(d, 80, 900) };
}
export const sunk = a => a.swim ? headUnder(a.s.pos.y) : a.s.pos.y + (a.state === 'dead' || a.state === 'down' ? 0.3 : 1.5) < 0;

const VERT = `uniform float uH; attribute float size, glow, pull, kind; varying float vGlow, vKind;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  mv.xyz *= max(0.5, 1.0 - pull / length(mv.xyz)); // drawn a little nearer, so the ground at its feet does not eat it
  gl_Position = projectionMatrix * mv;
  if (kind < 0.5) gl_Position.y += size / uH * gl_Position.w; // a body stands on its feet
  gl_Position.z = min(gl_Position.z, gl_Position.w * 0.999999); // past the far plane too
  gl_PointSize = size; vGlow = glow; vKind = kind;
}`;
const FRAG = `uniform vec3 uTint; varying float vGlow, vKind;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  if (vKind > 2.5) { float a = max(0.0, 1.0 - length(p)); gl_FragColor = vec4(uTint * a * a * vGlow, 1.0); return; } // bloom, added
  float r; // 0 upright, 1 lying, 2 an engine: below 1 is inside
  if (vKind < 0.5) r = min(length((p - vec2(0.0, -0.68)) / vec2(0.2, 0.22)), length((p - vec2(0.0, 0.14)) / vec2(0.36, 0.84)));
  else r = length(p / vec2(1.0, vKind < 1.5 ? 0.45 : 0.62));
  if (r > 1.3) discard;
  float core = 1.0 - smoothstep(0.85, 1.05, r);
  gl_FragColor = vec4(vec3(vGlow * core), max(core, 0.55 * (1.0 - smoothstep(1.0, 1.3, r)))); // a dark rim sets it off from pale ground
}`;

function layer(bloom) {
  const g = new THREE.BufferGeometry(), at = (name, n) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(MOST * n), n).setUsage(THREE.DynamicDrawUsage)).getAttribute(name);
  const A = { position: at('position', 3), size: at('size', 1), glow: at('glow', 1), pull: at('pull', 1), kind: at('kind', 1) };
  const uniforms = { uH: { value: 720 }, uTint: { value: new THREE.Color(0x8fa88f) } };
  const points = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: bloom ? THREE.AdditiveBlending : THREE.NormalBlending }));
  points.frustumCulled = false; points.renderOrder = 20; points.visible = false;
  let n = 0;
  return {
    points,
    start(screenH) { n = 0; uniforms.uH.value = screenH; },
    add(p, size, glow, pull, kind) {
      if (n >= MOST) return;
      A.position.setXYZ(n, p.x, p.y, p.z); A.size.setX(n, size); A.glow.setX(n, glow); A.pull.setX(n, pull); A.kind.setX(n, kind); n++;
    },
    end() { g.setDrawRange(0, n); points.visible = n > 0; if (n) for (const k in A) A[k].needsUpdate = true; },
    get count() { return n; },
  };
}

export function makeGlows({ scene, renderer, world, fx }) {
  const warm = layer(false), bloom = layer(true), seen = new WeakMap(), view = new THREE.Frustum(), M = new THREE.Matrix4(), want = [];
  const eye = new THREE.Vector3(), to = new THREE.Vector3(), top = new THREE.Vector3(), size = new THREE.Vector2();
  scene.add(warm.points, bloom.points);
  let frame = 0;
  const clear = (x, y, z) => {
    to.set(x, y, z).sub(eye);
    const len = to.length();
    if (len < 1) return true;
    to.divideScalar(len);
    for (let t = 16; t < len - 8; t += 16) if (eye.y + to.y * t < (world.height?.(eye.x + to.x * t, eye.z + to.z * t) ?? -1e9) - 0.5) return false; // most hidden ones are behind a hill: cheap to tell
    return !world.ray(eye, to, len - 0.7).what;
  };
  // key: what it is; p: where it stands; tall and high: its height, and how far above p to look for it
  function mark(camera, key, p, tall, high, drawn, pull, kind) {
    const w = warmth(eye.distanceTo(p), tall, camera.fov, size.y, renderer.getPixelRatio?.() ?? 1, drawn);
    if (!w || !view.containsPoint(to.set(p.x, p.y + high, p.z))) return;
    let s = seen.get(key);
    if (!s) seen.set(key, s = { p: new THREE.Vector3(), at: -1e9, ok: false });
    s.p.copy(p); s.w = w; s.high = high; s.pull = pull; s.kind = kind;
    want.push(s);
  }

  function heat(G, camera) {
    const me = G.me;
    for (const a of G.agents ?? []) {
      if (a === me || a.inJail !== me.inJail || !['ground', 'down', 'fall', 'chute'].includes(a.state) || sunk(a)) continue;
      const lying = a.state === 'down' || a.prone, tall = a.swim ? 0.6 : lying ? 1.5 : a.crouch ? 1.25 : 1.8;
      const p = a.swim ? top.set(a.s.pos.x, 0, a.s.pos.z) : a.s.pos; // a swimmer: only what is above the water
      mark(camera, a, p, tall, lying ? 0.35 : tall * 0.85, a.vis, 1.2, lying && !a.swim ? 1 : 0);
    }
    for (const z of G.horde?.list ?? []) {
      if (z.state === 'dead' || z.s.pos.y + 1.5 < 0) continue;
      const tall = (z.K.low || z.crawl ? 0.8 : 1.8) * z.K.size;
      mark(camera, z, z.s.pos, tall, tall * 0.85, true, 1.2, z.K.low || z.crawl ? 1 : 0);
    }
    for (const R of G.rides ?? []) { // engines: running, or burning
      if (R.dead || R === me.ride || R.pos.y < -1 || !(R.crew.some(Boolean) || R.spin > 0.1 || R.stage > 2)) continue;
      const at = R.enginePos ??= new THREE.Vector3();
      at.set(...R.T.engine).applyQuaternion(R.mesh.quaternion).add(R.pos);
      mark(camera, R, at, 1.6, 0.6, false, 2.8, 2);
    }
    const S = G.ship;
    if (S && S.wait <= 0 && !S.crew.includes(me) && (S.crew.some(Boolean) || !S.landed)) mark(camera, S, S.pos, 6, 0.5, false, 12, 2);
  }

  return {
    warm,
    update(G, camera, vision, dark) {
      frame++; want.length = 0;
      renderer.getDrawingBufferSize?.(size) ?? size.set(1280, 720);
      warm.start(size.y); bloom.start(size.y);
      if (camera && vision) {
        camera.updateMatrixWorld();
        view.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        view.planes[4].constant = 1e9; // no far end
        eye.setFromMatrixPosition(camera.matrixWorld);
      }
      if (camera && vision === 'heat' && G.me && eye.y > 0) {
        heat(G, camera);
        // the longest unchecked first: a wall or a hill between hides it
        const due = want.slice().sort((a, b) => a.at - b.at).slice(0, RAYS);
        for (const s of due) { s.at = frame; s.ok = clear(s.p.x, s.p.y + s.high, s.p.z); }
        for (const s of want) if (s.ok && frame - s.at < 90) warm.add(s.p, s.w.px, s.w.glow, s.pull, s.kind);
      } else if (camera && vision === 'nv') {
        const r = renderer.getPixelRatio?.() ?? 1;
        if (dark > 0.05) for (const L of world.lamps ?? []) {
          const d = eye.distanceTo(L);
          if (d < 700 && view.containsPoint(to.set(L.x, L.y, L.z))) bloom.add(L, Math.max(14, Math.min(90, 1400 / d)) * r, dark * 0.8, 1, 3);
        }
        for (const p of fx?.firing?.() ?? []) bloom.add(p, Math.max(26, Math.min(150, 2600 / Math.max(1, eye.distanceTo(p)))) * r, 1, 1, 3);
      }
      warm.end(); bloom.end();
    },
  };
}

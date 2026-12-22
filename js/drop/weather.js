// Weather for one match. It sets no light of its own: it gives factors, to be laid over whatever hour it is.
// W.sun and W.ambient scale the two lights, W.range the seeing distance (yours and the bots'), W.grey (0..1) washes the haze out.
import * as THREE from '../../vendor/three.js';
import { time, cover, gloom } from './look.js';

export const KINDS = { // how often, sun, ambient, range, grey, cloud cover, raining
  clear: { odds: 5, sun: 1, ambient: 1, range: 1, grey: 0, cover: 0 },
  cloudy: { odds: 2, sun: 0.45, ambient: 1.05, range: 0.95, grey: 0.6, cover: 0.85 },
  rain: { odds: 1.5, sun: 0.25, ambient: 0.9, range: 0.6, grey: 0.85, cover: 1, gloom: 0.45, rain: true },
  fog: { odds: 1, sun: 0.55, ambient: 1.1, range: 0.32, grey: 0.95, cover: 0.95 },
};
export const pick = (r = Math.random()) => { let t = r * Object.values(KINDS).reduce((a, k) => a + k.odds, 0); return Object.keys(KINDS).find(k => (t -= KINDS[k].odds) < 0) ?? 'clear'; };
const GREY = new THREE.Color(0x9aa2a8);

export function makeWeather(scene, drops) {
  // streaks in a box that goes with the eye: the card moves them, one draw
  const p = new Float32Array(drops * 6), tail = new Float32Array(drops * 2);
  let seed = 3;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < drops; i++) { const at = [rnd() * 40, rnd() * 24, rnd() * 40]; p.set(at, i * 6); p.set(at, i * 6 + 3); tail[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('tail', new THREE.BufferAttribute(tail, 1));
  const dry = { value: 0 };
  const rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: time, uDry: dry },
    vertexShader: `uniform float uTime, uDry; attribute float tail; varying float vA;
void main() {
  vec3 box = vec3(40.0, 24.0, 40.0);
  vec3 q = mod(position + vec3(1.5, -16.0, 0.6) * uTime - cameraPosition, box) - box * 0.5;
  vA = length(q.xz) < uDry ? 0.0 : 0.6 * (1.0 - tail * 0.7); // none under a roof
  q += vec3(-0.05, 0.55, -0.02) * tail;
  gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + q, 1.0);
}`,
    fragmentShader: 'varying float vA; void main() { if (vA <= 0.0) discard; gl_FragColor = vec4(0.75, 0.8, 0.88, vA); }',
  }));
  rain.frustumCulled = false; rain.visible = false; scene.add(rain);
  const UP = { x: 0, y: 1, z: 0 };
  let look = 0;
  const W = {
    kind: 'clear', gloom: 0, ...KINDS.clear,
    set(kind) { Object.assign(W, { rain: false, gloom: 0 }, KINDS[kind] ?? KINDS.clear, { kind: KINDS[kind] ? kind : 'clear' }); cover.value = W.cover; gloom.value = W.gloom; rain.visible = !!W.rain; },
    haze(color) { return color.lerp(GREY, W.grey).multiplyScalar(1 - W.gloom); }, // give it a fresh copy of the hour's haze colour
    tick(dt, eye, world, inside) { // is there a roof over the eye; inside: a room with none of it
      rain.visible = !!W.rain && !inside;
      if (rain.visible && (look -= dt) <= 0) { look = 0.25; dry.value = world.ray(eye, UP, 30).what === 'wall' ? 7 : 0; }
    },
  };
  return W;
}

// Day turns to night in a match, and the goggles that see in it. Dimming is the exposure and the haze, so no shader changes.
import * as THREE from '../../vendor/three.js';

export const DAY = 150, DUSK = 60, DARKNESS = 240, DAWN = 60, CYCLE = 600; // seconds: day, dusk, night, dawn, day again
export function darkAt(t) { // 0 by day, 1 in the night
  const u = ((t % CYCLE) + CYCLE) % CYCLE, k = u < DAY + DUSK ? (u - DAY) / DUSK : 1 - (u - DAY - DUSK - DARKNESS) / DAWN;
  return Math.min(1, Math.max(0, k));
}
export const GOGGLES = { nv: { name: 'Night goggles' }, heat: { name: 'Heat goggles' } };

const GEO = new THREE.BoxGeometry(0.24, 0.09, 0.08), EYE = new THREE.CylinderGeometry(0.035, 0.04, 0.09, 8).rotateX(Math.PI / 2), LENS = new THREE.CircleGeometry(0.028, 8), mats = {};
export function goggleMesh(k) { // lying on the floor; the lenses glint, so they can be found in the dark
  const g = new THREE.Group(), body = mats.body ??= new THREE.MeshLambertMaterial({ color: 0x3a4032 });
  const lens = mats[k] ??= new THREE.MeshBasicMaterial({ color: k === 'nv' ? 0x6dff8a : 0xff9a30, toneMapped: false });
  g.add(new THREE.Mesh(GEO, body));
  for (const x of [-0.06, 0.06]) {
    const a = new THREE.Mesh(EYE, body), b = new THREE.Mesh(LENS, lens);
    a.position.set(x, 0, 0.08); b.position.set(x, 0, 0.127); g.add(a, b);
  }
  return g;
}
const UP = new THREE.Vector3(0, 1, 0);
export const indoor = (world, p) => world.ray(new THREE.Vector3(p.x, p.y + 0.6, p.z), UP, 14).what === 'wall'; // a roof overhead

// the warm glow towards the sun goes out with the light
THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('* 0.6);', '* 0.6 * smoothstep(0.05, 0.4, fogColor.g));');

const NIGHT_FOG = new THREE.Color(0x05080f), HOT_FOG = new THREE.Color(0x1c1c1c), NV_FOG = new THREE.Color(0x30343a);
const SUNLIGHT = new THREE.Color(0xffe4bc), MOONLIGHT = new THREE.Color(0x7f9be0), lerp = (a, b, t) => a + (b - a) * t;
export const HOT = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false }), WARM = new THREE.MeshBasicMaterial({ color: 0x9a9a9a, toneMapped: false, fog: false });
function paint(mesh, hot) { // swap a body's skin, and give its own back
  if (hot) { mesh.userData.cold ??= mesh.material; mesh.material = hot; }
  else if (mesh.userData.cold) mesh.material = mesh.userData.cold;
}

export function makeNight({ scene, renderer, sun, canvas }) {
  const EXPOSE = renderer.toneMappingExposure, DAY_FOG = scene.fog.color.clone();
  const over = typeof document === 'undefined' ? null : document.getElementById('vision');
  let shown = null;
  return {
    update(G, weather) { // after the camera: it has set how far the haze is
      const d = G?.dark ?? 0, v = G?.me.vision ?? null;
      if (v !== shown) {
        shown = v;
        canvas.style.filter = v === 'nv' ? 'grayscale(1) sepia(1) hue-rotate(55deg) saturate(3.2) contrast(1.15)' : v === 'heat' ? 'grayscale(1) contrast(1.3)' : '';
        if (over) { over.hidden = !v; over.className = v ?? ''; }
      }
      renderer.toneMappingExposure = v === 'nv' ? lerp(2.4, 1.1, d) : v === 'heat' ? lerp(0.45, 0.6, d) : lerp(EXPOSE, 0.11, d);
      scene.fog.color.copy(DAY_FOG);
      weather?.haze(scene.fog.color); // night is laid over whatever weather it is
      scene.fog.color.lerp(v === 'nv' ? NV_FOG : v === 'heat' ? HOT_FOG : NIGHT_FOG, v ? Math.max(d, 0.5) : d);
      if (!v) { scene.fog.far *= lerp(1, 0.6, d); scene.fog.near *= lerp(1, 0.25, d); }
      sun.color.copy(SUNLIGHT).lerp(MOONLIGHT, d);
      if (!G) return;
      for (const a of G.agents) paint(a.s.mesh, v === 'heat' && a !== G.me ? a.state === 'dead' || a.state === 'out' ? WARM : HOT : null);
      G.horde?.heat(v === 'heat');
    },
  };
}

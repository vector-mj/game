// Day turns to night in a match, and the goggles that see in it. Dimming is the exposure and the haze, so no shader changes.
import { METAL } from './gunkit.js';
import * as THREE from '../../vendor/three.js';
import { gloom } from './look.js';
import { makeGlows, sunk } from './heat.js';

export const DAY = 150, DUSK = 60, DARKNESS = 240, DAWN = 60, CYCLE = 600; // seconds: day, dusk, night, dawn, day again
export function darkAt(t) { // 0 by day, 1 in the night
  const u = ((t % CYCLE) + CYCLE) % CYCLE, k = u < DAY + DUSK ? (u - DAY) / DUSK : 1 - (u - DAY - DUSK - DARKNESS) / DAWN;
  return Math.min(1, Math.max(0, k));
}
export const GOGGLES = { nv: { name: 'Night goggles' }, heat: { name: 'Heat goggles' } };

const UP = new THREE.Vector3(0, 1, 0);
export const indoor = (world, p) => world.ray(new THREE.Vector3(p.x, p.y + 0.6, p.z), UP, 14).what === 'wall'; // a roof overhead

// the warm glow towards the sun goes out with the light
THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('* 0.6);', '* 0.6 * smoothstep(0.05, 0.4, fogColor.g));');

const NIGHT_SKY = new THREE.Color(0x9db4e8), NIGHT_GROUND = new THREE.Color(0x56607a), NIGHT_FOG = new THREE.Color(0x1d2a44), HOT_FOG = new THREE.Color(0x1c1c1c), NV_FOG = new THREE.Color(0x30343a);
const SUNLIGHT = new THREE.Color(0xffe4bc), MOONLIGHT = new THREE.Color(0x7f9be0), lerp = (a, b, t) => a + (b - a) * t;
export const HOT = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false }), WARM = new THREE.MeshBasicMaterial({ color: 0x9a9a9a, toneMapped: false, fog: false });
function paint(mesh, hot) { // swap a skin, and give its own back
  if (hot) { mesh.userData.cold ??= mesh.material; mesh.material = hot; }
  else if (mesh.userData.cold) mesh.material = mesh.userData.cold;
}
// every level of detail of a body, its suit and its mask
const paintBody = (s, hot) => { for (const c of s.obj.children) if (c.isLOD) for (const l of c.levels) paint(l.object, hot); };

// lamps are faked: a glow at the bulb and a pool of light under it, two draws for the whole island, no real lights
function lampLight(world) {
  const px = new Uint8Array(32 * 32 * 4);
  for (let i = 0; i < 32 * 32; i++) { const d = Math.hypot(i % 32 - 15.5, (i / 32 | 0) - 15.5) / 15.5; px.set([255, 255, 255, 255 * Math.max(0, 1 - d) ** 2], i * 4); }
  const map = new THREE.DataTexture(px, 32, 32); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  const look = { map, color: 0xffb45e, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false };
  const glow = [], p = [], uv = [], N = 4;
  for (const L of world.lamps ?? []) {
    glow.push(L.x, L.y, L.z);
    const at = (i, j) => { const x = L.x + (i / N * 2 - 1) * L.r, z = L.z + (j / N * 2 - 1) * L.r; return [[x, world.floor(x, z, L.floor) + 0.04, z], [i / N, j / N]]; };
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) { const [v, t] = at(i + a, j + b); p.push(...v); uv.push(...t); }
  }
  const geo = list => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
  const halo = new THREE.Points(geo(glow), new THREE.PointsMaterial({ ...look, size: 1.5 }));
  const pool = new THREE.Mesh(geo(p).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)), new THREE.MeshBasicMaterial({ ...look, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const group = new THREE.Group(); group.add(halo, pool); group.visible = false;
  return { group, set(d) { group.visible = d > 0.05; halo.material.opacity = d; pool.material.opacity = d * 0.45; } };
}

let noise = null;
function grain() { // one tile of speckle for the night goggles
  if (noise) return noise;
  const c = document.createElement('canvas'), n = 128; c.width = c.height = n;
  const g = c.getContext('2d'), img = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const v = Math.random() * 255; img.data.set([v, v, v, 255], i * 4); }
  g.putImageData(img, 0, 0);
  return noise = `url(${c.toDataURL()})`;
}

export function makeNight({ scene, renderer, sun, hemi, canvas, world, vis, fx }) {
  const SUN = sun.intensity, HEMI = hemi.intensity, SKY = hemi.color.clone(), GROUND = hemi.groundColor.clone(), lamps = lampLight(world), glows = makeGlows({ scene, renderer, world, fx });
  scene.add(lamps.group);
  const EXPOSE = renderer.toneMappingExposure, DAY_FOG = scene.fog.color.clone();
  const over = typeof document === 'undefined' ? null : document.getElementById('vision');
  let shown = null, set = EXPOSE, bright = 1; // bright: the Brightness slider, as a share of the usual
  return {
    update(G, weather, camera) { // after the camera: it has set how far the haze is
      if (renderer.toneMappingExposure !== set) bright = renderer.toneMappingExposure / EXPOSE; // the lobby's slider writes it there
      const jail = !!G?.me.inJail, d = jail ? 0 : G?.dark ?? 0, v = G?.me.vision ?? null; // the jail is under a roof with its own lamps: no hour, no weather
      if (v !== shown) {
        shown = v;
        canvas.style.filter = v === 'nv' ? 'grayscale(1) sepia(1) hue-rotate(58deg) saturate(2.6) contrast(1.1) brightness(1.05)' : v === 'heat' ? 'grayscale(1) contrast(1.3)' : '';
        if (over) { over.hidden = !v; over.className = v ?? ''; if (v === 'nv') over.style.setProperty('--grain', grain()); }
      }
      renderer.toneMappingExposure = v === 'nv' ? lerp(1.6, 1, d) : v === 'heat' ? lerp(0.45, 0.6, d) : lerp(EXPOSE, 0.62, d);
      scene.fog.color.copy(DAY_FOG);
      weather?.haze(scene.fog.color); // night is laid over whatever weather it is
      scene.fog.color.lerp(v === 'nv' ? NV_FOG : v === 'heat' ? HOT_FOG : NIGHT_FOG, v ? Math.max(d, 0.5) : d);
      if (!v) { scene.fog.far *= lerp(1, 0.8, d); scene.fog.near *= lerp(1, 0.6, d); }
      else { scene.fog.near = vis * 0.8; scene.fog.far = Math.max(scene.fog.far, vis * 3); } // goggles see far, fainter the farther
      sun.color.copy(SUNLIGHT).lerp(MOONLIGHT, d);
      lamps.set(d);
      METAL.envMapIntensity = lerp(1, 0.3, d); // the guns mirror less of a night sky
      gloom.value = lerp(weather?.gloom ?? 0, 0.8, d); // only the sky reads it: a night sky, not dusk
      // the moon gets through cloud enough to see by, and the sky fills the shade and the rooms
      sun.intensity = SUN * lerp(weather?.sun ?? 1, Math.max(weather?.sun ?? 1, 0.6), d);
      hemi.intensity = HEMI * (weather?.ambient ?? 1) * lerp(1, 1.4, d);
      hemi.color.copy(SKY).lerp(NIGHT_SKY, d); hemi.groundColor.copy(GROUND).lerp(NIGHT_GROUND, d);
      if (jail) { sun.color.set(0xdfe6d8); sun.intensity = 1.1; hemi.color.set(0xc4d2c4); hemi.groundColor.set(0x4c4a40); hemi.intensity = 1.5; renderer.toneMappingExposure = 0.9; scene.fog.near = 300; scene.fog.far = 600; }
      set = renderer.toneMappingExposure *= bright;
      world.jail.room?.material.color.setScalar(bright); // its walls take no exposure
      glows.update(G ?? {}, camera, G ? v : null, d);
      if (!G) return;
      const wet = camera && camera.position.y < 0;
      for (const a of G.agents) {
        const hot = v === 'heat' && a !== G.me && !sunk(a) && !(wet && a.s.pos.distanceTo(camera.position) > 25);
        paintBody(a.s, hot ? a.state === 'dead' || a.state === 'out' ? WARM : HOT : null);
      }
      G.horde?.heat(v === 'heat');
    },
  };
}

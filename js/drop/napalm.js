// The wall of fire napalm leaves, and burnt ground. The puffs are moved on the graphics card, so a strike costs next to nothing to run.
import * as THREE from '../../vendor/three.js';

export const WALL = { from: -15, to: 93, half: 15, high: 20, life: 14 }; // metres along the line from where it hits, to each side, up; seconds
const LONG = WALL.to - WALL.from, rand = (a = 1) => (Math.random() - 0.5) * a;

// a soft lumpy blob
function blob() {
  const n = 64, d = new Uint8Array(n * n * 4), h = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5; return s - Math.floor(s); };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n * 2 - 1, y = j / n * 2 - 1, l = noise(i / 9, j / 9) * 0.65 + noise(i / 4, j / 4) * 0.35, a = Math.max(0, Math.min(1, (1 - Math.hypot(x, y) - (0.5 - l) * 0.8) * 2.2)), o = (j * n + i) * 4;
    d[o] = d[o + 1] = d[o + 2] = 120 + l * 135; d[o + 3] = a * 255 * (Math.hypot(x, y) < 1 ? 1 : 0);
  }
  const t = new THREE.DataTexture(d, n, n);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
const VERT = `attribute vec4 aAt, aD; uniform float uAge, uLife;
varying vec2 vUv; varying vec4 vCol; varying float vA;
#include <fog_pars_vertex>
void main() {
  float t = uAge - aAt.w, smoke = aD.w, c = fract(t * mix(0.9, 0.17, smoke) + aD.x);
  float out_ = smoothstep(uLife, uLife - mix(4.0, 1.0, smoke), uAge);
  float size = aD.y * mix(0.7 + c * 0.7 - c * c * 0.7, 0.6 + c * 1.4, smoke) * smoothstep(0.0, 0.25, t) * mix(0.3 + 0.7 * out_, 1.0, smoke);
  vec3 p = aAt.xyz; p.y += c * aD.z + size * 0.4; p.x += sin(aD.x * 40.0 + uAge * 1.7) * (0.4 + c * mix(1.0, 6.0, smoke)) + c * c * smoke * 14.0;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  float a = aD.x * 6.283 + uAge * rotSign(aD.x) * 0.5, s = sin(a), co = cos(a);
  vec2 o = position.xy * size;
  mvPosition.xy += mix(position.xy * size * vec2(0.8, 1.35), vec2(co * o.x - s * o.y, s * o.x + co * o.y), smoke);
  gl_Position = projectionMatrix * mvPosition;
  vUv = position.xy * 0.5 + 0.5;
  vec3 fire = mix(vec3(2.6, 1.5, 0.35), vec3(1.7, 0.36, 0.02), smoothstep(0.02, 0.3, c)); fire = mix(fire, vec3(0.22, 0.025, 0.005), smoothstep(0.45, 1.0, c));
  vec3 soot = mix(vec3(0.32, 0.11, 0.03), vec3(0.028, 0.025, 0.023), smoothstep(0.0, 0.3, c));
  vCol = vec4(mix(fire, soot, smoke), mix(0.3 * (1.0 - c), 0.0, smoke));
  vA = step(0.0, t) * smoothstep(0.0, 0.12, c) * (1.0 - smoothstep(0.55, 1.0, c)) * mix(0.95 * out_, 0.92 * out_, smoke) * smoothstep(1.0, 7.0, -mvPosition.z + smoke * -4.0);
  #include <fog_vertex>
}`.replace('void main', 'float rotSign(float x) { return x < 0.5 ? -1.0 : 1.0; }\nvoid main');
const FRAG = `uniform sampler2D map; varying vec2 vUv; varying vec4 vCol; varying float vA;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(map, vUv);
  float a = t.a * vA;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vCol.rgb * (0.4 + t.r * 0.9), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vCol.a));
}`;

// a sheet laid over the ground, following its shape
function drape(scene, map, more) {
  const geo = new THREE.PlaneGeometry(1, 1, 24, 32).rotateX(-Math.PI / 2), flat = geo.attributes.position.array.slice();
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, ...more }));
  mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 1; scene.add(mesh);
  mesh.userData.lay = (ground, x, z, wide, long, yaw) => {
    const p = geo.attributes.position, s = Math.sin(yaw), c = Math.cos(yaw);
    for (let i = 0; i < p.count; i++) {
      const u = flat[i * 3] * wide, v = flat[i * 3 + 2] * long, wx = x + u * c + v * s, wz = z - u * s + v * c;
      p.setXYZ(i, wx, Math.max(0, ground(wx, wz)) + 0.12, wz);
    }
    p.needsUpdate = true; mesh.visible = true;
  };
  return mesh;
}

export function makeNapalm(scene, ground, low = false) {
  const FLAMES = low ? 260 : 640, SMOKE = low ? 110 : 260, N = FLAMES + SMOKE, map = blob();
  const quad = new THREE.PlaneGeometry(2, 2);
  const walls = Array.from({ length: 3 }, () => {
    const geo = new THREE.InstancedBufferGeometry(); geo.index = quad.index; geo.setAttribute('position', quad.attributes.position);
    for (const k of ['aAt', 'aD']) geo.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4));
    geo.instanceCount = N;
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), map: { value: map }, uAge: { value: 0 }, uLife: { value: WALL.life } },
      vertexShader: VERT, fragmentShader: FRAG, fog: true, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 6; scene.add(mesh);
    return { mesh, age: 0, x: 0, y: 0, z: 0, glow: drape(scene, map, { color: 0xff6a14, blending: THREE.AdditiveBlending, opacity: 0 }) };
  });
  const burnt = Array.from({ length: low ? 4 : 8 }, () => drape(scene, map, { color: 0x0b0907, opacity: 0.88 }));
  const light = new THREE.PointLight(0xff7a22, 0, 190, 1.4); scene.add(light);
  let next = 0, mark = 0;
  const api = {
    walls, counts: { flames: FLAMES, smoke: SMOKE },
    scorch(x, z, wide, long = wide, yaw = 0) { burnt[mark++ % burnt.length].userData.lay(ground, x, z, wide, long, yaw); },
    burst(x, z, dx, dz) { // dx, dz: the way it was flying, one long
      const w = walls[next++ % walls.length], at = w.mesh.geometry.attributes.aAt, d = w.mesh.geometry.attributes.aD, mid = (WALL.from + WALL.to) / 2;
      for (let i = 0; i < N; i++) {
        const smoke = i >= FLAMES, along = WALL.from + Math.random() * LONG, edge = Math.min(1, Math.min(along - WALL.from, WALL.to - along) / 14 + 0.35), across = rand(2) * (WALL.half - 3) * edge;
        const px = x + dx * along - dz * across, pz = z + dz * along + dx * across, tall = i % 4 === 0 && !smoke; // every fourth flame is a high tongue
        const y = Math.max(0, ground(px, pz)) + (smoke ? 7 + Math.random() * 7 : -0.4);
        at.setXYZW(i, px, y, pz, Math.max(0, along) / 110 + (smoke ? 0.5 : 0));
        if (smoke) d.setXYZW(i, Math.random(), 5.5 + Math.random() * 5.5, 30 + Math.random() * 40, 1);
        else d.setXYZW(i, Math.random(), (2.6 + Math.random() * 3.4) * (0.55 + 0.45 * edge), (tall ? 13 + Math.random() * 9 : 2 + Math.random() * 6) * edge, 0);
      }
      at.needsUpdate = d.needsUpdate = true;
      w.age = 0; w.mesh.visible = true; w.x = x + dx * mid; w.z = z + dz * mid; w.y = ground(w.x, w.z);
      const yaw = Math.atan2(dx, dz);
      w.glow.userData.lay(ground, w.x, w.z, WALL.half * 6, LONG * 1.5, yaw);
      api.scorch(w.x, w.z, WALL.half * 3, LONG * 1.2, yaw);
    },
    update(dt, eye) {
      let lit = null, far = 1e9;
      for (const w of walls) {
        if (!w.mesh.visible) continue;
        w.age += dt;
        const left = Math.max(0, Math.min(1, (WALL.life - w.age) / 4));
        w.mesh.material.uniforms.uAge.value = w.age;
        w.glow.material.opacity = 0.75 * left * (0.85 + 0.15 * Math.sin(w.age * 13));
        if (w.age > WALL.life + 5) { w.mesh.visible = w.glow.visible = false; continue; } // the smoke outlasts the fire
        const d = (w.x - eye.x) ** 2 + (w.z - eye.z) ** 2;
        if (left > 0 && d < far) { far = d; lit = w; }
      }
      if (lit) { light.position.set(lit.x, lit.y + 14, lit.z); light.intensity = 260 * Math.min(1, (WALL.life - lit.age) / 4) * (0.85 + 0.15 * Math.sin(lit.age * 17)); }
      else light.intensity = 0;
    },
    dispose() {
      scene.remove(light);
      for (const m of [...walls.flatMap(w => [w.mesh, w.glow]), ...burnt]) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
      map.dispose();
    },
  };
  return api;
}

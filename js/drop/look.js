// How the island looks: surface photos, ground, water, leaves, sky and haze. Nothing here blocks anything.
import * as THREE from '../../vendor/three.js';

export const SUN = new THREE.Vector3(0.55, 0.62, 0.4).normalize();
export const HORIZON = new THREE.Color(0xb9d0e0), TOP = new THREE.Color(0x3f74b8), GLOW = new THREE.Color(0xffd9a0);
// surface numbers: the first ones are the pictures in the strip, in order
export const S = { plain: 0, plaster: 1, brick: 2, tiles: 3, metal: 4, planks: 5, concrete: 6, grass: 7, earth: 8, rock: 9, sand: 10, asphalt: 11, paving: 12, bark: 13, soil: 14, stones: 15, boulder: 16, leaf: 20, glass: 21, grain: 22, cloth: 23, enamel: 24, glaze: 25 };
const LAYERS = 16;
export const time = { value: 0 }, cover = { value: 0 }, gloom = { value: 0 }; // how much of the sky is cloud, and how dark: see weather.js

const v3 = c => `vec3(${c.x ?? c.r}, ${c.y ?? c.g}, ${c.z ?? c.b})`;
// haze for everything with fog: a little in the near air, and warm towards the sun
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogDir;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogDir = mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = THREE.ShaderChunk.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogDir;');
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogFactor = 1.0 - (1.0 - smoothstep(fogNear, fogFar, vFogDepth)) * exp(-vFogDepth * 0.00035);
  float toSun = max(dot(normalize(vFogDir), normalize(mat3(viewMatrix) * ${v3(SUN)})), 0.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, ${v3(GLOW)}, pow(toSun, 5.0) * 0.6 * smoothstep(0.02, 0.12, fogColor.b - fogColor.r)), fogFactor);
#endif`;

const data = (px, w, h, more) => Object.assign(new THREE.DataTexture(px, w, h), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true }, more);

// noise that repeats, read by the shaders instead of working it out
const noiseTex = (() => {
  const N = 256, px = new Uint8Array(N * N * 4);
  let seed = 9;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const octaves = [8, 16, 32, 64].map(n => Array.from({ length: n * n }, rnd));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let t = 0;
    for (const [k, g] of octaves.entries()) {
      const n = 8 << k, fx = x / N * n, fy = y / N * n, i = fx | 0, j = fy | 0, u = (fx - i) ** 2 * (3 - 2 * (fx - i)), v = (fy - j) ** 2 * (3 - 2 * (fy - j));
      const a = g[j * n + i], b = g[j * n + (i + 1) % n], c = g[(j + 1) % n * n + i], d = g[(j + 1) % n * n + (i + 1) % n];
      t += (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) / (2 << k);
    }
    px.fill(Math.min(255, t * 272), (y * N + x) * 4, (y * N + x) * 4 + 4);
  }
  return data(px, N, N);
})();

// the pictures, grey until they arrive
function strip(size) {
  const px = new Uint8Array(size * size * 4 * LAYERS).fill(128);
  const tex = Object.assign(new THREE.DataArrayTexture(px, size, size, LAYERS), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  if (typeof Image === 'undefined') return tex;
  const im = new Image();
  im.onload = () => {
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    c.width = size; c.height = size * LAYERS; g.drawImage(im, 0, 0, c.width, c.height);
    px.set(g.getImageData(0, 0, c.width, c.height).data); tex.needsUpdate = true;
  };
  im.src = 'assets/drop/surfaces.webp';
  return tex;
}

const COMMON = `
uniform sampler2D uNoise; uniform highp sampler2DArray uTex; uniform float uTime;
varying vec3 vWP, vWN;
const float TILE[16] = float[](3.0, 2.0, 3.2, 2.4, 2.0, 4.0, 3.0, 3.0, 6.0, 3.0, 6.0, 3.0, 1.3, 3.2, 2.6, 4.5);
float nz(vec2 p) { return texture2D(uNoise, p).r; }
vec3 pic(int s, vec2 uv, vec2 dx, vec2 dy) { float k = 1.0 / TILE[s - 1]; return textureGrad(uTex, vec3(uv * k, float(s - 1)), dx * k, dy * k).rgb; }
vec3 lit(vec3 t) { return pow(t * 2.0, vec3(2.2)); } // 0.5 in a picture leaves the colour as it is
vec3 skyAt(float up) { return mix(${v3(HORIZON)}, ${v3(TOP)}, pow(clamp(up / 0.6, 0.0, 1.0), 0.8)); }
`;
const RELIEF = `
vec3 relief(vec3 at, vec3 n, float h) { // tilts the light by how the picture brightens
  vec3 sx = dFdx(at), sy = dFdy(at), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
}`;

function patch(mat, uniforms, vertex, head, colour, after = '') {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'uniform float uTime;\nvarying vec3 vWP, vWN;\n' + (vertex[0] ?? '') + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (vertex[1] ?? '') + '\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = COMMON + head + '\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + colour).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + after);
  };
  mat.customProgramCacheKey = () => colour + after;
  return mat;
}

export function materials({ rich, size, map, depth, half }) {
  const uniforms = { uTime: time, uNoise: { value: noiseTex }, uTex: { value: strip(size) }, uMap: { value: map }, uDepth: { value: depth } };

  // ---------- walls, roofs, wood, bark, rock and solid leaves ----------
  const prop = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), uniforms,
    ['attribute float surf; varying float vSurf;\n', `vSurf = surf;
if (abs(surf - 20.0) < 0.5) transformed.xz += sin(uTime * 1.4 + position.x * 0.35 + position.z * 0.27 + position.y) * vec2(0.07, 0.045);`],
    'varying float vSurf;\n' + RELIEF, `
int sf = int(vSurf + 0.5);
float bumpH = 0.0;
vec3 an = abs(vWN);
vec2 uv = an.y > 0.55 ? (an.x > an.z ? vWP.zx : vWP.xz) : an.x > an.z ? vWP.zy : vWP.xy;
vec2 dx = dFdx(uv), dy = dFdy(uv);
if (sf > 0 && sf < 20) {
  vec3 t = pic(sf, uv, dx, dy);
  bumpH = t.g;
  diffuseColor.rgb *= lit(t) * (0.82 + 0.36 * nz(uv * 0.031 + 0.3));
  if (sf == 4) diffuseColor.rgb *= 0.86 + 0.28 * abs(fract((an.x > an.z ? vWP.z : vWP.x) * 3.5) - 0.5) * 2.0;
  if (sf == 16) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.12, 0.025) * (0.5 + t.g * 1.6), smoothstep(0.35, 0.85, vWN.y) * smoothstep(0.42, 0.62, nz(vWP.xz * 0.21))); // moss
  if (an.y < 0.3 && sf <= 6) diffuseColor.rgb *= 1.0 - 0.22 * smoothstep(0.55, 0.8, nz(vec2(uv.x * 0.21, uv.y * 0.035)));
  if (sf == 5 && an.y > 0.55) diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.52, 0.78, nz(vWP.xz * 0.19 + 0.6)) * (0.5 + nz(vWP.xz * 1.3)); // worn and trodden floors
} else if (sf == 22) { // the grain of furniture wood
  float g = nz(uv * vec2(0.23, 3.1)) + 0.25 * nz(uv * vec2(0.9, 9.0));
  diffuseColor.rgb *= (0.7 + 0.45 * g) * (0.86 + 0.3 * abs(fract(g * 6.0) - 0.5)) * (0.9 + 0.2 * nz(uv * 0.37));
  bumpH = g * 0.4;
} else if (sf == 23) { // cloth: a speckled weave, creased
  float w = nz(uv * 7.3), fold = nz(uv * vec2(0.9, 1.6));
  diffuseColor.rgb *= (0.78 + 0.4 * w) * (0.75 + 0.5 * fold);
  bumpH = fold;
} else if (sf == 24) { // painted steel, chipped and streaked with rust
  float c = nz(uv * 1.9 + 0.2) * 0.7 + nz(uv * 8.0) * 0.3;
  diffuseColor.rgb *= 0.84 + 0.3 * nz(uv * 0.6);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.05, 0.028), smoothstep(0.66, 0.72, c) * 0.85);
  diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.55, 0.85, nz(vec2(uv.x * 2.3, uv.y * 0.16)));
} else if (sf == 25) { // china and stone tops: smooth, a few stains
  diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.68, 0.86, nz(uv * 1.1)) - 0.1 * nz(uv * 6.0);
} else if (sf == 20) diffuseColor.rgb *= 0.5 + nz(uv * 0.43) * (0.5 + 1.1 * nz(uv * 1.7));
`, `if (sf == 24 || sf == 25) { // a gloss
  float g = pow(1.0 - abs(dot(normalize(vWP - cameraPosition), normalize(vWN))), 3.0);
  totalEmissiveRadiance += diffuseColor.rgb * (sf == 25 ? 0.1 : 0.03) + vec3(sf == 25 ? 0.09 : 0.04) * g;
}
if (sf == 21) {
  vec3 look = normalize(vWP - cameraPosition), back = reflect(look, normalize(vWN));
  float f = 0.12 + 0.55 * pow(1.0 - abs(dot(look, normalize(vWN))), 3.0);
  totalEmissiveRadiance += mix(vec3(0.05, 0.06, 0.05), skyAt(back.y) * (0.7 + 0.6 * nz(back.xz * 0.6 + vWP.xz * 0.02)), smoothstep(-0.1, 0.15, back.y)) * f;
}
${rich ? 'if (sf > 0 && sf < 20) normal = relief(-vViewPosition, normal, bumpH * (sf == 2 || sf == 3 || sf == 9 || sf == 13 || sf == 16 ? 0.09 : 0.035));' : ''}`);

  // ---------- the ground: grass, forest floor, streets, sand, rock and snow, blended by where you are ----------
  const c = h => v3(new THREE.Color(h));
  const ground = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), uniforms, [],
    `uniform sampler2D uMap; // r: metres to a road / 8, g: town, b: runway, a: woods
void layer(inout vec3 col, inout float h, float w, int s, vec3 tint, vec2 uv, vec2 dx, vec2 dy) {
  if (w < 0.004) return;
  vec3 t = pic(s, uv, dx, dy);
  col = mix(col, tint * lit(t), w); h = mix(h, t.g, w);
}\n` + RELIEF, `
vec2 uv = vWP.xz, dx = dFdx(uv), dy = dFdy(uv);
vec4 m = texture2D(uMap, uv / ${half * 2}.0 + 0.5);
float n1 = nz(uv * 0.013), n2 = nz(uv * 0.11 + 0.37), n3 = nz(uv * 0.031 + 0.71), h = vWP.y, ny = normalize(vWN).y, bumpH = 0.5;
vec3 meadow = diffuseColor.rgb, col = meadow;
layer(col, bumpH, 1.0, 7, meadow * mix(vec3(0.75, 0.9, 0.7), vec3(1.3, 1.15, 0.8), smoothstep(0.3, 0.7, n1)), uv, dx, dy);
layer(col, bumpH, max(m.a * 0.9, smoothstep(0.58, 0.72, n2) * 0.7), 8, ${c(0x6b5a3a)}, uv, dx, dy);
layer(col, bumpH, smoothstep(0.55, 0.67, n3 + (n2 - 0.5) * 0.45), 14, mix(${c(0x7a654a)}, ${c(0x554632)}, m.a), uv, dx, dy); // bare soil
layer(col, bumpH, max(smoothstep(0.89, 0.79, ny), smoothstep(0.64, 0.76, nz(uv * 0.019 + 0.13) + (n2 - 0.5) * 0.5)) * 0.8, 15, ${c(0x7d7462)}, uv, dx, dy); // scree and gravel
float road = m.r * 8.0 + (n2 - 0.5) * 1.6;
layer(col, bumpH, m.g * (1.0 - smoothstep(0.45, 0.68, n2 + (n1 - 0.5) * 0.5) * 0.85), 8, ${c(0x877a62)}, uv * 1.3, dx * 1.3, dy * 1.3);
layer(col, bumpH, m.g * smoothstep(5.8, 5.2, m.r * 8.0), 12, ${c(0x8d897f)}, uv, dx, dy);
layer(col, bumpH, smoothstep(4.8, 3.4, road), 15, ${c(0x93836a)}, uv, dx, dy);
layer(col, bumpH, smoothstep(3.6, 2.9, m.r * 8.0 + (n2 - 0.5) * 0.5), 11, ${c(0x55534f)}, uv, dx, dy);
layer(col, bumpH, smoothstep(0.4, 0.6, m.b), 11, ${c(0x5d5b56)}, uv, dx, dy);
layer(col, bumpH, smoothstep(2.9, 2.0, h + (n2 - 0.5) * 1.4), 10, mix(${c(0x8a7750)}, ${c(0xcdb98a)}, smoothstep(0.25, 0.9, h)), uv, dx, dy);
float steep = smoothstep(0.8, 0.68, ny + (n2 - 0.5) * 0.12) * smoothstep(0.3, 2.5, h);
if (steep > 0.004) {
  vec2 side = abs(vWN.x) > abs(vWN.z) ? vWP.zy : vWP.xy;
  layer(col, bumpH, steep, 9, mix(${c(0x625a50)}, ${c(0x857a6b)}, smoothstep(0.2, 0.8, nz(vec2(h * 0.028, (side.x + h * 0.4) * 0.004)))), side, dFdx(side), dFdy(side));
}
layer(col, bumpH, smoothstep(142.0, 158.0, h + (n2 - 0.5) * 24.0) * smoothstep(0.66, 0.82, ny), 1, ${c(0xeef3f8)}, uv, dx, dy);
col *= mix(0.6, 1.0, smoothstep(-0.1, 0.9, h + (n2 - 0.5) * 0.6)); // wet by the sea
${rich ? `float close = 1.0 - smoothstep(6.0, 28.0, length(vViewPosition));
if (close > 0.0) { vec3 grit = pic(15, uv * 3.7, dx * 3.7, dy * 3.7); col *= mix(vec3(1.0), 0.5 + grit.ggg, close * 0.3); bumpH += (grit.g - 0.5) * close * 0.2; }
bumpH += nz(uv * 0.35) * 0.7;` : ''}
diffuseColor.rgb = col * (0.84 + 0.32 * nz(uv * 0.043 + 0.6));
`, rich ? 'normal = relief(-vViewPosition, normal, bumpH * 0.06);' : '');

  // ---------- water: colour by depth, ripples, the sky in it and foam on the shore ----------
  const water = patch(new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x8a7c60, shininess: 180, transparent: true }), uniforms,
    [null, 'transformed.y += sin(position.x * 0.045 + uTime * 0.9) * 0.3 + cos(position.z * 0.06 + uTime * 1.2) * 0.22;'],
    'uniform sampler2D uDepth;\nfloat foam;\n', `
float deep = (1.0 - texture2D(uDepth, vWP.xz / ${half * 2 + 8}.0 + 0.5).r) * 32.0 - 16.0;
if (max(abs(vWP.x), abs(vWP.z)) > ${half}.0) deep = 16.0;
foam = smoothstep(0.7, 0.05, deep + (nz(vWP.xz * 0.09 + uTime * 0.02) - 0.5) * 1.3 + sin(uTime * 1.3 + deep * 7.0) * 0.12);
diffuseColor.rgb = mix(mix(${c(0x3f9a92)}, ${c(0x0d3550)}, smoothstep(0.3, 7.0, deep)), vec3(0.8), foam);
diffuseColor.a = max(mix(0.5, 0.93, smoothstep(0.0, 4.0, deep)), foam);
`, `vec2 p = vWP.xz, e = vec2(0.012, 0.0);
#define WAVE(q) (nz((q) * 0.045 + uTime * vec2(0.012, 0.008)) + 0.5 * nz((q) * 0.13 - uTime * vec2(0.014, 0.022)))
float w0 = WAVE(p);
vec3 wn = normalize(vec3((w0 - WAVE(p + e.xy)) * 2.4, 1.0, (w0 - WAVE(p + e.yx)) * 2.4));
normal = normalize(mat3(viewMatrix) * wn);
vec3 look = normalize(vWP - cameraPosition);
float fres = 0.04 + 0.8 * pow(1.0 - max(dot(-look, wn), 0.0), 4.0);
diffuseColor.rgb *= 1.0 - fres;
diffuseColor.a = mix(diffuseColor.a, 1.0, fres);
totalEmissiveRadiance += skyAt(reflect(look, wn).y) * fres * (1.0 - foam);`);

  if (!rich) return { prop, ground, water };
  // ---------- leaf cards, cut out of one drawn spray of leaves ----------
  const leaf = patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: leafTex(), alphaTest: 0.45, side: THREE.DoubleSide, alphaToCoverage: true }), uniforms,
    [null, 'transformed.xz += sin(uTime * 1.7 + position.x * 0.9 + position.z * 0.6 + position.y * 1.3) * vec2(0.09, 0.06);'], '', '',
    'normal = normalize(vNormal); totalEmissiveRadiance += diffuseColor.rgb * 0.12; // lit as a round crown, with some light through');
  return { prop, ground, water, leaf };
}

function leafTex() {
  const N = 256, px = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) px.set([110, 110, 110, 0], i * 4);
  let seed = 5;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 230; k++) {
    const a = rnd() * 6.283, d = Math.sqrt(rnd()) * 0.41, cx = (0.5 + Math.cos(a) * d) * N, cy = (0.5 + Math.sin(a) * d) * N;
    const turn = a + (rnd() - 0.5) * 2, long = 10 + rnd() * 9, wide = long * 0.45, cs = Math.cos(turn), sn = Math.sin(turn), tone = 150 + k / 230 * 80 + rnd() * 25;
    for (let y = Math.max(0, cy - long | 0); y < Math.min(N, cy + long); y++) for (let x = Math.max(0, cx - long | 0); x < Math.min(N, cx + long); x++) {
      const u = (x - cx) * cs + (y - cy) * sn, v = (y - cy) * cs - (x - cx) * sn;
      if ((u / long) ** 2 + (v / wide) ** 2 > 1) continue;
      const t = Math.min(255, tone * (Math.abs(v) < 0.9 ? 1.12 : v > 0 ? 0.88 : 1));
      px.set([t, t, t, 255], (y * N + x) * 4);
    }
  }
  return data(px, N, N, { colorSpace: THREE.SRGBColorSpace });
}

// ---------- the sky: blue above, haze at the edge, the sun and drifting clouds ----------
export function makeSky() {
  return new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: time, uCover: cover, uGloom: gloom, uNoise: { value: noiseTex } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uCover, uGloom; varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir), sunDir = ${v3(SUN)};
  float up = max(d.y, 0.0), s = max(dot(d, sunDir), 0.0);
  vec3 col = mix(${v3(HORIZON)}, ${v3(TOP)}, pow(clamp(up / 0.6, 0.0, 1.0), 0.7));
  col = mix(col, ${v3(GLOW)}, pow(s, 5.0) * 0.6 * (1.0 - up));
  col = mix(col, vec3(0.34, 0.37, 0.41), uCover * 0.8);
  col += (1.0 - uCover) * vec3(1.0, 0.85, 0.6) * (pow(s, 90.0) * 0.5 + pow(s, 800.0)) + vec3(9.0, 7.5, 5.0) * smoothstep(0.99955, 0.9998, s) * (1.0 - uCover);
  if (d.y > 0.0) {
    vec2 p = d.xz / (d.y + 0.14) * 0.16 + uTime * vec2(0.0016, 0.0009);
    float n = texture2D(uNoise, p).r * 0.62 + texture2D(uNoise, p * 3.1 + 0.4).r * 0.28 + texture2D(uNoise, p * 9.7).r * 0.1;
    float cloud = smoothstep(0.5 - uCover * 0.3, 0.74 - uCover * 0.3, n) * smoothstep(0.0, 0.16, d.y);
    float thick = smoothstep(0.58, 0.85, texture2D(uNoise, p + sunDir.xz * 0.012).r * 0.62 + n * 0.38);
    vec3 white = mix(vec3(1.12, 1.08, 1.02), vec3(0.55, 0.62, 0.74), thick) + vec3(0.5, 0.35, 0.15) * pow(s, 8.0);
    col = mix(col, white * (1.0 - uCover * 0.5), cloud * 0.92);
  }
  gl_FragColor = vec4(col * (1.0 - uGloom), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  }));
}

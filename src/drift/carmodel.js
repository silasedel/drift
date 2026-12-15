// FULL LOCK — car models. Loads the prepared GLBs in public/drift/cars/<id>/car.glb and upgrades their materials for
// image-based lighting (clear-coated paint, tinted reflective glass, chrome, rubber, emissive lamps).
//
//   const cars = await listCars();                      // manifest.cars
//   const car = await loadCar('apex', { paint: '#c8102e' });
//   scene.add(car.root); car.wheels[0].rotation.x = spin; car.steer[0].rotation.y = angle; car.hubs[2].position.y = rest + travel;
//   car.setPaint('#101820'); car.setLights({ head: true, brake: 0.8, reverse: false }); car.dispose();
//
// Car frame: forward -Z, right +X, up +Y, origin on the ground under the middle of the wheelbase. Wheel order FL, FR, RL, RR.
// GLB contract (written by the prep script): nodes `body`, `hub_XX` -> [`steer_XX` ->] `wheel_XX`, optional `caliper_XX` under
// the hub. Material names are "<role>:<source name>"; the role picks the runtime material (see ROLE below).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { CarFX, premeasureWheel, PLATE_LAMP } from './carfx.js';
import { ATMOS } from '../run/atmos.js';
import { prepareDriver, releaseDriver } from './driver.js';

const WHEEL_IDS = ['FL', 'FR', 'RL', 'RR'];
const parked = [];   // [roster] per-instance materials of cars swapped out in the garage (programs kept linked)
let CARS_BASE = './drift/cars/';
/** Where manifest.json and the car folders live (default './drift/cars/', relative to the page). */
export function setCarsBase(url) { CARS_BASE = url.endsWith('/') ? url : url + '/'; manifestP = null; }

let manifestP = null;
const gltfCache = new Map();       // url -> Promise<{ scene, mats: Map<srcMaterial, upgraded> }>
const loader = new GLTFLoader();
// [car3] car textures may be KTX2 (Basis UASTC, tools/cars/scripts/glbktx.py): they stay block-compressed on the GPU (about a
// quarter of the memory of a decoded JPEG). The transcoder is the game's (public/drift/basis/). Support is probed once on a
// throwaway WebGL2 context (the same GPU and driver as the game's), so this module needs no renderer handed to it; three
// enables the compressed-texture extension on the real context when it uploads.
{
  const ktx = new KTX2Loader().setTranscoderPath(((import.meta.env && import.meta.env.DEV) ? '/' : './') + 'drift/basis/');
  let probed = false;
  const probe = () => {
    if (probed) return; probed = true;
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      const has = (n) => !!(gl && gl.getExtension(n));
      ktx.detectSupport({ extensions: { has, get: (n) => gl && gl.getExtension(n) } });
      const lose = gl && gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    } catch (e) { ktx.workerConfig = { astcSupported: false, astcHDRSupported: false, etc1Supported: false, etc2Supported: false, dxtSupported: false, bptcSupported: false, pvrtcSupported: false }; }
  };
  if (typeof document !== 'undefined') {
    const load0 = ktx.load.bind(ktx), parse0 = ktx.parse ? ktx.parse.bind(ktx) : null;
    ktx.load = (...a) => { probe(); return load0(...a); };
    if (parse0) ktx.parse = (...a) => { probe(); return parse0(...a); };
    loader.setKTX2Loader(ktx);
  }
}

// [preload] car GLB bytes come through prefetch.js when the game wires it in (memory cache, joins a background download
// in flight); without it, the loader fetches as before
let byteSource = null;
export function setByteSource(fn) { byteSource = fn || null; }
function loadGlb(url) {
  if (!byteSource) return loader.loadAsync(url);
  const abs = new URL(url, document.baseURI).href, path = abs.slice(0, abs.lastIndexOf('/') + 1);
  return Promise.resolve(byteSource(abs)).then((buf) => (buf ? loader.parseAsync(buf, path) : loader.loadAsync(url)), () => loader.loadAsync(url));
}

export async function listCars() {
  if (!manifestP) {
    manifestP = fetch(CARS_BASE + 'manifest.json').then((r) => { if (!r.ok) throw new Error('cars manifest ' + r.status); return r.json(); })
      .then((m) => m.cars || []).catch((e) => { manifestP = null; throw e; });
  }
  return manifestP;
}

export async function loadCar(id, { paint } = {}) {
  const cars = await listCars();
  const entry = cars.find((c) => c.id === id);
  if (!entry) throw new Error('unknown car ' + id);
  return loadCarFromUrl(CARS_BASE + id + '/car.glb', entry, { paint });
}

// [garage] a parsed GLB as the cache holds it. Its textures get anisotropic filtering before their first upload (three.js
// clamps to the GPU's limit): the default (1) smeared paint liveries, badges, tread and rim textures to mush wherever a
// surface is seen at an angle, which in the garage is most of the car. Costs sampling only, no memory.
function srcOf(g) {
  const seen = new Set();
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const k in m) {
      const t = m[k]; if (!t || !t.isTexture || seen.has(t)) continue;
      seen.add(t); t.anisotropy = k === 'map' || k === 'emissiveMap' ? 16 : 8;
    }
  });
  let texB = 0; for (const t of seen) { const im = t.image; if (im && im.width) texB += im.width * im.height * (t.isCompressedTexture ? 1 : 4) * 1.33; }   // [car3] KTX2: ~1 byte per texel (BC7 / ASTC 4x4)   // [preload] RGBA8 + mips, for cacheStats()
  const src = { scene: g.scene, mats: new Map(), fx: newFx(), spots: null, texMB: texB / 1048576 };
  live.add(src); return src;
}
const live = new Set();   // [preload] parsed car GLBs (cacheStats)

/** Low-level: any prepared GLB + a manifest-like entry (dev preview uses it for candidates). */
export async function loadCarFromUrl(url, entry = {}, { paint } = {}) {
  let p = gltfCache.get(url);
  if (!p) {
    p = loadGlb(url).then(srcOf);
    gltfCache.set(url, p); p.catch(() => gltfCache.delete(url));
  }
  const src = await p;
  if (src.gone) return loadCarFromUrl(url, entry, { paint });   // [stab] evicted while this load waited: load it again
  return instantiate(src, entry, paint);
}

// ------------------------------------------------------------------------------------------------ paint finishes
// [carlook] the finishes (solid, metallic, pearl, candy, satin, matte; aliases like gloss / frozen / "matte metallic") and the
// color + finish -> material parameters function live in carpaint.js, so a paint shop can drive them as data
import { paintParams, applyPaint, finishOf, PAINT_FINISHES, COAT } from './carpaint.js';
export { paintParams, applyPaint, finishOf, PAINT_FINISHES, COAT };
const hexOf = (c) => '#' + new THREE.Color(c).getHexString();

// ------------------------------------------------------------------------------------------------ shader patches
// Glass: tint the background by opacity but keep reflections at full strength (premultiplied output: diffuse * a + specular).
// [refl] Fresnel from the material's IOR (1.52: 4 % head-on, rising to a mirror only at grazing angles), envMapIntensity 1 (no
// boost), and a pane has two faces: the back face reflects too, seen through the tint twice (R + (1-R)^2 R T^2 / (1 - R^2 T^2)
// with T^2 = the background's transmission squared), about +15 % on tinted side glass and windshields, +85 % on a clear
// lens, nothing extra at grazing angles where the front face already reflects nearly everything.
// [car4] optic (meters, 0 = none): a red / amber lamp lens is molded with optics, not a flat sheet. A grid of small pillow
// lenses (cells of `optic` m, every other row offset half a cell) in the lens's own space, on the axis plane it faces most
// (no UVs needed): each cell bulges (a bump from its height, so the reflections break up cell by cell like on a real tail lamp)
// and, lit, each cell is brighter at its center than at its seams. Cells under ~2 px fade to the flat lens (no shimmer).
function patchGlass(mat, optic = 0) {
  mat.transparent = true; mat.premultipliedAlpha = true; mat.depthWrite = false;
  mat.onBeforeCompile = (sh) => {
    if (optic > 0) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLnP; varying vec3 vLnN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLnP = position; vLnN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLnP; varying vec3 vLnN; float lnGlow = 1.0;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 an = abs(vLnN);
          vec2 lu = (an.z >= an.x ? vLnP.xy : vLnP.zy) / ${optic.toFixed(4)};
          lu.x += 0.5 * mod(floor(lu.y), 2.0);
          vec2 lf = fract(lu) - 0.5; float lr2 = dot(lf, lf);
          float lfw = max(length(fwidth(lu)), 1.0e-4), lfade = 1.0 - smoothstep(0.25, 0.5, lfw);
          float lh = (0.5 - lr2) * ${(optic * 0.35).toFixed(5)} * lfade;              // a shallow dome per cell (meters)
          vec3 sp = -vViewPosition, dpx = dFdx(sp), dpy = dFdy(sp), r1 = cross(dpy, normal), r2 = cross(normal, dpx);
          float det = dot(dpx, r1);
          vec3 grad = sign(det) * (dFdx(lh) * r1 + dFdy(lh) * r2);
          if (abs(det) > 1.0e-12) normal = normalize(abs(det) * normal - grad);
          lnGlow = mix(1.0, 0.55 + 1.1 * (1.0 - smoothstep(0.0, 0.25, lr2)), lfade);
        }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= lnGlow;');
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <opaque_fragment>', `
        vec3 gSpec = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
        vec3 gRest = max(outgoingLight - gSpec, vec3(0.0));
        { float gF0 = pow2((ior - 1.0) / (ior + 1.0)), gNv = clamp(abs(dot(geometryNormal, geometryViewDir)), 0.0, 1.0);
          float gC = 1.0 - gNv, gR = gF0 + (1.0 - gF0) * gC * gC * gC * gC * gC, gT2 = pow2(1.0 - clamp(diffuseColor.a, 0.0, 1.0));
          gSpec *= 1.0 + pow2(1.0 - gR) * gT2 / max(1.0 - gR * gR * gT2, 1.0e-3); }
        float gA = clamp(diffuseColor.a, 0.0, 1.0);
        gl_FragColor = vec4(gRest * gA + gSpec, gA);`)
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  mat.customProgramCacheKey = () => 'fl-glass' + (optic > 0 ? '-o' + optic : '');
  return mat;
}
// Car paint: base coat with metallic flake (normal jitter that fades to extra roughness with distance), a little orange peel
// in the clear coat, a color flop toward grazing angles, and road dust on the lower body (shared `fx` uniforms, see carfx.js).
const GRIME_VERT = ['#include <common>', '#include <common>\nvarying vec3 vFlPos;'];
const GRIME_VERT2 = ['#include <begin_vertex>', '#include <begin_vertex>\nvFlPos = position;'];
const GRIME_HEAD = `#include <common>
varying vec3 vFlPos; uniform vec4 uGrime; uniform vec3 uDust;
float flHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float flGrime() {                                        // 0..1 dust cover: thick low on the body, a thin film above
  vec3 q = vFlPos * vec3(7.0, 11.0, 4.0);
  float n = 0.5 + 0.25 * sin(q.x + 1.7 * sin(q.z * 1.3)) + 0.25 * sin(q.y * 1.9 + q.z * 2.3);
  float low = 1.0 - smoothstep(0.08, uGrime.y, vFlPos.y + (n - 0.5) * 0.16);
  return clamp(uGrime.x * low * (0.5 + 0.5 * n), 0.0, 0.6);   // [grime] low on the body only: no film over the upper panels
}`;
// [paintfix] the dust is a low-saturation film of the ground's color (40 % of the map's dust saturation): Red Rock's
// 0x9a5a3c laid a saturated orange band over the lower body that read as a paint gradient, not dust
const GRIME_BODY = `
  float flG = flGrime();
  vec3 flDc = mix(vec3(dot(uDust, vec3(0.2126, 0.7152, 0.0722))), uDust, 0.4);
  diffuseColor.rgb = mix(diffuseColor.rgb, flDc, flG);
  roughnessFactor = mix(roughnessFactor, 0.92, flG); metalnessFactor *= 1.0 - flG;`;
const newFx = () => ({ uGrime: { value: new THREE.Vector4(0, 0.55, 0, 0) }, uDust: { value: new THREE.Color(0x6b5a48) } });
const FX0 = newFx();                                  // fallback so a patched shader always finds its uniforms
const spot4 = () => ({ pos: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -99, 0, 0.01)) }, col: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) } });
// [dmg] scrapes in the paint (cardamage.js fills the spots): up to DMG_N patches in body space. [gapE] Built like a real
// scrape on clear-coated paint: a hazy scuff where the clear coat was rubbed, fine parallel scratches running along the
// direction the car slid (whitish cuts in the clear coat, broken along their length, a few deeper ones), and only on hard
// hits (cardamage.js `hard`) the deeper scratches cut through the color to grey primer, the hardest to bare steel at the
// core. Scratch lines are anti-aliased against their own analytic pixel footprint (derivatives taken once, outside the
// loop: no derivatives in non-uniform flow, no sparkle) and fade to their average coverage when finer than a pixel, so
// nothing strobes or moires as the car moves. uDmgN = 0 (every clean car) skips the loop.
export const DMG_N = 12;
const newDmg = () => ({ uDmgN: { value: 0 }, uDmgInv: { value: new THREE.Matrix4() }, uDmgA: { value: Array.from({ length: DMG_N }, () => new THREE.Vector4()) },
  uDmgB: { value: Array.from({ length: DMG_N }, () => new THREE.Vector4()) }, uDmgC: { value: Array.from({ length: DMG_N }, () => new THREE.Vector4()) } });
const DMG_VERT = ['#include <project_vertex>', '#include <project_vertex>\nvDmgPos = (uDmgInv * modelMatrix * vec4(transformed, 1.0)).xyz;'];
const DMG_HEAD = `uniform float uDmgN; uniform vec4 uDmgA[${DMG_N}]; uniform vec4 uDmgB[${DMG_N}]; uniform vec4 uDmgC[${DMG_N}]; varying vec3 vDmgPos;
float dmN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(flHash(vec3(i, 1.0)), flHash(vec3(i + vec2(1.0, 0.0), 1.0)), f.x), mix(flHash(vec3(i + vec2(0.0, 1.0), 1.0)), flHash(vec3(i + vec2(1.0, 1.0), 1.0)), f.x), f.y); }
// one family of parallel scratches: v counts lines across the scrape, fw = v's footprint per pixel, dens = share of lines cut,
// seed per family. x = coverage 0..1, y = how deep the line under this pixel is (0..1, its hash)
vec2 dmLines(float v, float al, float fw, float dens, float seed){
  float c = floor(v), f = abs(fract(v) - 0.5) * 2.0, h = flHash(vec3(c, seed, 3.7)), h2 = flHash(vec3(c, seed, 9.1));
  float w = 0.1 + 0.3 * h * h;                                                     // line width, a share of its cell
  float aa = max(fw * 2.0, 1e-4), l = 1.0 - smoothstep(w - aa, w + aa, f);
  float seg = smoothstep(0.32, 0.4, flHash(vec3(c, floor(al * (2.5 + 7.0 * h2) + h * 13.0), seed)));   // broken along the length
  float on = step(1.0 - dens, h2);
  float avg = w * 0.62 * dens;                                                      // what a pixel-wide bundle averages to
  float k = smoothstep(0.3, 1.1, fw);
  return vec2(mix(l * seg * on, avg, k), h);
}`;
// a = (center, cross radius), b = (scrape direction x, hardness 0..1, scrape direction z, half length), c = (push direction into the car, scuff 0..1)
const DMG_FRAG = `
  float dmScuff = 0.0, dmLine = 0.0, dmPrimer = 0.0, dmMetal = 0.0;
  vec3 dmDx = dFdx(vDmgPos), dmDy = dFdy(vDmgPos);
  for (int i = 0; i < ${DMG_N}; i++) {
    if (float(i) >= uDmgN) break;
    vec3 q = vDmgPos - uDmgA[i].xyz, t = vec3(uDmgB[i].x, 0.0, uDmgB[i].z);
    float fi = float(i), hl = max(uDmgB[i].w, 0.05), rr = max(uDmgA[i].w, 0.04), k = uDmgC[i].w, hard = uDmgB[i].y;
    float al = dot(q, t), dn = abs(dot(q, uDmgC[i].xyz)), dy = q.y;
    float rag = dmN(vec2(al * 6.0, dy * 11.0) + fi * 7.3) - 0.5;                  // ragged outline, never an ellipse
    float dmE = length(vec2(al / hl, dy / rr)) + rag * 0.3;
    float fall = (1.0 - smoothstep(0.55, 1.0, dmE)) * (1.0 - smoothstep(0.3, 0.55, dn));
    if (fall <= 0.0) continue;
    float core = 1.0 - smoothstep(0.0, 0.75, dmE);
    // scratches follow the slide: v runs across them (height), with a slight per-scrape tilt and a slow wander
    float tilt = (flHash(vec3(fi, 2.0, 5.0)) - 0.5) * 0.12;
    vec3 gv = vec3(0.0, 1.0, 0.0) + t * tilt;
    float y0 = dy + al * tilt + 0.003 * sin(al * 4.0 + fi);
    float pf = abs(dot(dmDx, gv)) + abs(dot(dmDy, gv));                            // metres across the lines per pixel
    float dens = clamp(0.2 + 0.75 * k, 0.0, 0.95) * fall;
    vec2 L1 = dmLines(y0 * 260.0, al, pf * 260.0, dens, fi + 0.5);                  // hairlines
    vec2 L2 = dmLines(y0 * 110.0 + 0.37, al, pf * 110.0, dens * 0.8, fi + 1.5);     // scratches
    vec2 L3 = dmLines(y0 * 38.0 + 0.71, al * 0.6, pf * 38.0, dens * 0.55 * core, fi + 2.5);   // a few deep gouges
    float scuff = fall * k * (0.4 + 0.6 * core);
    float line = max(max(L1.x * 0.55, L2.x * 0.85), L3.x) * fall;
    // through the color only on a hard hit: the deepest lines first, then a torn patch at the core of the hardest
    float pr = smoothstep(0.22, 0.45, hard), mt = smoothstep(0.55, 0.85, hard);
    float tear = smoothstep(0.58, 0.72, dmN(vec2(al * 14.0, dy * 30.0) + fi * 3.1) + core * 0.25) * core * mt;
    float primer = max(L3.x * step(1.0 - 0.9 * pr, L3.y), L2.x * step(1.0 - 0.35 * pr, L2.y)) * pr * fall;
    primer = max(primer, tear);
    float metal = max(L3.x * step(1.0 - 0.55 * mt, L3.y) * core, tear * smoothstep(0.65, 0.8, dmN(vec2(al * 31.0, dy * 70.0) + fi))) * mt * fall;
    dmScuff = max(dmScuff, scuff); dmLine = max(dmLine, line); dmPrimer = max(dmPrimer, primer); dmMetal = max(dmMetal, metal);
  }
  if (uDmgN > 0.0) {
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.82 + 0.05, dmScuff * 0.55);          // scuffed clear coat: a dull grey haze
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55 + 0.3, dmLine * 0.75);            // cut clear coat scatters white
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.4, 0.41, 0.4), dmPrimer);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.6, 0.62), dmMetal);
    roughnessFactor = mix(roughnessFactor, 0.48, dmScuff * 0.7); roughnessFactor = mix(roughnessFactor, 0.62, dmLine * 0.8);
    roughnessFactor = mix(roughnessFactor, 0.78, dmPrimer); roughnessFactor = mix(roughnessFactor, 0.3, dmMetal);
    metalnessFactor = mix(metalnessFactor * (1.0 - 0.5 * dmLine) * (1.0 - dmPrimer), 1.0, dmMetal);
  }`;
// [carlook] paint bands: a second color by height on the painted body (two-tone, a body-line stripe), drawn by the shader
// at a clean anti-aliased line instead of along the source's triangle edges (the AE86's High Tech Two-Tone was a ragged
// sawtooth where the white and the black materials met). Up to BAND_N boxes in car space: a = (yMin, yMax, |x| min, |x| max),
// b = (zMin, zMax, metalness, 0), c = color (linear). Manifest `paintBands`, setPaint({ second }) recolors them.
const BAND_N = 4;
const newBands = () => ({ uBandN: { value: 0 }, uBandA: { value: Array.from({ length: BAND_N }, () => new THREE.Vector4()) },
  uBandB: { value: Array.from({ length: BAND_N }, () => new THREE.Vector4()) }, uBandC: { value: Array.from({ length: BAND_N }, () => new THREE.Vector3()) } });
const BAND_HEAD = `
uniform float uBandN; uniform vec4 uBandA[${BAND_N}]; uniform vec4 uBandB[${BAND_N}]; uniform vec3 uBandC[${BAND_N}];`;
const BAND_BODY = `
  if (uBandN > 0.0) {
    float bfy = max(fwidth(vFlPos.y), 1.0e-4), bm = 0.0, bmet = 0.0; vec3 bc = vec3(0.0); float bax = abs(vFlPos.x);
    for (int i = 0; i < ${BAND_N}; i++) {
      if (float(i) >= uBandN) break;
      vec4 A = uBandA[i], B = uBandB[i];
      float k = smoothstep(A.x - bfy, A.x + bfy, vFlPos.y) * (1.0 - smoothstep(A.y - bfy, A.y + bfy, vFlPos.y))
        * step(A.z, bax) * step(bax, A.w) * step(B.x, vFlPos.z) * step(vFlPos.z, B.y);
      if (k > bm) { bm = k; bc = uBandC[i]; bmet = B.z; }
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, bc, bm); metalnessFactor = mix(metalnessFactor, bmet, bm);
  }`;
// [modshop] the paint shop's spray: a new color is laid on as a wet coat flowing along the car (paintSweep below). The front
// of the coat (uSweep.x, car meters along z) is a soft, slightly wavy line; just ahead of it an overspray of fine dots of the
// new color, behind it the coat is wet (glossier, a touch richer) and settles over uSweep.w meters. uSweep.z = 1 while it
// runs. uSweepOld: the color it covers (linear) and its roughness; uSweepOld2.x its metalness.
const newSweep = () => ({ uSweep: { value: new THREE.Vector4(0, 0, 0, 0.5) }, uSweepOld: { value: new THREE.Vector4() }, uSweepOld2: { value: new THREE.Vector4() } });
const SWEEP_HEAD = `
uniform vec4 uSweep; uniform vec4 uSweepOld; uniform vec4 uSweepOld2;`;
const SWEEP_BODY = `
  if (uSweep.z > 0.5) {
    float sw = 0.035 * sin(vFlPos.y * 9.0 + vFlPos.x * 4.0) + 0.02 * sin(vFlPos.x * 13.0 - vFlPos.y * 5.0);
    float d = (uSweep.x - (vFlPos.z + sw)) * uSweep.y;                      // > 0: the coat is on (y: the way it flows)
    float ahead = clamp(-d / 0.32, 0.0, 1.0);
    float dots = step(1.0 - 0.6 * (1.0 - ahead) * (1.0 - ahead), flHash(floor(vFlPos * 420.0))) * step(0.0, -d);
    float k = max(smoothstep(-0.015, 0.03, d), dots * 0.85);
    diffuseColor.rgb = mix(uSweepOld.rgb, diffuseColor.rgb, k);
    metalnessFactor = mix(uSweepOld2.x, metalnessFactor, k);
    float wet = smoothstep(-0.01, 0.04, d) * exp(-max(d, 0.0) / max(uSweep.w, 1.0e-3));
    roughnessFactor = mix(mix(uSweepOld.w, roughnessFactor, k), 0.02, wet * 0.9);
    diffuseColor.rgb *= 1.0 + 0.1 * wet;
  }`;
function patchPaint(mat, fx) {
  fx = fx || FX0;
  mat.userData.uFlake = { value: new THREE.Vector2(0.2, 2200) }; mat.userData.uPeel = { value: 0.012 }; mat.userData.uFlop = { value: new THREE.Vector4(0, 0, 0, 0.4) }; mat.userData.uBrush = { value: 0 };
  const D = mat.userData.dmg = newDmg();
  const BD = mat.userData.bands = newBands(), SW = mat.userData.sweep = newSweep();
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uGrime: fx.uGrime, uDust: fx.uDust, uFlake: mat.userData.uFlake, uPeel: mat.userData.uPeel, uFlop: mat.userData.uFlop, uBrush: mat.userData.uBrush, uCoatGain: COAT.gain }, D, BD, SW);
    sh.vertexShader = sh.vertexShader.replace(...GRIME_VERT).replace(...GRIME_VERT2)
      .replace('#include <common>', '#include <common>\nuniform mat4 uDmgInv; varying vec3 vDmgPos;').replace(...DMG_VERT);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', GRIME_HEAD + '\nuniform vec2 uFlake; uniform float uPeel; uniform vec4 uFlop; uniform float uCoatGain; uniform float uBrush;\n' + DMG_HEAD + BAND_HEAD + SWEEP_HEAD)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 fp = vFlPos * uFlake.y; float fw = length(fwidth(fp));
          float fade = 1.0 - smoothstep(0.35, 1.6, fw);                     // flakes smaller than a pixel become roughness
          // [carlook] a fine grain, not glitter: the flake normals are value noise (smoothly interpolated between the cells)
          // instead of one hard random tilt per cell, so a highlight up close breaks into a soft metallic texture
          if (fade > 0.002) {
            vec3 ci = floor(fp), cf = fract(fp); cf = cf * cf * (3.0 - 2.0 * cf);
            vec3 rnd = vec3(0.0);
            for (int k = 0; k < 8; k++) {
              vec3 o = vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1)), c = ci + o;
              vec3 w3 = mix(1.0 - cf, cf, o);
              rnd += (vec3(flHash(c), flHash(c + 19.3), flHash(c + 47.7)) * 2.0 - 1.0) * (w3.x * w3.y * w3.z);
            }
            normal = normalize(normal + rnd * (uFlake.x * 1.6) * fade);       // interpolation halves the spread: scaled back up
          }
          roughnessFactor = min(1.0, roughnessFactor + uFlake.x * (1.0 - fade) * 0.22);
          // [cyb] brushed metal (carpaint.js 'stainless', uBrush): fine grain lines running along the car (+z), each line its own
          // roughness; lines finer than a pixel fade into an even satin (no shimmer at distance)
          if (uBrush > 0.0) {
            vec2 bq = vec2(vFlPos.x, vFlPos.y) * 1400.0; float bw = length(fwidth(bq)), bf = 1.0 - smoothstep(0.6, 2.2, bw);
            float zc = floor(vFlPos.z * 3.0);
            float b1 = flHash(vec3(floor(bq.x), floor(bq.y), zc)), b2 = flHash(vec3(floor(bq.x * 0.11), floor(bq.y * 0.11), zc + 7.0));
            float bn = mix(b2, b1, 0.55) - 0.5;
            roughnessFactor = clamp(roughnessFactor + uBrush * bn * 0.16 * bf, 0.04, 1.0);
          }
          float fl = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, uFlop.rgb, fl * uFlop.a);
        }` + BAND_BODY + SWEEP_BODY + GRIME_BODY + DMG_FRAG)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
        #ifdef USE_CLEARCOAT
        {
          vec3 pp = vFlPos * 950.0; float pf = 1.0 - smoothstep(0.5, 1.8, length(fwidth(pp)));
          vec3 pn = vec3(sin(pp.x + 1.3 * sin(pp.y * 0.9)), sin(pp.y * 1.1 + 1.3 * sin(pp.z * 0.8)), sin(pp.z * 0.95 + 1.3 * sin(pp.x * 1.2)));
          clearcoatNormal = normalize(clearcoatNormal + pn * uPeel * pf);
        }
        #endif`)
      // [carlook] the clear coat's environment on a map: COAT.gain (carpaint.js) faded out toward a matte clear, and horizon
      // occlusion (a reflection ray that leaves below the panel's own surface sees the car's body, not the probe)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #ifdef USE_CLEARCOAT
        {
          vec3 ccR = reflect(-geometryViewDir, geometryClearcoatNormal);
          float ccH = clamp(1.0 + 1.6 * dot(ccR, geometryNormal), 0.0, 1.0);
          // [paintfix] the extra gain is for the sky above: it fades in from the horizon up (world-space ray height), so the
          // lower panels, which see the horizon haze and the ground, keep a plain physical reflection; and what they see is
          // held to 45 % of its saturation below the horizon, about half at it, full from 0.4 up (a low sun's pink / purple / orange horizon band
          // times the gain painted the lower doors in a colored gradient on Red Rock)
          float ccY = inverseTransformDirection(ccR, viewMatrix).y;
          float ccG = mix(mix(1.0, uCoatGain, smoothstep(0.0, 0.4, ccY)), 1.0, smoothstep(0.12, 0.5, material.clearcoatRoughness));
          float ccL = dot(clearcoatRadiance, vec3(0.2126, 0.7152, 0.0722));
          if (uCoatGain > 1.0) clearcoatRadiance = mix(vec3(ccL), clearcoatRadiance, mix(0.45, 1.0, smoothstep(-0.1, 0.4, ccY)));   // maps only: the garage keeps its look
          clearcoatRadiance *= ccG * ccH * ccH;
        }
        #endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          // [carlook] three adds the full screen-space normal variation (geometryRoughness, specular anti-aliasing) to the clear
          // coat's roughness: on a car panel seen from the chase camera that pushed the probe lookup several mips down and the
          // lacquer reflected a smear. A third of it still damps sparkle on tight curves (TAA does the rest)
          if (uCoatGain > 1.0) material.clearcoatRoughness = min(1.0, max(clearcoatRoughness, 0.0525) + 0.33 * geometryRoughness);   // maps only: the garage keeps its look
          material.clearcoat *= (1.0 - flG) * (1.0 - max(max(dmPrimer, dmMetal), dmLine * 0.6)) * (1.0 - dmScuff * 0.35); material.clearcoatRoughness = mix(material.clearcoatRoughness, 0.7, max(flG, dmScuff * 0.75));   // [gapE]
        #endif`);
  };
  // [funpaint] an atlas-textured paint (manifest materials paintKey, see setPaintKey): only the texels of the body color take the paint
  const ob = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { ob(sh, r); if (mat.userData.pk) pkPatch(sh, mat.userData.pk); };
  mat.customProgramCacheKey = () => 'fl-paint7' + (mat.userData.pk ? '-pk' : '');
  return mat;
}
// [funpaint] Paint on a texture atlas. Some models (the FUN class: the kei truck, kart, quad, RV, CT680) carry the body, trim,
// tires, lamps and decals in ONE textured material, so there is no body material to recolor. Their body faces become 'paint:'
// (manifest split) and this override (manifest materials: [re, { paintKey: {...} }]) decides per texel what is paint: texels
// near the atlas's own body color (key: sRGB hex, matched on chromaticity within tol, and at least lumMin of its brightness)
// take the chosen paint, shaded by the texel's brightness relative to the key's (dirt, panel lines and rust stay); everything
// else (decals, rubber, chrome, lamps) keeps its own texel color with a plain, unlacquered finish. skip / force: UV rects
// [u0, v0, u1, v1] (image fractions from the top left) never / always painted (force: any color, the brightness kept).
const PK_N = 4;
function setPaintKey(mat, v) {
  if (!v || !mat.map) return;
  const k = new THREE.Color(v.key || '#ffffff'), kl = Math.max(1e-4, lum(k)), s = k.r + k.g + k.b || 1;
  const rects = (a) => { const out = []; for (let i = 0; i < PK_N; i++) { const r = (a || [])[i]; out.push(r ? new THREE.Vector4(r[0], r[1], r[2], r[3]) : new THREE.Vector4(0, 0, 0, 0)); } return out; };
  mat.userData.pk = { uPK: { value: new THREE.Vector4(k.r / s, k.g / s, k.b / s, v.tol ?? 0.06) }, uPK2: { value: new THREE.Vector4(kl, v.lumMin ?? 0.35, v.gain ?? 1.2, v.rough ?? 0.55) },
    uPKSkip: { value: rects(v.skip) }, uPKForce: { value: rects(v.force) } };
  mat.needsUpdate = true;
}
function pkPatch(sh, pk) {
  Object.assign(sh.uniforms, pk);
  const inR = () => '(r.z > r.x && pu.x >= r.x && pu.x <= r.z && pu.y >= r.y && pu.y <= r.w)';   // (fract: some atlases repeat)
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
uniform vec4 uPK; uniform vec4 uPK2; uniform vec4 uPKSkip[${PK_N}]; uniform vec4 uPKForce[${PK_N}];
float pkMask = 1.0; float pkL = 1.0;`)
    .replace('#include <map_fragment>', `
#ifdef USE_MAP
  {
    vec4 tx = texture2D(map, vMapUv);
    vec2 pu = fract(vMapUv);
    float l = dot(tx.rgb, vec3(0.2126, 0.7152, 0.0722));
    vec3 ch = tx.rgb / max(tx.r + tx.g + tx.b, 1.0e-4);
    float d = length(ch - uPK.rgb);
    pkMask = (1.0 - smoothstep(uPK.a, uPK.a * 1.7, d)) * smoothstep(uPK2.x * uPK2.y * 0.6, uPK2.x * uPK2.y, l);
    for (int i = 0; i < ${PK_N}; i++) { vec4 r = uPKForce[i]; if ${inR()} pkMask = 1.0; }
    for (int i = 0; i < ${PK_N}; i++) { vec4 r = uPKSkip[i]; if ${inR()} pkMask = 0.0; }
    pkL = clamp(l / uPK2.x, 0.0, uPK2.z);
    diffuseColor.rgb = mix(tx.rgb, diffuseColor.rgb * pkL, pkMask);
    diffuseColor.a *= tx.a;
  }
#endif`)
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = mix(0.1, metalnessFactor, pkMask);')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(uPK2.w, roughnessFactor, pkMask);')
    .replace('rnd * (uFlake.x * 1.6) * fade', 'rnd * (uFlake.x * 1.6) * fade * pkMask')
    .replace('fl * uFlop.a', 'fl * uFlop.a * pkMask')
    .replace('diffuseColor.rgb = mix(uSweepOld.rgb, diffuseColor.rgb, k);', 'diffuseColor.rgb = mix(mix(diffuseColor.rgb, uSweepOld.rgb * pkL, pkMask), diffuseColor.rgb, k);')
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  #ifdef USE_CLEARCOAT\n  material.clearcoat *= pkMask;\n  #endif');
}
// [car3] Brake discs: the friction face is turned on a lathe, so its fine grooves run round the disc and a highlight on it
// is drawn out across them, along the radius (the radial streak every real disc shows behind the spokes). Anisotropic GGX
// with the rough axis (three's anisotropyT) along the radius, taken in the wheel's own frame (prep: axle along X, the mesh
// origin on the wheel center), so it needs no tangents or UV layout. Spins with the wheel like the grooves do.
function patchDisc(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDiscR;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDiscR = normalMatrix * vec3(0.0, position.y, position.z);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDiscR;')
      .replace('material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;', `material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
        {
          vec3 rr = vDiscR - dot(vDiscR, normal) * normal; float lr = length(rr);
          if (lr > 1.0e-5) { material.anisotropyT = rr / lr; material.anisotropyB = cross(normal, material.anisotropyT); }
          else material.anisotropy = 0.0;   // the hat's rim and the disc's edge (faces along the radius): plain metal
        }`);
  };
  mat.customProgramCacheKey = () => 'car3-disc';
  return mat;
}
// [wheels] an untextured tire (a model that came with bare rubber): black sidewall rubber with a molded bead ring and fine
// radial ribbing, and a tread with circumferential grooves and cross sipes, all procedural in the wheel's own frame (axle
// along X, the mesh origin on the wheel center), so it needs no UVs. No lettering or branding.
function patchTire(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTyP; varying vec3 vTyN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTyP = position; vTyN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTyP; varying vec3 vTyN;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        {
          vec3 tn = normalize(vTyN); float rad = length(vTyP.yz), side = abs(tn.x), ang = atan(vTyP.z, vTyP.y);
          float tread = smoothstep(0.55, 0.3, side);                            // faces looking out radially
          // tread: four circumferential grooves and cross sipes between them
          float gx = abs(fract(vTyP.x / 0.052 + 0.5) - 0.5) * 2.0;
          float groove = (1.0 - smoothstep(0.12, 0.2, gx)) * tread;
          float sp = abs(fract(ang * 34.0 / 3.14159265 + vTyP.x * 7.0) - 0.5) * 2.0;
          float sipe = (1.0 - smoothstep(0.05, 0.1, sp)) * tread * (1.0 - groove);
          // sidewall: fine radial ribbing and a molded ring near the bead
          float rib = 0.5 + 0.5 * sin(ang * 260.0);
          float ring = smoothstep(0.012, 0.0, abs(fract(rad / 0.034) - 0.5) - 0.44);
          float wall = 1.0 - tread;
          diffuseColor.rgb *= 1.0 - 0.55 * groove - 0.35 * sipe + wall * (0.1 * rib * 0.3 + 0.18 * ring);
          roughnessFactor = clamp(mix(0.78 + 0.04 * rib, 0.9, tread) + 0.06 * groove - 0.12 * wall * ring, 0.0, 1.0);
        }`);
  };
  mat.customProgramCacheKey = () => 'fl-tire';
  return mat;
}
// [tirewear] every tire a little used: the tread scrubbed matte and a shade greyer (rubber dust, fine scuffing that runs
// round the tire), a faint brown road film low on the sidewall shoulder, a soft breakup so no two patches match. Chains any
// patch already on the material (the procedural rubber). Wheel frame: axle along X, origin on the wheel center.
function patchTireWear(mat) {
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    if (!sh.vertexShader.includes('vTwP')) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTwP; varying vec3 vTwN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTwP = position; vTwN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTwP; varying vec3 vTwN;\nfloat twH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\nfloat twN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(twH(i), twH(i + vec3(1,0,0)), f.x), mix(twH(i + vec3(0,1,0)), twH(i + vec3(1,1,0)), f.x), f.y), mix(mix(twH(i + vec3(0,0,1)), twH(i + vec3(1,0,1)), f.x), mix(twH(i + vec3(0,1,1)), twH(i + vec3(1,1,1)), f.x), f.y), f.z); }');
    }
    sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      {
        vec3 wn = normalize(vTwN); float side = abs(wn.x), tread = smoothstep(0.6, 0.3, side), ang = atan(vTwP.z, vTwP.y);
        float br = twN(vTwP * 38.0) * 0.6 + twN(vTwP * 140.0) * 0.4;                       // patchy, not uniform
        float scuff = twN(vec3(vTwP.x * 260.0, ang * 3.0, 0.0));                          // fine lines running round the tread
        float wearT = tread * (0.55 + 0.45 * br) * (0.8 + 0.2 * scuff);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.083, 0.08), wearT * 0.38);     // a shade greyer where it meets the road
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.095, 0.075), (1.0 - tread) * br * 0.16); // faint road film on the wall
        roughnessFactor = min(1.0, roughnessFactor + wearT * 0.08 + (1.0 - tread) * br * 0.05);
      }`);
  };
  mat.customProgramCacheKey = () => prevKey + '+wear';
  return mat;
}
// the same dust on the other painted / plastic / carbon parts of the body
function patchGrime(mat, fx) {
  fx = fx || FX0;
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;   // [carlook] keeps a role patch (carbon weave) under the dust
  const own = mat.hasOwnProperty('onBeforeCompile') ? prev : null, ownKeyFn = mat.hasOwnProperty('customProgramCacheKey') ? prevKey : null;
  mat.onBeforeCompile = (sh, r) => {
    if (own) own(sh, r);
    Object.assign(sh.uniforms, { uGrime: fx.uGrime, uDust: fx.uDust });
    sh.vertexShader = sh.vertexShader.replace(...GRIME_VERT).replace(...GRIME_VERT2);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', GRIME_HEAD)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + GRIME_BODY)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat *= 1.0 - flG;
        #endif`);
  };
  // [car3] the role patch's key is asked at compile time, not when the grime is chained: a paint whose atlas key (setPaintKey)
  // is set afterwards compiles a different shader and must not share a cached program with a plain textured paint
  mat.customProgramCacheKey = () => 'fl-grime' + (ownKeyFn ? ownKeyFn.call(mat) : '');
  return mat;
}
// [carlook] Carbon fiber without a texture (most sources model carbon parts as a flat dark gray): a 2x2 twill weave of 3 mm
// tows, projected in the part's own space on the axis plane it faces most (no UVs needed). Each tow is a rounded bundle
// (its normal rolls across it) with a dark seam between tows, and its fibers' anisotropic sheen depends on their direction
// to the eye, so the checker of the twill flips between light and dark as the camera moves around the part, like real
// carbon under clear coat. Below about a pixel per tow it fades to the woven average (no moire), so on the road it costs
// only the derivative frame.
function patchCarbon(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCbP; varying vec3 vCbN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCbP = position; vCbN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCbP; varying vec3 vCbN;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 an = abs(vCbN);
          vec2 cuv = (an.y > max(an.x, an.z) ? vCbP.xz : (an.x > an.z ? vCbP.zy : vCbP.xy)) / 0.0032;
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(cuv), s1 = dFdy(cuv);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
          vec3 cT = q1p * s0.x + q0p * s1.x, cB = q1p * s0.y + q0p * s1.y;
          float cS = max(dot(cT, cT), dot(cB, cB)); cS = cS > 0.0 ? inversesqrt(cS) : 0.0; cT *= cS; cB *= cS;
          float cFw = max(length(s0), length(s1));
          float cFade = 1.0 - smoothstep(0.3, 0.9, cFw);
          vec2 cc = floor(cuv), cf = fract(cuv);
          float warp = step(mod(cc.x + cc.y, 4.0), 1.5);                    // 2 over, 2 under: the diagonal twill
          float across = mix(cf.x, cf.y, warp);
          vec3 fib = normalize(mix(cB, cT, warp) + 1e-6), acr = normalize(mix(cT, cB, warp) + 1e-6);
          float seam = smoothstep(0.0, 0.09, across) * smoothstep(1.0, 0.91, across);
          normal = normalize(normal + acr * (across - 0.5) * 0.7 * cFade);
          float sheen = abs(dot(fib, normalize(vViewPosition)));             // fibers end-on to the eye read darker
          float tone = mix(1.45, 0.55, sheen) * mix(0.55, 1.0, seam);
          diffuseColor.rgb *= mix(0.92, tone, cFade);
          roughnessFactor = clamp(roughnessFactor + mix(0.0, mix(-0.08, 0.12, sheen) + (1.0 - seam) * 0.2, cFade), 0.04, 1.0);
        }`);
  };
  mat.customProgramCacheKey = () => 'fl-carbon';
  return mat;
}
const GRIME_ROLES = new Set(['paint2', 'coloured', 'carbon', 'plastic', 'misc', 'textured', 'chrome']);

// Lamps: one glow atlas usually holds white (head / reverse), red (tail / brake) and amber (markers) lamps. uLamp = (white, red, amber)
// gains; each texel is classified by hue so the brake pedal lights only the red parts, reverse only the white ones.
// [dmg] uLampDmg = (left gain, right gain, left crack, right crack): a hard hit cracks the lens over the lamp on that side
// (a web of dark lines with bright chips) and dims or kills it
function patchLamp(mat, uLamp, uSpot, uSpotCol, uLampDmg) {
  if (!uLamp) uLamp = { value: new THREE.Vector3() };
  if (!uSpot || !uSpotCol) { const d = spot4(); uSpot = d.pos; uSpotCol = d.col; }
  if (!uLampDmg) uLampDmg = { value: new THREE.Vector4(1, 1, 0, 0) };
  const albedoGlow = !!mat.userData.glowFromAlbedo;
  mat.onBeforeCompile = (sh) => {
    const redLens = !!mat.userData.redLens;
    sh.uniforms.uLamp = uLamp; sh.uniforms.uSpot = uSpot; sh.uniforms.uSpotCol = uSpotCol; sh.uniforms.uLampDmg = uLampDmg;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlPos = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uLamp; uniform vec4 uSpot[4]; uniform vec3 uSpotCol[4]; uniform vec4 uLampDmg; varying vec3 vFlPos;')
      .replace('#include <emissivemap_fragment>', `
        vec3 lampE = vec3(0.0);
        #ifdef USE_EMISSIVEMAP
          lampE = texture2D( emissiveMap, vEmissiveMapUv ).rgb;
          float lampM = max(lampE.r, max(lampE.g, lampE.b)) + 1e-4;
          float lampG = lampE.g / lampM, lampB = lampE.b / lampM;
          float wWhite = smoothstep(0.5, 0.78, min(lampG, lampB));
          float wRed = (1.0 - smoothstep(0.42, 0.62, lampG)) * (1.0 - wWhite);
          ${redLens ? 'wRed = 1.0; wWhite = 0.0; lampM = 0.45 + 0.55 * lampM;' : ''}   // [lamps] a clear reflector atlas behind a red lens (manifest redLens): all of it lights red, dark texels too
          float wAmber = clamp(1.0 - wWhite - wRed, 0.0, 1.0);
          vec3 lampRed = vec3(lampM, lampM * 0.012, 0.0);
          totalEmissiveRadiance = emissive * (lampE * (uLamp.x * wWhite * ${albedoGlow ? '0.12' : '1.0'} + uLamp.z * wAmber) + lampRed * uLamp.y * wRed);
        #endif
        // lamp cores: the bulbs / projectors themselves (and reverse lamps), bright where the reflector is bright
        float lampL = 0.35 + 0.65 * max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
        for (int i = 0; i < 4; i++) {
          float d = distance(vFlPos, uSpot[i].xyz);
          totalEmissiveRadiance += uSpotCol[i] * lampL * (1.0 - smoothstep(uSpot[i].w * 0.35, uSpot[i].w, d));
        }
        {
          bool lf = vFlPos.x < 0.0; float lg = lf ? uLampDmg.x : uLampDmg.y, lc = lf ? uLampDmg.z : uLampDmg.w;
          totalEmissiveRadiance *= lg;
          if (lc > 0.0) {                                                     // crazed glass: cell edges of a jittered grid
            vec3 cp = vFlPos * 34.0; vec3 ci = floor(cp); float d1 = 9.0, d2 = 9.0;
            for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
              vec3 c = ci + vec3(float(x), float(y), float(z)); vec3 o = c + vec3(fract(sin(dot(c, vec3(12.9, 78.2, 37.7))) * 43758.5), fract(sin(dot(c, vec3(39.3, 11.1, 83.9))) * 24634.6), fract(sin(dot(c, vec3(73.1, 52.3, 9.7))) * 56445.2));
              float dd = distance(cp, o); if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd;
            }
            float edge = 1.0 - smoothstep(0.0, 0.09 + 0.06 * fwidth(cp.x) * 10.0, d2 - d1);
            float k = clamp(lc, 0.0, 1.0) * edge;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02), k * 0.85);
            totalEmissiveRadiance *= 1.0 - k * 0.8;
          }
        }`);
  };
  mat.customProgramCacheKey = () => 'fl-lamp3' + (albedoGlow ? 'a' : '') + (mat.userData.redLens ? 'r' : '');
  return mat;
}

// Colour-swatch atlases (one texel block per trim colour) carry no roughness / metal: derive them from the swatch colour so
// bright neutral swatches read as polished metal and dark ones as satin plastic.
const SWATCH = (r, g, b, mx, sat) => {
  if (sat < 0.1 && mx > 0.66) return [0.14 + (1 - mx) * 0.3, 1];                         // silver / chrome / aluminum
  if (mx < 0.12) return [0.46, 0];                                                         // black plastic / rubber seals
  if (sat > 0.45) return [0.34, 0.05];                                                     // painted parts (calipers, accents)
  return [0.52, 0];                                                                        // gray molded plastic, satin trim
};
// [carlook] a rim's color texture -> its finish, texel by texel: machined / polished alloy, silver or gunmetal wheel paint
// (metallic), gloss black or colored powder coat (a dielectric under a clear coat, not a black mirror), gold / bronze anodizing
const RIM = (r, g, b, mx, sat) => {
  if (sat < 0.15 && mx > 0.6) return [0.2, 1];                                             // polished / machined alloy, silver
  if (mx < 0.16) return [0.3, 0.1];                                                        // gloss black
  if (sat < 0.18) return [0.32, 0.85];                                                     // silver / gunmetal wheel paint
  if (r >= g && g >= b && mx > 0.3) return [0.3, 0.85];                                    // gold, bronze
  return [0.32, 0.25];                                                                     // colored paint
};
// [car3] a badge's texture -> its finish: chrome lettering and rims, colored enamel / printed decals, black plastic backing
const BADGE = (r, g, b, mx, sat) => {
  if (sat < 0.14 && mx > 0.55) return [0.1, 1];                                           // chrome / polished
  if (sat < 0.14 && mx > 0.28) return [0.22, 0.9];                                         // satin aluminum, darker chrome
  if (mx < 0.1) return [0.35, 0];                                                          // black plastic / paint
  return [0.3, 0];                                                                         // enamel, printed color
};
function swatchORM(map, classify = SWATCH) {
  const img = map?.image; if (!img || !img.width || typeof document === 'undefined') return null;
  const w = Math.min(512, img.width), h = Math.min(512, img.height);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  try { ctx.drawImage(img, 0, 0, w, h); } catch { return null; }
  let d; try { d = ctx.getImageData(0, 0, w, h); } catch { return null; }
  const px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx > 0 ? (mx - mn) / mx : 0;
    const [rough, metal] = classify(r, g, b, mx, sat);
    px[i] = 255; px[i + 1] = Math.round(rough * 255); px[i + 2] = Math.round(metal * 255); px[i + 3] = 255;
  }
  ctx.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = map.flipY; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.repeat.copy(map.repeat); t.offset.copy(map.offset); t.channel = map.channel;
  t.colorSpace = THREE.NoColorSpace; t.magFilter = map.magFilter; t.minFilter = map.minFilter; t.generateMipmaps = map.generateMipmaps;
  return t;
}

// Lamp glow sprites: a soft additive halo in front of each lamp so head / brake lights read from the chase camera without
// relying on post-processing. They fade with the angle between the lamp axis and the camera and are depth-tested (the body hides them).
let glowTex = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.28)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.07)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}
const _gv = new THREE.Vector3(), _gd = new THREE.Vector3(), _gq = new THREE.Quaternion(), _ga = new THREE.Vector3();
function glowSprite(pos, color, size, axisZ) {
  const mat = new THREE.SpriteMaterial({ map: glowTexture(), color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 });
  const sp = new THREE.Sprite(mat); sp.position.copy(pos); sp.scale.setScalar(size); sp.visible = false; sp.renderOrder = 6;
  sp.userData = { level: 0, size, axisZ };
  sp.raycast = () => {};                 // never a pick / collision target (Sprite.raycast also needs raycaster.camera)
  sp.onBeforeRender = (renderer, scene, camera) => {
    // lamp axis (car -Z for head lamps, +Z for tail lamps) against the direction to the camera
    sp.getWorldPosition(_gv); _gd.copy(camera.position).sub(_gv).normalize();
    sp.parent.getWorldQuaternion(_gq); const ax = _ga.set(0, 0, axisZ).applyQuaternion(_gq);   // [perf] no allocation per sprite per pass
    const f = THREE.MathUtils.smoothstep(_gd.dot(ax), 0.0, 0.6);           // [beams] gone side-on: a lamp seen edge-on throws no halo
    mat.opacity = Math.min(1, sp.userData.level) * f;
  };
  return sp;
}

// [kei] the sun's shadow on the car's own surfaces, as sharp as the sun makes it. Car materials have their own onBeforeCompile
// (no atmos.js hook, so no PCSS): they took three's PCF kernel of the map, 2.2 texels (~15 cm of penumbra) drawn with 5 noisy
// taps. Where the car shadows itself at a grazing angle (a low sun across the kei truck's bed: one side wall over the other,
// the wall's whole projection in the map within a texel or two of the shadow's edge) every pixel of the wall sat in that
// penumbra, half lit, and its noise was a fine dot pattern on the paint. A car's shadows on itself are cast from centimetres to
// a metre or two, where the sun's real penumbra is a few millimetres: on the car the sun map (uAtPcss.w = its size) is read
// with a half-texel kernel (the hardware's 2x2 compare keeps the edge smooth); other maps (garage spots, lamps) as they were.
const CAR_PCF = ['vec2 radius = shadowRadius * texelSize;', 'vec2 radius = ( abs( shadowMapSize.x - uAtPcss.w ) < 0.5 ? min( shadowRadius, 0.5 ) : shadowRadius ) * texelSize;'];
function carShadow(m) {
  if (!m || m.userData._carSh || !m.isMeshStandardMaterial || !m.hasOwnProperty('onBeforeCompile')) return;
  m.userData._carSh = true;
  const prev = m.onBeforeCompile, ownKey = m.hasOwnProperty('customProgramCacheKey') ? m.customProgramCacheKey : null, src0 = String(prev);
  m.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    if (sh.fragmentShader.includes('uAtPcss') || !sh.fragmentShader.includes('#include <shadowmap_pars_fragment>')) return;
    sh.uniforms.uAtPcss = ATMOS.uniforms.uAtPcss;
    sh.fragmentShader = sh.fragmentShader.replace('#include <shadowmap_pars_fragment>',
      'uniform vec4 uAtPcss;\n' + THREE.ShaderChunk.shadowmap_pars_fragment.replace(CAR_PCF[0], CAR_PCF[1]));
  };
  m.customProgramCacheKey = function () { return (ownKey ? ownKey.call(this) : src0) + '|carsh'; };
}

// License plates: the same blank DRIFT WORLD plate on every road car (no numbers, no state text), on the real car's front
// mount (where it has one) and rear mount. manifest `plates` (tools/cars/scripts/platefit.py, fitted flush on the GLB):
//   { size: [w, h] (US 0.305 x 0.152, JP 0.33 x 0.165, EU 0.52 x 0.11 m), front: [x, y, z, pitch dz/dy, yaw dz/dx] | null, rear: [...] }
// The textures (tools/cars/scripts/plates.py -> public/drift/art/plate_<w2|eu>[_n].jpg): reflective white sheeting with the
// logo big and centered, and a normal map of the stamped aluminum blank (embossed border bead, the lettering stamped up, grain).
// [plate] Built like a real one: a 1.2 mm aluminum blank under retro-reflective sheeting (a dielectric: a matte base with a
// smooth, slightly glossy top film that follows the stamping, and a faint glass-bead grain up close), held in a thin black
// molded frame (satin ABS) whose lip covers the blank's edge by a few millimetres and stands ~3 mm proud of it, and two
// stainless screws through the top holes (US / JP). The frame's back sits on the plate's fitted bumper plane (platefit.py: the
// plate is 2 mm off the outermost body point under it), and each side of it stops short of the bodywork round the plate
// (manifest plates.frame, tools/cars/scripts/framefit.py: a recess wall, a bumper curving out), so it is flush on every car,
// never floating, buried or z-fighting.
// The rear plate is lit at night by two small white lamps above it (carfx.js PLATE_LAMP, set by setNight): light falling off down
// the plate from its top edge; it never glows in daylight. Shared by every car (never disposed with one).
const PLATE_DEFAULT = [0.305, 0.152];
const plateMats = new Map(), plateGeos = new Map(), plateTex = new Map(), plateLoader = new THREE.TextureLoader();
// frame borders past the plate (side, top, bottom) and how far the lip covers the plate (side, top, bottom), metres
const FRAME = { w2: { b: [0.0075, 0.0075, 0.012], lip: [0.003, 0.003, 0.0045] }, eu: { b: [0.006, 0.006, 0.0085], lip: [0.0025, 0.0025, 0.003] } };
const FRAME_BACK = -0.0016, FRAME_FRONT = 0.0044;      // plate-local z: the plate's face is at +1.2 mm, the bumper's outermost point at -2 mm
function plateTexture(fmt) {
  if (plateTex.has(fmt)) return plateTex.get(fmt);
  const base = CARS_BASE.replace(/cars\/$/, 'art/');
  const tex = (f, srgb) => { const t = plateLoader.load(base + f); t.anisotropy = 16; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };   // (three clamps to the GPU's max)
  const T = { map: tex(`plate_${fmt}.jpg`, true), normalMap: tex(`plate_${fmt}_n.jpg`, false) }; plateTex.set(fmt, T); return T;
}
function plateMaterial(w, h, lamp) {
  const fmt = w / h > 3 ? 'eu' : 'w2', key = fmt + (lamp ? ':lamp' : '') + ':' + w + 'x' + h;
  if (plateMats.has(key)) return plateMats.get(key);
  const T = plateTexture(fmt);
  // sheeting: a dielectric (no metal shows through it): the print and the beads under it are matte (a broad sheen on them read
  // as gold lettering in a low sun), the gloss is the smooth top film that follows the stamping
  const mat = new THREE.MeshPhysicalMaterial({ name: 'plate:' + fmt, color: 0xffffff, map: T.map, normalMap: T.normalMap, normalScale: new THREE.Vector2(1, 1),
    roughness: 0.6, metalness: 0, specularIntensity: 0.15, clearcoat: 1, clearcoatRoughness: 0.16, clearcoatNormalMap: T.normalMap, clearcoatNormalScale: new THREE.Vector2(0.8, 0.8), envMapIntensity: 1 });
  // the lamps (two, 28 % of the width either side of centre, 14 mm above the top edge and 16 mm out): irradiance cos / r^2,
  // normalized to 1 at the plate's centre
  const mm = new THREE.Vector2(w * 1000, h * 1000), lx = mm.x * 0.28, E = (x, y) => { let e = 0; for (const s of [-1, 1]) { const dx = s * lx - x, dy = mm.y / 2 + 14 - y, dz = 16; e += dz / Math.pow(dx * dx + dy * dy + dz * dz, 1.5); } return e; };
  const uPl = { uPlMM: { value: mm }, uPlLampX: { value: lx }, uPlLampK: { value: 1 / E(0, 0) } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uPl, lamp ? { uPlLamp: PLATE_LAMP } : {});
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uPlMM; uniform float uPlLampX; uniform float uPlLampK;' + (lamp ? '\nuniform float uPlLamp;' : ''))
      // glass-bead grain of the sheeting (~0.3 mm cells): a faint glint up close, an even satin once a cell is under a pixel
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 bp = vMapUv * uPlMM * 3.0; float fade = 1.0 - smoothstep(0.35, 1.1, length(fwidth(bp)));
          if (fade > 0.0) { vec2 c = floor(bp); vec2 j = fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5453) - 0.5;
            normal = normalize(normal + (tbn[0] * j.x + tbn[1] * j.y) * 0.09 * fade); }
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + (lamp ? `
        if (uPlLamp > 0.0) {
          vec2 q = (vMapUv - 0.5) * uPlMM; float e = 0.0;
          for (int i = 0; i < 2; i++) { vec3 r = vec3((i == 0 ? -uPlLampX : uPlLampX) - q.x, uPlMM.y * 0.5 + 14.0 - q.y, 16.0); e += r.z / pow(dot(r, r), 1.5); }
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.96, 0.9) * (0.55 * uPlLamp * min(e * uPlLampK, 3.0));
        }` : ''));
  };
  mat.customProgramCacheKey = () => 'plate2' + (lamp ? '-lamp' : '');
  mat.userData.role = 'plate'; mat.userData.shared = true;
  plateMats.set(key, mat); return mat;
}
function rrect(s, x0, x1, y0, y1, r, hole) {
  r = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2);
  const p = hole ? new THREE.Path() : s;
  p.moveTo(x0 + r, y0); p.lineTo(x1 - r, y0); p.quadraticCurveTo(x1, y0, x1, y0 + r); p.lineTo(x1, y1 - r); p.quadraticCurveTo(x1, y1, x1 - r, y1);
  p.lineTo(x0 + r, y1); p.quadraticCurveTo(x0, y1, x0, y1 - r); p.lineTo(x0, y0 + r); p.quadraticCurveTo(x0, y0, x0 + r, y0);
  if (hole) s.holes.push(p); return s;
}
function plateGeometry(w, h) {
  const key = w + 'x' + h; if (plateGeos.has(key)) return plateGeos.get(key);
  const r = Math.min(w, h) * 0.07, s = rrect(new THREE.Shape(), -w / 2, w / 2, -h / 2, h / 2, r, false);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.0012, bevelEnabled: false, curveSegments: 4 });
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, (p.getY(i) + h / 2) / h);   // the face maps the whole texture; the rim takes its edge
  g.computeVertexNormals();
  plateGeos.set(key, g); return g;
}
// [plate] the frame: a rounded ring molded with a 0.8 mm radius on every edge, from FRAME_BACK (on the bumper) to FRAME_FRONT.
// reach: [left, right, top, bottom] how far it may run past each plate edge (manifest plates.frame, tools/cars/scripts/framefit.py:
// short of a recess wall or a bumper rising beside the plate; negative = inside the edge); the lip covers at least the nominal
// strip of the plate and always leaves a 5 mm face. The two dome-head screws through the top holes (US 7 in apart, JP 210 mm;
// an EU plate is clipped or taped: none) show where the opening leaves room for them.
function frameGeometry(w, h, reach) {
  const F = FRAME[w / h > 3 ? 'eu' : 'w2'], R = reach || [F.b[0], F.b[0], F.b[1], F.b[2]], key = w + 'x' + h + ':' + R.join(',');
  if (plateGeos.has(key)) return plateGeos.get(key);
  const lipN = [F.lip[0], F.lip[0], F.lip[1], F.lip[2]], ins = R.map((o, i) => Math.max(lipN[i], 0.005 - o)), bev = 0.0008, r = Math.min(w, h) * 0.07;
  const fs = rrect(new THREE.Shape(), -w / 2 - R[0] + bev, w / 2 + R[1] - bev, -h / 2 - R[3] + bev, h / 2 + R[2] - bev, Math.max(0.002, r + Math.min(...R) - bev), false);
  rrect(fs, -w / 2 + ins[0] - bev, w / 2 - ins[1] + bev, -h / 2 + ins[3] - bev, h / 2 - ins[2] + bev, Math.max(0.002, r - Math.max(...ins) + bev), true);
  const fg = new THREE.ExtrudeGeometry(fs, { depth: FRAME_FRONT - FRAME_BACK - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 6 });
  fg.translate(0, 0, FRAME_BACK + bev); fg.computeVertexNormals();
  let screws = null;
  const sy = h / 2 - 0.0125, sd = THREE.MathUtils.clamp(w * 0.58, 0.15, 0.21);
  if (w / h <= 3 && w > 0.2 && h / 2 - ins[2] > sy + 0.0055 && w / 2 - Math.max(ins[0], ins[1]) > sd / 2 + 0.0055) {
    const one = new THREE.SphereGeometry(0.0048, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2); one.rotateX(Math.PI / 2); one.scale(1, 1, 0.34); one.translate(0, 0, 0.0012);
    screws = { geo: one, at: [[-sd / 2, sy], [sd / 2, sy]] };
  }
  const out = { frame: fg, screws }; plateGeos.set(key, out); return out;
}
let frameMat = null, screwMat = null;
function plateFrameMaterials() {
  if (!frameMat) {
    // molded black ABS: albedo ~3 %, a satin sheen (roughness 0.5) with a faint molded grain
    frameMat = new THREE.MeshPhysicalMaterial({ name: 'plate:frame', color: new THREE.Color().setRGB(0.028, 0.028, 0.03), metalness: 0, roughness: 0.5, specularIntensity: 1, envMapIntensity: 1 });
    frameMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPfP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPfP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPfP;')
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          { vec3 gp = vPfP * 2500.0; float fade = 1.0 - smoothstep(0.4, 1.2, length(fwidth(gp)));
            vec3 c = floor(gp); float hsh = fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
            roughnessFactor = clamp(roughnessFactor + (hsh - 0.5) * 0.12 * fade, 0.44, 0.8); }`);
    };
    frameMat.customProgramCacheKey = () => 'plate-frame';
    frameMat.userData.role = 'plate'; frameMat.userData.shared = true;
    screwMat = new THREE.MeshStandardMaterial({ name: 'plate:screw', color: new THREE.Color().setRGB(0.6, 0.6, 0.61), metalness: 1, roughness: 0.32 });
    screwMat.userData.role = 'plate'; screwMat.userData.shared = true;
  }
  return { frameMat, screwMat };
}
const _pn = new THREE.Vector3(), _pu = new THREE.Vector3(), _pr = new THREE.Vector3(), _pm = new THREE.Matrix4();
function addPlates(body, entry) {
  const P = entry.plates; if (!P || typeof document === 'undefined') return [];
  const [w, h] = P.size || PLATE_DEFAULT, geo = plateGeometry(w, h), FM = plateFrameMaterials(), out = [];
  for (const end of ['front', 'rear']) {
    const p = P[end]; if (!p) continue;
    const pitch = p[3] || 0, yaw = p[4] || 0, s = end === 'rear' ? 1 : -1;
    _pn.set(-yaw, -pitch, 1).multiplyScalar(s).normalize();                          // outward normal of the fitted bumper plane
    _pu.set(0, 1, 0).addScaledVector(_pn, -_pn.y).normalize(); _pr.crossVectors(_pu, _pn);
    const m = new THREE.Mesh(geo, plateMaterial(w, h, end === 'rear')); m.name = 'plate_' + end; m.userData.role = 'plate'; m.userData.noShadow = true; m.castShadow = false; m.receiveShadow = true;
    m.quaternion.setFromRotationMatrix(_pm.makeBasis(_pr, _pu, _pn)); m.position.set(p[0], p[1], p[2]);
    const fr = P.frame && P.frame[end] !== undefined ? P.frame[end] : undefined;   // null: no frame on this end (framefit.py)
    if (fr !== null) {
      const G = frameGeometry(w, h, fr);
      const f = new THREE.Mesh(G.frame, FM.frameMat); f.name = 'plate_frame_' + end; f.userData.role = 'plate'; f.userData.noShadow = true; f.castShadow = false; f.receiveShadow = true; m.add(f);
      if (G.screws) for (const [x, y] of G.screws.at) { const sc = new THREE.Mesh(G.screws.geo, FM.screwMat); sc.name = 'plate_screw_' + end; sc.position.set(x, y, 0); sc.userData.role = 'plate'; sc.userData.noShadow = true; sc.castShadow = false; sc.receiveShadow = true; m.add(sc); }
    }
    body.add(m); out.push(m);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ role -> material
// perInstance roles are cloned for every loadCar() (paint colour, lamp state); the rest are shared between instances.
const PER_INSTANCE = new Set(['paint', 'lamp_head', 'lamp_tail', 'lamp', 'glass_red', 'glass_amber']);

function baseProps(m) {
  return { name: m.name, map: m.map || null, normalMap: m.normalMap || null, normalScale: m.normalScale ? m.normalScale.clone() : undefined, side: m.side };
}
// [trim] unpainted trim reads as real plastic: an untextured, colourless source colour brighter than dark plastic (several
// sources leave bumper inserts, diffusers and under-trays at a 0.5-0.8 placeholder gray, which lit up like primer) is
// pulled down to a dark plastic albedo (linear `lin`); a tinted or textured source keeps its own colour
const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
function darkTrim(mat, lin) {
  if (mat.map) return mat;
  const c = mat.color, l = lum(c), mx = Math.max(c.r, c.g, c.b), mn = Math.min(c.r, c.g, c.b);
  if (l > lin && mx - mn < 0.25 * mx + 0.02) c.multiplyScalar(lin / l);
  return mat;
}
function make(role, m, entry, fx) {
  const P = baseProps(m); if (!P.normalMap) delete P.normalScale;
  const col = m.color ? m.color.clone() : new THREE.Color(0xffffff);
  // a source roughness / metalness texture (packed G / B) wins over the role constants
  const orm = (o) => (m.roughnessMap || m.metalnessMap) && !o.roughnessMap && o.map !== null
    ? { ...o, roughnessMap: m.roughnessMap || null, metalnessMap: m.metalnessMap || null, roughness: m.roughnessMap ? 1 : o.roughness, metalness: m.metalnessMap ? 1 : o.metalness } : o;
  const std = (o) => new THREE.MeshStandardMaterial({ ...P, color: col, ...orm(o) });
  const phys = (o) => new THREE.MeshPhysicalMaterial({ ...P, color: col, ...orm(o) });
  const cut = (mat, a = 0.5) => { if (mat.map) { mat.alphaTest = a; mat.alphaToCoverage = false; } return mat; };
  switch (role) {
    case 'paint': { const f = paintParams(0x808890, 'metallic'); return patchPaint(phys({ normalMap: null, color: f.color, metalness: f.metalness, roughness: f.roughness, clearcoat: f.clearcoat, clearcoatRoughness: f.clearcoatRoughness, envMapIntensity: 1.0 }), fx); }   // a map here is a stripe / livery mask
    case 'paint2': return phys({ map: P.map, metalness: 0.6, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.0 });
    case 'carbon': {
      const cb = phys({ metalness: 0.0, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06 });
      // [carlook] an untextured, uncolored "carbon" part gets the woven carbon (a tinted one is a painted part the source filed as carbon)
      const c = cb.color, mx = Math.max(c.r, c.g, c.b), sat = mx > 0 ? (mx - Math.min(c.r, c.g, c.b)) / mx : 0;
      if (!cb.map && sat < 0.2) { cb.color.setScalar(0.035); cb.metalness = 0; cb.roughness = 0.34; if (!cb.normalMap) patchCarbon(cb); }   // a source weave normal map stays
      return cb;
    }
    case 'chrome': return std({ metalness: 1, roughness: 0.06, envMapIntensity: 1.15 });
    case 'mirror': return std({ map: null, color: new THREE.Color(0xdfe6ea), metalness: 1, roughness: 0.02, envMapIntensity: 1.2 });
    case 'coloured': {
      const sw = m.roughnessMap ? null : swatchORM(P.map);
      return cut(std(sw ? { metalness: 1, roughness: 1, metalnessMap: sw, roughnessMap: sw } : { metalness: 0.15, roughness: 0.45 }), 0.35);
    }
    case 'tire': {
      // [carlook] manifest tireProcedural: a tire whose only texture is a tiny shared wheel atlas (128-256 px in the source:
      // fc3s, laurel, markii, z32) gets the procedural rubber (molded sidewall ribs and bead ring, tread grooves and sipes)
      // instead of a blurred smear; the rim keeps the atlas
      const proc = !P.map || entry.tireProcedural;
      const t = std({ metalness: 0, roughness: 0.9, envMapIntensity: 0.45, ...(proc ? { map: null, normalMap: null } : {}) });
      if (!m.roughnessMap || proc) { t.roughnessMap = null; t.roughness = 0.9; } t.color.multiplyScalar(proc ? 1 : 0.8);
      if (proc) { t.color.set(0x111113); patchTire(t); }
      patchTireWear(t);   // [tirewear]
      return t;
    }
    case 'rim': {
      if (P.map) {
        // [carlook] a textured rim was one metal everywhere (a black or gold wheel read as dark chrome): finish per texel
        const sw = m.roughnessMap ? null : swatchORM(P.map, RIM);
        return std(sw ? { metalness: 1, roughness: 1, metalnessMap: sw, roughnessMap: sw } : { metalness: 0.9, roughness: 0.28 });
      }
      // [wheels] an untextured rim: painted alloy under a clear coat (a dark finish is less metallic), not a flat grey metal
      const dark = col.r * 0.3 + col.g * 0.59 + col.b * 0.11 < 0.15;
      const r = phys({ metalness: dark ? 0.35 : 0.85, roughness: dark ? 0.38 : 0.3, clearcoat: 0.7, clearcoatRoughness: 0.08 });
      if (!dark) r.color.multiplyScalar(0.72);   // a silver paint, not a white one
      return r;
    }
    case 'wheel': return std({ metalness: 0.55, roughness: 0.42 });
    case 'disc': return std({ metalness: 1, roughness: 0.34 });   // [car4] plain machined metal: the anisotropic disc (patchDisc) put NaN pixels on screen that TAA spread into black blocks round the car (wet lot)   // [car3] machined iron: see patchDisc
    case 'caliper': return cut(phys({ metalness: 0.2, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.15 }), 0.35);
    case 'interior': {
      const i = cut(std({ metalness: 0, roughness: 0.72, envMapIntensity: 0.6 }), 0.35);
      // [carlook] only a real glow mask lights the cabin (gauges, screens); a source that reused its color texture as the
      // emissive map (the Jesko's dashboard) lit the whole dash like a lamp
      const sameImg = m.emissiveMap && P.map && (m.emissiveMap === P.map || m.emissiveMap.source === P.map.source);
      if (m.emissiveMap && !sameImg) { i.emissiveMap = m.emissiveMap; i.emissive.set(0xffffff); i.emissiveIntensity = 0.6; }
      return i;
    }
    case 'engine': return cut(std({ metalness: 0.35, roughness: 0.55, envMapIntensity: 0.7 }), 0.35);
    case 'grille': { const g = cut(std({ metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide }), 0.5); return g; }
    case 'under': return darkTrim(std({ metalness: 0, roughness: 0.85, envMapIntensity: 0.4 }), 0.03);
    case 'plastic': { const pl = darkTrim(std({ metalness: 0, roughness: 0.6, envMapIntensity: 0.8 }), 0.04); if (/exhaust_surround$/.test(m.name)) { pl.map = null; pl.color.setScalar(0.03); } return pl; }
    // [car4] cabin glass: 52 % of the background through it (was 42 %: darker than any legal windshield, the cabin read as a
    // smoked box) and the faint green of float glass (iron oxide) instead of a blue-black film; reflections unchanged (patchGlass)
    case 'glass': return patchGlass(phys({ map: null, normalMap: null, color: new THREE.Color(0x07100c), metalness: 0, roughness: 0.02, opacity: 0.48, envMapIntensity: 1.0, ior: 1.52, specularIntensity: 1 }));
    case 'lens': return patchGlass(phys({ map: null, normalMap: null, color: new THREE.Color(0xffffff), metalness: 0, roughness: 0.04, opacity: 0.04, envMapIntensity: 0.45 }));   // lamp covers: nearly invisible, a faint reflection only (a strong one reads as a milky glaze)
    case 'glass_red': return patchGlass(phys({ map: null, normalMap: null, color: new THREE.Color(0xa30a0a), metalness: 0, roughness: 0.1, opacity: 0.55, envMapIntensity: 0.5, emissive: new THREE.Color(0xff1408), emissiveIntensity: 0 }), 0.009);   // [car4] molded optics
    case 'glass_amber': return patchGlass(phys({ map: null, normalMap: null, color: new THREE.Color(0xb55a00), metalness: 0, roughness: 0.08, opacity: 0.7, envMapIntensity: 1.3, emissive: new THREE.Color(0xff7a00), emissiveIntensity: 0 }), 0.007);   // [car4] molded optics
    case 'lamp': case 'lamp_head': case 'lamp_tail': {
      const l = cut(std({ metalness: 0.55, roughness: 0.22 }), 0.35);
      const atlas = entry.lampAtlas === false ? null : m.emissiveMap;
      l.emissiveMap = atlas || P.map || null; l.emissive.set(0xffffff); l.emissiveIntensity = 1;
      if (!l.emissiveMap) { l.emissive.set(role === 'lamp_tail' ? 0xff0800 : 0xfff2dc); l.emissiveIntensity = 0; }   // [lamps] a deep red: any green in it turns pink once lit
      l.userData.glowFromAlbedo = !atlas;
      return l;
    }
    case 'textured': return cut(std({ metalness: 0.1, roughness: 0.55 }), 0.35);
    // [car3] maker badges, lettering, emblems and decals (prep.py role 'badge': the source texture with its alpha cut-out).
    // Finish per texel from the badge's own colors: bright neutral = chrome, saturated = enamel / printed color under a
    // lacquer, dark = black plastic. Pulled a hair toward the camera so a badge laid flush on a panel never z-fights it.
    case 'badge': {
      const sw = m.roughnessMap ? null : swatchORM(P.map, BADGE);
      const b = cut(phys(sw ? { metalness: 1, roughness: 1, metalnessMap: sw, roughnessMap: sw, clearcoat: 0.6, clearcoatRoughness: 0.05 } : { metalness: 0.8, roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.05 }), 0.5);
      b.polygonOffset = true; b.polygonOffsetFactor = -1; b.polygonOffsetUnits = -4;
      return b;
    }
    // [trim] exhaust tips (see splitParts): brushed steel gone a little warm with heat, never mirror chrome or body paint
    case 'tip': return std({ map: null, normalMap: null, color: new THREE.Color(0.5, 0.47, 0.44), metalness: 1, roughness: 0.38, envMapIntensity: 0.9 });
    default: {
      // [trim] a near-black source part marked metallic (the F40's "Black": metal 0.8, rough 0.2) mirrors the room and reads
      // light gray; dark trim is plastic or paint, not polished metal
      const dark = !P.map && lum(col) < 0.05 && (m.metalness ?? 0) > 0.5;
      return cut(std(dark ? { metalness: 0, roughness: 0.45 } : { metalness: m.metalness ?? 0.1, roughness: m.roughness ?? 0.55 }), 0.35);
    }
  }
}
const roleOf = (name) => { const i = (name || '').indexOf(':'); return i > 0 ? name.slice(0, i) : 'misc'; };
function applyOverrides(mat, role, entry) {
  for (const [re, props] of entry.materials || []) {
    if (!new RegExp(re, 'i').test(mat.name)) continue;
    for (const [k, v] of Object.entries(props)) {
      if (k === 'color' || k === 'emissive') mat[k].set(v);
      else if (k === 'normalY') { if (mat.normalScale) mat.normalScale.y = Math.abs(mat.normalScale.y) * v; }
      else if (k === 'normal') { if (mat.normalScale) mat.normalScale.multiplyScalar(v); }
      else if (k === 'doubleSide') mat.side = v ? THREE.DoubleSide : THREE.FrontSide;
      else if (k === 'noMap') { if (v) mat.map = null; }
      else if (k === 'noNormal') { if (v) mat.normalMap = null; }
      else if (k === 'redLens') mat.userData.redLens = !!v;      // [lamps] see patchLamp
      else if (k === 'noGlow') { if (v) { mat.emissiveMap = null; mat.emissiveIntensity = 0; } }
      else if (k === 'paintKey') { if (role === 'paint') setPaintKey(mat, v); }   // [funpaint] see setPaintKey
      else mat[k] = v;
    }
    mat.needsUpdate = true;
  }
  return mat;
}

// ------------------------------------------------------------------------------------------------ instance
// [garage] entry.split: [[material regex, new material name, box]]: faces of a matching material whose centre lies inside
// the box (car metres: xAbsMin / xAbsMax on |x|, yMin / yMax, zMin / zMax; any may be left out) move to a renamed clone of
// that material, so the new name's role prefix picks their runtime material. For parts the source model lumped into one
// trim material: the kaiju's front lip and side skirts were modelled in its white plastic trim and become 'paint:' (they
// follow the chosen paint). Once per loaded GLB; the geometry keeps one buffer, the mesh gets two groups.
// [uiv2] a new name 'drop:<what>' removes those faces instead (the s13 starter's baked GT wing: a stock car by default).
function splitParts(src, entry) {
  if (src.splitDone) return; src.splitDone = true;
  const rules = Array.isArray(entry.split) ? entry.split.slice() : [];
  // [trim] the exhaust tips and the pipe ends never take the body paint: around each exhaust (manifest `exhausts`) metal and
  // trim faces become brushed tip metal, paint faces inside the cut-out dark plastic (`exhaustTrim: false` turns it off)
  if (entry.exhaustTrim !== false) for (const e of entry.exhausts || []) {
    const ax = Math.abs(e[0]), rz = e[2] > 0;
    const box = (r, back) => ({ xAbsMin: ax - r, xAbsMax: ax + r, yMin: e[1] - r, yMax: e[1] + r, ...(rz ? { zMin: e[2] - back, zMax: e[2] + 0.06 } : { zMin: e[2] - 0.06, zMax: e[2] + back }), xSign: Math.sign(e[0]) || 0 });
    rules.push(['^(chrome|misc|coloured|textured|mirror|engine|carbon):', 'tip:exhaust', box(0.075, 0.3)]);
    rules.push(['^paint:', 'plastic:exhaust_surround', box(0.06, 0.25)]);
  }
  if (!rules.length) return;
  src.scene.updateMatrixWorld(true);
  const v = new THREE.Vector3(), inBox = (p, b) => (b.yMin === undefined || p.y >= b.yMin) && (b.yMax === undefined || p.y <= b.yMax) && (b.zMin === undefined || p.z >= b.zMin) && (b.zMax === undefined || p.z <= b.zMax)
    && (b.xAbsMin === undefined || Math.abs(p.x) >= b.xAbsMin) && (b.xAbsMax === undefined || Math.abs(p.x) <= b.xAbsMax) && (!b.xSign || Math.sign(p.x) === b.xSign);
  src.scene.traverse((o) => {
    if (!o.isMesh || !o.geometry.index) return;
    for (let p = o.parent; p; p = p.parent) if (/^(hub|steer|wheel|twin)_/.test(p.name || '')) return;   // [funpaint] body only: a wheel that shares the body's atlas keeps one material (carfx reads it)
    const mats = Array.isArray(o.material) ? o.material.slice() : [o.material];
    if (!rules.some(([re]) => mats.some((m) => new RegExp(re, 'i').test(m.name || '')))) return;
    const g = o.geometry, pos = g.attributes.position, idx = g.index.array, nf = idx.length / 3, slot = new Int32Array(nf);
    if (g.groups.length) for (const gr of g.groups) for (let f = gr.start / 3; f < (gr.start + gr.count) / 3; f++) slot[f] = gr.materialIndex || 0;
    const cent = new Float32Array(nf * 3);
    for (let f = 0; f < nf; f++) {
      v.set(0, 0, 0); for (let k = 0; k < 3; k++) { const i = idx[f * 3 + k]; v.x += pos.getX(i); v.y += pos.getY(i); v.z += pos.getZ(i); }
      v.multiplyScalar(1 / 3).applyMatrix4(o.matrixWorld); cent[f * 3] = v.x; cent[f * 3 + 1] = v.y; cent[f * 3 + 2] = v.z;
    }
    let moved = false; const made = new Map();
    for (const [re, name, box = {}] of rules) {
      const rx = new RegExp(re, 'i');
      for (let f = 0; f < nf; f++) {
        const m = mats[slot[f]]; if (!rx.test(m.name || '')) continue;
        v.set(cent[f * 3], cent[f * 3 + 1], cent[f * 3 + 2]); if (!inBox(v, box)) continue;
        const key = slot[f] + '>' + name; let si = made.get(key);
        if (si === undefined) { const m2 = m.clone(); m2.name = name; si = mats.push(m2) - 1; made.set(key, si); }
        slot[f] = si; moved = true;
      }
    }
    if (!moved) return;
    const out = new idx.constructor(idx.length); let n = 0; g.clearGroups();
    for (let s = 0; s < mats.length; s++) {
      if (/^drop:/.test(mats[s].name || '')) continue;   // [uiv2] 'drop:<what>' faces leave the model (the s13's baked GT wing)
      const st = n; for (let f = 0; f < nf; f++) if (slot[f] === s) { out[n++] = idx[f * 3]; out[n++] = idx[f * 3 + 1]; out[n++] = idx[f * 3 + 2]; }
      if (n > st) g.addGroup(st, n - st, s);
    }
    if (mats.some((m) => /^drop:/.test(m.name || ''))) {
      // [uiv2] the dropped faces' vertices are parked inside the cabin (0, 0.3, 0) so nothing that reads raw positions (carmods.js
      // scan: the deck a fitted wing stands on, bounding boxes) still sees them
      const used = new Uint8Array(pos.count); for (let k = 0; k < n; k++) used[out[k]] = 1;
      for (let i = 0; i < pos.count; i++) if (!used[i]) pos.setXYZ(i, 0, 0.3, 0);
      pos.needsUpdate = true; g.boundingBox = null; g.boundingSphere = null;
    }
    g.setIndex(new THREE.BufferAttribute(out.slice(0, n), 1)); o.material = mats;
  });
}

// [brkfit] brake parts the source modelled into the BODY (a disc, a caliper, a knuckle sitting inside a wheel: the Slingshot's
// front brakes, the Cybertruck's, the LC70's and GR Supra GT4's discs, rim pieces of the GT500 / 930 / Laurel) stayed put when
// the wheel steered, so the disc swung out through the spokes and the rim face at lock. Every connected piece of body mesh
// that lies wholly inside a wheel's rim barrel (inside the tire's bead radius, between the tire's inner and outer edges)
// moves onto that wheel's nodes: discs and rim pieces onto the spinning wheel, everything else (caliper, knuckle, hub) onto
// the steering carrier of a front wheel (a rear's stays in the body: it neither steers nor spins). Once per loaded GLB.
const BRK_DISC = /disc|disk|rotor/i;
function brakesToWheels(src) {
  if (src.brakeDone) return; src.brakeDone = true;
  const S = src.scene; S.updateMatrixWorld(true);
  const v = new THREE.Vector3(), W = [];
  for (const id of WHEEL_IDS) {
    const w = S.getObjectByName('wheel_' + id); if (!w) continue;
    const inv = new THREE.Matrix4().copy(w.matrixWorld).invert(), M = new THREE.Matrix4();
    let R = 0, r0 = 9, xa = 9, xb = -9, tire = false;
    const scanW = (want) => w.traverse((o) => {
      if (!o.isMesh) return;
      const isT = [].concat(o.material).some((m) => roleOf(m && m.name) === 'tire'); if (want && !isT) return; if (isT) tire = true;
      M.copy(inv).multiply(o.matrixWorld); const P = o.geometry.attributes.position, st = Math.max(1, Math.floor(P.count / 8000));
      for (let i = 0; i < P.count; i += st) { v.fromBufferAttribute(P, i).applyMatrix4(M); const r = Math.hypot(v.y, v.z); if (r > R) R = r; if (r < r0 && r > 0.02) r0 = r; xa = Math.min(xa, v.x); xb = Math.max(xb, v.x); }
    });
    scanW(true); if (!tire) { scanW(false); r0 = R * 0.7; }
    if (!(R > 0.05)) continue;
    w.getWorldPosition(v); const s = Math.sign(v.x) || 1;   // the outboard side in the wheel's own x
    W.push({ w, st: S.getObjectByName('steer_' + id), inv, r0, s, xin: Math.min(s * xa, s * xb), xout: Math.max(s * xa, s * xb), ball: new THREE.Sphere(v.clone(), r0 * 1.4 + 0.3) });
  }
  if (!W.length) return;
  const bodyMeshes = []; S.traverse((o) => { if (!o.isMesh || !o.geometry.index) return; for (let p = o.parent; p; p = p.parent) if (/^(hub|steer|wheel|twin)_/.test(p.name || '')) return; bodyMeshes.push(o); });
  for (const o of bodyMeshes) {
    const g = o.geometry, P = g.attributes.position, idx = g.index.array, nf = idx.length / 3, mats = [].concat(o.material);
    const slot = new Int32Array(nf); if (g.groups.length) for (const gr of g.groups) for (let f = gr.start / 3; f < (gr.start + gr.count) / 3; f++) slot[f] = gr.materialIndex || 0;
    const moveTo = new Int8Array(nf).fill(-1), dest = [];   // per face: index into dest (target node)
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox.clone().applyMatrix4(o.matrixWorld);
    for (const E of W) {
      if (!bb.intersectsSphere(E.ball)) continue;   // (most body meshes are nowhere near a wheel)
      const M = new THREE.Matrix4().copy(E.inv).multiply(o.matrixWorld), n = P.count, ins = new Uint8Array(n), near = new Uint8Array(n), face = new Uint8Array(n), outer = new Uint8Array(n);
      let any = false;
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(M); const r = Math.hypot(v.y, v.z), x = E.s * v.x;
        if (r < E.r0 * 1.4 && x > E.xin - 0.25 && x < E.xout + 0.1) { near[i] = 1; any = true; if (r < E.r0 * 0.99 && x > E.xin - 0.02 && x < E.xout + 0.005) { ins[i] = 1; if (x > E.xout - 0.03) face[i] = 1; if (r > E.r0 * 0.8) outer[i] = 1; } }
      }
      if (!any) continue;
      // islands among the faces that touch the neighborhood (a piece reaching outside it has a face with a vertex outside the barrel)
      const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
      const fnd = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
      const cand = [];
      for (let f = 0; f < nf; f++) { const a = idx[f * 3], b = idx[f * 3 + 1], c = idx[f * 3 + 2]; if (!(near[a] || near[b] || near[c]) || moveTo[f] >= 0) continue; cand.push(f); par[fnd(b)] = fnd(a); par[fnd(c)] = fnd(a); }
      const bad = new Uint8Array(n), disc = new Uint8Array(n), rim = new Uint8Array(n), atFace = new Uint8Array(n), big = new Uint8Array(n);
      for (const f of cand) { const m = mats[slot[f]], nm = (m && m.name) || '', rl = roleOf(nm), isD = rl === 'disc' || BRK_DISC.test(nm), isR = rl === 'rim' || rl === 'wheel';
        for (let k = 0; k < 3; k++) { const i = idx[f * 3 + k], r = fnd(i); if (!ins[i]) bad[r] = 1; if (isD) disc[r] = 1; if (isR) rim[r] = 1; if (face[i]) atFace[r] = 1; if (outer[i]) big[r] = 1; } }
      for (const f of cand) {
        const r = fnd(idx[f * 3]); if (bad[r]) continue;
        const spin = disc[r] || rim[r] || (atFace[r] && big[r]), node = spin ? E.w : E.st; if (!node) continue;   // a rear's caliper and knuckle stay in the body; a piece out at the rim's face and lip is the wheel (the GT500's carbon rims)
        let di = dest.indexOf(node); if (di < 0) di = dest.push(node) - 1; moveTo[f] = di;
      }
    }
    if (!dest.length) continue;
    // the moved faces become a mesh on their node (vertices in its frame), the body keeps the rest
    dest.forEach((node, di) => {
      const M = new THREE.Matrix4().copy(node.matrixWorld).invert().multiply(o.matrixWorld);
      for (let s = 0; s < mats.length; s++) {
        const map = new Map(), out = [];
        for (let f = 0; f < nf; f++) if (moveTo[f] === di && slot[f] === s) for (let k = 0; k < 3; k++) { const i = idx[f * 3 + k]; let j = map.get(i); if (j === undefined) { j = map.size; map.set(i, j); } out.push(j); }
        if (!out.length) continue;
        const ng = new THREE.BufferGeometry(), src2 = [...map.keys()];
        for (const [name, A] of Object.entries(g.attributes)) {
          const arr = new A.array.constructor(src2.length * A.itemSize);
          src2.forEach((i, j) => { for (let c = 0; c < A.itemSize; c++) arr[j * A.itemSize + c] = A.getComponent ? A.getComponent(i, c) : A.array[i * A.itemSize + c]; });
          ng.setAttribute(name, new THREE.BufferAttribute(arr, A.itemSize, A.normalized));
        }
        ng.setIndex(out); ng.applyMatrix4(M);   // (positions, normals and tangents into the node's frame)
        const mesh = new THREE.Mesh(ng, mats[s]); mesh.name = 'brk_' + (o.name || 'part'); node.add(mesh);
      }
    });
    const keep = new idx.constructor(idx.length); let k = 0; const groups = [];
    for (let s = 0; s < mats.length; s++) { const st = k; for (let f = 0; f < nf; f++) if (moveTo[f] < 0 && slot[f] === s) { keep[k++] = idx[f * 3]; keep[k++] = idx[f * 3 + 1]; keep[k++] = idx[f * 3 + 2]; } if (k > st) groups.push([st, k - st, s]); }
    g.setIndex(new THREE.BufferAttribute(keep.slice(0, k), 1)); g.clearGroups();
    if (Array.isArray(o.material)) for (const [st, c, s] of groups) g.addGroup(st, c, s);
    g.boundingBox = null; g.boundingSphere = null;
  }
}

function instantiate(src, entry, paint) {
  splitParts(src, entry);
  brakesToWheels(src);
  const root = new THREE.Group(); root.name = 'car_' + (entry.id || 'x');
  src.live = (src.live || 0) + 1; src.used = performance.now();
  const model = src.scene.clone(true);
  while (model.children.length) root.add(model.children[0]);
  const own = [];                          // per-instance materials (disposed with the car)
  const mine = new Map();                  // src material -> this instance's material
  const paintMats = [], lampHead = [], lampTail = [], redGlass = [], amberGlass = [];
  const uHead = { value: new THREE.Vector3() }, uTail = { value: new THREE.Vector3() };
  const mk4 = (f) => [0, 1, 2, 3].map(f);
  const uSpotH = { value: mk4(() => new THREE.Vector4(0, -99, 0, 0.01)) }, uSpotHC = { value: mk4(() => new THREE.Vector3()) };
  const uSpotT = { value: mk4(() => new THREE.Vector4(0, -99, 0, 0.01)) }, uSpotTC = { value: mk4(() => new THREE.Vector3()) };
  const uDmgH = { value: new THREE.Vector4(1, 1, 0, 0) }, uDmgT = { value: new THREE.Vector4(1, 1, 0, 0) };   // [dmg] lamp damage per side
  const fx = src.fx || (src.fx = newFx());
  const resolve = (m) => {
    const role = roleOf(m.name);
    const roleKey = entry.roleMap?.[role] || role;
    if (!PER_INSTANCE.has(roleKey)) {
      let u = src.mats.get(m);
      if (!u) { u = make(roleKey, m, entry, fx); if (GRIME_ROLES.has(roleKey)) patchGrime(u, fx); applyOverrides(u, roleKey, entry); u.userData.role = roleKey; src.mats.set(m, u); }
      return u;
    }
    let u = mine.get(m);
    if (!u) {
      u = make(roleKey, m, entry, fx); u.userData.role = roleKey;
      if (roleKey === 'lamp_head' || roleKey === 'lamp') { patchLamp(u, uHead, uSpotH, uSpotHC, uDmgH); lampHead.push(u); }
      else if (roleKey === 'lamp_tail') { patchLamp(u, uTail, uSpotT, uSpotTC, uDmgT); lampTail.push(u); }
      else if (roleKey === 'paint') paintMats.push(u);
      else if (roleKey === 'glass_red') redGlass.push(u);
      else if (roleKey === 'glass_amber') amberGlass.push(u);
      applyOverrides(u, roleKey, entry);
      mine.set(m, u); own.push(u);
    }
    return u;
  };
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map(resolve) : resolve(o.material);
    const role = (Array.isArray(o.material) ? o.material[0] : o.material).userData.role;
    const glassy = role === 'glass' || role === 'lens' || role === 'glass_red' || role === 'glass_amber';
    o.castShadow = !glassy; o.receiveShadow = true;
    if (glassy) o.renderOrder = role === 'glass' ? 3 : 2;      // lamp lenses first, then the cabin glass, both after opaque
    o.userData.role = role;
  });

  // [carlook] an untextured, light-colored tail lamp with no red lens over it IS the lens (the AE86, the Supra): white
  // plastic lit red read as pink panels. It becomes a deep red glossy lens: red by day, glowing red when lit.
  // Only where nothing else on the car is the red: no red lens, no textured tail atlas, no tail part already colored red.
  const redTail = (m) => m.map || m.emissiveMap || (m.color.r > 0.15 && m.color.g < m.color.r * 0.4);
  if (!redGlass.length && entry.tailLens !== false && !lampTail.some(redTail)) for (const m of lampTail) if (lum(m.color) > 0.3) { m.color.setRGB(0.3, 0.012, 0.01); m.roughness = 0.1; m.metalness = 0.15; }
  // lamp cores (once per GLB): where the forward / rearward facing lamp surface sits on each side
  if (!src.spots) {
    const acc = { h: [[0, 0, 0, 0], [0, 0, 0, 0]], t: [[0, 0, 0, 0], [0, 0, 0, 0]] };
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    root.traverse((o) => {
      const role = o.isMesh && o.userData.role; if (role !== 'lamp_head' && role !== 'lamp_tail' && role !== 'lamp') return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index, cnt = idx ? idx.count : pos.count, dir = role === 'lamp_tail' ? 1 : -1, tgt = role === 'lamp_tail' ? acc.t : acc.h;
      for (let i = 0; i < cnt; i += 3) {
        a.fromBufferAttribute(pos, idx ? idx.getX(i) : i); b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1); c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2);
        n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)); const ar = n.length() * 0.5; if (ar < 1e-9) continue;
        if (n.z / (ar * 2) * dir < 0.45) continue;
        const cx = (a.x + b.x + c.x) / 3, t = tgt[cx < 0 ? 0 : 1]; if (Math.abs(cx) < 0.12) continue;
        t[0] += cx * ar; t[1] += (a.y + b.y + c.y) / 3 * ar; t[2] += (a.z + b.z + c.z) / 3 * ar; t[3] += ar;
      }
    });
    const fin = (t) => (t[3] > 1e-5 ? [t[0] / t[3], t[1] / t[3], t[2] / t[3], Math.min(0.15, Math.max(0.06, Math.sqrt(t[3] / Math.PI) * 0.8))] : null);
    src.spots = { head: acc.h.map(fin), tail: acc.t.map(fin) };
  }
  const spots = { head: entry.lampSpots?.head || src.spots.head, tail: src.spots.tail, reverse: entry.lampSpots?.reverse || src.spots.tail.map((t) => t && [t[0] * 0.72, t[1] - 0.01, t[2], 0.05]) };
  spots.head.forEach((p, i) => { if (p) uSpotH.value[i].set(p[0], p[1], p[2], p[3]); });
  spots.reverse.forEach((p, i) => { if (p) uSpotT.value[i].set(p[0], p[1], p[2], p[3]); });

  const find = (n) => root.getObjectByName(n);
  let body = find('body');
  if (!body) { body = new THREE.Group(); body.name = 'body'; while (root.children.length) body.add(root.children[0]); root.add(body); }
  const hubs = [], wheels = [], steer = [], steerR = [];
  WHEEL_IDS.forEach((id, i) => {
    const pos = entry.wheels?.[i] || [((i % 2) ? 1 : -1) * 0.8, 0.33, i < 2 ? -1.35 : 1.35];
    let hub = find('hub_' + id), wheel = find('wheel_' + id), st = find('steer_' + id);
    if (!hub) { hub = new THREE.Group(); hub.name = 'hub_' + id; hub.position.fromArray(pos); root.add(hub); }
    if (i < 2 && !st) { st = new THREE.Group(); st.name = 'steer_' + id; hub.add(st); }
    // [cyb] a car with active rear steer (manifest spec.rearSteer) gets a steering pivot at the rears too: the wheel (and whatever
    // rides with it) moves under it, keeping where it sits; game.js turns it by the physics' rear-steer angle
    if (i >= 2 && !st && entry.spec && entry.spec.rearSteer && wheel) { st = new THREE.Group(); st.name = 'steer_' + id; hub.add(st); hub.updateMatrixWorld(true); for (const ch of hub.children.slice()) if (ch !== st && !/^twin_/.test(ch.name || '')) st.attach(ch); }
    if (i >= 2 && st) steerR.push(st);
    if (!wheel) { wheel = new THREE.Group(); wheel.name = 'wheel_' + id; (st || hub).add(wheel); }
    hub.userData.rest = hub.position.clone();
    hubs.push(hub); wheels.push(wheel); if (i < 2) steer.push(st);
    // [fun] a third axle (the tandem truck's trailing axle, prep.py twinObj): twin_XX rides with its hub and copies wheel_XX's spin
    const tw = find('twin_' + id);
    if (tw) {
      hub.attach(tw); const q0 = tw.quaternion.clone(), qs = new THREE.Quaternion(), ax = new THREE.Vector3(1, 0, 0);
      tw.updateMatrix = function () { this.quaternion.copy(q0).multiply(qs.setFromAxisAngle(ax, wheel.rotation.x)); THREE.Object3D.prototype.updateMatrix.call(this); };
    }
  });
  // [cam] a caliper hung under the spinning wheel node (the C6's GLB) turned with the wheel on screen: it moves to the wheel's
  // carrier (hub / knuckle), keeping where it sits, so it stays put while the wheel turns past it (as on a real car)
  root.updateMatrixWorld(true);
  for (const w of wheels) {
    const cal = []; w.traverse((o) => { if (o !== w && o.isMesh && [].concat(o.material || []).some((m) => m && m.userData && m.userData.role === 'caliper')) cal.push(o); });
    for (const o of cal) if (w.parent) w.parent.attach(o);
  }

  // glow sprites (manifest lampGlow: { head: [[x,y,z]x2], tail: [...], headColor, size }; lampGlow: false turns them off)
  const glow = { head: [], tail: [], reverse: [] };
  const LG = entry.lampGlow;
  if (LG && typeof document !== 'undefined') {
    const size = (LG.size || 0.42) * 0.62;
    // [beams] on the lamp itself: the manifest points were often a hand's width off the lens (the Jesko's sat 15 cm ahead of
    // the nose and showed as a dot floating in front of the car), so each sprite goes on the measured lamp core of its side
    // (lamp faces of the GLB, see spots) and sits just on the lens, not in front of it
    const onLamp = (p, list) => {
      const q = (list || []).find((s) => s && Math.sign(s[0]) === Math.sign(p[0]) && Math.abs(s[0] - p[0]) < 0.35 && Math.abs(s[1] - p[1]) < 0.3 && Math.abs(s[2] - p[2]) < 0.5);
      if (!q) return p;
      return Math.abs(q[0] - p[0]) < 0.12 && Math.abs(q[1] - p[1]) < 0.12 ? [q[0], q[1], q[2]] : [p[0], p[1], q[2]];   // twin lamps (R32): keep the hand-placed one, on the lens
    };
    for (const p0 of LG.head || []) { const p = onLamp(p0, spots.head); const sp = glowSprite(new THREE.Vector3(p[0], p[1], p[2] - 0.01), new THREE.Color(LG.headColor || '#fff3e0'), size, -1); body.add(sp); glow.head.push(sp); }
    for (const p0 of LG.tail || []) {
      const p = onLamp(p0, spots.tail);
      const sp = glowSprite(new THREE.Vector3(p[0], p[1], p[2] + 0.01), new THREE.Color(0xff1206), size, 1); body.add(sp); glow.tail.push(sp);
      const rv = glowSprite(new THREE.Vector3(p[0] * 0.8, p[1] - 0.02, p[2] + 0.01), new THREE.Color(0xf4f7ff), size * 0.7, 1); body.add(rv); glow.reverse.push(rv);
    }
    for (const sp of [...glow.head, ...glow.tail, ...glow.reverse]) own.push(sp.material);
  }
  const lampGain = (d, x) => (x < 0 ? d.x : d.y);       // [dmg] a broken lamp's glow goes with it
  const setGlow = (list, level, d) => { for (const sp of list) { if (d) level = sp.userData.l0 * lampGain(d.value, sp.position.x); sp.userData.level = level; sp.visible = level > 0.01; sp.scale.setScalar(sp.userData.size * (0.75 + 0.25 * Math.min(1, level))); } };

  addPlates(body, entry);
  root.traverse((o) => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) carShadow(m); });
  const paintInfo = entry.paintInfo || [];
  const state = { paint: null, finish: null, head: 0, brake: 0, reverse: 0 };
  // [carlook] setPaint(color, finish?): finish is any carpaint.js name or alias; without one, the manifest's paintInfo finish
  // for that color, else the finish the car already wears. Also takes setPaint({ color | hex, finish, metal, second }):
  // second recolors the car's paint bands (manifest paintBands: its two-tone / stripe), null puts their own color back.
  // Manifest paintBands: [{ y: [min, max], xAbs: [min, max], z: [min, max], color, metal }] (car meters; any range may be left out)
  const bandsDef = (entry.paintBands || []).slice(0, BAND_N);
  function setBands(second) {
    for (const m of paintMats) {
      const B = m.userData.bands; if (!B) continue;
      B.uBandN.value = bandsDef.length;
      bandsDef.forEach((b, i) => {
        const y = b.y || [-9, 9], x = b.xAbs || [0, 9], z = b.z || [-9, 9];
        B.uBandA.value[i].set(y[0], y[1], x[0], x[1]); B.uBandB.value[i].set(z[0], z[1], b.metal ?? 0, 0);
        const pc = paintParams(second ?? b.color ?? '#0b0b0c', 'solid').color; B.uBandC.value[i].set(pc.r, pc.g, pc.b);
      });
    }
  }
  function setPaint(hex, finishName) {
    let metal, second;
    if (hex && typeof hex === 'object' && !hex.isColor) { finishName = hex.finish ?? finishName; metal = hex.metal; second = hex.second; hex = hex.color ?? hex.hex; }
    if (hex == null) return;
    const c = new THREE.Color(hex); const key = hexOf(c);
    const info = paintInfo.find((p) => hexOf(p.hex) === key);
    const want = finishOf(finishName) ? finishName : (finishOf(info?.finish) ? info.finish : (state.finishName || 'metallic'));
    const p = paintParams(c, want, { metal });
    for (const m of paintMats) applyPaint(m, p);
    if (bandsDef.length) setBands(second);
    state.paint = key; state.finish = p.finish; state.finishName = want; state.metal = p.metal;
  }
  // [modshop] paintSweep(hex, finish, ms): setPaint, laid on as a wet coat flowing from the nose to the tail (patchPaint's
  // SWEEP_BODY): the old color stays where the coat has not reached yet. Time-based (requestAnimationFrame), ~1.1 s; a new
  // call restarts from the color on the car. Returns a promise that resolves when the coat has settled.
  let sweepRaf = 0, zr = null;
  function paintSweep(hex, finishName, ms = 1100) {
    const mats = paintMats.filter((m) => m.userData.sweep);
    if (!mats.length || typeof requestAnimationFrame !== 'function') { setPaint(hex, finishName); return Promise.resolve(); }
    if (!zr) { zr = [9, -9]; model.traverse((o) => { if (!o.isMesh || ![].concat(o.material).some((m) => paintMats.includes(m) || /^paint/.test(String((m && m.name) || '')))) return; o.geometry.computeBoundingBox(); zr[0] = Math.min(zr[0], o.geometry.boundingBox.min.z); zr[1] = Math.max(zr[1], o.geometry.boundingBox.max.z); }); if (!(zr[1] > zr[0])) zr = [-2.4, 2.4]; }
    const old = mats.map((m) => [m.color.clone(), m.roughness, m.metalness]);
    cancelAnimationFrame(sweepRaf);
    setPaint(hex, finishName);
    // the nose is the end the headlights are at (the car's +z or -z in its own space)
    const hz = (entry.headlights || [])[0], fwd = hz ? Math.sign(hz[2]) || -1 : -1;
    const z0 = fwd < 0 ? zr[0] - 0.1 : zr[1] + 0.1, z1 = fwd < 0 ? zr[1] + 1.4 : zr[0] - 1.4, dir = fwd < 0 ? 1 : -1;
    mats.forEach((m, i) => { const S = m.userData.sweep; S.uSweepOld.value.set(old[i][0].r, old[i][0].g, old[i][0].b, old[i][1]); S.uSweepOld2.value.set(old[i][2], 0, 0, 0); S.uSweep.value.set(z0, dir, 1, 0.55); });
    const t0 = performance.now();
    return new Promise((res) => {
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;   // ease in-out
        const z = z0 + (z1 - z0) * e;
        // the coat's front runs along the car; the flowing direction sets which side of the line is painted
        for (const m of mats) { const U = m.userData.sweep.uSweep.value; U.x = z; U.w = 0.55 * (1 - 0.6 * k); }
        if (k < 1) { sweepRaf = requestAnimationFrame(step); return; }
        for (const m of mats) m.userData.sweep.uSweep.value.z = 0;
        res();
      };
      sweepRaf = requestAnimationFrame(step);
    });
  }
  // [lamps] tail 3.6: running tail lamps lit like a real car's with its lights on (clearly red, not a faint glow); the brake is ~3x that
  const K = { head: 9, core: 22, drl: 3, tail: 3.6, brake: 11, reverse: 7, ...(entry.lampGain || {}) };   // HDR: the game's bloom takes it from here
  function setLights({ head = state.head, brake = state.brake, reverse = state.reverse } = {}) {
    const h = head === true ? 1 : +head || 0, b = THREE.MathUtils.clamp(+brake || 0, 0, 1), r = reverse === true ? 1 : +reverse || 0;
    state.head = h; state.brake = b; state.reverse = r;
    uHead.value.set(h * K.head, 0, h * K.drl);
    // [car4] running half of K.tail, the brake 1.6 x K.brake: at the old 3.6 / 11 the running lamps already burnt the red channel
    // out through the tone curve, so the brake only turned them a shade pinker (garage: +10 % red, no bloom). Now the running
    // lamps sit a deep, unsaturated red and the brake is ~5 x brighter, enough luminance (red weighs 0.21) to cross the bloom threshold
    const run = K.tail * 0.5 * (0.8 + 0.2 * h), brk = b * K.brake * 1.6;   // running tail lamps are always on, day and night
    // [carlook] manifest tailAmber (default 0.7): how much the amber texels of the tail atlas light with the reds. Orange-red tail
    // strips classify as amber and need it; a car whose atlas holds real amber indicators (the F40: four round lamps, two of
    // them turn signals) sets 0, or its indicators glowed orange as running lamps (the "glazed" tail lamps)
    uTail.value.set(r * K.reverse, Math.max(run, brk), Math.max(run, brk) * (entry.tailAmber ?? 0.7));
    for (let i = 0; i < 4; i++) { uSpotHC.value[i].set(1, 0.96, 0.88).multiplyScalar(h * K.core); uSpotTC.value[i].set(1, 1, 1).multiplyScalar(r * K.reverse * 1.6); }
    const tg = (uDmgT.value.x + uDmgT.value.y) / 2;
    for (const m of lampHead) if (!m.emissiveMap) m.emissiveIntensity = h * 0.5;          // untextured lamp housings: a modest even glow
    // [carlook] running 0.3 x tail (was 0.6): a whole untextured lens panel at 1.7 burnt out to salmon through the tone curve
    // (the AE86s two wide tail panels); the brake keeps its full strength
    for (const m of lampTail) if (!m.emissiveMap) m.emissiveIntensity = Math.max(run * 0.3, b * K.brake * 0.8);   // [lamps] untextured lamps: running lit red, not burnt out to pink
    for (const m of redGlass) m.emissiveIntensity = Math.max(0.55 * (K.tail / 2.4), b * 9 * (K.brake / 11)) * tg;   // per-car lampGain reaches the red lenses too   // [car4] running halved, brake x1.4
    for (const m of amberGlass) m.emissiveIntensity = h * 0.25;
    for (const [list, l0] of [[glow.head, h * 0.5], [glow.tail, Math.max(0.12, b)], [glow.reverse, r * 0.35]]) for (const sp of list) sp.userData.l0 = l0;
    setGlow(glow.head, 0, uDmgH); setGlow(glow.tail, 0, uDmgT); setGlow(glow.reverse, 0, uDmgT);
  }
  // [dmg] cardamage.js: per-side lamp gain (1 = whole, 0 = out) and crack amount; null = all whole again
  function setLampDamage(d) {
    const H = d ? d.head : [1, 1], T = d ? d.tail : [1, 1], cH = d ? d.crackHead : [0, 0], cT = d ? d.crackTail : [0, 0];
    uDmgH.value.set(H[0], H[1], cH[0], cH[1]); uDmgT.value.set(T[0], T[1], cT[0], cT[1]);
    lampDamage.head[0] = H[0]; lampDamage.head[1] = H[1]; lampDamage.tail[0] = T[0]; lampDamage.tail[1] = T[1];
    setLights();
  }
  const lampDamage = { head: [1, 1], tail: [1, 1] };
  setPaint(paint ?? entry.paints?.[0] ?? '#8a9099');
  setLights({ head: 0, brake: 0, reverse: 0 });

  const v3 = (a) => (a || []).filter(Boolean).map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  return {
    id: entry.id, entry, root, body, wheels, steer, steerR, hubs,
    dims: entry.dims || null,
    exhausts: v3(entry.exhausts), headlights: v3(entry.headlights), taillights: v3(entry.taillights),
    paintMaterials: paintMats, lightMaterials: { head: lampHead, tail: lampTail, redGlass, amberGlass }, glowSprites: glow,
    get paint() { return state.paint; }, get finish() { return state.finish; }, fx, lampSpots: spots, get lights() { return { head: state.head, brake: state.brake, reverse: state.reverse }; },
    setPaint, paintSweep, setLights, setLampDamage, lampDamage,
    dispose(o) { if (!root.userData.gone) { root.userData.gone = true; src.live = Math.max(0, (src.live || 1) - 1); } root.removeFromParent();
      // [preload] the merged shadow casters reflect.js builds for this instance (its own geometry): they leaked ~15 GPU
      // geometries per car shown, 785 over one cycle through the 51 cars (dev/preload_trace.mjs --cycle)
      { const ud = this && this.userData, cs = (ud && ud._casters) || []; for (const c of cs) { c.removeFromParent(); c.geometry.dispose(); } if (ud) ud._casters = []; }
      if (o && o.keepPrograms) { for (const m of own) parked.push([m, src]); while (parked.length > 600) parked.shift()[0].dispose(); } else for (const m of own) m.dispose(); },   // geometry / textures stay cached with the GLB; [roster] keepPrograms: the garage parks the materials so their shader programs stay linked for the next visit
  };
}

// ------------------------------------------------------------------------------------------------ preloading
// Swapping cars hitches when the GLB is parsed, its textures are uploaded and its shaders are compiled in the frame that
// shows it. preloadCar() does all of that ahead of time in small slices:
//   await preloadCar('veloce', { renderer, scene, camera, envMap });     // renderer = THREE.WebGLRenderer; envMap = the car reflection probe (if any)
//   preloadNeighbors('veloce', ctx);                                     // previous and next car in manifest order, one after the other
// A warmed car keeps one hidden instance alive so its shader programs stay linked. At most `keep` GLBs stay cached.
const idle = () => new Promise((r) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => r(), { timeout: 120 }) : setTimeout(r, 16)));
// [garage] the car the player picked and is waiting for: its preload runs a few ms after every frame instead of in idle time
// (with the garage drawing every frame, idle slices often wait for their 120 ms timeout)
let hurry = null, fastT = 0;
export function hurryCar(id) { hurry = id || null; }
const fast = () => new Promise((r) => { if (performance.now() - fastT < 8) { r(); return; } requestAnimationFrame(() => setTimeout(() => { fastT = performance.now(); r(); }, 0)); });   // [preload] 8 ms of work per frame for the car the player waits for (was 5)
// [preload] background warming keeps going for up to 4 ms once an idle callback fires (it took ONE small step per idle
// callback: with the garage drawing every frame those often waited for their 120 ms timeout, so warming one neighbor took
// several seconds and the first next / previous press after opening the garage found it cold)
let bgT = 0;
const idleBg = () => (performance.now() - bgT < 4 ? Promise.resolve() : new Promise((r) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => { bgT = performance.now(); r(); }, { timeout: 120 }) : setTimeout(() => { bgT = performance.now(); r(); }, 16))));
const warming = new Map(), warmDone = new Set();   // [preload] warmDone: keys whose preload finished
// [preload] compile with the scene's probe bound to every lit material, as the shown car will be drawn (reflect.js binds it),
// then put each material's own envMap back: the programs are built in the synchronous part of compileAsync
function withEnv(root, env, fn) {
  // [preload5] the hidden copy's own lights (its CarFX night lamps) stay out of the compile: three counts the lights of the
  // object compiled as well as the scene's, so the copy's programs had two cars' lamps (5 point / 5 spot lights instead of
  // 4 / 3) and were never drawn; the car it replaces carries the same lamps in the scene (dev/preload_trace.mjs --gprog: 24
  // of the ~40 programs at the garage's opening)
  const lit = []; root.traverse((o) => { if (o.isLight && o.visible) { lit.push(o); o.visible = false; } });
  try { return withEnv0(root, env, fn); } finally { for (const o of lit) o.visible = true; }
}
function withEnv0(root, env, fn) {
  if (!env) return fn();
  const was = []; root.traverse((o) => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.isMeshStandardMaterial) { was.push([m, m.envMap]); m.envMap = env; } });
  try { return fn(); } finally { for (const [m, e] of was) m.envMap = e; }
}
let warmRT = null, warmScene = null;
const busy = new Map();   // [stab] id -> preloads in flight (never evicted meanwhile)
export function preloadCar(id, ctx = {}) {
  const key = id + (ctx.renderer ? ':gpu' + (ctx.sceneKey ? ':' + ctx.sceneKey : '') : '');   // [lead] shaders depend on the scene's lights: warm once per scene (map, garage)
  if (warming.has(key)) return warming.get(key);
  busy.set(id, (busy.get(id) || 0) + 1);
  const idle = () => (hurry === id ? fast() : idleBg());   // [garage]
  const p = (async () => {
    const cars = await listCars(); const entry = cars.find((c) => c.id === id); if (!entry) return false;
    const url = CARS_BASE + id + '/car.glb';
    let sp = gltfCache.get(url);
    if (!sp) { await idle(); sp = loadGlb(url).then(srcOf); gltfCache.set(url, sp); sp.catch(() => gltfCache.delete(url)); }
    const src = await sp; src.used = performance.now();
    if (src.gone) { warming.delete(key); busy.set(id, busy.get(id) - 1); return preloadCar(id, ctx).finally(() => busy.set(id, (busy.get(id) || 0) + 1)); }   // [stab] evicted meanwhile: start over
    const r = ctx.renderer; if (!r) return true;
    if (src.warm && ctx.sceneKey && !(src.warmKeys || (src.warmKeys = new Set())).has(ctx.sceneKey) && ctx.camera && r.compileAsync) {
      // [lead] already parsed and uploaded for another scene: only its shader variants for this scene's lights are missing
      src.warmKeys.add(ctx.sceneKey); await idle();
      const inst = src.warm, hidden = [];
      inst.root.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = !o.userData.noShadow; if (!o.visible) { hidden.push(o); o.visible = true; } } });
      const prev = r.getRenderTarget(), rt = warmRT || (warmRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
      try { r.setRenderTarget(ctx.target || rt); const done = withEnv(inst.root, ctx.envMap, () => r.compileAsync(inst.root, ctx.camera, ctx.scene || inst.root)); r.setRenderTarget(prev); for (const o of hidden) o.visible = false; await done; }
      catch (e) { r.setRenderTarget(prev); for (const o of hidden) o.visible = false; }
      return true;
    }
    if (src.warm) return true;
    await idle();
    try { await prepareDriver(entry); } catch (e) { /* the stand-in */ }                                     // [driver] his pose for this car, baked in the background
    await idle();
    const inst = instantiate(src, entry); inst.root.userData.gone = true; src.live = Math.max(0, src.live - 1);      // hidden: never in a scene
    src.warm = inst; if (ctx.sceneKey) (src.warmKeys || (src.warmKeys = new Set())).add(ctx.sceneKey);
    // [driver] the wheel measurements, the cabin edits + driver and the probe wrapping below each get their own idle slice (one
    // long task here was the 50-90 ms frame a few hundred ms after every garage pick, while the next neighbour warmed)
    for (let i = 0; i < 4; i++) { await idle(); try { premeasureWheel(inst, i); } catch (e) { /* CarFX measures it */ } }
    await idle();
    try { src.warmFx = new CarFX(inst); } catch (e) { console.warn('[cars] warm fx', e); }       // its materials and wheel measurements too (no lights: the shown car's are already in the scene)
    await idle();
    // the game wraps car materials (probe parallax, alpha-to-coverage): ctx.prepare(inst) must apply the same to this hidden copy
    if (ctx.prepare) { try { ctx.prepare(inst); } catch (e) { console.warn('[cars] warm prepare', e); } }
    const mats = new Set(), tex = new Set();
    inst.root.traverse((o) => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) mats.add(m); });
    for (const m of mats) {
      if (ctx.envMap && m.isMeshStandardMaterial && !m.envMap) { m.envMap = ctx.envMap; }
      for (const k of ['map', 'normalMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'alphaMap']) if (m[k] && m[k].image) tex.add(m[k]);
    }
    for (const t of tex) { try { r.initTexture(t); } catch { /* not ready: the first frame uploads it */ } await idle(); }   // [roster] one texture per idle slice (29 cars: keep every slice short)
    if (ctx.camera && r.compileAsync) {
      // the game draws the car into an HDR target (no tone mapping, linear output) with shadows on every mesh: compile exactly that variant
      const hidden = [];
      inst.root.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = !o.userData.noShadow; if (!o.visible) { hidden.push(o); o.visible = true; } } });
      const prev = r.getRenderTarget(), rt = warmRT || (warmRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
      try { r.setRenderTarget(ctx.target || rt); const done = withEnv(inst.root, ctx.envMap, () => r.compileAsync(inst.root, ctx.camera, ctx.scene || inst.root)); r.setRenderTarget(prev); for (const o of hidden) o.visible = false; await done; }
      catch (e) { r.setRenderTarget(prev); for (const o of hidden) o.visible = false; console.warn('[cars] warm compile', e); }
    }
    // vertex buffers: draw the hidden copy a few meshes at a time into a 4 px target with one flat material (uploads every attribute)
    if (ctx.camera) {
      const ws = warmScene || (warmScene = Object.assign(new THREE.Scene(), { overrideMaterial: new THREE.MeshBasicMaterial() }));
      const rt = warmRT || (warmRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
      const meshes = []; inst.root.traverse((o) => { if (o.isMesh) meshes.push([o, o.visible, o.frustumCulled]); });
      for (const [o] of meshes) o.visible = false;
      ws.add(inst.root);
      for (let i = 0; i < meshes.length; i += 2) {   // [roster] two meshes per idle slice
        const batch = meshes.slice(i, i + 2); for (const [o] of batch) { o.visible = true; o.frustumCulled = false; }
        const prev = r.getRenderTarget(), auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
        try { r.setRenderTarget(rt); r.render(ws, ctx.camera); } catch (e) { /* the real first frame uploads what is left */ }
        r.setRenderTarget(prev); r.shadowMap.autoUpdate = auto;
        for (const [o] of batch) o.visible = false;
        await idle();
      }
      ws.remove(inst.root);
      for (const [o, vis, fc] of meshes) { o.visible = vis; o.frustumCulled = fc; }
    }
    if (ctx.envMap) for (const m of src.mats.values()) if (m.envMap === ctx.envMap) m.envMap = null;      // shared materials: the reflection probe binds them itself (both program variants stay linked)
    return true;
  })().catch((e) => { warming.delete(key); console.warn('[cars] preload failed', id, e); return false; })
    .then((ok) => { if (ok && warming.get(key) === p) warmDone.add(key); return ok; })   // [preload] cacheStats
    .finally(() => { busy.set(id, Math.max(0, (busy.get(id) || 1) - 1)); });
  warming.set(key, p);
  return p;
}
// [stab] Memory: the 29 GLBs together hold about 2.4 GB of textures and 230 MB of vertex buffers once uploaded, which
// crashed the tab (GPU process out of memory) on 8-16 GB laptops when the garage warmed every car. The garage now keeps a
// window of WARM_RADIUS cars either side of the shown one warm and evicts the least recently used beyond WARM_KEEP; a far
// pick loads in the background (the old car stays on the turntable meanwhile).
export const WARM_RADIUS = 2, WARM_KEEP = 6;
let warmGen = 0;
/** [lead] the garage: the cars around `id` parsed, uploaded and compiled for the garage's lights, nearest first; far ones are freed */
export async function preloadAll(id, ctx = {}) {
  const gen = ++warmGen;
  const cars = await listCars(), n = cars.length, i = Math.max(0, cars.findIndex((c) => c.id === id)), order = [cars[i].id];
  for (let d = 1; d <= WARM_RADIUS; d++) for (const j of [i + d, i - d]) { const c = cars[((j % n) + n) % n].id; if (!order.includes(c)) order.push(c); }
  await evictCars(order, WARM_KEEP);
  for (const c of order) {
    if ((ctx.stop && ctx.stop()) || gen !== warmGen) return;   // left the garage, or a newer pick re-centred the window
    await preloadCar(c, ctx);
  }
  if (gen === warmGen) await evictCars(order, WARM_KEEP);
}
/** [preload] warm `ids` in order (ALL CARS: the hovered card, then its neighbors) and keep at most WARM_KEEP cached, never
 *  dropping `keepIds` or a car on show; a newer call (or a garage re-centre) stops this one */
export async function preloadSet(ids, ctx = {}, keepIds = ids) {
  const gen = ++warmGen;
  await evictCars(keepIds, WARM_KEEP);
  for (const c of ids) {
    if ((ctx.stop && ctx.stop()) || gen !== warmGen) return;
    await preloadCar(c, ctx);
  }
  if (gen === warmGen) await evictCars(keepIds, WARM_KEEP);
}
/** [preload] how many car GLBs are parsed (and warm) now: dev/preload_trace.mjs checks the warm set stays bounded */
export function cacheStats() { let warm = 0, tex = 0; for (const k of warming.keys()) if (k.endsWith(':garage')) warm++; for (const s of live) tex += s.texMB; return { glbs: live.size, warmGarage: warm, parked: parked.length, carTexMB: Math.round(tex), ready: [...warmDone].filter((k) => k.endsWith(':garage')).map((k) => k.split(':')[0]) }; }
export async function preloadNeighbors(id, ctx = {}, keep = 4) {
  const cars = await listCars(), i = cars.findIndex((c) => c.id === id); if (i < 0) return;
  const ids = [cars[(i + 1) % cars.length].id, cars[(i - 1 + cars.length) % cars.length].id].filter((x, k, a) => x !== id && a.indexOf(x) === k);
  for (const n of ids) await preloadCar(n, ctx);
  await evictCars([id, ...ids], Math.max(keep, 1));   // forget the least recently used cars that nobody is showing
}
/** [stab] free every cached car except `keepIds` and any car that is on show (e.g. on map start: only the driven car stays) */
export function trimCars(keepIds = []) { warmGen++; return evictCars(keepIds, 0); }
async function evictCars(keepIds, max) {
  const have = [];
  for (const [url, p] of [...gltfCache]) { if (!url.startsWith(CARS_BASE)) continue; const s = await p.catch(() => null); if (s && !s.gone) have.push({ id: url.slice(CARS_BASE.length).split('/')[0], s }); }
  have.sort((a, b) => (a.s.used || 0) - (b.s.used || 0));   // least recently used first
  let left = have.length;
  for (const { id, s } of have) {
    if (left <= max) break;
    if ((s.live || 0) > 0 || keepIds.includes(id) || busy.get(id)) continue;
    await unloadCar(id); left--;
  }
}

/** Free a cached GLB completely (geometry, textures, shared materials). Only when no instance of it is alive. */
export async function unloadCar(id) {
  const url = CARS_BASE + id + '/car.glb'; const p = gltfCache.get(url); if (!p) return;
  gltfCache.delete(url);
  for (const k of [...warming.keys()]) if (k === id || k.startsWith(id + ':')) warming.delete(k);
  for (const k of [...warmDone]) if (k === id || k.startsWith(id + ':')) warmDone.delete(k);   // [preload]   // [stab] every scene's warm entry, so a later preload starts over
  const src = await p.catch(() => null); if (!src) return;
  src.gone = true; live.delete(src);   // [preload]
  try { releaseDriver(id); } catch (e) { /* kept */ }   // [preload] its baked driver pose too
  if (src.warmFx) { src.warmFx.dispose(); src.warmFx = null; }
  if (src.warm) { src.warm.dispose(); src.warm = null; }
  const tex = new Set(), grab = (m) => { for (const k in m) { const v = m[k]; if (v && v.isTexture) tex.add(v); } };
  for (let j = parked.length - 1; j >= 0; j--) if (parked[j][1] === src) { parked[j][0].dispose(); parked.splice(j, 1); }   // [stab] parked materials of this car hold its textures
  src.scene.traverse((o) => {
    if (!o.isMesh) return; o.geometry.dispose();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) { grab(m); m.dispose(); }
  });
  for (const m of src.mats.values()) { grab(m); m.dispose(); }
  if (src.plateMat) { src.plateMat.dispose(); src.plateMat = null; }
  for (const t of tex) {
    if (t === glowTex) continue;   // shared by every car
    t.dispose();
    const d = t.source && t.source.data; if (d && typeof d.close === 'function') { try { d.close(); } catch (e) { /* already closed */ } }   // [stab] the decoded ImageBitmap, now rather than at some later GC
  }
}

export { CarFX };
export { prepareDriver };      // [driver]
export { CarDamage } from './cardamage.js';   // [dmg]
export { CarBeams } from './carbeams.js';     // [beams]

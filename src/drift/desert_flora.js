// [rr2] Red Rock as southern Utah canyon country: plants and rock forms the prop library has no model for, built at load time.
//   Joshua tree (Yucca brevifolia: only on the far south-western flats, as in the Beaver Dam Slope / St George corner),
//   prickly pear (Opuntia: pads in clumps), cholla (Cylindropuntia: jointed stems in pale spines), banana yucca rosettes,
//   hoodoos (Goblin Valley / Bryce: soft-rock columns under a hard cap), slickrock domes (cross-bedded Navajo "beehives"),
//   and the far buttes and mesas on the horizon (Monument Valley / Capitol Reef walls).
import * as THREE from 'three';
import { Simplex } from '../core/noise.js';
import { surfaceNets } from './coast_rocks.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const rnd = (seed) => (k) => { const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------------------------------------------------------------- geometry assembly with a per-vertex colour
class Build {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.idx = []; }
  add(g, color, m) {
    const p = g.attributes.position, n = g.attributes.normal, o = this.pos.length / 3, c = new THREE.Color(color), nm = m ? new THREE.Matrix3().getNormalMatrix(m) : null, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i); if (nm) v.applyMatrix3(nm).normalize(); this.nrm.push(v.x, v.y, v.z);
      this.col.push(c.r, c.g, c.b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(g.index.array[i] + o); else for (let i = 0; i < p.count; i++) this.idx.push(o + i);
    g.dispose();
  }
  geo() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(this.idx); g.computeBoundingSphere(); return g;
  }
}
// a bent, tapered limb along a quadratic curve
function limb(a, mid, b, r0, r1, radial = 6, segs = 5) {
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b), tg = new THREE.TubeGeometry(curve, segs, 1, radial, false), p = tg.attributes.position, n = tg.attributes.normal;
  for (let i = 0; i < p.count; i++) { const u = Math.floor(i / (radial + 1)) / segs, c = curve.getPoint(u), rr = r0 + (r1 - r0) * u; p.setXYZ(i, c.x + n.getX(i) * rr, c.y + n.getY(i) * rr, c.z + n.getZ(i) * rr); }
  return tg;
}
// a rosette of stiff blades fanning out from a point (yucca, Joshua tree tips): each blade a narrow tapering quad, both sides
function rosette(B, at, R, n, up, color, r, k0 = 0, wd = 0.035) {
  const g = new THREE.BufferGeometry(), pos = [], nrm = [], idx = [];
  for (let i = 0; i < n; i++) {
    const az = i * 2.39996 + r(k0 + i) * 0.4, el = Math.min(1.45, up + (i / n) * (1.4 - up) * 0.9 + (r(k0 + i + 50) - 0.5) * 0.3);
    const L = R * (0.7 + 0.5 * r(k0 + i + 90)), dx = Math.cos(az) * Math.cos(el), dy = Math.sin(el), dz = Math.sin(az) * Math.cos(el);
    const sx = -Math.sin(az) * wd * R, sz = Math.cos(az) * wd * R, droop = -0.12 * L * Math.cos(el);
    const o = pos.length / 3;
    pos.push(-sx, 0, -sz, sx, 0, sz, dx * L * 0.55 + sx * 0.6, dy * L * 0.55, dz * L * 0.55 + sz * 0.6, dx * L * 0.55 - sx * 0.6, dy * L * 0.55, dz * L * 0.55 - sz * 0.6, dx * L, dy * L + droop, dz * L);
    const nx = -dy * Math.cos(az), ny = Math.cos(el), nz = -dy * Math.sin(az);
    for (let q = 0; q < 5; q++) nrm.push(nx, ny, nz);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3, o + 3, o + 2, o + 4);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx);
  B.add(g, color, new THREE.Matrix4().makeTranslation(at.x, at.y, at.z));
}

/** Joshua tree: a shaggy trunk forking into crooked arms, each ending in a dense rosette of dagger leaves. */
export function joshuaGeo(seed) {
  const r = rnd(seed), B = new Build(), H = 2.2 + r(1) * 1.6, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const bark = 0x6e6250, dead = 0x8a7458, leaf = 0x6f8450;
  const top = V((r(2) - 0.5) * 0.4, H, (r(3) - 0.5) * 0.4);
  B.add(limb(V(0, -0.3, 0), V(0, H * 0.5, 0), top, 0.26, 0.19, 7, 4), bark);
  const tips = [];
  const branch = (from, dir, len, rad, depth, k) => {
    const end = from.clone().add(dir.clone().multiplyScalar(len)), mid = from.clone().lerp(end, 0.5).add(V(0, len * 0.18, 0));
    B.add(limb(from, mid, end, rad, rad * 0.8, 6, 3), dead);
    if (depth > 0 && r(k) < 0.85) for (let j = 0; j < 2; j++) {
      const a = Math.atan2(dir.z, dir.x) + (j ? 0.7 : -0.7) + (r(k + j + 3) - 0.5) * 0.6;
      branch(end, V(Math.cos(a) * 0.55, 0.85, Math.sin(a) * 0.55).normalize(), len * 0.7, rad * 0.75, depth - 1, k * 3 + j + 7);
    } else tips.push(end);
  };
  const nArm = 2 + Math.floor(r(4) * 3);
  for (let j = 0; j < nArm; j++) { const a = j / nArm * 6.283 + r(10 + j); branch(top, V(Math.cos(a) * 0.7, 0.7, Math.sin(a) * 0.7).normalize(), 0.8 + r(20 + j) * 0.7, 0.15, 1 + Math.floor(r(30 + j) * 1.5), 40 + j * 11); }
  tips.forEach((t, i) => { rosette(B, t, 0.6, 56, -0.35, leaf, r, 100 + i * 37, 0.07); rosette(B, t.clone().add(V(0, -0.2, 0)), 0.5, 22, -0.9, dead, r, 300 + i * 13, 0.06); });   // a dense ball of daggers, a dead skirt under it   // live tuft, dead skirt below
  return B.geo();
}

/** Prickly pear: chains of flat oval pads, each grown from the rim of the one below. */
const PAD = (() => { const g0 = new THREE.IcosahedronGeometry(1, 1); g0.deleteAttribute('normal'); g0.deleteAttribute('uv'); return mergeVertices(g0); })();
export function opuntiaGeo(seed) {
  const r = rnd(seed), B = new Build(), N = new Simplex(seed);
  const pad = (c, yaw, tilt, s, color) => {
    const g = PAD.clone(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * (1 + 0.06 * N.noise3(x * 3, y * 3, z * 3)), y, z * 0.22); }
    g.computeVertexNormals();
    const m = new THREE.Matrix4().compose(c, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, tilt, 'YXZ')), new THREE.Vector3(s * 0.8, s, s));
    B.add(g, color, m);
  };
  const greens = [0x86a466, 0x92ac6e, 0x7c9a60, 0x9a9e6a];
  const grow = (base, yaw, tilt, s, depth, k) => {
    const c = base.clone().add(new THREE.Vector3(Math.sin(tilt) * s * 0.8 * Math.cos(yaw), Math.cos(tilt) * s * 0.85, -Math.sin(tilt) * s * 0.8 * Math.sin(yaw)));
    pad(c, yaw, tilt, s, r(k) < 0.15 ? 0x9a7270 : greens[Math.floor(r(k + 1) * 4)]);   // a few drought-purpled pads
    if (depth > 0) for (let j = 0, n = 1 + Math.floor(r(k + 2) * 2.2); j < n; j++) {
      const top = c.clone().add(new THREE.Vector3(0, s * 0.85, 0));
      grow(top, yaw + (r(k + j + 5) - 0.5) * 1.6, (r(k + j + 8) - 0.5) * 1.2, s * (0.8 + r(k + j + 9) * 0.25), depth - 1, k * 5 + j + 11);
    }
  };
  for (let j = 0, n = 3 + Math.floor(r(1) * 4); j < n; j++) { const a = r(2 + j) * 6.283, d = r(9 + j) * 0.45; grow(new THREE.Vector3(Math.cos(a) * d, -0.1, Math.sin(a) * d), r(20 + j) * 3.14, (r(30 + j) - 0.5) * 1.3, 0.16 + r(40 + j) * 0.06, 2, 50 + j * 7); }
  return B.geo();
}

/** Cholla: a short trunk and jointed, forking stems, every joint furred with pale spines (the shader's rim). */
export function chollaGeo(seed) {
  const r = rnd(seed), B = new Build(), V = (x, y, z) => new THREE.Vector3(x, y, z), H = 0.5 + r(1) * 0.5;
  B.add(limb(V(0, -0.1, 0), V(0, H * 0.5, 0), V(0, H, 0), 0.08, 0.07, 6, 3), 0x7d7a5e);
  const seg = (from, dir, len, depth, k) => {
    const end = from.clone().add(dir.clone().multiplyScalar(len));
    B.add(limb(from, from.clone().lerp(end, 0.5).add(V(0, 0.02, 0)), end, 0.055, 0.05, 6, 2), 0xb8b27c);
    if (depth > 0) for (let j = 0, n = r(k) < 0.55 ? 2 : 1; j < n; j++) {
      const a = Math.atan2(dir.z, dir.x) + (r(k + j + 1) - 0.5) * 1.8, e = 0.35 + r(k + j + 4) * 0.8;
      seg(end, V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).normalize(), 0.2 + r(k + j + 7) * 0.12, depth - 1, k * 4 + j + 9);
    }
  };
  for (let j = 0, n = 3 + Math.floor(r(2) * 3); j < n; j++) { const a = j / n * 6.283 + r(5 + j), e = 0.3 + r(9 + j) * 0.6; seg(V(0, H * (0.75 + 0.25 * r(12 + j)), 0), V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), 0.26, 3, 30 + j * 13); }
  return B.geo();
}

/** Banana yucca: a rosette of stiff blue-green daggers, often two or three crowns together, sometimes last year's seed stalk. */
export function yuccaGeo(seed) {
  const r = rnd(seed), B = new Build();
  for (let j = 0, n = 1 + Math.floor(r(1) * 2.5); j < n; j++) {
    const a = r(2 + j) * 6.283, d = j ? 0.35 + r(5 + j) * 0.3 : 0;
    rosette(B, new THREE.Vector3(Math.cos(a) * d, 0.02, Math.sin(a) * d), 0.62 + r(8 + j) * 0.25, 46, 0.25, j % 2 ? 0x8aa070 : 0x7f9a6c, r, 200 * j, 0.055);
  }
  if (r(20) < 0.35) B.add(limb(new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0.05, 0.8, 0), new THREE.Vector3(0.12, 1.4 + r(21) * 0.5, 0.03), 0.025, 0.012, 4, 3), 0x7a6448);
  return B.geo();
}

/** Plant material: vertex colours, tone broken by a fine noise; `spines` adds the pale backlit fur of cacti at grazing angles. */
export function plantMaterial({ spines = 0, rough = 0.85, side = THREE.FrontSide } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0, side });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlW;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 tw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        tw = instanceMatrix * tw;
        #endif
        vPlW = (modelMatrix * tw).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPlW;
      float plH(vec3 p){ return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= 0.82 + 0.36 * plH(vPlW * 9.0) * plH(vPlW * 2.3 + 0.5);
        ${spines ? `{ float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
          float dots = step(0.86, plH(vPlW * 26.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.86, 0.66), clamp(pow(rim, 2.2) * ${spines.toFixed(2)} + dots * 0.35, 0.0, 0.9)); }` : ''}`);
  };
  m.customProgramCacheKey = () => 'rrplant-' + spines + '-' + rough + '-' + side;
  return m;
}

// ---------------------------------------------------------------- rock forms (local metres, y = 0 at the ground)
// 'hoodoo'  a soft siltstone column, waisted in its weak beds, under a hard sandstone cap wider than its neck;
// 'dome'    a slickrock "beehive": a squat cross-bedded Navajo dome, partly buried;
// 'fin'     a narrow wall of jointed sandstone (Arches / Valley of Fire fins).
export function rockFormGeo(kind, seed, size = 1) {
  const N = new Simplex(seed * 11 + 5), r = rnd(seed);
  if (kind === 'dome') {
    const R = (9 + r(1) * 9) * size, H = R * (0.5 + r(2) * 0.35);
    const f = (x, y, z) => { const e = Math.hypot(x / R, (y + R * 0.15) / H, z / (R * (0.8 + r(3) * 0.3))) - 1; return e * R * 0.6 + N.fbm3(x * 0.05, y * 0.05, z * 0.05, 3) * 2.2 * size + Math.sin(y * 2.2 + N.noise3(x * 0.1, 0, z * 0.1) * 2) * 0.12; };
    return surfaceNets(f, [-R * 1.3, -2, -R * 1.3], [R * 1.3, H * 1.1 + 2, R * 1.3], Math.max(0.6, R / 26));
  }
  if (kind === 'fin') {
    const L = (24 + r(1) * 20) * size, W = (2.5 + r(2) * 2) * size, H = (12 + r(3) * 10) * size;
    const f = (x, y, z) => {
      const top = H * (1 - Math.pow(Math.abs(x) / (L * 0.5), 3)) + N.noise3(x * 0.08, 0, 1.7) * 3;
      return Math.max(Math.abs(z) - W * (1 - 0.3 * y / H) - N.fbm3(x * 0.1, y * 0.1, z * 0.1, 3) * 1.2, y - top) + Math.sin(y * 1.4) * 0.15;
    };
    return surfaceNets(f, [-L * 0.6, -2, -W * 2.5], [L * 0.6, H + 4, W * 2.5], Math.max(0.5, 0.6 * size));
  }
  const H = (5 + r(1) * 7) * size, R = (1.3 + r(2) * 0.9) * size, capR = R * (1.25 + r(3) * 0.4), capH = (0.9 + r(4) * 0.8) * size, waist = 0.5 + r(5) * 0.3;
  const f = (x, y, z) => {
    const k = Math.min(Math.max(y / H, 0), 1);
    let rr = R * (1.6 - 0.75 * k) * (1 - (1 - waist) * Math.exp(-Math.pow((k - 0.78) / 0.12, 2)));   // flared foot, pinched neck under the cap
    rr *= 1 - 0.12 * Math.max(0, Math.sin(y * 2.6 / size + N.noise3(x * 0.3, 0, z * 0.3)));         // soft beds weathered back into rings
    let d = Math.hypot(x, z) - rr + N.fbm3(x * 0.35, y * 0.2, z * 0.35, 3) * 0.45 * size;
    d = Math.max(d, y - H);
    const cap = Math.hypot(x / capR, (y - H - capH * 0.35) / capH, z / (capR * 0.85)) - 1;   // the hard caprock boulder
    d = Math.min(d, cap * capH * 0.9 + N.noise3(x * 0.6, y * 0.6, z * 0.6) * 0.2);
    return Math.max(d, -(y + 1.5));
  };
  const b = Math.max(R * 2.2, capR * 1.4) + 1;
  return surfaceNets(f, [-b, -1.5, -b], [b, H + capH * 1.6 + 1, b], Math.max(0.28, 0.34 * size));
}

/** Navajo sandstone, triplanar: the photo's orange beds, bleached caps, desert varnish curtains down the steep faces. */
export function sandstoneMaterial(set, { tile = 8, bleach = 0.5, varnish = 0.8, base = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tRC: { value: set.map }, tRN: { value: set.normalMap }, uSs: { value: new THREE.Vector4(1 / tile, bleach, varnish, base) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSW; varying vec3 vSN; varying float vSL;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 tw = vec4(transformed, 1.0); vec3 tn = objectNormal; vSL = position.y;
          #ifdef USE_INSTANCING
          tw = instanceMatrix * tw; tn = mat3(instanceMatrix) * tn; vSL = position.y * length(instanceMatrix[1].xyz);
          #endif
          vSW = (modelMatrix * tw).xyz; vSN = normalize(mat3(modelMatrix) * tn); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D tRC, tRN; uniform vec4 uSs; varying vec3 vSW; varying vec3 vSN; varying float vSL;
        float ssH(vec3 p){ return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float ssN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(ssH(i), ssH(i + vec3(1,0,0)), f.x), mix(ssH(i + vec3(0,1,0)), ssH(i + vec3(1,1,0)), f.x), f.y), mix(mix(ssH(i + vec3(0,0,1)), ssH(i + vec3(1,0,1)), f.x), mix(ssH(i + vec3(0,1,1)), ssH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `
        vec3 sw = pow(abs(normalize(vSN)), vec3(4.0)); sw /= sw.x + sw.y + sw.z;
        vec3 sc = texture2D(tRC, vSW.zy * uSs.x).rgb * sw.x + texture2D(tRC, vSW.xz * uSs.x + 0.37).rgb * sw.y + texture2D(tRC, vSW.xy * uSs.x + 0.71).rgb * sw.z;
        float lum = dot(sc, vec3(0.3, 0.55, 0.15));
        float un = ssN(vec3(vSL * 0.21, 0.5, 0.5) + vSW.xzx * 0.003);
        sc = mix(sc, vec3(lum) * vec3(1.3, 1.14, 1.0), uSs.y * smoothstep(0.55, 0.8, un) * 0.75);                 // bleached white Navajo
        sc = mix(sc, sc * vec3(0.78, 0.6, 0.55), smoothstep(0.62, 0.85, ssN(vec3(vSL * 0.5, 2.0, 0.0))) * 0.5);  // red-brown siltstone beds
        float hx = vSW.x * 0.71 + vSW.z * 0.7;
        float vs = ssN(vec3(hx * 0.9, vSW.y * 0.05, 3.0)) * 0.6 + ssN(vec3(hx * 3.1, vSW.y * 0.2, 7.0)) * 0.4;
        float varn = smoothstep(0.55, 0.72, vs) * smoothstep(0.35, 0.8, 1.0 - abs(vSN.y)) * uSs.z;                 // desert varnish curtains
        sc = mix(sc, vec3(lum) * vec3(0.36, 0.27, 0.24), varn * 0.75);
        sc *= 0.86 + 0.28 * ssN(vSW * 0.04);
        sc *= mix(1.0, 0.72, uSs.w * (1.0 - smoothstep(0.0, 1.5, vSL)));                                         // the sand-stained foot
        diffuseColor.rgb *= sc;`)
      .replace('#include <normal_fragment_maps>', `{
        vec3 n0 = normalize(vSN);
        vec2 tx = (texture2D(tRN, vSW.zy * uSs.x).xy * 2.0 - 1.0) * 1.2, ty = (texture2D(tRN, vSW.xz * uSs.x + 0.37).xy * 2.0 - 1.0) * 1.2, tz = (texture2D(tRN, vSW.xy * uSs.x + 0.71).xy * 2.0 - 1.0) * 1.2;
        vec3 wn = normalize(vec3(n0.x, tx.y + n0.y, tx.x + n0.z) * sw.x + vec3(ty.x + n0.x, n0.y, ty.y + n0.z) * sw.y + vec3(tz.x + n0.x, tz.y + n0.y, n0.z) * sw.z);
        normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`);
  };
  m.customProgramCacheKey = () => 'rrstone-' + tile + '-' + bleach + '-' + varnish + '-' + base;
  return m;
}

// ---------------------------------------------------------------- far buttes and mesas (Monument Valley skyline), beyond the baked terrain
// Each a polar grid: a caprock table, sheer bedded walls, a talus skirt flaring into the plain. Vertex colours carry the beds
// (pale Shinarump cap, red De Chelly walls, grey-red Organ Rock slopes); the haze does the rest. One draw call.
export function farButtes(level, list, baseY) {
  const pos = [], col = [], idx = [], N = new Simplex(91);
  const cCap = new THREE.Color(0xb49880), cWall = new THREE.Color(0xa8583a), cWall2 = new THREE.Color(0x8c4a34), cTal = new THREE.Color(0x9a6a52), cPlain = new THREE.Color(0xa0705a);
  for (const [cx, cz, R, H, el, seed] of list) {
    const NA = 72, prof = [0, 0.55, 0.8, 0.92, 0.97, 1.0, 1.02, 1.06, 1.2, 1.45, 1.7, 1.9], o = pos.length / 3;
    const outline = (a) => 1 + 0.22 * N.noise2(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6) + 0.08 * N.noise2(Math.cos(a) * 5 + seed, Math.sin(a) * 5);
    for (let i = 0; i < NA; i++) {
      const a = i / NA * Math.PI * 2, k = outline(a);
      for (let j = 0; j < prof.length; j++) {
        const u = prof[j], rr = R * u * k, x = cx + Math.cos(a) * rr * el, z = cz + Math.sin(a) * rr;
        let h, c;
        if (u <= 1.0) { h = H * (u < 0.97 ? 1 : 1 - (u - 0.97) / 0.03 * 0.04) + N.noise2(x * 0.004, z * 0.004) * H * 0.03; c = u < 0.9 ? cCap : cWall; }
        else if (u <= 1.06) { const w = (u - 1.0) / 0.06; h = H * (1 - 0.62 * w); c = w < 0.5 ? cWall : cWall2; }   // the sheer wall
        else { const w = (u - 1.06) / (1.9 - 1.06); h = H * 0.38 * Math.pow(1 - w, 1.8) - 30 * w; c = w < 0.4 ? cTal : cPlain; }   // talus skirt, sinking into the plain
        pos.push(x, baseY + h, z); col.push(c.r, c.g, c.b);
      }
    }
    const NP = prof.length;
    for (let i = 0; i < NA; i++) for (let j = 0; j < NP - 1; j++) { const a = o + i * NP + j, b = o + ((i + 1) % NA) * NP + j; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
  m.name = 'rr:buttes'; m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; level.root.add(m); return m;
}

/** Instanced placement with full orientation: rows [x, y, z, yaw, scale, tiltX?, tiltZ?]. */
export function placeInst(level, geo, mat, rows, { name, cast = true, sy = 1 } = {}) {
  if (!rows.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, rows.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3();
  rows.forEach((r, i) => { M.compose(P.set(r[0], r[1], r[2]), Q.setFromEuler(E.set(r[5] || 0, r[3] || 0, r[6] || 0, 'YXZ')), S.set(r[4], r[4] * sy, r[4])); im.setMatrixAt(i, M); });
  im.computeBoundingSphere(); im.castShadow = cast; im.receiveShadow = true; im.frustumCulled = true; im.name = name || 'rr:inst'; level.root.add(im); return im;
}

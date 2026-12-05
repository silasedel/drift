// [cc2] Coastal Cliffs set pieces built at load time: sea stacks, an arch and reefs (signed-distance shapes meshed with
// surface nets, so they can have overhangs, notches and holes), the triplanar bluff-rock material they share (bedded buff
// sandstone and grey shale, a dark wet / barnacle band at the tide line, white guano on the tops), surf foam round every
// rock standing in the sea, a tide-line patch for the scanned shore boulders, Monterey cypress and ice plant.
import * as THREE from 'three';
import { Simplex } from '../core/noise.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

// ---------------------------------------------------------------- surface nets: one vertex per sign-changing cell, one quad per crossing edge
export function surfaceNets(f, min, max, h) {
  const nx = Math.ceil((max[0] - min[0]) / h) + 1, ny = Math.ceil((max[1] - min[1]) / h) + 1, nz = Math.ceil((max[2] - min[2]) / h) + 1;
  const V = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[id(i, j, k)] = f(min[0] + i * h, min[1] + j * h, min[2] + k * h);
  const cx = nx - 1, cy = ny - 1, cz = nz - 1, cid = (i, j, k) => i + cx * (j + cy * k), CV = new Int32Array(cx * cy * cz).fill(-1);
  const pos = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], c8 = new Float32Array(8);
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    let m = 0; for (let c = 0; c < 8; c++) { const v = V[id(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))]; c8[c] = v; if (v < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) {
      if ((c8[a] < 0) === (c8[b] < 0)) continue;
      const t = c8[a] / (c8[a] - c8[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; n++;
    }
    CV[cid(i, j, k)] = pos.length / 3; pos.push(min[0] + (i + sx / n) * h, min[1] + (j + sy / n) * h, min[2] + (k + sz / n) * h);
  }
  const nrm = new Float32Array(pos.length), e = h * 0.5;
  for (let q = 0; q < pos.length; q += 3) {
    const x = pos[q], y = pos[q + 1], z = pos[q + 2];
    let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e); const l = Math.hypot(gx, gy, gz) || 1;
    nrm[q] = gx / l; nrm[q + 1] = gy / l; nrm[q + 2] = gz / l;
  }
  const idx = [];
  const quad = (a, b, c, d) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    // wind the quad so its face normal agrees with the field's gradient
    const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    if (fx * (nrm[a * 3] + nrm[c * 3]) + fy * (nrm[a * 3 + 1] + nrm[c * 3 + 1]) + fz * (nrm[a * 3 + 2] + nrm[c * 3 + 2]) >= 0) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
  };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const s0 = V[id(i, j, k)] < 0;
    if (i < cx && j > 0 && k > 0 && j < ny - 1 && k < nz - 1 && s0 !== (V[id(i + 1, j, k)] < 0)) quad(CV[cid(i, j - 1, k - 1)], CV[cid(i, j, k - 1)], CV[cid(i, j, k)], CV[cid(i, j - 1, k)]);
    if (j < cy && i > 0 && k > 0 && i < nx - 1 && k < nz - 1 && s0 !== (V[id(i, j + 1, k)] < 0)) quad(CV[cid(i - 1, j, k - 1)], CV[cid(i, j, k - 1)], CV[cid(i, j, k)], CV[cid(i - 1, j, k)]);
    if (k < cz && i > 0 && j > 0 && i < nx - 1 && j < ny - 1 && s0 !== (V[id(i, j, k + 1)] < 0)) quad(CV[cid(i - 1, j - 1, k)], CV[cid(i, j - 1, k)], CV[cid(i, j, k)], CV[cid(i - 1, j, k)]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setIndex(idx);
  g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}

// ---------------------------------------------------------------- the rocks offshore (local metres: y = 0 at sea level, x / z centred)
// kind: 'stack' a tall bedded column, undercut at the waterline, ledges where the soft shale beds weather back;
//       'arch'  a long fin of rock with a sea cave punched through it (Arch Rock / Bixby / Point Dume);
//       'reef'  a low wave-cut platform of tilted beds, half awash; 'needle' a thin pinnacle.
export function rockGeo(kind, seed, size = 1) {
  const N = new Simplex(seed * 7 + 3), r = (k) => { const x = Math.sin(seed * 91.7 + k * 13.3) * 43758.5453; return x - Math.floor(x); };
  const dip = (r(1) - 0.5) * 0.5, dipA = r(2) * 6.283, bed = 2.2 + r(3) * 1.6;   // dipping beds, every rock its own tilt
  const beds = (x, y, z) => { const b = (y + (Math.cos(dipA) * x + Math.sin(dipA) * z) * dip) / bed; const f = b - Math.floor(b); return smooth(0.55, 0.8, f) * (1 - smooth(0.85, 1, f)); };   // 1 inside a soft bed
  let f, H, R, W;
  if (kind === 'arch') {
    H = (16 + r(4) * 10) * size; W = (34 + r(5) * 14) * size; R = (7 + r(6) * 3) * size;
    const cave = { y: H * 0.28, r: H * 0.32, w: W * 0.22 };
    f = (x, y, z) => {
      const ex = Math.abs(x) - W * 0.5, taper = 1 - 0.35 * smooth(0, H, y);
      let d = Math.max(Math.hypot(Math.max(ex, 0), 0) + Math.abs(z) - R * taper * (1 - 0.4 * smooth(-0.3, 1, ex / R + 1)), y - H * (1 - 0.35 * smooth(W * 0.2, W * 0.5, Math.abs(x))));
      d = smin(d, Math.hypot(x - W * 0.42, z) - R * 0.9 * (1 - 0.3 * smooth(0, H * 0.7, y)), R * 0.6);   // the stout landward pier
      d = Math.max(d, -(Math.hypot(x * 0.8, (y - cave.y) * 1.15) - cave.r + 1.5 * N.noise3(x * 0.2, y * 0.2, z * 0.2)));   // the arch: a sea cave worn right through
      d = Math.max(d, -(y + 9));
      return d + N.fbm3(x * 0.11, y * 0.11, z * 0.11, 3) * 2.2 * size + N.noise3(x * 0.45, y * 0.45, z * 0.45) * 0.45 + beds(x, y, z) * 0.9 - 1.4 * smooth(1.8, -0.5, y) * smooth(-6, -1, y) * 0.5;
    };
    return surfaceNets(f, [-W * 0.75, -9, -R * 1.9], [W * 0.75, H + 4, R * 1.9], Math.max(0.8, 1.0 * size));
  }
  if (kind === 'reef') {
    W = (14 + r(4) * 16) * size; H = (1.2 + r(5) * 2.2) * size;
    f = (x, y, z) => {
      const e = Math.hypot(x / W, z / (W * 0.55)) - 1 + N.fbm3(x * 0.06, 0, z * 0.06, 3) * 0.45;
      const top = H * (1 - smooth(-0.6, 0.1, e)) + (Math.cos(dipA) * x + Math.sin(dipA) * z) * dip * 0.25 + N.noise3(x * 0.3, 0, z * 0.3) * 0.5;
      return Math.max(e * W * 0.5, y - top) + beds(x, y * 3, z) * 0.35 + N.noise3(x * 0.5, y * 0.5, z * 0.5) * 0.3;
    };
    return surfaceNets(f, [-W * 1.5, -6, -W * 0.9], [W * 1.5, H + 3, W * 0.9], Math.max(0.6, 0.7 * size));
  }
  const needle = kind === 'needle';
  H = (needle ? 18 + r(4) * 10 : 16 + r(4) * 16) * size; R = (needle ? 3.2 + r(5) * 1.6 : 6 + r(5) * 5) * size;
  const ex = 0.75 + r(6) * 0.5, lean = (r(7) - 0.5) * 0.12, cap = r(8) < 0.5;
  f = (x, y, z) => {
    const yy = Math.max(y, 0), px = x - lean * yy, k = yy / H;
    let rr = R * (1 - (needle ? 0.55 : 0.3) * k) * (1 + 0.25 * smooth(-1, -6, y));   // tapering column on a broad wave-cut foot
    rr *= 1 - 0.18 * smooth(0.4, 3.2, y) * (1 - smooth(3.2, 6, y));                  // the notch the waves cut at the tide line
    rr -= beds(x, y, z) * 0.9;
    let d = Math.hypot(px / ex, z) * Math.min(1, ex) - rr;
    const top = H * (1 - 0.18 * (cap ? smooth(0, R * 1.4, Math.hypot(px, z)) : 0)) + N.noise3(x * 0.12, 0, z * 0.12) * 2.5 * size;
    d = Math.max(d, y - top); d = Math.max(d, -(y + 9));
    return d + N.fbm3(x * 0.1, y * 0.07, z * 0.1, 3) * 2.4 * size + N.noise3(x * 0.42, y * 0.42, z * 0.42) * 0.5;
  };
  const B = R * 1.6 + 4;
  return surfaceNets(f, [-B - H * 0.08, -9, -B], [B + H * 0.08, H + 5, B], Math.max(0.65, (needle ? 0.7 : 0.95) * size));
}

// ---------------------------------------------------------------- bluff rock: triplanar photo rock graded to California coast rock
const NOISE_GLSL = /* glsl */`
  float rkH(vec3 p){ return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float rkN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(rkH(i), rkH(i + vec3(1,0,0)), f.x), mix(rkH(i + vec3(0,1,0)), rkH(i + vec3(1,1,0)), f.x), f.y), mix(mix(rkH(i + vec3(0,0,1)), rkH(i + vec3(1,0,1)), f.x), mix(rkH(i + vec3(0,1,1)), rkH(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
const TRI_PARS = /* glsl */`
  uniform sampler2D tRC, tRN, tRA; uniform vec4 uRk;   // 1 / tile (m), sea level, guano, strata dip
  varying vec3 vTW; varying vec3 vTN;
  vec4 triS(sampler2D t, vec3 p, vec3 w){ return texture2D(t, p.zy * uRk.x) * w.x + texture2D(t, p.xz * uRk.x + 0.37) * w.y + texture2D(t, p.xy * uRk.x + 0.71) * w.z; }
` + NOISE_GLSL;
export function coastRockMaterial(set, seaY, { tile = 7, guano = 1, dip = 0.08 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tRC: { value: set.map }, tRN: { value: set.normalMap }, tRA: { value: set.armMap }, uRk: { value: new THREE.Vector4(1 / tile, seaY, guano, dip) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW; varying vec3 vTN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 tw = vec4(transformed, 1.0); vec3 tn = objectNormal;
          #ifdef USE_INSTANCING
          tw = instanceMatrix * tw; tn = mat3(instanceMatrix) * tn;
          #endif
          vTW = (modelMatrix * tw).xyz; vTN = normalize(mat3(modelMatrix) * tn); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + TRI_PARS)
      .replace('#include <map_fragment>', `
        vec3 rkW = pow(abs(normalize(vTN)), vec3(4.0)); rkW /= rkW.x + rkW.y + rkW.z;
        vec4 rkC = triS(tRC, vTW, rkW), rkA = triS(tRA, vTW, rkW);
        vec3 rc = rkC.rgb; float rl = dot(rc, vec3(0.3, 0.55, 0.15));
        // the photo is orange Navajo sandstone: pull it to the buff / grey-tan of coastal sandstone and Monterey shale
        float ySea = vTW.y - uRk.y;
        float bk = vTW.y * 0.42 + dot(vTW.xz, vec2(0.6, 0.35)) * uRk.w + (rkN(vTW * 0.05) - 0.5) * 1.6;
        float sh = smoothstep(0.45, 0.75, rkN(vec3(bk, 0.5, 0.5)));                    // grey shale beds between the sandstone
        vec3 sand = mix(vec3(rl), rc, 0.28) * vec3(1.12, 1.01, 0.86), shale = vec3(rl) * vec3(0.78, 0.76, 0.74);
        vec3 col = mix(sand, shale, sh * 0.85) * (0.82 + 0.36 * rkN(vTW * vec3(0.03, 0.3, 0.03)));
        col *= 0.85 + 0.3 * rkN(vTW * 0.012 + 3.0);                                       // tone drifting over a face
        float taf = smoothstep(0.62, 0.8, rkN(vTW * 0.55)) * smoothstep(0.2, 0.7, 1.0 - abs(vTN.y));   // tafoni: honeycomb hollows, dark
        col *= 1.0 - 0.35 * taf;
        // the tide line: wet rock, a dark band of mussels and barnacles, green weed at the water
        float sw = (rkN(vec3(vTW.xz * 0.15, 0.0)) - 0.5) * 1.6;
        float wet = 1.0 - smoothstep(0.8, 4.2, ySea + sw);
        float barn = (1.0 - smoothstep(0.2, 1.4, ySea + sw * 0.6)) * smoothstep(-2.0, -0.3, ySea);
        col *= mix(1.0, 0.48, wet);
        col = mix(col, vec3(0.06, 0.055, 0.05) + 0.05 * rkN(vTW * 2.0), barn * 0.85);
        col = mix(col, vec3(0.08, 0.12, 0.05), (1.0 - smoothstep(-0.6, 0.15, ySea + sw * 0.3)) * 0.6);
        // guano whitewash on the tops of the stacks the birds use
        float gu = uRk.z * smoothstep(0.55, 0.85, vTN.y) * smoothstep(6.0, 12.0, ySea) * smoothstep(0.35, 0.6, rkN(vTW * 0.25) * 0.7 + rkN(vTW * 1.3) * 0.3);
        float gs = uRk.z * smoothstep(0.62, 0.78, rkN(vec3(vTW.x * 0.6 + vTW.z * 0.6, vTW.y * 0.06, 0.0))) * smoothstep(8.0, 16.0, ySea) * (1.0 - abs(vTN.y));   // streaks down the faces
        col = mix(col, vec3(0.86, 0.85, 0.8), max(gu, gs * 0.5) * 0.9);
        diffuseColor.rgb *= col;
        float rkWet = wet;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(rkA.g * 1.05, 0.5, 1.0), 0.16, rkWet * 0.9);')
      .replace('#include <normal_fragment_maps>', `{
        vec3 n0 = normalize(vTN), s = sign(n0);
        vec2 tx = (texture2D(tRN, vTW.zy * uRk.x).xy * 2.0 - 1.0) * 1.3, ty = (texture2D(tRN, vTW.xz * uRk.x + 0.37).xy * 2.0 - 1.0) * 1.3, tz = (texture2D(tRN, vTW.xy * uRk.x + 0.71).xy * 2.0 - 1.0) * 1.3;
        vec3 nx = vec3(n0.x, tx.y + n0.y, tx.x + n0.z), ny = vec3(ty.x + n0.x, n0.y, ty.y + n0.z), nz = vec3(tz.x + n0.x, tz.y + n0.y, n0.z);   // whiteout blend
        vec3 wn = normalize(nx * rkW.x + ny * rkW.y + nz * rkW.z);
        normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`);
  };
  m.customProgramCacheKey = () => 'coastrock-v1';
  m.name = 'coast:rock';
  return m;
}

/** A clone of a scanned prop's material with the tide line on it: wet and darker below the swash, barnacles at the water. */
export function tideLine(mat, seaY) {
  const m = mat.clone();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTideY = { value: seaY };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTdW;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 tw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          tw = instanceMatrix * tw;
          #endif
          vTdW = (modelMatrix * tw).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTdW; uniform float uTideY;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float tdY = vTdW.y - uTideY + sin(vTdW.x * 0.37 + vTdW.z * 0.21) * 0.35;
        float tdWet = 1.0 - smoothstep(0.4, 2.6, tdY);
        diffuseColor.rgb *= mix(1.0, 0.68, tdWet);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.35, 0.33, 0.3), (1.0 - smoothstep(-0.1, 0.45, tdY)) * smoothstep(-1.2, -0.3, tdY) * 0.7);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.14, tdWet * 0.9);');
  };
  m.customProgramCacheKey = () => (mat.customProgramCacheKey ? mat.customProgramCacheKey() : mat.uuid) + '-tide';
  return m;
}

// ---------------------------------------------------------------- surf: foam boiling round every rock in the sea
// list: [x, z, radius]. One instanced quad each on the water; the foam hugs the rock and washes out in pulses on the swell.
export function surfFoam(level, list, seaY) {
  if (!list.length) return null;
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const m = new THREE.MeshStandardMaterial({ color: 0xe8e9e4, roughness: 0.85, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  const U = { uT: { value: 0 } };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = U.uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFq; varying vec3 vFw; varying float vFs;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vFq = position.xz * 2.0; vec4 fw = instanceMatrix * vec4(position, 1.0); vFw = (modelMatrix * fw).xyz; vFs = length(instanceMatrix[0].xyz);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFq; varying vec3 vFw; varying float vFs; uniform float uT;' + `
        float fH(vec2 p){ return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }
        float fN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fH(i), fH(i + vec2(1, 0)), f.x), mix(fH(i + vec2(0, 1)), fH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float fr = length(vFq) * 2.2;                                                  // in rock radii (the quad is 4.4 radii across)
        float sw = sin(uT * 0.55 + vFw.x * 0.031 + vFw.z * 0.017);                      // the swell: foam surges out, drains back
        vec2 fw = vFw.xz + vec2(sin(uT * 0.3 + vFw.z * 0.2), cos(uT * 0.27 + vFw.x * 0.2)) * 0.6;
        float n1 = fN(fw * 0.35 + uT * 0.05), n2 = fN(fw * 1.4 - uT * 0.11), n3 = fN(fw * 4.2 + uT * 0.21), n4 = fN(fw * 9.0 - uT * 0.3);
        float lace = smoothstep(0.42, 0.62, n2 * 0.5 + n3 * 0.35 + n4 * 0.15);          // foam is lace and streaks, never a solid sheet
        // [polishN] a band at the rock's waterline (nothing inside it: where a footprint is rounder than its rock the old
        // solid hug read from the cliff road as a flat white disc), streaky marbled foam outside it, all of it thinner
        float hug = (1.0 - smoothstep(0.92, 1.02 + 0.14 * sw + 0.16 * n1, fr)) * smoothstep(0.5, 0.82, fr + 0.12 * n2);
        float wash = (1.0 - smoothstep(1.0, 1.6 + 0.3 * sw, fr)) * smoothstep(0.55, 0.8, n1 * 0.5 + n2 * 0.5);
        float ring = smoothstep(0.72, 0.95, sin(fr * 7.0 - uT * 1.4 + n1 * 5.0) * 0.5 + 0.5) * (1.0 - smoothstep(1.0, 1.8, fr)) * 0.35;
        float fa = clamp(hug * mix(0.2, 1.0, lace) + (wash * 0.4 + ring) * lace, 0.0, 1.0);
        fa *= 1.0 - smoothstep(1.6, 2.1, fr);
        diffuseColor.a *= fa * 0.55;`);
  };
  m.customProgramCacheKey = () => 'coastfoam-v2';
  const im = new THREE.InstancedMesh(g, m, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
  list.forEach(([x, z, r], i) => { M.compose(P.set(x, seaY + 0.06, z), Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.7), S.setScalar(r * 4.4)); im.setMatrixAt(i, M); });
  im.renderOrder = 2; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; im.name = 'coast:surf';
  level.root.add(im); level.updaters.push((dt, t) => { U.uT.value = t || 0; });
  return im;
}

// ---------------------------------------------------------------- Monterey cypress: a stout leaning trunk forking low, the crown sheared flat
// and swept inland by the wind into layered dark cushions (Cupressus macrocarpa on the headlands). lean: the inland direction.
export function cypressGeo(seed) {
  const N = new Simplex(seed * 5 + 1), r = (k) => { const x = Math.sin(seed * 37.1 + k * 7.7) * 43758.5453; return x - Math.floor(x); };
  const parts = [], wood = [], H = 7 + r(1) * 4, spread = 7 + r(2) * 5;
  const limb = (a, b, r0, r1) => {   // a tapered, slightly bent limb from a to b
    const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3((r(a.x + 3) - 0.5) * 0.8, 0.3, (r(a.z + 5) - 0.5) * 0.8));
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b), tg = new THREE.TubeGeometry(curve, 5, 1, 6, false), p = tg.attributes.position, n = tg.attributes.normal;
    for (let i = 0; i < p.count; i++) { const u = Math.floor(i / 7) / 5, c = curve.getPoint(u), rr = r0 + (r1 - r0) * u; p.setXYZ(i, c.x + n.getX(i) * rr, c.y + n.getY(i) * rr, c.z + n.getZ(i) * rr); }
    wood.push(tg);
  };
  const base = new THREE.Vector3(0, -0.4, 0), fork = new THREE.Vector3(0.6, H * 0.32, 0);
  limb(base, fork, 0.55, 0.42);
  const tips = [];
  for (let k = 0, n = 3 + Math.floor(r(3) * 2); k < n; k++) {
    const an = (k / n) * Math.PI * 1.2 - 0.9 + (r(10 + k) - 0.5) * 0.5, d = spread * (0.45 + 0.4 * r(20 + k));
    const tip = new THREE.Vector3(Math.cos(an) * d * 0.6 + d * 0.35, H * (0.62 + 0.25 * r(30 + k)), Math.sin(an) * d * 0.55);
    limb(fork, tip, 0.34, 0.14); tips.push(tip);
  }
  // the crown: flattened cushions over each limb end and a sheared top tying them together
  const ico = (() => { const g0 = new THREE.IcosahedronGeometry(1, 3); g0.deleteAttribute('normal'); g0.deleteAttribute('uv'); return mergeVertices(g0); })(), cushions = [];
  const blob = (c, sx, sy, sz) => {
    const g = ico.clone(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), wx = c.x + x * sx, wy = c.y + y * sy, wz = c.z + z * sz;
      const k = 1 + 0.28 * N.noise3(wx * 0.35, wy * 0.35, wz * 0.35) + 0.12 * N.noise3(wx * 1.1, wy * 1.1, wz * 1.1);
      p.setXYZ(i, c.x + x * sx * k, c.y + Math.min(y * sy * k, sy * 0.55), c.z + z * sz * k);   // flat-topped: the wind shears it
    }
    g.computeVertexNormals(); cushions.push(g);
  };
  for (const t of tips) blob(t.clone().add(new THREE.Vector3(0, 0.6, 0)), 2.6 + r(t.x) * 1.4, 1.4 + r(t.z) * 0.5, 2.4 + r(t.y) * 1.2);
  for (let k = 0; k < 4; k++) { const c = new THREE.Vector3(spread * (0.1 + 0.5 * r(40 + k)), H * (0.72 + 0.12 * r(50 + k)), (r(60 + k) - 0.5) * spread * 0.8); blob(c, 2.8 + r(70 + k) * 1.5, 1.3, 2.6 + r(80 + k) * 1.2); }
  const merge = (list) => { const g = mergeGeos(list); list.forEach((x) => x.dispose()); return g; };
  return { wood: merge(wood), crown: merge(cushions) };
}
function mergeGeos(list) {
  let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), idx = new Uint32Array(ni); let ov = 0, oi = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, ov * 3); nrm.set(g.attributes.normal.array, ov * 3);
    if (g.index) { for (let i = 0; i < g.index.count; i++) idx[oi + i] = g.index.array[i] + ov; oi += g.index.count; }
    else { for (let i = 0; i < g.attributes.position.count; i++) idx[oi + i] = ov + i; oi += g.attributes.position.count; }
    ov += g.attributes.position.count;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere(); return g;
}
/** Foliage material: dark cypress green, broken into sprays by a fine noise in the normal and the tone (no flat blobs). */
export function foliageMaterial(hex, { spray = 1.6, flowers = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFoW;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 tw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        tw = instanceMatrix * tw;
        #endif
        vFoW = (modelMatrix * tw).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFoW;' + NOISE_GLSL)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float fo1 = rkN(vFoW * ${spray.toFixed(2)}), fo2 = rkN(vFoW * ${(spray * 3.7).toFixed(2)}), fo3 = rkN(vFoW * 0.35);
        diffuseColor.rgb *= (0.55 + 0.7 * fo1 * fo2) * (0.85 + 0.3 * fo3);
        ${flowers ? `float flw = smoothstep(0.78, 0.86, rkN(vFoW * 4.5) * 0.7 + fo2 * 0.3) * ${flowers.toFixed(2)};
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.78, 0.12, 0.42), vec3(0.95, 0.82, 0.5), step(0.6, fo3)), flw);` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 q = vFoW * ${(spray * 2.2).toFixed(2)}; vec3 gN = vec3(rkN(q + vec3(0.5, 0, 0)) - rkN(q - vec3(0.5, 0, 0)), rkN(q + vec3(0, 0.5, 0)) - rkN(q - vec3(0, 0.5, 0)), rkN(q + vec3(0, 0, 0.5)) - rkN(q - vec3(0, 0, 0.5)));
          normal = normalize(normal + (viewMatrix * vec4(gN * 1.4, 0.0)).xyz); }`);
  };
  m.customProgramCacheKey = () => 'coastfol-' + hex + '-' + spray + '-' + flowers;
  return m;
}

// ---------------------------------------------------------------- ice plant (Carpobrotus): a low succulent mat that pours over the cliff brow
export function iceplantGeo(seed) {
  const N = new Simplex(seed * 3 + 11), g = new THREE.CircleGeometry(1, 20, 0, Math.PI * 2);
  // subdivide into a dome: rings of vertices, lumpy
  const rings = 6, seg = 22, pos = [], idx = [];
  pos.push(0, 0.22, 0);
  for (let i = 1; i <= rings; i++) {
    const rr = i / rings;
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2, e = 1 + 0.28 * N.noise2(Math.cos(a) * 1.4 + seed, Math.sin(a) * 1.4);
      const x = Math.cos(a) * rr * e, z = Math.sin(a) * rr * e, y = 0.22 * (1 - rr * rr) + 0.05 * N.noise2(x * 4, z * 4) - (i === rings ? 0.06 : 0);
      pos.push(x, y, z);
    }
  }
  for (let j = 0; j < seg; j++) idx.push(0, 1 + ((j + 1) % seg), 1 + j);
  for (let i = 1; i < rings; i++) for (let j = 0; j < seg; j++) {
    const a = 1 + (i - 1) * seg + j, b = 1 + (i - 1) * seg + ((j + 1) % seg), c = 1 + i * seg + j, d = 1 + i * seg + ((j + 1) % seg);
    idx.push(a, b, d, a, d, c);
  }
  g.dispose();
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setIndex(idx); out.computeVertexNormals(); out.computeBoundingSphere();
  return out;
}

/** Instanced mesh helper: [x, y, z, yaw, scale, sx?, sy?] rows. */
export function instanced(level, geo, mat, rows, { name, cast = true, sx = 1, sy = 1 } = {}) {
  if (!rows.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, rows.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  rows.forEach((r, i) => { M.compose(P.set(r[0], r[1], r[2]), Q.setFromAxisAngle(UP, r[3] || 0), S.set((r[4] || 1) * (r[5] ?? sx), (r[4] || 1) * (r[6] ?? sy), (r[4] || 1) * (r[5] ?? sx))); im.setMatrixAt(i, M); });
  im.castShadow = cast; im.receiveShadow = true; im.frustumCulled = false; im.name = name || 'coast:inst';
  level.root.add(im); return im;
}

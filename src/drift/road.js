// The paved road laid along a Track: surface mesh with painted markings, kerbs on the corners, barriers
// along both edges, and the exact analytic surface + barrier segments the physics drives on.
import { ENV3_OFF } from './env3.js';   // [env3]
import { ENV4_OFF } from './env4.js';   // [env4]
import * as THREE from 'three';
import { clamp } from '../core/noise.js';

export const GRIP = { road: 1.0, kerb: 0.96, dirt: 0.62, grass: 0.44, sand: 0.5, snow: 0.42, metal: 0.86, concrete: 0.92 };   // [hlpolish] the soft surfaces nearer real (grass ~0.4x tarmac): a car could climb a 25 deg grass bank at full throttle

function stdMat(tex, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ color: opts.color ?? 0xffffff, roughness: opts.roughness ?? 1, metalness: opts.metalness ?? 0, envMapIntensity: opts.env ?? 1 });
  if (tex) { m.map = tex.map || null; m.normalMap = tex.normalMap || null; if (tex.armMap) { m.roughnessMap = tex.armMap; m.metalnessMap = opts.metalMap ? tex.armMap : null; m.aoMap = tex.armMap; } if (opts.normalScale) m.normalScale.setScalar(opts.normalScale); }
  return m;
}

// [audit] galvanized steel for the W-beam: hot-dip zinc weathers to a dull mid-gray, mottled (the spangle and blotches of the
// coating), whole runs a shade darker than the next, and grimier along the foot where the road's spray lands. Not the white
// the bright sky made of the old near-mirror finish. In world space, so neighboring chunks match.
const GAL_GLSL = `
float galH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float galN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(galH(i), galH(i + vec3(1, 0, 0)), f.x), mix(galH(i + vec3(0, 1, 0)), galH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(galH(i + vec3(0, 0, 1)), galH(i + vec3(1, 0, 1)), f.x), mix(galH(i + vec3(0, 1, 1)), galH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
function galvanize(m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vGalW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vGalW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vGalW;\n' + sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GAL_GLSL)
      .replace('#include <map_fragment>', `#include <map_fragment>
  float galM = galN(vGalW * 7.0) * 0.5 + galN(vGalW * 23.0) * 0.3 + galN(vGalW * 1.6 + 5.0) * 0.2;
  float galW = smoothstep(0.4, 0.85, galN(vec3(vGalW.x * 0.3, 0.0, vGalW.z * 0.3) + 3.1));
  float galF = 0.0;
#ifdef USE_MAP
  galF = (1.0 - smoothstep(0.0, 0.08, vMapUv.y)) * (0.6 + 0.4 * galN(vGalW * vec3(3.0, 0.5, 3.0)));
#endif
  diffuseColor.rgb *= mix(0.8, 1.12, galM) * mix(1.0, 0.8, galW) * mix(1.0, 0.62, galF);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + (galM - 0.5) * 0.14 + galW * 0.07 + galF * 0.12, 0.3, 0.78);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor *= 1.0 - 0.35 * galF;');
  };
  m.customProgramCacheKey = () => 'galvanized';
  return m;
}

// sweep a 2D profile [[offset from the line (+ = away from the road), height]...] along a polyline.
// [td] colorFn(k, color) paints segment k (between points k and k+1): each segment then gets its own vertices, so
// precast barrier sections are flat-shaded and take one colour each.
// colorFn returning false leaves that segment out; shade[k] darkens profile point k; gapFn(k) = [metres trimmed off the
// start, off the end] of segment k, which opens a joint between blocks.
function sweep(line, profile, uvScale = 1, colorFn = null, shade = null, gapFn = null) {
  const n = line.length, P = profile.length, pos = [], uv = [], idx = [], col = colorFn ? [] : null, c = new THREE.Color(1, 1, 1);
  const dist = [0]; for (let i = 1; i < n; i++) dist.push(dist[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z));
  const ring = (i, sx = 0, sz = 0) => {
    const p = line[i]; let run = 0;
    for (let k = 0; k < P; k++) {
      if (k > 0) run += Math.hypot(profile[k][0] - profile[k - 1][0], profile[k][1] - profile[k - 1][1]);
      pos.push(p.x + sx + p.ox * profile[k][0], p.y + profile[k][1], p.z + sz + p.oz * profile[k][0]);
      const sh = shade ? shade[k] : 1;
      uv.push(dist[i] * uvScale, run * uvScale); if (col) col.push(c.r * sh, c.g * sh, c.b * sh);
    }
  };
  const quads = (a) => { for (let k = 0; k < P - 1; k++) { const v = a + k, b = v + 1, d = v + P, e = d + 1; idx.push(v, d, b, b, d, e); } };
  if (!colorFn) { for (let i = 0; i < n; i++) { ring(i); if (i < n - 1) quads(i * P); } }
  else for (let i = 0; i < n - 1; i++) {
    if (colorFn(i, c) === false) continue;
    const a = pos.length / 3, gp = gapFn ? gapFn(i) : null, l = (dist[i + 1] - dist[i]) || 1, tx = (line[i + 1].x - line[i].x) / l, tz = (line[i + 1].z - line[i].z) / l;
    if (gp) { ring(i, tx * gp[0], tz * gp[0]); ring(i + 1, -tx * gp[1], -tz * gp[1]); } else { ring(i); ring(i + 1); }
    quads(a);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// [td] collects oriented boxes into one vertex-coloured mesh (posts, gantries, barricades, drain covers): one draw call
const _bm = new THREE.Matrix4(), _be = new THREE.Euler(), _bv = new THREE.Vector3();
const BOX_FACES = [[0, 1, 1, 2], [0, -1, 2, 1], [1, 1, 2, 0], [1, -1, 0, 2], [2, 1, 0, 1], [2, -1, 1, 0]];     // normal axis, sign, u axis, v axis (u x v = n)
class Batch {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.idx = []; }
  // centre (x,y,z); half sizes hx (across), hy (up), hz (along); yaw = road heading; c = [r,g,b] linear; pitch about X, roll about Z
  box(x, y, z, hx, hy, hz, yaw, c, pitch = 0, roll = 0) {
    _bm.makeRotationFromEuler(_be.set(pitch, yaw, roll, 'YXZ'));
    const h = [hx, hy, hz], l = [0, 0, 0];
    for (const [na, sg, ua, va] of BOX_FACES) {
      const a = this.pos.length / 3;
      l[0] = l[1] = l[2] = 0; l[na] = sg; _bv.set(l[0], l[1], l[2]).applyMatrix4(_bm); const nx = _bv.x, ny = _bv.y, nz = _bv.z;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        l[na] = sg * h[na]; l[ua] = su * h[ua]; l[va] = sv * h[va];
        _bv.set(l[0], l[1], l[2]).applyMatrix4(_bm);
        this.pos.push(x + _bv.x, y + _bv.y, z + _bv.z); this.nrm.push(nx, ny, nz); this.col.push(c[0], c[1], c[2]);
      }
      this.idx.push(a, a + 1, a + 2, a, a + 2, a + 3);
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(this.idx);
    return g;
  }
  mesh(mat) { return new THREE.Mesh(this.geometry(), mat); }
}

// [td] START / FINISH board for the gantries (drawn once per map; null outside a browser)
function signTexture(kind, aspect = 6) {
  if (typeof document === 'undefined') return null;
  const H = 192, W = Math.round(H * aspect), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#0d0f11'; g.fillRect(0, 0, W, H);
  const q = H / 6, cols = 5;
  for (let y = 0; y < 6; y++) for (let x = 0; x < cols; x++) { g.fillStyle = (x + y) % 2 ? '#0d0f11' : (kind === 'finish' ? '#e6e4dc' : '#b8261d'); g.fillRect(x * q, y * q, q + 1, q + 1); g.fillRect(W - (x + 1) * q, y * q, q + 1, q + 1); }
  g.fillStyle = '#e6e4dc'; g.font = `900 ${Math.round(H * 0.62)}px "Orbitron", "Arial Black", "Helvetica Neue", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(kind === 'finish' ? 'FINISH' : kind === 'lap' ? 'START  /  FINISH' : 'START', W / 2, H * 0.54, W - cols * q * 2 - 40);
  g.strokeStyle = '#e6e4dc'; g.lineWidth = 5; g.strokeRect(2.5, 2.5, W - 5, H - 5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export class Road {
  // opts: { tex: { asphalt, kerb?, rail?, concrete? }, barrier: 'guardrail'|'concrete'|'metal'|'none', railOffset, shoulder: 'dirt'|..., style: 'road'|'lot', wet: 0..1, lineColor, centre: 'dash'|'double'|'none' }
  constructor(level, opts = {}) {
    this.level = level; this.track = level.track; this.terrain = level.terrain; this.opts = opts;
    const tr = this.track;
    this.n = tr.n; this.ds = tr.ds;
    this.rw = tr.ch.rw; this.bank = tr.ch.bank;
    // [td] closed circuits (track.loop): one start/finish line. The meshes cover exactly one lap from that line; the arrays
    // (and so the physics) run on through the overlap copies at both ends; game code folds distances with wrapS().
    this.loop = !!tr.loop; this.lapLength = tr.lapLength || 0;
    this.sStart = tr.s0 + (opts.startOffset ?? (this.loop ? 40 : 14));                // where the car is placed
    this.sLine = (Math.round((this.sStart + 3.2) / tr.ds)) * tr.ds;                    // the painted line, just ahead of its nose
    this.sFinish = this.loop ? this.sLine + this.lapLength : tr.s1 - (opts.finishOffset ?? 24);
    this.ia = this.loop ? Math.round(this.sLine / tr.ds) : 0; this.ib = this.loop ? this.ia + tr.lapN : tr.n - 1;   // sample range the meshes cover
    this.railOff = opts.railOffset ?? 1.0;
    // [outback] opts.railOffAt(s, track): the barrier's offset beyond the paved edge per position (Mount Koora's walled top section);
    // `ro` holds it per sample (= railOff everywhere without it). The barrier line, its collision, the verge and the curbs follow it.
    this.ro = new Float32Array(this.n).fill(this.railOff);
    if (typeof opts.railOffAt === 'function') for (let i = 0; i < this.n; i++) this.ro[i] = opts.railOffAt(i * this.ds, tr);
    this.shoulderGrip = GRIP[opts.shoulder || 'dirt'] ?? 0.7; this.shoulderKind = opts.shoulder || 'dirt';
    this.roadGrip = (GRIP[opts.surface || 'road'] ?? 1) * (1 - (opts.wet || 0) * 0.14);
    this.group = new THREE.Group();
    this.uniforms = { uWet: { value: opts.wet || 0 }, uFinish: { value: this.loop ? this.sLine : this.sFinish }, uStart: { value: this.loop ? -1e9 : this.sLine }, uLine: { value: new THREE.Color(opts.lineColor ?? 0xe8e8e2) }, uLot: { value: opts.style === 'lot' ? 1 : 0 }, uCentre: { value: opts.centre === 'none' ? 0 : opts.centre === 'double' ? 2 : 1 }, uLanes: { value: opts.lanes || 0 }, uEdge: { value: opts.edgeLine === false ? 0 : 1 }, uNoC: { value: new THREE.Vector2(1e9, 1e9) },   // [city] lanes per direction (white dashed dividers), edge line on/off
      // [render] wet-road planar reflection, filled in by reflect.js (uPlanarOn 0 = plain environment reflections)
      tPlanar: { value: null }, uPlanarMat: { value: new THREE.Matrix4() }, uPlanarOn: { value: 0 },
      uWear: { value: 0 }, uRoadTone: { value: 1 }, uDetail: { value: opts.detail ?? (opts.style === 'lot' || opts.style === 'pad' ? 0.5 : opts.barrier === 'circuit' ? 3 : opts.barrier === 'metal' ? 0.5 : 2) }, uDustC: { value: new THREE.Color().fromArray(opts.dust || [0.34, 0.32, 0.29]) },   // [env2] opts.detail 2 = the wear without the island's volcanic ash darkening with altitude; opts.dust = the edge dust colour (linear)   // [gapB] opts.detail: anti-tiled asphalt + macro wear (cracks, wheel paths, resurfaced runs, dust / ash)
      uSnowCov: { value: [new THREE.Vector2(-1e9, -1e9), new THREE.Vector2(-1e9, -1e9), new THREE.Vector2(-1e9, -1e9), new THREE.Vector2(-1e9, -1e9)] }, uSnow: { value: new THREE.Vector4(0, 0, 0, 0) }, uSnowW: { value: new THREE.Vector4(1, 0, 0, 0) },   // [atmo] snow on the tarmac: edge banks, dusting, blowing powder | wind x, z (m/s), speed, metres travelled along it
      uGloss: { value: 0 }, uLap: { value: this.loop ? Math.max(1, Math.round(this.lapLength / 12)) * 12 : 0 } };   // [rp] uLap > 0: closed circuit (the lap in the surface's own `rs` units, see kq in buildSurface): the finish band wraps across the mesh seam   // [rp] 0..1 polish of the dry surface (looks.js roadGloss): worn tarmac sheen toward a low sun, the ring's metal deck
    Object.assign(this.uniforms, { tWetField: { value: null }, uWetField: { value: new THREE.Vector4(0, 0, 1, 0) }, uWetFieldP: { value: new THREE.Vector4(0, 0, 0, 0) }, uPudRain: { value: 0 } });   // [water] uWetFieldP.w = time, uPudRain: rain rings on the puddles   // [pud] water field round the car (fx/puddles.js): centre x z, size, on | texel, ripple gain, track gain
    // [td] a cambered section pivots about its LOW edge (the ground under the road is flat, so the deck is lifted and the
    // high side stands on an embankment): lift = centre-line height above the track line
    this.lift = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) this.lift[i] = this.rw[i] * Math.abs(Math.tan(this.bank[i]));
    this.findCorners(); this.planKerbs();
    this.holes = tr.holes || null;   // [isl4] breaks in the road (island_jump.js): no tarmac between s0 and s1, the ground there is whatever is under it
    this.lip = opts.lip || null;   // [isl4] { h, w, at }: a low rounded lip along the paved edges (the shoulder, not the kerbs)
    this.buildSurface(); this.buildVerge(); this.buildKerbs(); this.buildBarriers(); this.buildFurniture(); this.buildLip();
    level.root.add(this.group);
  }

  // edge point at sample i, lateral t (+ right), height offset
  pt(i, t, up = 0, out = {}) {
    const tr = this.track, h = tr.head[i], rx = -Math.cos(h), rz = Math.sin(h);
    out.x = tr.px[i] + rx * t; out.z = tr.pz[i] + rz * t; out.y = tr.py[i] + this.lift[i] - t * Math.tan(this.bank[i]) + up; out.ox = rx; out.oz = rz;
    return out;
  }

  buildSurface() {
    const tr = this.track, n = this.n, cols = [-1.04, -1, -0.5, 0, 0.5, 1, 1.04], C = cols.length;
    // [td] rows ia..ib (the whole path, or one lap from the start/finish line: the join sits under the chequered band, and
    // the painted distance is scaled a hair so the centre-line dashes (12 m) meet themselves after a lap)
    const ia = this.ia, ib = this.ib, M = ib - ia + 1, kq = this.loop ? Math.max(1, Math.round(this.lapLength / 12)) * 12 / this.lapLength : 1;
    const pos = new Float32Array(M * C * 3), uv = new Float32Array(M * C * 2), road = new Float32Array(M * C * 3), nrm = new Float32Array(M * C * 3), idx = [];
    const p = {};
    for (let i = ia; i <= ib; i++) {
      const r = i - ia, rw = Math.max(this.rw[i], 0.01), s = ia * tr.ds + r * tr.ds * kq;
      for (let c = 0; c < C; c++) {
        const skirt = c === 0 || c === C - 1, t = cols[c] * rw;
        this.pt(i, t, skirt ? -0.45 : 0.0, p);
        const o = (r * C + c) * 3;
        pos[o] = p.x; pos[o + 1] = p.y; pos[o + 2] = p.z;
        nrm[o] = Math.sin(this.bank[i]) * p.ox; nrm[o + 1] = Math.cos(this.bank[i]); nrm[o + 2] = Math.sin(this.bank[i]) * p.oz;
        uv[(r * C + c) * 2] = t / 4; uv[(r * C + c) * 2 + 1] = s / 4;
        road[o] = t; road[o + 1] = s; road[o + 2] = rw;
      }
      if (i < ib && this.rw[i] > 0.1 && this.rw[i + 1] > 0.1 && !this.holeAt(i, true)) for (let c = 0; c < C - 1; c++) { if (this.holeCols && this.holeCols(i, (cols[c] + cols[c + 1]) / 2 * rw)) continue; const a = r * C + c, b = a + 1, d = a + C, e = d + 1; idx.push(a, b, d, d, b, e); }   // [ring2] cut: 'cols' holes take out only the strips across them   // [isl4] no tarmac over a break in the road (holeAt)
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aRoad', new THREE.BufferAttribute(road, 3));
    g.setIndex(idx); g.computeBoundingSphere();
    const tex = this.opts.tex && this.opts.tex.asphalt;
    const m = stdMat(tex, { color: tex ? 0xffffff : 0x26272a, roughness: tex ? 1 : 0.9, env: 0.9, normalScale: 1.2 });
    for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap', 'metalnessMap']) if (m[k] && m[k].anisotropy < 16) { m[k].anisotropy = 16; if (m[k].image) m[k].needsUpdate = true; }   // [atmo] the asphalt at grazing angles stays crisp (clamped to the GPU's max)
    const U = this.uniforms;
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(m, sh, r);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aRoad; varying vec3 vRoad;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
        varying vec3 vRoad; uniform float uWet, uFinish, uStart, uLot, uCentre, uLanes, uEdge; uniform vec3 uLine; uniform vec2 uNoC;
        uniform sampler2D tPlanar; uniform mat4 uPlanarMat; uniform float uPlanarOn; uniform float uGloss; uniform float uLap; uniform vec4 uSnow, uSnowW; uniform float uWear, uRoadTone, uDetail; uniform vec3 uDustC; uniform vec2 uSnowCov[4];
        // [render] mirror of the scene in the wet surface: rippled by the asphalt normal map, blurred (mips) and stretched
        // toward the viewer by roughness, the way lights smear on damp tarmac
        vec3 roadPlanar(vec3 ibl, float rough, vec2 ripple, vec3 wp) {
          if (uPlanarOn < 0.5) return ibl;
          vec4 pc = uPlanarMat * vec4(wp, 1.0);
          vec2 uv = pc.xy / pc.w + ripple * (0.02 + 0.05 * rough);
          float lod = rough * 6.5, stretch = 0.012 + 0.22 * rough;
          vec3 acc = vec3(0.0); float ws = 0.0;
          for (int i = 0; i < 6; i++) { float t = (float(i) + 0.5) / 6.0; float w = 1.0 - 0.75 * t; acc += textureLod(tPlanar, uv - vec2(0.0, t * t * stretch), lod + t * 1.5).rgb * w; ws += w; }
          return acc / ws;
        }
        float rhash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
        float rnoise(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(mix(rhash(i), rhash(i+vec2(1,0)), f.x), mix(rhash(i+vec2(0,1)), rhash(i+vec2(1,1)), f.x), f.y); }
        float lineAA(float d, float w){ float a = fwidth(d) * 1.2; return 1.0 - smoothstep(w - a, w + a, abs(d)); }
        // [gapB] anti-tiling: a second read of the same texture, rotated 37 deg, scaled 0.77 and shifted, blended in by a
        // ~10 m noise with a narrow transition (little blur), so the 4 m tile's cracks and stones never line up in rows
        const mat2 ATR = mat2(0.8, 0.6, -0.6, 0.8);
        float atW(vec2 uv) { return uDetail > 0.0 ? smoothstep(0.42, 0.58, rnoise(uv * 0.41 + 3.1) * 0.7 + rnoise(uv * 1.7 + 8.3) * 0.3) : 0.0; }
        vec2 atUV(vec2 uv) { return ATR * uv * 0.77 + vec2(0.37, 0.71); }
        vec4 atTex(sampler2D tx, vec2 uv) { float w = atW(uv); vec4 a = texture2D(tx, uv); if (uDetail <= 0.0) return a; return mix(a, texture2D(tx, atUV(uv)), w); }
        vec4 atNrm(sampler2D tx, vec2 uv) { float w = atW(uv); vec4 a = texture2D(tx, uv); if (uDetail <= 0.0) return a; vec3 b = texture2D(tx, atUV(uv)).xyz * 2.0 - 1.0; b.xy = transpose(ATR) * b.xy; return vec4(mix(a.xyz, b * 0.5 + 0.5, w), 1.0); }
        // cellular cracks: distance to the nearest Voronoi edge (cells ~c m)
        float vEdge(vec2 p) { vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = vec2(rhash(i + g), rhash(i + g + 7.3)); float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
          return d2 - d1; }`)
        .replace('#include <map_fragment>', /* glsl */`
        #ifdef USE_MAP
        diffuseColor *= atTex(map, vMapUv);
        #endif
        float dWheel = 0.0;
        float rt = vRoad.x, rs = vRoad.y, rw = vRoad.z;
        diffuseColor.rgb *= uRoadTone;                                                    // [atmo] per-map tarmac albedo (env.roadTone)
        float big = rnoise(vec2(rt, rs) * 0.11), fine = rnoise(vec2(rt * 3.0, rs * 0.7));
        // tarmac variation: patches, a rubbered-in line, tar seams
        diffuseColor.rgb *= 0.86 + 0.24 * big;
        diffuseColor.rgb *= 1.0 - 0.16 * exp(-pow(rt / max(rw * 0.55, 0.5), 2.0)) * (1.0 - uLot);
        // [atmo] weathered tarmac (env.roadWear): sun-bleached grey binder worn off the coarse aggregate, darker rectangular
        // repair patches with crisp edges, oil and rubber stains down the middle of each lane, a coarse grain of light stones
        if (uWear > 0.0 && uLot < 0.5) {
          vec2 wq = vec2(rt, rs);
          float bleach = smoothstep(0.3, 0.8, rnoise(wq * 0.05 + 11.0) * 0.6 + rnoise(wq * 0.31) * 0.4);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * 1.18, bleach * 0.55 * uWear);
          float grain = rhash(floor(wq * 55.0)), grain2 = rhash(floor(wq * 23.0) + 3.7);
          diffuseColor.rgb *= 1.0 + ((grain - 0.5) * 0.22 + step(0.93, grain2) * 0.28) * uWear * (1.0 - smoothstep(0.0, 1.0, fwidth(rs) * 30.0));
          vec2 pg = vec2((rt + rw) / 2.9, rs / 11.0), pcl = floor(pg), pf = fract(pg); float ph = rhash(pcl + 17.3);
          vec2 pw = vec2(0.12 + 0.25 * rhash(pcl + 4.1), 0.08 + 0.3 * rhash(pcl + 8.9)), ed = min(pf - pw, 1.0 - pw - pf);
          float aw = fwidth(pg.y) * 1.5 + 0.004; ed += (rnoise(wq * 5.0) - 0.5) * vec2(0.012, 0.004);
          float pat = step(0.78, ph) * smoothstep(-aw, aw, min(ed.x, ed.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.8, 0.815), pat * uWear * step(uDetail, 2.5));
          float laneC = abs(abs(rt) - rw * 0.5);
          float stain = smoothstep(0.55, 0.85, rnoise(vec2(rt * 1.6, rs * 0.35)) * 0.7 + rnoise(wq * 2.2) * 0.3) * (1.0 - smoothstep(0.3, 0.9, laneC));
          diffuseColor.rgb *= 1.0 - stain * 0.32 * uWear;
        }
        // [isl4] crack sealant, not a ruled line across the road: each one wanders (up to ~0.8 m along the road), runs only
        // part of the way across and fades in and out, a thin tar line darker on the fresh stretches
        float sk = floor(rs / 37.0), wob = (rnoise(vec2(rt * 0.35, sk * 7.1)) - 0.5) * 1.5 + (rnoise(vec2(rt * 2.3, sk + 0.5)) - 0.5) * 0.22;
        float seamD = (fract(rs / 37.0) - 0.5) * 37.0 - wob;
        float seam = lineAA(seamD, 0.012 + 0.012 * rnoise(vec2(rt * 1.7, sk))) * smoothstep(0.38, 0.6, rnoise(vec2(rt * 0.21 + sk * 3.3, sk))) * step(0.55, rnoise(vec2(sk, 3.0)));
        diffuseColor.rgb *= 1.0 - seam * 0.32;
        // [gapB] macro wear (opts.detail): long resurfaced runs (one lane or both, fresher and darker, crisp transverse joints),
        // a 60 m tonal drift, polished wheel paths with rubber laid down in them, a longitudinal crack wandering along the
        // centre joint and the edges, alligator cracking in patches of the wheel paths, and grey dust / volcanic ash blown onto
        // the edges and in drifts across (darker and more of it the higher the road climbs)
        if (uDetail > 0.75 && uLot < 0.5) {   // [ground6] 0.5: anti-tiling only (pads, metal decks); 3: a race circuit (no cracks or lane resurfacing, a rubbered racing line)
          float fd = 1.0 - smoothstep(0.0, 1.0, fwidth(rs) * 6.0);                         // fine detail fades out where it would alias
          diffuseColor.rgb *= 0.84 + 0.3 * rnoise(vec2(rt * 0.02, rs * 0.016) + 4.0);
          float seg = floor(rs / 70.0 + rnoise(vec2(rs * 0.01, 2.0)) * 0.6), segH = rhash(vec2(seg, 5.1));
          float lane1 = step(0.5, rhash(vec2(seg, 9.7))), resurf = step(0.62, segH) * step(uDetail, 2.5) * mix(1.0, step(0.0, rt * (lane1 * 2.0 - 1.0)), step(0.8, segH));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.8 * vec3(0.98, 0.98, 1.0), resurf);
          float lc = abs(abs(rt) - rw * 0.5), wp = exp(-pow((lc - 0.85) / 0.38, 2.0));     // the two wheel paths of each lane
          dWheel = wp * (0.6 + 0.4 * rnoise(vec2(rt * 2.0, rs * 0.05)));
          if (uDetail > 1.5) dWheel *= 0.45 * smoothstep(0.3, 0.7, rnoise(vec2(rt * 0.7, rs * 0.035) + 6.3));   // [env2] detail 2: patchy, faint polish (four even bright bands down the lanes read as CG)
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 1.1, 1.08), dWheel * 0.35 * (1.0 - resurf));   // polished aggregate
          float rub = smoothstep(0.55, 0.85, rnoise(vec2(rt * 0.8, rs * 0.04) + 1.7)) * wp;                            // rubber laid down in the paths
          diffuseColor.rgb *= 1.0 - rub * 0.38;
          if (uDetail > 2.5) {   // [ground6] the racing line: a broad soft band of laid rubber that wanders from edge to edge, streaked along the lap, and the paver's lane joints
            float lineC = (rnoise(vec2(rs * 0.006, 21.0)) - 0.5) * rw * 1.5, lineD = (rt - lineC) / (rw * 0.42);
            float str = 0.55 + 0.45 * rnoise(vec2(rt * 2.6, rs * 0.02)) + 0.18 * (rnoise(vec2(rt * 9.0, rs * 0.05)) - 0.5);
            diffuseColor.rgb *= 1.0 - 0.34 * exp(-lineD * lineD) * str;
            diffuseColor.rgb *= 1.0 - 0.3 * lineAA(fract(rt / 4.1 + 0.31) - 0.5, 0.0035) * smoothstep(0.35, 0.6, rnoise(vec2(rs * 0.05, floor(rt / 4.1 + 0.31)))) * fd;
          }
          vec2 cq = vec2(rt, rs);
          float cw = (rnoise(vec2(rs * 0.09, 1.0)) - 0.5) * 0.5 + (rnoise(vec2(rs * 0.9, 3.0)) - 0.5) * 0.06;
          float lcrack = lineAA(rt - 0.34 - cw * 0.6, 0.012) * smoothstep(0.4, 0.6, rnoise(vec2(rs * 0.03, 7.0)));
          float ecrack = lineAA(abs(rt) - (rw - 0.55) - cw, 0.014) * smoothstep(0.35, 0.6, rnoise(vec2(rs * 0.025 + sign(rt) * 9.0, 2.0)));
          float alli = smoothstep(0.62, 0.8, rnoise(cq * vec2(0.5, 0.08) + 13.0)) * wp * (1.0 - resurf);
          float cell = 1.0 - smoothstep(0.0, 0.035 + fwidth(cq.y) * 0.6, vEdge(cq * vec2(3.2, 2.6)));
          float cr = step(uDetail, 2.5) * max(max(lcrack, ecrack) * (1.0 - resurf * 0.8), cell * alli) * fd;
          diffuseColor.rgb *= 1.0 - cr * 0.55;
          dWheel = max(dWheel - cr, 0.0);
          float hgt = uDetail > 1.5 ? 0.0 : smoothstep(12.0, 45.0, vAtW.y), ed = rw - abs(rt);
          float drift = smoothstep(0.5, 0.85, rnoise(vAtW.xz * 0.12 + 2.0) * 0.6 + rnoise(vAtW.xz * 0.6) * 0.4);
          float dust = clamp((1.0 - smoothstep(0.05, 0.6 + 0.7 * rnoise(vec2(rs * 0.07, sign(rt))), ed)) * 0.8 + drift * (0.12 + 0.4 * hgt) * (1.0 - wp * 0.85), 0.0, 1.0);
          vec3 dustC = mix(uDustC, vec3(0.1, 0.095, 0.09), hgt) * (0.85 + 0.3 * rnoise(vAtW.xz * 3.1));
          diffuseColor.rgb = mix(diffuseColor.rgb, dustC, dust * (0.5 + 0.3 * hgt));
          dWheel *= 1.0 - dust;
        }
        // paint
        float wear = smoothstep(0.18, 0.62, fine * 0.6 + big * 0.5);
        float paint = 0.0; vec3 pc = uLine;
        if (uLot < 0.5) {
          paint = lineAA(abs(rt) - (rw - 0.32), 0.065) * uEdge;
          float dash = step(fract(rs / 12.0), 0.34);
          float cOn = 1.0 - step(uNoC.x, rs) * step(rs, uNoC.y);   // [damfix] no centre line over a stretch (uNoC: s from, to; Sakura's turnaround)
          if (uCentre > 1.5) { paint = max(paint, lineAA(abs(rt) - 0.14, 0.055) * cOn); }
          else if (uCentre > 0.5) paint = max(paint, lineAA(rt, 0.06) * dash * cOn);
          if (uLanes > 1.5) {   // [city] white lane dividers: 3 m stripes every 12 m between the lanes of each direction
            float lw = rw / uLanes, ar = abs(rt), lane = lineAA(ar - lw * clamp(floor(ar / lw + 0.5), 1.0, uLanes - 1.0), 0.06) * step(fract(rs / 12.0 + 0.37), 0.25);
            pc = mix(pc, vec3(0.86, 0.86, 0.84), step(paint, lane)); paint = max(paint, lane);
          }
        } else {
          // apron: slab joints, bay grid and a painted perimeter
          float jx = lineAA(fract(rt / 7.5) - 0.5, 0.004), js = lineAA(fract(rs / 7.5) - 0.5, 0.004);
          diffuseColor.rgb *= 1.0 - max(jx, js) * 0.5;
          paint = lineAA(abs(rt) - (rw - 1.2), 0.08);
          float bay = lineAA(fract(rs / 2.7) - 0.5, 0.02) * step(rw - 9.0, abs(rt)) * step(abs(rt), rw - 3.0);
          paint = max(paint, bay * 0.8);
          float ring = length(vec2(rt, mod(rs, 90.0) - 45.0));
          paint = max(paint, lineAA(ring - 14.0, 0.07) * 0.9);
          pc = mix(uLine, vec3(0.95, 0.72, 0.1), step(0.5, lineAA(ring - 14.0, 0.07)));
        }
        // start box and chequered finish
        float fs = rs - uFinish; if (uLap > 0.0) fs -= uLap * floor(fs / uLap + 0.5);   // [rp] on a loop the band covers both ends of the lap mesh, hiding the tarmac seam
        float fin = step(abs(fs), 1.2) * step(abs(rt), rw - 0.4);
        float chk = step(0.5, fract(rt / 1.2)) == step(0.5, fract(fs / 1.2 + 0.5)) ? 1.0 : 0.0;
        paint = max(paint, lineAA(rs - uStart, 0.12) * step(abs(rt), rw - 0.4));
        diffuseColor.rgb = mix(diffuseColor.rgb, pc * (0.62 + 0.3 * big), paint * (0.45 + 0.5 * wear));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(chk) * 0.85 + 0.04, fin * 0.92);
        // [atmo] snow on the tarmac (snow maps): ploughed banks of packed, grit-grey snow along both edges with wet slush and
        // melt water just inside them, a dusting of fresh snow everywhere but the wheel tracks, and powder blowing across
        // in wind-driven snakes. rSnow / rSlush feed the roughness and normal below.
        float rSnow = 0.0, rSlush = 0.0;
        if (uSnow.x + uSnow.y + uSnow.z > 0.0 && uLot < 0.5) {
          vec2 swp = vAtW.xz; float ed = rw - abs(rt);
          float cov = 1.0;                                                                  // no snow under cover: it thins out over the first metres inside a tunnel
          for (int k = 0; k < 4; k++) cov *= 1.0 - smoothstep(uSnowCov[k].x - 2.0, uSnowCov[k].x + 14.0, rs) * (1.0 - smoothstep(uSnowCov[k].y - 14.0, uSnowCov[k].y + 2.0, rs));
          float n2 = rnoise(swp * 3.1), n3 = rnoise(vec2(rs * 0.09, rt * 0.4 + 7.0)), n4 = rnoise(swp * 0.45 + 3.7);
          float bw = (0.22 + 0.95 * n3 * n3) * uSnow.x;                                   // bank width, ragged along the road
          float bank = (1.0 - smoothstep(bw - 0.12, bw + 0.04, ed + (n2 - 0.5) * 0.22)) * step(0.01, uSnow.x);
          float slush = (1.0 - smoothstep(bw, bw + 0.35 + 0.5 * n4, ed + (n2 - 0.5) * 0.3)) * (1.0 - bank) * step(0.01, uSnow.x);
          float lane = rw * 0.5, tw = 0.82;                                                 // wheel tracks: two per lane, kept clear by traffic
          float trk = max(max(exp(-pow(abs(rt) - (lane - tw), 2.0) * 9.0), exp(-pow(abs(rt) - (lane + tw), 2.0) * 9.0)), 0.0);
          float dust = smoothstep(0.4, 0.85, n4 * 0.55 + rnoise(swp * 1.7) * 0.3 + rnoise(swp * 6.3) * 0.15 + uSnow.y * 0.4 - 0.2) * uSnow.y * (1.0 - trk * 0.92);
          // [gp] wind-blown powder: thin wisps that snake and break up (domain-warped, ridged, width varying), carried
          // downwind with the snowfall's wind, mostly inside passing gusts, thicker in the lee of the banks, faded with distance
          vec2 wd = normalize(uSnowW.xy + 1e-4), wn = vec2(-wd.y, wd.x); float adv = uSnowW.w * 0.4;   // [snow2] half the drift speed (it raced across in gusts)
          vec2 wq = vec2(dot(swp, wd) - adv, dot(swp, wn));
          vec2 wp2 = wq + vec2((rnoise(wq * vec2(0.07, 0.21) + 5.2) - 0.5) * 3.0, (rnoise(wq * vec2(0.07, 0.21)) - 0.5) * 2.6);
          wp2.y += (rnoise(wp2 * vec2(0.31, 0.8) + 9.1) - 0.5) * 0.7;
          float rdg = 1.0 - abs(rnoise(vec2(wp2.x * 0.17, wp2.y * 1.25)) * 2.0 - 1.0);
          float wisp = pow(rdg, mix(3.0, 9.0, rnoise(wp2 * 0.06 + 2.3)));                                     // ribbon width varies along and between ribbons
          float brkW = smoothstep(0.32, 0.78, rnoise(vec2(wp2.x * 0.45, wp2.y * 1.1) + 7.7)) * (0.45 + 0.55 * rnoise(vec2(wp2.x * 3.0, wp2.y * 7.0)));   // they tear apart, feathered
          wisp = wisp * brkW + smoothstep(0.58, 0.9, rnoise(wp2 * vec2(0.1, 0.45) + 3.3)) * 0.28 * rnoise(swp * 2.1);   // a thin veil of powder between them
          brkW = 1.0;
          float gst = smoothstep(0.42, 0.78, rnoise(vec2((wq.x + adv * 0.4) * 0.03, wq.y * 0.05 + 1.3)) * 0.75 + rnoise(vec2(adv * 0.013, 4.1)) * 0.4);
          float lee = 1.0 - smoothstep(0.25, 2.4, ed - bw * step(0.01, uSnow.x));
          float fadeD = 1.0 - smoothstep(22.0, 75.0, length(vAtW - cameraPosition));
          float snake = clamp(wisp * brkW * gst * (1.0 + 0.8 * lee) * fadeD, 0.0, 1.0) * uSnow.z * 0.6;   // [snow2] 60% as opaque
          bank *= cov; slush *= cov; dust *= cov; snake *= cov;
          vec3 packed = vec3(0.6, 0.63, 0.67) * (0.82 + 0.3 * n2) * mix(vec3(1.0), vec3(0.82, 0.8, 0.76), smoothstep(0.5, 0.9, rnoise(swp * 7.0)) * 0.6);   // grit and road spray
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.64, 0.68), slush * 0.85);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.77, 0.81), clamp(dust, 0.0, 1.0) * 0.75);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.87, 0.91), snake * 0.55);
          diffuseColor.rgb = mix(diffuseColor.rgb, packed, bank);
          rSnow = max(max(bank, dust * 0.8), snake * 0.45); rSlush = slush;
        }
        // standing water collects in the low patches; the rest of the surface is damp (darker, glossier)
        float pud = big * 0.75 + rnoise(vec2(rt, rs) * 0.035) * 0.6 + (rnoise(vec2(rt, rs) * 0.9) - 0.5) * 0.08;
        float pudLo = 0.93 - 0.24 * uWet; float wetM = step(0.01, uWet) * smoothstep(pudLo, pudLo + 0.1, pud + (fine - 0.5) * 0.05);
        // [water] the damp rim round a puddle (the water's edge is never a hard line on dry tarmac): darker and a little glossier
        float pudRim = step(0.01, uWet) * smoothstep(pudLo - 0.075, pudLo + 0.03, pud + (fine - 0.5) * 0.05 + (rnoise(vec2(rt, rs) * 7.0) - 0.5) * 0.02) * (1.0 - wetM);
        float pudDep = 0.0;${ENV4_OFF ? '' : `
        // [env4] real puddles, not flat paint: a ragged shore (three octaves of noise on the water line, the finest faded with
        // distance), the aggregate's tops breaking the surface in the shallows, a damp darker margin up to ~1 m wide and broken,
        // and the water darker over its deep middle (more of it absorbs; the shallows show the wet stones). Drawn only: the
        // grip mask (fx/puddles.js puddleAt) is the unchanged smooth one
        if (uWet > 0.01) {
          vec2 pw = vAtW.xz; float pcR = length(vAtW - cameraPosition), pfar = smoothstep(20.0, 55.0, pcR);
          float eN = (rnoise(pw * 1.6 + 3.1) - 0.5) * 0.09 + (rnoise(pw * 4.7 + 7.7) - 0.5) * 0.045 + (rnoise(pw * 13.0 + 1.3) - 0.5) * 0.024 * (1.0 - pfar);
          float pq = pud + (fine - 0.5) * 0.05 + eN;
          pudDep = clamp((pq - pudLo) / 0.24, 0.0, 1.0);
          float agg = mix(rnoise(pw * 29.0 + 5.3) * 0.7 + rnoise(pw * 71.0) * 0.3, 0.45, pfar);
          wetM = smoothstep(pudLo, pudLo + 0.045, pq) * (1.0 - smoothstep(0.5, 0.72, agg - pudDep * 8.0 + 0.12));
          pudRim = smoothstep(pudLo - 0.17, pudLo + 0.01, pq + (rnoise(pw * 2.3 + 9.1) - 0.5) * 0.07 + (rnoise(pw * 9.0) - 0.5) * 0.03) * (1.0 - wetM);
          diffuseColor.rgb *= mix(1.0, 0.55, smoothstep(0.1, 0.85, pudDep) * wetM);
        }`}
        diffuseColor.rgb *= 1.0 - 0.8 * max(max(uWet * 0.88, wetM), pudRim * ${ENV4_OFF ? '0.42' : '0.95'});`)   // [rp] wet tarmac is near black: under floodlights it must read as black with highlights, not chalk
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (ENV3_OFF ? 'float ENV3_PUD = 0.045;' : 'float ENV3_PUD = mix(0.035, 0.17, smoothstep(0.45, 0.85, rnoise(vAtW.xz * 0.9 + 4.7) * 0.6 + rnoise(vAtW.xz * 4.3) * 0.4)) * mix(1.0, 1.8, 1.0 - smoothstep(0.0, 0.5, wetM));') + '   /* [env3] a film of dust and oil on standing water: the mirror is mottled, sharp in places and hazed in others, and softer at the shallow edge (a uniform 0.045 mirror of the sunset sky read as flat orange paint) */\nroughnessFactor = mix(mix(mix(roughnessFactor * mix(1.0, 0.82, paint), 0.16 + 0.22 * roughnessFactor, uWet * 0.9), 0.3 + 0.2 * roughnessFactor, pudRim * 0.55), ENV3_PUD, wetM);\nroughnessFactor *= 1.0 - 0.62 * uGloss;\nroughnessFactor *= 1.0 - dWheel * 0.22;\nroughnessFactor = mix(mix(roughnessFactor, 0.2, rSlush * 0.8), 0.82, rSnow);' + (ENV4_OFF ? '' : '\nroughnessFactor = mix(roughnessFactor, mix(0.022, 0.075, smoothstep(0.35, 0.75, rnoise(vAtW.xz * 0.6 + 4.7))), wetM * smoothstep(0.12, 0.55, pudDep));   /* [env4] where the water stands deep it is a true mirror (the skyline, lamps and clouds sharp in it); the dust haze stays on the shallow margin */'))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, max(smoothstep(0.0, 0.6, wetM), max(rSnow * 0.7, rSlush * 0.5))));')   // [water3] a puddle is a flat mirror: the asphalt normal map (two reads crossed at 37 deg, anti-tiling) showed through it as a crosshatch
        // [pud] the water field (fx/puddles.js): ripples and rings bend the puddles' mirror; a wet tire's track on the damp
        // tarmac after a puddle is darker and glossier (a film of water) and breaks up as it dries, the high stones first
        .replace('#include <common>', `#include <common>
        uniform sampler2D tWetField; uniform vec4 uWetField, uWetFieldP; uniform float uPudRain;
        // [water] rain on a puddle: every drop rings the surface (two layers of ~0.3 m cells, each with its own drop, ~0.8 s apart)
        // [water3] wind on a puddle: seven short wavelets (6-40 cm) at irrational angles and speeds (deep-water dispersion), their
        // amplitude carried by slow drifting gust patches, so the surface shimmers in places and lies glassy in others
        float pwH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float pwN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(pwH(i), pwH(i + vec2(1, 0)), f.x), mix(pwH(i + vec2(0, 1)), pwH(i + vec2(1, 1)), f.x), f.y); }   // (rnoise is declared after this block)
        vec2 pudWindN(vec2 p, float t) {
          vec2 g = vec2(0.0); float gust = smoothstep(0.25, 0.85, pwN(p * 0.21 + vec2(t * 0.35, t * 0.11)) * 0.7 + pwN(p * 0.9 - t * 0.6) * 0.3);
          for (int i = 0; i < 7; i++) {
            float fi = float(i), a = 0.35 + fi * 2.399 + 0.25 * sin(fi * 1.7), lam = 0.06 + 0.34 * fract(fi * 0.618 + 0.13);
            vec2 d = vec2(cos(a), sin(a)); float k = 6.2832 / lam, w = sqrt(9.81 * k + 0.074 * k * k * k / 1000.0);
            float amp = lam * 0.0045 * (0.6 + 0.4 * sin(fi * 3.1));   // slopes of a few percent: a light breeze
            g += d * k * amp * cos(dot(d, p) * k - w * t + fi * 1.3);
          }
          return g * (0.15 + 0.85 * gust);
        }
        vec2 pudRainN(vec2 p, float t) {
          vec2 acc = vec2(0.0);
          for (int l = 0; l < 2; l++) {
            vec2 q = p * 3.4 + float(l) * vec2(0.37, 0.71), i = floor(q), f = fract(q) - 0.5;
            vec3 h3 = fract(vec3(i.xyx + float(l) * 7.31) * vec3(0.1031, 0.1030, 0.0973)); h3 += dot(h3, h3.yzx + 33.33); h3 = fract((h3.xxy + h3.yzz) * h3.zyx);
            float ph = fract(t * 1.25 + h3.x); vec2 d = f - (h3.yz - 0.5) * 0.5; float r = length(d), x = (r - ph * 0.42) * 30.0;
            acc += d / max(r, 1e-3) * sin(x * 3.1416) * exp(-x * x * 0.5) * (1.0 - ph) * (1.0 - ph);
          }
          return acc;
        }`)
        .replace('#include <color_fragment>', /* glsl */`float wfTrail = 0.0, wfClear = 0.0; vec3 wfN = vec3(0.0);
        if (uWetField.w > 0.5) {
          vec2 wfUv = (vAtW.xz - uWetField.xy) / uWetField.z + 0.5;
          float wfE = min(min(wfUv.x, wfUv.y), min(1.0 - wfUv.x, 1.0 - wfUv.y));
          if (wfE > 0.0) {
            float wfF = smoothstep(0.0, 0.13, wfE); vec4 wf = texture2D(tWetField, wfUv);   // [water2] tracks fade over the window's last ~8 m, never pop
            float wfDry = rnoise(vAtW.xz * 4.1) * 0.65 + rnoise(vAtW.xz * 13.0) * 0.35;
            wfTrail = smoothstep(wfDry * 0.25, wfDry * 0.25 + 0.12, wf.b) * (0.75 + 0.25 * rnoise(vAtW.xz * 31.0)) * wfF * (1.0 - wetM) * uWetFieldP.z;   // [water] (0.45 / 0.2: the break-up ate most of a print)
            wfClear = smoothstep(0.04, 0.22, -wf.r) * wetM * wfF * uWetFieldP.z;   // [water] the trough a tire cuts: the tarmac shows through until the water runs back
            if (wetM > 0.01) { float e = uWetFieldP.x;
              e *= 1.5;   // [water3] over 1.5 texels, axes and diagonals together: no grid-aligned (crosshatch) facets
              float d1 = texture2D(tWetField, wfUv + vec2(e, e)).r - texture2D(tWetField, wfUv - vec2(e, e)).r;
              float d2 = texture2D(tWetField, wfUv + vec2(e, -e)).r - texture2D(tWetField, wfUv - vec2(e, -e)).r;
              float gx = (texture2D(tWetField, wfUv + vec2(e, 0.0)).r - texture2D(tWetField, wfUv - vec2(e, 0.0)).r + 0.5 * (d1 + d2)) * 0.5;
              float gz = (texture2D(tWetField, wfUv + vec2(0.0, e)).r - texture2D(tWetField, wfUv - vec2(0.0, e)).r + 0.5 * (d1 - d2)) * 0.5;
              wfN = vec3(-gx, 0.0, -gz) * uWetFieldP.y * wetM * wfF; }
          }
        }
        if (wetM > 0.01) { float rdw = length(vAtW - cameraPosition); if (rdw < 40.0) { vec2 ww = pudWindN(vAtW.xz, uWetFieldP.w); wfN += vec3(ww.x, 0.0, ww.y) * wetM * (1.0 - smoothstep(14.0, 40.0, rdw)); } }   // [water3]
        ${ENV4_OFF ? '' : `if (wetM > 0.01) { float pr = length(vAtW - cameraPosition), pk = 1.0 - smoothstep(60.0, 160.0, pr);   // [env4] no puddle is optically flat: a slow undulation (0.4-2.5 m, slopes ~1 %) and a dust film bend its mirror at every distance, so the sky in it wobbles and breaks instead of lying as a painted sheet
          vec2 up = vAtW.xz; float e1 = 0.21;
          float n0 = rnoise(up * 0.55), n1 = rnoise(up * 1.9 + 4.1), n2 = rnoise(up * 5.3 + 8.7);
          vec2 g = vec2(rnoise((up + vec2(e1, 0.0)) * 0.55) - n0, rnoise((up + vec2(0.0, e1)) * 0.55) - n0) * 0.06
                 + vec2(rnoise((up + vec2(e1, 0.0)) * 1.9 + 4.1) - n1, rnoise((up + vec2(0.0, e1)) * 1.9 + 4.1) - n1) * 0.035
                 + vec2(rnoise((up + vec2(e1, 0.0)) * 5.3 + 8.7) - n2, rnoise((up + vec2(0.0, e1)) * 5.3 + 8.7) - n2) * 0.016 * (1.0 - smoothstep(25.0, 70.0, pr));
          wfN += vec3(g.x, 0.0, g.y) * wetM * pk * (0.6 + 0.4 * (1.0 - pudDep)); }`}
        if (uPudRain > 0.0 && wetM > 0.01) { float rdd = length(vAtW - cameraPosition); if (rdd < 26.0) { vec2 rr = pudRainN(vAtW.xz, uWetFieldP.w); wfN += vec3(rr.x, 0.0, rr.y) * 0.22 * wetM * uPudRain * (1.0 - smoothstep(7.0, 26.0, rdd)); } }   // [water]
        diffuseColor.rgb *= 1.0 - 0.62 * wfTrail;   // [water] a wet print is darker than the tarmac round it (wet asphalt: about half as bright)
        #include <color_fragment>`)
        .replace('#include <metalnessmap_fragment>', 'roughnessFactor = mix(roughnessFactor, 0.06, wfTrail * 0.92);\nroughnessFactor = mix(roughnessFactor, 0.24, wfClear * 0.7);\n#include <metalnessmap_fragment>')   // [water] a film on the tarmac, not a mirror (at 0.05 the prints were white bands of sky)
        .replace('#include <clearcoat_normal_fragment_begin>', 'normal = normalize(mix(normal, nonPerturbedNormal, wfTrail * 0.6) + mat3(viewMatrix) * wfN);\n#include <clearcoat_normal_fragment_begin>')
        .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('texture2D( normalMap, vNormalMapUv )', 'atNrm( normalMap, vNormalMapUv )'))   // [gapB] anti-tiled
        .replace('#include <roughnessmap_fragment>', THREE.ShaderChunk.roughnessmap_fragment.replace('texture2D( roughnessMap, vRoughnessMapUv )', 'atTex( roughnessMap, vRoughnessMapUv )'))
        .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('radiance += iblRadiance;', 'iblRadiance = roadPlanar(iblRadiance, material.roughness, (normal - nonPerturbedNormal).xy, vAtW);\n' + (ENV4_OFF ? '' : '{ float fw = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 5.0); iblRadiance *= mix(1.0, (0.02 + 0.98 * fw) / (0.04 + 0.96 * fw), wetM); }   /* [env4] water reflects as water (F0 0.02): looking down into a puddle shows the wet tarmac, the mirror grows toward grazing */\n') + '\tradiance += iblRadiance;'));
    };
    m.customProgramCacheKey = () => 'drift-road-v14';   // [water]
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.frustumCulled = false;
    mesh.name = 'road_surface'; mesh.userData.window = true;   // [split] drawn from the first to the last block in view
    this.surfaceMesh = mesh; this.group.add(mesh);
  }

  // ---------------------------------------------------------------- [td] corners (run first: kerbs, paint and signs hang off them)
  curvAt(i) { const tr = this.track; return (tr.head[Math.min(this.n - 1, i + 1)] - tr.head[Math.max(0, i - 1)]) / (2 * tr.ds); }
  // corners for clipping points, kerbs, signs and stats: { i0, i1, apex (sample indices), sApex, dir 'L'|'R', radius (m, at the apex), angle (rad) }
  findCorners() {
    const tr = this.track, n = this.n; this.corners = [];
    const curv = (i) => (tr.head[Math.min(n - 1, i + 2)] - tr.head[Math.max(0, i - 2)]) / (4 * tr.ds);
    // open roads: only between the start and the finish (the bends of road beyond either end are scenery, not corners)
    let i = Math.floor((this.loop ? tr.s0 : Math.max(tr.s0, this.sStart - 10)) / tr.ds);
    const end = Math.floor((this.loop ? tr.s1 : Math.min(tr.s1, this.sFinish + 20)) / tr.ds);
    const kOn = 1 / (this.opts.cornerMaxR ?? 150);                       // gentlest bend that counts as a corner
    while (i < end) {
      if (Math.abs(curv(i)) > kOn) {
        const sign = Math.sign(curv(i)); let j = i, best = i, bk = 0, turn = 0;
        while (j < end && Math.sign(curv(j)) === sign && Math.abs(curv(j)) > kOn * 0.75) { if (Math.abs(curv(j)) > bk) { bk = Math.abs(curv(j)); best = j; } turn += Math.abs(curv(j)) * tr.ds; j++; }
        // the apex of a long constant-radius corner is its middle, not the first sample that happens to be tightest
        let a = best, b = best; while (a > i && Math.abs(curv(a - 1)) > bk * 0.97) a--; while (b < j - 1 && Math.abs(curv(b + 1)) > bk * 0.97) b++;
        best = (a + b) >> 1;
        if (turn > 0.35) this.corners.push({ i0: i, i1: j, apex: best, dir: sign > 0 ? 'L' : 'R', radius: 1 / bk, angle: turn, sApex: best * tr.ds });
        i = j + 1;
      } else i++;
    }
  }

  // ---------------------------------------------------------------- [td] kerbs
  // Where the kerbs go: kerbW[side][i] = kerb width in metres at sample i (0 = none), side 0 = left, 1 = right.
  // Inside kerb around the apex (the part of the corner at least 55 % as tight as the apex); outside kerb on the
  // track-out zone from just past the apex to 10 m beyond the corner. Both taper in and out over 6 m.
  planKerbs() {
    const n = this.n, ds = this.ds;
    this.kerbW = [new Float32Array(n), new Float32Array(n)]; this.kerb = new Uint8Array(n);     // kerb: bit 1 = left, bit 2 = right
    this.hazard = [new Uint8Array(n), new Uint8Array(n)];                                         // painted barrier on the outside of hard corners
    if (this.opts.style === 'lot' || this.opts.style === 'pad') return;   // 'pad': an open paved area like the lot, without the lot's painted bays
    const KW = this.opts.kerbWidth || [1.0, 1.25];                       // [td] inside / outside curb width (circuit: wide flat race curbs)
    const wIn = Math.min(KW[0], this.railOff - 0.12), wOut = Math.min(KW[1], this.railOff - 0.12), on = this.opts.kerbs !== false && wIn >= 0.25;
    const mark = (sd, a, b, w) => { const A = this.kerbW[sd]; a = Math.max(2, a); b = Math.min(n - 3, b); for (let i = a; i <= b; i++) A[i] = Math.max(A[i], w * Math.min(1, (i - a + 1) / 3, (b - i + 1) / 3)); };
    for (const c of this.corners) {
      const inSd = c.dir === 'L' ? 0 : 1, outSd = 1 - inSd, kMin = 0.55 / c.radius;
      let a = c.apex, b = c.apex;
      while (a > c.i0 && Math.abs(this.curvAt(a - 1)) > kMin) a--;
      while (b < c.i1 && Math.abs(this.curvAt(b + 1)) > kMin) b++;
      if (on) mark(inSd, a - 2, b + 2, wIn);
      if (on && c.angle > 0.6 && c.radius < 95) mark(outSd, Math.round(c.apex + (c.i1 - c.apex) * 0.45), c.i1 + Math.round(10 / ds), wOut);
      // [coll] red-and-white painted barrier blocks only where the map is a race track (kerbs: true): public roads keep plain concrete
      if (this.opts.kerbs === true && c.angle > 1.0 && c.radius < 60) for (let i = Math.max(0, a - Math.round(14 / ds)); i <= Math.min(n - 1, b + Math.round(8 / ds)); i++) this.hazard[outSd][i] = 1;
    }
    if (this.loop) {                                                     // the copies before s0 and after s1 carry the same kerbs as the lap
      const N = this.track.lapN, a = Math.round(this.track.s0 / ds), home = (i) => a + ((((i - a) % N) + N) % N);
      for (const A of [this.kerbW[0], this.kerbW[1], this.hazard[0], this.hazard[1]]) { for (let i = 0; i < n; i++) { const k = home(i); if (A[i] > A[k]) A[k] = A[i]; } for (let i = 0; i < n; i++) A[i] = A[home(i)]; }
    }
    if (typeof this.opts.kerbSkip === 'function') for (let i = 0; i < n; i++) if (this.opts.kerbSkip(i * ds, this.track)) { this.kerbW[0][i] = this.kerbW[1][i] = 0; this.hazard[0][i] = this.hazard[1][i] = 0; }   // [isl2] no race kerbs on a pier deck
    if (this.ro) for (let i = 0; i < n; i++) for (const A of this.kerbW) if (A[i] > this.ro[i] - 0.12) A[i] = Math.max(0, this.ro[i] - 0.12);   // [outback] never into a close wall
    for (let i = 0; i < n; i++) this.kerb[i] = (this.kerbW[0][i] > 0.05 ? 1 : 0) | (this.kerbW[1][i] > 0.05 ? 2 : 0);
  }
  // kerb cross-section: height above the plane of the road at d metres outside the paved edge, for a kerb w metres wide.
  // A short ramp off the tarmac, a slow rise to 7 cm at the back. Used for both the mesh and the physics, so they agree.
  kerbY(d, w) {
    const hk = 0.07 * Math.min(1, w / 0.6);
    return d <= 0 ? 0 : d < 0.14 ? 0.457 * hk * (d / 0.14) : d < w - 0.1 ? hk * (0.457 + 0.543 * (d - 0.14) / Math.max(0.01, w - 0.24)) : hk;
  }

  // [curb] Race curbs: the cross-section is kerbY's (the physics drives on the same shape). Inside the apex a raised curb
  // with sawtooth ridges across it (in the normal map, 31 cm pitch: the rumble you feel); on the track-out a flat painted
  // curb. Paint in 1.25 m blocks, laid by texture along the arc length (u = s / 10 m: four red-white pairs per tile, each
  // block worn differently): worn, chipped paint over an exposed asphalt aggregate, tire rubber streaked along the line
  // cars take, grass stains and dust toward the outer edge. Two soft blend strips hide the seams: a band of dark rubber and
  // dust on the asphalt in front of the curb, and dirt over the grass behind it (both alpha-faded decals, no hard line).
  buildKerbs() {
    if (!this.kerbW || this.opts.style === 'lot' || this.opts.style === 'pad' || this.opts.kerbs === false) return;
    const tr = this.track, n = this.n, p = {}, q = {};
    const KC = this.opts.kerbColors || [0xa3221c, 0xc2c0b8];              // weathered paint (~0.55 albedo): pure white clips in full sun
    const TX = kerbTextures(KC), sub = Math.max(1, Math.round(tr.ds / 0.5));   // rings every ~0.5 m: smooth on the bends (paint edges come from the texture)
    // which side is the inside of the bend at sample i: the sign the curvature has in a left-hand corner
    const cL = this.corners.find((c) => c.dir === 'L'), cR = this.corners.find((c) => c.dir === 'R');
    const sgnL = cL ? Math.sign(this.curvAt(cL.apex)) || 1 : cR ? -(Math.sign(this.curvAt(cR.apex)) || 1) : 1;
    const G = [[], []].map(() => ({ pos: [], uv: [], idx: [] })), S = { pos: [], col: [], idx: [] };   // G[0] flat, G[1] ridged; S the blend strips
    const ring = (B, i, f, side, w) => {                                   // one cross-section of the curb at sample i + f
      this.pt(i, 0, 0, p); this.pt(i + 1, 0, 0, q);
      const rw = this.rw[i] + (this.rw[i + 1] - this.rw[i]) * f, tb = Math.tan(this.bank[i] + (this.bank[i + 1] - this.bank[i]) * f), s = (i + f) * tr.ds;
      const cx = p.x + (q.x - p.x) * f, cy = p.y + (q.y - p.y) * f, cz = p.z + (q.z - p.z) * f, ox = p.ox + (q.ox - p.ox) * f, oz = p.oz + (q.oz - p.oz) * f;
      // the leading edge sits flush on the tarmac (a 2 mm feather, nothing to z-fight), the back edge turns down into the ground
      const d1 = Math.min(0.14, w * 0.4), d2 = Math.max(d1 + 0.02, w - 0.1), prof = [[-0.02, 0.0015], [0.03, this.kerbY(0.03, w)], [d1, this.kerbY(d1, w)], [(d1 + d2) / 2, this.kerbY((d1 + d2) / 2, w)], [d2, this.kerbY(w, w)], [w, this.kerbY(w, w)], [w + 0.05, -0.03], [w + 0.1, -0.16]];
      for (const [d, hgt] of prof) { const t = side * (rw + d); B.pos.push(cx + ox * t, cy - t * tb + hgt + 0.002, cz + oz * t); B.uv.push(s / 10, clamp(d / (w + 0.1), 0, 1)); }
      // blend strips: rubber and dust on the tarmac from 0.55 m in front of the curb to its foot; dirt on the ground behind it
      const a = S.pos.length / 3, fade = clamp(w / 0.6, 0, 1), soil = /grass|dirt|sand/.test(this.opts.shoulder || 'grass') ? 1 : 0;   // (a deck or a wall behind: no dirt)
      for (const [d, al, r0, g0, b0, up] of [[-0.55, 0, 0.05, 0.045, 0.04, 0.003], [-0.12, 0.3, 0.05, 0.045, 0.04, 0.003], [-0.01, 0.42, 0.06, 0.05, 0.045, 0.003], [w + 0.06, 0.42, 0.3, 0.25, 0.17, 0], [w + 0.35, 0.26, 0.32, 0.27, 0.18, 0], [w + 0.8, 0, 0.32, 0.27, 0.18, 0]]) {
        const t = side * (rw + d), x = cx + ox * t, z = cz + oz * t;
        let y = cy - t * tb + up;
        if (d > w) { const h = this.terrain ? this.terrain.height(x, z) : y - 0.1; y = Math.max(h, cy - t * tb - 0.35) + 0.025; }
        S.pos.push(x, y, z); S.col.push(r0, g0, b0, al * fade * (d > w ? soil : 1));
      }
      return { n: prof.length, a };
    };
    const stitch = (B, a, P, side) => { for (let k = 0; k < P - 1; k++) { const v0 = a + k, v1 = v0 + 1, v2 = a + P + k, v3 = v2 + 1; if (side < 0) B.idx.push(v0, v2, v1, v1, v2, v3); else B.idx.push(v0, v1, v2, v1, v3, v2); } };
    for (let sd = 0; sd < 2; sd++) {
      const side = sd ? 1 : -1, W = this.kerbW[sd];
      for (let i = Math.max(2, this.ia); i < Math.min(n - 3, this.ib); i++) {
        if (W[i] <= 0.05 && W[i + 1] <= 0.05) continue;
        const inside = (Math.sign(this.curvAt(i)) === sgnL) === (sd === 0) && Math.abs(this.curvAt(i)) > 0.004, B = G[inside ? 1 : 0];
        for (let j = 0; j < sub; j++) {
          const f0 = j / sub, f1 = (j + 1) / sub, w0 = W[i] + (W[i + 1] - W[i]) * f0, w1 = W[i] + (W[i + 1] - W[i]) * f1;
          if (w0 < 0.12 && w1 < 0.12) continue;
          const a = B.pos.length / 3, R0 = ring(B, i, f0, side, Math.max(w0, 0.2)), R1 = ring(B, i, f1, side, Math.max(w1, 0.2));
          stitch(B, a, R0.n, side);
          for (let k = 0; k < 6 - 1; k++) { if (k === 2) continue; const v0 = R0.a + k, v1 = v0 + 1, v2 = R1.a + k, v3 = v2 + 1; S.idx.push(v0, v2, v1, v1, v2, v3); }
        }
      }
    }
    this.kerbMeshes = [];
    G.forEach((B, ridged) => {
      if (!B.pos.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
      g.setIndex(B.idx); g.computeVertexNormals();
      const m = new THREE.MeshStandardMaterial({ map: TX.map, normalMap: ridged ? TX.nRidge : TX.nFlat, normalScale: new THREE.Vector2(ridged ? 1.0 : 0.7, ridged ? 1.0 : 0.7), roughnessMap: TX.rough, roughness: 1, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = ridged ? 'kerbs:ridged' : 'kerbs';
      this.kerbMeshes.push(mesh); this.group.add(mesh);
    });
    this.kerbMesh = this.kerbMeshes[0] || null;
    if (S.idx.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(S.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(S.col, 4)); g.setIndex(S.idx);
      g.computeVertexNormals();
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.name = 'kerbs:blend';
      this.group.add(mesh);
    }
  }

  // ---------------------------------------------------------------- [isl4] the edge lip
  // A low rounded concrete lip (an asphalt dike / edge berm) a hand's width outside the paved edge wherever there is no kerb:
  // h tall, w wide, its crown a half-sine. It is in the car's ground (surface below), so the wheels ride it: at a crawl the
  // rising face holds the tire (game.js edgeLip), at speed the car hops over it with a jolt. lipY(u): height at u = 0..1.
  lipY(u) { return u <= 0 || u >= 1 ? 0 : this.lip.h * Math.pow(Math.sin(Math.PI * u), 0.7); }
  lipSlope(u) { if (u <= 0.002 || u >= 0.998) return 0; const sn = Math.sin(Math.PI * u); return this.lip.h * 0.7 * Math.pow(sn, -0.3) * Math.cos(Math.PI * u) * Math.PI / this.lip.w; }
  // [isl4] is sample i (the strip from i to i + 1) inside a break in the road? inHole(s): is the distance s?
  holeAt(i, mesh) { if (!this.holes) return false; const s = this.track.wrap((i + 0.5) * this.ds); return this.holes.some((h) => s > h.s0 && s < h.s1 && !(mesh && h.cut === 'cols')); }
  // [ring2] a hole across part of the road (cut: 'cols', THE RING's bite out of its catwalk): is the strip at t of row i in it?
  holeCols(i, t) { if (!this.holes) return false; const s = this.track.wrap((i + 0.5) * this.ds); return this.holes.some((h) => h.cut === 'cols' && s > h.s0 && s < h.s1 && t > h.t0 && t < h.t1); }
  inHole(s, t) { if (!this.holes) return null; const w = this.track.wrap(s); return this.holes.find((h) => w > h.s0 && w < h.s1 && (h.t0 == null || (t != null && (h.edge ? Math.abs(t) < h.edge(w, t < 0 ? -1 : 1) : h.half ? Math.abs(t) < h.half(w) : t > h.t0 && t < h.t1)))) || null; }   // [isl5] t0 / t1: a break across only part of the road (the chasm between two lanes); [lava2] edge(s, side): its drawn broken edge
  // where across the lip a point d metres past the paved edge is (0..1, or -1 off it): the map's own edge first (the jetty)
  lipU(s, i, sd, d) { if (!this.lip) return -1; if (this.opts.edgeLipU) { const r = this.opts.edgeLipU(s, d); if (r !== null) return r; } if (!this.lipOn(i, sd)) return -1; const u = (d - this.lip.at) / this.lip.w; return u > 0 && u < 1 ? u : -1; }
  lipOn(i, sd) { return !!this.lipNo && this.rw[i] > 0.5 && this.kerbW[sd][i] <= 0.05 && !this.lipNo[i]; }
  buildLip() {
    const L = this.lip; if (!L || this.opts.style === 'lot' || this.opts.style === 'pad') return;
    const tr = this.track, n = this.n, pos = [], uv = [], idx = [], sf = {}, U = [0, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 1], P = U.length + 2;
    const T = this.terrain, q = {}; this.lipNo = new Uint8Array(n);
    for (let i = 0; i < n; i++) { this.pt(i, 0, 0, q); if (T && T.height(q.x, q.z) < q.y - 0.8) for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++) this.lipNo[j] = 1; }   // decks (the jetty) carry their own edge
    for (let sd = 0; sd < 2; sd++) {
      const side = sd ? 1 : -1; let prev = -1;
      for (let i = Math.max(1, this.ia); i <= Math.min(n - 2, this.ib); i++) {
        if (!this.lipOn(i, sd)) { prev = -1; continue; }
        const a = pos.length / 3, rw = this.rw[i], s = i * tr.ds;
        const ds = [L.at - 0.04, ...U.map((u) => L.at + u * L.w), L.at + L.w + 0.05];
        let run = 0, lx = 0, ly = 0;
        ds.forEach((d, k) => {
          const p = this.pt(i, side * (rw + d), 0, {}); this.surface(p.x, p.z, s, sf);
          const y = sf.y + (k === 0 || k === P - 1 ? -0.02 : 0.004);
          if (k) run += Math.hypot(d - lx, y - ly); lx = d; ly = y;
          pos.push(p.x, y, p.z); uv.push(s / 1.6, run / 0.5);
        });
        if (prev >= 0) for (let k = 0; k < P - 1; k++) { const v0 = prev + k, v1 = v0 + 1, v2 = a + k, v3 = v2 + 1; if (side < 0) idx.push(v0, v2, v1, v1, v2, v3); else idx.push(v0, v1, v2, v1, v3, v2); }
        prev = a;
      }
    }
    if (!idx.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const T2 = this.opts.tex || {}, m = stdMat(T2.concrete, { color: T2.concrete ? 0xe2ddd4 : 0x9a968e, roughness: T2.concrete ? 1 : 0.9 });
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.castShadow = false; mesh.frustumCulled = false; mesh.name = 'isl4:lip';
    this.lipMesh = mesh; this.group.add(mesh);
  }

  // ---------------------------------------------------------------- [td] embankment under the high side of cambered sections
  // The deck of a banked corner is lifted off the (flat) ground: a concrete verge carries the plane of the road out past
  // the barrier, then a batter drops to the ground. Without it the high edge would hang in the air.
  buildVerge() {
    const tr = this.track, n = this.n, pos = [], uv = [], idx = [], p = {};
    const out0 = (this.opts.barrier === 'guardrail' ? 0.75 : 1.0);
    let prev = -1, prevSide = 0;
    for (let i = Math.max(1, this.ia); i <= Math.min(n - 2, this.ib); i++) {
      if (this.lift[i] < 0.015 || this.rw[i] < 0.5) { prev = -1; continue; }
      const side = this.bank[i] > 0 ? -1 : 1, rw = this.rw[i], a = pos.length / 3, s = i * tr.ds, out = this.ro[i] + out0;
      const t1 = side * (rw + out), y1 = tr.py[i] + this.lift[i] - t1 * Math.tan(this.bank[i]), drop = y1 - (tr.py[i] - 0.7);
      const prof = [[side * (rw - 0.02), 0, 0], [t1, 0, 0], [side * (rw + out + 0.18), -0.18, 0], [side * (rw + out + 0.18 + drop * 0.8), -drop, 0]];
      let run = 0, lt = prof[0][0], ly = 0;
      for (const [t, dy] of prof) { this.pt(i, t, 0, p); const y = dy === 0 ? p.y - 0.012 : y1 + dy; run += Math.hypot(t - lt, dy - ly); lt = t; ly = dy; pos.push(p.x, y, p.z); uv.push(s / 3, run / 3); }
      if (prev >= 0 && prevSide === side) for (let k = 0; k < 3; k++) { const v0 = prev + k, v1 = v0 + 1, v2 = a + k, v3 = v2 + 1; if (side < 0) idx.push(v0, v2, v1, v1, v2, v3); else idx.push(v0, v1, v2, v1, v3, v2); }
      prev = a; prevSide = side;
    }
    if (!idx.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const T = this.opts.tex || {}, steel = this.opts.barrier === 'metal';
    const m = steel ? stdMat(T.metal, { color: T.metal ? 0x9aa0aa : 0x4a4f58, roughness: T.metal ? 1 : 0.55, metalness: 0.7 }) : stdMat(T.concrete, { color: T.concrete ? 0xbdbab2 : 0x8e8c86, roughness: T.concrete ? 1 : 0.88 });
    m.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.castShadow = true; mesh.frustumCulled = false; mesh.name = 'verge';
    this.group.add(mesh);
  }

  // ---------------------------------------------------------------- [td] barriers
  buildBarriers() {
    const kind = this.opts.barrier || 'guardrail';
    this.rails = [null, null]; this.caps = [];
    if (kind === 'none') return;
    const tr = this.track, n = this.n, T = this.opts.tex || {};
    const lines = [[], []];
    for (let i = 0; i < n; i++) for (let sd = 0; sd < 2; sd++) {
      const side = sd ? 1 : -1, p = this.pt(i, side * (this.rw[i] + this.ro[i]), 0, {});   // [outback] ro: per-sample offset
      p.ox *= side; p.oz *= side;                                  // profile offsets point away from the road
      // sit on whichever is higher: the road edge or the ground
      p.y = Math.max(p.y, this.terrain ? this.terrain.height(p.x, p.z) - 0.05 : p.y);
      lines[sd].push(p);
    }
    this.rails = lines.map((L) => { const a = new Float32Array(L.length * 2); L.forEach((p, i) => { a[i * 2] = p.x; a[i * 2 + 1] = p.z; }); return a; });
    // closures (open roads only): backRoom metres behind the start line and runOff metres past the finish line; the road and
    // its barriers carry on beyond them, so what the player sees is a barricade across a road that keeps going
    const loop = this.loop, O = this.opts;
    const i0 = loop ? 0 : clamp(O.backRoom != null ? Math.round((this.sStart - O.backRoom) / tr.ds) : Math.floor((tr.s0 - 6) / tr.ds), 0, n - 1);
    const i1 = loop ? n - 1 : clamp(O.runOff != null ? Math.round((this.sFinish + O.runOff) / tr.ds) : Math.ceil((tr.s1 + 30) / tr.ds), 0, n - 1);
    this.iMin = i0; this.iMax = i1;
    let profile, mat, postEvery = 0, paint = null, layers = null;
    const HZ = (this.opts.hazardColors || [0xb3261e, 0xd9d6ce]).map((c) => new THREE.Color(c));
    if (kind === 'guardrail') {
      profile = [[0.02, 0.44], [0.07, 0.5], [0.0, 0.56], [0.07, 0.63], [0.0, 0.69], [0.07, 0.75], [0.02, 0.81], [0.1, 0.81], [0.1, 0.44], [0.02, 0.44]];
      mat = galvanize(stdMat(T.rail, { color: T.rail ? 0xc0c3c6 : 0x8e9296, roughness: T.rail ? 1 : 0.52, metalness: 0.6, env: 0.9 })); postEvery = 2;   // [audit] galvanized: mid-gray and dull, weathered zinc half dielectric (was 0xffffff x the map, metalness 0.85, env 1.2: it read white under a bright sky)
      if (this.opts.railPaint != null) { mat = new THREE.MeshStandardMaterial({ color: this.opts.railPaint, roughness: 0.42, metalness: 0.12, normalMap: T.rail ? T.rail.normalMap : null }); }   // [sak] painted (Japanese white) beam
      // turned-down terminals: the beam dives into the ground over the last 8 m at each end of the road
      if (!loop) for (const L of lines) for (let k = 0; k < 5; k++) { const d = 0.86 * (1 - k / 4) ** 1.5; L[k].y -= d; L[n - 1 - k].y -= d; }
    } else if (kind === 'concrete') {
      profile = [[0, 0], [0.0, 0.08], [0.16, 0.3], [0.2, 0.86], [0.44, 0.86], [0.48, 0.3], [0.64, 0.08], [0.64, 0]];
      mat = stdMat(T.concrete, { color: T.concrete ? 0xdddddd : 0x9a9a96, roughness: T.concrete ? 1 : 0.85 });
      // precast sections 4 m long, a shade apart; red and white blocks on the outside of the hard corners
      paint = (sd, i, c) => { if (this.hazard[sd][i]) c.copy(HZ[i % 2]); else c.setScalar((i >> 1) % 2 ? 0.9 : 1.0); };
    } else if (kind === 'circuit') {
      // race-track barriers: precast concrete blocks 4 m long with open joints and chamfered tops, weathered a shade apart and
      // darker at the foot; on the outside of the hard corners a belted tire wall stands in front of them
      const J = [[0, 0], [0, 0.07], [0.05, 0.1], [0.17, 0.32], [0.2, 0.78], [0.23, 0.81], [0.41, 0.81], [0.44, 0.78], [0.47, 0.32], [0.59, 0.1], [0.64, 0.07], [0.64, 0]];
      const jShade = [0.62, 0.7, 0.8, 0.94, 1, 1.04, 1.04, 1, 0.94, 0.8, 0.7, 0.62], hash = (k) => { const x = Math.sin(k * 127.1 + 31.7) * 43758.5453; return x - Math.floor(x); };
      const cm = stdMat(T.concrete, { color: T.concrete ? 0xe2e0da : 0xa3a19b, roughness: T.concrete ? 1 : 0.86 });
      const rubber = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0 }), belt = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0 });
      const near = (sd, i) => { for (let d = -14; d <= 14; d += 2) if (this.hazard[sd][Math.min(n - 1, Math.max(0, i + d))]) return true; return false; };
      const joint = (i) => (i % 2 ? [0, 0.035] : [0.035, 0]);
      layers = [
        { profile: J, mat: cm, shade: jShade, gap: joint, paint: (sd, i, c) => { if (this.hazard[sd][i]) return false; const b = i >> 1; if (near(sd, i)) c.copy(HZ[b % 2]).multiplyScalar(0.9 + 0.1 * hash(b)); else c.setScalar(0.8 + 0.2 * hash(b + sd * 911)); } },
        { profile: J.map(([o, h]) => [o + 0.68, h]), mat: cm, shade: jShade, gap: joint, paint: (sd, i, c) => { if (!this.hazard[sd][i]) return false; c.setScalar(0.8 + 0.2 * hash((i >> 1) + sd * 911)); } },
        { profile: [[0.07, 0], [0, 0.06], [0, 0.17], [0.07, 0.23], [0, 0.29], [0, 0.4], [0.07, 0.46], [0, 0.52], [0, 0.63], [0.07, 0.69], [0, 0.75], [0, 0.86], [0.08, 0.93], [0.58, 0.93], [0.66, 0.86], [0.66, 0]], mat: rubber, surf: 'rubber', paint: (sd, i, c) => { if (!this.hazard[sd][i]) return false; c.setScalar(0.02 + 0.014 * hash(i * 3 + sd)); } },
        { profile: [[-0.015, 0.1], [-0.035, 0.14], [-0.035, 0.8], [-0.015, 0.84]], mat: belt, surf: 'rubber', paint: (sd, i, c) => { if (!this.hazard[sd][i]) return false; c.copy(HZ[(i >> 1) % 2]).multiplyScalar(0.82 + 0.14 * hash(i)); } },
      ];
      profile = J; mat = cm; paint = layers[0].paint;
    } else if (kind === 'tires') {
      // tire wall: four courses of tires, strapped; painted red and white on the outside of the hard corners
      profile = [[0.07, 0], [0, 0.06], [0, 0.17], [0.07, 0.23], [0, 0.29], [0, 0.4], [0.07, 0.46], [0, 0.52], [0, 0.63], [0.07, 0.69], [0, 0.75], [0, 0.86], [0.08, 0.93], [0.56, 0.93], [0.64, 0.86], [0.64, 0]];
      mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
      paint = (sd, i, c) => { if (this.hazard[sd][i]) c.copy(HZ[i % 2]); else c.setScalar(0.022 + 0.012 * ((i * 7) % 3)); };
    } else {
      profile = [[0, 0], [0, 1.15], [0.12, 1.25], [0.5, 1.25], [0.5, 0]];
      mat = stdMat(T.metal, { color: T.metal ? 0xbfc4cc : 0x565b64, roughness: T.metal ? 1 : 0.5, metalness: 0.8, env: 1.1 });
      paint = (sd, i, c) => { if (this.hazard[sd][i]) c.copy(HZ[i % 2]); else c.setScalar((i >> 1) % 2 ? 0.88 : 1.0); };
    }
    if (!layers) layers = [{ profile, mat, paint }];
    for (const Ly of layers) { Ly.mat.side = THREE.DoubleSide; if (Ly.paint) Ly.mat.vertexColors = true; }
    const a0 = loop ? this.ia : 0, a1 = loop ? this.ib : n - 1;
    // [harbor/city] opts.barrierShow: the barrier is drawn only inside track sections carrying one of these tags (padded by
    // 8 m); everywhere else it is an invisible wall and the map's dressing (container rows, building lines) is the edge.
    const show = Array.isArray(O.barrierShow) ? new Uint8Array(n) : null;
    if (show) for (const g of tr.tags || []) if (O.barrierShow.includes(g.tag)) for (let i = Math.max(0, Math.floor((g.s0 - 8) / tr.ds)); i <= Math.min(n - 1, Math.ceil((g.s1 + 8) / tr.ds)); i++) show[i] = 1;
    // [tunlights] never drawn into a tunnel (its walkway kerb is the edge in there): the run stops at the portal, capped (below)
    const inTun = (i) => (tr.tags || []).some((g) => g.tag === 'tunnel' && i * tr.ds >= g.s0 && i * tr.ds <= g.s1);
    if (show) for (let i = 0; i < n; i++) if (inTun(i)) show[i] = 0;
    // [sak] opts.railMode(side -1|+1, s, fall) -> 'open' (no barrier at all: drive off the edge), 'hide' (an invisible wall)
    // or anything else (a barrier). fall: metres the ground 3 m beyond the barrier line lies below the road edge.
    this.railOpen = null; const hide = typeof O.railMode === 'function' ? [new Uint8Array(n), new Uint8Array(n)] : null;
    if (hide) {
      this.railOpen = [new Uint8Array(n), new Uint8Array(n)]; const q = {};
      for (let i = 0; i < n; i++) for (let sd = 0; sd < 2; sd++) {
        const side = sd ? 1 : -1; this.pt(i, side * (this.rw[i] + this.ro[i] + 3), 0, q);
        const m = O.railMode(side, i * tr.ds, this.terrain ? lines[sd][i].y - this.terrain.height(q.x, q.z) : 0, tr);
        if (m === 'open') this.railOpen[sd][i] = 1; if (m === 'open' || m === 'hide') hide[sd][i] = 1;
      }
    }
    // [sak] opts.railTidy { minRun, fillGap, end } (m): open gaps shorter than fillGap between two barriers (or a barrier and a
    // tunnel / bridge) get the rail, visible runs shorter than minRun are lengthened (no 2-18 m stubs where the drop hovers at the
    // threshold), and a free end (one that does not meet a structure) is a terminal: the beam flares away from the road and
    // turns down into the ground over its last `end` metres. railOpen follows, so the collision matches what is drawn.
    if (hide && O.railTidy) {
      const { minRun = 30, fillGap = 24, end = 6 } = O.railTidy, mr = Math.round(minRun / tr.ds), fg = Math.round(fillGap / tr.ds), ne = Math.max(2, Math.round(end / tr.ds));
      for (let sd = 0; sd < 2; sd++) {
        const H = hide[sd], OP = this.railOpen[sd], on = (k) => { OP[k] = 0; H[k] = 0; };
        for (let i = i0, g0 = -1; i <= i1; i++) { if (OP[i]) { if (g0 < 0) g0 = i; } else { if (g0 > i0 && i - g0 <= fg) for (let k = g0; k < i; k++) on(k); g0 = -1; } }
        const runs = []; for (let i = i0, r0 = -1; i <= i1 + 1; i++) { const v = i <= i1 && !H[i]; if (v && r0 < 0) r0 = i; if (!v && r0 >= 0) { runs.push([r0, i - 1]); r0 = -1; } }
        if (O.railTidy.drop) for (let q = runs.length - 1; q >= 0; q--) {   // [isl5] drop: a short run goes (an invisible wall where it meets one, open where it meets the open edge)
          const [a, b] = runs[q]; if (b - a + 1 >= mr) continue;
          const wall = (a - 1 >= i0 && H[a - 1] && !OP[a - 1]) || (b + 1 <= i1 && H[b + 1] && !OP[b + 1]);
          for (let k = a; k <= b; k++) { H[k] = 1; if (!wall) OP[k] = 1; }
          runs.splice(q, 1);
        }
        for (const r of runs) for (let k = 0; r[1] - r[0] + 1 < mr && k < mr * 2; k++) {
          const lo = r[0] - 1, hi = r[1] + 1, canLo = lo >= i0 && OP[lo], canHi = hi <= i1 && OP[hi];
          if (!canLo && !canHi) break;
          if (canLo && (k % 2 === 0 || !canHi)) { on(lo); r[0] = lo; } else { on(hi); r[1] = hi; }
        }
        for (const [a, b] of runs) for (const [e, dir] of [[a, 1], [b, -1]]) {
          const nb = e - dir; if (nb < i0 || nb > i1 || !OP[nb]) continue;   // meets a structure / the road's own end: no terminal
          for (let k = 0; k < ne && e + dir * k >= a && e + dir * k <= b; k++) {
            const p = lines[sd][e + dir * k], f = (1 - k / ne) ** 2;
            p.y -= 0.78 * f; p.x += p.ox * 0.7 * f; p.z += p.oz * 0.7 * f;
          }
        }
      }
    }
    const vis = (sd, i) => (!show || show[i]) && !(hide && hide[sd][i]);
    // [hitbox] the collision line stands where the car's body meets the DRAWN face: a precast concrete barrier (the safety
    // shape and the circuits' blocks) leans back from its toe, and the face at bumper height (0.3-0.6 m) is 15-17 cm behind
    // the toe line the barrier is built on, so a car stopped 16 cm short of the concrete with a gap you could see (measured:
    // dev/hitbox/run.mjs edges, railGap p50 0.16 m on redrock, the lot, circuit, cota). A circuit's tire wall in front of the
    // blocks, a tire barrier and the W-beam (its ridges are the face) are hit at their front: unchanged. Hidden rails
    // (barrierShow, railMode 'hide': the dressing is the edge) are unchanged too.
    // [hitbox] opts.hiddenAs 'curb': where the dressing draws a kerbstone on the (hidden) barrier line (Night City: dress_city.js
    // marks railCurb[side][i] = 1 under its curb strips) the TIRES meet it (game.js curbTires) and the body may overhang the
    // sidewalk the way a car parked at a curb does; elsewhere (side-street mouths, intersections) the line stays a wall
    this.railCurb = O.hiddenAs === 'curb' ? [new Uint8Array(n), new Uint8Array(n)] : null;
    this.railVis = [0, 1].map((sd) => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = vis(sd, i) ? 1 : 0; return a; });   // [hitbox] where the barrier is drawn (wallLine keeps it)
    if (kind === 'concrete' || kind === 'circuit') for (let sd = 0; sd < 2; sd++) for (let i = 0; i < n; i++) {
      if (!vis(sd, i) || (kind === 'circuit' && this.hazard[sd][i])) continue;
      const p = lines[sd][i], f = 0.15; this.rails[sd][i * 2] += p.ox * f; this.rails[sd][i * 2 + 1] += p.oz * f;
    }
    for (let sd = 0; sd < 2; sd++) {
      // break the sweep into chunks so frustum culling works (and into the visible runs when only some of it is drawn)
      for (let a = a0; a < a1; a += 60) {
        const b = Math.min(a1, a + 60), runs = [];
        if (!show && !hide) runs.push([a, b]); else { let r0 = -1; for (let i = a; i <= b; i++) { const on = vis(sd, i); if (on && r0 < 0) r0 = i; if ((!on || i === b) && r0 >= 0) { const r1 = on ? i : i - 1; if (r1 > r0) runs.push([r0, r1]); r0 = -1; } } }
        for (const [ra, rb] of runs) {
          const seg = lines[sd].slice(ra, rb + 1);
          for (const Ly of layers) {
            const g = sweep(seg, Ly.profile, 0.5, Ly.paint ? (k, c) => Ly.paint(sd, ra + k, c) : null, Ly.shade || null, Ly.gap ? (k) => Ly.gap(ra + k) : null);
            if (!g.index.count) continue;
            const mesh = new THREE.Mesh(g, Ly.mat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.rail = { kind, P: Ly.paint ? 0 : Ly.profile.length, surf: Ly.surf || null };   // [coll] impacts.js dents / scuffs it
            this.group.add(mesh);
          }
          // [tunlights] a run that stops at a tunnel portal is closed off with an end face (no hollow section at the mouth)
          if (show && (kind === 'concrete' || kind === 'circuit')) for (const [e, nb] of [[ra, ra - 1], [rb, rb + 1]]) {
            if (nb < 0 || nb >= n || !inTun(nb)) continue;
            const pr = layers[0].profile, q = lines[sd][e], cp = [], cu = []; let cx = 0, cy = 0; for (const [t, y] of pr) { cx += t / pr.length; cy += y / pr.length; }
            for (const [t, y] of [[cx, cy], ...pr]) { cp.push(q.x + q.ox * t, q.y + y, q.z + q.oz * t); cu.push(t, y); }
            const ci = []; for (let k = 1; k < pr.length; k++) ci.push(0, k, k + 1);
            const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(cu, 2));
            if (layers[0].paint) cg.setAttribute('color', new THREE.Float32BufferAttribute(new Array(cp.length).fill(0.92), 3));
            cg.setIndex(ci); cg.computeVertexNormals(); const cm = new THREE.Mesh(cg, layers[0].mat); cm.receiveShadow = true; this.group.add(cm);
          }
        }
      }
    }
    if (postEvery) {
      // posts with the spacer block that holds the beam off them
      const B = new Batch(), grey = [0.52, 0.53, 0.54];
      B.box(0, 0.4, 0.2, 0.045, 0.475, 0.07, 0, grey); B.box(0, 0.62, 0.115, 0.05, 0.15, 0.045, 0, grey);
      const pg = B.geometry(); pg.deleteAttribute('color');
      const cnt = Math.floor(n / postEvery) * 2;
      const pm = this.opts.railPaint != null ? new THREE.MeshStandardMaterial({ color: this.opts.railPaint, roughness: 0.5, metalness: 0.1 }) : new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.55, metalness: 0.8 });
      const im = new THREE.InstancedMesh(pg, pm, cnt); let k = 0; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
      for (let i = loop ? a0 : a0 + 2; loop ? i < a1 : i <= a1 - 2; i += postEvery) for (let sd = 0; sd < 2; sd++) {
        if (!vis(sd, i)) continue;   // [sak]
        const p = lines[sd][i]; q.setFromAxisAngle(up, Math.atan2(p.ox, p.oz));      // local +Z points away from the road
        M.compose(v.set(p.x, p.y, p.z), q, s1); im.setMatrixAt(k++, M);
      }
      im.count = k; im.castShadow = true; im.frustumCulled = false; im.userData.railPosts = true; this.group.add(im);   // [coll] railPosts: they lean back where the rail is dented
      // [coll] where the ground under a post lies below the rail's base line (a dip, the fall-away of the verge) the post carries
      // on down into it: an extension of the same steel section from 35 cm under the ground up to the post's foot (no posts
      // standing on air)
      if (this.terrain) {
        const eg = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), ext = new THREE.InstancedMesh(eg, pm, cnt); let ke = 0; const sc = new THREE.Vector3();
        for (let i = loop ? a0 : a0 + 2; loop ? i < a1 : i <= a1 - 2; i += postEvery) for (let sd = 0; sd < 2; sd++) {
          if (!vis(sd, i)) continue;
          const p = lines[sd][i], fx = p.x + p.ox * 0.2, fz = p.z + p.oz * 0.2, g = this.terrain.height(fx, fz), foot = p.y - 0.07;
          if (!(g < foot - 0.01) || foot - g > 6) continue;
          q.setFromAxisAngle(up, Math.atan2(p.ox, p.oz)); M.compose(v.set(fx, g - 0.35, fz), q, sc.set(0.09, foot - g + 0.37, 0.14)); ext.setMatrixAt(ke++, M);
        }
        ext.count = ke; ext.castShadow = true; ext.receiveShadow = true; ext.frustumCulled = false; ext.userData.railPosts = true; if (ke) this.group.add(ext);
      }
      // reflectors
      const rg = new THREE.PlaneGeometry(0.1, 0.07), rm = new THREE.MeshBasicMaterial({ color: this.opts.reflector ?? 0xffb030, toneMapped: false, side: THREE.DoubleSide });
      const ri = new THREE.InstancedMesh(rg, rm, cnt); k = 0;
      for (let i = loop ? a0 : a0 + 2; loop ? i < a1 : i <= a1 - 2; i += postEvery * 3) for (let sd = 0; sd < 2; sd++) {
        if (!vis(sd, i)) continue;   // [sak]
        const p = lines[sd][i]; q.setFromAxisAngle(up, tr.head[i]);
        M.compose(v.set(p.x - p.ox * 0.02, p.y + 0.62, p.z - p.oz * 0.02), q, s1); ri.setMatrixAt(k++, M);
      }
      ri.count = k; ri.frustumCulled = false; this.group.add(ri);
    }
    // closures at both ends so nobody drives off the map (collision here, the visible barricade in buildFurniture)
    if (!loop) for (const [i, dir] of [[i0, 1], [i1, -1]]) {
      const a = lines[0][i], b = lines[1][i], h = tr.head[i];
      this.caps.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, nx: Math.sin(h) * dir, nz: Math.cos(h) * dir, i, y: tr.py[i] + this.lift[i] });
    }
  }

  // ---------------------------------------------------------------- [td] start / finish gantries, end barricades, drain covers, patch repairs
  buildFurniture() {
    if (this.opts.style === 'lot' || this.opts.style === 'pad' || this.opts.furniture === false) return;
    const tr = this.track, ds = tr.ds, B = new Batch(), p = {}, steel = this.opts.barrier === 'metal';
    const cFrame = steel ? [0.2, 0.22, 0.26] : [0.33, 0.34, 0.36], cDark = [0.05, 0.05, 0.055], cRed = [0.62, 0.1, 0.08], cWht = [0.8, 0.79, 0.76], cIron = [0.09, 0.09, 0.1], cCon = [0.5, 0.49, 0.47];
    // --- gantries: two lattice legs outside the barriers, a truss across, a sign board facing the oncoming car
    const gantry = (s, kind) => {
      const i = Math.round(s / ds), h = tr.head[i], half = this.rw[i] + this.ro[i] + 1.15, y0 = tr.py[i] + this.lift[i], Hc = 5.6;
      const fx = Math.sin(h), fz = Math.cos(h), rx = -Math.cos(h), rz = Math.sin(h), cx = tr.px[i], cz = tr.pz[i];
      const at = (t, up, al = 0) => [cx + rx * t + fx * al, y0 + up, cz + rz * t + fz * al];
      for (const sd of [-1, 1]) {
        const gy = this.terrain ? Math.min(y0, this.terrain.height(cx + rx * sd * half, cz + rz * sd * half)) - 0.3 : y0 - 0.5, base = gy - y0;
        for (const dt of [-0.3, 0.3]) for (const da of [-0.3, 0.3]) { const q = at(sd * half + dt, (Hc + 0.9 + base) / 2, da); B.box(q[0], q[1], q[2], 0.05, (Hc + 0.9 - base) / 2, 0.05, h, cFrame); }
        for (let u = 0.5; u < Hc + 0.6; u += 0.85) {                                      // lacing
          for (const da of [-0.3, 0.3]) { const q = at(sd * half, u, da); B.box(q[0], q[1], q[2], 0.3, 0.025, 0.025, h, cFrame); const d = at(sd * half, u + 0.425, da); B.box(d[0], d[1], d[2], 0.52, 0.02, 0.02, h, cFrame, 0, (Math.round(u / 0.85) % 2 ? 1 : -1) * 0.955); }
          for (const dt of [-0.3, 0.3]) { const q = at(sd * half + dt, u, 0); B.box(q[0], q[1], q[2], 0.025, 0.025, 0.3, h, cFrame); }
        }
        const f = at(sd * half, base + 0.12, 0); B.box(f[0], f[1], f[2], 0.55, 0.12, 0.55, h, cCon);                 // footing
        { const c = at(sd * half, 0, 0); (this.gantryLegs || (this.gantryLegs = [])).push({ x: c[0], z: c[2], hx: 0.37, hz: 0.37, yaw: h, rigid: true, gantry: kind }); }   // [hlpolish3] the lattice leg's collider (world.js adds it to level.solids): a car that gets past the barrier line meets the leg, not air
      }
      for (const [up, al] of [[Hc, -0.3], [Hc, 0.3], [Hc + 0.8, -0.3], [Hc + 0.8, 0.3]]) { const q = at(0, up, al); B.box(q[0], q[1], q[2], half + 0.3, 0.045, 0.045, h, cFrame); }
      const bays = Math.max(4, Math.round(half * 2 / 1.1)), bw = half * 2 / bays;
      for (let k = 0; k <= bays; k++) {
        const t = -half + k * bw;
        for (const al of [-0.3, 0.3]) { const q = at(t, Hc + 0.4, al); B.box(q[0], q[1], q[2], 0.022, 0.4, 0.022, h, cFrame); }
        for (const up of [Hc, Hc + 0.8]) { const q = at(t, up, 0); B.box(q[0], q[1], q[2], 0.022, 0.022, 0.3, h, cFrame); }
        if (k < bays) for (const al of [-0.3, 0.3]) { const q = at(t + bw / 2, Hc + 0.4, al); B.box(q[0], q[1], q[2], Math.hypot(bw, 0.8) / 2, 0.018, 0.018, h, cFrame, 0, (k % 2 ? 1 : -1) * Math.atan2(0.8, bw)); }
      }
      // sign board hung under the truss, facing back up the road
      const bwid = Math.min(this.rw[i] * 1.5, 9), bh = 1.25, board = new THREE.Mesh(new THREE.PlaneGeometry(bwid, bh), new THREE.MeshStandardMaterial({ map: signTexture(kind, bwid / bh), color: 0xffffff, roughness: 0.62, metalness: 0, side: THREE.DoubleSide }));
      if (steel && board.material.map) { board.material.emissiveMap = board.material.map; board.material.emissive.set(0xffffff); board.material.emissiveIntensity = 0.55; }
      const bp = at(0, Hc - bh / 2 - 0.08, -0.36); board.position.set(bp[0], bp[1], bp[2]); board.rotation.y = h + Math.PI; board.castShadow = true; board.name = 'sign_' + kind; this.group.add(board);
      const bb = at(0, Hc - bh / 2 - 0.08, -0.33); B.box(bb[0], bb[1], bb[2], bwid / 2 + 0.06, bh / 2 + 0.06, 0.02, h, cDark);
      if (this.opts.gantryLights && kind !== 'finish') for (const sd of [-1, 1]) {   // [isl5] two floodlights on arms in front of the truss, aimed back at the sign (Night City)
        const t = sd * bwid * 0.32, a = at(t, Hc + 0.95, -1.7); B.box(a[0], a[1], a[2], 0.03, 0.03, 0.7, h, cFrame); const lp = at(t, Hc + 0.88, -2.35); B.box(lp[0], lp[1], lp[2], 0.2, 0.14, 0.16, h, cIron);
        const L = new THREE.SpotLight(0xfff1dc, 55, 14, 0.55, 0.45, 1.3), tg = at(t * 0.4, Hc - bh / 2 - 0.08, -0.36); L.position.set(lp[0], lp[1] - 0.1, lp[2]); L.target.position.set(tg[0], tg[1], tg[2]); L.castShadow = false; L.name = 'gantry-flood'; this.group.add(L, L.target);
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.22), new THREE.MeshBasicMaterial({ color: 0xfff4e0 })); glow.position.set(lp[0], lp[1] - 0.075, lp[2]); glow.rotation.set(-Math.PI / 2 + 0.6, h, 0, 'YXZ'); this.group.add(glow);
      }
      for (const t of [-bwid / 2 + 0.4, bwid / 2 - 0.4]) { const q = at(t, Hc - 0.04, -0.33); B.box(q[0], q[1], q[2], 0.03, 0.06, 0.03, h, cFrame); }
      if (kind !== 'finish') for (let k = -2; k <= 2; k++) {                                // start lamps
        const q = at(k * 0.62, Hc + 0.4, -0.37); B.box(q[0], q[1], q[2], 0.24, 0.3, 0.07, h, cDark);
        for (const up of [0.13, -0.13]) { const l = at(k * 0.62, Hc + 0.4 + up, -0.45); B.box(l[0], l[1], l[2], 0.09, 0.09, 0.012, h, [0.32, 0.03, 0.02]); }
      }
    };
    if (this.loop) gantry(this.sLine, 'lap'); else { gantry(this.sLine + 8, 'start'); gantry(this.sFinish, 'finish'); }
    // --- start grid: a box round the car on pole, staggered slots behind it (paint a few millimetres proud of the tarmac)
    {
      const line = (s, t, hx, hz) => { const i = Math.round(s / ds); this.pt(i, t, 0.005, p); B.box(p.x, p.y, p.z, hx, 0.004, hz, tr.head[i], [0.74, 0.73, 0.7], -Math.atan(tr.grade(s)), -this.bank[i]); };
      const i = Math.round(this.sStart / ds), lane = Math.min(1.9, this.rw[i] * 0.4);
      for (let k = 0; k < (this.opts.gridSlots ?? 6); k++) {
        const s = this.sStart + 2.5 - k * 8, t = k === 0 ? 0 : (k % 2 ? 1 : -1) * lane; if (s - 5 < this.iMin * ds + 3) break;
        line(s, t, 1.25, 0.06); line(s - 1.0, t - 1.25, 0.06, 1.0); line(s - 1.0, t + 1.25, 0.06, 1.0);
      }
    }
    // --- barricades across the road at both closures: a row of red and white blocks with a striped board on top
    // (opts.closureProps === false: the map's dressing stands real barrier models there instead)
    for (const c of (this.opts.closureProps === false ? [] : this.caps)) {
      const w = Math.hypot(c.bx - c.ax, c.bz - c.az), cnt = Math.max(2, Math.round(w / 2.0)), yaw = Math.atan2(c.bx - c.ax, c.bz - c.az) + Math.PI / 2;
      for (let k = 0; k < cnt; k++) {
        const f = (k + 0.5) / cnt, x = c.ax + (c.bx - c.ax) * f - c.nx * 0.3, z = c.az + (c.bz - c.az) * f - c.nz * 0.3;
        B.box(x, c.y + 0.12, z, w / cnt / 2 - 0.03, 0.14, 0.28, yaw, k % 2 ? cRed : cWht); B.box(x, c.y + 0.5, z, w / cnt / 2 - 0.03, 0.26, 0.17, yaw, k % 2 ? cRed : cWht);
        B.box(x, c.y + 1.02, z, w / cnt / 2, 0.1, 0.02, yaw, k % 2 ? cWht : cRed); if (k % 2 === 0) B.box(x, c.y + 0.86, z, 0.03, 0.12, 0.03, yaw, cFrame);
      }
    }
    // --- drain covers on the low edge every ~46 m (iron grate in a concrete frame, flush with the tarmac)
    let seed = 1234567 + this.n; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const s0 = this.loop ? this.sLine + 2 : this.iMin * ds, s1 = this.loop ? this.sLine + this.lapLength - 4 : this.iMax * ds;
    // [mark] where painted markings run across the road (start / finish lines, the grid boxes, under the gantries): no grate,
    // no patch within a few metres of them, so no line is ever painted over an iron grate or a repair
    const lap = this.loop ? this.lapLength : 0, near = (s, pad) => {
      const d = (a) => { let x = s - a; if (lap) x -= Math.round(x / lap) * lap; return Math.abs(x); };
      if (d(this.sLine) < pad || d(this.sLine + 8) < pad || d(this.sFinish) < pad) return true;
      const g0 = this.sStart + 3.5, g1 = this.sStart - 8 * (this.opts.gridSlots ?? 6) - 2;   // the grid boxes behind the line
      let x = s; if (lap) x = g0 - ((((g0 - s) % lap) + lap) % lap); return x <= g0 + pad && x >= g1 - pad;
    };
    // [mark] gully grates only on paved, kerbed roads (a yard, a street). A country road, a mountain pass or a circuit drains
    // over its edge into the verge / ditch: an iron grate in its lane, inside the edge line, is something no real one has
    const drainsOn = this.opts.drains ?? /^(road|concrete)$/.test(this.opts.shoulder || '');
    for (let s = s0 + 20; s < s1 && drainsOn; s += 40 + rnd() * 14) {   // [karst] opts.drains: false (the gutter at the cut wall drains a narrow road)
      const i = Math.round(s / ds); if (this.rw[i] < 3 || near(s, 6)) continue;
      const k = this.curvAt(i), side = Math.abs(this.bank[i]) > 0.01 ? Math.sign(this.bank[i]) : Math.abs(k) > 1 / 300 ? (k > 0 ? -1 : 1) : (rnd() < 0.5 ? -1 : 1);
      if (this.kerbW[side < 0 ? 0 : 1][i] > 0) continue;
      (this.drainAt || (this.drainAt = [])).push({ s, side });   // (dev shots / checks)
      this.pt(i, side * (this.rw[i] - 0.74), 0, p); const roll = -this.bank[i], pitch = -Math.atan(tr.grade(i * ds));
      B.box(p.x, p.y - 0.02, p.z, 0.26, 0.026, 0.5, tr.head[i], cCon, pitch, -roll); B.box(p.x, p.y - 0.018, p.z, 0.2, 0.026, 0.44, tr.head[i], cIron, pitch, -roll);
      for (let b = -3; b <= 3; b++) B.box(p.x + Math.sin(tr.head[i]) * b * 0.12, p.y - 0.014 + tr.grade(i * ds) * b * 0.12, p.z + Math.cos(tr.head[i]) * b * 0.12, 0.2, 0.026, 0.022, tr.head[i], [0.16, 0.16, 0.17], pitch, -roll);
    }
    // --- observation tower on the outside of the first corner (opts.tower): lattice shaft, stair core, a deck and a canopy
    if (this.opts.tower && this.corners.length) {
      const c = this.corners[0], i = c.apex, out = c.dir === 'L' ? 1 : -1, t = out * (this.rw[i] + this.railOff + 34), h = tr.head[i], H = 54;
      this.pt(i, t, 0, p); const x = p.x, z = p.z, y = tr.py[i] - 0.5, red = [0.5, 0.07, 0.05], wht = [0.78, 0.78, 0.76];
      for (const dx of [-3.2, 3.2]) for (const dz of [-3.2, 3.2]) B.box(x + dx, y + H / 2, z + dz, 0.22, H / 2, 0.22, 0, red);
      B.box(x, y + H / 2, z, 1.1, H / 2, 1.1, 0, wht);
      for (let u = 4; u < H; u += 5) { for (const d of [-3.2, 3.2]) { B.box(x, y + u, z + d, 3.2, 0.09, 0.09, 0, red); B.box(x + d, y + u, z, 0.09, 0.09, 3.2, 0, red); B.box(x, y + u + 2.5, z + d, 4.05, 0.07, 0.07, 0, red, 0, (Math.round(u / 5) % 2 ? 1 : -1) * 0.66); } }
      B.box(x, y + H + 0.2, z, 6.5, 0.2, 6.5, 0, wht); B.box(x, y + H + 1.0, z, 6.4, 0.6, 0.06, 0, cFrame); B.box(x, y + H + 3.4, z, 7.2, 0.12, 7.2, 0, red);
      for (const dx of [-6.3, 6.3]) for (const dz of [-6.3, 6.3]) B.box(x + dx, y + H + 1.8, z + dz, 0.08, 1.6, 0.08, 0, cFrame);
      this.tower = { x, z, h };
    }
    const mesh = B.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: steel ? 0.5 : 0.25 }));
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'road_furniture'; this.group.add(mesh);
    // --- patch repairs: darker rectangles of newer tarmac that follow the road (a thin dark film just above the surface)
    const pos = [], idx = [];
    for (let s = s0 + 30; s < s1; s += 45 + rnd() * 60) {
      const i = Math.round(s / ds), len = 2 + Math.floor(rnd() * 4), rw = this.rw[i]; if (rw < 3 || i + len >= this.n - 2) continue;
      // [mark] a patch is cut inside one lane: never across the centre line or the edge line (a real one is repainted, and the
      // film here would dim the paint), and clear of the start / finish markings
      const wid = 1.2 + rnd() * 1.8, sd = rnd() < 0.5 ? -1 : 1, lo = wid / 2 + 0.2, hi = rw - 0.5 - wid / 2; if (hi < lo || near(s, 4) || near(s + len * ds, 4)) continue;
      const tc = sd * (lo + rnd() * (hi - lo));
      if (this.holes) { let o = false; for (let k = -1; k <= len + 1; k++) o = o || this.holeAt(i + k); if (o) continue; }   // [cjump] no patch film over a break in the road
      for (let k = 0; k <= len; k++) {
        const a = pos.length / 3;
        for (const t of [tc - wid / 2, tc + wid / 2]) { this.pt(i + k, t, 0.006, p); pos.push(p.x, p.y, p.z); }
        if (k < len) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    if (idx.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const pm = new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: this.opts.patchOpacity ?? 0.11, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide, forceSinglePass: true });
      const pmesh = new THREE.Mesh(g, pm); pmesh.frustumCulled = false; pmesh.renderOrder = 1; pmesh.name = 'road_patches'; this.group.add(pmesh);
    }
  }

  // ---- queries
  // nearest road sample to (x,z) searching around the hint distance; returns out { s, t, i, f }
  project(x, z, hint, out = {}) {
    const tr = this.track, ds = tr.ds, n = this.n;
    const c = clamp(Math.round(hint / ds), 0, n - 2);
    let best = 1e18, bi = c;
    for (let i = Math.max(0, c - 9); i <= Math.min(n - 2, c + 9); i++) { const dx = x - tr.px[i], dz = z - tr.pz[i], d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } }
    let bs = bi * ds, bt = 0, bd = 1e18, bf = 0, bj = bi;
    for (let i = Math.max(0, bi - 1); i <= Math.min(n - 2, bi); i++) {
      const ax = tr.px[i], az = tr.pz[i], bx = tr.px[i + 1] - ax, bz = tr.pz[i + 1] - az;
      let f = ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz); f = f < 0 ? 0 : f > 1 ? 1 : f;
      const dx = x - (ax + bx * f), dz = z - (az + bz * f), d = dx * dx + dz * dz;
      if (d < bd) { bd = d; bs = (i + f) * ds; bt = (dx * -bz + dz * bx) > 0 ? Math.sqrt(d) : -Math.sqrt(d); bf = f; bj = i; }
    }
    out.s = bs; out.t = bt; out.i = bj; out.f = bf;
    return out;
  }
  // [off] The closest point of the drivable surface to (x, y, z), searched over the WHOLE course (not a window round a hint, so
  // it cannot lose the car after a jump, a fall or a cut across a hairpin). Per segment: the lateral distance past the edge
  // (half-width rw + `extra`, e.g. a circuit's runoff) and the height off the road plane at that edge (beyond 1 m of play),
  // combined in 3D. out { d, s, t, i, beyond, dy }: d = metres from the drivable surface (0 on it), dy = car above (+) / below
  // (-) the surface. ~2 k segments: a few hundred microseconds, so it is called a few times a second, not per physics step.
  nearest(x, y, z, extra = 0, out = {}) {
    const tr = this.track, px = tr.px, pz = tr.pz, py = tr.py, n = this.n, rwA = this.rw;
    const i0 = this.iMin ?? 0, i1 = Math.min((this.iMax ?? n - 1), n - 1) - 1;
    let bestD = Infinity, bi = i0, bf = 0, bt = 0, bb = 0, bdy = 0;
    for (let i = i0; i <= i1; i++) {
      const ax = px[i], az = pz[i], bx = px[i + 1] - ax, bz = pz[i + 1] - az, L2 = bx * bx + bz * bz || 1e-6;
      // cheap reject: the segment's start further away in plan than the best 3D distance + the edge + the segment's length
      const qx = x - ax, qz = z - az, q2 = qx * qx + qz * qz, lim = bestD + Math.max(rwA[i], rwA[i + 1]) + extra + tr.ds * 1.5 + 0.5;
      if (q2 > lim * lim) continue;
      let f = (qx * bx + qz * bz) / L2; f = f < 0 ? 0 : f > 1 ? 1 : f;
      const dx = qx - bx * f, dz = qz - bz * f, lat = Math.sqrt(dx * dx + dz * dz), sgn = (dx * -bz + dz * bx) > 0 ? 1 : -1;
      const rw = rwA[i] + (rwA[i + 1] - rwA[i]) * f, edge = rw + extra, beyond = lat > edge ? lat - edge : 0;
      const tc = Math.min(lat, rw) * sgn, lift = this.lift[i] + (this.lift[i + 1] - this.lift[i]) * f, tb = Math.tan(this.bank[i] + (this.bank[i + 1] - this.bank[i]) * f);
      const yR = py[i] + (py[i + 1] - py[i]) * f + lift - tc * tb, dy = y - yR, v = Math.max(0, Math.abs(dy) - 1.0);
      const d = Math.sqrt(beyond * beyond + v * v);
      if (d < bestD - 1e-3) { bestD = d; bi = i; bf = f; bt = lat * sgn; bb = beyond; bdy = dy; }
    }
    out.d = bestD; out.i = bi; out.s = (bi + bf) * tr.ds; out.t = bt; out.beyond = bb; out.dy = bdy;
    return out;
  }
  // [hop] the road quad (i, i + 1) the point (x, z) is in and its fraction f along it (this._qf), solving
  // P = (1 - f)(C_i + r_i t) + f (C_i+1 + r_i+1 t) for (f, t) by Newton from the projection; -1 if it does not settle in the
  // projection's segment or a neighbour (the caller keeps the projection's own f)
  quadAt(x, z, P) {
    const tr = this.track, n = this.n, H = tr.head;
    let i = P.i, f = P.f, t = P.t;
    for (let hop = 0; hop < 3; hop++) {
      if (i < 0 || i > n - 2) return -1;
      const h0 = H[i], h1 = H[i + 1], r0x = -Math.cos(h0), r0z = Math.sin(h0), drx = -Math.cos(h1) - r0x, drz = Math.sin(h1) - r0z;
      const Dx = tr.px[i + 1] - tr.px[i], Dz = tr.pz[i + 1] - tr.pz[i];
      for (let k = 0; k < 4; k++) {
        const Fx = tr.px[i] + r0x * t + f * (Dx + drx * t) - x, Fz = tr.pz[i] + r0z * t + f * (Dz + drz * t) - z;
        const a = Dx + drx * t, b = r0x + f * drx, c = Dz + drz * t, d = r0z + f * drz, det = a * d - b * c;
        if (Math.abs(det) < 1e-9) return -1;
        f -= (Fx * d - b * Fz) / det; t -= (a * Fz - Fx * c) / det;
      }
      if (!Number.isFinite(f)) return -1;
      if (f < -1e-4) { i--; f += 1; continue; }
      if (f > 1 + 1e-4) { i++; f -= 1; continue; }
      this._qf = f < 0 ? 0 : f > 1 ? 1 : f; return i;
    }
    return -1;
  }
  // surface under (x,z): out { y, grip, kind, s, t, onRoad }
  surface(x, z, hint, out = {}) {
    const tr = this.track; this.project(x, z, hint, out);
    const i = out.i, f = out.f, rw = this.rw[i] + (this.rw[i + 1] - this.rw[i]) * f, at = Math.abs(out.t), sd = out.t < 0 ? 0 : 1;
    // [hop] the height comes from where the point sits in the drawn road's quad (between the cross lines at samples i and i + 1,
    // pt()), not from its foot on the centerline polyline: on the inside of a tight bend the feet on two neighbouring segments
    // overlap and the nearest one flips at the bisector, a jump in s of ~2 t tan(dh/2) (0.6 m at the edge of an R14 hairpin),
    // i.e. a 5-6 cm step every 2 m on a 10 % grade: the car bunny-hopped up and down the switchbacks' inside edges
    const q = this.quadAt(x, z, out), qi = q >= 0 ? q : i, qf = q >= 0 ? this._qf : f;
    const lift = this.lift[qi] + (this.lift[qi + 1] - this.lift[qi]) * qf, tb = Math.tan(this.bank[qi] + (this.bank[qi + 1] - this.bank[qi]) * qf);
    let yRoad = tr.py[qi] + (tr.py[qi + 1] - tr.py[qi]) * qf + lift - out.t * tb;          // the plane of the road, carried past its edge
    if (this.opts.yRoadAt) { const y2 = this.opts.yRoadAt(out.s, yRoad); if (y2 !== null) yRoad = y2; }   // a map's own step in the road (Sakura's drop onto the dam)
    if (this.holes && this.inHole(out.s, out.t)) { out.y = this.terrain ? this.terrain.height(x, z) : yRoad - 8; out.kind = 'dirt'; out.grip = 0.5; out.onRoad = false; out.hole = true; return out; }   // [isl4] the gap: nothing but the crack below
    out.hole = false;
    if (at <= rw) { out.y = yRoad; out.kind = 'road'; out.grip = this.roadGrip; out.onRoad = true; return out; }
    // [td] kerb: same cross-section as the mesh (ramps up from the tarmac, no step to trip on)
    const kw = this.kerbW[sd][i] + (this.kerbW[sd][i + 1] - this.kerbW[sd][i]) * f, d = at - rw, hasK = kw > 0.12;
    if (hasK && d <= kw) { out.y = yRoad + this.kerbY(d, kw); out.kind = 'kerb'; out.grip = GRIP.kerb * this.roadGrip; out.onRoad = true; return out; }
    // shoulder: falls away to the ground over 0.7 m; on the high side of a cambered section it is the embankment top, in the plane of the road
    const top = hasK ? this.kerbY(kw, kw) : 0, k = clamp((hasK ? d - kw : d) / 0.7, 0, 1);   // [float] 0.7 m (was 1.6): the drawn ground stands ~0.25 m under the asphalt's edge there, and a wheel 0.3 m out hung 0.2 m over it
    // [damfix] edgeHang: a wheel out over a sheer edge (Sakura's dam crest) hangs (game.js: the car stands on the wheels still on
    // the edge until its middle goes over and it tips off), with no grip on nothing
    this._sd = sd; if (this.opts.edgeY) { const e = this.opts.edgeY(out.s, d, yRoad, this.track, this.terrain, x, z); if (e !== null) { out.y = e; out.kind = 'concrete'; out.grip = GRIP.concrete * this.roadGrip; out.onRoad = false; if (this.opts.edgeHang && this.opts.edgeHang(out.s, d, yRoad, e)) { out.hole = true; out.grip = 0.02; } return out; } }   // [isl3] a map's own edge profile (the jetty's rounded deck edge)
    // [float] past the shoulder the ground is the drawn ground: the shelf (no lower than 0.35 m under the road) hands over to the
    // terrain between 1.2 and 2.2 m, and on the high side of a cambered section the ground is the embankment as buildVerge()
    // draws it: the road's plane to just past the barrier, then the batter down to the terrain. Both used to carry on for good:
    // the plane on every banked bend's outside (12 m over the slope at 26 m out on Sakura Pass), the shelf on maps without
    // fallOff (32 m over the Coast's cliff foot), and a car out there drove on nothing. holdGround: a map whose ground is its
    // dressing, with the terrain pushed under it (Night City), keeps the shelf.
    const yT = this.terrain ? this.terrain.height(x, z) : yRoad, shelf = Math.max(yT, yRoad - 0.35), far = this.terrain && !this.opts.holdGround ? clamp((d - 1.2) / 1, 0, 1) : 0;
    const low = shelf + (yT - shelf) * far, high = out.t * tb < 0 ? clamp((lift - 0.01) / 0.04, 0, 1) : 0;   // (buildVerge draws from 0.015 m of lift)
    let yV = yRoad;
    if (high > 0 && this.terrain && !this.opts.holdGround) { const u = d - this.ro[i] - (this.opts.barrier === 'guardrail' ? 0.75 : 1); if (u > 0) yV = Math.max(low, yRoad - Math.abs(tb) * u - Math.min(u, 0.18) - Math.max(0, u - 0.18) / 0.8); }
    out.y = yRoad + top * (1 - k) + (low + (yV - low) * high - yRoad) * k; out.kind = this.shoulderKind; out.grip = this.shoulderGrip; out.onRoad = false;
    if (this.lip && !hasK) { const u = (d - this.lip.at) / this.lip.w; if (u > 0 && u < 1 && this.lipOn(i, sd)) { out.y += this.lipY(u); out.kind = 'concrete'; out.grip = GRIP.concrete * this.roadGrip; } }   // [isl4] the edge lip
    return out;
  }
  // calls cb(ax, az, bx, bz, nx, nz) for barrier segments near sample i (normal points to the road)
  segments(i, cb, span = 5) {
    if (!this.rails[0]) return;
    const tr = this.track, a0 = Math.max(this.iMin ?? 0, i - span), a1 = Math.min((this.iMax ?? this.n - 1) - 1, i + span);
    for (let sd = 0; sd < 2; sd++) {
      const R = this.rails[sd], sgn = sd ? -1 : 1, open = this.railOpen && this.railOpen[sd], curb = this.railCurb && this.railCurb[sd], hop = this.railHop && this.railHop[sd];   // left rail's inward normal is +right
      for (let k = a0; k <= a1; k++) {
        if (open && (open[k] || open[k + 1])) continue;            // [sak] an open edge: nothing to hit
        const ax = R[k * 2], az = R[k * 2 + 1], bx = R[k * 2 + 2], bz = R[k * 2 + 3];
        const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
        cb(ax, az, bx, bz, sgn * -dz / l, sgn * dx / l, curb ? curb[k] & curb[k + 1] : 0, hop ? hop[k] & hop[k + 1] : 0);   // [hitbox] 7th: a kerbstone, not a wall; [isl-tube] 8th: a low deck curb a fast car goes over (game.js hopOver)
      }
    }
    for (const c of this.caps) cb(c.ax, c.az, c.bx, c.bz, c.nx, c.nz);
  }
  // [brgwall] a structure's own edge is the collision line: samples i0..i1 on the given sides (0 left, 1 right) get their barrier
  // line at tOf(i) metres from the centre line, and are closed (railOpen cleared). The car's outline then meets the drawn curb,
  // wheel guard or railing face like a wall (game.js barriers), instead of a wheel riding up a low curb and the car rolling over
  // it, or a line half a metre off the drawn railing. Neighbouring samples join it with one straight segment: no gap at the ends.
  // [isl-tube] o.hop: the edge is a low curb (a deck's timber curb, a jetty's wheel guard): a wall to a car that meets it gently,
  // ridden over by one that hits it hard and fast (game.js hopOver; the curb's own profile is in the car's ground)
  wallLine(i0, i1, tOf, sides = [0, 1], o = {}) {
    if (!this.rails || !this.rails[0]) return;
    if (o.hop && !this.railHop) this.railHop = [new Uint8Array(this.n), new Uint8Array(this.n)];
    const p = {};
    for (const sd of sides) for (let i = Math.max(0, i0); i <= Math.min(this.n - 1, i1); i++) {
      // [hitbox] where the road's own barrier is drawn and stands nearer the road than the structure's edge (a guardrail running
      // on into a jetty's walkway), the barrier is what the car meets: the line stays on it (it went 0.6 m out to the wheel guard
      // behind the drawn rail, and the car drove through the end of the guardrail)
      if (this.railVis && this.railVis[sd][i] && !(this.railOpen && this.railOpen[sd][i])) { const c = this.pt(i, 0, 0, {}), now = Math.hypot(this.rails[sd][i * 2] - c.x, this.rails[sd][i * 2 + 1] - c.z); if (now < tOf(i) - 0.05) continue; }
      this.pt(i, (sd ? 1 : -1) * tOf(i), 0, p); this.rails[sd][i * 2] = p.x; this.rails[sd][i * 2 + 1] = p.z;
      (this.railWall || (this.railWall = [new Uint8Array(this.n), new Uint8Array(this.n)]))[sd][i] = 1;   // [hitbox] a structure's drawn face: an edge opened later around it leaves it closed
      if (this.railHop) this.railHop[sd][i] = o.hop ? 1 : 0;   // [isl-tube]
      if (this.railOpen) this.railOpen[sd][i] = 0;
    }
  }
  // [brgwall] a bridge deck's flat top out to tMax metres from the centre line (to the parapet and under it), between s0 and s1:
  // the car's ground there is the deck in the road's plane, not the shoulder's fall-away (which sank the outer wheels into the
  // drawn deck and rolled the car ~10 deg against the parapet, and over a gorge was a hole down to the valley floor)
  deckEdge(s0, s1, tMax) {
    const prev = this.opts.edgeY, tr = this.track;
    this.opts.edgeY = (s, d, yRoad, trk, T, x, z) => (s >= s0 && s <= s1 && tr.val('rw', s) + d < tMax ? yRoad : prev ? prev(s, d, yRoad, trk, T, x, z) : null);
  }
  // [float] opts.deckMargins: [[s0, s1, side]] stretches where nothing was drawn between the asphalt and the barrier (a bridge or a
  // road cut into a cliff whose ground lies far below: the guardrail's posts stood in the air and a wheel past the edge line rode
  // on nothing; found by dev/margin_scan.js). A concrete deck edge fills it: flush with the road out to just past the barrier,
  // with a fascia and a soffit, and it is the car's ground (deckEdge). Called after the dressing (world.js): the barrier lines are
  // final by then.
  buildDeckMargins() {
    const L = this.opts.deckMargins; if (!L || !this.rails || !this.rails[0]) return 0;
    const ds = this.ds, pos = [], uv = [], idx = [], p = {}, c = {}; let n = 0;
    const edge = this.deckOut = [new Float32Array(this.n), new Float32Array(this.n)];
    for (const [s0, s1, sd] of L) {
      const k = sd < 0 ? 0 : 1, R = this.rails[k], i0 = Math.max(0, Math.round((s0 - 3) / ds)), i1 = Math.min(this.n - 1, Math.round((s1 + 3) / ds)); let prev = -1;
      for (let i = i0; i <= i1; i++) {
        this.pt(i, 0, 0, c); const rw = this.rw[i], drawn = this.railVis && this.railVis[k][i];
        const t = Math.max(rw + 0.1, Math.min(rw + 4, Math.hypot(R[i * 2] - c.x, R[i * 2 + 1] - c.z) + (drawn ? 0.4 : 0.12))), a = pos.length / 3; edge[k][i] = t - rw;
        let run = 0, lt = rw, ly = 0;
        for (const [q, dy] of [[rw - 0.05, -0.012], [t, -0.012], [t, -0.5], [rw - 0.6, -0.62]]) { this.pt(i, sd * q, 0, p); run += Math.hypot(q - lt, dy - ly); lt = q; ly = dy; pos.push(p.x, p.y + dy, p.z); uv.push(i * ds / 3, run / 3); }
        if (prev >= 0) for (let j = 0; j < 3; j++) { const v0 = prev + j, v1 = v0 + 1, v2 = a + j, v3 = v2 + 1; if (sd < 0) idx.push(v0, v2, v1, v1, v2, v3); else idx.push(v0, v1, v2, v1, v3, v2); }
        prev = a;
      }
      n++;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3)); g.setIndex(idx);
    const flat = g.toNonIndexed(); flat.computeVertexNormals(); g.dispose();   // hard edges
    const T = this.opts.tex || {}, m = this.deckMat || stdMat(T.concrete, { color: T.concrete ? 0xa8a59c : 0x8e8c86, roughness: T.concrete ? 1 : 0.88 }); if (!this.deckMat) m.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(flat, m); mesh.receiveShadow = mesh.castShadow = true; mesh.name = 'deck-margin'; this.group.add(mesh); this.deckMesh = mesh;
    const prevY = this.opts.edgeY; this.opts.edgeY = (s, d, yRoad, ...r) => { const i = Math.round(s / ds), k = this._sd ? 1 : 0; return i >= 0 && i < this.n && edge[k][i] > 0 && d < edge[k][i] ? yRoad : prevY ? prevY(s, d, yRoad, ...r) : null; };
    return n;
  }
  // [td] closed circuits: fold a distance back into the lap once it is 8 m past the line (hysteresis, so it cannot flutter).
  // Returns s unchanged on an open road. Positions do not move when s wraps: the arrays overlap exactly.
  wrapS(s) { if (!this.loop) return s; const L = this.lapLength; return s >= this.sLine + L + 8 ? s - L : s < this.sLine - 8 ? s + L : s; }
  // metres driven since the start/finish line: 0..lapLength on a circuit, distance from the start line on an open road
  lapS(s) { const d = s - this.sLine; if (!this.loop) return d; const L = this.lapLength; return ((d % L) + L) % L; }
  startPose(out = {}) { const tr = this.track, s = this.sStart; out.x = tr.x(s); out.z = tr.z(s); out.h = tr.heading(s); out.s = s; return out; }
  pose(s, t = 0, out = {}) { const tr = this.track, h = tr.heading(s); out.x = tr.x(s) - Math.cos(h) * t; out.z = tr.z(s) + Math.sin(h) * t; out.h = h; out.s = s; return out; }
  dispose() { this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); if (this.group.parent) this.group.parent.remove(this.group); }
}

// [curb] the curb's paint, normal and roughness maps: 10 m of curb across the tile (u), the curb's width (v: 0 at the tarmac,
// 1 at the back edge). Canvas-built once per colour pair.
const _kerbTex = new Map();
function kerbTextures(KC) {
  const k = KC.join(','); if (_kerbTex.has(k)) return _kerbTex.get(k);
  const Wd = 2048, Hd = 256, N = Wd * Hd, PX = Wd / 10;                    // 204.8 px per metre along, ~1 cm across
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // value noise (tileable along u)
  const vnoise = (cellU, cellV) => { const gu = Math.ceil(Wd / cellU), gv = Math.ceil(Hd / cellV) + 1, gr = new Float32Array(gu * gv).map(rnd); return (x, y) => { const fx = x / cellU, fy = y / cellV, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), a = (i, j) => gr[(((i % gu) + gu) % gu) + Math.min(gv - 1, j) * gu]; return (a(x0, y0) * (1 - sx) + a(x0 + 1, y0) * sx) * (1 - sy) + (a(x0, y0 + 1) * (1 - sx) + a(x0 + 1, y0 + 1) * sx) * sy; }; };
  const n1 = vnoise(64, 32), n2 = vnoise(16, 10), n3 = vnoise(6, 5), nR = vnoise(256, 30), nD = vnoise(40, 30), nG = vnoise(128, 64);
  const cA = new THREE.Color(KC[0]), cB = new THREE.Color(KC[1]); cA.convertLinearToSRGB(); cB.convertLinearToSRGB();
  const col = new Uint8ClampedArray(N * 4), hgt = new Float32Array(N), rough = new Uint8ClampedArray(N * 4);
  const blockW = 1.25 * PX, wearOf = Array.from({ length: 8 }, () => 0.25 + rnd() * 0.5);   // each 1.25 m block its own wear
  for (let y = 0; y < Hd; y++) {
    const v = y / (Hd - 1);
    for (let x = 0; x < Wd; x++) {
      const o = y * Wd + x, blk = Math.floor(x / blockW), inB = x - blk * blockW, red = blk % 2 === 0, base = red ? cA : cB;
      // paint wear: chips where the noise is low, worse along the racing line (v ~0.1-0.5) and at the block's leading edge
      const line = Math.exp(-((v - 0.3) * (v - 0.3)) / 0.04), edge = Math.max(0, 1 - inB / (0.08 * PX)) * 0.25;
      const wn = 0.5 * n1(x, y) + 0.35 * n2(x, y) + 0.15 * n3(x, y), thr = 0.785 - 0.16 * wearOf[blk % 8] * (0.4 + line) - edge;
      const chip = clamp((wn - thr) / 0.025, 0, 1);
      // aggregate: grey-brown stones with dark binder, showing through the chips (and as grain under the paint)
      const g3 = n3(x, y), grain = (rnd() - 0.5) * 0.12, stone = 0.23 + 0.17 * g3 + grain;
      const grime = 0.86 + 0.14 * nG(x, y), sc = grime * (0.95 + grain * 0.5); let r = base.r * sc, gg = base.g * sc, b = base.b * sc;
      r += (stone - r) * chip; gg += (stone * 0.98 - gg) * chip; b += (stone * 0.95 - b) * chip;
      // tire rubber streaked along u on the inner part, dust and grass stains toward the back edge, grime at the foot
      const rub = clamp((nR(x, y) - 0.45) * 1.4, 0, 1) * clamp(nD(x, y) * 1.8 - 0.4, 0, 1) * (0.2 + 0.8 * line) * 0.3, dust = clamp((v - 0.7) / 0.3, 0, 1) * (0.35 + 0.4 * nD(x, y)), foot = clamp((0.06 - v) / 0.06, 0, 1) * 0.5;
      r = r * (1 - rub) + 0.04 * rub; gg = gg * (1 - rub) + 0.035 * rub; b = b * (1 - rub) + 0.03 * rub;
      r += (0.36 - r) * dust; gg += (0.33 - gg) * dust; b += (0.22 - b) * dust;
      r *= 1 - foot; gg *= 1 - foot; b *= 1 - foot;
      col[o * 4] = r * 255; col[o * 4 + 1] = gg * 255; col[o * 4 + 2] = b * 255; col[o * 4 + 3] = 255;
      // height: aggregate relief (more where the paint is gone), a raised paint film
      hgt[o] = 0.55 * g3 + 0.2 * grain - 0.35 * chip + (1 - chip) * 0.15;
      const ro = clamp(0.55 + 0.25 * chip + 0.15 * rub - 0.1 * (1 - chip), 0, 1) * 255; rough[o * 4] = 255; rough[o * 4 + 1] = ro; rough[o * 4 + 2] = 0; rough[o * 4 + 3] = 255;
    }
  }
  const tex = (data, srgb) => { const t = new THREE.DataTexture(data, Wd, Hd, THREE.RGBAFormat); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  // normal maps from the height field: flat (paint over aggregate) and ridged (31 cm sawtooth ridges across the curb: a slow
  // ramp up, a steep face down, as on a rumble curb)
  const normals = (ridge) => {
    const out = new Uint8ClampedArray(N * 4), P = 1.25 * PX / 4;
    const H = (x, y) => { x = (x + Wd) % Wd; y = clamp(y, 0, Hd - 1); let h = hgt[y * Wd + x] * 0.9; if (ridge) { const f = (x % P) / P; h += (f < 0.8 ? f / 0.8 : (1 - f) / 0.2) * 7 * clamp(y / 12, 0, 1); } return h; };
    for (let y = 0; y < Hd; y++) for (let x = 0; x < Wd; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * 0.5, dy = (H(x, y + 1) - H(x, y - 1)) * 0.5, l = Math.hypot(dx, dy, 1), o = (y * Wd + x) * 4;
      out[o] = (-dx / l * 0.5 + 0.5) * 255; out[o + 1] = (-dy / l * 0.5 + 0.5) * 255; out[o + 2] = (1 / l * 0.5 + 0.5) * 255; out[o + 3] = 255;
    }
    return tex(out, false);
  };
  const res = { map: tex(col, true), nFlat: normals(false), nRidge: normals(true), rough: tex(rough, false) };
  _kerbTex.set(k, res); return res;
}

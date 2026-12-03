// DRIFTLINE II — vegetation kit.
//
// Procedural, instancing-friendly flora: every species is one merged geometry per LOD
// (position / normal / color + aWind / aMat) and ONE MeshStandardMaterial patched with
// onBeforeCompile for wind sway, per-vertex-weighted instance tinting, back-light
// translucency and vertex-colour-driven emissive.
//
//   import { floraSpecies, floraUniforms, FLORA_LIST } from './kit/flora.js';
//   const sp = floraSpecies('pine', { seed: 1, variant: 0 });
//   // sp = { lods: [{ geometry, maxDist, tris }, ...], material, height, radius, trunkRadius,
//   //        collide, slope: [min, max], align, tintable, tints, autumnTints, cullDist, variants }
//   floraUniforms.uTime.value = t;
//
// Vertex attributes
//   color : the art (gradients, fake AO, bark). Linear-sRGB.
//   aWind : vec3( trunk-bend amplitude [m], flutter amplitude [m], phase 0..1 )
//   aMat  : vec3( translucency 0..1, instance-tint weight 0..1, emissive strength )
//
// Shader hooks for a chained onBeforeCompile (all edits are `#include <chunk>` + extra lines,
// the include tokens themselves stay in place):
//   vertex   : <common>, <color_vertex> (tint, vFloraMat, floraOrigin), <begin_vertex> (wind)
//   fragment : <common>, <lights_physical_pars_fragment> (RE_Direct wrapper), <color_fragment>,
//              <normal_fragment_begin>, <emissivemap_fragment>, <lights_fragment_begin> (sun back-light)
//   `float floraShade` (fragment global, default 1.0) scales the sun back-light term: multiply your
//   terrain-shadow factor into it anywhere before `#include <lights_fragment_begin>`.

import * as THREE from 'three';
import { RNG, clamp, lerp, smoothstep } from '../../core/noise.js';

const TAU = Math.PI * 2;
const GOLDEN = 2.399963;

// ---------------------------------------------------------------------------------------
// Shared uniforms (lead updates uTime each frame)
// ---------------------------------------------------------------------------------------
export const floraUniforms = {
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector3(0.8, 0.6, 1.0) }, // (dirX, dirZ, strength)
  uGlow: { value: 1.0 },                              // global multiplier for emissive flora
};

// ---------------------------------------------------------------------------------------
// tiny vector + colour helpers (plain arrays)
// ---------------------------------------------------------------------------------------
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vscale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vmad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vnorm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const vlerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const UP = [0, 1, 0];

const _c = new THREE.Color();
/** sRGB hex -> linear rgb array */
const col = (hex) => { _c.setHex(hex); return [_c.r, _c.g, _c.b]; };
const mix = vlerp;
const mul = vscale;
/** piecewise-linear colour ramp: stops = [[t, rgb], ...] sorted by t */
function rampAt(stops, t) {
  if (t <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const a = stops[i - 1], b = stops[i];
      return mix(a[1], b[1], (t - a[0]) / (b[0] - a[0]));
    }
  }
  return stops[stops.length - 1][1];
}
function frame(D) {
  const U = vnorm(vcross(D, Math.abs(D[1]) < 0.9 ? UP : [1, 0, 0]));
  return [U, vcross(D, U)];
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ---------------------------------------------------------------------------------------
// Geometry builder
// ---------------------------------------------------------------------------------------
class Builder {
  constructor() {
    this.P = []; this.N = []; this.C = []; this.W = []; this.M = []; this.I = [];
    this.n = 0;
    this.flutter = 0; this.phase = 0; this.trans = 0; this.tint = 0; this.glow = 0;
  }
  set(o) { for (const k in o) this[k] = o[k]; return this; }
  v(p, nrm, c, fl = this.flutter, glow = this.glow) {
    const l = Math.hypot(nrm[0], nrm[1], nrm[2]) || 1;
    this.P.push(p[0], p[1], p[2]);
    this.N.push(nrm[0] / l, nrm[1] / l, nrm[2] / l);
    this.C.push(c[0], c[1], c[2]);
    this.W.push(0, fl, this.phase);
    this.M.push(this.trans, this.tint, glow);
    return this.n++;
  }
  /** triangle, wound so the geometric normal agrees with `ref` (or with the vertex normals) */
  tri(a, b, c, ref) {
    const P = this.P, N = this.N;
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
    const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az;
    const wx = P[c * 3] - ax, wy = P[c * 3 + 1] - ay, wz = P[c * 3 + 2] - az;
    const gx = uy * wz - uz * wy, gy = uz * wx - ux * wz, gz = ux * wy - uy * wx;
    if (gx * gx + gy * gy + gz * gz < 1e-12) return;
    let rx, ry, rz;
    if (ref) { rx = ref[0]; ry = ref[1]; rz = ref[2]; } else {
      rx = N[a * 3] + N[b * 3] + N[c * 3];
      ry = N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1];
      rz = N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2];
    }
    if (gx * rx + gy * ry + gz * rz < 0) this.I.push(a, c, b); else this.I.push(a, b, c);
  }
  quad(a, b, c, d, ref) { this.tri(a, b, c, ref); this.tri(a, c, d, ref); }
  get tris() { return this.I.length / 3; }
  /** bend: { amp (metres at y = H), H, pow } */
  geometry(bend) {
    const n = this.n, W = this.W, P = this.P;
    for (let i = 0; i < n; i++) {
      const f = clamp(P[i * 3 + 1] / bend.H, 0, 1.2);
      W[i * 3] = bend.amp * Math.pow(f, bend.pow);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('aWind', new THREE.Float32BufferAttribute(this.W, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.M, 3));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.I, 1) : new THREE.Uint16BufferAttribute(this.I, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

// ---------------------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------------------

/** Generalised cylinder along a polyline. radii[k] ~ 0 at an end collapses to a tip.
 *  cf(t, k, j) -> colour.  o: { rib, rot, flutter(t), glow(t) } */
function tube(b, pts, radii, sides, cf, o = {}) {
  const n = pts.length, rings = [];
  let U = null;
  for (let k = 0; k < n; k++) {
    const T = vnorm(vsub(pts[Math.min(n - 1, k + 1)], pts[Math.max(0, k - 1)]));
    if (!U) U = vnorm(vcross(T, Math.abs(T[1]) < 0.9 ? UP : [1, 0, 0]));
    else U = vnorm(vmad(U, T, -vdot(U, T)));
    const V = vcross(T, U);
    const t = k / (n - 1), r = radii[k];
    const fl = o.flutter ? o.flutter(t) : b.flutter;
    const gl = o.glow ? o.glow(t) : b.glow;
    if (r < 1e-4) { rings.push([b.v(pts[k], k === 0 ? vscale(T, -1) : T, cf(t, k, 0), fl, gl)]); continue; }
    const ring = [];
    for (let j = 0; j < sides; j++) {
      const a = (o.rot || 0) + (j / sides) * TAU;
      const rr = r * (o.rib && (j & 1) ? 1 - o.rib : 1);
      const ca = Math.cos(a), sa = Math.sin(a);
      const d = [U[0] * ca + V[0] * sa, U[1] * ca + V[1] * sa, U[2] * ca + V[2] * sa];
      ring.push(b.v(vmad(pts[k], d, rr), o.nUp ? vmad(d, UP, o.nUp) : d, cf(t, k, j), fl, gl));
    }
    rings.push(ring);
  }
  for (let k = 0; k < n - 1; k++) {
    const A = rings[k], B = rings[k + 1];
    if (A.length === 1 && B.length === 1) continue;
    for (let j = 0; j < sides; j++) {
      const j1 = (j + 1) % sides;
      if (A.length === 1) b.tri(A[0], B[j], B[j1]);
      else if (B.length === 1) b.tri(A[j], A[j1], B[0]);
      else b.quad(A[j], A[j1], B[j1], B[j]);
    }
  }
  return rings;
}

/** Jagged "star cone": apex + optional mid ring + rim of alternating long/short points.
 *  The cone opens along `axis` (down for conifer boughs).  Returns { mid, rim } point lists. */
function star(b, o) {
  const D = o.axis, [U, V] = frame(D);
  const m = o.n * 2;
  const up = vscale(D, -1);
  const rl = o.rl, ll = o.ll, aj = o.aj;
  const iA = b.v(o.apex, up, o.cf(0, 0), 0);
  const mid = [], rim = [], iM = [], iR = [], E = [];
  const nMid = o.nMid || [0.78, 0.62], nLong = o.nLong || [0.72, 0.7], nShort = o.nShort || [0.55, 0.85];
  for (let j = 0; j < m; j++) {
    const long = !(j & 1);
    const a = o.rot + ((j + (aj ? aj[j % 16] * 0.3 : 0)) / m) * TAU;
    const e = [U[0] * Math.cos(a) + V[0] * Math.sin(a), U[1] * Math.cos(a) + V[1] * Math.sin(a), U[2] * Math.cos(a) + V[2] * Math.sin(a)];
    const as = 1 + (o.asym ? o.asym[1] * Math.cos(a - o.asym[0]) : 0);
    const r = o.R * as * (rl ? rl[j % 16] : 1) * (long ? 1 : o.shortR);
    const l = o.L * (long ? (ll ? ll[j % 16] : 1) : o.shortL);
    const pr = vmad(vmad(o.apex, D, l), e, r);
    E.push(e); rim.push(pr);
    if (o.mid) {
      const pm = vmad(vmad(o.apex, D, l * o.mid[1]), e, r * o.mid[0]);
      mid.push(pm);
      iM.push(b.v(pm, vadd(vscale(e, nMid[0]), vscale(up, nMid[1])), o.cf(1, j), o.flutter * 0.3));
    }
    const nn = long ? nLong : nShort;
    iR.push(b.v(pr, vadd(vscale(e, nn[0]), vscale(up, nn[1])), o.cf(long ? 2 : 3, j), o.flutter * (long ? 1 : 0.6)));
  }
  for (let j = 0; j < m; j++) {
    const j1 = (j + 1) % m;
    const ref = vadd(vadd(E[j], E[j1]), vscale(up, 1.2));
    if (o.mid) {
      b.tri(iA, iM[j], iM[j1], ref);
      // split the quad along the diagonal that touches the short (recessed) point: crisper valleys
      if (j & 1) { b.tri(iM[j], iR[j], iM[j1], ref); b.tri(iR[j], iR[j1], iM[j1], ref); }
      else { b.tri(iM[j], iR[j], iR[j1], ref); b.tri(iM[j], iR[j1], iM[j1], ref); }
    } else b.tri(iA, iR[j], iR[j1], ref);
  }
  return { mid, rim, E, up };
}

// unit blob shapes -------------------------------------------------------------------------
const SHAPES = (() => {
  const S = {};
  const t = (1 + Math.sqrt(5)) / 2;
  S.ico = {
    v: [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(vnorm),
    f: [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]],
  };
  const bipy = (k) => {
    const v = [[0, 1, 0]], f = [];
    for (let i = 0; i < k; i++) { const a = (i / k) * TAU; v.push(vnorm([Math.cos(a), (i & 1 ? 0.22 : -0.12), Math.sin(a)])); }
    v.push([0, -1, 0]);
    for (let i = 0; i < k; i++) { const i1 = (i + 1) % k; f.push([0, 1 + i, 1 + i1], [k + 1, 1 + i, 1 + i1]); }
    return { v, f };
  };
  const drum = (k) => {
    const v = [[0, 1, 0]], f = [];
    for (let i = 0; i < k; i++) { const a = (i / k) * TAU; v.push(vnorm([Math.cos(a), 0.5, Math.sin(a)])); }
    for (let i = 0; i < k; i++) { const a = ((i + 0.5) / k) * TAU; v.push(vnorm([Math.cos(a), -0.42, Math.sin(a)])); }
    v.push([0, -1, 0]);
    for (let i = 0; i < k; i++) {
      const i1 = (i + 1) % k;
      f.push([0, 1 + i, 1 + i1], [1 + i, 1 + k + i, 1 + i1], [1 + i1, 1 + k + i, 1 + k + i1], [2 * k + 1, 1 + k + i, 1 + k + i1]);
    }
    return { v, f };
  };
  S.bipy3 = bipy(3); S.bipy4 = bipy(4); S.bipy5 = bipy(5); S.bipy6 = bipy(6);
  S.drum4 = drum(4); S.drum5 = drum(5);
  return S;
})();

/** Displaced low-poly ellipsoid.  o: { shape, yaw, tilt, disp, seed, nc, nb, flutter, cf(d, p) } */
function blob(b, c, r, o) {
  const S = SHAPES[o.shape || 'ico'];
  const rng = new RNG(o.seed || 1);
  const cy = Math.cos(o.yaw || 0), sy = Math.sin(o.yaw || 0);
  const ct = Math.cos(o.tilt || 0), st = Math.sin(o.tilt || 0);
  const idx = [], dirs = [];
  for (const u of S.v) {
    // tilt about X then yaw about Y
    const y1 = u[1] * ct - u[2] * st, z1 = u[1] * st + u[2] * ct;
    const d = [u[0] * cy + z1 * sy, y1, -u[0] * sy + z1 * cy];
    const s = 1 + (o.disp || 0) * (rng.next() * 2 - 1);
    const p = [c[0] + d[0] * r[0] * s, c[1] + d[1] * r[1] * s, c[2] + d[2] * r[2] * s];
    let nl = vnorm([d[0] / r[0], d[1] / r[1], d[2] / r[2]]);
    if (o.nc && o.nb) nl = vlerp(nl, vnorm(vsub(p, o.nc)), o.nb);
    dirs.push(d);
    idx.push(b.v(p, nl, o.cf(d, p), (o.flutter || 0) * (0.55 + 0.45 * Math.hypot(d[0], d[2]))));
  }
  for (const f of S.f) b.tri(idx[f[0]], idx[f[1]], idx[f[2]], vadd(vadd(dirs[f[0]], dirs[f[1]]), dirs[f[2]]));
}

/** Tapered grass-like blade (double-sided card). segs: 1 = single triangle, 2 = quad + tip, 0 = strap quad */
function blade(b, base, yaw, lean, h, w, c0, c1, c2, o = {}) {
  const dir = [Math.cos(yaw), 0, Math.sin(yaw)], side = [-Math.sin(yaw), 0, Math.cos(yaw)];
  const fl = o.flutter ?? 0.08, segs = o.segs ?? 2, nUp = o.nUp ?? 0.8;
  const ng = vnorm([-dir[0] * h, lean, -dir[2] * h]);           // geometric normal of the leaning blade (faces up/back)
  const nrm = vnorm(vadd(vscale(UP, nUp), vscale(ng, 1 - nUp)));
  const p0 = [base[0], base[1] - 0.12, base[2]];
  const bl = b.v(vmad(p0, side, -w / 2), nrm, c0, 0), br = b.v(vmad(p0, side, w / 2), nrm, c0, 0);
  const tipP = [base[0] + dir[0] * lean, base[1] + h, base[2] + dir[2] * lean];
  if (segs === 1) { b.tri(bl, br, b.v(tipP, nrm, c2, fl), nrm); return; }
  if (segs === 0) {
    const tw = (o.topW ?? 0.3) * w / 2;
    const tl = b.v(vmad(tipP, side, -tw), nrm, c2, fl), tr = b.v(vmad(tipP, side, tw), nrm, c2, fl);
    b.quad(bl, br, tr, tl, nrm); return;
  }
  const mf = o.midAt ?? 0.55, mw = (o.midW ?? 0.7) * w / 2, bow = o.bow ?? 0.4;
  const pm = [base[0] + dir[0] * lean * bow, base[1] + h * mf, base[2] + dir[2] * lean * bow];
  const ml = b.v(vmad(pm, side, -mw), nrm, c1, fl * 0.35), mr = b.v(vmad(pm, side, mw), nrm, c1, fl * 0.35);
  b.quad(bl, br, mr, ml, nrm);
  b.tri(ml, mr, b.v(tipP, nrm, c2, fl), nrm);
}

/** Arched frond along a spine polyline. wf(t) -> half width. o: { v (edge droop ratio), spine (bool), cf(t, edge) , flutter } */
function frond(b, pts, wf, o) {
  const n = pts.length, rows = [];
  for (let k = 0; k < n; k++) {
    const T = vnorm(vsub(pts[Math.min(n - 1, k + 1)], pts[Math.max(0, k - 1)]));
    let S = vcross(T, UP);
    if (vdot(S, S) < 1e-6) S = [1, 0, 0];
    S = vnorm(S);
    const Nn = vnorm(vcross(S, T));
    const t = k / (n - 1), w = wf(t, k), fl = o.flutter * t * t;
    if (k === n - 1 || w < 1e-4) { rows.push([b.v(pts[k], Nn, o.cf(t, 0), fl)]); continue; }
    const drop = (o.v || 0) * w;
    const L = b.v(vmad(vmad(pts[k], S, -w), Nn, -drop), vmad(Nn, S, -0.55), o.cf(t, 1), fl);
    const R = b.v(vmad(vmad(pts[k], S, w), Nn, -drop), vmad(Nn, S, 0.55), o.cf(t, 1), fl);
    if (o.spine) rows.push([L, b.v(pts[k], Nn, o.cf(t, 0), fl), R]); else rows.push([L, R]);
  }
  for (let k = 0; k < n - 1; k++) {
    const A = rows[k], B = rows[k + 1];
    if (A.length === 1 && B.length === 1) continue;
    if (B.length === 1) { for (let i = 0; i < A.length - 1; i++) b.tri(A[i], A[i + 1], B[0]); }
    else if (A.length === 1) { for (let i = 0; i < B.length - 1; i++) b.tri(A[0], B[i], B[i + 1]); }
    else for (let i = 0; i < A.length - 1; i++) b.quad(A[i], A[i + 1], B[i + 1], B[i]);
  }
}

/** Flat-shaded faceted crystal shard. */
function shard(b, base, dir, len, r, sides, cf, o = {}) {
  const [U, V] = frame(dir);
  const rot = o.rot || 0, sh = o.shoulder ?? 0.74;
  const tip = vadd(vmad(base, dir, len), vadd(vscale(U, r * (o.tipOff?.[0] ?? 0)), vscale(V, r * (o.tipOff?.[1] ?? 0))));
  const ringAt = (d, rr) => {
    const out = [];
    for (let j = 0; j < sides; j++) {
      const a = rot + (j / sides) * TAU;
      out.push(vadd(vmad(base, dir, d), vadd(vscale(U, Math.cos(a) * rr), vscale(V, Math.sin(a) * rr))));
    }
    return out;
  };
  const A = ringAt(-0.8, r * 0.82), B = ringAt(len * sh, r);
  const g0 = o.glow?.[0] ?? 0.1, g1 = o.glow?.[1] ?? 0.5, g2 = o.glow?.[2] ?? 1.2;
  for (let j = 0; j < sides; j++) {
    const j1 = (j + 1) % sides;
    const am = ((j + 0.5) / sides) * TAU + rot;
    const out = vadd(vscale(U, Math.cos(am)), vscale(V, Math.sin(am)));
    const fn = vnorm(vcross(vsub(A[j1], A[j]), vsub(B[j], A[j])));
    const n1 = vdot(fn, out) < 0 ? vscale(fn, -1) : fn;
    const a = b.v(A[j], n1, cf(0, j), 0, g0), a1 = b.v(A[j1], n1, cf(0, j), 0, g0);
    const c1 = b.v(B[j1], n1, cf(1, j), 0, g1), c = b.v(B[j], n1, cf(1, j), 0, g1);
    b.quad(a, a1, c1, c, n1);
    const tn0 = vnorm(vcross(vsub(B[j1], B[j]), vsub(tip, B[j])));
    const tn = vdot(tn0, out) < 0 ? vscale(tn0, -1) : tn0;
    b.tri(b.v(B[j], tn, cf(1, j + 1), 0, g1), b.v(B[j1], tn, cf(1, j + 1), 0, g1), b.v(tip, tn, cf(2, j), 0, g2), tn);
  }
}

// ---------------------------------------------------------------------------------------
// Palettes (sRGB hex -> linear).  Tintable foliage uses neutral luminance ramps instead.
// ---------------------------------------------------------------------------------------
const BARK = { dark: col(0x3a2c22), mid: col(0x5e4a39), light: col(0x86705a), grey: col(0x6f675c) };

// luminance-ish foliage ramp with only a mild cool->warm hue drift: multiply by a tint for the real colour
const LEAF_RAMP = [
  [0.0, [0.105, 0.135, 0.185]],
  [0.3, [0.250, 0.295, 0.310]],
  [0.58, [0.540, 0.580, 0.490]],
  [0.82, [0.860, 0.870, 0.690]],
  [1.0, [1.100, 1.050, 0.760]],
];

// ---------------------------------------------------------------------------------------
// Species builders.  Each returns { H, trunkR, emit(lod) -> Builder }.  All randomness is
// drawn up-front so lod0 and lod1 are the same individual.
// ---------------------------------------------------------------------------------------

// --- conifers ---------------------------------------------------------------------------
/** One drooping bough: a sector fan from the trunk with three prongs (or a 2-tri kite for lod1). */
function bough(b, o) {
  const m = o.kite ? 3 : 5, A = o.apex;
  const pick = (arr, j) => (o.kite ? arr[j * 2] : arr[j]);
  const iA = b.v(A, [Math.cos(o.az) * 0.35, 1, Math.sin(o.az) * 0.35], o.cf(0, 0), 0);
  const iM = [], iR = [], E = [], rim = [], mid = [];
  for (let j = 0; j < m; j++) {
    const a = o.az + o.ha * ((j / (m - 1)) * 2 - 1);
    const e = [Math.cos(a), 0, Math.sin(a)];
    const long = o.kite ? true : !(j & 1);
    const r = o.R * pick(o.pat, j), l = o.L * pick(o.lp, j);
    const pr = [A[0] + e[0] * r, A[1] - l, A[2] + e[2] * r];
    E.push(e); rim.push(pr);
    if (!o.kite) {
      const pm = [A[0] + e[0] * r * o.mid[0], A[1] - l * o.mid[1], A[2] + e[2] * r * o.mid[0]];
      mid.push(pm);
      iM.push(b.v(pm, [e[0] * 0.78, 0.62, e[2] * 0.78], o.cf(1, j), o.flutter * 0.3));
    }
    iR.push(b.v(pr, long ? [e[0] * 0.7, 0.72, e[2] * 0.7] : [e[0] * 0.5, 0.86, e[2] * 0.5], o.cf(long ? 2 : 3, j), o.flutter * (long ? 1 : 0.6)));
  }
  for (let j = 0; j < m - 1; j++) {
    const ref = [E[j][0] + E[j + 1][0], 1.2, E[j][2] + E[j + 1][2]];
    if (o.kite) { b.tri(iA, iR[j], iR[j + 1], ref); continue; }
    b.tri(iA, iM[j], iM[j + 1], ref);
    if (j & 1) { b.tri(iM[j], iR[j], iM[j + 1], ref); b.tri(iR[j], iR[j + 1], iM[j + 1], ref); }
    else { b.tri(iM[j], iR[j], iR[j + 1], ref); b.tri(iM[j], iR[j + 1], iM[j + 1], ref); }
  }
  return { rim, mid, E };
}

function conifer(rng, K) {
  const H = K.H * rng.range(0.97, 1.03), R = K.R, c0 = K.crown0 * H, N = K.boughs;
  const leanA = rng.range(0, TAU), leanM = K.lean * H * rng.range(0.4, 1);
  const asymA = rng.range(0, TAU), asym = K.asym * rng.range(0.5, 1);
  const yTop = H * K.topAt;                                       // tip level of the highest boughs / rim of the leader
  const a0 = rng.range(0, TAU);
  const B = [];
  for (let i = 0; i < N; i++) {
    const tt = clamp((i + rng.range(-K.hj, K.hj)) / (N - 1), 0, 1);
    const az = a0 + i * GOLDEN + rng.range(-K.azj, K.azj);
    const r = R * K.profile(tt) * rng.range(1 - K.rvar, 1 + K.rvar) * (1 + asym * Math.cos(az - asymA));
    const q = () => rng.range(0.86, 1.12);
    const pat = [0.84 * q(), K.notch * q(), 1.0 * q(), K.notch * q(), 0.84 * q()];
    const lp = [0.86 * q(), 0.62 * q(), 1.0, 0.62 * q(), 0.86 * q()];
    const yTip = lerp(c0, yTop, tt);
    const L = Math.min(r * K.droop * rng.range(0.85, 1.2) + K.fall * H, H * 0.975 - yTip);
    B.push({ snowy: i % 2 === 0, tt, az, r, ha: K.ha * rng.range(0.85, 1.15) * lerp(1, 1.25, tt), L, yA: yTip + L, pat, lp, cj: rng.range(-1, 1), ph: rng.next(), sj: [rng.next(), rng.next(), rng.next(), rng.next(), rng.next()] });
  }
  const top = { rot: rng.range(0, TAU), rl: Array.from({ length: 16 }, () => rng.range(0.8, 1.15)), ll: Array.from({ length: 16 }, () => rng.range(0.85, 1.15)), aj: Array.from({ length: 16 }, () => rng.range(-1, 1)), ph: rng.next() };
  const axisAt = (y) => { const f = clamp(y / H, 0, 1), m = leanM * f * f; return [Math.cos(leanA) * m, y, Math.sin(leanA) * m]; };
  const C = K.col;
  const emit = (lod) => {
    const b = new Builder();
    const tr = K.trunkR;
    b.set({ trans: 0, tint: 0.35, flutter: 0, glow: 0, phase: 0 });
    const bark = (t, k, j) => mul(mix(C.bark0, C.bark1, clamp(t * 1.4, 0, 1)), 1 - (j & 1) * 0.14);
    if (lod === 0) tube(b, [axisAt(-1.2), axisAt(0.7), axisAt(c0 + (H - c0) * 0.4), axisAt(H * 0.95)], [tr * 1.55, tr, tr * 0.6, 0], 5, bark);
    else if (K.cone1) tube(b, [axisAt(-1.2), axisAt(c0 + (H - c0) * 0.55)], [tr * 1.4, 0], 3, bark);
    else if (!K.noTrunk1) tube(b, [axisAt(-1.2), axisAt(c0 + (H - c0) * 0.4)], [tr * 1.4, tr * 0.6], 3, bark);
    const tone = (tt, cj) => {
      const jt = 1 + cj * 0.09;
      return [mul(mix(C.in0, C.in1, tt), jt), mul(mix(C.mid0, C.mid1, tt), jt), mul(mix(C.tip0, C.tip1, tt), jt)];
    };
    for (const G of B) {
      const [cIn, cMid, cTip] = tone(G.tt, G.cj);
      const cf = (kind, j) => {
        if (lod === 0) return kind === 0 ? cIn : kind === 1 ? cMid : kind === 2 ? mul(cTip, 0.94 + G.sj[j] * 0.14) : mul(mix(cMid, cTip, 0.25), 0.9);
        if (K.snow && G.snowy) return kind === 0 ? C.snow0 : j === 1 ? mix(cMid, cTip, 0.4) : mix(C.snow1, cMid, 0.8);
        return mul(kind === 0 ? mix(cIn, cMid, 0.5) : mix(cMid, cTip, j === 1 ? 0.5 : 0.3), 0.8);
      };
      b.set({ trans: K.trans, tint: 1, phase: G.ph });
      const apex = axisAt(G.yA);
      const s = bough(b, { apex, az: G.az, ha: G.ha, R: G.r, L: G.L, mid: K.mid, pat: G.pat, lp: G.lp, kite: lod === 1, flutter: K.flutter, cf });
      if (K.snow && lod === 0) {
        // snow lying on the bough: a raised fan over the inner part, green prongs poke out underneath
        b.set({ trans: 0.15, tint: 0, phase: G.ph });
        const off = 0.12 + G.r * 0.035;
        const iA = b.v([apex[0], apex[1] + off * 1.5, apex[2]], UP, C.snow0, 0);
        const ring = [];
        for (let j = 0; j < 5; j++) {
          const long = !(j & 1);
          const f = long ? lerp(0.4, 0.8, G.sj[j]) : 0.1;
          const p = vlerp(s.mid[j], s.rim[j], f);
          p[1] += off;
          ring.push(b.v(p, [s.E[j][0] * 0.35, 1, s.E[j][2] * 0.35], long ? C.snow1 : C.snow0, K.flutter * (0.3 + 0.7 * f) * (long ? 1 : 0.6)));
        }
        for (let j = 0; j < 4; j++) b.tri(iA, ring[j], ring[j + 1], UP);
      }
    }
    // leader: small full skirt forming the pointed top
    {
      const [cIn, cMid, cTip] = tone(1, 0.4);
      const snowTop = K.snow;
      b.set({ trans: K.trans, tint: snowTop ? 0.3 : 1, phase: top.ph });
      const Rl = R * K.profile(1) * 1.25, Ll = H - yTop + Rl * 0.3;
      star(b, { apex: axisAt(H), axis: [0, -1, 0], n: lod === 0 && !K.snow ? 4 : K.cone1 ? 2 : 3, R: Rl, L: Ll, rot: top.rot, rl: top.rl, ll: top.ll, aj: top.aj, shortR: 0.62, shortL: 0.7, mid: lod === 0 && !K.snow ? [0.5, 0.55] : null, flutter: K.flutter,
        cf: (kind) => (kind === 0 ? (snowTop ? C.snow0 : mix(cMid, cTip, 0.5)) : kind === 1 ? cMid : kind === 2 ? cTip : (snowTop ? C.snow1 : mix(cMid, cTip, 0.3))) });
    }
    return b;
  };
  return { H, trunkR: K.trunkR, emit };
}

const PINE_COL = {
  bark0: col(0x3b2a20), bark1: col(0x8a5a38),
  in0: col(0x0e2a24), in1: col(0x183f2c), mid0: col(0x1f5132), mid1: col(0x3a7a3a),
  tip0: col(0x4f8e40), tip1: col(0xa6c456),
};
const SPRUCE_COL = {
  bark0: col(0x2e241e), bark1: col(0x5a4636),
  in0: col(0x0a2428), in1: col(0x103234), mid0: col(0x124440), mid1: col(0x1f6252),
  tip0: col(0x2c7868), tip1: col(0x6fb088),
};
const SNOW_COL = {
  bark0: col(0x2a2320), bark1: col(0x4d4038),
  in0: col(0x081d1e), in1: col(0x0d2a28), mid0: col(0x123833), mid1: col(0x1b4e40),
  tip0: col(0x275f4c), tip1: col(0x438562),
  snow0: col(0xf4f8ff), snow1: col(0xc4d6ee),
};
const pineProfile = (t) => lerp(0.72, 1, smoothstep(0, 0.3, t)) * (1 - 0.84 * Math.pow(t, 1.25));
const spruceProfile = (t) => Math.pow(1 - t, 1.1) * 0.88 + 0.12;
const PINE_BASE = { cone1: true, boughs: 20, ha: 1.12, droop: 0.4, fall: 0.045, topAt: 0.86, notch: 0.5, mid: [0.46, 0.6], hj: 0.7, azj: 0.45, rvar: 0.2, lean: 0.03, asym: 0.22, flutter: 0.16, trans: 0.8, trunkR: 0.42, profile: pineProfile, col: PINE_COL };
const PINE = [
  { ...PINE_BASE, H: 28, R: 6.4, crown0: 0.30 },
  { ...PINE_BASE, H: 33, R: 5.8, crown0: 0.38 },
  { ...PINE_BASE, H: 23.5, R: 6.6, crown0: 0.24 },
];
const SPRUCE_BASE = { noTrunk1: true, boughs: 21, ha: 1.36, droop: 0.5, fall: 0.05, topAt: 0.86, notch: 0.68, mid: [0.46, 0.6], hj: 0.4, azj: 0.25, rvar: 0.1, lean: 0.012, asym: 0.08, flutter: 0.11, trans: 0.7, trunkR: 0.34, profile: spruceProfile, col: SPRUCE_COL };
const SPRUCE = [
  { ...SPRUCE_BASE, H: 21, R: 4.5, crown0: 0.07 },
  { ...SPRUCE_BASE, H: 25.5, R: 5.0, crown0: 0.09 },
  { ...SPRUCE_BASE, H: 16.5, R: 4.0, crown0: 0.06, boughs: 20 },
];
const SNOWPINE = SPRUCE.map((s) => ({ ...s, snow: true, col: SNOW_COL, boughs: 18, noTrunk1: false, droop: 0.58, flutter: 0.06, trans: 0.5 }));

// --- blob canopies (broadleaf / birch / bush) -------------------------------------------
// shade 0..1 for a canopy vertex: height in crown, exposure (distance from crown core), blob-local up
function canopyShade(p, d, env) {
  const hN = clamp((p[1] - env.y0) / (env.y1 - env.y0), 0, 1);
  const ex = (p[0] - env.cen[0]) / env.rad[0], ey = (p[1] - env.cen[1]) / env.rad[1], ez = (p[2] - env.cen[2]) / env.rad[2];
  const eN = Math.sqrt(ex * ex + ey * ey + ez * ez);
  const u = d[1] * 0.5 + 0.5;
  return 0.30 * hN + 0.26 * smoothstep(0.45, 1.05, eN) + 0.44 * u * (0.55 + 0.45 * hN);
}
function emitBlobs(b, blobs, env, o) {
  const occl = o.occl || blobs;
  for (const B of blobs) {
    b.set({ trans: o.trans, tint: 1, phase: B.ph, glow: 0 });
    const h = B.hue || 0, hue = [1 + 0.07 * h, 1 + 0.02 * h, 1 - 0.13 * h];
    blob(b, B.c, B.r, {
      shape: B.shape, yaw: B.yaw, tilt: B.tilt, disp: B.disp ?? o.disp, seed: B.seed, nc: env.nc, nb: o.nb, flutter: o.flutter,
      cf: (d, p) => {
        // crevice AO: darken where this vertex sits close to (or inside) a neighbouring lobe
        let m = 9;
        for (const O of occl) {
          if (O === B || O.id === B.id) continue;
          const q = Math.hypot((p[0] - O.c[0]) / O.r[0], (p[1] - O.c[1]) / O.r[1], (p[2] - O.c[2]) / O.r[2]);
          if (q < m) m = q;
        }
        const ao = lerp(o.ao ?? 0.5, 1, smoothstep(0.9, 1.5, m));
        const c = rampAt(o.ramp || LEAF_RAMP, clamp(canopyShade(p, d, env) * B.jit * ao + (o.lift || 0), o.floor || 0, 1));
        return [c[0] * hue[0], c[1] * hue[1], c[2] * hue[2]];
      },
    });
  }
}
let _blobId = 1;
const mkBlob = (rng, c, r, shape, flat = 0.8) => ({ id: _blobId++, c, r: [r, r * flat, r], shape, yaw: rng.range(0, TAU), tilt: rng.range(-0.55, 0.55), seed: rng.int(1, 1e9), ph: rng.next(), jit: rng.range(0.86, 1.12), hue: rng.range(-1, 1) });

function broadleaf(rng, K) {
  const H = K.H * rng.range(0.96, 1.04), R = K.R;
  const j = () => rng.range(-1, 1);
  const y0 = H * K.canopy0, ch = H - y0;
  const forkY = H * K.fork * rng.range(0.92, 1.08);
  const fork = [j() * 0.5, forkY, j() * 0.5];
  const trunkPts = [[0, -1.2, 0], [0, 0.5, 0], [fork[0] * 0.4 + j() * 0.3, forkY * 0.55, fork[2] * 0.4 + j() * 0.3], fork];
  const blobs = [], limbs = [];
  const cc = [fork[0] + j() * R * 0.08, y0 + ch * 0.54, fork[2] + j() * R * 0.08];
  blobs.push({ ...mkBlob(rng, cc, R * 0.62, 'ico'), r: [R * 0.62, ch * 0.47, R * 0.62] });
  limbs.push({ pts: [fork, vlerp(fork, cc, 0.5), cc], r: K.trunkR * 0.55 });
  const a0 = rng.range(0, TAU);
  const lobes = [];
  for (let i = 0; i < K.lobes; i++) {
    const az = a0 + (i + rng.range(-0.25, 0.25)) * TAU / K.lobes;
    const d = R * rng.range(0.5, 0.64), r = R * rng.range(0.37, 0.47);
    const c = [cc[0] + Math.cos(az) * d, y0 + ch * rng.range(0.26, 0.44), cc[2] + Math.sin(az) * d];
    const B = mkBlob(rng, c, r, i & 1 ? 'drum5' : 'ico', 0.82);
    blobs.push(B); lobes.push({ B, az, ext: d + r });
    if (i % 2 === 0 && limbs.length <= K.limbs) {
      const mid = [fork[0] + Math.cos(az) * d * 0.5, lerp(forkY, c[1], 0.4), fork[2] + Math.sin(az) * d * 0.5];
      limbs.push({ pts: [vmad(fork, UP, -0.3), mid, [c[0], c[1] - r * 0.2, c[2]]], r: K.trunkR * 0.5 });
    }
  }
  for (let i = 0; i < K.upper; i++) {
    const az = a0 + 0.9 + (i + rng.range(-0.25, 0.25)) * TAU / K.upper;
    const d = R * rng.range(0.24, 0.38), r = R * rng.range(0.33, 0.41);
    blobs.push(mkBlob(rng, [cc[0] + Math.cos(az) * d, y0 + ch * rng.range(0.64, 0.74), cc[2] + Math.sin(az) * d], r, 'ico', 0.8));
  }
  const env = { cen: [cc[0], y0 + ch * 0.4, cc[2]], rad: [R * 1.02, ch * 0.66, R * 1.02], y0, y1: H, nc: [cc[0], y0 + ch * 0.1, cc[2]] };
  const barkC = (t, k, j2) => mul(mix(K.bark0, K.bark1, clamp(t, 0, 1)), 1 - (j2 & 1) * 0.12);
  lobes.sort((a, c) => c.ext - a.ext);
  const emit = (lod) => {
    const b = new Builder();
    b.set({ trans: 0, tint: 0, flutter: 0, glow: 0, phase: 0 });
    const tr = K.trunkR;
    if (lod === 0) {
      tube(b, trunkPts, [tr * 1.6, tr, tr * 0.82, tr * 0.7], 6, barkC);
      for (const L of limbs) tube(b, L.pts, [L.r * 1.15, L.r * 0.8, L.r * 0.4], 4, (t, k, j2) => barkC(0.6 + t * 0.4, k, j2));
      emitBlobs(b, blobs, env, { trans: K.trans, nb: K.nb, flutter: K.flutter, disp: 0.15 });
    } else {
      tube(b, [[0, -1.2, 0], vlerp(fork, cc, 0.35)], [tr * 1.5, tr * 0.7], 3, barkC);
      // three overlapping lobes: crown top + the two most protruding side lobes (pushed apart)
      const L0 = lobes[0], L1 = lobes.slice(1).sort((a, c) => Math.cos(a.az - L0.az) - Math.cos(c.az - L0.az))[0];
      const side = (L, shape) => ({ ...L.B, shape, c: [cc[0] + Math.cos(L.az) * R * 0.4, y0 + ch * 0.36, cc[2] + Math.sin(L.az) * R * 0.4], r: [R * 0.6, ch * 0.34, R * 0.6], disp: 0.16 });
      emitBlobs(b, [
        { ...blobs[0], shape: 'drum4', c: [cc[0], y0 + ch * 0.62, cc[2]], r: [R * 0.68, ch * 0.4, R * 0.68], disp: 0.16, hue: 0, jit: 1 },
        side(L0, 'drum4'), side(L1, 'bipy5'),
      ], env, { trans: K.trans, nb: K.nb, flutter: K.flutter, lift: K.lift1 ?? -0.04, ao: 0.6, floor: 0.2 });
    }
    return b;
  };
  return { H, trunkR: K.trunkR, emit };
}
const BROAD_BASE = { fork: 0.27, canopy0: 0.36, lobes: 6, upper: 3, limbs: 3, trunkR: 0.46, trans: 0.9, nb: 0.45, flutter: 0.16, bark0: col(0x33271f), bark1: col(0x6b5846) };
const BROADLEAF = [
  { ...BROAD_BASE, H: 17.5, R: 6.0 },
  { ...BROAD_BASE, H: 19.5, R: 5.4, fork: 0.32, canopy0: 0.42 },
  { ...BROAD_BASE, H: 15.5, R: 6.6, fork: 0.24, canopy0: 0.33, lobes: 7, upper: 2 },
];

function birch(rng, K) {
  const H = K.H * rng.range(0.96, 1.04), R = K.R;
  const j = () => rng.range(-1, 1);
  const bend = [j() * H * 0.03, j() * H * 0.03];
  const yEnd = H * 0.9;
  const axisT = (t) => { const s = Math.sin(t * Math.PI * 0.9); return [bend[0] * s + bend[1] * t * t * 0.6, -1.2 + (yEnd + 1.2) * t, bend[1] * s - bend[0] * t * t * 0.6]; };
  const axisY = (y) => axisT((y + 1.2) / (yEnd + 1.2));
  const N = 7, trunkPts = [], marks = [];
  for (let i = 0; i < N; i++) trunkPts.push(axisT(i / (N - 1)));
  for (let i = 0; i < N * 5; i++) marks.push(rng.next());
  const y0 = H * K.canopy0;
  const blobs = [], twigs = [];
  const ch = H - y0;
  // three main masses stepping up the trunk on alternating sides ...
  const a0 = rng.range(0, TAU);
  const mains = [[0.3, 0.6, 0.24], [0.6, 0.54, 0.18], [0.86, 0.42, 0.0]];
  mains.forEach(([f, rf, sf], i) => {
    const r = R * rf * rng.range(0.92, 1.08), cy = y0 + ch * f;
    const p = axisY(Math.min(cy, yEnd)), az = a0 + i * 2.6;
    blobs.push(mkBlob(rng, [p[0] + Math.cos(az) * R * sf, cy, p[2] + Math.sin(az) * R * sf], r, 'ico', i === 2 ? 1.2 : 1.05));
  });
  // ... plus small drooping tufts around them for an airy, broken outline
  const nS = K.blobs - 3;
  for (let i = 0; i < nS; i++) {
    const f = (i + rng.range(0.1, 0.9)) / nS;
    const r = R * lerp(0.4, 0.28, f) * rng.range(0.85, 1.15);
    const cy = y0 + ch * lerp(0.0, 0.8, f);
    const p = axisY(Math.min(cy, yEnd)), az = a0 + 1.3 + i * GOLDEN + rng.range(-0.3, 0.3);
    const spread = R * lerp(0.82, 0.42, f) * rng.range(0.8, 1.05) * (i === 0 ? 1.25 : 1);
    const c = [p[0] + Math.cos(az) * spread, cy, p[2] + Math.sin(az) * spread];
    blobs.push(mkBlob(rng, c, r, 'drum4', 1.1));
    twigs.push({ pts: [axisY(Math.min(cy + 1.4, yEnd)), [c[0], c[1] + r * 0.4, c[2]]], r: 0.08 });
  }
  const nB = blobs.length;
  const top = H;
  const env = { cen: [0, lerp(y0, top, 0.5), 0], rad: [R * 1.05, (top - y0) * 0.58, R * 1.05], y0, y1: top, nc: [0, lerp(y0, top, 0.3), 0] };
  const white = col(0xe9e5da), grey = col(0xb9b3a6), mark = col(0x2b2724), base = col(0x4a433b);
  const barkC = (t, k, j2) => {
    if (k <= 1) return mix(base, grey, k * 0.6);
    if (marks[(k * 5 + j2) % marks.length] < 0.3) return mark;
    return mix(white, grey, (j2 & 1) * 0.5 + (marks[(k * 3 + j2) % marks.length] - 0.5) * 0.4);
  };
  const emit = (lod) => {
    const b = new Builder();
    b.set({ trans: 0, tint: 0, flutter: 0, glow: 0, phase: 0 });
    const tr = K.trunkR;
    if (lod === 0) {
      tube(b, trunkPts, trunkPts.map((_, i) => (i === 0 ? tr * 1.5 : i === N - 1 ? 0 : tr * lerp(1, 0.3, i / (N - 1)))), 5, barkC);
      for (const T of twigs) tube(b, T.pts, [T.r, 0], 3, () => grey);
      emitBlobs(b, blobs, env, { trans: K.trans, nb: 0.3, flutter: K.flutter, disp: 0.16, lift: 0.03 });
    } else {
      tube(b, [trunkPts[0], trunkPts[N - 2]], [tr * 1.4, tr * 0.5], 3, () => mix(white, grey, 0.45));
      const B0 = blobs[0];
      emitBlobs(b, [
        { ...blobs[1], shape: 'ico', c: [0, lerp(y0, top, 0.58), 0], r: [R * 0.62, (top - y0) * 0.44, R * 0.62], disp: 0.22, hue: 0, jit: 1 },
        { ...B0, shape: 'drum4', r: vscale(B0.r, 1.2) },
      ], env, { trans: K.trans, nb: 0.3, flutter: K.flutter, disp: 0.12, lift: 0.0, floor: 0.2, ao: 0.75 });
    }
    return b;
  };
  return { H, trunkR: K.trunkR, emit };
}
const BIRCH_BASE = { canopy0: 0.36, blobs: 11, trunkR: 0.2, trans: 1.0, flutter: 0.22 };
const BIRCH = [
  { ...BIRCH_BASE, H: 15, R: 3.2 },
  { ...BIRCH_BASE, H: 17.5, R: 3.0, canopy0: 0.42 },
  { ...BIRCH_BASE, H: 12.5, R: 3.5, canopy0: 0.32, blobs: 10 },
];

function bush(rng, K) {
  const H = K.H * rng.range(0.94, 1.06), R = K.R;
  const blobs = [];
  const mr = R * 0.74;
  blobs.push({ ...mkBlob(rng, [rng.range(-0.2, 0.2), H * 0.5, rng.range(-0.2, 0.2)], mr, 'ico'), r: [mr, H * 0.52, mr] });
  const a0 = rng.range(0, TAU);
  for (let i = 0; i < K.n; i++) {
    const az = a0 + (i + rng.range(-0.25, 0.25)) * TAU / K.n;
    const r = R * rng.range(0.46, 0.6), d = R * rng.range(0.42, 0.56);
    const B = mkBlob(rng, [Math.cos(az) * d, H * rng.range(0.24, 0.4), Math.sin(az) * d], r, i < K.drums ? 'drum4' : 'bipy5');
    B.r[1] = Math.min(r * 0.85, H * 0.42);
    blobs.push(B);
  }
  const env = { cen: [0, H * 0.3, 0], rad: [R * 1.05, H * 0.75, R * 1.05], y0: 0, y1: H, nc: [0, -H * 0.25, 0] };
  const emit = (lod) => {
    const b = new Builder();
    if (lod === 0) emitBlobs(b, blobs, env, { trans: K.trans, nb: 0.5, flutter: K.flutter, disp: 0.16 });
    else emitBlobs(b, [{ ...blobs[0], shape: 'drum4', c: [0, H * 0.4, 0], r: [R * 0.98, H * 0.62, R * 0.98], disp: 0.2 }], env, { trans: K.trans, nb: 0.5, flutter: K.flutter, lift: -0.02, floor: 0.18 });
    return b;
  };
  return { H, trunkR: 0.12, emit };
}
const BUSH = [
  { H: 2.6, R: 2.0, n: 3, drums: 3, trans: 0.85, flutter: 0.07 },
  { H: 3.7, R: 2.3, n: 3, drums: 3, trans: 0.85, flutter: 0.08 },
  { H: 2.1, R: 2.5, n: 4, drums: 2, trans: 0.85, flutter: 0.06 },
];

// --- scrub (dry sage) -------------------------------------------------------------------
const SAGE_RAMP = [
  [0.0, col(0x3d4636)], [0.4, col(0x6f7a5e)], [0.75, col(0xa3ab85)], [1.0, col(0xd3d4ad)],
];
function scrub(rng, K) {
  const H = K.H * rng.range(0.92, 1.08), R = K.R;
  const blobs = [], twigs = [];
  const a0 = rng.range(0, TAU);
  blobs.push({ ...mkBlob(rng, [0, H * 0.34, 0], R * 0.74, 'ico'), r: [R * 0.74, H * 0.5, R * 0.74] });
  for (let i = 0; i < 2; i++) {
    const az = a0 + i * 2.7 + rng.range(-0.4, 0.4), d = R * rng.range(0.42, 0.58), r = R * rng.range(0.42, 0.54);
    blobs.push({ ...mkBlob(rng, [Math.cos(az) * d, H * rng.range(0.18, 0.3), Math.sin(az) * d], r, 'drum4'), r: [r, H * rng.range(0.3, 0.4), r] });
  }
  for (let i = 0; i < 9; i++) {
    const yaw = a0 + i * GOLDEN, d = R * Math.sqrt((i + 0.5) / 9) * 0.7;
    twigs.push({ yaw, d, lean: R * rng.range(0.1, 0.4), h: H * rng.range(0.5, 0.78), w: rng.range(0.22, 0.34), ph: rng.next() });
  }
  const env = { cen: [0, H * 0.25, 0], rad: [R, H * 0.8, R], y0: 0, y1: H * 0.85, nc: [0, -H * 0.4, 0] };
  const twig0 = SAGE_RAMP[1][1], twig1 = col(0xe0dfb8);
  const emit = (lod) => {
    const b = new Builder();
    if (lod === 0) {
      emitBlobs(b, blobs, env, { trans: 0.5, nb: 0.55, flutter: 0.04, disp: 0.22, ramp: SAGE_RAMP, ao: 0.6 });
      for (const T of twigs) {
        b.set({ trans: 0.5, tint: 1, phase: T.ph, glow: 0 });
        const base = [Math.cos(T.yaw) * T.d, H * 0.42 * (1 - (T.d / R) * 0.6), Math.sin(T.yaw) * T.d];
        blade(b, base, T.yaw, T.lean, T.h, T.w, twig0, twig0, twig1, { segs: 1, flutter: 0.07, nUp: 0.7 });
      }
    } else {
      emitBlobs(b, [{ ...blobs[0], shape: 'drum4', c: [0, H * 0.3, 0], r: [R * 0.98, H * 0.62, R * 0.98], disp: 0.22 }], env, { trans: 0.5, nb: 0.55, flutter: 0.04, ramp: SAGE_RAMP, lift: 0.04, floor: 0.15 });
    }
    return b;
  };
  return { H, trunkR: 0.1, emit };
}
const SCRUB = [{ H: 1.4, R: 1.3 }, { H: 1.9, R: 1.5 }, { H: 1.1, R: 1.6 }];

// --- ground cover -----------------------------------------------------------------------
function tuft(rng, K) {
  const H = K.H * rng.range(0.92, 1.08);
  const blades = [];
  const a0 = rng.range(0, TAU);
  for (let i = 0; i < K.n; i++) {
    const big = i < K.big;
    const yaw = a0 + i * (TAU / K.n) * 1.0 + rng.range(-0.5, 0.5) + (big ? 0 : 0.6);
    blades.push({ yaw, d: K.spread * rng.range(0.1, 1), lean: H * K.lean * rng.range(0.5, 1.3), h: H * (big ? rng.range(0.75, 1.0) : rng.range(0.45, 0.7)), w: K.w * rng.range(0.8, 1.2), segs: big ? 2 : 1, ph: rng.next(), cj: rng.range(0.9, 1.1) });
  }
  const emit = () => {
    const b = new Builder();
    for (const B of blades) {
      b.set({ trans: K.trans, tint: 1, phase: B.ph, glow: 0 });
      blade(b, [Math.cos(B.yaw) * B.d, 0, Math.sin(B.yaw) * B.d], B.yaw, B.lean, B.h, B.w, mul(K.c0, B.cj), mul(K.c1, B.cj), mul(K.c2, B.cj), { segs: B.segs, flutter: K.flutter, nUp: K.nUp, bow: K.bow, midW: K.midW });
    }
    return b;
  };
  return { H, trunkR: 0, emit };
}
const GRASS = [0, 1, 2].map((i) => ({ H: [0.8, 0.95, 0.65][i], n: 6, big: 4, spread: 0.36, lean: 0.6, w: 0.32, trans: 0.9, flutter: 0.1, nUp: 0.86, bow: 0.3, midW: 0.72, c0: col(0x2e5a23), c1: col(0x5b9335), c2: col(0xb5cf5c) }));
const DRYGRASS = [0, 1, 2].map((i) => ({ H: [1.0, 1.25, 0.8][i], n: 6, big: 4, spread: 0.16, lean: 0.4, w: 0.2, trans: 0.9, flutter: 0.12, nUp: 0.86, bow: 0.42, midW: 0.6, c0: col(0x7a6332), c1: col(0xc9a24c), c2: col(0xf2deA0) }));

function fern(rng, K) {
  const H = K.H * rng.range(0.92, 1.08);
  const fr = [];
  const a0 = rng.range(0, TAU);
  for (let i = 0; i < 7; i++) fr.push({ yaw: a0 + i * (TAU / 7) + rng.range(-0.3, 0.3), len: K.R * rng.range(0.8, 1.15), rise: H * rng.range(0.75, 1.05) * (i % 2 ? 0.7 : 1), w: K.w * rng.range(0.85, 1.15), ph: rng.next(), cj: rng.range(0.88, 1.1) });
  const c0 = col(0x1e4a26), c1 = col(0x3f8a3a), c2 = col(0x9fd060);
  const emit = () => {
    const b = new Builder();
    for (const F of fr) {
      b.set({ trans: 0.9, tint: 1, phase: F.ph, glow: 0 });
      const d = [Math.cos(F.yaw), 0, Math.sin(F.yaw)], s = [-d[2], 0, d[0]];
      const base = [d[0] * 0.05, -0.1, d[2] * 0.05];
      const mid = [d[0] * F.len * 0.55, F.rise, d[2] * F.len * 0.55];
      const tip = [d[0] * F.len, F.rise * 0.45, d[2] * F.len];
      const n0 = vnorm([-d[0] * 0.3, 1, -d[2] * 0.3]), n1 = vnorm([d[0] * 0.4, 1, d[2] * 0.4]);
      const iB = b.v(base, n0, mul(c0, F.cj), 0);
      const iL = b.v(vmad(mid, s, -F.w), vmad(n0, s, -0.3), mul(c1, F.cj), 0.04), iR = b.v(vmad(mid, s, F.w), vmad(n0, s, 0.3), mul(c1, F.cj), 0.04);
      const iT = b.v(tip, n1, mul(c2, F.cj), 0.1);
      b.tri(iB, iL, iR, UP); b.tri(iL, iR, iT, UP);
    }
    return b;
  };
  return { H, trunkR: 0, emit };
}
const FERN = [{ H: 0.85, R: 1.1, w: 0.3 }, { H: 1.05, R: 1.3, w: 0.34 }, { H: 0.7, R: 1.0, w: 0.28 }];

function reed(rng, K) {
  const H = K.H * rng.range(0.94, 1.06);
  const leaves = [], cats = [];
  const a0 = rng.range(0, TAU);
  for (let i = 0; i < 3; i++) leaves.push({ yaw: a0 + i * 2.1 + rng.range(-0.4, 0.4), d: rng.range(0.05, 0.3), lean: H * rng.range(0.12, 0.3), h: H * rng.range(0.72, 0.95), w: rng.range(0.16, 0.22), ph: rng.next() });
  for (let i = 0; i < 2; i++) cats.push({ yaw: a0 + 1 + i * 2.6 + rng.range(-0.4, 0.4), d: rng.range(0.05, 0.25), lean: H * rng.range(0.02, 0.1), h: H * rng.range(0.9, 1.0) * (i ? 0.86 : 1), ph: rng.next() });
  const c0 = col(0x3a5a2a), c1 = col(0x7fa048), c2 = col(0xc8cf7a), st = col(0x9aa05a), head0 = col(0x4a2c18), head1 = col(0x7a4a26);
  const emit = () => {
    const b = new Builder();
    for (const L of leaves) {
      b.set({ trans: 0.8, tint: 1, phase: L.ph, glow: 0 });
      blade(b, [Math.cos(L.yaw) * L.d, 0, Math.sin(L.yaw) * L.d], L.yaw, L.lean, L.h, L.w, c0, c1, c2, { segs: 0, topW: 0.15, flutter: 0.14, nUp: 0.6 });
    }
    for (const Cc of cats) {
      b.set({ trans: 0.3, tint: 0.3, phase: Cc.ph, glow: 0 });
      const base = [Math.cos(Cc.yaw) * Cc.d, 0, Math.sin(Cc.yaw) * Cc.d];
      const hs = Cc.h * 0.74;
      blade(b, base, Cc.yaw, Cc.lean * 0.74, hs, 0.09, c0, st, st, { segs: 0, topW: 0.8, flutter: 0.08, nUp: 0.6 });
      b.set({ trans: 0, tint: 0 });
      const hb = [base[0] + Math.cos(Cc.yaw) * Cc.lean * 0.74, hs + 0.12, base[2] + Math.sin(Cc.yaw) * Cc.lean * 0.74];
      blade(b, hb, Cc.yaw + 0.9, Cc.lean * 0.26, Cc.h - hs, 0.22, head0, head1, head1, { segs: 0, topW: 0.75, flutter: 0.1, nUp: 0.5 });
    }
    return b;
  };
  return { H, trunkR: 0, emit };
}
const REED = [{ H: 2.0 }, { H: 2.4 }, { H: 1.7 }];

function flowers(rng, K) {
  const H = K.H;
  const leaves = [], dots = [];
  const a0 = rng.range(0, TAU);
  for (let i = 0; i < 3; i++) leaves.push({ yaw: a0 + i * 2.09 + rng.range(-0.3, 0.3), len: K.R * rng.range(0.7, 1), w: rng.range(0.5, 0.7) });
  for (let i = 0; i < 5; i++) dots.push({ az: a0 + i * GOLDEN + rng.range(-0.3, 0.3), d: K.R * Math.sqrt((i + 0.6) / 5) * 0.85, h: H * rng.range(0.6, 1), s: K.dot * rng.range(0.8, 1.25), rot: rng.range(0, TAU), tx: rng.range(-0.35, 0.35), tz: rng.range(-0.35, 0.35), ph: rng.next(), l: rng.range(0.85, 1.05) });
  const g0 = col(0x254d22), g1 = col(0x4f8a34);
  const emit = () => {
    const b = new Builder();
    b.set({ trans: 0.6, tint: 0, phase: 0, glow: 0 });
    for (const L of leaves) {
      const d = [Math.cos(L.yaw), 0, Math.sin(L.yaw)], s = [-d[2], 0, d[0]];
      const n = [0, 1, 0];
      const a = b.v([0, -0.1, 0], n, g0, 0);
      const p = vmad([0, H * 0.45, 0], d, L.len);
      b.tri(a, b.v(vmad(p, s, -L.w / 2), n, g1, 0.03), b.v(vmad(p, s, L.w / 2), n, g1, 0.03), UP);
    }
    for (const D of dots) {
      b.set({ trans: 0.4, tint: 1, phase: D.ph, glow: 0.12 });
      const c = [Math.cos(D.az) * D.d, D.h, Math.sin(D.az) * D.d];
      const n = vnorm([D.tx, 1, D.tz]);
      const [U, V] = frame(n);
      const cw = [1, 1, 1], cs = [0.8, 0.78, 0.76];
      const q = [];
      for (let k = 0; k < 4; k++) {
        const a = D.rot + k * Math.PI / 2;
        q.push(b.v(vadd(c, vadd(vscale(U, Math.cos(a) * D.s), vscale(V, Math.sin(a) * D.s))), vmad(n, UP, 0.5), mul(k & 1 ? cs : cw, D.l), 0.05));
      }
      b.quad(q[0], q[1], q[2], q[3], n);
    }
    return b;
  };
  return { H, trunkR: 0, emit };
}
const FLOWERS = [{ H: 0.5, R: 1.0, dot: 0.24 }, { H: 0.6, R: 1.2, dot: 0.26 }, { H: 0.42, R: 0.9, dot: 0.22 }];

// --- dead tree --------------------------------------------------------------------------
function deadtree(rng, K) {
  const H = K.H * rng.range(0.95, 1.05), tr = K.trunkR;
  const j = () => rng.range(-1, 1);
  const SEG = 4, top = H * 0.8;
  const tp = [[0, -1.2, 0], [0, 0.6, 0]];
  let x = 0, z = 0;
  for (let i = 1; i <= SEG; i++) { x += j() * H * 0.03; z += j() * H * 0.03; tp.push([x, 0.6 + (top - 0.6) * i / SEG, z]); }
  tp.push([x + j() * 0.5, H, z + j() * 0.5]);
  const tRad = [tr * 1.6, tr, tr * 0.86, tr * 0.72, tr * 0.56, tr * 0.36, 0];
  const at = (t) => { const f = t * SEG, i = Math.min(SEG - 1, Math.floor(f)); return [vlerp(tp[1 + i], tp[2 + i], f - i), lerp(tRad[1 + i], tRad[2 + i], f - i)]; };
  const branches = [];
  const a0 = rng.range(0, TAU);
  for (let i = 0; i < K.branches; i++) {
    const t = lerp(0.32, 0.98, (i + rng.range(0, 0.8)) / K.branches);
    const [p0, r0] = at(t);
    const az = a0 + i * GOLDEN + rng.range(-0.4, 0.4);
    const len = H * rng.range(0.17, 0.3) * (1.15 - t * 0.45);
    const rise = rng.range(0.25, 0.95);
    const d = [Math.cos(az), 0, Math.sin(az)];
    const az2 = az + rng.range(-0.7, 0.7), d2 = [Math.cos(az2), 0, Math.sin(az2)];
    const p1 = vadd(p0, [d[0] * len * 0.5, len * 0.22 * rise, d[2] * len * 0.5]);
    const p2 = vadd(p1, [d2[0] * len * 0.32, len * 0.42 * rise, d2[2] * len * 0.32]);
    const p3 = vadd(p2, [d2[0] * len * 0.14 + j() * 0.3, len * 0.5 * rise + 0.3, d2[2] * len * 0.14 + j() * 0.3]);
    const subs = [];
    for (let s = 0; s < 2; s++) {
      const a3 = az + (s ? 1 : -1) * rng.range(0.6, 1.2), sl = len * rng.range(0.3, 0.5);
      const from = s ? p2 : p1;
      subs.push({ pts: [from, vadd(from, [Math.cos(a3) * sl, sl * rng.range(0.3, 0.9), Math.sin(a3) * sl])], r: r0 * (s ? 0.3 : 0.4) });
    }
    branches.push({ pts: [p0, p1, p2, p3], r: r0 * 0.72, subs, len });
  }
  const c0 = col(0x4d4238), c1 = col(0x8c8479), c2 = col(0xc4bcab), warm = col(0x8a6a4c);
  const cf = (t, k, j2) => mul(mix(mix(c0, c1, clamp(t * 2.2, 0, 1)), j2 % 3 === 0 ? warm : c2, clamp(t * 1.2 - 0.3, 0, 0.75)), 1 - (j2 & 1) * 0.13);
  const cb = (t, k, j2) => mul(mix(c1, c2, 0.3 + t * 0.7), 1 - (j2 & 1) * 0.15);
  const emit = (lod) => {
    const b = new Builder();
    b.set({ trans: 0, tint: 0.5, flutter: 0, glow: 0, phase: 0 });
    if (lod === 0) {
      tube(b, tp, tRad, 5, cf);
      for (const B of branches) {
        tube(b, B.pts, [B.r, B.r * 0.72, B.r * 0.42, 0], 4, cb);
        for (const S of B.subs) tube(b, S.pts, [S.r, 0], 3, cb);
      }
    } else {
      tube(b, [tp[0], tp[3], tp[5], tp[6]], [tr * 1.5, tr * 0.8, tr * 0.4, 0], 3, cf);
      const big = [...branches].sort((a, c) => c.len - a.len).slice(0, 5);
      for (const B of big) tube(b, [B.pts[0], B.pts[2], B.pts[3]], [B.r * 1.25, B.r * 0.7, 0], 2, cb, { rot: 0.3 });
    }
    return b;
  };
  return { H, trunkR: tr, emit };
}
const DEADTREE = [{ H: 15, trunkR: 0.6, branches: 8 }, { H: 17.2, trunkR: 0.68, branches: 9 }, { H: 12.5, trunkR: 0.58, branches: 7 }];

// --- desert -----------------------------------------------------------------------------
function cactus(rng, K) {
  const H = K.H * rng.range(0.95, 1.05), r = K.r;
  const arms = [];
  const a0 = rng.range(0, TAU);
  for (let i = 0; i < K.arms; i++) {
    const az = a0 + i * (TAU / K.arms) + rng.range(-0.45, 0.45);
    const y0 = H * rng.range(0.3, 0.52);
    const out = r * rng.range(2.7, 3.5);
    const top = Math.min(H * 0.94, y0 + H * rng.range(0.22, 0.42));
    const ar = r * rng.range(0.6, 0.74);
    const dx = Math.cos(az), dz = Math.sin(az);
    arms.push({ ar, top, pts: [[dx * r * 0.3, y0, dz * r * 0.3], [dx * out * 0.72, y0 - ar * 0.1, dz * out * 0.72], [dx * out, y0 + ar * 1.2, dz * out], [dx * out, top - ar * 0.5, dz * out], [dx * out, top, dz * out]] });
  }
  const ridge0 = col(0x587a44), ridge1 = col(0x8fae62), groove0 = col(0x2a4a32), groove1 = col(0x456e44), base = col(0x62603c), tipC = col(0xd2d9a4);
  const cc = (h, j2, ribbed) => {
    const f = clamp(h / H, 0, 1);
    const c = ribbed ? ((j2 & 1) ? mix(groove0, groove1, f) : mix(ridge0, ridge1, f)) : mix(mix(ridge0, groove0, 0.42), mix(ridge1, groove1, 0.42), f);
    return mix(base, c, smoothstep(-0.02, 0.12, f));
  };
  const emit = (lod) => {
    const b = new Builder();
    b.set({ trans: 0.1, tint: 1, flutter: 0, glow: 0, phase: 0 });
    if (lod === 0) {
      const ms = K.arms >= 3 ? 10 : 12, as = K.arms >= 3 ? 6 : 8;
      const mp = [[0, -1.2, 0], [0, H * 0.5, 0], [0, H - r * 1.2, 0], [0, H - r * 0.3, 0], [0, H, 0]];
      tube(b, mp, [r * 1.02, r * 1.1, r, r * 0.66, 0], ms, (t, k, j2) => (k === 4 ? tipC : cc(mp[k][1], j2, true)), { rib: 0.24 });
      for (const A of arms) {
        const P = [A.pts[0], A.pts[1], A.pts[2], A.pts[3], [A.pts[4][0], A.top + A.ar * 0.35, A.pts[4][2]]];
        tube(b, P, [A.ar * 0.85, A.ar, A.ar, A.ar * 0.8, 0], as, (t, k, j2) => (k === 4 ? tipC : cc(P[k][1], j2, true)), { rib: 0.24 });
      }
    } else {
      const ms = K.arms >= 3 ? 4 : 5;
      const mp = [[0, -1.2, 0], [0, H - r * 0.9, 0], [0, H, 0]];
      tube(b, mp, [r * 0.98, r * 0.95, 0], ms, (t, k, j2) => cc(mp[k][1], j2, false));
      for (const A of arms) {
        const P = [A.pts[0], A.pts[2], A.pts[4]];
        tube(b, P, [A.ar * 0.9, A.ar * 0.92, A.ar * 0.5], 3, (t, k, j2) => cc(P[k][1], j2, false));
      }
    }
    return b;
  };
  return { H, trunkR: r, emit };
}
const CACTUS = [{ H: 8.5, r: 0.5, arms: 2 }, { H: 10.5, r: 0.56, arms: 3 }, { H: 6.5, r: 0.46, arms: 1 }];

function joshua(rng, K) {
  const H = K.H * rng.range(0.95, 1.05), tr = K.trunkR;
  const j = () => rng.range(-1, 1);
  const forkY = H * rng.range(0.34, 0.44);
  const fork = [j() * 0.35, forkY, j() * 0.35];
  const trunkPts = [[0, -1.0, 0], [0, 0.3, 0], [fork[0] * 0.6 + j() * 0.2, forkY * 0.55, fork[2] * 0.6 + j() * 0.2], fork];
  const b1 = [], heads = [], heads1 = [];
  const a0 = rng.range(0, TAU);
  const dirOf = (az, el) => [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
  const mkHead = (p, d, s) => ({ p, d, s, rot: rng.range(0, TAU), ph: rng.next(), rl: Array.from({ length: 16 }, () => rng.range(0.75, 1.15)), ll: Array.from({ length: 16 }, () => rng.range(0.8, 1.2)), aj: Array.from({ length: 16 }, () => rng.range(-1, 1)) });
  for (let i = 0; i < K.limbs; i++) {
    const az = a0 + (i + rng.range(-0.25, 0.25)) * TAU / K.limbs;
    const el = rng.range(0.55, 1.05), len = H * rng.range(0.22, 0.3);
    const d = dirOf(az, el);
    const mid = vadd(vmad(fork, d, len * 0.5), [j() * 0.15, 0.1, j() * 0.15]);
    const end = vmad(fork, dirOf(az, el + 0.25), len);
    const br = { pts: [vmad(fork, UP, -0.2), mid, end], r: tr * 0.62, kids: [] };
    const nk = rng.chance(K.fork2) ? 2 : 1;
    const kidHeads = [];
    for (let k = 0; k < nk; k++) {
      const az2 = az + (nk === 1 ? rng.range(-0.3, 0.3) : (k ? 1 : -1) * rng.range(0.6, 1.1));
      const el2 = rng.range(0.6, 1.25), l2 = H * rng.range(0.12, 0.2);
      const d2 = dirOf(az2, el2), e2 = vmad(end, d2, l2);
      br.kids.push({ pts: [end, e2], r: tr * 0.42 });
      const hd = mkHead(e2, d2, K.head * rng.range(0.85, 1.15));
      heads.push(hd); kidHeads.push(hd);
    }
    const c = kidHeads.reduce((s, h) => vadd(s, h.p), [0, 0, 0]);
    heads1.push({ ...kidHeads[0], p: vscale(c, 1 / nk), d: vnorm(kidHeads.reduce((s, h) => vadd(s, h.d), [0, 0, 0])), s: kidHeads[0].s * (nk > 1 ? 1.5 : 1.05) });
    b1.push(br);
  }
  const bk0 = col(0x4a3d2e), bk1 = col(0x8f7a5a), dead = col(0xa8935f);
  const lf0 = col(0x1f3a1f), lf1 = col(0x4a7634), lf2 = col(0xa9c062);
  const barkC = (t, k, j2) => mul(mix(bk0, bk1, clamp(t, 0, 1)), 1 - (j2 & 1) * 0.16);
  const head = (b, h, lod) => {
    b.set({ trans: 0.55, tint: 1, phase: h.ph, glow: 0 });
    const cfA = (k, j2) => (k === 0 ? lf1 : k === 2 ? mix(lf2, dead, 0.5) : mix(lf0, lf1, 0.5));
    const cfB = (k, j2) => (k === 0 ? lf0 : k === 2 ? mul(lf2, 1 + h.aj[j2 % 16] * 0.08) : mix(lf0, lf1, 0.6));
    const back = vscale(h.d, -1);
    // outer whorl: apex ahead of the branch end, spikes sweeping back
    star(b, { apex: vmad(h.p, h.d, h.s * 0.3), axis: back, n: lod ? 4 : 5, R: h.s * 1.05, L: h.s * 0.7, rot: h.rot, rl: h.rl, ll: h.ll, aj: h.aj, shortR: lod ? 0.4 : 0.3, shortL: 0.12, mid: null, flutter: 0.05, cf: cfA });
    if (!lod) star(b, { apex: vmad(h.p, h.d, -h.s * 0.15), axis: h.d, n: 4, R: h.s * 0.8, L: h.s * 1.05, rot: h.rot + 0.5, rl: h.rl, ll: h.ll, aj: h.aj, shortR: 0.3, shortL: 0.25, mid: null, flutter: 0.05, cf: cfB, nLong: [0.8, -0.6], nShort: [0.6, -0.8] });
  };
  const emit = (lod) => {
    const b = new Builder();
    b.set({ trans: 0, tint: 0.3, flutter: 0, glow: 0, phase: 0 });
    if (lod === 0) {
      tube(b, trunkPts, [tr * 1.5, tr, tr * 0.9, tr * 0.8], 5, barkC);
      for (const B of b1) {
        tube(b, B.pts, [B.r * 1.1, B.r, B.r * 0.85], 4, (t, k, j2) => barkC(0.5 + t * 0.5, k, j2));
        for (const Kd of B.kids) tube(b, Kd.pts, [Kd.r * 1.2, Kd.r], 3, (t, k, j2) => mix(barkC(1, k, j2), dead, t * 0.5));
      }
      for (const h of heads) head(b, h, 0);
    } else {
      tube(b, [trunkPts[0], fork], [tr * 1.4, tr * 0.8], 3, barkC);
      b1.forEach((B, i) => {
        b.set({ trans: 0, tint: 0.3, phase: 0 });
        tube(b, [B.pts[0], heads1[i].p], [B.r, B.r * 0.6], 3, (t, k, j2) => barkC(0.5 + t * 0.5, k, j2));
        head(b, heads1[i], 1);
      });
    }
    return b;
  };
  return { H, trunkR: tr, emit };
}
const JOSHUA = [{ H: 6.5, trunkR: 0.3, limbs: 3, fork2: 0.75, head: 0.95 }, { H: 7.8, trunkR: 0.34, limbs: 3, fork2: 0.9, head: 1.0 }, { H: 5.2, trunkR: 0.28, limbs: 2, fork2: 1, head: 0.9 }];

function palm(rng, K) {
  const H = K.H * rng.range(0.95, 1.05);
  const az = rng.range(0, TAU), lean = H * rng.range(0.08, 0.2);
  const yT = H - K.frond * 0.34;                                  // crown base
  const N = 6, trunkPts = [];
  for (let i = 0; i < N; i++) { const t = i / (N - 1), m = lean * t * t; trunkPts.push([Math.cos(az) * m, -1.2 + (yT + 1.2) * t, Math.sin(az) * m]); }
  const topP = trunkPts[N - 1];
  const fronds = [];
  const nf = K.fronds;
  for (let i = 0; i < nf; i++) {
    const f = i / (nf - 1);                                        // 0 = youngest / most upright, 1 = oldest / drooping
    const fa = i * GOLDEN + rng.range(-0.25, 0.25);
    const el = lerp(1.15, -0.1, Math.pow(f, 0.9)) + rng.range(-0.1, 0.1);
    const len = K.frond * lerp(0.8, 1.05, Math.sin(f * Math.PI)) * rng.range(0.9, 1.08);
    const dp = lerp(0.36, 0.5, f) * rng.range(0.9, 1.1);
    fronds.push({ fa, el, len, dp, f, ph: rng.next(), cj: rng.range(0.9, 1.08) });
  }
  const path = (F, segs) => {
    const pts = [[topP[0] + Math.cos(F.fa) * 0.2, topP[1] + 0.1, topP[2] + Math.sin(F.fa) * 0.2]];
    const sl = F.len / segs;
    for (let k = 0; k < segs; k++) {
      const pitch = F.el - F.dp * (k + 0.5) * (5 / segs);
      const p = pts[pts.length - 1];
      pts.push([p[0] + Math.cos(F.fa) * Math.cos(pitch) * sl, p[1] + Math.sin(pitch) * sl, p[2] + Math.sin(F.fa) * Math.cos(pitch) * sl]);
    }
    return pts;
  };
  const tb0 = col(0x4f4132), tb1 = col(0x9a8566), tb2 = col(0x6e5c45);
  const sp0 = col(0x8fb04a), sp1 = col(0xc9d46a), ed0 = col(0x1f4f2a), ed1 = col(0x3f8a3a), dry = col(0xa8964a);
  const emit = (lod) => {
    const b = new Builder();
    b.set({ trans: 0, tint: 0.2, flutter: 0, glow: 0, phase: 0 });
    if (lod === 0) {
      tube(b, trunkPts, [0.46, 0.33, 0.29, 0.27, 0.27, 0.36], 5, (t, k, j2) => mul(k === 0 ? tb0 : (k & 1 ? tb1 : tb2), 1 - (j2 & 1) * 0.12));
      b.set({ trans: 0.3, tint: 0.6 });
      blob(b, [topP[0], topP[1] + 0.25, topP[2]], [0.62, 0.7, 0.62], { shape: 'bipy5', yaw: az, disp: 0.1, seed: 7, cf: (d) => mix(tb2, sp0, d[1] * 0.5 + 0.5) });
    } else tube(b, [trunkPts[0], trunkPts[3], topP], [0.44, 0.3, 0.32], 3, (t, k) => (k === 0 ? tb0 : mix(tb1, tb2, 0.5)));
    const list = lod === 0 ? fronds : fronds.filter((_, i) => i % 2 === 0 || i === fronds.length - 1).slice(0, 7);
    for (const F of list) {
      b.set({ trans: 0.85, tint: 1, phase: F.ph, glow: 0 });
      const W = K.width * (lod ? 1.3 : 1);
      const age = smoothstep(0.55, 1, F.f);
      frond(b, path(F, lod === 0 ? 5 : 3), (t, k) => W * Math.sin(Math.PI * Math.pow(0.1 + 0.9 * t, 0.75)) * (lod === 0 && (k & 1) ? 0.8 : 1) + 0.02, {
        v: 0.55, spine: lod === 0, flutter: 0.3,
        cf: (t, edge) => mul(mix(lod ? mix(mix(ed0, ed1, t), mix(sp0, sp1, t), 0.45) : edge ? mix(ed0, ed1, t) : mix(sp0, sp1, t), dry, age * 0.55 + (edge ? t * t * 0.25 : 0)), F.cj),
      });
    }
    return b;
  };
  return { H, trunkR: 0.33, emit };
}
const PALM = [{ H: 12, frond: 4.6, fronds: 11, width: 0.8 }, { H: 14, frond: 5.0, fronds: 12, width: 0.85 }, { H: 11, frond: 4.2, fronds: 10, width: 0.78 }];

// --- alien / tech -----------------------------------------------------------------------
function crystal(rng, K) {
  const H = K.H * rng.range(0.94, 1.06);
  const shards = [];
  const a0 = rng.range(0, TAU);
  const mk = (len, r, tiltMax, d, az, sides) => {
    const tilt = rng.range(tiltMax * 0.4, tiltMax), ta = az + rng.range(-0.4, 0.4);
    return { base: [Math.cos(az) * d, 0, Math.sin(az) * d], dir: vnorm([Math.cos(ta) * Math.sin(tilt), Math.cos(tilt), Math.sin(ta) * Math.sin(tilt)]), len, r, sides, rot: rng.range(0, TAU), sh: rng.range(0.66, 0.82), tipOff: [rng.range(-0.5, 0.5), rng.range(-0.5, 0.5)], l: rng.range(0.85, 1.1) };
  };
  shards.push(mk(H, H * 0.105 + 0.12, 0.2, 0, a0, 6));
  for (let i = 0; i < K.mid; i++) shards.push(mk(H * rng.range(0.42, 0.72), H * rng.range(0.06, 0.085) + 0.1, 0.62, H * rng.range(0.1, 0.17), a0 + (i + rng.range(-0.3, 0.3)) * TAU / K.mid, 5));
  for (let i = 0; i < K.small; i++) shards.push(mk(H * rng.range(0.18, 0.32), H * rng.range(0.04, 0.055) + 0.08, 1.0, H * rng.range(0.18, 0.28), a0 + 0.9 + (i + rng.range(-0.3, 0.3)) * TAU / K.small, 4));
  // neutral luminance ramp with a mild cool->warm drift; hue comes from the instance tint
  const c0 = [0.10, 0.13, 0.22], c1 = [0.42, 0.50, 0.62], c2 = [1.0, 1.0, 1.0];
  const emit = (lod) => {
    const b = new Builder();
    b.set({ trans: 0.6, tint: 1, flutter: 0, phase: 0 });
    const list = lod === 0 ? shards : shards.slice(0, 4);
    list.forEach((S, i) => {
      const sides = lod === 0 ? S.sides : (i === 0 ? 4 : 3);
      shard(b, S.base, S.dir, S.len, S.r * (lod ? 1.12 : 1), sides, (k, j) => mul(k === 0 ? c0 : k === 1 ? c1 : c2, S.l * (1 - (j % 2) * 0.22)), { rot: S.rot, shoulder: S.sh, tipOff: S.tipOff, glow: [0.08, 0.55, 1.6] });
    });
    return b;
  };
  return { H, trunkR: H * 0.16, emit };
}
const CRYSTAL = [{ H: 6, mid: 4, small: 3 }, { H: 9, mid: 5, small: 3 }, { H: 3.6, mid: 3, small: 4 }];

function glowshroom(rng, K) {
  const H = K.H * rng.range(0.94, 1.06);
  const list = [];
  const a0 = rng.range(0, TAU);
  K.set.forEach((S, i) => {
    const az = a0 + i * 2.2 + rng.range(-0.4, 0.4), d = i === 0 ? 0 : H * rng.range(0.32, 0.5);
    const la = rng.range(0, TAU), lean = S.h * H * rng.range(0.08, 0.25);
    list.push({ base: [Math.cos(az) * d, 0, Math.sin(az) * d], h: H * S.h, R: H * S.r, k: S.k, ss: S.ss, lean: [Math.cos(la) * lean, Math.sin(la) * lean], rot: rng.range(0, TAU), ph: rng.next(), wob: Array.from({ length: 8 }, () => rng.range(0.88, 1.12)) });
  });
  const st0 = [0.16, 0.2, 0.28], st1 = [0.62, 0.7, 0.8], cap0 = [0.07, 0.12, 0.2], cap1 = [0.3, 0.46, 0.6], gill = [0.95, 1.0, 1.0];
  const shroom = (b, M, lod) => {
    const sx = M.base[0], sz = M.base[2];
    const capH = M.R * 0.62, hs = M.h - capH;                      // stem top
    const P = (t) => [sx + M.lean[0] * t * t, -0.5 + (hs + 0.5) * t, sz + M.lean[1] * t * t];
    const sr = M.R * 0.17 + 0.03;
    b.set({ trans: 0.4, tint: 0.35, phase: M.ph, flutter: 0 });
    if (lod === 0) tube(b, [P(0), P(0.5), P(1)], [sr * 1.5, sr, sr * 0.9], M.ss, (t) => mix(st0, st1, t), { glow: (t) => 0.05 + t * 0.35 });
    else tube(b, [P(0), P(1)], [sr * 1.4, sr], 3, (t) => mix(st0, st1, t), { glow: (t) => 0.05 + t * 0.35 });
    const top = P(1), k = lod === 0 ? M.k : 5;
    b.set({ trans: 0.7, tint: 1, phase: M.ph });
    const apex = b.v([top[0], top[1] + capH, top[2]], UP, cap0, 0.02, 0.25);
    const r1 = [], r2 = [];
    for (let i = 0; i < k; i++) {
      const a = M.rot + (i / k) * TAU, ca = Math.cos(a), sa = Math.sin(a), w = M.wob[i % 8];
      if (lod === 0) r1.push(b.v([top[0] + ca * M.R * 0.62 * w, top[1] + capH * 0.72, top[2] + sa * M.R * 0.62 * w], [ca * 0.6, 0.8, sa * 0.6], mix(cap0, cap1, 0.45), 0.03, (i & 1) ? 0.9 : 0.3));
      r2.push(b.v([top[0] + ca * M.R * w, top[1] - capH * 0.12 * w, top[2] + sa * M.R * w], [ca, 0.25, sa], cap1, 0.05, 1.0));
    }
    for (let i = 0; i < k; i++) {
      const i1 = (i + 1) % k;
      if (lod === 0) { b.tri(apex, r1[i], r1[i1], UP); b.quad(r1[i], r1[i1], r2[i1], r2[i]); }
      else b.tri(apex, r2[i], r2[i1], UP);
    }
    // glowing gills (underside)
    const down = [0, -1, 0];
    const cen = b.v([top[0], top[1] + capH * 0.2, top[2]], down, gill, 0, 1.3);
    const g = [];
    for (let i = 0; i < k; i++) {
      const a = M.rot + (i / k) * TAU, ca = Math.cos(a), sa = Math.sin(a), w = M.wob[i % 8];
      g.push(b.v([top[0] + ca * M.R * w, top[1] - capH * 0.12 * w, top[2] + sa * M.R * w], [ca * 0.3, -1, sa * 0.3], mul(gill, (i & 1) ? 0.7 : 1), 0.05, 2.2));
    }
    for (let i = 0; i < k; i++) b.tri(cen, g[i], g[(i + 1) % k], down);
  };
  const emit = (lod) => {
    const b = new Builder();
    (lod === 0 ? list : list.slice(0, 2)).forEach((M) => shroom(b, M, lod));
    return b;
  };
  return { H, trunkR: H * 0.08, emit };
}
const GLOWSHROOM = [
  { H: 2.1, set: [{ h: 1, r: 0.42, k: 7, ss: 5 }, { h: 0.62, r: 0.3, k: 6, ss: 4 }, { h: 0.36, r: 0.2, k: 5, ss: 3 }] },
  { H: 2.7, set: [{ h: 1, r: 0.36, k: 7, ss: 5 }, { h: 0.7, r: 0.3, k: 6, ss: 4 }, { h: 0.4, r: 0.2, k: 5, ss: 3 }] },
  { H: 1.5, set: [{ h: 1, r: 0.55, k: 7, ss: 5 }, { h: 0.55, r: 0.34, k: 6, ss: 4 }, { h: 0.34, r: 0.22, k: 5, ss: 3 }] },
];

// ---------------------------------------------------------------------------------------
// Species table
//   slope: usable ground slope range, expressed as (1 - groundNormal.y): 0 flat .. 1 vertical
//   align: 0 = always world-up, 1 = fully follow the ground normal
// ---------------------------------------------------------------------------------------
const D2 = THREE.DoubleSide, F1 = THREE.FrontSide;
const NEAR_WHITE = [0xffffff, 0xf0f6e4, 0xdce8dc, 0xfff2d2, 0xc8dcd0, 0xf6e8c8, 0xe4f0c8, 0xd0d8c0];
const DEFS = {
  pine:      { cfg: PINE, make: conifer, side: D2, budget: [320, 48], dist: [350, Infinity], cull: Infinity, collide: 'brush', slope: [0, 0.42], align: 0.04, bend: 0.016, bendPow: 1.9, tints: NEAR_WHITE, back: 0.58 },
  spruce:    { cfg: SPRUCE, make: conifer, side: D2, budget: [320, 48], dist: [350, Infinity], cull: Infinity, collide: 'brush', slope: [0, 0.5], align: 0.04, bend: 0.013, bendPow: 1.9, tints: NEAR_WHITE, back: 0.55 },
  snowpine:  { cfg: SNOWPINE, make: conifer, side: D2, budget: [320, 48], dist: [350, Infinity], cull: Infinity, collide: 'brush', slope: [0, 0.5], align: 0.04, bend: 0.01, bendPow: 1.9, tints: [0xffffff, 0xeef3f0, 0xe2ebe8, 0xf4f4ec], back: 0.5 },
  broadleaf: { cfg: BROADLEAF, make: broadleaf, side: F1, budget: [320, 48], dist: [350, Infinity], cull: Infinity, collide: 'brush', slope: [0, 0.3], align: 0.03, bend: 0.018, bendPow: 1.8, tintable: true, tint: 0x6fa83a,
               tints: [0x6fa83a, 0x5f9a34, 0x82b446, 0x7aa43c], autumn: [0xe0a02a, 0xd9742a, 0xc23f26, 0xe8c040, 0xa83a2a, 0x9aa83a] },
  birch:     { cfg: BIRCH, make: birch, side: F1, budget: [320, 48], dist: [350, Infinity], cull: Infinity, collide: 'brush', slope: [0, 0.3], align: 0.03, bend: 0.03, bendPow: 1.8, tintable: true, tint: 0xa6c048,
               tints: [0xa6c048, 0x93b640, 0xbcc850, 0xc4c04a], autumn: [0xf0c030, 0xe8a828, 0xf2d24a, 0xd98a26] },
  bush:      { cfg: BUSH, make: bush, side: F1, budget: [80, 16], dist: [200, Infinity], cull: 1800, collide: 'brush', slope: [0, 0.55], align: 0.5, bend: 0.03, bendPow: 1.5, tintable: true, tint: 0x5f9638,
               tints: [0x5f9638, 0x4f8a36, 0x76a23c, 0x6a8f30], autumn: [0xd9662a, 0xc23f26, 0xe0a02a, 0x8f9a34] },
  fern:      { cfg: FERN, make: fern, side: D2, budget: [14], dist: [Infinity], cull: 320, collide: 'none', slope: [0, 0.5], align: 0.9, bend: 0.06, bendPow: 1.3, tints: NEAR_WHITE, back: 0.85 },
  grass:     { cfg: GRASS, make: tuft, side: D2, budget: [14], dist: [Infinity], cull: 280, collide: 'none', slope: [0, 0.45], align: 0.7, bend: 0.22, bendPow: 1.6, tints: [0xffffff, 0xeaf2d8, 0xfff0c8, 0xdcecc8, 0xf4e6b4], back: 1 },
  reed:      { cfg: REED, make: reed, side: D2, budget: [14], dist: [Infinity], cull: 380, collide: 'none', slope: [0, 0.12], align: 0, bend: 0.14, bendPow: 1.7, tints: NEAR_WHITE, back: 1 },
  deadtree:  { cfg: DEADTREE, make: deadtree, side: F1, budget: [320, 48], dist: [300, Infinity], cull: Infinity, collide: 'solid', slope: [0, 0.5], align: 0.08, bend: 0.006, bendPow: 2, tints: [0xffffff, 0xeee6da, 0xd8d2c8, 0xf4e8d4] },
  flowers:   { cfg: FLOWERS, make: flowers, side: D2, budget: [14], dist: [Infinity], cull: 320, collide: 'none', slope: [0, 0.35], align: 1, bend: 0.1, bendPow: 1.4, tintable: true, tint: 0xffffff,
               tints: [0xff7fb0, 0xffffff, 0xffd84a, 0xc79cff, 0xff9a5a], back: 1, rough: 0.8 },
  cactus:    { cfg: CACTUS, make: cactus, side: F1, budget: [220, 48], dist: [280, Infinity], cull: Infinity, collide: 'solid', slope: [0, 0.3], align: 0, bend: 0, bendPow: 2, tints: [0xffffff, 0xf0f4dc, 0xe2ecd2, 0xfaf0d0], rough: 0.72 },
  joshua:    { cfg: JOSHUA, make: joshua, side: D2, budget: [320, 48], dist: [280, Infinity], cull: Infinity, collide: 'brush', slope: [0, 0.3], align: 0.03, bend: 0.008, bendPow: 2, tints: [0xffffff, 0xf2f0d8, 0xe6ecd0, 0xfaf0d2], back: 0.7 },
  scrub:     { cfg: SCRUB, make: scrub, side: D2, budget: [80, 16], dist: [180, Infinity], cull: 1500, collide: 'brush', slope: [0, 0.55], align: 0.6, bend: 0.03, bendPow: 1.5, tints: [0xffffff, 0xf4eeda, 0xe4ead6, 0xfff2d0, 0xdcd8c0], back: 0.8 },
  drygrass:  { cfg: DRYGRASS, make: tuft, side: D2, budget: [14], dist: [Infinity], cull: 280, collide: 'none', slope: [0, 0.5], align: 0.7, bend: 0.26, bendPow: 1.6, tints: [0xffffff, 0xfff0d0, 0xf0e0b8, 0xffe2b0], back: 1 },
  palm:      { cfg: PALM, make: palm, side: D2, budget: [320, 48], dist: [350, Infinity], cull: Infinity, collide: 'brush', slope: [0, 0.2], align: 0, bend: 0.03, bendPow: 2, tints: NEAR_WHITE, back: 0.72 },
  crystal:   { cfg: CRYSTAL, make: crystal, side: F1, budget: [160, 48], dist: [300, Infinity], cull: Infinity, collide: 'solid', slope: [0, 0.8], align: 0.8, bend: 0, bendPow: 2, tintable: true, tint: 0x39d6ff,
               tints: [0x39d6ff, 0x7a6cff, 0xff4fd0, 0x4fffb0, 0xffb347], rough: 0.22, glowing: true },
  glowshroom:{ cfg: GLOWSHROOM, make: glowshroom, side: F1, budget: [120, 32], dist: [150, Infinity], cull: 1200, collide: 'brush', slope: [0, 0.7], align: 0.6, bend: 0.02, bendPow: 1.5, tintable: true, tint: 0x3fe6c8,
               tints: [0x3fe6c8, 0x56b0ff, 0xa57bff, 0x7dff8a], rough: 0.6, glowing: true },
};

export const FLORA_LIST = Object.keys(DEFS);
/** number of geometry variants per species */
export const FLORA_VARIANTS = Object.fromEntries(FLORA_LIST.map((n) => [n, DEFS[n].cfg.length]));

/** Static placement / tint metadata without building geometry. */
export function floraInfo(name) {
  const d = DEFS[name];
  if (!d) throw new Error(`flora: unknown species "${name}"`);
  return {
    name, variants: d.cfg.length, collide: d.collide, slope: d.slope.slice(), align: d.align,
    tintable: !!d.tintable, tints: d.tints.slice(), autumnTints: d.autumn ? d.autumn.slice() : null,
    defaultTint: d.tint ?? 0xffffff, budget: d.budget.slice(), cullDist: d.cull, glowing: !!d.glowing,
  };
}

// ---------------------------------------------------------------------------------------
// Material
// ---------------------------------------------------------------------------------------
const VERT_PARS = /* glsl */`
uniform float uTime;
uniform vec3 uWind;
uniform float uGlow;
uniform vec3 uFloraTint;
attribute vec3 aWind;
attribute vec3 aMat;
varying vec3 vFloraMat;
`;
const VERT_COLOR = /* glsl */`
	// flora: per-vertex weighted instance tint (bark / snow / stems keep their own colour)
	#ifdef USE_INSTANCING_COLOR
		vColor.rgb = color.rgb * mix( vec3( 1.0 ), instanceColor.rgb, aMat.y );
	#else
		vColor.rgb = color.rgb * mix( vec3( 1.0 ), uFloraTint, aMat.y );
	#endif
	#ifdef USE_INSTANCING
		vec3 floraOrigin = ( modelMatrix * vec4( instanceMatrix[ 3 ].xyz, 1.0 ) ).xyz;
	#else
		vec3 floraOrigin = modelMatrix[ 3 ].xyz;
	#endif
	float floraPhase = dot( floraOrigin.xz, vec2( 0.0731, 0.1137 ) );
	vFloraMat = vec3( aMat.x, aMat.y, aMat.z * uGlow * ( 0.84 + 0.16 * sin( uTime * 1.9 + floraPhase * 9.0 + aWind.z * 6.2832 ) ) );
`;
const VERT_WIND = /* glsl */`
	// flora: wind (world-space displacement mapped back into instance-local space)
	{
		vec2 fDir = normalize( uWind.xy + vec2( 1e-5, 0.0 ) );
		float fTrav = dot( floraOrigin.xz, fDir ) * 0.018 - uTime * 0.55;
		float fGust = 0.6 + 0.3 * sin( fTrav ) + 0.18 * sin( fTrav * 2.7 + 1.3 );
		float fSway = fGust + 0.28 * sin( uTime * 1.7 + floraPhase * 6.0 );
		vec3 fD = vec3( fDir.x, 0.0, fDir.y ) * ( aWind.x * fSway );
		float fA = uTime * 3.1 + aWind.z * 6.2832 + floraPhase * 4.0;
		float fF = aWind.y * ( 0.45 + 0.55 * fGust );
		float fC = sin( fA * 0.83 + 1.7 ) * 0.55;
		fD += vec3( - fDir.y * fC, sin( fA ), fDir.x * fC ) * fF;
		fD *= uWind.z;
		#ifdef USE_INSTANCING
			vec3 fL = ( fD * mat3( modelMatrix ) ) * mat3( instanceMatrix );
			float fS = length( modelMatrix[ 0 ].xyz ) * length( instanceMatrix[ 0 ].xyz );
		#else
			vec3 fL = fD * mat3( modelMatrix );
			float fS = length( modelMatrix[ 0 ].xyz );
		#endif
		transformed += fL / max( fS, 1e-4 );
	}
`;
const FRAG_PARS = /* glsl */`
varying vec3 vFloraMat;
uniform float uFloraBack;
`;
// Wraps three's direct-light BRDF: every direct light (point / spot / sun / directional) gets a soft
// wrap term, already attenuated by that light's shadow; the wrapper also records how much of the
// main sun survived its shadow map so the back-light term below can respect it.
const FRAG_LIGHT = /* glsl */`
vec3 floraSunDir = vec3( 0.0, 0.0, 1.0 );
vec3 floraSunLit = vec3( 0.0 );
float floraShade = 1.0;	// hook: multiply in extra sun occlusion (e.g. terrain shadow) before <lights_fragment_begin>
void RE_Direct_Flora( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	if ( dot( directLight.direction, floraSunDir ) > 0.9995 ) floraSunLit = directLight.color;
	float fNL = dot( geometryNormal, directLight.direction );
	float fWrap = saturate( ( fNL + 0.55 ) / 1.55 ) - saturate( fNL );
	reflectedLight.directDiffuse += directLight.color * material.diffuseColor * ( vFloraMat.x * fWrap * 0.5 * RECIPROCAL_PI );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Flora
`;
const FRAG_SUN_PRE = /* glsl */`
	#if NUM_DIR_LIGHTS > 0
		floraSunDir = directionalLights[ 0 ].direction;
		vec3 floraSunCol = directionalLights[ 0 ].color;
	#elif NUM_SUN_LIGHTS > 0
		floraSunDir = sunLights[ 0 ].direction;
		vec3 floraSunCol = sunLights[ 0 ].color;
	#else
		vec3 floraSunCol = vec3( 0.0 );
	#endif
`;
// Foliage translucency / back-light: canopies glow and rim-light when the sun is behind them.
const FRAG_SUN_POST = /* glsl */`
	if ( vFloraMat.x > 0.0 ) {
		float fNL = dot( geometryNormal, floraSunDir );
		float fVL = saturate( dot( - geometryViewDir, floraSunDir ) );
		// shadow-mapped self-occlusion only dims the glow (leaves transmit), full occluders come through floraShade
		float fVis = mix( 0.4, 1.0, saturate( dot( floraSunLit, vec3( 1.0 ) ) / max( dot( floraSunCol, vec3( 1.0 ) ), 1e-4 ) ) ) * floraShade;
		float fThrough = fVL * fVL * fVL * ( 0.3 + 0.7 * saturate( 0.6 - fNL ) );
		float fRim = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 ) * saturate( 0.4 - fNL ) * fVL;
		reflectedLight.directDiffuse += floraSunCol * material.diffuseColor * vec3( 1.35, 1.2, 0.5 ) * ( vFloraMat.x * fVis * RECIPROCAL_PI * ( fThrough * 1.45 + fRim * 2.2 ) );
	}
`;
const FRAG_COLOR = /* glsl */`
	#ifdef DOUBLE_SIDED
		if ( ! gl_FrontFacing ) diffuseColor.rgb *= uFloraBack;
	#endif
`;
const FRAG_NORMAL = /* glsl */`
	#ifdef DOUBLE_SIDED
		// flora normals are authored as soft volume normals: undo three's back-face flip
		if ( ! gl_FrontFacing ) normal = - normal;
	#endif
`;
const FRAG_EMISSIVE = /* glsl */`
	totalEmissiveRadiance += diffuseColor.rgb * vFloraMat.z;
`;

function makeMaterial(def, name) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: def.rough ?? 0.9, metalness: 0, side: def.side });
  m.name = `flora:${name}`;
  m.userData.floraTint = new THREE.Color(def.tint ?? 0xffffff);
  m.userData.floraBack = { value: def.back ?? 0.6 };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = floraUniforms.uTime;
    shader.uniforms.uWind = floraUniforms.uWind;
    shader.uniforms.uGlow = floraUniforms.uGlow;
    shader.uniforms.uFloraTint = { value: m.userData.floraTint };
    shader.uniforms.uFloraBack = m.userData.floraBack;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <color_vertex>', `#include <color_vertex>\n${VERT_COLOR}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_WIND}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${FRAG_LIGHT}`)
      .replace('#include <lights_fragment_begin>', `${FRAG_SUN_PRE}\n#include <lights_fragment_begin>\n${FRAG_SUN_POST}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_COLOR}`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${FRAG_NORMAL}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_EMISSIVE}`);
  };
  m.customProgramCacheKey = () => 'flora-v1';
  return m;
}

// ---------------------------------------------------------------------------------------
// Public factory
// ---------------------------------------------------------------------------------------
const _cache = new Map();

/**
 * @param {string} name   one of FLORA_LIST
 * @param {{seed?:number, variant?:number}} [opts]
 */
export function floraSpecies(name, opts = {}) {
  const def = DEFS[name];
  if (!def) throw new Error(`flora: unknown species "${name}"`);
  const seed = opts.seed ?? 1;
  const nv = def.cfg.length;
  const variant = (((opts.variant ?? 0) % nv) + nv) % nv;
  const key = `${name}|${seed}|${variant}`;
  if (_cache.has(key)) return _cache.get(key);

  const rng = new RNG((hashStr(name) ^ Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(variant + 1, 0x85ebca6b)) >>> 0);
  const model = def.make(rng, def.cfg[variant]);
  const lods = def.dist.map((maxDist, i) => {
    const b = model.emit(i);
    if (b.tris > def.budget[i]) console.warn(`flora: ${name} v${variant} lod${i} has ${b.tris} tris (budget ${def.budget[i]})`);
    const geometry = b.geometry({ amp: def.bend * model.H, H: model.H, pow: def.bendPow });
    geometry.name = `${name}_v${variant}_lod${i}`;
    return { geometry, maxDist, tris: b.tris };
  });
  const g0 = lods[0].geometry, pos = g0.attributes.position;
  let rad = 0;
  for (let i = 0; i < pos.count; i++) rad = Math.max(rad, Math.hypot(pos.getX(i), pos.getZ(i)));
  const sp = {
    name, seed, variant, variants: nv,
    lods,
    material: makeMaterial(def, name),
    height: g0.boundingBox.max.y,
    radius: rad,
    trunkRadius: model.trunkR,
    collide: def.collide,
    slope: def.slope.slice(),
    align: def.align,
    tintable: !!def.tintable,
    tints: def.tints.slice(),
    autumnTints: def.autumn ? def.autumn.slice() : null,
    cullDist: def.cull,
  };
  _cache.set(key, sp);
  return sp;
}

/** Dispose every cached geometry / material (level teardown). */
export function disposeFlora() {
  for (const sp of _cache.values()) { for (const l of sp.lods) l.geometry.dispose(); sp.material.dispose(); }
  _cache.clear();
}

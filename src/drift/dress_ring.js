// THE RING: a racetrack in a docking trench on the hull of an orbital ring station. [ring]
// Everything here is built procedurally: a small modelling kit (Part) makes hull modules (trench walls, buttresses,
// parapets, gantries, pipe bridges, tunnel ribs, megastructure blocks), which are merged per 150 m cell and material so
// the whole set is ~230 frustum-culled meshes (see level.ringStats). Painted detail comes from three generated texture sets (hull
// plating, a decal/trim atlas, the far ring), light strips are unlit HDR geometry that feeds the bloom pass.
// Far shadows of the structures are added to the terrain's baked shadow-altitude map (bakeShadows).
import * as THREE from 'three';
import { ATMOS, chainCompile } from '../run/atmos.js';

const CELL = 150, WHITE = [1, 1, 1], TAU = Math.PI * 2;
const CY = [0.3, 1.9, 2.5], RD = [3.4, 0.3, 0.14], AM = [3.0, 1.55, 0.3], WH = [2.7, 2.7, 2.5];
// [ringv3] the station's paint: off-white hull panels, slate blue-grey, graphite, a pale steel blue; safety orange / yellow accents
const PAL = { white: [1.04, 1.03, 1.0], slate: [0.6, 0.67, 0.78], graphite: [0.36, 0.38, 0.43], steel: [0.78, 0.84, 0.92], orange: [1.25, 0.55, 0.2], yellow: [1.2, 0.92, 0.3], sand: [0.9, 0.86, 0.78] };
const pick = (r, list) => PAL[list[Math.floor(r * list.length) % list.length]];
let TEXC = null; // generated textures, made once and kept across map loads (level.dispose() frees materials, not these)
let QD = 2;      // detail level of the part builders: 0 low, 1 medium, 2 high (set from level.q in dressRing)
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
const frame = (x, y, z, dx, dz, sx = 1) => new THREE.Matrix4().set(dx * sx, 0, -dz, x, 0, 1, 0, y, dz * sx, 0, dx, z, 0, 0, 0, 1);   // local +X along (dx, dz), +Z to its right-hand side

// ------------------------------------------------------------------------------------------------ modelling kit
// rows of the trim atlas (canvas y0, y1): each row tiles along U
const ROWS = { win: [0, 256], haz: [256, 384], louv: [384, 512], red: [512, 640], dig: [640, 768], sign: [768, 896], solar: [896, 1024] };
const rowV = (r) => [1 - (ROWS[r][1] - 3) / 1024, 1 - (ROWS[r][0] + 3) / 1024];

class Part {
  constructor() { this.m = {}; }
  bk(k) { return this.m[k] || (this.m[k] = { p: [], n: [], u: [], c: [], i: [] }); }
  v(B, p, n, o, un, uv) {
    let u, w;
    if (uv) { u = uv[0]; w = uv[1]; } else {
      const t = o.t || 4, ax = Math.abs(un[0]), ay = Math.abs(un[1]), az = Math.abs(un[2]);
      if (ay >= ax && ay >= az) { u = p[0] / t; w = p[2] / t; } else if (ax >= az) { u = p[2] / t; w = p[1] / t; } else { u = p[0] / t; w = p[1] / t; }
      u += o.uo || 0; w += o.vo || 0;
    }
    const c = o.col || WHITE;
    B.p.push(p[0], p[1], p[2]); B.n.push(n[0], n[1], n[2]); B.u.push(u, w); B.c.push(c[0], c[1], c[2]);
    return B.p.length / 3 - 1;
  }
  // a, b, c, d around the quad. o.out: outward hint (fixes the winding), o.uv: [u0, v0, u1, v1] (a = u0 v0, c = u1 v1), else planar metres / o.t
  quad(k, a, b, c, d, o = {}, na, nb, nc, nd) {
    const B = this.bk(k);
    let gx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), gy = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), gz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    const gl = Math.hypot(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl;
    const ref = na ? [na[0] + nc[0], na[1] + nc[1], na[2] + nc[2]] : o.out;
    const flip = ref ? gx * ref[0] + gy * ref[1] + gz * ref[2] < 0 : false;
    const f = flip ? [-gx, -gy, -gz] : [gx, gy, gz], un = o.un || f, q = o.uv;
    const i0 = this.v(B, a, na || f, o, un, q && [q[0], q[1]]), i1 = this.v(B, b, nb || f, o, un, q && [q[2], q[1]]), i2 = this.v(B, c, nc || f, o, un, q && [q[2], q[3]]), i3 = this.v(B, d, nd || f, o, un, q && [q[0], q[3]]);
    if (flip) B.i.push(i0, i2, i1, i0, i3, i2); else B.i.push(i0, i1, i2, i0, i2, i3);
    return this;
  }
  tri(k, a, b, c, o, na, nb, nc) {
    const B = this.bk(k);
    const gx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), gy = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), gz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const flip = gx * (na[0] + nb[0] + nc[0]) + gy * (na[1] + nb[1] + nc[1]) + gz * (na[2] + nb[2] + nc[2]) < 0;
    const i0 = this.v(B, a, na, o, na), i1 = this.v(B, b, nb, o, na), i2 = this.v(B, c, nc, o, na);
    if (flip) B.i.push(i0, i2, i1); else B.i.push(i0, i1, i2);
  }
  box(k, x0, y0, z0, x1, y1, z1, o = {}) {
    if (o.bev) return this.cbox(k, x0, y0, z0, x1, y1, z1, o.bev, o);
    const s = o.skip ?? '-y';
    if (!s.includes('+x')) this.quad(k, [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], { ...o, out: [1, 0, 0] });
    if (!s.includes('-x')) this.quad(k, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], { ...o, out: [-1, 0, 0] });
    if (!s.includes('+y')) this.quad(k, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], { ...o, out: [0, 1, 0] });
    if (!s.includes('-y')) this.quad(k, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], { ...o, out: [0, -1, 0] });
    if (!s.includes('+z')) this.quad(k, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], { ...o, out: [0, 0, 1] });
    if (!s.includes('-z')) this.quad(k, [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], { ...o, out: [0, 0, -1] });
    return this;
  }
  // box with chamfered edges (the bevel shades smoothly between the two faces it joins)
  cbox(k, x0, y0, z0, x1, y1, z1, c, o = {}) {
    const skip = o.skip ?? '-y'; if (skip.includes('-y')) y0 -= c;
    const lo = [x0, y0, z0], hi = [x1, y1, z1], ctr = lo.map((v, i) => (v + hi[i]) / 2), h = lo.map((v, i) => (hi[i] - v) / 2);
    c = Math.min(c, h[0] * 0.45, h[1] * 0.45, h[2] * 0.45);
    const P = (s, ax) => s.map((sg, i) => ctr[i] + sg * (i === ax ? h[i] : h[i] - c));
    const sk = (ax, sg) => skip.includes((sg > 0 ? '+' : '-') + 'xyz'[ax]);
    const N = (ax, sg) => { const n = [0, 0, 0]; n[ax] = sg; return n; };
    for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
      if (sk(ax, sg)) continue;
      const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3, mk = (u, v) => { const s = [0, 0, 0]; s[ax] = sg; s[a1] = u; s[a2] = v; return P(s, ax); };
      this.quad(k, mk(-1, -1), mk(1, -1), mk(1, 1), mk(-1, 1), { ...o, out: N(ax, sg) });
    }
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) for (const si of [-1, 1]) for (const sj of [-1, 1]) {
      if (sk(i, si) || sk(j, sj)) continue;
      const kx = 3 - i - j, s = (q) => { const r = [0, 0, 0]; r[i] = si; r[j] = sj; r[kx] = q; return r; }, nA = N(i, si), nB = N(j, sj);
      this.quad(k, P(s(-1), i), P(s(1), i), P(s(1), j), P(s(-1), j), { ...o, un: nA }, nA, nA, nB, nB);
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      if (sk(0, sx) || sk(1, sy) || sk(2, sz)) continue;
      const s = [sx, sy, sz]; this.tri(k, P(s, 0), P(s, 1), P(s, 2), o, N(0, sx), N(1, sy), N(2, sz));
    }
    return this;
  }
  // round (or o.flat: faceted) tube from p0 to p1. o.r1: end radius, o.m: sides, o.cap: 1 end, 2 start, 3 both
  tube(k, p0, p1, r0, o = {}) {
    const B = this.bk(k), m = o.m || 8, r1 = o.r1 ?? r0, t = o.t || 4;
    let ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2]; const len = Math.hypot(ax, ay, az) || 1; ax /= len; ay /= len; az /= len;
    let ux, uy, uz; if (Math.abs(ay) < 0.9) { ux = -az; uy = 0; uz = ax; } else { ux = 1; uy = 0; uz = 0; }
    const ud = ux * ax + uy * ay + uz * az; ux -= ax * ud; uy -= ay * ud; uz -= az * ud; const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
    const wx = ay * uz - az * uy, wy = az * ux - ax * uz, wz = ax * uy - ay * ux, ph = o.ph || 0;
    const ring = (j) => { const a = ph + j / m * TAU, c = Math.cos(a), s = Math.sin(a); return [c * ux + s * wx, c * uy + s * wy, c * uz + s * wz]; };
    const at = (p, d, r) => [p[0] + d[0] * r, p[1] + d[1] * r, p[2] + d[2] * r], vt = TAU * Math.max(r0, r1) / t;
    if (o.flat) {
      for (let j = 0; j < m; j++) { const d0 = ring(j), d1 = ring(j + 1); this.quad(k, at(p0, d0, r0), at(p1, d0, r1), at(p1, d1, r1), at(p0, d1, r0), { col: o.col, out: ring(j + 0.5), uv: [0, j / m * vt, len / t, (j + 1) / m * vt] }); }
    } else {
      const base = B.p.length / 3;
      for (let j = 0; j <= m; j++) { const d = ring(j), vv = j / m * vt; this.v(B, at(p0, d, r0), d, o, d, [0, vv]); this.v(B, at(p1, d, r1), d, o, d, [len / t, vv]); }
      for (let j = 0; j < m; j++) { const a = base + j * 2; B.i.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    for (const [bit, p, r, sg] of [[2, p0, r0, -1], [1, p1, r1, 1]]) {
      if (!((o.cap || 0) & bit)) continue;
      const n = [ax * sg, ay * sg, az * sg];
      for (let j = 0; j < m; j++) this.tri(k, p, at(p, ring(j), r), at(p, ring(j + 1), r), o, n, n, n);
    }
    return this;
  }
  // profile [[z, y], ...] swept along X. Walk the profile with the outside on your right (bottom-front, up, over the top); o.inv flips
  ext(k, prof, x0, x1, o = {}) {
    let acc = 0; const t = o.t || 4, u0 = x0 / t + (o.uo || 0), u1 = x1 / t + (o.uo || 0), sg = o.inv ? -1 : 1;
    for (let j = 0; j < prof.length - 1; j++) {
      const [za, ya] = prof[j], [zb, yb] = prof[j + 1], dl = Math.hypot(zb - za, yb - ya); if (dl < 1e-6) continue;
      this.quad(k, [x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb], { col: o.cols ? o.cols[j] : o.col, out: [0, -(zb - za) / dl * sg, (yb - ya) / dl * sg], uv: [u0, acc / t, u1, (acc + dl) / t] });
      acc += dl;
    }
    return this;
  }
  // decal from an atlas row: a = bottom-left, b = bottom-right, c = top-right, d = top-left
  decal(row, a, b, c, d, u0, u1, out) { const [v0, v1] = rowV(row); return this.quad('trim', a, b, c, d, { uv: [u0, v0, u1, v1], out }); }
  digit(n, x, y, w, h, z, sz = 1) { const u0 = (n % 16) / 16 + 0.004, u1 = (n % 16 + 1) / 16 - 0.004; return this.decal('dig', [x, y, z], [x + w * sz, y, z], [x + w * sz, y + h, z], [x, y + h, z], u0, u1, [0, 0, sz]); }
}

// merges emitted parts into one geometry per cell and material
class Build {
  constructor() { this.cells = new Map(); this.n3 = new THREE.Matrix3(); this.tris = 0; this.draws = 0; }
  emit(part, M, o = {}) {
    const e = M.elements, key = Math.floor(e[12] / CELL) + ',' + Math.floor(e[14] / CELL), key2 = 'b' + Math.floor(e[12] / CELL / 2) + ',' + Math.floor(e[14] / CELL / 2);
    let C = this.cells.get(key); if (!C) this.cells.set(key, C = {});
    let C2 = this.cells.get(key2); if (!C2) this.cells.set(key2, C2 = {});
    const nm = this.n3.getNormalMatrix(M).elements, tint = o.tint || 1, uo = o.uo || 0, vo = o.vo || 0;
    for (const k in part.m) {
      const sh = k === 'hull' || k === 'dark', CC = sh ? C : C2, S = part.m[k], D = CC[k] || (CC[k] = { p: [], n: [], u: [], c: [], i: [] }), base = D.p.length / 3, nv = S.p.length / 3, tn = sh ? tint : 1, pt = k === 'hull' && o.paint ? o.paint : WHITE;   // [ringv3] o.paint: the hull panels' paint colour
      for (let i = 0; i < nv; i++) {
        const x = S.p[i * 3], y = S.p[i * 3 + 1], z = S.p[i * 3 + 2], a = S.n[i * 3], b = S.n[i * 3 + 1], c = S.n[i * 3 + 2];
        D.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
        const nx = nm[0] * a + nm[3] * b + nm[6] * c, ny = nm[1] * a + nm[4] * b + nm[7] * c, nz = nm[2] * a + nm[5] * b + nm[8] * c, l = Math.hypot(nx, ny, nz) || 1;
        D.n.push(nx / l, ny / l, nz / l); D.u.push(S.u[i * 2] + (sh ? uo : 0), S.u[i * 2 + 1] + (sh ? vo : 0)); D.c.push(S.c[i * 3] * tn * pt[0], S.c[i * 3 + 1] * tn * pt[1], S.c[i * 3 + 2] * tn * pt[2]);
      }
      for (let i = 0; i < S.i.length; i++) D.i.push(S.i[i] + base);
      this.tris += S.i.length / 3;
    }
  }
  build(root, mats) {
    for (const C of this.cells.values()) for (const k in C) {
      const D = C[k], mat = mats[k]; if (!mat || !D.i.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(D.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(D.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(D.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(D.c, 3));
      g.setIndex(D.i); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mat); mesh.castShadow = !!mat.userData.cast; mesh.receiveShadow = !!mat.userData.cast; mesh.name = 'ring:' + k;
      root.add(mesh); this.draws++;
    }
    this.cells.clear();
  }
}

// ------------------------------------------------------------------------------------------------ generated textures
function normalFromHeight(hctx, S, strength) {
  const src = hctx.getImageData(0, 0, S, S).data, [cn, n] = canvas(S, S), img = n.createImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const l = src[(y * S + ((x + S - 1) % S)) * 4], r = src[(y * S + ((x + 1) % S)) * 4], u = src[(((y + S - 1) % S) * S + x) * 4], dn = src[(((y + 1) % S) * S + x) * 4];
    const nx = (l - r) / 255 * strength, ny = (dn - u) / 255 * strength, il = 1 / Math.hypot(nx, ny, 1), o = (y * S + x) * 4;
    d[o] = (nx * il * 0.5 + 0.5) * 255; d[o + 1] = (ny * il * 0.5 + 0.5) * 255; d[o + 2] = (il * 0.5 + 0.5) * 255; d[o + 3] = 255;
  }
  n.putImageData(img, 0, 0); return cn;
}
const tex = (c, srgb, rep = true) => { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 8; return t; };

// armored hull plating, 4 m tile at 256 px/m: painted panels with seams, bolts, chipped edges, pitting, drip stains, stencils
function hullMaps(R) {
  const S = 1024, [ca, a] = canvas(S, S), [ch, h] = canvas(S, S), [co, o] = canvas(S, S);
  a.fillStyle = '#c9ccd1'; a.fillRect(0, 0, S, S); h.fillStyle = 'rgb(128,128,128)'; h.fillRect(0, 0, S, S); o.fillStyle = 'rgb(255,150,60)'; o.fillRect(0, 0, S, S);
  const rects = [];
  const split = (x, y, w, hh, d) => {
    const big = Math.max(w, hh);
    if (d > 0 && big > 128 && (big > 384 || R() < 0.62)) {
      if (w >= hh) { const k = Math.max(96, Math.min(w - 96, Math.round((0.3 + R() * 0.4) * w / 32) * 32)); split(x, y, k, hh, d - 1); split(x + k, y, w - k, hh, d - 1); }
      else { const k = Math.max(96, Math.min(hh - 96, Math.round((0.3 + R() * 0.4) * hh / 32) * 32)); split(x, y, w, k, d - 1); split(x, y + k, w, hh - k, d - 1); }
    } else rects.push([x, y, w, hh]);
  };
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) split(i * 512, j * 512, 512, 512, 3);
  const bolt = (bx, by) => {
    a.fillStyle = 'rgba(58,60,66,0.85)'; a.beginPath(); a.arc(bx, by, 3.4, 0, 7); a.fill(); a.fillStyle = 'rgba(232,235,240,0.95)'; a.beginPath(); a.arc(bx - 0.5, by - 0.7, 1.9, 0, 7); a.fill();
    h.fillStyle = 'rgb(200,200,200)'; h.beginPath(); h.arc(bx, by, 3.2, 0, 7); h.fill(); o.fillStyle = 'rgb(200,90,230)'; o.beginPath(); o.arc(bx, by, 3.2, 0, 7); o.fill();
  };
  for (const [x, y, w, hh] of rects) {
    const lum = 0.92 + R() * 0.13, warm = (R() - 0.5) * 8, lvl = R() < 0.3 ? (R() < 0.5 ? 112 : 142) : 128;
    a.fillStyle = `rgb(${201 * lum + warm | 0},${204 * lum | 0},${209 * lum - warm | 0})`; a.fillRect(x, y, w, hh);
    h.fillStyle = `rgb(${lvl},${lvl},${lvl})`; h.fillRect(x + 3, y + 3, w - 6, hh - 6);
    o.fillStyle = `rgb(255,${132 + R() * 46 | 0},${50 + R() * 36 | 0})`; o.fillRect(x, y, w, hh);
    a.strokeStyle = 'rgba(34,36,42,0.92)'; a.lineWidth = 3; a.strokeRect(x + 0.5, y + 0.5, w - 1, hh - 1);
    a.strokeStyle = 'rgba(255,255,255,0.4)'; a.lineWidth = 1; a.strokeRect(x + 3.5, y + 3.5, w - 7, hh - 7);
    h.strokeStyle = 'rgb(58,58,58)'; h.lineWidth = 4; h.strokeRect(x, y, w, hh);
    o.strokeStyle = 'rgb(120,235,30)'; o.lineWidth = 4; o.strokeRect(x, y, w, hh);
    for (const [bx, by] of [[x + 13, y + 13], [x + w - 13, y + 13], [x + 13, y + hh - 13], [x + w - 13, y + hh - 13]]) bolt(bx, by);
    if (w > 190) for (let bx = x + 13 + 64; bx < x + w - 40; bx += 64) { bolt(bx, y + 13); bolt(bx, y + hh - 13); }
    if (hh > 190) for (let by = y + 13 + 64; by < y + hh - 40; by += 64) { bolt(x + 13, by); bolt(x + w - 13, by); }
    // chipped paint along the seams
    for (let i = 0, n = (w + hh) / 5; i < n; i++) {
      const e = Math.floor(R() * 4), q = R(), dd = 2 + R() * R() * 14, px = e === 0 ? x + dd : e === 1 ? x + w - dd : x + q * w, py = e === 2 ? y + dd : e === 3 ? y + hh - dd : y + q * hh, r = 0.6 + R() * R() * 3.4;
      a.fillStyle = `rgba(${52 + R() * 30 | 0},${50 + R() * 26 | 0},${48 + R() * 22 | 0},${0.6 + R() * 0.4})`; a.fillRect(px - r, py - r * 0.7, r * 2, r * 1.4);
      if (r > 1.6) { h.fillStyle = 'rgb(104,104,104)'; h.fillRect(px - r, py - r * 0.7, r * 2, r * 1.4); o.fillStyle = 'rgb(255,110,235)'; o.fillRect(px - r, py - r * 0.7, r * 2, r * 1.4); }
    }
    // the odd hatch, grille or stencil
    const k = R();
    if (k < 0.16 && w > 150 && hh > 120) {
      const gx = x + 30, gy = y + 30, gw = Math.min(w - 60, 150), gh = Math.min(hh - 60, 90);
      a.fillStyle = '#34373d'; a.fillRect(gx, gy, gw, gh); h.fillStyle = 'rgb(84,84,84)'; h.fillRect(gx, gy, gw, gh); o.fillStyle = 'rgb(170,200,120)'; o.fillRect(gx, gy, gw, gh);
      for (let yy = gy + 5; yy < gy + gh - 4; yy += 9) { a.fillStyle = '#868b94'; a.fillRect(gx + 4, yy, gw - 8, 3); a.fillStyle = '#0c0d0f'; a.fillRect(gx + 4, yy + 3, gw - 8, 4); h.fillStyle = 'rgb(150,150,150)'; h.fillRect(gx + 4, yy, gw - 8, 3); h.fillStyle = 'rgb(40,40,40)'; h.fillRect(gx + 4, yy + 3, gw - 8, 4); }
    } else if (k < 0.34) {
      a.save(); a.translate(x + 26, y + hh - 24); a.fillStyle = 'rgba(30,32,37,0.82)'; a.font = '700 12px Arial, sans-serif';
      a.fillText(['NO STEP', 'PNL 4-A', 'LOX VENT', '07-B', 'CAUTION', 'EVA TETHER', 'R-112', 'HULL ACCESS', 'SEAL 3.2 kPa', 'DO NOT PAINT'][Math.floor(R() * 10)], 0, 0);
      if (R() < 0.5) { a.fillStyle = 'rgba(176,36,28,0.9)'; a.fillRect(0, -30, 26, 9); }
      a.restore();
    }
  }
  // pitting, scratches
  for (let i = 0; i < 3200; i++) { const x = R() * S, y = R() * S, r = 0.5 + R() * R() * 2.2; a.fillStyle = `rgba(48,46,44,${0.35 + R() * 0.5})`; a.fillRect(x, y, r * 2, r * 1.6); if (r > 1.5) { h.fillStyle = 'rgb(108,108,108)'; h.fillRect(x, y, r * 2, r * 1.6); } }
  for (let i = 0; i < 260; i++) { const x = R() * S, y = R() * S, an = R() * TAU, l = 6 + R() * R() * 70; a.strokeStyle = R() < 0.6 ? `rgba(255,255,255,${0.1 + R() * 0.2})` : `rgba(30,30,34,${0.1 + R() * 0.22})`; a.lineWidth = 0.6 + R() * 0.7; a.beginPath(); a.moveTo(x, y); a.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); a.stroke(); }
  // drips below seams, broad grime
  a.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 170; i++) { const r = rects[Math.floor(R() * rects.length)], x = r[0] + R() * r[2], y = r[1] + 3, l = Math.min(r[3] - 8, 30 + R() * R() * 300), w = 2 + R() * 9, g = a.createLinearGradient(0, y, 0, y + l), d = 150 + R() * 60 | 0; g.addColorStop(0, `rgb(${d},${d - 4},${d - 10})`); g.addColorStop(1, 'rgb(255,255,255)'); a.fillStyle = g; a.fillRect(x, y, w, l); }
  for (let i = 0; i < 90; i++) {
    const x = R() * S, y = R() * S, r = 40 + R() * 130, d = 222 + R() * 28 | 0;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (x + ox + r < 0 || x + ox - r > S || y + oy + r < 0 || y + oy - r > S) continue;
      const g = a.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); g.addColorStop(0, `rgb(${d},${d},${d + 5})`); g.addColorStop(1, 'rgb(255,255,255)'); a.fillStyle = g; a.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  a.globalCompositeOperation = 'source-over';
  return { map: tex(ca, true), normalMap: tex(normalFromHeight(h, S, 2.6), false), orm: tex(co, false) };
}

// decal atlas (rows tile along U): lit windows, hazard stripes, louvers, red paint, stencil digits, signs, solar cells
function trimMaps(R) {
  const S = 1024, [ca, a] = canvas(S, S), [ce, e] = canvas(S, S);
  e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
  a.fillStyle = '#1b1e23'; a.fillRect(0, 0, S, 256);
  for (let f = 0; f < 4; f++) {
    for (let i = 0; i < 32; i++) {
      const x = i * 32 + 4, y = f * 64 + 13;
      if (R() < 0.3) {
        const warm = R() < 0.8, b = 0.5 + R() * 0.5, c = warm ? [255, 204 + R() * 26, 132 + R() * 44] : [186, 226, 255], css = `rgb(${c[0] * b | 0},${c[1] * b | 0},${c[2] * b | 0})`, dk = 26 + R() * 8;
        for (const g of [a, e]) { g.fillStyle = css; g.fillRect(x, y, 24, 40); g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(x, y + dk, 24, 40 - dk); g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x + 11, y, 2, 40); }
      } else { a.fillStyle = '#06080b'; a.fillRect(x, y, 24, 40); a.fillStyle = 'rgba(120,140,175,0.12)'; a.fillRect(x, y, 24, 13); }
    }
    a.fillStyle = '#3c4048'; a.fillRect(0, f * 64, S, 6); a.fillStyle = '#0d0e11'; a.fillRect(0, f * 64 + 6, S, 2);
  }
  const speck = (y0, y1, n, css) => { for (let i = 0; i < n; i++) { const r = 0.6 + R() * R() * 4; a.fillStyle = css(); a.fillRect(R() * S, y0 + R() * (y1 - y0 - 4), r * 2, r * 1.3); } };
  a.save(); a.beginPath(); a.rect(0, 256, S, 128); a.clip(); a.fillStyle = '#d7d6d0'; a.fillRect(0, 256, S, 128); a.fillStyle = '#ad271e';
  for (let k = -3; k < 18; k++) { const x = k * 64; a.beginPath(); a.moveTo(x, 384); a.lineTo(x + 32, 384); a.lineTo(x + 160, 256); a.lineTo(x + 128, 256); a.fill(); }
  a.fillStyle = '#23262b'; a.fillRect(0, 256, S, 5); a.fillRect(0, 379, S, 5); a.restore();
  speck(262, 378, 600, () => `rgba(${90 + R() * 60 | 0},${88 + R() * 60 | 0},${88 + R() * 60 | 0},${0.5 + R() * 0.4})`);
  a.fillStyle = '#23262b'; a.fillRect(0, 384, S, 128);
  for (let y = 390; y < 506; y += 12) { const g = a.createLinearGradient(0, y, 0, y + 12); g.addColorStop(0, '#9499a2'); g.addColorStop(0.5, '#4d5159'); g.addColorStop(0.56, '#090a0c'); g.addColorStop(1, '#090a0c'); a.fillStyle = g; a.fillRect(0, y, S, 12); }
  a.fillStyle = '#70757e'; for (let x = 0; x < S; x += 128) a.fillRect(x, 384, 7, 128); a.fillRect(0, 384, S, 6); a.fillRect(0, 506, S, 6);
  a.fillStyle = '#a3261d'; a.fillRect(0, 512, S, 128); a.fillStyle = '#d9d8d2'; a.fillRect(0, 520, S, 4); a.fillRect(0, 628, S, 4);
  speck(516, 636, 700, () => `rgba(${110 + R() * 70 | 0},${104 + R() * 60 | 0},${100 + R() * 60 | 0},${0.4 + R() * 0.5})`);
  a.fillStyle = '#1d2025'; a.textAlign = 'center'; a.textBaseline = 'middle'; a.font = '900 116px Impact, "Arial Narrow", "Arial Black", sans-serif';
  for (let i = 0; i < 16; i++) a.fillText('0123456789ABCDEF'[i], i * 64 + 32, 708, 54);
  a.clearRect(0, 702, S, 4);
  const cell = (i, bg, fg, lines, f = 30) => {
    const x = i * 128 + 8, y = 776; a.fillStyle = bg; a.fillRect(x, y, 112, 112); a.strokeStyle = fg; a.lineWidth = 4; a.strokeRect(x + 6, y + 6, 100, 100);
    a.fillStyle = fg; a.font = `900 ${f}px "Arial Narrow", Impact, sans-serif`; lines.forEach((t, k) => a.fillText(t, x + 56, y + 56 + (k - (lines.length - 1) / 2) * (f + 4), 92));
  };
  cell(0, '#e0a51c', '#17181b', ['!'], 84); cell(1, '#1c1f24', '#e4e4de', ['>>'], 70); cell(2, '#a3261d', '#ecebe5', ['AIR', 'LOCK']); cell(3, '#e0a51c', '#17181b', ['KEEP', 'CLEAR']);
  cell(4, '#a3261d', '#ecebe5', ['DANGER', 'VACUUM'], 26); cell(5, '#1c1f24', '#e4e4de', ['EVA', '04']); cell(6, '#d9d8d2', '#1c1f24', ['DOCK', 'C-7']); cell(7, '#1c1f24', '#58d6f2', ['SECTOR', '12'], 26);
  a.fillStyle = '#0b1120'; a.fillRect(0, 896, S, 128);
  for (let y = 896; y < 1024; y += 32) for (let x = 0; x < S; x += 32) { const b = 14 + R() * 16 | 0; a.fillStyle = `rgb(${b * 0.5 | 0},${b * 0.8 | 0},${b * 1.9 | 0})`; a.fillRect(x + 1, y + 1, 30, 30); }
  a.fillStyle = '#566379'; for (let x = 0; x < S; x += 128) a.fillRect(x, 896, 3, 128); a.fillRect(0, 896, S, 2); a.fillRect(0, 958, S, 2);
  return { map: tex(ca, true), emissiveMap: tex(ce, true) };
}

function chevronTex() {
  const [c, g] = canvas(512, 256);
  g.fillStyle = '#0a0304'; g.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 4) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y + 3, 512, 1); }
  g.strokeStyle = '#ff5a2a'; g.lineWidth = 36; g.lineJoin = 'miter'; g.shadowColor = '#ff2a00'; g.shadowBlur = 26;
  for (let k = 0; k < 3; k++) { const x = 112 + k * 144; g.beginPath(); g.moveTo(x - 44, 44); g.lineTo(x + 44, 128); g.lineTo(x - 44, 212); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// the far side of the station seen from 1 to 14 km: albedo, relief (height) and night lights for one ring section
function ringMaps(R) {
  const S = 1024, [ca, a] = canvas(S, S), [ch, h] = canvas(S, S), [cl, l] = canvas(S, S);
  a.fillStyle = '#868a93'; a.fillRect(0, 0, S, S); h.fillStyle = 'rgb(24,24,24)'; h.fillRect(0, 0, S, S); l.fillStyle = '#000'; l.fillRect(0, 0, S, S);
  const blk = (x, y, w, hh, hv, tone, line = 0.3) => { for (const dx of [0, -S, S]) { if (x + dx + w < 0 || x + dx > S) continue; h.fillStyle = `rgb(${hv},${hv},${hv})`; h.fillRect(x + dx, y, w, hh); a.fillStyle = tone; a.fillRect(x + dx, y, w, hh); if (line) { a.strokeStyle = `rgba(0,0,0,${line})`; a.lineWidth = 1; a.strokeRect(x + dx + 0.5, y + 0.5, w - 1, hh - 1); } } };
  const lamp = (x, y, w, hh, c) => { const k = R(); l.fillStyle = c || (k < 0.76 ? `rgba(255,${196 + R() * 40 | 0},${118 + R() * 50 | 0},${0.5 + R() * 0.5})` : k < 0.93 ? 'rgba(110,228,255,0.95)' : 'rgba(255,74,40,0.95)'); for (const dx of [0, -S, S]) l.fillRect(x + dx, y, w, hh); };
  // hull plates: large panels a few shades apart
  for (let j = 0; j < 8; j++) for (let i = 0; i < 6; i++) { const g = 124 + R() * 30 | 0; blk(i * S / 6, j * S / 8, S / 6, S / 8, 24, `rgb(${g},${g + 3},${g + 10})`, 0.28); }
  // radiator and solar fields, landing aprons
  for (let i = 0; i < 16; i++) { const w = 60 + R() * 150 | 0, hh = 36 + R() * 90 | 0, x = (R() * S / 8 | 0) * 8, y = 56 + (R() * (S - 112 - hh) / 8 | 0) * 8, dk = R() < 0.65; blk(x, y, w, hh, dk ? 14 : 30, dk ? (R() < 0.5 ? '#232936' : '#343943') : '#a9adb5', 0.5); if (dk) { a.strokeStyle = 'rgba(120,140,170,0.22)'; for (let q = 6; q < w; q += 6) { a.beginPath(); a.moveTo(x + q + 0.5, y); a.lineTo(x + q + 0.5, y + hh); a.stroke(); } } else for (let q = 8; q < w - 4; q += 12) lamp(x + q, y + hh / 2, 2, 2, 'rgba(110,228,255,0.9)'); }
  // structures: clustered city blocks, a few tall ones
  for (let c = 0; c < 46; c++) {
    const cx = R() * S, cy = 80 + R() * (S - 160), n = 4 + (R() * 10 | 0), sp = 30 + R() * 60;
    for (let i = 0; i < n; i++) {
      const w = 8 + (R() * R() * 52 | 0), hh = 8 + (R() * R() * 44 | 0), x = ((cx + (R() - 0.5) * sp * 2) / 4 | 0) * 4, y = Math.max(44, Math.min(S - 44 - hh, ((cy + (R() - 0.5) * sp * 2) / 4 | 0) * 4)), hv = 44 + (R() * R() * 205 | 0), g = 104 + R() * 86 | 0;
      blk(x, y, w, hh, hv, `rgb(${g},${g + 2},${g + 9})`); a.fillStyle = 'rgba(255,255,255,0.12)'; a.fillRect(x + 2, y + 2, w - 4, 2);
      for (let k = 0, m = 1 + (w * hh / 70 | 0); k < m; k++) if (R() < 0.7) lamp(x + R() * w, y + R() * hh, R() < 0.2 ? 5 : 2, 2);
    }
    for (let k = 0; k < 3; k++) lamp(cx - sp + R() * sp, cy + (R() - 0.5) * sp * 2, 30 + R() * 90, 1.6);            // lit streets
  }
  // lines that run right round the ring: rails, trenches, pipe runs (they converge up the arch and give it scale)
  for (let i = 0; i < 9; i++) { const y = 60 + (R() * (S - 120) / 4 | 0) * 4, k = R(); if (Math.abs(y - S / 2) < 60) continue; if (k < 0.4) blk(0, y, S, 5 + R() * 7 | 0, 5, '#30343c', 0); else if (k < 0.8) blk(0, y, S, 4 + R() * 3 | 0, 130, '#b3b7c0', 0); else { blk(0, y, S, 3, 90, '#70757e', 0); blk(0, y + 6, S, 3, 90, '#70757e', 0); } if (k > 0.5) for (let x = 0; x < S; x += 9) lamp(x, y + 1, 4, 1.6, k > 0.8 ? 'rgba(110,228,255,0.8)' : 'rgba(255,214,150,0.8)'); }
  // spine: two rails and a service channel down the middle, terraces against the rim walls
  blk(0, S / 2 - 34, S, 10, 150, '#aeb2bb'); blk(0, S / 2 + 24, S, 10, 150, '#aeb2bb'); blk(0, S / 2 - 24, S, 48, 6, '#2b2f37');
  for (let x = 0; x < S; x += 10) { lamp(x, S / 2 - 1.5, 6, 3, 'rgba(110,228,255,0.95)'); lamp(x, S / 2 - 28, 3, 2); lamp(x, S / 2 + 27, 3, 2); }
  blk(0, 0, S, 24, 170, '#a2a6af'); blk(0, 24, S, 16, 100, '#8d919a'); blk(0, S - 24, S, 24, 170, '#a2a6af'); blk(0, S - 40, S, 16, 100, '#8d919a');
  for (let x = 0; x < S; x += 12) { lamp(x, 26, 5, 2); lamp(x, S - 28, 5, 2); }
  // section frames: a main rib at the tile seam and a lighter one halfway
  blk(-15, 0, 30, S, 215, '#bbbfc8'); blk(-23, 0, 8, S, 120, '#8e929b'); blk(15, 0, 8, S, 120, '#8e929b'); blk(S / 2 - 8, 0, 16, S, 120, '#9a9ea8');
  for (let y = 6; y < S; y += 14) { l.fillStyle = 'rgba(255,74,40,0.95)'; l.fillRect(0, y, 3, 3); l.fillRect(S - 3, y, 3, 3); lamp(S / 2 - 1.5, y, 3, 3, 'rgba(255,214,150,0.9)'); }
  return { alb: tex(ca, true), hgt: tex(ch, false), lit: tex(cl, true) };
}

// ------------------------------------------------------------------------------------------------ hull modules
const tone = (t, b = 1.03) => [t, t, t * b];
function wallPart(H, variant, R, L = 6, D = 3.2) {
  const P = new Part(), zm = -0.82;
  const front = [[0, 0], [0, 0.5], [-0.1, 0.6], [-0.72, 2.5], [-0.72, 2.62], [-0.48, 2.76], [-0.48, 3.0], [zm, 3.12], [zm, H - 1.05], [-0.46, H - 0.85], [-0.46, H - 0.1], [-0.56, H], [-D / 2, H]];
  const cols = [0.48, 0.5, 0.96, 0.5, 0.42, 0.42, 0.5, 0.9, 0.66, 0.6, 0.6, 0.78].map((t) => tone(t));
  P.ext('hull', front, 0, L, { cols }); P.ext('hull', front.map(([z, y]) => [-D - z, y]), 0, L, { cols, inv: true });
  const dk = tone(0.5, 1.06), tall = H > 8;
  if (variant === 0) {            // pipe run on brackets
    const y1 = tall ? 4.1 : 3.9, z1 = zm + 0.44;
    P.tube('dark', [0.3, y1, z1], [L - 0.3, y1, z1], 0.3, { m: 10 }); P.tube('dark', [0.3, y1, z1], [0.3, y1, zm - 0.1], 0.3, { m: 8 }); P.tube('dark', [L - 0.3, y1, z1], [L - 0.3, y1, zm - 0.1], 0.3, { m: 8 });
    for (const [y, z] of [[y1 + 0.78, zm + 0.27], [y1 + 1.2, zm + 0.27]]) P.tube('dark', [0, y, z], [L, y, z], 0.15, { m: 5 });
    for (const x of [1, 3, 5]) { P.tube('dark', [x - 0.07, y1, z1], [x + 0.07, y1, z1], 0.37, { m: 8, col: tone(0.6) }); P.box('hull', x - 0.1, y1 - 0.5, zm - 0.05, x + 0.1, y1 + 1.45, zm + 0.16, { col: tone(0.42) }); }
    if (tall) P.box('glow', 0.7, H - 1.75, zm, 2.1, H - 1.63, zm + 0.04, { col: CY, skip: '-z' });
  } else if (variant === 1) {     // louvered vent bay with a light strip over it
    const y0 = 4.0, y1 = tall ? 5.6 : 5.2, z = zm + 0.05;
    P.decal('louv', [0.8, y0, z], [5.2, y0, z], [5.2, y1, z], [0.8, y1, z], 0, 0.5, [0, 0, 1]);
    P.box('hull', 0.68, y0 - 0.12, zm, 5.32, y0, zm + 0.12, { col: tone(0.45) }); P.box('hull', 0.68, y1, zm, 5.32, y1 + 0.12, zm + 0.12, { col: tone(0.45) });
    P.box('hull', 0.68, y0, zm, 0.8, y1, zm + 0.12, { col: tone(0.45) }); P.box('hull', 5.2, y0, zm, 5.32, y1, zm + 0.12, { col: tone(0.45) });
    P.box('glow', 1.3, y1 + 0.42, zm, 4.7, y1 + 0.52, zm + 0.04, { col: CY, skip: '-z' });
    if (tall) { const s = P.decal.bind(P); s('sign', [0.5, 6.9, z], [1.4, 6.9, z], [1.4, 7.8, z], [0.5, 7.8, z], (Math.floor(R() * 8) + 0.07) / 8, (Math.floor(R() * 8) + 0.93) / 8, [0, 0, 1]); }
  } else if (variant === 2) {     // hazard band and a section number
    const z = zm + 0.03; P.decal('haz', [0, 3.2, z], [L, 3.2, z], [L, 3.84, z], [0, 3.84, z], 0, L / 8, [0, 0, 1]);
    const dh = tall ? 2.0 : 1.3, dy = tall ? 5.4 : 4.3;
    P.decal('red', [4.0, dy + 0.2, z], [5.6, dy + 0.2, z], [5.6, dy + 0.75, z], [4.0, dy + 0.75, z], 0.1, 0.3, [0, 0, 1]);
    if (tall) P.box('glow', 3.9, H - 1.75, zm, 5.3, H - 1.63, zm + 0.04, { col: CY, skip: '-z' });
  } else {                        // conduit bundle, junction box, indicator
    for (let k = 0; k < 5; k++) P.tube('dark', [1.9 + k * 0.19, 3.12, zm + 0.09], [1.9 + k * 0.19, H - 1.05, zm + 0.09], 0.062, { m: 5 });
    for (const y of [3.9, 5.6, H - 2.0]) if (y < H - 1.3) P.box('hull', 1.75, y, zm, 2.85, y + 0.1, zm + 0.19, { col: tone(0.4) });
    P.cbox('hull', 3.5, 4.3, zm - 0.02, 4.7, 5.5, zm + 0.3, 0.04, { col: dk, skip: '-z' }); P.box('glow', 3.62, 5.28, zm + 0.3, 3.74, 5.38, zm + 0.32, { col: RD, skip: '-z' });
    P.box('glow', 5.0, 4.0, zm, 5.1, tall ? 7.6 : 5.6, zm + 0.04, { col: CY, skip: '-z' });
    const z = zm + 0.03; P.decal('red', [0.4, 3.3, z], [1.5, 3.3, z], [1.5, 3.7, z], [0.4, 3.7, z], 0.4, 0.55, [0, 0, 1]);
  }
  // hand rails along both edges of the top
  if (QD > 1) for (const z of [-0.62, -D + 0.56]) { P.box('dark', 0, H + 1.0, z, L, H + 1.06, z + 0.06, { col: dk, skip: '-x+x' }); if (z > -1) { P.box('dark', 0, H + 0.52, z, L, H + 0.57, z + 0.05, { col: dk, skip: '-x+x-y' }); for (const x of [0.02, 2, 4]) P.box('dark', x, H, z, x + 0.07, H + 1.0, z + 0.06, { col: dk, skip: '-y+y' }); } }
  return P;
}
function buttressPart(H, D, glow) {
  const P = new Part();
  P.box('hull', -0.55, 0, -0.35, 0.55, 1.25, 0.36, { col: tone(0.4), skip: '-y-z' }); P.cbox('hull', -0.42, 1.1, -1.0, 0.42, H + 0.35, -0.3, 0.07, { col: tone(0.74), skip: '-y-z' });
  if (QD > 0) P.box('hull', -0.55, 0, -D - 0.36, 0.55, 1.25, -D + 0.35, { col: tone(0.4), skip: '-y+z' }); P.box('hull', -0.42, 1.1, -D + 0.3, 0.42, H + 0.35, -D + 1.0, { col: tone(0.74), skip: '-y+z' });
  if (glow) P.box('glow', -0.05, 3.4, -0.3, 0.05, H - 1.7, -0.27, { col: CY, skip: '-z' });
  return P;
}
function pylonPart(H, D) {
  const P = new Part();
  P.cbox('hull', -0.75, 0, -D - 0.22, 0.75, H + 0.7, 0.34, 0.1, { col: tone(0.66) }); P.box('hull', -0.9, 0, -D - 0.36, 0.9, 1.0, 0.48, { col: tone(0.38) });
  for (const [z, sz] of [[0.35, 1], [-D - 0.23, -1]]) P.decal('haz', [-0.6 * sz, 1.3, z], [0.6 * sz, 1.3, z], [0.6 * sz, 1.95, z], [-0.6 * sz, 1.95, z], 0.02, 0.17, [0, 0, sz]);
  P.box('blink', -0.12, H + 0.7, -D / 2 - 0.12, 0.12, H + 0.95, -D / 2 + 0.12, { col: RD });
  return P;
}
function penthousePart(H, R, L = 6, D = 3.2) {
  const P = new Part(), z0 = -0.98, z1 = -D + 0.5, y1 = H + 3.5, c = tone(0.7 + R() * 0.2);
  P.ext('hull', [[z0, H], [z0, y1 - 0.3], [z0 - 0.3, y1], [(z0 + z1) / 2, y1]], 0, L, { col: c }); P.ext('hull', [[z1, H], [z1, y1 - 0.3], [z1 + 0.3, y1], [(z0 + z1) / 2, y1]], 0, L, { col: c, inv: true });
  P.quad('hull', [0, H, z1], [0, H, z0], [0, y1, z0], [0, y1, z1], { col: c, out: [-1, 0, 0] }); P.quad('hull', [L, H, z1], [L, H, z0], [L, y1, z0], [L, y1, z1], { col: c, out: [1, 0, 0] });
  const u = R();
  P.decal('win', [0.25, H + 0.9, z0 + 0.03], [L - 0.25, H + 0.9, z0 + 0.03], [L - 0.25, H + 2.5, z0 + 0.03], [0.25, H + 2.5, z0 + 0.03], u, u + 0.2, [0, 0, 1]);
  P.decal('win', [L - 0.25, H + 0.9, z1 - 0.03], [0.25, H + 0.9, z1 - 0.03], [0.25, H + 2.5, z1 - 0.03], [L - 0.25, H + 2.5, z1 - 0.03], u + 0.4, u + 0.6, [0, 0, -1]);
  return P;
}
function parapetPart(L = 6) {
  const P = new Part(), dk = tone(0.5, 1.06);
  P.ext('hull', [[0, 0], [0, 0.42], [-0.08, 0.5], [-0.82, 0.5], [-0.9, 0.42], [-0.9, 0]], 0, L, { cols: [0.5, 0.56, 0.84, 0.56, 0.5].map((t) => tone(t)) });
  P.box('dark', 0, 1.5, -0.48, L, 1.57, -0.41, { col: dk, skip: '-x+x' }); if (QD > 0) P.box('dark', 0, 1.0, -0.47, L, 1.05, -0.42, { col: dk, skip: '-x+x-y' });
  if (QD > 0) for (const x of [0.02, 2, 4]) P.box('dark', x, 0.5, -0.48, x + 0.07, 1.5, -0.41, { col: dk, skip: '-y+y' });
  return P;
}
function barsPart(col) { const P = new Part(); for (const x of [0.9, 3.7]) P.box('glow', x, 0.17, 0, x + 1.4, 0.29, 0.035, { col, skip: '-z-y' }); return P; }
function stripPart(col, len = 1.2) { const P = new Part(); P.box('glow', -len / 2, 0.06, 0, len / 2, 0.15, 0.03, { col, skip: '-z-y' }); return P; }
function floorLightPart(col) { const P = new Part(); P.box('glow', -0.45, 0.006, -0.07, 0.45, 0.022, 0.07, { col, skip: '-y' }); return P; }
function mastPart() {
  const P = new Part(), dk = tone(0.55, 1.05);
  P.tube('dark', [0, 0, -0.45], [0, 8.6, -0.45], 0.13, { r1: 0.08, m: 8, col: dk }); P.tube('dark', [0, 8.5, -0.45], [0, 8.95, 2.0], 0.055, { m: 6, col: dk });
  P.cbox('dark', -0.34, 8.8, 1.5, 0.34, 8.98, 2.7, 0.03, { col: dk, skip: '' }); P.box('glow', -0.27, 8.78, 1.6, 0.27, 8.8, 2.6, { col: WH, skip: '+y' });
  P.cbox('hull', -0.25, 0, -0.7, 0.25, 0.9, -0.2, 0.04, { col: tone(0.4) });
  return P;
}
function boardPart(flip, posts) {
  const P = new Part(), y0 = posts ? 1.7 : 0;
  P.cbox('dark', -1.72, y0, -0.3, 1.72, y0 + 1.8, 0, 0.05, { col: tone(0.32), skip: '' });
  P.quad('screen', [-1.56, y0 + 0.12, 0.012], [1.56, y0 + 0.12, 0.012], [1.56, y0 + 1.68, 0.012], [-1.56, y0 + 1.68, 0.012], { uv: flip ? [1, 0, 0, 1] : [0, 0, 1, 1], out: [0, 0, 1] });
  if (posts) for (const x of [-1.3, 1.3]) P.tube('dark', [x, 0, -0.15], [x, y0, -0.15], 0.09, { m: 6, col: tone(0.5) });
  return P;
}
function gantryPart(hs, col, d0, d1) {
  const P = new Part(), y0 = 7.0, y1 = 8.3, zf = 0.55, dk = tone(0.5, 1.06), x0 = -hs - 0.6, x1 = hs + 0.6;
  for (const sx of [-1, 1]) {
    const x = sx * hs;
    P.cbox('hull', x - 0.27, 0, -0.36, x + 0.27, y1, 0.36, 0.05, { col: tone(0.72) }); P.cbox('hull', x - 0.4, 0, -0.5, x + 0.4, 0.95, 0.5, 0.06, { col: tone(0.38) });
    for (const sz of [-1, 1]) P.decal('haz', [x - 0.3 * sz, 1.1, 0.365 * sz], [x + 0.3 * sz, 1.1, 0.365 * sz], [x + 0.3 * sz, 1.7, 0.365 * sz], [x - 0.3 * sz, 1.7, 0.365 * sz], 0, 0.075, [0, 0, sz]);
    P.box('blink', x - 0.1, y1 + 0.02, -0.1, x + 0.1, y1 + 0.28, 0.1, { col: RD });
  }
  for (const z of [-zf, zf]) for (const y of [y0, y1]) P.box('dark', x0, y - 0.08, z - 0.08, x1, y + 0.08, z + 0.08, { skip: '', col: dk });
  const nb = Math.round((x1 - x0) / 1.4), bw = (x1 - x0) / nb;
  for (let i = 0; i <= nb; i++) {
    const xa = x0 + i * bw, xb = xa + bw;
    for (const z of [-zf, zf]) { P.tube('dark', [xa, y0, z], [xa, y1, z], 0.045, { m: 4, flat: 1, col: dk }); if (i < nb) P.tube('dark', i % 2 ? [xa, y1, z] : [xa, y0, z], i % 2 ? [xb, y0, z] : [xb, y1, z], 0.045, { m: 4, flat: 1, col: dk }); }
    P.tube('dark', [xa, y1, -zf], [xa, y1, zf], 0.045, { m: 4, flat: 1, col: dk }); P.tube('dark', [xa, y0, -zf], [xa, y0, zf], 0.045, { m: 4, flat: 1, col: dk });
  }
  P.box('dark', -hs + 1.1, y0 - 0.14, -0.16, hs - 1.1, y0 - 0.08, 0.16, { skip: '', col: tone(0.4) }); P.box('glow', -hs + 1.2, y0 - 0.2, -0.1, hs - 1.2, y0 - 0.14, 0.1, { col, skip: '+y' });
  // sign plate facing the oncoming cars, and its mirror for the other way
  for (const sz of [-1, 1]) {
    const z = sz * (zf + 0.1);
    P.cbox('hull', -2.3, y0 + 0.12, Math.min(z, z + sz * 0.1), 2.3, y1 - 0.12, Math.max(z, z + sz * 0.1), 0.03, { col: tone(0.2), skip: '' });
    const zz = z + sz * 0.115; P.digit(d0, -0.55 * sz, y0 + 0.22, 0.5, 0.86, zz, sz); P.digit(d1, 0.02 * sz, y0 + 0.22, 0.5, 0.86, zz, sz);
    for (const sx of [-1, 1]) { const xa = sx * 1.25 - 0.8, xb = sx * 1.25 + 0.8; P.decal('haz', [xa * sz, y0 + 0.3, zz], [xb * sz, y0 + 0.3, zz], [xb * sz, y0 + 1.0, zz], [xa * sz, y0 + 1.0, zz], 0, 0.2, [0, 0, sz]); }
  }
  P.tube('dark', [x0, y1 + 0.3, -0.22], [x1, y1 + 0.3, -0.22], 0.17, { m: 8, cap: 3 }); P.tube('dark', [x0, y1 + 0.22, 0.25], [x1, y1 + 0.22, 0.25], 0.09, { m: 6, cap: 3 });
  return P;
}
function pipeBridgePart(hs) {
  const P = new Part(), y = 9.3, r = 0.95, xe = hs + 2.4, lt = tone(0.86);
  P.tube('hull', [-xe, y, 0], [xe, y, 0], r, { m: 14, col: tone(0.62), t: 3 }); P.tube('dark', [-xe, y + 0.25, 1.55], [xe, y + 0.25, 1.55], 0.34, { m: 9, cap: 3 });
  for (let x = -xe + 1.2; x < xe; x += 3.2) P.tube('dark', [x - 0.13, y, 0], [x + 0.13, y, 0], r + 0.15, { m: 14, cap: 3, col: tone(0.6) });
  for (const sx of [-1, 1]) {
    P.tube('hull', [sx * xe, y, 0], [sx * (xe + 1.3), y - 0.55, 0], r, { m: 14, col: tone(0.62), t: 3 }); P.tube('hull', [sx * (xe + 1.3), y - 0.55, 0], [sx * (xe + 1.85), y - 1.9, 0], r, { m: 14, col: tone(0.62), t: 3 });
    P.tube('hull', [sx * (xe + 1.85), y - 1.9, 0], [sx * (xe + 1.85), -0.5, 0], r, { m: 14, col: tone(0.62), t: 3 }); P.tube('dark', [sx * (xe + 1.85), 1.2, 0], [sx * (xe + 1.85), 1.5, 0], r + 0.15, { m: 14, cap: 3, col: tone(0.6) });
    const x = sx * hs;
    P.cbox('hull', x - 0.3, y - r - 0.5, -1.55, x + 0.3, y - r - 0.06, 1.95, 0.04, { col: tone(0.6), skip: '' });
    for (const z of [-1.3, 1.7]) { P.cbox('hull', x - 0.2, 0, z - 0.2, x + 0.2, y - r - 0.4, z + 0.2, 0.04, { col: tone(0.7) }); P.cbox('hull', x - 0.32, 0, z - 0.32, x + 0.32, 0.8, z + 0.32, 0.05, { col: tone(0.38) }); }
    P.tube('dark', [x, 0.9, -1.3], [x, y - r - 0.5, 1.7], 0.05, { m: 4, flat: 1 }); P.box('blink', x - 0.1, y + r + 0.02, -0.1, x + 0.1, y + r + 0.26, 0.1, { col: RD });
  }
  return P;
}
function ribPart(hw, H) {
  const P = new Part();
  P.cbox('hull', -hw, H - 0.15, -0.36, hw, H + 0.85, 0.36, 0.06, { col: tone(0.6), skip: '' });
  for (const sx of [-1, 1]) P.tube('dark', [sx * (hw - 1.5), H - 2.7, 0], [sx * (hw - 4.2), H - 0.1, 0], 0.13, { m: 6 });
  P.box('glow', -hw + 4.4, H - 0.21, -0.06, hw - 4.4, H - 0.15, 0.06, { col: CY, skip: '+y' });
  return P;
}
// megastructure block: beveled mass with window bands, an upper tier, roof clutter, a mast
function megaPart(w, d, h, R, o = {}) {
  const P = new Part(), T = o.t || 10, tn = 0.5 + R() * 0.4, col = tone(tn), b = Math.min(1.3, w * 0.03), uo = R(), vo = R();
  P.cbox('hull', -w / 2, 0, -d / 2, w / 2, h, d / 2, b, { col, t: T, uo, vo });
  const faces = [[w, d / 2, 0], [d, w / 2, 1], [w, d / 2, 2], [d, w / 2, 3]];      // [face width, distance from centre, quarter turn]
  const onFace = (q, x, z) => (q === 0 ? [x, z] : q === 1 ? [z, -x] : q === 2 ? [-x, -z] : [-z, x]);
  const band = (row, fw, dist, q, y0, y1, x0, x1, u0, u1) => {
    const p = (x, y) => { const [px, pz] = onFace(q, x, dist + 0.07); return [px, y, pz]; }, n = onFace(q, 0, 1);
    P.decal(row, p(x0, y0), p(x1, y0), p(x1, y1), p(x0, y1), u0, u1, [n[0], 0, n[1]]);
  };
  const vis = Math.min(h, o.vis || h), nb = o.lite ? 1 : 1 + Math.floor(R() * 3);
  for (let k = 0; k < nb; k++) {
    const bh = o.small ? 2.6 + R() * 1.4 : 4.5 + R() * 4.5, y0 = h - 2.5 - R() * Math.max(1, vis - bh - 5) - bh; if (y0 < h - vis) continue;
    for (const [fw, dist, q] of faces) { if (R() < 0.25) continue; const m = b + 1 + R() * fw * 0.15, u = R(); band('win', fw, dist, q, y0, y0 + bh, -fw / 2 + m, fw / 2 - m, u, u + (fw - 2 * m) / (bh * 4)); }
  }
  if (!o.lite && R() < 0.3) { const y0 = h - vis * (0.3 + R() * 0.5); for (const [fw, dist, q] of faces) band(R() < 0.6 ? 'red' : 'haz', fw, dist, q, y0, y0 + (o.small ? 0.7 : 2.2), -fw / 2 + b, fw / 2 - b, 0, fw / (o.small ? 8 : 26)); }
  if (!o.lite && R() < 0.22) { const [fw, dist, q] = faces[Math.floor(R() * 4)], dh = o.small ? 2 : 7 + R() * 5, y0 = h - 3 - dh - R() * 4, p = (x, y) => { const [px, pz] = onFace(q, x, dist + 0.09); return [px, y, pz]; }, n = onFace(q, 0, 1);
    for (let k = 0; k < 2; k++) { const x = -fw * 0.3 + k * dh * 0.55, dg = Math.floor(R() * 16); P.decal('dig', p(x, y0), p(x + dh * 0.5, y0), p(x + dh * 0.5, y0 + dh), p(x, y0 + dh), dg / 16 + 0.004, (dg + 1) / 16 - 0.004, [n[0], 0, n[1]]); } }
  let top = h;
  if (o.kind === 'tower' && !o.lite) {              // setbacks, light strips up the corners, a mast
    let y = h, ww = w, dd = d;
    for (let k = 0; k < 2; k++) {
      ww *= 0.72; dd *= 0.72; const hh = h * (0.14 + R() * 0.16), bh = Math.min(5.5, hh * 0.5), u = R(), y0 = y + hh - bh - 1.2;
      P.cbox('hull', -ww / 2, y, -dd / 2, ww / 2, y + hh, dd / 2, b * 0.6, { col: tone(tn * (0.85 + R() * 0.3)), t: T, uo: vo, vo: uo });
      for (const [fw, dist, q] of [[ww, dd / 2, 0], [dd, ww / 2, 1], [ww, dd / 2, 2], [dd, ww / 2, 3]]) band('win', fw, dist, q, y0, y0 + bh, -fw / 2 + 1, fw / 2 - 1, u + q * 0.21, u + q * 0.21 + (fw - 2) / (bh * 4));
      y += hh;
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.box('glow', sx * (w / 2 - 1.4) - 0.22, h * 0.3, sz * (d / 2 + 0.1) - 0.06, sx * (w / 2 - 1.4) + 0.22, h - 2, sz * (d / 2 + 0.1) + 0.06, { col: CY.map((v) => v * 0.8), skip: '' });
    P.tube('dark', [0, y, 0], [0, y + 22 + R() * 26, 0], 0.5, { r1: 0.12, m: 5 }); const mt = P.m.dark.p[P.m.dark.p.length - 2]; P.box('blink', -0.45, mt, -0.45, 0.45, mt + 0.9, 0.45, { col: RD, skip: '' });
  } else if (o.kind === 'plat' && !o.lite) {       // tank farm on the roof
    for (let k = 0, n = 2 + Math.floor(R() * 3); k < n; k++) { const r = 3.5 + R() * 4.5, x = (R() - 0.5) * (w - 2 * r - 4), z = (R() - 0.5) * (d - 2 * r - 4), th = 5 + R() * 10; P.tube('hull', [x, h, z], [x, h + th, z], r, { m: 12, col: tone(tn * (0.9 + R() * 0.3)), t: 8 }); P.tube('hull', [x, h + th, z], [x, h + th + r * 0.25, z], r, { r1: r * 0.45, m: 12, col: tone(tn * 0.8), cap: 1, t: 8 }); }
  } else if (!o.lite && R() < 0.7) {
    const w2 = w * (0.35 + R() * 0.4), d2 = d * (0.35 + R() * 0.4), h2 = (o.small ? 3 : 8) + R() * (o.small ? 5 : 30), ox = (R() - 0.5) * (w - w2) * 0.8, oz = (R() - 0.5) * (d - d2) * 0.8, c2 = tone(tn * (0.8 + R() * 0.35));
    P.cbox('hull', ox - w2 / 2, h, oz - d2 / 2, ox + w2 / 2, h + h2, oz + d2 / 2, b * 0.6, { col: c2, t: T, uo: vo, vo: uo });
    const bh = Math.min(h2 * 0.5, o.small ? 2.4 : 6), y0 = h + h2 - bh - 1.5, u = R();
    P.decal('win', [ox - w2 / 2 + 1, y0, oz + d2 / 2 + 0.07], [ox + w2 / 2 - 1, y0, oz + d2 / 2 + 0.07], [ox + w2 / 2 - 1, y0 + bh, oz + d2 / 2 + 0.07], [ox - w2 / 2 + 1, y0 + bh, oz + d2 / 2 + 0.07], u, u + (w2 - 2) / (bh * 4), [0, 0, 1]);
    P.decal('win', [ox - w2 / 2 - 0.07, y0, oz - d2 / 2 + 1], [ox - w2 / 2 - 0.07, y0, oz + d2 / 2 - 1], [ox - w2 / 2 - 0.07, y0 + bh, oz + d2 / 2 - 1], [ox - w2 / 2 - 0.07, y0 + bh, oz - d2 / 2 + 1], u + 0.3, u + 0.3 + (d2 - 2) / (bh * 4), [-1, 0, 0]);
    if (R() < 0.5) { top = h + h2; P.tube('dark', [ox, top, oz], [ox, top + 14 + R() * 30, oz], o.small ? 0.12 : 0.45, { r1: 0.1, m: 5 }); const mt = P.m.dark.p[P.m.dark.p.length - 2]; P.box('blink', ox - 0.4, mt, oz - 0.4, ox + 0.4, mt + 0.8, oz + 0.4, { col: RD, skip: '' }); }
  }
  if (!o.lite) for (let k = 0, n = 2 + Math.floor(R() * 4); k < n; k++) { const cw = (o.small ? 1 : 3) + R() * (o.small ? 2 : 8), cd = (o.small ? 1 : 3) + R() * (o.small ? 2 : 8), x = (R() - 0.5) * (w - cw - 2 * b), z = (R() - 0.5) * (d - cd - 2 * b); P.box('hull', x - cw / 2, h, z - cd / 2, x + cw / 2, h + (o.small ? 0.6 : 1.5) + R() * (o.small ? 1.2 : 4), z + cd / 2, { col: tone(tn * (0.6 + R() * 0.5)), t: 8 }); }
  if (R() < 0.3) { const [fw, dist, q] = faces[Math.floor(R() * 4)], th = o.small ? 0.12 : 0.4, p = (x, y, e) => { const [px, pz] = onFace(q, x, dist + e); return [px, y, pz]; }, a = p(-fw / 2 + 2, h - 1.4, 0.05), c = p(fw / 2 - 2, h - 1.4 + th, 0.14);
    P.box('glow', Math.min(a[0], c[0]), a[1], Math.min(a[2], c[2]), Math.max(a[0], c[0]), c[1], Math.max(a[2], c[2]), { col: CY.map((v) => v * 0.8), skip: '' }); }
  return P;
}
function tankPart(r, h, R) {
  const P = new Part(), c = tone(0.72 + R() * 0.2);
  P.tube('hull', [0, -0.5, 0], [0, h, 0], r, { m: 14, col: c, t: 6 }); P.tube('hull', [0, h, 0], [0, h + r * 0.28, 0], r, { r1: r * 0.5, m: 14, col: tone(0.62), cap: 1, t: 6 });
  P.tube('dark', [0, h * 0.62, 0], [0, h * 0.62 + 0.35, 0], r + 0.06, { m: 14, col: tone(0.5) });
  P.tube('dark', [r + 0.5, 0, 0], [r + 0.5, h * 0.8, 0], 0.22, { m: 7 }); P.tube('dark', [r + 0.5, h * 0.8, 0], [r - 0.2, h * 0.8, 0], 0.22, { m: 7 });
  P.box('glow', -0.2, h + r * 0.28, -0.2, 0.2, h + r * 0.28 + 0.25, 0.2, { col: CY });
  return P;
}
function towerPart(R) {
  const P = new Part(), h = 20 + R() * 12;
  P.cbox('hull', -1.6, 0, -1.6, 1.6, 2.6, 1.6, 0.14, { col: tone(0.45) }); P.tube('hull', [0, 2.4, 0], [0, h, 0], 0.62, { r1: 0.36, m: 9, col: tone(0.84) });
  P.tube('dark', [0, h * 0.72, 0], [0, h * 0.72 + 0.22, 0], 1.7, { m: 10, cap: 3, col: tone(0.5) }); P.tube('dark', [0, h, 0], [0, h + 0.3, 0], 1.1, { m: 10, cap: 3, col: tone(0.5) });
  P.tube('dark', [0, h + 0.3, 0], [0, h + 8, 0], 0.07, { m: 5 }); P.box('blink', -0.14, h + 8, -0.14, 0.14, h + 8.3, 0.14, { col: RD, skip: '' });
  P.tube('hull', [0.9, h + 0.3, 0], [1.5, h + 1.5, 0.3], 0.1, { r1: 1.0, m: 10, col: tone(0.9) });
  for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 0.4, x = Math.cos(a) * 1.5, z = Math.sin(a) * 1.5; P.box('glow', x - 0.14, h * 0.72 - 0.07, z - 0.14, x + 0.14, h * 0.72, z + 0.14, { col: WH, skip: '+y' }); }
  P.box('glow', -1.62, 1.3, -0.5, -1.6, 1.42, 0.5, { col: CY, skip: '' }); P.box('glow', 1.6, 1.3, -0.5, 1.62, 1.42, 0.5, { col: CY, skip: '' });
  return P;
}

// ------------------------------------------------------------------------------------------------ district pieces
function hangarPart(R, num) {
  const P = new Part(), W = 30, Dp = 20, H = 13, dw = 9, dh = 8.6, c = tone(0.68 + R() * 0.16), T = 8, uo = R(), vo = R();
  P.cbox('hull', -W / 2, 0, -Dp, -dw, H, 0, 0.25, { col: c, t: T, uo, vo }); P.cbox('hull', dw, 0, -Dp, W / 2, H, 0, 0.25, { col: c, t: T, uo, vo });
  P.box('hull', -dw, dh, -Dp, dw, H, 0, { col: tone(0.6), t: T, uo, vo, skip: '+x-x' });
  P.quad('hull', [-dw, 0, -Dp + 0.4], [dw, 0, -Dp + 0.4], [dw, dh, -Dp + 0.4], [-dw, dh, -Dp + 0.4], { col: tone(0.3), out: [0, 0, 1], t: T });
  P.decal('win', [-dw + 1.5, 2.2, -Dp + 0.45], [dw - 1.5, 2.2, -Dp + 0.45], [dw - 1.5, 5.4, -Dp + 0.45], [-dw + 1.5, 5.4, -Dp + 0.45], uo, uo + (2 * dw - 3) / 12.8, [0, 0, 1]);
  const warm = [2.4, 1.9, 1.2];
  for (const x of [-5.4, 0, 5.4]) P.box('glow', x - 0.16, dh - 0.07, -Dp + 2, x + 0.16, dh - 0.01, -2.5, { col: warm, skip: '+y' });
  for (const sx of [-1, 1]) {                          // hazard jambs, light strips up the door edges, roof beacons
    const x = sx * (dw + 0.02);
    P.decal('haz', [x + sx * 0.9, 0.2, 0.03], [x + sx * 0.9, dh, 0.03], [x, dh, 0.03], [x, 0.2, 0.03], 0, dh / 7, [0, 0, 1]);
    P.box('glow', x + sx * 1.1 - 0.06, 0.5, 0, x + sx * 1.1 + 0.06, dh, 0.05, { col: CY, skip: '-z' });
    P.box('blink', sx * (W / 2 - 1) - 0.2, H, -1.2, sx * (W / 2 - 1) + 0.2, H + 0.4, -0.8, { col: RD });
  }
  P.decal('haz', [-dw, dh + 0.1, 0.03], [dw, dh + 0.1, 0.03], [dw, dh + 0.9, 0.03], [-dw, dh + 0.9, 0.03], 0, 2 * dw / 8, [0, 0, 1]);
  P.digit(Math.floor(num / 10) % 10, -1.9, dh + 1.2, 1.8, 3.0, 0.04); P.digit(num % 10, 0.1, dh + 1.2, 1.8, 3.0, 0.04);
  P.box('hull', -W / 2 + 3, H, -Dp + 3, -W / 2 + 11, H + 2.4, -Dp + 9, { col: tone(0.5), t: T }); P.box('hull', 2, H, -Dp + 5, 9, H + 1.3, -6, { col: tone(0.58), t: T });
  if (R() < 0.65) {                                    // a shuttle parked inside
    const x = (R() - 0.5) * 5, z0 = -Dp + 3.5, lt = tone(0.86);
    P.tube('hull', [x, 2.5, z0], [x, 2.5, z0 + 8], 1.5, { m: 10, col: lt, cap: 2 }); P.tube('hull', [x, 2.5, z0 + 8], [x, 2.2, z0 + 11.5], 1.5, { r1: 0.45, m: 10, col: lt, cap: 1 });
    P.box('hull', x - 5.2, 2.0, z0 + 0.6, x + 5.2, 2.22, z0 + 4.2, { col: tone(0.7), skip: '' }); P.box('hull', x - 0.1, 3.6, z0 + 0.2, x + 0.1, 6.0, z0 + 2.6, { col: tone(0.7), skip: '' });
    for (const sx of [-1, 1]) { P.box('dark', x + sx * 1.3 - 0.12, 0, z0 + 2, x + sx * 1.3 + 0.12, 1.2, z0 + 2.3); P.tube('dark', [x + sx * 0.9, 2.5, z0 - 0.5], [x + sx * 0.9, 2.5, z0 + 0.2], 0.55, { m: 8, cap: 2, col: tone(0.4) }); }
    P.box('glow', x - 0.5, 2.9, z0 + 10.4, x + 0.5, 3.05, z0 + 10.9, { col: [0.5, 1.4, 1.8], skip: '' });
  }
  return P;
}
function solarPart() {
  const P = new Part(), hy = 0.62, hz = 1.15;
  for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) {
    const x = k * 4.6 - 4.6, z = r * 5.4 - 2.7, u0 = (r * 3 + k) * 0.13;
    P.tube('dark', [x, -0.3, z], [x, 2.15, z], 0.09, { m: 5 });
    const a = [x - 2.1, 2.2 - hy, z + hz], b = [x + 2.1, 2.2 - hy, z + hz], c = [x + 2.1, 2.2 + hy, z - hz], d = [x - 2.1, 2.2 + hy, z - hz], dn = (p) => [p[0], p[1] - 0.07, p[2] - 0.03];
    P.decal('solar', a, b, c, d, u0, u0 + 0.2, [0, 1, 0.5]); P.quad('dark', dn(a), dn(b), dn(c), dn(d), { col: tone(0.4), out: [0, -1, -0.5] });
  }
  return P;
}
function radiatorPart(R) {
  const P = new Part(), h = 10 + R() * 5, hot = [1.5, 0.3, 0.07];
  P.tube('dark', [0, -0.3, 0], [0, h + 0.6, 0], 0.22, { m: 7 }); P.cbox('hull', -0.7, 0, -0.7, 0.7, 0.8, 0.7, 0.06, { col: tone(0.42) });
  for (const sx of [-1, 1]) {
    P.box('hull', sx * 0.3, 1.6, -0.06, sx * 4.0, h, 0.06, { col: tone(0.2), skip: '', t: 3 });
    P.box('glow', sx * 4.0 - 0.03, 1.6, -0.08, sx * 4.0 + 0.03, h, 0.08, { col: hot, skip: '' });
    for (let y = 3; y < h; y += 2.4) P.tube('dark', [sx * 0.3, y, 0.1], [sx * 4.0, y, 0.1], 0.05, { m: 4, flat: 1 });
  }
  return P;
}
function stackPart(R) {
  const P = new Part(), n = 3 + Math.floor(R() * 3); let top = 0, px = 0, pz = 0, tx = 0, tz = 0;
  P.cbox('hull', -3.1, 0, -3.1, 3.1, 0.55, 3.1, 0.08, { col: tone(0.44) });
  for (let k = 0; k < n; k++) {
    const a = k / n * TAU + R(), d = 1.2 + R() * 1.3, x = Math.cos(a) * d, z = Math.sin(a) * d, r = 0.3 + R() * 0.42, h = 9 + R() * 17;
    P.tube('hull', [x, 0.4, z], [x, h, z], r, { m: 8, col: tone(0.45 + R() * 0.35), cap: 1, t: 3 });
    for (let y = 2.5 + R() * 3, q = 0; y < h - 1 && q < QD + 1; y += 5 + R() * 4, q++) P.tube('dark', [x, y, z], [x, y + 0.22, z], r + 0.1, { m: 8, col: tone(0.5) });
    if (k) P.tube('dark', [x, Math.min(h, top) * 0.5, z], [px, Math.min(h, top) * 0.5, pz], 0.15, { m: 6 });
    if (h > top) { top = h; tx = x; tz = z; } px = x; pz = z;
  }
  P.tube('dark', [0, top * 0.58, 0], [0, top * 0.58 + 0.12, 0], 3.0, { m: 8, cap: 3, col: tone(0.45) });
  for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 0.39, x = Math.cos(a) * 2.76, z = Math.sin(a) * 2.76; P.box('glow', x - 0.3, top * 0.58 - 0.07, z - 0.08, x + 0.3, top * 0.58, z + 0.08, { col: CY, skip: '+y' }); }
  P.box('blink', tx - 0.15, top, tz - 0.15, tx + 0.15, top + 0.35, tz + 0.15, { col: RD, skip: '' });
  return P;
}
function clampPart(H) {
  const P = new Part(), c = tone(0.56);
  P.cbox('hull', -0.8, H - 0.2, -2.6, 0.8, H + 4.2, -1.0, 0.12, { col: c, skip: '' }); P.cbox('hull', -0.62, H + 3.0, -2.2, 0.62, H + 4.4, 2.7, 0.12, { col: tone(0.72), skip: '' });
  P.cbox('hull', -0.5, H + 1.5, 1.8, 0.5, H + 3.1, 2.7, 0.1, { col: c, skip: '' });
  for (const sx of [-1, 1]) P.decal('haz', [sx * 0.63, H + 3.3, sx * -0.8], [sx * 0.63, H + 3.3, sx * 2.4], [sx * 0.63, H + 4.1, sx * 2.4], [sx * 0.63, H + 4.1, sx * -0.8], 0, 0.4, [sx, 0, 0]);
  P.box('glow', -0.3, H + 1.44, 1.95, 0.3, H + 1.5, 2.55, { col: AM, skip: '+y' });
  return P;
}
// timing tower by the line: a screen that reads level.lapInfo ({ lap, time, best } in seconds) when the game provides it
function lapBoard(level) {
  const C = lapBoard.c || (lapBoard.c = (() => { const [cv, g] = canvas(512, 256), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { g, t }; })()), g = C.g, t = C.t;
  const fmt = (s) => (s > 0 && isFinite(s) ? Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60).toFixed(1) : '-:--.-');
  const draw = (li) => {
    g.fillStyle = '#04070a'; g.fillRect(0, 0, 512, 256); g.textBaseline = 'middle';
    g.fillStyle = '#39d0f0'; g.fillRect(0, 0, 512, 6); g.fillRect(0, 250, 512, 6); g.textAlign = 'left'; g.font = '700 26px "Arial Narrow", Arial, sans-serif'; g.fillText('THE RING  /  TIMING', 18, 32);
    g.textAlign = 'right'; g.fillStyle = '#ff5a2a'; g.fillText(li ? 'LAP ' + (li.lap || 1) : 'SECTOR 01', 494, 32);
    g.textAlign = 'center'; g.fillStyle = '#f2f6f8'; g.font = '900 108px Impact, "Arial Narrow", sans-serif'; g.fillText(li ? fmt(li.time) : 'START', 256, 124, 480);
    g.font = '700 34px "Arial Narrow", Arial, sans-serif'; g.fillStyle = '#ffc44a'; g.fillText(li ? 'BEST  ' + fmt(li.best) : 'FINISH LINE', 256, 212);
    for (let y = 8; y < 250; y += 4) { g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, y, 512, 1); }
    t.needsUpdate = true;
  };
  draw(null); let key = '', last = 0;
  level.updaters.push((dt, tm) => { const li = level.lapInfo; if (!li || tm - last < 0.2) return; const k = (li.lap | 0) + '|' + Math.floor((li.time || 0) * 10) + '|' + Math.floor((li.best || 0) * 10); if (k === key) return; key = k; last = tm; draw(li); });
  const mat = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.9, 1.9, 1.9), toneMapped: false }); mat.name = 'ring:lap';
  const P = new Part(), B = 11;      // board base: clear of the walls and their upper decks
  P.cbox('hull', -0.6, 0, -1.0, 0.6, B + 0.2, 0.1, 0.07, { col: tone(0.66) }); P.cbox('hull', -0.95, 0, -1.4, 0.95, 1.1, 0.5, 0.08, { col: tone(0.4) });
  P.cbox('dark', -3.8, B, -0.5, 3.8, B + 4.1, 0.12, 0.08, { col: tone(0.3), skip: '' });
  P.quad('lap', [-3.55, B + 0.25, 0.135], [3.55, B + 0.25, 0.135], [3.55, B + 3.85, 0.135], [-3.55, B + 3.85, 0.135], { uv: [0, 0, 1, 1], out: [0, 0, 1] });
  P.box('glow', -3.8, B - 0.12, 0.0, 3.8, B - 0.04, 0.1, { col: CY, skip: '' }); P.box('glow', -0.61, 2, -0.2, -0.6, B - 1, -0.1, { col: CY, skip: '' }); P.box('glow', 0.6, 2, -0.2, 0.61, B - 1, -0.1, { col: CY, skip: '' });
  P.tube('dark', [0, B + 4.1, -0.2], [0, B + 8.5, -0.2], 0.07, { m: 5 }); P.box('blink', -0.14, B + 8.5, -0.34, 0.14, B + 8.8, -0.06, { col: RD, skip: '' });
  for (const sx of [-1, 1]) P.tube('dark', [sx * 0.5, B - 2.4, -0.4], [sx * 3.2, B, -0.2], 0.08, { m: 5 });
  return { part: P, mat };
}


// ================================================================================================ [ring2] THE RING, rebuilt
// The lap runs once round the inside of a ring station of radius R (maps_ring.js). Everything below is built in the flat,
// unrolled frame the physics uses (x along the circumference, one lap = one period P, +z toward the open rim) and drawn bent
// onto the cylinder by ringbend.js. Anything that spans the circumference (floor, walls, the glass, the hub) is one strip
// per cell with periodic texture coordinates, so the join at x = X0 + P does not show.
//  - floor: hull plating with large panel tints, painted guide lines and light rows (they converge up the arch: scale)
//  - the closed wall (-z): terraces with lit windows at its foot, a sheer wall with light bands and ribs above
//  - the open rim (+z): a parapet, then a glass wall in a frame of mullions: the planet and the sun beyond it
//  - six spokes from the floor to the hub on the ring's axis (three of the hairpins wrap round spoke feet)
//  - two bulkheads across the floor with the road bored through them, a raised deck on piers
//  - districts: the docks (ships in cradles, cranes, containers), the habitat (towers, trees, plazas), the reactor works
import { BEND, setBend, patchScene } from './ringbend.js';
import { mergeStatic } from './instcull.js';   // [perf]
import { instProp } from './dress_kit.js';
import { planetUniforms, PLANET_VS, PLANET_FS } from './ring_planet.js';
import { ringInstances } from './ring_models.js';
import { ringVoid, VOID_DROP } from './ring_void.js';   // [ring2] (void round)

const _pr = {};
const SKY_SUN = new THREE.Vector3(0.06, 0.15, 0.987).normalize();     // the sun, fixed in space: close to the ring's axis, out past the open rim
const SKY_PLANET = new THREE.Vector3(-0.34, 0.2, 0.92).normalize();   // a gas giant, a little further off the axis (it wheels round the window over a lap)
const HUB_R = 95, HUB_L = 170;                                         // hub radius and half length (on the ring's axis)

// one strip mesh: an (nu+1) x (nv+1) grid, f(u, v) -> [x, y, z, nx, ny, nz, tu, tv, r, g, b]
function gridGeo(nu, nv, f, skip) {   // skip(i, j): leave quad (i, j) out [ring2]
  const pos = [], nrm = [], uv = [], col = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i / nu, j / nv, i, j); pos.push(q[0], q[1], q[2]); nrm.push(q[3], q[4], q[5]); uv.push(q[6], q[7]); col.push(q[8] ?? 1, q[9] ?? 1, q[10] ?? 1); }
  // winding: the first quad's face normal against the given normal
  const P = (k) => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]], a = P(0), b = P(1), c = P(nu + 1);
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const fn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], flip = fn[0] * nrm[0] + fn[1] * nrm[1] + fn[2] * nrm[2] < 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (skip && skip(i, j)) continue;
    const k = j * (nu + 1) + i, k1 = k + 1, k2 = k + nu + 1, k3 = k2 + 1;
    if (flip) idx.push(k, k2, k1, k1, k2, k3); else idx.push(k, k1, k2, k1, k3, k2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeBoundingSphere(); return g;
}

export async function dressRing(level, A, put, at, rng) {
  const { track: tr, road, def, terrain } = level, RG = def.bend, P = tr.period, RAD = RG.R, Y0 = RG.Y0, ZO = RG.ZOPEN, ZW = RG.ZWALL;
  const dens = (level.q && level.q.scatter) ?? 1, lite = dens < 0.5; QD = lite ? 0 : dens >= 1 ? 2 : 1;
  const R = () => rng.next(), rr = (a, b) => a + (b - a) * R(), ds = tr.ds;
  // [hitbox] the station floor is flat out to the trench wall all the way round: the wheels' ground beyond the lane edge is the
  // deck, not the baked terrain (where a raised section's berm ran up to the wall by the grid, a car thrown at the wall there
  // climbed it, lifted 0.6 m and rolled over: dev/hitbox probes)
  const VD = ringVoid(tr, RG, def.track.segs);   // [ring2] (void round) the Breach and the sky hairpin's open edge
  { let wMax = 0; for (let i = 0; i < road.n; i++) wMax = Math.max(wMax, road.rw[i]); const tMax = wMax + (road.railOff || 0.6) + 0.15;
    // the wheels' ground past the lane edge: the deck (to the barrier line); on the catwalk its 1.6 m margin then the void; past
    // the sky hairpin's open edge the same margin, then the floor 9 m down (the baked ground). A wheel over the drop hangs.
    road.opts.edgeY = (s2, d, yRoad) => { if (VD.inVoid(s2)) return d < 1.6 ? yRoad : RG.Y0 - VOID_DROP; return tr.val('rw', s2) + d < tMax ? yRoad : null; };
    road.opts.edgeHang = (s2, d, yRoad, e) => e < yRoad - 3; }
  const iA = Math.round(tr.s0 / ds), NL = tr.lapN, X0 = tr.px[iA] - 40;   // the floor's strips start a little behind the lap's first sample
  const railT = (s) => tr.val('rw', s) + (def.road.railOffset ?? 0.6);
  const dTrack = (x, z) => tr.project(x, z, -1, _pr).d;
  const tagSpan = (name) => { const g = (tr.tags || []).find((t) => t.tag === name); return g ? [g.s0, g.s1] : null; };
  const sOfX = (x) => { let best = 0, bd = 1e18; for (let i = iA; i < iA + NL; i += 2) { const d = Math.abs(tr.px[i] - x); if (d < bd) { bd = d; best = i * ds; } } return best; };   // (first match: only for x crossed once)
  const yaw = (h) => [Math.sin(h), Math.cos(h)];

  // ---------------------------------------------------------------- the bend: on for this map's scene only
  setBend(true, RAD, Y0); level.farPlane = 7000;
  // [ring2] (r4) the shadow maps are rendered in the flat frame (ringbend.js: shadows looked up at the flat position): every
  // shadow pass (the sun's sharp map inside renderer.render, the far map and the lamp map in level.updateExtraShadows) with
  // the bend off, so the casters stand still in the map and the texel-snapped shadow camera holds the shadows rock-steady
  const SM = level.renderer.gl.shadowMap, smRender = SM.render;
  if (!/[?&]bentshadow\b/.test(location.search)) SM.render = function (...a) { const w = BEND.w; BEND.w = 0; try { return smRender.apply(this, a); } finally { BEND.w = w; } };
  terrain.mesh.visible = false;                                                         // the floor below is the ground; the baked terrain only answers height queries
  const sc = level.scene, b0 = sc.onBeforeRender, a0 = sc.onAfterRender;
  sc.onBeforeRender = function (...a) { BEND.w = 1; return b0.apply(this, a); };       // the garage scene and the menus' other scenes stay flat
  sc.onAfterRender = function (...a) { const r = a0.apply(this, a); BEND.w = 0; return r; };
  const d0 = level.dispose; level.dispose = function () { SM.render = smRender; sc.onBeforeRender = b0; sc.onAfterRender = a0; level.dispose = d0; setBend(false); if (envMine && envMine.dispose) envMine.dispose(); level.sky.mesh.rotation.set(0, 0, 0); level.sky.mesh.updateMatrixWorld(); return d0.apply(this, arguments); };
  // the sky turns with the car's angle round the ring; the sun and the planet are fixed in space
  const sk = level.sky, SU = sk.uniforms, vSun = 0.79, lift = (vSun - 0.5) * Math.PI - Math.asin(SKY_SUN.y), rot = Math.atan2(SKY_SUN.x, -SKY_SUN.z);
  const XREF = tr.px[Math.round(road.sLine / ds)];
  let patchT = 0;
  level.updaters.push((dt, t, cam) => {
    if (!cam) return;
    BEND.x = cam.position.x;
    ATMOS.uniforms.uAtShadow.value.x = 0;                                               // no baked terrain shadow under the bent world
    sk.mesh.rotation.set(0, 0, -(cam.position.x - XREF) / RAD); sk.mesh.updateMatrixWorld();
    SU.uSunDir.value.copy(SKY_SUN); SU.uPanoRot.value = rot; SU.uPanoLift.value = lift;
    if ((patchT -= dt || 0.016) <= 0) { patchT = 1; patchScene(sc); }                    // smoke, skids and other shader materials created on the fly
  });
  level.onRingWrap = () => { patchT = 0; };
  // [ring2] (visual pass) image-based light from INSIDE the ring: once the station is built, a cube capture 40 m above the
  // floor at the start (bend on, so it holds the arch, the far side overhead and the space beyond the glass) replaces the
  // sky-only environment. Every metal, glass and painted surface then reflects the habitat; the fragment shader turns the
  // lookup into each surface's local frame (ringbend.js), so one capture serves the whole ring. Re-taken if the level
  // rebuilds its environment (the sky photo arriving).
  let envMine = null, envT = 0.6;
  level.updaters.push((dt, t, cam) => {
    if (!cam || (envMine && sc.environment === envMine.texture)) return;
    if ((envT -= dt || 0.016) > 0) return; envT = 2;
    try {
      const pm = level.pmrem || (level.pmrem = new THREE.PMREMGenerator(level.renderer.gl)), x = cam.position.x;
      BEND.x = x; BEND.w = 1;
      const rt = pm.fromScene(sc, 0.02, 1, 6000, { size: 256, position: new THREE.Vector3(x, Y0 + 9, 0) });
      BEND.w = 0; if (envMine) envMine.dispose(); envMine = rt; sc.environment = rt.texture; level.ringEnv = (level.ringEnv || 0) + 1;
    } catch (e) { BEND.w = 0; envMine = { texture: sc.environment, dispose() {} }; console.warn('[ring2] interior environment capture failed', e); }
  });
  // the HUD's minimap shows the lap as what it is: once round a ring (start at the bottom, the open rim on the outside)
  level.miniXY = (x, z) => { const a = (x - XREF) / RAD, r = 27 + 15 * (z - ZW) / (ZO - ZW); return [50 - r * Math.sin(a), 50 + r * Math.cos(a)]; };

  // ---------------------------------------------------------------- materials
  const TX = TEXC || (TEXC = { hull: hullMaps(R), trim: trimMaps(R), chev: chevronTex() }), HX = TX.hull, TR = TX.trim;
  // the station's pale ceramic hull plating (photo set): its panels toned down to a third of their contrast, so a 100 m wall
  // reads as one painted surface with fine seams instead of a checkerboard
  const soft = (m, k, tint) => { const img = m && m.map && m.map.image; if (!img || !img.width) return m; const W0 = Math.min(1024, img.width), [cv, g] = canvas(W0, W0); g.drawImage(img, 0, 0, W0, W0); g.fillStyle = tint; g.globalAlpha = 1 - k; g.fillRect(0, 0, W0, W0); const t = tex(cv, true); t.anisotropy = 8; m.map = t; return m; };
  const PL = TX.plate || (TX.plate = plateMaps(R)), plateMat = (rough) => { const m = new THREE.MeshStandardMaterial({ map: PL.map, normalMap: PL.normalMap, roughnessMap: PL.orm, metalnessMap: PL.orm, roughness: rough, metalness: 0.55, vertexColors: true, envMapIntensity: 0.9 }); m.normalScale.set(0.8, 0.8); return m; };
  // [ring2] macro variation in the deck's own texture space: broad tone and roughness patches at ~70 m and ~260 m, so a
  // 16 m tile never reads as a repeat across a 2 km view
  const macro = (m, amt = 0.32, rgh = 0.25) => chainCompile(m, (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      float rgH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float rgN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rgH(i), rgH(i + vec2(1.0, 0.0)), f.x), mix(rgH(i + vec2(0.0, 1.0)), rgH(i + vec2(1.0, 1.0)), f.x), f.y); }
      float rgM(vec2 uv){ return rgN(uv * 0.23) * 0.55 + rgN(uv * 0.061 + 7.3) * 0.3 + rgN(uv * 1.1 + 3.1) * 0.15; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
        float rgV = rgM(vMapUv); diffuseColor.rgb *= mix(1.0 - ${amt.toFixed(2)}, 1.0 + ${(amt * 0.5).toFixed(2)}, rgV);
      #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      #ifdef USE_MAP
        roughnessFactor = clamp(roughnessFactor * mix(1.0 - ${rgh.toFixed(2)}, 1.0 + ${rgh.toFixed(2)}, rgM(vMapUv * 0.7 + 11.0)), 0.04, 1.0);
      #endif`);
  }, 'ring2macro' + amt + rgh);
  let hull = null; try { hull = macro(await A.texMaterial('ringwall', { repeat: 0.5, vertexColors: true, envMapIntensity: 0.8 }), 0.18, 0.2); } catch (e) { /* below */ }
  if (!hull) hull = plateMat(1); hull.name = 'ring:hull'; hull.userData.cast = true;
  if (!hull) hull = new THREE.MeshStandardMaterial({ map: HX.map, normalMap: HX.normalMap, roughnessMap: HX.orm, metalnessMap: HX.orm, aoMap: HX.orm, roughness: 1, metalness: 1, vertexColors: true }); hull.name = 'ring:hull'; hull.userData.cast = true;
  const grassM = null;   // [ringv2] no lawns: the whole floor is deck plating
  let floorM = null, darkM = null, deckM = null;
  // [ringv2] the deck: the user's sci-fi floor sections baked to PBR sets (rails and machinery strips run along the ring;
  // the data core on conduit / cell plating). The floor's UVs are metres / 16, so repeat = 16 / the tile's size.
  const FREP = [16 / 10.1, 16 / 10.9], CREP = [2, 2];
  try { floorM = macro(await A.texMaterial('ringfloor', { repeat: FREP, vertexColors: true, envMapIntensity: 0.9 }), 0.3, 0.3); floorM.name = 'ring:floor'; } catch (e) { floorM = plateMat(1); }
  let circM = null; try { circM = macro(await A.texMaterial('ringcircuit', { repeat: CREP, vertexColors: true, envMapIntensity: 0.9 }), 0.3, 0.3); circM.name = 'ring:floor'; } catch (e) { circM = null; }
  if (!floorM) floorM = hull.clone(); floorM.name = 'ring:floor';
  // [ringv2] light seams in the deck: a grid of panel joints (48 m along the ring, 32 m across) where about a third of the
  // runs carry a thin lit strip (cyan, a few amber), a slow pulse running along them; faded out where a strip gets thinner
  // than a pixel (no shimmer up the arch). The floor's UVs are metres / 16 (u along the ring, v across from the wall).
  const seamT = { value: 0 }; level.updaters.push((dt, t) => { seamT.value = t; });
  const seams = (mat, rp) => chainCompile(mat, (sh) => {
    sh.uniforms.uSeamT = seamT;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uSeamT;
      float rsH(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
      {   // [ringv3] deck panels in slightly different tints per 48 x 32 m bay; grime gathered along the closed wall and the glass
        vec2 q = vMapUv / vec2(${rp[0].toFixed(5)}, ${rp[1].toFixed(5)}) * 16.0, c = floor(q / vec2(48.0, 32.0)); float h = rsH(c + 7.7);
        vec3 tn = h < 0.32 ? vec3(1.0) : h < 0.56 ? vec3(0.84, 0.9, 1.0) : h < 0.74 ? vec3(1.02, 0.96, 0.88) : h < 0.9 ? vec3(0.66, 0.68, 0.72) : vec3(1.1, 1.1, 1.08);
        float gr = (1.0 - smoothstep(0.0, 36.0, q.y)) * 0.5 + (1.0 - smoothstep(0.0, 22.0, ${(ZO - ZW).toFixed(1)} - q.y)) * 0.35;
        gr *= 0.7 + 0.3 * sin(q.x * 0.071) * sin(q.x * 0.023 + 1.3);
        diffuseColor.rgb *= tn * (1.0 - gr);
      }
      #endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #ifdef USE_MAP
      {
        vec2 q = vMapUv / vec2(${rp[0].toFixed(5)}, ${rp[1].toFixed(5)}) * 16.0, G = vec2(48.0, 32.0), c = floor(q / G), f = q - c * G, d = min(f, G - f);
        vec2 fw = fwidth(q); float px = max(fw.x, fw.y), fade = 1.0 - smoothstep(0.35, 1.1, px);
        if (fade > 0.0) {
          float hw = 0.07;
          float lz = (1.0 - smoothstep(hw, hw + fw.y * 1.2, d.y)) * step(0.62, rsH(vec2(c.x, floor((q.y + G.y * 0.5) / G.y)) + 3.7));   // seams along the ring
          float lx = (1.0 - smoothstep(hw, hw + fw.x * 1.2, d.x)) * step(0.66, rsH(vec2(floor((q.x + G.x * 0.5) / G.x), c.y) + 9.1));   // seams across it
          float amb = step(0.86, rsH(c + 1.3)), run = 0.55 + 0.45 * sin(q.x * 0.045 - uSeamT * 1.6 + c.y * 1.7);
          vec3 sc = mix(vec3(0.25, 1.5, 2.1), vec3(2.2, 1.1, 0.25), amb);
          totalEmissiveRadiance += sc * max(lz, lx) * run * fade * 1.3;
          // [ring2] (r4) data streams: bright packets racing along the lit seams that run round the ring, 3-6 m long, each seam
          // its own pace (the floor reads as the station's network, alive)
          float lane = rsH(vec2(floor((q.y + G.y * 0.5) / G.y), 5.3)), pk = fract(q.x / (40.0 + 50.0 * lane) - uSeamT * (0.35 + 0.5 * lane));
          totalEmissiveRadiance += vec3(0.9, 2.6, 3.2) * lz * smoothstep(0.88, 0.97, pk) * (1.0 - smoothstep(0.97, 1.0, pk)) * fade * 2.2;
        }
      }
      #endif`);
  }, 'ringv2seams' + rp.join(','));
  seams(floorM, FREP); if (circM) seams(circM, CREP); else circM = floorM;
  try { darkM = await A.texMaterial('metal_rail', { color: 0x5d636c, metalness: 0.92, vertexColors: true, envMapIntensity: 1.35 }); /* [ringv3] gunmetal: dark, wet specular */ } catch (e) { /* below */ }
  if (!darkM) darkM = new THREE.MeshStandardMaterial({ color: 0x565b64, roughness: 0.45, metalness: 0.85, vertexColors: true }); darkM.userData.cast = true;
  try { deckM = await A.texMaterial('deck', { color: 0xb8bcc4, vertexColors: true }); } catch (e) { deckM = darkM; }
  const trim = new THREE.MeshStandardMaterial({ map: TR.map, emissiveMap: TR.emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.9, alphaTest: 0.5, roughness: 0.62, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); trim.name = 'ring:trim';
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); glow.name = 'ring:glow';
  const blink = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); blink.name = 'ring:blink';
  const screen = new THREE.MeshBasicMaterial({ map: TX.chev, color: new THREE.Color(2.4, 2.4, 2.4), toneMapped: false }); screen.name = 'ring:screen';
  const paveM = null, hedgeM = null;   // [ringv2] (the park's paving and hedges are gone)
  const plainM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 }); plainM.name = 'ring:plain';   // [ringv3] (floor paint: offset)
  const lampSpots = [], wallMods = [], wallMods2 = [], wallMods3 = [], lawnCh = [];   // [ring5] lawnCh: floor chunks (P / 40) that are park
  const isPark = (x) => lawnCh.includes(((Math.floor((x - X0) / (P / 40)) % 40) + 40) % 40);
  const water = new THREE.MeshStandardMaterial({ color: 0x18242c, roughness: 0.03, metalness: 0.3, envMapIntensity: 2.2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); water.name = 'ring:water';
  const glass = new THREE.MeshStandardMaterial({ color: 0xa8c4e4, transparent: true, opacity: 0.05, roughness: 0.14, metalness: 0.3, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 0.3 });   /* [ring2] (r4) a calm reflection, no glitter */ glass.name = 'ring:glass';
  const pool = new THREE.MeshBasicMaterial({ map: TX.pool || (TX.pool = poolTex()), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); pool.name = 'ring:pool';
  // [ringv2] the structures (terraces, ribs, towers, hangars, the reactor, the trench walls) in the pale ceramic hull plating
  // with fasteners and bare service plates (hull, 4 m tile), a little metallic, broad tone variation: a station, not concrete
  let techM = null; try { techM = macro(await A.texMaterial('ringhull', { repeat: 0.5, vertexColors: true, envMapIntensity: 1.0 }), 0.2, 0.22); /* [ringv3] the user's hull plating: painted panels matte, gunmetal panels metallic (ARM) */ techM.name = 'ring:tech'; techM.userData.cast = true; } catch (e) { techM = hull; }
  // [ringv3] at mid distance the plating's white / gunmetal blocks turn into camouflage: once a pixel covers more than a few
  // texels, the albedo and the metal / roughness relax toward the panels' mean (the structure then reads as a painted mass,
  // its bands, risers and lit strips carry the detail), as a real camera's eye averages a panel field
  chainCompile(techM, (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
        { vec2 fw = fwidth(vMapUv) * 2048.0; float far = smoothstep(1.5, 8.0, max(fw.x, fw.y)) * 0.75;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.35, 0.37), far); }
      #endif`);
  }, 'ringv3far');
  const holo = new THREE.MeshBasicMaterial({ map: TX.holo || (TX.holo = holoTex()), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }); holo.name = 'ring:holo';
  const pulse = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); pulse.name = 'ring:pulse';
  level.updaters.push((dt, t) => { const f = Math.sin(t * 9.3) * Math.sin(t * 3.1) > 0.92 ? 0.55 : 1; holo.color.setScalar((1.5 + 0.12 * Math.sin(t * 2.3)) * f); pulse.color.setScalar(0.75 + 0.35 * Math.sin(t * 1.7)); });
  let padM = null; try { padM = await A.texMaterial('ringpad', { vertexColors: true, envMapIntensity: 1.0 }); padM.name = 'ring:pad'; padM.userData.cast = false; } catch (e) { padM = darkM; }
  const LB = lapBoard(level), mats = { padm: padM, hull: techM, dark: darkM, trim, glow, blink, screen, lap: LB.mat, plain: plainM, water, pool, holo, pulse };
  level.updaters.push((dt, t) => { blink.color.setScalar(Math.sin(t * 2.4) > 0.55 ? 1 : 0.06); });
  const W = new Build(); const emitAt = (part, x, y, z, h, o) => W.emit(part, frame(x, y, z, Math.cos(h), Math.sin(h)), o);   // h: yaw of the part's +X axis from +x toward +z
  const root = new THREE.Group(); root.name = 'ring2'; level.root.add(root);
  const add = (g, m, name, o = {}) => { const mesh = new THREE.Mesh(g, m); mesh.name = name; mesh.castShadow = !!o.cast; mesh.receiveShadow = o.receive !== false; if (o.noCull) mesh.frustumCulled = false; root.add(mesh); return mesh; };

  // ---------------------------------------------------------------- spokes: six, one sixth of the circumference apart, three of them standing in hairpins
  const hp = [];
  { let sA = tr.s0; for (const g of def.track.segs) { const n = Math.max(1, Math.round(g.len / ds)) * ds; if (Math.abs(g.turn || 0) >= 150) { const sm = sA + n / 2, Rr = n / (Math.abs(g.turn) * Math.PI / 180), p = tr.point(sm, Math.sign(g.turn) * Rr); hp.push({ x: p.x, z: p.z, r: Rr, s: sm }); } sA += n; } }
  const x1 = hp.length ? hp[0].x : X0 + P / 12, spokes = [];
  for (let k = 0; k < 6; k++) {
    const x = x1 + k * P / 6, near = hp.find((h) => Math.abs(((x - h.x) % P + P * 1.5) % P - P / 2) < 6);
    let z = 0;
    if (near) z = near.z;
    else { let best = -1; for (let zz = -150; zz <= 150; zz += 6) { const d = dTrack(x, zz); if (d > best && !VD.inBay(x, zz, 30)) { best = d; z = zz; } } }
    spokes.push({ x, z, r: near ? Math.max(8, near.r - railT(near.s) - 4.5) : 15, hair: !!near });
  }
  level.ringSpokes = spokes;

  const sLine = road.sLine, lapF = (s) => ((s - sLine) % tr.lapLength + tr.lapLength) % tr.lapLength;
  const span = (a, b) => { const A0 = tagSpan(a), B0 = tagSpan(b); return A0 && B0 ? [A0[0], B0[0]] : null; };
  const zones = { dock: span('dock', 'glass'), glass: span('glass', 'spoke1'), habitat: span('habitat', 'deck'), deck: span('deck', 'spoke2'), reactor: span('reactor', 'pit2') };
  const zoneOf = (x) => { const s = sOfX(x); for (const k in zones) { const z = zones[k]; if (z && s >= z[0] && s <= z[1]) return k; } return 'misc'; };
  // ---------------------------------------------------------------- the floor
  {
    const NCH = 40, CL = P / NCH, NU = 24, zs = [ZW]; for (let z = ZW + 10; z < ZO - 5; z += 22) zs.push(z); zs.push(ZO, ZO + 16);
    if (VD.bay) { for (const z of [VD.bay[1], VD.bay[3]]) if (!zs.includes(z)) zs.push(z); zs.sort((a, b) => a - b); }   // [ring2] rows on the Breach's edges   // (the deck runs on under the outer frame)
    const TU = Math.round(P / 16), TG = Math.round(P / 7), lanes = [-150, -60, 60, 150];
    for (let c = 0; c < NCH; c++) {
      const xc = X0 + (c + 0.5) * CL, zn = zoneOf(xc), lawn = grassM && (zn === 'habitat' || zn === 'deck');   // the habitat is a park: lawn from wall to glass
      if (lawn) { lawnCh.push(c); continue; }                                            // [ring5] the park's ground is laid out below (relief, paths, plazas)
      const cut = VD.bay && VD.inBay(xc, (VD.bay[1] + VD.bay[3]) / 2, CL / 2 + 1), NUc = cut ? 160 : NU;   // [ring2] the chunk over the Breach: fine columns, the hole left out
      const g = gridGeo(NUc, zs.length - 1, (u, v, i, j) => {
        const x = X0 + (c + u) * CL, z = zs[j], px = Math.floor((x - X0) / (P / 314)), pz = Math.floor((z - ZW) / 24);
        let k = 0.7 + 0.12 * hash(px * 7.1 + pz * 13.7) + 0.08 * hash(px * 0.37 + pz * 3.1);
        if (z < ZW + 18 || z > ZO - 14) k *= 0.7;                                         // the gutters at the walls
        return [x, Y0 - 0.14, z, 0, 1, 0, (c + u) * TU / NCH, (z - ZW) / 16, k, k, k * 1.03];
      }, cut ? (i, j) => VD.inBay(X0 + (c + (i + 0.5) / NUc) * CL, (zs[j] + zs[j + 1]) / 2) : null);
      add(g, zn === 'habitat' || zn === 'deck' ? circM : floorM, 'ring:floor', { receive: true });   // [ringv2] the data core on its conduit plating
    }
    // light rows in the floor: dots every 25 m along the four service lanes (they converge up the arch: scale)
    // service roads: two 9 m strips of dark deck that run right round, yellow edge lines, white dashes (they converge up the arch)
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); paint.name = 'ring:paint';
    for (const l of [-150, 150]) for (let c = 0; c < NCH; c++) {
      const stripes = [[-4.5, 4.5, [0.16, 0.165, 0.18]], [-4.3, -4.05, [0.75, 0.55, 0.1]], [4.05, 4.3, [0.75, 0.55, 0.1]]];
      for (const [a, b, col] of stripes) add(gridGeo(NU, 1, (u, v) => { const x = X0 + (c + u) * CL; return [x, Y0 - 0.125 + (col[0] > 0.5 ? 0.004 : 0), l + a + (b - a) * v, 0, 1, 0, u, v, ...col]; }), paint, 'ring:svcroad');
    }
    const dash = new Part(); dash.box('glow', -2, -0.12, -0.12, 2, -0.115, 0.12, { col: [0.55, 0.55, 0.52], skip: '-y' });
    for (const l of [-150, 150]) for (let x = X0 + 4; x < X0 + P; x += 12) if (dTrack(x, l) > 14) emitAt(dash, x, Y0, l, 0);
    for (const l of lanes) for (let x = X0 + 12; x < X0 + P; x += 25) if (dTrack(x, l) > 12 && !VD.inBay(x, l, 2) && !(Math.abs(l) < 100 && isPark(x))) emitAt(floorLightPart(l > 0 ? CY : AM), x, Y0 - 0.13, l, 0);
  }

  // ---------------------------------------------------------------- the closed wall (-z) and the open rim (+z)
  {
    const NCH = 60, CL = P / NCH, NU = 8, HW = 210, rib = P / 120;
    // sheer wall: hull plating, the texture's tiles kept square at every height (the wall is an annulus: it narrows going up)
    for (let c = 0; c < NCH; c++) {
      // [ringv3] painted bands with hard edges (rows doubled at each band line): graphite-slate base, off-white, slate blue, graphite, off-white crown
      const hs = [0, 14, 28, 42, 70, 70, 110, 110, 150, 150, 190, 190, HW], bc = [0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
      const BAND = [[0.4, 0.44, 0.52], [0.8, 0.8, 0.79], [0.5, 0.58, 0.7], [0.33, 0.35, 0.4], [0.72, 0.72, 0.72]];
      const g = gridGeo(NU, hs.length - 1, (u, v, i, j) => { const x = X0 + (c + u) * CL, h = hs[j], b = BAND[bc[j]], k = 1 - 0.12 * (h / HW) + 0.1 * hash(Math.floor(x / 31.4) + bc[j] * 3.3); return [x, Y0 + h, ZW, 0, 0, 1, (x - X0) / 8 * (RAD - h) / RAD, h / 8, b[0] * k, b[1] * k, b[2] * k]; });
      add(g, techM, 'ring:wall', { cast: false });
    }
    // terraces at the foot of the wall: three stepped tiers of lit windows, a rib every 63 m, a light band every 40 m above
    const tier = (D, H, u0) => { const Pt = new Part(); Pt.cbox('hull', 0, 0, 0, rib, H, D, 0.4, { col: tone(0.7), t: 8, skip: '-y' }); Pt.box('glow', 0.5, H - 0.6, D - 0.1, rib - 0.5, H - 0.35, D + 0.15, { col: WH.map((v) => v * 0.6), skip: '' }); return Pt; };
    const T1 = [0, 1, 2, 3].map((k) => tier(14, 13, k * 0.27)), T2 = [0, 1].map((k) => tier(9, 26, 0.13 + k * 0.4)), T3 = tier(5, 40, 0.61);
    // [ring2] (visual pass) a stepped buttress at every rib: 18 m deep at the foot, 11 m to 130 m, 6 m to the top, a lit spine,
    // service-lift shafts in its flank; between the ribs walkways at 70 / 110 / 150 m with railings and lights under them,
    // pipe runs on brackets, louvred vents and rows of windows in the sheer wall
    const ribP = new Part();
    ribP.cbox('hull', -4.5, 0, 0, 4.5, 62, 18, 0.8, { col: tone(0.66), t: 8 }); ribP.cbox('hull', -3.8, 62, 0, 3.8, 130, 11, 0.7, { col: tone(0.62), t: 8 }); ribP.cbox('hull', -3, 130, 0, 3, HW, 6, 0.6, { col: tone(0.58), t: 8 });
    ribP.cbox('dark', -4.8, 58, 0, 4.8, 62, 18.6, 0.3, { col: tone(0.4) }); ribP.cbox('dark', -4.1, 126, 0, 4.1, 130, 11.6, 0.3, { col: tone(0.4) });
    ribP.box('glow', -0.5, 66, 11.05, 0.5, 126, 11.2, { col: CY.map((v) => v * 0.7), skip: '' }); ribP.box('glow', -0.4, 134, 6.05, 0.4, HW - 6, 6.2, { col: CY.map((v) => v * 0.6), skip: '' });
    for (const sx of [-1, 1]) { ribP.cbox('dark', sx * 4.5 - (sx > 0 ? 0 : 2.4), 0, 6, sx * 4.5 + (sx > 0 ? 2.4 : 0), 62, 9, 0.2, { col: tone(0.35) }); ribP.box('glow', sx * 5.7 - 0.3, 4, 9.05, sx * 5.7 + 0.3, 58, 9.15, { col: WH.map((v) => v * 0.5), skip: '' }); }
    ribP.box('blink', -1, HW, 1, 1, HW + 2, 4, { col: RD, skip: '' }); ribP.box('blink', -1, 130, 9, 1, 131.2, 11, { col: RD, skip: '' });
    const bay = new Part(), L0 = 4.5, L1 = rib - 4.5;
    for (const h of [70, 110, 150]) {
      bay.cbox('dark', L0, h - 0.5, 0, L1, h, 3.2, 0.1, { col: tone(0.42) });                                          // walkway deck
      bay.box('dark', L0, h + 1.0, 3.05, L1, h + 1.12, 3.2, { col: tone(0.5), skip: '' });                               // handrail
      for (let x = L0 + 2; x < L1; x += 3) bay.box('dark', x, h, 3.08, x + 0.08, h + 1.0, 3.16, { col: tone(0.5), skip: '' });
      bay.box('glow', L0 + 1, h - 0.62, 2.2, L1 - 1, h - 0.5, 2.6, { col: WH.map((v) => v * 0.55), skip: '+y' });          // strip light under it
    }
    for (const h of [46, 49.5]) { bay.tube('dark', [L0, h, 2.2], [L1, h, 2.2], 1.1, { m: 10, col: tone(0.48) }); }
    for (let x = L0 + 6; x < L1; x += 12) bay.cbox('dark', x - 0.3, 44.5, 0, x + 0.3, 51, 3.6, 0.1, { col: tone(0.4) });
    for (let k = 0; k < 3; k++) { const x = L0 + 8 + k * 17, y = 180 + (k % 2) * 8; bay.decal('louv', [x, y, 0.08], [x + 9, y, 0.08], [x + 9, y + 6, 0.08], [x, y + 6, 0.08], 0, 1.5, [0, 0, 1]); }
    // [ring5] the wall's crown (180-210 m, seen from everywhere on the floor): secondary ribs, a pipe gallery on brackets,
    // a maintenance walkway with its railing and the strip light under it, a recessed band of lit control-room windows, and a
    // deep cornice with a row of lights on its lip; every few bays a gantry crane on the walkway rail with an amber beacon
    const crown = new Part();
    for (let x = L0 + 4.5; x < L1 - 2; x += 9) crown.cbox('dark', x - 0.5, 179.5, 0, x + 0.5, 205, 1.4, 0.12, { col: tone(0.46) });
    for (const [y, r] of [[183.2, 0.9], [185.4, 0.7]]) crown.tube('dark', [L0, y, 2.6], [L1, y, 2.6], r, { m: 10, col: tone(0.52) });
    for (let x = L0 + 3; x < L1; x += 9) crown.cbox('dark', x - 0.2, 182, 0, x + 0.2, 186.6, 3.6, 0.05, { col: tone(0.38) });
    crown.cbox('dark', L0, 190.6, 0, L1, 191.2, 3.4, 0.1, { col: tone(0.42) }); crown.box('dark', L0, 192.2, 3.25, L1, 192.34, 3.4, { col: tone(0.55), skip: '' });
    for (let x = L0 + 1.5; x < L1; x += 3) crown.box('dark', x, 191.2, 3.28, x + 0.08, 192.2, 3.36, { col: tone(0.55), skip: '' });
    crown.box('glow', L0 + 0.8, 190.45, 2.0, L1 - 0.8, 190.6, 2.6, { col: WH.map((v) => v * 0.5), skip: '+y' });
    crown.box('dark', L0, 194.5, -0.1, L1, 200.5, 0.05, { col: tone(0.1), skip: '' });
    for (let x = L0 + 1; x < L1 - 3; x += 4.2) { const lit = hash(x * 3.1 + 7); crown.box('glow', x, 195.3, 0.0, x + 3.2, 199.6, 0.07, { col: (lit > 0.7 ? CY : lit > 0.25 ? WH : [0.05, 0.05, 0.06]).map((v) => v * (lit > 0.25 ? 0.35 + 0.3 * lit : 1)), skip: '' }); }
    crown.cbox('hull', L0 - 0.2, 193.6, 0, L1 + 0.2, 194.5, 1.8, 0.12, { col: tone(0.62), t: 6 }); crown.cbox('hull', L0 - 0.2, 200.5, 0, L1 + 0.2, 201.3, 1.8, 0.12, { col: tone(0.62), t: 6 });
    crown.cbox('hull', L0 - 0.3, 205, 0, L1 + 0.3, 210, 5.5, 0.3, { col: tone(0.6), t: 6 });
    crown.box('dark', L0, 204.6, 0, L1, 205, 5.2, { col: tone(0.3), skip: '+y' });
    for (let x = L0 + 2; x < L1; x += 4) crown.box('glow', x - 0.3, 207.2, 5.5, x + 0.3, 207.8, 5.6, { col: WH.map((v) => v * 0.8), skip: '' });
    crown.box('glow', L0, 205.0, 5.3, L1, 205.25, 5.55, { col: CY.map((v) => v * 0.55), skip: '' });
    const gcrane = new Part(); gcrane.cbox('dark', -2.5, 192.3, 0.2, 2.5, 196.5, 3.6, 0.15, { col: [0.75, 0.58, 0.14] }); gcrane.cbox('dark', -3.2, 196.5, 0, 3.2, 197.3, 4.8, 0.1, { col: [0.7, 0.54, 0.12] }); gcrane.box('dark', -1.2, 193.2, 3.61, 1.2, 195.2, 3.7, { col: tone(0.12), skip: '' }); gcrane.box('blink', -0.3, 197.3, 2, 0.3, 197.8, 2.6, { col: AM, skip: '' });
    // [ring2] (v4) recessed balcony rows up the sheer wall: a dark recess, a slab lip with a rail, and window light at a
    // different brightness per bay and row (homes lit and unlit); six variants, so no two neighbouring bays repeat
    const balc = [0, 1, 2, 3, 4, 5].map(() => { const B = new Part();
      for (const h of [84, 96, 124, 136, 164, 176]) for (let s0 = L0 + 1.5; s0 < L1 - 6; s0 += 11 + R() * 4) {
        const s1 = Math.min(L1 - 1.5, s0 + 7 + R() * 6), lit = R();
        B.box('dark', s0, h, -0.1, s1, h + 3.4, 0.05, { col: tone(0.08), skip: '' });
        if (lit > 0.35) B.box('glow', s0 + 0.3, h + 0.5, 0.0, s1 - 0.3, h + 2.9, 0.06, { col: (lit > 0.8 ? WH : [2.2, 1.7, 1.1]).map((v) => v * (0.15 + lit * 0.45)), skip: '' });
        B.cbox('hull', s0 - 0.4, h - 0.5, 0, s1 + 0.4, h, 1.6, 0.08, { col: tone(0.66), skip: '' }); B.box('dark', s0 - 0.4, h + 1.0, 1.5, s1 + 0.4, h + 1.1, 1.6, { col: tone(0.4), skip: '' });
      } return B; });
    for (let k = 0; k < 120; k++) {
      const x = X0 + k * rib;
      if (k === 0) wallMods.length = 0;
      emitAt(T1[k % 4], x, Y0, ZW, 0, { tint: 0.9 + 0.2 * R(), paint: pick(hash(k * 1.7), ['slate', 'white', 'slate', 'steel']) }); emitAt(T2[k % 2], x, Y0, ZW, 0, { paint: pick(hash(k * 2.9), ['white', 'graphite', 'slate']) }); emitAt(T3, x, Y0, ZW, 0, { paint: PAL.white });
      emitAt(ribP, x, Y0, ZW, 0, { paint: k % 2 ? PAL.graphite : PAL.white }); emitAt(bay, x, Y0, ZW, 0); emitAt(balc[k % balc.length], x, Y0, ZW, 0); emitAt(crown, x, Y0, ZW, 0); if (k % 7 === 3) emitAt(gcrane, x + rib * (0.25 + 0.5 * hash(k)), Y0, ZW, 0);   // [ring5]
      { const xm = x + rib / 2 + (R() - 0.5) * 6, f = Math.PI / 2 + (R() < 0.5 ? 0 : Math.PI), r = R();   // the terraces' homes and offices: a different stack per bay
        if (r < 0.45) for (const [lv, dz] of [[13, 8], [27, 6.5], [41, 5]]) wallMods.push([xm, Y0 + lv, ZW + dz, f, 1]);
        else if (r < 0.75) { wallMods2.push([xm, Y0 + 13, ZW + 7.5, f, [0.42, 0.75, 0.95]]); wallMods.push([xm + (R() - 0.5) * 10, Y0 + 31, ZW + 5, f, 1]); }
        else wallMods3.push([xm, Y0 + 13, ZW + 7.5, f, [0.4, 0.62, 0.9]]); }
    }
    // the open rim: a parapet, then glass in a frame up to HG
    // [ring2] (r4) the user: the windows were "really staticky and ugly": half as many mullions (P / 120), no thin glow seams
    // (0.24 m lines a pixel wide sparkled under the bloom), outer ribs every second mullion without the X-bracing lattice
    // (thin diagonals against the stars aliased into moire); two broad ring beams outside instead; calmer glass
    const HG = 150, NM = 120, mul = P / NM, rimP = new Part(), mulP = new Part(), mulG = new Part();
    rimP.cbox('hull', 0, 0, -4, mul, 5.5, 0, 0.25, { col: tone(0.62), t: 6 }); rimP.box('glow', 0.4, 5.0, -4.15, mul - 0.4, 5.25, -4.0, { col: CY, skip: '' }); rimP.cbox('dark', 0, 5.5, -1.2, mul, 6.3, 0.6, 0.1, { col: tone(0.45) });
    // [ring2] (visual pass) deep mullions (1.6 x 5 m, set back from the glass) and transoms; outside the glass, every second
    // mullion carries an outer rib 14 m out with cross-bracing: the frame that holds the window against the air inside
    mulP.cbox('dark', -1.1, 5.5, -4.6, 1.1, HG, 0.6, 0.25, { col: tone(0.46) }); mulG.box('glow', -0.35, 8, -4.65, 0.35, HG - 4, -4.6, { col: CY.map((v) => v * 0.35), skip: '' });
    for (const h of [40, 75, 110]) mulP.cbox('dark', 0.8, h - 0.7, -2.2, mul - 0.8, h + 0.7, 0.4, 0.1, { col: tone(0.48) });
    const outP = new Part(); outP.cbox('dark', -1.8, 0, 2, 1.8, HG + 6, 14, 0.5, { col: tone(0.36) });
    for (const y of [52, 104]) outP.cbox('dark', 0, y - 1.4, 7, mul * 2, y + 1.4, 10, 0.3, { col: tone(0.38) });
    outP.box('blink', -0.6, HG + 6, 7, 0.6, HG + 7, 9, { col: RD, skip: '' });
    mulP.cbox('dark', -1.2, HG - 2, -1.5, mul + 1.2, HG + 1.5, 1.5, 0.3, { col: tone(0.42) }); mulP.box('blink', -0.5, HG + 1.5, -0.5, 0.5, HG + 2.3, 0.5, { col: RD, skip: '' });
    for (let k = 0; k < NM; k++) { const x = X0 + k * mul; emitAt(rimP, x, Y0, ZO, 0); emitAt(mulP, x, Y0, ZO, 0); if (k % 2 === 0) { emitAt(outP, x, Y0, ZO, 0); emitAt(mulG, x, Y0, ZO, 0); } }
    for (let c = 0; c < 24; c++) {
      const g = gridGeo(10, 2, (u, v) => { const x = X0 + (c + u) * P / 24, h = 6 + v * (HG - 8); return [x, Y0 + h, ZO + 0.2, 0, 0, -1, u, v]; });
      const m = add(g, glass, 'ring:glass'); m.renderOrder = 2;
    }
  }

  // ---------------------------------------------------------------- the hub on the ring's axis, and the spokes
  {
    const hH = RAD - HUB_R, NCH = 24;
    for (let c = 0; c < NCH; c++) {
      const g = gridGeo(32, 6, (u, v) => { const x = X0 + (c + u) * P / NCH, z = -HUB_L + v * 2 * HUB_L, k = 0.38 + 0.12 * hash(Math.floor(z / 40) * 5.1 + c); return [x, Y0 + hH, z, 0, -1, 0, (c + u) * 2 * Math.PI * HUB_R / NCH / 10, z / 10, k, k * 1.03, k * 1.1]; });
      add(g, techM, 'ring:hub');
      for (const sz of [-1, 1]) {
        const g2 = gridGeo(32, 4, (u, v) => { const x = X0 + (c + u) * P / NCH, h = hH + v * (HUB_R - 2); return [x, Y0 + h, sz * HUB_L, 0, 0, sz, (c + u) * 4, v * 4, 0.6, 0.6, 0.62]; });
        add(g2, techM, 'ring:hubcap');
      }
    }
    const HB = new Part(); for (const z of [-150, -90, -30, 30, 90, 150]) HB.box('glow', 0, -0.4, z - 1.2, P / 48, 0, z + 1.2, { col: z % 60 ? WH : CY, skip: '+y' });
    for (let k = 0; k < 48; k++) W.emit(HB, frame(X0 + k * P / 48, Y0 + hH, 0, 1, 0));
    // spokes: tubes from the floor to the hub, their width pre-stretched along x so the bend draws them straight-sided
    const SN = 20, levels = [0, 4, 10, 18, 30, 60, 120, 220, 340, 480, 620, 760, 880, 980, 1060].filter((h) => h < hH - 20).concat([hH]);   // [ringv3] (any ring radius)
    for (const S of spokes) {
      const rad = (h) => (h < 30 ? S.r * (1 + 0.2 * Math.pow(1 - h / 30, 2)) : S.r) * 0.92;
      const g = gridGeo(SN, levels.length - 1, (u, v, i, j) => {
        const a = u * TAU, h = levels[j], r = rad(h), st = RAD / (RAD - h), c = Math.cos(a), s = Math.sin(a), k = 0.82 + 0.1 * ((i % 4) === 0 ? -1 : 0);
        return [S.x + c * r * st, Y0 + h, S.z + s * r, c, 0, s, u * TAU * r / 8, h / 8, k, k, k * 1.02];
      });
      add(g, techM, 'ring:spoke', { cast: true });
      // bands every 120 m, lit elevator tracks up four sides, a ring of lights round the foot
      for (let j = 4; j < levels.length - 1; j++) {
        const h = levels[j], r = S.r * 0.92 + 1.2, st = RAD / (RAD - h), g2 = gridGeo(SN, 1, (u, v) => { const a = u * TAU, c = Math.cos(a), s = Math.sin(a); return [S.x + c * r * st, Y0 + h + v * 4, S.z + s * r, c, 0, s, u * 6, v, 0.4, 0.4, 0.42]; });
        add(g2, darkM, 'ring:spokeband');
      }
      for (let q = 0; q < 4; q++) {
        const a = q * TAU / 4 + 0.4, c = Math.cos(a), s = Math.sin(a), r = S.r * 0.92 + 0.3;
        const g3 = gridGeo(1, levels.length - 1, (u, v, i, j) => { const h = Math.max(6, levels[j]), st = RAD / (RAD - h), w = (u - 0.5) * 1.4; return [S.x + (c * r - s * w) * st, Y0 + h, S.z + s * r + c * w, c, 0, s, u, v, CY[0], CY[1], CY[2]]; });
        add(g3, glow, 'ring:spokelight');
      }
      const foot = new Part(); for (let q = 0; q < 24; q++) { const a = q * TAU / 24, r = S.r + 2; foot.box('glow', Math.cos(a) * r - 0.4, 0.5, Math.sin(a) * r - 0.4, Math.cos(a) * r + 0.4, 0.8, Math.sin(a) * r + 0.4, { col: AM, skip: '-y' }); }
      W.emit(foot, frame(S.x, Y0, S.z, 1, 0));
    }
  }

  // ---------------------------------------------------------------- bulkheads: a frame across the whole floor, the road bored through it
  const bulks = [];
  for (const name of ['bulkA', 'bulkB']) {
    const sp = tagSpan(name); if (!sp) continue;
    const sm = (sp[0] + sp[1]) / 2, xb = tr.x(sm), zr = tr.z(sm), TB = 36, HB = 64, wo = railT(sm) + 0.35, HT = 9;
    bulks.push({ x: xb, s: sm, half: TB / 2 + 4 });
    const B = new Part(), hx = TB / 2;
    B.cbox('hull', -hx, 0, ZW - zr, hx, HB, -wo - 1.2, 0.8, { col: tone(0.64), t: 8 }); B.cbox('hull', -hx, 0, wo + 1.2, hx, HB, ZO - zr, 0.8, { col: tone(0.64), t: 8 });
    B.cbox('hull', -hx, HT + 1.6, -wo - 1.4, hx, HB, wo + 1.4, 0.8, { col: tone(0.6), t: 8 });
    for (const sx of [-1, 1]) {   // ribbed faces, lit portal, signs
      for (let z = ZW - zr + 8; z < ZO - zr - 8; z += 16) if (Math.abs(z) > wo + 6) B.cbox('dark', sx * hx - 0.8, 0, z - 1, sx * hx + 0.8, HB - 2, z + 1, 0.2, { col: tone(0.42) });
      B.box('glow', sx * (hx + 0.3) - 0.15, HT + 0.4, -wo - 0.8, sx * (hx + 0.3) + 0.15, HT + 0.9, wo + 0.8, { col: AM, skip: '' });
      for (const sz of [-1, 1]) B.box('glow', sx * (hx + 0.3) - 0.15, 0.4, sz * (wo + 0.6) - 0.25, sx * (hx + 0.3) + 0.15, HT + 0.9, sz * (wo + 0.6) + 0.25, { col: AM, skip: '' });
      B.decal('haz', [sx * (hx + 0.05), HT + 1.6, -wo - 1.4 * sx], [sx * (hx + 0.05), HT + 1.6, wo + 1.4 * sx], [sx * (hx + 0.05), HT + 4.2, wo + 1.4 * sx], [sx * (hx + 0.05), HT + 4.2, -wo - 1.4 * sx], 0, (2 * wo + 2.8) / 6, [sx, 0, 0]);
      for (let z = ZW - zr + 20; z < ZO - zr - 20; z += 40) B.box('glow', sx * (hx + 0.3) - 0.1, HB - 6, z - 6, sx * (hx + 0.3) + 0.1, HB - 5.4, z + 6, { col: WH.map((v) => v * 0.7), skip: '' });
    }
    W.emit(B, frame(xb, Y0, zr, 1, 0), { paint: PAL.graphite });
    // the tunnel's own lining follows the road exactly (its walls stand just behind the rails)
    const s0 = sm - TB / 2 - 1, s1 = sm + TB / 2 + 1, n = Math.ceil((s1 - s0) / 2);
    for (const side of [-1, 1]) {
      const g = gridGeo(n, 3, (u, v, i, j) => { const s = s0 + u * (s1 - s0), t = side * (railT(s) + 0.35), p = tr.point(s, t), h = [0, 1.1, HT, HT + 1.6][j], hh = tr.heading(s), nx = Math.cos(hh) * side, nz = -Math.sin(hh) * side; return [p.x, tr.y(s) + h, p.z, nx, 0, nz, s / 4, h / 4, 0.7, 0.7, 0.72]; });
      add(g, techM, 'ring:tunnelwall', { cast: true });
    }
    const gc = gridGeo(n, 4, (u, v) => { const s = s0 + u * (s1 - s0), t = (v - 0.5) * 2 * (railT(s) + 0.35), p = tr.point(s, t); return [p.x, tr.y(s) + HT, p.z, 0, -1, 0, s / 4, t / 4, 0.55, 0.55, 0.58]; });
    add(gc, darkM, 'ring:tunnelroof');
    const LT = new Part(); LT.box('glow', -1.6, -0.12, -0.18, 1.6, 0, 0.18, { col: WH, skip: '+y' });
    for (let s = s0 + 2; s < s1; s += 6) for (const t of [-2.6, 2.6]) { const p = tr.point(s, t); emitAt(LT, p.x, tr.y(s) + HT, p.z, -tr.heading(s) + Math.PI / 2); }
  }
  const inBulk = (x, pad = 0) => bulks.some((b) => Math.abs(((x - b.x) % P + P * 1.5) % P - P / 2) < b.half + pad);
  const nearSpoke = (x, z, pad) => spokes.some((S) => Math.hypot(((x - S.x) % P + P * 1.5) % P - P / 2, z - S.z) < S.r * 1.6 + pad);

  // ---------------------------------------------------------------- the raised deck: piers, girders and a lit fascia under the elevated road
  {
    const lift = (s) => tr.y(s) - Y0;
    const pier = new Part(); pier.cbox('hull', -0.9, 0, -0.9, 0.9, 1, 0.9, 0.15, { col: tone(0.66), t: 4 });
    let sDeck0 = null, sDeck1 = null;
    for (let i = iA; i < iA + NL; i++) { const s = i * ds; if (lift(s) > 0.6) { if (sDeck0 === null) sDeck0 = s; sDeck1 = s; } }
    if (sDeck0 !== null) {
      for (const side of [-1, 1]) {
        const n = Math.ceil((sDeck1 - sDeck0) / 2);
        const g = gridGeo(n, 2, (u, v, i, j) => { const s = sDeck0 + u * (sDeck1 - sDeck0), t = side * (railT(s) + 0.42), p = tr.point(s, t), y = tr.y(s), h = [-Math.min(1.6, lift(s)), -0.05, 0.02][j], hh = tr.heading(s); return [p.x, y + h, p.z, Math.cos(hh) * side, 0, -Math.sin(hh) * side, s / 4, h, 0.62, 0.62, 0.65]; });
        add(g, techM, 'ring:fascia', { cast: true });
      }
      const n = Math.ceil((sDeck1 - sDeck0) / 2);
      const gu = gridGeo(n, 4, (u, v) => { const s = sDeck0 + u * (sDeck1 - sDeck0), t = (v - 0.5) * 2 * (railT(s) + 0.42), p = tr.point(s, t); return [p.x, tr.y(s) - Math.min(1.6, lift(s)), p.z, 0, -1, 0, s / 4, t / 4, 0.5, 0.5, 0.52]; });
      add(gu, darkM, 'ring:deckunder');
      const FL = new Part(); FL.box('glow', -2.5, -0.5, -0.06, 2.5, -0.35, 0.06, { col: CY, skip: '' });
      for (let s = sDeck0; s < sDeck1; s += 8) for (const side of [-1, 1]) { const p = tr.point(s, side * (railT(s) + 0.5)); if (lift(s) > 1.2) emitAt(FL, p.x, tr.y(s), p.z, -tr.heading(s) + Math.PI / 2); }
      for (let s = sDeck0 + 12; s < sDeck1 - 6; s += 22) {
        const L = lift(s) - 1.6; if (L < 0.8) continue;
        for (const t of [-4.2, 4.2]) { const p = tr.point(s, t); W.emit(pier, new THREE.Matrix4().makeScale(1, L, 1).setPosition(p.x, Y0 - 0.1, p.z)); }
        const p = tr.point(s, 0), cb = new Part(); cb.cbox('dark', -0.5, -1.2, -railT(s) - 0.3, 0.5, 0, railT(s) + 0.3, 0.1, { col: tone(0.5) });
        emitAt(cb, p.x, tr.y(s) - 1.6, p.z, -tr.heading(s) + Math.PI / 2);
      }
      level.ringDeck = [sDeck0, sDeck1];
    }
  }

  // a free spot beside the road: clear of every leg by `need` metres plus the footprint, on the floor, off the spoke feet and bulkheads
  const free = (x, z, foot, need = 6) => !VD.inBay(x, z, foot + 8) && z - foot > ZW + 42 && z + foot < ZO - 10 && !inBulk(x, foot) && !nearSpoke(x, z, foot) && dTrack(x, z) > 8 + need + foot;
  // ---------------------------------------------------------------- [ringv2] districts: the station's working floor
  // Every stretch of floor is a part of a working station, dressed from the tech kit (no lawns, trees, city towers or
  // containers): the SPACEPORT (dock: freighters in cradles with service towers, landing pads with shuttles, numbered
  // hangars along the road), the SENSOR ARRAY (glass: dishes tipped at the window, antenna masts, pads), the DATA CORE (habitat
  // and the skyway deck: tech towers with holo signs on lit plinths, server stacks under lit frames, conduit racks along the
  // service roads), the REACTOR (the containment vessel, tank farms, stacks, radiator fins, pipe bridges). Everything stands
  // clear of the race road's centre line by its footprint plus 14 m or more (behind the barriers).
  const thin = (list, d) => { const out = []; for (const p of list) if (!out.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < d + (p[2] || 0) + (q[2] || 0))) out.push(p); return out; };
  const wrapD = (dx) => ((dx % P) + P * 1.5) % P - P / 2;
  const onSvc = (z, foot) => Math.abs(Math.abs(z) - 150) < 5.5 + foot;   // the two service roads
  const used = [], clear = (x, z, r) => !used.some((q) => Math.hypot(wrapD(q[0] - x), q[1] - z) < q[2] + r);
  const place = (x, z, r, need = 6, svc = true) => (free(x, z, r, need) && (!svc || !onSvc(z, r)) && clear(x, z, r) ? (used.push([x, z, r]), true) : false);
  const zC = new Map(), zoneAt = (x) => { const k = Math.floor(((((x - X0) % P) + P) % P) / 8); if (!zC.has(k)) zC.set(k, zoneOf(X0 + k * 8 + 4)); return zC.get(k); };
  const zoneSpan = (k) => { const sp = zones[k]; if (!sp) return null; let xa = 1e9, xb = -1e9; for (let s = sp[0]; s <= sp[1]; s += 10) { const x = tr.x(s); xa = Math.min(xa, x); xb = Math.max(xb, x); } return [xa, xb]; };
  const toRoad = (x, z) => { tr.project(x, z, -1, _pr); const p = tr.point(_pr.s, 0), dx = p.x - x, dz = p.z - z, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l, _pr.s]; };
  const faceTo = (part, x, y, z, nx, nz, o) => W.emit(part, frame(x, y, z, nz, -nx), o);   // the part's +Z toward (nx, nz)
  const isTech = (zn) => zn === 'habitat' || zn === 'deck';
  const tankSpots = [], shipList = [], stats = { towers: 0, servers: 0, pads: 0, ships: 0, hangars: 0, holo: 0, antennas: 0, dishes: 0, tanks: 0, reactors: 0, masts: 0, racks: 0 };
  const poolP = poolPart(18, [0.2, 0.19, 0.17]), mastP = lightMastPart(16), reactorAt = [], padAt = [];
  const mastAt = (x, z) => { emitAt(mastP, x, Y0, z, 0); emitAt(poolP, x, Y0, z, 0); stats.masts++; };

  // ---- the reactor: the containment vessel where the reactor district has room for it, a ring of tank farms round it
  { const zs = zoneSpan('reactor');
    if (zs) for (let x = zs[0] + 60; x < zs[1] - 60 && stats.reactors < 1; x += 12) for (const z of [-60, 60, -20, 20, 100, -100]) {
      if (!place(x, z, 52, 6)) continue;
      emitAt(reactorPart(), x, Y0, z, 0.3); stats.reactors++; reactorAt.push([x, z, 0.3]);
      emitAt(holoPart(HOLO.reactor, 8, 9), x + 30, Y0, z + 30, Math.PI / 4);
      break;
    } }
  // ---- the spaceport: freighters in their cradles with a service tower at the bow and stern, pads with shuttles, hangars
  let nPad = 0, nHangar = 0;
  for (let x = X0; x < X0 + P; x += 7) {
    const zn = zoneAt(x);
    for (let k = 0, nk = zn === 'misc' ? 2 : 4; k < nk; k++) {
      const z = rr(ZW + 46, ZO - 14), r = R();
      if (zn === 'dock') {
        if (r < 0.07) { if (place(x, z, 40, 8)) { const h = R() < 0.5 ? 0 : Math.PI; W.emit(shipPart(R), frame(x, Y0, z, Math.cos(h), Math.sin(h))); shipList.push([x, z]); stats.ships++;
          for (const dx of [-26, 26]) { const sz = R() < 0.5 ? -1 : 1; faceTo(serviceTowerPart(5, 24 + R() * 6), x + dx, Y0, z + sz * 15, 0, -sz); }
          for (const dx of [-60, 0, 60]) for (const sz of [-1, 1]) if (free(x + dx, z + sz * 26, 2, 6) && !onSvc(z + sz * 26, 2)) mastAt(x + dx, z + sz * 26); } }
        else if (r < 0.16) { if (place(x, z, 22, 6)) { emitAt(padPart(++nPad), x, Y0 - 0.1, z, 0); padAt.push([x, z]); if (R() < 0.75) emitAt(shuttlePart(R), x, Y0 + 0.2, z, R() * TAU); stats.pads++; } }
        else if (r < 0.26) { const n = 2 + (R() * 3 | 0), rad = rr(5, 9); if (place(x, z, rad * n * 0.7 + 4, 6)) { const yw = R() * TAU; for (let q = 0; q < n; q++) { const qx = x + Math.cos(yw) * (q - (n - 1) / 2) * (rad * 2 + 1.5), qz = z + Math.sin(yw) * (q - (n - 1) / 2) * (rad * 2 + 1.5); emitAt(tankPart(rad, rr(10, 18), R), qx, Y0, qz, yw, { paint: pick(R(), ['white', 'white', 'orange', 'slate']) }); stats.tanks++; } } }
      } else if (zn === 'glass') {
        if (z > 20 && r < 0.07) { if (place(x, z, 16, 6)) { emitAt(dishPart(R), x, Y0, z, 0); stats.dishes++; } }
        else if (r < 0.06) { if (place(x, z, 6, 6)) { emitAt(antennaPart(R), x, Y0, z, R() * TAU); stats.antennas++; } }
        else if (z < 120 && r < 0.1) { if (place(x, z, 22, 6)) { emitAt(padPart(++nPad), x, Y0 - 0.1, z, 0); padAt.push([x, z]); if (R() < 0.7) emitAt(shuttlePart(R), x, Y0 + 0.2, z, R() * TAU); stats.pads++; } }
      } else if (zn === 'reactor' || zn === 'misc') {
        if (r < 0.03) { const rad = rr(6, 12); if (place(x, z, rad + 2, 5)) { emitAt(tankPart(rad, rr(10, 22), R), x, Y0, z, R() * TAU, { paint: pick(R(), ['white', 'yellow', 'slate']) }); stats.tanks++; } }
        else if (r < 0.045) { if (place(x, z, 5, 4)) emitAt(stackPart(R), x, Y0, z, R() * TAU); }
        else if (r < 0.075) { if (place(x, z, 6, 4)) emitAt(radiatorPart(R), x, Y0, z, R() * TAU); }
        else if (r < 0.085) { if (place(x, z, 6, 6)) { emitAt(antennaPart(R), x, Y0, z, R() * TAU); stats.antennas++; } }
        else if (r < 0.1) { if (place(x, z, 12, 6)) { const n = 3 + (R() * 2 | 0); for (let q = 0; q < n; q++) emitAt(serverPart(R, 12), x, Y0, z + (q - (n - 1) / 2) * 4.2, 0); stats.servers += n; } }
        else if (r < 0.115) { const rad = rr(5, 8); if (place(x, z, rad * 2.2 + 2, 5)) { for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) emitAt(tankPart(rad, rr(9, 16), R), x + dx * (rad + 0.8), Y0, z + dz * (rad + 0.8), R() * TAU); stats.tanks += 4; } }
      }
    }
  }
  // ---- hangars along the road in the spaceport and on the inner side of the glass mile: numbered doors open to the road
  for (const key of ['dock', 'glass']) {
    const sp = zones[key]; if (!sp) continue;
    for (let s = sp[0] + 20; s < sp[1] - 20; s += 6) for (const side of [-1, 1]) {
      if (Math.abs(tr.curvature ? tr.curvature(s) : 0) > 0.012) continue;
      const off = railT(s) + 8, hD = 20, h = tr.heading(s), nx = -Math.cos(h) * side, nz = Math.sin(h) * side;   // (nx, nz): out from the road on this side
      const p = tr.point(s, side * off), cx = p.x + nx * hD / 2, cz = p.z + nz * hD / 2, fx = Math.sin(h), fz = Math.cos(h);
      if (key === 'glass' && cz > 110) continue;
      const pts = [[-15, 0], [15, 0], [0, 0], [-15, hD], [15, hD], [0, hD]].map(([u, v]) => [p.x + fx * u + nx * v, p.z + fz * u + nz * v, v]);
      if (!pts.every(([x, z, v]) => dTrack(x, z) > off + v - 1.5 && z > ZW + 46 && z < ZO - 12 && !onSvc(z, 0) && !inBulk(x, 4) && !nearSpoke(x, z, 4) && !VD.inBay(x, z, 6))) continue;
      if (!clear(cx, cz, 19)) continue; used.push([cx, cz, 19]);
      faceTo(hangarPart(R, 10 + (++nHangar)), p.x, Y0 - 0.05, p.z, -nx, -nz, { tint: 0.94 + R() * 0.1, paint: pick(R(), ['white', 'slate', 'white', 'sand']) }); stats.hangars++;
    }
  }
  // ---- the data core: tech towers in rows along both service roads, server yards between them, conduit racks
  { const towersAt = [];
    for (let x = X0; x < X0 + P; x += 1) {
      if (!isTech(zoneAt(x))) { x += 20; continue; }
      for (const l of [-150, 150]) for (const sg of [-1, 1]) {
        if (R() > 0.06) continue;
        const w = rr(24, 40), d = rr(22, 34), h = rr(48, lite ? 90 : 150), cz = l + sg * (10 + d / 2 + 4), rad = Math.hypot(w, d) / 2 + 4;
        if (cz - d / 2 < ZW + 48 || cz + d / 2 > ZO - 14 || !place(x, cz, rad, 8, false)) continue;
        towersAt.push([x, cz, w, d, h, -sg]);
      }
    }
    const kinds = [HOLO.core, HOLO.sector, HOLO.ring, HOLO.core, HOLO.warn];
    for (const [x, z, w, d, h, front] of towersAt) {
      const T = megaPart(w, d, h, R, { kind: 'tower', lite, t: 6 });
      T.cbox('dark', -w / 2 - 4, 0, -d / 2 - 4, w / 2 + 4, 0.9, d / 2 + 4, 0.15, { col: tone(0.22) });                     // plinth with lit edges
      for (const sz of [-1, 1]) { T.box('glow', -w / 2 - 4, 0.85, sz * (d / 2 + 4) - 0.06, w / 2 + 4, 0.95, sz * (d / 2 + 4) + 0.06, { col: CY.map((v) => v * 0.8), skip: '' }); T.box('glow', sz * (w / 2 + 4) - 0.06, 0.85, -d / 2 - 4, sz * (w / 2 + 4) + 0.06, 0.95, d / 2 + 4, { col: CY.map((v) => v * 0.8), skip: '' }); }
      for (const sx of [-1, 1]) { T.cbox('dark', sx * w / 2 - 1.6, 0.9, d / 2 - 0.2, sx * w / 2 + 0.4, 7, d / 2 + 2.2, 0.1, { col: tone(0.3) }); }   // entrance piers
      T.box('glow', -w / 2 + 2, 6.2, d / 2 + 0.06, w / 2 - 2, 6.5, d / 2 + 0.12, { col: WH.map((v) => v * 0.7), skip: '' });
      // [ringv3] break the block up: gunmetal bands wrapping the shaft (a lit strip under every other one), vertical service
      // risers proud of the faces, hazard paint on the entrance piers, the tower's number stencilled big near the top
      for (let y = rr(12, 16), q = 0; y < h * 0.88; y += rr(10, 17), q++) {
        T.box('dark', -w / 2 - 0.3, y, -d / 2 - 0.3, w / 2 + 0.3, y + 1.1, d / 2 + 0.3, { col: tone(0.42), skip: '' });
        if (q % 2 === 0) T.box('glow', -w / 2 - 0.32, y - 0.14, -d / 2 - 0.32, w / 2 + 0.32, y - 0.02, d / 2 + 0.32, { col: (R() < 0.6 ? CY : [2.2, 1.5, 0.8]).map((v) => v * 0.7), skip: '+y-y' });
      }
      for (const [ax, sg] of [['z', 1], ['z', -1], ['x', 1], ['x', -1]]) for (let k = 0, n = 1 + (R() * 3 | 0); k < n; k++) {
        const L = ax === 'z' ? w : d, u = (R() - 0.5) * (L - 6), y1 = h * (0.35 + 0.55 * R()), e = ax === 'z' ? d / 2 : w / 2;
        if (ax === 'z') T.box('dark', u - 0.45, 1, sg * e - (sg < 0 ? 0.5 : 0), u + 0.45, y1, sg * e + (sg > 0 ? 0.5 : 0), { col: tone(0.34), skip: '-y' });
        else T.box('dark', sg * e - (sg < 0 ? 0.5 : 0), 1, u - 0.45, sg * e + (sg > 0 ? 0.5 : 0), y1, u + 0.45, { col: tone(0.34), skip: '-y' });
      }
      for (const sx of [-1, 1]) T.decal('haz', [sx * w / 2 - 1.6, 1.2, d / 2 + 2.22], [sx * w / 2 + 0.4, 1.2, d / 2 + 2.22], [sx * w / 2 + 0.4, 2.6, d / 2 + 2.22], [sx * w / 2 - 1.6, 2.6, d / 2 + 2.22], 0, 0.3, [0, 0, 1]);
      { const num = 10 + stats.towers % 90, dh = Math.min(7, w * 0.18); for (const [dg, k] of [[Math.floor(num / 10), 0], [num % 10, 1]]) T.digit(dg, -w / 2 + 2.5 + k * dh * 0.56, h - dh - 6, dh * 0.5, dh, d / 2 + 0.1); }
      const hs = Math.min(16, w * 0.5), hy = Math.min(h * 0.55, 46);                                                     // a holo sign hung off the face
      T.quad('holo', [-hs / 2, hy, d / 2 + 2.5], [hs / 2, hy, d / 2 + 2.5], [hs / 2, hy + hs, d / 2 + 2.5], [-hs / 2, hy + hs, d / 2 + 2.5], { uv: holoUV(kinds[(stats.towers) % kinds.length]), out: [0, 0, 1] });
      for (const sx of [-1, 1]) T.tube('dark', [sx * hs / 2, hy + hs * 0.5, d / 2], [sx * hs / 2, hy + hs * 0.5, d / 2 + 2.5], 0.12, { m: 5 });
      W.emit(T, frame(x, Y0, z, front > 0 ? 1 : -1, 0), { uo: R(), vo: R(), tint: 0.92 + R() * 0.14, paint: pick(R(), ['white', 'slate', 'graphite', 'steel', 'white', 'sand']) }); stats.towers++; stats.holo++;
      emitAt(poolPart(12, [0.34, 0.23, 0.12]), x, Y0, z + front * (d / 2 + 9), 0);   // warm light spilling out of the lobby
    }
    // server yards: rows of stacks under a lit frame
    for (let x = X0; x < X0 + P; x += 5) {
      if (!isTech(zoneAt(x)) || R() > 0.22) continue;
      const z = rr(ZW + 50, ZO - 20), n = 3 + (R() * 3 | 0), L = 14, Dz = n * 4.4;
      if (!place(x, z, Math.hypot(L, Dz) / 2 + 3, 6)) continue;
      const F = new Part(), hx = L / 2 + 2, hz = Dz / 2 + 1;
      for (let q = 0; q < n; q++) emitAt(serverPart(R, L), x, Y0, z + (q - (n - 1) / 2) * 4.4, 0);
      for (const [px, pz] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]]) F.cbox('hull', px - 0.3, 0, pz - 0.3, px + 0.3, 8, pz + 0.3, 0.06, { col: tone(0.6) });
      for (const pz of [-hz, hz]) F.cbox('dark', -hx - 0.3, 7.6, pz - 0.25, hx + 0.3, 8.2, pz + 0.25, 0.05, { col: tone(0.4) });
      for (let q = 0; q <= n; q++) { const pz = -hz + q * (2 * hz / n); F.cbox('dark', -hx, 7.7, pz - 0.15, hx, 8.0, pz + 0.15, 0.03, { col: tone(0.35) }); F.box('glow', -hx + 0.5, 7.62, pz - 0.08, hx - 0.5, 7.7, pz + 0.08, { col: WH.map((v) => v * 0.6), skip: '+y' }); }
      F.box('blink', -0.2, 8.2, -hz - 0.2, 0.2, 8.5, -hz + 0.2, { col: RD, skip: '' });
      W.emit(F, frame(x, Y0, z, 1, 0)); stats.servers += n;
    }
    // antenna masts and light masts between them
    for (let x = X0; x < X0 + P; x += 9) { const zn = zoneAt(x); if (!isTech(zn) && zn !== 'reactor') continue; const z = rr(ZW + 50, ZO - 20), r = R();
      if (r < 0.05) { if (place(x, z, 6, 6)) { emitAt(antennaPart(R), x, Y0, z, R() * TAU); stats.antennas++; } }
      else if (r < 0.1) { if (place(x, z, 3, 6)) mastAt(x, z); } }
  }
  // conduit racks along the service roads through the data core and the reactor: posts every 12 m, coolant pipes and cable trays
  { const CP = conduitPart(12);
    for (const l of [-150, 150]) for (const sg of [l < 0 ? 1 : -1]) { const z = l + sg * 7.5;   // (the side toward the middle of the floor)
      for (let x = X0; x < X0 + P; x += 12) { const zn = zoneAt(x); if (!(isTech(zn) || zn === 'reactor')) continue;
        if (!(dTrack(x, z) > 14 && dTrack(x + 12, z) > 14 && dTrack(x + 6, z) > 14) || VD.inBay(x, z, 4) || VD.inBay(x + 12, z, 4) || inBulk(x, 4) || inBulk(x + 12, 4) || nearSpoke(x, z, 4) || nearSpoke(x + 12, z, 4)) continue;
        emitAt(CP, x, Y0, z, 0); stats.racks++; } } }
  // holo signs on emitter pylons beside the road, facing it, every ~150 m (the district's name, sector numbers, arrows)
  { let last = -1e9;
    for (let i = iA; i < iA + NL; i += 3) {
      const s = i * ds; if (s - last < 150 || inBulk(tr.x(s), 30)) continue;
      const zn = zoneAt(tr.x(s)), kind = zn === 'reactor' ? (R() < 0.5 ? HOLO.reactor : HOLO.cool) : zn === 'dock' ? HOLO.dock : isTech(zn) ? (R() < 0.5 ? HOLO.core : HOLO.sector) : zn === 'glass' ? HOLO.ring : HOLO.sector;
      if (Math.abs(tr.y(s) - Y0) > 0.3) continue;
      const side = R() < 0.5 ? -1 : 1, off = railT(s) + 4.6, p = tr.point(s, side * off), h = tr.heading(s), nx = Math.cos(h) * side, nz = -Math.sin(h) * side;
      if (dTrack(p.x, p.z) < off - 0.5 || nearSpoke(p.x, p.z, 3) || !clear(p.x, p.z, 3) || VD.inBay(p.x, p.z, 6) || VD.skyOpen(side, s)) continue;
      used.push([p.x, p.z, 3]); faceTo(holoPart(kind, 5.5, 4.6), p.x, Y0, p.z, nx, nz); emitAt(poolPart(7, kind === HOLO.reactor || kind === HOLO.warn ? [0.3, 0.17, 0.04] : kind === HOLO.arrows ? [0.3, 0.06, 0.03] : [0.04, 0.2, 0.28]), p.x, Y0, p.z, 0); stats.holo++; last = s;
    } }
  // airlocks in the face of the wall's lowest terrace (every few ribs), lit for the docks
  { const AL = airlockPart(12, 7.5); for (let k = 2; k < 120; k += 5) { const x = X0 + (k + 0.5) * (P / 120); emitAt(AL, x, Y0, ZW + 14, 0); } }
  // ---- [ringv2] the user's sci-fi kitbash (low-poly set of the free sci-fi kitbash): fuel cells, coolant pump columns,
  // machinery units and clamps, scaled up to station size, drawn instanced in painted steel with the hull plating projected
  // onto them (they carry no UVs). Pump columns stand at the ends of the reactor's coolant lines, cells round its foot.
  const KIT = { cell: [], pump: [], unit: [], clamp: [] }, KS = { cell: 30, pump: 43, unit: 38, clamp: 38 };
  const kit = (k, x, z, yaw, f = 1) => KIT[k].push([x, Y0 - 0.05, z, yaw, KS[k] * f]);
  for (const [x, z, yw] of reactorAt) {
    for (let k = 0; k < 4; k++) { const a = yw + k * TAU / 4, d = 24 + 23.5; kit('pump', x + Math.cos(a) * d, z + Math.sin(a) * d, -a); }
    for (let k = 0; k < 4; k++) for (const da of [-0.12, 0.12]) { const a = yw + TAU / 8 + k * TAU / 4 + da, d = 39; kit('cell', x + Math.cos(a) * d, z + Math.sin(a) * d, R() * TAU); }
  }
  for (const [x, z] of padAt) { const a = R() * TAU; kit('cell', x + Math.cos(a) * 21.5, z + Math.sin(a) * 21.5, R() * TAU, 0.8); kit('cell', x + Math.cos(a + 0.24) * 21.5, z + Math.sin(a + 0.24) * 21.5, R() * TAU, 0.8); }
  for (let x = X0; x < X0 + P; x += 11) {
    const zn = zoneAt(x), z = rr(ZW + 50, ZO - 18), r = R();
    if (zn === 'reactor' || zn === 'misc') {
      if (r < 0.05) { if (place(x, z, 5, 5)) kit('unit', x, z, R() * TAU); }
      else if (r < 0.08) { if (place(x, z, 8, 5)) { const yw = R() * TAU; for (let q = 0; q < 3; q++) kit('pump', x + Math.cos(yw) * (q - 1) * 5, z + Math.sin(yw) * (q - 1) * 5, yw); } }
      else if (r < 0.11) { if (place(x, z, 8, 5)) for (let q = 0; q < 4; q++) kit('cell', x + (q % 2 - 0.5) * 6.5, z + ((q >> 1) - 0.5) * 6.5, R() * TAU); }
    } else if (isTech(zn)) {
      if (r < 0.035) { if (place(x, z, 5, 5)) kit('unit', x, z, R() * TAU); }
      else if (r < 0.06) { if (place(x, z, 4, 5)) kit('pump', x, z, R() * TAU); }
    } else if (zn === 'dock' || zn === 'glass') {
      if (r < 0.04) { if (place(x, z, 4, 5)) kit('clamp', x, z, R() * TAU); }
      else if (r < 0.07) { if (place(x, z, 6, 5)) for (let q = 0; q < 3; q++) kit('cell', x + (q - 1) * 6, z, R() * TAU, 0.9); }
    }
  }
  { const tm = techM.map, kitMat = (col, rough, metal, uk) => (m) => {
      m.color = new THREE.Color(col); m.roughness = rough; m.metalness = metal; m.envMapIntensity = 1.1; m.vertexColors = false;
      chainCompile(m, (sh) => {
        sh.uniforms.uKitMap = { value: tm }; sh.uniforms.uKS = { value: uk };
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKP; varying vec3 vKN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKP = position; vKN = normal;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uKitMap; uniform float uKS; varying vec3 vKP; varying vec3 vKN;')
          .replace('#include <color_fragment>', `#include <color_fragment>
            { vec3 bw = pow(abs(normalize(vKN)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z + 1e-5);
              vec3 tc = texture2D(uKitMap, vKP.yz * uKS).rgb * bw.x + texture2D(uKitMap, vKP.xz * uKS).rgb * bw.y + texture2D(uKitMap, vKP.xy * uKS).rgb * bw.z;
              diffuseColor.rgb *= tc * 1.4; }`);
      }, 'ringv2kit' + uk);
    };
    if (tm) {
      await ringInstances(level, root, 'kb_cell', KIT.cell, { bucket: 600, mat: kitMat(0xd9dbe0, 0.42, 0.35, 7.5) });
      await ringInstances(level, root, 'kb_pump', KIT.pump, { bucket: 600, mat: kitMat(0x7a8088, 0.38, 0.75, 10) });
      await ringInstances(level, root, 'kb_unit', KIT.unit, { bucket: 600, mat: kitMat(0xc2c6cc, 0.45, 0.45, 9) });
      await ringInstances(level, root, 'kb_clamp', KIT.clamp, { bucket: 600, mat: kitMat(0xc9a227, 0.5, 0.3, 9) });
    }
    stats.kit = { cell: KIT.cell.length, pump: KIT.pump.length, unit: KIT.unit.length, clamp: KIT.clamp.length }; }
  level.ringTech = stats;
  // ---------------------------------------------------------------- [ringv2] the road's own edge: the old ring's trench kit
  // Back from the first ring: trench walls (hull modules with neon bars, pipe runs, louvred vents, section numbers) on the
  // outside of the corners and down the docking trench off the grid, chevron screens on the outside of the hard corners,
  // numbered gantries over the straights, pipe bridges over the reactor's road, amber floor lights on the way into corners.
  // All of it stands behind the barrier (the walls' foot 1.7 m behind the rail line, gantry legs 1.15 m): the rails are the
  // colliders, nothing here reaches into the corridor.
  {
    const HT = 10.5, HM = 6.5, D = 3.2, nS = tr.n, lapL = tr.lapLength;
    const home = (i) => iA + ((((i - iA) % NL) + NL) % NL), idx = (s) => Math.round(s / ds);
    const offAt = (s) => railT(s) + 1.7, flat = (s) => Math.abs(tr.y(s) - Y0) < 0.25;
    const turn = new Int8Array(nS), sharp = new Uint8Array(nS), corners = [], seen = new Set();
    for (const c of road.corners || []) {
      if (c.angle > 0.55) for (let i = c.i0 - 3; i <= c.i1 + 3; i++) { const j = home(i); turn[j] = c.dir === 'R' ? 1 : -1; sharp[j] = c.angle > 1.2 ? 1 : 0; }
      const a = home(c.apex); if (seen.has(a)) continue; seen.add(a); corners.push(c);
    }
    const nearLine = (s, m) => { const d = ((s - sLine) % lapL + lapL) % lapL; return d < m || lapL - d < m; };
    // which wall each side gets per 2 m sample: 0 none, 2 mid wall, 3 trench wall
    const want = (i, side) => {
      const s = i * ds, x = tr.x(s);
      if (VD.inVoid(s) || VD.inBay(x, tr.z(s), 36) || VD.skyOpen(side, s)) return 0;   // [ring2] no wall on the Breach's approach or the sky hairpin's open edge
      if (nearLine(s, 70) || !flat(s) || inBulk(x, 12)) return 0;                        // the grid, the lap board, the raised deck, the bulkheads
      if (turn[i] === side) return 0;                                                       // the inside of a corner stays open: you see across it
      if (turn[i] === -side) return sharp[i] ? 3 : 2;                                       // the outside of a corner: the wall that carries the arrows
      const dn = zoneAt(x), k = hash(Math.floor((s - sLine) / 48) * 2 + (side > 0 ? 1 : 0));
      if (dn === 'misc' && lapF(s) < 0.06 * lapL) return 3;                                       // the docking trench off the grid: walled in on both sides
      if (dn === 'reactor') return k < 0.45 ? 3 : k < 0.7 ? 2 : 0;
      if (dn === 'misc') return k < 0.3 ? 2 : 0;
      return 0;
    };
    const typ = [new Int8Array(nS), new Int8Array(nS)];
    for (let sd = 0; sd < 2; sd++) {
      const side = sd ? 1 : -1, T = typ[sd];
      for (let i = iA; i < iA + NL; i++) {
        const s = i * ds, off = offAt(s); let w = want(i, side); if (!w) continue;
        const p = tr.point(s, side * (off + D)), q = tr.point(s, side * (off + 0.2));
        if (dTrack(p.x, p.z) < off + D - 0.7 || dTrack(q.x, q.z) < off - 0.2 || nearSpoke(p.x, p.z, 2)) w = 0;
        T[i] = w;
      }
      for (let i = iA; i < iA + NL;) { let j = i; while (j < iA + NL && T[j] === T[i]) j++; if (T[i] && j - i < 6) for (let k = i; k < j; k++) T[k] = 0; i = j; }
    }
    const wallP = { 3: [0, 1, 2, 3].map((v) => wallPart(HT, v, R)), 2: [0, 1, 2, 3].map((v) => wallPart(HM, v, R)) };
    const buttP = { 3: [buttressPart(HT, D, 0), buttressPart(HT, D, 1)], 2: [buttressPart(HM, D, 0), buttressPart(HM, D, 1)] }, pylP = { 3: pylonPart(HT, D), 2: pylonPart(HM, D) };
    const pentP = [0, 1, 2].map(() => penthousePart(HT, R)), barsP = { cy: barsPart(CY), rd: barsPart(RD) };
    const digP = [2.0, 1.3].map((dh) => Array.from({ length: 16 }, (_, n) => new Part().digit(n, 0, 0, dh * 0.5, dh, 0)));
    let nMod = 0; const poolCy = poolPart(3.2, [0.03, 0.15, 0.21]), poolRd = poolPart(3.2, [0.25, 0.03, 0.02]);
    const buildRun = (side, type, sa, sb) => {
      const pts = []; let len = 0;
      for (let s = sa; ; s += 1) { const ss = Math.min(s, sb), p = tr.point(ss, side * offAt(ss)); if (pts.length) len += Math.hypot(p.x - pts[pts.length - 1].x, p.z - pts[pts.length - 1].z); pts.push({ x: p.x, z: p.z, l: len, s: ss }); if (ss >= sb) break; }
      if (len < 6) return;
      const n = Math.max(1, Math.round(len / 6)), ml = len / n, Q = []; let k = 0;
      for (let m = 0; m <= n; m++) { const l = m * ml; while (k < pts.length - 2 && pts[k + 1].l < l) k++; const a = pts[k], b = pts[k + 1], f = Math.min(1, Math.max(0, (l - a.l) / Math.max(1e-6, b.l - a.l))); Q.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, s: a.s + (b.s - a.s) * f }); }
      const y = Y0 - 0.08, dirs = [], runPaint = pick(hash(sa * 0.013 + side), ['white', 'slate', 'white', 'graphite', 'steel']);
      for (let m = 0; m < n; m++) {
        let a = Q[m], b = Q[m + 1]; const sm = (a.s + b.s) / 2, i = home(idx(sm)); if (side > 0) [a, b] = [b, a];
        const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, M = frame(a.x, y, a.z, ux, uz, l / 6);
        dirs.push([ux, uz]); nMod++;
        const red = turn[i] === -side, H = type === 3 ? HT : HM, seg = Math.floor((sm - sLine) / 48) * 2 + (side > 0 ? 1 : 0);
        const v = zoneAt(a.x) === 'reactor' ? (hash(seg + m * 0.61) < 0.75 ? 0 : 3) : Math.floor(hash(seg * 3.7 + m * 0.37 + 5) * 4);
        W.emit(wallP[type][v], M, { uo: Math.floor(R() * 8) / 8, vo: Math.floor(R() * 4) / 4, tint: 0.93 + R() * 0.12, paint: runPaint });
        W.emit(barsP[red ? 'rd' : 'cy'], M);
        if (m % 2 === 0) W.emit(red ? poolRd : poolCy, frame(a.x + ux * l / 2 - uz * 0.2, y + 0.08, a.z + uz * l / 2 + ux * 0.2, 1, 0));   // [ringv3] the neon's spill on the floor at the wall's foot
        if (v === 2) {   // section number: counts up round the lap, 120 m to a section
          const num = 1 + Math.floor(lapF(sm) / 120) % 99, kk = type === 3 ? 0 : 1, dh = kk ? 1.3 : 2.0, dy = kk ? 4.3 : 5.4;
          for (const [dg, lx] of [[Math.floor(num / 10), 1.5], [num % 10, 1.5 + dh * 0.52]]) W.emit(digP[kk][dg], frame(a.x + ux * lx * l / 6 - uz * -0.79, y + dy, a.z + uz * lx * l / 6 + ux * -0.79, ux, uz));
        }
        if (!lite && type === 3 && !turn[i] && hash(seg * 1.3 + 9) < 0.4) W.emit(pentP[m % 3], M, { uo: R(), tint: 0.9 + R() * 0.15 });
      }
      for (let m = 0; m <= n; m++) {
        const a = dirs[Math.max(0, m - 1)], b = dirs[Math.min(n - 1, m)]; let ux = a[0] + b[0], uz = a[1] + b[1]; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
        const p = Q[m], end = m === 0 || m === n;
        W.emit(end ? pylP[type] : buttP[type][m % 2], frame(p.x, y, p.z, ux, uz), { uo: R(), vo: R(), tint: 0.95 + R() * 0.1 });
      }
    };
    for (let sd = 0; sd < 2; sd++) {
      const T = typ[sd];
      for (let i = iA; i < iA + NL;) { const t0 = T[i]; let j = i; while (j < iA + NL && T[j] === t0) j++; if (t0 > 0) buildRun(sd ? 1 : -1, t0, i * ds - 1, (j - 1) * ds + 1); i = j; }
    }
    // chevron screens on the outside of the corners (on the wall where there is one, on posts where there is not)
    const boardP = { w0: boardPart(false, false), w1: boardPart(true, false), p0: boardPart(false, true), p1: boardPart(true, true) };
    let nB = 0;
    for (const c of corners) {
      if (c.angle < 0.9) continue;
      const side = c.dir === 'R' ? -1 : 1, sd = side > 0 ? 1 : 0, nb = c.angle > 2 ? 4 : c.angle > 1.3 ? 3 : 2;
      for (let k = 0; k < nb; k++) {
        const i = home(Math.round(c.i0 + (c.i1 - c.i0) * (0.16 + 0.68 * k / Math.max(1, nb - 1)))), s = i * ds; if (!flat(s) || inBulk(tr.x(s), 6)) continue;
        if (VD.inVoid(s) || VD.skyOpen(side, s)) continue;
        const off = offAt(s), wall = typ[sd][i] >= 2;
        const p = tr.point(s, side * (off + (wall ? 0.2 : 0.25))), h = tr.heading(s); if (dTrack(p.x, p.z) < off - 0.2 || nearSpoke(p.x, p.z, 1)) continue;
        const ux = side > 0 ? -Math.sin(h) : Math.sin(h), uz = side > 0 ? -Math.cos(h) : Math.cos(h);
        W.emit(boardP[(wall ? 'w' : 'p') + (side > 0 ? 1 : 0)], frame(p.x, wall ? Y0 - 0.08 + (typ[sd][i] === 3 ? 5.75 : HM + 0.1) : Y0 - 0.08, p.z, ux, uz)); nB++;
      }
      for (let k = 1; k <= 11; k++) for (const sgn of [-1, 1]) {   // amber floor lights on the way in
        const j = home(c.i0 - Math.round(k * 3 / ds)), s = j * ds, p = tr.point(s, sgn * (tr.val('rw', s) - 0.3)), h = tr.heading(s);
        W.emit(floorLightPart(AM), frame(p.x, tr.y(s) + 0.012, p.z, Math.sin(h), Math.cos(h)));
      }
    }
    // gantries (numbered round the lap) over the straights, pipe bridges over the reactor's road
    const legsClear = (s, extra) => [-1, 1].every((side) => { const t = railT(s) + extra, p = tr.point(s, side * t); return dTrack(p.x, p.z) > t - 0.35 && !nearSpoke(p.x, p.z, 2); });
    const walled = (s, m) => { for (let q = s - m; q <= s + m; q += ds) { const i = home(idx(q)); if (typ[0][i] || typ[1][i]) return true; } return false; };
    const straightAt = (s, m) => { for (let q = s - m; q <= s + m; q += ds) if (turn[home(idx(q))]) return false; return true; };
    const across = (s) => { const p = tr.point(s, 0), h = tr.heading(s); return frame(p.x, tr.y(s) - 0.05, p.z, -Math.cos(h), Math.sin(h)); };
    const spans = [], freeS = (s, m) => spans.every((q) => { const d = Math.abs(q - s) % lapL; return Math.min(d, lapL - d) > m; });
    let nG = 0, nPB = 0;
    for (let s = iA * ds + 20; s < (iA + NL) * ds - 10; s += 10) {
      if (nearLine(s, 60) || !flat(s) || inBulk(tr.x(s), 40) || !legsClear(s, 1.15) || VD.inBay(tr.x(s), tr.z(s), 40)) continue;
      const rx = zoneAt(tr.x(s)) === 'reactor';
      if (rx && freeS(s, 90) && legsClear(s, 5.4) && !walled(s, 4)) { W.emit(pipeBridgePart(railT(s) + 1.15), across(s), { tint: 0.9 + R() * 0.2 }); spans.push(s); nPB++; }
      else if (freeS(s, 330) && straightAt(s, 10)) { nG++; W.emit(gantryPart(railT(s) + 1.15, CY, Math.floor(nG / 10) % 10, nG % 10), across(s)); spans.push(s); }
    }
    level.ringRoadside = { modules: nMod, boards: nB, gantries: nG, pipeBridges: nPB };
  }

  // ---------------------------------------------------------------- the start: lap board and pit buildings
  { const sB = sLine + 30, p = tr.point(sB, railT(sB) + 6); emitAt(LB.part, p.x, Y0, p.z, -tr.heading(sB) + Math.PI); }

  // ---------------------------------------------------------------- road-side light strips on the barriers (the ribbon of light round the ring)
  { const ST = new Part(); ST.box('glow', -0.9, 0, -0.04, 0.9, 0.09, 0.04, { col: CY.map((v) => v * 0.8), skip: '' });
    for (let i = iA; i < iA + NL; i += 6) { const s = i * ds; if (bulks.some((b) => Math.abs(s - b.s) < 22)) continue; for (const side of [-1, 1]) { if (VD.inVoid(s) || VD.skyOpen(side, s)) continue; const p = tr.point(s, side * (railT(s) + 0.15)); emitAt(ST, p.x, tr.y(s) + 1.05, p.z, -tr.heading(s) + Math.PI / 2); } } }

  // [ring2] the maglev: a beam 14 m up on pylons right round the ring beside the closed wall, and an eight-car train that
  // laps the station every two minutes (it passes over the race road where the two meet)
  { const ZM = ZW + 41, HM = 14, BEAM = new Part(), PY = new Part();
    BEAM.cbox('hull', 0, HM - 1.6, -1.6, P / 120, HM, 1.6, 0.2, { col: tone(0.55), t: 6 }); BEAM.box('glow', 0, HM - 1.62, -1.2, P / 120, HM - 1.6, 1.2, { col: CY.map((v) => v * 0.4), skip: '+y' });
    PY.cbox('hull', -1.1, 0, -1.1, 1.1, HM - 1.6, 1.1, 0.2, { col: tone(0.6), t: 6 }); PY.cbox('hull', -1.8, HM - 3, -2.4, 1.8, HM - 1.6, 2.4, 0.2, { col: tone(0.55) });
    for (let k = 0; k < 120; k++) { const x = X0 + k * P / 120; emitAt(BEAM, x, Y0, ZM, 0); for (const f of [0, 0.5]) { const px = x + f * P / 120; if (dTrack(px, ZM) > railT(0) + 4 && !inBulk(px, 2)) emitAt(PY, px, Y0, ZM, 0); } }
    const TW = new Build(), car = new Part(), nose = new Part();
    car.cbox('hull', 0.4, 0.6, -1.6, 21.6, 4.0, 1.6, 0.5, { col: tone(0.88), t: 6, skip: '' }); car.box('glow', 1.5, 2.3, -1.62, 20.5, 3.1, 1.62, { col: [1.6, 1.5, 1.2], skip: '' });
    car.box('dark', 0.4, 0.0, -1.3, 21.6, 0.6, 1.3, { col: tone(0.25), skip: '' }); car.box('glow', 0.4, 0.05, -1.32, 21.6, 0.15, 1.32, { col: CY, skip: '' });
    nose.cbox('hull', 0.4, 0.6, -1.6, 8, 4.0, 1.6, 0.5, { col: tone(0.88), t: 6, skip: '' }); nose.cbox('hull', 8, 0.6, -1.5, 13, 2.8, 1.5, 0.9, { col: tone(0.85), skip: '' }); nose.box('dark', 7.5, 2.6, -1.62, 10.8, 3.6, 1.62, { col: tone(0.12), skip: '' }); nose.box('glow', 12.9, 1.2, -0.8, 13.05, 1.6, 0.8, { col: WH, skip: '' });
    for (let c = 0; c < 8; c++) TW.emit(c === 7 ? nose : car, frame(c * 22, HM, 0, 1, 0));
    const train = new THREE.Group(); train.name = 'ring:maglev'; TW.build(train, mats); root.add(train);
    train.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
    level.updaters.push((dt, t) => { train.position.set(X0 + ((t * 62) % P), Y0, ZM); });
  }
  // [ringv2] the terraces at the foot of the wall carry station modules (labs, control rooms, crew quarters: plated blocks
  // with lit window bands and roof plant), not the library's office buildings
  for (const list of [wallMods, wallMods2, wallMods3]) for (const [x, y, z, f, s] of list) {
    const big = list !== wallMods, w = big ? rr(14, 22) : rr(9, 15), d = big ? rr(6, 9) : rr(4.5, 7), h = big ? rr(8, 16) : rr(4, 9);
    emitAt(megaPart(w, d, h, R, { small: true, lite }), x, y - 0.05, z, f === Math.PI / 2 ? 0 : Math.PI, { tint: 0.88 + R() * 0.2 });
  }
  // the service roads: pipe bridges over them in the reactor and the works
  for (const l of [-150, 150]) for (let x = X0 + 30; x < X0 + P; x += 40) {
    const zn = zoneOf(x); if (dTrack(x, l) < 26 || inBulk(x, 10) || nearSpoke(x, l, 10)) continue;
    if ((zn === 'reactor' || zn === 'misc') && hash(x * 0.37 + l) < 0.28) emitAt(pipeBridgePart(5.5), x, Y0, l, Math.PI / 2);
  }
  // ---------------------------------------------------------------- [ring2] (void round) THE BREACH and the sky hairpin's open edge
  // The hole in the hull: its walls go down 14 m (the hull's thickness, ribs and the outer skin's lit seam at the bottom), a
  // coping with hazard paint and beacons round its lip; the catwalk is a 1.4 m deep slab under the road with a 1.6 m tread
  // margin each side (the ground the wheels have there, road.opts.edgeY), lit fascias, flush edge lights and girders out to
  // the rim below it; the bite out of its right half has torn, red-lit edges. Nothing here stands above the road's plane
  // inside the corridor (the hitbox audit's rays at 0.3-0.95 m see only open air).
  if (VD.bay) {
    const [bx0, bz0, bx1, bz1] = VD.bay, HD = 14, Pb = new Part();
    const wall = (ax, az, bx, bz, nx, nz) => {   // a strip of hull wall down from the floor's edge, facing (nx, nz) into the hole
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 4));
      add(gridGeo(n, 3, (u, v, i, j) => { const x = ax + (bx - ax) * u, z = az + (bz - az) * u, h = [0, 1.2, HD - 1, HD][j], k = [0.85, 0.5, 0.42, 0.3][j]; return [x, Y0 - 0.14 - h, z, nx, 0, nz, (u * L) / 8, h / 8, k, k, k * 1.05]; }), techM, 'ring:breachwall');
      for (let q = 0; q <= n; q++) { const x = ax + (bx - ax) * q / n, z = az + (bz - az) * q / n;   // ribs, the outer skin's seam light at the bottom
        if (q % 2 === 0) Pb.box('dark', x - 0.4 - Math.abs(nz) * 0, Y0 - 0.14 - HD, z - 0.4, x + 0.4, Y0 - 0.3, z + 0.4, { col: tone(0.35) });
        Pb.box('glow', x - 0.6 * Math.abs(nz) - 0.05, Y0 - 0.14 - HD + 0.4, z - 0.6 * Math.abs(nx) - 0.05, x + 0.6 * Math.abs(nz) + 0.05, Y0 - 0.14 - HD + 0.6, z + 0.6 * Math.abs(nx) + 0.05, { col: CY.map((c) => c * 0.6), skip: '' });
        if (q % 2 === 1) Pb.box('blink', x - 0.25, Y0 - 0.13, z - 0.25, x + 0.25, Y0 + 0.05, z + 0.25, { col: AM, skip: '-y' });   // flush beacons on the lip
      }
      // hazard paint along the lip on the floor (1.2 m), a dark coping edge
      const ux = (bx - ax) / L, uz = (bz - az) / L, ox = -nx * 1.2, oz = -nz * 1.2;
      for (let d = 0; d < L - 0.1; d += 6) { const d1 = Math.min(L, d + 6); Pb.decal('haz', [ax + ux * d, Y0 - 0.12, az + uz * d], [ax + ux * d1, Y0 - 0.12, az + uz * d1], [ax + ux * d1 + ox, Y0 - 0.12, az + uz * d1 + oz], [ax + ux * d + ox, Y0 - 0.12, az + uz * d + oz], 0, (d1 - d) / 6, [0, 1, 0]); }
    };
    wall(bx0, bz0, bx1, bz0, 0, 1); wall(bx1, bz1, bx0, bz1, 0, -1); wall(bx0, bz1, bx0, bz0, 1, 0); wall(bx1, bz0, bx1, bz1, -1, 0);
    W.emit(Pb, new THREE.Matrix4());
    // the catwalk: slab, tread margins, fascias, lights; girders out to the nearer rim every ~28 m
    const sA = VD.s0 - 8, sB = VD.s1 + 6, nS = Math.ceil((sB - sA) / 2), M2 = 1.6, TH = 1.4, gp = VD.gap, pt2 = {};
    const inGap = (s2, t) => gp && s2 > gp.s0 && s2 < gp.s1 && t > gp.t0 && t < gp.t1;
    const at = (k, t, up) => { const s2 = sA + k * 2, i = Math.round(s2 / ds); road.pt(i, t, up, pt2); return [pt2.x, pt2.y, pt2.z]; };
    const tC = (k) => { const i = Math.round((sA + k * 2) / ds); return road.rw[i] + M2; };
    { // top tread (the margins: the road mesh covers the middle), bottom, two fascias
      const cols = (k) => { const w = tC(k), r = road.rw[Math.round((sA + k * 2) / ds)]; return [-w, -r, r, w]; };
      const top = gridGeo(nS, 3, (u, v, i, j) => { const c = cols(i)[j], p = at(i, c, -0.03); return [p[0], p[1], p[2], 0, 1, 0, (sA + i * 2) / 2, c / 2, 0.55, 0.56, 0.6]; }, (i, j) => j === 1 || inGap(sA + (i + 0.5) * 2, (cols(i)[j] + cols(i)[j + 1]) / 2));
      add(top, deckM, 'ring:catwalk', { receive: true });
      const bot = gridGeo(nS, 1, (u, v, i, j) => { const w = tC(i), c = -w + 2 * w * v, p = at(i, c, -TH); return [p[0], p[1], p[2], 0, -1, 0, (sA + i * 2) / 4, c / 4, 0.35, 0.35, 0.38]; }, (i) => gp && sA + (i + 0.5) * 2 > gp.s0 && sA + (i + 0.5) * 2 < gp.s1);
      add(bot, darkM, 'ring:catwalkunder');
      for (const sd of [-1, 1]) {
        const fa = gridGeo(nS, 1, (u, v, i, j) => { const w = tC(i) * sd, p = at(i, w, -TH + v * (TH - 0.03)); const h = tr.heading(sA + i * 2); return [p[0], p[1], p[2], -Math.cos(h) * sd, 0, Math.sin(h) * sd, (sA + i * 2) / 4, v, 0.5, 0.5, 0.52]; }, (i) => sd > 0 && gp && sA + (i + 0.5) * 2 > gp.s0 && sA + (i + 0.5) * 2 < gp.s1);
        add(fa, techM, 'ring:catwalkfascia', { cast: true });
      }
    }
    const EL = new Part(), CW = new Part();
    for (let k = 0; k <= nS; k += 2) for (const sd of [-1, 1]) {   // flush edge lights on the tread (amber), a cyan strip down each fascia
      const s2 = sA + k * 2; if (inGap(s2, sd * (tC(k) - 0.3))) continue;
      const p = at(k, sd * (tC(k) - 0.25), -0.02), h = tr.heading(s2);
      EL.box(k % 4 ? 'glow' : 'blink', p[0] - 0.18, p[1], p[2] - 0.18, p[0] + 0.18, p[1] + 0.025, p[2] + 0.18, { col: k % 4 ? AM.map((c) => c * 0.7) : RD, skip: '-y' });
      const q = at(k, sd * (tC(k) + 0.03), -0.45); EL.box('glow', q[0] - 0.12, q[1] - 0.05, q[2] - 0.12, q[0] + 0.12, q[1] + 0.05, q[2] + 0.12, { col: CY, skip: '' });
      void h;
    }
    W.emit(EL, new THREE.Matrix4());
    for (let k = 4; k < nS - 4; k += 14) {   // girders under the catwalk, out to the nearer of the rim's two long sides
      const p = at(k, 0, -TH - 0.4); if (!VD.inBay(p[0], p[2], -4)) continue;
      const zE = p[2] - bz0 < bz1 - p[2] ? bz0 : bz1, y = p[1];
      CW.box('dark', p[0] - 0.5, y - 1.8, Math.min(p[2], zE), p[0] + 0.5, y, Math.max(p[2], zE), { col: tone(0.38), skip: '' });
      CW.box('glow', p[0] - 0.08, y - 1.85, Math.min(p[2], zE), p[0] + 0.08, y - 1.8, Math.max(p[2], zE), { col: CY.map((c) => c * 0.5), skip: '+y' });
      for (let z = Math.min(p[2], zE) + 4; z < Math.max(p[2], zE) - 2; z += 8) CW.tube('dark', [p[0], y - 1.8, z], [p[0], y, z + 4], 0.08, { m: 4 });
    }
    // the bite's torn edges: dark slab faces down its three sides, red light along its lip
    if (gp) { const G = new Part(), i0 = Math.round(gp.s0 / ds), i1 = Math.round(gp.s1 / ds);
      for (let i = i0; i <= i1; i++) { const a2 = {}; road.pt(i, gp.t0, -0.02, a2); G.box('dark', a2.x - 0.25, a2.y - TH, a2.z - 0.25, a2.x + 0.25, a2.y, a2.z + 0.25, { col: tone(0.25), skip: '' }); G.box('glow', a2.x - 0.12, a2.y + 0.005, a2.z - 0.12, a2.x + 0.12, a2.y + 0.03, a2.z + 0.12, { col: RD, skip: '-y' }); }
      for (const i of [i0, i1]) for (let t = gp.t0; t <= road.rw[i] + M2; t += 0.5) { const a2 = {}; road.pt(i, t, -0.02, a2); G.box('dark', a2.x - 0.25, a2.y - TH, a2.z - 0.25, a2.x + 0.25, a2.y, a2.z + 0.25, { col: tone(0.25), skip: '' }); G.box('glow', a2.x - 0.12, a2.y + 0.005, a2.z - 0.12, a2.x + 0.12, a2.y + 0.03, a2.z + 0.12, { col: RD, skip: '-y' }); }
      W.emit(G, new THREE.Matrix4()); }
    W.emit(CW, new THREE.Matrix4());
    level.ringBreach = { bay: VD.bay.map((v) => +v.toFixed(0)), catwalk: [+(VD.s0 - road.sLine).toFixed(0), +(VD.s1 - road.sLine).toFixed(0)], gap: gp ? [+(gp.s0 - road.sLine).toFixed(0), +(gp.s1 - road.sLine).toFixed(0)] : null, cells: level.ringVoidCells };
  }
  if (VD.sky) {   // the sky hairpin's open (left) edge: flush red / amber lights on its tread margin
    const SK = new Part(), p2 = {};
    for (let s2 = VD.sky[0]; s2 < VD.sky[1]; s2 += 3) { const i = Math.round(s2 / ds); road.pt(i, -(road.rw[i] + 0.8), 0.0, p2); SK.box(Math.round(s2 / 3) % 2 ? 'glow' : 'blink', p2.x - 0.18, p2.y - 0.02, p2.z - 0.18, p2.x + 0.18, p2.y + 0.01, p2.z + 0.18, { col: Math.round(s2 / 3) % 2 ? AM.map((c) => c * 0.7) : RD, skip: '-y' }); }
    W.emit(SK, new THREE.Matrix4());
  }
  // ---------------------------------------------------------------- [ring2] (r4) the space extras
  // The user: "I like the creativity, like the neon arrows on the walls. Add other creative things". Holo arrow markers on
  // the outside of every hard corner, maintenance drones on their rounds over the course, a shuttle coming down onto a pad in
  // the docks and lifting off again, wreckage tumbling slowly in the Breach (the data streams on the floor are in the deck's
  // shader above). All of it off the road's corridor (markers 4 m behind the barrier line, the rest in the air or below
  // the deck), the moving pieces instanced and moved on the GPU's terms (a handful of draws).
  {
    const partGeo = (Pt) => { const out = {}; for (const k in Pt.m) { const S = Pt.m[k]; if (!S.i.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(S.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(S.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(S.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(S.c, 3)); g.setIndex(S.i); g.computeBoundingSphere(); out[k] = g; } return out; };
    const stats2 = { markers: 0, drones: 0, debris: 0, ship: 0 };
    // ---- holo corner markers: red chevrons pointing the way round, on a pylon outside the corner, turned to the cars coming in
    const aR = holoUV(HOLO.arrows), aL = [aR[2], aR[1], aR[0], aR[3]];
    const marker = (left) => { const Pm = new Part(); Pm.cbox('dark', -0.3, 0, -0.3, 0.3, 6.2, 0.3, 0.05, { col: tone(0.3) }); Pm.cbox('dark', -0.9, 0, -0.9, 0.9, 0.5, 0.9, 0.08, { col: tone(0.25) });
      Pm.cbox('dark', -3.4, 6.0, -0.25, 3.4, 6.35, 0.25, 0.05, { col: tone(0.3) }); Pm.box('glow', -3.3, 6.35, -0.08, 3.3, 6.42, 0.08, { col: RD, skip: '-y' });
      Pm.quad('holo', [-3.2, 6.5, 0], [3.2, 6.5, 0], [3.2, 9.7, 0], [-3.2, 9.7, 0], { uv: left ? aL : aR, out: [0, 0, 1], col: [1.5, 1.15, 1.0] }); return Pm; };
    const MKR = { R: marker(false), L: marker(true) };
    for (const c of road.corners || []) {
      if (c.angle < 1.9) continue;
      const side = c.dir === 'R' ? -1 : 1, i = Math.round(c.i0 + (c.i1 - c.i0) * 0.3), s2 = i * ds; if (VD.inVoid(s2) || VD.skyOpen(side, s2)) continue;
      const off = railT(s2) + 4.5, p = tr.point(s2, side * off), h = tr.heading(s2), fx = Math.sin(h), fz = Math.cos(h);
      if (dTrack(p.x, p.z) < off - 0.6 || inBulk(p.x, 8) || nearSpoke(p.x, p.z, 3) || VD.inBay(p.x, p.z, 6) || Math.abs(tr.y(s2) - Y0) > 0.3) continue;
      const tx = -side * -Math.cos(h) * 0.6 - fx, tz = -side * Math.sin(h) * 0.6 - fz, tl = Math.hypot(tx, tz);   // back toward the cars coming in, a little toward the road
      faceTo(MKR[c.dir === 'R' ? 'R' : 'L'], p.x, Y0, p.z, tx / tl, tz / tl); emitAt(poolPart(6, [0.3, 0.05, 0.03]), p.x, Y0, p.z, 0); stats2.markers++;
    }
    // ---- maintenance drones: a body with four rotors, nav lights, a lit belly; each flies its own oval over the course
    { const D = new Part();
      D.cbox('dark', -0.7, -0.22, -0.55, 0.7, 0.22, 0.55, 0.1, { col: tone(0.55) }); D.cbox('hull', -0.45, 0.22, -0.35, 0.45, 0.4, 0.35, 0.08, { col: tone(0.9) });
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { D.tube('dark', [0, 0, 0], [sx * 1.1, 0.05, sz * 0.9], 0.07, { m: 5, col: tone(0.4) }); D.tube('dark', [sx * 1.1, 0.12, sz * 0.9], [sx * 1.1, 0.16, sz * 0.9], 0.55, { m: 12, cap: 3, col: tone(0.22) }); }
      D.box('blink', 0.66, -0.05, -0.62, 0.78, 0.05, -0.5, { col: RD, skip: '' }); D.box('blink', 0.66, -0.05, 0.5, 0.78, 0.05, 0.62, { col: [0.3, 3, 0.6], skip: '' });
      D.box('glow', -0.4, -0.24, -0.25, 0.4, -0.22, 0.25, { col: CY.map((v) => v * 0.9), skip: '+y' });
      const G = partGeo(D), N = lite ? 6 : 14, path = [];
      for (let k = 0; k < N; k++) { const s2 = road.sLine + (k + 0.5) / N * tr.lapLength + rr(-40, 40), p = tr.point(s2, rr(-30, 30)); path.push({ x: p.x, z: Math.max(ZW + 60, Math.min(ZO - 40, p.z)), y: Y0 + rr(11, 26), rx: rr(30, 90), rz: rr(15, 40), w: rr(0.08, 0.2) * (R() < 0.5 ? -1 : 1), ph: R() * TAU }); }
      const IMs = []; for (const k in G) { const im = new THREE.InstancedMesh(G[k], mats[k], N); im.frustumCulled = false; im.castShadow = false; im.name = 'ring:drone'; root.add(im); IMs.push(im); }
      const m4 = new THREE.Matrix4(), qd = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3(1.4, 1.4, 1.4), UPV = new THREE.Vector3(0, 1, 0);
      level.updaters.push((dt, t) => { for (let k = 0; k < N; k++) { const d = path[k], a = d.ph + t * d.w, c = Math.cos(a), sn = Math.sin(a); pv.set(d.x + d.rx * c, d.y + 1.2 * Math.sin(t * 1.3 + k), d.z + d.rz * sn); qd.setFromAxisAngle(UPV, Math.atan2(-d.rx * sn * d.w, d.rz * c * d.w) - Math.PI / 2); m4.compose(pv, qd, sv); for (const im of IMs) im.setMatrixAt(k, m4); } for (const im of IMs) im.instanceMatrix.needsUpdate = true; });
      stats2.drones = N; }
    // ---- a shuttle coming in to land on a pad in the docks, a while on the pad, then lifting off again (a 46 s cycle)
    if (padAt.length) { const [px, pz] = padAt[Math.floor(padAt.length / 2)], G = partGeo(shuttlePart(R)), grp = new THREE.Group(); grp.name = 'ring:arrival';
      for (const k in G) { const m = new THREE.Mesh(G[k], mats[k]); m.castShadow = false; m.frustumCulled = false; grp.add(m); }
      grp.scale.setScalar(1.25); root.add(grp);
      const ease = (u) => u * u * (3 - 2 * u);
      level.updaters.push((dt, t) => { const T = t % 46; let h; if (T < 16) h = 160 * (1 - ease(T / 16)); else if (T < 30) h = 0; else h = 160 * ease((T - 30) / 16) ** 1.6; grp.position.set(px + (T < 16 ? -60 * (1 - ease(T / 16)) : T > 30 ? 80 * ease((T - 30) / 16) : 0), Y0 + 0.2 + h, pz); grp.rotation.y = 0.4 + (T < 16 ? 0.6 * (1 - ease(T / 16)) : 0); grp.updateMatrixWorld(true); });
      stats2.ship = 1; }
    // ---- wreckage tumbling slowly in the Breach, below the catwalk: torn hull plates, ribbed panels, pipe stubs
    if (VD.bay) { const [bx0, bz0, bx1, bz1] = VD.bay, kinds = [];
      { const A1 = new Part(); A1.cbox('hull', -2.6, -0.12, -1.8, 2.6, 0.12, 1.8, 0.05, { col: tone(0.7) }); for (const x of [-1.6, 0, 1.6]) A1.cbox('dark', x - 0.15, -0.45, -1.8, x + 0.15, -0.12, 1.8, 0.04, { col: tone(0.35) }); kinds.push(A1); }
      { const A2 = new Part(); A2.tube('dark', [-3, 0, 0], [3, 0, 0], 0.5, { m: 10, cap: 3, col: [0.62, 0.5, 0.14] }); A2.tube('dark', [-1, 0, 0], [-0.6, 0, 0], 0.62, { m: 10, cap: 3, col: tone(0.35) }); kinds.push(A2); }
      { const A3 = new Part(); A3.cbox('hull', -1.2, -1.2, -0.8, 1.2, 1.2, 0.8, 0.12, { col: tone(0.62) }); A3.box('blink', -0.15, 1.2, -0.15, 0.15, 1.4, 0.15, { col: RD, skip: '' }); A3.cbox('dark', 1.2, -0.6, -0.5, 2.6, 0.6, 0.5, 0.08, { col: tone(0.3) }); kinds.push(A3); }
      const N = lite ? 6 : 14, all = [];
      for (const Pk of kinds) { const G = partGeo(Pk), list = []; for (let k = 0; k < N; k++) list.push({ x: rr(bx0 + 8, bx1 - 8), y: Y0 - rr(5, 50), z: rr(bz0 + 8, bz1 - 8), ax: new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), w: rr(0.05, 0.25), ph: R() * TAU, dr: rr(0.3, 1.2), s: rr(0.7, 1.6) });
        const IMs = []; for (const k in G) { const im = new THREE.InstancedMesh(G[k], mats[k], N); im.frustumCulled = false; im.castShadow = false; im.name = 'ring:debris'; root.add(im); IMs.push(im); } all.push([list, IMs]); stats2.debris += N; }
      const m4 = new THREE.Matrix4(), qd = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
      level.updaters.push((dt, t) => { for (const [list, IMs] of all) { list.forEach((d, k) => { qd.setFromAxisAngle(d.ax, d.ph + t * d.w); pv.set(d.x + Math.sin(t * 0.05 + d.ph) * 6 * d.dr, d.y + Math.sin(t * 0.07 + d.ph * 2) * 3, d.z + Math.cos(t * 0.04 + d.ph) * 5 * d.dr); sv.setScalar(d.s); m4.compose(pv, qd, sv); for (const im of IMs) im.setMatrixAt(k, m4); }); for (const im of IMs) im.instanceMatrix.needsUpdate = true; } });
    }
    level.ringExtras = stats2;
  }
  // [ringv3] rubber laid down on the road: two worn bands and streaks along the lap (alpha texture over a near-black
  // decal ribbon on the road surface), and painted walkway dashes along the closed wall and the glass
  {
    const [cv, g] = canvas(512, 128); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 128);
    for (const [v0, w0, a] of [[0.36, 0.16, 0.55], [0.64, 0.16, 0.55], [0.5, 0.62, 0.16]]) { const gr = g.createLinearGradient(0, (v0 - w0 / 2) * 128, 0, (v0 + w0 / 2) * 128); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, (v0 - w0 / 2) * 128, 512, w0 * 128); }
    for (let k = 0; k < 220; k++) { const y = 20 + R() * 88, x = R() * 512, L = 40 + R() * 260; g.fillStyle = `rgba(255,255,255,${0.05 + R() * 0.18})`; g.fillRect(x, y, L, 1 + R() * 2); g.fillRect(x - 512, y, L, 1 + R() * 2); }
    const rt = tex(cv, false); rt.anisotropy = 8;
    const rub = new THREE.MeshBasicMaterial({ color: 0x060606, alphaMap: rt, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); rub.name = 'ring:skidrubber';
    const pt = {};
    for (let i0 = iA; i0 < iA + NL; i0 += 300) {
      const n = Math.min(300, iA + NL - i0), pos = [], uv = [], idx = [];
      for (let k = 0; k <= n; k++) { const i = i0 + k, hw = road.rw[i] - 0.5; for (const sg of [-1, 1]) { road.pt(i, sg * hw, 0.012, pt); pos.push(pt.x, pt.y, pt.z); uv.push(i * ds / 14, sg > 0 ? 1 : 0); } if (k < n && !road.holeCols(i, road.rw[i] * 0.5)) { const a = k * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); gg.setIndex(idx); gg.computeVertexNormals(); gg.computeBoundingSphere();
      const m = add(gg, rub, 'ring:skidrubber', { receive: false }); m.renderOrder = 1;
    }
    const WK = new Part(); WK.box('plain', 0, -0.115, -0.14, 3, -0.11, 0.14, { col: [0.75, 0.58, 0.12], skip: '-y-x+x-z+z' });
    for (const z of [ZW + 47, ZO - 12]) for (let x = X0; x < X0 + P; x += 6) if (dTrack(x, z) > 9 && dTrack(x + 3, z) > 9 && !VD.inBay(x, z, 3) && !inBulk(x, 4) && !nearSpoke(x, z, 3)) emitAt(WK, x, Y0, z, 0);
  }
  W.build(root, mats);
  // [perf] the chunk meshes (floor, service roads, paint, hull / dark / glow strips per 150-300 m cell) merged per 600 m of
  // circumference and part: the same triangles in far fewer draws (instcull.js mergeStatic; ?nomerge to compare)
  if (!/[?&]nomerge\b/.test(location.search)) level.ringMerge = mergeStatic(root, { cellX: 600, skip: /^ring:tunnel/ });   // (the tunnel shells stay per piece: the hitbox objects audit judges a mesh by its bounds)
  // the planet, a gas giant hanging in the window; follows the camera, turns with the sky
  buildPlanet2(level);
  patchScene(sc);
  level.ringStats = { bulks: bulks.map((b) => [b.x.toFixed(0), (b.s - road.sLine).toFixed(0)]), spokes: spokes.map((S) => [S.x.toFixed(0), S.z.toFixed(0), S.r.toFixed(1), S.hair]), tech: level.ringTech, roadside: level.ringRoadside, draws: W.draws };
}

// [ring2] clean painted deck plates, one tile = 4 x 4 plates: soft tone steps between plates, recessed seams (normal map),
// a few inset hatches, faint wear along the seams and broad grime. Nothing smaller than a seam, so it holds up from 2 m to 2 km.
function plateMaps(R, base = [195, 198, 204]) {
  const S = 1024, [ca, a] = canvas(S, S), [ch, h] = canvas(S, S), [co, o] = canvas(S, S), q = S / 4;
  a.fillStyle = `rgb(${base})`; a.fillRect(0, 0, S, S); h.fillStyle = 'rgb(140,140,140)'; h.fillRect(0, 0, S, S); o.fillStyle = 'rgb(255,150,70)'; o.fillRect(0, 0, S, S);
  const rects = [];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { if (R() < 0.3 && i < 3 && !rects.some((r) => r[0] === (i + 1) * q && r[1] === j * q)) { rects.push([i * q, j * q, 2 * q, q]); i++; } else rects.push([i * q, j * q, q, q]); }
  for (const [x, y, w, hh] of rects) {
    const k = 0.96 + R() * 0.07, c = base.map((v) => Math.min(255, v * k | 0));
    a.fillStyle = `rgb(${c})`; a.fillRect(x, y, w, hh);
    o.fillStyle = `rgb(255,${130 + R() * 40 | 0},${60 + R() * 30 | 0})`; o.fillRect(x, y, w, hh);
    if (R() < 0.18) { const ix = x + 40 + R() * (w - 160), iy = y + 40 + R() * (hh - 140), iw = 60 + R() * 60, ih = 40 + R() * 40; a.fillStyle = `rgba(${c.map((v) => v * 0.9 | 0)},1)`; a.fillRect(ix, iy, iw, ih); a.strokeStyle = 'rgba(40,42,48,0.5)'; a.lineWidth = 2; a.strokeRect(ix, iy, iw, ih); h.strokeStyle = 'rgb(110,110,110)'; h.lineWidth = 2; h.strokeRect(ix, iy, iw, ih); }
    a.strokeStyle = 'rgba(38,40,46,0.62)'; a.lineWidth = 3; a.strokeRect(x + 1.5, y + 1.5, w - 3, hh - 3);
    a.strokeStyle = 'rgba(255,255,255,0.18)'; a.lineWidth = 1; a.strokeRect(x + 4, y + 4, w - 8, hh - 8);
    h.strokeStyle = 'rgb(60,60,60)'; h.lineWidth = 5; h.strokeRect(x, y, w, hh);
    for (const [bx, by] of [[x + 9, y + 9], [x + w - 9, y + 9], [x + 9, y + hh - 9], [x + w - 9, y + hh - 9]]) { a.fillStyle = 'rgba(70,72,78,0.6)'; a.beginPath(); a.arc(bx, by, 2.2, 0, 7); a.fill(); }
    for (let n = 0; n < 40; n++) { const e = Math.floor(R() * 4), t = R(), dd = 2 + R() * 8, px = e === 0 ? x + dd : e === 1 ? x + w - dd : x + t * w, py = e === 2 ? y + dd : e === 3 ? y + hh - dd : y + t * hh; a.fillStyle = `rgba(80,78,74,${0.15 + R() * 0.25})`; a.fillRect(px, py, 1 + R() * 3, 1 + R() * 2); }
  }
  a.globalCompositeOperation = 'multiply';
  for (let n = 0; n < 40; n++) { const x = R() * S, y = R() * S, r = 60 + R() * 200, d = 228 + R() * 24 | 0; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const g = a.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); g.addColorStop(0, `rgb(${d},${d},${d + 3})`); g.addColorStop(1, 'rgb(255,255,255)'); a.fillStyle = g; a.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); } }
  a.globalCompositeOperation = 'source-over';
  const map = tex(ca, true), nrm = tex(normalFromHeight(h, S, 3.2), false), orm = tex(co, false); for (const t of [map, nrm, orm]) t.anisotropy = 16;
  return { map, normalMap: nrm, orm };
}

// [ring2] the reactor's cooling tower: a 72 m hyperboloid shell (three tapered tubes), a lit rim, warning lights, a pipe in at the foot
function coolerPart(R) {
  const P = new Part(), c = tone(0.74 + R() * 0.1), H = 64 + R() * 16;
  P.tube('hull', [0, -0.5, 0], [0, H * 0.45, 0], 23, { r1: 15.5, m: 28, col: c, t: 8 }); P.tube('hull', [0, H * 0.45, 0], [0, H * 0.8, 0], 15.5, { r1: 16.5, m: 28, col: c, t: 8 }); P.tube('hull', [0, H * 0.8, 0], [0, H, 0], 16.5, { r1: 18, m: 28, col: c, t: 8 });
  P.tube('dark', [0, H, 0], [0, H + 1.2, 0], 18.3, { m: 28, col: tone(0.35), cap: 0 });
  for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 0.3; P.box('blink', Math.cos(a) * 18.3 - 0.4, H + 1.2, Math.sin(a) * 18.3 - 0.4, Math.cos(a) * 18.3 + 0.4, H + 2, Math.sin(a) * 18.3 + 0.4, { col: RD, skip: '' }); }
  for (let k = 0; k < 24; k++) { const a = k * TAU / 24; P.box('glow', Math.cos(a) * 23.2 - 0.5, 3.0, Math.sin(a) * 23.2 - 0.5, Math.cos(a) * 23.2 + 0.5, 3.4, Math.sin(a) * 23.2 + 0.5, { col: AM, skip: '' }); }
  P.tube('dark', [24, 3, 0], [40, 3, 0], 1.6, { m: 12, cap: 3, col: tone(0.5) });
  return P;
}

// [ring5] a pool of light on the floor under a lamp: one additive card (radial falloff texture, ring:pool)
function poolPart(r, col) { const P = new Part(); P.quad('pool', [-r, -0.09, -r], [r, -0.09, -r], [r, -0.09, r], [-r, -0.09, r], { uv: [0, 0, 1, 1], out: [0, 1, 0], col }); return P; }
function poolTex() {
  const S = 128, [c, g] = canvas(S, S), gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S); return tex(c, true, false);
}
// [ring2] the cradles a docked ship rests on: three hazard-striped saddles 10 m apart (the ship itself is a library model)
function cradlePart() {
  const P = new Part(), d = tone(0.4), Wd = 13;
  for (const x of [-40, 0, 40]) {
    P.cbox('dark', x - 2, 0, -Wd / 2 - 3, x + 2, 5.5, -Wd / 2 + 2, 0.2, { col: d }); P.cbox('dark', x - 2, 0, Wd / 2 - 2, x + 2, 5.5, Wd / 2 + 3, 0.2, { col: d });
    P.cbox('dark', x - 1.6, 4.6, -Wd / 2 - 3, x + 1.6, 5.5, Wd / 2 + 3, 0.2, { col: d });
    for (const sz of [-1, 1]) P.decal('haz', [x - 2.02, 0.4, sz * (Wd / 2 + 2.5) - 1.5], [x - 2.02, 0.4, sz * (Wd / 2 + 2.5) + 1.5], [x - 2.02, 2.4, sz * (Wd / 2 + 2.5) + 1.5], [x - 2.02, 2.4, sz * (Wd / 2 + 2.5) - 1.5], 0, 0.4, [-1, 0, 0]);
    P.box('glow', x - 0.3, 5.5, -Wd / 2 - 3, x + 0.3, 5.6, -Wd / 2 - 2.6, { col: AM, skip: '' }); P.box('glow', x - 0.3, 5.5, Wd / 2 + 2.6, x + 0.3, 5.6, Wd / 2 + 3, { col: AM, skip: '' });
  }
  return P;
}

// [ring2] a freighter in its cradle: a 64 m hull of plated boxes, a cockpit wedge, four engine bells with hot rings, fins,
// running lights, a hazard-striped cradle under it. +X is its nose.
function shipPart(R) {
  const P = new Part(), L = 64, Wd = 13, Hh = 11, y0 = 6, c = tone(0.78 + R() * 0.12), d = tone(0.42), T = 6, uo = R(), vo = R();
  P.cbox('hull', -L / 2, y0, -Wd / 2, L / 2 - 12, y0 + Hh, Wd / 2, 0.8, { col: c, t: T, uo, vo, skip: '' });                       // main hull
  P.cbox('hull', L / 2 - 12, y0 + 1.5, -Wd / 2 + 1.5, L / 2 - 2, y0 + Hh - 2.5, Wd / 2 - 1.5, 0.8, { col: c, t: T, uo, vo, skip: '' });   // forward section
  P.cbox('dark', L / 2 - 4, y0 + Hh - 5.2, -3.4, L / 2 + 0.6, y0 + Hh - 3.2, 3.4, 0.5, { col: tone(0.18), skip: '' });                  // cockpit glazing band
  P.box('glow', L / 2 - 3.8, y0 + Hh - 4.9, -3.2, L / 2 + 0.7, y0 + Hh - 4.6, 3.2, { col: CY.map((v) => v * 0.6), skip: '' });
  P.cbox('hull', -L / 2 + 6, y0 + Hh, -Wd / 2 + 2, 6, y0 + Hh + 4, Wd / 2 - 2, 0.5, { col: tone(0.66), t: T, skip: '' });               // dorsal spine
  for (let k = 0; k < 5; k++) { const x = -L / 2 + 10 + k * 9; P.cbox('dark', x, y0 - 0.4, -Wd / 2 - 0.4, x + 1.4, y0 + Hh + 0.4, Wd / 2 + 0.4, 0.2, { col: d, skip: '' }); }   // frame rings
  for (const sz of [-1, 1]) for (const sy of [0, 1]) {   // engines
    const z = sz * 3.4, y = y0 + 3 + sy * 5;
    P.tube('dark', [-L / 2 + 0.5, y, z], [-L / 2 - 5, y, z], 2.0, { r1: 2.6, m: 12, col: tone(0.3) });
    P.tube('glow', [-L / 2 - 4.9, y, z], [-L / 2 - 5.0, y, z], 2.3, { m: 12, col: [3.0, 1.6, 0.6], cap: 2 });
  }
  for (const sz of [-1, 1]) { P.cbox('hull', -L / 2 + 2, y0 + 2, sz * Wd / 2, -L / 2 + 16, y0 + 3, sz * (Wd / 2 + 9), 0.3, { col: c, skip: '' }); P.box('blink', -L / 2 + 2, y0 + 2.2, sz * (Wd / 2 + 9) - 0.3, -L / 2 + 3, y0 + 2.8, sz * (Wd / 2 + 9) + 0.3, { col: sz > 0 ? [0.3, 3, 0.6] : RD, skip: '' }); }
  for (let k = 0; k < 6; k++) { const x = -L / 2 + 8 + k * 8; P.decal(k % 2 ? 'win' : 'red', [x, y0 + Hh - 3, Wd / 2 + 0.06], [x + 5, y0 + Hh - 3, Wd / 2 + 0.06], [x + 5, y0 + Hh - 1.6, Wd / 2 + 0.06], [x, y0 + Hh - 1.6, Wd / 2 + 0.06], R(), R() + 0.4, [0, 0, 1]); }
  for (const x of [-20, 0, 18]) {   // cradle
    P.cbox('dark', x - 1.5, 0, -Wd / 2 - 3, x + 1.5, y0, -Wd / 2 - 1, 0.2, { col: d }); P.cbox('dark', x - 1.5, 0, Wd / 2 + 1, x + 1.5, y0, Wd / 2 + 3, 0.2, { col: d });
    P.cbox('dark', x - 1.2, y0 - 1.2, -Wd / 2 - 3, x + 1.2, y0, Wd / 2 + 3, 0.2, { col: d });
    for (const sz of [-1, 1]) P.decal('haz', [x - 1.52, 0.4, sz * (Wd / 2 + 2)], [x - 1.52, 0.4, sz * (Wd / 2 + 2)], [x - 1.52, 2.0, sz * (Wd / 2 + 2)], [x - 1.52, 2.0, sz * (Wd / 2 + 2)], 0, 0.3, [-1, 0, 0]);
  }
  return P;
}

function buildPlanet2(level) {
  // [ring2] (r4) the user: "way too close and unrealistic". Jupiter (equatorial radius 71,492 km) seen from a station in
  // Ganymede's orbit (1.07 million km): 7.65 deg across (it was 26 deg, closer than Io). Radius on the impostor: 3.83 deg.
  const DIST = 5200, rad = DIST * Math.tan(3.83 * Math.PI / 180), dir = SKY_PLANET;
  const fw = dir.clone().negate(), rt = new THREE.Vector3(0, 1, 0).cross(fw).normalize(), up = fw.clone().cross(rt), pos = [], uv = [];
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = dir.clone().multiplyScalar(DIST).addScaledVector(rt, u * rad * 1.2).addScaledVector(up, v * rad * 1.2); pos.push(p.x, p.y, p.z); uv.push(u * 1.2, v * 1.2); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const mat = new THREE.ShaderMaterial({
    uniforms: planetUniforms(rt.clone().multiplyScalar(0.85).addScaledVector(fw, 0.4).addScaledVector(up, 0.2).normalize(), rt, up, fw), vertexShader: PLANET_VS, fragmentShader: PLANET_FS,
    transparent: true, depthWrite: false, depthTest: true, fog: false, toneMapped: true,
  });
  mat.userData.noBend = true;
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'RingPlanet'; mesh.frustumCulled = false; mesh.renderOrder = -50; mesh.userData.noBend = true;
  level.root.add(mesh);
  level.updaters.push((dt, t, cam) => { if (!cam) return; mesh.position.copy(cam.position); mesh.rotation.copy(level.sky.mesh.rotation); mat.uniforms.uTime.value = t; });
}

// ================================================================================================ [ringv2] the station's tech kit
// The user: "I want it more space like it was before, with like all the weird techie futuristic type stuff." The park lawns,
// trees, city towers, container terminal and warships are gone; the floor is dressed with these instead (all procedural,
// merged per cell like the rest of the kit): holographic signs, server stacks, a reactor, antenna masts and dishes, landing
// pads with shuttles, service towers, conduit racks, airlocks and the old trench walls / gantries / pipe bridges.

// holographic sign atlas: 4 x 2 cells of 256 px, cyan / amber line art on black (drawn additive, so black is clear)
const HOLO = { core: 0, sector: 1, reactor: 2, dock: 3, arrows: 4, ring: 5, cool: 6, warn: 7 };
const holoUV = (k) => { const c = k % 4, r = k >> 2; return [c / 4 + 0.004, 1 - (r + 1) / 2 + 0.006, (c + 1) / 4 - 0.004, 1 - r / 2 - 0.006]; };
function holoTex() {
  const S = 256, [cv, g] = canvas(S * 4, S * 2);
  g.fillStyle = '#000'; g.fillRect(0, 0, S * 4, S * 2); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'miter';
  const cell = (k, col, fn) => { const x = (k % 4) * S, y = (k >> 2) * S; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, S, S); g.clip(); g.strokeStyle = col; g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 14; fn(); g.restore(); };
  const frameIt = () => { g.lineWidth = 4; g.strokeRect(10, 10, S - 20, S - 20); g.lineWidth = 2; for (const [a, b] of [[10, 10], [S - 10, 10], [10, S - 10], [S - 10, S - 10]]) { g.beginPath(); g.arc(a, b, 7, 0, 7); g.stroke(); } };
  const txt = (t, y, f) => { g.font = `700 ${f}px "Arial Narrow", Arial, sans-serif`; g.fillText(t, S / 2, y, S - 40); };
  const bars = (y, n) => { for (let i = 0; i < n; i++) g.fillRect(30 + i * ((S - 60) / n), y, (S - 60) / n - 4, 6 + ((i * 37) % 11)); };
  const C = '#5fe3ff', A = '#ffb43a', Rr = '#ff5a3c';
  cell(HOLO.core, C, () => { frameIt(); txt('DATA CORE', 70, 40); txt('NODE 04', 118, 30); bars(160, 12); txt('SYNC 99.7%', 214, 22); });
  cell(HOLO.sector, C, () => { frameIt(); txt('SECTOR', 76, 44); g.font = '900 96px Impact, "Arial Narrow", sans-serif'; g.fillText('07', S / 2, 162); });
  cell(HOLO.reactor, A, () => { frameIt(); g.lineWidth = 6; g.beginPath(); g.arc(S / 2, 104, 50, 0, 7); g.stroke(); for (let k = 0; k < 3; k++) { const a = k * 2.094 - 1.57; g.beginPath(); g.moveTo(S / 2, 104); g.arc(S / 2, 104, 44, a - 0.5, a + 0.5); g.closePath(); g.fill(); } g.beginPath(); g.arc(S / 2, 104, 10, 0, 7); g.fill(); txt('REACTOR', 192, 38); txt('CORE TEMP NOMINAL', 226, 18); });
  cell(HOLO.dock, C, () => { frameIt(); txt('DOCK', 70, 40); g.font = '900 92px Impact, "Arial Narrow", sans-serif'; g.fillText('C-7', S / 2, 150); txt('BERTHS 1-12 >>', 222, 22); });
  cell(HOLO.arrows, Rr, () => { g.lineWidth = 22; for (let k = 0; k < 3; k++) { const x = 64 + k * 64; g.beginPath(); g.moveTo(x - 24, 70); g.lineTo(x + 24, 128); g.lineTo(x - 24, 186); g.stroke(); } });
  cell(HOLO.ring, C, () => { g.lineWidth = 3; for (const r of [96, 78, 60]) { g.beginPath(); g.arc(S / 2, S / 2, r, 0.2, 5.6); g.stroke(); } for (let k = 0; k < 24; k++) { const a = k * 0.2618; g.fillRect(S / 2 + Math.cos(a) * 106 - 2, S / 2 + Math.sin(a) * 106 - 2, 4, 4); } txt('RING', 116, 30); txt('STATION', 148, 22); });
  cell(HOLO.cool, C, () => { frameIt(); txt('COOLANT', 64, 36); for (let i = 0; i < 5; i++) { g.lineWidth = 3; g.strokeRect(34 + i * 40, 96, 28, 110); g.fillRect(38 + i * 40, 206 - 20 - ((i * 53) % 80), 20, 16 + ((i * 53) % 80)); } });
  cell(HOLO.warn, A, () => { frameIt(); g.lineWidth = 8; g.beginPath(); g.moveTo(S / 2, 34); g.lineTo(S / 2 + 72, 160); g.lineTo(S / 2 - 72, 160); g.closePath(); g.stroke(); g.font = '900 70px Impact, sans-serif'; g.fillText('!', S / 2, 116); txt('HIGH VOLTAGE', 200, 26); txt('AUTHORIZED CREW', 230, 18); });
  for (let y = 0; y < S * 2; y += 3) { g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(0, y, S * 4, 1); }   // scan lines
  const t = tex(cv, true, false); t.anisotropy = 8; return t;
}
// a holo panel standing on an emitter pylon (+Z faces the viewer), h: panel bottom, s: panel size
function holoPart(kind, h = 5, s = 4.5, col = [1, 1, 1]) {
  const P = new Part(), uv = holoUV(kind);
  P.cbox('dark', -0.35, 0, -0.35, 0.35, h - 0.4, 0.35, 0.06, { col: tone(0.32) }); P.cbox('dark', -0.9, 0, -0.9, 0.9, 0.5, 0.9, 0.1, { col: tone(0.25) });
  P.cbox('dark', -s / 2 - 0.2, h - 0.6, -0.3, s / 2 + 0.2, h - 0.2, 0.3, 0.06, { col: tone(0.3) });
  P.box('glow', -s / 2, h - 0.25, -0.12, s / 2, h - 0.2, 0.12, { col: CY, skip: '-y' });
  P.box('glow', -0.08, 0.6, 0.35, 0.08, h - 0.7, 0.38, { col: CY.map((v) => v * 0.6), skip: '' });
  P.quad('holo', [-s / 2, h, 0], [s / 2, h, 0], [s / 2, h + s, 0], [-s / 2, h + s, 0], { uv, out: [0, 0, 1], col });
  return P;
}
// a row of server stacks: L m long, racks of 1.2 m, LED columns in the doors, a cable tray along the top, a lit plinth
function serverPart(R, L = 14, H = 5.2) {
  const P = new Part(), D = 1.6, n = Math.round(L / 1.2), w = L / n;
  P.cbox('dark', -L / 2 - 0.3, 0, -D / 2 - 0.3, L / 2 + 0.3, 0.35, D / 2 + 0.3, 0.06, { col: tone(0.2) });
  P.box('glow', -L / 2 - 0.3, 0.3, D / 2 + 0.3, L / 2 + 0.3, 0.36, D / 2 + 0.32, { col: CY.map((v) => v * 0.7), skip: '' });
  P.box('glow', -L / 2 - 0.3, 0.3, -D / 2 - 0.32, L / 2 + 0.3, 0.36, -D / 2 - 0.3, { col: CY.map((v) => v * 0.7), skip: '' });
  for (let k = 0; k < n; k++) {
    const x0 = -L / 2 + k * w + 0.04, x1 = x0 + w - 0.08, t = 0.14 + 0.06 * R();
    P.box('dark', x0, 0.35, -D / 2, x1, H, D / 2, { col: tone(t), skip: '-y', t: 2 });
    for (const sz of [-1, 1]) {   // two LED columns per door, a status light, a vent band
      const z = sz * (D / 2 + 0.012), hot = R() < 0.12, c = hot ? AM : R() < 0.7 ? CY : [0.4, 2.2, 0.9];
      const card = (k, xa, ya, xb, yb, col) => P.quad(k, [xa, ya, z], [xb, ya, z], [xb, yb, z], [xa, yb, z], { col, out: [0, 0, sz] });
      for (const xx of [x0 + 0.2, x0 + 0.42]) { const y0 = 0.9 + R() * 0.8, y1 = y0 + 1.2 + R() * (H - y0 - 1.9); card(R() < 0.25 ? 'blink' : 'glow', xx, y0, xx + 0.07, y1, c.map((v) => v * 0.8)); }
      card('glow', x1 - 0.3, 0.6, x1 - 0.16, 0.7, R() < 0.2 ? RD : [0.4, 2.2, 0.9]);
    }
  }
  P.cbox('dark', -L / 2, H, -0.5, L / 2, H + 0.25, 0.5, 0.04, { col: tone(0.35) });                        // cable tray
  for (let k = 0; k < 5; k++) P.tube('dark', [-L / 2, H + 0.42, -0.36 + k * 0.18], [L / 2, H + 0.42, -0.36 + k * 0.18], 0.07, { m: 5, col: k === 2 ? [0.55, 0.12, 0.08] : tone(0.12) });
  for (const sx of [-1, 1]) P.cbox('hull', sx * L / 2 - 0.25, 0, -D / 2 - 0.25, sx * L / 2 + 0.25, H + 0.7, D / 2 + 0.25, 0.06, { col: tone(0.62) });
  return P;
}
// the reactor: a containment vessel with lit core bands, a dome, buttresses, four coolant lines out to the floor
function reactorPart() {
  const P = new Part(), r = 24, H = 46, c = tone(0.7);
  P.cbox('dark', -r - 10, 0, -r - 10, r + 10, 2.4, r + 10, 0.4, { col: tone(0.24) });
  for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + TAU / 8; P.box('glow', Math.cos(a) * (r + 9.6) - 1.4, 2.35, Math.sin(a) * (r + 9.6) - 1.4, Math.cos(a) * (r + 9.6) + 1.4, 2.5, Math.sin(a) * (r + 9.6) + 1.4, { col: AM, skip: '-y' }); }
  P.tube('hull', [0, 2, 0], [0, H, 0], r, { m: 36, col: c, t: 8 });
  P.tube('hull', [0, H, 0], [0, H + 7, 0], r, { r1: r * 0.72, m: 36, col: tone(0.64), t: 8 }); P.tube('hull', [0, H + 7, 0], [0, H + 11, 0], r * 0.72, { r1: r * 0.3, m: 36, col: tone(0.6), t: 8, cap: 1 });
  for (const [y, hh] of [[9, 3.2], [22, 2.2], [33, 3.2]]) {   // the core seen through slotted windows: emissive bands with dark mullions
    P.tube('pulse', [0, y, 0], [0, y + hh, 0], r + 0.08, { m: 36, col: [0.6, 2.6, 3.4] });
    for (let k = 0; k < 18; k++) { const a = k * TAU / 18; P.box('dark', Math.cos(a) * (r + 0.1) - 0.5, y - 0.2, Math.sin(a) * (r + 0.1) - 0.5, Math.cos(a) * (r + 0.1) + 0.5, y + hh + 0.2, Math.sin(a) * (r + 0.1) + 0.5, { col: tone(0.3) }); }
    P.tube('dark', [0, y - 0.6, 0], [0, y - 0.2, 0], r + 0.6, { m: 36, col: tone(0.35) }); P.tube('dark', [0, y + hh + 0.2, 0], [0, y + hh + 0.6, 0], r + 0.6, { m: 36, col: tone(0.35) });
  }
  for (let k = 0; k < 12; k++) { const a = k * TAU / 12, cx = Math.cos(a), sx = Math.sin(a), e = 0.6;   // buttresses (two faces each)
    for (const sg of [-1, 1]) { const ox = -sx * e * sg, oz = cx * e * sg;
      P.quad('dark', [cx * r + ox, 2, sx * r + oz], [cx * (r + 7) + ox, 2, sx * (r + 7) + oz], [cx * (r + 0.5) + ox, 30, sx * (r + 0.5) + oz], [cx * r + ox, 30, sx * r + oz], { col: tone(0.42), out: [-sx * sg, 0, cx * sg] }); }
    P.quad('dark', [cx * (r + 7) - sx * e, 2, sx * (r + 7) + cx * e], [cx * (r + 7) + sx * e, 2, sx * (r + 7) - cx * e], [cx * (r + 0.5) + sx * e, 30, sx * (r + 0.5) - cx * e], [cx * (r + 0.5) - sx * e, 30, sx * (r + 0.5) + cx * e], { col: tone(0.5), out: [cx, 0.25, sx] }); }
  for (let k = 0; k < 4; k++) { const a = k * TAU / 4, cx = Math.cos(a), sx = Math.sin(a), y = 6;   // coolant lines
    P.tube('dark', [cx * (r - 1), y, sx * (r - 1)], [cx * (r + 22), y, sx * (r + 22)], 1.8, { m: 14, col: [0.62, 0.5, 0.14] });
    for (let d = r + 3; d < r + 22; d += 5) { P.tube('dark', [cx * d, y, sx * d], [cx * (d + 0.5), y, sx * (d + 0.5)], 2.05, { m: 14, cap: 3, col: tone(0.35) }); P.cbox('dark', cx * d - 1, 0, sx * d - 1, cx * d + 1, y - 1.6, sx * d + 1, 0.1, { col: tone(0.3) }); }
    P.box('glow', cx * (r + 12) - 0.3, y + 1.8, sx * (r + 12) - 0.3, cx * (r + 12) + 0.3, y + 1.9, sx * (r + 12) + 0.3, { col: CY, skip: '' }); }
  P.tube('dark', [0, H + 11, 0], [0, H + 34, 0], 0.6, { r1: 0.15, m: 6 }); P.box('blink', -0.5, H + 34, -0.5, 0.5, H + 35, 0.5, { col: RD, skip: '' });
  for (let k = 0; k < 8; k++) { const a = k * TAU / 8; P.box('blink', Math.cos(a) * (r * 0.72) - 0.4, H + 7, Math.sin(a) * (r * 0.72) - 0.4, Math.cos(a) * (r * 0.72) + 0.4, H + 7.8, Math.sin(a) * (r * 0.72) + 0.4, { col: RD, skip: '' }); }
  return P;
}
// a lattice antenna mast with dishes and cross arms
function antennaPart(R) {
  const P = new Part(), h = 34 + R() * 26, b = 2.2, dk = tone(0.5);
  P.cbox('dark', -3, 0, -3, 3, 1.2, 3, 0.15, { col: tone(0.3) });
  const L = [[-b, -b], [b, -b], [b, b], [-b, b]], top = 0.35;
  for (const [x, z] of L) P.tube('dark', [x, 1.2, z], [x * top, h, z * top], 0.16, { m: 5, col: dk });
  for (let y = 4; y < h - 5; y += 5) { const k0 = 1 - (1 - top) * (y - 1.2) / (h - 1.2), k1 = 1 - (1 - top) * (y + 5 - 1.2) / (h - 1.2);
    for (let i = 0; i < 4; i++) { const a = L[i], c = L[(i + 1) % 4]; P.tube('dark', [a[0] * k0, y, a[1] * k0], [c[0] * k1, y + 5, c[1] * k1], 0.06, { m: 4, flat: 1, col: dk }); P.tube('dark', [a[0] * k0, y, a[1] * k0], [c[0] * k0, y, c[1] * k0], 0.06, { m: 4, flat: 1, col: dk }); } }
  for (let k = 0, n = 2 + (R() * 3 | 0); k < n; k++) {   // dishes facing out at different heights
    const y = h * (0.45 + 0.45 * R()), a = R() * TAU, ca = Math.cos(a), sa = Math.sin(a), rd = 1.4 + R() * 2.2, d0 = b * 0.7 + 0.6;
    P.tube('hull', [ca * d0, y, sa * d0], [ca * (d0 + rd * 0.55), y + rd * 0.2, sa * (d0 + rd * 0.55)], 0.25, { r1: rd, m: 16, col: tone(0.86) });
    P.tube('dark', [ca * (d0 + rd * 0.3), y + rd * 0.1, sa * (d0 + rd * 0.3)], [ca * (d0 + rd * 1.1), y + rd * 0.35, sa * (d0 + rd * 1.1)], 0.05, { m: 4 });
  }
  for (const y of [h * 0.6, h - 1]) P.cbox('dark', -b * 0.9, y, -0.12, b * 0.9, y + 0.25, 0.12, 0.04, { col: dk });
  P.tube('dark', [0, h, 0], [0, h + 9, 0], 0.12, { m: 5 }); P.box('blink', -0.25, h + 9, -0.25, 0.25, h + 9.5, 0.25, { col: RD, skip: '' });
  P.box('blink', -0.2, h * 0.6, b * 0.6, 0.2, h * 0.6 + 0.4, b * 0.6 + 0.3, { col: RD, skip: '' });
  return P;
}
// a big dish on a turret, tipped toward +Z (out through the glass)
function dishPart(R) {
  const P = new Part(), rd = 9 + R() * 5, h = 9 + R() * 4, tilt = 0.7 + R() * 0.3;
  P.cbox('hull', -4, 0, -4, 4, 2, 4, 0.3, { col: tone(0.6) }); P.tube('hull', [0, 2, 0], [0, h, 0], 2.4, { r1: 1.8, m: 16, col: tone(0.7), cap: 1 });
  const ax = [0, Math.cos(tilt), Math.sin(tilt)], c = [0, h + 1.5, 0], e = (k) => [c[0] + ax[0] * k, c[1] + ax[1] * k, c[2] + ax[2] * k];
  P.tube('hull', e(-0.5), e(rd * 0.32), 1.2, { r1: rd, m: 28, col: tone(0.88), cap: 2 });
  P.tube('dark', e(rd * 0.32), e(rd * 0.36), rd + 0.25, { m: 28, col: tone(0.4) });
  const q = e(rd * 0.32), u = [1, 0, 0], v = [0, -ax[2], ax[1]];
  for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + 0.5, cu = Math.cos(a) * rd * 0.9, cv = Math.sin(a) * rd * 0.9; P.tube('dark', [q[0] + u[0] * cu + v[0] * cv, q[1] + u[1] * cu + v[1] * cv, q[2] + u[2] * cu + v[2] * cv], e(rd * 0.95), 0.12, { m: 4 }); }
  const f = e(rd * 0.95); P.tube('dark', e(rd * 0.9), e(rd * 1.05), 0.7, { m: 8, cap: 3, col: tone(0.3) }); P.box('blink', f[0] - 0.25, f[1] + 0.6, f[2] - 0.25, f[0] + 0.25, f[1] + 1.1, f[2] + 0.25, { col: RD, skip: '' });
  P.box('glow', -4.05, 1.2, -2, -4.0, 1.4, 2, { col: CY, skip: '' }); P.box('glow', 4.0, 1.2, -2, 4.05, 1.4, 2, { col: CY, skip: '' });
  return P;
}
// a shuttle on its landing legs: +X is its nose (28 m long)
function shuttlePart(R) {
  const P = new Part(), c = tone(0.82 + R() * 0.1), y0 = 3.2, L = 28;
  P.cbox('hull', -L / 2, y0, -2.6, L / 2 - 6, y0 + 4.6, 2.6, 0.9, { col: c, t: 6, skip: '' });
  P.cbox('hull', L / 2 - 6, y0 + 0.6, -2.1, L / 2 - 1, y0 + 3.6, 2.1, 1.0, { col: c, t: 6, skip: '' });
  P.cbox('dark', L / 2 - 4.5, y0 + 2.6, -1.7, L / 2 - 1.6, y0 + 3.4, 1.7, 0.3, { col: tone(0.1), skip: '' });
  P.box('glow', L / 2 - 4.4, y0 + 2.62, -1.72, L / 2 - 1.7, y0 + 2.7, 1.72, { col: CY.map((v) => v * 0.6), skip: '' });
  for (const sz of [-1, 1]) {   // swept wings with lit tips, a fin, twin engines
    P.quad('hull', [-L / 2 + 2, y0 + 1.4, sz * 2.6], [2, y0 + 1.4, sz * 2.6], [-6, y0 + 1.4, sz * 11], [-L / 2 + 1, y0 + 1.4, sz * 11], { col: tone(0.78), out: [0, 1, 0] });
    P.quad('dark', [-L / 2 + 2, y0 + 1.1, sz * 2.6], [2, y0 + 1.1, sz * 2.6], [-6, y0 + 1.1, sz * 11], [-L / 2 + 1, y0 + 1.1, sz * 11], { col: tone(0.3), out: [0, -1, 0] });
    P.box('blink', -L / 2 + 1, y0 + 1.0, sz * 11 - 0.3, -L / 2 + 2.6, y0 + 1.5, sz * 11 + 0.3, { col: sz > 0 ? [0.3, 3, 0.6] : RD, skip: '' });
    P.quad('hull', [-L / 2 + 1, y0 + 4.6, sz * 1.2], [-L / 2 + 6, y0 + 4.6, sz * 1.2], [-L / 2 + 2, y0 + 9, sz * 2.6], [-L / 2, y0 + 9, sz * 2.6], { col: tone(0.75), out: [0, 0, sz] });
    const z = sz * 1.5; P.tube('dark', [-L / 2 + 0.4, y0 + 2.2, z], [-L / 2 - 2.4, y0 + 2.2, z], 1.1, { r1: 1.35, m: 12, col: tone(0.3) });
    P.tube('glow', [-L / 2 - 2.3, y0 + 2.2, z], [-L / 2 - 2.4, y0 + 2.2, z], 1.2, { m: 12, col: [0.8, 2.0, 3.2], cap: 2 });
  }
  for (const [x, z] of [[-8, -2.2], [-8, 2.2], [8, 0]]) { P.tube('dark', [x, y0 + 0.2, z], [x, 0.4, z * 1.3], 0.22, { m: 6 }); P.cbox('dark', x - 0.7, 0, z * 1.3 - 0.7, x + 0.7, 0.4, z * 1.3 + 0.7, 0.08, { col: tone(0.3) }); }
  for (let k = 0; k < 5; k++) P.decal(k % 2 ? 'win' : 'red', [-10 + k * 4, y0 + 3, 2.62], [-7 + k * 4, y0 + 3, 2.62], [-7 + k * 4, y0 + 3.9, 2.62], [-10 + k * 4, y0 + 3.9, 2.62], R(), R() + 0.3, [0, 0, 1]);
  return P;
}
// a landing pad: octagonal deck with a lit rim, beacon posts, a painted circle and the pad's number
function padPart(num, r = 19) {
  const P = new Part(), n = 8, UP = [0, 1, 0];
  for (let k = 0; k < n; k++) { const a0 = (k + 0.5) * TAU / n, a1 = (k + 1.5) * TAU / n;
    P.tri('padm', [0, 0.3, 0], [Math.cos(a0) * r, 0.3, Math.sin(a0) * r], [Math.cos(a1) * r, 0.3, Math.sin(a1) * r], { col: tone(1), t: 2 * r * 0.9239 / 0.96, uo: 0.5, vo: 0.5 }, UP, UP, UP);
    P.quad('dark', [Math.cos(a0) * r, -0.1, Math.sin(a0) * r], [Math.cos(a1) * r, -0.1, Math.sin(a1) * r], [Math.cos(a1) * r, 0.3, Math.sin(a1) * r], [Math.cos(a0) * r, 0.3, Math.sin(a0) * r], { col: tone(0.4), out: [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)] });
    P.box('glow', Math.cos(a0) * (r - 0.4) - 0.25, 0.3, Math.sin(a0) * (r - 0.4) - 0.25, Math.cos(a0) * (r - 0.4) + 0.25, 1.0, Math.sin(a0) * (r - 0.4) + 0.25, { col: AM, skip: '-y' });
    P.box('blink', Math.cos(a0) * (r - 0.4) - 0.18, 1.0, Math.sin(a0) * (r - 0.4) - 0.18, Math.cos(a0) * (r - 0.4) + 0.18, 1.3, Math.sin(a0) * (r - 0.4) + 0.18, { col: RD, skip: '-y' }); }
  for (let k = 0; k < 48; k += 2) { const a = k * TAU / 48; P.box('glow', Math.cos(a) * 12 - 0.35, 0.3, Math.sin(a) * 12 - 0.35, Math.cos(a) * 12 + 0.35, 0.34, Math.sin(a) * 12 + 0.35, { col: CY, skip: '-y' }); }
  for (let k = 0; k < 64; k++) { const a0 = k * TAU / 64, a1 = (k + 1) * TAU / 64, q = r - 2.4; P.quad('plain', [Math.cos(a0) * q, 0.33, Math.sin(a0) * q], [Math.cos(a1) * q, 0.33, Math.sin(a1) * q], [Math.cos(a1) * (q + 0.5), 0.33, Math.sin(a1) * (q + 0.5)], [Math.cos(a0) * (q + 0.5), 0.33, Math.sin(a0) * (q + 0.5)], { col: [0.8, 0.62, 0.14], out: UP }); }
  const d0 = Math.floor(num / 10) % 10, d1 = num % 10;
  for (const [dg, k] of [[d0, 0], [d1, 1]]) { const u0 = (dg % 16) / 16 + 0.004, u1 = (dg % 16 + 1) / 16 - 0.004, z0 = -3.2 + k * 3.2; P.decal('dig', [-r + 8.5, 0.35, z0 + 3], [-r + 8.5, 0.35, z0], [-r + 3.5, 0.35, z0], [-r + 3.5, 0.35, z0 + 3], u0, u1, UP); }
  return P;
}
// a service tower beside a berth: a lit lift shaft, a boom over the ship (+Z), an umbilical
function serviceTowerPart(reach = 12, h = 26) {
  const P = new Part();
  P.cbox('hull', -2.4, 0, -2.4, 2.4, h, 2.4, 0.3, { col: tone(0.6), t: 6 }); P.box('glow', -0.3, 3, 2.42, 0.3, h - 3, 2.5, { col: CY.map((v) => v * 0.7), skip: '' });
  for (let y = 6; y < h; y += 6) P.cbox('dark', -2.7, y, -2.7, 2.7, y + 0.5, 2.7, 0.08, { col: tone(0.35) });
  P.cbox('dark', -1.1, h - 4, 0, 1.1, h - 2.6, reach + 2.4, 0.15, { col: tone(0.42) });
  for (let z = 3; z < reach + 1; z += 1.6) P.tube('dark', [0, h - 4, z], [0, h - 5.6, z + 1.6], 0.06, { m: 4 });
  P.tube('dark', [0, h - 4, reach], [0, h - 11, reach + 0.4], 0.35, { m: 8, col: [0.7, 0.55, 0.12] });
  P.box('glow', -0.9, h - 4.12, 2.4, 0.9, h - 4.02, reach + 2.2, { col: AM.map((v) => v * 0.6), skip: '+y' });
  P.box('blink', -0.3, h, -0.3, 0.3, h + 0.5, 0.3, { col: RD, skip: '' });
  P.decal('haz', [-2.42, 0.5, -2.4], [-2.42, 0.5, 2.4], [-2.42, 1.6, 2.4], [-2.42, 1.6, -2.4], 0, 0.6, [-1, 0, 0]);
  return P;
}
// an airlock in a wall face (+Z out of the wall): a recessed door in a hazard frame, lit jambs, a sign over it
function airlockPart(W = 14, H = 10) {
  const P = new Part();
  P.box('dark', -W / 2, 0, -0.6, W / 2, H, -0.5, { col: tone(0.18), skip: '' });
  P.quad('dark', [-W / 2 + 0.5, 0, -0.45], [0, 0, -0.45], [0, H - 0.5, -0.45], [-W / 2 + 0.5, H - 0.5, -0.45], { col: tone(0.4), out: [0, 0, 1] });
  P.quad('dark', [0, 0, -0.42], [W / 2 - 0.5, 0, -0.42], [W / 2 - 0.5, H - 0.5, -0.42], [0, H - 0.5, -0.42], { col: tone(0.44), out: [0, 0, 1] });
  P.box('glow', -0.06, 0.2, -0.42, 0.06, H - 0.6, -0.35, { col: AM, skip: '' });
  for (const sx of [-1, 1]) { P.cbox('hull', sx * (W / 2 + 0.6) - 0.6, 0, -0.6, sx * (W / 2 + 0.6) + 0.6, H + 1.2, 0.6, 0.12, { col: tone(0.62) }); P.box('glow', sx * (W / 2 + 0.6) - 0.1, 0.4, 0.6, sx * (W / 2 + 0.6) + 0.1, H, 0.66, { col: CY, skip: '' }); }
  P.cbox('hull', -W / 2 - 1.2, H, -0.6, W / 2 + 1.2, H + 1.2, 0.6, 0.12, { col: tone(0.62) });
  P.decal('haz', [-W / 2, H + 0.15, 0.62], [W / 2, H + 0.15, 0.62], [W / 2, H + 1.05, 0.62], [-W / 2, H + 1.05, 0.62], 0, W / 8, [0, 0, 1]);
  const s = 2.6; P.decal('sign', [-s / 2, H + 1.6, 0.05], [s / 2, H + 1.6, 0.05], [s / 2, H + 1.6 + s, 0.05], [-s / 2, H + 1.6 + s, 0.05], 2 / 8 + 0.008, 3 / 8 - 0.008, [0, 0, 1]);
  P.box('blink', -W / 2 - 0.4, H + 1.3, 0.5, -W / 2 + 0.2, H + 1.8, 0.8, { col: AM, skip: '' }); P.box('blink', W / 2 - 0.2, H + 1.3, 0.5, W / 2 + 0.4, H + 1.8, 0.8, { col: AM, skip: '' });
  return P;
}
// a conduit rack: a T post carrying cable trays and coolant pipes for L m along +X
function conduitPart(L = 12, y = 5.5) {
  const P = new Part();
  P.box('dark', -0.22, 0, -0.22, 0.22, y + 0.2, 0.22, { col: tone(0.4) }); P.box('dark', -0.2, y, -2.2, 0.2, y + 0.3, 2.2, { col: tone(0.42), skip: '' });
  P.box('dark', -0.35, 0, -0.35, 0.35, 0.6, 0.35, { col: tone(0.3) });
  for (const [z, r, col] of [[-1.6, 0.42, [0.62, 0.5, 0.14]], [-0.7, 0.3, tone(0.62)], [1.3, 0.5, tone(0.55)]]) P.tube('dark', [0, y + 0.3 + r, z], [L, y + 0.3 + r, z], r, { m: 10, col });
  P.box('dark', 0, y + 0.3, 0.05, L, y + 0.5, 0.75, { col: tone(0.25), skip: '-x+x' });
  for (let k = 0; k < 4; k++) P.tube('dark', [0, y + 0.6, 0.15 + k * 0.17], [L, y + 0.6, 0.15 + k * 0.17], 0.065, { m: 4, flat: 1, col: k === 1 ? [0.5, 0.1, 0.08] : tone(0.1) });
  P.box('glow', 0, y + 0.26, 0.2, L, y + 0.3, 0.6, { col: CY.map((v) => v * 0.6), skip: '+y' });
  return P;
}
// a light mast with a lamp head (a pool of light on the floor under it is emitted separately)
function lightMastPart(h = 16) {
  const P = new Part();
  P.cbox('dark', -0.8, 0, -0.8, 0.8, 0.7, 0.8, 0.08, { col: tone(0.3) }); P.tube('dark', [0, 0.6, 0], [0, h, 0], 0.32, { r1: 0.18, m: 8, col: tone(0.55) });
  P.cbox('dark', -1.6, h - 0.1, -0.5, 1.6, h + 0.5, 0.5, 0.08, { col: tone(0.4) });
  for (const sx of [-1, 1]) P.box('glow', sx * 0.9 - 0.6, h - 0.15, -0.38, sx * 0.9 + 0.6, h - 0.1, 0.38, { col: [3.2, 3.1, 2.8], skip: '+y' });
  P.box('blink', -0.15, h + 0.5, -0.15, 0.15, h + 0.8, 0.15, { col: RD, skip: '' });
  return P;
}

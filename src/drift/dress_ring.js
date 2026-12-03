// THE RING: a racetrack in a docking trench on the hull of an orbital ring station. [ring]
// Everything here is built procedurally: a small modelling kit (Part) makes hull modules (trench walls, buttresses,
// parapets, gantries, pipe bridges, tunnel ribs, megastructure blocks), which are merged per 150 m cell and material so
// the whole set is ~230 frustum-culled meshes (see level.ringStats). Painted detail comes from three generated texture sets (hull
// plating, a decal/trim atlas, the far ring), light strips are unlit HDR geometry that feeds the bloom pass.
// Far shadows of the structures are added to the terrain's baked shadow-altitude map (bakeShadows).
import * as THREE from 'three';
import { ATMOS } from '../run/atmos.js';

const CELL = 150, WHITE = [1, 1, 1], TAU = Math.PI * 2;
const CY = [0.3, 1.9, 2.5], RD = [3.4, 0.3, 0.14], AM = [3.0, 1.55, 0.3], WH = [2.7, 2.7, 2.5];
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
      const sh = k === 'hull' || k === 'dark', CC = sh ? C : C2, S = part.m[k], D = CC[k] || (CC[k] = { p: [], n: [], u: [], c: [], i: [] }), base = D.p.length / 3, nv = S.p.length / 3, tn = sh ? tint : 1;
      for (let i = 0; i < nv; i++) {
        const x = S.p[i * 3], y = S.p[i * 3 + 1], z = S.p[i * 3 + 2], a = S.n[i * 3], b = S.n[i * 3 + 1], c = S.n[i * 3 + 2];
        D.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
        const nx = nm[0] * a + nm[3] * b + nm[6] * c, ny = nm[1] * a + nm[4] * b + nm[7] * c, nz = nm[2] * a + nm[5] * b + nm[8] * c, l = Math.hypot(nx, ny, nz) || 1;
        D.n.push(nx / l, ny / l, nz / l); D.u.push(S.u[i * 2] + (sh ? uo : 0), S.u[i * 2 + 1] + (sh ? vo : 0)); D.c.push(S.c[i * 3] * tn, S.c[i * 3 + 1] * tn, S.c[i * 3 + 2] * tn);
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

// ------------------------------------------------------------------------------------------------ far shadows
// Raises the terrain's baked shadow-altitude map behind every occluder ({x, z, hx, hz, c, s, top, ends}) so towers and
// walls shadow the hull, the road, the car and each other at any distance (the real shadow map only reaches 60 m).
function bakeShadows(level, occ) {
  const te = level.terrain, rt = te && te.sRT, L = level.env.sunDir, lxz = Math.hypot(L.x, L.z);
  if (!rt || !occ.length || lxz < 0.05 || L.y < 0.05) return 0;
  const dx = L.x / lxz, dz = L.z / lxz, tan = L.y / lxz, soft = ATMOS.uniforms.uAtShadow.value.z, gap = 2.6, floor = level.track.bounds.minY - 6, base = te.baseY, pos = [];
  const edge = (ax, az, bx, bz, top) => {
    const s0 = top - soft * 1.6 - gap * tan; if (s0 <= floor) return;
    const len = (s0 - floor) / tan, ex = dx * (gap + len), ez = dz * (gap + len), gx = dx * gap, gz = dz * gap, a = s0 - base, f = floor - base;
    pos.push(ax - gx, a, az - gz, bx - gx, a, bz - gz, bx - ex, f, bz - ez, ax - gx, a, az - gz, bx - ex, f, bz - ez, ax - ex, f, az - ez);
  };
  for (const o of occ) {
    const { x, z, hx, hz, c, s, top } = o, P = (u, v) => [x + c * u - s * v, z + s * u + c * v], e = o.ends || [1, 1];
    if (e[1] && c * dx + s * dz < -0.05) { const a = P(hx, -hz), b = P(hx, hz); edge(a[0], a[1], b[0], b[1], top); }
    if (e[0] && -c * dx - s * dz < -0.05) { const a = P(-hx, -hz), b = P(-hx, hz); edge(a[0], a[1], b[0], b[1], top); }
    if (-s * dx + c * dz < -0.05) { const a = P(-hx, hz), b = P(hx, hz); edge(a[0], a[1], b[0], b[1], top); }
    if (s * dx - c * dz < -0.05) { const a = P(-hx, -hz), b = P(hx, -hz); edge(a[0], a[1], b[0], b[1], top); }
  }
  if (!pos.length) return 0;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uO: { value: new THREE.Vector4(te.ox, te.oz, 1 / te.sx, 1 / te.sz) } },
    vertexShader: 'uniform vec4 uO; varying float vS; void main(){ vS = position.y; gl_Position = vec4((position.xz - uO.xy) * uO.zw * 2.0 - 1.0, 0.0, 1.0); }',
    fragmentShader: 'varying float vS; void main(){ gl_FragColor = vec4(vS, 0.0, 0.0, 1.0); }',
    side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(mesh);
  const gl = level.renderer.gl, prevRT = gl.getRenderTarget(), prevAuto = gl.autoClear, prevTM = gl.toneMapping;
  gl.autoClear = false; gl.toneMapping = THREE.NoToneMapping; gl.setRenderTarget(rt); gl.render(sc, new THREE.Camera()); gl.setRenderTarget(prevRT); gl.autoClear = prevAuto; gl.toneMapping = prevTM;
  geo.dispose(); mat.dispose();
  return pos.length / 18;
}

// ------------------------------------------------------------------------------------------------ the ring, the planet, traffic
// The station is a ring 14 km across; the track sits in a trench on its inner face. Its far side is a world-fixed
// band that leaves the plateau 850 m up- and down-ring of the track and closes overhead, lit by the same sun with the
// station's own shadow drawn across it (terminator), relief shading from a height map, and night lights.
function buildRing(level, R) {
  const te = level.terrain, b = level.track.bounds, RR = 7000, HW = 170, CAP = 110, TILES = 48, N = 420;
  const alongX = (b.maxX - b.minX) >= (b.maxZ - b.minZ), yaw = alongX ? 0 : -Math.PI / 2;      // the band rises along the longer axis of the course
  const fx = te.ox + te.sx / 2, fz = te.oz + te.sz / 2, D0 = (alongX ? te.sx : te.sz) / 2 + 30, WD = Math.min(2100, Math.max(1400, (alongX ? te.sz : te.sx) * 0.9));
  const ax = alongX ? 1 : 0, az = alongX ? 0 : 1; let yPlateau = 1e9;
  for (const sg of [-1, 1]) for (const f of [-0.35, 0, 0.35]) yPlateau = Math.min(yPlateau, te.height(fx + sg * ax * D0 + az * f * WD, fz + sg * az * D0 + ax * f * WD));
  const cx = 0, cz = 0, th0 = Math.asin(D0 / RR), cy = yPlateau - 10 + Math.sqrt(RR * RR - D0 * D0);
  const prof = [[-WD / 2 - CAP, HW], [-WD / 2, HW], [-WD / 2, 0], [WD / 2, 0], [WD / 2, HW], [WD / 2 + CAP, HW]], pos = [], nrm = [], ring = [], idx = [];
  for (let k = 0; k < 5; k++) {
    const base = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const th = th0 + (TAU - 2 * th0) * i / N, sn = Math.sin(th), cs = Math.cos(th);
      for (const e of [k, k + 1]) { const [z, ins] = prof[e], r = RR - ins; pos.push(cx + r * sn, cy - r * cs, cz + z); ring.push(th, z, ins); if (k === 1) nrm.push(0, 0, 1); else if (k === 3) nrm.push(0, 0, -1); else nrm.push(-sn, cs, 0); }
      if (i < N) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); geo.setAttribute('aRing', new THREE.Float32BufferAttribute(ring, 3)); geo.setIndex(idx);
  const T = TEXC.ring;
  const mat = new THREE.ShaderMaterial({
    uniforms: { tAlb: { value: T.alb }, tHgt: { value: T.hgt }, tLit: { value: T.lit }, uSun: { value: level.env.sunDir.clone() }, uSunCol: { value: new THREE.Color(1.7, 1.7, 1.7) }, uAmb: { value: new THREE.Color(0.012, 0.014, 0.02) },
      uRR: { value: RR }, uW: { value: 1400 }, uHw: { value: HW }, uTiles: { value: TILES }, uHs: { value: 150 }, uLights: { value: 3.2 } },
    vertexShader: 'attribute vec3 aRing; varying vec3 vR; varying vec3 vN; void main(){ vR = aRing; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D tAlb, tHgt, tLit; uniform vec3 uSun, uSunCol, uAmb; uniform float uRR, uW, uHw, uTiles, uHs, uLights;
      varying vec3 vR; varying vec3 vN;
      float H(vec2 uv){ return texture2D(tHgt, uv).r; }
      void main(){
        float th = vR.x, z = vR.y, ins = vR.z;
        vec3 T = vec3(cos(th), sin(th), 0.0), Nr = vec3(-sin(th), cos(th), 0.0);
        float lu = 6.2831853 * uRR / uTiles, lv = uW;
        bool wall = abs(vN.z) > 0.5, cap = !wall && ins > uHw - 1.0;
        vec2 uv = vec2(th * uTiles / 6.2831853, clamp(z / uW + 0.5, 0.0, 1.0));
        if (wall) uv = vec2(uv.x * 2.0, 0.03 + ins / uHw * 0.2);
        if (cap) uv = vec2(uv.x * 2.0, 0.012);
        vec3 al = texture2D(tAlb, uv).rgb, al2 = texture2D(tAlb, uv * 7.0 + vec2(0.37, 0.11)).rgb;
        vec3 albedo = al * (0.78 + 0.44 * al2.g * 2.0);
        if (wall || cap) albedo = mix(vec3(0.34, 0.35, 0.38), al, 0.3);
        vec3 Ls = vec3(dot(uSun, T), uSun.z, dot(uSun, Nr));
        vec3 n = normalize(vN); float sh = 1.0, h0 = H(uv);
        if (!wall && !cap) {
          float e = 1.0 / 1024.0;
          float hx = H(uv + vec2(e, 0.0)) - H(uv - vec2(e, 0.0)), hy = H(uv + vec2(0.0, e)) - H(uv - vec2(0.0, e));
          vec2 uv2 = uv * 7.0 + vec2(0.37, 0.11); float e2 = 2.0 / 1024.0;
          hx += (H(uv2 + vec2(e2, 0.0)) - H(uv2 - vec2(e2, 0.0))) * 0.1; hy += (H(uv2 + vec2(0.0, e2)) - H(uv2 - vec2(0.0, e2))) * 0.1;
          n = normalize(Nr - T * (hx * uHs / (2.0 * e * lu)) - vec3(0.0, 0.0, 1.0) * (hy * uHs / (2.0 * e * lv)));
          float gl = max(length(Ls.xy), 1e-3); vec2 g = Ls.xy / gl; float rise = max(Ls.z, 0.0) / gl / uHs;
          for (int i = 0; i < 3; i++) { float d = i == 0 ? 16.0 : i == 1 ? 44.0 : 115.0; float hs = H(uv + vec2(g.x / lu, g.y / lv) * d); sh *= 1.0 - smoothstep(0.0, 0.04, hs - h0 - rise * d); }
        }
        // the station's own shadow: follow the sun ray to the sunward rim and see whether it clears the rim wall
        float dz = clamp(uSun.z > 0.0 ? 0.5 * uW - z : z + 0.5 * uW, 0.0, uW), t1 = dz / max(abs(uSun.z), 1e-3);
        float clr = ins + Ls.z * t1 - (1.0 - uSun.z * uSun.z) * t1 * t1 / (2.0 * uRR);
        float lit = cap ? step(0.0, Ls.z) : smoothstep(uHw - 30.0, uHw + 30.0, clr);
        float ndl = max(dot(n, uSun), 0.0);
        vec3 col = albedo * (uSunCol * ndl * lit * sh + uAmb);
        vec3 lm = texture2D(tLit, uv).rgb + texture2D(tLit, uv * 5.0 + 0.23).rgb * 0.5;
        col += lm * uLights * (wall || cap ? 0.0 : 1.0) * (1.0 - 0.92 * smoothstep(0.0, 0.25, ndl * lit * sh));
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: THREE.DoubleSide, fog: false, toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'RingBand'; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.renderOrder = -6;
  mesh.position.set(fx, 0, fz); mesh.rotation.y = yaw; mesh.userData.axis = [ax, az];
  level.root.add(mesh); level.farPlane = Math.max(level.farPlane || 0, 2 * RR + 2500);
  const UP = new THREE.Vector3(0, 1, 0);
  level.updaters.push(() => { mat.uniforms.uSun.value.copy(level.env.sunDir).applyAxisAngle(UP, -yaw); mat.uniforms.uSunCol.value.copy(level.sun.color).multiplyScalar(level.sun.intensity / Math.PI); });
  mat.uniforms.uSun.value.copy(level.env.sunDir).applyAxisAngle(UP, -yaw); mat.uniforms.uW.value = WD;
  return mesh;
}

// a banded giant low over the rim, half lit by the same sun: a sphere impostor far behind everything
function buildPlanet(level, axis) {
  // off to one side of the band, about a quarter turn from the sun so it hangs there half lit
  const sun = level.env.sunDir, dir = new THREE.Vector3(); let best = 1e9;
  for (const sg of [-1, 1]) for (const q of [-1, 1]) for (const k of [0.62, 0.8, 1.0]) { const x = axis[0] * q * (1 - k) * 1.4 + axis[1] * sg * k, z = axis[1] * q * (1 - k) * 1.4 + axis[0] * sg * k, l = Math.hypot(x, z), c = 0.992, e = 0.125, v = [x / l * c, e, z / l * c], dt = Math.abs(v[0] * sun.x + v[1] * sun.y + v[2] * sun.z - 0.08); if (dt < best) { best = dt; dir.set(v[0], v[1], v[2]); } }
  dir.normalize(); const DIST = 13200, rad = DIST * Math.tan(15.5 * Math.PI / 180);
  const fw = dir.clone().negate(), rt = new THREE.Vector3(0, 1, 0).cross(fw).normalize(), up = fw.clone().cross(rt), pos = [], uv = [];
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = dir.clone().multiplyScalar(DIST).addScaledVector(rt, u * rad * 1.2).addScaledVector(up, v * rad * 1.2); pos.push(p.x, p.y, p.z); uv.push(u * 1.2, v * 1.2); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: level.env.sunDir.clone() }, uSunCol: { value: new THREE.Color(1.7, 1.7, 1.7) }, uRt: { value: rt }, uUp: { value: up }, uFw: { value: fw }, uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform vec3 uSun, uSunCol, uRt, uUp, uFw; uniform float uTime; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      void main(){
        float r2 = dot(vUv, vUv);
        if (r2 > 1.0) {
          float r = sqrt(r2), a = exp(-(r - 1.0) * 60.0) * 0.55, day = smoothstep(-0.3, 0.35, dot(normalize(vUv.x * uRt + vUv.y * uUp), uSun));
          gl_FragColor = vec4(vec3(0.5, 0.68, 1.0) * day * 1.1, a * day); return;
        }
        float zz = sqrt(1.0 - r2); vec3 n = normalize(vUv.x * uRt + vUv.y * uUp + zz * uFw);
        vec3 ax = normalize(vec3(0.3, 0.93, 0.2)), e1 = normalize(uFw - ax * dot(uFw, ax)), e2 = cross(ax, e1);
        float lat = dot(n, ax), lon = atan(dot(n, e2), dot(n, e1));
        vec2 q = vec2(lon * 2.2 + uTime * 0.0015, lat * 8.0);
        float w = fbm(q * vec2(1.4, 1.0)), fine = fbm(q * vec2(5.0, 16.0) + w * 2.0);
        float band = sin(lat * 24.0 + w * 3.4 + fine * 1.6);
        vec3 col = mix(vec3(0.42, 0.31, 0.25), vec3(0.76, 0.64, 0.5), smoothstep(-0.7, 0.7, band));
        col = mix(col, vec3(0.88, 0.83, 0.75), smoothstep(0.5, 0.95, fbm(q * vec2(2.0, 6.0) + 3.1)) * 0.65);
        col = mix(col, vec3(0.34, 0.42, 0.56), smoothstep(0.5, 0.92, abs(lat)) * 0.75);
        float storm = smoothstep(0.16, 0.0, length((vec2(lon, lat) - vec2(0.35, -0.3)) * vec2(1.0, 2.2))); col = mix(col, vec3(0.7, 0.36, 0.24), storm * 0.7);
        col *= 0.8 + 0.4 * fine;
        float ndl = dot(n, uSun), day = smoothstep(-0.05, 0.2, ndl) * (0.2 + 0.8 * max(ndl, 0.0));
        vec3 c = col * uSunCol * day * pow(zz, 0.4) * 0.62;
        c += vec3(0.38, 0.6, 1.0) * pow(1.0 - zz, 3.5) * smoothstep(-0.25, 0.35, ndl) * 0.6;
        gl_FragColor = vec4(c, 1.0);
      }`,
    transparent: true, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'RingPlanet'; mesh.frustumCulled = false; mesh.renderOrder = -50;
  level.root.add(mesh);
  level.updaters.push((dt, t, cam) => { if (cam) mesh.position.copy(cam.position); mat.uniforms.uTime.value = t; mat.uniforms.uSun.value.copy(level.env.sunDir); mat.uniforms.uSunCol.value.copy(level.sun.color).multiplyScalar(level.sun.intensity / Math.PI); });
  return mesh;
}

// slow traffic: running lights of ships crossing kilometres out
function buildTraffic(level, R) {
  const b = level.track.bounds, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, y0 = b.minY, N = 14, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), ships = [];
  for (let i = 0; i < N; i += 2) {
    const a = R() * TAU, r = 2600 + R() * 3800, hgt = 500 + R() * 2600, bend = a + Math.PI + (R() - 0.5) * 1.6, sp = 40 + R() * 110;
    const A = [cx + Math.cos(a) * r, y0 + hgt, cz + Math.sin(a) * r], B = [cx + Math.cos(bend) * r, y0 + hgt * (0.5 + R()), cz + Math.sin(bend) * r], len = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
    ships.push({ A, B, T: len / sp, ph: R(), lag: 30 / len });
    const c = R() < 0.6 ? [2.6, 2.6, 2.3] : [0.7, 2.2, 2.8]; col.set(c, i * 3); col.set([3.2, 0.45, 0.25], i * 3 + 3);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size: 3.4, sizeAttenuation: false, vertexColors: true, toneMapped: false, fog: false, depthWrite: false, transparent: true });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.name = 'RingTraffic'; level.root.add(pts);
  level.updaters.push((dt, t) => {
    ships.forEach((s, k) => { for (let j = 0; j < 2; j++) { const f = ((t / s.T + s.ph - j * s.lag) % 1 + 1) % 1, o = (k * 2 + j) * 3; pos[o] = s.A[0] + (s.B[0] - s.A[0]) * f; pos[o + 1] = s.A[1] + (s.B[1] - s.A[1]) * f; pos[o + 2] = s.A[2] + (s.B[2] - s.A[2]) * f; if (j && Math.sin(t * 5 + k) < 0) pos[o + 1] -= 1e6; } });
    geo.attributes.position.needsUpdate = true;
  });
}

// vapor venting from the pipe stacks: one instanced draw of camera-facing cards, shaded in the fragment shader
function buildVents(level, spots) {
  if (!spots.length) return;
  const base = new THREE.PlaneGeometry(1, 1); base.translate(0, 0.5, 0);
  const geo = new THREE.InstancedBufferGeometry(); geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
  const data = new Float32Array(spots.length * 4); spots.forEach((p, i) => data.set([p.x, p.y, p.z, (i * 0.618 + 0.13) % 1], i * 4));
  geo.setAttribute('aVent', new THREE.InstancedBufferAttribute(data, 4)); geo.instanceCount = spots.length;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSunCol: { value: new THREE.Color(1.7, 1.7, 1.7) } },
    vertexShader: /* glsl */`attribute vec4 aVent; varying vec2 vUv; varying float vSeed;
      void main(){ vUv = uv; vSeed = aVent.w; vec3 c = aVent.xyz; vec2 tc = cameraPosition.xz - c.xz; vec2 r = normalize(vec2(tc.y, -tc.x) + 1e-5);
        float w = 9.0 + 5.0 * fract(aVent.w * 7.3), h = 26.0 + 14.0 * fract(aVent.w * 3.1);
        vec3 p = c + vec3(r.x, 0.0, r.y) * position.x * w * (0.3 + 0.7 * uv.y) + vec3(0.0, position.y * h, 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* glsl */`uniform float uTime; uniform vec3 uSunCol; varying vec2 vUv; varying float vSeed;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      void main(){ vec2 q = vec2((vUv.x - 0.5) * 2.0, vUv.y); float t = uTime * 0.4 + vSeed * 10.0;
        float n = fbm(vec2(q.x * 2.0 + vSeed * 5.0, q.y * 3.0 - t)), n2 = fbm(vec2(q.x * 5.0, q.y * 7.0 - t * 1.7) + 3.0);
        float wid = (0.12 + 0.75 * q.y) * (0.55 + 0.9 * n2), body = 1.0 - smoothstep(wid * 0.1, wid, abs(q.x + (n - 0.5) * 1.3 * q.y));
        float a = body * smoothstep(0.0, 0.06, q.y) * (1.0 - smoothstep(0.25, 0.95, q.y)) * (0.25 + 0.75 * n2) * 0.85 * (0.6 + 0.4 * sin(t * 0.6 + vSeed * 20.0));
        gl_FragColor = vec4(uSunCol * (0.2 + 0.32 * n) + vec3(0.03, 0.05, 0.09), a); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.name = 'RingVents'; mesh.renderOrder = 4; level.root.add(mesh);
  level.updaters.push((dt, t) => { mat.uniforms.uTime.value = t; mat.uniforms.uSunCol.value.copy(level.sun.color).multiplyScalar(level.sun.intensity / Math.PI); });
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

// ------------------------------------------------------------------------------------------------ layout
// The lap is split into districts (fractions of the lap from the start line) so a section is recognizable when it comes
// round again. Everything is placed from track / road / terrain queries: nothing here knows the course.
const DISTRICTS = [['start', 0.045], ['dock', 0.27], ['pipes', 0.5], ['solar', 0.73], ['hangar', 0.955], ['start', 2]];
// chance of a trench wall / mid wall where the wall's road face is sunlit, and where the wall would shade the road
const WALLS = { start: [[0, 0.75], [0, 0.2]], dock: [[0.92, 0.08], [0.8, 0.2]], pipes: [[0.2, 0.62], [0.08, 0.42]], solar: [[0.1, 0.16], [0, 0.1]], hangar: [[0.34, 0.3], [0.1, 0.3]] };

export async function dressRing(level, A, put, at, rng) {
  const { track: tr, road, def, terrain } = level, solids = level.solids, dens = (level.q && level.q.scatter) ?? 1, lite = dens < 0.5, rich = dens >= 1;
  QD = lite ? 0 : rich ? 2 : 1;
  const R = () => rng.next(), rr = (a, b) => a + (b - a) * R(), ds = tr.ds, nS = tr.n, loop = !!tr.loop, s0 = tr.s0, s1 = tr.s1;
  const iA = loop ? Math.round(s0 / ds) : Math.max(1, Math.round((s0 - 36) / ds)), iB = loop ? iA + tr.lapN : Math.min(nS - 2, Math.round((s1 + 64) / ds)), NL = iB - iA;   // samples [iA, iB) = one lap
  const home = (i) => (loop ? iA + ((((i - iA) % NL) + NL) % NL) : Math.min(iB - 1, Math.max(iA, i)));
  const sLine = road.sLine ?? road.sStart, lapL = loop ? tr.lapLength : Math.max(1, (road.sFinish ?? s1) - sLine);
  const lapF = (s) => { const f = (s - sLine) / lapL; return loop ? f - Math.floor(f) : Math.min(0.999, Math.max(0, f)); };
  const district = (s) => { const f = lapF(s); for (const [n, e] of DISTRICTS) if (f < e) return n; return 'start'; };
  const idx = (s) => Math.min(nS - 1, Math.max(0, Math.round(s / ds)));
  const railT = (s) => tr.val('rw', s) + (def.road.railOffset ?? 0.55), liftAt = (s) => (road.lift ? road.lift[idx(s)] : 0);
  const offAt = (s) => railT(s) + 1.7 + Math.min(2.4, liftAt(s) * 2.8), D = 3.2, HT = 10.5, HM = 6.5;
  const roadY = (s) => tr.y(s) + liftAt(s), gy = (x, z) => terrain.height(x, z);
  const dTrack = (x, z) => tr.project(x, z, -1, _pr).d;
  const sun = level.env.sunDir, sl = Math.hypot(sun.x, sun.z) || 1, sunX = sun.x / sl, sunZ = sun.z / sl;

  // ---- materials
  const TX = TEXC || (TEXC = { hull: hullMaps(R), trim: trimMaps(R), chev: chevronTex(), ring: ringMaps(R) }), HX = TX.hull, TR = TX.trim;
  const hull = new THREE.MeshStandardMaterial({ map: HX.map, normalMap: HX.normalMap, roughnessMap: HX.orm, metalnessMap: HX.orm, aoMap: HX.orm, roughness: 1, metalness: 1, vertexColors: true }); hull.name = 'ring:hull'; hull.userData.cast = true;
  let dark = null;
  try { dark = await A.texMaterial('metal_rail', { repeat: 4, color: 0x70757e, metalness: 0.85, vertexColors: true }); } catch (e) { /* falls through */ }
  if (!dark) dark = new THREE.MeshStandardMaterial({ color: 0x565b64, roughness: 0.45, metalness: 0.85, vertexColors: true });
  dark.userData.cast = true;
  const trim = new THREE.MeshStandardMaterial({ map: TR.map, emissiveMap: TR.emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.9, alphaTest: 0.5, roughness: 0.62, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); trim.name = 'ring:trim';
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); glow.name = 'ring:glow';
  const blink = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); blink.name = 'ring:blink';
  const screen = new THREE.MeshBasicMaterial({ map: TX.chev, color: new THREE.Color(2.4, 2.4, 2.4), toneMapped: false }); screen.name = 'ring:screen';
  const LB = lapBoard(level), mats = { hull, dark, trim, glow, blink, screen, lap: LB.mat };
  level.updaters.push((dt, t) => { blink.color.setScalar(Math.sin(t * 2.4) > 0.55 ? 1 : 0.06); });

  const W = new Build(), occ = [], cat = {}; let lastT = 0; const mark = (k) => { cat[k] = W.tris - lastT; lastT = W.tris; };
  const emitAt = (part, x, y, z, yaw, o) => W.emit(part, frame(x, y, z, Math.cos(yaw), Math.sin(yaw)), o);

  // ---- corners, folded into the lap
  const turn = new Int8Array(nS), sharp = new Uint8Array(nS), corners = [], seen = new Set();
  for (const c of road.corners) {
    if (c.angle > 0.55) for (let i = c.i0 - 3; i <= c.i1 + 3; i++) { const j = home(i); turn[j] = c.dir === 'R' ? 1 : -1; sharp[j] = c.angle > 1.2 ? 1 : 0; }
    const a = home(c.apex); if (!loop && (c.apex < iA || c.apex >= iB)) continue; if (seen.has(a)) continue; seen.add(a); corners.push(c);
  }

  // ---- which wall each side gets, per 2 m sample: 0 nothing, 1 parapet, 2 mid wall, 3 trench wall
  const want = (i, side) => {
    const s = i * ds, dn = district(s);
    if (Math.abs(s - road.sStart) < 12 || (loop && Math.abs(s - road.sStart - lapL) < 12)) return 0;      // room for the menu camera to orbit the car
    if (turn[i] === side) return 1;                                   // inside of a corner stays low: you see across it
    if (turn[i] === -side && sharp[i]) return 3;                      // outside of a hard corner: the wall that carries the arrows
    const h = tr.heading(s), lit = side * Math.cos(h) * sunX - side * Math.sin(h) * sunZ, k = hash(Math.floor((s - sLine) / 48) * 2 + (side > 0 ? 1 : 0));
    if (dn === 'dock' && !turn[i]) return 3;                         // the docking trench: walled in on both sides
    if (dn === 'hangar' && lit > 0.1 && !turn[i]) return 1;           // the hangars stand behind a parapet on the sunlit side
    const [pT, pM] = WALLS[dn][lit > 0.15 ? 0 : 1];
    return k < pT ? 3 : k < pT + pM ? 2 : 1;
  };
  const typ = [new Int8Array(nS), new Int8Array(nS)];
  for (let sd = 0; sd < 2; sd++) {
    const side = sd ? 1 : -1, T = typ[sd];
    for (let i = iA; i < iB; i++) {
      const s = i * ds, off = offAt(s); let w = want(i, side); if (!w) continue;
      if (w >= 2) { const p = at(s, side * (off + D)); if (dTrack(p.x, p.z) < off + D - 0.7) w = 1; }
      if (w === 1) { const p = at(s, side * (off + 1.0)); if (dTrack(p.x, p.z) < off + 0.45) w = 0; }
      T[i] = w;
    }
    for (let i = iA; i < iB;) { let j = i; while (j < iB && T[j] === T[i]) j++; if (T[i] > 1 && j - i < 5) for (let k = i; k < j; k++) T[k] = 1; i = j; }
  }
  // covered stretches: the longest runs in the docking trench with a trench wall on both sides
  const tunnels = [];
  for (let i = iA; i < iB;) {
    const ok = (k) => typ[0][k] === 3 && typ[1][k] === 3 && district(k * ds) === 'dock' && Math.abs(tr.curvature(k * ds)) < 0.03;
    if (!ok(i)) { i++; continue; } let j = i; while (j < iB && ok(j)) j++;
    if ((j - i) * ds >= 30) tunnels.push([i * ds + 3, Math.min((j - 1) * ds - 3, i * ds + 3 + 84)]); i = j;
  }
  tunnels.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])); tunnels.length = Math.min(tunnels.length, lite ? 1 : 3);
  const inTun = (s, m = 0) => tunnels.some(([a, b]) => s > a - m && s < b + m);

  // ---- parts
  const wallP = { 3: [0, 1, 2, 3].map((v) => wallPart(HT, v, R)), 2: [0, 1, 2, 3].map((v) => wallPart(HM, v, R)) };
  const buttP = { 3: [buttressPart(HT, D, 0), buttressPart(HT, D, 1)], 2: [buttressPart(HM, D, 0), buttressPart(HM, D, 1)] }, pylP = { 3: pylonPart(HT, D), 2: pylonPart(HM, D) };
  const pentP = [0, 1, 2].map(() => penthousePart(HT, R)), pentM = [0, 1].map(() => penthousePart(HM, R)), paraP = parapetPart(), barsP = { cy: barsPart(CY), rd: barsPart(RD) }, stripP = { cy: stripPart(CY), rd: stripPart(RD) }, floorP = floorLightPart(AM), mastP = mastPart(), clampP = clampPart(HT);
  const digP = [2.0, 1.3].map((dh) => Array.from({ length: 16 }, (_, n) => new Part().digit(n, 0, 0, dh * 0.5, dh, 0)));
  let nMod = 0;

  const buildRun = (side, type, sa, sb, capA, capB) => {
    const pts = []; let len = 0;
    for (let s = sa; ; s += 1) { const ss = Math.min(s, sb), p = at(ss, side * offAt(ss)); if (pts.length) len += Math.hypot(p.x - pts[pts.length - 1].x, p.z - pts[pts.length - 1].z); pts.push({ x: p.x, z: p.z, l: len, s: ss }); if (ss >= sb) break; }
    if (len < 3) return;
    const n = Math.max(1, Math.round(len / 6)), ml = len / n, P = []; let k = 0;
    for (let m = 0; m <= n; m++) { const l = m * ml; while (k < pts.length - 2 && pts[k + 1].l < l) k++; const a = pts[k], b = pts[k + 1], f = Math.min(1, Math.max(0, (l - a.l) / Math.max(1e-6, b.l - a.l))); P.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, s: a.s + (b.s - a.s) * f }); }
    for (const p of P) p.y = Math.min(tr.y(p.s), gy(p.x, p.z)) - 0.08;
    const dirs = [];
    for (let m = 0; m < n; m++) {
      let a = P[m], b = P[m + 1]; const sm = (a.s + b.s) / 2, i = home(idx(sm)), dn = district(sm); if (side > 0) [a, b] = [b, a];
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, y = Math.min(a.y, b.y), M = frame(a.x, y, a.z, ux, uz, l / 6);
      dirs.push([ux, uz]); nMod++;
      const corner = turn[i] !== 0, red = turn[i] === -side || (corner && type === 1);
      if (type >= 2) {
        const H = type === 3 ? HT : HM, tun = inTun(sm, 4), seg = Math.floor((sm - sLine) / 48) * 2 + (side > 0 ? 1 : 0);
        const v = tun ? (m % 2 ? 1 : 3) : dn === 'pipes' ? (hash(seg + m * 0.61) < 0.75 ? 0 : 3) : Math.floor(hash(seg * 3.7 + m * 0.37 + 5) * 4);
        W.emit(wallP[type][v], M, { uo: Math.floor(R() * 8) / 8, vo: Math.floor(R() * 4) / 4, tint: 0.93 + R() * 0.12 });
        W.emit(barsP[red ? 'rd' : 'cy'], M);
        if (v === 2) {                                                // section number: counts up round the lap, 120 m to a section
          const num = 1 + Math.floor(lapF(sm) * lapL / 120) % 99, k = type === 3 ? 0 : 1, dh = k ? 1.3 : 2.0, dy = k ? 4.3 : 5.4;
          for (const [dg, lx] of [[Math.floor(num / 10), 1.5], [num % 10, 1.5 + dh * 0.52]]) W.emit(digP[k][dg], frame(a.x + ux * lx * l / 6 - uz * -0.79, y + dy, a.z + uz * lx * l / 6 + ux * -0.79, ux, uz));
        }
        const pent = !lite && !tun && (dn === 'start' ? type === 2 : type === 3 && hash(seg * 1.3 + 9) < (dn === 'dock' ? 0.25 : 0.45));
        if (pent) W.emit(type === 3 ? pentP[m % 3] : pentM[m % 2], M, { uo: R(), tint: 0.9 + R() * 0.15 });
        else if (type === 3 && dn === 'dock' && !lite && m % 4 === 1 && !corner) W.emit(clampP, M, { uo: R(), tint: 0.95 + R() * 0.1 });
        occ.push({ x: (a.x + b.x) / 2 + uz * D / 2, z: (a.z + b.z) / 2 - ux * D / 2, hx: l / 2, hz: D / 2, c: ux, s: uz, top: y + H, ends: [m === (side > 0 ? n - 1 : 0) ? 1 : 0, m === (side > 0 ? 0 : n - 1) ? 1 : 0] });
      } else {
        W.emit(paraP, M, { uo: Math.floor(R() * 8) / 8, tint: 0.93 + R() * 0.12 }); W.emit(barsP[red ? 'rd' : 'cy'], M);
        if (m % 6 === 2 && !corner) { W.emit(mastP, frame(a.x + ux * 3, y, a.z + uz * 3, ux, uz)); if (level.lampHeads && level.lampHeads.length < 24) level.lampHeads.push({ position: new THREE.Vector3(a.x + ux * 3 - uz * 2.1, y + 8.8, a.z + uz * 3 + ux * 2.1), color: new THREE.Color(0xdcecff), intensity: 0.5 }); }
      }
    }
    if (type < 2) return;
    for (let m = 0; m <= n; m++) {
      const q = m, a = dirs[Math.max(0, q - 1)], b = dirs[Math.min(n - 1, q)]; let ux = a[0] + b[0], uz = a[1] + b[1]; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
      const p = P[q], end = q === 0 || q === n; if ((q === 0 && !capA) || (q === n && !capB)) continue;
      W.emit(end ? pylP[type] : buttP[type][m % 2], frame(p.x, p.y, p.z, ux, uz), { uo: R(), vo: R(), tint: 0.95 + R() * 0.1 });
    }
  };
  for (let sd = 0; sd < 2; sd++) {
    const T = typ[sd], joined = loop && T[iA] === T[iB - 1];
    for (let i = iA; i < iB;) {
      const t0 = T[i]; let j = i; while (j < iB && T[j] === t0) j++;
      if (t0 > 0 && j - i >= 2) buildRun(sd ? 1 : -1, t0, i === iA && loop ? i * ds : i * ds - 1, j === iB && loop ? j * ds : (j - 1) * ds + 1, !(i === iA && joined), !(j === iB && loop));
      i = j;
    }
  }

  mark('walls');
  // ---- light strips at the foot of the steel barriers, floor lights on the way into corners
  const pt = {};
  for (let i = iA; i < iB; i += 3) for (const side of [-1, 1]) {
    const s = i * ds, t = side * (railT(s) - 0.035), p = at(s, t), h = p.h; let y = roadY(s);
    if (road.pt) { road.pt(i, t, 0, pt); y = Math.max(pt.y, gy(p.x, p.z) - 0.05); }
    W.emit(stripP[turn[i] === -side ? 'rd' : 'cy'], frame(p.x, y, p.z, side > 0 ? -Math.sin(h) : Math.sin(h), side > 0 ? -Math.cos(h) : Math.cos(h)));
  }
  for (const c of corners) {
    if (c.angle < 0.8) continue;
    for (let k = 1; k <= 11; k++) for (const side of [-1, 1]) {
      const i = c.i0 - Math.round(k * 3 / ds); if (!loop && i < iA) continue; const j = home(i), s = j * ds, t = side * (tr.val('rw', s) - 0.3), p = at(s, t); let y = roadY(s);
      if (road.pt) { road.pt(j, t, 0, pt); y = pt.y; }
      W.emit(floorP, frame(p.x, y + 0.012, p.z, Math.sin(p.h), Math.cos(p.h)));
    }
  }

  mark('strips');
  // ---- arrow boards on the outside of the corners (on the wall where there is one, on posts where there is not)
  const boardP = { w0: boardPart(false, false), w1: boardPart(true, false), p0: boardPart(false, true), p1: boardPart(true, true) };
  for (const c of corners) {
    if (c.angle < 0.9) continue;
    const side = c.dir === 'R' ? -1 : 1, sd = side > 0 ? 1 : 0, nB = c.angle > 2 ? 4 : c.angle > 1.3 ? 3 : 2;
    for (let k = 0; k < nB; k++) {
      const i = home(Math.round(c.i0 + (c.i1 - c.i0) * (0.16 + 0.68 * k / Math.max(1, nB - 1)))), s = i * ds, off = offAt(s), wall = typ[sd][i] >= 2;
      if (!wall && typ[sd][i] === 0) { const q = at(s, side * (off + 0.6)); if (dTrack(q.x, q.z) < off + 0.2) continue; }
      const p = at(s, side * (off + (wall ? 0.2 : 0.25))), h = p.h, ux = side > 0 ? -Math.sin(h) : Math.sin(h), uz = side > 0 ? -Math.cos(h) : Math.cos(h), y = Math.min(tr.y(s), gy(p.x, p.z)) - 0.08;
      W.emit(boardP[(wall ? 'w' : 'p') + (side > 0 ? 1 : 0)], frame(p.x, wall ? y + (typ[sd][i] === 3 ? 5.75 : HM + 0.1) : y + Math.max(0, roadY(s) - y - 0.3), p.z, ux, uz));
      if (!wall) for (const e of [-1.3, 1.3]) solids.push({ x: p.x + ux * e, z: p.z + uz * e, r: 0.14 });
    }
  }

  // ---- gantries (numbered round the lap), pipe bridges, covered stretches
  const legsClear = (s, extra) => [-1, 1].every((side) => { const t = railT(s) + extra, p = at(s, side * t); return dTrack(p.x, p.z) > t - 0.35; });
  const across = (s, t = 0) => { const p = at(s, t), h = p.h; return frame(p.x, roadY(s) - 0.05, p.z, -Math.cos(h), Math.sin(h)); };      // +X to the right of travel, +Z toward oncoming cars
  const nearLine = (s, m) => { const d = Math.abs(s - sLine); return d < m || (loop && Math.abs(d - lapL) < m); };
  const straightAt = (s, m) => { for (let q = s - m; q <= s + m; q += ds) if (turn[home(idx(q))]) return false; return true; };
  const span = [];                                                     // things that cross the road: keep them apart
  const free = (s, m) => span.every((q) => { const d = Math.abs(q - s); return Math.min(d, loop ? Math.abs(lapL - d) : d) > m; });
  let nG = 0, nPB = 0;
  for (let s = iA * ds + 20; s < iB * ds - 10; s += 10) {
    const dn = district(s), pipes = dn === 'pipes';
    if (inTun(s, 12) || nearLine(s, 46) || !legsClear(s, 1.15)) continue;
    if (pipes ? free(s, 44) && legsClear(s, 5.4) : dn !== 'solar' && free(s, 380) && legsClear(s, 5.4) && hash(s * 0.31) < 0.3) {
      W.emit(pipeBridgePart(railT(s) + 1.15), across(s), { tint: 0.9 + R() * 0.2 }); span.push(s); nPB++;
      for (const side of [-1, 1]) for (const dz of [-1.3, 1.7]) { const p = at(s - dz, side * (railT(s) + 1.15)); solids.push({ x: p.x, z: p.z, r: 0.3 }); }
    } else if (!pipes && free(s, 150) && straightAt(s, 10)) {
      nG++; W.emit(gantryPart(railT(s) + 1.15, CY, Math.floor(nG / 10) % 10, nG % 10), across(s)); span.push(s);
      for (const side of [-1, 1]) { const p = at(s, side * (railT(s) + 1.15)); solids.push({ x: p.x, z: p.z, r: 0.42 }); }
    }
  }
  for (const [ta, tb] of tunnels) {
    const ribs = [];
    for (let s = ta; s <= tb + 0.1; s += 6) { const i = home(idx(s)); if (typ[0][i] === 3 && typ[1][i] === 3) ribs.push(s); }
    ribs.forEach((s, k) => {
      const hw = offAt(s) + 1.2;
      W.emit(ribPart(hw, HT), across(s), { uo: R(), tint: 0.95 + R() * 0.1 });
      const s2 = ribs[k + 1]; if (s2 === undefined || s2 - s > 6.5) return;
      // roof between this rib and the next: two bays plated, the third left open to the sun (pipes only)
      const sm = (s + s2) / 2, c = at(sm, 0), y = roadY(sm) - 0.05, P = new Part(), w = hw - 0.2;
      const L = (ss, t, yy) => { const p = at(ss, t); return [p.x - c.x, yy + roadY(ss) - roadY(sm), p.z - c.z]; };
      if (k % 3 !== 2) {
        P.quad('hull', L(s, -w, HT + 0.5), L(s, w, HT + 0.5), L(s2, w, HT + 0.5), L(s2, -w, HT + 0.5), { col: tone(0.42), out: [0, -1, 0] });
        P.quad('hull', L(s, -w, HT + 0.78), L(s, w, HT + 0.78), L(s2, w, HT + 0.78), L(s2, -w, HT + 0.78), { col: tone(0.7), out: [0, 1, 0] });
      } else for (const t of [-w * 0.55, 0, w * 0.55]) P.tube('dark', L(s, t, HT + 0.6), L(s2, t, HT + 0.6), 0.12, { m: 6 });
      W.emit(P, new THREE.Matrix4().makeTranslation(c.x, y, c.z));
    });
  }

  mark('spans');
  // ---- start / finish: the timing tower beside the line (the road module builds the gantry over it)
  for (const side of [-1, 1]) {
    const s = sLine + 30, t = side * (railT(s) + 5.8), p = at(s, t); if (dTrack(p.x, p.z) < Math.abs(t) - 0.4) continue;
    const h = p.h + side * 0.42, y = Math.min(tr.y(s), gy(p.x, p.z)) - 0.08;
    W.emit(LB.part, frame(p.x, y, p.z, -Math.cos(h), Math.sin(h))); solids.push({ x: p.x, z: p.z, r: 0.8 }); break;
  }

  // ---- islands inside the hairpins: a comms tower each
  for (const c of corners) {
    if (c.angle < 2.2) continue;
    const side = c.dir === 'R' ? 1 : -1, s = home(c.apex) * ds, rad = Math.max(offAt(s) + 5.5, Math.min(c.radius || 18, 26)), p = at(s, side * rad);
    if (dTrack(p.x, p.z) < offAt(s) + 3.6) continue;
    emitAt(towerPart(R), p.x, gy(p.x, p.z) - 0.05, p.z, R() * TAU, { uo: R(), vo: R() });
  }

  // ---- hangar row: bays with open doors facing the road, behind the sunlit-side parapet
  let nH = 0; const hangars = [];
  for (let i = iA; i < iB; i += 2) {
    const s = i * ds; if (district(s) !== 'hangar' || sharp[i]) continue;
    for (const side of [-1, 1]) {
      if (turn[i] === side) continue; let wallFree = true; for (let k = -9; k <= 9; k++) if (typ[side > 0 ? 1 : 0][home(i + k)] > 1) wallFree = false; if (!wallFree) continue;
      const off = offAt(s) + 5.5, p = at(s, side * off), h = p.h, ux = side > 0 ? -Math.sin(h) : Math.sin(h), uz = side > 0 ? -Math.cos(h) : Math.cos(h), bx = -uz, bz = ux, cx0 = p.x - bx * 10, cz0 = p.z - bz * 10;       // (bx, bz) points at the road
      if (hangars.some((q) => Math.hypot(q.x - cx0 - 0, q.z - cz0) < 32)) continue;
      const cx = cx0, cz = cz0; let ok = true;
      for (const [u, v] of [[-15, 0], [15, 0], [-15, -20], [15, -20], [0, -20]]) { const x = p.x + ux * u + bx * v, z = p.z + uz * u + bz * v; if (dTrack(x, z) < Math.min(off - v - 1.5, railT(s) + 5 - v * 0.2) || Math.abs(gy(x, z) - gy(p.x, p.z)) > 2.5) ok = false; }
      if (!ok) continue;
      nH++; hangars.push({ x: cx, z: cz, s }); const y = gy(p.x, p.z) - 0.1;
      W.emit(hangarPart(R, 10 + nH), frame(p.x, y, p.z, ux, uz), { tint: 0.94 + R() * 0.1 });
      occ.push({ x: cx, z: cz, hx: 15, hz: 10, c: ux, s: uz, top: y + 13 });
    }
  }

  mark('hangars');
  // ---- service yards between the walls and the megastructure: what stands there depends on the district
  const yard = [], vents = [], solarP = solarPart(), radP = [0, 1].map(() => radiatorPart(R)), stackP = [0, 1, 2, 3].map(() => stackPart(R));
  const YARD = { start: [['block', 1]], dock: [['tank', 2], ['block', 2], ['props', 1]], pipes: [['stack', 6], ['tank', 2]], solar: [['solar', 6], ['rad', 2.5], ['block', 0.6]], hangar: [['block', 2], ['tank', 1], ['props', 1]] };
  const pickW = (list) => { let tot = 0; for (const [, w] of list) tot += w; let x = R() * tot; for (const [n, w] of list) { x -= w; if (x <= 0) return n; } return list[0][0]; };
  for (let i = iA; i < iB; i += 4) for (const side of [-1, 1]) {
    const s = i * ds + rr(-3, 3), dn = district(s), busy = dn === 'solar' || dn === 'pipes';
    if (R() > (busy ? 0.85 : 0.4) * Math.min(1, dens + 0.2)) continue;
    const t = railT(s) + rr(busy ? 9.5 : 13, busy ? 62 : 50), p = at(s, side * t), g0 = gy(p.x, p.z);
    if (dTrack(p.x, p.z) < railT(s) + (busy ? 9 : 11.5) || Math.abs(gy(p.x + 5, p.z) - g0) + Math.abs(gy(p.x, p.z + 5) - g0) > 1.2) continue;
    const kind = pickW(YARD[dn]), need = kind === 'solar' ? 12 : kind === 'rad' ? 9 : kind === 'stack' ? 9 : 15;
    if (yard.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < Math.max(need, q.r)) || hangars.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 26)) continue;
    yard.push({ x: p.x, z: p.z, r: need }); const y = g0 - 0.05;
    if (kind === 'solar') W.emit(solarP, frame(p.x, y, p.z, sunZ, -sunX));                                     // panels face the sun
    else if (kind === 'rad') emitAt(radP[yard.length % 2], p.x, y, p.z, Math.atan2(sunZ, sunX) + Math.PI / 2 + rr(-0.15, 0.15), { tint: 0.9 + R() * 0.2 });   // fins edge-on to it
    else if (kind === 'stack') { emitAt(stackP[yard.length % 4], p.x, y, p.z, R() * TAU, { uo: R(), vo: R(), tint: 0.85 + R() * 0.3 }); if (yard.length % 3 === 0 && vents.length < (rich ? 14 : 7)) vents.push({ x: p.x, y: y + 13, z: p.z }); occ.push({ x: p.x, z: p.z, hx: 2, hz: 2, c: 1, s: 0, top: y + 12 }); }
    else if (kind === 'tank') {
      const n = 1 + Math.floor(R() * 3), r = rr(2.6, 4.6), h = rr(6, 12), yaw = R() * TAU;
      for (let q = 0; q < n; q++) { const x = p.x + Math.cos(yaw) * q * (r * 2 + 1), z = p.z + Math.sin(yaw) * q * (r * 2 + 1); if (dTrack(x, z) < railT(s) + 9) break; emitAt(tankPart(r, h, R), x, y, z, yaw + 1.2, { uo: R(), vo: R(), tint: 0.9 + R() * 0.15 }); occ.push({ x, z, hx: r * 0.8, hz: r * 0.8, c: 1, s: 0, top: y + h }); }
    } else if (kind === 'block') {
      const w = rr(7, 15), d = rr(6, 11), h = rr(4.5, 11), yaw = p.h + (R() < 0.5 ? 0 : Math.PI / 2);
      emitAt(megaPart(w, d, h, R, { t: 5, small: true, lite }), p.x, y, p.z, yaw, { tint: 0.95 + R() * 0.1 }); occ.push({ x: p.x, z: p.z, hx: w / 2, hz: d / 2, c: Math.cos(yaw), s: Math.sin(yaw), top: y + h });
    } else for (const [name, dx] of [['generator', 0], ['fuel_tank', 4.5], ['pipe_valve', -3.4]]) await put(name, s, p.x + Math.cos(p.h) * dx, p.z - Math.sin(p.h) * dx, p.h + Math.PI / 2, 1, { y: g0, range: 420 });
  }

  mark('yards');
  // ---- the megastructure that walls the trench in: blocks stepped up the slopes and standing on the rim
  const SP = lite ? 62 : rich ? 44 : 50, Yb = tr.bounds.minY; let nBlk = 0;
  for (let gz = terrain.oz + 24; gz < terrain.oz + terrain.sz - 24; gz += SP) for (let gx = terrain.ox + 24; gx < terrain.ox + terrain.sx - 24; gx += SP) {
    const x = gx + (R() - 0.5) * SP * 0.5, z = gz + (R() - 0.5) * SP * 0.5, pj = tr.project(x, z, -1, _pr), d = pj.d; if (d < 68 || d > 380) continue;
    const hT = gy(x, z), rise = hT - tr.y(pj.s);
    if (rise < 3 && (d < 84 || R() > 0.3)) continue;
    if (hangars.some((q) => Math.hypot(q.x - x, q.z - z) < 50) || yard.some((q) => Math.hypot(q.x - x, q.z - z) < 36)) continue;
    const kq = R(), kind = kq < 0.22 ? 'tower' : kq < 0.42 ? 'plat' : 'slab', ks = kind === 'tower' ? 0.6 : 1, w = rr(28, 58) * ks, dp = rr(28, 58) * ks; let lo = hT;
    for (const [ax, az] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) lo = Math.min(lo, gy(x + ax * w / 2, z + az * dp / 2));
    const up = (rise < 3 ? rr(14, 46) : rise > 140 ? rr(12, 60) * (R() < 0.14 ? 2.2 : 1) : rr(9, 40)) * (kind === 'tower' ? 1.9 : kind === 'plat' ? 0.5 : 1), base = lo - 3, h = hT + up - base;
    emitAt(megaPart(w, dp, h, R, { lite: lite || d > 300, vis: up + (hT - lo) * 0.7, kind }), x, base, z, 0, { tint: 0.92 + R() * 0.14 });
    occ.push({ x, z, hx: w / 2, hz: dp / 2, c: 1, s: 0, top: base + h }); nBlk++;
  }

  mark('blocks');
  W.build(level.root, mats);
  const nShadow = bakeShadows(level, occ);
  const band = buildRing(level, R); buildPlanet(level, band.userData.axis); if (!lite) { buildTraffic(level, R); buildVents(level, vents); }
  level.ringStats = { tris: W.tris, draws: W.draws, modules: nMod, blocks: nBlk, gantries: nG, pipeBridges: nPB, hangars: nH, yards: yard.length, tunnels: tunnels.length, shadowQuads: nShadow, loop, cat, hangarS: hangars.map((q) => Math.round(q.s - sLine)), vents: vents.length, tunnelS: tunnels.map((q) => Math.round(q[0] - sLine)) };
}
const _pr = {};

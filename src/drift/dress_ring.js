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

const _pr = {};
const SKY_SUN = new THREE.Vector3(0.06, 0.15, 0.987).normalize();     // the sun, fixed in space: close to the ring's axis, out past the open rim
const SKY_PLANET = new THREE.Vector3(-0.34, 0.2, 0.92).normalize();   // a gas giant, a little further off the axis (it wheels round the window over a lap)
const HUB_R = 95, HUB_L = 170;                                         // hub radius and half length (on the ring's axis)

// one strip mesh: an (nu+1) x (nv+1) grid, f(u, v) -> [x, y, z, nx, ny, nz, tu, tv, r, g, b]
function gridGeo(nu, nv, f) {
  const pos = [], nrm = [], uv = [], col = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i / nu, j / nv, i, j); pos.push(q[0], q[1], q[2]); nrm.push(q[3], q[4], q[5]); uv.push(q[6], q[7]); col.push(q[8] ?? 1, q[9] ?? 1, q[10] ?? 1); }
  // winding: the first quad's face normal against the given normal
  const P = (k) => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]], a = P(0), b = P(1), c = P(nu + 1);
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const fn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], flip = fn[0] * nrm[0] + fn[1] * nrm[1] + fn[2] * nrm[2] < 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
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
  { let wMax = 0; for (let i = 0; i < road.n; i++) wMax = Math.max(wMax, road.rw[i]); road.deckEdge(0, tr.length + 400, wMax + (road.railOff || 0.6) + 0.15); }
  const iA = Math.round(tr.s0 / ds), NL = tr.lapN, X0 = tr.px[iA] - 40;   // the floor's strips start a little behind the lap's first sample
  const railT = (s) => tr.val('rw', s) + (def.road.railOffset ?? 0.6);
  const dTrack = (x, z) => tr.project(x, z, -1, _pr).d;
  const tagSpan = (name) => { const g = (tr.tags || []).find((t) => t.tag === name); return g ? [g.s0, g.s1] : null; };
  const sOfX = (x) => { let best = 0, bd = 1e18; for (let i = iA; i < iA + NL; i += 2) { const d = Math.abs(tr.px[i] - x); if (d < bd) { bd = d; best = i * ds; } } return best; };   // (first match: only for x crossed once)
  const yaw = (h) => [Math.sin(h), Math.cos(h)];

  // ---------------------------------------------------------------- the bend: on for this map's scene only
  setBend(true, RAD, Y0); level.farPlane = 7000;
  terrain.mesh.visible = false;                                                         // the floor below is the ground; the baked terrain only answers height queries
  const sc = level.scene, b0 = sc.onBeforeRender, a0 = sc.onAfterRender;
  sc.onBeforeRender = function (...a) { BEND.w = 1; return b0.apply(this, a); };       // the garage scene and the menus' other scenes stay flat
  sc.onAfterRender = function (...a) { const r = a0.apply(this, a); BEND.w = 0; return r; };
  const d0 = level.dispose; level.dispose = function () { sc.onBeforeRender = b0; sc.onAfterRender = a0; level.dispose = d0; setBend(false); if (envMine && envMine.dispose) envMine.dispose(); level.sky.mesh.rotation.set(0, 0, 0); level.sky.mesh.updateMatrixWorld(); return d0.apply(this, arguments); };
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
  let grassM = null; try { grassM = macro(await A.texMaterial('grass', { vertexColors: true, envMapIntensity: 0.4 }), 0.42, 0.15); grassM.name = 'ring:lawn'; } catch (e) { /* the habitat keeps the deck */ }
  let floorM = null, darkM = null, deckM = null;
  try { floorM = macro(await A.texMaterial('ringdeck', { vertexColors: true, envMapIntensity: 0.7 }), 0.38, 0.3); floorM.name = 'ring:floor'; } catch (e) { floorM = plateMat(1); }
  if (!floorM) floorM = hull.clone(); floorM.name = 'ring:floor';
  try { darkM = await A.texMaterial('metal_rail', { color: 0x80858e, metalness: 0.85, vertexColors: true }); } catch (e) { /* below */ }
  if (!darkM) darkM = new THREE.MeshStandardMaterial({ color: 0x565b64, roughness: 0.45, metalness: 0.85, vertexColors: true }); darkM.userData.cast = true;
  try { deckM = await A.texMaterial('deck', { color: 0xb8bcc4, vertexColors: true }); } catch (e) { deckM = darkM; }
  const trim = new THREE.MeshStandardMaterial({ map: TR.map, emissiveMap: TR.emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.9, alphaTest: 0.5, roughness: 0.62, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); trim.name = 'ring:trim';
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); glow.name = 'ring:glow';
  const blink = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); blink.name = 'ring:blink';
  const screen = new THREE.MeshBasicMaterial({ map: TX.chev, color: new THREE.Color(2.4, 2.4, 2.4), toneMapped: false }); screen.name = 'ring:screen';
  let pathM = null; try { pathM = macro(await A.texMaterial('gravel_pale', { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 0.2, 0.1); } catch (e) { pathM = floorM; }
  // [ring5] the park's paving, clipped hedges and plain painted bits (flower beds, umbrellas)
  let paveM = null; try { paveM = macro(await A.texMaterial('sidewalk', { vertexColors: true, envMapIntensity: 0.6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 }), 0.16, 0.12); } catch (e) { paveM = pathM; } paveM.name = 'ring:pave';
  let hedgeM = null; try { hedgeM = await A.texMaterial('karst_moss', { vertexColors: true, envMapIntensity: 0.3 }); } catch (e) { hedgeM = grassM || floorM; } hedgeM.name = 'ring:hedge'; hedgeM.userData.cast = true;
  const plainM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }); plainM.name = 'ring:plain';
  const lampSpots = [], wallMods = [], wallMods2 = [], wallMods3 = [], lawnCh = [];   // [ring5] lawnCh: floor chunks (P / 40) that are park
  const isPark = (x) => lawnCh.includes(((Math.floor((x - X0) / (P / 40)) % 40) + 40) % 40);
  const water = new THREE.MeshStandardMaterial({ color: 0x18242c, roughness: 0.03, metalness: 0.3, envMapIntensity: 2.2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); water.name = 'ring:water';
  const glass = new THREE.MeshStandardMaterial({ color: 0xa8c4e4, transparent: true, opacity: 0.07, roughness: 0.03, metalness: 0.4, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 0.7 }); glass.name = 'ring:glass';
  const pool = new THREE.MeshBasicMaterial({ map: TX.pool || (TX.pool = poolTex()), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); pool.name = 'ring:pool';
  const LB = lapBoard(level), mats = { hull, dark: darkM, trim, glow, blink, screen, lap: LB.mat, pave: paveM, hedge: hedgeM, plain: plainM, water, pool };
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
    else { let best = -1; for (let zz = -150; zz <= 150; zz += 6) { const d = dTrack(x, zz); if (d > best) { best = d; z = zz; } } }
    spokes.push({ x, z, r: near ? Math.max(8, near.r - railT(near.s) - 4.5) : 15, hair: !!near });
  }
  level.ringSpokes = spokes;

  const sLine = road.sLine, lapF = (s) => ((s - sLine) % tr.lapLength + tr.lapLength) % tr.lapLength;
  const span = (a, b) => { const A0 = tagSpan(a), B0 = tagSpan(b); return A0 && B0 ? [A0[0], B0[0]] : null; };
  const zones = { dock: span('dock', 'glass'), glass: span('glass', 'spoke1'), habitat: span('habitat', 'deck'), deck: span('deck', 'spoke2'), reactor: span('reactor', 'pit2') };
  const zoneOf = (x) => { const s = sOfX(x); for (const k in zones) { const z = zones[k]; if (z && s >= z[0] && s <= z[1]) return k; } return 'misc'; };
  // ---------------------------------------------------------------- the floor
  {
    const NCH = 40, CL = P / NCH, NU = 24, zs = [ZW]; for (let z = ZW + 10; z < ZO - 5; z += 22) zs.push(z); zs.push(ZO, ZO + 16);   // (the deck runs on under the outer frame)
    const TU = Math.round(P / 16), TG = Math.round(P / 7), lanes = [-150, -60, 60, 150];
    for (let c = 0; c < NCH; c++) {
      const xc = X0 + (c + 0.5) * CL, zn = zoneOf(xc), lawn = grassM && (zn === 'habitat' || zn === 'deck');   // the habitat is a park: lawn from wall to glass
      if (lawn) { lawnCh.push(c); continue; }                                            // [ring5] the park's ground is laid out below (relief, paths, plazas)
      const g = gridGeo(NU, zs.length - 1, (u, v, i, j) => {
        const x = X0 + (c + u) * CL, z = zs[j], px = Math.floor((x - X0) / (P / 314)), pz = Math.floor((z - ZW) / 24);
        let k = 0.6 + 0.1 * hash(px * 7.1 + pz * 13.7) + 0.06 * hash(px * 0.37 + pz * 3.1);
        if (z < ZW + 18 || z > ZO - 14) k *= 0.7;                                         // the gutters at the walls
        return [x, Y0 - 0.14, z, 0, 1, 0, (c + u) * TU / NCH, (z - ZW) / 16, k, k, k * 1.03];
      });
      add(g, floorM, 'ring:floor', { receive: true });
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
    for (const l of lanes) for (let x = X0 + 12; x < X0 + P; x += 25) if (dTrack(x, l) > 12 && !(Math.abs(l) < 100 && isPark(x))) emitAt(floorLightPart(l > 0 ? CY : AM), x, Y0 - 0.13, l, 0);
  }

  // ---------------------------------------------------------------- the closed wall (-z) and the open rim (+z)
  {
    const NCH = 60, CL = P / NCH, NU = 8, HW = 210, rib = P / 120;
    // sheer wall: hull plating, the texture's tiles kept square at every height (the wall is an annulus: it narrows going up)
    for (let c = 0; c < NCH; c++) {
      const hs = [0, 14, 28, 42, 70, 110, 150, 190, HW];
      const g = gridGeo(NU, hs.length - 1, (u, v, i, j) => { const x = X0 + (c + u) * CL, h = hs[j], k = 0.82 - 0.2 * (h / HW) + 0.08 * hash(Math.floor(x / 31.4) + j * 3.3); return [x, Y0 + h, ZW, 0, 0, 1, (x - X0) / 8 * (RAD - h) / RAD, h / 8, k, k, k * 1.04]; });
      add(g, hull, 'ring:wall', { cast: false });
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
      emitAt(T1[k % 4], x, Y0, ZW, 0, { tint: 0.9 + 0.2 * R() }); emitAt(T2[k % 2], x, Y0, ZW, 0); emitAt(T3, x, Y0, ZW, 0);
      emitAt(ribP, x, Y0, ZW, 0); emitAt(bay, x, Y0, ZW, 0); emitAt(balc[k % balc.length], x, Y0, ZW, 0); emitAt(crown, x, Y0, ZW, 0); if (k % 7 === 3) emitAt(gcrane, x + rib * (0.25 + 0.5 * hash(k)), Y0, ZW, 0);   // [ring5]
      { const xm = x + rib / 2 + (R() - 0.5) * 6, f = Math.PI / 2 + (R() < 0.5 ? 0 : Math.PI), r = R();   // the terraces' homes and offices: a different stack per bay
        if (r < 0.45) for (const [lv, dz] of [[13, 8], [27, 6.5], [41, 5]]) wallMods.push([xm, Y0 + lv, ZW + dz, f, 1]);
        else if (r < 0.75) { wallMods2.push([xm, Y0 + 13, ZW + 7.5, f, [0.42, 0.75, 0.95]]); wallMods.push([xm + (R() - 0.5) * 10, Y0 + 31, ZW + 5, f, 1]); }
        else wallMods3.push([xm, Y0 + 13, ZW + 7.5, f, [0.4, 0.62, 0.9]]); }
    }
    // the open rim: a parapet, then glass in a frame up to HG
    const HG = 150, mul = P / 240, rimP = new Part(), mulP = new Part();
    rimP.cbox('hull', 0, 0, -4, mul, 5.5, 0, 0.25, { col: tone(0.62), t: 6 }); rimP.box('glow', 0.4, 5.0, -4.15, mul - 0.4, 5.25, -4.0, { col: CY, skip: '' }); rimP.cbox('dark', 0, 5.5, -1.2, mul, 6.3, 0.6, 0.1, { col: tone(0.45) });
    // [ring2] (visual pass) deep mullions (1.6 x 5 m, set back from the glass) and transoms; outside the glass, every second
    // mullion carries an outer rib 14 m out with cross-bracing: the frame that holds the window against the air inside
    mulP.cbox('dark', -0.8, 5.5, -4.6, 0.8, HG, 0.6, 0.2, { col: tone(0.46) }); mulP.box('glow', -0.12, 8, -4.65, 0.12, HG - 4, -4.6, { col: CY.map((v) => v * 0.5), skip: '' });
    for (const h of [40, 75, 110]) mulP.cbox('dark', 0.8, h - 0.7, -2.2, mul - 0.8, h + 0.7, 0.4, 0.1, { col: tone(0.48) });
    const outP = new Part(); outP.cbox('dark', -1.4, 0, 2, 1.4, HG + 6, 14, 0.4, { col: tone(0.36) });
    for (let y = 10; y < HG - 20; y += 34) { outP.tube('dark', [0, y, 8], [mul * 2, y + 34, 8], 0.55, { m: 6, col: tone(0.4) }); outP.tube('dark', [0, y + 34, 8], [mul * 2, y, 8], 0.55, { m: 6, col: tone(0.4) }); }
    outP.box('blink', -0.6, HG + 6, 7, 0.6, HG + 7, 9, { col: RD, skip: '' });
    mulP.cbox('dark', -1.2, HG - 2, -1.5, mul + 1.2, HG + 1.5, 1.5, 0.3, { col: tone(0.42) }); mulP.box('blink', -0.5, HG + 1.5, -0.5, 0.5, HG + 2.3, 0.5, { col: RD, skip: '' });
    for (let k = 0; k < 240; k++) { const x = X0 + k * mul; emitAt(rimP, x, Y0, ZO, 0); emitAt(mulP, x, Y0, ZO, 0); if (k % 2 === 0) emitAt(outP, x, Y0, ZO, 0); }
    for (let c = 0; c < 24; c++) {
      const g = gridGeo(10, 2, (u, v) => { const x = X0 + (c + u) * P / 24, h = 6 + v * (HG - 8); return [x, Y0 + h, ZO + 0.2, 0, 0, -1, u, v]; });
      const m = add(g, glass, 'ring:glass'); m.renderOrder = 2;
    }
  }

  // ---------------------------------------------------------------- the hub on the ring's axis, and the spokes
  {
    const hH = RAD - HUB_R, NCH = 24;
    for (let c = 0; c < NCH; c++) {
      const g = gridGeo(32, 6, (u, v) => { const x = X0 + (c + u) * P / NCH, z = -HUB_L + v * 2 * HUB_L, k = 0.75 + 0.15 * hash(Math.floor(z / 40) * 5.1 + c); return [x, Y0 + hH, z, 0, -1, 0, (c + u) * 2 * Math.PI * HUB_R / NCH / 10, z / 10, k, k, k]; });
      add(g, hull, 'ring:hub');
      for (const sz of [-1, 1]) {
        const g2 = gridGeo(32, 4, (u, v) => { const x = X0 + (c + u) * P / NCH, h = hH + v * (HUB_R - 2); return [x, Y0 + h, sz * HUB_L, 0, 0, sz, (c + u) * 4, v * 4, 0.6, 0.6, 0.62]; });
        add(g2, hull, 'ring:hubcap');
      }
    }
    const HB = new Part(); for (const z of [-150, -90, -30, 30, 90, 150]) HB.box('glow', 0, -0.4, z - 1.2, P / 48, 0, z + 1.2, { col: z % 60 ? WH : CY, skip: '+y' });
    for (let k = 0; k < 48; k++) W.emit(HB, frame(X0 + k * P / 48, Y0 + hH, 0, 1, 0));
    // spokes: tubes from the floor to the hub, their width pre-stretched along x so the bend draws them straight-sided
    const SN = 20, levels = [0, 4, 10, 18, 30, 60, 120, 220, 340, 480, 620, 760, 880, 980, 1060, hH];
    for (const S of spokes) {
      const rad = (h) => (h < 30 ? S.r * (1 + 0.2 * Math.pow(1 - h / 30, 2)) : S.r) * 0.92;
      const g = gridGeo(SN, levels.length - 1, (u, v, i, j) => {
        const a = u * TAU, h = levels[j], r = rad(h), st = RAD / (RAD - h), c = Math.cos(a), s = Math.sin(a), k = 0.82 + 0.1 * ((i % 4) === 0 ? -1 : 0);
        return [S.x + c * r * st, Y0 + h, S.z + s * r, c, 0, s, u * TAU * r / 8, h / 8, k, k, k * 1.02];
      });
      add(g, hull, 'ring:spoke', { cast: true });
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
    W.emit(B, frame(xb, Y0, zr, 1, 0));
    // the tunnel's own lining follows the road exactly (its walls stand just behind the rails)
    const s0 = sm - TB / 2 - 1, s1 = sm + TB / 2 + 1, n = Math.ceil((s1 - s0) / 2);
    for (const side of [-1, 1]) {
      const g = gridGeo(n, 3, (u, v, i, j) => { const s = s0 + u * (s1 - s0), t = side * (railT(s) + 0.35), p = tr.point(s, t), h = [0, 1.1, HT, HT + 1.6][j], hh = tr.heading(s), nx = Math.cos(hh) * side, nz = -Math.sin(hh) * side; return [p.x, tr.y(s) + h, p.z, nx, 0, nz, s / 4, h / 4, 0.7, 0.7, 0.72]; });
      add(g, hull, 'ring:tunnelwall', { cast: true });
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
        add(g, hull, 'ring:fascia', { cast: true });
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

  // ---------------------------------------------------------------- districts
  // a free spot beside the road: clear of every leg by `need` metres plus the footprint, on the floor, off the spoke feet and bulkheads
  const free = (x, z, foot, need = 6) => z - foot > ZW + 42 && z + foot < ZO - 10 && !inBulk(x, foot) && !nearSpoke(x, z, foot) && dTrack(x, z) > 8 + need + foot;
  const towerP = [], tankP = [];
  // habitat: towers of lit windows, low blocks, trees in planters
  const towerSpots = [], treeSpots = [], tankSpots = [], craneSpots = [], boxSpots = [], propTowers = [], libSpots = [], moundSpots = [], pondSpots = [], padSpots = [];
  const TOWERS = [['tower_glass', 61, 44], ['tower_ribbed', 70, 43], ['tower_slim', 67, 51], ['tower_dark', 68, 59], ['tower_blue', 60, 51], ['bld_off11', 56, 40], ['bld_off7', 43, 43], ['bld_off6', 32, 33], ['bld_hotel', 68, 45], ['bld_gridtower', 61, 97]];
  for (let x = X0; x < X0 + P; x += 9) {
    const zn = zoneOf(x);
    for (let k = 0, nk = zn === 'habitat' || zn === 'deck' ? 6 : 3; k < nk; k++) {
      const z = rr(ZW + 30, ZO - 20), r = R();
      if (zn === 'habitat' || zn === 'deck') {
        if (r < 0.06) { const T = TOWERS[Math.floor(R() * TOWERS.length)], fr = Math.hypot(T[1], T[2]) / 2; if (free(x, z, fr + 2, 4)) propTowers.push([x, z, fr, T[0]]); }
        else if (r < 0.09) { const k = Math.floor(R() * 3); if (free(x, z, [22, 26, 21][k], 4)) libSpots.push([x, z, [22, 26, 21][k], ['grid_block', 'stepped_midrise', 'strip_office'][k]]); }   // low-rise blocks between the towers
        else if (r < 0.1) { const rad = rr(20, 42); if (free(x, z, rad + 3, 6)) moundSpots.push([x, z, rad]); }
        else if (r < 0.103) { if (free(x, z, 34, 8)) pondSpots.push([x, z, rr(22, 30)]); }
        else if (r < 0.62 && hash(Math.floor(x / 60) * 3.1 + Math.floor(z / 60) * 7.7) > 0.3) { if (free(x, z, 3, 2)) treeSpots.push([x, z]); }   // groves, not an orchard
      } else if (zn === 'reactor' || zn === 'misc') {
        if (r < 0.012) { if (free(x, z, 26, 6)) craneSpots.push([x, z, 26, 'cool']); }
        else if (r < 0.05) { const rad = rr(6, 14); if (free(x, z, rad + 2, 4)) tankSpots.push([x, z, rad]); }
        else if (r < 0.065) { if (free(x, z, 36, 5)) libSpots.push([x, z, 36, 'factory_plant']); }                  // works buildings (library model)
        else if (r < 0.07) { if (free(x, z, 9, 3)) libSpots.push([x, z, 9, 'water_tower']); }
        else if (r < 0.075) { if (free(x, z, 5, 3)) craneSpots.push([x, z, 5, 'stack']); }
        else if (r < 0.095) { if (free(x, z, 6, 3)) craneSpots.push([x, z, 6, 'rad']); }
      } else if (zn === 'dock') {
        if (r < 0.05) { if (free(x, z, 64, 6)) craneSpots.push([x, z, 64, 'ship']); }
        else if (r < 0.22) { if (free(x, z, 24, 4)) boxSpots.push([x, z]); }
      } else if (zn === 'glass') {
        if (r < 0.08 && z > 120) { if (free(x, z, 2, 3)) treeSpots.push([x, z]); }
        else if (r < 0.1 && z < 110) { if (free(x, z, 40, 6)) padSpots.push([x, z]); }                                      // shuttle pads and hangars
      }
    }
  }
  // keep spots apart
  const thin = (list, d) => { const out = []; for (const p of list) if (!out.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < d + (p[2] || 0) + (q[2] || 0))) out.push(p); return out; };
  for (const [x, z, w, d, h, kind] of thin(towerSpots, 14)) emitAt(megaPart(w, d, h, R, { kind: kind || (h > 70 ? 'tower' : null), lite }), x, Y0, z, R() < 0.5 ? 0 : Math.PI / 2);
  for (const [x, z, r] of thin(tankSpots, 8)) emitAt(tankPart(r, rr(8, 22), R), x, Y0, z, R() * TAU);
  const shipList = [];
  for (const [x, z, r, kind] of thin(craneSpots, 10)) {
    if (kind === 'ship') { const h = R() < 0.5 ? 0 : Math.PI; W.emit(cradlePart(), frame(x, Y0, z, Math.cos(h), Math.sin(h))); shipList.push([x, Y0 + 5.4, z, h + Math.PI / 2, 0.82]); }   // a 127 m warship-turned-freighter (library model) on its cradles
    else if (kind === 'stack') emitAt(stackPart(R), x, Y0, z, R() * TAU);
    else if (kind === 'cool') emitAt(coolerPart(R), x, Y0, z, R() * TAU);
    else emitAt(radiatorPart(R), x, Y0, z, R() * TAU);
  }
  // [ring5] the destroyers' library paint is a dark navy grey with no specular at all (KHR_materials_specular 0, roughness 1):
  // under the station's light they read as black cut-outs. Lighter, satin paint that takes the interior's reflections, and a
  // little of their own texture as glow (floodlit hulls)
  await ringInstances(level, root, 'navy_destroyer', shipList, { glow: 0.3, glowColor: 0xe8eef6, mat: (m) => { m.color.setScalar(2.5); m.roughness = 0.55; m.metalness = 0.25; if ('specularIntensity' in m) m.specularIntensity = 0.6; m.envMapIntensity = 1.3; } });
  // library models: low-rise blocks in the park, works buildings and water towers at the reactor
  { const byKind = {}; for (const [x, z, fr, name] of thin(libSpots, 8)) { const yw = R() < 0.5 ? 0 : Math.PI / 2; if (isPark(x)) continue; (byKind[name] || (byKind[name] = [])).push([x, Y0 - 0.05, z, yw, name === 'water_tower' ? 1.6 : name === 'factory_plant' ? 0.8 : 1]); }   // [ring5] the park's own layout replaces its scattered blocks
    for (const name in byKind) await ringInstances(level, root, name, byKind[name], { glow: 0, bucket: 1200 }); }
  // shuttle pads: a lit landing square, a hangar behind it, a turboprop shuttle on the pad
  { const pads = thin(padSpots, 30), hang = [], ships = [];
    for (const [x, z] of pads) {
      const h = R() < 0.5 ? 0 : Math.PI, PD = new Part();
      PD.box('dark', -18, -0.12, -18, 18, -0.02, 18, { col: tone(0.3), skip: '-y' });
      for (const [a0, a1, b0, b1] of [[-17, 17, -17, -16.5], [-17, 17, 16.5, 17], [-17, -16.5, -17, 17], [16.5, 17, -17, 17]]) PD.box('glow', a0, -0.02, b0, a1, 0.0, b1, { col: [2.2, 1.6, 0.4], skip: '-y' });
      for (let q = 0; q < 16; q++) { const a = q * TAU / 16; PD.box('glow', Math.cos(a) * 11 - 0.3, -0.02, Math.sin(a) * 11 - 0.3, Math.cos(a) * 11 + 0.3, 0.02, Math.sin(a) * 11 + 0.3, { col: CY, skip: '-y' }); }
      W.emit(PD, frame(x, Y0, z, 1, 0));
      ships.push([x, Y0 + 0.05, z, h + R() * 0.6 - 0.3, 1]); hang.push([x - Math.cos(h) * 50, Y0 - 0.05, z, h + Math.PI / 2, 1]);
    }
    await ringInstances(level, root, 'turboprop', ships, { cast: false }); await ringInstances(level, root, 'hangar_arch', hang, { cast: false }); level.ringPads = pads.length; }
  // ================================================================ [ring5] the habitat as a designed city park
  // The park chunks (lawnCh) are laid out rather than scattered: the two service roads are its streets (paved sidewalks,
  // curbs, lamps, street trees in pits), the towers stand in rows along them on paved forecourts with a lit street level
  // (storefronts, canopies, signs, planters, cafe umbrellas, bollards); between the streets the lawn rolls (mounds and a low
  // swell, flat wherever something is built) and carries meandering gravel paths, cross paths, two paved promenades (canal
  // and window), fountain plazas ringed by flower beds, ponds, clipped hedges and dense groves with an understorey. All of
  // it stays behind the race road's barriers (clear of its centre line by 10 m or more): nothing here can be driven into.
  const parkBenches = [], parkTrees = [], parkShrubs = [], parkTowers = [], parkLamps = [], streetLamps = [], planters = [], bollards = [], bins = [];
  {
    let seed = 0x5a17e5;
    const R5 = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const r5 = (a, b) => a + (b - a) * R5(), sst = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const wrapD = (dx) => ((dx % P) + P * 1.5) % P - P / 2;
    // distance grids on a 4 m lattice over the whole floor (periodic in x): to the road's centre line, and to anything flat
    const G4 = 4, GNX = Math.ceil(P / G4), GNZ = Math.ceil((ZO + 24 - ZW) / G4) + 1;
    const gridNew = (v) => new Float32Array(GNX * GNZ).fill(v);
    const splat = (G, x, z, r0, reach) => {   // min-distance of a disc (centre, radius r0) into the grid out to `reach`
      const i0 = Math.floor((x - X0 - r0 - reach) / G4), i1 = Math.ceil((x - X0 + r0 + reach) / G4), j0 = Math.max(0, Math.floor((z - ZW - r0 - reach) / G4)), j1 = Math.min(GNZ - 1, Math.ceil((z - ZW + r0 + reach) / G4));
      for (let i = i0; i <= i1; i++) { const ii = ((i % GNX) + GNX) % GNX, gx = X0 + i * G4; for (let j = j0; j <= j1; j++) { const d = Math.hypot(gx - x, ZW + j * G4 - z) - r0, k = ii * GNZ + j; if (d < G[k]) G[k] = d; } }
    };
    const samp = (G, x, z) => {
      const fx = (((x - X0) % P) + P) % P / G4, fz = Math.min(GNZ - 1.001, Math.max(0, (z - ZW) / G4)), i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, i1 = (i + 1) % GNX;
      return (G[i * GNZ + j] * (1 - a) + G[i1 * GNZ + j] * a) * (1 - b) + (G[i * GNZ + j + 1] * (1 - a) + G[i1 * GNZ + j + 1] * a) * b;
    };
    const RD = gridNew(80); for (let i = iA; i < iA + NL; i++) splat(RD, tr.px[i], tr.pz[i], 0, 60);
    const dRoad = (x, z) => samp(RD, x, z);
    const FL = gridNew(60), dFlat = (x, z) => Math.min(samp(FL, x, z), Math.abs(Math.abs(z) - 150) - 9.5);
    const rects = [];   // flat, built-on rectangles [x0, z0, x1, z1] (tower forecourts)
    const inRect = (x, z, pad) => rects.some((q) => wrapD(x - (q[0] + q[2]) / 2) > -(q[2] - q[0]) / 2 - pad && wrapD(x - (q[0] + q[2]) / 2) < (q[2] - q[0]) / 2 + pad && z > q[1] - pad && z < q[3] + pad);
    // the park's stretches along x (contiguous lawn chunks)
    const CLc = P / 40, chs = [...lawnCh].sort((a, b) => a - b), runs = [];
    for (const c of chs) { const L = runs[runs.length - 1]; if (L && L[1] === c - 1) L[1] = c; else runs.push([c, c]); }
    const spans = runs.map(([a, b]) => [X0 + a * CLc, X0 + (b + 1) * CLc]);
    const okRoad = (x, z, need) => dRoad(x, z) > need && !inBulk(x, 6) && !nearSpoke(x, z, 4);
    const clearRect = (q, need) => { for (let x = q[0]; x <= q[2] + 0.1; x += 4) for (let z = q[1]; z <= q[3] + 0.1; z += 4) if (!okRoad(Math.min(x, q[2]), Math.min(z, q[3]), need)) return false; return true; };   // the whole forecourt stays behind the barriers

    // ---- towers in rows along both sides of both streets, on paved forecourts
    const TW5 = [['tower_glass', 61, 44, 3], ['tower_ribbed', 70, 43, 2], ['tower_slim', 67, 51, 2], ['tower_dark', 60, 52, 2], ['tower_blue', 60, 51, 1], ['bld_off11', 56, 40, 3], ['bld_off7', 43, 43, 2], ['bld_off6', 32, 33, 2], ['bld_hotel', 68, 45, 2], ['bld_gridtower', 61, 97, 1]];
    const twTot = TW5.reduce((a, t) => a + t[3], 0), pickTw = () => { let r = R5() * twTot; for (const t of TW5) { r -= t[3]; if (r <= 0) return t; } return TW5[0]; };
    const SWO = 9.5, FC = 10;   // sidewalk outer edge (from the street's centre line), forecourt depth
    for (const [xa, xb] of spans) for (const l of [-150, 150]) for (const sg of [-1, 1]) {
      for (let x = xa + r5(5, 40); x < xb - 30;) {
        const T = pickTw(), rot = R5() < 0.5, fw = rot ? T[2] : T[1], fd = rot ? T[1] : T[2];
        const cx = x + fw / 2, cz = l + sg * (SWO + FC + fd / 2), q = [cx - fw / 2 - FC, cz - fd / 2 - FC, cx + fw / 2 + FC, cz + fd / 2 + FC];
        const fits = cz - fd / 2 > ZW + 50 && cz + fd / 2 < ZO - 26 && q[2] < xb && [[q[0], q[1]], [q[2], q[1]], [q[0], q[3]], [q[2], q[3]], [cx, cz], [cx, q[1]], [cx, q[3]], [q[0], cz], [q[2], cz]].every(([a, b]) => okRoad(a, b, 12)) && !inRect(cx, cz, Math.max(fw, fd) / 2 + 12) && clearRect(q, 8);
        if (fits && (parkTowers.length < (lite ? 28 : 46))) { parkTowers.push({ name: T[0], x: cx, z: cz, fw, fd, yaw: rot ? Math.PI / 2 : 0, front: -sg }); rects.push(q); x += fw + r5(24, 70); }
        else x += r5(14, 30);
      }
    }
    for (const q of rects) for (let x = q[0]; x <= q[2]; x += 6) for (let z = q[1]; z <= q[3]; z += 6) splat(FL, x, z, 3, 26);

    // ---- paths: meandering ones down the park, cross paths street to street, promenades by the canal and the window
    const paths = [];   // { pts: [[x, z], ...], w, pave }
    const addPath = (pts, w, pave) => {   // cut where the road (or a forecourt, a spoke, a bulkhead) is in the way; keep the runs
      let cur = [];
      const flush = () => { if (cur.length > 6) paths.push({ pts: cur, w, pave }); cur = []; };
      for (const p of pts) { if (okRoad(p[0], p[1], w / 2 + 9) && !inRect(p[0], p[1], w / 2 + 1)) cur.push(p); else flush(); }
      flush();
    };
    for (const [xa, xb] of spans) {
      for (const [zc, A, lam] of [[-75, 30, r5(330, 430)], [72, 26, r5(300, 400)]]) { const ph = R5() * TAU, pts = []; for (let x = xa + 8; x < xb - 8; x += 3) pts.push([x, zc + A * Math.sin((x - xa) / lam * TAU + ph) + 6 * Math.sin((x - xa) / 97 + ph * 2)]); addPath(pts, 3.6, false); }
      for (let x0 = xa + r5(60, 120); x0 < xb - 40; x0 += r5(150, 230)) { const B = r5(-22, 22), pts = []; for (let z = -140; z <= 140; z += 3) pts.push([x0 + B * Math.sin((z + 140) / 280 * Math.PI), z]); addPath(pts, 3.2, false); }
      for (const [zc, w] of [[ZW + 52, 6], [ZO - 16, 6.5]]) { const pts = []; for (let x = xa + 4; x < xb - 4; x += 3) pts.push([x, zc]); addPath(pts, w, true); }
    }
    for (const pa of paths) for (let i = 0; i < pa.pts.length; i += 2) splat(FL, pa.pts[i][0], pa.pts[i][1], pa.w / 2, 24);
    // fountain plazas on the meandering paths, where there is room
    const plazas = [];
    for (const pa of paths) if (!pa.pave && pa.pts.length > 60) for (let i = 20; i < pa.pts.length - 20; i += 45 + (R5() * 30 | 0)) {
      const [x, z] = pa.pts[i]; if (okRoad(x, z, 30) && !inRect(x, z, 24) && !plazas.some((q) => Math.hypot(wrapD(q[0] - x), q[1] - z) < 100)) { plazas.push([x, z, r5(13, 17)]); splat(FL, x, z, plazas[plazas.length - 1][2], 26); }
    }
    // ponds in the open lawn
    const ponds = [];
    for (const [xa, xb] of spans) for (let k = 0; k < 40 && ponds.length < 5; k++) {
      const x = r5(xa + 40, xb - 40), z = r5(-125, 125), rad = r5(20, 32);
      if (okRoad(x, z, rad + 22) && samp(FL, x, z) > rad + 6 && !ponds.some((q) => Math.hypot(wrapD(q[0] - x), q[1] - z) < q[2] + rad + 60)) { ponds.push([x, z, rad]); splat(FL, x, z, rad + 3, 24); }
    }
    // relief: mounds and a low swell, faded out near the road, the walls and anything flat
    const mounds = [];
    for (const [xa, xb] of spans) for (let k = 0; k < (xb - xa) / 60; k++) { const x = r5(xa, xb), z = r5(-215, 225), rad = r5(22, 50); if (okRoad(x, z, rad * 0.6 + 16)) mounds.push([x, z, rad, rad * r5(0.07, 0.13)]); }
    const HM = (x, z) => {
      const m = sst(14, 38, dRoad(x, z)) * sst(3, 16, dFlat(x, z)) * sst(ZW + 46, ZW + 66, z) * (1 - sst(ZO - 44, ZO - 26, z)); if (m <= 0) return 0;
      let h = 0.45 * Math.sin(x * 0.019 + 1.3) * Math.sin(z * 0.023 + 0.4) + 0.3 * Math.sin(x * 0.043 + z * 0.031 + 2.1) + 0.3;
      for (const [mx, mz, r, hh] of mounds) { const dx = wrapD(x - mx), dz = z - mz; if (Math.abs(dx) < r * 2 && Math.abs(dz) < r * 2) h += hh * Math.exp(-(dx * dx + dz * dz) / (r * r)); }
      return Math.max(0, h) * m;
    };
    // groves: clusters of trees with shrubs, ferns and junipers under them; their ground darkens (leaf shade)
    const groves = [];
    for (const [xa, xb] of spans) for (let x = xa + r5(10, 30); x < xb; x += r5(24, 44)) for (let k = 0, nk = 1 + (R5() * 2.6 | 0); k < nk; k++) {
      const z = R5() < 0.72 ? r5(-132, 132) : R5() < 0.5 ? r5(ZW + 62, -166) : r5(166, ZO - 44), rad = r5(11, 24), gx = x + r5(-20, 20);
      if (okRoad(gx, z, 15) && samp(FL, gx, z) > 4 && !inRect(gx, z, 4)) groves.push([gx, z, rad]);
    }
    const shade = (x, z) => { let s = 0; for (const [gx, gz, r] of groves) { const dx = wrapD(x - gx), dz = z - gz; if (Math.abs(dx) < r + 8 && Math.abs(dz) < r + 8) s = Math.max(s, 1 - sst(r * 0.55, r + 7, Math.hypot(dx, dz))); } return s; };
    const TREES5 = [['oak_big', 2, 1.0, 1.5], ['oak', 1.6, 0.95, 1.4], ['city_oak_b', 2, 1.1, 1.6], ['city_lime', 2, 1.1, 1.5], ['birch_autumn', 1.4, 1.0, 1.4], ['city_oak', 1.5, 1.1, 1.5], ['pine_a', 0.5, 0.7, 1.0]];
    const trTot = TREES5.reduce((a, m) => a + m[1], 0), pickTree = () => { let r = R5() * trTot; for (const m of TREES5) { r -= m[1]; if (r <= 0) return m; } return TREES5[0]; };
    const cap = lite ? 220 : 560;
    for (const [gx, gz, rad] of groves) {
      const n = Math.round(rad * rad / 26), mine = [];
      for (let k = 0; k < n * 3 && mine.length < n && parkTrees.length < cap; k++) {
        const a = R5() * TAU, d = Math.sqrt(R5()) * rad, x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d;
        if (!okRoad(x, z, 11) || samp(FL, x, z) < 3 || inRect(x, z, 2) || mine.some((q) => Math.hypot(q[0] - x, q[1] - z) < 5.5)) continue;
        mine.push([x, z]); const m = pickTree(); parkTrees.push([m[0], x, z, R5() * TAU, r5(m[2], m[3]) * (d < rad * 0.5 ? 1.08 : 0.92)]);
      }
      for (let k = 0, nb = Math.round(rad * 0.9); k < nb; k++) {   // understorey: shrubs, junipers and ferns under the canopy, a fringe at the edge
        const a = R5() * TAU, d = Math.sqrt(R5()) * (rad + 3), x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d;
        if (!okRoad(x, z, 10) || samp(FL, x, z) < 2 || inRect(x, z, 1)) continue;
        const r = R5(); parkShrubs.push([r < 0.45 ? 'bush' : r < 0.62 ? 'juniper' : r < 0.85 ? 'fern' : 'flower_bush', x, z, R5() * TAU, r < 0.45 ? r5(1.2, 2.2) : r < 0.62 ? r5(0.7, 1.1) : r < 0.85 ? r5(2.2, 3.6) : r5(1.1, 1.8)]);
      }
    }
    // solitary specimen trees on the open lawn
    for (const [xa, xb] of spans) for (let k = 0; k < (xb - xa) / 45 && parkTrees.length < cap + 40; k++) { const x = r5(xa, xb), z = r5(-210, 225); if (okRoad(x, z, 14) && samp(FL, x, z) > 8 && !inRect(x, z, 4)) { const m = pickTree(); parkTrees.push([m[0], x, z, R5() * TAU, r5(m[2], m[3]) * 1.1]); } }

    // ---- the ground: lawn with relief, mowing stripes by the streets, dry patches, darker under the groves
    const vn = (x, z, s) => { const X = x / s, Z = z / s, i = Math.floor(X), j = Math.floor(Z), a = X - i, b = Z - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), h2 = (p, q) => hash(p * 17.3 + q * 131.7); return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; };
    const zr = []; for (let z = ZW; z < ZO + 16; z += 6) zr.push(z); zr.push(ZO + 16);
    const NUc = lite ? 36 : 64;
    for (const c of chs) {
      const g = gridGeo(NUc, zr.length - 1, (u, v, i, j) => {
        const x = X0 + (c + u) * CLc, z = zr[j], h = HM(x, z), e = 1.5, hx = (HM(x + e, z) - HM(x - e, z)) / (2 * e), hz = (HM(x, z + e) - HM(x, z - e)) / (2 * e), nl = Math.hypot(hx, 1, hz);
        const n1 = vn(x, z, 23), n2 = vn(x + 900, z, 71), df = dFlat(x, z), sh = shade(x, z);
        let k = 0.8 + 0.26 * n1, r = 0.9, gg = 1, b = 0.82;
        if (n2 > 0.62) { const t = Math.min(1, (n2 - 0.62) * 3); r += 0.16 * t; b -= 0.08 * t; }                     // dry, yellower patches
        const formal = 1 - sst(20, 46, df); k *= 1 + formal * ((Math.floor((x - X0) / 5.5) & 1) ? 0.07 : -0.05);          // mowing stripes near streets and plazas
        k *= 1 - 0.34 * sh; r *= 1 - 0.1 * sh; b *= 1 + 0.05 * sh; k *= 1 + 0.05 * Math.min(1, h / 3);                   // leaf shade under the groves, lighter crowns
        return [x, Y0 - 0.14 + h, z, -hx / nl, 1 / nl, -hz / nl, (x - X0) / 7, (z - ZW) / 7, r * k, gg * k, b * k];
      });
      add(g, grassM, 'ring:lawn', { receive: true });
      // a canal along the foot of the closed wall: still water between stone kerbs
      add(gridGeo(24, 1, (u, v) => { const x = X0 + (c + u) * CLc; return [x, Y0 - 0.12, ZW + 22 + v * 16, 0, 1, 0, u, v, 1, 1, 1]; }), water, 'ring:canal');
      const K = new Part(); for (const z0 of [ZW + 21, ZW + 38]) K.cbox('hull', 0, -0.2, z0, CLc, 0.35, z0 + 1, 0.1, { col: tone(0.7), t: 4 });
      W.emit(K, frame(X0 + c * CLc, Y0, 0, 1, 0));
      // sidewalks along both streets: pavers, a granite curb at the road edge, a paler band at the back
      for (const l of [-150, 150]) for (const sg of [-1, 1]) {
        const za = l + sg * 4.5, zb = l + sg * SWO;
        add(gridGeo(24, 1, (u, v) => { const x = X0 + (c + u) * CLc, z = za + (zb - za) * v; return [x, Y0 - 0.1, z, 0, 1, 0, (x - X0) / 3, (z - za) / 3, 0.92, 0.9, 0.86]; }), paveM, 'ring:sidewalk');
        const C = new Part(); C.box('hull', 0, -0.14, Math.min(za, za + sg * 0.3), CLc, 0.06, Math.max(za, za + sg * 0.3), { col: tone(0.78), skip: '-y-x+x', t: 2 }); W.emit(C, frame(X0 + c * CLc, Y0, 0, 1, 0));
      }
    }
    // street lamps (staggered, every 32 m), street trees in grated pits between them, bollards at the forecourts
    const pit = new Part(); pit.box('dark', -0.9, -0.1, -0.9, 0.9, -0.07, 0.9, { col: tone(0.25), skip: '-y' }); for (const [a, b] of [[-0.95, -0.85], [0.85, 0.95]]) { pit.box('dark', a, -0.1, -0.95, b, -0.05, 0.95, { col: tone(0.5), skip: '-y' }); pit.box('dark', -0.95, -0.1, a, 0.95, -0.05, b, { col: tone(0.5), skip: '-y' }); }
    for (const [xa, xb] of spans) for (const l of [-150, 150]) for (const sg of [-1, 1]) for (let x = xa + (sg > 0 ? 6 : 22); x < xb - 4; x += 32) {
      const z = l + sg * 5.6; if (!okRoad(x, z, 10)) continue;
      streetLamps.push([x, Y0 - 0.1, z, sg > 0 ? Math.PI : 0, 1]);
      const xt = x + 16, zt = l + sg * 7.2; if (x + 16 < xb - 4 && okRoad(xt, zt, 11)) { emitAt(pit, xt, Y0, zt, 0); const m = R5() < 0.5 ? 'city_lime' : 'city_oak'; parkTrees.push([m, xt, zt, R5() * TAU, r5(1.0, 1.2)]); }
    }
    // ---- the towers' street level
    const WARM = [1.7, 1.3, 0.85], COOL = [1.2, 1.45, 1.7];
    for (const T of parkTowers) {
      const L = new Part(), hx = T.fw / 2 + 0.9, hz = T.fd / 2 + 0.9, H = 6.2, fz = T.front;
      // forecourt pavers
      L.box('pave', -T.fw / 2 - FC, -0.11, -T.fd / 2 - FC, T.fw / 2 + FC, -0.095, T.fd / 2 + FC, { skip: '-y-x+x-z+z', t: 3, col: [0.95, 0.93, 0.9] });
      // storefront bays on all four faces: lit or dark glass between mullions, a stone transom over them, a dark plinth
      const face = (ax, s, len) => {
        const nb = Math.max(2, Math.round(len / 3.4)), bw = len / nb;
        for (let b = 0; b < nb; b++) {
          const u0 = -len / 2 + b * bw + 0.14, u1 = u0 + bw - 0.28, lit = R5(), base = lit > 0.82 ? COOL : WARM, door = Math.abs((u0 + u1) / 2) < bw * 0.6 && ((ax === 'z' && s === fz) || R5() < 0.15);
          // a storefront bay: the interior seen through the glass (dim, a brighter band of ceiling light along its top, shelves or
          // tables as darker bands), lit or closed per bay
          const k = lit < 0.22 ? 0.012 : door ? 0.16 : 0.05 + 0.1 * lit, bands = [[0.3, 1.1, k * 0.6], [1.1, 2.6, k], [2.6, H - 1.9, k * 0.75], [H - 1.9, H - 1.5, lit < 0.22 ? 0.02 : k * 3.2]];
          for (const [y0, y1, kk] of bands) {
            const col = base.map((v) => v * kk);
            if (ax === 'z') L.box('glow', u0, y0, s * hz - 0.04, u1, y1, s * hz + 0.04, { col, skip: '-y+y-x+x' }); else L.box('glow', s * hx - 0.04, y0, u0, s * hx + 0.04, y1, u1, { col, skip: '-y+y-z+z' });
          }
          if (ax === 'z') L.box('dark', u0 - 0.14, 0, s * hz - 0.16, u0 + 0.14, H - 1.2, s * hz + 0.16, { col: tone(0.3), skip: '-y' }); else L.box('dark', s * hx - 0.16, 0, u0 - 0.14, s * hx + 0.16, H - 1.2, u0 + 0.14, { col: tone(0.3), skip: '-y' });
        }
        if (ax === 'z') { L.cbox('hull', -len / 2 - 0.2, H - 1.5, s * hz - 0.3, len / 2 + 0.2, H + 0.3, s * hz + 0.3, 0.08, { col: tone(0.82), t: 3 }); L.box('dark', -len / 2, 0, s * hz - 0.2, len / 2, 0.3, s * hz + 0.2, { col: tone(0.22) }); }
        else { L.cbox('hull', s * hx - 0.3, H - 1.5, -len / 2 - 0.2, s * hx + 0.3, H + 0.3, len / 2 + 0.2, 0.08, { col: tone(0.82), t: 3 }); L.box('dark', s * hx - 0.2, 0, -len / 2, s * hx + 0.2, 0.3, len / 2, { col: tone(0.22) }); }
      };
      face('z', 1, 2 * hx); face('z', -1, 2 * hx); face('x', 1, 2 * hz); face('x', -1, 2 * hz);
      // roof ring over the bays (meets the tower's own facade)
      L.box('hull', -hx, H + 0.3, T.fd / 2 - 0.4, hx, H + 0.55, hz + 0.3, { col: tone(0.7), skip: '-y' }); L.box('hull', -hx, H + 0.3, -hz - 0.3, hx, H + 0.55, -T.fd / 2 + 0.4, { col: tone(0.7), skip: '-y' });
      L.box('hull', T.fw / 2 - 0.4, H + 0.3, -hz, hx + 0.3, H + 0.55, hz, { col: tone(0.7), skip: '-y' }); L.box('hull', -hx - 0.3, H + 0.3, -hz, -T.fw / 2 + 0.4, H + 0.55, hz, { col: tone(0.7), skip: '-y' });
      // entrance canopy toward the street: a thin slab on two posts, downlights under it, a lit sign band on its edge
      const cw = Math.min(16, T.fw * 0.42), z0 = fz * hz, z1 = fz * (hz + 4.2);
      L.cbox('hull', -cw / 2, 4.3, Math.min(z0, z1), cw / 2, 4.62, Math.max(z0, z1), 0.06, { col: tone(0.88), skip: '' });
      for (let x = -cw / 2 + 1; x < cw / 2 - 0.5; x += 2) L.box('glow', x - 0.25, 4.27, (z0 + z1) / 2 - 0.25, x + 0.25, 4.3, (z0 + z1) / 2 + 0.25, { col: WH, skip: '+y' });
      L.box('glow', -cw / 2 + 0.4, 4.36, z1 + fz * 0.01 - 0.03, cw / 2 - 0.4, 4.56, z1 + fz * 0.01 + 0.03, { col: R5() < 0.5 ? CY : AM, skip: '' });
      for (const sx of [-1, 1]) L.box('dark', sx * (cw / 2 - 0.6) - 0.12, 0, z1 - fz * 0.5 - 0.12, sx * (cw / 2 - 0.6) + 0.12, 4.3, z1 - fz * 0.5 + 0.12, { col: tone(0.3) });
      // a cafe terrace at one front corner: tables under umbrellas
      const tx = (R5() < 0.5 ? -1 : 1) * (T.fw / 2 - 4), umb = [[0.85, 0.82, 0.74], [0.55, 0.12, 0.1], [0.2, 0.32, 0.4], [0.9, 0.9, 0.88]][R5() * 4 | 0];
      for (let k = 0; k < 3; k++) { const ux = tx + (k - 1) * 4.2, uz = fz * (hz + 2.6 + (k & 1) * 2.4); L.tube('dark', [ux, 0, uz], [ux, 2.5, uz], 0.04, { m: 4 }); L.tube('plain', [ux, 2.05, uz], [ux, 2.6, uz], 1.5, { r1: 0.05, m: 8, col: umb }); L.tube('dark', [ux, 0.72, uz], [ux, 0.76, uz], 0.45, { m: 8, cap: 1, col: tone(0.35) }); }
      // low hedges along the forecourt's sides
      for (const sx of [-1, 1]) L.cbox('hedge', sx * (T.fw / 2 + FC - 1.6) - 0.5, -0.1, -T.fd / 2 - 2, sx * (T.fw / 2 + FC - 1.6) + 0.5, 1.0, T.fd / 2 + 2, 0.3, { col: [0.62, 0.78, 0.55], t: 2 });
      W.emit(L, frame(T.x, Y0, T.z, 1, 0));
      // planters and bollards on the street edge (the door gap left open), litter bins by the door
      const ez = T.z + fz * (T.fd / 2 + FC - 0.8);
      for (let x = T.x - T.fw / 2 - FC + 2; x < T.x + T.fw / 2 + FC - 1; x += 4.5) { if (Math.abs(x - T.x) < cw / 2 + 1) continue; planters.push([x, Y0 - 0.1, ez, 0, 1.7]); }
      for (let x = T.x - T.fw / 2 - FC + 1; x < T.x + T.fw / 2 + FC; x += 2.4) bollards.push([x, Y0 - 0.1, T.z + fz * (T.fd / 2 + FC + 0.3), 0, 1]);
      for (const sx of [-1, 1]) bins.push([T.x + sx * (cw / 2 + 1.2), Y0 - 0.1, T.z + fz * (hz + 1.2), 0, 1]);
    }
    // ---- path ribbons (gravel, a darker edge), paved promenades; lamps and benches along them
    for (const pa of paths) {
      const n = pa.pts.length, hw = pa.w / 2, cs = [-hw - 0.25, -hw + 0.1, hw - 0.1, hw + 0.25];
      const g = gridGeo(n - 1, 3, (u, v, i, j) => {
        const p = pa.pts[i], q = pa.pts[Math.min(n - 1, i + 1)], o = pa.pts[Math.max(0, i - 1)], dx = q[0] - o[0], dz = q[1] - o[1], dl = Math.hypot(dx, dz) || 1, nx = -dz / dl, nz = dx / dl, t = cs[j], ed = j === 0 || j === 3;
        const k = ed ? 0.62 : 0.95;
        return [p[0] + nx * t, Y0 - 0.1, p[1] + nz * t, 0, 1, 0, i * 3 / 3, t / 3, k, k * 0.98, k * 0.94];
      });
      add(g, pa.pave ? paveM : pathM, pa.pave ? 'ring:promenade' : 'ring:path');
      const win = pa.pave && pa.pts[0][1] > 0, step = pa.pave ? 10 : 9;
      for (let i = 4, side = 1; i < n - 4; i += step, side = -side) {
        const p = pa.pts[i], q = pa.pts[i + 1], dx = q[0] - p[0], dz = q[1] - p[1], dl = Math.hypot(dx, dz) || 1, nx = -dz / dl * side, nz = dx / dl * side;
        if (pa.pave) parkLamps.push([p[0], p[1] + (win ? -hw - 0.6 : hw + 0.6)]);
        else parkLamps.push([p[0] + nx * (hw + 0.7), p[1] + nz * (hw + 0.7)]);
        const b = pa.pts[Math.min(n - 1, i + (step >> 1))];
        if (win) parkBenches.push([b[0], Y0 - 0.1, b[1] + hw - 0.9, Math.PI / 2, 1]);                         // benches facing the window
        else if (R5() < (pa.pave ? 0.5 : 0.45)) parkBenches.push([b[0] - nx * (hw + 0.9), Y0 - 0.1, b[1] - nz * (hw + 0.9), Math.atan2(dx, dz), 1]);
      }
      if (pa.pave && pa.pts[0][1] > 0) {   // the window promenade: a clipped hedge between it and the lawn
        const Hd = new Part(), x0 = pa.pts[0][0], z0 = pa.pts[0][1], x1 = pa.pts[n - 1][0];
        for (let x = 0; x < x1 - x0 - 6; x += 14) Hd.cbox('hedge', x, -0.1, -hw - 2.1, x + 11, 1.25, -hw - 1.1, 0.3, { col: [0.6, 0.76, 0.52], t: 2 });
        W.emit(Hd, frame(x0, Y0, z0, 1, 0));
      }
    }
    // ---- fountain plazas: paved round, a stone basin with a two-tier fountain, flower beds round the rim, benches
    const UPN = [0, 1, 0], FLW = [[0.85, 0.12, 0.14], [0.95, 0.75, 0.15], [0.92, 0.9, 0.86], [0.62, 0.25, 0.7], [0.95, 0.45, 0.6], [0.95, 0.5, 0.12]];
    const bed = (B, cx, cz, a0, a1, r0, r1) => {   // an annular flower bed: dark soil, raised edge, a carpet of blooms
      const n = Math.max(4, Math.round((a1 - a0) * (r0 + r1) / 2 / 1.2));
      for (let k = 0; k < n; k++) { const a = a0 + (a1 - a0) * (k + 0.5) / n, da = (a1 - a0) / n / 2, rm = (r0 + r1) / 2, c = Math.cos(a), s = Math.sin(a);
        B.quad('plain', [cx + Math.cos(a - da) * r0, 0.06, cz + Math.sin(a - da) * r0], [cx + Math.cos(a + da) * r0, 0.06, cz + Math.sin(a + da) * r0], [cx + Math.cos(a + da) * r1, 0.06, cz + Math.sin(a + da) * r1], [cx + Math.cos(a - da) * r1, 0.06, cz + Math.sin(a - da) * r1], { out: [0, 1, 0], col: [0.16, 0.11, 0.08] });
        B.box('hull', cx + c * r1 - 0.3, -0.1, cz + s * r1 - 0.3, cx + c * r1 + 0.3, 0.14, cz + s * r1 + 0.3, { col: tone(0.75), skip: '-y' });
        for (let m = 0; m < 6; m++) { const rr2 = r0 + 0.3 + (r1 - r0 - 0.6) * R5(), aa = a + (R5() - 0.5) * da * 2, fx = cx + Math.cos(aa) * rr2, fz2 = cz + Math.sin(aa) * rr2, col = R5() < 0.3 ? [0.18, 0.4, 0.12] : FLW[(k / 3 | 0) % FLW.length], sz = 0.22 + R5() * 0.16;
          B.box('plain', fx - sz, 0.1, fz2 - sz, fx + sz, 0.28 + R5() * 0.2, fz2 + sz, { col, skip: '-y' }); }
      }
    };
    for (const [x, z, r] of plazas) {
      const F = new Part(), nr = 40;
      for (let k = 0; k < nr; k++) { const a0 = k * TAU / nr, a1 = (k + 1) * TAU / nr; F.tri('pave', [0, -0.085, 0], [Math.cos(a0) * r, -0.085, Math.sin(a0) * r], [Math.cos(a1) * r, -0.085, Math.sin(a1) * r], { col: [0.94, 0.92, 0.88], t: 3 }, UPN, UPN, UPN); }
      for (let k = 0; k < 24; k++) { const a = k * TAU / 24, c = Math.cos(a), s = Math.sin(a), rb = 6.4; F.cbox('hull', c * rb - 1.0, -0.1, s * rb - 1.0, c * rb + 1.0, 0.6, s * rb + 1.0, 0.12, { col: tone(0.86), t: 2 }); }
      for (let k = 0; k < 24; k++) { const a0 = k * TAU / 24, a1 = (k + 1) * TAU / 24; F.tri('water', [0, 0.42, 0], [Math.cos(a0) * 6.2, 0.42, Math.sin(a0) * 6.2], [Math.cos(a1) * 6.2, 0.42, Math.sin(a1) * 6.2], {}, UPN, UPN, UPN); }
      F.tube('hull', [0, 0, 0], [0, 1.6, 0], 0.7, { m: 12, col: tone(0.84) }); F.tube('hull', [0, 1.6, 0], [0, 1.85, 0], 2.3, { r1: 2.4, m: 16, cap: 3, col: tone(0.86) }); F.tube('hull', [0, 1.85, 0], [0, 3.1, 0], 0.35, { m: 10, col: tone(0.84) }); F.tube('hull', [0, 3.1, 0], [0, 3.3, 0], 1.1, { m: 12, cap: 3, col: tone(0.86) });
      F.tube('glow', [0, 3.3, 0], [0, 4.6, 0], 0.16, { r1: 0.04, m: 6, col: [1.3, 1.45, 1.6] });
      for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 0.4; bed(F, 0, 0, a, a + TAU / 4 - 0.8, r + 0.6, r + 3.4); }
      W.emit(F, frame(x, Y0, z, 1, 0));
      for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + 0.2; parkBenches.push([x + Math.cos(a) * (r - 2.2), Y0 - 0.1, z + Math.sin(a) * (r - 2.2), -a, 1]); }
      for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 1.2; parkLamps.push([x + Math.cos(a) * (r - 0.8), z + Math.sin(a) * (r - 0.8)]); }
    }
    // flower beds along the paths (long kidney beds beside them) and at the cross paths' ends
    for (const pa of paths) if (!pa.pave) for (let i = 12; i < pa.pts.length - 12; i += 26 + (R5() * 18 | 0)) {
      const p = pa.pts[i], q = pa.pts[i + 1], dx = q[0] - p[0], dz = q[1] - p[1], dl = Math.hypot(dx, dz) || 1, sd = R5() < 0.5 ? -1 : 1, off = pa.w / 2 + 4.2;
      const cx = p[0] - dz / dl * off * sd, cz = p[1] + dx / dl * off * sd; if (!okRoad(cx, cz, 14) || inRect(cx, cz, 4)) continue;
      const B = new Part(), a = Math.atan2(dz, dx) + (sd > 0 ? Math.PI / 2 : -Math.PI / 2); bed(B, 0, 0, a - 0.55, a + 0.55, 1.2, 4.4); W.emit(B, frame(cx - Math.cos(a) * 2.8, Y0, cz - Math.sin(a) * 2.8, 1, 0));
    }
    for (const pa of paths) if (!pa.pave) for (const e of [0, pa.pts.length - 1]) { const [x, z] = pa.pts[e]; if (okRoad(x, z, 18) && !inRect(x, z, 6)) { const B = new Part(), sg = e ? 1 : -1; bed(B, 0, 0, -1.1, 1.1, 3.2, 6.4); bed(B, 0, 0, Math.PI - 1.1, Math.PI + 1.1, 3.2, 6.4); W.emit(B, frame(x, Y0, z, 1, 0)); } }
    // ponds: still water, a stone edge, reeds and shrubs round the bank
    for (const [x, z, rad] of ponds) {
      const sh2 = (a) => rad * (1 + 0.14 * Math.sin(a * 3 + x) + 0.07 * Math.sin(a * 5 + z));
      add(gridGeo(36, 1, (u, v) => { const a = u * TAU, r = v * sh2(a); return [x + Math.cos(a) * r, Y0 - 0.1, z + Math.sin(a) * r, 0, 1, 0, u, v, 1, 1, 1]; }), water, 'ring:pond');
      const K = new Part(); for (let q = 0; q < 36; q++) { const a = q * TAU / 36, r = sh2(a) + 0.5; K.cbox('hull', Math.cos(a) * r - 1.2, -0.2, Math.sin(a) * r - 1.2, Math.cos(a) * r + 1.2, 0.22, Math.sin(a) * r + 1.2, 0.15, { col: tone(0.7 + 0.08 * hash(q + x)), t: 3 }); }
      W.emit(K, frame(x, Y0, z, 1, 0));
      for (let q = 0; q < 16; q++) { const a = q * TAU / 16 + R5() * 0.3, r = sh2(a) + 2.6 + R5() * 2; parkShrubs.push([R5() < 0.55 ? 'fern' : 'bush', x + Math.cos(a) * r, z + Math.sin(a) * r, R5() * TAU, R5() < 0.55 ? r5(2.6, 4) : r5(1.2, 2)]); }
    }
    // ---- planting and furniture through the scatter / instancing paths
    let nt = 0;
    for (const [name, x, z, yaw, sc] of parkTrees) { tr.project(x, z, -1, _pr); if (await put(name, _pr.s, x, z, yaw, sc, { y: Y0 - 0.12 + HM(x, z), range: 480, back: 240, clear: 1, lodDist: 120 })) nt++; }
    for (const [name, x, z, yaw, sc] of parkShrubs) { tr.project(x, z, -1, _pr); await put(name, _pr.s, x, z, yaw, sc, { y: Y0 - 0.12 + HM(x, z), range: 260, back: 130, clear: 1, cast: false }); }
    for (const [x, z] of parkLamps) lampSpots.push([x, z]);
    const byKind = {}; for (const T of parkTowers) (byKind[T.name] || (byKind[T.name] = [])).push([T.x, Y0 - 0.1, T.z, T.yaw, 1]);
    for (const name in byKind) await instProp(level, A, name, byKind[name], { glow: 0.09, glowColor: 0xffd8b0 });
    await instProp(level, A, 'lamp_arm', streetLamps, { chunk: true, far: 700, cast: false });
    await instProp(level, A, 'fu_planter', planters, { chunk: true, far: 300, cast: false });
    await instProp(level, A, 'bollard_steel', bollards, { chunk: true, far: 160, cast: false });
    await instProp(level, A, 'fu_trashcan', bins, { chunk: true, far: 160, cast: false });
    level.ringTowers = parkTowers.length; level.ringPark = { trees: nt, shrubs: parkShrubs.length, paths: paths.length, plazas: plazas.length, ponds: ponds.length, groves: groves.length, mounds: mounds.length };
  }
  // the trees out on the glass mile (the park plants its own above)
  const trees = thin(treeSpots.filter(([x]) => !isPark(x)), 11);
  { const mix = [['oak_big', 3, 1.1, 1.6], ['oak', 2, 1.0, 1.5], ['city_oak_b', 1.4, 1.2, 1.6], ['birch_autumn', 1, 1.0, 1.4], ['pine_a', 0.5, 0.8, 1.1]], tot = mix.reduce((a, m) => a + m[1], 0);
    let n = 0; for (const [x, z] of trees.slice(0, lite ? 120 : 300)) {
      let r = R() * tot, m = mix[0]; for (const q of mix) { r -= q[1]; if (r <= 0) { m = q; break; } }
      tr.project(x, z, -1, _pr); if (await put(m[0], _pr.s, x, z, R() * TAU, rr(m[2], m[3]), { y: Y0 - 0.1, range: 480, back: 240, clear: 1, lodDist: 120 })) n++;
      for (let k = 0, nb = R() < 0.5 ? 0 : 1 + (R() * 3 | 0); k < nb; k++) { const a = R() * TAU, d = 4 + R() * 4; await put(R() < 0.7 ? 'bush' : 'flower_bush', _pr.s, x + Math.cos(a) * d, z + Math.sin(a) * d, R() * TAU, rr(1.4, 2.4), { y: Y0 - 0.1, range: 250, back: 120, clear: 1, cast: false }); }
    }
    level.ringTrees = n + level.ringPark.trees; }
  // [ring5] the docks: a dense container terminal packed along the road. Blocks of stacked boxes (5 bays x 6 rows, one to
  // five high, a ragged skyline) on a regular grid with painted slot lines, block numbers and lane markings, rubber-tyred
  // gantries over every other block, light masts with lamp heads and pools of light at the lane crossings, a rail spur and a
  // pipe rack along the wall side, rooftop vent units and floor grilles; the ships' berths keep a lit apron clear round them.
  // Everything keeps 12 m or more from the road's centre line (behind its barriers).
  {
    let seed = 0x0d0c45;
    const R6 = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const sp = zones.dock || [sLine + 300, sLine + 1300];
    let xa = 1e9, xb = -1e9; for (let s = sp[0]; s <= sp[1]; s += 10) { const x = tr.x(s); xa = Math.min(xa, x); xb = Math.max(xb, x); }
    xa -= 60; xb += 40;
    const wrapD = (dx) => ((dx % P) + P * 1.5) % P - P / 2;
    const okR = (x, z, need) => dTrack(x, z) > need && !inBulk(x, 8) && !nearSpoke(x, z, 6) && !isPark(x);
    const nearShip = (x, z, pad) => shipList.some((S) => Math.abs(wrapD(x - S[0])) < 66 + pad && Math.abs(z - S[2]) < 9 + pad);
    const BX = 5, BR = 6, BL = BX * 6.4, BW = BR * 2.6, PX = BL + 9, PZ = BW + 13;   // block: 5 bays of 6.4 m along x, 6 rows of 2.6 m across
    const near = [], far = [], rtg2 = [], masts = [], blocks = [];
    const paint = (k) => ({ col: k, skip: '-y-x+x-z+z' });
    for (let zc = ZW + 70; zc < ZO - 50; zc += PZ) for (let xc = xa + BL / 2; xc < xb; xc += PX) {
      const cs = [[xc - BL / 2 - 2, zc - BW / 2 - 2], [xc + BL / 2 + 2, zc - BW / 2 - 2], [xc - BL / 2 - 2, zc + BW / 2 + 2], [xc + BL / 2 + 2, zc + BW / 2 + 2], [xc, zc]];
      if (!cs.every(([x, z]) => okR(x, z, 12)) || nearShip(xc, zc, BW / 2 + 12)) continue;
      { let ok = true; for (let x = xc - BL / 2 - 2; x <= xc + BL / 2 + 2 && ok; x += 4) for (let z = zc - BW / 2 - 2; z <= zc + BW / 2 + 2; z += 4) if (dTrack(x, z) < 10) { ok = false; break; } if (!ok) continue; }
      const dmin = Math.min(...cs.map(([x, z]) => dTrack(x, z)));
      if (dmin > 175 && R6() < 0.75) continue;                                                     // dense along the road, thinning out away from it
      blocks.push([xc, zc]);
      const fill = 0.55 + 0.4 * R6(), tall = 1 + (R6() * 4.2 | 0);
      for (let b = 0; b < BX; b++) for (let r = 0; r < BR; r++) {
        if (R6() > fill + 0.3) continue;
        const nt = Math.max(1, Math.min(5, tall + (R6() * 3 | 0) - 1)), x = xc - BL / 2 + 3.2 + b * 6.4, z = zc - BW / 2 + 1.3 + r * 2.6;
        for (let t = 0; t < nt; t++) (dmin < 45 ? near : far).push([x, Y0 - 0.12 + t * 2.6, z, Math.PI / 2 + (R6() < 0.5 ? 0 : Math.PI), 1]);
      }
      if (blocks.length % 2 === 0) rtg2.push([xc + (R6() - 0.5) * BL * 0.6, Y0 - 0.1, zc, Math.PI / 2, 1.3]);
      // painted slot lines, the block's number, a lane edge line and a dashed lane centre line
      const M = new Part(), W2 = [0.82, 0.82, 0.78], YL = [0.78, 0.6, 0.12];
      for (let r = 0; r <= BR; r++) { const z = -BW / 2 + r * 2.6; M.box('plain', -BL / 2, -0.115, z - 0.06, BL / 2, -0.11, z + 0.06, paint(W2)); }
      for (let b = 0; b <= BX; b++) { const x = -BL / 2 + b * 6.4; M.box('plain', x - 0.06, -0.115, -BW / 2, x + 0.06, -0.11, BW / 2, paint(W2)); }
      for (const sz of [-1, 1]) M.box('plain', -BL / 2 - 3, -0.115, sz * (BW / 2 + 1.2) - 0.1, BL / 2 + 3, -0.11, sz * (BW / 2 + 1.2) + 0.1, paint(YL));
      for (let x = -BL / 2 - 4; x < BL / 2 + 4; x += 6) M.box('plain', x, -0.115, BW / 2 + 6.4, x + 3, -0.11, BW / 2 + 6.6, paint(YL));
      const num = blocks.length; for (let d = 0, nn = String(num).padStart(2, '0'); d < 2; d++) { const n = +nn[d], u0 = (n % 16) / 16 + 0.004, u1 = (n % 16 + 1) / 16 - 0.004, x0 = -BL / 2 - 2.6, z0 = -2.2 + d * 2.2; M.decal('dig', [x0, -0.105, z0 + 2], [x0, -0.105, z0], [x0 - 2.2, -0.105, z0], [x0 - 2.2, -0.105, z0 + 2], u0, u1, [0, 1, 0]); }
      M.decal('haz', [-BL / 2 - 0.6, -0.105, -BW / 2], [-BL / 2 - 0.6, -0.105, BW / 2], [-BL / 2 - 1.6, -0.105, BW / 2], [-BL / 2 - 1.6, -0.105, -BW / 2], 0, BW / 3, [0, 1, 0]);
      // amber floor lights along the lane, a floor grille, a vent unit at one block end
      for (let x = -BL / 2; x <= BL / 2; x += 8) M.box('glow', x - 0.45, -0.11, -BW / 2 - 3.3, x + 0.45, -0.1, -BW / 2 - 3.15, { col: AM, skip: '-y' });
      M.decal('louv', [BL / 2 + 1, -0.105, -1.2], [BL / 2 + 1, -0.105, 1.2], [BL / 2 + 2.4, -0.105, 1.2], [BL / 2 + 2.4, -0.105, -1.2], 0, 1, [0, 1, 0]);
      if (R6() < 0.5) { const vx = BL / 2 + 4.5, vz = (R6() - 0.5) * BW * 0.6; M.cbox('dark', vx - 1.4, 0, vz - 1.4, vx + 1.4, 2.2, vz + 1.4, 0.1, { col: tone(0.55) }); M.decal('louv', [vx + 1.41, 0.3, vz - 1.1], [vx + 1.41, 0.3, vz + 1.1], [vx + 1.41, 1.9, vz + 1.1], [vx + 1.41, 1.9, vz - 1.1], 0, 1, [1, 0, 0]); M.tube('dark', [vx, 2.2, vz], [vx, 2.6, vz], 1.0, { m: 10, cap: 1, col: tone(0.4) }); M.box('glow', vx - 0.6, 2.62, vz - 0.05, vx + 0.6, 2.64, vz + 0.05, { col: [0.6, 0.6, 0.6], skip: '-y' }); }
      W.emit(M, frame(xc, Y0, zc, 1, 0));
      if (blocks.length % 3 === 1) masts.push([xc + BL / 2 + 4.5, zc - BW / 2 - 6.5]);
    }
    // light masts at the lane crossings and round each ship's berth: lamp heads and a soft pool of light under them
    for (const S of shipList) for (const dx of [-46, 0, 46]) for (const sz of [-1, 1]) { const x = S[0] + dx, z = S[2] + sz * 17; if (okR(x, z, 10)) masts.push([x, z]); }
    const MH = new Part(); for (const sx of [-1, 1]) { MH.box('glow', sx * 1.05 - 0.55, 17.1, -0.42, sx * 1.05 + 0.55, 17.75, 0.42, { col: [3.2, 2.9, 2.4], skip: '+y' }); }
    for (const [x, z] of masts) { emitAt(MH, x, Y0, z, 0); emitAt(poolPart(16, [0.22, 0.19, 0.14]), x, Y0, z, 0); }
    // apron round each ship: a lit cradle edge, bollards' line and a fuel line on low supports to the pipe rack
    const ZR = ZW + 60;
    for (const S of shipList) {
      const A2 = new Part();
      for (const sz of [-1, 1]) { A2.box('plain', -70, -0.115, sz * 13 - 0.12, 70, -0.11, sz * 13 + 0.12, paint([0.78, 0.6, 0.12])); for (let x = -66; x <= 66; x += 6) A2.box('glow', x - 0.4, -0.11, sz * 12.4 - 0.08, x + 0.4, -0.1, sz * 12.4 + 0.08, { col: AM, skip: '-y' }); }
      const zl = ZR - S[2]; if (zl < -14) { for (let z = zl; z < -14; z += 6) A2.box('dark', -0.3, 0, z - 0.2, 0.3, 0.6, z + 0.2, { col: tone(0.4) }); A2.tube('dark', [0, 0.9, zl], [0, 0.9, -14], 0.32, { m: 8, col: [0.7, 0.55, 0.12] }); A2.tube('dark', [0.8, 0.9, zl], [0.8, 0.9, -14], 0.24, { m: 8, col: tone(0.5) }); }
      W.emit(A2, frame(S[0], Y0, S[2], 1, 0));
    }
    // the wall side of the terminal: a pipe rack (posts, cross beams, five runs of pipe) and a rail spur beside it
    { const PR = new Part(), L = 12;
      PR.cbox('dark', -0.25, 0, -2.6, 0.25, 6.2, -2.2, 0.05, { col: tone(0.42) }); PR.cbox('dark', -0.25, 0, 2.2, 0.25, 6.2, 2.6, 0.05, { col: tone(0.42) });
      for (const y of [3.6, 6.0]) PR.cbox('dark', -0.2, y, -2.8, 0.2, y + 0.35, 2.8, 0.05, { col: tone(0.45) });
      const pipes = [[-1.9, 4.35, 0.42, [0.62, 0.62, 0.6]], [-0.8, 4.4, 0.5, [0.75, 0.58, 0.12]], [0.5, 4.3, 0.36, [0.35, 0.5, 0.42]], [1.6, 4.45, 0.55, tone(0.55)], [-1.2, 6.65, 0.3, [0.55, 0.22, 0.16]], [1.0, 6.7, 0.36, tone(0.6)]];
      for (const [z, y, r, col] of pipes) PR.tube('dark', [0, y, z], [L, y, z], r, { m: 10, col });
      const RL = new Part(); for (const z of [-0.75, 0.75]) RL.box('dark', 0, -0.14, z - 0.04, L, 0.02, z + 0.04, { col: [0.9, 0.9, 0.92] });
      for (let x = 0.3; x < L; x += 0.65) RL.box('plain', x - 0.12, -0.13, -1.25, x + 0.12, -0.06, 1.25, { col: [0.3, 0.27, 0.24], skip: '-y' });
      for (let x = xa; x < xb; x += L) { if (okR(x + L / 2, ZR, 10) && okR(x, ZR, 10) && okR(x + L, ZR, 10)) emitAt(PR, x, Y0, ZR, 0); if (okR(x, ZR + 7, 8) && okR(x + L, ZR + 7, 8)) emitAt(RL, x, Y0, ZR + 7, 0); }
      const VL = new Part(); VL.tube('dark', [0, 0, 0], [0, 6.8, 0], 0.45, { m: 10, col: [0.75, 0.58, 0.12] }); VL.tube('dark', [0, 6.8, 0], [0, 7.4, 0], 0.7, { m: 10, cap: 1, col: tone(0.4) }); VL.box('blink', -0.15, 7.4, -0.15, 0.15, 7.7, 0.15, { col: RD, skip: '' });
      for (let x = xa + 30; x < xb; x += 90) if (okR(x, ZR - 3.4, 10)) emitAt(VL, x, Y0, ZR - 3.4, 0); }
    level.ringDocks = { blocks: blocks.length, boxes: near.length + far.length, rtg: rtg2.length, masts: masts.length };
    const fk = ['container_q', 'container_qg', 'container_qw', 'container_qb', 'container_20', 'container_20b'], nk = ['container_a', 'container_b', 'container_q', 'container_qb'];
    for (let k = 0; k < nk.length; k++) await instProp(level, A, nk[k], near.filter((_, i) => i % nk.length === k), { chunk: true, far: 700 });
    for (let k = 0; k < fk.length; k++) await instProp(level, A, fk[k], far.filter((_, i) => i % fk.length === k), { chunk: true, far: 1400 });
    if (rtg2.length) await instProp(level, A, 'harbor_rtg', rtg2, { chunk: true, far: 1100 });   // rubber-tyred gantries straddling the blocks
    await instProp(level, A, 'light_mast', masts.map(([x, z]) => [x, Y0 - 0.1, z, 0, 1]), { chunk: true, far: 1400, cast: false });
  }
  await ringInstances(level, root, 'lamp_twin', lampSpots.map(([x, z]) => [x, Y0 - 0.1, z, Math.PI / 2, 1]), { cast: false, bucket: 1900 });   // lamps along the park paths

  // ---------------------------------------------------------------- the start: lap board and pit buildings
  { const sB = sLine + 30, p = tr.point(sB, railT(sB) + 6); emitAt(LB.part, p.x, Y0, p.z, -tr.heading(sB) + Math.PI); }

  // ---------------------------------------------------------------- road-side light strips on the barriers (the ribbon of light round the ring)
  { const ST = new Part(); ST.box('glow', -0.9, 0, -0.04, 0.9, 0.09, 0.04, { col: CY.map((v) => v * 0.8), skip: '' });
    for (let i = iA; i < iA + NL; i += 6) { const s = i * ds; if (bulks.some((b) => Math.abs(s - b.s) < 22)) continue; for (const side of [-1, 1]) { const p = tr.point(s, side * (railT(s) + 0.15)); emitAt(ST, p.x, tr.y(s) + 1.05, p.z, -tr.heading(s) + Math.PI / 2); } } }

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
  await ringInstances(level, root, 'strip_office', wallMods, { glow: 0.07, glowColor: 0xffd9b0, cast: false, bucket: 1900 });
  await ringInstances(level, root, 'grid_block', wallMods2, { glow: 0.05, glowColor: 0xffd9b0, cast: false, bucket: 1900 }); await ringInstances(level, root, 'stepped_midrise', wallMods3, { glow: 0.05, glowColor: 0xffe0c0, cast: false, bucket: 1900 });
  // the service roads: pipe bridges over them in the works, vans and pickups parked along them, benches along the park paths
  { const veh = [], vans = [], benches = [];
    for (const l of [-150, 150]) for (let x = X0 + 30; x < X0 + P; x += 40) {
      const zn = zoneOf(x); if (dTrack(x, l) < 26 || inBulk(x, 10) || nearSpoke(x, l, 10)) continue;
      if ((zn === 'reactor' || zn === 'misc') && hash(x * 0.37 + l) < 0.28) emitAt(pipeBridgePart(5.5), x, Y0, l, Math.PI / 2);
      else if (hash(x * 0.71 + l * 0.3) < 0.22) (R() < 0.5 ? vans : veh).push([x + rr(-6, 6), Y0 - 0.05, l + (R() < 0.5 ? -1 : 1) * (isPark(x) ? 3.1 : 6.5), R() < 0.5 ? Math.PI / 2 : -Math.PI / 2, 1]);   // [ring5] in the park: at the curb, not on the sidewalk
    }
    for (const b of parkBenches) benches.push(b);   // [ring5] benches along the park's paths, round its plazas, facing the window
    await instProp(level, A, 'car_van', vans, { chunk: true, far: 500 }); await instProp(level, A, 'car_suv', veh, { chunk: true, far: 500 }); await instProp(level, A, 'fu_bench', benches, { chunk: true, far: 250, cast: false }); }   // ~360 homes and offices stacked up the wall
  W.build(root, mats);
  // [perf] the chunk meshes (floor, service roads, paint, hull / dark / glow strips per 150-300 m cell) merged per 600 m of
  // circumference and part: the same triangles in far fewer draws (instcull.js mergeStatic; ?nomerge to compare)
  if (!/[?&]nomerge\b/.test(location.search)) level.ringMerge = mergeStatic(root, { cellX: 600, skip: /^ring:tunnel/ });   // (the tunnel shells stay per piece: the hitbox objects audit judges a mesh by its bounds)
  // the planet, a gas giant hanging in the window; follows the camera, turns with the sky
  buildPlanet2(level);
  patchScene(sc);
  level.ringStats = { bulks: bulks.map((b) => [b.x.toFixed(0), (b.s - road.sLine).toFixed(0)]), spokes: spokes.map((S) => [S.x.toFixed(0), S.z.toFixed(0), S.r.toFixed(1), S.hair]), towers: towerSpots.length, trees: trees.length, tanks: tankSpots.length, draws: W.draws };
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
  const DIST = 5200, rad = DIST * Math.tan(13 * Math.PI / 180), dir = SKY_PLANET;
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

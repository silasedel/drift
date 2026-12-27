// [vine] Geometry kit for Vineyard Hills: a small mesher (textured boxes, roofs, quads with metre UVs), the vine-row segment
// (near and far versions on one canopy atlas), Italian cypress and olive tree geometry, and a chunked two-level instancer.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Simplex } from '../core/noise.js';
import { atmosInject } from '../run/atmos.js';   // [vine2] the global fog / terrain shadow / far shadow (see withAtmos)

// ---------------------------------------------------------------- mesher: positions, normals, uvs, colours, one material
export class Mesher {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  // quad a,b,c,d (counter-clockwise seen from the front), uvs [[u,v] x4], colour [r,g,b]
  quad(a, b, c, d, uvs, col = [1, 1, 1], nrm = null, cols = null) {   // cols: four per-vertex colours (overrides col)
    const o = this.count, n = nrm || faceNormal(a, b, c);
    for (const [k, q] of [a, b, c, d].entries()) { const cc = cols ? cols[k] : col; this.p.push(q[0], q[1], q[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(uvs[k][0], uvs[k][1]); this.c.push(cc[0], cc[1], cc[2]); }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  tri(a, b, c, uvs, col = [1, 1, 1]) {
    const o = this.count, n = faceNormal(a, b, c);
    for (const [k, q] of [a, b, c].entries()) { this.p.push(q[0], q[1], q[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(uvs[k][0], uvs[k][1]); this.c.push(col[0], col[1], col[2]); }
    this.i.push(o, o + 1, o + 2);
  }
  // an upright box (no bottom face) centred at (x, z), from y0 to y1, sx along its own x, sz along its own z, turned by yaw; UVs in metres / tile
  // ao: the ground height at the foot. Faces then darken toward it (soil splash, damp and contact shadow over the bottom 2.5 m)
  // and fade a little lighter toward the top (sun-bleached), so no wall is one flat tone
  box(x, z, y0, y1, sx, sz, yaw, tile = 3, col = [1, 1, 1], top = true, ao = null) {
    const c = Math.cos(yaw), s = Math.sin(yaw), hx = sx / 2, hz = sz / 2;
    const P = (lx, lz, y) => [x + lx * c + lz * s, y, z - lx * s + lz * c];
    const k = (x + z) * 0.37 % 7;   // a per-box texture offset
    // [vine3] this.chamfer (m): the vertical edges cut at 45 deg (8 faces), so a wall, a tower or a house corner is not a
    // knife edge; the texture runs on round the corner
    const ch = this.chamfer && sx > this.chamfer * 4 && sz > this.chamfer * 4 ? this.chamfer : 0;
    const ring = ch ? [[-hx + ch, hz], [hx - ch, hz], [hx, hz - ch], [hx, -hz + ch], [hx - ch, -hz], [-hx + ch, -hz], [-hx, -hz + ch], [-hx, hz - ch]] : [[-hx, hz], [hx, hz], [hx, -hz], [-hx, -hz]];
    const faces = ring.map((a, i) => { const b = ring[(i + 1) % ring.length]; return [a, b, Math.hypot(b[0] - a[0], b[1] - a[1])]; });
    const sc = (f) => [col[0] * f, col[1] * f, col[2] * f];
    for (const [[ax, az], [bx, bz], L] of faces) {
      const U = (y) => [[k, y], [k + L / tile, y]];
      if (ao !== null && y1 - ao > 3) {
        const ya = Math.max(y0, ao + 2.5), fb = 0.5, fm = 0.9, ft = 1.06;
        const q = (ya0, ya1, f0, f1) => this.quad(P(ax, az, ya0), P(bx, bz, ya0), P(bx, bz, ya1), P(ax, az, ya1), [U(ya0 / tile)[0], U(ya0 / tile)[1], U(ya1 / tile)[1], U(ya1 / tile)[0]], col, null, [sc(f0), sc(f0), sc(f1), sc(f1)]);
        q(y0, ya, fb, fm); q(ya, y1, fm, ft);
      } else this.quad(P(ax, az, y0), P(bx, bz, y0), P(bx, bz, y1), P(ax, az, y1), [[k, y0 / tile], [k + L / tile, y0 / tile], [k + L / tile, y1 / tile], [k, y1 / tile]], col);
    }
    if (top && !ch) this.quad(P(-hx, hz, y1), P(hx, hz, y1), P(hx, -hz, y1), P(-hx, -hz, y1), [[0, 0], [sx / tile, 0], [sx / tile, sz / tile], [0, sz / tile]], col);
    else if (top) { const T = (q) => [(q[0] + hx) / tile, (q[1] + hz) / tile]; for (let i = 1; i < ring.length - 1; i++) this.tri(P(ring[0][0], ring[0][1], y1), P(ring[i][0], ring[i][1], y1), P(ring[i + 1][0], ring[i + 1][1], y1), [T(ring[0]), T(ring[i]), T(ring[i + 1])], col); }
  }
  // gable roof over a box: ridge along the box's x; eave height y0, pitch (rad), overhang oh. Gable triangles go to `walls`.
  gable(x, z, y0, sx, sz, yaw, pitch, oh, tile, col, walls, wcol, wtile = 3) {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, lz, y) => [x + lx * c + lz * s, y, z - lx * s + lz * c];
    const hx = sx / 2 + oh, hz = sz / 2 + oh, rise = (sz / 2) * Math.tan(pitch), yr = y0 + rise, ye = y0 - oh * Math.tan(pitch), sl = Math.hypot(hz, yr - ye);
    this.quad(P(-hx, hz, ye), P(hx, hz, ye), P(hx, 0, yr), P(-hx, 0, yr), [[0, 0], [2 * hx / tile, 0], [2 * hx / tile, sl / tile], [0, sl / tile]], col);
    this.quad(P(hx, -hz, ye), P(-hx, -hz, ye), P(-hx, 0, yr), P(hx, 0, yr), [[0, 0], [2 * hx / tile, 0], [2 * hx / tile, sl / tile], [0, sl / tile]], col);
    // [artd] the roof seen from below: the slopes' dark undersides (rafters and the tiles' underside over the overhang) and a
    // fascia along both eaves, so a house above the road has a pitched roof with a shadowed eave line, not a flat box top
    const th = 0.17, uc = [col[0] * 0.42, col[1] * 0.38, col[2] * 0.34];
    this.quad(P(-hx, 0, yr - th), P(hx, 0, yr - th), P(hx, hz, ye - th), P(-hx, hz, ye - th), [[0, 0], [2 * hx / tile, 0], [2 * hx / tile, sl / tile], [0, sl / tile]], uc);
    this.quad(P(hx, 0, yr - th), P(-hx, 0, yr - th), P(-hx, -hz, ye - th), P(hx, -hz, ye - th), [[0, 0], [2 * hx / tile, 0], [2 * hx / tile, sl / tile], [0, sl / tile]], uc);
    this.fascia(P, [[-hx, hz], [hx, hz]], ye, th, tile, col); this.fascia(P, [[hx, -hz], [-hx, -hz]], ye, th, tile, col);
    if (walls) for (const e of [-1, 1]) { const ex = e * sx / 2; const a = P(ex, e * sz / 2, y0), b = P(ex, -e * sz / 2, y0), t = P(ex, 0, yr); walls.tri(a, b, t, [[0, y0 / wtile], [sz / wtile, y0 / wtile], [sz / 2 / wtile, yr / wtile]], wcol); }
    return yr;
  }
  // hip roof: four slopes up to a short ridge along x
  hip(x, z, y0, sx, sz, yaw, pitch, oh, tile, col) {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, lz, y) => [x + lx * c + lz * s, y, z - lx * s + lz * c];
    const hx = sx / 2 + oh, hz = sz / 2 + oh, rise = (Math.min(sx, sz) / 2) * Math.tan(pitch), yr = y0 + rise, ye = y0 - oh * Math.tan(pitch), rx = Math.max(0, hx - hz);
    const sl = Math.hypot(hz, yr - ye), T = (u, v) => [u / tile, v / tile];
    this.quad(P(-hx, hz, ye), P(hx, hz, ye), P(rx, 0, yr), P(-rx, 0, yr), [T(0, 0), T(2 * hx, 0), T(hx + rx, sl), T(hx - rx, sl)], col);
    this.quad(P(hx, -hz, ye), P(-hx, -hz, ye), P(-rx, 0, yr), P(rx, 0, yr), [T(0, 0), T(2 * hx, 0), T(hx + rx, sl), T(hx - rx, sl)], col);
    this.tri(P(hx, hz, ye), P(hx, -hz, ye), P(rx, 0, yr), [T(0, 0), T(2 * hz, 0), T(hz, sl)], col);
    this.tri(P(-hx, -hz, ye), P(-hx, hz, ye), P(-rx, 0, yr), [T(0, 0), T(2 * hz, 0), T(hz, sl)], col);
    // [artd] undersides and fascia (see gable)
    const th = 0.17, uc = [col[0] * 0.42, col[1] * 0.38, col[2] * 0.34], d = (q) => [q[0], q[1] - th, q[2]];
    this.quad(d(P(-rx, 0, yr)), d(P(rx, 0, yr)), d(P(hx, hz, ye)), d(P(-hx, hz, ye)), [T(hx - rx, sl), T(hx + rx, sl), T(2 * hx, 0), T(0, 0)], uc);
    this.quad(d(P(rx, 0, yr)), d(P(-rx, 0, yr)), d(P(-hx, -hz, ye)), d(P(hx, -hz, ye)), [T(hx - rx, sl), T(hx + rx, sl), T(2 * hx, 0), T(0, 0)], uc);
    this.tri(d(P(rx, 0, yr)), d(P(hx, -hz, ye)), d(P(hx, hz, ye)), [T(hz, sl), T(2 * hz, 0), T(0, 0)], uc);
    this.tri(d(P(-rx, 0, yr)), d(P(-hx, hz, ye)), d(P(-hx, -hz, ye)), [T(hz, sl), T(2 * hz, 0), T(0, 0)], uc);
    for (const e of [[[-hx, hz], [hx, hz]], [[hx, hz], [hx, -hz]], [[hx, -hz], [-hx, -hz]], [[-hx, -hz], [-hx, hz]]]) this.fascia(P, e, ye, th, tile, col);
    return yr;
  }
  // [artd] an eave's edge: a strip `th` deep under the roof's lower edge from a to b (local [x, z]), facing out, a shade darker
  fascia(P, [a, b], ye, th, tile, col) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) / tile, fc = [col[0] * 0.7, col[1] * 0.66, col[2] * 0.62];
    this.quad(P(a[0], a[1], ye - th), P(b[0], b[1], ye - th), P(b[0], b[1], ye), P(a[0], a[1], ye), [[0, 0], [L, 0], [L, th / tile], [0, th / tile]], fc);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    g.computeBoundingSphere(); return g;
  }
  // split into ~cell-metre tiles so frustum culling works, one mesh each
  meshes(mat, name, cell = 160) {
    if (!this.i.length) return [];
    const tiles = new Map();
    for (let t = 0; t < this.i.length; t += 3) {
      const a = this.i[t] * 3, key = Math.floor(this.p[a] / cell) + ',' + Math.floor(this.p[a + 2] / cell);
      if (!tiles.has(key)) tiles.set(key, []); tiles.get(key).push(this.i[t], this.i[t + 1], this.i[t + 2]);
    }
    const out = [];
    for (const idx of tiles.values()) {
      const remap = new Map(), M = new Mesher();
      for (const v of idx) { if (!remap.has(v)) { remap.set(v, M.count); M.p.push(this.p[v * 3], this.p[v * 3 + 1], this.p[v * 3 + 2]); M.n.push(this.n[v * 3], this.n[v * 3 + 1], this.n[v * 3 + 2]); M.uv.push(this.uv[v * 2], this.uv[v * 2 + 1]); M.c.push(this.c[v * 3], this.c[v * 3 + 1], this.c[v * 3 + 2]); } M.i.push(remap.get(v)); }
      const m = new THREE.Mesh(M.geometry(), mat); m.name = name; m.castShadow = true; m.receiveShadow = true; out.push(m);
    }
    return out;
  }
}
function faceNormal(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l];
}

// ---------------------------------------------------------------- the vine row: one 6 m segment on the canopy atlas (vine_leaf_col.png)
// atlas rows (v, flipY): canopy 1 .. 0.375, trunks 0.375 .. 0.1875, soil strip 0.1875 .. 0.031, post wood 0.031 .. 0
export const VINE_SEG = 6;
const VB = { c0: 0.381, c1: 0.995, t0: 0.19, t1: 0.372, s0: 0.035, s1: 0.184, w0: 0.004, w1: 0.027 };
export function vineSegmentGeo(far) {
  const L = VINE_SEG, h = L / 2, M = new Mesher(), up = (n) => { const l = Math.hypot(n[0], n[1] + 0.9, n[2]); return [n[0] / l, (n[1] + 0.9) / l, n[2] / l]; };
  const U = (x, off = 0) => x / 2 + off;   // 2 m of canopy per atlas width
  if (!far) {
    // the canopy wall each side: three bands bulging out at the middle (the trained shoots), ragged top and bottom from the atlas
    const prof = [[0.7, 0.2], [1.12, 0.36], [1.58, 0.34], [2.02, 0.16]];
    for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) {
      const [y0, z0] = prof[k], [y1, z1] = prof[k + 1], v0 = VB.c0 + (VB.c1 - VB.c0) * k / 3, v1 = VB.c0 + (VB.c1 - VB.c0) * (k + 1) / 3, off = sd > 0 ? 0.37 : 0;
      const n = up([0, (z1 - z0) * -sd * 0, sd]);
      const a = [-h, y0, sd * z0], b = [h, y0, sd * z0], c = [h, y1, sd * z1], d = [-h, y1, sd * z1];
      M.quad(a, b, c, d, [[U(-h, off), v0], [U(h, off), v0], [U(h, off), v1], [U(-h, off), v1]], [1, 1, 1], n);
    }
    // a centre card for depth seen along the row, and the top
    M.quad([-h, 0.85, 0], [h, 0.85, 0], [h, 1.9, 0], [-h, 1.9, 0], [[U(-h, 0.61), VB.c0 + 0.06], [U(h, 0.61), VB.c0 + 0.06], [U(h, 0.61), VB.c1 - 0.08], [U(-h, 0.61), VB.c1 - 0.08]], [0.8, 0.8, 0.8], [0, 1, 0]);
    M.quad([-h, 1.98, 0.3], [h, 1.98, 0.3], [h, 2.02, -0.3], [-h, 2.02, -0.3], [[U(-h, 0.2), 0.55], [U(h, 0.2), 0.55], [U(h, 0.2), 0.8], [U(-h, 0.2), 0.8]], [1, 1, 1], [0, 1, 0]);
    // the vine stocks (1 m apart) and a post at the start of the segment
    M.quad([-h, 0, 0.02], [h, 0, 0.02], [h, 0.78, 0.02], [-h, 0.78, 0.02], [[U(-h), VB.t0], [U(h), VB.t0], [U(h), VB.t1], [U(-h), VB.t1]], [1, 1, 1], up([0, 0, 1]));
    for (const [dx, dz] of [[0.045, 0], [0, 0.045]]) M.quad([-h - dx, -0.2, -dz], [-h + dx, -0.2, dz], [-h + dx, 2.15, dz], [-h - dx, 2.15, -dz], [[0.1, VB.w0], [0.13, VB.w0], [0.13, VB.w1], [0.1, VB.w1]], [1, 1, 1], [0, 0.3, 1]);
  } else {
    for (const sd of [-1, 1]) M.quad([-h, 0.7, sd * 0.3], [h, 0.7, sd * 0.3], [h, 2.02, sd * 0.24], [-h, 2.02, sd * 0.24], [[U(-h), VB.c0 + 0.02], [U(h), VB.c0 + 0.02], [U(h), VB.c1 - 0.03], [U(-h), VB.c1 - 0.03]], [1, 1, 1], [0, 0.6, sd * 0.8]);
    M.quad([-h, 2.0, 0.28], [h, 2.0, 0.28], [h, 2.0, -0.28], [-h, 2.0, -0.28], [[U(-h), 0.55], [U(h), 0.55], [U(h), 0.85], [U(-h), 0.85]], [1, 1, 1], [0, 1, 0]);
  }
  // the worked soil strip under the row
  M.quad([-h, 0.05, 0.9], [h, 0.05, 0.9], [h, 0.05, -0.9], [-h, 0.05, -0.9], [[U(-h), VB.s0], [U(h), VB.s0], [U(h), VB.s1], [U(-h), VB.s1]], [0.9, 0.9, 0.9], [0, 1, 0]);
  const g = M.geometry(); g.deleteAttribute('color'); return g;
}

// ---------------------------------------------------------------- Italian cypress (Cupressus sempervirens 'Stricta'): a dark flame
export function cypressGeo(seed, far) {
  const N = new Simplex(seed * 13 + 5), r = (k) => { const x = Math.sin(seed * 41.3 + k * 9.1) * 43758.5453; return x - Math.floor(x); };
  const H = 1, R = 0.085 + r(1) * 0.03, rows = far ? 9 : 22, segs = far ? 7 : 14, pts = [];
  for (let k = 0; k <= rows; k++) {
    const y = 0.05 + (k / rows) * (H - 0.05), u = (y - 0.05) / (H - 0.05);
    const rad = R * Math.pow(Math.sin(Math.PI / 2 * Math.min(1, u / 0.22)), 0.55) * Math.pow(1 - u, 0.8 + r(2) * 0.3) * 1.12;
    pts.push(new THREE.Vector2(Math.max(rad, k === rows ? 0 : 0.004), y));
  }
  const g = new THREE.LatheGeometry(pts, segs), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rr = Math.hypot(x, z); if (rr < 1e-4) continue;
    const n = 1 + 0.22 * N.noise3(x * 30, y * 9, z * 30) + 0.12 * N.noise3(x * 80, y * 26, z * 80), lean = (r(3) - 0.5) * 0.03 * y;
    p.setXYZ(i, x * n + lean, y, z * n);
  }
  g.computeVertexNormals();
  const trunk = new THREE.CylinderGeometry(0.012, 0.018, 0.09, far ? 4 : 6, 1, true); trunk.translate(0, 0.03, 0);
  return { crown: g, trunk };
}
// ---------------------------------------------------------------- olive tree: a short twisted trunk, a few silver-grey cushions
export function oliveGeo(seed, far) {
  const N = new Simplex(seed * 7 + 3), r = (k) => { const x = Math.sin(seed * 17.9 + k * 5.3) * 43758.5453; return x - Math.floor(x); };
  const wood = [], blobs = [], H = 2.2 + r(1) * 0.8;
  const limb = (a, b, r0, r1) => {
    const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3((r(a.x * 3 + 1) - 0.5) * 0.5, 0, (r(a.z * 3 + 2) - 0.5) * 0.5));
    const cv = new THREE.QuadraticBezierCurve3(a, mid, b), tg = new THREE.TubeGeometry(cv, far ? 2 : 5, 1, far ? 4 : 6, false), P = tg.attributes.position, Nn = tg.attributes.normal, ring = (far ? 4 : 6) + 1, n = far ? 2 : 5;
    for (let i = 0; i < P.count; i++) { const u = Math.floor(i / ring) / n, c = cv.getPoint(Math.min(1, u)), rr = r0 + (r1 - r0) * u; P.setXYZ(i, c.x + Nn.getX(i) * rr, c.y + Nn.getY(i) * rr, c.z + Nn.getZ(i) * rr); }
    tg.deleteAttribute('uv'); wood.push(tg);
  };
  const base = new THREE.Vector3(0, -0.3, 0), fork = new THREE.Vector3((r(2) - 0.5) * 0.6, H * 0.45, (r(3) - 0.5) * 0.6);
  limb(base, fork, 0.24, 0.17);
  const n = far ? 3 : 3 + Math.floor(r(4) * 3), ico = mergeVertices((() => { const q = new THREE.IcosahedronGeometry(1, far ? 1 : 2); q.deleteAttribute('normal'); q.deleteAttribute('uv'); return q; })());
  for (let k = 0; k < n; k++) {
    const an = k / n * Math.PI * 2 + r(10 + k), d = 0.9 + r(20 + k) * 1.0, tip = new THREE.Vector3(Math.cos(an) * d, H * (0.78 + r(30 + k) * 0.25), Math.sin(an) * d);
    if (!far) limb(fork, tip, 0.13, 0.05);
    const b = ico.clone(), P = b.attributes.position, sx = 1.2 + r(40 + k) * 0.7, sy = 0.8 + r(50 + k) * 0.35;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), wx = tip.x + x * sx, wy = tip.y + 0.35 + y * sy, wz = tip.z + z * sx, f = 1 + 0.32 * N.noise3(wx * 0.9, wy * 0.9, wz * 0.9) + 0.15 * N.noise3(wx * 2.6, wy * 2.6, wz * 2.6); P.setXYZ(i, tip.x + x * sx * f, tip.y + 0.35 + y * sy * f, tip.z + z * sx * f); }
    b.computeVertexNormals(); blobs.push(b);
  }
  const top = ico.clone(), P = top.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), f = 1 + 0.3 * N.noise3(x * 1.7 + 9, y * 1.7, z * 1.7); P.setXYZ(i, x * 1.6 * f, H * 1.05 + y * 0.9 * f, z * 1.6 * f); }
  top.computeVertexNormals(); blobs.push(top);
  const crown = mergeGeometries(blobs), trunk = mergeGeometries(wood); blobs.forEach((b) => b.dispose()); wood.forEach((w) => w.dispose());
  trunk.computeVertexNormals(); return { crown, trunk };
}

// ================================================================ [vine] photoreal pass: v2 vine rows, card-foliage cypress and olive
// vine_leaf2 atlas rows (v, flipY): canopy 1 .. 0.453 (2 m x 1.25 m, see-through), stocks 0.453 .. 0.281, inter-row ground
// 0.281 .. 0.031 (one row pitch across, worked soil under the row at its middle), post wood 0.031 .. 0
const V2 = { c0: 0.457, c1: 0.995, t0: 0.284, t1: 0.45, g0: 0.033, g1: 0.279, w0: 0.006, w1: 0.026 };
export const ROW_PITCH = 2.7;
/** { canopy, ground }: the canopy, stocks, post and wires on the atlas (alpha), and the inter-row ground strip (draped) */
export function vineSegmentGeo2(far, taper = false) {
  const L = VINE_SEG, h = L / 2, C = new Mesher(), G = new Mesher(), U = (x, o = 0) => x / 2 + o, n = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
  if (!far) {
    // [vine2] a VSP hedge with volume (was two smooth bulging sheets and a flat lid: from beside the road a flat slab with a
    // ruler-straight top). Three wavy, slightly crossed alpha-cut layers each side, 0.1-0.36 m off the row's plane (0.7 m
    // thick), each 1 m column with its own ragged top (0.0-0.32 m over the top wire), layers on different stretches of the
    // atlas so their holes do not line up; shaded toward the base and inside; loose shoots stand up over the top wire,
    // crossed in pairs. taper: the canopy thins and drops toward +x over the last half (the row's end, at its end post).
    const R = (k) => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    const tp = (x) => (taper ? 1 - 0.5 * Math.pow(Math.min(1, Math.max(0, x / h)), 1.4) : 1);
    const yB = 0.74, yW = 1.86, vAt = (y) => V2.c0 + 0.004 + (V2.c1 - V2.c0 - 0.008) * Math.min(1, (y - yB) / (2.2 - yB));
    for (const sd of [-1, 1]) [[0.36, 0.3, 1.0, 0.0], [0.24, 0.27, 0.82, 0.41], [0.11, 0.17, 0.62, 0.77]].forEach(([zT, zBt, dk, off], li) => {
      const cols = 6, X = [], top = [];
      for (let c = 0; c <= cols; c++) { const x = -h + L * c / cols; X.push(x); top.push(yW + (R(c * 3.1 + li * 7 + sd * 13) * 0.32 - 0.02) * (c === 0 || c === cols ? 0.6 : 1)); }
      for (let c = 0; c < cols; c++) {
        const xa = X[c], xb = X[c + 1], wa = Math.sin(xa * 1.7 + li * 2 + sd) * 0.05, wb = Math.sin(xb * 1.7 + li * 2 + sd) * 0.05;
        const ta = yB + (top[c] - yB) * tp(xa), tb = yB + (top[c + 1] - yB) * tp(xb), za = (z) => sd * (z * tp(xa) + wa), zb = (z) => sd * (z * tp(xb) + wb);
        const ua = U(xa, off), ub = U(xb, off), shB = dk * 0.55, shT = dk;
        C.quad([xa, yB, za(zBt)], [xb, yB, zb(zBt)], [xb, tb, zb(zT)], [xa, ta, za(zT)], [[ua, vAt(yB)], [ub, vAt(yB)], [ub, vAt(tb)], [ua, vAt(ta)]], [1, 1, 1], n(0, 0.35, sd), [[shB, shB, shB], [shB, shB, shB], [shT, shT, shT], [shT, shT, shT]]);
      }
    });
    for (let k = 0; k < 7; k++) {   // shoots over the top wire: the atlas's top band (single upright shoots), crossed pairs
      const x = -h + L * (k + 0.2 + 0.6 * R(k * 5.3)) / 7, f = tp(x), y0 = yB + (yW - 0.15 - yB) * f, ht = (0.45 + 0.35 * R(k * 2.9)) * f, w = 0.42, lean = (R(k * 8.1) - 0.5) * 0.3, u0 = R(k * 4.7) * 0.75;
      for (const a of [0.5, -0.5]) { const dz = Math.sin(a) * w / 2, dx = Math.cos(a) * w / 2;
        C.quad([x - dx, y0, -dz], [x + dx, y0, dz], [x + dx + lean, y0 + ht, dz], [x - dx + lean, y0 + ht, -dz], [[u0, 0.86], [u0 + 0.2, 0.86], [u0 + 0.2, 0.99], [u0, 0.99]], [0.95, 0.95, 0.95], n(0, 0.6, 1)); }
    }
    // stocks (1 m apart) in the row's plane, a second card across for depth
    C.quad([-h, 0, 0.01], [h, 0, 0.01], [h, 0.84, 0.01], [-h, 0.84, 0.01], [[U(-h), V2.t0], [U(h), V2.t0], [U(h), V2.t1], [U(-h), V2.t1]], [1, 1, 1], n(0, 0.5, 1));
    // [vine2] each stock also gets a card across the row (it was a flat cut-out seen edge-on from down the alley): the gnarled
    // trunks stand round, six per segment, on the atlas's own trunks (u 0.298 / 0.762 repeat every 2 m)
    for (const xt of [-2.476, -1.404, -0.476, 0.596, 1.524, 2.596]) { const ut = ((xt / 2) % 1 + 1) % 1; C.quad([xt, 0, -0.08], [xt, 0, 0.08], [xt, 0.86, 0.08], [xt, 0.86, -0.08], [[ut - 0.04, V2.t0], [ut + 0.04, V2.t0], [ut + 0.04, V2.t1], [ut - 0.04, V2.t1]], [0.92, 0.92, 0.92], [1, 0.3, 0]); }
    // a split chestnut post at the segment start: a real box
    const pw = 0.04, P = (x, y, z) => [x - h, y, z];
    for (const [a, b, nx, nz] of [[[-pw, -pw], [pw, -pw], 0, -1], [[pw, -pw], [pw, pw], 1, 0], [[pw, pw], [-pw, pw], 0, 1], [[-pw, pw], [-pw, -pw], -1, 0]])
      C.quad(P(a[0], -0.2, a[1]), P(b[0], -0.2, b[1]), P(b[0], 2.15, b[1]), P(a[0], 2.15, a[1]), [[0.1, V2.w0], [0.13, V2.w0], [0.13, V2.w1], [0.1, V2.w1]], [1, 1, 1], [nx, 0, nz]);
    // wires: the cordon wire and two catch wires each side (thin strips of the post's grey)
    for (const [y, z] of [[0.84, 0], [1.3, 0.2], [1.3, -0.2], [1.82, 0.26], [1.82, -0.26]]) C.quad([-h, y - 0.007, z], [h, y - 0.007, z], [h, y + 0.007, z], [-h, y + 0.007, z], [[0.3, V2.w0], [0.6, V2.w0], [0.6, V2.w1], [0.3, V2.w1]], [0.55, 0.55, 0.58], [0, 1, 0]);
  } else {
    for (const sd of [-1, 1]) C.quad([-h, 0.72, sd * 0.32], [h, 0.72, sd * 0.32], [h, 2.04, sd * 0.24], [-h, 2.04, sd * 0.24], [[U(-h), V2.c0 + 0.02], [U(h), V2.c0 + 0.02], [U(h), V2.c1 - 0.03], [U(-h), V2.c1 - 0.03]], [1, 1, 1], n(0, 0.8, sd));
    // [vine2] (no lid: seen from above in low sun the far rows' flat tops read as pale tiles; the soil strip's canopy band shows between the two sides)
  }
  // the ground strip: one row pitch wide, draped on the terrain in the vertex shader (drapeMaterial)
  const g = ROW_PITCH / 2, steps = far ? 1 : 3;
  if (far) {
    // [tells] far: the strip carries the row itself, a canopy-green band 1.1 m wide down its middle (lit side, shaded side) between
    // the soil, so the rows read as alternating canopy and soil stripes however the hill is turned to the eye (seen end-on the
    // far canopy cards were edge-on and the parcel read as a bare slab). Vertex colours on the soil texture; the near rows are unchanged.
    const w = 0.55, bands = [[-g, -w, [1, 1, 1]], [-w, 0, [0.4, 0.5, 0.27]], [0, w, [0.48, 0.58, 0.31]], [w, g, [1, 1, 1]]];
    for (const [z0, z1, c] of bands) { const v0 = V2.g0 + (V2.g1 - V2.g0) * (z0 + g) / (2 * g), v1 = V2.g0 + (V2.g1 - V2.g0) * (z1 + g) / (2 * g); G.quad([-h, 0, z1], [h, 0, z1], [h, 0, z0], [-h, 0, z0], [[U(-h), v1], [U(h), v1], [U(h), v0], [U(-h), v0]], c, [0, 1, 0]); }
    return { canopy: C.geometry(), ground: G.geometry() };
  }
  for (let k = 0; k < steps; k++) { const x0 = -h + L * k / steps, x1 = -h + L * (k + 1) / steps; for (let j = 0; j < 2; j++) { const z0 = -g + g * j, z1 = z0 + g, v0 = V2.g0 + (V2.g1 - V2.g0) * j / 2, v1 = V2.g0 + (V2.g1 - V2.g0) * (j + 1) / 2; G.quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [[U(x0), v1], [U(x1), v1], [U(x1), v0], [U(x0), v0]], [1, 1, 1], [0, 1, 0]); } }
  return { canopy: C.geometry(), ground: G.geometry() };
}
/** [vine2] a row's end post: a stout chestnut post (0.14 m) leaning out 14 deg, its anchor wire down to a peg 1.3 m further
 *  out, and a short brace; local +x points out of the row. On the canopy atlas's post wood (vine_leaf2). */
/** [vine3] the six stocks of a 6 m segment as real wood: gnarled, leaning trunks (tubes with knots and a twist) from the ground
 *  to the cordon wire, each with its cordon arms running along the wire both ways (the close-up detail over the cards). */
export function vineTrunkGeo(seed = 1) {
  const r = (k) => { const x = Math.sin(seed * 71.3 + k * 13.7) * 43758.5453; return x - Math.floor(x); }, parts = [];
  const tube = (pts, r0, r1, sides) => {
    const cv = new THREE.CatmullRomCurve3(pts), n = pts.length * 2, g = new THREE.TubeGeometry(cv, n, 1, sides, false), P = g.attributes.position, N = g.attributes.normal, ring = sides + 1;
    for (let i = 0; i < P.count; i++) { const u = Math.floor(i / ring) / n, c = cv.getPoint(Math.min(1, u)), knot = 1 + 0.35 * Math.max(0, Math.sin(u * 23 + seed * 3)) ** 6, rr = (r0 + (r1 - r0) * u) * knot; P.setXYZ(i, c.x + N.getX(i) * rr, c.y + N.getY(i) * rr, c.z + N.getZ(i) * rr); }
    g.deleteAttribute('uv'); parts.push(g);
  };
  for (const [k, xt] of [-2.476, -1.404, -0.476, 0.596, 1.524, 2.596].entries()) {
    const lx = (r(k) - 0.5) * 0.12, lz = (r(k + 9) - 0.5) * 0.14, top = [xt + lx * 0.4, 0.84, lz * 0.3];
    tube([new THREE.Vector3(xt, -0.12, 0), new THREE.Vector3(xt + lx * 0.6, 0.3, lz), new THREE.Vector3(xt + lx, 0.62, lz * 0.6), new THREE.Vector3(...top)], 0.06 + r(k + 3) * 0.02, 0.035, 4);
    for (const d of [-1, 1]) { const L = 0.42 + r(k * 2 + d) * 0.12; tube([new THREE.Vector3(...top), new THREE.Vector3(top[0] + d * L * 0.5, 0.86 + (r(k + d * 5) - 0.5) * 0.05, 0.015), new THREE.Vector3(top[0] + d * L, 0.85, 0)], 0.032, 0.016, 3); }
  }
  const g = mergeGeometries(parts); parts.forEach((q) => q.dispose()); g.computeVertexNormals(); return g;
}
export function endPostGeo() {
  const M = new Mesher(), w = 0.07, lean = 0.25, H = 2.25, top = [Math.sin(lean) * H, Math.cos(lean) * H];
  const P = (lx, y, lz) => [lx + top[0] * (y / top[1]), y, lz];
  const uv = [[0.1, V2.w0], [0.13, V2.w0], [0.13, V2.w1], [0.1, V2.w1]];
  for (const [a, b] of [[[-w, -w], [w, -w]], [[w, -w], [w, w]], [[w, w], [-w, w]], [[-w, w], [-w, -w]]]) M.quad(P(a[0], -0.3, a[1]), P(b[0], -0.3, b[1]), P(b[0], top[1], b[1]), P(a[0], top[1], a[1]), uv, [0.9, 0.86, 0.82]);
  M.quad(P(-w, top[1], w), P(w, top[1], w), P(w, top[1], -w), P(-w, top[1], -w), uv, [0.9, 0.86, 0.82], [0, 1, 0]);
  // the anchor wire (a thin strip, both sides) and the brace back into the row
  const t = [top[0], top[1] - 0.05], g = [1.3 + top[0], -0.05], d = 0.006;
  for (const sd of [1, -1]) M.quad([t[0], t[1], -d * sd], [g[0], g[1], -d * sd], [g[0], g[1], d * sd], [t[0], t[1], d * sd], [[0.3, V2.w0], [0.6, V2.w0], [0.6, V2.w1], [0.3, V2.w1]], [0.5, 0.5, 0.52], [0, 1, 0]);
  const b0 = [-1.6, 0], b1 = [top[0] * 0.55, top[1] * 0.55], bw = 0.04;
  for (const sd of [1, -1]) M.quad([b0[0], b0[1], -bw * sd], [b1[0], b1[1], -bw * sd], [b1[0], b1[1], bw * sd], [b0[0], b0[1], bw * sd], uv, [0.85, 0.8, 0.76], [0, 1, 0]);
  return M.geometry();
}
/** [vine2] a rose bush at a row's end (the old vigneron's early warning for mildew): a rounded green crown of leaf cards on
 *  the canopy atlas and blooms on the flower atlas (separate geometry: { leaves, blooms }), ~1.1 m tall */
export function roseGeo(seed) {
  const L = new Mesher(), F = new Mesher(), r = (k) => { const x = Math.sin(seed * 12.9 + k * 7.7) * 43758.5453; return x - Math.floor(x); };
  for (let k = 0; k < 46; k++) {
    const th = r(k) * Math.PI * 2, ph = Math.acos(1 - 1.7 * r(k + 0.5)), rr = 0.42 + 0.12 * r(k + 0.2), x = Math.sin(ph) * Math.cos(th) * rr, y = 0.55 + Math.cos(ph) * rr * 0.95, z = Math.sin(ph) * Math.sin(th) * rr, s = 0.42;
    const tx = -Math.sin(th) * s / 2, tz = Math.cos(th) * s / 2, u0 = r(k + 0.7) * 0.75, v0 = V2.c0 + 0.05 + r(k + 0.9) * 0.3, sh = 0.75 + 0.25 * Math.cos(ph);
    L.quad([x - tx, y - s / 2, z - tz], [x + tx, y - s / 2, z + tz], [x + tx, y + s / 2, z + tz], [x - tx, y + s / 2, z - tz], [[u0, v0], [u0 + 0.22, v0], [u0 + 0.22, v0 + 0.15], [u0, v0 + 0.15]], [sh * 0.8, sh, sh * 0.75], [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)]);
  }
  for (let k = 0; k < 16; k++) {   // blooms: the flower atlas's poppy heads (cells 0-2, top third), set into the crown's surface
    const th = r(k + 40) * Math.PI * 2, ph = Math.acos(1 - 1.3 * r(k + 40.5)), rr = 0.5, x = Math.sin(ph) * Math.cos(th) * rr, y = 0.55 + Math.cos(ph) * rr * 0.95, z = Math.sin(ph) * Math.sin(th) * rr, s = 0.16, c = Math.floor(r(k + 41) * 3);
    const tx = -Math.sin(th) * s / 2, tz = Math.cos(th) * s / 2;
    F.quad([x - tx, y - s / 2, z - tz], [x + tx, y - s / 2, z + tz], [x + tx, y + s / 2, z + tz], [x - tx, y + s / 2, z - tz], [[c / 8, 0.66], [(c + 1) / 8, 0.66], [(c + 1) / 8, 1], [c / 8, 1]], [1, 1, 1], [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)]);
  }
  const f = F.geometry(); f.deleteAttribute('color');
  return { leaves: L.geometry(), blooms: f };
}
/** cards on a crown: for each [centre, radius x, radius y] blob, cards facing outward at its surface */
function crownCards(M, blobs, n, size, seed, dark = 1, cells = null) {   // [vine3] cells [cols, rows]: each card shows one spray of an atlas (the 2K narrow-leaf sheet is 4 x 2 sprays)
  const r = (k) => { const x = Math.sin(seed * 31.7 + k * 7.3) * 43758.5453; return x - Math.floor(x); }; let k = 0;
  for (const [c, rx, ry] of blobs) for (let i = 0; i < n; i++, k++) {
    const u = r(k), v = r(k + 0.5), th = u * Math.PI * 2, ph = Math.acos(1 - 2 * (0.15 + v * 0.75)), nx = Math.sin(ph) * Math.cos(th), ny = Math.cos(ph), nz = Math.sin(ph) * Math.sin(th);
    const px = c.x + nx * rx * 0.92, py = c.y + ny * ry * 0.92, pz = c.z + nz * rx * 0.92, s = size * (0.8 + 0.4 * r(k + 0.3));
    // the card's plane: tangent to the surface, tilted up a little
    const tx = -Math.sin(th), tz = Math.cos(th), bx = -ny * Math.cos(th), by = Math.sin(ph) + 0.3, bz = -ny * Math.sin(th), bl = Math.hypot(bx, by, bz);
    const ax = tx * s / 2, az = tz * s / 2, ux = bx / bl * s * 0.65, uy = by / bl * s * 0.65, uz = bz / bl * s * 0.65, nn = [nx * 0.7, ny * 0.7 + 0.3, nz * 0.7];
    const shade = dark * (0.75 + 0.25 * (ny * 0.5 + 0.5));
    let uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    if (cells) { const ci = Math.floor(r(k + 0.77) * cells[0] * cells[1]), cu = ci % cells[0], cv = Math.floor(ci / cells[0]), u0 = cu / cells[0], v0 = cv / cells[1], du = 1 / cells[0], dv = 1 / cells[1]; uv = [[u0, v0], [u0 + du, v0], [u0 + du, v0 + dv], [u0, v0 + dv]]; }
    M.quad([px - ax - ux, py - uy, pz - az - uz], [px + ax - ux, py - uy, pz + az - uz], [px + ax + ux, py + uy, pz + az + uz], [px - ax + ux, py + uy, pz - az + uz], uv, [shade, shade, shade], nn);
  }
}
/** Italian cypress v2: a dark core (the shaded interior) under feathery sprig cards; unit height */
export function cypressGeo2(seed, far) {
  const base = cypressGeo(seed, far), core = base.crown, M = new Mesher(), r = (k) => { const x = Math.sin(seed * 41.3 + k * 9.1) * 43758.5453; return x - Math.floor(x); };
  // [vine] pass 3: many small cards (30 rings x 14 near) standing just proud of a slimmer core, so the silhouette is fine and feathered
  const R = 0.085 + r(1) * 0.03, rows = far ? 9 : 30, blobs = [];
  for (let k = 0; k < rows; k++) { const u = (k + 0.5) / rows, y = 0.05 + u * 0.95, rad = R * Math.pow(Math.sin(Math.PI / 2 * Math.min(1, u / 0.22)), 0.55) * Math.pow(1 - u, 0.8 + r(2) * 0.3) * 1.12; blobs.push([new THREE.Vector3(0, y, 0), Math.max(rad * 1.02, 0.01), 0.55 / rows]); }
  crownCards(M, blobs, far ? 6 : 14, far ? 0.09 : 0.048, seed, 1);
  const P = core.attributes.position; for (let i = 0; i < P.count; i++) { P.setX(i, P.getX(i) * 0.82); P.setZ(i, P.getZ(i) * 0.82); } core.computeVertexNormals();
  const cards = M.geometry(); return { core, cards, trunk: base.trunk };
}
/** olive v2: dark crown cushions under silver leaf-cluster cards */
export function oliveGeo2(seed, far) {
  const base = oliveGeo(seed, far), M = new Mesher(), r = (k) => { const x = Math.sin(seed * 17.9 + k * 5.3) * 43758.5453; return x - Math.floor(x); };
  base.crown.computeBoundingBox(); const bb = base.crown.boundingBox, c = new THREE.Vector3(); bb.getCenter(c); const rx = (bb.max.x - bb.min.x) / 2, ry = (bb.max.y - bb.min.y) / 2;
  const blobs = [[c, rx * 0.85, ry * 0.85]]; for (let k = 0; k < 4; k++) blobs.push([new THREE.Vector3(c.x + (r(k) - 0.5) * rx, c.y + (r(k + 3) - 0.3) * ry * 0.6, c.z + (r(k + 6) - 0.5) * rx), rx * 0.5, ry * 0.5]);
  crownCards(M, blobs, far ? 4 : 14, far ? 1.6 : 1.1, seed, 1);
  return { crown: base.crown, cards: M.geometry(), trunk: base.trunk };
}
/** [vine] olive v3: a short split trunk of two or three gnarled leaders, and an open crown of separate leaf clumps (small dark
 *  cores under silver leaf cards) with sky between them */
export function oliveGeo3(seed, far) {
  const N = new Simplex(seed * 11 + 7), r = (k) => { const x = Math.sin(seed * 23.9 + k * 4.7) * 43758.5453; return x - Math.floor(x); };
  const wood = [], cores = [], M = new Mesher(), seg = far ? 3 : 5, rad = far ? 4 : 6;
  const limb = (pts, r0, r1) => {
    const cv = new THREE.CatmullRomCurve3(pts), tg = new THREE.TubeGeometry(cv, seg, 1, rad, false), P = tg.attributes.position, Nn = tg.attributes.normal, ring = rad + 1;
    for (let i = 0; i < P.count; i++) { const u = Math.floor(i / ring) / seg, c = cv.getPoint(Math.min(1, u)), k = 1 + 0.5 * N.noise3(c.x * 3, c.y * 3, c.z * 3) * (1 - u * 0.7), rr = (r0 + (r1 - r0) * u) * k; P.setXYZ(i, c.x + Nn.getX(i) * rr, c.y + Nn.getY(i) * rr, c.z + Nn.getZ(i) * rr); }
    tg.deleteAttribute('uv'); wood.push(tg);
  };
  // [vine3] the bole: short, thick and twisted (a Tuscan olive is all trunk at the base), splitting at ~0.8 m into the leaders
  { const tw = (r(60) - 0.5) * 0.5; limb([new THREE.Vector3(0, -0.35, 0), new THREE.Vector3(0.08 + tw * 0.2, 0.2, -0.05), new THREE.Vector3(-0.06, 0.55, 0.07 + tw * 0.2), new THREE.Vector3(0.05, 0.85, 0)], 0.34, 0.24);
    if (!far) limb([new THREE.Vector3(0.18, -0.3, 0.1), new THREE.Vector3(0.24, 0.25, 0.16), new THREE.Vector3(0.16, 0.7, 0.1)], 0.16, 0.1); }   // a second stem fused to the bole (the split, hollow look)
  const leaders = 2 + Math.floor(r(1) * 2), tips = [];
  for (let k = 0; k < leaders; k++) {
    const a = k / leaders * Math.PI * 2 + r(2 + k), lean = 0.35 + r(5 + k) * 0.3, h = 1.6 + r(8 + k) * 0.7;
    const p0 = new THREE.Vector3(Math.cos(a) * 0.1, 0.6, Math.sin(a) * 0.1), p1 = new THREE.Vector3(Math.cos(a) * 0.3 + (r(11 + k) - 0.5) * 0.3, h * 0.45, Math.sin(a) * 0.3), p2 = new THREE.Vector3(Math.cos(a) * (0.5 + lean), h, Math.sin(a) * (0.5 + lean));
    limb([p0, p1, p2], 0.2, 0.09);
    for (let j = 0; j < 4; j++) { const b = a + (j - 1.5) * 0.7 + (r(20 + k * 3 + j) - 0.5) * 0.4, d = 0.9 + r(30 + k * 3 + j) * 0.9, t = new THREE.Vector3(p2.x + Math.cos(b) * d, h + 0.5 + r(40 + k * 3 + j) * 0.9, p2.z + Math.sin(b) * d); if (!far) limb([p2, p2.clone().lerp(t, 0.5).add(new THREE.Vector3(0, 0.25, 0)), t], 0.08, 0.03); tips.push(t); }
  }
  const ico = mergeVertices((() => { const q = new THREE.IcosahedronGeometry(1, 1); q.deleteAttribute('normal'); q.deleteAttribute('uv'); return q; })()), blobs = [];
  for (const t of tips) {
    const sx = 0.75 + r(t.x * 9) * 0.35, sy = 0.5 + r(t.z * 7) * 0.2, b = ico.clone(), P = b.attributes.position;
    for (let i = 0; i < P.count; i++) P.setXYZ(i, t.x + P.getX(i) * sx * 0.55, t.y + P.getY(i) * sy * 0.55, t.z + P.getZ(i) * sx * 0.55);
    b.computeVertexNormals(); cores.push(b); blobs.push([t, sx * 1.05, sy * 1.1]);
  }
  crownCards(M, blobs, far ? 7 : 26, far ? 1.25 : 0.78, seed, 1, [4, 2]);   // [vine3] a dense, rounded crown, one spray of the 2K atlas per card
  const crown = mergeGeometries(cores), trunk = mergeGeometries(wood); cores.forEach((b) => b.dispose()); wood.forEach((w) => w.dispose()); trunk.computeVertexNormals();
  return { crown, cards: M.geometry(), trunk };
}
/** foliage cards: alpha-tested, double-sided, lit through from behind when you look toward the sun (sunDir: world, toward the sun) */
export function leafMaterial(map, normalMap, { color = 0xffffff, sunDir, sunColor = 0xffc890, transl = 0.55, alphaTest = 0.42, rough = 0.8, vtx = true, shiftV = 0, fade = null, under = 1 } = {}) {   // [vine3] under: the leaves' backs this much lighter (an olive's silver undersides)
  const m = new THREE.MeshStandardMaterial({ map, normalMap, color, alphaTest, side: THREE.DoubleSide, roughness: rough, metalness: 0, vertexColors: vtx });
  const sd = (sunDir || new THREE.Vector3(0, 1, 0)).clone().normalize(), sc = new THREE.Color(sunColor);
  m.onBeforeCompile = (sh) => {
    atmosInject(sh);   // [vine2] setting onBeforeCompile hides the prototype hook (atmos.js installAtmos): without this the canopy had no fog and no terrain / far shadow
    sh.uniforms.uSunW = { value: sd }; sh.uniforms.uSunC = { value: sc }; sh.uniforms.uTransl = { value: transl };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLeafW;')
      // [vine2] shiftV > 0: every instance reads the canopy band (v > shiftV) from its own place along the atlas, so the
      // canopy never repeats segment after segment down a row (the stocks, posts and soil keep their places)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#if defined(USE_INSTANCING) && defined(USE_MAP)\nif (' + shiftV.toFixed(3) + ' > 0.0 && vMapUv.y > ' + shiftV.toFixed(3) + ') { float lsh = floor(fract(instanceMatrix[3].x * 0.1373 + instanceMatrix[3].z * 0.2917) * 8.0) * 0.25; vMapUv.x += lsh;\n#ifdef USE_NORMALMAP\nvNormalMapUv.x += lsh;\n#endif\n}\n#endif').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n{ vec4 lw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nlw = instanceMatrix * lw;\n#endif\nvLeafW = (modelMatrix * lw).xyz; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLeafW; uniform vec3 uSunW, uSunC; uniform float uTransl;')
      // [vine2] fade [d0, d1, dir]: a dithered cross-fade with distance (dir -1: gone by d1, the near canopy; +1: in by d1,
      // the far slab drawn under it in the near chunks), so the LOD swap is not a pop; TAA smooths the dither
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (under !== 1 ? 'if (!gl_FrontFacing) diffuseColor.rgb *= vec3(' + under.toFixed(2) + ', ' + (under * 1.03).toFixed(2) + ', ' + (under * 1.08).toFixed(2) + ');' : ''))
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n' + (fade ? '{ float fq = smoothstep(' + fade[0].toFixed(1) + ', ' + fade[1].toFixed(1) + ', length(vLeafW - cameraPosition)); float dz = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (' + (fade[2] > 0 ? 'dz > fq' : 'dz < fq') + ') discard; }' : ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec3 vd = normalize(vLeafW - cameraPosition); float bl = pow(max(dot(vd, uSunW), 0.0), 3.0); totalEmissiveRadiance += diffuseColor.rgb * uSunC * (bl * uTransl + 0.04); }');
  };
  m.customProgramCacheKey = () => 'vineleaf-' + transl + '-' + alphaTest + '-' + shiftV + '-' + (fade ? fade.join('_') : '') + '-' + under;
  return m;
}
/** [tells] a leaf material (leafMaterial) whose vertices keep their own height over the ground: each one is dropped onto the
 *  baked height field (terrain.hRT) plus its height in the instance (the far vine rows follow the hill as it rolls instead of
 *  standing in straight 6 m chords that step where the slope changes). Material-level, so the near rows are untouched. */
export function drapeLeaf(m, terrain, lift = 0) {
  const ob = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    ob.call(m, sh, r);
    sh.uniforms.tTH = { value: terrain.hRT.texture }; sh.uniforms.uMapV = { value: new THREE.Vector4(terrain.ox, terrain.oz, 1 / terrain.cell, lift) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      uniform sampler2D tTH; uniform vec4 uMapV;
      float dTerrH(vec2 w){ vec2 fp = (w - uMapV.xy) * uMapV.z - 0.5; vec2 fl = floor(fp); vec2 f = fp - fl; ivec2 i0 = ivec2(fl); ivec2 mx = textureSize(tTH, 0) - 1;
        float a = texelFetch(tTH, clamp(i0, ivec2(0), mx), 0).r, b = texelFetch(tTH, clamp(i0 + ivec2(1, 0), ivec2(0), mx), 0).r;
        float c = texelFetch(tTH, clamp(i0 + ivec2(0, 1), ivec2(0), mx), 0).r, d = texelFetch(tTH, clamp(i0 + ivec2(1, 1), ivec2(0), mx), 0).r;
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { mat4 toW = modelMatrix;
        #ifdef USE_INSTANCING
        toW = modelMatrix * instanceMatrix;
        #endif
        vec4 w = toW * vec4(transformed, 1.0), f = toW * vec4(transformed.x, 0.0, transformed.z, 1.0); w.y = dTerrH(w.xz) + (w.y - f.y) + uMapV.w; transformed = (inverse(toW) * w).xyz; }`);
  };
  m.customProgramCacheKey = () => key.call(m) + '-drape' + lift;
  return m;
}
/** [vine2] chain the global atmosphere (height fog, sun in-scatter colour, baked terrain shadow, far shadow map) into a material
 *  that sets its own onBeforeCompile: an own hook hides Material.prototype.onBeforeCompile (atmos.js installAtmos), so such a
 *  material drew with no fog at all. That was Vineyard's "white glaze only on some textures": the terrain, walls and houses
 *  were fogged toward the pale horizon while the vine rows, their soil strips, the cypress and olive cards and the flowers
 *  were not, so every far parcel stood out as a crisp unfogged band against a washed-out hill. */
export function withAtmos(m) {
  const ob = m.onBeforeCompile, key = m.customProgramCacheKey;
  if (!ob || ob === THREE.Material.prototype.onBeforeCompile) return m;
  m.onBeforeCompile = function (sh, r) { atmosInject(sh); ob.call(this, sh, r); };
  m.customProgramCacheKey = function () { return (key ? key.call(this) : '') + '|atm'; };
  return m;
}
/** an instanced strip that lies on the terrain: each vertex is dropped onto the baked height field (terrain.hRT) */
export function drapeMaterial(terrain, params, lift = 0.05) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, ...params });
  m.onBeforeCompile = (sh) => {
    atmosInject(sh);   // [vine2] fogged and shadowed like the terrain it lies on (it was the hard-edged unfogged band on every far hill)
    sh.uniforms.tTH = { value: terrain.hRT.texture }; sh.uniforms.uMapV = { value: new THREE.Vector4(terrain.ox, terrain.oz, 1 / terrain.cell, lift) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      uniform sampler2D tTH; uniform vec4 uMapV;
      float dTerrH(vec2 w){ vec2 fp = (w - uMapV.xy) * uMapV.z - 0.5; vec2 fl = floor(fp); vec2 f = fp - fl; ivec2 i0 = ivec2(fl); ivec2 mx = textureSize(tTH, 0) - 1;
        float a = texelFetch(tTH, clamp(i0, ivec2(0), mx), 0).r, b = texelFetch(tTH, clamp(i0 + ivec2(1, 0), ivec2(0), mx), 0).r;
        float c = texelFetch(tTH, clamp(i0 + ivec2(0, 1), ivec2(0), mx), 0).r, d = texelFetch(tTH, clamp(i0 + ivec2(1, 1), ivec2(0), mx), 0).r;
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { mat4 toW = modelMatrix;
        #ifdef USE_INSTANCING
        toW = modelMatrix * instanceMatrix;
        #endif
        vec4 w = toW * vec4(transformed, 1.0); w.y = dTerrH(w.xz) + uMapV.w; transformed = (inverse(toW) * w).xyz; }`);
  };
  m.customProgramCacheKey = () => 'vinedrape-' + lift;
  return m;
}

/** a wall slab w x h, depth d, with arched holes [{ x (centre), w, spring (height where the arch starts) }]; local x across, y up, z through */
export function archWallGeo(w, h, holes, d, tile = 2.6) {
  const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, h); sh.lineTo(-w / 2, h); sh.lineTo(-w / 2, 0);
  for (const o of holes) { const r = o.w / 2, p = new THREE.Path(); p.moveTo(o.x - r, o.y0 ?? 0.01); p.lineTo(o.x + r, o.y0 ?? 0.01); p.lineTo(o.x + r, o.spring); p.absarc(o.x, o.spring, r, 0, Math.PI, false); p.lineTo(o.x - r, o.y0 ?? 0.01); sh.holes.push(p); }
  const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -d / 2); g.computeVertexNormals();
  const uv = g.attributes.uv, P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) { const ny = Math.abs(N.getY(i)), nz = Math.abs(N.getZ(i)); uv.setXY(i, (nz > 0.5 || ny > 0.5 ? P.getX(i) : P.getZ(i)) / tile, (ny > 0.5 ? P.getZ(i) : P.getY(i)) / tile); }
  return g;
}
/** a flat arched opening, 1 wide x 1 tall (spring at 0.62), facing +z: dark glass, doors and the shade inside a portal */
export function archOpeningGeo() {
  const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0.5, 0.62); s.absarc(0, 0.62, 0.5, 0, Math.PI, false); s.lineTo(-0.5, 0);
  const g = new THREE.ShapeGeometry(s, 8); return g;
}

// ---------------------------------------------------------------- chunked two-level instancing
// items: [{ x, y, z, yaw, sc, sy?, pitch?, roll?, col?: THREE.Color, v: variant index, m?: Matrix4 }]
// variants: [{ near: [{ geometry, material }], far: [{ geometry, material }] }]. Near within `near` m of the camera, far out to `far`.
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function lodInstances(level, name, items, variants, { chunk = 96, near = 140, far = 1200, castNear = true, castFar = false, hideBelow = 0 } = {}) {   // [vine3] hideBelow: chunks nearer than this draw nothing (a closer set takes over there)
  const groups = new Map();
  for (const it of items) { const key = Math.floor(it.x / chunk) + ',' + Math.floor(it.z / chunk) + ',' + it.v; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(it); }
  const root = new THREE.Group(); root.name = 'vine:' + name; level.root.add(root);
  const chunks = [];
  // [perf] the far band is one instanced mesh per variant and part (refilled from the chunks in that band when one changes
  // band) instead of one per chunk: the far chunks out to `far` were most of Vineyard's ~890 draw calls (olives, cypresses,
  // vine rows: variants x parts x every chunk). The near band stays chunked (its full-detail meshes keep per-chunk frustum
  // and shadow culling). ?nofarmerge: the old per-chunk far meshes (A/B).
  const MERGE = !(typeof location !== 'undefined' && /[?&]nofarmerge\b/.test(location.search));
  const FAR = variants.map((V, v) => ({ v, n: 0, meshes: [], attr: null, cols: null, dirty: true }));
  for (const list of groups.values()) {
    const V = variants[list[0].v], n = list.length, arr = new Float32Array(n * 16), cols = list[0].col ? new Float32Array(n * 3) : null; let cx = 0, cz = 0;
    let rad = 0;
    list.forEach((it, i) => {
      if (it.m) it.m.toArray(arr, i * 16);
      else { _e.set(it.pitch || 0, it.yaw || 0, it.roll || 0, 'YXZ'); _q.setFromEuler(_e); _m.compose(_p.set(it.x, it.y, it.z), _q, _s.set(it.sc, it.sc * (it.sy || 1), it.sc)); _m.toArray(arr, i * 16); }
      if (cols) it.col.toArray(cols, i * 3); cx += it.x / n; cz += it.z / n;
    });
    const mk = (parts, cast) => parts.map((pt) => {
      const im = new THREE.InstancedMesh(pt.geometry, pt.material, n); im.instanceMatrix = new THREE.InstancedBufferAttribute(arr, 16);
      if (cols) im.instanceColor = new THREE.InstancedBufferAttribute(cols, 3);
      im.castShadow = cast; im.receiveShadow = true; im.computeBoundingSphere(); im.frustumCulled = true; im.visible = false; root.add(im); return im;
    });
    for (const it of list) rad = Math.max(rad, Math.hypot(it.x - cx, it.z - cz));
    const F = FAR[list[0].v]; if (V.far && MERGE) F.n += n;
    chunks.push({ x: cx, z: cz, r: rad, near: mk(V.near, castNear), far: V.far && !MERGE ? mk(V.far, castFar) : [], hasFar: !!V.far, arr, cols, n, F, state: -1 });
  }
  for (const F of FAR) {
    const V = variants[F.v]; if (!V || !V.far || !F.n) continue;
    F.attr = new THREE.InstancedBufferAttribute(new Float32Array(F.n * 16), 16); F.attr.setUsage(THREE.DynamicDrawUsage);
    if (chunks.some((c) => c.F === F && c.cols)) { F.cols = new THREE.InstancedBufferAttribute(new Float32Array(F.n * 3).fill(1), 3); F.cols.setUsage(THREE.DynamicDrawUsage); }
    F.meshes = V.far.map((pt) => {
      const im = new THREE.InstancedMesh(pt.geometry, pt.material, F.n); im.instanceMatrix = F.attr; if (F.cols) im.instanceColor = F.cols;
      im.count = 0; im.castShadow = castFar; im.receiveShadow = true; im.frustumCulled = false; im.visible = false; root.add(im); return im;
    });
    { let k = 0; for (const c of chunks) if (c.F === F && c.hasFar) { F.attr.array.set(c.arr, k * 16); if (F.cols && c.cols) F.cols.array.set(c.cols, k * 3); k += c.n; } }   // every instance written once (reflect.js sizes the set by its instances)
  }
  for (const F of FAR) if (F.meshes.length) (level.viewSets || (level.viewSets = [])).push({ ms: F.meshes, move: 30 });   // [viewcull]
  const refill = (F) => {
    let k = 0; const A = F.attr.array, C = F.cols && F.cols.array;
    for (const c of chunks) if (c.F === F && c.hasFar && (c.state === 1 || (c.state === 0 && !c.near.length))) { A.set(c.arr, k * 16); if (C && c.cols) C.set(c.cols, k * 3); k += c.n; }
    F.attr.clearUpdateRanges(); F.attr.addUpdateRange(0, Math.max(1, k) * 16); F.attr.needsUpdate = true;
    if (F.cols) { F.cols.clearUpdateRanges(); F.cols.addUpdateRange(0, Math.max(1, k) * 3); F.cols.needsUpdate = true; }
    for (const m of F.meshes) { m.count = k; m.visible = k > 0; m.boundingSphere = null; }
    F.dirty = false;
  };
  const kN = (level.q && level.q.lodK) || 1, n2 = (near * kN) ** 2, f2 = far ** 2, h2 = (hideBelow * kN) ** 2;
  let acc = 1; const last = new THREE.Vector3(1e9, 0, 0);
  const update = (cam) => {
    for (const c of chunks) {
      const d = Math.max(0, Math.hypot(c.x - cam.position.x, c.z - cam.position.z) - c.r * 0.85), d2 = d * d, st = d2 < h2 ? -1 : d2 < n2 ? 0 : d2 < f2 ? 1 : 2;   // the nearest part of the chunk decides
      if (st === c.state) continue; c.state = st; c.F.dirty = true;
      for (const m of c.near) m.visible = st === 0; for (const m of c.far) m.visible = st === 1 || (st === 0 && !c.near.length);
    }
    for (const F of FAR) if (F.dirty && F.meshes.length) refill(F);
    last.copy(cam.position);
  };
  level.updaters.push((dt, t, cam) => { if (!cam) return; acc += dt || 0.016; if (acc < 0.2 && last.distanceToSquared(cam.position) < 25) return; acc = 0; update(cam); });
  return { chunks: chunks.length, count: items.length, update };
}

/** [vine2] the ground between the vine rows (the near strips): it sampled the canopy atlas's painted soil band, a set of
 *  horizontal stripes that read as streaks smeared along every row. Now real textures in world meters: tilled soil (vine_soil,
 *  Poly Haven farm_soil) under the row and a grassed alley (grass + dry grass) between rows, the alley's tractor tracks
 *  pressed into it (bare, darker), weeds breaking into the soil, all with low-frequency patchiness.
 *  The strip's v runs across it (g0..g1 = alley middle, row, alley middle): the band the old UVs used. */
export function rowGroundMaterial(terrain, soil, grass, dry, g0, g1) {
  const m = drapeMaterial(terrain, { map: soil.map, roughness: 0.97, color: 0xffffff }, 0.04);
  const ob = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    ob.call(m, sh, r);
    sh.uniforms.tGr = { value: grass.map }; sh.uniforms.tDry = { value: dry.map }; sh.uniforms.uBand = { value: new THREE.Vector2(g0, g1) };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tGr, tDry; uniform vec2 uBand;
      float rgH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float rgN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rgH(i), rgH(i + vec2(1, 0)), f.x), mix(rgH(i + vec2(0, 1)), rgH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `{
        vec2 wp = vAtW.xz; float acr = abs(clamp((vMapUv.y - uBand.x) / (uBand.y - uBand.x), 0.0, 1.0) - 0.5) * 2.0;   // 0 under the row, 1 at the alley's middle
        vec3 so = texture2D(map, wp / 3.0).rgb, gr = texture2D(tGr, wp / 2.2 + 0.31).rgb, dr = texture2D(tDry, wp / 2.6 + 0.73).rgb;
        float pn = rgN(wp * 0.35) * 0.6 + rgN(wp * 1.3) * 0.4;
        float grassW = smoothstep(0.38, 0.62, acr + (pn - 0.5) * 0.5);                                   // the grassed alley, a ragged edge
        float track = 1.0 - smoothstep(0.05, 0.13, abs(acr - 0.6 + (rgN(wp * 0.7) - 0.5) * 0.05));    // a tractor wheel track 0.55 m off the alley's middle
        float weeds = smoothstep(0.72, 0.9, rgN(wp * 0.9 + 7.0)) * (1.0 - grassW);
        vec3 g = mix(gr, dr, smoothstep(0.3, 0.75, rgN(wp * 0.22 + 3.0)));
        vec3 c = mix(so, g, max(grassW * (1.0 - track * 0.85), weeds * 0.8));
        c = mix(c, so * vec3(0.72, 0.68, 0.64), track * 0.75);                                         // compacted, darker earth in the track
        c *= 0.86 + 0.28 * pn;
        diffuseColor.rgb *= c;
      }`);
  };
  m.customProgramCacheKey = () => 'vinerowground';
  return m;
}

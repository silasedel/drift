// [vine] Geometry kit for Vineyard Hills: a small mesher (textured boxes, roofs, quads with metre UVs), the vine-row segment
// (near and far versions on one canopy atlas), Italian cypress and olive tree geometry, and a chunked two-level instancer.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Simplex } from '../core/noise.js';

// ---------------------------------------------------------------- mesher: positions, normals, uvs, colours, one material
export class Mesher {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  // quad a,b,c,d (counter-clockwise seen from the front), uvs [[u,v] x4], colour [r,g,b]
  quad(a, b, c, d, uvs, col = [1, 1, 1], nrm = null) {
    const o = this.count, n = nrm || faceNormal(a, b, c);
    for (const [k, q] of [a, b, c, d].entries()) { this.p.push(q[0], q[1], q[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(uvs[k][0], uvs[k][1]); this.c.push(col[0], col[1], col[2]); }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  tri(a, b, c, uvs, col = [1, 1, 1]) {
    const o = this.count, n = faceNormal(a, b, c);
    for (const [k, q] of [a, b, c].entries()) { this.p.push(q[0], q[1], q[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(uvs[k][0], uvs[k][1]); this.c.push(col[0], col[1], col[2]); }
    this.i.push(o, o + 1, o + 2);
  }
  // an upright box (no bottom face) centred at (x, z), from y0 to y1, sx along its own x, sz along its own z, turned by yaw; UVs in metres / tile
  box(x, z, y0, y1, sx, sz, yaw, tile = 3, col = [1, 1, 1], top = true) {
    const c = Math.cos(yaw), s = Math.sin(yaw), hx = sx / 2, hz = sz / 2;
    const P = (lx, lz, y) => [x + lx * c + lz * s, y, z - lx * s + lz * c];
    const k = (x + z) * 0.37 % 7;   // a per-box texture offset
    const faces = [[[-hx, hz], [hx, hz], sx], [[hx, hz], [hx, -hz], sz], [[hx, -hz], [-hx, -hz], sx], [[-hx, -hz], [-hx, hz], sz]];
    for (const [[ax, az], [bx, bz], L] of faces) {
      this.quad(P(ax, az, y0), P(bx, bz, y0), P(bx, bz, y1), P(ax, az, y1), [[k, y0 / tile], [k + L / tile, y0 / tile], [k + L / tile, y1 / tile], [k, y1 / tile]], col);
    }
    if (top) this.quad(P(-hx, hz, y1), P(hx, hz, y1), P(hx, -hz, y1), P(-hx, -hz, y1), [[0, 0], [sx / tile, 0], [sx / tile, sz / tile], [0, sz / tile]], col);
  }
  // gable roof over a box: ridge along the box's x; eave height y0, pitch (rad), overhang oh. Gable triangles go to `walls`.
  gable(x, z, y0, sx, sz, yaw, pitch, oh, tile, col, walls, wcol, wtile = 3) {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, lz, y) => [x + lx * c + lz * s, y, z - lx * s + lz * c];
    const hx = sx / 2 + oh, hz = sz / 2 + oh, rise = (sz / 2) * Math.tan(pitch), yr = y0 + rise, ye = y0 - oh * Math.tan(pitch), sl = Math.hypot(hz, yr - ye);
    this.quad(P(-hx, hz, ye), P(hx, hz, ye), P(hx, 0, yr), P(-hx, 0, yr), [[0, 0], [2 * hx / tile, 0], [2 * hx / tile, sl / tile], [0, sl / tile]], col);
    this.quad(P(hx, -hz, ye), P(-hx, -hz, ye), P(-hx, 0, yr), P(hx, 0, yr), [[0, 0], [2 * hx / tile, 0], [2 * hx / tile, sl / tile], [0, sl / tile]], col);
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
    return yr;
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

// ---------------------------------------------------------------- chunked two-level instancing
// items: [{ x, y, z, yaw, sc, sy?, pitch?, roll?, col?: THREE.Color, v: variant index, m?: Matrix4 }]
// variants: [{ near: [{ geometry, material }], far: [{ geometry, material }] }]. Near within `near` m of the camera, far out to `far`.
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function lodInstances(level, name, items, variants, { chunk = 96, near = 140, far = 1200, castNear = true, castFar = false } = {}) {
  const groups = new Map();
  for (const it of items) { const key = Math.floor(it.x / chunk) + ',' + Math.floor(it.z / chunk) + ',' + it.v; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(it); }
  const root = new THREE.Group(); root.name = 'vine:' + name; level.root.add(root);
  const chunks = [];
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
    chunks.push({ x: cx, z: cz, r: rad, near: mk(V.near, castNear), far: V.far ? mk(V.far, castFar) : [], state: -1 });
  }
  const kN = (level.q && level.q.lodK) || 1, n2 = (near * kN) ** 2, f2 = far ** 2;
  let acc = 1; const last = new THREE.Vector3(1e9, 0, 0);
  const update = (cam) => {
    for (const c of chunks) {
      const d = Math.max(0, Math.hypot(c.x - cam.position.x, c.z - cam.position.z) - c.r * 0.85), d2 = d * d, st = d2 < n2 ? 0 : d2 < f2 ? 1 : 2;   // the nearest part of the chunk decides
      if (st === c.state) continue; c.state = st;
      for (const m of c.near) m.visible = st === 0; for (const m of c.far) m.visible = st === 1 || (st === 0 && !c.near.length);
    }
    last.copy(cam.position);
  };
  level.updaters.push((dt, t, cam) => { if (!cam) return; acc += dt || 0.016; if (acc < 0.2 && last.distanceToSquared(cam.position) < 25) return; acc = 0; update(cam); });
  return { chunks: chunks.length, count: items.length, update };
}

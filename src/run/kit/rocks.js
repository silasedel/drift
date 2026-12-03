// DRIFTLINE II — natural obstacle kit (rock / ice).
//
// Every builder is a pure function (opts) => Part[] with Part = { geometry, mat, solid }.
// Geometry: local space, metres, Y up, attributes position / normal / color (vertex tint).
// The returned array also carries a non-enumerable-ish `info` object with gameplay numbers
// (clear openings, extents) for whoever places the piece.
//
// Technique: shapes are authored as signed distance fields built from structured operations
// (strata tables, jointed block lattices, lofted profiles, carved openings) and meshed with a
// feature-preserving dual-contouring pass, so ledges and fracture faces come out as real hard
// edges. Ambient occlusion is sampled from the field itself and baked into vertex colour.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RNG, Simplex, clamp, lerp, smoothstep } from '../../core/noise.js';

const PI = Math.PI, TAU = PI * 2;

// ───────────────────────────────────────────────────────────── scalar helpers
export function hash3(i, j, k, seed) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683) ^ Math.imul(seed, 962287);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export const smin = (a, b, k) => { const h = k - Math.abs(a - b); return h > 0 ? Math.min(a, b) - h * h * 0.25 / k : Math.min(a, b); };
export const smax = (a, b, k) => { const h = k - Math.abs(a - b); return h > 0 ? Math.max(a, b) + h * h * 0.25 / k : Math.max(a, b); };
const sdBox = (x, y, z, hx, hy, hz) => {
  const qx = Math.abs(x) - hx, qy = Math.abs(y) - hy, qz = Math.abs(z) - hz;
  const ax = qx > 0 ? qx : 0, ay = qy > 0 ? qy : 0, az = qz > 0 ? qz : 0;
  const m = qx > qy ? (qx > qz ? qx : qz) : (qy > qz ? qy : qz);
  return Math.sqrt(ax * ax + ay * ay + az * az) + (m < 0 ? m : 0);
};
const sdEll = (x, y, z, rx, ry, rz) => {
  const ax = x / rx, ay = y / ry, az = z / rz;
  const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
  const bx = ax / rx, by = ay / ry, bz = az / rz;
  const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
  return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(rx, ry, rz);
};

// "Blocky" value noise: constant inside each lattice cell, steep (but continuous) ramps of
// half-width e (in cell units) at the cell faces. Gives jointed-block offsets that dual
// contouring can resolve into crisp fracture steps.
export function blocky(u, v, w, eu, ev, ew, seed) {
  u -= 0.5; v -= 0.5; w -= 0.5;
  const i = Math.floor(u), j = Math.floor(v), k = Math.floor(w);
  const fu = u - i, fv = v - j, fw = w - k;
  const wu = fu <= 0.5 - eu ? 0 : fu >= 0.5 + eu ? 1 : smoothstep(0.5 - eu, 0.5 + eu, fu);
  const wv = fv <= 0.5 - ev ? 0 : fv >= 0.5 + ev ? 1 : smoothstep(0.5 - ev, 0.5 + ev, fv);
  const ww = fw <= 0.5 - ew ? 0 : fw >= 0.5 + ew ? 1 : smoothstep(0.5 - ew, 0.5 + ew, fw);
  let s = 0;
  for (let c = 0; c < 8; c++) {
    const a = (c & 1) ? wu : 1 - wu; if (a === 0) continue;
    const b = (c & 2) ? wv : 1 - wv; if (b === 0) continue;
    const d = (c & 4) ? ww : 1 - ww; if (d === 0) continue;
    s += a * b * d * hash3(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2), seed);
  }
  return s;
}

// ───────────────────────────────────────────────────────────── dual contouring
// sdf(x,y,z) < 0 inside. Returns { pos, idx, nrm (smooth, from field), ao }.
// The field is capped just inside the bounds, so the result is always a closed surface.
// opts.slack: max amount the field deviates from a ~1-Lipschitz base (displacement amplitude).
export function polygonize(sdf, bmin, bmax, cell, o = {}) {
  const slack = o.slack ?? 0, lip = o.lip ?? 1.35;
  const ox = bmin[0], oy = bmin[1], oz = bmin[2];
  const nx = Math.max(2, Math.ceil((bmax[0] - ox) / cell)), ny = Math.max(2, Math.ceil((bmax[1] - oy) / cell)), nz = Math.max(2, Math.ceil((bmax[2] - oz) / cell));
  const X1 = ox + nx * cell, Y1 = oy + ny * cell, Z1 = oz + nz * cell;
  const cap = cell * 0.6;
  const f = (x, y, z) => {
    const d = sdf(x, y, z);
    let b = ox - x, t = x - X1; if (t > b) b = t;
    t = oy - y; if (t > b) b = t; t = y - Y1; if (t > b) b = t;
    t = oz - z; if (t > b) b = t; t = z - Z1; if (t > b) b = t;
    b += cap;
    return d > b ? d : b;
  };
  const sx = nx + 1, sy = ny + 1, sxy = sx * sy;
  const D = new Float32Array(sx * sy * (nz + 1)).fill(NaN);
  const cellVert = new Int32Array(nx * ny * nz).fill(-1);
  const getD = (i, j, k) => {
    const q = i + sx * j + sxy * k; let v = D[q];
    if (v !== v) { v = f(ox + i * cell, oy + j * cell, oz + k * cell); if (v === 0) v = 1e-7; D[q] = v; }
    return v;
  };
  const hp = [];            // hermite data: x,y,z,nx,ny,nz
  const hm = [];            // i,j,k,axis,sign
  const edgeMap = new Map();
  const tol = cell * 0.01, ge = cell * 0.03;
  const getH = (i, j, k, axis) => {
    const key = (i + sx * j + sxy * k) * 3 + axis;
    let h = edgeMap.get(key); if (h !== undefined) return h;
    const ax = axis === 0 ? 1 : 0, ay = axis === 1 ? 1 : 0, az = axis === 2 ? 1 : 0;
    const d0 = getD(i, j, k), d1 = getD(i + ax, j + ay, k + az);
    const px = ox + i * cell, py = oy + j * cell, pz = oz + k * cell;
    let a = 0, fa = d0, b = 1, fb = d1, t = fa / (fa - fb);
    for (let it = 0; it < 3; it++) {
      const tc = t * cell, ft = f(px + ax * tc, py + ay * tc, pz + az * tc);
      if (Math.abs(ft) < tol) break;
      if ((ft < 0) === (fa < 0)) { a = t; fa = ft; } else { b = t; fb = ft; }
      const tn = a + (b - a) * fa / (fa - fb), lo = a + (b - a) * 0.1, hi = b - (b - a) * 0.1;
      t = tn < lo ? lo : tn > hi ? hi : tn;
    }
    const x = px + ax * t * cell, y = py + ay * t * cell, z = pz + az * t * cell;
    const f1 = f(x + ge, y - ge, z - ge), f2 = f(x - ge, y - ge, z + ge), f3 = f(x - ge, y + ge, z - ge), f4 = f(x + ge, y + ge, z + ge);
    let gx = f1 - f2 - f3 + f4, gy = -f1 - f2 + f3 + f4, gz = -f1 + f2 - f3 + f4;
    const gl = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= gl; gy /= gl; gz /= gl;
    h = hm.length / 5;
    hp.push(x, y, z, gx, gy, gz);
    hm.push(i, j, k, axis, d0 < 0 ? 1 : -1);
    edgeMap.set(key, h);
    return h;
  };
  const pos = [], vn = [];
  const EDGES = [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1, 0, 1, 1, 0, 0, 0, 2, 1, 0, 0, 2, 0, 1, 0, 2, 1, 1, 0, 2];
  const hs = new Int32Array(12);
  const cellVertex = (i, j, k) => {
    const ci = i + nx * (j + ny * k);
    let v = cellVert[ci]; if (v !== -1) return v;
    let neg = 0;
    for (let c = 0; c < 8; c++) if (getD(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2)) < 0) neg++;
    if (neg === 0 || neg === 8) { cellVert[ci] = -2; return -2; }
    let n = 0;
    for (let e = 0; e < 48; e += 4) {
      const ei = i + EDGES[e], ej = j + EDGES[e + 1], ek = k + EDGES[e + 2], ax = EDGES[e + 3];
      const d0 = getD(ei, ej, ek), d1 = getD(ei + (ax === 0 ? 1 : 0), ej + (ax === 1 ? 1 : 0), ek + (ax === 2 ? 1 : 0));
      if ((d0 < 0) !== (d1 < 0)) hs[n++] = getH(ei, ej, ek, ax);
    }
    let mx = 0, my = 0, mz = 0, sxn = 0, syn = 0, szn = 0;
    for (let q = 0; q < n; q++) { const h = hs[q] * 6; mx += hp[h]; my += hp[h + 1]; mz += hp[h + 2]; sxn += hp[h + 3]; syn += hp[h + 4]; szn += hp[h + 5]; }
    mx /= n; my /= n; mz /= n;
    let a00 = 0.12, a01 = 0, a02 = 0, a11 = 0.12, a12 = 0, a22 = 0.12, b0 = 0, b1 = 0, b2 = 0;
    for (let q = 0; q < n; q++) {
      const h = hs[q] * 6, nxx = hp[h + 3], nyy = hp[h + 4], nzz = hp[h + 5];
      const dd = nxx * (hp[h] - mx) + nyy * (hp[h + 1] - my) + nzz * (hp[h + 2] - mz);
      a00 += nxx * nxx; a01 += nxx * nyy; a02 += nxx * nzz; a11 += nyy * nyy; a12 += nyy * nzz; a22 += nzz * nzz;
      b0 += nxx * dd; b1 += nyy * dd; b2 += nzz * dd;
    }
    const c00 = a11 * a22 - a12 * a12, c01 = a02 * a12 - a01 * a22, c02 = a01 * a12 - a02 * a11;
    const det = a00 * c00 + a01 * c01 + a02 * c02;
    let px = mx, py = my, pz = mz;
    if (Math.abs(det) > 1e-9) {
      const c11 = a00 * a22 - a02 * a02, c12 = a01 * a02 - a00 * a12, c22 = a00 * a11 - a01 * a01;
      px += (c00 * b0 + c01 * b1 + c02 * b2) / det;
      py += (c01 * b0 + c11 * b1 + c12 * b2) / det;
      pz += (c02 * b0 + c12 * b1 + c22 * b2) / det;
      // an ill-conditioned solve that leaves the cell falls back toward the mass point
      const x0 = ox + i * cell, y0 = oy + j * cell, z0 = oz + k * cell, m = cell * 0.08;
      if (px < x0 - m || px > x0 + cell + m || py < y0 - m || py > y0 + cell + m || pz < z0 - m || pz > z0 + cell + m) {
        let t = 1;
        const lim = (p, c, lo) => { const d = p - c; if (d > 1e-9) t = Math.min(t, (lo + cell - c) / d); else if (d < -1e-9) t = Math.min(t, (lo - c) / d); };
        lim(px, mx, x0); lim(py, my, y0); lim(pz, mz, z0);
        t = Math.max(0, t) * 0.6;
        px = mx + (px - mx) * t; py = my + (py - my) * t; pz = mz + (pz - mz) * t;
      }
    }
    v = pos.length / 3;
    pos.push(px, py, pz);
    const nl = Math.sqrt(sxn * sxn + syn * syn + szn * szn) || 1;
    vn.push(sxn / nl, syn / nl, szn / nl);
    cellVert[ci] = v;
    return v;
  };
  // narrow band: 2x2x2 blocks whose centre is close enough to the surface
  const thr = cell * 1.74 * lip + slack;
  for (let bk = 0; bk < nz; bk += 2) for (let bj = 0; bj < ny; bj += 2) for (let bi = 0; bi < nx; bi += 2) {
    const ci = Math.min(bi + 1, nx), cj = Math.min(bj + 1, ny), ck = Math.min(bk + 1, nz);
    if (Math.abs(getD(ci, cj, ck)) > thr) continue;
    const i1 = Math.min(bi + 2, nx), j1 = Math.min(bj + 2, ny), k1 = Math.min(bk + 2, nz);
    for (let k = bk; k < k1; k++) for (let j = bj; j < j1; j++) for (let i = bi; i < i1; i++) cellVertex(i, j, k);
  }
  // quads (one per sign-changing edge)
  const idx = [];
  const P = pos;
  for (let h = 0, H = hm.length / 5; h < H; h++) {
    const i = hm[h * 5], j = hm[h * 5 + 1], k = hm[h * 5 + 2], ax = hm[h * 5 + 3], sg = hm[h * 5 + 4];
    let v0, v1, v2, v3;
    if (ax === 0) { v0 = cellVertex(i, j - 1, k - 1); v1 = cellVertex(i, j, k - 1); v2 = cellVertex(i, j, k); v3 = cellVertex(i, j - 1, k); }
    else if (ax === 1) { v0 = cellVertex(i - 1, j, k - 1); v1 = cellVertex(i - 1, j, k); v2 = cellVertex(i, j, k); v3 = cellVertex(i, j, k - 1); }
    else { v0 = cellVertex(i - 1, j - 1, k); v1 = cellVertex(i, j - 1, k); v2 = cellVertex(i, j, k); v3 = cellVertex(i - 1, j, k); }
    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) continue;
    if (sg < 0) { const t = v1; v1 = v3; v3 = t; }
    const dx = P[v0 * 3] - P[v2 * 3], dy = P[v0 * 3 + 1] - P[v2 * 3 + 1], dz = P[v0 * 3 + 2] - P[v2 * 3 + 2];
    const ex = P[v1 * 3] - P[v3 * 3], ey = P[v1 * 3 + 1] - P[v3 * 3 + 1], ez = P[v1 * 3 + 2] - P[v3 * 3 + 2];
    if (dx * dx + dy * dy + dz * dz <= ex * ex + ey * ey + ez * ez) {
      if (v0 !== v1 && v1 !== v2 && v0 !== v2) idx.push(v0, v1, v2);
      if (v0 !== v2 && v2 !== v3 && v0 !== v3) idx.push(v0, v2, v3);
    } else {
      if (v0 !== v1 && v1 !== v3 && v0 !== v3) idx.push(v0, v1, v3);
      if (v1 !== v2 && v2 !== v3 && v1 !== v3) idx.push(v1, v2, v3);
    }
  }
  // drop small disconnected islands (floating crumbs left by erosion)
  const V = pos.length / 3, ao = new Float32Array(V);
  let tris = idx;
  if (o.islands !== false && idx.length) {
    const par = new Int32Array(V); for (let i = 0; i < V; i++) par[i] = i;
    const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]), b = find(idx[t + 1]), c = find(idx[t + 2]); if (b !== a) par[b] = a; if (c !== a) par[find(c)] = a; }
    const cnt = new Int32Array(V); let mx = 0;
    for (let t = 0; t < idx.length; t += 3) { const r = find(idx[t]); if (++cnt[r] > mx) mx = cnt[r]; }
    const need = Math.max(o.minIsland ?? 40, mx * (o.islandFrac ?? 0.1));
    tris = [];
    for (let t = 0; t < idx.length; t += 3) if (cnt[find(idx[t])] >= need) tris.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  // field-sampled ambient occlusion
  const h1 = cell * (o.ao1 ?? 1.1), h2 = cell * (o.ao2 ?? 3.6);
  for (let v = 0; v < V; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], nxx = vn[v * 3], nyy = vn[v * 3 + 1], nzz = vn[v * 3 + 2];
    const d1 = sdf(x + nxx * h1, y + nyy * h1, z + nzz * h1), d2 = sdf(x + nxx * h2, y + nyy * h2, z + nzz * h2);
    const occ = 0.45 * clamp(1 - d1 / h1, 0, 1) + 0.55 * clamp(1 - d2 / h2, 0, 1);
    ao[v] = 1 - occ;
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(tris), nrm: new Float32Array(vn), ao };
}

// ───────────────────────────────────────────────────────────── crease normals
// Splits vertices where adjacent faces differ by more than the crease angle.
// colorFn(x,y,z, nx,ny,nz, ao, out, srcVertex) fills out[0..2].
export function meshToGeometry(m, creaseDeg = 40, colorFn = null) {
  const { pos, idx } = m, V = pos.length / 3, F = idx.length / 3;
  const cosT = Math.cos(creaseDeg * PI / 180);
  const fn = new Float32Array(F * 3), fu = new Float32Array(F * 3);
  const cnt = new Uint32Array(V + 1);
  for (let f = 0; f < F; f++) {
    const a = idx[f * 3] * 3, b = idx[f * 3 + 1] * 3, c = idx[f * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.sqrt(x * x + y * y + z * z) || 1e-12;
    fn[f * 3] = x; fn[f * 3 + 1] = y; fn[f * 3 + 2] = z;
    fu[f * 3] = x / l; fu[f * 3 + 1] = y / l; fu[f * 3 + 2] = z / l;
    cnt[idx[f * 3] + 1]++; cnt[idx[f * 3 + 1] + 1]++; cnt[idx[f * 3 + 2] + 1]++;
  }
  for (let v = 0; v < V; v++) cnt[v + 1] += cnt[v];
  const fill = cnt.slice(0, V), adj = new Uint32Array(F * 3);
  for (let c = 0; c < F * 3; c++) adj[fill[idx[c]]++] = c;
  const oPos = [], oNrm = [], oSrc = [], oIdx = new Uint32Array(F * 3);
  const gN = [], gR = [], gV = [];
  for (let v = 0; v < V; v++) {
    gN.length = 0; gR.length = 0; gV.length = 0;
    for (let q = cnt[v]; q < cnt[v + 1]; q++) {
      const c = adj[q], f = (c / 3) | 0, f3 = f * 3;
      const ux = fu[f3], uy = fu[f3 + 1], uz = fu[f3 + 2];
      let g = -1;
      for (let t = 0; t < gV.length; t++) if (gR[t * 3] * ux + gR[t * 3 + 1] * uy + gR[t * 3 + 2] * uz > cosT) { g = t; break; }
      if (g < 0) { g = gV.length; gV.push(oSrc.length); oSrc.push(v); gR.push(ux, uy, uz); gN.push(0, 0, 0); }
      gN[g * 3] += fn[f3]; gN[g * 3 + 1] += fn[f3 + 1]; gN[g * 3 + 2] += fn[f3 + 2];
      oIdx[c] = gV[g];
    }
    for (let t = 0; t < gV.length; t++) {
      const x = gN[t * 3], y = gN[t * 3 + 1], z = gN[t * 3 + 2], l = Math.sqrt(x * x + y * y + z * z) || 1;
      oPos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
      oNrm.push(x / l, y / l, z / l);
    }
  }
  const N = oSrc.length, col = new Float32Array(N * 3), out = [1, 1, 1];
  for (let i = 0; i < N; i++) {
    if (colorFn) {
      const s = oSrc[i];
      colorFn(oPos[i * 3], oPos[i * 3 + 1], oPos[i * 3 + 2], oNrm[i * 3], oNrm[i * 3 + 1], oNrm[i * 3 + 2], m.ao ? m.ao[s] : 1, out, s);
      col[i * 3] = clamp(out[0], 0.2, 1.6); col[i * 3 + 1] = clamp(out[1], 0.2, 1.6); col[i * 3 + 2] = clamp(out[2], 0.2, 1.6);
    } else { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 1; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(oPos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(oNrm), 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(oIdx, 1));
  return g;
}

// ───────────────────────────────────────────────────────────── triangle soup (explicit modelling)
// Used for built structures and basalt columns. Collects coloured triangles, welds by position,
// then derives crease normals so curved runs shade smooth and block edges stay hard.
export class Soup {
  constructor() { this.p = []; this.c = []; }
  get tris() { return this.p.length / 9; }
  tri(a, b, c, ca, cb = ca, cc = ca) {
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.c.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
  }
  // a,b,c,d counter-clockwise seen from outside
  quad(a, b, c, d, ca, cb = ca, cc = cb, cd = ca) { this.tri(a, b, c, ca, cb, cc); this.tri(a, c, d, ca, cc, cd); }
  // 8 corners: bottom ring p0..p3 (counter-clockwise seen from above), top ring p4..p7 above them.
  // colB/colT tint bottom/top rings; colTop tints the top face.
  hexa(p, colB, colT = colB, colTop = colT, skipBottom = false, skipTop = false) {
    for (let i = 0; i < 4; i++) { const j = (i + 1) & 3; this.quad(p[i], p[j], p[j + 4], p[i + 4], colB, colB, colT, colT); }
    if (!skipTop) this.quad(p[4], p[5], p[6], p[7], colTop);
    if (!skipBottom) this.quad(p[3], p[2], p[1], p[0], colB);
  }
  // prism from a polygon ring (array of [x,y,z], CCW seen from +axis side) swept to a second ring
  loft(r0, r1, c0, c1 = c0, cap0 = false, cap1 = false) {
    const n = r0.length;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(r0[i], r0[j], r1[j], r1[i], c0, c0, c1, c1); }
    if (cap1) for (let i = 1; i < n - 1; i++) this.tri(r1[0], r1[i], r1[i + 1], c1);
    if (cap0) for (let i = 1; i < n - 1; i++) this.tri(r0[0], r0[i + 1], r0[i], c0);
  }
  append(o, m = null) {
    if (!m) { for (let i = 0; i < o.p.length; i++) this.p.push(o.p[i]); }
    else { const e = m.elements; for (let i = 0; i < o.p.length; i += 3) { const x = o.p[i], y = o.p[i + 1], z = o.p[i + 2]; this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); } }
    for (let i = 0; i < o.c.length; i++) this.c.push(o.c[i]);
  }
  // tintFn(x,y,z, nx,ny,nz, col /* in-out [r,g,b] */) applied per corner before de-duplication
  build(creaseDeg = 30, tintFn = null) {
    const p = this.p, c = this.c, n = p.length / 3;
    if (!n) return null;
    // weld by position
    const cap = 1 << Math.ceil(Math.log2(n * 2 + 16)), table = new Int32Array(cap).fill(-1);
    const wpos = [], widx = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
      const qx = Math.round(x * 500), qy = Math.round(y * 500), qz = Math.round(z * 500);
      let h = (Math.imul(qx, 73856093) ^ Math.imul(qy, 19349663) ^ Math.imul(qz, 83492791)) & (cap - 1);
      for (;;) {
        const t = table[h];
        if (t < 0) { table[h] = wpos.length / 3; widx[i] = wpos.length / 3; wpos.push(x, y, z); break; }
        if (Math.round(wpos[t * 3] * 500) === qx && Math.round(wpos[t * 3 + 1] * 500) === qy && Math.round(wpos[t * 3 + 2] * 500) === qz) { widx[i] = t; break; }
        h = (h + 1) & (cap - 1);
      }
    }
    // drop degenerate triangles
    const keep = [];
    for (let f = 0; f < n / 3; f++) { const a = widx[f * 3], b = widx[f * 3 + 1], d = widx[f * 3 + 2]; if (a !== b && b !== d && a !== d) keep.push(f); }
    const idx = new Uint32Array(keep.length * 3);
    for (let q = 0; q < keep.length; q++) { const f = keep[q]; idx[q * 3] = widx[f * 3]; idx[q * 3 + 1] = widx[f * 3 + 1]; idx[q * 3 + 2] = widx[f * 3 + 2]; }
    const g0 = meshToGeometry({ pos: new Float32Array(wpos), idx }, creaseDeg, null);
    const gp = g0.attributes.position.array, gn = g0.attributes.normal.array, gi = g0.index.array;
    // re-split by colour so per-block tints stay crisp
    const map = new Map(), oP = [], oN = [], oC = [], oI = new Uint32Array(gi.length), col = [1, 1, 1];
    for (let q = 0; q < keep.length; q++) for (let k = 0; k < 3; k++) {
      const src = keep[q] * 3 + k, v = gi[q * 3 + k];
      col[0] = c[src * 3]; col[1] = c[src * 3 + 1]; col[2] = c[src * 3 + 2];
      if (tintFn) tintFn(gp[v * 3], gp[v * 3 + 1], gp[v * 3 + 2], gn[v * 3], gn[v * 3 + 1], gn[v * 3 + 2], col);
      const r = Math.round(clamp(col[0], 0, 2) * 40), gg = Math.round(clamp(col[1], 0, 2) * 40), b = Math.round(clamp(col[2], 0, 2) * 40);
      const key = v * 1048576 + r * 10000 + gg * 100 + b;
      let o = map.get(key);
      if (o === undefined) { o = oP.length / 3; map.set(key, o); oP.push(gp[v * 3], gp[v * 3 + 1], gp[v * 3 + 2]); oN.push(gn[v * 3], gn[v * 3 + 1], gn[v * 3 + 2]); oC.push(r / 40, gg / 40, b / 40); }
      oI[q * 3 + k] = o;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(oP), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(oN), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(oC), 3));
    g.setIndex(new THREE.BufferAttribute(oI, 1));
    return g;
  }
}

export function mergeGeos(list) {
  const l = list.filter(Boolean);
  if (!l.length) return null;
  return l.length === 1 ? l[0] : mergeGeometries(l, false);
}
export function makeParts(byMat, info = {}) {
  const parts = [];
  for (const key of Object.keys(byMat)) {
    const [mat, flag] = key.split(':');
    const g = mergeGeos([].concat(byMat[key]));
    if (g) { g.computeBoundingBox(); g.computeBoundingSphere(); parts.push({ geometry: g, mat, solid: flag !== 'deco' }); }
  }
  parts.info = info;
  return parts;
}

// ───────────────────────────────────────────────────────────── rock "lithology"
// A Rock bundles the erosion displacement field (>= 0, erode-only, so nominal clearances are
// never intruded) and the vertex-colour recipe for a style.
function makeLayers(rng, y0, y1, tMin, tMax, amp) {
  const step = 0.2, n = Math.ceil((y1 - y0) / step) + 8;
  const inset = new Float32Array(n), tint = new Float32Array(n), warm = new Float32Array(n), hard = new Float32Array(n);
  let y = 0, wasHard = rng.chance(0.5);
  while (y < n) {
    const isHard = wasHard ? rng.chance(0.25) : rng.chance(0.8);
    let th = rng.range(tMin, tMax) * (isHard ? 1 : 0.8);
    if (isHard && rng.chance(0.22)) th *= 2.4;                 // massive cliff-former
    const h = isHard ? rng.range(0.78, 1) : rng.range(0.0, 0.5);
    const cnt = Math.max(2, Math.round(th / step));
    const tv = isHard ? rng.range(0.84, 1.0) : rng.range(0.66, 0.9);
    const special = rng.next(), wv = rng.range(-1, 1);
    for (let i = 0; i < cnt && y + i < n; i++) {
      const f = i / cnt;
      inset[y + i] = isHard ? amp * ((1 - h) * 0.35 + 0.22 * smoothstep(0.75, 1, f)) : amp * (0.4 + 0.6 * (1 - h)) * Math.pow(f, 0.55);
      hard[y + i] = isHard ? 1 : 0.25;
      let t = tv;
      if (special < 0.1) t = 1.0; else if (special < 0.2) t = 0.6;       // pale / dark marker beds
      if (!isHard) t *= 0.9 + 0.1 * Math.sin(f * 9);
      tint[y + i] = t; warm[y + i] = wv;
    }
    y += cnt; wasHard = isHard;
  }
  // small box filter so the ledge steps are steep but continuous
  const sm = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = -1; k <= 1; k++) { const q = i + k; if (q >= 0 && q < n) { s += inset[q]; c++; } } sm[i] = s / c; }
  return { inset: sm, tint, warm, hard, y0, inv: 1 / step, n };
}
function layAt(arr, L, y) {
  const u = (y - L.y0) * L.inv;
  if (u <= 0) return arr[0];
  if (u >= L.n - 1) return arr[L.n - 1];
  const i = u | 0, f = u - i;
  return arr[i] + (arr[i + 1] - arr[i]) * f;
}

// s = characteristic feature size in metres (roughly a strata bed / joint block).
export function makeRock(style, seed, s, yMin, yMax) {
  const sx = new Simplex(seed * 31 + 7), rng = new RNG(seed * 131 + 5);
  const st = style === 'granite' || style === 'ice' ? style : 'sandstone';
  const R = { style: st, s, sx, mat: st === 'ice' ? 'ice' : 'rock' };
  if (st === 'sandstone') {
    const amp = 0.5 * s, fl = 0.22 * s;
    const L = makeLayers(rng, yMin - 4 * s, yMax + 4 * s, 0.3 * s, 1.15 * s, amp);
    const dipx = rng.range(-0.05, 0.05), dipz = rng.range(-0.04, 0.04), wf = 1 / (9 * s), ff = 1 / (1.3 * s);
    const yy = (x, y, z) => y + dipx * x + dipz * z + 0.4 * s * sx.noise2(x * wf, z * wf);
    R.maxDisp = amp + fl + 0.25 * s; R.avgDisp = 0.37 * s;
    R.crease = 46;
    R.disp = (x, y, z) => {
      const w = yy(x, y, z);
      const fw = layAt(L.hard, L, w);
      const flute = 0.5 + 0.5 * sx.noise3(x * ff, y * ff * 0.16, z * ff);
      const lump = 0.5 + 0.5 * sx.noise3(x * ff * 0.23 + 9, y * ff * 0.23, z * ff * 0.23);
      return layAt(L.inset, L, w) + fl * fw * flute * flute + 0.25 * s * lump;
    };
    R.color = (x, y, z, nx, ny, nz, ao, out) => {
      const w = yy(x, y, z) + 0.12 * s * sx.noise3(x * ff * 2, y * ff * 2, z * ff * 2);
      let v = layAt(L.tint, L, w), wm = layAt(L.warm, L, w);
      const steep = 1 - Math.abs(ny);
      // desert varnish / seep streaks on steep faces
      const stv = sx.noise3(x * ff * 1.7 + 31, y * ff * 0.09, z * ff * 1.7);
      v *= 1 - 0.3 * smoothstep(0.2, 0.75, stv) * smoothstep(0.35, 0.8, steep);
      v *= 0.42 + 0.58 * ao;
      if (ny < -0.15) v *= 1 - 0.3 * smoothstep(-0.15, -0.8, ny);
      const top = smoothstep(0.5, 0.85, ny);              // wind-blown deposit on ledges and tops
      v = lerp(v, 0.98 * (0.75 + 0.25 * ao), top * 0.7);
      wm = lerp(wm, 0.6, top);
      out[0] = v * (1 + 0.035 * wm); out[1] = v; out[2] = v * (1 - 0.05 * wm);
    };
    return R;
  }
  // jointed rock (granite) and ice share the lattice machinery
  const ice = st === 'ice';
  const yaw = rng.range(0, PI), t1 = rng.range(-0.14, 0.14) * (ice ? 2 : 1), t2 = rng.range(-0.14, 0.14) * (ice ? 2 : 1);
  const cy = Math.cos(yaw), syw = Math.sin(yaw);
  // joint frame: yaw about Y then shear the vertical joints (cheap tilt)
  const B = ice ? [0.85 * s, 3.2 * s, 0.85 * s] : [1.5 * s, 1.15 * s, 1.5 * s];
  const b2 = ice ? 0.42 : 0.36, A1 = (ice ? 0.62 : 0.55) * s, A2 = (ice ? 0.2 : 0.17) * s, A3 = 0.22 * s;
  const rw = (ice ? 0.03 : 0.04) * s;                     // joint ramp half-width in metres
  const seedA = seed * 7 + 1, seedB = seed * 7 + 2;
  const jf = (x, y, z, o) => {
    const px = cy * x + syw * z + t1 * y, pz = -syw * x + cy * z + t2 * y;
    let u = px / B[0], v = y / B[1], w = pz / B[2];
    const kv = Math.floor(v);
    u += 0.37 * sx.noise2(u * 0.31, kv * 0.7 + 3) + (ice ? 0 : 0.5 * hash3(kv, 0, 0, seedA));
    w += 0.37 * sx.noise2(w * 0.31 + 11, kv * 0.7);
    v += 0.25 * sx.noise2(px / (B[0] * 5), pz / (B[2] * 5));
    o[0] = u; o[1] = v; o[2] = w;
  };
  const tmp = [0, 0, 0];
  R.maxDisp = A1 + A2 + A3; R.avgDisp = 0.47 * s;
  R.crease = ice ? 24 : 36;
  R.disp = (x, y, z) => {
    jf(x, y, z, tmp);
    const u = tmp[0], v = tmp[1], w = tmp[2];
    let d = A1 * blocky(u, v, w, rw / B[0], rw / B[1], rw / B[2], seedA);
    d += A2 * blocky(u / b2 + 0.3, v / b2, w / b2 + 0.7, rw / (B[0] * b2), rw / (B[1] * b2), rw / (B[2] * b2), seedB);
    d += A3 * (0.5 + 0.5 * sx.noise3(x / (4 * s), y / (4 * s), z / (4 * s)));
    return d;
  };
  R.color = (x, y, z, nx, ny, nz, ao, out) => {
    jf(x, y, z, tmp);
    const u = tmp[0] - 0.5, v = tmp[1] - 0.5, w = tmp[2] - 0.5;
    const id = hash3(Math.round(u), Math.round(v), Math.round(w), seedA + 9);
    const fu = Math.abs(u - Math.round(u)), fv = Math.abs(v - Math.round(v)), fw = Math.abs(w - Math.round(w));
    const joint = Math.max(fu, fv, fw);                    // 0.5 at a joint plane
    const steep = 1 - Math.abs(ny);
    if (ice) {
      let v0 = 0.8 + 0.2 * id;
      const deep = (1 - ao) * 0.9 + smoothstep(0.42, 0.5, joint) * 0.25;
      const top = smoothstep(0.45, 0.85, ny);
      let r = v0 * (1 - 0.6 * deep), g = v0 * (1 - 0.34 * deep), b = v0 * (1 - 0.1 * deep);
      r = lerp(r, 1.0, top * 0.85); g = lerp(g, 1.0, top * 0.85); b = lerp(b, 1.0, top * 0.85);
      if (ny < -0.2) { const k = 0.25 * smoothstep(-0.2, -0.8, ny); r *= 1 - k * 1.4; g *= 1 - k * 0.8; b *= 1 - k * 0.3; }
      out[0] = r; out[1] = g; out[2] = b;
      return;
    }
    let val = 0.8 + 0.2 * id;
    val *= 1 - 0.22 * smoothstep(0.4, 0.5, joint);
    const stv = sx.noise3(x / (0.9 * s) + 31, y / (11 * s), z / (0.9 * s));
    val *= 1 - 0.22 * smoothstep(0.25, 0.8, stv) * smoothstep(0.4, 0.8, steep);
    val *= 0.4 + 0.6 * ao;
    if (ny < -0.15) val *= 1 - 0.28 * smoothstep(-0.15, -0.8, ny);
    const top = smoothstep(0.55, 0.9, ny);
    val = lerp(val, 0.97 * (0.7 + 0.3 * ao), top * 0.6);
    const wm = (id - 0.5) * 1.2;
    out[0] = val * (1 + 0.025 * wm); out[1] = val; out[2] = val * (1 - 0.03 * wm);
  };
  return R;
}

// Run the mesher for a rock SDF and colour it. hook(x,y,z,nx,ny,nz,ao,out) may post-tint.
function rockMesh(rock, sdf, bmin, bmax, cell, hook = null, o = {}) {
  const m = polygonize(sdf, bmin, bmax, cell, { slack: rock.maxDisp + (o.slack || 0), lip: o.lip, ao1: o.ao1, ao2: o.ao2 });
  if (o.map) { const P = m.pos, t = [0, 0, 0]; m.local = P.slice(); for (let i = 0; i < P.length; i += 3) { o.map(P[i], P[i + 1], P[i + 2], t); P[i] = t[0]; P[i + 1] = t[1]; P[i + 2] = t[2]; } }
  const L = m.local;
  return meshToGeometry(m, o.crease ?? rock.crease, (x, y, z, nx, ny, nz, ao, out, s) => {
    rock.color(x, y, z, nx, ny, nz, ao, out);
    if (hook) { if (L) hook(L[s * 3], L[s * 3 + 1], L[s * 3 + 2], nx, ny, nz, ao, out); else hook(x, y, z, nx, ny, nz, ao, out); }
  });
}

// tabulate a 1D profile (crest lines etc.) so the field does not re-run noise per sample
function table1(x0, x1, fn, step = 0.5) {
  const n = Math.ceil((x1 - x0) / step) + 2, t = new Float32Array(n), inv = 1 / step;
  for (let i = 0; i < n; i++) t[i] = fn(x0 + i * step);
  const at = (x) => { const u = (x - x0) * inv; if (u <= 0) return t[0]; if (u >= n - 1) return t[n - 1]; const i = u | 0; return t[i] + (t[i + 1] - t[i]) * (u - i); };
  const slope = (x) => { const u = (x - x0) * inv; const i = u <= 0 ? 0 : u >= n - 2 ? n - 2 : u | 0; return (t[i + 1] - t[i]) * inv; };
  return { at, slope };
}

// signed distance to a closed 2D polygon (flat array x0,y0,x1,y1,...), negative inside
function sdPoly(P, x, y) {
  const n = P.length / 2;
  let d = 1e30, s = 1;
  for (let i = 0, j = n - 1; i < n; j = i, i++) {
    const xi = P[i * 2], yi = P[i * 2 + 1], xj = P[j * 2], yj = P[j * 2 + 1];
    const ex = xj - xi, ey = yj - yi, wx = x - xi, wy = y - yi;
    let t = (wx * ex + wy * ey) / (ex * ex + ey * ey); t = t < 0 ? 0 : t > 1 ? 1 : t;
    const bx = wx - ex * t, by = wy - ey * t, dd = bx * bx + by * by;
    if (dd < d) d = dd;
    const c1 = y >= yi, c2 = y < yj, c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}

// ═════════════════════════════════════════════════════════════ rockArch
// Local frame: spans the canyon along X (centred x=0), flight along Z through the opening,
// y=0 is the floor reference under the opening. Opening: ~0.7*span wide at y=0, `height` clear
// at the apex (info.opening holds the exact nominal outline; erosion only ever enlarges it).
// Abutments run out to x = ±(span/2 + 0.25*span) and down to y = -bury (info.bury); sink both.
export function rockArch(opts = {}) {
  const { span = 160, height = 110, thickness = 28, depth = 40, style = 'sandstone', seed = 1, detail = 1 } = opts;
  const rng = new RNG(seed * 7919 + 13), sx = new Simplex(seed * 17 + 101);
  const S = span, H = height, T = thickness, Dp = depth;
  const a = S * 0.35, bury = Math.max(0.2 * (H + T), 18), X = S * 0.75;
  const gran = style !== 'sandstone';
  const rock = makeRock(style, seed, clamp(T * (gran ? 0.3 : 0.3), 4, 14), -bury, H * 1.6 + T);
  // opening outline (superellipse, skewed apex), closed below ground
  const p = rng.range(2.1, 2.9), skew = rng.range(-0.22, 0.22) * a;
  const poly = [];
  const NS = 26;
  for (let i = 0; i <= NS; i++) {
    const ph = PI * i / NS, c = Math.cos(ph), s = Math.sin(ph);
    const ux = Math.sign(c) * Math.pow(Math.abs(c), 2 / p), uy = Math.pow(Math.abs(s), 2 / p);
    poly.push(a * ux + skew * uy * uy, H * uy);
  }
  poly.push(-a * 1.04, -bury - 12, a * 1.04, -bury - 12);
  const tall = rng.sign();                               // which side keeps the high shoulder
  const sL = (tall < 0 ? rng.range(0.22, 0.5) : rng.range(-0.3, 0.0)) * H;
  const sR = (tall > 0 ? rng.range(0.22, 0.5) : rng.range(-0.3, 0.0)) * H;
  const crown = rng.range(0.05, 0.14);
  const topAt = (x) => {
    const u = x / a, uu = Math.min(u * u, 1.6);
    return (H + T) * (1 - crown * uu) + sL * smoothstep(0.8, 1.75, -u) + sR * smoothstep(0.8, 1.75, u)
      + T * 0.3 * sx.noise2(x * 0.021, 3.3) + T * 0.12 * sx.noise2(x * 0.09, 7.1);
  };
  const kk = T * (gran ? 0.14 : 0.36);
  // fore/aft buttress masses so the abutments step in depth
  const blobs = [];
  for (const side of [-1, 1]) {
    const nB = rng.int(2, 3);
    for (let i = 0; i < nB; i++) {
      const bx = side * lerp(a + 0.28 * (X - a), X, rng.next());
      const hh = rng.range(0.3, 0.8) * (H + T) * (side === tall ? 1.15 : 0.8);
      blobs.push({ x: bx, y: hh * 0.5 - bury * 0.5, z: rng.sign() * Dp * rng.range(0.55, 1.15), rx: rng.range(0.1, 0.17) * S, ry: hh * 0.5 + bury * 0.5, rz: Dp * rng.range(0.4, 0.7) });
    }
  }
  const alcoves = [];
  const nA = rng.int(2, 4);
  for (let i = 0; i < nA; i++) {
    const side = rng.sign();
    alcoves.push({ x: side * (a + rng.range(0.1, 0.55) * (S / 2 - a) + 6), y: rng.range(0.08, 0.5) * H, z: rng.sign() * Dp * rng.range(0.5, 0.75), rx: rng.range(0.05, 0.085) * S, ry: rng.range(0.07, 0.14) * H, rz: Dp * rng.range(0.25, 0.4) });
  }
  const zw = rng.range(0.1, 0.22) * Dp, zph = rng.range(0, 10);
  const pinch = rng.range(0.72, 0.9);
  const topT = table1(-X - 4, X + 4, topAt), zcT = table1(-X - 4, X + 4, (x) => zw * sx.noise2(x * 0.011 + zph, 0.5), 1);
  const sdf = (x, y, z) => {
    const ax = Math.abs(x);
    // 2D arch wall: under the top profile, outside the opening
    const tp = topT.at(x), sl = topT.slope(x);
    const dTop = (y - tp) / Math.sqrt(1 + sl * sl);
    let dOpen;
    const bx = ax - a * 1.25, by = y - H * 1.05;
    if (bx > 22 || by > 22) dOpen = Math.max(bx, by);
    else dOpen = sdPoly(poly, x, y);
    const dA = smax(dTop, -dOpen, kk * 0.6);
    const zc = zcT.at(x);
    const hd = Dp * 0.5 * (pinch + (1 - pinch) * smoothstep(0, a, ax))
      + Dp * 0.95 * smoothstep(a * 0.85, X, ax)
      + Dp * 0.4 * smoothstep(0.3 * H, -bury, y) * smoothstep(a * 0.7, a * 1.15, ax);
    let d = smax(dA, Math.abs(z - zc) - hd, kk);
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i];
      const dx = x - b.x, dy = y - b.y, dz = z - b.z;
      if (Math.abs(dx) > b.rx + 14 || Math.abs(dz) > b.rz + 14) continue;
      d = smin(d, sdBox(dx, dy, dz, b.rx - 5, b.ry - 5, b.rz - 5) - 5, T * 0.3);
    }
    d = Math.max(d, -dOpen);
    for (let i = 0; i < alcoves.length; i++) {
      const c = alcoves[i];
      const dx = x - c.x, dy = y - c.y, dz = z - c.z;
      if (Math.abs(dx) > c.rx + 8 || Math.abs(dz) > c.rz + 8) continue;
      d = smax(d, -sdEll(dx, dy, dz, c.rx, c.ry, c.rz), 3);
    }
    return d + rock.disp(x, y, z);
  };
  const yTop = (H + T) + Math.max(sL, sR, 0) + T * 0.5 + 6;
  const zMax = Dp * 2.1;
  const cell = Math.max(S, H) / 40 / Math.sqrt(detail);
  const geo = rockMesh(rock, sdf, [-X, -bury, -zMax], [X, yTop, zMax], cell, (x, y, z, nx, ny, nz, ao, out) => {
    // deep shade under the span and toward the footing
    let k = 1;
    if (Math.abs(x) < a * 1.05 && y < H + 4) k *= 0.8 + 0.2 * smoothstep(-0.6, 0.2, ny);
    k *= 0.82 + 0.18 * smoothstep(-4, 0.16 * H, y);
    out[0] *= k; out[1] *= k; out[2] *= k;
  });
  return makeParts({ [rock.mat]: geo }, { opening: { halfWidth: a, height: H, apexX: skew }, bury, extentX: X, top: yTop });
}

// ═════════════════════════════════════════════════════════════ boulder / rubble
// boulder: sits on y=0, sunk ~30% so it can be dropped on uneven ground. Radius = rough half-size.
// { lod: 1 } returns the same block at <= 120 triangles for instanced scatter.
function boulderGeo(radius, style, seed, res, maxTris = 0) {
  const rng = new RNG(seed * 911 + 3), sx = new Simplex(seed * 5 + 77);
  const r = radius, sq = [rng.range(0.85, 1.1), rng.range(0.55, 0.9), rng.range(0.7, 1.0)];
  const n = rng.int(7, 10), pl = [];
  for (let i = 0; i < n; i++) {
    // jittered fibonacci directions
    const yy = 1 - 2 * (i + 0.5) / n, rr = Math.sqrt(1 - yy * yy), th = i * 2.39996 + rng.range(-0.5, 0.5);
    let nx = rr * Math.cos(th) + rng.range(-0.3, 0.3), ny = yy + rng.range(-0.3, 0.3), nz = rr * Math.sin(th) + rng.range(-0.3, 0.3);
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    pl.push(nx, ny, nz, r * (rng.chance(0.25) ? rng.range(0.45, 0.62) : rng.range(0.72, 0.98)));
  }
  // one or two fracture notches (concave steps)
  const notch = [];
  for (let i = rng.int(1, 2); i > 0; i--) {
    const th = rng.range(0, TAU), el = rng.range(-0.2, 0.9);
    const ax = Math.cos(th) * Math.cos(el), ay = Math.sin(el), az = Math.sin(th) * Math.cos(el);
    const bx = -az, bz = ax;
    notch.push(ax, ay, az, r * rng.range(0.42, 0.62), bx * 0.6 + ax * 0.2, 0.75, bz * 0.6 + az * 0.2, r * rng.range(0.12, 0.34));
  }
  const ice = style === 'ice', k = r * (ice ? 0.012 : 0.025), cy = r * sq[1] * 0.42;
  const sA = seed * 3 + 5;
  const sdf = (x, y, z) => {
    x /= sq[0]; y = (y - cy) / sq[1]; z /= sq[2];
    let d = -1e9;
    for (let i = 0; i < pl.length; i += 4) d = smax(d, pl[i] * x + pl[i + 1] * y + pl[i + 2] * z - pl[i + 3], k);
    for (let i = 0; i < notch.length; i += 8) {
      const w = Math.min(-(notch[i] * x + notch[i + 1] * y + notch[i + 2] * z - notch[i + 3]), -(notch[i + 4] * x + notch[i + 5] * y + notch[i + 6] * z - notch[i + 7]));
      d = Math.max(d, -w);     // remove the wedge beyond both planes
    }
    if (!maxTris) d += r * 0.1 * blocky(x / (r * 0.6) + 3, y / (r * 0.45), z / (r * 0.6), 0.06, 0.06, 0.06, sA);
    else d += r * 0.05;
    d += r * 0.02 * sx.noise3(x / r * 1.3, y / r * 1.3, z / r * 1.3);
    return d * 0.8;
  };
  let m;
  for (;;) {
    const cell = 2.3 * r / res;
    m = polygonize(sdf, [-1.15 * r, cy - 1.15 * r * sq[1] - cell, -1.15 * r], [1.15 * r, cy + 1.15 * r * sq[1] + cell, 1.15 * r], cell, { slack: r * 0.15, islands: false });
    if (!maxTris || m.idx.length / 3 <= maxTris || res <= 3) break;
    res--;
  }
  const tint = rng.range(0.86, 1.0), wm = rng.range(-1, 1);
  return meshToGeometry(m, ice ? 20 : 28, (x, y, z, nx, ny, nz, ao, out) => {
    let v = tint * (0.5 + 0.5 * ao) * (0.9 + 0.1 * sx.noise3(x / r * 2 + 5, y / r * 2, z / r * 2));
    v *= 0.72 + 0.28 * smoothstep(-0.05 * r, 0.5 * r, y);                // grounded contact shade
    if (ny < -0.1) v *= 0.8;
    v = lerp(v, 0.97, smoothstep(0.55, 0.9, ny) * 0.5);
    if (ice) { out[0] = v * 0.86; out[1] = v * 0.95; out[2] = v * 1.05; }
    else { out[0] = v * (1 + 0.03 * wm); out[1] = v; out[2] = v * (1 - 0.04 * wm); }
  });
}
export function boulder(opts = {}) {
  const { radius = 6, style = 'granite', seed = 1, detail = 1, lod = 0 } = opts;
  const geo = lod ? boulderGeo(radius, style, seed, 6, 120) : boulderGeo(radius, style, seed, Math.round(10 * Math.sqrt(detail)));
  return makeParts({ [style === 'ice' ? 'ice' : 'rock']: geo }, { radius });
}
// rubble: a pile within `radius` on y=0 (largest pieces near the centre), each piece sunk a little.
export function rubble(opts = {}) {
  const { radius = 14, count = 7, style = 'granite', seed = 1 } = opts;
  const rng = new RNG(seed * 577 + 9), geos = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    const r = radius * lerp(0.42, 0.14, Math.pow(t, 0.6)) * rng.range(0.85, 1.15);
    const g = boulderGeo(r, style, seed * 100 + i, i < 2 ? 8 : 6, Math.floor(780 / count));
    const ang = i * 2.4 + rng.range(-0.5, 0.5), dist = i === 0 ? 0 : radius * (0.24 + 0.5 * t) * rng.range(0.8, 1.05);
    // late, small pieces near the middle ride up on the big ones
    const lift = i > 2 && dist < radius * 0.55 ? radius * 0.16 * rng.range(0.4, 1) : 0;
    e.set(rng.range(-0.4, 0.4), rng.range(0, TAU), rng.range(-0.4, 0.4));
    m.compose(new THREE.Vector3(Math.cos(ang) * dist, lift - r * 0.15, Math.sin(ang) * dist), q.setFromEuler(e), new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    geos.push(g);
  }
  return makeParts({ [style === 'ice' ? 'ice' : 'rock']: geos }, { radius });
}

// ═════════════════════════════════════════════════════════════ rockBridge
// Natural land-bridge flown UNDER. Spans X (centred), flight along Z, width along Z.
// y=0 is the nominal underside at mid-span: nothing hangs below y = -sag*(|x|/(span/2))^2.2
// (the haunches drop toward the walls). Deck top is around y = thickness. Ends continue to
// x = ±(span/2 + 0.2*span) and thicken downward; bury them in the canyon walls.
export function rockBridge(opts = {}) {
  const { span = 220, thickness = 22, width = 45, style = 'sandstone', seed = 1, detail = 1 } = opts;
  const S = span, T = thickness, W = width, sag = opts.sag ?? span * 0.07;
  const rng = new RNG(seed * 4409 + 3), sx = new Simplex(seed * 13 + 55);
  const X = S * 0.7, kk = T * 0.12;
  const rock = makeRock(style, seed, clamp(T * 0.36, 4, 11), -sag - 3 * T, 3 * T);
  const hL = rng.range(0.7, 1.5), hR = rng.range(0.7, 1.5), uL = rng.range(0.25, 0.8), uR = rng.range(0.25, 0.8);
  const under = (x) => { const u = Math.min(Math.abs(x) / (S / 2), 1.5); return -sag * Math.pow(u, 2.2) - T * (x < 0 ? hL : hR) * smoothstep(S * 0.42, X, Math.abs(x)); };
  const n1 = rng.range(0, 50), n2 = rng.range(0, 50), lean = rng.range(-0.3, 0.3), sT = seed * 3 + 8, tb = clamp(T * 0.9, 10, 26);
  const topAt = (x, z) => T * (1 + 0.14 * sx.noise2(x * 0.012 + n1, z * 0.02)) + rock.avgDisp + T * (x < 0 ? uL : uR) * smoothstep(S * 0.26, X, Math.abs(x)) + lean * T * (x / S)
    + T * 0.32 * blocky(x / tb + 0.4 * sx.noise2(z * 0.02, n2), 0.5, z / (tb * 1.6), 0.5 / tb, 0.1, 0.5 / tb, sT);
  const hole = rng.chance(0.6) ? { x: rng.sign() * rng.range(0.14, 0.3) * S, r: W * rng.range(0.1, 0.16), z: 0 } : null;
  const hang = 0.5 * T, sH = seed * 11 + 4, hb = clamp(T * 0.5, 6, 14);
  const sdf = (x, y, z) => {
    const ax = Math.abs(x), un = under(x), tp = topAt(x, z);
    const zc = W * 0.16 * sx.noise2(x * 0.009 + n2, 0.3);
    const rel = y - un;
    const sd = z > zc ? 1 : 2;
    const hw = W * 0.5 * (0.74 + 0.26 * sx.noise2(x * 0.014, n1 + sd * 9)) * (1 + 0.95 * smoothstep(S * 0.3, X, ax)) - W * 0.14 * smoothstep(T * 0.6, -T * 0.2, rel)
      - W * 0.16 * blocky(x / (tb * 1.3) + sd * 7.3, y / (T * 0.8), sd, 0.6 / tb, 0.08, 0.1, sT + 3) + rock.avgDisp;
    let d = smax(smax(y - tp, un - y, kk), Math.abs(z - zc) - hw, kk);
    if (hole) { const dx = x - hole.x, dz = z - zc - hole.z; d = smax(d, hole.r - Math.sqrt(dx * dx + dz * dz), 3); }
    // jointed blocks dropping out of the soffit: what is left hangs down to the nominal line
    const wu = smoothstep(T * 0.6, 0, rel);
    if (wu > 0) d += hang * wu * blocky(x / hb + 0.5 * hash3(Math.floor(z / hb), 0, 0, sH), y / (hb * 2.5), z / hb, 0.3 / hb, 0.1, 0.3 / hb, sH);
    return d + rock.disp(x, y, z);
  };
  const cell = S / 62 / Math.sqrt(detail);
  const geo = rockMesh(rock, sdf, [-X, -sag - T * 1.5 - 3, -W * 1.05], [X, T * 2 + 6, W * 1.05], cell, (x, y, z, nx, ny, nz, ao, out) => {
    const k = 0.72 + 0.28 * smoothstep(-0.7, 0.1, ny);   // soffit in permanent shade
    out[0] *= k; out[1] *= k; out[2] *= k;
  }, { slack: hang });
  return makeParts({ [rock.mat]: geo }, { sag, extentX: X, underside: 'y >= -sag*(|x|/(span/2))^2.2', top: T * 1.6 });
}

// ═════════════════════════════════════════════════════════════ rockPillar
// Free-standing tower, axis = Y through the origin, y=0 = ground reference, flared base
// continues to y = -bury (info.bury, ≥ 18% of height). `radius` ≈ footprint radius of the shaft
// at ground level (the talus flare reaches ~1.8x radius below ground).
function profileTable(y0, y1, fn) {
  const step = 0.25, n = Math.ceil((y1 - y0) / step) + 2, raw = new Float32Array(n), t = new Float32Array(n);
  for (let i = 0; i < n; i++) raw[i] = fn(y0 + i * step);
  for (let i = 0; i < n; i++) t[i] = (raw[Math.max(0, i - 1)] + raw[i] + raw[Math.min(n - 1, i + 1)]) / 3;
  return { tab: t, y0, inv: 1 / step, n };
}
const profAt = (P, y) => { const u = (y - P.y0) * P.inv; if (u <= 0) return P.tab[0]; if (u >= P.n - 1) return P.tab[P.n - 1]; const i = u | 0; return P.tab[i] + (P.tab[i + 1] - P.tab[i]) * (u - i); };

function hoodooProfile(rng, H, R, bury, capScale = 1) {
  // layered stem: alternating resistant / soft beds as a radius multiplier
  const beds = []; let y = -bury;
  while (y < H) { const hard = rng.chance(0.42); const th = H * rng.range(0.035, 0.1) * (hard ? 0.7 : 1.2); beds.push({ y0: y, y1: y + th, f: hard ? rng.range(0.9, 1.08) : rng.range(0.58, 0.78), hard }); y += th; }
  const capA = rng.range(0.82, 0.88), capB = capA + rng.range(0.055, 0.09), capR = rng.range(0.8, 1.05) * capScale;
  const cap2 = rng.chance(0.5);
  return profileTable(-bury - 2, H + 3, (yy) => {
    const t = yy / H;
    if (t >= 1) return 0;
    let bed = beds[beds.length - 1]; for (let i = 0; i < beds.length; i++) if (yy < beds[i].y1) { bed = beds[i]; break; }
    const f = (yy - bed.y0) / (bed.y1 - bed.y0);
    let r = R * (0.52 + 0.48 * Math.pow(1 - clamp(t, 0, 1), 1.25)) * (bed.hard ? bed.f : bed.f + (1 - bed.f) * 0.5 * Math.pow(Math.abs(2 * f - 1), 2));
    if (t > capA - 0.07 && t < capA) r *= lerp(1, 0.62, smoothstep(capA - 0.07, capA - 0.015, t));
    if (t >= capA && t < capB) { const c = (t - capA) / (capB - capA); r = R * capR * Math.sqrt(1 - 0.45 * c * c); }
    if (t >= capB) { const c = (t - capB) / (1 - capB); r = cap2 && c < 0.45 ? R * capR * 0.5 * (1 - 0.3 * c) : R * 0.3 * Math.pow(1 - c, 0.7); }
    if (yy < 0.16 * H) r += R * 0.8 * Math.pow(Math.min(1.6, 1 - yy / (0.16 * H)), 2);
    return r;
  });
}
function makeNeedles(rng, H, R, n, ice) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const main = i === 0;
    const ang = i * 2.4 + rng.range(-0.6, 0.6), dist = main ? 0 : R * rng.range(0.5, 0.92);
    const h = main ? H : H * (i < 3 ? rng.range(0.58, 0.84) : rng.range(0.26, 0.55)), r = main ? R * rng.range(0.6, 0.7) : R * rng.range(0.3, 0.46);
    const m = ice ? rng.int(3, 5) : rng.int(4, 7), ph = rng.range(0, TAU), sides = [];
    for (let k = 0; k < m; k++) { const a = ph + (k + rng.range(-0.25, 0.25)) * TAU / m; sides.push(Math.cos(a), Math.sin(a), rng.range(0.7, 1)); }
    const ln = main ? 0.03 : (ice ? 0.1 : 0.05);
    list.push({ bx: Math.cos(ang) * dist, bz: Math.sin(ang) * dist, lx: rng.range(-ln, ln) + (main ? 0 : Math.cos(ang) * ln * 0.6), lz: rng.range(-ln, ln) + (main ? 0 : Math.sin(ang) * ln * 0.6), h, r, sides, pw: main ? rng.range(1.0, 1.4) : rng.range(0.8, 1.2), tx: rng.range(-0.9, 0.9), tz: rng.range(-0.9, 0.9) });
  }
  return list;
}
export function rockPillar(opts = {}) {
  const { height = 180, radius = 22, style = 'spire', seed = 1, detail = 1 } = opts;
  const H = height, R = radius, bury = Math.max(0.18 * H, 12);
  const rng = new RNG(seed * 6007 + 21), sx = new Simplex(seed * 19 + 3);
  if (style === 'column') return basaltPillar(H, R, bury, rng, sx, seed);
  const cell = Math.max(H / 62, R / 9) / Math.sqrt(detail);
  let rock, sdf, ext = R * 2.3, top = H + 4, lith, slack = R * 0.5;
  if (style === 'hoodoo') {
    lith = 'sandstone';
    rock = makeRock(lith, seed, clamp(R * 0.2, 2.5, 7), -bury, H);
    const hs = [{ cx: 0, cz: 0, H, R, P: hoodooProfile(rng, H, R, bury) }];
    for (let i = rng.int(1, 3); i > 0; i--) {
      const a = rng.range(0, TAU), hh = H * rng.range(0.28, 0.62), rr = R * rng.range(0.45, 0.7), dd = R * rng.range(0.95, 1.45);
      hs.push({ cx: Math.cos(a) * dd, cz: Math.sin(a) * dd, H: hh, R: rr, P: hoodooProfile(rng, hh, rr, bury, 1.1) });
    }
    for (const h of hs) { h.wx = rng.range(0, 30); h.wz = rng.range(0, 30); h.wa = h.R * 0.3; }
    sdf = (x, y, z) => {
      let d = 1e9;
      for (let i = 0; i < hs.length; i++) {
        const h = hs[i];
        if (y > h.H + 2) continue;
        const dx = x - h.cx - h.wa * sx.noise2(y / (h.H * 0.45), h.wx), dz = z - h.cz - h.wa * sx.noise2(y / (h.H * 0.45), h.wz);
        const r = Math.sqrt(dx * dx + dz * dz) - h.R * 0.14 * sx.noise3(dx / (h.R * 1.1), y / (h.R * 2.4) + i * 7, dz / (h.R * 1.1));
        d = smin(d, (r - profAt(h.P, y)) * 0.75, R * 0.22);
      }
      return d + rock.disp(x, y, z) * 0.6;
    };
  } else if (style === 'stack') {
    lith = 'granite';
    rock = makeRock(lith, seed, clamp(R * 0.16, 2, 6), -bury, H);
    const blocks = []; let y = -bury, lvl = 0, ox = 0, oz = 0;
    const yaw0 = rng.range(0, PI), lnx = rng.range(-0.05, 0.05), lnz = rng.range(-0.05, 0.05);
    while (y < H - R * 0.1) {
      const t = clamp(y / H, 0, 1), last = y > H * 0.78;
      const kind = last ? 2 : lvl === 0 ? 0 : rng.chance(0.3) ? 1 : rng.chance(0.3) ? 3 : 0;      // 0 block, 1 thin slab, 2 cap boulder, 3 pair
      let w = R * (1.15 - 0.55 * t) * rng.range(0.7, 1.15);
      let hy = R * (kind === 1 ? rng.range(0.1, 0.18) : rng.range(0.3, 0.7)) * (lvl === 0 ? 1.5 : 1);
      if (kind === 1) w *= rng.range(1.15, 1.45);
      if (kind === 2) { w = R * rng.range(0.8, 1.05); hy = Math.max(R * 0.35, (H - y) / 2); }
      else if (y + 2 * hy > H * 0.8) hy = Math.max((H * 0.8 - y) / 2 + 0.5, R * 0.1);
      ox = ox * 0.6 + rng.range(-0.3, 0.3) * w + lnx * 2 * hy; oz = oz * 0.6 + rng.range(-0.3, 0.3) * w + lnz * 2 * hy;
      const rr = clamp(Math.min(hy, w) * 0.45, 0.8, 5);
      const mk = (sxo, szo, sw, sh) => blocks.push({ x: ox + sxo, y: y + hy * sh, z: oz + szo, hx: w * sw * rng.range(0.78, 1), hy: hy * sh, hz: w * sw * rng.range(0.62, 1), c: Math.cos(yaw0 + rng.range(-0.22, 0.22)), s: Math.sin(yaw0 + rng.range(-0.22, 0.22)), tl: rng.range(-0.07, 0.07), rr: Math.min(rr, hy * sh * 0.9) });
      if (kind === 3) { const a = yaw0 + rng.range(-0.3, 0.3); mk(Math.cos(a) * w * 0.52, Math.sin(a) * w * 0.52, 0.6, 1); mk(-Math.cos(a) * w * 0.5, -Math.sin(a) * w * 0.5, 0.52, rng.range(0.6, 0.9)); }
      else mk(0, 0, 1, 1);
      y += 2 * hy - rr * 0.5; lvl++;
    }
    // talus blocks leaning on the base
    for (let i = rng.int(3, 5); i > 0; i--) { const a = rng.range(0, TAU), dd = R * rng.range(1.0, 1.6), w = R * rng.range(0.3, 0.55); blocks.push({ x: Math.cos(a) * dd, y: -bury * 0.5 + w * 0.3, z: Math.sin(a) * dd, hx: w, hy: bury * 0.5 + w * rng.range(0.4, 0.9), hz: w * rng.range(0.6, 1), c: Math.cos(a), s: Math.sin(a), tl: rng.range(-0.15, 0.15), rr: 1.8 }); }
    sdf = (x, y, z) => {
      let d = 1e9;
      for (let i = 0; i < blocks.length; i++) {
        const b = blocks[i], dy = y - b.y;
        if (Math.abs(dy) > b.hy + 6) continue;
        const dx = x - b.x, dz = z - b.z;
        const lx = b.c * dx + b.s * dz, lz = -b.s * dx + b.c * dz, ly = dy + b.tl * lx;
        d = smin(d, sdBox(lx, ly, lz, b.hx - b.rr, b.hy - b.rr, b.hz - b.rr) - b.rr, 0.5);
      }
      return d + rock.disp(x, y, z) * 0.42;
    };
    slack = 4;
  } else {
    const ice = style === 'ice';
    lith = ice ? 'ice' : 'granite';
    rock = makeRock(lith, seed, clamp(R * (ice ? 0.2 : 0.2), 2.5, 7), -bury, H);
    const nd = makeNeedles(rng, H, R, ice ? rng.int(6, 9) : rng.int(5, 7), ice);
    const kS = R * (ice ? 0.03 : 0.1), fl = 0.2 * H, dS = ice ? 0.5 : 0.7;
    sdf = (x, y, z) => {
      let d = 1e9, girth = 0;
      for (let i = 0; i < nd.length; i++) {
        const n = nd[i];
        if (y > n.h + 4) continue;
        const px = x - n.bx - n.lx * y, pz = z - n.bz - n.lz * y, t = y / n.h;
        let rad = n.r * (Math.pow(t < 1 ? 1 - t : 0, n.pw) * 0.94 + 0.06);
        if (y < fl) { const q = Math.min(1.5, 1 - y / fl); rad += n.r * (ice ? 0.35 : 0.75) * q * q; }
        let dm = -1e9; const s = n.sides;
        for (let k = 0; k < s.length; k += 3) { const dk = s[k] * px + s[k + 1] * pz - rad * s[k + 2]; if (dk > dm) dm = dk; }
        const dt = (y - n.h + (n.tx * px + n.tz * pz)) * 0.7;
        const dn = (dm > dt ? dm : dt) * 0.85;
        if (dn < d) girth = rad;
        d = smin(d, dn, kS);
      }
      return d + rock.disp(x, y, z) * dS * clamp(girth / (rock.maxDisp * 2.2), 0.12, 1);
    };
    slack = R * 0.3;
  }
  const geo = rockMesh(rock, sdf, [-ext, -bury, -ext], [ext, top, ext], cell, (x, y, z, nx, ny, nz, ao, out) => {
    const k = 0.78 + 0.22 * smoothstep(-0.05 * H, 0.14 * H, y);
    out[0] *= k; out[1] *= k; out[2] *= k;
  }, { slack });
  return makeParts({ [rock.mat]: geo }, { bury, style: lith, footprint: R * 1.8 });
}

// basalt column cluster: explicit hexagonal prisms on a lattice, stepped organ-pipe crown
function basaltPillar(H, R, bury, rng, sx, seed) {
  const sp = new Soup(), a = clamp(R / 6.5, 2.4, 4.2), rowH = a * 0.8660254, rad = a / Math.sqrt(3);
  const N = Math.ceil(R * 1.35 / a) + 1, tops = new Map();
  const key = (i, j) => (i + 512) * 4096 + (j + 512);
  const n1 = rng.range(0, 40), n2 = rng.range(0, 40), peaks = [];
  peaks.push(rng.range(-0.12, 0.12) * R, rng.range(-0.12, 0.12) * R, 1, 0.66);
  for (let i = rng.int(2, 4), a0 = rng.range(0, TAU); i > 0; i--) { const a = a0 + i * 2.2 + rng.range(-0.4, 0.4), d = R * rng.range(0.42, 0.68); peaks.push(Math.cos(a) * d, Math.sin(a) * d, rng.range(0.3, 0.78), rng.range(0.36, 0.52)); }
  const cxz = (i, j) => [(i + (j & 1 ? 0.5 : 0)) * a, j * rowH];
  for (let j = -N; j <= N; j++) for (let i = -N; i <= N; i++) {
    const [x, z] = cxz(i, j), th = Math.atan2(z, x), rr = Math.hypot(x, z);
    const Re = R * (0.86 + 0.2 * sx.noise2(Math.cos(th) * 0.9 + n1, Math.sin(th) * 0.9));
    if (rr > Re * 1.28) continue;
    let h = 0;
    for (let p = 0; p < peaks.length; p += 4) { const d = Math.hypot(x - peaks[p], z - peaks[p + 1]) / (Re * peaks[p + 3]); h = Math.max(h, peaks[p + 2] * Math.pow(Math.max(0, 1 - Math.pow(d, 2.2)), 0.5)); }
    h *= 0.84 + 0.16 * sx.noise2(x * 0.045 + n2, z * 0.045);
    let y = rr > Re ? -bury * 0.35 + (Re * 1.28 - rr) * 1.6 * (0.4 + 0.6 * hash3(i, j, 1, seed)) : H * (0.05 + 0.07 * hash3(i >> 1, j >> 1, 3, seed) + 0.88 * h);
    y = Math.round(y / 1.4) * 1.4 + (hash3(i, j, 0, seed) - 0.5) * 1.6;
    if (hash3(i, j, 2, seed) < 0.07) y -= rng.range(4, 14);          // snapped-off column
    tops.set(key(i, j), Math.min(y, H));
  }
  const NB = [[1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]];   // even-row offsets; odd rows shift i by +1 for j±1
  const lean = [rng.range(-0.05, 0.05), rng.range(-0.05, 0.05)], bend = rng.sign() * rng.range(0.25, 0.6);
  const P = (x, y, z) => { const t = Math.max(0, y) / H; return [x + (lean[0] * y + bend * R * t * t), y, z + lean[1] * y]; };
  for (let j = -N; j <= N; j++) for (let i = -N; i <= N; i++) {
    const yt = tops.get(key(i, j)); if (yt === undefined) continue;
    const [cx, cz] = cxz(i, j), tint = 0.74 + 0.26 * hash3(i, j, 5, seed);
    const hx = [];
    for (let k = 0; k < 6; k++) { const an = PI / 6 + k * PI / 3; hx.push([cx + Math.cos(an) * rad, cz + Math.sin(an) * rad]); }
    const tl = (hash3(i, j, 7, seed) - 0.5) * 0.5, tl2 = (hash3(i, j, 8, seed) - 0.5) * 0.5;
    const ty = (k) => yt + tl * (hx[k][0] - cx) + tl2 * (hx[k][1] - cz);
    const cT = [tint * 1.0, tint * 1.0, tint * 0.98], cc = P(cx, yt + 0.12, cz);
    for (let k = 0; k < 6; k++) { const k2 = (k + 1) % 6; sp.tri(cc, P(hx[k2][0], ty(k2), hx[k2][1]), P(hx[k][0], ty(k), hx[k][1]), cT); }
    for (let k = 0; k < 6; k++) {
      // neighbour across the edge between hex corners k and k+1 (edge normal at angle 60°*(k+1))
      const dir = (k + 1) % 6, o = NB[dir];
      const ni = i + o[0] + ((o[1] !== 0 && (j & 1)) ? 1 : 0), nj = j + o[1];
      const nt = tops.get(key(ni, nj));
      const yb = nt === undefined ? -bury : nt - 0.8;
      const k2 = (k + 1) % 6;
      const y1 = Math.min(ty(k), ty(k2));
      if (yb >= y1 - 0.05) continue;
      const segs = Math.max(1, Math.min(4, Math.round((y1 - yb) / 14)));
      for (let s = 0; s < segs; s++) {
        const ya = lerp(yb, 1, 0) + (s / segs) * (ty(k) - yb), yb2 = yb + ((s + 1) / segs) * (ty(k) - yb);
        const yc = yb + (s / segs) * (ty(k2) - yb), yd = yb + ((s + 1) / segs) * (ty(k2) - yb);
        const sh = (q) => { const v = tint * (0.55 + 0.42 * Math.pow(q, 0.6)) * (nt === undefined ? 1.05 : 1); return [v, v, v * 1.02]; };
        sp.quad(P(hx[k][0], ya, hx[k][1]), P(hx[k][0], yb2, hx[k][1]), P(hx[k2][0], yd, hx[k2][1]), P(hx[k2][0], yc, hx[k2][1]), sh(s / segs), sh((s + 1) / segs), sh((s + 1) / segs), sh(s / segs));
      }
    }
  }
  // toppled column drums around the foot
  const m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion();
  for (let i = rng.int(9, 14); i > 0; i--) {
    const d = new Soup(), len = rng.range(4, 11), r = rad * rng.range(0.85, 1.05), r0 = [], r1 = [];
    for (let k = 0; k < 6; k++) { const an = k * PI / 3; r0.push([Math.cos(an) * r, -len / 2, -Math.sin(an) * r]); r1.push([Math.cos(an) * r, len / 2, -Math.sin(an) * r]); }
    const t = rng.range(0.55, 0.8);
    d.loft(r0, r1, [t * 0.8, t * 0.8, t * 0.8], [t, t, t], true, true);
    const an = rng.range(0, TAU), dd = R * rng.range(1.05, 1.7);
    e.set(rng.range(1.1, 1.9), rng.range(0, TAU), rng.range(-0.4, 0.4));
    m.compose(new THREE.Vector3(Math.cos(an) * dd, r * rng.range(-0.2, 0.5), Math.sin(an) * dd), q.setFromEuler(e), new THREE.Vector3(1, 1, 1));
    sp.append(d, m);
  }
  const geo = sp.build(25, (x, y, z, nx, ny, nz, c) => {
    const k = (0.8 + 0.2 * smoothstep(-2, 0.12 * H, y)) * (0.92 + 0.08 * sx.noise3(x * 0.2, y * 0.05, z * 0.2));
    c[0] *= k; c[1] *= k; c[2] *= k;
  });
  return makeParts({ rock: geo }, { bury, style: 'granite', footprint: R * 1.7 });
}

// ═════════════════════════════════════════════════════════════ rockFin
// Thin ridge wall. Length along X (centred), thickness along Z, y=0 ground, base flares and
// continues to y = -bury. Windows are through-holes along Z; info.windows lists
// { x, y, rx, ry } (nominal ellipse half-axes; erosion only enlarges them).
export function rockFin(opts = {}) {
  const { length = 140, height = 120, thickness = 14, style = 'sandstone', seed = 1, detail = 1 } = opts;
  const L = length, H = height, T = thickness, bury = Math.max(0.18 * H, 12);
  const rng = new RNG(seed * 3301 + 17), sx = new Simplex(seed * 23 + 9);
  const rock = makeRock(style, seed, clamp(T * 0.24, 2.2, 7), -bury, H * 1.1);
  const wins = [];
  const big = { x: rng.range(-0.18, 0.18) * L, y: rng.range(0.3, 0.42) * H, rx: rng.range(0.1, 0.14) * L, ry: rng.range(0.16, 0.22) * H };
  wins.push(big);
  for (let i = rng.int(1, 3), guard = 0; i > 0 && guard < 40; guard++) {
    const w = { x: rng.range(-0.4, 0.4) * L, y: rng.range(0.25, 0.72) * H, rx: rng.range(0.035, 0.07) * L, ry: rng.range(0.05, 0.1) * H };
    if (wins.every((o) => Math.hypot((o.x - w.x) / (o.rx + w.rx + 0.05 * L), (o.y - w.y) / (o.ry + w.ry + 0.06 * H)) > 1)) { wins.push(w); i--; }
  }
  for (const w of wins) { w.ph = rng.range(0, 20); w.tilt = rng.range(-0.3, 0.3); }
  const n1 = rng.range(0, 50), n2 = rng.range(0, 50), n3 = rng.range(0, 50), peak = rng.range(-0.25, 0.25) * L;
  const notches = []; for (let i = rng.int(2, 3); i > 0; i--) notches.push(rng.range(-0.42, 0.42) * L, rng.range(0.03, 0.06) * L, rng.range(0.12, 0.3) * H);
  const crest = (x) => {
    const u = Math.abs(x) / (L / 2);
    let c = H * (0.62 + 0.38 * Math.exp(-Math.pow((x - peak) / (0.38 * L), 2)));
    c *= 0.82 + 0.18 * sx.noise2(x * 0.02 + n1, 1.5) + 0.07 * sx.noise2(x * 0.07 + n1, 4.5);
    for (let i = 0; i < notches.length; i += 3) { const q = (x - notches[i]) / notches[i + 1]; c -= notches[i + 2] * Math.exp(-q * q); }
    // keep enough rock over each window
    for (let i = 0; i < wins.length; i++) { const w = wins[i], q = Math.abs(x - w.x) / (w.rx * 1.5); if (q < 1) c = Math.max(c, w.y + w.ry + (0.1 * H + 0.5 * w.ry) * (1 - q * q)); }
    return c * Math.pow(Math.max(0, 1 - Math.pow(u, 3.2)), 0.42);       // prow-like ends
  };
  const kk = T * 0.3, crT = table1(-L * 0.5 - 12, L * 0.5 + 12, crest);
  const sdf = (x, y, z) => {
    const cr = crT.at(x), sl = crT.slope(x);
    const dTop = (y - cr) / Math.sqrt(1 + sl * sl);
    const rel = clamp(y / Math.max(cr, 1), -0.5, 1);
    const hd = T * 0.5 * (0.55 + 0.45 * (1 - Math.max(rel, 0))) + rock.avgDisp + T * 1.3 * smoothstep(0.2 * H, -bury, y) + T * 0.16 * sx.noise3(x * 0.03 + n2, y * 0.02, 0.5);
    const zc = T * 0.6 * sx.noise2(x * 0.012 + n3, 0.5) + T * 0.35 * sx.noise2(x * 0.03, y * 0.02 + n3);
    let d = smax(dTop - rock.avgDisp, Math.abs(z - zc) - hd, kk);
    d = smax(d, Math.abs(x) - L * 0.5, kk);
    for (let i = 0; i < wins.length; i++) {
      const w = wins[i]; let dx = x - w.x, dy = y - w.y;
      if (Math.abs(dx) > w.rx * 1.6 + 6 || Math.abs(dy) > w.ry * 1.6 + 6) continue;
      const tx = dx + w.tilt * dy; dx = tx;
      const q = Math.sqrt((dx * dx) / (w.rx * w.rx) + (dy * dy) / (w.ry * w.ry));
      const an = Math.atan2(dy, dx), wob = 1 + 0.16 * sx.noise2(Math.cos(an) * 1.3 + w.ph, Math.sin(an) * 1.3) + 0.08 * Math.abs(z - zc) / T;
      d = smax(d, -(q - wob) * Math.min(w.rx, w.ry), 2.5);
    }
    return d + rock.disp(x, y, z);
  };
  const cell = Math.max(L, H) / 48 / Math.sqrt(detail);
  const geo = rockMesh(rock, sdf, [-L * 0.5 - cell * 2, -bury, -T * 2.6], [L * 0.5 + cell * 2, H * 1.12 + 4, T * 2.6], cell, (x, y, z, nx, ny, nz, ao, out) => {
    const k = 0.8 + 0.2 * smoothstep(-0.03 * H, 0.14 * H, y);
    out[0] *= k; out[1] *= k; out[2] *= k;
  });
  return makeParts({ [rock.mat]: geo }, { bury, windows: wins.map((w) => ({ x: w.x, y: w.y, rx: w.rx * 0.84, ry: w.ry * 0.84 })) });
}

// ═════════════════════════════════════════════════════════════ cliffChunk
// Fractured buttress to embed in a canyon wall. Runs along the wall on X (centred), y=0 is the
// foot (continues to y = -bury), and it projects toward +Z by up to `depth`. Everything at
// z < 0 (back to z = -0.6*depth) is meant to be buried in the wall; the ±X ends taper back to
// the z=0 plane so the piece feathers into the heightfield.
// { lod: 1 } returns the same mass at <= 300 triangles (no fine strata) for instancing.
export function cliffChunk(opts = {}) {
  const { width = 60, height = 80, depth = 30, style = 'sandstone', seed = 1, detail = 1, lod = 0 } = opts;
  const W = width, H = height, D = depth, bury = Math.max(0.18 * H, 10), back = 0.6 * D;
  const rng = new RNG(seed * 2203 + 41), sx = new Simplex(seed * 29 + 1);
  const gran = style !== 'sandstone';
  const rock = makeRock(style, seed, clamp(Math.min(W, H) * (gran ? 0.06 : 0.085), 2.5, gran ? 6.5 : 9), -bury, H * 1.1), inf = rock.avgDisp;
  const n = clamp(Math.round(W / 16), 2, 6), cols = [];
  for (let i = 0; i < n; i++) {
    const cx = (-0.5 + (i + 0.5) / n) * W * 0.86 + rng.range(-0.1, 0.1) * W / n, e = Math.abs(cx) / (W / 2);
    const zf = D * rng.range(0.5, 1.0) * (1 - 0.55 * e * e), top = H * rng.range(0.55, 1.0) * (1 - 0.2 * e), yaw = rng.range(-0.3, 0.3);
    cols.push({ x: cx, y: (top - bury) / 2, z: (zf - back) / 2, hx: W / n * rng.range(0.42, 0.7), hy: (top + bury) / 2, hz: (zf + back) / 2, c: Math.cos(yaw), s: Math.sin(yaw), rr: gran ? 1.2 : 3 });
  }
  const ledges = [];
  for (const f of [rng.range(0.28, 0.48), rng.range(0.62, 0.86)]) {
    const cx = rng.range(-0.25, 0.25) * W, hw = W * rng.range(0.2, 0.42);
    ledges.push({ x: cx, y: f * H, hx: hw, hy: H * rng.range(0.025, 0.045) * (gran ? 1.8 : 1), zf: D * rng.range(0.7, 1.05) * (1 - 0.5 * Math.pow(Math.abs(cx) / (W / 2), 2)) });
  }
  const kk = D * (gran ? 0.06 : 0.14);
  const sdf = (x, y, z) => {
    const bt = H * (0.5 + 0.22 * blocky(x / (W * 0.3) + 3.3, 0.5, 0.5, 0.04, 0.1, 0.1, seed + 5));
    let d = sdBox(x, y - (bt - bury) / 2, z + back * 0.5 - D * 0.06, W * 0.5, (bt + bury) / 2, back * 0.5 + D * 0.06);
    for (let i = 0; i < cols.length; i++) {
      const b = cols[i], dx = x - b.x, dz = z - b.z;
      const lx = b.c * dx + b.s * dz, lz = -b.s * dx + b.c * dz;
      d = smin(d, sdBox(lx, y - b.y, lz, b.hx - b.rr, b.hy - b.rr, b.hz - b.rr) - b.rr - inf, kk);
    }
    for (let i = 0; i < ledges.length; i++) { const l = ledges[i]; d = smin(d, sdBox(x - l.x, y - l.y, z - (l.zf - back) / 2, l.hx - 1, l.hy - 1, (l.zf + back) / 2 - 1) - 1 - inf * 0.7, 1.5); }
    const zEnv = D * 1.12 * (1 - Math.pow(Math.min(1, Math.abs(x) / (W * 0.5)), 2.6)) + D * 0.1 * sx.noise2(x * 0.05, y * 0.03);
    d = smax(d, z - zEnv, 3);
    return d + (lod ? rock.avgDisp : rock.disp(x, y, z));
  };
  const hook = (x, y, z, nx, ny, nz, ao, out) => {
    const k = 0.8 + 0.2 * smoothstep(-0.03 * H, 0.14 * H, y);
    out[0] *= k; out[1] *= k; out[2] *= k;
  };
  let geo, cell = lod ? Math.max(W, H, D * 2) / 7.5 : Math.max(W, H) / 40 / Math.sqrt(detail);
  for (;;) {
    geo = rockMesh(rock, sdf, [-W * 0.5 - cell, -bury, -back], [W * 0.5 + cell, H + 4, D * 1.15 + 2], cell, hook, lod ? { crease: 50, slack: cell } : {});
    if (!lod || geo.index.count / 3 <= 300) break;
    cell *= 1.15;
  }
  return makeParts({ [rock.mat]: geo }, { bury, back });
}

// ═════════════════════════════════════════════════════════════ overhang
// Ledge jutting from a wall. The wall face is the plane x=0: the root continues to
// x = -buryX (info.buryX, ≥ 0.4*reach) and is buried; the ledge reaches toward +X by `reach`
// at z=0 and tapers to nothing at z = ±width/2. y=0 = nominal underside of the outer half
// (flown under); the corbelled root drops to about y = -1.6*thickness at the wall; the top
// surface is around y = thickness … 1.3*thickness.
export function overhang(opts = {}) {
  const { width = 80, reach = 45, thickness = 14, style = 'sandstone', seed = 1, detail = 1 } = opts;
  const W = width, Rc = reach, T = thickness, buryX = Math.max(0.4 * Rc, 12);
  const rng = new RNG(seed * 1307 + 77), sx = new Simplex(seed * 37 + 5);
  const rock = makeRock(style, seed, clamp(T * 0.3, 2.2, 7), -3 * T, 2.5 * T);
  const n1 = rng.range(0, 40), skew = rng.range(-0.2, 0.2) * W;
  const tip = (z) => { const u = Math.min(1, Math.abs(z - skew * (1 - Math.abs(z) / (W / 2))) / (W / 2)); return Rc * (1 - Math.pow(u, 2.6)) * (0.86 + 0.14 * sx.noise2(z * 0.045 + n1, 2)); };
  const hang = 0.34 * T, hb = clamp(T * 0.45, 3, 9), sH = seed * 5 + 3, kk = T * 0.22;
  const sdf = (x, y, z) => {
    const top = T * (1.0 + 0.3 * clamp(1 - x / Rc, 0, 1.6)) + T * 0.12 * sx.noise2(x * 0.04, z * 0.04 + n1);
    const un = T * 0.62 * smoothstep(0.35 * Rc, Rc, x) - T * 1.7 * Math.pow(clamp(1 - x / (0.42 * Rc), 0, 1.25), 1.6);
    let d = smax(smax(y - top, un - y, kk), x - tip(z), kk);
    const wu = smoothstep(T * 0.55, 0, y - un);
    if (wu > 0) d += hang * wu * blocky(x / hb, y / (hb * 2), z / hb + 0.5 * hash3(Math.floor(x / hb), 0, 0, sH), 0.3 / hb, 0.1, 0.3 / hb, sH);
    return d + rock.disp(x, y, z);
  };
  const cell = Math.max(W, Rc) / 44 / Math.sqrt(detail);
  const geo = rockMesh(rock, sdf, [-buryX, -T * 2.4, -W * 0.5 - cell], [Rc * 1.06 + cell, T * 1.9 + 3, W * 0.5 + cell], cell, (x, y, z, nx, ny, nz, ao, out) => {
    const k = 0.72 + 0.28 * smoothstep(-0.7, 0.1, ny);
    out[0] *= k; out[1] *= k; out[2] *= k;
  }, { slack: hang });
  return makeParts({ [rock.mat]: geo }, { buryX, rootDrop: 1.7 * T, top: 1.5 * T });
}

// ═════════════════════════════════════════════════════════════ stalactites
// Cluster hanging from the ceiling plane y=0 down to y = -maxLength. Footprint width (X) by
// depth (Z), centred. The fused root mass continues up to y = +0.3*maxLength: bury that in the roof.
function stalactiteMesh(o, cellScale = 1) {
  const { width = 30, depth = 20, maxLength = 24, count = 14, seed = 1 } = o;
  const rng = new RNG(seed * 811 + 29), sx = new Simplex(seed * 41 + 13), ML = maxLength;
  const cones = [];
  const lines = [];
  for (let i = 0; i < 2; i++) lines.push(rng.range(-0.3, 0.3) * width, rng.range(-0.3, 0.3) * depth, rng.range(0, PI));
  for (let i = 0; i < count; i++) {
    const li = (i % 3 === 2) ? -1 : (i % 2) * 3;
    let x, z;
    if (li < 0) { x = rng.range(-0.42, 0.42) * width; z = rng.range(-0.42, 0.42) * depth; }
    else { const t = rng.range(-0.45, 0.45) * Math.min(width, depth * 1.6); x = clamp(lines[li] + Math.cos(lines[li + 2]) * t, -0.44 * width, 0.44 * width); z = clamp(lines[li + 1] + Math.sin(lines[li + 2]) * t, -0.44 * depth, 0.44 * depth); }
    const l = ML * (i === 0 ? 1 : i < 3 ? rng.range(0.6, 0.9) : rng.range(0.2, 0.6));
    cones.push({ x, z, l, r: l * rng.range(0.055, 0.095) + ML * 0.022, lx: rng.range(-0.08, 0.08), lz: rng.range(-0.08, 0.08), ph: rng.range(0, 9), pw: rng.range(1.2, 2.2) });
  }
  const top = ML * 0.3, n1 = rng.range(0, 30);
  const sdf = (x, y, z) => {
    // lumpy ceiling boss with a ragged footprint
    const ex = x / (width * 0.5), ez = z / (depth * 0.5);
    const foot = (Math.sqrt(ex * ex + ez * ez) - 1) * Math.min(width, depth) * 0.5;
    let d = Math.max(ML * (0.1 + 0.07 * sx.noise2(x / (ML * 0.4) + n1, z / (ML * 0.4))) - y, foot);
    for (let i = 0; i < cones.length; i++) {
      const c = cones[i], dx = x - c.x - c.lx * y, dz = z - c.z - c.lz * y;
      if (Math.abs(dx) > c.r * 2.2 + 3 || Math.abs(dz) > c.r * 2.2 + 3) continue;
      const t = -y / c.l;                                   // 0 at the ceiling, 1 at the tip
      const rr = Math.sqrt(dx * dx + dz * dz);
      let dc;
      if (t >= 1) { const dy = -c.l - y; dc = Math.sqrt(rr * rr + dy * dy) - 0.05; }
      else {
        const tt = t < 0 ? 0 : t;
        let rad = c.r * ((0.8 * Math.pow(1 - tt, c.pw) + 0.2 * (1 - tt)) * (1 + 0.1 * Math.sin(y * 7 / c.r * 0.35 + c.ph)) + 0.03) + (t < 0 ? y * 0.9 : 0);
        rad *= 1 + 0.16 * sx.noise3(dx / c.r * 0.9 + c.ph, y * 0.03, dz / c.r * 0.9);
        dc = (rr - rad) * 0.8;
      }
      d = smin(d, dc, ML * 0.045);
    }
    return d;
  };
  const cell = ML / 30 * cellScale;
  const m = polygonize(sdf, [-width * 0.5 - cell, -ML - cell * 2, -depth * 0.5 - cell], [width * 0.5 + cell, top, depth * 0.5 + cell], cell, { slack: ML * 0.05 });
  return { m, ML, sx };
}
function stalactiteColor(ML, sx, ice) {
  return (x, y, z, nx, ny, nz, ao, out) => {
    let v = (0.5 + 0.5 * ao) * (0.72 + 0.28 * smoothstep(-ML, 0, y));
    v *= 0.86 + 0.14 * sx.noise3(x * 0.5, y * 0.04, z * 0.5);       // drip streaks
    if (ice) { out[0] = v * 0.8; out[1] = v * 0.93; out[2] = v * 1.05; } else { out[0] = v * 1.0; out[1] = v * 0.985; out[2] = v * 0.95; }
  };
}
export function stalactites(opts = {}) {
  const { style = 'sandstone' } = opts;
  const { m, ML, sx } = stalactiteMesh(opts, 1 / Math.sqrt(opts.detail ?? 1));
  const ice = style === 'ice';
  return makeParts({ [ice ? 'ice' : 'rock']: meshToGeometry(m, ice ? 26 : 48, stalactiteColor(ML, sx, ice)) }, { rootTop: ML * 0.3 });
}


// ═════════════════════════════════════════════════════════════ caveShell
// Tunnel roof laid over an open slot canyon. `rings` = cross-sections along the flight path:
// { c: floor centre, right: unit, up: unit, halfWidth, height } (Vector3 or {x,y,z}); the result
// is already in the rings' own (world) coordinates — place it with an identity transform.
// The vault's nominal inner surface is ~1.08x (halfWidth, height); ribs, pendants and stubs
// intrude, but the box |a| <= 0.7*halfWidth, 0 <= b <= 0.75*height (a along right, b along up)
// is carved clear along the whole length. Side walls continue `plunge` (default 30 m) below the
// floor line and flare outward; cave mouths overhang ~0.3*height beyond the first/last ring and
// their side jambs recede a little inside it.
// Parts: rock shell (+ fused stalactite clusters), 'glow' crystals (solid:false).
export function demoRings(seed = 1, n = 9, step = 40) {
  const rng = new RNG(seed * 97 + 1), out = [];
  let x = 0, z = 0, yaw = 0;
  for (let i = 0; i < n; i++) {
    yaw += rng.range(-0.16, 0.16);
    const f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    out.push({ c: new THREE.Vector3(x, 0, z), right: new THREE.Vector3(-f.z, 0, f.x).multiplyScalar(-1), up: new THREE.Vector3(0, 1, 0), halfWidth: 48 + rng.range(-8, 10), height: 78 + rng.range(-10, 12) });
    x += f.x * step; z += f.z * step;
  }
  return out;
}
export function caveShell(opts = {}) {
  const { seed = 1, style = 'granite', detail = 1, plunge = 30, crystals = true } = opts;
  const rings = opts.rings ?? demoRings(seed);
  const n = rings.length, S = [0];
  for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(rings[i].c.x - rings[i - 1].c.x, rings[i].c.y - rings[i - 1].c.y, rings[i].c.z - rings[i - 1].c.z));
  const L = S[n - 1];
  const rng = new RNG(seed * 5501 + 7), sx = new Simplex(seed * 43 + 2);
  const seg = (s) => { let lo = 0, hi = n - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S[m] <= s) lo = m; else hi = m - 1; } return lo; };
  const NT = Math.ceil(L) + 2, hwT = new Float32Array(NT), hT = new Float32Array(NT);
  let hwM = 0, hM = 0, hwMax = 0, hMax = 0;
  for (let i = 0; i < NT; i++) {
    const s = Math.min(i, L), k = seg(s), t = clamp((s - S[k]) / Math.max(1e-6, S[k + 1] - S[k]), 0, 1), tt = t * t * (3 - 2 * t);
    hwT[i] = lerp(rings[k].halfWidth, rings[k + 1].halfWidth, tt); hT[i] = lerp(rings[k].height, rings[k + 1].height, tt);
    hwM += hwT[i] / NT; hM += hT[i] / NT; hwMax = Math.max(hwMax, hwT[i]); hMax = Math.max(hMax, hT[i]);
  }
  const fwd0 = new THREE.Vector3().subVectors(rings[1].c, rings[0].c).normalize(), fwd1 = new THREE.Vector3().subVectors(rings[n - 1].c, rings[n - 2].c).normalize();
  const toWorld = (a, b, s, o) => {
    const sc = clamp(s, 0, L), k = seg(sc), t = clamp((sc - S[k]) / Math.max(1e-6, S[k + 1] - S[k]), 0, 1), r0 = rings[k], r1 = rings[k + 1];
    let rx = lerp(r0.right.x, r1.right.x, t), ry = lerp(r0.right.y, r1.right.y, t), rz = lerp(r0.right.z, r1.right.z, t);
    let ux = lerp(r0.up.x, r1.up.x, t), uy = lerp(r0.up.y, r1.up.y, t), uz = lerp(r0.up.z, r1.up.z, t);
    const rl = Math.hypot(rx, ry, rz) || 1, ul = Math.hypot(ux, uy, uz) || 1;
    rx /= rl; ry /= rl; rz /= rl; ux /= ul; uy /= ul; uz /= ul;
    const e = s - sc, f = e < 0 ? fwd0 : fwd1;
    o[0] = lerp(r0.c.x, r1.c.x, t) + rx * a + ux * b + f.x * e;
    o[1] = lerp(r0.c.y, r1.c.y, t) + ry * a + uy * b + f.y * e;
    o[2] = lerp(r0.c.z, r1.c.z, t) + rz * a + uz * b + f.z * e;
  };
  const mn = Math.min(hwM, hM);
  const over = clamp(0.3 * hM, 12, 34);
  const per0 = 4 * hM + 4 * plunge + 3.2 * hwM + 100;
  const cell = clamp(Math.sqrt(2 * per0 * (L + 2 * over) / (10800 * detail)), 2.5, 7.5);
  const rock = makeRock(style, seed, clamp(cell * 2.2, 5, 12), -plunge, hMax + 80);
  const tw0 = Math.max(clamp(0.34 * hwM, 12, 30), 1.4 * rock.maxDisp + 9), tr0 = Math.max(clamp(0.3 * hM, 14, 34), 1.4 * rock.maxDisp + 9);
  const ribs = []; for (let s = rng.range(20, 45); s < L - 12; s += rng.range(32, 70)) ribs.push(s, rng.range(6, 12), rng.range(0.5, 1));
  const lam = 1 / (0.5 * mn), n1 = rng.range(0, 40), n2 = rng.range(0, 40);
  const hwAt = (s) => { const u = clamp(s, 0, L); const i = u | 0; return hwT[i] + (hwT[i + 1] - hwT[i]) * (u - i); };
  const hAt = (s) => { const u = clamp(s, 0, L); const i = u | 0; return hT[i] + (hT[i + 1] - hT[i]) * (u - i); };
  const PV = (s) => 2.7 + 0.5 * sx.noise2(s / 120, 7.7 + n1);
  const roofNom = (a, s) => { const p = PV(s), u = Math.min(0.999, Math.abs(a) / (hwAt(s) * 1.08)); return hAt(s) * 1.08 * Math.pow(1 - Math.pow(u, p), 1 / p); };
  const wallNom = (b, s) => { const p = PV(s), u = Math.min(0.999, Math.max(b, 0) / (hAt(s) * 1.08)); return hwAt(s) * 1.08 * Math.pow(1 - Math.pow(u, p), 1 / p); };
  // big roof pendants and floor-edge stubs live in the coarse field
  const cones = [];
  for (let s = rng.range(12, 30); s < L - 10; s += rng.range(16, 34)) {
    const hw = hwAt(s), h = hAt(s), a = rng.range(-0.86, 0.86) * hw, rb = roofNom(a, s);
    const l = Math.min(rng.range(0.1, 0.24) * h, Math.abs(a) < 0.74 * hw ? rb - 0.8 * h : 0.3 * h);
    if (l > 5) cones.push({ a, s, y0: rb + l * 0.35, y1: rb - l, r: clamp(l * rng.range(0.2, 0.3), 2.5, 9), la: rng.range(-0.1, 0.1), ls: rng.range(-0.1, 0.1) });
  }
  for (let s = rng.range(10, 30); s < L - 8; s += rng.range(14, 30)) {
    const hw = hwAt(s), h = hAt(s), side = rng.sign(), hh = rng.range(0.08, 0.26) * h, r = clamp(hh * rng.range(0.28, 0.42), 3, 0.13 * hw);
    cones.push({ a: side * hw * rng.range(0.92, 1.04), s, y0: -14, y1: hh, r, la: -side * rng.range(0, 0.12), ls: rng.range(-0.08, 0.08) });
  }
  const sky = [];
  const nSky = opts.skylights ?? Math.round(L / 170);
  for (let i = 0; i < nSky; i++) sky.push({ a: rng.range(-0.3, 0.3) * hwM, s: L * (i + rng.range(0.3, 0.7)) / nSky, r: rng.range(0.14, 0.22) * hwM, ph: rng.range(0, 9) });
  const sdf = (a, b, s) => {
    const hw = hwAt(s), h = hAt(s), aa = Math.abs(a), bb = b > 0 ? b : 0;
    const m = Math.min(s, L - s);
    const fl = 1.08 * (1 + 0.16 * Math.exp(-Math.max(m, 0) / (0.5 * hw)));
    const wob = sx.noise3(a * lam, b * lam, s * lam);
    let rb = 0;
    for (let i = 0; i < ribs.length; i += 3) { const q = (s - ribs[i]) / ribs[i + 1]; if (q > -3 && q < 3) rb += ribs[i + 2] * Math.exp(-q * q); }
    const pv = PV(s), mnn = Math.min(hw, h);
    const hwv = hw * fl - (0.07 * rb + 0.045 * wob) * mnn, hv = h * fl - (0.05 * rb + 0.045 * wob) * mnn;
    const f = Math.pow(Math.pow(aa / hwv, pv) + Math.pow(bb / hv, pv), 1 / pv);
    const dV = (f - 1) * Math.min(hwv, hv) * 0.85;
    const mound = sx.noise2(s / 70 + n2, a / 70);
    const brow = Math.exp(-Math.max(m, 0) / 30);
    const hwo = hw * 1.08 + tw0 * (1 + 0.3 * sx.noise2(s / 60, 11 + n1) + 0.4 * brow) + 0.35 * (b < 0 ? -b : 0);
    const ho = h * 1.08 + tr0 * (1 + 0.35 * mound + 0.5 * brow);
    const fo = Math.pow(Math.pow(aa / hwo, 2.3) + Math.pow(bb / ho, 2.3), 1 / 2.3);
    const er = rock.disp(a, b, s);
    let d = Math.max((fo - 1) * Math.min(hwo, ho) * 0.85 + er * 0.5, er * 0.9 - dV);
    for (let i = 0; i < cones.length; i++) {
      const c = cones[i], ds = s - c.s;
      if (ds > c.r + 8 || ds < -c.r - 8) continue;
      const t = (b - c.y0) / (c.y1 - c.y0);                 // 0 root → 1 tip
      const da = a - c.a - c.la * (b - c.y0), dss = ds - c.ls * (b - c.y0);
      const rr = Math.sqrt(da * da + dss * dss);
      let dc;
      if (t >= 1) { const dy = b - c.y1; dc = Math.sqrt(rr * rr + dy * dy) - 0.6; }
      else { const tt = t < 0 ? 0 : t; dc = (rr - c.r * (0.85 * Math.pow(1 - tt, 1.3) + 0.15 * (1 - tt)) - 0.6) * 0.8; if (t < -0.15) dc = Math.max(dc, (c.y1 > c.y0 ? c.y0 - b : b - c.y0) - 4); }
      d = smin(d, dc, 3.5);
    }
    // natural mouths: heavy brow overhead, jambs receding
    const bf = b / h - 0.42, rag = 7 * sx.noise2(a / 17 + n1, b / 17), rag2 = 7 * sx.noise2(a / 17 + n2 + 30, b / 17);
    d = smax(d, (-over * 1.6 * bf + rag) - s, 6);
    d = smax(d, s - (L + over * 1.6 * bf - rag2), 6);
    for (let i = 0; i < sky.length; i++) { const k = sky[i], da = a - k.a, ds = s - k.s; if (b > h * 0.5 && Math.abs(ds) < k.r * 2) d = smax(d, k.r * (1 + 0.25 * sx.noise2(Math.atan2(ds, da) * 0.8 + k.ph, b / 20)) - Math.sqrt(da * da + ds * ds), 4); }
    const dc = Math.max(aa - 0.72 * hw, b - 0.77 * h);
    return d > -dc ? d : -dc;
  };
  const tw1 = tw0 * 1.8 + 0.35 * plunge;
  const b0 = [-(hwMax * 1.08 + tw1), -plunge, -over * 1.3 - 10], b1 = [hwMax * 1.08 + tw1, hMax * 1.08 + tr0 * 2.1 + 4, L + over * 1.3 + 10];
  // fake bounce light from the crystal clusters, baked into the shell tint
  const glows = [], cs = clamp(mn / 48, 0.7, 1.8);
  const tmp = [0, 0, 0];
  const march = (a, b, s, da, db, maxD) => { let t = 0; while (t < maxD && sdf(a + da * t, b + db * t, s) > 0) t += 0.6; return t; };
  const glow = new Soup();
  if (crystals) {
    for (let s = rng.range(18, 40); s < L - 15; s += rng.range(26, 60)) {
      const side = rng.sign(), h = hAt(s), b = rng.range(0.06, 0.62) * h;
      let a = side * (wallNom(b, s) - 3);
      let na = -a, nb = 0.45 * h - b; const nl = Math.hypot(na, nb); na /= nl; nb /= nl;
      const t = march(a, b, s, -na, -nb, 16); a -= na * t; const bb = b - nb * t;
      const violet = rng.chance(0.25), I = rng.range(0.8, 1.2);
      glows.push({ a, b: bb, s, r: rng.range(11, 18), c: violet ? [0.75, 0.5, 1.3] : [0.35, 1.05, 1.3] });
      for (let k = rng.int(5, 9); k > 0; k--) {
        const len = rng.range(3, 8) * cs * (k === 1 ? 1.5 : 1), r = len * rng.range(0.1, 0.16);
        let dx = na + rng.range(-0.7, 0.7), dy = nb + rng.range(-0.5, 0.8), dz = rng.range(-0.7, 0.7); const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
        // orthonormal frame around the crystal axis
        let ux = -dy, uy = dx, uz = 0; let ul = Math.hypot(ux, uy, uz); if (ul < 1e-3) { ux = 1; uy = 0; ul = 1; } ux /= ul; uy /= ul;
        const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux;
        const ba = a - dx * 1.2 + rng.range(-1.5, 1.5), bbb = bb - dy * 1.2 + rng.range(-1.5, 1.5), bs = s - dz * 1.2 + rng.range(-2, 2);
        const ring = (tt, rr) => { const o = []; for (let q = 0; q < 6; q++) { const an = q * PI / 3, cx = Math.cos(an) * rr, sy = Math.sin(an) * rr; const w = [0, 0, 0]; toWorld(ba + dx * tt + ux * cx + vx * sy, bbb + dy * tt + uy * cx + vy * sy, bs + dz * tt + uz * cx + vz * sy, w); o.push(w); } return o; };
        const c0 = violet ? [0.28 * I, 0.14 * I, 0.6 * I] : [0.08 * I, 0.42 * I, 0.6 * I], c1 = violet ? [0.8 * I, 0.55 * I, 1.25 * I] : [0.45 * I, 1.1 * I, 1.25 * I];
        const r0 = ring(0, r), r1 = ring(len * 0.78, r * 0.8), tip = [0, 0, 0]; toWorld(ba + dx * len, bbb + dy * len, bs + dz * len, tip);
        glow.loft(r0, r1, c0, c1);
        for (let q = 0; q < 6; q++) glow.tri(r1[q], r1[(q + 1) % 6], tip, c1, c1, [c1[0] * 1.2, c1[1] * 1.2, c1[2] * 1.2]);
      }
    }
  }
  const geos = [rockMesh(rock, sdf, b0, b1, cell, (a, b, s, nx, ny, nz, ao, out) => {
    const hw = hwAt(s), h = hAt(s);
    const inside = Math.abs(a) < hw * 1.2 && b < h * 1.2 ? 1 : 0;
    const m = Math.min(s, L - s);
    let k = inside ? lerp(0.96, 0.8, smoothstep(-10, 60, m)) : 1;
    if (inside) for (let i = 0; i < sky.length; i++) { const q = Math.hypot(a - sky[i].a, s - sky[i].s) / (sky[i].r * 3.2); if (q < 1) k = Math.max(k, lerp(1.0, k, q)); }
    let r = out[0] * k, g = out[1] * k, bl = out[2] * k;
    for (let i = 0; i < glows.length; i++) {
      const G = glows[i], ds = s - G.s; if (ds > G.r * 2.5 || ds < -G.r * 2.5) continue;
      const da = a - G.a, db = b - G.b, w = 0.55 / (1 + (da * da + db * db + ds * ds) / (G.r * G.r * 0.22));
      r += G.c[0] * w * 0.5; g += G.c[1] * w * 0.5; bl += G.c[2] * w * 0.5;
    }
    out[0] = r; out[1] = g; out[2] = bl;
  }, { slack: 4, map: toWorld })];
  // finer stalactite clusters fused into the roof
  const nCl = opts.clusters ?? Math.max(1, Math.round(L / 60));
  for (let i = 0; i < nCl; i++) {
    const s = clamp(L * (i + rng.range(0.25, 0.75)) / nCl, 14, L - 14), hw = hwAt(s), h = hAt(s), a = rng.range(-0.55, 0.55) * hw;
    const rb = roofNom(a, s), t = march(a, rb - 2, s, 0, 1, 20), ML = Math.min(0.2 * h, rb - 0.8 * h);
    if (ML < 6) continue;
    const { m, sx: nsx } = stalactiteMesh({ width: clamp(0.4 * hw, 14, 30), depth: rng.range(14, 24), maxLength: ML, count: 8, seed: seed * 50 + i }, 2.7);
    const P = m.pos, y0 = rb - 2 + t + 1.5;
    for (let q = 0; q < P.length; q += 3) { toWorld(a + P[q], y0 + P[q + 1], s + P[q + 2], tmp); P[q] = tmp[0]; P[q + 1] = tmp[1]; P[q + 2] = tmp[2]; }
    const col = [0, 0, 0];
    geos.push(meshToGeometry(m, rock.crease + 6, (x, y, z, nx, ny, nz, ao, out) => { rock.color(x, y, z, nx, ny, nz, ao, col); const v = 0.7 * (0.55 + 0.45 * ao); out[0] = col[0] * v; out[1] = col[1] * v; out[2] = col[2] * v; }));
  }
  const by = { [rock.mat]: geos };
  const gg = glow.build(30);
  if (gg) by['glow:deco'] = gg;
  return makeParts(by, { length: L, plunge, clear: { halfWidthFrac: 0.7, heightFrac: 0.75 }, mouthOverhang: over, style: rock.style });
}

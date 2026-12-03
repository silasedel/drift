// DRIFTLINE II — built obstacle kit: megastructures of the vanished Vael civilisation, their
// crashed hardware, plus neon-city and orbital-station set-pieces.
//
// Every builder is a pure function (opts) => Part[] with Part = { geometry, mat, solid }.
// Geometry: LOCAL space, metres, Y up, attributes position / normal / color (vertex tint that
// multiplies the material; for 'glow' it IS the emissive colour and may exceed 1). No UVs.
// mat: 'stone' | 'metal' | 'glow'. solid:false parts (all glow, thin cables) must not collide.
// Deterministic from opts.seed. One Part per material (per solid flag).
//
// The returned array carries `info`:
//   info.openings : [{ shape: 'rect' | 'ellipse', x, y, rx, ry, … }] — every flyable opening in
//                   the local XY plane (centre + half-extents; flight is along Z). Guaranteed
//                   free of solid geometry (dev/structs.js → kit.verify() ray-tests them).
//   info.band     : { yMin, yMax } for pieces you dodge over / under (chain, bridge, pipes, sign).
//   info.bury / footY / halfSpan / extentX … : how far footings reach, see each builder's comment.
//   info.groundY, info.fly : preview hints only.
//
// Builders: viaduct, colossusRing, ruinTower, pylon, chainSpan, wreckRibs, obelisk, ruinWall,
//           skyBridge, holoSign, stationArch, pipeRun, relayBeacon (+ relayGate, a sleek tech ring).
// Two modelling back-ends: Soup (rocks.js; welded triangle soup with crease normals — masonry
// row-walls, chain links) and MB (below; direct builder with bevelled prisms, sweeps, sectors).

import * as THREE from 'three';
import { RNG, Simplex, clamp, lerp, smoothstep } from '../../core/noise.js';
import { Soup, makeParts, hash3 } from './rocks.js';

const PI = Math.PI, TAU = PI * 2;
const CYAN = [0.3, 1.0, 1.2];
const sc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const stoneCol = (v, warm = 0) => [v * (1 + 0.03 * warm), v * 0.99, v * (0.955 - 0.03 * warm)];
const metalCol = (v, warm = 0) => [v * (1 + 0.05 * warm), v, v * (1.04 - 0.06 * warm)];

// ───────────────────────────────────────────────────────────── block helpers
function face(sp, a, b, c, d, ca, cb, cc, cd, maxLen) {
  if (!maxLen) { sp.quad(a, b, c, d, ca, cb, cc, cd); return; }
  const nu = clamp(Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / maxLen), 1, 20);
  const nv = clamp(Math.ceil(Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / maxLen), 1, 20);
  if (nu === 1 && nv === 1) { sp.quad(a, b, c, d, ca, cb, cc, cd); return; }
  const P = (u, v) => { const o = [0, 0, 0]; for (let k = 0; k < 3; k++) o[k] = (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v; return o; };
  const C = (u, v) => { const o = [0, 0, 0]; for (let k = 0; k < 3; k++) o[k] = (ca[k] * (1 - u) + cb[k] * u) * (1 - v) + (cd[k] * (1 - u) + cc[k] * u) * v; return o; };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const u0 = i / nu, u1 = (i + 1) / nu, v0 = j / nv, v1 = (j + 1) / nv;
    sp.quad(P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), C(u0, v0), C(u1, v0), C(u1, v1), C(u0, v1));
  }
}
const FACES = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
// Hexahedral block from 8 corners (0-3 one ring, 4-7 the ring "above" it). Faces are oriented
// outward automatically. cB / cT tint the two rings.
function blk(sp, p, cB, cT = cB, maxLen = 0) {
  let mx = 0, my = 0, mz = 0;
  for (let i = 0; i < 8; i++) { mx += p[i][0] / 8; my += p[i][1] / 8; mz += p[i][2] / 8; }
  for (let f = 0; f < 6; f++) {
    const q = FACES[f], a = p[q[0]], b = p[q[1]], c = p[q[2]], d = p[q[3]];
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const fx = (a[0] + b[0] + c[0] + d[0]) / 4 - mx, fy = (a[1] + b[1] + c[1] + d[1]) / 4 - my, fz = (a[2] + b[2] + c[2] + d[2]) / 4 - mz;
    const col = (i) => (i < 4 ? cB : cT);
    if (nx * fx + ny * fy + nz * fz >= 0) face(sp, a, b, c, d, col(q[0]), col(q[1]), col(q[2]), col(q[3]), maxLen);
    else face(sp, a, d, c, b, col(q[0]), col(q[3]), col(q[2]), col(q[1]), maxLen);
  }
}
// axis-aligned (optionally yawed) box; sides shade from 0.86 at the foot to 1 at the top
function box(sp, cx, cy, cz, hx, hy, hz, col, o = {}) {
  const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0), p = [];
  const tx = o.taperX ?? 1, tz = o.taperZ ?? 1;
  for (let k = 0; k < 2; k++) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const lx = sx * hx * (k ? tx : 1), lz = sz * hz * (k ? tz : 1);
    p.push([cx + c * lx + s * lz, cy + (k ? hy : -hy), cz - s * lx + c * lz]);
  }
  blk(sp, p, sc(col, o.foot ?? 0.86), col, o.maxLen || 0);
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
// freely rotated box (rx, ry, rz euler)
function rbox(sp, cx, cy, cz, hx, hy, hz, rx, ry, rz, col) {
  _m.compose(_v.set(cx, cy, cz), _q.setFromEuler(_e.set(rx, ry, rz)), _s);
  const e = _m.elements, p = [];
  for (let k = 0; k < 2; k++) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const x = sx * hx, y = k ? hy : -hy, z = sz * hz;
    p.push([e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]);
  }
  blk(sp, p, sc(col, 0.85), col);
}
// box between two points with a square-ish section (struts, beams)
function beam(sp, a, b, w, h, col, up = [0, 1, 0]) {
  let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
  let sx = dy * up[2] - dz * up[1], sy = dz * up[0] - dx * up[2], sz = dx * up[1] - dy * up[0]; let sl = Math.hypot(sx, sy, sz);
  if (sl < 1e-4) { sx = 1; sy = 0; sz = 0; sl = 1; } sx /= sl; sy /= sl; sz /= sl;
  const ux = sy * dz - sz * dy, uy = sz * dx - sx * dz, uz = sx * dy - sy * dx, p = [];
  for (const e of [a, b]) for (const [s1, s2] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.push([e[0] + sx * s1 * w / 2 + ux * s2 * h / 2, e[1] + sy * s1 * w / 2 + uy * s2 * h / 2, e[2] + sz * s1 * w / 2 + uz * s2 * h / 2]);
  blk(sp, p, col, col);
}
// loft two point rings with automatic outward orientation; optional triangulated caps
function loftAuto(sp, r0, r1, c0, c1 = c0, cap0 = false, cap1 = false, tris = null) {
  const n = r0.length; let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) { cx += (r0[i][0] + r1[i][0]) / (2 * n); cy += (r0[i][1] + r1[i][1]) / (2 * n); cz += (r0[i][2] + r1[i][2]) / (2 * n); }
  let vote = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = r0[i], b = r0[j], c = r1[j];
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    vote += nx * ((a[0] + c[0]) / 2 - cx) + ny * ((a[1] + c[1]) / 2 - cy) + nz * ((a[2] + c[2]) / 2 - cz) > 0 ? 1 : -1;
  }
  const C0 = Array.isArray(c0[0]) ? (i) => c0[i] : () => c0, C1 = Array.isArray(c1[0]) ? (i) => c1[i] : () => c1;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (vote >= 0) sp.quad(r0[i], r0[j], r1[j], r1[i], C0(i), C0(j), C1(j), C1(i)); else sp.quad(r0[j], r0[i], r1[i], r1[j], C0(j), C0(i), C1(i), C1(j));
  }
  const capIt = (r, C, other) => {
    const T = tris || Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]);
    let ox = 0, oy = 0, oz = 0, mx = 0, my = 0, mz = 0;
    for (let i = 0; i < n; i++) { ox += other[i][0] / n; oy += other[i][1] / n; oz += other[i][2] / n; mx += r[i][0] / n; my += r[i][1] / n; mz += r[i][2] / n; }
    for (const t of T) {
      const a = r[t[0]], b = r[t[1]], c = r[t[2]];
      const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (nx * (mx - ox) + ny * (my - oy) + nz * (mz - oz) >= 0) sp.tri(a, b, c, C(t[0]), C(t[1]), C(t[2])); else sp.tri(a, c, b, C(t[0]), C(t[2]), C(t[1]));
    }
  };
  if (cap0) capIt(r0, C0, r1);
  if (cap1) capIt(r1, C1, r0);
}
const triangulate = (prof) => THREE.ShapeUtils.triangulateShape(prof.map((p) => new THREE.Vector2(p[0], p[1])), []);
// profile [(rho, z)] placed on a circle of radius R in the XY plane at angle a
const ringPts = (prof, R, a, k = 1, cx = 0, cy = 0, kz = k) => { const c = Math.cos(a), s = Math.sin(a); return prof.map((p) => [cx + (R + p[0] * k) * c, cy + (R + p[0] * k) * s, p[1] * kz]); };

// weathering baked per corner: streaks on vertical faces, shaded soffits, pale tops, base grime
function stoneTint(sx, baseY = 0, H = 100) {
  return (x, y, z, nx, ny, nz, c) => {
    const steep = 1 - Math.abs(ny);
    let k = 0.9 + 0.1 * sx.noise3(x * 0.021, y * 0.021, z * 0.021);
    k *= 1 - 0.24 * smoothstep(0.15, 0.75, sx.noise3(x * 0.11 + 5, y * 0.012, z * 0.11)) * steep;
    k *= 0.8 + 0.2 * smoothstep(baseY - 2, baseY + 0.12 * H, y);
    if (ny < -0.4) k *= 0.68; else if (ny > 0.7) k *= 1.07;
    const w = 0.5 * sx.noise3(x * 0.04 + 9, y * 0.04, z * 0.04);
    c[0] *= k * (1 + 0.03 * w); c[1] *= k; c[2] *= k * (1 - 0.04 * w);
  };
}
function metalTint(sx) {
  return (x, y, z, nx, ny, nz, c) => {
    const n = sx.noise3(x * 0.06, y * 0.06, z * 0.06), r = smoothstep(0.2, 0.7, sx.noise3(x * 0.13 + 7, y * 0.03, z * 0.13));
    let k = 0.86 + 0.14 * n; if (ny < -0.4) k *= 0.7;
    c[0] *= k * (1 + 0.14 * r); c[1] *= k * (1 - 0.04 * r); c[2] *= k * (1 - 0.16 * r);
  };
}

// ───────────────────────────────────────────────────────────── row wall
// Masonry wall in the XY plane (thickness z0..z1) assembled from horizontal courses. For each
// course the caller gives the solid x-intervals, so arches, corbelled openings and stepped ruin
// breaks all come out as real block-shaped teeth. Faces are split every maxLen for vertex tint.
function subtract(a, b, list) {            // [a,b] minus sorted interval list → uncovered pieces
  const out = []; let x = a;
  for (let i = 0; i < list.length; i += 2) { const l = list[i], r = list[i + 1]; if (r <= x) continue; if (l >= b) break; if (l > x) out.push(x, l); x = Math.max(x, r); if (x >= b) break; }
  if (x < b) out.push(x, b);
  return out;
}
function rowWall(sp, ys, z0, z1, intervalsAt, colAt, maxLen = 8) {
  const rows = [];
  for (let j = 0; j < ys.length - 1; j++) rows.push(intervalsAt((ys[j] + ys[j + 1]) / 2, j));
  for (let j = 0; j < rows.length; j++) {
    const y0 = ys[j], y1 = ys[j + 1], iv = rows[j], up = rows[j + 1] || [], dn = rows[j - 1] || [];
    for (let i = 0; i < iv.length; i += 2) {
      const a = iv[i], b = iv[i + 1]; if (b - a < 0.05) continue;
      const n = Math.max(1, Math.ceil((b - a) / maxLen));
      for (let k = 0; k < n; k++) {
        const xa = a + (b - a) * k / n, xb = a + (b - a) * (k + 1) / n, c0 = colAt(xa, y0, j, k), c1 = colAt(xb, y0, j, k + 1);
        sp.quad([xb, y0, z0], [xa, y0, z0], [xa, y1, z0], [xb, y1, z0], sc(c1, 0.97), sc(c0, 0.97), c0, c1);
        sp.quad([xa, y0, z1], [xb, y0, z1], [xb, y1, z1], [xa, y1, z1], sc(c0, 0.97), sc(c1, 0.97), c1, c0);
      }
      const ce = sc(colAt(a, y0, j, 0), 0.82);
      sp.quad([a, y0, z0], [a, y0, z1], [a, y1, z1], [a, y1, z0], ce);
      sp.quad([b, y0, z1], [b, y0, z0], [b, y1, z0], [b, y1, z1], ce);
      const tp = subtract(a, b, up), bt = subtract(a, b, dn);
      for (let q = 0; q < tp.length; q += 2) sp.quad([tp[q], y1, z0], [tp[q], y1, z1], [tp[q + 1], y1, z1], [tp[q + 1], y1, z0], sc(ce, 1.25));
      for (let q = 0; q < bt.length; q += 2) sp.quad([bt[q], y0, z1], [bt[q], y0, z0], [bt[q + 1], y0, z0], [bt[q + 1], y0, z1], sc(ce, 0.75));
    }
  }
  return rows;
}
const inside = (list, x, m = 0) => { for (let i = 0; i < list.length; i += 2) if (x >= list[i] + m && x <= list[i + 1] - m) return true; return false; };
// voussoir ring around an elliptical arch (centre cx, springing y, semi-axes R x rise), full
// wall depth plus `proud` each side; long/short alternation gives a toothed extrados.
function voussoirs(sp, cx, spring, R, rise, zh, o) {
  const { tA = 4.6, tB = 6.4, proud = 0.6, seed = 1, skip = null, base = 0.92, sweep = [0, PI] } = o;
  const nv = Math.max(9, Math.round(PI * (R + rise) / 2 / (o.pitch || 3.4)) | 1);
  for (let i = 0; i < nv; i++) {
    const a0 = lerp(sweep[0], sweep[1], i / nv), a1 = lerp(sweep[0], sweep[1], (i + 1) / nv), am = (a0 + a1) / 2;
    if (skip && skip(cx + R * Math.cos(am), spring + rise * Math.sin(am), am)) continue;
    const key = i === (nv - 1) / 2, t = key ? tB + (o.keyExtra ?? 2.2) : (i & 1 ? tA : tB), pr = key ? proud + 0.8 : proud + 0.15 * hash3(i, 3, 0, seed);
    const col = stoneCol(base * (0.86 + 0.14 * hash3(i, 1, 0, seed)), hash3(i, 2, 0, seed) - 0.5);
    const P = (a, tt, z) => [cx + (R + tt) * Math.cos(a), spring + (rise + tt) * Math.sin(a), z];
    blk(sp, [P(a0, 0, -zh - pr), P(a1, 0, -zh - pr), P(a1, 0, zh + pr), P(a0, 0, zh + pr), P(a0, t, -zh - pr), P(a1, t, -zh - pr), P(a1, t, zh + pr), P(a0, t, zh + pr)], sc(col, 0.72), col);
  }
  return nv;
}

// ═════════════════════════════════════════════════════════════ viaduct
// Colossal arched viaduct. Spans X (centred), flight along Z through the arches, y=0 = canyon
// floor reference, deck (roadway) top at y=height, parapet above. Piers continue to
// y = -max(0.2*height, 20); abutments run to x = ±(span/2 + clamp(0.16*span, 20, 48)) — bury
// both. `arches` is reduced automatically until each opening is ≥ 46 m wide; an arcade tier of
// small openings appears when height ≥ 135. `ruin` (0..1): ≥ 0.15 breaks one span through the
// crown (≥ 0.55 two), nibbles the parapet, kills parts of the deck-edge glow line and leaves a
// rubble heap (≤ ~14 m high) under the break. info.openings: one 'rect' per arch
// { x, y, rx, ry, halfWidth (at the springing), spring, crown, broken } — for broken spans the
// rect starts above the rubble.
export function viaduct(opts = {}) {
  const { span = 260, height = 170, deckWidth = 22, ruin = 0.3, seed = 1 } = opts;
  const S = span, H = height, W = deckWidth, zh = W / 2;
  const rng = new RNG(seed * 9176 + 11), sx = new Simplex(seed * 53 + 4);
  const st = new Soup(), mt = new Soup(), gl = new Soup();
  const bury = Math.max(0.2 * H, 20), ext = clamp(0.16 * S, 20, 48);
  let n = Math.max(1, Math.round(opts.arches ?? 3)), bay, pierW;
  for (;;) { bay = S / n; pierW = clamp(bay * 0.22, 12, 26); if (bay - pierW >= 46 || n === 1) break; n--; }
  const open = bay - pierW, R = open / 2;
  const deckT = clamp(H * 0.035, 4, 7), parH = 3.2;
  const arcade = H >= 135, arcH = arcade ? clamp(H * 0.15, 18, 30) : 0;
  const tA = 4.6, tB = 6.4;
  const yArcTop = H - deckT, yArcBot = yArcTop - arcH, crown = yArcBot - tB - 3;
  const rise = Math.min(R, crown * 0.5), spring = crown - rise;
  const X0 = -S / 2 - ext, X1 = S / 2 + ext, cxs = [];
  for (let k = 0; k < n; k++) cxs.push(-S / 2 + (k + 0.5) * bay);
  const base = 0.93;
  const tone = (x, y, j = 0) => stoneCol(base * (0.9 + 0.1 * hash3(Math.floor(x / 6.5 + (j & 1) * 0.5), j, 7, seed)), hash3(Math.floor(x / 6.5), j, 9, seed) - 0.5);
  // ── ruin: V-shaped collapses through the crown of some bays, on the masonry block grid
  const gaps = [];
  const nBroken = ruin < 0.15 ? 0 : ruin < 0.55 ? 1 : Math.min(n, 2);
  const order = cxs.map((_, i) => i).sort((a, b) => hash3(a, 1, 0, seed) - hash3(b, 1, 0, seed));
  for (let i = 0; i < nBroken; i++) {
    const k = order[i];
    gaps.push({ k, x: cxs[k] + rng.range(-0.18, 0.18) * open, yCut: lerp(crown + 2, spring + rise * 0.45, clamp((ruin - 0.15) / 0.7, 0, 1) * rng.range(0.6, 1)), slopeL: rng.range(0.35, 0.8), slopeR: rng.range(0.35, 0.8), w0: rng.range(3, 8) });
  }
  const BL = 5.6;                                           // block length used for toothed breaks
  const gapAt = (y, j) => {
    const out = [];
    for (const g of gaps) {
      if (y < g.yCut) continue;
      let l = g.x - g.w0 - (y - g.yCut) * g.slopeL, r = g.x + g.w0 + (y - g.yCut) * g.slopeR;
      const off = (j & 1) * 0.5;
      l = (Math.floor(l / BL + off + (hash3(j, 11, g.k, seed) - 0.5) * 1.4) - off) * BL;
      r = (Math.ceil(r / BL + off + (hash3(j, 12, g.k, seed) - 0.5) * 1.4) - off) * BL;
      out.push(l, r);
    }
    return out;
  };
  const inGap = (x, y) => { for (const g of gaps) if (y >= g.yCut && x > g.x - g.w0 - (y - g.yCut) * g.slopeL - 1 && x < g.x + g.w0 + (y - g.yCut) * g.slopeR + 1) return true; return false; };
  // arcade tier: tall narrow openings with corbelled (stepped) heads
  const lod = clamp(S / 300, 1, 2.2);                        // long viaducts: coarser tint grid / arcade / corbels keep the budget
  const arcPitch = arcade ? bay / Math.max(3, Math.round(bay / (13.5 * Math.sqrt(lod)))) : 0, arcW = arcPitch * 0.56;
  const arcSill = yArcBot + 3.2, arcHead = yArcTop - 2.4, arcStep = arcHead - (arcHead - arcSill) * 0.34;
  const holesAt = (y, j) => {
    let h = [];
    if (y < crown + tA * 0.5) {
      const rho = tA * 0.5, q = (y - spring) / (rise + rho);
      if (q < 1) { const hx = (R + rho) * Math.sqrt(1 - Math.max(q, 0) ** 2); for (const cx of cxs) h.push(cx - hx, cx + hx); }
    }
    if (arcade && y > arcSill && y < arcHead) {
      const k = y < arcStep ? 1 : 1 - 0.8 * Math.ceil(((y - arcStep) / (arcHead - arcStep)) * 3) / 3;
      const hw = arcW * 0.5 * k;
      if (hw > 0.4) for (let x = X0 + ((S / 2 + ext) % arcPitch) + arcPitch * 0.5 - arcPitch; x < X1; x += arcPitch) { if (Math.abs(x) > S / 2 - 2) continue; h.push(x - hw, x + hw); }
    }
    h = h.concat(gapAt(y, j));
    // merge
    const iv = []; for (let i = 0; i < h.length; i += 2) iv.push([h[i], h[i + 1]]);
    iv.sort((a, b) => a[0] - b[0]);
    const m = []; for (const v of iv) { if (m.length && v[0] <= m[m.length - 1]) m[m.length - 1] = Math.max(m[m.length - 1], v[1]); else m.push(v[0], v[1]); }
    return m;
  };
  const solidAt = (y, j) => subtract(X0, X1, holesAt(y, j));
  // ── spandrels + arcade (courses from the springing to the deck soffit)
  const nR = Math.max(4, Math.round((yArcTop - spring) / (3.4 * Math.sqrt(lod)))), ys = [];
  for (let j = 0; j <= nR; j++) ys.push(lerp(spring, yArcTop, j / nR));
  rowWall(st, ys, -zh, zh, solidAt, (x, y, j) => tone(x, y, j), 7.5 * lod);
  // deck slab + cornice, then parapets (extra breaks with ruin)
  const dys = [yArcTop, yArcTop + deckT * 0.45, H];
  rowWall(st, dys, -zh - 1.4, zh + 1.4, (y, j) => subtract(X0, X1, gapAt(y + 3, j + 40)), (x, y, j) => sc(tone(x, y, j + 3), 1.03), 9);
  const parBreak = (x) => ruin > 0.05 && sx.noise2(x * 0.03, 4.4 + ruin) > 0.62 - ruin * 0.9;
  for (const sgn of [-1, 1]) {
    const za = sgn * (zh + 0.2), zb = sgn * (zh + 1.3), pys = [H, H + parH * 0.5, H + parH];
    rowWall(st, pys, Math.min(za, zb), Math.max(za, zb), (y, j) => {
      const holes = gapAt(y + 6, j + 50).slice();
      for (let x = X0; x < X1; x += BL) if (parBreak(x + sgn * 17 + j * 3.1)) holes.push(x, x + BL);
      const iv = []; for (let i = 0; i < holes.length; i += 2) iv.push([holes[i], holes[i + 1]]); iv.sort((a, b) => a[0] - b[0]);
      const m = []; for (const v of iv) { if (m.length && v[0] <= m[m.length - 1]) m[m.length - 1] = Math.max(m[m.length - 1], v[1]); else m.push(v[0], v[1]); }
      return subtract(X0, X1, m);
    }, (x, y, j) => tone(x, y, j + 5), 9);
    // corbels under the cornice, string course under the arcade, energy line in the string course
    for (let x = X0 + 2; x < X1; x += 4.6 * lod) if (!inGap(x, yArcTop + 2)) box(st, x, yArcTop - 1.0, sgn * (zh + 0.65), 0.75, 1.0, 0.65, tone(x, 0, 9), { foot: 0.6 });
    for (let x = X0; x < X1 - 0.1; x += BL) {
      if (inGap(x + BL / 2, yArcBot + 1.5) || inGap(x, yArcBot + 1.5) || inGap(x + BL, yArcBot + 1.5)) continue;
      box(st, x + BL / 2, yArcBot + 0.3, sgn * (zh + 0.4), BL / 2, 1.1, 0.45, sc(tone(x, 0, 11), 1.04), { foot: 0.7 });
      const zg = sgn * (zh + 0.9);
      gl.quad([x, yArcBot + 0.05, zg], [x + BL, yArcBot + 0.05, zg], [x + BL, yArcBot + 0.55, zg], [x, yArcBot + 0.55, zg], sgn < 0 ? CYAN : sc(CYAN, 0.999));
      gl.quad([x + BL, yArcBot + 0.05, zg], [x, yArcBot + 0.05, zg], [x, yArcBot + 0.55, zg], [x + BL, yArcBot + 0.55, zg], CYAN);
    }
    // weathered bosses: single megablocks standing proud of the spandrel face
    for (let i = 0; i < 46; i++) {
      const j = rng.int(1, nR - 2), y = (ys[j] + ys[j + 1]) / 2, x = (Math.floor(rng.range(X0, X1) / BL) + (j & 1) * 0.5) * BL + BL / 2;
      if (!inside(solidAt(y, j), x, BL * 0.55) || inGap(x, y + 4)) continue;
      box(st, x, y, sgn * (zh + 0.12), BL / 2 - 0.12, (ys[j + 1] - ys[j]) / 2 - 0.1, rng.range(0.2, 0.42), sc(tone(x, y, j), rng.range(0.96, 1.08)), { foot: 0.9 });
    }
  }
  // ── arch rings
  const openings = [];
  cxs.forEach((cx, k) => {
    const g = gaps.find((q) => q.k === k);
    voussoirs(st, cx, spring, R, rise, zh, { tA, tB, seed: seed + k * 31, base, skip: g ? (x, y) => inGap(x, y + 1.5) : null });
    if (!g) {  // keystone inlay
      const ky = spring + rise + tB * 0.5 + 1.2;
      for (const sgn of [-1, 1]) {
        const z = sgn * (zh + 1.6);
        box(mt, cx, ky, sgn * (zh + 1.35), 1.5, 2.6, 0.22, metalCol(0.8), { foot: 0.8 });
        const d = [[cx, ky - 1.7, z], [cx + 0.75, ky, z], [cx, ky + 1.7, z], [cx - 0.75, ky, z]];
        if (sgn > 0) gl.quad(d[0], d[1], d[2], d[3], CYAN); else gl.quad(d[3], d[2], d[1], d[0], CYAN);
      }
    }
    { const y0 = g ? Math.min(18, spring * 0.4) : 0, y1 = spring + 0.55 * rise; openings.push({ shape: 'rect', x: cx, y: (y0 + y1) / 2, rx: R - 0.035 * spring - 3.5, ry: (y1 - y0) / 2, halfWidth: R, spring, crown, broken: !!g }); }
  });
  // ── piers: battered, tiered, with cutwaters, pilasters and deck turrets
  const batter = 0.035;
  for (let k = 0; k <= n; k++) {
    const px = -S / 2 + k * bay, end = k === 0 || k === n, dir = k === 0 ? -1 : 1;
    const hwTop = pierW / 2, zdTop = zh + 1.6;
    const tiers = [-bury, 0.11 * spring, 0.42 * spring, 0.72 * spring, spring];
    for (let t = 0; t < tiers.length - 1; t++) {
      const y0 = tiers[t], y1 = tiers[t + 1], pl = t === 0 ? 2.2 : 0;
      const w0 = hwTop + batter * (spring - y0) + pl, w1 = hwTop + batter * (spring - y1) + pl, d0 = zdTop + batter * 1.4 * (spring - y0) + pl, d1 = zdTop + batter * 1.4 * (spring - y1) + pl;
      const xa0 = end && dir < 0 ? X0 : px - w0, xb0 = end && dir > 0 ? X1 : px + w0, xa1 = end && dir < 0 ? X0 : px - w1, xb1 = end && dir > 0 ? X1 : px + w1;
      const c = stoneCol(base * (0.9 + 0.06 * hash3(k, t, 3, seed)), hash3(k, t, 4, seed) - 0.5);
      blk(st, [[xa0, y0, -d0], [xb0, y0, -d0], [xb0, y0, d0], [xa0, y0, d0], [xa1, y1, -d1], [xb1, y1, -d1], [xb1, y1, d1], [xa1, y1, d1]], sc(c, 0.88), c, 8 * lod);
      // belt course at the tier top
      const bw = w1 + 0.9, bd = d1 + 0.9, bxa = end && dir < 0 ? X0 : px - bw, bxb = end && dir > 0 ? X1 : px + bw;
      const cb = sc(c, 1.05);
      blk(st, [[bxa, y1 - 1.3, -bd], [bxb, y1 - 1.3, -bd], [bxb, y1 - 1.3, bd], [bxa, y1 - 1.3, bd], [bxa, y1 + 1.3, -bd], [bxb, y1 + 1.3, -bd], [bxb, y1 + 1.3, bd], [bxa, y1 + 1.3, bd]], sc(cb, 0.8), cb, 9 * lod);
    }
    // abutment mass above the springing for the end piers
    if (end) {
      const xa = dir < 0 ? X0 : px + hwTop - 0.01, xb = dir < 0 ? px - hwTop + 0.01 : X1;
      // (the spandrel wall already covers this region; add a deeper buried block for a solid root)
      const c = stoneCol(base * 0.92);
      blk(st, [[xa, spring, -zh - 3], [xb, spring, -zh - 3], [xb, spring, zh + 3], [xa, spring, zh + 3], [xa, H, -zh - 3], [xb, H, -zh - 3], [xb, H, zh + 3], [xa, H, zh + 3]].map((p) => [dir < 0 ? Math.min(p[0], -S / 2 - 6) : Math.max(p[0], S / 2 + 6), p[1], p[2]]), sc(c, 0.9), c, 9);
    }
    for (const sgn of [-1, 1]) {
      if (!end) {
        // cutwater prow
        const yc = 0.46 * spring, zb0 = zdTop + batter * 1.4 * (spring + bury) + 2.2, zb1 = zdTop + batter * 1.4 * (spring - yc);
        const w0 = hwTop + batter * (spring + bury) + 1.6, w1 = hwTop + batter * (spring - yc) - 0.6, nose0 = w0 * 1.15, nose1 = w1 * 1.05;
        const c = stoneCol(base * 0.9, 0.3), z = (v) => sgn * v;
        const b0 = [[px - w0, -bury, z(zb0 - 0.5)], [px + w0, -bury, z(zb0 - 0.5)], [px, -bury, z(zb0 + nose0)]], b1 = [[px - w1, yc, z(zb1 - 0.5)], [px + w1, yc, z(zb1 - 0.5)], [px, yc, z(zb1 + nose1)]];
        loftAuto(st, b0, b1, sc(c, 0.8), c, false, false);
        const apex = [px, yc + w1 * 1.5, z(zb1 - 0.4)];
        for (let i = 0; i < 3; i++) { const a = b1[i], b = b1[(i + 1) % 3]; if (sgn > 0 === (i !== 0)) st.tri(a, b, apex, sc(c, 1.05)); else st.tri(b, a, apex, sc(c, 1.05)); }
        box(mt, px, yc + 0.5, z(zb1 + nose1 * 0.45), w1 * 0.5, 0.5, nose1 * 0.5, metalCol(0.7), { taperX: 0.2 });
      }
      // pilaster up to the deck with a glow slit, then a turret above the parapet
      const pw = Math.min(pierW * 0.3, 4.2), y0 = end ? spring : 0.46 * spring + 2, zc = sgn * (zh + 1.3);
      if (!inGap(px, yArcTop + 2)) {
        const c = stoneCol(base * 0.96);
        box(st, px, (y0 + yArcTop) / 2, zc, pw, (yArcTop - y0) / 2, 1.3, c, { maxLen: 9 });
        box(st, px, yArcTop - 1.2, zc + sgn * 0.5, pw + 0.9, 1.2, 1.8, sc(c, 1.04));
        box(st, px, H + parH * 0.5 + 2.2, sgn * (zh + 0.9), pw + 0.5, parH * 0.5 + 2.2 + deckT * 0.3, 1.9, sc(c, 1.02));
        box(mt, px, H + parH + 5.0, sgn * (zh + 0.9), pw + 0.2, 0.7, 1.6, metalCol(0.75), { taperX: 0.55, taperZ: 0.4 });
        const zg = sgn * (zh + 2.62), ya = Math.max(y0 + 6, spring + 3), yb = yArcTop - 4;
        if (sgn > 0) gl.quad([px - 0.35, ya, zg], [px + 0.35, ya, zg], [px + 0.35, yb, zg], [px - 0.35, yb, zg], sc(CYAN, 0.7), sc(CYAN, 0.7), CYAN, CYAN);
        else gl.quad([px + 0.35, ya, zg], [px - 0.35, ya, zg], [px - 0.35, yb, zg], [px + 0.35, yb, zg], sc(CYAN, 0.7), sc(CYAN, 0.7), CYAN, CYAN);
      }
    }
  }
  // loose blocks left on the broken steps
  for (const g of gaps) for (let i = 0; i < 7; i++) {
    const side = rng.sign(), y = lerp(g.yCut + 4, yArcTop, rng.next()), x = side < 0 ? g.x - g.w0 - (y - g.yCut) * g.slopeL - rng.range(1, 6) : g.x + g.w0 + (y - g.yCut) * g.slopeR + rng.range(1, 6);
    const jr = Math.round((y - spring) / ((yArcTop - spring) / nR)), yy = spring + jr * (yArcTop - spring) / nR;
    if (yy > yArcTop - 1 || !inside(solidAt(yy - 1.7, jr - 1), x, 1.5)) continue;
    rbox(st, x, yy + 1.3, rng.range(-zh * 0.7, zh * 0.7), rng.range(1.6, 2.8), 1.3, rng.range(1.4, 2.4), rng.range(-0.1, 0.1), rng.range(0, PI), rng.range(-0.25, 0.25), stoneCol(base * rng.range(0.8, 0.95)));
  }
  // deck-edge energy line on the cornice fascia (dead where the deck is broken, flickered out with ruin)
  const xS = new MB(), xG = new MB();
  for (const sgn of [-1, 1]) for (let x = X0 + 1; x < X1 - BL; x += BL) {
    if (inGap(x - 1, H + 3) || inGap(x + BL + 1, H + 3) || inGap(x + BL / 2, H + 3)) continue;
    if (sx.noise2(x * 0.013 + sgn * 7, 2.2) > 0.75 - ruin * 0.9) continue;
    const z = sgn * (zh + 1.46), ya = yArcTop + deckT * 0.56, yb2 = ya + Math.min(0.55, deckT * 0.12);
    xG.quadH([x + 0.2, ya, z], [x + BL - 0.2, ya, z], [x + BL - 0.2, yb2, z], [x + 0.2, yb2, z], [0, 0, sgn], GCY);
  }
  // rubble spill under each broken span: megablocks and fallen voussoir wedges, half buried
  for (const g of gaps) {
    const nR2 = Math.round(14 + ruin * 22);
    for (let i = 0; i < nR2; i++) {
      const big = i < 5, r = Math.sqrt(rng.next()), a = rng.range(0, TAU), px = g.x + Math.cos(a) * r * open * 0.36, pz = Math.sin(a) * r * (zh + 16), s = (big ? rng.range(3.2, 5) : rng.range(1.4, 3)), heap = (1 - r) * (1 - r) * 9;
      const col = stoneCol(base * rng.range(0.72, 0.93), rng.range(-0.5, 0.5));
      xS.at(trs(px, heap * rng.range(0.3, 1) + s * 0.25, pz, rng.range(-0.55, 0.55), rng.range(0, PI), rng.range(-0.55, 0.55)), () => {
        if (big && i < 3) xS.prism([[s * 1.3, s * 0.9], [s * 1.3, -s * 0.9], [-s * 1.3, -s * 0.6], [-s * 1.3, s * 0.6]], -s * 0.7, s * 0.7, { b: 0.25, col, g0: 0.8 });   // voussoir wedge
        else xS.box(0, 0, 0, s * 1.25, s * 0.62, s * 0.85, { b: big ? 0.25 : 0, col, g0: 0.8 });
      });
    }
  }
  return makeParts({ stone: [st.build(28, stoneTint(sx, 0, H)), xS.build(stoneTint(sx, 0, H))], metal: mt.build(28, metalTint(sx)), 'glow:deco': [gl.build(20), xG.build(null, true)] },
    { openings, deckY: H, top: H + parH + 6, bury, extentX: S / 2 + ext, arches: n, fly: [openings[0].x, Math.min(60, spring * 0.6)] });
}

// ═════════════════════════════════════════════════════════════ ruinWall
// Free-standing megablock wall with tall arched openings to thread. Length along X (centred),
// thickness along Z, flight along Z, y=0 ground; plinth and buttress piers continue to
// y = -max(0.2*height, 15). Height is raised to ≥ 56 and `openings` reduced if needed so every
// opening is ≥ 35 m wide and ≥ 46 m to the crown. `ruin` (0..1) steps the crest down on the block
// grid (never below the arch rings) and can breach the wall between openings.
// info.openings: one 'rect' per arch { x, y, rx, ry, halfWidth, spring, crown }.
export function ruinWall(opts = {}) {
  const { length = 120, height = 60, thickness = 8, ruin = 0.5, seed = 1 } = opts;
  const L = length, H = Math.max(height, 56), T = thickness, zh = T / 2, bury = Math.max(0.2 * H, 15);
  const rng = new RNG(seed * 733 + 5), sx = new Simplex(seed * 59 + 6), st = new Soup(), mt = new Soup(), gl = new Soup();
  const rowH = clamp(H / 18, 2.4, 3.6), nR = Math.round(H / rowH), BL = rowH * 1.7, base = 0.93;
  let nO = Math.max(1, Math.round(opts.openings ?? 2)); while (nO > 1 && L / nO < 52) nO--;
  const ops = [];
  for (let i = 0; i < nO; i++) { const crown = clamp(H * rng.range(0.66, 0.78), 46, H - 8), R = clamp(L / nO * rng.range(0.3, 0.34), 17.5, Math.min(30, crown * 0.55)), rise = Math.min(R, crown * 0.5); ops.push({ x: -L / 2 + (i + 0.5) * L / nO + rng.range(-0.04, 0.04) * L / nO, R, rise, spring: crown - rise, crown }); }
  const breach = ruin > 0.35 ? { x: rng.range(-0.35, 0.35) * L, w: L * rng.range(0.06, 0.12) * (0.6 + ruin) } : null;
  const crest = (x) => {
    let c = H * (1 - ruin * (0.12 + 0.62 * Math.pow(0.5 + 0.5 * sx.noise2(x * 0.018 + 3, 1.1), 1.6)) - ruin * 0.14 * sx.noise2(x * 0.07, 7.7));
    if (breach) c = Math.min(c, H * (0.12 + 0.9 * Math.pow(Math.min(1, Math.abs(x - breach.x) / breach.w), 1.5)));
    for (const o of ops) if (Math.abs(x - o.x) < o.R + 7) c = Math.max(c, o.crown + 7.5 + (ruin < 0.75 ? 0 : -3));
    return c * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / (L / 2), 8)), 0.3);
  };
  const tone = (x, y, j = 0) => stoneCol(base * (0.88 + 0.12 * hash3(Math.floor(x / BL + (j & 1) * 0.5), j, 7, seed)), hash3(Math.floor(x / BL), j, 9, seed) - 0.5);
  const tA = 2.6, tB = 3.7;
  const solidAt = (y, j) => {
    // stepped crest on the block grid
    const off = (j & 1) * 0.5, iv = []; let start = null;
    for (let b = Math.floor(-L / 2 / BL) - 1; b * BL < L / 2 + BL; b++) {
      const xa = (b - off) * BL, ok = crest(xa + BL / 2) + (hash3(b, j, 3, seed) - 0.5) * rowH * 1.2 > y && xa + BL / 2 > -L / 2 && xa + BL / 2 < L / 2;
      if (ok && start === null) start = xa; if (!ok && start !== null) { iv.push(start, xa); start = null; }
    }
    if (start !== null) iv.push(start, L / 2);
    const holes = [];
    for (const o of ops) { if (y < o.spring) holes.push(o.x - o.R, o.x + o.R); else { const rho = tA * 0.5, q = (y - o.spring) / (o.rise + rho); if (q < 1) { const hx = (o.R + rho) * Math.sqrt(1 - q * q); holes.push(o.x - hx, o.x + hx); } } }
    const out = [];
    for (let i = 0; i < iv.length; i += 2) { const s = subtract(iv[i], iv[i + 1], holes); for (const v of s) out.push(v); }
    return out;
  };
  const ys = []; for (let j = 0; j <= nR; j++) ys.push(j * rowH);
  const rows = rowWall(st, ys, -zh, zh, solidAt, (x, y, j) => tone(x, y, j), 7);
  // plinth
  const pl = solidAt(rowH * 0.5, 0);
  for (let i = 0; i < pl.length; i += 2) { const a = pl[i] - 0.8, b = pl[i + 1] + 0.8, c = stoneCol(base * 0.86); blk(st, [[a, -bury, -zh - 1.6], [b, -bury, -zh - 1.6], [b, -bury, zh + 1.6], [a, -bury, zh + 1.6], [a, rowH * 0.9, -zh - 1.2], [b, rowH * 0.9, -zh - 1.2], [b, rowH * 0.9, zh + 1.2], [a, rowH * 0.9, zh + 1.2]], sc(c, 0.85), c, 8); }
  for (const o of ops) {
    voussoirs(st, o.x, o.spring, o.R, o.rise, zh, { tA, tB, pitch: 2.4, proud: 0.45, keyExtra: 1.2, seed: seed + Math.round(o.x), base, skip: (x, y) => y + 2 > crest(x) });
    // jamb quoins
    for (const sgn of [-1, 1]) for (let j = 0; j * rowH < o.spring - 0.1; j++) { const w = j & 1 ? 1.5 : 2.4; box(st, o.x + sgn * (o.R + w / 2 - 0.02), (j + 0.5) * rowH, 0, w / 2, rowH / 2 - 0.06, zh + 0.4, tone(o.x + sgn * 50, 0, j + 3), { foot: 0.9 }); }
  }
  // buttress piers, string course with energy line, bosses, loose crest blocks
  const yS = Math.round(nR * 0.6) * rowH;
  for (let x = -L / 2 + L / (2 * Math.round(L / 30)); x < L / 2; x += L / Math.round(L / 30)) {
    if (ops.some((o) => Math.abs(x - o.x) < o.R + 5)) continue;
    const top = Math.min(crest(x) - 2, H * 0.74); if (top < 8) continue;
    for (const sgn of [-1, 1]) {
      const c = stoneCol(base * 0.9);
      blk(st, [[x - 3.4, -bury, sgn * zh], [x + 3.4, -bury, sgn * zh], [x + 3.4, -bury, sgn * (zh + 5)], [x - 3.4, -bury, sgn * (zh + 5)], [x - 2.4, top, sgn * zh], [x + 2.4, top, sgn * zh], [x + 2.4, top, sgn * (zh + 1.4)], [x - 2.4, top, sgn * (zh + 1.4)]], sc(c, 0.82), c, 8);
      box(st, x, top + 0.6, sgn * (zh + 0.9), 2.9, 0.6, 1.3, sc(c, 1.05));
      if (top > yS + 4) { const zg = sgn * (zh + 1.5 + 3.6 * (1 - (yS + 2) / (top + bury))); /* glow stud */ box(gl, x, yS + 2, zg, 0.35, 1.6, 0.12, CYAN, { foot: 0.7 }); }
    }
  }
  for (const sgn of [-1, 1]) {
    for (let x = -L / 2; x < L / 2; x += BL) {
      if (crest(x + BL / 2) < yS + rowH * 1.6 || crest(x) < yS + rowH || crest(x + BL) < yS + rowH || !inside(rows[Math.round(yS / rowH)] || [], x + BL / 2, BL * 0.5)) continue;
      box(st, x + BL / 2, yS + 0.2, sgn * (zh + 0.35), BL / 2, 0.9, 0.4, sc(tone(x, 0, 21), 1.05), { foot: 0.7 });
      const zg = sgn * (zh + 0.8);
      box(gl, x + BL / 2, yS + 0.25, zg, BL / 2, 0.22, 0.04, CYAN, { foot: 1 });
    }
    for (let i = 0; i < L * H / 260; i++) {
      const j = rng.int(1, nR - 2), y = (j + 0.5) * rowH, x = (Math.floor(rng.range(-L / 2, L / 2) / BL) + (j & 1) * 0.5) * BL + BL / 2;
      if (!inside(rows[j], x, BL * 0.55) || !inside(rows[j + 1] || [], x, BL * 0.5)) continue;
      box(st, x, y, sgn * (zh + 0.1), BL / 2 - 0.1, rowH / 2 - 0.08, rng.range(0.18, 0.4), sc(tone(x, y, j), rng.range(0.96, 1.08)), { foot: 0.9 });
    }
  }
  for (let i = 0; i < 6 + ruin * 14; i++) {
    const x = rng.range(-L / 2 + 4, L / 2 - 4), j = Math.floor((crest(x) - 0.3 * rowH) / rowH); if (j < 1 || !inside(rows[j - 1] || [], x, 1.5)) continue;
    rbox(st, x, j * rowH + rowH * 0.42, rng.range(-zh * 0.5, zh * 0.5), BL * rng.range(0.3, 0.5), rowH * 0.42, zh * rng.range(0.4, 0.8), rng.range(-0.08, 0.08), rng.range(-0.5, 0.5), rng.range(-0.2, 0.2), stoneCol(base * rng.range(0.78, 0.94)));
  }
  return makeParts({ stone: st.build(28, stoneTint(sx, 0, H)), metal: mt.build(28, metalTint(sx)), 'glow:deco': gl.build(20) },
    { openings: ops.map((o) => ({ shape: 'rect', x: o.x, y: (o.spring + 0.55 * o.rise) / 2, rx: 0.83 * o.R, ry: (o.spring + 0.55 * o.rise) / 2, halfWidth: o.R, spring: o.spring, crown: o.crown })), bury, top: H, fly: [ops[0].x, 22] });
}

// ═════════════════════════════════════════════════════════════ colossusRing
// Giant standing ring to fly THROUGH. The ring lies in the local XY plane, centred on the ORIGIN
// (y=0 is the ring centre, not the ground), flight along Z. `radius` = centre-line radius,
// `tube` = half the radial thickness → clear inner radius = radius - tube (info.clearRadius).
// Stepped megablock cradle: solid base under the ring plus two buttress wings hugging its flanks
// up to y = -0.38*radius (claws + finials to ≈ +0.02*radius); it is ±1.64*radius wide at the base,
// ±1.3*radius at the wing tops, and reaches down to y = -1.9*radius. Set the ground anywhere
// between y = -1.15*radius and y = -1.6*radius. `ruin` removes a run of voussoirs on the upper
// flank (never the ones in the cradle) and leaves ragged stubs; the liner glow dies near breaks.
export function colossusRing(opts = {}) {
  const { radius = 60, tube = 9, ruin = 0.2, seed = 1 } = opts;
  const R = radius, t = tube, dz = tube * 0.82;
  const rng = new RNG(seed * 1223 + 3), sx = new Simplex(seed * 67 + 2), st = new Soup(), mt = new Soup(), gl = new Soup();
  // cross-section (rho radial from the centre line, z axial); groove on the inner face holds the energy channel
  const prof = [[-t, -dz * 0.55], [-t * 0.72, -dz], [t * 0.55, -dz], [t, -dz * 0.6], [t, dz * 0.6], [t * 0.55, dz], [-t * 0.72, dz], [-t, dz * 0.55], [-t, dz * 0.24], [-t * 0.78, dz * 0.24], [-t * 0.78, -dz * 0.24], [-t, -dz * 0.24]];
  const tri = triangulate(prof);
  const N = Math.max(16, Math.round(TAU * R / (t * 1.35) / 2) * 2), da = TAU / N, base = 0.93;
  // missing run near the upper flank + maybe a second bite
  const miss = new Set(), nMiss = Math.round(ruin * N * 0.42), start = Math.round(N * rng.range(0.08, 0.3));
  for (let i = 0; i < nMiss; i++) miss.add((start + i) % N);
  if (ruin > 0.55) { const s2 = Math.round(N * rng.range(0.34, 0.44)); for (let i = 0; i < Math.round(ruin * 2.5); i++) miss.add((s2 + i) % N); }
  // never remove the segments sitting in the cradle
  for (let i = 0; i < N; i++) { const a = (i + 0.5) * da; if (Math.sin(a) < -0.45) miss.delete(i); }
  const live = [];
  for (let i = 0; i < N; i++) {
    if (miss.has(i)) continue;
    const a0 = i * da, a1 = a0 + da, big = (i & 1) === 0, k = big ? 1 : 0.92;
    const col = stoneCol(base * (0.86 + 0.14 * hash3(i, 1, 0, seed)), hash3(i, 2, 0, seed) - 0.5);
    const cols = prof.map((p, q) => (q >= 8 ? sc(col, 0.5) : p[0] < 0 ? sc(col, 0.8) : col));
    const prevGone = miss.has((i + N - 1) % N), nextGone = miss.has((i + 1) % N);
    if (prevGone || nextGone) {
      // ragged stub: inner and outer halves of the section break at different lengths
      for (const half of [0, 1]) {
        const hp = half ? [[0, -dz], [t * 0.55, -dz], [t, -dz * 0.6], [t, dz * 0.6], [t * 0.55, dz], [0, dz]] : [[-t, -dz * 0.55], [-t * 0.72, -dz], [0, -dz], [0, dz], [-t * 0.72, dz], [-t, dz * 0.55]];
        const f = rng.range(0.25, 0.95), b0 = prevGone ? a1 - (a1 - a0) * f : a0, b1 = nextGone ? a0 + (a1 - a0) * f : a1, c2 = sc(col, half ? 1 : 0.85);
        const steps = 2; let prev = ringPts(hp, R, b0, k);
        for (let s = 1; s <= steps; s++) { const cur = ringPts(hp, R, lerp(b0, b1, s / steps), k); loftAuto(st, prev, cur, c2, c2, s === 1, s === steps); prev = cur; }
      }
      continue;
    }
    live.push(i);
    const steps = 3; let prev = ringPts(prof, R, a0, k);
    for (let s = 1; s <= steps; s++) { const cur = ringPts(prof, R, lerp(a0, a1, s / steps), k); loftAuto(st, prev, cur, cols, cols, s === 1, s === steps, tri); prev = cur; }
    const am = (a0 + a1) / 2, c = Math.cos(am), s = Math.sin(am), P = (r, tn, z) => [c * r - s * tn, s * r + c * tn, z];
    // outer lug on every other big block → crenellated silhouette
    if (big && (i % 4 === 0)) {
      const w = R * da * 0.3, r0 = R + t * 0.9, r1 = R + t * 1.42, col2 = sc(col, 1.04);
      blk(st, [P(r0, -w, -dz * 0.5), P(r0, w, -dz * 0.5), P(r0, w, dz * 0.5), P(r0, -w, dz * 0.5), P(r1, -w * 0.7, -dz * 0.36), P(r1, w * 0.7, -dz * 0.36), P(r1, w * 0.7, dz * 0.36), P(r1, -w * 0.7, dz * 0.36)], sc(col2, 0.8), col2);
    }
    // inlaid metal arc + glyph dash on both faces
    for (const sgn of [-1, 1]) {
      if (big) {
        const pr = [[t * 0.12, 0], [t * 0.34, 0], [t * 0.34, 0.22], [t * 0.12, 0.22]].map((p) => [p[0], sgn * (dz * k + p[1] - 0.02)]);
        const b0 = a0 + da * 0.08, b1 = a1 - da * 0.08, m = metalCol(0.8, 0.2);
        loftAuto(mt, ringPts(pr, R, b0, 1, 0, 0, 1), ringPts(pr, R, (b0 + b1) / 2, 1, 0, 0, 1), m, m, true, false); loftAuto(mt, ringPts(pr, R, (b0 + b1) / 2, 1, 0, 0, 1), ringPts(pr, R, b1, 1, 0, 0, 1), m, m, false, true);
      } else {
        const z = sgn * (dz * k + 0.06), r0 = R - t * 0.42, r1 = R - t * 0.2, w = R * da * 0.22;
        const q = [P(r0, -w, z), P(r0, w, z), P(r1, w * 0.6, z), P(r1, -w * 0.6, z)];
        if (sgn > 0) gl.quad(q[0], q[1], q[2], q[3], sc(CYAN, 0.85)); else gl.quad(q[3], q[2], q[1], q[0], sc(CYAN, 0.85));
      }
    }
  }
  // energy channel in the inner groove (dark where the ring is broken nearby)
  for (const i of live) {
    const near = miss.has((i + N - 2) % N) || miss.has((i + 2) % N);
    if (near && ruin > 0) continue;
    const k = (i & 1) === 0 ? 1 : 0.92, r = R - t * 0.78 * k - 0.08, w = dz * 0.2 * k, a0 = i * da, a1 = a0 + da;
    for (let s = 0; s < 3; s++) { const b0 = lerp(a0, a1, s / 3), b1 = lerp(a0, a1, (s + 1) / 3); gl.quad([Math.cos(b0) * r, Math.sin(b0) * r, -w], [Math.cos(b0) * r, Math.sin(b0) * r, w], [Math.cos(b1) * r, Math.sin(b1) * r, w], [Math.cos(b1) * r, Math.sin(b1) * r, -w], CYAN); }
  }
  // metal collars clamping every fourth joint
  const cp = prof.slice(0, 8).map((p) => [p[0] * 1.07, p[1] * 1.09]);
  for (let i = 0; i < N; i += 4) {
    if (miss.has(i) || miss.has((i + N - 1) % N)) continue;
    const a = i * da, w = 0.9 / R, m = metalCol(0.74, 0.3);
    loftAuto(mt, ringPts(cp, R, a - w, 1), ringPts(cp, R, a + w, 1), m, m, true, true);
  }
  // pedestal: stepped megablock cradle — solid base under the ring, two buttress wings hugging
  // its flanks up to y = -0.38 R, belts with energy lines, metal claws (extends to y = -1.9 R)
  const yb = -1.9 * R, yTopW = -0.38 * R, Ro = R + t * 0.98, u = R / 60, pS = new MB(), pM = new MB(), pG = new MB();
  const nC = Math.max(8, Math.round((yTopW - yb) / clamp(R * 0.105, 4.5, 7.5))), chh = (yTopW - yb) / nC;
  const tierOf = (f) => (f < 0.24 ? 0 : f < 0.46 ? 1 : f < 0.7 ? 2 : 3);
  for (let j = 0; j < nC; j++) {
    const ya = yb + j * chh, y1 = ya + chh, f = (j + 0.5) / nC, tr = tierOf(f), belt = j === nC - 1 || tierOf((j + 1.5) / nC) !== tr;
    const wo = R * [1.64, 1.52, 1.4, 1.3][tr] + (belt ? 0.6 * u : 0), zc = dz * [2.3, 1.9, 1.5, 1.18][tr] + (belt ? 0.6 * u : 0);
    const col = stoneCol(base * (0.84 + 0.1 * hash3(j, 21, 0, seed)) * (belt ? 1.06 : 1), hash3(j, 22, 0, seed) - 0.5), o = { b: 0.45 * u, col, sub: 10 * u, g0: 0.9 };
    if (y1 <= -Ro + 0.01) pS.box(0, (ya + y1) / 2, 0, wo, chh / 2, zc, o);
    else {
      if (ya < -Ro) pS.box(0, (ya - Ro) / 2, 0, wo, (-Ro - ya) / 2, zc, o);
      const yy = Math.max(ya, -Ro), xin = Math.sqrt(Math.max(0, Ro * Ro - y1 * y1)) - 0.7 * u;
      for (const sg of [-1, 1]) pS.box(sg * (xin + wo) / 2, (yy + y1) / 2, 0, (wo - xin) / 2, (y1 - yy) / 2, zc, o);
    }
    if (belt) for (const sz of [-1, 1]) for (const sg of [-1, 1]) {
      const z = sz * (zc + 0.08 * u), xin = y1 > -Ro ? Math.sqrt(Math.max(0, Ro * Ro - y1 * y1)) + 2 * u : 0.1 * R, y = ya + chh * 0.32;
      if (wo - 3 * u > xin) pG.quadH([sg * xin, y, z], [sg * (wo - 3 * u), y, z], [sg * (wo - 3 * u), y + 0.36 * u, z], [sg * xin, y + 0.36 * u, z], [0, 0, sz], cmul(GCY, 0.85));
    }
  }
  for (const sg of [-1, 1]) {
    const xin = Math.sqrt(Ro * Ro - yTopW * yTopW), xo2 = 1.3 * R;
    // cap stones, metal claw gripping the ring, finial emitter
    pS.box(sg * (xin + xo2) / 2 + sg * 0.01 * R, yTopW + 0.025 * R, 0, (xo2 - xin) / 2 * 0.8, 0.025 * R, dz * 1.0, { b: 0.35 * u, col: stoneCol(base * 0.97), g0: 0.95 });
    pM.box(sg * (xin + 0.01 * R), yTopW + 0.04 * R, 0, 0.07 * R, 0.085 * R, dz * 1.3, { b: 0.4 * u, cv: 0.5 * u, col: 0.55, g0: 0.8 });
    pM.prism(crect(0.035 * R, 0.035 * R, 0.01 * R, sg * (xin + xo2) / 2, 0), yTopW + 0.05 * R, yTopW + 0.3 * R, { taper: 0.3, col: 0.6, cap0: false });
    pG.revolve([[0, yTopW + 0.32 * R], [0.02 * R, yTopW + 0.35 * R], [0, yTopW + 0.4 * R]], 4, { cx: sg * (xin + xo2) / 2, col: GCY });
    for (const sz of [-1, 1]) pG.quadH([sg * (xin + 0.01 * R) - 0.035 * R, yTopW + 0.0 * R, sz * (dz * 1.3 + 0.06)], [sg * (xin + 0.01 * R) + 0.035 * R, yTopW + 0.0 * R, sz * (dz * 1.3 + 0.06)], [sg * (xin + 0.01 * R) + 0.02 * R, yTopW + 0.09 * R, sz * (dz * 1.3 + 0.06)], [sg * (xin + 0.01 * R) - 0.02 * R, yTopW + 0.09 * R, sz * (dz * 1.3 + 0.06)], [0, 0, sz], GCY);
  }
  return makeParts({ stone: [st.build(30, stoneTint(sx, yb + 0.4 * R, R)), pS.build(stoneTint(sx, yb + 0.45 * R, 1.6 * R))], metal: [mt.build(30, metalTint(sx)), pM.build(mbMetal(sx, { rust: 0.1 }))], 'glow:deco': [gl.build(20), pG.build(null, true)] },
    { openings: [{ shape: 'ellipse', x: 0, y: 0, rx: R - t, ry: R - t }], clearRadius: R - t, footY: yb, groundRange: [-1.6 * R, -1.15 * R], groundY: -1.25 * R, fly: [0, 0] });
}

// ═════════════════════════════════════════════════════════════ relayGate
// Gameplay gate: sleek tech ring in the local XY plane, centre at the origin, flight along Z.
// `radius` = centre-line radius of the frame, tube ≈ 0.07*radius thick → clear radius ≈ 0.96*radius.
// Frame arcs with gaps, `fins` emitter pylons (default 4, on the diagonals) reaching out to
// ~1.38*radius, inward-facing glow strip, chevrons on the fins. metal = frame, glow = emitters.
export function relayGate(opts = {}) {
  const { radius = 26, seed = 1 } = opts;
  const R = radius, tb = R * 0.07, h = tb * 0.5, w = tb * 0.78, nF = clamp(Math.round(opts.fins ?? 4), 3, 4);
  const sx = new Simplex(seed * 71 + 1), mt = new Soup(), gl = new Soup();
  const prof = [[-h, -w * 0.5], [-h * 0.35, -w], [h * 0.45, -w], [h, -w * 0.3], [h, w * 0.3], [h * 0.45, w], [-h * 0.35, w], [-h, w * 0.5]];
  const gap = 0.105, a00 = nF === 4 ? PI / 4 : PI / 2;
  const mc = (v) => metalCol(v, -0.3);
  for (let f = 0; f < nF; f++) {
    const af = a00 + f * TAU / nF, a0 = af + gap, a1 = af + TAU / nF - gap, steps = Math.round((a1 - a0) / 0.05);
    // frame arc, tapering to sleek tips at the gaps
    let prev = null;
    for (let s = 0; s <= steps; s++) {
      const u = s / steps, a = lerp(a0, a1, u), e = Math.min(u, 1 - u) * (a1 - a0), k = 0.42 + 0.58 * smoothstep(0, 0.09, e);
      const cur = ringPts(prof, R, a, k), v = 0.82 + 0.1 * (Math.floor(u * 6) & 1);
      const cols = prof.map((p) => (p[0] < 0 ? mc(v * 0.75) : mc(v)));
      if (prev) loftAuto(mt, prev, cur, cols, cols, s === 1, s === steps);
      prev = cur;
    }
    // inward glow strip (hugging the inner face) and outer spine
    for (let s = 0; s < steps; s++) {
      const b0 = lerp(a0, a1, s / steps), b1 = lerp(a0, a1, (s + 1) / steps), r = R - h - 0.06, ww = w * 0.36;
      if (Math.min(s, steps - 1 - s) < 1) continue;
      gl.quad([Math.cos(b0) * r, Math.sin(b0) * r, -ww], [Math.cos(b0) * r, Math.sin(b0) * r, ww], [Math.cos(b1) * r, Math.sin(b1) * r, ww], [Math.cos(b1) * r, Math.sin(b1) * r, -ww], CYAN);
    }
    const sp = [[0, -w * 0.13], [0, w * 0.13], [1, w * 0.05], [1, -w * 0.05]];
    let pv = null;
    for (let s = 0; s <= 12; s++) {
      const u = s / 12, a = lerp(a0 + 0.12, a1 - 0.12, u), hgt = tb * (0.35 + 0.75 * Math.sin(u * PI) ** 0.6), c = Math.cos(a), sn = Math.sin(a);
      const cur = sp.map((p) => [c * (R + h * 0.9 + p[0] * hgt), sn * (R + h * 0.9 + p[0] * hgt), p[1]]);
      if (pv) loftAuto(mt, pv, cur, mc(0.7), mc(0.7), s === 1, s === 12);
      pv = cur;
    }
    // clamp blocks along the arc
    for (const u of [0.25, 0.5, 0.75]) { const a = lerp(a0, a1, u), c = Math.cos(a), sn = Math.sin(a), P = (r, tn, z) => [c * r - sn * tn, sn * r + c * tn, z], q = tb * 0.42; blk(mt, [P(R - h * 1.12, -q, -w * 1.12), P(R - h * 1.12, q, -w * 1.12), P(R - h * 1.12, q, w * 1.12), P(R - h * 1.12, -q, w * 1.12), P(R + h * 1.12, -q, -w * 1.12), P(R + h * 1.12, q, -w * 1.12), P(R + h * 1.12, q, w * 1.12), P(R + h * 1.12, -q, w * 1.12)], mc(0.62), mc(0.72)); }
    // ── emitter pylon in the gap at angle af
    const c = Math.cos(af), sn = Math.sin(af), P = (r, tn, z) => [c * r - sn * tn, sn * r + c * tn, z];
    const hw = R * 0.085, hr = R * 0.06, hzz = w * 1.5;
    // housing (chamfered block bridging the arc ends)
    const hp = [[-hr, -hzz * 0.6], [-hr * 0.5, -hzz], [hr * 0.6, -hzz], [hr, -hzz * 0.5], [hr, hzz * 0.5], [hr * 0.6, hzz], [-hr * 0.5, hzz], [-hr, hzz * 0.6]];
    const ring = (tn, k) => hp.map((p) => P(R + p[0] * k, tn, p[1] * k));
    loftAuto(mt, ring(-hw, 0.8), ring(-hw * 0.6, 1), mc(0.66), mc(0.8), true, false); loftAuto(mt, ring(-hw * 0.6, 1), ring(hw * 0.6, 1), mc(0.8), mc(0.8)); loftAuto(mt, ring(hw * 0.6, 1), ring(hw, 0.8), mc(0.8), mc(0.66), false, true);
    // outer fin: swept blade in the ring plane, diamond section
    const fin = [[R + hr * 0.6, -hw * 1.15], [R + R * 0.14, -hw * 0.85], [R + R * 0.38, -hw * 0.12], [R + R * 0.38, hw * 0.12], [R + R * 0.14, hw * 0.85], [R + hr * 0.6, hw * 1.15]];
    const fz = tb * 0.34;
    const mid = fin.map((p) => P(p[0], p[1] * 0.8, 0));
    for (const sgn of [-1, 1]) {
      const edge = fin.map((p) => P(p[0], p[1], 0)), fc = fin.map((p) => P(lerp(p[0], R + R * 0.2, 0.12), p[1] * 0.72, sgn * fz));
      loftAuto(mt, edge, fc, mc(0.62), mc(0.84));
      for (let i = 1; i < fc.length - 1; i++) { if (sgn > 0) mt.tri(fc[0], fc[i], fc[i + 1], mc(0.84)); else mt.tri(fc[0], fc[i + 1], fc[i], mc(0.84)); }
      // chevrons pointing at the centre
      for (let q = 0; q < 3; q++) {
        const r0 = R + R * (0.115 + 0.075 * q), ww = hw * (0.62 - 0.17 * q), z = sgn * (fz + 0.05), th2 = R * 0.022, dip = R * 0.035;
        const col = sc(CYAN, 1 - 0.12 * q);
        const A = [P(r0 - dip, 0, z), P(r0 - dip + th2, 0, z), P(r0 + th2, ww, z), P(r0, ww, z)], B = [P(r0 - dip, 0, z), P(r0, -ww, z), P(r0 + th2, -ww, z), P(r0 - dip + th2, 0, z)];
        if (sgn > 0) { gl.quad(A[0], A[1], A[2], A[3], col); gl.quad(B[0], B[1], B[2], B[3], col); } else { gl.quad(A[3], A[2], A[1], A[0], col); gl.quad(B[3], B[2], B[1], B[0], col); }
      }
    }
    void mid;
    // emitter crystal aimed at the centre + side lamps
    const er = R * 0.03, r0 = R - hr * 0.9, r1 = R - hr - R * 0.075;
    const eb = []; for (let q = 0; q < 6; q++) { const an = q * PI / 3; eb.push(P(r0, Math.cos(an) * er, Math.sin(an) * er)); }
    const tip = P(r1, 0, 0);
    for (let q = 0; q < 6; q++) gl.tri(eb[q], tip, eb[(q + 1) % 6], sc(CYAN, 0.8), sc(CYAN, 1.25), sc(CYAN, 0.8));
    for (const sgn of [-1, 1]) { const z = sgn * (hzz + 0.04), q = [P(R - hr * 0.3, -hw * 0.45, z), P(R - hr * 0.3, hw * 0.45, z), P(R + hr * 0.3, hw * 0.45, z), P(R + hr * 0.3, -hw * 0.45, z)]; if (sgn > 0) gl.quad(q[0], q[1], q[2], q[3], CYAN); else gl.quad(q[3], q[2], q[1], q[0], CYAN); }
  }
  return makeParts({ metal: mt.build(38, metalTint(sx)), 'glow:deco': gl.build(20) }, { openings: [{ shape: 'ellipse', x: 0, y: 0, rx: R - h * 1.15, ry: R - h * 1.15 }], clearRadius: R - h * 1.15, outerRadius: R * 1.38, groundY: -1.6 * R, fly: [0, 0] });
}

// ═════════════════════════════════════════════════════════════ pylon
// Slender Vael relay mast. Axis = Y through the origin, y=0 ground; plinth and buttress feet
// continue to y = -max(0.2*height, 15). Three-bladed metal shaft round a glowing core, ring
// collars, halo + antenna crown (glow tip at height + 2.4). Three megalith flying buttresses
// stand at radius ≈ 0.2*height (footprint ≈ 0.23*height) and meet the mast at 0.35–0.46*height.
export function pylon(opts = {}) {
  const { height = 140, seed = 1 } = opts;
  const H = height, bury = Math.max(0.2 * H, 15);
  const rng = new RNG(seed * 451 + 3), sx = new Simplex(seed * 73 + 3), st = new Soup(), mt = new Soup(), gl = new Soup(), mbS = new MB(), mbM = new MB(), mbG = new MB();
  const rot = rng.range(0, TAU), base = 0.92;
  const poly = (n, r, y, a0 = rot) => { const o = []; for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n; o.push([Math.cos(a) * r, y, Math.sin(a) * r]); } return o; };
  // stepped hexagonal plinth
  const tiers = [[0.085, -bury, 0.02], [0.066, 0.02, 0.045], [0.05, 0.045, 0.07]];
  for (const [r, a, b] of tiers) { const c = stoneCol(base * rng.range(0.86, 0.96)); loftAuto(st, poly(6, r * H * 1.06, a < 0 ? a : a * H), poly(6, r * H, b * H), sc(c, 0.8), c, false, true); }
  // three blade legs converging into the mast, with a glowing core between them
  const rAt = (y) => H * 0.03 * (1 - 0.62 * y / H) + 0.6;
  const y0 = 0.05 * H, y1 = 0.9 * H, segs = 9;
  for (let k = 0; k < 3; k++) {
    const a = rot + k * TAU / 3 + PI / 6, c = Math.cos(a), s = Math.sin(a);
    for (let q = 0; q < segs; q++) {
      const ya = lerp(y0, y1, q / segs), yb = lerp(y0, y1, (q + 1) / segs), col = metalCol(0.7 + 0.14 * ((q + k) & 1), -0.2);
      const ring = (y) => { const r = rAt(y), w = r * 0.5, t = 0.35 + r * 0.12; return [[c * (r - t) - s * w, y, s * (r - t) + c * w], [c * (r + t * 1.6) - s * w * 0.25, y, s * (r + t * 1.6) + c * w * 0.25], [c * (r + t * 1.6) + s * w * 0.25, y, s * (r + t * 1.6) - c * w * 0.25], [c * (r - t) + s * w, y, s * (r - t) - c * w]]; };
      loftAuto(mt, ring(ya), ring(yb), sc(col, 0.85), col, q === 0, q === segs - 1);
    }
    // buttress fin at the foot
    const rf = H * 0.075, col = metalCol(0.62, 0.2), r0 = rAt(y0) + 0.5;
    blk(mt, [[c * r0 - s * 0.5, y0, s * r0 + c * 0.5], [c * rf - s * 0.5, y0, s * rf + c * 0.5], [c * rf + s * 0.5, y0, s * rf - c * 0.5], [c * r0 + s * 0.5, y0, s * r0 - c * 0.5], [c * r0 - s * 0.35, 0.26 * H, s * r0 + c * 0.35], [c * (r0 + 0.8) - s * 0.35, 0.26 * H, s * (r0 + 0.8) + c * 0.35], [c * (r0 + 0.8) + s * 0.35, 0.26 * H, s * (r0 + 0.8) - c * 0.35], [c * r0 + s * 0.35, 0.26 * H, s * r0 - c * 0.35]], sc(col, 0.8), col);
    // flying buttress fin (megalith slab leaning on the mast) + tie rod up to the next collar
    const ra = H * 0.2, rm = rAt(0.4 * H) + 0.2, tf = Math.max(1.8, H * 0.016), fc = stoneCol(base * (0.88 + 0.06 * k), 0.2);
    const fin = [[ra + 0.02 * H, -bury], [ra + 0.02 * H, 0.02 * H], [rm + 0.012 * H, 0.46 * H], [rm, 0.46 * H], [rm, 0.35 * H], [ra - 0.03 * H, 0.05 * H], [ra - 0.03 * H, -bury]];
    mbS.at(M4().makeRotationY(-a).multiply(rotX(PI / 2)), () => mbS.prism(fin.map(([r, y]) => [r, -y]), -tf / 2, tf / 2, { b: 0.3, col: fc, g0: 1, top: 0.94, bot: 0.94, sub: 9 }));
    mbS.at(M4().makeRotationY(-a), () => { mbS.box(ra - 0.005 * H, -bury / 2 + 0.012 * H, 0, 0.04 * H, bury / 2 + 0.012 * H, tf * 1.6, { b1: 0.4, cv: 0.4, col: cmul(fc, 0.95), cap0: false }); mbS.box(rm + 0.004 * H, 0.47 * H, 0, 0.014 * H, 0.012 * H, tf * 0.8, { b: 0.25, col: cmul(fc, 1.05) }); mbM.box(rm + 0.02 * H, 0.405 * H, 0, 0.012 * H, 0.05 * H, tf * 0.62, { b: 0.2, col: 0.55 }); });
    mbM.cyl([c * (ra * 0.55), 0.24 * H, s * (ra * 0.55)], [c * (rAt(0.66 * H) + 0.3), 0.66 * H, s * (rAt(0.66 * H) + 0.3)], Math.max(0.3, H * 0.0028), 6, { col: 0.5 });
    { const P = (r, y, t) => [c * r - s * t, y, s * r + c * t], zg = tf / 2 + 0.06; for (const sd of [-1, 1]) mbG.quadH(P(lerp(ra, rm, 0.25), lerp(0.03 * H, 0.4 * H, 0.25), sd * zg), P(lerp(ra, rm, 0.25) + 0.5, lerp(0.03 * H, 0.4 * H, 0.25), sd * zg), P(lerp(ra, rm, 0.8) + 0.5, lerp(0.03 * H, 0.4 * H, 0.8), sd * zg), P(lerp(ra, rm, 0.8), lerp(0.03 * H, 0.4 * H, 0.8), sd * zg), [-s * sd, 0, c * sd], cmul(GCY, 0.8)); }
  }
  loftAuto(gl, poly(6, 0.75, y0 + 1), poly(6, 0.5, y1), sc(CYAN, 0.75), CYAN, false, false);
  // collars
  for (let q = 1; q <= 6; q++) {
    const y = lerp(y0, y1, q / 6.4), r = rAt(y) + 1.1, c = metalCol(0.8, -0.1);
    loftAuto(mt, poly(6, r, y - 0.7), poly(6, r, y + 0.7), sc(c, 0.8), c, true, true);
    loftAuto(gl, poly(6, r + 0.05, y - 1.05), poly(6, r + 0.05, y - 0.78), CYAN, CYAN);
  }
  // crown: halo ring on arms, antenna spike with prongs, glow tip
  const yc = 0.9 * H, rh = H * 0.055, sec = [[-0.5, -0.45], [0.5, -0.45], [0.5, 0.45], [-0.5, 0.45]];
  let prev = null;
  for (let i = 0; i <= 18; i++) { const a = rot + i * TAU / 18, cur = sec.map((p) => [Math.cos(a) * (rh + p[0]), yc + p[1], Math.sin(a) * (rh + p[0])]); if (prev) loftAuto(mt, prev, cur, metalCol(0.8), metalCol(0.8)); prev = cur; }
  for (let i = 0; i < 18; i++) { const a0 = rot + i * TAU / 18, a1 = a0 + TAU / 18, r = rh - 0.56; gl.quad([Math.cos(a0) * r, yc - 0.3, Math.sin(a0) * r], [Math.cos(a1) * r, yc - 0.3, Math.sin(a1) * r], [Math.cos(a1) * r, yc + 0.3, Math.sin(a1) * r], [Math.cos(a0) * r, yc + 0.3, Math.sin(a0) * r], CYAN); }
  for (let k = 0; k < 3; k++) { const a = rot + k * TAU / 3 + PI / 6; beam(mt, [Math.cos(a) * 1.2, yc - 3.5, Math.sin(a) * 1.2], [Math.cos(a) * rh, yc, Math.sin(a) * rh], 0.6, 0.6, metalCol(0.7)); }
  loftAuto(mt, poly(6, 1.5, yc - 1), poly(6, 0.28, H), metalCol(0.72), metalCol(0.9), true, true);
  for (let q = 0; q < 3; q++) { const y = lerp(yc + 2, H - 3, q / 2.6), l = rh * (0.75 - 0.2 * q), a = rot + q * 1.05; beam(mt, [-Math.cos(a) * l, y, -Math.sin(a) * l], [Math.cos(a) * l, y, Math.sin(a) * l], 0.4, 0.4, metalCol(0.75)); for (const sg of [-1, 1]) box(gl, sg * Math.cos(a) * l, y, sg * Math.sin(a) * l, 0.36, 0.36, 0.36, CYAN, { foot: 1 }); }
  const tp = poly(4, 0.9, H + 0.6), up = [0, H + 2.4, 0], dn = [0, H - 1.2, 0];
  for (let i = 0; i < 4; i++) { gl.tri(tp[i], up, tp[(i + 1) % 4], CYAN, sc(CYAN, 1.3), CYAN); gl.tri(tp[(i + 1) % 4], dn, tp[i], CYAN); }
  return makeParts({ stone: [st.build(28, stoneTint(sx, 0, H)), mbS.build(stoneTint(sx, 0, H))], metal: [mt.build(30, metalTint(sx)), mbM.build(mbMetal(sx, { rust: 0.08 }))], 'glow:deco': [gl.build(20), mbG.build(null, true)] }, { openings: [], bury, footprint: H * 0.23, top: H + 2.4, fly: [H * 0.3, H * 0.45] });
}

// ═════════════════════════════════════════════════════════════ chainSpan
// Colossal chain hung across the canyon. Anchors at (±span/2, 0, 0); the chain follows
// y = -sag * (1 - (2x/span)^2), flight along Z (under or over it). `link` = length of one link in
// metres (bar ≈ 0.17*link thick, link 0.62*link wide; alternate links turned 90°). `danglers`
// (default 2) broken lengths hang 3–7 links below the chain with a counterweight.
// Megalith anchor heads start at |x| = span/2 + 0.5*link (bearing plate + shackle) and continue to
// info.extentX ≈ span/2 + max(18, 0.14*span) + ~8: bury them in the canyon walls. They are
// ±clamp(0.055*span, 9, 20)*1.13 tall around y=0 with corbel steps below.
export function chainSpan(opts = {}) {
  const { span = 240, sag = 40, link = 6, seed = 1, danglers = 2 } = opts;
  const S = span, Lk = link, bar = Lk * 0.17, wid = Lk * 0.62;
  const rng = new RNG(seed * 677 + 1), sx = new Simplex(seed * 79 + 5), st = new Soup(), mt = new Soup();
  // one link: stadium centre line swept with a hexagonal bar
  const path = [], rc = (wid - bar) / 2, ls = (Lk - wid) / 2;
  const ns = S / Lk > 55 ? 4 : 6;                           // long chains: coarser link bends keep the budget
  for (let i = 0; i <= ns; i++) { const a = -PI / 2 + PI * i / ns; path.push([ls + Math.cos(a) * rc, Math.sin(a) * rc]); }
  for (let i = 0; i <= ns; i++) { const a = PI / 2 + PI * i / ns; path.push([-ls + Math.cos(a) * rc, Math.sin(a) * rc]); }
  const addLink = (o, T, Nn, B, tint, scale = 1) => {
    // o centre, T tangent (long axis), Nn width axis, B = T x Nn
    const np = path.length; let first = null, prev = null;
    for (let i = 0; i <= np; i++) {
      const p = path[i % np], pn = path[(i + 1) % np], pp = path[(i + np - 1) % np];
      let tx = pn[0] - pp[0], ty = pn[1] - pp[1]; const tl = Math.hypot(tx, ty); tx /= tl; ty /= tl;
      const ring = [];
      for (let q = 0; q < 6; q++) {
        const an = q * PI / 3, u = Math.cos(an) * bar * 0.5 * scale, v = Math.sin(an) * bar * 0.5 * scale;
        const lx = p[0] * scale + (-ty) * u, ly = p[1] * scale + tx * u;
        ring.push([o[0] + T[0] * lx + Nn[0] * ly + B[0] * v, o[1] + T[1] * lx + Nn[1] * ly + B[1] * v, o[2] + T[2] * lx + Nn[2] * ly + B[2] * v]);
      }
      if (i === 0) first = ring;
      const cur = i === np ? first : ring;
      if (prev) for (let q = 0; q < 6; q++) { const q2 = (q + 1) % 6; mt.quad(prev[q], prev[q2], cur[q2], cur[q], tint); }
      prev = cur;
    }
  };
  // sample the hanging curve, then walk it at the link pitch
  const yAt = (x) => -sag * (1 - (2 * x / S) ** 2);
  const pitch = Lk - 2 * bar * 1.02, pts = [];
  let x = -S / 2 + Lk * 0.2, px = x, py = yAt(x);
  pts.push([px, py]);
  while (x < S / 2) { x += 0.05; const y = yAt(x); if (Math.hypot(x - px, y - py) >= pitch) { px = x; py = y; pts.push([px, py]); } }
  const tintOf = (i) => { const v = 0.62 + 0.26 * hash3(i, 5, 0, seed), w = hash3(i, 6, 0, seed); return metalCol(v, w * 0.8); };
  const dangleAt = new Set(); for (let i = 0; i < danglers; i++) dangleAt.add(rng.int(Math.round(pts.length * 0.2), Math.round(pts.length * 0.8)));
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const tl = Math.hypot(tx, ty); tx /= tl; ty /= tl;
    const T = [tx, ty, 0], N1 = [-ty, tx, 0], N2 = [0, 0, 1], roll = (hash3(i, 7, 0, seed) - 0.5) * 0.24, cr = Math.cos(roll), sr = Math.sin(roll);
    const A = i & 1 ? N2 : N1, Bx = i & 1 ? [ty, -tx, 0] : N2;
    const Nn = [A[0] * cr + Bx[0] * sr, A[1] * cr + Bx[1] * sr, A[2] * cr + Bx[2] * sr], B = [Bx[0] * cr - A[0] * sr, Bx[1] * cr - A[1] * sr, Bx[2] * cr - A[2] * sr];
    addLink([pts[i][0], pts[i][1], 0], T, Nn, B, tintOf(i));
    if (dangleAt.has(i)) {
      const nL = rng.int(3, 7); let y = pts[i][1] - pitch * 0.9;
      for (let q = 0; q < nL; q++, y -= pitch * 0.93) { const sw = (q & 1) ? 0 : PI / 2 + rng.range(-0.2, 0.2); addLink([pts[i][0], y, 0], [0, -1, 0], [Math.cos(sw), 0, Math.sin(sw)], [-Math.sin(sw), 0, Math.cos(sw)], tintOf(i * 31 + q), 0.86); }
      rbox(mt, pts[i][0], y - Lk * 0.1, 0, Lk * 0.3, Lk * 0.42, Lk * 0.3, rng.range(-0.1, 0.1), rng.range(0, PI), rng.range(-0.1, 0.1), metalCol(0.55, 0.6));
    }
  }
  // ── anchors: megalith heads corbelled out of the canyon wall, bearing plate + shackle
  const base = 0.92, A = clamp(0.055 * S, 9, 20), aw = Math.max(18, 0.14 * S), ms = new MB(), mm = new MB(), mg = new MB(), au = A / 12;
  for (const sgn of [-1, 1]) {
    const mir = M4().makeScale(sgn, 1, 1); ms.push(mir); mm.push(mir); mg.push(mir);
    const xT = S / 2 + Lk * 0.5, xM = xT + 0.42 * A, xE = xM + aw, tone = (q, k = 1) => stoneCol(base * k * (0.86 + 0.1 * hash3(q, sgn + 2, 40, seed)), hash3(q, sgn + 2, 41, seed) - 0.5);
    ms.at(rotZ(-PI / 2), () => {   // prisms run along +X (local y → world x, local x → world -y)
      ms.prism(crect(A * 0.62, A * 0.56, A * 0.16), xT, xM + 0.5 * A, { b0: 0.5 * au, col: tone(0, 1.03), g0: 1 });
      ms.prism(crect(A * 1.13, A * 0.98, A * 0.14), xM, xM + 0.3 * A, { b: 0.45 * au, col: tone(1, 1.05), g0: 1 });
      ms.prism(crect(A, A * 0.85, A * 0.1), xM + 0.3 * A, xE, { col: tone(2), sub: 8, g0: 1, cap0: false });
    });
    for (let k = 0; k < 3; k++) { const x0 = xM + 0.3 * A + (k + 1) * 0.3 * A, hz = A * 0.85 * (1 - 0.13 * (k + 1)); if (x0 > xE - 3) break; ms.box((x0 + xE) / 2, -A - (k + 0.5) * 0.42 * A, 0, (xE - x0) / 2, 0.21 * A, hz, { b: 0.35 * au, col: tone(3 + k, 0.96), g0: 0.8 }); }
    for (let k = 0; k < 2; k++) { const x0 = xM + 0.3 * A + (k + 1) * 0.36 * A, hz = A * 0.85 * (1 - 0.18 * (k + 1)); if (x0 > xE - 3) break; ms.box((x0 + xE) / 2, A + (k + 0.5) * 0.3 * A, 0, (xE - x0) / 2, 0.15 * A, hz, { b: 0.3 * au, col: tone(6 + k, 1.04) }); }
    // bearing plate with bosses, glyph ring, flank inlays
    mm.at(rotZ(-PI / 2), () => { mm.prism(crect(A * 0.47, A * 0.42, A * 0.13), xT - 0.3 * au, xT + 0.05, { b0: 0.1 * au, col: 0.5, g0: 1 }); });
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) mm.cyl([xT - 0.6 * au, a * A * 0.33, b * A * 0.29], [xT, a * A * 0.33, b * A * 0.29], A * 0.07, 6, { col: 0.68 });
    for (let q = 0; q < 8; q++) { const a = (q + 0.5) * PI / 4, r0 = A * 0.74, r1 = A * 0.92, w = 0.06 * A, c = Math.cos(a), sn = Math.sin(a), x = xM - 0.06; if (Math.abs(sn) * r1 > A * 0.9) continue; mg.quadH([x, c * r0 - sn * w, sn * r0 * 0.86 + c * w], [x, c * r0 + sn * w, sn * r0 * 0.86 - c * w], [x, c * r1 + sn * w, sn * r1 * 0.86 - c * w], [x, c * r1 - sn * w, sn * r1 * 0.86 + c * w], [-1, 0, 0], cmul(GCY, 0.85)); }
    for (const sz of [-1, 1]) { const z = sz * (A * 0.85 + 0.02), xa = xM + 0.6 * A, xb = Math.min(xE - 2, S / 2 + aw * 0.9); mm.box((xa + xb) / 2, 0, sz * A * 0.85, (xb - xa) / 2, 0.09 * A, 0.22 * au, { col: 0.5 }); mg.quadH([xa + 0.3, -0.03 * A, z + sz * 0.26 * au], [xb - 0.3, -0.03 * A, z + sz * 0.26 * au], [xb - 0.3, 0.03 * A, z + sz * 0.26 * au], [xa + 0.3, 0.03 * A, z + sz * 0.26 * au], [0, 0, sz], cmul(GCY, 0.8)); }
    ms.pop(); mm.pop(); mg.pop();
    // shackle: an oversized link gripping the end of the chain, sunk in the head
    addLink([sgn * (S / 2 + Lk * 0.35), 0, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], metalCol(0.6, 0.5), 1.6);
  }
  const ah = A * 2.3;
  return makeParts({ stone: [st.build(28, stoneTint(sx, -ah, ah * 2)), ms.build(stoneTint(sx, -ah * 1.2, ah * 2.4))], metal: [mt.build(62, metalTint(sx)), mm.build(mbMetal(sx, { rust: 0.2 }))], 'glow:deco': mg.build(null, true) },
    { openings: [], sag, lowest: -sag - wid, links: pts.length, extentX: S / 2 + Lk * 0.5 + 0.42 * A + aw, anchorHalf: [A * 1.13, A * 0.98], band: { yMin: -sag - wid * 0.6, yMax: wid * 0.6 }, groundY: -sag - 90, fly: [0, -sag - 28] });
}

// ═════════════════════════════════════════════════════════════ MB toolkit
// Direct mesh builder for machined / bevelled work: explicit normals (flat faces, crease-aware
// smooth lofts), chamfered prisms, sweeps along paths, ring sectors. Transforms can be stacked
// (mirrors flip the winding automatically). Same tint callback signature as Soup.build.
const HEXC = new THREE.Color();
const hexCol = (hex, k = 1.7) => { HEXC.set(hex ?? 0x18e0ff); return [HEXC.r * k + 0.06, HEXC.g * k + 0.06, HEXC.b * k + 0.06]; };
const cmul = (c, k) => (typeof c === 'number' ? c * k : [c[0] * k, c[1] * k, c[2] * k]);
const same3 = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-6;
const shoelace = (p) => { let a = 0; for (let i = 0, n = p.length; i < n; i++) { const q = p[(i + 1) % n]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
function insetPoly(p, b) {
  const n = p.length, s = shoelace(p) > 0 ? 1 : -1, out = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], c = p[i], d = p[(i + 1) % n];
    let e0x = c[0] - a[0], e0y = c[1] - a[1], e1x = d[0] - c[0], e1y = d[1] - c[1];
    const l0 = Math.hypot(e0x, e0y) || 1, l1 = Math.hypot(e1x, e1y) || 1; e0x /= l0; e0y /= l0; e1x /= l1; e1y /= l1;
    const n0x = -e0y * s, n0y = e0x * s, n1x = -e1y * s, n1y = e1x * s, k = b / Math.max(0.35, 1 + n0x * n1x + n0y * n1y);
    out.push([c[0] + (n0x + n1x) * k, c[1] + (n0y + n1y) * k]);
  }
  return out;
}
function densify(p, maxLen) {
  const out = [];
  for (let i = 0, n = p.length; i < n; i++) { const a = p[i], b = p[(i + 1) % n], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / maxLen)); for (let q = 0; q < k; q++) out.push([a[0] + (b[0] - a[0]) * q / k, a[1] + (b[1] - a[1]) * q / k]); }
  return out;
}
// regular n-gon [[x,z]…] (flat side or corner toward +x depending on phase)
const ngon = (n, r, phase = 0, rz = r) => { const o = []; for (let i = 0; i < n; i++) { const a = phase + i * TAU / n; o.push([Math.cos(a) * r, -Math.sin(a) * rz]); } return o; };
// rectangle with chamfered corners
const crect = (hx, hz, c = 0, cx = 0, cz = 0) => (c > 0
  ? [[cx + hx, cz + hz - c], [cx + hx, cz - hz + c], [cx + hx - c, cz - hz], [cx - hx + c, cz - hz], [cx - hx, cz - hz + c], [cx - hx, cz + hz - c], [cx - hx + c, cz + hz], [cx + hx - c, cz + hz]]
  : [[cx + hx, cz + hz], [cx + hx, cz - hz], [cx - hx, cz - hz], [cx - hx, cz + hz]]);

class MB {
  constructor() { this.p = []; this.n = []; this.c = []; this.ix = []; this.nv = 0; this.e = null; this.flip = false; this.st = []; }
  get tris() { return this.ix.length / 3; }
  push(m) { this.st.push(this.e, this.flip); const M = this.e ? new THREE.Matrix4().fromArray(this.e).multiply(m) : m; this.e = Array.from(M.elements); this.flip = M.determinant() < 0; return this; }
  pop() { this.flip = this.st.pop(); this.e = this.st.pop(); return this; }
  at(m, fn) { this.push(m); fn(this); this.pop(); return this; }
  tp(p) { const e = this.e; if (!e) return p; const x = p[0], y = p[1], z = p[2]; return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]; }
  _v(p, nx, ny, nz, c) { this.p.push(p[0], p[1], p[2]); this.n.push(nx, ny, nz); if (typeof c === 'number') this.c.push(c, c, c); else this.c.push(c[0], c[1], c[2]); return this.nv++; }
  // a,b,c,d counter-clockwise seen from outside. Colours: grey number or [r,g,b].
  quad(a, b, c, d, ca = 1, cb = ca, cc = cb, cd = ca) {
    if (this.e) { a = this.tp(a); b = this.tp(b); c = this.tp(c); d = this.tp(d); }
    if (this.flip) { let t = b; b = d; d = t; t = cb; cb = cd; cd = t; }
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
    if (l < 1e-10) return; nx /= l; ny /= l; nz /= l;
    const i = this._v(a, nx, ny, nz, ca); this._v(b, nx, ny, nz, cb); this._v(c, nx, ny, nz, cc); this._v(d, nx, ny, nz, cd);
    if (!same3(a, b) && !same3(b, c)) this.ix.push(i, i + 1, i + 2);
    if (!same3(c, d) && !same3(d, a)) this.ix.push(i, i + 2, i + 3);
  }
  // quad with an outward hint h (local space): winding fixed automatically
  quadH(a, b, c, d, h, ca = 1, cb = ca, cc = cb, cd = ca) {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    if ((uy * vz - uz * vy) * h[0] + (uz * vx - ux * vz) * h[1] + (ux * vy - uy * vx) * h[2] >= 0) this.quad(a, b, c, d, ca, cb, cc, cd); else this.quad(a, d, c, b, ca, cd, cc, cb);
  }
  tri(a, b, c, ca = 1, cb = ca, cc = ca) {
    if (this.e) { a = this.tp(a); b = this.tp(b); c = this.tp(c); }
    if (this.flip) { let t = b; b = c; c = t; t = cb; cb = cc; cc = t; }
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
    if (l < 1e-10) return; nx /= l; ny /= l; nz /= l;
    const i = this._v(a, nx, ny, nz, ca); this._v(b, nx, ny, nz, cb); this._v(c, nx, ny, nz, cc); this.ix.push(i, i + 1, i + 2);
  }
  // planar polygon (convex → fan, concave → earcut); optional outward hint
  poly(pts, col = 1, hint = null) {
    const n = pts.length; if (n < 3) return;
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    if (hint && nx * hint[0] + ny * hint[1] + nz * hint[2] < 0) { pts = pts.slice().reverse(); nx = -nx; ny = -ny; nz = -nz; }
    let convex = true;
    for (let i = 0; i < n && convex; i++) { const a = pts[i], b = pts[(i + 1) % n], c = pts[(i + 2) % n]; const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - b[0], vy = c[1] - b[1], vz = c[2] - b[2]; if ((uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz < -1e-7) convex = false; }
    if (convex) { for (let i = 1; i < n - 1; i++) this.tri(pts[0], pts[i], pts[i + 1], col); return; }
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    const flat = pts.map((p) => (ax >= ay && ax >= az ? new THREE.Vector2(p[1], p[2]) : ay >= az ? new THREE.Vector2(p[2], p[0]) : new THREE.Vector2(p[0], p[1])));
    for (const t of THREE.ShapeUtils.triangulateShape(flat, [])) {
      const a = pts[t[0]], b = pts[t[1]], c = pts[t[2]];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      if ((uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz >= 0) this.tri(a, b, c, col); else this.tri(a, c, b, col);
    }
  }
  // Quad grid over P[v][u]. Outward = dU x dV. Normals are smoothed across neighbours whose
  // faces differ by less than `crease` degrees (per direction: smoothU / smoothV).
  // o.col: grey | [r,g,b] | (j, i) => colour at vertex (row j, column i).
  grid(P, o = {}) {
    const nv = P.length, nu = P[0].length, cu = o.closeU ? nu : nu - 1, cv = o.closeV ? nv : nv - 1;
    if (cu < 1 || cv < 1) return;
    const sU = o.smoothU !== false, sV = o.smoothV !== false, cosC = Math.cos((o.crease ?? 38) * PI / 180);
    const inv = !!o.inv !== this.flip, T = this.e ? P.map((r) => r.map((p) => this.tp(p))) : P;
    const FN = new Float32Array(cu * cv * 3), FU = new Float32Array(cu * cv * 3);
    for (let j = 0; j < cv; j++) for (let i = 0; i < cu; i++) {
      const a = T[j][i], b = T[j][(i + 1) % nu], c = T[(j + 1) % nv][(i + 1) % nu], d = T[(j + 1) % nv][i];
      const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (inv) { nx = -nx; ny = -ny; nz = -nz; }
      const l = Math.hypot(nx, ny, nz), q = (j * cu + i) * 3;
      FN[q] = nx; FN[q + 1] = ny; FN[q + 2] = nz; if (l > 1e-12) { FU[q] = nx / l; FU[q + 1] = ny / l; FU[q + 2] = nz / l; }
    }
    const colF = typeof o.col === 'function' ? o.col : null, col0 = colF ? 1 : (o.col ?? 1);
    const CO = [[0, 0], [0, 1], [1, 1], [1, 0]];
    for (let j = 0; j < cv; j++) for (let i = 0; i < cu; i++) {
      const q = (j * cu + i) * 3, fx = FU[q], fy = FU[q + 1], fz = FU[q + 2];
      if (fx === 0 && fy === 0 && fz === 0) continue;
      const base = this.nv, pts = [];
      for (let k = 0; k < 4; k++) {
        const dj = CO[k][0], di = CO[k][1], jj = j + dj, ii = i + di;
        let nx = FN[q], ny = FN[q + 1], nz = FN[q + 2], okU = false, okV = false;
        let iu = di ? i + 1 : i - 1, jv = dj ? j + 1 : j - 1;
        if (o.closeU) iu = (iu + cu) % cu; if (o.closeV) jv = (jv + cv) % cv;
        if (sU && iu >= 0 && iu < cu) { const r = (j * cu + iu) * 3; if (FU[r] * fx + FU[r + 1] * fy + FU[r + 2] * fz > cosC) { nx += FN[r]; ny += FN[r + 1]; nz += FN[r + 2]; okU = true; } }
        if (sV && jv >= 0 && jv < cv) { const r = (jv * cu + i) * 3; if (FU[r] * fx + FU[r + 1] * fy + FU[r + 2] * fz > cosC) { nx += FN[r]; ny += FN[r + 1]; nz += FN[r + 2]; okV = true; } }
        if (okU && okV) { const r = (jv * cu + iu) * 3; if (FU[r] * fx + FU[r + 1] * fy + FU[r + 2] * fz > cosC) { nx += FN[r]; ny += FN[r + 1]; nz += FN[r + 2]; } }
        const l = Math.hypot(nx, ny, nz) || 1, p = T[jj % nv][ii % nu]; pts.push(p);
        this._v(p, nx / l, ny / l, nz / l, colF ? colF(jj % nv, ii % nu) : col0);
      }
      // corner order a(0,0) b(0,1) c(1,1) d(1,0)
      const A = base, B = base + 1, C = base + 2, D = base + 3;
      if (!inv) { if (!same3(pts[0], pts[1]) && !same3(pts[1], pts[2])) this.ix.push(A, B, C); if (!same3(pts[2], pts[3]) && !same3(pts[3], pts[0])) this.ix.push(A, C, D); }
      else { if (!same3(pts[0], pts[1]) && !same3(pts[1], pts[2])) this.ix.push(A, C, B); if (!same3(pts[2], pts[3]) && !same3(pts[3], pts[0])) this.ix.push(A, D, C); }
    }
  }
  // Vertical prism from a plan polygon [[x,z]…] between y0 and y1. o: b / b0 / b1 (edge bevels),
  // taper (number | [sx,sz]: top scale about o.ctr or the centroid), col, g0/g1 (side gradient
  // bottom/top), top / bot (cap tint multipliers), cap0 / cap1, smooth (round), sub (max edge).
  prism(poly, y0, y1, o = {}) {
    let pts = shoelace(poly) > 0 ? poly.slice().reverse() : poly;
    if (o.sub) pts = densify(pts, o.sub);
    const b0 = Math.min(o.b0 ?? o.b ?? 0, (y1 - y0) * 0.45), b1 = Math.min(o.b1 ?? o.b ?? 0, (y1 - y0) * 0.45), tp = o.taper ?? 1, tx = typeof tp === 'number' ? tp : tp[0], tz = typeof tp === 'number' ? tp : tp[1];
    let cx = 0, cz = 0; if (o.ctr) { cx = o.ctr[0]; cz = o.ctr[1]; } else { for (const p of pts) { cx += p[0] / pts.length; cz += p[1] / pts.length; } }
    const col = o.col ?? 0.85, g0 = o.g0 ?? 0.88, g1 = o.g1 ?? 1, sh = o.shear || null;
    const ringAt = (y, inset) => { const t = (y - y0) / (y1 - y0), sx = 1 + (tx - 1) * t, sz = 1 + (tz - 1) * t; let q = pts.map((p) => [cx + (p[0] - cx) * sx + (sh ? sh[0] * t : 0), cz + (p[1] - cz) * sz + (sh ? sh[1] * t : 0)]); if (inset > 0) q = insetPoly(q, inset); return q.map((p) => [p[0], y, p[1]]); };
    const rows = [], ts = [];
    if (b0 > 0) { rows.push(ringAt(y0, b0)); ts.push(0); }
    const ya = y0 + b0, yb = y1 - b1, nseg = o.sub ? Math.max(1, Math.ceil((yb - ya) / o.sub)) : 1;
    for (let s = 0; s <= nseg; s++) { const y = lerp(ya, yb, s / nseg); rows.push(ringAt(y, 0)); ts.push((y - y0) / (y1 - y0)); }
    if (b1 > 0) { rows.push(ringAt(y1, b1)); ts.push(1); }
    this.grid(rows, { closeU: true, smoothU: !!o.smooth, smoothV: true, crease: o.crease ?? 30, col: (j) => cmul(col, lerp(g0, g1, ts[j])) });
    if (o.cap1 !== false) this.poly(rows[rows.length - 1], cmul(col, o.top ?? 1.05), [0, 1, 0]);
    if (o.cap0 !== false) this.poly(rows[0], cmul(col, o.bot ?? 0.6), [0, -1, 0]);
  }
  // axis-aligned box (o.cv chamfers the vertical edges, o.b the horizontal ones)
  box(cx, cy, cz, hx, hy, hz, o = {}) { this.prism(crect(hx, hz, o.cv ?? 0, cx, cz), cy - hy, cy + hy, o); }
  // local frame with +Y running a→b; fn builds between y=0 and y=len
  along(a, b, fn, up = null) {
    let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const len = Math.hypot(dx, dy, dz) || 1e-6; dx /= len; dy /= len; dz /= len;
    let u = up || (Math.abs(dy) < 0.95 ? [0, 1, 0] : [1, 0, 0]);
    let sx = dy * u[2] - dz * u[1], sy = dz * u[0] - dx * u[2], sz = dx * u[1] - dy * u[0]; let sl = Math.hypot(sx, sy, sz);
    if (sl < 1e-5) { u = [0, 0, 1]; sx = dy * u[2] - dz * u[1]; sy = dz * u[0] - dx * u[2]; sz = dx * u[1] - dy * u[0]; sl = Math.hypot(sx, sy, sz) || 1; }
    sx /= sl; sy /= sl; sz /= sl;
    const zx = sy * dz - sz * dy, zy = sz * dx - sx * dz, zz = sx * dy - sy * dx;
    this.push(new THREE.Matrix4().set(sx, dx, zx, a[0], sy, dy, zy, a[1], sz, dz, zz, a[2], 0, 0, 0, 1)); fn(len, this); this.pop();
  }
  // box beam a→b: width w across (dir x up), height h along up
  beam(a, b, w, h, o = {}) { this.along(a, b, (len) => this.prism(crect(w / 2, h / 2, o.cv ?? 0), 0, len, { g0: 1, top: 1, bot: 1, ...o }), o.up); }
  // round / faceted strut a→b
  cyl(a, b, r, sides = 8, o = {}) { this.along(a, b, (len) => this.prism(ngon(sides, r, o.phase ?? 0), 0, len, { smooth: sides > 6, g0: 1, top: 1, bot: 1, ...o }), o.up); }
  // lathe about Y: prof [[r,y]…] bottom → top. Faceted unless o.smooth.
  revolve(prof, sides, o = {}) {
    const cx = o.cx ?? 0, cz = o.cz ?? 0, ph = o.phase ?? 0, ez = o.ez ?? 1, rows = prof.map(([r, y]) => { const row = []; for (let i = 0; i < sides; i++) { const a = ph + i * TAU / sides; row.push([cx + Math.cos(a) * r, y, cz - Math.sin(a) * r * ez]); } return row; });
    const col = o.col ?? 0.85, cf = typeof col === 'function' ? col : null;
    this.grid(rows, { closeU: true, smoothU: o.smooth ?? sides > 10, smoothV: true, crease: o.crease ?? 30, col: cf || col });
    if (o.cap1 !== false && prof[prof.length - 1][0] > 1e-4) this.poly(rows[rows.length - 1], cf ? cf(rows.length - 1, 0) : cmul(col, 1.04), [0, 1, 0]);
    if (o.cap0 !== false && prof[0][0] > 1e-4) this.poly(rows[0], cf ? cf(0, 0) : cmul(col, 0.6), [0, -1, 0]);
  }
  // Sweep a closed profile [[u,v]…] along a path. Frame: N = o.side (fixed vector or fn(k)) made
  // perpendicular to the tangent T (else parallel transport), B = T x N; point = P + N*u + B*v.
  // o.scale(t,k) → s | [su,sv]; o.twist(t,k) radians; o.closed; o.caps; o.col grey | (k,i) => col.
  sweep(path, prof, o = {}) {
    const n = path.length, closed = !!o.closed, pf = shoelace(prof) < 0 ? prof.slice().reverse() : prof, rows = [];
    let N = null, T0 = null, T1 = null;
    for (let k = 0; k < n; k++) {
      const a = path[closed ? (k + n - 1) % n : Math.max(0, k - 1)], b = path[closed ? (k + 1) % n : Math.min(n - 1, k + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      let s = o.side ? (typeof o.side === 'function' ? o.side(k) : o.side) : N || (Math.abs(ty) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
      let sx = s[0], sy = s[1], sz = s[2]; const d = sx * tx + sy * ty + sz * tz; sx -= d * tx; sy -= d * ty; sz -= d * tz; const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
      N = [sx, sy, sz]; if (k === 0) T0 = [-tx, -ty, -tz]; T1 = [tx, ty, tz];
      const bx = ty * sz - tz * sy, by = tz * sx - tx * sz, bz = tx * sy - ty * sx;
      let su = 1, sv = 1; if (o.scale) { const q = o.scale(n > 1 ? k / (n - 1) : 0, k); if (typeof q === 'number') su = sv = q; else { su = q[0]; sv = q[1]; } }
      const tw = o.twist ? o.twist(n > 1 ? k / (n - 1) : 0, k) : 0, ct = Math.cos(tw), stw = Math.sin(tw), p = path[k];
      rows.push(pf.map(([u, v]) => { const uu = (u * ct - v * stw) * su, vv = (u * stw + v * ct) * sv; return [p[0] + sx * uu + bx * vv, p[1] + sy * uu + by * vv, p[2] + sz * uu + bz * vv]; }));
    }
    this.grid(rows, { closeU: true, closeV: closed, smoothU: o.smoothU !== false, smoothV: true, crease: o.crease, col: o.col ?? 0.8 });
    if (!closed && o.caps !== false) { const cc = typeof o.col === 'function' ? (k) => o.col(k, 0) : () => o.col ?? 0.8; this.poly(rows[0], cmul(cc(0), 0.85), T0); this.poly(rows[n - 1], cmul(cc(n - 1), 0.85), T1); }
  }
  tube(path, r, sides = 8, o = {}) { const pf = []; for (let i = 0; i < sides; i++) { const a = (o.phase ?? 0) + i * TAU / sides; pf.push([Math.cos(a) * r, Math.sin(a) * r]); } this.sweep(path, pf, { crease: 50, ...o }); }
  // Profile [[r,z]…] swept around the Z axis (ring in the XY plane) from angle a0 to a1.
  // o.cx/cy centre, o.map(r,z,t,k) → [r,z] per step, o.col grey | (k,i) => col, o.caps.
  ring(prof, a0, a1, steps, o = {}) {
    const full = Math.abs(a1 - a0) >= TAU - 1e-6, cx = o.cx ?? 0, cy = o.cy ?? 0;
    let pf = prof.map(([r, z]) => [r, -z]); if (shoelace(pf) < 0) pf.reverse();
    const rows = [], n = full ? steps : steps + 1;
    for (let k = 0; k < n; k++) { const t = k / steps, a = lerp(a0, a1, t), c = Math.cos(a), s = Math.sin(a); rows.push(pf.map(([r, v]) => { let rr = r, zz = -v; if (o.map) { const m = o.map(r, -v, t, k); rr = m[0]; zz = m[1]; } return [cx + rr * c, cy + rr * s, zz]; })); }
    this.grid(rows, { closeU: true, closeV: full, smoothU: o.smoothU !== false, smoothV: true, crease: o.crease ?? 30, col: o.col ?? 0.8 });
    if (!full && o.caps !== false) { const cc = typeof o.col === 'function' ? (k) => o.col(k, 0) : () => o.col ?? 0.8; this.poly(rows[0], cmul(cc(0), 0.8), [Math.sin(a0), -Math.cos(a0), 0]); this.poly(rows[n - 1], cmul(cc(n - 1), 0.8), [-Math.sin(a1), Math.cos(a1), 0]); }
  }
  // Voussoir / machined block: radii R0..R1, angles a0..a1, z0..z1 (ring in XY about o.cx,o.cy).
  // o.b chamfer (o.bz0 / o.bz1 override per z side), o.eb end chamfer, o.steps, o.col, o.cIn (inner-radius tint).
  sector(R0, R1, a0, a1, z0, z1, o = {}) {
    const cx = o.cx ?? 0, cy = o.cy ?? 0, b0 = o.bz0 ?? o.b ?? 0, b1 = o.bz1 ?? o.b ?? 0, eb = o.eb ?? Math.min(b0, b1), Rm = (R0 + R1) / 2;
    const raw = [[R0, z0 + b0], [R0 + b0, z0], [R1 - b0, z0], [R1, z0 + b0], [R1, z1 - b1], [R1 - b1, z1], [R0 + b1, z1], [R0, z1 - b1]], pr = [];
    for (const p of raw) if (!pr.length || Math.abs(p[0] - pr[pr.length - 1][0]) + Math.abs(p[1] - pr[pr.length - 1][1]) > 1e-6) pr.push(p);
    let pf = pr.map(([r, z]) => [r, -z]); if (shoelace(pf) < 0) pf.reverse();
    const steps = o.steps ?? Math.max(1, Math.ceil((a1 - a0) * R1 / (o.seg ?? 7))), angs = [], insets = [];
    const de = eb > 0 ? Math.min(eb / Rm, (a1 - a0) * 0.3) : 0;
    if (eb > 0) { angs.push(a0); insets.push(eb); }
    for (let s = 0; s <= steps; s++) { angs.push(lerp(a0 + de, a1 - de, s / steps)); insets.push(0); }
    if (eb > 0) { angs.push(a1); insets.push(eb); }
    const col = o.col ?? 0.85, cIn = o.cIn ?? 0.86;
    const rows = angs.map((a, k) => { const c = Math.cos(a), s = Math.sin(a), q = insets[k] > 0 ? insetPoly(pf, insets[k]) : pf; return q.map(([r, v]) => [cx + r * c, cy + r * s, -v]); });
    const tints = pf.map(([r]) => cmul(col, lerp(cIn, 1, clamp((r - R0) / (R1 - R0), 0, 1))));
    this.grid(rows, { closeU: true, smoothU: false, smoothV: true, crease: 24, col: (j, i) => tints[i] });
    this.poly(rows[0], cmul(col, 0.8), [Math.sin(a0), -Math.cos(a0), 0]); this.poly(rows[rows.length - 1], cmul(col, 0.8), [-Math.sin(a1), Math.cos(a1), 0]);
  }
  // irregular block from 8 corners (0-3 bottom ring, 4-7 above them); winding fixed automatically
  hexa(p, col = 0.85, colTop = col) {
    let mx = 0, my = 0, mz = 0; for (let i = 0; i < 8; i++) { mx += p[i][0] / 8; my += p[i][1] / 8; mz += p[i][2] / 8; }
    for (const q of FACES) { const a = p[q[0]], b = p[q[1]], c = p[q[2]], d = p[q[3]], cl = (i) => (i < 4 ? col : colTop); this.quadH(a, b, c, d, [(a[0] + b[0] + c[0] + d[0]) / 4 - mx, (a[1] + b[1] + c[1] + d[1]) / 4 - my, (a[2] + b[2] + c[2] + d[2]) / 4 - mz], cl(q[0]), cl(q[1]), cl(q[2]), cl(q[3])); }
  }
  build(tint = null, hdr = false) {
    if (!this.ix.length) return null;
    const P = new Float32Array(this.p), N = new Float32Array(this.n), C = new Float32Array(this.c);
    if (tint) { const c = [0, 0, 0]; for (let i = 0; i < P.length; i += 3) { c[0] = C[i]; c[1] = C[i + 1]; c[2] = C[i + 2]; tint(P[i], P[i + 1], P[i + 2], N[i], N[i + 1], N[i + 2], c); C[i] = c[0]; C[i + 1] = c[1]; C[i + 2] = c[2]; } }
    if (!hdr) for (let i = 0; i < C.length; i++) C[i] = C[i] < 0.1 ? 0.1 : C[i] > 1.3 ? 1.3 : C[i];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.ix), 1));
    return g;
  }
}
const M4 = () => new THREE.Matrix4();
const rotZ = (a) => M4().makeRotationZ(a), rotY = (a) => M4().makeRotationY(a), rotX = (a) => M4().makeRotationX(a);
const trs = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => M4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
const GCY = [0.35, 1.5, 1.9], GWH = [1.7, 1.75, 1.6], GAM = [2.0, 1.1, 0.25], GRD = [2.0, 0.28, 0.2];
// tints for the MB pieces (stone: streaks, grime, pale tops; metal: scuffs, rust drift, dark undersides)
function mbMetal(sx, o = {}) {
  const rust = o.rust ?? 0.14, y0 = o.y0 ?? -1e9, H = o.H ?? 1;
  return (x, y, z, nx, ny, nz, c) => {
    const n = sx.noise3(x * 0.05, y * 0.05, z * 0.05), r = smoothstep(0.15, 0.7, sx.noise3(x * 0.11 + 7, y * 0.028, z * 0.11));
    let k = 0.84 + 0.16 * n; if (ny < -0.4) k *= 0.66; else if (ny > 0.6) k *= 1.07;
    k *= 1 - 0.2 * r * (1 - Math.abs(ny));
    if (y0 > -1e8) k *= 0.72 + 0.28 * smoothstep(y0 - 1, y0 + 0.12 * H, y);
    c[0] *= k * (1 + rust * r); c[1] *= k * (1 - 0.04 * r * rust * 7); c[2] *= k * (1 - rust * 1.15 * r);
  };
}
const outParts = (st, mt, gl, tints, info, extra = {}) => makeParts({ stone: st ? st.build(tints.stone) : null, metal: mt ? mt.build(tints.metal) : null, 'glow:deco': gl ? gl.build(null, true) : null, ...extra }, info);

// ═════════════════════════════════════════════════════════════ relayBeacon
// FINISH set-piece: grand Vael relay ring. Ring in the local XY plane, centre at the ORIGIN,
// flight along Z. `radius` = CLEAR inner radius (metal liner face). Layers outward: grooved
// metal liner with two glow channels → voussoir stone ring (to 1.27 R) → dentil crown → halo
// arcs at 1.57 R. Six emitter pylons at 30° + k·60° (the 270° one is the root blade on the
// pedestal); spikes reach 1.9 R (top emitter at y ≈ +2.15 R). Stepped pedestal cradles the
// ring from y = -1.05 R down to y = -(2 R + max(16, 0.5 R)) and is up to ±1.7 R wide: put
// the ground anywhere below y ≈ -1.35 R.
export function relayBeacon(opts = {}) {
  const { radius = 34, seed = 1 } = opts;
  const R = radius, sx = new Simplex(seed * 97 + 3), st = new MB(), mt = new MB(), gl = new MB();
  const lin = R * 0.075, t = R * 0.27, zd = R * 0.15, Ro = R + t, band = R * 0.07, base = 0.92, u = R / 34;
  const pol = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z];
  // ── liner: machined hoop, two grooves on the inner face carry the energy channels
  const zl = zd * 0.86, gd = lin * 0.42, gw = zl * 0.16, gz = zl * 0.46, e = lin * 0.3;
  const lp = [[R, -zl + e], [R, -gz - gw], [R + gd, -gz - gw], [R + gd, -gz + gw], [R, -gz + gw], [R, gz - gw], [R + gd, gz - gw], [R + gd, gz + gw], [R, gz + gw], [R, zl - e], [R + e, zl], [R + lin, zl], [R + lin, -zl], [R + e, -zl]];
  mt.ring(lp, 0, TAU, 96, { col: (k) => 0.6 + 0.12 * ((k >> 2) & 1), crease: 30 });
  for (let k = 0; k < 96; k++) {
    const a0 = k * TAU / 96, a1 = a0 + TAU / 96, am = (a0 + a1) / 2, r = R + gd - 0.05 * u, h = [-Math.cos(am), -Math.sin(am), 0];
    for (const s of [-1, 1]) gl.quadH(pol(r, a0, s * gz - gw * 0.8), pol(r, a0, s * gz + gw * 0.8), pol(r, a1, s * gz + gw * 0.8), pol(r, a1, s * gz - gw * 0.8), h, GCY);
  }
  // ── stone ring: 24 voussoirs centred on multiples of 15°, alternately proud; inlays on both faces
  const N = 24, da = TAU / N;
  for (let i = 0; i < N; i++) {
    const a0 = (i - 0.5) * da + 0.006, a1 = (i + 0.5) * da - 0.006, am = i * da, big = (i & 1) === 0;
    const col = stoneCol(base * (0.86 + 0.14 * hash3(i, 1, 0, seed)), hash3(i, 2, 0, seed) - 0.5);
    const zz = zd * (big ? 1 : 0.88), r1 = Ro - (big ? 0 : R * 0.025);
    st.sector(R + lin * 0.55, r1, a0, a1, -zz, zz, { b: 0.42 * u, col, steps: 2, cIn: 0.78 });
    for (const s of [-1, 1]) {
      if (big) {
        // inlaid metal arc with a recessed glow line
        const z0 = s > 0 ? zz - 0.05 : -zz - 0.22 * u, z1 = s > 0 ? zz + 0.22 * u : -zz + 0.05, ra = R + t * 0.52, rb = R + t * 0.7;
        mt.sector(ra, rb, a0 + da * 0.1, a1 - da * 0.1, z0, z1, { col: 0.55, steps: 2 });
        const zg = s * (zz + 0.26 * u), r0 = R + t * 0.585, r2 = R + t * 0.635;
        gl.quadH(pol(r0, a0 + da * 0.16, zg), pol(r2, a0 + da * 0.16, zg), pol(r2, a1 - da * 0.16, zg), pol(r0, a1 - da * 0.16, zg), [0, 0, s], cmul(GCY, 0.8));
      } else {
        // glyph: radial bar + two ticks
        const zg = s * (zz + 0.08 * u), c = Math.cos(am), sn = Math.sin(am), P = (r, tn) => [c * r - sn * tn, sn * r + c * tn, zg];
        const bar = (r0, r2, t0, t1, k = 1) => gl.quadH(P(r0, t0), P(r2, t0), P(r2, t1), P(r0, t1), [0, 0, s], cmul(GCY, k));
        const w = 0.012 * R, hsh = hash3(i, 5, 0, seed);
        bar(R + t * 0.34, R + t * 0.8, -w, w);
        bar(R + t * (0.42 + 0.2 * hsh), R + t * (0.42 + 0.2 * hsh) + 2 * w, w, w + 0.05 * R, 0.8);
        bar(R + t * (0.7 - 0.2 * hsh), R + t * (0.7 - 0.2 * hsh) + 2 * w, -w - 0.035 * R, -w, 0.8);
      }
    }
  }
  // ── dentil crown on the extrados (skipped where pylons / pedestal sit)
  const pylA = [0, 1, 2, 3, 4, 5].map((q) => PI / 6 + q * PI / 3);
  const angd = (a, b) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return Math.abs(d); };
  for (let i = 0; i < 72; i++) {
    const am = (i + 0.5) * TAU / 72;
    if (pylA.some((p) => angd(am, p) < 0.12) || angd(am, -PI / 2) < 0.62) continue;
    const tall = i % 3 === 0, col = stoneCol(base * (0.9 + 0.1 * hash3(i, 7, 0, seed)));
    st.sector(Ro - 0.4 * u, Ro + band * (tall ? 1 : 0.55), am - TAU / 72 * 0.36, am + TAU / 72 * 0.36, -zd * 0.62, zd * 0.62, { col, steps: 1, b: tall ? 0.2 * u : 0 });
  }
  // ── emitter pylons
  const w = R * 0.085, zs = zd * 0.6, y0 = R + t * 1.08, y1 = Ro + 0.62 * R, tp = 0.36;
  pylA.forEach((a, q) => {
    const root = q === 4, m = rotZ(a - PI / 2);
    mt.push(m); st.push(m); gl.push(m);
    // collar clamping the ring + shoulders
    mt.box(0, R + t * 0.64, 0, R * 0.12, t * 0.52, zd * 1.22, { b: 0.45 * u, cv: 0.6 * u, col: 0.6, g0: 0.8 });
    for (const s of [-1, 1]) mt.box(s * R * 0.165, R + t * 0.78, 0, R * 0.045, t * 0.3, zd * 0.95, { b: 0.3 * u, col: 0.5, g0: 0.8 });
    for (const s of [-1, 1]) gl.quadH([-R * 0.06, R + t * 0.5, s * (zd * 1.22 + 0.06)], [R * 0.06, R + t * 0.5, s * (zd * 1.22 + 0.06)], [R * 0.035, R + t * 0.86, s * (zd * 1.22 + 0.06)], [-R * 0.035, R + t * 0.86, s * (zd * 1.22 + 0.06)], [0, 0, s], GCY);
    // liner clamp with status lamp
    mt.sector(R + 0.02 * u, R + lin + 0.35 * u, PI / 2 - 0.045, PI / 2 + 0.045, -zl - 0.4 * u, zl + 0.4 * u, { col: 0.5, b: 0.15 * u, steps: 1 });
    if (!root) {
      const col = stoneCol(base * (0.9 + 0.08 * hash3(q, 11, 0, seed)), 0.2);
      st.prism(crect(w, zs, 0.5 * u), y0, y1, { taper: tp, col, b: 0.3 * u, sub: 9 * u, g0: 0.82 });
      mt.prism(crect(w * tp * 1.25, zs * tp * 1.25, 0.2 * u), y1 - 0.03 * R, y1 + 0.03 * R, { col: 0.6, b: 0.12 * u });
      mt.prism(crect(w * tp, zs * tp, 0.15 * u), y1 + 0.03 * R, y1 + 0.13 * R, { taper: 0.12, col: 0.72, cap0: false });
      gl.revolve([[0, y1 + 0.16 * R], [0.034 * R, y1 + 0.215 * R], [0, y1 + 0.3 * R]], 4, { col: GWH, phase: PI / 4 });
      // seams on both faces + chevrons
      for (const s of [-1, 1]) {
        const zAt = (y) => s * (zs * (1 + (tp - 1) * (y - y0) / (y1 - y0)) + 0.07 * u), ya = y0 + 0.03 * R, yb = y1 - 0.05 * R, sw = 0.011 * R;
        gl.quadH([-sw, ya, zAt(ya)], [sw, ya, zAt(ya)], [sw, yb, zAt(yb)], [-sw, yb, zAt(yb)], [0, 0, s], cmul(GCY, 0.75), cmul(GCY, 0.75), GCY, GCY);
        for (let c = 0; c < 3; c++) { const yc = lerp(ya, yb, 0.16 + c * 0.2), ww = w * (1 + (tp - 1) * (yc - y0) / (y1 - y0)) * 0.72, th = 0.014 * R, dip = 0.03 * R, z = zAt(yc); for (const sd of [-1, 1]) gl.quadH([0, yc - dip, z], [0, yc - dip + th, z], [sd * ww, yc + th, z], [sd * ww, yc, z], [0, 0, s], cmul(GCY, 0.9)); }
      }
      // antler prongs
      for (const s of [-1, 1]) {
        mt.beam([s * w * 1.25, R + t * 0.95, 0], [s * w * 2.5, Ro + 0.2 * R, 0], 0.03 * R, 0.022 * R, { col: 0.62, up: [0, 0, 1] });
        mt.beam([s * w * 2.5, Ro + 0.2 * R, 0], [s * w * 2.05, Ro + 0.36 * R, 0], 0.024 * R, 0.018 * R, { col: 0.66, up: [0, 0, 1] });
        gl.box(s * w * 2.05, Ro + 0.375 * R, 0, 0.012 * R, 0.012 * R, 0.012 * R, { col: GCY, g0: 1, top: 1, bot: 1 });
      }
    }
    mt.pop(); st.pop(); gl.pop();
  });
  // ── halo arcs between the upper pylons
  const rh = Ro + 0.3 * R, hs = 0.03 * R, hz = hs * 0.62;
  const hp = [[rh - hs, 0], [rh - hs * 0.5, -hz], [rh + hs * 0.5, -hz], [rh + hs, 0], [rh + hs * 0.5, hz], [rh - hs * 0.5, hz]];
  for (const q of [5, 0, 1, 2]) {
    const a0 = pylA[q] + 0.16, a1 = pylA[q] + PI / 3 - 0.16;
    mt.ring(hp, a0, a1, 12, { col: 0.66, crease: 25 });
    for (const a of [a0 + 0.13, (a0 + a1) / 2, a1 - 0.13]) mt.beam(pol(Ro - 0.3 * u, a, 0), pol(rh - hs * 0.5, a, 0), 0.02 * R, 0.016 * R, { col: 0.55, up: [0, 0, 1] });
    for (let k = 0; k < 12; k++) { const b0 = lerp(a0, a1, k / 12), b1 = lerp(a0, a1, (k + 1) / 12); for (const s of [-1, 1]) gl.quadH(pol(rh - hs * 0.3, b0, s * (hz + 0.04)), pol(rh + hs * 0.3, b0, s * (hz + 0.04)), pol(rh + hs * 0.3, b1, s * (hz + 0.04)), pol(rh - hs * 0.3, b1, s * (hz + 0.04)), [0, 0, s], GCY); }
  }
  // ── pedestal: stepped megablock courses with a saddle for the ring
  const yBot = -(2 * R + Math.max(16, 0.5 * R)), yTop = -1.05 * R, nC = Math.max(6, Math.round((yTop - yBot) / clamp(R * 0.13, 4, 6.5))), ch = (yTop - yBot) / nC, Rs = Ro + band * 0.4;
  for (let j = 0; j < nC; j++) {
    const ya = yBot + j * ch, yb = ya + ch, f = (j + 0.5) / nC, tier = f < 0.3 ? 0 : f < 0.55 ? 1 : f < 0.8 ? 2 : 3;
    const lastOfTier = tier !== ((j + 1.5) / nC < 0.3 ? 0 : (j + 1.5) / nC < 0.55 ? 1 : (j + 1.5) / nC < 0.8 ? 2 : 3) || j === nC - 1;
    const wo = R * [1.7, 1.42, 1.18, 1.0][tier] + (lastOfTier ? 0.5 * u : 0), zc = zd * [2.7, 2.15, 1.65, 1.28][tier] + (lastOfTier ? 0.5 * u : 0);
    const col = stoneCol(base * (0.84 + 0.1 * hash3(j, 21, 0, seed)) * (lastOfTier ? 1.06 : 1), hash3(j, 22, 0, seed) - 0.5);
    const o = { b: 0.4 * u, col, sub: 10 * u, g0: 0.9 };
    if (yb <= -Rs + 0.01) st.box(0, (ya + yb) / 2, 0, wo, ch / 2, zc, o);
    else { const xin = Math.sqrt(Math.max(0, Rs * Rs - yb * yb)) - 0.5 * u; if (ya < -Rs) st.box(0, (ya - Rs) / 2, 0, wo, (-Rs - ya) / 2, zc, o); if (xin < wo - 1.5 * u) for (const s of [-1, 1]) st.box(s * (xin + wo) / 2, (Math.max(ya, -Rs) + yb) / 2, 0, (wo - xin) / 2, (yb - Math.max(ya, -Rs)) / 2, zc, o); }
    if (lastOfTier && tier > 0) for (const s of [-1, 1]) for (const sd of [-1, 1]) {
      const z = s * (zc + 0.08 * u), xa = sd * 0.14 * R, xb = sd * (wo - 2.5 * u), y = ya + ch * 0.3;
      if (yb > -Rs && Math.abs(xa) < Math.sqrt(Math.max(0, Rs * Rs - yb * yb))) continue;
      gl.quadH([xa, y, z], [xb, y, z], [xb, y + 0.3 * u, z], [xa, y + 0.3 * u, z], [0, 0, s], cmul(GCY, 0.85));
    }
  }
  for (const s of [-1, 1]) mt.box(s * 0.86 * R, yTop + 0.02 * R, 0, 0.1 * R, 0.07 * R, zd * 1.42, { b: 0.4 * u, cv: 0.4 * u, col: 0.56, g0: 0.8 });
  // root blade (6th emitter) on the pedestal faces
  mt.at(rotZ(PI), () => mt.prism(crect(R * 0.1, zd * 1.28 + 0.7 * u, 0.4 * u), R + t * 1.1, Ro + 0.7 * R, { taper: [0.3, 1], col: 0.6, b: 0.3 * u, sub: 9 * u }));
  for (const s of [-1, 1]) { const z = s * (zd * 1.28 + 0.8 * u), sw = 0.012 * R, ya = -(R + t * 1.25), yb = -(Ro + 0.6 * R); gl.quadH([-sw, ya, z], [sw, ya, z], [sw, yb, z], [-sw, yb, z], [0, 0, s], GCY, GCY, cmul(GCY, 0.7), cmul(GCY, 0.7)); }
  return outParts(st, mt, gl, { stone: stoneTint(sx, -1.7 * R, 2.4 * R), metal: mbMetal(sx, { rust: 0.06 }) },
    { openings: [{ shape: 'ellipse', x: 0, y: 0, rx: R, ry: R }], clearRadius: R, outerRadius: Ro + 0.92 * R, footY: yBot, halfWidth: 1.7 * R, groundY: -1.5 * R, fly: [0, 0] });
}

// ═════════════════════════════════════════════════════════════ wreckRibs
// Rib-cage of a capsized Vael ark. Flight along Z through the hull: ribs stand in (slightly
// leaning) XY planes at z = (i - (count-1)/2) * spacing, arcing from the ground on the left over
// the keel spine (along Z, on top at y ≈ 1.2 R) to the ground on the right. y=0 = ground; rib
// feet and sills continue to y ≈ -0.27 R. `radius` = inner radius of the midship rib (end ribs
// are ~10 % smaller). Guaranteed clear tunnel: |x| ≤ 0.6 R, 0.04 R ≤ y ≤ 0.72 R (info.openings).
// Stringers, bracing, torn hull plating and a deck remnant all stay outside that box.
export function wreckRibs(opts = {}) {
  const { count = 7, radius = 70, spacing = 45, seed = 1 } = opts;
  const R = radius, rng = new RNG(seed * 2939 + 7), sx = new Simplex(seed * 83 + 9), mt = new MB(), gl = new MB(), dc = new MB();
  const d0 = R * 0.09, f0 = R * 0.075, aB = 0.42, mid = (count - 1) / 2, roll = rng.range(-0.04, 0.04);
  const mc = (v, w = 0) => metalCol(v, w);
  const ribs = [];
  for (let i = 0; i < count; i++) {
    const e = mid > 0 ? Math.abs(i - mid) / mid : 0, k = 1 - 0.1 * e * e, major = (i & 1) === 0;
    const rb = { i, z: (i - mid) * spacing, Rx: R * k * rng.range(1.0, 1.04), Ry: R * k * rng.range(0.98, 1.05), y0: R * 0.12 * k, d: d0 * (major ? 1 : 0.8), f: f0 * (major ? 1 : 0.8), tilt: rng.range(-0.06, 0.06), cuts: [], major };
    const br = rng.next(), side = rng.chance(0.5);
    if (i !== Math.round(mid)) {
      if (br < 0.24) { const c = rng.range(0.2, 0.36) * PI, wd = rng.range(0.1, 0.2) * PI; rb.cuts.push(side ? [c, c + wd] : [PI - c - wd, PI - c]); }
      else if (br < 0.44) { const a = rng.range(0.56, 0.7) * PI, b = rng.range(0.84, 0.93) * PI; rb.cuts.push(side ? [a, b] : [PI - b, PI - a]); }
    }
    ribs.push(rb);
  }
  const ribPt = (rb, a, rho, zz = 0) => {
    const x = (rb.Rx + rho) * Math.cos(a), y = rb.y0 + (rb.Ry + rho) * Math.sin(a), c = Math.cos(rb.tilt), s = Math.sin(rb.tilt);
    return [x, y * c - zz * s, rb.z + y * s + zz * c];
  };
  const intact = (rb, a) => !rb.cuts.some((c) => a > c[0] - 0.03 && a < c[1] + 0.03);
  const I = (d, f, wt, ft, fi) => [[-f / 2, d / 2], [f / 2, d / 2], [f / 2, d / 2 - ft], [wt / 2, d / 2 - ft * 1.5], [wt / 2, -d / 2 + ft * 1.5], [fi * f / 2, -d / 2 + ft], [fi * f / 2, -d / 2], [-fi * f / 2, -d / 2], [-fi * f / 2, -d / 2 + ft], [-wt / 2, -d / 2 + ft * 1.5], [-wt / 2, d / 2 - ft * 1.5], [-f / 2, d / 2 - ft]];
  for (const rb of ribs) {
    const side = [0, -Math.sin(rb.tilt), Math.cos(rb.tilt)], prof = I(rb.d, rb.f, rb.d * 0.17, rb.d * 0.15, 0.72), v = rb.major ? 0.74 : 0.66;
    const dAt = (a) => 0.82 + 0.3 * Math.pow(Math.max(0, Math.sin(clamp(a, 0, PI))), 2);
    const run = (b0, b1, torn0, torn1) => {
      const steps = Math.max(3, Math.round((b1 - b0) / 0.075)), path = [], es = [];
      for (let s = 0; s <= steps; s++) {
        const a = lerp(b0, b1, s / steps), e = Math.max(torn0 ? Math.max(0, 1 - s / 3) : 0, torn1 ? Math.max(0, 1 - (steps - s) / 3) : 0), p = ribPt(rb, a, rb.d * 0.5);
        const out = e * e * rb.d * 1.1; p[0] += Math.cos(a) * out; p[1] += Math.sin(a) * out - e * e * rb.d * 0.5; p[2] += e * e * rb.d * 0.8 * (rb.i & 1 ? 1 : -1);
        path.push(p); es.push(e);
      }
      mt.sweep(path, prof, { side, crease: 35, scale: (tt, k) => { const s = dAt(lerp(b0, b1, tt)) * (1 - 0.3 * es[k]); return [1 - 0.25 * es[k], s]; }, twist: (tt, k) => es[k] * es[k] * 0.7 * (torn0 && k < 4 ? 1 : -1),
        col: (k, i) => { const a = lerp(b0, b1, k / steps), hY = Math.max(0, Math.sin(clamp(a, 0, PI))); return mc(v * (0.78 + 0.22 * hY) * (0.9 + 0.1 * hash3(k >> 1, rb.i, 3, seed)) * (i >= 4 && i <= 9 ? 0.8 : 1) * (1 - 0.35 * es[k]), 0.5 - 0.6 * hY + es[k]); } });
      // web stiffeners
      for (let a = Math.ceil((b0 + 0.08) / 0.2) * 0.2; a < b1 - 0.08; a += 0.2) {
        if (a < 0.02 || a > PI - 0.02) continue;
        const s = dAt(a), pI = ribPt(rb, a, rb.d * (0.5 - 0.36 * s)), pO = ribPt(rb, a, rb.d * (0.5 + 0.36 * s)), t0 = ribPt(rb, a - 0.01, rb.d * 0.5), t1 = ribPt(rb, a + 0.01, rb.d * 0.5);
        mt.beam(pI, pO, rb.f * 0.84, 0.014 * R, { up: [t1[0] - t0[0], t1[1] - t0[1], t1[2] - t0[2]], col: mc(v * 0.72, 0.2) });
      }
    };
    const runs = []; let a = -aB;
    for (const c of rb.cuts.slice().sort((p, q) => p[0] - q[0])) { if (c[0] > a) runs.push([a, c[0], a > -aB, true]); a = c[1]; }
    runs.push([a, PI + aB, a > -aB, false]);
    for (const r of runs) run(r[0], r[1], r[2], r[3]);
    // bolted splice collars + crown vertebra
    for (const [ac, k] of [[PI / 3, 1.1], [2 * PI / 3, 1.1], [PI / 2, 1.32]]) {
      if (!intact(rb, ac)) continue;
      const s = dAt(ac), wA = k > 1.2 ? 0.05 : 0.026;
      mt.sweep([ribPt(rb, ac - wA, rb.d * 0.5), ribPt(rb, ac + wA, rb.d * 0.5)], crect(rb.f * 0.5 * k, rb.d * 0.5 * s * k, 0.012 * R), { side, col: mc(v * 0.62, 0.1), crease: 30 });
      if (k > 1.2 && rng.chance(0.6)) { const y = -rb.d * 0.5 * s * k - 0.05, p = (zz, da2) => ribPt(rb, ac + da2, rb.d * 0.5 + y, zz); gl.quadH(p(-rb.f * 0.3, -0.02), p(rb.f * 0.3, -0.02), p(rb.f * 0.3, 0.02), p(-rb.f * 0.3, 0.02), [0, -1, 0], cmul(GCY, rng.range(0.5, 1))); }
    }
    // dead / live conduit strip on the inner flange
    for (const sd of [0, 1]) if (rng.chance(0.3)) {
      const a0 = sd ? 0.56 * PI : 0.22 * PI, a1 = a0 + 0.2 * PI; if (!intact(rb, a0) || !intact(rb, a1) || !intact(rb, (a0 + a1) / 2)) continue;
      const kk = rng.range(0.45, 1);
      for (let q = 0; q < 8; q++) { const b0 = lerp(a0, a1, q / 8), b1 = lerp(a0, a1, (q + 1) / 8), r0 = rb.d * (0.5 - 0.5 * dAt(b0)) - 0.06, r1 = rb.d * (0.5 - 0.5 * dAt(b1)) - 0.06; gl.quadH(ribPt(rb, b0, r0, -0.3), ribPt(rb, b0, r0, 0.3), ribPt(rb, b1, r1, 0.3), ribPt(rb, b1, r1, -0.3), [-Math.cos(b0), -Math.sin(b0), 0], cmul(GCY, kk)); }
    }
  }
  // ── keel spine on top: ridged girder in runs, one bay torn out
  const kw = R * 0.085, kh = R * 0.11, torn = count > 3 ? rng.int(1, count - 3) : -1;
  const kp = [[-kw, 0], [-kw * 1.2, kh * 0.4], [-kw * 0.55, kh * 0.85], [-kw * 0.17, kh * 0.9], [-kw * 0.1, kh * 1.55], [kw * 0.1, kh * 1.55], [kw * 0.17, kh * 0.9], [kw * 0.55, kh * 0.85], [kw * 1.2, kh * 0.4], [kw, 0]].map((p) => [p[0], p[1] - kh * 0.2]);
  const crown = ribs.map((rb) => ribPt(rb, PI / 2, rb.d * (0.5 + 0.5 * 1.12)));
  const keelRuns = []; let cur = [];
  for (let i = 0; i < count; i++) { cur.push(i); if (i === torn) { keelRuns.push(cur); cur = []; } }
  if (cur.length) keelRuns.push(cur);
  keelRuns.forEach((idx, ri) => {
    const path = [], sc2 = [], first = idx[0], last = idx[idx.length - 1];
    const ext = (i, dir, tornEnd) => { const c = crown[i], len = spacing * (tornEnd ? rng.range(0.3, 0.5) : 0.62), n = 3; const pts = []; for (let s = 1; s <= n; s++) { const f = s / n; pts.push([[c[0] + (tornEnd ? rng.range(-0.02, 0.02) * R * f : 0), c[1] - f * f * len * (tornEnd ? 0.55 : 0.3), c[2] + dir * len * f], 1 - (tornEnd ? 0.35 : 0.55) * f]); } return pts; };
    const pre = ext(first, -1, ri > 0).reverse(); for (const [p, s] of pre) { path.push(p); sc2.push(s); }
    for (let q = 0; q < idx.length; q++) {
      const c = crown[idx[q]]; path.push(c); sc2.push(1);
      if (q < idx.length - 1) { const n = crown[idx[q + 1]]; for (const f of [1 / 3, 2 / 3]) { path.push([lerp(c[0], n[0], f), lerp(c[1], n[1], f) - 0.012 * R, lerp(c[2], n[2], f)]); sc2.push(0.94); } }
    }
    for (const [p, s] of ext(last, 1, last === torn)) { path.push(p); sc2.push(s); }
    mt.sweep(path, kp, { side: [1, 0, 0], crease: 32, scale: (tt, k) => sc2[k], col: (k, i) => mc((0.6 + 0.12 * ((k + ri) % 3 === 0 ? 1 : 0)) * (i === 4 || i === 5 ? 1.1 : 1) * (0.9 + 0.1 * hash3(k, ri, 9, seed)), 0.2) });
  });
  // keelson under the crown + hanging cables
  for (let i = 0; i < count - 1; i++) {
    if (i === torn || !rng.chance(0.8)) continue;
    const A = ribs[i], B = ribs[i + 1], pa = ribPt(A, PI / 2, -A.d * 0.12), pb = ribPt(B, PI / 2, -B.d * 0.12);
    mt.beam(pa, pb, 0.05 * R, 0.035 * R, { col: mc(0.55, 0.3), cv: 0.006 * R });
    if (rng.chance(0.6)) { const f0 = rng.range(0.1, 0.4), f1 = rng.range(0.6, 0.95), sag = rng.range(0.05, 0.12) * R, pth = []; for (let s = 0; s <= 7; s++) { const f = lerp(f0, f1, s / 7); pth.push([lerp(pa[0], pb[0], f) + (s - 3.5) * 0.1, lerp(pa[1], pb[1], f) - 0.02 * R - sag * Math.sin(PI * s / 7), lerp(pa[2], pb[2], f)]); } dc.tube(pth, 0.004 * R, 4, { col: 0.35, caps: false }); }
  }
  // ── stringers, diagonal bracing, ground sills
  const bands = [0.11, 0.24, 0.37, 0.63, 0.76, 0.89].map((f) => f * PI), ss = 0.022 * R;
  for (let i = 0; i < count - 1; i++) {
    const A = ribs[i], B = ribs[i + 1], ok = [];
    bands.forEach((a, bi) => {
      const okA = intact(A, a), okB = intact(B, a), pa = ribPt(A, a, A.d * 0.5), pb = ribPt(B, a, B.d * 0.5), up = [Math.cos(a), Math.sin(a), 0], c = mc(0.6, 0.3);
      ok[bi] = false;
      if (okA && okB) { if (rng.chance(0.86)) { mt.beam(pa, pb, ss, ss, { up, col: c, cv: ss * 0.22 }); ok[bi] = true; } }
      else if (okA || okB) { const f = rng.range(0.3, 0.62), from = okA ? pa : pb, to = okA ? pb : pa; mt.beam(from, [lerp(from[0], to[0], f), lerp(from[1], to[1], f) - spacing * 0.12 * f, lerp(from[2], to[2], f)], ss * 0.9, ss * 0.9, { up, col: cmul(c, 0.8) }); }
    });
    for (const bi of [0, 1, 3, 4]) if (ok[bi] && ok[bi + 1] && rng.chance(0.4)) {
      const a0 = bands[bi], a1 = bands[bi + 1], up = [Math.cos(a0), Math.sin(a0), 0];
      mt.beam(ribPt(A, a0, A.d * 0.5), ribPt(B, a1, B.d * 0.5), ss * 0.55, ss * 0.55, { up, col: mc(0.52, 0.4) });
      if (rng.chance(0.6)) mt.beam(ribPt(A, a1, A.d * 0.5), ribPt(B, a0, B.d * 0.5), ss * 0.55, ss * 0.55, { up, col: mc(0.52, 0.4) });
    }
    for (const a of [-0.1, PI + 0.1]) if (rng.chance(0.85)) mt.beam(ribPt(A, a, A.d * 0.45), ribPt(B, a, B.d * 0.45), 0.055 * R, 0.045 * R, { up: [0, 1, 0], col: mc(0.5, 0.5), cv: 0.008 * R });
  }
  // ── torn hull plating: plates survive in patches (noise field over length × girth)
  const nu = 3, cells = 13;
  const plateOn = (gu, sd, v) => sx.noise2(gu * 0.21 + sd * 40 + 3.3, v * 0.19 + seed * 0.7) + 0.35 * sx.noise2(gu * 0.6 + sd * 11, v * 0.55) > -0.02;
  for (let i = 0; i < count - 1; i++) for (const sd of [0, 1]) for (let uq = 0; uq < nu; uq++) for (let v = 0; v < cells; v++) {
    const gu = i * nu + uq; if (!plateOn(gu, sd, v)) continue;
    const A = ribs[i], B = ribs[i + 1], aAt = (vv) => { const a = lerp(0.03, 0.47, vv / cells) * PI; return sd ? PI - a : a; };
    if (!intact(A, aAt(v + 0.5)) || !intact(B, aAt(v + 0.5))) continue;
    const edge = !plateOn(gu - 1, sd, v) || !plateOn(gu + 1, sd, v) || !plateOn(gu, sd, v - 1) || !plateOn(gu, sd, v + 1);
    const P = (uu, vv, off) => {
      const j = (hash3(i * nu + uu, vv, sd, seed) - 0.5) * 0.012 * R, pk = edge ? 0.012 * R * hash3(i * nu + uu, vv, 7 + sd, seed) : 0;
      // corners whose two outer neighbours are gone are torn back diagonally
      let fu = uu, fv = vv;
      if (edge && !plateOn(gu + (uu > uq ? 1 : -1), sd, v) && !plateOn(gu, sd, v + (vv > v ? 1 : -1))) { const k = 0.45 + 0.4 * hash3(i * nu + uu, vv, 19 + sd, seed); fu = lerp(uu, uq + 0.5, k); fv = lerp(vv, v + 0.5, k); }
      const a = aAt(fv), t = fu / nu, pa = ribPt(A, a, A.d * 1.07 + off + j + pk), pb = ribPt(B, a, B.d * 1.07 + off + j + pk); return [lerp(pa[0], pb[0], t), lerp(pa[1], pb[1], t), lerp(pa[2], pb[2], t)];
    };
    const c = mc((0.62 + 0.2 * hash3(gu, v, 31 + sd, seed)) * (edge ? 0.78 : 1), edge ? 0.7 : -0.1), th = 0.009 * R;
    mt.hexa([P(uq, v, 0), P(uq + 1, v, 0), P(uq + 1, v + 1, 0), P(uq, v + 1, 0), P(uq, v, th), P(uq + 1, v, th), P(uq + 1, v + 1, th), P(uq, v + 1, th)], cmul(c, 0.6), c);
  }
  // ── deck remnant cantilevering from one flank (outside the clear tunnel)
  if (count >= 3) {
    const sd = rng.sign(), j0 = rng.int(0, count - 2), yD = 0.4 * R;
    for (let i = j0; i < Math.min(count - 1, j0 + 2); i++) {
      const A = ribs[i], B = ribs[i + 1], aD = (rb) => { const a = Math.asin(clamp((yD - rb.y0) / rb.Ry, -1, 1)); return sd > 0 ? a : PI - a; };
      if (!intact(A, aD(A)) || !intact(B, aD(B))) continue;
      const pa = ribPt(A, aD(A), 0), pb = ribPt(B, aD(B), 0);
      for (let q = 0; q < 3; q++) {
        const f0 = q / 3, f1 = (q + 1) / 3, xi = sd * R * rng.range(0.64, 0.8), th = 0.016 * R, L = (f) => [lerp(pa[0], pb[0], f), lerp(pa[1], pb[1], f), lerp(pa[2], pb[2], f)], a0 = L(f0), a1 = L(f1), c = mc(0.58 + 0.1 * rng.next(), 0.2);
        mt.hexa([[xi, a0[1] - th, a0[2]], [a0[0], a0[1] - th, a0[2]], [a1[0], a1[1] - th, a1[2]], [xi, a1[1] - th, a1[2]], [xi, a0[1], a0[2]], [a0[0], a0[1], a0[2]], [a1[0], a1[1], a1[2]], [xi, a1[1], a1[2]]], cmul(c, 0.6), c);
      }
      for (const [rb, p] of [[A, pa], [B, pb]]) mt.beam([p[0] - sd * 0.02 * R, p[1] - 0.13 * R, p[2]], [sd * 0.72 * R, p[1] - 0.02 * R, p[2]], 0.016 * R, 0.022 * R, { col: mc(0.5, 0.4) });
    }
  }
  const gm = mt.build(mbMetal(sx, { rust: 0.22, y0: 0, H: R })), gg = gl.build(null, true), gd = dc.build(mbMetal(sx, { rust: 0.1 }));
  for (const g of [gm, gg, gd]) if (g) g.rotateZ(roll);
  return makeParts({ metal: gm, 'metal:deco': gd, 'glow:deco': gg },
    { openings: [{ shape: 'rect', x: 0, y: 0.38 * R, rx: 0.6 * R, ry: 0.34 * R }], clear: { halfWidth: 0.6 * R, height: 0.72 * R }, bury: 0.27 * R, length: (count - 1) * spacing, top: 1.35 * R, fly: [0, 0.35 * R] });
}

// ═════════════════════════════════════════════════════════════ stationArch
// ORBITAL STATION gantry / bulkhead frame across the trench. Spans X (centred), flight along Z
// through the opening, y=0 = trench floor. Clear opening (info.openings): |x| ≤ 0.30·span,
// 0 ≤ y ≤ 0.70·height (the frame itself opens to ±0.34·span × 0.74·height with 45° haunches).
// Legs run from x = ±0.34·span out to ±(span/2 + 14) and down to y = -max(15, 0.2·height);
// the lintel tops out at y = height with greebles to ≈ height + 0.12·height. depth = Z extent.
export function stationArch(opts = {}) {
  const { span = 150, height = 90, depth = 26, seed = 1 } = opts;
  const S = span, H = height, D = depth, rng = new RNG(seed * 1543 + 9), sx = new Simplex(seed * 101 + 5), mt = new MB(), gl = new MB();
  const u = clamp(H / 90, 0.8, 1.8), ow = 0.34 * S, oh = 0.74 * H, xo = S / 2 + 14, bury = Math.max(15, 0.2 * H), hc = 0.03 * (S + H), zh = D / 2, zc = zh * 0.8;
  const mirX = (s) => M4().makeScale(s, 1, 1), mirZ = (s) => M4().makeScale(1, 1, s);
  const lamp = (x, y, z, s, col, w = 0.5 * u, h = 0.5 * u) => gl.quadH([x - w, y - h, z], [x + w, y - h, z], [x + w, y + h, z], [x - w, y + h, z], [0, 0, s], col);
  for (const sgx of [-1, 1]) {
    mt.push(mirX(sgx)); gl.push(mirX(sgx));
    // core tower, boot, shoulder
    mt.box((ow + 1.5 * u + xo) / 2, (H - bury) / 2, 0, (xo - ow - 1.5 * u) / 2, (H + bury) / 2, zc, { b: 0.5 * u, cv: 0.8 * u, col: 0.5, sub: 11 * u, g0: 0.8 });
    mt.box((ow + xo) / 2 - 0.6 * u, (5 * u - bury) / 2, 0, (xo - ow) / 2 + 0.6 * u, (5 * u + bury) / 2, zc + 1.6 * u, { b: 1.0 * u, cv: 1.0 * u, col: 0.46, sub: 11 * u });
    mt.box((ow + xo) / 2 - 0.5 * u, 6.2 * u, 0, (xo - ow) / 2 - 0.2 * u, 1.2 * u, zc + 0.9 * u, { b: 0.4 * u, cv: 0.6 * u, col: 0.62 });
    // inner jamb: stacked liner modules, alternately proud, hazard blocks low down, amber lamps
    const j0 = 7.4 * u, j1 = oh - hc, nm = Math.max(3, Math.round((j1 - j0) / (12 * u))), mh = (j1 - j0) / nm;
    for (let m = 0; m < nm; m++) {
      const ym = j0 + (m + 0.5) * mh, odd = m & 1, jx = (odd ? 3.3 : 2.5) * u, hz = zh * (odd ? 1.0 : 0.9);
      mt.box(ow + jx / 2, ym, 0, jx / 2, mh / 2 - 0.3 * u, hz, { b: 0.35 * u, cv: 0.4 * u, col: odd ? 0.7 : 0.6, g0: 0.9 });
      mt.box(ow + 1.4 * u, j0 + m * mh, 0, 1.0 * u, 0.32 * u, zh * 0.86, { col: 0.3 });
      if (m < 2) for (let q = 0; q < 6; q++) mt.box(ow - 0.12 * u, ym, lerp(-hz * 0.8, hz * 0.8, q / 5), 0.14 * u, mh * 0.3, hz * 0.11, { col: q & 1 ? 0.28 : 1.0, g0: 1 });
      for (const sz of [-1, 1]) { mt.box(ow + 1.1 * u, ym + mh * 0.2, sz * (hz + 0.2 * u), 0.9 * u, 1.3 * u, 0.3 * u, { b: 0.12 * u, col: 0.35 }); lamp(ow + 1.1 * u, ym + mh * 0.2, sz * (hz + 0.56 * u), sz, m % 3 === 1 ? GRD : GAM, 0.5 * u, 0.8 * u); }
    }
    // faces (both ±Z): piston bay, panel columns with vents / hatches, riser pipes
    for (const sgz of [-1, 1]) {
      mt.push(mirZ(sgz)); gl.push(mirZ(sgz));
      const px = ow + 3.4 * u + 3.2 * u, pr = 1.5 * u, zp = zc + 2.0 * u;
      // hydraulic ram: barrel, rod, clevis blocks, tie collars
      const pA = j0 + 2 * u, pB = lerp(pA, j1 - 3 * u, 0.56), pC = j1 - 3 * u;
      mt.box(px, pA - 0.6 * u, zc + 1.2 * u, 2.3 * u, 1.5 * u, 1.9 * u, { b: 0.35 * u, col: 0.42 });
      mt.cyl([px, pA, zp], [px, pB, zp], pr, 10, { col: 0.66, b: 0.25 * u });
      for (const f of [0.08, 0.5, 0.94]) mt.cyl([px, lerp(pA, pB, f) - 0.35 * u, zp], [px, lerp(pA, pB, f) + 0.35 * u, zp], pr * 1.22, 10, { col: 0.5, b: 0.12 * u });
      mt.cyl([px, pB, zp], [px, pC, zp], pr * 0.5, 8, { col: 0.92 });
      mt.box(px, pC + 0.9 * u, zc + 1.2 * u, 2.0 * u, 1.3 * u, 1.9 * u, { b: 0.35 * u, col: 0.42 });
      // panel columns
      const cA = px + 3.6 * u, cols = [[cA, cA + (xo - cA) * 0.44], [cA + (xo - cA) * 0.44 + 4.2 * u, xo - 1.5 * u]], nv = Math.max(4, Math.round((H - 8 * u) / (14 * u))), ph = (H - 8 * u) / nv;
      cols.forEach(([xa, xb], ci) => {
        if (xb - xa < 3 * u) return;
        for (let m = 0; m < nv; m++) {
          const ym = 8 * u + (m + 0.5) * ph, xm = (xa + xb) / 2, hx = (xb - xa) / 2, hy = ph / 2 - 0.45 * u, kind = hash3(m, ci + (sgx > 0 ? 2 : 0), sgz > 0 ? 5 : 9, seed), tone = 0.56 + 0.16 * hash3(m, ci, 3, seed);
          if (kind < 0.3 && hx > 2.2 * u) {
            // vent: frame + dark recess + louvres
            const fw = 0.7 * u;
            mt.box(xm, ym + hy - fw / 2, zc + 0.35 * u, hx, fw / 2, 0.55 * u, { b: 0.15 * u, col: tone }); mt.box(xm, ym - hy + fw / 2, zc + 0.35 * u, hx, fw / 2, 0.55 * u, { b: 0.15 * u, col: tone });
            for (const s of [-1, 1]) mt.box(xm + s * (hx - fw / 2), ym, zc + 0.35 * u, fw / 2, hy - fw, 0.55 * u, { col: tone });
            mt.quadH([xm - hx + fw, ym - hy + fw, zc + 0.06], [xm + hx - fw, ym - hy + fw, zc + 0.06], [xm + hx - fw, ym + hy - fw, zc + 0.06], [xm - hx + fw, ym + hy - fw, zc + 0.06], [0, 0, 1], 0.14);
            const ns = Math.max(3, Math.round((2 * hy - 2 * fw) / (1.5 * u)));
            for (let q = 0; q < ns; q++) { const y = ym - hy + fw + (q + 0.5) * (2 * hy - 2 * fw) / ns; mt.at(trs(xm, y, zc + 0.42 * u, -0.6, 0, 0), () => mt.box(0, 0, 0, hx - fw, 0.09 * u, 0.5 * u, { col: tone * 0.9, g0: 0.7 })); }
          } else if (kind < 0.62) {
            // hatch: plate, raised door, status light
            mt.box(xm, ym, zc + 0.25 * u, hx, hy, 0.4 * u, { b: 0.25 * u, cv: 0.5 * u, col: tone });
            mt.box(xm - hx * 0.15, ym, zc + 0.7 * u, hx * 0.55, hy * 0.72, 0.25 * u, { b: 0.18 * u, cv: 0.7 * u, col: tone * 1.12 });
            mt.box(xm + hx * 0.68, ym + hy * 0.5, zc + 0.75 * u, 0.5 * u, 0.9 * u, 0.2 * u, { col: 0.3 }); lamp(xm + hx * 0.68, ym + hy * 0.5, zc + 1.0 * u, 1, hash3(m, ci, 8, seed) > 0.6 ? GRD : GCY, 0.3 * u, 0.6 * u);
          } else {
            // ribbed plate
            mt.box(xm, ym, zc + 0.2 * u, hx, hy, 0.32 * u, { b: 0.2 * u, cv: 0.35 * u, col: tone });
            for (let q = 0; q < 3; q++) mt.box(xm, ym + (q - 1) * hy * 0.56, zc + 0.62 * u, hx * 0.86, hy * 0.13, 0.22 * u, { b: 0.1 * u, col: tone * 1.1 });
          }
        }
      });
      // riser pipes between the columns, flanged
      const xp = cols[0][1] + 2.1 * u;
      [[xp - 0.9 * u, 0.95 * u], [xp + 1.1 * u, 0.6 * u]].forEach(([x, r], pi) => {
        const prof = [[r, 0]], top = H - 3 * u; let y = 0;
        while (y < top) { const seg = (9 + 5 * hash3(pi, Math.round(y), 4, seed)) * u, y1 = Math.min(top, y + seg); prof.push([r, y1 - 0.5 * u], [r * 1.45, y1 - 0.5 * u], [r * 1.45, y1], [r, y1]); y = y1; }
        mt.at(trs(x, -1, zc + r + 0.5 * u), () => mt.revolve(prof, 10, { col: (j) => 0.58 + 0.14 * ((j >> 2) & 1), smooth: true, cap0: false }));
        for (let yb = 14 * u; yb < top; yb += 16 * u) mt.box(x, yb, zc + (r + 0.5 * u) / 2, r * 1.3, 0.5 * u, (r + 0.5 * u) / 2 + r * 0.6, { col: 0.4 });
      });
      mt.pop(); gl.pop();
    }
    // haunch gusset with flange
    const A = [ow + 0.2 * u, oh - hc], B = [ow - hc, oh + 0.2 * u];
    mt.at(rotX(PI / 2), () => mt.prism([[A[0], -A[1]], [B[0], -B[1]], [ow + 3 * u, -(oh + 3 * u)]], -zh * 0.62, zh * 0.62, { col: 0.5, g0: 1, top: 1, bot: 1 }));
    mt.beam([A[0], A[1] - 1.5 * u, 0], [B[0] - 1.5 * u, B[1], 0], 1.1 * u, zh * 1.7, { up: [0, 0, 1], col: 0.68, b: 0.25 * u });
    mt.pop(); gl.pop();
  }
  // ── lintel: recessed core, chords, braced bays, under-ribs with downlights
  const yb0 = oh, yt = H, core = zh * 0.6, zf = zh * 0.78;
  mt.box(0, (yb0 + yt) / 2, 0, ow + 3 * u, (yt - yb0) / 2 - 0.6 * u, core, { col: 0.4, sub: 11 * u, g0: 0.85 });
  mt.box(0, yb0 + 1.7 * u, 0, ow - hc * 0.3, 1.7 * u, zh * 0.9, { b: 0.5 * u, cv: 0.5 * u, col: 0.66, sub: 12 * u });
  mt.box(0, yt - 1.5 * u, 0, xo, 1.5 * u, zh * 0.94, { b: 0.5 * u, cv: 0.5 * u, col: 0.7, sub: 12 * u });
  const bayH = yt - yb0 - 6.4 * u, nb = Math.max(4, Math.round(2 * ow / (bayH * 1.25)) & ~1), bw = 2 * ow / nb, ya = yb0 + 3.4 * u, yc2 = yt - 3 * u;
  for (const sgz of [-1, 1]) {
    mt.push(mirZ(sgz)); gl.push(mirZ(sgz));
    for (let b = 0; b <= nb; b++) {
      const x = -ow + b * bw;
      mt.box(x, (ya + yc2) / 2, (core + zf) / 2 + 0.2 * u, 0.8 * u, (yc2 - ya) / 2, (zf - core) / 2 + 0.3 * u, { cv: 0.2 * u, col: 0.62 });
      if (b < nb && !(b === nb / 2 - 1 || b === nb / 2)) {
        mt.beam([x + 0.6 * u, ya, zf - 0.3 * u], [x + bw - 0.6 * u, yc2, zf - 0.3 * u], 0.9 * u, 0.7 * u, { up: [0, 0, 1], col: 0.56 });
        mt.beam([x + 0.6 * u, yc2, zf - 0.9 * u], [x + bw - 0.6 * u, ya, zf - 0.9 * u], 0.9 * u, 0.7 * u, { up: [0, 0, 1], col: 0.5 });
        mt.box(x + bw / 2, (ya + yc2) / 2, zf - 0.3 * u, 1.3 * u, 1.3 * u, 0.5 * u, { b: 0.15 * u, cv: 0.3 * u, col: 0.72 });
      }
      lamp(x, yt - 1.5 * u, zh * 0.94 + 0.05, 1, b % 2 ? GRD : cmul(GRD, 0.5), 0.35 * u, 0.35 * u);
    }
    // central iris bulkhead emblem
    const er = Math.min(bw * 0.92, bayH * 0.62), ey = (ya + yc2) / 2, ez = zf + 0.2 * u;
    mt.box(0, ey, (core + ez) / 2, bw, (yc2 - ya) / 2, (ez - core) / 2, { cv: 1.2 * u, col: 0.52 });
    mt.ring([[er * 0.78, ez], [er, ez], [er, ez + 1.1 * u], [er * 0.88, ez + 1.5 * u], [er * 0.78, ez + 1.1 * u]], 0, TAU, 24, { cy: ey, col: (k) => 0.7 - 0.12 * ((k >> 1) & 1), crease: 30 });
    for (let k = 0; k < 8; k++) mt.sector(er * 0.3, er * 0.76, k * TAU / 8 + 0.04, (k + 1) * TAU / 8 - 0.04, ez, ez + (k & 1 ? 0.75 : 0.45) * u, { cy: ey, col: k & 1 ? 0.6 : 0.44, steps: 2, b: 0.1 * u });
    for (let k = 0; k < 12; k++) { const a0 = k * TAU / 12, a1 = a0 + TAU / 12, r = er * 0.26, z = ez + 0.5 * u; gl.tri([0, ey, z], [Math.cos(a0) * r, ey + Math.sin(a0) * r, z], [Math.cos(a1) * r, ey + Math.sin(a1) * r, z], GWH, GCY, GCY); }
    mt.pop(); gl.pop();
  }
  for (let b = 0; b <= nb; b++) {
    const x = -ow + b * bw;
    if (Math.abs(x) < ow - hc - 1) mt.box(x, yb0 - 0.5 * u, 0, 0.9 * u, 0.8 * u, zh * 0.86, { b: 0.25 * u, col: 0.5 });
    if (b < nb && Math.abs(x + bw / 2) < ow - hc - bw * 0.3) for (const sz of [-1, 1]) gl.quadH([x + bw * 0.22, yb0 - 0.06, sz * zh * 0.2], [x + bw * 0.78, yb0 - 0.06, sz * zh * 0.2], [x + bw * 0.78, yb0 - 0.06, sz * zh * 0.5], [x + bw * 0.22, yb0 - 0.06, sz * zh * 0.5], [0, -1, 0], cmul(GWH, 0.8));
  }
  // ── roof greebles: service modules, trunk pipe on saddles, masts
  for (let i = 0; i < 12; i++) {
    const x = rng.range(-xo + 6 * u, xo - 6 * u), z = rng.range(-0.5, 0.5) * zh, hx = rng.range(2, 6) * u, hy = rng.range(0.8, 2.6) * u, hz = rng.range(1.5, 4) * u;
    if (Math.abs(z) < zh * 0.2 && Math.abs(x) < ow) continue;
    mt.box(x, yt + hy, z, hx, hy, hz, { b: 0.3 * u, cv: 0.4 * u, col: rng.range(0.45, 0.72) });
    if (rng.chance(0.5)) mt.box(x + rng.range(-0.4, 0.4) * hx, yt + 2 * hy + 0.5 * u, z, hx * 0.4, 0.5 * u, hz * 0.6, { b: 0.15 * u, col: 0.4 });
  }
  { const r = 1.15 * u, prof = [[r, 0]]; let y = 0; const L = 2 * ow; while (y < L) { const y1 = Math.min(L, y + rng.range(10, 18) * u); prof.push([r, y1 - 0.5 * u], [r * 1.35, y1 - 0.5 * u], [r * 1.35, y1], [r, y1]); y = y1; }
    mt.along([-ow, yt + r + 0.9 * u, 0], [ow, yt + r + 0.9 * u, 0], () => mt.revolve(prof, 10, { col: (j) => 0.6 + 0.12 * ((j >> 2) & 1), smooth: true }));
    for (let x = -ow + 5 * u; x < ow; x += 14 * u) mt.box(x, yt + 0.5 * u, 0, 0.8 * u, 0.6 * u, r * 1.5, { col: 0.4 }); }
  for (const sgx of [-1, 1]) { const x = sgx * (ow + 6 * u), z = -zh * 0.4 * sgx, top = yt + (9 + 5 * rng.next()) * u; mt.cyl([x, yt, z], [x, top, z], 0.45 * u, 6, { col: 0.6, taper: 0.5 }); mt.box(x, yt + 3 * u, z, 1.4 * u, 0.25 * u, 0.25 * u, { col: 0.5 }); gl.box(x, top + 0.3 * u, z, 0.3 * u, 0.3 * u, 0.3 * u, { col: GRD, g0: 1, top: 1, bot: 1 }); }
  return makeParts({ metal: mt.build(mbMetal(sx, { rust: 0.03, y0: 0, H })), 'glow:deco': gl.build(null, true) },
    { openings: [{ shape: 'rect', x: 0, y: 0.35 * H, rx: 0.30 * S, ry: 0.35 * H }], frame: { halfWidth: ow, height: oh }, bury, top: yt + 14 * u, halfSpan: xo, fly: [0, 0.3 * H] });
}

// ═════════════════════════════════════════════════════════════ pipeRun
// ORBITAL STATION conduit bundle crossing the trench along X, bundle axis on y=0, z=0 (the level
// places it at altitude; dodge over / under). `radius` = main pipe radius, `count` = number of
// big conduits (1–4). Pipes continue to x = ±(span/2 + 14) behind bulkhead collars at ±span/2.
// info.band = vertical / axial extent of the bundle on the flight line; no fly-through opening.
export function pipeRun(opts = {}) {
  const { span = 160, radius = 5, seed = 1 } = opts, count = clamp(Math.round(opts.count ?? 3), 1, 4);
  const S = span, r0 = radius, rng = new RNG(seed * 2281 + 3), sx = new Simplex(seed * 103 + 1), mt = new MB(), gl = new MB(), L = S / 2 + 14;
  // bundle layout in (z, y)
  const lay = [[[0, 0, 1]], [[-1.12, 0.1, 1], [0.95, -0.25, 0.74]], [[-0.95, -0.5, 1], [1.0, -0.62, 0.72], [0.22, 0.95, 0.6]], [[-1.05, -0.62, 1], [1.02, -0.72, 0.8], [-0.7, 1.05, 0.58], [0.95, 0.95, 0.66]]][count - 1];
  const pipes = lay.map(([z, y, k]) => ({ z: z * r0, y: y * r0, r: r0 * k }));
  let yMin = 0, yMax = 0, zMax = 0; for (const p of pipes) { yMin = Math.min(yMin, p.y - p.r * 1.3); yMax = Math.max(yMax, p.y + p.r * 1.3); zMax = Math.max(zMax, Math.abs(p.z) + p.r * 1.3); }
  const plod = clamp(S / 170, 1, 2.4) * (count > 3 ? 1.2 : 1), psides = count > 2 || S > 260 ? 12 : 14;
  pipes.forEach((p, pi) => {
    const prof = [[p.r, 0]], cols = [0.6]; let x = 0; const jacket = pi === 1 || count === 1;
    while (x < 2 * L) {
      const seg = p.r * rng.range(2.6, 4.2) * plod, x1 = Math.min(2 * L, x + seg), fl = Math.min(0.9, p.r * 0.16), wide = jacket && rng.chance(0.45), rr = p.r * (wide ? 1.09 : 1), tone = wide ? 0.82 : 0.56 + 0.14 * rng.next();
      if (wide) { prof.push([p.r, x + 0.3], [rr, x + 0.5]); cols.push(tone, tone); }
      prof.push([rr, x1 - fl * 2.2]); cols.push(tone);
      if (wide) { prof.push([p.r, x1 - fl * 2]); cols.push(tone); }
      prof.push([p.r * 1.24, x1 - fl * 2], [p.r * 1.24, x1 - fl], [p.r * 1.1, x1 - fl], [p.r * 1.1, x1 - fl * 0.6], [p.r * 1.24, x1 - fl * 0.6], [p.r * 1.24, x1 + fl * 0.4], [p.r, x1 + fl * 0.4]); cols.push(0.44, 0.44, 0.3, 0.3, 0.44, 0.44, 0.6);
      if (rng.chance(0.3) && x1 < 2 * L - 4 && Math.abs(x1 - L) < S / 2 - 6) { const gx = x1 - L - fl * 0.8, c = rng.chance(0.3) ? GAM : GCY; gl.along([gx - 0.18, p.y, p.z], [gx + 0.18, p.y, p.z], (len) => gl.revolve([[p.r * 1.27, 0], [p.r * 1.27, len]], 16, { col: c, cap0: false, cap1: false, smooth: true })); }
      x = x1;
    }
    mt.along([-L, p.y, p.z], [L, p.y, p.z], () => mt.revolve(prof, psides, { smooth: true, crease: 35, col: (j) => cols[j] }));
  });
  // support yokes: chamfered frame hoop around the bundle, with ribs and beacon lamps
  const ny = clamp(Math.round(S / 42), 2, 6), hw = zMax + 1.2, yb = yMin - 1.0, ytp = yMax + 1.0, ch = Math.min(hw, (ytp - yb) / 2) * 0.42, ft = Math.max(0.9, r0 * 0.2);
  const loop = [[hw, ytp - ch], [hw, yb + ch], [hw - ch, yb], [-hw + ch, yb], [-hw, yb + ch], [-hw, ytp - ch], [-hw + ch, ytp], [hw - ch, ytp]];
  for (let i = 0; i < ny; i++) {
    const x = -S / 2 + (i + 0.5) * S / ny + rng.range(-3, 3);
    mt.sweep(loop.map(([z, y]) => [x, y, z]), crect(ft * 0.9, ft * 0.5, ft * 0.15), { closed: true, side: [1, 0, 0], col: 0.5, crease: 30 });
    // webs tying each pipe into the yoke
    for (const p of pipes) { mt.box(x, (p.y + (p.y > 0 ? ytp : yb)) / 2, p.z, ft * 0.35, Math.abs((p.y > 0 ? ytp : yb) - p.y) / 2, p.r * 0.5, { col: 0.42 }); mt.along([x - ft * 0.7, p.y, p.z], [x + ft * 0.7, p.y, p.z], (len) => mt.revolve([[p.r * 1.16, 0], [p.r * 1.16, len]], 14, { smooth: true, col: 0.38 })); }
    for (const s of [-1, 1]) { mt.box(x, ytp + ft * 0.9, s * (hw - ch) * 0.6, ft * 0.5, ft * 0.5, ft * 0.5, { b: ft * 0.1, col: 0.4 }); gl.box(x, ytp + ft * 1.55, s * (hw - ch) * 0.6, ft * 0.28, ft * 0.16, ft * 0.28, { col: GRD, g0: 1, top: 1, bot: 1 }); }
    // fin plates top and bottom
    mt.at(rotX(PI / 2), () => { mt.prism([[x - ft * 2.4, -ytp + 0.1], [x + ft * 2.4, -ytp + 0.1], [x + ft * 0.6, -(ytp + ft * 2.2)], [x - ft * 0.6, -(ytp + ft * 2.2)]], -ft * 0.22, ft * 0.22, { col: 0.55, g0: 1, top: 1, bot: 1 }); mt.prism([[x - ft * 2.4, -yb - 0.1], [x + ft * 2.4, -yb - 0.1], [x + ft * 0.6, -(yb - ft * 2.2)], [x - ft * 0.6, -(yb - ft * 2.2)]], -ft * 0.22, ft * 0.22, { col: 0.5, g0: 1, top: 1, bot: 1 }); });
  }
  // secondary conduits: thin lines hugging the bundle, one with an expansion loop
  const thin = Math.max(0.55, r0 * 0.13);
  for (let q = 0; q < 2; q++) {
    const z = (q ? -1 : 1) * (zMax * 0.55), y = q ? yb + thin * 1.2 : ytp - thin * 1.2 + (count === 1 ? 0 : -r0 * 0.1), path = [], lx = rng.range(-0.3, 0.3) * S, lh = r0 * rng.range(1.2, 1.9), lw = r0 * 1.6, dir = q ? -1 : 1;
    const add = (x, dy) => path.push([x, y + dir * dy, z]);
    add(-L, 0); add(lx - lw - thin * 2, 0);
    for (let s = 0; s <= 4; s++) { const a = s / 4 * PI / 2; add(lx - lw - thin * 2 + Math.sin(a) * thin * 2, (1 - Math.cos(a)) * thin * 2); }
    add(lx - lw, lh - thin * 2);
    for (let s = 0; s <= 4; s++) { const a = s / 4 * PI / 2; add(lx - lw + (1 - Math.cos(a)) * thin * 2, lh - thin * 2 + Math.sin(a) * thin * 2); }
    add(lx + lw - thin * 2, lh);
    for (let s = 0; s <= 4; s++) { const a = s / 4 * PI / 2; add(lx + lw - thin * 2 + Math.sin(a) * thin * 2, lh - (1 - Math.cos(a)) * thin * 2); }
    add(lx + lw, thin * 2);
    for (let s = 0; s <= 4; s++) { const a = s / 4 * PI / 2; add(lx + lw + (1 - Math.cos(a)) * thin * 2, thin * 2 - Math.sin(a) * thin * 2); }
    add(L, 0);
    mt.tube(path, thin, 8, { col: q ? 0.74 : 0.5, side: [0, 0, 1] });
    for (const xx of [lx - lw, lx + lw]) mt.box(xx, y + dir * lh * 0.5, z, thin * 1.5, thin * 0.5, thin * 1.5, { col: 0.4 });
  }
  // valve station on the main pipe: body, bonnet, actuator wheel
  { const p = pipes[0], vx = rng.range(-0.25, 0.25) * S, up = p.y >= 0 || count === 1 ? 1 : -1;
    mt.at(trs(vx, p.y, p.z), () => {
      mt.box(0, 0, 0, p.r * 0.9, p.r * 1.3, p.r * 1.3, { b: p.r * 0.14, cv: p.r * 0.3, col: 0.46 });
      mt.cyl([0, up * p.r * 1.2, 0], [0, up * p.r * 2.5, 0], p.r * 0.5, 10, { col: 0.6, b: p.r * 0.06 });
      mt.cyl([0, up * p.r * 2.5, 0], [0, up * p.r * 2.75, 0], p.r * 0.72, 10, { col: 0.42, b: p.r * 0.05 });
      mt.at(trs(0, up * p.r * 3.05, 0, PI / 2, 0, 0), () => { mt.ring([[p.r * 0.86, -p.r * 0.07], [p.r * 1.0, -p.r * 0.07], [p.r * 1.0, p.r * 0.07], [p.r * 0.86, p.r * 0.07]], 0, TAU, 16, { col: 0.72 }); for (let k = 0; k < 3; k++) { const a = k * PI / 3; mt.beam([Math.cos(a) * p.r * 0.9, Math.sin(a) * p.r * 0.9, 0], [-Math.cos(a) * p.r * 0.9, -Math.sin(a) * p.r * 0.9, 0], p.r * 0.1, p.r * 0.1, { up: [0, 0, 1], col: 0.6 }); } });
      mt.cyl([0, up * p.r * 2.75, 0], [0, up * p.r * 3.1, 0], p.r * 0.14, 6, { col: 0.5 });
    });
    gl.box(vx, p.y, p.z + p.r * 1.3 + 0.08, p.r * 0.3, p.r * 0.5, 0.04, { col: GAM, g0: 1, top: 1, bot: 1 }); }
  // bulkhead collars at the trench walls
  for (const s of [-1, 1]) mt.at(trs(s * (S / 2 + 7), (yb + ytp) / 2, 0, 0, 0, -PI / 2), () => { mt.prism(crect((ytp - yb) / 2 + 2.2, hw + 2.2, ch * 0.9 + 1), -7, 7, { b: 0.6, col: 0.48, sub: 9 }); mt.prism(crect((ytp - yb) / 2 + 1.0, hw + 1.0, ch * 0.9 + 0.5), -8.2 * 1, -7, { b: 0.3, col: 0.62 }); mt.prism(crect((ytp - yb) / 2 + 1.0, hw + 1.0, ch * 0.9 + 0.5), 7, 8.2, { b: 0.3, col: 0.62 }); });
  return makeParts({ metal: mt.build(mbMetal(sx, { rust: 0.04 })), 'glow:deco': gl.build(null, true) },
    { openings: [], band: { yMin: yb - ft * 2.3, yMax: ytp + Math.max(ft * 2.3, r0 * 2.2), zHalf: hw + ft }, halfSpan: L, groundY: -60, fly: [0, yb - 22] });
}

// ═════════════════════════════════════════════════════════════ skyBridge
// NEON CITY enclosed pedestrian bridge between towers. Spans X (centred), flight along Z (over or
// under it). y = opts.height (default 0) is the walkway FLOOR: box girder hangs to -0.34·deck,
// glazed tube + roof rise to +0.82·deck (roof plant / masts to ≈ +1.5·deck), 1–2 sign pods hang
// to ≈ -1.45·deck. `deck` = width along Z. Sockets start at |x| = span/2 - 0.6·deck and continue
// to ±(span/2 + 14); knee braces run down to y ≈ -1.6·deck at the tower face. opts.color (hex) =
// edge strips / sign colour. info.band = vertical extent to avoid; no fly-through opening.
export function skyBridge(opts = {}) {
  const { span = 180, height = 0, deck = 10, seed = 1, color } = opts;
  const S = span, d = deck, rng = new RNG(seed * 3413 + 7), sx = new Simplex(seed * 107 + 9), mt = new MB(), gl = new MB();
  const col = hexCol(color ?? 0xff2a8c, 1.9), col2 = [col[1], col[2], col[0]], L = S / 2 + 14, hw = d / 2, yB = -0.34 * d, yW = 0.6 * d, yR = 0.82 * d, u = d / 10;
  const GLASS = [0.15, 0.2, 0.27];
  const exX = (mb, prof, x0, x1, o = {}) => { const n = Math.max(1, Math.round(Math.abs(x1 - x0) / (o.step ?? 1e9))), path = []; for (let i = 0; i <= n; i++) path.push([lerp(x0, x1, i / n), 0, 0]); mb.sweep(path, prof.map(([z, y]) => [z, -y]), { side: [0, 0, 1], crease: 30, ...o }); };
  const nb = Math.max(4, Math.round(S / (0.72 * d))), bl = S / nb, xs = S / 2 - 0.6 * d;
  // floor girder, glazing box, roof
  exX(mt, [[-hw, 0.2 * u], [-hw, yB * 0.45], [-hw * 0.62, yB], [hw * 0.62, yB], [hw, yB * 0.45], [hw, 0.2 * u]], -L, L, { step: bl * 2, col: (k) => 0.5 + 0.1 * (k & 1) });
  exX(mt, [[-hw * 0.93, 0], [-hw * 0.93, yW], [hw * 0.93, yW], [hw * 0.93, 0]], -L, L, { step: bl * 2, col: GLASS });
  exX(mt, [[-hw * 1.04, yW - 0.45 * u], [-hw * 1.04, yW], [-hw * 0.6, yR], [hw * 0.6, yR], [hw * 1.04, yW], [hw * 1.04, yW - 0.45 * u]], -L, L, { step: bl * 2, col: (k) => 0.56 + 0.1 * ((k + 1) & 1) });
  for (const s of [-1, 1]) for (const y of [0.05 * u, yW - 0.3 * u]) mt.beam([-xs, y, s * (hw + 0.1 * u)], [xs, y, s * (hw + 0.1 * u)], 0.7 * u, 0.7 * u, { cv: 0.15 * u, col: 0.62, sub: bl * 2 });
  // portal hoops + Warren diagonals + lit windows + edge strips
  for (let i = 0; i <= nb; i++) {
    const x = -S / 2 + i * bl, major = i % 4 === 0, t = (major ? 0.5 : 0.3) * u, o = (major ? 0.55 : 0.32) * u;
    if (Math.abs(x) < xs + 0.1) {
      const loop = [[hw + o, yB * 0.4], [hw + o, yW], [hw * 0.62, yR + o], [-hw * 0.62, yR + o], [-hw - o, yW], [-hw - o, yB * 0.4], [-hw * 0.6, yB - o], [hw * 0.6, yB - o]];
      mt.sweep(loop.map(([z, y]) => [x, y, z]), crect(t, (major ? 0.36 : 0.26) * u), { closed: true, side: [1, 0, 0], col: major ? 0.7 : 0.6, crease: 30 });
      if (major) { mt.box(x, yR + 0.9 * u, 0, 0.5 * u, 0.7 * u, hw * 0.5, { b: 0.15 * u, col: 0.5 }); gl.quadH([x - 0.5 * u, yB - o - 0.05, -0.5 * u], [x + 0.5 * u, yB - o - 0.05, -0.5 * u], [x + 0.5 * u, yB - o - 0.05, 0.5 * u], [x - 0.5 * u, yB - o - 0.05, 0.5 * u], [0, -1, 0], GWH); }
    }
    if (i === nb) break;
    const xa = x, xb = x + bl; if (xa < -xs - 0.1 || xb > xs + 0.1) continue;
    for (const s of [-1, 1]) {
      const z = s * (hw + 0.12 * u), up = i & 1;
      mt.beam([xa + 0.3 * u, up ? yW - 0.5 * u : 0.4 * u, z], [xb - 0.3 * u, up ? 0.4 * u : yW - 0.5 * u, z], 0.5 * u, 0.5 * u, { up: [0, 0, 1], col: 0.66 });
      // windows: two lit bands behind the truss, some dark
      const zw = s * (hw * 0.93 + 0.05), lit = hash3(i, s + 2, 1, seed);
      if (lit > 0.22) { const k = 0.35 + 0.65 * hash3(i, s + 2, 2, seed), wc = lit > 0.8 ? cmul([0.6, 0.9, 1.2], k) : cmul([1.25, 0.95, 0.55], k); gl.quadH([xa + 0.5 * u, 0.2 * d, zw], [xb - 0.5 * u, 0.2 * d, zw], [xb - 0.5 * u, 0.44 * d, zw], [xa + 0.5 * u, 0.44 * d, zw], [0, 0, s], wc); }
      if (hash3(i, s + 2, 3, seed) > 0.5) gl.quadH([xa + 0.5 * u, 0.05 * d, zw], [xb - 0.5 * u, 0.05 * d, zw], [xb - 0.5 * u, 0.09 * d, zw], [xa + 0.5 * u, 0.09 * d, zw], [0, 0, s], cmul(col2, 0.5));
      // neon edge strips: girder flank + soffit edge
      const ze = s * (hw + 0.06);
      gl.quadH([xa + 0.4 * u, yB * 0.45 + 0.02 * d, ze], [xb - 0.4 * u, yB * 0.45 + 0.02 * d, ze], [xb - 0.4 * u, yB * 0.45 + 0.085 * d, ze], [xa + 0.4 * u, yB * 0.45 + 0.085 * d, ze], [0, 0, s], col);
      gl.quadH([xa + 0.4 * u, yB - 0.05, s * hw * 0.44], [xb - 0.4 * u, yB - 0.05, s * hw * 0.44], [xb - 0.4 * u, yB - 0.05, s * hw * 0.58], [xa + 0.4 * u, yB - 0.05, s * hw * 0.58], [0, -1, 0], col);
      gl.quadH([xa + 0.4 * u, yW + 0.02, s * (hw * 1.04 + 0.05)], [xb - 0.4 * u, yW + 0.02, s * (hw * 1.04 + 0.05)], [xb - 0.4 * u, yW - 0.4 * u, s * (hw * 1.04 + 0.05)], [xa + 0.4 * u, yW - 0.4 * u, s * (hw * 1.04 + 0.05)], [0, 0, s], cmul(col2, 0.7));
    }
  }
  // roof plant: service modules, trunk duct, masts
  for (let i = 0; i < Math.round(S / 16); i++) {
    const x = rng.range(-xs + 3 * u, xs - 3 * u), hx = rng.range(1.2, 3.4) * u, hy = rng.range(0.4, 1.3) * u, hz = rng.range(0.8, hw * 0.5 / u) * u, z = rng.range(-0.25, 0.25) * hw;
    mt.box(x, yR + hy, z, hx, hy, hz, { b: 0.18 * u, cv: 0.25 * u, col: rng.range(0.42, 0.68) });
    if (rng.chance(0.4)) mt.cyl([x, yR + 2 * hy, z], [x, yR + 2 * hy + 0.5 * u, z], Math.min(hx, hz) * 0.6, 8, { col: 0.36 });
  }
  mt.cyl([-xs, yR + 0.45 * u, -hw * 0.42], [xs, yR + 0.45 * u, -hw * 0.42], 0.42 * u, 8, { col: 0.6 });
  for (const f of [-0.31, 0.24]) { const x = f * S, top = yR + rng.range(4, 7) * u; mt.cyl([x, yR, hw * 0.3], [x, top, hw * 0.3], 0.3 * u, 6, { col: 0.6, taper: 0.5 }); gl.box(x, top + 0.25 * u, hw * 0.3, 0.25 * u, 0.25 * u, 0.25 * u, { col: GRD, g0: 1, top: 1, bot: 1 }); }
  // hanging sign pods (face the flight line)
  const pods = rng.chance(0.6) ? [rng.range(-0.3, -0.1), rng.range(0.12, 0.32)] : [rng.range(-0.25, 0.25)];
  let low = yB - 0.4 * u;
  for (const f of pods) {
    const x = f * S, pw = rng.range(1.2, 1.9) * d, ph = rng.range(0.5, 0.7) * d, yt = yB - 0.45 * d, yc = yt - ph / 2, pc = rng.chance(0.5) ? col : col2;
    low = Math.min(low, yt - ph - 0.3 * u);
    for (const s of [-1, 1]) mt.box(x + s * pw * 0.36, (yB + yt) / 2, 0, 0.3 * u, (yB - yt) / 2 + 0.2 * u, 0.3 * u, { col: 0.5 });
    mt.box(x, yc, 0, pw / 2, ph / 2, 0.4 * u, { b: 0.15 * u, cv: 0.3 * u, col: 0.26 });
    for (const s of [-1, 1]) {
      const z = s * (0.4 * u + 0.06), n = 5 + (rng.next() * 4 | 0), cw = (pw - 1.2 * u) / n;
      for (let q = 0; q < n; q++) { const hh = ph * (0.2 + 0.6 * hash3(q, i32(x), 5, seed)) * 0.5; if (hash3(q, i32(x), 6, seed) < 0.18) continue; gl.quadH([x - pw / 2 + 0.6 * u + q * cw + cw * 0.12, yc - ph * 0.36, z], [x - pw / 2 + 0.6 * u + (q + 1) * cw - cw * 0.12, yc - ph * 0.36, z], [x - pw / 2 + 0.6 * u + (q + 1) * cw - cw * 0.12, yc - ph * 0.36 + hh * 2 * 0.72, z], [x - pw / 2 + 0.6 * u + q * cw + cw * 0.12, yc - ph * 0.36 + hh * 2 * 0.72, z], [0, 0, s], pc); }
      gl.quadH([x - pw / 2 + 0.6 * u, yc + ph * 0.34, z], [x + pw / 2 - 0.6 * u, yc + ph * 0.34, z], [x + pw / 2 - 0.6 * u, yc + ph * 0.42, z], [x - pw / 2 + 0.6 * u, yc + ph * 0.42, z], [0, 0, s], GWH);
    }
  }
  // end sockets burying into the towers + knee braces
  const oct = (hz, y0, y1, c) => [[-hz, y0 + c], [-hz + c, y0], [hz - c, y0], [hz, y0 + c], [hz, y1 - c], [hz - c, y1], [-hz + c, y1], [-hz, y1 - c]];
  for (const s of [-1, 1]) {
    exX(mt, oct(hw + 1.5 * u, yB - 1.5 * u, yR + 1.5 * u, 1.6 * u), s * xs, s * L, { col: 0.5, step: 6 * u });
    exX(mt, oct(hw + 2.3 * u, yB - 2.3 * u, yR + 2.3 * u, 2.0 * u), s * (xs + 0.25 * d), s * (xs + 0.42 * d), { col: 0.66 });
    exX(mt, oct(hw + 2.6 * u, yB - 2.6 * u, yR + 2.6 * u, 2.2 * u), s * (S / 2 - 0.05 * d), s * L, { col: 0.44, step: 6 * u });
    for (const sz of [-1, 1]) {
      mt.beam([s * (xs - 1.5 * d), yB * 0.8, sz * hw * 0.72], [s * (S / 2 + 2), yB - 1.25 * d, sz * hw * 0.72], 0.9 * u, 0.9 * u, { cv: 0.2 * u, col: 0.56 });
      mt.box(s * (xs - 1.5 * d), yB * 0.85, sz * hw * 0.72, 0.9 * u, 0.6 * u, 0.7 * u, { b: 0.15 * u, col: 0.42 });
      for (let q = 0; q < 3; q++) { const x0 = s * (xs + 0.55 * d + q * 0.5 * u * 2.4), z = sz * (hw + 1.5 * u + 0.06); if (Math.abs(x0) > S / 2 - 0.8 * u) continue; gl.quadH([x0 - 0.3 * u, yB * 0.2, z], [x0 + 0.3 * u, yB * 0.2, z], [x0 + 0.3 * u, yW * 0.9, z], [x0 - 0.3 * u, yW * 0.9, z], [0, 0, sz], q === 1 ? col2 : col); }
    }
  }
  const gm = mt.build(mbMetal(sx, { rust: 0.03 })), gg = gl.build(null, true);
  if (height) for (const g of [gm, gg]) if (g) g.translate(0, height, 0);
  return makeParts({ metal: gm, 'glow:deco': gg }, { openings: [], band: { yMin: height + low, yMax: height + yR + 7.5 * u, zHalf: hw + 3 * u }, floorY: height, halfSpan: L, groundY: height - 70, fly: [0, height + low - 20] });
}
const i32 = (v) => Math.round(v * 16) | 0;

// ═════════════════════════════════════════════════════════════ holoSign
// NEON CITY billboard: a V-shaped (prow) hoarding so it reads from both approach directions.
// Local frame: mounts on a wall BEHIND it (−Z). Width along X (centred), two panels run from
// (±width/2, z=0) to the apex mast at (0, z=0.26·width); y=0 = panel centre (the level places it
// at altitude). Wall struts reach back to z = -20 (8 m stand-off + 12 m to bury). Frame, backing
// and mast are solid 'metal'; all glyph blocks are non-colliding 'glow'. opts.color = main hue.
export function holoSign(opts = {}) {
  const { width = 60, height = 34, seed = 1, color } = opts;
  const W = width, Hh = height, rng = new RNG(seed * 4177 + 3), sx = new Simplex(seed * 109 + 3), mt = new MB(), gl = new MB();
  const col = hexCol(color ?? 0x18e0ff, 1.9), col2 = [col[1], col[2], col[0]], apex = 0.26 * W, pl = Math.hypot(W / 2, apex), u = clamp(Hh / 34, 0.7, 1.6), zBack = -20;
  for (const sg of [-1, 1]) {
    const dx = -sg * W / 2 / pl, dz = apex / pl, nx = sg * apex / pl, nz = W / 2 / pl;
    const M = M4().set(dx, 0, nx, sg * W / 2, 0, 1, 0, 0, dz, 0, nz, 0, 0, 0, 0, 1);
    mt.push(M); gl.push(M);
    // backing slab, frame, back lattice
    mt.box(pl / 2, 0, -0.5 * u, pl / 2 - 0.5 * u, Hh / 2 - 0.5 * u, 0.3 * u, { col: 0.2, sub: 12 * u });
    for (const s of [-1, 1]) mt.box(pl / 2, s * (Hh / 2 - 0.5 * u), -0.1 * u, pl / 2, 0.8 * u, 0.9 * u, { b: 0.22 * u, col: 0.52, sub: 12 * u });
    for (const xx of [0.8 * u, pl - 0.8 * u]) mt.box(xx, 0, -0.1 * u, 0.8 * u, Hh / 2 - 1.2 * u, 0.9 * u, { cv: 0.22 * u, col: 0.46 });
    const ng = Math.max(3, Math.round(pl / (9 * u)));
    for (let q = 0; q <= ng; q++) { const xx = lerp(1.2 * u, pl - 1.2 * u, q / ng); mt.box(xx, 0, -1.6 * u, 0.35 * u, Hh / 2 - 0.4 * u, 0.9 * u, { col: 0.4 }); if (q < ng) { const xn = lerp(1.2 * u, pl - 1.2 * u, (q + 1) / ng); mt.beam([xx, (q & 1 ? 1 : -1) * (Hh / 2 - 1.5 * u), -2.1 * u], [xn, (q & 1 ? -1 : 1) * (Hh / 2 - 1.5 * u), -2.1 * u], 0.5 * u, 0.5 * u, { up: [0, 0, 1], col: 0.36 }); } }
    for (const yy of [-Hh * 0.28, Hh * 0.28]) mt.box(pl / 2, yy, -2.2 * u, pl / 2 - 0.6 * u, 0.4 * u, 0.4 * u, { col: 0.42 });
    // catwalk + brackets, gooseneck lamps
    mt.box(pl / 2, -Hh / 2 - 0.6 * u, 1.3 * u, pl / 2 - 1 * u, 0.2 * u, 1.3 * u, { col: 0.4, sub: 12 * u });
    for (let q = 0; q <= ng; q++) { const xx = lerp(1.5 * u, pl - 1.5 * u, q / ng); mt.beam([xx, -Hh / 2 - 2.4 * u, 0.2 * u], [xx, -Hh / 2 - 0.7 * u, 2.4 * u], 0.3 * u, 0.3 * u, { col: 0.36 }); mt.beam([xx, Hh / 2 + 0.3 * u, 0], [xx, Hh / 2 + 1.6 * u, 2.2 * u], 0.3 * u, 0.3 * u, { col: 0.4 }); mt.box(xx, Hh / 2 + 1.6 * u, 2.5 * u, 0.7 * u, 0.25 * u, 0.5 * u, { col: 0.3 }); gl.quadH([xx - 0.5 * u, Hh / 2 + 1.33 * u, 2.1 * u], [xx + 0.5 * u, Hh / 2 + 1.33 * u, 2.1 * u], [xx + 0.5 * u, Hh / 2 + 1.33 * u, 2.9 * u], [xx - 0.5 * u, Hh / 2 + 1.33 * u, 2.9 * u], [0, -1, 0], GWH); }
    // ── screen: dim wash + abstract glyph blocks
    const zg = 0.02, Q = (x0, y0, x1, y1, c) => gl.quadH([x0, y0, zg + 0.1], [x1, y0, zg + 0.1], [x1, y1, zg + 0.1], [x0, y1, zg + 0.1], [0, 0, 1], c);
    gl.quadH([1.7 * u, -Hh / 2 + 1.4 * u, zg], [pl - 1.7 * u, -Hh / 2 + 1.4 * u, zg], [pl - 1.7 * u, Hh / 2 - 1.4 * u, zg], [1.7 * u, Hh / 2 - 1.4 * u, zg], [0, 0, 1], cmul(col, 0.05));
    const x0 = 3 * u, x1 = pl - 3 * u, yT = Hh / 2 - 3 * u, yBm = -Hh / 2 + 3 * u, gh = (yT - yBm) * 0.56, cell = gh / 5, ps = sg > 0 ? 0 : 50;
    // side column: stacked icons
    const iw = cell * 1.6; let iy = yT;
    for (let q = 0; q < 3; q++) { const kind = (rng.next() * 3) | 0, ya = iy - iw, t = iw * 0.18; if (kind === 0) Q(x0, ya, x0 + iw, iy, GWH); else if (kind === 1) { Q(x0, ya, x0 + iw, ya + t, GWH); Q(x0, iy - t, x0 + iw, iy, GWH); Q(x0, ya + t, x0 + t, iy - t, GWH); Q(x0 + iw - t, ya + t, x0 + iw, iy - t, GWH); } else { Q(x0, ya, x0 + iw, ya + t, GWH); Q(x0 + iw * 0.41, ya + t, x0 + iw * 0.59, iy, GWH); } iy = ya - iw * 0.35; }
    // glyph row: 3×5 block characters
    const gx0 = x0 + iw + cell * 1.2, nch = Math.max(2, Math.floor((x1 - gx0 + cell) / (cell * 4)));
    for (let c = 0; c < nch; c++) {
      const bits = []; let cnt = 0;
      for (let b = 0; b < 15; b++) { const on = hash3(c + ps, b, 11, seed) < 0.62 || (b % 3 === ((c + (seed | 0)) % 3) && hash3(c + ps, b, 12, seed) < 0.9); bits.push(on); cnt += on ? 1 : 0; }
      for (let r = 0; r < 5; r++) { let run = -1; for (let cc = 0; cc <= 3; cc++) { const on = cc < 3 && bits[r * 3 + cc]; if (on && run < 0) run = cc; if (!on && run >= 0) { Q(gx0 + (c * 4 + run) * cell + cell * 0.06, yT - (r + 1) * cell + cell * 0.08, gx0 + (c * 4 + cc) * cell - cell * 0.06, yT - r * cell - cell * 0.08, col); run = -1; } } }
    }
    // segmented bar + ticks + underline
    const by = yT - gh - cell * 0.9, nseg = Math.max(6, Math.round((x1 - x0) / (cell * 1.3))), sw = (x1 - x0) / nseg, fill = 0.35 + 0.5 * rng.next();
    for (let q = 0; q < nseg; q++) { const on = q / nseg < fill; Q(x0 + q * sw + sw * 0.1, by - cell * 0.85, x0 + (q + 1) * sw - sw * 0.1, by, on ? col2 : cmul(col2, 0.16)); }
    const ty = by - cell * 1.5;
    for (let q = 0; q < nseg * 2; q++) { const hh = cell * (0.25 + 0.75 * hash3(q, ps, 14, seed)); if (hash3(q, ps, 15, seed) < 0.25) continue; Q(x0 + q * sw / 2 + sw * 0.08, ty - hh, x0 + (q + 1) * sw / 2 - sw * 0.08, ty, cmul(GWH, 0.85)); }
    Q(x0, yBm, x1, yBm + cell * 0.22, col); Q(x1 - cell * 3, yBm + cell * 0.5, x1, yBm + cell * 1.1, col2);
    mt.pop(); gl.pop();
    // wall struts for this side
    for (const yy of [-Hh * 0.3, Hh * 0.3]) { const xa = sg * W * 0.44, za = apex * 0.12 - 1.5 * u; mt.beam([xa, yy, za], [xa, yy, zBack], 1.1 * u, 1.1 * u, { cv: 0.25 * u, col: 0.46, sub: 10 }); mt.box(xa, yy, za - 0.5 * u, 1.1 * u, 1.1 * u, 0.9 * u, { b: 0.2 * u, col: 0.36 }); }
    mt.beam([sg * W * 0.44, -Hh * 0.3, -1 * u], [sg * W * 0.44, Hh * 0.3, zBack + 12], 0.6 * u, 0.6 * u, { col: 0.4 });
    mt.beam([sg * W * 0.44, Hh * 0.3, -1 * u], [sg * W * 0.44, -Hh * 0.3, zBack + 12], 0.6 * u, 0.6 * u, { col: 0.4 });
    mt.beam([sg * W * 0.2, 0, apex * 0.55], [sg * W * 0.2, 0, zBack], 0.9 * u, 0.9 * u, { cv: 0.2 * u, col: 0.44, sub: 10 });
  }
  mt.beam([-W * 0.44, Hh * 0.3, zBack + 14], [W * 0.44, Hh * 0.3, zBack + 14], 0.7 * u, 0.7 * u, { col: 0.42, sub: 12 }); mt.beam([-W * 0.44, -Hh * 0.3, zBack + 14], [W * 0.44, -Hh * 0.3, zBack + 14], 0.7 * u, 0.7 * u, { col: 0.42, sub: 12 });
  // apex mast with collars and beacon
  const mz = apex + 0.5 * u, mTop = Hh / 2 + 9 * u, mBot = -Hh / 2 - 6 * u;
  mt.revolve([[1.0 * u, mBot], [1.25 * u, mBot + 1 * u], [1.25 * u, -Hh / 2], [1.5 * u, -Hh / 2], [1.5 * u, -Hh / 2 + 1 * u], [1.2 * u, -Hh / 2 + 1 * u], [1.2 * u, Hh / 2 - 1 * u], [1.5 * u, Hh / 2 - 1 * u], [1.5 * u, Hh / 2], [1.0 * u, Hh / 2 + 0.6 * u], [0.5 * u, mTop - 1 * u], [0.5 * u, mTop]], 8, { cz: mz, col: (j) => 0.5 + 0.12 * (j % 3 === 0 ? 1 : 0) });
  gl.revolve([[0, mTop + 0.2 * u], [0.7 * u, mTop + 0.9 * u], [0, mTop + 1.6 * u]], 6, { cz: mz, col: GRD });
  for (const yy of [-Hh * 0.25, 0, Hh * 0.25]) gl.revolve([[1.27 * u, yy - 0.2 * u], [1.27 * u, yy + 0.2 * u]], 8, { cz: mz, col: col2, cap0: false, cap1: false });
  mt.beam([0, 0, mz - 1 * u], [0, 0, zBack], 1.0 * u, 1.0 * u, { cv: 0.2 * u, col: 0.44, sub: 10 });
  return makeParts({ metal: mt.build(mbMetal(sx, { rust: 0.05 })), 'glow:deco': gl.build(null, true) },
    { openings: [], band: { yMin: mBot, yMax: mTop + 2 * u }, extent: { halfWidth: W / 2, zMin: zBack, zMax: mz + 1.6 * u }, groundY: -Hh / 2 - 50, fly: [0, -Hh / 2 - 24] });
}

// ═════════════════════════════════════════════════════════════ ruinTower
// Octagonal megalith tower. Axis = Y through the origin, y=0 ground; plinth continues to
// y = -max(0.2·height, 15). Stages: stepped plinth + battered skirt (corner radius 1.75·radius
// at the ground), quoined shaft with string courses and framed window slits, corbelled gallery
// at 0.7·height, hollow upper stage whose crown is broken down on one side (`ruin` 0..1), relay
// mast inside. The collapse faces info.breach = [dx, 0, dz]; rubble spreads to ≈ 3.3·radius there.
export function ruinTower(opts = {}) {
  const { height = 120, radius = 14, ruin = 0.5, seed = 1 } = opts;
  const H = height, R = radius, rng = new RNG(seed * 3571 + 9), sx = new Simplex(seed * 61 + 8), st = new MB(), mt = new MB(), gl = new MB();
  const N = 8, bury = Math.max(0.2 * H, 15), ph = rng.range(0, TAU), base = 0.92, u = R / 14, da = TAU / N, c8 = Math.cos(PI / N);
  const yS = 0.15 * H, yG = 0.7 * H, ch = clamp(H / 36, 2.8, 3.8), thc = rng.range(0, TAU), bw = 0.5 + ruin * 0.9;
  const angd = (a, b) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
  const Rat = (y) => R * (1 - 0.1 * clamp((y - yS) / (yG - yS), 0, 1));
  const tone = (i, j, k = 1) => stoneCol(base * k * (0.86 + 0.12 * hash3(i, j, 1, seed)), hash3(i, j, 2, seed) - 0.5);
  const dirOf = (a) => [Math.cos(a), 0, -Math.sin(a)];
  // ── plinth, battered skirt, string course, shaft
  st.prism(ngon(N, R * 1.75, ph), -bury, 0.03 * H, { taper: 0.98, col: tone(0, 90, 0.95), b1: 0.5 * u, sub: 8 * u, cap0: false });
  st.prism(ngon(N, R * 1.6, ph), 0.03 * H, yS, { taper: 1.1 / 1.6, col: tone(1, 90), b1: 0.4 * u, sub: 7 * u, g0: 0.8, cap0: false });
  st.prism(ngon(N, R * 1.18, ph), yS - 0.3 * u, yS + 2.2 * u, { col: tone(2, 90, 1.06), b: 0.45 * u });
  st.prism(ngon(N, R, ph), yS + 2.2 * u, yG, { taper: 0.9, col: stoneCol(base * 0.93), sub: 7 * u, cap0: false, cap1: false, g0: 0.94 });
  for (const f of [0.36, 0.54]) { const y = f * H; st.prism(ngon(N, Rat(y) + 0.75 * u, ph), y - 1.0 * u, y + 1.0 * u, { col: tone(3, f * 100 | 0, 1.05), b: 0.35 * u }); }
  // ── quoins: long / short megablocks wrapping every corner
  const d1 = [Math.cos(PI / 2 + PI / N), Math.sin(PI / 2 + PI / N)], n1 = [Math.cos(PI / N), Math.sin(PI / N)], qh = 2 * ch, nq = Math.floor((yG - 6.5 * u - (yS + 2.2 * u)) / qh);
  for (let k = 0; k < N; k++) for (let j = 0; j < nq; j++) {
    const y0 = yS + 2.2 * u + j * qh, r = Rat(y0 + qh / 2), Lq = ((j + k) & 1 ? 1.9 : 3.3) * u, p = 0.38 * u, dp = 0.7 * u;
    const A = (sg, off) => [r + d1[0] * Lq + n1[0] * off, sg * (d1[1] * Lq + n1[1] * off)];
    st.at(rotY(ph + k * da), () => st.prism([A(1, p), [r + p / c8, 0], A(-1, p), A(-1, -dp), [r - dp / c8, 0], A(1, -dp)], y0 + 0.08 * u, y0 + qh - 0.08 * u, { b: 0.22 * u, col: tone(k, j, 1.02), g0: 0.93 }));
  }
  // ── window slits with megalithic surrounds
  const slit = (k, y, h, w, rr) => st.at(rotY(ph + (k + 0.5) * da), () => {
    const ap = rr * c8, c = tone(k, y | 0, 1.03);
    st.quadH([ap + 0.05, y - h / 2, -w / 2], [ap + 0.05, y - h / 2, w / 2], [ap + 0.05, y + h / 2, w / 2], [ap + 0.05, y + h / 2, -w / 2], [1, 0, 0], 0.1);
    for (const s of [-1, 1]) st.box(ap + 0.1 * u, y, s * (w / 2 + 0.6 * u), 0.55 * u, h / 2 + 0.3 * u, 0.6 * u, { b: 0.15 * u, col: c });
    st.box(ap + 0.2 * u, y + h / 2 + 0.9 * u, 0, 0.7 * u, 0.9 * u, w / 2 + 1.7 * u, { b: 0.2 * u, col: cmul(c, 1.04) });
    st.box(ap + 0.3 * u, y - h / 2 - 0.6 * u, 0, 0.85 * u, 0.6 * u, w / 2 + 1.5 * u, { b: 0.2 * u, col: c, taper: [0.7, 1] });
  });
  for (let q = 0; q < 6; q++) { const y = lerp(yS + 12 * u, yG - 16 * u, (q + rng.range(0.1, 0.9)) / 6); slit((q * 3 + (seed | 0)) % N, y, 7 * u, 1.1 * u, Rat(y)); }
  // ── gallery: corbels, deck wedges, parapet with merlons (gone on the collapsed side)
  const Ru = R * 0.82, apS = Rat(yG) * c8, apG = apS + 3.2 * u, RgO = apG / c8, RgI = Ru * 0.6, yD = yG + 1.6 * u;
  const gone = (a, k = 0.75) => ruin > 0.15 && Math.abs(angd(a, thc)) < bw * k;
  for (let k = 0; k < N; k++) {
    const am = ph + (k + 0.5) * da; if (gone(am)) continue;
    const a0 = ph + k * da, a1 = a0 + da, P = (a, r) => [Math.cos(a) * r, -Math.sin(a) * r], c = tone(k, 70);
    st.prism([P(a0, RgO), P(a1, RgO), P(a1, RgI), P(a0, RgI)], yG, yD, { b: 0.3 * u, col: cmul(c, 1.04) });
    st.at(rotY(am), () => {
      const sl = 2 * apG * Math.tan(PI / N);
      for (const f of [-0.34, 0, 0.34]) { st.box(apS + 0.6 * u, yG - 2.7 * u, f * sl, 0.9 * u, 0.9 * u, 0.6 * u, { col: cmul(c, 0.94), g0: 0.75 }); st.box(apS + 1.2 * u, yG - 0.9 * u, f * sl, 1.5 * u, 0.9 * u, 0.72 * u, { col: c, g0: 0.75, b: 0.12 * u }); }
      st.box(apG - 0.65 * u, yD + 1.1 * u, 0, 0.6 * u, 1.1 * u, sl / 2 - 0.15 * u, { col: c, b1: 0.15 * u, cap0: false });
      for (const f of [-0.3, 0.3]) st.box(apG - 0.65 * u, yD + 2.9 * u, f * sl, 0.62 * u, 0.75 * u, sl * 0.13, { col: cmul(c, 1.03), b1: 0.15 * u });
    });
  }
  // ── metal collar under the gallery + conduit on the face opposite the breach
  { const y = yG - 6 * u; mt.prism(ngon(N, Rat(y) + 0.55 * u, ph), y - 0.7 * u, y + 0.7 * u, { b: 0.2 * u, col: 0.52 });
    for (let k = 0; k < N; k++) { const a = ph + (k + 0.5) * da, ap = (Rat(y) + 0.55 * u) * c8 + 0.06; gl.at(rotY(a), () => gl.quadH([ap, y - 0.25 * u, -1.6 * u], [ap, y - 0.25 * u, 1.6 * u], [ap, y + 0.25 * u, 1.6 * u], [ap, y + 0.25 * u, -1.6 * u], [1, 0, 0], cmul(GCY, 0.8))); }
    let kc = 0, best = -1; for (let k = 0; k < N; k++) { const d = Math.abs(angd(ph + (k + 0.5) * da, thc + PI)); if (best < 0 || d < best) { best = d; kc = k; } }
    const y0 = yS + 3 * u, y1 = y - 0.7 * u, a0p = Rat(y0) * c8, a1p = Rat(y1) * c8;
    for (const m of [mt, gl]) m.push(rotY(ph + (kc + 0.5) * da));
    mt.beam([a0p + 0.15 * u, y0, -2.6 * u], [a1p + 0.15 * u, y1, -2.6 * u], 0.5 * u, 1.3 * u, { up: [0, 0, 1], col: 0.5, sub: 9 });
    gl.quadH([a0p + 0.43 * u, y0 + 1, -2.85 * u], [a0p + 0.43 * u, y0 + 1, -2.35 * u], [a1p + 0.43 * u, y1 - 1, -2.35 * u], [a1p + 0.43 * u, y1 - 1, -2.85 * u], [1, 0, 0], cmul(GCY, 0.7), cmul(GCY, 0.7), GCY, GCY);
    for (const m of [mt, gl]) m.pop(); }
  // ── upper stage: hollow shell with a stepped, collapsed crown
  const NC = 2 * N, th = 0.2 * R, kIn = (Ru - th) / Ru, y0u = yD;
  const cp = []; for (let c = 0; c <= NC; c++) { const k = c >> 1, a0 = ph + k * da, a1 = a0 + da, p0 = [Math.cos(a0) * Ru, -Math.sin(a0) * Ru], p1 = [Math.cos(a1) * Ru, -Math.sin(a1) * Ru]; cp.push(c & 1 ? [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2] : p0); }
  const tops = [];
  for (let c = 0; c < NC; c++) {
    const a = ph + (c + 0.5) * da / 2, dmg = ruin * (0.04 + 0.9 * Math.exp(-Math.pow(angd(a, thc) / bw, 2))) + ruin * 0.14 * (0.5 + 0.5 * sx.noise2(Math.cos(a) * 1.7, Math.sin(a) * 1.7 + 3));
    const t = H - (H - yG) * 1.25 * dmg; tops.push(t >= H - ch * 0.5 ? H : Math.max(y0u, y0u + Math.round((t - y0u) / ch) * ch));
  }
  const O = (c, y) => [cp[c][0], y, cp[c][1]], In = (c, y) => [cp[c][0] * kIn, y, cp[c][1] * kIn];
  for (let c = 0; c < NC; c++) {
    const t = tops[c], mx = (cp[c][0] + cp[c + 1][0]) / 2, mz = (cp[c][1] + cp[c + 1][1]) / 2, out = [mx, 0, mz], inw = [-mx, 0, -mz];
    if (t > y0u + 0.01) {
      for (let y = y0u, r = 0; y < t - 0.01; y += ch, r++) {
        const y1 = Math.min(t, y + ch), cA = tone(c, r + 40, 0.98), cB = cmul(cA, 0.97);
        st.quadH(O(c, y), O(c + 1, y), O(c + 1, y1), O(c, y1), out, cB, cB, cA, cA);
        st.quadH(In(c, y), In(c + 1, y), In(c + 1, y1), In(c, y1), inw, 0.4, 0.4, 0.5, 0.5);
      }
      st.quadH(O(c, t), O(c + 1, t), In(c + 1, t), In(c, t), [0, 1, 0], t >= H ? 0.95 : 0.74);
      if (t >= H) {
        // cornice block + merlon on the intact crown
        const k1 = 1.07, k0 = 0.99, ya = H - 2.3 * ch, yb = H - 1.5 * ch, S2 = (cc, y, k) => [cp[cc][0] * k, y, cp[cc][1] * k];
        st.hexa([S2(c, ya, k0), S2(c + 1, ya, k0), S2(c + 1, ya, k1), S2(c, ya, k1), S2(c, yb, k0), S2(c + 1, yb, k0), S2(c + 1, yb, k1), S2(c, yb, k1)], tone(c, 60, 0.9), tone(c, 60, 1.05));
        if (c & 1) { const L2 = (f, y, k) => [lerp(cp[c][0], cp[c + 1][0], f) * k, y, lerp(cp[c][1], cp[c + 1][1], f) * k]; st.hexa([L2(0.12, H, kIn), L2(0.88, H, kIn), L2(0.88, H, 1.02), L2(0.12, H, 1.02), L2(0.12, H + 1.3 * ch, kIn), L2(0.88, H + 1.3 * ch, kIn), L2(0.88, H + 1.3 * ch, 1.02), L2(0.12, H + 1.3 * ch, 1.02)], tone(c, 61), tone(c, 61, 1.05)); }
      }
    }
    // riser toward the next column
    const n = (c + 1) % NC, tn = tops[n], lo = Math.min(t, tn), hi = Math.max(t, tn);
    if (hi - lo > 0.01) { const nmx = (cp[n][0] + cp[n + 1][0]) / 2, nmz = (cp[n][1] + cp[n + 1][1]) / 2, sgn = t > tn ? 1 : -1; st.quadH(O(c + 1, lo), In(c + 1, lo), In(c + 1, hi), O(c + 1, hi), [(nmx - mx) * sgn, 0, (nmz - mz) * sgn], 0.62, 0.5, 0.6, 0.72); }
  }
  st.prism(cp.slice(0, NC).map((p) => [p[0] * kIn, p[1] * kIn]), y0u - 0.4 * u, y0u + 0.25 * u, { col: 0.5, cap0: false });
  for (let q = 0; q < 4; q++) { const k = (q * 2 + 1 + (seed | 0)) % N, a = ph + (k + 0.5) * da, y = y0u + (H - y0u) * 0.45; if (Math.min(tops[k * 2], tops[k * 2 + 1]) > y + 6 * u) slit(k, y, 6 * u, 1.0 * u, Ru); }
  // relay mast rising out of the broken crown
  { const top = H * (1.13 - 0.3 * ruin * ruin), r = 1.0 * u;
    mt.revolve([[r * 1.6, y0u], [r * 1.6, y0u + 2 * u], [r, y0u + 3 * u], [r * 0.8, lerp(y0u, top, 0.5)], [r * 1.3, lerp(y0u, top, 0.5)], [r * 1.3, lerp(y0u, top, 0.5) + 1.2 * u], [r * 0.75, lerp(y0u, top, 0.5) + 1.2 * u], [r * 0.45, top - 1.5 * u], [r * 0.9, top - 1.5 * u], [r * 0.9, top - 0.6 * u], [r * 0.3, top]], 6, { col: (j) => 0.5 + 0.14 * (j % 3 === 1 ? 1 : 0), phase: ph });
    if (ruin < 0.8) { gl.revolve([[0, top + 0.4 * u], [1.0 * u, top + 1.8 * u], [0, top + 3.6 * u]], 4, { col: GCY, phase: ph }); for (const yy of [lerp(y0u, top, 0.5) + 0.6 * u]) gl.revolve([[r * 1.34, yy - 0.2 * u], [r * 1.34, yy + 0.2 * u]], 6, { col: GCY, phase: ph, cap0: false, cap1: false }); } }
  // ── rubble skirt below the breach
  const nRub = Math.round(10 + ruin * 28), bd = dirOf(thc);
  for (let i = 0; i < nRub; i++) {
    const a = thc + rng.range(-1, 1) * (0.45 + bw * 0.6), dist = R * (1.25 + 2.0 * Math.pow(rng.next(), 1.3)), s = rng.range(0.6, 1.25) * (i < 5 ? 1.7 : 1) * u;
    const pile = Math.max(0, 1 - (dist - R * 1.2) / (R * 1.6)), y = Math.max(0, lerp(0, yS * 0.5, pile * pile) * (dist < R * 1.7 ? 1 : 0.3)) * rng.range(0.4, 1) + s * 0.6;
    st.at(trs(Math.cos(a) * dist, y, -Math.sin(a) * dist, rng.range(-0.5, 0.5), rng.range(0, PI), rng.range(-0.5, 0.5)), () => st.box(0, 0, 0, 2.4 * s, 1.3 * s, 1.6 * s, { b: i < 8 ? 0.22 * s : 0, col: stoneCol(base * rng.range(0.72, 0.92), rng.range(-0.5, 0.5)), g0: 0.8 }));
  }
  return outParts(st, mt, gl, { stone: stoneTint(sx, 0, H), metal: mbMetal(sx, { rust: 0.1 }) }, { openings: [], bury, breach: bd, breachAngle: thc, footprint: R * 1.75, rubbleRadius: R * 3.3, top: H * 1.16, fly: [R * 3.5, H * 0.4] });
}

// ═════════════════════════════════════════════════════════════ obelisk
// Vael monolith. Axis = Y through the origin, y=0 ground; plinth continues to
// y = -max(0.2·height, 15). Three-step plinth (half-width 0.16·height), die block with a metal
// belt, tapering megablock shaft with chipped arrises, metal pyramidion + emitter to y = height
// (+0.06·height glow). Inlaid energy channel and glyph ticks on all four faces.
// `ruin` (0..1, default 0.15) widens the chips; above 0.5 the top segments and cap are gone.
export function obelisk(opts = {}) {
  const { height = 90, ruin = 0.15, seed = 1 } = opts;
  const H = height, bury = Math.max(0.2 * H, 15), rng = new RNG(seed * 389 + 1), sx = new Simplex(seed * 89 + 7), st = new MB(), mt = new MB(), gl = new MB();
  const base = 0.93, u = H / 90, w0 = H * 0.064, w1 = H * 0.036, rot = rng.range(0, PI / 2), R0 = rotY(rot);
  for (const m of [st, mt, gl]) m.push(R0);
  const tone = (q, k = 1) => stoneCol(base * k * (0.87 + 0.12 * hash3(q, 3, 0, seed)), hash3(q, 4, 0, seed) - 0.5);
  // plinth steps + die block with inlaid belt
  const steps = [[2.5, -bury, 0.022 * H], [1.95, 0.022 * H, 0.048 * H], [1.5, 0.048 * H, 0.078 * H]];
  steps.forEach(([k, ya, yb], q) => st.box(0, (ya + yb) / 2, 0, w0 * k, (yb - ya) / 2, w0 * k, { b1: 0.4 * u, cv: 0.5 * u, col: tone(q, 0.95), sub: 8 * u, cap0: false, g0: q ? 0.9 : 0.8 }));
  const yD0 = 0.078 * H, yD1 = 0.15 * H, wd = w0 * 1.16;
  st.box(0, (yD0 + yD1) / 2, 0, wd, (yD1 - yD0) / 2, wd, { b: 0.35 * u, cv: 0.7 * u, col: tone(5), g0: 0.92 });
  mt.box(0, lerp(yD0, yD1, 0.5), 0, wd + 0.12 * u, 0.5 * u, wd + 0.12 * u, { cv: 0.75 * u, col: 0.5, cap0: false, cap1: false });
  st.box(0, yD1 + 0.5 * u, 0, wd * 0.93, 0.5 * u, wd * 0.93, { b: 0.25 * u, cv: 0.5 * u, col: tone(6, 1.05) });
  // shaft megablocks with chipped corners
  const yS = yD1 + 1.0 * u, yT = 0.9 * H, nb = 6, cuts = [0]; for (let b = 1; b < nb; b++) cuts.push(b / nb + rng.range(-0.04, 0.04)); cuts.push(1);
  const keep = ruin > 0.5 ? Math.max(2, nb - Math.round((ruin - 0.35) * 5)) : nb, wAt = (y) => lerp(w0, w1, (y - yS) / (yT - yS));
  let topY = yS;
  for (let b = 0; b < keep; b++) {
    const ya = lerp(yS, yT, cuts[b]) + 0.1 * u, last = b === keep - 1 && keep < nb, yb = last ? lerp(yS, yT, lerp(cuts[b], cuts[b + 1], 0.55)) : lerp(yS, yT, cuts[b + 1]) - 0.1 * u, wa = wAt(ya), wb = wAt(yb);
    const ch = [0, 1, 2, 3].map((q) => (0.3 + (hash3(b, q, 6, seed) < 0.3 + ruin * 0.5 ? 0.6 + 1.6 * hash3(b, q, 7, seed) * (0.6 + ruin) : 0.25 * hash3(b, q, 8, seed))) * u);
    const poly = [[wa, wa - ch[0]], [wa, -wa + ch[1]], [wa - ch[1], -wa], [-wa + ch[2], -wa], [-wa, -wa + ch[2]], [-wa, wa - ch[3]], [-wa + ch[3], wa], [wa - ch[0], wa]];
    const jx = (hash3(b, 2, 0, seed) - 0.5) * 0.3 * u * (1 + ruin * 3), jz = (hash3(b, 3, 1, seed) - 0.5) * 0.3 * u * (1 + ruin * 3);
    st.at(trs(jx, 0, jz, 0, (hash3(b, 1, 0, seed) - 0.5) * 0.03 * (1 + ruin * 3), 0), () => {
      st.prism(poly, ya, yb, { taper: wb / wa, ctr: [0, 0], b: 0.22 * u, col: tone(10 + b), sub: 7 * u, g0: 0.95, top: last ? 0.7 : 1 });
      st.box(0, ya - 0.1 * u, 0, wa - 0.45 * u, 0.12 * u, wa - 0.45 * u, { col: 0.4, cap0: false, cap1: false });
      // energy channel, metal rails and glyph ticks on each face
      for (let f = 0; f < 4; f++) {
        const Rf = rotY(f * PI / 2); st.push(Rf); mt.push(Rf); gl.push(Rf);
        const P = (y, t, o = 0.06 * u) => [lerp(wa, wb, (y - ya) / (yb - ya)) + o, y, t], y0 = ya + 0.8 * u, y1 = yb - 0.8 * u, cw = 0.3 * u;
        gl.quadH(P(y0, -cw), P(y0, cw), P(y1, cw), P(y1, -cw), [1, 0, 0], cmul(GCY, 0.75), cmul(GCY, 0.75), GCY, GCY);
        for (const sd of [-1, 1]) mt.hexa([P(y0, sd * cw * 1.3, -0.05), P(y0, sd * cw * 2.3, -0.05), P(y0, sd * cw * 2.3, 0.14 * u), P(y0, sd * cw * 1.3, 0.14 * u), P(y1, sd * cw * 1.3, -0.05), P(y1, sd * cw * 2.3, -0.05), P(y1, sd * cw * 2.3, 0.14 * u), P(y1, sd * cw * 1.3, 0.14 * u)], 0.5, 0.56);
        const nt = 2 + ((hash3(b, f, 20, seed) * 3) | 0);
        for (let q = 0; q < nt; q++) {
          const y = lerp(y0, y1, (q + 0.3 + 0.5 * hash3(b, f, q + 21, seed)) / nt), sd = hash3(b, f, q + 31, seed) > 0.5 ? 1 : -1, l = wb * (0.25 + 0.35 * hash3(b, f, q + 41, seed)), th = 0.22 * u, t0 = sd * cw * 2.6, t1 = sd * (cw * 2.6 + l);
          gl.quadH(P(y, t0), P(y, t1), P(y + th, t1), P(y + th, t0), [1, 0, 0], cmul(GCY, 0.8));
          if (hash3(b, f, q + 51, seed) > 0.4) { const nsz = 0.55 * u; gl.quadH(P(y - nsz + th / 2, t1), P(y - nsz + th / 2, t1 + sd * nsz * 2), P(y + nsz + th / 2, t1 + sd * nsz * 2), P(y + nsz + th / 2, t1), [1, 0, 0], GCY); }
          else gl.quadH(P(y, t1), P(y, t1 - sd * th), P(y + 1.6 * u, t1 - sd * th), P(y + 1.6 * u, t1), [1, 0, 0], cmul(GCY, 0.8));
        }
        st.pop(); mt.pop(); gl.pop();
      }
    });
    topY = yb;
  }
  // die glyphs: nested squares
  for (let f = 0; f < 4; f++) gl.at(rotY(f * PI / 2), () => { const x = wd + 0.07 * u, yc = lerp(yD0, yD1, 0.5); for (const sd of [-1, 1]) { const tc = sd * wd * 0.5, r = 0.9 * u, t = 0.2 * u; gl.quadH([x, yc + 0.9 * u, tc - r], [x, yc + 0.9 * u, tc + r], [x, yc + 0.9 * u + t, tc + r], [x, yc + 0.9 * u + t, tc - r], [1, 0, 0], cmul(GCY, 0.8)); gl.quadH([x, yc - 0.9 * u - t, tc - r], [x, yc - 0.9 * u - t, tc + r], [x, yc - 0.9 * u, tc + r], [x, yc - 0.9 * u, tc - r], [1, 0, 0], cmul(GCY, 0.8)); } });
  if (keep === nb) {
    mt.box(0, yT + 0.35 * u, 0, w1 * 1.1, 0.45 * u, w1 * 1.1, { b: 0.15 * u, cv: 0.4 * u, col: 0.52 });
    mt.prism(crect(w1 * 1.02, w1 * 1.02, 0.35 * u), yT + 0.8 * u, H, { taper: 0.04, col: 0.68, cap0: false, g0: 0.8 });
    gl.revolve([[0, H + 0.008 * H], [0.014 * H, H + 0.03 * H], [0, H + 0.062 * H]], 4, { col: GCY, phase: PI / 4 });
  }
  for (const m of [st, mt, gl]) m.pop();
  // chips and fallen blocks round the foot
  const nr = Math.round(4 + ruin * 12);
  for (let i = 0; i < nr; i++) { const a = rng.range(0, TAU), dist = w0 * rng.range(2.9, 5), s = rng.range(0.4, 1) * (keep < nb && i < 3 ? 2.2 : 1) * u; st.at(trs(Math.cos(a) * dist, s * 0.7, Math.sin(a) * dist, rng.range(-0.5, 0.5), rng.range(0, PI), rng.range(-0.5, 0.5)), () => st.box(0, 0, 0, 2.2 * s, 1.2 * s, 1.5 * s, { b: 0.2 * s, col: stoneCol(base * rng.range(0.74, 0.92)), g0: 0.8 })); }
  return outParts(st, mt, gl, { stone: stoneTint(sx, 0, H), metal: mbMetal(sx, { rust: 0.06 }) }, { openings: [], bury, footprint: w0 * 2.5, top: keep === nb ? H * 1.062 : topY, fly: [H * 0.4, H * 0.45] });
}

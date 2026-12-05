// [karst] Karst Peaks' sandstone pillars (Zhangjiajie quartz-sandstone columns): procedural meshes, one shared rock shader.
//  - shape: an irregular cross-section (harmonics), deep vertical joints (the fissures that split the columns), bedding
//    partings every 14-30 m (recessed notches with a ledge above, where the shrubs grow), lumps, a flared foot, a rounded
//    brow under a cap of forest.
//  - the Dragon Coil pillar is one helical ribbon (rows follow the road's helix), so the gallery cut into it (a wall at the
//    road's inner edge, a rock ceiling 6 m over the deck, a support ledge under the deck flush with its outer curb) is exact
//    and passes over and under itself; the Hanging Ledge pillar uses the same ribbon with a wall open to the sky.
//  - the field: a few hundred pillars in the valleys (instanced variants, two levels of detail, re-sorted round the camera),
//    a far ring of silhouettes beyond the baked ground, each with its forest cap.
//  - rock shader (rockMaterial): biplanar mapping of a 2K scan (no UVs, no seams, no stretching on the vertical faces), a
//    second, larger rotated copy breaking the tiling, wet dark streaks where water runs down (lichen scan), moss on ledges
//    and toward the damp foot, vertex AO in the partings and under overhangs, per-instance tint.
import * as THREE from 'three';
import { chainCompile } from '../run/atmos.js';
import { fbm2, karstFloor } from './karst_terrain.js';

const TAU = Math.PI * 2;
const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;
export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- shape
export function genome(seed) {
  const r = rng(seed), harm = [], fis = [];
  for (let k = 2; k <= 6; k++) harm.push([k, (0.075 / Math.pow(k - 1, 0.7)) * (0.4 + r()), r() * TAU, (r() - 0.5) * 0.003]);
  // the joints: deep vertical clefts that split a column into fused blocks (some run the full height, some die out)
  const nf = 6 + Math.floor(r() * 6); for (let i = 0; i < nf; i++) fis.push([r() * TAU, 0.1 + r() * 0.3, 0.035 + r() * 0.05, r() * 10, r() < 0.55 ? 0 : r() * 0.8 - 0.1]);
  // fins: narrow ribs standing proud between the clefts (fractured, fluted faces)
  const fins = []; const nn = 4 + Math.floor(r() * 6); for (let i = 0; i < nn; i++) fins.push([r() * TAU, 0.05 + r() * 0.11, 0.06 + r() * 0.08, r() * 10]);
  // the stack: the column is several blocks one on another, each a little offset and a different size (stepped, broken
  // profile, overhanging where a block sits proud of the one below)
  const steps = []; for (let y = 0; y < 760; y += 22 + r() * 55) steps.push([y, 0.62 + r() * 0.5, (r() - 0.5) * 0.36, (r() - 0.5) * 0.36]);
  // partings at irregular heights (a few strong ones, many faint)
  const beds = []; for (let y = 6 + r() * 20; y < 700; y += 9 + r() * 26) beds.push([y, r() < 0.35 ? 0.9 + r() * 1.8 : 0.2 + r() * 0.5, 0.6 + r() * 1.6]);
  return { harm, fis, fins, steps, beds, block: 0.25 + r() * 0.5, blockA: r() * TAU, lump: 1.0 + r() * 1.0, taper: 0.1 + r() * 0.22, flare: 0.15 + r() * 0.3, brow: 9 + r() * 16, swells: [0, 1, 2].map(() => [(r() - 0.4) * 0.22, 0.15 + r() * 0.75, 0.01 + r() * 0.03]), nx: r() * 100, nz: r() * 100, swell: [(r() - 0.3) * 0.18, r() * 0.8 + 0.1] };
}
// radius of the bare column at bearing th, height y (base y0, top yT, mean radius R); AO.v: 0..1 (1 = open)
const AO = { v: 1 };
export function natR(G, R, th, y, y0, yT) {
  const H = yT - y0, u = Math.min(1, Math.max(0, (y - y0) / H));
  // a squarish block (joint sets at right angles) rounded off, plus lobes
  const ca = Math.abs(Math.cos(th - G.blockA)), sa = Math.abs(Math.sin(th - G.blockA)), sq = 1 / Math.pow(Math.pow(ca, 6) + Math.pow(sa, 6), 1 / 6);
  let k = 1 + (sq - 1.12) * G.block * 0.9;
  for (const [n, a, ph, tw] of G.harm) k += a * Math.cos(n * th + ph + tw * y * n);
  // the stacked blocks: size and offset from the block this height sits in, changing over ~2 m at each joint
  const yl = y - y0; let si = 0; while (si < G.steps.length - 1 && G.steps[si + 1][0] < yl) si++;
  const S0 = G.steps[si], S1 = G.steps[Math.min(G.steps.length - 1, si + 1)], kj = si + 1 < G.steps.length ? ss(S1[0] - 1.8, S1[0] + 0.4, yl) : 0;
  const bk = S0[1] + (S1[1] - S0[1]) * kj, bx = S0[2] + (S1[2] - S0[2]) * kj, bz = S0[3] + (S1[3] - S0[3]) * kj;
  k = k * (0.75 + 0.25 * bk / 0.95) + (bx * Math.cos(th) + bz * Math.sin(th));
  let r = R * k, cleft = 0;
  for (const [ft, a, w, ph] of G.fins) { let d = th - (ft + 0.05 * Math.sin(y * 0.012 + ph)); d = Math.atan2(Math.sin(d), Math.cos(d)); r += R * a * Math.exp(-(d / w) * (d / w)); }
  for (const [ft, dep, w, ph, die] of G.fis) {
    let d = th - (ft + 0.08 * Math.sin(y * 0.009 + ph)); d = Math.atan2(Math.sin(d), Math.cos(d));
    const live = die > 0 ? ss(die - 0.08, die + 0.08, u) : 1;
    const cut = dep * live * Math.exp(-(d / w) * (d / w)); r -= R * cut; cleft = Math.max(cleft, cut / 0.25);
  }
  r *= (1 - G.taper * u) * (1 + G.swell[0] * Math.exp(-((u - G.swell[1]) ** 2) / 0.04));
  if (G.swells) for (const [a, c, w] of G.swells) r *= 1 + a * Math.exp(-((u - c) ** 2) / w);   // bulges and narrow waists
  r *= 1 + G.flare * (1 - ss(0, 0.12, u));
  // bedding partings: recessed bands under a small overhang (strong ones every few beds, faint ones between)
  let notch = 0, ledge = 0; const yy = y - y0 + 2.0 * Math.sin(th * 2 + G.nx) + 1.2 * Math.sin(th * 5 + G.nz);
  for (const [by, dep, hh] of G.beds) { const d = yy - by; if (d < -3 || d > hh + 3) continue; const n = ss(-0.25, 0.1, d) * (1 - ss(hh - 0.1, hh + 0.3, d)); notch = Math.max(notch, n * dep); ledge = Math.max(ledge, (1 - ss(0, 2.5, d - hh)) * dep * (d > hh ? 1 : 0)); }
  r -= notch; r += ledge * 0.25;
  // lumps (periodic in the bearing)
  const c = Math.cos(th) * R * 0.06, s = Math.sin(th) * R * 0.06;
  r += (fbm2(c + G.nx + y * 0.013, s + G.nz - y * 0.011, 4) - 0.5) * G.lump * 2.4 + (fbm2(c * 3.3 + y * 0.07, s * 3.3 - y * 0.06, 3) - 0.5) * 0.8;
  // the brow: the column rounds off under its cap
  const top = yT - y; if (top < G.brow) { const k = 1 - top / G.brow; r *= Math.sqrt(Math.max(0.04, 1 - k * k * 0.9)); }   // a rounded, domed crown
  AO.v = (1 - 0.55 * Math.min(1, notch)) * (1 - 0.5 * Math.min(1, cleft)) * (0.7 + 0.3 * ss(0, 0.25, u)) * (kj > 0.05 && kj < 0.95 ? 0.75 : 1);
  return Math.max(R * 0.25, r);
}

// ---------------------------------------------------------------- geometry
// a column as a helical ribbon: P metres a turn, rows W[] (0..P) per turn, J columns a turn; at(psi, w) -> { r, y, ao } in the
// pillar's frame (bearing th = sgn * psi). The row after the last is row 0 one turn on (the same vertices: no seam anywhere).
function ribbonGeo({ P, W, J, psiLo, psiHi, sgn = 1, cx = 0, cz = 0, at }) {
  const nW = W.length, NJ = Math.ceil((psiHi - psiLo) / (TAU / J)), pos = new Float32Array((NJ + 1) * nW * 3), col = new Float32Array((NJ + 1) * nW * 3), idx = [];
  for (let j = 0; j <= NJ; j++) {
    const psi = psiLo + j * TAU / J, th = sgn * psi;
    for (let i = 0; i < nW; i++) {
      const q = at(psi, W[i]), o = (j * nW + i) * 3;
      pos[o] = cx + Math.cos(th) * q.r; pos[o + 1] = q.y; pos[o + 2] = cz + Math.sin(th) * q.r;
      col[o] = col[o + 1] = col[o + 2] = q.ao;
    }
  }
  const tri = (a, b, c) => (sgn > 0 ? idx.push(a, b, c) : idx.push(a, c, b));
  for (let j = 0; j < NJ; j++) for (let i = 0; i < nW; i++) {
    const a = j * nW + i, c = (j + 1) * nW + i;
    let b, d;
    if (i < nW - 1) { b = a + 1; d = c + 1; } else { if (j + 1 + J > NJ) continue; b = (j + J) * nW; d = (j + 1 + J) * nW; }
    tri(a, b, c); tri(c, b, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
// a plain column (no road): base y0 (buried), top yT; dy metres between rows, J columns; returns { geo, rim } (rim: top outline)
export function columnGeo(G, R, y0, yT, J, dy) {
  const P = dy * 4, W = [0, dy, 2 * dy, 3 * dy], turns = (yT - y0) / P + 1;
  const geo = ribbonGeo({ P, W, J, psiLo: -TAU, psiHi: TAU * turns, at: (psi, w) => {
    const y = Math.min(yT, Math.max(y0, y0 + P * psi / TAU + w)), r = natR(G, R, psi, y, y0, yT);
    return { r, y, ao: AO.v };
  } });
  return { geo, rim: rimOf(G, R, y0, yT, J) };
}
function rimOf(G, R, y0, yT, J) { const rim = []; for (let j = 0; j < J; j++) { const th = j * TAU / J; rim.push([th, natR(G, R, th, yT - 0.01, y0, yT)]); } return rim; }
// the forest cap: a lumpy dome over the top outline (tree crowns), slightly overhanging the brow
export function capGeo(rim, yT, seed, { rings = 6, crown = 7, over = 2.6, drape = 6, surf = null, dome = 0 } = {}) {
  const r = rng(seed), J = rim.length, pos = [], col = [], idx = [], bumps = [];
  const Rm = rim.reduce((a, q) => a + q[1], 0) / J;
  for (let k = 0; k < Math.max(6, Math.round(Rm * Rm / 14)); k++) { const a = r() * TAU, d = Math.sqrt(r()) * Rm * 1.05; bumps.push([Math.cos(a) * d, Math.sin(a) * d, 2.6 + r() * 3.2, crown * (0.45 + r() * 0.8)]); }
  const hAt = (x, z) => { let h = 0; for (const [bx, bz, w, hh] of bumps) { const d2 = ((x - bx) ** 2 + (z - bz) ** 2) / (w * w); if (d2 < 9) h = Math.max(h, hh * Math.sqrt(Math.max(0, 1 - d2 / 2.2))); } return h; };
  // rings: the crowns inside the rim, a lip over the brow, then the drape of shrubs and creepers hanging down the face
  const prof = []; for (let q = 1; q <= rings; q++) prof.push([q / rings, 0]); prof.push([1, 1]);
  if (surf) for (const f of [0.25, 0.5, 0.75, 1]) prof.push([f, 3]); else prof.push([1, 2]);   // surf(th, depth): the rock's radius that far under the top: the canopy follows it down
  pos.push(0, yT + 2 + hAt(0, 0) + dome, 0); col.push(0.8, 0.8, 0.8);
  for (const [rho, kind] of prof) for (let j = 0; j < J; j++) {
    const [th, rr] = rim[j], n = fbm2(Math.cos(th) * 3 + seed, Math.sin(th) * 3, 2);
    let R, y, a;
    if (kind === 0) { R = (rr + over * rho) * rho; const x = Math.cos(th) * R, z = Math.sin(th) * R; y = yT + 1.2 + hAt(x, z) * (0.55 + 0.45 * (1 - rho * rho)) + dome * (1 - rho * rho); a = 0.6 + 0.4 * r(); }   // dome: the forest rounds the crown over
    else if (kind === 1) { R = rr + over * (0.6 + 0.6 * n); y = yT - 0.8 - drape * 0.35 * n; a = 0.5; }
    else if (kind === 3) { const tongue = 0.35 + 0.95 * fbm2(Math.cos(th) * 2.2 + seed * 0.3, Math.sin(th) * 2.2, 3); const dpt = drape * rho * tongue + r() * 1.5; R = surf(th, dpt) + 1.2 + 1.6 * (1 - rho) + r() * 0.8; y = yT - dpt; a = 0.55 - 0.2 * rho; }
    else { R = rr + 0.6 + 0.4 * n; y = yT - drape * (0.4 + 1.1 * n) - r() * 2; a = 0.32; }
    pos.push(Math.cos(th) * R, y, Math.sin(th) * R); col.push(a, a, a);
  }
  const NR = prof.length;
  for (let j = 0; j < J; j++) idx.push(0, 1 + (j + 1) % J, 1 + j);
  for (let q = 1; q < NR; q++) for (let j = 0; j < J; j++) { const a = 1 + (q - 1) * J + j, b = 1 + (q - 1) * J + (j + 1) % J, c = a + J, d = b + J; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
// shrubs and small trees growing out of the partings and ledges: lumpy blobs (a low-poly sphere, pushed about), merged
export function ledgeGeo(G, R, y0, yT, seed, { detail = 0, rate = 1, max = 140, top = Infinity } = {}) {   // [karst4] top: none above this (the crown's own clumps take over)
  const r = rng(seed), base = new THREE.IcosahedronGeometry(1, detail), bp = base.attributes.position, pos = [], col = [], idx = [], bi = base.index ? base.index.array : null;
  let nb = 0;
  const add = (x, y, z, sx, sy, sz, rot, shade) => {
    if (++nb > max) return; const o = pos.length / 3, c = Math.cos(rot), s = Math.sin(rot);
    for (let i = 0; i < bp.count; i++) {
      let px = bp.getX(i), py = bp.getY(i), pz = bp.getZ(i); const k = 0.75 + 0.5 * fbm2(px * 1.7 + x, pz * 1.7 + py + z, 2); px *= k * sx; py *= k * sy; pz *= k * sz;
      pos.push(x + px * c - pz * s, y + py, z + px * s + pz * c); const a = shade * (0.55 + 0.45 * (py / sy * 0.5 + 0.5)); col.push(a, a, a);
    }
    if (bi) for (let i = 0; i < bi.length; i++) idx.push(o + bi[i]); else for (let i = 0; i < bp.count; i++) idx.push(o + i);
  };
  for (const [by, dep, hh] of G.beds) {
    const y = y0 + by + hh + 0.3; if (y > yT - 6 || y > top || y < y0 + 25 || dep < 0.2) continue;
    const n = Math.round((6 + r() * 12) * rate * Math.min(1.4, dep + 0.2));
    for (let k = 0; k < n; k++) {
      const th0 = r() * TAU, run = 1 + Math.floor(r() * 4);   // a run of shrubs along the ledge
      for (let q = 0; q < run; q++) {
        const th = th0 + q * (0.05 + r() * 0.06), rr = natR(G, R, th, y, y0, yT), sz = 1.8 + r() * 3.6 * Math.min(1.3, dep + 0.3);
        // [karst] a clump half sunk in the rock (no flat plates standing off the face), a smaller one hanging under it
        const em = rr - sz * 0.35; add(Math.cos(th) * em, y + sz * 0.25, Math.sin(th) * em, sz * (0.55 + r() * 0.3), sz * (0.75 + r() * 0.4), sz * (0.55 + r() * 0.3), th, 0.62 + 0.3 * r());
        if (r() < 0.6) { const s2 = sz * (0.45 + r() * 0.3), e2 = rr - s2 * 0.3; add(Math.cos(th + 0.02) * e2, y - s2 * 0.6, Math.sin(th + 0.02) * e2, s2 * 0.5, s2 * 1.1, s2 * 0.5, th, 0.5 + 0.25 * r()); }
      }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
export function mergeGeos(list) {
  let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const bc = list.some((g) => g.attributes.kBc);   // [karst4] the crown's blob centres (field caps), kept through the merge
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), col = new Float32Array(nv * 3), bcs = bc ? new Float32Array(nv * 4) : null, idx = new Uint32Array(ni); let ov = 0, oi = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, ov * 3); nrm.set(g.attributes.normal.array, ov * 3); col.set(g.attributes.color.array, ov * 3);
    if (bc) { if (g.attributes.kBc) bcs.set(g.attributes.kBc.array, ov * 4); else { const p = g.attributes.position.array; for (let i = 0; i < g.attributes.position.count; i++) bcs.set([p[i * 3], p[i * 3 + 1], p[i * 3 + 2], 0], (ov + i) * 4); } }
    const ix = g.index.array; for (let i = 0; i < ix.length; i++) idx[oi + i] = ix[i] + ov; ov += g.attributes.position.count; oi += ix.length;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  if (bc) g.setAttribute('kBc', new THREE.BufferAttribute(bcs, 4));
  g.computeBoundingSphere(); return g;
}

// ---------------------------------------------------------------- [karst4] the forest crown
// The reference (Tianmen / Zhangjiajie): the column's top is rounded rock completely hidden under trees of every height,
// the forest reaching out to the brow and over it, the rim trees leaning out over the drop, shrubs and small trees
// clinging down the top of the wall. crownSpots() lays out the trees once per column shape (its own frame); crownGeo()
// builds the canopy under them from the SAME spots (a blob per tree, a little smaller than the tree), a dark understory
// mantle hugging the rounded rock with ragged tongues down the wall, and creeper clumps hanging under the brow. Up close
// the real trees cover the blobs; past the trees' range the blobs keep the same silhouette in the mist (the impostor).
// kinds: [prop, share, scale lo, hi, blob radius across, blob half-height, blob centre height, cone (pines), lod prop]
export const CROWN_KINDS = [
  ['city_oak', 0.2, 0.75, 1.15, 3.7, 3.3, 6.6, 0, null],   // (the 'oak' prop's clustered far version read grey on the crowns)
  ['city_lime', 0.16, 0.75, 1.15, 3.6, 3.4, 6.2, 0, null],
  ['oak_big', 0.27, 0.5, 0.85, 5.6, 4.0, 7.6, 0, null],
  ['pine_c', 0.16, 0.75, 1.2, 2.6, 4.4, 6.0, 1, 'pine_c_lod'],
  ['pine_b', 0.12, 0.55, 0.85, 3.7, 6.6, 9.2, 1, 'pine_b_lod'],
  ['pine_a', 0.09, 0.6, 0.9, 2.8, 8.6, 12.8, 1, 'pine_a_lod'],   // the emergent pines standing over the canopy
];
const crownKind = (u, spill) => { if (spill) return u < 0.3 ? 0 : u < 0.55 ? 1 : 3; let a = 0; for (let k = 0; k < CROWN_KINDS.length; k++) { a += CROWN_KINDS[k][1]; if (u <= a) return k; } return 0; };
// surf(th, d): the rock's radius d metres under the top. Returns { spots: [x, y, z, kind, scale, ux, uy, uz] (root in the
// rock, the tree's up axis leaning out), brow }. n trees over the crown, a share of them spilling down the wall.
export function crownSpots(surf, brow, seed, { n = 36, spill = 0.22, spillDepth = 14, clear = null } = {}) {
  const r = rng(seed), out = [], nSpill = Math.round(n * spill), nTop = n - nSpill;
  const rAt = (th, rt) => {   // the depth where the dome reaches radius rt (bisection; the top's own disc is depth 0)
    if (rt <= surf(th, 0)) return 0; let lo = 0, hi = brow; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (surf(th, m) < rt) lo = m; else hi = m; } return (lo + hi) / 2;
  };
  for (let k = 0, tries = 0; k < n && tries < n * 5; tries++) {
    const th = r() * TAU, sp = k >= nTop, Rb = surf(th, brow);
    let d, f, rr;
    if (!sp) { f = Math.sqrt(0.02 + r() * 0.98) * 0.99; rr = f * Rb; d = rAt(th, rr); }
    else { f = 1; d = brow + Math.pow(r(), 0.8) * spillDepth; rr = surf(th, d); }
    const x = Math.cos(th), z = Math.sin(th);
    const kind = crownKind(r(), sp), K = CROWN_KINDS[kind];
    let sc = K[2] + r() * (K[3] - K[2]); if (sp) sc *= 0.55 + r() * 0.3; else if (f > 0.85) sc *= 0.8 + r() * 0.25;
    // lean: upright in the middle, out over the drop toward the brow, well out where it clings to the wall
    const tilt = sp ? 0.55 + r() * 0.5 : f < 0.55 ? r() * 0.08 : f < 0.85 ? 0.06 + r() * 0.22 : 0.22 + r() * 0.38;
    const sink = 0.5 + tilt * 1.4, rx = (rr - sink) * x, rz = (rr - sink) * z;
    if (clear && clear(rx, rz)) continue;
    out.push([rx, -d + 0.2, rz, kind, sc, Math.sin(tilt) * x, Math.cos(tilt), Math.sin(tilt) * z]); k++;
  }
  return out;
}
const QB = new THREE.Quaternion(), VB = new THREE.Vector3(), UPB = new THREE.Vector3(0, 1, 0);
// the canopy: blobs at the spots (detail 1 near, 0 far), the mantle, the hanging clumps. y is relative to the top (spots
// are), so the caller places it at the top. kBc: each vertex's blob centre (w 1) or itself (w 0, the mantle), for the
// field's instanced caps whose non-uniform scale the shader undoes per blob (canopyMaterial({ comp: true })).
export function crownGeo(surf, brow, spots, seed, { detail = 1, rings = 7, J = 64, spillDepth = 14, hang = 40, blobK = 0.86, shade = 1, oy = 0 } = {}) {   // blobK: blob size to the tree's (small under real trees, full in the impostor)
  const r = rng(seed + 17), pos = [], col = [], bcs = [], idx = [];
  const base = new THREE.IcosahedronGeometry(1, detail), bp = base.attributes.position;
  // the ico has no index (non-indexed): weld to shared vertices so the blob shades smooth
  const uniq = [], map = []; for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i); let j = uniq.findIndex((u) => Math.abs(u[0] - x) + Math.abs(u[1] - y) + Math.abs(u[2] - z) < 1e-4); if (j < 0) { j = uniq.length; uniq.push([x, y, z]); } map.push(j); }
  const blob = (cx, cy, cz, ax, ay, up, shade, cone, rot) => {
    const o = pos.length / 3; QB.setFromUnitVectors(UPB, VB.set(up[0], up[1], up[2]));
    const c = Math.cos(rot), s = Math.sin(rot);
    for (const [px0, py, pz0] of uniq) {
      const px = px0 * c - pz0 * s, pz = px0 * s + pz0 * c;
      const k = 0.78 + 0.44 * fbm2(px * 1.9 + cx * 0.3, pz * 1.9 + py * 1.3 + cz * 0.3, 2), w = cone ? Math.max(0.12, 1 - (py * 0.5 + 0.5) * 0.85) * 1.25 : 1;
      VB.set(px * ax * k * w, py * ay * (cone ? 1 : k), pz * ax * k * w).applyQuaternion(QB);
      pos.push(cx + VB.x, cy + VB.y, cz + VB.z); bcs.push(cx, cy, cz, 1);
      const a = shade * (0.5 + 0.5 * (py * 0.5 + 0.5)) * (0.85 + 0.3 * r()); col.push(a, a, a);
    }
    for (let i = 0; i < map.length; i += 3) idx.push(o + map[i], o + map[i + 1], o + map[i + 2]);
  };
  // the trees' blobs
  for (const [x, y, z, kind, sc, ux, uy, uz] of spots) {
    const K = CROWN_KINDS[kind], h = K[6] * sc;
    const hb = h - K[5] * sc * (1 - blobK) * 0.6;   // a smaller blob sits low in the crown (the tree's foliage over it)
    blob(x + ux * hb, y + uy * hb, z + uz * hb, K[4] * sc * blobK, K[5] * sc * blobK, [ux, uy, uz], (K[7] ? 0.5 : 0.66) * shade, K[7], r() * TAU);
  }
  // the mantle: the understory hugging the rounded rock (no flat slab, no lip), ragged tongues down the wall under the brow
  {
    const o = pos.length / 3; pos.push(0, 1.4, 0); bcs.push(0, 1.4, 0, 0); col.push(0.24, 0.24, 0.24);
    const prof = []; for (let q = 1; q <= rings; q++) prof.push(q / rings); const NR = rings + 3;
    for (let q = 0; q < NR; q++) for (let j = 0; j < J; j++) {
      const th = j * TAU / J, tongue = 0.2 + 1.1 * fbm2(Math.cos(th) * 2.6 + seed * 0.37, Math.sin(th) * 2.6, 3), lump = fbm2(Math.cos(th) * 7 + q, Math.sin(th) * 7 - q, 2) - 0.5;
      let R, y, a;
      if (q < rings) { const d = brow * prof[q] * prof[q]; R = surf(th, d) * (q === 0 ? 0.55 : 1) + 1.5 + lump * 1.0; y = -d + 1.4 + lump * 0.8; a = 0.24; }
      else { const k = (q - rings + 1) / 3, d = brow + spillDepth * tongue * k; R = surf(th, d) + (k < 1 ? 0.7 + lump * 0.5 : -0.4); y = -d; a = 0.24 - 0.08 * k; }
      pos.push(Math.cos(th) * R, y, Math.sin(th) * R); bcs.push(Math.cos(th) * R, y, Math.sin(th) * R, 0); col.push(a, a, a);
    }
    for (let j = 0; j < J; j++) idx.push(o, o + 1 + (j + 1) % J, o + 1 + j);
    for (let q = 1; q < NR; q++) for (let j = 0; j < J; j++) { const a = o + 1 + (q - 1) * J + j, b = o + 1 + (q - 1) * J + (j + 1) % J, c = a + J, d = b + J; idx.push(a, b, c, b, d, c); }
  }
  // shrubs and creepers hanging under the brow (half sunk in the rock, longer than wide)
  for (let k = 0; k < hang; k++) {
    const th = r() * TAU, d = brow * 0.6 + Math.pow(r(), 0.7) * (spillDepth + brow * 0.4), rr = surf(th, d), sz = 1.4 + r() * 2.6;
    const em = rr - sz * 0.3; blob(Math.cos(th) * em, -d - sz * 0.3, Math.sin(th) * em, sz * (0.55 + r() * 0.3), sz * (0.9 + r() * 0.7), [0, 1, 0], (0.4 + 0.2 * r()) * shade, 0, r() * TAU);
  }
  if (oy) { for (let i = 1; i < pos.length; i += 3) pos[i] += oy; for (let i = 1; i < bcs.length; i += 4) bcs[i] += oy; }   // oy: placed at the column's top in its own frame
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('kBc', new THREE.Float32BufferAttribute(bcs, 4)); g.setIndex(idx);
  g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}

// [karst4] the field columns' crowns stay low however tall the column is stretched (an instance's y scale ys): the top
// FIELD_Z local metres (the brow and the forest on it) are squeezed so they span at most FIELD_DOME world metres; below
// them everything shifts up by what that saved (the column ends a little lower). The same remap on the rock (vertex
// shader), the canopy caps (vertex shader), the trees and the plants (crownK / crownY here), so they stay matched.
export const FIELD_H0 = 330, FIELD_Z = 25, FIELD_DOME = 14;
export const crownK = (ys) => Math.min(1, FIELD_DOME / (FIELD_Z * Math.max(1e-3, ys)));
export const crownY = (y, ys) => { const d = FIELD_H0 - y, k = crownK(ys); return FIELD_H0 - (d < FIELD_Z ? d * k : d - FIELD_Z * (1 - k)); };   // local y -> local y
const CROWN_GLSL = `
  float kCrownY(float y, float ys){ float d = ${FIELD_H0.toFixed(1)} - y, k = min(1.0, ${FIELD_DOME.toFixed(1)} / (${FIELD_Z.toFixed(1)} * max(ys, 1e-3)));
    return ${FIELD_H0.toFixed(1)} - (d < ${FIELD_Z.toFixed(1)} ? d * k : d - ${FIELD_Z.toFixed(1)} * (1.0 - k)); }`;

// ---------------------------------------------------------------- materials
export const KN = /* glsl */`
  float kH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float kN(vec2 x){ vec2 i = floor(x), f = fract(x); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(kH(i), kH(i + vec2(1, 0)), u.x), mix(kH(i + vec2(0, 1)), kH(i + vec2(1, 1)), u.x), u.y); }
  float kF(vec2 x){ return 0.5 * kN(x) + 0.25 * kN(x * 2.03 + 7.1) + 0.125 * kN(x * 4.1 + 3.3) + 0.0625 * kN(x * 8.3 + 1.7); }
`;
// T: { rock, lichen, moss } texture sets (assets.loadTexSet)
export function rockMaterial(T, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, vertexColors: true, envMapIntensity: 0.9 });
  m.name = o.name || 'karst:rock';
  const U = { tKRock: { value: T.rock.map }, tKRockN: { value: T.rock.normalMap }, tKLich: { value: T.lichen.map }, tKMoss: { value: T.moss.map },
    uKTile: { value: new THREE.Vector4(o.tile ?? 19, 53, o.lichen ?? 0.55, o.moss ?? 1) }, uKTint: { value: new THREE.Color(o.tint ?? 0xffffff) }, uKFloor: { value: o.floor ?? 150 } };
  m.userData.k = U;
  chainCompile(m, (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKW; varying vec3 vKN;' + CROWN_GLSL)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        transformed.y = kCrownY(transformed.y, length(instanceMatrix[1].xyz));   // [karst4] the field's crowns stay low
        #endif
        { vec4 kp = vec4(transformed, 1.0); vec3 kn = objectNormal;
          #ifdef USE_INSTANCING
          kp = instanceMatrix * kp; kn = mat3(instanceMatrix) * kn;
          #endif
          vKW = (modelMatrix * kp).xyz; vKN = normalize(mat3(modelMatrix) * kn); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vKW; varying vec3 vKN; uniform sampler2D tKRock, tKRockN, tKLich, tKMoss; uniform vec4 uKTile; uniform vec3 uKTint; uniform float uKFloor;
        ${KN}
        float kWet, kMoss, kRough;`)
      .replace('#include <map_fragment>', `
        vec3 kNw = normalize(vKN), kA = abs(kNw);
        // biplanar: the two dominant projections (vertical faces: x and z; ledges and tops bring in y)
        vec2 kUx = vKW.yz * vec2(0.55, 1.0) / uKTile.x, kUz = vKW.yx * vec2(0.55, 1.0) / uKTile.x, kUy = vKW.xz / uKTile.x;   // [karst] the scan turned on end: its beds become the vertical joints
        vec3 kw3 = pow(kA, vec3(4.0)); kw3 /= (kw3.x + kw3.y + kw3.z);
        vec3 kc = texture2D(tKRock, kUx).rgb * kw3.x + texture2D(tKRock, kUz).rgb * kw3.z + texture2D(tKRock, kUy * 0.7).rgb * kw3.y;
        // the larger rotated copy, swapped in by a slow noise: no repeat reads across a 300 m face
        vec2 kM = vec2(vKW.y * 0.5, dot(vKW.xz, vec2(0.80, 0.60))) / uKTile.y;
        vec3 kc2 = texture2D(tKRock, kM + vec2(0.37, 0.11)).rgb;
        float kMac = kF(vKW.xz * 0.006 + vKW.y * 0.004);
        kc = mix(kc, kc2, smoothstep(0.3, 0.7, kMac) * 0.6);
        kc = mix(vec3(dot(kc, vec3(0.333))) * vec3(1.02, 1.0, 0.96), kc, 0.75); kc = mix(vec3(0.40, 0.39, 0.36), kc, 0.55);   // flatter: the scan's beds are strong for a 300 m face
        // the faces are stained in vertical bands (water, algae, iron): dark grey-brown curtains, pale dry ribs between
        float kB = kN(vec2((vKW.x * 0.7 + vKW.z * 0.7) * 0.09, vKW.y * 0.0025)) * kA.z + kN(vec2((vKW.z * 0.7 - vKW.x * 0.7) * 0.09 + 13.0, vKW.y * 0.0025)) * kA.x;
        kB = kB / max(kA.x + kA.z, 0.3);
        kc *= mix(vec3(0.62, 0.62, 0.6), vec3(1.08, 1.05, 0.98), smoothstep(0.2, 0.8, kB));
        kc *= mix(vec3(0.9, 0.93, 0.95), vec3(1.05, 1.0, 0.92), kF(vKW.xz * 0.0012 + 3.0));
        // run-off: dark, wet, lichen-blotched streaks hanging down the faces from the partings
        float kS = kF(vec2((vKW.x + vKW.z) * 0.33, vKW.y * 0.012)) * kA.z + kF(vec2((vKW.z - vKW.x) * 0.33 + 9.0, vKW.y * 0.012)) * kA.x;
        kS = mix(kS, kF(vec2(vKW.x * 0.33, vKW.y * 0.012 + 5.0)), kA.y);
        kWet = smoothstep(0.5, 0.72, kS + 0.12 * (kF(vKW.xz * 0.02) - 0.5)) * uKTile.z;
        vec3 kl = texture2D(tKLich, (kA.x > kA.z ? kUx : kUz) * 1.3).rgb;
        kc = mix(kc, kl * vec3(0.8, 0.86, 0.82), kWet * 0.85);
        // moss: on ledges and tops, in the partings' shelter, thicker toward the damp foot in the mist
        float kLow = 1.0 - smoothstep(uKFloor + 30.0, uKFloor + 160.0, vKW.y);
        kMoss = clamp(smoothstep(0.3, 0.7, kNw.y) + kLow * 0.35 * smoothstep(0.45, 0.7, kF(vKW.xz * 0.05 + vKW.y * 0.03)), 0.0, 1.0) * uKTile.w;
        kMoss *= smoothstep(0.25, 0.55, kF(vKW.xz * 0.11 + vKW.y * 0.05) + kNw.y * 0.4);
        // green curtains: moss, ferns and creepers hanging down the faces under the ledges
        float kCur = kF(vec2((vKW.x - vKW.z) * 0.21 + 31.0, vKW.y * 0.02)) * (1.0 - kA.y);
        kMoss = max(kMoss, smoothstep(0.48, 0.68, kCur + 0.18 * kLow) * 0.92 * uKTile.w);
        vec3 km = texture2D(tKMoss, kUy * 2.2 + kUx * 0.0).rgb;
        kc = mix(kc, km * vec3(0.85, 1.0, 0.75), kMoss);
        // tone: a little warm buff high up where it dries, cooler and darker low in the damp; per-instance tint
        kc *= mix(vec3(0.82, 0.86, 0.86), vec3(1.04, 1.0, 0.94), smoothstep(uKFloor + 40.0, uKFloor + 260.0, vKW.y)) * uKTint;
        kc *= mix(vec3(1.0), vec3(0.72, 0.82, 0.7), smoothstep(300.0, 1400.0, length(vKW - cameraPosition)));   // far columns: darker, green-grey (moss and scrub on every ledge), not pale towers
        diffuseColor.rgb *= kc * vec3(0.76, 0.79, 0.8);
        kRough = mix(0.92, 0.55, kWet) * mix(1.0, 1.04, kMoss);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * kRough;
        roughnessFactor *= mix(0.9, 1.08, kMac);`)
      .replace('#include <normal_fragment_maps>', `{
        // biplanar normal map (whiteout blend), then into view space for the lights
        vec3 tX = texture2D(tKRockN, kUx).xyz * 2.0 - 1.0, tZ = texture2D(tKRockN, kUz).xyz * 2.0 - 1.0, tY = texture2D(tKRockN, kUy * 0.7).xyz * 2.0 - 1.0;
        float kNs = mix(1.15, 0.5, kMoss);
        tX.xy *= kNs; tZ.xy *= kNs; tY.xy *= kNs;
        tX = vec3(tX.xy + kNw.zy, abs(tX.z) * kNw.x);
        tZ = vec3(tZ.xy + kNw.xy, abs(tZ.z) * kNw.z);
        tY = vec3(tY.xy + kNw.xz, abs(tY.z) * kNw.y);
        vec3 kWN = normalize(tX.zyx * kw3.x + tY.xzy * kw3.y + tZ.xyz * kw3.z);
        // fluting: vertical ribs and grooves a metre or two apart, running down the faces (relief in the normal: the field's
        // columns are too far for it in the mesh)
        { vec3 kT = normalize(cross(vec3(0.0, 1.0, 0.0), kNw) + vec3(1e-4)); float hc = dot(vKW, kT) + kF(vec2(vKW.y * 0.01, 3.0)) * 6.0;
          float f0 = kF(vec2(hc * 0.42, vKW.y * 0.006)), f1 = kF(vec2((hc + 0.35) * 0.42, vKW.y * 0.006));
          float g0 = kN(vec2(hc * 1.7, vKW.y * 0.02)), g1 = kN(vec2((hc + 0.35) * 1.7, vKW.y * 0.02));
          float dfl = ((f1 - f0) * 2.6 + (g1 - g0) * 0.6) * (1.0 - kA.y) * (1.0 - kMoss * 0.6);
          kWN = normalize(kWN - kT * dfl * 1.1); }
        normal = normalize((viewMatrix * vec4(kWN, 0.0)).xyz);
      }`);
  }, 'karst-rock');
  return m;
}
// the forest canopy: deep greens in crowns, a sunlit top, dark gaps; bumped by a noise in world space
export function canopyMaterial(o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0, vertexColors: true, envMapIntensity: 0.7 });
  m.name = o.comp ? 'karst:canopy-field' : 'karst:canopy';
  // [karst4] o.comp: the field's caps ride the columns' instance matrices (squat towers, thin needles: non-uniform scale);
  // each tree blob is scaled back to round about its own centre (kBc.xyz, kBc.w = 1) so a crown stays a crown of trees
  const comp = o.comp ? `
        #ifdef USE_INSTANCING
        { float ksx = max(1e-3, length(instanceMatrix[0].xyz)), ksy = max(1e-3, length(instanceMatrix[1].xyz)), ksb = clamp(sqrt(ksx), 0.6, 1.2);
          vec3 kc0 = vec3(kBc.x, kCrownY(kBc.y, ksy), kBc.z);   // [karst4] the centre (or the mantle's own point) follows the rock's low crown
          transformed = kc0 + (transformed - kBc.xyz) * mix(vec3(1.0), vec3(ksb / ksx, ksb / ksy, ksb / ksx), kBc.w); }   // trees keep a tree's size: sqrt of the column's girth (crownTreeItems k)
        #endif` : '';
  const compN = o.comp ? `
        #ifdef USE_INSTANCING
        { float ksx = length(instanceMatrix[0].xyz), ksy = max(1e-3, length(instanceMatrix[1].xyz)), kr = ksx / ksy;
          objectNormal *= mix(vec3(1.0, kr * kr, 1.0), vec3(1.0, kr, 1.0), kBc.w); }
        #endif` : '';
  chainCompile(m, (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKW;' + (o.comp ? '\nattribute vec4 kBc;' + CROWN_GLSL : ''))
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>' + compN)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${comp}
        { vec4 kp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          kp = instanceMatrix * kp;
          #endif
          vKW = (modelMatrix * kp).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vKW; ${KN} float kLeaf;`)
      .replace('#include <map_fragment>', `
        vec2 kq = vec2(vKW.x + vKW.y * 0.71, vKW.z - vKW.y * 0.53); float kc1 = kF(kq * 0.35), kc2 = kF(kq * 1.5 + 4.0), kc3 = kF(vKW.xz * 0.045 + 2.0);
        kLeaf = kc1 * 0.6 + kc2 * 0.4;
        vec3 kDark = vec3(0.018, 0.034, 0.014), kMid = vec3(0.05, 0.085, 0.03), kLit = vec3(0.11, 0.15, 0.055), kOl = vec3(0.09, 0.1, 0.05);
        vec3 kg = mix(kDark, kMid, smoothstep(0.3, 0.6, kLeaf)); kg = mix(kg, kLit, smoothstep(0.62, 0.85, kLeaf));
        kg = mix(kg, kOl, smoothstep(0.55, 0.8, kc3) * 0.5);
        diffuseColor.rgb *= kg * 2.2;`)
      .replace('#include <normal_fragment_maps>', `{
        float e = 0.25; vec3 dpx = dFdx(vKW), dpy = dFdy(vKW);
        vec3 wx = vKW + dpx, wy = vKW + dpy; vec2 qx = vec2(wx.x + wx.y * 0.71, wx.z - wx.y * 0.53), qy = vec2(wy.x + wy.y * 0.71, wy.z - wy.y * 0.53);
        float h0 = kLeaf, hx = kF(qx * 0.35) * 0.6 + kF(qx * 1.5 + 4.0) * 0.4, hy = kF(qy * 0.35) * 0.6 + kF(qy * 1.5 + 4.0) * 0.4;
        vec3 vdx = dFdx(-vViewPosition), vdy = dFdy(-vViewPosition);
        vec3 r1 = cross(vdy, normal), r2 = cross(normal, vdx); float det = dot(vdx, r1);
        vec3 grad = sign(det) * ((hx - h0) * 1.4 * r1 + (hy - h0) * 1.4 * r2);
        normal = normalize(abs(det) * normal - grad);
      }`);
  }, o.comp ? 'karst-canopy-comp' : 'karst-canopy');
  return m;
}

// ---------------------------------------------------------------- the road-carrying pillars
// the road's samples round a centre: unwrapped bearing (oriented so it climbs), distance, height, half-width
function roadAround(tr, road, s0, s1, c) {
  const out = []; let prev = null, acc = 0;
  for (let s = s0; s <= s1; s += 1) {
    const x = tr.x(s) - c.x, z = tr.z(s) - c.z, a = Math.atan2(z, x);
    if (prev !== null) { let d = a - prev; d = Math.atan2(Math.sin(d), Math.cos(d)); acc += d; } else acc = a;
    const dd = Math.hypot(x, z), h = tr.heading(s), cb = (Math.sin(h) * x + Math.cos(h) * z) / Math.max(dd, 1e-3), sb = Math.sqrt(Math.max(0, 1 - cb * cb));
    prev = a; if (sb > 0.55) out.push({ s, a: acc, d: dd, y: tr.y(s), rw: tr.val('rw', s) / Math.max(sb, 0.25) });   // (where the road runs nearly radially it has left the pillar: bearing no longer maps to one place on it)   // [karst] the half-width along the radius: wider where the road runs out of the pillar on its tangent
  }
  // orient: psi increases upward
  const up = out[out.length - 1].y > out[0].y ? 1 : -1, dir = Math.sign(out[out.length - 1].a - out[0].a) * up;
  for (const q of out) q.psi = q.a * dir;
  out.sort((p, q) => p.psi - q.psi);
  return { pts: out, sgn: dir };
}
function circleFit(pts) {   // algebraic least squares (Kasa)
  let sx = 0, sz = 0, n = pts.length; for (const p of pts) { sx += p[0]; sz += p[1]; } const mx = sx / n, mz = sz / n;
  let suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
  for (const p of pts) { const u = p[0] - mx, v = p[1] - mz; suu += u * u; svv += v * v; suv += u * v; suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u; }
  const a = suu, b = suv, c = svv, e = 0.5 * (suuu + suvv), f = 0.5 * (svvv + svuu), det = a * c - b * b;
  const uc = (e * c - b * f) / det, vc = (a * f - b * e) / det; return { x: mx + uc, z: mz + vc, r: Math.sqrt(uc * uc + vc * vc + (suu + svv) / n) };
}
// a pillar with the road cut into it. o: { tag range s0..s1, ext (m of road either side that may still be in the rock), P (pitch:
// the coil's rise a turn; a big value for a single ledge), ceil (headroom; 0 = open to the sky), R (natural radius), yTop, curbW }
export function cutPillar(level, o) {
  const tr = level.track, road = level.road;
  const mid = []; for (let s = o.s0 + 4; s <= o.s1 - 4; s += 2) mid.push([tr.x(s), tr.z(s)]);
  const C = circleFit(mid), Rc = C.r;
  const { pts, sgn } = roadAround(tr, road, o.s0 - o.ext, o.s1 + o.ext, C);
  const psi0 = pts[0].psi, psi1 = pts[pts.length - 1].psi;
  // the helix through the road: y = ya + P psi / tau, P from the coil's own climb (or the map's value for a single ledge)
  let P = o.P;
  if (!P) { const a = pts.find((q) => q.s > o.s0 + 10) || pts[0], b = [...pts].reverse().find((q) => q.s < o.s1 - 10) || pts[pts.length - 1]; P = (b.y - a.y) / (b.psi - a.psi) * TAU; }
  const yaRef = pts.reduce((acc, q) => acc + (q.y - P * q.psi / TAU), 0) / pts.length;
  const at = (psi) => {   // the road at bearing psi (clamped to its ends)
    if (psi <= psi0) return pts[0]; if (psi >= psi1) return pts[pts.length - 1];
    let lo = 0, hi = pts.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].psi < psi) lo = m; else hi = m; }
    const p = pts[lo], q = pts[hi], k = (psi - p.psi) / Math.max(1e-6, q.psi - p.psi);
    return { psi, d: lerp(p.d, q.d, k), y: lerp(p.y, q.y, k), rw: lerp(p.rw, q.rw, k) };
  };
  const dOf = (psi) => { const q = Math.min(psi1, Math.max(psi0, psi)); return at(q).y - (yaRef + P * q / TAU); };   // the road's height off the ideal helix (held at its ends)
  const G = genome(o.seed || 7), Rn = o.R ?? Rc + 3, yRoadMax = pts.reduce((m, q) => Math.max(m, q.y), -1e9);
  // [karst4] the top rounds into the forest (the reference's crowns), as far as the road's top turn leaves room: the brow
  // stays 3 m clear of the gallery's ceiling; an open ledge (ceil 0) keeps its 4 m (its cut wall stands to the top)
  G.brow = (o.ceil ?? 6) > 0 ? Math.max(4, Math.min(G.brow, 10, o.yTop - yRoadMax - (o.ceil ?? 6) - 3)) : Math.min(G.brow, 4);
  { const rr = rng((o.seed || 7) + 5); for (let i = 0; i < 14; i++) G.fins.push([rr() * TAU, 0.02 + rr() * 0.035, 0.045 + rr() * 0.03, rr() * 10]); for (let i = 0; i < 8; i++) G.fis.push([rr() * TAU, 0.04 + rr() * 0.06, 0.035 + rr() * 0.025, rr() * 10, 0]); }   // the road's pillars are seen close: real flutes and clefts in the mesh
  G.taper *= 0.3; G.flare *= 0.5; for (const st of G.steps) { st[1] = 0.9 + (st[1] - 0.87) * 0.3; st[2] *= 0.25; st[3] *= 0.25; }   // the road's pillar keeps its girth where the road is cut in
  const yTop = o.yTop, yBase = o.yBase, ceil = o.ceil ?? 6, curbW = o.curbW ?? 0.4, FLOOR = 0.3;
  const inRoad = (psi) => psi >= psi0 && psi <= psi1;
  const nat = (psi, y) => natR(G, Rn, sgn * psi, y, yBase, yTop);
  // rows a turn: the deck line, the wall, the ceiling and its lip, fill, the support ledge under the next deck
  const W = [0, 0.04, 0.8, 1.8, 3.0, 4.2, ceil - 0.6, ceil, ceil + 0.08, ceil + 0.7];
  for (let w = ceil + 2.2; w < P - 6.5; w += 1.6) W.push(w);
  W.push(P - 6, P - 3.4, P - 1.6, P - 0.7, P - 0.08);
  const Wf = []; for (const w of [...W].sort((a, b) => a - b)) if (w >= 0 && w < P - 0.01 && (!Wf.length || w > Wf[Wf.length - 1] + 0.02)) Wf.push(w);   // rows strictly rising (the open ledge's list folded back on itself: a slab across the road)
  const cutAO = { v: 1 };
  const atV = (psi, w) => {
    // rows follow the road's real height: this turn's deck at w = 0, the next turn's deck at w = P
    // a single ledge (o.P): each turn's rows lie at the road's own height over the bearings it covers, eased back to its start
    // over the bearings it does not, one P higher a turn (so the turn below's top rows are exactly under the deck)
    let y0;
    if (o.P) { const k = Math.floor((psi - psi0) / TAU), q = psi - k * TAU, ya = at(psi0).y, yb = at(psi1).y, gap = TAU - (psi1 - psi0);
      const base = q <= psi1 ? at(q).y : yb + (ya - yb) * ss(0, 1, (q - psi1) / gap); y0 = base + k * P + w - FLOOR; }
    else { const t = w / P; y0 = yaRef + P * psi / TAU + w + lerp(dOf(psi), dOf(psi + TAU), t) - FLOOR; }
    const y = Math.min(yTop, Math.max(yBase, y0));
    let r = nat(psi, y); cutAO.v = AO.v;
    const here = inRoad(psi) ? at(psi) : null, above = inRoad(psi + TAU) ? at(psi + TAU) : null;
    if (here) {   // the gallery: from the deck line up to the ceiling (or the sky) the face stands at the road's inner edge
      const rin = here.d - here.rw - curbW, open = ceil <= 0, hc = open ? 1e9 : ceil;
      const hcv = open ? hc : hc + (fbm2(psi * 3.1, 7.7, 2) - 0.5) * 1.6;   // a ragged ceiling line
      const cutCol = rin < nat(psi, here.y + 1.5) + 4;   // one decision a column (rows that disagreed made slanted faces across the road at the tangent exits)
      if (w > 0.02 && w <= hcv + 0.01 && cutCol) {   // (the wall stands at the inner edge even where the face falls back up to 4 m behind it: no invisible wall; not where the road runs out of the pillar on its tangent)
         r = rin - (w > 0.5 && w < hc - 0.4 ? Math.max(0, (fbm2(psi * 14, w * 0.9, 3) - 0.35)) * 0.9 + (fbm2(psi * 40, w * 2.3, 2) - 0.5) * 0.12 + 0.1 : 0); cutAO.v = 0.45 + 0.3 * Math.min(1, w / hc); }
      if (w <= 0.02 && cutCol) r = Math.max(Math.min(r, here.d + here.rw + curbW), rin);   // the floor under the deck (not where the road has left the pillar on its tangent)
    }
    if (above && w >= P - 6.01) {   // the ledge under the next deck: flush with its outer curb at the top, back to the face below
      const rout = above.d + above.rw + curbW, k = ss(P - 6, P - 0.6, w);
      if (above.d - above.rw - curbW < nat(psi + TAU, y + 1)) r = lerp(r, rout, k);
      cutAO.v *= 0.85;
    }
    return { r, y, ao: cutAO.v };
  };
  const psiLo = o.P ? psi0 - TAU * (Math.ceil((at(psi0).y - yBase) / P) + 1) : (yBase - yaRef) / P * TAU - TAU, psiHi = o.P ? psi0 + TAU * (Math.ceil((yTop - at(psi0).y) / P) + 1) : (yTop - yaRef) / P * TAU + TAU;
  const geo = ribbonGeo({ P, W: Wf, J: o.J || 120, psiLo, psiHi, sgn, cx: C.x, cz: C.z, at: atV });
  const rim = rimOf(G, Rn, yBase, yTop, 72).map(([th, r]) => [th, r]);
  return { geo, rim, C, Rc, P, sgn, psi0, psi1, yTop, yBase, Rn, at, G, curbW, yRoadMax, ceil };
}

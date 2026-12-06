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
export function genome(seed, o = {}) {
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
  const G = { harm, fis, fins, steps, beds, block: 0.25 + r() * 0.5, blockA: r() * TAU, lump: 1.0 + r() * 1.0, taper: 0.1 + r() * 0.22, flare: 0.15 + r() * 0.3, brow: 9 + r() * 16, swells: [0, 1, 2].map(() => [(r() - 0.4) * 0.22, 0.15 + r() * 0.75, 0.01 + r() * 0.03]), nx: r() * 100, nz: r() * 100, swell: [(r() - 0.3) * 0.18, r() * 0.8 + 0.1] };
  if (o.poly) polyGenome(G, seed);
  return G;
}
// [karstv3] Zhangjiajie columns are not round: two or three joint sets cut the quartzite into squarish-to-irregular blocks,
// and the column is a stack of horizontal beds. A poly genome (its own random stream: plain genomes are unchanged):
//  - the plan is a convex polygon of 4-7 joint faces (near-orthogonal sets for 4-5), corners bevelled by sub-facets, every
//    face at its own distance (slabby, elongated plans); soft-min of the planes, so faces are flat and corners crisp
//  - every block of the stack (a few to 30 m tall) turns, shifts and resizes its polygon a little: stepped, offset blocks
//    with ledges where a smaller one sits on a bigger one and overhangs where a bigger one sits proud near the top
//  - deep vertical joints cut as geometry, many beds (partings every 5-19 m), a split top (two deep clefts meeting)
export function polyGenome(G, seed) {
  const r = rng(seed * 7 + 991), n = r() < 0.45 ? 4 : r() < 0.6 ? 5 : r() < 0.6 ? 6 : 7, base = r() * TAU, f = [];
  const elong = 0.75 + r() * 0.4;   // the plan's aspect (slab-like columns)
  for (let i = 0; i < n; i++) { const phi = base + i * TAU / n + (r() - 0.5) * (n <= 5 ? 0.22 : 0.4); f.push([phi, (0.86 + r() * 0.28) * (i % 2 ? elong : 1)]); }
  const ns = 2 + Math.floor(r() * 4); for (let i = 0; i < ns; i++) { const k = Math.floor(r() * n), phi = f[k][0] + Math.PI / n * (r() < 0.5 ? 1 : -1) * (0.9 + r() * 0.2); f.push([phi, 1.02 + r() * 0.1]); }   // corner bevels
  let mean = 0; const P = { f, k: 0.03, mean: 1, w: 0.82 + r() * 0.15 }; for (let j = 0; j < 72; j++) mean += polyR(P, j * TAU / 72, 0, 0); P.mean = mean / 72; G.poly = P;
  G.block = 0; for (const h of G.harm) h[1] *= 0.35;   // (the polygon is the plan now; a little lobing left)
  // the stack: blocks a few to 30 m tall, each turned a little, offset, resized; the top two or three proud (overhanging)
  G.steps = []; for (let y = 0; y < 760; y += 6 + r() * 24) G.steps.push([y, 0.84 + r() * 0.22, (r() - 0.5) * 0.14, (r() - 0.5) * 0.14, (r() - 0.5) * 0.12, Math.floor(r() * 1e6)]);
  G.over = 0.06 + r() * 0.12;
  G.beds = []; for (let y = 4 + r() * 8; y < 700; y += 5 + r() * 14) G.beds.push([y, r() < 0.5 ? 0.9 + r() * 1.8 : 0.25 + r() * 0.6, 0.5 + r() * 1.4]);
  // joints: the deep ones run the full height, more of them, narrower and deeper
  G.fis = []; const nj = 5 + Math.floor(r() * 5); for (let i = 0; i < nj; i++) G.fis.push([f[Math.floor(r() * n)][0] + Math.PI / n * (r() - 0.5) * 1.6, 0.08 + r() * 0.18, 0.03 + r() * 0.035, r() * 10, r() < 0.6 ? 0 : r() * 0.7]);   // ([karstv5] shallower, wider: deep narrow ones read as battlements at the brow)
  if (r() < 0.45) { const a = r() * TAU, die = 0.72 + r() * 0.16; G.fis.push([a, 0.55 + r() * 0.2, 0.16 + r() * 0.08, r() * 10, die], [a + Math.PI + (r() - 0.5) * 0.4, 0.55 + r() * 0.2, 0.16 + r() * 0.08, r() * 10, die]); G.split = 1; }   // a split top: two towers
  G.taper = 0.04 + r() * 0.2; G.lump *= 0.6;
}
const pHash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
// the polygon's radius (relative) at bearing th; rot: the block's turn; bi: the block's index (its own face distances)
function polyR(P, th, rot, bi) {
  let acc = 0; const kk = P.k;
  for (let i = 0; i < P.f.length; i++) { const c = Math.cos(th - P.f[i][0] - rot), d = P.f[i][1] * (1 + (pHash(bi, i) - 0.5) * 0.12), x = d / Math.max(c, 0.06); acc += Math.exp(-(x - 0.7) / kk); }
  return (0.7 - kk * Math.log(acc)) / P.mean;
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
  if (G.poly) {   // [karstv3] the joint-set plan of this block (and the next, blended over the joint)
    const P = G.poly, a0 = polyR(P, th, S0[4] || 0, S0[5] || 0), a1 = polyR(P, th, S1[4] || 0, S1[5] || 0), kp = a0 + (a1 - a0) * kj;
    k = k + (kp - 1) * P.w + (u > 0.82 ? G.over * ss(0.82, 0.9, u) : 0);   // the top blocks proud: an overhanging crown
  }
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
  // [karstv3] kinds 0 and 1 are the cliff pines (karst_pines.js: flat layered pads; they were the city oak / lime, round
  // broadleaf crowns): their blobs in the caps are flat pads too, so the far crowns read as layered pine, not helmets
  ['cliff_pine', 0.3, 0.8, 1.25, 4.0, 1.7, 6.6, 0, null],
  ['cliff_pine2', 0.2, 0.7, 1.1, 3.6, 1.5, 5.6, 0, null],
  ['banyan', 0.17, 0.45, 0.75, 5.6, 3.2, 7.6, 0, null],   // [karstv6] the Chinese banyan (it was the library's European oak)
  ['pine_c', 0.16, 0.75, 1.2, 2.6, 4.4, 6.0, 1, 'pine_c_lod'],
  ['pine_b', 0.1, 0.55, 0.85, 3.7, 6.6, 9.2, 1, 'pine_b_lod'],
  ['pine_a', 0.07, 0.6, 0.9, 2.8, 8.6, 12.8, 1, 'pine_a_lod'],   // the emergent pines standing over the canopy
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
// [karstv2] T: { rock (macro: aerial_rocks_02, fractured grey quartzite blocks with moss in the joints), det (close-up
// detail: rock_face_03 in grey), lichen, moss } texture sets (assets.loadTexSet). The faces are shaded in three scales so
// nothing reads as a repeat: a 70 m tone field and bedding bands (procedural), the macro scan (~16 m a repeat, two
// differently scaled and mirrored copies swapped by a slow noise with a variance-preserving, height-led blend: no visible
// tiling), and the detail scan (~3.5 m) near the camera. Then the weathering the reference photos show: black-green wet
// streaks hanging from every parting, damp moss and darkness in the fissures (the mesh's vertex AO), moss and soil on
// every ledge, pale bleached dry ribs, rust-buff iron stains, a damper greener foot down in the mist.
export function rockMaterial(T, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, vertexColors: true, envMapIntensity: 0.9 });
  m.name = o.name || 'karst:rock';
  const det = T.det || T.rock;
  const U = { tKRock: { value: T.rock.map }, tKRockN: { value: T.rock.normalMap }, tKRockA: { value: T.rock.armMap }, tKDet: { value: det.map }, tKDetN: { value: det.normalMap },
    tKLich: { value: T.lichen.map }, tKMoss: { value: T.moss.map },
    uKTile: { value: new THREE.Vector4(o.tile ?? 16, o.detTile ?? 3.6, o.lichen ?? 0.6, o.moss ?? 1) }, uKTint: { value: new THREE.Color(o.tint ?? 0xffffff) }, uKFloor: { value: o.floor ?? 150 }, uKFlute: { value: o.flute ?? 1 } };   // [karstv6] flute: the fluting's strength (an overhang's leaning faces: it striped them)
  m.userData.k = U;
  chainCompile(m, (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKW; varying vec3 vKN; varying float vKAO;' + CROWN_GLSL)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        transformed.y = kCrownY(transformed.y, length(instanceMatrix[1].xyz));   // [karst4] the field's crowns stay low
        #endif
        { vec4 kp = vec4(transformed, 1.0); vec3 kn = objectNormal;
          #ifdef USE_INSTANCING
          vec3 ksc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          kp = instanceMatrix * kp; kn = mat3(instanceMatrix) * (kn / max(ksc * ksc, vec3(1e-4)));   // [karstv2] the inverse transpose (stretched columns' faces stay upright)
          #endif
          vKW = (modelMatrix * kp).xyz; vKN = normalize(mat3(modelMatrix) * kn); }
        #ifdef USE_COLOR
        vKAO = color.r;
        #else
        vKAO = 1.0;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vKW; varying vec3 vKN; varying float vKAO;
        uniform sampler2D tKRock, tKRockN, tKRockA, tKDet, tKDetN, tKLich, tKMoss; uniform vec4 uKTile; uniform vec3 uKTint; uniform float uKFloor, uKFlute;
        ${KN}
        float kWet, kMoss, kRough, kAOt; vec3 kWN;
        // [karstv2] anti-tiling: the scan and a mirrored copy at 0.61 scale, swapped by a slow noise; where they meet, the
        // higher (lighter) one wins (a rock edge, not a cross-fade), and the variance is kept (no washed-out blend zones)
        const vec3 kMean = vec3(0.168, 0.172, 0.158);
        vec2 kUV2(vec2 uv){ return vec2(-uv.x, uv.y) * 0.613 + vec2(0.371, 0.137); }
        float kBlend(float b, vec3 a, vec3 c){ return clamp((b - 0.5) * 3.0 + (dot(c - a, vec3(0.33)) * 4.0) + 0.5, 0.0, 1.0); }
        float kFarAT;   // [karstv2] past ~600 m one sample (the repeat is far below a pixel's worth of detail there)
        vec3 kAT(vec2 uv, float b, out float bw){ vec3 a = texture2D(tKRock, uv).rgb; if (kFarAT > 0.5) { bw = 0.0; return a; } vec3 c = texture2D(tKRock, kUV2(uv)).rgb; bw = kBlend(b, a, c);
          return kMean + (mix(a, c, bw) - kMean) * inversesqrt(bw * bw + (1.0 - bw) * (1.0 - bw)) * 0.85; }
        vec3 kATN(vec2 uv, float bw){ vec3 a = texture2D(tKRockN, uv).xyz * 2.0 - 1.0; if (bw < 0.01) return a; vec3 c = texture2D(tKRockN, kUV2(uv)).xyz * 2.0 - 1.0; c.x = -c.x; return mix(a, c, bw); }
        float kATR(vec2 uv, float bw){ return bw < 0.01 ? texture2D(tKRockA, uv).g : mix(texture2D(tKRockA, uv).g, texture2D(tKRockA, kUV2(uv)).g, bw); }
        vec3 kWO(vec3 t, vec3 n, int ax){ // whiteout blend of a tangent-space normal into the world normal for projection ax (0 x: zy, 1 y: xz, 2 z: xy)
          if (ax == 0) { t = vec3(t.xy + n.zy, abs(t.z) * n.x); return t.zyx; }
          if (ax == 1) { t = vec3(t.xy + n.xz, abs(t.z) * n.y); return t.xzy; }
          t = vec3(t.xy + n.xy, abs(t.z) * n.z); return t; }`)
      .replace('#include <map_fragment>', `
        vec3 kNw = normalize(vKN), kA = abs(kNw);
        float kD = length(vKW - cameraPosition), kTl = 1.0 / uKTile.x; kFarAT = step(600.0, kD);
        vec3 kw3 = kA * kA; kw3 *= kw3; kw3 /= (kw3.x + kw3.y + kw3.z); kw3 = max(kw3 - 0.02, 0.0); kw3 /= (kw3.x + kw3.y + kw3.z);
        vec2 kUx = vKW.zy * kTl, kUy = vKW.xz * kTl * 0.8, kUz = vKW.xy * kTl;
        // the swap noise (~45 m blobs) and the huge-scale tone field
        float kSw = kF(vKW.xz * 0.021 + vKW.y * 0.017 + 4.0), kMac = kF(vKW.xz * 0.0045 + vKW.y * 0.003);
        vec3 kc = vec3(0.0), kNt = vec3(0.0); float kRg = 0.0, bw;
        if (kw3.x > 0.0) { kc += kAT(kUx, kSw, bw) * kw3.x; kNt += kWO(kATN(kUx, bw), kNw, 0) * kw3.x; kRg += kATR(kUx, bw) * kw3.x; }
        if (kw3.z > 0.0) { kc += kAT(kUz, kSw, bw) * kw3.z; kNt += kWO(kATN(kUz, bw), kNw, 2) * kw3.z; kRg += kATR(kUz, bw) * kw3.z; }
        if (kw3.y > 0.0) { kc += kAT(kUy, kSw, bw) * kw3.y; kNt += kWO(kATN(kUy, bw), kNw, 1) * kw3.y; kRg += kATR(kUy, bw) * kw3.y; }
        // the close-up detail scan (cracks, pits, grain), faded in under ~80 m; its relief added to the macro's
        float kDw = 1.0 - smoothstep(30.0, 65.0, kD);
        if (kDw > 0.0) {
          float dT = uKTile.x / uKTile.y; vec3 dc = vec3(0.0), dn = vec3(0.0);
          if (kw3.x > 0.0) { dc += texture2D(tKDet, kUx * dT).rgb * kw3.x; dn += kWO((texture2D(tKDetN, kUx * dT).xyz * 2.0 - 1.0) * vec3(1.4, 1.4, 1.0), kNw, 0) * kw3.x; }
          if (kw3.z > 0.0) { dc += texture2D(tKDet, kUz * dT).rgb * kw3.z; dn += kWO((texture2D(tKDetN, kUz * dT).xyz * 2.0 - 1.0) * vec3(1.4, 1.4, 1.0), kNw, 2) * kw3.z; }
          if (kw3.y > 0.0) { dc += texture2D(tKDet, kUy * dT).rgb * kw3.y; dn += kWO((texture2D(tKDetN, kUy * dT).xyz * 2.0 - 1.0) * vec3(1.4, 1.4, 1.0), kNw, 1) * kw3.y; }
          kc *= mix(vec3(1.0), clamp(dc / 0.2, 0.4, 1.8), 0.55 * kDw);
          kNt = normalize(kNt) + (dn - kNw) * 0.8 * kDw;
        }
        kWN = normalize(kNt);
        kAOt = 1.0;
        // stone tone: the scan's own greys pulled toward a cool grey quartzite; a little warm buff in broad patches
        kc = mix(vec3(dot(kc, vec3(0.3, 0.55, 0.15))), kc, 0.8);
        kc *= mix(vec3(0.86, 0.9, 0.95), vec3(1.1, 1.04, 0.94), smoothstep(0.3, 0.75, kMac));
        // bedding: thin beds of slightly different stone, a few metres each, wandering a little
        float kBed = kN(vec2(vKW.y * 0.33 + kF(vKW.xz * 0.03) * 3.0, 0.5)), kBed2 = kN(vec2(vKW.y * 0.09 + 13.0 + kF(vKW.xz * 0.011) * 2.0, 1.5));
        kc *= mix(0.86, 1.1, kBed * 0.5 + kBed2 * 0.5) * mix(1.0, 0.92, (1.0 - kA.y) * smoothstep(0.6, 0.9, kBed2));
        // vertical banding of the faces (algae curtains and pale ribs, tens of metres)
        float kB = kN(vec2((vKW.x * 0.7 + vKW.z * 0.7) * 0.07, vKW.y * 0.0022)) * kA.z + kN(vec2((vKW.z * 0.7 - vKW.x * 0.7) * 0.07 + 13.0, vKW.y * 0.0022)) * kA.x;
        kB = kB / max(kA.x + kA.z, 0.3);
        kc *= mix(vec3(0.6, 0.62, 0.62), vec3(1.12, 1.1, 1.05), smoothstep(0.18, 0.82, kB));
        // run-off: black-green wet streaks hanging down the faces from the partings (narrow, long, broken)
        float kHz = (vKW.x + vKW.z) * kA.z + (vKW.z - vKW.x + 9.0) * kA.x + vKW.x * kA.y;
        float kS = kF(vec2(kHz * 0.42, vKW.y * 0.011)) * 0.7 + kN(vec2(kHz * 1.9, vKW.y * 0.04)) * 0.3;
        kWet = smoothstep(0.5, 0.7, kS + 0.12 * (kF(vKW.xz * 0.02) - 0.5) + (1.0 - vKAO) * 0.35) * uKTile.z * (1.0 - kA.y * 0.6);
        vec3 kl = texture2D(tKLich, (kA.x > kA.z ? kUx : kUz) * 3.0).rgb;
        kc = mix(kc, kl * vec3(0.55, 0.62, 0.58), kWet * 0.75);
        kc *= 1.0 - 0.45 * kWet * smoothstep(0.62, 0.8, kS);   // the darkest cores of the streaks
        // iron stains: rare rust-buff tongues under the partings
        float kIr = smoothstep(0.7, 0.85, kF(vec2(kHz * 0.25 + 31.0, vKW.y * 0.02))) * (1.0 - kA.y);
        kc = mix(kc, kc * vec3(1.35, 1.05, 0.7), kIr * 0.6);
        // bleached dry ribs (high, proud, sunward faces): paler, cooler
        float kBl = smoothstep(0.55, 0.75, kF(vec2(kHz * 0.11 + 5.0, vKW.y * 0.004))) * (1.0 - kWet) * smoothstep(uKFloor + 80.0, uKFloor + 260.0, vKW.y);
        kc = mix(kc, vec3(dot(kc, vec3(0.33))) * vec3(1.45, 1.45, 1.42), kBl * 0.45 * (1.0 - smoothstep(200.0, 900.0, kD)));
        // the fissures and partings (the mesh's AO): dark, damp, moss-lined
        float kCr = clamp((1.0 - vKAO) * 1.6, 0.0, 1.0);
        // moss: on ledges and tops, in the fissures, thicker toward the damp foot in the mist
        float kLow = 1.0 - smoothstep(uKFloor + 30.0, uKFloor + 170.0, vKW.y);
        kMoss = clamp(smoothstep(0.32, 0.65, kNw.y + (kF(vKW.xz * 0.3) - 0.5) * 0.3) + kLow * 0.4 * smoothstep(0.45, 0.7, kF(vKW.xz * 0.05 + vKW.y * 0.03)) + kCr * 0.55 * smoothstep(0.35, 0.6, kF(vKW.xz * 0.4 + vKW.y * 0.2)), 0.0, 1.0) * uKTile.w;
        kMoss *= smoothstep(0.22, 0.5, kF(vKW.xz * 0.11 + vKW.y * 0.05) + kNw.y * 0.4 + kCr * 0.3);
        // green curtains: moss, ferns and creepers hanging down the faces under the ledges
        float kCur = kF(vec2((vKW.x - vKW.z) * 0.19 + 31.0, vKW.y * 0.018)) * (1.0 - kA.y);
        kCur *= smoothstep(0.35, 0.65, kF(vec2(kHz * 0.9 + 17.0, vKW.y * 0.06)));   // broken into tongues and clumps, not stripes
        kMoss = max(kMoss, smoothstep(0.42, 0.62, kCur + 0.16 * kLow + kCr * 0.15 + 0.16 * smoothstep(350.0, 1200.0, kD)) * 0.8 * uKTile.w);   // [karstv3] far off, the scrub on every ledge merges into green curtains
        if (kMoss > 0.01) { vec3 km = texture2D(tKMoss, (kA.y > 0.5 ? kUy : (kA.x > kA.z ? kUx : kUz)) * 5.0).rgb;
          km *= mix(vec3(0.42, 0.55, 0.34), vec3(0.62, 0.76, 0.44), kF(vKW.xz * 0.7 + vKW.y * 0.3));   // deep damp greens, a few brighter clumps
          kc = mix(kc, km, kMoss * 0.9); }
        kc *= mix(1.0, 0.55, kCr * (1.0 - kMoss * 0.5));
        // tone: warmer and drier high up, cooler, darker and greener low in the damp; per-instance tint
        kc *= mix(vec3(0.8, 0.86, 0.84), vec3(1.03, 1.0, 0.96), smoothstep(uKFloor + 40.0, uKFloor + 260.0, vKW.y)) * uKTint;
        kc *= mix(vec3(1.0), vec3(0.5, 0.62, 0.5), smoothstep(250.0, 1500.0, kD));   // far columns: darker, green-grey (scrub on every ledge; [karstv2] they read as pale pipes in the mist)
        diffuseColor.rgb *= kc * 1.3;
        kRough = mix(clamp(kRg * 1.05, 0.6, 1.0), 0.45, kWet * 0.8) * mix(1.0, 1.05, kMoss);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * kRough;`)
      .replace('#include <normal_fragment_maps>', `{
        // fluting: vertical ribs and grooves a metre or two apart down the faces (relief the far columns' mesh cannot carry)
        vec3 kNw = normalize(vKN), kA = abs(kNw);
        { vec3 kT = normalize(cross(vec3(0.0, 1.0, 0.0), kNw) + vec3(1e-4)); float hc = dot(vKW, kT) + kF(vec2(vKW.y * 0.01, 3.0)) * 6.0;
          float f0 = kF(vec2(hc * 0.42, vKW.y * 0.006)), f1 = kF(vec2((hc + 0.35) * 0.42, vKW.y * 0.006));
          float dfl = (f1 - f0) * 2.4 * uKFlute * (1.0 - kA.y) * (1.0 - kMoss * 0.6);
          kWN = normalize(kWN - kT * dfl * 0.9); }
        kWN = normalize(mix(kWN, kNw, kMoss * 0.35));
        normal = normalize((viewMatrix * vec4(kWN, 0.0)).xyz);
      }`);
  }, 'karst-rock-v2');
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
  const G = genome(o.seed || 7, { poly: true }), Rn = o.R ?? Rc + 3, yRoadMax = pts.reduce((m, q) => Math.max(m, q.y), -1e9);
  G.poly.w = 0.85;   // [karstv9] (0.55: from the road the coils read as 'too much of a perfect circle')   // [karstv4] the joint-set plan on the road's pillars too (half strength: the gallery wall, the floor and the support ledge are set from the road, below, whatever the plan does)
  // [karst4] the top rounds into the forest (the reference's crowns), as far as the road's top turn leaves room: the brow
  // stays 3 m clear of the gallery's ceiling; an open ledge (ceil 0) keeps its 4 m (its cut wall stands to the top)
  G.brow = (o.ceil ?? 6) > 0 ? Math.max(4, Math.min(G.brow, 10, o.yTop - yRoadMax - (o.ceil ?? 6) - 3)) : Math.min(G.brow, 4);
  { const rr = rng((o.seed || 7) + 5); for (let i = 0; i < 24; i++) G.fins.push([rr() * TAU, 0.025 + rr() * 0.045, 0.04 + rr() * 0.035, rr() * 10]); for (let i = 0; i < 14; i++) G.fis.push([rr() * TAU, 0.05 + rr() * 0.07, 0.03 + rr() * 0.03, rr() * 10, 0]); }   // [karstv9] more and deeper buttresses and joints down the pillar   // the road's pillars are seen close: real flutes and clefts in the mesh
  G.taper *= 0.3; G.flare *= 0.5; for (const st of G.steps) { st[1] = 0.9 + (st[1] - 0.87) * 0.55; st[2] *= 0.6; st[3] *= 0.6; }
  // [karstv10] the coils' pillars read as 'too much of a perfect circle': a blockier plan, stronger lobes that wander with height,
  // bigger bulges and waists, more beds (ledges for the plants)
  G.block = Math.max(G.block, 0.62); for (const h of G.harm) { h[1] *= 2.2; h[3] *= 2.5; } if (G.swells) for (const w of G.swells) w[0] *= 1.6;
  { const rb = rng((o.seed || 7) + 9); for (let y = 4; y < 700; y += 7 + rb() * 12) G.beds.push([y, rb() < 0.4 ? 0.8 + rb() * 1.4 : 0.2 + rb() * 0.4, 0.5 + rb() * 1.4]); G.beds.sort((a, b) => a[0] - b[0]); }   // the road's pillar keeps its girth where the road is cut in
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
    let yAdj = 0;
    if (above && w >= P - 6.01) {   // the ledge under the next deck: flush with its outer curb at the top, back to the face below
      // [karstv10] its underside fractured (it hung over the road as one plane, "a tabletop"): the outer edge runs out 0.2-1.8 m
      // past the deck's curb in ragged lobes, the rows under it stepped up and down, fins hanging from it here and there
      const nF = fbm2(psi * 7.3 + 11, w * 0.4 + 3, 3), rout = above.d + above.rw + curbW + 0.2 + nF * 1.6, k = ss(P - 6, P - 0.6, w);
      if (above.d - above.rw - curbW < nat(psi + TAU, y + 1)) r = lerp(r, rout, k);
      if (w < P - 0.65) { const st = Math.floor(fbm2(psi * 2.3 + 4, 5.5, 2) * 4) / 4 - 0.5, fin = Math.max(0, fbm2(psi * 13 + 2, 7.1, 2) - 0.58) * 3.5;
        yAdj = (st * 0.9 - fin * (w < P - 2 ? 1 : 0.3)) * ss(P - 6, P - 3.4, w); }
      cutAO.v *= 0.85;
    }
    return { r, y: Math.min(yTop, y + yAdj), ao: cutAO.v };
  };
  const psiLo = o.P ? psi0 - TAU * (Math.ceil((at(psi0).y - yBase) / P) + 1) : (yBase - yaRef) / P * TAU - TAU, psiHi = o.P ? psi0 + TAU * (Math.ceil((yTop - at(psi0).y) / P) + 1) : (yTop - yaRef) / P * TAU + TAU;
  const geo = ribbonGeo({ P, W: Wf, J: o.J || 120, psiLo, psiHi, sgn, cx: C.x, cz: C.z, at: atV });
  const rim = rimOf(G, Rn, yBase, yTop, 72).map(([th, r]) => [th, r]);
  return { geo, rim, C, Rc, P, sgn, psi0, psi1, yTop, yBase, Rn, at, G, curbW, yRoadMax, ceil };
}

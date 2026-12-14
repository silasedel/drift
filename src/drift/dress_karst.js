// [karst] Karst Peaks' scenery: the pillars (karst_pillars.js), the bridges (karst_bridges.js), the mist (karst_mist.js) and
// the planting on the pillar tops and ledges. Called from dress.js for the map 'karst'.
import * as THREE from 'three';
import { rockMaterial, canopyMaterial, columnGeo, capGeo, ledgeGeo, mergeGeos, cutPillar, genome, natR, rng, crownSpots, crownGeo, crownY } from './karst_pillars.js';
import { fbm2 } from './karst_terrain.js';
import { karstFloor } from './karst_terrain.js';
import { KARST_FLOOR, KARST_GALLERY } from './maps_karst.js';
import { buildKarstBridges } from './karst_bridges.js';
import { instProp } from './dress_kit.js';
import { karstMist, karstCloudSea } from './karst_mist.js';
import { karstPines, pineGeo } from './karst_pines.js';
import { karstBamboo } from './karst_bamboo.js';
import { karstBambooBridge, karstAtlasForest } from './karst_extras.js';
import { karstOverhangs, karstGallery } from './karst_overhang.js';
import { karstWarningSigns, karstBends } from './karst_signs.js';
const KARST_BAMBOO = true;   // [karstv4] see the bamboo groves below ([karstv5] on: the set bulked out with the user's atlas)
import { clingAnchors, clingPlants, crownTreeItems, crownClingAnchors, interleave, CROWN_KINDS } from './karst_flora.js';
import { vegGround, edgeWalls, tidyScatter, mossDecals, vegDbg } from './karst_veg.js';   // [kveg]

const merge = (list) => { const out = []; for (const g of [...list].sort((a, b) => a.s0 - b.s0)) { const p = out[out.length - 1]; if (p && g.s0 <= p.s1 + 1) p.s1 = Math.max(p.s1, g.s1); else out.push({ s0: g.s0, s1: g.s1, tag: g.tag }); } return out; };
const EU = new THREE.Euler(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V3 = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), COL = new THREE.Color();

export async function dressKarst(level, A) {
  const tr = level.track, road = level.road, T = level.terrain, tags = (n) => merge((tr.tags || []).filter((g) => g.tag === n));
  const stats = level.karst = { t0: performance.now() };
  const floor = KARST_FLOOR, floorAt = (x, z) => karstFloor(x, z, floor);
  const [rock, lichen, moss, det] = await Promise.all(['karst_rock', 'karst_lichen', 'karst_moss', 'karst_rockd'].map((n) => A.loadTexSet(n, { aniso: 12 })));   // [karstv2] + the close-up detail scan
  const tex = { rock, lichen, moss, det };
  const mRock = rockMaterial(tex, { floor }), mCanopy = canopyMaterial(), mCanopyF = canopyMaterial({ comp: true });
  const hero = [], heroCols = [], heroCrowns = [], pineItems = [];   // [karstv3] pineItems: the cliff pines (karst_pines.js)   // { x, z, r } footprints the field keeps clear of; [karst4] heroCrowns: { x, z, yT, surf, brow, spots, spill } the forested tops near the road
  const addMesh = (geo, mat, name, cast = true) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = cast; m.receiveShadow = true; level.root.add(m); return m; };
  // [karstv6] the overhangs over the verge plan's alcoves (karst_overhang.js), in the road's own rock (the terrain's cliff
  // layer, karst_cliff, so the roof and the wall under it are one stone); overKeep(x, z): no scenery through the roof
  let overKeep = () => false;
  const lipPlants = [];   // [kveg] the overhangs' and the gallery's plants, [list, far]
  if (T.kVerge) {
    const cliff = await A.loadTexSet('karst_cliff', { aniso: 12 });
    const mOver = rockMaterial({ rock: cliff, lichen, moss, det }, { floor, name: 'karst:overhang-rock', tile: 8.5, detTile: 3.2, tint: 0x949a90, flute: 0.25, moss: 0.85 });   // [kveg] moss 0.85: grown on the roof's ledges and joints (the plants hung off its lip are gone)
    const O = karstOverhangs(level, T.kVerge, mOver), keeps = [];
    if (O) { keeps.push(O.keep); stats.overhangs = { zones: O.zones, skipped: O.skipped, tris: O.tris, colliders: O.colliders, plants: O.plants.length }; if (O.plants.length) lipPlants.push([O.plants, 300]); }   // [kveg] planted once the ground is known (below: only what sits on the rock)
    // [karstv7] the Hanging Gallery (maps_karst.js KARST_GALLERY)
    if (KARST_GALLERY) { const mIn = rockMaterial({ rock: cliff, lichen, moss, det }, { floor, name: 'karst:gallery-rock', tile: 8.5, detTile: 3.2, tint: 0x868a80, flute: 0.2, moss: 0.35 });   // the gallery's inside: out of the sky, dark and damp   // [gi2] tint 0x5e625a: a stand-in for the missing occlusion, now baked (sky ~0.08 of open ground in there), so the two together read as a black void; the rock keeps a damp shade only
      // ([karstv8] its outside in the terrain cliff's own cooler gray-buff and moss, so the two read as one rock)
      const mFace = rockMaterial({ rock: cliff, lichen, moss, det }, { floor, name: 'karst:gallery-face', tile: 8.5, detTile: 3.2, tint: 0x949a90, flute: 0.6, moss: 0.6 });   // [karstv10] the cliff's own gray (the warm buff read as a panel against it)
      const Gm = karstGallery(level, KARST_GALLERY, mFace, mIn); keeps.push(Gm.keep); if (Gm.plants.length) lipPlants.push([Gm.plants, 420]); stats.gallery = { tris: Gm.tris, colliders: Gm.colliders, windows: Gm.windows, plants: Gm.plants.length }; }
    overKeep = (x, z) => keeps.some((k) => k(x, z));
    stats.verge = T.kVerge.zones.reduce((a, z) => { a[z.kind] = (a[z.kind] || 0) + 1; return a; }, {});
  }
  level.karstOverKeep = (x, z) => overKeep(x, z);
  const KV = T.kVerge, vergeBench = (side, s) => { if (!KV) return 0; const row = KV.rows[side > 0 ? 1 : 0], f = Math.min(KV.n - 1.001, Math.max(0, s / KV.ds)), i = Math.floor(f), u = f - i; return row[i * 4] * (1 - u) + row[(i + 1) * 4] * u; };
  const terraces = KV ? KV.zones.filter((z) => z.kind === 'terrace') : [];

  // ---------------------------------------------------------------- the Dragon Coil and the Hanging Ledge
  // [karst] every coil and every ledge on the course (the Dragon Coil, the Serpent Coil, the Hanging Ledge): level.karstCuts
  level.karstCuts = [];
  tags('spiral').forEach((coil, k) => {
    const yTop = tr.y(coil.s0) + 26, c0 = { x: tr.x((coil.s0 + coil.s1) / 2), z: tr.z((coil.s0 + coil.s1) / 2) };
    const P = cutPillar(level, { s0: coil.s0, s1: coil.s1, ext: 60, ceil: 6.2, yTop, yBase: floorAt(c0.x, c0.z) - 20, seed: 11 + k * 31, J: 200 });
    addMesh(P.geo, mRock, 'karst:coil');
    // [karst4] the crown: forest over the rounded top out to the brow and over it, down the wall as far as the top turn allows
    { const surf = (th, d) => natR(P.G, P.Rn, th, yTop - d, P.yBase, yTop), brow = P.G.brow, spill = Math.max(2, Math.min(14, yTop - P.yRoadMax - P.ceil - 4 - brow));
      const spots = interleave(crownSpots(surf, brow, 5 + k, { n: Math.round(P.Rn * P.Rn / 6.5), spill: 0.2, spillDepth: spill }), 5 + k);
      addMesh(crownGeo(surf, brow, spots, 5 + k, { J: 96, rings: 9, spillDepth: spill, hang: 70, blobK: 0.5, shade: 0.8 }), mCanopy, 'karst:coil-cap', false).position.set(P.C.x, yTop, P.C.z);
      heroCrowns.push({ x: P.C.x, z: P.C.z, yT: yTop, surf, brow, spots, spill }); }
    hero.push({ x: P.C.x, z: P.C.z, r: P.Rn * 1.4 + 8 });
    (stats.coils || (stats.coils = [])).push({ R: +P.Rc.toFixed(1), pitch: +P.P.toFixed(2), tris: P.geo.index.count / 3 });
    level.karstCuts.push({ R: coil, P, curb: [[0, 1]] });   // [karstv3] parapet all the way heroCols.push({ x: P.C.x, z: P.C.z, G: P.G, R: P.Rn, y0: P.yBase + 40, yT: P.yTop, seed: 61 + k, n: 140 });
  });
  tags('wrap').forEach((wrap, k) => {
    const yR = tr.y(wrap.s0), yTop = yR + 34, c0 = { x: tr.x((wrap.s0 + wrap.s1) / 2), z: tr.z((wrap.s0 + wrap.s1) / 2) };
    const P = cutPillar(level, { s0: wrap.s0, s1: wrap.s1, ext: 70, ceil: 0, P: 60, yTop, yBase: floorAt(c0.x, c0.z) - 20, seed: 23 + k * 29, J: 180 });
    addMesh(P.geo, mRock, 'karst:wrap');
    // [karst4] the crown (as the coils'); over the road the cut wall stands to the top: the forest stops at its edge
    { const wallR = (th) => { const psi = P.psi0 + ((((P.sgn * th) - P.psi0) % TAU0) + TAU0) % TAU0; if (psi > P.psi1) return 1e9; const q = P.at(psi); return q.d - q.rw - P.curbW - 0.6; };
      const surf = (th, d) => Math.min(natR(P.G, P.Rn, th, yTop - d, P.yBase, yTop), wallR(th)), brow = P.G.brow, spill = 12;
      const spots = interleave(crownSpots(surf, brow, 9 + k, { n: Math.round(P.Rn * P.Rn / 6.5), spill: 0.2, spillDepth: spill }), 9 + k);
      addMesh(crownGeo(surf, brow, spots, 9 + k, { J: 96, rings: 9, spillDepth: spill, hang: 70, blobK: 0.5, shade: 0.8 }), mCanopy, 'karst:wrap-cap', false).position.set(P.C.x, yTop, P.C.z);
      heroCrowns.push({ x: P.C.x, z: P.C.z, yT: yTop, surf, brow, spots, spill }); }
    hero.push({ x: P.C.x, z: P.C.z, r: P.Rn * 1.4 + 8 });
    (stats.wraps || (stats.wraps = [])).push({ R: +P.Rc.toFixed(1), tris: P.geo.index.count / 3 });
    level.karstCuts.push({ R: wrap, P, curb: [[0, 1]] }); heroCols.push({ x: P.C.x, z: P.C.z, G: P.G, R: P.Rn, y0: P.yBase + 40, yT: P.yTop, seed: 81 + k, n: 120 });
  });

  // ---------------------------------------------------------------- the bridges, the gate pillar, the edges' collision lines
  const ctx = { floor, mRock, mCanopy, hero };
  try { stats.bridges = await buildKarstBridges(level, A, ctx); } catch (e) { console.error('[karst] bridges failed', e); }
  // [kveg] the ground as drawn (the heightfield and every rock and stone mesh built so far) and the edge barriers: what the
  // planting below is checked against (karst_veg.js)
  const Gd = vegGround(level), W = edgeWalls(level), kv = stats.kveg = { solids: Gd.solids };
  const wallClear = (x, z, c) => { const e = W.at(x, z), at = Math.abs(e.t); return !(at < e.rw + 0.6 || (e.wall && at < e.wall[1] + c)); };   // off the road and its shoulder, clear of a barrier by c
  // the overhangs' and the gallery's plants: only those standing on the rock (a lip's top, a window's sill), upright-ish;
  // the ones hung upside down off the lips read as moss stuck out into the air (the user) and go
  { const keep = []; let n = 0, cut = 0;
    for (const [list, far] of lipPlants) for (const it of list) {
      n++; if (it[6] > 1.3) { cut++; continue; }
      const g = Gd.drop(it[0], it[2], it[1] + 1.2, it[1] - 2.5); if (!g || Math.abs(g.y - it[1]) > 0.5 || g.ny < 0.6 || Gd.cover(it[0], g.y, it[2], 1.2)) { cut++; continue; }
      keep.push([[it[0], g.y - 0.12, it[2], it[3], it[4], it[5] * 0.85, Math.min(it[6], 0.3)], far]);
    }
    for (const far of [...new Set(keep.map((k) => k[1]))]) clingPlants(level, A, keep.filter((k) => k[1] === far).map((k) => k[0]), { far }).catch(() => 0);
    vegDbg(level, 'lip', keep.map((k) => k[0])); kv.lip = [n, cut]; }

  if (ctx.gate) heroCols.push({ x: ctx.gate.x, z: ctx.gate.z, G: ctx.gate.G, R: ctx.gate.R, y0: ctx.gate.yB + 40, yT: ctx.gate.yT - 2, seed: 63, n: 110 });
  // [karst4] the gate's fins and the gate's own top (cleared for the road) get crowns too
  for (const [k, f] of (ctx.fins || []).entries()) {
    const surf = (th, d) => natR(f.G, f.R, th, f.yT - d, f.y0, f.yT), brow = Math.min(f.G.brow, 8), spill = 8;
    const spots = interleave(crownSpots(surf, brow, 140 + k, { n: 9, spill: 0.3, spillDepth: spill }), 140 + k);
    addMesh(crownGeo(surf, brow, spots, 140 + k, { J: 40, rings: 5, spillDepth: spill, hang: 14, blobK: 0.5, shade: 0.8 }), mCanopy, 'karst:fin-crown', false).position.set(f.x, f.yT, f.z);
    heroCrowns.push({ x: f.x, z: f.z, yT: f.yT, surf, brow, spots, spill });
  }
  if (ctx.gate) { const gt = ctx.gate, surf = (th, d) => natR(gt.G, gt.R, th, gt.yT - d, gt.yB, gt.yT), brow = Math.min(gt.G.brow, 10);
    heroCrowns.push({ x: gt.x, z: gt.z, yT: gt.yT, surf, brow, spill: 10, noCap: true, spots: interleave(crownSpots(surf, brow, 150, { n: 70, spill: 0.25, spillDepth: 10, clear: (x, z) => gt.clear(gt.x + x, gt.z + z) }), 150) }); }
  // ---------------------------------------------------------------- real trees on the pillar tops beside the road
  // [karst4] over the whole crown out to the brow (the rim trees leaning out over the drop, small ones clinging under it),
  // emergent pines standing over the canopy; the same spots as the crown's blobs (crownGeo)
  {
    const R2 = rng(77), lists = [], M = new THREE.Matrix4(), Q0 = new THREE.Quaternion();
    for (const c of heroCrowns) crownTreeItems(c.spots, M.makeTranslation(c.x, c.yT, c.z), Q0, lists, R2);
    stats.topTrees = 0;
    for (const k of [0, 1, 3, 4, 5]) if (lists[k]) { pineItems.push(...lists[k].map((it) => (k >= 3 ? [it[0], it[1], it[2], 0, it[4] * 1.1, it[5], it[6]] : it))); lists[k] = null; }   // [karstv3] the cliff pines (the library's pines are Florida slash pines: not this landscape)
    for (let k = 0; k < CROWN_KINDS.length; k++) if (lists[k] && lists[k].length) stats.topTrees += await instProp(level, A, CROWN_KINDS[k][0], lists[k], { chunk: true, far: Math.round(1400 * ((level.q && level.q.lodK) || 1)), lod: CROWN_KINDS[k][8] || undefined }).catch(() => 0);
  }

  // ---------------------------------------------------------------- the field: pillars in every valley
  // road clearance from a coarse bin of the course
  const B = 40, bins = new Map(), key = (i, j) => i * 100003 + j;
  for (let s = 0; s < tr.length; s += 4) { const x = tr.x(s), z = tr.z(s), k = key(Math.floor(x / B), Math.floor(z / B)); if (!bins.has(k)) bins.set(k, []); bins.get(k).push([x, z, tr.y(s)]); }
  const roadDist = (x, z, lim) => { const i0 = Math.floor((x - lim) / B), i1 = Math.floor((x + lim) / B), j0 = Math.floor((z - lim) / B), j1 = Math.floor((z + lim) / B); let d = lim; for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const [px, pz] of bins.get(key(i, j)) || []) d = Math.min(d, Math.hypot(px - x, pz - z)); return d; };
  const roadNear3 = (x, y, z, dl, dy) => { for (let i = Math.floor((x - dl) / B); i <= Math.floor((x + dl) / B); i++) for (let j = Math.floor((z - dl) / B); j <= Math.floor((z + dl) / B); j++) for (const [px, pz, py] of bins.get(key(i, j)) || []) if (Math.abs(py - y) < dy && Math.hypot(px - x, pz - z) < dl) return true; return false; };
  const S = T && T.side, sideAt = (x, z) => { if (!S) return floor; const fx = (x - S.ox) / S.cell, fz = (z - S.oz) / S.cell; if (fx < 0 || fz < 0 || fx > S.w - 1 || fz > S.h - 1) return null; return S.data[Math.round(fz) * S.w + Math.round(fx)]; };
  const up = level.def.biome.side.up, ul = Math.hypot(up[0], up[1]), ux = up[0] / ul, uz = up[1] / ul;
  const b = tr.bounds, cxm = (b.minX + b.maxX) / 2, czm = (b.minZ + b.maxZ) / 2;
  const VAR = 12, R0 = 22, H0 = 330, variants = [], LK = (level.q && level.q.lodK) || 1;   // [karst] laptop tiers (medium 0.7, mhigh 0.8): coarser near columns, shorter ranges, fewer plants
  const JN = LK < 0.75 ? 56 : LK < 0.9 ? 72 : 96;
  for (let v = 0; v < VAR; v++) {
    const G = genome(101 + v * 7, { poly: true }), near0 = columnGeo(G, R0, 0, H0, JN, 3.0), far0 = columnGeo(G, R0, 0, H0, 16, 12);   // [karstv3] joint-set columns (12 shapes), the far version with 16 sides (the polygon's corners)
    // a broken crown: one to three smaller towers standing on the top, each with its own forest
    const RV = rng(700 + v), crowns = [], nc = 0;   // (the extra spires on the crowns read as mushrooms: the crown is a forested dome now)
    for (let c = 0; c < nc; c++) { const a = RV() * TAU0, d = RV() * R0 * 0.4, cr = 6 + RV() * 6, ch = 6 + RV() * 14, Gc = genome(800 + v * 5 + c); crowns.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, cr, ch, Gc }); }
    const at = (geo, c) => geo.translate(c.x, 0, c.z);
    const near = { geo: mergeGeos([near0.geo, ...crowns.map((c) => at(columnGeo(c.Gc, c.cr, H0 - 10, H0 + c.ch, Math.round(JN / 2.4), 1.6).geo, c))]), rim: near0.rim };
    const far = { geo: mergeGeos([far0.geo, ...crowns.map((c) => at(columnGeo(c.Gc, c.cr, H0 - 10, H0 + c.ch, 10, 6).geo, c))]), rim: far0.rim };
    const crownCaps = (rings) => crowns.map((c) => at(capGeo(columnGeo(c.Gc, c.cr, H0 - 10, H0 + c.ch, 24, 4).rim, H0 + c.ch, 330 + v, { rings, crown: 3, over: 1.2, drape: 4 }), c));
    // [karst4] the crown: the trees' spots once per shape; the near cap and the far one (the impostor past the trees' range)
    // are the same blobs, so the silhouette holds from the road to the mist
    const surf = (th, d) => natR(G, R0, th, H0 - d, 0, H0), brow = G.brow, spots = interleave(crownSpots(surf, brow, 300 + v, { n: 52, spill: 0.22, spillDepth: 16 }), 300 + v);
    const capN = crownGeo(surf, brow, spots, 300 + v, { detail: 1, J: Math.round(JN * 0.6), rings: 6, spillDepth: 16, hang: Math.round(30 * LK), blobK: 0.45, shade: 0.7, oy: H0 }), capF = crownGeo(surf, brow, spots.slice(0, 30), 300 + v, { detail: 0, J: 20, rings: 3, spillDepth: 16, hang: 8, blobK: 1.05, oy: H0 }), capP = crownGeo(surf, brow, spots.slice(0, 14), 300 + v, { detail: 0, J: 14, rings: 2, spillDepth: 16, hang: 0, blobK: 1.2, oy: H0 });   // [karstv2] far caps: 30 crowns (they were 3x the far rock's triangles); the probe's: 14
    variants.push({ G, surf, brow, spots, rimR: near0.rim.reduce((a, q) => a + q[1], 0) / near0.rim.length, near: near.geo, far: far.geo, cap: mergeGeos([capN, ...crownCaps(4), ledgeGeo(G, R0, 0, H0, 500 + v, { rate: 1.2, max: Math.round(200 * LK), top: H0 - brow * 0.6 })]), capFar: mergeGeos([capF, ...crownCaps(2), ledgeGeo(G, R0, 0, H0, 500 + v, { rate: 0.7, max: 28, top: H0 - brow * 0.6 })]), capProbe: capP });
  }
  const R = rng(4242), list = [];
  // q: { x, z, r (footprint), sc (across), ys (height share of H0), y (base) }
  const tryPlace = (x, z, sc, ys, o = {}) => {
    const fl = floorAt(x, z), side = sideAt(x, z);
    if (!o.edge) {
      if (side !== null && side > fl + 25 && (side > fl + 170 || R() < 0.5)) return null;   // on the massif (its lower slopes break into pillars too)
      if (side === null && ((x - cxm) * ux + (z - czm) * uz) > 400) return null;            // beyond the bake, on the mountain's side
    }
    const r = R0 * sc * 1.45;
    for (const h of hero) if (Math.hypot(x - h.x, z - h.z) < h.r + r + 12) return null;
    if (!o.sat) for (const q of list) if (!q.sat && Math.hypot(x - q.x, z - q.z) < (q.r + r) * 0.8 + 8) return null;
    if (roadDist(x, z, r + 60) < r + 14) return null;
    const q = { x, z, r, sc, ys, far: !!o.far, y: fl - 12, sat: !!o.sat, kind: o.kind || 'col' }; list.push(q); return q;
  };
  // [karst4] the exact clearance of a field column (variant v at x, z, base y0, scale sc across, ys up) from the road: its
  // widest radius over all bearings at the road's height (+6 m for the plants and the trees leaning off the crown), plus
  // half the road and a margin; over the top, the crown's spread up to 20 m above it
  const prof = variants.map((v) => { const out = []; for (let h = 0; h <= H0; h += 2) { let m = 0; for (let k = 0; k < 24; k++) m = Math.max(m, natR(v.G, R0, k * TAU0 / 24, h, 0, H0)); out.push(m); } return out; });
  const clash = (x, z, y0, sc, ys, v) => {
    const lim = R0 * sc * 1.6 + 20;
    for (let i = Math.floor((x - lim) / B); i <= Math.floor((x + lim) / B); i++) for (let j = Math.floor((z - lim) / B); j <= Math.floor((z + lim) / B); j++) for (const [px, pz, py] of bins.get(key(i, j)) || []) {
      const h = (py - y0) / ys; if (h < -2 || py > y0 + H0 * ys + 20) continue;
      const rad = prof[v][Math.min(prof[v].length - 1, Math.max(0, Math.round(h / 2)))] * sc + 6;
      if (Math.hypot(px - x, pz - z) < rad + 6) return true;
    }
    return false;
  };
  // the near field in stands (a slow noise opens valleys between them): thin needles, massive blocky towers, ordinary
  // columns, and fused groups of two to five; then a sparse far ring of silhouettes
  for (let gx = b.minX - 1400; gx < b.maxX + 1400; gx += 150) for (let gz = b.minZ - 1400; gz < b.maxZ + 1400; gz += 150) {
    const x = gx + (R() - 0.5) * 130, z = gz + (R() - 0.5) * 130, cl = fbm2(x * 0.0019 + 3, z * 0.0019 - 5, 3);
    // [karstv3] sharper stands and wider gaps between them (an even scatter read as a forest of sticks from above); fewer
    // needles, more massive blocks, a wider spread of heights, more fused bundles
    if (R() > 0.03 + 0.97 * Math.min(1, Math.max(0, (cl - 0.45) / 0.14))) continue;
    const t = R();
    if (t < 0.1) tryPlace(x, z, 0.32 + R() * 0.2, 0.7 + R() * 0.6, { kind: 'needle' });
    else if (t < 0.38) tryPlace(x, z, 1.0 + R() * 0.9, 0.35 + R() * 0.55, { kind: 'tower' });
    else if (t < 0.6) tryPlace(x, z, 0.55 + R() * 0.55, 0.35 + R() * 0.9);
    else {
      const sc = 0.6 + R() * 0.4, q = tryPlace(x, z, sc, 0.6 + R() * 0.6, { kind: 'group' });
      if (q) { const ns = 1 + Math.floor(R() * 4); for (let k = 0; k < ns; k++) { const a = R() * TAU0, s2 = sc * (0.35 + R() * 0.45), d = (q.r + R0 * s2 * 1.45) * (0.45 + R() * 0.15); tryPlace(x + Math.cos(a) * d, z + Math.sin(a) * d, s2, q.ys * (0.45 + R() * 0.7), { sat: true }); } }
    }
  }
  // the massif's own edge breaks into columns: where the baked slope is steep, towers stand against the face (they also
  // hide the height field's stretched cliffs)
  if (S) for (let j = 2; j < S.h - 2; j += 9) for (let i = 2; i < S.w - 2; i += 9) {   // [karst4] (9: with the call back in, 7 placed 206 columns)
    const x = S.ox + (i + (R() - 0.5) * 5) * S.cell, z = S.oz + (j + (R() - 0.5) * 5) * S.cell, ii = Math.round((x - S.ox) / S.cell), jj = Math.round((z - S.oz) / S.cell);
    if (ii < 1 || jj < 1 || ii >= S.w - 1 || jj >= S.h - 1) continue;
    const gx = (S.data[jj * S.w + ii + 1] - S.data[jj * S.w + ii - 1]) / (2 * S.cell), gz = (S.data[(jj + 1) * S.w + ii] - S.data[(jj - 1) * S.w + ii]) / (2 * S.cell), g = Math.hypot(gx, gz);
    const fl = floorAt(x, z), M = S.data[jj * S.w + ii]; if (g < 0.9 || M < fl + 60) continue;
    if (roadDist(x, z, 900) >= 900) continue;
    let up = M; for (let dj = -6; dj <= 6; dj += 2) for (let di = -6; di <= 6; di += 2) { const q = S.data[Math.min(S.h - 1, Math.max(0, jj + dj)) * S.w + Math.min(S.w - 1, Math.max(0, ii + di))]; if (q > up) up = q; }
    const sc = 0.8 + R() * 0.6, top = Math.min(up + 4 + R() * 16, M + 140), ys = Math.max(0.3, (top - (fl - 12)) / (H0 * 0.95));   // up to the brow of the face it stands against (it hides the stretched cliff)
    // [karst4] back in (c6ccb6b's comment had swallowed the call): only where the column, its crown and what hangs off it
    // stay clear of the road at every height (the road climbs the massif above some of them)
    if (!clash(x, z, fl - 12, sc, ys, list.length % VAR)) { if (tryPlace(x, z, sc, ys, { edge: true, kind: 'edge' })) stats.edge = (stats.edge || 0) + 1; } else stats.edgeClear = (stats.edgeClear || 0) + 1;
  }
  // [karstv3] (the far ring of 170 silhouettes is gone: mountains and the horizon strip stand there now)
  // [karstv3] the user: "way too many pillars ... just a few pillars that are much more realistic, like there would actually
  // more likely be in real life". Of the candidates, keep the columns standing 70-480 m from a structure (where they are
  // seen from the bridges and the coils: the classic view), nearest first, a few satellites fused to them, and a handful of
  // the columns eroded off the massif's edge nearest the road; the mountains (karst_terrain.js) fill the rest
  {
    const sk = []; for (const g of (tr.tags || [])) if (['arch', 'gate', 'needle', 'spiral', 'viaduct', 'wrap', 'sky'].includes(g.tag)) for (let s = g.s0; s <= g.s1; s += 15) sk.push([tr.x(s), tr.z(s)]);
    const dSky = (q) => sk.reduce((m, p) => Math.min(m, Math.hypot(q.x - p[0], q.z - p[1])), 1e9);
    const main = list.filter((q) => !q.far && !q.sat && q.kind !== 'edge').map((q) => [q, dSky(q)]).filter(([, d]) => d > 70 && d < 480).sort((a, b) => a[1] - b[1]).slice(0, 16).map(([q]) => q);
    const sats = list.filter((q) => q.sat && main.some((m) => Math.hypot(m.x - q.x, m.z - q.z) < (m.r + q.r) * 1.3)).slice(0, 6);
    const edges = list.filter((q) => q.kind === 'edge').map((q) => [q, roadDist(q.x, q.z, 400)]).sort((a, b) => a[1] - b[1]).slice(0, 6).map(([q]) => q);
    stats.fieldCand = list.length; list.length = 0; list.push(...main, ...sats, ...edges);
  }
  stats.field = list.length;
  stats.fieldClash = list.filter((q, i) => clash(q.x, q.z, q.y, q.sc, q.ys, i % VAR)).length;   // [karst4] (should be 0: dev check)
  // instanced: per variant a near and a far mesh (and caps), the instances re-sorted round the camera every half second
  const groups = variants.map((v) => {
    const mk = (geo, mat, n, cast) => { const im = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); im.count = 0; im.frustumCulled = false; im.castShadow = cast; im.receiveShadow = true; level.root.add(im); return im; };
    return { v, items: [], near: null, far: null, nearCap: null, farCap: null, mk };
  });
  list.forEach((q, i) => { const g = groups[i % VAR]; q.v = i % VAR; q.yaw = R() * TAU0; q.tint = 0.8 + R() * 0.26; q.lean = roadDist(q.x, q.z, 320) >= 320 ? [(R() - 0.5) * 0.06, (R() - 0.5) * 0.06] : [0, 0]; g.items.push(q); });   // [karstv3] columns well off the road lean up to 1.7 deg
  for (const g of groups) {
    const n = g.items.length;
    g.near = g.mk(g.v.near, mRock, n, false); g.far = g.mk(g.v.far, mRock, n, false); g.nearCap = g.mk(g.v.cap, mCanopyF, n, false); g.farCap = g.mk(g.v.capFar, mCanopyF, n, false);
    g.near.name = 'karst:field-near'; g.far.name = 'karst:field-far';
    g.mats = g.items.map((q) => { Q.setFromEuler(EU.set(q.lean[0], q.yaw, q.lean[1], 'YXZ')); M4.compose(V3.set(q.x, q.y, q.z), Q, SC.set(q.sc, q.ys, q.sc)); return M4.clone(); });
    g.items.forEach((q, i) => { COL.setScalar(q.tint); });
    // [karstv2] the car's reflection probe sees every column through its far version (reflect.js layers): the near
    // columns' full detail cost ~3.8 M triangles in each probe face (docs/PERF.md)
    g.near.userData.noProbe = g.nearCap.userData.noProbe = g.far.userData.noProbe = g.farCap.userData.noProbe = true;
    g.probe = g.mk(g.v.far, mRock, n, false); g.probeCap = g.mk(g.v.capProbe, mCanopyF, n, false);
    g.probe.userData.probeOnly = g.probeCap.userData.probeOnly = true; g.probe.name = 'karst:field-probe'; g.probeCap.name = 'karst:field-probe-cap';
    g.items.forEach((q, i) => { g.probe.setMatrixAt(i, g.mats[i]); g.probeCap.setMatrixAt(i, g.mats[i]); COL.setScalar(q.tint); g.probe.setColorAt(i, COL); g.probeCap.setColorAt(i, COL.setScalar(0.85 + (q.tint - 0.86) * 0.8)); });
    g.probe.count = g.probeCap.count = n;
  }
  // ---------------------------------------------------------------- forests on the crowns of the columns near the road
  // (real trees, with the clustered far versions instProp makes; on the dome, thinning toward the brow)
  {
    // [karst4] the variant's crown spots (the cap's blobs are the same), tree size and count by the column's girth
    const RT = rng(515), lists = [], Qy = new THREE.Quaternion();
    for (const g of groups) g.items.forEach((q, i) => {
      if (q.far || roadDist(q.x, q.z, 750) >= 750) return;
      const v = variants[q.v], kb = Math.min(1.2, Math.max(0.6, Math.sqrt(q.sc))), m = Math.round(v.spots.length * Math.min(1, Math.max(0.25, (q.sc / kb) ** 2 * 0.75)) * (q.kind === 'edge' ? 0.4 : 1));   // the massif's edge columns: a wall of crowns, the blobs carry it
      crownTreeItems(v.spots, g.mats[i], Qy.setFromAxisAngle(UP, q.yaw), lists, RT, { k: kb, m, yTop: H0, drop: 0.3, ymap: (y) => crownY(y, q.ys) });
    });
    stats.crownTrees = 0;
    for (const k of [0, 1, 3, 4, 5]) if (lists[k]) { pineItems.push(...lists[k].map((it) => (k >= 3 ? [it[0], it[1], it[2], 0, it[4] * 1.1, it[5], it[6]] : it))); lists[k] = null; }
    for (let k = 0; k < CROWN_KINDS.length; k++) if (lists[k] && lists[k].length) stats.crownTrees += await instProp(level, A, CROWN_KINDS[k][0], lists[k], { chunk: true, far: Math.round((LK < 0.9 ? 820 : 1300) * LK), lodDist: Math.round(150 * LK), cast: false, lod: CROWN_KINDS[k][8] || undefined }).catch(() => 0);
  }
  // ---------------------------------------------------------------- [karstv2] the massif's forest canopy
  // Seen from the bridges, the coils and any high camera the plateau read as bald turf with a few trees. Out past the road's
  // own trees and scatter (22 m), every gentle slope on the massif carries a closed canopy: lumpy crowns 10-19 m across (overlapping) in
  // the forest material, chunked for culling (cheap: 20 triangles a crown, no shadows).
  if (T && T.height && S) {
    const RF = rng(4711), step = 12.5 / Math.sqrt(Math.min(1, LK + 0.1)), CH = 360, chunks = new Map(), ico = new THREE.IcosahedronGeometry(1, 0), ip = ico.attributes.position;
    let nb = 0;
    for (let z = S.oz + 4; z < S.oz + (S.h - 1) * S.cell - 4; z += step) for (let x = S.ox + 4; x < S.ox + (S.w - 1) * S.cell - 4; x += step) {
      const px = x + (RF() - 0.5) * step * 0.9, pz = z + (RF() - 0.5) * step * 0.9, h = T.height(px, pz);
      if (!Gd.inBake(px, pz)) continue;   // [kveg] past the baked ground the drawn ground falls away under it (the floating forest at the route's ends)
      const fl0 = floorAt(px, pz); if (!(h > fl0 - 5)) continue; if (h < fl0 + 70 && RF() < 0.55) continue;   // [karstv3] the gorge floors forested too (sparser: bigger crowns), not a pale plain under the mist
      const gx = T.height(px + 3, pz) - T.height(px - 3, pz), gz = T.height(px, pz + 3) - T.height(px, pz - 3); if (Math.hypot(gx, gz) / 6 > 0.75) continue;   // the faces stay rock
      { const rd = roadDist(px, pz, 1300); if (rd < 170 || rd >= 1300) continue; }   // ([karstv5] 45 m: close up the crowns read as faceted green boulders; [karstv9] 170 m: still "weird geometric green shapes" to the user driving past; nearer the trees themselves stand)   // [karstv3] (out to 1.3 km: the mountains beyond read through the mist)
      const r = 6.5 + RF() * 5, fl = 0.45 + RF() * 0.25, sh = 0.26 + RF() * 0.34, key = Math.floor(px / CH) * 1000 + Math.floor(pz / CH), rot = RF() * TAU0;
      let c = chunks.get(key); if (!c) chunks.set(key, (c = { pos: [], col: [] }));
      for (let i = 0; i < ip.count; i++) {
        const vx = ip.getX(i), vy = ip.getY(i), vz = ip.getZ(i), k = 0.75 + 0.5 * fbm2(vx * 1.7 + px * 0.3, vz * 1.7 + vy + pz * 0.3, 2), cr = Math.cos(rot), sr = Math.sin(rot);
        const ax = (vx * cr - vz * sr) * r * k, az = (vx * sr + vz * cr) * r * k, ay = vy * r * fl * k;
        c.pos.push(px + ax, h + r * fl * 0.55 + ay, pz + az); const a = sh * (0.55 + 0.45 * (vy * 0.5 + 0.5)); c.col.push(a, a, a);
      }
      nb++;
    }
    for (const c of chunks.values()) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c.col, 3)); g.computeVertexNormals(); g.computeBoundingSphere();
      addMesh(g, mCanopy, 'karst:massif-canopy', false).userData.noProbe = true;   // (the car's probe sees the terrain's own green there)
    }
    stats.massifCanopy = nb;
  }
  // ---------------------------------------------------------------- [karstv3] landmarks: a pagoda on a far ridge, a pavilion
  // on a mountain shoulder (the user's Sketchfab downloads, decimated in Blender: tools/env/scripts/bl_karst_landmark.py).
  // Far from the road (no collision needed); placed on the highest ground in a ring round a signature spot, so they stand
  // against the sky and the mist like the temples on Tianzi and Huangshi peaks.
  if (T && T.height) {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); const root = (import.meta.env && import.meta.env.DEV) ? '/' : ((import.meta.env && import.meta.env.BASE_URL) || './');
    const load = (n) => new Promise((res) => new GLTFLoader().load(root + 'drift/props/' + n + '.glb', (g) => res(g.scene), undefined, () => res(null)));
    const peak = (cx, cz, r0, r1) => { let best = null; for (let k = 0; k < 900; k++) { const a = k * 2.39996, d = r0 + (r1 - r0) * ((k * 0.618) % 1), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, h = T.height(x, z); if (!(h > -1e5)) continue; if (roadDist(x, z, 200) < 200) continue; const g = Math.hypot(T.height(x + 6, z) - T.height(x - 6, z), T.height(x, z + 6) - T.height(x, z - 6)) / 12; if (g > 0.35) continue; if (!best || h > best[2]) best = [x, z, h]; } return best; };
    const put = (obj, at, height, yaw, name) => { if (!obj || !at) return null; const bb = new THREE.Box3().setFromObject(obj), sz = bb.getSize(new THREE.Vector3()), k = height / Math.max(1e-3, sz.y);
      obj.scale.setScalar(k); obj.position.set(at[0] - (bb.min.x + sz.x / 2) * k, at[2] - bb.min.y * k - 0.5, at[1] - (bb.min.z + sz.z / 2) * k); obj.rotation.y = 0; const w = new THREE.Group(); w.add(obj); w.name = name;
      w.position.set(0, 0, 0); obj.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; o.userData.noProbe = true; } }); level.root.add(w);
      // turn it about its own spot
      const c = new THREE.Vector3(at[0], 0, at[1]); w.position.sub(c).applyAxisAngle(UP, yaw).add(c); w.rotation.y = yaw; return [at[0], at[2], at[1]]; };
    const arch = tags('arch')[0], bal = tags('ledge')[0];
    const [pg, pv] = await Promise.all([load('karst_pagoda'), load('karst_pavilion')]);
    if (arch) stats.pagoda = put(pg, peak(tr.x(arch.s0), tr.z(arch.s0), 700, 1500), 44, 0.6, 'karst:pagoda');
    if (bal) stats.pavilion = put(pv, peak(tr.x((bal.s0 + bal.s1) / 2), tr.z((bal.s0 + bal.s1) / 2), 260, 520), 9, 1.9, 'karst:pavilion');
  }
  // ---------------------------------------------------------------- plants rooted in every ledge and cleft
  {
    const cling = [], tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
    const local = variants.map((v, k) => clingAnchors(v.G, R0, 0, H0, 900 + k, { n: Math.round(18 * Math.min(1, LK + 0.1)) }));
    // [karst4] and a band of shrubs and ferns hanging down the top of the wall, under the crown
    for (const [k, v] of variants.entries()) for (const a of crownClingAnchors(v.surf, v.brow, 950 + k, { n: Math.round(22 * Math.min(1, LK + 0.1)), depth: 22 })) local[k].push([a[0], a[1] + H0, a[2], a[3], a[4], a[5], a[6]]);
    for (const g of groups) g.items.forEach((q, i) => {
      if (q.far || roadDist(q.x, q.z, 650) >= 650) return;
      if (q.kind === 'edge') return;   // [karst4] the massif's edge columns: their crown's own hanging clumps, no instanced plants
      const Mi = g.mats[i], la = local[q.v];
      for (const a of la) {
        const ay = crownY(a[1], q.ys);   // [karst4] on the column's low crown
        tmp.set(a[0], ay, a[2]).applyMatrix4(Mi); tmp2.set(a[0] + Math.cos(a[3]), ay, a[2] + Math.sin(a[3])).applyMatrix4(Mi);
        if (tmp.y < floor + 40) continue;
        cling.push([tmp.x, tmp.y, tmp.z, Math.atan2(tmp2.z - tmp.z, tmp2.x - tmp.x), a[4], a[5] * (0.8 + 0.4 * ((i * 7 + a[1]) % 1)), a[6]]);
      }
    });
    for (const hp of heroCols) {
      const skip = (x, y, z) => roadNear3(hp.x + x, y, hp.z + z, 12, 9);
      for (const a of clingAnchors(hp.G, hp.R, hp.y0, hp.yT, hp.seed, { n: hp.n, skip })) cling.push([hp.x + a[0], a[1], hp.z + a[2], a[3], a[4], a[5], a[6]]);
    }
    for (const [k, c] of heroCrowns.entries()) for (const a of crownClingAnchors(c.surf, c.brow, 970 + k, { n: Math.round(c.spots.length * 0.6), depth: Math.max(4, c.spill + 4) })) cling.push([c.x + a[0], c.yT + a[1], c.z + a[2], a[3], a[4], a[5], a[6]]);
    if (ctx.archCling) cling.push(...ctx.archCling);
    if (ctx.heroColsX) { const hp = ctx.heroColsX; for (const a of clingAnchors(hp.G, hp.R, hp.y0, hp.yT, 64, { n: 50 })) cling.push([hp.x + a[0], a[1], hp.z + a[2], a[3], a[4], a[5], a[6]]); }
    // [karstv3] the western oak and the Florida pine among the cling plants become cliff pines leaning out of the face
    { const Qa = new THREE.Quaternion(), Qb = new THREE.Quaternion(), X = new THREE.Vector3(), ZA = new THREE.Vector3(0, 0, 1);
      for (let i = cling.length - 1; i >= 0; i--) { const c = cling[i]; if (c[4] !== 2 && c[4] !== 3) continue; cling.splice(i, 1);
        const b = c[3]; Qa.setFromAxisAngle(UP, -b); Qb.setFromAxisAngle(ZA, -(0.25 + c[6] * 0.4)); const q = Qa.clone().multiply(Qb);   // the lean side (+x) out of the face
        pineItems.push([c[0], c[1], c[2], 0, 0.45 + c[5] * 0.5, null, q]); } }
    vegDbg(level, 'cling', cling);   // [kveg]
    stats.cling = await clingPlants(level, A, cling, { far: Math.round(430 * Math.min(1, LK + 0.1)) }).catch((e) => { console.warn('[karst] cling plants failed', e); return 0; });
    // [karstv4] cliff pines along the mountain road: on the cut banks above it and the slopes falling away below it (never on
    // ground the car can reach: at least 2.5 m over the road or 4 m under it), leaning out down the slope
    if (T && T.height) {
      // (not on the ladders either: between their stacked legs every slope is another leg's verge)
      const RP = rng(6161), SKY = ['arch', 'gate', 'needle', 'spiral', 'viaduct', 'wrap', 'sky', 'ladder'], Qa = new THREE.Quaternion(), Qb = new THREE.Quaternion(), ZA = new THREE.Vector3(0, 0, 1);
      let np = 0;
      for (let s0 = road.sStart - 20; s0 < road.sFinish + 20; s0 += 6.5) {
        if (tr.tags.some((g) => SKY.includes(g.tag) && s0 > g.s0 - 25 && s0 < g.s1 + 25)) continue;
        for (const sd of [-1, 1]) {
          if (RP() > 0.5) continue;
          const off = tr.val('rw', s0) + 9 + Math.pow(RP(), 1.4) * 40, p = road.pose(s0, sd * off), h = T.height(p.x, p.z), yr = tr.y(s0);
          if (!(h > yr + 4 || h < yr - 4)) continue;
          if (roadDist(p.x, p.z, 7) < 7 || overKeep(p.x, p.z)) continue;   // (another leg of the road; [karstv6] an overhang's roof)
          const gx = T.height(p.x + 2, p.z) - T.height(p.x - 2, p.z), gz = T.height(p.x, p.z + 2) - T.height(p.x, p.z - 2), g = Math.hypot(gx, gz) / 4;
          if (g < 0.2 || g > 1.6) continue;
          const out = road.pose(s0, sd * (off + 5)), awayB = Math.atan2(out.z - p.z, out.x - p.x);
          const down = h > yr ? awayB : Math.atan2(-gz, -gx);   // the bearing down the slope ([karstv4] above the road: away from it, never out over the tarmac)
          Qa.setFromAxisAngle(UP, -down); Qb.setFromAxisAngle(ZA, -(0.15 + Math.min(0.5, g * 0.35) + RP() * 0.2));
          { const gq = Gd.drop(p.x, p.z, h + 3, h - 6); if (!gq || gq.y > h + 0.6 || Gd.cover(p.x, gq.y, p.z, 4)) continue; pineItems.push([p.x, gq.y - 0.3, p.z, 0, 0.7 + RP() * 0.6, null, Qa.clone().multiply(Qb)]); np++; }   // [kveg] on the drawn ground, never under a lip
        }
      }
      stats.roadPines = np;
      // [karstv5] the cliff faces along the road (the user: a flat terraced wall): small pines leaning out of them, ferns and
      // shrubs in their joints and on their ledges, on the faces above the road and the falls below it (out of reach)
      const face = [];
      for (let s0 = road.sStart - 20; s0 < road.sFinish + 20; s0 += 4.5) {
        if (tr.tags.some((g) => SKY.includes(g.tag) && s0 > g.s0 - 25 && s0 < g.s1 + 25)) continue;
        for (const sd of [-1, 1]) {
          const off = tr.val('rw', s0) + 8 + Math.pow(RP(), 1.2) * 60, p = road.pose(s0, sd * off), h = T.height(p.x, p.z), yr = tr.y(s0);
          if (!(h > yr + 4 || h < yr - 6) || roadDist(p.x, p.z, 8) < 8 || overKeep(p.x, p.z)) continue;
          const gx = T.height(p.x + 2, p.z) - T.height(p.x - 2, p.z), gz = T.height(p.x, p.z + 2) - T.height(p.x, p.z - 2), g = Math.hypot(gx, gz) / 4;
          if (g < 1.0 || g > 4.5) continue;   // the faces
          const down = Math.atan2(-gz, -gx), u = RP();
          if (!Gd.inBake(p.x, p.z) || Gd.cover(p.x, h, p.z, 3)) continue;   // [kveg] not under a lip
          if (u < 0.22) { Qa.setFromAxisAngle(UP, -down); Qb.setFromAxisAngle(ZA, -(0.5 + RP() * 0.45)); pineItems.push([p.x, h - 0.4, p.z, 0, 0.4 + RP() * 0.4, null, Qa.clone().multiply(Qb)]); np++; }
          else if (g > 1.35) continue;   // [kveg] the steep faces: moss on the rock (mossDecals), no fern clumps stuck out of them
          else if (u < 0.75) face.push([p.x, h - 0.3, p.z, down, 1, 1.4 + RP() * 1.2, 0.12 + RP() * 0.2]);   // ferns on the ledges and in the joints, upright
          else face.push([p.x, h - 0.4, p.z, down, 0, 1.0 + RP() * 1.4, 0.08 + RP() * 0.15]);                    // shrubs on the ledges
        }
      }
      stats.facePlants = face.length; stats.roadPines = np;
      vegDbg(level, 'face', face);   // [kveg]
      if (face.length) await clingPlants(level, A, face, { far: Math.round(380 * Math.min(1, LK + 0.1)) }).catch(() => 0);
    }
    // [karstv4] bamboo groves: in the hollows beside the road and along its lower half, and round the pavilion; only where the
    // car cannot reach them (behind a barrier, up a cut bank or down a slope), a grove of 2-5 clumps 8-13 m tall
    if (KARST_BAMBOO && T && T.height) {
      // [karstv5] groves: in the hollows and gullies beside the road and at the foot of its cliffs, along the lower half of the
      // road, at the approaches to the arch, round the pavilion. Never in reach without a collider: off the road by 7 m+, and
      // a grove within 16 m of any leg gets a solid circle the size of its clumps' footprint
      const RB = rng(7373), SKY = ['arch', 'gate', 'needle', 'spiral', 'viaduct', 'wrap', 'sky'], groves = [], yLow = Math.min(tr.y(road.sStart), tr.y(road.sFinish)) + 170;
      const add = (x, z) => { const h = T.height(x, z); if (!(h > -1e5) || roadDist(x, z, 10.5) < 10.5 || overKeep(x, z)) return false; for (const g of groves) if (Math.hypot(g.x - x, g.z - z) < 7) return false; groves.push({ x, y: h, z }); return true; };
      const gully = (x, z, h) => (T.height(x + 12, z) + T.height(x - 12, z) + T.height(x, z + 12) + T.height(x, z - 12)) / 4 - h;   // > 0: a hollow
      const cliffFoot = (x, z, h) => { let m = 0; for (let k = 0; k < 6; k++) { const a = k * 1.047; m = Math.max(m, T.height(x + Math.cos(a) * 10, z + Math.sin(a) * 10) - h); } return m > 6; };
      for (let s0 = road.sStart; s0 < road.sFinish; s0 += 8) {
        if (tr.tags.some((g) => SKY.includes(g.tag) && s0 > g.s0 - 25 && s0 < g.s1 + 25)) continue;
        const yr = tr.y(s0), low = yr < yLow;
        for (const sd of [-1, 1]) {
          const off = tr.val('rw', s0) + 9 + RB() * 24, p = road.pose(s0, sd * off), h = T.height(p.x, p.z);
          const n = Math.hypot(T.height(p.x + 2, p.z) - T.height(p.x - 2, p.z), T.height(p.x, p.z + 2) - T.height(p.x, p.z - 2)) / 4; if (n > 0.9) continue;   // not on a face
          const want = (gully(p.x, p.z, h) > 0.8 ? 0.5 : cliffFoot(p.x, p.z, h) ? 0.4 : low ? 0.12 : 0.03) * 1.35;   // [kveg] a third more groves
          if (RB() < want) add(p.x, p.z);
        }
      }
      const arch = tags('arch')[0]; if (arch) for (let s0 = arch.s0 - 90; s0 < arch.s0 - 15; s0 += 9) for (const sd of [-1, 1]) if (RB() < 0.6) { const p = road.pose(s0, sd * (tr.val('rw', s0) + 8 + RB() * 14)); add(p.x, p.z); }   // the approach to the arch and the gate
      if (stats.pavilion) { const [px, py, pz] = stats.pavilion; for (let k = 0; k < 12; k++) { const a = RB() * 6.283, d = 14 + RB() * 30, x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d; if (Math.abs(T.height(x, z) - py) < 10) add(x, z); } }
      // [karstv6] the verge plan's terraces: a grove against the wall at the back of every wide one, 20-40 m apart
      for (const zn of terraces) for (let s0 = zn.s0 + 8; s0 < zn.s1 - 8; s0 += 20 + RB() * 20) { const bench = vergeBench(zn.side, s0), u = tr.val('rw', s0) + 1.8 + bench - 1.8; if (bench < 4 || u < 10.6) continue; const p = road.pose(s0, zn.side * u); add(p.x, p.z); }
      // [kveg] (the grove near the road was a 3.5 m solid circle: an instant hard stop. Now every culm within reach breaks
      // on its own: karst_bamboo.js.) Each culm stands on the drawn ground, off the road, behind the barriers, never under rock
      const bGround = (x, z, y) => { const g = Gd.drop(x, z, y + 8, y - 14); return g && !g.rock && !Gd.cover(x, g.y, z, 16) ? g : null; };
      const bOk = (x, z) => wallClear(x, z, 0.6) && !overKeep(x, z) && Gd.inBake(x, z);
      stats.bamboo = await karstBamboo(level, groves, { far: Math.round(560 * Math.min(1, LK + 0.1)), ground: bGround, okAt: bOk, roadDist, reach: 28, density: LK < 0.9 ? 0.8 : 1 }).catch((e) => { console.warn('[karst] bamboo failed', e); return 0; });
    }
    // [karstv7] a pine within reach of the road is solid at its trunk (the varied verges put more of them on the walls and
    // terraces beside it: the audit found 65 drawn only)
    const PT = [0, 1, 2, 3, 4, 5].map((v) => pineGeo(9100 + v * 37).pts);   // [kveg2] karstPines' six trunks (item i is variant i % 6)
    { let nc = 0; for (const it of pineItems) { const rd = roadDist(it[0], it[2], 25); if (rd >= 25 || rd < 6.5) continue;   /* [kveg2] 25 m: past an open edge the car reaches ~19 m (the audit: 28 trunks at 15-23 m) */ level.solids.push({ x: it[0], z: it[2], r: Math.max(0.3, 0.45 * (it[4] || 1)), rigid: true }); nc++; if (it[6] && it[6].isQuaternion) { const t1 = PT[pineItems.indexOf(it) % 6], sc = it[4] || 1, q = new THREE.Vector3().copy(t1[1]).multiplyScalar(0.6 * sc).applyQuaternion(it[6]); if (Math.hypot(q.x, q.z) > 0.3) { level.solids.push({ x: it[0] + q.x, z: it[2] + q.z, r: Math.max(0.3, 0.4 * sc), rigid: true }); nc++; } } } stats.pineColliders = nc; }   // (none within 6.5 m of a line: never on the road)   // [kveg2] and up its leaning trunk (a face pine's trunk leaves its foot at once)
    // [kveg] and where a leaning trunk itself passes through the corridor at body height (the audit: 19 cliff pines' trunks
    // there drawn only, rooted on a bank above or below and leaning over the verge): a post at each such point of the trunk,
    // only at its own height (y0 / y1), so a car on the road under a trunk high over it passes
    { let nt = 0; const P = new THREE.Vector3(), Q0 = new THREE.Vector3(), Q1 = new THREE.Vector3(), M = new THREE.Matrix4(), S1 = new THREE.Vector3(), pr = {}, done = [];
      const trunks = PT;
      pineItems.forEach((it, i) => {
        if (roadDist(it[0], it[2], 30) >= 30) return;
        const sc = it[4] || 1, pts = trunks[i % 6]; M.compose(P.set(it[0], it[1], it[2]), it[6] && it[6].isQuaternion ? it[6] : new THREE.Quaternion(), S1.setScalar(sc));
        for (let k = 0; k < pts.length - 1; k++) {
          Q0.copy(pts[k]).applyMatrix4(M); Q1.copy(pts[k + 1]).applyMatrix4(M); const L = Q0.distanceTo(Q1), rr = Math.max(0.2, 0.3 * (1 - (k + 0.5) * 0.16) * sc);
          for (let d = 0; d <= L; d += 0.4) {
            P.copy(Q0).lerp(Q1, L > 0 ? d / L : 0); tr.project(P.x, P.z, -1, pr);
            const yr = tr.y(pr.s), rw = tr.val('rw', pr.s); if (P.y < yr - 0.3 || P.y > yr + 1.6 || Math.abs(pr.t) > rw + 17) continue;
            if (done.some((q) => Math.hypot(q[0] - P.x, q[1] - P.z) < 0.35)) continue; done.push([P.x, P.z]);
            level.solids.push({ x: P.x, z: P.z, r: rr, rigid: true, y0: P.y - 0.3, y1: P.y + 0.3 }); nt++;
          }
        }
      });
      stats.pineTrunkColliders = nt; }
    vegDbg(level, 'pines', pineItems, 'tree');   // [kveg]
    stats.pines = karstPines(level, pineItems, mCanopy, { far: Math.round((LK < 0.9 ? 760 : 1100) * LK) });
  }
  // ---------------------------------------------------------------- [karstv5] the user's bamboo bridge and atlas forest
  // the bridge: between two of the kept columns 25-70 m apart (gap between their faces), seen from the road (their middle
  // 90-450 m off it), slung 20-35 m under the lower brow; the atlas forest: camphors on the gentle slopes and Chinese firs on
  // the steeper ones, 18-260 m off the road (beyond the 3D trees), fern and undergrowth clumps along the cuttings
  {
    const cols = list.filter((q) => !q.far).map((q) => ({ x: q.x, z: q.z, r: R0 * q.sc * 1.05, top: q.y + H0 * q.ys }));
    let best = null;
    for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) {
      const A0 = cols[i], B0 = cols[j], d = Math.hypot(A0.x - B0.x, A0.z - B0.z), gap = d - A0.r - B0.r; if (gap < 25 || gap > 70) continue;
      const mx = (A0.x + B0.x) / 2, mz = (A0.z + B0.z) / 2, rd = roadDist(mx, mz, 460); if (rd < 90 || rd >= 450) continue;
      const score = rd + gap * 0.5; if (!best || score < best.score) best = { A0, B0, score };
    }
    if (best) {
      const { A0, B0 } = best, ux = (B0.x - A0.x), uz = (B0.z - A0.z), L = Math.hypot(ux, uz), a = { x: A0.x + ux / L * A0.r * 0.92, z: A0.z + uz / L * A0.r * 0.92 }, bpt = { x: B0.x - ux / L * B0.r * 0.92, z: B0.z - uz / L * B0.r * 0.92 };
      stats.bambooBridge = await karstBambooBridge(level, a, bpt, Math.min(A0.top, B0.top) - 26, {}).catch((e) => { console.warn('[karst] bamboo bridge failed', e); return null; });
    }
    // [kveg] the user: "some of the trees close up are the ChatGPT images turned into weird folds ... only have those far in
    // the background where you won't notice". The forest off the road is real 3D trees out to ~140 m from every leg of the
    // road (the user's gravel-rally pack: black pines for the Masson / Huangshan pine, a cypress for the Chinese weeping
    // cypress, the beech, hornbeam and walnut for the camphor and the evergreen oaks); the atlas cards (camphor, Chinese fir)
    // only beyond 140 m. The fern cards by the road are the 3D fern clumps (ks_fern) now.
    if (T && T.height) {
      const RF2 = rng(8282), SKY = ['arch', 'gate', 'needle', 'spiral', 'viaduct', 'wrap', 'sky'], trees = [], ferns = [], t3 = [];
      const CARD_MIN = 140, slopeAt = (x, z) => Math.hypot(T.height(x + 3, z) - T.height(x - 3, z), T.height(x, z + 3) - T.height(x, z - 3)) / 6;
      const onGround = (x, z, h) => { const g = Gd.drop(x, z, h + 6, h - 10); return g && !g.rock && Math.abs(g.y - h) < 2 && !Gd.cover(x, g.y, z, 10) ? g.y : null; };
      for (let s0 = road.sStart - 20; s0 < road.sFinish + 20; s0 += 5) {
        if (tr.tags.some((g) => SKY.includes(g.tag) && s0 > g.s0 - 20 && s0 < g.s1 + 20)) continue;
        for (const sd of [-1, 1]) {
          for (let k = 0; k < 2; k++) {   // the near and mid forest, 3D: 20-140 m off the road
            if (RF2() > (LK < 0.9 ? 0.42 : 0.62)) continue;   // [kveg2] sparser on the laptop tiers (medium, mhigh)
            const off = tr.val('rw', s0) + 20 + Math.pow(RF2(), 1.15) * 120, p = road.pose(s0, sd * off), h = T.height(p.x, p.z);
            if (!(h > floor - 10) || !Gd.inBake(p.x, p.z) || roadDist(p.x, p.z, 26) < 26 || overKeep(p.x, p.z)) continue;   // [kveg2] 26 m: crowns clear of the corridor past an open edge
            const g = slopeAt(p.x, p.z); if (g > 1.1) continue;
            const y = onGround(p.x, p.z, h); if (y === null) continue;
            const u = RF2(), steep = g > 0.45;   // pines on the steep ground and the ridges, broadleaves in the hollows
            const kind = steep ? (u < 0.5 ? 'kt_blackpine' : u < 0.78 ? 'kt_pine' : u < 0.9 ? 'kt_cypress' : 'kt_hornbeam')
              : (u < 0.3 ? 'kt_beech' : u < 0.52 ? 'kt_hornbeam' : u < 0.66 ? 'kt_walnut' : u < 0.82 ? 'kt_blackpine' : u < 0.92 ? 'kt_pine' : 'kt_cypress');
            t3.push([kind, p.x, y - Math.min(0.8, g * 0.45), p.z, RF2() * 6.283, g]);   // (sunk by the slope: the trunk's downhill side stood off it)
          }
          for (let k = 0; k < 2; k++) {   // the far forest: the atlas cards, only past 140 m from every leg
            const off = tr.val('rw', s0) + CARD_MIN + Math.pow(RF2(), 1.1) * 130, p = road.pose(s0, sd * off), h = T.height(p.x, p.z);
            if (!(h > floor - 10) || !Gd.inBake(p.x, p.z) || roadDist(p.x, p.z, CARD_MIN) < CARD_MIN) continue;
            const g = slopeAt(p.x, p.z); if (g > 1.1) continue;
            const fir = g > 0.45 ? RF2() < 0.14 : RF2() < 0.04;   // [karstv6] camphors the most (the firs' cones read as Western spruce in number)
            trees.push([p.x, h - 0.3, p.z, (fir ? 2 : 0) + (RF2() < 0.5 ? 1 : 0), fir ? 14 + RF2() * 10 : 11 + RF2() * 7, RF2() * 6.283]);
          }
          if (RF2() < 0.55) {   // ferns on the cuttings and verges (beyond the shoulder, clear of the barriers, on gentle-enough ground)
            const off = tr.val('rw', s0) + 2.2 + RF2() * 6, p = road.pose(s0, sd * off), h = T.height(p.x, p.z), yr = tr.y(s0);
            const g = Math.hypot(T.height(p.x + 1, p.z) - T.height(p.x - 1, p.z), T.height(p.x, p.z + 1) - T.height(p.x, p.z - 1)) / 2;
            if (g < 0.9 && h > yr - 0.6 && road.railOpen && h < yr + 6 && !overKeep(p.x, p.z) && wallClear(p.x, p.z, 1.1)) { const y = onGround(p.x, p.z, h); if (y !== null) ferns.push([p.x, y - 0.12, p.z, RF2() * 6.283, 1, 1.5 + RF2() * 1.4, RF2() * 0.12]); }
          }
        }
      }
      // [karstv6] ferns and undergrowth over the terraces' flats (the user: "flat ledges ... with grass, shrubs and bamboo")
      for (const zn of terraces) for (let s0 = zn.s0 + 4; s0 < zn.s1 - 4; s0 += 2.2) { const bench = vergeBench(zn.side, s0), rw = tr.val('rw', s0); if (bench < 2.5) continue;
        for (let k = 0; k < 2; k++) { if (RF2() < 0.35) continue; const u = rw + 2.6 + RF2() * (bench - 0.6), p = road.pose(s0 + RF2() * 2, zn.side * u), h = T.height(p.x, p.z), yr = tr.y(s0);
          if (Math.abs(h - yr) < 1.2 && !overKeep(p.x, p.z) && wallClear(p.x, p.z, 1.1)) { const y = onGround(p.x, p.z, h); if (y !== null) ferns.push([p.x, y - 0.12, p.z, RF2() * 6.283, 1, 1.5 + RF2() * 1.8, RF2() * 0.12]); } } }
      stats.atlasForest = karstAtlasForest(level, { trees, ferns: [] }, { farTrees: Math.round(700 * Math.min(1, LK + 0.1)), farFerns: 240 });
      if (ferns.length) stats.ferns3d = await clingPlants(level, A, ferns, { far: Math.round(150 * Math.min(1, LK + 0.1)) })   // [kveg2] (105 m: 240 drew 0.8 M fern triangles)
        .catch(() => 0);
      vegDbg(level, 'cards', trees.map((t) => [t[0], t[1], t[2]]), 'card'); vegDbg(level, 'ferns', ferns);
      // the 3D trees: per species, instanced with a clustered far version, a deep damp green each
      const KT = { kt_blackpine: [0.95, 1.5], kt_pine: [0.95, 1.45], kt_cypress: [0.9, 1.35], kt_beech: [0.95, 1.45], kt_hornbeam: [1.05, 1.6], kt_walnut: [0.9, 1.3] };
      const RT3 = rng(9191), byKind = new Map(); let nCol = 0;
      for (const [kind, x, y, z, yaw] of t3) {
        const [lo, hi] = KT[kind], sc = lo + RT3() * (hi - lo), pine = /pine|cypress/.test(kind), t = 0.66 + RT3() * 0.2;   // the pack's summer greens are light: a damp, deep evergreen
        const col = new THREE.Color(t * (pine ? 0.84 : 0.8), t * (pine ? 0.95 : 0.95), t * (pine ? 0.9 : 0.86));
        (byKind.get(kind) || byKind.set(kind, []).get(kind)).push([x, y - 0.25 * sc, z, yaw, sc, col.getHex()]);
        if (roadDist(x, z, 24) < 24) { level.solids.push({ x, z, r: Math.max(0.25, 0.22 * sc), rigid: true }); nCol++; }   // a trunk within reach: solid
      }
      stats.trees3d = {};
      for (const [kind, list] of byKind) { stats.trees3d[kind] = await instProp(level, A, kind, list, { chunk: true, far: Math.round((LK < 0.9 ? 520 : 900) * LK), lodDist: Math.round((LK < 0.9 ? 80 : 90) * LK), cast: LK >= 0.9 }).catch((e) => { console.warn('[kveg] trees', kind, e); return 0; }); vegDbg(level, 'tree3d:' + kind, list, 'tree'); }   // [kveg2] the clustered far version past ~56 m and no shadows on the laptop tiers
      stats.trees3dCol = nCol;
    }
  }
  // ---------------------------------------------------------------- [karstv9] China's warning signs before the hairpins and sharp bends
  { const ST = ['arch', 'gate', 'needle', 'spiral', 'viaduct', 'wrap', 'sky'], skip = (q) => tr.tags.some((g) => ST.includes(g.tag) && q > g.s0 - 25 && q < g.s1 + 25);
    const bends = karstBends(tr, road, skip); stats.signs = karstWarningSigns(level, bends); stats.bends = bends.map((b) => [Math.round(b.s - road.sStart), b.kind]); }
  // ---------------------------------------------------------------- mist banks in the open air between the columns
  // [karstv2] banks at a few preferred heights (a low blanket on the floor, the middle layer through the columns, a broken
  // high layer under the bridges), wisps rising out of the gorges, collars of mist round the columns (karst_mist.js kinds)
  {
    const RM = rng(919), cards = [], LKm = Math.min(1, LK);
    const gapAt = (x, z, lim = 160) => { let gap = lim; for (const q of list) { const d = Math.hypot(x - q.x, z - q.z) - q.r * 0.8; if (d < gap) gap = d; } for (const h of hero) gap = Math.min(gap, Math.hypot(x - h.x, z - h.z) - h.r * 0.75); return gap; };
    const spot = () => { const x = b.minX - 1200 + RM() * (b.maxX - b.minX + 2400), z = b.minZ - 1200 + RM() * (b.maxZ - b.minZ + 2400), fl = floorAt(x, z), side = sideAt(x, z); return (side !== null && side > fl + 60) ? null : { x, z, fl }; };
    const nBank = Math.round(190 * LKm), nWisp = Math.round(110 * LKm), nWrap = Math.round(300 * LKm);
    for (let k = 0, n = 0; k < 5000 && n < nBank; k++) {
      const p = spot(); if (!p) continue; const gap = gapAt(p.x, p.z) - 10; if (gap < 20) continue;   // (10 m: the banks sway on the wind)
      const u = RM(), y = u < 0.4 ? p.fl + 18 + RM() * 45 : u < 0.82 ? 236 + RM() * 70 : 360 + RM() * 60;
      let r = Math.min(150, gap) * (0.6 + RM() * 0.45);
      // [karstv3] a bank never reaches into a mountain's flank (the slope cut the card in a hard straight line): shrink it
      // until the ground round its rim lies below it, or drop it
      const hiAt = (rr) => { let m = -1e9; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, v = sideAt(p.x + Math.cos(a) * rr, p.z + Math.sin(a) * rr); if (v !== null && v > m) m = v; } return m; };
      for (let t = 0; t < 3 && hiAt(r) > y - r * 0.35; t++) r *= 0.55; if (hiAt(r) > y - r * 0.35 || r < 18) continue;
      cards.push({ x: p.x, y, z: p.z, r, seed: RM(), flat: u < 0.4 ? 0.2 + RM() * 0.15 : 0.22 + RM() * 0.3, kind: 0, op: 0.7 + RM() * 0.5 }); n++;
    }
    for (let k = 0, n = 0; k < 4000 && n < nWisp; k++) {
      const p = spot(); if (!p) continue; const gap = gapAt(p.x, p.z, 60); if (gap < 12 || roadDist(p.x, p.z, 160) < 160) continue;   // ([karstv5] not by the road: on the lower road, where the floor comes up to it, they stood as pale sheets beside it)
      const r = Math.min(40, gap * 0.85) * (0.6 + RM() * 0.4), flat = 2.0 + RM() * 1.8, yw = p.fl + r * flat * (0.75 + RM() * 0.5);
      { let m = -1e9; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, v = sideAt(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r); if (v !== null && v > m) m = v; } if (m > p.fl + 25) continue; }   // [karstv3] not against a mountain's flank
      cards.push({ x: p.x, y: yw, z: p.z, r, seed: RM(), flat, kind: 1, op: 0.45 + RM() * 0.35 }); n++;
    }
    // the collars: columns within sight of the road, standing clear of their neighbours (the card stands out toward the
    // camera by the column's widest radius; a neighbour inside the card's reach would cut it)
    const cand = list.filter((q) => !q.far && !q.sat && roadDist(q.x, q.z, 2600) < 2600);
    for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(RM() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]]; }
    let nw = 0;
    for (const q of cand) {
      if (nw >= nWrap) break;
      const Rc = R0 * q.sc, push = Rc * 1.4 + 5, top = q.y + H0 * q.ys * 0.92;
      let clear = true; for (const o of list) { if (o === q) continue; const d = Math.hypot(o.x - q.x, o.z - q.z); if (d < Rc * 2.6 + o.r * 0.75 + push) { clear = false; break; } }
      if (!clear) continue;
      for (let c = 0, nc = RM() < 0.35 ? 2 : 1; c < nc; c++) {
        const lo = q.y + 30, hi = Math.min(top - 25, 430); if (hi < lo + 10) break;
        const u = RM(), y = u < 0.5 ? Math.min(hi, Math.max(lo, 236 + RM() * 70)) : lo + RM() * (hi - lo);
        cards.push({ x: q.x, y, z: q.z, r: Rc * (1.7 + RM() * 0.9), seed: RM(), flat: 0.16 + RM() * 0.16, kind: 2, push, op: 0.65 + RM() * 0.35 }); nw++;
      }
    }
    for (const h of hero) {   // the road's pillars: collars below the road
      const fl = floorAt(h.x, h.z); if (h.r < 20) continue;
      for (const y of [fl + 40 + RM() * 40, 250 + RM() * 50]) cards.push({ x: h.x, y, z: h.z, r: h.r * (1.1 + RM() * 0.4), seed: RM(), flat: 0.2 + RM() * 0.12, kind: 2, push: h.r * 0.8 + 4, op: 0.8 });
    }
    karstMist(level, cards, { opacity: 0.6 });
    if (S) karstCloudSea(level, [S.ox, S.oz, S.ox + (S.w - 1) * S.cell, S.oz + (S.h - 1) * S.cell], floor + 40, { inset: 320, feather: 420 });   // [karstv5]
    stats.mist = cards.length; stats.mistKinds = [0, 1, 2].map((kd) => cards.filter((c) => c.kind === kd).length);
  }
  const NEAR = Math.round(480 * Math.min(1, LK + 0.1)); let tAcc = 1;
  const resort = (cam) => {
    for (const g of groups) {
      let a = 0, c = 0;
      g.items.forEach((q, i) => {
        const d = Math.hypot(q.x - cam.x, q.z - cam.z);
        const tgt = d < NEAR + q.r ? g.near : g.far, tc = d < NEAR + q.r ? g.nearCap : g.farCap, k = tgt === g.near ? a++ : c++;
        tgt.setMatrixAt(k, g.mats[i]); tc.setMatrixAt(k, g.mats[i]);
        COL.setScalar(q.tint); tgt.setColorAt(k, COL); tc.setColorAt(k, COL.setScalar(0.85 + (q.tint - 0.86) * 0.8));
      });
      g.near.count = g.nearCap.count = a; g.far.count = g.farCap.count = c;
      for (const m of [g.near, g.far, g.nearCap, g.farCap]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }
  };
  const last = new THREE.Vector3(1e9, 0, 0);
  level.updaters.push((dt, t, cam) => { tAcc += dt || 0.016; if (!cam) return; if (tAcc > 0.5 || cam.position.distanceTo(last) > 60) { tAcc = 0; last.copy(cam.position); resort(cam.position); } });
  resort(new THREE.Vector3(tr.x(road.sStart), 0, tr.z(road.sStart)));
  // [karst] the cloud bands drift with the wind (atmos.js uAtBandW)
  { const { ATMOS } = await import('../run/atmos.js'); const W = ATMOS.uniforms.uAtBandW; level.updaters.push((dt, t) => { if (W) W.value.set((t || 0) * 2.2, (t || 0) * 0.9, W.value.z, W.value.w); }); }
  // ---------------------------------------------------------------- [kveg] the roadside planting re-checked, moss on the rock
  // the generic grass, bushes, ferns and banyans (dress.js) against the drawn ground and the barriers (karst_veg.js tidyScatter)
  if (!(typeof window !== 'undefined' && window.__kvegNoTidy)) { try { kv.scatter = tidyScatter(level, Gd, W, overKeep); } catch (e) { console.warn('[kveg] tidy failed', e); } }   // (window.__kvegNoTidy: dev A/B)
  // moss grown on the rock beside the road: on the ledges and benches of the cut faces and in the crevices at their foot
  // (draped on the ground's own surface), where the fern clumps stuck out of the faces before
  if (T && T.height) {
    const RM = rng(5151), spots = [], nrm = new THREE.Vector3();
    for (let s0 = road.sStart - 10; s0 < road.sFinish + 10; s0 += 3.2) for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) {
      if (RM() > 0.4) continue;   // [kveg2] (fewer patches)
      const off = tr.val('rw', s0) + 1.6 + Math.pow(RM(), 1.3) * 16, p = road.pose(s0 + (RM() - 0.5) * 3, sd * off), x = p.x, z = p.z;
      if (!Gd.inBake(x, z) || overKeep(x, z) || !wallClear(x, z, 0.4) || roadDist(x, z, 3.5) < 3.5) continue;
      T.normal(x, z, nrm, 1); if (nrm.y < 0.45 || nrm.y > 0.95) continue;
      const h = T.height(x, z); let rise = 0; for (let a = 0; a < 6; a++) rise = Math.max(rise, T.height(x + Math.cos(a * 1.047) * 3, z + Math.sin(a * 1.047) * 3) - h);
      if (rise < 1.4 && nrm.y > 0.8) continue;   // a ledge under a face, a bench, a crevice at a face's foot, or the rock itself
      if (Gd.cover(x, h, z, 3)) continue;
      spots.push([x, z, 0.45 + RM() * 0.9 * (nrm.y > 0.7 ? 1.3 : 0.8), RM()]);
    }
    kv.moss = mossDecals(level, spots, moss); kv.mossSpots = spots.length;
  }
  stats.tags = merge(tr.tags || []).length && ['ledge', 'ladder', 'arch', 'gate', 'needle', 'spiral', 'viaduct', 'wrap', 'sky'].map((n) => [n, ...tags(n).map((g) => [Math.round(g.s0 - road.sStart), Math.round(g.s1 - road.sStart)])]);
  stats.ms = Math.round(performance.now() - stats.t0); delete stats.t0;
  console.log('[karst] scenery', JSON.stringify(stats));
  return stats;
}
const TAU0 = Math.PI * 2;

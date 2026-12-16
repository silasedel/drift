// VINEYARD HILLS: Tuscan wine country at golden hour. [vine]
// The road's edges are low dry-stone walls drawn exactly on the barrier line (the collision line), so every wall you hit
// is where it is drawn. Beyond them: parcels of vine rows (instanced 6 m segments on a real grape-leaf atlas, near and far
// versions), olive groves, oak woods (the shared nature planting, kept to the wood parcels), lines of Italian cypresses
// and the cypress avenue, stone farmhouses (casali) with terracotta roofs, a wine estate with barrels, the walled hilltop
// borgo with its towers and campanile inside the big sweeper, the stone bridge over the river ravine and an old aqueduct
// that the road passes under.
import { ENV3_OFF } from './env3.js';   // [env3] the 1024 px generated scale-leaf card (vine_cypress3, gen_cypress_card.py) for the 512 px blobs; the dark core broken up finely, not in 40 cm blobs
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { frame, hash, boxesMesh, instProp } from './dress_kit.js';
import { foliageMaterial } from './coast_rocks.js';
import { Mesher, VINE_SEG, lodInstances, vineSegmentGeo2, cypressGeo2, oliveGeo2, leafMaterial, drapeMaterial, drapeLeaf, ROW_PITCH, oliveGeo3, archWallGeo, archOpeningGeo, withAtmos, endPostGeo, roseGeo, rowGroundMaterial, vineTrunkGeo } from './vine_geo.js';
import { VINE_BRIDGE } from './maps_vine.js';
import { buildBridge, weatheredStone, riverMaterial, archRing, archSoffit, band, barkMaterial, block, tone } from './vine_bridge.js';   // [vine2]
import { cableGeo } from './dress_util.js';
import { roadWear } from './road_decals.js';
import { ENV4_OFF } from './env4.js';   // [env4]
import { clusterLod } from '../core/lod.js';
import { oliveVariants } from './vine_olive4.js';   // [env4] the olives from a real model (billboard-cloud crown, decimated bole)

const ROOT = () => ((import.meta.env && import.meta.env.DEV) ? '/' : ((import.meta.env && import.meta.env.BASE_URL) || './'));
const texLoader = new THREE.TextureLoader();
const _texC = new Map();   // [vine2] one load per file (the bridge's ivy shares the canopy atlas)
const loadTex = (file, srgb) => _texC.get(file) || _texC.set(file, new Promise((res) => texLoader.load(ROOT() + 'drift/tex/' + file, (t) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; res(t); }, undefined, () => res(null)))).get(file);
async function pbr(A, name, extra = {}) {
  const s = await A.loadTexSet(name).catch(() => null);
  const m = new THREE.MeshStandardMaterial({ map: s && s.map, normalMap: s && s.normalMap, roughnessMap: s && s.armMap, roughness: 1, metalness: 0, vertexColors: true, ...extra });
  if (s) { for (const t of [s.map, s.normalMap, s.armMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } }
  m.name = 'vine:' + name; return m;
}
const _v = new THREE.Vector3();
const xz = (p) => [p.x, p.z];

// parcels: a jittered grid, each cell (a Voronoi region) one kind of land, rows running down the fall line
const CELL = 105;
const KINDS = [['vines', 0.56], ['olives', 0.17], ['woods', 0.1], ['field', 0.17]];
function cellCentre(i, j) { return [(i + 0.2 + 0.6 * hash(i * 31.7 + j * 7.3)) * CELL, (j + 0.2 + 0.6 * hash(i * 3.1 + j * 17.9 + 5)) * CELL]; }
function cellKind(i, j) { let r = hash(i * 13.37 + j * 71.1 + 2), k = 0; for (const [n, w] of KINDS) { if ((r -= w) <= 0) return n; k++; } return 'vines'; }
/** the parcel a point is in: { i, j, kind, edge (m to the boundary) } */
export function parcelAt(x, z) {
  const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL); let b1 = 1e9, b2 = 1e9, bi = 0, bj = 0, c1 = null;
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
    const c = cellCentre(i, j), d = (c[0] - x) ** 2 + (c[1] - z) ** 2;
    if (d < b1) { b2 = b1; b1 = d; bi = i; bj = j; c1 = c; } else if (d < b2) b2 = d;
  }
  return { i: bi, j: bj, kind: cellKind(bi, bj), edge: (Math.sqrt(b2) - Math.sqrt(b1)) / 2, c: c1 };
}
// keep-outs filled in by dressVine before the nature planting looks at them (dress.js calls N.avoid during dressRoadside,
// which runs before the per-map dressing; the borgo and the ravine are known from the track alone, so they are set up lazily)
const KEEP = { level: null, discs: [], strips: [] };
function keepOut(level) {
  if (KEEP.level === level) return KEEP;
  KEEP.level = level; KEEP.discs = []; KEEP.strips = []; KEEP.borgoSlope = [];   // [artd] borgoSlope
  const { tr, P } = frame(level), tag = (n) => (tr.tags || []).filter((g) => g.tag === n);
  for (const g of tag('borgo')) { const sm = (g.s0 + g.s1) / 2, R = Math.abs(g.seg.len / (g.seg.turn * Math.PI / 180)), side = g.seg.turn < 0 ? -1 : 1, c = P(sm, side * R); KEEP.discs.push({ x: c.x, z: c.z, r: R - 24, kind: 'borgo', s: sm, side, R }); }
  for (const g of tag('bridge')) { const sm = (g.s0 + g.s1) / 2, c = P(sm, 0); KEEP.strips.push({ x: c.x, z: c.z, h: c.h, half: (g.s1 - g.s0) / 2 + 26, len: 900, kind: 'river' }); }
  for (const g of tag('arch')) { const sm = (g.s0 + g.s1) / 2, c = P(sm, 0); KEEP.strips.push({ x: c.x, z: c.z, h: c.h, half: 7, len: 260, kind: 'aqueduct' }); }
  return KEEP;
}
function kept(K, x, z, pad = 0) {
  for (const d of K.discs) if ((x - d.x) ** 2 + (z - d.z) ** 2 < (d.r + pad) ** 2) return d.kind;
  for (const s of K.strips) { const dx = x - s.x, dz = z - s.z, a = dx * Math.sin(s.h) + dz * Math.cos(s.h), b = -dx * Math.cos(s.h) + dz * Math.sin(s.h); if (Math.abs(a) < s.half + pad && Math.abs(b) < s.len) return s.kind; }
  for (const f of K.farms || []) if ((x - f.x) ** 2 + (z - f.z) ** 2 < (f.r + pad) ** 2) return 'farm';
  if (K.trackCells && K.trackCells.has(Math.floor(x / 10) + ',' + Math.floor(z / 10))) return 'track';
  return null;
}

// [vine] the shared nature planting (dress.js NATURE.vine): dry golden verges, oak woods only in the wood parcels
export const VINE_NATURE = {
  stands: [[9, [['oak_big', 3], ['oak', 2], ['oak_big_gold', 1.2], ['oak_autumn', 0.8]]]],
  forest: { base: 0.85, mask: 0.1, near: 0.0, farT: 620, minNy: 0.75, steepNy: 0.6 },
  avoid: (level, x, z) => { const K = keepOut(level); if (kept(K, x, z, 8)) return true; const p = parcelAt(x, z); if (p.kind === 'woods' && p.edge >= 3) return false;
    // [artd] the bosco: oak and scrub on the hillsides too steep to work (no vines or olives are planted there), in patches,
    // so the steep valley walls read as wooded slopes and not as bare pale grass from the road ([vine2] threshold -0.1 -> 0.45: about 2/3 of the steep ground wooded; the sun-facing cut outside the borgo sweeper was a bare pale slab)
    const T = level.terrain; if (!T || (level.natClearance && level.natClearance(x, z, 50) < 20)) return true;   /* [vine2] 45 -> 20 m: the cut faces beside the road (the borgo hill seen from its exit) get scrub and oaks too */ T.normal(x, z, _v, 6); if (_v.y > 0.92) return true;   // (well off the road: nothing new within reach)
    const ok = Math.sin(x * 0.011 + Math.sin(z * 0.007) * 2.2) + Math.sin(z * 0.013 + x * 0.004) * 0.8 < 0.45; if (ok) level._artdSteep = (level._artdSteep || 0) + 1; return !ok; },
  keepOut: 6, lodK: 0.8, treeBudget: 300000,
  bush: { rate: 0.35, tints: [[0.62, 0.66, 0.4], [0.74, 0.7, 0.42], [0.55, 0.6, 0.38]], dry: 0.4, fern: 0 },
  grass: { tint: [0.9, 0.86, 0.5], dry: [1.16, 1.0, 0.6], vary: 0.2, verge: 1.6, field: 0.4, band: 26, kinds: [['tuft', 5], ['tall', 2.4], ['weed', 1.0], ['seed', 2.6]] },
  rocks: 0, logs: 0,
};

export async function dressVine(level, A) {
  const { tr, P, E, ground } = frame(level), road = level.road, terrain = level.terrain, K = keepOut(level), q = Math.min(1.3, Math.max(0.4, level.q.scatter || 1));
  const stats = level.vineStats = {}, T0 = performance.now();
  const openings = [];
  let bridgeRubble = null, bridgeAshlar = null;   // [vine2] the parapet walls on the deck are drawn in the bridge's material
  const [stoneM0, ashlarM0, roofM0, plasterM0] = await Promise.all([pbr(A, 'vine_castlestone', { color: 0xe8d8bc }), pbr(A, 'vine_ashlar'), pbr(A, 'vine_roof'), pbr(A, 'vine_plaster')]);
  // [vine3] the walls (road walls, stone farmhouses, wells) in the user's 4K castle-wall stone (stone-castle-wall-material-02,
  // 2K here, warmed), and every masonry material weathered (large-scale colour drift so no tile repeats, rain streaks, moss
  // low down): the borgo read as one flat texture on boxes
  const stoneM = weatheredStone(stoneM0, { moss: 0.55, streak: 0.5, macro: 1.1 }), ashlarM = weatheredStone(ashlarM0, { moss: 0.3, streak: 0.9, macro: 1.1 });
  const roofM = weatheredStone(roofM0, { moss: 0.35, streak: 0.25, macro: 1.2 }), plasterM = weatheredStone(plasterM0, { moss: 0.12, streak: 1.1, macro: 1.25 });
  const walls = new Mesher(), bwalls = new Mesher(), coping = new Mesher(), ashlar = new Mesher(), roofs = new Mesher(), plaster = new Mesher(), boxes = [];
  ashlar.chamfer = 0.18; plaster.chamfer = 0.14; walls.chamfer = 0.12;   // [vine3] no knife-edge corners on towers, houses and walls
  const H = (x, z) => terrain.height(x, z);
  const clr = level.natClearance || (() => 1e9);
  const railOff = level.def.road.railOffset ?? 2.4;

  // ================================================================ the bridge deck: flat to the parapet, the parapet is the wall
  const btags = (tr.tags || []).filter((g) => g.tag === 'bridge'), bridge = btags.length ? { s0: Math.min(...btags.map((g) => g.s0)), s1: Math.max(...btags.map((g) => g.s1)) } : null;
  if (bridge && road) { road.deckEdge(bridge.s0 - 6, bridge.s1 + 6, tr.val('rw', bridge.s0) + railOff + 0.4); }

  // ================================================================ dry-stone walls on the barrier lines (the collision lines)
  if (road && road.rails && road.rails[0]) {
    const n = road.n, p = {}, c = {}, onDeck = (s) => bridge && s > bridge.s0 - 6 && s < bridge.s1 + 6;
    for (let sd = 0; sd < 2; sd++) {
      const R = road.rails[sd], pts = [];
      for (let i = 0; i < n; i++) {
        const x = R[i * 2], z = R[i * 2 + 1]; road.pt(i, 0, 0, c);
        let ox = x - c.x, oz = z - c.z; const l = Math.hypot(ox, oz) || 1; ox /= l; oz /= l;
        const s = i * tr.ds, yR = tr.py[i] + road.lift[i];
        const g0 = H(x, z), g1 = H(x + ox * 0.6, z + oz * 0.6), deck = onDeck(s);
        const top = deck ? yR + 0.95 : Math.max(yR + 0.72, Math.max(g0, g1) + 0.45) + 0.11 * Math.sin(i * 0.83 + sd * 2.1) + 0.07 * Math.sin(i * 2.71 + sd) + 0.05 * (hash(i * 1.3 + sd * 7) - 0.5) /* [vine3] the top wanders (laid by hand, settled), not a ruler line */, bot = deck ? yR - 0.9 : Math.min(yR - 0.35, Math.min(g0, g1) - 0.4);
        pts.push({ x, z, ox, oz, top, bot, s });
      }
      // sweep: inner face (on the line), cap (rounded with a coping), outer face; 0.55 m thick; chunks of 40 samples
      let u = 0;
      for (let i = 0; i < n - 1; i++) {
        const a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z); if (L > 8) { u = 0; continue; }
        const T = 2.2, w = 0.55, va = (y) => y / T, col = [1, 1, 1];
        const A0 = [a.x, a.bot, a.z], A1 = [a.x, a.top, a.z], B0 = [b.x, b.bot, b.z], B1 = [b.x, b.top, b.z];
        const A2 = [a.x + a.ox * 0.1, a.top + 0.1, a.z + a.oz * 0.1], B2 = [b.x + b.ox * 0.1, b.top + 0.1, b.z + b.oz * 0.1];
        const A3 = [a.x + a.ox * (w - 0.1), a.top + 0.1, a.z + a.oz * (w - 0.1)], B3 = [b.x + b.ox * (w - 0.1), b.top + 0.1, b.z + b.oz * (w - 0.1)];
        const A4 = [a.x + a.ox * w, a.top, a.z + a.oz * w], B4 = [b.x + b.ox * w, b.top, b.z + b.oz * w];
        const A5 = [a.x + a.ox * w, a.bot, a.z + a.oz * w], B5 = [b.x + b.ox * w, b.bot, b.z + b.oz * w];
        const u0 = u / T, u1 = (u + L) / T; u += L;
        const fl = sd === 0;   // keep the faces wound toward the outside of each strip
        const WM = onDeck(a.s) && onDeck(b.s) ? bwalls : walls;
        if (WM === bwalls) for (let h = 0; h < 2; h++) {   // [vine2] coping stones on the parapet, laid on the barrier line itself (flush with its road face)
          const f0 = h / 2 + 0.006, f1 = (h + 1) / 2 - 0.006, L = (q, f) => q + (f - 0) * 0, ax = a.x + (b.x - a.x) * f0, az = a.z + (b.z - a.z) * f0, bx = a.x + (b.x - a.x) * f1, bz = a.z + (b.z - a.z) * f1;
          const ty = a.top + (b.top - a.top) * (f0 + f1) / 2, y0 = ty + 0.03, y1 = ty + 0.22, oxA = a.ox, ozA = a.oz, oxB = b.ox, ozB = b.oz, wo = w + 0.07; void L;
          const P4 = (y) => [[ax, y, az], [bx, y, bz], [bx + oxB * wo, y, bz + ozB * wo], [ax + oxA * wo, y, az + ozA * wo]];
          block(coping, P4(y0), P4(y1), 2.6, tone(i * 2 + h + sd * 977, [1.02, 0.98, 0.9]), i * 2 + h + sd * 977);
        }   // [vine2] the bridge's parapets: the bridge's own rubble masonry
        const Q = (p0, p1, p2, p3, uv) => (fl ? WM.quad(p1, p0, p3, p2, [uv[1], uv[0], uv[3], uv[2]], col) : WM.quad(p0, p1, p2, p3, uv, col));
        Q(B0, A0, A1, B1, [[u1, va(b.bot)], [u0, va(a.bot)], [u0, va(a.top)], [u1, va(b.top)]]);
        Q(B1, A1, A2, B2, [[u1, 0.1], [u0, 0.1], [u0, 0.16], [u1, 0.16]]);
        Q(B2, A2, A3, B3, [[u1, 0.2], [u0, 0.2], [u0, 0.36], [u1, 0.36]]);
        Q(B3, A3, A4, B4, [[u1, 0.4], [u0, 0.4], [u0, 0.46], [u1, 0.46]]);
        Q(B4, A4, A5, B5, [[u1, va(b.top)], [u0, va(a.top)], [u0, va(a.bot)], [u1, va(b.bot)]]);
      }
    }
    stats.wallQuads = walls.i.length / 6;
  }

  // ================================================================ PONTE VECCHIO: three stone arches over the ravine
  if (bridge) {
    const B = VINE_BRIDGE, sm = (bridge.s0 + bridge.s1) / 2, c = P(sm, 0), yaw = c.h + Math.PI / 2, half = (bridge.s1 - bridge.s0 + 18) / 2, wd = (E(sm) + 0.55) * 2, yD = c.y - 0.9, yBed = c.y - B.drop - 9;
    // [vine2] the bridge itself: vine_bridge.js (rubble spandrels and piers, voussoir arches, cutwaters, string course, coping, ivy)
    const wY = c.y - B.drop + 1.6, leafM = leafMaterial(await loadTex('vine_leaf2_col.png', true), null, { color: 0x6f8a58, sunDir: (level.def.env && level.def.env.sunDir) || new THREE.Vector3(0, 1, 0), transl: 0.35, alphaTest: 0.45 });
    const rubB = weatheredStone(await pbr(A, 'vine_rubble'), { waterY: wY, top: c.y - 0.9, moss: 0.9 }), ashB = weatheredStone(await pbr(A, 'vine_ashlar'), { waterY: wY, top: c.y + 1.2, moss: 0.7, macro: 0.8 });
    bridgeRubble = rubB; bridgeAshlar = ashB; road.deckMat = rubB;   // [float] the strip between the asphalt and the parapet, at road level (the bridge's own deck lies 0.8 m lower)
    level.root.add(buildBridge({ c, half, wd, drop: B.drop, waterY: wY, deckLen: 0, rubbleM: rubB, ashlarM: ashB, leafM }));
    void yaw; void yD; void yBed;
    const riverT = { value: 0 }; level.updaters.push((dt) => { riverT.value += dt || 0.016; });   // [vine2] the ripples drift
    const water = new THREE.Mesh(new THREE.PlaneGeometry(B.len + 150, 1800, 1, 1), riverMaterial(riverT));
    water.rotation.set(-Math.PI / 2, 0, -c.h); water.position.set(c.x, c.y - B.drop + 1.6, c.z); water.receiveShadow = true; water.name = 'vine:river'; level.root.add(water);
    // the river banks: bushes and trees where the ground comes down near the water, along the ravine both ways from the bridge
    const wy = c.y - B.drop + 1.6, bank = [], trees = [];
    for (let k = 0; k < 220; k++) {
      const along = (hash(k * 3.7) - 0.5) * 2 * (B.len / 2 + 14), d = (hash(k * 1.9) < 0.5 ? -1 : 1) * (18 + hash(k * 5.3) * 380), q = P(sm + along, d), gy = H(q.x, q.z);
      if (gy < wy + 0.3 || gy > wy + 4.5) continue;
      if (hash(k * 7.7) < 0.3) trees.push([q.x, gy - 0.3, q.z, hash(k) * 6.28, 0.6 + hash(k * 2.2) * 0.5]); else bank.push([q.x, gy - 0.1, q.z, hash(k) * 6.28, 0.8 + hash(k * 4.4) * 1.0]);
    }
    // riparian woods along the ravine's rims, both ways from the bridge: they hide its straight banks and read as the river's line
    for (let k = 0; k < 140; k++) {
      const e = hash(k * 2.1) < 0.5 ? -1 : 1, along = e * ((bridge.s1 - bridge.s0) / 2 + 2 + hash(k * 3.9) * 16), d = (hash(k * 1.3) < 0.5 ? -1 : 1) * (30 + hash(k * 6.1) * 400), q = P(sm + along, d), gy = H(q.x, q.z);
      if (hash(k * 8.8) < 0.55) trees.push([q.x, gy - 0.3, q.z, hash(k) * 6.28, 0.7 + hash(k * 2.7) * 0.5]); else bank.push([q.x, gy - 0.1, q.z, hash(k) * 6.28, 1 + hash(k * 4.6) * 1.2]);
    }
    // [vine2] the ravine's banks ran dead straight to the water: boulders at the water's edge and spilled down the banks,
    // in clusters, so the edge wanders (and a few half sunk in the shallows)
    const rocks = [[], [], []];
    for (let k = 0; k < 520; k++) {
      const along = (hash(k * 2.3 + 0.7) - 0.5) * 2 * (B.len / 2 + 16), d = (hash(k * 1.7 + 0.3) < 0.5 ? -1 : 1) * (14 + Math.pow(hash(k * 4.9), 1.3) * 420), q0 = P(sm + along, d), gy = H(q0.x, q0.z);
      if (gy < wy - 0.8 || gy > wy + (hash(k * 6.1) < 0.7 ? 1.6 : 6)) continue;
      const n = 1 + Math.floor(hash(k * 3.9) * 4);
      for (let j = 0; j < n; j++) { const x = q0.x + (hash(k * 7 + j) - 0.5) * 4, z = q0.z + (hash(k * 9 + j) - 0.5) * 4, g2 = H(x, z); rocks[(k + j) % 3].push([x, Math.max(g2, wy - 0.5) - 0.35, z, hash(k + j * 1.3) * 6.28, 0.35 + Math.pow(hash(k * 5.5 + j), 2) * 1.3]); }
    }
    // [vine2] the steep parts of the ravine's banks (40-50 deg, 4-13 m): scrub and small rocks on them, so they read as a
    // stream bank grown over and not a cut
    for (let k = 0; k < 900; k++) {
      const along = (hash(k * 3.3 + 0.1) - 0.5) * 2 * (B.len / 2 + 40), d = (hash(k * 2.1 + 0.9) < 0.5 ? -1 : 1) * (13 + Math.pow(hash(k * 5.1), 1.2) * 330), q0 = P(sm + along, d), gy = H(q0.x, q0.z);
      if (gy < wy + 0.2 || gy > wy + 16) continue; terrain.normal(q0.x, q0.z, _v, 2); if (_v.y > 0.82) continue;
      if (hash(k * 7.9) < 0.72) bank.push([q0.x, gy - 0.15, q0.z, hash(k) * 6.28, 0.9 + hash(k * 4.3) * 1.3]); else rocks[k % 3].push([q0.x, gy - 0.3, q0.z, hash(k * 1.1) * 6.28, 0.3 + hash(k * 6.3) * 0.6]);
    }
    stats.bankRocks = (await instProp(level, A, 'boulder_a', rocks[0], { chunk: 200, far: 700 })) + (await instProp(level, A, 'boulder_b', rocks[1], { chunk: 200, far: 700 })) + (await instProp(level, A, 'boulder_c', rocks[2], { chunk: 200, far: 700 }));
    stats.riverBank = (await instProp(level, A, 'bush', bank, { chunk: 200, far: 700 })) + (await instProp(level, A, 'oak', trees, { chunk: 200, far: 900 }));
    stats.bridge = Math.round(sm);
  }

  // ================================================================ ACQUEDOTTO: arches across the valley, one big span over the road
  for (const g of (tr.tags || []).filter((t) => t.tag === 'arch')) {
    // one elevation (local x = metres right of the road's centre line, y up from the road) with a hole per arch, extruded 3 m
    const sm = (g.s0 + g.s1) / 2, c = P(sm, 0), r0 = E(sm) + 1.2, top = c.y + r0 + 8.5, pier = 3, bay = 8, holes = [];
    holes.push([-r0, r0, c.y + 4.5 - c.y]);                                            // the big span over the road and its walls
    let lo = 1e9, ends = [];
    for (const e of [-1, 1]) {
      let t = r0 + pier, k = 0;
      for (; k < 18; k++) {
        const a0 = t, a1 = t + bay, gy = Math.max(H(...xz(P(sm, e * a0))), H(...xz(P(sm, e * a1))));
        if (gy > top - 7) break;
        holes.push(e > 0 ? [a0, a1, top - 3.2 - bay / 2 - c.y] : [-a1, -a0, top - 3.2 - bay / 2 - c.y]); t = a1 + pier;
        lo = Math.min(lo, H(...xz(P(sm, e * (a0 + a1) / 2))));
      }
      ends.push(e * (t - pier + 1.5));
    }
    lo = Math.min(lo, c.y) - 4 - c.y;
    const sh = new THREE.Shape(); sh.moveTo(ends[0], lo); sh.lineTo(ends[1], lo); sh.lineTo(ends[1], top - c.y); sh.lineTo(ends[0], top - c.y); sh.lineTo(ends[0], lo);
    for (const [x0, x1, spring] of holes) { const r = (x1 - x0) / 2, h = new THREE.Path(), yb = lo + 0.6; h.moveTo(x0, yb); h.lineTo(x1, yb); h.lineTo(x1, spring); h.absarc((x0 + x1) / 2, spring, r, 0, Math.PI, false); h.lineTo(x0, yb); sh.holes.push(h); }
    const eg = new THREE.ExtrudeGeometry(sh, { depth: 2.72, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.14, bevelSegments: 2, curveSegments: 20 }); eg.translate(0, 0, -1.36); eg.computeVertexNormals();   // [vine3] worn, rounded arrises (it was square-edged)
    const uv = eg.attributes.uv, pos = eg.attributes.position, nr = eg.attributes.normal;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), nz = Math.abs(nr.getZ(i)), ny = Math.abs(nr.getY(i)); uv.setXY(i, (nz > 0.5 ? x : ny > 0.5 ? x : z) / 2.6, (ny > 0.5 ? z : y) / 2.6); }
    eg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3).fill(0.95), 3));
    const m = new THREE.Mesh(eg, ashlarM); m.position.set(c.x, c.y, c.z); m.rotation.y = c.h + Math.PI; m.castShadow = true; m.receiveShadow = true; m.name = 'vine:aqueduct'; level.root.add(m);
    { // [vine2] the aqueduct in the bridge's masonry: weathered ashlar, a ring of proud voussoirs round every arch on both faces,
      // an ashlar barrel vault under each, and a string course along both faces under the channel
      const aqM = weatheredStone(await pbr(A, 'vine_castlestone', { color: 0xf2dfc2 }), { top, moss: 0.5, streak: 1.3, macro: 1.15 }); m.material = aqM;   // [vine3] the user's castle-wall stone, warmed
      const D = new Mesher();
      for (const [x0, x1, spring] of holes) { const cx = (x0 + x1) / 2, r = (x1 - x0) / 2, t = 0.42 + 0.05 * r; for (const e of [-1, 1]) archRing(D, cx, spring, r, t, e * 1.5, e, 2.6, cx * 7 + e); archSoffit(D, cx, spring, r, -1.48, 1.48, 2.6, cx * 3, lo + 0.6); }
      for (const e of [-1, 1]) band(D, ends[0], ends[1], top - c.y - 2.15, top - c.y - 1.8, e * 1.5 - e * 0.06, e * 1.5 + e * 0.2, 1.3, 2.6, 90 + e);
      const dm = new THREE.Mesh(D.geometry(), aqM); dm.position.copy(m.position); dm.rotation.copy(m.rotation); dm.castShadow = true; dm.receiveShadow = true; dm.name = 'vine:aqueduct-stone'; level.root.add(dm);
    }
    // a channel coping along the top
    const cop = P(sm, (ends[0] + ends[1]) / 2); ashlar.box(cop.x, cop.z, top, top + 0.5, Math.abs(ends[1] - ends[0]), 3.4, c.h + Math.PI / 2 + Math.PI / 2, 2.6, [0.9, 0.86, 0.8]);
    stats.aqueduct = { s: Math.round(sm), bays: holes.length, clearance: +(4.5 + r0).toFixed(1), span: +(2 * r0).toFixed(1) };
  }

  // ================================================================ IL BORGO: walls and towers on the hilltop, houses, church, campanile, torre
  for (const D of K.discs.filter((d) => d.kind === 'borgo')) {
    const cy = H(D.x, D.z), roadY = tr.y(D.s), ring = [];
    for (let k = 0; k < 64; k++) {
      // the curtain follows the contour a little under half way up from the road to the top (the town covers the crown)
      const a = k / 64 * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), lvl = roadY + 0.42 * (cy - roadY); let rr = 20;
      for (let r = 20; r < D.R; r += 2) { const x = D.x + dx * r, z = D.z + dz * r; if (H(x, z) < lvl || clr(x, z, 30) < railOff + 12) break; rr = r; }
      ring.push(Math.max(36, Math.min(rr, D.R - 24)));
    }
    for (let it = 0; it < 3; it++) for (let k = 0; k < 64; k++) ring[k] = (ring[(k + 63) % 64] + 2 * ring[k] + ring[(k + 1) % 64]) / 4;   // a smooth curtain
    const RW = (a) => { const f = ((a / (Math.PI * 2)) % 1 + 1) % 1 * 64, k = Math.floor(f), u = f - k; return ring[k % 64] * (1 - u) + ring[(k + 1) % 64] * u; };
    // [artd] the slope under the walls was a bare mown lawn: old olives on it in loose contour rows, cypresses in twos and
    // threes, a little scrub at the foot of the wall (planted below with the other olives / cypresses; all well off the road)
    { const slope = K.borgoSlope = K.borgoSlope || [];
      for (let k = 0; k < 420; k++) { const a = hash(k * 1.37 + D.x) * Math.PI * 2, f = hash(k * 2.91 + D.z), rr = RW(a) + 5 + f * (D.R - RW(a)), x = D.x + Math.cos(a) * rr, z = D.z + Math.sin(a) * rr;
        if (clr(x, z, 40) < railOff + 9) continue; slope.push({ x, z, kind: hash(k * 5.3) < 0.85 ? 'olive' : 'cyp', a }); } }
    const wallH = 9, base = (x, z) => H(x, z), WC = [0.96, 0.93, 0.86];
    // openings (arched windows, doors, belfry shade): one instanced flat arch, [x, y, z, w, h, yaw, hex]
    const ruin0 = 8 + Math.floor(hash(D.x * 0.1) * 70);   // a stretch of the curtain fallen to half height, no merlons
    // curtain wall: ~4 m segments with merlons, square towers every ~38 m (Monteriggioni)
    let acc = 0; const towers = [];
    for (let k = 0; k < 96; k++) {
      const a0 = k / 96 * Math.PI * 2, a1 = (k + 1) / 96 * Math.PI * 2, r0 = RW(a0), r1 = RW(a1);
      const x0 = D.x + Math.cos(a0) * r0, z0 = D.z + Math.sin(a0) * r0, x1 = D.x + Math.cos(a1) * r1, z1 = D.z + Math.sin(a1) * r1;
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(z1 - z0), x1 - x0), gy = Math.min(base(x0, z0), base(x1, z1), base(mx, mz));
      const ruined = k >= ruin0 && k < ruin0 + 5, hh = ruined ? wallH * (0.4 + 0.3 * hash(k * 3.7)) : wallH, tone = 0.84 + 0.2 * hash(k * 1.9) * hash(k * 0.7 + 3);   // [artd] patchier repairs
      ashlar.box(mx, mz, gy - 4, gy + hh, L + 0.25, 1.8, yaw, 2.6, [WC[0] * tone, WC[1] * tone, WC[2] * tone], true, gy);
      // [artd] the battered foot (scarpa): a thicker, darker, rain-stained base course, so the curtain does not stand on the
      // lawn like a stage flat
      ashlar.box(mx, mz, gy - 4, gy + 1.6 + 0.8 * hash(k * 2.3), L + 0.3, 2.7, yaw, 2.6, [WC[0] * tone * 0.78, WC[1] * tone * 0.76, WC[2] * tone * 0.72], true, gy - 1);
      if (ruined) { for (let j = 0; j < 3; j++) { const f = hash(k * 5 + j), px = x0 + (x1 - x0) * f, pz = z0 + (z1 - z0) * f; ashlar.box(px, pz, gy + hh, gy + hh + 0.6 + hash(k + j) * 1.6, 0.8 + hash(j + k * 2) * 1.2, 1.6, yaw, 2.6, WC); } continue; }
      for (let mrl = 0; mrl < 2; mrl++) { const f = (mrl + 0.5) / 2, px = x0 + (x1 - x0) * f, pz = z0 + (z1 - z0) * f; ashlar.box(px, pz, gy + wallH, gy + wallH + 1.1, L * 0.3, 1.8, yaw, 2.6, WC); }
      acc += L; if (acc > 38) { acc = 0; towers.push([mx, mz, yaw, gy]); }
    }
    for (const [x, z, yaw, gy] of towers) {
      const oa = Math.atan2(z - D.z, x - D.x), tx = x + Math.cos(oa) * 1.4, tz = z + Math.sin(oa) * 1.4, th = wallH + 6.5;
      ashlar.box(tx, tz, gy - 4, gy + th, 6.2, 5.6, yaw, 2.6, [0.95, 0.91, 0.84], true, gy);
      ashlar.box(tx, tz, gy + th - 1.6, gy + th - 1.1, 6.8, 6.2, yaw, 2.6, [0.9, 0.86, 0.8]);   // corbel course
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (const [lx, lz] of [[-2.6, -2.3], [0, -2.3], [2.6, -2.3], [-2.6, 2.3], [0, 2.3], [2.6, 2.3], [-2.6, 0], [2.6, 0]]) ashlar.box(tx + lx * c + lz * s, tz - lx * s + lz * c, gy + th, gy + th + 1.2, 1.0, 1.0, yaw, 2.6, [0.95, 0.91, 0.84]);
      for (const e of [-1, 1]) openings.push([tx + Math.cos(oa) * 2.82 * e * 0 + s * e * 2.82, gy + th - 5, tz + c * e * 2.82, 0.35, 1.4, yaw + (e < 0 ? Math.PI : 0), 0x17130f]);   // arrow slits
    }
    // houses: rings of blocks inside the walls; massing broken by an annex, chimneys, arched and shuttered windows, a door
    const tints = [[1.0, 0.86, 0.66], [0.98, 0.78, 0.58], [1.0, 0.9, 0.74], [0.94, 0.74, 0.56], [0.96, 0.84, 0.7], [0.9, 0.7, 0.55]];
    const vol = (x, z, yaw, w, d, h, kind, seed, roofs2 = true) => {
      const c0 = Math.cos(yaw), s0 = Math.sin(yaw); let lo = 1e9, hi = -1e9;
      for (const [lx, lz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [0, 0]]) { const y = base(x + lx * c0 + lz * s0, z - lx * s0 + lz * c0); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      const gy = hi - 0.2, M = kind ? plaster : ashlar, colr = kind ? tints[Math.floor(hash(seed * 0.7) * tints.length)] : [0.95 * (0.92 + 0.12 * hash(seed)), 0.9, 0.82], tile = kind ? 3 : 2.6;
      M.box(x, z, lo - 1.5, gy + h, w, d, yaw, tile, colr, false, lo);
      // [artd] relief, so a house reads as masonry and not as a textured box from the road: a darker plinth (zoccolo), stone
      // quoins up the corners and a pietra string course at each floor on the plastered houses, a plinth course on the stone ones
      { const pc = [colr[0] * 0.74, colr[1] * 0.72, colr[2] * 0.7], stone = [0.86, 0.82, 0.74];
        M.box(x, z, lo - 1.5, gy + 0.75, w + 0.12, d + 0.12, yaw, tile, pc, true, lo);
        if (kind) {
          for (const [ex, ez] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const lx = ex * (w / 2 - 0.27), lz = ez * (d / 2 - 0.27); ashlar.box(x + lx * c0 + lz * s0, z - lx * s0 + lz * c0, gy + 0.75, gy + h - 0.05, 0.6, 0.6, yaw, 2.6, stone, false); }
          for (let st = 1; st * 3.2 < h - 1.5; st++) ashlar.box(x, z, gy + st * 3.2 - 0.1, gy + st * 3.2 + 0.08, w + 0.1, d + 0.1, yaw, 2.6, stone, true);
        }
      }
      const rt = [0.86 + hash(seed * 1.3) * 0.18, 0.8 + hash(seed * 2.1) * 0.14, 0.76 + hash(seed * 3.3) * 0.1];
      const gable = hash(seed * 3.3) < 0.6, ridge = gable ? roofs.gable(x, z, gy + h, w, d, yaw, 0.36, 0.55, 2.2, rt, M, colr, tile) : roofs.hip(x, z, gy + h, w, d, yaw, 0.36, 0.55, 2.2, rt);
      if (hash(seed * 4.7) < 0.75) {   // a chimney with a little tiled cap
        const lx = (hash(seed * 5.1) - 0.5) * w * 0.6, lz = (hash(seed * 6.3) - 0.5) * d * 0.3, cx = x + lx * c0 + lz * s0, cz = z - lx * s0 + lz * c0;
        M.box(cx, cz, gy + h - 0.5, ridge + 1.3, 0.75, 0.75, yaw, tile, [colr[0] * 0.9, colr[1] * 0.9, colr[2] * 0.9]);
        roofs.hip(cx, cz, ridge + 1.3, 0.9, 0.9, yaw, 0.5, 0.12, 2.2, rt);
      }
      if (hash(seed * 8.3) < 0.35) {   // a TV aerial on the ridge
        const lx = (hash(seed * 9.7) - 0.5) * w * 0.5, ax = x + lx * c0, az = z - lx * s0;
        boxes.push([ax, ridge + 1.0, az, 0.05, 2.0, 0.05, yaw, 0x3a3a3c]); for (let j = 0; j < 3; j++) boxes.push([ax, ridge + 1.4 + j * 0.3, az, 1.2 - j * 0.25, 0.03, 0.03, yaw + 0.6, 0x4a4a4c]);
      }
      if (hash(seed * 10.9) < 0.3) {   // ivy or a climbing plant up one corner of a facade
        const e = hash(seed * 11.3) < 0.5 ? -1 : 1, lx = e * (w / 2 - 1.2), lz = (hash(seed * 12.1) < 0.5 ? -1 : 1) * (d / 2 + 0.08);
        boxes.push([x + lx * c0 + lz * s0, gy + h * 0.35, z - lx * s0 + lz * c0, 2.2 + hash(seed) * 1.5, h * 0.7, 0.16, yaw, hash(seed * 13) < 0.5 ? 0x2c3a1e : 0x3a4a24]);
      }
      if (kind && hash(seed * 14.7) < 0.25) {   // laundry on a line under an upper window
        const lz = (hash(seed * 15.1) < 0.5 ? -1 : 1) * (d / 2 + 0.45), ly = gy + 4.1, cols = [0xf2f0ea, 0x6a8ab8, 0xe0a0a8, 0xf2f0ea, 0xd8c890];
        for (let j = 0; j < 5; j++) { const lx = -1.6 + j * 0.8, cx = x + lx * c0 + lz * s0, cz = z - lx * s0 + lz * c0; boxes.push([cx, ly - 0.3, cz, 0.55, 0.6 + hash(j + seed) * 0.3, 0.02, yaw, cols[j]]); }
      }
      const storeys = Math.max(1, Math.floor(h / 3.2)), nw = Math.max(1, Math.floor(w / 3.2));
      for (const e of [-1, 1]) for (let st = 0; st < storeys; st++) for (let k = 0; k < nw; k++) {
        const lx = (k + 0.5 - nw / 2) * (w / nw), lz = e * (d / 2 + 0.03), wx = x + lx * c0 + lz * s0, wz = z - lx * s0 + lz * c0, wy = gy + 1.0 + st * 3.2, fy = yaw + (e < 0 ? Math.PI : 0);
        if (st === 0 && k === Math.floor(nw / 2)) { openings.push([wx + s0 * e * 0.06, gy - 0.05, wz + c0 * e * 0.06, 1.5, 2.7, fy, kind ? 0x4b3424 : 0x3e2b1e]); continue; }   // the door ([artd] proud of the plinth)
        if (hash(x * 1.3 + k * 7 + st * 3 + e) < 0.15) continue;
        if (!kind && hash(seed + k * 2.2 + st) < 0.5) { openings.push([wx, wy + 0.2, wz, 0.95, 1.9, fy, 0x17130f]); continue; }   // stone houses: arched windows
        boxes.push([wx, wy + 0.95, wz, 0.9, 1.35, 0.08, yaw, 0x1b1714]);
        // [artd] a stone sill under the window and (plastered houses) a pietra surround round it
        { const so = e * 0.1; boxes.push([wx + s0 * so, wy + 0.25, wz + c0 * so, 1.12, 0.09, 0.22, yaw, 0xcabfa8]); if (kind) boxes.push([wx - s0 * e * 0.015, wy + 0.97, wz - c0 * e * 0.015, 1.18, 1.62, 0.05, yaw, 0xd6cbb4]); }
        if (hash(seed + k * 3.9 + st * 1.1) < 0.22) boxes.push([wx + s0 * e * 0.18, wy + 0.2, wz + c0 * e * 0.18, 0.8, 0.25, 0.3, yaw, hash(k + st + seed) < 0.6 ? 0xb8241c : 0xd04a7a]);   // geraniums on the sill
        const shut = hash(k * 2.1 + st + x) < 0.5 ? 0x4a5638 : 0x6a4a2c;
        if (hash(k * 5.1 + z + st) < 0.35) boxes.push([wx, wy + 0.95, wz, 0.95, 1.4, 0.12, yaw, shut]);
        else for (const f of [-1, 1]) boxes.push([wx + c0 * f * 0.72, wy + 0.95, wz - s0 * f * 0.72, 0.46, 1.4, 0.1, yaw, shut]);
      }
      return gy;
    };
    const house = (x, z, yaw, w, d, h, kind) => {
      const seed = x * 0.37 + z * 1.3; vol(x, z, yaw, w, d, h, kind, seed);
      if (hash(seed * 7.7) < 0.5) { const c0 = Math.cos(yaw), s0 = Math.sin(yaw), w2 = w * (0.4 + 0.2 * hash(seed)), off = w / 2 + w2 / 2 - 0.3, ax = x + c0 * off, az = z - s0 * off; vol(ax, az, yaw, w2, d * (0.75 + 0.2 * hash(seed * 2)), Math.max(4, h + (hash(seed * 3) < 0.5 ? -3 : 3)), hash(seed * 9) < 0.5 ? 1 - kind : kind, seed + 17); }
    };
    const pz = { x: D.x + 6, z: D.z - 4 };   // the piazza, a little off centre
    for (let ring2 = 0; ring2 < 6; ring2++) {
      const rr0 = 14 + ring2 * 14; const nh = Math.floor(rr0 * Math.PI * 2 / 12);
      for (let k = 0; k < nh; k++) {
        const a = k / nh * Math.PI * 2 + ring2 * 0.4, rr = rr0 + (hash(k * 3 + ring2) - 0.5) * 3; if (rr > RW(a) - 7) continue;
        const x = D.x + Math.cos(a) * rr, z = D.z + Math.sin(a) * rr; if (Math.hypot(x - pz.x, z - pz.z) < 13) continue;
        const w = 7 + hash(k + ring2 * 9) * 4, d = 7 + hash(k * 1.7 + ring2) * 3, h = 6 + Math.floor(hash(k * 2.3 + ring2 * 5) * 4) * 3 + (hash(k * 3.1 + ring2) < 0.08 ? 6 : 0);
        house(x, z, -a + Math.PI / 2 + (hash(k * 4.4 + ring2) - 0.5) * 0.12, w, d, h, hash(k * 9.1 + ring2) < 0.55 ? 1 : 0);
      }
    }
    // the church on the piazza: portal and rose window in its gable front; the campanile with string courses and an arched
    // belfry (a bell in it), a pyramid roof; the tall torre with its corbelled crown and merlons
    const archMeshes = [];
    { const gy = base(pz.x, pz.z) - 0.3, cx = pz.x + 12, cz = pz.z + 3, yaw = 0.3, c = Math.cos(yaw), s = Math.sin(yaw);
      ashlar.box(cx, cz, gy - 3, gy + 13, 24, 13, yaw, 2.6, [1.0, 0.96, 0.88], false, gy); roofs.gable(cx, cz, gy + 13, 24, 13, yaw, 0.38, 0.5, 2.2, [0.92, 0.84, 0.8], ashlar, [1.0, 0.96, 0.88], 2.6);
      const fx = cx - c * 12.04, fz = cz + s * 12.04, fyaw = yaw - Math.PI / 2;
      openings.push([fx, gy - 0.05, fz, 3.0, 5.2, fyaw, 0x3a281c], [fx, gy + 8.4, fz, 2.6, 2.6, fyaw, 0x15110e]);
      const bx = cx + c * 9 + s * 9, bz = cz - s * 9 + c * 9, sh = 24;
      ashlar.box(bx, bz, gy - 3, gy + sh, 5.2, 5.2, yaw, 2.6, [0.98, 0.93, 0.84], true, gy);
      for (const yy of [8, 16, sh]) ashlar.box(bx, bz, gy + yy - 0.35, gy + yy, 5.7, 5.7, yaw, 2.6, [0.92, 0.88, 0.8]);
      const bel = archWallGeo(5.2, 5.2, [{ x: 0, w: 2.6, spring: 2.6, y0: 0.9 }], 0.7);
      for (let f = 0; f < 4; f++) { const a = yaw + f * Math.PI / 2, m = new THREE.Mesh(bel, ashlarM); m.position.set(bx + Math.sin(a) * 2.25, gy + sh, bz + Math.cos(a) * 2.25); m.rotation.y = a; m.castShadow = true; m.receiveShadow = true; archMeshes.push(m); }
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 1.3, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x4a3a22, metalness: 0.85, roughness: 0.4, side: THREE.DoubleSide })); bell.position.set(bx, gy + sh + 2.6, bz); archMeshes.push(bell);
      ashlar.box(bx, bz, gy + sh + 5.2, gy + sh + 5.7, 5.8, 5.8, yaw, 2.6, [0.92, 0.88, 0.8]);
      roofs.hip(bx, bz, gy + sh + 5.7, 5.4, 5.4, yaw, 1.05, 0.25, 2.2, [0.9, 0.8, 0.76]);
      // a cupola over the crossing at the church's far end: drum, terracotta dome, lantern
      { const dx = cx + c * 8, dz = cz - s * 8, drum = new THREE.CylinderGeometry(3.6, 3.6, 3.2, 20, 1, true), dome = new THREE.SphereGeometry(3.9, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), lan = new THREE.CylinderGeometry(0.7, 0.8, 1.8, 10);
        for (const [g2, m2, y2, col] of [[drum, ashlarM, gy + 13 + 1.6 + 2.2, 0.95], [dome, roofM, gy + 13 + 3.2 + 2.2, 0.85], [lan, ashlarM, gy + 13 + 3.2 + 2.2 + 4.6, 0.95]]) {
          g2.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g2.attributes.position.count * 3).fill(col), 3)); const uv = g2.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * 4);
          const mm = new THREE.Mesh(g2, m2); mm.position.set(dx, y2, dz); mm.castShadow = true; mm.receiveShadow = true; archMeshes.push(mm); } }
      { const t2x = D.x + 26, t2z = D.z - 22, t2g = base(t2x, t2z) - 0.3;   // the second, shorter tower house
        ashlar.box(t2x, t2z, t2g - 3, t2g + 27, 5.6, 5.6, -0.25, 2.6, [0.93, 0.88, 0.8], false, t2g); roofs.hip(t2x, t2z, t2g + 27, 5.6, 5.6, -0.25, 0.42, 0.6, 2.2, [0.9, 0.8, 0.76]);
        for (let k = 0; k < 4; k++) openings.push([t2x + Math.sin(-0.25) * 2.82, t2g + 6 + k * 5.5, t2z + Math.cos(-0.25) * 2.82, 0.8, 1.7, -0.25, 0x16130f]); }
      const tx = D.x - 18, tz = D.z + 14, tg = base(tx, tz) - 0.3;
      ashlar.box(tx, tz, tg - 3, tg + 34, 6.4, 6.4, 0.1, 2.6, [0.9, 0.86, 0.78], false, tg);
      ashlar.box(tx, tz, tg + 34, tg + 36, 7.2, 7.2, 0.1, 2.6, [0.86, 0.82, 0.75], true);   // corbelled crown
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; ashlar.box(tx + Math.cos(a) * 3.2, tz + Math.sin(a) * 3.2, tg + 36, tg + 37.3, 1.1, 1.1, a, 2.6, [0.9, 0.86, 0.78]); }
      for (let k = 0; k < 5; k++) openings.push([tx + Math.sin(0.1) * 3.22 + Math.cos(0.1) * 0, tg + 7 + k * 6, tz + Math.cos(0.1) * 3.22, 0.8, 1.8, 0.1, 0x16130f]);
    }
    for (const m of archMeshes) { if (m.geometry.attributes.position && !m.geometry.attributes.color && (m.material === ashlarM || m.material === roofM)) m.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(m.geometry.attributes.position.count * 3).fill(0.95), 3)); m.name = 'vine:belfry'; level.root.add(m); }
    if (openings.length) {
      const og = archOpeningGeo(), im = new THREE.InstancedMesh(og, new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), openings.length), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
      openings.forEach((o, i) => { M4.compose(_v.set(o[0], o[1], o[2]), Q.setFromAxisAngle(UP, o[5]), new THREE.Vector3(o[3], o[4], 1)); im.setMatrixAt(i, M4); im.setColorAt(i, C.set(o[6])); });
      im.receiveShadow = true; im.name = 'vine:openings'; level.root.add(im); stats.openings = openings.length;
    }
    stats.borgo = { towers: towers.length, top: Math.round(cy - tr.y(D.s)), wallR: Math.round(ring.reduce((a, b) => a + b, 0) / 64) };
  }

  // ================================================================ casali: stone farmhouses with towers, a wine estate with barrels
  K.farms = [];
  const farmSpots = [];
  for (let s = road.sStart - 60, k = 0; s < road.sFinish + 60; s += 150, k++) {
    for (const side of [-1, 1]) {
      if (hash(k * 3.7 + side) < 0.45) continue;
      const t = side * (E(s) + 45 + hash(k * 5.3 + side) * 190), p = P(s + (hash(k * 1.3) - 0.5) * 80, t);
      if (clr(p.x, p.z, 60) < 34 || kept(K, p.x, p.z, 30)) continue;
      terrain.normal(p.x, p.z, _v, 12); if (_v.y < 0.95) continue;
      if (farmSpots.some((f) => Math.hypot(f.x - p.x, f.z - p.z) < 90)) continue;
      farmSpots.push({ x: p.x, z: p.z, yaw: hash(k * 9.9 + side) * Math.PI, s, k });
    }
  }
  // [vine2] hill farms: the big slopes seen from the road (the hill right of the borgo exit, the valley sides) were bare.
  // A casale on a stone terrace part way up, 160-420 m out, with a cypress-lined track zig-zagging down (below)
  for (let s = road.sStart, k = 500; s < road.sFinish; s += 190, k++) for (const side of [-1, 1]) {
    if (hash(k * 2.3 + side) < 0.35 || farmSpots.filter((f) => f.hill).length >= 9) continue;
    const p = P(s + (hash(k * 1.9) - 0.5) * 90, side * (E(s) + 160 + hash(k * 4.7 + side) * 260));
    if (clr(p.x, p.z, 200) < 140 || kept(K, p.x, p.z, 40)) continue;
    terrain.normal(p.x, p.z, _v, 14); if (_v.y < 0.88 || _v.y > 0.965) continue;
    if (farmSpots.some((f) => Math.hypot(f.x - p.x, f.z - p.z) < 160)) continue;
    farmSpots.push({ x: p.x, z: p.z, yaw: Math.atan2(_v.x, _v.z) + Math.PI / 2, s, k, hill: true, fall: [_v.x, _v.z] });   // the long side along the contour
  }
  K.trackCells = new Set();   // [vine2] the hill tracks' ground (10 m cells): no vine rows or olives across them
  for (const f of farmSpots) if (f.hill) {
    let x = f.x, z = f.z; const path = [[x, z]];
    for (let leg = 0; leg < 6; leg++) {
      terrain.normal(x, z, _v, 10); const fl = Math.hypot(_v.x, _v.z) || 1, dx = _v.x / fl, dz = _v.z / fl, a = (leg % 2 ? 1 : -1) * 0.95, c = Math.cos(a), sn = Math.sin(a);
      const ux = dx * c - dz * sn, uz = dx * sn + dz * c, L = 24 + hash(f.k * 3 + leg) * 14;
      let ok = true; for (let t = 4; t <= L; t += 4) { const px = x + ux * t, pz = z + uz * t; if (clr(px, pz, 60) < 40 || kept(K, px, pz, 2)) { ok = false; break; } path.push([px, pz]); }
      if (!ok) break; x = path[path.length - 1][0]; z = path[path.length - 1][1];
    }
    f.path = path;
    for (const [px, pz] of path) K.trackCells.add(Math.floor(px / 10) + ',' + Math.floor(pz / 10));
  }
  // the estate: the nearest good spot to the start straight gets the cellar barrels out front
  const estate = farmSpots.reduce((b, f) => (!b || Math.abs(f.s - road.sStart - 250) < Math.abs(b.s - road.sStart - 250) ? f : b), null);
  const barrels = [];
  for (const f of farmSpots) {
    const { x, z, yaw } = f, gy = H(x, z) + (f.hill ? 0.6 : -0.3), w = 15 + hash(f.k) * 6, d = 9.5 + hash(f.k + 1) * 2, h = 7 + hash(f.k + 2) * 2.5, stone = hash(f.k + 3) < 0.55;
    if (f.hill) walls.box(x, z, gy - 10, gy - 0.25, w + 12, d + 9, yaw, 2.2, [0.86, 0.8, 0.7], true);   // [vine2] the terrace the hill farm stands on (a dry-stone platform cut into the slope)
    const M = stone ? walls : plaster, col = stone ? [0.95, 0.9, 0.82] : [[1.0, 0.84, 0.62], [0.98, 0.8, 0.64], [1.0, 0.9, 0.72]][f.k % 3];
    M.box(x, z, gy - 2.5, gy + h, w, d, yaw, stone ? 2.2 : 3, col, false);
    M.box(x, z, gy - 2.5, gy + 0.8, w + 0.14, d + 0.14, yaw, stone ? 2.2 : 3, [col[0] * 0.72, col[1] * 0.7, col[2] * 0.68], true, gy - 0.3);   // [artd] a darker plinth
    if (!stone) for (const [ex, ez] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const lx = ex * (w / 2 - 0.29), lz = ez * (d / 2 - 0.29), cy = Math.cos(yaw), sy = Math.sin(yaw); ashlar.box(x + lx * cy + lz * sy, z - lx * sy + lz * cy, gy + 0.8, gy + h - 0.05, 0.64, 0.64, yaw, 2.6, [0.86, 0.82, 0.74], false); }   // [artd] quoins
    roofs.hip(x, z, gy + h, w, d, yaw, 0.38, 0.6, 2.2, [0.94, 0.86, 0.82]);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const ax = x + c * (w / 2 + 4.5), az = z - s * (w / 2 + 4.5);   // lower annex
    M.box(ax, az, gy - 2.5, gy + h - 2.6, 9, d - 1.5, yaw, stone ? 2.2 : 3, col, false); roofs.gable(ax, az, gy + h - 2.6, 9, d - 1.5, yaw + Math.PI / 2, 0.36, 0.5, 2.2, [0.9, 0.82, 0.78], M, col, stone ? 2.2 : 3);
    if (hash(f.k + 4) < 0.7) { const tx = x - c * (w / 2 - 2.4) + s * (d / 2 - 2.4), tz = z + s * (w / 2 - 2.4) + c * (d / 2 - 2.4); M.box(tx, tz, gy - 2.5, gy + h + 4.5, 4.4, 4.4, yaw, stone ? 2.2 : 3, col, false); roofs.hip(tx, tz, gy + h + 4.5, 4.4, 4.4, yaw, 0.4, 0.4, 2.2, [0.92, 0.84, 0.8]); }   // the colombaia
    for (const e of [-1, 1]) for (let st = 0; st < 2; st++) for (let k = 0; k < Math.floor(w / 3.4); k++) {
      const nw = Math.floor(w / 3.4), lx = (k + 0.5 - nw / 2) * (w / nw), lz = e * (d / 2 + 0.03), wx = x + lx * c + lz * s, wz = z - lx * s + lz * c, wy = gy + 1.8 + st * 3.3;
      boxes.push([wx, wy, wz, 0.95, 1.35, 0.08, yaw, 0x1a1613]); boxes.push([wx + s * e * 0.1, wy - 0.7, wz + c * e * 0.1, 1.12, 0.09, 0.22, yaw, 0xcabfa8]);   // [artd] sill
      for (const fs of [-1, 1]) boxes.push([wx + c * fs * 0.74, wy, wz - s * fs * 0.74, 0.48, 1.4, 0.1, yaw, st ? 0x55603e : 0x4a5638]);
    }
    // [artd] the end wall had no openings (a blank slab from the road): two windows a floor on the free end (the annex covers
    // the other), shuttered, with sills
    for (const e of [-1]) for (let st = 0; st < 2; st++) for (const lz of [-d * 0.22, d * 0.22]) {
      if (hash(f.k * 3.1 + e + st * 2 + lz) < 0.2) continue;
      const lx = e * (w / 2 + 0.03), wx = x + lx * c + lz * s, wz = z - lx * s + lz * c, wy = gy + 1.8 + st * 3.3, ey = yaw + Math.PI / 2;
      boxes.push([wx, wy, wz, 0.95, 1.35, 0.08, ey, 0x1a1613]); boxes.push([wx + c * e * 0.1, wy - 0.7, wz - s * e * 0.1, 1.12, 0.09, 0.22, ey, 0xcabfa8]);
      for (const fs of [-1, 1]) boxes.push([wx + s * fs * 0.74, wy, wz + c * fs * 0.74, 0.48, 1.4, 0.1, ey, st ? 0x55603e : 0x4a5638]);
    }
    K.farms.push({ x, z, r: Math.max(w, d) / 2 + 16 });
    if (f === estate) {
      // barrels: a stack of barriques in front of the cantina door, a few stood on end
      const fx = x + s * (d / 2 + 4), fz = z + c * (d / 2 + 4);
      for (let k = 0; k < 14; k++) { const lx = (k % 7 - 3) * 0.78, row = Math.floor(k / 7), bx = fx + c * lx + s * row * 1.6, bz = fz - s * lx + c * row * 1.6; barrels.push([bx, H(bx, bz) - 0.02, bz, yaw + hash(k) * 0.4]); }
      f.estate = true;
    }
  }
  stats.farms = farmSpots.length;
  if (barrels.length) {
    try {
      const gl = await new GLTFLoader().loadAsync(ROOT() + 'drift/props/vine_barrel.glb'); const parts = []; gl.scene.updateMatrixWorld(true);
      gl.scene.traverse((o) => { if (o.isMesh) { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); parts.push({ geometry: g, material: o.material }); } });
      const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
      for (const pt of parts) { const im = new THREE.InstancedMesh(pt.geometry, pt.material, barrels.length); barrels.forEach((b, i) => { M4.compose(_v.set(b[0], b[1], b[2]), Q.setFromAxisAngle(UP, b[3]), new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, M4); }); im.castShadow = true; im.receiveShadow = true; im.name = 'vine:barrels'; level.root.add(im); }
      stats.barrels = barrels.length;
    } catch (e) { console.warn('[vine] barrels failed', e); }
  }

  // ================================================================ vines, olives, cypresses
  const leafTex = await loadTex('vine_leaf3_col.webp', true), leafN = await loadTex('vine_leaf3_nrm.jpg', false),   // [vine2] the user's ChatGPT grapevine sheet packed into the canopy band (dev/vine_atlas.py)
     cypTex = await loadTex(ENV3_OFF ? 'vine_cypress2_col.png' : 'vine_cypress3_col.png', true), cypN = await loadTex(ENV3_OFF ? 'vine_cypress2_nrm.jpg' : 'vine_cypress3_nrm.jpg', false), olTex = await loadTex('vine_olive_col.png', true), olN = await loadTex('vine_olive_nrm.jpg', false);
  const sunW = (level.def.env && level.def.env.sunDir) || new THREE.Vector3(0, 1, 0), sunC = (level.def.env && level.def.env.sunColor) || 0xffc890;
  const vNearR = (80 + 25 * q) * ((level.q && level.q.lodK) || 1), vFade = [vNearR * 0.45, vNearR * 0.75];   // [vine2] the near canopy dithers out over this band, the far slab in
  const vineMat = leafMaterial(leafTex, leafN, { color: 0xeeeedc, sunDir: sunW, sunColor: sunC, transl: 0.6, shiftV: 0.452, fade: [vFade[0], vFade[1], -1] });   // [vine2] shiftV 0.457 -> 0.452: the canopy's bottom vertices sit at v 0.457 and were left unshifted while the ones above them moved, smearing the lower band into horizontal streaks vineMat.name = 'vine:canopy';
  const [soilT, grassT, dryT] = await Promise.all(['vine_soil', 'grass', 'grass_dry'].map((n) => A.loadTexSet(n).catch(() => null)));
  for (const T of [soilT, grassT, dryT]) if (T) T.map.wrapS = T.map.wrapT = THREE.RepeatWrapping;
  const groundMat = soilT && grassT && dryT ? rowGroundMaterial(terrain, soilT, grassT, dryT, 0.033, 0.279) : drapeMaterial(terrain, { map: leafTex, color: 0xe2dccc }, 0.04); groundMat.name = 'vine:rows-ground';   // [vine2] real soil and grass, not the atlas's painted stripes
  const vineItems = [], oliveItems = [], cypItems = [], bales = [], rowEnds = [], hedge = [], fieldPlow = new Mesher(), fieldStub = new Mesher();   // [vine2] fields and hedgerows
  const reach = 520 * Math.min(1.15, 0.7 + 0.35 * q), rowGap = ROW_PITCH, col = new THREE.Color();
  const bb = { x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9 }; for (let s = road.sStart - 200; s < road.sFinish + 200; s += 20) { const p = P(s, 0); bb.x0 = Math.min(bb.x0, p.x); bb.x1 = Math.max(bb.x1, p.x); bb.z0 = Math.min(bb.z0, p.z); bb.z1 = Math.max(bb.z1, p.z); }
  const i0 = Math.floor((bb.x0 - reach) / CELL), i1 = Math.floor((bb.x1 + reach) / CELL), j0 = Math.floor((bb.z0 - reach) / CELL), j1 = Math.floor((bb.z1 + reach) / CELL);
  const okAt = (x, z, near) => { const cl = clr(x, z, reach + 10); if (cl < near || cl > reach) return false; return !kept(K, x, z, 4); };
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const kind = cellKind(i, j), cc = cellCentre(i, j);
    if (kind === 'field' && hash(i * 4.1 + j * 9.3) < 0.7) {   // harvested wheat: round bales left lying in loose rows
      const a0 = hash(i + j * 13) * Math.PI;
      for (let k = 0; k < 26; k++) { const a = (hash(k * 3.3 + i) - 0.5) * 140, b = (Math.floor(hash(k * 7.1 + j) * 5) - 2) * 18 + (hash(k) - 0.5) * 4, x = cc[0] + Math.cos(a0) * a - Math.sin(a0) * b, z = cc[1] + Math.sin(a0) * a + Math.cos(a0) * b, pc = parcelAt(x, z);
        if (pc.i !== i || pc.j !== j || pc.edge < 5 || !okAt(x, z, railOff + 8)) continue; terrain.normal(x, z, _v, 3); if (_v.y < 0.9) continue;
        // [vine3] seated on the ground: the bale's flattened underside (0.4 m below its axis) on the terrain, tilted to the slope
        // (it stood 0.66 m up on its centre: floating on the flat, half buried on the downhill side of a slope)
        { const sc = 0.9 + hash(k * 2.9) * 0.2, n = new THREE.Vector3(); terrain.normal(x, z, n, 1.2); const gy = Math.min(H(x, z), H(x + 0.5, z), H(x - 0.5, z), H(x, z + 0.5), H(x, z - 0.5));
          const qq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a0 + (hash(k * 1.7) - 0.5) * 0.6));
          const pos = new THREE.Vector3(x, gy, z).addScaledVector(n, 0.42 * sc - 0.05);
          bales.push({ x, y: pos.y, z, m: new THREE.Matrix4().compose(pos, qq, new THREE.Vector3(sc, sc, sc)), v: 0 }); } }
    }
    if (kind === 'field' && clr(cc[0], cc[1], reach + 200) < reach + 60) {
      // [vine2] the open fields were the bare terrain: plowed earth or stubble laid over each (draped, one mesh per kind),
      // meadow left as the turf, and a hedgerow of scrub along the border of most
      const ft = hash(i * 5.7 + j * 3.1), FM = ft < 0.42 ? fieldPlow : ft < 0.8 ? fieldStub : null, st = 7;
      const ins = (x, z) => { const pc = parcelAt(x, z); return pc.i === i && pc.j === j && pc.edge > 2.5 && okAt(x, z, railOff + 10); };
      if (FM) { const tn = 0.85 + 0.25 * hash(i * 9.1 + j), tc = [tn, tn * (0.95 + 0.06 * hash(i + j * 5)), tn * (0.88 + 0.1 * hash(i * 3 + j))];
        for (let a = -CELL; a < CELL; a += st) for (let b = -CELL; b < CELL; b += st) { const x0 = cc[0] + a, z0 = cc[1] + b;
          if (ins(x0, z0) && ins(x0 + st, z0) && ins(x0 + st, z0 + st) && ins(x0, z0 + st)) FM.quad([x0, 0, z0 + st], [x0 + st, 0, z0 + st], [x0 + st, 0, z0], [x0, 0, z0], [[x0 / 4, (z0 + st) / 4], [(x0 + st) / 4, (z0 + st) / 4], [(x0 + st) / 4, z0 / 4], [x0 / 4, z0 / 4]], tc, [0, 1, 0]); } }
      if (hash(i * 2.9 + j * 7.7) < 0.6) for (let a = -CELL; a < CELL; a += 8) for (let b = -CELL; b < CELL; b += 8) {
        const x = cc[0] + a + (hash(a + b * 3 + i) - 0.5) * 3, z = cc[1] + b + (hash(a * 7 + b + j) - 0.5) * 3, pc = parcelAt(x, z);
        if (pc.i !== i || pc.j !== j || pc.edge > 2.2 || !okAt(x, z, railOff + 12)) continue;
        hedge.push([x, H(x, z) - 0.1, z, hash(x + z) * 6.28, 1.1 + hash(x * 0.3 + z) * 0.9]);
      }
    }
    if (kind !== 'vines' && kind !== 'olives') continue;
    if (clr(cc[0], cc[1], reach + 200) > reach + 90) continue;
    terrain.normal(cc[0], cc[1], _v, 20); const fall = Math.hypot(_v.x, _v.z) > 0.03 ? Math.atan2(_v.z, _v.x) : hash(i * 7 + j) * Math.PI;
    // [artd] rows across the slope only on gentle ground: on a steep parcel, contour rows sat one above the next and read as
    // stepped slabs from afar; there they run down the fall line (a rittochino), each segment tilted with the hill
    const ang = fall + (hash(i * 1.9 + j * 2.7) < 0.25 && Math.hypot(_v.x, _v.z) < 0.12 ? Math.PI / 2 : 0), ux = Math.cos(ang), uz = Math.sin(ang), vx = -uz, vz = ux;
    const tint = col.setRGB(0.92 + hash(i + j * 3) * 0.16, 0.95 + hash(i * 2 + j) * 0.1, 0.86 + hash(i * 5 + j) * 0.14).clone();
    if (kind === 'vines') {
      const okSeg = (x, z) => { const pc = parcelAt(x, z); if (pc.i !== i || pc.j !== j || pc.edge < 3.5 || !okAt(x, z, railOff + 5)) return false; terrain.normal(x, z, _v, 4); return _v.y >= (clr(x, z, 70) > 60 ? 0.86 : 0.935); };   // [vine2] 0.86 past 60 m: the hillsides are planted too
      let rowSegs = [];
      const seg = (x, z, len) => {
        const h1 = H(x - ux * len / 2, z - uz * len / 2), h2 = H(x + ux * len / 2, z + uz * len / 2), hc = H(x, z);
        const X = new THREE.Vector3(ux * len, h2 - h1, uz * len).normalize(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3().crossVectors(X, Y).normalize();   // [vine2] Y stays plumb (a shear along the slope): vines and posts grow straight up, they do not lean with the hill
        Y.multiplyScalar(0.9 + 0.22 * hash(x * 0.713 + z * 1.37));   // [vine2] each segment's canopy a little taller or lower: no ruled hedge
        const aa = (x - cc[0]) * ux + (z - cc[1]) * uz; rowSegs.push([aa - len / 2, aa + len / 2, vineItems.length]);
        const m = new THREE.Matrix4().makeBasis(X.clone().multiplyScalar(len / VINE_SEG), Y, Z).setPosition(x, Math.min(hc, (h1 + h2) / 2) - 0.03, z);
        { const hv = hash(x * 0.37 + z * 0.91), cv = 0.93 + 0.14 * hash(x * 1.7 - z * 0.3);   // [vine3] health and color per segment: a few yellowing or thin vines, the rest a shade lighter or darker
          const tc = tint.clone().multiplyScalar(cv); if (hv < 0.06) tc.multiply(new THREE.Color(1.12, 1.02, 0.7)); else if (hv > 0.96) tc.multiplyScalar(0.82);
          vineItems.push({ x, y: hc, z, m, v: 0, col: tc }); }
      };
      // [vine2] the row's ends: a stouter end post leaning out on its anchor wire at each (see rowEnds below)
      const flushRow = (bb) => {
        if (rowSegs.length) { rowSegs.sort((p, q) => p[0] - q[0]); const runs = [[...rowSegs[0]]]; for (const r of rowSegs.slice(1)) { const L = runs[runs.length - 1]; if (r[0] - L[1] < 0.6) { L[1] = Math.max(L[1], r[1]); L.push(r[2]); } else runs.push([...r]); }
          for (const R of runs) if (R[1] - R[0] < 13) for (const k of R.slice(2)) vineItems[k].dead = true;
          else { const first = vineItems[R[2]], last = vineItems[R[R.length - 1]]; last.v = 1; first.v = 1; const e = first.m.elements; for (const j of [0, 1, 2, 8, 9, 10]) e[j] = -e[j]; }   // [vine2] tapered ends   // [vine2] stubs of one or two segments read as clipped hedge boxes: a row is 13 m or none
          for (const [a0, a1] of runs) if (a1 - a0 >= 13) for (const [ae, d] of [[a0, -1], [a1, 1]]) rowEnds.push({ x: cc[0] + ux * ae + vx * bb, z: cc[1] + uz * ae + vz * bb, ox: ux * d, oz: uz * d, k: rowEnds.length }); }
        rowSegs = []; };
      let lastB = -CELL;
      for (let b = -CELL; b <= CELL; b += rowGap) { let prev = false; flushRow(lastB); lastB = b;
        for (let a = -CELL; a <= CELL; a += VINE_SEG) {
          const x = cc[0] + ux * a + vx * b, z = cc[1] + uz * a + vz * b, ok = okSeg(x, z);
          if (ok) seg(x, z, VINE_SEG);
          else if (prev) { const a2 = a - VINE_SEG / 4, x2 = cc[0] + ux * a2 + vx * b, z2 = cc[1] + uz * a2 + vz * b; if (okSeg(x2, z2)) seg(x2, z2, VINE_SEG / 2); }   // [artd] a half segment ends the row (the parcel's edge was a 6 m staircase)
          else { const a3 = a + VINE_SEG / 4, x3 = cc[0] + ux * a3 + vx * b, z3 = cc[1] + uz * a3 + vz * b, x4 = cc[0] + ux * (a + VINE_SEG) + vx * b, z4 = cc[1] + uz * (a + VINE_SEG) + vz * b; if (okSeg(x4, z4) && okSeg(x3, z3)) seg(x3, z3, VINE_SEG / 2); }   // and starts it
          prev = ok;
        }
      }
      flushRow(lastB);
    } else {
      const sp = 7.5;
      for (let b = -CELL; b <= CELL; b += sp) for (let a = -CELL; a <= CELL; a += sp) {
        const x = cc[0] + ux * a + vx * b + (hash(a * 3 + b) - 0.5) * 1.6, z = cc[1] + uz * a + vz * b + (hash(a + b * 5) - 0.5) * 1.6, pc = parcelAt(x, z);
        if (pc.i !== i || pc.j !== j || pc.edge < 4 || !okAt(x, z, railOff + 6)) continue;
        terrain.normal(x, z, _v, 4); if (_v.y < (clr(x, z, 70) > 60 ? 0.8 : 0.88)) continue;   // [vine2] olive terraces on the steeper slopes away from the road
        const sc = 0.75 + hash(x * 0.3 + z) * 0.45;
        oliveItems.push({ x, y: H(x, z) - 0.05, z, yaw: hash(x + z * 0.7) * 6.28, sc, v: Math.floor(hash(x * 1.7 + z) * 3) });
      }
    }
  }
  { // [vine2] the fields' plowed earth and stubble (two draped meshes) and the hedgerows
    const mk = (M, T, color, name) => { if (!M.i.length || !T) return; const mt = drapeMaterial(terrain, { map: T.map, color, vertexColors: true, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 0.05);
      const m = new THREE.Mesh(M.geometry(), mt); m.receiveShadow = true; m.frustumCulled = false; m.name = name; level.root.add(m); };
    mk(fieldPlow, soilT, 0xd8c4ac, 'vine:fields-plowed'); mk(fieldStub, dryT, 0xf0dca8, 'vine:fields-stubble');
    stats.fields = (fieldPlow.i.length + fieldStub.i.length) / 6;
    stats.hedge = await instProp(level, A, 'bush', hedge, { chunk: 260, far: 900 });
  }
  stats.borgoSlope = (K.borgoSlope || []).length;
  for (const b of K.borgoSlope || []) {   // [artd] the borgo's hillside (see above)
    if (b.kind === 'olive' && !oliveItems.some((o) => Math.abs(o.x - b.x) < 6 && Math.abs(o.z - b.z) < 6)) oliveItems.push({ x: b.x, y: H(b.x, b.z) - 0.05, z: b.z, yaw: hash(b.x + b.z * 0.7) * 6.28, sc: 0.8 + hash(b.x * 0.3 + b.z) * 0.5, v: Math.floor(hash(b.x * 1.7 + b.z) * 3) });
  }
  // [vine3] no tree through another: a grid of crowns (x, z, r), seeded with the planted woods (level.natTrees, their crown
  // radius); every cypress and olive keeps its crown clear of every other crown (r1 + r2 apart, 10 % overlap allowed)
  const TG = new Map(), tgK = (x, z) => Math.floor(x / 8) + ',' + Math.floor(z / 8);
  const tgAdd = (x, z, r) => { const k = tgK(x, z); if (!TG.has(k)) TG.set(k, []); TG.get(k).push([x, z, r]); };
  const tgFree = (x, z, r) => { const ci = Math.floor(x / 8), cj = Math.floor(z / 8); for (let j = cj - 2; j <= cj + 2; j++) for (let i = ci - 2; i <= ci + 2; i++) { const L = TG.get(i + ',' + j); if (L) for (const [a, b, q] of L) if ((a - x) ** 2 + (b - z) ** 2 < ((r + q) * 0.9) ** 2) return false; } return true; };
  for (const t of level.natTrees || []) tgAdd(t.x, t.z, Math.max(1.5, (t.cr || 3) * 0.9));
  const cypR = (h) => 0.085 * h;   // the column's radius (the model is ~0.15 x its height across)
  // cypresses: the avenue (both sides, every 9 m), pairs at the farms, and lines along ridges and parcel edges
  const cyp = (x, z, hgt, v, force) => { if (!force && !tgFree(x, z, cypR(hgt))) return; tgAdd(x, z, cypR(hgt)); cypItems.push({ x, y: Math.min(H(x, z), H(x + 0.6, z), H(x - 0.6, z), H(x, z + 0.6), H(x, z - 0.6)) - 0.12, z, yaw: hash(x + z) * 6.28, sc: hgt, v: v ?? Math.floor(hash(x * 3.1 + z) * 4) }); };   // [vine3] spaced; foot at the lowest ground under the trunk
  const avenue = []; for (const t of (tr.tags || []).filter((t) => t.tag === 'cypress')) { const l = avenue[avenue.length - 1]; if (l && t.s0 - l.s1 < 1) l.s1 = t.s1; else avenue.push({ s0: t.s0, s1: t.s1 }); }   // [vine2] the avenue is three sweepers now: one run of trees
  for (const g of avenue) for (let s = g.s0 - 60; s <= g.s1 + 30; s += 9) for (const e of [-1, 1]) { const p = P(s, e * (E(s) + 3.2)); if (!kept(K, p.x, p.z)) cyp(p.x, p.z, 15 + hash(s * 0.31 + e) * 4, undefined, true); }   // (the avenue has the right of way)
  for (const f of farmSpots) if (f.hill) {   // [vine2] the zig-zag track down from a hill farm, cypresses both sides
    const path = f.path || [];
    for (let k = 2; k < path.length; k += 2) { const [x0, z0] = path[k - 1], [x1, z1] = path[k], L = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / L, nz = (x1 - x0) / L; for (const e of [-1, 1]) if (hash(k * 1.7 + e + f.k) < 0.85) cyp(x1 + nx * e * 3.4, z1 + nz * e * 3.4, 11 + hash(k + f.k * 2 + e) * 5); }
  }
  for (const f of farmSpots) for (let k = 0; k < 6; k++) { const a = f.yaw + k * 0.5 + 2.2, r = 14 + k * 8.5, x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r; if (okAt(x, z, railOff + 4)) cyp(x, z, 13 + hash(k + f.k) * 5); }
  for (const b of K.borgoSlope || []) if (b.kind === 'cyp') for (let j = 0; j < 1 + Math.floor(hash(b.x) * 3); j++) cyp(b.x + Math.cos(b.a + 1.6) * j * 3.2, b.z + Math.sin(b.a + 1.6) * j * 3.2, 11 + hash(b.z + j) * 6);   // [artd]
  for (let k = 0; k < 46; k++) {
    const s = road.sStart + hash(k * 4.4) * (road.sFinish - road.sStart), side = hash(k * 1.1) < 0.5 ? -1 : 1, p = P(s, side * (E(s) + 30 + hash(k * 2.2) * 320)), a = hash(k * 6.6) * Math.PI, n = 5 + Math.floor(hash(k * 7.7) * 10);
    for (let m = 0; m < n; m++) { const x = p.x + Math.cos(a) * m * 8, z = p.z + Math.sin(a) * m * 8; if (okAt(x, z, railOff + 4) && parcelAt(x, z).edge < 14) cyp(x, z, 12 + hash(m + k * 3) * 6); }
  }
  { // [vine3] olives keep clear of the cypresses and the woods, and of each other's crowns
    const keep = []; for (const o of oliveItems) { const r = 2.0 * o.sc; if (tgFree(o.x, o.z, r)) { tgAdd(o.x, o.z, r); keep.push(o); } }
    stats.oliveSpaced = oliveItems.length - keep.length; oliveItems.length = 0; for (const o of keep) oliveItems.push(o);
    for (const o of oliveItems) o.y = Math.min(H(o.x, o.z), H(o.x + 0.5, o.z), H(o.x - 0.5, o.z), H(o.x, o.z + 0.5), H(o.x, o.z - 0.5)) - 0.1; }
  // geometry and materials
  const narrow = await loadTex('vine_narrowleaves.png', true);   // [vine3]
  const cypMat = ENV3_OFF ? foliageMaterial(0x26321c, { spray: 2.6 }) : foliageMaterial(0x1d2816, { spray: 8.5 }), barkMat = barkMaterial(0x5a4a3c), oliveMat = foliageMaterial(0x5a6450, { spray: 2.4 }), oliveBark = barkMaterial(0x7a7062);
  const cypCard = leafMaterial(cypTex, cypN, { color: 0x8a9a74, sunDir: sunW, sunColor: sunC, transl: 0.45, alphaTest: 0.34, rough: 0.72 }), olCard = leafMaterial(narrow || olTex, narrow ? null : olN, { under: 1.45, color: 0x8c9a80, sunDir: sunW, sunColor: sunC, transl: 0.4, alphaTest: 0.4, rough: 0.7 });
  if (!ENV3_OFF) {   // [env3] the core behind the sprays is the crown's shaded interior: dark, only faintly mottled (the spotted noise read as a leopard-print column up close)
    const ob = cypMat.onBeforeCompile;
    cypMat.onBeforeCompile = (sh, r) => { ob(sh, r); sh.fragmentShader = sh.fragmentShader.replace('(0.55 + 0.7 * fo1 * fo2)', '(0.8 + 0.28 * fo1 * fo2)').replace('gN * 1.4', 'gN * 0.5'); };
    cypMat.customProgramCacheKey = () => 'coastfol-env3-cypcore'; cypMat.color.setHex(0x172012);
  }
  cypMat.name = 'vine:cypress'; oliveMat.name = 'vine:olive'; withAtmos(cypMat); withAtmos(oliveMat);   // [vine2] coast_rocks' foliage material sets its own hook: fog it like everything else
  const vn = vineSegmentGeo2(false), vt = vineSegmentGeo2(false, true), vf = vineSegmentGeo2(true);
  // [tells] the far rows' canopy keeps its height over the ground vertex by vertex (drapeLeaf), as their soil strip does: the
  // rows follow the hill in one line instead of 6 m chords stepping at every change of slope (?novinedrape: the old far rows)
  const vineFar = typeof location !== "undefined" && /[?&]novinedrape\b/.test(location.search) ? vineMat : drapeLeaf(leafMaterial(leafTex, leafN, { color: 0xeeeedc, sunDir: sunW, sunColor: sunC, transl: 0.6, shiftV: 0.452 }), terrain, 0); vineFar.name = 'vine:canopy-far';
  const groundFar = vineFar === vineMat ? groundMat : drapeMaterial(terrain, { map: leafTex, color: 0xe2dccc, vertexColors: true }, 0.04); groundFar.name = 'vine:rows-ground-far';   // [tells] the far strips' canopy band (vertex colours)
  // [vine2] near chunks draw the volumetric canopy (fading out with distance) over the far slab (fading in), so the swap to
  // the far chunks' slab at the chunk boundary shows nothing new; variant 1: a run's end segment, tapering to the end post
  const vineFarIn = drapeLeaf(leafMaterial(leafTex, leafN, { color: 0xeeeedc, sunDir: sunW, sunColor: sunC, transl: 0.6, shiftV: 0.452, fade: [vFade[0], vFade[1], 1] }), terrain, 0); vineFarIn.name = 'vine:canopy-far-in';
  const vFarParts = [{ geometry: vf.canopy, material: vineFar }, { geometry: vf.ground, material: groundFar }];
  const vSeg = [vn, vt].map((g) => ({ near: [{ geometry: g.canopy, material: vineMat }, { geometry: vf.canopy, material: vineFarIn }, { geometry: g.ground, material: groundMat }], far: vFarParts }));
  const cypV = [0, 1, 2, 3].map((k) => { const n = cypressGeo2(k + 1, false), f = cypressGeo2(k + 1, true); return { near: [{ geometry: n.core, material: cypMat }, { geometry: n.cards, material: cypCard }, { geometry: n.trunk, material: barkMat }], far: [{ geometry: f.core, material: cypMat }, { geometry: f.cards, material: cypCard }] }; });
  const olV = [0, 1, 2].map((k) => { const n = oliveGeo3(k + 1, false), f = oliveGeo3(k + 1, true); return { near: [{ geometry: n.crown, material: oliveMat }, { geometry: n.cards, material: olCard }, { geometry: n.trunk, material: oliveBark }], far: [{ geometry: f.crown, material: oliveMat }, { geometry: f.cards, material: olCard }] }; });
  { const live = vineItems.filter((v) => !v.dead); stats.vineStubs = vineItems.length - live.length; vineItems.length = 0; for (const v of live) vineItems.push(v);   /* (no spread: 150k+ arguments overflow the stack) */ }
  { // [vine3] the gnarled trunks and cordon arms in 3D within ~45 m (instanced on the same segment matrices)
    const tg = vineTrunkGeo(3), tm = barkMaterial(0x6a5a48);
    stats.vineTrunks = lodInstances(level, 'vine-trunks', vineItems.filter((v) => !v.dead).map((v) => ({ x: v.x, y: v.y, z: v.z, m: v.m, v: 0 })), [{ near: [{ geometry: tg, material: tm }], far: null }], { chunk: 40, near: 32, far: 33, castNear: false }).count; }   // (within ~32 m, no shadow: the canopy shades them)
  stats.vines = lodInstances(level, 'vines', vineItems, vSeg, { chunk: 100, near: 80 + 25 * q, far: reach + 300, castNear: true, castFar: false });
  { // [vine2] row ends: an end post on every one (the canopy tapers to it: vineSegmentGeo2 taper)
    const posts = [], roses = [], fTex = await loadTex('vine_flowers2_col.png', true), bloomM = leafMaterial(fTex, null, { sunDir: sunW, sunColor: sunC, transl: 0.5, alphaTest: 0.45, vtx: false, color: 0xffd6d6 });
    for (const e of rowEnds) {
      const x = e.x + e.ox * 0.25, z = e.z + e.oz * 0.25, yaw = Math.atan2(-e.oz, e.ox);
      posts.push({ x, y: H(x, z), z, yaw, sc: 0.95 + 0.1 * hash(e.k * 1.3), v: 0 });
      if (false && hash(e.k * 2.71) < 0.34 && clr(x, z, 160) < 150) {   // [vine2] no rose bushes: they read as a flat oval card at each row end
        const rx = x + e.ox * 0.7 + e.oz * 0.5, rz = z + e.oz * 0.7 - e.ox * 0.5; roses.push({ x: rx, y: H(rx, rz) - 0.05, z: rz, yaw: hash(e.k) * 6.28, sc: 0.8 + 0.4 * hash(e.k * 3.3), v: Math.floor(hash(e.k * 4.1) * 2) }); }
    }
    const pg = endPostGeo();
    stats.endPosts = lodInstances(level, 'endposts', posts, [{ near: [{ geometry: pg, material: vineMat }], far: null }], { chunk: 120, near: 160, far: 161, castNear: true }).count;
    stats.roses = roses.length;   // [vine2] (none: see above)
  }
  // [vine3] the user's tree pack: a modelled Italian cypress (9.6k tris, juniper sprays on a 2048 atlas) near the road, and a
  // modelled olive (the pack's fruit tree on its narrow-leaf atlas, silver-green) within ~60 m; the procedural trees stay
  // as the mid / far versions. Bark: the fissured world-space bark (the pack's bark maps are 256 px).
  const pack = async (file, unitH, sx, leafMap, leafOpt, shape) => { try {
    const gl = await new GLTFLoader().loadAsync(ROOT() + 'drift/props/' + file); gl.scene.updateMatrixWorld(true); const parts = [];
    gl.scene.traverse((o) => { if (!o.isMesh) return; const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); g.applyMatrix4(new THREE.Matrix4().makeScale(sx / unitH, 1 / unitH, sx / unitH)); if (shape) shape(g);
      const leaf = /leaves/.test(o.material.name || ''); if (leaf && !leafOpt.vtx) g.deleteAttribute('color');
      parts.push({ geometry: g, material: leaf ? leafMaterial(leafMap || o.material.map, o.material.normalMap || null, { sunDir: sunW, sunColor: sunC, alphaTest: 0.42, ...leafOpt }) : barkMaterial(leafOpt.bark) }); });
    return parts; } catch (e) { console.warn('[vine] tree pack', file, e); return null; } };
  // [vine3] Cupressus sempervirens 'Stricta' is a tight column: every vertex pulled inside an even taper (radius 6.2 % of the
  // height at the base, a point at the top), the wavy outline compressed (tanh), darker and denser
  const column = (g) => { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), rr = Math.hypot(x, z) || 1e-6, R = 0.062 * Math.pow(Math.max(0, 1 - y), 0.75) * Math.min(1, 0.55 + y * 4) + 0.004, k = R * Math.tanh(rr / R) / rr; P.setX(i, x * k); P.setZ(i, z * k); } g.computeBoundingSphere(); };
  const cypPack = () => pack('vine_cypress.glb', 11.09, 1.0, null, { color: 0x4c5a3c, transl: 0.35, vtx: true, bark: 0x5a4a3c }, column);   // [vine3] darker, fuller (the pack's summer cypress is a lighter, airier conifer)
  const olP = null;   // [vine3] the pack's fruit tree read as a generic deciduous tree: the olives are the procedural gnarled ones (thicker, twisted bole, denser crown) on the 2K narrow-leaf atlas, silver undersides
  if (olP) {
    stats.olivesNear = lodInstances(level, 'olives-near', oliveItems, [0, 1, 2].map(() => ({ near: olP, far: null })), { chunk: 60, near: 52, far: 53, castNear: true }).count;
    stats.olives = lodInstances(level, 'olives', oliveItems, olV, { chunk: 60, near: 110 + 50 * q, far: reach + 300, castNear: true, castFar: false, hideBelow: 52 });
  } else {
    const ol4 = ENV4_OFF ? null : await oliveVariants({ root: ROOT(), loadTex, sunDir: sunW, sunColor: sunC });   // [env4]
    // [perf2] the modelled bole (3.4k triangles) only near the road's edge, in small chunks; its 0.5k version from there on. The
    // crowns keep their distance. One set with the crowns' 100 m chunks drew ~850 full boles: 2.9 M of Vineyard's 5.9 M triangles.
    if (ol4) {
      const part = (k) => ol4.map((v) => ({ near: [v.near[k]], far: [v.far[k]] }));
      stats.olives = lodInstances(level, 'olives', oliveItems, part(1), { chunk: 100, near: 75 + 20 * q, far: reach + 300, castNear: true, castFar: false });
      const bark = part(0), tiny = ol4.map((v) => clusterLod(v.far[0].geometry, 70));
      lodInstances(level, 'olive-boles-near', oliveItems, bark.map((v) => ({ near: v.near, far: null })), { chunk: 60, near: 22, far: 23, castNear: true });
      lodInstances(level, 'olive-boles', oliveItems, bark.map((v, i) => ({ near: v.far, far: [{ geometry: tiny[i], material: v.far[0].material }] })), { chunk: 60, near: 120, far: reach + 300, castNear: true, castFar: false, hideBelow: 22 });
    } else stats.olives = lodInstances(level, 'olives', oliveItems, olV, { chunk: 100, near: 75 + 20 * q, far: reach + 300, castNear: true, castFar: false });
    stats.olive4 = !!ol4;
  }
  if (bales.length) {
    const st = await A.loadTexSet('grass_dry').catch(() => null), bm = new THREE.MeshStandardMaterial({ map: st && st.map, normalMap: st && st.normalMap, color: 0xe8c890, roughness: 0.95 });
    const side = new THREE.MeshStandardMaterial({ color: 0xb89a5c, roughness: 1, map: st && st.map });
    const mk = (seg) => { const g = new THREE.CylinderGeometry(0.75, 0.75, 1.25, seg, 1, false); g.rotateZ(Math.PI / 2); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y < -0.5) P.setY(i, -0.5 - (y + 0.5) * 0.4); } g.computeVertexNormals(); return g; };   // a little flattened where it sits
    stats.bales = lodInstances(level, 'bales', bales, [{ near: [{ geometry: mk(18), material: bm }], far: [{ geometry: mk(8), material: side }] }], { chunk: 120, near: 150, far: reach + 300, castNear: true, castFar: false }).count;
  }
  // [cyp5] the user's own Narrow Italian Cypress (Models/Cypress Tree 3: 29k tris, a 2K juniper-spray atlas; converted from its
  // ASCII FBX, cm -> m, kept as modelled: no squeeze, no simplified stand-in). LOD0 every foliage card (branches decimated to
  // 3.3k, hidden in the crown) within ~70 m; LOD1 a third of the cards scaled up to keep the mass, trunk only, to ~300 m;
  // beyond that three crossed cards of the same tree rendered from three sides (albedo + a rounded crown normal). The old
  // pack cypress and the procedural columns are the fallback if the files fail to load.
  const cyp5 = /[?&]nocyp5\b/.test(typeof location !== 'undefined' ? location.search : '') ? null : await (async () => { try {   // ?nocyp5: the old trees (A/B)
    const [g0, g1] = await Promise.all(['vine_cypress5.glb', 'vine_cypress5_lod.glb'].map((f) => new GLTFLoader().loadAsync(ROOT() + 'drift/props/' + f)));
    const [lt, ln, bt, bn, it, inr] = await Promise.all([['vine_cypress5_leaf.webp', 1], ['vine_cypress5_leaf_nrm.jpg', 0], ['vine_cypress5_bark.jpg', 1], ['vine_cypress5_bark_nrm.jpg', 0], ['vine_cypress5_imp.webp', 1], ['vine_cypress5_imp_nrm.jpg', 0]].map(([f, c]) => loadTex(f, !!c)));
    if (!lt || !it) return null;
    for (const t of [lt, ln, bt, bn, it, inr]) if (t) { t.flipY = false; t.needsUpdate = true; }   // glTF uv convention (and the impostor's, below)
    for (const t of [lt, ln, it, inr]) if (t) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    const leafO = { sunDir: sunW, sunColor: sunC, alphaTest: 0.42, transl: 0.4, vtx: false, color: 0xe4ecd8 };   // a touch warmer than the source's blue-green (Tuscan light)
    const leafM = leafMaterial(lt, ln, leafO); leafM.normalScale.set(1, -1); leafM.name = 'vine:cypress5';
    const barkM = new THREE.MeshStandardMaterial({ map: bt, normalMap: bn, roughness: 0.92, metalness: 0 }); barkM.normalScale.set(1, -1); barkM.name = 'vine:cypress5-bark';
    const U = 1 / 11.432, parts = (gl) => { gl.scene.updateMatrixWorld(true); const out = [];
      gl.scene.traverse((o) => { if (!o.isMesh) return; const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); g.applyMatrix4(new THREE.Matrix4().makeScale(U, U, U)); g.computeBoundingSphere();
        out.push({ geometry: g, material: /leaves/.test(o.material.name || '') ? leafM : barkM }); });
      return out; };
    // the impostor: 3 vertical cards 60 deg apart, each mapped to its third of the atlas (rendered with the camera's right =
    // R, looking along -N), unit height, 0.373 wide
    const R = [[-1, 0, 0], [-0.5, 0, 0.866], [0.5, 0, 0.866]], N = [[0, 0, -1], [-0.866, 0, -0.5], [-0.866, 0, 0.5]], w = 0.3728, pos = [], nrm = [], uv = [], idx = [];
    R.forEach((r, k) => { const b = pos.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(r[0] * (u - 0.5) * w, v, r[2] * (u - 0.5) * w); nrm.push(...N[k]); uv.push((k + u) / 3, 1 - v); }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3); });
    const ig = new THREE.BufferGeometry(); ig.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ig.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); ig.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ig.setIndex(idx); ig.computeBoundingSphere();
    const impM = leafMaterial(it, inr, { ...leafO, alphaTest: 0.5, transl: 0.25 }); impM.normalScale.set(1, -1); impM.name = 'vine:cypress5-far';
    return { lod0: parts(g0), lod1: parts(g1), far: [{ geometry: ig, material: impM }] };
  } catch (e) { console.warn('[vine] cypress5', e); return null; } })();
  stats.cypress5 = !!cyp5; let cypP = null;
  if (cyp5) {
    const items = cypItems.map((it) => ({ ...it, v: 0 })), n0 = 55 + 15 * q;
    stats.cypressNear = lodInstances(level, 'cypress-near', items, [{ near: cyp5.lod0, far: null }], { chunk: 60, near: n0, far: n0 + 1, castNear: false }).count;
    // [perf2] the near cypresses (21k triangles) cast through their lighter version, drawn into the shadow maps only (reflect.js CASTER_LAYER): 0.9 M of the map's 2.3 M shadow triangles
    lodInstances(level, 'cypress-near-cast', items, [{ near: cyp5.lod1, far: null }], { chunk: 60, near: n0, far: n0 + 1, castNear: true });
    for (const g of level.root.children) if (g.name === 'vine:cypress-near-cast') g.traverse((o) => { if (o.isMesh) { o.layers.set(7); o.layers.enable(8); } });   // ... and the car's reflection probe sees them (layer 8)
    else if (g.name === 'vine:cypress-near') g.traverse((o) => { if (o.isMesh) o.userData.noProbe = true; });
    stats.cypress = lodInstances(level, 'cypress', items, [{ near: cyp5.lod1, far: cyp5.far }], { chunk: 60, near: 230 + 70 * q, far: 2500, castNear: true, castFar: false, hideBelow: n0 });
  } else if (cypP = await cypPack()) { cypV.forEach((V, k) => { V.near = [...cypP, { geometry: (() => { const cg = cypressGeo2(k + 1, true).core.clone(); cg.applyMatrix4(new THREE.Matrix4().makeScale(0.7, 1, 0.7)); return cg; })(), material: cypMat }]; }); stats.cypress = lodInstances(level, 'cypress', cypItems, cypV, { chunk: 100, near: 85 + 15 * q, far: 2500, castNear: true, castFar: true }); }
  else stats.cypress = lodInstances(level, 'cypress', cypItems, cypV, { chunk: 200, near: 160 + 60 * q, far: 2500, castNear: true, castFar: true });

  // ================================================================ life: wildflowers on the verges, farm tracks, poles and wires, farm details
  {
    // wildflower and grass tufts (poppies, chamomile, yellow, mixed): crossed cards in clumps along both sides of every wall
    // [vine] pass 3: single stems (one to three flowers and a few blades per card) scattered loosely into the verge grass,
    // poppies in drifts, no clumps: a lone card turned at random every metre or so where the drift noise allows
    const fTex = await loadTex('vine_flowers2_col.png', true), fMat = leafMaterial(fTex, null, { sunDir: sunW, sunColor: sunC, transl: 0.6, alphaTest: 0.45, vtx: false });
    const cells = Array.from({ length: 8 }, (_, c) => { const M = new Mesher(); M.quad([-0.17, 0, 0], [0.17, 0, 0], [0.17, 0.68, 0], [-0.17, 0.68, 0], [[c / 8, 0], [(c + 1) / 8, 0], [(c + 1) / 8, 1], [c / 8, 1]], [1, 1, 1], [0, 1, 0]); const g = M.geometry(); g.deleteAttribute('color'); return g; });
    const fl = [];
    for (let s = road.sStart - 120, k = 0; s < road.sFinish + 150; s += 0.9, k++) for (const sd of [-1, 1]) {
      const drift = Math.sin(s * 0.021 + sd * 1.7) * 0.5 + Math.sin(s * 0.0071 + sd) * 0.5; if (hash(k * 1.7 + sd) > 0.25 + 0.45 * Math.max(0, drift)) continue;
      const inner = hash(k * 2.3 + sd) < 0.25, t = sd * (inner ? tr.val('rw', s) + 0.5 + hash(k * 4.1) * (railOff - 1.0) : E(s) + 0.8 + Math.pow(hash(k * 3.7 + sd), 1.6) * 9), p = P(s + (hash(k * 5.9) - 0.5) * 0.9, t);
      if (kept(K, p.x, p.z) === 'river') continue;
      const v = drift > 0.2 ? (hash(k * 6.1) < 0.8 ? Math.floor(hash(k * 7.3) * 3) : 7) : 3 + Math.floor(hash(k * 5.3) * 4);
      fl.push({ x: p.x, y: H(p.x, p.z) - 0.04, z: p.z, yaw: hash(k * 8.1) * 6.28, sc: 0.75 + hash(k * 3.3) * 0.6, v });
    }
    stats.flowers = lodInstances(level, 'flowers', fl, cells.map((g) => ({ near: [{ geometry: g, material: fMat }], far: null })), { chunk: 160, near: 80, far: 81, castNear: false }).count;
    // farm tracks: pale gravel lanes from the road wall to the nearer farms, draped on the ground, with timber fences along some
    const gset = await A.loadTexSet('gravel_pale').catch(() => null); if (gset) for (const t of [gset.map, gset.normalMap]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    const gM = new Mesher(), fences = [], poles = [];
    for (const f of farmSpots) {
      if (f.path && f.path.length > 2) { let u = 0; const pts = f.path;   // [vine2] the hill farm's zig-zag track
        for (let k = 0; k < pts.length - 1; k++) { const [x0, z0] = pts[k], [x1, z1] = pts[k + 1], L = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / L * 1.5, nz = (x1 - x0) / L * 1.5;
          gM.quad([x0 - nx, 0, z0 - nz], [x1 - nx, 0, z1 - nz], [x1 + nx, 0, z1 + nz], [x0 + nx, 0, z0 + nz], [[0, u / 2.5], [0, (u + L) / 2.5], [1.2, (u + L) / 2.5], [1.2, u / 2.5]], [1, 1, 1], [0, 1, 0]); u += L; } }
      const q = {}; tr.project(f.x, f.z, -1, q); if (!(q.d < 200)) continue;
      const sd = Math.sign(q.t) || 1, a = P(q.s, sd * (E(q.s) + 1.2)), pts = [];
      for (let k = 0; k <= 24; k++) { const u = k / 24, wob = Math.sin(u * Math.PI) * (hash(f.k * 3.3) - 0.5) * 30; const x = a.x + (f.x - a.x) * u, z = a.z + (f.z - a.z) * u, nx = -(f.z - a.z), nz = f.x - a.x, nl = Math.hypot(nx, nz) || 1; pts.push([x + nx / nl * wob, z + nz / nl * wob]); }
      let u = 0;
      for (let k = 0; k < pts.length - 1; k++) {
        const [x0, z0] = pts[k], [x1, z1] = pts[k + 1], L = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / L * 1.6, nz = (x1 - x0) / L * 1.6;
        gM.quad([x0 - nx, 0, z0 - nz], [x1 - nx, 0, z1 - nz], [x1 + nx, 0, z1 + nz], [x0 + nx, 0, z0 + nz], [[0, u / 2.5], [0, (u + L) / 2.5], [1.3, (u + L) / 2.5], [1.3, u / 2.5]], [1, 1, 1], [0, 1, 0]); u += L;
        if (hash(f.k * 7 + k) < 0.5 && k > 1) fences.push([x0 + nx * 1.6, H(x0 + nx * 1.6, z0 + nz * 1.6) - 0.05, z0 + nz * 1.6, Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2, 1]);
      }
    }
    if (gM.i.length) { const m = new THREE.Mesh(gM.geometry(), drapeMaterial(terrain, { map: gset && gset.map, normalMap: gset && gset.normalMap, color: 0xd8ccb0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 0.06)); m.receiveShadow = true; m.frustumCulled = false; m.name = 'vine:farm-tracks'; level.root.add(m); }
    stats.fences = await instProp(level, A, 'fence_timber', fences, { chunk: 200, far: 600 });
    // a line of wooden telephone poles along the descent, wires sagging between them
    const ds0 = road.sStart + (road.sFinish - road.sStart) * 0.76;
    for (let s = ds0, k = 0; s < road.sFinish + 120; s += 46, k++) { const p = P(s, E(s) + 7 + (hash(k) - 0.5) * 1.5); if (kept(K, p.x, p.z)) continue; poles.push([p.x, H(p.x, p.z) - 0.2, p.z, p.h + Math.PI / 2, 1]); }
    stats.poles = await instProp(level, A, 'utility_pole', poles, {});
    if (poles.length > 1) {
      const spans = [];
      for (let i = 0; i + 1 < poles.length; i++) { const a = poles[i], b = poles[i + 1]; if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 80) continue; for (const zl of [-0.84, 0.84]) spans.push([new THREE.Vector3(a[0] + Math.sin(a[3]) * zl, a[1] + 6.55, a[2] + Math.cos(a[3]) * zl), new THREE.Vector3(b[0] + Math.sin(b[3]) * zl, b[1] + 6.55, b[2] + Math.cos(b[3]) * zl)]); }
      const m = new THREE.Mesh(cableGeo(spans, { sag: 0.9 }), new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.6, metalness: 0.2 })); m.name = 'vine:wires'; level.root.add(m);
    }
    // farm details: crates and pallet stacks by the barns, a stone well, and a small red vineyard tractor at the estate
    const crates = [], pallets = [];
    for (const f of farmSpots) {
      const c0 = Math.cos(f.yaw), s0 = Math.sin(f.yaw);
      for (let j = 0; j < 3; j++) { const lx = -6 + j * 1.6, lz = 8.5, x = f.x + lx * c0 + lz * s0, z = f.z - lx * s0 + lz * c0; (j % 2 ? pallets : crates).push([x, H(x, z) - 0.03, z, f.yaw + hash(j) * 0.4, 1]); }
      if (hash(f.k * 4.9) < 0.45) {   // the well: a round stone curb, two posts and a little tiled roof
        const lx = 9, lz = -9, x = f.x + lx * c0 + lz * s0, z = f.z - lx * s0 + lz * c0, gy = H(x, z);
        const ring = new THREE.CylinderGeometry(0.85, 0.9, 0.95, 18, 1, true), m = new THREE.Mesh(ring, stoneM); ring.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ring.attributes.position.count * 3).fill(0.85), 3));
        m.position.set(x, gy + 0.4, z); m.castShadow = true; m.receiveShadow = true; level.root.add(m);
        const cap = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.92, 18), new THREE.MeshStandardMaterial({ color: 0x8c8274, roughness: 0.9 })); cap.rotation.x = -Math.PI / 2; cap.position.set(x, gy + 0.88, z); level.root.add(cap);
        for (const e of [-1, 1]) walls.box(x + c0 * e * 0.8, z - s0 * e * 0.8, gy + 0.8, gy + 2.6, 0.18, 0.18, f.yaw, 2.2, [0.8, 0.76, 0.7]);
        roofs.gable(x, z, gy + 2.6, 2.0, 1.4, f.yaw, 0.5, 0.15, 2.2, [0.9, 0.82, 0.78], null);
      }
      if (f.estate) {   // a narrow vineyard tractor: red bonnet, black cab frame, big rears
        const tx = f.x + 12 * c0 - 4 * s0, tz = f.z - 12 * s0 - 4 * c0, gy = H(tx, tz), yaw = f.yaw + 0.5, cy = Math.cos(yaw), sy = Math.sin(yaw);
        const grp = new THREE.Group(); grp.position.set(tx, gy, tz); grp.rotation.y = yaw; grp.name = 'vine:tractor';
        const red = new THREE.MeshStandardMaterial({ color: 0xa8231a, roughness: 0.45, metalness: 0.3 }), blk = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6, metalness: 0.4 }), tyreM = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.95 });
        const add = (g, m, x, y, z, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.z = rz; o.castShadow = true; o.receiveShadow = true; grp.add(o); };
        add(new THREE.BoxGeometry(0.75, 0.75, 1.7), red, 0, 0.95, 0.9); add(new THREE.BoxGeometry(0.9, 0.5, 1.0), red, 0, 0.85, -0.3);
        for (const e of [-1, 1]) { add(new THREE.CylinderGeometry(0.62, 0.62, 0.32, 18), tyreM, e * 0.68, 0.62, -0.6, Math.PI / 2); add(new THREE.CylinderGeometry(0.4, 0.4, 0.26, 16), tyreM, e * 0.58, 0.4, 1.35, Math.PI / 2); add(new THREE.BoxGeometry(0.05, 1.3, 0.05), blk, e * 0.5, 1.75, -0.75); add(new THREE.BoxGeometry(0.05, 1.3, 0.05), blk, e * 0.5, 1.75, 0.15); }
        add(new THREE.BoxGeometry(1.1, 0.06, 1.05), blk, 0, 2.42, -0.3); add(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8), blk, 0.25, 1.75, 1.3);
        level.root.add(grp); void cy; void sy; stats.tractor = 1;
      }
    }
    stats.crates = await instProp(level, A, 'crate_stack', crates, {}); await instProp(level, A, 'pallet_stack', pallets, {});
  }
  // the strada provinciale's wear: crumbled dusty edges, cut-in repair patches, tar snakes along and across the lanes
  try { stats.wear = await roadWear(level, A, { s0: road.sStart - 160, s1: road.sFinish + 200, edge: true, patches: 110, patchColor: 0x8a8784, snakes: 320, seed: 3 }); } catch (e) { console.warn('[vine] road wear failed', e); }   // [artd] patches a shade lighter (one beside the car read as a hole in low sun)
  // ================================================================ build the merged meshes
  for (const [M, mat, name] of [[coping, bridgeAshlar || ashlarM, 'vine:bridge-coping'], [bwalls, bridgeRubble || stoneM, 'vine:bridge-parapet'], [walls, stoneM, 'vine:walls'], [ashlar, ashlarM, 'vine:ashlar'], [roofs, roofM, 'vine:roofs'], [plaster, plasterM, 'vine:plaster']]) for (const m of M.meshes(mat, name)) level.root.add(m);
  if (boxes.length) boxesMesh(level, boxes, { name: 'vine:details', roughness: 0.75, metalness: 0 });
  stats.boxes = boxes.length; stats.ms = Math.round(performance.now() - T0);
}

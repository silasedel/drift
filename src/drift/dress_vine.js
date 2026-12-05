// VINEYARD HILLS: Tuscan wine country at golden hour. [vine]
// The road's edges are low dry-stone walls drawn exactly on the barrier line (the collision line), so every wall you hit
// is where it is drawn. Beyond them: parcels of vine rows (instanced 6 m segments on a real grape-leaf atlas, near and far
// versions), olive groves, oak woods (the shared nature planting, kept to the wood parcels), lines of Italian cypresses
// and the cypress avenue, stone farmhouses (casali) with terracotta roofs, a wine estate with barrels, the walled hilltop
// borgo with its towers and campanile inside the big sweeper, the stone bridge over the river ravine and an old aqueduct
// that the road passes under.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { frame, hash, boxesMesh, instProp } from './dress_kit.js';
import { foliageMaterial } from './coast_rocks.js';
import { Mesher, vineSegmentGeo, VINE_SEG, cypressGeo, oliveGeo, lodInstances } from './vine_geo.js';
import { VINE_BRIDGE } from './maps_vine.js';

const ROOT = () => ((import.meta.env && import.meta.env.DEV) ? '/' : ((import.meta.env && import.meta.env.BASE_URL) || './'));
const texLoader = new THREE.TextureLoader();
const loadTex = (file, srgb) => new Promise((res) => texLoader.load(ROOT() + 'drift/tex/' + file, (t) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; res(t); }, undefined, () => res(null)));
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
  KEEP.level = level; KEEP.discs = []; KEEP.strips = [];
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
  return null;
}

// [vine] the shared nature planting (dress.js NATURE.vine): dry golden verges, oak woods only in the wood parcels
export const VINE_NATURE = {
  stands: [[9, [['oak_big', 3], ['oak', 2], ['oak_big_gold', 1.2], ['oak_autumn', 0.8]]]],
  forest: { base: 0.85, mask: 0.1, near: 0.0, farT: 620, minNy: 0.75, steepNy: 0.6 },
  avoid: (level, x, z) => { const K = keepOut(level); if (kept(K, x, z, 8)) return true; const p = parcelAt(x, z); return p.kind !== 'woods' || p.edge < 3; },
  keepOut: 6, lodK: 0.8, treeBudget: 300000,
  bush: { rate: 0.35, tints: [[0.62, 0.66, 0.4], [0.74, 0.7, 0.42], [0.55, 0.6, 0.38]], dry: 0.4, fern: 0 },
  grass: { tint: [0.9, 0.86, 0.5], dry: [1.16, 1.0, 0.6], vary: 0.2, verge: 1.6, field: 0.4, band: 26, kinds: [['tuft', 5], ['tall', 2.4], ['weed', 1.0], ['seed', 2.6]] },
  rocks: 0, logs: 0,
};

export async function dressVine(level, A) {
  const { tr, P, E, ground } = frame(level), road = level.road, terrain = level.terrain, K = keepOut(level), q = Math.min(1.3, Math.max(0.4, level.q.scatter || 1));
  const stats = level.vineStats = {}, T0 = performance.now();
  const [stoneM, ashlarM, roofM, plasterM] = await Promise.all([pbr(A, 'vine_stone'), pbr(A, 'vine_ashlar'), pbr(A, 'vine_roof'), pbr(A, 'vine_plaster')]);
  const walls = new Mesher(), ashlar = new Mesher(), roofs = new Mesher(), plaster = new Mesher(), boxes = [];
  const H = (x, z) => terrain.height(x, z);
  const clr = level.natClearance || (() => 1e9);
  const railOff = level.def.road.railOffset ?? 2.4;

  // ================================================================ the bridge deck: flat to the parapet, the parapet is the wall
  const bridge = (tr.tags || []).find((g) => g.tag === 'bridge');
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
        const top = deck ? yR + 0.95 : Math.max(yR + 0.72, Math.max(g0, g1) + 0.45), bot = deck ? yR - 0.9 : Math.min(yR - 0.35, Math.min(g0, g1) - 0.4);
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
        const Q = (p0, p1, p2, p3, uv) => (fl ? walls.quad(p1, p0, p3, p2, [uv[1], uv[0], uv[3], uv[2]], col) : walls.quad(p0, p1, p2, p3, uv, col));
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
    const B = VINE_BRIDGE, sm = (bridge.s0 + bridge.s1) / 2, c = P(sm, 0), yaw = c.h + Math.PI / 2, half = (B.len + 26) / 2, wd = (E(sm) + 0.55) * 2, yD = c.y - 0.9, yBed = c.y - B.drop - 9;
    // elevation: a solid spandrel wall with three arches, extruded across the road; local x along the road, z across
    const sh = new THREE.Shape(); sh.moveTo(-half, yBed - c.y); sh.lineTo(half, yBed - c.y); sh.lineTo(half, -0.9); sh.lineTo(-half, -0.9); sh.lineTo(-half, yBed - c.y);
    const spans = [[-16, 13.5], [0, 15.5], [16, 13.5]];
    for (const [ax, w] of spans) { const hole = new THREE.Path(), r = w / 2, spring = -B.drop + 1.0 - 0.6; hole.moveTo(ax - r, yBed - c.y + 0.5); hole.lineTo(ax - r, spring); hole.absarc(ax, spring, r, Math.PI, 0, true); hole.lineTo(ax + r, yBed - c.y + 0.5); hole.lineTo(ax - r, yBed - c.y + 0.5); sh.holes.push(hole); }
    const eg = new THREE.ExtrudeGeometry(sh, { depth: wd, bevelEnabled: false, curveSegments: 18 });
    eg.translate(0, 0, -wd / 2);
    const uv = eg.attributes.uv, pos = eg.attributes.position, nr = eg.attributes.normal; eg.computeVertexNormals();
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), nx = Math.abs(nr.getX(i)), nz = Math.abs(nr.getZ(i)); uv.setXY(i, (nz > 0.5 ? x : nx > 0.5 ? z : x + z) / 2.4, (Math.abs(nr.getY(i)) > 0.5 ? z : y) / 2.4); }
    const col = new Float32Array(pos.count * 3).fill(0.92); eg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(eg, stoneM); m.position.set(c.x, c.y, c.z); m.rotation.y = c.h - Math.PI / 2; m.castShadow = true; m.receiveShadow = true; m.name = 'vine:bridge'; level.root.add(m);
    // cutwaters (pointed piers) on both faces, and the river
    for (const px of [-8, 8]) for (const e of [-1, 1]) { const q = P(sm + px, e * (wd / 2 + 1.2)); ashlar.box(q.x, q.z, yBed, c.y - B.drop - 1, 2.6, 2.6, c.h + Math.PI / 4, 2.4, [0.9, 0.88, 0.84]); }
    const water = new THREE.Mesh(new THREE.PlaneGeometry(B.len + 60, 1800, 1, 1), new THREE.MeshStandardMaterial({ color: 0x23312a, roughness: 0.06, metalness: 0.0, envMapIntensity: 1.0 }));
    water.rotation.set(-Math.PI / 2, 0, -c.h); water.position.set(c.x, c.y - B.drop + 1.6, c.z); water.receiveShadow = true; water.name = 'vine:river'; level.root.add(water);
    // the river banks: bushes and trees where the ground comes down near the water, along the ravine both ways from the bridge
    const wy = c.y - B.drop + 1.6, bank = [], trees = [];
    for (let k = 0; k < 220; k++) {
      const along = (hash(k * 3.7) - 0.5) * 2 * (B.len / 2 + 14), d = (hash(k * 1.9) < 0.5 ? -1 : 1) * (18 + hash(k * 5.3) * 380), q = P(sm + along, d), gy = H(q.x, q.z);
      if (gy < wy + 0.3 || gy > wy + 4.5) continue;
      if (hash(k * 7.7) < 0.3) trees.push([q.x, gy - 0.3, q.z, hash(k) * 6.28, 0.6 + hash(k * 2.2) * 0.5]); else bank.push([q.x, gy - 0.1, q.z, hash(k) * 6.28, 0.8 + hash(k * 4.4) * 1.0]);
    }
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
    const eg = new THREE.ExtrudeGeometry(sh, { depth: 3, bevelEnabled: false, curveSegments: 14 }); eg.translate(0, 0, -1.5); eg.computeVertexNormals();
    const uv = eg.attributes.uv, pos = eg.attributes.position, nr = eg.attributes.normal;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), nz = Math.abs(nr.getZ(i)), ny = Math.abs(nr.getY(i)); uv.setXY(i, (nz > 0.5 ? x : ny > 0.5 ? x : z) / 2.6, (ny > 0.5 ? z : y) / 2.6); }
    eg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3).fill(0.95), 3));
    const m = new THREE.Mesh(eg, ashlarM); m.position.set(c.x, c.y, c.z); m.rotation.y = c.h + Math.PI; m.castShadow = true; m.receiveShadow = true; m.name = 'vine:aqueduct'; level.root.add(m);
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
    const wallH = 9, base = (x, z) => H(x, z);
    // curtain wall: segments of ~4 m with merlons, square towers every ~40 m (Monteriggioni)
    let acc = 0; const towers = [];
    for (let k = 0; k < 96; k++) {
      const a0 = k / 96 * Math.PI * 2, a1 = (k + 1) / 96 * Math.PI * 2, r0 = RW(a0), r1 = RW(a1);
      const x0 = D.x + Math.cos(a0) * r0, z0 = D.z + Math.sin(a0) * r0, x1 = D.x + Math.cos(a1) * r1, z1 = D.z + Math.sin(a1) * r1;
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(z1 - z0), x1 - x0), gy = Math.min(base(x0, z0), base(x1, z1), base(mx, mz));
      ashlar.box(mx, mz, gy - 4, gy + wallH, L + 0.25, 1.8, yaw, 2.6, [0.96, 0.93, 0.86]);
      for (let mrl = 0; mrl < 2; mrl++) { const f = (mrl + 0.5) / 2, px = x0 + (x1 - x0) * f, pz = z0 + (z1 - z0) * f; ashlar.box(px, pz, gy + wallH, gy + wallH + 1.1, L * 0.3, 1.8, yaw, 2.6, [0.96, 0.93, 0.86]); }
      acc += L; if (acc > 38) { acc = 0; towers.push([mx, mz, yaw, gy]); }
    }
    for (const [x, z, yaw, gy] of towers) ashlar.box(x + Math.cos(Math.atan2(z - D.z, x - D.x)) * 1.4, z + Math.sin(Math.atan2(z - D.z, x - D.x)) * 1.4, gy - 4, gy + wallH + 6.5, 6.2, 5.6, yaw, 2.6, [0.95, 0.91, 0.84]);
    // houses: rings of blocks inside the walls, along lanes; a piazza with the church and the campanile, a tall torre
    const tints = [[1.0, 0.86, 0.66], [0.98, 0.78, 0.58], [1.0, 0.9, 0.74], [0.94, 0.74, 0.56], [0.96, 0.84, 0.7]];
    const house = (x, z, yaw, w, d, h, kind) => {
      const c0 = Math.cos(yaw), s0 = Math.sin(yaw); let lo = 1e9, hi = -1e9;
      for (const [lx, lz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [0, 0]]) { const y = base(x + lx * c0 + lz * s0, z - lx * s0 + lz * c0); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      const gy = hi - 0.2, M = kind ? plaster : ashlar, colr = kind ? tints[Math.floor(hash(x * 0.7 + z) * tints.length)] : [0.95, 0.9, 0.82];
      M.box(x, z, lo - 1.5, gy + h, w, d, yaw, kind ? 3 : 2.6, colr, false);
      const rt = [0.92 + hash(x) * 0.12, 0.86 + hash(z) * 0.1, 0.82];
      if (hash(x * 3.3 + z) < 0.6) roofs.gable(x, z, gy + h, w, d, yaw, 0.36, 0.4, 2.2, rt, M, colr, kind ? 3 : 2.6); else roofs.hip(x, z, gy + h, w, d, yaw, 0.36, 0.4, 2.2, rt);
      // windows with shutters on the long faces, one row per storey
      const c = Math.cos(yaw), s = Math.sin(yaw), storeys = Math.max(1, Math.floor(h / 3.2)), nw = Math.max(1, Math.floor(w / 3.2));
      for (const e of [-1, 1]) for (let st = 0; st < storeys; st++) for (let k = 0; k < nw; k++) {
        if (hash(x * 1.3 + k * 7 + st * 3 + e) < 0.18) continue;
        const lx = (k + 0.5 - nw / 2) * (w / nw), lz = e * (d / 2 + 0.03), wx = x + lx * c + lz * s, wz = z - lx * s + lz * c, wy = gy + 1.9 + st * 3.2;
        boxes.push([wx, wy, wz, 0.9, 1.35, 0.08, yaw, 0x1b1714]);
        const shut = hash(k * 2.1 + st + x) < 0.5 ? 0x4a5638 : 0x6a4a2c;
        if (hash(k * 5.1 + z + st) < 0.35) boxes.push([wx, wy, wz, 0.95, 1.4, 0.12, yaw, shut]);
        else for (const f of [-1, 1]) boxes.push([wx + c * f * 0.72, wy, wz - s * f * 0.72, 0.46, 1.4, 0.1, yaw, shut]);
      }
    };
    const pz = { x: D.x + 6, z: D.z - 4 };   // the piazza, a little off centre
    for (let ring2 = 0; ring2 < 6; ring2++) {
      const rr0 = 14 + ring2 * 14; const nh = Math.floor(rr0 * Math.PI * 2 / 11);
      for (let k = 0; k < nh; k++) {
        const a = k / nh * Math.PI * 2 + ring2 * 0.4, rr = rr0 + (hash(k * 3 + ring2) - 0.5) * 3; if (rr > RW(a) - 7) continue;
        const x = D.x + Math.cos(a) * rr, z = D.z + Math.sin(a) * rr; if (Math.hypot(x - pz.x, z - pz.z) < 13) continue;
        const w = 8 + hash(k + ring2 * 9) * 5, d = 7 + hash(k * 1.7 + ring2) * 3, h = 7 + Math.floor(hash(k * 2.3 + ring2 * 5) * 3) * 3;
        house(x, z, -a + Math.PI / 2, w, d, h, hash(k * 9.1 + ring2) < 0.55 ? 1 : 0);
      }
    }
    // church on the piazza (gable facade toward it), campanile beside it, a tall torre
    { const gy = base(pz.x, pz.z) - 0.3, cx = pz.x + 12, cz = pz.z + 3, yaw = 0.3;
      ashlar.box(cx, cz, gy - 3, gy + 13, 24, 13, yaw, 2.6, [1.0, 0.96, 0.88], false); roofs.gable(cx, cz, gy + 13, 24, 13, yaw, 0.38, 0.5, 2.2, [0.92, 0.84, 0.8], ashlar, [1.0, 0.96, 0.88], 2.6);
      const bx = cx + Math.cos(yaw) * 9 + Math.sin(yaw) * 9, bz = cz - Math.sin(yaw) * 9 + Math.cos(yaw) * 9;
      ashlar.box(bx, bz, gy - 3, gy + 30, 5.2, 5.2, yaw, 2.6, [0.98, 0.93, 0.84]); roofs.hip(bx, bz, gy + 30, 5.2, 5.2, yaw, 0.9, 0.2, 2.2, [0.9, 0.8, 0.76]);
      for (const [lx, lz] of [[2.62, 0], [-2.62, 0], [0, 2.62], [0, -2.62]]) boxes.push([bx + lx * Math.cos(yaw) + lz * Math.sin(yaw), gy + 26.5, bz - lx * Math.sin(yaw) + lz * Math.cos(yaw), Math.abs(lz) > 0 ? 1.6 : 0.1, 3.2, Math.abs(lx) > 0 ? 1.6 : 0.1, yaw, 0x15120f]);   // belfry openings
      const tx = D.x - 18, tz = D.z + 14, tg = base(tx, tz) - 0.3;
      ashlar.box(tx, tz, tg - 3, tg + 36, 6.4, 6.4, 0.1, 2.6, [0.9, 0.86, 0.78]);
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; ashlar.box(tx + Math.cos(a) * 2.8, tz + Math.sin(a) * 2.8, tg + 36, tg + 37.3, 1.1, 1.1, a, 2.6, [0.9, 0.86, 0.78]); }
      for (let k = 0; k < 5; k++) boxes.push([tx + 3.22, tg + 8 + k * 6, tz, 0.1, 1.6, 0.8, 0.1, 0x16130f]);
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
  // the estate: the nearest good spot to the start straight gets the cellar barrels out front
  const estate = farmSpots.reduce((b, f) => (!b || Math.abs(f.s - road.sStart - 250) < Math.abs(b.s - road.sStart - 250) ? f : b), null);
  const barrels = [];
  for (const f of farmSpots) {
    const { x, z, yaw } = f, gy = H(x, z) - 0.3, w = 15 + hash(f.k) * 6, d = 9.5 + hash(f.k + 1) * 2, h = 7 + hash(f.k + 2) * 2.5, stone = hash(f.k + 3) < 0.55;
    const M = stone ? walls : plaster, col = stone ? [0.95, 0.9, 0.82] : [[1.0, 0.84, 0.62], [0.98, 0.8, 0.64], [1.0, 0.9, 0.72]][f.k % 3];
    M.box(x, z, gy - 2.5, gy + h, w, d, yaw, stone ? 2.2 : 3, col, false);
    roofs.hip(x, z, gy + h, w, d, yaw, 0.38, 0.6, 2.2, [0.94, 0.86, 0.82]);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const ax = x + c * (w / 2 + 4.5), az = z - s * (w / 2 + 4.5);   // lower annex
    M.box(ax, az, gy - 2.5, gy + h - 2.6, 9, d - 1.5, yaw, stone ? 2.2 : 3, col, false); roofs.gable(ax, az, gy + h - 2.6, 9, d - 1.5, yaw + Math.PI / 2, 0.36, 0.5, 2.2, [0.9, 0.82, 0.78], M, col, stone ? 2.2 : 3);
    if (hash(f.k + 4) < 0.7) { const tx = x - c * (w / 2 - 2.4) + s * (d / 2 - 2.4), tz = z + s * (w / 2 - 2.4) + c * (d / 2 - 2.4); M.box(tx, tz, gy - 2.5, gy + h + 4.5, 4.4, 4.4, yaw, stone ? 2.2 : 3, col, false); roofs.hip(tx, tz, gy + h + 4.5, 4.4, 4.4, yaw, 0.4, 0.4, 2.2, [0.92, 0.84, 0.8]); }   // the colombaia
    for (const e of [-1, 1]) for (let st = 0; st < 2; st++) for (let k = 0; k < Math.floor(w / 3.4); k++) {
      const nw = Math.floor(w / 3.4), lx = (k + 0.5 - nw / 2) * (w / nw), lz = e * (d / 2 + 0.03), wx = x + lx * c + lz * s, wz = z - lx * s + lz * c, wy = gy + 1.8 + st * 3.3;
      boxes.push([wx, wy, wz, 0.95, 1.35, 0.08, yaw, 0x1a1613]); for (const fs of [-1, 1]) boxes.push([wx + c * fs * 0.74, wy, wz - s * fs * 0.74, 0.48, 1.4, 0.1, yaw, st ? 0x55603e : 0x4a5638]);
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
  const leafTex = await loadTex('vine_leaf_col.png', true), leafN = await loadTex('vine_leaf_nrm.jpg', false);
  const vineMat = new THREE.MeshStandardMaterial({ map: leafTex, normalMap: leafN, normalScale: new THREE.Vector2(0.7, 0.7), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.82, metalness: 0, color: 0xc8cfa8 }); vineMat.name = 'vine:canopy';
  const vineItems = [], oliveItems = [], cypItems = [], bales = [];
  const reach = 520 * Math.min(1.15, 0.7 + 0.35 * q), rowGap = 2.7, col = new THREE.Color();
  const bb = { x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9 }; for (let s = road.sStart - 200; s < road.sFinish + 200; s += 20) { const p = P(s, 0); bb.x0 = Math.min(bb.x0, p.x); bb.x1 = Math.max(bb.x1, p.x); bb.z0 = Math.min(bb.z0, p.z); bb.z1 = Math.max(bb.z1, p.z); }
  const i0 = Math.floor((bb.x0 - reach) / CELL), i1 = Math.floor((bb.x1 + reach) / CELL), j0 = Math.floor((bb.z0 - reach) / CELL), j1 = Math.floor((bb.z1 + reach) / CELL);
  const okAt = (x, z, near) => { const cl = clr(x, z, reach + 10); if (cl < near || cl > reach) return false; return !kept(K, x, z, 4); };
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const kind = cellKind(i, j), cc = cellCentre(i, j);
    if (kind === 'field' && hash(i * 4.1 + j * 9.3) < 0.7) {   // harvested wheat: round bales left lying in loose rows
      const a0 = hash(i + j * 13) * Math.PI;
      for (let k = 0; k < 26; k++) { const a = (hash(k * 3.3 + i) - 0.5) * 140, b = (Math.floor(hash(k * 7.1 + j) * 5) - 2) * 18 + (hash(k) - 0.5) * 4, x = cc[0] + Math.cos(a0) * a - Math.sin(a0) * b, z = cc[1] + Math.sin(a0) * a + Math.cos(a0) * b, pc = parcelAt(x, z);
        if (pc.i !== i || pc.j !== j || pc.edge < 5 || !okAt(x, z, railOff + 8)) continue; terrain.normal(x, z, _v, 3); if (_v.y < 0.9) continue;
        bales.push({ x, y: H(x, z) + 0.66, z, yaw: a0 + (hash(k * 1.7) - 0.5) * 0.6, sc: 0.9 + hash(k * 2.9) * 0.2, v: 0 }); }
    }
    if (kind !== 'vines' && kind !== 'olives') continue;
    if (clr(cc[0], cc[1], reach + 200) > reach + 90) continue;
    terrain.normal(cc[0], cc[1], _v, 20); const fall = Math.hypot(_v.x, _v.z) > 0.03 ? Math.atan2(_v.z, _v.x) : hash(i * 7 + j) * Math.PI;
    const ang = fall + (hash(i * 1.9 + j * 2.7) < 0.25 ? Math.PI / 2 : 0), ux = Math.cos(ang), uz = Math.sin(ang), vx = -uz, vz = ux;
    const tint = col.setRGB(0.92 + hash(i + j * 3) * 0.16, 0.95 + hash(i * 2 + j) * 0.1, 0.86 + hash(i * 5 + j) * 0.14).clone();
    if (kind === 'vines') {
      for (let b = -CELL; b <= CELL; b += rowGap) for (let a = -CELL; a <= CELL; a += VINE_SEG) {
        const x = cc[0] + ux * a + vx * b, z = cc[1] + uz * a + vz * b, pc = parcelAt(x, z);
        if (pc.i !== i || pc.j !== j || pc.edge < 3.5 || !okAt(x, z, railOff + 5)) continue;
        const h1 = H(x - ux * VINE_SEG / 2, z - uz * VINE_SEG / 2), h2 = H(x + ux * VINE_SEG / 2, z + uz * VINE_SEG / 2), hc = H(x, z);
        terrain.normal(x, z, _v, 4); if (_v.y < 0.935) continue;
        const X = new THREE.Vector3(ux * VINE_SEG, h2 - h1, uz * VINE_SEG).normalize(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3().crossVectors(X, Y).normalize(); Y.crossVectors(Z, X);
        const m = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(x, Math.min(hc, (h1 + h2) / 2) - 0.03, z);
        vineItems.push({ x, y: hc, z, m, v: 0, col: tint });
      }
    } else {
      const sp = 7.5;
      for (let b = -CELL; b <= CELL; b += sp) for (let a = -CELL; a <= CELL; a += sp) {
        const x = cc[0] + ux * a + vx * b + (hash(a * 3 + b) - 0.5) * 1.6, z = cc[1] + uz * a + vz * b + (hash(a + b * 5) - 0.5) * 1.6, pc = parcelAt(x, z);
        if (pc.i !== i || pc.j !== j || pc.edge < 4 || !okAt(x, z, railOff + 6)) continue;
        terrain.normal(x, z, _v, 4); if (_v.y < 0.88) continue;
        const sc = 0.75 + hash(x * 0.3 + z) * 0.45;
        oliveItems.push({ x, y: H(x, z) - 0.05, z, yaw: hash(x + z * 0.7) * 6.28, sc, v: Math.floor(hash(x * 1.7 + z) * 3) });
      }
    }
  }
  // cypresses: the avenue (both sides, every 9 m), pairs at the farms, and lines along ridges and parcel edges
  const cyp = (x, z, hgt, v) => cypItems.push({ x, y: H(x, z) - 0.15, z, yaw: hash(x + z) * 6.28, sc: hgt, v: v ?? Math.floor(hash(x * 3.1 + z) * 4) });
  for (const g of (tr.tags || []).filter((t) => t.tag === 'cypress')) for (let s = g.s0 - 60; s <= g.s1 + 30; s += 9) for (const e of [-1, 1]) { const p = P(s, e * (E(s) + 3.2)); if (!kept(K, p.x, p.z)) cyp(p.x, p.z, 15 + hash(s * 0.31 + e) * 4); }
  for (const f of farmSpots) for (let k = 0; k < 6; k++) { const a = f.yaw + k * 0.5 + 2.2, r = 14 + k * 8.5, x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r; if (okAt(x, z, railOff + 4)) cyp(x, z, 13 + hash(k + f.k) * 5); }
  for (let k = 0; k < 46; k++) {
    const s = road.sStart + hash(k * 4.4) * (road.sFinish - road.sStart), side = hash(k * 1.1) < 0.5 ? -1 : 1, p = P(s, side * (E(s) + 30 + hash(k * 2.2) * 320)), a = hash(k * 6.6) * Math.PI, n = 5 + Math.floor(hash(k * 7.7) * 10);
    for (let m = 0; m < n; m++) { const x = p.x + Math.cos(a) * m * 8, z = p.z + Math.sin(a) * m * 8; if (okAt(x, z, railOff + 4) && parcelAt(x, z).edge < 14) cyp(x, z, 12 + hash(m + k * 3) * 6); }
  }
  // geometry and materials
  const cypMat = foliageMaterial(0x2c3a22, { spray: 2.6 }), barkMat = new THREE.MeshStandardMaterial({ color: 0x5a4a3c, roughness: 0.95 }), oliveMat = foliageMaterial(0x66704f, { spray: 2.4 }), oliveBark = new THREE.MeshStandardMaterial({ color: 0x6e665a, roughness: 0.95 });
  cypMat.name = 'vine:cypress'; oliveMat.name = 'vine:olive';
  const vSeg = [{ near: [{ geometry: vineSegmentGeo(false), material: vineMat }], far: [{ geometry: vineSegmentGeo(true), material: vineMat }] }];
  const cypV = [0, 1, 2, 3].map((k) => { const n = cypressGeo(k + 1, false), f = cypressGeo(k + 1, true); return { near: [{ geometry: n.crown, material: cypMat }, { geometry: n.trunk, material: barkMat }], far: [{ geometry: f.crown, material: cypMat }] }; });
  const olV = [0, 1, 2].map((k) => { const n = oliveGeo(k + 1, false), f = oliveGeo(k + 1, true); return { near: [{ geometry: n.crown, material: oliveMat }, { geometry: n.trunk, material: oliveBark }], far: [{ geometry: f.crown, material: oliveMat }, { geometry: f.trunk, material: oliveBark }] }; });
  stats.vines = lodInstances(level, 'vines', vineItems, vSeg, { chunk: 80, near: 95 + 30 * q, far: reach + 300, castNear: true, castFar: false });
  stats.olives = lodInstances(level, 'olives', oliveItems, olV, { chunk: 96, near: 110 + 50 * q, far: reach + 300, castNear: true, castFar: false });
  if (bales.length) {
    const st = await A.loadTexSet('grass_dry').catch(() => null), bm = new THREE.MeshStandardMaterial({ map: st && st.map, normalMap: st && st.normalMap, color: 0xe8c890, roughness: 0.95 });
    const side = new THREE.MeshStandardMaterial({ color: 0xb89a5c, roughness: 1, map: st && st.map });
    const mk = (seg) => { const g = new THREE.CylinderGeometry(0.75, 0.75, 1.25, seg, 1, false); g.rotateZ(Math.PI / 2); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y < -0.5) P.setY(i, -0.5 - (y + 0.5) * 0.4); } g.computeVertexNormals(); return g; };   // a little flattened where it sits
    stats.bales = lodInstances(level, 'bales', bales, [{ near: [{ geometry: mk(18), material: bm }], far: [{ geometry: mk(8), material: side }] }], { chunk: 120, near: 150, far: reach + 300, castNear: true, castFar: false }).count;
  }
  stats.cypress = lodInstances(level, 'cypress', cypItems, cypV, { chunk: 120, near: 160 + 60 * q, far: 2500, castNear: true, castFar: true });

  // ================================================================ build the merged meshes
  for (const [M, mat, name] of [[walls, stoneM, 'vine:walls'], [ashlar, ashlarM, 'vine:ashlar'], [roofs, roofM, 'vine:roofs'], [plaster, plasterM, 'vine:plaster']]) for (const m of M.meshes(mat, name)) level.root.add(m);
  if (boxes.length) boxesMesh(level, boxes, { name: 'vine:details', roughness: 0.75, metalness: 0 });
  stats.boxes = boxes.length; stats.ms = Math.round(performance.now() - T0);
}

// [highland] Highland Pass scenery (the map: maps_highland.js; the numbers both share: highland_kit.js). The trees, heather
// clumps, tussock grass and boulders come from the nature planting (dress.js NATURE.highland = HIGHLAND_NATURE). This adds:
//   dykes        dry-stone walls along the road where maps_highland.js wallAt() / the loch side says so: drawn on the
//                barrier line, which is a hidden wall in the road's collision (road.js railMode 'hide'), so they collide
//                exactly where they stand; cope stones along the top
//   bridges      the two humpback bridges: parapets (road.wallLine: the collision line is the parapet's face), splayed
//                wings into the dykes, the deck out to the parapets (road.deckEdge), spandrel walls with a stone arch over
//                the burn, the vault under it, the burn itself
//   castle       a ruined tower house on a rocky islet off Castle Point, a broken curtain wall
//   bothy        a roofless stone bothy below the Drovers Bridge
//   sheep        Scottish Blackface sheep grazing the moor in loose flocks (procedural, instanced)
//   cairn        the summit cairn
//   ranges       far mountains round the loch (far_scenery.js), hill fog drifting over the high ground
//   bracken      rust-brown autumn bracken in drifts on the lower slopes
//   rules        the step hook: THE LADDER chain (consecutive hairpins drifted through their apex) and the bridge bonuses
import { bodyBox } from './hitbox.js';   // [hitbox]
import * as THREE from 'three';
import { BRIDGES as HB, DYKE, PARAPET, HIGHLAND_NATURE, GROVES } from './highland_kit.js';
import { highlandRail, wallAt } from './maps_highland.js';
import { hash, instProp } from './dress_kit.js';
import { farMountains } from './far_scenery.js';
import { cableGeo } from './dress_util.js';
import { buildDonan, buildHerds } from './highland_life.js';
import { chainCompile } from '../run/atmos.js';   // [hlpolish]   // [bgv2]
import { buildMoor } from './highland_moor.js';   // [bgv2]
import { edgePosts } from './highland_edge.js';   // [hlpolish]
import { sunShafts } from './highland_rays.js';   // [hlpolish]
export { HIGHLAND_NATURE };
HIGHLAND_NATURE.avoid = (level, x, z) => hlAvoid(level, x, z);   // [hlpolish3] nothing planted through the walls, bridges or buildings

const UP = new THREE.Vector3(0, 1, 0);
const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
function geo(pos, uv, idx, nrm = null) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  if (nrm) g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); else g.computeVertexNormals();
  g.computeBoundingSphere(); return g;
}
function addMesh(level, g, m, name, cast = true) { const o = new THREE.Mesh(g, m); o.name = name; o.castShadow = cast; o.receiveShadow = true; level.root.add(o); return o; }
// a strip of quads between two polylines a[k], b[k] (each [x, y, z]) with u along and v across (metres / tile)
function strip(out, a, b, ua, va, vb) {
  const base = out.pos.length / 3;
  for (let k = 0; k < a.length; k++) { out.pos.push(...a[k], ...b[k]); out.uv.push(ua[k], va[k], ua[k], vb[k]); }
  for (let k = 0; k + 1 < a.length; k++) { const q = base + k * 2; out.idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
}
const buf = () => ({ pos: [], uv: [], idx: [] });

export async function dressHighland(level, A) {
  const tr = level.track, road = level.road, T = level.terrain, def = level.def, stats = {};
  const lochY = tr.lochY ?? (def.biome.sea ? def.biome.sea.level : -1e9);
  const [stone, moss] = await Promise.all([A.texMaterial('hl_drystone', { repeat: 1 }), A.texMaterial('hl_mossstone', { repeat: 1 })]);
  stone.name = 'highland:drystone'; moss.name = 'highland:mossstone';
  // [hlpolish] the dry stone up close: moss in patches and lichen in crusts over the photo texture (world-space noise, so no
  // two metres of wall carry the same marks), on the dykes, the bridges and the cope
  for (const m of [stone, moss]) chainCompile(m, (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 q = vAtW * vec3(1.0, 1.6, 1.0);
        float n1 = fract(sin(dot(floor(q * 1.7), vec3(12.99, 78.23, 37.71))) * 43758.55), n2 = fract(sin(dot(floor(q * 6.5), vec3(39.35, 11.13, 83.17))) * 24634.63);
        float mossW = smoothstep(0.62, 0.9, n1 * 0.7 + n2 * 0.3), lich = step(0.86, n2) * (0.5 + 0.5 * n1);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.72, 0.38), mossW * 0.65);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.62, 0.5), lich * 0.45); }`);
  }, 'hl-stone-moss');
  try { stats.bridges = buildBridges(level, moss, stone); } catch (e) { console.warn('[highland] bridges', e); }
  try { stats.dykes = buildDykes(level, stone); } catch (e) { console.warn('[highland] dykes', e); }
  try { stats.castle = await buildDonan(level, lochY); } catch (e) { console.warn('[highland] donan', e); }   // [bgv2] Eilean Donan (the user's scan); the procedural ruin if it fails
  try { if (!stats.castle) stats.castle = buildCastle(level, moss, lochY); } catch (e) { console.warn('[highland] castle', e); }
  try { stats.bothy = buildBothy(level, moss); } catch (e) { console.warn('[highland] bothy', e); }
  try { stats.cairn = await buildCairn(level, A); } catch (e) { console.warn('[highland] cairn', e); }
  try { stats.herds = await buildHerds(level, lochY); } catch (e) { console.warn('[highland] herds', e); }   // [bgv2] animated cattle and sheep (highland_life.js)
  try { if (!stats.herds || !stats.herds.sheep) stats.sheep = buildSheep(level, lochY); } catch (e) { console.warn('[highland] sheep', e); }
  try { stats.bracken = await buildBracken(level, A, lochY); } catch (e) { console.warn('[highland] bracken', e); }
  try { stats.moor = await buildMoor(level, lochY, { avoid: (l, x, z) => hlAvoid(l, x, z, 0.2) }); } catch (e) { console.warn('[highland] moor', e); }   // [bgv2] heather / bracken / moor-grass cards from the user's atlas
  try { stats.groves = await buildGroves(level, A, lochY); } catch (e) { console.warn('[highland] groves', e); }
  try { stats.boulders = await buildBoulders(level, A, lochY); } catch (e) { console.warn('[highland] boulders', e); }
  try { if (stats.castle && stats.castle.model && level._hlDonanRubble && level._hlDonanRubble.length) stats.castle.rocks = await instProp(level, A, 'boulder_a', level._hlDonanRubble, { chunk: 300, far: 2500, cast: false, tintAll: 0x7a7c76 }); } catch (e) { console.warn('[highland] donan rubble', e); }   // [hlpolish] rubble along the skirt's foot
  try { if (stats.castle && !stats.castle.model) stats.castle.rocks = await castleRocks(level, A, stats.castle, lochY); } catch (e) { console.warn('[highland] islet rocks', e); }
  try { stats.ranges = !!farMountains(level, { foot: 75, peak: 1250, tree: 160, snow: 1e6, forest: 0x1c2416, forest2: 0x2c2620, meadow: 0x343623, rock: 0x4a4c4e, rock2: 0x323436, seed: 5.3, strata: 0, mottle: [0x34262a, 0x29331d, 260],
    // [hlpolish2] layered like the card art: across the loch a LOW dark moor shore (foot 75 m, the first ~2 km), the big mountains
    // behind it the horizon strip's (backdrop.js) and the 3D high ranges only further out; 320 m foothills read as tan dunes and a cone
    // the middle shore across the loch as Highland hillside: ribbed with gullies (gully), heather / moor grass / rock
    // and scree in patches (cover), the summits capped lower (no cone), bluer with distance (blue), a shingle beach and rocky
    // points above the wet line (shore.beach)
    gully: 45, cap: 0.72, spire: 10, footCap: 1.2, footVar: 0.85, rise: [0.5, 0.85], cover: [0x2e2226, 0x2f3a1e, 0x4c4d4e], coverK: 0.85, blue: 0.85,
    fog: 0.45,   // (their own colour through the low loch mist: at the full fog the near shore was all mist, a tan wash)
    rect: true, rstep: 1.016, smooth: 1, shore: Number.isFinite(lochY) ? { y: lochY, band: 3, beach: 2.6 } : null, mirror: Number.isFinite(lochY) ? { y: lochY } : null }); } catch (e) { console.warn('[highland] ranges', e); }   // [bgv2] the far shores in the map's own air (fog: 1), a wet line at the water
  try { stats.fog = hillFog(level); } catch (e) { console.warn('[highland] hill fog', e); }
  try { stats.shafts = sunShafts(level); } catch (e) { console.warn('[highland] sun shafts', e); }   // [hlpolish] light shafts through the cloud gaps (the card art)
  try { stats.signs = ukSigns(level); } catch (e) { console.warn('[highland] signs', e); }
  try { stats.lochans = lochans(level, lochY); } catch (e) { console.warn('[highland] lochans', e); }
  try { stats.pools = bogPools(level, lochY); } catch (e) { console.warn('[highland] pools', e); }
  try { stats.falls = waterfall(level, lochY); } catch (e) { console.warn('[highland] waterfall', e); }   // [artd] draws nothing now (see waterfall)
  try { stats.ladder = await ladderDress(level, A); } catch (e) { console.warn('[highland] ladder dressing', e); }
  try { stats.edgePosts = edgePosts(level); } catch (e) { console.warn('[highland] edge posts', e); }   // [hlpolish]
  try { stats.poles = await telegraph(level, A); } catch (e) { console.warn('[highland] telegraph poles', e); }
  try { stats.grid = cattleGrid(level); } catch (e) { console.warn('[highland] cattle grid', e); }
  try { stats.edges = await crumbleEdges(level, A); } catch (e) { console.warn('[highland] road edges', e); }
  rules(level);
  level.highland = stats;
  return stats;
}

// ---------------------------------------------------------------------------------------------------------------- dykes
// Each run of wall samples (a side, contiguous) is one mesh: the face toward the road stands exactly on the barrier line (the
// hidden collision wall) and leans back a little (a dry-stone batter), a rounded top, the back face, closed ends. The top
// line wanders; a row of cope stones set on edge along it.
// [hlpolish3] the user: "plants going through the brick walls". Every plant (the nature planting's grass, bushes and trees
// through HIGHLAND_NATURE.avoid, and this file's bracken, moor cards and pines) keeps clear of the dry-stone dykes (their
// footprint off the barrier line, plus a plant's half-width), of the bridges with their parapets and wings, and of the
// croft / bothy / cairn footprints. Built lazily from the road's own barrier line, so it works before this file has run.
export function hlAvoid(level, x, z, pad = 0) {
  const K = level._hlKeep || (level._hlKeep = buildKeepOut(level)); if (!K) return false;
  const gx = Math.floor(x / 4), gz = Math.floor(z / 4), R = 1.25 + pad;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const L = K.grid.get((gx + dx) * 73856 + (gz + dz)); if (L) for (let k = 0; k < L.length; k += 2) if ((L[k] - x) ** 2 + (L[k + 1] - z) ** 2 < R * R) return true; }
  for (const b of K.boxes) { const co = Math.cos(b.yaw), so = Math.sin(b.yaw), lx = (x - b.x) * co - (z - b.z) * so, lz = (x - b.x) * so + (z - b.z) * co; if (Math.abs(lx) < b.hx + 1 + pad && Math.abs(lz) < b.hz + 1 + pad) return true; }
  const q = level.track.project(x, z, -1, {});
  for (const g of K.humps) if (q.s > g.s0 && q.s < g.s1 && q.d < level.track.val('rw', q.s) + 5 + pad) return true;
  return false;
}
function buildKeepOut(level) {
  const tr = level.track, road = level.road; if (!tr || !road || !road.rails || !road.rails[0]) return null;
  const grid = new Map(), add = (x, z) => { const key = Math.floor(x / 4) * 73856 + Math.floor(z / 4); let L = grid.get(key); if (!L) grid.set(key, (L = [])); L.push(x, z); }, ds = tr.ds;
  for (let sd = 0; sd < 2; sd++) {
    const R = road.rails[sd], side = sd ? 1 : -1;
    for (let i = (road.iMin ?? 0); i < (road.iMax ?? road.n - 1); i++) {
      if (!isWall(tr, sd, i * ds) || !isWall(tr, sd, (i + 1) * ds)) continue;
      const h = tr.heading(i * ds), nx = -Math.cos(h) * side, nz = Math.sin(h) * side, ax = R[i * 2], az = R[i * 2 + 1], bx = R[i * 2 + 2], bz = R[i * 2 + 3], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 0.6));
      for (let k = 0; k <= n; k++) { const f = k / n, x = ax + (bx - ax) * f + nx * DYKE.base / 2, z = az + (bz - az) * f + nz * DYKE.base / 2; add(x, z); }   // the wall's middle line
    }
  }
  const humps = (tr.tags || []).filter((g) => g.tag === 'hump').map((g) => ({ s0: g.s0 - HB.wing - 3, s1: g.s1 + HB.wing + 3 }));
  return { grid, humps, boxes: level._hlKeepBoxes || [] };
}
function isWall(tr, sd, s) {
  const side = sd ? 1 : -1;
  if ((tr.tags || []).some((g) => g.tag === 'hump' && s > g.s0 - HB.wing - 1 && s < g.s1 + HB.wing + 1)) return false;   // the bridges draw their own
  return highlandRail(side, s, 0, tr) === 'hide';
}
function buildDykes(level, mat) {
  const tr = level.track, road = level.road, T = level.terrain, ds = tr.ds, R = road.rails; if (!R || !R[0]) return 0;
  // [perf] one mesh (and one cope set) per ~120 m of wall, so frustum culling drops what is off screen (one merged set was drawn
  // whole every frame and in every shadow pass)
  const B = buf(), cope = []; let len = 0, nM = 0;
  const cmat = mat.clone(); cmat.color = new THREE.Color(0.42, 0.42, 0.41); cmat.name = 'highland:cope';
  const emit = () => { if (B.idx.length) { addMesh(level, geo(B.pos, B.uv, B.idx), mat, 'highland:dykes'); nM++; } if (cope.length && DYKE.cope) copeStones(level, cmat, cope); B.pos.length = B.uv.length = B.idx.length = 0; cope.length = 0; };
  const lochSide = (s) => (tr.tags || []).some((g) => g.tag === 'loch' && s > g.s0 - 4 && s < g.s1 + 4);
  for (let sd = 0; sd < 2; sd++) {
    const side = sd ? 1 : -1, open = road.railOpen ? road.railOpen[sd] : null;
    let run = [];
    const flush = () => {
      // [hlpolish] the chunks (one mesh each ~30 m, for culling) share the run's seed and running length, so the ragged top
      // carries straight on across every join (it stepped at each one), and only the run's own two ends get an end
      if (run.length >= 3) { let acc0 = 0; for (let a = 0; a < run.length - 1; a += 60) { const L = wallRun(level, run.slice(a, Math.min(run.length, a + 61)), sd, side, B, cope, lochSide(run[0] * ds) && side > 0 ? DYKE.loch : DYKE.h, run[0], acc0, a === 0, a + 61 >= run.length); acc0 += L; len += L; emit(); } }
      run = [];
    };
    for (let i = road.iMin ?? 0; i <= (road.iMax ?? road.n - 1); i++) {
      if (isWall(tr, sd, i * ds) && !(open && open[i])) run.push(i); else flush();
    }
    flush();
  }
  return { m: Math.round(len), meshes: nM };
}
// one wall along samples run[] on side sd; returns its length
function wallRun(level, run, sd, side, B, cope, H, seed0 = run[0], acc0 = 0, head = true, tail = true) {
  const tr = level.track, road = level.road, T = level.terrain, R = road.rails[sd], ds = tr.ds;
  // points every 0.5 m along the barrier line (the rail polyline), each with its outward normal and the ground under it
  const P = [];
  for (let k = 0; k + 1 < run.length; k++) {
    const i = run[k], j = run[k + 1], ax = R[i * 2], az = R[i * 2 + 1], bx = R[j * 2], bz = R[j * 2 + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 0.5));
    for (let q = 0; q < n + (k + 2 === run.length ? 1 : 0); q++) { const f = q / n; P.push({ x: ax + (bx - ax) * f, z: az + (bz - az) * f, s: (i + f * (j - i)) * ds }); }
  }
  let acc = 0;
  for (let k = 0; k < P.length; k++) {
    const p = P[k], q = P[Math.min(P.length - 1, k + 1)], o = P[Math.max(0, k - 1)], tx = q.x - o.x, tz = q.z - o.z, tl = Math.hypot(tx, tz) || 1;
    p.nx = (tz / tl) * side; p.nz = (-tx / tl) * side;                       // outward (away from the road)
    { const h = tr.heading(p.s), rx = -Math.cos(h) * side, rz = Math.sin(h) * side; if (p.nx * rx + p.nz * rz < 0) { p.nx = -p.nx; p.nz = -p.nz; } }
    if (k) acc += Math.hypot(p.x - P[k - 1].x, p.z - P[k - 1].z); p.u = acc;
    const yr = road.surface(p.x - p.nx * 0.05, p.z - p.nz * 0.05, p.s, {}).y;
    p.yIn = Math.min(yr, T.height(p.x, p.z)); p.yOut = T.height(p.x + p.nx * DYKE.base, p.z + p.nz * DYKE.base);
    const base = Math.max(yr, (T.height(p.x, p.z) + p.yOut) / 2);
    const ga = acc0 + acc, sw = (f) => { const a = ga / f, i0 = Math.floor(a), u = a - i0, e = u * u * (3 - 2 * u); return hash(i0 + sd * 977 + seed0) * (1 - e) + hash(i0 + 1 + sd * 977 + seed0) * e - 0.5; };
    const wob = sw(9) * 0.22 + sw(2.3) * 0.08 + (hash(Math.floor(ga / 0.5) * 3.1 + sd) - 0.5) * 0.05;   // [highland2] the cope is the ragged top itself (the on-edge stone boxes read as battlements from the road: DYKE.cope off)   // the top line sags and rises over a few metres, uneven stone to stone
    p.top = base + H + wob;
  }
  // [hlpolish] a finished end: the last metre and a half of a run steps down a little to a big end stone (a dyke's cheek end),
  // instead of a sawn-off face at full height
  const runL = acc; for (const p of P) { const e = Math.min(head ? p.u : 1e9, tail ? runL - p.u : 1e9); if (e < 1.5) p.top -= (1 - e / 1.5) * (p.top - Math.max(p.yIn, p.yOut)) * 0.22; }
  const bat = (DYKE.base - DYKE.top) / 2, U = 2.5;
  const lin = (p, d, y) => [p.x + p.nx * d, y, p.z + p.nz * d];
  const inner0 = P.map((p) => lin(p, 0, p.yIn - 0.4)), inner1 = P.map((p) => lin(p, bat, p.top));
  const top0 = inner1, topM = P.map((p) => lin(p, DYKE.base / 2, p.top + 0.07)), top1 = P.map((p) => lin(p, DYKE.base - bat, p.top));
  const outer1 = top1, outer0 = P.map((p) => lin(p, DYKE.base, p.yOut - 0.4));
  const u = P.map((p) => p.u / U);
  strip(B, inner0, inner1, u, P.map((p) => (p.yIn - 0.4) / U), P.map((p) => p.top / U));
  strip(B, top0, topM, u, P.map(() => 0), P.map(() => 0.08));
  strip(B, topM, top1, u, P.map(() => 0.08), P.map(() => 0.16));
  strip(B, outer1, outer0, u, P.map((p) => p.top / U), P.map((p) => (p.yOut - 0.4) / U));
  // end faces
  for (const k of [head ? 0 : -1, tail ? P.length - 1 : -1]) {
    if (k < 0) continue;
    const p = P[k], b0 = B.pos.length / 3, dn = k ? 1 : -1, ring = [inner0[k], inner1[k], topM[k], top1[k], outer0[k]];
    for (const v of ring) { B.pos.push(...v); B.uv.push(((v[0] - p.x) * p.nx + (v[2] - p.z) * p.nz) / U, v[1] / U); }
    const tri = [[0, 1, 4], [1, 3, 4], [1, 2, 3]]; for (const [a, b, c] of tri) dn > 0 ? B.idx.push(b0 + a, b0 + b, b0 + c) : B.idx.push(b0 + a, b0 + c, b0 + b);
  }
  // cope stones: slabs set on edge across the top, packed tight (three to each 0.5 m point), leaning a little
  for (let k = 0; k + 1 < P.length; k++) {
    const p = P[k], q = P[k + 1], yaw = Math.atan2(p.nx, p.nz);
    for (let j = 0; j < 3; j++) {
      const f = (j + 0.5) / 3, h = hash(k * 3.17 + j * 1.31 + sd * 7 + run[0]), x = p.x + (q.x - p.x) * f, z = p.z + (q.z - p.z) * f, top = p.top + (q.top - p.top) * f;
      cope.push([x + p.nx * DYKE.base / 2, top + 0.0, z + p.nz * DYKE.base / 2, yaw, 0.2 + h * 0.08, 0.15 + hash(h * 91) * 0.05, DYKE.base * (0.72 + hash(h * 37) * 0.2), (hash(h * 53) - 0.5) * 0.16]);   // [hlpolish] packed tight (they overlap: no gaps), heights within 5 cm (taller odd ones read as battlements), a little lean
    }
  }
  return acc;
}
let _copeG = null;
function copeStones(level, mat, list) {
  const g = _copeG || (_copeG = new THREE.BoxGeometry(1, 1, 1, 1, 1, 1));
  if (!g.userData.done) { g.userData.done = 1;
  { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * (1 - 0.18 * (y > 0 ? 1 : 0)), y, z * (1 - 0.1 * (y > 0 ? 1 : 0))); } g.computeVertexNormals(); } }
  const im = new THREE.InstancedMesh(g, mat, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
  list.forEach((c, i) => { E.set(0, c[3], c[7], 'YXZ'); Q.setFromEuler(E); M.compose(V.set(c[0], c[1], c[2]), Q, S.set(c[4], c[5], c[6])); im.setMatrixAt(i, M); });
  im.castShadow = false; im.receiveShadow = true; im.name = 'highland:cope'; im.computeBoundingSphere(); level.root.add(im);   // [perf] no shadow pass: 15 cm stones on a wall that casts its own
}

// ---------------------------------------------------------------------------------------------------------------- bridges
function buildBridges(level, moss, stone) {
  const tr = level.track, road = level.road, T = level.terrain, ds = tr.ds, out = [];
  const humps = (tr.tags || []).filter((g) => g.tag === 'hump');
  for (const g of humps) {
    const sA = g.s0 - HB.wing, sB = g.s1 + HB.wing, i0 = Math.floor(sA / ds), i1 = Math.ceil(sB / ds), railOff = level.def.road.railOffset ?? 1.1;
    const inner = (i) => { const s = i * ds, rw = road.rw[i]; if (s >= g.s0 && s <= g.s1) return rw + 0.25; const d = s < g.s0 ? g.s0 - s : s - g.s1; return rw + 0.25 + (railOff - 0.25) * sm(0, HB.wing, d); };
    road.wallLine(i0, i1, (i) => inner(i) - 0.04);                 // the collision line is the parapet's face ([hitbox] at its cope's 4 cm lip: the car's shoulder at 0.8-0.95 m meets the cope first; it showed 4-10 cm into the stone)
    road.deckEdge(sA, sB, road.rw[Math.round((g.s0 + g.s1) / 2 / ds)] + railOff + 0.1);   // the deck out to the parapet: no fall-away under the outer wheels
    const B = buf(), Bm = buf(), U = 3;
    for (const sd of [0, 1]) {
      const side = sd ? 1 : -1, P = [];
      for (let i = i0; i <= i1; i++) {
        const t = inner(i), q = road.pt(i, side * t, 0, {}), h = tr.head[i], nx = -Math.cos(h) * side, nz = Math.sin(h) * side;
        const deck = q.y, s = i * ds, gnd = T.height(q.x + nx * PARAPET.w * 0.5, q.z + nz * PARAPET.w * 0.5);
        P.push({ x: q.x, z: q.z, y: deck, nx, nz, s, g: gnd, top: deck + PARAPET.h + (hash(i * 3.7 + sd) - 0.5) * 0.04 });
      }
      let acc = 0; P.forEach((p, k) => { if (k) acc += Math.hypot(p.x - P[k - 1].x, p.z - P[k - 1].z); p.u = acc / U; });
      const L = (p, d, y) => [p.x + p.nx * d, y, p.z + p.nz * d], W = PARAPET.w;
      // the arch: a segmental arch over the middle of the hump, springing from the burn's banks
      const sc = (g.s0 + g.s1) / 2, half = Math.min(7.5, (g.s1 - g.s0) * 0.3), pc = P.reduce((a, p) => (Math.abs(p.s - sc) < Math.abs(a.s - sc) ? p : a), P[0]);
      const ySpring = Math.min(...P.filter((p) => Math.abs(p.s - sc) < half).map((p) => p.g)) + 0.3, crownY = pc.y - 1.0, rise = Math.max(0.8, crownY - ySpring);
      const archY = (s) => { const u = (s - sc) / half; return Math.abs(u) >= 1 ? -1e9 : ySpring + rise * Math.sqrt(1 - u * u); };
      const foot = (p) => Math.max(p.g - 0.5, archY(p.s));       // the spandrel's lower edge: the ground, or the arch over the burn
      // parapet: inner face (deck to top), cope, outer face down to the ground / arch
      strip(Bm, P.map((p) => L(p, 0, p.y - 0.05)), P.map((p) => L(p, 0, p.top)), P.map((p) => p.u), P.map((p) => (p.y - 0.05) / U), P.map((p) => p.top / U));
      strip(B, P.map((p) => L(p, -0.04, p.top)), P.map((p) => L(p, W + 0.04, p.top + 0.02)), P.map((p) => p.u), P.map(() => 0), P.map(() => (W + 0.08) / U));
      strip(Bm, P.map((p) => L(p, W, p.top)), P.map((p) => L(p, W, foot(p))), P.map((p) => p.u), P.map((p) => p.top / U), P.map((p) => foot(p) / U));
      // the arch ring: a band of voussoirs on the face, a hand's breadth proud
      const AR = P.filter((p) => archY(p.s) > p.g - 0.5);
      if (AR.length > 1) strip(B, AR.map((p) => L(p, W + 0.06, archY(p.s))), AR.map((p) => L(p, W + 0.06, archY(p.s) + 0.55)), AR.map((p) => p.u * 2), AR.map(() => 0), AR.map(() => 0.3));
      // the parapet ends: a squared end block
      for (const k of [0, P.length - 1]) { const p = P[k], b0 = B.pos.length / 3, ring = [L(p, 0, p.g - 0.3), L(p, 0, p.top), L(p, W, p.top), L(p, W, p.g - 0.3)]; for (const v of ring) { B.pos.push(...v); B.uv.push(((v[0] - p.x) * p.nx + (v[2] - p.z) * p.nz) / U, v[1] / U); } (k ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).forEach((x) => B.idx.push(b0 + x)); }
      out.push({ name: g.seg.name, side, span: +(half * 2).toFixed(1), rise: +rise.toFixed(1) });
      if (sd === 1) {
        // the vault under the deck: across from the left parapet's outer face to the right one, at the arch's height
        const Lp = P, Rp = level._hlLeft; if (Rp) {
          const n = Math.min(Lp.length, Rp.length), a = [], b = [], u = [], va = [], vb = [];
          for (let k = 0; k < n; k++) { const ay = archY(Lp[k].s); if (ay < -1e8 || ay < Lp[k].g - 0.5) continue; a.push(L(Rp[k], W, ay)); b.push(L(Lp[k], W, ay)); u.push(Lp[k].u); va.push(0); vb.push((road.rw[i0] * 2 + 2) / U); }
          if (a.length > 1) strip(Bm, a, b, u, va, vb);
        }
        burn(level, pc, sc, half, ySpring);
      } else level._hlLeft = P;
    }
    addMesh(level, geo(B.pos, B.uv, B.idx), stone, 'highland:bridge-' + g.seg.name);
    const mm = addMesh(level, geo(Bm.pos, Bm.uv, Bm.idx), moss, 'highland:bridge-' + g.seg.name + '-walls'); mm.material.side = THREE.DoubleSide;
    level._hlLeft = null;
  }
  return out;
}
// the burn: a ribbon of dark peaty water draped along the gully floor, across under the arch
let waterMat = null;
function burnMat() {
  if (waterMat) return waterMat;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), im = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const a = Math.sin(x * 0.29 + Math.sin(y * 0.11) * 2) * 0.5 + Math.sin(y * 0.37 + x * 0.05) * 0.5, o = (y * 128 + x) * 4; im.data[o] = 128 + a * 40; im.data[o + 1] = 128 + Math.cos(x * 0.21 + y * 0.17) * 40; im.data[o + 2] = 255; im.data[o + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  waterMat = new THREE.MeshStandardMaterial({ color: 0x1a130c, roughness: 0.06, metalness: 0.0, normalMap: t, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.2 });
  waterMat.name = 'highland:burn'; return waterMat;
}
function burn(level, pc, sc, half, ySpring) {
  const tr = level.track, T = level.terrain, h = tr.heading(sc), fx = Math.sin(h), fz = Math.cos(h), rx = -Math.cos(h), rz = Math.sin(h), cx = tr.x(sc), cz = tr.z(sc);
  const pos = [], uv = [], idx = []; let n = 0, prev = 1e9;
  for (let t = -70; t <= 70; t += 2) {
    const x = cx + rx * t, z = cz + rz * t; let y = 1e9; for (const d of [-half * 0.5, 0, half * 0.5]) y = Math.min(y, T.height(x + fx * d, z + fz * d));
    y = Math.min(y + 0.1, prev + 0.15); if (Math.abs(t) < half + 4) y = Math.min(y, ySpring - 0.15); prev = y;
    const w = 1.1 + 0.4 * hash(t * 0.3);
    pos.push(x - fx * w, y, z - fz * w, x + fx * w, y, z + fz * w); uv.push(t / 6, 0, t / 6, 0.4);
    if (n++) { const q = (n - 2) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  }
  const m = burnMat(), o = addMesh(level, geo(pos, uv, idx), m, 'highland:burn', false);
  if (!level._hlBurnT) { level._hlBurnT = 1; level.updaters.push((dt) => { m.normalMap.offset.x -= (dt || 0.016) * 0.12; }); }
  return o;
}

// ---------------------------------------------------------------------------------------------------------------- castle
// A ruined tower house (an L-plan keep, 11 x 8 m and 15 m tall, one corner fallen) on a rocky islet off the outside of Castle
// Point, a broken curtain wall round the islet's top. Boxes with jagged tops, the mossy rubble stone mapped in world metres.
function boxWall(B, x, z, yaw, len, thick, y0, h, jag, seed, U = 3) {
  // a wall slab along local x (len) with its top broken: the top edge in ~0.7 m steps, raised and lowered by noise
  const c = Math.cos(yaw), s = Math.sin(yaw), n = Math.max(2, Math.round(len / 0.7));
  const P = (lx, lz, y) => [x + lx * c + lz * s, y, z - lx * s + lz * c];
  const topAt = (k) => y0 + h - jag * (hash(seed + k * 1.7) ** 2) - (k === 0 || k === n ? 0 : 0);
  for (const face of [-1, 1]) {
    const a = [], b = [], u = [], va = [], vb = [];
    for (let k = 0; k <= n; k++) { const lx = -len / 2 + len * k / n, ty = topAt(k); a.push(P(lx, face * thick / 2, y0)); b.push(P(lx, face * thick / 2, ty)); u.push((face > 0 ? lx : -lx) / U); va.push(y0 / U); vb.push(ty / U); }
    face > 0 ? strip(B, a, b, u, va, vb) : strip(B, b, a, u, vb, va);
  }
  { const a = [], b = [], u = [], va = [], vb = []; for (let k = 0; k <= n; k++) { const lx = -len / 2 + len * k / n, ty = topAt(k); a.push(P(lx, -thick / 2, ty)); b.push(P(lx, thick / 2, ty)); u.push(lx / U); va.push(0); vb.push(thick / U); } strip(B, a, b, u, va, vb); }
  for (const e of [-1, 1]) { const lx = e * len / 2, ty = topAt(e < 0 ? 0 : n), b0 = B.pos.length / 3; for (const [lz, y] of [[-thick / 2, y0], [thick / 2, y0], [thick / 2, ty], [-thick / 2, ty]]) { B.pos.push(...P(lx, lz, y)); B.uv.push(lz / U, y / U); } (e > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).forEach((q) => B.idx.push(b0 + q)); }
}
function buildCastle(level, moss, lochY) {
  const tr = level.track, road = level.road, T = level.terrain;
  // Castle Point: the loch corner that turns most to the left
  const cs = (road.corners || []).filter((c) => c.dir === 'L' && (tr.tags || []).some((g) => g.tag === 'loch' && c.sApex > g.s0 && c.sApex < g.s1)).sort((a, b) => b.angle - a.angle)[0];
  if (!cs) return null;
  // the islet: out on the right (the loch side), where the bed is deep enough
  let px = 0, pz = 0, ok = false;
  for (const d of [95, 115, 135, 80, 160]) { const p = road.pose(cs.sApex, d, {}); if (T.height(p.x, p.z) < lochY - 1.5 && tr.project(p.x, p.z, -1, {}).d > 60) { px = p.x; pz = p.z; ok = true; break; } }
  if (!ok) return null;
  const R0 = 26, top = lochY + 5.5, B = buf(), Br = buf();
  // the islet: a lumpy dome of rock from under the water up to a crown, built in rings
  const NA = 48, NR = 10, rk = [];
  for (let j = 0; j <= NR; j++) for (let i = 0; i < NA; i++) {
    const a = i / NA * Math.PI * 2, f = j / NR, r = R0 * (1 - f * 0.92) * (0.85 + 0.3 * hash(i * 3.1 + 7) * (1 - f)), n = (hash(i * 1.3 + j * 7.7) - 0.5) * 1.2 * (1 - f * 0.6);
    const y = lochY - 4 + (top - lochY + 4) * Math.sin(f * Math.PI / 2) ** 0.7 + n;
    rk.push([px + Math.cos(a) * r, y, pz + Math.sin(a) * r]);
  }
  for (let j = 0; j <= NR; j++) for (let i = 0; i < NA; i++) { const v = rk[j * NA + i]; Br.pos.push(...v); Br.uv.push(v[0] / 7, v[2] / 7 + v[1] / 7); }
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * NA + i, b = j * NA + (i + 1) % NA, c = a + NA, d = b + NA; Br.idx.push(a, c, b, b, c, d); }
  const yc = top + 0.6;
  // the keep: an L of two towers, walls 1.4 m thick; the south-east corner fallen
  const yaw = 0.35;
  const K = [[0, 0, 11, 8, 15.5], [6.8, -5.5, 5, 5, 18]];
  K.forEach(([ox, oz, w, d, h], q) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), cx = px + ox * c + oz * s, cz = pz - ox * s + oz * c;
    const walls = [[0, -d / 2, w, 0], [0, d / 2, w, 0], [-w / 2, 0, d, Math.PI / 2], [w / 2, 0, d, Math.PI / 2]];
    walls.forEach(([lx, lz, L, ry], k) => {
      const fallen = q === 0 && k === 1;                                                     // one wall half down
      boxWall(B, cx + lx * c + lz * s, cz - lx * s + lz * c, yaw + ry, L, 1.4, yc - 1.5, fallen ? h * 0.45 : h, fallen ? 4.5 : 2.2 + q, 31 + q * 13 + k * 5);
    });
  });
  // the curtain wall round the islet's top, broken into stretches
  for (let k = 0; k < 14; k++) {
    if (hash(k * 2.9) < 0.3) continue;
    const a0 = k / 14 * Math.PI * 2, a1 = (k + 0.9) / 14 * Math.PI * 2, r = 17, x0 = px + Math.cos(a0) * r, z0 = pz + Math.sin(a0) * r, x1 = px + Math.cos(a1) * r, z1 = pz + Math.sin(a1) * r;
    const y0 = Math.min(T.height(x0, z0), lochY + 3);
    boxWall(B, (x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0), Math.hypot(x1 - x0, z1 - z0), 1.1, Math.min(yc - 2, y0 + 2.6) - 1.2, 4.2 + hash(k) * 2.5, 2.4, 70 + k);
  }
  // window slits and the corbelled wall-walk band round the intact tops: dark boxes set into / proud of the faces
  const dark = [], band = [];
  K.forEach(([ox, oz, w, d, h], q) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), cx = px + ox * c + oz * s, cz = pz - ox * s + oz * c;
    for (const [lx, lz, L, ry] of [[0, -d / 2, w, 0], [0, d / 2, w, 0], [-w / 2, 0, d, Math.PI / 2], [w / 2, 0, d, Math.PI / 2]]) {
      const nx = Math.sign(lx) * Math.abs(Math.cos(ry)) + 0, nz = Math.sign(lz);
      for (let fl = 0; fl < 3; fl++) for (let k = 0; k < 2; k++) {
        if (hash(q * 31 + fl * 7 + k * 3 + lx + lz) < 0.35) continue;
        const along = (k - 0.5) * L * 0.45, ty = yc + 2.5 + fl * 4.2, wx = cx + (lx + (ry ? 0 : along)) * c + (lz + (ry ? along : 0)) * s, wz = cz - (lx + (ry ? 0 : along)) * s + (lz + (ry ? along : 0)) * c;
        dark.push([wx, ty, wz, ry ? 1.5 : 0.35, fl === 2 ? 1.3 : 0.95, ry ? 0.35 : 1.5, yaw + 0]);
      }
      if (!(q === 0 && lz > 0)) { const bx = cx + lx * c + lz * s, bz = cz - lx * s + lz * c; band.push([bx, yc - 1.5 + h - 2.6, bz, ry ? 1.9 : L + 0.5, 0.5, ry ? L + 0.5 : 1.9, yaw]); }
    }
  });
  const dm = new THREE.MeshStandardMaterial({ color: 0x0b0b0a, roughness: 1 });
  for (const [list, mat] of [[dark, dm], [band, moss]]) {
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, list.length), M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), V4 = new THREE.Vector3(), S4 = new THREE.Vector3();
    list.forEach((b, i) => { Q4.setFromAxisAngle(UP, b[6]); M4.compose(V4.set(b[0], b[1], b[2]), Q4, S4.set(b[3], b[4], b[5])); im.setMatrixAt(i, M4); });
    im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); im.name = 'highland:castle-detail'; level.root.add(im);
  }
  const rock = level.terrain && level._hlRockMat;
  addMesh(level, geo(B.pos, B.uv, B.idx), moss, 'highland:castle');
  const rm = new THREE.MeshStandardMaterial({ color: 0x6c6a64, roughness: 0.92, metalness: 0 });
  rm.map = moss.map; rm.normalMap = moss.normalMap; rm.name = 'highland:islet';
  addMesh(level, geo(Br.pos, Br.uv, Br.idx), rm, 'highland:islet');
  return { s: Math.round(cs.sApex - road.sStart), x: Math.round(px), z: Math.round(pz), rock: !!rock };
}

// ---------------------------------------------------------------------------------------------------------------- bothy
function buildBothy(level, moss) {
  const tr = level.track, road = level.road, T = level.terrain, g = (tr.tags || []).filter((q) => q.tag === 'hump')[1]; if (!g) return null;
  const up = (level.def.biome.side || {}).up || [0, -1];
  // beside the burn, 22 m off the road on the uphill side
  const s = g.s1 + 26, h = tr.heading(s), rx = -Math.cos(h), rz = Math.sin(h), side = rx * up[0] + rz * up[1] > 0 ? 1 : -1, p = road.pose(s, side * (road.rw[Math.round(s / tr.ds)] + 20), {});
  const y0 = T.height(p.x, p.z), B = buf(), yaw = h + 0.2;
  const c = Math.cos(yaw), sn = Math.sin(yaw), W = 8, D = 5.2, H = 2.3;
  const at = (lx, lz) => [p.x + lx * c + lz * sn, p.z - lx * sn + lz * c];
  [[0, -D / 2, W, 0], [0, D / 2, W, 0]].forEach(([lx, lz, L, r], k) => { const [x, z] = at(lx, lz); boxWall(B, x, z, yaw + r, L, 0.7, y0 - 0.6, H + 0.6, 0.25, 200 + k); });
  [[-W / 2, 0], [W / 2, 0]].forEach(([lx, lz], k) => { const [x, z] = at(lx, lz); boxWall(B, x, z, yaw + Math.PI / 2, D + 0.7, 0.7, y0 - 0.6, H + 2.9, 1.2, 210 + k); });   // gables, their peaks crumbled
  addMesh(level, geo(B.pos, B.uv, B.idx), moss, 'highland:bothy');
  // a collider if the car can reach it (it stands on the open moor)
  const [cx, cz] = at(0, 0); level.solids.push({ x: cx, z: cz, hx: W / 2 + 0.35, hz: D / 2 + 0.35, yaw });
  return { s: Math.round(s - road.sStart), side };
}

// ---------------------------------------------------------------------------------------------------------------- cairn
async function buildCairn(level, A) {
  const tr = level.track, road = level.road, T = level.terrain, sm0 = (tr.tags || []).find((g) => g.tag === 'summit'); if (!sm0) return null;
  const up = (level.def.biome.side || {}).up || [0, -1], s = sm0.s0 + 40, h = tr.heading(s), side = (-Math.cos(h) * up[0] + Math.sin(h) * up[1]) > 0 ? 1 : -1;
  const p = road.pose(s, side * (road.rw[Math.round(s / tr.ds)] + 9), {}), y = T.height(p.x, p.z), list = [];
  for (let k = 0; k < 70; k++) { const f = k / 70, r = 2.4 * (1 - f) + 0.25, a = k * 2.399, sc = 0.22 + 0.2 * hash(k * 1.9) * (1 - f * 0.6); list.push([p.x + Math.cos(a) * r * (0.4 + 0.6 * hash(k)), y + f * 2.6 - 0.1, p.z + Math.sin(a) * r * (0.4 + 0.6 * hash(k)), hash(k * 5) * 6.28, sc]); }
  await instProp(level, A, 'boulder_a', list, { cast: true });
  level.solids.push({ x: p.x, z: p.z, r: 2.4 });
  return { s: Math.round(s - road.sStart) };
}

// ---------------------------------------------------------------------------------------------------------------- sheep
// Scottish Blackface: a cream fleece, a black face and legs, horns. One merged low-poly body, instanced; grazing in loose
// flocks on the gentler moor and the glen, kept beyond the walls / 22 m off the road (the off-road respawn comes first)
// [artd] a better sheep: a denser fleece body with lumpy wool locks, a fuller rump and a short tail, a neck into a long black
// face with a pale muzzle, ears out sideways, curled horns, jointed legs (darker hocks); `graze` drops the head to the
// grass, `mark` puts the farmer's raddle (a paint splash on the back: blue or red) on the fleece
function sheepGeo(graze = 0, mark = null) {
  const parts = [];
  const body = new THREE.SphereGeometry(0.5, 16, 11); body.scale(0.62, 0.54, 1.02); body.translate(0, 0.76, 0);
  { const p = body.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) - 0.76, z = p.getZ(i);
    const lock = 0.06 * Math.sin(x * 41 + z * 29) * Math.sin(y * 37 + x * 11) + 0.045 * Math.sin(z * 61 + y * 53) + 0.03 * Math.sin(x * 83 - z * 71 + y * 19);
    const rump = z < 0 ? 1 + 0.06 * (-z) : 1 - 0.04 * z, n = (1 + lock) * rump; p.setXYZ(i, x * n, 0.76 + y * n * (y < 0 ? 0.88 : 1) - (y > 0.15 && Math.abs(z) < 0.25 ? 0.015 : 0), z * n); } body.computeVertexNormals(); }
  parts.push([body, (x, y, z) => { const v = 0.4 + 0.06 * Math.sin(x * 53 + z * 37) * Math.sin(y * 61) - (y < 0.62 ? 0.1 : 0) - (y < 0.5 ? 0.05 : 0);   // (linear: a weathered cream, not white)
    if (mark && y > 0.94 && Math.hypot(x * 1.2, z + 0.12) < 0.2 + 0.04 * Math.sin(x * 40 + z * 30)) return mark;
    return [v * 1.0, v * 0.93, v * 0.78]; }]);
  const tail = new THREE.SphereGeometry(0.07, 6, 5); tail.scale(0.8, 1.4, 0.8); tail.translate(0, 0.72, -0.52); parts.push([tail, () => [0.33, 0.3, 0.25]]);
  // the neck and head: up (looking about) or down to the grass
  const hy = graze ? 0.42 : 0.9, hz = graze ? 0.74 : 0.72, tilt = graze ? 1.25 : 0.55;
  const neck = new THREE.CylinderGeometry(0.075, 0.12, 0.3, 10, 1, false); neck.rotateX(graze ? -0.85 : 1.15); neck.translate(0, graze ? 0.64 : 0.84, graze ? 0.55 : 0.55);   // a woolly neck from the chest to the head (closed, tilted the right way: down to the grass or out and up)
  parts.push([neck, (x, y) => (y > 0.75 ? [0.34, 0.31, 0.26] : [0.28, 0.26, 0.21])]);
  const head = new THREE.SphereGeometry(0.12, 10, 8); head.scale(0.85, 1.0, 1.9); head.rotateX(tilt); head.translate(0, hy, hz); parts.push([head, () => [0.05, 0.045, 0.04]]);
  const muz = new THREE.SphereGeometry(0.055, 7, 5); muz.scale(1, 0.8, 1); muz.translate(0, hy + (graze ? -0.15 : -0.1), hz + (graze ? 0.06 : 0.15)); parts.push([muz, () => [0.07, 0.065, 0.06]]);
  for (const sx of [-1, 1]) {
    const ear = new THREE.SphereGeometry(0.05, 5, 3); ear.scale(1.9, 0.45, 0.8); ear.translate(sx * 0.15, hy + 0.06, hz - 0.08); parts.push([ear, () => [0.07, 0.06, 0.055]]);
    const horn = new THREE.TorusGeometry(0.065, 0.024, 5, 10, Math.PI * 1.6); horn.rotateY(Math.PI / 2); horn.rotateZ(sx * 0.3); horn.translate(sx * 0.11, hy + 0.08, hz - 0.1); parts.push([horn, () => [0.36, 0.31, 0.23]]);
    const eye = new THREE.SphereGeometry(0.016, 4, 3); eye.translate(sx * 0.075, hy + 0.03, hz + 0.02); parts.push([eye, () => [0.4, 0.33, 0.2]]);
  }
  for (const [lx, lz, fr] of [[-0.15, 0.3, 1], [0.15, 0.27, 1], [-0.15, -0.3, 0], [0.15, -0.33, 0]]) {
    const up = new THREE.CylinderGeometry(0.05, 0.035, 0.26, 6, 1, true); up.translate(lx, 0.4, lz); parts.push([up, () => [0.11, 0.1, 0.09]]);   // dark legs to the knee
    const lo = new THREE.CylinderGeometry(0.026, 0.021, 0.3, 5, 1, true); lo.translate(lx, 0.15, lz + (fr ? 0 : -0.02)); parts.push([lo, () => [0.05, 0.045, 0.04]]);
    const hoof = new THREE.CylinderGeometry(0.024, 0.03, 0.04, 5); hoof.translate(lx, 0.02, lz); parts.push([hoof, () => [0.03, 0.03, 0.03]]);
  }
  const pos = [], nrm = [], col = [], idx = []; let base = 0;
  for (const [g, cf] of parts) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nrm.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(...cf(p.getX(i), p.getY(i), p.getZ(i))); } for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i)); base += p.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}
function buildSheep(level, lochY) {
  const tr = level.track, T = level.terrain, road = level.road, list = [], n3 = new THREE.Vector3();
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let f = 0; f < 34; f++) {
    const s = road.sStart + rnd() * (road.sFinish - road.sStart), side = rnd() < 0.5 ? -1 : 1, t = side * (tr.val('rw', s) + 44 + rnd() * 130), c = road.pose(s, t, {});
    const N = 2 + Math.floor(rnd() * 6);
    for (let k = 0; k < N; k++) {
      const x = c.x + (rnd() - 0.5) * 22, z = c.z + (rnd() - 0.5) * 22, y = T.height(x, z);
      if (y < lochY + 1.2 || tr.project(x, z, -1, {}).d < tr.val('rw', s) + 40) continue;
      T.normal(x, z, n3, 2); if (n3.y < 0.86) continue;
      list.push([x, y, z, rnd() * 6.283, 0.9 + rnd() * 0.25, n3.x, n3.z]);
    }
  }
  if (!list.length) return 0;
  level._hlSheep = list.slice(0, 8);   // (dev shots)
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }); m.name = 'highland:sheep';
  // [artd] four kinds: grazing / looking up, plain / with a blue or red raddle mark (most graze)
  const kinds = [[1, null], [0, null], [1, [0.05, 0.11, 0.36]], [0, [0.42, 0.05, 0.04]]], groups = kinds.map(() => []);
  list.forEach((c, i) => groups[hash(i * 1.37 + 0.5) < 0.55 ? 0 : hash(i * 2.9) < 0.45 ? 1 : hash(i * 5.3) < 0.6 ? 2 : 3].push(c));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3();
  kinds.forEach(([gr, mk], k) => { const L = groups[k]; if (!L.length) return;
    const im = new THREE.InstancedMesh(sheepGeo(gr, mk), m, L.length);
    L.forEach((c, i) => { Q.setFromAxisAngle(UP, c[3]); Q2.setFromUnitVectors(UP, V.set(c[5] * 0.6, 1, c[6] * 0.6).normalize()); Q2.multiply(Q); M.compose(V.set(c[0], c[1] - 0.04, c[2]), Q2, S.setScalar(c[4])); im.setMatrixAt(i, M); });
    im.castShadow = true; im.receiveShadow = true; im.name = 'highland:sheep'; im.computeBoundingSphere(); level.root.add(im); });
  return list.length;
}

// ---------------------------------------------------------------------------------------------------------------- bracken
async function buildBracken(level, A, lochY) {
  const tr = level.track, T = level.terrain, road = level.road, list = [], n3 = new THREE.Vector3();
  let seed = 29; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let s = road.sStart - 40; s < road.sFinish + 60; s += 3) for (const side of [-1, 1]) {
    if (rnd() > 0.55) continue;
    const t = side * (tr.val('rw', s) + 3.5 + rnd() * rnd() * 40), p = road.pose(s, t, {}), y = T.height(p.x, p.z);
    if (y > lochY + 120 || y < lochY + 0.8) continue;                                     // the glen and the lower slopes
    const cl = Math.sin(p.x * 0.031 + 1.3) * Math.sin(p.z * 0.027 + 0.4); if (cl < 0.05) continue;   // in drifts
    if (tr.project(p.x, p.z, -1, {}).d < tr.val('rw', s) + 3) continue;
    if (hlAvoid(level, p.x, p.z, 0.3)) continue;   // [hlpolish3]
    T.normal(p.x, p.z, n3, 2); if (n3.y < 0.75) continue;
    list.push([p.x, y - 0.05, p.z, rnd() * 6.283, 0.9 + rnd() * 0.7, rnd() < 0.5 ? 0x9a5a2c : 0xa8682e]);
  }
  if (!list.length) return 0;
  return await instProp(level, A, 'fern', list, { chunk: 120, far: 150, cast: false, tintAll: 0xb06a34 });
}

// ---------------------------------------------------------------------------------------------------------------- groves
// Scots pines in a few loose groves in the glen and along the loch (the moor itself is bare): real meshes near, the lod far.
// Trees the car could reach (within 20 m of the road edge) are colliders.
async function buildGroves(level, A, lochY) {
  const tr = level.track, T = level.terrain, road = level.road, kinds = { pine_a: [], pine_b: [], pine_c: [] }, n3 = new THREE.Vector3();
  let seed = 41, N = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [f, side, out, n, spread] of GROVES) {
    const s = road.sStart + f * (road.sFinish - road.sStart), c = road.pose(s, side * (tr.val('rw', s) + out), {});
    for (let k = 0; k < n * 2 && N < 400; k++) {
      const r = spread * Math.sqrt(rnd()) * (0.5 + 0.5 * rnd()), a = rnd() * 6.283, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, y = T.height(x, z);
      if (y < lochY + 1.0) continue;
      const q = tr.project(x, z, -1, {}), rw = tr.val('rw', q.s); if (q.d < rw + 6.5) continue;
      if (hlAvoid(level, x, z, 1.5)) continue;   // [hlpolish3] crowns clear of the walls
      T.normal(x, z, n3, 3); if (n3.y < 0.8) continue;
      const name = ['pine_a', 'pine_b', 'pine_c'][Math.floor(rnd() * 3)], sc = 0.75 + rnd() * 0.6;
      kinds[name].push([x, y - 0.9 * sc, z, rnd() * 6.283, sc]); N++;
      if (q.d < rw + 20) level.solids.push({ x, z, r: 0.32 * sc });
      if (kinds[name].length + 1 > n) break;
    }
  }
  for (const [name, list] of Object.entries(kinds)) if (list.length) await instProp(level, A, name, list, { chunk: 200, far: 1400, lod: name + '_lod', lodDist: 220, cast: true });
  return N;
}
// lichen-grey boulders strewn over the moor, half sunk, each with a chip or two; within reach of the car (an open verge, 22 m)
// each is a collider the size of its sunk body
async function buildBoulders(level, A, lochY) {
  const tr = level.track, T = level.terrain, road = level.road, names = ['boulder_a', 'boulder_b', 'boulder_c'], lists = { boulder_a: [], boulder_b: [], boulder_c: [] }, n3 = new THREE.Vector3();
  let seed = 53, N = 0, S = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, railOff = level.def.road.railOffset ?? 1.1;
  const size = (n) => { const i = A.propInfo && A.propInfo(n); return i && i.size ? Math.max(i.size[0], i.size[2]) : 1.6; };
  for (let s = road.sStart - 30; s < road.sFinish + 60; s += 5) {
    if (rnd() > 0.5) continue;
    const side = rnd() < 0.5 ? -1 : 1, rw = tr.val('rw', s), t = side * (rw + railOff + 2.4 + rnd() * rnd() * 46), p = road.pose(s, t, {}), y = T.height(p.x, p.z);
    if (y < lochY + 0.6) continue;
    const q = tr.project(p.x, p.z, -1, {}), rq = tr.val('rw', q.s); if (q.d < rq + railOff + 1.6) continue;
    T.normal(p.x, p.z, n3, 2); if (n3.y < 0.7) continue;
    const name = names[Math.floor(rnd() * 3)], sc = 0.45 + rnd() * rnd() * 1.9, r = size(name) * 0.5 * sc;
    if (q.d - r < rq + railOff + 0.6) continue;                                               // never over the barrier line
    const yaw = rnd() * 6.283; lists[name].push([p.x, y - 0.36 * sc, p.z, yaw, sc]); N++;
    if (q.d < rq + 24) {   // [hitbox] the boulder's own body at bumper height (0.3-0.8 m over the ground), turned as it lies: a circle
      // of 0.8 x its half-length stood 0.85 m short of a long boulder's end and 0.7 m proud of its flanks
      const parts = await A.loadPropMeshes(name).catch(() => []), b = bodyBox(parts, p.x, p.z, yaw, sc, (0.3 + 0.36 * sc) / sc, (0.8 + 0.36 * sc) / sc);
      const o = b || { x: p.x, z: p.z, r: r * 0.8 }; o.fit = true; level.solids.push(o); S++; }   // [fit] hitbox.js measures it as drawn
    for (let k = 0, m = Math.floor(rnd() * 2.5); k < m; k++) { const a = rnd() * 6.283, d = r * (1.4 + rnd()), c = sc * (0.12 + rnd() * 0.18), x2 = p.x + Math.cos(a) * d, z2 = p.z + Math.sin(a) * d; const q2 = tr.project(x2, z2, -1, {}); if (q2.d < tr.val('rw', q2.s) + railOff + 1) continue; lists[names[Math.floor(rnd() * 3)]].push([x2, T.height(x2, z2) - 0.3 * c, z2, rnd() * 6.283, c]); }
  }
  for (const [name, list] of Object.entries(lists)) if (list.length) await instProp(level, A, name, list, { chunk: 160, far: 700, cast: true });
  return { n: N, solids: S };
}
async function castleRocks(level, A, c, lochY) {
  const list = []; let seed = 77; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 16; k++) { const a = rnd() * 6.283, r = 18 + rnd() * 9; list.push([c.x + Math.cos(a) * r, lochY - 0.6 - rnd() * 0.8, c.z + Math.sin(a) * r, rnd() * 6.283, 1.2 + rnd() * 2.2]); }
  return await instProp(level, A, 'boulder_a', list, { chunk: 200, far: 2500, cast: true, tintAll: 0x8a8f86 });
}

// ---------------------------------------------------------------------------------------------------------------- signs
// UK warning signs (red-bordered triangles, black symbols, on grey posts), each standing behind the wall or rail line so the
// barrier is what the car meets: HUMP BRIDGE before each humpback, DOUBLE BEND before the ladder, a road-narrows-free SLOW
// (the road marking) is not drawn. The faces are drawn on one canvas: hump bridge | double bend (first to the right / left).
function signFaces() {
  const W = 256, c = document.createElement('canvas'); c.width = W * 3; c.height = W; const g = c.getContext('2d');
  for (let k = 0; k < 3; k++) {
    const x0 = k * W, tri = (m) => { g.beginPath(); g.moveTo(x0 + W / 2, m + 8); g.lineTo(x0 + W - m - 4, W - m - 22); g.lineTo(x0 + m + 4, W - m - 22); g.closePath(); };
    g.fillStyle = '#efefe8'; tri(0); g.fill(); g.fillStyle = '#c0161d'; tri(4); g.fill(); g.fillStyle = '#f4f4ee'; tri(34); g.fill();
    g.strokeStyle = '#151515'; g.fillStyle = '#151515'; g.lineWidth = 14; g.lineCap = 'round';
    if (k === 0) { g.beginPath(); g.moveTo(x0 + 70, 190); g.quadraticCurveTo(x0 + 128, 108, x0 + 186, 190); g.lineTo(x0 + 70, 190); g.fill(); }   // the hump
    else { const d = k === 1 ? 1 : -1; g.beginPath(); g.moveTo(x0 + 128 - 6 * d, 200); g.bezierCurveTo(x0 + 128 - 6 * d, 160, x0 + 128 + 34 * d, 160, x0 + 128 + 30 * d, 128); g.bezierCurveTo(x0 + 128 + 26 * d, 98, x0 + 128 - 30 * d, 104, x0 + 128 - 26 * d, 74); g.stroke();
      g.beginPath(); g.moveTo(x0 + 128 - 26 * d - 16, 82); g.lineTo(x0 + 128 - 26 * d, 58); g.lineTo(x0 + 128 - 26 * d + 16, 82); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function ukSigns(level) {
  const tr = level.track, road = level.road, T = level.terrain, railOff = level.def.road.railOffset ?? 1.1, list = [];
  const put = (s, side, face) => { const rw = tr.val('rw', s), p = road.pose(s, side * (rw + railOff + DYKE.base + 0.7), {}); list.push({ x: p.x, z: p.z, y: T.height(p.x, p.z), h: p.h, face }); };
  for (const g of (tr.tags || []).filter((q) => q.tag === 'hump')) put(g.s0 - 70, -1, 0);
  const lad = (tr.tags || []).filter((q) => q.tag === 'ladder'); if (lad.length) put(lad[0].s0 - 32, -1, 1);
  if (!list.length) return 0;
  const tex = signFaces(), faceM = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0, alphaTest: 0.5, transparent: false }), postM = new THREE.MeshStandardMaterial({ color: 0x7c7f82, roughness: 0.5, metalness: 0.6 });
  const backM = new THREE.MeshStandardMaterial({ color: 0x6a6c6e, roughness: 0.6, metalness: 0.5 });
  for (const q of list) {
    const grp = new THREE.Group(); grp.position.set(q.x, q.y, q.z); grp.rotation.y = q.h + Math.PI;   // the face toward the oncoming car
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 2.35, 8), postM); post.position.y = 1.15; grp.add(post);
    const fg = new THREE.PlaneGeometry(0.9, 0.9); const uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (q.face + uv.getX(i)) / 3); 
    const face = new THREE.Mesh(fg, faceM); face.position.set(0, 1.95, 0.045); grp.add(face);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), backM); back.rotation.y = Math.PI; back.position.set(0, 1.95, 0.035); grp.add(back);
    grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); grp.name = 'highland:sign'; level.root.add(grp);
  }
  return list.length;
}

// ---------------------------------------------------------------------------------------------------------------- [highland2] details
// lochans: every closed hollow of the baked ground deeper than 2.5 m (one read as a crater from the hill: where the road bench
// and the slope surface meet, the ground can close round a bowl) holds water up to 0.7 m under its spill level, the shore
// where the flat sheet meets the ground. Never where that level would reach a road: a hollow whose water would come within
// 1.5 m of the road's height inside 14 m of its edge stays dry. 6 m grid over the map, priority flood (as fillHollows).
function lochans(level, lochY) {
  const T = level.terrain, tr = level.track, C = 6, ox = T.ox, oz = T.oz, w = Math.floor(T.sx / C), h = Math.floor(T.sz / C), N = w * h;
  const H = new Float32Array(N); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) H[j * w + i] = T.height(ox + i * C, oz + j * C);
  const F = new Float32Array(H), done = new Uint8Array(N), hp = [];
  const push = (c) => { hp.push(c); let i = hp.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (F[hp[p]] <= F[hp[i]]) break; [hp[p], hp[i]] = [hp[i], hp[p]]; i = p; } };
  const pop = () => { const top = hp[0], last = hp.pop(); if (hp.length) { hp[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < hp.length && F[hp[l]] < F[hp[m]]) m = l; if (r < hp.length && F[hp[r]] < F[hp[m]]) m = r; if (m === i) break; [hp[m], hp[i]] = [hp[i], hp[m]]; i = m; } } return top; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (i === 0 || j === 0 || i === w - 1 || j === h - 1 || H[j * w + i] < lochY + 0.3) { const c = j * w + i; done[c] = 1; push(c); }   // the loch drains to the sea
  while (hp.length) { const c = pop(), i = c % w, j = (c / w) | 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= w || b >= h) continue; const n = b * w + a; if (done[n]) continue; done[n] = 1; if (F[n] < F[c]) F[n] = F[c]; push(n); } }
  // group the flooded cells by their fill level (one depression = one level), keep the deep ones that stay clear of the road
  const lake = new Map(), q = {};
  for (let c = 0; c < N; c++) { const d = F[c] - H[c]; if (d < 0.05) continue; const k = F[c].toFixed(2); if (!lake.has(k)) lake.set(k, { y: F[c], cells: [], deep: 0, bad: false }); const L = lake.get(k); L.cells.push(c); L.deep = Math.max(L.deep, d); }
  const pos = [], uv = [], idx = []; let n = 0;
  for (const L of lake.values()) {
    if (L.deep < 2.5 || L.cells.length < 12) continue;
    const y = L.y - 0.7;
    for (const c of L.cells) { const x = ox + (c % w) * C, z = oz + ((c / w) | 0) * C; tr.project(x, z, -1, q); if (q.d < tr.val('rw', q.s) + 14 && y > tr.y(q.s) - 1.5) { L.bad = true; break; } }
    if (L.bad) continue;
    for (const c of L.cells) {
      if (F[c] - H[c] < 0.4) continue;
      const x = ox + (c % w) * C - C / 2, z = oz + ((c / w) | 0) * C - C / 2, b = pos.length / 3, e = C + 0.1;
      pos.push(x - 3, y, z - 3, x + e + 3, y, z - 3, x - 3, y, z + e + 3, x + e + 3, y, z + e + 3); uv.push(x / 8, z / 8, (x + e) / 8, z / 8, x / 8, (z + e) / 8, (x + e) / 8, (z + e) / 8);
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
    n++;
  }
  if (pos.length) addMesh(level, geo(pos, uv, idx, pos.map((_, i) => (i % 3 === 1 ? 1 : 0))), burnMat(), 'highland:lochans', false);
  return n;
}
// bog pools: peaty water lying in the flat hollows of the moor (25 m+ off the road: past the off-road respawn)
function bogPools(level, lochY) {
  const tr = level.track, T = level.terrain, road = level.road, pos = [], uv = [], idx = [], n3 = new THREE.Vector3();
  let seed = 61, N = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 400 && N < 22; k++) {
    const s = road.sStart + rnd() * (road.sFinish - road.sStart), t = (rnd() < 0.5 ? -1 : 1) * (tr.val('rw', s) + 26 + rnd() * 150), c = road.pose(s, t, {});
    if (tr.project(c.x, c.z, -1, {}).d < tr.val('rw', s) + 24) continue;
    T.normal(c.x, c.z, n3, 6); if (n3.y < 0.985) continue;
    const r = 2.5 + rnd() * 6, NS = 18, ring = []; let lo = 1e9, hi = -1e9;
    for (let i = 0; i < NS; i++) { const a = i / NS * 6.283, rr = r * (0.7 + 0.45 * hash(k * 7 + i * 1.3)) * (1 + 0.35 * Math.sin(a * 2 + k)), x = c.x + Math.cos(a) * rr, z = c.z + Math.sin(a) * rr, y = T.height(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); ring.push([x, z]); }
    const yc = T.height(c.x, c.z); lo = Math.min(lo, yc); if (hi - lo > 0.6 || lo < lochY + 2) continue;
    const y = lo + 0.1, b = pos.length / 3; pos.push(c.x, y, c.z); uv.push(c.x / 6, c.z / 6);
    for (const [x, z] of ring) { pos.push(x, y, z); uv.push(x / 6, z / 6); }
    for (let i = 0; i < NS; i++) idx.push(b, b + 1 + (i + 1) % NS, b + 1 + i);
    N++;
  }
  // [bgv2] a soft edge: the peat water thins to nothing at the rim (a hard black disc read as a hole from any high view)
  if (N) { const g = geo(pos, uv, idx, pos.map((_, i) => (i % 3 === 1 ? 1 : 0))), nv = pos.length / 3, ca = new Float32Array(nv * 4), NS = 18;
    for (let v = 0; v < nv; v++) { const ring = v % (NS + 1) !== 0; ca.set([1, 1, 1, ring ? 0.0 : 0.9], v * 4); }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 4));
    const m = burnMat().clone(); m.vertexColors = true; m.transparent = true; m.depthWrite = false; m.color.set(0x2c2218); m.roughness = 0.12; m.name = 'highland:bogpools';
    const o = addMesh(level, g, m, 'highland:bogpools', false); o.renderOrder = 1; }
  return N;
}
// the fall line down the headwall beside the Ladder (a waterfall was drawn here; see below)
function waterfall(level, lochY) {
  const tr = level.track, T = level.terrain, road = level.road, lad = (tr.tags || []).filter((g) => g.tag === 'ladder'); if (!lad.length) return 0;
  const up = (level.def.biome.side || {}).up || [0, -1], sm0 = (lad[0].s0 + lad[1 % lad.length].s1) / 2, c = road.pose(sm0, 0, {});
  let x = c.x + up[0] * 300 + 60, z = c.z + up[1] * 300; const pts = [], G = 10;
  for (let k = 0; k < 220; k++) {
    const y = T.height(x, z); pts.push([x, y, z]);
    if (tr.project(x, z, -1, {}).d < tr.val('rw', sm0) + 30) break;
    // down the fall line of the broad slope (sampled 10 m apart, so the hummocks do not send it wandering along the contour)
    const gx = T.height(x + G, z) - T.height(x - G, z), gz = T.height(x, z + G) - T.height(x, z - G), gl = Math.hypot(gx, gz) || 1;
    x -= gx / gl * 2.5 + up[0] * 0.8; z -= gz / gl * 2.5 + up[1] * 0.8;   // (and a drift toward the glen: -up)
  }
  if (pts.length < 8) return 0;
  level._hlFalls = pts;   // (dev shots)
  // [artd] nothing is drawn: a burn on this smooth, even slope (no rock steps for it to fall over) read as a paved path, then
  // as a dashed road line with loose rocks. Removed until it can be built as a real rocky cascade; the fall line above is
  // kept for dev views only (level._hlFalls).
  return 0;
}
// the Ladder in its hillside: crags and big boulders inside each hairpin and between the legs (all behind the rails), snow
// poles along the rails
async function ladderDress(level, A) {
  const tr = level.track, road = level.road, T = level.terrain, railOff = level.def.road.railOffset ?? 1.1, rocks = [], poles = [];
  const lad = (tr.tags || []).filter((g) => g.tag === 'ladder'); if (!lad.length) return 0;
  let seed = 71; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const c of (road.corners || []).filter((q) => lad.some((g) => q.sApex > g.s0 - 5 && q.sApex < g.s1 + 5))) {
    const inSide = c.dir === 'L' ? -1 : 1;
    for (let k = 0; k < 7; k++) {
      const s = c.sApex + (rnd() - 0.5) * 30, t = inSide * (road.rw[Math.round(s / tr.ds)] + railOff + 2.5 + rnd() * 7), p = road.pose(s, t, {});
      rocks.push([p.x, T.height(p.x, p.z) - 0.6, p.z, rnd() * 6.283, 1.6 + rnd() * 2.2]);
    }
  }
  const L0 = lad[0].s0 - 40, L1 = lad[lad.length - 1].s1 + 40;
  for (let s = L0; s < L1; s += 14) for (const sd of [-1, 1]) {
    const t = sd * (road.rw[Math.round(s / tr.ds)] + railOff + 0.55), p = road.pose(s, t, {}), q = tr.project(p.x, p.z, -1, {});
    if (q.d < tr.val('rw', q.s) + railOff + 0.4) continue;
    if (rnd() < 0.5) { const p2 = road.pose(s + (rnd() - 0.5) * 8, sd * (road.rw[Math.round(s / tr.ds)] + railOff + 3 + rnd() * 5), {}); rocks.push([p2.x, T.height(p2.x, p2.z) - 0.4, p2.z, rnd() * 6.283, 0.5 + rnd() * 1.2]); }
  }
  const keep = rocks.filter((r) => { const q = tr.project(r[0], r[2], -1, {}); return q.d > tr.val('rw', q.s) + railOff + 1.0 + r[4] * 0.6; });   // never over a rail line
  const nR = keep.length ? await instProp(level, A, 'boulder_b', keep, { chunk: 200, far: 900, cast: true, tintAll: 0x9a9c98 }) : 0;
  return { rocks: nR };   // [hlpolish] no row of snow poles down the Ladder (it has guardrails): highland_edge.js places the posts by rule
}
// [hlpolish] a croft by the loch road near its end, and the only telegraph line on the map leading to it (the user saw poles
// "along every single path"). The line comes in along the glen road from the end of the course (the hill side, ~5.5 m off
// the tarmac), the poles 38-52 m apart, varied (height, a slight lean, the odd longer span), and a short pole by the
// gable takes the service drop to the house. Poles and buildings collide.
async function telegraph(level, A) {
  const tr = level.track, road = level.road, T = level.terrain, loch = (tr.tags || []).filter((g) => g.tag === 'loch'); if (!loch.length) return 0;
  const lochY = tr.lochY ?? -1e9, n3 = new THREE.Vector3();
  // the croft: flat ground on the hill side (left) 26-40 m off the road, in the last half of the loch shore
  // (first along the loch shore, then anywhere in the glen below the Ladder: the first flat ground found)
  const sA = loch[0].s0 + (loch[loch.length - 1].s1 - loch[0].s0) * 0.4, sB = Math.min(loch[loch.length - 1].s1, road.sFinish - 60), sG = road.sStart + (road.sFinish - road.sStart) * 0.45;
  let home = null;
  for (const [a, b] of [[sA, sB], [sG, sA]]) for (let s = a; s < b && !home; s += 6) for (const off of [-26, -30, -34, -40, 30, 36]) {
    if (home) break;
    const p = road.pose(s, Math.sign(off) * (tr.val('rw', s) + Math.abs(off)), {}), y = T.height(p.x, p.z); if (!(y > lochY + 3)) continue;
    T.normal(p.x, p.z, n3, 7); if (n3.y < 0.95) continue;
    if (tr.project(p.x, p.z, -1, {}).d < tr.val('rw', s) + Math.abs(off) - 3) continue;
    home = { s, x: p.x, z: p.z, y, h: tr.heading(s) + (off > 0 ? Math.PI : 0), side: Math.sign(off) };
  }
  const out = { croft: null, poles: 0 };
  if (home) out.croft = croft(level, home);
  // the line: from the end of the course back along the road to the croft
  const info = A.propInfo && A.propInfo('utility_pole'), PH = info && info.size ? info.size[1] * 0.93 : 6.4, list = [], tops = [];
  const sEnd = Math.min(road.sFinish + 70, tr.length - 5, home ? home.s + 650 : 1e9), sStop = home ? home.s - 10 : sEnd - 300, pSide = home && home.side > 0 ? 1 : -1;
  for (let s = sEnd; s > sStop; ) {
    const t = pSide * (road.rw[Math.max(0, Math.min(road.rw.length - 1, Math.round(s / tr.ds)))] + 5.2 + hash(s) * 0.8), p = road.pose(s, t, {}), q = tr.project(p.x, p.z, -1, {});
    if (q.d > tr.val('rw', q.s) + 4.2 && T.height(p.x, p.z) > lochY + 0.8) {
      const y = T.height(p.x, p.z), sc = 0.92 + hash(s * 1.7) * 0.16;
      list.push([p.x, y - 0.1, p.z, tr.heading(s) + Math.PI / 2 + (hash(s * 4.1) - 0.5) * 0.12, sc]); tops.push(new THREE.Vector3(p.x, y - 0.1 + PH * sc, p.z));
      level.solids.push({ x: p.x, z: p.z, r: 0.18, rigid: true });
    }
    s -= 38 + hash(s * 0.31) * 14;
  }
  if (home && tops.length) {   // the service drop: a short pole at the gable, the wire from the last road pole to it
    const g = { x: home.x + Math.sin(home.h) * 6.2, z: home.z + Math.cos(home.h) * 6.2 }, y = T.height(g.x, g.z);
    list.push([g.x, y - 0.1, g.z, home.h, 0.72]); tops.push(new THREE.Vector3(g.x, y - 0.1 + PH * 0.72, g.z)); level.solids.push({ x: g.x, z: g.z, r: 0.18, rigid: true });
  }
  out.poles = list.length ? await instProp(level, A, 'utility_pole', list, { chunk: 240, far: 900, cast: true }) : 0;
  const spans = []; for (let k = 0; k + 1 < tops.length; k++) if (tops[k].distanceTo(tops[k + 1]) < 75) for (const dy of (k + 2 === tops.length && home ? [0] : [0, -0.35])) spans.push([tops[k].clone().setY(tops[k].y + dy), tops[k + 1].clone().setY(tops[k + 1].y + dy)]);
  if (spans.length) { const w = new THREE.Mesh(cableGeo(spans, { sag: 1.1, seg: 10, radius: 0.011 }), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 })); w.name = 'highland:wires'; level.root.add(w); }
  return out;
}
// a whitewashed croft house (slate roof, gable chimneys, door and windows) and a stone byre with a rusty tin roof
function croft(level, c) {
  const T = level.terrain, yaw = c.h, cs = Math.cos(yaw), sn = Math.sin(yaw);
  const at = (lx, lz) => [c.x + lx * cs + lz * sn, c.z - lx * sn + lz * cs];
  let y0 = 1e9; for (const [lx, lz] of [[-5.5, -3.2], [5.5, -3.2], [-5.5, 3.2], [5.5, 3.2], [13, -1], [13, 4]]) y0 = Math.min(y0, T.height(...at(lx, lz)));
  y0 -= 0.3;
  const white = new THREE.MeshStandardMaterial({ color: 0xd4d1c6, roughness: 0.92 }), slate = new THREE.MeshStandardMaterial({ color: 0x3b3f44, roughness: 0.7 }), dark = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.35 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x75726b, roughness: 0.95 }), tin = new THREE.MeshStandardMaterial({ color: 0x7a4a2c, roughness: 0.8, metalness: 0.3 }), door = new THREE.MeshStandardMaterial({ color: 0x2f4a3a, roughness: 0.7 });
  const W = 10, D = 5.6, H = 3.0, R = 2.2, box = (list, lx, ly, lz, w, h, d, rx = 0) => { const [x, z] = at(lx, lz); list.push([x, ly, z, w, h, d, yaw, rx]); };
  const walls = [], roofs = [], holes = [], stones = [], tins = [], doors = [];
  const top = y0 + 0.3 + H;
  box(walls, 0, (y0 + top) / 2, 0, W, top - y0, D);
  for (const gx of [-W / 2 + 0.35, W / 2 - 0.35]) box(walls, gx, top + R + 0.3, 0, 0.55, 1.4, 0.75);           // the chimney stacks on the gables
  const pitch = Math.atan2(R, D / 2), rl = Math.hypot(R, D / 2) + 0.35;
  for (const sd of [-1, 1]) box(roofs, 0, top + R / 2, sd * D / 4, W + 0.5, 0.14, rl, -sd * pitch);
  for (const sd of [-1, 1]) { const [x, z] = at(sd * (W / 2), 0); walls.push([x, top + R / 2 - 0.15, z, 0.4, R, D * 0.55, yaw, 0]); }   // the gable ends up under the roof
  for (const lx of [-3.1, 3.1]) box(holes, lx, top - 1.2, -D / 2 - 0.01, 1.0, 1.1, 0.06);
  box(doors, 0, y0 + 0.3 + 1.0, -D / 2 - 0.01, 0.95, 2.0, 0.08);
  box(stones, 12.5, y0 + 1.35, 1.5, 6.5, 2.7, 4.4); box(tins, 12.5, y0 + 2.75, 1.5, 7.0, 0.1, 4.9);              // the byre
  const put = (list, mat, name) => { if (!list.length) return; const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, list.length), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
    list.forEach((b, j) => { E.set(b[7] || 0, b[6], 0, 'YXZ'); Q.setFromEuler(E); M4.compose(V.set(b[0], b[1], b[2]), Q, S.set(b[3], b[4], b[5])); im.setMatrixAt(j, M4); });
    im.castShadow = true; im.receiveShadow = true; im.name = name; level.root.add(im); };
  put(walls, white, 'highland:croft'); put(roofs, slate, 'highland:croft-roof'); put(holes, dark, 'highland:croft-windows'); put(doors, door, 'highland:croft-door'); put(stones, stone, 'highland:byre'); put(tins, tin, 'highland:byre-roof');
  { const [x, z] = at(0, 0); level.solids.push({ x, z, hx: W / 2 + 0.25, hz: D / 2 + 0.2, yaw }); }
  { const [x, z] = at(12.5, 1.5); level.solids.push({ x, z, hx: 3.4, hz: 2.4, yaw }); }
  level._hlCroft = { x: c.x, z: c.z, s: c.s };
  return { s: Math.round(c.s - level.road.sStart) };
}
// a cattle grid across the road where the summit moor ends (steel rails over a dark pit, flush with the tarmac: visual
// only) and a deer fence running off up and down the hill from it (posts within reach of the road are colliders)
function boxSet(level, list, mat, name, cast = false) {
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, list.length), M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), V4 = new THREE.Vector3(), S4 = new THREE.Vector3();
  list.forEach((b, j) => { Q4.setFromAxisAngle(UP, b[6]); M4.compose(V4.set(b[0], b[1], b[2]), Q4, S4.set(b[3], b[4], b[5])); im.setMatrixAt(j, M4); });
  im.castShadow = cast; im.receiveShadow = true; im.name = name; im.computeBoundingSphere(); level.root.add(im); return im;
}
function cattleGrid(level) {
  const tr = level.track, road = level.road, T = level.terrain, sm0 = (tr.tags || []).find((g) => g.tag === 'summit'); if (!sm0) return 0;
  const s = sm0.s1 + 175, rw = road.rw[Math.round(s / tr.ds)], hd = tr.heading(s), bars = [], pit = [];
  for (let k = -9; k <= 9; k++) { const c = road.pose(s + k * 0.14, 0, {}), y = road.surface(c.x, c.z, s, {}).y; bars.push([c.x, y + 0.012, c.z, (rw + 0.3) * 2, 0.05, 0.07, hd]); }
  { const c = road.pose(s, 0, {}), y = road.surface(c.x, c.z, s, {}).y; pit.push([c.x, y + 0.006, c.z, (rw + 0.3) * 2, 0.02, 2.7, hd]); }   // [mark] the pit over the tarmac (it was under it: the edge and centre lines ran on between the rails)
  boxSet(level, pit, new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1 }), 'highland:grid-pit');
  boxSet(level, bars, new THREE.MeshStandardMaterial({ color: 0x5b5e60, roughness: 0.45, metalness: 0.8 }), 'highland:grid');
  const posts = [], spans = [], railOff = level.def.road.railOffset ?? 1.1;
  for (const sd of [-1, 1]) {
    let prev = null;
    for (let d = rw + railOff + 1.2; d < rw + 92; d += 4) {
      const p = road.pose(s + 1.6, sd * d, {}), y = T.height(p.x, p.z); posts.push([p.x, y + 0.95, p.z, 0.11, 1.95, 0.11, hd + (hash(d * 3) - 0.5) * 0.08]);
      if (d < rw + 24) level.solids.push({ x: p.x, z: p.z, r: 0.1, rigid: true });
      if (prev) for (const hh of [0.35, 0.7, 1.05, 1.4, 1.8]) spans.push([new THREE.Vector3(prev.x, prev.y + hh, prev.z), new THREE.Vector3(p.x, y + hh, p.z)]);
      prev = { x: p.x, y, z: p.z };
    }
  }
  boxSet(level, posts, new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 0.9 }), 'highland:deerfence', true);
  if (spans.length) { const w = new THREE.Mesh(cableGeo(spans, { sag: 0.05, seg: 2, radius: 0.005 }), new THREE.MeshStandardMaterial({ color: 0x8a8c8e, roughness: 0.5, metalness: 0.7 })); w.name = 'highland:deerwire'; level.root.add(w); }
  return { s: Math.round(s - road.sStart), posts: posts.length };
}

// crumbling tarmac edges: a band along both edges of the road (35 cm in over the tarmac, 15 cm out) of bare verge earth whose
// alpha is a ragged noise mask, so the edge reads broken and nibbled by the verge rather than ruler-straight (visual only: the
// band lies 1 cm over the road, the car's ground is unchanged). Not on the bridge decks. One mesh per ~120 m (culled).
async function crumbleEdges(level, A) {
  const tr = level.track, road = level.road, ds = tr.ds, set = await A.loadTexSet('gravel_pale', { repeat: [5, 0.12] });   // [hlpolish] a worn, broken tarmac edge breaking into grey gravel (was red-brown earth: "weird dirt edges")
  const W = 512, H = 64, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H);
  const vn = (x, y, f) => Math.sin(x * f * 0.37 + Math.sin(y * f * 0.21) * 2.1) * 0.5 + Math.sin(x * f * 0.11 + y * f * 0.29 + 1.7) * 0.5;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = y / (H - 1), n = vn(x, y, 0.35) * 0.18 + vn(x, y, 1.3) * 0.08 + vn(x * 0.07, 0, 3) * 0.22, e = v + n;   // v 0 = inner (on the tarmac) .. 1 = outer
    const o = (y * W + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = e > 0.55 ? 255 : 0;
  }
  g.putImageData(im, 0, 0); const mask = new THREE.CanvasTexture(c); mask.wrapS = THREE.RepeatWrapping; mask.wrapT = THREE.ClampToEdgeWrapping;
  const m = new THREE.MeshStandardMaterial({ map: set.map, normalMap: set.normalMap, alphaMap: mask, alphaTest: 0.5, roughness: 0.9, metalness: 0, color: 0x6f6d69, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.name = 'highland:edges';
  // uv: x along (alpha mask repeats every 12 m, the earth texture through uv2-free world scaling of the map below), y across
  const onBridge = (s) => (tr.tags || []).some((q) => q.tag === 'hump' && s > q.s0 - HB.wing && s < q.s1 + HB.wing);
  let n = 0;
  for (const sd of [-1, 1]) for (let i0 = road.iMin ?? 0; i0 < (road.iMax ?? road.n - 1); i0 += 60) {
    const pos = [], uv = [], idx = []; let k = 0;
    for (let i = i0; i <= Math.min((road.iMax ?? road.n - 1), i0 + 60); i++) {
      const s = i * ds, rw = road.rw[i];
      for (const [t, v] of [[rw - 0.32, 0], [rw + 0.1, 1]]) { const p = road.pt(i, sd * t, 0.012, {}); pos.push(p.x, p.y, p.z); uv.push(s / 12, v); }
      if (k++ && !onBridge(s) && !onBridge(s - ds)) { const b = (k - 2) * 2; sd > 0 ? idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2) : idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    }
    if (idx.length) { const gg = geo(pos, uv, idx, pos.map((_, j) => (j % 3 === 1 ? 1 : 0))); addMesh(level, gg, m, 'highland:edges', false); n++; }
  }
  return n;
}

// ---------------------------------------------------------------------------------------------------------------- hill fog
// Soft banks of cloud lying on the high ground above the road (the ridge line of the mountainside) and drifting along it.
function hillFog(level) {
  const tr = level.track, T = level.terrain, up = (level.def.biome.side || {}).up || [0, -1];
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'), im = g.createImageData(256, 128);
  const n = (x, y) => Math.sin(x * 0.05 + Math.sin(y * 0.07) * 2.0) * 0.5 + Math.sin(x * 0.13 - y * 0.09) * 0.3 + Math.sin(x * 0.31 + y * 0.23) * 0.2;
  for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) {
    const ex = (x - 128) / 128, ey = (y - 64) / 64, e = Math.max(0, 1 - Math.sqrt(ex * ex * 1.0 + ey * ey * 1.6)), a = Math.max(0, Math.min(1, e * 1.6 * (0.6 + 0.5 * n(x, y))));
    const o = (y * 256 + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = a * a * 255;
  }
  g.putImageData(im, 0, 0); const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const grp = new THREE.Group(); grp.name = 'highland:hillfog'; let N = 0;
  const hi = tr.bounds.maxY;
  for (let k = 0; k < 26; k++) {
    const s = tr.s0 + (k + 0.5) / 26 * (tr.s1 - tr.s0), x0 = tr.x(s) + up[0] * (320 + hash(k) * 360), z0 = tr.z(s) + up[1] * (320 + hash(k) * 360), y = Math.max(T.height(x0, z0), hi) + 30 + hash(k * 3) * 60;
    const m = new THREE.SpriteMaterial({ map: tex, color: 0xd8dde2, transparent: true, opacity: 0.2 + hash(k * 7) * 0.14, depthWrite: false, fog: true });
    const sp = new THREE.Sprite(m); sp.position.set(x0, y, z0); sp.scale.set(420 + hash(k * 5) * 300, 120 + hash(k * 9) * 70, 1); sp.userData.v = [(hash(k * 11) - 0.5) * 1.6, x0];
    sp.renderOrder = 2; grp.add(sp); N++;
  }
  level.root.add(grp);
  level.updaters.push((dt) => { for (const sp of grp.children) sp.position.x += sp.userData.v[0] * (dt || 0.016); });
  return N;
}

// ---------------------------------------------------------------------------------------------------------------- rules
// THE LADDER: the four headwall hairpins drifted one into the next pay a rising chain, each tier as it is reached; an apex
// counts once per run. Straight-lined through one (no drift for 3 s into its apex) the chain runs out. The bridges: drifting
// over a bridge's crown pays its name.
const LADDER_TIERS = { 2: ['LADDER ×2', 400], 3: ['LADDER ×3', 800], 4: ['THE LADDER', 1400] };
const BRIDGE_PTS = 350;
function rules(level) {
  const tr = level.track, road = level.road;
  const apex = (road.corners || []).filter((c) => c.angle > 2 && (tr.tags || []).some((g) => g.tag === 'ladder' && c.sApex > g.s0 - 10 && c.sApex < g.s1 + 10)).map((c) => c.sApex).sort((a, b) => a - b);
  const crowns = (tr.tags || []).filter((g) => g.tag === 'hump').map((g) => ({ s: (g.s0 + g.s1) / 2, name: g.seg.name || 'HUMPBACK' }));
  const st = { run: null, n: 0, next: 0, done: 0, t: 0, driftT: -1e9, bridge: new Set() };
  road.opts.extrasState = st;
  const prev = road.opts.stepHook;
  road.opts.stepHook = (game, v, rd, AIR) => {
    if (prev) prev(game, v, rd, AIR);
    const sc = game.scoring, R = game.run; if (!sc || !R || R.free) return;
    if (st.run !== R) Object.assign(st, { run: R, n: 0, next: 0, done: 0, bridge: new Set() });
    st.t += 1 / 240; if (sc.drifting) st.driftT = st.t;
    const s = v.hintS;
    while (st.next < apex.length && s > apex[st.next]) {
      const k = st.next++; if (k < st.done) continue; st.done = k + 1;
      if (s - apex[k] > 30) { st.n = 0; continue; }
      if (st.t - st.driftT < 0.5) st.n++; else st.n = 0;
      const T = LADDER_TIERS[st.n]; if (T) { sc.score += T[1]; sc.push(`${T[0]} +${T[1].toLocaleString('en-US')}`, 'bank'); }
    }
    if (st.n > 0 && apex[st.next] !== undefined && s > apex[st.next] - 5 && st.t - st.driftT > 3.0) st.n = 0;
    if (apex.length && s < apex[0] - 60) st.next = 0;
    for (const c of crowns) if (!st.bridge.has(c.s) && s > c.s && s - c.s < 6) { st.bridge.add(c.s); if (st.t - st.driftT < 0.3) { sc.score += BRIDGE_PTS; sc.push(`${c.name} +${BRIDGE_PTS}`, 'bank'); } }
  };
  return { apex: apex.length, crowns: crowns.length };
}

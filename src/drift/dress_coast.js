// COASTAL CLIFFS: a shore road at sunset. [td]
// [cc] Big Sur / PCH: the road is benched into the coastal hills (maps.js biome.side), the Pacific 30 m below on the left.
// The trees, scrub and grass come from the nature planting (dress.js NATURE.coast: Monterey pines, live oaks, sage scrub);
// here: the bridge, the lighthouse, rocks and sea stacks in the surf at the cliff foot, houses with palms up on the hillside,
// and the headlands of the coast further south, receding into the haze across the bay (far meshes beyond the terrain).
// [cc2] Big Sur / Malibu: bedded sandstone sea stacks, reefs and an arch offshore (coast_rocks.js), surf foam round every
// rock in the water, a wet tide line on the shore boulders, Monterey cypress on the headlands, ice plant pouring over the brow.
import * as THREE from 'three';
import { Simplex } from '../core/noise.js';
import { frame, hash, boxesMesh, instProp, glowMesh, lampHead } from './dress_kit.js';
import { rockGeo, coastRockMaterial, tideLine, surfFoam, cypressGeo, foliageMaterial, iceplantGeo } from './coast_rocks.js';   // [cc2]
import { coastVista, COAST_VISTA } from './maps.js';   // [gapE] the vista turnouts
import { buildCoastHouses, houseGrounds, driveways } from './coast_house.js';   // [polishN]
import { ENV4_OFF } from './env4.js';   // [env4]

export async function dressCoast(level, A) {
  const { tr, P, E, other, ground, tag } = frame(level), road = level.road, a = road.sStart - 140, b = road.sFinish + 230, sea = -1;
  const seaY = level.def.biome.sea ? level.def.biome.sea.level : -20.6;
  const rocks = [], stacks = [], boxes = [], glows = [], houses = [], palms = [], offshore = [], foam = [];
  const onBridge = (s, pad = 20) => tag('bridge').some((g) => s > g.s0 - pad && s < g.s1 + pad);
  // [gapE] the vista turnouts: nothing planted on the pad or its wall (sea side, out to the wall + 1.5 m)
  const onVista = (x, z) => { const q = tr.project(x, z, -1, {}); if (!(q.t < 0)) return false; const W = coastVista(q.s, tr); return W > 0 && -q.t < tr.val('rw', q.s) + W + 1.5; };
  for (const g of tag('bridge')) for (let s = g.s0; s <= g.s1; s += 4) for (const sd of [-1, 1]) {
    const p = P(s, sd * (E(s) + 0.45)); boxes.push([p.x, p.y + 0.55, p.z, 0.4, 1.1, 4.1, p.h, 0xb8b0a2]);
    // [gapE] (the 2 m pillar blocks every 24 m stood at the rail like stray grey boxes over the edge: gone; the parapet stays behind the guardrail)
  }
  // lighthouse on a rock islet off the point, three quarters of the way along. [assets] The user's lighthouse model (red and white
  // tower on its own rock, 40 m) when present, with a working light: a lamp glow and a slow rotating beam pair (subtle, fogged)
  const LH = A && A.propInfo && A.propInfo('lighthouse'), lighthouses = [];
  { const lt = tag('lighthouse')[0], s = lt ? lt.s0 - 280 : a + (b - a) * 0.72, p = P(s, sea * (E(s) + 120)), gy = Math.max(ground(p.x, p.z, p.y), seaY - 7), y = seaY + 9;
    if (LH) {
      const yaw = p.h + Math.PI / 2, base = seaY - 2.2, lp = (LH.lights && LH.lights.positions[0]) || [0, 35.7, 0], cy = Math.cos(yaw), sy = Math.sin(yaw);
      const lx = p.x + lp[0] * cy + lp[2] * sy, lz = p.z - lp[0] * sy + lp[2] * cy, ly = base + lp[1];
      lighthouses.push([p.x, base, p.z, yaw, 1, null, s]);
      foam.push([p.x, p.z, 21]);   // [cc2] surf round the islet
      lampHead(level, lx, ly, lz, 0xfff0c0, 12, 1.2, 'lamp');   // [gapE] was 30
      beam(level, lx, ly, lz);
    } else {
      boxes.push([p.x + 1, (y + gy) / 2, p.z, 9, y - gy + 0.6, 8, 0.4, 0x5a5048]);
      for (let k = 0; k < 9; k++) { const an = k * 0.7, rr = 6 + hash(k * 3.1) * 8; stacks.push([p.x + 2 + Math.cos(an) * rr, seaY - 2 + hash(k * 1.7) * 3, p.z + Math.sin(an) * rr, k * 1.3, 1.6 + hash(k * 2.3) * 1.4, null, s]); }
      boxes.push([p.x, y + 11, p.z, 5.2, 22, 5.2, 0.4, 0xe8e4da], [p.x, y + 17, p.z, 5.4, 3, 5.4, 0.4, 0xa03a2c], [p.x, y + 22.6, p.z, 6.8, 0.5, 6.8, 0.4, 0x3a3a3c], [p.x, y + 24.4, p.z, 3.2, 3, 3.2, 0.4, 0x2a3034], [p.x, y + 26.4, p.z, 4.2, 0.8, 4.2, 0.4, 0xa03a2c], [p.x + 7, y + 2.2, p.z, 9, 4.4, 6, 0.4, 0xe0dcd0]);
      glows.push([p.x, y + 24.4, p.z, 1.6, 0xfff0c0, 8]); lampHead(level, p.x, y + 24.4, p.z, 0xfff0c0, 30, 1.2, 'lamp');
    }
  }
  // the surf line: rocks along the cliff foot, sea stacks and wash rocks standing off it (the sea bed drops fast here, so
  // every rock is set by the water line, not the bed)
  for (let s = Math.max(4, a), n = 0; s < Math.min(tr.length - 4, b); s += 14, n++) {
    if (onBridge(s, 6)) continue;
    const t1 = sea * (E(s) + 30 + hash(n * 4.1) * 10), p1 = P(s, t1);
    if (!other(p1.x, p1.z, t1) && ground(p1.x, p1.z, p1.y) < seaY + 1 && hash(n * 1.9) < 0.75) rocks.push([p1.x, seaY - 0.8 + hash(n * 2.2) * 0.8, p1.z, hash(n) * 6.28, 0.9 + hash(n * 6.3) * 1.6, null, s]);
    if (hash(n * 2.7) < 0.3) { const t = sea * (E(s) + 55 + hash(n * 3.3) * 170), p = P(s + hash(n * 7) * 10, t); if (!other(p.x, p.z, t, 40) && ground(p.x, p.z, p.y) < seaY - 3) offshore.push({ x: p.x, z: p.z, n, s, d: Math.abs(t) }); }   // [cc2] built below
  }
  // bridge: piers down into the water and stepped arch ribs between them, both sides
  for (const g of tag('bridge')) for (let s = g.s0 + 12; s < g.s1 - 6; s += 24) for (const sd of [-1, 1]) {
    const p = P(s, sd * (E(s) + 0.6)), gy = Math.max(seaY - 4, Math.min(p.y - 8, ground(p.x, p.z, p.y) - 1.5)); boxes.push([p.x, (p.y + gy) / 2, p.z, 2.6, p.y - gy, 3.4, p.h, 0xa39b8c]);
    if (sd > 0) { const c = P(s, 0); boxes.push([c.x, p.y - 0.95, c.z, (E(s) + 1.2) * 2, 1.1, 24.2, p.h, 0xaaa294], [c.x, p.y - 2.4, c.z, (E(s) + 0.6) * 2, 1.8, 2.6, p.h, 0x9c9486]); }   // deck slab and cross beam: the road is a ribbon with nothing under it here
    for (let k = 1; k <= 5; k++) for (const dir of [-1, 1]) { const q = P(s + dir * k * 2, sd * (E(s) + 0.6)); boxes.push([q.x, p.y - 0.9 - (5 - k) * 0.55, q.z, 1.6, 0.9 + (5 - k) * 1.1, 2.05, p.h, 0xb0a898]); }
  }
  // houses up on the hillside, each on a levelled pad with a retaining wall, facing the sea, fan palms round them
  const L = road.sFinish - road.sStart;
  for (const [f, tt, k] of [[0.252, 30, 0], [0.31, 62, 1], [0.52, 50, 2], [0.66, 70, 3], [0.86, 48, 4]]) {
    const s = road.sStart + L * f; if (onBridge(s, 40)) continue;
    const t = E(s) + tt, p = P(s, t); if (other(p.x, p.z, t, 12)) continue;
    const yaw = Math.atan2(tr.x(s) - p.x, tr.z(s) - p.z) + (hash(k * 3.3) - 0.5) * 0.3, cs = Math.cos(yaw), sn = Math.sin(yaw);   // [polishN] the front (local +z) faces the road and the sea
    let lo = 1e9, hi = -1e9; for (const [dx, dz] of [[-5, -4], [5, -4], [-5, 4], [5, 4], [0, 0]]) { const gx = p.x + dx * cs + dz * sn, gz = p.z - dx * sn + dz * cs, gy = ground(gx, gz, p.y); lo = Math.min(lo, gy); hi = Math.max(hi, gy); }
    const y = lo + (hi - lo) * 0.45; houses.push([p.x, y - 0.05, p.z, yaw, 1, null, s, lo, hi]);
    boxes.push([p.x, (y + lo - 2) / 2, p.z, 11.5, y - lo + 2.2, 9.5, yaw, 0xc8bca6]);   // pad and retaining wall: the downhill side shows a stucco wall, the uphill side is buried
    for (let j = 0; j < 3; j++) { const an = yaw + 0.9 + j * 1.7 + hash(k * 5 + j), rr = 8 + hash(k * 7 + j) * 5, x = p.x + Math.sin(an) * rr, z = p.z + Math.cos(an) * rr; palms.push([x, ground(x, z, p.y) - 0.2, z, hash(k + j) * 6.28, 0.8 + hash(k * 2 + j) * 0.35, null, s]); }
  }
  // palms along the road: Mexican fan palms in ones, twos and threes on the shelf at the cliff edge and up
  // the cut bank, the PCH look; never on the bridge or over another leg
  for (let s = Math.max(30, a + 40), n = 0; s < Math.min(tr.length - 30, b - 40); s += 46 + hash(n * 3.1) * 70, n++) {
    if (onBridge(s, 14) || hash(n * 1.37) < 0.7) continue;   // [cc2] a Malibu touch only: most of the coast is wild scrub and cypress
    const side = -sea, k = 1 + Math.floor(hash(n * 5.9) * 2.6);
    for (let j = 0; j < k; j++) {
      const ss = s + j * (5 + hash(n * 7 + j) * 6), t = side * (E(ss) + (side === sea ? 1.9 + hash(n + j * 3) * 1.4 : 4.5 + hash(n + j * 5) * 9)), p = P(ss, t);
      if (other(p.x, p.z, t)) continue;
      const gy = ground(p.x, p.z, p.y); if (gy < p.y - 3) continue;   // the cliff edge has crumbled here: no palm
      if (onVista(p.x, p.z)) continue;   // [gapE]
      palms.push([p.x, gy - 0.3, p.z, hash(n * 11 + j) * 6.28, 0.72 + hash(n * 13 + j) * 0.42, null, ss]);
    }
  }
  // two tall fan palms on the cliff edge just past the 20 % mark (the mockup's foreground palm) and a pair up the bank
  for (const [f, tt, sc] of [[0.205, -1, 0.72], [0.214, -1, 0.62], [0.228, 1, 0.9], [0.231, 1, 0.75]]) {
    const ss = road.sStart + L * f, t = tt * (E(ss) + (tt < 0 ? 2.4 : 7)), p = P(ss, t); if (other(p.x, p.z, t)) continue;
    palms.push([p.x, ground(p.x, p.z, p.y) - 0.3, p.z, f * 40, sc, null, ss]);
  }
  // coastal sage scrub: drifts of grey-green and olive mounds up the bank above the road (thinning with height), a low hedge
  // of it along the cliff edge on the sea side (its tops show over the rail, as on Highway 1)
  // [env4] the card shrub's texture is a saturated lime (mean sRGB 108 / 151 / 27): the hex tints above still read as bright game-green
  // blobs. Each shrub now takes a final colour of California coastal sage scrub (the instance colour is that over the texture's
  // mean, linear), by place: muted sage / grey-green / olive over most of the bank, dry straw and brown drifts (~40 m), dark
  // chaparral clumps (coyote brush, toyon, ~25 m)
  const SCN = new Simplex(9137), lin = (v) => Math.pow(v / 255, 2.2), TEX = [108, 151, 27].map(lin);
  const scrubSet = (list) => list.map((c) => new THREE.Color().setRGB(...c.map((v, i) => Math.min(lin(v) / TEX[i], [1.6, 1.2, 2.4][i]))));   // capped: the texture has almost no blue, a full lift tints its highlights violet
  const SCRUB = { sage: scrubSet([[96, 102, 80], [104, 106, 88], [88, 96, 74], [92, 94, 62], [100, 102, 92]]),
    dry: scrubSet([[124, 118, 70], [114, 106, 62], [100, 92, 56], [132, 126, 80]]), dark: scrubSet([[56, 66, 40], [62, 70, 44], [50, 60, 36]]) };
  const scrubColor = (x, z, u) => { const dk = SCN.noise2(x * 0.04 + 7, z * 0.04 - 3), dr = SCN.noise2(x * 0.025 - 11, z * 0.025 + 5) + (u - 0.5) * 0.3;
    const set = dk > 0.3 ? SCRUB.dark : dr > 0.2 ? SCRUB.dry : SCRUB.sage; return set[Math.floor(u * 997) % set.length]; };
  const shrubs = [], SH = [0xb8c098, 0x7c8c58, 0xc8cc9c, 0x6c7c4c, 0xc0a070, 0x98a870];   // [cc2] grey sage, dark coyote brush, pale sage, coyote brush, rusty buckwheat, lemonade berry
  for (let s = Math.max(10, a + 20), n = 0; s < Math.min(tr.length - 10, b - 20); s += 3.2, n++) {
    if (onBridge(s, 4)) continue;
    for (let k = 0; k < 7; k++) {
      const land = k > 0, u = hash(n * 7.3 + k * 1.9), off = land ? 2.2 + Math.pow(u, 1.35) * 55 : 1.3 + u * 2.0;   // [gapE] the cliff-edge hedge keeps 0.6 m clear of the rail (a bush's own ~0.7 m radius beyond that)
      const drift = Math.sin(s * 0.045 + k * 1.3 + Math.sin(s * 0.013) * 3) * 0.5 + 0.5;   // drifts and gaps, not an even carpet
      if (land && hash(n * 3.1 + k * 7.7) > 0.25 + 0.65 * drift) continue;
      if (!land && hash(n * 5.3) > 0.55) continue;
      const ss = s + (hash(n + k * 13) - 0.5) * 3.2, t = (land ? -sea : sea) * (E(ss) + off), p = P(ss, t);
      if (other(p.x, p.z, t)) continue;
      const gy = ground(p.x, p.z, p.y); if (gy < p.y - 2.5 && !land) continue; if (gy < seaY + 1) continue;
      if (!land && onVista(p.x, p.z)) continue;   // [gapE]
      const sc = land ? 0.9 + hash(n * 11 + k) * 1.4 : 0.8 + hash(n * 11 + k) * 0.7;
      shrubs.push([p.x, gy - 0.18 * sc, p.z, hash(n * 17 + k) * 6.28, sc, ENV4_OFF ? SH[Math.floor(hash(n * 19 + k) * SH.length)] : scrubColor(p.x, p.z, hash(n * 19 + k)), ss]);
    }
  }
  const grounds = houseGrounds(level, houses, { P, E, ground, other, boxes, hash, tr });   // [polishN] garden walls (boxes), trees and beds round each house
  await coastSetPieces(level, A, { tr, P, E, other, ground, a, b, sea, seaY, offshore, foam, rocks, onBridge, onVista, lhS: tag('lighthouse')[0] });
  vistas(level, A, rocks, onVista);   // [gapE]
  { const ct = level.road && level.road.opts.tex && level.road.opts.tex.concrete;   // [gapE] cast concrete, not flat grey boxes
    boxesMesh(level, boxes, { name: 'coast:concrete', material: new THREE.MeshStandardMaterial({ map: ct ? ct.map : null, normalMap: ct ? ct.normalMap : null, roughness: 0.9, metalness: 0 }) }); }
  glowMesh(level, glows);
  driveways(level, houses, { P, E, ground, tr });   // [polishN]
  const n3 = await instProp(level, A, 'boulder_moss', rocks, { chunk: 260, far: 700 })
    + await instProp(level, A, 'boulder_moss', stacks, { chunk: 400, far: 1600 });
  { const grp = level.root.children.filter((o) => o.name === 'kit:boulder_moss'); for (const gq of grp) gq.traverse((o) => { if (o.isMesh) o.material = tideLine(o.material, seaY); }); }   // [cc2] wet and barnacled at the water
  // [polishN] the houses: California coastal homes (coast_house.js) in place of the library's blue clapboard house, with their grounds
  const nH = houses.length; await buildCoastHouses(level, A, houses);
  await instProp(level, A, 'pine_b', grounds.pines, { chunk: 400, far: 1600, dither: [1300, 1590], cover: true });
  await instProp(level, A, 'pn_liveoak_b', grounds.oaks, { chunk: 400, far: 1600, dither: [1300, 1590], cover: true });
  await instProp(level, A, 'bush', grounds.shrubs, { chunk: 300, far: 900, dither: [700, 890], cover: true });
  await instProp(level, A, 'flower_bush', grounds.flowers, { chunk: 300, far: 700, dither: [520, 690], cover: true });
  await instProp(level, A, 'rr_sage', grounds.sage, { chunk: 300, far: 600, dither: [450, 590], cover: true });
  await instProp(level, A, 'lighthouse', lighthouses, { chunk: 5000, far: 6000 });
  const nS = await instProp(level, A, 'bush', shrubs, { thin: [0.34, 1.55], lodDist: 100, chunk: 90, far: 900, dither: [700, 890], cover: true });   // [polishN] out to 900 m, dissolving from 700 m (was a hard edge at 300 m: the sage scrub popped in ahead), coverage mips
  // [assets] the fan palms are the HD Mexican fan palms (user downloads) at fuller crowns: tall Malibu robusta and the shorter one,
  // mixed per palm (same layout and heights as the old palm_fan: 19.5 m and 14 m models scaled to its 17 m)
  const pT = [], pS = []; palms.forEach((r, i) => { if (hash(i * 3.17 + 0.5) < 0.62) { r[4] *= 0.87; pT.push(r); } else { r[4] *= 1.2; pS.push(r); } });
  const nP = await instProp(level, A, 'palm_mex_tall', pT, { chunk: 300, far: 1600, dither: [1300, 1590] }) + await instProp(level, A, 'palm_mex', pS, { chunk: 300, far: 1600, dither: [1300, 1590] });   // [polishN] dissolve, no edge
  headlands(level, seaY);
  level.coastStats = { rocks: n3, houses: nH, palms: nP, shrubs: nS, boxes: boxes.length };
}

// [cc] The coast to the south: four headlands across the bay, each a long ridge running inland from a cliffed point, further and
// further out to sea with distance. They stand beyond the baked terrain (whose far edge falls into the sea, maps.js side.edge),
// so the haze turns them blue-violet the way the mockup's do. One draw call, a few thousand triangles.
function headlands(level, seaY) {
  const tr = level.track, T = level.terrain, r = level.road, s0 = r.sStart + (r.sFinish - r.sStart) * 0.2;
  const vx = tr.x(s0), vz = tr.z(s0), up = level.def.biome.side ? level.def.biome.side.up : [-0.83, -0.55];
  const ul = Math.hypot(up[0], up[1]), ux = up[0] / ul, uz = up[1] / ul;
  const nz = new Simplex(77), NU = 56, NV = 22, pos = [], col = [], idx = [];
  const inTerrain = (x, z) => T && x > T.ox + 60 && x < T.ox + T.sx - 60 && z > T.oz + 60 && z < T.oz + T.sz - 60;
  const C0 = new THREE.Color(0x8a7a4e), C1 = new THREE.Color(0x5c5a3a), C2 = new THREE.Color(0x6e6254);
  // [bearing from the 20 % point (deg, world: 0 = +z), distance (m), height, length inland, width]: ahead and a little right of the road there
  for (const [az, d, H, Lh, Wd] of [[-30, 3000, 150, 2600, 800], [-21, 4300, 210, 3200, 1000], [-13, 5900, 260, 3800, 1300], [-6, 8000, 320, 4600, 1600]]) {
    const a = THREE.MathUtils.degToRad(az);
    const tx = vx + Math.sin(a) * d, tz = vz + Math.cos(a) * d;   // the seaward tip
    if (inTerrain(tx, tz)) continue;
    const base = pos.length / 3, px = -uz, pz = ux;   // across the ridge
    for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
      const u = i / NU, v = j / NV * 2 - 1, w = Wd * (0.35 + 0.65 * Math.sqrt(u)) * (1 + 0.25 * nz.noise2(u * 3 + d, 7.1));
      let x = tx + ux * u * Lh + px * v * w * 0.5, z = tz + uz * u * Lh + pz * v * w * 0.5;
      const cliff = THREE.MathUtils.smoothstep(u, 0.0, 0.07), ridge = Math.pow(Math.max(0, 1 - Math.abs(v) ** 1.7), 0.8);
      const n1 = nz.noise2(x * 0.0016, z * 0.0016), n2 = nz.noise2(x * 0.006 + 3, z * 0.006);
      let h = H * cliff * ridge * (0.72 + 0.28 * Math.min(1, u * 2.5)) * (1 + 0.28 * n1) + n2 * 14 * cliff * ridge;
      const y = Math.abs(v) > 0.98 || u === 0 ? seaY - 40 : seaY - 4 + h;
      if (inTerrain(x, z)) { x = tx; z = tz; }
      pos.push(x, y, z);
      const c = C0.clone().lerp(C1, THREE.MathUtils.clamp(0.5 + n2, 0, 1)).lerp(C2, 1 - cliff);
      col.push(c.r, c.g, c.b);
      if (i < NU && j < NV) { const q = base + i * (NV + 1) + j; idx.push(q, q + 1, q + NV + 1, q + 1, q + NV + 2, q + NV + 1); }
    }
  }
  if (!pos.length) return;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide }));
  m.name = 'coast:headlands'; m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; level.root.add(m);
}

// [cc2] The set pieces of the Big Sur rework: offshore rocks (procedural bedded sandstone: stacks, a needle, reefs, the arch),
// surf foam round every rock in the sea, Monterey cypress on the headlands and ice plant pouring over the cliff brow.
const _M = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _Q2 = new THREE.Quaternion(), _S = new THREE.Vector3(), _P = new THREE.Vector3(), _N = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0);
// rows: [x, y, z, yaw, scale, nx, ny, nz, colour?]; split into ~260 m chunks so each one frustum-culls on its own
function chunked(level, geo, mat, rows, name, { cast = false, sy = 1 } = {}) {
  const cells = new Map();
  for (const r of rows) { const k = Math.floor(r[0] / 260) + ',' + Math.floor(r[2] / 260); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(r); }
  for (const list of cells.values()) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((r, i) => {
      _Q.setFromAxisAngle(_UP, r[3]); if (r[5] !== undefined) { _Q2.setFromUnitVectors(_UP, _N.set(r[5], r[6], r[7]).normalize()); _Q.premultiply(_Q2); }
      _M.compose(_P.set(r[0], r[1], r[2]), _Q, _S.set(r[4], r[4] * sy, r[4])); im.setMatrixAt(i, _M);
      if (r[8] != null) im.setColorAt(i, new THREE.Color(r[8]));
    });
    im.computeBoundingSphere(); im.frustumCulled = true; im.castShadow = cast; im.receiveShadow = true; im.name = name; level.root.add(im);
  }
}
async function coastSetPieces(level, A, C) {
  if (typeof document === 'undefined' || !A || !A.loadTexSet) return;
  const { P, E, other, ground, a, b, sea, seaY, offshore, foam, rocks, onBridge, onVista } = C, tr = level.track, road = level.road, L = road.sFinish - road.sStart;
  const set = await A.loadTexSet('navajo_cliff').catch(() => null);
  // ---- the rocks offshore
  if (set && !set.missing) {
    const mat = coastRockMaterial(set, seaY, { tile: 7.5, guano: 1, dip: 0.07 });
    const G = { stack: [rockGeo('stack', 1), rockGeo('stack', 2, 1.15)], needle: [rockGeo('needle', 3)], reef: [rockGeo('reef', 4), rockGeo('reef', 5, 1.2)], arch: [rockGeo('arch', 6)] };
    const foot = (g) => { const bb = g.boundingBox; return 0.42 * Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z); };
    const rows = new Map(), placed = [];
    const put = (g, x, z, yaw, sc) => { if (!rows.has(g)) rows.set(g, []); rows.get(g).push([x, seaY, z, yaw, sc]); placed.push([x, z, foot(g) * sc]); foam.push([x, z, foot(g) * sc * 0.75]); };
    const free = (x, z, r) => placed.every(([px, pz, pr]) => Math.hypot(x - px, z - pz) > r + pr + 12);
    // the arch: abreast of the 38 % mark, well out, its hole facing the road; a second, older one far down the coast
    for (const [f, d, sc] of [[0.38, 150, 1], [0.86, 260, 1.3]]) {
      const s = road.sStart + L * f, t = sea * (E(s) + d), p = P(s, t);
      if (!other(p.x, p.z, t, 60) && ground(p.x, p.z, p.y) < seaY - 4) put(G.arch[0], p.x, p.z, p.h - Math.PI / 2 + (f - 0.5) * 0.5, sc);
    }
    for (const o of offshore) {
      const h = hash(o.n * 5.17), sc = 0.75 + hash(o.n * 8.3) * 0.55, yaw = hash(o.n * 9.1) * 6.283;
      const kind = o.d < 100 ? (h < 0.55 ? 'reef' : 'stack') : (h < 0.5 ? 'stack' : h < 0.72 ? 'needle' : 'reef');
      const list = G[kind], g = list[o.n % list.length];
      if (!free(o.x, o.z, foot(g) * sc)) continue;
      put(g, o.x, o.z, yaw, sc);
    }
    for (const [g, list] of rows) chunked(level, g, mat, list, 'coast:stacks', { cast: true });   // culled per chunk, in the view and in the shadow pass
    level.coastRocks = placed.length;
  }
  for (const r of rocks) foam.push([r[0], r[2], 2.1 * r[4]]);
  surfFoam(level, foam, seaY);
  // ---- Monterey cypress: alone or in twos and threes on the headland shelves and the gentle ground inland, leaning inland
  const cyp = [1, 2, 3].map((k) => cypressGeo(k)), woodM = new THREE.MeshStandardMaterial({ color: 0x5c5046, roughness: 0.92, metalness: 0 }), crownM = foliageMaterial(0x34452a, { spray: 1.7 });
  const cRows = cyp.map(() => []);
  for (let s = Math.max(40, a + 60), n = 0; s < Math.min(tr.length - 40, b - 60); s += 11, n++) {
    if (onBridge(s, 30) || hash(n * 3.71) > 0.16) continue;
    const seaSide = hash(n * 1.13) < 0.55, side = seaSide ? sea : -sea;
    for (let j = 0, k = 1 + Math.floor(hash(n * 2.9) * 2.6); j < k; j++) {
      const ss = s + j * (8 + hash(n * 7 + j) * 5), t = side * (E(ss) + (seaSide ? 4.5 + hash(n + j) * 3 : 9 + hash(n * 5 + j) * 28)), p = P(ss, t);
      if (other(p.x, p.z, t, 6)) continue;
      const gy = ground(p.x, p.z, p.y); if (Math.abs(gy - p.y) > (seaSide ? 1.4 : 9) || gy < seaY + 4) continue;
      if (seaSide && onVista(p.x, p.z)) continue;   // [gapE]
      const v = Math.floor(hash(n * 11 + j) * 3), yaw = Math.PI + p.h + (hash(n * 13 + j) - 0.5) * 0.7;
      cRows[v].push([p.x, gy - 0.25, p.z, yaw, 0.85 + hash(n * 17 + j) * 0.45]);
    }
  }
  cyp.forEach((g, i) => { chunked(level, g.wood, woodM, cRows[i], 'coast:cypress', { cast: true }); chunked(level, g.crown, crownM, cRows[i], 'coast:cypress', { cast: true }); });
  // ---- ice plant: mats along the seaward shelf, pouring over the brow and down the top of the bluff, patches on the cut banks
  const ice = [iceplantGeo(1), iceplantGeo(2)], iceM = foliageMaterial(0xffffff, { spray: 3.2, flowers: 0.6 }), iRows = [[], []];
  const IC = [0x4a5e36, 0x445630, 0x56643a, 0x4e5e34, 0x666040, 0x6a5040];   // greens, a yellow-green, the odd sun-bronzed or drought-reddened mat ([polishN] a step deeper and greyer: the mats glowed lime in the sunset)
  const nrm = (x, z, y0) => { const e = 1.2, hx = ground(x + e, z, y0) - ground(x - e, z, y0), hz = ground(x, z + e, y0) - ground(x, z - e, y0); return [-hx / (2 * e), 1, -hz / (2 * e)]; };
  for (let s = Math.max(10, a + 20), n = 0; s < Math.min(tr.length - 10, b - 20); s += 2.8, n++) {
    if (onBridge(s, 8)) continue;
    const drift = Math.sin(s * 0.021 + Math.sin(s * 0.007) * 4) * 0.5 + 0.5;
    for (let k = 0; k < 3; k++) {
      const seaSide = k < 2, u = hash(n * 4.3 + k * 1.7);
      if (hash(n * 6.1 + k * 3.3) > (seaSide ? 0.25 + 0.55 * drift : 0.12 * drift)) continue;
      const ss = s + (hash(n + k * 7) - 0.5) * 2.8, t = (seaSide ? sea : -sea) * (E(ss) + (seaSide ? 0.6 + u * (k ? 13 : 5) : 1.4 + u * 6)), p = P(ss, t);
      if (other(p.x, p.z, t, 2)) continue;
      const gy = ground(p.x, p.z, p.y); if (gy < p.y - 4 || gy < seaY + 6 || gy > p.y + 6) continue;   // on the shelf and over the lip, not hung on the face
      if (seaSide && onVista(p.x, p.z)) continue;   // [gapE]
      const nn = nrm(p.x, p.z, p.y), sc = 1.6 + hash(n * 9 + k) * 2.4; if (nn[1] / Math.hypot(nn[0], 1, nn[2]) < 0.7) continue;
      if (Math.abs(Math.abs(t) - E(ss)) < 0.6 + sc * 0.45) continue;   // [gapE] no mat spreading through a guardrail: 0.6 m clear of the rail line past its own radius
      iRows[(n + k) & 1].push([p.x, gy - 0.06, p.z, hash(n * 3 + k) * 6.283, sc, nn[0], nn[1], nn[2], IC[Math.floor(hash(n * 5.3 + k) * IC.length)]]);
    }
  }
  ice.forEach((g, i) => chunked(level, g, iceM, iRows[i], 'coast:iceplant', { sy: 0.5 }));
  level.coastFlora = { cypress: cRows.reduce((m, r) => m + r.length, 0), iceplant: iRows[0].length + iRows[1].length, foam: foam.length };
}

// [cc2] The lighthouse's working light: a rotating first-order Fresnel lens (two bull's-eye panels) throwing two opposed beams.
// Each beam is a truncated cone volume ray-marched in its own fragment shader: the view ray's chord through the cone is solved
// analytically, then 10 jittered samples (TAA smooths them) integrate in-scattered light through the sea haze: a soft radial
// profile (no hard edge), spreading and extinction along the beam, density from drifting 3D noise thickening toward the
// water, and a Henyey-Greenstein phase (forward scattering), so a beam is faint side-on and blazes as it swings toward you.
// The lamp is a camera-facing core glare (bloom does the halo) that flashes when a beam points at the camera. Strength follows
// the map's light: barely there at noon, strong at dusk, full at night. 2 cone draws + 2 small ones; ~10 noise taps a pixel.
const BEAM_VS = /* glsl */`varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const BEAM_FS = /* glsl */`
  uniform vec3 uA, uD, uCol; uniform vec4 uB;   // lamp, beam axis (unit), colour | tan(half angle), lens radius, length, strength
  uniform vec4 uH;                               // time, sea level, haze extinction (1/m), phase g
  uniform float uBlk;                            // [gapE] metres along this beam to the first hill / cliff / tree canopy it hits
  #ifdef FX_STAGE
  uniform sampler2D tFxDepth; uniform vec2 uFxRes;   // [gapE] the scene's linear depth (fx/stage.js): the ray stops at the first surface
  #endif
  varying vec3 vW;
  float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  void main(){
    vec3 ro = cameraPosition, rd = normalize(vW - ro);
    float tn = uB.x, x0 = uB.y / tn, c2 = 1.0 / (1.0 + tn * tn);
    vec3 V = uA - uD * x0, co = ro - V;
    float dd = dot(rd, uD), cd = dot(co, uD);
    float a = dd * dd - c2, b = 2.0 * (dd * cd - dot(rd, co) * c2), c = cd * cd - dot(co, co) * c2;
    // the slab between the lens and the far end
    float s0 = -1e6, s1 = 1e6;
    if (abs(dd) > 1e-5) { float u0 = (x0 - cd) / dd, u1 = (x0 + uB.z - cd) / dd; s0 = min(u0, u1); s1 = max(u0, u1); }
    else if (cd < x0 || cd > x0 + uB.z) discard;
    // inside the cone: f(t) = a t^2 + b t + c >= 0
    float tA, tB, disc = b * b - 4.0 * a * c;
    if (abs(a) < 1e-6) { float tr = -c / b; if (b > 0.0) { tA = max(s0, tr); tB = s1; } else { tA = s0; tB = min(s1, tr); } }
    else {
      if (disc < 0.0) discard;
      float q = sqrt(disc), t1 = (-b - q) / (2.0 * a), t2 = (-b + q) / (2.0 * a); if (t1 > t2) { float tt = t1; t1 = t2; t2 = tt; }
      if (a < 0.0) { tA = max(s0, t1); tB = min(s1, t2); }
      else { float lA = max(s0, t2), lB = s1, kA = s0, kB = min(s1, t1);   // two rays: keep the one inside the slab
        if (lB - lA > kB - kA) { tA = lA; tB = lB; } else { tA = kA; tB = kB; } }
    }
    tA = max(tA, 0.0); tB = min(tB, 3000.0);
    float dSurf = 1e6;
    #ifdef FX_STAGE
    // [gapE] never through terrain, the cliff or trees: the ray ends at the scene depth, read as the mean of the stage depth's
    // 2x2 checkerboard (its texels alternate nearest / farthest), and the light fades out over the last metres before the
    // surface instead of stopping dead there (the hard stop banded where the beam met a hillside)
    { vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); vec2 px = 1.0 / uFxRes, uv = gl_FragCoord.xy * px;
      float zs = 0.25 * (texture2D(tFxDepth, uv + px * vec2(-0.5, -0.5)).x + texture2D(tFxDepth, uv + px * vec2(0.5, -0.5)).x + texture2D(tFxDepth, uv + px * vec2(-0.5, 0.5)).x + texture2D(tFxDepth, uv + px * vec2(0.5, 0.5)).x);
      dSurf = zs / max(dot(rd, fwd), 1e-3); tB = min(tB, dSurf + 2.0); }
    #endif
    if (tB <= tA) discard;
    float N = 16.0, dt = (tB - tA) / N,   /* [gapE] 16 jittered steps (was 10): no step bands at the ends */ j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uH.x * 7.13);
    float g = uH.w, ct = dot(uD, -rd);
    float phase = mix(0.0796, (1.0 - g * g) / (12.566 * pow(1.0 + g * g - 2.0 * g * ct, 1.5)), 0.85);
    float acc = 0.0;
    for (int i = 0; i < 16; i++) {
      float t = tA + (float(i) + j) * dt; vec3 p = ro + rd * t, q3 = p - V;
      float ax = dot(q3, uD), R = ax * tn, r = length(q3 - uD * ax) / R;
      float prof = exp(-2.4 * r * r) * (1.0 - smoothstep(0.7, 1.0, r)) * (1.0 - smoothstep(dSurf - 5.0 - dSurf * 0.03, dSurf + 2.0, t));   // soft core, feathered rim; [gapE] faded into the surface
      float along = ax - x0;
      float I = (uB.y * uB.y + 2.0) / (R * R + 2.0) * 0.55 + 0.45 / (1.0 + along / 55.0);   // spreading + the narrow hot core near the lens
      I *= exp(-along * uH.z) * (1.0 - smoothstep(uB.z * 0.6, uB.z, along)) * (1.0 - smoothstep(uBlk - 20.0 - uBlk * 0.25, uBlk, along));   /* [gapE] dissolves over the last quarter before the hill / canopy it meets: no flat sheet laid across the hillside */   // [gapE] shadowed past what it hits
      vec3 w = p * 0.045 + vec3(uH.x * 0.35, 0.0, uH.x * 0.12);
      float n = vn(w) * 0.62 + vn(w * 2.7 + 3.1) * 0.38;
      float dens = (0.18 + 1.7 * n * n) * (0.55 + 0.9 * exp(-max(p.y - uH.y, 0.0) / 45.0));   // marine haze: patchy, thicker near the water
      acc += dens * prof * I;
    }
    float att = exp(-0.00022 * 0.5 * (tA + tB));                                // the haze between the beam and the eye
    float v = uB.w * acc * dt * phase * att;
    gl_FragColor = vec4(uCol * 5.0 * (1.0 - exp(-v / 5.0)), 1.0);   // in-scatter saturates like optical depth: a glow, never a white-out
  }`;
const CORE_VS = /* glsl */`uniform vec3 uA; uniform float uS; varying vec2 vUv;
  void main(){ vUv = uv * 2.0 - 1.0; vec3 toC = normalize(cameraPosition - uA); vec4 vp = viewMatrix * vec4(uA + toC * 2.6, 1.0);   // in front of the lantern glass
    vp.xy += position.xy * uS; gl_Position = projectionMatrix * vp; }`;
const CORE_FS = /* glsl */`uniform vec3 uCol; uniform vec3 uF; varying vec2 vUv;   // base, flash, flash halo
  void main(){ float r2 = dot(vUv, vUv); if (r2 > 1.0) discard;
    float core = exp(-r2 * 90.0), glow = exp(-r2 * 14.0) * (1.0 - r2), wide = exp(-r2 * 4.0) * (1.0 - r2);
    gl_FragColor = vec4(uCol * (core * (uF.x + uF.y) + glow * (uF.x * 0.12 + uF.y * 0.25) + wide * uF.z), 1.0); }`;
const LENS_FS = /* glsl */`uniform vec3 uCol; uniform vec3 uL; varying vec3 vN; varying vec3 vP; varying vec3 vWN; varying vec3 vWP;   // brightness, panel azimuth, -
  void main(){ float az = atan(vP.z, vP.x), d = min(abs(az), abs(abs(az) - 3.14159));   // the two bull's-eye panels face +-x
    float bull = exp(-pow(d / 0.42, 2.0)) * exp(-pow(vP.y / 0.55, 2.0));
    float rings = 0.55 + 0.45 * sin(sqrt(d * d * 0.7 + vP.y * vP.y) * 46.0);          // concentric prisms on the panels
    float prism = 0.7 + 0.3 * sin(vP.y * 38.0);                                        // horizontal refracting belts round the rest
    vec3 toC = normalize(cameraPosition - vWP);
    float face = pow(max(dot(normalize(vWN), toC), 0.0), 3.0);
    gl_FragColor = vec4(uCol * uL.x * (prism * 0.35 + bull * rings * (0.8 + 4.0 * face)), 1.0); }`;
function beam(level, x, y, z) {
  if (typeof document === 'undefined') return;
  const env = level.def.env || {}, sd = env.sunDir, sEl = sd ? Math.asin(THREE.MathUtils.clamp(sd.y / (sd.length() || 1), -1, 1)) * 180 / Math.PI : 30;
  const dark = level.def.night ? 1 : THREE.MathUtils.smoothstep(25 - sEl, 0, 29);   // 0 by day, ~0.9 at the coast's 1.8 deg sunset, 1 at night
  const seaY = level.def.biome.sea ? level.def.biome.sea.level : -20.6, col = new THREE.Color(1.0, 0.9, 0.72);
  // [gapE] toned down: a lighthouse beam is a faint shaft in the sea haze at dusk, not a searchlight; the lamp a hard bright point
  // that swells when a beam sweeps past the eye, without blowing the bloom out. dark^2: almost nothing by day.
  // [gapE] The user: still too strong on this bright evening map, and it showed through the hill and the trees. Now a vague haze
  // shaft (K 22 -> 1.5), cut off where the scene's depth is (on the FX stage: fx/stage.js), and shadowed beyond the first hill,
  // cliff or tree canopy along its azimuth (a table marched once over the terrain from the lantern, 1 deg steps).
  const d2 = dark * dark, TAN = Math.tan(2.3 * Math.PI / 180), R0 = 0.85, L = 520, K = 1.5 * (0.03 + 0.97 * d2);
  const T = level.terrain, NB = 360, blk = new Float32Array(NB);
  for (let k = 0; k < NB; k++) {
    const th = k / NB * Math.PI * 2, dx = Math.cos(th), dz = -Math.sin(th); let d = L;
    if (T) for (let r = 6; r < L; r += 3) { const px = x + dx * r, pz = z + dz * r, gh = T.height(px, pz), top = gh + (gh > seaY + 2.5 ? 11 : 0); if (top > y - R0 - r * TAN) { d = r; break; }   /* [gapE] the beam's whole lower half: a hill or canopy that reaches into it stops it (was its core only, so a sheet of it slid on over the hillside) */ }
    blk[k] = d;
  }
  const blkAt = (th) => { const f = ((th / (Math.PI * 2)) % 1 + 1) % 1 * NB, i = Math.floor(f) % NB, j = (i + 1) % NB, u = f - Math.floor(f); return blk[i] + (blk[j] - blk[i]) * u; };
  const lamp = new THREE.Vector3(x, y, z);
  const geo = new THREE.CylinderGeometry((R0) * 1.1, (R0 + L * TAN) * 1.1, L, 28, 1, false).translate(0, -L / 2, 0).rotateZ(Math.PI / 2);   // along +x from the lens, slightly outside the analytic cone
  const H = new THREE.Vector4(0, seaY, 0.0016, 0.3), beams = [];   // [gapE] phase g 0.5 -> 0.3: little blaze down the beam
  for (const sgn of [1, -1]) {
    const u = { uA: { value: lamp }, uD: { value: new THREE.Vector3(sgn, 0, 0) }, uCol: { value: col }, uB: { value: new THREE.Vector4(TAN, R0, L, K) }, uH: { value: H }, uBlk: { value: L } };
    const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: BEAM_VS, fragmentShader: BEAM_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, fog: false });
    const m = new THREE.Mesh(geo, mat); m.position.copy(lamp); m.rotation.y = sgn > 0 ? 0 : Math.PI; m.frustumCulled = false; m.renderOrder = 6; m.name = 'coast:beam';
    level.root.add(m); beams.push({ m, u, sgn });
  }
  // the lamp: core glare + flash, and the lens itself (a 1.7 m drum of prisms with the two bull's-eyes, turning with the beams)
  const coreU = { uA: { value: lamp }, uS: { value: 7.5 }, uCol: { value: col }, uF: { value: new THREE.Vector3() } };
  const core = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: coreU, vertexShader: CORE_VS, fragmentShader: CORE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  core.frustumCulled = false; core.renderOrder = 7; core.name = 'coast:lampcore'; level.root.add(core);
  const lensU = { uCol: { value: col }, uL: { value: new THREE.Vector3(2 + 7 * d2, 0, 0) } };
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.7, 32, 8, true), new THREE.ShaderMaterial({ uniforms: lensU, fog: false,
    vertexShader: 'varying vec3 vN; varying vec3 vP; varying vec3 vWN; varying vec3 vWP; void main(){ vP = position; vN = normal; vWN = mat3(modelMatrix) * normal; vWP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: LENS_FS }));
  lens.position.copy(lamp); lens.name = 'coast:lens'; level.root.add(lens);
  const W = 2 * Math.PI / 15, toC = new THREE.Vector3(), cp = new THREE.Vector3();   // one turn in 15 s: a flash every 7.5 s
  // [gapE] on the FX stage (when the pipeline has one) so the rays can read the scene depth; the meshes take themselves off it
  // once the map is unloaded (level.root gone)
  let staged = false;
  const stageUp = () => {
    const st = level.fxStage; if (staged || !st) return; staged = true;
    for (const b of beams) {
      level.root.remove(b.m); st.add(b.m); st.adopt(b.m.material);
      Object.assign(b.m.material, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
      b.m.onBeforeRender = () => { if (!level.root) { b.m.visible = false; queueMicrotask(() => { b.m.removeFromParent(); b.m.material.dispose(); }); } };
    }
  };
  level.updaters.push((dt, t, cam) => {
    stageUp();
    const a = (t || 0) * W, ca = Math.cos(a), sa = Math.sin(a); H.x = t || 0; lens.rotation.y = a;
    if (cam) cp.copy(cam.position); toC.copy(cp).sub(lamp); const dC = toC.length(); toC.divideScalar(dC || 1);
    let flash = 0;
    for (const b of beams) {
      b.m.rotation.y = a + (b.sgn > 0 ? 0 : Math.PI); b.u.uD.value.set(b.sgn * ca, 0, -b.sgn * sa);   // Object3D yaw a turns +x to (cos a, 0, -sin a)
      const ax = toC.dot(b.u.uD.value), bl = blkAt(b.sgn > 0 ? a : a + Math.PI); b.u.uBlk.value = bl;
      if (bl > dC * 0.97) flash += Math.pow(Math.max(ax, 0), 1400) * 1.0 + Math.pow(Math.max(ax, 0), 90) * 0.12;   // no flash from a beam the hill stops short of the eye
      // camera inside this cone: draw its far side, unoccluded, and integrate from the eye
      const along = ax * dC, inside = along > R0 / TAN && along < L && Math.sqrt(Math.max(dC * dC - along * along, 0)) < along * TAN;
      b.m.material.side = inside ? THREE.BackSide : THREE.FrontSide; if (!staged) b.m.material.depthTest = !inside; b.u.uB.value.w = K * (inside ? 0.12 : 1) * (level.beamGain ?? 1);   // [gapE] beamGain: a debug gain (stills of the beam's edges)   // inside the beam: the air round the eye glows, it does not white out
    }
    coreU.uF.value.set(0.6 + 3.4 * d2, flash * 6 * (0.15 + 0.85 * d2), flash * 0.12 * (0.15 + 0.85 * d2));
  });
}

// [gapE] Vista points (maps.js coastVista): where the guardrail stops on the sea side, a paved turnout widens out to 4.8 m
// past the edge of the road over 16 m tapers, its outer edge a low dry-laid stone wall (a retaining wall down to the ground
// on the sea face, a lighter cap stone on top), the Big Sur kind. The car drives on the pad (road.opts.edgeY) and the wall
// holds it (boxes in level.solids, 1.1 m deep, so nothing slips over the drop). A bench facing the sea, an interpretive panel
// (plain drawing and lettering, no logos), a brown VISTA POINT sign at the entrance, and a few fallen boulders below the wall.
function stoneTex() {
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#5d564c'; g.fillRect(0, 0, W, H);                                     // mortar / shadowed joints
  const R = (k) => hash(k * 1.731 + 0.37);
  let y = 0, row = 0;
  while (y < H) {
    const h = 26 + R(row) * 22; let x = -R(row + 50) * 60, k = 0;
    while (x < W) {
      const w = 40 + R(row * 31 + k) * 70, t = R(row * 17 + k * 3);
      const base = [[168, 156, 138], [150, 142, 128], [182, 170, 150], [138, 128, 114], [160, 150, 140]][Math.floor(t * 5)];
      const v = 0.86 + R(row * 7 + k * 11) * 0.22;
      g.fillStyle = `rgb(${base.map((q) => Math.round(q * v)).join(',')})`;
      const r = 5 + R(k + row * 3) * 7; g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, h - 4, r); g.fill();
      for (let d = 0; d < 26; d++) { const px = x + 3 + R(d + k * 7 + row * 13) * (w - 6), py = y + 3 + R(d * 3 + k + row) * (h - 6); g.fillStyle = `rgba(${R(d) < 0.5 ? '60,55,48' : '220,212,196'},${0.10 + R(d * 5 + k) * 0.18})`; g.fillRect(px, py, 2 + R(d * 9) * 5, 1 + R(d * 2) * 3); }   // grain, lichen flecks
      x += w; k++;
    }
    y += h; row++;
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function panelTex(kind) {
  const c = document.createElement('canvas'); c.width = 512; c.height = kind === 'vista' ? 256 : 320; const g = c.getContext('2d');
  if (kind === 'vista') {                                                               // brown recreational guide sign (MUTCD D-series style)
    g.fillStyle = '#5a3b22'; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#efe9dc'; g.lineWidth = 10; g.beginPath(); g.roundRect(14, 14, 484, 228, 18); g.stroke();
    g.fillStyle = '#efe9dc'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 92px "Arial Narrow", Arial, sans-serif'; g.fillText('VISTA', 256, 86); g.fillText('POINT', 256, 180);
  } else {                                                                              // interpretive panel: a drawn coastline, headings, body lines
    g.fillStyle = '#3d3326'; g.fillRect(0, 0, 512, 320); g.fillStyle = '#e9e1cf'; g.fillRect(10, 10, 492, 300);
    g.fillStyle = '#2d4a5a'; g.font = 'bold 30px Georgia, serif'; g.textBaseline = 'top'; g.fillText('THE SUNSET COAST', 28, 24);
    g.fillStyle = '#9fc0cc'; g.fillRect(28, 70, 236, 210);                                 // the sea, the headlands, a lighthouse dot, a whale
    g.fillStyle = '#c9b48a'; g.beginPath(); g.moveTo(264, 70); g.lineTo(200, 70); g.bezierCurveTo(170, 110, 220, 130, 180, 170); g.bezierCurveTo(150, 210, 210, 240, 190, 280); g.lineTo(264, 280); g.fill();
    g.fillStyle = '#a03a2c'; g.beginPath(); g.arc(176, 168, 5, 0, 6.283); g.fill();
    g.fillStyle = '#3e5866'; g.beginPath(); g.ellipse(90, 200, 26, 9, -0.2, 0, 6.283); g.fill(); g.beginPath(); g.moveTo(64, 204); g.lineTo(50, 194); g.lineTo(52, 212); g.fill();
    g.fillStyle = '#4a4034'; for (let i = 0; i < 11; i++) g.fillRect(284, 76 + i * 19, 196 - (i % 4 === 3 ? 70 : (i * 37) % 30), 6);   // the text, too small to read from the road
    g.font = 'bold 15px Georgia, serif'; g.fillStyle = '#2d4a5a'; g.fillText('Gray whales pass here', 284, 290 - 2);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function vistas(level, A, rocks, onVista) {
  const tr = level.track, road = level.road, T = level.terrain; if (typeof document === 'undefined' || !road) return;
  const list = (tr.tags || []).filter((g) => g.tag === 'vista'); if (!list.length) return;
  const V = COAST_VISTA, P = (s, t) => { const h = tr.heading(s); return { x: tr.x(s) - Math.cos(h) * t, z: tr.z(s) + Math.sin(h) * t, h }; };
  const ground = (x, z) => (T ? T.height(x, z) : -1e3), sf = {};
  const edgeY = (s) => { const rw = tr.val('rw', s), p = P(s, -(rw - 0.05)); return road.surface(p.x, p.z, s, sf).y; };
  const padY = (s, d) => edgeY(s) - 0.012 * d + 0.03;                                    // a 1.2 % cross fall to the wall (drainage)
  // the car's ground on the pad (road.surface asks for anything past the paved edge); the land side and elsewhere: as before
  const prevEdge = road.opts.edgeY;
  road.opts.edgeY = (s, d, yRoad, trk, Tr, x, z) => {
    const W = coastVista(s, trk);
    if (W > 0) { const h = trk.heading(s), t = -(x - trk.x(s)) * Math.cos(h) + (z - trk.z(s)) * Math.sin(h); if (t < 0 && d < W + 0.7) return yRoad - 0.012 * d + 0.03; }
    return prevEdge ? prevEdge(s, d, yRoad, trk, Tr, x, z) : null;
  };
  const pad = { pos: [], uv: [], col: [], idx: [] }, wall = { pos: [], uv: [], col: [], idx: [] }, boxes = [], props = [];
  const CAP = [1.08, 1.05, 1.0], BODY = [1, 1, 1], WH = 0.62, TH = 0.5;
  const quadStrip = (M, a, b, n) => { for (let k = 0; k < n; k++) { const i0 = a + k, j0 = b + k; M.idx.push(i0, j0, i0 + 1, i0 + 1, j0, j0 + 1); } };
  for (const g of list) {
    const c = (g.s0 + g.s1) / 2, half = Math.min(V.half, (g.s1 - g.s0) / 2 - 4), sA = c - half, sB = c + half, n = Math.ceil((sB - sA) / 1.0);
    let prevPad = -1, prevWall = -1, run = 0;
    for (let k = 0; k <= n; k++) {
      const s = sA + (sB - sA) * k / n, W = Math.max(V.rail, coastVista(s, tr) || V.rail), rw = tr.val('rw', s);
      // pad: paved edge to under the wall, 3 points across
      const pb = pad.pos.length / 3;
      for (const d of [-0.04, W * 0.5, W + 0.12]) { const p = P(s, -(rw + d)), y = padY(s, Math.max(d, 0)); pad.pos.push(p.x, y, p.z); pad.uv.push(d / 3.2, s / 3.2); const dusty = d > W - 0.9 ? 1.08 : 1; pad.col.push(0.96 * dusty, 0.95 * dusty, 0.93 * dusty); }
      if (prevPad >= 0) for (let q = 0; q < 2; q++) { const a0 = prevPad + q, b0 = pb + q; pad.idx.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1); }
      prevPad = pb;
      // wall: inner face (foot, cap line, top), top, outer face (top, cap line, foot under the ground), each its own vertices
      const pi = P(s, -(rw + W)), po = P(s, -(rw + W + TH)), y0 = padY(s, W), yt = y0 + WH, yg = Math.min(ground(po.x, po.z), y0) - 0.6, wb = wall.pos.length / 3;
      const vtx = (p, y, u, v, cc) => { wall.pos.push(p.x, y, p.z); wall.uv.push(u, v); wall.col.push(...cc); };
      vtx(pi, y0 - 0.06, run, 0, BODY); vtx(pi, yt - 0.1, run, WH - 0.1, BODY); vtx(pi, yt - 0.1, run, 0, CAP); vtx(pi, yt, run, 0.1, CAP);
      vtx(pi, yt, run, 0, CAP); vtx(po, yt, run, TH, CAP);
      vtx(po, yt, run, 0.1, CAP); vtx(po, yt - 0.1, run, 0, CAP); vtx(po, yt - 0.1, run, WH - 0.1, BODY); vtx(po, yg, run, yt - yg, BODY);
      if (prevWall >= 0) { quadStrip(wall, prevWall, wb, 1); quadStrip(wall, prevWall + 2, wb + 2, 1); quadStrip(wall, prevWall + 4, wb + 4, 1); quadStrip(wall, prevWall + 6, wb + 6, 1); quadStrip(wall, prevWall + 8, wb + 8, 1); }
      if (k === 0 || k === n) {                                                          // end of the wall: a face across it
        const e = wall.pos.length / 3; vtx(pi, y0 - 0.06, 0, 0, BODY); vtx(pi, yt, 0, WH, CAP); vtx(po, yg, TH, 0, BODY); vtx(po, yt, TH, WH, CAP);
        if (k === 0) wall.idx.push(e, e + 2, e + 1, e + 1, e + 2, e + 3); else wall.idx.push(e, e + 1, e + 2, e + 1, e + 3, e + 2);
      }
      prevWall = wb;
      if (k < n) { const s2 = sA + (sB - sA) * (k + 1) / n, W2 = Math.max(V.rail, coastVista(s2, tr) || V.rail), q2 = P(s2, -(tr.val('rw', s2) + W2)); run += Math.hypot(q2.x - pi.x, q2.z - pi.z); }
    }
    // collision: the wall as boxes every ~2 m, 1.1 m deep from its inner face (the drop is behind it)
    for (let s = sA; s < sB - 0.5; s += 2) {
      const s2 = Math.min(sB, s + 2), W1 = Math.max(V.rail, coastVista(s, tr) || V.rail), W2 = Math.max(V.rail, coastVista(s2, tr) || V.rail);
      const a = P(s, -(tr.val('rw', s) + W1)), b = P(s2, -(tr.val('rw', s2) + W2)), dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
      const ox = -dz / L, oz = dx / L, mid = P((s + s2) / 2, -(tr.val('rw', (s + s2) / 2) + 1)), out = (mid.x - (a.x + b.x) / 2) * ox + (mid.z - (a.z + b.z) / 2) * oz > 0 ? -1 : 1;   // outward = away from the road
      level.solids.push({ x: (a.x + b.x) / 2 + ox * out * 0.55, z: (a.z + b.z) / 2 + oz * out * 0.55, hx: L / 2 + 0.12, hz: 0.55, yaw: Math.atan2(-dz, dx), vista: true });
    }
    // bench (concrete feet, timber seat and back) facing the sea, near the middle, its back to the road
    { const s = c - 5, W = coastVista(s, tr), rw = tr.val('rw', s), p = P(s, -(rw + W - 0.85)), y = padY(s, W - 0.85), h = p.h, rx = -Math.cos(h), rz = Math.sin(h);   // rx, rz: toward the road
      for (const dz of [-0.75, 0.75]) { const q = { x: p.x + Math.sin(h) * dz, z: p.z + Math.cos(h) * dz }; boxes.push([q.x, y + 0.22, q.z, 0.42, 0.44, 0.12, h, 0x9a958c]); }
      boxes.push([p.x, y + 0.46, p.z, 0.44, 0.05, 1.9, h, 0x7a5c40]);
      boxes.push([p.x + rx * 0.22, y + 0.78, p.z + rz * 0.22, 0.05, 0.3, 1.9, h, 0x6f5238]);
      for (const dz of [-0.75, 0.75]) { const q = { x: p.x + Math.sin(h) * dz + rx * 0.22, z: p.z + Math.cos(h) * dz + rz * 0.22 }; boxes.push([q.x, y + 0.6, q.z, 0.06, 0.32, 0.08, h, 0x5a4a3a]); }
      level.solids.push({ x: p.x, z: p.z, hx: 0.26, hz: 1.0, yaw: h, vista: true });
    }
    // interpretive panel on two posts, tilted toward a reader standing on the pad, and the VISTA POINT sign at the entrance
    { const s = c + 9, W = coastVista(s, tr), rw = tr.val('rw', s), p = P(s, -(rw + W - 0.55)), y = padY(s, W - 0.55), h = p.h;
      for (const dz of [-0.55, 0.55]) { const q = { x: p.x + Math.sin(h) * dz, z: p.z + Math.cos(h) * dz }; boxes.push([q.x, y + 0.45, q.z, 0.09, 0.9, 0.09, h, 0x4a3a2a]); }
      props.push({ kind: 'panel', x: p.x, y: y + 0.98, z: p.z, yaw: h - Math.PI / 2, w: 1.4, ht: 0.875, tilt: 0.6 });   // faces the road side, leaning back
      level.solids.push({ x: p.x, z: p.z, hx: 0.12, hz: 0.65, yaw: h, vista: true }); }
    { const s = sA + V.taper * 0.75, W = coastVista(s, tr), rw = tr.val('rw', s), p = P(s, -(rw + W - 0.45)), y = padY(s, W - 0.45), h = p.h;
      boxes.push([p.x, y + 1.0, p.z, 0.09, 2.0, 0.09, h, 0x7a6a58]);
      props.push({ kind: 'vista', x: p.x - Math.sin(h) * 0.05, y: y + 1.72, z: p.z - Math.cos(h) * 0.05, yaw: h + Math.PI, w: 0.9, ht: 0.45, tilt: 0 });   // faces the oncoming car
      level.solids.push({ x: p.x, z: p.z, r: 0.07, breakaway: true, sign: true }); }
    // fallen blocks below the wall on the bluff (they take the tide-line rock material, dry up here)
    for (let k = 0; k < 4; k++) { const s = c + (k - 1.5) * 15 + (hash(k + c) - 0.5) * 6, W = coastVista(s, tr), p = P(s, -(tr.val('rw', s) + W + TH + 0.9 + hash(k * 3 + c) * 1.6)); const gy = ground(p.x, p.z); if (gy > padY(s, W) - 0.3) continue; rocks.push([p.x, gy - 0.25, p.z, hash(k * 7) * 6.28, 0.45 + hash(k * 5 + c) * 0.5, null, s]); }
  }
  // meshes
  const mk = (M, mat, name) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(M.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(M.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(M.col, 3)); g.setIndex(M.idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = name !== 'coast:vistaPad'; m.receiveShadow = true; level.root.add(m); return m;
  };
  const at = road.opts.tex && road.opts.tex.asphalt;
  const padMat = new THREE.MeshStandardMaterial({ color: 0xc9c4bb, roughness: 1, metalness: 0, vertexColors: true, map: at ? at.map : null, normalMap: at ? at.normalMap : null, roughnessMap: at && at.armMap ? at.armMap : null, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, side: THREE.DoubleSide });
  mk(pad, padMat, 'coast:vistaPad');
  const st = stoneTex(), stoneMat = new THREE.MeshStandardMaterial({ map: st, bumpMap: st, bumpScale: 2.2, roughness: 0.92, metalness: 0, vertexColors: true, side: THREE.DoubleSide });
  st.repeat.set(0.5, 1);   // the canvas is 2 m x 1 m of wall
  mk(wall, stoneMat, 'coast:vistaWall');
  boxesMesh(level, boxes, { name: 'coast:vistaKit', roughness: 0.8, metalness: 0 });
  for (const q of props) {
    const tex = panelTex(q.kind), m = new THREE.Mesh(new THREE.PlaneGeometry(q.w, q.ht), new THREE.MeshStandardMaterial({ map: tex, roughness: q.kind === 'vista' ? 0.55 : 0.7, metalness: 0, side: THREE.DoubleSide }));
    m.position.set(q.x, q.y, q.z); m.rotateY(q.yaw); m.rotateX(-q.tilt); m.castShadow = true; m.receiveShadow = true; m.name = 'coast:vistaPanel'; level.root.add(m);
  }
  // and the planting from the roadside pass that stood where the pad is now
  if (level.scatter && level.scatter.cull) level.vistaCulled = level.scatter.cull(/^(grass|cut|prop:(?!utility|lamp))/, onVista);
  level.vistas = list.length;
}

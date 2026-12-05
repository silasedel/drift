// [outback] MOUNT KOORA CIRCUIT: the venue (shared circuit furniture, dress_circuit.js) with the map's own boards instead of
// sponsor banners, plus the Australian ground cover the generic planting (dress.js NATURE.outback) does not do.
import * as THREE from 'three';
import { dressCircuit } from './dress_circuit.js';
import { outbackTop } from './maps_outback.js';
import { farMountains } from './far_scenery.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NAT } from '../run/scatter.js';   // [gum] the foliage wind clock (koalas ride their tree's sway)

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

// trackside boards: the circuit's name and plain safety boards, painted on canvas (no brands)
function boards() {
  const mk = (bg, fg, lines, stripe) => {
    const [c, g] = cv(1024, 342); g.fillStyle = bg; g.fillRect(0, 0, 1024, 342);
    if (stripe) { g.fillStyle = stripe; g.fillRect(0, 300, 1024, 42); g.fillRect(0, 0, 1024, 18); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach(([txt, size, y, w = 900]) => { g.font = `900 ${size}px Arial, Helvetica, sans-serif`; g.fillText(txt, 512, y, w); });
    // faded vinyl grain, a little red dust toward the foot
    const im = g.getImageData(0, 0, 1024, 342), d = im.data; let sd = 7;
    for (let i = 0; i < d.length; i += 4) { sd = (sd * 16807) % 2147483647; const n = (sd / 2147483647 - 0.5) * 14, y = (i >> 2) / 1024, dust = Math.max(0, (y - 250) / 92) * 26; d[i] += n + dust * 0.9; d[i + 1] += n + dust * 0.6; d[i + 2] += n + dust * 0.3; }
    g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.62, metalness: 0 });
  };
  return [
    mk('#1f3b2c', '#f3efe4', [['MOUNT KOORA', 150, 150]], '#c8a04a'),
    mk('#f1ede2', '#1d2a22', [['KOORA', 170, 160]], '#b8472a'),
    mk('#b8472a', '#fbf3e6', [['MOUNT KOORA CIRCUIT', 104, 160]], null),
    mk('#14171a', '#f2c417', [['SLOW', 190, 160]], '#f2c417'),
    mk('#1f3b2c', '#f3efe4', [['MOUNTAIN', 120, 112], ['CIRCUIT', 120, 232]], null),
    mk('#f1ede2', '#b8472a', [['SPECTATORS', 96, 112], ['KEEP BEHIND FENCE', 70, 230]], '#1d2a22'),
  ];
}

// planting keep-out (dress.js NATURE.outback.avoid): the pit straight's paddock, pit building and grandstand (both sides, 95 m
// out, 380 m either side of the line) stay clear of trees, bushes and long grass
const _q = {};
export function outbackAvoid(level, x, z) {
  const tr = level.track, r = level.road; if (!r) return false;
  const q = tr.project(x, z, -1, _q); if (q.d > 95) return false;
  const L = tr.lapLength, d = ((((q.s - r.sLine) % L) + L) % L), dd = Math.min(d, L - d);
  return dd < 380;
}

// [gum] The eucalypts (tools/env/scripts/bl_gum_trees2.py, textures build_gum_tex.py from the owner's two ChatGPT images) in
// place of the old painted-card gums (gum_a-c, gum_dead). Six forms at their real size (young 11 m, mature 21 m, tall emergent
// 32 m, twin-trunk 20 m, leaning 18 m, dead stag 18 m), each with a mid LOD (gum2_*_mid: no twigs, fewer sides, about half the
// sprays at 1.4x) between the full mesh (within nearMesh m) and the baked impostor. Same stands and the same random draws as
// before (the old names map onto the new mixes), so every other prop on the map stays where it was. Spread into NATURE.outback.
export function gumNature(base) {
  // [gum] v2: a mature forest (the key art: big gums framing the track) - mostly mature and tall gums, broad twin / leaning ones in
  // the hollows, young regrowth only as an understorey share; no tree of a mature form below 70 % of its size (same draws)
  const ts = base.treeScale, MAX = { gum2_tall: 1.12, gum2_mature: 1.45, gum2_twin: 1.4, gum2_lean: 1.3, gum2_stag: 1.3, gum2_young: 1.6 };
  const MIN = { gum2_tall: 0.72, gum2_mature: 0.7, gum2_twin: 0.7, gum2_lean: 0.7, gum2_stag: 0.6 };
  return {
    stands: [[-0.25, [['gum2_twin', 1.4], ['gum2_lean', 1.0], ['gum2_mature', 1.2], ['gum2_tall', 0.5]]],      // broad, spreading gums low down and in the hollows
      [0.3, [['gum2_mature', 2.4], ['gum2_tall', 1.4], ['gum2_twin', 0.8], ['gum2_lean', 0.6], ['gum2_young', 0.6]]],
      [9, [['gum2_mature', 1.8], ['gum2_young', 1.0], ['gum2_tall', 0.6]]]],                                       // the upper slopes: some regrowth
    spacing: { gum2_young: 2.4, gum2_mature: 3.8, gum2_tall: 5.0, gum2_twin: 4.6, gum2_lean: 3.8, gum2_stag: 3.0 },
    leafTint: { gum2_young: [0.99, 1.05, 1.08], gum2_mature: [0.97, 1.04, 1.08], gum2_tall: [0.95, 1.03, 1.08], gum2_twin: [0.97, 1.04, 1.07], gum2_lean: [0.98, 1.04, 1.07] },   // the atlas is blue-grey-green already; the late sun warms it
    stag: { name: 'gum2_stag', rate: 0.035 },                                                                     // half as many dead stags
    treeScale: (r, name) => Math.max(MIN[name] || 0, Math.min(ts(r, name), MAX[name] || 1.5)),                    // same draws
    trunkR: { gum2_young: 0.18, gum2_mature: 0.46, gum2_tall: 0.65, gum2_twin: 0.52, gum2_lean: 0.41, gum2_stag: 0.34 },   // trunk radius at bumper height (gum2_report.json trunkR: the colliders)
    midLod: '_mid', nearMesh: 45, heavyAt: 1e9,                                                                   // the mid LOD carries the range, not the heavy-tree cut
  };
}

export async function dressOutback(level, A, put, at, rng, ctx = {}) {
  const tr = level.track, T = level.terrain, top = (s) => outbackTop(s, tr) > 0.02, clearance = ctx.clearance || (() => Infinity), railOff = ctx.railOff ?? 6;
  const stats = await dressCircuit(level, A, put, at, rng, { ...ctx, banners: boards(), skip: top });
  const out = level.natOutback = { circuit: stats, outcrops: 0, boulders: 0, logs: 0 };
  // ---- the plain to the horizon, low worn ranges far out (flat-topped, red-ochre, blue with distance), a clear view south
  out.far = farMountains(level, { r1: 16000, inner: 0.95, foot: 4, peak: 420, tree: 1e5, snow: 1e9, air: 5200, airMax: 0.8, mistTop: 40, seed: 7.1,
    forest: 0x6e5a3c, forest2: 0x7d6a44, meadow: 0x8c7448, rock: 0x7a4632, rock2: 0x5e3a2c, clear: [[0.9, 2.3, 0.85]],
    rect: true, fog: 1, mottle: [0x34361e, 0x7a3e26, 110] });   // [bgv2] from the ground's own edge (the clamped edge rows drew a striped plain), in the map's air, scrub and red earth in patches
  // ---- sandstone: jointed outcrops on the steep ground of the mountain (the scanned 20 m stack, laid along the contour and
  // sunk into the slope), boulder fields below them, slabs; fallen gum limbs on the gentler ground. All beyond the barriers.
  const n = new THREE.Vector3(), b = tr.bounds, ox = b.minX - 300, oz = b.minZ - 300, sx = b.maxX - b.minX + 600, sz = b.maxZ - b.minZ + 600;
  const SAND = [1.0, 0.88, 0.76], spots = [], _p = {}, sOf = (x, z) => tr.project(x, z, -1, _p).s;   // scatter chunk: the nearest point of the course
  for (let k = 0; k < 9000 && out.outcrops < 46; k++) {
    const x = ox + rng.next() * sx, z = oz + rng.next() * sz; T.normal(x, z, n, 6);
    if (n.y > 0.86 || n.y < 0.5 || clearance(x, z, 60) < railOff + 9) continue;
    const y = T.height(x, z); if (y < 70) continue;
    const yaw = Math.atan2(n.x, n.z) + Math.PI / 2 + (rng.next() - 0.5) * 0.5, sc = 0.55 + rng.next() * 0.7;
    if (spots.some((p) => Math.hypot(p.x - x, p.z - z) < 26 * sc + 10)) continue;
    if (await put('koora_outcrop', sOf(x, z), x, z, yaw, sc, { y, sink: 1.6 * sc + 0.8, rgb: SAND, tint: 0.85 + rng.next() * 0.25, range: 1e7, back: 1e7, dist: [0, 2400], sy: 0.8 + rng.next() * 0.5, clear: railOff + 6 })) { spots.push({ x, z }); out.outcrops++; }
  }
  for (const p of spots) for (let j = 0; j < 5; j++) {                                                             // rubble and boulders below each outcrop
    const a = rng.next() * 6.283, d = 8 + rng.next() * 26, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; T.normal(x, z, n, 3); if (n.y < 0.6) continue;
    const big = rng.next() < 0.45, sc = big ? 0.7 + rng.next() * 1.1 : 0.6 + rng.next() * 0.9;
    if (await put(big ? 'koora_boulder' : 'koora_slab', sOf(x, z), x, z, rng.next() * 6.283, sc, { sink: 0.3 * sc, rgb: SAND, tint: 0.8 + rng.next() * 0.3, range: 700, dist: [0, 420], cast: sc > 1.1, clear: railOff + 2 })) out.boulders++;
  }
  for (let k = 0; k < 4000 && out.boulders < 300; k++) {                                                            // loose boulders over the slopes and the plain
    const x = ox + rng.next() * sx, z = oz + rng.next() * sz; T.normal(x, z, n, 3); if (n.y < 0.7 || rng.next() < 0.4) continue;
    const sc = 0.4 + rng.next() * 0.9;
    if (await put(rng.next() < 0.5 ? 'koora_boulder' : 'koora_slab', sOf(x, z), x, z, rng.next() * 6.283, sc, { sink: 0.3 * sc, rgb: SAND, tint: 0.75 + rng.next() * 0.3, range: 500, dist: [0, 320], cast: sc > 1.0, clear: railOff + 2.5 })) out.boulders++;
  }
  for (let k = 0; k < 3000 && out.logs < 90; k++) {                                                                // fallen gum limbs, bleached
    const x = ox + rng.next() * sx, z = oz + rng.next() * sz; T.normal(x, z, n, 3); if (n.y < 0.85) continue;
    const sc = 0.7 + rng.next() * 0.7;
    if (await put('koora_log', sOf(x, z), x, z, rng.next() * 6.283, sc, { sink: 0.12 * sc, tint: 1.05 + rng.next() * 0.2, rgb: [1.1, 1.06, 1.0], range: 400, dist: [0, 260], cast: false, clear: railOff + 3 })) out.logs++;
  }
  // ---- the top: gums crowd the walls (the forest pass keeps 13 m off every edge): a line of trees 3-9 m behind the close
  // walls on both sides, trunks behind the catch fence, crowns over it. [gum] Planted like the forest (full mesh, mid LOD,
  // impostor); nothing the car can reach (the wall is the edge).
  out.topTrees = 0; const topRecs = [];   // [gum] (koalas)
  const L = tr.lapLength, s0 = tr.s0, ro = (s) => (level.road.ro ? level.road.ro[Math.round(s / tr.ds)] : railOff);
  for (let s = s0; s < s0 + L; s += 7 + rng.next() * 9) {
    if (outbackTop(s, tr) < 0.9) continue;
    for (const sd of [-1, 1]) {
      if (rng.next() < 0.45) continue;
      const t = sd * (tr.val('rw', s) + ro(s) + 3 + rng.next() * 6), p = at(s, t);
      if (clearance(p.x, p.z, 30) < ro(s) + 2.6) continue;
      T.normal(p.x, p.z, n, 3); if (n.y < 0.6) continue;
      const u = rng.next(), name = u < 0.42 ? 'gum2_mature' : u < 0.68 ? 'gum2_tall' : u < 0.84 ? 'gum2_twin' : 'gum2_young', sc = 0.72 + rng.next() * 0.4;   // [gum] v2: big gums frame the top (same draws; were gum_a / gum_c)
      const yaw = rng.next() * 6.283, tv = 0.85 + rng.next() * 0.25, sy = 0.9 + rng.next() * 0.2;   // the same draws in the same order
      // [gum] through the forest's own hand-over (full mesh, mid LOD, impostor; wind and fades), else as a plain prop
      if (level.natPlant ? await level.natPlant({ name, ss: s, x: p.x, z: p.z, yaw, sc, tv, sy, clear: ro(s) + 2.5 })
        : await put(name, s, p.x, p.z, yaw, sc, { sink: 0.25 * sc, tint: tv, sy, range: 1e7, back: 1e7, dist: [0, 340], clear: ro(s) + 2.5, maxInst: 400 })) { out.topTrees++; topRecs.push({ name, ss: s, x: p.x, y: T.height(p.x, p.z), z: p.z, yaw, sc, sy, rot: null }); }
    }
  }
  // ---- spinifex: low hummocks of spiky grass in loose colonies on the open, stony ground near the track (the generic grass
  // pass does the tufts). The dry shrub cards, flattened and graded to spinifex's olive-gold.
  out.spinifex = 0;
  for (let s = s0; s < s0 + L && out.spinifex < 900; s += 3.2) for (const sd of [-1, 1]) {
    const col = Math.sin(s * 0.011 + sd * 2.1) + Math.sin(s * 0.037 + 1.3) * 0.6; if (col < 0.35 || rng.next() < 0.45) continue;   // colonies, bare between
    const t = sd * (tr.val('rw', s) + ro(s) + 4 + Math.pow(rng.next(), 1.4) * 60), p = at(s, t);
    T.normal(p.x, p.z, n, 2); if (n.y < 0.8) continue;
    const sc = 0.8 + rng.next() * 0.9;
    if (await put('bush_dry', s, p.x, p.z, rng.next() * 6.283, sc, { sink: 0.08, sy: 0.42 + rng.next() * 0.2, rgb: [0.9, 0.88, 0.66], tint: 0.85 + rng.next() * 0.3, range: 500, dist: [0, 240], cast: false, clear: ro(s) + 3 })) out.spinifex++;
  }
  // ---- campers on the mountain: the race-weekend camps in the flat clearings below and behind the top section (parked
  // cars, dome tents, a gazebo), well back from the fence
  out.camps = 0;
  const campAt = [], tentG = [], CAN = [0x2f6f9e, 0xd9a43a, 0x4f7f3b, 0xc8462e, 0xe6e2d6, 0x3d4d6a];
  const CARS = ['car_suv', 'car_van', 'car_sedan', 'car_hatch'], carRgb = [[0.92, 0.92, 0.9], [0.5, 0.15, 0.12], [0.2, 0.22, 0.25], [0.75, 0.72, 0.65], [0.25, 0.32, 0.45]];
  for (let k = 0; k < 5000 && out.camps < 7; k++) {
    const x = ox + rng.next() * sx, z = oz + rng.next() * sz, y = T.height(x, z); if (y < 110) continue;
    const cl = clearance(x, z, 120); if (cl < 22 || cl > 110) continue;
    let flat = true; for (const [dx, dz] of [[-14, 0], [14, 0], [0, -14], [0, 14]]) { T.normal(x + dx, z + dz, n, 4); if (n.y < 0.95) flat = false; } if (!flat) continue;
    const sC = sOf(x, z), yaw0 = rng.next() * 6.283; out.camps++; campAt.push({ x, z, yaw0 });   // [gum]
    for (let c = 0; c < 2 + Math.floor(rng.next() * 2); c++) {
      const a = yaw0 + c * 0.9, d = 4 + c * 5.5, cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
      await put(CARS[Math.floor(rng.next() * CARS.length)], sC, cx, cz, a + Math.PI / 2 + (rng.next() - 0.5) * 0.4, 1, { rgb: carRgb[Math.floor(rng.next() * carRgb.length)], range: 900, dist: [0, 450], clear: 20 });
    }
    for (let tn = 0; tn < 3 + Math.floor(rng.next() * 4); tn++) {
      const a = yaw0 + Math.PI + (rng.next() - 0.5) * 2.2, d = 6 + rng.next() * 9, tx = x + Math.cos(a) * d, tz = z + Math.sin(a) * d, r = 1.1 + rng.next() * 0.8;
      tentG.push({ x: tx, y: T.height(tx, tz), z: tz, r, c: CAN[Math.floor(rng.next() * CAN.length)] });
    }
  }
  if (tentG.length) {   // dome tents: one merged mesh, coloured per vertex
    const geos = tentG.map((t) => { const g = new THREE.SphereGeometry(t.r, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, 0.72, 1.35); g.rotateY(rng.next() * 3.14); g.translate(t.x, t.y - 0.05, t.z);
      const c = new THREE.Color(t.c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { const f = 0.85 + 0.15 * (g.attributes.position.array[i + 1] - t.y) / t.r; a[i] = c.r * f; a[i + 1] = c.g * f; a[i + 2] = c.b * f; }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; });
    const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 }));
    m.castShadow = true; m.receiveShadow = true; m.name = 'outback:tents'; level.root.add(m); out.tents = tentG.length;
  }
  try { out.koalas = await koalas(level, A, topRecs, campAt); } catch (e) { console.warn('[gum] koalas', e); }
  try { out.footbridge = footbridge(level, ctx); } catch (e) { console.warn('[artd] footbridge', e); }
  return out;
}

// [gum] Koalas (the user's ask: "have some of those on the Australian map"): up to seven in the gums beside the road, where a driver
// can spot them - sitting in the first fork or holding onto the trunk 2.5-4.5 m up, turned toward the road - and one sitting by a
// camp. Up in the trees, out of reach: no colliders. Each rides its tree's wind sway (the bark shader's formula, scatter.js
// natInject, so it stays on the trunk). One shared geometry and material, no shadow casting (8 small draws at most).
async function koalas(level, A, topRecs, camps) {
  const parts = await A.loadPropMeshes('koala'); if (!parts.length) return 0;
  const tr = level.track, T = level.terrain, P = [];
  let sd = 2741; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);   // own sequence: the map's rng is left alone
  const ok = (r) => /gum2_(mature|twin|lean|tall)/.test(r.name) && A.propInfo(r.name) && A.propInfo(r.name).trunk;
  const pool = [...topRecs.filter(ok).map((r) => ({ ...r, cr: 12 })), ...(level.natTrees || []).filter((r) => ok(r) && r.cr > 11 && r.cr < 32 && r.sc > 0.7)];
  pool.sort((a, b) => a.ss - b.ss);
  const L = tr.lapLength || tr.length, picked = [];
  for (const r of pool) if (picked.length < 7 && !picked.some((q) => Math.abs(q.ss - r.ss) < L / 9) && rnd() < 0.35) picked.push(r);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), _p = {};
  for (const r of picked) {
    const tk = A.propInfo(r.name).trunk, sink = 0.25 * r.sc;
    q.setFromAxisAngle(up, r.yaw); if (r.rot) q.multiply(r.rot);
    m4.compose(new THREE.Vector3(r.x, r.y - sink, r.z), q, new THREE.Vector3(r.sc, r.sc * r.sy, r.sc));
    const pr = tr.project(r.x, r.z, -1, _p), road = new THREE.Vector3(tr.x(pr.s) - r.x, 0, tr.z(pr.s) - r.z).normalize();
    let pos, face, lh;
    if (rnd() < 0.55) {   // in the first fork, facing the road
      const f = tk[tk.length - 1]; lh = f[1]; pos = v.set(f[0], f[1], f[2]).applyMatrix4(m4).clone().addScaledVector(road, f[3] * r.sc * 1.4 + 0.08); pos.y -= 0.05; face = road.clone();
    } else {              // holding onto the trunk, side-on to the road
      const h = (2.5 + rnd() * 2) / (r.sc * r.sy); let k = 1; while (k < tk.length - 1 && tk[k][1] < h) k++;
      const a = tk[k - 1], b = tk[k], t = Math.min(1, Math.max(0, (h - a[1]) / Math.max(0.01, b[1] - a[1]))), rad = (a[3] + (b[3] - a[3]) * t) * r.sc;
      lh = h; const c = v.set(a[0] + (b[0] - a[0]) * t, h, a[2] + (b[2] - a[2]) * t).applyMatrix4(m4).clone();
      const side = road.clone().applyAxisAngle(up, (rnd() < 0.5 ? 1 : -1) * 1.0); pos = c.addScaledVector(side, rad + 0.1); pos.y -= 0.3; face = side.clone().negate();
    }
    P.push({ pos, yaw: Math.atan2(face.x, face.z), o: new THREE.Vector3(r.x, 0, r.z), m: m4.clone(), lh, s: 0.9 + rnd() * 0.2, name: r.name });
  }
  if (camps.length) {   // one sitting up on the ground at the edge of a camp
    const c = camps[0], a = c.yaw0 + 2.4, x = c.x + Math.cos(a) * 13, z = c.z + Math.sin(a) * 13;
    P.push({ pos: new THREE.Vector3(x, T.height(x, z) - 0.03, z), yaw: c.yaw0 + Math.PI, o: null, s: 1, name: 'ground' });
  }
  const g = new THREE.Group(); g.name = 'outback:koalas';
  for (const k of P) {
    for (const p of parts) {
      const mesh = new THREE.Mesh(p.geometry, p.material); mesh.name = 'outback:koala'; mesh.castShadow = false; mesh.receiveShadow = true;
      mesh.position.copy(k.pos); mesh.rotation.y = k.yaw; mesh.scale.setScalar(k.s); mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      if (k.o) {   // the bark shader's sway at this height (an object-space offset through the tree's instance matrix)
        const base = k.pos.clone(), off = new THREE.Vector3(), e = k.m.elements, ph = k.o.x * 0.21 + k.o.z * 0.17, hh = Math.min((k.lh / 12) ** 2, 2.5) * 0.2;
        mesh.onBeforeRender = () => {
          const t = NAT.uNatTime.value, G = Math.sin(t * 1.15 + ph) * 0.55 + Math.sin(t * 2.7 + ph * 1.9) * 0.3 + 0.35, ox = 0.82 * G * hh, oz = 0.48 * G * hh;
          off.set(e[0] * ox + e[8] * oz, e[1] * ox + e[9] * oz, e[2] * ox + e[10] * oz);
          mesh.position.copy(base).add(off); mesh.updateMatrix(); mesh.matrixWorld.multiplyMatrices(g.matrixWorld, mesh.matrix);
        };
      }
      g.add(mesh);
    }
  }
  level.root.add(g); g.updateMatrixWorld(true);
  level.natKoalas = P.map((k) => ({ name: k.name, x: Math.round(k.pos.x * 10) / 10, y: Math.round(k.pos.y * 10) / 10, z: Math.round(k.pos.z * 10) / 10, yaw: k.yaw }));
  return P.length;
}

// [artd] a spectator footbridge over the walled top section (the review's open item): a steel Warren truss on two concrete
// stair towers standing behind the walls (out of reach: the walls are the edge, so nothing new to collide with), the circuit's
// name on both faces, 5.8 m clear over the crown. Placed on the straightest stretch of the top, square to the road.
function footbridge(level, ctx) {
  const tr = level.track, T = level.terrain, L = tr.lapLength, top = (tr.tags || []).filter((g) => g.tag === 'top');
  if (!top.length) return 0;
  let best = null;
  for (const g of top) for (let s = g.s0 + 50; s < g.s1 - 50; s += 4) {
    let c = 0; for (let d = -24; d <= 24; d += 4) c += Math.abs(tr.curvature(s + d));
    if (!best || c < best.c) best = { s, c };
  }
  if (!best) return 0;
  const s = best.s, h = tr.heading(s), y0 = tr.y(s), rw = tr.val('rw', s);
  const half = rw + 1.5 + 2.4, span = half * 2, deckY = y0 + 5.8;
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bcbc, roughness: 0.55, metalness: 0.35 }), conc = new THREE.MeshStandardMaterial({ color: 0xa49c90, roughness: 0.92, metalness: 0 });
  steel.name = 'outback:bridge-steel'; conc.name = 'outback:bridge-concrete';
  const G = { steel: [], conc: [] }, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler();
  const box = (k, x, y, z, sx, sy, sz, rx = 0, rz = 0) => { const g = new THREE.BoxGeometry(sx, sy, sz); m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e3.set(rx, 0, rz)), new THREE.Vector3(1, 1, 1)); g.applyMatrix4(m4); G[k].push(g); };
  // deck (local x across the road, z along it, y up from the road's crown)
  box('conc', 0, 5.8 + 0.22, 0, span + 1.2, 0.44, 2.6);
  box('steel', 0, 5.8 - 0.08, 0, span + 1.2, 0.16, 2.9);
  for (const sz of [-1.35, 1.35]) {
    box('steel', 0, 5.8 + 0.5, sz, span + 1.2, 0.14, 0.14); box('steel', 0, 5.8 + 2.3, sz, span + 1.2, 0.16, 0.16);   // chords
    const n = Math.round((span + 1.2) / 1.6);
    for (let k = 0; k <= n; k++) {
      const x = -(span + 1.2) / 2 + k * (span + 1.2) / n; box('steel', x, 5.8 + 1.4, sz, 0.1, 1.8, 0.1);
      if (k < n) { const dx = (span + 1.2) / n, a = Math.atan2(1.8, dx) * (k % 2 ? 1 : -1); box('steel', x + dx / 2, 5.8 + 1.4, sz, Math.hypot(dx, 1.8), 0.07, 0.07, 0, a); }
    }
    box('steel', 0, 5.8 + 1.12, sz, span + 1.2, 0.05, 0.05);   // handrail
  }
  box('steel', 0, 5.8 + 2.45, 0, span + 1.2, 0.06, 2.9);   // a light roof sheet
  // the stair towers behind the walls, down to the ground (or the cut bank) on each side
  for (const sd of [-1, 1]) {
    const tx = sd * (half + 1.1), wx = tr.x(s) + Math.cos(h) * tx, wz = tr.z(s) - Math.sin(h) * tx, gy = Math.min(T.height(wx, wz), y0) - y0 - 1.5;
    box('conc', tx, (gy + 6.2) / 2, 0, 2.4, 6.2 - gy, 3.0);
    box('steel', tx + sd * 1.25, (gy + 6.2) / 2, 0, 0.08, 6.2 - gy, 0.08); box('conc', tx, 6.25, 0, 2.7, 0.2, 3.3);   // a downpipe, the tower's cap
  }
  const g = new THREE.Group(); g.name = 'outback:footbridge'; g.position.set(tr.x(s), y0, tr.z(s)); g.rotation.y = h;
  // local +x must be across the road: three's rotation.y = h sends local +z along (sin h, cos h) = the road's heading
  for (const k of ['steel', 'conc']) { const mg = mergeGeometries(G[k]); const m = new THREE.Mesh(mg, k === 'steel' ? steel : conc); m.castShadow = true; m.receiveShadow = true; m.name = 'outback:footbridge'; g.add(m); }
  // the circuit's name on both faces of the truss, toward the traffic each way
  const bm = boards()[2];
  for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(14, span - 2), 1.5), bm); p.position.set(0, 5.8 + 1.4, sd * 1.47); p.rotation.y = sd > 0 ? 0 : Math.PI; p.name = 'outback:footbridge-board'; g.add(p); }
  level.root.add(g); g.updateMatrixWorld(true);
  return Math.round(s);
}

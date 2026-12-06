// [outback] MOUNT KOORA CIRCUIT: the venue (shared circuit furniture, dress_circuit.js) with the map's own boards instead of
// sponsor banners, plus the Australian ground cover the generic planting (dress.js NATURE.outback) does not do.
import * as THREE from 'three';
import { dressCircuit } from './dress_circuit.js';
import { outbackTop } from './maps_outback.js';
import { farMountains } from './far_scenery.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { kooraAnimals } from './koora_animals.js';   // [koora2] the moving koalas and kangaroos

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

// [koora-gum] The gum woodland from the user's ghost gum model (2015 download) and the user's own ChatGPT gum atlas
// (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py; public/drift/props/ggum_*, ggbb_*, textures in ggumtex/), in place of
// the procedural gum2_* forms. Three gums from the one model (ggum_a; ggum_b mirrored, sparser and taller; ggum_c broad and
// heavy), each with a mid and a far LOD and the baked impostor beyond, plus a dead stag (ggum_stag); every tree scaled, turned,
// leaned and tinted on its own (leafVar: a hue per tree from its position, no random draw). Out of reach of every road (110 m+)
// a share of the far woodland are the atlas' three river red gums as billboards (farSwap). Same stands, same random draws as
// before (the old names map onto the new mixes), so every other prop on the map stays where it was. Spread into NATURE.outback.
const H3 = (x, z, k) => { const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v); };
const N_TINT = { ggum_a: [0.96, 1.0, 1.0], ggum_b: [0.95, 1.0, 1.02], ggum_c: [0.98, 1.0, 0.97], ggbb_a: [1.02, 1.02, 0.98], ggbb_b: [1.02, 1.02, 0.98], ggbb_c: [1.02, 1.02, 0.98] };
// per-tree foliage: blue-grey, sage and olive-gold gums side by side (multiplies the leaf texture; about the same mean)
const HUES = [[0.9, 0.99, 1.1], [0.98, 1.02, 1.0], [1.06, 1.03, 0.86], [0.94, 1.0, 1.04], [1.02, 0.98, 0.9], [0.88, 0.96, 1.0]];
const leafVar = (x, z, name) => { const t = N_TINT[name] || [1, 1, 1], h = HUES[Math.floor(H3(x, z, 1) * HUES.length)], v = 0.88 + H3(x, z, 2) * 0.22; return [t[0] * h[0] * v, t[1] * h[1] * v, t[2] * h[2] * v]; };
export function gumNature(base) {
  // ages: the model is a 14 m tree; saplings at 0.4 (6 m) to old ones at 1.6 (22 m tall, 22 m across); the broad form a little less
  const ts = base.treeScale, MAX = { ggum_a: 1.6, ggum_b: 1.5, ggum_c: 1.4, ggum_stag: 1.35 };
  const MIN = { ggum_a: 0.45, ggum_b: 0.4, ggum_c: 0.7, ggum_stag: 0.6 };   // [koora-gum] v2: saplings and mid-size trees among the big ones
  return {
    stands: [[-0.25, [['ggum_c', 1.6], ['ggum_a', 1.2], ['ggum_b', 0.7]]],                        // broad, heavy gums low down and in the hollows
      [0.3, [['ggum_a', 2.2], ['ggum_b', 1.8], ['ggum_c', 1.0]]],
      [9, [['ggum_b', 2.0], ['ggum_a', 1.4], ['ggum_c', 0.5]]]],                                  // the upper slopes: taller, sparser
    // open canopy: crowns 13-17 m across at scale 1; a gum of another form keeps (r1 + r2) clear, one of its own form 0.55 of that.
    // [koora-gum] v2: the roadside woodland as full as it was (~11k trees; v1's 5.2-6.6 left 7k): crowns may touch, not merge
    spacing: { ggum_a: 3.6, ggum_b: 3.3, ggum_c: 4.4, ggum_stag: 3.0, ggbb_a: 3.8, ggbb_b: 4.0, ggbb_c: 3.5 },
    forest: { ...base.forest, near: 0.07 },                                                     // [koora-gum] v2: a fuller line of gums along the road (was 0.03)
    leafTint: N_TINT,
    leafVar,
    stag: { name: 'ggum_stag', rate: 0.05 },                                                      // one dead stag in 20
    farSwap: { minCr: 110, rate: 0.4, names: ['ggbb_a', 'ggbb_b', 'ggbb_c'], hash: H3 },          // 40 % of the far woodland as atlas billboards
    treeScale: (r, name) => Math.max(MIN[name] || 0, Math.min(ts(r, name) * 1.15, MAX[name] || 1.5)),    // same draws, x1.15: the model is a young tree
    trunkR: { ggum_a: 0.55, ggum_b: 0.52, ggum_c: 0.64, ggum_stag: 0.56, ggbb_a: 0.4, ggbb_b: 0.4, ggbb_c: 0.35 },   // trunk radius at bumper height (ggum_report.json; the colliders, x the tree's scale)
    leafSolid: 0.06,   // [koora-gum] v2: the leaf texture carries coverage-preserving mips (kooraLeafMips): no per-pixel alpha gain on top (it made the crowns grainy at 40-100 m)
    midLod: '_mid', nearMesh: 45, heavyAt: 1e9, farLod: '_far', farMesh: 380, leafTransl: 0.35,   // [koora2] leafTransl: the backlit foliage masses glowed cream-white at 0.8
      // [koora2] far meshes to 380 m x lodK (266 m on medium), impostors beyond
  };
}
// [koora-gum] the woodland floor props' fit to each form: the bark pile's ring (ggum_barkpile fits ggum_a's foot at scale 1)
const FOOT = { ggum_a: 1.0, ggum_b: 0.97, ggum_c: 1.2, ggum_stag: 1.06 };

// [koora-gum] v2 grainy crowns at 40-100 m: the gums' leaf texture (ggumtex/ggum_leaf_col.png, alpha-tested at 0.4) gets its
// own mip chain in which every level keeps the share of texels that pass the alpha test that the full-size texture has (the
// alpha of each box-filtered level is scaled until its coverage matches), so a crown neither thins out nor needs the shader's
// per-pixel alpha gain with distance (N.leafSolid, small). Colour box-filtered (already bled under the alpha). Once per session.
export async function kooraLeafMips(A, cut = 0.4) {
  const parts = await A.loadPropMeshes('ggum_a'); const m = parts.map((p) => p.material).find((mm) => /leav/.test(mm.name || '')); const t = m && m.map;
  if (!t || !t.image || t.userData.kgMips) return null;
  const im = t.image, W = im.width, H = im.height; if (!W || !H || typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  let cur = g.getImageData(0, 0, W, H); const levels = [cur], C = Math.round(cut * 255);
  const cover = (d) => { let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > C) n++; return n / (d.length / 4); };
  const target = cover(cur.data);
  while (cur.width > 1 || cur.height > 1) {
    const w = Math.max(1, cur.width >> 1), h = Math.max(1, cur.height >> 1), s = cur.data, sw = cur.width, out = new ImageData(w, h), d = out.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const x0 = Math.min(sw - 1, x * 2), x1 = Math.min(sw - 1, x * 2 + 1), y0 = Math.min(cur.height - 1, y * 2), y1 = Math.min(cur.height - 1, y * 2 + 1);
      const a = (y0 * sw + x0) * 4, b = (y0 * sw + x1) * 4, e = (y1 * sw + x0) * 4, f = (y1 * sw + x1) * 4, o = (y * w + x) * 4;
      for (let k = 0; k < 4; k++) d[o + k] = (s[a + k] + s[b + k] + s[e + k] + s[f + k] + 2) >> 2;
    }
    // the alpha scale that gives this level the full texture's coverage (bisection on the histogram)
    const hist = new Uint32Array(256); for (let i = 3; i < d.length; i += 4) hist[d[i]]++;
    const cov = (k) => { let n = 0; for (let v = 0; v < 256; v++) if (v * k > C) n += hist[v]; return n / (w * h); };
    let lo = 0.5, hi = 6; for (let it = 0; it < 18; it++) { const mid = (lo + hi) / 2; if (cov(mid) < target) lo = mid; else hi = mid; }
    const k = (lo + hi) / 2; for (let i = 3; i < d.length; i += 4) d[i] = Math.min(255, Math.round(d[i] * k));
    levels.push(out); cur = out;
  }
  t.mipmaps = levels; t.generateMipmaps = false; t.userData.kgMips = true; t.needsUpdate = true;
  return { levels: levels.length, target: +target.toFixed(3) };
}

export async function dressOutback(level, A, put, at, rng, ctx = {}) {
  const tr = level.track, T = level.terrain, top = (s) => outbackTop(s, tr) > 0.02, clearance = ctx.clearance || (() => Infinity), railOff = ctx.railOff ?? 6;
  const stats = await dressCircuit(level, A, put, at, rng, { ...ctx, banners: boards(), skip: top });
  const out = level.natOutback = { circuit: stats, outcrops: 0, boulders: 0, logs: 0 };
  try { out.leafMips = await kooraLeafMips(A); } catch (e) { console.warn('[koora-gum] leaf mips', e); }   // [koora-gum] v2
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
      const u = rng.next(), name = u < 0.42 ? 'ggum_a' : u < 0.68 ? 'ggum_b' : u < 0.84 ? 'ggum_c' : 'ggum_a', sc = 0.72 + rng.next() * 0.4;   // [koora-gum] the ghost gums;   // [gum] v2: big gums frame the top (same draws; were gum_a / gum_c)
      const yaw = rng.next() * 6.283, tv = 0.85 + rng.next() * 0.25, sy = 0.9 + rng.next() * 0.2;   // the same draws in the same order
      // [gum] through the forest's own hand-over (full mesh, mid LOD, impostor; wind and fades), else as a plain prop
      if (level.natPlant ? await level.natPlant({ name, ss: s, x: p.x, z: p.z, yaw, sc, tv, sy, clear: ro(s) + 2.5, lv: leafVar(p.x, p.z, name) })
        : await put(name, s, p.x, p.z, yaw, sc, { sink: 0.25 * sc, tint: tv, sy, range: 1e7, back: 1e7, dist: [0, 340], clear: ro(s) + 2.5, maxInst: 400 })) { out.topTrees++; topRecs.push({ name, ss: s, x: p.x, y: T.height(p.x, p.z), z: p.z, yaw, sc, sy, rot: null }); }
    }
  }
  // ---- [koora2] the shrub layer under and between the gums (the user's tree pack: broom, scrub, thicket, tinted to grey-green
  // wattle and saltbush) and dead trees standing grey on the open ground: mid-distance variety. Their own random sequence.
  {
    let sd = 5113; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const SH = ['koora_broom', 'koora_scrub', 'koora_thicket'], TINT = [[0.72, 0.8, 0.62], [0.78, 0.8, 0.66], [0.66, 0.74, 0.6], [0.84, 0.8, 0.62]];
    const fxS = { trample: true, wind: [0.05, 1.0, 0.012], transl: 0.5, fade: [-2, -1, 210, 260], shrink: true };
    out.shrubs = 0; out.deadTrees = 0;
    for (const r of level.natTrees || []) {
      if (out.shrubs >= 1100 || r.cr < railOff + 6 || r.cr > 320 || rr() > 0.32) continue;
      for (let k = 0, nk = 1 + Math.floor(rr() * 3); k < nk; k++) {
        const a = rr() * 6.283, d = 2.5 + rr() * 6 * r.sc, x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d; T.normal(x, z, n, 2); if (n.y < 0.72) continue;
        const sc = 0.55 + rr() * 0.6, nm = SH[Math.floor(rr() * SH.length)];
        if (await put(nm, sOf(x, z), x, z, rr() * 6.283, sc, { sink: 0.06 * sc, rgb: TINT[Math.floor(rr() * TINT.length)], tint: 0.85 + rr() * 0.25, sy: 0.8 + rr() * 0.4, range: 1e7, back: 1e7, dist: [0, 262], maxInst: 2400, cast: sc > 0.8, fx: fxS, clear: railOff + 3 })) out.shrubs++;
      }
    }
    for (let k = 0; k < 4000 && out.deadTrees < 46; k++) {
      const x = ox + rr() * sx, z = oz + rr() * sz, cl = clearance(x, z, 60); if (cl < railOff + 14) continue; T.normal(x, z, n, 4); if (n.y < 0.85) continue;
      const sc = 0.8 + rr() * 0.6;
      if (await put(rr() < 0.5 ? 'koora_deadoak' : 'koora_deadlocust', sOf(x, z), x, z, rr() * 6.283, sc, { sink: 0.2 * sc, rgb: [0.86, 0.84, 0.82], tint: 0.9 + rr() * 0.25, range: 1e7, back: 1e7, dist: [0, 700], maxInst: 60, clear: railOff + 14, rot: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (rr() - 0.5) * 0.12) })) out.deadTrees++;
    }
  }
  // ---- [koora-gum] the woodland floor under the gums (bl_ghost_gum.py): a disc of leaf litter, shed bark and twigs round each
  // gum's foot (laid on the ground's own slope, never reaching the barrier line), bark ribbons lying and leaning at the trunk,
  // and fallen limbs between the trees out past the colliders' reach (nothing here the car can hit). Their own random sequence.
  {
    let sd = 7411; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const up = new THREE.Vector3(0, 1, 0), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    const lie = () => qa.setFromUnitVectors(up, n).multiply(qb.setFromAxisAngle(up, rr() * 6.283)).clone();   // up = the ground's normal, any yaw
    const fxL = { fade: [-2, -1, 120, 165] }, fxP = { fade: [-2, -1, 60, 85] }, fxF = { fade: [-2, -1, 150, 200] };
    out.litter = 0; out.barkPiles = 0; out.limbs = 0;
    const trees = [...(level.natTrees || []), ...topRecs.map((r) => ({ ...r, cr: clearance(r.x, r.z, 60) }))];
    for (const r of trees) {
      if (!FOOT[r.name] || r.cr > 260) continue;
      const k = FOOT[r.name] * r.sc, y = T.height(r.x, r.z), edge = r.cr - (ro(r.ss) || railOff) - 0.6;   // edge: metres from the trunk to the barrier line
      T.normal(r.x, r.z, n, 2.5);
      if (n.y > 0.72) {
        const R = Math.min((2.5 + rr() * 1.2) * k, edge);
        if (R > 1.4 && await put('ggum_litter', r.ss, r.x, r.z, 0, R, { y, sink: -0.03, rot: lie(), tint: 0.82 + rr() * 0.3, range: 1e7, back: 1e7, dist: [0, 170], cast: false, fx: fxL, clear: 0, maxInst: 5000 })) out.litter++;
      }
      T.normal(r.x, r.z, n, 1.2);
      if (n.y > 0.7 && rr() < 0.8 && edge > 1.5 * k && await put('ggum_barkpile', r.ss, r.x, r.z, 0, k, { y, sink: 0.01, rot: lie(), tint: 0.85 + rr() * 0.25, range: 1e7, back: 1e7, dist: [0, 90], cast: false, fx: fxP, clear: 0, maxInst: 3000 })) out.barkPiles++;
      if (r.cr < railOff + 16 || rr() > 0.3) continue;   // a fallen limb by about one gum in three, out past the trunk colliders
      const a = rr() * 6.283, d = (3 + rr() * 6) * k, x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d;
      T.normal(x, z, n, 3); if (n.y < 0.86) continue;
      if (await put('ggum_limb', sOf(x, z), x, z, 0, (0.7 + rr() * 0.6) * Math.min(1.25, r.sc), { sink: 0.02, rot: lie(), tint: 0.85 + rr() * 0.25, range: 1e7, back: 1e7, dist: [0, 200], cast: true, fx: fxF, clear: railOff + 14, maxInst: 2000 })) out.limbs++;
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
  try { out.animals = await koalas(level, A, topRecs, campAt, clearance); } catch (e) { console.warn('[koora2] animals', e); }
  try { out.footbridge = footbridge(level, ctx); } catch (e) { console.warn('[artd] footbridge', e); }
  return out;
}

// [koora2] Koalas and kangaroos, moving (koora_animals.js). The koalas' trees: up to seven mature / twin / leaning / tall gums
// 11-32 m off the road (and the wall-side gums on the top), spaced a ninth of a lap apart, so a driver can spot them; the koalas
// hug the trunk (they sat in the forks). Kangaroo mobs on the open flats, one or two resting in a gum's shade, a hopper or two.
async function koalas(level, A, topRecs, camps, clearance) {
  const tr = level.track;
  let sd = 2741; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);   // own sequence: the map's rng is left alone
  const ok = (r) => /^ggum_[abc]$/.test(r.name) && A.propInfo(r.name) && A.propInfo(r.name).trunk;
  const pool = [...topRecs.filter(ok).map((r) => ({ ...r, cr: 12 })), ...(level.natTrees || []).filter((r) => ok(r) && r.cr > 11 && r.cr < 32 && r.sc > 0.7)];
  pool.sort((a, b) => a.ss - b.ss);
  const L = tr.lapLength || tr.length, picked = [];
  for (const r of pool) if (picked.length < 7 && !picked.some((q) => Math.abs(q.ss - r.ss) < L / 9) && rnd() < 0.35) picked.push(r);
  const res = await kooraAnimals(level, A, { clearance, koalaTrees: picked, avoid: (x, z) => outbackAvoid(level, x, z) || camps.some((c) => Math.hypot(c.x - x, c.z - z) < 40) });
  level.natKoalas = res.koalaAt;
  return res;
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

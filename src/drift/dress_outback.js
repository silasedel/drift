// [outback] MOUNT KOORA CIRCUIT: the venue (shared circuit furniture, dress_circuit.js) with the map's own boards instead of
// sponsor banners, plus the Australian ground cover the generic planting (dress.js NATURE.outback) does not do.
import * as THREE from 'three';
import { dressCircuit } from './dress_circuit.js';
import { outbackTop } from './maps_outback.js';
import { farMountains } from './far_scenery.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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

export async function dressOutback(level, A, put, at, rng, ctx = {}) {
  const tr = level.track, T = level.terrain, top = (s) => outbackTop(s, tr) > 0.02, clearance = ctx.clearance || (() => Infinity), railOff = ctx.railOff ?? 6;
  const stats = await dressCircuit(level, A, put, at, rng, { ...ctx, banners: boards(), skip: top });
  const out = level.natOutback = { circuit: stats, outcrops: 0, boulders: 0, logs: 0 };
  // ---- the plain to the horizon, low worn ranges far out (flat-topped, red-ochre, blue with distance), a clear view south
  out.far = farMountains(level, { r1: 16000, inner: 0.95, foot: 4, peak: 420, tree: 1e5, snow: 1e9, air: 5200, airMax: 0.8, mistTop: 40, seed: 7.1,
    forest: 0x6e5a3c, forest2: 0x7d6a44, meadow: 0x8c7448, rock: 0x7a4632, rock2: 0x5e3a2c, clear: [[0.9, 2.3, 0.85]] });
  // ---- sandstone: jointed outcrops on the steep ground of the mountain (the scanned 20 m stack, laid along the contour and
  // sunk into the slope), boulder fields below them, slabs; fallen gum limbs on the gentler ground. All beyond the barriers.
  const n = new THREE.Vector3(), b = tr.bounds, ox = b.minX - 300, oz = b.minZ - 300, sx = b.maxX - b.minX + 600, sz = b.maxZ - b.minZ + 600;
  const SAND = [1.18, 0.86, 0.66], spots = [], _p = {}, sOf = (x, z) => tr.project(x, z, -1, _p).s;   // scatter chunk: the nearest point of the course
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
  // walls on both sides, trunks behind the catch fence, crowns over it. Real meshes only, near the top (they are not in the
  // impostor bake); nothing the car can reach (the wall is the edge).
  out.topTrees = 0;
  const L = tr.lapLength, s0 = tr.s0, ro = (s) => (level.road.ro ? level.road.ro[Math.round(s / tr.ds)] : railOff);
  for (let s = s0; s < s0 + L; s += 7 + rng.next() * 9) {
    if (outbackTop(s, tr) < 0.9) continue;
    for (const sd of [-1, 1]) {
      if (rng.next() < 0.45) continue;
      const t = sd * (tr.val('rw', s) + ro(s) + 3 + rng.next() * 6), p = at(s, t);
      if (clearance(p.x, p.z, 30) < ro(s) + 2.6) continue;
      T.normal(p.x, p.z, n, 3); if (n.y < 0.6) continue;
      const name = rng.next() < 0.6 ? 'gum_a' : 'gum_c', sc = 0.55 + rng.next() * 0.4;
      if (await put(name, s, p.x, p.z, rng.next() * 6.283, sc, { sink: 0.25 * sc, tint: 0.85 + rng.next() * 0.25, sy: 0.9 + rng.next() * 0.2, range: 1e7, back: 1e7, dist: [0, 340], clear: ro(s) + 2.5, maxInst: 400 })) out.topTrees++;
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
    if (await put('bush_dry', s, p.x, p.z, rng.next() * 6.283, sc, { sink: 0.08, sy: 0.42 + rng.next() * 0.2, rgb: [1.02, 0.98, 0.6], tint: 0.85 + rng.next() * 0.3, range: 500, dist: [0, 240], cast: false, clear: ro(s) + 3 })) out.spinifex++;
  }
  // ---- campers on the mountain: the race-weekend camps in the flat clearings below and behind the top section (parked
  // cars, dome tents, a gazebo), well back from the fence
  out.camps = 0;
  const tentG = [], CAN = [0x2f6f9e, 0xd9a43a, 0x4f7f3b, 0xc8462e, 0xe6e2d6, 0x3d4d6a];
  const CARS = ['car_suv', 'car_van', 'car_sedan', 'car_hatch'], carRgb = [[0.92, 0.92, 0.9], [0.5, 0.15, 0.12], [0.2, 0.22, 0.25], [0.75, 0.72, 0.65], [0.25, 0.32, 0.45]];
  for (let k = 0; k < 5000 && out.camps < 7; k++) {
    const x = ox + rng.next() * sx, z = oz + rng.next() * sz, y = T.height(x, z); if (y < 110) continue;
    const cl = clearance(x, z, 120); if (cl < 22 || cl > 110) continue;
    let flat = true; for (const [dx, dz] of [[-14, 0], [14, 0], [0, -14], [0, 14]]) { T.normal(x + dx, z + dz, n, 4); if (n.y < 0.95) flat = false; } if (!flat) continue;
    const sC = sOf(x, z), yaw0 = rng.next() * 6.283; out.camps++;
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
  return out;
}

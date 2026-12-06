// [pg3] PROVING GROUND: the facility's edge and the pad's large-scale variation (the coordinator: "past the fence it's a
// flat bright green plane with sparse, evenly spaced lollipop trees"; "large areas of the pad still read as one flat gray").
//   edgeGround  one draped mesh per side from the tire wall out ~260 m: mown verge with mowing stripes inside the fence,
//               rougher, drier grass beyond it, worn tracks by the service road, patchy dry spots, and the low earth berm
//               (1.5-2.7 m, its height wandering along the pad) built into the same surface (no seam, no second mesh)
//   serviceRoad the perimeter access road between the tire wall and the fence (worn asphalt, gravel shoulders) and a spur out
//               to the public road
//   treeClumps  tree lines in natural clumps on and behind the berm: a dominant species per clump with a few others mixed
//               in, young and old trees, bushes round the rims, gaps between clumps; a few copses out in the fields
//   padTone     the pad as slabs laid in sections (each a slightly different batch: lighter, darker), sealed seams between
//               them, large soft mottling, and old rubber polished into the drill areas
// Everything is a handful of meshes / instanced sets; nothing here can be reached by the car (all beyond the tire wall).
import * as THREE from 'three';
import { hash, instProp } from './dress_kit.js';

const vn = (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, h = (i, j) => hash(i * 157.3 + j * 311.7), sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz); return (h(xi, zi) * (1 - sx) + h(xi + 1, zi) * sx) * (1 - sz) + (h(xi, zi + 1) * (1 - sx) + h(xi + 1, zi + 1) * sx) * sz; };
const fbm = (x, z) => vn(x, z) * 0.55 + vn(x * 2.1 + 7, z * 2.1) * 0.3 + vn(x * 4.3 + 3, z * 4.3 + 9) * 0.15;
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/** o: { P (s, t -> {x, z, h}), G0 (terrain height at s, t), edge (tire wall |t|), s0, s1 } */
export function pgBerm(o) {
  const { edge } = o, c = edge + 45, half = 11;   // the berm's crest line and half width
  return (s, t) => { const d = Math.abs(Math.abs(t) - c); if (d >= half) return 0; const h = 1.5 + 1.2 * fbm(s / 70 + (t > 0 ? 9 : 0), 3.1); const u = d / half; return h * (0.5 + 0.5 * Math.cos(Math.PI * u)) * (1 - 0.15 * u); };
}

export async function edgeGround(level, A, o) {
  const { P, G0, edge } = o, berm = pgBerm(o), s0 = o.s0 ?? -40, s1 = o.s1 ?? 960, road = edge + 13, fence = edge + 30;
  const gs = await A.loadTexSet('grass').catch(() => null); if (gs) for (const t of [gs.map, gs.normalMap]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const ts = []; for (let t = edge + 0.4; t < edge + 260; ) { ts.push(t); t += t < edge + 62 ? 3 : t < edge + 120 ? 6 : 10; }
  const pos = [], col = [], uv = [], idx = [], C = new THREE.Color(); let n = 0;
  const MOWN = new THREE.Color(1, 1, 1), ROUGH = new THREE.Color(1.0, 0.96, 0.78), DRY = new THREE.Color(1.12, 0.98, 0.66), WORN = new THREE.Color(0.92, 0.84, 0.68), PLAIN = new THREE.Color(1, 1, 1);   // tints over the grass texture (the outer rim: plain, as the terrain beyond)
  for (const e of [-1, 1]) {
    const base = n, cols = ts.length; let rows = 0;
    for (let s = s0; s <= s1 + 0.01; s += 4, rows++) for (const ta of ts) {
      const t = e * ta, p = P(s, t), h = berm(s, t);
      pos.push(p.x, G0(s, t) + 0.07 + h, p.z); uv.push(t / 3, s / 3); n++;
      // inside the fence: mown, 7 m stripes along the pad; beyond it: rough grass, drier on the berm's crest and in patches
      const mown = 1 - smooth(fence - 2, fence + 4, ta), stripe = Math.floor((s + 1000) / 9) % 2 ? 1.08 : 0.93;
      C.copy(ROUGH).lerp(MOWN, mown).multiplyScalar(0.86 + 0.26 * fbm(s / 45 + e * 5, t / 45));
      C.multiplyScalar(1 + (stripe - 1) * mown);
      const dry = smooth(0.58, 0.78, fbm(s / 28 + 3 + e, t / 28)) * (0.55 + 0.45 * (1 - mown)) + smooth(0.6, 1.6, h) * 0.45;
      C.lerp(DRY, Math.min(0.75, dry));
      const track = Math.max(0, 1 - Math.abs(ta - road) / 5.5) * (0.5 + 0.5 * vn(s / 9, 2 + e)) + Math.max(0, 1 - Math.abs(ta - (fence - 1.8)) / 1.2) * 0.5;   // worn by the mower and the service vehicles
      C.lerp(WORN, Math.min(0.6, track * 0.7));
      C.lerp(PLAIN, smooth(edge + 200, edge + 255, ta));
      col.push(C.r, C.g, C.b);
    }
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const a0 = base + r * cols + c, b0 = a0 + cols; if (e > 0) idx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0); else idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }   // (wound to face up: +t runs to world -x)
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: gs && gs.map, normalMap: gs && gs.normalMap, vertexColors: true, color: 0xffffff, roughness: 0.96, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  m.receiveShadow = true; m.castShadow = true; m.name = 'pg:edgeGround'; level.root.add(m);
  return { tris: idx.length / 3, hAt: (s, t) => G0(s, t) + 0.07 + berm(s, t) };
}

export async function serviceRoad(level, A, o) {
  const { P, G0, edge } = o, tc = edge + 13, w = 4.2, sh = 0.7;
  const [as, gv] = await Promise.all([A.loadTexSet('asphalt_worn').catch(() => null), A.loadTexSet('gravel').catch(() => null)]);
  for (const S of [as, gv]) if (S) for (const t of [S.map, S.normalMap]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const R = { pos: [], uv: [], idx: [] }, Gm = { pos: [], uv: [], idx: [] };
  // a polyline [s, t] drawn as a strip: across offsets (from its centre line) with heights above the terrain
  const strip = (M, pts, a, b, up, uScale) => {
    let d = 0; const base = M.pos.length / 3;
    pts.forEach(([s, t], i) => {
      const q = pts[Math.min(pts.length - 1, i + 1)], p0 = pts[Math.max(0, i - 1)], ds = q[0] - p0[0], dt = q[1] - p0[1], L = Math.hypot(ds, dt) || 1, ns = -dt / L, nt = ds / L;
      if (i) d += Math.hypot(s - pts[i - 1][0], t - pts[i - 1][1]);
      for (const off of [a, b]) { const ss = s + ns * off, tt = t + nt * off, p = P(ss, tt); M.pos.push(p.x, G0(ss, tt) + up, p.z); M.uv.push(off / uScale, d / uScale); }
      if (i) { const k = base + (i - 1) * 2; M.idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }   // (faces up)
    });
  };
  for (const e of [-1, 1]) {
    const pts = []; for (let s = 22; s <= 898; s += 4) pts.push([s, e * (tc + (vn(s / 60, e * 3) - 0.5) * 0.8)]);
    strip(R, pts, -w / 2, w / 2, 0.12, 4); strip(Gm, pts, -w / 2 - sh, -w / 2 + 0.05, 0.1, 2.5); strip(Gm, pts, w / 2 - 0.05, w / 2 + sh, 0.1, 2.5);
  }
  { const pts = []; for (let k = 0; k <= 40; k++) { const u = k / 40, s = 60 + 14 * u + 6 * Math.sin(u * Math.PI * 2) * (1 - u), t = tc + u * 245; pts.push([s, t]); } strip(R, pts, -w / 2, w / 2, 0.13, 4); strip(Gm, pts, -w / 2 - sh, -w / 2 + 0.05, 0.11, 2.5); strip(Gm, pts, w / 2 - 0.05, w / 2 + sh, 0.11, 2.5); }   // the spur out to the public road
  const mk = (M, set, color, name, f) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(M.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(M.uv, 2)); g.setIndex(M.idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: set && set.map, normalMap: set && set.normalMap, color, roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f * 2 })); m.receiveShadow = true; m.name = name; level.root.add(m); return M.idx.length / 3; };
  return mk(R, as, 0xa8a6a2, 'pg:serviceRoad', -3) + mk(Gm, gv, 0xb8b0a0, 'pg:serviceGravel', -2);
}

export async function treeClumps(level, A, o) {
  const { P, edge, hAt } = o, kinds = [['oak_big', 0.7, 1.15], ['oak', 0.75, 1.25], ['city_lime', 0.85, 1.3], ['city_oak_b', 0.85, 1.3], ['pine_b', 0.5, 0.9], ['pine_c', 0.8, 1.25]], lists = kinds.map(() => []), bushes = [];
  const place = (s, t, k, sc) => { const p = P(s, t); lists[k].push([p.x, hAt(s, t) - 0.3, p.z, hash(s * 1.3 + t) * 6.283, sc]); };
  let clumps = 0;
  const clump = (cs, ct, seed, big) => {
    const dom = Math.floor(hash(seed * 3.7) * kinds.length), n = (big ? 5 : 3) + Math.floor(hash(seed * 5.1) * (big ? 9 : 6)), R = 4 + n * 1.25;
    for (let j = 0; j < n; j++) {
      const a = hash(seed + j * 1.91) * 6.283, d = Math.sqrt(hash(seed * 2 + j * 0.77)) * R, s = cs + Math.cos(a) * d, t = ct + Math.sin(a) * d * 0.7;
      if (Math.abs(t) < edge + 34) continue;   // never inside the fence
      const k = hash(seed * 7 + j) < 0.68 ? dom : Math.floor(hash(seed + j * 9.3) * kinds.length), young = hash(seed * 11 + j) < 0.25;
      place(s, t, k, (kinds[k][1] + (kinds[k][2] - kinds[k][1]) * hash(seed * 13 + j * 2.3)) * (young ? 0.6 : 1));
    }
    for (let j = 0; j < 2 + Math.floor(hash(seed * 17) * 5); j++) { const a = hash(seed * 19 + j) * 6.283, s = cs + Math.cos(a) * R * 1.05, t = ct + Math.sin(a) * R * 0.75; if (Math.abs(t) < edge + 33) continue; const p = P(s, t); bushes.push([p.x, hAt(s, t) - 0.15, p.z, hash(j + seed) * 6.28, 0.8 + hash(seed + j * 3) * 0.9]); }
    clumps++;
  };
  for (const e of [-1, 1]) {
    let s = 20 + hash(e * 3) * 20, k = 0;
    while (s < 905) { k++; const seed = k * 13.7 + (e > 0 ? 500 : 0); s += 16 + hash(seed) * 48; if (hash(seed * 1.7) < 0.16) { s += 25; continue; } clump(s, e * (edge + 45 + (hash(seed * 2.3) - 0.5) * 9), seed, hash(seed * 4.1) < 0.45); }
    for (let j = 0; j < 6; j++) { const seed = 900 + j * 7.1 + (e > 0 ? 60 : 0); clump(40 + hash(seed) * 840, e * (edge + 75 + hash(seed * 2.9) * 160), seed, true); }   // copses out in the fields
  }
  let total = 0; for (let k = 0; k < kinds.length; k++) total += await instProp(level, A, kinds[k][0], lists[k], { chunk: 250, far: 1500 });
  total += await instProp(level, A, 'bush', bushes, { chunk: 200, far: 500 });
  return { trees: total, clumps };
}

/** the pad as sections of slab: o { W(s, t, up) -> [x, y, z], s0, s1, half, rubberAt(s, t) -> 0..1, seamMat, order } */
export function padTone(level, o) {
  const { W, s0, s1, half, rubberAt } = o;
  const sCuts = [s0]; for (let s = s0; s < s1 - 40; ) { s += 46 + Math.floor(hash(s * 0.37) * 4) * 9; if (s < s1 - 25) sCuts.push(s); } sCuts.push(s1);
  const tCuts = [-half, -66, -12, 46, half];   // laid in four wide passes across the pad
  const pos = [], col = [], idx = [], seam = { pos: [], uv: [], idx: [] }; let n = 0;
  for (let i = 0; i < sCuts.length - 1; i++) for (let j = 0; j < tCuts.length - 1; j++) {
    const a = sCuts[i], b = sCuts[i + 1], c = tCuts[j], d = tCuts[j + 1], tone = (hash(i * 7.3 + j * 3.1) - 0.5) * 2;   // this batch: -1 darker .. +1 lighter
    const ns = Math.max(2, Math.ceil((b - a) / 6)), nt = Math.max(2, Math.ceil((d - c) / 6)), base = n;
    for (let u = 0; u <= ns; u++) for (let v = 0; v <= nt; v++) {
      const s = a + (b - a) * u / ns, t = c + (d - c) * v / nt;
      pos.push(...W(s, t, 0.002)); n++;
      let val = tone * 0.045 + (fbm(s / 85, t / 85) - 0.5) * 0.08 + (vn(s / 14, t / 14) - 0.5) * 0.02;   // the batch, big soft mottling, a finer grain
      val -= rubberAt(s, t) * 0.12;   // old rubber polished into the drills
      const w = val > 0 ? 0.92 : 0; col.push(w, w, w, Math.min(val > 0 ? 0.07 : 0.13, Math.abs(val)));
    }
    for (let u = 0; u < ns; u++) for (let v = 0; v < nt; v++) { const k = base + u * (nt + 1) + v; idx.push(k, k + 1, k + nt + 1, k + 1, k + nt + 2, k + nt + 1); }
  }
  // sealed seams between the sections: thin tar lines, a little wavy, worn away in places
  const line = (pts) => { for (let k = 0; k < pts.length - 1; k++) { if (hash(pts[k][0] * 0.11 + pts[k][1] * 0.7) < 0.12) continue; const [s, t] = pts[k], [s2, t2] = pts[k + 1], L = Math.hypot(s2 - s, t2 - t) || 1, w = 0.07 + 0.04 * hash(s + t * 3), ns = -(t2 - t) / L * w, nt = (s2 - s) / L * w, o2 = seam.pos.length / 3; for (const [ps, pt] of [[s - ns, t - nt], [s2 - ns, t2 - nt], [s2 + ns, t2 + nt], [s + ns, t + nt]]) seam.pos.push(...W(ps, pt, 0.009)); seam.uv.push(s / 2, 0, s2 / 2, 0, s2 / 2, 1, s / 2, 1); seam.idx.push(o2, o2 + 2, o2 + 1, o2, o2 + 3, o2 + 2); } };
  for (const s of sCuts.slice(1, -1)) { const pts = []; for (let t = -half; t <= half; t += 2) pts.push([s + (vn(t / 7, s) - 0.5) * 0.25, t]); line(pts); }
  for (const t of tCuts.slice(1, -1)) { const pts = []; for (let s = s0; s <= s1; s += 2) pts.push([s, t + (vn(s / 7, t) - 0.5) * 0.25]); line(pts); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.95, metalness: 0, envMapIntensity: 0.3, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  m.receiveShadow = true; m.renderOrder = o.order - 1; m.name = 'pg:padTone'; level.root.add(m);
  if (seam.idx.length) { const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(seam.pos, 3)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(seam.uv, 2)); g2.setIndex(seam.idx); g2.computeVertexNormals(); const m2 = new THREE.Mesh(g2, o.seamMat); m2.receiveShadow = true; m2.renderOrder = o.order; m2.name = 'pg:seams'; level.root.add(m2); }
  return { sections: (sCuts.length - 1) * (tCuts.length - 1), tris: idx.length / 3 + seam.idx.length / 3 };
}

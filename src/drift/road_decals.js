// [vine] [pg] Road wear decals on the tarmac of any map: crumbled and dusty edges, irregular repair patches cut in newer
// asphalt, tar snakes (sealed cracks, glossy black, meandering) and sealed paving-lane joints. Everything sits a few
// millimetres over the road surface (road.pt), in a handful of meshes.
import * as THREE from 'three';

const hash = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const ROOT = () => ((import.meta.env && import.meta.env.DEV) ? '/' : ((import.meta.env && import.meta.env.BASE_URL) || './'));

/** o: { s0, s1 (road s range), edge (bool), patches (count), snakes (count), joints: [t, ...] (sealed joints along s), tMax (lateral range for patches / snakes), seed } */
export async function roadWear(level, A, o) {
  const road = level.road, tr = level.track, ds = tr.ds, n = road.n, q = {}, q2 = {}, seed = o.seed || 1;
  const pt = (s, t, up) => { const f = s / ds, i = Math.max(0, Math.min(n - 2, Math.floor(f))), u = Math.min(1, Math.max(0, f - i)); road.pt(i, t, up, q); road.pt(i + 1, t, up, q2); return [q.x + (q2.x - q.x) * u, q.y + (q2.y - q.y) * u, q.z + (q2.z - q.z) * u]; };
  const rwAt = (s) => tr.val('rw', s);
  const mk = () => ({ pos: [], uv: [], idx: [] }), edge = mk(), patch = mk(), tar = mk();
  const quad = (M, a, b, c, d, uv) => { const k = M.pos.length / 3; M.pos.push(...a, ...b, ...c, ...d); M.uv.push(...uv); M.idx.push(k, k + 2, k + 1, k, k + 3, k + 2); };
  const s0 = Math.max(4, o.s0), s1 = Math.min(tr.length - 4, o.s1);
  // ---- the edges: a crumbled, dusty band inside each edge line (u along in metres / 8, v 0 inside .. 1 at the edge)
  if (o.edge) for (let s = s0; s < s1; s += 2) for (const sd of [-1, 1]) {
    const w0 = 0.7 + 0.5 * hash(Math.floor(s / 14) * 3.1 + sd), a = rwAt(s), b = rwAt(s + 2);
    quad(edge, pt(s, sd * (a - w0), 0.008), pt(s + 2, sd * (b - w0), 0.008), pt(s + 2, sd * (b + 0.05), 0.008), pt(s, sd * (a + 0.05), 0.008), [s / 8, 0, (s + 2) / 8, 0, (s + 2) / 8, 1, s / 8, 1]);
  }
  // ---- repair patches: irregular, mostly rectangular cuts with rounded, wandering edges, in the wheel tracks and at the edges
  const fan = (M, cs, ct, ls, lt, rot, k0) => {
    const N = 18, c = pt(cs, ct, 0.006), base = M.pos.length / 3; M.pos.push(...c); M.uv.push(c[0] / 4, c[2] / 4);
    for (let j = 0; j <= N; j++) {
      const a = j / N * Math.PI * 2, sq = Math.pow(Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4, -0.25), r = sq * (1 + (hash(k0 + (j % N) * 1.7) - 0.5) * 0.18);
      const ls2 = Math.cos(a) * ls * r, lt2 = Math.sin(a) * lt * r, p = pt(cs + ls2 * Math.cos(rot) - lt2 * Math.sin(rot), ct + ls2 * Math.sin(rot) + lt2 * Math.cos(rot), 0.006);
      M.pos.push(...p); M.uv.push(p[0] / 4, p[2] / 4); if (j > 0) M.idx.push(base, base + j + 1, base + j);
    }
  };
  for (let k = 0; k < (o.patches || 0); k++) {
    const s = s0 + hash(seed * 7 + k * 3.1) * (s1 - s0), rw = rwAt(s), tm = o.tMax ?? rw, lane = hash(k * 5.7 + seed);
    // [mark] on a marked road a patch stays inside one lane, in a wheel track: never over the centre or the edge line
    const t = o.tMax ? (hash(k * 2.3 + seed) - 0.5) * 2 * tm : (lane < 0.5 ? -1 : 1) * Math.max(rw * 0.5, rw - 1.6);
    const ps = o.patchScale || 1, room = o.tMax ? 9 : Math.min(rw - 0.45 - Math.abs(t), Math.abs(t) - 0.25) / 1.1;
    const ls = (0.8 + hash(k * 1.9) * 3.5) * ps, rot = o.tMax ? (hash(k * 6.7) - 0.5) * 0.2 : (hash(k * 6.7) - 0.5) * 0.04, lt = Math.min(room - ls * Math.abs(Math.sin(rot)), (0.5 + hash(k * 4.1) * 1.4) * ps);
    if (!(lt > 0.3)) continue;
    fan(patch, s, t, ls, lt, rot, k * 31);
  }
  // ---- tar snakes: sealant poured along cracks, a few centimetres wide, meandering, some branching
  const snake = (s, t, len, dir, k0) => {
    let cs = s, ct = t, a = dir, prev = null;
    for (let j = 0; j < len / 0.4; j++) {
      a += (hash(k0 + j * 0.37) - 0.5) * 0.5; const ns = cs + Math.cos(a) * 0.4, nt = ct + Math.sin(a) * 0.4, w = 0.035 + 0.025 * hash(k0 + j * 0.11);
      const px = -Math.sin(a) * w, pz = Math.cos(a) * w;
      quad(tar, pt(cs + px, ct + pz, 0.01), pt(ns + px, nt + pz, 0.01), pt(ns - px, nt - pz, 0.01), pt(cs - px, ct - pz, 0.01), [0, 0, 1, 0, 1, 1, 0, 1]);
      cs = ns; ct = nt; if (Math.abs(ct) > rwAt(cs) - 0.2) break; prev = j;
      if (hash(k0 + j * 1.3) < 0.025 && len > 3) snake(cs, ct, len * 0.4, a + (hash(j) < 0.5 ? 1.2 : -1.2), k0 + 99 + j);
    }
    return prev;
  };
  for (let k = 0; k < (o.snakes || 0); k++) {
    const s = s0 + hash(seed * 3 + k * 1.7) * (s1 - s0), rw = rwAt(s), tm = o.tMax ?? rw - 0.5, along = hash(k * 8.3) < 0.65;
    snake(s, (hash(k * 2.9 + seed) - 0.5) * 2 * tm, (o.snakeLen ? o.snakeLen[0] + hash(k * 4.4) * (o.snakeLen[1] - o.snakeLen[0]) : 3 + hash(k * 4.4) * 14), along ? (hash(k) < 0.5 ? 0 : Math.PI) : Math.PI / 2 + (hash(k * 3) - 0.5) * 0.8, k * 17 + seed);
  }
  // ---- sealed joints between the paving lanes (long, nearly straight, partly worn away)
  for (const t of o.joints || []) for (let s = s0; s < s1; s += 9) { if (hash(s * 0.13 + t) < 0.55) continue; const w = 0.03, tt = t + (hash(s + t) - 0.5) * 0.05; quad(tar, pt(s, tt - w, 0.009), pt(s + 9, tt - w, 0.009), pt(s + 9, tt + w, 0.009), pt(s, tt + w, 0.009), [0, 0, 1, 0, 1, 1, 0, 1]); }
  // ---- materials
  const loader = new THREE.TextureLoader();
  const edgeTex = await new Promise((res) => loader.load(ROOT() + 'drift/tex/vine_edge_col.png', (t) => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; res(t); }, undefined, () => res(null)));
  const pset = await A.loadTexSet(o.patchSet || 'asphalt_worn').catch(() => null);
  if (pset) for (const t of [pset.map, pset.normalMap, pset.armMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  const build = (M, mat, name) => { if (!M.idx.length) return 0; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(M.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(M.uv, 2)); g.setIndex(M.idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = -9; m.name = name; m.frustumCulled = false; level.root.add(m); return M.idx.length / 3; };   // [pg2] under the tire marks (fx/skid.js draws at -5): a mark crossing a repair patch or tar snake stays visible
  const off = (f) => ({ polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f, depthWrite: false });
  const st = {};
  st.edge = build(edge, new THREE.MeshStandardMaterial({ map: edgeTex, transparent: true, roughness: 0.95, color: o.edgeColor ?? 0xd8ccb4, ...off(-2) }), 'wear:edge');
  st.patch = build(patch, new THREE.MeshStandardMaterial({ map: pset && pset.map, normalMap: pset && pset.normalMap, roughnessMap: pset && pset.armMap, color: o.patchColor ?? 0x7a7876, roughness: 1, metalness: 0, transparent: true, opacity: 0.94, ...off(-1) }), 'wear:patches');
  st.tar = build(tar, new THREE.MeshStandardMaterial({ color: 0x080808, roughness: 0.42, metalness: 0, transparent: true, opacity: 0.8, ...off(-3) }), 'wear:tar');
  return st;
}

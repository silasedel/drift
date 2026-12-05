// [polishU] Rooftop plant for Night City's buildings. From the viaduct, the ramp loop and every elevated view the library
// buildings showed bare black roof slabs. Each building model's roofs are found from its own geometry (the up-facing flat
// triangles in its top part, grouped by height), and on them, clear of the edges and of each other, stand what real roofs
// carry: packaged rooftop units, condensing units, exhaust fans and vent stacks, a stair / lift bulkhead on the big roofs, a
// timber water tank on its steel stand on the old brick blocks. All instanced: one draw per kind and material for the city.
// Roof plant is out of reach of the car (on the roofs), so it has no colliders.
import * as THREE from 'three';

const hash = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const _roofs = new Map();
// the model's roof triangles (model frame): flat, facing up, in the top 55 % of its height (and above 3 m)
function roofTris(name, parts) {
  if (_roofs.has(name)) return _roofs.get(name);
  let maxY = 0; for (const p of parts) { const a = p.geometry.attributes.position; for (let i = 0; i < a.count; i++) maxY = Math.max(maxY, a.getY(i)); }
  const tris = [], A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (const p of parts) {
    const g = p.geometry, a = g.attributes.position, idx = g.index, N = idx ? idx.count : a.count;
    for (let k = 0; k < N; k += 3) {
      const i0 = idx ? idx.getX(k) : k, i1 = idx ? idx.getX(k + 1) : k + 1, i2 = idx ? idx.getX(k + 2) : k + 2;
      A.fromBufferAttribute(a, i0); B.fromBufferAttribute(a, i1); C.fromBufferAttribute(a, i2);
      n.crossVectors(e1.subVectors(B, A), e2.subVectors(C, A)); const len = n.length(); if (len < 1e-6) continue;
      const ny = n.y / len, y = (A.y + B.y + C.y) / 3;
      if (Math.abs(ny) < 0.985 || Math.abs(A.y - B.y) > 0.05 || Math.abs(A.y - C.y) > 0.05 || y < Math.max(3, maxY * 0.45)) continue;   // (either winding)
      tris.push({ a: [A.x, A.z], b: [B.x, B.z], c: [C.x, C.z], y, area: len / 2, ya: [A.y, B.y, C.y] });
    }
  }
  // a 2 m grid over the roof triangles: roofY looks only at the triangles of the point's cell (the placement tries ~1,000
  // points per building, and a tower's roofs can be thousands of triangles)
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const t of tris) for (const q of [t.a, t.b, t.c]) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
  const GC = 2, nx = Math.max(1, Math.ceil((x1 - x0) / GC) + 1), nz = Math.max(1, Math.ceil((z1 - z0) / GC) + 1), grid = tris.length ? Array.from({ length: nx * nz }, () => []) : [];
  for (const t of tris) {
    const ax = Math.min(t.a[0], t.b[0], t.c[0]), bx = Math.max(t.a[0], t.b[0], t.c[0]), az = Math.min(t.a[1], t.b[1], t.c[1]), bz = Math.max(t.a[1], t.b[1], t.c[1]);
    for (let i = Math.floor((ax - x0) / GC); i <= Math.floor((bx - x0) / GC); i++) for (let j = Math.floor((az - z0) / GC); j <= Math.floor((bz - z0) / GC); j++) grid[j * nx + i].push(t);
  }
  const out = { tris, maxY, area: tris.reduce((s, t) => s + t.area, 0), grid, gx: [x0, z0, nx, nz, GC] }; _roofs.set(name, out); return out;
}
const sideOf = (p, a, b) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
function inTri(p, t) { const d1 = sideOf(p, t.a, t.b), d2 = sideOf(p, t.b, t.c), d3 = sideOf(p, t.c, t.a); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); }
// height of the roof at p (model frame) if p is on a roof triangle, else null
function roofY(R, p) {
  const [x0, z0, nx, nz, C] = R.gx, i = Math.floor((p[0] - x0) / C), j = Math.floor((p[1] - z0) / C); if (i < 0 || j < 0 || i >= nx || j >= nz) return null;
  let y = null; for (const t of R.grid[j * nx + i]) if (inTri(p, t) && (y === null || t.y > y)) y = t.y; return y;
}

// kinds: size [w, h, d] (m), colour, how often
const KINDS = {
  rtu: { geo: 'box', size: [3.4, 1.5, 1.9], col: 0xa8a59c, w: 0.28 },     // packaged rooftop unit
  cond: { geo: 'box', size: [1.3, 1.0, 1.1], col: 0x8e9294, w: 0.34 },    // condensing unit
  fan: { geo: 'cyl', size: [0.9, 0.7, 0.9], col: 0x7c8084, w: 0.2 },      // exhaust fan / mushroom vent
  stack: { geo: 'cyl', size: [0.35, 1.6, 0.35], col: 0x6e7276, w: 0.18 }, // vent stack
};
const BULK = { geo: 'box', size: [3.4, 3.0, 4.4], col: 0x8a857c };        // stair / lift bulkhead (one per big roof)
const TANK = { geo: 'cyl', size: [3.2, 3.0, 3.2], col: 0x6a5a48 };        // timber water tank (old brick blocks)
const POST = { geo: 'box', size: [0.22, 2.4, 0.22], col: 0x3a3c3e }, DECK = { geo: 'box', size: [3.4, 0.22, 3.4], col: 0x3a3c3e };   // its steel stand: four posts and a deck

/** list: [{ name, parts, inst: [[x, y, z, yaw, scale], ...] }] — the city's building instances. Returns counts. */
export async function roofPlant(level, A, list) {
  const t0 = performance.now(), put = { box: [], cyl: [] };   // [x, y, z, yaw, sx, sy, sz, col]
  let roofs = 0;
  for (const b of list) {
    const R = roofTris(b.name, b.parts); if (!R.tris.length || R.area < 20) continue;
    const old = /oldbrick|b23|b28/.test(b.name);
    b.inst.forEach((c, bi) => {
      const [x0, y0, z0, yaw, sc = 1] = c, cy = Math.cos(yaw), sy = Math.sin(yaw), seed = Math.round(x0 * 7.3 + z0 * 3.1) + bi;
      const toW = (lx, ly, lz) => [x0 + (lx * cy + lz * sy) * sc, y0 + ly * sc, z0 + (-lx * sy + lz * cy) * sc];
      const placed = []; let k = 0; const rnd = () => hash(seed * 0.131 + (++k) * 0.7713);
      // try a unit of half-size (hx, hz) at a roof point, rotated by a (model frame): all four corners and the centre on one roof level, clear of the others
      const fits = (p, hx, hz, a, pad = 0.9) => {
        const ca = Math.cos(a), sa = Math.sin(a), y = roofY(R, p); if (y === null) return null;
        for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
          const ex = u * (hx + pad), ez = v * (hz + pad), q = [p[0] + ex * ca - ez * sa, p[1] + ex * sa + ez * ca], yq = roofY(R, q);
          if (yq === null || Math.abs(yq - y) > 0.08) return null;
        }
        for (const o of placed) if (Math.hypot(o[0] - p[0], o[1] - p[1]) < o[2] + Math.hypot(hx, hz) + 0.6) return null;
        return y;
      };
      const pick = () => { let r = rnd() * R.area; for (const t of R.tris) { r -= t.area; if (r <= 0) { let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } return [t.a[0] + (t.b[0] - t.a[0]) * u + (t.c[0] - t.a[0]) * v, t.a[1] + (t.b[1] - t.a[1]) * u + (t.c[1] - t.a[1]) * v]; } } return null; };
      const add = (K, p, y, a, s = 1) => {
        const w = K.size[0] * s, h = K.size[1] * s, d = K.size[2] * s, W = toW(p[0], y + h / 2, p[1]);
        put[K.geo].push([W[0], W[1], W[2], yaw + a, w * sc, h * sc, d * sc, K.col]); placed.push([p[0], p[1], Math.hypot(w, d) / 2]);
      };
      const axis = Math.round(rnd() * 3) * Math.PI / 2;   // a roof's plant is laid out square to the building
      if (R.area > 140) for (let t = 0; t < 12; t++) { const p = pick(); if (!p) break; const y = fits(p, BULK.size[0] / 2, BULK.size[2] / 2, axis, 0.6); if (y !== null) { add(BULK, p, y, axis); break; } }
      if (old) for (let t = 0; t < 14; t++) { const p = pick(); if (!p) break; const y = fits(p, 1.7, 1.7, 0, 0.5); if (y !== null) { const ca = Math.cos(axis), sa = Math.sin(axis); for (const [u, v] of [[-1.4, -1.4], [1.4, -1.4], [1.4, 1.4], [-1.4, 1.4]]) add(POST, [p[0] + u * ca - v * sa, p[1] + u * sa + v * ca], y, axis); add(DECK, p, y + 2.4, axis); add(TANK, p, y + 2.62, 0); break; } }
      const want = Math.min(16, Math.max(2, Math.round(R.area / 55)));
      for (let t = 0, got = 0; t < want * 6 && got < want; t++) {
        const p = pick(); if (!p) break; let r = rnd(), K = KINDS.cond; for (const kk of Object.values(KINDS)) { r -= kk.w; if (r <= 0) { K = kk; break; } }
        const s = 0.85 + rnd() * 0.3, y = fits(p, K.size[0] * s / 2, K.size[2] * s / 2, axis, K === KINDS.rtu ? 0.9 : 0.5);
        if (y !== null) { add(K, p, y, axis, s); got++; }
      }
      roofs++;
    });
  }
  // the roofs themselves: the models' roof slabs were plain dark (no texture): a membrane over each one (its own triangles, 3 cm
  // up), a weathered bitumen / gravel surface in world-space UVs, so every roof differs and nothing repeats in step with the grid
  const mem = [];
  for (const b of list) {
    const R = roofTris(b.name, b.parts); if (!R.tris.length || R.area < 20) continue;
    for (const c of b.inst) {
      const [x0, y0, z0, yaw, sc = 1] = c, cy = Math.cos(yaw), sy = Math.sin(yaw);
      for (const t of R.tris) for (const [q, y] of [[t.a, t.ya[0]], [t.b, t.ya[1]], [t.c, t.ya[2]]]) mem.push(x0 + (q[0] * cy + q[1] * sy) * sc, y0 + y * sc + 0.03, z0 + (-q[0] * sy + q[1] * cy) * sc);
    }
  }
  if (mem.length) {
    const g = new THREE.BufferGeometry(), uv = new Float32Array(mem.length / 3 * 2), nrm = new Float32Array(mem.length);
    for (let i = 0; i < mem.length / 3; i++) { uv[i * 2] = mem[i * 3] / 5; uv[i * 2 + 1] = mem[i * 3 + 2] / 5; nrm[i * 3 + 1] = 1; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(mem, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.computeBoundingSphere();
    const RT = A && A.loadTexSet ? await A.loadTexSet('asphalt_worn').catch(() => null) : null;
    const m = new THREE.MeshStandardMaterial({ map: RT && RT.map, normalMap: RT && RT.normalMap, roughnessMap: RT && RT.armMap, color: 0x8e8c88, roughness: 1, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, envMapIntensity: 0.5 });
    const mesh = new THREE.Mesh(g, m); mesh.name = 'city:roofmembrane'; mesh.receiveShadow = true; mesh.frustumCulled = false; level.root.add(mesh);
  }
  // build: one instanced mesh per shape, colour per instance, a galvanised / weathered texture over all of it
  const T = A && A.loadTexSet ? await A.loadTexSet('metal_rail').catch(() => null) : null;
  const mat = new THREE.MeshStandardMaterial({ map: T && T.map, normalMap: T && T.normalMap, roughnessMap: T && T.armMap, roughness: 0.85, metalness: 0.35, envMapIntensity: 0.6 });
  const geos = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12) };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
  const stats = { roofs, membraneTris: mem.length / 9, ms: 0 };
  for (const kind of ['box', 'cyl']) {
    const L = put[kind]; stats[kind] = L.length; if (!L.length) continue;
    const im = new THREE.InstancedMesh(geos[kind], mat, L.length);
    L.forEach((u, i) => { M.compose(V.set(u[0], u[1], u[2]), Q.setFromAxisAngle(UP, u[3]), S.set(u[4], u[5], u[6])); im.setMatrixAt(i, M); im.setColorAt(i, C.set(u[7]).multiplyScalar(0.85 + hash(i * 1.7) * 0.3)); });
    im.castShadow = false; im.receiveShadow = true; im.computeBoundingSphere(); im.name = 'city:roofplant:' + kind; level.root.add(im);
  }
  stats.ms = Math.round(performance.now() - t0); return stats;
}

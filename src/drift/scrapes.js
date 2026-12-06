// [audit] Scrape marks on the barriers, laid on the barrier itself.
// A mark is a ribbon built from rays: every DU metres along the path the contact point took along the wall, ROWS level rays
// at the heights of the car's body are cast from the road side at the barrier's own drawn meshes (the rail chunks road.js
// tags userData.rail, through a BVH). Each hit is a vertex a few millimetres proud of the face it hit, so the mark follows
// the W-beam's ridges and troughs, the concrete's sloped safety shape, a dent, a turned-down terminal; a ray that misses (past
// the end of a run, over the top of the beam, under it, a barrier that is not drawn) leaves its quads out, so a mark never
// goes past the panel or into the air. The ribbon covers exactly the length the contact covered (plus the contact patch).
// The look is a shader over it: on steel, rubbed zinc, bright scratch lines and streaks of the car's paint (weaker in the
// troughs the car never reached), a dark gouge on a hard hit; on concrete, paint, black tire rubber low down, and chipped grit;
// on a tire wall, paint and rubbed rubber. The newest MAX_MARKS marks are kept (the oldest goes first).
import * as THREE from 'three';
import { MeshBVH, CENTER } from 'three-mesh-bvh';

const ROWS = 15, DU = 0.04, MAX_MARKS = 56, MAX_COLS = 600, NEAR = 0.6, FAR = 1.25, LIFT = 0.005;
const _ray = new THREE.Ray(), _inv = new THREE.Matrix4(), _nm = new THREE.Matrix3(), _n = new THREE.Vector3(), _q = new THREE.Vector3();
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

const GLSL_NOISE = `
float scH1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float scH2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float scN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(scH2(i), scH2(i + vec2(1.0, 0.0)), f.x), mix(scH2(i + vec2(0.0, 1.0)), scH2(i + vec2(1.0, 1.0)), f.x), f.y); }
`;
// vA = (u: m along the mark, h: m above the barrier's foot, row: 0..1 across the band, end taper 0..1)
// vB = (pressure 0..1, recess: m behind the column's front-most hit, seed, surface + hardness: 0 steel, 1 concrete, 2 rubber; fract = hardness)
const GLSL_SCRAPE = `
  float u = vA.x, h = vA.y, rw = vA.z, fe = vA.w, pr = vB.x, rec = vB.y, sd = vB.z, kd = floor(vB.w + 0.001), hd = fract(vB.w) / 0.9;
  vec3 paint = vColor.rgb;
  // ragged band edges, tapered ends, the recesses of a W-beam barely touched
  float rag = scN(vec2(u * 7.0 + sd * 13.0, sd)) * 0.6 + scN(vec2(u * 31.0, sd * 3.0 + 7.0)) * 0.4;
  float edge = min(rw, 1.0 - rw);
  float env = smoothstep(0.0, 0.22, edge - (rag - 0.5) * 0.16) * fe;
  if (kd < 0.5) env *= (1.0 - smoothstep(0.022, 0.05, rec)); else env *= (1.0 - smoothstep(0.02, 0.06, rec));
  float pz = pr * (0.55 + 0.45 * scN(vec2(u * 1.7 + sd * 5.0, 0.5)));
  // fine scratch lines running along the wall: 3.2 mm lanes, each on and off along its length, its own width and brightness
  float lane = h / 0.0032, lid = floor(lane), lf = fract(lane) - 0.5, lr = scH1(lid + sd * 91.7);
  float lon = smoothstep(0.52 - 0.3 * pz, 0.62 - 0.3 * pz, scN(vec2(u * (0.8 + lr * 4.0) + lr * 40.0, lid * 0.73)));
  float lw = 0.05 + 0.17 * scH1(lid * 1.7 + sd), fw = fwidth(lane);
  float line = lon * (1.0 - smoothstep(lw - fw, lw + fw, abs(lf)));
  line = mix(line, lon * lw * 0.9, smoothstep(0.35, 1.2, fw)) * (0.45 + 0.55 * lr);
  // smears of the car's paint: long streaks, thickest where the contact pressed hardest
  float pst = scN(vec2(u * 0.9 + sd * 3.1, h * 34.0)) * 0.65 + scN(vec2(u * 4.0, h * 90.0)) * 0.35;
  float pM = smoothstep(0.62 - 0.22 * pz, 0.8 - 0.22 * pz, pst);
  vec4 L = vec4(0.0); float scM = 0.0, scR = 0.0, aa;
  if (kd < 0.5) {   // galvanized / painted steel
    aa = env * min(1.0, pz * 1.3) * (0.5 + 0.5 * scN(vec2(u * 5.0, h * 70.0)));                   // the weathered zinc rubbed back to a lighter, brighter metal
    L.rgb = vec3(0.66, 0.67, 0.68) * aa; L.a = aa; scM = 0.95 * aa; scR = 0.38 * aa;
    aa = env * smoothstep(0.6, 0.82, scN(vec2(u * 0.6 + sd * 4.0, h * 22.0))) * (0.5 + 0.5 * pz) * 0.8;   // black smears of bumper plastic and tire rubber
    L.rgb = L.rgb * (1.0 - aa) + vec3(0.03, 0.03, 0.032) * aa; L.a += aa * (1.0 - L.a); scM = scM * (1.0 - aa); scR = scR * (1.0 - aa) + 0.7 * aa;
    aa = env * pM * (0.55 + 0.35 * pz);                                                   // the car's paint on the beam
    L.rgb = L.rgb * (1.0 - aa) + paint * aa; L.a += aa * (1.0 - L.a); scM = scM * (1.0 - aa); scR = scR * (1.0 - aa) + 0.5 * aa;
    aa = env * line * (0.8 + 0.2 * pz);                                                  // bright scratched zinc and steel, cutting through it all
    L.rgb = L.rgb * (1.0 - aa) + vec3(0.95, 0.95, 0.96) * aa; L.a += aa * (1.0 - L.a); scM = scM * (1.0 - aa) + aa; scR = scR * (1.0 - aa) + 0.14 * aa;
    aa = env * hd * smoothstep(0.58, 0.8, scN(vec2(u * 1.3 + sd, h * 16.0))) * (1.0 - smoothstep(0.12, 0.42, abs(rw - 0.5)));   // a gouge with black bumper plastic in it
    L.rgb = L.rgb * (1.0 - aa) + vec3(0.025) * aa; L.a += aa * (1.0 - L.a); scM = scM * (1.0 - aa); scR = scR * (1.0 - aa) + 0.75 * aa;
  } else {          // concrete (and a tire wall)
    float rub = kd > 1.5 ? 1.0 : 0.0;
    aa = env * pz * (1.0 - rub) * (0.3 + 0.45 * scN(vec2(u * 6.0, h * 50.0)));             // the face rubbed clean: paler cement
    L.rgb = vec3(0.6, 0.58, 0.54) * aa; L.a = aa; scR = 0.95 * aa;
    aa = env * (rub > 0.5 ? 0.85 : 0.6) * smoothstep(0.5, 0.75, scN(vec2(u * 0.7 + sd * 2.0, h * 9.0))) * mix(1.0 - smoothstep(0.2, 0.42, h), 0.25, rub);   // black tire rubber, low down
    L.rgb = L.rgb * (1.0 - aa) + vec3(0.018, 0.017, 0.016) * aa; L.a += aa * (1.0 - L.a); scR = scR * (1.0 - aa) + 0.72 * aa;
    aa = env * pM * (0.5 + 0.35 * pz);                                                    // paint, thin where it barely touched
    L.rgb = L.rgb * (1.0 - aa) + paint * aa; L.a += aa * (1.0 - L.a); scR = scR * (1.0 - aa) + 0.55 * aa;
    aa = env * line * 0.55 * (1.0 - rub);                                                // fine grooves cut by the car's hard edges
    L.rgb = L.rgb * (1.0 - aa) + vec3(0.7, 0.68, 0.64) * aa; L.a += aa * (1.0 - L.a); scR = scR * (1.0 - aa) + 0.9 * aa;
    // chipped grit: a few fresh pale flakes knocked out of the face where it pressed hardest, each its own size, place and
    // shape (stretched along the scrape), a dark broken lip under it; none on a tire wall, gone to a faint speckle far away
    vec2 cq = vec2(u * 0.35, h) * 60.0, cc = floor(cq); float ch = scH2(cc + sd), cs = scH2(cc + sd + 3.7);
    vec2 cf = fract(cq) - vec2(0.2 + 0.6 * scH2(cc + 1.3), 0.2 + 0.6 * scH2(cc + 7.1)); cf.x *= 0.7;
    float crad = 0.05 + 0.13 * cs, chipOn = (1.0 - rub) * env * step(0.975 - 0.03 * pz * pz - 0.025 * hd, ch);
    float chFar = 1.0 - smoothstep(0.4, 1.0, fwidth(cq.y));
    float cr = 1.0 - smoothstep(crad * 0.7, crad, length(cf)), lip = (1.0 - smoothstep(crad, crad * 1.35, length(cf + vec2(0.0, 0.03)))) - cr;
    aa = chipOn * chFar * clamp(lip, 0.0, 1.0) * 0.7; L.rgb = L.rgb * (1.0 - aa) + vec3(0.12, 0.115, 0.11) * aa; L.a += aa * (1.0 - L.a); scR = scR * (1.0 - aa) + 0.95 * aa;
    aa = chipOn * mix(0.15, 1.0, chFar) * cr; L.rgb = L.rgb * (1.0 - aa) + vec3(0.78, 0.76, 0.71) * aa; L.a += aa * (1.0 - L.a); scR = scR * (1.0 - aa) + 0.98 * aa;
  }
  diffuseColor = vec4(L.a > 1e-4 ? L.rgb / max(L.a, 1e-4) : vec3(0.5), clamp(L.a, 0.0, 1.0));
  float scA = max(L.a, 1e-4); scM = clamp(scM / scA, 0.0, 1.0); scR = clamp(scR / scA, 0.08, 1.0);
`;

function scrapeMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.5, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.FrontSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec4 aA;\nattribute vec4 aB;\nvarying vec4 vA;\nvarying vec4 vB;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vA = aA; vB = aB;');
    sh.fragmentShader = 'varying vec4 vA;\nvarying vec4 vB;\n' + sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL_NOISE)
      .replace('#include <color_fragment>', GLSL_SCRAPE)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = scR;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = scM;');
  };
  mat.customProgramCacheKey = () => 'scrapeRibbon';
  return mat;
}

function surfOf(mesh) { const R = mesh.userData.rail || {}; if (R.surf === 'rubber' || R.kind === 'tires') return 2; return R.kind === 'concrete' || R.kind === 'circuit' ? 1 : 0; }

class Mark {
  constructor(mat, cap) {
    this.cap = 0; this.n = 0; this.geo = new THREE.BufferGeometry(); this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.name = 'impacts:scrape'; this.mesh.receiveShadow = true; this.mesh.castShadow = false; this.mesh.renderOrder = 2;
    this.cols = []; this.box = new THREE.Box3(); this._grow(cap);
  }
  _grow(cap) {
    const V = cap * ROWS, g = this.geo, old = this.cap ? { p: g.attributes.position.array, nm: g.attributes.normal.array, c: g.attributes.color.array, a: g.attributes.aA.array, b: g.attributes.aB.array, i: g.index.array } : null;
    const P = new Float32Array(V * 3), N = new Float32Array(V * 3), C = new Float32Array(V * 3), A = new Float32Array(V * 4), B = new Float32Array(V * 4), I = new Uint32Array(Math.max(1, cap - 1) * (ROWS - 1) * 6);
    if (old) { P.set(old.p); N.set(old.nm); C.set(old.c); A.set(old.a); B.set(old.b); I.set(old.i); g.dispose(); }   // (dispose first: the old GL buffers go)
    for (const k of ['position', 'normal', 'color', 'aA', 'aB']) if (g.attributes[k]) g.deleteAttribute(k);
    g.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aA', new THREE.BufferAttribute(A, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aB', new THREE.BufferAttribute(B, 4));
    g.setIndex(new THREE.BufferAttribute(I, 1).setUsage(THREE.DynamicDrawUsage)); g.setDrawRange(0, this.n > 1 ? (this.n - 1) * (ROWS - 1) * 6 : 0);
    this.cap = cap;
  }
}

export class Scrapes {
  constructor(level) { this.level = level; this.marks = []; this.cur = null; this.mat = null; this.group = null; this.time = 0; this.warmMesh = null; }
  _setup() {
    if (this.group) return;
    this.mat = scrapeMaterial(); this.group = new THREE.Group(); this.group.name = 'impacts:scuffs'; this.level.root.add(this.group);
  }
  // a stand-in drawn (zero area) while the loading card compiles the scene, so the first real mark costs no compile
  warm() {
    this._setup(); if (this.warmMesh) return this.warmMesh;
    const M = new Mark(this.mat, 2), p = M.geo.attributes.position.array, cam = this.level.road && this.level.road.pt ? this.level.road.pt(0, 0, 0, {}) : { x: 0, y: 0, z: 0 };
    for (let k = 0; k < 2 * ROWS; k++) { p[k * 3] = cam.x; p[k * 3 + 1] = cam.y - 50; p[k * 3 + 2] = cam.z; }
    M.n = 2; M.geo.index.array.fill(0); M.geo.setDrawRange(0, 6); M.mesh.frustumCulled = false; this.group.add(M.mesh);
    return (this.warmMesh = M.mesh);
  }
  unwarm() { if (this.warmMesh) { this.group.remove(this.warmMesh); this.warmMesh.geometry.dispose(); this.warmMesh = null; } }

  // the first hit of a level ray from (x, y, z) along (dx, 0, dz) on the drawn barrier meshes near it: { x, y, z, nx, ny, nz, d, surf }
  _cast(rails, x, y, z, dx, dz, far, out) {
    let best = null;
    for (const R of rails) {
      const b = R.box; if (x < b.min.x - 1 || x > b.max.x + 1 || z < b.min.z - 1 || z > b.max.z + 1) continue;
      const g = R.mesh.geometry; if (!g.attributes.position || !g.index) continue;
      if (R.bvhGeo !== g) { R.bvh = new MeshBVH(g, { strategy: CENTER, maxLeafTris: 8 }); R.bvhGeo = g; }
      R.mesh.updateMatrixWorld(); _inv.copy(R.mesh.matrixWorld).invert();
      _ray.origin.set(x, y, z).applyMatrix4(_inv); _ray.direction.set(dx, 0, dz).transformDirection(_inv);
      const h = R.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, far);
      if (!h) continue;
      _q.copy(h.point).applyMatrix4(R.mesh.matrixWorld); const d = Math.hypot(_q.x - x, _q.y - y, _q.z - z);
      if (best && d >= best.d) continue;
      _nm.getNormalMatrix(R.mesh.matrixWorld); _n.copy(h.face.normal).applyMatrix3(_nm).normalize(); if (_n.x * dx + _n.z * dz > 0) _n.negate();
      best = out; out.x = _q.x; out.y = _q.y; out.z = _q.z; out.nx = _n.x; out.ny = _n.y; out.nz = _n.z; out.d = d; out.surf = surfOf(R.mesh);
    }
    return best;
  }
  // one column of the ribbon: rays at ROWS heights from yLo to yHi at (cx, cz), cast along -(nx, nz)
  _column(M, j, rails, c) {
    const P = M.geo.attributes.position.array, N = M.geo.attributes.normal.array, A = M.geo.attributes.aA.array, B = M.geo.attributes.aB.array, C = M.geo.attributes.color.array;
    const hit = this._hit || (this._hit = {}), dmin = { v: 1e9 }, rows = c.rows || (c.rows = new Float32Array(ROWS)), ok = c.ok || (c.ok = new Uint8Array(ROWS));
    for (let r = 0; r < ROWS; r++) {
      const y = c.yLo + (c.yHi - c.yLo) * r / (ROWS - 1), v = j * ROWS + r;
      const h = this._cast(rails, c.x + c.nx * NEAR, y, c.z + c.nz * NEAR, -c.nx, -c.nz, FAR, hit);
      // only the barrier's face: a hit well behind the line (a post, the far side of a gap) or in front of it is not this face
      if (!h || h.d < NEAR - 0.35 || h.d > NEAR + 0.5 || h.ny > 0.85 || h.ny < -0.6) { ok[r] = 0; continue; }
      ok[r] = 1; rows[r] = h.d; if (h.d < dmin.v) dmin.v = h.d;
      P[v * 3] = h.x + h.nx * LIFT; P[v * 3 + 1] = h.y + h.ny * LIFT; P[v * 3 + 2] = h.z + h.nz * LIFT;
      N[v * 3] = h.nx; N[v * 3 + 1] = h.ny; N[v * 3 + 2] = h.nz;
      A[v * 4] = c.u; A[v * 4 + 1] = y - c.y0; A[v * 4 + 2] = r / (ROWS - 1); A[v * 4 + 3] = 1;
      B[v * 4] = c.pr; B[v * 4 + 2] = M.seed; B[v * 4 + 3] = h.surf + M.hard * 0.9;
      C[v * 3] = M.paint.r; C[v * 3 + 1] = M.paint.g; C[v * 3 + 2] = M.paint.b;
      M.box.expandByPoint(_q.set(h.x, h.y, h.z));
    }
    for (let r = 0; r < ROWS; r++) if (ok[r]) B[(j * ROWS + r) * 4 + 1] = rows[r] - dmin.v;
    let any = 0; for (let r = 0; r < ROWS; r++) any += ok[r];
    return any;
  }
  // the quads between columns j-1 and j: only where all four corners hit the same face (no bridging a gap or a step)
  _quads(M, j) {
    const I = M.geo.index.array, a = M.cols[j - 1], b = M.cols[j]; let o = (j - 1) * (ROWS - 1) * 6;
    for (let r = 0; r < ROWS - 1; r++, o += 6) {
      const v0 = (j - 1) * ROWS + r, v1 = v0 + 1, v2 = j * ROWS + r, v3 = v2 + 1;
      const good = a.ok[r] && a.ok[r + 1] && b.ok[r] && b.ok[r + 1] && Math.abs(a.rows[r] - a.rows[r + 1]) < 0.09 && Math.abs(b.rows[r] - b.rows[r + 1]) < 0.09 && Math.abs(a.rows[r] - b.rows[r]) < 0.09 && Math.abs(a.rows[r + 1] - b.rows[r + 1]) < 0.09;
      if (good) { I[o] = v0; I[o + 1] = v2; I[o + 2] = v1; I[o + 3] = v1; I[o + 4] = v2; I[o + 5] = v3; } else I.fill(v0, o, o + 6);
    }
  }
  // the end taper: the first TS0 m come in quickly (the impact), the last TS1 m behind the head fade out
  _taper(M, j0) {
    const A = M.geo.attributes.aA.array, u0 = M.cols[0].u, u1 = M.cols[M.n - 1].u;
    for (let j = Math.max(0, j0); j < M.n; j++) { const u = M.cols[j].u, f = clamp((u - u0) / 0.03, 0, 1) * clamp((u1 - u) / 0.07, 0, 1); for (let r = 0; r < ROWS; r++) A[(j * ROWS + r) * 4 + 3] = Math.max(0.0, f); }
  }
  _push(M, rails, c) {
    if (M.n >= M.cap) { if (M.cap >= MAX_COLS) return false; M._grow(Math.min(MAX_COLS, M.cap * 2)); }
    const j = M.n; M.cols[j] = c; M.n++;
    this._column(M, j, rails, c); if (j > 0) this._quads(M, j);
    return true;
  }
  _commit(M, j0) {
    // (several physics steps a frame: the range still waiting for upload is widened, not replaced)
    const g = M.geo, j = Math.max(0, j0 - 1), range = (at, a, b) => { const q = at.updateRanges[0]; if (q) { a = Math.min(a, q.start); at.clearUpdateRanges(); } at.addUpdateRange(a, Math.max(0, b - a)); at.needsUpdate = true; };
    for (const k of ['position', 'normal', 'color', 'aA', 'aB']) { const at = g.attributes[k]; range(at, j * ROWS * at.itemSize, M.n * ROWS * at.itemSize); }
    range(g.index, j * (ROWS - 1) * 6, Math.max(0, M.n - 1) * (ROWS - 1) * 6); g.setDrawRange(0, M.n > 1 ? (M.n - 1) * (ROWS - 1) * 6 : 0);
    if (!M.box.isEmpty()) { g.boundingSphere = g.boundingSphere || new THREE.Sphere(); M.box.getBoundingSphere(g.boundingSphere); }
  }

  // a barrier contact: (px, pz) on the wall line, (nx, nz) toward the road, dv the impulse's speed change, vt the speed along the
  // wall, v the car, rails impacts.js's index of the drawn barrier meshes, paint the car's paint (linear)
  add(px, pz, nx, nz, dv, vt, v, rails, y0, paint, now) {
    if (!(dv > 0.25 || vt > 2.5) || !rails.length) return;
    this._setup(); this.time = now;
    const hard = dv > 1.6, tx = -nz, tz = nx, vs = v.vx * tx + v.vz * tz, dir = Math.abs(vs) > 0.5 ? Math.sign(vs) : (this.cur ? this.cur.dir : 1);
    const pr = clamp(0.25 + dv * 0.1 + Math.abs(vt) * 0.012, 0.2, 1), patch = hard ? 0.1 + Math.min(0.15, dv * 0.015) : 0.05;
    const C = this.cur;
    if (C && now - C.t < 0.2 && C.nx * nx + C.nz * nz > 0.85) {
      const al = (px - C.hx) * C.tx * C.dir + (pz - C.hz) * C.tz * C.dir, lat = Math.abs((px - C.hx) * C.nx + (pz - C.hz) * C.nz);
      if (al > -1.0 && al < 1.6 && lat < 0.6) {                     // the same touch carried on: the ribbon grows to the new contact point
        C.t = now; C.nx = nx; C.nz = nz; C.tx = tx; C.tz = tz; if (hard && !C.M.hard) C.M.hard = 0.6;
        const goal = al + patch;
        if (goal > DU * 0.5) this._extend(C, goal, rails, pr, y0);
        return;
      }
    }
    // a new mark: the band of the car's body that met it (a hard hit: the bumper; a slide: the flank, the tires on a low wall)
    const M = this.spare || new Mark(this.mat, 24); this.spare = null; M.seed = Math.random() * 97; M.hard = hard ? clamp((dv - 1.6) / 6, 0.2, 1) : 0; M.paint = paint;
    const yb = v.y !== undefined && Math.abs(v.y - y0) < 0.6 ? v.y : y0, R = Math.random;
    const yLo = yb + (hard ? 0.22 : 0.06) + R() * 0.06, yHi = yb + (hard ? 0.58 : 0.72) + R() * 0.08;
    const c = { M, dir, nx, nz, tx, tz, hx: px - tx * dir * patch, hz: pz - tz * dir * patch, u: 0, t: now, yLo, yHi, y0: yb };
    this._push(M, rails, { x: c.hx, z: c.hz, nx, nz, yLo, yHi, y0: yb, u: 0, pr });
    this._extend(c, 2 * patch, rails, pr, y0);
    let hits = 0; for (let j = 0; j < M.n; j++) for (let r = 0; r < ROWS; r++) hits += M.cols[j].ok[r];
    if (!hits) { M.n = 0; M.cols.length = 0; M.box.makeEmpty(); M.geo.setDrawRange(0, 0); this.spare = M; this.cur = null; return; }   // nothing drawn there (a hidden barrier, past a run's end): no mark
    if (this.marks.length >= MAX_MARKS) { const o = this.marks.shift(); this.group.remove(o.mesh); o.geo.dispose(); }
    this.group.add(M.mesh); this.marks.push(M); this.cur = c;
  }
  // grow mark C by `goal` m along the wall from its head, a column every DU
  _extend(C, goal, rails, pr, y0) {
    const M = C.M, j0 = M.n - 1, steps = Math.floor(goal / DU + 1e-6); if (steps <= 0) return;
    const last = M.cols[M.n - 1];
    for (let k = 1; k <= steps; k++) {
      const f = k / steps, nx = last.nx + (C.nx - last.nx) * f, nz = last.nz + (C.nz - last.nz) * f, l = Math.hypot(nx, nz) || 1;
      const x = C.hx + C.tx * C.dir * DU * k, z = C.hz + C.tz * C.dir * DU * k, prc = last.pr + (pr - last.pr) * f;
      if (!this._push(M, rails, { x, z, nx: nx / l, nz: nz / l, yLo: C.yLo, yHi: C.yHi, y0: C.y0, u: last.u + DU * k, pr: prc })) break;
    }
    const h = M.cols[M.n - 1]; C.hx = h.x; C.hz = h.z; C.u = h.u;
    this._taper(M, j0 - 3); this._commit(M, j0 - 3);
  }
  // after a dent: the columns of every mark near (px, pz) cast again onto the bent beam
  reproject(px, pz, R, rails) {
    for (const M of this.marks) {
      const b = M.box; if (px < b.min.x - R || px > b.max.x + R || pz < b.min.z - R || pz > b.max.z + R) continue;
      let j0 = -1, j1 = -1;
      for (let j = 0; j < M.n; j++) { const c = M.cols[j]; if (Math.hypot(c.x - px, c.z - pz) < R + 0.15) { if (j0 < 0) j0 = j; j1 = j; this._column(M, j, rails, c); } }
      if (j0 < 0) continue;
      for (let j = Math.max(1, j0); j <= Math.min(M.n - 1, j1 + 1); j++) this._quads(M, j);
      this._taper(M, j0); this._commit(M, j0);
    }
  }
}

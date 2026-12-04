// FULL LOCK — cosmetic car damage: dents, scrapes, a loose bumper, broken lamps. Looks only: the physics never sees it.
//
//   const dmg = new CarDamage(model);                  // model from loadCar() (carmodel.js); any GLB layout
//   veh.contact(...) -> dmg.hit(px, pz, nx, nz, dv, veh) // world contact point, normal out of the obstacle, impact dv (m/s)
//   dmg.update(dt);                                     // once per frame after the car is posed (no-op on a clean car)
//   dmg.reset();                                        // restart, R, respawn, garage: the car is clean again
//   dmg.dispose();
//
// Dents: the body meshes' vertices are pushed in around the contact (an ellipsoid bump with a crumpled edge, depth and size
// from the impact), normals bent with the slope of the dent so the paint reflections wrinkle. Each mesh gets its own copy
// of position / normal the first time it is dented (the GLB's buffers are shared between instances) and only the changed
// range is uploaded. Displacement is capped per vertex so a wreck still reads as the car. Vertices are found through a
// coarse grid in body space built in idle time after the car loads, so a hit touches only the bodywork near it.
// Scrapes: up to DMG_N (carmodel.js) patches in the paint shader (carmodel.js) that grow along the wall while the car slides on it.
// [gapE] Two measures per patch: `k`, how scuffed the clear coat is (taps and light rubs only haze it and leave fine scratches),
// and `hard`, the worst blow it took (plus long hard slides): only that cuts through the color to primer and, on the hardest
// hits, bare metal. The paint shader's body frame is taken from this frame's pose (it lagged a frame and swam at speed).
// Bumper: after big front / rear hits the lower nose / tail sags and pulls out on the side that was hit.
// Lamps: hard front / rear hits crack the lens on that side; the lamp dims and flickers, then goes out (carmodel.js
// setLampDamage: emission, glow sprites; carfx.js: the night beams; carbeams.js: the light shafts).
import * as THREE from 'three';

const SKIP_ROLES = new Set(['interior', 'engine', 'tire', 'rim', 'wheel', 'disc', 'caliper']);
const CELL = 0.25, CAP = 0.15;
const cellKey = (x, y, z) => ((Math.floor(x / CELL) + 64) * 128 + (Math.floor(y / CELL) + 64)) * 128 + (Math.floor(z / CELL) + 64);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const idle = (f) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 400 }) : setTimeout(f, 30));
const _m = new THREE.Matrix4(), _v = new THREE.Vector3();

export class CarDamage {
  constructor(model) {
    this.model = model; this.body = model.body || model.root;
    const d = model.dims || {}, e = model.entry || {};
    this.len = d.length || 4.5; this.width = d.width || 1.9; this.height = d.height || 1.3;
    this.front = d.front ?? -this.len / 2; this.rear = d.rear ?? this.len / 2;
    this.y0 = clamp(this.height * 0.38, 0.32, 0.55);                       // where a wall or post bites: bumper / sill height
    const hl = (e.lampGlow && e.lampGlow.head && e.lampGlow.head[0]) || (e.headlights && e.headlights[0]);
    this.lampY = hl ? hl[1] : this.height * 0.48;
    this.meshes = null; this.ready = false; this._building = false;
    this.queue = []; this.spots = []; this.jobs = []; this.damaged = false;
    this.sag = [0, 0]; this.sagSide = [0, 0];                              // front, rear: 0..1 and the side it hangs to
    this.lamp = { head: [1, 1], tail: [1, 1], crackHead: [0, 0], crackTail: [0, 0] };
    this.crack = { head: [0, 0], tail: [0, 0] }; this.t = 0;
    this.paint = (model.paintMaterials || []).map((m) => m.userData.dmg).filter(Boolean);
    this.maxSpots = this.paint.length ? this.paint[0].uDmgA.value.length : 12;     // carmodel.js DMG_N
    idle(() => this.prepare(true));
  }

  // ------------------------------------------------------------------------------------------------ mesh index
  prepare(chunked) {
    if (this.ready || (this._building && chunked) || !this.model) return;
    this._building = true;
    const body = this.body, skip = new Set(this.model.hubs || []), list = [];
    body.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(body.matrixWorld).invert();
    body.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position || o.isInstancedMesh || o.isSkinnedMesh) return;
      for (let p = o; p && p !== body; p = p.parent) if (skip.has(p) || p.name === 'driver') return;
      const role = o.userData.role || (Array.isArray(o.material) ? o.material[0] : o.material)?.userData?.role;
      if (SKIP_ROLES.has(role)) return;
      list.push(o);
    });
    const out = []; let i = 0, gen = null;
    const step = () => {
      if (!this.model || (chunked && this.ready)) return;
      const t0 = performance.now();
      while (i < list.length && (!chunked || performance.now() - t0 < 3)) {
        gen = gen || this.index(list[i], inv);
        const r = gen.next(); if (r.done) { if (r.value) out.push(r.value); gen = null; i++; }
      }
      if (i < list.length) { idle(step); return; }
      this.meshes = out; this.ready = true; this._building = false;
    };
    step();
  }
  // a generator: yields every 16k vertices so the idle-time build never holds a frame
  *index(mesh, inv) {
    const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, n = P.count;
    const toBody = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld), fromBody = new THREE.Matrix4().copy(toBody).invert();
    const ident = toBody.equals(_m.identity());
    const bp = new Float32Array(n * 3), pos0 = ident ? bp : new Float32Array(n * 3), nrm0 = N ? new Float32Array(n * 3) : null, grid = new Map();
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < n; k++) {
      _v.set(P.getX(k), P.getY(k), P.getZ(k));
      if (!ident) { pos0[k * 3] = _v.x; pos0[k * 3 + 1] = _v.y; pos0[k * 3 + 2] = _v.z; _v.applyMatrix4(toBody); }
      if (nrm0) { nrm0[k * 3] = N.getX(k); nrm0[k * 3 + 1] = N.getY(k); nrm0[k * 3 + 2] = N.getZ(k); }
      bp[k * 3] = _v.x; bp[k * 3 + 1] = _v.y; bp[k * 3 + 2] = _v.z;
      if (_v.x < x0) x0 = _v.x; if (_v.y < y0) y0 = _v.y; if (_v.z < z0) z0 = _v.z; if (_v.x > x1) x1 = _v.x; if (_v.y > y1) y1 = _v.y; if (_v.z > z1) z1 = _v.z;
      const key = cellKey(_v.x, _v.y, _v.z); let c = grid.get(key); if (!c) grid.set(key, (c = [])); c.push(k);
      if ((k & 16383) === 16383) yield;
    }
    if (!n) return null;
    const cells = new Map(); for (const [k, v] of grid) cells.set(k, Int32Array.from(v));
    return { mesh, geo0: g, geo: null, n, bp, pos0, nrm0, cells, box: [x0, y0, z0, x1, y1, z1], ident, toBody, fromBody, disp: null, lo: Infinity, hi: -1 };
  }
  // own position / normal buffers for this mesh (index, uvs and the rest stay shared with the GLB)
  own(M) {
    if (!M.geo) {
      const g0 = M.geo0, c = new THREE.BufferGeometry();
      if (g0.index) c.setIndex(g0.index);
      for (const k in g0.attributes) if (k !== 'position' && k !== 'normal') c.setAttribute(k, g0.attributes[k]);
      for (const gr of g0.groups) c.addGroup(gr.start, gr.count, gr.materialIndex);
      c.drawRange.start = g0.drawRange.start; c.drawRange.count = g0.drawRange.count;
      c.setAttribute('position', new THREE.BufferAttribute(M.pos0.slice(), 3));
      if (M.nrm0) c.setAttribute('normal', new THREE.BufferAttribute(M.nrm0.slice(), 3));
      if (!g0.boundingSphere) g0.computeBoundingSphere();
      c.boundingSphere = g0.boundingSphere.clone(); c.boundingSphere.radius += 0.2;
      if (g0.boundingBox) { c.boundingBox = g0.boundingBox.clone(); c.boundingBox.expandByScalar(0.2); }
      M.geo = c; M.disp = new Float32Array(M.n * 3);
    }
    if (M.mesh.geometry !== M.geo) M.mesh.geometry = M.geo;
    return M.geo;
  }

  // ------------------------------------------------------------------------------------------------ hits
  // world contact (px, pz), normal (nx, nz) pointing out of the obstacle into the car, dv = impact speed change (m/s)
  hit(px, pz, nx, nz, dv, v) {
    if (!this.model || !(dv > 0.12) || this.queue.length > 24) return;
    const sh = Math.sin(v.h), ch = Math.cos(v.h), dx = px - v.x, dz = pz - v.z;
    const bx = -dx * ch + dz * sh, bz = -(dx * sh + dz * ch);
    const ux = -nx * ch + nz * sh, uz = -(nx * sh + nz * ch);
    const slide = Math.abs(v.vx * -nz + v.vz * nx);                         // speed along the wall: how far a scrape runs
    this.queue.push({ x: bx, z: bz, ux, uz, dv, slide });
  }

  update(dt) {
    if (!this.model) return;
    this.t += dt;
    if (this.queue.length) {
      const q = this.queue; this.queue = [];
      // contacts of one frame at the same corner are one hit: keep the hardest
      const hits = [];
      for (const h of q) { const o = hits.find((a) => Math.hypot(a.x - h.x, a.z - h.z) < 0.3); if (!o) hits.push(h); else { if (h.dv > o.dv) Object.assign(o, { ...h, slide: Math.max(o.slide, h.slide) }); o.n = (o.n || 1) + 1; } }
      for (const h of hits) this.apply(h);
    }
    if (this.jobs.length) this.pump(2.5);
    if (this.damaged) {
      if (this.paint.length) { this.body.updateWorldMatrix(true, false); _m.copy(this.body.matrixWorld).invert(); for (const D of this.paint) D.uDmgInv.value.copy(_m); }   // [gapE] this frame's pose, not last frame's
      this.lamps(dt);
    }
  }

  apply(h) {
    const y = this.y0, ul = Math.hypot(h.ux, h.uz) || 1, ux = h.ux / ul, uz = h.uz / ul;
    this.damaged = true;
    this.snap(h, y);
    this.scrape(h, y, ux, uz);
    if (h.dv > 1.8) this.dent(h.x, y, h.z, ux, uz, h.dv);   // [gapE] a tap leaves the panel straight (was 0.9: 3 mm ripples from kisses)
    // nose or tail: lamps and the bumper
    const atFront = h.z < this.front * 0.55, atRear = h.z > this.rear * 0.55, side = Math.abs(h.x) < this.width * 0.14 ? 0 : Math.sign(h.x);
    // [lights] a lens cracks only in a hard hit on that corner (>= ~25 km/h of impact): 7 m/s starts the loose-contact flicker
    // (0.4), ~13 m/s puts it out (0.9). Taken as the worst hit so far, not a sum: scrapes and taps never add up to a crack
    // (they did at 3.2 m/s each, so a few wall kisses in a drift left the lamps flickering).
    if ((atFront || atRear) && h.dv > 6.9) {
      const c = atFront ? this.crack.head : this.crack.tail, k = Math.min(1.2, 0.4 + (h.dv - 6.9) / 12);
      if (side <= 0) c[0] = Math.max(c[0], k * (side ? 1 : 0.85)); if (side >= 0) c[1] = Math.max(c[1], k * (side ? 1 : 0.85));
    }
    if ((atFront || atRear) && h.dv > 4.5) {
      const e = atFront ? 0 : 1, was = this.sag[e];
      this.sag[e] = Math.min(1, was + (h.dv - 4) / 10);
      if (!was) this.sagSide[e] = side || (Math.random() < 0.5 ? -1 : 1);
      this.bumper(e, this.sag[e] - was);
    }
  }

  // the physics hits the corners of a box around the car: move the contact onto the nearest bodywork at bumper height
  snap(h, y) {
    if (!this.ready) this.prepare(false);
    let best = 0.8 * 0.8, bx = h.x, bz = h.z;
    for (const M of this.meshes || []) {
      const b = M.box; if (b[3] < h.x - 0.8 || b[0] > h.x + 0.8 || b[5] < h.z - 0.8 || b[2] > h.z + 0.8 || b[4] < y - 0.2 || b[1] > y + 0.2) continue;
      for (let ix = Math.floor((h.x - 0.8) / CELL); ix <= Math.floor((h.x + 0.8) / CELL); ix++) for (let iy = Math.floor((y - 0.2) / CELL); iy <= Math.floor((y + 0.2) / CELL); iy++) for (let iz = Math.floor((h.z - 0.8) / CELL); iz <= Math.floor((h.z + 0.8) / CELL); iz++) {
        const cell = M.cells.get(((ix + 64) * 128 + (iy + 64)) * 128 + (iz + 64)); if (!cell) continue;
        for (let j = 0; j < cell.length; j++) {
          const k3 = cell[j] * 3, dy = M.bp[k3 + 1] - y; if (dy * dy > 0.04) continue;
          const dx = M.bp[k3] - h.x, dz = M.bp[k3 + 2] - h.z, d = dx * dx + dz * dz; if (d < best) { best = d; bx = M.bp[k3]; bz = M.bp[k3 + 2]; }
        }
      }
    }
    h.x = bx; h.z = bz;
  }

  // a streaky scrape patch that grows along the wall while the car rubs on it
  scrape(h, y, ux, uz) {
    // the wall's direction in the body frame, pointing from the contact back along the body
    let tx = -uz, tz = ux; if (tx * -h.x + tz * -h.z < 0) { tx = -tx; tz = -tz; }
    const S = this.spots, grow = 0.012 + 0.03 * Math.max(0, h.dv - 0.4), sev = smooth(3.5, 11, h.dv);   // [gapE] scuff per contact; severity of this blow
    let s = S.find((p) => Math.hypot(p.cx - h.x, p.cz - h.z) < 0.45 && p.ux * ux + p.uz * uz > 0.7);
    if (!s) {
      if (S.length >= this.maxSpots) s = S.reduce((a, b) => (a.k < b.k ? a : b));
      else { s = {}; S.push(s); }
      Object.assign(s, { cx: h.x, cz: h.z, ux, uz, tx, tz, len: 0.12, k: 0, r: 0.07, hard: 0 });
    }
    s.k = Math.min(1, s.k + grow * Math.min(h.n || 1, 3) * 0.6);
    s.hard = Math.min(1, Math.max(s.hard, sev) + (h.slide > 9 && h.dv > 0.6 ? 0.004 * Math.min(h.n || 1, 3) : 0));   // a long hard slide wears through too
    s.len = Math.min(this.len * 0.42, s.len + h.slide * (1 / 120) * (h.n || 1) * 0.8 + h.dv * 0.02);
    s.r = Math.min(0.24, 0.09 + s.k * 0.1 + h.dv * 0.008);
    this.pushSpots();
  }
  pushSpots() {
    const S = this.spots;
    for (const D of this.paint) {
      D.uDmgN.value = S.length;
      S.forEach((s, i) => {
        D.uDmgA.value[i].set(s.cx + s.tx * s.len * 0.5, this.y0 + 0.02, s.cz + s.tz * s.len * 0.5, s.r);
        D.uDmgB.value[i].set(s.tx, s.hard, s.tz, s.len * 0.5 + 0.06);   // [gapE] y: hardness (carmodel.js DMG_FRAG)
        D.uDmgC.value[i].set(s.ux, 0, s.uz, s.k);
      });
    }
  }

  // push the bodywork in around (cx, cy, cz) along (ux, 0, uz)
  dent(cx, cy, cz, ux, uz, dv) {
    if (!this.ready) this.prepare(false);
    const A = Math.min(0.1, 0.011 * (dv - 1.4)), R = Math.min(0.5, 0.2 + 0.03 * dv), R2 = R * R, iy = 1 / 0.72;
    const ph = (cx * 3.1 + cz * 1.7) % 6.283;                               // every dent creases differently
    const s = (x, y, z) => {
      const dx = x - cx, dy = (y - cy) * iy, dz = z - cz, r2 = (dx * dx + dy * dy + dz * dz) / R2;
      if (r2 >= 1) return 0;
      const w = (1 - r2) * (1 - r2), cr = 0.62 + 0.38 * Math.sin(x * 23 + ph + 2.3 * Math.sin(y * 19 + z * 7)) * Math.sin(z * 21 - y * 13 + ph);
      return A * w * cr;
    };
    this.displace([cx - R, cy - R * 0.72, cz - R], [cx + R, cy + R * 0.72, cz + R], (x, y, z, out) => {
      const d = s(x, y, z); if (d === 0) return false;
      const e = 0.012;
      out[0] = ux * d; out[1] = 0; out[2] = uz * d;
      out[3] = (s(x + e, y, z) - d) / e; out[4] = (s(x, y + e, z) - d) / e; out[5] = (s(x, y, z + e) - d) / e;   // gradient of the push
      out[6] = ux; out[7] = 0; out[8] = uz;
      return true;
    }, [cx, cy, cz, R * R]);
  }
  // the lower nose (e = 0) or tail (e = 1) hangs down and out, mostly on one side
  bumper(e, dS) {
    if (dS <= 0) return;
    if (!this.ready) this.prepare(false);
    const end = e ? this.rear : this.front, dir = e ? 1 : -1, side = this.sagSide[e], hw = this.width / 2, top = Math.max(0.3, this.lampY - 0.04);
    const zIn = end - dir * 0.55;
    this.displace([-hw - 0.25, -0.1, Math.min(end, zIn) - 0.1], [hw + 0.25, top + 0.08, Math.max(end, zIn) + 0.1], (x, y, z, out) => {
      const into = (z - end) * -dir;                                        // m in from the end of the car
      const wz = 1 - smooth(0.16, 0.5, into), wy = 1 - smooth(top - 0.08, top + 0.06, y);
      if (wz <= 0 || wy <= 0) return false;
      const ws = Math.pow(clamp(0.5 + 0.5 * side * x / hw, 0, 1), 1.5) * 0.85 + 0.15, k = dS * wz * wy * ws;
      out[0] = Math.sign(x) * 0.02 * k; out[1] = -0.085 * k; out[2] = dir * 0.05 * k;
      out[3] = out[4] = out[5] = 0; out[6] = out[7] = out[8] = 0;
      return true;
    }, null);
  }
  // f(x, y, z, out) -> out[0..2] displacement, out[3..5] gradient of its size along out[6..8] (normal bend); body space.
  // Queued per mesh and per grid cell; pump() works through them a few ms per frame (a big crash crumples over 2-4 frames
  // instead of stalling one).
  displace(lo, hi, f, sphere) {
    const [x0, y0, z0] = lo, [x1, y1, z1] = hi;
    for (const M of this.meshes || []) {
      const b = M.box; if (b[3] < x0 || b[0] > x1 || b[4] < y0 || b[1] > y1 || b[5] < z0 || b[2] > z1) continue;
      const cells = [];
      for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++) for (let iy = Math.floor(y0 / CELL); iy <= Math.floor(y1 / CELL); iy++) for (let iz = Math.floor(z0 / CELL); iz <= Math.floor(z1 / CELL); iz++) {
        const cell = M.cells.get(((ix + 64) * 128 + (iy + 64)) * 128 + (iz + 64)); if (cell) cells.push(cell);
      }
      if (cells.length) this.jobs.push({ M, cells, i: 0, f, sphere });
    }
  }
  pump(budget) {
    const t0 = performance.now(), out = this._out || (this._out = new Float32Array(9)), touched = new Set();
    while (this.jobs.length) {
      const J = this.jobs[0], M = J.M, cell = J.cells[J.i++], f = J.f, S = J.sphere;
      const geo = this.own(M), P = geo.attributes.position.array, N = M.nrm0 ? geo.attributes.normal.array : null, d = M.disp, m = M.toBody.elements, fm = M.fromBody.elements;
      touched.add(M);
      for (let j = 0; j < cell.length; j++) {
        const k = cell[j], k3 = k * 3, x = M.bp[k3], y = M.bp[k3 + 1], z = M.bp[k3 + 2];
        if (S && (x - S[0]) ** 2 + (y - S[1]) ** 2 + (z - S[2]) ** 2 > S[3]) continue;
        if (!f(x, y, z, out)) continue;
        // accumulate in body space, capped so the panel never folds through itself
        let ax = d[k3] + out[0], ay = d[k3 + 1] + out[1], az = d[k3 + 2] + out[2]; const l = Math.hypot(ax, ay, az);
        if (l > CAP) { const q = CAP / l; ax *= q; ay *= q; az *= q; }
        d[k3] = ax; d[k3 + 1] = ay; d[k3 + 2] = az;
        if (M.ident) { P[k3] = M.pos0[k3] + ax; P[k3 + 1] = M.pos0[k3 + 1] + ay; P[k3 + 2] = M.pos0[k3 + 2] + az; }
        else { P[k3] = M.pos0[k3] + fm[0] * ax + fm[4] * ay + fm[8] * az; P[k3 + 1] = M.pos0[k3 + 1] + fm[1] * ax + fm[5] * ay + fm[9] * az; P[k3 + 2] = M.pos0[k3 + 2] + fm[2] * ax + fm[6] * ay + fm[10] * az; }
        if (N && (out[6] || out[8])) {
          // n' = n - (u . n) grad(s): the surface tilts with the slope of the dent
          let nx = N[k3], ny = N[k3 + 1], nz = N[k3 + 2];
          if (!M.ident) { const a = m[0] * nx + m[4] * ny + m[8] * nz, b2 = m[1] * nx + m[5] * ny + m[9] * nz, c = m[2] * nx + m[6] * ny + m[10] * nz; nx = a; ny = b2; nz = c; }
          const un = out[6] * nx + out[7] * ny + out[8] * nz;
          nx -= un * out[3]; ny -= un * out[4]; nz -= un * out[5];
          if (!M.ident) { const a = fm[0] * nx + fm[4] * ny + fm[8] * nz, b2 = fm[1] * nx + fm[5] * ny + fm[9] * nz, c = fm[2] * nx + fm[6] * ny + fm[10] * nz; nx = a; ny = b2; nz = c; }
          const nl = Math.hypot(nx, ny, nz) || 1; N[k3] = nx / nl; N[k3 + 1] = ny / nl; N[k3 + 2] = nz / nl;
        }
        if (k < M.lo) M.lo = k; if (k > M.hi) M.hi = k;
      }
      if (J.i >= J.cells.length) this.jobs.shift();
      if (performance.now() - t0 > budget) break;
    }
    // upload only the changed range of each mesh touched this frame
    for (const M of touched) {
      if (M.hi < M.lo) continue;
      const g = M.geo;
      for (const a of M.nrm0 ? [g.attributes.position, g.attributes.normal] : [g.attributes.position]) { a.clearUpdateRanges(); a.addUpdateRange(M.lo * 3, (M.hi - M.lo + 1) * 3); a.needsUpdate = true; }
      M.lo = Infinity; M.hi = -1;
    }
  }

  // cracked lenses: dim, flicker on a loose connection, then out
  lamps(dt) {
    const C = this.crack, L = this.lamp; let any = false, live = false;
    for (const end of ['head', 'tail']) for (let i = 0; i < 2; i++) {
      const c = C[end][i]; if (c <= 0) continue; any = true;
      let g = c < 0.35 ? 1 - c * 0.6 : c < 0.9 ? 0.5 : 0;
      if (c >= 0.35 && c < 0.9) {                                             // a loose contact: random dropouts
        live = true;
        const n = Math.sin(this.t * 37 + i * 3.1) * Math.sin(this.t * 13.7 + i) + Math.sin(this.t * 5.3 + i * 2);
        g *= n > 0.9 ? 0.05 : 0.75 + 0.25 * Math.sin(this.t * 61 + i);
      }
      L[end][i] = g; L[end === 'head' ? 'crackHead' : 'crackTail'][i] = Math.min(1, c * 1.6);
    }
    if (any && (live || !this._lampSet)) { this._lampSet = !live; this.model.setLampDamage && this.model.setLampDamage(L); }
  }

  reset() {
    if (!this.model || !this.damaged) { this.queue.length = 0; return; }
    this.queue.length = 0; this.jobs.length = 0; this.damaged = false; this._lampSet = false;
    for (const M of this.meshes || []) {
      if (!M.geo) continue;
      M.mesh.geometry = M.geo0;                                              // the shared, clean buffers
      const P = M.geo.attributes.position; P.array.set(M.pos0); M.disp.fill(0); P.clearUpdateRanges(); P.needsUpdate = true;
      if (M.nrm0) { const N = M.geo.attributes.normal; N.array.set(M.nrm0); N.clearUpdateRanges(); N.needsUpdate = true; }
      M.lo = Infinity; M.hi = -1;
    }
    this.spots.length = 0; for (const D of this.paint) D.uDmgN.value = 0;
    this.sag[0] = this.sag[1] = 0;
    for (const end of ['head', 'tail']) { this.crack[end][0] = this.crack[end][1] = 0; this.lamp[end][0] = this.lamp[end][1] = 1; }
    this.lamp.crackHead[0] = this.lamp.crackHead[1] = this.lamp.crackTail[0] = this.lamp.crackTail[1] = 0;
    this.model.setLampDamage && this.model.setLampDamage(null);
  }

  dispose() {
    if (!this.model) return;
    this.reset();
    for (const M of this.meshes || []) {
      const g = M.geo; if (!g) continue;
      // free only this copy's own buffers: the index and the other attributes belong to the cached GLB
      g.index = null; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') delete g.attributes[k];
      g.dispose();
    }
    this.meshes = null; this.model = null;
  }
}

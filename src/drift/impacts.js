// [coll] What the car does to the roadside when it hits it. One Impacts object per level (impactsFor(level)).
//   Breakaway posts: sign posts, delineators, mirror poles, braking boards (solids flagged `breakaway`, or any post solid
//     thinner than 17 cm) and light poles (`pole`) are never a wall. The car loses a few percent of its speed (a light pole
//     on a slip base ~12 %), the post folds over the way the car was going in a tenth of a second and stays bent; a light
//     pole is knocked off its base and falls over. Every instanced mesh standing on the post's foot (the post, the sign
//     faces on it, the mirror head) turns about the foot together: plain instanced meshes, dress_kit's chunked sets
//     (level.instSets) and the scatter's prop chunks.
//   Guardrails: unbreakable, but a hit dents the W-beam where it landed: the rail chunk is refined to 25 cm rings once, then
//     the vertices round the hit are pushed back from the road (deeper and wider the harder the hit, capped), the nearest
//     posts lean back, and a scrape decal is left on the face. Concrete and circuit walls take the scrape marks only.
//   Water-filled barriers (circuits): addBlocks(list) builds the molded plastic barriers as one instanced mesh; each one is
//     a 450 kg body the car shoves, turns and squashes a little (and scuffs): they slow the car, never stop it like a wall.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _t = new THREE.Matrix4(), _ax = new THREE.Vector3(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const PROP_RE = /^prop:(lamp|sign|reflector|delineator|cone|bollard|post|snow_pole|sak_|jp_|us_)/;

export function impactsFor(level) { return level.impacts || (level.impacts = new Impacts(level)); }

export class Impacts {
  constructor(level) { this.level = level; this.bends = []; this.rails = null; this.scuffs = null; this.blocks = null; this.lastDent = { x: 1e9, z: 1e9, t: 0 }; this.time = 0; this.scatDirty = 0; this._bent = []; }

  // ------------------------------------------------------------------ breakaway posts
  _sources() {
    if (this._src) return this._src;
    const L = this.level, out = [], skip = new Set();
    if (L.scatter && L.scatter.group) L.scatter.group.traverse((o) => skip.add(o));
    for (const m of L.postMeshes || []) skip.add(m);
    if (this.blocks) skip.add(this.blocks.mesh);
    L.root.traverse((o) => {
      if (!o.isInstancedMesh || skip.has(o) || o.userData.chunked) return;
      const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      if (g.boundingSphere.radius > 9 && !o.userData.breakaway) return;            // buildings, rock walls: never part of a post
      out.push({ A: o.instanceMatrix.array, stride: 16, n: () => o.count, done: () => { o.instanceMatrix.clearUpdateRanges(); o.instanceMatrix.needsUpdate = true; } });
    });
    for (const set of L.instSets || []) out.push({ A: set.MS, stride: 16, n: () => set.n, done: () => set.dirty() });
    if (L.scatter) for (const k of L.scatter.keys.values()) if (PROP_RE.test(k.id)) for (const ch of k.chunks) if (ch.data && ch.n) out.push({ A: ch.data, stride: 19, n: () => ch.n, done: () => { this.scatDirty = 1; } });
    return (this._src = out);
  }
  // the car (v) has reached breakaway solid o; lr = where across the car it hit (-1 left .. 1 right)
  hitPost(o, v, lr = 0) {
    if (o.down) return; o.down = true;
    const L = this.level, sp = Math.hypot(v.vx, v.vz), pole = !!o.pole;
    // the car: momentum to the post and the energy to bend it (a steel sign post ~3 %, a slip-base light pole ~12 %)
    const dv = Math.min(sp, sp * (pole ? 0.1 : 0.03) + (pole ? 1.0 : 0.25)), f = sp > 0.01 ? (sp - dv) / sp : 1;
    v.vx *= f; v.vz *= f; v.r += -lr * (pole ? 0.35 : 0.12) * Math.min(1, sp / 20);
    v.lastImpact = Math.max(v.lastImpact || 0, pole ? 2.2 + sp * 0.05 : 0.7 + sp * 0.03);   // the game's thud and a little shake
    L.onSoftHit && L.onSoftHit(Math.min(1, 0.4 + sp / 30), true);
    const tx = sp > 0.1 ? v.vx / sp : Math.sin(v.h), tz = sp > 0.1 ? v.vz / sp : Math.cos(v.h);
    const R = o.hx ? Math.max(0.45, Math.max(o.hx, o.hz) + 0.2) : pole ? 0.6 : 0.45, targets = [];
    let minY = 1e9;
    for (const src of this._sources()) {
      const A = src.A, st = src.stride, n = src.n();
      for (let i = 0; i < n; i++) { const b = i * st, dx = A[b + 12] - o.x, dz = A[b + 14] - o.z; if (dx * dx + dz * dz < R * R) { targets.push({ src, b, base: A.slice(b, b + 16) }); minY = Math.min(minY, A[b + 13]); } }
    }
    for (const e of L.bendRanges || []) {   // boards merged into a map's kit mesh (dress_circuit): their own vertex ranges turn
      if ((e.x - o.x) ** 2 + (e.z - o.z) ** 2 > R * R) continue; minY = Math.min(minY, e.y);
      for (const q of e.ranges) { const m = q.kit.meshOf && q.kit.meshOf[q.k]; if (!m) continue; const P = m.geometry.attributes.position, N = m.geometry.attributes.normal; targets.push({ range: true, m, a: q.a, b: q.b, P0: P.array.slice(q.a * 3, q.b * 3), N0: N.array.slice(q.a * 3, q.b * 3) }); }
    }
    if (!targets.length) return;
    let py = minY; if (L.terrain) { const g = L.terrain.height(o.x, o.z); if (g > minY && g < minY + 1.2) py = g; }
    const bend = { o, targets, ax: tz, az: -tx, px: o.x, py, pz: o.z, th: 0, w: pole ? 0.5 + sp * 0.04 : 7 + sp * 0.45, to: pole ? 1.5 + Math.random() * 0.05 : clamp(0.85 + sp * 0.028, 0.85, 1.4) * (0.9 + Math.random() * 0.15), pole, live: true };
    this.bends.push(bend); this._bent.push(bend);
  }
  _applyBend(B) {
    _ax.set(B.ax, 0, B.az).normalize(); _r.makeRotationAxis(_ax, B.th);
    _t.makeTranslation(B.px, B.py, B.pz); _r.premultiply(_t); _t.makeTranslation(-B.px, -B.py, -B.pz); _r.multiply(_t);
    const seen = new Set();
    for (const T of B.targets) {
      if (T.range) {
        const P = T.m.geometry.attributes.position, N = T.m.geometry.attributes.normal;
        for (let i = 0, n = T.b - T.a; i < n; i++) { _p.fromArray(T.P0, i * 3).applyMatrix4(_r).toArray(P.array, (T.a + i) * 3); _s.fromArray(T.N0, i * 3).transformDirection(_r).toArray(N.array, (T.a + i) * 3); }
        for (const A of [P, N]) { A.clearUpdateRanges(); A.addUpdateRange(T.a * 3, (T.b - T.a) * 3); A.needsUpdate = true; }
        continue;
      }
      _m.fromArray(T.base).premultiply(_r); _m.toArray(T.src.A, T.b); seen.add(T.src);
    }
    for (const s of seen) s.done();
  }

  // ------------------------------------------------------------------ guardrail dents and scrape marks
  _railIndex() {
    if (this.rails) return this.rails;
    const out = []; const g = this.level.road && this.level.road.group;
    if (g) g.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.userData.rail) { o.geometry.computeBoundingBox(); out.push({ mesh: o, kind: o.userData.rail.kind, box: o.geometry.boundingBox.clone().expandByScalar(2.5), fine: false, orig: null }); } });
    this._posts = []; if (g) g.traverse((o) => { if (o.isInstancedMesh && o.userData.railPosts) this._posts.push(o); });
    return (this.rails = out);
  }
  // refine a rail chunk to rings every ~25 cm (the sweep has one ring per track sample, 2 m apart: too coarse to dent)
  _refine(R) {
    const G = R.mesh.geometry, P = R.mesh.userData.rail.P, pos = G.attributes.position.array, uv = G.attributes.uv && G.attributes.uv.array, nR = pos.length / 3 / P;
    if (!P || nR < 2 || !Number.isInteger(nR)) return false;
    const SUB = 8, outN = (nR - 1) * SUB + 1, np = new Float32Array(outN * P * 3), nu = uv ? new Float32Array(outN * P * 2) : null, idx = [];
    for (let r = 0; r < outN; r++) {
      const a = Math.min(nR - 2, Math.floor(r / SUB)), f = r / SUB - a;
      for (let k = 0; k < P; k++) {
        const i0 = (a * P + k), i1 = ((a + 1) * P + k), o = r * P + k;
        for (let c = 0; c < 3; c++) np[o * 3 + c] = pos[i0 * 3 + c] + (pos[i1 * 3 + c] - pos[i0 * 3 + c]) * f;
        if (nu) for (let c = 0; c < 2; c++) nu[o * 2 + c] = uv[i0 * 2 + c] + (uv[i1 * 2 + c] - uv[i0 * 2 + c]) * f;
      }
      if (r < outN - 1) for (let k = 0; k < P - 1; k++) { const v0 = r * P + k, b = v0 + 1, d = v0 + P, e = d + 1; idx.push(v0, d, b, b, d, e); }
    }
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(np, 3)); if (nu) g2.setAttribute('uv', new THREE.BufferAttribute(nu, 2));
    g2.setIndex(idx); g2.computeVertexNormals(); g2.computeBoundingSphere(); g2.computeBoundingBox();
    G.dispose(); R.mesh.geometry = g2; R.fine = true; R.orig = np.slice(); return true;
  }
  // a barrier contact from the game's physics: (px, pz) on the barrier line, (nx, nz) toward the road, dv = the impulse's speed change
  wall(px, pz, nx, nz, dv, v, kind, model) {
    this._model = model || this._model;   // (its paint colours the marks)
    const rails = this._railIndex(); if (!rails.length) return;
    const vt = Math.abs((v.vx * -nz + v.vz * nx)), now = this.time;
    const dentable = kind === 'guardrail';
    if (dentable && dv > 1.3 && (Math.hypot(px - this.lastDent.x, pz - this.lastDent.z) > 0.6 || now - this.lastDent.t > 0.25)) {
      this.lastDent.x = px; this.lastDent.z = pz; this.lastDent.t = now;
      this._dent(px, pz, nx, nz, dv, v);
    }
    // scrape marks: a streak that follows the contact point along the wall for as long as the touch lasts (see _scrape)
    this._scrape(px, pz, nx, nz, dv, vt, v, kind);
  }
  _dent(px, pz, nx, nz, dv, v) {
    const Rd = 0.7 + Math.min(1.4, dv * 0.12), D = Math.min(0.2, 0.03 + dv * 0.016), yc = (v.y ?? 0) + 0.55;
    for (const R of this.rails) {
      if (R.kind !== 'guardrail') continue;
      const bx = R.box; if (px < bx.min.x || px > bx.max.x || pz < bx.min.z || pz > bx.max.z) continue;
      if (!R.fine && !this._refine(R)) continue;
      const G = R.mesh.geometry, A = G.attributes.position.array, O = R.orig; let lo = 1e9, hi = -1;
      for (let i = 0, n = A.length / 3; i < n; i++) {
        const x = O[i * 3], z = O[i * 3 + 2], dx = x - px, dz = z - pz, d2 = dx * dx + dz * dz; if (d2 > Rd * Rd) continue;
        const y = O[i * 3 + 1]; if (Math.abs(y - yc) > 1.2) continue;
        const f = (1 - d2 / (Rd * Rd)) ** 2, wy = clamp(1.15 - Math.abs(y - yc) * 0.6, 0.6, 1), push = D * f * wy;
        let ox = A[i * 3] - x - nx * push, oz = A[i * 3 + 2] - z - nz * push; const l = Math.hypot(ox, oz); if (l > 0.36) { ox *= 0.36 / l; oz *= 0.36 / l; }
        A[i * 3] = x + ox; A[i * 3 + 2] = z + oz; A[i * 3 + 1] = y - Math.min(0.06, l * 0.12) * f;   // the beam sags a little as it folds back
        if (i < lo) lo = i; if (i > hi) hi = i;
      }
      if (hi < 0) continue;
      G.attributes.position.clearUpdateRanges(); G.attributes.position.addUpdateRange(lo * 3, (hi - lo + 1) * 3); G.attributes.position.needsUpdate = true;
      G.computeVertexNormals();
    }
    // the posts nearest the hit lean back from the road (plain instanced: road.js tags them railPosts)
    for (const im of this._posts || []) {
      const A = im.instanceMatrix.array; let any = false;
      for (let i = 0; i < im.count; i++) {
        const b = i * 16, dx = A[b + 12] - px, dz = A[b + 14] - pz, d = Math.hypot(dx, dz); if (d > Rd) continue;
        const ang = Math.min(0.32, D * 1.6 * (1 - d / Rd)); if (ang < 0.01) continue;
        _ax.set(-nz, 0, nx); _r.makeRotationAxis(_ax, ang); _t.makeTranslation(A[b + 12], A[b + 13], A[b + 14]); _r.premultiply(_t); _t.makeTranslation(-A[b + 12], -A[b + 13], -A[b + 14]); _r.multiply(_t);
        _m.fromArray(A, b).premultiply(_r); _m.toArray(A, b); any = true;
      }
      if (any) im.instanceMatrix.needsUpdate = true;
    }
  }
  // [coll] Scrape marks. One instanced quad set over a 4-row atlas: 0 paint smear (white, tinted per instance with the car's
  // paint), 1 tire rubber, 2 bare galvanised scratches, 3 gouge (black core, torn bright edges). Every contact lays a paint
  // layer and a second layer chosen by the kind of touch; while the touch lasts the pair is stretched along the path the
  // contact point actually took, at the height of the part of the car that touched (bumper on a head-on hit, door sill on a
  // slide). Marks stay for the run (a ring of 480 quads, the oldest go first).
  _scuffs() {
    if (this.scuffs) return this.scuffs;
    const N = 480, W = 512, Hc = 64, c = document.createElement('canvas'); c.width = W; c.height = Hc * 4; const g = c.getContext('2d');
    const R = Math.random, stroke = (row, n, col, wMin, wMax, spread = 0.36) => {
      for (let k = 0; k < n; k++) {
        const y = row * Hc + Hc * (0.5 + (R() - 0.5) * 2 * spread), x0 = R() * W * 0.18, x1 = W * (0.82 + R() * 0.18);
        g.strokeStyle = col(); g.lineWidth = wMin + R() * (wMax - wMin);
        g.beginPath(); g.moveTo(x0, y); g.bezierCurveTo(x0 + W * 0.3, y + (R() - 0.5) * 7, x1 - W * 0.3, y + (R() - 0.5) * 7, x1, y + (R() - 0.5) * 5); g.stroke();
      }
    };
    g.clearRect(0, 0, W, Hc * 4);
    stroke(0, 110, () => `rgba(255,255,255,${0.3 + R() * 0.6})`, 1.5, 8, 0.3);              // paint transfer: soft streaks (tinted)
    stroke(1, 80, () => `rgba(14,13,12,${0.3 + R() * 0.6})`, 1.5, 8, 0.34);             // rubber
    stroke(2, 55, () => (R() < 0.7 ? `rgba(225,228,230,${0.25 + R() * 0.55})` : `rgba(40,40,42,${0.3 + R() * 0.4})`), 0.4, 1.4, 0.4);   // bare metal scratches
    stroke(3, 26, () => `rgba(8,8,9,${0.6 + R() * 0.35})`, 5, 16, 0.12);                  // gouge: black torn core
    stroke(3, 60, () => `rgba(235,236,238,${0.4 + R() * 0.5})`, 0.6, 2, 0.32);             //        with bright torn metal round it
    // every cell feathers out at its ends and edges
    g.globalCompositeOperation = 'destination-out';
    for (let row = 0; row < 4; row++) {
      const gx = g.createLinearGradient(0, 0, W, 0); gx.addColorStop(0, 'rgba(0,0,0,1)'); gx.addColorStop(0.1, 'rgba(0,0,0,0)'); gx.addColorStop(0.85, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = gx; g.fillRect(0, row * Hc, W, Hc);
      const gy = g.createLinearGradient(0, row * Hc, 0, (row + 1) * Hc); gy.addColorStop(0, 'rgba(0,0,0,1)'); gy.addColorStop(0.18, 'rgba(0,0,0,0)'); gy.addColorStop(0.82, 'rgba(0,0,0,0)'); gy.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = gy; g.fillRect(0, row * Hc, W, Hc);
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const geo = new THREE.PlaneGeometry(1, 1), cell = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); geo.setAttribute('aCell', cell);
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.4, metalness: 0.45, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv.y = (vMapUv.y + aCell) * 0.25;\n#endif'); };
    mat.customProgramCacheKey = () => 'scuffAtlas';
    const im = new THREE.InstancedMesh(geo, mat, N); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.castShadow = false; im.name = 'impacts:scuffs';
    im.setColorAt(0, new THREE.Color(1, 1, 1));
    this.level.root.add(im);
    return (this.scuffs = { im, cell, N, k: 0, cur: null });
  }
  // the car's paint (linear), mixed toward a dull grey as it smears thin
  _paint(model) {
    const key = model && model.paint; if (this._pk === key && this._pc) return this._pc;
    this._pk = key; try { this._pc = new THREE.Color(key || '#8a9099'); } catch (e) { this._pc = new THREE.Color(0.5, 0.5, 0.52); }
    return this._pc;
  }
  _scrape(px, pz, nx, nz, dv, vt, v, kind) {
    if (!(dv > 0.25 || vt > 2.5)) return;
    const S = this._scuffs(), now = this.time, L = this.level, ri = L.road ? Math.max(0, Math.min(L.road.n - 1, Math.round(v.hintS / L.road.ds))) : 0;
    let y0 = v.y ?? 0;   // the barrier's base: its own line (cambered roads put it above or below the centre), not the car
    if (L.road && L.road.pt) { const q = L.road.project(px, pz, v.hintS, this._pq || (this._pq = {})), i = Math.max(0, Math.min(L.road.n - 1, q.i ?? ri)); y0 = L.road.pt(i, Math.sign(q.t || 1) * (L.road.rw[i] + L.road.railOff), 0, this._po || (this._po = {})).y; }
    // only on a barrier that is drawn here (barrierShow / hidden walls get nothing)
    if (!this.rails.some((R) => px >= R.box.min.x && px <= R.box.max.x && pz >= R.box.min.z && pz <= R.box.max.z)) return;
    const hard = dv > 1.6, dent = kind === 'guardrail' && hard ? Math.min(0.2, 0.03 + dv * 0.016) : 0;
    // what touched: a hard hit is the bumper (low, tall mark), a slide is the flank (door / sill height, a thin long line)
    let yc = y0 + (hard ? 0.42 + Math.random() * 0.08 : 0.36 + Math.random() * 0.22), h = hard ? 0.12 + Math.min(0.2, dv * 0.022) : 0.035 + Math.min(0.09, vt * 0.004) + Math.random() * 0.03;
    { const band = kind === 'guardrail' ? [0.46, 0.79] : kind === 'metal' ? [0.08, 1.15] : [0.06, 0.8], hh = Math.min(h, band[1] - band[0]) / 2;   // on the face of the barrier: a W-beam is 0.44-0.81 m up
      h = hh * 2; yc = Math.min(Math.max(yc, y0 + band[0] + hh), y0 + band[1] - hh); }
    const C = S.cur, ex = (C && now - C.t < 0.2 && C.nx * nx + C.nz * nz > 0.9) ? Math.hypot(px - C.ex, pz - C.ez) : 1e9;
    if (ex < 1.2 && C.len < 6) {                                   // the same touch, carried on: stretch the streak to the new point
      C.ex = px; C.ez = pz; C.t = now; C.h = Math.max(C.h, h * 0.9); C.len = Math.hypot(px - C.sx, pz - C.sz); if (hard) C.hard = true;
      this._place(C); return;
    }
    const base = this._paint(this._model), tint = base.clone().lerp(new THREE.Color(0.35, 0.36, 0.38), hard ? 0.12 : 0.22).multiplyScalar(hard ? 0.8 : 1.05);
    const second = hard ? (dv > 4 ? 3 : 2) : (Math.random() < 0.55 ? 1 : 2);
    const ids = [S.k % S.N, (S.k + 1) % S.N]; S.k += 2; S.im.count = Math.min(S.N, S.k);
    S.im.setColorAt(ids[0], tint); S.cell.setX(ids[0], 0);
    S.im.setColorAt(ids[1], new THREE.Color(1, 1, 1)); S.cell.setX(ids[1], second);
    S.cell.needsUpdate = true; S.im.instanceColor.needsUpdate = true;
    S.cur = { ids, sx: px, sz: pz, ex: px, ez: pz, nx, nz, y: yc, h, len: 0, t: now, dent, hard, jy: (Math.random() - 0.5) * 0.02 };
    this._place(S.cur);
  }
  _place(C) {
    const S = this.scuffs, len = Math.max(C.hard ? 0.35 : 0.25, C.len + (C.hard ? 0.25 : 0.15)), cx = (C.sx + C.ex) / 2, cz = (C.sz + C.ez) / 2;
    _q.setFromAxisAngle(UP, Math.atan2(C.nx, C.nz));
    for (let j = 0; j < 2; j++) {
      const off = 0.025 + j * 0.004, hj = C.h * (j ? (C.hard ? 0.55 : 0.6) : 1);
      _p.set(cx - C.nx * C.dent + C.nx * off, C.y + (j ? C.jy : 0), cz - C.nz * C.dent + C.nz * off); _s.set(len, hj, 1);
      _m.compose(_p, _q, _s); S.im.setMatrixAt(C.ids[j], _m);
    }
    S.im.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------ water-filled plastic barriers (circuits)
  // list: [{ x, y, z, yaw, red }] centres of the barriers' feet; yaw turns local x (the length) onto the row: heading - PI/2
  addBlocks(list) {
    if (!list.length) return;
    const geo = waterBarrierGeometry(), tex = barrierTexture();
    const mat = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.55, metalness: 0, envMapIntensity: 0.8, side: THREE.DoubleSide });   // (double-sided: the hand-built parts light right whichever way they wind)
    const im = new THREE.InstancedMesh(geo, mat, list.length); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'impacts:water-barriers';
    const RED = new THREE.Color(0xb8231b), WHITE = new THREE.Color(0xe9e6de);
    const items = list.map((b, i) => ({ i, x: b.x, y: b.y, z: b.z, yaw: b.yaw, x0: b.x, y0: b.y, z0: b.z, yaw0: b.yaw, vx: 0, vz: 0, w: 0, tilt: 0, tw: 0, sq: 0, dirt: 0, col: (b.red ? RED : WHITE).clone().multiplyScalar(0.92 + Math.random() * 0.1), awake: false }));
    for (const it of items) { this._blockMatrix(im, it); im.setColorAt(it.i, it.col); }
    im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
    this.level.root.add(im);
    this.blocks = { mesh: im, items, awake: new Set() };
  }
  _blockMatrix(im, it) {
    _q.setFromAxisAngle(UP, it.yaw); if (it.tilt) { _ax.set(Math.cos(it.yaw), 0, -Math.sin(it.yaw)); const q2 = new THREE.Quaternion().setFromAxisAngle(_ax, it.tilt); _q.premultiply(q2); }
    _m.compose(_p.set(it.x, it.y, it.z), _q, _s.set(1, 1 - it.sq * 0.25, 1 - it.sq)); im.setMatrixAt(it.i, _m);
  }
  // car outline vs every barrier near it: an impulse between two masses (the car ~1300 kg, a filled barrier ~450 kg)
  collideBlocks(v, c8) {
    const B = this.blocks; if (!B) return;
    const sh = Math.sin(v.h), ch = Math.cos(v.h), S = v.S, hl = S.length / 2, hw = S.width / 2, c0 = (v.lf - v.lr) / 2, cx = v.x + sh * c0, cz = v.z + ch * c0, mc = S.mass, mb = 450;
    const HX = 0.78, HZ = 0.3;   // barrier half length (local x, along the row), half depth (local z)
    for (const it of B.items) {
      const dx0 = it.x - cx, dz0 = it.z - cz; if (dx0 * dx0 + dz0 * dz0 > (hl + 1.2) ** 2) continue;
      // barrier frame: local u along the row (sin yaw, cos yaw), w across it
      const ux = Math.cos(it.yaw), uz = -Math.sin(it.yaw), wx = -uz, wz = ux;   // local x (the barrier's length) and local z in the world
      let best = null;
      for (let k = 0; k < 4; k++) {   // car corners inside the barrier
        const px = c8[k * 2] - it.x, pz = c8[k * 2 + 1] - it.z, lu = px * ux + pz * uz, lw = px * wx + pz * wz;
        const eu = HX - Math.abs(lu), ew = HZ - Math.abs(lw); if (eu <= 0 || ew <= 0) continue;
        const pen = Math.min(eu, ew), n = ew < eu ? [wx * Math.sign(lw || 1), wz * Math.sign(lw || 1)] : [ux * Math.sign(lu || 1), uz * Math.sign(lu || 1)];
        if (!best || pen > best.pen) best = { pen, nx: n[0], nz: n[1], px: c8[k * 2], pz: c8[k * 2 + 1] };
      }
      for (let k = 0; k < 4; k++) {   // barrier corners inside the car
        const lx = (k & 1 ? HX : -HX), lz = (k & 2 ? HZ : -HZ), qx = it.x + ux * lx + wx * lz, qz = it.z + uz * lx + wz * lz;
        const dx = qx - cx, dz = qz - cz, lf = dx * sh + dz * ch, lr = dx * -ch + dz * sh, ef = hl - Math.abs(lf), er = hw - Math.abs(lr); if (ef <= 0 || er <= 0) continue;
        const pen = Math.min(ef, er); let nx, nz; if (ef < er) { const s = lf > 0 ? 1 : -1; nx = -sh * s; nz = -ch * s; } else { const s = lr > 0 ? 1 : -1; nx = ch * s; nz = -sh * s; }
        if (!best || pen > best.pen) best = { pen, nx, nz, px: qx, pz: qz };   // n: from the barrier toward the car
      }
      if (!best) continue;
      const { nx, nz, px, pz } = best, pen = Math.min(best.pen, 0.5);
      const rxp = px - v.x, rzp = pz - v.z, rbx = px - it.x, rbz = pz - it.z;
      const vcx = v.vx + v.r * rzp, vcz = v.vz - v.r * rxp, vbx = it.vx + it.w * rbz, vbz = it.vz - it.w * rbx;
      const vn = (vcx - vbx) * nx + (vcz - vbz) * nz;
      // positions: most of the overlap goes to the light one
      const kc = mb / (mc + mb); v.x += nx * pen * kc; v.z += nz * pen * kc; it.x -= nx * pen * (1 - kc); it.z -= nz * pen * (1 - kc);
      if (vn < 0) {
        const Ib = mb * (HX * HX * 4 + HZ * HZ * 4) / 12, rn = rzp * nx - rxp * nz, rnb = rbz * nx - rbx * nz;
        const j = -(1 + 0.12) * vn / (1 / mc + 1 / mb + rn * rn / v.Iz + rnb * rnb / Ib);
        v.vx += j * nx / mc; v.vz += j * nz / mc; v.r += rn * j / v.Iz;
        it.vx -= j * nx / mb; it.vz -= j * nz / mb; it.w -= rnb * j / Ib;
        const hit = j / mc; if (hit > (v.lastImpact || 0) * 0.6) v.lastImpact = Math.max(v.lastImpact || 0, Math.min(hit, 2.5));   // a dull thump, never the wall's crash
        const dvB = j / mb; if (dvB > 2) { it.sq = Math.min(0.16, it.sq + dvB * 0.012); it.tw += (dvB * 0.25) * (Math.random() < 0.5 ? 1 : -1); it.dirt = Math.min(0.35, it.dirt + 0.08); this._blockColor(it); }
        // interlocked neighbours take some of it
        for (const d of [-1, 1]) { const nb = B.items[it.i + d]; if (nb && Math.hypot(nb.x - it.x, nb.z - it.z) < 2.2) { nb.vx += it.vx * 0.3; nb.vz += it.vz * 0.3; nb.w += it.w * 0.2; B.awake.add(nb); } }
      }
      B.awake.add(it);
    }
  }
  _blockColor(it) { const im = this.blocks.mesh; _c.copy(it.col).multiplyScalar(1 - it.dirt); im.setColorAt(it.i, _c); im.instanceColor.needsUpdate = true; }

  // ------------------------------------------------------------------ per frame
  update(dt) {
    this.time += dt; if (!(dt > 0)) return;
    for (let i = this.bends.length - 1; i >= 0; i--) {
      const B = this.bends[i];
      if (B.set) {                                         // folded: a small rebound that settles at the bent angle (bent steel stays bent)
        B.w += ((B.to - B.th) * (B.pole ? 30 : 60) - B.w * (B.pole ? 5 : 9)) * dt; B.th = Math.min(B.to, B.th + B.w * dt);
        if (Math.abs(B.w) < 0.04 && B.to - B.th < 0.01) { B.th = B.to; B.live = false; }
      } else {
        if (B.pole) B.w += 1.84 * Math.sin(Math.max(0.05, B.th)) * dt; else B.w *= Math.exp(-dt * 2);   // a pole falls under its own weight
        B.th += B.w * dt; if (B.th >= B.to) { B.th = B.to; B.w = -B.w * (B.pole ? 0.18 : 0.22); B.set = true; }
      }
      this._applyBend(B); if (!B.live) this.bends.splice(i, 1);
    }
    if (this.scatDirty && this.level.scatter) { if (++this.scatDirty > 2 || !this.bends.length) { this.level.scatter.update(this.level.focusS || 0, true); this.scatDirty = 0; } }
    const B = this.blocks;
    if (B && B.awake.size) {
      const road = this.level.road, S = this._sS || (this._sS = {});
      for (const it of B.awake) {
        const sp = Math.hypot(it.vx, it.vz), dec = 6 * dt;   // sliding on its base and dragging its neighbours: ~0.6 g
        if (sp > dec) { it.vx -= it.vx / sp * dec; it.vz -= it.vz / sp * dec; } else { it.vx = it.vz = 0; }
        it.w *= Math.exp(-dt * 4); it.x += it.vx * dt; it.z += it.vz * dt; it.yaw += it.w * dt;
        it.tw += (-60 * it.tilt - 7 * it.tw) * dt; it.tilt += it.tw * dt;   // rocks on its base and settles
        if (road) {
          if (it.s == null) it.s = this.level.track.project(it.x, it.z, -1, {}).s;
          const q = road.project(it.x, it.z, it.s, S), i = Math.max(0, Math.min(road.n - 1, Math.round(q.s / road.ds))), lim = road.rw[i] + road.railOff - 0.32; it.s = q.s;
          if (Math.abs(q.t) > lim) { const P = road.pose(q.s, 0, this._sP || (this._sP = {})), dx = it.x - P.x, dz = it.z - P.z, l = Math.hypot(dx, dz) || 1; it.x = P.x + dx / l * lim; it.z = P.z + dz / l * lim; it.vx *= 0.3; it.vz *= 0.3; it.w *= 0.5; }   // stopped by the wall behind
          road.surface(it.x, it.z, q.s, S); if (Number.isFinite(S.y)) it.y = S.y;
        }
        this._blockMatrix(B.mesh, it);
        if (!it.vx && !it.vz && Math.abs(it.w) < 0.01 && Math.abs(it.tilt) < 0.003 && Math.abs(it.tw) < 0.02) { it.tilt = 0; this._blockMatrix(B.mesh, it); B.awake.delete(it); }
      }
      B.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  // restart: posts stand again, barriers go home (dents and scrape marks stay: the rail is the same rail)
  reset() {
    for (const B of this._bent) { B.th = 0; this._applyBend(B); B.o.down = false; } this._bent.length = 0; this.bends.length = 0;
    if (this.scatDirty && this.level.scatter) { this.level.scatter.update(this.level.focusS || 0, true); this.scatDirty = 0; }
    const K = this.blocks; if (K) { for (const it of K.items) { it.x = it.x0; it.y = it.y0; it.z = it.z0; it.yaw = it.yaw0; it.vx = it.vz = it.w = it.tilt = it.tw = 0; this._blockMatrix(K.mesh, it); } K.awake.clear(); K.mesh.instanceMatrix.needsUpdate = true; }
  }
}

// ---------------------------------------------------------------------------------------------------------------------------
// A molded water-filled barrier, 1.56 m long (lugs overlap the next one), 1.0 m tall, 0.6 m at the foot: the tapered profile
// with a rounded crown, two recessed panels on each face with a vertical rib between them, a fill cap on the crown, two
// forklift slots through the foot, a drain plug, and interlock knuckles at both ends (high pair at one end, low pair at the
// other, so neighbours mesh). Vertex colours carry the dirt line at the foot and the dark slots; the colour per instance.
function waterBarrierGeometry() {
  const pos = [], nrm = [], uv = [], col = [];
  const HX = 0.74, prof = (inset) => {   // half profile (w, y) from the foot round the crown, w > 0 = the front face
    const i = inset, P = [[0.3, 0], [0.3, 0.06], [0.27 - i, 0.12], [0.2 - i, 0.62], [0.15 - i, 0.86]];
    for (let k = 0; k <= 4; k++) { const a = (k / 4) * Math.PI / 2; P.push([0.06 + 0.07 * Math.cos(a) - (k < 2 ? i * (1 - k / 2) : 0), 0.9 + 0.08 * Math.sin(a)]); }
    const full = P.slice(); for (let k = P.length - 1; k >= 0; k--) full.push([-P[k][0], P[k][1]]);
    return full;
  };
  const shadeAt = (y) => 0.62 + 0.38 * Math.min(1, y / 0.35);   // grime at the foot
  const tri = (a, b, c, ua, ub, uc, s) => {
    _p.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const e = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]), n = _p.clone().cross(e).normalize();
    for (const [v, u] of [[a, ua], [b, ub], [c, uc]]) { pos.push(v[0], v[1], v[2]); nrm.push(n.x, n.y, n.z); uv.push(u[0], u[1]); const k = (s ?? shadeAt(v[1])); col.push(k, k, k); }
  };
  const quad = (a, b, c, d, ua, ub, uc, ud, s) => { tri(a, b, c, ua, ub, uc, s); tri(a, c, d, ua, uc, ud, s); };
  // stations along the length (x): [x, inset]; a duplicate x gives the step wall of a recess
  const R = 0.022, st = [[-HX, 0], [-0.62, 0], [-0.62, R], [-0.08, R], [-0.08, 0], [0.08, 0], [0.08, R], [0.62, R], [0.62, 0], [HX, 0]];
  const rings = st.map(([x, i]) => ({ x, p: prof(i) }));
  const perim = (p) => { const d = [0]; for (let k = 1; k < p.length; k++) d.push(d[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1])); return d; };
  for (let r = 0; r < rings.length - 1; r++) {
    const A = rings[r], B = rings[r + 1], dA = perim(A.p), dB = perim(B.p);
    for (let k = 0; k < A.p.length - 1; k++) {
      const a = [A.x, A.p[k][1], A.p[k][0]], b = [A.x, A.p[k + 1][1], A.p[k + 1][0]], c = [B.x, B.p[k + 1][1], B.p[k + 1][0]], d = [B.x, B.p[k][1], B.p[k][0]];
      quad(a, d, c, b, [(A.x + HX) / (2 * HX), dA[k] / 2.6], [(B.x + HX) / (2 * HX), dB[k] / 2.6], [(B.x + HX) / (2 * HX), dB[k + 1] / 2.6], [(A.x + HX) / (2 * HX), dA[k + 1] / 2.6]);
    }
  }
  for (const [ri, sgn] of [[0, -1], [rings.length - 1, 1]]) {   // end walls: a fan from the middle
    const p = rings[ri].p, x = rings[ri].x, cy = 0.45, c = [x, cy, 0];
    for (let k = 0; k < p.length - 1; k++) { const a = [x, p[k][1], p[k][0]], b = [x, p[k + 1][1], p[k + 1][0]]; if (sgn < 0) tri(c, a, b, [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]); else tri(c, b, a, [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]); }
  }
  const box = (x0, x1, y0, y1, z0, z1, s) => {   // axis box (dark slots, plug)
    const v = (x, y, z) => [x, y, z], U = [0.5, 0.5];
    quad(v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1), U, U, U, U, s); quad(v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0), U, U, U, U, s);
    quad(v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), v(x0, y1, z0), U, U, U, U, s); quad(v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), U, U, U, U, s); quad(v(x1, y0, z1), v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), U, U, U, U, s);
  };
  for (const xs of [-0.4, 0.4]) { box(xs - 0.14, xs + 0.14, 0.015, 0.1, -0.305, 0.305, 0.07); }   // forklift slots
  const cyl = (cx, cy, cz, r, h, seg, s, axis = 'y') => {
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2, U = [0.5, 0.5];
      const P = (a, y) => (axis === 'y' ? [cx + Math.cos(a) * r, cy + y, cz + Math.sin(a) * r] : [cx + y, cy + Math.cos(a) * r, cz + Math.sin(a) * r]);
      quad(P(a0, 0), P(a0, h), P(a1, h), P(a1, 0), U, U, U, U, s); tri(P(a0, h), axis === 'y' ? [cx, cy + h, cz] : [cx + h, cy, cz], P(a1, h), U, U, U, s);
    }
  };
  cyl(0, 0.975, 0, 0.075, 0.035, 12, 0.92); cyl(0, 1.0, 0, 0.05, 0.012, 10, 0.75);   // fill cap and its grip
  cyl(-HX - 0.005, 0.07, 0.12, 0.035, -0.03, 8, 0.25, 'x');                         // drain plug
  for (const [x, ys] of [[-HX - 0.05, [0.62, 0.22]], [HX + 0.05, [0.82, 0.42]]]) for (const y of ys) cyl(x, y, 0, 0.055, 0.17, 10, 0.85);   // interlock knuckles
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere(); return g;
}
// grime, tire rubber and scuffs over the molded plastic: a mostly white map (the instance colour gives red or white)
function barrierTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 256);
  const img = g.getImageData(0, 0, 512, 256), D = img.data;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 512; x++) { const n = (Math.random() - 0.5) * 14, o = (y * 512 + x) * 4; D[o] += n; D[o + 1] += n; D[o + 2] += n; }
  g.putImageData(img, 0, 0);
  // v runs round the profile from the front foot (0) over the crown to the back foot (1): dirt on both feet, rubber at bumper height
  const foot = (v0, v1) => { const gr = g.createLinearGradient(0, v0 * 256, 0, v1 * 256); gr.addColorStop(0, 'rgba(70,58,44,0.55)'); gr.addColorStop(1, 'rgba(70,58,44,0)'); g.fillStyle = gr; g.fillRect(0, Math.min(v0, v1) * 256, 512, Math.abs(v1 - v0) * 256); };
  foot(0, 0.16); foot(1, 0.84);
  for (let k = 0; k < 26; k++) {   // black rubber marks and pale scratches on the front face
    const y = (0.12 + Math.random() * 0.22) * 256, x = Math.random() * 512, w = 30 + Math.random() * 140;
    g.strokeStyle = Math.random() < 0.6 ? `rgba(20,18,16,${0.2 + Math.random() * 0.45})` : `rgba(255,255,255,${0.25 + Math.random() * 0.3})`; g.lineWidth = 1 + Math.random() * 4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + (Math.random() - 0.5) * 10); g.stroke();
  }
  for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(80,66,50,${Math.random() * 0.2})`; g.beginPath(); g.arc(Math.random() * 512, (Math.random() < 0.5 ? 0.05 : 0.9) * 256 + Math.random() * 20, 2 + Math.random() * 6, 0, 7); g.fill(); }   // mud splashes
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

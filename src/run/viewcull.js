import * as THREE from 'three';

// [viewcull] Per-instance view culling for the big instanced sets. three culls an InstancedMesh as a whole, so every set placed
// round the camera (roadside rocks, palms, trees, bushes, roof plant, vine rows) was vertex-shaded in full in the main view,
// the part behind the camera and beside the picture included. Here the instances are ordered so those inside the view, widened
// by a margin, come first; the main camera draws only that prefix (vc.k), every other camera (shadow maps, probe, mirrors)
// the whole set. The prefix is only trusted while the camera is inside the margin it was sorted for (turned less than TURN,
// moved less than the set's `move`, no wider a lens); otherwise the whole set is drawn until it is sorted again, so an
// instance can never be missing from the picture.
//   ViewTest        the widened view: begin(cam, move), then sees(x, y, z, r)
//   attach(mesh)    draw hooks; mesh.userData.vc = { k, view }: the filler sets vc.k and vc.view
//   SetCull         the registered sets: re-orders their instances in place, a budget of instances a frame
export const TURN = 0.2;                                          // rad: the margin the view is widened by
const _d = new THREE.Vector3(), OFF = typeof location !== 'undefined' && /[?&]noviewcull\b/.test(location.search);
export const VC = { on: !OFF, cam: null, frame: 0 };

export class ViewTest {
  constructor() { this.p = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.hx = -1; this.hy = -1; this.move = 0; this.ok = false; this.f = -1; this.v = false; this.m = new Float64Array(9); }
  begin(cam, move) {
    const E = cam.matrixWorld.elements, P = cam.projectionMatrix.elements, m = this.m;
    this.p.set(E[12], E[13], E[14]); this.q.setFromRotationMatrix(cam.matrixWorld); this.move = move;
    for (let i = 0; i < 3; i++) { m[i] = E[i]; m[3 + i] = E[4 + i]; m[6 + i] = -E[8 + i]; }      // right, up, forward
    this.hx = Math.atan((1 + Math.abs(P[8])) / P[0]); this.hy = Math.atan((1 + Math.abs(P[9])) / P[5]);   // half angles (P[8], P[9]: the anti-aliasing jitter)
    const ax = Math.min(1.5, this.hx + TURN), ay = Math.min(1.5, this.hy + TURN);
    this.cx = Math.cos(ax); this.sx = Math.sin(ax); this.cy = Math.cos(ay); this.sy = Math.sin(ay); this.ok = cam.isPerspectiveCamera === true; this.f = -1;
    return this;
  }
  sees(x, y, z, r) {
    if (!this.ok) return true;
    const m = this.m, dx = x - this.p.x, dy = y - this.p.y, dz = z - this.p.z, R = r + this.move;
    const f = dx * m[6] + dy * m[7] + dz * m[8], a = Math.abs(dx * m[0] + dy * m[1] + dz * m[2]); if (a * this.cx - f * this.sx > R) return false;
    return Math.abs(dx * m[3] + dy * m[4] + dz * m[5]) * this.cy - f * this.sy <= R;
  }
  /** does the prefix sorted for this view still cover what `cam` sees? (`part` < 1: is it time to sort again) */
  covers(cam, part = 1) {
    if (!this.ok) return false;
    const E = cam.matrixWorld.elements, P = cam.projectionMatrix.elements;
    if ((E[12] - this.p.x) ** 2 + (E[13] - this.p.y) ** 2 + (E[14] - this.p.z) ** 2 > (this.move * part) ** 2) return false;
    const wide = Math.max(0, Math.atan((1 + Math.abs(P[8])) / P[0]) - this.hx, Math.atan((1 + Math.abs(P[9])) / P[5]) - this.hy);
    _q.setFromRotationMatrix(cam.matrixWorld); return _q.angleTo(this.q) + wide < TURN * part;
  }
  /** covers(), asked once a frame */
  now(cam) { if (this.f !== VC.frame) { this.f = VC.frame; this.v = this.covers(cam); } return this.v; }
}
const _q = new THREE.Quaternion();

export function attach(mesh) {
  if (mesh.userData.vc) return mesh.userData.vc;
  const vc = { k: 0, view: null, n: -1, ver: -1 }; mesh.userData.vc = vc;
  const b = mesh.onBeforeRender, a = mesh.onAfterRender;
  mesh.onBeforeRender = function (r, sc, cam, ...x) { b.call(this, r, sc, cam, ...x); vc.n = -1; if (VC.on && cam === VC.cam && vc.view && vc.ver === this.instanceMatrix.version && vc.k < this.count && vc.view.now(cam)) { vc.n = this.count; this.count = vc.k; } };
  mesh.onAfterRender = function (...x) { if (vc.n >= 0) { this.count = vc.n; vc.n = -1; } a.apply(this, x); };
  return vc;
}

/** add(meshes, idx, move): meshes that share one instanceMatrix (usually one mesh), idx = their instances' numbers in a source set
 *  (instcull.js splits) or null. Everything per instance (matrix, color, idx) is swapped together, so a source set's own order
 *  and numbering never change. A set that is refilled (its matrix version changes) is sorted again. */
export class SetCull {
  constructor() { this.own = new Set(); this.list = []; this.at = 0; this.twins = []; this.twinsOn = null; this.sun = null; this.sAt = 0; }
  add(ms, idx = null, move = 30) {
    ms = Array.isArray(ms) ? ms : [ms]; let r = 0; const c = new THREE.Vector3(), m = ms[0]; if (!m || m.morphTexture) return false;
    for (const { geometry: g } of ms) { for (const k in g.attributes) if (k !== 'aGIp' && g.attributes[k].isInstancedBufferAttribute && (ms.length > 1 || g.attributes[k].meshPerAttribute !== 1 || g.attributes[k].count < m.instanceMatrix.count || this.own.has(g))) return false; if (!g.boundingSphere) g.computeBoundingSphere(); }
    if (ms.length === 1) { c.copy(m.geometry.boundingSphere.center); r = m.geometry.boundingSphere.radius; } else for (const { geometry: g } of ms) r = Math.max(r, g.boundingSphere.center.length() + g.boundingSphere.radius);
    if (!(r < 1e4)) return false;
    for (const q of ms) { attach(q).view = null; this.own.add(q.geometry); }
    const e = { m, ms, idx, c, r, move, view: new ViewTest() }; this.list.push(e); this.addTwins(e); return true;
  }
  update(cam, budget = 20000) {
    if (!VC.on || !this.list.length) return;
    const n = this.list.length;
    for (let i = 0; i < n && budget > 0; i++) {
      const e = this.list[this.at = (this.at + 1) % n], m = e.m; budget -= 4;
      if (!m.visible || !m.count || e.ver === m.instanceMatrix.version && e.view.covers(cam, 0.55)) continue;
      if (m.frustumCulled && m.boundingSphere && !e.view.begin(cam, e.move).sees(_d.copy(m.boundingSphere.center).applyMatrix4(m.matrixWorld).x, _d.y, _d.z, m.boundingSphere.radius)) { e.view.ok = false; continue; }   // out of view as a whole: three's own test skips it
      this.sort(e, cam); budget -= m.count;
    }
  }
  sort(e, cam) {
    const m = e.m, A = m.instanceMatrix.array, C = m.instanceColor && m.instanceColor.array, W = m.matrixWorld, V = e.view.begin(cam, e.move), n = m.count, I = e.idx, X = extras(e); let lo = 0, hi = n - 1, swaps = 0;
    const s = W.getMaxScaleOnAxis(), see = (i) => { at(A, i * 16, e.c, W); return V.sees(_d.x, _d.y, _d.z, e.r * size(A, i * 16) * s); };
    while (lo <= hi) {
      if (see(lo)) { lo++; continue; } if (!see(hi)) { hi--; continue; }
      for (let q = 0; q < 16; q++) { const a = lo * 16 + q, b = hi * 16 + q, t = A[a]; A[a] = A[b]; A[b] = t; }
      if (C) for (let q = 0; q < 3; q++) { const a = lo * 3 + q, b = hi * 3 + q, t = C[a]; C[a] = C[b]; C[b] = t; }
      if (I) { const t = I[lo]; I[lo] = I[hi]; I[hi] = t; }
      for (const a of X) { const D = a.array, w = a.itemSize; for (let q = 0; q < w; q++) { const i = lo * w + q, j = hi * w + q, t = D[i]; D[i] = D[j]; D[j] = t; } }
      lo++; hi--; swaps++;
    }
    for (const q of e.ms) { const vc = q.userData.vc; vc.k = lo; vc.view = V; }
    const known = e.twins && e.twins[0].ver === m.instanceMatrix.version;
    const gi = e.ms.map((q) => q.userData.giE).filter((g) => g && g.ver === m.instanceMatrix.version);   // baked light worked out for this order (lightmap.js): it moved along, no need to work it out again
    if (swaps) { m.instanceMatrix.needsUpdate = true; if (C) m.instanceColor.needsUpdate = true; for (const a of X) a.needsUpdate = true; }
    for (const g of gi) g.ver = m.instanceMatrix.version;
    e.ver = m.instanceMatrix.version; for (const q of e.ms) q.userData.vc.ver = e.ver;
    if (known) for (const t of e.twins) t.ver = e.ver;           // the same instances in another order: the shadow copy stays as it is
  }
  // The shadow side: the sun's sharp shadow map covers a box of ~150 m that moves with the car, but every caster within a set's
  // whole range went into it each frame. A heavy caster gets a shadow-only copy (reflect.js CASTER_LAYER: only shadow cameras
  // see it) whose own order has the instances inside the box, grown by `move`, first: the sun draws that prefix, the wide sun
  // map and the floodlight's map draw them all. Used only while the shadow cameras do see that layer.
  addTwins(e) {
    for (const src of e.ms) {
      if (!src.castShadow || !src.parent || src.instanceMatrix.count * tri(src.geometry) < 15000 || src.onBeforeShadow !== THREE.Object3D.prototype.onBeforeShadow) continue;
      const t = new THREE.InstancedMesh(src.geometry, src.material, src.instanceMatrix.count); t.name = src.name; t.count = 0; t.castShadow = true; t.visible = false; t.frustumCulled = false; t.raycast = () => {};
      t.matrixAutoUpdate = false; t.matrix.copy(src.matrix); t.customDepthMaterial = src.customDepthMaterial; t.customDistanceMaterial = src.customDistanceMaterial; t.layers.set(CASTER_LAYER);
      t.userData = { shadowTwin: true, chunked: true, noCull: true, noProbe: true, noSplit: true };
      const w = { e, src, t, k: 0, view: new BoxTest(), ver: -1, n: -1, full: 0 }; src.parent.add(t); this.twins.push(w); (e.twins || (e.twins = [])).push(w);
      t.onBeforeShadow = (r, o, cam, sh) => { w.full = -1; if (sh === this.sun && w.k < t.count && w.view.covers(sh)) { w.full = t.count; t.count = w.k; } };
      t.onAfterShadow = () => { if (w.full >= 0) t.count = w.full; w.full = -1; };
    }
  }
  /** before the shadow maps are drawn. lights: every shadow-casting light of the map (the sun first) */
  shadows(lights) {
    if (!this.twins.length) return;
    const on = VC.on && !!lights[0] && lights.every((l) => !l || (l.shadow.camera.layers.mask & (1 << CASTER_LAYER)));
    if (on !== this.twinsOn) { this.twinsOn = on; for (const w of this.twins) { w.src.castShadow = !on; w.t.visible = false; } }
    if (!on) return;
    const sh = this.sun = lights[0].shadow.camera;
    for (const w of this.twins) {
      const { src, t } = w, v = src.visible && src.count > 0; if (t.visible !== v) t.visible = v; if (!v) continue;
      const fresh = w.ver !== src.instanceMatrix.version || w.n !== src.count; if (!fresh && w.view.covers(sh, 0.6)) continue;
      const A = src.instanceMatrix.array, B = t.instanceMatrix.array, n = src.count, V = w.view.begin(sh, 14), c = w.e.c, W = src.matrixWorld, s = W.getMaxScaleOnAxis();
      if (!fresh && !w.S) w.S = new Float32Array(B.length);
      const from = fresh ? A : (w.S.set(B.subarray(0, n * 16)), w.S); let lo = 0, hi = n;
      for (let i = 0; i < n; i++) { const o = i * 16; at(from, o, c, W); const to = (V.sees(_d.x, _d.y, _d.z, w.e.r * size(from, o) * s) ? lo++ : --hi) * 16; for (let q = 0; q < 16; q++) B[to + q] = from[o + q]; }
      w.k = lo; w.ver = src.instanceMatrix.version; w.n = t.count = n; t.instanceMatrix.clearUpdateRanges(); t.instanceMatrix.addUpdateRange(0, n * 16); t.instanceMatrix.needsUpdate = true;
    }
  }
}
/** the values a set keeps per instance besides matrix and color */
function extras(e) {
  const out = []; for (const m of e.ms) { const A = m.geometry.attributes; for (const k in A) { const a = A[k]; if (a.isInstancedBufferAttribute && (k !== 'aGIp' || m.userData.giE && m.userData.giE.a === a) && !out.includes(a)) out.push(a); } }
  return out;
}
const CASTER_LAYER = 7;                                           // reflect.js
const tri = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const size = (A, o) => Math.sqrt(Math.max(A[o] ** 2 + A[o + 1] ** 2 + A[o + 2] ** 2, A[o + 4] ** 2 + A[o + 5] ** 2 + A[o + 6] ** 2, A[o + 8] ** 2 + A[o + 9] ** 2 + A[o + 10] ** 2));
const at = (A, o, c, W) => _d.set(A[o] * c.x + A[o + 4] * c.y + A[o + 8] * c.z + A[o + 12], A[o + 1] * c.x + A[o + 5] * c.y + A[o + 9] * c.z + A[o + 13], A[o + 2] * c.x + A[o + 6] * c.y + A[o + 10] * c.z + A[o + 14]).applyMatrix4(W);
/** the sun's shadow box seen along its light, grown by `move` */
class BoxTest {
  constructor() { this.m = new Float64Array(9); this.c = new THREE.Vector3(); this.ok = false; }
  begin(cam, move) { const E = cam.matrixWorld.elements, m = this.m; for (let i = 0; i < 3; i++) { m[i] = E[i]; m[3 + i] = E[4 + i]; m[6 + i] = E[8 + i]; } this.c.set(E[12], E[13], E[14]); this.w = cam.right; this.h = cam.top; this.move = move; this.ok = cam.isOrthographicCamera === true; return this; }
  off(x, y, z, k) { const m = this.m; return Math.abs((x - this.c.x) * m[k] + (y - this.c.y) * m[k + 1] + (z - this.c.z) * m[k + 2]); }
  sees(x, y, z, r) { return !this.ok || this.off(x, y, z, 0) <= this.w + this.move + r && this.off(x, y, z, 3) <= this.h + this.move + r; }
  covers(cam, part = 1) { const E = cam.matrixWorld.elements, m = this.m, k = this.move * part; return this.ok && cam.right <= this.w && cam.top <= this.h && E[8] * m[6] + E[9] * m[7] + E[10] * m[8] > 0.999999 && E[0] * m[0] + E[1] * m[1] + E[2] * m[2] > 0.99999 && this.off(E[12], E[13], E[14], 0) <= k && this.off(E[12], E[13], E[14], 3) <= k; }
}

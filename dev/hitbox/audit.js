// [hitbox] Collision ("hitbox") audit for a loaded map: what is DRAWN against what the car COLLIDES with. Page side; run it
// through the runner (muted headless, under the headless lock):
//   node dev/hitbox/run.mjs <map|all> inventory,edges,solids,objects,probes [--port=5187] [--opt=step:2] [--car=s13]
// or in a ?dev&mute page: const A = await import('/dev/hitbox/audit.js'); await A.run('edges', { step: 2 })
//
// Drawn geometry = every visible, opaque mesh of the map (instanced ones per instance) except the terrain, the road surface,
// water, alpha-cut foliage and the car. It is ray cast with three-mesh-bvh (dev only: nothing here changes the game).
// Collision geometry = the road's barrier lines (road.rails, minus railOpen), level.solids (hard, or soft = breakaway posts),
// the prop bodies (propphys: barriers, tire stacks, cones) and terrain too steep to drive up (game.js terrainContact).
//
// modes
//   inventory  mesh classes (drawn / skipped and why), solids and props by kind: a first look at a new map
//   edges      every `step` m along the course, both sides: a level ray from the centre line outward at 0.3, 0.6 and 0.95 m
//              above the road. tDraw = first drawn surface, tColl = first collider (and which). Runs of samples where
//                ghost      something is drawn inside the drivable corridor with no collider there (you drive through it)
//                invisible  a rail / hard solid stops the car where nothing is drawn within `tol` (an invisible wall)
//              plus, per barrier kind, how far the drawn face stands off the collision line (gap stats)
//   solids     every hard solid near the road: rays at it from 8 sides at bumper height: drawn surface vs collider surface
//              (a pole in the air, a box bigger or smaller than its model, a solid under a bridge deck)
//   objects    every drawn instance inside the corridor that reaches body height: is it covered by a collider?
//   slides     [karstv3] as probes, the car sliding flank-first (heading 60-90 deg off its velocity) into the edge at 60-100 km/h
//   probes     driving: the car is thrown at the edge every `every` m (both sides; 35 deg at 80 km/h, 70 deg at 50 km/h,
//              12 deg at 120 km/h) with the full game step (rails, solids, terrain, props): pass-through, launch (lifted
//              > 0.5 m), stuck, snag (a glancing hit that stops the car dead), tip
import * as THREE from 'three';
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';

const g = () => window.__game;
const SKIP_NAME = /grass|leaf|leaves|foliage|flower|petal|decal|skid|smoke|spark|water|ocean|reservoir|lava|cloud|fog|haze|glow|light(cone|shaft)|halo|impostor|skidmark/i;
const _n = new THREE.Vector3(), _ray = new THREE.Raycaster(), _m = new THREE.Matrix4(), _box = new THREE.Box3(), _o = new THREE.Vector3(), _d = new THREE.Vector3();
const PROXY_MAT = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

function matsOf(o) { return Array.isArray(o.material) ? o.material : [o.material]; }
// why a mesh is not drawn solid geometry (null = it is)
function skipWhy(o, L, G) {
  if (!o.visible) return 'hidden';
  if (o === L.terrain?.mesh) return 'terrain';
  if (o.isPoints || o.isLine || o.isSprite) return 'points';
  if (o.isSkinnedMesh) return 'skinned';
  if (o.isBatchedMesh) return 'batched';
  if (o.userData.probeOnly) return 'probeOnly';
  const ms = matsOf(o).filter(Boolean);
  if (!ms.length) return 'nomat';
  if (ms.every((m) => m.visible === false || m.colorWrite === false)) return 'invisible';
  if (ms.every((m) => (m.transparent && (m.opacity < 0.95 || !m.depthWrite)) || m.blending === THREE.AdditiveBlending)) return 'transparent';
  if (ms.every((m) => m.alphaTest > 0 || m.alphaToCoverage)) return 'alphacut';
  if (ms.every((m) => m.isShaderMaterial && !m.isMeshStandardMaterial)) return 'shader';
  const n = (o.name || '') + ' ' + (o.parent?.name || '');
  if (SKIP_NAME.test(n)) return 'name';
  return null;
}
function nameOf(o) { let n = o.name, p = o.parent; for (let k = 0; !n && p && k < 3; k++) { n = p.name; p = p.parent; } const m = matsOf(o)[0] || {}, gn = (o.geometry && o.geometry.name) || '', mn = m.name || (m.map && m.map.name) || ''; return (n || (o.isInstancedMesh ? 'inst' : 'mesh')) + (gn && gn !== n ? '/' + gn : '') + (mn && mn !== n ? '|' + mn : '') + (o.userData.rail ? ':rail' : o.userData.railPosts ? ':posts' : ''); }

function info(e) { const ch = []; for (let p = e.o; p && ch.length < 6; p = p.parent) ch.push(p.name || p.type); const m = matsOf(e.o)[0] || {}; return { chain: ch.join('<'), mat: m.type + (m.name ? ':' + m.name : ''), verts: e.geo.attributes.position.count, ud: Object.keys(e.o.userData || {}).join(',') }; }
// ------------------------------------------------------------------ drawn geometry: a 2D grid of world boxes, BVH ray casts
class Drawn {
  constructor(L, G, cell = 8) {
    this.L = L; this.G = G; this.cell = cell; this.grid = new Map(); this.big = []; this.entries = []; this.skipped = {}; this.kept = {};
    if (!THREE.BufferGeometry.prototype.computeBoundsTree) THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
    this.proxy = new THREE.Mesh(new THREE.BufferGeometry(), PROXY_MAT); this.proxy.raycast = acceleratedRaycast;
    this.road = L.road; this.surfaceMeshes = new Set();
    // the road's own surface pieces (not barriers / posts): flat, horizontal: a level ray from above can only graze them
    this.road.group && this.road.group.traverse((o) => { if (o.isMesh && !o.userData.rail && !o.userData.railBatch && !o.userData.railPosts) { const gb = o.geometry.boundingBox || (o.geometry.computeBoundingBox(), o.geometry.boundingBox); if (gb.max.y - gb.min.y < 0.5 && !o.isInstancedMesh) this.surfaceMeshes.add(o); } });
  }
  build() {
    const L = this.L, carRoot = this.G.model && this.G.model.root; this.grid.clear(); this.big.length = 0; this.entries.length = 0; this.skipped = {}; this.kept = {};
    L.root.updateMatrixWorld(true);
    const carSet = new Set(); carRoot && carRoot.traverse((o) => carSet.add(o));
    L.scene.traverse((o) => {
      if (!o.isMesh && !o.isInstancedMesh && !o.isPoints && !o.isLine && !o.isBatchedMesh) return;
      if (carSet.has(o)) return;
      let vis = true; for (let p = o; p; p = p.parent) if (!p.visible) { vis = false; break; }
      const why = !vis ? 'hidden' : this.surfaceMeshes.has(o) ? 'roadsurface' : skipWhy(o, L, this.G), nm = nameOf(o);
      if (why) { const k = why + ':' + nm; this.skipped[k] = (this.skipped[k] || 0) + (o.isInstancedMesh ? o.count : 1); return; }
      const geo = o.geometry; if (!geo || !geo.attributes.position) return;
      if (!geo.boundingBox) geo.computeBoundingBox();
      const n = o.isInstancedMesh ? o.count : 1; this.kept[nm] = (this.kept[nm] || 0) + n;
      for (let k = 0; k < n; k++) {
        const M = new THREE.Matrix4(); if (o.isInstancedMesh) { o.getMatrixAt(k, _m); M.multiplyMatrices(o.matrixWorld, _m); } else M.copy(o.matrixWorld);
        if (Math.abs(M.determinant()) < 1e-9) continue;   // scaled to nothing (hidden instance)
        const box = geo.boundingBox.clone().applyMatrix4(M);
        const e = { o, k, M, box, name: nm, geo }; this.entries.push(e);
        const c = this.cell, x0 = Math.floor(box.min.x / c), x1 = Math.floor(box.max.x / c), z0 = Math.floor(box.min.z / c), z1 = Math.floor(box.max.z / c);
        if ((x1 - x0 + 1) * (z1 - z0 + 1) > 400) { this.big.push(e); continue; }
        for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const key = i * 100003 + j; let a = this.grid.get(key); if (!a) this.grid.set(key, a = []); a.push(e); }
      }
    });
    return this;
  }
  near(x0, z0, x1, z1, out = new Set()) {
    const c = this.cell; for (let i = Math.floor(Math.min(x0, x1) / c); i <= Math.floor(Math.max(x0, x1) / c); i++) for (let j = Math.floor(Math.min(z0, z1) / c); j <= Math.floor(Math.max(z0, z1) / c); j++) { const a = this.grid.get(i * 100003 + j); if (a) for (const e of a) out.add(e); }
    for (const e of this.big) out.add(e); return out;
  }
  // first drawn hit along a ray from o (Vector3) in direction d (unit) up to far: { t, e } or null
  cast(o, d, far, cands) {
    _ray.set(o, d); _ray.near = 0; _ray.far = far; let best = null;
    const hits = this._h || (this._h = []);
    for (const e of cands) {
      if (!_ray.ray.intersectsBox(e.box)) continue;
      if (!e.geo.boundsTree) { try { e.geo.computeBoundsTree(); } catch (err) { continue; } }
      this.proxy.geometry = e.geo; this.proxy.matrixWorld.copy(e.M); hits.length = 0;
      this.proxy.raycast(_ray, hits);
      for (const h of hits) {
        if (h.distance > far || (best && h.distance >= best.t)) continue;
        const ny = h.face ? Math.abs(_n.copy(h.face.normal).transformDirection(e.M).y) : 0;
        if (ny > 0.75 && !this.keepGround) continue;   // a ground-like face (a verge, a gravel trap, a ramp): driven on, not hit
        best = { t: h.distance, e, ny };
      }
    }
    return best;
  }
}

// ------------------------------------------------------------------ collision geometry along a level ray
const softSolid = (o) => !o.rigid && (o.breakaway || o.pole || (o.r !== undefined && o.r <= 0.17));
function rayCircle(ox, oz, dx, dz, cx, cz, r) { const fx = ox - cx, fz = oz - cz, b = fx * dx + fz * dz, c = fx * fx + fz * fz - r * r, D = b * b - c; if (D < 0) return null; const t = -b - Math.sqrt(D); return t >= 0 ? t : (c < 0 ? 0 : null); }
function rayBox(ox, oz, dx, dz, o) {
  const co = Math.cos(o.yaw), so = Math.sin(o.yaw), px = ox - o.x, pz = oz - o.z;
  const lx = px * co - pz * so, lz = px * so + pz * co, ldx = dx * co - dz * so, ldz = dx * so + dz * co;
  let t0 = -Infinity, t1 = Infinity;
  for (const [p, d, h] of [[lx, ldx, o.hx], [lz, ldz, o.hz]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(p) > h) return null; continue; } let a = (-h - p) / d, b = (h - p) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
  if (t0 > t1 || t1 < 0) return null; return Math.max(0, t0);
}
class Coll {
  constructor(L) {
    this.L = L; this.road = L.road; this.S = {}; const c = 8; this.cell = c; this.grid = new Map();
    for (const o of L.solids || []) { const R = o.r !== undefined ? o.r : Math.hypot(o.hx, o.hz); for (let i = Math.floor((o.x - R) / c); i <= Math.floor((o.x + R) / c); i++) for (let j = Math.floor((o.z - R) / c); j <= Math.floor((o.z + R) / c); j++) { const k = i * 100003 + j; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); if (!a.includes(o)) a.push(o); } }
  }
  solidsNear(x0, z0, x1, z1) { const c = this.cell, out = new Set(); for (let i = Math.floor(Math.min(x0, x1) / c) - 1; i <= Math.floor(Math.max(x0, x1) / c) + 1; i++) for (let j = Math.floor(Math.min(z0, z1) / c) - 1; j <= Math.floor(Math.max(z0, z1) / c) + 1; j++) { const a = this.grid.get(i * 100003 + j); if (a) for (const o of a) out.add(o); } return out; }
  // first collider along the 2D ray (ox,oz)+(dx,dz)t, t<=far, at height y (world) for props: { t, kind, what }
  cast(ox, oz, dx, dz, far, y, i, sd) {
    const r = this.road; let best = { t: far, kind: 'none', what: '' };
    if (r.rails && r.rails[sd] && !(r.railOpen && r.railOpen[sd][i])) {
      const R = r.rails[sd], P = r.pt(i, 0, 0, {}), t = (R[i * 2] - P.x) * dx + (R[i * 2 + 1] - P.z) * dz;   // lateral distance of the rail point
      const t0 = (P.x - ox) * dx + (P.z - oz) * dz;
      if (t + t0 >= 0 && t + t0 < best.t) best = r.railCurb && r.railCurb[sd][i] ? { t: t + t0, kind: 'curb', what: 'kerbstone' } : { t: t + t0, kind: 'rail', what: r.opts.barrier || 'rail' };
    }
    for (const o of this.solidsNear(ox, oz, ox + dx * far, oz + dz * far)) {
      if (o.down) continue;
      if (o.y1 !== undefined && (o.y1 < y - 0.3 || o.y0 > y + 0.9)) continue;   // [audit] as world.js collideSolids: its height range is not the car's
      const t = o.r !== undefined ? rayCircle(ox, oz, dx, dz, o.x, o.z, o.r) : rayBox(ox, oz, dx, dz, o);
      if (t !== null && t < best.t) best = { t, kind: softSolid(o) ? 'soft' : 'solid', what: o.r !== undefined ? 'r' + o.r.toFixed(2) : 'box' + o.hx.toFixed(1) + 'x' + o.hz.toFixed(1), o };
    }
    const P = this.L.props;
    if (P) for (const b of P.bodies) {
      if (b.dead || Math.abs(b.x - ox) > far + 3 || Math.abs(b.z - oz) > far + 3) continue;
      if (y < b.cy - b.hh - 0.05 || y > b.cy + b.hh + 0.05) continue;
      const t = b.shape === 'circle' ? rayCircle(ox, oz, dx, dz, b.x, b.z, b.r) : rayBox(ox, oz, dx, dz, b);
      if (t !== null && t < best.t) best = { t, kind: 'prop', what: b.kind };
    }
    return best;
  }
  // terrain too steep to drive up, along the ray (game.js terrainContact: a side point ~1 m from the car's middle)
  terrainWall(ox, oz, dx, dz, far, hint) {
    const S = this.S, r = this.road, step = 0.25, back = 0.95, SW = Math.tan(48 * Math.PI / 180);
    for (let t = back; t <= far; t += step) {
      r.surface(ox + dx * t, oz + dz * t, hint, S); if (S.onRoad) continue; const y = S.y;
      r.surface(ox + dx * (t - back), oz + dz * (t - back), hint, S); if (y - S.y > SW * back + 0.18) return t;
    }
    return null;
  }
}

function runsOf(list, key, gap) {
  list.sort((a, b) => (a.side - b.side) || (a.s - b.s)); const out = [];
  for (const h of list) { const r = out[out.length - 1]; if (r && r.side === h.side && h.s - r.s1 <= gap && r[key] === h[key]) { r.s1 = h.s; r.n++; if (Math.abs(h.d) > Math.abs(r.worst)) { r.worst = h.d; r.at = h.s; r.t = h.t; } } else out.push({ side: h.side, s0: h.s, s1: h.s, n: 1, worst: h.d, at: h.s, t: h.t, [key]: h[key], coll: h.coll, box: h.box, yRoad: h.yRoad, h: h.h, info: h.info }); }
  for (const r of out) { r.worst = +r.worst.toFixed(2); r.t = +(+r.t).toFixed(2); }
  return out;
}
// road position of a world point anywhere on the map (road.project only searches around its hint)
function where(L, x, z, out = {}) { const q = L.track.project(x, z, -1, {}); return L.road.project(x, z, q.s, out); }
function courseRange(r) { return r.loop ? [r.sLine, r.sLine + r.lapLength] : [Math.max(r.track.s0 ?? 0, r.sStart - 20), r.sFinish + 20]; }
const rel = (r, s) => Math.round(s - (r.loop ? r.sLine : r.sStart));
// stream the map's dressing in around course position s: the scatter, and every updater that culls or swaps by camera
// position (container chunks, kit LOD bands): the camera is put over the road there
function focus(L, s) {
  const G = g(), C = G.camera, r = L.road, p = r.pose(r.loop ? r.wrapS(s) : s, 0, {}), y = r.surface(p.x, p.z, s, {}).y;
  L.focusS = s; C.position.set(p.x, y + 2, p.z); C.lookAt(p.x + Math.sin(p.h) * 10, y + 1, p.z + Math.cos(p.h) * 10); C.updateMatrixWorld(true);
  try { L.update(0.5, G.time, C, C.position.clone()); } catch (e) { /* a map updater that needs the car */ }
  if (L.scatter) L.scatter.update(s, true, C);
}

// ------------------------------------------------------------------ modes
export async function run(mode, o = {}) {
  const G = g(), L = G.level; G.noRailVtx = !!(o.novtx && +o.novtx);   // [karstv4] the rail-point test off (the pre-v3 barrier step), for before / after
  if (G.state === 'countdown') for (let i = 0; i < 400 && G.state === 'countdown'; i++) G.step(1 / 60);
  if (mode === 'inventory') return inventory(L, G);
  if (mode === 'edges') return edges(L, G, o);
  if (mode === 'solids') return solidsCheck(L, G, o);
  if (mode === 'objects') return objects(L, G, o);
  if (mode === 'probes') return probes(L, G, o);
  if (mode === 'slides') return probes(L, G, { ...o, cases: [[60, 25, 80], [40, 22, 70], [80, 17, 90], [25, 28, 60]] });   // [karstv3] drifting flank-first into the edge (3rd: the heading turned that far off the velocity)
  if (mode === 'view') return view(L, G, o);
  if (mode === 'wallshot') return wallshot(L, G, o);
  if (mode === 'railinfo') return railinfo(L, G, o);
  if (mode === 'mods') return mods(L, G, o);
  if (mode === 'nosein') return nosein(L, G, o);
  if (mode === 'seam') return seam(L, G, o);
  if (mode === 'scrapes') return scrapeTest(L, G, o);   // [audit]
  if (mode === 'ground') return ground(L, G, o);         // [audit] the physics' ground against the drawn ground (sinking, floating)
  if (mode === 'ride') return ride(L, G, o);             // [audit] air, jolts, drag and wrong surfaces driving down the lanes
  if (mode === 'carplan') { const t = await (await import('/dev/hitbox/carplan.js')).measure(o.cars ? String(o.cars).split('+') : null); return { summary: { cars: Object.keys(t).length }, table: t }; }
  throw new Error('mode? ' + mode);
}

function inventory(L, G) {
  const D = new Drawn(L, G).build(), sol = {}, props = {};
  for (const o of L.solids || []) { const k = (softSolid(o) ? 'soft ' : 'hard ') + (o.r !== undefined ? 'circle' : 'box') + Object.keys(o).filter((k) => !['x', 'z', 'r', 'hx', 'hz', 'yaw'].includes(k)).map((k) => ' ' + k).join(''); sol[k] = (sol[k] || 0) + 1; }
  for (const b of (L.props && L.props.bodies) || []) props[b.kind] = (props[b.kind] || 0) + 1;
  const top = (O, n) => Object.fromEntries(Object.entries(O).sort((a, b) => b[1] - a[1]).slice(0, n));
  return { summary: { map: G.mapId, barrier: L.road.opts.barrier, railOff: L.road.railOff, rails: !!(L.road.rails && L.road.rails[0]), railOpen: !!L.road.railOpen, solids: sol, props, drawnEntries: D.entries.length, terrainMap: !!L.terrain, hitboxProps: L.hitboxProps || null }, kept: top(D.kept, 80), skipped: top(D.skipped, 80) };
}

function edges(L, G, o) {
  const r = L.road, tr = L.track, step = o.step || 2, tol = o.tol ?? 0.3, H = o.heights || [0.3, 0.6, 0.95], S = {};
  const [sa, sb] = courseRange(r), D = new Drawn(L, G), C = new Coll(L), ghost = [], invis = [], gaps = {}, P = {}, P1 = {};
  let lastFocus = -1e9, n = 0; const t0 = performance.now();
  for (let s = sa + 0.37; s < sb; s += step) {   // (0.37: off the 4 m block joints of the precast barriers)
    if (Math.abs(s - lastFocus) > 48) { focus(L, s); D.build(); lastFocus = s; }
    const sw = r.loop ? r.wrapS(s) : s, i = Math.max(0, Math.min(r.n - 1, Math.round(sw / tr.ds)));
    r.pose(sw, 0, P); r.pose(sw, 1, P1); const lx = P1.x - P.x, lz = P1.z - P.z;
    for (const sd of [0, 1]) {
      const side = sd ? 1 : -1, dx = lx * side, dz = lz * side, rail = r.rails && r.rails[sd] ? Math.abs((r.rails[sd][i * 2] - P.x) * lx + (r.rails[sd][i * 2 + 1] - P.z) * lz) : 40;
      // the rays run at heights over the road's edge (a banked or cambered road: the centre line's height would pass over the low
      // side's barrier and into the high side's)
      const tE = Math.max(0, Math.min(rail, r.rw[i]) - 0.4), yC = r.surface(P.x + dx * tE, P.z + dz * tE, sw, S).y;
      const far = Math.min(45, rail + 2.5);
      // start a little inside the road edge: the ray must not begin inside a median / something standing on the centre line
      const st = Math.max(0, Math.min(r.rw[i] - 1.5, 1.0)), ox = P.x + dx * st, oz = P.z + dz * st;
      const cands = D.near(ox, oz, ox + dx * far, oz + dz * far);
      let tD = Infinity, eD = null; const tDh = [];
      for (const h of H) { _o.set(ox, yC + h, oz); _d.set(dx, 0, dz); const hit = D.cast(_o, _d, far, cands); tDh.push(hit ? +(hit.t + st).toFixed(2) : null); if (hit && hit.t + st < tD) { tD = hit.t + st; eD = hit.e; } }
      const c = C.cast(ox, oz, dx, dz, far, yC + 0.5, i, sd); let tC = c.t + st, kind = c.kind, what = c.what;
      const tT = C.terrainWall(P.x, P.z, dx, dz, Math.min(far, tC), sw); if (tT !== null && tT < tC) { tC = tT; kind = 'terrain'; what = 'slope'; }
      n++;
      const rec = { s: rel(r, s), side, t: tC, d: 0, coll: kind + ':' + what };
      if (kind === 'rail' && eD && /:rail/.test(eD.name)) { const k = what, d = tD - tC; (gaps[k] || (gaps[k] = [])).push(d); }
      if (tD < tC - tol) ghost.push({ ...rec, d: +(tD - tC).toFixed(2), t: +tD.toFixed(2), what: eD.name, h: tDh, box: [eD.box.min.x, eD.box.min.y, eD.box.min.z, eD.box.max.x, eD.box.max.y, eD.box.max.z].map((q) => +q.toFixed(1)), yRoad: +yC.toFixed(1), info: info(eD) });
      // the terrain itself is drawn too: where the ground rises through the lowest ray, a wall there is not invisible
      let tTd = Infinity; for (let t = st; t < Math.min(far, tC + 2); t += 0.25) { r.surface(P.x + dx * t, P.z + dz * t, sw, S); if (!S.onRoad && S.y > yC + H[0]) { tTd = t; break; } }
      if (kind === 'curb') { _o.set(ox, yC + 0.07, oz); _d.set(dx, 0, dz); D.keepGround = false; const hit = D.cast(_o, _d, far, cands); const tK = hit ? hit.t + st : Infinity; if (Math.abs(tK - tC) > tol) invis.push({ ...rec, d: +(tK === Infinity ? 9 : tK - tC).toFixed(2), what: 'curb:nocurb', h: [tK === Infinity ? null : +tK.toFixed(2)] }); }   // a kerbstone line must have a kerb face drawn at it (7 cm up)
      else if ((kind === 'rail' || kind === 'solid') && tC < Math.min(tD, tTd) - tol && tC < far - 0.1) invis.push({ ...rec, d: +(tD === Infinity ? 9 : tD - tC).toFixed(2), what: kind + ':' + what, h: tDh });
    }
  }
  const stat = (a) => { a = a.slice().sort((x, y) => x - y); const q = (p) => +a[Math.min(a.length - 1, Math.floor(p * a.length))].toFixed(2); return { n: a.length, p10: q(0.1), p50: q(0.5), p90: q(0.9) }; };
  const G2 = runsOf(ghost, 'what', step * 1.6), I2 = runsOf(invis, 'what', step * 1.6);
  const summary = { map: G.mapId, samples: n, step, secs: +((performance.now() - t0) / 1000).toFixed(1), ghostRuns: G2.length, ghostSamples: ghost.length, invisibleRuns: I2.length, invisibleSamples: invis.length, railGap: Object.fromEntries(Object.entries(gaps).map(([k, a]) => [k, stat(a)])), ghostTop: G2.sort((a, b) => b.n - a.n).slice(0, 12).map((q) => `${q.side < 0 ? 'L' : 'R'} ${q.s0}-${q.s1} ${q.what} d${q.worst} vs ${q.coll}`), invisibleTop: I2.sort((a, b) => b.n - a.n).slice(0, 12).map((q) => `${q.side < 0 ? 'L' : 'R'} ${q.s0}-${q.s1} ${q.what} d${q.worst}`) };
  return { summary, ghost: G2, invisible: I2 };
}

// every hard solid within reach of the road: does its drawn model stand where its collider is?
function solidsCheck(L, G, o) {
  const r = L.road, tr = L.track, D = new Drawn(L, G), S = {}, out = [], list = (L.solids || []).filter((q) => !softSolid(q) && !q.down);
  const reach = o.reach ?? 4;   // only solids a car can touch: within the rails (+reach m)
  let lastFocus = -1e9; const items = [];
  for (const q of list) { where(L, q.x, q.z, S); if (!isFinite(S.s)) continue; const i = Math.max(0, Math.min(r.n - 1, Math.round(S.s / tr.ds))); const sd = S.t > 0 ? 1 : 0, closed = r.rails && r.rails[sd] && !(r.railOpen && r.railOpen[sd][i]), lim = closed ? r.rw[i] + r.railOff : r.rw[i] + (r.rails && r.rails[0] ? r.railOff : 60) + reach; if (Math.abs(S.t) - (q.r ?? Math.max(q.hx, q.hz)) > lim) continue; /* behind a closed barrier line: out of reach */ { const yR = r.surface(q.x, q.z, S.s, {}).y; if (q.y1 !== undefined && (q.y1 < yR + 0.2 || q.y0 > yR + 1.2)) continue; items.push({ q, s: S.s, t: S.t, y: yR }); } }   // [audit] (a solid with a height range a car on the road never meets, a tree on the hill over a tunnel, is not in reach)
  items.sort((a, b) => a.s - b.s);
  for (const it of items) {
    if (Math.abs(it.s - lastFocus) > 48) { focus(L, it.s); D.build(); lastFocus = it.s; }
    // inside out: from the collider's centre at bumper height (over the road there: a solid under a bridge deck is not met by
    // a car on the deck) along 8 directions, the first drawn surface against the collider's own edge
    const q = it.q, R = q.r !== undefined ? q.r : Math.hypot(q.hx, q.hz), far = R + 2.5; let worst = 0, missing = 0; const deltas = [];
    const roadY = r.surface(q.x, q.z, it.s, S).y, y = roadY + 0.5, cands = D.near(q.x - far, q.z - far, q.x + far, q.z + far);
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + 0.13, dx = Math.cos(a), dz = Math.sin(a);
      let tC; if (q.r !== undefined) tC = q.r; else { const co = Math.cos(q.yaw), so = Math.sin(q.yaw), ldx = dx * co - dz * so, ldz = dx * so + dz * co; tC = Math.min(Math.abs(ldx) > 1e-6 ? q.hx / Math.abs(ldx) : 1e9, Math.abs(ldz) > 1e-6 ? q.hz / Math.abs(ldz) : 1e9); }
      _o.set(q.x, y, q.z); _d.set(dx, 0, dz); const hit = D.cast(_o, _d, far, cands);
      if (!hit) { missing++; deltas.push(null); continue; }
      const dl = hit.t - tC; deltas.push(+dl.toFixed(2)); if (Math.abs(dl) > Math.abs(worst)) worst = dl;
    }
    const big = deltas.filter((d) => d !== null && Math.abs(d) > 0.35).length;
    if (missing >= 5 || big >= 3) out.push({ s: rel(r, it.s), t: +it.t.toFixed(1), x: +q.x.toFixed(1), z: +q.z.toFixed(1), what: q.r !== undefined ? 'r' + q.r : `box ${q.hx.toFixed(2)}x${q.hz.toFixed(2)}`, flags: Object.keys(q).filter((k) => !['x', 'z', 'r', 'hx', 'hz', 'yaw'].includes(k)).join(','), missing, big, worst: +worst.toFixed(2), deltas, yRoad: +roadY.toFixed(1), yGround: +(L.terrain ? L.terrain.height(q.x, q.z) : 0).toFixed(1) });
  }
  const byWhat = {}; for (const q of out) { const k = q.what + (q.flags ? ' ' + q.flags : '') + (q.missing >= 5 ? ' MISSING' : ''); byWhat[k] = (byWhat[k] || 0) + 1; }
  return { summary: { map: G.mapId, checked: items.length, bad: out.length, byWhat }, bad: out };
}

// drawn instances inside the drivable corridor that reach body height but have no collider
const _fv = new THREE.Vector3();
function footprint(e, y0, y1) {   // world xz box of the instance's vertices between heights y0 and y1, or null
  const P = e.geo.attributes.position, step = Math.max(1, Math.floor(P.count / 4000)); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, n = 0;
  for (let i = 0; i < P.count; i += step) { _fv.fromBufferAttribute(P, i).applyMatrix4(e.M); if (_fv.y < y0 || _fv.y > y1) continue; n++; if (_fv.x < x0) x0 = _fv.x; if (_fv.x > x1) x1 = _fv.x; if (_fv.z < z0) z0 = _fv.z; if (_fv.z > z1) z1 = _fv.z; }
  return n >= 3 ? { x0, x1, z0, z1 } : null;
}
function objects(L, G, o) {
  const r = L.road, tr = L.track, S = {}, C = new Coll(L), D = new Drawn(L, G), [sa, sb] = courseRange(r), found = new Map();
  const covered = (x, z, hint) => {
    for (const q of C.solidsNear(x - 1, z - 1, x + 1, z + 1)) { if (q.r !== undefined ? Math.hypot(q.x - x, q.z - z) < q.r + 0.3 : rayBox(x, z, 1, 0, { ...q, hx: q.hx + 0.3, hz: q.hz + 0.3 }) === 0) return 'solid'; }
    if (L.props) for (const bd of L.props.bodies) if (Math.hypot(bd.x - x, bd.z - z) < 0.6 + (bd.r || Math.max(bd.hx || 0, bd.hz || 0))) return 'prop';
    if (L.softPosts) for (const sp of L.softPosts) if (Math.hypot(sp.x - x, sp.z - z) < 0.5) return 'post';
    r.project(x, z, hint, S); const i = Math.max(0, Math.min(r.n - 1, Math.round(S.s / tr.ds))), sd = S.t > 0 ? 1 : 0;
    if (r.rails && r.rails[sd] && !(r.railOpen && r.railOpen[sd][i])) {
      const P = r.pt(i, 0, 0, {}), R = r.rails[sd], ux = (x - P.x) / Math.max(1e-6, Math.abs(S.t)), uz = (z - P.z) / Math.max(1e-6, Math.abs(S.t));
      const lt = (R[i * 2] - P.x) * ux + (R[i * 2 + 1] - P.z) * uz; if (Math.abs(S.t) > lt - 0.35) return 'behind';   // (at or behind the barrier line: a reflector, a post on it)
    }
    return null;
  };
  for (let s = sa; s < sb; s += 40) {
    focus(L, s); D.build();
    for (const e of D.entries) {
      if (/:rail|:posts/.test(e.name)) continue;
      const b = e.box, sx = b.max.x - b.min.x, sz = b.max.z - b.min.z; if (sx > 40 || sz > 40) continue;   // big structures (buildings, bridges): the edge scan covers them
      const key = e.o.uuid + ':' + e.k; if (found.has(key)) continue;
      const cx0 = (b.min.x + b.max.x) / 2, cz0 = (b.min.z + b.max.z) / 2; where(L, cx0, cz0, S);
      const i = Math.max(0, Math.min(r.n - 1, Math.round(S.s / tr.ds))), sdO = S.t > 0 ? 1 : 0, openO = r.railOpen && r.railOpen[sdO][i];   // [audit] where the barrier is open the car reaches past its line
      const lim = r.rails && r.rails[0] && !openO ? r.rw[i] + r.railOff + 0.3 : r.rw[i] + 15;
      if (Math.abs(S.t) - Math.max(sx, sz) / 2 > lim) continue;   // wholly outside the barrier line
      const hint = S.s, yR = r.surface(cx0, cz0, hint, {}).y; if (b.max.y < yR + 0.2 || b.min.y > yR + 1.1) continue;
      const f = footprint(e, yR + 0.2, yR + 1.1); if (!f) { found.set(key, null); continue; }
      const cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2; r.project(cx, cz, hint, S);
      const ext = Math.max(f.x1 - f.x0, f.z1 - f.z0) / 2;
      // at body height: the footprint's centre and its corners pulled in by a third must each meet a collider
      const pts = [[cx, cz], [f.x0 + (cx - f.x0) / 3, f.z0 + (cz - f.z0) / 3], [f.x1 - (f.x1 - cx) / 3, f.z0 + (cz - f.z0) / 3], [f.x0 + (cx - f.x0) / 3, f.z1 - (f.z1 - cz) / 3], [f.x1 - (f.x1 - cx) / 3, f.z1 - (f.z1 - cz) / 3]];
      const cov = pts.map(([x, z]) => covered(x, z, hint)), miss = cov.filter((c) => !c).length;
      if (cov.every((c) => c === 'behind')) { found.set(key, null); continue; }
      found.set(key, { ok: !!cov[0] && miss <= 1, miss, cov: cov.join(','), name: e.name, s: rel(r, S.s), t: +S.t.toFixed(1), x: +cx.toFixed(1), z: +cz.toFixed(1), ext: +ext.toFixed(2), size: [+(f.x1 - f.x0).toFixed(1), +(b.max.y - b.min.y).toFixed(1), +(f.z1 - f.z0).toFixed(1)] });
    }
  }
  const all = [...found.values()].filter(Boolean), bad = all.filter((q) => !q.ok), byName = {}; for (const q of bad) byName[q.name] = (byName[q.name] || 0) + 1;
  return { summary: { map: G.mapId, inCorridor: all.length, noCollider: bad.length, byName }, bad: bad.slice(0, 600) };
}

// ------------------------------------------------------------------ driving probes
function probes(L, G, o) {
  const r = L.road, tr = L.track, v = G.veh, S = {}, every = o.every || 25, [sa, sb] = courseRange(r), out = [], t0 = performance.now();
  const cases = o.cases || [[35, 22], [70, 14], [12, 33]];   // [deg into the edge, m/s]
  let resp = 0; const oR = G.respawnToTrack.bind(G); G.respawnToTrack = (s) => { resp++; return oR(s); };
  G.renderer.applyQuality && G.renderer.applyQuality('low');
  const place = (s, t, h, sp) => { const p = r.pose(s, t, {}); const R = G.run; if (R) { R.fall = null; R.sink = null; R.offT = 0; R.stuckT = 0; R.lava = null; } v.reset(p.x, p.z, h, sp); v.hintS = s; v.y = r.surface(p.x, p.z, s, S).y; G._air = null; G._sw = null; G.cam.init = false; };
  const inp = { steer: 0, throttle: 0.5, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false };
  try {
    for (let s = sa + 10; s < sb - 10; s += every) {
      const sw = r.loop ? r.wrapS(s) : s, i = Math.round(sw / tr.ds), rw = r.rw[i];
      for (const sd of [0, 1]) {
        const side = sd ? 1 : -1, open = r.railOpen && r.railOpen[sd][i]; if (open) continue;
        for (const [deg, sp, slip = 0] of cases) {
          const a = deg * Math.PI / 180, h0 = tr.heading(sw), t = side * Math.max(0, rw - 3.2 - Math.sin(a) * 4);
          // heading: along the road turned toward the side (pose: +t is right = (-cos h, sin h); heading h moves (sin h, cos h))
          const h = h0 - side * a;
          place(sw, t, h + side * slip * Math.PI / 180, sp); focus(L, sw);
          if (slip) { v.vx = Math.sin(h) * sp; v.vz = Math.cos(h) * sp; v.wRear = sp * Math.cos(slip * Math.PI / 180) / v.S.wheelR; v.wFront[0] = v.wFront[1] = v.wRear; }   // [karstv3] a slide: moving along h, the body turned off it
          const y0 = v.y; let gTop = v.y ?? -1e9, climb = 0;   // [axlefix] climb: above the highest ground it has been over (a wall pushing it up), not lift's drop-off
          let lift = 0, imp = 0, minSp = sp, stuck = 0, tMax = 0, tipped = false, over = -9, hitK = -1, hitSp = sp, sp04 = null, spPrev = sp;
          for (let k = 0; k < 240 * 1.6; k++) {
            G.acc = 0; G.simulate(1 / 240, inp, false);
            r.surface(v.x, v.z, v.hintS, S); const dy = (v.y ?? S.y) - S.y; if (dy > lift) lift = dy; climb = Math.max(climb, (v.y ?? S.y) - gTop); gTop = Math.max(gTop, S.y);
            if (v.lastImpact > imp) imp = v.lastImpact; minSp = Math.min(minSp, v.speed);
            if (v.lastImpact > 0.5 && hitK < 0) { hitK = k; hitSp = spPrev; } if (hitK >= 0 && k === hitK + 96) sp04 = v.speed; spPrev = v.speed;   // the hit itself: speed before it and 0.4 s after
            { const j = Math.max(0, Math.min(r.n - 1, Math.round((v.hintS ?? sw) / tr.ds))), sdj = (v.t ?? 0) > 0 ? 1 : 0, P0 = r.pt(j, 0, 0, {}), Rj = r.rails && r.rails[sdj], lj = Rj && !(r.railOpen && r.railOpen[sdj][j]) ? Math.hypot(Rj[j * 2] - P0.x, Rj[j * 2 + 1] - P0.z) : 99; over = Math.max(over, Math.abs(v.t ?? 0) - lj); }   // past the edge line where the car is
            tMax = Math.max(tMax, Math.abs(v.t ?? 0));
            if (Math.abs(v.slopeR || 0) > 0.6) tipped = true;
            if (G.run && (G.run.fall || G.run.sink != null)) break;
          }
          const fell = !!(G.run && (G.run.fall || G.run.sink != null)), lim = r.rails && r.rails[sd] ? Math.abs((r.rails[sd][i * 2] - r.pose(sw, 0, {}).x) * (-Math.cos(h0)) + (r.rails[sd][i * 2 + 1] - r.pose(sw, 0, {}).z) * Math.sin(h0)) : 99;
          const through = over > 0.3, rec = { over: +over.toFixed(2), s: rel(r, s), side, deg, kmh: Math.round(sp * 3.6), lim: +lim.toFixed(1), tMax: +tMax.toFixed(1), lift: +lift.toFixed(2), climb: +climb.toFixed(2), imp: +imp.toFixed(1), endKmh: Math.round(v.speed * 3.6), minKmh: Math.round(minSp * 3.6) };
          const flags = []; if (fell) flags.push('fell'); if (through) flags.push('through'); if (lift > 0.5) flags.push('launch'); if (tipped) flags.push('tip');
          if (deg <= 15 && sp04 !== null && sp04 < hitSp * 0.5) flags.push('snag');      // a glancing hit keeps most of its speed (run-off drag before or after it is not the hit's)
          if (v.speed < 0.5 && deg <= 40 && hitK >= 0 && Math.abs(v.t ?? 0) > lim - 2.5) flags.push('stuck');   // stopped against the edge
          if (flags.length) out.push({ ...rec, flags: flags.join(',') });
        }
      }
    }
  } finally { G.respawnToTrack = oR; }
  const by = {}; for (const q of out) for (const f of q.flags.split(',')) by[f] = (by[f] || 0) + 1;
  return { summary: { map: G.mapId, secs: +((performance.now() - t0) / 1000).toFixed(1), every, cases, bad: out.length, by, top: out.slice(0, 20).map((q) => `${q.side < 0 ? 'L' : 'R'} ${q.s} ${q.deg}deg ${q.kmh}kmh ${q.flags} lim${q.lim} t${q.tMax} lift${q.lift}`) }, bad: out };
}

// ------------------------------------------------------------------ top-down look with the colliders drawn over the map
// o.spots: 'x:z:size+x:z:size' (world) or o.at: 's:t:size+...' (course metres from the start, metres right). Saves
// dev/shots/hitbox_<map>_<n>.jpg: rails yellow, hard solids red, breakaway solids orange, prop bodies cyan, terrain walls magenta.
export async function shot(name, w = 1100) { const G = g(); G.renderer.render(0.016, G.time); const src = G.renderer.gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); const r = await fetch(location.origin + '/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.86) }); return r.ok ? name : 'fail'; }
export function overlay(L, x0, z0, rad) {
  const r = L.road, S = {}, pos = [], col = [], h0 = L.track.project(x0, z0, -1, {}).s, Y = (x, z) => r.surface(x, z, h0, S).y + 1.3;
  const seg = (ax, az, bx, bz, c) => { pos.push(ax, Y(ax, az), az, bx, Y(bx, bz), bz); col.push(...c, ...c); };
  const near = (x, z) => Math.abs(x - x0) < rad && Math.abs(z - z0) < rad;
  if (r.rails) for (let sd = 0; sd < 2; sd++) { const R = r.rails[sd]; if (!R) continue; for (let i = 0; i + 1 < r.n; i++) { if (r.railOpen && r.railOpen[sd][i]) continue; if (!near(R[i * 2], R[i * 2 + 1])) continue; seg(R[i * 2], R[i * 2 + 1], R[i * 2 + 2], R[i * 2 + 3], [1, 0.9, 0]); } }
  for (const o of L.solids || []) {
    if (!near(o.x, o.z)) continue; const c = softSolid(o) ? [1, 0.5, 0] : [1, 0, 0];
    if (o.r !== undefined) { for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, b = (k + 1) / 16 * Math.PI * 2; seg(o.x + Math.cos(a) * o.r, o.z + Math.sin(a) * o.r, o.x + Math.cos(b) * o.r, o.z + Math.sin(b) * o.r, c); } }
    else { const co = Math.cos(o.yaw), so = Math.sin(o.yaw), P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [o.x + a * o.hx * co + b * o.hz * so, o.z - a * o.hx * so + b * o.hz * co]); for (let k = 0; k < 4; k++) seg(...P[k], ...P[(k + 1) % 4], c); }
  }
  if (L.props) for (const b of L.props.bodies) { if (!near(b.x, b.z)) continue; const c = [0, 1, 1]; if (b.shape === 'circle') for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, e = (k + 1) / 12 * Math.PI * 2; seg(b.x + Math.cos(a) * b.r, b.z + Math.sin(a) * b.r, b.x + Math.cos(e) * b.r, b.z + Math.sin(e) * b.r, c); } else { const co = Math.cos(b.yaw), so = Math.sin(b.yaw), P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, e]) => [b.x + a * b.hx * co + e * b.hz * so, b.z - a * b.hx * so + e * b.hz * co]); for (let k = 0; k < 4; k++) seg(...P[k], ...P[(k + 1) % 4], c); } }
  // terrain walls: grid cells whose ground rises more than a 48-degree slope over 0.5 m
  if (L.terrain) { const SW = Math.tan(48 * Math.PI / 180) * 0.5; for (let x = x0 - rad; x < x0 + rad; x += 0.5) for (let z = z0 - rad; z < z0 + rad; z += 0.5) { r.surface(x, z, h0, S); if (S.onRoad) continue; const y = S.y, yx = r.surface(x + 0.5, z, h0, S).y, yz = r.surface(x, z + 0.5, h0, S).y; if (Math.abs(yx - y) > SW || Math.abs(yz - y) > SW) seg(x, z, x + 0.25, z + 0.25, [1, 0, 1]); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, toneMapped: false })); m.renderOrder = 999; m.frustumCulled = false; L.scene.add(m); return m;
}
async function view(L, G, o) {
  const r = L.road, out = [], list = [];
  if (o.spots) for (const q of String(o.spots).split('+')) { const [x, z, sz] = q.split(':').map(Number); list.push({ x, z, sz: sz || 24 }); }
  if (o.at) for (const q of String(o.at).split('+')) { const [s, t, sz] = q.split(':').map(Number); const p = r.pose((r.loop ? r.sLine : r.sStart) + s, t || 0, {}); list.push({ x: p.x, z: p.z, sz: sz || 24, s }); }
  G.renderer.applyQuality && G.renderer.applyQuality(o.tier || 'medium'); if (G.renderer.drs) G.renderer.drs.on = false;
  const C = G.camera; let n = 0;
  for (const q of list) {
    const pr = where(L, q.x, q.z); focus(L, pr.s); const ov = overlay(L, q.x, q.z, q.sz);
    const y = r.surface(q.x, q.z, pr.s, {}).y, fov = 30, hgt = q.sz / Math.tan(fov / 2 * Math.PI / 180);
    G.model && G.model.root && (G.model.root.visible = !!o.car);
    C.position.set(q.x, y + hgt, q.z + 0.001); C.up.set(0, 0, -1); C.lookAt(q.x, y, q.z); C.fov = fov; C.near = 1; C.far = hgt + 200; C.updateProjectionMatrix(); C.updateMatrixWorld(true);
    for (let i = 0; i < 4; i++) { L.update(0.016, G.time, C, C.position.clone()); G.renderer.render(0.016, G.time); }
    const name = `hitbox_${G.mapId}_${o.tag || 'v'}${n++}`; out.push(await shot(name)); L.scene.remove(ov); ov.geometry.dispose();
    C.up.set(0, 1, 0); C.near = 0.12; C.far = 9000;
    if (o.side) { // a low side look from 9 m away at bumper height, from the road side
      const ov2 = overlay(L, q.x, q.z, q.sz); const p = r.pose(pr.s, pr.t > 0 ? pr.t - 9 : pr.t + 9, {}); C.position.set(p.x, y + 1.2, p.z); C.lookAt(q.x, y + 0.6, q.z); C.fov = 60; C.updateProjectionMatrix(); C.updateMatrixWorld(true);
      for (let i = 0; i < 4; i++) { L.update(0.016, G.time, C, C.position.clone()); G.renderer.render(0.016, G.time); }
      out.push(await shot(`hitbox_${G.mapId}_${o.tag || 'v'}${n - 1}side`)); L.scene.remove(ov2);
    }
  }
  if (G.model && G.model.root) G.model.root.visible = true;
  return { summary: { shots: out } };
}

// ------------------------------------------------------------------ a car put against the edge, for a look at the contact
// o.at 's:side[:deg[:kmh]]+...' (side -1 left, 1 right): the car is driven into the edge at deg / kmh for 1.6 s and braked to a
// stop, then a low camera looks along the edge at the contact and a high one down on it (dev/shots/hitbox_<map>_wall<n>*.jpg)
async function wallshot(L, G, o) {
  const r = L.road, tr = L.track, v = G.veh, S = {}, out = [];
  G.renderer.applyQuality && G.renderer.applyQuality(o.tier || 'high'); if (G.renderer.drs) G.renderer.drs.on = false; if (G.renderer.pipe && G.renderer.pipe.setScale) G.renderer.pipe.setScale(1);
  const inp = { steer: 0, throttle: 0.25, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false }; let n = 0;
  for (const q of String(o.at).split('+')) {
    const [sR, sdR, degR = 20, kmhR = 25] = q.split(':').map(Number), side = sdR < 0 ? -1 : 1, s0 = (r.loop ? r.sLine : r.sStart) + sR, i = Math.round(s0 / tr.ds);
    const a = degR * Math.PI / 180, h0 = tr.heading(s0), t = side * Math.max(0, r.rw[i] - 2.6);
    const p = r.pose(s0, t, {}); if (G.run) { G.run.fall = null; G.run.sink = null; } v.reset(p.x, p.z, h0 - side * a, kmhR / 3.6); v.hintS = s0; v.y = r.surface(p.x, p.z, s0, S).y; G._air = null; G._sw = null;
    focus(L, s0);
    for (let k = 0; k < 240 * 1.6; k++) { G.acc = 0; G.simulate(1 / 240, inp, false); }
    for (let k = 0; k < 120; k++) { G.acc = 0; G.simulate(1 / 240, { ...inp, throttle: 0, brake: 1 }, false); }
    try { G.syncCar && G.syncCar(0.016); } catch (e) { /* older build */ }
    const C = G.camera, hc = v.h, fx = Math.sin(hc), fz = Math.cos(hc), rx = -Math.cos(hc), rz = Math.sin(hc), y = (v.y || 0);
    const cx = v.x - rx * side * 0.2 - fx * 5.0, cz = v.z - rz * side * 0.2 - fz * 5.0;   // behind the car, just road side of its flank
    for (const [nm, P, T] of [['low', [cx, y + 0.9, cz], [v.x + rx * side * 1.0, y + 0.45, v.z + rz * side * 1.0]], ['top', [v.x + rx * side * 0.6 - fx * 0.01, y + 7, v.z + rz * side * 0.6], [v.x + rx * side * 0.6, y, v.z + rz * side * 0.6]]]) {
      C.position.set(...P); C.up.set(0, 1, 0); C.lookAt(...T); C.fov = nm === 'top' ? 50 : 55; C.updateProjectionMatrix(); C.updateMatrixWorld(true);
      for (let k = 0; k < 6; k++) { L.update(0.016, G.time, C, C.position.clone()); G.renderer.render(0.016, G.time); }
      out.push(await shot(`hitbox_${G.mapId}_${o.tag || "wall"}${n}${nm}`));
    }
    r.project(v.x, v.z, v.hintS, S); out.push({ n, s: sR, side, t: +S.t.toFixed(2), rail: +(r.rw[i] + r.railOff).toFixed(2) }); n++;
  }
  return { summary: { shots: out } };
}

// ------------------------------------------------------------------ the edge line, sample by sample: o.from, o.to (course m), o.side
function railinfo(L, G, o) {
  const r = L.road, tr = L.track, base = r.loop ? r.sLine : r.sStart, sd = (o.side ?? 1) > 0 ? 1 : 0, out = [];
  for (let s = base + (o.from ?? 0); s <= base + (o.to ?? 100); s += tr.ds) {
    const i = Math.round(s / tr.ds), c = r.pt(i, 0, 0, {}), R = r.rails && r.rails[sd];
    out.push(`${Math.round(s - base)} rw${r.rw[i].toFixed(1)} rail${R ? Math.hypot(R[i * 2] - c.x, R[i * 2 + 1] - c.z).toFixed(2) : '-'} open${r.railOpen ? r.railOpen[sd][i] : '-'} vis${r.railVis ? r.railVis[sd][i] : '-'} curb${r.railCurb ? r.railCurb[sd][i] : '-'} tags:${(tr.tags || []).filter((g) => s >= g.s0 && s <= g.s1).map((g) => g.tag).join(',')}`);
  }
  return { summary: out };
}

// ------------------------------------------------------------------ career parts against the outline: o.cars 'a+b', every visible
// part fitted (track coilovers, swan-neck wing, lip, skirts, diffuser); the outline, curb contact and a throw into the edge
async function mods(L, G, o) {
  const out = [], r = L.road, ids = String(o.cars || 's13+chaser+ae86+r35').split('+'), PARTS = { susp: 'coilT', wing: 'swan', lip: 'lip', skirts: 'skirts', diffuser: 'diff' };
  const keep = G.career && G.career.installed;
  for (const id of ids) {
    try {
      if (G.career) G.career.installed = (cid) => (cid === id ? PARTS : (keep ? keep.call(G.career, cid) : {}));
      await G.selectCar(id); if (G.refitCar) G.refitCar(id, true);
      const v = G.veh, ol = v.ol, H = G.model && G.model.userData && G.model.userData.hitbox;
      const rec = { id, front: +ol.front.toFixed(3), rear: +ol.rear.toFixed(3), rideDrop: +(G.model.rideDrop || 0).toFixed(3), curbBody: v.curbBody ? v.curbBody.map(Number).join('') : '-', ext: H ? H.ext : null };
      // throws: a curb (s, side) and the wall, 35 deg 79 km/h and 12 deg 119 km/h; NaN / stuck checks
      const S = {}, inp = { steer: 0, throttle: 0.5, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false }, res = [];
      for (const [s, side, deg, kmh] of (o.throws ? String(o.throws).split('+').map((q) => q.split(':').map(Number)) : [[6, 1, 35, 79], [6, 1, 12, 119], [156, -1, 35, 79]])) {
        const s0 = (r.loop ? r.sLine : r.sStart) + s, i = Math.round(s0 / L.track.ds), a = deg * Math.PI / 180, p = r.pose(s0, side * Math.max(0, r.rw[i] - 3.2), {});
        if (G.run) { G.run.fall = null; G.run.sink = null; } v.reset(p.x, p.z, L.track.heading(s0) - side * a, kmh / 3.6); v.hintS = s0; v.y = r.surface(p.x, p.z, s0, S).y; G._air = null; G._sw = null; focus(L, s0);
        let bad = false; for (let k = 0; k < 240 * 1.6; k++) { G.acc = 0; G.simulate(1 / 240, inp, false); if (!Number.isFinite(v.x + v.z + v.vx + v.vz)) { bad = true; break; } }
        r.project(v.x, v.z, v.hintS, S); res.push(`${s}${side > 0 ? 'R' : 'L'} ${deg}/${kmh}: ${bad ? 'NaN' : Math.round(v.speed * 3.6) + ' km/h t' + S.t.toFixed(2)}`);
      }
      rec.throws = res; out.push(rec);
    } catch (e) { out.push({ id, err: String(e && e.stack || e).slice(0, 300) }); }
  }
  if (G.career) G.career.installed = keep;
  return { summary: out };
}

// ------------------------------------------------------------------ near-head-on slides into the walls of a narrow deck, then the
// driver steers away on the throttle (what a player does). o.ranges 's0:s1+...' (course m), o.step m, o.degs '75:85:90', o.kmh.
// stuck = net displacement under 1.5 m over the 2.5 s after the hit (the game's pinned-against-a-wall reset); for each stuck case
// the contact: which corners touch and the wall normals at the end
async function nosein(L, G, o) {
  const r = L.road, tr = L.track, v = G.veh, S = {}, base = r.loop ? r.sLine : r.sStart, out = [], cases = [];
  const degs = String(o.degs || '70:80:90').split(':').map(Number), kmhs = String(o.kmh || '45:60').split(':').map(Number);
  for (const rg of String(o.ranges).split('+')) {
    const [a, b] = rg.split(':').map(Number);
    for (let sR = a; sR <= b; sR += (o.step || 8)) for (const side of [-1, 1]) for (const deg of degs) for (const kmh of kmhs) { let best = null;
     for (const esc of ['left', 'right', 'reverse']) {   // the driver's ways out after the hit: full lock either way on the throttle, or back out
      const s0 = base + sR, i = Math.round(s0 / tr.ds), h0 = tr.heading(s0), p = r.pose(s0, -side * 1.0, {});
      if (G.run) { G.run.fall = null; G.run.sink = null; G.run.stuckT = 0; } v.reset(p.x, p.z, h0 - side * deg * Math.PI / 180, kmh / 3.6); v.hintS = s0; v.y = r.surface(p.x, p.z, s0, S).y; G._air = null; G._sw = null; focus(L, s0);
      // a drifting car: the body points at the wall, the velocity mostly along the road
      const vAlong = kmh / 3.6 * Math.cos(Math.min(deg, 60) * Math.PI / 180), vIn = kmh / 3.6 * 0.45; v.vx = Math.sin(h0) * vAlong - Math.cos(h0) * side * vIn; v.vz = Math.cos(h0) * vAlong + Math.sin(h0) * side * vIn;
      let hitK = -1, k = 0, P0 = null, moved = 0, fell = false;
      for (; k < 240 * 4; k++) {
        const after = hitK >= 0 && k > hitK + 24, rev = after && esc === 'reverse', inp = { steer: after && !rev ? (esc === 'left' ? -1 : 1) : 0, throttle: after && !rev ? 0.7 : after ? 0 : 0.2, brake: rev ? 1 : 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false };
        G.acc = 0; G.simulate(1 / 240, inp, false); if (G.run && (G.run.fall || G.run.sink != null)) { fell = true; break; }
        if (hitK < 0 && v.lastImpact > 0.5) { hitK = k; }
        if (hitK >= 0 && k === hitK + 60) P0 = [v.x, v.z];
        if (P0) moved = Math.max(moved, Math.hypot(v.x - P0[0], v.z - P0[1]));
        if (P0 && k > hitK + 60 + 240 * 2.5) break;
      }
      const stuck = !fell && hitK >= 0 && moved < 1.5, rec = { s: sR, side, deg, kmh, esc, hit: hitK >= 0, fell, moved: +moved.toFixed(2), endKmh: Math.round(v.speed * 3.6), gear: v.gear };
      if (stuck) { r.project(v.x, v.z, v.hintS, S); rec.t = +S.t.toFixed(2); rec.relH = Math.round(((v.h - tr.heading(v.hintS) + 9 * Math.PI) % (2 * Math.PI) - Math.PI) * 57.3); rec.rw = +r.rw[Math.round(v.hintS / tr.ds)].toFixed(2); }
      if (!best || (best.stuck && !stuck)) best = { ...rec, stuck }; if (!stuck) break;
     }
      if (best.stuck) out.push(best); cases.push(best);
    }
  }
  const hit = cases.filter((c) => c.hit && !c.fell).length;
  const byEsc = {}; for (const c of cases) if (!c.stuck) byEsc[c.esc] = (byEsc[c.esc] || 0) + 1;   // the first way out that worked (left lock, right lock, reverse)
  return { summary: { slides: cases.length, hitAWall: hit, fell: cases.filter((c) => c.fell).length, stuck: out.length, firstWayOut: byEsc, examples: out.slice(0, 12) }, stuck: out };
}

// ------------------------------------------------------------------ across a closed lap's line (the Ring's wrap seam): straight
// runs at o.kmh along lanes o.lanes ('t:t:t'), 60 m before the line to 60 m after; max lift over the road, roll, speed lost, hits
async function seam(L, G, o) {
  const r = L.road, tr = L.track, v = G.veh, S = {}, out = [];
  if (!r.loop) return { summary: 'not a closed lap' };
  const sEnd = r.sLine + r.lapLength, lanes = String(o.lanes || '-6:-3:0:3:6').split(':').map(Number);
  for (const t of lanes) for (const kmh of String(o.kmh || '60:140').split(':').map(Number)) {
    const s0 = sEnd - 60, p = r.pose(s0, t, {}); if (G.run) { G.run.fall = null; G.run.sink = null; }
    v.reset(p.x, p.z, p.h, kmh / 3.6); v.hintS = s0; v.y = r.surface(p.x, p.z, s0, S).y; G._air = null; G._sw = null; focus(L, s0);
    let lift = 0, roll = 0, imp = 0, minSp = 99, wraps = 0, x0 = v.x;
    const inp = { steer: 0, throttle: 0.6, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false };
    for (let k = 0; k < 240 * (120 / (kmh / 3.6)); k++) {
      const px = v.x; G.acc = 0; G.simulate(1 / 240, inp, false); if (Math.abs(v.x - px) > 50) wraps++;
      r.surface(v.x, v.z, v.hintS, S); lift = Math.max(lift, (v.y ?? S.y) - S.y); roll = Math.max(roll, Math.abs(v.slopeR || 0)); imp = Math.max(imp, v.lastImpact || 0); minSp = Math.min(minSp, v.speed);
    }
    out.push({ t, kmh, wraps, lift: +lift.toFixed(3), roll: +roll.toFixed(3), imp: +imp.toFixed(2), minKmh: Math.round(minSp * 3.6), endKmh: Math.round(v.speed * 3.6), dx: Math.round(v.x - x0) });
  }
  return { summary: out };
}

// ------------------------------------------------------------------ [audit] scrape marks: the car slid into the barrier, then a look
// at the marks it left. o.at 's:side:deg:kmh+...' (side -1 left, 1 right). For each: the contact path along the wall, the marks
// made, how much of each mark lies ON the drawn barrier (every corner / vertex cast back at the drawn meshes from the road side:
// within 3 cm of a surface = on it; otherwise floating), how far a mark runs past the contact path, and close-ups
// (dev/shots/<tag><n>{close,start,along}.jpg). Works on the old instanced quads (impacts.scuffs) and the new ribbons (impacts.scrapes).
async function scrapeTest(L, G, o) {
  const r = L.road, tr = L.track, v = G.veh, S = {}, out = [], tag = o.tag || ('scrape_' + G.mapId + '_');
  G.renderer.applyQuality && G.renderer.applyQuality(o.tier || 'high'); if (G.renderer.setOverrides) G.renderer.setOverrides({ ...(G.renderer.overrides || {}), motionBlur: 'off' }); if (G.renderer.drs) G.renderer.drs.on = false; if (G.renderer.pipe && G.renderer.pipe.setScale) G.renderer.pipe.setScale(1);
  const { impactsFor } = await import('/src/drift/impacts.js'); const I = impactsFor(L);
  let n = 0;
  for (const q of String(o.at).split('+')) {
    const [sR, sdR, degR = 15, kmhR = 70] = q.split(':').map(Number), side = sdR < 0 ? -1 : 1, s0 = (r.loop ? r.sLine : r.sStart) + sR, i = Math.round(s0 / tr.ds);
    const a = degR * Math.PI / 180, h0 = tr.heading(s0), t = side * Math.max(0, r.rw[i] - 3.0);
    const p = r.pose(s0, t, {}); if (G.run) { G.run.fall = null; G.run.sink = null; G.run.stuckT = 0; } v.reset(p.x, p.z, h0 - side * a, kmhR / 3.6); v.hintS = s0; v.y = r.surface(p.x, p.z, s0, S).y; G._air = null; G._sw = null;
    focus(L, s0);
    const path = [], oW = I.wall.bind(I); I.wall = (px, pz, nx, nz, dv, vv, kind, model) => { path.push([px, pz, nx, nz, dv]); return oW(px, pz, nx, nz, dv, vv, kind, model); };
    const before = I.scrapes ? I.scrapes.marks.length : I.scuffs ? I.scuffs.k : 0, mk0 = I.scrapes ? I.scrapes.marks.slice() : [];
    const inp = { steer: side * (o.steer ?? 0.1), throttle: o.thr ?? 0.45, brake: 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false };
    for (let k = 0; k < 240 * (o.secs || 1.8); k++) { G.acc = 0; G.simulate(1 / 240, inp, false); I.update(1 / 240); }
    for (let k = 0; k < 240; k++) { G.acc = 0; G.simulate(1 / 240, { ...inp, steer: 0, throttle: 0, brake: 1 }, false); I.update(1 / 240); }
    I.wall = oW;
    const rec = { n, s: sR, side, deg: degR, kmh: kmhR, contacts: path.length };
    if (!path.length) { rec.note = 'no contact'; out.push(rec); n++; continue; }
    // the contact path along the wall
    const [ax, az, nx, nz] = path[0], tx = -nz, tz = nx; let u0 = 1e9, u1 = -1e9; for (const c of path) { const u = (c[0] - ax) * tx + (c[1] - az) * tz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
    rec.pathLen = +(u1 - u0).toFixed(2);
    const D = new Drawn(L, G); D.build(); const y0 = r.surface(ax, az, s0, S).y;
    // corners / vertices of the marks this run made
    const pts = [];
    if (I.scrapes) { for (const M of I.scrapes.marks) { if (mk0.includes(M)) continue; const P = M.geo.attributes.position.array, idx = M.geo.index.array, cnt = M.geo.drawRange.count; const used = new Set(); for (let k = 0; k + 2 < cnt; k += 3) if (idx[k] !== idx[k + 1]) { used.add(idx[k]); used.add(idx[k + 1]); used.add(idx[k + 2]); } for (const vi of used) pts.push([P[vi * 3], P[vi * 3 + 1], P[vi * 3 + 2]]); } rec.marks = I.scrapes.marks.length - before; }
    if (I.scrapes) rec.dbg = I.scrapes.marks.filter((M) => !mk0.includes(M)).slice(0, 4).map((M) => { let okR = 0, q = 0; for (const c of M.cols) for (let k = 0; k < c.ok.length; k++) okR += c.ok[k]; const ix = M.geo.index.array; for (let k = 0; k + 2 < M.geo.drawRange.count; k += 3) if (ix[k] !== ix[k + 1]) q++; const A = M.geo.attributes.aA.array, B = M.geo.attributes.aB.array, P = M.geo.attributes.position.array, j = Math.floor(M.n / 2) * 15 + 7; return { n: M.n, okRows: okR, quads: q, vis: M.mesh.visible && !!M.mesh.parent, mid: [P[j * 3], P[j * 3 + 1], P[j * 3 + 2]].map((x) => +x.toFixed(2)), aA: [...A.slice(j * 4, j * 4 + 4)].map((x) => +x.toFixed(3)), aB: [...B.slice(j * 4, j * 4 + 4)].map((x) => +x.toFixed(3)), u: [+M.cols[0].x.toFixed(1), +M.cols[0].z.toFixed(1)] }; });
    else if (I.scuffs) { const im = I.scuffs.im, M4 = new THREE.Matrix4(), c = new THREE.Vector3(); for (let k = before; k < I.scuffs.k; k++) { im.getMatrixAt(k % I.scuffs.N, M4); for (const [cx, cy] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0, 0]]) { c.set(cx, cy, 0).applyMatrix4(M4); pts.push([c.x, c.y, c.z]); } } rec.marks = I.scuffs.k - before; }
    let on = 0, off = 0, past = 0, umin = 1e9, umax = -1e9; const cands = D.near(ax - 30, az - 30, ax + 30, az + 30);
    for (const [x, y, z] of pts) {
      let bn = path[0], bd = 1e9; for (const c of path) { const dd = (c[0] - x) ** 2 + (c[1] - z) ** 2; if (dd < bd) { bd = dd; bn = c; } } const lnx = bn[2], lnz = bn[3];   // the wall's own normal there (a long slide round a bend)
      _o.set(x + lnx * 0.5, y, z + lnz * 0.5); _d.set(-lnx, 0, -lnz); const h = D.cast(_o, _d, 1.0, cands);
      if (h && Math.abs(h.t - 0.5) < 0.03) on++; else off++;
      const u = (x - ax) * tx + (z - az) * tz; umin = Math.min(umin, u); umax = Math.max(umax, u); if (u < u0 - 0.3 || u > u1 + 0.3) past++;
    }
    rec.points = pts.length; rec.onSurface = pts.length ? +(on / pts.length).toFixed(3) : null; rec.floating = off; rec.pastPath = past; rec.markSpan = pts.length ? +(umax - umin).toFixed(2) : 0;
    rec.yBand = pts.length ? [+(Math.min(...pts.map((p) => p[1])) - y0).toFixed(2), +(Math.max(...pts.map((p) => p[1])) - y0).toFixed(2)] : null;
    // close-ups, the car out of the way
    const C = G.camera, pm = path[Math.floor(path.length / 2)], mx = pm[0], mz = pm[1], mnx = pm[2], mnz = pm[3], my = r.surface(mx, mz, s0, S).y, dir = u1 > -u0 ? 1 : -1; G.model && G.model.root && (G.model.root.visible = false);
    const views = [['close', [mx + mnx * 1.5, my + 0.85, mz + mnz * 1.5], [mx, my + 0.6, mz], 55], ['start', [ax + nx * 0.9, y0 + 0.7, az + nz * 0.9], [ax, y0 + 0.6, az], 50], ['along', [ax - tx * dir * 2.2 + nx * 0.8, y0 + 1.0, az - tz * dir * 2.2 + nz * 0.8], [ax + tx * dir * 2.5, y0 + 0.55, az + tz * dir * 2.5], 50]];
    for (const [nm, P, T, fov] of views) {
      C.position.set(...P); C.up.set(0, 1, 0); C.lookAt(...T); C.fov = fov; C.near = 0.05; C.updateProjectionMatrix(); C.updateMatrixWorld(true);
      v.vx = v.vz = v.r = 0; v.speed = 0; if (G.renderer.pipe) G.renderer.pipe.carSpeed = 0; for (let k = 0; k < 24; k++) { L.update(0.016, G.time, C, C.position.clone()); G.renderer.render(0.016, G.time); }
      rec[nm] = await shot(`${tag}${n}${nm}`, 1280);
    }
    G.model && G.model.root && (G.model.root.visible = true); C.near = 0.12;
    out.push(rec); n++;
  }
  return { summary: out };
}

// ------------------------------------------------------------------ [audit] ride: the car driven down the course in three lanes
// (left, middle, right: o.lanes as fractions of the half width) at o.kmh (slower where the bend needs it), steering itself back
// to its lane, with the full game step. Reports where it LEFT THE GROUND (air over 0.12 m: a launch off a bump or a crest; the
// big jumps a map builds are listed apart when o.jumps), where it was JOLTED (a hard hit with no barrier, post or prop within
// reach: a seam or a step it snagged on), where it SLOWED HARD without braking (a drag: wrong grip, a seam), and where the
// surface under its wheels was not road while it was in its lane (a wrong friction surface).
function ride(L, G, o) {
  const r = L.road, tr = L.track, v = G.veh, S = {}, Q = {}, [sa, sb] = courseRange(r), lanes = String(o.lanes || '-0.55:0:0.55').split(':').map(Number);
  const kmh = o.kmh || 110, out = { air: [], jolt: [], drag: [], surf: [], stuck: [] }, t0 = performance.now(); let resp = 0;
  const oR = G.respawnToTrack.bind(G); G.respawnToTrack = (s) => { resp++; return oR(s); };
  G.renderer.applyQuality && G.renderer.applyQuality('low');
  const curv = (s) => { const a = tr.heading(r.loop ? r.wrapS(s - 6) : Math.max(0, s - 6)), b = tr.heading(r.loop ? r.wrapS(s + 6) : s + 6); let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return Math.abs(d) / 12; };
  const near = (x, z) => {   // a barrier line, a hard solid or a prop within 1.6 m of the car's middle (a hit there is a real hit)
    r.project(x, z, v.hintS, Q); const i = Q.i, rail = r.rails && r.rails[0] ? r.rw[i] + r.railOff : 1e9; if (Math.abs(Q.t) > rail - 2.4) return true;
    for (const s of L.solids || []) if (Math.abs(s.x - x) < 4 && Math.abs(s.z - z) < 4) return true;
    if (L.props) for (const b of L.props.bodies) if (Math.abs(b.x - x) < 4 && Math.abs(b.z - z) < 4) return true;
    return false;
  };
  const add = (list, rec, gap = 12) => { const p = list[list.length - 1]; if (p && p.lane === rec.lane && rec.s - p.s1 < gap) { p.s1 = rec.s; p.n++; if (rec.v > p.v) { p.v = rec.v; p.at = rec.s; } } else list.push({ ...rec, s1: rec.s, n: 1, at: rec.s }); };
  try {
    for (const ln of lanes) {
      const s0 = sa + 5, i0 = Math.round((r.loop ? r.wrapS(s0) : s0) / tr.ds), p = r.pose(r.loop ? r.wrapS(s0) : s0, ln * r.rw[i0], {});
      if (G.run) { G.run.fall = null; G.run.sink = null; G.run.stuckT = 0; G.run.offT = 0; } v.reset(p.x, p.z, p.h, 15); v.hintS = r.loop ? r.wrapS(s0) : s0; v.y = r.surface(p.x, p.z, v.hintS, S).y; G._air = null; G._sw = null; G.cam.init = false;
      let u = 0, uPrev = 0, sp0 = v.speed, lastFocus = -1e9, slowT = 0;
      const U = () => { const ds = v.hintS - uPrev; uPrev = v.hintS; return r.loop ? Math.atan2(Math.sin(ds / r.lapLength * 2 * Math.PI), Math.cos(ds / r.lapLength * 2 * Math.PI)) * r.lapLength / (2 * Math.PI) : ds; };
      uPrev = v.hintS;
      for (let k = 0; k < 240 * 600 && u < (sb - sa) - 12; k++) {
        const s = v.hintS; if (Math.abs(s - lastFocus) > 60) { focus(L, s); lastFocus = s; }
        const i = Math.max(0, Math.min(r.n - 1, Math.round(s / tr.ds))), look = 6 + v.speed * 0.45, sl = r.loop ? r.wrapS(s + look) : s + look;
        const j = Math.max(0, Math.min(r.n - 1, Math.round(sl / tr.ds))), tp = r.pose(sl, ln * r.rw[j], {});
        const dx = tp.x - v.x, dz = tp.z - v.z, hf = Math.atan2(dx, dz); let err = hf - v.h; err = Math.atan2(Math.sin(err), Math.cos(err));
        const c = Math.max(curv(s + v.speed * 0.8), curv(s + v.speed * 1.6)), vmax = Math.min(kmh / 3.6, Math.sqrt(0.75 * 9.81 / Math.max(1e-4, c)));
        const inp = { steer: Math.max(-1, Math.min(1, err * 2.4 - (v.r || 0) * 0.25)), throttle: v.speed < vmax - 1 ? 0.9 : v.speed < vmax ? 0.3 : 0, brake: v.speed > vmax + 2 ? 0.6 : 0, handbrake: 0, clutch: false, shiftUp: false, shiftDown: false };
        const r0 = resp; G.acc = 0; G.simulate(1 / 240, inp, false); u += U();
        if (resp > r0) { add(out.stuck, { lane: ln, s: rel(r, s), v: 1, why: 'respawn' }); }
        const A = G._air, sNow = rel(r, v.hintS);
        if (A && A.on) { const hgt = A.y - (v.groundY ?? A.y); if (hgt > 0.12) add(out.air, { lane: ln, s: sNow, v: +hgt.toFixed(2), kmh: Math.round(v.speed * 3.6) }, 20); }
        if (v.lastImpact > 0.6 && !near(v.x, v.z)) add(out.jolt, { lane: ln, s: sNow, v: +v.lastImpact.toFixed(2), kmh: Math.round(v.speed * 3.6) });
        const dec = (sp0 - v.speed) * 240; sp0 = v.speed;
        if (dec > 11 && !inp.brake && !(A && A.on) && !near(v.x, v.z)) add(out.drag, { lane: ln, s: sNow, v: +dec.toFixed(1), kmh: Math.round(v.speed * 3.6) });
        if (k % 24 === 0) { let bad = 0, kinds = ''; for (let w = 0; w < 4; w++) if (!/road|kerb|concrete|metal/.test(v.surf[w] || 'road')) { bad++; kinds = v.surf[w]; } r.project(v.x, v.z, v.hintS, Q); if (bad && Math.abs(Q.t) < r.rw[Q.i] - 1.4) add(out.surf, { lane: ln, s: sNow, v: bad, kind: kinds }); }
        if (v.speed < 1.5 && inp.throttle > 0.5) { if ((slowT += 1 / 240) > 3) { add(out.stuck, { lane: ln, s: sNow, v: 1, why: 'stopped' }); break; } } else slowT = 0;
      }
    }
  } finally { G.respawnToTrack = oR; }
  const top = (a) => a.slice().sort((x, y) => y.v - x.v).slice(0, 14).map((q) => `${q.lane}@${q.s0 ?? q.s}-${q.s1} ${q.v}${q.kmh ? ' ' + q.kmh + 'kmh' : ''}${q.kind ? ' ' + q.kind : ''}${q.why ? ' ' + q.why : ''}`);
  return { summary: { map: G.mapId, secs: +((performance.now() - t0) / 1000).toFixed(0), respawns: resp, air: out.air.length, jolt: out.jolt.length, drag: out.drag.length, surf: out.surf.length, stuck: out.stuck.length, airTop: top(out.air), joltTop: top(out.jolt), dragTop: top(out.drag), surfTop: top(out.surf), stuckTop: top(out.stuck) }, ...out };
}

// ------------------------------------------------------------------ [audit] ground: the surface the physics drives on against the
// one that is drawn, across the drivable corridor (inside the barrier lines; past an open edge, 6 m on) every o.step m along
// and o.dt m across. A ray down from 1.5 m over the physics' ground finds the first drawn ground-like face (the road's own
// surface meshes and the terrain included). sink: drawn above the physics' ground by more than o.tol (the wheels sink into
// what you see), float: drawn below it (the car hovers), none: nothing drawn under it within 3 m.
function ground(L, G, o) {
  const r = L.road, tr = L.track, step = o.step || 3, dtA = o.dt || 0.75, tol = o.tol ?? 0.07, S = {}, [sa, sb] = courseRange(r), D = new Drawn(L, G), out = [];
  D.keepGround = true; const t0 = performance.now(); let n = 0, lastFocus = -1e9; const CO = new Coll(L);
  const hitSolid = (x, z) => { for (const q of CO.solidsNear(x - 1, z - 1, x + 1, z + 1)) { if (q.r !== undefined ? Math.hypot(q.x - x, q.z - z) < q.r + 0.4 : rayBox(x, z, 1, 0, { ...q, hx: q.hx + 0.4, hz: q.hz + 0.4 }) === 0) return true; } if (L.props) for (const b of L.props.bodies) if (Math.hypot(b.x - x, b.z - z) < 1 + (b.r || Math.max(b.hx || 0, b.hz || 0))) return true; return false; };
  const extra = () => {   // the road's surface pieces and the terrain are ground too
    const add = (m) => { const geo = m.geometry; if (!geo || !geo.attributes.position) return; if (!geo.boundingBox) geo.computeBoundingBox(); const box = geo.boundingBox.clone().applyMatrix4(m.matrixWorld); D.big.push({ o: m, k: 0, M: m.matrixWorld.clone(), box, name: (m.name || 'road') + ':surface', geo }); };
    for (const m of D.surfaceMeshes) add(m); if (L.terrain && L.terrain.mesh && L.terrain.mesh.isMesh) add(L.terrain.mesh);
  };
  for (let s = sa + 1.1; s < sb; s += step) {
    if (Math.abs(s - lastFocus) > 48) { focus(L, s); D.build(); extra(); lastFocus = s; }
    const sw = r.loop ? r.wrapS(s) : s, i = Math.max(0, Math.min(r.n - 1, Math.round(sw / tr.ds)));
    for (const sd of [0, 1]) {
      const side = sd ? 1 : -1, open = !r.rails || !r.rails[0] || (r.railOpen && r.railOpen[sd][i]), lim = open ? r.rw[i] + 6 : r.rw[i] + r.railOff - 0.4;
      for (let a = sd ? dtA : 0; a < lim; a += dtA) {
        const P = r.pose(sw, side * a, {}), y = r.surface(P.x, P.z, sw, S).y, kind = S.kind; n++;
        if (S.hole) continue;
        _o.set(P.x, y + 1.5, P.z); _d.set(0, -1, 0); const cands = D.near(P.x - 1, P.z - 1, P.x + 1, P.z + 1);
        let hit = null, oy = y + 1.5; for (let k = 0; k < 4; k++) { _o.y = oy; const h = D.cast(_o, _d, 4.5, cands); if (!h) break; if (h.ny > 0.55) { hit = h; break; } oy -= h.t + 0.02; }
        let yD = hit ? oy - hit.t : null;
        if (L.terrain && L.terrain.height) { const yT = L.terrain.height(P.x, P.z); if (Number.isFinite(yT) && yT < y + 1.5 && (yD === null || yT > yD)) { yD = yT; hit = { e: { name: 'terrain' } }; } }   // the terrain is drawn from the same height field
        const d = yD === null ? null : yD - y;
        const what = d === null ? 'none' : d > tol ? 'sink' : d < -tol ? 'float' : null; if (!what) continue;
        if (what === 'sink' && hitSolid(P.x, P.z)) continue;   // the top of a barrier, a box, a rock: a solid stops the car there, it never drives onto it
        out.push({ s: rel(r, s), side, t: +(side * a).toFixed(1), d: d === null ? -9 : +d.toFixed(2), what: what + ':' + (hit ? hit.e.name : '-') + ':' + kind, kind });
      }
    }
  }
  const runs = runsOf(out.map((q) => ({ ...q, side: q.side })), 'what', step * 1.6);
  return { summary: { map: G.mapId, samples: n, secs: +((performance.now() - t0) / 1000).toFixed(1), bad: out.length, runs: runs.length, top: runs.sort((a, b) => b.n - a.n).slice(0, 16).map((q) => `${q.side < 0 ? 'L' : 'R'} ${q.s0}-${q.s1} n${q.n} ${q.what} d${q.worst}`) }, runs: runs.slice(0, 300) };
}

// Builds a drift map on top of the shared Level (sky, sun, baked terrain): real textures, the road, water,
// roadside plants, cones and night lighting.
import * as THREE from 'three';
import { Road } from './road.js';
import { createWater, WATER_DROP } from '../run/water.js';
import { Scatter } from '../run/scatter.js';
import { tick } from '../run/tick.js';
import { RNG } from '../core/noise.js';
import { dressRoadside } from './dress.js';
import { loadBackdrop } from './backdrop.js';
import { impactsFor } from './impacts.js';   // [coll] breakaway posts, guardrail dents, water barriers
import { addPropColliders } from './hitbox.js';   // [hitbox]
import { propsFor, buildTires } from './propphys.js';   // [props] barriers, tire stacks and cones as rigid bodies
import { setupCurveMirrors } from './curvemirror.js';   // [coll]
import { cullInstanced, batchRails } from './instcull.js';   // [perf]
import { LAYERS, REAL_PAL, REAL_BIOME, prepareGround } from './ground.js';   // [tg] prepareGround
import { applyBakedGI } from '../run/lightmap.js';   // [gi]

let assets = null;
async function getAssets() { if (assets === null) { try { assets = await import('./assets.js'); } catch (e) { assets = false; } } return assets || null; }
async function tex(name, opts) { const A = await getAssets(); if (!A || !name) return null; try { return await A.loadTexSet(name, opts); } catch (e) { return null; } }

// loads photo textures and patches them into the map definition (falls back to the procedural look)
export async function prepareMap(def) {
  if (def._prepared) return def; def._prepared = true;
  // per-map look (sun, haze, exposure, grade) tuned separately in looks.js
  const lk = def.like || def.id;                                    // a new map can borrow another map's look, ground and backdrop until it has its own
  try { const { LOOKS } = await import('./looks.js'); const lo = LOOKS && (LOOKS[def.id] || LOOKS[lk]); if (lo) def.env = { ...def.env, ...lo }; } catch (e) { /* optional */ }
  const L = LAYERS[def.id] || LAYERS[lk];
  if (L && !def.biome.city) {
    const [rock, ground, cover] = await Promise.all([tex(L.rock), tex(L.ground), tex(L.cover)]);
    if (rock && ground) {
      const ad = (t) => ({ map: t.map, normal: t.normalMap });
      def.biome = { ...def.biome, layerTex: { rock: ad(rock), ground: ad(ground), cover: ad(cover || ground) }, pal: { ...def.biome.pal, ...(REAL_PAL[def.id] || REAL_PAL[lk] || {}) }, ...REAL_BIOME, rockLo: Math.min(def.biome.rockLo ?? 0.3, 0.26), rockHi: Math.min(def.biome.rockHi ?? 0.48, 0.4) };
    }
  }
  const VD = def.biome.volcano;   // [isl] a real volcano's elevation model for the shape of biome.volcano (src/run/terrain.js)
  if (VD && VD.dem && !VD.demData) { try { const root = (import.meta.env && import.meta.env.DEV) ? '/' : './', r = await fetch(root + 'drift/tex/' + VD.dem); if (r.ok) { const buf = await r.arrayBuffer(), dv = new DataView(buf); def.biome = { ...def.biome, volcano: { ...VD, demData: { n: dv.getUint16(0, true), radius: dv.getFloat32(4, true), top: dv.getFloat32(8, true), h: new Uint16Array(buf, 12) } } }; } } catch (e) { console.warn('[isl] volcano elevation model unavailable, using the procedural cone', e); } }
  try { const GA = await getAssets(); if (GA) await prepareGround(def, GA.loadTexSet); } catch (e) { console.warn('[tg] layered ground unavailable, using the three-layer fallback', e); }   // [tg] six-layer photo ground
  // the stylised kit plants never belong on a photographed road: all planting comes from dress.js (scanned trees, grass cards)
  if (await getAssets()) def.biome = { ...def.biome, flora: null };
  const T = {};
  for (const [k, name] of Object.entries(def.road.tex || {})) T[k] = typeof name === 'string' ? await tex(name) : name;
  def.road = { ...def.road, tex: T };
  def.buildContent = buildDriftContent;
  return def;
}

function coneMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.62, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0xff5a14, roughness: 0.55 })); body.position.y = 0.35;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.118, 0.12, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.4 })); band.position.y = 0.42;
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.4), new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.8 })); base.position.y = 0.02;
  g.add(body, band, base); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

export async function buildDriftContent(level, progress) {
  const { track, terrain, def, env } = level;
  const A = await getAssets();
  progress(0.55, 'Laying tarmac'); await tick();
  if (def.preRoad) def.preRoad(level);   // [ring5] a map's own pass over the baked ground before the road and its walls are laid on it
  const road = level.road = new Road(level, def.road);
  // water (river beside the road)
  const water = createWater(track, terrain, env, def.biome);
  if (water) { level.root.add(water); level.updaters.push((dt, t) => water.userData.update(t)); }
  const seaY = def.biome && def.biome.sea ? def.biome.sea.level : -1e9;      // [td] maps with a flat sea sheet (biome.sea)
  level.waterY = (x, z, s) => Math.max(track.val('river', s) > 0.5 ? track.y(s) - WATER_DROP : -1e9, seaY);
  // plants
  progress(0.7, 'Dressing the roadside'); await tick();
  const scatter = level.scatter = new Scatter(level, level.q);
  if (def.biome.flora) scatter.buildFlora(def.biome.flora);
  level.miniXY = null;   // [mm] the Level object is reused: a map's own minimap projection (THE RING) must not carry over to the next map
  level.cones = []; level.solids = []; level.softPosts = []; level.instSets = []; level.viewSets = []; level.bendRanges = []; level.impacts = null; level.props = null; level.farPlane = 0; level.lampHeads = []; level.lamps = [];   // [hd] softPosts
  for (const g of road.gantryLegs || []) level.solids.push(g);   // [hlpolish3] the start / finish gantry legs (road.js) collide
  // far scenery wrapped around the horizon
  const backdrop = await loadBackdrop(def.backdrop || def.like || def.id, env);   // [td] def.backdrop: a map can name its own horizon
  if (backdrop) { level.root.add(backdrop); level.updaters.push((dt, t, cam) => { if (cam) backdrop.position.copy(cam.position); }); }
  if (A) { try { await dressRoadside(level, A, progress); } catch (e) { console.warn('[drift] roadside dressing failed', e); } }
  if (A) { try { await addPropColliders(level, A); } catch (e) { console.warn('[hitbox] prop colliders failed', e); } }   // [hitbox] barriers, bollards, posts, cones by the road collide where they are drawn
  if ((level.instSets || []).some((q) => /^sak_mirror/.test(q.name))) { try { setupCurveMirrors(level); } catch (e) { console.warn('[drift] curve mirrors failed', e); } }   // [coll] live convex reflections
  scatter.finalize();
  if (A && level.softPosts.length) { try { await buildPosts(level, A); } catch (e) { console.warn('[drift] marker posts failed', e); } }
  level.trees = null;                                   // cars collide with barriers and level.solids, not with the scatter grid

  // ---- cones (knock-about)
  const rng = new RNG(def.id.length * 97 + 5);
  // [lead] which cones a map uses (a mix, picked per cone), and only these maps get cones at all
  const CONE_SET = { lot: ['cone', 'cone_small', 'cone_tall', 'cone_plain'], harbor: ['cone_plain', 'cone_small', 'cone_tall'], airfield: ['cone', 'cone_tall', 'cone_plain'], pg: ['cone', 'cone_tall', 'cone'] };   // [pg]   // [coll] no apex cones on the public roads (valley, red rock): only the lot, the yard and the airfield
  const coneKinds = CONE_SET[def.id] || [];
  const coneSrcs = A && coneKinds.length ? (await Promise.all(coneKinds.map((n) => A.loadProp(n).catch(() => null)))).filter(Boolean) : [];
  let coneK = 0;
  const addCone = (s, t) => {
    const src = coneSrcs.length ? coneSrcs[(coneK++ * 7 + Math.floor(rng.next() * 3)) % coneSrcs.length] : null;
    const p = road.pose(s, t), m = src ? src.scene.clone() : coneMesh(); m.rotation.y = rng.next() * 6.283;
    const y = road.surface(p.x, p.z, s).y;
    m.position.set(p.x, y, p.z); level.root.add(m);
    // [props] a 3.2 kg rigid body: a 0.4 m square base under a 0.7 m cone (a cylinder of the base's size to the solver)
    level.cones.push(propsFor(level).add({ kind: 'cone', shape: 'circle', r: 0.2, cr: 0.17, hh: 0.36, chh: 0.36, cyl: true, x: p.x, y, z: p.z, yaw: m.rotation.y, canFly: true, cone: m, sync: syncCone }));
  };
  const s0 = track.s0;
  const lotCones = def.id === 'lot' ? await import('./dress_lot.js').then((m) => m.LOT_CONES, () => null) : null;   // [lot] practice layout: [s, t] list
  const afCones = def.id === 'airfield' ? await import('./dress_airfield.js').then((m) => m.AIRFIELD_CONES, () => null) : null;   // [td] airfield practice layouts: [s, t] list
  if (afCones) for (const [s, t] of afCones) addCone(s, t);                                                         // [td]
  if (def.id === 'pg') { const m = await import('./maps_pg.js'); for (const [s, t] of m.PG_CONES) addCone(s, t); }   // [pg] proving ground exercises
  if (lotCones && lotCones.length) { for (const [s, t] of lotCones) addCone(s, t); }                                   // [lot]
  else if (def.id === 'lot') {
    // donut cones at the painted ring centres, a slalom line, and a gate course
    for (let s = 45; s < track.s1 - 20; s += 90) if (s > s0 + 10) addCone(s, 0);
    for (let k = 0; k < 9; k++) addCone(s0 + 60 + k * 22, -52);
    for (let k = 0; k < 7; k++) { addCone(s0 + 80 + k * 44, 44 + (k % 2 ? 9 : -9)); addCone(s0 + 80 + k * 44, 44 + (k % 2 ? 9 : -9) + 7); }
  } else if (coneKinds.length) {
    // apex cones on the inside of each corner (only maps listed in CONE_SET)
    for (const c of road.corners) { const side = c.dir === 'L' ? -1 : 1, i = c.apex; addCone(i * track.ds, side * (road.rw[i] - 0.35)); }
  }
  if (level.props) { buildTires(level); level.props.finalize(); }   // [props] tire stacks from the dressing; settle the bodies
  try { if (level.road && level.road.buildDeckMargins) level.road.buildDeckMargins(); } catch (e) { console.warn('[float] deck margins skipped', e); }   // [float] the deck out to the barrier where nothing was drawn there
  try { cullInstanced(level); } catch (e) { console.warn('[perf] instanced culling skipped', e); }   // [perf] instanced sets outside a camera are skipped (instcull.js)
  try { await applyBakedGI(level); } catch (e) { console.warn('[gi] baked lighting skipped', e); }   // [gi] baked sky occlusion + bounce on the ground and the road (run/lightmap.js)
  try { level.railBatches = batchRails(level); } catch (e) { console.warn('[railbatch] skipped', e); }   // after the baked light: it is matched piece by piece and merges with them
  progress(0.9, 'Warming tires');
}
const _cp = new THREE.Vector3();
function syncCone(b) { _cp.set(0, -b.chh, 0).applyQuaternion(b.q); b.cone.position.set(b.x + _cp.x, b.cy + _cp.y, b.z + _cp.z); b.cone.quaternion.copy(b.q); }

// knock-about cone physics (visual): call each frame
export function updateCones(level, dt, veh, onHit) {
  // [hd] flexible marker posts (level.softPosts): driven over, never snagged on. Each costs a little speed, more the faster
  // and the squarer the hit, and nudges the yaw a touch when clipped with a corner. level.onSoftHit(strength 0..1) is the sound hook.
  if (level.softPosts && level.softPosts.length) updatePosts(level, dt, veh);
  if (level.impacts) level.impacts.update(dt);                       // [coll] bending posts, shoved barriers
  // [props] cones, tire stacks and the circuits' barriers: rigid bodies (propphys.js), stepped here once a frame
  if (level.props) { level._coneHit = onHit; level.onConeHit = (b) => level._coneHit && level._coneHit(b); try { level.props.update(dt); } catch (e) { if (!level._propErr) { level._propErr = 1; console.warn('[props] step failed', e); } } }
}
export function resetCones(level) { resetPosts(level); if (level.impacts) level.impacts.reset(); if (level.props) level.props.reset(); }

// posts ({x,z,r}) and boxes ({x,z,hx,hz,yaw}) against the car's outline: c8 = vehicle.corners(). [hitbox] Optional y0 / y1: the
// solid's height range in world metres (a pier under a deck, a beam over the road); without them a solid stands at every height
// [coll] Breakaway solids (flagged `breakaway` or `pole`, or any post thinner than 17 cm: sign posts, mirror poles, boards)
// are never walls: the first touch hands them to impacts.js (a little speed lost, the post folds over and stays bent).
// The circuits' water-filled barriers, tire stacks and cones are rigid bodies of their own (propphys.js).
function solidGrid(list) {   // [hitbox] a fixed 8 m grid of level.solids (rebuilt when the list's length changes)
  const C = 8, g = new Map(), out = [], seen = new Set();
  for (const o of list) { const R = o.r !== undefined ? o.r : Math.hypot(o.hx, o.hz); for (let i = Math.floor((o.x - R) / C); i <= Math.floor((o.x + R) / C); i++) for (let j = Math.floor((o.z - R) / C); j <= Math.floor((o.z + R) / C); j++) { const k = i * 65536 + j; (g.get(k) || g.set(k, []).get(k)).push(o); } }
  return { n: list.length, near(x, z, r) { out.length = 0; seen.clear(); for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) { const a = g.get(i * 65536 + j); if (a) for (const o of a) if (!seen.has(o)) { seen.add(o); out.push(o); } } return out; } };
}
const _ch = {}, _ci = new Float32Array(8), clampU = (x) => (x < -1 ? -1 : x > 1 ? 1 : x);
const softSolid = (o) => !o.rigid && (o.breakaway || o.pole || (o.r !== undefined && o.r <= 0.17));   // [gapB] o.rigid: a steel pole set in concrete, a wall to the car
export function collideSolids(level, v, c8) {
  const IM = impactsFor(level); if (level.props) { try { level.props.collideCar(v); } catch (e) { if (!level._propErr) { level._propErr = 1; console.warn('[props] car contact failed', e); } } }   // [props] barriers, tire stacks, cones: momentum exchange by mass
  const list = level.solids; if (!list || !list.length) return;
  // [hitbox] the car is its rounded plan outline (vehicle.ol: measured extents and corner radii, vehicle.circleHit)
  const O = v.ol, sh = Math.sin(v.h), ch = Math.cos(v.h), hl = O.hl, hw = O.hw;
  const cx = v.x + sh * O.c, cz = v.z + ch * O.c, reach = hl + 0.5, H = _ch;
  const touch = (ox, oz, r) => (v.circleHit(ox, oz, r, H) ? clampU(((ox - v.x) * -ch + (oz - v.z) * sh) / hw) : null);   // overlap: -1..1 across the car, or null
  const circle = (ox, oz, r) => { if (v.circleHit(ox, oz, r, H)) v.contact(H.px, H.pz, H.nx, H.nz, Math.min(H.pen, 0.6)); };
  v.cornersIn(_ci); const rcK = O.rc;
  const vy = v.y ?? 0;
  // [hitbox] only the solids in the 8 m cells around the car (a forest's trunks and boulders by the road are hundreds)
  const G = level._solG && level._solG.n === list.length ? level._solG : (level._solG = solidGrid(list)), near = G.near(cx, cz, reach + 1);
  for (const o of near) {
    if (o.down) continue;                                           // [coll] already knocked over
    if (o.y1 !== undefined && (vy > o.y1 || vy + 1.4 < o.y0)) continue;   // [hitbox] a solid with a height range (o.y0..o.y1): a car on a deck over it, or under it, passes
    const R = o.r !== undefined ? o.r : Math.hypot(o.hx, o.hz), dx = o.x - cx, dz = o.z - cz;
    if (dx > reach + R || dx < -reach - R || dz > reach + R || dz < -reach - R) continue;
    if (softSolid(o)) {                                             // [coll]
      let lr = null;
      if (o.r !== undefined) lr = touch(o.x, o.z, o.r);
      else { const co = Math.cos(o.yaw), so = Math.sin(o.yaw); for (let k = -2; k <= 2 && lr === null; k++) lr = touch(o.x + co * o.hx * k / 2, o.z - so * o.hx * k / 2, o.hz + 0.05); }
      if (lr !== null) IM.hitPost(o, v, lr);
      continue;
    }
    if (o.r !== undefined) { circle(o.x, o.z, o.r); continue; }
    const co = Math.cos(o.yaw), so = Math.sin(o.yaw);
    for (let k = 0; k < 4; k++) {                                    // car corners inside the box ([hitbox] each corner's arc: its centre against the box grown by the radius)
      const rc = rcK[k], px = _ci[k * 2] - o.x, pz = _ci[k * 2 + 1] - o.z, lx = px * co - pz * so, lz = px * so + pz * co;
      const ex = o.hx + rc - Math.abs(lx), ez = o.hz + rc - Math.abs(lz); if (ex <= 0 || ez <= 0) continue;
      let useX = ex < ez; const jX = lx > 0 ? o.jx1 : o.jx0, jZ = lz > 0 ? o.jz1 : o.jz0; if (useX && jX && !jZ) useX = false; else if (!useX && jZ && !jX) useX = true;   // [hitbox] never out through a joined end (hitbox.js joinRows)
      let nlx = 0, nlz = 0, pen; if (useX) { nlx = lx > 0 ? 1 : -1; pen = ex; } else { nlz = lz > 0 ? 1 : -1; pen = ez; }
      const nx = nlx * co + nlz * so, nz = -nlx * so + nlz * co;
      v.contact(_ci[k * 2] - nx * rc, _ci[k * 2 + 1] - nz * rc, nx, nz, Math.min(pen, 0.6));
    }
    for (let k = 0; k < 4; k++) {                                    // box corners against the car body
      const lx = k & 1 ? o.hx : -o.hx, lz = k & 2 ? o.hz : -o.hz;
      if ((k & 1 ? o.jx1 : o.jx0) || (k & 2 ? o.jz1 : o.jz0)) continue;   // [hitbox] a corner on a joint is no corner (the next section carries on)
      circle(o.x + lx * co + lz * so, o.z - lx * so + lz * co, 0.05);
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// [lead] flexible marker posts (delineators): their own instanced meshes so each one can move. Driven over, a post
// folds flat under the car in the direction of travel and springs back up with a wobble once the car has passed;
// hit fast enough it pops off its base and tumbles away. Costs the car a fraction of a percent of speed, never snags.
const _pm = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _pq2 = new THREE.Quaternion(), _pp = new THREE.Vector3(), _pa = new THREE.Vector3(), _ps = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0);
async function buildPosts(level, A) {
  const byName = new Map();
  for (const q of level.softPosts) { if (!byName.has(q.name)) byName.set(q.name, []); byName.get(q.name).push(q); }
  level.postMeshes = []; level.postsLive = new Set();
  for (const [name, list] of byName) {
    const parts = await A.loadPropMeshes(name); if (!parts.length) continue;
    const meshes = parts.map((p) => { const m = new THREE.InstancedMesh(p.geometry, p.material, list.length); m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; level.root.add(m); level.postMeshes.push(m); return m; });
    list.forEach((q, i) => { q.i = i; q.meshes = meshes; q.th = 0; q.w = 0; q.ax = 1; q.az = 0; q.fly = null; q.down = false; postMatrix(q); });
    for (const m of meshes) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
  }
}
function postMatrix(q) {
  if (q.fly) { const f = q.fly; _pp.set(f.x, f.y, f.z); _pa.set(f.ax, 0, f.az).normalize(); _pq.setFromAxisAngle(_pa, f.ang); }
  else { _pp.set(q.x, q.y, q.z); _pa.set(q.ax, 0, q.az); _pq.setFromAxisAngle(_pa, q.th); }
  if (q.lean) { _pa.set(Math.cos(q.leanYaw || 0), 0, -Math.sin(q.leanYaw || 0)); _pq.multiply(_pq2.setFromAxisAngle(_pa, q.lean)); }   // [hlpolish] q.lean (rad): a post standing a little askew
  _pq2.setFromAxisAngle(_up, q.yaw); _pq.multiply(_pq2); _pm.compose(_pp, _pq, _ps);
  for (const m of q.meshes) { m.setMatrixAt(q.i, _pm); m.instanceMatrix.needsUpdate = true; }
}
function resetPosts(level) {
  for (const q of level.softPosts || []) { if (!q.meshes) continue; const moved = q.th || q.fly; q.th = q.w = 0; q.fly = null; q.down = false; q.t = 0; if (moved) postMatrix(q); }
  level.postsLive && level.postsLive.clear();
  for (const m of level.postMeshes || []) m.computeBoundingSphere();
}
function updatePosts(level, dt, veh) {
  const live = level.postsLive || (level.postsLive = new Set());
  const sh = Math.sin(veh.h), ch = Math.cos(veh.h), hl = veh.ol.hl + 0.1, hw = veh.ol.hw + 0.05, c0 = veh.ol.c, sp = veh.speed;   // [hitbox] the measured outline
  for (const q of level.softPosts) {
    if (q.fly) continue;
    const dx = q.x - veh.x, dz = q.z - veh.z; if (dx > 5 || dx < -5 || dz > 5 || dz < -5) { q.t = 0; continue; }
    const lf = dx * sh + dz * ch - c0, lr = dx * -ch + dz * sh, inside = Math.abs(lf) < hl && Math.abs(lr) < hw && sp > 0.4;
    if (inside && !q.t) {
      q.t = 1; const k = Math.min(1, sp / 40);
      // a plastic post weighs ~1 kg against a ~1300 kg car: a few tenths of a percent of speed, a hair of yaw on a corner clip
      const loss = 0.002 + 0.008 * k; veh.vx *= 1 - loss; veh.vz *= 1 - loss; veh.r += (lr / hw) * -0.012 * k * Math.sign(lf || 1);
      const vl = Math.hypot(veh.vx, veh.vz) || 1, tx = veh.vx / vl, tz = veh.vz / vl;
      q.ax = tz; q.az = -tx;                                                   // bend axis across the car's travel: the top folds the way the car is going
      if (sp > 24 && Math.random() < (sp - 24) / 14) {                          // ~85+ km/h: pops off its base and flies
        q.fly = { x: q.x, y: q.y, z: q.z, vx: veh.vx * (0.75 + Math.random() * 0.3) + (Math.random() - 0.5) * 3, vy: 2.5 + Math.random() * 2.5 + sp * 0.05, vz: veh.vz * (0.75 + Math.random() * 0.3) + (Math.random() - 0.5) * 3, ax: tz + (Math.random() - 0.5), az: -tx + (Math.random() - 0.5), ang: 0, aw: 9 + Math.random() * 9, rest: false };
        level.onSoftHit && level.onSoftHit(1, true);
      } else level.onSoftHit && level.onSoftHit(0.3 + 0.7 * k, false);
      live.add(q);
    } else if (!inside && q.t) q.t = 0;
    q.down = inside;
  }
  for (const q of live) {
    if (q.fly) {
      const f = q.fly;
      if (!f.rest) {
        f.vy -= 9.81 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.ang += f.aw * dt;
        const g = level.road ? level.road.surface(f.x, f.z, veh.hintS).y : q.y;
        if (f.y < g + 0.05) {                                                    // bounce, skid, then lie on its side
          f.y = g + 0.05; f.vy = Math.abs(f.vy) * 0.25; f.vx *= 0.55; f.vz *= 0.55; f.aw *= 0.5;
          if (Math.hypot(f.vx, f.vz) < 0.6 && f.vy < 0.6) { f.rest = true; f.ang = Math.PI / 2; f.y = g + 0.05; }
        }
      } else live.delete(q);
      postMatrix(q); continue;
    }
    if (q.down) { q.th += (1.45 - q.th) * Math.min(1, dt * 28); q.w = 0; }      // pressed flat under the car
    else { q.w += (-95 * q.th - 6.5 * q.w) * dt; q.th += q.w * dt; }           // springs back past upright and settles
    if (!q.down && Math.abs(q.th) < 0.003 && Math.abs(q.w) < 0.03) { q.th = 0; q.w = 0; live.delete(q); }
    postMatrix(q);
  }
}

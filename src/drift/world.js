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
import { setupCurveMirrors } from './curvemirror.js';   // [coll]
import { LAYERS, REAL_PAL, REAL_BIOME, prepareGround } from './ground.js';   // [tg] prepareGround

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
  level.cones = []; level.solids = []; level.softPosts = []; level.instSets = []; level.bendRanges = []; level.impacts = null; level.farPlane = 0; level.lampHeads = []; level.lamps = [];   // [hd] softPosts
  // far scenery wrapped around the horizon
  const backdrop = await loadBackdrop(def.backdrop || def.like || def.id, env);   // [td] def.backdrop: a map can name its own horizon
  if (backdrop) { level.root.add(backdrop); level.updaters.push((dt, t, cam) => { if (cam) backdrop.position.copy(cam.position); }); }
  if (A) { try { await dressRoadside(level, A, progress); } catch (e) { console.warn('[drift] roadside dressing failed', e); } }
  if ((level.instSets || []).some((q) => /^sak_mirror/.test(q.name))) { try { setupCurveMirrors(level); } catch (e) { console.warn('[drift] curve mirrors failed', e); } }   // [coll] live convex reflections
  scatter.finalize();
  if (A && level.softPosts.length) { try { await buildPosts(level, A); } catch (e) { console.warn('[drift] marker posts failed', e); } }
  level.trees = null;                                   // cars collide with barriers and level.solids, not with the scatter grid

  // ---- cones (knock-about)
  const rng = new RNG(def.id.length * 97 + 5);
  // [lead] which cones a map uses (a mix, picked per cone), and only these maps get cones at all
  const CONE_SET = { lot: ['cone', 'cone_small', 'cone_tall', 'cone_plain'], harbor: ['cone_plain', 'cone_small', 'cone_tall'], airfield: ['cone', 'cone_tall', 'cone_plain'] };   // [coll] no apex cones on the public roads (valley, red rock): only the lot, the yard and the airfield
  const coneKinds = CONE_SET[def.id] || [];
  const coneSrcs = A && coneKinds.length ? (await Promise.all(coneKinds.map((n) => A.loadProp(n).catch(() => null)))).filter(Boolean) : [];
  let coneK = 0;
  const addCone = (s, t) => {
    const src = coneSrcs.length ? coneSrcs[(coneK++ * 7 + Math.floor(rng.next() * 3)) % coneSrcs.length] : null;
    const p = road.pose(s, t), m = src ? src.scene.clone() : coneMesh(); m.rotation.y = rng.next() * 6.283;
    const y = road.surface(p.x, p.z, s).y;
    m.position.set(p.x, y, p.z); level.root.add(m);
    level.cones.push({ mesh: m, x: p.x, z: p.z, y, y0: y, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, wx: 0, wz: 0, hit: false, home: [p.x, y, p.z] });
  };
  const s0 = track.s0;
  const lotCones = def.id === 'lot' ? await import('./dress_lot.js').then((m) => m.LOT_CONES, () => null) : null;   // [lot] practice layout: [s, t] list
  const afCones = def.id === 'airfield' ? await import('./dress_airfield.js').then((m) => m.AIRFIELD_CONES, () => null) : null;   // [td] airfield practice layouts: [s, t] list
  if (afCones) for (const [s, t] of afCones) addCone(s, t);                                                         // [td]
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
  progress(0.9, 'Warming tires');
}

// knock-about cone physics (visual): call each frame
export function updateCones(level, dt, veh, onHit) {
  // [hd] flexible marker posts (level.softPosts): driven over, never snagged on. Each costs a little speed, more the faster
  // and the squarer the hit, and nudges the yaw a touch when clipped with a corner. level.onSoftHit(strength 0..1) is the sound hook.
  if (level.softPosts && level.softPosts.length) updatePosts(level, dt, veh);
  if (level.impacts) level.impacts.update(dt);                       // [coll] bending posts, shoved barriers
  const cones = level.cones; if (!cones) return;
  const road = level.road, c8 = updateCones._c || (updateCones._c = new Float32Array(8));
  veh.corners(c8);
  const sh = Math.sin(veh.h), ch = Math.cos(veh.h), S = veh.S, hl = S.length / 2 + 0.2, hw = S.width / 2 + 0.2, c0 = (veh.lf - veh.lr) / 2;
  for (const c of cones) {
    // car footprint test in the car frame
    const dx = c.x - veh.x, dz = c.z - veh.z, lf = dx * sh + dz * ch - c0, lr = dx * -ch + dz * sh;
    if (c.y - c.y0 < 0.5 && Math.abs(lf) < hl && Math.abs(lr) < hw && veh.speed > 0.6) {
      const k = 0.75 + Math.random() * 0.5;
      c.vx = veh.vx * k + (Math.random() - 0.5) * 3 - veh.r * dz * 0.5; c.vz = veh.vz * k + (Math.random() - 0.5) * 3 + veh.r * dx * 0.5; c.vy = 1.5 + veh.speed * 0.12;
      c.wx = (Math.random() - 0.5) * 14; c.wz = (Math.random() - 0.5) * 14;
      if (!c.hit) { c.hit = true; onHit && onHit(c); }
      c.x += c.vx * dt * 2; c.z += c.vz * dt * 2;
    }
    if (!c.hit) continue;
    const moving = Math.abs(c.vx) + Math.abs(c.vz) + Math.abs(c.vy) > 0.05 || c.y > c.y0 + 0.01;
    if (!moving) continue;
    c.vy -= 9.81 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rx += c.wx * dt; c.rz += c.wz * dt;
    const gy = road.surface(c.x, c.z, road.project(c.x, c.z, veh.hintS).s).y; c.y0 = gy;
    if (c.y < gy) { c.y = gy; c.vy = c.vy < -1.5 ? -c.vy * 0.35 : 0; const f = Math.exp(-dt * 3.2); c.vx *= f; c.vz *= f; c.wx *= f; c.wz *= f; if (Math.abs(c.vy) < 0.1) { c.rx += (Math.PI / 2 - (c.rx % Math.PI)) * 0; } }
    c.mesh.position.set(c.x, c.y + (Math.abs(Math.sin(c.rx)) + Math.abs(Math.sin(c.rz))) * 0.12, c.z); c.mesh.rotation.set(c.rx, 0, c.rz);
  }
}
export function resetCones(level) { resetPosts(level); if (level.impacts) level.impacts.reset(); for (const c of level.cones || []) { c.hit = false; c.vx = c.vy = c.vz = c.wx = c.wz = c.rx = c.rz = 0; c.x = c.home[0]; c.y = c.y0 = c.home[1]; c.z = c.home[2]; c.mesh.position.set(c.x, c.y, c.z); c.mesh.rotation.set(0, 0, 0); } }

// posts ({x,z,r}) and boxes ({x,z,hx,hz,yaw}) against the car's outline: c8 = vehicle.corners()
// [coll] Breakaway solids (flagged `breakaway` or `pole`, or any post thinner than 17 cm: sign posts, mirror poles, boards)
// are never walls: the first touch hands them to impacts.js (a little speed lost, the post folds over and stays bent).
// The circuits' water-filled barriers are bodies of their own there too (impacts.collideBlocks).
const softSolid = (o) => o.breakaway || o.pole || (o.r !== undefined && o.r <= 0.17);
export function collideSolids(level, v, c8) {
  const IM = impactsFor(level); IM.collideBlocks(v, c8);
  const list = level.solids; if (!list || !list.length) return;
  const sh = Math.sin(v.h), ch = Math.cos(v.h), S = v.S, hl = S.length / 2, hw = S.width / 2, c0 = (v.lf - v.lr) / 2;
  const cx = v.x + sh * c0, cz = v.z + ch * c0, reach = hl + 0.5;
  const touch = (ox, oz, r) => {                                   // overlap with the car's outline: -1..1 across the car, or null
    const dx = ox - cx, dz = oz - cz, lf = dx * sh + dz * ch, lr = dx * -ch + dz * sh;
    const qf = lf < -hl ? -hl : lf > hl ? hl : lf, qr = lr < -hw ? -hw : lr > hw ? hw : lr;
    return Math.hypot(lf - qf, lr - qr) < r ? qr / hw : null;
  };
  const circle = (ox, oz, r) => {
    const dx = ox - cx, dz = oz - cz, lf = dx * sh + dz * ch, lr = dx * -ch + dz * sh;
    const qf = lf < -hl ? -hl : lf > hl ? hl : lf, qr = lr < -hw ? -hw : lr > hw ? hw : lr, ef = lf - qf, er = lr - qr, d = Math.hypot(ef, er);
    if (d >= r) return;
    let nf, nr, pen;
    if (d > 1e-4) { nf = -ef / d; nr = -er / d; pen = r - d; }
    else { const pf = hl - Math.abs(lf), pr = hw - Math.abs(lr); if (pf < pr) { nf = lf > 0 ? -1 : 1; nr = 0; pen = pf + r; } else { nf = 0; nr = lr > 0 ? -1 : 1; pen = pr + r; } }
    v.contact(cx + qf * sh - qr * ch, cz + qf * ch + qr * sh, nf * sh - nr * ch, nf * ch + nr * sh, Math.min(pen, 0.6));
  };
  for (const o of list) {
    if (o.down) continue;                                           // [coll] already knocked over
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
    for (let k = 0; k < 4; k++) {                                    // car corners inside the box
      const px = c8[k * 2] - o.x, pz = c8[k * 2 + 1] - o.z, lx = px * co - pz * so, lz = px * so + pz * co;
      const ex = o.hx - Math.abs(lx), ez = o.hz - Math.abs(lz); if (ex <= 0 || ez <= 0) continue;
      let nlx = 0, nlz = 0, pen; if (ex < ez) { nlx = lx > 0 ? 1 : -1; pen = ex; } else { nlz = lz > 0 ? 1 : -1; pen = ez; }
      v.contact(c8[k * 2], c8[k * 2 + 1], nlx * co + nlz * so, -nlx * so + nlz * co, Math.min(pen, 0.6));
    }
    for (let k = 0; k < 4; k++) {                                    // box corners against the car body
      const lx = k & 1 ? o.hx : -o.hx, lz = k & 2 ? o.hz : -o.hz;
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
  const sh = Math.sin(veh.h), ch = Math.cos(veh.h), S = veh.S, hl = S.length / 2 + 0.1, hw = S.width / 2 + 0.05, c0 = (veh.lf - veh.lr) / 2, sp = veh.speed;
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

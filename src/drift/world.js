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
  level.waterY = (x, z, s) => (track.val('river', s) > 0.5 ? track.y(s) - WATER_DROP : -1e9);
  // plants
  progress(0.7, 'Dressing the roadside'); await tick();
  const scatter = level.scatter = new Scatter(level, level.q);
  if (def.biome.flora) scatter.buildFlora(def.biome.flora);
  level.cones = []; level.solids = []; level.softPosts = []; level.farPlane = 0; level.lampHeads = []; level.lamps = [];   // [hd] softPosts
  // far scenery wrapped around the horizon
  const backdrop = await loadBackdrop(def.like || def.id, env);
  if (backdrop) { level.root.add(backdrop); level.updaters.push((dt, t, cam) => { if (cam) backdrop.position.copy(cam.position); }); }
  if (A) { try { await dressRoadside(level, A, progress); } catch (e) { console.warn('[drift] roadside dressing failed', e); } }
  scatter.finalize();
  level.trees = null;                                   // cars collide with barriers and level.solids, not with the scatter grid

  // ---- cones (knock-about)
  const coneSrc = (A && (await A.loadProp('cone').catch(() => null))) || null;
  const addCone = (s, t) => {
    const p = road.pose(s, t), m = coneSrc ? coneSrc.scene.clone() : coneMesh();
    const y = road.surface(p.x, p.z, s).y;
    m.position.set(p.x, y, p.z); level.root.add(m);
    level.cones.push({ mesh: m, x: p.x, z: p.z, y, y0: y, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, wx: 0, wz: 0, hit: false, home: [p.x, y, p.z] });
  };
  const s0 = track.s0, rng = new RNG(def.id.length * 97 + 5);
  const lotCones = def.id === 'lot' ? await import('./dress_lot.js').then((m) => m.LOT_CONES, () => null) : null;   // [lot] practice layout: [s, t] list
  if (lotCones && lotCones.length) { for (const [s, t] of lotCones) addCone(s, t); }                                   // [lot]
  else if (def.id === 'lot') {
    // donut cones at the painted ring centres, a slalom line, and a gate course
    for (let s = 45; s < track.s1 - 20; s += 90) if (s > s0 + 10) addCone(s, 0);
    for (let k = 0; k < 9; k++) addCone(s0 + 60 + k * 22, -52);
    for (let k = 0; k < 7; k++) { addCone(s0 + 80 + k * 44, 44 + (k % 2 ? 9 : -9)); addCone(s0 + 80 + k * 44, 44 + (k % 2 ? 9 : -9) + 7); }
  } else {
    // apex cones on the inside of each corner
    for (const c of road.corners) { const side = c.dir === 'L' ? -1 : 1, i = c.apex; addCone(i * track.ds, side * (road.rw[i] - 0.35)); }
  }
  progress(0.9, 'Warming tires');
}

// knock-about cone physics (visual): call each frame
export function updateCones(level, dt, veh, onHit) {
  // [hd] flexible marker posts (level.softPosts): driven over, never snagged on. Each costs a little speed, more the faster
  // and the squarer the hit, and nudges the yaw a touch when clipped with a corner. level.onSoftHit(strength 0..1) is the sound hook.
  if (level.softPosts && level.softPosts.length && veh.speed > 0.5) {
    const sh = Math.sin(veh.h), ch = Math.cos(veh.h), S = veh.S, hl = S.length / 2 + 0.1, hw = S.width / 2 + 0.05, c0 = (veh.lf - veh.lr) / 2;
    for (const q of level.softPosts) {
      const dx = q.x - veh.x, dz = q.z - veh.z; if (dx > 4 || dx < -4 || dz > 4 || dz < -4) { q.t = 0; continue; }
      const lf = dx * sh + dz * ch - c0, lr = dx * -ch + dz * sh, inside = Math.abs(lf) < hl && Math.abs(lr) < hw;
      if (inside && !q.t) { q.t = 1; const k = Math.min(1, veh.speed / 40), loss = 0.012 + 0.03 * k; veh.vx *= 1 - loss; veh.vz *= 1 - loss; veh.r += (lr / hw) * -0.04 * k * Math.sign(lf || 1); level.onSoftHit && level.onSoftHit(0.3 + 0.7 * k); }
      else if (!inside) q.t = 0;
    }
  }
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
export function resetCones(level) { for (const c of level.cones || []) { c.hit = false; c.vx = c.vy = c.vz = c.wx = c.wz = c.rx = c.rz = 0; c.x = c.home[0]; c.y = c.y0 = c.home[1]; c.z = c.home[2]; c.mesh.position.set(c.x, c.y, c.z); c.mesh.rotation.set(0, 0, 0); } }

// posts ({x,z,r}) and boxes ({x,z,hx,hz,yaw}) against the car's outline: c8 = vehicle.corners()
export function collideSolids(level, v, c8) {
  const list = level.solids; if (!list || !list.length) return;
  const sh = Math.sin(v.h), ch = Math.cos(v.h), S = v.S, hl = S.length / 2, hw = S.width / 2, c0 = (v.lf - v.lr) / 2;
  const cx = v.x + sh * c0, cz = v.z + ch * c0, reach = hl + 0.5;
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
    const R = o.r !== undefined ? o.r : Math.hypot(o.hx, o.hz), dx = o.x - cx, dz = o.z - cz;
    if (dx > reach + R || dx < -reach - R || dz > reach + R || dz < -reach - R) continue;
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

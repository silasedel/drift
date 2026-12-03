// THE RING: station-hull dressing (walls, service bays, light poles, arrow screens, machinery) and the ring band overhead.
import * as THREE from 'three';
import { pick } from './dress_util.js';

// glowing corner arrows for the station's sign frames
function chevronTex(left) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#0a0406'; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#ff3a1c'; g.lineWidth = 34; g.lineJoin = 'miter'; g.shadowColor = '#ff2200'; g.shadowBlur = 22;
  for (let k = 0; k < 3; k++) { const x = 110 + k * 150, d = left ? -1 : 1; g.beginPath(); g.moveTo(x - d * 42, 48); g.lineTo(x + d * 42, 128); g.lineTo(x - d * 42, 208); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// THE RING: an open stretch of station hull. Retaining walls, service bays, light poles, arrow screens,
// big machinery further out, and the far side of the ring arching overhead.
export async function dressRing(level, A, put, at, rng) {
  const { track: tr, road, def } = level, s0 = tr.s0, s1 = tr.s1, solids = level.solids;
  const rail = (s) => tr.val('rw', s) + (def.road.railOffset ?? 0.55);
  const clear = (x, z, need) => tr.project(x, z, -1, _pr).d > need;       // keeps things off the other legs of the course
  const R = Math.PI / 2;
  // retaining walls with open bays between them
  for (let s = s0 - 30; s < s1 + 70; s += 4) for (const side of [-1, 1]) {
    if (Math.sin(s * 0.023 + side * 1.7) + Math.sin(s * 0.0091 + side * 0.6) < -0.25) continue;
    const off = rail(s) + 2.4, p = at(s, side * off); if (!clear(p.x, p.z, off - 0.6)) continue;
    await put('wall_panel', s, p.x, p.z, p.h + side * R, 1, { y: tr.y(s) - 0.05, range: 520, tint: 0.9 + rng.next() * 0.15, rgb: [0.46, 0.5, 0.58] });
  }
  // light poles and pipe runs along the service strip
  for (let s = s0 - 10; s < s1 + 40; s += 34) { const side = Math.floor(s / 34) % 2 ? 1 : -1, p = at(s, side * (rail(s) + 1.1)); if (clear(p.x, p.z, rail(s) + 0.4)) { await put('light_pole_tech', s, p.x, p.z, p.h + side * R, 1, { y: tr.y(s), range: 420 }); level.lampHeads && level.lampHeads.push({ position: new THREE.Vector3(p.x, tr.y(s) + 5.9, p.z), color: new THREE.Color(0xbfe6ff), intensity: 0.5 }); } }
  for (let s = s0; s < s1; s += 7.74) for (const side of [-1, 1]) {
    if (Math.sin(s * 0.017 + side * 2.3) < 0.25) continue;
    const off = rail(s) + 1.5, p = at(s, side * off); if (clear(p.x, p.z, off - 0.4)) await put('pipe_run', s, p.x, p.z, p.h + R, 1, { y: tr.y(s), range: 300 });
  }
  // arrow screens on the outside of the hard corners
  const frame = await A.loadProp('sign_frame');
  if (frame) for (const c of road.corners) {
    if (c.angle < 1.3) continue;
    const out = c.dir === 'L' ? 1 : -1, s = c.sApex, p = at(s, out * (rail(s) + 6.5)); if (!clear(p.x, p.z, rail(s) + 4)) continue;
    const m = frame.scene.clone(true), tex = chevronTex(c.dir === 'L');
    m.traverse((o) => { if (o.isMesh && o.material && /face/i.test(o.material.name || '')) { o.material = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 2.4, roughness: 0.4, metalness: 0 }); } });
    m.position.set(p.x, tr.y(s), p.z); m.rotation.y = tr.heading(Math.max(0, s - 26)) + Math.PI; level.root.add(m); solids.push({ x: p.x, z: p.z, r: 0.5 });
  }
  // service bays: cargo and machinery in the open ground beside the track
  const small = [['container_a', 3], ['container_b', 3], ['crate_stack', 2], ['pallet_stack', 1.5], ['barrel', 2], ['fuel_tank', 1.2], ['generator', 1.2], ['pipe_bend', 1], ['pipe_valve', 1], ['hazard_block', 2], ['kit_a', 0.8], ['kit_b', 0.8], ['kit_e', 0.8]];
  for (let s = s0; s < s1; s += 9) for (const side of [-1, 1]) {
    if (rng.next() > 0.5) continue;
    const off = rail(s) + 5 + rng.next() * 26, p = at(s + (rng.next() - 0.5) * 9, side * off); if (!clear(p.x, p.z, rail(s) + 4.5)) continue;
    const name = pick(small, rng.next()), yaw = p.h + (rng.next() < 0.7 ? Math.round(rng.next() * 2) * R : rng.next() * 6.283);
    await put(name, s, p.x, p.z, yaw, 1, { y: tr.y(s), range: 560 });
    if (name.startsWith('container') && rng.next() < 0.45) await put(rng.next() < 0.5 ? 'container_a' : 'container_b', s, p.x, p.z, yaw + (rng.next() - 0.5) * 0.1, 1, { y: tr.y(s) + 2.6, range: 560 });
  }
  // big structures further out: hangars, tank farms and masts at several times life size
  const big = [['warehouse_quonset', 2.2, 4], ['garage', 3, 3], ['fuel_tank', 5, 3], ['container_a', 3.2, 2], ['generator', 4, 2]];
  const b = tr.bounds, y0 = tr.y(s0);
  for (let i = 0; i < 90; i++) {
    const x = b.minX - 260 + rng.next() * (b.maxX - b.minX + 520), z = b.minZ - 260 + rng.next() * (b.maxZ - b.minZ + 520);
    const [name, sc] = big[Math.floor(rng.next() * big.length)]; if (!clear(x, z, 46 + sc * 8)) continue;
    await put(name, tr.project(x, z, -1, _pr).s, x, z, Math.round(rng.next() * 4) * R, sc * (0.8 + rng.next() * 0.5), { y: y0, range: 2400, tint: 0.7 + rng.next() * 0.25 });
  }
  // the far side of the ring: a band that climbs out of the horizon ahead and behind and closes overhead
  const hull = await A.loadTexSet('concrete', { repeat: [900, 26] }).catch(() => null);
  const lc = document.createElement('canvas'); lc.width = 1024; lc.height = 128; const lg = lc.getContext('2d'); lg.fillStyle = '#000'; lg.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 1500; i++) { lg.fillStyle = rng.next() < 0.8 ? 'rgba(255,214,150,' + (0.3 + rng.next() * 0.7) + ')' : rng.next() < 0.5 ? '#63d8ff' : '#ff5a3a'; const w = rng.next() < 0.1 ? 6 : 1.4; lg.fillRect(rng.next() * 1024, rng.next() * 128, w, 1.4); }
  const lights = new THREE.CanvasTexture(lc); lights.colorSpace = THREE.SRGBColorSpace; lights.wrapS = lights.wrapT = THREE.RepeatWrapping; lights.repeat.set(44, 12);
  const RR = 7000, W = 1500, geo = new THREE.CylinderGeometry(RR, RR, W, 320, 1, true); geo.rotateZ(Math.PI / 2);        // axis along X: the band rises along ±Z
  const band = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: hull ? hull.map : null, color: 0xd4d8e2, roughness: 0.8, metalness: 0.1, emissiveMap: lights, emissive: 0xffffff, emissiveIntensity: 1.2, side: THREE.BackSide, fog: false }));
  band.frustumCulled = false; band.castShadow = false; band.receiveShadow = false; band.renderOrder = -5;
  const along = (b.maxX - b.minX) > (b.maxZ - b.minZ) ? Math.PI / 2 : 0; band.rotation.y = along;
  level.root.add(band); level.farPlane = 2 * RR + 2500;
  level.updaters.push((dt, t, cam) => { if (cam) band.position.set(cam.position.x, cam.position.y + RR - 46, cam.position.z); });
}
const _pr = {};

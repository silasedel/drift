// [city2] Night City survey helper: chase, raised and plan views at fixed points, saved to dev/shots/city2_<tag>_*.jpg.
//   const C = await import('/dev/city2.js'); await C.ready();
//   await C.survey('before')            // the standard set of views (same s / camera every run, for before | after)
//   await C.view('name', s, t, up, yawDeg, pitchDeg, fov)   // free camera, yaw relative to the road heading
//   await C.plan('name', cx, cz, size)  // straight-down orthographic plan
import { ready as cineReady, shot } from '/dev/cine_shots.js';
import * as THREE from 'three';
export async function ready(tier = 'high') { const W = await cineReady(), g = window.__game, R = g.renderer; if (R.qualityName !== tier) { R.applyQuality(tier); g.level.setupShadows(R.q); } R.drs.on = false; R.pipe.setScale(1); W.play(); return W; }
const settle = (g, s, n = 6) => { const L = g.level; for (let i = 0; i < n; i++) { L.update(0.016, g.time, g.camera, g.camera.position.clone()); L.scatter && L.scatter.update(s, true); g.reflect && g.reflect.update && g.reflect.update(0.016, g.camera); g.renderer.render(0.016, g.time); } };
export async function view(name, s, t = 0, up = 1.6, yaw = 0, pitch = 0, fov = 60) {
  const W = (await import('/dev/wave.js')).W, g = window.__game, L = g.level, r = L.road, tr = L.track, p = r.pose(r.sStart + s, t, {});
  W.at(Math.max(0, s - 40)); const y = tr.y(r.sStart + s) + up, a = p.h + yaw * Math.PI / 180, el = pitch * Math.PI / 180;
  L.focusS = r.sStart + s; g.camera.position.set(p.x, y, p.z); g.camera.up.set(0, 1, 0);
  g.camera.lookAt(p.x + Math.sin(a) * Math.cos(el) * 100, y + Math.sin(el) * 100, p.z + Math.cos(a) * Math.cos(el) * 100);
  g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true); settle(g, r.sStart + s);
  return shot(name);
}
export async function chase(name, s, t = 0) { const W = (await import('/dev/wave.js')).W; W.at(s, t); W.step(40); return shot(name); }
// the standard views: chase at 12 points, a raised view (18 m up, looking 35 deg off the road to each side) at 8 points
export const CHASE = [40, 230, 420, 600, 780, 1150, 1450, 1630, 2050, 2250, 2430, 2620];
export const RAISED = [[120, 1], [300, -1], [470, 1], [650, -1], [800, 1], [1300, -1], [1620, 1], [2100, -1], [2300, 1], [2560, -1]];
export async function survey(tag, which = 'all') {
  await ready(); const out = [];
  if (which === 'all' || which === 'chase') for (let i = 0; i < CHASE.length; i++) out.push(await chase(`city2_${tag}_chase_${i}`, CHASE[i]));
  if (which === 'all' || which === 'raised') for (let i = 0; i < RAISED.length; i++) { const [s, sd] = RAISED[i]; out.push(await view(`city2_${tag}_raised_${i}`, s, sd * -4, 18, sd * 40, -12, 62)); }
  return out;
}
export async function plan(name, cx, cz, size = 600, h = 400) {
  const g = window.__game, cam = new THREE.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 1, 2000), R = g.renderer;
  cam.position.set(cx, h, cz); cam.up.set(0, 0, -1); cam.lookAt(cx, 0, cz); cam.updateMatrixWorld(true);
  const old = g.camera; g.camera = cam; try { R.camera = cam; } catch (e) { }
  const gl = R.gl; gl.setRenderTarget(null); gl.render(g.scene, cam);
  const src = gl.domElement, c = document.createElement('canvas'); c.width = 1024; c.height = 1024; c.getContext('2d').drawImage(src, (src.width - src.height) / 2, 0, src.height, src.height, 0, 0, 1024, 1024);
  g.camera = old; try { R.camera = old; } catch (e) { }
  await fetch(location.origin + '/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.88) });
  return name;
}
export function info() {
  const g = window.__game, L = g.level, r = L.road, tr = L.track; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let s = r.sStart - 100; s < r.sFinish + 100; s += 10) { const x = tr.x(s), z = tr.z(s); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  return { bounds: [x0, x1, z0, z1].map(Math.round), stats: L.cityStats };
}
// draw calls / triangles / GPU ms at the standard bench points (perf_bench.run), one tier
export async function bench(tier = 'high') { const P = await import('/dev/perf_bench.js'); return P.run({ tiers: [tier], pr: 1, frames: 16 }); }
// the district's planning raster as an image (dev/shots/<name>.jpg): route corridor red, no-building orange, streets grey,
// buildings blue, covered (pads) dark green, land green, deck purple
export async function rasterPng(name = 'city2_raster') {
  const R = window.__game.level.cityRaster; if (!R) return 'no raster';
  const c = document.createElement('canvas'); c.width = R.nu; c.height = R.nv; const g = c.getContext('2d'), im = g.createImageData(R.nu, R.nv);
  for (let k = 0; k < R.a.length; k++) { const b = R.a[k]; let col = [20, 20, 20];
    if (b & 64) col = [30, 70, 40]; if (b & 2) col = [150, 90, 20]; if (b & 128) col = [110, 110, 110]; if (b & 8) col = [40, 80, 200]; if (b & 16) col = [40, 200, 60]; if (b & 32) col = [140, 40, 160]; if (b & 1) col = [220, 30, 30];
    im.data.set([...col, 255], k * 4); }
  g.putImageData(im, 0, 0);
  await fetch(location.origin + '/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) }); return name;
}
// triangles per object name as drawn (instances x geometry, visible only), grouped: what the district costs before culling
export function weigh(top = 30) {
  const g = window.__game, by = {};
  g.level.root.traverse((o) => { if (!o.isMesh || !o.visible) return; const geo = o.geometry, t = (geo.index ? geo.index.count : geo.attributes.position.count) / 3, n = o.isInstancedMesh ? o.count : 1, k = o.name || o.parent?.name || '?'; by[k] = by[k] || [0, 0]; by[k][0] += t * n; by[k][1]++; });
  return Object.entries(by).sort((a, b) => b[1][0] - a[1][0]).slice(0, top).map(([k, v]) => `${k} ${(v[0] / 1000).toFixed(0)}k/${v[1]}`).join(' | ');
}
// draw calls per object name over one full game frame (all passes)
export function calls(top = 30) {
  const g = window.__game, gl = g.renderer.gl, orig = gl.renderBufferDirect, by = {};
  gl.renderBufferDirect = function (cam, scene, geo, mat, obj, group) { const k = (obj.name || obj.parent?.name || '?') + (obj.isInstancedMesh ? '' : ''); by[k] = (by[k] || 0) + 1; return orig.apply(this, arguments); };
  try { g.step(1 / 60); } finally { gl.renderBufferDirect = orig; }
  const tot = Object.values(by).reduce((a, b) => a + b, 0);
  return tot + ' :: ' + Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, top).map(([k, v]) => k + ' ' + v).join(' | ');
}
// close-ups of the new parts: tunnel inside, its portal and the hill, signs before a corner, under the viaduct, a park, a lot
export async function details(tag = 'after') {
  await ready(); const out = [];
  out.push(await chase(`city2_${tag}_tunnel`, 1745));
  out.push(await view(`city2_${tag}_portal`, 1600, -3, 5, 0, -4, 58));
  out.push(await view(`city2_${tag}_hill`, 1640, 30, 34, 60, -22, 62));
  out.push(await chase(`city2_${tag}_signs`, 470));
  out.push(await view(`city2_${tag}_underviaduct`, 1300, 30, -7, 70, 4, 64));
  out.push(await view(`city2_${tag}_ramp`, 905, 0, 40, -90, -30, 62));
  out.push(await view(`city2_${tag}_street`, 120, 9, 2, 90, 2, 64));
  out.push(await view(`city2_${tag}_tunnelfix`, 1760, -5.5, 4.4, 4, 8, 38));
  out.push(await view(`city2_${tag}_signclose`, 62, 2, 1.7, 14, 3, 34));
  out.push(await view(`city2_${tag}_blade`, 300, 0, 1.8, -25, 6, 45));
  return out;
}

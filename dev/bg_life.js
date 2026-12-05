// [bgv2] page script for dev/highland_run.mjs: Highland Pass castle and animals up close (free camera), two moments apart.
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
const R = g.renderer, out = {}, L = g.level, T = L.terrain; R.applyQuality('high'); if (R.drs) R.drs.on = false;
const grab = () => { const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.86); };
const look = (px, py, pz, tx, ty, tz, fov = 50, steps = 8) => { g.camera.position.set(px, py, pz); g.camera.up.set(0, 1, 0); g.camera.lookAt(tx, ty, tz); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true); for (let i = 0; i < steps; i++) { g.time += 1 / 30; L.update(1 / 30, g.time, g.camera, g.camera.position.clone()); R.render(1 / 30, g.time); } };
for (const [k, name] of [['cow', 'hl_cow'], ['sheep', 'hl_sheep']]) {
  const A = L['_hl_' + name]; if (!A || !A.length) { out[k] = 'none'; continue; }
  const a = A[Math.min(A.length - 1, 5)], y = T.height(a.x, a.z), d = k === 'cow' ? 9 : 6;
  const cy = (x, z, h) => Math.max(y, T.height(x, z)) + h;
  look(a.x + d, cy(a.x + d, a.z + d * 0.6, 2.2), a.z + d * 0.6, a.x, y + 0.6, a.z, 45, 4); out[k + '_1'] = grab();
  look(a.x + d, cy(a.x + d, a.z + d * 0.6, 2.2), a.z + d * 0.6, a.x, y + 0.6, a.z, 45, 90); out[k + '_2'] = grab();
  look(a.x + d * 5, cy(a.x + d * 5, a.z + d * 3, 8), a.z + d * 3, a.x, y + 0.6, a.z, 45, 4); out[k + '_wide'] = grab();
  out[k + '_n'] = A.length;
}
const c = L.root.getObjectByName('highland:donan');
if (c) { c.geometry.computeBoundingSphere(); const bs = c.geometry.boundingSphere.clone().applyMatrix4(c.matrixWorld); look(bs.center.x + 160, bs.center.y + 30, bs.center.z + 90, bs.center.x, bs.center.y, bs.center.z, 40, 4); out.castle_near = grab(); out.castle_at = [Math.round(bs.center.x), Math.round(bs.center.z), Math.round(bs.radius)]; }
const r = L.road, len = r.sFinish - r.sStart;
for (const f of [0.12, 0.3, 0.45, 0.88]) { W.at(len * f, 0.5, 18); W.drive(1, () => ({ throttle: 0.35 })); for (let i = 0; i < 6; i++) R.render(0.016, g.time); out['chase' + Math.round(f * 100)] = grab(); }
return out;

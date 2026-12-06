// [hlpolish] page script: the loch's mirror of the far ranges (water.js setFarMirror): its state, and one view of the far shore
// with it on and off
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
const R = g.renderer, L = g.level, out = {}; R.applyQuality('mhigh'); if (R.drs) R.drs.on = false;
const grab = () => { const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.86); };
let U = null; L.root.traverse((o) => { if (!U && o.userData && o.userData.mirror && o.userData.mirror.uHz) U = o.userData.mirror; });
out.mirror = U ? { uHz: U.uHz.value.toArray().map((x) => +x.toFixed(1)), tex: !!U.tHz.value, col: U.uHzCol.value.toArray().map((x) => +x.toFixed(3)) } : null;
const r = L.road, tr = L.track, len = r.sFinish - r.sStart;
const view = (f, side, up) => { const s = r.sStart + len * f, A = r.pose(s, 0, {}), B = r.pose(s, side * 600, {}); g.camera.position.set(A.x, tr.y(s) + up, A.z); g.camera.lookAt(B.x, tr.y(s) + up * 0.4, B.z); g.camera.fov = 55; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true); L.update(0.016, g.time, g.camera, g.camera.position.clone()); for (let i = 0; i < 6; i++) R.render(0.016, g.time); };
view(0.8, 1, 3); out.on = grab();
if (U) { const x = U.uHz.value.x; U.uHz.value.x = 0; view(0.8, 1, 3); out.off = grab(); U.uHz.value.x = x; }
view(0.2, 1, 3); out.start_right = grab();
{ const sd = L.env.sunDir, s = r.sStart + len * 0.75, A = r.pose(s, 0, {}); g.camera.position.set(A.x, tr.y(s) + 2, A.z); g.camera.lookAt(A.x + sd.x * 1000, tr.y(s) + 2 + 120, A.z + sd.z * 1000); g.camera.fov = 60; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true); L.update(0.016, g.time, g.camera, g.camera.position.clone()); for (let i = 0; i < 6; i++) R.render(0.016, g.time); out.sunward = grab(); }
{ const sd = L.env.sunDir, s = r.sStart + len * 0.3, A = r.pose(s, 0, {}); g.camera.position.set(A.x, tr.y(s) + 2, A.z); g.camera.lookAt(A.x + sd.x * 1000, tr.y(s) + 2 + 60, A.z + sd.z * 1000); g.camera.updateMatrixWorld(true); L.update(0.016, g.time, g.camera, g.camera.position.clone()); for (let i = 0; i < 6; i++) R.render(0.016, g.time); out.sunward_high = grab(); }
return out;

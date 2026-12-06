// [hlpolish2] page script: the castle1 view (the shore road 120 m before the castle) with each big far mesh hidden in turn
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
const R = g.renderer, L = g.level, out = {}; R.applyQuality('mhigh'); if (R.drs) R.drs.on = false;
const grab = () => { const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 960; c.height = Math.round(960 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.84); };
const r = L.road, tr = L.track; const cas = L.root.getObjectByName('highland:donan'); cas.geometry.computeBoundingSphere();
const c = cas.geometry.boundingSphere.clone().applyMatrix4(cas.matrixWorld).center, q = tr.project(c.x, c.z, -1, {}), p = r.pose(q.s - 120, 0, {});
const view = () => { g.camera.position.set(p.x, tr.y(q.s - 120) + 1.6, p.z); g.camera.lookAt(c.x, tr.lochY + 6, c.z); g.camera.fov = 40; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true); L.update(0.016, g.time, g.camera, g.camera.position.clone()); for (let i = 0; i < 6; i++) R.render(0.016, g.time); };
view(); out.all = grab();
const big = []; const seen = new Set(); L.root.traverse((o) => { if (!o.isMesh || seen.has(o.name)) return; const gg = o.geometry; if (!gg) return; gg.computeBoundingSphere(); if (gg.boundingSphere.radius > 1500) { seen.add(o.name); big.push(o.name || ('#' + o.id)); } });
g.scene.traverse((o) => { if (o.isMesh && o.geometry && !seen.has(o.name || ('#' + o.id))) { const gg = o.geometry; gg.boundingSphere || gg.computeBoundingSphere(); if (gg.boundingSphere && gg.boundingSphere.radius > 1500) { seen.add(o.name || ('#' + o.id)); big.push(o.name || ('#' + o.id)); } } });
out.big = big;
for (const n of big.slice(0, 6)) { const hid = []; g.scene.traverse((o) => { if ((o.name || ('#' + o.id)) === n && o.visible) { o.visible = false; hid.push(o); } }); view(); out['no_' + n.replace(/\W/g, '_')] = grab(); hid.forEach((o) => (o.visible = true)); }
return out;

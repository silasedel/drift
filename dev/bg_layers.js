// [bgv2] page script for dev/highland_run.mjs: one free-camera view (VIEW below: course fraction, side +1 right / -1 left,
// height m, fov) rendered with each far layer hidden in turn, to tell the layers apart. Edit VIEW / HIDE before a run.
const VIEW = globalThis.__bgView || [0.5, 1, 80, 62], HIDE = globalThis.__bgHide || ['far:mountains', 'Backdrop', 'sea'];
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
const R = g.renderer, out = {}; R.applyQuality('high'); if (R.drs) R.drs.on = false;
const grab = () => { const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.86); };
const [f, side, up, fov] = VIEW, r = g.level.road, tr = g.level.track, len = r.sFinish - r.sStart, s = len * f, A = r.pose(r.sStart + s, 0, {}), B = r.pose(r.sStart + s, side * 600, {});
const view = () => { g.level.focusS = r.sStart + s; g.camera.position.set(A.x, tr.y(r.sStart + s) + up, A.z); g.camera.up.set(0, 1, 0); g.camera.lookAt(B.x, tr.y(r.sStart + s) + up * 0.55, B.z); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true); g.level.update(0.016, g.time, g.camera, g.camera.position.clone()); g.level.scatter && g.level.scatter.update(r.sStart + s, true); for (let i = 0; i < 8; i++) R.render(0.016, g.time); };
view(); out.all = grab();
const find = (n) => { const l = []; g.level.root.traverse((o) => { if (o.name === n || (n === 'sea' && o.isMesh && o.material && o.material.uniforms === undefined && o.geometry && o.geometry.attributes.aST)) l.push(o); }); g.scene && g.scene.traverse((o) => { if (o.name === n && !l.includes(o)) l.push(o); }); return l; };
for (const n of HIDE) { const l = find(n); l.forEach((o) => (o.visible = false)); view(); out['no_' + n.replace(/\W/g, '_')] = grab(); l.forEach((o) => (o.visible = true)); out['n_' + n.replace(/\W/g, '_')] = l.length; }
out.cam = { x: Math.round(A.x), z: Math.round(A.z), y: Math.round(tr.y(r.sStart + s) + up), toward: [Math.round(B.x), Math.round(B.z)] };
return out;

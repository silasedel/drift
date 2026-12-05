// [bgv2] page script for dev/highland_run.mjs: one free view rendered with the atmosphere's fog terms and the post haze switched
// off in turn, to see which layer of the air washes out a far layer. VIEW: [course fraction, side, height, fov]
const VIEW = globalThis.__bgView || [0.8, 1, 40, 62];
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
const R = g.renderer, out = {}; R.applyQuality('high'); if (R.drs) R.drs.on = false;
const { ATMOS } = await import('/src/run/atmos.js'); const U = ATMOS.uniforms;
const grab = () => { const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.86); };
const [f, side, up, fov] = VIEW, r = g.level.road, tr = g.level.track, len = r.sFinish - r.sStart, s = len * f, A = r.pose(r.sStart + s, 0, {}), B = r.pose(r.sStart + s, side * 600, {});
const view = () => { g.level.focusS = r.sStart + s; g.camera.position.set(A.x, tr.y(r.sStart + s) + up, A.z); g.camera.up.set(0, 1, 0); g.camera.lookAt(B.x, tr.y(r.sStart + s) + up * 0.55, B.z); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true); g.level.update(0.016, g.time, g.camera, g.camera.position.clone()); for (let i = 0; i < 8; i++) R.render(0.016, g.time); };
view(); out.a_all = grab();
const save = { f: U.uAtFog.value.x, u: U.uAtFog2.value.x, m: U.uAtMist.value.x, k: U.uAtSky.value.x };
U.uAtMist.value.x = 0; view(); out.b_nomist = grab();
U.uAtFog.value.x = 0; U.uAtFog2.value.x = 0; view(); out.c_nofog = grab();
const pl = R.pipe && R.pipe.look; const hz = pl ? pl.haze : 0; if (pl) pl.haze = 0; view(); out.d_nohaze = grab(); if (pl) pl.haze = hz;
Object.assign(U.uAtFog.value, { x: save.f }); U.uAtFog2.value.x = save.u; U.uAtMist.value.x = save.m; U.uAtSky.value.x = save.k;
let mir = null; g.level.root.traverse((o) => { if (o.userData && o.userData.mirror && o.userData.mirror.uHz) mir = o.userData.mirror.uHz.value.toArray(); });
out.info = { mir, fog: [save.f, save.u, save.m, save.k], cam: [Math.round(A.x), Math.round(A.z)] };
return out;

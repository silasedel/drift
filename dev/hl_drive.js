// [hlpolish] page script for dev/highland_run.mjs: driver's-view stills along the whole course in both directions, the
// car rolling at speed (chase cam), so pop-in, verge edges, walls, poles and the far layers are judged as a player sees them.
// globalThis.__hlDrive = { step, from, to, dirs: 'fr', speed } can be set by editing DEF below.
const DEF = { step: 0.06, from: 0.02, to: 0.98, dirs: 'fr', speed: 24 };
const O = { ...DEF, ...(globalThis.__hlDrive || {}) };
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
const R = g.renderer, out = {}; R.applyQuality(new URLSearchParams(location.search).get('q') || 'mhigh'); if (R.drs) R.drs.on = false;
const grab = () => { const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85); };
const r = g.level.road, len = r.sFinish - r.sStart;
for (const dir of O.dirs) for (let f = O.from; f <= O.to + 1e-6; f += O.step) {
  const s = len * f, p = r.pose(r.sStart + s, dir === 'f' ? 0.8 : -0.8, {}), h = dir === 'f' ? p.h : p.h + Math.PI;
  g.veh.reset(p.x, p.z, h, O.speed); g.veh.hintS = p.s; g.cam.init = false;
  for (let i = 0; i < 50; i++) g.step(1 / 60);   // the chase cam settles, the car rolls on at speed (no input: coasting)
  for (let i = 0; i < 4; i++) R.render(1 / 60, g.time);
  out[dir + String(Math.round(f * 100)).padStart(2, '0')] = grab();
}
return out;

// Atmosphere pass helper [atmo]: chase stills at fixed points, per-tier compile check, GPU ms + draw calls.
//   const A = await import('/dev/atmo_shots.js'); await A.stills('before');      -> dev/shots/atmo_before_<map>_<i>.jpg
//   await A.perf(['medium', 'high', 'ultra'])                                     -> { tier: { gpuMs, calls, tris } }
//   await A.tiers()                                                               -> compile / GL / console check of all tiers
import { ready, shot, tiers as cineTiers } from '/dev/cine_shots.js';
export const POINTS = { default: [0.22, 0.58, 0.85] };
export async function stills(tag, tier = 'high', points = null) {
  const W = await ready(), g = window.__game, R = g.renderer;
  if (R.qualityName !== tier) { R.applyQuality(tier); g.level.setupShadows(R.q); }
  R.drs.on = false; R.pipe.setScale(1);
  W.play();
  const pts = points || POINTS[g.mapId] || POINTS.default, road = g.level.road, len = road.sFinish - road.sStart, out = [];
  for (let i = 0; i < pts.length; i++) { W.at(len * pts[i]); W.step(50); out.push(await shot(`atmo_${tag}_${g.mapId}_${i}`)); }
  return out;
}
// whole-frame GPU time (timer queries, median) and draw calls at the given points, chase camera, per tier
export async function perf(names = ['medium', 'high', 'ultra'], points = [0.22, 0.58], frames = 16) {
  const W = await ready(), g = window.__game, R = g.renderer, gl = R.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext) return { error: 'no timer' };
  const t0 = R.qualityName, drs = R.drs.on; R.drs.on = false; R.pipe.setScale(1); W.play();
  const len = g.level.road.sFinish - g.level.road.sStart, res = { size: null };
  for (const n of names) {
    R.applyQuality(n); g.level.setupShadows(R.q);
    const ms = []; let calls = 0, tris = 0;
    for (const f of points) {
      W.at(len * f); W.step(10);
      const qs = [];
      for (let i = 0; i < frames; i++) { const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); g.step(1 / 60); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); }
      ctx.flush();
      for (let k = 0; k < 200 && qs.length; k++) { await new Promise((r) => setTimeout(r, 20)); for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { ms.push(ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6); ctx.deleteQuery(qs[i]); qs.splice(i, 1); } }
      gl.info.autoReset = false; gl.info.reset(); g.step(1 / 60); calls = Math.max(calls, gl.info.render.calls); tris = Math.max(tris, gl.info.render.triangles); gl.info.autoReset = true;
    }
    ms.sort((a, b) => a - b);
    res[n] = { gpuMs: +ms[ms.length >> 1].toFixed(2), calls, tris: +(tris / 1e6).toFixed(2) + 'M', calib: await R.pipe.calibrate(4) };
    res.size = [g.canvas.width, g.canvas.height];
  }
  R.applyQuality(t0); g.level.setupShadows(R.q); R.drs.on = drs;
  return res;
}
export const tiers = cineTiers;
// rolling at speed (m/s) with light throttle for n frames at fraction f of the course, then a still (streaks, relative motion)
export async function rolling(name, f = 0.4, speed = 25, n = 40) {
  const W = await ready(), g = window.__game, R = g.renderer; R.drs.on = false; R.pipe.setScale(1); W.play();
  const len = g.level.road.sFinish - g.level.road.sStart; W.at(len * f, 0, speed); W.drive(n / 60, () => ({ throttle: 0.5 }));
  return { shot: await shot(name), kmh: Math.round(Math.hypot(g.veh.vx, g.veh.vz) * 3.6) };
}
// [mb] motion blur check: rolling at speed, drifting a little (steer), then one more game step captured with and without the blur
// (a plain re-render of the same pose has no motion, so each capture is a real step)
async function grab(name, w = 1280) {
  const src = window.__game.renderer.gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * src.height / src.width);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  const r = await fetch(location.origin + '/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) }); return r.ok ? name : 'fail';
}
export async function mbPair(tag, f = 0.5, speed = 36, steer = 0.25) {
  const W = await ready(), g = window.__game, R = g.renderer, pipe = R.pipe; R.drs.on = false; pipe.setScale(1); W.play();
  const len = g.level.road.sFinish - g.level.road.sStart, sh = pipe.look.shutter, out = {};
  for (const on of [true, false]) {
    pipe.look.shutter = on ? sh : 0;
    W.at(len * f, 0, speed); W.drive(0.8, (i) => ({ throttle: 1, steer: i > 20 ? steer : 0 }));
    out.kmh = Math.round(Math.hypot(g.veh.vx, g.veh.vz) * 3.6);
    out[on ? 'on' : 'off'] = await grab(`mb_${tag}_${g.mapId}_${on ? 'on' : 'off'}`);
  }
  pipe.look.shutter = sh;
  return out;
}
// every map: stills at high, then a compile / GL / console check of all four tiers; result in window.__atmo
export async function allMaps(tag, ids = ['lot', 'airfield', 'harbor', 'valley', 'heights', 'coast', 'redrock', 'city', 'sakura', 'island', 'circuit', 'cota']) {
  window.__atmo = null; const out = {};
  await ready(); const g = window.__game;
  for (const id of ids) {
    try { if (g.mapId !== id) await g.start(id); const s = await stills(tag); const t = await cineTiers(); out[id] = { shots: s.length, tiers: t }; }
    catch (e) { out[id] = String(e); }
  }
  window.__atmo = out; return out;
}

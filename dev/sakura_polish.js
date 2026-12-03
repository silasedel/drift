// Sakura polish helper [sak]: free-camera and chase stills, map info.
//   const S = await import('/dev/sakura_polish.js'); await S.ready();
//   await S.cam('sakura_polish_x', s, t, up, yawDeg, pitchDeg, fov)   // s m from the start, t m right of centre, yaw relative to the road heading (0 = ahead, 90 = right)
//   await S.chase('sakura_polish_y', s)                                // car parked at s, chase camera
import { ready as cineReady, shot } from '/dev/cine_shots.js';
export async function ready(tier = 'high') { const W = await cineReady(), g = window.__game, R = g.renderer; if (R.qualityName !== tier) { R.applyQuality(tier); g.level.setupShadows(R.q); } R.drs.on = false; R.pipe.setScale(1); W.play(); return W; }
export function info() {
  const g = window.__game, L = g.level, r = L.road, tr = L.track;
  return { len: r.sFinish - r.sStart, sStart: r.sStart, tags: (tr.tags || []).map((t) => [t.tag, Math.round(t.s0 - r.sStart), Math.round(t.s1 - r.sStart)]), corners: (r.corners || []).map((c) => [c.dir, +c.angle.toFixed(2), Math.round(c.sApex - r.sStart)]), stats: L.sakuraStats };
}
export async function cam(name, s, t = 0, up = 1.6, yaw = 0, pitch = 0, fov = 60, settle = 6) {
  const W = (await import('/dev/wave.js')).W, g = window.__game, L = g.level, r = L.road, tr = L.track, p = r.pose(r.sStart + s, t, {});
  W.at(Math.max(0, s - 40)); const y = tr.y(r.sStart + s) + up, a = p.h + yaw * Math.PI / 180, el = pitch * Math.PI / 180;
  g.level.focusS = r.sStart + s; g.camera.position.set(p.x, y, p.z); g.camera.up.set(0, 1, 0);
  g.camera.lookAt(p.x + Math.sin(a) * Math.cos(el) * 100, y + Math.sin(el) * 100, p.z + Math.cos(a) * Math.cos(el) * 100);
  g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  for (let i = 0; i < settle; i++) { L.update(0.016, g.time, g.camera, g.camera.position.clone()); L.scatter && L.scatter.update(r.sStart + s, true); g.reflect && g.reflect.update && g.reflect.update(0.016, g.camera); g.renderer.render(0.016, g.time); }
  return shot(name);
}
export async function chase(name, s, t = 0) { const W = (await import('/dev/wave.js')).W; W.at(s, t); W.step(40); return shot(name); }
export async function perf(points = [0.1, 0.3, 0.5, 0.7, 0.9], frames = 16) {
  const W = (await import('/dev/wave.js')).W, g = window.__game, R = g.renderer, gl = R.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'), len = g.level.road.sFinish - g.level.road.sStart, out = [];
  for (const f of points) {
    W.at(len * f); W.step(10); const qs = [], ms = [];
    for (let i = 0; i < frames; i++) { const q = ext && ctx.createQuery(); ext && ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); g.step(1 / 60); if (ext) { ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); } }
    ctx.flush();
    for (let k = 0; k < 200 && qs.length; k++) { await new Promise((r) => setTimeout(r, 20)); for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { ms.push(ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6); ctx.deleteQuery(qs[i]); qs.splice(i, 1); } }
    gl.info.autoReset = false; gl.info.reset(); g.step(1 / 60); const calls = gl.info.render.calls, tris = gl.info.render.triangles; gl.info.autoReset = true;
    ms.sort((a, b) => a - b); out.push({ f, gpuMs: ms.length ? +ms[ms.length >> 1].toFixed(2) : null, calls, tris: +(tris / 1e6).toFixed(2) });
  }
  return out;
}

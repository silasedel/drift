// FX capture helpers for the real game (wave 2). In the page:
//   const F = (await import('/dev/fxw.js')).F; await F.ready();
//   F.slide(300, 3.2, 22);                         // W.slide
//   await F.view('fx2_name', back, right, up, fov, targetBack, targetUp);   // camera relative to the car, saves dev/shots/<name>.jpg
//   F.drive(secs, (i, v) => ({ steer, throttle, brake, handbrake }));
//   F.offroad(s, side, secs)                       // put two wheels on the shoulder and slide along it
//   F.wall(s, side, secs)                          // scrape the barrier
//   F.stats()                                      // particle counts, overdraw, stage size
//   await F.gpu(frames)                            // GPU ms per pipeline stage (EXT_disjoint_timer_query), incl. 'fx'
import { W } from './wave.js';
export const F = {
  W, errs: [],
  get g() { return window.__game; },
  async ready() {
    if (!this._hooked) { this._hooked = true; const oe = console.error; console.error = (...a) => { this.errs.push(String(a[0]).slice(0, 600)); oe(...a); }; }
    return W.ready();
  },
  slide(s, secs, speed) { return W.slide(s, secs, speed); },
  drive(secs, fn) { return W.drive(secs, fn); },
  place(s, t = 0, speed = 0, yaw = 0) { const g = this.g, r = g.level.road, p = r.pose(r.sStart + s, t, {}); W.play(); g.veh.reset(p.x, p.z, p.h + yaw, speed); g.veh.hintS = p.s; g.cam.init = false; },
  // outer wheels on the shoulder, straight along the road (pick a straight stretch)
  offroad(s, side = 1, secs = 0.9, speed = 15, slide = 0) { const g = this.g, rw = g.level.track.val('rw', g.level.road.sStart + s); this.place(s, side * (rw - 0.15), speed, 0); return W.drive(secs, (i) => ({ throttle: slide ? 1 : 0.35, steer: 0, handbrake: slide && i > 8 ? 1 : 0 })); },
  // nose into the barrier at a shallow angle, then scrape along it
  wall(s, side = 1, secs = 0.7, speed = 18) { const g = this.g, r = g.level.road, rw = g.level.track.val('rw', r.sStart + s); this.place(s, side * (rw + (r.railOff || 1) - 1.25), speed, -side * 0.18); return W.drive(secs, (i, v) => ({ throttle: 0.6, steer: this._ws || 0 })); },
  async view(name, back = 6, right = 0, up = 2, fov = 55, tb = 0, tu = 0.8) {
    const g = this.g, v = g.veh, sh = Math.sin(v.h), ch = Math.cos(v.h), cam = g.camera;
    cam.position.set(v.x - sh * back + ch * right, (v.y || 0) + up, v.z - ch * back - sh * right); cam.up.set(0, 1, 0);
    cam.lookAt(v.x - sh * tb, (v.y || 0) + tu, v.z - ch * tb); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    g.level.focusS = v.hintS; g.level.update(0.016, g.time, cam, cam.position.clone());
    for (let i = 0; i < 30; i++) { g.smoke.update(0, cam); g.fxw && g.fxw.plume.update(0, cam); }
    if (g.reflect && g.reflect.update) g.reflect.update(0.016, cam);
    g.renderer.fx.uRadial.value = 0;                          // no speed blur in stills
    for (let i = 0; i < 3; i++) g.renderer.render(0.016, g.time);   // let any temporal filter settle on the new camera
    return W.shot(name);
  },
  stats() { const g = this.g, s = g.smoke, f = g.fxw; return { state: g.state, live: s.live, drawn: s.drawn, od: +s.overdraw.toFixed(1), keep: +s._keep.toFixed(2), veil: +s._veil.toFixed(2), plume: f && f.plume.live, plumeDrawn: f && f.plume.drawn, bits: f && f.bits.live, air: f && f.air.geometry.instanceCount, temp: f && +f.temp.toFixed(2), stage: f && f.stage && f.stage.stats, surf: g.veh.surf.join(), errs: this.errs.slice(-4) }; },
  async gpu(frames = 40) { const g = this.g, p = g.renderer.pipe; if (!p.profile(true)) return null; for (let i = 0; i < frames; i++) g.renderer.render(0.016, g.time); return p.profile(false); },
  // whole-frame GPU time like dev/rp_bench.js: median ms of `frames` game frames, the calibration workload, and ms / calib
  async units(frames = 12) {
    const g = this.g, R = g.renderer, ctx = R.gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'); if (!ext) return null;
    if (R.drs) R.drs.on = false; R.pipe.autoTimer = false; R.pipe.setScale && R.pipe.setScale(1);
    const c0 = R.pipe.calibrate ? await R.pipe.calibrate(3) : 0, qs = [];
    for (let i = 0; i < frames; i++) { const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); g.step(1 / 60); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); }
    ctx.flush(); const out = [];
    for (let n = 0; n < 200 && qs.length; n++) { await new Promise((r) => setTimeout(r, 20)); for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { out.push(ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6); ctx.deleteQuery(qs[i]); qs.splice(i, 1); } }
    const c1 = R.pipe.calibrate ? await R.pipe.calibrate(3) : 0, calib = (c0 + c1) / 2; out.sort((a, b) => a - b);
    const ms = out[Math.floor(out.length / 2)];
    return { ms: +ms.toFixed(2), calib: +calib.toFixed(3), units: calib ? +(ms / calib).toFixed(2) : null };
  },
  cpu(n = 120) { const g = this.g, t0 = performance.now(); for (let i = 0; i < n; i++) { g.fxw.update(1e-6, g.time); g.smoke.update(1e-6, g.camera); } return +((performance.now() - t0) / n).toFixed(3); },
};

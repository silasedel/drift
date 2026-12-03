// [qa] QA helpers for the hidden-tab test runs. In the page: const Q = (await import('/dev/qa/qa.js?'+Date.now())).Q; await Q.boot();
import { W } from '/dev/wave.js';
export const Q = {
  W,
  get g() { return window.__game; },
  nan() { const v = this.g.veh, bad = []; for (const k of Object.keys(v)) { const x = v[k]; if (typeof x === 'number' && !Number.isFinite(x)) bad.push(k); else if (Array.isArray(x) || ArrayBuffer.isView(x)) { for (let i = 0; i < x.length; i++) if (typeof x[i] === 'number' && !Number.isFinite(x[i])) { bad.push(k + '[' + i + ']'); break; } } } return bad; },
  glerr() { const gl = this.g.renderer.gl.getContext(), e = []; for (let i = 0; i < 8; i++) { const x = gl.getError(); if (!x) break; e.push(x); } return e; },
  info() { const g = this.g, I = g.renderer.gl.info; I.autoReset = false; I.reset(); g.step(1 / 60); const r = { calls: I.render.calls, tris: I.render.triangles, lines: I.render.lines, points: I.render.points, geo: I.memory.geometries, tex: I.memory.textures, progs: I.programs.length }; I.autoReset = true; return r; },
  perf(n = 200) { const g = this.g, ts = []; const t00 = performance.now(); for (let i = 0; i < n && performance.now() - t00 < 12000; i++) { const t0 = performance.now(); g.step(1 / 60); ts.push(performance.now() - t0); } const m = ts.length; ts.sort((a, b) => a - b); return { n: m, avg: +(ts.reduce((a, b) => a + b, 0) / m).toFixed(2), med: +ts[m >> 1].toFixed(2), p95: +ts[Math.floor(m * 0.95)].toFixed(2), max: +ts[m - 1].toFixed(2) }; },
  sum() { const g = this.g, v = g.veh, r = g.level.road; const S = {}; r.surface(v.x, v.z, v.hintS, S); return { state: g.state, map: g.mapId, car: g.save.car, x: +v.x.toFixed(1), y: +(v.y ?? NaN).toFixed(2), z: +v.z.toFixed(1), surfY: +S.y.toFixed(2), t: +S.t.toFixed(2), kind: S.kind, s: Math.round(v.hintS - r.sStart), kmh: Math.round(v.speed * 3.6), gear: v.gear, rpm: Math.round(v.rpm), score: g.scoring.score, chain: Math.round(g.scoring.chain), mult: g.scoring.mult, nan: this.nan(), gl: this.glerr(), lost: g.renderer.gl.getContext().isContextLost(), modelY: g.model ? +g.model.root.position.y.toFixed(2) : null }; },
  async boot(shot) { const st = await W.ready(); W.play(); W.step(20); const o = { st, sum: this.sum(), info: this.info() }; if (shot) o.shot = await W.shot(shot); return o; },
  // physics-only stepping: skip the GPU work (shared GPU makes rendered steps 10-30 ms each). Q.fast(false) restores.
  fast(on = true) { const g = this.g, R = g.renderer, F = g.reflect; if (on && !this._f) { this._f = { r: R.render, u: F.update }; R.render = () => {}; F.update = () => {}; } else if (!on && this._f) { R.render = this._f.r; F.update = this._f.u; this._f = null; } return !!this._f; },
  // random-input soak: random-walk steering, bursts of throttle / brake / handbrake / reverse, random R resets and random teleports
  // to (s, t) at speed. Stops at the first hard failure (NaN, car centre beyond a barrier, car far off the surface height).
  torture(secs, seed = 1, budgetMs = 20000) {
    const g = this.g, r = g.level.road, v = g.veh; let x = seed >>> 0 || 1; const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
    const len = r.sFinish - r.sStart, S = {}; let steer = 0, mode = 0, modeT = 0, fail = null, worstBeyond = -9, worstDy = 0, resets = 0, teleports = 0, restarts = 0, maxKmh = 0, frames = 0, stuck = 0, worstStuck = 0, hb = 0;
    const t0 = performance.now(), orig = g.input.update; W.play();
    g.input.update = function () { const st = this.state; modeT--; if (modeT <= 0) { mode = Math.floor(rnd() * 6); modeT = 20 + rnd() * 200; hb = rnd() < 0.3 ? 1 : 0; }
      steer += (rnd() - 0.5) * 0.5; steer = Math.max(-1, Math.min(1, steer)); if (rnd() < 0.01) steer = rnd() < 0.5 ? -1 : 1;
      st.steer = steer; st.throttle = mode <= 2 ? 1 : mode === 3 ? 0.4 : 0; st.brake = mode === 4 ? 1 : 0; st.handbrake = mode === 5 || (hb && modeT < 25) ? 1 : 0; st.clutch = rnd() < 0.02; st.reset = rnd() < 0.0015; if (st.reset) resets++; st.pause = st.camera = st.shiftUp = st.shiftDown = false; return st; };
    try { for (let i = 0; i < secs * 60 && performance.now() - t0 < budgetMs && !fail; i++) {
      if (g.state !== 'play') { if (g.state === 'results' || g.state === 'menu') { g.restart(); restarts++; } W.play(); }
      if (rnd() < 0.0012) { const s = rnd() * len, i2 = Math.round((r.sStart + s) / r.ds), t = (rnd() * 2 - 1) * (r.rw[i2] - 1), p = r.pose(r.sStart + s, t, {}); v.reset(p.x, p.z, p.h + (rnd() - 0.5) * 6.28, rnd() * 70); v.hintS = p.s; v.y = r.surface(p.x, p.z, p.s, {}).y; teleports++; }
      g.step(1 / 60); frames++;
      r.surface(v.x, v.z, v.hintS, S); const beyond = Math.abs(S.t) - (r.rw[S.i] + r.railOff); if (beyond > worstBeyond) worstBeyond = beyond; const dy = Math.abs(v.y - S.y); if (i > 30 && dy > worstDy) worstDy = dy; if (v.speed * 3.6 > maxKmh) maxKmh = v.speed * 3.6;
      if (v.speed < 0.3 && g.input.state.throttle > 0.9) { stuck++; if (stuck > worstStuck) worstStuck = stuck; } else stuck = 0;
      const bad = this.nan(); if (bad.length) fail = 'NaN ' + bad.join(',') + ' @frame ' + i; else if (beyond > 0.3) fail = 'beyond barrier by ' + beyond.toFixed(2) + ' m at s=' + Math.round(S.s - r.sStart) + ' t=' + S.t.toFixed(1) + ' frame ' + i; else if (!(v.hintS >= 0 && v.hintS <= r.n * r.ds)) fail = 'hintS out of range ' + v.hintS;
    } } finally { g.input.update = orig; }
    return { fail, simS: Math.round(frames / 60), worstBeyond: +worstBeyond.toFixed(2), worstDy: +worstDy.toFixed(2), maxKmh: Math.round(maxKmh), resets, teleports, restarts, worstStuckS: +(worstStuck / 60).toFixed(1), score: g.scoring.score, ms: Math.round(performance.now() - t0) };
  },
  // barrier matrix at (s): head-on both sides and glancing hits at several speeds. Returns only the worst numbers + any oddities.
  matrix(s = 80) {
    const out = [], g = this.g; let worstBeyond = -9, worstPen = 0;
    const add = (name, x) => { worstBeyond = Math.max(worstBeyond, x.beyondRail); worstPen = Math.max(worstPen, x.maxPen); if (x.beyondRail > -0.3 || x.nan.length || x.nanAt >= 0 || x.maxDy > 0.6 || x.maxPen > 0.5) out.push(name + ':' + JSON.stringify({ end: x.end, beyond: x.beyondRail, pen: x.maxPen, dy: x.maxDy, nan: x.nan })); };
    for (const sp of [5, 10, 30, 50, 70, 95]) for (const side of [1, -1]) add('head' + sp + (side > 0 ? 'L' : 'R'), this.run(s, 0, side * Math.PI / 2, sp, 2));
    for (const ang of [5, 15, 30, 50, 70]) for (const sp of [10, 25, 45, 70, 95]) for (const side of [1, -1]) add('gl' + ang + '_' + sp + (side > 0 ? 'L' : 'R'), this.run(s - 40, 0, side * ang * Math.PI / 180, sp, 2.5, () => ({ throttle: 1, steer: -side * 0.4 })));
    for (const sp of [10, 30, 60]) for (const side of [1, -1]) add('rev' + sp + (side > 0 ? 'L' : 'R'), this.run(s, 0, side * Math.PI / 2, -sp, 2, () => ({})));
    return { worstBeyond, worstPen, odd: out };
  },
  // save exactly what a real frame shows: one normal g.step (not a bare renderer.render), then copy the canvas
  async snap(name, dt = 1 / 60, w = 1280) { const g = this.g; g.step(dt); const src = g.renderer.gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); const r = await fetch('http://localhost:5173/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.85) }); return r.ok ? name : 'fail'; },
  // place the car at (s, t) with heading offset dh (rad, + = turned LEFT of the road direction... see vehicle frame) and speed,
  // then drive with fn for secs. Returns a compact trace with the worst things seen.
  run(s, t, dh, speed, secs, fn, every = 60) {
    const g = this.g, r = g.level.road, v = g.veh; W.play();
    const p = r.pose(r.sStart + s, t, {}); v.reset(p.x, p.z, p.h + dh, speed); v.hintS = p.s; v.speed = speed; g.cam.init = false; v.y = r.surface(p.x, p.z, p.s, {}).y;
    return this.mon(secs, fn, every);
  },
  // the wave.js centre-line bot as an input function
  botFn(pace = 1) { const tr = this.g.level.track; return (i, v) => { const s = v.hintS, look = 10 + v.speed * 0.55, want = Math.atan2(tr.x(s + look) - v.x, tr.z(s + look) - v.z), e = Math.atan2(Math.sin(want - v.h), Math.cos(want - v.h)), curv = Math.abs(tr.curvature(s + look * 0.8)), vmax = Math.min(46, Math.sqrt(9 / Math.max(curv, 0.002))) * pace; return { steer: Math.max(-1, Math.min(1, -e * 2.2)), throttle: v.speed < vmax ? (Math.abs(v.beta) > 0.5 ? 0.75 : 1) : 0.15, brake: v.speed > vmax + 4 ? 0.8 : 0, handbrake: curv > 0.02 && v.speed > 16 && Math.abs(v.beta) < 0.25 && Math.abs(e) > 0.12 ? 1 : 0 }; }; },
  // drive from wherever the car is, watching for trouble
  mon(secs, fn, every = 60) {
    const g = this.g, r = g.level.road, v = g.veh, ter = g.level.terrain; W.play();
    const tr = []; let beyond = -9, maxDy = 0, hits = 0, maxImp = 0, maxPen = 0, camLow = 9, maxSp = 0, stuckT = 0, modelOff = 0, nanAt = -1;
    const oc = v.contact; v.contact = function (px, pz, nx, nz, pen, a, b) { const h = oc.call(this, px, pz, nx, nz, pen, a, b); if (pen > maxPen) maxPen = pen; if (h > 0.5) { hits++; if (h > maxImp) maxImp = h; } return h; };
    const S = {};
    try { W.drive(secs, (i, vv) => {
      r.surface(vv.x, vv.z, vv.hintS, S);
      if (i % every === 0) tr.push([Math.round(vv.hintS - r.sStart), +S.t.toFixed(1), Math.round(vv.speed * 3.6), Math.round(vv.beta * 57.3)].join('/'));
      beyond = Math.max(beyond, Math.abs(S.t) - (r.rw[S.i] + r.railOff));
      if (i > 20) { maxDy = Math.max(maxDy, Math.abs((vv.y ?? S.y) - S.y)); const c = g.camera.position; if (ter) camLow = Math.min(camLow, c.y - ter.height(c.x, c.z)); if (g.model) modelOff = Math.max(modelOff, Math.hypot(g.model.root.position.x - vv.x, g.model.root.position.z - vv.z)); }
      maxSp = Math.max(maxSp, vv.speed);
      if (nanAt < 0 && !(Number.isFinite(vv.x) && Number.isFinite(vv.vx) && Number.isFinite(vv.r) && Number.isFinite(vv.wRear))) nanAt = i;
      const o = fn ? fn(i, vv, S) : { throttle: 1 }; if (o && o.throttle > 0.5 && vv.speed < 0.5) stuckT++; return o; }); } finally { v.contact = oc; }
    const e = this.sum();
    return { end: [e.s, e.t, e.kmh, e.kind, e.state].join('/'), score: e.score + '+' + e.chain + 'x' + e.mult, beyondRail: +beyond.toFixed(2), maxPen: +maxPen.toFixed(2), maxDy: +maxDy.toFixed(2), hits, maxImp: +maxImp.toFixed(1), camLow: +camLow.toFixed(2), maxKmh: Math.round(maxSp * 3.6), stuckS: +(stuckT / 60).toFixed(1), modelOff: +modelOff.toFixed(2), nan: e.nan, nanAt, tr: tr.join(' ') };
  },
};
window.Q = Q;

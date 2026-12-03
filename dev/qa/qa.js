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
  async boot(shot) { const st = await W.ready(); this.guard(); W.play(); W.step(20); const o = { st, sum: this.sum(), info: this.info() }; if (shot) o.shot = await W.shot(shot); return o; },
  // physics-only stepping: skip the GPU work (shared GPU makes rendered steps 10-30 ms each). Q.fast(false) restores.
  fast(on = true) { const g = this.g, R = g.renderer, F = g.reflect; if (on && !this._f) { this._f = { r: R.render, u: F.update }; R.render = () => {}; F.update = () => {}; } else if (!on && this._f) { R.render = this._f.r; F.update = this._f.u; this._f = null; } return !!this._f; },
  // random-input soak: random-walk steering, bursts of throttle / brake / handbrake / reverse, random R resets and random teleports
  // to (s, t) at speed. Stops at the first hard failure (NaN, car centre beyond a barrier, car far off the surface height).
  torture(secs, seed = 1, budgetMs = 20000) {
    const g = this.g, r = g.level.road, v = g.veh; let x = seed >>> 0 || 1; const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
    const len = Math.min(r.sFinish, (r.iMax ?? r.n - 1) * r.ds - 8) - r.sStart, S = {}; /* the lot's sFinish lies beyond the end of the track arrays */ let steer = 0, mode = 0, modeT = 0, fail = null, worstBeyond = -9, worstDy = 0, resets = 0, teleports = 0, restarts = 0, maxKmh = 0, frames = 0, stuck = 0, worstStuck = 0, hb = 0;
    const t0 = performance.now(), orig = g.input.update; W.play();
    g.input.update = function () { const st = this.state; modeT--; if (modeT <= 0) { mode = Math.floor(rnd() * 6); modeT = 20 + rnd() * 200; hb = rnd() < 0.3 ? 1 : 0; }
      steer += (rnd() - 0.5) * 0.5; steer = Math.max(-1, Math.min(1, steer)); if (rnd() < 0.01) steer = rnd() < 0.5 ? -1 : 1;
      st.steer = steer; st.throttle = mode <= 2 ? 1 : mode === 3 ? 0.4 : 0; st.brake = mode === 4 ? 1 : 0; st.handbrake = mode === 5 || (hb && modeT < 25) ? 1 : 0; st.clutch = rnd() < 0.02; st.reset = rnd() < 0.0015; if (st.reset) resets++; st.pause = st.camera = st.shiftUp = st.shiftDown = false; return st; };
    try { for (let i = 0; i < secs * 60 && performance.now() - t0 < budgetMs && !fail; i++) {
      if (g.state !== 'play') { if (g.state === 'results' || g.state === 'menu') { g.restart(); restarts++; } W.play(); }
      if (rnd() < 0.0012) { const s = rnd() * len, i2 = Math.min(r.n - 1, Math.round((r.sStart + s) / r.ds)), t = (rnd() * 2 - 1) * (r.rw[i2] - 1), p = r.pose(r.sStart + s, t, {}); v.reset(p.x, p.z, p.h + (rnd() - 0.5) * 6.28, rnd() * 70); v.hintS = p.s; v.y = r.surface(p.x, p.z, p.s, {}).y; teleports++; }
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
  // nearest centre-line sample to (x, z) over the WHOLE course (hairpins put scenery placed for one leg next to another)
  _grid() { const g = this.g, tr = g.level.track; if (this._gr && this._gr.tr === tr) return this._gr; const m = new Map(), C = 24; for (let i = 0; i < tr.n; i++) { const k = Math.floor(tr.px[i] / C) + ',' + Math.floor(tr.pz[i] / C); (m.get(k) || m.set(k, []).get(k)).push(i); } return (this._gr = { tr, m, C }); },
  near(x, z) { const { tr, m, C } = this._grid(), r = this.g.level.road; let best = 1e18, bi = -1; const cx = Math.floor(x / C), cz = Math.floor(z / C); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const L = m.get((cx + a) + ',' + (cz + b)); if (!L) continue; for (const i of L) { const d = (x - tr.px[i]) ** 2 + (z - tr.pz[i]) ** 2; if (d < best) { best = d; bi = i; } } } if (bi < 0) { for (let i = 0; i < tr.n; i += 2) { const d = (x - tr.px[i]) ** 2 + (z - tr.pz[i]) ** 2; if (d < best) { best = d; bi = i; } } if (best > 200 * 200) return null; } const o = r.project(x, z, bi * tr.ds, {}); return { i: o.i, s: o.s - r.sStart, t: o.t, rw: r.rw[o.i], y: tr.py[o.i] }; },
  // scenery inside the drivable corridor. Checks every Scatter instance, every level.solid and every object placed directly in
  // level.root. zone: 'road' = centre inside the paved width, 'verge' = between the road edge and the barrier line.
  corridor(maxList = 40) {
    const g = this.g, L = g.level, r = L.road, out = [], counts = {}; const iMin = r.iMin ?? 0, iMax = r.iMax ?? r.n - 1;
    const test = (kind, name, x, y, z, rad) => { const q = this.near(x, z); if (!q || q.i < iMin || q.i > iMax) return; const at = Math.abs(q.t); if (at > q.rw + r.railOff) return; if (Math.abs(y - q.y) > 12) return; const zone = at <= q.rw ? 'road' : 'verge'; const key = kind + ':' + name + ':' + zone; counts[key] = (counts[key] || 0) + 1; out.push({ kind, name, zone, s: Math.round(q.s), t: +q.t.toFixed(1), rw: +q.rw.toFixed(1), rad: +rad.toFixed(2), dy: +(y - q.y).toFixed(1) }); };
    if (L.scatter) for (const k of L.scatter.keys.values()) { const geo = k.lods[0].geometry; if (!geo.boundingSphere) geo.computeBoundingSphere(); const br = geo.boundingSphere.radius, bb = geo.boundingBox || (geo.computeBoundingBox(), geo.boundingBox), hgt = bb.max.y - bb.min.y; for (const ch of k.chunks) { const d = ch.data; if (!d) continue; for (let o = 0; o < d.length; o += 19) { const sc = Math.hypot(d[o], d[o + 1], d[o + 2]); test('scatter', k.id + '(h' + (hgt * sc).toFixed(1) + ')', d[o + 12], d[o + 13], d[o + 14], br * sc); } } }
    for (const o of L.solids || []) test('solid', o.r !== undefined ? 'post' : 'box', o.x, r.surface(o.x, o.z, (this.near(o.x, o.z) || { i: 0 }).i * r.ds, {}).y, o.z, o.r !== undefined ? o.r : Math.hypot(o.hx, o.hz));
    for (const c of L.root.children) { if (c === r.group || c === (L.scatter && L.scatter.group) || (c.position.x === 0 && c.position.z === 0)) continue; if (L.cones && L.cones.some((k) => k.mesh === c)) continue; test('object', c.name || c.type, c.position.x, c.position.y, c.position.z, 0); }
    // compact: per prop (height suffix stripped) and zone → count, tallest, and a few course positions
    const by = {}; for (const o of out) { if (o.name === 'Backdrop') continue; const base = o.name.replace(/\(h[\d.]+\)$/, ''), h = +(/\(h([\d.]+)\)$/.exec(o.name) || [0, 0])[1], k = o.kind[0] + ':' + base + ':' + o.zone, e = by[k] || (by[k] = { n: 0, maxH: 0, at: [] }); e.n++; if (h > e.maxH) e.maxH = h; if (e.at.length < 6) e.at.push('s' + o.s + '/t' + o.t); }
    const keys = L.scatter ? [...L.scatter.keys.values()].map((k) => k.id + ':' + k.chunks.reduce((a, c) => a + (c.data ? c.data.length / 19 : 0), 0)) : [];
    return { map: g.mapId, total: out.length, by, keys, list: out.slice(0, maxList) };
  },
  // what stops the car at each end of the course, and what is there to see
  ends() { const g = this.g, r = g.level.road, tr = g.level.track; return { map: g.mapId, s0: tr.s0, s1: tr.s1, sStart: r.sStart, sFinish: r.sFinish, trackLen: tr.n * tr.ds, iMin: r.iMin, iMax: r.iMax, capBehindStart: Math.round((r.iMin ?? 0) * tr.ds - r.sStart), capPastFinish: Math.round((r.iMax ?? r.n - 1) * tr.ds - r.sFinish), caps: (r.caps || []).length, closed: !!(g.level.def.track.closed || tr.closed) }; },
  // page-only workaround so testing can go on while level.updateExtraShadows is broken: swallow its exception and count it
  guard() { const L = this.g.level; if (L.updateExtraShadows && !L._qaG) { const o = L.updateExtraShadows; L._qaG = { n: 0, msg: '' }; L.updateExtraShadows = function (...a) { try { return o.apply(this, a); } catch (e) { L._qaG.n++; L._qaG.msg = String(e.message).slice(0, 70); } }; } return L._qaG; },
  // AUTO gearbox regression: (1) standing launch at full throttle, (2) full throttle held through a handbrake-initiated slide.
  // Fails when the car sits on the limiter (any single spell > 0.6 s once rolling, or > 12 % of the run) or never upshifts.
  gearbox(carId, secs = 7, s0 = 0, tLat = 0) {
    const g = this.g, v = g.veh, r = g.level.road; if (carId) v.setSpec(g.carOf(carId)._spec); const keepT = g.settings.transmission; g.settings.transmission = 'auto';
    const one = (name, s, speed, fn) => { let lim = 0, spell = 0, worst = 0, frames = 0, gears = [], maxG = 1, topRpm = 0, hunt = 0, lastG = 0, lastShiftF = -99;
      const p = r.pose(r.sStart + s, tLat, {}); W.play(); v.reset(p.x, p.z, p.h, speed); v.hintS = p.s; v.y = r.surface(p.x, p.z, p.s, {}).y;
      W.drive(secs, (i, vv) => { frames++; if (vv.gear !== lastG) { if (i - lastShiftF < 30 && gears.length > 1) hunt++; gears.push(vv.gear + '@' + (i / 60).toFixed(1) + 's/' + Math.round(vv.speed * 3.6)); lastG = vv.gear; lastShiftF = i; } if (vv.gear > maxG) maxG = vv.gear; if (vv.rpm > topRpm) topRpm = vv.rpm;
        if (vv.limiter && i > 20) { lim++; spell++; if (spell > worst) worst = spell; } else spell = 0; return fn(i, vv); });
      const limPct = Math.round(100 * lim / frames), worstS = +(worst / 60).toFixed(2); return { name, pass: worstS <= 0.6 && limPct <= 12 && maxG > 1, limPct, worstLimS: worstS, maxGear: maxG, hunt, endKmh: Math.round(v.speed * 3.6), redline: v.S.redline, gears: gears.slice(0, 14).join(' ') }; };
    const out = [one('launch', s0, 0, () => ({ throttle: 1 })), one('slide', s0, 24, (i, vv) => ({ throttle: 1, steer: i > 20 && i < 70 ? -1 : (vv.beta > 0.1 ? 0.5 : vv.beta < -0.1 ? -0.5 : 0), handbrake: i > 30 && i < 55 ? 1 : 0 }))];
    g.settings.transmission = keepT; return { car: v.S.id, out };
  },
  // distance from (x, z) to the nearest level.solid surface (posts and boxes)
  solidDist(x, z) { let best = 9e9; for (const o of this.g.level.solids || []) { if (o.r !== undefined) best = Math.min(best, Math.hypot(o.x - x, o.z - z) - o.r); else { const co = Math.cos(o.yaw), so = Math.sin(o.yaw), px = x - o.x, pz = z - o.z, lx = px * co - pz * so, lz = px * so + pz * co; best = Math.min(best, Math.hypot(Math.max(Math.abs(lx) - o.hx, 0), Math.max(Math.abs(lz) - o.hz, 0))); } } return best; },
  // the emptiest spot on the course (s, t relative to the start line) with its clear radius: for donut / skid-pad tests
  clearSpot() { const g = this.g, r = g.level.road, tr = g.level.track; let best = { rad: -1 }; for (let s = (r.iMin ?? 0) * r.ds; s < (r.iMax ?? r.n - 1) * r.ds; s += 4) { const i = Math.round(s / r.ds), rw = r.rw[i]; for (let t = -rw + 2; t <= rw - 2; t += 4) { const p = r.pose(s, t, {}), rad = Math.min(this.solidDist(p.x, p.z), rw + r.railOff - Math.abs(t), s - (r.iMin ?? 0) * r.ds, (r.iMax ?? r.n - 1) * r.ds - s); if (rad > best.rad) best = { s: Math.round(s - r.sStart), t, rad: +rad.toFixed(1) }; } } return best; },
  // one compact pass over a freshly loaded map: boot state, frame cost, corridor offenders, soak, barrier matrix
  async round(soakS = 150) {
    const b = await this.boot(), g = this.g, r = g.level.road; const perf = this.perf(80), G = this.guard();
    const c = this.corridor(0), fl = Object.entries(c.by).filter(([k, e]) => k.endsWith(':road') || (e.maxH > 2.5 && !/snow_pole|reflector|lamp|light|sign|chevron|pole/.test(k))).map(([k, e]) => k + ' x' + e.n + ' h' + e.maxH + ' @' + e.at.slice(0, 4).join(',')).slice(0, 12);
    this.fast(true); let soak = null, mx = null; try { soak = this.torture(soakS, 7 + g.mapId.length, 6000); if (g.mapId !== 'lot') mx = this.matrix(Math.min(120, Math.round((r.sFinish - r.sStart) / 3))); } catch (e) { soak = 'ERR ' + e.message; } this.fast(false);
    const s = b.sum; return { t: new Date().toTimeString().slice(0, 8), map: s.map, car: s.car, boot: s.state + ' dy' + (s.y - s.surfY).toFixed(2) + ' nan' + s.nan.length + ' gl' + s.gl.length, frame: b.info.calls + ' calls ' + (b.info.tris / 1e6).toFixed(2) + 'M tris geo' + b.info.geo + ' tex' + b.info.tex + ' prog' + b.info.progs, cpuMs: perf.med + '/' + perf.p95 + '/' + perf.max, shadowCrash: G ? G.n + (G.msg ? ' ' + G.msg : '') : 'n/a', corridor: fl, soak: soak && (soak.fail || 'ok') + ' ' + (soak.simS || 0) + 's beyond' + soak.worstBeyond + ' dy' + soak.worstDy + ' stuck' + soak.worstStuckS, matrix: mx && ('beyond' + mx.worstBeyond + ' pen' + mx.worstPen + ' odd' + mx.odd.length + (mx.odd.length ? ' ' + mx.odd.slice(0, 2).join(' ') : '')), ends: (() => { const e = this.ends(); return 'cap ' + e.capBehindStart + ' / +' + e.capPastFinish; })() };
  },
  // who draws what: per material/object draw calls and triangles averaged over n real frames (all passes: main, shadows, probe, mirror)
  attrib(n = 8, top = 10) {
    const g = this.g, R = g.renderer.gl, I = R.info, by = {}, orig = R.renderBufferDirect; const per = [];
    R.renderBufferDirect = function (camera, scene, geometry, material, object, group) { const c0 = I.render.calls, t0 = I.render.triangles; const r = orig.apply(this, arguments); let p = object; const path = []; while (p && path.length < 3) { if (p.name) path.unshift(p.name); p = p.parent; } const key = (material.name || material.type) + ' | ' + (path.join('/') || object.type) + (object.isInstancedMesh ? ' [inst]' : ''); const e = by[key] || (by[key] = { calls: 0, tris: 0 }); e.calls += I.render.calls - c0; e.tris += I.render.triangles - t0; return r; };
    I.autoReset = false; try { for (let i = 0; i < n; i++) { I.reset(); g.step(1 / 60); per.push([I.render.calls, I.render.triangles]); } } finally { I.autoReset = true; R.renderBufferDirect = orig; }
    const f = (e) => `${(e.tris / n / 1000).toFixed(0)}k/${(e.calls / n).toFixed(0)}c`;
    return { calls: per.map((x) => x[0]).join(','), trisM: per.map((x) => (x[1] / 1e6).toFixed(2)).join(','), avgCalls: Math.round(per.reduce((a, x) => a + x[0], 0) / n), avgTrisM: +(per.reduce((a, x) => a + x[1], 0) / n / 1e6).toFixed(2), byTris: Object.entries(by).sort((a, b) => b[1].tris - a[1].tris).slice(0, top).map(([k, e]) => f(e) + ' ' + k.slice(0, 60)), byCalls: Object.entries(by).sort((a, b) => b[1].calls - a[1].calls).slice(0, 5).map(([k, e]) => f(e) + ' ' + k.slice(0, 60)) };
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

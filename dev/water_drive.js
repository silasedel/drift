// [water] page script for dev/water_run.mjs: find the deepest puddles on the course, drive a car through them at each
// speed, straight and drifting, and record what the water does: stills mid-splash (chase cam and a low side view), the wet
// tire tracks after, and a log of each wheel's water depth, wetness and grip scale (veh.wetGrip) until the tires dry.
// Options (globalThis.__water): speeds (km/h), modes ('straight' | 'drift'), spots (how many puddles), q (quality tier),
// shots (false: logs only), log (seconds of the decay log), car (car id).
const O = { speeds: [30, 60, 100], modes: ['straight', 'drift'], spots: 1, q: 'medium', shots: true, log: 9, ...(globalThis.__water || {}) };
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true;
if (O.car && g.setCar) { try { await g.setCar(O.car); } catch (e) { console.log('[water] car', e.message); } }
W.play();
const R = g.renderer; R.applyQuality(O.q); if (R.drs) R.drs.on = false;
const { puddleAt } = await import('/src/drift/fx/puddles.js');
const road = g.level.road, tr = g.level.track, uw = road.uniforms.uWet.value, P = g.fxw && g.fxw.puddles;
const out = { uWet: +uw.toFixed(3), on: !!(P && P.on) };
const grab = () => { const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.9); };
const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(1 / 60); };
const rwAt = (s) => (tr.val ? tr.val('rw', s) : 5) || 5;
// ---- the puddles: scan the course for the wettest 1.6 m of a wheel's path with a straight run-up
const S0 = road.sStart + 60, S1 = (road.loop ? road.sStart + road.lapLength : road.sFinish) - 60, o = {};
const cand = [];
for (let s = S0; s < S1; s += 0.5) {
  const rw = rwAt(s); let best = 0, bt = 0;
  for (let t = -rw + 1.0; t <= rw - 1.0; t += 0.2) { const p = road.pose(s, t, {}); puddleAt(road, uw, p.x, p.z, s, o); if (o.water > best) { best = o.water; bt = t; } }
  if (best > 0.05) { let c = 0; for (let k = 0; k < 40; k += 2) c = Math.max(c, Math.abs(tr.curvature(s - k))); cand.push({ s, t: bt, w: best, c }); }
}
cand.sort((a, b) => (b.w - b.c * 20) - (a.w - a.c * 20));
const spots = []; for (const c of cand) { if (c.c > 0.012) continue; if (spots.every((q) => Math.abs(q.s - c.s) > 40)) spots.push(c); if (spots.length >= O.spots) break; }
out.found = cand.length; out.spots = spots.map((q) => ({ s: Math.round(q.s - road.sStart), t: +q.t.toFixed(1), water: +q.w.toFixed(2), curv: +q.c.toFixed(4) }));
console.log('[water] uWet', uw, 'on', out.on, 'candidates', cand.length, JSON.stringify(out.spots));
if (!spots.length) return out;
const halfTrack = (g.veh.S.track || 1.5) / 2;
const cam = g.camera, saveCam = () => ({ p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov });
const restoreCam = (c) => { cam.position.copy(c.p); cam.quaternion.copy(c.q); cam.fov = c.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); };
const lookAt = (x, y, z, tx, ty, tz, fov = 50) => { cam.position.set(x, y, z); cam.up.set(0, 1, 0); cam.lookAt(tx, ty, tz); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); };
const st = () => (P && P.stats) || { water: [0, 0, 0, 0], grip: [1, 1, 1, 1], wet: [0, 0, 0, 0] };
for (const sp of spots) for (const mode of O.modes) for (const kmh of O.speeds) {
  const key = `${mode}${kmh}`, V = kmh / 3.6, tC = sp.t + halfTrack;        // the car's left wheels on the puddle's line
  const start = sp.s - Math.max(30, V * 1.6), p0 = road.pose(start, tC, {});
  g.veh.reset(p0.x, p0.z, p0.h, V); g.veh.hintS = start; g.cam.init = false;
  if (g.skids) g.skids.clear();
  if (P) { P.wet.fill(0); P.grip.fill(1); if (P.film) P.film.fill(0); if (g.veh.wetGrip) g.veh.wetGrip.fill(1); }
  const drift = mode === 'drift', log = [], row = (tt) => { const v = g.veh, S = st(); log.push([+tt.toFixed(2), Math.round(v.speed * 3.6), ...S.water.map((x) => +(+x).toFixed(2)), ...S.wet.map((x) => +(+x).toFixed(2)), ...S.grip.map((x) => +(+x).toFixed(3)), ...(S.film || [0, 0, 0, 0]).map((x) => +(+x).toFixed(2)), Math.round((v.beta || 0) * 57.3)]); };
  let kicked = false, rearIn = -1, exitF = -1, exitS = 0, afterX = false, hit = -1, tHit = 0, frames = 0, shot = false, after = false, maxSpray = 0, ms = 0, mfr = 0;
  const orig = g.input.update;
  g.input.update = function () {
    const v = g.veh, s = v.hintS, look = 8 + v.speed * 0.5, q = road.pose(s + look, tC, {});
    const want = Math.atan2(q.x - v.x, q.z - v.z), e = Math.atan2(Math.sin(want - v.h), Math.cos(want - v.h)), st2 = this.state;
    st2.steer = Math.max(-1, Math.min(1, -e * 2.2)); st2.throttle = v.speed < V ? 1 : 0.12; st2.brake = v.speed > V + 3 ? 0.4 : 0; st2.handbrake = 0;
    if (drift) {   // sliding through the water: ~0.6 s before the puddle the body is turned 28 deg off its path (the velocity
      // kept), then throttle with the wheels pointed down the road: a held slide that decays over a second or two
      const d = sp.s - s;
      if (!kicked && d < V * 0.6 + 2) { kicked = true; v.h += 0.49; v.r = 0.25; }
      if (kicked) { st2.throttle = 0.8; st2.steer = Math.max(-1, Math.min(1, -Math.atan2(Math.sin(want - v.h), Math.cos(want - v.h)) * -1.0)); }
    }
    st2.clutch = false; st2.digital = false; st2.pause = st2.camera = st2.reset = st2.shiftUp = st2.shiftDown = false; return st2;
  };
  const T = (O.log + 6) * 60;
  for (frames = 0; frames < T; frames++) {
    const t0 = performance.now(); step(1); const dtMs = performance.now() - t0; ms += dtMs; mfr++;
    const S = st(), wmax = Math.max(...S.water);
    if (hit < 0 && wmax > 0.12 && Math.abs(g.veh.hintS - sp.s) < 4) { hit = frames; tHit = 0; }   // this puddle, not one on the run-up
    if (hit >= 0) tHit = (frames - hit) / 60;
    if (P && P.spray) maxSpray = Math.max(maxSpray, P.spray.live + (P.mist ? P.mist.live : 0));
    if (hit >= 0 && frames % 6 === 0) row(tHit);
    if (hit >= 0 && rearIn < 0 && Math.max(S.water[2], S.water[3]) > 0.25) rearIn = frames;   // stills when a rear tire is in the water
    if (O.shots && rearIn >= 0 && !shot && frames - rearIn >= (kmh > 70 ? 3 : 5)) {
      shot = true; R.render(1 / 60, g.time); out[key + '_chase'] = grab();
      if (O.layers) {   // which effect is which: the frame without the tire smoke, without the plume pool, without the water
        const hide = (objs, k) => { const was = objs.map((m) => m && m.visible); objs.forEach((m) => m && (m.visible = false)); R.render(1 / 60, g.time); out[key + k] = grab(); objs.forEach((m, j) => m && (m.visible = was[j])); };
        hide([g.smoke && g.smoke.mesh], '_noSmoke'); hide([g.fxw.plume.mesh], '_noPlume'); hide([P.spray.mesh, P.mist.mesh], '_noWater');
      }
      const v = g.veh, c = saveCam(), sh = Math.sin(v.h), ch = Math.cos(v.h), wx = g._wx[2], wz = g._wz[2], wy = g._wy ? g._wy[2] : v.y;
      // low view from the left rear quarter, at the rear left wheel (the splash comes out toward the lens)
      lookAt(wx + ch * 4.2 - sh * 3.2, wy + 0.75, wz - sh * 4.2 - ch * 3.2, wx - sh * 0.6, wy + 0.3, wz - ch * 0.6, 50);
      R.render(1 / 60, g.time); out[key + '_side'] = grab();
      if (O.close) {   // close and low behind the rear left wheel, looking forward along the car's flank
        lookAt(wx + ch * 1.6 - sh * 3.0, wy + 0.45, wz - sh * 1.6 - ch * 3.0, wx + sh * 0.5, wy + 0.25, wz + ch * 0.5, 55); R.render(1 / 60, g.time); out[key + '_close'] = grab();
        out[key + '_wheel'] = { py: +wy.toFixed(3), road: +road.surface(wx, wz, v.hintS, {}).y.toFixed(3), live: P.spray.live, mist: P.mist.live };
      }
      restoreCam(c);
    }
    if (O.shots && hit >= 0 && !after && !drift && tHit > 1.6) {   // the wet tracks: from above the puddle's exit, looking along them
      after = true; const c = saveCam(), a = road.pose(sp.s + 2, tC - 3.5, {}), b = road.pose(sp.s + 12, tC - halfTrack, {});
      lookAt(a.x, tr.y(sp.s) + 2.2, a.z, b.x, tr.y(sp.s), b.z, 50); R.render(1 / 60, g.time); out[key + '_tracks'] = grab();
      if (O.debug) {   // which part of the water field draws what: no ripple normals / no tracks and trough, and straight down
        const WP = road.uniforms.uWetFieldP.value, y0 = WP.y, z0 = WP.z;
        WP.y = 0; R.render(1 / 60, g.time); out[key + '_tracksN0'] = grab(); WP.y = y0;
        WP.z = 0; R.render(1 / 60, g.time); out[key + '_tracksT0'] = grab(); WP.z = z0;
        const m = road.pose(sp.s + 6, tC - halfTrack, {}); lookAt(m.x + 0.01, tr.y(sp.s) + 9, m.z, m.x, tr.y(sp.s), m.z, 50); R.render(1 / 60, g.time); out[key + '_top'] = grab();
      }
      restoreCam(c);
    }
    if (hit >= 0 && wmax > 0.01) { exitF = frames; exitS = g.veh.hintS; }   // the last frame any tire touched water: the prints start there
    if (O.shots && hit >= 0 && exitF >= 0 && !afterX && frames - exitF === 48) {   // 0.8 s dry: the prints / wet skid traces after the puddle
      afterX = true; const c = saveCam(), lw = tC - halfTrack, a = road.pose(exitS - 1, lw - 2.4, {}), b = road.pose(exitS + 9, lw + 0.4, {});
      lookAt(a.x, tr.y(exitS) + 1.5, a.z, b.x, tr.y(exitS + 9), b.z, 50); R.render(1 / 60, g.time); out[key + '_after'] = grab();
      const m = road.pose(exitS + 5, tC, {}); lookAt(m.x + 0.01, tr.y(exitS) + 8, m.z, m.x, tr.y(exitS), m.z, 50); R.render(1 / 60, g.time); out[key + '_aftertop'] = grab();
      out[key + '_afterS'] = Math.round(exitS - road.sStart);
      if (O.debug && P.field) {   // the tracks channel read back, and the same top view with the track gain x6 (where the prints are)
        const F = P.field, rt = F.rt[F.cur], N = F.res, buf = new Uint16Array(N * N * 4); R.gl.readRenderTargetPixels(rt, 0, 0, N, N, buf);
        const h2f = (h) => { const e = (h >> 10) & 31, m = h & 1023, sg = h >> 15 ? -1 : 1; return e === 0 ? sg * m * 5.96e-8 : e === 31 ? 0 : sg * Math.pow(2, e - 15) * (1 + m / 1024); };
        let bMax = 0, bN = 0, rMin = 0, rMax = 0; for (let i = 0; i < N * N; i++) { const b = h2f(buf[i * 4 + 2]), r = h2f(buf[i * 4]); if (b > bMax) bMax = b; if (b > 0.1) bN++; if (r < rMin) rMin = r; if (r > rMax) rMax = r; }
        out[key + '_field'] = { bMax: +bMax.toFixed(3), texelsWet: bN, wetM2: +(bN * F.texel * F.texel).toFixed(2), rMin: +rMin.toFixed(3), rMax: +rMax.toFixed(3) };
        const WP = road.uniforms.uWetFieldP.value, z0 = WP.z; WP.z = 6; R.render(1 / 60, g.time); out[key + '_aftertopX6'] = grab(); WP.z = z0;
      }
      restoreCam(c);
    }
    if (hit >= 0 && tHit > O.log) break;
  }
  g.input.update = orig;
  out[key] = { hit: hit >= 0, maxSpray, msPerStep: +(ms / Math.max(1, mfr)).toFixed(2), cols: 't kmh water[4] wet[4] grip[4] film[4] beta', log };
  console.log('[water]', key, 'hit', hit >= 0, 'maxSpray', maxSpray, 'ms/step', (ms / mfr).toFixed(2));
}
// ---- [perf] GPU ms of a frame with the water on and off, interleaved frame by frame, driving through the first puddle at 60
if (O.perf && P) {
  const gl = R.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2');
  if (ext) {
    const sp = spots[0], V = 60 / 3.6, tC = sp.t + halfTrack, rows = [];
    for (let rep = 0; rep < 3; rep++) {
      const p0 = road.pose(sp.s - 12, tC, {}); g.veh.reset(p0.x, p0.z, p0.h, V); g.veh.hintS = sp.s - 12; g.cam.init = false; step(8);
      for (let i = 0; i < 48; i++) {
        const on = ((i >> 1) + rep) % 2 === 0;   // in pairs: the probe / mirror refresh every other frame lands evenly on both P.on = on; P.spray.mesh.visible = on; P.mist.mesh.visible = on;
        const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); const t0 = performance.now(); g.step(1 / 60); const cpu = performance.now() - t0; ctx.endQuery(ext.TIME_ELAPSED_EXT);
        rows.push({ q, on, cpu, live: P.spray.live + P.mist.live });
      }
    }
    P.on = true; P.spray.mesh.visible = true; P.mist.mesh.visible = true;
    ctx.flush(); const t0 = performance.now();
    while (rows.some((r) => r.ms === undefined) && performance.now() - t0 < 15000) { await new Promise((r) => setTimeout(r, 5)); for (const r of rows) if (r.ms === undefined && ctx.getQueryParameter(r.q, ctx.QUERY_RESULT_AVAILABLE)) r.ms = ctx.getQueryParameter(r.q, ctx.QUERY_RESULT) / 1e6; }
    const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? +b[b.length >> 1].toFixed(3) : null; };
    const A = rows.filter((r) => r.on && r.ms !== undefined), B = rows.filter((r) => !r.on && r.ms !== undefined);
    out.perf = { tier: R.qualityName, gpuOn: med(A.map((r) => r.ms)), gpuOff: med(B.map((r) => r.ms)), cpuOn: med(A.map((r) => r.cpu)), cpuOff: med(B.map((r) => r.cpu)), liveMax: Math.max(...rows.map((r) => r.live)), n: A.length + B.length };
    console.log('[water] perf', JSON.stringify(out.perf));
  } else out.perf = 'no timer';
}
return out;

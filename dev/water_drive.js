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
  let hit = -1, tHit = 0, frames = 0, shot = false, after = false, maxSpray = 0, ms = 0, mfr = 0;
  const orig = g.input.update;
  g.input.update = function () {
    const v = g.veh, s = v.hintS, look = 8 + v.speed * 0.5, q = road.pose(s + look, tC, {});
    const want = Math.atan2(q.x - v.x, q.z - v.z), e = Math.atan2(Math.sin(want - v.h), Math.cos(want - v.h)), st2 = this.state;
    st2.steer = Math.max(-1, Math.min(1, -e * 2.2)); st2.throttle = v.speed < V ? 1 : 0.12; st2.brake = v.speed > V + 3 ? 0.4 : 0; st2.handbrake = 0;
    if (drift) {   // a drift held through the water: flick in ~1.2 s before it, then throttle and countersteer
      const d = sp.s - s, tt = d / Math.max(V, 1);
      if (tt < 1.5 && tt > 1.15) { st2.steer = -1; st2.handbrake = 1; st2.throttle = 0.6; }
      else if (tt <= 1.15 && tt > -1.0) { st2.throttle = 0.85; st2.steer = Math.max(-1, Math.min(1, (v.beta || 0) * 1.6 - e * 0.8)); }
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
    if (O.shots && hit >= 0 && !shot && frames - hit >= (kmh > 70 ? 4 : 6)) {
      shot = true; R.render(1 / 60, g.time); out[key + '_chase'] = grab();
      const v = g.veh, c = saveCam(), sh = Math.sin(v.h), ch = Math.cos(v.h), wx = g._wx[2], wz = g._wz[2], wy = g._wy ? g._wy[2] : v.y;
      // low view from the left rear quarter, at the rear left wheel (the splash comes out toward the lens)
      lookAt(wx + ch * 4.2 - sh * 3.2, wy + 0.75, wz - sh * 4.2 - ch * 3.2, wx - sh * 0.6, wy + 0.3, wz - ch * 0.6, 50);
      R.render(1 / 60, g.time); out[key + '_side'] = grab(); restoreCam(c);
    }
    if (O.shots && hit >= 0 && !after && !drift && tHit > 1.6) {   // the wet tracks: from above the puddle's exit, looking along them
      after = true; const c = saveCam(), a = road.pose(sp.s + 2, tC - 3.5, {}), b = road.pose(sp.s + 12, tC - halfTrack, {});
      lookAt(a.x, tr.y(sp.s) + 2.2, a.z, b.x, tr.y(sp.s), b.z, 50); R.render(1 / 60, g.time); out[key + '_tracks'] = grab(); restoreCam(c);
    }
    if (hit >= 0 && tHit > O.log) break;
  }
  g.input.update = orig;
  out[key] = { hit: hit >= 0, maxSpray, msPerStep: +(ms / Math.max(1, mfr)).toFixed(2), cols: 't kmh water[4] wet[4] grip[4] film[4] beta', log };
  console.log('[water]', key, 'hit', hit >= 0, 'maxSpray', maxSpray, 'ms/step', (ms / mfr).toFixed(2));
}
return out;

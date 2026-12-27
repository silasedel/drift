const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
const L = g.level, r = L.road, T = L.terrain, tr = L.track, v = g.veh, len = (r.loop ? r.lapLength : r.sFinish - r.sStart);
const wot = g.watchOffTrack; g.watchOffTrack = function () {}; const rs = g.respawnToTrack; g.respawnToTrack = () => {};
g.renderer.render = () => {}; const vs = v.step.bind(v), sf = r.surface.bind(r);
let cur = {}, cause = null; const snags = []; const oc = v.contact.bind(v); v.contact = function (px, pz, nx, nz, pen, e, f) { const b = Math.hypot(v.vx, v.vz), dv = oc(px, pz, nx, nz, pen, e, f); cur.loss = (cur.loss || 0) + (b - Math.hypot(v.vx, v.vz)); cur.n = (cur.n || 0) + 1; if (dv > (cur.dv || 0)) { cur.dv = dv; cur.f = f; } if (dv > 2.5) { const sn = tr.heading ? tr.heading(v.s ?? v.hintS) : 0, along = Math.abs(nx * Math.sin(sn) + nz * Math.cos(sn)); if (along > 0.6 && snags.length < 60) snags.push([Math.round((v.s ?? v.hintS) - r.sStart), +(v.t || 0).toFixed(1), +tr.val('rw', v.hintS).toFixed(1), +dv.toFixed(1), +along.toFixed(2), f === 0.35 ? 'terrain' : f === undefined ? 'solid' : 'rail', +px.toFixed(1), +pz.toFixed(1)]); } return dv; };
const hh = v.hardHit.bind(v); v.hardHit = function (h) { cur.hh = (cur.hh || 0) + 1; if (!cur.st) cur.st = (new Error().stack || '').split('\n').slice(2, 4).map((l) => l.trim().replace(/https?:\/\/[^/]*/, '').slice(0, 70)).join(' < '); return hh(h); };
let vstep = 0; v.step = function (...a) { const b = v.speed, b2 = Math.hypot(v.vx, v.vz); const q = vs(...a); cur.phys = (cur.phys || 0) + b2 - Math.hypot(v.vx, v.vz); return q; };
const oi = g.input.update, st0 = g.input.state; g.input.update = function () { const s = this.state; s.steer = 0; s.throttle = cur.thr || 0; s.brake = 0; s.handbrake = 0; s.clutch = false; s.pause = s.reset = s.camera = false; return s; };
const out = []; const t0 = performance.now(), S = {}; let runs = 0, traces = [];
const NS = 14;
for (let k = 0; k < NS; k++) for (const side of [-1, 1]) for (const [deg, kmh] of [[14, 110], [35, 80], [70, 45]]) {
  if (performance.now() - t0 > 40000) break;
  const s = r.sStart + len * (k + 0.5) / NS, rw = tr.val('rw', s), p = r.pose(s, side * (rw - 1.6), {});
  const h = p.h - side * deg / 57.3; cur = { thr: 0.35 }; v.reset(p.x, p.z, h, kmh / 3.6); v.hintS = p.s ?? s; g._sw && (g._sw.ok = false); if (g.run) { g.run.roll = null; g.run.offT = 0; g.run.fall = null; g.run.sink = null; } g._air = null;
  const sp = () => Math.hypot(v.vx, v.vz); let prev = sp(), py = null, pvy = 0, maxOff = 0, spikes = [], jerk = 0, jumps = 0, minS = 99, minT = 0, yaw = 0, tum = 0, sunk = 0, tr0 = null; const ring = []; runs++;
  for (let i = 0; i < 150; i++) {
    const thr = cur.thr; cur = { thr }; g.step(1 / 60);
    const d = prev - sp(); prev = sp(); maxOff = Math.max(maxOff, Math.abs(v.t || 0) - rw);
    if (d > 3) spikes.push([i, +d.toFixed(1), cur.hh && !(cur.dv > 0) ? 'guard' : cur.dv > 0 ? (cur.f === 0.6 || cur.f === 0.35 ? 'terrain' : cur.f === undefined ? 'solid' : 'rail') : 'other', +(cur.dv || 0).toFixed(1), +(cur.loss || 0).toFixed(1), +(cur.phys || 0).toFixed(1), cur.hh || 0, cur.st || '']);
    { const A = g._air || {}, R = (g.run && g.run.roll) || {}; ring.push([i, +(v.speed || 0).toFixed(1), +(v.vlat || 0).toFixed(1), +(A.y ?? v.y ?? 0).toFixed(2), +(A.vy || 0).toFixed(1), +(A.pa || 0).toFixed(2), A.on ? 1 : 0, +(R.phi || 0).toFixed(2), +(R.bg || 0).toFixed(2), +(R.tripHit || 0).toFixed(1), v.surf[0], +(cur.dv || 0).toFixed(1)]); if (ring.length > 14) ring.shift(); if (R.tumble && !tum) { tum = 1; tr0 = ring.slice(); } if (R.tumble) tum = 1; }
    const y = v.y ?? 0; if (py !== null) { const vy = (y - py) * 60; if (i > 2 && Math.abs(vy - pvy) > 3.0) jumps++; pvy = vy; } py = y;
    sf(v.x, v.z, v.hintS, S); if (y < S.y - 0.35) sunk++;
    if (Math.abs(v.r) > yaw) yaw = Math.abs(v.r);
    if (v.speed < minS) { minS = v.speed; minT = i; }
  }
  out.push({ k, side, deg, kmh, off: +maxOff.toFixed(1), end: +(sp() * 3.6).toFixed(0), spikes, jumps, tr0, yaw: +yaw.toFixed(1), tum, sunk, surf: v.surf[0], s: Math.round(s - r.sStart) });
}
g.watchOffTrack = wot; g.respawnToTrack = rs;
const sum = { runs, secs: Math.round((performance.now() - t0) / 1000) }; for (const c of ['guard', 'terrain', 'solid', 'rail', 'other']) { const a = out.flatMap((o) => o.spikes.filter((q) => q[2] === c).map((q) => q[1])); sum[c] = [a.length, a.length ? Math.max(...a) : 0]; }
sum.dead = out.filter((o) => o.end < 5 && o.kmh > 60).length; sum.jumps = out.reduce((a, o) => a + o.jumps, 0); sum.jumpRuns = out.filter((o) => o.jumps).length; sum.tum = out.filter((o) => o.tum).length; sum.sunk = out.filter((o) => o.sunk > 3).length; sum.spin = out.filter((o) => o.yaw > 5).length; sum.leftRoad = out.filter((o) => o.off > 3).length;
const worst = out.filter((o) => o.spikes.length || o.jumps > 2 || o.sunk > 3).sort((a, b) => Math.max(0, ...b.spikes.map((q) => q[1])) - Math.max(0, ...a.spikes.map((q) => q[1]))).slice(0, 9);
return { sum, snags, worst, tumbles: out.filter((o) => o.tr0).slice(0, 14).map((o) => ({ s: o.s, side: o.side, deg: o.deg, kmh: o.kmh, off: o.off, tr0: o.tr0 })) };

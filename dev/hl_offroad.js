// [hlpolish] page script for dev/highland_run.mjs (any map): off-road behaviour, measured on the map's own ground.
//   park:  the car set down at rest on the verge-side ground at spots along the course (8 m and 16 m off each edge), no input,
//          4 s: how far and how fast it rolls, against the ground's slope there
//   coast: rolling off the road onto that ground at 60 km/h, no input, 2 s: the speed lost
//   climb: full throttle from rest pointed straight up the slope, 4 s: the speed reached and the metres climbed
// Prints a table (one row per spot); returns it as JSON. Respawn-off-road is disabled while measuring.
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
const L = g.level, r = L.road, T = L.terrain, tr = L.track, v = g.veh, len = r.sFinish - r.sStart, out = [];
const { MAPS } = await import('/src/drift/maps.js'); const def = MAPS[g.mapId] || {}; const ro = def.respawnOff; def.respawnOff = { far: 1e9, time: 1e9 }; const wot = g.watchOffTrack; g.watchOffTrack = () => {};   // (no respawn while measuring)
const slopeAt = (x, z) => { const e = 2, hx = (T.height(x + e, z) - T.height(x - e, z)) / (2 * e), hz = (T.height(x, z + e) - T.height(x, z - e)) / (2 * e); return { gx: hx, gz: hz, deg: Math.atan(Math.hypot(hx, hz)) * 57.3 }; };
const place = (x, z, h, spd) => { v.reset(x, z, h, spd); v.hintS = tr.project(x, z, -1, {}).s; g.cam.init = false; };
const steps = (n, fn) => { const orig = g.input.update; g.input.update = function () { const st = this.state, o = fn ? fn() : {}; st.steer = 0; st.throttle = o.throttle || 0; st.brake = 0; st.handbrake = 0; st.clutch = false; st.pause = st.camera = st.reset = st.shiftUp = st.shiftDown = false; return st; }; let jumps = 0, px = v.x, pz = v.z; for (let i = 0; i < n; i++) { g.step(1 / 60); if (Math.hypot(v.x - px, v.z - pz) > 1.5) jumps++; px = v.x; pz = v.z; } g.input.update = orig; return jumps; };
for (const f of [0.1, 0.25, 0.4, 0.55, 0.7, 0.85]) for (const side of [-1, 1]) for (const off of [8, 16]) {
  const s = r.sStart + len * f, rw = tr.val('rw', s), p = r.pose(s, side * (rw + off), {}), sl = slopeAt(p.x, p.z);
  if (!Number.isFinite(T.height(p.x, p.z)) || (tr.lochY !== undefined && T.height(p.x, p.z) < tr.lochY + 0.5)) continue;   // (not in the loch)
  const up = Math.atan2(sl.gx, sl.gz);   // heading straight up the slope (heading: atan2(dx, dz))
  // park
  place(p.x, p.z, p.h, 0); const j1 = steps(240); const d = Math.hypot(v.x - p.x, v.z - p.z), sp = v.speed;
  // coast onto it from the road at 60 km/h
  const q = r.pose(s, side * (rw - 1), {}); place(q.x, q.z, q.h + side * 0.5, 16.7); steps(30); const v0 = v.speed; const j2 = steps(120); const coast = v0 - v.speed, coastT = Math.abs(v.t || 0);
  // climb
  place(p.x, p.z, up, 0); const y0 = T.height(p.x, p.z); const j3 = steps(240, () => ({ throttle: 1 })); const climbV = v.speed, dy = T.height(v.x, v.z) - y0;
  out.push({ f, side, off, slope: +sl.deg.toFixed(1), park_m: +d.toFixed(2), park_v: +sp.toFixed(2), coast_lost: +coast.toFixed(2), climb_v: +climbV.toFixed(1), climb_dy: +dy.toFixed(1), surf: v.surf[0], coastT: +coastT.toFixed(1), resets: j1 + j2 + j3 });
}
def.respawnOff = ro; g.watchOffTrack = wot;
console.log('[run] ' + JSON.stringify(out));
return { rows: out };

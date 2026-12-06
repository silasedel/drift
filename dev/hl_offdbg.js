// [hlpolish] page script: throttle from rest on the road and on the verge ground, W.drive (the bot's input path), per 0.5 s
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
const L = g.level, r = L.road, tr = L.track, T = L.terrain, v = g.veh, len = r.sFinish - r.sStart, out = {};
g.watchOffTrack = () => {};   // (no respawn while measuring)
const trace = (label, x, z, h) => { v.reset(x, z, h, 0); v.hintS = tr.project(x, z, -1, {}).s; const rows = []; for (let k = 0; k < 6; k++) { const o = W.drive(0.5, () => ({ throttle: 1 })); rows.push([+v.speed.toFixed(2), +v.throttle.toFixed(2), v.gear, Math.round(v.rpm), v.surf[2], +(v.Fz ? v.Fz[2] : 0).toFixed(0)]); } out[label] = rows; };
const s = r.sStart + len * 0.55, p = r.pose(s, 0, {}); trace('road', p.x, p.z, p.h);
const q = r.pose(s, -(tr.val('rw', s) + 16), {}); trace('verge_along', q.x, q.z, q.h);
const e = 2, gx = (T.height(q.x + e, q.z) - T.height(q.x - e, q.z)) / (2 * e), gz = (T.height(q.x, q.z + e) - T.height(q.x, q.z - e)) / (2 * e);
trace('verge_up', q.x, q.z, Math.atan2(gx, gz)); trace('verge_down', q.x, q.z, Math.atan2(-gx, -gz));
out.slopeDeg = +(Math.atan(Math.hypot(gx, gz)) * 57.3).toFixed(1);
return out;

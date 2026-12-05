// [highland] Highland Pass collision and handling checks, page side (run with dev/highland_run.mjs; returns JSON):
//   walls    the car aimed into each kind of edge (a dyke, the loch wall, a bridge parapet, a guardrail on the ladder) at
//            speed and 30 deg: the outline must stop at the barrier line (max |t| of the outline <= the line + 5 cm)
//   humps    straight over each humpback bridge and crest at a few speeds: the lowest load factor (gLoad, 1 = flat road)
//            and whether the car left the ground (the vertical model's air state)
const g = window.__game, W = (await import('/dev/wave.js')).W; await W.ready(); W.play();
const lv = g.level, tr = lv.track, road = lv.road, v = g.veh, out = { walls: [], humps: [] }, c8 = new Float32Array(8), q = {};
const tag = (n) => (tr.tags || []).filter((t) => t.tag === n);
const lineAt = (sd, s) => { const i = Math.round(s / tr.ds); road.project(road.rails[sd][i * 2], road.rails[sd][i * 2 + 1], s, q); return Math.abs(q.t); };
function hit(name, s, side, kmh = 60, ang = 0.5) {
  const p = road.pose(s, side * 1.0, {});   // the heading falls turning right (track.js): aim toward the side (right = +t)
  v.reset(p.x, p.z, p.h - side * ang, kmh / 3.6); v.hintS = s; g.cam.init = false;
  let maxT = 0, line = lineAt(side > 0 ? 1 : 0, s), minSpd = 1e9;
  W.drive(2.0, (i, vv) => { vv.corners(c8); for (let k = 0; k < 4; k++) { road.project(c8[k * 2], c8[k * 2 + 1], vv.hintS, q); if (Math.sign(q.t) === side) maxT = Math.max(maxT, Math.abs(q.t) - lineAt(side > 0 ? 1 : 0, q.s)); } minSpd = Math.min(minSpd, vv.speed); return { throttle: 0.3 }; });
  out.walls.push({ name, s: Math.round(s - road.sStart), side, past: +maxT.toFixed(2), ok: maxT < 0.06, kmhEnd: Math.round(v.speed * 3.6), line: +line.toFixed(2) });
}
const humps = tag('hump'), ladder = tag('ladder'), loch = tag('loch');
if (humps[0]) { hit('dyke L before Allt', humps[0].s0 - 60, -1); hit('dyke R after Allt', humps[0].s1 + 60, 1); hit('Allt parapet L', (humps[0].s0 + humps[0].s1) / 2, -1, 50); hit('Allt parapet R', (humps[0].s0 + humps[0].s1) / 2, 1, 50); hit('Allt wing R', humps[0].s0 - 5, 1, 50); }
if (humps[1]) { hit('Drovers parapet L', (humps[1].s0 + humps[1].s1) / 2, -1, 50); hit('Drovers parapet R', (humps[1].s0 + humps[1].s1) / 2, 1, 50); hit('Drovers wing L', humps[1].s1 + 6, -1, 50); }
if (loch[0]) { hit('loch wall', loch[0].s0 + 300, 1, 80); hit('loch wall fast', loch[0].s0 + 700, 1, 110, 0.35); }
if (ladder[1]) { hit('ladder rail', ladder[1].s1 + 40, 1, 60); hit('ladder rail L', ladder[1].s1 + 40, -1, 60); }
ladder.forEach((L, k) => { for (const f of [0.25, 0.5, 0.75]) for (const sd of [-1, 1]) { const s = L.s0 + (L.s1 - L.s0) * f; hit('hairpin ' + (k + 1) + ' ' + f + (sd > 0 ? ' R' : ' L'), s, sd, 55, 0.5); hit('hairpin ' + (k + 1) + ' ' + f + (sd > 0 ? ' R' : ' L') + ' 70deg', s, sd, 45, 1.2); } });
// over the humps and crests, straight down the middle at a held speed
for (const g2 of [...humps, ...tag('crest')]) for (const kmh of [50, 70, 90, 110]) {
  const s0 = g2.s0 - 30, p = road.pose(s0, 0, {}); v.reset(p.x, p.z, p.h, kmh / 3.6); v.hintS = s0; g.cam.init = false;
  let minG = 9, maxG = 0, air = 0;
  W.drive(((g2.s1 - g2.s0) + 60) / (kmh / 3.6), (i, vv) => { const ge = i < 40 ? 1 : (vv.gLoad ?? 1); minG = Math.min(minG, ge); maxG = Math.max(maxG, ge); if (g._air && g._air.on) air++; const e = kmh / 3.6 - vv.speed; return { throttle: e > 0 ? Math.min(1, e * 0.5) : 0, brake: e < -1 ? 0.2 : 0, steer: 0 }; });
  out.humps.push({ name: g2.seg.name || g2.tag, kmh, minG: +minG.toFixed(2), maxG: +maxG.toFixed(2), airFrames: air });
}
return out;

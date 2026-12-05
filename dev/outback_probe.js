// [outback] quick probe: state, terrain heights along the lap, one still (node dev/run_page.mjs outback dev/outback_probe.js 5186)
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; W.play();
const tr = g.level.track, T = g.level.terrain, r = g.level.road, o = { state: g.state, map: g.mapId, lap: tr.lapLength, pts: [] };
for (let s = 0; s < tr.lapLength; s += 400) { const S = r.sStart + s; o.pts.push([s, +tr.y(S).toFixed(1), +T.height(tr.x(S), tr.z(S)).toFixed(1), +r.ro[Math.round(S / tr.ds)].toFixed(1)]); }
try { const res = await fetch('/__shot?name=ob_probe', { method: 'POST', body: 'data:image/jpeg;base64,AAAA' }); o.post = res.status; } catch (e) { o.postErr = String(e); }
return o;

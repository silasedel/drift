// [outback] quick probe: terrain profiles across the mountain (node dev/run_page.mjs outback dev/outback_probe.js 5186)
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; W.play();
const tr = g.level.track, T = g.level.terrain, r = g.level.road, o = { state: g.state, lap: tr.lapLength, bounds: tr.bounds, prof: {} };
const line = (name, s1, t1, s2, t2, n = 24) => {
  const a = r.pose(r.sStart + s1, t1, {}), b = r.pose(r.sStart + s2, t2, {}), out = [];
  for (let k = 0; k <= n; k++) { const f = k / n, x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f; out.push(Math.round(T.height(x, z))); }
  o.prof[name] = { from: [Math.round(a.x), Math.round(a.z)], to: [Math.round(b.x), Math.round(b.z)], y0: Math.round(tr.y(r.sStart + s1)), y1: Math.round(tr.y(r.sStart + s2)), h: out.join(' ') };
};
line('top->pit', 2380, 0, 400, 0); line('notch->desc', 1900, 0, 3700, 0); line('pit->south', 400, 0, 400, -600); line('top->north', 2380, 0, 2380, 500);
return o;

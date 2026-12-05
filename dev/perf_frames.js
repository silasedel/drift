// [perf] Which frames are the slow ones? For dev/render_bench.mjs --script (body of an async function, MAP = map id).
// At the loaded tier, the car rolling at 22 m/s from five course points, every frame GPU-timed and tagged with what it drew
// besides the main view: probe faces (reflect.stats.probeFaces), the wet-road mirror (stats.planar), a far-sun shadow
// re-render (level.farRenders went up); probe frames split by the cube face drawn (0..5 = +x -x +y -y +z -z), with the
// frame's draw calls and triangles. Returns GPU median / p90 / count per frame kind, so the p90 spikes get a cause.
const BYFACE = true, g = window.__game, R = g.renderer, gl = R.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'), L = g.level, W = (await import('/dev/wave.js')).W;
if (!ext) return { error: 'no timer' };
R.drs.on = false; R.pipe.autoTimer = false; R.pipe.setScale(1);
const len = L.road.sFinish - L.road.sStart, rows = [];
const wait = async (qs) => { const t0 = performance.now(); while (qs.some((q) => q.ms === undefined) && performance.now() - t0 < 15000) { await new Promise((r) => setTimeout(r, 5)); for (const q of qs) if (q.ms === undefined && ctx.getQueryParameter(q.q, ctx.QUERY_RESULT_AVAILABLE)) { q.ms = ctx.getQueryParameter(q.q, ctx.QUERY_RESULT) / 1e6; ctx.deleteQuery(q.q); } } };
W.at(len * 0.1, 0, 22); W.step(20); if (g.warmShaders) await g.warmShaders();
for (const f of [0.1, 0.3, 0.5, 0.7, 0.9]) {
  W.at(len * f, 0, 22); W.step(6);
  const qs = [];
  for (let i = 0; i < 24; i++) {
    const fr0 = L.farRenders || 0, q = ctx.createQuery();
    gl.info.autoReset = false; gl.info.reset();
    ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); g.step(1 / 60); ctx.endQuery(ext.TIME_ELAPSED_EXT);
    const calls = gl.info.render.calls, ktris = Math.round(gl.info.render.triangles / 1000); gl.info.autoReset = true;
    const st = g.reflect.stats || {}, face = st.probeFaces === 1 ? (g.reflect.face + 5) % 6 : -1;
    qs.push({ q, calls, ktris, face, kind: (st.probeFaces ? 'probe' + (BYFACE && face >= 0 ? face : '') : '') + (st.planar ? '+mirror' : '') + ((L.farRenders || 0) > fr0 ? '+far' : '') || 'plain' });
  }
  ctx.flush(); await wait(qs); rows.push(...qs);
}
const pct = (a, p) => { const b = a.slice().sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * p))].toFixed(2) : null; };
const by = {}; for (const r of rows) if (r.ms !== undefined) (by[r.kind] = by[r.kind] || []).push(r.ms);
const out = { tier: R.qualityName, all: [pct(rows.map((r) => r.ms).filter((x) => x !== undefined), 0.5), pct(rows.map((r) => r.ms).filter((x) => x !== undefined), 0.9)], kinds: {} };
const cl = {}; for (const r of rows) (cl[r.kind] = cl[r.kind] || []).push([r.calls, r.ktris]);
for (const k in by) out.kinds[k] = { n: by[k].length, p50: pct(by[k], 0.5), p90: pct(by[k], 0.9), calls: pct(cl[k].map((x) => x[0]), 0.5), ktris: pct(cl[k].map((x) => x[1]), 0.5) };
out.calib = await R.pipe.calibrate(6);
return out;

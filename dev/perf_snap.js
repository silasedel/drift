// [perf] For comparing two page loads (render_bench --script, e.g. once with --q nomerge and once without): GPU p50 / p90
// and draw calls per frame at 5 course points (12 timed frames each, the car rolling), the main view's draw calls alone,
// and stills at 22 % and 58 % of the course (images s0, s1) to diff the look. The calibration pass is reported too.
const g = window.__game, R = g.renderer, gl = R.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'), L = g.level, W = (await import('/dev/wave.js')).W;
R.drs.on = false; R.pipe.autoTimer = false; R.pipe.setScale(1);
const len = L.road.sFinish - L.road.sStart, gpu = [], calls = [], mainCalls = [];
const orig = gl.renderBufferDirect; let mc = 0;
gl.renderBufferDirect = function () { if (gl.getRenderTarget() === (R.pipe.targets || {}).scene) mc++; return orig.apply(this, arguments); };
const wait = async (qs) => { const t0 = performance.now(); while (qs.some((q) => q.ms === undefined) && performance.now() - t0 < 15000) { await new Promise((r) => setTimeout(r, 5)); for (const q of qs) if (q.ms === undefined && ctx.getQueryParameter(q.q, ctx.QUERY_RESULT_AVAILABLE)) { q.ms = ctx.getQueryParameter(q.q, ctx.QUERY_RESULT) / 1e6; ctx.deleteQuery(q.q); } } };
try {
  W.at(len * 0.15, 0, 20); W.step(20); if (g.warmShaders) await g.warmShaders();
  for (let round = 0; round < 2; round++) for (const f of [0.15, 0.35, 0.55, 0.75, 0.95]) {
    W.at(len * f, 0, 20); W.step(20); const qs = [];
    for (let i = 0; i < 12; i++) { mc = 0; gl.info.autoReset = false; gl.info.reset(); const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); g.step(1 / 60); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push({ q }); calls.push(gl.info.render.calls); mainCalls.push(mc); gl.info.autoReset = true; }
    ctx.flush(); await wait(qs); for (const q of qs) if (q.ms !== undefined) gpu.push(q.ms);
  }
} finally { gl.renderBufferDirect = orig; }
const images = {};
for (const [i, f] of [[0, 0.22], [1, 0.58]]) {
  W.at(len * f, 0, 18); W.step(40); R.render(0.016, g.time);
  const src = gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); images['s' + i] = c.toDataURL('image/jpeg', 0.92);
}
const pct = (a, p = 0.5) => { const b = a.slice().sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * p))].toFixed(2) : null; };
return { images, tier: R.qualityName, gpu: pct(gpu), gpuP90: pct(gpu, 0.9), calls: pct(calls), callsP90: pct(calls, 0.9), main: pct(mainCalls), mainP90: pct(mainCalls, 0.9), calib: await R.pipe.calibrate(6), ringMerge: L.ringMerge || null };

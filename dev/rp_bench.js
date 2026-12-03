// Rendering agent: repeatable GPU benchmark. Load a map with ?dev, then in the page:
//   const W = (await import('/dev/wave.js')).W; await W.ready();
//   const B = await import('/dev/rp_bench.js'); return await B.bench({ tiers: ['low', 'medium', 'high', 'ultra'] });
// Fixed path: the car is parked at five points along the course (10 / 30 / 50 / 70 / 90 %), chase camera, and `frames`
// full game frames (reflections, shadows, post) are timed at each with EXT_disjoint_timer_query_webgl2 (GPU time of the
// whole frame) and performance.now() (CPU time to submit it). Reported per tier: median and 90th-percentile GPU ms,
// CPU ms, render size, draw calls, triangles.
// `calib` is the GPU time of a fixed workload (pipe.calibrate(): 48 dependent texture reads per pixel at 1024x1024),
// measured before and after: it says how fast the GPU is running for this tab right now. A hidden tab or a GPU shared
// with other work shows a larger calib; `units` = frame ms / calib ms is the load-independent number to compare runs.
export async function bench({ tiers = ['high'], frames = 14, points = [0.1, 0.3, 0.5, 0.7, 0.9], pixelRatio = null } = {}) {
  const g = window.__game, R = g.renderer, gl = R.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'), W = (await import('/dev/wave.js')).W;
  if (!ext) return { error: 'no EXT_disjoint_timer_query_webgl2' };
  const road = g.level.road, len = road.sFinish - road.sStart, drs = R.drs.on, tier0 = R.qualityName, timer = R.pipe.autoTimer;
  R.drs.on = false; R.pipe.autoTimer = false; R.pipe.setScale(1);
  const wait = async (qs) => { const out = []; for (let n = 0; n < 200 && qs.length; n++) { await new Promise((r) => setTimeout(r, 20)); for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { out.push(ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6); ctx.deleteQuery(qs[i]); qs.splice(i, 1); } } return out; };
  const med = (a, p = 0.5) => { const b = a.slice().sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * p))].toFixed(2) : null; };
  const res = { map: g.mapId, visibility: document.visibilityState, dpr: devicePixelRatio, tiers: {} };
  const pr0 = {};
  for (const tier of tiers) {
    const { QUALITY } = await import('/src/core/renderer.js');
    if (pixelRatio) { pr0[tier] = R.q.pixelRatio; }
    R.applyQuality(tier); if (pixelRatio) { R.q.pixelRatio = pixelRatio; R.resize(); }
    g.level.setupShadows(R.q);
    const c0 = await R.pipe.calibrate(5);
    const gpu = [], cpu = []; let calls = 0, tris = 0;
    for (const f of points) {
      W.at(len * f); W.step(6);
      const qs = [];
      for (let i = 0; i < frames; i++) { const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); const t0 = performance.now(); g.step(1 / 60); cpu.push(performance.now() - t0); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); }
      ctx.flush(); gpu.push(...await wait(qs));
      gl.info.autoReset = false; gl.info.reset(); g.step(1 / 60); calls = Math.max(calls, gl.info.render.calls); tris = Math.max(tris, gl.info.render.triangles); gl.info.autoReset = true;
    }
    const c1 = await R.pipe.calibrate(5), calib = c0 && c1 ? +((c0 + c1) / 2).toFixed(3) : c0 || c1;
    res.tiers[tier] = { size: [g.canvas.width, g.canvas.height], gpuMs: med(gpu), gpuP90: med(gpu, 0.9), cpuMs: med(cpu), calls, tris, calib, units: calib ? +(med(gpu) / calib).toFixed(2) : null, taa: !!R.q.photo.taa };
    if (pixelRatio) R.q.pixelRatio = pr0[tier];
  }
  R.applyQuality(tier0); g.level.setupShadows(R.q); R.drs.on = drs; R.pipe.autoTimer = timer;
  return res;
}

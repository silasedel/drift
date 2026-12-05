// [outback] GPU cost per frame at the laptop tiers, at a few spots round the lap (node dev/run_page.mjs outback dev/outback_perf.js 5186)
// Reports draw calls, triangles and the median GPU ms (renderer GPU timer) with dynamic resolution off. Numbers are noisy when other
// agents share the GPU: compare tiers and spots within one run.
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; W.play();
const R = g.renderer, info = R.gl.info, out = {};
const meas = async () => {
  const drs = R.drs && R.drs.on; if (R.drs) R.drs.on = false;
  for (let i = 0; i < 30; i++) R.render(1 / 60, g.time);
  info.autoReset = false; info.reset(); R.render(1 / 60, g.time); const o = { calls: info.render.calls, tris: info.render.triangles }; info.autoReset = true;
  const gs = []; for (let k = 0; k < 7; k++) { for (let i = 0; i < 16; i++) R.render(1 / 60, g.time); await new Promise((r) => setTimeout(r, 60)); gs.push(+((R.pipe && R.pipe.gpuMs) || 0).toFixed(2)); }
  if (R.drs) R.drs.on = drs; gs.sort((a, b) => a - b); o.gpuMs = gs[3]; return o;
};
for (const tier of ['medium', 'mhigh', 'high']) {
  g.applyTier(tier); out[tier] = {};
  for (const s of [150, 900, 1750, 2400, 3000, 4200]) { W.at(s, 0, 20); W.drive(0.5, () => ({ throttle: 0.3 })); out[tier][s] = await meas(); }
}
return out;

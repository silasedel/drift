// [bgv2] page script for dev/highland_run.mjs: GPU ms of the Highland additions (moor cards, herds, castle, far ranges),
// measured A/B by hiding each group, interleaved several rounds so a shared GPU's drift cancels. Chase views on the moor
// and at the loch. Quality from the run's URL (?q=...) or mhigh.
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
const R = g.renderer, L = g.level; R.applyQuality(new URLSearchParams(location.search).get('q') || 'mhigh'); if (R.drs) R.drs.on = false;
const groups = { moor: /^highland:moor-/, herds: /^highland:hl_/, castle: /^highland:donan/, ranges: /^far:mountains/ };
const objs = {}; for (const [k, re] of Object.entries(groups)) { objs[k] = []; L.root.traverse((o) => { if (re.test(o.name)) objs[k].push(o); }); }
const ctx = R.gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'); if (R.pipe) R.pipe.autoTimer = false;
const gpu = async () => {   // median of 12 frames timed with EXT_disjoint_timer_query_webgl2
  const qs = []; for (let i = 0; i < 4; i++) R.render(1 / 60, g.time);
  for (let i = 0; i < 12; i++) { const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); R.render(1 / 60, g.time); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); }
  ctx.flush(); const t0 = performance.now(), ms = [];
  for (const q of qs) { while (!ctx.getQueryParameter(q, ctx.QUERY_RESULT_AVAILABLE) && performance.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 5)); if (ctx.getQueryParameter(q, ctx.QUERY_RESULT_AVAILABLE)) ms.push(ctx.getQueryParameter(q, ctx.QUERY_RESULT) / 1e6); ctx.deleteQuery(q); }
  ms.sort((a, b) => a - b); return ms.length ? ms[ms.length >> 1] : 0; };
const out = { counts: Object.fromEntries(Object.entries(objs).map(([k, v]) => [k, v.length])) };
const len = L.road.sFinish - L.road.sStart;
for (const f of [0.3, 0.85]) {
  W.at(len * f, 0.5, 0); for (let i = 0; i < 30; i++) R.render(1 / 60, g.time);
  const acc = {}; for (const k of ['all', ...Object.keys(groups)]) acc[k] = [];
  for (let round = 0; round < 4; round++) {
    acc.all.push(await gpu());
    for (const k of Object.keys(groups)) { objs[k].forEach((o) => (o.visible = false)); acc[k].push(await gpu()); objs[k].forEach((o) => (o.visible = true)); }
  }
  const med = (a) => { const b = a.slice().sort((x, y) => x - y); return +((b[1] + b[2]) / 2).toFixed(2); };
  out['at' + Math.round(f * 100)] = Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, k === 'all' ? med(v) : +(med(acc.all) - med(v)).toFixed(2)]));
}
out.q = R.qualityName;
return out;

// [perf] Experiment (render_bench --script): what does frustum culling of the instanced meshes that have it switched off
// (frustumCulled = false) save? A = as built; B = every visible InstancedMesh with frustumCulled false gets its instance
// bounding sphere (three computes it over all instances) and frustumCulled true, so each camera (main view, probe faces,
// mirror, the shadow cameras) skips the sets entirely outside it. Alternating rounds at the same course points, GPU timer
// queries per frame, draw calls per frame. Returns { flipped, byName, A: {gpu, calls, ktris}, B: {...} }.
const g = window.__game, R = g.renderer, gl = R.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'), L = g.level, W = (await import('/dev/wave.js')).W;
R.drs.on = false; R.pipe.autoTimer = false; R.pipe.setScale(1);
const list = []; g.scene.traverse((o) => { if (o.isInstancedMesh && o.frustumCulled === false && !o.isSkinnedMesh) list.push(o); });
const byName = {}; for (const o of list) { const k = (o.name || (o.parent && o.parent.name) || '?').replace(/[0-9]+$/, ''); byName[k] = (byName[k] || 0) + 1; }
const set = (on) => { for (const o of list) { o.frustumCulled = on; if (on && !o.boundingSphere) o.computeBoundingSphere(); } };
const len = L.road.sFinish - L.road.sStart, pts = [0.15, 0.4, 0.65, 0.9], res = { A: { gpu: [], calls: [], ktris: [] }, B: { gpu: [], calls: [], ktris: [] } };
const wait = async (qs) => { const t0 = performance.now(); while (qs.some((q) => q.ms === undefined) && performance.now() - t0 < 15000) { await new Promise((r) => setTimeout(r, 5)); for (const q of qs) if (q.ms === undefined && ctx.getQueryParameter(q.q, ctx.QUERY_RESULT_AVAILABLE)) { q.ms = ctx.getQueryParameter(q.q, ctx.QUERY_RESULT) / 1e6; ctx.deleteQuery(q.q); } } };
for (let round = 0; round < 4; round++) for (const v of round % 2 ? ['B', 'A'] : ['A', 'B']) {
  set(v === 'B');
  for (const f of pts) {
    W.at(len * f, 0, 22); W.step(4); const qs = [];
    for (let i = 0; i < 10; i++) { gl.info.autoReset = false; gl.info.reset(); const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); g.step(1 / 60); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push({ q }); res[v].calls.push(gl.info.render.calls); res[v].ktris.push(gl.info.render.triangles / 1000); gl.info.autoReset = true; }
    ctx.flush(); await wait(qs); for (const q of qs) if (q.ms !== undefined) res[v].gpu.push(q.ms);
  }
}
set(false);
const pct = (a, p = 0.5) => { const b = a.slice().sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * p))].toFixed(2) : null; };
const out = { tier: R.qualityName, flipped: list.length, byName };
for (const v of ['A', 'B']) out[v] = { gpu: pct(res[v].gpu), gpuP90: pct(res[v].gpu, 0.9), calls: pct(res[v].calls), ktris: Math.round(pct(res[v].ktris)) };
return out;

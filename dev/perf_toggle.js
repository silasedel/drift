// [perf] A/B of a code-level switch (render_bench --script): alternating rounds of A (old) and B (new) at the same course
// points, GPU timer query per frame, draw calls per frame. The switch per map is in SW below (A = legacy on). Points: where
// the switch matters (Sakura: course points within 60 m of a curve mirror), else 8 even points.
const g = window.__game, R = g.renderer, gl = R.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'), L = g.level, W = (await import('/dev/wave.js')).W;
R.drs.on = false; R.pipe.autoTimer = false; R.pipe.setScale(1);
const SW = {
  curveMirror: { ok: () => !!L.curveMirrors, set: (legacy) => { L.curveMirrors.legacy = legacy; } },
  // the terrain clipmap drawn after the other opaque meshes (renderOrder 1) instead of first: ground hidden under the city's
  // streets and lots fails the depth test instead of being shaded and then overdrawn
  terrainLate: { ok: () => !!(L.terrain && L.terrain.mesh), set: (legacy) => { L.terrain.mesh.renderOrder = legacy ? (L.terrain._ro0 ?? (L.terrain._ro0 = L.terrain.mesh.renderOrder)) : 1; } },
  // the wet-road mirror on a laptop tier: B = a smaller mirror target / B = a redraw every third frame
  mirrorScale: { ok: () => (R.q.photo.planar || 0) > 0, set: (legacy) => { const P = R.q.photo; P._pl0 = P._pl0 ?? P.planar; P.planar = legacy ? P._pl0 : P._pl0 * 0.7; } },
  mirrorEvery: { ok: () => (R.q.photo.planar || 0) > 0, set: (legacy) => { const P = R.q.photo; P._pe0 = P._pe0 ?? P.planarEvery; P.planarEvery = legacy ? P._pe0 : 3; } },
};
const SWN = (typeof SWITCH !== 'undefined' && SWITCH) ? SWITCH : MAP === 'city' || MAP === 'lot' || MAP === 'harbor' ? 'terrainLate' : 'curveMirror', sw = SW[SWN];
if (SWN === 'terrainLate') L.terrain._ro0 = 0;
if (!sw.ok()) return { skip: 'switch not present on this map' };
const road = L.road, tr = L.track, len = road.sFinish - road.sStart;
let pts = [];
if (L.curveMirrors) { const sp = L.curveMirrors.spots; for (let s = 20; s < len - 20 && pts.length < 8; s += 10) { const p = road.pose(road.sStart + s, 0, {}); if (sp.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 60) && (!pts.length || s - pts[pts.length - 1] * len > 250)) pts.push(s / len); } }
if (!pts.length) pts = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
const res = { A: { gpu: [], calls: [] }, B: { gpu: [], calls: [] } };
const wait = async (qs) => { const t0 = performance.now(); while (qs.some((q) => q.ms === undefined) && performance.now() - t0 < 15000) { await new Promise((r) => setTimeout(r, 5)); for (const q of qs) if (q.ms === undefined && ctx.getQueryParameter(q.q, ctx.QUERY_RESULT_AVAILABLE)) { q.ms = ctx.getQueryParameter(q.q, ctx.QUERY_RESULT) / 1e6; ctx.deleteQuery(q.q); } } };
for (let round = 0; round < 4; round++) for (const v of round % 2 ? ['B', 'A'] : ['A', 'B']) {
  sw.set(v === 'A');
  for (const f of pts) {
    W.at(len * f, 0, 18); W.step(8); const qs = [];
    for (let i = 0; i < 10; i++) { gl.info.autoReset = false; gl.info.reset(); const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); g.step(1 / 60); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push({ q }); res[v].calls.push(gl.info.render.calls); gl.info.autoReset = true; }
    ctx.flush(); await wait(qs); for (const q of qs) if (q.ms !== undefined) res[v].gpu.push(q.ms);
  }
}
// stills of A and B at two points (look for z-fighting or ground showing through)
const images = {};
for (const [i, f] of [[0, 0.22], [1, 0.58]]) for (const v of ['A', 'B']) {
  sw.set(v === 'A'); W.at(len * f, 0, 18); W.step(30); R.render(0.016, g.time);
  const src = gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); images[v + i] = c.toDataURL('image/jpeg', 0.9);
}
sw.set(false);
const pct = (a, p = 0.5) => { const b = a.slice().sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * p))].toFixed(2) : null; };
const out = { images, switch: SWN, instCulled: L.instCulled, tier: R.qualityName, points: pts.map((x) => Math.round(x * len)) };
for (const v of ['A', 'B']) out[v] = { gpu: pct(res[v].gpu), gpuP90: pct(res[v].gpu, 0.9), calls: pct(res[v].calls), callsP90: pct(res[v].calls, 0.9) };
return out;

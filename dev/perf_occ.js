// [perf] Occluder depth prepass experiment (render_bench --script): A = no prepass, B = pipe.occluders = the map's big opaque
// meshes (opaque, no alpha test, no transparency, instance-scaled radius > `minR` m, a name matching OCC_RE). Alternating
// rounds at 8 course points, GPU per frame, plus stills of A and B at 22 % and 58 % (look for z-fighting or holes).
const g = window.__game, R = g.renderer, gl = R.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'), L = g.level, W = (await import('/dev/wave.js')).W;
R.drs.on = false; R.pipe.autoTimer = false; R.pipe.setScale(1);
const re = (typeof OCC_RE !== 'undefined' && OCC_RE) || /^city2?:/, minR = (typeof OCC_MINR !== 'undefined' && OCC_MINR) || 6;
const occ = [], names = {};
L.root.updateMatrixWorld(true);
L.root.traverse((o) => {
  if (!o.isMesh || !o.visible || !re.test(o.name || '') || Array.isArray(o.material)) return;
  const m = o.material; if (m.transparent || m.alphaTest > 0 || m.depthWrite === false || m.isShaderMaterial || !m.depthTest) return;
  if (m.onBeforeCompile && /transformed\s*[-+*]?=|transformed\.[xyz]+\s*[-+*]?=|gl_Position/.test(String(m.onBeforeCompile))) return;   // moved in its vertex shader: the depth-only copy would not match
  const geo = o.geometry; if (!geo.boundingSphere) geo.computeBoundingSphere();
  let sc = 1; if (o.isInstancedMesh) { const a = o.instanceMatrix.array; let m2 = 0; for (let i = 0; i < o.count; i++) { const k = i * 16; m2 = Math.max(m2, a[k] * a[k] + a[k + 1] * a[k + 1] + a[k + 2] * a[k + 2]); } sc = Math.sqrt(m2) || 1; }
  if (geo.boundingSphere.radius * sc * o.matrixWorld.getMaxScaleOnAxis() < minR) return;
  occ.push(o); names[o.name] = (names[o.name] || 0) + 1;
});
const set = (on) => { R.pipe.occluders = on ? occ : null; };
const len = L.road.sFinish - L.road.sStart, pts = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8], res = { A: [], B: [] };
const wait = async (qs) => { const t0 = performance.now(); while (qs.some((q) => q.ms === undefined) && performance.now() - t0 < 15000) { await new Promise((r) => setTimeout(r, 5)); for (const q of qs) if (q.ms === undefined && ctx.getQueryParameter(q.q, ctx.QUERY_RESULT_AVAILABLE)) { q.ms = ctx.getQueryParameter(q.q, ctx.QUERY_RESULT) / 1e6; ctx.deleteQuery(q.q); } } };
for (let round = 0; round < 4; round++) for (const v of round % 2 ? ['B', 'A'] : ['A', 'B']) {
  set(v === 'B');
  for (const f of pts) { W.at(len * f, 0, 18); W.step(6); const qs = []; for (let i = 0; i < 10; i++) { const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); g.step(1 / 60); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push({ q }); } ctx.flush(); await wait(qs); for (const q of qs) if (q.ms !== undefined) res[v].push(q.ms); }
}
const images = {};
for (const [i, f] of [[0, 0.22], [1, 0.58]]) for (const v of ['A', 'B']) {
  set(v === 'B'); W.at(len * f, 0, 18); W.step(30); R.render(0.016, g.time);
  const src = gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); images[v + i] = c.toDataURL('image/jpeg', 0.92);
}
set(false);
const pct = (a, p = 0.5) => { const b = a.slice().sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * p))].toFixed(2) : null; };
return { images, occluders: occ.length, names, A: { gpu: pct(res.A), p90: pct(res.A, 0.9) }, B: { gpu: pct(res.B), p90: pct(res.B, 0.9) } };

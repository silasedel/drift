// [kperf] GPU cost breakdown of one map (render_bench --script): what each part of the frame costs, measured by taking it
// away. At the tier TIER (default medium, the tier's own pixel ratio) and 6 course points, alternating rounds of the full
// frame (A) and the frame without the part (B), GPU timer query per frame; the part's cost = median over points of
// (A - B). Blocks of A and B frames interleaved (A B B A) so the GPU's clock state hits both alike. Parts:
//   null         nothing (A = B: the noise floor)
//   ref          one extra calibration pass at the internal size (pipe.gpuLoad) in A: should read as its own cost
// gbLoad=N: N calibration passes every frame (keeps the GPU's clock up: on Apple GPUs a lighter frame can run at a lower
// clock, so taking work away saved less than it cost, or nothing)
//   shadow       the sun's shadow map not re-rendered (the last one kept)
//   clouds       the volumetric cloud pass off
//   tg:<flag>    the terrain with ground.<flag> flipped (gbFlags)
//   cast:<group> that group's shadow casting off (gbOnly only)
//   car          the player's car (every mesh under it)
//   <group>      every mesh whose material name (else mesh name) starts with that key hidden (coarse keys: 'karst:bamboo'
//                for karst:bamboo-culm / -leaf / ...). The ground is 'terrain'.
// Also: pipe.profile() per pass at the points (ms), and the main pass's draw calls and triangles per group.
// URL options (render_bench --q): gbTier, gbPts (comma course fractions), gbOnly (comma list of parts), gbFr (frames per sample), gbBlock (frames per A / B block, default 8; 1 = frame by frame:
// wrong for the clouds, whose pass costs far more on a frame after one without it).
const Q = new URLSearchParams(location.search), TIER = Q.get('gbTier'), PTS = Q.get('gbPts') && Q.get('gbPts').split(',').map(Number), ONLY = Q.get('gbOnly'), FR = +Q.get('gbFr') || 0, LOAD = +Q.get('gbLoad') || 0, BS = +Q.get('gbBlock') || 8;
const g = window.__game, R = g.renderer, gl = R.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'), L = g.level, W = (await import('/dev/wave.js')).W;
const tier = TIER || 'medium', FRN = FR || 24;
R.applyQuality(tier); R.resize(); L.setupShadows(R.q); window.__gpuload = LOAD; R.drs.on = false; R.pipe.autoTimer = false; R.pipe.setScale(1);
const road = L.road, len = road.sFinish - road.sStart, pts = PTS || [0.1, 0.26, 0.42, 0.58, 0.74, 0.9];
W.at(len * pts[0], 0, 22); W.step(10); if (g.warmShaders) await g.warmShaders(); W.at(len * pts[0], 0, 22); W.step(10);
const keyOf = (o) => { if (L.terrain && o === L.terrain.mesh) return 'terrain'; const m = Array.isArray(o.material) ? o.material[0] : o.material; const n = (m && m.name) || o.name || ('anon:' + (m ? m.type : o.type)); const k = n.split(/[-_ .]/)[0]; return k === 'karst:field' ? n : k; };
const carRoots = new Set(); g.scene.traverse((o) => { const m = o.material && (Array.isArray(o.material) ? o.material[0] : o.material); if (m && /^interior:/.test(m.name || '')) { let r = o; while (r.parent && r.parent !== g.scene) r = r.parent; carRoots.add(r); } });
const inCar = (o) => { for (let q = o; q; q = q.parent) if (carRoots.has(q)) return true; return false; };
const groups = new Map();
g.scene.traverse((o) => { if (!(o.isMesh || o.isPoints || o.isLine) || !o.visible || o.userData.probeOnly || inCar(o)) return; const k = keyOf(o); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o); });
// draw calls / triangles per group in the main view (one frame, every pass: shadow casters counted too)
const per = {}, rbd = gl.renderBufferDirect;
const wrapped = function (cam, scene, geo, mat, obj, grp) { const k = keyOf(obj), p = per[k] || (per[k] = { calls: 0, tris: 0 }); p.calls++; const n = geo.index ? geo.index.count : (geo.attributes.position ? geo.attributes.position.count : 0); p.tris += Math.round((obj.isInstancedMesh ? obj.count : 1) * n / 3); return rbd.apply(this, arguments); };
for (const f of pts) { gl.renderBufferDirect = rbd; W.at(len * f, 0, 22); W.step(4); gl.renderBufferDirect = wrapped; g.step(1 / 60); } gl.renderBufferDirect = rbd;   // (calls / tris summed over the points)
const wait = async (qs) => { const out = [], t0 = performance.now(); while (qs.length && performance.now() - t0 < 15000) { await new Promise((r) => setTimeout(r, 4)); for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { out.push(ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6); ctx.deleteQuery(qs[i]); qs.splice(i, 1); } } return out; };
const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };
// A and B in blocks of BS frames (A B B A ...) at each point; every other point starts with B (the first block after
// the jump is the dearest): the GPU's clock drift and the course point hit both alike
const pair = async (set, f, flip) => { W.at(len * f, 0, 22); W.step(4); const qa = [], qb = [];
  for (let i = 0; i < FRN * 2; i++) { const k = (i / BS) | 0, b = (((k + (k >> 1)) & 1) === 1) !== !!flip; set(b); const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); g.step(1 / 60); ctx.endQuery(ext.TIME_ELAPSED_EXT); (b ? qb : qa).push(q); }
  set(false); ctx.flush(); const a = await wait(qa), b = await wait(qb); return [med(a), med(b)]; };
const parts = {
  null: () => {},   // the noise floor: A and B the same frame
  ref: (off) => { window.__gpuload = LOAD + (off ? 0 : 1); },   // the yardstick: one more calibration pass in A (its cost is printed as refMs)
  shadow: (off) => { gl.shadowMap.autoUpdate = !off; },
  clouds: (off) => { if (R.pipe.clouds) R.pipe.clouds.enabled = !off; },
  bands: (off) => { const U = R.pipe.atmos && R.pipe.atmos.uniforms; if (!U || !U.uAtBand) return; if (off) { U._b1 = U._b1 ?? U.uAtBand.value.x; U.uAtBand.value.x = 0; } else if (U._b1 != null) U.uAtBand.value.x = U._b1; },   // the atmos cloud bands (every material's fog: gbOnly)
  mist: (off) => { const U = R.pipe.atmos && R.pipe.atmos.uniforms; if (!U || !U.uAtMist) return; if (off) { U._m1 = U._m1 ?? U.uAtMist.value.x; U.uAtMist.value.x = 0; } else if (U._m1 != null) U.uAtMist.value.x = U._m1; },
};
for (const [k, list] of groups) { parts[k] = (off) => { for (const o of list) o.visible = !off; };
  const cs = list.filter((o) => o.castShadow); if (cs.length) parts['cast:' + k] = (off) => { for (const o of cs) o.castShadow = !off; }; }   // (only asked for by name: gbOnly)
{ const cl = []; for (const r of carRoots) r.traverse((o) => { if (o.isMesh && o.visible) cl.push(o); }); parts.car = (off) => { for (const o of cl) o.visible = !off; }; per.car = { calls: cl.length, tris: 0 }; }
// [kperf] tg:<flag> (gbFlags=a,b): the terrain drawn with a variant of its material that has ground.<flag> flipped (a shader
// feature's cost: A = as loaded, B = flipped; negative = the loaded setting is the cheaper one)
for (const f of (Q.get('gbFlags') || '').split(',').filter(Boolean)) {
  const T = L.terrain, G = T && T.biome && T.biome.ground, m0 = T && T.mesh && T.mesh.material; if (!G || !m0) continue;
  const m1 = m0.clone(), key0 = m0.customProgramCacheKey();
  m1.onBeforeCompile = (sh, r) => { const v = G[f]; G[f] = !v; try { m0.onBeforeCompile(sh, r); } finally { G[f] = v; } };
  m1.customProgramCacheKey = () => key0 + '|flip-' + f;
  parts['tg:' + f] = (off) => { T.mesh.material = off ? m1 : m0; };
  per['tg:' + f] = { calls: 1, tris: 0 };
}
const only = ONLY ? ONLY.split(',') : null;
const names = Object.keys(parts).filter((k) => (only ? only.includes(k) : k === 'null' || k === 'ref' || k === 'shadow' || k === 'clouds' || (per[k] && per[k].calls > 0)));
// per pass
const st = {}; for (const f of pts) { W.at(len * f, 0, 22); W.step(4); R.pipe.profile(true); for (let i = 0; i < 6; i++) g.step(1 / 60); const s = await R.pipe.profile(false); for (const k in s || {}) (st[k] = st[k] || []).push(s[k]); }
const stages = {}; for (const k in st) stages[k] = +med(st[k]).toFixed(2);
const base = [], cost = {};
for (const k of names) {
  const dif = [];
  parts[k](true); g.step(1 / 60); g.step(1 / 60); parts[k](false);   // (a variant's program compiled outside the timing)
  for (let j = 0; j < pts.length; j++) { const [a, b] = await pair(parts[k], pts[j], j & 1); dif.push(a - b); base.push(a); }
  cost[k] = { ms: +med(dif).toFixed(2), max: +Math.max(...dif).toFixed(2), calls: per[k] ? per[k].calls : 0, ktris: per[k] ? Math.round(per[k].tris / 1000) : 0 };
}
const sorted = Object.fromEntries(Object.entries(cost).sort((x, y) => y[1].ms - x[1].ms));
window.__gpuload = 0;
return { tier, size: [R.pipe.w, R.pipe.h], load: LOAD, frame: +med(base).toFixed(2), stages, cost: sorted };

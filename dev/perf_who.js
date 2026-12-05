// [perf] Who draws? For dev/render_bench.mjs --script (body of an async function, MAP = map id). At the current tier, over a
// few frames at three course points: every draw call by pass (main / probe face / mirror / sun / far sun / lamp shadow / post)
// with the object's path (three ancestors), material, triangles and instance count. Returns the top entries per pass.
const g = window.__game, R = g.renderer, gl = R.gl, L = g.level, W = (await import('/dev/wave.js')).W;
const tier = (typeof TIER !== 'undefined' && TIER) || 'medium';
if (R.qualityName !== tier) { R.applyQuality(tier); L.setupShadows(R.q); }
R.drs.on = false; R.pipe.setScale(1);
const len = L.road.sFinish - L.road.sStart, stats = {}, orig = gl.renderBufferDirect;
const camOf = (c) => c === (L.sun.shadow && L.sun.shadow.camera) ? 'sun' : c === (L.farSun && L.farSun.shadow.camera) ? 'farSun' : c === (L.lampSpot && L.lampSpot.shadow.camera) ? 'lamp' : null;
const pathOf = (o) => { const p = []; for (let x = o, i = 0; x && i < 4; x = x.parent, i++) p.push(x.name || x.type); return p.join('<'); };
gl.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
  const rt = gl.getRenderTarget(), T = R.pipe.targets || {}, sc = camOf(camera);
  const pass = sc ? 'sh_' + sc : camera === g.reflect.planarCam ? 'mirror' : rt && rt === T.scene ? 'main' : camera.isOrthographicCamera ? 'post' : material.isMeshDepthMaterial || material.isMeshDistanceMaterial ? 'sh_other' : 'probe';
  const t0 = gl.info.render.triangles; const r = orig.apply(this, arguments); const dt = gl.info.render.triangles - t0;
  const s = stats[pass] || (stats[pass] = { calls: 0, tris: 0, objs: {} }); s.calls++; s.tris += dt;
  const k = pathOf(object) + '|' + (material.name || material.type) + (object.isInstancedMesh ? '|inst' + object.count : '');
  const o = s.objs[k] || (s.objs[k] = [0, 0]); o[0]++; o[1] += dt; return r;
};
const N = 3, pts = [0.2, 0.5, 0.8];
try {
  for (const f of pts) { W.at(len * f, 0, 22); W.step(3); g.reflect.stillN = 0; for (let i = 0; i < N; i++) g.step(1 / 60); }
} finally { gl.renderBufferDirect = orig; }
const F = N * pts.length, out = { tier, frames: F, passes: {} };
for (const k in stats) {
  const S = stats[k];
  out.passes[k] = { callsPerFrame: +(S.calls / F).toFixed(1), ktrisPerFrame: Math.round(S.tris / F / 1000),
    top: Object.entries(S.objs).sort((a, b) => b[1][0] - a[1][0]).slice(0, 18).map(([n, v]) => `${(v[0] / F).toFixed(1)}x ${Math.round(v[1] / F / 1000)}k ${n}`) };
}
let casters = 0; g.scene.traverseVisible((m) => { if (m.isMesh && m.castShadow) casters++; });
out.casters = casters;
return out;

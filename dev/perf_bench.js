// [perf] Laptop performance bench. Load a map with ?dev (and a fixed viewport), then in the page:
//   const P = await import('/dev/perf_bench.js'); return await P.run({ tiers: ['medium', 'high'], pr: 1 });
// For each tier: the car rolls at `speed` m/s from five points along the course (chase camera), `frames` full game frames
// are stepped synchronously at each. Reported per tier (median over all frames, p90 where it matters):
//   gpu      whole-frame GPU ms (EXT_disjoint_timer_query_webgl2), stages = pipe.profile() per pass (ms)
//   cpu      JS ms of game.step() and its parts (sim = physics, level = level.update incl. scatter / nature, fx = effects +
//            smoke, refl = reflect.update (probe / mirror / shadow prep), render = renderer.render (scene traversal, culling,
//            GL submission), hud = pushHUD)
//   calls / tris (max over the points, main frame incl. shadow / probe passes), programs, textures, geometries,
//   texMB (rough GPU texture estimate), rtMB (pipeline render targets), heapKB/frame (JS heap growth per frame, GC churn proxy)
// (waits on a MessageChannel, not setTimeout: a background tab throttles timers to 1 s and the bench would take minutes)
// pr: pixel ratio forced for the run (1 = a 1080p laptop at devicePixelRatio 1); null = the tier's own.
// gpuScale: report what autoScale / benchmarkTier would pick if the GPU were this many times slower (tier selection check).
const _mc = new MessageChannel(), _q = []; _mc.port1.onmessage = () => { const f = _q.shift(); f && f(); };
const yieldTask = () => new Promise((r) => { _q.push(r); _mc.port2.postMessage(0); });
export async function run({ tiers = ['high'], frames = 20, points = [0.1, 0.3, 0.5, 0.7, 0.9], speed = 22, pr = 1, stages = true, calibEach = false } = {}) {
  const g = window.__game, R = g.renderer, gl = R.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'), W = (await import('/dev/wave.js')).W;
  const road = g.level.road, len = road.sFinish - road.sStart, drs = R.drs.on, tier0 = R.qualityName, timer = R.pipe.autoTimer;
  R.drs.on = false; R.pipe.autoTimer = false; R.pipe.setScale(1);
  // [perf] time-based wait (15 s cap): on a busy shared GPU 20000 yields ran out before the queries came back (gpu null)
  const wait = async (qs) => { const out = [], t0 = performance.now(); for (let n = 0; performance.now() - t0 < 15000 && qs.length; n++) { await (n < 400 ? yieldTask() : new Promise((r) => setTimeout(r, 10))); for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { out.push(ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6); ctx.deleteQuery(qs[i]); qs.splice(i, 1); } } return out; };
  const avg = (a) => a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : null;
  const pct = (a, p = 0.5) => { const b = a.slice().sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * p))].toFixed(2) : null; };
  // timing wrappers round the parts of a frame
  const parts = { sim: [g, 'simulate'], level: [g.level, 'update'], fxw: [g.fxw, 'update'], smoke: [g.smoke, 'update'], refl: [g.reflect, 'update'], render: [R, 'render'], hud: [g, 'pushHUD'], cam: [g, 'updateCamera'] };
  const acc = {}, orig = {};
  for (const k in parts) { const [o, m] = parts[k]; if (!o || typeof o[m] !== 'function') continue; orig[k] = o[m]; acc[k] = 0; const f = o[m]; o[m] = function (...a) { const t0 = performance.now(); try { return f.apply(this, a); } finally { acc[k] += performance.now() - t0; } }; }
  const res = { map: g.mapId, dpr: devicePixelRatio, view: [innerWidth, innerHeight], tiers: {} };
  try {
    for (const tier of tiers) {
      R.applyQuality(tier); if (pr) { R.q.pixelRatio = pr; R.resize(); } g.level.setupShadows(R.q);
      W.at(len * points[0], 0, speed); W.step(10); if (g.warmShaders) await g.warmShaders(); W.at(len * points[0], 0, speed); W.step(10);   // build targets, compile what the tier needs (as the game does behind the loading card)
      const c0 = ext ? await R.pipe.calibrate(4) : null;
      const cal = c0 ? [c0] : [], gpu = [], cpu = [], part = {}; let calls = 0, tris = 0, heap = 0, heapN = 0; const st = {};
      for (const k in acc) part[k] = [];
      for (const f of points) {
        W.at(len * f, 0, speed); W.step(4);
        const qs = []; const h0 = performance.memory ? performance.memory.usedJSHeapSize : 0;
        for (let i = 0; i < frames; i++) {
          for (const k in acc) acc[k] = 0;
          const q = ext && ctx.createQuery(); q && ctx.beginQuery(ext.TIME_ELAPSED_EXT, q);
          const t0 = performance.now(); g.step(1 / 60); cpu.push(performance.now() - t0);
          q && (ctx.endQuery(ext.TIME_ELAPSED_EXT), qs.push(q));
          for (const k in acc) part[k].push(acc[k]);
        }
        const h1 = performance.memory ? performance.memory.usedJSHeapSize : 0; if (h1 > h0) { heap += h1 - h0; heapN += frames; }
        ctx.flush(); if (ext) gpu.push(...await wait(qs));
        gl.info.autoReset = false; gl.info.reset(); g.step(1 / 60); calls = Math.max(calls, gl.info.render.calls); tris = Math.max(tris, gl.info.render.triangles); gl.info.autoReset = true;
        if (calibEach && ext) { const c = await R.pipe.calibrate(4); if (c) cal.push(c); }   // [perf] the reference pass at every point: one sample before the tier swung 2x on a shared GPU
        if (stages && ext) { R.pipe.profile(true); for (let i = 0; i < 6; i++) g.step(1 / 60); const s = await R.pipe.profile(false); for (const k in s || {}) (st[k] = st[k] || []).push(s[k]); }
      }
      const cpuParts = {}; for (const k in part) cpuParts[k] = pct(part[k]);
      const stg = {}; for (const k in st) stg[k] = pct(st[k]);
      const T = R.pipe.targets; let rtMB = 0;
      if (T) for (const t of [T.scene, T.ah, T.ah2, T.ldr, T.geo, T.lens, ...(T.hist || []), ...T.down, ...T.up]) if (t) rtMB += t.width * t.height * (t === T.ldr ? 4 : t === T.scene ? 4 + 4 : 8) * Math.max(1, t.samples || 1);
      let texMB = 0; const seen = new Set();
      g.scene.traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) for (const k in m) { const v = m[k]; if (v && v.isTexture && !seen.has(v)) { seen.add(v); const im = v.image; const w = (im && (im.width || im.videoWidth)) || 0, h = (im && (im.height || im.videoHeight)) || 0; texMB += w * h * (v.isCompressedTexture ? 1 : 4) * (v.generateMipmaps !== false || v.mipmaps?.length ? 1.33 : 1); } } });
      res.tiers[tier] = { size: [R.pipe.w, R.pipe.h], gpu: pct(gpu), gpuP90: pct(gpu, 0.9), cpu: pct(cpu), cpuP90: pct(cpu, 0.9), gpuAvg: avg(gpu), cpuAvg: avg(cpu), parts: cpuParts, calls, tris, programs: gl.info.programs ? gl.info.programs.length : null, textures: gl.info.memory.textures, geometries: gl.info.memory.geometries, texMB: +(texMB / 1048576).toFixed(0), rtMB: +(rtMB / 1048576).toFixed(0), heapKBperFrame: heapN ? +(heap / heapN / 1024).toFixed(1) : null, calib: calibEach ? pct(cal) : c0, calibN: cal.length, stages: stg };
    }
  } finally {
    for (const k in orig) { const [o, m] = parts[k]; o[m] = orig[k]; }
    R.applyQuality(tier0); g.level.setupShadows(R.q); R.drs.on = drs; R.pipe.autoTimer = timer;
  }
  return res;
}
// what benchmarkTier() picks on this scene at a pretend GPU `scale` times slower, and at devicePixelRatio `dpr`
export async function pick({ scale = 1, dpr = null } = {}) {
  const R = window.__game.renderer, ctx = R.gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2');
  const was = ext.TIME_ELAPSED_EXT; const gq = ctx.getQueryParameter.bind(ctx);
  ctx.getQueryParameter = (q, p) => { const v = gq(q, p); return p === ctx.QUERY_RESULT ? v * scale : v; };
  const d0 = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio'); if (dpr) Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => dpr });
  try { return await R.benchmarkTier(10, true); } finally { ctx.getQueryParameter = gq; if (dpr) { if (d0) Object.defineProperty(window, 'devicePixelRatio', d0); else delete window.devicePixelRatio; } void was; }
}

// draw calls and triangles of one frame split by pass (main view, shadow maps, car probe faces, wet-road mirror, post),
// with the heaviest objects of each pass. Forces the probe to render this frame (as while driving).
export function passes({ top = 12, keepFrame = false } = {}) {
  const g = window.__game, gl = g.renderer.gl, pipe = g.renderer.pipe;
  g.reflect.stillN = 0; g.reflect.lastProbe = null; if (!keepFrame) g.reflect.frame = 1;   // (an even frame next: probe faces drawn)
  const stats = {}, orig = gl.renderBufferDirect; gl.info.autoReset = false;
  gl.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    const rt = gl.getRenderTarget(), T = pipe.targets || {};
    const pass = rt && rt.isWebGLCubeRenderTarget ? 'probe' : camera === g.reflect.planarCam ? 'mirror' : rt && rt === T.scene ? 'main' : material.isMeshDepthMaterial || material.isMeshDistanceMaterial || (rt && rt.depthTexture && !rt.texture) ? 'shadow' : camera.isOrthographicCamera ? (rt ? 'post' : 'post') : 'other';
    const t0 = gl.info.render.triangles; const r = orig.apply(this, arguments); const dt = gl.info.render.triangles - t0;
    const s = stats[pass] || (stats[pass] = { calls: 0, tris: 0, objs: {} }); s.calls++; s.tris += dt;
    let nm = object.name || (object.parent && object.parent.name) || object.type; nm += '|' + (material.name || material.type);
    const o = s.objs[nm] || (s.objs[nm] = [0, 0]); o[0]++; o[1] += dt; return r;
  };
  try { g.step(1 / 60); } finally { gl.renderBufferDirect = orig; gl.info.autoReset = true; }
  const out = {};
  for (const k in stats) { const S = stats[k]; out[k] = { calls: S.calls, ktris: Math.round(S.tris / 1000), topCalls: Object.entries(S.objs).sort((a, b) => b[1][0] - a[1][0]).slice(0, top).map(([n, v]) => n + ' x' + v[0]), topTris: Object.entries(S.objs).sort((a, b) => b[1][1] - a[1][1]).slice(0, top).map(([n, v]) => n + ' ' + Math.round(v[1] / 1000) + 'k') }; }
  return out;
}

// GPU / CPU cost of each feature at a tier: switches one thing off at a time and re-times the same frames
export async function ab({ tier = 'medium', pr = 1, frames = 16, points = [0.2, 0.5, 0.8], speed = 22 } = {}) {
  const g = window.__game, R = g.renderer, gl = R.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'), W = (await import('/dev/wave.js')).W;
  const road = g.level.road, len = road.sFinish - road.sStart; R.drs.on = false; R.pipe.autoTimer = false;
  const wait = async (qs) => { const out = [], t0 = performance.now(); for (let n = 0; performance.now() - t0 < 15000 && qs.length; n++) { await (n < 400 ? yieldTask() : new Promise((r) => setTimeout(r, 10))); for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { out.push(ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6); ctx.deleteQuery(qs[i]); qs.splice(i, 1); } } return out; };
  const med = (a) => { const b = a.slice().sort((x, y) => x - y); return +b[b.length >> 1].toFixed(2); };
  const offs = { none: () => {}, probe: (q) => { q.photo.probe = 0; }, planar: (q) => { q.photo.planar = 0; }, ao: (q) => { q.photo.ao = 0; }, haze: (q) => { q.photo.haze = 0; }, rays: (q) => { q.photo.rays = 0; }, mb: (q) => { q.photo.mb = 0; }, bloom: (q) => { q.bloom = false; },
    taa: (q) => { q.photo.taa = false; q.photo.fxaa = true; }, shadows: (q) => { q.shadows = false; }, farShadow: (q) => { q.photo.farShadow = 0; }, lampShadow: (q) => { q.photo.lampShadow = 0; }, fx: () => { R.pipe._fxSave = R.pipe.fxPass; R.pipe.fxPass = null; } };
  const out = {};
  for (const k in offs) {
    R.applyQuality(tier); R.q.pixelRatio = pr; offs[k](R.q); R.resize(); R.pipe.cfg = null; g.level.setupShadows(R.q);
    W.at(len * points[0], 0, speed); W.step(8);
    const gpu = [], cpu = [];
    for (const f of points) { W.at(len * f, 0, speed); W.step(3); const qs = []; for (let i = 0; i < frames; i++) { const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); const t0 = performance.now(); g.step(1 / 60); cpu.push(performance.now() - t0); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); } ctx.flush(); gpu.push(...await wait(qs)); }
    if (R.pipe._fxSave) { R.pipe.fxPass = R.pipe._fxSave; R.pipe._fxSave = null; }
    out[k] = [med(gpu), med(cpu)];
  }
  const base = out.none; for (const k in out) if (k !== 'none') out[k] = [+(base[0] - out[k][0]).toFixed(2), +(base[1] - out[k][1]).toFixed(2)];
  R.applyQuality(tier); R.pipe.cfg = null; g.level.setupShadows(R.q);
  return out;   // none: [gpu, cpu] ms; others: [gpu saved, cpu saved] by switching that feature off
}

// passes() at a tier, `frames` consecutive frames from `at` (0..1 of the course), summed per pass: what an average frame draws
export function tally({ tier = 'medium', pr = 1, at = 0.5, frames = 4, top = 8 } = {}) {
  const g = window.__game, R = g.renderer, road = g.level.road, len = road.sFinish - road.sStart;
  R.applyQuality(tier); R.q.pixelRatio = pr; R.resize(); g.level.setupShadows(R.q);
  const p = road.pose(road.sStart + len * at, 0, {}); g.veh.reset(p.x, p.z, p.h, 22); g.veh.hintS = p.s; g.cam.init = false; for (let i = 0; i < 20; i++) g.step(1 / 60);
  const sum = {};
  for (let f = 0; f < frames; f++) { const o = passes({ top, keepFrame: true }); for (const k in o) { const S = sum[k] || (sum[k] = { calls: 0, ktris: 0, top: o[k].topTris }); S.calls += o[k].calls / frames; S.ktris += o[k].ktris / frames; } }
  for (const k in sum) { sum[k].calls = Math.round(sum[k].calls); sum[k].ktris = Math.round(sum[k].ktris); }
  return sum;
}

// save the current frame to dev/shots/<name>.jpg of the server this page came from
export async function shot(name, w = 1280) {
  const g = window.__game; g.renderer.render(0.016, g.time); const src = g.renderer.gl.domElement, c = document.createElement('canvas');
  c.width = w; c.height = Math.round(w * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return (await fetch(location.origin + '/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) })).text();
}

// one-call A/B helper: wait for the map, run(), keep a compact line per tier in window.__pb (poll with done())
export async function start(opts = {}) {
  window.__pb = null; const W = (await import('/dev/wave.js')).W; await W.ready(); for (let i = 0; i < 60 && !(window.__game.level && window.__game.level.road && ['play', 'countdown'].includes(window.__game.state)); i++) await new Promise((r) => setTimeout(r, 500));
  (async () => {
    const r = await run({ tiers: ['low', 'medium', 'high', 'ultra'], pr: 1, frames: 10, stages: false, ...opts });
    const res = performance.getEntriesByType('resource'); let mb = 0; for (const e of res) if (!/\.(js|mjs|css)(\?|$)|@vite|\/src\//.test(e.name)) mb += e.decodedBodySize || 0;
    const s = {}; for (const k in r.tiers) { const t = r.tiers[k]; s[k] = [t.calls, (t.tris / 1e6).toFixed(2), t.cpu, t.cpuAvg, t.gpu, t.gpuAvg, t.parts.render, t.parts.refl, t.calib].join(' '); }
    window.__pb = { map: r.map, assetsMB: +(mb / 1048576).toFixed(1), s };
  })().catch((e) => { window.__pb = { error: String(e) }; });
  return 'started';
}
export async function done(secs = 40) { for (let i = 0; i < secs && !window.__pb; i++) await new Promise((r) => setTimeout(r, 1000)); return JSON.stringify(window.__pb); }

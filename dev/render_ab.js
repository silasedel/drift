// [render] A/B GPU cost and stills of pipeline features on the loaded map, robust to a GPU shared with other work.
// In the page (?dev, map started):
//   const B = await import('/dev/render_ab.js');
//   await B.ab({ tier: 'mhigh', variants: { off: { shadowSoft: 0 }, on: { shadowSoft: 1 } } })
//     -> { tier, size, variants: { off: { med, p25, min }, on: {...} }, delta: { on: ms vs the first variant } }
//   await B.stills({ tier: 'mhigh', variants, points: [0.22] })  -> { name: dataURL } (one per variant and point)
// A variant is a set of renderer.q.photo keys laid over the tier (plus `q: { ... }` for top-level tier keys). Variants
// alternate round by round at the same car positions, and each round's frames are timed with GPU timer queries, so a
// load change on the shared GPU hits all of them alike. `delta` is the median of the per-round differences to variant 0.
import { W } from '/dev/wave.js';
const _mc = new MessageChannel(), _q = []; _mc.port1.onmessage = () => { const f = _q.shift(); f && f(); };
const yieldTask = () => new Promise((r) => { _q.push(r); _mc.port2.postMessage(0); });
const med = (a, p = 0.5) => { const b = a.slice().sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * p))].toFixed(3) : null; };

function apply(tier, v) {
  const g = window.__game, R = g.renderer;
  R.applyQuality(tier);
  const { q, ...photo } = v || {};
  Object.assign(R.q.photo, photo); if (q) Object.assign(R.q, q);
  R.resize(); R.pipe.cfg = null; R.drs.on = false; R.pipe.autoTimer = false; R.pipe.setScale(1);
  g.level.setupShadows(R.q); if (g.reflect && g.reflect.car && g.reflect.setCar) { /* keep */ }
}

export async function ab({ tier = 'mhigh', variants = { a: {} }, rounds = 6, frames = 10, points = [0.22, 0.58], speed = 18 } = {}) {
  const g = window.__game, R = g.renderer, gl = R.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext) return { error: 'no timer queries' };
  const names = Object.keys(variants), len = g.level.road.sFinish - g.level.road.sStart, tier0 = R.qualityName, drs = R.drs.on;
  const all = {}, perRound = {}; for (const n of names) { all[n] = []; perRound[n] = []; }
  const wait = async (qs) => { const out = [], t0 = performance.now(); for (let n = 0; performance.now() - t0 < 15000 && qs.length; n++) { await (n < 200 ? yieldTask() : new Promise((r) => setTimeout(r, 10))); for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { out.push(ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6); ctx.deleteQuery(qs[i]); qs.splice(i, 1); } } return out; };
  W.play();
  // warm every variant once (shader compiles, targets)
  for (const n of names) { apply(tier, variants[n]); W.at(len * points[0], 0, speed); W.step(8); if (g.warmShaders) await g.warmShaders(); }
  for (let r = 0; r < rounds; r++) {
    const order = r % 2 ? names.slice().reverse() : names;
    for (const n of order) {
      apply(tier, variants[n]); const ms = [];
      for (const f of points) {
        W.at(len * f, 0, speed); W.step(4);
        const qs = [];
        for (let i = 0; i < frames; i++) { const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); g.step(1 / 60); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); }
        ctx.flush(); ms.push(...await wait(qs));
      }
      all[n].push(...ms); perRound[n].push(med(ms));
    }
  }
  const out = { tier, size: [R.pipe.w, R.pipe.h], calib: await R.pipe.calibrate(4), variants: {}, delta: {} };
  for (const n of names) out.variants[n] = { med: med(all[n]), p25: med(all[n], 0.25), min: med(all[n], 0), n: all[n].length };
  for (const n of names.slice(1)) out.delta[n] = med(perRound[n].map((v, i) => v - perRound[names[0]][i]));
  R.applyQuality(tier0); g.level.setupShadows(R.q); R.drs.on = drs; R.pipe.cfg = null;
  return out;
}

// per-pass GPU ms of one variant (pipe.profile), median over a few frames at each point
export async function stages({ tier = 'mhigh', variant = {}, points = [0.22, 0.58], speed = 18, frames = 8 } = {}) {
  const g = window.__game, R = g.renderer, len = g.level.road.sFinish - g.level.road.sStart, st = {};
  W.play(); apply(tier, variant);
  for (const f of points) { W.at(len * f, 0, speed); W.step(4); R.pipe.profile(true); for (let i = 0; i < frames; i++) g.step(1 / 60); const s = await R.pipe.profile(false); for (const k in s || {}) (st[k] = st[k] || []).push(s[k]); }
  const o = {}; for (const k in st) o[k] = med(st[k]); return o;
}

// stills of each variant at each point (chase camera, car rolling; `settle` frames let TAA converge)
export async function stills({ tier = 'mhigh', variants = { a: {} }, points = [0.22], speed = 18, settle = 40, width = 1440, crop = null } = {}) {
  const g = window.__game, R = g.renderer, len = g.level.road.sFinish - g.level.road.sStart, out = {};
  W.play();
  for (let i = 0; i < points.length; i++) for (const n in variants) {
    apply(tier, variants[n]); W.at(len * points[i], 0, speed); W.step(settle); R.render(0.016, g.time);
    const src = R.gl.domElement, c = document.createElement('canvas');
    if (crop) { const [x, y, w, h] = crop; c.width = Math.round(w * src.width); c.height = Math.round(h * src.height); c.getContext('2d').drawImage(src, x * src.width, y * src.height, c.width, c.height, 0, 0, c.width, c.height); }
    else { c.width = width; c.height = Math.round(width * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); }
    out[`${n}_${i}`] = c.toDataURL('image/jpeg', 0.92);
  }
  R.applyQuality(R.qualityName); g.level.setupShadows(R.q); R.pipe.cfg = null;
  return out;
}

// Temporal stability: the car parked, the camera still, `frames` consecutive frames after `settle`; returns per variant the
// mean absolute frame-to-frame change of luma (0..255 scale) over the whole frame and over its worst 1 % of pixels. With
// nothing moving, what changes is unresolved jitter: crawling edges, flickering cut-outs, shadow-filter grain (plus wind in
// the foliage and particles, alike for every variant). `crop` [x, y, w, h] (0..1) measures a region at native resolution.
export async function flicker({ tier = 'mhigh', variants = { a: {} }, points = [0.22], frames = 16, settle = 40, crop = null } = {}) {
  const g = window.__game, R = g.renderer, len = g.level.road.sFinish - g.level.road.sStart, out = {};
  W.play();
  for (const n in variants) {
    const acc = [], worst = [];
    for (const f of points) {
      apply(tier, variants[n]); W.at(len * f, 0, 0); W.step(settle);
      const src = R.gl.domElement, [x, y, w, h] = crop || [0, 0, 1, 1], c = document.createElement('canvas');
      c.width = Math.round(w * src.width * (crop ? 1 : 0.5)); c.height = Math.round(h * src.height * (crop ? 1 : 0.5));
      const cx = c.getContext('2d', { willReadFrequently: true }), N = c.width * c.height, per = new Float32Array(N); let prev = null;
      for (let i = 0; i <= frames; i++) {
        g.step(1 / 60); cx.drawImage(src, x * src.width, y * src.height, w * src.width, h * src.height, 0, 0, c.width, c.height);
        const d = cx.getImageData(0, 0, c.width, c.height).data, yl = new Float32Array(N);
        for (let p = 0, q = 0; q < N; p += 4, q++) yl[q] = 0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2];
        if (prev) { let s = 0; for (let q = 0; q < N; q++) { const e = Math.abs(yl[q] - prev[q]); s += e; per[q] += e; } acc.push(s / N); }
        prev = yl;
      }
      const sorted = Array.from(per).sort((a, b) => b - a), k = Math.max(1, Math.floor(N * 0.01)); let s1 = 0; for (let i = 0; i < k; i++) s1 += sorted[i];
      worst.push(s1 / k / frames);
    }
    out[n] = { mean: +(acc.reduce((a, b) => a + b, 0) / acc.length).toFixed(3), worst1pct: +(worst.reduce((a, b) => a + b, 0) / worst.length).toFixed(2) };
  }
  R.applyQuality(R.qualityName); g.level.setupShadows(R.q); R.pipe.cfg = null;
  return out;
}

// How far up the road the sharp sun shadow map reaches: the car parked at each point, the chase camera settled, the shadow
// box placed for the tier (photo.shadowAhead), then road centre points every 2 m ahead are tested against the box.
// Returns metres (median over the points) and the share of the 0..200 m stretch ahead that is inside the sharp map.
export function shadowReach({ tier = 'mhigh', variants = { a: {} }, points = [0.1, 0.3, 0.5, 0.7, 0.9] } = {}) {
  const g = window.__game, road = g.level.road, len = road.sFinish - road.sStart, sun = g.level.sun, out = {}, p = { x: 0, y: 0, z: 0 };
  W.play();
  for (const k in variants) {
    apply(tier, variants[k]); const reach = [], cover = [];
    for (const f of points) {
      W.at(len * f, 0, 0); g.step(1 / 60); sun.shadow.updateMatrices(sun);
      const s0 = road.sStart + len * f; let r = null, inside = 0, tot = 0;
      for (let d = 0; d <= 200; d += 2) {
        const q = road.pose(Math.min(road.sFinish, s0 + d), 0, {}); const v = new (g.camera.position.constructor)(q.x, g.level.track.y(Math.min(road.sFinish, s0 + d)), q.z).applyMatrix4(sun.shadow.matrix);
        const ok = v.x > 0 && v.x < 1 && v.y > 0 && v.y < 1; tot++; if (ok) inside++; else if (r === null) r = d;
      }
      reach.push(r === null ? 200 : r); cover.push(inside / tot);
    }
    reach.sort((a, b) => a - b); cover.sort((a, b) => a - b);
    out[k] = { reachM: reach[reach.length >> 1], cover0to200: +cover[cover.length >> 1].toFixed(2) };
  }
  return out;
}

// GPU ms of one car-probe face (scene drawn into the probe's scratch target with the probe camera's layers, all six faces in
// turn, `n` faces per timer query, best of `trials`) plus the mip rebuild, per variant; and draw calls of one face.
export async function probeCost({ tier = 'mhigh', variants = { a: {} }, point = 0.3, n = 12, trials = 7, speed = 14 } = {}) {
  const g = window.__game, R = g.renderer, gl = R.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2');
  const len = g.level.road.sFinish - g.level.road.sStart, out = {};
  const time = async (fn) => {
    const qs = [];
    for (let t = 0; t < trials; t++) { const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); for (let i = 0; i < n; i++) fn(i); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); }
    ctx.flush(); const res = [], t0 = performance.now();
    while (qs.length && performance.now() - t0 < 15000) { await new Promise((r) => setTimeout(r, 10)); for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { res.push(ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6 / n); ctx.deleteQuery(qs[i]); qs.splice(i, 1); } }
    return res.length ? +Math.min(...res).toFixed(3) : null;
  };
  W.play();
  for (const k in variants) {
    apply(tier, variants[k]); W.at(len * point, 0, speed); W.step(20);
    const pr = g.reflect.probe; if (!pr) { out[k] = { face: 0 }; continue; }
    const root = g.reflect.model.root, hidden = []; for (const c of root.children) if (!c.isLight && c.visible) { c.visible = false; hidden.push(c); }
    const sh = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false;
    const face = await time((i) => { gl.setRenderTarget(pr.scratch); gl.render(g.scene, pr.cam.children[i % 6]); });
    gl.info.autoReset = false; gl.info.reset(); for (let i = 0; i < 6; i++) { gl.setRenderTarget(pr.scratch); gl.render(g.scene, pr.cam.children[i]); } const calls = Math.round(gl.info.render.calls / 6); gl.info.autoReset = true;
    const mips = await time(() => { gl.setRenderTarget(pr.rt, 0); pr.copy.render(gl); pr.rt.texture.mipmapsAutoUpdate = true; gl.setRenderTarget(null); });
    gl.shadowMap.autoUpdate = sh; for (const c of hidden) c.visible = true;
    out[k] = { size: pr.size, face, copyAndMips: mips, callsPerFace: calls, facesPerFrame: g.reflect.stats.probeFaces };
  }
  R.applyQuality(R.qualityName); g.level.setupShadows(R.q); R.pipe.cfg = null;
  return out;
}

// Per-pass GPU cost, isolated: after a normal frame of each variant, the half-res AO / haze pass, the TAA resolve, the final
// pass to the screen are each drawn `n` times inside one timer query (best of `trials`), so a few tenths of a millisecond stand
// out of a shared GPU's noise. Returns { variant: { ao, taa, final (ms per draw), passes: { pass: [calls, k triangles] } } }.
export async function passCost({ tier = 'mhigh', variants = { a: {} }, point = 0.4, n = 40, trials = 9, speed = 18 } = {}) {
  const g = window.__game, R = g.renderer, gl = R.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'), pipe = R.pipe;
  if (!ext) return { error: 'no timer queries' };
  const len = g.level.road.sFinish - g.level.road.sStart, out = {};
  const time = async (fn) => {
    const qs = [];
    for (let t = 0; t < trials; t++) { const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); for (let i = 0; i < n; i++) fn(); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); }
    ctx.flush(); const res = [], t0 = performance.now();
    while (qs.length && performance.now() - t0 < 15000) { await new Promise((r) => setTimeout(r, 10)); for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { res.push(ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6 / n); ctx.deleteQuery(qs[i]); qs.splice(i, 1); } }
    return res.length ? +Math.min(...res).toFixed(3) : null;
  };
  W.play();
  for (const k in variants) {
    apply(tier, variants[k]); W.at(len * point, 0, speed); W.step(6);
    const T = pipe.targets, o = {};
    o.ao = T.ah ? await time(() => pipe.pass(pipe.mAH, T.ah)) : 0;
    o.taa = T.hist && T.hist.length && T.lens ? await time(() => pipe.pass(pipe.mTaa, T.lens)) : 0;   // (into the lens target: it is neither input)
    o.final = await time(() => { const up = R.upscaled; if (up) gl.setViewport(0, 0, R.outW / gl.getPixelRatio(), R.outH / gl.getPixelRatio()); pipe.pass(up ? pipe.mUpscale : pipe.mSharp, null); if (up) gl.setViewport(0, 0, R.width, R.height); });
    { const PB = await import('/dev/perf_bench.js'), ps = PB.passes({ top: 1 }); o.passes = {}; for (const p in ps) o.passes[p] = [ps[p].calls, ps[p].ktris]; }   // draw calls, k triangles per pass (the shadow maps' share)
    o.size = [pipe.w, pipe.h, R.outW, R.outH];
    out[k] = o;
  }
  R.applyQuality(R.qualityName); g.level.setupShadows(R.q); R.pipe.cfg = null;
  return out;
}

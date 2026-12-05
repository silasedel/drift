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
  const wait = async (qs) => { const out = []; for (let n = 0; n < 20000 && qs.length; n++) { await yieldTask(); for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { if (!ctx.getParameter(ext.GPU_DISJOINT_EXT)) out.push(ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6); ctx.deleteQuery(qs[i]); qs.splice(i, 1); } } return out; };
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
  for (const n of names) out.variants[n] = { med: med(all[n]), p25: med(all[n], 0.25), min: med(all[n], 0) };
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

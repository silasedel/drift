// [mblur] Motion-blur captures and the blur's GPU cost. For dev/render_bench.mjs --script (body of an async function, MAP = map id):
//   node dev/render_bench.mjs --maps lot,sakura,city --tag before --script dev/mblur_cap.js --out <dir> --port 5308 --dpr 1 --size 1440x810
// Per tier (medium, mhigh, high; --q "mbtiers=mhigh" for fewer): the car at speed down the course with the bot driving (fast_i) and mid-slide after a
// handbrake flick (drift_i) at fixed course points, each grabbed straight after a real game step (a re-render of an unchanged
// frame has no motion and no blur). Then the motion blur's GPU ms: whole frames with it on and off at the same
// point (alternating rounds, medians; pipe.profile's per-stage timer read nonsense in headless), plus the calibration pass (pipe.calibrate) to normalise for the shared GPU's load.
const g = window.__game, R = g.renderer, P = R.pipe, W = (await import('/dev/wave.js')).W;
const qs = new URLSearchParams(location.search), tiers = (qs.get('mbtiers') || 'medium,mhigh,high').split(','), shotTiers = (qs.get('mbshots') || 'mhigh').split(',');
const PTS = { lot: [[0.12, 0.33], [0.55, 0.72]], sakura: [[0.18, 0.4], [0.62, 0.8]], city: [[0.15, 0.36], [0.6, 0.78]] };
const pts = PTS[MAP] || [[0.2, 0.45], [0.6, 0.8]];
const len = g.level.road.sFinish - g.level.road.sStart, images = {}, info = { tiers: {} };
const grab = () => { const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 1440; c.height = Math.round(1440 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.93); };
const ctx = R.gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2');
const frameMs = async (n) => {
  const q = []; for (let i = 0; i < n; i++) { const t = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, t); W.drive(1 / 60, () => ({ throttle: 1 })); ctx.endQuery(ext.TIME_ELAPSED_EXT); q.push(t); }
  ctx.flush(); const out = []; const t0 = performance.now();
  while (q.length && performance.now() - t0 < 8000) { await new Promise((r) => setTimeout(r, 10)); for (let i = q.length - 1; i >= 0; i--) if (ctx.getQueryParameter(q[i], ctx.QUERY_RESULT_AVAILABLE)) { out.push(ctx.getQueryParameter(q[i], ctx.QUERY_RESULT) / 1e6); ctx.deleteQuery(q[i]); q.splice(i, 1); } }
  out.sort((a, b) => a - b); return out.length ? +out[out.length >> 1].toFixed(2) : null;
};
for (const tier of tiers) {
  if (R.qualityName !== tier) { R.applyQuality(tier); g.level.setupShadows(R.q); }
  R.drs.on = false; P.autoTimer = false; P.setScale(1);
  W.at(len * 0.3, 0, 40); W.drive(0.5, () => ({ throttle: 1 }));
  if (shotTiers.includes(tier)) {
    pts.forEach(([a, b], i) => {
      W.at(len * a, 0, 34); W.bot(1.4); images[`${tier}_fast${i}`] = grab();   // the centre-line bot at its own pace (up to ~165 km/h)
      W.slide(len * b, 0.95, 30); images[`${tier}_drift${i}`] = grab();
    });
  }
  const T = {};
  if (ext) {
    // A/B on the same course point: whole-frame GPU ms with the blur on and off (look.shutter 0 skips it), alternating rounds
    const sh = P.look.shutter, on = [], off = [];
    for (let r = 0; r < 4; r++) for (const mb of [true, false]) {
      P.look.shutter = mb ? sh : 0;
      W.at(len * pts[0][0], 0, 44); W.drive(0.25, () => ({ throttle: 1 }));
      (mb ? on : off).push(await frameMs(16));
    }
    P.look.shutter = sh;
    const med = (a) => { const b = a.filter((x) => x != null).sort((x, y) => x - y); return b.length ? b[b.length >> 1] : null; };
    T.on = med(on); T.off = med(off); T.mb = T.on != null && T.off != null ? +(T.on - T.off).toFixed(2) : null;
    T.calib = await P.calibrate(4);
    T.size = [P.w, P.h];
  }
  info.tiers[tier] = T;
}
return { images, ...info };

// [mblur] GPU ms of each motion-blur pass in isolation (render_bench --script): drive fast so the uniforms are live, then
// re-run each pass 20x inside its own timer query (old or new pipeline). --q "mbtiers=medium,mhigh" picks the tiers.
const g = window.__game, R = g.renderer, P = R.pipe, W = (await import('/dev/wave.js')).W;
const tiers = (new URLSearchParams(location.search).get('mbtiers') || 'mhigh').split(',');
const ctx = R.gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'); if (!ext) return { error: 'no timer' };
const len = g.level.road.sFinish - g.level.road.sStart, out = {};
const time = async (fn, n = 20) => { let best = Infinity; for (let k = 0; k < 5; k++) best = Math.min(best, await time1(fn, n)); return best; };   // min of 5: the shared GPU only ever adds time
const time1 = async (fn, n) => {
  const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); for (let i = 0; i < n; i++) fn(); ctx.endQuery(ext.TIME_ELAPSED_EXT); ctx.flush();
  for (let t = 0; t < 400 && !ctx.getQueryParameter(q, ctx.QUERY_RESULT_AVAILABLE); t++) await new Promise((r) => setTimeout(r, 10));
  const ms = ctx.getQueryParameter(q, ctx.QUERY_RESULT) / 1e6 / n; ctx.deleteQuery(q); return +ms.toFixed(3);
};
for (const tier of tiers) {
  if (R.qualityName !== tier) { R.applyQuality(tier); g.level.setupShadows(R.q); }
  R.drs.on = false; P.autoTimer = false; P.setScale(1);
  W.at(len * 0.2, 0, 44); W.drive(0.6, () => ({ throttle: 1 }));
  const T = P.targets, r = {};
  if (T.geo && P.mGeo) {                                        // the pre-[mblur] blur (half-res geometry buffer + one gather), for before / after
    r.geo = await time(() => P.pass(P.mGeo, T.geo));
    r.gather = await time(() => P.pass(P.mMb, T.lens));
    r.total = +(r.geo + r.gather).toFixed(3); r.calib = await P.calibrate(4); r.size = [P.w, P.h]; out[tier] = r; continue;
  }
  if (!T.vel) { out[tier] = { none: true }; continue; }
  r.vel = await time(() => P.pass(P.mVel, T.vel));
  r.tileX = await time(() => { P.tileU.tSrc.value = T.vel.texture; P.tileU.uTile.value.set(T.mbK, P.w, 0); P.pass(P.mTileX, T.tileX); });
  r.tileY = await time(() => { P.tileU.tSrc.value = T.tileX.texture; P.tileU.uTile.value.set(T.mbK, P.h, 0); P.pass(P.mTileY, T.tile); });
  r.neigh = await time(() => P.pass(P.mNeigh, T.neigh));
  r.recon = await time(() => P.pass(P.mRec, T.lens));
  r.total = +(r.vel + r.tileX + r.tileY + r.neigh + r.recon).toFixed(3);
  r.copy = await time(() => { P.dofU.tSrc.value = T.lens.texture; P.dofU.uDof.value.set(8, 0, 0, 0); P.pass(P.mDof, T.vel); });   // a plain full-screen pass for scale
  r.calib = await P.calibrate(4); r.size = [P.w, P.h, T.mbK];
  out[tier] = r;
}
R.gl.setRenderTarget(null);
return out;

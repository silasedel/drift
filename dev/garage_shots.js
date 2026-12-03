// [garage] dev helpers for the showroom garage (src/drift/garage.js). In the console of /?dev:
//   const G = await import('/dev/garage_shots.js');
//   await G.open()                         -> garage page open, garage scene on, UI hidden
//   await G.at(t, 'name')                  -> the orbit camera at time t (s), saved to dev/shots/<name>.jpg
//   await G.cars(['kaiju', 'missile'])     -> one shot per car (garage_<car>.jpg)
//   await G.perf(['low','medium','high','ultra'])  -> { tier: { gpuMs, calls, tris } }
//   await G.tiers()                        -> every tier compiles and draws without GL / console errors
export async function open() {
  const g = window.__game;
  if (!g.garage) await g.loadGarage();
  if (!g.garageOn) { g.menus.push(() => g.menus.garagePage()); }
  for (let i = 0; i < 4 && !g.garageOn; i++) { g.step(1 / 60); await new Promise((r) => setTimeout(r, 50)); }
  g.menus.layer.style.display = 'none';
  g.renderer.drs.on = false; g.renderer.pipe && g.renderer.pipe.setScale(1);
  return g.garageOn;
}
export function close() { const g = window.__game; g.menus.layer.style.display = ''; g.menus.back(); }
export async function at(t, name, w = 1280) {
  const g = window.__game; await open();
  g.time = t; g.cam.init = false; g.fade = 0;
  for (let i = 0; i < 40; i++) { g.time = t - (40 - i) / 60; g.step(0); }   // converge (orbit lerp, TAA history, exposure)
  for (let i = 0; i < 30; i++) g.step(1 / 600);
  return shot(name, w);
}
export async function shot(name, w = 1280) {
  const g = window.__game; g.renderer.render(0.016, g.time);
  const src = g.renderer.gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * src.height / src.width);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  const r = await fetch(location.origin + '/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) });
  return r.ok ? name : 'fail';
}
export async function cars(ids, t = 3) {
  const g = window.__game, out = []; await open();
  for (const id of ids) { await g.selectCar(id); for (let i = 0; i < 10; i++) { g.step(1 / 60); await new Promise((r) => setTimeout(r, 30)); } out.push(await at(t, 'garage_' + id)); }
  return out;
}
export async function perf(names = ['low', 'medium', 'high', 'ultra'], frames = 20) {
  const g = window.__game, R = g.renderer, gl = R.gl, ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2');
  await open(); const t0 = R.qualityName, res = { size: [R.pipe.w, R.pipe.h] };
  for (const n of names) {
    R.applyQuality(n); g.level.setupShadows(R.q); g.garage.shadowLight.shadow.needsUpdate = true;
    for (let i = 0; i < 20; i++) g.step(1 / 60);
    gl.info.autoReset = false; gl.info.reset(); g.step(1 / 60); const calls = gl.info.render.calls, tris = gl.info.render.triangles; gl.info.autoReset = true;
    const ms = [];
    if (ext) {
      const qs = [];
      for (let i = 0; i < frames; i++) { const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); g.step(1 / 60); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); }
      ctx.flush();
      for (let k = 0; k < 200 && qs.length; k++) { await new Promise((r) => setTimeout(r, 20)); for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { ms.push(ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6); ctx.deleteQuery(qs[i]); qs.splice(i, 1); } }
    }
    ms.sort((a, b) => a - b);
    res[n] = { gpuMs: ms.length ? +ms[ms.length >> 1].toFixed(2) : null, calls, tris, size: [R.pipe.w, R.pipe.h] };
  }
  R.applyQuality(t0); g.level.setupShadows(R.q);
  return res;
}
export async function tiers(names = ['low', 'medium', 'high', 'ultra']) {
  const g = window.__game, R = g.renderer, gl = R.gl.getContext(), out = {};
  await open(); const t0 = R.qualityName;
  for (const n of names) {
    R.applyQuality(n); g.level.setupShadows(R.q);
    for (let i = 0; i < 30; i++) g.step(1 / 60);
    out[n] = { glError: gl.getError(), shot: await at(4 + names.indexOf(n), 'garage_tier_' + n, 960) };
  }
  R.applyQuality(t0); g.level.setupShadows(R.q);
  return out;
}
// a fixed camera (close-ups): pos / look [x, y, z] in garage metres, fov in degrees
export async function look(name, pos, tgt, fov = 35, w = 1280) {
  const g = window.__game; await open(); g.fade = 0;
  const cam = g.camera, R = g.renderer;
  for (let i = 0; i < 24; i++) {
    g.step(1 / 600); g.fade = 0;
    cam.position.set(...pos); cam.up.set(0, 1, 0); cam.lookAt(...tgt); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    g.garage.update(1 / 60, g.time, cam, R.q); g.reflect.update(1 / 60, cam, { menu: true, showroom: true }); R.render(1 / 60, g.time);
  }
  return shot(name, w);
}
// [cargrid] car-grid thumbnails: a fixed 3/4-front photo of each car (game.carThumb), saved as dev/shots/thumb_<id>.jpg;
// then `python3 -P tools/cars/scripts/thumbs.py .` writes public/drift/cars/<id>/thumb.webp. No ids = every car.
export async function thumbs(ids) {
  const g = window.__game; await open(); const out = [];
  for (const id of ids || g.carList.map((c) => c.id)) {
    const url = await g.carThumb(id, { w: 960, h: 600 });
    if (!url) { out.push(id + ':fail'); continue; }
    const r = await fetch(location.origin + '/__shot?name=thumb_' + id, { method: 'POST', body: url });
    out.push(r.ok ? id : id + ':fail');
  }
  return out;
}

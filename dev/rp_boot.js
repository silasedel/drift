// dev helper for the rendering agent: await (await import('/dev/rp_boot.js')).boot()
export async function boot() {
  let g = null;
  for (let n = 0; n < 24; n++) { g = window.__game; if (g && g.state && g.state !== 'boot' && g.state !== 'loading' && g.model && g.level.road) break; g = null; await new Promise((r) => setTimeout(r, 100)); }
  if (!g) throw new Error('game not ready');
  if (window.__rp) return window.__rp;
  g.loop = () => {}; g.renderer.resize();
  const post = async (name, c, q = 0.88) => { const r = await fetch('http://localhost:5173/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', q) }); return r.ok ? name : 'fail'; };
  const rp = window.__rp = {
    g,
    place(S, t = 0, n = 30) { const r = g.level.road, p = r.pose(r.sStart + S, t, {}); g.veh.reset(p.x, p.z, p.h, 0); g.veh.hintS = p.s; g.cam.init = false; for (let i = 0; i < n; i++) g.step(1 / 60); },
    async at(name, S, t = 0) { this.place(S, t); return await g.shot(name); },
    env(o) { g.level.setEnvironment({ ...g.level.env, ...o }); g.level.scene.environmentIntensity = g.level.env.envIntensity ?? 0.5; g.level.polish && g.level.polish(); },
    async crop(name, x, y, w, h, scale = 1) {
      g.renderer.render(0.016, g.time); const src = g.renderer.gl.domElement, c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale;
      const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.drawImage(src, x, y, w, h, 0, 0, c.width, c.height); return post(name, c, 0.92);
    },
    // free camera: position [x,y,z] relative to the car (right, up, back), looking at the car (+ offset)
    async orbit(name, S, az, dist, hgt, look = 0.7, fov = 50, t = 0) {
      this.place(S, t); const v = g.veh, cam = g.camera, a = v.h + az * Math.PI / 180;
      cam.position.set(v.x + Math.sin(a) * dist, v.y + hgt, v.z + Math.cos(a) * dist); cam.up.set(0, 1, 0); cam.lookAt(v.x, v.y + look, v.z); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      g.level.update(0.016, g.time, cam, new (cam.position.constructor)(v.x, v.y, v.z)); g.level.scatter && g.level.scatter.update && g.level.scatter.update(g.level.road.sStart + S, true);
      if (g.reflect && g.reflect.update) for (let i = 0; i < 8; i++) g.reflect.update(0.016, cam);
      return await g.shot(name);
    },
    // free camera around the car where it is now (no reset): az deg from the car heading, dist, height
    async view(name, az, dist, hgt, look = 0.7, fov = 50) {
      const v = g.veh, cam = g.camera, a = v.h + az * Math.PI / 180;
      cam.position.set(v.x + Math.sin(a) * dist, v.y + hgt, v.z + Math.cos(a) * dist); cam.up.set(0, 1, 0); cam.lookAt(v.x, v.y + look, v.z); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      g.level.update(0.016, g.time, cam, new (cam.position.constructor)(v.x, v.y, v.z));
      if (g.smoke) g.smoke.update(0, cam);
      if (g.reflect && g.reflect.update) for (let i = 0; i < 4; i++) g.reflect.update(0.016, cam);
      return await g.shot(name);
    },
    // drive: run the game for `sec` seconds with a fixed input (after the countdown)
    drive(sec, inp) {
      const real = g.input.update.bind(g.input); let n = 0;
      while (g.state === 'countdown' && n++ < 400) g.step(1 / 60);
      g.input.update = () => ({ steer: 0, throttle: 0, brake: 0, handbrake: 0, clutch: false, ...inp });
      for (let i = 0; i < sec * 60; i++) g.step(1 / 60);
      g.input.update = real;
      return { speed: +(g.veh.speed * 3.6).toFixed(0), state: g.state };
    },
    // % of the driving line in direct sun for sun elevations x azimuths (terrain ray march)
    sunScan(els = [30, 40, 50, 60], azs = [-180, -150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150]) {
      const L = g.level, tr = L.track, road = L.road, T = L.terrain, pts = [], res = {};
      for (let s = road.sStart; s < road.sFinish; s += 8) { const i = Math.round(s / tr.ds); pts.push({ x: tr.px[i], y: tr.py[i] + 0.6, z: tr.pz[i] }); }
      for (const el of els) { const row = []; for (const az of azs) { const a = az * Math.PI / 180, e = el * Math.PI / 180, d = { x: Math.sin(a) * Math.cos(e), y: Math.sin(e), z: Math.cos(a) * Math.cos(e) }; let lit = 0; for (const p of pts) if (T.raycast(p, d, 1200, 4) < 0) lit++; row.push(Math.round(100 * lit / pts.length)); } res[el] = row.join(' '); }
      return res;
    },
    // GPU ms per frame (EXT_disjoint_timer_query_webgl2) + CPU submit ms, averaged over n frames of fn
    async gpu(n = 30, fn = () => g.step(1 / 60)) {
      const ctx = g.renderer.gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'); if (!ext) return null;
      for (let i = 0; i < 4; i++) fn();
      const qs = []; let cpu = 0;
      for (let i = 0; i < n; i++) { const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); const t0 = performance.now(); fn(); cpu += performance.now() - t0; ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); }
      ctx.flush();
      let sum = 0, cnt = 0;
      for (let tries = 0; tries < 40 && qs.length; tries++) {
        await new Promise((r) => setTimeout(r, 30));
        for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { if (!ctx.getParameter(ext.GPU_DISJOINT_EXT)) { sum += ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6; cnt++; } ctx.deleteQuery(qs[i]); qs.splice(i, 1); }
      }
      return { gpu: cnt ? +(sum / cnt).toFixed(2) : null, cpu: +(cpu / n).toFixed(2), n: cnt };
    },
    // average ms per frame over n frames (gl.finish each frame)
    time(n = 40) { const gl = g.renderer.gl.getContext(); gl.finish(); const t0 = performance.now(); for (let i = 0; i < n; i++) { g.step(1 / 60); gl.finish(); } return +((performance.now() - t0) / n).toFixed(2); },
  };
  return rp;
}

// Rendering agent: temporal-stability proof. In the page (after W.ready()):
//   const P = await import('/dev/rp_proof.js'); await P.crawl('rp2_crawl_taa', { s: 400 })
// Flies the camera along the road in small steps (no cut), and measures how much the fine detail of the image changes from
// frame to frame: mean |hp(f[t]) - hp(f[t-1])| with hp = image minus its 5x5 box blur, in 8-bit sRGB units, over crops that
// hold thin features. Slow motion changes fine detail slowly; aliasing makes it flicker, so lower is steadier.
// Also saves a montage of native-resolution crops of the last frame (taken in motion): dev/shots/<name>.jpg
const post = async (name, c, q = 0.92) => { const r = await fetch('http://localhost:5173/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', q) }); return r.ok ? name : 'fail'; };
export async function crawl(name, { s = 400, t = 0.8, up = 1.35, ahead = 70, step = 0.05, frames = 20, warm = 14, fov = 55, crops = null, label = '' } = {}) {
  const g = window.__game, r = g.level.road, tr = g.level.track, cam = g.camera, src = g.renderer.gl.domElement;
  const W = src.width, H = src.height;
  crops = crops || [[0.02, 0.36, 0.32, 0.24], [0.34, 0.30, 0.32, 0.20], [0.66, 0.36, 0.32, 0.24]];     // x, y, w, h as fractions: left roadside, distance, right roadside
  const grain = g.renderer.fx.uGrain.value; g.renderer.fx.uGrain.value = 0;
  const place = (ss) => {
    const a = r.pose(r.sStart + ss, t, {}), b = r.pose(r.sStart + ss + ahead, 0, {});
    g.level.focusS = r.sStart + ss; cam.position.set(a.x, tr.y(r.sStart + ss) + up, a.z); cam.up.set(0, 1, 0); cam.lookAt(b.x, tr.y(r.sStart + ss + ahead) + 0.8, b.z); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    g.level.update(1 / 60, g.time, cam, cam.position.clone()); g.level.scatter && g.level.scatter.update(r.sStart + ss, true);
    if (g.reflect && g.reflect.update) g.reflect.update(1 / 60, cam, { menu: false });
    g.renderer.render(1 / 60, g.time);
  };
  // park the car far behind so only scenery is in view
  const p0 = r.pose(r.sStart + Math.max(2, s - 60), 0, {}); g.veh.reset(p0.x, p0.z, p0.h, 0); g.veh.hintS = p0.s; g.syncCar && g.syncCar(0);
  for (let i = 0; i < warm; i++) place(s);
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  const grab = (c) => { const w = Math.round(c[2] * W), h = Math.round(c[3] * H); cv.width = w; cv.height = h; cx.drawImage(src, Math.round(c[0] * W), Math.round(c[1] * H), w, h, 0, 0, w, h); const d = cx.getImageData(0, 0, w, h).data, L = new Float32Array(w * h); for (let i = 0; i < w * h; i++) L[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]; return { L, w, h }; };
  const hp = ({ L, w, h }) => { const o = new Float32Array(w * h); for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { let a = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) a += L[(y + j) * w + x + i]; o[y * w + x] = L[y * w + x] - a / 25; } return o; };
  const prev = [], sum = crops.map(() => 0), detail = crops.map(() => 0);
  for (let f = 0; f < frames; f++) {
    place(s + f * step);
    crops.forEach((c, k) => { const h = hp(grab(c)); if (prev[k]) { let a = 0; for (let i = 0; i < h.length; i++) a += Math.abs(h[i] - prev[k][i]); sum[k] += a / h.length; } let dd = 0; for (let i = 0; i < h.length; i++) dd += Math.abs(h[i]); detail[k] += dd / h.length; prev[k] = h; });
  }
  // montage: native crops of the final (moving) frame
  const m = document.createElement('canvas'), cw = Math.round(crops[0][2] * W), ch = Math.round(crops[0][3] * H); m.width = cw * crops.length; m.height = ch + 26; const mx = m.getContext('2d');
  mx.fillStyle = '#000'; mx.fillRect(0, 0, m.width, m.height); crops.forEach((c, k) => mx.drawImage(src, Math.round(c[0] * W), Math.round(c[1] * H), cw, ch, k * cw, 26, cw, ch));
  mx.fillStyle = '#fff'; mx.font = '18px sans-serif'; mx.fillText((label || name) + '   flicker ' + sum.map((v) => (v / (frames - 1)).toFixed(2)).join(' / '), 8, 19);
  await post(name, m);
  g.renderer.fx.uGrain.value = grain;
  return { flicker: sum.map((v) => +(v / (frames - 1)).toFixed(3)), detail: detail.map((v) => +(v / frames).toFixed(2)), size: [W, H] };
}

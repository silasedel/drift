// [shade] shadow fill / detail meter. Per view: the scene-referred HDR frame (TAA output: lit scene x AO + haze, before
// exposure and the film curve) three times: A full light, F without the direct sun (sky / hemisphere / IBL fill, baked
// bounce, lamps), E without sun, sky fill and bounce (what is self-lit: sky, emissive, lamps, haze). From them:
//   fill    on sunlit surfaces, median F / A: the shade : sun luminance of the same surface (clear-day photos ~0.15-0.30)
//   shade   display (final sRGB) luma of surfaces in shadow: median, p10, share under code 20 (crushed), local detail
//   sunlit  display luma of sunlit surfaces: median
// The display shot lands in dev/shots/shade_<tag>_<map>_<view>.jpg.
//   const S = await import('/dev/shade_shots.js'); return await S.run('before');
import { GI_UNIFORMS } from '/src/run/lightmap.js';
const g = () => window.__game;
const VIEWS = {
  // chase points (fractions of the road) and one free camera off the side of the road looking along it
  default: [['chase', 0.22], ['chase', 0.58], ['side', 0.4]],
  karst: [['chase', 0.22], ['gal', 1700], ['side', 0.4]],
  city: [['chase', 0.22], ['chase', 0.58], ['side', 0.4]],
};
async function ready() {
  for (let i = 0; i < 200 && (!g() || ['boot', 'loading'].includes(g().state)); i++) await new Promise((r) => setTimeout(r, 250));
  await new Promise((r) => setTimeout(r, 1200));
  const G = g(); G.loop = () => {}; G.noAutoPause = true; G.muted = true;
  if (G.state === 'countdown') for (let i = 0; i < 400 && G.state === 'countdown'; i++) G.step(1 / 60);
  const R = G.renderer; if (R.drs) R.drs.on = false; R.pipe.setScale(1);
}
function place(kind, v) {
  const G = g(), r = G.level.road, tr = G.level.track, len = r.sFinish - r.sStart;
  if (kind === 'chase' || kind === 'gal') {
    const s = kind === 'gal' ? v : len * v, p = r.pose(r.sStart + s, 0, {});
    G.veh.reset(p.x, p.z, p.h, 14); G.veh.hintS = p.s; G.cam.init = false;
    for (let i = 0; i < 70; i++) G.step(1 / 60);
    return;
  }
  const s = len * v, a = r.pose(r.sStart + s, -11, {}), b = r.pose(r.sStart + s + 45, 5, {});
  const pc = r.pose(r.sStart + s + 14, 0, {}); G.veh.reset(pc.x, pc.z, pc.h, 0); G.veh.hintS = pc.s; for (let i = 0; i < 20; i++) G.step(1 / 60);
  G.level.focusS = r.sStart + s; G.camera.position.set(a.x, tr.y(r.sStart + s) + 3.5, a.z); G.camera.up.set(0, 1, 0);
  G.camera.lookAt(b.x, tr.y(r.sStart + s + 45) + 0.5, b.z); G.camera.updateMatrixWorld(true);
  for (const u of G.level.updaters || []) { try { u(0.3, G.time, G.camera); } catch (e) { /* */ } }
  G.level.update && G.level.update(0.016, G.time, G.camera, G.camera.position.clone()); G.level.scatter && G.level.scatter.update(r.sStart + s, true);
  if (G.reflect && G.reflect.update) G.reflect.update(0.016, G.camera);
}
function frames(n) { const G = g(); for (let i = 0; i < n; i++) G.renderer.render(0.016, G.time); }
function readHDR() {
  const P = g().renderer.pipe, T = P.targets, rt = T.hist ? T.hist[P.hi] : T.scene, w = rt.width, h = rt.height;
  const b = new Uint16Array(w * h * 4); g().renderer.gl.readRenderTargetPixels(rt, 0, 0, w, h, b);
  const L = new Float32Array(w * h), H = (v) => { const e = (v >> 10) & 31, m = v & 1023; return e === 0 ? m * 5.96e-8 : e === 31 ? 0 : Math.pow(2, e - 15) * (1 + m / 1024); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((h - 1 - y) * w + x) * 4; L[y * w + x] = 0.2126 * H(b[i]) + 0.7152 * H(b[i + 1]) + 0.0722 * H(b[i + 2]); }
  return { w, h, L };
}
function readLDR(w, h) {
  const src = g().renderer.gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, Y = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) Y[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
  return { Y, rgb: d };
}
async function saveShot(name) {
  const src = g().renderer.gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  await fetch('/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.92) });
}
const q = (a, p) => { if (!a.length) return null; const s = Float32Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const r2 = (v) => (v == null ? null : +v.toFixed(v < 1 ? 3 : 1));
export async function measure(name) {
  const G = g(), R = G.renderer, P = R.pipe, lv = G.level, sun = lv.sun, scn = lv.scene;
  const sun0 = sun.intensity, env0 = scn.environmentIntensity, hemi0 = lv.hemi.intensity, gis = GI_UNIFORMS.uGISun.value.clone();
  P.resetHistory(); frames(14);
  const A = readHDR(), D = readLDR(A.w, A.h); await saveShot(name);
  // fill only: the direct sun off (its bounce kept: GI_UNIFORMS.uGISun is only refreshed by the level's updaters)
  sun.intensity = 0; P.resetHistory(); frames(10); const F = readHDR();
  scn.environmentIntensity = 0; lv.hemi.intensity = 0; GI_UNIFORMS.uGISun.value.setRGB(0, 0, 0); P.resetHistory(); frames(8); const E = readHDR();
  sun.intensity = sun0; scn.environmentIntensity = env0; lv.hemi.intensity = hemi0; GI_UNIFORMS.uGISun.value.copy(gis);
  // the screen-space occlusion's share: the full frame again without it
  const ao0 = P.look.ao; P.look.ao = 0; P.resetHistory(); frames(10); const N = readHDR(); P.look.ao = ao0; P.resetHistory(); frames(8);
  const fill = [], aoSh = [], shY = [], suY = [], allY = [], det = [], w = A.w, h = A.h; let nSh = 0, nSu = 0, nSurf = 0, crushed = 0;
  for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) {
    const i = y * w + x, a = A.L[i], f = F.L[i], e = E.L[i];
    if (!(a > 1e-5) || e > 0.5 * f) continue;                 // self-lit (sky, lamps, emissive, haze) or black
    nSurf++; const sf = (a - f) / a, yd = D.Y[i];
    allY.push(yd);
    if (sf > 0.6) { nSu++; fill.push(f / a); suY.push(yd); }
    else if (sf < 0.06) { nSh++; shY.push(yd); if (yd < 20) crushed++; if (N.L[i] > 1e-5) aoSh.push(a / N.L[i]); det.push(Math.abs(yd - D.Y[i + 1]) + Math.abs(yd - D.Y[i + w])); }
  }
  return { name, surf: +(nSurf / (w * h)).toFixed(2), sunlit: +(nSu / Math.max(1, nSurf)).toFixed(2), shade: +(nSh / Math.max(1, nSurf)).toFixed(2),
    fill: r2(q(fill, 0.5)), fillP25: r2(q(fill, 0.25)), shadeY: r2(q(shY, 0.5)), shadeY10: r2(q(shY, 0.1)), sunY: r2(q(suY, 0.5)),
    crushed: +(crushed / Math.max(1, nSh)).toFixed(3), detail: r2(det.length ? det.reduce((s, v) => s + v, 0) / det.length : null),
    aoShade: r2(q(aoSh, 0.5)), aoShade10: r2(q(aoSh, 0.1)), allY: r2(q(allY, 0.5)), allY05: r2(q(allY, 0.05)), exp: P.readMeter ? P.readMeter().exposure : null };
}
export async function run(tag, only = null) {
  await ready(); const G = g(), id = G.mapId, out = [];
  const V = VIEWS[id] || VIEWS.default;
  for (let k = 0; k < V.length; k++) {
    if (only && !only.includes(k)) continue;
    place(V[k][0], V[k][1]);
    out.push(await measure(`shade_${tag}_${id}_${k}`));
  }
  return { map: id, q: G.renderer.qualityName, views: out };
}

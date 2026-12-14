// [gi] Before / after frames and GPU cost of the baked GI on one or more maps (muted, headless lock):
//   node tools/bake/gi_shots.mjs <map,map,...> <outDir> [port] [--perf] [--tier medium]
// Spots come from the bake itself: the darkest stretches of road (tunnels, under bridges), a half-shaded one (cliffs, cuttings),
// open road, plus the car on the road at the darkest and the open spot. Each view is rendered with the GI on and off in the
// same page (level.gi.setOn), so the pair differs only by the bake. --perf: GPU ms (dev/perf_bench.js run) with and without
// the bake (a second page load with ?nogi).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
const args = process.argv.slice(2), flag = (k) => args.includes(k), opt = (k, d) => (args.indexOf(k) >= 0 ? args[args.indexOf(k) + 1] : d);
const [mapsArg, outDir, port = '5402'] = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1] === '--tier'));
const tier = opt('--tier', 'medium');
const LOCK = '/tmp/dw_headless.lock'; let held = false;
const release = () => { if (held) { held = false; try { fs.rmdirSync(LOCK); } catch (e) { /* */ } } };
if (process.env.GI_HAVE_LOCK) held = true;
else while (true) { try { fs.mkdirSync(LOCK); held = true; break; } catch (e) { await new Promise((r) => setTimeout(r, 150)); } }
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(1); });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const out = {};
async function page(id, q) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await ctx.addInitScript((t) => { try { const K = 'driftworld.save.v1', s = JSON.parse(localStorage.getItem(K) || '{}'); s.settings = { ...(s.settings || {}), quality: t }; s.assistV3 = 1; localStorage.setItem(K, JSON.stringify(s)); } catch (e) { /* */ } }, tier);
  const p = await ctx.newPage(); const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' || /\[gi\]/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 400)));
  await p.goto(`http://127.0.0.1:${port}/?mute&dev${q}`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
  await p.evaluate((m) => window.__game.start(m), id);
  await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 240000 });
  await p.evaluate(async () => { const W = (await import('/dev/wave.js')).W; await W.ready(); W.play(); });
  return { p, ctx, errs };
}
try {
  for (const id of mapsArg.split(',')) {
    const dir = path.join(outDir, id); fs.mkdirSync(dir, { recursive: true });
    try {
    const { p, ctx, errs } = await page(id, '');
    const res = await p.evaluate(async () => {
      const g = window.__game, L = g.level, W = (await import('/dev/wave.js')).W, road = L.road, tr = L.track;
      if (!L.gi) return { err: 'no gi' };
      const ps = L.gi.probes;
      const sOf = (i) => ps.s0 + i * ps.step;
      // the probe's sky ratio facing up (green channel of the SH, evaluated at +y)
      const up = (i) => { const o = i * 54, c = (k) => ps.data[o + k * 3 + 1]; return 0.282095 * c(0) + 0.488603 * c(1) + 0.315392 * 2 * c(6); };
      const idx = []; for (let i = 0; i < ps.n; i++) { const s = sOf(i); if (s > road.sStart + 30 && s < road.sFinish - 30) idx.push(i); }
      idx.sort((a, c) => up(a) - up(c));
      const pick = [], far = (s) => pick.every((q) => Math.abs(q.s - s) > 160);
      for (const i of idx) { if (pick.length >= 2) break; if (up(i) < 0.75 && far(sOf(i))) pick.push({ k: 'dark' + pick.length, s: sOf(i), v: up(i) }); }
      const mid = idx.filter((i) => up(i) > 0.5 && up(i) < 0.85 && far(sOf(i))); if (mid.length) { const i = mid[Math.floor(mid.length / 2)]; pick.push({ k: 'half', s: sOf(i), v: up(i) }); }
      let open = idx.filter((i) => far(sOf(i))); if (!open.length) open = idx.filter((i) => pick.every((q) => Math.abs(q.s - sOf(i)) > 40));   // [gi] short maps
      if (open.length) { const i = open[Math.floor(open.length * 0.85)]; pick.push({ k: 'open', s: sOf(i), v: up(i) }); }
      const frame = async (pos, look) => {
        const cam = g.camera; cam.position.set(...pos); cam.up.set(0, 1, 0); cam.lookAt(...look); cam.fov = 60; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
        L.focusS = null; for (let k = 0; k < 6; k++) L.update(0.05, g.time, cam, cam.position.clone());
        L.scatter && L.scatter.update(L.focusS ?? 0, true); if (g.reflect && g.reflect.update) g.reflect.update(0.016, cam);
        for (let i = 0; i < 10; i++) g.renderer.render(0.016, g.time);
      };
      const grab = () => g.renderer.gl.domElement.toDataURL('image/jpeg', 0.9);
      const P = (s, t, upm) => { const q = road.pose(s, t, {}); return [q.x, tr.y(s) + upm, q.z]; };
      const shots = [];
      for (const sp of pick) {
        const views = { road: [P(sp.s - 16, -1.2, 1.8), P(sp.s + 12, 0.5, 1.0)], side: [P(sp.s - 4, -2.0, 1.6), P(sp.s + 10, 14, 2.5)], back: [P(sp.s + 14, 1.0, 2.2), P(sp.s - 12, -0.5, 1.0)] };
        for (const [vk, [a, c]] of Object.entries(views)) {
          L.focusS = sp.s; const pairs = {};
          for (const on of [false, true]) { L.gi.setOn(on); await frame(a, c); L.focusS = sp.s; pairs[on ? 'on' : 'off'] = grab(); }
          shots.push({ name: sp.k + '_' + vk, s: Math.round(sp.s), v: +sp.v.toFixed(2), ...pairs });
        }
      }
      // the car (chase camera) at the darkest and the open spot
      for (const sp of [pick[0], pick[pick.length - 1]].filter(Boolean)) {
        const pairs = {};
        for (const on of [false, true]) { L.gi.setOn(on); W.at(sp.s - road.sStart - 25, 0, 14); W.step(70); for (let i = 0; i < 6; i++) g.renderer.render(0.016, g.time); pairs[on ? 'on' : 'off'] = grab(); }
        shots.push({ name: 'car_' + sp.k, s: Math.round(sp.s), v: +sp.v.toFixed(2), ...pairs });
      }
      L.gi.setOn(true);
      return { picks: pick, shots, man: { bytes: L.gi.man.bytes, terrain: L.gi.man.terrain, road: L.gi.man.road && { w: L.gi.man.road.w, h: L.gi.man.road.h } } };
    });
    if (res.err) { console.log(id, res.err, errs); await ctx.close(); continue; }
    for (const s of res.shots) for (const k of ['off', 'on']) fs.writeFileSync(path.join(dir, `${s.name}_${k}.jpg`), Buffer.from(s[k].split(',')[1], 'base64'));
    const meta = { picks: res.picks, shots: res.shots.map((s) => ({ name: s.name, s: s.s, v: s.v })), man: res.man, errs };
    if (flag('--perf')) {
      const run = async (pg) => pg.evaluate(async (t) => { const P = await import('/dev/perf_bench.js'); const r = await P.run({ tiers: [t], frames: 14, stages: false, pr: 1 }); const T = r.tiers[t]; return { gpu: T.gpu, gpu90: T.gpu90, cpu: T.cpu && T.cpu.total }; }, tier);
      meta.perfOn = await run(p);
      await ctx.close();
      const B = await page(id, '&nogi'); meta.perfOff = await run(B.p); await B.ctx.close();
    } else await ctx.close();
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 1));
    out[id] = meta; console.log(id, JSON.stringify({ picks: meta.picks, perfOn: meta.perfOn, perfOff: meta.perfOff, errs: errs.slice(0, 5) }));
    } catch (e) { console.log(id, 'FAILED', String(e).slice(0, 300)); }
  }
} finally { await b.close(); release(); }

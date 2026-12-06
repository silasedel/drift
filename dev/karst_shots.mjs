// [karst] stills of Karst Peaks (muted headless Chromium, under /tmp/dw_headless.lock):
//   node dev/karst_shots.mjs <port> <tier> <shots.json>   shots: [{ name, s, t?, up?, yaw?, pitch?, fov? } (free camera) | { name, chase: s } | { perf: [0.1, 0.5, ...] } (GPU ms per frame)]
// Writes dev/shots/<name>.jpg through the dev server's /__shot hook; prints load time, errors and the map's info.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [port = '5182', tier = 'high', file] = process.argv.slice(2);
const list = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : [{ name: 'karst_chase0', chase: 60 }];
// [slots] either of the two headless slots, whichever is free (never both)
let SLOT = null; while (!SLOT) { for (const L of ['/tmp/dw_headless.lock', '/tmp/dw_headless.lock2']) { try { fs.mkdirSync(L); SLOT = L; break; } catch (e) { /* taken */ } } if (!SLOT) await new Promise((r) => setTimeout(r, 300)); }
const unlock = () => { try { fs.rmdirSync(SLOT); } catch (e) { /* gone */ } };
process.on('exit', unlock); process.on('SIGINT', () => { unlock(); process.exit(1); });
const VW = +(process.env.KARST_VW || 1280), VH = Math.round(VW * 9 / 16);
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: VW, height: VH } });
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type()[0] + ' ' + m.text().slice(0, 300)); if (m.text().startsWith('[karst]')) console.log(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 600)));
  if (process.env.KARST_Q) await p.addInitScript((q) => { try { localStorage.setItem('driftworld.save.v1', JSON.stringify({ settings: { quality: q }, assistV3: 1 })); } catch (e) { /* none */ } }, process.env.KARST_Q);   // load the map at this tier (its level detail too)
  await p.goto(`http://127.0.0.1:${port}/?mute&dev`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
  const t0 = Date.now();
  await p.evaluate((m) => window.__game.start(m), process.env.KARST_MAP || 'karst');
  await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 240000 });
  console.log('load', ((Date.now() - t0) / 1000).toFixed(1), 's');
  const out = await p.evaluate(async ({ list, tier }) => {
    const S = await import('/dev/sakura_polish.js'); await S.ready(tier); const res = [];
    const C = await import('/dev/cine_shots.js');
    const camAt = async (q) => {   // car parked at q.car, the camera free at q.s / q.t / q.up looking q.yaw off the road's heading, or at q.look (road s)
      const W = (await import('/dev/wave.js')).W, g = window.__game, L = g.level, r = L.road, tr = L.track; W.at(q.car); W.step(20);
      const p = r.pose(r.sStart + q.s, q.t || 0, {}), y = tr.y(r.sStart + q.s) + (q.up ?? 3); let a = p.h + (q.yaw || 0) * Math.PI / 180, el = (q.pitch || 0) * Math.PI / 180;
      if (q.look != null) { const t = r.pose(r.sStart + q.look, q.lookT || 0, {}), ty = tr.y(r.sStart + q.look) + (q.lookUp || 0); a = Math.atan2(t.x - p.x, t.z - p.z); el = Math.atan2(ty - y, Math.hypot(t.x - p.x, t.z - p.z)); }
      L.focusS = r.sStart + q.s; g.camera.position.set(p.x, y, p.z); g.camera.lookAt(p.x + Math.sin(a) * Math.cos(el) * 100, y + Math.sin(el) * 100, p.z + Math.cos(a) * Math.cos(el) * 100);
      g.camera.fov = q.fov || 60; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
      const hid = []; if (q.hide) L.root.traverse((o) => { if (o.visible && q.hide.some((h) => (o.name || '').startsWith(h))) { o.visible = false; hid.push(o); } });   // [karst4] q.hide: name prefixes to leave out of this still
      for (let i = 0; i < 6; i++) { L.update(0.016, g.time, g.camera, g.camera.position.clone()); L.scatter && L.scatter.update(r.sStart + q.s, true); g.renderer.render(0.016, g.time); }
      const out = await C.shot(q.name, q.w || 1280); for (const o of hid) o.visible = true; return out;
    };
    // [karstv2] q.js: page code run before the still (alone, without a name: just run it)
    for (const q of list) if (q.js && (await (async () => { await (new Function('g', 'return (async () => {' + q.js + '})()'))(window.__game); return !q.name; })())) continue; else if (q.car != null) res.push(await camAt(q)); else if (q.w) { await S.cam(q.name, q.s, q.t || 0, q.up ?? 1.6, q.yaw || 0, q.pitch || 0, q.fov || 60); res.push(await C.shot(q.name, q.w)); } else res.push(q.perf ? await S.perf(q.perf) : q.chase != null ? await S.chase(q.name, q.chase, q.t || 0) : await S.cam(q.name, q.s, q.t || 0, q.up ?? 1.6, q.yaw || 0, q.pitch || 0, q.fov || 60));
    const g = window.__game; return { res, info: g.level.karst || null, tier: g.renderer.qualityName };
  }, { list, tier });
  console.log(JSON.stringify(out));
  console.log('ERRORS', errs.filter((e) => e[0] !== 'w').length); errs.slice(0, 14).forEach((e) => console.log(' ', e));
} finally { await b.close(); unlock(); }

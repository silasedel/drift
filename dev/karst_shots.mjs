// [karst] stills of Karst Peaks (muted headless Chromium, under /tmp/dw_headless.lock):
//   node dev/karst_shots.mjs <port> <tier> <shots.json>   shots: [{ name, s, t?, up?, yaw?, pitch?, fov? } (free camera) | { name, chase: s } | { perf: [0.1, 0.5, ...] } (GPU ms per frame)]
// Writes dev/shots/<name>.jpg through the dev server's /__shot hook; prints load time, errors and the map's info.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [port = '5182', tier = 'high', file] = process.argv.slice(2);
const list = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : [{ name: 'karst_chase0', chase: 60 }];
while (true) { try { fs.mkdirSync('/tmp/dw_headless.lock'); break; } catch (e) { await new Promise((r) => setTimeout(r, 300)); } }
const unlock = () => { try { fs.rmdirSync('/tmp/dw_headless.lock'); } catch (e) { /* gone */ } };
process.on('exit', unlock); process.on('SIGINT', () => { unlock(); process.exit(1); });
const VW = +(process.env.KARST_VW || 1280), VH = Math.round(VW * 9 / 16);
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: VW, height: VH } });
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type()[0] + ' ' + m.text().slice(0, 300)); if (m.text().startsWith('[karst]')) console.log(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 600)));
  await p.goto(`http://127.0.0.1:${port}/?mute&dev`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
  const t0 = Date.now();
  await p.evaluate(() => window.__game.start('karst'));
  await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 240000 });
  console.log('load', ((Date.now() - t0) / 1000).toFixed(1), 's');
  const out = await p.evaluate(async ({ list, tier }) => {
    const S = await import('/dev/sakura_polish.js'); await S.ready(tier); const res = [];
    const C = await import('/dev/cine_shots.js');
    for (const q of list) if (q.w) { await S.cam(q.name, q.s, q.t || 0, q.up ?? 1.6, q.yaw || 0, q.pitch || 0, q.fov || 60); res.push(await C.shot(q.name, q.w)); } else res.push(q.perf ? await S.perf(q.perf) : q.chase != null ? await S.chase(q.name, q.chase, q.t || 0) : await S.cam(q.name, q.s, q.t || 0, q.up ?? 1.6, q.yaw || 0, q.pitch || 0, q.fov || 60));
    const g = window.__game; return { res, info: g.level.karst || null, tier: g.renderer.qualityName };
  }, { list, tier });
  console.log(JSON.stringify(out));
  console.log('ERRORS', errs.filter((e) => e[0] !== 'w').length); errs.slice(0, 14).forEach((e) => console.log(' ', e));
} finally { await b.close(); unlock(); }

// [fin] after the finish: the car coasts (no throttle) and the results camera circles it, widening. Muted, one headless slot.
//   node dev/smoke/finrig.mjs <port> <outdir> [map=harbor]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [port = '5321', out = '.', MAP = 'harbor'] = process.argv.slice(2);
const L = '/tmp/dw_headless.lock'; while (true) { try { fs.mkdirSync(L); break; } catch (e) { await new Promise((r) => setTimeout(r, 500)); } }
process.on('exit', () => { try { fs.rmdirSync(L); } catch (e) { /* */ } });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
  await p.goto(`http://127.0.0.1:${port}/?dev&mute&map=${MAP}`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot' && window.__game.menus, null, { timeout: 120000 });
  await p.evaluate((id) => window.__game.start(id), MAP);
  await p.waitForFunction(() => window.__game.state === 'play', null, { timeout: 180000 });
  await p.keyboard.down('ArrowUp'); await p.waitForTimeout(4000);
  await p.evaluate(() => window.__game.finish()); await p.waitForTimeout(300); await p.keyboard.up('ArrowUp');
  for (let i = 0; i < 14; i++) {
    const s = await p.evaluate(() => { const g = window.__game, v = g.veh, c = g.camera.position; return { st: g.state, kmh: Math.round(v.speed * 3.6), thr: +(v.throttle || 0).toFixed(2), camD: +Math.hypot(c.x - v.x, c.z - v.z).toFixed(1), camH: +(c.y - v.y).toFixed(1) }; });
    console.log((i * 1).toFixed(0) + 's', JSON.stringify(s));
    if (i === 4 || i === 13) await p.screenshot({ path: `${out}/fin_${i}.jpg`, quality: 70 });
    await p.waitForTimeout(1000);
  }
  console.log('errors', errs.length, errs.slice(0, 3));
} finally { await b.close(); }

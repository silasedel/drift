// screenshots at course distances: node dev/smoke/atshot.mjs <port> <outdir> <map> <expr for s list, uses Z=track.tube, tr>
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [port, out, MAP, EXPR] = process.argv.slice(2);
const L = '/tmp/dw_headless.lock'; while (true) { try { fs.mkdirSync(L); break; } catch (e) { await new Promise((r) => setTimeout(r, 500)); } }
process.on('exit', () => { try { fs.rmdirSync(L); } catch (e) {} });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await p.addInitScript(() => { localStorage.setItem('driftworld.lb.name', 'tester'); });
  await p.goto(`http://127.0.0.1:${port}/?dev&mute&map=${MAP}`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot' && window.__game.menus, null, { timeout: 120000 });
  await p.evaluate((m) => window.__game.start(m), MAP);
  await p.waitForFunction(() => window.__game.state === 'play', null, { timeout: 180000 });
  const ss = await p.evaluate((e) => { const tr = window.__game.level.track, Z = tr.tube; return eval(e); }, EXPR);
  let n = 0;
  for (const s of ss) {
    await p.evaluate((s) => { const g = window.__game; g.placeOnRoad(s); g.cam.init = false; }, s);
    await p.keyboard.down('ArrowUp'); await p.waitForTimeout(1500); await p.keyboard.up('ArrowUp'); await p.waitForTimeout(300);
    await p.screenshot({ path: `${out}/at_${MAP}_${n++}.jpg`, quality: 70 });
  }
  console.log(MAP, JSON.stringify(ss.map((x) => Math.round(x))), 'errors', errs.length, errs.slice(0, 2));
} finally { await b.close(); }

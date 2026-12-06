// [highland] Run a page-side script on a loaded map in headless Chromium (muted), under the machine-wide headless lock.
// Like run_page.mjs, but any returned value that is a data: URL (an image) is written to <outDir>/<key>.jpg instead of printed.
//   node dev/highland_run.mjs <mapId> <script.js> <outDir> [port] [WxH] [quality]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [mapId, file, outDir = '.', port = '5185', size = '1280x720', quality = ''] = process.argv.slice(2);
const [VW, VH] = size.split('x').map(Number);
const body = fs.readFileSync(file, 'utf8');
let lock = null;   // two machine-wide slots: /tmp/dw_headless.lock and /tmp/dw_headless.lock2 (take a free one, never both)
const t0 = Date.now(); while (!lock) { for (const L of ['/tmp/dw_headless.lock', '/tmp/dw_headless.lock2']) { try { fs.mkdirSync(L); lock = L; break; } catch (e) {} } if (lock) break; if (Date.now() - t0 > 120 * 60e3) throw new Error("lock timeout"); await new Promise((r) => setTimeout(r, 400)); }
console.log('lock after', ((Date.now() - t0) / 1000).toFixed(0), 's');
const release = () => { try { fs.rmdirSync(lock); } catch (e) {} };
process.on('exit', release); for (const sg of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sg, () => { release(); process.exit(1); });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: VW, height: VH } });
  const errs = [];
  p.on('console', (m) => { const t = m.text(); if (m.type() === 'error') errs.push(t.slice(0, 400)); if (t.startsWith('[run]') || t.includes('[highland]')) console.log(t.slice(0, 400)); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 600)));
  await p.goto(`http://127.0.0.1:${port}/?mute&dev${quality ? '&q=' + quality : ''}`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
  await p.evaluate((id) => window.__game.start(id), mapId);
  await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 300000 });
  const out = await p.evaluate(`(async () => { ${body} })()`);
  fs.mkdirSync(outDir, { recursive: true });
  const res = {};
  for (const [k, v] of Object.entries(out || {})) {
    if (typeof v === 'string' && v.startsWith('data:image')) { fs.writeFileSync(`${outDir}/${k}.jpg`, Buffer.from(v.split(',')[1], 'base64')); res[k] = 'saved'; } else res[k] = v;
  }
  console.log(JSON.stringify(res, null, 1));
  console.log('ERRORS', errs.length); errs.slice(0, 12).forEach((e) => console.log(' ', e));
} finally { await b.close(); release(); }

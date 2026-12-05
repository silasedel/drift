// [uiv2] Re-shoot car-grid thumbnails headless (muted, one Chromium; take /tmp/dw_headless.lock first). Needs the DEV
// server (its POST /__shot writes dev/shots/thumb_<id>.jpg); then: python3 -P tools/cars/scripts/thumbs.py . <ids...>
//   node dev/thumbs_run.mjs [port] id1,id2,...
import { chromium } from 'playwright-core';
const [PORT = '5304', IDS = ''] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 200)));
  await p.goto(`http://127.0.0.1:${PORT}/?dev&mute`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
  for (let i = 0; i < 25 && (await p.evaluate(() => window.__game.state)) !== 'menu'; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(500); }
  await p.evaluate(() => { const m = document.querySelector('.fm-modal'); if (m) { const bt = m.querySelector('.fm-b.primary') || m.querySelector('button'); bt && bt.click(); } });
  await p.evaluate(async () => { const g = window.__game; if (g._garageP) await g._garageP; });
  const out = await p.evaluate(async (ids) => (await import('/dev/garage_shots.js')).thumbs(ids.split(',').filter(Boolean)), IDS);
  console.log('thumbs', JSON.stringify(out));
} finally { await b.close(); }

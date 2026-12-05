// [outback] Map-select screenshot (the CIRCUIT column now holds three maps). Muted headless; take /tmp/dw_headless.lock first.
//   node dev/outback_menu.mjs [port] [out.png]
import { chromium } from 'playwright-core';
const [port = '5186', out = 'dev/shots/ob_menu.png'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
  await p.goto(`http://localhost:${port}/?mute&dev`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.menus && !['boot', 'loading'].includes(window.__game.state), null, { timeout: 120000 });
  await p.waitForTimeout(1500);
  if (await p.$('.lb-in')) { await p.fill('.lb-in', 'TESTER'); const sb = await p.$('.fm-modal .fm-b.primary, .fm-b.primary'); if (sb) await sb.click(); await p.waitForTimeout(500); }
  await p.evaluate(() => { const g = window.__game; g.save.map = 'outback'; document.querySelectorAll('.fm-modal, .modal').forEach((m) => m.remove()); g.menus.mapsPage(); });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: out });
  const cards = await p.evaluate(() => [...document.querySelectorAll('.mp-col')].map((c) => [...c.querySelectorAll('.mp-name')].map((n) => n.textContent).join(' | ')));
  console.log(JSON.stringify(cards)); console.log('ERRORS', errs.length, errs.slice(0, 3));
} finally { await b.close(); }

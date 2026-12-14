// [damfix] Run a page-side script on a loaded map in headless Chromium (muted). Takes the headless lock itself.
//   node dev/run_page.mjs <mapId> <script.js> [port]   (the script's body runs as an async function in the page; its return value is printed as JSON)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [mapId, file, port = '5173'] = process.argv.slice(2);
const body = fs.readFileSync(file, 'utf8');
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 400)); if (m.text().startsWith('[run]')) console.log(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 600)));
  await p.goto(`http://localhost:${port}/?mute&dev${process.env.QS || ""}`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
  await p.evaluate((id) => window.__game.start(id), mapId);
  await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 180000 });
  const out = await p.evaluate(`(async () => { ${body} })()`);
  console.log(JSON.stringify(out, null, 1));
  console.log('ERRORS', errs.length); errs.slice(0, 10).forEach((e) => console.log(' ', e));
} finally { await b.close(); }

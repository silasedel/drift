// [artd] run_page.mjs with the headless lock and options: node dev/artd_run.mjs <map> <script.js> <port> '<json opts>'
//   The JSON lands in localStorage 'artd' before the page loads (dev/artd_cap.js reads it). Muted (?mute&dev, --mute-audio).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [mapId, file, port = '5341', opts = '{}'] = process.argv.slice(2);
const body = fs.readFileSync(file, 'utf8');
const LOCK = '/tmp/dw_headless.lock';
for (;;) { try { fs.mkdirSync(LOCK); break; } catch (e) { await new Promise((r) => setTimeout(r, 120)); } }
const release = () => { try { fs.rmdirSync(LOCK); } catch (e) {} };
process.on('SIGINT', () => { release(); process.exit(1); });
let b;
try {
  b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 400)); if (m.text().startsWith('[run]')) console.log(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 600)));
  await p.addInitScript((o) => { try { localStorage.setItem('artd', o); } catch (e) {} }, opts);
  await p.goto(`http://127.0.0.1:${port}/?mute&dev`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
  await p.evaluate((id) => window.__game.start(id), mapId);
  await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 180000 });
  const out = await p.evaluate(`(async () => { ${body} })()`);
  console.log(JSON.stringify(out, null, 1));
  console.log('ERRORS', errs.length); errs.slice(0, 10).forEach((e) => console.log(' ', e));
} finally { if (b) await b.close(); release(); }

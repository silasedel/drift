import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [port, out] = process.argv.slice(2);
const L = '/tmp/dw_headless.lock'; while (true) { try { fs.mkdirSync(L); break; } catch (e) { await new Promise((r) => setTimeout(r, 500)); } }
process.on('exit', () => { try { fs.rmdirSync(L); } catch (e) {} });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
try {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await p.goto(`http://127.0.0.1:${port}/?dev&mute`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot' && window.__game.menus, null, { timeout: 60000 }).catch(() => console.log('TIMEOUT', errs));
  await p.waitForTimeout(5000);
  await p.evaluate(() => { localStorage.setItem('driftworld.lb.name', 'tester'); document.querySelectorAll('.fm-modal').forEach((m) => m.remove()); const M = window.__game.menus; try { M.settingsPage(); } catch (e) { console.error('SP ' + e.stack); } });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/settings.jpg`, quality: 70 });
  console.log('errors', errs);
} finally { await b.close(); }

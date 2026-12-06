// [ring2] (void round) load THE RING muted and print every warning / error and the dressing's stats (take the headless lock first)
//   node dev/ring_err.mjs [port]
import { chromium } from 'playwright-core';
const port = process.argv[2] || '5302';
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 800, height: 450 } });
  p.on('console', (m) => { const t = m.text(); if ((m.type() === 'warning' || m.type() === 'error') && !/GPU stall|WebGL/.test(t)) console.log(m.type(), t.slice(0, 800)); });
  p.on('pageerror', (e) => console.log('PAGEERR', String(e.stack || e).slice(0, 800)));
  await p.goto(`http://127.0.0.1:${port}/?mute&dev`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
  await p.evaluate(() => window.__game.start('ring'));
  await p.waitForFunction(() => ['countdown', 'play'].includes(window.__game.state), null, { timeout: 240000 });
  console.log(JSON.stringify(await p.evaluate(() => { const L = window.__game.level; return { stats: L.ringStats, breach: L.ringBreach, tech: L.ringTech, road: L.ringRoadside }; })).slice(0, 2000));
} finally { await b.close(); }

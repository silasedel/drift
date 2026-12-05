// [smoke] results-screen LEADERBOARD column + LEADERBOARDS page screenshot (medal art, 10 places). Muted.  node dev/smoke/lbshot.mjs <outdir>
import { chromium } from 'playwright-core';
const out = process.argv[2] || '.';
const b = await chromium.launch({ args: ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 300)));
  await p.goto('http://localhost:5195/?mute', { waitUntil: 'load' });
  for (let i = 0; i < 40; i++) { await p.waitForTimeout(1500); if (await p.evaluate(() => window.__game && window.__game.menus && !window.__game.booting)) break; }
  await p.evaluate(() => { try { localStorage.setItem('driftworld.lb.name', 'SILAS'); } catch (e) {} const g = window.__game; g.save.bests.sakura = { score: 12345, stars: 0, time: 300 }; g.menus.showResults({ map: 'sakura', score: 12345, car: g.save.car, stats: {} }); });
  await p.waitForTimeout(2500); await p.evaluate(() => { const b = [...document.querySelectorAll('.rs-lbp button')].find(x => /SKIP/.test(x.textContent)); b && b.click(); }); await p.waitForTimeout(1200); await p.screenshot({ path: out + '/lb_results.jpg', quality: 80 });
  console.log('rows', await p.evaluate(() => document.querySelectorAll('.lbp-r:not(.empty)').length), 'medalImgs', await p.evaluate(() => [...document.querySelectorAll('.lbp-m img')].filter(i => i.complete && i.naturalWidth > 0).length));
  await p.evaluate(() => { const g = window.__game, M = g.menus; const b = [...document.querySelectorAll('button')].find(x => /^MENU$/.test(x.textContent.trim())); b && b.click(); });
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /LEADERBOARDS/.test(x.textContent)); b && b.click(); });
  await p.waitForTimeout(2500); await p.screenshot({ path: out + '/lb_page.jpg', quality: 80 });
  console.log(errs.join('\n'));
} finally { await b.close(); }

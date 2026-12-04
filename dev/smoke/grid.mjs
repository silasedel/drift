// [smoke] Car grid page: screenshots grid1.jpg / grid2.jpg (after a scroll) and prints each card's thumbnail filter / class.
// Needs the game at http://localhost:5195. Muted: ?mute + --mute-audio.   node dev/smoke/grid.mjs
import { chromium } from 'playwright-core';
const b = await chromium.launch({ args: ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.addInitScript(() => { try { localStorage.setItem('driftworld.lb.name', 'TESTER'); } catch (e) {} });
  await p.goto('http://localhost:5195/?mute', { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 }).catch(()=>{});
  for (let i=0;i<20 && (await p.evaluate(()=>window.__game.state))!=="menu";i++){ await p.keyboard.press("Enter"); await p.waitForTimeout(700);}
  await p.evaluate(() => { const m = window.__game.menus; m.push(() => m.carGridPage()); });
  await p.waitForTimeout(9000);
  await p.screenshot({ path: 'grid1.jpg', quality: 70 });
  await p.mouse.wheel(0, 900); await p.waitForTimeout(4000);
  await p.screenshot({ path: 'grid2.jpg', quality: 70 });
  console.log(await p.evaluate(() => [...document.querySelectorAll('.cg-card')].map(c => { const i = c.querySelector('img'); return (c.className.includes('locked') ? 'L:' : '') + (i && getComputedStyle(i).filter) + '|' + (c.querySelector('.cg-thumb').className); }).filter((x,k,a)=>a.indexOf(x)===k)));
} finally { await b.close(); }

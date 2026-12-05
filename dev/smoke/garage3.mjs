// [smoke] Opens the garage page, steps through 12 cars (E key), screenshots garage_check.jpg and prints 'showroom true' and
// 'garage errors <n>'. Needs the game at http://localhost:5195 (or --port / PORT). Muted: ?mute + --mute-audio.   node dev/smoke/garage3.mjs
import { chromium } from 'playwright-core';
// [smoke] port: --port N or env PORT (default 5195, what dev/smoke/publish.sh serves)
const argv = process.argv.slice(2), pi = argv.indexOf('--port'), PORT = +(pi >= 0 ? argv.splice(pi, 2)[1] : process.env.PORT || 5195);
const b = await chromium.launch({ args: ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.stack||e).slice(0, 400))); p.on('console', m => { if (m.type()==='error') errs.push(m.text().slice(0,300)); });
  await p.goto(`http://localhost:${PORT}/?mute`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game, null, { timeout: 120000 }); console.log('keys', await p.evaluate(() => typeof window.__game.menus + ' ' + Object.keys(window.__game).slice(0,40).join(',')));
  await p.waitForFunction(() => window.__game.state !== "boot", null, { timeout: 90000 }).catch(()=>{});
  for (let i=0;i<20 && (await p.evaluate(()=>window.__game.state))!=="menu";i++){ await p.keyboard.press("Enter"); await p.waitForTimeout(700);} console.log("state", await p.evaluate(() => window.__game.state));
  await p.evaluate(() => { const m = window.__game.menus; m.push(() => m.garagePage()); });
  await p.waitForTimeout(6000);
  for (let i = 0; i < 12; i++) { await p.keyboard.press('e'); await p.waitForTimeout(1800); }
  await p.screenshot({ path: 'garage_check.jpg', quality: 70 });
  console.log('showroom', await p.evaluate(() => !!window.__game.showroomOn)); console.log('garage errors', errs.length, errs.slice(0, 5));
} finally { await b.close(); }

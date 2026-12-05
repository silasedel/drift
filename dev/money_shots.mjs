// [uiv2] The money chip on every screen it appears on (muted, one headless Chromium; take /tmp/dw_headless.lock first).
//   node dev/money_shots.mjs [port=5304] [outdir=.] [tag=a] [views=desk,phone,land]
// desk = 1600x900, phone = 390x844 portrait touch, land = 844x390 landscape touch. Shots: <outdir>/<tag>_<view>_<screen>.jpg
// Also prints, per view and screen, every on-screen box the chip overlaps (the lobby badge, the page head's title / tabs).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [PORT = '5304', OUT = '.', TAG = 'a', VIEWS = 'desk,phone,land'] = process.argv.slice(2), BASE = `http://127.0.0.1:${PORT}`;
const VP = {
  desk: { viewport: { width: 1600, height: 900 } },
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  land: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
};
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const errs = [];
const SHOP = '/src/drift/ui/shop.js';
// what the chip overlaps: visible leaf-ish elements (text, buttons, badge) whose rects intersect a chip's rect
const overlaps = (p) => p.evaluate(() => {
  const out = [];
  for (const chip of document.querySelectorAll('.fm-money')) {
    const r = chip.getBoundingClientRect(); if (!r.width) continue;
    const cands = [...document.querySelectorAll('.mp-badge:not([hidden]), .fm-head h2, .fm-head .fm-title, .fm-head button, .fm-head .cg-tabs, .fm-back, .fm-keyhint, .fm-logo, .fm-list .fm-b, .hud-score, .fm-sub, h1, h2')]
      .filter((e) => !chip.contains(e) && !e.contains(chip));
    for (const e of cands) {
      const q = e.getBoundingClientRect(); if (!q.width || !q.height) continue;
      const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
      const ix = Math.min(r.right, q.right) - Math.max(r.left, q.left), iy = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
      if (ix > 1 && iy > 1) out.push(`${e.className || e.tagName} ${Math.round(ix)}x${Math.round(iy)}`);
    }
    if (r.right > innerWidth + 0.5 || r.left < -0.5) out.push(`offscreen x ${Math.round(r.left)}..${Math.round(r.right)} of ${innerWidth}`);
  }
  return out;
});
try {
  for (const v of VIEWS.split(',')) {
    const ctx = await b.newContext(VP[v]); const p = await ctx.newPage();
    await ctx.addInitScript(() => { try { localStorage.setItem('dw_name_qa', '1'); } catch (e) { /* */ } });
    p.on('pageerror', (e) => errs.push(`[${v}] PAGEERR ` + String(e).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error') errs.push(`[${v}] ` + m.text().slice(0, 200)); });
    const shot = async (n) => {
      fs.writeFileSync(`${OUT}/${TAG}_${v}_${n}.jpg`, await p.screenshot({ type: 'jpeg', quality: 85 }));
      const o = await overlaps(p); console.log(`${v} ${n}: ${o.length ? 'OVERLAP ' + o.join(' | ') : 'clear'}`);
    };
    await p.goto(`${BASE}/?mute`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
    await p.waitForTimeout(800);
    await shot('title');
    for (let i = 0; i < 25 && (await p.evaluate(() => window.__game.state)) !== 'menu'; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(600); }
    await p.waitForTimeout(1500);
    // a first visit asks for a driver name: fill it in
    await p.evaluate(() => { const m = document.querySelector('.fm-modal'); if (!m) return; const i = m.querySelector('input'); if (i) { i.value = 'QA'; i.dispatchEvent(new Event('input', { bubbles: true })); } const bt = m.querySelector('.fm-b.primary') || m.querySelector('button'); bt && bt.click(); });
    await p.waitForTimeout(900);
    await p.evaluate(() => { const g = window.__game; g.save.career.money = 12450; g.menus.showMain(); });
    await p.waitForTimeout(2600); await shot('main');
    await p.evaluate(async (S) => { const g = window.__game; g.career.earn(3200); const m = await import(S); m.refreshMoney(g.menus, true); }, SHOP);
    await p.waitForTimeout(300); await shot('main_earn');
    await p.waitForTimeout(1800);
    await p.evaluate(() => { const M = window.__game.menus; M.push(() => M.mapsPage()); }); await p.waitForTimeout(1400); await shot('maps');
    await p.evaluate(() => { const M = window.__game.menus; M.back(); M.push(() => M.garagePage()); }); await p.waitForTimeout(6000); await shot('garage');
    await p.evaluate(() => { const M = window.__game.menus; M.push(() => M.carGridPage()); }); await p.waitForTimeout(1500); await shot('grid');
    await p.evaluate(async (S) => { const M = window.__game.menus; M.back(); const m = await import(S); M.push(() => m.modShopPage(M)); }, SHOP); await p.waitForTimeout(1800); await shot('mods');
    await p.evaluate(async (S) => { const g = window.__game; g.career.spend(1100); const m = await import(S); m.refreshMoney(g.menus, true); }, SHOP);
    await p.waitForTimeout(300); await shot('mods_spend');
    await p.waitForTimeout(1500);
    await p.evaluate(async (S) => { const M = window.__game.menus; M.back(); const m = await import(S); M.push(() => m.paintShopPage(M)); }, SHOP); await p.waitForTimeout(1800); await shot('paint');
    // a lobby badge in the corner (the player is in a multiplayer lobby) over the main screen
    await p.evaluate(() => { const g = window.__game; g.menus.showMain(); const bd = document.querySelector('.mp-badge'); if (bd) { bd.hidden = false; bd.classList.remove('ingame'); bd.innerHTML = bd.innerHTML || '<i class="dot"></i><b>LOBBY</b><span>QA-123</span>'; } });
    await p.waitForTimeout(2600); await shot('main_lobby');
    await ctx.close();
  }
} finally { await b.close(); console.log('ERRORS', errs.length); for (const e of errs.slice(0, 20)) console.log(e); }

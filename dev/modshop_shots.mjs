// [modshop] The MOD SHOP on desktop and a landscape phone: every section / row, a part previewed on the car, the stats
// (muted, one headless Chromium; take /tmp/dw_headless.lock first).
//   node dev/modshop_shots.mjs [port=5312] [outdir=.] [tag=a] [car=s13] [views=desk,land]
// Old shop (categories): one shot per category. New shop (.ms-row rows): one shot per row with its first non-fitted option
// focused (the preview on the car), plus a shot after fitting it.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [PORT = '5312', OUT = '.', TAG = 'a', CAR = 's13', VIEWS = 'desk,land'] = process.argv.slice(2), BASE = `http://127.0.0.1:${PORT}`;
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const errs = [];
try {
  for (const v of VIEWS.split(',')) {
    const ctx = await b.newContext(v === 'desk' ? { viewport: { width: 1600, height: 900 } } : { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => { try { localStorage.setItem('driftworld.lb.name', 'QA TESTER'); } catch (e) { /* */ } });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(`[${v}] PAGEERR ` + String(e.stack || e).slice(0, 300)));
    p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|mqtt/i.test(m.text())) errs.push(`[${v}] ` + m.text().slice(0, 200)); });
    const shot = async (n) => fs.writeFileSync(`${OUT}/${TAG}_${v}_${n}.jpg`, await p.screenshot({ type: 'jpeg', quality: 84 }));
    await p.goto(`${BASE}/?mute`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
    for (let i = 0; i < 25 && (await p.evaluate(() => window.__game.state)) !== 'menu'; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(500); }
    await p.waitForTimeout(1000);
    await p.evaluate(() => { const m = document.querySelector('.fm-modal'); if (!m) return; const i = m.querySelector('input'); if (i) i.value = 'QA'; const bt = m.querySelector('.fm-b.primary') || m.querySelector('button'); bt && bt.click(); });
    if (v === 'desk') {   // the icon set, on its own
      await p.evaluate(async () => { const m = await import('/src/drift/ui/modicons.js'); const d = document.createElement('div'); d.id = 'iconsheet';
        d.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#111216;color:#eee;display:grid;grid-template-columns:repeat(10,1fr);gap:14px;padding:24px;font:12px sans-serif';
        d.innerHTML = '<style>#iconsheet svg{width:100%;height:100%;display:block}</style>' + m.ICON_NAMES.map((n) => `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><div style="width:64px;height:64px">${m.MI(n, '#c8902e')}</div>${n}</div>`).join(''); document.body.appendChild(d); });
      await p.waitForTimeout(300); await shot('icons'); await p.evaluate(() => document.getElementById('iconsheet').remove());
    }
    await p.evaluate((c) => { const M = window.__game.menus; M.push(() => M.garagePage()); window.__game.selectCar(c); }, CAR);
    await p.waitForFunction((c) => window.__game.modelId === c && !window.__game._carPend && window.__game.garageOn, CAR, { timeout: 60000 });
    await p.waitForTimeout(1500);
    await p.evaluate(async () => { const M = window.__game.menus, m = await import('/src/drift/ui/shop.js'); M.push(() => m.modShopPage(M)); });
    await p.waitForTimeout(2500);
    const isNew = await p.evaluate(() => !!document.querySelector('.ms-row'));
    if (!isNew) {
      const n = await p.evaluate(() => document.querySelectorAll('.sh-cat').length);
      for (let i = 0; i < n; i++) {
        const name = await p.evaluate((i) => { const b = document.querySelectorAll('.sh-cat')[i]; b.click(); return b.textContent.trim().toLowerCase().replace(/[^a-z]+/g, '_'); }, i);
        await p.waitForTimeout(1200); await shot('cat_' + name);
      }
    } else {
      const tabs = await p.evaluate(() => [...document.querySelectorAll('.ms-tab')].filter((t) => t.dataset.tab === 'perf' || t.dataset.tab === 'looks').map((t) => t.dataset.tab));
      for (const tab of tabs) {
        await p.evaluate((t) => document.querySelector(`.ms-tab[data-tab="${t}"]`).click(), tab); await p.waitForTimeout(800);
        const rows = await p.evaluate(() => [...document.querySelectorAll('.ms-row')].map((r) => r.dataset.row));
        console.log(v, tab, 'rows', rows.join(','));
        for (const r of rows) {
          await p.evaluate((r) => { const el = document.querySelector(`.ms-row[data-row="${r}"]`); el.click(); }, r); await p.waitForTimeout(500);
          // focus the first option that is not fitted: its preview on the car and its stats
          const opt = await p.evaluate(() => { const M = window.__game.menus, o = [...document.querySelectorAll('.ms-opt')].find((x) => !x.classList.contains('on')); if (!o) return null; M.setFocus(o, true); return o.dataset.opt; });
          await p.waitForTimeout(1600); await shot(`${tab}_${r}`);
          console.log(v, tab, r, 'preview', opt);
        }
      }
    }
    await ctx.close();
  }
} finally { await b.close(); console.log('ERRORS', errs.length); for (const e of errs.slice(0, 20)) console.log(e); }

// [hudfit] HUD layout check at common viewports: a map started, the countdown run out, a screenshot per viewport plus the
// menu at one desktop size; prints the bounding boxes of the top-right score block and of anything fixed in the top-right
// corner. Muted (?mute + --mute-audio), takes /tmp/dw_headless.lock itself.
//   node dev/hud_shots.mjs <port> <outDir> <tag> [mapId]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [port = '5189', out = '.', tag = 'hud', mapId = 'sakura'] = process.argv.slice(2);
const LOCK = '/tmp/dw_headless.lock'; let held = false;
const release = () => { if (held) { held = false; try { fs.rmdirSync(LOCK); } catch (e) { /* gone */ } } };
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { release(); process.exit(1); });
while (true) { try { fs.mkdirSync(LOCK); held = true; break; } catch (e) { await new Promise((r) => setTimeout(r, 300)); } }
fs.mkdirSync(out, { recursive: true });
const VP = [
  { n: 'phone_land', w: 844, h: 390, dpr: 3, touch: true },
  { n: 'phone_port', w: 390, h: 844, dpr: 3, touch: true },
  { n: '1280x720', w: 1280, h: 720, dpr: 1 },
  { n: '1600x900', w: 1600, h: 900, dpr: 1 },
  { n: '2560x1440', w: 2560, h: 1440, dpr: 1 },
];
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  for (const v of VP) {
    const ctx = await b.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: v.dpr, isMobile: !!v.touch, hasTouch: !!v.touch });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    await p.addInitScript(() => { try { localStorage.setItem('driftworld.lb.name', 'HUD CHECK'); } catch (e) { /* */ } });   // no first-run name prompt
    await p.goto(`http://127.0.0.1:${port}/?mute&dev`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 90000 });
    if (v.n === '1600x900') { await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/${tag}_menu_${v.n}.png` }); }
    await p.evaluate((id) => window.__game.start(id), mapId);
    await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 180000 });
    await p.evaluate(async () => { const W = (await import('/dev/wave.js')).W; await W.ready(); W.play(); window.__game.menus.hideAll(); W.step(30); window.__game.renderer.render(0.016, window.__game.time); });
    await p.waitForTimeout(300);
    const boxes = await p.evaluate(() => {
      const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; };
      const tr = document.querySelector('.dh-tr'), sk = document.querySelector('.dh-sk');
      const fixed = [...document.querySelectorAll('body *')].filter((e) => { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return false; const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.right > innerWidth - 60 && b.top < 60 && b.width < 120 && (s.position === 'fixed' || s.position === 'absolute'); }).map((e) => e.className + ' ' + JSON.stringify(r(e)));
      return { view: [innerWidth, innerHeight], tr: r(tr), scoreLabel: r(sk), labelText: sk && sk.textContent, cornerFixed: fixed.slice(0, 8) };
    });
    await p.screenshot({ path: `${out}/${tag}_${v.n}.png` });
    console.log(JSON.stringify({ vp: v.n, ...boxes, errs }));
    await ctx.close();
  }
} finally { await b.close(); release(); }

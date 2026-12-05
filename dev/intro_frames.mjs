// [uiv2] Frame sequence of the title drop (TitleIntro.play('full')), deterministic: every Web Animation on the page is
// paused and scrubbed to t ms after the start, then photographed. Muted, one headless Chromium (/tmp/dw_headless.lock).
//   node dev/intro_frames.mjs [port=5304] [outdir=.] [tag=a] [step=80] [until=1700]
// Writes <outdir>/<tag>_intro_<t>.jpg and prints when each element lands and the flash's peak opacity.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [PORT = '5304', OUT = '.', TAG = 'a', STEP = '80', UNTIL = '1700'] = process.argv.slice(2), BASE = `http://127.0.0.1:${PORT}`;
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); const p = await ctx.newPage();
  await p.goto(`${BASE}/?mute`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
  for (let i = 0; i < 25 && (await p.evaluate(() => window.__game.state)) !== 'menu'; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(600); }
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const m = document.querySelector('.fm-modal'); if (m) { const i = m.querySelector('input'); if (i) i.value = 'QA'; const bt = m.querySelector('.fm-b.primary') || m.querySelector('button'); bt && bt.click(); } });
  await p.waitForTimeout(3000);
  const info = await p.evaluate(() => {
    const g = window.__game; g.menus.showMain(); g.intro.play('full');
    const A = document.getAnimations(); for (const a of A) a.pause();
    const end = Math.max(...A.map((a) => { const t = a.effect.getComputedTiming(); return t.endTime; }));
    const fl = document.querySelector('.dwi-flash'), fa = A.find((a) => a.effect.target === fl);
    const kf = fa ? fa.effect.getKeyframes().map((k) => +k.opacity) : [];
    const T = (sel) => { const el = document.querySelector(sel); const a = A.filter((x) => x.effect.target === el); return a.length ? Math.round(Math.max(...a.map((x) => x.effect.getComputedTiming().endTime))) : null; };
    const btn = [...document.querySelectorAll('.fm-list > .fm-btn')].map((el) => Math.round(Math.max(...A.filter((x) => x.effect.target === el).map((x) => x.effect.getComputedTiming().endTime))));
    return { n: A.length, end: Math.round(end), logo: T('.fm-logo'), qr: T('.fm-pairqr'), btns: btn, flash: fa && { peak: Math.max(...kf), dur: fa.effect.getComputedTiming().duration, delay: fa.effect.getComputedTiming().delay } };
  });
  console.log(JSON.stringify(info));
  for (let t = 0; t <= +UNTIL; t += +STEP) {
    await p.evaluate((t) => { for (const a of document.getAnimations()) { a.currentTime = t; } }, t);
    await p.waitForTimeout(60);
    fs.writeFileSync(`${OUT}/${TAG}_intro_${String(t).padStart(4, '0')}.jpg`, await p.screenshot({ type: 'jpeg', quality: 80 }));
  }
} finally { await b.close(); }

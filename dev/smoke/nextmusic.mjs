// [smoke] Music handoff: menu song, then sakura -> island -> circuit -> coast via results + NEXT MAP, printing the song playing in
// each slot. Runs without ?mute (the music state is what it checks); Chromium's --mute-audio keeps it silent.   node dev/smoke/nextmusic.mjs
import { chromium } from 'playwright-core';
const b = await chromium.launch({ args: ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 300)));
  await p.goto('http://localhost:5195/?gate', { waitUntil: 'load' });
  await p.waitForFunction(() => !!document.querySelector('.dw-boot-press'), null, { timeout: 120000 });
  await p.waitForTimeout(1000); await p.keyboard.press('Enter'); await p.waitForTimeout(4000);
  const mus = () => p.evaluate(() => { const a = window.__game.audio, c = a._mCur; return { st: window.__game.state, song: c && c.song && c.song.file, slot: a._mSlot ?? a._mWant ?? null }; });
  console.log('menu', JSON.stringify(await mus()));
  for (const [from, to] of [['sakura', 'island'], ['island', 'circuit'], ['circuit', 'coast']]) {
    await p.evaluate((id) => window.__game.start(id), from);
    await p.waitForFunction(() => ['countdown','play'].includes(window.__game.state), null, { timeout: 120000 });
    await p.waitForTimeout(5000);
    console.log(from, 'driving', JSON.stringify(await mus()));
    await p.evaluate(() => { const g = window.__game; g.state = 'play'; g.finish(); });
    await p.waitForFunction(() => window.__game.state === 'results', null, { timeout: 20000 }).catch(() => {});
    await p.waitForTimeout(4000);
    console.log(from, 'results', JSON.stringify(await mus()));
    const btn = await p.$('text=NEXT MAP');
    if (btn) await btn.click(); else await p.evaluate((id) => window.__game.menus.launch(id), to);
    await p.waitForFunction(() => ['countdown','play'].includes(window.__game.state), null, { timeout: 120000 });
    await p.waitForTimeout(5000);
    console.log('next ->', JSON.stringify({ map: await p.evaluate(() => window.__game.mapId), ...(await mus()) }));
  }
  console.log('errors', errs);
} finally { await b.close(); }

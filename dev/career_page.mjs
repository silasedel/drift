// [career] Muted headless runner for the career checks (take /tmp/dw_headless.lock first).
//   node dev/career_page.mjs sound [samples]   -> dev/modsound.js table (OfflineAudioContext)
//   node dev/career_page.mjs shots <outdir>    -> garage / mod shop / paint shop / results screenshots
// Expects the dev server on http://127.0.0.1:5183 (PORT env to change).
import { chromium } from 'playwright-core';
const [mode = 'sound', arg] = process.argv.slice(2), PORT = process.env.PORT || 5183, BASE = `http://127.0.0.1:${PORT}`;
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const errs = [];
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  p.on('pageerror', (e) => errs.push(String(e.stack || e).slice(0, 500))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); if ((m.type() === 'log' || m.type() === 'warning') && /\[career\]/.test(m.text())) console.log(m.text()); });
  if (mode === 'sound') {
    await p.goto(`${BASE}/package.json`);
    const rows = await p.evaluate(async ([smp, fn]) => { const m = await import('/dev/modsound.js'); return await m[fn](!!smp); }, [arg === 'samples', process.env.FN || 'run']);
    for (const r of rows) console.log(JSON.stringify(r));
  } else if (mode === 'shots') {
    const out = arg || '.', fs = await import('node:fs');
    const shot = async (name) => { await p.waitForTimeout(400); const buf = await p.screenshot({ type: 'jpeg', quality: 88 }); fs.writeFileSync(`${out}/${name}.jpg`, buf); console.log('shot', name); };
    await p.addInitScript(() => { try { localStorage.setItem('driftworld.lb.name', 'TESTER'); if (window.__seed) localStorage.setItem('driftworld.save.v1', window.__seed); } catch (e) { /* */ } });
    if (process.env.SEED) await p.addInitScript((s) => { try { localStorage.setItem('driftworld.save.v1', s); } catch (e) { /* */ } }, process.env.SEED);
    await p.goto(`${BASE}/?mute`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
    for (let i = 0; i < 20 && (await p.evaluate(() => window.__game.state)) !== 'menu'; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(700); }
    await p.waitForTimeout(1500); await shot('main');
    const steps = JSON.parse(process.env.STEPS_FILE ? fs.readFileSync(process.env.STEPS_FILE, 'utf8') : process.env.STEPS || '[]');
    for (const [js, name, wait] of steps) { await p.evaluate(js); await p.waitForTimeout(wait || 2500); if (name) await shot(name); }
  }
  console.log('errors', errs.length, errs.slice(0, 6).join('\n'));
} finally { await b.close(); }

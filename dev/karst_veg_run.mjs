// [kveg] Karst Peaks vegetation checks (muted headless Chromium, under /tmp/dw_headless.lock):
//   node dev/karst_veg_run.mjs <port> <tier> <plan.json>
// plan: [{ audit: true } (dev/karst_veg_audit.js: every vegetation set against the drawn ground and the barriers)
//        | { shots: [...] } (dev/karst_veg_audit.js shots(): free / chase cameras, see there)
//        | { hit: { s, t, speed, name } } (a drive into a bamboo grove: frames and the speed lost)
//        | { perf: [0.1, 0.5, ...] } (GPU ms per frame, dev/sakura_polish.js)]
// KVEG_FLAGS='{"__kvegNoTidy":1}' sets window flags before the map loads. Writes dev/shots/<name>.jpg; prints JSON results.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [port = '5347', tier = 'high', file] = process.argv.slice(2);
const plan = JSON.parse(fs.readFileSync(file, 'utf8'));
// the headless lock has two slots (/tmp/dw_headless.lock, /tmp/dw_headless.lock2): take whichever is free, never both
let LOCK = null; while (!LOCK) { for (const l of ['/tmp/dw_headless.lock', '/tmp/dw_headless.lock2']) { try { fs.mkdirSync(l); LOCK = l; break; } catch (e) { /* taken */ } } if (!LOCK) await new Promise((r) => setTimeout(r, 400)); }
const unlock = () => { try { fs.rmdirSync(LOCK); } catch (e) { /* gone */ } };
process.on('exit', unlock); for (const sg of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sg, () => { unlock(); process.exit(1); });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type()[0] + ' ' + t.slice(0, 300)); if (t.startsWith('[karst]') || t.startsWith('[kveg]')) console.log(t.slice(0, 4000)); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 600)));
  const flags = process.env.KVEG_FLAGS ? JSON.parse(process.env.KVEG_FLAGS) : {};
  await p.addInitScript(([f, q]) => { Object.assign(window, f); if (q) { try { localStorage.setItem('driftworld.save.v1', JSON.stringify({ settings: { quality: q }, assistV3: 1 })); } catch (e) { /* none */ } } }, [flags, process.env.KARST_Q || null]);
  const MAP = process.env.KVEG_MAP || 'karst';   // (another map for a GPU comparison: KVEG_MAP=valley)
  await p.goto(`http://127.0.0.1:${port}/?mute&dev`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
  const t0 = Date.now();
  await p.evaluate((m) => window.__game.start(m), MAP);
  await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 300000 });
  console.log('load', ((Date.now() - t0) / 1000).toFixed(1), 's');
  for (const step of plan) {
    const out = await p.evaluate(async ({ step, tier }) => {
      const S = await import('/dev/sakura_polish.js'); await S.ready(tier);
      const K = await import('/dev/karst_veg_audit.js');
      if (step.audit) return K.audit();
      if (step.shots) return K.shots(step.shots);
      if (step.hit) return K.hit(step.hit);
      if (step.perf) return S.perf(step.perf);
      if (step.ab) return K.ab(step.ab, step.points, step.rounds);   // GPU A/B: [{ name, hide, noShadow }]
      if (step.js) return (new Function('g', 'return (async () => {' + step.js + '})()'))(window.__game);
      return null;
    }, { step, tier });
    console.log('RESULT', JSON.stringify(out));
  }
  console.log('ERRORS', errs.filter((e) => e[0] !== 'w').length); errs.slice(0, 14).forEach((e) => console.log(' ', e));
} finally { await b.close(); unlock(); }

// [mm] HUD minimap check on every map: starts each map (muted, ?dev&mute), waits for the run, screenshots the minimap box
// (mm_<id>.png, padded crop) and prints how the drawn track sits in the 0..100 box: its bbox, the larger side's fill and
// the centering error. Then the box at phone-size viewports (mm_vp_<name>.png). Takes a free headless slot (/tmp/dw_headless.lock or lock2) itself.
//   node dev/minimap_shots.mjs <port> <outDir> [mapId ...]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [port = '5321', out = '.', ...only] = process.argv.slice(2);
// [slots] either of the two headless slots, never both
const SLOTS = ['/tmp/dw_headless.lock', '/tmp/dw_headless.lock2']; let held = null;
const release = () => { if (held) { const l = held; held = null; try { fs.rmdirSync(l); } catch (e) { /* gone */ } } };
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { release(); process.exit(1); });
while (!held) { for (const l of SLOTS) { try { fs.mkdirSync(l); held = l; break; } catch (e) { /* taken */ } } if (!held) await new Promise((r) => setTimeout(r, 400)); }
fs.mkdirSync(out, { recursive: true });
const BASE = `http://127.0.0.1:${port}`;
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const measure = (p) => p.evaluate(() => {
  const el = document.querySelector('.dh-map'), path = document.querySelector('.dh-map .m-track'), car = document.querySelector('.dh-map .m-car');
  if (!el || el.classList.contains('off') || !path) return { off: true };
  const bb = path.getBBox(), r = el.getBoundingClientRect(), cs = getComputedStyle(el);
  return { box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], vis: cs.display !== 'none' && r.width > 0,
    bbox: [+bb.x.toFixed(1), +bb.y.toFixed(1), +bb.width.toFixed(1), +bb.height.toFixed(1)],
    fill: +(Math.max(bb.width, bb.height)).toFixed(1), cx: +(bb.x + bb.width / 2 - 50).toFixed(1), cy: +(bb.y + bb.height / 2 - 50).toFixed(1),
    sw: getComputedStyle(path).strokeWidth, car: car && car.style.transform };
});
const crop = async (p, file) => { const r = await p.evaluate(() => { const e = document.querySelector('.dh-map'); if (!e) return null; const q = e.getBoundingClientRect(); return { x: q.left, y: q.top, w: q.width, h: q.height }; });
  if (!r || !r.w) return; const pad = 14, vp = p.viewportSize();
  const x = Math.max(0, r.x - pad), y = Math.max(0, r.y - pad);
  await p.screenshot({ path: file, clip: { x, y, width: Math.min(vp.width - x, r.w + pad * 2), height: Math.min(vp.height - y, r.h + pad * 2) } }); };
const go = async (p, id) => {
  await p.evaluate((id) => window.__game.start(id), id);
  await p.waitForFunction(() => ['countdown', 'play'].includes(window.__game.state), null, { timeout: 180000 });
  await p.waitForFunction(() => window.__game.state === 'play', null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(1200);
};
try {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await p.addInitScript(() => { try { localStorage.setItem('driftworld.lb.name', 'MM CHECK'); } catch (e) { /* */ } });
  await p.goto(`${BASE}/?dev&mute`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
  const ids = only.length ? only : await p.evaluate(() => window.__game.maps().map((m) => m.id));
  const rows = [];
  for (const id of ids) {
    try { await go(p, id); const m = await measure(p); rows.push({ id, ...m }); console.log(id.padEnd(9), JSON.stringify(m)); await crop(p, `${out}/mm_${id}.png`); }
    catch (e) { console.log(id, 'FAIL', String(e).slice(0, 160)); }
    await p.evaluate(() => { try { window.__game.toMenu(); } catch (e) { /* */ } });
  }
  fs.writeFileSync(`${out}/mm_metrics.json`, JSON.stringify(rows, null, 1));
  await ctx.close();
  // phone-size viewports: the box on a small screen (touch phones hide it; a small non-touch window keeps it)
  const VP = [{ n: 'phone_land', w: 844, h: 390 }, { n: 'phone_port', w: 390, h: 844 }, { n: 'phone_land_touch', w: 844, h: 390, touch: true }, { n: 'small_1024x600', w: 1024, h: 600 }];
  const id = only[0] || 'valley';
  for (const v of VP) {
    const c = await b.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: 2, isMobile: !!v.touch, hasTouch: !!v.touch });
    const q = await c.newPage();
    await q.addInitScript(() => { try { localStorage.setItem('driftworld.lb.name', 'MM CHECK'); } catch (e) { /* */ } });
    await q.goto(`${BASE}/?dev&mute&map=${id}`, { waitUntil: 'load' });
    await q.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
    await go(q, id);
    const m = await measure(q); console.log('vp', v.n, JSON.stringify(m));
    await q.screenshot({ path: `${out}/mm_vp_${v.n}.png` });
    await c.close();
  }
  if (errs.length) console.log('ERRORS', errs.length, errs.slice(0, 5).join('\n'));
} finally { await b.close(); }

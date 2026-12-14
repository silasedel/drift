// [gi] Export a map's static scene for the GI bake: node tools/bake/export_scene.mjs <mapId[,mapId...]> <outDir> [port]
// (several maps: one browser session, written to <outDir>/<mapId>/)
// Starts the map in headless Chromium (muted, under the shared headless lock /tmp/dw_headless.lock), runs
// dev/gi_export.js in the page and writes <outDir>/scene.json + scene.bin.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
const [mapId, outDir, port = '5402', extra = ''] = process.argv.slice(2);
// [gi2] GI_TIER=<low|medium|mhigh|high|ultra> (default high, what the bake is made from) and GI_STATICS=1 (static meshes only):
// the level builds tier-dependent geometry (its terrain grid follows the tier, and what stands on it follows), so pack.py
// transfers the bake onto the other tiers' versions of the static meshes from these exports (tools/bake/work/<map>/tiers/<tier>/)
const TIER = process.env.GI_TIER || 'high', STATICS = !!process.env.GI_STATICS;
if (!mapId || !outDir) { console.error('usage: export_scene.mjs <mapId> <outDir> [port]'); process.exit(2); }
const LOCK = '/tmp/dw_headless.lock'; let held = false;
const release = () => { if (held) { held = false; try { fs.rmdirSync(LOCK); } catch (e) { /* gone */ } } };
if (process.env.GI_HAVE_LOCK) held = true;   // handed over by a caller that already holds it (released here on exit)
else while (true) { try { fs.mkdirSync(LOCK); held = true; break; } catch (e) { await new Promise((r) => setTimeout(r, 150)); } }
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(1); });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const ids = mapId.split(',');
  for (const id of ids) {
  const dir = ids.length > 1 ? path.join(outDir, id) : outDir; fs.mkdirSync(dir, { recursive: true });
  try {
  const ctx = await b.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.addInitScript((t) => { try { const K = 'driftworld.save.v1', s = JSON.parse(localStorage.getItem(K) || '{}'); s.settings = { ...(s.settings || {}), quality: t }; s.assistV3 = 1; localStorage.setItem(K, JSON.stringify(s)); } catch (e) { /* */ } }, TIER);
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 400)));
  await p.exposeFunction('giWrite', (name, b64, first) => { const f = path.join(dir, name), buf = Buffer.from(b64, 'base64'); if (first) fs.writeFileSync(f, buf); else fs.appendFileSync(f, buf); return buf.length; });
  await p.goto(`http://127.0.0.1:${port}/?mute&dev&nogi${extra}`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
  await p.evaluate((id) => window.__game.start(id), id);
  await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 240000 });
  await p.waitForTimeout(1500);
  const st = await p.evaluate(async (o) => { const M = await import('/dev/gi_export.js'); return M.exportScene(o); }, { staticsOnly: STATICS });
  console.log(id, JSON.stringify(st));
  if (errs.length) { console.log('page errors:', errs.length); errs.slice(0, 6).forEach((e) => console.log('  ', e)); }
  await ctx.close();
  } catch (e) { console.log(id, 'FAILED', String(e).slice(0, 300)); }
  }
} finally { await b.close(); release(); }

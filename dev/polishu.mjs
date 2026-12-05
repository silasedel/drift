// [polishU] Look-dev / perf runner for the older-map polish pass (The Lot, Airfield, Harbor Yard, Night City).
//   node dev/polishu.mjs <map[,map...]> <outDir> [--port=5301] [--views=road,high] [--perf] [--tier=mhigh] [--prefix=before]
// Loads each map muted in headless Chromium (under the machine-wide headless lock), takes the views from
// dev/polishu_views.js (chase stills at road level and elevated free-camera looks), writes <outDir>/<prefix>_<map>_<view>.jpg,
// and with --perf runs dev/perf_bench.js on medium (GPU ms per frame, calls, tris) and prints it as JSON.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const ARG = process.argv.slice(2), pos = ARG.filter((a) => !a.startsWith('--'));
const flag = (k, d) => { const a = ARG.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(k.length + 3) : true) : d; };
const maps = (pos[0] || 'lot').split(','), out = pos[1] || 'dev/shots/polishu', port = flag('port', '5301');
const views = flag('views', '') ? String(flag('views')).split(',') : null, prefix = flag('prefix', 'shot'), tier = flag('tier', 'mhigh');
const perfTiers = String(flag('perfTiers', 'medium')).split(',');
fs.mkdirSync(out, { recursive: true });
const LOCK = '/tmp/dw_headless.lock';
for (;;) { try { fs.mkdirSync(LOCK); break; } catch (e) { await new Promise((r) => setTimeout(r, 300)); } }
const release = () => { try { fs.rmdirSync(LOCK); } catch (e) { /* gone */ } };
process.on('exit', release); process.on('SIGINT', () => { release(); process.exit(130); });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  for (const mapId of maps) {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = [];
    p.on('console', (m) => { const t = m.text(); if (m.type() === 'error') errs.push(t.slice(0, 300)); if (t.startsWith('[polishU]')) console.log(t); });
    p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 500)));
    const t0 = Date.now();
    await p.goto(`http://127.0.0.1:${port}/?mute&dev&quality=${tier}`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
    await p.evaluate((q) => { const g = window.__game; if (g.settings) g.settings.quality = q; g.renderer.applyQuality(q); }, tier);
    await p.evaluate((id) => window.__game.start(id), mapId);
    await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 240000 });
    const load = ((Date.now() - t0) / 1000).toFixed(0);
    const shots = await p.evaluate(async ([id, vs]) => { const V = await import('/dev/polishu_views.js'); return V.shoot(id, vs); }, [mapId, views]);
    for (const [name, url] of Object.entries(shots.img || {})) fs.writeFileSync(`${out}/${prefix}_${mapId}_${name}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
    console.log(`== ${mapId} load ${load} s, views ${Object.keys(shots.img || {}).join(' ')}`, JSON.stringify(shots.info || {}));
    if (flag('perf')) {
      const r = await p.evaluate(async (tiers) => { const P = await import('/dev/perf_bench.js'); return P.run({ tiers, pr: 1, frames: 16 }); }, perfTiers);
      for (const [t, v] of Object.entries(r.tiers)) console.log(`PERF ${mapId} ${t} gpu ${v.gpu} p90 ${v.gpuP90} cpu ${v.cpu} calls ${v.calls} tris ${v.tris} tex ${v.textures} texMB ${v.texMB} progs ${v.programs}`);
    }
    console.log('ERRORS', errs.length); errs.slice(0, 8).forEach((e) => console.log('  ', e));
    await p.close();
  }
} finally { await b.close(); release(); }

// [perf] Two builds of the game measured against each other in one headless browser, frame blocks alternating (old, new, old,
// new ...), so a machine busy with something else slows both the same.
//   node dev/ab_bench.mjs --maps city,valley --a 5333 --b 5332 [--quality high] [--size 1440x900] [--rounds 6] [--frames 10]
// Prints per map and course point the median whole frame (CPU + GPU, synchronous) and its CPU part, a -> b.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const A = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => { if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]); return acc; }, []));
const maps = String(A.maps || 'city').split(','), q = A.quality || 'high', [w, h] = String(A.size || '1440x900').split('x').map(Number), rounds = +(A.rounds || 6), frames = +(A.frames || 10), pts = String(A.points || '0.3,0.7').split(',').map(Number);
const LOCK = '/tmp/dw_headless.lock'; let held = false; const release = () => { if (held) { held = false; try { fs.rmdirSync(LOCK); } catch (e) { /* gone */ } } };
while (true) { try { fs.mkdirSync(LOCK); held = true; break; } catch (e) { await new Promise((r) => setTimeout(r, 300)); } }
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(1); });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const open = async (port, map) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await c.addInitScript((q) => { try { const K = 'driftworld.save.v1', s = JSON.parse(localStorage.getItem(K) || '{}'); s.settings = { ...(s.settings || {}), quality: q }; s.assistV3 = 1; localStorage.setItem(K, JSON.stringify(s)); } catch (e) { /* private */ } }, q);
  const p = await c.newPage(); await p.goto(`http://127.0.0.1:${port}/?mute&dev`, { waitUntil: 'load' }); await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
  await p.evaluate((m) => window.__game.start(m), map); await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 180000 });
  await p.evaluate(async () => { const W = (await import('/dev/wave.js')).W; await W.ready(); W.play(); window.__game.renderer.drs.on = false; window._W = W; }); return p;
};
const at = (p, f) => p.evaluate((f) => { const r = window.__game.level.road; window._W.at((r.sFinish - r.sStart) * f, 0, 20); window._W.step(24); }, f);
const block = (p, n) => p.evaluate(async (n) => {
  const g = window.__game, c = g.renderer.gl.getContext(), px = new Uint8Array(4), o = [], sync = () => c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, px); g.step(1 / 60); sync();
  for (let i = 0; i < n; i++) { const t = performance.now(); g.step(1 / 60); const cpu = performance.now() - t; sync(); o.push([performance.now() - t, cpu]); }
  return o; }, n);
const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
for (const m of maps) {
  const [pa, pb] = await Promise.all([open(A.a || 5333, m), open(A.b || 5332, m)]), out = {};
  for (const f of pts) { await at(pa, f); await at(pb, f); const R = [[], []]; for (let k = 0; k < rounds; k++) { R[0].push(...await block(pa, frames)); R[1].push(...await block(pb, frames)); }
    out[f] = 'frame ' + R.map((r) => med(r.map((v) => v[0])).toFixed(1)).join(' -> ') + ' ms, cpu ' + R.map((r) => med(r.map((v) => v[1])).toFixed(1)).join(' -> '); }
  console.log(JSON.stringify({ map: m, q, ...out })); await pa.context().close(); await pb.context().close();
}
await b.close(); release();

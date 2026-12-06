// [respawn] Runner for the respawn rig (dev/respawn/rig.js): every map (or the ids given) in muted headless Chromium, under the
// machine-wide headless lock (/tmp/dw_headless.lock). Prints a summary per map and a table at the end; the full rows go to
// dev/shots/respawn/<map>.json. Needs the dev server on the port (npx vite --port 5187 --host 127.0.0.1) and playwright-core.
//   node dev/respawn/run.mjs [all|id,id...] [--port=5187] [--n=24]
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const ARG = process.argv.slice(2), pos = ARG.filter((a) => !a.startsWith('--'));
const flag = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const ALL = ['pg', 'lot', 'airfield', 'circuit', 'cota', 'outback', 'harbor', 'valley', 'vine', 'heights', 'coast', 'highland', 'redrock', 'city', 'ring', 'island', 'sakura', 'karst'];
const maps = !pos[0] || pos[0] === 'all' ? ALL : pos[0].split(','), port = flag('port', '5187'), opt = { n: +flag('n', 24) };
fs.mkdirSync('dev/shots/respawn', { recursive: true });
const LOCK = '/tmp/dw_headless.lock';
for (;;) { try { fs.mkdirSync(LOCK); break; } catch (e) { await new Promise((r) => setTimeout(r, 300)); } }
const release = () => { try { fs.rmdirSync(LOCK); } catch (e) { /* gone */ } };
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(130); });
const table = [];
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  for (const mapId of maps) {
    const p = await b.newPage({ viewport: { width: 640, height: 360 } }), errs = [], t0 = Date.now();
    p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
    p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 500)));
    try {
      await p.goto(`http://127.0.0.1:${port}/?mute&dev`, { waitUntil: 'load' });
      await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
      await p.evaluate((id) => window.__game.start(id), mapId);
      await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 240000 });
      const out = await p.evaluate(async (o) => { const A = await import('/dev/respawn/rig.js'); return A.run(o); }, opt);
      fs.writeFileSync(`dev/shots/respawn/${mapId}.json`, JSON.stringify(out, null, 1));
      const S = out.summary; console.log(`== ${mapId} (${((Date.now() - t0) / 1000).toFixed(0)} s)`, JSON.stringify(S));
      table.push({ map: mapId, ...S, errors: errs.length });
    } catch (e) { console.log(`== ${mapId} FAIL`, String(e).slice(0, 300)); table.push({ map: mapId, error: String(e).slice(0, 120), errors: errs.length }); }
    if (errs.length) errs.slice(0, 4).forEach((e) => console.log('   ', e));
    await p.close();
  }
} finally { await b.close(); release(); }
const f = (t, k) => (t && t[k] ? `${t[k].ok}/${t[k].n}` : '-');
console.log('\n| map | points | void | repeat | side | wall | reset | line | back (m) | holes | solid | runup | blocked | bad | errors |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of table) console.log(r.error ? `| ${r.map} | FAIL ${r.error} |` : `| ${r.map} | ${r.points} | ${f(r.tests, 'void')} | ${f(r.tests, 'repeat')} | ${f(r.tests, 'side')} | ${f(r.tests, 'wall')} (slid ${r.slid}) | ${f(r.tests, 'reset')} | ${f(r.tests, 'line')} | ${r.backMin}-${r.backMax} | ${r.holes} | ${r.solid} | ${r.runup} | ${r.blocked} | ${r.bad} | ${r.errors} |`);

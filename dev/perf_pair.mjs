// [perf] A/B of two page loads in one headless session (muted, under the headless lock): A with an extra URL flag (--qa,
// e.g. nomerge), B without, alternating A B A B ... (--rounds), each a fresh page with Settings > quality --quality, running
// --script (default dev/perf_snap.js) on --map. Stills of the first round go to <out>/<tag>_<A|B>_<name>.jpg.
//   node dev/perf_pair.mjs --map ring --qa nomerge --rounds 2 --quality medium --size 1280x720 --port 5331 --out dir --tag ring
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const A = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => { if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]); return acc; }, []));
const map = A.map || 'valley', qa = A.qa || '', rounds = +(A.rounds || 2), quality = A.quality || 'medium', port = A.port || 5331, [vw, vh] = String(A.size || '1280x720').split('x').map(Number);
const out = A.out || '.', tag = A.tag || map, script = fs.readFileSync(A.script || 'dev/perf_snap.js', 'utf8'); fs.mkdirSync(out, { recursive: true });
const LOCK = '/tmp/dw_headless.lock';
let held = false;
const release = () => { if (!held) return; held = false; try { fs.rmdirSync(LOCK); } catch (e) { /* gone */ } };
while (true) { try { fs.mkdirSync(LOCK); held = true; break; } catch (e) { await new Promise((r) => setTimeout(r, 300)); } }
process.on('exit', release); for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { release(); process.exit(1); });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const res = { A: [], B: [] };
try {
  for (let r = 0; r < rounds; r++) for (const v of r % 2 ? ['B', 'A'] : ['A', 'B']) {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
    await ctx.addInitScript((q) => { try { const K = 'driftworld.save.v1', s = JSON.parse(localStorage.getItem(K) || '{}'); s.settings = { ...(s.settings || {}), quality: q }; s.assistV3 = 1; localStorage.setItem(K, JSON.stringify(s)); } catch (e) { /* private */ } }, quality);
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
    try {
      await p.goto(`http://127.0.0.1:${port}/?mute&dev${v === 'A' && qa ? '&' + qa : ''}`, { waitUntil: 'load' });
      await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
      await p.evaluate((mid) => window.__game.start(mid), map);
      await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 180000 });
      await p.evaluate(async () => { const W = (await import('/dev/wave.js')).W; await W.ready(); W.play(); });
      const o = await p.evaluate(`(async (MAP) => { ${script} })(${JSON.stringify(map)})`) || {};
      if (r === 0) for (const k in o.images || {}) fs.writeFileSync(path.join(out, `${tag}_${v}_${k}.jpg`), Buffer.from(o.images[k].split(',')[1], 'base64'));
      delete o.images; o.errors = errs.slice(0, 3); res[v].push(o);
      console.log(JSON.stringify({ map, v, round: r, ...o }));
    } catch (e) { console.log(JSON.stringify({ map, v, round: r, fail: String(e).slice(0, 300), errs })); }
    await ctx.close();
  }
} finally { await b.close(); release(); }
const med = (k, v) => { const a = res[v].map((o) => o[k]).filter((x) => x != null).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null; };
console.log(JSON.stringify({ map, summary: true, A: { gpu: med('gpu', 'A'), calls: med('calls', 'A'), main: med('main', 'A') }, B: { gpu: med('gpu', 'B'), calls: med('calls', 'B'), main: med('main', 'B') } }));

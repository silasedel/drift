// [render] GPU cost per map and tier plus matching stills, in one headless Chromium session (muted, under the headless lock).
//   node dev/render_bench.mjs --maps sakura,island --tiers medium,mhigh,high --tag before [--port 5189] [--dpr 2] [--size 1440x900]
//        [--quality medium] [--shots mhigh] [--points 0.22,0.58] [--out dir] [--frames 16] [--nobench] [--q "extra=1&url=2"] [--script file.js]
// --script: instead of the bench and stills, run the file's body in the page as an async function (MAP is the map id); a
// returned { images: { name: dataURL } } is written to <out>/<tag>_<map>_<name>.jpg, the rest printed as JSON.
// --profile (with --script): adds the 40 functions with the most CPU self time while the script ran.
// Per map: a fresh page (?mute&dev), the map started and the countdown run out, then dev/perf_bench.js run() at the tiers'
// own pixel ratios on a MacBook Air-like viewport (1440x900 at devicePixelRatio 2: medium renders 1584x990, mhigh 1800x1125),
// then stills at `points` along the course (chase camera, car rolling) at the --shots tier → <out>/<tag>_<map>_<i>.jpg.
// Prints one JSON line per map: { map, tiers: { tier: { gpu, gpuP90, size, stages } } }.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const A = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => { if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]); return acc; }, []));
const maps = String(A.maps || 'sakura').split(','), tiers = String(A.tiers || 'medium,mhigh').split(','), tag = A.tag || 'run';
const port = A.port || 5189, dpr = +(A.dpr || 2), [vw, vh] = String(A.size || '1440x900').split('x').map(Number);
const shotTier = A.shots === undefined ? 'mhigh' : A.shots, points = String(A.points || '0.22,0.58').split(',').map(Number);
const out = A.out || '/Users/silasedel/dw_overnight/shots/render', frames = +(A.frames || 16), extra = A.q ? '&' + A.q : '';
fs.mkdirSync(out, { recursive: true });

const LOCK = '/tmp/dw_headless.lock';
let held = false;
const release = () => { if (!held) return; held = false; try { fs.rmdirSync(LOCK); } catch (e) { /* gone */ } };   // only a lock this process took
while (true) { try { fs.mkdirSync(LOCK); held = true; break; } catch (e) { await new Promise((r) => setTimeout(r, 300)); } }
process.on('exit', release); for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { release(); process.exit(1); });

const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  for (const id of maps) {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr });
    // [perf] --quality <tier>: Settings > quality before the page loads, so the level builds its density / LOD for that tier
    if (A.quality) await ctx.addInitScript((q) => { try { const K = 'driftworld.save.v1', s = JSON.parse(localStorage.getItem(K) || '{}'); s.settings = { ...(s.settings || {}), quality: q }; s.assistV3 = 1; localStorage.setItem(K, JSON.stringify(s)); } catch (e) { /* private */ } }, A.quality);
    const p = await ctx.newPage(); const errs = [];
    p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
    p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 500)));
    const t0 = Date.now();
    try {
      await p.goto(`http://127.0.0.1:${port}/?mute&dev${extra}`, { waitUntil: 'load' });
      await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
      await p.evaluate((mid) => window.__game.start(mid), id);
      await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 180000 });
      await p.evaluate(async () => { const W = (await import('/dev/wave.js')).W; await W.ready(); W.play(); });
      if (A.script) {
        const body = fs.readFileSync(A.script, 'utf8');
        const cdp = A.profile ? await ctx.newCDPSession(p) : null; if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start'); }   // --profile: CPU self time per function
        const r = await p.evaluate(`(async (MAP) => { ${body} })(${JSON.stringify(id)})`) || {};
        if (cdp) {
          const { profile: pf } = await cdp.send('Profiler.stop'), self = {}, byId = new Map(pf.nodes.map((n) => [n.id, n])); let tot = 0;
          pf.samples.forEach((s, i) => { const n = byId.get(s), dt = pf.timeDeltas[i] / 1000, c = n.callFrame, k = c.functionName + ' ' + c.url.split('/').pop().split('?')[0] + ':' + c.lineNumber; tot += dt; self[k] = (self[k] || 0) + dt; });
          r.profile = Object.entries(self).sort((x, y) => y[1] - x[1]).slice(0, 40).map(([k, v]) => (v / tot * 100).toFixed(1) + '% ' + k);
        }
        const files = []; for (const k in r.images || {}) { const f = path.join(out, `${tag}_${id}_${k}.jpg`); fs.writeFileSync(f, Buffer.from(r.images[k].split(',')[1], 'base64')); files.push(f); }
        delete r.images; console.log(JSON.stringify({ map: id, secs: Math.round((Date.now() - t0) / 1000), ...r, files, errors: errs.length, err: errs.slice(0, 4) }));
        await ctx.close(); continue;
      }
      let res = null;
      if (!A.nobench) res = await p.evaluate(async ({ tiers, frames }) => { const P = await import('/dev/perf_bench.js'); return await P.run({ tiers, frames, pr: null, stages: true }); }, { tiers, frames });
      const shots = [];
      if (shotTier && shotTier !== 'none') {
        for (let i = 0; i < points.length; i++) {
          const data = await p.evaluate(async ({ f, tier }) => {
            const W = (await import('/dev/wave.js')).W, g = window.__game, R = g.renderer;
            if (R.qualityName !== tier) { R.applyQuality(tier); g.level.setupShadows(R.q); }
            R.drs.on = false; R.pipe.setScale(1);
            const len = g.level.road.sFinish - g.level.road.sStart; W.at(len * f, 0, 18); W.step(40);
            g.renderer.render(0.016, g.time);
            const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 1440; c.height = Math.round(1440 * src.height / src.width);
            c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.9);
          }, { f: points[i], tier: shotTier });
          const file = path.join(out, `${tag}_${id}_${i}.jpg`); fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64')); shots.push(file);
        }
      }
      const slim = {}; if (res) for (const k in res.tiers) { const T = res.tiers[k]; slim[k] = { gpu: T.gpu, gpuP90: T.gpuP90, size: T.size, calib: T.calib, calls: T.calls, stages: T.stages }; }
      console.log(JSON.stringify({ map: id, secs: Math.round((Date.now() - t0) / 1000), tiers: slim, shots, errors: errs.length, err: errs.slice(0, 4) }));
    } catch (e) { console.log(JSON.stringify({ map: id, fail: String(e).slice(0, 300), err: errs.slice(0, 4) })); }
    await ctx.close();
  }
} finally { await b.close(); release(); }

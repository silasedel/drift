// [clouds] sky stills and GPU cost of the cloud layer, map by map, in one muted headless Chromium under /tmp/dw_headless.lock.
//   node dev/clouds_shots.mjs --port 5417 --tag before [--maps karst,valley] [--tier high] [--perf medium,high] [--shots 0] [--q "x=1"]
// Per map (tier --tier, 1280x720, devicePixelRatio 1): chase cam, looking up toward the sun side, looking up away from it, a
// wide look along the horizon; Karst also from high over the valleys and down into the mist. Stills go to dev/shots/clouds_<tag>_<map>_<view>.jpg
// (dev server /__shot). --perf: GPU ms per frame (median of 5 course points x 16 frames, timer query) at each tier, and the
// cloud pass alone (pipe.clouds.enabled toggled) when the map has one. Prints one JSON line per map.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const A = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => { if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]); return acc; }, []));
const ALL = ['karst', 'valley', 'heights', 'redrock', 'circuit', 'cota', 'outback', 'harbor', 'island', 'coast', 'sakura', 'airfield', 'vine', 'pg', 'highland', 'lot', 'city', 'ring'];
const maps = A.maps ? String(A.maps).split(',') : ALL, tag = A.tag || 'run', port = A.port || 5417, tier = A.tier || 'high';
const perfTiers = A.perf ? String(A.perf).split(',') : [], doShots = A.shots !== '0', extra = A.q ? '&' + A.q : '';
// two lock slots (/tmp/dw_headless.lock, /tmp/dw_headless.lock2): whichever is free; never both
const LOCKS = ['/tmp/dw_headless.lock', '/tmp/dw_headless.lock2']; let held = null;
const release = () => { if (!held) return; const l = held; held = null; try { fs.rmdirSync(l); } catch (e) { /* gone */ } };
while (!held) { for (const l of LOCKS) { try { fs.mkdirSync(l); held = l; break; } catch (e) { /* taken */ } } if (!held) await new Promise((r) => setTimeout(r, 300)); }
console.log('lock', held);
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(1); });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  for (const id of maps) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await ctx.addInitScript((q) => { try { const K = 'driftworld.save.v1', s = JSON.parse(localStorage.getItem(K) || '{}'); s.settings = { ...(s.settings || {}), quality: q }; s.assistV3 = 1; localStorage.setItem(K, JSON.stringify(s)); } catch (e) { /* private */ } }, tier);
    const p = await ctx.newPage(), errs = [];
    p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 400)); if (m.text().startsWith('[clouds]')) console.log(m.text()); });
    p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.stack || e).slice(0, 600)));
    const t0 = Date.now();
    try {
      await p.goto(`http://127.0.0.1:${port}/?mute&dev${extra}`, { waitUntil: 'load' });
      await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
      await p.evaluate((m) => window.__game.start(m), id);
      await p.waitForFunction(() => !['loading', 'menu', 'boot', 'title'].includes(window.__game.state), null, { timeout: 240000 });
      const load = ((Date.now() - t0) / 1000).toFixed(1);
      const out = await p.evaluate(async ({ id, tag, tier, doShots, perfTiers }) => {
        const S = await import('/dev/sakura_polish.js'); await S.ready(tier);
        const C = await import('/dev/cine_shots.js'), W = (await import('/dev/wave.js')).W, g = window.__game, L = g.level, r = L.road, tr = L.track, len = r.sFinish - r.sStart;
        for (let i = 0; i < 60; i++) { g.step(1 / 60); }   // panorama + env map in
        await new Promise((res) => setTimeout(res, 2500));
        const sun = L.env.sunDir, sunAz = Math.atan2(sun.x, sun.z);
        // free camera at course point f (fraction), `up` m over the road, absolute azimuth (rad), pitch (deg)
        const camAbs = async (name, f, az, pitch, up = 1.6, fov = 60, frames = 24) => {
          const s = r.sStart + len * f, pp = r.pose(s, 0, {}); W.at(Math.max(0, len * f - 30));
          const y = tr.y(s) + up, el = pitch * Math.PI / 180; L.focusS = s;
          g.camera.position.set(pp.x, y, pp.z); g.camera.up.set(0, 1, 0);
          g.camera.lookAt(pp.x + Math.sin(az) * Math.cos(el) * 100, y + Math.sin(el) * 100, pp.z + Math.cos(az) * Math.cos(el) * 100);
          g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
          for (let i = 0; i < frames; i++) { L.update(0.016, g.time + i * 0.016, g.camera, g.camera.position.clone()); L.scatter && L.scatter.update(s, true); g.reflect && g.reflect.update && g.reflect.update(0.016, g.camera); g.renderer.render(0.016, g.time + i * 0.016); }
          return C.shot(name);
        };
        const res = { shots: [] }, n = (v) => `clouds_${tag}_${id}_${v}`;
        if (doShots) {
          const F = id === 'island' ? 0.12 : 0.3;   // (Volcano Island's glass tube is at 0.3)
          W.at(len * F); W.step(60); res.shots.push(await C.shot(n('chase')));
          res.shots.push(await camAbs(n('upsun'), F, sunAz + 0.5, 22));
          res.shots.push(await camAbs(n('upaway'), F, sunAz + Math.PI * 0.8, 28));
          res.shots.push(await camAbs(n('horizon'), 0.55, sunAz + 1.2, 4, 1.6, 70));
          res.shots.push(await camAbs(n('zenith'), F, sunAz + Math.PI * 0.6, 52, 1.6, 75));
          if (id === 'karst') {
            res.shots.push(await camAbs(n('road_mist'), 0.42, sunAz + 2.2, -3, 1.6, 60));
            res.shots.push(await camAbs(n('road_mist2'), 0.7, sunAz - 1.4, -6, 1.6, 60));
            res.shots.push(await camAbs(n('high'), 0.5, sunAz + 2.6, -14, 420, 65));
            res.shots.push(await camAbs(n('high2'), 0.25, sunAz + 0.9, -9, 260, 65));
          }
        }
        if (perfTiers.length) {
          res.perf = {};
          const R = g.renderer;
          for (const t of perfTiers) {
            R.applyQuality(t); R.q.pixelRatio = 1; R.resize(); L.setupShadows(R.q); W.at(len * 0.1); W.step(30);
            // the GPU is shared with other agents' browsers: on / off interleaved 3 times, the lowest median of each kept
            const cl = R.pipe.clouds, med = (a) => { const v = a.map((x) => x.gpuMs).filter((x) => x != null).sort((x, y) => x - y); return v.length ? v[v.length >> 1] : null; };
            const on = [], off = [];
            for (let k = 0; k < 3; k++) { on.push(med(await S.perf([0.1, 0.3, 0.5, 0.7, 0.9], 12))); if (cl) { cl.enabled = false; off.push(med(await S.perf([0.1, 0.3, 0.5, 0.7, 0.9], 12))); cl.enabled = true; } }
            const lo = (a) => { const v = a.filter((x) => x != null); return v.length ? Math.min(...v) : null; };
            res.perf[t] = { gpu: lo(on), gpuNoClouds: lo(off), runs: [on, off], size: [R.pipe.w, R.pipe.h] };
            if (cl) { cl.prof = {}; for (let i = 0; i < 20; i++) g.step(1 / 60); res.perf[t].passes = await cl.profRead(); cl.prof = null; }
          }
        }
        res.info = g.renderer.pipe.clouds ? g.renderer.pipe.clouds.info() : null;
        return res;
      }, { id, tag, tier, doShots, perfTiers });
      console.log(JSON.stringify({ map: id, load, ...out, errors: errs.length }));
    } catch (e) { console.log(JSON.stringify({ map: id, fail: String(e).slice(0, 300) })); }
    if (errs.length) errs.slice(0, 6).forEach((e) => console.log('  ERR', e));
    await ctx.close();
  }
} finally { await b.close(); release(); }

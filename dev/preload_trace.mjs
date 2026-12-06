// [preload] Loading hitches: garage, mod-shop previews, map starts, driving and the results screen in one muted headless
// session, with the network check (what is fetched in which game state). Take /tmp/dw_headless.lock first:
//   node dev/bg_locked.mjs node dev/preload_trace.mjs --port 5316 [--maps lot,sakura,city,karst] [--drive 12]
//        [--wait 4] [--prefetch 0] [--cycle] [--mbps 0] [--rtt 40] [--cars 8] [--skip garage,mods,maps]
// --wait      menu idle seconds before the garage opens (the prefetch runs meanwhile)
// --prefetch  extra seconds to wait in the menu for window.__prefetch to drain (0 = do not wait)
// --mbps/rtt  throttle the network (CDP), so the far car and map loads pay for their downloads like a real visitor
// --cycle     after the switch timings, step through EVERY car once and print renderer.info / heap every 10 cars
// Prints one JSON line per phase and a SUMMARY block. Frames over 50 ms are "long"; "progs" = shader programs added.
import { chromium } from 'playwright-core';
const A = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(/\s+/); return [k, v.length ? v.join(' ') : '1']; }));
const PORT = A.port || 5316, BASE = `http://127.0.0.1:${PORT}`, MAPS = (A.maps || 'lot,sakura,city,karst').split(','), DRIVE = +(A.drive || 12), SKIP = new Set((A.skip || '').split(','));
// a fresh on-disk profile: the HTTP cache behaves like a player's (an in-memory incognito cache is too small to hold a car set)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'dw_preload_'));
const b = await chromium.launchPersistentContext(prof, { viewport: { width: 1600, height: 900 }, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--enable-precise-memory-info'] });
const errs = [], out = {};
const log = (k, v) => { out[k] = v; console.log(k, JSON.stringify(v)); };
try {
  const ctx = b, p = b.pages()[0] || (await b.newPage());
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e).slice(0, 200)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  if (+A.mbps > 0) { const c = await ctx.newCDPSession(p); await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', { offline: false, latency: +(A.rtt || 40), downloadThroughput: (+A.mbps * 1e6) / 8, uploadThroughput: 2e6 / 8 }); }
  if (A.prof) await ctx.addInitScript(() => { window.__profOn = true; });
  await ctx.addInitScript(() => {
    performance.setResourceTimingBufferSize(20000); Error.stackTraceLimit = 60;
    // which object a new program was built for: the scenes searched for a material whose current program it is
    const who = (g, prog) => {
      const R = g.renderer.gl, props = R.properties; let hit = '';
      const scenes = [g.scene, g.fxw && g.fxw.stage && g.fxw.stage.scene, g.garage && g.garage.scene, g.renderer.pipe && g.renderer.pipe.scene].filter(Boolean);
      for (const sc of scenes) { if (hit) break; sc.traverse((o) => { if (hit || !o.material) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { const pp = props.get(m); if (pp && (pp.currentProgram === prog || (pp.programs && [...pp.programs.values()].includes(prog)))) { hit = `${o.name || (o.parent && o.parent.name) || o.type}/${m.type}/${m.name}`; return; } } }); }
      return (prog.name ? prog.name + '@' : '') + (hit || '?' + String(prog.cacheKey).slice(0, 40).replace(/[^\w,]/g, ''));
    };
    const P = (window.__perf = { gaps: [], long: [], states: [], progs: [], seen: new Set() }); let last = performance.now(), st = null, pr = -1;
    // [preload4] every program three builds, with the draw / compile call it was built in: the scene, the camera's type and
    // layer mask, the target, and the lights that call sees (dev: why the garage's first frame builds programs the prewarm did not)
    P.made = []; let ctx = null;
    const lightsOf = (scene, cam) => { const n = { p: 0, s: 0, sm: 0, d: 0, h: 0 }; if (!scene) return n; scene.traverseVisible((o) => { if (!o.isLight || (cam && !o.layers.test(cam.layers))) return; if (o.isPointLight) n.p++; else if (o.isSpotLight) { n.s++; if (o.map) n.sm++; } else if (o.isDirectionalLight) n.d++; else if (o.isHemisphereLight) n.h++; }); return n; };
    const hookR = () => { const g = window.__game, R = g && g.renderer && g.renderer.gl; if (!R || R.__hooked) return !!(R && R.__hooked); R.__hooked = true;
      for (const k of ['render', 'compile']) { const f = R[k].bind(R); R[k] = (scene, camera, target) => { const c0 = ctx; ctx = { k, scene, camera, ts: target || null }; try { return f(scene, camera, target); } finally { ctx = c0; } }; }
      const L = R.info.programs, push = L.push.bind(L);
      L.push = (pr) => { try { const c = ctx, rt = R.getRenderTarget(), li = c ? lightsOf(c.k === 'compile' && c.ts ? c.ts : c.scene, c.camera) : null;
        // [preload7] for a compile of one object into another scene: the object's own visible lights too (three adds them)
        let own = null; if (c && c.k === 'compile' && c.ts && c.scene && c.scene !== c.ts) { const L = []; c.scene.traverseVisible((o) => { if (o.isLight && (!c.camera || o.layers.test(c.camera.layers))) { const path = []; let q = o; while (q && path.length < 4) { path.push(q.name || q.type); q = q.parent; } L.push(o.type + '<' + path.join('<')); } }); own = L.join(' ; ').slice(0, 200) + (L.length ? ' @ ' + String(new Error().stack).split('\n').slice(3, 40).filter((x) => !/three\.module|traverse/.test(x)).slice(0, 6).map((x) => x.trim().replace(/^at /, '').replace(/https?:\/\/[^/]+\//, '').replace(/\?[^:]*/, '')).join(' < ') : ''); }
        P.made.push({ own, t: Math.round(performance.now()), name: pr.name, call: c ? c.k : '?', scene: c && c.scene ? (c.scene.name || c.scene.type) : '?', cam: c && c.camera ? c.camera.type + ':' + c.camera.layers.mask : '?', rt: rt ? (rt.isWebGLCubeRenderTarget ? 'cube' : 'rt') + rt.width : 'screen', li: li ? `${li.p}p${li.s}s${li.sm}m${li.d}d` : '?', state: g.state, garage: !!g.garageOn, key: String(pr.cacheKey) }); } catch (e) { /* */ } return push(pr); };
      return true; };
    const poll = () => { if (!hookR()) setTimeout(poll, 20); }; poll();
    const loop = (t) => {
      const g = window.__game, dt = t - last; last = t; P.gaps.push([t, dt]);
      if (g && g.state !== st) { st = g.state; P.states.push([t, st]); }
      const L = g && g.renderer && g.renderer.gl ? g.renderer.gl.info.programs : null, n = L ? L.length : -1;
      if (n !== pr) { if (pr >= 0) { const nw = L.filter((x) => !P.seen.has(x)); P.progs.push([t, n - pr, dt, nw.map((x) => who(g, x)).join('|')]); } pr = n; if (L) P.seen = new Set(L); }
      requestAnimationFrame(loop);
    }; requestAnimationFrame(loop);
    { const cw = console.warn.bind(console); P.warns = []; console.warn = (...a) => { try { const t = String(a[0]); if (/texture units/.test(t)) { const g = window.__game; P.warns.push([Math.round(performance.now()), g ? g.state : '-', g ? g.mapId : '-', t.slice(0, 80)]); } } catch (e) { /* */ } cw(...a); }; }
    { const ce = console.error.bind(console); P.errs = []; console.error = (...a) => { try { const g = window.__game; P.errs.push([Math.round(performance.now()), g ? g.state : '-', String(a[0]).replace(/\s+/g, ' ').slice(0, 90)]); } catch (e) { /* */ } ce(...a); }; }
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) P.long.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); } catch (e) { /* */ }
  });
  const t0 = Date.now();
  await p.goto(`${BASE}/?mute${A.qs ? '&' + A.qs : ''}`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 180000 });
  const boot = Date.now() - t0;
  for (let i = 0; i < 25 && (await p.evaluate(() => window.__game.state)) !== 'menu'; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(400); }
  await p.evaluate(() => { const m = document.querySelector('.fm-modal'); if (m) { const i = m.querySelector('input'); if (i) i.value = 'QA'; const bt = m.querySelector('.fm-b.primary') || m.querySelector('button'); bt && bt.click(); } });
  await p.evaluate(async () => { const g = window.__game; if (g._garageP) await g._garageP; });
  await p.waitForTimeout(+(A.wait || 4) * 1000);
  if (+A.prefetch > 0) {
    const t = Date.now(); await p.waitForFunction(() => !window.__prefetch || window.__prefetch.idle(), null, { timeout: +A.prefetch * 1000 }).catch(() => {});
    log('prefetch', { waited: Date.now() - t, ...(await p.evaluate(() => (window.__prefetch ? window.__prefetch.stats() : null))) });
  }
  log('boot', { ms: boot });
  const info = () => p.evaluate(() => { const g = window.__game, I = g.renderer.gl.info, m = performance.memory || {}; return { tex: I.memory.textures, geo: I.memory.geometries, progs: I.programs.length, heapMB: Math.round((m.usedJSHeapSize || 0) / 1048576), cachedCars: g.mCar && g.mCar.cacheStats ? g.mCar.cacheStats() : null }; });
  // ---------------------------------------------------------------- garage
  if (!SKIP.has('garage')) {
    const open = await p.evaluate(async () => {
      const g = window.__game, M = g.menus, P = window.__perf, t = performance.now(), before = new Set(g.renderer.gl.info.programs);
      const btn = [...document.querySelectorAll('.fm-list .fm-btn')].find((x) => /GARAGE/.test(x.textContent));
      if (btn) btn.click(); else M.push(() => M.garagePage());
      const tl = {}; const mark = (k, v) => { if (v && tl[k] === undefined) tl[k] = Math.round(performance.now() - t); };
      while (!(g.garageOn && g.model && g.garage && g.garage.ready)) { mark('showroom', g.showroomOn); mark('ready', g.garage && g.garage.ready); mark('model', g.model); mark('view', M.view === 'garage'); await new Promise((r) => setTimeout(r, 5)); if (performance.now() - t > 30000) break; }
      const pre = g._gwStat || null, lc = (sc) => { const n = { point: 0, spot: 0, spotMap: 0, dir: 0 }; sc.traverseVisible((o) => { if (!o.isLight || !o.layers.test(g.camera.layers)) return; if (o.isPointLight) n.point++; else if (o.isSpotLight) { n.spot++; if (o.map) n.spotMap++; } else if (o.isDirectionalLight) n.dir++; }); return n; };
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const first = performance.now() - t, lightsAt = { prewarm: pre, open: g.garage ? lc(g.garage.scene) : null, night: g.carfx ? g.carfx.night : null, map: g.mapId };
      await new Promise((r) => setTimeout(r, 2500));
      const gaps = P.gaps.filter(([x]) => x > t && x < t + 2500).map(([, d]) => d);
      const pr = P.progs.filter(([x]) => x > t && x < t + 2500);
      // what the programs built at the opening differ in from an older program of the same material (cache-key fields)
      const fresh = g.renderer.gl.info.programs.filter((x) => !before.has(x)), why = {}; let unmatched = 0;
      for (const f of fresh) {
        const twin = [...before].filter((o) => o.name === f.name && o.name); if (!twin.length) { unmatched++; continue; }
        const a = String(f.cacheKey).split(','); let best = null;
        for (const o of twin) { const b = String(o.cacheKey).split(','), d = []; for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) d.push(i + ':' + String(b[i]).slice(0, 14) + '>' + String(a[i]).slice(0, 14)); if (!best || d.length < best.length) best = d; }
        const k = best.join(' '); why[k] = (why[k] || 0) + 1;
      }
      return { lightsAt, fresh: fresh.length, unmatched, why: Object.entries(why).sort((x, y) => y[1] - x[1]).slice(0, 6), first: Math.round(first), hitch: Math.round(Math.max(0, ...gaps)), long: gaps.filter((d) => d > 50).length, tl, progs: pr.reduce((a, [, n]) => a + n, 0), nm: pr.map((x) => x[3]).join('|').slice(0, 300) };
    });
    log('garageOpen', open);
    if (A.gprog) log('gprog', await p.evaluate(() => { const M = window.__perf.made, open = M.filter((x) => x.garage), pre = M.filter((x) => !x.garage && /garage|Scene/i.test(x.scene));
      const sum = (L) => { const o = {}; for (const x of L) { const k = `${x.call} ${x.scene} ${x.cam} ${x.rt} ${x.li}`; o[k] = (o[k] || 0) + 1; } return Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 10); };
      return { atOpen: open.length, openBy: sum(open), prewarmBy: sum(M.filter((x) => !x.garage && x.state !== 'play')).slice(0, 10), examples: open.slice(0, 6).map((x) => x.name + ' | ' + x.call + ' ' + x.scene + ' ' + x.cam + ' ' + x.rt + ' ' + x.li),
      ownLights: [...new Set(open.filter((x) => x.own).map((x) => x.scene + ': ' + x.own))].slice(0, 2),
      // each program built at the opening against the closest program of the same material built before it (cache-key fields that differ)
      diffs: (() => { const before = M.filter((x) => !x.garage), out = {}; for (const x of open) { if (!x.name) continue; const a = x.key.split(','); let best = null;
        for (const y of before) { if (y.name !== x.name) continue; const b = y.key.split(','), d = []; for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) d.push(i + ':' + String(b[i]).slice(0, 12) + '>' + String(a[i]).slice(0, 12)); if (!best || d.length < best.d.length) best = { d, ctx: y.call + ' ' + y.scene + ' ' + y.rt }; }
        const k = (x.call + ' ' + x.scene + ' ' + x.rt) + ' vs ' + (best ? best.ctx + ' :: ' + best.d.join(' ') : 'none'); out[k] = (out[k] || 0) + 1; }
        return Object.entries(out).sort((a, b) => b[1] - a[1]).slice(0, 8); })() }; }));
    if (A.gkeys) log('gkeys', await p.evaluate((pat) => {   // --gkeys <material name>: how that material's programs differ after the garage opened
      const L = window.__game.renderer.gl.info.programs.filter((x) => String(x.name).includes(pat) || String(x.cacheKey).includes(pat)).map((x) => String(x.cacheKey).split(','));
      if (L.length < 2) return { n: L.length };
      const n = Math.max(...L.map((x) => x.length)), diff = []; for (let i = 0; i < n; i++) { const v = new Set(L.map((x) => x[i])); if (v.size > 1) diff.push(i + ':' + [...v].join('/')); }
      return { n: L.length, diff: diff.slice(0, 30) };
    }, A.gkeys));
    const sw = await p.evaluate(async (n) => {
      const g = window.__game, P = window.__perf, ids = g.carList.map((c) => c.id), out = [];
      let i = Math.max(0, ids.indexOf(g.save.car));
      for (let k = 0; k < 2 * n; k++) {
        i = (i + (k < n ? 1 : -1) + ids.length) % ids.length; const id = ids[i], pr0 = g.renderer.gl.info.programs.length, warm = !!(g.mCar.cacheStats && g.mCar.cacheStats().ready.includes(id));
        const t = performance.now(); await g.selectCar(id); const dt = performance.now() - t;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const gaps = P.gaps.filter(([x]) => x > t && x < performance.now()).map(([, d]) => d);
        out.push({ id, warm, dir: k < n ? 'next' : 'prev', ms: Math.round(dt), hitch: Math.round(Math.max(0, ...gaps)), progs: g.renderer.gl.info.programs.length - pr0, nm: P.progs.filter(([x]) => x > t).map((x) => x[3]).filter(Boolean).join('|').slice(0, 160) });
        await new Promise((r) => setTimeout(r, 900));   // a player looks at a car for a moment
      }
      return out;
    }, +(A.cars || 8));
    const ms = sw.map((x) => x.ms).sort((a, c) => a - c), hs = sw.map((x) => x.hitch).sort((a, c) => a - c);
    log('switch', { medianMs: ms[ms.length >> 1], maxMs: ms[ms.length - 1], medianHitch: hs[hs.length >> 1], maxHitch: hs[hs.length - 1], list: sw.map((x) => `${x.id}${x.warm ? '*' : ''}:${x.ms}/${x.hitch}/${x.progs}${x.nm ? '[' + x.nm + ']' : ''}`).join(' ') });
    const far = await p.evaluate(async () => {
      const g = window.__game, P = window.__perf, ids = g.carList.map((c) => c.id), cur = ids.indexOf(g.save.car), id = ids[(cur + Math.floor(ids.length / 2)) % ids.length], t = performance.now();
      await g.selectCar(id); const dt = performance.now() - t;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const gaps = P.gaps.filter(([x]) => x > t && x < performance.now()).map(([, d]) => d);
      return { id, ms: Math.round(dt), hitch: Math.round(Math.max(0, ...gaps)) };
    });
    log('farCar', far);
    // ---------------------------------------------------------------- mod shop previews (game.dress with one part, as shop.js preview())
    if (!SKIP.has('mods')) {
      await p.waitForTimeout(+(A.modwait || 3.5) * 1000);   // the time it takes to open the mod shop on the shown car
      const mods = await p.evaluate(async () => {
        const g = window.__game, P = window.__perf, car = g.carOf(g.modelId), res = [];
        const parts = [['wing', 'gtwing'], ['wing', 'swan'], ['wing', 'streetwing'], ['wing', 'ducktail'], ['wing', 'twinwing'], ['tires', 'tDrift'], ['tires', 'tSemi'], ['brakes', 'brk1'], ['susp', 'coilT'], ['exhaust', 'catback'], ['lip', 'lip'], ['skirts', 'skirts'], ['diffuser', 'diff'], ['rims', 'r5Chrome'], ['rims', 'rGold'], ['tip', 'tipBig'], ['roof', 'vortex'], ['roof', 'roofwing'], ['hood', 'vent'], ['glow', 'glowBlue'], ['fmic', 'fmic'], ['hooks', 'hooks'], ['flaps', 'flaps'], ['tint', 'tint5'], ['tails', 'smoked']];
        for (const [slot, id] of parts) {
          const pr0 = g.renderer.gl.info.programs.length, t = performance.now();
          try { g.dress(g.model, car, { ...g.career.installed(car.id), [slot]: id }); } catch (e) { /* */ }
          const dt = performance.now() - t;
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
          const gaps = P.gaps.filter(([x]) => x > t && x < performance.now()).map(([, d]) => d);
          res.push({ id, ms: Math.round(dt), hitch: Math.round(Math.max(0, ...gaps)), progs: g.renderer.gl.info.programs.length - pr0, nm: P.progs.filter(([x]) => x > t).map((x) => x[3]).filter(Boolean).join('|').slice(0, 120) });
          await new Promise((r) => setTimeout(r, 250));
        }
        try { g.dress(g.model, car); } catch (e) { /* */ }
        for (const f of ['solid', 'metallic', 'pearl', 'candy', 'satin', 'matte']) {   // [preload3] the paint shop's finishes
          const pr0 = g.renderer.gl.info.programs.length, t = performance.now();
          try { g.previewPaint('#2f6fd0', f); } catch (e) { /* */ }
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
          const gaps = P.gaps.filter(([x]) => x > t && x < performance.now()).map(([, d]) => d);
          res.push({ id: 'paint:' + f, ms: 0, hitch: Math.round(Math.max(0, ...gaps)), progs: g.renderer.gl.info.programs.length - pr0, nm: '' });
          await new Promise((r) => setTimeout(r, 250));
        }
        try { g.previewPaint(null); } catch (e) { /* */ }
        return res;
      });
      const hs2 = mods.map((x) => x.hitch).sort((a, c) => a - c);
      log('modPreview', { car: await p.evaluate(() => window.__game.modelId), prewarm: await p.evaluate(() => window.__game._pmStat || null), medianHitch: hs2[hs2.length >> 1], maxHitch: hs2[hs2.length - 1], long: mods.filter((x) => x.hitch > 50).length, progs: mods.reduce((a, x) => a + x.progs, 0), list: mods.map((x) => `${x.id}:${x.ms}/${x.hitch}/${x.progs}${x.nm ? '[' + x.nm + ']' : ''}`).join(' ') });
    }
    if (A.cycle) {
      log('cycleStart', await info());
      const cyc = await p.evaluate(async () => {
        const g = window.__game, P = window.__perf, ids = g.carList.map((c) => c.id), snaps = [], ms = [];
        let i = Math.max(0, ids.indexOf(g.save.car));
        for (let k = 0; k < ids.length; k++) {
          i = (i + 1) % ids.length; const t = performance.now(); await g.selectCar(ids[i]); ms.push(performance.now() - t);
          await new Promise((r) => setTimeout(r, 500));
          if (k % 10 === 9 || k === ids.length - 1) { const I = g.renderer.gl.info, m = performance.memory || {}; snaps.push({ k: k + 1, tex: I.memory.textures, geo: I.memory.geometries, progs: I.programs.length, heapMB: Math.round((m.usedJSHeapSize || 0) / 1048576), cars: g.mCar.cacheStats ? g.mCar.cacheStats() : null }); }
        }
        ms.sort((a, c) => a - c);
        return { n: ids.length, medianMs: Math.round(ms[ms.length >> 1]), maxMs: Math.round(ms[ms.length - 1]), snaps };
      });
      log('cycle', cyc);
    }
    await p.evaluate(() => { const g = window.__game; g.menus.showMain ? g.menus.showMain() : 0; g.showroom && g.showroom(false); });
    await p.waitForTimeout(1500);
    log('afterGarage', await info());
  }
  // ---------------------------------------------------------------- maps: load, the first 5 s after the countdown, driving, results
  if (!SKIP.has('maps')) {
    for (const id of MAPS) {
      // --cdpmap <id>: a Chrome performance trace (timeline + V8 sampling profile) from the map's start to 4 s into the run;
      // the longest main-thread tasks are broken down below (what ran in them: GC, uploads, JS functions by self time)
      let cdp = null, evs = [];
      if (A.cdpmap === id) {
        cdp = await ctx.newCDPSession(p); cdp.on('Tracing.dataCollected', (e) => { for (const x of e.value) evs.push(x); });
        await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'v8', 'v8.execute', 'disabled-by-default-v8.gc', 'disabled-by-default-v8.cpu_profiler', 'blink', 'gpu', 'gpu.angle', 'gpu.service', 'disabled-by-default-gpu.service', 'toplevel', 'loading'] } });
      }
      const r = await p.evaluate(async ([id, drive]) => {
        const g = window.__game, P = window.__perf, t = performance.now();
        g.start(id);
        if (window.__profOn) {   // --prof: the longest single call of the big per-frame steps once the run is on (countdown, first seconds)
          const W = (window.__prof = {}), wrap = (o, k, nm) => { if (!o || typeof o[k] !== 'function' || o[k].__w) return; const f = o[k]; o[k] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { const d = performance.now() - t; if (g.state === 'countdown' || g.state === 'play') { const e = W[nm] || (W[nm] = [0, 0]); e[0] = Math.max(e[0], d); e[1] += d; } } }; o[k].__w = 1; };
          const hook = () => { wrap(g, 'step', 'game.step'); wrap(g, 'simulate', 'simulate'); wrap(g, 'syncCar', 'syncCar'); wrap(g, 'updateCamera', 'camera'); wrap(g, 'pushHUD', 'hud'); wrap(g.renderer, 'render', 'render'); wrap(g.reflect, 'update', 'reflect'); wrap(g.level, 'update', 'level.update'); wrap(g.fxw, 'update', 'fx'); wrap(g.smoke, 'update', 'smoke');
            (g.level.updaters || []).forEach((u, i) => { if (!u.__w) { const f = u; g.level.updaters[i] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { const d = performance.now() - t, nm = 'updater' + i + ':' + String(f).slice(0, 40).replace(/\s+/g, ' '); const e = W[nm] || (W[nm] = [0, 0]); e[0] = Math.max(e[0], d); e[1] += d; } }; g.level.updaters[i].__w = 1; } }); };
          window.__profHook = hook;
        }
        while (!['countdown', 'play'].includes(g.state)) { await new Promise((r) => setTimeout(r, 20)); if (performance.now() - t > 180000) return { id, fail: g.state }; }
        if (window.__profHook) window.__profHook();
        const load = performance.now() - t, tc = performance.now(), pc = g.renderer.gl.info.programs.length;
        while (g.state !== 'play') await new Promise((r) => setTimeout(r, 10));
        const tp = performance.now();
        return { id, load: Math.round(load), countdownMs: Math.round(tp - tc), tc, tp, pc };
      }, [id, DRIVE]);
      if (cdp) {
        await p.waitForTimeout(4000);
        const done = new Promise((res) => cdp.once('Tracing.tracingComplete', res)); await cdp.send('Tracing.end'); await done;
        log('cdp_' + id, analyzeTrace(evs, r.tc, r.tp));
        try { (await import('node:fs')).writeFileSync('/tmp/dw_trace_' + id + '.json', JSON.stringify(evs)); } catch (e) { /* */ }
      }
      if (r.fail) { log('map_' + id, r); continue; }
      // drive: throttle held, steering swung left / right (walls, sparks, smoke, skids: the first-time effects)
      await p.keyboard.down('ArrowUp');
      const tEnd = Date.now() + DRIVE * 1000; let side = 0;
      while (Date.now() < tEnd) { const k = side % 2 ? 'ArrowLeft' : 'ArrowRight'; await p.keyboard.down(k); await p.waitForTimeout(side % 3 === 2 ? 1400 : 700); await p.keyboard.up(k); if (side % 4 === 3) { await p.keyboard.down('Space'); await p.waitForTimeout(300); await p.keyboard.up('Space'); } side++; await p.waitForTimeout(250); }
      await p.keyboard.up('ArrowUp');
      const d = await p.evaluate(([r]) => {
        const g = window.__game, P = window.__perf, now = performance.now();
        const cd = P.gaps.filter(([x]) => x > r.tc && x <= r.tp).map(([, d]) => d), f5 = P.gaps.filter(([x]) => x > r.tp && x < r.tp + 5000).map(([, d]) => d);
        const dr = P.gaps.filter(([x]) => x > r.tp && x < now).map(([, d]) => d), pr = P.progs.filter(([x]) => x > r.tc && x < now);
        const lt = P.long.filter(([x]) => x > r.tp && x < now);
        return { countdownWorst: Math.round(Math.max(0, ...cd)), first5Worst: Math.round(Math.max(0, ...f5)), first5Long: f5.filter((d) => d > 50).length, driveFrames: dr.length, driveLong: dr.filter((d) => d > 50).length, driveWorst: Math.round(Math.max(0, ...dr)), progsInRun: pr.reduce((a, [, n]) => a + n, 0), compileFrames: pr.filter(([, n, dt]) => n > 0).map(([x, n, dt, nm]) => `${((x - r.tp) / 1000).toFixed(1)}s+${n}:${Math.round(dt)}ms[${nm}]`).join(' '), longTasks: lt.length };
      }, [r]);
      // --tour: the zones a run reaches later (each track tag: tunnels, the island's glass tube, THE RING's void, Karst's
      // gallery ...) and plain respawns: the car is put there with the game's own respawn, then 1.2 s of frames are timed
      if (A.tour) log('tour_' + id, await p.evaluate(async () => {
        const g = window.__game, P = window.__perf, tr = g.level.track, stops = [], seen = new Set();
        for (const t of tr.tags || []) { if (seen.has(t.tag)) continue; seen.add(t.tag); stops.push([t.tag, (t.s0 + t.s1) / 2]); }
        const a = tr.s0 ?? 0, b = tr.s1 ?? tr.length; for (const f of [0.31, 0.62, 0.87]) stops.push(['respawn', a + (b - a) * f]);
        const out = [];
        for (const [tag, s] of stops.slice(0, 16)) {
          const t = performance.now(), pr0 = g.renderer.gl.info.programs.length;
          try { g.respawnToTrack(s); } catch (e) { out.push(tag + ':err'); continue; }
          await new Promise((r) => setTimeout(r, 1200));
          const gaps = P.gaps.filter(([x]) => x > t && x < t + 1200).map(([, d]) => d), nm = P.progs.filter(([x]) => x > t).map((x) => x[3]).filter(Boolean).join('|').slice(0, 90);
          out.push(`${tag}@${Math.round(s)}:${Math.round(Math.max(0, ...gaps))}ms/${g.renderer.gl.info.programs.length - pr0}${nm ? '[' + nm + ']' : ''}`);
        }
        const worst = Math.max(0, ...out.map((x) => +(/:(\d+)ms/.exec(x) || [0, 0])[1]));
        return { worst, stops: out };
      }));
      // --texaudit: the textures on what stands near the road: texels per meter (from the UVs and the world size), size,
      // anisotropy; the ones under 150 px/m within 40 m of the road and the anisotropy spread
      if (A.texaudit) log('tex_' + id, await p.evaluate(() => {
        const g = window.__game, tr = g.level.track, R = g.renderer.gl, maxA = R.capabilities.getMaxAnisotropy(), near = [], aniso = {};
        const pts = []; const a = tr.s0 ?? 0, b = tr.s1 ?? tr.length; for (let s = a; s < b; s += 20) pts.push([tr.x(s), tr.z(s)]);
        const dist = (x, z) => { let d = 1e9; for (const [px, pz] of pts) d = Math.min(d, (px - x) ** 2 + (pz - z) ** 2); return Math.sqrt(d); };
        const v = new (g.level.root.position.constructor)(), seenM = new Map();
        g.scene.traverse((o) => {
          if (!o.isMesh || !o.geometry || !o.geometry.attributes.uv || !o.material) return;
          const m = Array.isArray(o.material) ? o.material[0] : o.material, t = m && m.map; if (!t || !t.image || !t.image.width) return;
          o.updateWorldMatrix(true, false); o.geometry.computeBoundingSphere(); const bs = o.geometry.boundingSphere; v.copy(bs.center).applyMatrix4(o.matrixWorld);
          const d = Math.max(0, dist(v.x, v.z) - bs.radius * o.matrixWorld.getMaxScaleOnAxis());
          const key = (m.name || o.name || m.type) + '|' + t.uuid; if (seenM.has(key)) return; seenM.set(key, 1);
          const A2 = t.anisotropy | 0; aniso[A2] = (aniso[A2] || 0) + 1;
          if (d > 40) return;
          const P = o.geometry.attributes.position, U = o.geometry.attributes.uv, I = o.geometry.index; let wa = 0, ua = 0; const sc = o.matrixWorld.getMaxScaleOnAxis();
          const tri = (i) => (I ? I.getX(i) : i), n = Math.min((I ? I.count : P.count) / 3, 400);
          for (let k = 0; k < n; k++) { const i0 = tri(k * 3), i1 = tri(k * 3 + 1), i2 = tri(k * 3 + 2);
            const ax = P.getX(i1) - P.getX(i0), ay = P.getY(i1) - P.getY(i0), az = P.getZ(i1) - P.getZ(i0), bx = P.getX(i2) - P.getX(i0), by = P.getY(i2) - P.getY(i0), bz = P.getZ(i2) - P.getZ(i0);
            wa += 0.5 * Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) * sc * sc;
            ua += 0.5 * Math.abs((U.getX(i1) - U.getX(i0)) * (U.getY(i2) - U.getY(i0)) - (U.getX(i2) - U.getX(i0)) * (U.getY(i1) - U.getY(i0))); }
          if (!(wa > 0) || !(ua > 0)) return;
          const up = Math.min(t.image.width, R.capabilities.maxTextureSize), pxm = Math.sqrt(ua * t.repeat.x * t.repeat.y / wa) * up;
          near.push([Math.round(pxm), (m.name || o.name || '?').slice(0, 28) + '<' + (o.name || '') + '/' + ((o.parent && o.parent.name) || '') + '/' + ((o.parent && o.parent.parent && o.parent.parent.name) || '') + '>', t.image.width + 'x' + t.image.height, A2, Math.round(d)]);
        });
        near.sort((x, y) => x[0] - y[0]);
        return { maxAniso: maxA, aniso, nearCount: near.length, lowest: near.slice(0, 14).map((r) => r.join(' ')) };
      }));
      // results: end the run the way the game does and time the first results frames
      const res = await p.evaluate(async () => {
        const g = window.__game, P = window.__perf, pr0 = g.renderer.gl.info.programs.length, t = performance.now();
        try { g.finish(); } catch (e) { return { err: String(e).slice(0, 80) }; }
        await new Promise((r) => setTimeout(r, 5000));
        const gaps = P.gaps.filter(([x]) => x > t && x < t + 5000).map(([, d]) => d);
        return { state: g.state, worst: Math.round(Math.max(0, ...gaps)), long: gaps.filter((d) => d > 50).length, progs: g.renderer.gl.info.programs.length - pr0, nm: P.progs.filter(([x]) => x > t).map((x) => x[3]).filter(Boolean).join('|').slice(0, 160) };
      });
      log('map_' + id, { load: r.load, ...d, results: res, warmPasses: await p.evaluate(() => window.__game._wpN ?? null), drawAllMs: await p.evaluate(() => window.__game._drawAllMs ?? null) });
      if (A.prof) log('prof_' + id, await p.evaluate(() => Object.entries(window.__prof || {}).sort((a, b) => b[1][0] - a[1][0]).slice(0, 10).map(([k, [mx, tot]]) => `${k} max ${Math.round(mx)} tot ${Math.round(tot)}`)));
      // --audit: texture units of every program built so far (MAX_TEXTURE_IMAGE_UNITS), and how the lamp-pool patch's
      // pre-compile estimate (dress_kit.js samplerEstimate) compares with what the compiled programs really use
      if (A.audit) log('audit_' + id, await p.evaluate(() => {
        const R = window.__game.renderer.gl, max = R.capabilities.maxTextures, SAMP = new Set([0x8B5E, 0x8B5F, 0x8B60, 0x8B62, 0x8DC1, 0x8DC4, 0x8DC5, 0x8DCA, 0x8DCB, 0x8DCC, 0x8DCF, 0x8DD2, 0x8DD3, 0x8DD4, 0x8DD7]);
        const count = (prog) => { let k = 0, pool = false; const walk = (seq) => { for (const u of seq) { if (u.seq) walk(u.seq); else if (SAMP.has(u.type)) { k += u.size || 1; if (u.id === 'tPool') pool = true; } } }; try { walk(prog.getUniforms().seq); } catch (e) { return null; } return { k, pool }; };
        const hist = {}; let top = [];
        for (const pr of R.info.programs) { const c = count(pr); if (!c) continue; hist[c.k] = (hist[c.k] || 0) + 1; if (c.k >= max - 1) top.push(pr.name + ':' + c.k + (c.pool ? '+pool' : '')); }
        const gl = R.getContext(), diff = {}, skipped = [], under = []; let n = 0;
        for (const pr of R.info.programs) {
          let src = ''; try { const sh = gl.getAttachedShaders(pr.program) || []; for (const x of sh) if (gl.getShaderParameter(x, gl.SHADER_TYPE) === gl.FRAGMENT_SHADER) src = gl.getShaderSource(x) || ''; } catch (e) { continue; }
          const m = /\/\/ poolEst (\d+)( skip)?( [^\n]*)?/.exec(src); if (!m) continue;
          const c = count(pr); if (!c) continue; const est = +m[1], base = c.k - (c.pool ? 1 : 0), d = est - base; n++; diff[d] = (diff[d] || 0) + 1;
          if (d < 0) { if (under.length < 2) { const real = []; const walk = (seq) => { for (const u of seq) { if (u.seq) walk(u.seq); else if (SAMP.has(u.type)) real.push(u.id); } }; walk(pr.getUniforms().seq); under.push(pr.name + ':' + est + '<' + base + ' est[' + (m[3] || '').trim() + '] real[' + real.join(' ') + ']'); } else under.push(pr.name + ':' + est + '<' + base); } if (m[2]) skipped.push(pr.name + ':' + base + (base + 1 <= max ? ' (would fit)' : ''));
        }
        return { max, hist, atLimit: [...new Set(top)].slice(0, 12), pooled: n, estMinusReal: diff, under: [...new Set(under)].slice(0, 8), skipped: [...new Set(skipped)].slice(0, 8) };
      }));
      if (A.keys) log('keys_' + id, await p.evaluate((pat) => {   // --keys <pattern>: how the programs of one material differ (fields of the cache key)
        const L = window.__game.renderer.gl.info.programs.filter((x) => String(x.cacheKey).includes(pat)).map((x) => String(x.cacheKey).split(','));
        if (L.length < 2) return { n: L.length };
        const n = Math.max(...L.map((x) => x.length)), diff = []; for (let i = 0; i < n; i++) { const v = new Set(L.map((x) => x[i])); if (v.size > 1) diff.push(i + ':' + [...v].join('/')); }
        return { n: L.length, diff: diff.slice(0, 30) };
      }, A.keys));
      await p.evaluate(() => { try { window.__game.toMenu(); } catch (e) { /* */ } });
      await p.waitForTimeout(2000);
    }
    log('afterMaps', await info());
  }
  // ---------------------------------------------------------------- network: what was requested in which state
  const net = await p.evaluate(() => {
    const P = window.__perf, S = P.states, at = (t) => { let s = 'boot'; for (const [x, v] of S) { if (x > t) break; s = v; } return s; };
    const by = {}; for (const e of performance.getEntriesByType('resource')) { if (!/\/drift\//.test(e.name)) continue; const s = at(e.startTime), k = /\/cars\/[^/]+\/car\.glb/.test(e.name) ? 'carGlb' : 'other'; const o = (by[s] = by[s] || { carGlb: 0, other: 0, prefetch: 0 }); o[k]++; if (e.initiatorType === 'fetch' && window.__prefetch && window.__prefetch.issued && window.__prefetch.issued.has(e.name)) o.prefetch++; }
    return by;
  });
  log('requestsByState', net);
  log('errorsAt', await p.evaluate(() => window.__perf.errs.slice(0, 12)));
  log('unitWarnings', await p.evaluate(() => { const W = window.__perf.warns, by = {}; for (const [, st, m] of W) by[m + '/' + st] = (by[m + '/' + st] || 0) + 1; return { n: W.length, by }; }));
  const pf = await p.evaluate(() => (window.__prefetch ? { stats: window.__prefetch.stats(), duringRace: window.__prefetch.duringRace } : null));
  if (pf) log('prefetchEnd', pf);
} finally { await b.close(); fs.rmSync(prof, { recursive: true, force: true }); console.log('ERRORS', errs.length); for (const e of errs.slice(0, 10)) console.log(' ', e); }

// [preload4] the longest tasks on the renderer's main thread in a CDP trace, and what ran inside them
function analyzeTrace(evs) {
  const meta = evs.filter((e) => e.ph === 'M' && e.name === 'thread_name' && e.args && e.args.name === 'CrRendererMain');
  const mains = new Set(meta.map((e) => e.pid + ':' + e.tid));
  const onMain = (e) => mains.has(e.pid + ':' + e.tid);
  const X = evs.filter((e) => e.ph === 'X' && onMain(e) && e.dur);
  const tasks = X.filter((e) => /^(RunTask|ThreadControllerImpl::RunTask|ThreadPool_RunTask)$/.test(e.name)).sort((a, b) => b.dur - a.dur).slice(0, 3);
  // V8 sampling profile (ProfileChunk): samples with their times, per main-thread profile id
  const prof = {}; for (const e of evs) { if (e.name === 'Profile' && e.args && e.args.data) prof[e.id] = { pid: e.pid, tid: e.tid, t: e.args.data.startTime, nodes: new Map(), samples: [] }; }
  for (const e of evs) { if (e.name !== 'ProfileChunk' || !prof[e.id]) continue; const P = prof[e.id], d = e.args.data, cp = d.cpuProfile || {};
    for (const n of cp.nodes || []) P.nodes.set(n.id, n); const td = d.timeDeltas || []; (cp.samples || []).forEach((sid, i) => { P.t += td[i] || 0; P.samples.push([P.t, sid]); }); }
  const out = [];
  for (const T of tasks) {
    const a = T.ts, b = T.ts + T.dur, inner = X.filter((e) => e !== T && e.ts >= a && e.ts + e.dur <= b);
    const by = {}; for (const e of inner) { by[e.name] = (by[e.name] || 0) + e.dur; }
    const top = Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, 14).map(([k, v]) => `${k} ${Math.round(v / 1000)}ms`);
    const fc = inner.filter((e) => e.name === 'FunctionCall' || e.name === 'TimerFire' || e.name === 'FireAnimationFrame' || e.name === 'EventDispatch').sort((x, y) => y.dur - x.dur).slice(0, 5)
      .map((e) => `${e.name} ${Math.round(e.dur / 1000)}ms ${e.args && e.args.data ? (e.args.data.functionName || '') + ' ' + String(e.args.data.url || '').split('/').pop() + ':' + (e.args.data.lineNumber || '') : ''}`);
    const self = {}, incl = {};
    for (const P of Object.values(prof)) { if (!mains.has(P.pid + ':' + P.tid)) continue;
      for (const [t, sid] of P.samples) { if (t < a || t > b) continue; let n = P.nodes.get(sid); const leaf = n ? `${n.callFrame.functionName || '(anon)'} ${String(n.callFrame.url).split('/').pop()}:${n.callFrame.lineNumber}` : '?'; self[leaf] = (self[leaf] || 0) + 1;
        const seen = new Set(); while (n) { const k = `${n.callFrame.functionName || '(anon)'} ${String(n.callFrame.url).split('/').pop()}:${n.callFrame.lineNumber}`; if (!seen.has(k)) { seen.add(k); incl[k] = (incl[k] || 0) + 1; } n = n.parent ? P.nodes.get(n.parent) : null; } } }
    const tops = (o, k) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, k).map(([n, c]) => `${n} x${c}`);
    out.push({ durMs: Math.round(T.dur / 1000), inner: top, calls: fc, selfSamples: tops(self, 12), inclusiveSamples: tops(incl, 16) });
  }
  return { mainThreads: mains.size, events: evs.length, tasks: out };
}

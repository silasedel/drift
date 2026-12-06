// [tap] WALL TAP / SCRAPE / CRASH: one verdict per contact event (scoring.js). Runs the cases in dev/walltap_cases.js and
// checks each gets the one verdict it should, and never two.
//
//   node dev/walltap_test.mjs --node [--map=ring] [--car=s13]    Node: the driftrig Sim (rails only, no browser)
//   node dev/walltap_test.mjs --port=5314 lot sakura karst [--car=s13]   the page (dev server or `vite preview` on that port):
//        the full game step on each map, muted headless Chromium under /tmp/dw_headless.lock; also reads the HUD's popups.
//        --bot=40: then the drift bot drives the map for 40 s (score and contact verdicts); --trace='rear kiss 70': per-step rows
// Exit code 1 when a case fails.
const ARG = process.argv.slice(2), FLAG = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k)); return a ? (a.includes('=') ? a.split('=')[1] : true) : d; };
const maps = ARG.filter((a) => !a.startsWith('--')), car = FLAG('car', 's13');
const { CASES, findStraight, runCase } = await import('./walltap_cases.js');
let fails = 0;
const table = (rows) => { if (!rows.length) return; const ks = Object.keys(rows[0]), w = ks.map((k) => Math.max(k.length, ...rows.map((r) => String(r[k]).length))); console.log(ks.map((k, i) => k.padEnd(w[i])).join('  ')); console.log(w.map((n) => '-'.repeat(n)).join('  ')); for (const r of rows) console.log(ks.map((k, i) => String(r[k]).padEnd(w[i])).join('  ')); };

if (FLAG('node', false)) {
  process.argv.splice(2, process.argv.length, '__none__');   // driftrig runs a CLI command on import; give it none
  const R = await import('./driftrig.mjs');
  const mapId = FLAG('map', 'ring'), sim = new R.Sim(car, mapId, { assist: 0.65 }), s = findStraight(sim.road, sim.track, 60, null, sim.v);
  const env = { v: sim.v, road: sim.road, sc: sim.sc, H: R.H, step: (inp) => sim.step(inp) };
  const rows = CASES.map((c) => runCase(env, c, s)); fails += rows.filter((r) => r.ok !== 'PASS').length;
  console.log(`node Sim, map ${mapId}, car ${car}, straight at s=${Math.round(s - sim.road.sStart)}`); table(rows);
} else {
  const port = +FLAG('port', 5314), { chromium } = await import('playwright-core'), fs = await import('node:fs');
  const lock = '/tmp/dw_headless.lock', t0 = Date.now();
  while (true) { try { fs.mkdirSync(lock); break; } catch (e) { if (Date.now() - t0 > 120 * 60e3) throw new Error("lock timeout"); await new Promise((r) => setTimeout(r, 250)); } }
  const release = () => { try { fs.rmdirSync(lock); } catch (e) {} }; process.on('exit', release); for (const sg of ['SIGINT', 'SIGTERM']) process.on(sg, () => { release(); process.exit(1); });
  const browser = await chromium.launch({ args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    for (const mapId of maps.length ? maps : ['lot', 'sakura', 'karst']) {
      const page = await browser.newPage({ viewport: { width: 960, height: 540 } }), errs = [];
      page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      await page.goto(`http://127.0.0.1:${port}/?mute&dev&car=${car}`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__game && ['title', 'menu'].includes(window.__game.state), null, { timeout: 120000 });
      await page.evaluate(async ([m, c]) => { const g = window.__game; g.save.car = c; await g.start(m); }, [mapId, car]);
      await page.waitForFunction(() => ['countdown', 'play'].includes(window.__game.state), null, { timeout: 180000 });
      if (FLAG('trace', null)) page.on('console', (m) => { if (m.text().startsWith('TRACE')) console.log(m.text()); });
      const out = await page.evaluate(async ([TR, BOT]) => {
        const C = await import('/dev/walltap_cases.js'), g = window.__game, H = 1 / 240;
        g.loop = () => {};   // the test steps the game itself
        for (let i = 0; i < 600 && g.state === 'countdown'; i++) g.step(1 / 60);
        const free0 = g.run.free; g.settings.steerAssist = 0.65; g.run.free = false;   // popups on, as in a scored run (the lot is a free practice map)
        const pops = [], pop0 = g.hud.popup.bind(g.hud); g.hud.popup = (t, k) => { pops.push(t); pop0(t, k); };
        let cur = null; const orig = g.input.update;
        g.input.update = function () { const st = this.state; Object.assign(st, cur); st.digital = false; st.pause = st.camera = st.reset = st.shiftUp = st.shiftDown = false; return st; };
        // one physics step per call: the game's own frame step at 1/240 s (input, simulate with scoring, HUD popups)
        const env = { v: g.veh, road: g.level.road, sc: g.scoring, H, step: (inp) => { cur = inp; g.acc = 0; g.step(H); } };
        const sol = g.level.solids || [], blocked = (x, z) => sol.some((o) => !o.down && Math.hypot(o.x - x, o.z - z) < (o.r ?? Math.hypot(o.hx || 0, o.hz || 0)) + 2.5);
        const s = C.findStraight(g.level.road, g.level.track, 60, blocked, g.veh), rows = [];
        for (const c of C.CASES) { if (TR && c.name !== TR) continue; pops.length = 0; env.trace = TR ? [] : null; const r = C.runCase(env, c, s); if (TR) console.log('TRACE\n' + env.trace.join('\n')); r.hud = pops.filter((t) => /WALL TAP|SCRAPE|CRASH/.test(t)).join(' | ') || '-'; rows.push(r); }
        g.input.update = orig; g.run.free = free0;
        // the drift bot (dev/driftbot.js) drives the map from near the start: its score and its contact verdicts
        let bot = null;
        if (BOT > 0) {
          const W = (await import('/dev/wave.js')).W, B = await import('/dev/driftbot.js');
          W.at(20); g.scoring.reset(); const r = B.run(W, BOT, { skill: 'expert', assist: 0.3, fresh: true }), sc = g.scoring, n = {};
          for (const x of sc.verdicts) { const k = x.kind + (x.why ? ' ' + x.why : ''); n[k] = (n[k] || 0) + 1; }
          bot = { secs: BOT, s: r.s, score: sc.score + Math.round(sc.chain), drifts: sc.stats.drifts, taps: sc.stats.wallTaps, scrapes: sc.stats.scrapes, crashes: sc.stats.hits, verdicts: n };
        }
        return { s: Math.round(s - g.level.road.sStart), car: g.veh.S.id, rows, bot };
      }, [FLAG('trace', null), +FLAG('bot', 0)]);
      // the HUD must show exactly the verdict's own label, and only one per event
      for (const r of out.rows) if (r.ok === 'PASS' && r.hud !== (r.text || '-')) { r.ok = 'FAIL'; r.got += ' [hud: ' + r.hud + ']'; }
      fails += out.rows.filter((r) => r.ok !== 'PASS').length;
      console.log(`\n${mapId} (page), car ${out.car}, straight at s=${out.s}, errors ${errs.length}`); errs.slice(0, 5).forEach((e) => console.log('  ' + e.slice(0, 200)));
      table(out.rows.map(({ text, ...r }) => r));
      if (out.bot) console.log('drift bot (expert, ' + out.bot.secs + ' s):', JSON.stringify(out.bot));
      await page.close();
    }
  } finally { await browser.close(); release(); }
}
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exitCode = fails ? 1 : 0;

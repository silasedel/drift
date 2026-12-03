// Headless, muted: main-thread cost of audio start-up, done the way src/drift/game.js does it. prepare() during
// loading (longest single task measured), then the first key press: init() + settings + the first music/car calls,
// all synchronous (the part that would freeze the screen). Then startMenuMusic() timing. Needs the dev server.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/homebrew/lib/node_modules/playwright'); }
setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 120000);
(async () => {
  const b = await pw.chromium.launch({ headless: true, args: ['--mute-audio'] }); const p = await b.newPage();
  await p.goto('http://localhost:5181/package.json');
  console.log(JSON.stringify(await p.evaluate(async () => {
    const { DriftAudio } = await import('/src/drift/audio.js?v=' + Date.now()), out = {}, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const longs = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) longs.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] });
    const a = new DriftAudio(); let t = performance.now();
    const pr = a.prepare(); out.prepareSyncMs = +(performance.now() - t).toFixed(1);
    await pr; out.prepareTotalMs = Math.round(performance.now() - t); await sleep(50); out.longTasksDuringLoadingMs = longs.splice(0);
    out.stateBeforeGesture = a.ctx.state;
    // the first key press (synchronous part)
    t = performance.now();
    a.init(); a.setVolumes({ master: 0.8, engine: 0.8, tires: 0.8, sfx: 0.8, music: 0.7 }); a.setMusic('menu'); a.setCar({ id: 'ronin', engine: 'i6', cylinders: 6, idle: 950, redline: 8200, turbo: true });
    out.gestureMs = +(performance.now() - t).toFixed(1);
    await sleep(1500); out.longTasksAfterGestureMs = longs.splice(0); out.stateAfter = a.ctx.state;
    const r = await a.startMenuMusic({ lead: 0.4 }), now = a.ctx.currentTime, v = a._mCur, s = v.song;
    let pos = r.hitAt - v.t0; if (pos >= s.loopEnd) pos = s.loopStart + ((pos - s.loopStart) % (s.loopEnd - s.loopStart));
    out.hit = { synced: r.synced, aheadS: +(r.hitAt - now).toFixed(3), barsFromFirstHit: +((pos - s.hitOffset) / r.bar).toFixed(4) };
    a.dispose(); return out;
  })));
  await b.close(); process.exit(0);
})();

// Headless, muted checks of the music system in src/drift/audio.js (needs the dev server on :5181). Drives DriftAudio
// the way src/drift/game.js does: new DriftAudio() → setMuted(true) under ?mute → init() on the first gesture →
// setVolumes(settings) → setMusic(slot) every frame. Checks: no music file is requested under ?mute or with Music 0;
// with music on only the slot's song loads; startMenuMusic() puts the hit `lead` ahead on the song's downbeat grid; a
// circuit's drive slot is silent; the menu → circuit change fades the menu song out.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/homebrew/lib/node_modules/playwright'); }
(async () => {
  const browser = await pw.chromium.launch({ headless: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage(), req = [];
  page.on('request', (r) => { if (/\/drift\/audio\/music_/.test(r.url())) req.push(r.url().split('/').pop()); });
  await page.goto('http://localhost:5181/package.json');
  const res = await page.evaluate(async () => {
    const { DriftAudio } = await import('/src/drift/audio.js?v=' + Date.now()), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
    const frames = async (a, slot, n = 30) => { for (let i = 0; i < n; i++) { a.setMusic(slot); await sleep(16); } };
    // ?mute
    let a = new DriftAudio(); a.setMuted(true); a.init(); await a.whenReady(); a.setVolumes({ master: 0, music: 0.7 }); await frames(a, 'menu'); out.mute = { voices: a._mv ? a._mv.length : 0 }; a.dispose();
    // Music 0
    a = new DriftAudio(); a.init(); await a.whenReady(); a.setVolumes({ master: 0.8, music: 0 }); await frames(a, 'menu'); await frames(a, 'garage'); out.music0 = { voices: a._mv ? a._mv.length : 0 };
    out.music0.sync = await a.startMenuMusic({ lead: 0.4 }); a.dispose();
    out.reqAfterOffTests = performance.getEntriesByType('resource').filter((e) => /music_/.test(e.name)).length;
    // music on
    a = new DriftAudio(); a.init(); await a.whenReady(); a.setVolumes({ music: 0.7 });
    const r = await a.startMenuMusic({ lead: 0.4 }), now = a.ctx.currentTime, v = a._mCur, s = v.song;
    let p = r.hitAt - v.t0; if (p >= s.loopEnd) p = s.loopStart + ((p - s.loopStart) % (s.loopEnd - s.loopStart));
    out.sync = { synced: r.synced, aheadS: +(r.hitAt - now).toFixed(3), songPosAtHit: +p.toFixed(4), hitOffset: s.hitOffset, musicHitAt: a.musicHitAt() === r.hitAt };
    await sleep(3000);   // a second request while it plays: next downbeat
    const r2 = await a.startMenuMusic({ lead: 0.4 }); let p2 = r2.hitAt - v.t0; if (p2 >= s.loopEnd) p2 = s.loopStart + ((p2 - s.loopStart) % (s.loopEnd - s.loopStart));
    out.sync2 = { synced: r2.synced, aheadS: +(r2.hitAt - a.ctx.currentTime).toFixed(3), barsFromHit: +((p2 - s.hitOffset) / r2.bar).toFixed(4) };
    // menu → circuit: silence
    a.setMap('circuit'); await frames(a, 'drive', 10); const g = v.g; await sleep(2600);
    out.circuit = { cur: a._mCur, menuGainAfter: +g.gain.value.toFixed(4) };
    a.setMap('sakura'); a.setMusic('menu'); a.setMusic('drive'); await sleep(800); out.sakura = a._mCur && a._mCur.song.file;
    a.dispose();
    return out;
  });
  res.requests = req;
  console.log(JSON.stringify(res, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });

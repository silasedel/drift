// [scwhine] Trace a fitted blower through the real game, muted: fit the part through the career API (creative mode), pick
// the car, start a map, hold the throttle through the gears, lift; log every 100 ms what the audio graph is doing (the
// blower layers' gains and pitch, the engine level, rpm, gear) and record the game's own mix just before the mute gain
// (the player's sound, which --mute-audio and ?mute keep off the speakers) to a WAV through a ScriptProcessor tap.
//   node dev/sc_trace.mjs <carId> <partId|none> <outPrefix> [port] [camera chase|hood] [mapId]
// Takes the machine-wide headless lock itself.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [carId = 'ae86', partId = 'super', out = '/tmp/sc_trace', port = '5351', cam = 'chase', mapId = 'lot'] = process.argv.slice(2);
// the machine-wide headless lock has two slots: take whichever is free (never both), release it when done
let LOCK = null;
while (!LOCK) { for (const L of ['/tmp/dw_headless.lock', '/tmp/dw_headless.lock2']) { try { fs.mkdirSync(L); LOCK = L; break; } catch (e) { /* taken */ } } if (!LOCK) await new Promise((r) => setTimeout(r, 300)); }
const release = () => { try { fs.rmdirSync(LOCK); } catch (e) { /* gone */ } };
process.on('exit', release); process.on('SIGINT', () => { release(); process.exit(130); });
const b = await chromium.launch({ args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await p.goto(`http://127.0.0.1:${port}/?mute&dev`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.career && window.__game.carList, null, { timeout: 120000 });
  await p.keyboard.press('Shift');   // a gesture: the audio graph builds
  const setup = await p.evaluate(async ([carId, partId, cam, mapId]) => {
    const g = window.__game; g.save.settings.mode = 'creative';
    const st = g.career.state(carId); for (const k of Object.keys(st.mods)) delete st.mods[k];
    if (partId !== 'none') for (const pid of partId.split('+')) g.career.install(carId, pid);
    g.refitCar(carId, false); await g.selectCar(carId); g.settings.camera = cam;
    g.start(mapId);
    return { creative: g.career.creative, mods: g.career.installed(carId) };
  }, [carId, partId, cam, mapId]);
  await p.waitForFunction(() => ['play', 'countdown'].includes(window.__game.state), null, { timeout: 180000 });
  await p.waitForFunction(() => window.__game.state === 'play', null, { timeout: 30000 });
  // tap: the mix just before the mute gain, recorded through a MediaStreamDestination
  await p.evaluate(() => {
    const g = window.__game, A = g.audio, ctx = A.ctx; g.cam.mode = g.settings.camera;
    // a ScriptProcessor copies the samples (it feeds a zero gain, so nothing more reaches the output)
    const sp = ctx.createScriptProcessor(4096, 2, 2), z = ctx.createGain(); z.gain.value = 0; A.clip.connect(sp); sp.connect(z); z.connect(ctx.destination);
    const L = [], R = []; sp.onaudioprocess = (e) => { L.push(new Float32Array(e.inputBuffer.getChannelData(0))); R.push(new Float32Array(e.inputBuffer.getChannelData(1))); };
    window.__rec = { sp, L, R, sr: ctx.sampleRate };
    // ?mute zeroes the master volume as well as the mute gain: for the tap, the master goes back to the player's setting
    // while the mute gain (after the tap) stays at 0, so the speakers still get nothing
    const mv = g.settings.master ?? 0.8; window.__mv = () => { A.master.gain.value = mv; };
    window.__mv();
    window.__log = []; const t0 = performance.now();
    window.__tick = setInterval(() => { window.__mv();
      const v = g.veh, E = A.eng, S = E && E.smp, c = A.car, d = A.def || {};
      window.__log.push({ t: +((performance.now() - t0) / 1000).toFixed(2), rpm: Math.round(v.rpm), gear: v.gear, thr: +v.throttle.toFixed(2), turbo: c.turbo, induction: c.mod && c.mod.induction || null, sc: d.sc || null,
        scF: E.sc ? Math.round(E.sc.frequency.value) : null, scG: E.scG ? +E.scG.gain.value.toFixed(4) : null, scXG: E.scXG ? +E.scXG.gain.value.toFixed(4) : null,
        scW: E.scW ? +E.scW.gain.value.toFixed(4) : null, engLv: S ? +S.level.gain.value.toFixed(3) : null, twG: E.twG ? +E.twG.gain.value.toFixed(4) : null, spoolG: E.spoolG ? +E.spoolG.gain.value.toFixed(4) : null, cam: g.cam.mode, ctx: ctx.state, mute: A.mute.gain.value, master: A.master.gain.value });
    }, 100);
  });
  await p.waitForTimeout(800);
  await p.keyboard.down('ArrowUp'); await p.waitForTimeout(6500); await p.keyboard.up('ArrowUp');
  await p.waitForTimeout(2500);
  const res = await p.evaluate(async () => {
    clearInterval(window.__tick); const R = window.__rec; R.sp.onaudioprocess = null;
    const n = R.L.reduce((a, x) => a + x.length, 0), I = new Int16Array(n * 2); let o = 0;
    for (let k = 0; k < R.L.length; k++) for (let i = 0; i < R.L[k].length; i++) { I[o++] = Math.max(-32768, Math.min(32767, Math.round(R.L[k][i] * 32767))); I[o++] = Math.max(-32768, Math.min(32767, Math.round(R.R[k][i] * 32767))); }
    const buf = new Uint8Array(I.buffer); let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return { log: window.__log, pcm: btoa(s), sr: R.sr };
  });
  { const pcm = Buffer.from(res.pcm, 'base64'), h = Buffer.alloc(44), sr = res.sr;
    h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
    h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
    fs.writeFileSync(out + '.wav', Buffer.concat([h, pcm])); }
  fs.writeFileSync(out + '_log.json', JSON.stringify({ setup, log: res.log }, null, 0));
  console.log(JSON.stringify(setup));
  for (const r of res.log.filter((_, i) => i % 5 === 0)) console.log(JSON.stringify(r));
  console.log('ERRORS', errs.length); errs.slice(0, 8).forEach((e) => console.log(' ', e));
} finally { await b.close(); release(); }

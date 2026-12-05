// [perf] Do the frame-time safety nets react? Runs the real game loop (requestAnimationFrame, dynamic resolution on with ?drs=1,
// quality 'auto') in one muted headless Chromium (under the headless lock), loads the GPU artificially with the pipeline's dev
// load pass (window.__gpuload = K passes of the calibration workload at the internal render size, photoreal.js gpuLoad), and
// samples twice a second: render scale, tier, the deferred tier, the frame interval dynamic resolution saw (avg) and its GPU
// time (gpuMs). Phases (seconds): calm, a load the 0.7 scale can absorb, none (does it climb back), a load no scale absorbs
// (tier step-down, deferred mid-run), then the menu (is the deferred tier applied?).
// --noback: the step-up back-off off (renderer drs.noBack, the behaviour before it). --notimer: no GPU timer queries (Safari, Firefox): dynamic resolution has only the frame interval to go by.
//   node dev/drs_check.mjs [--notimer] [--map valley] [--tier mhigh] [--port 5331] [--size 1280x720] [--loads 6,30] [--secs 6,14,12,14]
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const A = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => { if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]); return acc; }, []));
const map = A.map || 'valley', tier = A.tier || 'mhigh', port = A.port || 5331, [vw, vh] = String(A.size || '1280x720').split('x').map(Number);
const [loadA, loadB] = String(A.loads || '6,30').split(',').map(Number), secs = String(A.secs || '6,14,12,14').split(',').map(Number);
const LOCK = '/tmp/dw_headless.lock';
let held = false;
const release = () => { if (!held) return; held = false; try { fs.rmdirSync(LOCK); } catch (e) { /* gone */ } };
while (true) { try { fs.mkdirSync(LOCK); held = true; break; } catch (e) { await new Promise((r) => setTimeout(r, 300)); } }
process.on('exit', release); for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { release(); process.exit(1); });

const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
  await p.goto(`http://127.0.0.1:${port}/?mute&dev&drs=1`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game, null, { timeout: 90000 });
  await p.evaluate((mid) => window.__game.start(mid), map);
  await p.waitForFunction(() => ['countdown', 'play'].includes(window.__game.state), null, { timeout: 180000 });
  await p.evaluate(({ tier, notimer, noback }) => {
    const g = window.__game, R = g.renderer; g.noAutoPause = true; g.settings.quality = 'auto';
    R.applyQuality(tier); g.level.setupShadows(R.q); R.drs.on = true; R.pipe.autoTimer = !notimer; R.drs.tierFloor = false; R.pipe.setScale(1);
    if (notimer) { R.pipe._ext = null; R.pipe.gpuMs = 0; }
    R.drs.noBack = noback;
    // keep the car rolling down the course (throttle, centre-line steer) so the frames are driving frames
    const tr = g.level.track, orig = g.input.update;
    g.input.update = function () { const st = orig.call(this), v = g.veh; if (!v) return st; const s = v.hintS, look = 10 + v.speed * 0.55, want = Math.atan2(tr.x(s + look) - v.x, tr.z(s + look) - v.z), e = Math.atan2(Math.sin(want - v.h), Math.cos(want - v.h)); st.steer = Math.max(-1, Math.min(1, -e * 2.2)); st.throttle = v.speed < 20 ? 1 : 0.2; st.brake = 0; st.handbrake = 0; st.pause = false; return st; };
    window.__log = []; const t0 = performance.now();
    window.__tick = setInterval(() => { const D = R.drs; window.__log.push([+((performance.now() - t0) / 1000).toFixed(1), R.pipe.scale, R.qualityName, g._tierDue || '-', D.avg ? +D.avg.toFixed(1) : 0, +(R.pipe.gpuMs || 0).toFixed(1), D.hz || 0, window.__gpuload || 0, g.state]); }, 500);
  }, { tier, notimer: !!A.notimer, noback: !!A.noback });
  const phase = async (load, s, name) => { await p.evaluate((k) => { window.__gpuload = k; }, load); await p.waitForTimeout(s * 1000); return name; };
  await phase(0, secs[0], 'calm');
  await phase(loadA, secs[1], 'loadA');
  await phase(0, secs[2], 'off');
  await phase(loadB, secs[3], 'loadB');
  // the menu: a deferred tier is applied at the next loading screen / menu (game.applyDueTier from start())
  const menu = await p.evaluate(async () => { const g = window.__game; const due = g._tierDue; let applied = null; try { applied = g.applyDueTier(); } catch (e) { applied = String(e); } return { due, applied, tier: g.renderer.qualityName }; });
  await phase(0, 4, 'after');
  const log = await p.evaluate(() => { clearInterval(window.__tick); return window.__log; });
  console.log('t scale tier due avgMs gpuMs hz load state');
  for (const r of log) console.log(r.join(' '));
  console.log(JSON.stringify({ menu, errors: errs }));
  await ctx.close();
} finally { await b.close(); release(); }

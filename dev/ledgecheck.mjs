// [ledge] In the built game (muted, under a headless lock slot): find a ledge beside the road (the terrain dropping more than
// --drop m within 3 m, within reach of the road's edge), put the car on the ground before it facing over it at each speed,
// and log the flight: height over the ground, air state, vertical speed, pitch and roll, every frame; a frame sequence of
// screenshots (frames/<map>_<kmh>_NN.jpg) and a contact sheet per run. The off-road respawn is held off during the run
// (the run is the test), then let run to show the respawn.
//   node dev/bg_locked.mjs node dev/ledgecheck.mjs [--port=5315] [--maps=highland,karst,coast] [--kmh=20,50] [--drop=2.5] [--out=dir]
//   mode bumps: --bumps (off-road over the terrain at speed, no ledge: ground contact, crests)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const ARG = process.argv.slice(2), F = (k, d) => { const a = ARG.find((x) => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const PORT = +F('port', 5315), maps = F('maps', 'highland,karst,coast').split(','), speeds = F('kmh', '20,50').split(',').map(Number), DROP = +F('drop', 2.5), OUT = F('out', '/tmp/ledge_frames'), BUMPS = ARG.includes('--bumps');
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } }); const errs = [];
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); }); p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e).slice(0, 200)));
await p.goto(`http://localhost:${PORT}/?mute`, { waitUntil: 'load' });
await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
for (const mp of maps) {
  await p.evaluate((id) => window.__game.start(id), mp);
  await p.waitForFunction(() => window.__game.state === 'play', null, { timeout: 240000 });
  await p.waitForTimeout(800);
  // the ledges: along the course every 6 m, both sides, from just past the road's edge outward: a drop of DROP m within 3 m
  const L = await p.evaluate(({ DROP, BUMPS }) => {
    const g = window.__game, road = g.level.road, T = g.level.terrain, tr = road.track, out = [];
    if (!T) return out;
    const s0 = road.sStart + 30, s1 = Math.min(road.sFinish - 30, s0 + 4000);
    for (let s = s0; s < s1; s += 6) for (const sd of [-1, 1]) {
      const i = Math.round(s / road.ds), rw = road.rw[i] || 5, yR = tr.y(s);
      let prev = null;
      for (let d = rw + 3; d < rw + 30; d += 0.5) {
        const P = road.pose(s, sd * d, {}), h = T.height(P.x, P.z);
        if (d === rw + 3 && Math.abs(h - yR) > 2.5) break;
        if (BUMPS && d === rw + 3 && s % 60 < 6) { out.push({ s, sd, d: rw + 8 + (road.railOff || 0), along: true }); break; }   // (bumps: off the road beside it, driving along it)              // the ground beside the road must start near it
        if (prev !== null && !BUMPS) { const P3 = road.pose(s, sd * (d + 3), {}), h3 = T.height(P3.x, P3.z); if (h - h3 > DROP && d > rw + (road.railOff || 0) + 5) { out.push({ s, sd, d, h, h3 }); break; } }
        prev = h;
      }
      if (out.length > 40) break;
    }
    return out;
  }, { DROP, BUMPS });
  console.log(`${mp}: ${L.length} ledges found${L[0] ? ', first at s ' + Math.round(L[0].s) + ' side ' + L[0].sd + ', ' + (L[0].h - L[0].h3).toFixed(1) + ' m in 3 m' : ''}`);
  if (!L.length) continue;
  const pick = L[Math.min(L.length - 1, Math.floor(L.length * +F('pick', 0.33)))];
  for (const kmh of speeds) {
    const tag = `${mp}_${kmh}`;
    await p.evaluate(({ pick, kmh }) => {
      const g = window.__game, road = g.level.road, v = g.veh, R = g.run;
      g._noOff = g._noOff || g.watchOffTrack; g.watchOffTrack = () => {}; g.watchStuck = () => {};
      const A = pick.along ? road.pose(pick.s, pick.sd * pick.d, {}) : road.pose(pick.s, pick.sd * (pick.d - 9), {}), B = pick.along ? road.pose(pick.s + 1, pick.sd * pick.d, {}) : road.pose(pick.s, pick.sd * (pick.d - 8), {}), h = Math.atan2(B.x - A.x, B.z - A.z);
      if (R) { R.roll = null; R.fall = null; R.sink = null; } if (g._air) g._air.live = false; g.cam.init = false;
      v.reset(A.x, A.z, h, kmh / 3.6); v.hintS = pick.s; v.y = g.level.terrain.height(A.x, A.z); v.groundY = v.y;
      g.input.enabled = false; g._ledgeLog = []; g._ledgeT0 = g.time || 0;
      // a spectator camera beside the ledge, level with its top, looking at the car (the chase camera sits in the grass off-road)
      const E = road.pose(pick.s, pick.sd * pick.d, {}), nx = B.z - A.z, nz = -(B.x - A.x), nl = Math.hypot(nx, nz) || 1, ey = g.level.terrain.height(E.x, E.z);
      g._camKeep = g._camKeep || g.updateCamera; g.updateCamera = function () { const c = this.camera, vv = this.veh, M = this.model; if (pick.along) c.position.set(vv.x + nx / nl * 12 - (B.x - A.x) * 4, (vv.y || 0) + 2.5, vv.z + nz / nl * 12 - (B.z - A.z) * 4); else c.position.set(E.x + nx / nl * 16, ey + 3, E.z + nz / nl * 16); const P = M ? M.root.position : { x: vv.x, y: vv.y || 0, z: vv.z }; c.lookAt(P.x, P.y + 0.6, P.z); c.updateMatrixWorld(); };
      let flew = false; const hold = setInterval(() => { const vv = g.veh, on = !!(g._air && g._air.on); if (on) flew = true; if (!flew && vv.speed > 0.5 && vv.speed < kmh / 3.6) { const f = kmh / 3.6 / vv.speed; vv.vx *= f; vv.vz *= f; } }, 20);   // (the approach held at the test speed, as a throttle would, until it leaves the ground)
      g._ledgeHold = hold;
    }, { pick, kmh });
    const frames = [];
    for (let k = 0; k < 28; k++) {
      await p.waitForTimeout(110);
      const st = await p.evaluate(() => { const g = window.__game, v = g.veh, A = g._air, Rr = g.run && g.run.roll; if (!g._lA) g._lA = 0;
        return { piv: !!(A && A.live && !A.on && (A.cF === false || A.cR === false)), y: +(v.y ?? 0).toFixed(2), g: +(v.groundY ?? 0).toFixed(2), air: !!(A && A.live && A.on), vy: A ? +(A.vy || 0).toFixed(2) : 0, pitch: +(Math.atan(v.slopeF || 0) * 57.3).toFixed(1), roll: +(Math.atan(v.slopeR || 0) * 57.3).toFixed(1), kmh: Math.round(v.speed * 3.6), tumble: !!(Rr && Rr.tumble), up: Rr && Rr.tumble ? +Rr.tumble.M[1][1].toFixed(2) : 1 }; });
      frames.push(st);
      const f = `${OUT}/${tag}_${String(k).padStart(2, '0')}.jpg`; await p.screenshot({ path: f, type: 'jpeg', quality: 70 });
    }
    console.log(`  ${kmh} km/h: ` + frames.map((q, k) => `${k}:${q.tumble ? 'T' + (q.up < 0 ? 'u' : '') : q.air ? 'A' : q.piv ? 'P' : '-'}${q.pitch}/${(q.y - q.g).toFixed(1)}`).join(' '));
    await p.evaluate(() => { const g = window.__game; clearInterval(g._ledgeHold); g.input.enabled = true; if (g._camKeep) { g.updateCamera = g._camKeep; delete g._camKeep; } if (g._noOff) { delete g.watchOffTrack; delete g.watchStuck; } g.respawnToTrack(); });
    try { execFileSync('python3', ['-c', `
from PIL import Image
import glob
fs = sorted(glob.glob('${OUT}/${tag}_*.jpg'))[:24]
W, H = 320, 180
sheet = Image.new('RGB', (W * 6, H * ((len(fs) + 5) // 6)), (0, 0, 0))
for k, f in enumerate(fs):
    im = Image.open(f).resize((W, H)); sheet.paste(im, ((k % 6) * W, (k // 6) * H))
sheet.save('${OUT}/${tag}_sheet.jpg', quality=80)
`]); } catch (e) { console.log('sheet failed', String(e).slice(0, 100)); }
  }
}
console.log('ERRORS', errs.length, errs.slice(0, 3).join(' | '));
await b.close();

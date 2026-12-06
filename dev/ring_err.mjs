// [ring2] (void round) load THE RING muted and print every warning / error and the dressing's stats (take the headless lock first)
//   node dev/ring_err.mjs [port]
import { chromium } from 'playwright-core';
const port = process.argv[2] || '5302', railsAt = (process.argv[3] || '').split(',').filter(Boolean).map(Number);   // lap distances: print the rails' state there
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 800, height: 450 } });
  p.on('console', (m) => { const t = m.text(); if ((m.type() === 'warning' || m.type() === 'error') && !/GPU stall|WebGL/.test(t)) console.log(m.type(), t.slice(0, 800)); });
  p.on('pageerror', (e) => console.log('PAGEERR', String(e.stack || e).slice(0, 800)));
  await p.goto(`http://127.0.0.1:${port}/?mute&dev`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game && window.__game.state !== 'boot', null, { timeout: 120000 });
  await p.evaluate(() => window.__game.start('ring'));
  await p.waitForFunction(() => ['countdown', 'play'].includes(window.__game.state), null, { timeout: 240000 });
  if (railsAt.length) console.log('rails [s, leftOpen, rightOpen, curvature, lift, rw]', JSON.stringify(await p.evaluate((list) => { const g = window.__game, r = g.level.road, tr = g.level.track; return list.map((ls) => { const s = r.sLine + ls, i = Math.round(s / r.ds); return [ls, r.railOpen ? r.railOpen[0][i] : -1, r.railOpen ? r.railOpen[1][i] : -1, +tr.curvature(s).toFixed(3), +r.lift[i].toFixed(1), +r.rw[i].toFixed(1)]; }); }, railsAt)));
  if (process.argv.includes('--hole')) console.log('hole', JSON.stringify(await p.evaluate(() => {
    const g = window.__game, road = g.level.road, B = g.level.ringBreach, s = road.sLine + (B.gap[0] + B.gap[1]) / 2, out = [];
    for (const t of [-2, -0.5, 0.5, 2, 3.5]) { const q = road.pose(s, t, {}), S = road.surface(q.x, q.z, s, {}); out.push([t, +S.t.toFixed(2), +(S.s - road.sLine).toFixed(1), !!S.hole, +S.y.toFixed(1), !!road.inHole(s, t), !!g.inPit(s, t, 0)]); }
    return { holes: road.holes, out };
  })));
  // --fall: drive off the Breach's catwalk (and the sky hairpin's open edge, and into the bite) and watch the car fall and come back
  if (process.argv.includes('--fall')) {
    await p.waitForFunction(() => window.__game.state === 'play', null, { timeout: 30000 });
    for (const [label, which, side, ang, sp] of (process.argv.includes('--bite') ? [['bite', 'gap', 0, 0, 12]] : [['catwalk', 'mid', -1, 0.9, 16], ['sky', 'sky', -1, 0.8, 14], ['bite', 'gap', 0, 0, 12]])) {
      const r = await p.evaluate(async ([which, side, ang, sp]) => {
        const g = window.__game, road = g.level.road, L = g.level, B = L.ringBreach, v = g.veh;
        let s = which === 'mid' ? road.sLine + (B.catwalk[0] + B.catwalk[1]) / 2 - 20 : which === 'gap' ? road.sLine + B.gap[0] - 20 : null, t = 0;
        if (which === 'sky') { const tg = L.track.tags.find((q) => q.tag === 'sky'); s = (tg.s0 + tg.s1) / 2; }
        if (which === 'gap') t = 2.2;   // on the right half: straight into the bite
        const p0 = road.pose(s, t, {}); v.reset(p0.x, p0.z, p0.h - side * ang, sp); v.hintS = s; v.y = road.surface(p0.x, p0.z, s, {}).y; g.cam.init = false; g.run.finished = false;
        const y0 = v.y, log = [];
        for (let k = 0; k < 16; k++) { await new Promise((res) => setTimeout(res, 250)); log.push([+(v.y - y0).toFixed(1), +(g.fade || 0).toFixed(2), Math.round(v.hintS - s), +(v.t || 0).toFixed(1), g._air ? (g._air.live ? 1 : 0) + '' + (g._air.pit ? 1 : 0) + (g._air.on ? 1 : 0) : '-', (g._wh || []).join('')]); }
        return log;
      }, [which, side, ang, sp]);
      console.log('fall', label, JSON.stringify(r));
    }
  }
  console.log(JSON.stringify(await p.evaluate(() => { const L = window.__game.level; return { env: L.ringEnv, extras: L.ringExtras, stats: L.ringStats, breach: L.ringBreach, tech: L.ringTech, road: L.ringRoadside }; })).slice(0, 2000));
} finally { await b.close(); }

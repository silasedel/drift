// [pg2] Proving Ground stills: free-camera views in the pad's own (s, t) frame (absolute track s, t metres right), plus
// driven scenes (donuts on a skidpad, a run through the slalom course, a tire-stack hit), muted, under the headless lock.
//   node dev/pg2_shots.mjs --port 5317 --out /Users/silasedel/dw_overnight/shots/pg_v2 --tag before [--only a,b] [--q high]
// A view is [name, s, t, up, s2, t2, up2, fov]; a scene is { name, run: 'donut' | 'zig' | 'hit', ... } (see SCENES).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a.splice(i, 2)[1] : d; };
const PORT = opt('port', 5317), OUT = opt('out', '/Users/silasedel/dw_overnight/shots/pg_v2'), TAG = opt('tag', 'x'), Q = opt('q', 'high'), ONLY = opt('only', ''), W0 = +opt('w', 1600), MAPS = opt('map', 'pg').split(',');
const VIEWS = [
  ['overview', 40, -60, 30, 300, 40, 0, 60],
  ['venue', 215, 30, 2.2, 100, 108, 7, 55],
  ['card', 250, 10, 1.6, 120, 100, 5, 62],
  ['tower', 150, 70, 3, 118, 98, 12, 55],
  ['pits', 200, 80, 2.2, 150, 100, 2, 60],
  ['masts', 330, 95, 2.5, 470, 160, 14, 55],
  ['gantry', 170, -10, 2, 118, 0, 5, 60],
  ['grandstand', 200, -70, 3, 110, -108, 4, 55],
  ['skid40', 236, -15, 9, 236, -70, 0, 60],
  ['zig', 480, -10, 30, 610, 45, 0, 60],
  ['zig2', 190, 0, 18, 260, 35, 0, 60],
  ['loop', 690, -40, 6, 760, -90, 0, 60],
  ['far', 840, 0, 4, 500, 0, 3, 55],
  ['masthead', 152, 62, 21, 135, 84, 23.5, 40],
  ['edge1', 330, 128, 2.2, 420, 200, 4, 60],
  ['edge2', 420, 60, 30, 520, 230, 0, 60],
  ['edge3', 600, -136, 1.8, 520, -195, 5, 60],
  ['padlow', 420, -5, 1.6, 560, 20, 0, 62],
  ['padhigh', 300, 0, 45, 520, 0, 0, 60],
  ['fleet', 156, 84, 1.8, 166, 99, 1.2, 55],
  ['hut', 455, 108, 2, 470, 129.5, 1.5, 55],
  ['stair', 100, 80, 6, 116, 96, 6, 55],
];
const SCENES = [
  { name: 'donut', run: 'donut', s: 236, t: -70, r: 40, view: [236, -28, 7, 236, -62, 0, 60] },
  { name: 'perf', run: 'perf' },
  { name: 'hit', run: 'hit', v: 7 },
  { name: 'hitslow', run: 'hit', v: 3, shot: false, secs: 4 },
  { name: 'hitfast', run: 'hit', v: 14, pick: 40 },
  { name: 'cone', run: 'hit', kind: 'cone', v: 8, pick: 30, shot: false },
];
fs.mkdirSync(OUT, { recursive: true });
const lock = '/tmp/dw_headless.lock';
const t0 = Date.now(); while (!process.env.PG2_NOLOCK) { try { fs.mkdirSync(lock); break; } catch (e) { if (Date.now() - t0 > 40 * 60e3) throw new Error('lock timeout'); await new Promise((r) => setTimeout(r, 400)); } }
console.log('lock after', ((Date.now() - t0) / 1000).toFixed(0), 's');
const release = () => { if (process.env.PG2_NOLOCK) return; try { fs.rmdirSync(lock); } catch (e) {} };
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(1); });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  for (const MAPP of MAPS) {   // a map id, or id@port (another server: a baseline build)
  const [MAP, PORT1] = MAPP.includes('@') ? MAPP.split('@') : [MAPP, PORT];
  const p = await b.newPage({ viewport: { width: W0, height: Math.round(W0 * 9 / 16) } }); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
  p.on('console', (msg) => { if (msg.type() === 'error') errs.push(msg.text().slice(0, 300)); });
  await p.goto(`http://127.0.0.1:${PORT1}/?dev&mute&map=${MAP}`, { waitUntil: 'load' });
  const only = ONLY ? ONLY.split(',') : null;
  const views = MAP === 'pg' ? VIEWS.filter((v) => !only || only.includes(v[0])) : [], scenes = SCENES.filter((v) => (!only || only.includes(v.name)) && (MAP === 'pg' || v.run !== 'donut'));
  const r = await p.evaluate(async ({ views, scenes, Q }) => {
    const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true;
    const R = g.renderer; R.applyQuality(Q); g.level.setupShadows && g.level.setupShadows(R.q); if (R.drs) R.drs.on = false; R.pipe && R.pipe.setScale && R.pipe.setScale(1); W.play();
    const road = g.level.road, tr = g.level.track, out = {}, info = {};
    const grab = () => { const src = R.gl.domElement, c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); return c.toDataURL('image/jpeg', 0.9); };
    const P = (s, t) => { const h = tr.heading(s); return { x: tr.x(s) - Math.cos(h) * t, z: tr.z(s) + Math.sin(h) * t, h }; };
    const look = (s, t, up, s2, t2, up2, fov) => { const A = P(s, t), B = P(s2, t2), y0 = tr.y(s); g.level.focusS = s; g.camera.position.set(A.x, y0 + up, A.z); g.camera.up.set(0, 1, 0); g.camera.lookAt(B.x, tr.y(s2) + up2, B.z); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true); for (let i = 0; i < 8; i++) { g.level.update(0.016, g.time, g.camera, g.camera.position.clone()); g.level.scatter && g.level.scatter.update(s, true); if (g.reflect && g.reflect.update) g.reflect.update(0.016, g.camera); R.render(0.016, g.time); } return grab(); };
    const place = (s, t, h, speed) => { const A = P(s, t); g.veh.reset(A.x, A.z, h, speed); g.veh.hintS = s; g.cam.init = false; };
    const freeze = () => { const st = g.state; return st; };
    for (const v of views) out[v[0]] = look(...v.slice(1));
    for (const sc of scenes) {
      if (sc.run === 'donut') {   // drive a circle round the pad, then a few donuts in its middle: marks must show on the sealed disc
        g.skids && g.skids.clear(); const A = P(sc.s, sc.t + sc.r - 3); place(sc.s, sc.t + sc.r * 0.5, tr.heading(sc.s), 0);
        W.drive(1.5, () => ({ throttle: 0.8 }));
        W.drive(4.5, (i, v) => ({ throttle: 1, steer: -1, handbrake: i < 20 ? 1 : 0 }));
        W.drive(3, (i, v) => ({ throttle: 1, steer: 1, handbrake: i < 15 ? 1 : 0 }));
        info.donutSegs = g.skids ? g.skids._used : -1;
        out[sc.name] = look(...sc.view);
      } else if (sc.run === 'perf') {   // dev/perf_bench.js at the laptop tiers, pixel ratio 1
        const PB = await import('/dev/perf_bench.js'), r = await PB.run({ tiers: ['medium', 'mhigh'], frames: 16, pr: 1, stages: false });
        info.perf = Object.fromEntries(Object.entries(r.tiers || r).map(([k, v]) => [k, v && typeof v === 'object' ? { gpu: v.gpu, calls: v.calls, tris: v.tris } : v]));
      } else if (sc.run === 'hit') {   // roll into a prop (a tire stack of the handling loop, or a cone) at sc.v m/s, straight on, then coast
        g.level.props && g.level.props.reset && g.level.props.reset();
        const W2 = g.level.props, list = W2 ? W2.bodies.filter((b) => b.kind === (sc.kind || 'stack')) : [];
        // try candidates until one is reached straight on (another prop or a wall may stand in the way of the first)
        let st = null; for (let c = 0; c < 8 && !st; c++) { const b = list[((sc.pick || 0) + c * 7) % Math.max(1, list.length)]; if (!b) break; W2.reset(); const pr0 = tr.project(b.x, b.z, -1, {}), C1 = P(pr0.s, 0), h0 = Math.atan2(b.x - C1.x, b.z - C1.z); g.veh.reset(b.x - Math.sin(h0) * 9, b.z - Math.cos(h0) * 9, h0, sc.v || 7); g.veh.hintS = pr0.s; W.drive(sc.secs || 1.6, () => ({ throttle: 0.12 })); if (Math.hypot(b.x - b.home.x, b.z - b.home.z) > 0.02) st = b; }
        W2.reset(); if (!st) { info[sc.name] = 'none reached'; continue; }
        const pr = tr.project(st.x, st.z, -1, {}), C0 = P(pr.s, 0), h = Math.atan2(st.x - C0.x, st.z - C0.z);   // from the pad centre line out toward it
        const back = 9, sx = st.x - Math.sin(h) * back, sz = st.z - Math.cos(h) * back; g.veh.reset(sx, sz, h, sc.v || 7); g.veh.hintS = pr.s; g.cam.init = false;
        const v0 = g.veh.speed, m0 = st.m, hist = []; let shk = 0, k0 = -1;
        const snd = [], ap = g.audio.play; g.audio.play = function (n, o) { if (n === 'tirewall' || n === 'cone') snd.push(n + ':' + (+(o && o.intensity || 0)).toFixed(2)); return ap.call(this, n, o); };
        W.drive(sc.secs || 1.6, (i, v) => { hist.push(v.speed); if (k0 < 0 && Math.hypot(st.x - st.home.x, st.z - st.home.z) > 0.02) k0 = i; if (g.shake > shk) shk = g.shake; return { throttle: 0.12 }; });
        const pre = k0 > 1 ? hist[k0 - 2] : v0, post = k0 >= 0 ? hist[Math.min(hist.length - 1, k0 + 3)] : v0;
        info[sc.name] = { kind: st.kind, m: m0, v0: +v0.toFixed(2), pre: +pre.toFixed(2), post: +post.toFixed(2), lossPct: +((1 - post / pre) * 100).toFixed(1), moved: +Math.hypot(st.x - st.home.x, st.z - st.home.z).toFixed(2), maxShake: +shk.toFixed(2), broke: (st.n || 1) !== (st.orig.n || 1), fly: st.fly, snd }; g.audio.play = ap;
        if (sc.shot !== false) { const A2 = P(pr.s, 0); g.camera.position.set(st.x - Math.sin(h) * 7 + Math.cos(h) * 4, st.cy + 2.2, st.z - Math.cos(h) * 7 - Math.sin(h) * 4); g.camera.lookAt(st.x, st.cy, st.z); g.camera.fov = 55; g.camera.updateProjectionMatrix(); for (let i = 0; i < 6; i++) R.render(0.016, g.time); out[sc.name] = grab(); }
      }
    }
    info.stats = g.level.pgStats; info.calls = R.gl.info.render.calls; info.tris = R.gl.info.render.triangles;
    return { out, info };
  }, { views, scenes, Q });
  for (const [k, v] of Object.entries(r.out)) fs.writeFileSync(`${OUT}/${MAP === 'pg' ? '' : MAP + '_'}${TAG}_${k}.jpg`, Buffer.from(v.replace(/^data:image\/\w+;base64,/, ''), 'base64'));
  console.log(MAPP, JSON.stringify(r.info)); console.log('errors', errs.length, errs.slice(0, 5).join('\n')); await p.close();
  }
} finally { await b.close(); release(); }

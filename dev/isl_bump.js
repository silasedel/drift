// [isl-tube] the deck curbs as bumps: Volcano Island's jetty (wheel guard) and the Needle (timber curb). Run with dev/run_page.mjs
// (muted, under the headless lock): node dev/bg_locked.mjs node dev/run_page.mjs island dev/isl_bump.js <port>
// Cars are aimed at both edges at three places along each deck, at several speeds and angles, throttle held for 2.5 s:
//   held  stayed on the deck (the curb stopped or deflected it)      over  went over the curb (into the sea: a fall)
//   stuck tipped (roll > 25 deg) or hung on the curb for 0.8 s without falling
// Expectation (the user: at speed a car goes over a bump like that; slowly it does not): crawling or grazing = held, hard and fast =
// over, never stuck.
// (self-contained: it also runs against an older build for a before / after)
for (let i = 0; i < 400 && (!window.__game || ['boot', 'loading', 'title', 'menu'].includes(window.__game.state)); i++) await new Promise((res) => setTimeout(res, 250));
await new Promise((res) => setTimeout(res, 800));
{ const G = window.__game; G.muted = true; G.applySettings && G.applySettings(); G.loop = () => {}; G.noAutoPause = true; for (let i = 0; i < 600 && G.state === 'countdown'; i++) G.step(1 / 60); }
const g = window.__game, L = g.level, r = L.road, tr = L.track, v = g.veh, S = {};
const runs = []; for (const tg of tr.tags) { if (tg.tag !== 'bridge' && tg.tag !== 'bridge2') continue; const last = runs[runs.length - 1]; if (last && last.tag === tg.tag && tg.s0 - last.s1 < 10) last.s1 = tg.s1; else runs.push({ tag: tg.tag, s0: tg.s0, s1: tg.s1 }); }
const place = (s, t, yaw, speed) => { const p = r.pose(s, t, {}); const R = g.run; if (R) { R.fall = null; R.sink = null; R.offT = 0; R.stuckT = 0; } v.reset(p.x, p.z, p.h + yaw, speed); v.hintS = s; v.t = t; v.y = r.surface(p.x, p.z, s, S).y; g._air = null; g._sw = null; g._hop = null; g.cam.init = false; g.fade = 0; };
const out = { cases: [], sum: {} };
const orig = g.input.update, rOrig = g.renderer.render; g.renderer.render = () => {};   // physics only: no frames drawn while it runs
let resp = 0; const oR = g.respawnToTrack.bind(g); g.respawnToTrack = (s) => { resp++; return oR(s); };
try {
  for (const R of runs) for (const f of [0.2, 0.5, 0.8]) for (const side of [-1, 1]) for (const yaw of [0.12, 0.45, 1.0]) for (const sp of [2.5, 9, 16, 26]) {
    const s = R.s0 + (R.s1 - R.s0) * f, i0 = Math.round(s / tr.ds), t0 = side * Math.max(0.3, r.rw[i0] - 1.8);
    place(s, t0, yaw, sp); const p1 = r.pose(s, t0, {});
    { const fx = Math.sin(v.h), fz = Math.cos(v.h); r.project(p1.x + fx * 2, p1.z + fz * 2, s, S); if (Math.sign(S.t - t0) !== side) place(s, t0, -yaw, sp); }
    const r0 = resp; let res = 'held', roll = 0, hang = 0, maxRoll = 0;
    g.input.update = function () { const st = this.state; st.steer = 0; st.throttle = sp > 3 ? 0.6 : 0.25; st.brake = 0; st.handbrake = 0; st.clutch = false; st.digital = false; st.pause = st.camera = st.reset = st.shiftUp = st.shiftDown = false; return st; };
    for (let k = 0; k < 150; k++) {
      g.step(1 / 60);
      const R2 = g.run; if ((R2 && (R2.fall || R2.sink != null)) || resp > r0) { res = 'over'; break; }
      roll = Math.abs(Math.atan(v.slopeR || 0)) * 57.3; maxRoll = Math.max(maxRoll, roll);
      if (roll > 25) hang += 1 / 60; else hang = Math.max(0, hang - 1 / 60);
      if (hang > 0.8) { res = 'stuck'; break; }
    }
    out.cases.push([R.tag, Math.round(s - r.sStart), side, yaw, sp, res, +maxRoll.toFixed(1)]);
    const k = R.tag + ' ' + sp + 'm/s ' + (yaw < 0.3 ? 'graze' : yaw < 0.7 ? 'angle' : 'steep'); out.sum[k] = out.sum[k] || { held: 0, over: 0, stuck: 0 }; out.sum[k][res]++;
  }
} finally { g.input.update = orig; g.renderer.render = rOrig; }
out.stuck = out.cases.filter((c) => c[5] === 'stuck');
return out;

// [isl-tube] Volcano Island test helpers: the boardwalk bump probe and the drive-through rig. In the page (?map=island&dev&mute):
//   const T = await import('/dev/isl_tube.js'); await T.ready();
//   T.steps()                       -> every step in the car's ground (road.surface) along the boardwalks and the tube, > 2 cm
//   T.through(s0, s1, t0, kmh)       -> drive from s0 to s1 (course metres from the start) holding lateral offset t0 at ~kmh;
//                                       reports the slowest point, hard decelerations, impacts and where the car ended up
// Nothing here plays audio.
export const g = () => window.__game;
export async function ready() {
  for (let i = 0; i < 400 && (!window.__game || ['boot', 'loading', 'title', 'menu'].includes(window.__game.state)); i++) await new Promise((r) => setTimeout(r, 250));
  await new Promise((r) => setTimeout(r, 800));
  const G = g(); G.muted = true; G.applySettings && G.applySettings(); G.loop = () => {}; G.noAutoPause = true;
  for (let i = 0; i < 600 && G.state === 'countdown'; i++) G.step(1 / 60);
  return G.state;
}
export function runs() {
  const tr = g().level.track, r = g().level.road, out = [];
  for (const tg of tr.tags) {
    const last = out[out.length - 1];
    if (last && last.tag === tg.tag && tg.s0 - last.s1 < 10) { last.s1 = tg.s1; continue; }
    out.push({ tag: tg.tag, s0: tg.s0, s1: tg.s1 });
  }
  return out.map((o) => ({ ...o, r0: Math.round(o.s0 - r.sStart), r1: Math.round(o.s1 - r.sStart) }));
}
// steps in the car's ground: longitudinal (same t, s -> s + 0.25) and lateral (same s, t -> t + 0.2), inside the paved width + 0.6
export function steps({ tags = ['bridge', 'bridge2', 'tube'], pad = 60, tol = 0.02 } = {}) {
  const G = g(), road = G.level.road, tr = G.level.track, S = {}, out = [];
  for (const R of runs().filter((o) => tags.includes(o.tag))) {
    const hits = [];
    for (let s = R.s0 - pad; s < R.s1 + pad; s += 0.25) {
      const i = Math.floor(s / tr.ds), rw = road.rw[i];
      for (let t = -rw - 0.6; t <= rw + 0.6; t += 0.2) {
        const p = road.pose(s, t, {}), q = road.pose(s + 0.25, t, {}), r2 = road.pose(s, t + 0.2, {});
        const a = road.surface(p.x, p.z, s, S).y, ka = S.kind, b = road.surface(q.x, q.z, s, S).y, kb = S.kind, c = road.surface(r2.x, r2.z, s, S).y, kc = S.kind;
        const slope = (tr.y(s + 0.25) - tr.y(s));
        if (Math.abs(b - a - slope) > tol) hits.push({ s: +(s - road.sStart).toFixed(2), t: +t.toFixed(1), dir: 'along', dy: +(b - a - slope).toFixed(3), k: ka + '>' + kb });
        if (Math.abs(c - a) > Math.max(tol * 2, Math.abs(0.2 * Math.tan(road.bank[i])) + tol)) hits.push({ s: +(s - road.sStart).toFixed(2), t: +t.toFixed(1), dir: 'across', dy: +(c - a).toFixed(3), k: ka + '>' + kc });
      }
    }
    out.push({ ...R, n: hits.length, hits: hits.slice(0, 40) });
  }
  return out;
}
// drive from s0 to s1 (course metres) holding t0 at about kmh (throttle governs to the target), the vehicle's own physics
export function through(s0, s1, t0 = 0, kmh = 100, o = {}) {
  const G = g(), v = G.veh, road = G.level.road, tr = G.level.track, A = road.sStart;
  const p = road.pose(A + s0, t0, {}); v.reset(p.x, p.z, p.h, kmh / 3.6); v.hintS = p.s; v.y = road.surface(p.x, p.z, p.s, {}).y; G.cam.init = false;
  if (G._air) G._air.live = false;
  const orig = G.input.update, rec = { s0, s1, t0, kmh, minKmh: 1e9, minAt: null, brakes: [], impacts: [], end: null, maxAir: 0, sign: o.sign || 1 };
  let prevSp = v.speed, k = 0, prevImp = 0;
  G.input.update = function () {
    const st = this.state, s = v.hintS, L = Math.max(7, v.speed * 0.45), tg = road.pose(s + L, t0, {});
    const want = Math.atan2(tg.x - v.x, tg.z - v.z); let e = want - v.h; e = Math.atan2(Math.sin(e), Math.cos(e));
    st.steer = Math.max(-1, Math.min(1, -e * 2.2 * rec.sign)); st.throttle = v.speed * 3.6 < kmh ? 1 : 0.15; st.brake = v.speed * 3.6 > kmh + 12 ? 0.4 : 0; st.handbrake = 0; st.clutch = false; st.digital = false;
    st.pause = st.camera = st.reset = st.shiftUp = st.shiftDown = false; return st;
  };
  try {
    for (k = 0; k < 60 * 40; k++) {
      G.step(1 / 60);
      const rs = v.hintS - A, sp = v.speed * 3.6;
      if (k > 30 && sp < rec.minKmh) { rec.minKmh = Math.round(sp); rec.minAt = +rs.toFixed(1); }
      const dsp = (prevSp - v.speed) * 60; if (k > 20 && dsp > 14) rec.brakes.push([+rs.toFixed(1), +(v.t || 0).toFixed(2), Math.round(sp), +dsp.toFixed(0)]); prevSp = v.speed;
      if ((v.lastImpact || 0) > 0.3 && v.lastImpact !== prevImp) rec.impacts.push([+rs.toFixed(1), +(v.t || 0).toFixed(2), +v.lastImpact.toFixed(2), G._hitX != null ? 'hit' : '']); prevImp = v.lastImpact;
      if (G._air && G._air.on) rec.maxAir = Math.max(rec.maxAir, +(G._air.y - v.groundY).toFixed(2));
      if (rs > s1 || G.fade > 0.5 || (G.run && (G.run.sink != null || G.run.fall))) break;
    }
  } finally { G.input.update = orig; }
  rec.end = { s: +(v.hintS - A).toFixed(1), t: +(v.t || 0).toFixed(2), kmh: Math.round(v.speed * 3.6), fade: +(G.fade || 0).toFixed(2), sink: G.run ? G.run.sink : null, secs: +(k / 60).toFixed(1) };
  rec.brakes = rec.brakes.slice(0, 12); rec.impacts = rec.impacts.slice(0, 12);
  return rec;
}

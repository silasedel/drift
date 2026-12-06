// [cam] page-side helpers for dev/cam_rig.mjs (camera / motion blur checks). Muted dev build only.
const g = () => window.__game;
export const K = {
  // the frame just rendered by g.step (captured before anything else runs, so the drawing buffer still holds it)
  snap(name, w = 1280) {
    const src = g().renderer.gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * src.height / src.width);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return fetch(location.origin + '/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) }).then((r) => (r.ok ? name : 'fail'));
  },
  async car(id) { const G = g(); if (G.save.car !== id || !G.model) { await G.selectCar(id); } for (let i = 0; i < 200 && (!G.model || G._carPend); i++) await new Promise((r) => setTimeout(r, 50)); return G.save.car; },
  // the course bot, holding about `kmh` where the road allows it
  drive(n, kmh = 120, steerK = 2.2) {
    const G = g(), v = G.veh, tr = G.level.track, orig = G.input.update;
    G.input.update = function () {
      const st = this.state, s = v.hintS, look = 10 + v.speed * 0.55, want = Math.atan2(tr.x(s + look) - v.x, tr.z(s + look) - v.z), e = Math.atan2(Math.sin(want - v.h), Math.cos(want - v.h));
      const curv = Math.abs(tr.curvature(s + look * 0.8)), vmax = Math.min(kmh / 3.6, Math.sqrt(9 / Math.max(curv, 0.002)));
      st.steer = Math.max(-1, Math.min(1, -e * steerK)); st.throttle = v.speed < vmax ? 1 : 0.1; st.brake = v.speed > vmax + 5 ? 0.6 : 0; st.handbrake = 0; st.clutch = false; st.digital = false;
      st.pause = st.camera = st.reset = st.shiftUp = st.shiftDown = false; return st;
    };
    for (let i = 0; i < n; i++) G.step(1 / 60);
    G.input.update = orig; return Math.round(v.speed * 3.6);
  },
  // start at s (m from the start) at kmh, settled for a second behind the bot
  launch(s, kmh) { const G = g(), r = G.level.road, p = r.pose(r.sStart + s, 0, {}); G.veh.reset(p.x, p.z, p.h, kmh / 3.6); G.veh.hintS = p.s; G.cam.init = false; return this.drive(60, kmh); },
  // camera height over the ground under it, and over the car's reference point
  camH() { const G = g(), c = G.camera.position, t = G.level.terrain, gy = t ? t.height(c.x, c.z) : 0; return { overGround: +(c.y - gy).toFixed(2), overCar: +(c.y - G.veh.y).toFixed(2), fov: +G.camera.fov.toFixed(1) }; },
  async gpu(n = 60, kmh = 140) {
    const P = g().renderer.pipe; if (!P.profile(true)) return null;
    this.drive(n, kmh); await new Promise((r) => setTimeout(r, 300));
    const r = await P.profile(false); return r;
  },
  // GPU ms of the motion blur passes (velocity, tile max x / y, neighbor max, gather) on the frame just rendered: the passes
  // re-run `n` times between two full syncs, minus as many runs of an empty pass (timer queries are unreliable here)
  blurMs(n = 40) {
    const P = g().renderer.pipe, T = P.targets, px = new Uint16Array(4); if (!T || !T.vel) return null;
    const sync = () => { P.gl.readRenderTargetPixels(T.lens, 0, 0, 1, 1, px); P.gl.readRenderTargetPixels(T.vel, 0, 0, 1, 1, px); };
    const run = (fn) => { sync(); const t0 = performance.now(); for (let i = 0; i < n; i++) fn(); sync(); return (performance.now() - t0) / n; };
    const passes = { vel: () => P.pass(P.mVel, T.vel), tileX: () => P.pass(P.mTileX, T.tileX), tileY: () => P.pass(P.mTileY, T.tile), neigh: () => P.pass(P.mNeigh, T.neigh), rec: () => P.pass(P.mRec, T.lens) };
    const mt = P._mtNull || (P._mtNull = new (P.mRec.constructor)({ vertexShader: P.mRec.vertexShader, fragmentShader: 'void main(){ gl_FragColor = vec4(0.0); }', depthTest: false, depthWrite: false }));
    const nul = () => P.pass(mt, T.lens), med = (a) => a.sort((x, y) => x - y)[a.length >> 1], out = { w: P.w, h: P.h };
    // the pass's own uniforms as the frame left them (the tile passes share theirs: set per pass like render() does)
    const TU = P.tileU, K = T.mbK;
    const pre = { tileX: () => { TU.uTile.value.set(K, P.w, 0); TU.tSrc.value = T.vel.texture; }, tileY: () => { TU.uTile.value.set(K, P.h, 0); TU.tSrc.value = T.tileX.texture; } };
    for (const k in passes) { if (pre[k]) pre[k](); const r = []; for (let j = 0; j < 5; j++) { const e = run(nul); r.push(run(passes[k]) - e); } out[k] = +Math.max(0, med(r)).toFixed(3); }
    out.all = +(out.vel + out.tileX + out.tileY + out.neigh + out.rec).toFixed(3);
    return out;
  },
  // velocity buffer (half exposure motion px, depth m, class) and neighbor max at uv points of the frame just rendered
  velAt(pts) {
    const P = g().renderer.pipe, T = P.targets, b = new Uint16Array(4);
    const h2f = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023; return e === 0 ? s * 6.1035e-5 * (f / 1024) : e === 31 ? (f ? NaN : s * Infinity) : s * Math.pow(2, e - 15) * (1 + f / 1024); };
    const rd = (rt, u, v) => { P.gl.readRenderTargetPixels(rt, Math.min(rt.width - 1, Math.floor(u * rt.width)), Math.min(rt.height - 1, Math.floor(v * rt.height)), 1, 1, b); return Array.from(b, (x) => +h2f(x).toFixed(2)); };
    return pts.map(([u, v]) => ({ uv: [u, v], vel: rd(T.vel, u, v), neigh: rd(T.neigh, u, v) }));
  },
  // how much of the frame the old gather diluted: pixels moving > 1 px whose tile neighborhood failed its 'uniform motion'
  // test (min < 0.85 max) were gathered over the neighborhood's longest motion and kept only about lc / ln of their blur
  mbStats() {
    const P = g().renderer.pipe, T = P.targets, w = T.vel.width, h = T.vel.height, tw = T.neigh.width, th = T.neigh.height;
    const h2f = (x) => { const e = (x >> 10) & 31, f = x & 1023, s = x & 0x8000 ? -1 : 1; return e === 0 ? s * 6.1035e-5 * (f / 1024) : e === 31 ? 0 : s * Math.pow(2, e - 15) * (1 + f / 1024); };
    const V = new Uint16Array(w * h * 4), N = new Uint16Array(tw * th * 4); P.gl.readRenderTargetPixels(T.vel, 0, 0, w, h, V); P.gl.readRenderTargetPixels(T.neigh, 0, 0, tw, th, N);
    let moving = 0, slow = 0, keep = 0, lost = 0; const K = T.mbK;
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
      const i = (y * w + x) * 4, lc = Math.hypot(h2f(V[i]), h2f(V[i + 1])); if (lc < 1 || h2f(V[i + 3]) > 0.5) continue;
      const j = ((Math.min(th - 1, (y / K) | 0)) * tw + Math.min(tw - 1, (x / K) | 0)) * 4, ln = Math.hypot(h2f(N[j]), h2f(N[j + 1])), mn = h2f(N[j + 2]);
      moving++; const k = mn > 0.85 * ln ? 1 : Math.min(1, lc / Math.max(ln, 1e-3)); if (mn <= 0.85 * ln) slow++; keep += k; if (k < 0.5) lost++;
    }
    return { moving, slowShare: +(slow / Math.max(1, moving)).toFixed(3), blurKept: +(keep / Math.max(1, moving)).toFixed(3), halfLost: +(lost / Math.max(1, moving)).toFixed(3) };
  },
  // dev: the velocity buffer's class (world gray, car red, wheels green) and the car mask's spin (g) / still (b) channels
  async classImage(name) {
    const P = g().renderer.pipe, T = P.targets, w = T.vel.width, h = T.vel.height, V = new Uint16Array(w * h * 4), Mk = new Uint8Array(w * h * 4);
    P.gl.readRenderTargetPixels(T.vel, 0, 0, w, h, V); P.gl.readRenderTargetPixels(T.mask, 0, 0, w, h, Mk);
    const h2f = (x) => { const e = (x >> 10) & 31, f = x & 1023; return e === 0 ? 0 : Math.pow(2, e - 15) * (1 + f / 1024); };
    const c = document.createElement('canvas'); c.width = w * 2; c.height = h; const cx = c.getContext('2d'), im = cx.createImageData(w * 2, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = ((h - 1 - y) * w + x) * 4, cls = h2f(V[i + 3]), o = (y * w * 2 + x) * 4, o2 = (y * w * 2 + x + w) * 4;
      const col = cls > 5.5 ? [60, 90, 230] : cls > 1.5 ? [40, 220, 60] : cls > 0.5 ? [220, 40, 40] : [60, 60, 60]; im.data.set([...col, 255], o);
      im.data.set([Mk[i], Mk[i + 1], Mk[i + 2], 255], o2);
    }
    cx.putImageData(im, 0, 0);
    return fetch(location.origin + '/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.92) }).then((r) => (r.ok ? name : 'fail'));
  },
  log(...x) { console.log('[cam]', ...x.map((v) => (typeof v === 'string' ? v : JSON.stringify(v)))); },
};

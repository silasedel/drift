// [kveg] Karst Peaks vegetation audit and stills (page module; dev/karst_veg_run.mjs drives it).
//   audit(): every vegetation set (level.kvegDbg, and the generic scatter's grass / bushes / ferns / banyans) against the
//     drawn ground (karst_veg.js vegGround: the heightfield and the rock meshes) and the edge barriers: how many float
//     (> 0.3 m, > 1 m over the ground), sink (> 1.5 m under it), stand past the baked ground, or in a barrier's band.
//   shots(list): stills. Items: { name, s, t, up, yaw, pitch, fov } (free camera from the road, yaw off its heading),
//     { name, chase: s, t }, { name, from: [x, y, z], to: [x, y, z], fov }, or { auto: 'groves' | 'over' | 'walls' | 'side',
//     prefix, n, at?: [s...] } (computed spots: a bamboo grove beside the road, an overhang, a barrier's foot, side views).
//   hit({ s, t, speed, secs, name, frames }): drive at a bamboo grove: frames every few steps and the speed it cost.
import * as THREE from 'three';
import { vegGround, edgeWalls } from '/src/drift/karst_veg.js';
import { shot } from '/dev/cine_shots.js';

const G = () => window.__game;
export async function audit() {
  const g = G(), L = g.level, Gd = vegGround(L), W = edgeWalls(L), res = {};
  const one = (name, P, stride, ox, kind) => {
    const r = { n: 0, float03: 0, float1: 0, sunk: 0, offBake: 0, air: 0, wall: 0, ex: [] };
    for (let i = 0; i + 2 < P.length; i += stride) {
      const x = P[i + ox], y = P[i + ox + 1], z = P[i + ox + 2]; r.n++;
      if (!Gd.inBake(x, z)) r.offBake++;
      const gr = Gd.drop(x, z, y + 4, y - 60); if (!gr) { r.air++; continue; }
      const d = y - gr.y; if (d > 0.3) r.float03++; if (d > 1) { r.float1++; if (r.ex.length < 4) { const q = L.track.project(x, z, -1, {}); r.ex.push([Math.round(q.s - L.road.sStart), +q.t.toFixed(1), +d.toFixed(1)]); } }
      if (d < -1.5) r.sunk++;
      if (kind !== 'tree' && kind !== 'card') { const e = W.at(x, z), at = Math.abs(e.t); if (e.wall && at > e.rw - 0.3 && at < e.wall[1] + 0.3) r.wall++; }
    }
    res[name] = r;
  };
  for (const d of L.kvegDbg || []) if (!/^(cling|pines|lip)$/.test(d.name)) one(d.name, d.P, 3, 0, d.kind);   // (the cling plants and cliff pines hang on faces: not ground-planted)
  if (!(L.kvegDbg || []).some((d) => d.name.startsWith('scatter:'))) for (const k of L.scatter.keys.values()) {   // (before [kveg]: read the scatter itself)
    if (!/^(grass:|prop:(bush|bush_dry|fern|fern_b|banyan):|imp:banyan$)/.test(k.id)) continue;
    const parts = []; for (const ch of k.chunks) if (ch.data && ch.n) parts.push(ch.data.subarray(0, ch.n * 19));
    const all = new Float32Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
    one('scatter:' + k.id, all, 19, 12, k.id.startsWith('grass') ? 'grass' : /banyan/.test(k.id) ? 'tree' : 'plant');
  }
  const sum = { n: 0, float03: 0, float1: 0, sunk: 0, offBake: 0, air: 0, wall: 0 }; for (const r of Object.values(res)) for (const k in sum) sum[k] += r[k];
  return { sum, sets: res, info: L.karst && { kveg: L.karst.kveg, bamboo: L.karst.bamboo, trees3d: L.karst.trees3d, atlas: L.karst.atlasForest }, solids: Gd.solids };
}

const _v = new THREE.Vector3();
async function look(name, from, to, fov = 55, settle = 6) {
  const g = G(), L = g.level, r = L.road, q = L.track.project(from[0], from[2], -1, {});
  L.focusS = q.s; g.camera.position.set(from[0], from[1], from[2]); g.camera.up.set(0, 1, 0); g.camera.lookAt(to[0], to[1], to[2]);
  g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  for (let i = 0; i < settle; i++) { L.update(0.016, g.time, g.camera, g.camera.position.clone()); L.scatter && L.scatter.update(q.s, true); g.reflect && g.reflect.update && g.reflect.update(0.016, g.camera); g.renderer.render(0.016, g.time); }
  void r; return shot(name);
}
const roadPt = (s, t, up) => { const L = G().level, r = L.road, p = r.pose(r.sStart + s, t, {}); return [p.x, L.track.y(r.sStart + s) + up, p.z]; };
export async function shots(list) {
  const g = G(), L = g.level, r = L.road, tr = L.track, out = [];
  for (const q of list) {
    if (q.auto) { out.push(...(await auto(q))); continue; }
    if (q.chase != null) { const W = (await import('/dev/wave.js')).W; W.at(q.chase, q.t || 0); W.step(40); out.push(await shot(q.name)); continue; }
    if (q.from) { out.push(await look(q.name, q.from, q.to, q.fov)); continue; }
    const p = r.pose(r.sStart + q.s, q.t || 0, {}), y = tr.y(r.sStart + q.s) + (q.up ?? 1.6), a = p.h + (q.yaw || 0) * Math.PI / 180, el = (q.pitch || 0) * Math.PI / 180;
    out.push(await look(q.name, [p.x, y, p.z], [p.x + Math.sin(a) * Math.cos(el) * 100, y + Math.sin(el) * 100, p.z + Math.cos(a) * Math.cos(el) * 100], q.fov || 60));
  }
  return out;
}
async function auto(q) {
  const g = G(), L = g.level, r = L.road, tr = L.track, out = [], n = q.n || 6, pre = q.prefix || 'kv';
  if (q.auto === 'groves') {   // the breakable groves beside the road, seen from the road
    const B = L.kvegBamboo; if (!B) return out; const seen = [];
    for (const c of B.list) { if (seen.some((p) => Math.hypot(p[0] - c.x, p[1] - c.z) < 60)) continue; seen.push([c.x, c.z]); }
    const pick = seen.filter((_, i) => i % Math.max(1, Math.floor(seen.length / n)) === 0).slice(0, n);
    for (const [i, [x, z]] of pick.entries()) {
      const pr = tr.project(x, z, -1, {}), s = pr.s - r.sStart, side = pr.t > 0 ? 1 : -1, y = tr.y(pr.s);
      out.push(await look(`${pre}_grove${i}`, roadPt(s - 14, -side * 1.2, 1.5), [x, y + 2.5, z], 62));
      out.push(await look(`${pre}_grove${i}c`, roadPt(s - 3, side * (tr.val('rw', pr.s) - 0.4), 1.2), [x, y + 5, z], 70));
    }
  } else if (q.auto === 'over') {   // the overhangs and the gallery, from the road
    const Z = (L.terrain.kVerge ? L.terrain.kVerge.zones : []).filter((z) => z.kind === 'over' || z.kind === 'gallery');
    for (const [i, z] of Z.slice(0, n).entries()) { const s = (z.s0 + z.s1) / 2 - r.sStart; out.push(await look(`${pre}_over${i}`, roadPt(s - 16, -z.side * 2, 1.4), roadPt(s, z.side * (tr.val('rw', r.sStart + s) + 3), 3), 62)); out.push(await look(`${pre}_over${i}b`, roadPt(s + 6, -z.side * 1, 1.3), roadPt(s + 2, z.side * (tr.val('rw', r.sStart + s) + 2), 2.5), 70)); }
  } else if (q.auto === 'walls') {   // the barriers' foot, looking along them
    const W = edgeWalls(L), at = q.at || [];
    for (const [i, s] of at.entries()) for (const sd of [-1, 1]) {
      const P = r.pose(r.sStart + s, sd * 3, {}), e = W.at(P.x, P.z); if (!e.wall) continue;
      out.push(await look(`${pre}_wall${i}${sd > 0 ? 'R' : 'L'}`, roadPt(s, sd * (tr.val('rw', r.sStart + s) - 1.2), 1.1), roadPt(s + 14, sd * (tr.val('rw', r.sStart + s + 14) + 0.6), 0.5), 58));
    }
  } else if (q.auto === 'side') {   // side views off the road (near trees), both sides
    for (const [i, s] of (q.at || []).entries()) for (const sd of [-1, 1]) out.push(await look(`${pre}_side${i}${sd > 0 ? 'R' : 'L'}`, roadPt(s, -sd * 1.5, 1.5), roadPt(s + 30, sd * 40, 4), 64));
  }
  return out;
}

// drive into the bamboo at s (t across, at speed m/s) for secs: frames every `every` steps (a fixed camera beside the line)
export async function hit({ s, t = 0, speed = 18, secs = 2.4, name = 'kv_hit', every = 12, steer = 0, cam = null, auto = false, pick = 0 }) {
  const g = G(), L = g.level, r = L.road, Wv = (await import('/dev/wave.js')).W; Wv.play();
  let target = null, aim = null;
  if (auto) {   // a breakable culm on an open verge (no barrier between it and the road), 1.5-4 m off the edge: drive along the verge into it
    const W = edgeWalls(L), cand = [];
    for (const c of L.kvegBamboo.list) { const e = W.at(c.x, c.z), at = Math.abs(e.t); if (e.wall || at < e.rw + 1.2 || at > e.rw + 4) continue; if (e.s - r.sStart < 300 || c.r < 0.03) continue; cand.push([c, e]); }
    if (!cand.length) return { none: true };
    const [c, e] = cand[Math.min(cand.length - 1, pick)]; target = c;
    // start 20 m back along the road's heading, on the culm's line, heading straight at it
    const h = L.track.heading(e.s), dx = Math.sin(h), dz = Math.cos(h);
    aim = { x: c.x - dx * 20, z: c.z - dz * 20, h };
    if (cam === 'side') { const sd = e.t > 0 ? 1 : -1, P = r.pose(e.s - 2, e.t - sd * 10, {}); cam = [P.x, L.track.y(e.s) + 1.9, P.z]; }   // across the road, square to the car's line
  }
  const p = aim ? { x: aim.x, z: aim.z, h: aim.h, s: L.track.project(aim.x, aim.z, -1, {}).s } : r.pose(r.sStart + s, t, {}); g.veh.reset(p.x, p.z, p.h + (q0(steer)), speed); g.veh.hintS = p.s; g.cam.init = false;
  const broke0 = L.kvegBamboo ? L.kvegBamboo.broke() : 0, v0 = speed, frames = [], speeds = [], hits = [];
  const orig = g.input.update; let i = 0;
  g.input.update = function () { const st = this.state; st.steer = 0; st.throttle = 0.35; st.brake = 0; st.handbrake = 0; st.clutch = false; st.digital = false; st.pause = st.camera = st.reset = st.shiftUp = st.shiftDown = false; return st; };
  try {
    for (i = 0; i < secs * 60; i++) {
      const vb = Math.hypot(g.veh.vx, g.veh.vz), nb = L.kvegBamboo ? L.kvegBamboo.broke() : 0;
      g.step(1 / 60); const va = Math.hypot(g.veh.vx, g.veh.vz); speeds.push(+va.toFixed(2));
      const na = L.kvegBamboo ? L.kvegBamboo.broke() : 0; if (na > nb) hits.push({ n: na - nb, v: +vb.toFixed(2), dvPct: +((vb - va) / vb * 100).toFixed(2) });
      if (i % every === 0) {
        if (cam) { const c = cam; g.camera.position.set(c[0], c[1], c[2]); if (target) g.camera.lookAt(target.x, target.y + 2.5, target.z); else g.camera.lookAt(g.veh.x, (g.veh.y || 0) + 1.5, g.veh.z); g.camera.fov = 70; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true); }
        frames.push(await shot(`${name}_${String(frames.length).padStart(2, '0')}`));
      }
    }
  } finally { g.input.update = orig; }
  return { target: target && { s: Math.round(L.track.project(target.x, target.z, -1, {}).s - r.sStart), r: +target.r.toFixed(3), h: +target.h.toFixed(1) }, s, t: +t.toFixed(2), broke: (L.kvegBamboo ? L.kvegBamboo.broke() : 0) - broke0, hits, v0, v1: speeds[speeds.length - 1], speeds: speeds.filter((_, k) => k % 6 === 0), frames: frames.length };
}
const q0 = (a) => a || 0;

// GPU A/B in one page: each config hides meshes by name prefix (or turns their shadows off), measured back to back and
// interleaved over `rounds` (the GPU is shared): configs [{ name, hide: [prefix], noShadow: [prefix] }] ('scatter': the
// generic roadside planting). Per config: the median and mean GPU ms over the points and rounds, and the triangles (M).
export async function ab(configs, points = [0.1, 0.3, 0.5, 0.75, 0.95], rounds = 2) {
  const S = await import('/dev/sakura_polish.js'), L = G().level, res = {};
  const match = (o, list) => list.some((p) => (p === 'scatter' ? L.scatter && o === L.scatter.group : p === 'terrain' ? L.terrain && o === L.terrain.mesh : (o.name || '').startsWith(p)));
  for (let r = 0; r < rounds; r++) for (const c of configs) {
    const hid = [], sh = [];
    L.root.traverse((o) => { if (c.hide && match(o, c.hide) && o.visible) { o.visible = false; hid.push(o); } if (c.noShadow && o.isMesh && match(o, c.noShadow) && o.castShadow) { o.castShadow = false; sh.push(o); } });
    const out = await S.perf(points, 16);
    for (const o of hid) o.visible = true; for (const o of sh) o.castShadow = true;
    const q = res[c.name] || (res[c.name] = { ms: [], tris: [] }); for (const p of out) { if (p.gpuMs != null) q.ms.push(p.gpuMs); q.tris.push(p.tris); }
  }
  const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? +b[b.length >> 1].toFixed(2) : null; };
  const avg = (a) => +(a.reduce((s, x) => s + x, 0) / Math.max(1, a.length)).toFixed(2);
  const lo = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? +b[Math.floor(b.length / 4)].toFixed(2) : null; };   // the lower quartile: the least disturbed by the shared GPU
  return Object.fromEntries(Object.entries(res).map(([k, v]) => [k, { p25: lo(v.ms), med: med(v.ms), mean: avg(v.ms), tris: avg(v.tris) }]));
}

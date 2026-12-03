// Road-sign pass helper [sign]: driver's-eye stills on the approach to the sharpest bends, sign stats, console errors.
//   const S = await import('/dev/signs_shots.js'); await S.ready();
//   S.stats()                       -> level.signStats (style, counts per sign face, draws, trees cleared)
//   await S.bends('a', 4)           -> dev/shots/signs_<map>_a<i>.jpg: eye height in our lane, 70 m before the 4 sharpest bends
//   await S.at('x', s, t, up, yawDeg, pitchDeg, fov)   -> dev/shots/signs_<map>_x.jpg (s from the start line, t right of centre)
import { ready as cineReady } from '/dev/cine_shots.js';
import { cam } from '/dev/sakura_polish.js';
export async function ready(tier = 'high') {
  const W = await cineReady(), g = window.__game, R = g.renderer;
  if (R.qualityName !== tier) { R.applyQuality(tier); g.level.setupShadows(R.q); }
  R.drs.on = false; R.pipe.setScale(1); W.play(); return g.level.signStats || null;
}
export const stats = () => window.__game.level.signStats || null;
export function corners() { const g = window.__game, r = g.level.road; return (r.corners || []).map((c) => ({ dir: c.dir, deg: Math.round(c.angle * 57.3), R: Math.round(c.radius), sA: Math.round(c.i0 * g.level.track.ds - r.sStart), apex: Math.round(c.sApex - r.sStart) })); }
export async function at(tag, s, t = 1.8, up = 1.25, yaw = 0, pitch = -1, fov = 55) { const g = window.__game; return cam(`signs_${g.mapId}_${tag}`, s, t, up, yaw, pitch, fov); }
export async function bends(tag = 'a', n = 4, back = 70) {
  const g = window.__game, r = g.level.road, list = corners().filter((c) => c.sA > back + 5).sort((a, b) => b.deg / b.R - a.deg / a.R).slice(0, n).sort((a, b) => a.sA - b.sA), out = [];
  for (let i = 0; i < list.length; i++) out.push(await at(tag + i, list[i].sA - back, 1.8, 1.25, 0, -1, 55));
  return { list, out, len: Math.round(r.sFinish - r.sStart) };
}
// close look at the k-th sign whose faces match `re` (from `back` m down the road, eye height, aimed at the face)
export async function close(tag, re, k = 0, back = 18, fov = 30) {
  const g = window.__game, L = g.level, r = L.road, tr = L.track, list = (L.signList || []).filter((o) => o.names.some((n) => new RegExp(re).test(n)));
  const o = list[Math.min(k, list.length - 1)]; if (!o) return 'none';
  const pr = tr.project(o.x, o.z, -1, {}), s = pr.s - back, p = r.pose(s, 1.8, {}), W = (await import('/dev/wave.js')).W;
  W.at(Math.max(0, s - r.sStart - 40)); L.focusS = s; g.camera.position.set(p.x, tr.y(s) + 1.3, p.z); g.camera.up.set(0, 1, 0); g.camera.lookAt(o.x, o.y - 0.5, o.z); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  for (let i = 0; i < 6; i++) { L.update(0.016, g.time, g.camera, g.camera.position.clone()); L.scatter && L.scatter.update(s, true); g.reflect && g.reflect.update && g.reflect.update(0.016, g.camera); g.renderer.render(0.016, g.time); }
  const { shot } = await import('/dev/cine_shots.js'); return shot(`signs_${g.mapId}_${tag}`);
}

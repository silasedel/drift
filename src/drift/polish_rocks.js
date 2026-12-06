// [polishN] Rock relief on the steep faces of the older nature maps: the scanned 20 m cliff stack (pn_outcrop: koora_outcrop, Poly Haven
// namaqualand_cliff_02) laid along the contour and sunk into the slope, so a wall reads as jointed rock standing out of it
// instead of one smooth textured sheet, with a fan of fallen blocks on the gentler ground below each one (talus).
// Everything stands well outside the road corridor and its run-off (opts.clear metres beyond the edge of EVERY leg, more
// than the 14 m within which the hitbox pass gives scatter pieces colliders), so it changes nothing a car can reach.
import * as THREE from 'three';

const _n = new THREE.Vector3();
/**
 * put: dress.js put(name, s, x, z, yaw, scale, opts). clearance(x, z, maxR): metres beyond the road edge (dress.js).
 * o: { name, rgb, tint: [lo, span], sc: [lo, span], sy: [lo, span], sink (x scale), max, step (m along the road), reach: [t0, t1]
 *      (m beyond the rail), ny: [lo, hi] (the face's normal.y over 6 m), clear, gap (m between stacks), dist (draw range),
 *      fan: { names, per, rgb, sc: [lo, span], reach (m downhill) } }
 */
export async function cliffOutcrops(level, A, put, clearance, rng, o) {
  const tr = level.track, T = level.terrain, road = level.road; if (!tr || !T || !road) return null;
  const railOff = level.def.road.railOffset ?? 1.2, clear = o.clear ?? railOff + 16;
  const s0 = road.sStart - 60, s1 = road.sFinish + 60, spots = [], out = { stacks: 0, blocks: 0 };
  for (let s = s0; s < s1 && out.stacks < (o.max ?? 80); s += o.step ?? 16) for (const side of [-1, 1]) {
    if (rng.next() > (o.rate ?? 0.6)) continue;
    const ss = s + (rng.next() - 0.5) * (o.step ?? 16), h = tr.heading(ss), rT = tr.val('rw', ss) + railOff;
    let x, z;
    if (o.foot) {
      // the foot of a sheer wall (o.foot): walk out from the road until level ground turns into a face; the stack stands there
      // against the wall like a fallen flake or buttress (a near-vertical face cannot carry one sunk into it)
      let px = null, pz = null, flat = false;
      for (let t = rT + o.reach[0]; t < rT + o.reach[1]; t += 2.5) {
        const xx = tr.x(ss) - Math.cos(h) * t * side, zz = tr.z(ss) + Math.sin(h) * t * side; T.normal(xx, zz, _n, 3);
        if (_n.y > 0.8) { flat = true; px = xx; pz = zz; continue; }
        if (flat && _n.y < 0.5) { x = px; z = pz; break; }
      }
      if (x === undefined) continue;
      T.normal(x, z, _n, 8);   // the wall's direction over a wider span, for the yaw
      if (_n.y > 0.97) continue;
    } else {
      const t = side * (rT + o.reach[0] + rng.next() * (o.reach[1] - o.reach[0])); x = tr.x(ss) - Math.cos(h) * t; z = tr.z(ss) + Math.sin(h) * t;
      T.normal(x, z, _n, 6); if (_n.y > o.ny[1] || _n.y < o.ny[0]) continue;
    }
    if (clearance(x, z, clear + 40) < clear) continue;
    if (o.avoid && o.avoid(level, x, z)) continue;
    const sc = o.sc[0] + rng.next() * o.sc[1];
    if (spots.some((p) => Math.hypot(p.x - x, p.z - z) < (o.gap ?? 24) * Math.max(sc, p.sc))) continue;
    const yaw = Math.atan2(_n.x, _n.z) + Math.PI / 2 + (rng.next() - 0.5) * 0.4, y = T.height(x, z);   // long axis along the contour
    const gx = _n.x, gz = _n.z, gl = Math.hypot(gx, gz) || 1;
    { // no overhang: under the stack's footprint (20 x 6.6 m at scale 1, model x along rotation.y = yaw) the ground may not fall
      // away more than ~2 m (x scale) below the slope's own plane (at the foot of a wall: below the level ground), or the stack
      // hangs over a terrace lip in the air (it did, seen from the plain below); an even slope keeps its stacks
      const base = (o.sink ?? 1.6) * sc + 0.6 + 2 * sc, c = Math.cos(yaw), si = Math.sin(yaw), ny = Math.max(0.2, _n.y); let hang = false;
      for (const [u, v] of [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1], [-1, 0], [1, 0]]) {
        const dx = c * u * 10 * sc + si * v * 3.3 * sc, dz = -si * u * 10 * sc + c * v * 3.3 * sc;
        const plane = o.foot ? y : y - (_n.x * dx + _n.z * dz) / ny;
        if (T.height(x + dx, z + dz) < plane - base) { hang = true; break; }
      }
      if (hang) continue;
    }
    if (await put(o.name, ss, x, z, yaw, sc, { y, sink: (o.sink ?? 1.6) * sc + 0.6, rgb: o.rgb, tint: o.tint[0] + rng.next() * o.tint[1], sy: o.sy[0] + rng.next() * o.sy[1],
      range: 1e7, back: 1e7, dist: [0, o.dist ?? 1600], cast: o.cast ?? false, clear })) { spots.push({ x, z, sc, s: ss, dx: gx / gl, dz: gz / gl }); out.stacks++; }
  }
  const F = o.fan; if (F) for (const p of spots) for (let j = 0; j < (F.per ?? 5); j++) {   // fallen blocks: downhill of each stack, spreading as they go
    const d = 6 + rng.next() * (F.reach ?? 24), a = (rng.next() - 0.5) * 1.3, ca = Math.cos(a), sa = Math.sin(a);
    const x = p.x + (p.dx * ca - p.dz * sa) * d, z = p.z + (p.dx * sa + p.dz * ca) * d; T.normal(x, z, _n, 3); if (_n.y < 0.55) continue;
    const sc = F.sc[0] + rng.next() * F.sc[1];
    if (await put(F.names[Math.floor(rng.next() * F.names.length)], p.s, x, z, rng.next() * 6.283, sc, { sink: 0.3 * sc, rgb: F.rgb, tint: 0.78 + rng.next() * 0.3, range: 700, dist: [0, 420], cast: sc > 1.1, clear: o.fanClear ?? railOff + 14.5 })) out.blocks++;
  }
  const SH = o.shrubs; if (SH) { out.shrubs = 0; for (const p of spots) for (let j = 0; j < SH.per; j++) {   // o.shrubs: a few small dark shrubs rooted in the cracks round each stack
    const a = rng.next() * 6.283, d = 5 + rng.next() * 14, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; T.normal(x, z, _n, 2); if (_n.y < 0.4 || _n.y > 0.85) continue;
    const sc = SH.sc[0] + rng.next() * SH.sc[1], rgb = SH.tints[Math.floor(rng.next() * SH.tints.length)];
    if (await put(SH.name, p.s, x, z, rng.next() * 6.283, sc, { sink: 0.15 * sc, rgb, tint: 0.8 + rng.next() * 0.3, sy: 0.7 + rng.next() * 0.4, range: 700, dist: [0, 380], cast: false, clear: railOff + 14.5,
      fx: { trample: true, wind: [0.05, 1.0, 0.012], transl: 0.5, fade: [-2, -1, 300, 380], shrink: true } })) out.shrubs++;
  } }
  (level.polishRocks || (level.polishRocks = [])).push(out);
  return out;
}

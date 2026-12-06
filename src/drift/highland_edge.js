// [hlpolish] Highland Pass road-edge posts, placed by rule (they were a row of identical snow poles every 14 m down both
// sides of the Ladder, in front of the guardrail):
//   - only where the edge is open: no post in front of a guardrail, a dyke, the loch wall or a bridge parapet (those carry
//     their own reflectors or need none)
//   - UK marker posts (white, a reflector on top: reflector_post) about every 45 m on the straights, closer on the bends
//     (~20-28 m) and on the OUTSIDE of a tight bend only, staggered between the two sides
//   - snow poles (red / white, 2.8 m) on the high moor round the bealach, one side, every ~40 m, the way the real pass has them
//   - whitewashed stone markers on the old moor section between the summit and the Brink
//   - the odd one missing, some leaning (frost heave, a nudge from a plough); flexible posts (world.js softPosts: they fold
//     under a car and spring back), the stones solid
import * as THREE from 'three';
import { hash } from './dress_kit.js';

export function edgePosts(level) {
  const tr = level.track, road = level.road, T = level.terrain, ds = tr.ds, tags = tr.tags || [], posts = level.softPosts || (level.softPosts = []);
  const open = road.railOpen; if (!open) return null;
  const summit = tags.find((g) => g.tag === 'summit'), brink = tags.find((g) => g.tag === 'crest' && /BRINK/.test(g.seg.name || ''));
  const sHigh = summit ? summit.s0 - 60 : -1e9, sHigh1 = summit ? summit.s1 + 520 : -1e9;   // the high moor round the bealach
  const sOld0 = summit ? summit.s1 + 520 : -1e9, sOld1 = brink ? brink.s0 - 20 : -1e9;      // the old moor road down to the Brink
  const corners = road.corners || [];
  const bend = (s) => corners.find((c) => s > c.i0 * ds - 15 && s < c.i1 * ds + 15);
  const isOpen = (sd, s) => { const i = Math.round(s / ds); for (let k = i - 3; k <= i + 3; k++) if (!open[sd][Math.max(0, Math.min(open[sd].length - 1, k))]) return false; return true; };
  const stones = [], stats = { posts: 0, snow: 0, stones: 0, missing: 0, leaning: 0 };
  for (const sd of [0, 1]) {
    const side = sd ? 1 : -1;
    let s = road.sStart + 8 + sd * 19 + hash(sd * 7.7) * 10;   // staggered: the two sides never pair up
    while (s < road.sFinish - 6) {
      const c = bend(s), R = c ? Math.max(15, c.radius) : 1e9, outside = c ? (c.dir === 'L' ? 1 : -1) === side : true;
      const high = s > sHigh && s < sHigh1, old = s > sOld0 && s < sOld1;
      const gap = high ? 38 + hash(s) * 8 : c ? Math.min(28, 14 + R * 0.08) : 40 + hash(s * 1.3) * 12;
      const h = hash(s * 0.137 + sd * 3.1);
      if (high && side > 0) { s += gap; continue; }                  // snow poles on one side only (the downhill edge)
      if (c && !outside && R < 90) { s += gap; continue; }           // not on the inside of a tight bend
      if (!isOpen(sd, s)) { s += 9; continue; }                       // a barrier / wall / parapet here: none
      if (h < 0.07) { stats.missing++; s += gap; continue; }          // one missing
      const t = side * (tr.val('rw', s) + (old ? 1.0 : 0.65)), p = road.pose(s, t, {});
      const q = tr.project(p.x, p.z, -1, {}); if (q.d < tr.val('rw', q.s) + 0.4) { s += gap; continue; }   // (another leg of the course too near)
      const y = T ? Math.min(T.height(p.x, p.z), road.surface(p.x, p.z, s, {}).y + 0.05) : road.surface(p.x, p.z, s, {}).y;
      if (old) {
        // a whitewashed stone: squat, rough, half sunk, a little skew
        stones.push([p.x, y - 0.12, p.z, p.h + (h - 0.5) * 0.6, 0.34 + h * 0.12, 0.72 + hash(s * 2.3) * 0.14, 0.26 + hash(s * 3.7) * 0.1]);   // [hlpolish2] 0.6-0.74 m showing: a car meets them at bumper height where the collider stands (they were under it)
        level.solids.push({ x: p.x, z: p.z, r: 0.22, rigid: true }); stats.stones++;
      } else {
        const lean = h > 0.88 ? (0.1 + hash(s * 5.1) * 0.22) : 0, name = high ? 'snow_pole' : 'reflector_post';
        posts.push({ x: p.x, z: p.z, y: y - (high ? 0.15 : 0.05), yaw: p.h + Math.PI + (side > 0 ? -0.2 : 0.2) + (hash(s * 9.1) - 0.5) * 0.15, name, t: 0, lean, leanYaw: p.h + (side > 0 ? 1.57 : -1.57) + (hash(s * 4.4) - 0.5) * 1.2 });
        if (lean) stats.leaning++; if (high) stats.snow++; else stats.posts++;
      }
      s += gap;
    }
  }
  if (stones.length) {
    const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2); { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), n = 1 + (hash(x * 3.1 + y * 7.3 + z * 5.7) - 0.5) * 0.25; P.setXYZ(i, x * n * (y > 0 ? 0.82 : 1), y, z * n * (y > 0 ? 0.85 : 1)); } g.computeVertexNormals(); }
    const m = new THREE.MeshStandardMaterial({ color: 0xd8d6cc, roughness: 0.95, metalness: 0 }); m.name = 'highland:stone-markers';
    const im = new THREE.InstancedMesh(g, m, stones.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
    stones.forEach((b, i) => { Q.setFromAxisAngle(V.set(0, 1, 0), b[3]); M.compose(V.set(b[0], b[1] + b[5] / 2, b[2]), Q, S.set(b[4], b[5], b[6])); im.setMatrixAt(i, M); const w = 0.75 + hash(i * 3.3) * 0.25; im.setColorAt(i, C.setRGB(w, w * 0.98, w * 0.93)); });   // whitewash worn to the stone in places
    im.castShadow = true; im.receiveShadow = true; im.name = 'highland:stone-markers'; level.root.add(im);
  }
  return stats;
}

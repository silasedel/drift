// [hitbox] Colliders that match what is drawn, for library props the dressings stand by the road. One place decides what a
// prop is to the car:
//   - concrete barriers (Jersey / K-rail): a fixed box the size of the model's footprint (a 1-2 t precast section does not move)
//   - Type III barricades, A-frame barricades, sawhorses: breakaway (a ~15 kg frame: impacts.js folds it over, a little speed lost)
//   - traffic cones: a loose rigid body (propphys.js: a 3.2 kg cone is knocked away and tumbles), with its own mesh
//   - bollards, posts: a fixed circle the size of the model
// The footprint is read from the model itself (its parts' bounds between 0.1 and 1.2 m up, at the placed scale and yaw), so the
// collider and the drawn shape cannot drift apart.
import * as THREE from 'three';
import { propsFor } from './propphys.js';

// what each library prop is to the car (by prop name). Anything else is decor and gets no collider here (buildings, cranes,
// ships, fences, decals: the dressing or the road's barrier line is their edge).
const RIGID_BOX = /jersey|k_?rail|concrete_?barrier|barrier_concrete|barrier_water|barrier_metal|water_?barrier|crate_stack|pallet_stack|^container|^car_|fu_bench|fu_kiosk|st_shelter|fu_dumpster|fu_planter|fu_mailbox|^guardrail$|^boulder|^basalt_[abc]$|^lavarock(_hd)?$|^koora_(boulder|slab|outcrop|log)$|^pn_outcrop$|^ggum_limb$/i;   // [audit] boulders, outcrops and fallen logs by the road are walls too
const BREAKAWAY_BOX = /barricade|sawhorse|a_?frame|closure_board/i;
const POST = /bollard|st_hydrant|fu_trash|palm|city_lime|city_oak|cherry|^sg_signal|st_signal/i;   // fixed, round: bollards, hydrants, bins, trunks
const SIGN = /^sg_|^sign_|st_meter|reflector_post/i;                                                     // thin posts that snap or fold
const LIGHT = /^lamp|st_lamp/i;                                                                          // slip-base light poles: they fall
const TREE = /palm|lime|oak|cherry/i;
// [audit] every library tree by the road (pines, birches, oaks, the sakura, saguaros, junipers, gums, live oaks) is a trunk the car
// meets (they had no collider unless a map added its own; their far / mid / lod copies stand on the same spot and are skipped)
const TREES = /^(pine_[abc]|birch_autumn|oak(_autumn)?|oak_big(_\w+)?|sakura_tree|sag_[a-g]|juniper|gum_[abc]|gum_dead|pn_liveoak_[abc]|gum2_(young|mature|tall|twin|lean|stag)|koora_dead(oak|locust)|ggbb_[abc]|ggum_[abc]|ggum_stag)$/i;
export const CONE = /^cone(_plain|_small|_tall)?$/i;

const _b = new THREE.Box3(), _v = new THREE.Vector3(), fp = new Map();
// the model's footprint in its own frame (x, z half extents and centre offset) for the part between y0 and y1 (model metres)
function footprint(name, parts, y0 = 0.1, y1 = 1.2) {
  if (fp.has(name)) return fp.get(name);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, n = 0;
  for (const p of parts) {
    const P = p.geometry.attributes.position, step = Math.max(1, Math.floor(P.count / 6000));
    for (let i = 0; i < P.count; i += step) { _v.fromBufferAttribute(P, i); if (_v.y < y0 || _v.y > y1) continue; n++; if (_v.x < x0) x0 = _v.x; if (_v.x > x1) x1 = _v.x; if (_v.z < z0) z0 = _v.z; if (_v.z > z1) z1 = _v.z; }
  }
  if (!n) { for (const p of parts) { p.geometry.computeBoundingBox(); _b.copy(p.geometry.boundingBox); x0 = Math.min(x0, _b.min.x); x1 = Math.max(x1, _b.max.x); z0 = Math.min(z0, _b.min.z); z1 = Math.max(z1, _b.max.z); } }
  const f = { hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
  fp.set(name, f); return f;
}

// within reach of the car: inside the barrier line plus a margin (props far off the road cost a check every physics step)
export function nearRoad(level, x, z, margin = 6) {
  const tr = level.track, r = level.road; if (!tr || !r) return true;
  const q = tr.project(x, z, -1, {}), i = Math.max(0, Math.min(r.n - 1, Math.round(q.s / tr.ds))), e = r.rw[i] + (r.railOff || 0) + margin;
  return Math.hypot(x - tr.x(q.s), z - tr.z(q.s)) < e;
}
/** A collider for a placed library prop, if it is one the car can hit. parts: the prop's meshes (assets.loadPropMeshes), placed at
 *  (x, y, z) turned by yaw (three's rotation.y) at scale sc. Returns 'rigid' | 'breakaway' | 'post' | null (decor: no collider). */
export function propCollider(level, name, parts, x, y, z, yaw, sc = 1) {
  if (!parts || !parts.length || !level.solids) return null;
  const kind = RIGID_BOX.test(name) ? 'rigid' : BREAKAWAY_BOX.test(name) ? 'breakaway' : SIGN.test(name) ? 'sign' : LIGHT.test(name) ? 'light' : POST.test(name) || TREES.test(name) ? 'post' : null; if (!kind) return null;
  // the part a car meets: a pole's foot (not its arm or crown), a sign's post (not its plate, mostly above a car's roof)
  // a barrier's or a trunk's face where a bumper meets it, 0.3-0.8 m up (a safety-shape barrier's toe is wider: the car's tires
  // ride on it, its body stops at the face above)
  const f = kind === 'sign' || kind === 'light' ? footprint(name + ':foot', parts, 0.05, 0.6) : footprint(name + ':body', parts, 0.3, 0.8), c = Math.cos(yaw), s = Math.sin(yaw);
  if (f.hx * sc > 8 || f.hz * sc > 8) return null;   // a big structure: its own dressing handles it
  // model (x, z) → world: rotation.y = yaw turns +x to (cos, -sin) and +z to (sin, cos)
  const ox = x + (f.cx * c + f.cz * s) * sc, oz = z + (-f.cx * s + f.cz * c) * sc, r = Math.max(0.05, Math.max(f.hx, f.hz) * sc);
  if (kind === 'post' && TREES.test(name)) { level.solids.push({ x: ox, z: oz, r: Math.max(0.08, Math.min((f.hx + f.hz) / 2 * sc, 0.75)), rigid: true, tree: true, y0: y - 0.5, y1: y + 4 }); return kind; }   // [audit] (rigid: a trunk is a wall however thin)
  if (kind === 'post') { level.solids.push({ x: ox, z: oz, r: TREE.test(name) ? Math.min(r, 0.45) : r, rigid: true, y0: y - 0.5, y1: y + 3 }); return kind; }   // (a trunk: low twigs are not the trunk)
  if (kind === 'sign') { level.solids.push({ x: ox, z: oz, r: Math.min(r, 0.12), breakaway: true, sign: true, y0: y - 0.5, y1: y + 3 }); return kind; }
  if (kind === 'light') { level.solids.push({ x: ox, z: oz, r: Math.min(Math.max(r, 0.12), 0.3), pole: true, y0: y - 0.5, y1: y + 3 }); return kind; }
  const o = { x: ox, z: oz, hx: f.hx * sc, hz: f.hz * sc, yaw, y0: y - 0.5, y1: y + 2.5 };
  if (kind === 'breakaway') { o.breakaway = true; o.loss = [0.15, 0.45]; }   // [slow, fast] m/s off the car: a light frame folding over
  level.solids.push(o); return kind;
}

/** A traffic cone as a loose body with its own mesh (instead of an instance nobody can knock over). Returns the body or null. */
export function looseCone(level, parts, x, y, z, yaw, sc = 1) {
  if (!parts || !parts.length) return null;
  const g = new THREE.Group(); for (const p of parts) { const m = new THREE.Mesh(p.geometry, p.material); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  g.scale.setScalar(sc); g.rotation.y = yaw; g.position.set(x, y, z); g.name = 'hitbox:cone'; level.root.add(g);
  const f = footprint('cone:' + (parts[0].geometry.uuid), parts, 0, 0.2), r = Math.max(0.12, Math.min(0.3, Math.max(f.hx, f.hz) * sc));
  let h = 0.3; for (const p of parts) { p.geometry.computeBoundingBox(); h = Math.max(h, p.geometry.boundingBox.max.y * sc); }
  const b = propsFor(level).add({ kind: 'cone', shape: 'circle', r, cr: r * 0.85, hh: h / 2, chh: h / 2, cyl: true, x, y, z, yaw, canFly: true, cone: g, sync: syncCone });
  (level.cones || (level.cones = [])).push(b); return b;
}
const _cp = new THREE.Vector3();
function syncCone(b) { _cp.set(0, -b.chh, 0).applyQuaternion(b.q); b.cone.position.set(b.x + _cp.x, b.cy + _cp.y, b.z + _cp.z); b.cone.quaternion.copy(b.q); }

// [hitbox] After a map is dressed: every instanced library prop near the road gets the collider its kind calls for (the city's
// streets, the harbor's quay, the kit sets of the island, coast and Sakura dressings), unless a hard solid already covers it;
// instanced cones near the road become loose bodies (the instance is hidden). Props are recognised by their mesh's name
// ('<map>:<prop>' or a 'kit:<prop>' group) or their chunked set's name (dress_kit.instProp). Returns { colliders, cones }.
const _m4 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
export async function addPropColliders(level, A) {
  if (!A || !level.root || !level.track) return null;
  const t0 = performance.now();
  const sets = new Map();   // prop name -> [{ mats: Float32Array 16 per instance, n, meshes: [InstancedMesh] }]
  level.root.traverse((o) => {
    if (!o.isInstancedMesh || o.userData.chunked || o.userData.probeOnly) return;
    const raw = o.parent && /^kit:/.test(o.parent.name || '') ? o.parent.name : o.name || '', name = raw.replace(/^[a-z0-9]+:/i, '').replace(/\|.*$/, '');
    if (!name || /:/.test(name)) return;
    const IA = o.instanceMatrix.array, key = name + '#' + o.count + '#' + (o.count ? IA[12].toFixed(2) + ',' + IA[14].toFixed(2) : '');   // one entry per placed set (a prop's parts share its matrices; a city cell is a set of its own)
    let e = sets.get(key); if (!e) sets.set(key, e = { name, A: o.instanceMatrix.array, n: o.count, meshes: [] }); e.meshes.push(o);
  });
  for (const S of level.instSets || []) sets.set(S.name + '#set', { name: S.name, A: S.MS, n: S.n, meshes: null });
  const hard = (x, z) => level.solids.some((q) => !q.breakaway && !q.pole && !q.sign && (q.r !== undefined ? Math.hypot(q.x - x, q.z - z) < q.r + 0.25 : Math.abs(q.x - x) < q.hx + q.hz && Math.abs(q.z - z) < q.hx + q.hz));
  let nc = 0, nk = 0;
  for (const e of sets.values()) {
    const isCone = CONE.test(e.name), known = isCone || RIGID_BOX.test(e.name) || BREAKAWAY_BOX.test(e.name) || POST.test(e.name) || TREES.test(e.name) || SIGN.test(e.name) || LIGHT.test(e.name); if (!known) continue;
    const parts = await A.loadPropMeshes(e.name).catch(() => []); if (!parts.length) continue;
    for (let i = 0; i < e.n; i++) {
      _m4.fromArray(e.A, i * 16); _m4.decompose(_p, _q, _s); if (_s.x < 1e-4) continue;
      if (!nearRoad(level, _p.x, _p.z, isCone ? 3 : 6)) continue;
      _e.setFromQuaternion(_q, 'YXZ'); const yaw = _e.y;
      if (isCone) { if (e.meshes && looseCone(level, parts, _p.x, _p.y, _p.z, yaw, _s.x)) { for (const m of e.meshes) { m.setMatrixAt(i, ZERO); m.instanceMatrix.needsUpdate = true; } nk++; } continue; }
      if (hard(_p.x, _p.z)) continue;
      if (propCollider(level, e.name, parts, _p.x, _p.y, _p.z, yaw, _s.x)) nc++;
    }
  }
  const trunks = scatterColliders(level);
  const joins = joinRows(level.solids);
  return (level.hitboxProps = { colliders: nc, cones: nk, trunks, joins, ms: Math.round(performance.now() - t0) });
}

// [hitbox] boxes standing end to end (a row of Jersey sections, a line of crates) are one wall to a car sliding along them: each
// box end that meets another box's end (same line, within 15 cm) is flagged (o.jx0 / jx1 along its own x, jz0 / jz1 along z) and
// collideSolids never pushes a car out through a joined end or off a joined end's corner, which is what made a car sliding
// along a row catch on every joint (the next section's end face was the nearest way out of it).
export function joinRows(solids) {
  const boxes = solids.filter((o) => o.hx !== undefined && !o.breakaway), g = new Map(), C = 4; let n = 0;
  for (const o of boxes) { const k = Math.floor(o.x / C) + ',' + Math.floor(o.z / C); (g.get(k) || g.set(k, []).get(k)).push(o); }
  for (const o of boxes) {
    const co = Math.cos(o.yaw), so = Math.sin(o.yaw), gx = Math.floor(o.x / C), gz = Math.floor(o.z / C);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of g.get((gx + i) + ',' + (gz + j)) || []) {
      if (q === o) continue;
      const dx = q.x - o.x, dz = q.z - o.z, lx = dx * co - dz * so, lz = dx * so + dz * co, d = q.yaw - o.yaw, c = Math.abs(Math.cos(d)), sn = Math.abs(Math.sin(d));
      const ex = q.hx * c + q.hz * sn, ez = q.hx * sn + q.hz * c;   // the other box's half extents along this one's axes
      if (Math.abs(lz) < 0.15 + Math.abs(ez - o.hz) && Math.abs(lx) - (o.hx + ex) < 0.15 && Math.abs(lx) > o.hx * 0.5) { if (lx > 0) o.jx1 = true; else o.jx0 = true; n++; }
      else if (Math.abs(lx) < 0.15 + Math.abs(ex - o.hx) && Math.abs(lz) - (o.hz + ez) < 0.15 && Math.abs(lz) > o.hz * 0.5) { if (lz > 0) o.jz1 = true; else o.jz0 = true; n++; }
    }
  }
  return n;
}

// [hitbox] The scatter's trees, logs and boulders near the road (every instance, before the scatter streams them: its chunk lists):
// where a placed piece's opaque part stands at bumper height (0.3-0.8 m above its foot) it gets a fixed circle of that part's
// half-width there (a trunk, a boulder's body), unless a solid already stands within 0.5 m (dress.js's own tree and rock
// solids). Grass, bushes, ferns, flowers, cards and impostors are left to drive through. Within the barrier line + 14 m (past an
// open edge a car reaches into the trees).
const SOFT_KEY = /grass|bush|fern|flower|shrub|reed|leaf|card|imp:|cut:|clover|moss_patch|petal|sapling|sage|brush|yucca|cactus_small|weed|plant/i;
const _pv = new THREE.Vector3(), _ms = new THREE.Matrix4();
function scatterColliders(level) {
  const sc = level.scatter, tr = level.track, r = level.road; if (!sc || !sc.keys || !tr || !r) return 0;
  const g = new Map(), C = 4; for (const o of level.solids) { const k = Math.floor(o.x / C) + ',' + Math.floor(o.z / C); (g.get(k) || g.set(k, []).get(k)).push(o); }
  const taken = (x, z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of g.get((Math.floor(x / C) + i) + ',' + (Math.floor(z / C) + j)) || []) if (Math.hypot(o.x - x, o.z - z) < (o.r ?? Math.max(o.hx, o.hz)) + 0.5) return true; return false; };
  let n = 0;
  for (const k of sc.keys.values()) {
    const m = k.material || {}; if (SOFT_KEY.test(k.id) || SOFT_KEY.test(m.name || '') || m.alphaTest > 0 || (m.transparent && m.opacity < 0.9)) continue;
    const geo = k.lods && k.lods[0] && k.lods[0].geometry; if (!geo || !geo.attributes.position) continue;
    for (const ch of k.chunks) {
      const L = ch.list || ch.data; if (!L || !L.length) continue;
      for (let q = 0; q + 19 <= L.length; q += 19) {
        const x = L[q + 12], y = L[q + 13], z = L[q + 14];
        _ms.fromArray(L, q);
        const pr = tr.project(x, z, -1, {}), i = Math.max(0, Math.min(r.n - 1, Math.round(pr.s / tr.ds))); if (Math.hypot(x - tr.x(pr.s), z - tr.z(pr.s)) > r.rw[i] + (r.railOff || 0) + 14) continue;
        if (taken(x, z)) continue;
        // the part at bumper height above the ground the piece stands on (its foot sits sunk: measured from the terrain there)
        const gy = level.terrain ? level.terrain.height(x, z) : y; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, cnt = 0;
        const P = geo.attributes.position, step = Math.max(1, Math.floor(P.count / 1500));
        for (let v = 0; v < P.count; v += step) { _pv.fromBufferAttribute(P, v).applyMatrix4(_ms); const h = _pv.y - gy; if (h < 0.3 || h > 0.8) continue; cnt++; if (_pv.x < x0) x0 = _pv.x; if (_pv.x > x1) x1 = _pv.x; if (_pv.z < z0) z0 = _pv.z; if (_pv.z > z1) z1 = _pv.z; }
        if (cnt < 3) continue;
        const rr = Math.min(x1 - x0, z1 - z0) / 2; if (rr < 0.06) continue;   // twigs
        const o = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.min(rr, 2.5), rigid: true }; level.solids.push(o); (g.get(Math.floor(o.x / C) + ',' + Math.floor(o.z / C)) || g.set(Math.floor(o.x / C) + ',' + Math.floor(o.z / C), []).get(Math.floor(o.x / C) + ',' + Math.floor(o.z / C))).push(o); n++;
      }
    }
  }
  return n;
}

/** [hitbox] An oriented box round a placed piece's body between two heights over its origin (model metres y0..y1 above the
 *  instance origin, before scale): a boulder's sunk body at bumper height. Returns a level.solids box (rigid) or null. */
export function bodyBox(parts, x, z, yaw, sc, y0, y1) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, n = 0;
  for (const p of parts || []) { const P = p.geometry.attributes.position, st = Math.max(1, Math.floor(P.count / 3000)); for (let i = 0; i < P.count; i += st) { const vy = P.getY(i); if (vy < y0 || vy > y1) continue; const vx = P.getX(i), vz = P.getZ(i); n++; if (vx < x0) x0 = vx; if (vx > x1) x1 = vx; if (vz < z0) z0 = vz; if (vz > z1) z1 = vz; } }
  if (n < 3) return null;
  const c = Math.cos(yaw), s = Math.sin(yaw), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  return { x: x + (cx * c + cz * s) * sc, z: z + (-cx * s + cz * c) * sc, hx: (x1 - x0) / 2 * sc, hz: (z1 - z0) / 2 * sc, yaw, rigid: true };
}

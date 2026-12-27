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
// [fit] natural pieces: their colliders are cut from the placed mesh (slicePoints)
const ROCKS = /^boulder|^basalt_[abc]$|^lavarock(_hd)?$|^koora_(boulder|slab|outcrop|log)$|^pn_outcrop$|^ggum_limb$/i;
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
  let ns = 0; for (const S of level.instSets || []) sets.set(S.name + '#set' + ns++, { name: S.name, A: S.MS, n: S.n, meshes: null });   // [fit] each placed set (one key a name kept only the last: Highland's boulders, whole rows of props had no collider)
  // [fit] the dressings' estimates for natural pieces (tagged fit) go: every one drawn is measured below
  { let w = 0; const S = level.solids; for (const o of S) if (!o.fit) S[w++] = o; S.length = w; }
  const hard = (x, z) => level.solids.some((q) => !q.breakaway && !q.pole && !q.sign && (q.r !== undefined ? Math.hypot(q.x - x, q.z - z) < q.r + 0.25 : Math.abs(q.x - x) < q.hx + q.hz && Math.abs(q.z - z) < q.hx + q.hz));
  let nc = 0, nk = 0;
  for (const e of sets.values()) {
    const isCone = CONE.test(e.name), known = isCone || RIGID_BOX.test(e.name) || BREAKAWAY_BOX.test(e.name) || POST.test(e.name) || TREES.test(e.name) || SIGN.test(e.name) || LIGHT.test(e.name); if (!known) continue;
    const parts = await A.loadPropMeshes(e.name).catch(() => []); if (!parts.length) continue;
    for (let i = 0; i < e.n; i++) {
      _m4.fromArray(e.A, i * 16); _m4.decompose(_p, _q, _s); if (_s.x < 1e-4) continue;
      const natural = !isCone && (ROCKS.test(e.name) || TREES.test(e.name) || /cherry/i.test(e.name)); if (!nearRoad(level, _p.x, _p.z, isCone ? 3 : natural ? 14 : 6)) continue;
      _e.setFromQuaternion(_q, 'YXZ'); const yaw = _e.y;
      if (isCone) { if (e.meshes && looseCone(level, parts, _p.x, _p.y, _p.z, yaw, _s.x)) { for (const m of e.meshes) { m.setMatrixAt(i, ZERO); m.instanceMatrix.needsUpdate = true; } nk++; } continue; }
      if (hard(_p.x, _p.z)) continue;
      if (natural) {   // [fit]
        const trunk = !ROCKS.test(e.name), geos = parts.filter((p) => hardMat(p.material || {})).map((p) => p.geometry), gy = rideY(level, _p.x, _p.z, _p.y);
        const L = fitOutline(slicePoints(geos.length ? geos : parts.map((p) => p.geometry), _m4, level, _p.x, _p.z, _p.y), gy, trunk ? 0.03 : 0.25, trunk ? [_p.x, _p.z] : null); for (const o of L) level.solids.push(seat(level, o)); if (L.length) nc++; continue;
      }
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
  const taken = (x, z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of g.get((Math.floor(x / C) + i) + ',' + (Math.floor(z / C) + j)) || []) if (o.fitX !== undefined ? Math.abs(o.fitX - x) + Math.abs(o.fitZ - z) < 0.02 : Math.hypot(o.x - x, o.z - z) < (o.r ?? Math.max(o.hx, o.hz)) + 0.5) return true; return false; };   // (a measured neighbor does not cover this piece; another part of the same piece does)
  let n = 0; const groups = new Map();   // [fit] a prop's parts together (they are placed in step: one list each)
  for (const k of sc.keys.values()) {
    const m = k.material || {}; if (SOFT_KEY.test(k.id) || !hardMat(m)) continue;
    const geo = k.lods && k.lods[0] && k.lods[0].geometry; if (!geo || !geo.attributes.position) continue;
    const id = k.id.replace(/^(prop:[^:]+):\d+/, '$1'); (groups.get(id) || groups.set(id, []).get(id)).push(k);
  }
  for (const [id, ks] of groups) {
    const names = id + ' ' + ks.map((k) => (k.material || {}).name || '').join(' '), log = /log|limb|stump|deadfall/i.test(id), trunk = !log && (TREES.test(id.replace(/^prop:/, '').replace(/:.*$/, '')) || /bark|trunk|wood|stem/i.test(names) && !/post|fence|sign|bench|pole/i.test(id)), rock = log || /rock|boulder|stone|basalt|lava|slab|outcrop|cliff/i.test(names);
    const K0 = ks[0], len = (ch) => { const L = ch.list || ch.data; return L ? L.length : 0; };
    K0.chunks.forEach((ch, ci) => {
      const L = ch.list || ch.data; if (!L || !L.length) return;
      const geos = ks.filter((k) => len(k.chunks[ci]) === L.length).map((k) => k.lods[0].geometry);
      for (let q = 0; q + 19 <= L.length; q += 19) {
        const x = L[q + 12], y = L[q + 13], z = L[q + 14];
        const pr = tr.project(x, z, -1, {}), i = Math.max(0, Math.min(r.n - 1, Math.round(pr.s / tr.ds))); if (Math.hypot(x - tr.x(pr.s), z - tr.z(pr.s)) > r.rw[i] + (r.railOff || 0) + 14) continue;
        if (taken(x, z)) continue;
        // [fit] its outline at bumper height, cut from the drawn mesh ([hitbox] counted vertices between 0.3 and 0.8 m: a trunk of
        // long segments has none there, and had no collider)
        _ms.fromArray(L, q); const P = slicePoints(geos, _ms, level, x, z, y), gy = rideY(level, x, z, y);
        for (const o of trunk || rock ? fitOutline(P, gy, trunk ? 0.03 : 0.25, trunk ? [x, z] : null) : fitBox(P, gy, Math.atan2(L[q + 8], L[q]))) { o.fitX = x; o.fitZ = z; level.solids.push(seat(level, o)); const gk = Math.floor(o.x / C) + ',' + Math.floor(o.z / C); (g.get(gk) || g.set(gk, []).get(gk)).push(o); n++; }
      }
    });
  }
  return n;
}

// [fit] The collider of a natural piece (a boulder, an outcrop, a trunk, a fallen log) is cut out of the drawn mesh itself: the
// triangles of the placed instance are sliced by three planes at bumper height over the ground it stands on (0.38, 0.5 and 0.72 m),
// so a sunk, tilted, scaled or leaning piece gets the outline a car really meets, a chip lower than a bumper gets nothing, and
// nothing solid is left where nothing is drawn. A round outline is one circle, a longer one a row of circles, a log a box.
const FIT_H = [0.38, 0.5, 0.72], _lowTri = new WeakMap(), _gg = new Float64Array(49), _fm = new THREE.Matrix4();
function lowTris(geo) {   // the triangles that can reach bumper height (a trunk's foot, not its crown), as a flat xyz list
  let T = _lowTri.get(geo); if (T) return T;
  const P = geo.attributes.position, I = geo.index, n = I ? I.count : P.count; geo.boundingBox || geo.computeBoundingBox();
  const top = Math.max(0, geo.boundingBox.min.y) + 4.5, out = [];
  for (let i = 0; i + 2 < n; i += 3) {
    const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, c = I ? I.getX(i + 2) : i + 2; if (Math.min(P.getY(a), P.getY(b), P.getY(c)) > top) continue;
    out.push(P.getX(a), P.getY(a), P.getZ(a), P.getX(b), P.getY(b), P.getZ(b), P.getX(c), P.getY(c), P.getZ(c));
  }
  _lowTri.set(geo, T = new Float32Array(out)); return T;
}
// [fit] the ground a car stands on at (x, z): the road's own surface (its verge and the batter of a banked bend lie over the raw
// terrain, and pieces beside them were cut at bumper height over ground that is buried: colliders with nothing to see, and rocks
// without one)
const _sf = {}, _pg = {};
function rideY(level, x, z, y) {
  const r = level.road, tr = level.track, T = level.terrain;
  if (r && r.surface && tr) { const q = tr.project(x, z, -1, _pg); if (q && isFinite(q.s)) { const o = r.surface(x, z, q.s, _sf); if (isFinite(o.y) && !o.hole && !(T && Math.abs(o.y - y) > 4 && Math.abs(T.height(x, z) - y) < Math.abs(o.y - y))) return o.y; } }   // (a piece standing on the ground under a bridge deck keeps the ground)
  return T ? T.height(x, z) : y;
}
// its height range starts at the ground under itself (a rock up on a bank, reaching out over the foot of it)
function seat(level, o) { const g = rideY(level, o.x, o.z, o.y0 + 0.4); if (g - 0.4 < o.y0) o.y0 = Math.max(o.y0 - 1.5, g - 0.4); return o; }
/** the slice points [x, z, ...] of placed geometry at bumper height over the ground under it */
function slicePoints(geos, M, level, x, z, y, out = []) {
  // the ground under the whole piece, on a small grid (a plane through its middle was a wall in the air at the foot of a bank)
  const N = 7, m = M.elements, G = _gg; let R = 0; for (const geo of geos) { geo.boundingBox || geo.computeBoundingBox(); const b = geo.boundingBox; R = Math.max(R, Math.hypot(Math.max(-b.min.x, b.max.x), Math.max(-b.min.z, b.max.z))); }
  R = Math.min(5, Math.max(1, R * Math.hypot(m[0], m[1], m[2]))); const st = 2 * R / (N - 1);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) G[j * N + i] = rideY(level, x - R + i * st, z - R + j * st, y);
  const gnd = (wx, wz) => { const u = Math.max(0, Math.min(N - 1.001, (wx - x + R) / st)), v = Math.max(0, Math.min(N - 1.001, (wz - z + R) / st)), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * N + i; return (G[k] * (1 - f) + G[k + 1] * f) * (1 - g) + (G[k + N] * (1 - f) + G[k + N + 1] * f) * g; };
  const e = M.elements, h = [0, 0, 0], px = [0, 0, 0], pz = [0, 0, 0];
  for (const geo of geos) {
    const L = lowTris(geo);
    for (let i = 0; i < L.length; i += 9) {
      for (let k = 0; k < 3; k++) { const a = L[i + k * 3], b = L[i + k * 3 + 1], c = L[i + k * 3 + 2], wx = e[0] * a + e[4] * b + e[8] * c + e[12], wz = e[2] * a + e[6] * b + e[10] * c + e[14]; px[k] = wx; pz[k] = wz; h[k] = e[1] * a + e[5] * b + e[9] * c + e[13] - gnd(wx, wz); }
      const lo = Math.min(h[0], h[1], h[2]), hi = Math.max(h[0], h[1], h[2]); if (hi < FIT_H[0] || lo > FIT_H[2]) continue;
      for (const H of FIT_H) { if (lo > H || hi < H) continue; for (let k = 0; k < 3; k++) { const j = (k + 1) % 3, d = h[j] - h[k]; if ((h[k] - H) * (h[j] - H) > 0 || Math.abs(d) < 1e-6) continue; const f = (H - h[k]) / d; out.push(px[k] + (px[j] - px[k]) * f, pz[k] + (pz[j] - pz[k]) * f); if (H === FIT_H[1]) out.mid = (out.mid || 0) + 1; } }
    }
  }
  return out;
}
/** colliders for a slice's outline. min: the least half-width worth a wall (smaller ones are driven over) */
function fitOutline(P, y, min, trunk) {
  const n = P.length / 2; if (n < 3) return [];
  if (trunk) {   // trunk = [x, z] of its foot: the first surface out from its axis on each side (low branches further out are not the trunk, and drooping ones alone are no trunk)
    const B = 12, R = new Float32Array(B), X = new Float32Array(B), Z = new Float32Array(B); let cx = trunk[0], cz = trunk[1], r = 0, sides = 0;
    for (let it = 0; it < 3; it++) {
      R.fill(1e9); for (let i = 0; i < n; i++) { const dx = P[i * 2] - cx, dz = P[i * 2 + 1] - cz, d = Math.hypot(dx, dz), k = Math.floor((Math.atan2(dz, dx) / (2 * Math.PI) + 1) * B) % B; if (d < R[k]) { R[k] = d; X[k] = P[i * 2]; Z[k] = P[i * 2 + 1]; } }
      let sx = 0, sz = 0, sr = 0, c = 0; const near = Math.min(...R) * 4 + 0.35; for (let k = 0; k < B; k++) if (R[k] < near) { sx += X[k]; sz += Z[k]; sr += R[k]; c++; } if (!c) return []; if (it < 2) { cx = sx / c; cz = sz / c; } r = sr / c; sides = c;
    }
    return r < min || r > 0.85 || r > 0.3 && sides < 5 ? [] : [{ x: cx, z: cz, r: Math.max(0.07, r), rigid: true, tree: true, y0: y - 0.5, y1: y + 4 }];
  }
  if (!(P.mid > 2)) return [];   // lower than a bumper's middle: driven over
  let mx = 0, mz = 0; for (let i = 0; i < n; i++) { mx += P[i * 2]; mz += P[i * 2 + 1]; } mx /= n; mz /= n;
  let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const x = P[i * 2] - mx, z = P[i * 2 + 1] - mz; a += x * x; b += x * z; c += z * z; }
  const th = 0.5 * Math.atan2(2 * b, a - c), ux = Math.cos(th), uz = Math.sin(th);
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (let i = 0; i < n; i++) { const x = P[i * 2] - mx, z = P[i * 2 + 1] - mz, u = x * ux + z * uz, v = -x * uz + z * ux; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
  const A = (u1 - u0) / 2, B = (v1 - v0) / 2; if (Math.max(A, B) < min) return [];
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, at = (u, v) => ({ x: mx + u * ux - v * uz, z: mz + u * uz + v * ux }), H = { rigid: true, y0: y - 0.4, y1: y + 2.4 };
  // the mean reach of the outline from its middle, by direction: a rock's corners do not make it wider all round
  const N = 16, R = new Float32Array(N); for (let i = 0; i < n; i++) { const x = P[i * 2] - mx, z = P[i * 2 + 1] - mz, du = x * ux + z * uz - cu, dv = -x * uz + z * ux - cv, r = Math.hypot(du, dv), k = Math.floor((Math.atan2(dv, du) / (2 * Math.PI) + 1) * N) % N; if (r > R[k]) R[k] = r; }
  let sm = 0, sn = 0; for (const r of R) if (r > 0) { sm += r; sn++; } const mean = sm / Math.max(1, sn);
  if (B < 0.42 * A && A > 0.8) { const p = at(cu, cv); return [{ ...p, hx: A * 0.97, hz: Math.max(B * 0.92, 0.08), yaw: Math.atan2(-uz, ux), ...H }]; }   // a log, a slab's edge
  if (B > 0.8 * A) return [{ ...at(cu, cv), r: mean, ...H }];
  // longer than wide: circles along it, each as wide as the outline is there
  const out = [], m = A > 2.2 * B ? 5 : 3;
  for (let k = 0; k < m; k++) { const f = m === 1 ? 0 : k / (m - 1) * 2 - 1, u = cu + f * Math.max(0, A - B * 0.8); let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { const x = P[i * 2] - mx, z = P[i * 2 + 1] - mz, w = x * ux + z * uz; if (Math.abs(w - u) > Math.max(0.12, A * 0.25)) continue; const v = -x * uz + z * ux; if (v < lo) lo = v; if (v > hi) hi = v; } if (hi <= lo) continue; const r = Math.min(B, (hi - lo) / 2 * 0.96); if (r < 0.06) continue; out.push({ ...at(u, (lo + hi) / 2), r, ...H }); }
  return out;
}
/** a made thing (a cabinet, a crate, a shed): a box in its own frame. yaw: how it is turned (rotation.y) */
function fitBox(P, y, yaw) {
  const n = P.length / 2; if (n < 3) return []; const c = Math.cos(yaw), s = Math.sin(yaw); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < n; i++) { const lx = P[i * 2] * c - P[i * 2 + 1] * s, lz = P[i * 2] * s + P[i * 2 + 1] * c; if (lx < x0) x0 = lx; if (lx > x1) x1 = lx; if (lz < z0) z0 = lz; if (lz > z1) z1 = lz; }
  const hx = (x1 - x0) / 2, hz = (z1 - z0) / 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; if (Math.min(hx, hz) < 0.04 && Math.max(hx, hz) < 0.1) return []; if (hx > 9 || hz > 9) return [];
  return [{ x: cx * c + cz * s, z: -cx * s + cz * c, hx: Math.max(0.05, hx), hz: Math.max(0.05, hz), yaw, rigid: true, y0: y - 0.4, y1: y + 2.6 }];
}
const hardMat = (m) => !(SOFT_KEY.test(m.name || '') || m.alphaTest > 0 || (m.transparent && m.opacity < 0.9));

/** [fit] A standing object (an Object3D in its own frame, not yet placed) sliced at the given heights: [x, h, z, ...] on its surfaces. */
export function objectSlices(obj, hs = [0.35, 0.7, 1.1]) {
  const out = [], V = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], inv = new THREE.Matrix4(); obj.updateMatrixWorld(true); inv.copy(obj.matrixWorld).invert();
  obj.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return; const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count; _fm.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i + 2 < n; i += 3) {
      for (let k = 0; k < 3; k++) V[k].fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(_fm);
      for (const H of hs) for (let k = 0; k < 3; k++) { const a = V[k], b = V[(k + 1) % 3], d = b.y - a.y; if ((a.y - H) * (b.y - H) > 0 || Math.abs(d) < 1e-6) continue; const f = (H - a.y) / d; out.push(a.x + (b.x - a.x) * f, H, a.z + (b.z - a.z) * f); }
    }
  });
  return out;
}
/** its plan box { cx, cz, hx, hz } at car height (a hangar's walls, not its roof or slab), or null */
export function objectFoot(obj, hs) {
  const P = objectSlices(obj, hs); if (P.length < 9) return null; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < P.length; i += 3) { if (P[i] < x0) x0 = P[i]; if (P[i] > x1) x1 = P[i]; if (P[i + 2] < z0) z0 = P[i + 2]; if (P[i + 2] > z1) z1 = P[i + 2]; }
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2 };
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

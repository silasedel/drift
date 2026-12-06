// [kveg] Karst Peaks' planting rules, against the real final ground (the user: "random floating trees and shrub stuff",
// "weird grass poking up in the wrong places", "shrubs and grass going through the stone wall fence", moss "not attached to
// the rocks ... randomly sticking out"):
//  - vegGround(level): the ground as drawn. The heightfield (T.height: the clipmap's own data near the camera) where it is
//    baked, and every rock and stone mesh of the map (the coils, the wraps, the overhang roofs, the gallery, the gate, the
//    bridges' and edges' stone; BVH-raycast, built lazily per mesh). drop(x, z, yTop, yBot): the first surface under yTop;
//    cover(x, y, z, h): rock directly over a point within h (a plant there grows in the rock or under a lip).
//  - edgeWalls(level): the road's edge barriers as drawn (karst_bridges.js edgeParapets: wherever railOpen is clear, off the
//    structures and the gallery's window wall), wallBand(x, z) -> the lateral distance to the nearest barrier face, or Infinity.
//  - tidyScatter(level, ...): the generic roadside planting (dress.js: grass cards, bushes, ferns, the banyans, the boulders'
//    grass rings) re-checked against both: off the barriers (a clearance by kind and size), off rock overhangs, the gallery
//    and anything rock-covered, off steep rock; snapped down onto the ground where it stood off it, dropped where it hung over
//    nothing (past the baked ground, over a drop).
//  - mossDecals(level, ...): moss grown on the rock instead of cards stuck out of it: patches draped over the ground's own
//    surface (every vertex on the heightfield, 3 cm off it) on the ledges and benches of the cut faces beside the road and in
//    the crevices at their foot, in the map's moss scan, soft-edged.
//  - level.kvegDbg: every vegetation set's positions (dev/karst_veg_audit.js measures them against the ground).
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const VEG_RE = /(cap|crown|canopy|mist|cloud|bamboo|pine|cling|cards|tree|plant|fern|grass|shrub|bush|leaf|spray|moss|litter|edge-post|edge-panel|edge-cpost|edge-crail|edge-end|lantern|spout)/i;
const _r = new THREE.Ray(), _o = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _n = new THREE.Vector3(), _m3 = new THREE.Matrix3();

export function vegDbg(level, name, pts, kind = 'plant') {   // pts: [[x, y, z], ...] or Float32Array xyz
  if (!level.kvegDbg) level.kvegDbg = [];
  const P = pts instanceof Float32Array ? pts : Float32Array.from(pts.flatMap((p) => [p[0], p[1], p[2]]));
  level.kvegDbg.push({ name, P, kind });
}

export function vegGround(level) {
  const T = level.terrain, solids = [];
  level.root.updateMatrixWorld(true);
  level.root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || (T && o === T.mesh) || !o.geometry || !o.geometry.attributes.position) return;
    const nm = o.name || ''; if (!/^karst:/.test(nm) || VEG_RE.test(nm)) return;   // the map's rock and stone
    const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
    solids.push({ o, bb: g.boundingBox.clone().applyMatrix4(o.matrixWorld), bvh: null, inv: o.matrixWorld.clone().invert() });
  });
  const B = T ? [T.ox + 3, T.oz + 3, T.ox + T.sx - 3, T.oz + T.sz - 3] : null;
  const inBake = (x, z) => !B || (x > B[0] && z > B[1] && x < B[2] && z < B[3]);
  // the nearest mesh hit along a vertical ray (dir -1 down, +1 up) from y, within len: { y, ny } or null
  const cast = (x, y, z, dir, len) => {
    let best = null;
    for (const s of solids) {
      const bb = s.bb; if (x < bb.min.x || x > bb.max.x || z < bb.min.z || z > bb.max.z) continue;
      if (dir < 0 ? (bb.max.y < y - len || bb.min.y > y) : (bb.min.y > y + len || bb.max.y < y)) continue;
      if (!s.bvh) { try { s.bvh = new MeshBVH(s.o.geometry, { indirect: true, maxLeafTris: 10 }); } catch (e) { s.bvh = false; } }
      if (!s.bvh) continue;
      _o.set(x, y, z).applyMatrix4(s.inv); _d.set(0, dir, 0).transformDirection(s.inv); _r.set(_o, _d);
      const h = s.bvh.raycastFirst(_r, THREE.DoubleSide); if (!h) continue;
      _p.copy(h.point).applyMatrix4(s.o.matrixWorld); const dy = (_p.y - y) * dir; if (dy < 0 || dy > len) continue;
      if (!best || dy < best.dy) { _m3.getNormalMatrix(s.o.matrixWorld); _n.copy(h.face ? h.face.normal : UPV).applyMatrix3(_m3).normalize(); best = { y: _p.y, ny: Math.abs(_n.y), n: [_n.x * Math.sign(_n.y || 1), Math.abs(_n.y), _n.z * Math.sign(_n.y || 1)], dy, rock: true }; }
    }
    return best;
  };
  const tN = (x, z) => { if (!T) return [0, 1, 0]; T.normal(x, z, _n, 1); return [_n.x, _n.y, _n.z]; };
  return {
    solids: solids.length, inBake,
    // the first surface under yTop (down to yBot): { y, ny, rock } (rock: a mesh, not the heightfield), or null over nothing
    drop(x, z, yTop, yBot = yTop - 60) {
      const m = cast(x, yTop, z, -1, yTop - yBot), th = T && inBake(x, z) ? T.height(x, z) : -Infinity;
      if (m && m.y >= th - 0.05) return m;
      if (th > yBot && th <= yTop + 0.01) { const n = tN(x, z); return { y: th, ny: n[1], n, rock: false }; }
      return m || null;
    },
    cover(x, y, z, h) { return !!cast(x, y + 0.05, z, 1, h); },   // rock over the point within h
  };
}
const UPV = new THREE.Vector3(0, 1, 0);

// the road's edge barriers: { at(x, z) -> { s, t, side, wall: [t0, t1] | null, rw } }
export function edgeWalls(level) {
  const tr = level.track, road = level.road, ds = tr.ds, ro = (road.opts && road.opts.railOffset) ?? 0.55, out = {};
  const STRUCT = ['arch', 'gate', 'viaduct', 'sky', 'needle', 'spiral', 'wrap'];
  const G = level.def && level.def.biome && level.def.biome.side && level.def.biome.side.gallery;
  const inTag = (s, list, pad = 0) => (tr.tags || []).some((g) => list.includes(g.tag) && s > g.s0 - pad && s < g.s1 + pad);
  const has = (s, sdi) => {
    if (!road.railOpen) return false; const i = Math.round(s / ds); if (i < 0 || i >= road.railOpen[sdi].length) return false;
    if (road.railOpen[sdi][i] || inTag(s, STRUCT)) return false;
    if (G && (sdi ? 1 : -1) === -G.side && s > G.s0 - 1.5 && s < G.s1 + 1.5) return false;
    return true;
  };
  let hint = -1;
  return {
    at(x, z) {
      tr.project(x, z, hint, out); hint = -1;   // (switchbacks: the nearest leg in plan, searched whole)
      const sdi = out.t > 0 ? 1 : 0, rw = tr.val('rw', out.s), w = has(out.s, sdi);
      const scenic = w && inTag(out.s, ['ledge', 'ladder'], 20);
      return { s: out.s, t: out.t, d: out.d, rw, wall: w ? [rw + ro, rw + ro + (scenic ? 0.45 : 0.33)] : null };
    },
  };
}

// keys of the generic planting this pass checks (dress.js): grass cards, the bushes and ferns, the banyans and their impostors
const TIDY_RE = /^(grass:|prop:(bush|bush_dry|fern|fern_b|banyan):|imp:banyan$)/;   // (prop keys: prop:<name>:<part>)
export function tidyScatter(level, Gd, W, overKeep, stats = {}) {
  const sc = level.scatter; if (!sc || !sc.keys) return stats;
  const tr = level.track, o = {}; const by = {}; let nIn = 0, nWall = 0, nOver = 0, nCover = 0, nSteep = 0, nSnap = 0, nAir = 0;
  for (const k of sc.keys.values()) {
    if (!TIDY_RE.test(k.id)) continue;
    const grass = k.id.startsWith('grass:'), tree = /banyan/.test(k.id), fern = /fern/.test(k.id), kk = grass ? 'grass' : tree ? 'tree' : fern ? 'fern' : 'bush', B = by[kk] || (by[kk] = { in: 0, wall: 0, over: 0, cover: 0, coverUp: 0, steep: 0 });
    const pts = [];
    for (const ch of k.chunks) {
      const L = ch.list; if (!L || !ch.n) continue;
      const keep = [];
      for (let i = 0; i < L.length; i += 19) {
        nIn++; B.in++;
        const x = L[i + 12], y = L[i + 13], z = L[i + 14], s0 = Math.hypot(L[i], L[i + 1], L[i + 2]);
        // the reach from its stem through the barrier (m): a grass card ~0.4 x scale, a fern ~0.4, the bush prop 0.8; a banyan
        // its trunk and buttress roots (its crown may hang over a wall, as a real one does)
        const reach = grass ? 0.35 * s0 : fern ? 0.4 * s0 : tree ? 1.2 * s0 : 0.8 * s0;
        const e = W.at(x, z), at = Math.abs(e.t);
        if (e.wall && at > e.rw - 0.3 && at < e.wall[1] + reach + (grass ? 0.45 : 0.35)) { nWall++; B.wall++; continue; }   // through the barrier, or between it and the road
        if (overKeep(x, z)) { nOver++; B.over++; continue; }   // on an overhang's roof or the gallery
        const g = Gd.drop(x, z, y + 4, y - 30);
        if (!g) { nAir++; continue; }   // over nothing (past the baked ground)
        if (g.rock && g.y > y + 0.35) { nCover++; B.cover++; continue; }   // rock over it: grown into the stone (a roof's lip, a wall's face)
        if (!tree && Gd.cover(x, g.y, z, grass ? 1.6 : 2.6)) { nCover++; B.coverUp++; continue; }   // under a lip it cannot reach
        if (g.rock && g.ny < (tree ? 0.85 : 0.7)) { nSteep++; B.steep++; continue; }   // on steep rock
        if (y - g.y > 0.12) { L[i + 13] = g.y - (grass ? 0.03 : tree ? 0.4 : 0.1); nSnap++; }   // standing off the ground: down onto it
        for (let j = 0; j < 19; j++) keep.push(L[i + j]);
        pts.push(x, keep[keep.length - 19 + 13], z);
      }
      ch.list = keep; ch.n = keep.length / 19;
    }
    if (pts.length) vegDbg(level, 'scatter:' + k.id, new Float32Array(pts), grass ? 'grass' : tree ? 'tree' : 'plant');
  }
  for (const [key, arr] of sc.treeGrid || []) sc.treeGrid.set(key, arr.filter((t) => !overKeep(t.x, t.z)));
  Object.assign(stats, { by, in: nIn, wall: nWall, over: nOver, cover: nCover, steep: nSteep, air: nAir, snapped: nSnap });
  void tr; void o;
  return stats;
}

// moss on the rock: patches draped over the heightfield on the cut faces' ledges and benches and in the crevices at their
// foot, beside the road (where they are seen). spots: [[x, z, r]]. One mesh per 400 m chunk.
export function mossDecals(level, spots, mossTex, { lift = 0.035 } = {}) {
  const T = level.terrain; if (!T || !spots.length) return 0;
  const mat = new THREE.MeshStandardMaterial({ map: mossTex.map || null, normalMap: mossTex.normalMap || null, color: 0x8f9a70, roughness: 0.95, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexColors: true, envMapIntensity: 0.4 });
  mat.name = 'karst:moss-decal';
  if (mat.map) { mat.map = mat.map.clone(); mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping; mat.map.needsUpdate = true; }
  const N = 4, CH = 160, chunks = new Map(), nrm = new THREE.Vector3();   // [kveg2] a 4 x 4 drape (32 triangles), 160 m chunks shown within 240 m
  for (const [cx, cz, r, seed] of spots) {
    const key = Math.floor(cx / CH) * 1000 + Math.floor(cz / CH); let c = chunks.get(key); if (!c) chunks.set(key, (c = { P: [], C: [], U: [], I: [] }));
    const o = c.P.length / 3, rot = (seed || 0) * 6.283, cr = Math.cos(rot), sr = Math.sin(rot);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const u = i / N * 2 - 1, v = j / N * 2 - 1, wob = 1 + 0.22 * Math.sin(Math.atan2(v, u) * 3 + rot * 5);
      const lx = (u * cr - v * sr) * r, lz = (u * sr + v * cr) * r, x = cx + lx, z = cz + lz;
      T.normal(x, z, nrm, 0.6); const y = T.height(x, z);
      c.P.push(x + nrm.x * lift, y + nrm.y * lift, z + nrm.z * lift);
      const d = Math.hypot(u, v) / wob, a = Math.max(0, Math.min(1, (1 - d) * 2.4)) * (0.55 + 0.45 * Math.min(1, nrm.y * 1.4));
      c.C.push(1, 1, 1, a); c.U.push(x * 0.45, z * 0.45);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = o + j * (N + 1) + i, b = a + 1, d = a + N + 1, e = d + 1; c.I.push(a, d, b, b, d, e); }
  }
  let n = 0; const meshes = [];
  for (const c of chunks.values()) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(c.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c.C, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(c.U, 2)); g.setIndex(c.I); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.name = 'karst:moss-decal'; m.receiveShadow = true; m.castShadow = false; m.renderOrder = 2; m.userData.noProbe = true; level.root.add(m); meshes.push(m); n++;
  }
  const R2 = (240 + CH * 0.71) ** 2; let acc = 1;
  level.updaters.push((dt, t, cam) => { if (!cam || (acc += dt || 0.016) < 0.4) return; acc = 0; for (const m of meshes) { const c = m.geometry.boundingSphere.center, dx = c.x - cam.position.x, dz = c.z - cam.position.z; m.visible = dx * dx + dz * dz < R2; } });
  return n;
}

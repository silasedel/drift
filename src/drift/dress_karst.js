// [karst] Karst Peaks' scenery: the pillars (karst_pillars.js), the bridges (karst_bridges.js), the mist (karst_mist.js) and
// the planting on the pillar tops and ledges. Called from dress.js for the map 'karst'.
import * as THREE from 'three';
import { rockMaterial, canopyMaterial, columnGeo, capGeo, ledgeGeo, mergeGeos, cutPillar, genome, natR, rng } from './karst_pillars.js';
import { fbm2 } from './karst_terrain.js';
import { karstFloor } from './karst_terrain.js';
import { KARST_FLOOR } from './maps_karst.js';

const merge = (list) => { const out = []; for (const g of [...list].sort((a, b) => a.s0 - b.s0)) { const p = out[out.length - 1]; if (p && g.s0 <= p.s1 + 1) p.s1 = Math.max(p.s1, g.s1); else out.push({ s0: g.s0, s1: g.s1, tag: g.tag }); } return out; };
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V3 = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), COL = new THREE.Color();

export async function dressKarst(level, A) {
  const tr = level.track, road = level.road, T = level.terrain, tags = (n) => merge((tr.tags || []).filter((g) => g.tag === n));
  const stats = level.karst = { t0: performance.now() };
  const floor = KARST_FLOOR, floorAt = (x, z) => karstFloor(x, z, floor);
  const [rock, lichen, moss] = await Promise.all(['karst_rock', 'karst_lichen', 'karst_moss'].map((n) => A.loadTexSet(n)));
  const tex = { rock, lichen, moss };
  const mRock = rockMaterial(tex, { floor }), mCanopy = canopyMaterial();
  const hero = [];   // { x, z, r } footprints the field keeps clear of
  const addMesh = (geo, mat, name, cast = true) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = cast; m.receiveShadow = true; level.root.add(m); return m; };

  // ---------------------------------------------------------------- the Dragon Coil and the Hanging Ledge
  const coil = tags('spiral')[0], wrap = tags('wrap')[0];
  if (coil) {
    const yTop = tr.y(coil.s0) + 26, c0 = { x: tr.x((coil.s0 + coil.s1) / 2), z: tr.z((coil.s0 + coil.s1) / 2) };
    const P = cutPillar(level, { s0: coil.s0, s1: coil.s1, ext: 34, ceil: 6.2, yTop, yBase: floorAt(c0.x, c0.z) - 20, seed: 11 });
    addMesh(P.geo, mRock, 'karst:coil');
    const cap = addMesh(mergeGeos([capGeo(P.rim, yTop, 5), ledgeGeo(P.G, P.Rn, P.yBase, P.yTop - 40, 6, { rate: 1.6 })]), mCanopy, 'karst:coil-cap'); cap.position.set(P.C.x, 0, P.C.z);
    hero.push({ x: P.C.x, z: P.C.z, r: P.Rn * 1.4 + 8 });
    stats.coil = { R: +P.Rc.toFixed(1), pitch: +P.P.toFixed(2), tris: P.geo.index.count / 3 };
    level.karstCoil = P;
  }
  if (wrap) {
    const yR = tr.y(wrap.s0), yTop = yR + 34, c0 = { x: tr.x((wrap.s0 + wrap.s1) / 2), z: tr.z((wrap.s0 + wrap.s1) / 2) };
    const P = cutPillar(level, { s0: wrap.s0, s1: wrap.s1, ext: 26, ceil: 0, P: 60, yTop, yBase: floorAt(c0.x, c0.z) - 20, seed: 23, J: 96 });
    addMesh(P.geo, mRock, 'karst:wrap');
    const cap = addMesh(mergeGeos([capGeo(P.rim, yTop, 9), ledgeGeo(P.G, P.Rn, P.yBase, P.yTop - 40, 8, { rate: 1.6 })]), mCanopy, 'karst:wrap-cap'); cap.position.set(P.C.x, 0, P.C.z);
    hero.push({ x: P.C.x, z: P.C.z, r: P.Rn * 1.4 + 8 });
    stats.wrap = { R: +P.Rc.toFixed(1), tris: P.geo.index.count / 3 };
  }

  // ---------------------------------------------------------------- the field: pillars in every valley
  // road clearance from a coarse bin of the course
  const B = 40, bins = new Map(), key = (i, j) => i * 100003 + j;
  for (let s = 0; s < tr.length; s += 4) { const x = tr.x(s), z = tr.z(s), k = key(Math.floor(x / B), Math.floor(z / B)); if (!bins.has(k)) bins.set(k, []); bins.get(k).push([x, z]); }
  const roadDist = (x, z, lim) => { const i0 = Math.floor((x - lim) / B), i1 = Math.floor((x + lim) / B), j0 = Math.floor((z - lim) / B), j1 = Math.floor((z + lim) / B); let d = lim; for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const [px, pz] of bins.get(key(i, j)) || []) d = Math.min(d, Math.hypot(px - x, pz - z)); return d; };
  const S = T && T.side, sideAt = (x, z) => { if (!S) return floor; const fx = (x - S.ox) / S.cell, fz = (z - S.oz) / S.cell; if (fx < 0 || fz < 0 || fx > S.w - 1 || fz > S.h - 1) return null; return S.data[Math.round(fz) * S.w + Math.round(fx)]; };
  const up = level.def.biome.side.up, ul = Math.hypot(up[0], up[1]), ux = up[0] / ul, uz = up[1] / ul;
  const b = tr.bounds, cxm = (b.minX + b.maxX) / 2, czm = (b.minZ + b.maxZ) / 2;
  const VAR = 8, R0 = 22, H0 = 330, variants = [];
  for (let v = 0; v < VAR; v++) {
    const G = genome(101 + v * 7), near = columnGeo(G, R0, 0, H0, 44, 2.6), far = columnGeo(G, R0, 0, H0, 16, 11);
    variants.push({ G, near: near.geo, far: far.geo, cap: mergeGeos([capGeo(near.rim, H0, 300 + v), ledgeGeo(G, R0, 0, H0, 500 + v)]), capFar: mergeGeos([capGeo(far.rim, H0, 300 + v, { rings: 3 }), ledgeGeo(G, R0, 0, H0, 500 + v, { detail: 0, rate: 0.6 })]) });
  }
  const R = rng(4242), list = [];
  const tryPlace = (x, z, sc, far) => {
    const fl = floorAt(x, z), side = sideAt(x, z);
    if (side !== null && side > fl + 25 && (side > fl + 170 || R() < 0.5)) return false;      // on the massif (its lower slopes break into pillars too)
    if (side === null && ((x - cxm) * ux + (z - czm) * uz) > 400) return false;                  // beyond the bake, on the mountain's side
    const r = R0 * sc * 1.45;
    for (const h of hero) if (Math.hypot(x - h.x, z - h.z) < h.r + r + 14) return false;
    for (const q of list) if (Math.hypot(x - q.x, z - q.z) < (q.r + r) * 0.82 + 10) return false;
    if (roadDist(x, z, r + 60) < r + 16) return false;
    list.push({ x, z, r, sc, far, y: fl - 12 }); return true;
  };
  // near field: every ~95 m round the course's valleys; then a sparse far ring of tall silhouettes
  // clusters: dense stands of columns with open valleys between (a slow noise decides)
  for (let gx = b.minX - 1400; gx < b.maxX + 1400; gx += 88) for (let gz = b.minZ - 1400; gz < b.maxZ + 1400; gz += 88) {
    const x = gx + (R() - 0.5) * 76, z = gz + (R() - 0.5) * 76, cl = fbm2(x * 0.0019 + 3, z * 0.0019 - 5, 3);
    if (R() > 0.18 + 0.82 * Math.min(1, Math.max(0, (cl - 0.38) / 0.22))) continue;
    tryPlace(x, z, 0.45 + R() * 0.8, false);
  }
  for (let k = 0; k < 260; k++) { const a = R() * TAU0, d = 2600 + R() * 4200; tryPlace(cxm + Math.cos(a) * d, czm + Math.sin(a) * d, 1.2 + R() * 1.4, true); }
  stats.field = list.length;
  // instanced: per variant a near and a far mesh (and caps), the instances re-sorted round the camera every half second
  const groups = variants.map((v) => {
    const mk = (geo, mat, n, cast) => { const im = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); im.count = 0; im.frustumCulled = false; im.castShadow = cast; im.receiveShadow = true; level.root.add(im); return im; };
    return { v, items: [], near: null, far: null, nearCap: null, farCap: null, mk };
  });
  list.forEach((q, i) => { const g = groups[i % VAR]; q.yaw = R() * TAU0; q.ys = 0.55 + R() * 0.8; q.tint = 0.86 + R() * 0.22; g.items.push(q); });
  for (const g of groups) {
    const n = g.items.length;
    g.near = g.mk(g.v.near, mRock, n, false); g.far = g.mk(g.v.far, mRock, n, false); g.nearCap = g.mk(g.v.cap, mCanopy, n, false); g.farCap = g.mk(g.v.capFar, mCanopy, n, false);
    g.near.name = 'karst:field-near'; g.far.name = 'karst:field-far';
    g.mats = g.items.map((q) => { M4.compose(V3.set(q.x, q.y, q.z), Q.setFromAxisAngle(UP, q.yaw), SC.set(q.sc, q.sc * q.ys, q.sc)); return M4.clone(); });
    g.items.forEach((q, i) => { COL.setScalar(q.tint); });
  }
  const NEAR = 620; let tAcc = 1;
  const resort = (cam) => {
    for (const g of groups) {
      let a = 0, c = 0;
      g.items.forEach((q, i) => {
        const d = Math.hypot(q.x - cam.x, q.z - cam.z);
        const tgt = d < NEAR + q.r ? g.near : g.far, tc = d < NEAR + q.r ? g.nearCap : g.farCap, k = tgt === g.near ? a++ : c++;
        tgt.setMatrixAt(k, g.mats[i]); tc.setMatrixAt(k, g.mats[i]);
        COL.setScalar(q.tint); tgt.setColorAt(k, COL); tc.setColorAt(k, COL.setScalar(0.85 + (q.tint - 0.86) * 0.8));
      });
      g.near.count = g.nearCap.count = a; g.far.count = g.farCap.count = c;
      for (const m of [g.near, g.far, g.nearCap, g.farCap]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }
  };
  const last = new THREE.Vector3(1e9, 0, 0);
  level.updaters.push((dt, t, cam) => { tAcc += dt || 0.016; if (!cam) return; if (tAcc > 0.5 || cam.position.distanceTo(last) > 60) { tAcc = 0; last.copy(cam.position); resort(cam.position); } });
  resort(new THREE.Vector3(tr.x(road.sStart), 0, tr.z(road.sStart)));
  stats.ms = Math.round(performance.now() - stats.t0);
  console.log('[karst] scenery', JSON.stringify(stats));
  return stats;
}
const TAU0 = Math.PI * 2;

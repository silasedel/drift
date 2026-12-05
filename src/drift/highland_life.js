// [bgv2] Highland Pass: the castle on the loch and the animals (the user's downloads, prepared by
// tools/env/scripts/bl_hl_prep.py into public/drift/props/hl_*.glb).
//   donan   Eilean Donan (photogrammetry: castle, islet, the stub of its bridge) on its island off Castle Point, the
//           bridge stub turned out to the loch, the island's rocks going under the water. Replaces the procedural
//           tower and islet when the model loads.
//   herds   Highland cattle in small groups on the flat glen pasture and the loch-side grass; sheep scattered over the
//           hillsides. Instanced, animated in the vertex shader (head down to graze and up to look about, a slow
//           walk on four legs in a diagonal gait, the tail swishing, a little chewing nod) and moved on the CPU (each
//           animal grazes, looks up, wanders a few metres and grazes again). Only herds near the camera are updated.
//           Every animal stays 40 m or more off the tarmac (the off-road respawn comes first): no colliders needed.
import * as THREE from 'three';
import { loadPropMeshes } from './assets.js';
import { chainCompile } from '../run/atmos.js';
import { hash } from './dress_kit.js';

const UP = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------------------------------------------------------ castle
export async function buildDonan(level, lochY) {
  const tr = level.track, road = level.road, T = level.terrain;
  const cs = (road.corners || []).filter((c) => c.dir === 'L' && (tr.tags || []).some((g) => g.tag === 'loch' && c.sApex > g.s0 && c.sApex < g.s1)).sort((a, b) => b.angle - a.angle)[0];
  if (!cs) return null;
  const parts = await loadPropMeshes('hl_eilean_donan'); if (!parts.length) return null;
  const g0 = parts[0].geometry; g0.computeBoundingBox(); const bb = g0.boundingBox, R = Math.hypot(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2;
  // an island ~100 m across: out on the loch side where the water is deep under its whole footprint
  let px = 0, pz = 0, ok = false;
  for (const d of [150, 175, 200, 230, 130, 260]) {
    const p = road.pose(cs.sApex, d, {}); let deep = tr.project(p.x, p.z, -1, {}).d > R + 45;
    for (let k = 0; k < 16 && deep; k++) { const a = k / 16 * Math.PI * 2, x = p.x + Math.cos(a) * R * 0.9, z = p.z + Math.sin(a) * R * 0.9; if (!(T.height(x, z) < lochY - 0.5) || tr.project(x, z, -1, {}).d < 60) deep = false; }
    if (deep) { px = p.x; pz = p.z; ok = true; break; }
  }
  if (!ok) return null;
  // the bridge stub: the vertex farthest from the island's middle in plan; turn it to point away from the road
  const P = g0.attributes.position; let fx = 0, fz = 0, fd = 0; const mx = (bb.min.x + bb.max.x) / 2, mz = (bb.min.z + bb.max.z) / 2;
  for (let i = 0; i < P.count; i += 3) { const dx = P.getX(i) - mx, dz = P.getZ(i) - mz, d = dx * dx + dz * dz; if (d > fd) { fd = d; fx = dx; fz = dz; } }
  const q = road.pose(cs.sApex, 0, {}), away = Math.atan2(px - q.x, pz - q.z), stub = Math.atan2(fx, fz), yaw = away - stub;
  const M = new THREE.Matrix4().compose(new THREE.Vector3(px, lochY - 1.3, pz), new THREE.Quaternion().setFromAxisAngle(UP, yaw), new THREE.Vector3(1, 1, 1));
  for (const { geometry, material } of parts) {
    const m = material.clone(); m.roughness = 0.92; m.metalness = 0; m.envMapIntensity = 0.55; m.name = 'highland:donan';   // (the scan carries its own daylight: less sky on top of it)
    const mesh = new THREE.Mesh(geometry, m); mesh.applyMatrix4(M); mesh.name = 'highland:donan'; mesh.castShadow = false; mesh.receiveShadow = true; level.root.add(mesh);
  }
  // [hlpolish] rooted in the loch: the scan was cut at its water line, so from the shore its rim read as an edge floating on the
  // water. A skirt of wet rock runs from just inside that rim (its outline found per bearing from the scan's own low points)
  // out and down under the water, darker where it is wet, and rubble lies along the foot of it.
  const NA = 72, rim = new Float32Array(NA), V = new THREE.Vector3(), yLo = lochY - 1.3, bands = [];
  for (let i = 0; i < P.count; i++) { V.fromBufferAttribute(P, i).applyMatrix4(M); if (V.y > yLo + 4.5) continue; const a = Math.atan2(V.z - pz, V.x - px), k = ((Math.round(a / (Math.PI * 2) * NA) % NA) + NA) % NA, r = Math.hypot(V.x - px, V.z - pz); if (r > rim[k]) rim[k] = r; }
  { const t = rim.slice(); for (let k = 0; k < NA; k++) { let m = 0; for (let d = -2; d <= 2; d++) m = Math.max(m, t[(k + d + NA) % NA]); rim[k] = m || R * 0.6; } }
  const rings = [[0.9, lochY + 1.1, 0], [1.0, lochY + 0.35, 0.25], [1.08, lochY - 0.4, 0.55], [1.22, lochY - 3.5, 0.85], [1.45, lochY - 9, 1]];
  const pos = [], col = [], idx = [], rk = new THREE.Color(0x5e5b55), wet = new THREE.Color(0x2b2925), c = new THREE.Color();
  for (let j = 0; j < rings.length; j++) for (let k = 0; k < NA; k++) {
    const a = k / NA * Math.PI * 2, [f, y, w] = rings[j], n = hash(k * 3.7 + j * 11.1), r = rim[k] * f + (n - 0.5) * 2.2 + 1.5;
    pos.push(px + Math.cos(a) * r, y + (n - 0.5) * 0.6, pz + Math.sin(a) * r); c.copy(rk).lerp(wet, w).multiplyScalar(0.85 + 0.3 * hash(k * 1.3 + j)); col.push(c.r, c.g, c.b);
    if (j && j < 3 && n > 0.45) bands.push([px + Math.cos(a) * (r + 1), lochY - 0.5 - n * 0.6, pz + Math.sin(a) * (r + 1), n * 6.283, 1.1 + n * 2.4]);
  }
  for (let j = 0; j + 1 < rings.length; j++) for (let k = 0; k < NA; k++) { const a0 = j * NA + k, a1 = j * NA + (k + 1) % NA, b0 = a0 + NA, b1 = a1 + NA; idx.push(a0, b0, a1, a1, b0, b1); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); sg.setIndex(idx); sg.computeVertexNormals();
  const sm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 }); sm.name = 'highland:donan-skirt';
  const skirt = new THREE.Mesh(sg, sm); skirt.name = 'highland:donan-skirt'; skirt.receiveShadow = true; level.root.add(skirt);
  level._hlDonanRubble = bands;
  return { s: Math.round(cs.sApex - road.sStart), x: Math.round(px), z: Math.round(pz), r: Math.round(R), model: true, rubble: bands.length };
}

// ------------------------------------------------------------------------------------------------------------------ herds
// vertex animation in the model's own frame (y up, the head toward +z): per instance aAnim = (phase, walk 0..1, graze 0..1, -)
function animMaterial(mat, L, key) {
  const m = mat.clone(); m.name = 'highland:' + key;
  chainCompile(m, (sh) => {
    sh.uniforms.uAT = level_time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aAnim; uniform float uAT;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        float zl = ${L.z0.toFixed(3)}, zL = ${L.len.toFixed(3)}, H = ${L.h.toFixed(3)};
        float u = (transformed.z - zl) / zL, v = transformed.y / H, ph = aAnim.x, walk = aAnim.y, graze = aAnim.z;
        float t = uAT;
        // the legs: below the belly, swung fore and aft in a diagonal walk (front-left with back-right), the foot lifted
        // through the forward swing; the hoof moves most, the hip / shoulder not at all
        float wl = 1.0 - smoothstep(0.08, ${L.belly.toFixed(3)}, v);
        float side = transformed.x > 0.0 ? 1.0 : -1.0, fore = u > 0.5 ? 1.0 : -1.0, lp = (side * fore > 0.0 ? 0.0 : 3.14159);
        float cyc = t * ${L.gait.toFixed(3)} + ph + lp;
        transformed.z += sin(cyc) * ${L.stride.toFixed(3)} * wl * walk;
        transformed.y += max(0.0, cos(cyc)) * ${(L.stride * 0.35).toFixed(3)} * wl * walk;
        // the head and neck: pivot at the withers, down to the grass (graze) with a slow chewing nod, a little sway
        float wh = smoothstep(${L.neck0.toFixed(3)}, ${L.neck1.toFixed(3)}, u) * smoothstep(${(L.belly + 0.02).toFixed(3)}, ${(L.belly + 0.16).toFixed(3)}, v);   // (not the front legs)
        float ang = (graze * ${L.dip.toFixed(3)} + graze * 0.06 * sin(t * 2.7 + ph * 3.0) - (1.0 - graze) * 0.05 * sin(t * 0.6 + ph)) * wh;
        vec2 pv = vec2(${L.pivY.toFixed(3)}, zl + zL * ${L.pivU.toFixed(3)});
        vec2 d = vec2(transformed.y, transformed.z) - pv; float ca = cos(ang), sa = sin(ang);
        transformed.y = pv.x + d.x * ca - d.y * sa; transformed.z = pv.y + d.x * sa + d.y * ca;
        transformed.x += sin(t * 0.4 + ph * 2.0) * 0.06 * wh * (1.0 - graze) * (u - ${L.neck0.toFixed(3)});
        // the tail: swished side to side now and then
        float wt = (1.0 - smoothstep(0.0, ${L.tail.toFixed(3)}, u)) * smoothstep(0.85, 0.3, v);
        transformed.x += sin(t * 2.2 + ph * 5.0) * smoothstep(0.3, 0.9, sin(t * 0.35 + ph)) * 0.16 * wt * (1.0 - v) * ${L.len.toFixed(3)};
        // breathing
        transformed.x *= 1.0 + 0.012 * sin(t * 1.6 + ph) * smoothstep(0.3, 0.6, v) * (1.0 - wh);
      }`);
  }, 'hl-herd-' + key);
  return m;
}
const level_time = { value: 0 };

function spots(level, lochY, o, rnd) {
  const tr = level.track, road = level.road, T = level.terrain, n = new THREE.Vector3(), out = [];
  for (let k = 0; k < o.tries && out.length < o.groups; k++) {
    const s = road.sStart + rnd() * (road.sFinish - road.sStart), side = rnd() < 0.5 ? -1 : 1, t = side * (tr.val('rw', s) + o.off[0] + rnd() * (o.off[1] - o.off[0])), c = road.pose(s, t, {});
    const y = T.height(c.x, c.z); if (!Number.isFinite(y) || y < lochY + o.above[0] || y > lochY + o.above[1]) continue;
    if (tr.project(c.x, c.z, -1, {}).d < tr.val('rw', s) + o.off[0]) continue;
    T.normal(c.x, c.z, n, 4); if (n.y < o.flat) continue;
    if (out.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < o.apart)) continue;
    out.push({ x: c.x, z: c.z });
  }
  return out;
}

async function herd(level, lochY, name, o, rnd) {
  const parts = await loadPropMeshes(name); if (!parts.length) return null;
  const T = level.terrain, tr = level.track, n3 = new THREE.Vector3(), g0 = parts[0].geometry; g0.computeBoundingBox();
  const bb = g0.boundingBox, L = { z0: bb.min.z, len: bb.max.z - bb.min.z, h: bb.max.y, ...o.rig };
  const centres = spots(level, lochY, o, rnd), A = [];
  for (const c of centres) {
    const N = o.per[0] + Math.floor(rnd() * (o.per[1] - o.per[0] + 1));
    for (let k = 0; k < N; k++) {
      const x = c.x + (rnd() - 0.5) * o.spread, z = c.z + (rnd() - 0.5) * o.spread, y = T.height(x, z);
      if (!(y > lochY + 0.8) || tr.project(x, z, -1, {}).d < o.off[0] - 6) continue;
      T.normal(x, z, n3, 2); if (n3.y < o.flat - 0.04) continue;
      A.push({ hx: c.x, hz: c.z, x, z, yaw: rnd() * 6.283, ph: rnd() * 6.283, sc: o.scale * (0.9 + rnd() * 0.2), st: rnd() < 0.7 ? 0 : 1, tt: rnd() * 8, walk: 0, graze: rnd() < 0.7 ? 1 : 0, tx: x, tz: z, tint: rnd() });
    }
  }
  if (!A.length) return null;
  level['_hl_' + name] = A;   // (dev shots: dev/bg_life.js)
  const meshes = [], aAnim = new THREE.InstancedBufferAttribute(new Float32Array(A.length * 4), 4); aAnim.setUsage(THREE.DynamicDrawUsage);
  for (const { geometry, material } of parts) {
    const g = geometry.clone(); g.morphAttributes = {}; g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); g.setAttribute('aAnim', aAnim);   // (the sheep scan's shape keys and skin: static here, animated in the shader)
    const im = new THREE.InstancedMesh(g, animMaterial(material, L, name), A.length); im.morphTargetInfluences = undefined; im.name = 'highland:' + name; im.castShadow = true; im.receiveShadow = true;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false;
    if (o.tints) { const col = new THREE.Color(); A.forEach((a, i) => { const tt = o.tints[Math.floor(a.tint * o.tints.length) % o.tints.length]; im.setColorAt(i, col.set(tt)); }); }
    level.root.add(im); meshes.push(im);
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3();
  const place = (a, i) => {
    const y = T.height(a.x, a.z); T.normal(a.x, a.z, n3, 1.5);
    Q.setFromAxisAngle(UP, a.yaw); Q2.setFromUnitVectors(UP, V.set(n3.x * 0.7, 1, n3.z * 0.7).normalize()); Q2.multiply(Q);
    M.compose(V.set(a.x, y - 0.03, a.z), Q2, S.setScalar(a.sc)); for (const im of meshes) im.setMatrixAt(i, M);
    aAnim.setXYZW(i, a.ph, a.walk, a.graze, 0);
  };
  A.forEach(place); for (const im of meshes) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  // behaviour: graze (head down) -> look about -> wander a few metres -> graze ...
  const cx = A.reduce((s, a) => s + a.x, 0) / A.length, cz = A.reduce((s, a) => s + a.z, 0) / A.length;
  let far = 0;
  level.updaters.push((dt, t, cam) => {
    level_time.value = t || 0;
    if (!cam || !dt) return;
    far = Math.hypot(cam.position.x - cx, cam.position.z - cz) > o.awake;   // (the herds are spread out: a loose test)
    if (far) return;
    dt = Math.min(dt, 0.1);
    let moved = false;
    A.forEach((a, i) => {
      const near = Math.hypot(cam.position.x - a.x, cam.position.z - a.z) < o.near; if (!near) return;
      a.tt -= dt;
      if (a.st === 2) {   // walking
        const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz), want = Math.atan2(dx, dz);
        let dy = Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)); a.yaw += Math.max(-0.6 * dt, Math.min(0.6 * dt, dy));
        const sp = o.speed * Math.max(0, Math.cos(dy)); a.x += Math.sin(a.yaw) * sp * dt; a.z += Math.cos(a.yaw) * sp * dt;
        a.walk = Math.min(1, a.walk + dt * 1.5); a.graze = Math.max(0, a.graze - dt * 0.8);
        if (d < 0.6 || a.tt < 0) { a.st = 0; a.tt = o.grazeT[0] + hash(a.ph * 9 + t) * (o.grazeT[1] - o.grazeT[0]); }
      } else {
        a.walk = Math.max(0, a.walk - dt * 1.5);
        a.graze = a.st === 0 ? Math.min(1, a.graze + dt * 0.7) : Math.max(0, a.graze - dt * 0.9);
        if (a.tt < 0) {
          if (a.st === 0 && hash(a.ph + t * 1.3) < 0.55) { a.st = 1; a.tt = 2 + hash(a.ph * 3 + t) * 4; }   // look up
          else {   // wander a few metres, staying near the group
            const r = o.roam * Math.sqrt(hash(a.ph * 7 + t)), ang = hash(a.ph * 5 + t * 0.7) * 6.283;
            let tx = a.hx + Math.cos(ang) * r, tz = a.hz + Math.sin(ang) * r;
            if (!(T.height(tx, tz) > lochY + 0.8) || tr.project(tx, tz, -1, {}).d < o.off[0] - 6) { tx = a.x; tz = a.z; }
            a.tx = tx; a.tz = tz; a.st = 2; a.tt = 25;
          }
        }
      }
      place(a, i); moved = true;
    });
    if (moved) { for (const im of meshes) im.instanceMatrix.needsUpdate = true; aAnim.needsUpdate = true; }
  });
  return { n: A.length, groups: centres.length, tris: (g0.index ? g0.index.count / 3 : 0) * A.length };
}

export async function buildHerds(level, lochY) {
  let seed = 23; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out = {};
  // Highland cattle: 3-5 to a group, on flat grass in the glen and along the loch shore; ginger, dun, a dark one now and then
  out.cows = await herd(level, lochY, 'hl_cow', { groups: 3, per: [3, 5], tries: 4000, off: [45, 220], above: [1.5, 45], flat: 0.965, apart: 260, spread: 26, scale: 1.0,
    speed: 0.45, roam: 16, grazeT: [8, 22], awake: 700, near: 420, tints: [0xa89488, 0x9c8676, 0x8c7466, 0x5c4a40, 0xb8a494],   // (the scan's coat is a saturated orange: pulled to a Highland ginger / dun / a dark one)
    rig: { belly: 0.42, gait: 3.4, stride: 0.16, neck0: 0.7, neck1: 0.84, pivY: 1.0, pivU: 0.74, dip: 0.95, tail: 0.1 } }, rnd);
  // sheep: scattered over the hillsides in loose flocks
  out.sheep = await herd(level, lochY, 'hl_sheep', { groups: 16, per: [3, 7], tries: 6000, off: [44, 180], above: [1.2, 260], flat: 0.88, apart: 120, spread: 30, scale: 1.0,
    speed: 0.4, roam: 12, grazeT: [6, 18], awake: 600, near: 320, tints: [0xffffff, 0xf2ece0, 0xe6ddd0],
    rig: { belly: 0.45, gait: 4.2, stride: 0.1, neck0: 0.72, neck1: 0.86, pivY: 0.7, pivU: 0.76, dip: 1.0, tail: 0.08 } }, rnd);
  return out;
}

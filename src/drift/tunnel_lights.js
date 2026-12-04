// [tunlights] One tunnel luminaire for every tunnel on every map: the user's linear LED overhead fitting (city_tunlum: a 2 m
// extruded aluminium housing with heat-sink fins, end caps and an opal diffuser; ceiling-light / SM_overhead_light.fbx),
// hung on two drop rods. Every fitting is on, at one brightness, in one colour. Instanced in groups (culled as a group) with a
// clustered far copy past `farAt` m. The light they throw on the world comes from the analytic stand-in (dress_kit lampPool:
// the static materials are lit by every fixture wherever the camera is; a few real point lights follow the car).
import * as THREE from 'three';
import { lampPool, boxesMesh } from './dress_kit.js';

export const TUN_COL = 0xfff1dc;          // neutral-warm 4000 K LED, the same in every tunnel
export const TUN_GLOW = 2.4;              // the diffuser's emission (tone mapped): bright, but no blown-out bloom
const ROD = 0x8a9094;

let _parts = null;
async function parts(A) {
  if (_parts) return _parts;
  const src = A && A.propInfo && A.propInfo('city_tunlum') ? await A.loadPropMeshes('city_tunlum').catch(() => []) : [];
  const { clusterLod } = await import('../core/lod.js');
  // diffuser down, mounting face at y = 0, long axis +Z, centred on x / z
  const flip = (g) => { const c = g.clone(); c.rotateZ(Math.PI); c.computeBoundingBox(); const b = c.boundingBox; c.translate(-(b.min.x + b.max.x) / 2, -b.max.y, -(b.min.z + b.max.z) / 2); return c; };
  const near = src.map((p) => {
    const m = p.material.clone(); m.envMapIntensity = 0.6;
    if (m.emissiveMap) { m.emissive = new THREE.Color(TUN_COL); m.emissiveIntensity = TUN_GLOW; } else { m.emissive = new THREE.Color(0); m.emissiveIntensity = 0; }
    return { geo: flip(p.geometry), mat: m };
  });
  const box = new THREE.Box3(); for (const p of near) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); }
  _parts = { near, far: near.map((p) => ({ geo: clusterLod(p.geo, 500), mat: p.mat })), h: near.length ? box.max.y - box.min.y : 0.14, w: near.length ? box.max.x - box.min.x : 0.32, len: near.length ? box.max.z - box.min.z : 2.0 };
  return _parts;
}

/**
 * Hang the fittings. list: [{ p: Vector3 (mounting point on the soffit / wall), fwd: Vector3 (along the tunnel), down: Vector3
 * (the way the diffuser faces), drop }] - drop m of rod between the mount and the fitting's top (0: surface mounted).
 * o: { root, name, group = 6, farAt = 45, hideAt = 360, rods = true }. Returns the fittings' diffuser centres (for the light).
 */
export async function tunnelBars(level, A, list, o = {}) {
  if (!list.length) return [];
  const P = await parts(A), root = o.root || level.root, name = o.name || 'tunnel', G = o.group || 6;
  const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), T = new THREE.Vector3(), rods = [], centres = [], glow = [];
  const basis = (q) => { Y.copy(q.down).negate().normalize(); Z.copy(q.fwd).addScaledVector(Y, -q.fwd.dot(Y)).normalize(); X.crossVectors(Y, Z).normalize(); };
  for (let g0 = 0; g0 < list.length; g0 += G) {
    const grp = list.slice(g0, g0 + G), c = new THREE.Vector3(); for (const q of grp) c.add(q.p); c.divideScalar(grp.length);
    const lod = new THREE.LOD(); lod.position.copy(c); lod.name = name + ':lums';
    const levels = P.near.length ? [[P.near, 0], [P.far, o.farAt ?? 45]] : [];
    for (const [set, dist] of levels) {
      const holder = new THREE.Group();
      for (const part of set) {
        const im = new THREE.InstancedMesh(part.geo, part.mat, grp.length); im.name = name + ':lum';
        grp.forEach((q, i) => { basis(q); T.copy(q.p).addScaledVector(q.down, q.drop || 0).sub(c); M.makeBasis(X, Y, Z); M.setPosition(T); im.setMatrixAt(i, M); });
        im.computeBoundingSphere(); im.castShadow = false; im.receiveShadow = false; holder.add(im);
      }
      lod.addLevel(holder, dist);
    }
    if (levels.length) { lod.addLevel(new THREE.Group(), o.hideAt ?? 360); root.add(lod); }
    for (const q of grp) {
      basis(q); const top = q.p.clone().addScaledVector(q.down, q.drop || 0), mid = top.clone().addScaledVector(q.down, P.h * 0.9);
      centres.push({ p: mid, down: q.down.clone(), fwd: Z.clone(), x: X.clone() });
      glow.push([mid, X.clone(), Y.clone(), Z.clone()]);
      if (o.rods !== false && (q.drop || 0) > 0.02) for (const e of [-0.7, 0.7]) {
        const a = q.p.clone().addScaledVector(Z, e), yaw = Math.atan2(Z.x, Z.z);
        rods.push([a.x + q.down.x * q.drop / 2, a.y + q.down.y * q.drop / 2, a.z + q.down.z * q.drop / 2, 0.022, q.drop + 0.02, 0.022, yaw, ROD, 1]);
      }
    }
  }
  if (rods.length) { const im = boxesMesh(level, rods, { name: name + ':lum-rods', roughness: 0.45, metalness: 0.7, cast: false }); if (im && root !== level.root) { level.root.remove(im); root.add(im); } }
  // the lit opal face: one instanced quad a hair under each diffuser, the same colour and level everywhere (also when the far
  // copy of the fitting is drawn, so a fitting never looks off from any distance)
  const fm = new THREE.InstancedMesh(new THREE.PlaneGeometry(P.w * 0.62, P.len * 0.93).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(TUN_COL).multiplyScalar(TUN_GLOW * 1.15), fog: true, side: THREE.DoubleSide }), glow.length);
  glow.forEach(([p, x, y, z], i) => { M.makeBasis(x, y, z); M.setPosition(p.clone().addScaledVector(y, -P.h * 0.1 - 0.004)); fm.setMatrixAt(i, M); });
  fm.frustumCulled = false; fm.name = name + ':lum-faces'; root.add(fm);
  return centres;
}

/** The fittings' light on the world: the stand-in sources at `spots` (keep them >= 12 m apart: the stand-in grid holds <= 6 sources
 *  per cell), plus `n` real lights for the car. full = intensity of one source. */
export function tunnelLight(level, spots, full, reach, n = 4) {
  if (!spots.length) return;
  const n0 = level.lamps ? level.lamps.length : 0; lampPool(level, spots, TUN_COL, full, n, reach);
  if (level.lamps) level.lamps.splice(n0);   // the car's lights are not halo sources (a map without lamp heads would glow them in its fog)
}

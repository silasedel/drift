// VOLCANO ISLAND: a lap of a small tropical island. [td]
// The sea is the engine's flat sea sheet: the ground drops to it on the outside of the lap (dropL); the volcano is the terrain rising on the inside.
// Palms, banyans, ferns and lava boulders are library props, instanced; a steam plume stands over the summit.
import * as THREE from 'three';
import { frame, hash, instProp, litBoxes, steam } from './dress_kit.js';

export async function dressIsland(level, A) {
  const { tr, P, E, other, ground } = frame(level), a = tr.s0, b = tr.s1, sea = -1;   // the sea is on the left of a clockwise lap
  const palmsA = [], palmsB = [], banyans = [], ferns = [], rocks = [];
  for (let s = a, n = 0; s < b; s += 9, n++) {
    // shore side: a thin line of leaning coconut palms between the rail and the water
    if (hash(n * 1.9) < 0.75) { const t = sea * (E(s) + 2 + hash(n * 3.1) * 7), p = P(s, t); if (!other(p.x, p.z, t) && ground(p.x, p.z, p.y) > p.y - 5.5) palmsA.push([p.x, ground(p.x, p.z, p.y) - 0.15, p.z, hash(n) * 6.28, 0.8 + hash(n * 7) * 0.5, null, s]); }
    // mountain side: jungle edge
    for (let k = 0; k < 5; k++) {
      const t = -sea * (E(s) + 2.5 + Math.pow(hash(n * 5.3 + k), 1.5) * 60), p = P(s + hash(n + k * 9) * 9, t); if (other(p.x, p.z, t)) continue;
      const y = ground(p.x, p.z, p.y) - 0.2, r = hash(n * 11 + k * 3);
      if (r < 0.34) palmsB.push([p.x, y, p.z, r * 60, 0.35 + hash(n * 2 + k) * 0.25, null, s]);
      else if (r < 0.5) palmsA.push([p.x, y, p.z, r * 60, 0.9 + hash(n * 4 + k) * 0.5, null, s]);
      else if (r < 0.9) ferns.push([p.x, y + 0.1, p.z, r * 60, 1.2 + hash(n * 6 + k) * 1.6, null, s]);
      else if (r < 0.925 && banyans.length < 14) banyans.push([p.x, y, p.z, r * 60, 0.9 + hash(n * 8) * 0.3, null, s]);
      else if (r > 0.95) rocks.push([p.x, y - 0.3, p.z, r * 60, 0.8 + hash(n * 9 + k) * 1.8, 0x3a3634, s]);
    }
  }
  const n1 = await instProp(level, A, 'palm_coconut', palmsA, { chunk: 220, far: 520 }), n2 = await instProp(level, A, 'palm_green', palmsB, { chunk: 220, far: 520 });
  const n3 = await instProp(level, A, 'banyan', banyans, { chunk: 400, far: 420 }), n4 = await instProp(level, A, 'fern', ferns, { chunk: 160, far: 240, cast: false }), n5 = await instProp(level, A, 'boulder_a', rocks, { chunk: 300, far: 500 });
  // steam plume over the summit: soft discs that always face the camera, drifting up and downwind
  let cx = 0, cz = 0, top = -1e9; const N = tr.lapN || tr.n; for (let i = 0; i < N; i++) { cx += tr.px[i + Math.round(a / tr.ds)] || 0; cz += tr.pz[i + Math.round(a / tr.ds)] || 0; } cx /= N; cz /= N;
  // the volcano: a cone with gullied flanks and a crater, dark lava above, jungle green on the lower slopes
  let R = 1e9; for (let i = Math.round(a / tr.ds); i < Math.round(b / tr.ds); i += 4) R = Math.min(R, Math.hypot(tr.px[i] - cx, tr.pz[i] - cz)); R = Math.max(120, R - 30);
  const Hv = R * 1.2, y0 = tr.py[Math.round(a / tr.ds)] - 2; top = y0 + Hv * 0.86;
  { const NA = 96, NR = 40, pos = [], col = [], idx = [], c1 = new THREE.Color(0x3f7a34), c2 = new THREE.Color(0x4a3a34), c3 = new THREE.Color(0x24201f), cc = new THREE.Color();
    for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) {
      const u = j / NR, ang = i / NA * Math.PI * 2, gul = 0.5 + 0.5 * Math.sin(ang * 17 + Math.sin(ang * 5) * 2), rr = R * u * (1 + 0.1 * Math.sin(ang * 5 + 1) * u);
      let h = Hv * Math.pow(1 - u, 1.45) * (1 - 0.07 * gul * Math.sin(u * Math.PI)) * (1 + 0.04 * Math.sin(ang * 3 + 2)); if (u < 0.09) h = Hv * Math.pow(1 - 0.09, 1.45) - (0.09 - u) * Hv * 0.9;
      pos.push(cx + Math.cos(ang) * rr, y0 + h, cz + Math.sin(ang) * rr); cc.copy(u > 0.62 ? c1 : c2).lerp(u > 0.62 ? c2 : c3, u > 0.62 ? Math.min(1, (1 - u) / 0.38 * 1.4 + gul * 0.2) : 1 - u / 0.62).multiplyScalar(0.8 + 0.3 * gul); col.push(cc.r, cc.g, cc.b);
      if (j < NR && i < NA) { const q = j * (NA + 1) + i; idx.push(q, q + 1, q + NA + 1, q + 1, q + NA + 2, q + NA + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const vm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })); vm.receiveShadow = true; vm.castShadow = false; vm.frustumCulled = false; vm.name = 'island:volcano'; level.root.add(vm); }
  // lava: a few glowing threads down the upper flank, and a second, darker plume of ash
  { const lava = []; for (let k = 0; k < 5; k++) { const ang = k * 1.31 + 0.4; for (let u = 0.06; u < 0.42; u += 0.02) { const rr = R * u, h = Hv * Math.pow(1 - u, 1.45) * 0.95; lava.push([cx + Math.cos(ang + u * 0.6) * rr, y0 + h + 1.5, cz + Math.sin(ang + u * 0.6) * rr, 3.2, 3, 3.2, ang, 0xff5a10, 2.2 - u * 3]); } } litBoxes(level, lava, 'island:lava'); }
  steam(level, [[cx, top, cz, 70, 420], [cx + 20, top - 10, cz - 15, 55, 360]], { per: 7, alpha: 0.55, speed: 0.03, drift: 0.7, fog: false });
  if (false) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.5, 'rgba(240,240,244,0.35)'); gr.addColorStop(1, 'rgba(230,230,236,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c), puffs = [];
    for (let k = 0; k < 14; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.5, depthWrite: false, fog: false })); sp.userData.k = k; level.root.add(sp); puffs.push(sp); }
    level.updaters.push((dt, t) => { for (const sp of puffs) { const u = ((t || 0) * 0.02 + sp.userData.k / puffs.length) % 1, r = 50 + u * 190; sp.position.set(cx + u * 260 + Math.sin(sp.userData.k * 2.4) * 30, top + 20 + u * 330, cz + u * 90 + Math.cos(sp.userData.k * 1.7) * 30); sp.scale.set(r, r, 1); sp.material.opacity = 0.55 * Math.sin(Math.min(1, u * 5) * Math.PI / 2) * (1 - u); } });
  }
  level.islandStats = { palms: n1 + n2, banyans: n3, ferns: n4, rocks: n5, summit: Math.round(top - tr.py[0]) };
}

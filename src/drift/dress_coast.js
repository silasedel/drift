// COASTAL CLIFFS: a shore road at sunset. [td]
// [cc] Big Sur / PCH: the road is benched into the coastal hills (maps.js biome.side), the Pacific 30 m below on the left.
// The trees, scrub and grass come from the nature planting (dress.js NATURE.coast: fan and date palms, live oaks, sage scrub);
// here: the bridge, the lighthouse, rocks and sea stacks in the surf at the cliff foot, houses with palms up on the hillside,
// and the headlands of the coast further south, receding into the haze across the bay (far meshes beyond the terrain).
import * as THREE from 'three';
import { Simplex } from '../core/noise.js';
import { frame, hash, boxesMesh, instProp, glowMesh, lampHead } from './dress_kit.js';

export async function dressCoast(level, A) {
  const { tr, P, E, other, ground, tag } = frame(level), road = level.road, a = road.sStart - 140, b = road.sFinish + 230, sea = -1;
  const seaY = level.def.biome.sea ? level.def.biome.sea.level : -20.6;
  const rocks = [], stacks = [], boxes = [], glows = [], houses = [], palms = [];
  const onBridge = (s, pad = 20) => tag('bridge').some((g) => s > g.s0 - pad && s < g.s1 + pad);
  for (const g of tag('bridge')) for (let s = g.s0; s <= g.s1; s += 4) for (const sd of [-1, 1]) {
    const p = P(s, sd * (E(s) + 0.45)); boxes.push([p.x, p.y + 0.55, p.z, 0.4, 1.1, 4.1, p.h, 0xb8b0a2]);
    if (Math.round((s - g.s0) / 4) % 6 === 0) { boxes.push([p.x, p.y + 1.0, p.z, 0.9, 2.0, 0.9, p.h, 0xa8a092]); }
  }
  // lighthouse on a rock islet off the point, three quarters of the way along. [assets] The user's lighthouse model (red and white
  // tower on its own rock, 40 m) when present, with a working light: a lamp glow and a slow rotating beam pair (subtle, fogged)
  const LH = A && A.propInfo && A.propInfo('lighthouse'), lighthouses = [];
  { const s = a + (b - a) * 0.72, p = P(s, sea * (E(s) + 120)), gy = Math.max(ground(p.x, p.z, p.y), seaY - 7), y = seaY + 9;
    if (LH) {
      const yaw = p.h + Math.PI / 2, base = seaY - 2.2, lp = (LH.lights && LH.lights.positions[0]) || [0, 35.7, 0], cy = Math.cos(yaw), sy = Math.sin(yaw);
      const lx = p.x + lp[0] * cy + lp[2] * sy, lz = p.z - lp[0] * sy + lp[2] * cy, ly = base + lp[1];
      lighthouses.push([p.x, base, p.z, yaw, 1, null, s]);
      glows.push([lx, ly, lz, 0.9, 0xfff0c0, 10]); lampHead(level, lx, ly, lz, 0xfff0c0, 30, 1.2, 'lamp');
      beam(level, lx, ly, lz);
    } else {
      boxes.push([p.x + 1, (y + gy) / 2, p.z, 9, y - gy + 0.6, 8, 0.4, 0x5a5048]);
      for (let k = 0; k < 9; k++) { const an = k * 0.7, rr = 6 + hash(k * 3.1) * 8; stacks.push([p.x + 2 + Math.cos(an) * rr, seaY - 2 + hash(k * 1.7) * 3, p.z + Math.sin(an) * rr, k * 1.3, 1.6 + hash(k * 2.3) * 1.4, null, s]); }
      boxes.push([p.x, y + 11, p.z, 5.2, 22, 5.2, 0.4, 0xe8e4da], [p.x, y + 17, p.z, 5.4, 3, 5.4, 0.4, 0xa03a2c], [p.x, y + 22.6, p.z, 6.8, 0.5, 6.8, 0.4, 0x3a3a3c], [p.x, y + 24.4, p.z, 3.2, 3, 3.2, 0.4, 0x2a3034], [p.x, y + 26.4, p.z, 4.2, 0.8, 4.2, 0.4, 0xa03a2c], [p.x + 7, y + 2.2, p.z, 9, 4.4, 6, 0.4, 0xe0dcd0]);
      glows.push([p.x, y + 24.4, p.z, 1.6, 0xfff0c0, 8]); lampHead(level, p.x, y + 24.4, p.z, 0xfff0c0, 30, 1.2, 'lamp');
    }
  }
  // the surf line: rocks along the cliff foot, sea stacks and wash rocks standing off it (the sea bed drops fast here, so
  // every rock is set by the water line, not the bed)
  for (let s = Math.max(4, a), n = 0; s < Math.min(tr.length - 4, b); s += 14, n++) {
    if (onBridge(s, 6)) continue;
    const t1 = sea * (E(s) + 30 + hash(n * 4.1) * 10), p1 = P(s, t1);
    if (!other(p1.x, p1.z, t1) && ground(p1.x, p1.z, p1.y) < seaY + 1 && hash(n * 1.9) < 0.75) rocks.push([p1.x, seaY - 0.8 + hash(n * 2.2) * 0.8, p1.z, hash(n) * 6.28, 0.9 + hash(n * 6.3) * 1.6, null, s]);
    if (hash(n * 2.7) < 0.28) { const t = sea * (E(s) + 50 + hash(n * 3.3) * 150), p = P(s + hash(n * 7) * 10, t); if (!other(p.x, p.z, t) && ground(p.x, p.z, p.y) < seaY - 1) stacks.push([p.x, seaY - 3 + hash(n * 5.5) * 2, p.z, hash(n * 9) * 6.28, 1.8 + hash(n * 6.1) * 2.6, null, s]); }
  }
  // bridge: piers down into the water and stepped arch ribs between them, both sides
  for (const g of tag('bridge')) for (let s = g.s0 + 12; s < g.s1 - 6; s += 24) for (const sd of [-1, 1]) {
    const p = P(s, sd * (E(s) + 0.6)), gy = Math.max(seaY - 4, Math.min(p.y - 8, ground(p.x, p.z, p.y) - 1.5)); boxes.push([p.x, (p.y + gy) / 2, p.z, 2.6, p.y - gy, 3.4, p.h, 0xa39b8c]);
    if (sd > 0) { const c = P(s, 0); boxes.push([c.x, p.y - 0.95, c.z, (E(s) + 1.2) * 2, 1.1, 24.2, p.h, 0xaaa294], [c.x, p.y - 2.4, c.z, (E(s) + 0.6) * 2, 1.8, 2.6, p.h, 0x9c9486]); }   // deck slab and cross beam: the road is a ribbon with nothing under it here
    for (let k = 1; k <= 5; k++) for (const dir of [-1, 1]) { const q = P(s + dir * k * 2, sd * (E(s) + 0.6)); boxes.push([q.x, p.y - 0.9 - (5 - k) * 0.55, q.z, 1.6, 0.9 + (5 - k) * 1.1, 2.05, p.h, 0xb0a898]); }
  }
  // houses up on the hillside, each on a levelled pad with a retaining wall, facing the sea, fan palms round them
  const L = road.sFinish - road.sStart;
  for (const [f, tt, k] of [[0.252, 30, 0], [0.31, 62, 1], [0.52, 50, 2], [0.66, 70, 3], [0.86, 48, 4]]) {
    const s = road.sStart + L * f; if (onBridge(s, 40)) continue;
    const t = E(s) + tt, p = P(s, t); if (other(p.x, p.z, t, 12)) continue;
    const yaw = Math.PI / 2 - p.h + (hash(k * 3.3) - 0.5) * 0.4, cs = Math.cos(yaw), sn = Math.sin(yaw);
    let lo = 1e9, hi = -1e9; for (const [dx, dz] of [[-5, -4], [5, -4], [-5, 4], [5, 4], [0, 0]]) { const gx = p.x + dx * cs + dz * sn, gz = p.z - dx * sn + dz * cs, gy = ground(gx, gz, p.y); lo = Math.min(lo, gy); hi = Math.max(hi, gy); }
    const y = lo + (hi - lo) * 0.45; houses.push([p.x, y - 0.05, p.z, yaw, 1, null, s]);
    boxes.push([p.x, (y + lo - 2) / 2, p.z, 11.5, y - lo + 2.2, 9.5, yaw, 0xc8bca6]);   // pad and retaining wall: the downhill side shows a stucco wall, the uphill side is buried
    for (let j = 0; j < 3; j++) { const an = yaw + 0.9 + j * 1.7 + hash(k * 5 + j), rr = 8 + hash(k * 7 + j) * 5, x = p.x + Math.sin(an) * rr, z = p.z + Math.cos(an) * rr; palms.push([x, ground(x, z, p.y) - 0.2, z, hash(k + j) * 6.28, 0.8 + hash(k * 2 + j) * 0.35, null, s]); }
  }
  // palms along the road: Mexican fan palms in ones, twos and threes on the shelf at the cliff edge and up
  // the cut bank, the PCH look; never on the bridge or over another leg
  for (let s = Math.max(30, a + 40), n = 0; s < Math.min(tr.length - 30, b - 40); s += 46 + hash(n * 3.1) * 70, n++) {
    if (onBridge(s, 14) || hash(n * 1.37) < 0.18) continue;
    const side = hash(n * 2.71) < 0.45 ? sea : -sea, k = 1 + Math.floor(hash(n * 5.9) * 2.6);
    for (let j = 0; j < k; j++) {
      const ss = s + j * (5 + hash(n * 7 + j) * 6), t = side * (E(ss) + (side === sea ? 1.9 + hash(n + j * 3) * 1.4 : 4.5 + hash(n + j * 5) * 9)), p = P(ss, t);
      if (other(p.x, p.z, t)) continue;
      const gy = ground(p.x, p.z, p.y); if (gy < p.y - 3) continue;   // the cliff edge has crumbled here: no palm
      palms.push([p.x, gy - 0.3, p.z, hash(n * 11 + j) * 6.28, 0.72 + hash(n * 13 + j) * 0.42, null, ss]);
    }
  }
  // two tall fan palms on the cliff edge just past the 20 % mark (the mockup's foreground palm) and a pair up the bank
  for (const [f, tt, sc] of [[0.205, -1, 0.72], [0.214, -1, 0.62], [0.228, 1, 0.9], [0.231, 1, 0.75]]) {
    const ss = road.sStart + L * f, t = tt * (E(ss) + (tt < 0 ? 2.4 : 7)), p = P(ss, t); if (other(p.x, p.z, t)) continue;
    palms.push([p.x, ground(p.x, p.z, p.y) - 0.3, p.z, f * 40, sc, null, ss]);
  }
  // coastal sage scrub: drifts of grey-green and olive mounds up the bank above the road (thinning with height), a low hedge
  // of it along the cliff edge on the sea side (its tops show over the rail, as on Highway 1)
  const shrubs = [], SH = [0xc0d088, 0xa8bc74, 0xd4d090, 0x9cb06c, 0xdcc890, 0xb4c47c];
  for (let s = Math.max(10, a + 20), n = 0; s < Math.min(tr.length - 10, b - 20); s += 3.2, n++) {
    if (onBridge(s, 4)) continue;
    for (let k = 0; k < 7; k++) {
      const land = k > 0, u = hash(n * 7.3 + k * 1.9), off = land ? 2.2 + Math.pow(u, 1.35) * 55 : 0.4 + u * 2.4;
      const drift = Math.sin(s * 0.045 + k * 1.3 + Math.sin(s * 0.013) * 3) * 0.5 + 0.5;   // drifts and gaps, not an even carpet
      if (land && hash(n * 3.1 + k * 7.7) > 0.25 + 0.65 * drift) continue;
      if (!land && hash(n * 5.3) > 0.55) continue;
      const ss = s + (hash(n + k * 13) - 0.5) * 3.2, t = (land ? -sea : sea) * (E(ss) + off), p = P(ss, t);
      if (other(p.x, p.z, t)) continue;
      const gy = ground(p.x, p.z, p.y); if (gy < p.y - 2.5 && !land) continue; if (gy < seaY + 1) continue;
      const sc = land ? 0.9 + hash(n * 11 + k) * 1.4 : 0.8 + hash(n * 11 + k) * 0.7;
      shrubs.push([p.x, gy - 0.18 * sc, p.z, hash(n * 17 + k) * 6.28, sc, SH[Math.floor(hash(n * 19 + k) * SH.length)], ss]);
    }
  }
  boxesMesh(level, boxes, { name: 'coast:concrete', roughness: 0.85 }); glowMesh(level, glows);
  const n3 = await instProp(level, A, 'boulder_moss', rocks, { chunk: 260, far: 700 })
    + await instProp(level, A, 'boulder_moss', stacks, { chunk: 400, far: 1600 });
  const nH = await instProp(level, A, 'house_coast', houses, { chunk: 500, far: 1400 });
  await instProp(level, A, 'lighthouse', lighthouses, { chunk: 5000, far: 6000 });
  const nS = await instProp(level, A, 'bush', shrubs, { chunk: 90, far: 300 });
  // [assets] the fan palms are the HD Mexican fan palms (user downloads) at fuller crowns: tall Malibu robusta and the shorter one,
  // mixed per palm (same layout and heights as the old palm_fan: 19.5 m and 14 m models scaled to its 17 m)
  const pT = [], pS = []; palms.forEach((r, i) => { if (hash(i * 3.17 + 0.5) < 0.62) { r[4] *= 0.87; pT.push(r); } else { r[4] *= 1.2; pS.push(r); } });
  const nP = await instProp(level, A, 'palm_mex_tall', pT, { chunk: 300, far: 1200 }) + await instProp(level, A, 'palm_mex', pS, { chunk: 300, far: 1200 });
  headlands(level, seaY);
  level.coastStats = { rocks: n3, houses: nH, palms: nP, shrubs: nS, boxes: boxes.length };
}

// [cc] The coast to the south: four headlands across the bay, each a long ridge running inland from a cliffed point, further and
// further out to sea with distance. They stand beyond the baked terrain (whose far edge falls into the sea, maps.js side.edge),
// so the haze turns them blue-violet the way the mockup's do. One draw call, a few thousand triangles.
function headlands(level, seaY) {
  const tr = level.track, T = level.terrain, r = level.road, s0 = r.sStart + (r.sFinish - r.sStart) * 0.2;
  const vx = tr.x(s0), vz = tr.z(s0), up = level.def.biome.side ? level.def.biome.side.up : [-0.83, -0.55];
  const ul = Math.hypot(up[0], up[1]), ux = up[0] / ul, uz = up[1] / ul;
  const nz = new Simplex(77), NU = 56, NV = 22, pos = [], col = [], idx = [];
  const inTerrain = (x, z) => T && x > T.ox + 60 && x < T.ox + T.sx - 60 && z > T.oz + 60 && z < T.oz + T.sz - 60;
  const C0 = new THREE.Color(0x8a7a4e), C1 = new THREE.Color(0x5c5a3a), C2 = new THREE.Color(0x6e6254);
  // [bearing from the 20 % point (deg, world: 0 = +z), distance (m), height, length inland, width]: ahead and a little right of the road there
  for (const [az, d, H, Lh, Wd] of [[-30, 3000, 150, 2600, 800], [-21, 4300, 210, 3200, 1000], [-13, 5900, 260, 3800, 1300], [-6, 8000, 320, 4600, 1600]]) {
    const a = THREE.MathUtils.degToRad(az);
    const tx = vx + Math.sin(a) * d, tz = vz + Math.cos(a) * d;   // the seaward tip
    if (inTerrain(tx, tz)) continue;
    const base = pos.length / 3, px = -uz, pz = ux;   // across the ridge
    for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
      const u = i / NU, v = j / NV * 2 - 1, w = Wd * (0.35 + 0.65 * Math.sqrt(u)) * (1 + 0.25 * nz.noise2(u * 3 + d, 7.1));
      let x = tx + ux * u * Lh + px * v * w * 0.5, z = tz + uz * u * Lh + pz * v * w * 0.5;
      const cliff = THREE.MathUtils.smoothstep(u, 0.0, 0.07), ridge = Math.pow(Math.max(0, 1 - Math.abs(v) ** 1.7), 0.8);
      const n1 = nz.noise2(x * 0.0016, z * 0.0016), n2 = nz.noise2(x * 0.006 + 3, z * 0.006);
      let h = H * cliff * ridge * (0.72 + 0.28 * Math.min(1, u * 2.5)) * (1 + 0.28 * n1) + n2 * 14 * cliff * ridge;
      const y = Math.abs(v) > 0.98 || u === 0 ? seaY - 40 : seaY - 4 + h;
      if (inTerrain(x, z)) { x = tx; z = tz; }
      pos.push(x, y, z);
      const c = C0.clone().lerp(C1, THREE.MathUtils.clamp(0.5 + n2, 0, 1)).lerp(C2, 1 - cliff);
      col.push(c.r, c.g, c.b);
      if (i < NU && j < NV) { const q = base + i * (NV + 1) + j; idx.push(q, q + 1, q + NV + 1, q + 1, q + NV + 2, q + NV + 1); }
    }
  }
  if (!pos.length) return;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide }));
  m.name = 'coast:headlands'; m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; level.root.add(m);
}

// [assets] the lighthouse's working light: two opposed, slowly sweeping beams (additive cones fading along their length, fogged),
// one turn every ~10 s. Subtle at golden hour: they show against the darker sea and sky away from the sun.
function beam(level, x, y, z) {
  if (typeof document === 'undefined') return;
  const L = 260, g = new THREE.ConeGeometry(9, L, 20, 1, true).translate(0, -L / 2, 0).rotateZ(Math.PI / 2);   // apex at the lamp, opening along +x
  const pos = g.attributes.position, fade = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) fade[i] = 1 - Math.min(1, pos.getX(i) / L);
  g.setAttribute('aFade', new THREE.BufferAttribute(fade, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(1.0, 0.93, 0.75) }, uK: { value: 0.11 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: 'attribute float aFade; varying float vF; void main(){ vF = aFade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uCol; uniform float uK; varying float vF; void main(){ gl_FragColor = vec4(uCol * uK * vF * vF, 1.0); }',
  });
  const grp = new THREE.Group(); grp.position.set(x, y, z); grp.name = 'coast:beam';
  for (const r of [0, Math.PI]) { const m = new THREE.Mesh(g, mat); m.rotation.y = r; m.frustumCulled = false; m.renderOrder = 5; grp.add(m); }
  level.root.add(grp);
  level.updaters.push((dt, t) => { grp.rotation.y = (t || 0) * 0.63; });
}

// SAKURA PASS: a touge cut into the side of a mountain at sunset, with light snow falling. [td] [sak]
// The terrain (terrain.js TG_SIDE) benches the road into the slope; this file dresses it: two bored tunnels (weathered concrete
// portals, painted lower walls, shotcrete arch, sodium lamp rows, gutters, cable trays, jet fans), the torii and stone lanterns,
// the gorge bridge, low curbs and delineators where the edge is open, curve mirrors on the blind hairpins, a fishing town on
// the coastal plain far below, the distant ranges across the bay and inland (snow on the high peaks), and falling snow.
import * as THREE from 'three';
import { frame, hash, boxesMesh, instProp, glowMesh, lampHead, lampPool } from './dress_kit.js';

const UP = new THREE.Vector3(0, 1, 0);

export async function dressSakura(level, A) {
  const { tr, P, E, ground, tag } = frame(level), road = level.road;
  const lanterns = [], boxes = [], glows = [], gates = [];
  // ---------------------------------------------------------------- torii straight: the gate and stone lanterns
  for (const g of tag('torii')) { const s = (g.s0 + g.s1) / 2, p = P(s, 0); gates.push([p.x, p.y - 0.1, p.z, p.h - Math.PI / 2, (E(s) * 2 + 2.6) / 7.0, null, s]);
    for (let q = g.s0 + 10; q < g.s1 - 5; q += 22) for (const sd of [-1, 1]) { const l = P(q, sd * (E(q) + 1.3)); lanterns.push([l.x, ground(l.x, l.z, l.y), l.z, l.h, 1.4, null, q]); glows.push([l.x, l.y + 2.0, l.z, 0.22, 0xffb060, 5]); lampHead(level, l.x, l.y + 2.0, l.z, 0xffb060, 4, 0.3, 'lamp'); } }
  // ---------------------------------------------------------------- the gorge bridge: vermilion parapets on the barrier line, piers, deck
  for (const g of tag('bridge')) for (let s = g.s0; s <= g.s1; s += 4) for (const sd of [-1, 1]) {
    const p = P(s, sd * (E(s) + 0.2)); boxes.push([p.x, p.y + 0.55, p.z, 0.35, 1.1, 4.1, p.h, 0xa03a2c]);
    if (Math.round((s - g.s0) / 4) % 5 === 0) boxes.push([p.x, p.y + 0.65, p.z, 0.6, 1.3, 0.6, p.h, 0x8a2a20]);
    if (Math.round((s - g.s0) / 4) % 5 === 2) { const gy = Math.min(p.y - 8, ground(p.x, p.z, p.y) - 1.5); boxes.push([p.x, (p.y + gy) / 2 - 0.6, p.z, 2.2, p.y - gy, 2.8, p.h, 0x8a857a]); if (sd > 0) { const c = P(s, 0); boxes.push([c.x, p.y - 1.05, c.z, (E(s) + 0.9) * 2, 1.1, 20.2, p.h, 0x8a857a], [c.x, p.y - 2.4, c.z, (E(s) + 0.3) * 2, 1.6, 2.4, p.h, 0x7d786e]); } }
  }
  boxesMesh(level, boxes, { name: 'sakura:bridge', roughness: 0.85 }); glowMesh(level, glows);
  const n3 = await instProp(level, A, 'torii', gates, { solid: true }), n4 = await instProp(level, A, 'stone_lantern', lanterns, { solid: true });
  for (const g of gates) { const half = g[4] * 3.6; for (const sd of [-1, 1]) level.solids.push({ x: g[0] - Math.cos(g[3] + Math.PI / 2) * sd * half, z: g[2] + Math.sin(g[3] + Math.PI / 2) * sd * half, r: 0.6 }); }

  const tunnels = await buildTunnels(level, A);
  const edges = await buildEdges(level, A);
  const mirrors = buildMirrors(level);
  const town = buildTown(level);
  buildRanges(level);
  // [atmo] the falling snow is now src/drift/fx/snowfall.js (driftfx MAPFX.sakura 'light'); buildSnow is kept for reference
  level.sakuraStats = { torii: n3, lanterns: n4, tunnels, edges, mirrors, town };
}

// ---------------------------------------------------------------- helpers
async function texMat(A, name, tile, o = {}) {
  const s = await A.loadTexSet(name, { repeat: 1 / tile });
  const m = new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.armMap, aoMap: s.armMap, roughness: o.roughness ?? 1, metalness: 0, color: new THREE.Color(o.color ?? 0xffffff), side: o.side ?? THREE.FrontSide });
  m.normalScale.setScalar(o.normal ?? 1); m.name = 'sak:' + name; return m;
}
// a profile [[t, y], ...] (t right of the centre line, y above the road) swept along s = list; uv in metres (u along, v across)
function sweep(tr, list, profile, yOf = (s) => tr.y(s)) {
  const pos = [], uv = [], idx = [], np = profile.length; let run = [0];
  for (let k = 1; k < np; k++) run.push(run[k - 1] + Math.hypot(profile[k][0] - profile[k - 1][0], profile[k][1] - profile[k - 1][1]));
  for (let r = 0; r < list.length; r++) {
    const s = list[r], h = tr.heading(s), cx = tr.x(s), cz = tr.z(s), y0 = yOf(s), rx = -Math.cos(h), rz = Math.sin(h);
    for (let k = 0; k < np; k++) { const [t, y] = profile[k]; pos.push(cx + rx * t, y0 + y, cz + rz * t); uv.push(s, run[k]); }
    if (r) for (let k = 0; k < np - 1; k++) { const a = (r - 1) * np + k, b = a + 1, c = a + np, d = c + 1; idx.push(a, c, b, b, c, d); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const merge = (runs) => { const out = []; for (const g of runs) { const p = out[out.length - 1]; if (p && g.s0 <= p.s1 + 1) p.s1 = g.s1; else out.push({ s0: g.s0, s1: g.s1 }); } return out; };

// ---------------------------------------------------------------- tunnels
// Bored through the spur the terrain raises over every 'tunnel' section (track channel bore = 1: vertical trench walls the
// width of the shell). Cross-section: raised inspection walkways with a gutter grate at their foot, painted wall panels to
// 2.8 m, a shotcrete arch to 7.1 m, sodium lamps in two rows on the arch shoulders, a cable tray on the left wall, jet fans
// in pairs under the crown. Each portal: a headwall of weathered, rain-streaked concrete with a projecting collar, wing walls
// down the cut, and a cap of forest floor over the trench between the portals.
async function buildTunnels(level, A) {
  const { tr, P, E, ground } = frame(level), runs = merge((tr.tags || []).filter((g) => g.tag === 'tunnel')); if (!runs.length) return 0;
  const root = new THREE.Group(); root.name = 'sakura:tunnels'; level.root.add(root);
  const [mPanel, mArch, mWalk, mPortal, mCap] = await Promise.all([
    texMat(A, 'concrete_wall', 3, { color: 0xd8d4c8, side: THREE.DoubleSide }), texMat(A, 'shotcrete', 2.5, { color: 0x9c9890, side: THREE.DoubleSide, normal: 1.4 }),
    texMat(A, 'concrete', 3, { color: 0xb8b4aa }), texMat(A, 'concrete_streak', 7, { color: 0xe4e0d8, normal: 1.2 }), texMat(A, 'forest_floor', 3, { color: 0xb0a890, side: THREE.DoubleSide })]);
  const grate = new THREE.MeshStandardMaterial({ color: 0x2a2b2c, roughness: 0.6, metalness: 0.6 }), steel = new THREE.MeshStandardMaterial({ color: 0x9a9da0, roughness: 0.45, metalness: 0.75 });
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa040).multiplyScalar(4), toneMapped: false });
  const add = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; root.add(o); return o; };
  const lamps = [], fans = [], spots = [];
  let n = 0;
  for (const R of runs) {
    n++;
    const list = []; for (let s = R.s0; s < R.s1; s += 2) list.push(s); list.push(R.s1);
    const hw = (s) => E(s) + 0.6, rw = (s) => tr.val('rw', s), RV = 4.3, WALL = 2.8;
    const half = hw((R.s0 + R.s1) / 2), r0 = rw((R.s0 + R.s1) / 2);
    // walkways and gutters (both sides), wall panels, the arch
    for (const sd of [-1, 1]) {
      const walk = [[sd * (r0 + 0.05), 0.0], [sd * (r0 + 0.05), 0.28], [sd * (half - 0.02), 0.28]];
      add(sweep(tr, list, sd < 0 ? walk.slice().reverse() : walk), mWalk);
      add(sweep(tr, list, [[sd * (r0 - 0.32), 0.012], [sd * (r0 + 0.04), 0.012]]), grate, false);
      add(sweep(tr, list, [[sd * half, 0.28], [sd * half, WALL]]), mPanel);
    }
    const arch = []; for (let k = 0; k <= 18; k++) { const a = Math.PI * k / 18; arch.push([-half * Math.cos(a), WALL + RV * Math.sin(a)]); }
    add(sweep(tr, list, arch), mArch);
    // outer shell: closes the space between the lining and the trench walls so no light leaks in at the shoulders
    add(sweep(tr, list, [[-half - 1.4, -0.3], [-half - 1.4, WALL + RV + 1.2], [half + 1.4, WALL + RV + 1.2], [half + 1.4, -0.3]]), mArch);
    // cable tray on the left wall
    add(sweep(tr, list, [[-half + 0.02, 3.25], [-half + 0.42, 3.25], [-half + 0.42, 3.4]]), steel, false);
    for (let s = R.s0 + 3; s < R.s1 - 2; s += 6) {
      const lit = (k) => { const a = Math.PI * k, p = P(s, -half * Math.cos(a) * 0.97); return [p.x, tr.y(s) + WALL + RV * Math.sin(a) * 0.97 - 0.05, p.z]; };
      for (const k of [0.22, 0.78]) { const [x, y, z] = lit(k); lamps.push([x, y, z, tr.heading(s), k < 0.5 ? -0.75 : 0.75]); }
      if (Math.round((s - R.s0 - 3) / 6) % 4 === 1) { const p = P(s, 0); spots.push(new THREE.Vector3(p.x, tr.y(s) + 5.4, p.z)); lampHead(level, p.x, tr.y(s) + 6.4, p.z, 0xffa040, 2.2, 0.35, 'lamp'); }
    }
    for (let s = R.s0 + 40; s < R.s1 - 30; s += 110) for (const t of [-2.1, 2.1]) { const p = P(s, t); fans.push([p.x, tr.y(s) + WALL + RV - 1.25, p.z, tr.heading(s)]); }
    // trench cap: forest floor from the hill on one side to the hill on the other, tucked under the terrain at both edges
    const edge = r0 + 7.6, capY = (s) => tr.y(s);
    const cap = []; for (let k = 0; k <= 8; k++) cap.push([-edge + (2 * edge) * k / 8, 0]);
    const cg = sweep(tr, list, cap, capY), cp = cg.attributes.position;
    for (let r = 0; r < list.length; r++) {
      const s = list[r], L = P(s, -edge), Rr = P(s, edge), yl = ground(L.x, L.z, tr.y(s)) - 0.6, yr = ground(Rr.x, Rr.z, tr.y(s)) - 0.6, top = Math.max(tr.y(s) + WALL + RV + 1.6, (yl + yr) / 2 + 0.8);
      for (let k = 0; k <= 8; k++) { const u = k / 8, y = yl + (yr - yl) * u, bulge = Math.min(1, Math.sin(Math.PI * u) * 1.6); cp.setY(r * 9 + k, Math.max(y, y + (top - y) * bulge)); }
    }
    cp.needsUpdate = true; cg.computeVertexNormals(); add(cg, mCap, false);
    // portals
    for (const [s, dir] of [[R.s0, -1], [R.s1, 1]]) {
      const p = P(s, 0), y = tr.y(s), h = tr.heading(s), Wd = half + 9, Ht = WALL + RV + 6.5, sh = new THREE.Shape();
      sh.moveTo(-Wd, -1.6); sh.lineTo(Wd, -1.6); sh.lineTo(Wd, Ht); sh.lineTo(-Wd, Ht); sh.lineTo(-Wd, -1.6);
      const hole = new THREE.Path(); hole.moveTo(half, -1.45); hole.lineTo(half, WALL); for (let k = 1; k <= 24; k++) { const a = Math.PI * k / 24; hole.lineTo(half * Math.cos(a), WALL + RV * Math.sin(a)); } hole.lineTo(-half, -1.45); hole.lineTo(half, -1.45); sh.holes.push(hole);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 1.4, bevelEnabled: false, curveSegments: 1 });
      const col = new THREE.Shape(); col.moveTo(half + 1.1, 0); col.lineTo(half + 1.1, WALL); for (let k = 0; k <= 24; k++) { const a = Math.PI * k / 24; col.lineTo((half + 1.1) * Math.cos(a), WALL + (RV + 1.1) * Math.sin(a)); } col.lineTo(-half - 1.1, 0); col.lineTo(-half, 0); col.lineTo(-half, WALL);
      for (let k = 24; k >= 0; k--) { const a = Math.PI * k / 24; col.lineTo(half * Math.cos(a), WALL + RV * Math.sin(a)); } col.lineTo(half, 0); col.lineTo(half + 1.1, 0);
      const cgeo = new THREE.ExtrudeGeometry(col, { depth: 1.0, bevelEnabled: false, curveSegments: 1 });
      for (const [geo, out] of [[g, 0.2], [cgeo, 1.15]]) {
        const m = add(geo, mPortal); m.position.set(p.x + Math.sin(h) * dir * out, y, p.z + Math.cos(h) * dir * out); m.rotation.y = h + (dir > 0 ? Math.PI : 0); m.updateMatrixWorld();
      }
      // a cornice along the top and wing walls angled back into the cut
      const top = new THREE.Mesh(new THREE.BoxGeometry(Wd * 2 + 0.6, 0.6, 2.0), mPortal); top.position.set(p.x + Math.sin(h) * dir * 0.6, y + Ht + 0.3, p.z + Math.cos(h) * dir * 0.6); top.rotation.y = h; top.castShadow = true; root.add(top);
      for (const sd of [-1, 1]) {
        const wl = 9, ww = new THREE.Mesh(new THREE.BoxGeometry(0.9, Ht * 0.7, wl), mPortal), q = P(s + dir * wl * 0.45, sd * (Wd - 1.0 + wl * 0.18));
        ww.position.set(q.x, y + Ht * 0.35 - 1.2, q.z); ww.rotation.y = h - sd * dir * 0.38; ww.castShadow = true; ww.receiveShadow = true; root.add(ww);
      }
    }
    // collisions: the walkway kerb is the wall (the road's barriers are invisible here)
  }
  // sodium lamp fittings (instanced boxes, unlit), jet fans (instanced cylinders), and a few real lights following the camera
  const lg = new THREE.BoxGeometry(0.34, 0.12, 1.3), li = new THREE.InstancedMesh(lg, lampMat, lamps.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E2 = new THREE.Euler();
  lamps.forEach((l, i) => { E2.set(0, l[3], l[4], 'YXZ'); Q.setFromEuler(E2); M.compose(new THREE.Vector3(l[0], l[1], l[2]), Q, new THREE.Vector3(1, 1, 1)); li.setMatrixAt(i, M); });
  li.frustumCulled = false; li.name = 'sakura:tunnel-lamps'; root.add(li);
  if (fans.length) {
    const fg = new THREE.CylinderGeometry(0.62, 0.62, 4.2, 18, 1, false); fg.rotateX(Math.PI / 2);
    const fi = new THREE.InstancedMesh(fg, steel, fans.length); fans.forEach((f, i) => { M.compose(new THREE.Vector3(f[0], f[1], f[2]), Q.setFromAxisAngle(UP, f[3]), new THREE.Vector3(1, 1, 1)); fi.setMatrixAt(i, M); });
    fi.castShadow = false; fi.receiveShadow = true; fi.frustumCulled = false; root.add(fi);
  }
  lampPool(level, spots, 0xffa040, 320, 4, 30, 120, 200);
  return runs.length;
}

// ---------------------------------------------------------------- open edges and roadside furniture
// Where the road has no barrier on the drop side: a low concrete curb on the edge with a white delineator (round amber
// reflector) every 20 m. The road's own marker posts already stand on both sides.
async function buildEdges(level, A) {
  const { tr } = frame(level), road = level.road; if (!road.railOpen) return 0;
  const mCurb = await texMat(A, 'concrete', 2.5, { color: 0xc8c4ba, side: THREE.DoubleSide });
  const pos = [], uv = [], idx = [], n = road.n;
  const prof = (rw, sd) => [[sd * (rw + 0.25), 0.0], [sd * (rw + 0.25), 0.16], [sd * (rw + 0.55), 0.18], [sd * (rw + 0.62), -0.5]];
  let count = 0;
  for (let sd = 0; sd < 2; sd++) {
    const side = sd ? 1 : -1, open = road.railOpen[sd]; let prev = -1;
    for (let i = road.iMin + 1; i < road.iMax - 1; i++) {
      const s = i * tr.ds, fall = (() => { const h = tr.heading(s), t = side * (road.rw[i] + 3.5); return tr.y(s) - level.terrain.height(tr.x(s) - Math.cos(h) * t, tr.z(s) + Math.sin(h) * t); })();
      if (!open[i] || fall < 1.2) { prev = -1; continue; }
      const h = tr.heading(s), cx = tr.x(s), cz = tr.z(s), y0 = tr.y(s) + road.lift[i] - 0.02, rx = -Math.cos(h), rz = Math.sin(h), base = pos.length / 3, P = prof(road.rw[i], side);
      let run = 0; P.forEach(([t, y], k) => { if (k) run += Math.hypot(t - P[k - 1][0], y - P[k - 1][1]); pos.push(cx + rx * t, y0 + y - t * Math.tan(road.bank[i]), cz + rz * t); uv.push(s / 2.5, run / 2.5); });
      if (prev >= 0) for (let k = 0; k < 3; k++) { const a = prev + k, b = a + 1, c = base + k, d = c + 1; if (side > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
      prev = base; count++;
    }
  }
  if (idx.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mCurb); m.receiveShadow = true; m.castShadow = true; m.name = 'sakura:edge-curb'; level.root.add(m);
  }
  return count;
}

// curve mirrors (カーブミラー) on the inside of the blind hairpins: orange pole, round convex mirror with an orange rim
function buildMirrors(level) {
  const { tr, P, E, ground } = frame(level), road = level.road, list = [];
  for (const c of road.corners || []) {
    if (c.angle < 2.2) continue;
    const s = c.sApex, inside = c.dir === 'L' ? -1 : 1, p = P(s, inside * (E(s) + 0.8)), toward = tr.heading(c.i0 * tr.ds) + Math.PI;
    list.push([p.x, ground(p.x, p.z, p.y), p.z, toward]);
    level.solids.push({ x: p.x, z: p.z, r: 0.12 });
  }
  if (!list.length) return 0;
  const pole = new THREE.CylinderGeometry(0.05, 0.05, 3.2, 10); pole.translate(0, 1.6, 0);
  const rim = new THREE.TorusGeometry(0.42, 0.05, 8, 28); rim.translate(0, 3.25, 0.12);
  const face = new THREE.SphereGeometry(0.42, 20, 10, 0, Math.PI * 2, 0, 0.5); face.rotateX(Math.PI / 2); face.scale(1, 1, 0.35); face.translate(0, 3.25, 0.1);
  const orange = new THREE.MeshStandardMaterial({ color: 0xe0601c, roughness: 0.5, metalness: 0.1 }), glass = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.04, metalness: 1.0, envMapIntensity: 1.4 });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion();
  for (const [g, m] of [[pole, orange], [rim, orange], [face, glass]]) {
    const im = new THREE.InstancedMesh(g, m, list.length); list.forEach((l, i) => { M.compose(new THREE.Vector3(l[0], l[1], l[2]), Q.setFromAxisAngle(UP, l[3]), new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, M); });
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'sakura:mirrors'; level.root.add(im);
  }
  return list.length;
}

// ---------------------------------------------------------------- the town on the coastal plain far below
// Two-storey houses with dark tiled hip roofs, a few larger blocks, scattered where the ground is the flat plain just above
// the sea and well away from the road; some windows lit (it is dusk).
function buildTown(level) {
  const T = level.terrain, tr = level.track, sea = (level.def.biome.sea || {}).level ?? -1e9; if (!T || sea < -1e8) return 0;
  const pr = {}, houses = [], lit = [];
  for (let k = 0; k < 9000 && houses.length < 700; k++) {
    const x = T.ox + 60 + hash(k * 1.7 + 0.3) * (T.sx - 120), z = T.oz + 60 + hash(k * 2.9 + 7.1) * (T.sz - 120), y = T.height(x, z);
    if (y < sea + 0.6 || y > sea + 9) continue;
    const g = Math.abs(T.height(x + 6, z) - T.height(x - 6, z)) + Math.abs(T.height(x, z + 6) - T.height(x, z - 6)); if (g > 1.6) continue;
    const cl = Math.sin(x * 0.004 + 1.3) * Math.sin(z * 0.0047 + 0.4) + Math.sin(x * 0.011 - z * 0.009) * 0.4; if (cl < 0.15 && hash(k * 9.1) > 0.12) continue;   // clustered villages, a few farmhouses between
    if (tr.project(x, z, -1, pr).d < 160) continue;
    const big = hash(k * 4.3) < 0.08, w = big ? 14 + hash(k) * 10 : 7 + hash(k * 3) * 4, d = big ? 10 + hash(k * 5) * 6 : 6 + hash(k * 7) * 3, hgt = big ? 9 + hash(k * 11) * 8 : 5.6, yaw = Math.round(hash(k * 13) * 4) * Math.PI / 2 + Math.sin(x * 0.003) * 0.4;
    houses.push([x, y, z, w, hgt, d, yaw, big]);
    if (hash(k * 17) < 0.45) lit.push([x + Math.cos(yaw) * (w * 0.3), y + 1.6 + hash(k * 19) * 2, z - Math.sin(yaw) * (w * 0.3)]);
  }
  if (!houses.length) return 0;
  const walls = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 }), roofs = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.15 });
  const body = new THREE.BoxGeometry(1, 1, 1); body.translate(0, 0.5, 0);
  const roof = new THREE.ConeGeometry(0.72, 0.5, 4, 1); roof.rotateY(Math.PI / 4); roof.translate(0, 0.25, 0);
  const bi = new THREE.InstancedMesh(body, walls, houses.length), ri = new THREE.InstancedMesh(roof, roofs, houses.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), C = new THREE.Color(), V = new THREE.Vector3(), S = new THREE.Vector3();
  const wallCols = [0xe8e2d6, 0xd9d2c2, 0xcfc8ba, 0xbfb6a6, 0x9c948a, 0xe2ddd4], roofCols = [0x3a3e46, 0x2e3238, 0x4a4e56, 0x5c4438, 0x34414e];
  houses.forEach((h, i) => {
    Q.setFromAxisAngle(UP, h[6]);
    M.compose(V.set(h[0], h[1] - 0.6, h[2]), Q, S.set(h[3], h[4] + 0.6, h[5])); bi.setMatrixAt(i, M); bi.setColorAt(i, C.set(wallCols[i % wallCols.length]));
    M.compose(V.set(h[0], h[1] + h[4], h[2]), Q, S.set(h[3] * 1.12, h[7] ? 2.2 : 2.6, h[5] * 1.12)); ri.setMatrixAt(i, M); ri.setColorAt(i, C.set(roofCols[(i * 7) % roofCols.length]));
  });
  for (const im of [bi, ri]) { im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false; im.name = 'sakura:town'; level.root.add(im); }
  if (lit.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lit.flat(), 3));
    const m = new THREE.PointsMaterial({ color: new THREE.Color(0xffc070).multiplyScalar(3), size: 1.6, sizeAttenuation: true, toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.name = 'sakura:town-lights'; level.root.add(pts);
  }
  return houses.length;
}

// ---------------------------------------------------------------- distant ranges
// A ring of land beyond the baked terrain: across the bay low wooded hills and headlands 6-14 km out, inland (up the slope's
// side) the main range 12-26 km away with snow on the peaks above ~1500 m. Real scale; the haze does the layering.
function buildRanges(level) {
  const T = level.terrain, tr = level.track, def = level.def, sea = (def.biome.sea || {}).level ?? (tr.bounds.minY - 200), up = (def.biome.side || {}).up || [0, -1];
  const cx = T.ox + T.sx / 2, cz = T.oz + T.sz / 2, aUp = Math.atan2(up[1], up[0]);
  const NA = 480, radii = []; for (let r = 4200; r < 34000; r *= 1.05) radii.push(r); radii.push(34000);
  const NR = radii.length, pos = new Float32Array(NA * NR * 3), col = new Float32Array(NA * NR * 3), idx = [];
  const n2 = (x, z) => Math.sin(x * 1.7 + Math.sin(z * 1.3)) * 0.5 + Math.sin(z * 2.3 - x * 0.7 + 1.1) * 0.3 + Math.sin(x * 4.1 + z * 3.7) * 0.15 + Math.sin(x * 8.3 - z * 7.9 + 2.0) * 0.07;
  const ridge = (x, z) => { let a = 0, b = 1, f = 1; for (let o = 0; o < 4; o++) { const v = 1 - Math.abs(Math.sin(x * f * 1.13 + Math.sin(z * f * 0.71 + o)) * Math.cos(z * f * 0.97 - o * 1.7)); a += b * v * v; b *= 0.5; f *= 2.05; } return a / 1.97; };
  const forest = new THREE.Color(0x2f3c2c), forest2 = new THREE.Color(0x3d4632), rock = new THREE.Color(0x6a6660), snow = new THREE.Color(0xe8ecf2), shore = new THREE.Color(0x5a5844), c = new THREE.Color();
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) {
    const a = i / NA * Math.PI * 2, r = radii[j], x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    let dA = Math.abs(((a - aUp + Math.PI * 3) % (Math.PI * 2)) - Math.PI);   // 0 = inland, pi = out across the bay
    const kx = x / 9000, kz = z / 9000, inland = Math.max(0, Math.cos(dA)), bay = Math.max(0, -Math.cos(dA));
    // where there is land: inland beyond ~6 km everywhere; across the bay only from ~9 km, broken into headlands
    const landAt = 8500 + bay * 1500 + n2(kx * 2, kz * 2) * 1500;
    const k = Math.min(1, Math.max(0, (r - landAt) / 3500));
    const amp = (300 + inland * 1500 * Math.min(1, Math.max(0, (r - 14000) / 10000)) + 220 * n2(kx * 1.3 + 5, kz * 1.3)) * Math.min(1, Math.max(0.25, (r - landAt) / 7000));
    let h = sea - 60 + (k * k * (3 - 2 * k)) * (70 + amp * ridge(kx * 1.6, kz * 1.6) + 90 * n2(kx * 4, kz * 4));
    const y = h;
    pos.set([x, y, z], (j * NA + i) * 3);
    const rel = y - sea, sn = Math.min(1, Math.max(0, (rel - 1450 - n2(kx * 20, kz * 20) * 260) / 180));
    c.copy(rel < 25 ? shore : forest).lerp(forest2, Math.max(0, n2(kx * 9, kz * 9)) * 0.6).lerp(rock, Math.min(1, Math.max(0, (rel - 1100) / 400))).lerp(snow, sn);
    col.set([c.r, c.g, c.b], (j * NA + i) * 3);
    if (j) { const i1 = (i + 1) % NA, A0 = (j - 1) * NA + i, B0 = (j - 1) * NA + i1, C0 = j * NA + i, D0 = j * NA + i1; idx.push(A0, C0, B0, B0, C0, D0); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.FrontSide });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'sakura:ranges'; mesh.castShadow = false; mesh.receiveShadow = false; mesh.frustumCulled = false; level.root.add(mesh);
  return mesh;
}

// ---------------------------------------------------------------- falling snow
// Soft round flakes (1.2-2.6 cm) in a box that follows the camera: slow fall (0.7-1.3 m/s), a gusting cross wind, each flake
// fluttering on its own phase. Size in pixels follows the true distance, so far flakes fade to a fine haze and near ones
// stay small; they thin out near the lens and beyond ~30 m. Not drawn inside the tunnels.
function buildSnow(level) {
  const q = Math.min(1.3, Math.max(0.35, level.q.scatter ?? 1)), n = Math.round(14000 * q), box = [44, 26, 44];
  const seed = new Float32Array(n * 3), aux = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { seed.set([hash(i * 1.31) * box[0], hash(i * 2.77 + 5) * box[1], hash(i * 3.91 + 9) * box[2]], i * 3); aux.set([0.02 + Math.pow(hash(i * 5.3), 2) * 0.026, 0.7 + hash(i * 6.1) * 0.6, hash(i * 7.7) * 6.283], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(seed, 3)); g.setAttribute('aAux', new THREE.BufferAttribute(aux, 3));
  const U = { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...box) }, uOff: { value: new THREE.Vector3() }, uPx: { value: 800 }, uA: { value: 1 }, uCol: { value: new THREE.Color(0xdfe5ee) } };
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, depthTest: true, fog: false,
    vertexShader: /* glsl */`attribute vec3 aAux; uniform float uT, uPx; uniform vec3 uCam, uBox, uOff; varying float vA;
      void main(){
        float fall = aAux.y, ph = aAux.z;
        vec3 p = position + uOff + vec3(0.0, -fall * uT, 0.0) + vec3(sin(uT * 1.3 + ph) * 0.35, sin(uT * 2.1 + ph * 1.7) * 0.08, cos(uT * 1.1 + ph * 0.7) * 0.35);
        p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); float d = -mv.z;
        gl_Position = projectionMatrix * mv;
        float px = aAux.x * uPx / max(d, 0.05);
        vA = smoothstep(0.6, 1.6, d) * (1.0 - smoothstep(14.0, 21.0, d)) * clamp(px * px * 0.6, 0.0, 1.0) * step(0.0, d);
        gl_PointSize = clamp(px, 1.0, 14.0);
      }`,
    fragmentShader: /* glsl */`uniform vec3 uCol; uniform float uA; varying float vA;
      void main(){ vec2 c = gl_PointCoord - 0.5; float r = length(c); float a = (1.0 - smoothstep(0.1, 0.5, r)) * vA * uA * 0.95; if (a < 0.003) discard; gl_FragColor = vec4(uCol, a); }` });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 6; pts.name = 'sakura:snow'; level.root.add(pts);
  const tunnels = merge((level.track.tags || []).filter((t) => t.tag === 'tunnel')), size = new THREE.Vector2();
  level.updaters.push((dt, t, cam) => {
    U.uT.value = t || 0; if (!cam) return; U.uCam.value.copy(cam.position);
    const gl = level.renderer && level.renderer.gl; if (gl) { gl.getDrawingBufferSize(size); U.uPx.value = size.y * 0.5 * (cam.projectionMatrix.elements[5] || 1.5); }
    const s = level.focusS ?? 0, inside = tunnels.some((r) => s > r.s0 + 8 && s < r.s1 - 8);
    U.uA.value += ((inside ? 0 : 1) - U.uA.value) * Math.min(1, (dt || 0.016) * 2.5);
    const gust = 0.6 + 0.5 * Math.sin((t || 0) * 0.23) + 0.3 * Math.sin((t || 0) * 0.61 + 1.3), k = Math.min(dt || 0.016, 0.1); U.uOff.value.x += 1.4 * gust * k; U.uOff.value.z += 0.6 * gust * k;   // integrated, so gusts never jump the flakes
  });
  return pts;
}

// NIGHT CITY: downtown after midnight, a street takeover. Dry, clear night. [td]
// The route is a run of real streets: concrete curbs, gutters and sidewalks line it (the road's barrier is an invisible wall
// at the curb face), the library's office blocks and storefronts stand at the back of the sidewalk with their fronts to the
// street, side streets open off it and are closed the way a takeover closes them: Type III barricades, water-filled
// barriers, cones and a car parked across behind. The square corners are real intersections (crosswalks, stop lines,
// mast-arm signals, the cross street carrying on past the closure). Ornamental street lamps, hydrants, parking meters, bus
// shelters, manholes and palms on the sidewalks. Towers further back make the skyline. At night every building's glass is
// lit floor by floor from a world-space grid of rooms (some on, most off), and the shop floors glow warm.
import * as THREE from 'three';
import { frame, hash, boxesMesh, glowMesh, lampHead, lampPool, closureProps } from './dress_kit.js';

const SODIUM = 0xffb060, LED = 0xe4ecff, LAMP = 0xffe2bc;   // street lamps: warm-white LED retrofits (LA), sodium left on the viaduct and in the tunnel
const SW = 4.6, CURB = 0.15;                                                              // sidewalk width, curb height
// street-wall buildings: footprint along the street (w) and back from it (d) once turned to face the street; yaw: model
// turn that puts its main facade on +Z; glass: albedo luminance below which a facade texel counts as glass
const STREET = [
  { name: 'bld_off4', w: 32.0, d: 31.4, yaw: 0, glass: 0.16, k: 3 },
  { name: 'bld_off6', w: 32.0, d: 33.3, yaw: 0, glass: 0.16, k: 2 },
  { name: 'bld_off9', w: 36.1, d: 15.1, yaw: Math.PI / 2, glass: 0.3, k: 2 },
  { name: 'bld_off7', w: 43.2, d: 43.2, yaw: 0, glass: 0.14, k: 2 },
  { name: 'bld_b28', w: 31.3, d: 23.6, yaw: 0, glass: 0.1, k: 1 },
  { name: 'bld_sf6', w: 9.0, d: 12.3, yaw: 0, glass: 0.12, k: 2 },
  { name: 'bld_off5', w: 65.5, d: 56.6, yaw: 0, glass: 0.14, k: 1 },
  { name: 'bld_b23', w: 19.2, d: 21.9, yaw: 0, glass: 0.2, k: 2 },
  { name: 'bld_off4', w: 32.0, d: 31.4, yaw: 0, glass: 0.16, k: 3 },
  { name: 'SHOPS' },                                                                       // a run of small shopfronts
];
// small shops for the SHOPS runs: shallow fronts get a plain back building so the row reads solid from an angle
const SHOPS = [
  { name: 'bld_sf1', w: 5.2, d: 3.1, yaw: 0, glass: 0.18, back: [7.0, 12] },
  { name: 'bld_sf6', w: 9.0, d: 12.3, yaw: 0, glass: 0.12 },
];
const SKY = [
  { name: 'tower_dark', r: 40, glass: 0.16 }, { name: 'tower_glass', r: 38, glass: 0.22 }, { name: 'tower_slim', r: 38, glass: 0.18 },
  { name: 'tower_ribbed', r: 40, glass: 0.18 }, { name: 'tower_blue', r: 36, glass: 0.22 }, { name: 'bld_off11', r: 36, glass: 0.16 }, { name: 'bld_b18', r: 48, glass: 0.16 },
];

// Night facade: lit rooms behind the glass. World-space grid (3.4 m bays, 3.6 m floors) so every building gets its own
// pattern; about a third of the rooms burn (warm tungsten, some cool LED); the ground floor (shops, lobbies) glows warm.
function nightFacade(mat, glassLum) {
  const m = mat.clone();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlass = { value: glassLum };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying float vBase;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wpp = vec4(transformed, 1.0); mat3 nm = mat3(modelMatrix); float base = modelMatrix[3].y;
        #ifdef USE_INSTANCING
          wpp = instanceMatrix * wpp; nm = nm * mat3(instanceMatrix); base = (modelMatrix * instanceMatrix[3]).y;
        #endif
        vWP = (modelMatrix * wpp).xyz; vWN = normalize(nm * objectNormal); vBase = base;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWP; varying vec3 vWN; varying float vBase; uniform float uGlass;
        float fhash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          float wall = 1.0 - smoothstep(0.45, 0.75, abs(vWN.y));
          float rel = 1.0;
          #ifdef USE_MAP
            vec3 avgc = textureLod(map, vMapUv, 5.0).rgb; float avg = dot(avgc, vec3(0.299, 0.587, 0.114)) + 1e-3;
            rel = smoothstep(0.92, 0.6, lum / avg);                                     // texels darker than the wall around them: the panes
          #endif
          float glass = max(rel * (1.0 - smoothstep(uGlass * 0.8, uGlass * 1.6, lum)), (1.0 - smoothstep(uGlass * 0.25, uGlass * 0.5, lum)) * 0.35) * wall;
          float side = abs(vWN.x) > abs(vWN.z) ? 1.0 : 0.0;
          float hz = mix(vWP.x, vWP.z, side), up = vWP.y - vBase;
          vec2 g = vec2(hz / 3.4, up / 3.6), cell = floor(g), f = fract(g);
          float h = fhash(cell + vec2(side * 71.0 + sign(vWN.x + vWN.z) * 13.0, floor(vBase * 3.1)));
          float on = step(0.7, h) * step(1.0, cell.y);
          vec3 room = mix(vec3(1.0, 0.68, 0.36), vec3(0.72, 0.82, 1.0), step(0.86, fhash(cell + 7.3)));
          float soft = smoothstep(0.0, 0.18, f.x) * smoothstep(1.0, 0.82, f.x) * smoothstep(0.02, 0.22, f.y) * smoothstep(1.0, 0.75, f.y);
          float shop = (1.0 - smoothstep(4.2, 5.0, up)) * step(0.3, up);
          totalEmissiveRadiance += glass * (on * soft * room * (0.35 + 0.8 * fhash(cell + 3.1)) * 1.15 + shop * vec3(1.0, 0.74, 0.48) * 0.42);
        }`);
  };
  m.customProgramCacheKey = () => 'city-night-facade';
  m.envMapIntensity = 0.5;
  return m;
}

// points every `pitch` metres along a polyline of [x, z, s, heading] samples → chords [A, B] of length len (A at each pitch mark);
// chords that cross a fold of the offset line (inside of a tight bend) are dropped
function walk(pts, start, len) {
  const cum = [0], ok = [true];
  for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], seg = Math.hypot(b[0] - a[0], b[1] - a[1]); cum.push(cum[k - 1] + seg); ok.push(seg > 0.02 && ((b[0] - a[0]) * Math.sin(a[3]) + (b[1] - a[1]) * Math.cos(a[3])) / seg > 0.5); }
  const at = (d) => { let j = 1; while (j < cum.length - 1 && cum[j] < d) j++; const f = (d - cum[j - 1]) / Math.max(1e-6, cum[j] - cum[j - 1]), a = pts[j - 1], b = pts[j]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, j]; };
  const A = at(start), B = at(start + len); if (start + len > cum[cum.length - 1]) return null;
  for (let k = A[3]; k <= B[3]; k++) if (!ok[k]) return null;
  return [A, B];
}

export async function dressCity(level, A) {
  const { tr, P, E, tag } = frame(level), road = level.road, ds = tr.ds, n = tr.n;
  const inTag = (name, s, pad = 0) => tag(name).some((g) => s > g.s0 - pad && s < g.s1 + pad);
  const raised = (s, pad = 0) => inTag('ramp', s, pad) || inTag('viaduct', s, pad) || inTag('tunnel', s, pad);
  const _pr = {}; const clearOf = (x, z, need) => { tr.project(x, z, -1, _pr); return _pr.d - E(_pr.s) >= need; };
  const yAt = (s) => tr.y(Math.max(0, Math.min(tr.length, s)));
  const lists = {}; const put = (name, x, y, z, yaw, sc = 1, hex = null) => (lists[name] || (lists[name] = [])).push([x, y, z, yaw, sc, hex]);
  const boxes = [], glows = [], spots = [], decals = [], asphalt = [], walks = [], backs = [];
  const box = (x, y, z, sx, sy, sz, yaw, hex, k = 1) => boxes.push([x, y, z, sx, sy, sz, yaw, hex, k]);
  const sA = road.iMin * ds - 120, sB = road.iMax * ds + 160;

  // ---- intersections: the square corners. The cross street carries on past the corner on the outside (closed off).
  const X = [];
  for (const c of road.corners) {
    if (c.radius > 45 || c.angle < 1.2) continue;
    const s0 = c.i0 * ds - 4, s1 = c.i1 * ds + 4, h0 = tr.heading(s0), h1 = tr.heading(s1), out = c.dir === 'L' ? 1 : -1;
    const f0 = [Math.sin(h0), Math.cos(h0)], f1 = [Math.sin(h1), Math.cos(h1)], p0 = [tr.x(s0), tr.z(s0)], p1 = [tr.x(s1), tr.z(s1)];
    const den = f0[0] * f1[1] - f0[1] * f1[0]; if (Math.abs(den) < 0.3) continue;
    const u = ((p1[0] - p0[0]) * f1[1] - (p1[1] - p0[1]) * f1[0]) / den, V = [p0[0] + f0[0] * u, p0[1] + f0[1] * u];
    X.push({ c, s0: s0 - 14, s1: s1 + 14, out, V, f0, f1, rw: Math.max(road.rw[c.i0], road.rw[c.i1]), y: yAt(c.sApex) });
  }
  const outsideX = (s, side) => X.some((x) => side === x.out && s > x.s0 - 4 && s < x.s1 + 4);
  const nearX = (s, pad) => X.some((x) => s > x.s0 - pad && s < x.s1 + pad);

  // ---- side streets: a gap in the street wall every block or so, closed at the curb line
  const SIDE = [];
  for (let s = sA + 70, k = 0; s < sB - 40; k++) {
    const side = hash(k * 3.7) < 0.5 ? -1 : 1, w = 12;
    const ok = !raised(s, 34) && !nearX(s, 32) && Math.abs(tr.curvature(s)) < 1 / 150 && Math.abs(tr.curvature(s - 10)) < 1 / 150 && Math.abs(tr.curvature(s + 10)) < 1 / 150;
    if (ok) SIDE.push({ s, side, w, both: hash(k * 9.1) < 0.45 });
    s += ok ? 80 + hash(k * 5.3) * 60 : 12;
  }
  const inSide = (s, side, pad = 0) => SIDE.some((q) => (q.side === side || q.both) && Math.abs(s - q.s) < q.w / 2 + pad);

  // ---- sidewalks with curbs and gutters (one strip per side, broken at side streets, intersections, ramps, tunnel)
  {
    const pos = [], uv = [], col = [], idx = [], p = {};
    for (const side of [-1, 1]) {
      let prev = -1;
      for (let i = 2; i < n - 2; i++) {
        const s = i * ds;
        if (s < sA || s > sB || raised(s, 6) || outsideX(s, side) || inSide(s, side)) { prev = -1; continue; }
        const rw = road.rw[i], y = tr.py[i] + road.lift[i], base = pos.length / 3;
        // gutter (road level, concrete) | curb face | curb top | sidewalk slab to the building line
        const prof = [[rw - 0.02, -0.01, 0.62], [rw + 0.3, 0.012, 0.66], [rw + 0.3, CURB, 0.8], [rw + 0.52, CURB + 0.005, 0.92], [rw + SW + 0.3, CURB + 0.03, 1.0], [rw + SW + 0.3, -0.6, 0.6]];
        for (const [t, dy, c] of prof) { road.pt(i, side * t, 0, p); pos.push(p.x, y + dy, p.z); uv.push(t / 2.4, s / 2.4); col.push(c, c, c); }
        if (prev >= 0) for (let k = 0; k < prof.length - 1; k++) { const a = prev + k, b = a + 1, c2 = base + k, d = c2 + 1; if (side < 0) idx.push(a, c2, b, b, c2, d); else idx.push(a, b, c2, b, d, c2); }
        prev = base;
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const T = A ? await A.loadTexSet('sidewalk').catch(() => null) : null;
    const m = new THREE.MeshStandardMaterial({ color: 0xb8b4ac, roughness: 1, metalness: 0, vertexColors: true, envMapIntensity: 0.4 });
    if (T) { m.map = T.map; m.normalMap = T.normalMap; m.roughnessMap = T.armMap; m.aoMap = T.armMap; }
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'city:sidewalks'; level.root.add(mesh);
  }

  // ---- street walls: buildings at the back of the sidewalk, fronts to the street
  const mats = new Map();
  const bl = { }; for (const b of STREET) bl[b.name] = b;
  for (const side of [-1, 1]) {
    const pts = [];
    for (let i = 2; i < n - 2; i++) { const h = tr.head[i], t = side * (road.rw[i] + road.railOff + SW + 0.6); pts.push([tr.px[i] - Math.cos(h) * t, tr.pz[i] + Math.sin(h) * t, i * ds, h]); }
    const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    const dAt = (s) => { let k = 0; while (k < pts.length - 1 && pts[k][2] < s) k++; return cum[k]; };
    let d = dAt(sA), lot = 0, shopRun = 0; const dEnd = dAt(sB);
    while (d < dEnd) {
      lot++;
      let pick = STREET[Math.floor(hash(lot * 7.31 + side * 3.3) * STREET.length)];
      if (pick.name === 'SHOPS' || shopRun > 0) { if (shopRun <= 0) shopRun = 3 + Math.floor(hash(lot * 1.9) * 4); pick = SHOPS[Math.floor(hash(lot * 3.7 + side) * SHOPS.length)]; shopRun--; }
      const sc = pick.back ? 1.0 : 0.9 + hash(lot * 2.9 + side) * 0.22, w = pick.w * sc;
      const ch = walk(pts, d, w); if (!ch) { d += 6; continue; }
      const [a, b] = ch, sMid = (a[2] + b[2]) / 2;
      if (raised(sMid, 30) || outsideX(a[2], side) || outsideX(b[2], side) || inSide(a[2], side, SW + 1) || inSide(b[2], side, SW + 1) || inSide(sMid, side, SW + 1)) { d += 6; shopRun = 0; continue; }
      const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]) + (side < 0 ? -Math.PI / 2 : Math.PI / 2);   // front (+Z) toward the road
      const nx = Math.sin(yaw), nz = Math.cos(yaw), dd = pick.d * sc, cx = (a[0] + b[0]) / 2 - nx * dd / 2, cz = (a[1] + b[1]) / 2 - nz * dd / 2;
      // the whole footprint must keep clear of every leg of the road (and its sidewalk)
      const ux = Math.cos(yaw), uz = -Math.sin(yaw); let ok = true;
      for (const [fa, fb] of [[-0.5, 0], [0.5, 0], [0, 0], [-0.5, 0.5], [0.5, 0.5], [-0.5, 1], [0.5, 1], [0, 1]]) { const x = cx + ux * w * fa - nx * dd * (fb - 0.5), z = cz + uz * w * fa - nz * dd * (fb - 0.5); if (!clearOf(x, z, SW + 0.2)) { ok = false; break; } }
      if (!ok) { d += 6; continue; }
      put(pick.name, cx, yAt(sMid) + CURB - 0.05, cz, yaw + pick.yaw, sc);
      if (pick.back) { const [bh, bd] = pick.back, bx = cx - nx * (dd / 2 + bd / 2), bz = cz - nz * (dd / 2 + bd / 2); backs.push([bx, yAt(sMid) + CURB + bh / 2 - 0.1, bz, w + 0.02, bh, bd, yaw, [0x4e3e36, 0x5c5048, 0x3e3a38][lot % 3], 0.9]); }
      const alley = !pick.back && hash(lot * 4.1) < 0.25;
      if (alley) { const ax = (b[0]) + (b[0] - a[0]) / w * 1.75 - nx * 5, az = b[1] + (b[1] - a[1]) / w * 1.75 - nz * 5; put('fu_dumpster', ax, yAt(sMid) + CURB - 0.05, az, yaw + Math.PI / 2 + (hash(lot) - 0.5) * 0.3); }
      d += w + (pick.back || pick.name === 'bld_sf6' ? 0.05 : 0.6) + (alley ? 3.5 : 0);   // party walls, now and then a service alley with a dumpster
    }
  }
  // the outside corners of each intersection: a building facing the cross street
  for (const x of X) {
    const b = bl.bld_off4, sc = 0.95, fx = x.f0, fy = [-x.f1[0], -x.f1[1]], off0 = x.rw + 0.3 + SW + 0.6 + b.d * sc / 2, off1 = x.rw + 0.3 + SW + 0.6 + b.w * sc / 2;
    const cx = x.V[0] + fx[0] * off1 + fy[0] * off0, cz = x.V[1] + fx[1] * off1 + fy[1] * off0;
    if (clearOf(cx, cz, SW + 14)) put(b.name, cx, x.y + CURB - 0.05, cz, Math.atan2(x.f1[0], x.f1[1]), sc);
  }
  // skyline: towers well back from the street
  for (let s = sA + 60, k = 0; s < sB; s += 70 + hash(k * 1.7) * 60, k++) for (const side of [-1, 1]) {
    if (hash(k * 5.9 + side) < 0.35) continue;
    const t = side * (E(s) + 75 + hash(k * 3.1 + side) * 150), p = P(s, t), q = SKY[Math.floor(hash(k * 2.3 + side * 7) * SKY.length)];
    if (!clearOf(p.x, p.z, q.r + SW + 30)) continue;
    put(q.name, p.x, yAt(s) - 0.3, p.z, hash(k * 9.7 + side) * 6.28, 0.85 + hash(k + side) * 0.3);
  }

  // ---- side-street closures: asphalt running off, crosswalk across the mouth, barricades on the curb line, a car parked across
  const closeLine = (x0, z0, yaw, width, y, seed) => {
    // a row across the street mouth (yaw = along the row): barricade, water barriers, barricade, cones in front
    const ux = Math.sin(yaw), uz = Math.cos(yaw), nwb = Math.floor((width - 4.2) / 2.04);
    put('st_barricade', x0 - ux * (width / 2 - 1), y, z0 - uz * (width / 2 - 1), yaw + Math.PI / 2);
    put('st_barricade', x0 + ux * (width / 2 - 1), y, z0 + uz * (width / 2 - 1), yaw + Math.PI / 2);
    for (let k = 0; k < nwb; k++) { const f = (k - (nwb - 1) / 2) * 2.04; put('jersey_striped', x0 + ux * f, y, z0 + uz * f, yaw + Math.PI / 2); }
    return [ux, uz];
  };
  const CARS = ['car_sedan', 'car_suv', 'car_hatch', 'car_van', 'car_sedan2'], PAINT = [0x101214, 0xd8d8d6, 0x6a6e72, 0x2a3e64, 0x5a1414, 0x1e2a22, 0xb8b6b0, 0x3a3a3e];
  const parked = [];
  for (const q of SIDE) for (const side of q.both ? [-1, 1] : [q.side]) {
    const s = q.s, i = Math.round(s / ds), h = tr.head[i], y = tr.py[i], e = E(s), nx = -Math.cos(h) * side, nz = Math.sin(h) * side, fx = Math.sin(h), fz = Math.cos(h);
    const L = 46, cx = tr.px[i] + nx * (e + L / 2), cz = tr.pz[i] + nz * (e + L / 2);
    if (!clearOf(cx + nx * L / 2, cz + nz * L / 2, 6)) continue;
    asphalt.push([cx, y - 0.02, cz, q.w + 0.6, L, Math.atan2(nx, nz)]);
    for (const o of [-1, 1]) {                                                              // the side street's own sidewalks, a utility pole line, cars at the curb
      const lx = fx * o * (q.w / 2 + 0.3 + SW / 2), lz = fz * o * (q.w / 2 + 0.3 + SW / 2), L2 = L - SW - 0.3;
      walks.push([cx + nx * (SW + 0.3) / 2 + lx, y, cz + nz * (SW + 0.3) / 2 + lz, SW, L2, Math.atan2(nx, nz)]);
      for (let u = SW + 6; u < L; u += 26) { const px = tr.px[i] + nx * (e + u) + fx * o * (q.w / 2 + 0.3 + SW - 0.6), pz = tr.pz[i] + nz * (e + u) + fz * o * (q.w / 2 + 0.3 + SW - 0.6); put(o > 0 ? 'fu_pole' : 'fu_trashcan', px, y + CURB, pz, Math.atan2(fx, fz)); }
      if (hash(s * 5.1 + o) < 0.7) parked.push([CARS[Math.floor(hash(s * 0.31 + o) * CARS.length)], tr.px[i] + nx * (e + 20 + o * 6) + fx * o * (q.w / 2 - 1.3), y, tr.pz[i] + nz * (e + 20 + o * 6) + fz * o * (q.w / 2 - 1.3), Math.atan2(nx, nz) + (o > 0 ? Math.PI : 0), PAINT[Math.floor(hash(s * 2.3 + o) * PAINT.length)]]);
    }
    // crosswalk across the side street just in from the main road; centre lines down it
    for (let k = -Math.floor(q.w / 2) + 1; k <= Math.floor(q.w / 2) - 1; k++) decals.push([tr.px[i] + nx * (e + 2.2) + fx * k, y + 0.012, tr.pz[i] + nz * (e + 2.2) + fz * k, 0.5, 3.0, h + Math.PI / 2, 1]);
    for (let u = 7; u < L; u += 1) for (const o of [-0.14, 0.14]) if ((u % 1) === 0) decals.push([tr.px[i] + nx * (e + u) + fx * o, y + 0.012, tr.pz[i] + nz * (e + u) + fz * o, 0.1, 1.02, Math.atan2(nx, nz), 2]);
    const [ux, uz] = closeLine(tr.px[i] + nx * (e + 0.6), tr.pz[i] + nz * (e + 0.6), h, q.w, y, s);
    { const ps = [tr.px[i] + nx * (e + 0.9) - fx * (q.w / 2 + 0.9), tr.pz[i] + nz * (e + 0.9) - fz * (q.w / 2 + 0.9)], pd = [tr.px[i] + nx * (e + 1.2) + fx * (q.w / 2 + 0.9), tr.pz[i] + nz * (e + 1.2) + fz * (q.w / 2 + 0.9)];
      put('sg_stop', ps[0], y + CURB, ps[1], Math.atan2(nx, nz));                              // for traffic coming out of the side street
      put(hash(s * 4.3) < 0.5 ? 'sg_donotenter' : 'sg_nouturn', pd[0], y + CURB, pd[1], Math.atan2(-nx, -nz)); }   // facing the route
    for (let k = 0; k < 4; k++) put('cone_plain', tr.px[i] + nx * (e + 0.2) + fx * ((k - 1.5) * 2.6), y, tr.pz[i] + nz * (e + 0.2) + fz * ((k - 1.5) * 2.6), hash(s + k) * 6);
    const car = CARS[Math.floor(hash(s * 0.13) * CARS.length)], cyaw = Math.atan2(nx, nz) + Math.PI / 2 + (hash(s) - 0.5) * 0.5;
    parked.push([car, tr.px[i] + nx * (e + 7.5), y, tr.pz[i] + nz * (e + 7.5), cyaw, PAINT[Math.floor(hash(s * 1.7) * PAINT.length)]]);
    if (hash(s * 2.9) < 0.6) parked.push([CARS[Math.floor(hash(s * 0.71) * CARS.length)], cx + nx * 6 + fx * (q.w / 2 - 1.6), y, cz + nz * 6 + fz * (q.w / 2 - 1.6), Math.atan2(nx, nz) + (hash(s * 3) < 0.5 ? 0 : Math.PI), PAINT[Math.floor(hash(s * 3.7) * PAINT.length)]]);   // parked at the curb down the street
  }
  // intersections: the cross street runs on past the corner (asphalt to both sides), closed along the outside of the turn
  for (const x of X) {
    const { V, f0, f1, rw, y, c, out } = x, L = 44;
    asphalt.push([V[0] + f0[0] * (L / 2 + rw * 0.2), y - 0.02, V[1] + f0[1] * (L / 2 + rw * 0.2), 2 * rw + 0.6, L + rw * 2, Math.atan2(f0[0], f0[1])]);
    asphalt.push([V[0] - f1[0] * (L / 2 + rw * 0.2), y - 0.02, V[1] - f1[1] * (L / 2 + rw * 0.2), 2 * rw + 0.6, L + rw * 2, Math.atan2(f1[0], f1[1])]);
    for (const [dx, dz] of [[f0[0], f0[1]], [-f1[0], -f1[1]]]) for (const o of [-1, 1]) {      // sidewalks down both stubs
      const px = dz, pz = -dx, a0 = rw + 0.3 + SW + 0.2, len = L + rw - a0;
      walks.push([V[0] + dx * (a0 + len / 2) + px * o * (rw + 0.3 + SW / 2), y, V[1] + dz * (a0 + len / 2) + pz * o * (rw + 0.3 + SW / 2), SW, len, Math.atan2(dx, dz)]);
    }
    {                                                                                      // the plaza in the inside corner
      const px = V[0] + (f1[0] - f0[0]) * (rw + 9), pz = V[1] + (f1[1] - f0[1]) * (rw + 9), yy = y + CURB, k = Math.round(hash(px) * 10);
      if (clearOf(px, pz, 5.5)) {
        put(k % 3 ? 'fu_clock' : 'fu_kiosk', px, yy, pz, Math.atan2(f1[0] - f0[0], f1[1] - f0[1]) + Math.PI);
        for (const [a2, b2] of [[3, 0], [-3, 0], [0, 3]]) { const qx = px + f1[0] * a2 - f0[0] * b2, qz = pz + f1[1] * a2 - f0[1] * b2; put('fu_planter', qx, yy, qz, 0); }
        put('fu_bench2', px - f0[0] * -3.2, yy, pz - f0[1] * -3.2, Math.atan2(f1[0], f1[1])); put('fu_trashcan', px + f1[0] * 4.6, yy, pz + f1[1] * 4.6, 0);
      }
      const sx = V[0] + (f1[0] - f0[0]) * (rw + 17), sz = V[1] + (f1[1] - f0[1]) * (rw + 17);
      if (k % 2 === 0 && clearOf(sx, sz, 10)) put('fu_subway', sx, y + CURB, sz, Math.atan2(f0[0] - f1[0], f0[1] - f1[1]));   // a Metro entrance
    }
    // crosswalks: across the entry and exit just outside the corner, and across both stubs
    for (const [cx0, cz0, dir, w] of [[V[0] - f0[0] * (rw + 4.5), V[1] - f0[1] * (rw + 4.5), f0, rw], [V[0] + f1[0] * (rw + 4.5), V[1] + f1[1] * (rw + 4.5), f1, rw], [V[0] + f0[0] * (rw + 4.5), V[1] + f0[1] * (rw + 4.5), f0, rw], [V[0] - f1[0] * (rw + 4.5), V[1] - f1[1] * (rw + 4.5), f1, rw]]) {
      const px = dir[1], pz = -dir[0];
      for (let k = -Math.floor(w) + 1; k <= Math.floor(w) - 1; k += 1) decals.push([cx0 + px * k, y + 0.012, cz0 + pz * k, 0.5, 3.0, Math.atan2(dir[0], dir[1]), 1]);
    }
    // closure on the outside of the turn: water barriers along the curb line arc, barricades at each stub mouth
    const rail = road.rails[out > 0 ? 1 : 0];
    { const pts = []; for (let i = c.i0 - 6; i <= c.i1 + 6; i++) pts.push([rail[i * 2] - (out > 0 ? 1 : -1) * 0, rail[i * 2 + 1], i * ds, tr.head[i]]);
      for (let d = 0, k = 0; ; d += 2.04, k++) { const ch = walk(pts, d, 2.0); if (!ch) break; const [a, b] = ch; put('jersey_striped', (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2); } }
    put('st_barricade', V[0] + f0[0] * (rw + 3), y, V[1] + f0[1] * (rw + 3), Math.atan2(f0[0], f0[1]));
    put('st_barricade', V[0] - f1[0] * (rw + 3), y, V[1] - f1[1] * (rw + 3), Math.atan2(f1[0], f1[1]));
    parked.push([CARS[Math.floor(hash(V[0]) * CARS.length)], V[0] + f0[0] * (rw + 10), y, V[1] + f0[1] * (rw + 10), Math.atan2(f0[1], -f0[0]), PAINT[Math.floor(hash(V[1]) * PAINT.length)]]);
    parked.push([CARS[Math.floor(hash(V[1] * 1.3) * CARS.length)], V[0] - f1[0] * (rw + 11), y, V[1] - f1[1] * (rw + 11), Math.atan2(f1[1], -f1[0]) + 0.3, PAINT[Math.floor(hash(V[0] * 2.1) * PAINT.length)]]);
    // the library's signal poles (Traffic Light 1) on two corners, mast arm out over the lanes coming in; a STOP / ONE WAY pair
    for (const [px, pz, dx, dz] of [[V[0] - f0[0] * (rw + 2.2) - f0[1] * out * (rw + 1.4), V[1] - f0[1] * (rw + 2.2) + f0[0] * out * (rw + 1.4), f0[1] * out, -f0[0] * out], [V[0] + f1[0] * (rw + 2.2) + f1[1] * out * (rw + 1.4), V[1] + f1[1] * (rw + 2.2) - f1[0] * out * (rw + 1.4), -f1[1] * out, f1[0] * out]]) {
      put('st_signal', px + dx * 2.7, y + CURB, pz + dz * 2.7, Math.atan2(-dz, dx));
      glows.push([px + dx * 5.1, y + CURB + 7.1, pz + dz * 5.1, 0.12, 0xff2a14, 4]);
    }
    put('sg_oneway', V[0] - f0[0] * (rw + 1.5) + f0[1] * out * (rw + 1.0), y + CURB, V[1] - f0[1] * (rw + 1.5) - f0[0] * out * (rw + 1.0), Math.atan2(-f0[0], -f0[1]));
  }

  // ---- along the sidewalks: lamps, hydrants, meters, bus shelters, palms; in the road: manholes
  for (let s = sA + 10, m = 0; s < sB; s += 30, m++) for (const side of [-1, 1]) {
    if (raised(s, 6) || outsideX(s, side) || inSide(s, side, 3) || (m + (side > 0 ? 1 : 0)) % 2) continue;
    const i = Math.round(s / ds), h = tr.head[i], y = tr.py[i] + CURB, t = side * (road.rw[i] + road.railOff + 0.75), p = P(s, t);
    put(hash(s * 0.37) < 0.7 ? 'st_lamp' : 'st_lamp2', p.x, y, p.z, h + (side < 0 ? Math.PI / 2 : -Math.PI / 2));
    const hx = p.x - Math.cos(h) * -side * 0.7, hz = p.z + Math.sin(h) * -side * 0.7;
    glows.push([hx, y + 5.5, hz, 0.24, LAMP, 2.2]); lampHead(level, hx, y + 5.5, hz, LAMP, 3, 0.35, 'lamp');
    if (m % 2 === 0) spots.push(new THREE.Vector3(P(s, side * (road.rw[i] - 1.5)).x, y + 6.5, P(s, side * (road.rw[i] - 1.5)).z));
  }
  for (let s = sA + 25, m = 0; s < sB; s += 14, m++) for (const side of [-1, 1]) {
    if (raised(s, 6) || outsideX(s, side) || inSide(s, side, 4)) continue;
    const i = Math.round(s / ds), h = tr.head[i], y = tr.py[i] + CURB, e = road.rw[i] + road.railOff, r = hash(m * 1.37 + side * 9);
    if ((inTag('palms', s, 0) && m % 2 === 0) || r < 0.06) { const p = P(s + 3, side * (e + 1.5)); put('palm_coconut', p.x, y - 0.1, p.z, hash(m + side) * 6.28, 0.8 + hash(m * 3 + side) * 0.35); continue; }
    const face = h + (side < 0 ? -Math.PI / 2 : Math.PI / 2);                                // +Z toward the street
    if (r < 0.16) { const p = P(s, side * (e + 0.55)); put('st_hydrant', p.x, y, p.z, h + hash(m) * 6.28); continue; }
    if (r < 0.3 && hash(Math.floor(s / 90) + side * 5) < 0.45) { for (let k = 0; k < 2; k++) { const p = P(s + k * 6.5, side * (e + 0.5)); put('st_meter', p.x, y, p.z, face); } continue; }
    if (r < 0.4) { const p = P(s, side * (e + 0.65)); put(r < 0.35 ? 'fu_trashcan' : 'fu_trashsmall', p.x, y, p.z, hash(m * 3) * 6.28); continue; }
    if (r < 0.46) { const p = P(s, side * (e + 3.6)); put(r < 0.43 ? 'fu_bench' : 'fu_bench2', p.x, y, p.z, r < 0.43 ? h : face); continue; }
    if (r < 0.5) { const p = P(s, side * (e + 0.7)); put('fu_mailbox', p.x, y, p.z, face); continue; }
    if (r < 0.52) { const p = P(s, side * (e + 3.4)); put(r < 0.51 ? 'fu_kiosk' : 'fu_parking', p.x, y, p.z, face); continue; }
    if (r < 0.62) { const p = P(s, side * (road.rw[i] + 0.12)); put('fu_stormdrain', p.x, tr.py[i] - 0.025, p.z, h); }   // curb inlet in the gutter
    if (r > 0.985) { const p = P(s, side * (e + 2.4)); put('st_shelter', p.x, y, p.z, h + (side < 0 ? Math.PI : 0)); const t2 = P(s + 6, side * (e + 0.7)); put('fu_trashcan', t2.x, y, t2.z, 0); const b2 = P(s - 6.5, side * (e + 3.6)); put('fu_bench', b2.x, y, b2.z, h); }
    else if (r > 0.95) { const p = P(s, side * (e + 0.45)); put(r > 0.975 ? 'sg_speed' : 'sg_noparking', p.x, y, p.z, h + (side < 0 ? 0 : Math.PI) + (hash(m) - 0.5) * 0.2); }
  }
  for (let s = sA + 40, m = 0; s < sB; s += 38 + hash(m * 3.3) * 40, m++) {
    if (inTag('viaduct', s, 0)) continue;
    const i = Math.round(s / ds), t = (hash(m * 7.7) - 0.5) * road.rw[i] * 1.4, p = P(s, t); put('st_manhole', p.x, tr.py[i] + road.lift[i] - 0.06, p.z, hash(m) * 6.28);
  }
  // stop lines and crosswalks on the route itself at every intersection approach
  for (const x of X) for (const [s, dir] of [[x.c.i0 * ds - x.rw - 6, 1], [x.c.i1 * ds + x.rw + 6, -1]]) {
    const i = Math.round(s / ds), h = tr.head[i], y = tr.py[i] + road.lift[i];
    for (let k = -Math.floor(road.rw[i]) + 1; k <= Math.floor(road.rw[i]) - 1; k++) { const p = P(s, k); decals.push([p.x, y + 0.012, p.z, 0.5, 3.0, h + Math.PI / 2, 1]); }
    const ps = P(s - dir * 3.2, -dir * road.rw[i] / 2); decals.push([ps.x, y + 0.012, ps.z, road.rw[i] - 0.4, 0.45, h + Math.PI / 2, 1]);   // stop line across the lanes coming in
  }

  // ---- the tunnel: walls, ceiling, portal headwalls; sodium lamps in pairs
  for (const g of tag('tunnel')) for (let s = g.s0; s < g.s1; s += 4) {
    const p = P(s, 0), e = E(s) + 0.5, yaw = p.h;
    box(p.x, p.y + 6.6, p.z, e * 2 + 1.6, 0.9, 4.2, yaw, 0x55585c);
    for (const sd of [-1, 1]) { const q = P(s, sd * (e + 0.3)); box(q.x, p.y + 3.1, q.z, 0.8, 6.4, 4.2, yaw, 0x6a6c6e); const w = P(s, sd * (e - 0.25)); box(w.x, p.y + 0.45, w.z, 0.5, 0.9, 4.2, yaw, 0x8a8a86); }
    if (Math.round((s - g.s0) / 4) % 4 === 0) for (const sd of [-1, 1]) { const q = P(s, sd * (e - 1.2)); glows.push([q.x, p.y + 5.9, q.z, 0.4, SODIUM, 3]); lampHead(level, q.x, p.y + 5.8, q.z, SODIUM, 3, 0.4, 'lamp'); if (sd > 0) spots.push(new THREE.Vector3(p.x, p.y + 5.4, p.z)); }
    if (s === g.s0 || s + 4 >= g.s1) box(p.x, p.y + 8.6, p.z, e * 2 + 4, 3.2, 1.2, yaw, 0x5f6266);
  }
  // viaduct and ramp: lamp standards on the parapets, piers below the deck
  for (const g of tag('viaduct').concat(tag('ramp'))) for (let s = g.s0 + 15; s < g.s1; s += 30) for (const sd of [-1, 1]) {
    const p = P(s, sd * (E(s) + 0.5)), gy = level.terrain ? level.terrain.height(p.x, p.z) : p.y - 6;
    put('lamp_arm', p.x, p.y + 0.8, p.z, Math.atan2(sd * Math.cos(p.h), -sd * Math.sin(p.h)), 1.15); const hx = P(s, sd * (E(s) + 0.5 - 3.3));
    glows.push([hx.x, p.y + 9.3, hx.z, 0.3, SODIUM, 4]); lampHead(level, hx.x, p.y + 9.2, hx.z, SODIUM, 5, 0.4, 'lamp'); if (sd > 0 && Math.round(s / 30) % 2) spots.push(new THREE.Vector3(P(s, 0).x, p.y + 7.5, P(s, 0).z));
    if (p.y - gy > 1.5) { const pc = P(s, sd * (E(s) - 2)); box(pc.x, (p.y + gy) / 2 - 0.4, pc.z, 1.8, p.y - gy, 2.6, p.h, 0x8a8478); }
  }

  // ---- build
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), COL = new THREE.Color();
  const glassOf = (name) => (STREET.find((b) => b.name === name) || SHOPS.find((b) => b.name === name) || SKY.find((b) => b.name === name) || {}).glass;
  let nObj = 0;
  const instance = async (name, list, o = {}) => {
    if (!A || !list.length) return 0; const parts = await A.loadPropMeshes(name).catch(() => []); if (!parts.length) return 0;
    const gl = glassOf(name);
    for (const part of parts) {
      let mat = part.material;
      if (gl !== undefined) { if (!mats.has(mat)) mats.set(mat, nightFacade(mat, gl)); mat = mats.get(mat); }
      const paint = o.paint && /paint/i.test(mat.name || '');
      // many small props: split into 520 m cells so frustum culling drops the ones behind and beside the camera
      const cells = new Map(); for (const c of list) { const key = list.length > 40 && !/^(bld_|tower_)/.test(name) ? Math.floor(c[0] / 520) + ',' + Math.floor(c[2] / 520) : '0'; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(c); }
      for (const L of cells.values()) {
        const im = new THREE.InstancedMesh(part.geometry, mat, L.length);
        L.forEach((c, i) => { M4.compose(V3.set(c[0], c[1], c[2]), Q.setFromAxisAngle(UP, c[3]), S3.setScalar(c[4] || 1)); im.setMatrixAt(i, M4); if (paint || o.tint) im.setColorAt(i, COL.set(o.tint ?? c[5] ?? 0xffffff)); });
        im.castShadow = false; im.receiveShadow = true; im.computeBoundingSphere(); im.frustumCulled = true; im.name = 'city:' + name; level.root.add(im);
      }
    }
    nObj += list.length; return list.length;
  };
  for (const [k, l] of Object.entries(closureProps(level))) for (const c of l) put(k, ...c);   // the two ends of the route
  const TINT = { fu_pole: 0x5a4838, fu_mailbox: 0x39424e };   // these two came without their textures: weathered wood, painted steel
  for (const [name, list] of Object.entries(lists)) await instance(name, list, { tint: TINT[name] });
  { const byCar = {}; for (const p of parked) (byCar[p[0]] || (byCar[p[0]] = [])).push([p[1], p[2], p[3], p[4], 1, p[5]]); for (const [k, l] of Object.entries(byCar)) await instance(k, l, { paint: true, cast: true }); }
  // side-street asphalt (under the road surface where they overlap) and painted decals
  if (asphalt.length) {
    const T = A ? await A.loadTexSet('asphalt').catch(() => null) : null, geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const m = new THREE.MeshStandardMaterial({ color: 0xc8c8c8, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2, envMapIntensity: 0.6 });
    if (T) { m.map = T.map; m.normalMap = T.normalMap; m.roughnessMap = T.armMap; }
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_INSTANCING\n vec4 aw = modelMatrix * instanceMatrix * vec4(position, 1.0);\n#else\n vec4 aw = modelMatrix * vec4(position, 1.0);\n#endif\n#ifdef USE_MAP\n vMapUv = aw.xz / 4.0;\n#endif\n#ifdef USE_NORMALMAP\n vNormalMapUv = aw.xz / 4.0;\n#endif\n#ifdef USE_ROUGHNESSMAP\n vRoughnessMapUv = aw.xz / 4.0;\n#endif'); };
    m.customProgramCacheKey = () => 'city-asphalt-world';
    const im = new THREE.InstancedMesh(geo, m, asphalt.length);
    asphalt.forEach((a, i) => { M4.compose(V3.set(a[0], a[1], a[2]), Q.setFromAxisAngle(UP, a[5]), S3.set(a[3], 1, a[4])); im.setMatrixAt(i, M4); });
    im.receiveShadow = true; im.frustumCulled = false; im.name = 'city:sidestreets'; level.root.add(im);
  }
  if (walks.length) {
    const T = A ? await A.loadTexSet('sidewalk').catch(() => null) : null, geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const m = new THREE.MeshStandardMaterial({ color: 0xb8b4ac, roughness: 1, metalness: 0, envMapIntensity: 0.4 });
    if (T) { m.map = T.map; m.normalMap = T.normalMap; m.roughnessMap = T.armMap; }
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vec4 sw = modelMatrix * instanceMatrix * vec4(position, 1.0);\n vec2 suv = (abs(normal.y) > 0.5 ? sw.xz : vec2(sw.x + sw.z, sw.y * 4.0)) / 2.4;\n#ifdef USE_MAP\n vMapUv = suv;\n#endif\n#ifdef USE_NORMALMAP\n vNormalMapUv = suv;\n#endif\n#ifdef USE_ROUGHNESSMAP\n vRoughnessMapUv = suv;\n#endif'); };
    m.customProgramCacheKey = () => 'city-sidewalk-box';
    const im = new THREE.InstancedMesh(geo, m, walks.length);
    walks.forEach((a, i) => { M4.compose(V3.set(a[0], a[1] - 0.02, a[2]), Q.setFromAxisAngle(UP, a[5]), S3.set(a[3], CURB + 0.05, a[4])); im.setMatrixAt(i, M4); });
    im.receiveShadow = true; im.frustumCulled = false; im.name = 'city:sidestreet_walks'; level.root.add(im);
  }
  if (decals.length) {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.004, 1), new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), decals.length);
    decals.forEach((d, i) => { M4.compose(V3.set(d[0], d[1], d[2]), Q.setFromAxisAngle(UP, d[5]), S3.set(d[3], 1, d[4])); im.setMatrixAt(i, M4); im.setColorAt(i, COL.set(d[6] === 2 ? 0xc8a038 : 0xd0d0cc).multiplyScalar(0.62 + hash(d[0] + d[2]) * 0.2)); });
    im.receiveShadow = true; im.frustumCulled = false; im.name = 'city:paint'; level.root.add(im);
  }
  boxesMesh(level, boxes, { name: 'city:steel', roughness: 0.6, metalness: 0.4, cast: false }); boxesMesh(level, backs, { name: 'city:backs', roughness: 0.92, metalness: 0, cast: false }); glowMesh(level, glows);
  lampPool(level, spots, 0xffe6c8, 1500, 6, 40, 80, 150);
  level.cityStats = { objects: nObj, buildings: Object.entries(lists).filter(([k]) => /^bld_|^tower_/.test(k)).reduce((a, [, l]) => a + l.length, 0), sideStreets: SIDE.length, intersections: X.length, boxes: boxes.length, decals: decals.length, lamps: level.lampHeads.length };
}

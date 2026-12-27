// [isl-tube] VOLCANO ISLAND: the Glass Tube. The Old Trestle's crossing of the bay mouth is now an immersed road tunnel: the road
// drops at 9.5 % into a walled cut through the Black Sand sweeper, enters a cut-and-cover box under the beach and a rock berm,
// and comes out on the sea floor 7 m down in a glass tube that swings out into the open bay in a long right (R60, 170 deg) and back
// to the headland, where a second box and cut bring it up onto the Reef road (track tags 'tube' / 'tubeglass', maps.js).
//   sculptTube(track)        track.post: the ground's own profile over the section (track.pyT: the ground stays at grade over a
//                            road that dives under it, terrain.js) and the zones (track.tube: cut, box, glass, box, cut)
//   tubeTerrain(T, ctx)      biome.terrainEdit: the open cuts dug down to the road, the trough the glass tube lies in
//   dressTube(level, A, sea) the walls, portals, boxes, the glass tube (ribs, parapets, lights), the sea floor round it (rocks,
//                            weed, fish, a turtle, crabs, light shafts, the surface seen from below), the car's ground and walls,
//                            and the underwater light while the camera is in the glass (atmos.js uAtUW)
import * as THREE from 'three';
import { ATMOS, chainCompile } from '../run/atmos.js';
import { tunnelBars, tunnelLight } from './tunnel_lights.js';
import { instProp } from './dress_kit.js';

const CAR_MATS = new WeakSet();   // the car's materials outlive the level: patched once per session, not once per visit
export const TUBE = {
  WALL: 0.95,    // paved edge to the wall face / parapet face (m): a concrete margin with a drain
  ROOF: 6.3,     // the covered box: clear height over the road
  SLAB: 0.9,     // its roof slab
  COVER: 7.9,    // where the road is this far under the ground line, the cut becomes the box (the portal)
  PARA: 0.9,     // glass tube: the concrete parapet the glass springs from
  CROWN: 6.1,    // the glass crown over the road
  RIB: 4.0,      // steel rib spacing
  GLASS_Y: -6.2, // the road at or under this is in the glass (the crown 1 m or more under the sea)
};
const rnd = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- track.post
export function sculptTube(tr) {
  const tg = (tr.tags || []).filter((g) => g.tag === 'tube' || g.tag === 'tubeglass'); if (!tg.length) return null;
  const ds = tr.ds, s0 = Math.min(...tg.map((g) => g.s0)), s1 = Math.max(...tg.map((g) => g.s1));
  // the ground line: straight from where the road leaves grade to where it is back on it (the road's own height outside)
  const i0 = Math.max(1, Math.floor(s0 / ds) - 18), i1 = Math.min(tr.n - 2, Math.ceil(s1 / ds) + 18);
  const pyT = tr.pyT || tr.py.slice(), ya = tr.py[i0], yb = tr.py[i1];
  for (let i = i0; i <= i1; i++) pyT[i] = Math.max(tr.py[i], ya + (yb - ya) * (i - i0) / (i1 - i0));
  tr.pyT = pyT;
  const depth = (i) => pyT[i] - tr.py[i];
  let pA = null, pB = null, g0 = null, g1 = null;
  const gl = tg.filter((g) => g.tag === 'tubeglass'), gs0 = Math.min(...gl.map((g) => g.s0)) - 40, gs1 = Math.max(...gl.map((g) => g.s1)) + 40;
  for (let i = i0; i <= i1; i++) {
    const s = i * ds;
    if (depth(i) >= TUBE.COVER) { if (pA === null) pA = s; pB = s; }
    if (s > gs0 && s < gs1 && tr.py[i] <= TUBE.GLASS_Y) { if (g0 === null) g0 = s; g1 = s; }
  }
  let c0 = s0; for (let i = Math.floor(s0 / ds); i > i0; i--) { if (depth(i) < 0.12) { c0 = i * ds; break; } }
  let c1 = s1; for (let i = Math.ceil(s1 / ds); i < i1; i++) { if (depth(i) < 0.12) { c1 = i * ds; break; } }
  const crv = gl.find((g) => g.seg && Math.abs(g.seg.turn || 0) > 90);   // the long curve out in the bay (TUBE DRIFT, game.js scoreZone)
  tr.tube = { s0: c0, s1: c1, pA, pB, g0, g1, i0, i1, c0: crv ? crv.s0 : null, c1: crv ? crv.s1 : null };
  // the ground over the boxes and round the glass is not a road verge: no road band in it (terrain.js reads track.rwT)
  const rwT = tr.rwT || tr.ch.rw.slice();
  for (let i = i0; i <= i1; i++) { const s = i * ds, k = smooth(pA - 6, pA + 14, s) * (1 - smooth(pB - 14, pB + 6, s)); rwT[i] = tr.ch.rw[i] * (1 - k); }
  tr.rwT = rwT;
  return tr.tube;
}
// what part of the tube s is in: 'cut', 'box', 'glass' or null
export function tubeZone(tr, s) {
  const Z = tr.tube; if (!Z) return null; const w = tr.wrap(s);
  if (w < Z.s0 || w > Z.s1) return null;
  if (w >= Z.g0 && w <= Z.g1) return 'glass';
  if (w >= Z.pA && w <= Z.pB) return 'box';
  return 'cut';
}

// ---------------------------------------------------------------- biome.terrainEdit
// Cells within the cuts are dug down to under the road (the walls stand in front of the faces), the glass tube's trough is a broad
// sandy hollow 1.7 m under the road, its sides rising 1 in 2.5 to the sea floor. Everything else is left as baked.
export function tubeTerrain(T, { tr, ox, oz, cell, nx, nz }) {
  const Z = tr.tube; if (!Z) return null;
  const ds = tr.ds, a = Math.floor(Z.s0 / ds) - 2, b = Math.ceil(Z.s1 / ds) + 2, REACH = 40, a2 = Math.floor((Z.s0 - 32) / ds), b2 = Math.ceil((Z.s1 + 32) / ds);
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = Math.max(0, a2); i <= Math.min(tr.n - 1, b2); i++) { x0 = Math.min(x0, tr.px[i]); x1 = Math.max(x1, tr.px[i]); z0 = Math.min(z0, tr.pz[i]); z1 = Math.max(z1, tr.pz[i]); }
  const gi0 = Math.max(0, Math.floor((x0 - REACH - ox) / cell)), gj0 = Math.max(0, Math.floor((z0 - REACH - oz) / cell));
  const gi1 = Math.min(nx - 1, Math.ceil((x1 + REACH - ox) / cell)), gj1 = Math.min(nz - 1, Math.ceil((z1 + REACH - oz) / cell));
  const w = gi1 - gi0 + 1, h = gj1 - gj0 + 1; if (w <= 0 || h <= 0) return null;
  const data = new Float32Array(w * h * 4); for (let k = 0; k < w * h; k++) { data[k * 4] = -1e9; data[k * 4 + 1] = 1e9; }
  const step = cell * 0.5;
  for (let i = a; i < b; i++) {
    const s = i * ds, rw = tr.ch.rw[i]; let zone = tubeZone(tr, s), lift = 0;
    // the berm over a box ends in a slope down to the trough a little before the glass (the box's shell shows there)
    if (zone === 'box') { const d = Math.min(Math.abs(s - Z.g0), Math.abs(s - Z.g1)); if (d > 22) continue; zone = 'glass'; lift = d * 0.9; }
    if (!zone) continue;
    const sub = Math.max(1, Math.ceil(ds / step));
    for (let u = 0; u < sub; u++) {
      const f = u / sub, xc = tr.px[i] + (tr.px[i + 1] - tr.px[i]) * f, zc = tr.pz[i] + (tr.pz[i + 1] - tr.pz[i]) * f, y0 = tr.py[i] + (tr.py[i + 1] - tr.py[i]) * f, hd = tr.head[i];
      const rx = -Math.cos(hd), rz = Math.sin(hd);
      const W = zone === 'glass' ? rw + TUBE.WALL + 2.0 : rw + TUBE.WALL + 1.1, T2 = zone === 'glass' ? W + REACH : W + 0.6;
      if (lift) { for (let t = -(W + 14); t <= W + 14; t += step) { const at = Math.abs(t), yb = y0 - 0.45 + lift + Math.max(0, at - W) * 0.9; const gi = Math.round((xc + rx * t - ox) / cell - 0.5) - gi0, gj = Math.round((zc + rz * t - oz) / cell - 0.5) - gj0; if (gi < 0 || gj < 0 || gi >= w || gj >= h) continue; const k = (gj * w + gi) * 4; if (yb < data[k + 1]) data[k + 1] = yb; } continue; }
      for (let t = -T2; t <= T2; t += step) {
        const at = Math.abs(t), G0 = rw + TUBE.WALL + 0.6;
        // the glass: a bank of sand the tube lies half buried in (0.45 m under the road at the glass foot, falling 1 in 4 to the sea
        // floor), nothing above that inside the vault; the cuts: dug down to under the road between the walls
        let y = zone === 'glass' ? (at <= G0 ? y0 - 0.45 : 1e9) : (at <= W ? y0 - 0.3 : 1e9), fl = zone === 'glass' && !lift ? y0 - 0.5 - Math.max(0, at - G0) * 0.25 : -1e9;
        if (lift && at <= G0) y = y0 - 0.45 + lift;   // the berm's end over a box
        const gi = Math.round((xc + rx * t - ox) / cell - 0.5) - gi0, gj = Math.round((zc + rz * t - oz) / cell - 0.5) - gj0;
        if (gi < 0 || gj < 0 || gi >= w || gj >= h) continue;
        const k = (gj * w + gi) * 4; if (y < data[k + 1]) data[k + 1] = y; if (fl > data[k]) data[k] = Math.min(fl, data[k + 1]);
      }
    }
  }
  // [tube2] past each end of the cut: the ground graded down to the road and eased out over 30 m (a lump of hillside stood over the
  // road where the exit cut ended), the shoulders sloping 1 in 2 back up to the natural ground
  for (const [sa, sb, dir] of [[Z.s0 - 30, Z.s0 + 2, -1], [Z.s1 - 2, Z.s1 + 30, 1]]) {
    for (let i = Math.floor(sa / ds); i < Math.ceil(sb / ds); i++) {
      const j = ((i % tr.n) + tr.n) % tr.n, jn = (j + 1) % tr.n, rw = tr.ch.rw[j], sub = Math.max(1, Math.ceil(ds / step));
      const far = dir > 0 ? i * ds - Z.s1 : Z.s0 - i * ds, ease = Math.max(0, far) * 0.12;   // the bank lowers as the road leaves the cut
      for (let u = 0; u < sub; u++) {
        const f = u / sub, xc = tr.px[j] + (tr.px[jn] - tr.px[j]) * f, zc = tr.pz[j] + (tr.pz[jn] - tr.pz[j]) * f, y0 = tr.py[j] + (tr.py[jn] - tr.py[j]) * f, hd = tr.head[j];
        const rx = -Math.cos(hd), rz = Math.sin(hd), W = rw + TUBE.WALL + 1.5;
        for (let t = -(W + 16); t <= W + 16; t += step) {
          const at = Math.abs(t), y = y0 - 0.25 + Math.max(0, at - W) * 0.5 + (at > W ? ease : 0);
          const gi = Math.round((xc + rx * t - ox) / cell - 0.5) - gi0, gj = Math.round((zc + rz * t - oz) / cell - 0.5) - gj0;
          if (gi < 0 || gj < 0 || gi >= w || gj >= h) continue;
          const k = (gj * w + gi) * 4; if (y < data[k + 1]) data[k + 1] = y;
        }
      }
    }
  }
  for (let k = 0; k < w * h; k++) if (data[k * 4] > data[k * 4 + 1]) data[k * 4] = data[k * 4 + 1];
  return { i0: gi0, j0: gj0, w, h, data };
}

// ---------------------------------------------------------------- materials
function concreteLook(m, o = {}) {   // board-formed concrete: panel joints, a grimy foot, rain streaks from the top
  const U = { uCJ: { value: new THREE.Vector4(o.joint ?? 8, o.foot ?? 1.2, o.streak ?? 0.5, o.tint ?? 1) } };
  return chainCompile(m, (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aTW; varying vec2 vTW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTW = aTW;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vTW; uniform vec4 uCJ;
      float cjH(float n){ return fract(sin(n * 91.7) * 43758.5453); }
      float cjN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cjH(i.x + i.y * 57.0), cjH(i.x + 1.0 + i.y * 57.0), f.x), mix(cjH(i.x + (i.y + 1.0) * 57.0), cjH(i.x + 1.0 + (i.y + 1.0) * 57.0), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { float s = vTW.x, hgt = vTW.y; float pj = abs(fract(s / uCJ.x + 0.5) - 0.5) * uCJ.x;
        float joint = 1.0 - smoothstep(0.006, 0.02, pj);
        float foot = 1.0 - smoothstep(0.0, uCJ.y, hgt);
        float st = smoothstep(0.55, 0.9, cjN(vec2(s * 1.7, 0.0))) * smoothstep(0.0, 2.5, hgt) * uCJ.z * (0.6 + 0.4 * cjN(vec2(s * 4.0, hgt * 0.6)));
        float mot = 0.88 + 0.24 * cjN(vec2(s * 0.13, hgt * 0.2));
        diffuseColor.rgb *= mot * uCJ.w * (1.0 - joint * 0.45) * (1.0 - foot * 0.38) * (1.0 - st * 0.22); }`);
  }, 'isltube-conc');
}
// the glass: thin acrylic panels, nearly clear face-on and mirror-bright at grazing angles (Fresnel), the vault's LED line reflected
// low along its foot, longitudinal panel seams every 30 deg (a dark gasket between two thick green-cyan panel edges), a film of
// growth and a few condensation runs and droplets near the foot. aBase: (foot height, 0..1 round the arch, s)
function glassMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.7, 0.9, 0.92), roughness: 0.03, metalness: 0.0, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.8 });
  return chainCompile(m, (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGB;\nfloat gH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat gN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gH(i), gH(i + vec2(1.0, 0.0)), f.x), mix(gH(i + vec2(0.0, 1.0)), gH(i + vec2(1.0, 1.0)), f.x), f.y); }')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
      { vec3 V = normalize(cameraPosition - vAtW); vec3 Nw = normalize(cross(dFdx(vAtW), dFdy(vAtW)));
        float c = abs(dot(Nw, V)), fr = 0.03 + 0.97 * pow(1.0 - c, 5.0);
        float hgt = vAtW.y - vGB.x, th = vGB.y, s = vGB.z, foot = min(th, 1.0 - th);
        float low = smoothstep(1.2, 0.0, hgt);                                      // a film of growth along the foot
        float sd = abs(fract(th * 6.0 + 0.5) - 0.5) / 6.0 * 18.0;                   // metres-ish across to the nearest seam
        float gasket = 1.0 - smoothstep(0.012, 0.022, sd), edge = (1.0 - smoothstep(0.022, 0.06, sd)) * (1.0 - gasket);
        float led = exp(-pow((hgt - 0.18) / 0.05, 2.0)) * (0.3 + 0.7 * fr);           // the LED line under it, reflected
        float run = smoothstep(0.82, 0.97, gN(vec2(s * 9.0, 0.5))) * smoothstep(0.9, 0.0, hgt) * smoothstep(0.0, 0.25, hgt);   // condensation runs
        float drop = step(0.985, gH(floor(vec2(s * 40.0, th * 160.0)))) * smoothstep(2.0, 0.2, hgt);   // droplets
        vec3 col = gl_FragColor.rgb + vec3(0.45, 0.58, 0.6) * fr * 0.7 + vec3(0.9, 1.0, 1.0) * led * 0.8;
        col = mix(col, vec3(0.04, 0.1, 0.08), low * 0.55);
        col = mix(col, vec3(0.25, 0.75, 0.62), edge * 0.6);                         // the thick acrylic edge, green-cyan
        col = mix(col, vec3(0.03, 0.035, 0.04), gasket);
        col += vec3(0.6, 0.75, 0.8) * (run * 0.25 + drop * 0.6);
        gl_FragColor.rgb = col;
        gl_FragColor.a = clamp(0.045 + fr * 0.8 + low * 0.16 + edge * 0.45 + gasket + led * 0.5 + run * 0.15 + drop * 0.5, 0.0, 0.95); }`);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aBase; varying vec3 vGB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGB = aBase;');
  }, 'isltube-glass2');
}

// ---------------------------------------------------------------- geometry helpers
// sweep a cross-section along samples ia..ib: prof(i) -> [[t, y(world)], ...]; uv u = s, v = distance round the section; aTW = (s, y
// above the road)
function sweep(tr, ia, ib, prof, flip = false, uScale = 1) {
  const P = [], UV = [], TW = [], I = []; let m = 0;
  for (let i = ia; i <= ib; i++) {
    const pts = prof(i), h = tr.head[i], rx = -Math.cos(h), rz = Math.sin(h); m = pts.length; let acc = 0;
    for (let k = 0; k < m; k++) {
      const [t, y] = pts[k]; if (k) acc += Math.hypot(t - pts[k - 1][0], y - pts[k - 1][1]);
      P.push(tr.px[i] + rx * t, y, tr.pz[i] + rz * t); UV.push(i * tr.ds * uScale, acc); TW.push(i * tr.ds, y - tr.py[i]);
    }
  }
  for (let i = 0; i < ib - ia; i++) for (let k = 0; k < m - 1; k++) { const v = i * m + k, w = v + m; if (flip) I.push(v, v + 1, w, v + 1, w + 1, w); else I.push(v, w, v + 1, v + 1, w, w + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('aTW', new THREE.Float32BufferAttribute(TW, 2));
  g.setIndex(I); g.computeVertexNormals(); return g;
}
function mergeInto(list) {   // merge sweeps of the same attributes into one geometry
  const P = [], UV = [], TW = [], I = []; let base = 0;
  for (const g of list) {
    P.push(...g.attributes.position.array); UV.push(...g.attributes.uv.array); TW.push(...g.attributes.aTW.array);
    for (const k of g.index.array) I.push(k + base); base += g.attributes.position.count; g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('aTW', new THREE.Float32BufferAttribute(TW, 2));
  g.setIndex(I); g.computeVertexNormals(); return g;
}
// the glass arch over a road at height 0: [t, y] from the left foot over the crown to the right foot
function archPts(a, b, base, n = 28, inset = 0) {
  const out = []; for (let k = 0; k <= n; k++) { const th = Math.PI * k / n; out.push([-(a - inset) * Math.cos(th), base + (b - inset) * Math.sin(th)]); } return out;
}

// ---------------------------------------------------------------- the dressing
export async function dressTube(level, A, seaY) {
  const tr = level.track, road = level.road, Z = tr.tube; if (!Z || !road || Z.pA == null || Z.g0 == null) return null;
  const ds = tr.ds, W = TUBE.WALL, root = new THREE.Group(); root.name = 'isl-tube'; level.root.add(root);
  const iOf = (s) => Math.max(1, Math.min(road.n - 2, Math.round(s / ds)));
  const ic0 = iOf(Z.s0), ic1 = iOf(Z.s1), ipA = iOf(Z.pA), ipB = iOf(Z.pB), ig0 = iOf(Z.g0), ig1 = iOf(Z.g1);
  const y = (i) => tr.py[i], yT = (i) => tr.pyT[i], rw = (i) => road.rw[i];
  const tex = async (name, o) => { try { return await A.texMaterial(name, { repeat: 1, ...o }); } catch (e) { return new THREE.MeshStandardMaterial({ color: 0x8a8884, roughness: 0.9 }); } };
  const [mWall, mConc, mLin, mDeck] = await Promise.all([
    tex('concrete_wall', { color: new THREE.Color(0.86, 0.84, 0.8) }), tex('concrete', { color: new THREE.Color(0.8, 0.79, 0.76) }),
    tex('tunnel_lining', { color: new THREE.Color(0.78, 0.77, 0.74) }), tex('pier_conc', { color: new THREE.Color(0.82, 0.86, 0.86) })]);
  for (const m of [mWall, mConc, mLin, mDeck]) { m.side = THREE.DoubleSide; for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (m[k]) { m[k] = m[k].clone(); m[k].repeat.set(1 / 3, 1 / 3); m[k].wrapS = m[k].wrapT = THREE.RepeatWrapping; m[k].needsUpdate = true; } }
  concreteLook(mWall, { joint: 8, foot: 1.3, streak: 0.6 }); concreteLook(mConc, { joint: 6, foot: 0.4, streak: 0.2 }); concreteLook(mLin, { joint: 12, foot: 1.6, streak: 0.4, tint: 0.92 }); concreteLook(mDeck, { joint: 12, foot: 0.6, streak: 0.3 });
  const add = (g, m, name, cast = true) => { const me = new THREE.Mesh(g, m); me.name = name; me.castShadow = cast; me.receiveShadow = true; root.add(me); return me; };
  const depth = (i) => yT(i) - y(i);
  const zoneI = (i) => tubeZone(tr, i * ds);

  // ---- the cuts and the boxes: walls both sides from the cut's start to the glass, and from the glass to the cut's end
  const walls = [], shoulders = [], copes = [], ceil = [], liners = [];
  const cuts = [[ic0, ipA], [ipB, ic1]], boxes = [[ipA, ig0], [ig1, ipB]];
  for (const sd of [-1, 1]) {
    // the cut's faces: road level to the coping, a little over the ground line; the boxes' faces: road to the roof (lining)
    for (const [a, b] of cuts) {
      walls.push(sweep(tr, a, b, (i) => { const t = sd * (rw(i) + W); return [[t, y(i) - 0.05], [t, Math.max(y(i) + 0.55, yT(i) + 0.4)]]; }, sd > 0));
      // coping along the top: a cap slab 0.25 thick reaching back over the dug edge
      copes.push(sweep(tr, a, b, (i) => { const t = rw(i) + W, top = Math.max(y(i) + 0.55, yT(i) + 0.4); return [[sd * (t - 0.02), top], [sd * (t - 0.02), top + 0.25], [sd * (t + 2.2), top + 0.25], [sd * (t + 2.2), top - 0.6]]; }, sd > 0));
    }
    for (const [a, b] of boxes) liners.push(sweep(tr, a, b, (i) => { const t = sd * (rw(i) + W); return [[t, y(i) - 0.05], [t, y(i) + TUBE.ROOF - 0.5]]; }, sd > 0));
    for (const [a, b] of [[ic0, ig0], [ig1, ic1]]) shoulders.push(sweep(tr, a, b, (i) => [[sd * (rw(i) - 0.02), y(i) + 0.004], [sd * (rw(i) + W - 0.3), y(i) + 0.004], [sd * (rw(i) + W - 0.28), y(i) - 0.06], [sd * (rw(i) + W - 0.04), y(i) - 0.06], [sd * (rw(i) + W - 0.02), y(i) + 0.004], [sd * (rw(i) + W), y(i) + 0.004]], sd < 0));
  }
  // the box roof (soffit, with haunches at the walls) from portal to glass
  for (const [a, b] of boxes) ceil.push(sweep(tr, a, b, (i) => { const t = rw(i) + W, Y = y(i) + TUBE.ROOF; return [[-t, Y - 0.5], [-(t - 0.5), Y], [t - 0.5, Y], [t, Y - 0.5]]; }));
  add(mergeInto(walls), mWall, 'isl-tube:cut-walls'); add(mergeInto(copes), mWall, 'isl-tube:coping');
  add(mergeInto(liners), mLin, 'isl-tube:box-walls'); add(mergeInto(ceil), mLin, 'isl-tube:box-roof');
  add(mergeInto(shoulders), mConc, 'isl-tube:margins', false);
  // ---- a galvanised railing along the top of each cut wall (posts every 2.5 m, a top rail and a knee rail)
  { const galv = new THREE.MeshStandardMaterial({ color: 0x9aa2a6, roughness: 0.45, metalness: 0.8, side: THREE.DoubleSide }), posts = [], rails = [];
    const top = (i) => Math.max(y(i) + 0.55, yT(i) + 0.4) + 0.25;
    for (const [a, b] of cuts) for (const sd of [-1, 1]) {
      for (let s = a * ds + 1; s < b * ds - 0.5; s += 2.5) { const i = iOf(s), p = road.pose(s, sd * (rw(i) + W + 0.18), {}); posts.push([p.x, top(i) + 0.55, p.z, tr.heading(s)]); }
      for (const hh of [0.5, 1.08]) rails.push(sweep(tr, a, b, (i) => { const t = sd * (rw(i) + W + 0.18), Y = top(i) + hh; return [[t - 0.025, Y - 0.025], [t + 0.025, Y - 0.025], [t + 0.025, Y + 0.025], [t - 0.025, Y + 0.025], [t - 0.025, Y - 0.025]]; }));
    }
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 1.1, 0.06), galv, posts.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0);
    posts.forEach((q, k) => { M.compose(new THREE.Vector3(q[0], q[1], q[2]), Q.setFromAxisAngle(U, q[3]), new THREE.Vector3(1, 1, 1)); pm.setMatrixAt(k, M); }); pm.castShadow = true; pm.name = 'isl-tube:railing'; root.add(pm);
    add(mergeInto(rails), galv, 'isl-tube:railing'); }
  // ---- portals: a headwall over each mouth, from the box roof to above the ground, with a projecting hood
  { const pg = [];
    for (const [ip, dir] of [[ipA, 1], [ipB, -1]]) {
      const i = ip, h = tr.head[i], fx = Math.sin(h) * dir, fz = Math.cos(h) * dir, rx = -Math.cos(h), rz = Math.sin(h), t = rw(i) + W + 0.8, Y0 = y(i) + TUBE.ROOF, Y1 = yT(i) + 0.9;
      const c = [tr.px[i], tr.pz[i]], box = (t0, t1, ya, yb, f0, f1) => { const q = []; for (const [tt, yy, ff] of [[t0, ya, f0], [t1, ya, f0], [t1, yb, f0], [t0, yb, f0], [t0, ya, f1], [t1, ya, f1], [t1, yb, f1], [t0, yb, f1]]) q.push([c[0] + rx * tt + fx * ff, yy, c[1] + rz * tt + fz * ff]); return q; };
      pg.push(box(-t - 0.6, t + 0.6, Y0, Y1, -0.9, 0.2));        // headwall
      pg.push(box(-t - 0.6, t + 0.6, Y0 - 0.1, Y0 + 0.45, -0.9, -2.2));   // the hood over the mouth
      pg.push(box(-t - 0.9, t + 0.9, Y1, Y1 + 0.3, -1.1, 0.4));  // its coping
    }
    const P = [], UV = [], TW = [], I = []; const F = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]];
    for (const q of pg) for (const f of F) { const k = P.length / 3; for (const v of f) { P.push(...q[v]); TW.push(0, q[v][1] - q[0][1]); } UV.push(0, 0, 3, 0, 3, 3, 0, 3); I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('aTW', new THREE.Float32BufferAttribute(TW, 2)); g.setIndex(I); g.computeVertexNormals();
    add(g, mWall, 'isl-tube:portals'); }

  // ---- the glass tube: deck edges and parapets, the box's end walls, ribs, glass, lights (its own group: drawn only while the camera
  // is under the sea's level, in a box or the glass; from above the opaque sea sheet hides it)
  const gRoot = new THREE.Group(); gRoot.name = 'isl-tube:glass-run'; root.add(gRoot);
  const a = (i) => rw(i) + W + 0.3, b = TUBE.CROWN - TUBE.PARA;
  const deck = [];
  for (const sd of [-1, 1]) deck.push(sweep(tr, ig0, ig1, (i) => {
    const t = rw(i) + W, Y = y(i);
    return [[sd * (rw(i) - 0.02), Y + 0.004], [sd * (t - 0.3), Y + 0.004], [sd * (t - 0.28), Y - 0.06], [sd * (t - 0.04), Y - 0.06], [sd * (t - 0.02), Y + 0.004], [sd * t, Y + 0.004],
      [sd * t, Y + TUBE.PARA - 0.06], [sd * (t + 0.06), Y + TUBE.PARA], [sd * (t + 0.42), Y + TUBE.PARA], [sd * (t + 0.48), Y + TUBE.PARA - 0.1], [sd * (t + 0.48), Y - 1.0], [sd * (t - 0.4), Y - 1.7], [0, Y - 1.75]];
  }, sd < 0));
  add(mergeInto(deck), mDeck, 'isl-tube:deck');
  // the box's end walls where the glass begins: a concrete frame round the arch, in the box's section
  { const P = [], I = [], UV = [], TW = [];
    for (const [i, dir] of [[ig0, 1], [ig1, -1]]) {
      const h = tr.head[i], rx = -Math.cos(h), rz = Math.sin(h), fx = Math.sin(h) * dir, fz = Math.cos(h) * dir, c = [tr.px[i], tr.pz[i]], Y = y(i);
      const tO = rw(i) + W + 0.7, sh = new THREE.Shape([new THREE.Vector2(-tO, -1.8), new THREE.Vector2(tO, -1.8), new THREE.Vector2(tO, TUBE.ROOF + TUBE.SLAB), new THREE.Vector2(-tO, TUBE.ROOF + TUBE.SLAB)]);
      const hole = []; const ap = archPts(a(i), b, TUBE.PARA, 32); hole.push(new THREE.Vector2(rw(i) + W, 0), new THREE.Vector2(rw(i) + W, TUBE.PARA)); for (let k = 0; k < ap.length; k++) hole.push(new THREE.Vector2(-ap[k][0] * (a(i) - 0.02) / a(i), ap[k][1]));
      hole.push(new THREE.Vector2(-(rw(i) + W), TUBE.PARA), new THREE.Vector2(-(rw(i) + W), 0));
      sh.holes.push(new THREE.Path(hole.reverse()));
      const sg = new THREE.ShapeGeometry(sh, 4), pa = sg.attributes.position;
      for (const off of [0, 0.8]) { const k0 = P.length / 3;
        for (let v = 0; v < pa.count; v++) { const t = pa.getX(v), yy = pa.getY(v); P.push(c[0] + rx * t + fx * off, Y + yy, c[1] + rz * t + fz * off); UV.push(t / 3, yy / 3); TW.push(i * ds + off, yy); }
        const ix = sg.index.array; for (let q = 0; q < ix.length; q += 3) I.push(k0 + ix[q], k0 + ix[q + (off ? 2 : 1)], k0 + ix[q + (off ? 1 : 2)]); }
      sg.dispose();
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('aTW', new THREE.Float32BufferAttribute(TW, 2)); g.setIndex(I); g.computeVertexNormals();
    add(g, mWall, 'isl-tube:headwalls'); }
  // the outside of the boxes where they run out under the berm into the water (their last ~35 m): roof and sides in the open
  { const ext = [];
    for (const [ia, ib] of [[Math.max(ipA, ig0 - 18), ig0], [ig1, Math.min(ipB, ig1 + 18)]]) ext.push(sweep(tr, ia, ib, (i) => { const t = rw(i) + W + 0.7, Y = y(i); return [[-t, Y - 1.8], [-t, Y + TUBE.ROOF + TUBE.SLAB], [t, Y + TUBE.ROOF + TUBE.SLAB], [t, Y - 1.8]]; }));
    add(mergeInto(ext), mDeck, 'isl-tube:box-shell'); }
  // the glass: one vault over the whole run, the seams hidden by the ribs; aBase: the glass foot's height (a film of growth there)
  const glassG = (() => {
    const n = 32, P = [], I = [], B = [], N = []; const rows = ig1 - ig0 + 1;
    for (let i = ig0; i <= ig1; i++) { const h = tr.head[i], rx = -Math.cos(h), rz = Math.sin(h), ap = archPts(a(i), b, TUBE.PARA, n);
      ap.forEach(([t, yy], k) => { P.push(tr.px[i] + rx * t, y(i) + yy, tr.pz[i] + rz * t); B.push(y(i) + TUBE.PARA, k / n, i * ds); }); }
    for (let r = 0; r < rows - 1; r++) for (let k = 0; k < n; k++) { const v = r * (n + 1) + k, w = v + n + 1; I.push(v, w, v + 1, v + 1, w, w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aBase', new THREE.Float32BufferAttribute(B, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  })();
  const glass = new THREE.Mesh(glassG, glassMaterial()); glass.name = 'isl-tube:glass'; glass.renderOrder = 6; glass.castShadow = false; glass.receiveShadow = false; gRoot.add(glass);
  // steel ribs every 4 m (a heavier frame every third), just inside the glass; a slim spine along the crown and two purlins
  const steel = new THREE.MeshStandardMaterial({ color: 0x8a9398, roughness: 0.38, metalness: 0.7, envMapIntensity: 1.1, side: THREE.DoubleSide });
  {
    const ribs = [], heavy = [];
    for (let s = Z.g0 + 1.0, k = 0; s < Z.g1 - 0.5; s += TUBE.RIB, k++) (k % 3 === 0 ? heavy : ribs).push(s);
    const build = (list, wd, dp) => {
      const n = 30, P = [], I = [];
      for (const s of list) {
        const i = iOf(s), h = tr.heading(s), rx = -Math.cos(h), rz = Math.sin(h), fx = Math.sin(h), fz = Math.cos(h), cx = tr.x(s), cz = tr.z(s), Y = tr.y(s), A0 = a(i) - 0.03, B0 = b - 0.03;
        const base = P.length / 3;
        for (let k = 0; k <= n; k++) {
          const th = Math.PI * k / n, c = Math.cos(th), sn = Math.sin(th);
          for (const [ra, rb] of [[A0, B0], [A0 - dp, B0 - dp]]) for (const f of [-wd / 2, wd / 2]) { const t = -ra * c, yy = TUBE.PARA + rb * sn; P.push(cx + rx * t + fx * f, Y + yy, cz + rz * t + fz * f); }
        }
        for (let k = 0; k < n; k++) { const v = base + k * 4, w = v + 4;   // 4 verts per station: outer-, outer+, inner-, inner+
          for (const [p, q] of [[0, 1], [2, 3], [0, 2], [1, 3]]) I.push(v + p, w + p, v + q, v + q, w + p, w + q); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
    };
    const r1 = new THREE.Mesh(build(ribs, 0.16, 0.26), steel), r2 = new THREE.Mesh(build(heavy, 0.34, 0.42), steel);
    for (const m of [r1, r2]) { m.castShadow = true; m.receiveShadow = true; m.name = 'isl-tube:ribs'; gRoot.add(m); }
    // a black rubber gasket where every rib meets the glass, and bolt heads in two rows along the heavy frames (the segment joints)
    const gk = new THREE.Mesh(build(ribs.concat(heavy), 0.42, 0.03), new THREE.MeshStandardMaterial({ color: 0x111314, roughness: 0.7, side: THREE.DoubleSide })); gk.name = 'isl-tube:gaskets'; gRoot.add(gk);
    const bolts = []; for (const s of heavy) { const i = iOf(s), h = tr.heading(s); for (let k = 2; k <= 46; k++) { const th = Math.PI * k / 48, A1 = a(i) - 0.03 - 0.42, B1 = b - 0.03 - 0.42;
      for (const f of [-0.12, 0.12]) { const t = -A1 * Math.cos(th), yy = TUBE.PARA + B1 * Math.sin(th), p = road.pose(s + f, t, {}); bolts.push([p.x, tr.y(s) + yy, p.z, h, th]); } } }
    const bg = new THREE.SphereGeometry(0.026, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), bm = new THREE.InstancedMesh(bg, steel, bolts.length), BM = new THREE.Matrix4();   // dome heads
    bolts.forEach((q, k) => { BM.makeTranslation(q[0], q[1], q[2]); bm.setMatrixAt(k, BM); });
    bm.name = 'isl-tube:bolts'; gRoot.add(bm);
    // spine and purlins: round steel tubes along the vault
    const tubeAlong = (th, r) => { const pts = []; for (let i = ig0; i <= ig1; i += 2) { const h = tr.head[i], rx = -Math.cos(h), rz = Math.sin(h), t = -(a(i) - 0.33) * Math.cos(th), yy = TUBE.PARA + (b - 0.33) * Math.sin(th); pts.push(new THREE.Vector3(tr.px[i] + rx * t, y(i) + yy, tr.pz[i] + rz * t)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, r, 8, false); };
    for (const [th, r] of [[Math.PI / 2, 0.11], [Math.PI * 0.27, 0.07], [Math.PI * 0.73, 0.07]]) { const m = new THREE.Mesh(tubeAlong(th, r), steel); m.castShadow = true; m.name = 'isl-tube:purlin'; gRoot.add(m); }
  }
  // light: a cool LED line under the parapet's lip both sides, uplights at the rib feet, and the stand-in sources for the road
  const ledMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.93, 1.0).multiplyScalar(2.6), fog: false, toneMapped: true });
  { const led = []; for (const sd of [-1, 1]) led.push(sweep(tr, ig0, ig1, (i) => { const t = sd * (rw(i) + W - 0.005), Y = y(i) + TUBE.PARA - 0.14; return [[t, Y], [t, Y + 0.05]]; }, sd > 0));
    const lm = new THREE.Mesh(mergeInto(led), ledMat); lm.name = 'isl-tube:led'; gRoot.add(lm);
    const ups = []; for (let s = Z.g0 + 1.0, k = 0; s < Z.g1 - 0.5; s += TUBE.RIB, k++) for (const sd of [-1, 1]) { const p = road.pose(s, sd * (rw(iOf(s)) + W + 0.22), {}); ups.push([p.x, tr.y(s) + TUBE.PARA + 0.03, p.z, tr.heading(s)]); }
    const um = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.05, 0.14), ledMat, ups.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0);
    ups.forEach((u, k) => { M.compose(new THREE.Vector3(u[0], u[1], u[2]), Q.setFromAxisAngle(U, u[3]), new THREE.Vector3(1, 1, 1)); um.setMatrixAt(k, M); }); um.name = 'isl-tube:uplights'; gRoot.add(um);
    const spots = []; for (let s = Z.g0 + 8, k = 0; s < Z.g1 - 4; s += 14, k++) { const p = road.pose(s, (k % 2 ? 1 : -1) * (rw(iOf(s)) - 0.5), {}); spots.push(new THREE.Vector3(p.x, tr.y(s) + 3.6, p.z)); }
    tunnelLight(level, spots, 22, 16, 4);
  }
  // the box lighting: the user's LED tunnel fittings in two rows on the soffit, close-set in the entrance zones
  { const strips = [], spots = [];
    for (const [sa, sb] of [[Z.pA, Z.g0], [Z.g1, Z.pB]]) {
      for (let s = sa + 2, k = 0; s < sb - 1; k++) {
        const i = iOf(s), Y = y(i) + TUBE.ROOF, fw = new THREE.Vector3(Math.sin(tr.head[i]), tr.grade(s), Math.cos(tr.head[i])).normalize();   // [tube2] along the sloped soffit, not level off it
        for (const t of [-rw(i) * 0.42, rw(i) * 0.42]) { const p = road.pose(s, t, {}); strips.push({ p: new THREE.Vector3(p.x, Y - 0.02, p.z), fwd: fw, down: new THREE.Vector3(-fw.x * fw.y, -1 + fw.y * fw.y, -fw.z * fw.y).normalize(), drop: 0.03 }); }   // [tube2] flush on the roof, square to it
        if (k % 2 === 0) { const c = road.pose(s, 0, {}); spots.push(new THREE.Vector3(c.x, Y - 1.2, c.z)); }
        const fromMouth = Math.min(s - Z.pA, Z.pB - s); s += fromMouth < 30 ? 7 : 11;   // [tube2] fewer fittings, none overlapping (was 3.2 / 6.4 m)
      }
    }
    await tunnelBars(level, A, strips, { root, name: 'isl-tube:box' });
    tunnelLight(level, spots, 30, 20, 4);   // [tube2] brighter
  }

  // ---- the car's ground and walls through the whole section: the concrete margin is flat to the wall face; no edge lip in here
  { const sA = Z.s0, sB = Z.s1, prevY = road.opts.edgeY, prevU = road.opts.edgeLipU;
    road.opts.edgeY = (s, d, yRoad, trk, Tr, x, z) => { const w = tr.wrap(s); if (w >= sA - 0.5 && w <= sB + 0.5) return d < W + 0.6 ? yRoad : yRoad + 1.2; return prevY ? prevY(s, d, yRoad, trk, Tr, x, z) : null; };
    road.opts.edgeLipU = (s, d) => { const w = tr.wrap(s); if (w >= sA - 0.5 && w <= sB + 0.5) return -1; return prevU ? prevU(s, d) : null; };
    road.wallLine(ic0, ic1, (i) => rw(i) + W);
    // the edge lip the road laid along the paved edge does not run into the cut (it is not in the car's ground in here)
    // (nor a little way past each end, where the shallow cut's ground rose under it)
    const lA = sA - 12, lB = sB + 12;
    if (road.lipNo) for (let i = iOf(lA); i <= iOf(lB); i++) road.lipNo[i] = 1;
    if (road.lipMesh) { const g = road.lipMesh.geometry, p = g.attributes.position, ix = g.index.array, keep = [], q = {};
      for (let k = 0; k < ix.length; k += 3) { const v = ix[k]; tr.project(p.getX(v), p.getZ(v), -1, q); const w = tr.wrap(q.s); if (w >= lA && w <= lB) continue; keep.push(ix[k], ix[k + 1], ix[k + 2]); }
      g.setIndex(keep); }
    // the camera's ground in the boxes and the glass is the road (the hillside and the sea floor over and round it are not)
    const prevCam = road.opts.camGround, pq = {};
    road.opts.camGround = (x, z, T) => { tr.project(x, z, level.focusS ?? -1, pq); const w = tr.wrap(pq.s); if (w >= Z.pA - 2 && w <= Z.pB + 2 && pq.d < rw(iOf(pq.s)) + W + 0.5) return tr.y(pq.s); return prevCam ? prevCam(x, z, T) : T.height(x, z); };
  }

  // ---- the terrain is cut away inside the boxes and the glass (its coarse rings must not show through the walls or the vault)
  if (level.terrain && level.terrain.material) {
    const MAXS = 64, segs = [], ys = []; const sA = Z.pA - 2, sB = Z.pB + 2, nseg = Math.min(MAXS, Math.ceil((sB - sA) / 10));
    for (let k = 0; k < nseg; k++) { const s0 = sA + (sB - sA) * k / nseg, s1 = sA + (sB - sA) * (k + 1) / nseg, gl = (s0 + s1) / 2 > Z.g0 + 1 && (s0 + s1) / 2 < Z.g1 - 1;
      // a box: the ground inside its walls from under the floor to over the roof; the glass: only inside the vault, over the road
      segs.push(new THREE.Vector4(tr.x(s0), tr.z(s0), tr.x(s1), tr.z(s1))); ys.push(gl ? new THREE.Vector4(tr.y(s0), tr.y(s1), a(iOf(s0)) - 0.1, 1) : new THREE.Vector4(tr.y(s0), tr.y(s1), rw(iOf(s0)) + W + 0.8, 0)); }
    while (segs.length < MAXS) { segs.push(new THREE.Vector4(1e7, 1e7, 1e7, 1e7)); ys.push(new THREE.Vector4()); }
    let bx = [Infinity, Infinity, -Infinity, -Infinity]; for (const S of segs) if (S.x < 1e6) { bx = [Math.min(bx[0], S.x, S.z), Math.min(bx[1], S.y, S.w), Math.max(bx[2], S.x, S.z), Math.max(bx[3], S.y, S.w)]; }
    const TU = { uTbSeg: { value: segs }, uTbY: { value: ys }, uTbBox: { value: new THREE.Vector4(bx[0] - 12, bx[1] - 12, bx[2] + 12, bx[3] + 12) } };
    chainCompile(level.terrain.material, (sh) => {
      if (!sh.fragmentShader.includes('varying vec3 vAtW')) return;
      Object.assign(sh.uniforms, TU);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 uTbSeg[${MAXS}]; uniform vec4 uTbY[${MAXS}]; uniform vec4 uTbBox;`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          { vec2 q = vAtW.xz; if (q.x > uTbBox.x && q.y > uTbBox.y && q.x < uTbBox.z && q.y < uTbBox.w) for (int k = 0; k < ${MAXS}; k++) {
              vec4 S = uTbSeg[k]; vec2 ab = S.zw - S.xy; float h = clamp(dot(q - S.xy, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0); float yr = mix(uTbY[k].x, uTbY[k].y, h);
              vec2 lim = uTbY[k].w > 0.5 ? vec2(-0.2, ${(TUBE.CROWN + 0.5).toFixed(2)}) : vec2(-1.6, ${(TUBE.ROOF + TUBE.SLAB).toFixed(2)});
              if (distance(q, S.xy + ab * h) < uTbY[k].z && vAtW.y < yr + lim.y && vAtW.y > yr + lim.x) discard; } }`);
    }, 'islTubeCut');
  }

  // ---- from above the water the sea sheet is opaque: the tube shows through it as a darker, ribbed band on the sea floor's colour
  let veil = null;
  { const P = [], UV = [], I = [], n = 6;
    for (let i = ig0 - 3; i <= ig1 + 3; i++) { const h = tr.head[i], rx = -Math.cos(h), rz = Math.sin(h), A0 = a(Math.min(ig1, Math.max(ig0, i))) + 3.5; for (let k = 0; k <= n; k++) { const t = -A0 + 2 * A0 * k / n; P.push(tr.px[i] + rx * t, seaY + 0.3, tr.pz[i] + rz * t); UV.push(i * ds, k / n); } }
    for (let r = 0; r < ig1 - ig0 + 6; r++) for (let k = 0; k < n; k++) { const v = r * (n + 1) + k, w = v + n + 1; I.push(v, w, v + 1, v + 1, w, w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
    const m = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false, uniforms: { uOn: { value: 1 }, uS: { value: new THREE.Vector2(Z.g0, Z.g1) } },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 vUv; varying vec3 vW; uniform float uOn; uniform vec2 uS;
        // seen down through clear water: the pale sand bank the tube lies on (turquoise), the glass vault paler still with a bright
        // crown line, its feet as two dark lines, the ribs faint across it, the ripples of the surface breaking it all up
        float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float nz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main(){ float x = abs(vUv.y - 0.5) * 2.0, xe = 0.62;
          float ends = smoothstep(uS.x - 4.0, uS.x + 6.0, vUv.x) * (1.0 - smoothstep(uS.y - 6.0, uS.y + 4.0, vUv.x));
          float wob = (nz(vW.xz * 0.6) - 0.5) * 0.05; x += wob;
          float bank = 1.0 - smoothstep(0.5, 1.0, x), vault = 1.0 - smoothstep(xe - 0.04, xe, x), crown = exp(-x * x * 120.0), foot = exp(-pow((x - xe) / 0.03, 2.0));
          float rib = (1.0 - smoothstep(0.02, 0.06, abs(fract(vUv.x / 4.0 - 0.25) - 0.5) * 2.0 - 0.93)) * vault;
          float d = length(vW - cameraPosition), far = 1.0 - smoothstep(500.0, 1400.0, d);
          vec3 c = vec3(0.32, 0.86, 0.82); c = mix(c, vec3(0.62, 0.92, 0.92), vault * 0.6); c = mix(c, vec3(0.9, 1.0, 1.0), crown * 0.7); c = mix(c, vec3(0.05, 0.25, 0.3), max(foot, rib * 0.5));
          float a = (bank * 0.3 + vault * 0.18 + crown * 0.25 + foot * 0.35 + rib * 0.12) * (0.85 + 0.3 * nz(vW.xz * 0.25));
          gl_FragColor = vec4(c, a * ends * far * uOn); }` });
    veil = new THREE.Mesh(g, m); veil.name = 'isl-tube:from-above'; veil.renderOrder = 3; veil.frustumCulled = false; root.add(veil); }

  // ---- under the sea: the dressing round the glass, the light, the surface seen from below
  const boxPts = [];   // [tube2] points along both boxes (every 3 m, radius past the walls) where the sea surface sits inside them
  for (const [sa, sb] of [[Z.pA, Z.g0 + 1], [Z.g1 - 1, Z.pB]]) for (let s = sa; s <= sb && boxPts.length < 96; s += 3) { const i = iOf(s); if (tr.y(s) + TUBE.ROOF + TUBE.SLAB > seaY - 0.5) boxPts.push(new THREE.Vector4(tr.x(s), tr.z(s), rw(i) + W + 1.2, 1)); }
  if (!boxPts.length) boxPts.push(new THREE.Vector4(0, 0, 0, 0));
  const uw = await dressSea(level, A, seaY, root, { ig0, ig1, a, iOf, boxPts });

  // ---- the light: the sky fades in the boxes; in the glass the sun comes down through the water (atmos.js uAtUW)
  { const hemi = level.hemi, scn = level.scene, h0 = hemi ? hemi.intensity : 1, hc0 = hemi ? hemi.color.clone() : null, hg0 = hemi ? hemi.groundColor.clone() : null, e0 = level.env.envIntensity ?? (level.env.hdrSky ? 1 : 0.5);
    const U = ATMOS.uniforms, pq = {}, ax = new THREE.Vector3(), tint = new THREE.Color(0.62, 0.9, 0.95), gtint = new THREE.Color(0.22, 0.36, 0.34); let kSky = 1, kUW = 0, tint0 = null;
    // the sun under the sea: dimmed and tinted for the camera's depth (so the car, which is lit by its own shaders, takes it too);
    // the world's materials add the depth difference and the caustic net (atmos.js atUWSun)
    const sun = level.sun, sun0 = sun ? { c: sun.color.clone(), i: sun.intensity } : null, sunC = new THREE.Color();
    // caustics on the car: its materials are its own (no atmosphere patch), so the same caustic net is added to them here, gated by
    // the same uniform (off everywhere but in the glass). Patched once per car model, when it first shows up (the countdown).
    const carMats = CAR_MATS; let carRoot = null, carLook = 0;
    const patchCar = (o) => { o.traverse((m) => { if (!m.isMesh) return; for (const mt of [].concat(m.material)) { if (!mt || carMats.has(mt) || !mt.isMeshStandardMaterial || mt.transparent) continue; carMats.add(mt);
      const prev = mt.onBeforeCompile, prevKey = mt.customProgramCacheKey, own = Object.prototype.hasOwnProperty.call(mt, 'customProgramCacheKey') ? prevKey : null;
      mt.onBeforeCompile = function (sh, r) { if (prev) prev.call(this, sh, r); if (sh.vertexShader.includes('vCwP') || sh.fragmentShader.includes('uAtUW,')) return;   // already in: a second visit to the island, or a material copied from a patched one (the doubled patch did not compile: no paint, chrome or lamps)
        sh.uniforms.uAtUW = U.uAtUW; sh.uniforms.uAtSunDir = U.uAtSunDir;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCwP;').replace('#include <project_vertex>', '#include <project_vertex>\nvCwP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vCwP; uniform vec4 uAtUW; uniform vec3 uAtSunDir;
          float cwC(vec2 p, float t){ vec2 i = p; float c = 1.0; for (int n = 0; n < 4; n++) { float tt = t * (1.0 - 3.5 / float(n + 1)); i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / 0.005), p.y / (cos(i.y + tt) / 0.005))); } c = 1.17 - pow(c / 4.0, 1.4); return pow(abs(c), 7.0); }`)
          .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          if (uAtUW.x > 0.0 && vCwP.y < uAtUW.y) { float d = uAtUW.y - vCwP.y; vec2 q = vCwP.xz + uAtSunDir.xz / max(uAtSunDir.y, 0.2) * d;
            float cs = cwC(mod(q * 1.45, 6.2831853) - 250.0, uAtUW.z * 0.55) * 0.6 + cwC(mod(q * 0.8 + 1.7, 6.2831853) - 250.0, uAtUW.z * 0.4 + 3.0) * 0.4;
            float k = mix(1.0, 0.62 + cs * uAtUW.w * 0.74, uAtUW.x); reflectedLight.directDiffuse *= k; reflectedLight.directSpecular *= mix(1.0, 0.8 + cs * 1.2, uAtUW.x); }`); };
      mt.customProgramCacheKey = function () { const k = String(own ? own.call(this) : (prevKey ? prevKey.call(this) : '')); return k.endsWith('|isltubeCar') ? k : k + '|isltubeCar'; };
      mt.needsUpdate = true; } }); };
    level.tubeUW = () => kUW;
    level.updaters.push((dt, t, cam) => {
      dt = Math.min(dt || 0.016, 0.1); const s = level.focusS ?? -1e9, w = tr.wrap(s);
      // sky: 1 in the open, fading over the first metres of a box (the glass lets the sea's light in)
      let sky = 1; if (w > Z.pA - 4 && w < Z.pB + 4 && !(w > Z.g0 && w < Z.g1)) { const d = Math.max(0, Math.min(w - Z.pA, Z.pB - w, Math.abs(w - Z.g0), Math.abs(w - Z.g1))); sky = 0.12 + 0.88 * Math.exp(-d / 8); }
      // under water: the camera inside the glass, or in a box within sight of it
      let want = 0; if (cam) { tr.project(cam.position.x, cam.position.z, s, pq); const cw = tr.wrap(pq.s); if (cw > Z.g0 - 14 && cw < Z.g1 + 14 && pq.d < rw(iOf(pq.s)) + W + 1 && cam.position.y < tr.y(pq.s) + TUBE.CROWN + 0.5) want = smooth(Z.g0 - 14, Z.g0 + 2, cw) * (1 - smooth(Z.g1 - 2, Z.g1 + 14, cw)); }
      kSky += (sky - kSky) * Math.min(1, dt * 3); kUW += (want - kUW) * Math.min(1, dt * 4); if (Math.abs(kUW - want) < 0.002) kUW = want;
      const inG = cam && pq.s >= Z.g0 && pq.s <= Z.g1;
      U.uAtUW.value.set(kUW, seaY, t || 0, 4.6);
      if (kUW > 0 && cam) { const sC = pq.s, h = tr.heading(sC), gr = tr.grade(sC); ax.set(Math.sin(h), gr, Math.cos(h)).normalize(); U.uAtUWd.value.set(ax.x, ax.y, ax.z, Math.max(0, seaY - tr.y(sC) - 1.0)); U.uAtUWa.value.set(tr.x(sC), tr.y(sC) + (inG ? TUBE.PARA + 0.3 : 3.1), tr.z(sC), inG ? 5.9 : 7.6); }
      if (sun && sun0) {   // clear shallow tropical water: the sun comes through barely cooled (the road and the car keep their colours);
        // the blue-green belongs to the water outside (the fog beyond the glass) and to whatever lies deeper than the camera
        sunC.setRGB(0.86, 0.97, 1.0); sun.color.copy(sun0.c).lerp(sunC.multiply(sun0.c), kUW); sun.intensity = sun0.i * (1 - 0.12 * kUW);
      }
      // the car (found by its paint, re-checked every 2 s: a new car swaps the model)
      carLook -= dt; if (carLook <= 0) { carLook = 2; if (!carRoot || !carRoot.parent) { carRoot = null; const sc = level.scene; if (sc) for (const ch of sc.children) { let hit = false; ch.traverse((m) => { if (!hit && m.isMesh && /body_paint/.test(m.name || '')) hit = true; }); if (hit) { carRoot = ch; break; } } } if (carRoot) patchCar(carRoot); }
      const k = Math.min(kSky, 1 - 0.2 * kUW);
      if (hemi) { hemi.intensity = h0 * (0.22 + 0.78 * k); if (hc0) { hemi.color.copy(hc0).lerp(tint, kUW * 0.45); hemi.groundColor.copy(hg0).lerp(gtint, kUW * 0.45); } }
      if (scn) scn.environmentIntensity = e0 * (0.25 + 0.75 * k);
      const gu = level.renderer && level.renderer.grade && level.renderer.grade.uShadowTint; if (gu) { if (!tint0) tint0 = gu.value.clone(); gu.value.copy(tint0).multiplyScalar(Math.min(kSky, 1 - kUW * 0.3)); }
      gRoot.visible = true;   // [tube2] the glass run always drawn (it popped in on the approach)
      const cov = cam && tr.wrap(pq.s) > Z.pA - 1 && tr.wrap(pq.s) < Z.pB + 1 && cam.position.y < tr.y(pq.s) + TUBE.ROOF;   // [tube2] under the box roof or the glass
      uw.update(dt, t || 0, cam, cov ? kUW : 0); if (veil) veil.material.uniforms.uOn.value = cam && cam.position.y > seaY ? 1 : 0;
    });
  }
  return { cut: Math.round((Z.pA - Z.s0) + (Z.s1 - Z.pB)), box: Math.round((Z.g0 - Z.pA) + (Z.pB - Z.g1)), glass: Math.round(Z.g1 - Z.g0), ribs: Math.round((Z.g1 - Z.g0) / TUBE.RIB) };
}

// ---------------------------------------------------------------- the sea round the glass
// Seen only from inside the tube (it is hidden the rest of the time): rocks and weed on the sand, a few fish schools wheeling
// slowly past, a turtle on a slow loop beside the vault, crabs and gobies on the bottom, shafts of light from the surface, the
// surface itself from below (bright in Snell's window, dark beyond), and a wall of water colour past the fog's reach.
async function dressSea(level, A, seaY, tubeRoot, G) {
  const tr = level.track, T = level.terrain, root = new THREE.Group(); root.name = 'isl-tube:sea'; root.visible = false; level.root.add(root);
  const { ig0, ig1 } = G, ds = tr.ds, Z = tr.tube;
  const pts = []; for (let i = ig0; i <= ig1; i += 2) pts.push([tr.px[i], tr.pz[i], tr.py[i], tr.head[i]]);
  let cx = 0, cz = 0; for (const p of pts) { cx += p[0]; cz += p[1]; } cx /= pts.length; cz /= pts.length;
  const ground = (x, z) => (T ? T.height(x, z) : -10);
  const nearTube = (x, z) => { let d = 1e9; for (const p of pts) d = Math.min(d, Math.hypot(p[0] - x, p[1] - z)); return d; };
  // spots on the sea floor at 9..70 m from the tube, under water
  const spot = (k, dMin, dMax) => { for (let tries = 0; tries < 12; tries++) { const p = pts[Math.floor(rnd(k * 3.1 + tries * 7.7) * pts.length)], side = rnd(k * 5.3 + tries) < 0.5 ? -1 : 1, d = dMin + rnd(k * 9.7 + tries * 3.3) * (dMax - dMin), h = p[3], al = (rnd(k * 2.2 + tries) - 0.5) * 8;
    const x = p[0] - Math.cos(h) * side * d + Math.sin(h) * al, z = p[1] + Math.sin(h) * side * d + Math.cos(h) * al, gy = ground(x, z);
    if (gy < seaY - 3 && nearTube(x, z) > Math.max(dMin * 0.8, 7.4)) return [x, gy, z]; } return null; };
  // rocks: the island's own lava blocks, half sunk in the sand
  const rocks = [[], []]; for (let k = 0; k < 48; k++) { const p = spot(k + 11, k < 20 ? 8.5 : 12, k < 20 ? 16 : 40); if (!p) continue; const sc = 0.6 + Math.pow(rnd(k * 4.7), 2) * 2.4; if (nearTube(p[0], p[2]) < 7.2 + sc * 1.1) continue; rocks[k % 2].push([p[0], p[1] - 0.35 * sc, p[2], rnd(k * 6.1) * 6.28, sc, null, 0]); }
  // the berm's ends: rock armour heaped round the boxes where they run out under the sea floor
  for (const sg of [Z.g0, Z.g1]) for (let k = 0; k < 18; k++) { const out = sg === Z.g0 ? 1 : -1, s = sg + out * (1 + rnd(k * 3.7 + sg) * 12), side = k % 2 ? 1 : -1, sc = 0.8 + rnd(k * 2.3 + sg) * 1.4, t = side * (G.a(G.iOf(s)) + 0.9 + sc * 0.9 + rnd(k * 5.1 + sg) * 7), p = tr.x(s) - Math.cos(tr.heading(s)) * t, q = tr.z(s) + Math.sin(tr.heading(s)) * t, gy = ground(p, q);
    if (gy > seaY - 1.5 || gy > tr.y(s) + 0.5) continue; rocks[k % 2].push([p, gy - 0.3 * sc, q, rnd(k * 7.7 + sg) * 6.28, sc, null, 0]); }
  let nRocks = 0; for (const [k, nm] of [[0, 'lavarock_hd'], [1, 'lava_aa2']]) { try { nRocks += await instProp({ ...level, root }, A, nm, rocks[k], { chunk: 60, far: 110, lod: nm + '_lod', lodDist: 24 }); } catch (e) { /* none */ } }
  // weed: ribbon blades in clumps round the rocks and on the sand, swaying with the swell
  const weedMats = []; const weed = makeWeed(); weedMats.push(weed.mat); { const list = [];
    for (const r of rocks[0].concat(rocks[1])) { const n = 3 + Math.floor(rnd(r[0]) * 5); for (let j = 0; j < n; j++) { const a2 = rnd(r[0] + j) * 6.28, d = r[4] * (0.6 + rnd(r[2] + j) * 0.9), x = r[0] + Math.cos(a2) * d, z = r[2] + Math.sin(a2) * d; if (nearTube(x, z) < 7.4) continue; list.push([x, ground(x, z) - 0.05, z, rnd(x + z) * 6.28, 0.6 + rnd(x * 1.3) * 1.1, rnd(z * 2.1)]); } }
    for (let k = 0; k < 200; k++) { const p = spot(k * 2 + 501, 7.2, k < 90 ? 14 : 40); if (p) list.push([p[0], p[1] - 0.05, p[2], rnd(k * 1.9) * 6.28, 0.35 + rnd(k * 2.7) * 0.6, rnd(k * 3.9)]); }
    const im = new THREE.InstancedMesh(weed.geo, weed.mat, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), ph = new Float32Array(list.length);
    list.forEach((w, k) => { M.compose(V.set(w[0], w[1], w[2]), Q.setFromAxisAngle(UP, w[3]), S.set(w[4], w[4] * (0.8 + w[5] * 0.6), w[4])); im.setMatrixAt(k, M); ph[k] = w[5] * 6.28; });
    im.geometry.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1)); im.name = 'isl-tube:weed'; im.castShadow = false; im.receiveShadow = true; root.add(im); }
  // fish: schools of mullet and silversides wheeling on slow loops beside and over the tube; gobies on the sand
  const fishParts = async (nm) => { try { return await A.loadPropMeshes(nm); } catch (e) { return []; } };
  const [mullet, mulletLo, silver, goby, crab] = await Promise.all([fishParts('sea_mullet'), fishParts('sea_mullet_lo'), fishParts('sea_silverfish'), fishParts('sea_goby'), fishParts('sea_crab')]);   // the far schools use the 900-triangle mullet
  const swimU = { uSwT: { value: 0 } };
  const swimMat = (m) => { const mm = m.clone(); mm.roughness = 0.32; mm.metalness = 0.35; mm.envMapIntensity = 1.6; if (mm.map) { mm.emissiveMap = mm.map; mm.emissive = new THREE.Color(0.22, 0.3, 0.32); } return chainCompile(mm, (sh) => { Object.assign(sh.uniforms, swimU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPh; uniform float uSwT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float tail = smoothstep(0.25, -0.5, transformed.z); transformed.x += sin(transformed.z * 7.0 - uSwT * 9.0 * (0.8 + 0.4 * fract(aPh * 3.1)) + aPh) * (0.03 + 0.11 * tail * tail); }`); }, 'isltube-swim'); };
  const schools = [];
  const mkSchool = (parts, n, len, k) => { if (!parts.length) return;
    const ims = parts.map((p) => { const im = new THREE.InstancedMesh(p.geometry, swimMat(p.material), n); im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false; im.name = 'isl-tube:fish'; root.add(im); return im; });
    const ph = new Float32Array(n), off = []; for (let j = 0; j < n; j++) { ph[j] = rnd(k * 31 + j) * 6.28; const r = Math.pow(rnd(k * 7 + j * 1.3), 0.6); const a2 = rnd(k * 3 + j * 2.1) * 6.28, e = (rnd(k + j * 5.7) - 0.5) * 2; off.push([Math.cos(a2) * r * 3.2, e * 1.1, Math.sin(a2) * r * 2.2, 0.8 + rnd(j * 1.7 + k) * 0.4]); }
    for (const im of ims) { im.geometry = im.geometry.clone(); im.geometry.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1)); }
    // a loop: round a centre near the tube, at mid water, leaning
    const c = pts[Math.floor((0.15 + 0.7 * rnd(k * 9.1)) * pts.length)], side = k % 2 ? 1 : -1, h = c[3], d = 10 + rnd(k * 4.4) * 7;
    const ccx = c[0] - Math.cos(h) * side * d, ccz = c[1] + Math.sin(h) * side * d, gy = ground(ccx, ccz), cy = Math.min(seaY - 2.4, Math.max(gy + 1.6, c[2] + 1.4 + rnd(k) * 3.4));
    schools.push({ ims, n, len, off, cx: ccx, cz: ccz, cy, rx: 7 + rnd(k * 2) * 8, rz: 5 + rnd(k * 3) * 6, sp: (0.045 + rnd(k * 5) * 0.03) * (rnd(k * 8) < 0.5 ? 1 : -1), ph: rnd(k * 6) * 6.28, gy });
  };
  const lo = mulletLo.length ? mulletLo : mullet;
  // a few wider schools further out (depth in the water), then the ones you notice: a school every ~35 m along the glass, swimming
  // its length 3-6 m outside it at mid height on long loops, alternate sides, the nearest in the full-detail mullet
  mkSchool(lo, 30, 0.55, 1); mkSchool(lo, 24, 0.5, 2);
  [0.07, 0.19, 0.31, 0.44, 0.56, 0.69, 0.81, 0.93].forEach((f, q) => { const k = 11 + q, big = q % 2 === 0;
    mkSchool(q === 3 ? silver : big ? mullet : lo, q === 3 ? 10 : big ? 22 : 18, q === 3 ? 0.62 : 0.55 + rnd(k) * 0.2, k); const S = schools[schools.length - 1]; if (!S) return;
    const c = pts[Math.min(pts.length - 1, Math.floor(f * pts.length))], sd = q % 2 ? 1 : -1, lat = G.a(G.iOf(Z.g0)) + 2.0 + 1.6 + 1.5 + rnd(k * 3.3) * 2.0;   // its nearest fish 2 m or more outside the glass
    S.cx = c[0] - Math.cos(c[3]) * sd * lat; S.cz = c[1] + Math.sin(c[3]) * sd * lat; S.ro = c[3]; S.cy = Math.min(seaY - 2.2, c[2] + 1.9 + rnd(k * 1.7) * 2.2); S.gy = ground(S.cx, S.cz);
    S.rx = 14 + rnd(k * 2.2) * 8; S.rz = 1.6; S.spread = 0.45; S.sp = (0.07 + rnd(k * 5.1) * 0.04) * (rnd(k * 7.7) < 0.5 ? 1 : -1); });
  // gobies and crabs on the sand, near the glass
    const place = (parts, n, sc, k0, name, yOff) => { if (!parts.length) return; const L = []; for (let k = 0; k < n; k++) { const p = spot(k * 13 + k0, 7.5, 16); if (p) L.push([p[0], p[1] + yOff * sc, p[2], rnd(k * 5.5 + k0) * 6.28, sc * (0.8 + rnd(k + k0) * 0.4)]); }
    for (const part of parts) { const im = new THREE.InstancedMesh(part.geometry, part.material, L.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
      L.forEach((q, j) => { M.compose(V.set(q[0], q[1], q[2]), Q.setFromAxisAngle(UP, q[3]), S.setScalar(q[4])); im.setMatrixAt(j, M); }); im.castShadow = true; im.receiveShadow = true; im.name = name; root.add(im); } };
  // ---- a reef along the long curve: coral heads (the mossy boulder scan, tinted and capped), purple and orange sea fans, sea whips and
  // tube sponges in clumps on both sides, 2-14 m outside the glass, thickest where the curve swings out into the bay
  let nReef = 0;
  if (Z.c0 != null) {
    const heads = [[], [], [], []], fans = [], whips = [], tubes = [], HC = [0xe8a08c, 0xd9b45a, 0xb08fd0, 0x9cc07a];
    for (let s = Z.c0 - 10, k = 0; s < Z.c1 + 10; s += 2.6, k++) for (const sd of [-1, 1]) {
      if (rnd(k * 3.1 + sd) < 0.25) continue;
      const i = G.iOf(s), h = tr.heading(s), lat = G.a(i) + 2.2 + Math.pow(rnd(k * 5.7 + sd), 1.6) * 12, al = (rnd(k * 2.3 + sd) - 0.5) * 2.4;
      const x = tr.x(s) - Math.cos(h) * sd * lat + Math.sin(h) * al, z = tr.z(s) + Math.sin(h) * sd * lat + Math.cos(h) * al, gy = ground(x, z); if (gy > seaY - 2.5) continue;
      const sc = 0.18 + rnd(k * 7.1 + sd) * 0.34;
      if (nearTube(x, z) > G.a(i) + 1.0 + sc * 2.6) heads[k % 4].push([x, gy - 0.25 * sc, z, rnd(k * 9.3 + sd) * 6.28, sc, null, 0]);
      for (let j = 0; j < 4; j++) {   // what grows round it
        const a2 = rnd(k * 1.3 + j + sd) * 6.28, d = 0.9 + rnd(k * 4.4 + j + sd) * 2.4, px = x + Math.cos(a2) * d, pz = z + Math.sin(a2) * d; if (nearTube(px, pz) < G.a(i) + 0.9) continue;
        const py = ground(px, pz), r = rnd(k * 8.8 + j * 3 + sd);
        if (r < 0.32) fans.push([px, py - 0.05, pz, rnd(k + j * 5 + sd) * 6.28, 0.7 + rnd(k * 2 + j) * 0.9, rnd(k * 3 + j) < 0.5 ? 0 : 1]);
        else if (r < 0.62) whips.push([px, py - 0.05, pz, rnd(k * 6 + j) * 6.28, 0.45 + rnd(k * 4 + j) * 0.5, rnd(k * 9 + j)]);
        else tubes.push([px, py - 0.05, pz, 0.06 + rnd(k * 5 + j) * 0.07, 0.35 + rnd(k * 6 + j) * 0.8, rnd(k * 2.6 + j) < 0.5 ? 0xb46ad8 : 0xe0b040]);
      }
    }
    for (let q = 0; q < 4; q++) { try { nReef += await instProp({ ...level, root }, A, 'boulder_moss', heads[q], { chunk: 60, far: 110, tintAll: HC[q], matte: true, lodDist: 22 }); } catch (e) { /* none */ } }
    // sea fans: a flat lattice of branches on a short stem, side-on to the current, a slow sway
    const fan = makeFan();
    { const im = new THREE.InstancedMesh(fan.geo, fan.mat, fans.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sx = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), ph = new Float32Array(fans.length), C = new THREE.Color();
      fans.forEach((f, j) => { M.compose(V.set(f[0], f[1], f[2]), Q.setFromAxisAngle(UP, f[3]), Sx.set(f[4], f[4], f[4])); im.setMatrixAt(j, M); im.setColorAt(j, C.set(f[5] ? 0xd0503c : 0x9a4ec8)); ph[j] = rnd(j * 3.3) * 6.28; });
      im.geometry.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1)); im.name = 'isl-tube:fans'; im.receiveShadow = true; root.add(im); weedMats.push(fan.mat); }
    // sea whips: the weed ribbons in coral colours
    { const wm = makeWeed('coral'), im = new THREE.InstancedMesh(wm.geo, wm.mat, whips.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sx = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), ph = new Float32Array(whips.length), C = new THREE.Color();
      const WC = [0xf08a3c, 0xf2cf52, 0xd85a8a]; whips.forEach((w, j) => { M.compose(V.set(w[0], w[1], w[2]), Q.setFromAxisAngle(UP, w[3]), Sx.set(w[4], w[4] * 1.2, w[4])); im.setMatrixAt(j, M); im.setColorAt(j, C.set(WC[Math.floor(w[5] * 3)])); ph[j] = w[5] * 6.28; });
      im.geometry = im.geometry.clone(); im.geometry.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1)); im.name = 'isl-tube:whips'; root.add(im); weedMats.push(wm.mat); }
    // tube sponges: open-topped columns in small clumps, dark inside
    { const g = new THREE.CylinderGeometry(1, 0.8, 1, 10, 1, true).translate(0, 0.5, 0), m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide }), im = new THREE.InstancedMesh(g, m, tubes.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sx = new THREE.Vector3(), C = new THREE.Color();
      tubes.forEach((u, j) => { M.compose(V.set(u[0], u[1], u[2]), Q.identity(), Sx.set(u[3], u[4], u[3])); im.setMatrixAt(j, M); im.setColorAt(j, C.set(u[5])); }); im.name = 'isl-tube:sponges'; im.receiveShadow = true; root.add(im); }
    nReef += fans.length + whips.length + tubes.length;
  }
  place(goby, 18, 0.17, 901, 'isl-tube:goby', 0.08); place(crab, 9, 0.24, 977, 'isl-tube:crab', 0.4);
  // the turtle: its own swim cycle (the file's action), on a long slow loop over and round the vault
  let turtle = null; try {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const base = (import.meta.env && import.meta.env.DEV) ? '/' : ((import.meta.env && import.meta.env.BASE_URL) || './');
    const gl = await new Promise((res, rej) => new GLTFLoader().load(base + 'drift/props/sea_turtle.glb', res, undefined, rej));
    const o = gl.scene; o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; } });
    const box = new THREE.Box3().setFromObject(o), sz = box.getSize(new THREE.Vector3()), k = 1.05 / Math.max(sz.x, sz.z);
    const holder = new THREE.Group(); o.scale.setScalar(k); o.position.set(-(box.min.x + box.max.x) / 2 * k, -(box.min.y + box.max.y) / 2 * k, -(box.min.z + box.max.z) / 2 * k); holder.add(o); holder.name = 'isl-tube:turtle'; root.add(holder);
    const mixer = new THREE.AnimationMixer(o); if (gl.animations[0]) { const act = mixer.clipAction(gl.animations[0]); act.timeScale = 0.45; act.play(); }
    const c = pts[Math.floor(pts.length * 0.55)];
    const lat = G.a(G.iOf(Z.g0)) + 2.8; turtle = { holder, mixer, cx: c[0] - Math.cos(c[3]) * lat, cz: c[1] + Math.sin(c[3]) * lat, ro: c[3], cy: Math.min(seaY - 2.4, c[2] + 2.6), r: 18, rz: 2.5, fwd: sz.x > sz.z ? 'x' : 'z' };   // beside the vault at mid water, on a loop that brings it past the glass
  } catch (e) { console.warn('[isl-tube] turtle', e && e.message); }
  // light shafts from the surface: soft additive sheets, slowly drifting and breathing
  const shaftMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uT: { value: 0 }, uOn: { value: 0 }, uSea: { value: seaY } },
    vertexShader: `varying vec2 vUv; varying float vY; varying float vD; attribute float aSh; varying float vSh; void main(){ vUv = uv; vSh = aSh; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vY = w.y; vD = distance(w.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec2 vUv; varying float vY; varying float vD; varying float vSh; uniform float uT, uOn, uSea;
      float sh(float x){ return fract(sin(x * 91.3) * 43758.5453); }
      float sn(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(sh(i), sh(i + 1.0), f); }
      void main(){ float x = abs(vUv.x - 0.5) * 2.0, core = pow(1.0 - x, 1.6);
        float rays = 0.45 + 0.55 * sn(vUv.x * 14.0 + vSh * 31.0 + uT * 0.12) * sn(vUv.x * 5.0 - uT * 0.07 + vSh * 7.0);   // striations along the beam
        float down = uSea - vY, top = smoothstep(0.0, 1.2, down), fall = exp(-down * 0.07);
        float br = 0.6 + 0.4 * sin(uT * 0.37 + vSh * 6.0) * sin(uT * 0.23 + vSh * 11.0);
        float near = smoothstep(1.5, 6.0, vD) * (1.0 - smoothstep(35.0, 75.0, vD));
        float a = core * rays * top * fall * br * near * uOn * 0.95; gl_FragColor = vec4(vec3(0.75, 1.0, 0.95) * a, 1.0); }` });
  const nSh = 46, shG = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0), shafts = new THREE.InstancedMesh(shG, shaftMat, nSh), shL = [];
  { const a2 = new Float32Array(nSh); for (let k = 0; k < nSh; k++) { const pp = pts[Math.floor(rnd(k * 4.1 + 9) * pts.length)], over = k % 3 === 0, off = over ? (rnd(k * 2.7) - 0.5) * 6 : (rnd(k * 5.9) < 0.5 ? -1 : 1) * (8 + rnd(k * 3.9) * 26), x = pp[0] - Math.cos(pp[3]) * off, z = pp[1] + Math.sin(pp[3]) * off, p = [x, Math.min(ground(x, z), pp[2]) - 0.5, z];   // a third of them straight over the vault
      shL.push({ x: p[0], z: p[2], y0: p[1], w: 3.0 + rnd(k * 3.3) * 7.0, ph: rnd(k) * 6.28 }); a2[k] = rnd(k * 2.9); }
    shG.setAttribute('aSh', new THREE.InstancedBufferAttribute(a2, 1)); }
  shafts.frustumCulled = false; shafts.renderOrder = 7; shafts.name = 'isl-tube:shafts'; root.add(shafts);
  // bubbles: thin streams rising from the sand beside the glass, wobbling up to the surface
  const BS = 16, BN = 22, bubP = new Float32Array(BS * BN * 3), bubS = [], bubG = new THREE.BufferGeometry(); bubG.setAttribute('position', new THREE.BufferAttribute(bubP, 3));
  for (let k = 0; k < BS; k++) { const pp = pts[Math.floor(rnd(k * 6.1 + 3) * pts.length)], sd = k % 2 ? 1 : -1, lat = G.a(G.iOf(Z.g0)) + 0.8 + rnd(k * 2.2) * 3, x = pp[0] - Math.cos(pp[3]) * sd * lat, z = pp[1] + Math.sin(pp[3]) * sd * lat; bubS.push([x, Math.min(ground(x, z), pp[2]), z, rnd(k * 4.4) * 10]); }
  const bubM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uOn: { value: 0 } },
    vertexShader: 'uniform float uOn; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float d = -mv.z; gl_PointSize = clamp(260.0 / d * 0.03 * 10.0, 1.5, 9.0); vA = uOn * (1.0 - smoothstep(10.0, 40.0, d)); }',
    fragmentShader: 'varying float vA; void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float rim = smoothstep(0.45, 1.0, r) + 0.6 * smoothstep(0.25, 0.0, length(q - vec2(-0.35, 0.35))); gl_FragColor = vec4(vec3(0.85, 1.0, 1.0), rim * 0.75 * vA); }' });
  const bubbles = new THREE.Points(bubG, bubM); bubbles.frustumCulled = false; bubbles.renderOrder = 8; bubbles.name = 'isl-tube:bubbles'; root.add(bubbles);
  // the surface from below: Snell's window bright and rippling straight up, darker and mirror-like toward the edges
  const lidMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: false, fog: false, depthWrite: true,
    uniforms: { uT: { value: 0 }, uBx: { value: G.boxPts } },   // [tube2] the box centre line: no sea surface inside a box
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; uniform float uT; uniform vec4 uBx[${G.boxPts.length}];
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float nz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }
      float wv(vec2 q){ return nz(q * 0.35 + vec2(uT * 0.3, uT * 0.2)) + 0.5 * nz(q * 0.9 - vec2(uT * 0.5, -uT * 0.35)) + 0.25 * nz(q * 2.3 + vec2(uT * 0.8, uT * 0.6)); }
      void main(){ for (int k = 0; k < ${G.boxPts.length}; k++) { if (uBx[k].w > 0.5 && distance(vW.xz, uBx[k].xy) < uBx[k].z) discard; }
        vec3 V = normalize(vW - cameraPosition); vec2 q = vW.xz; float e = 0.12;
        float h0 = wv(q); vec2 sl = vec2(wv(q + vec2(e, 0.0)) - h0, wv(q + vec2(0.0, e)) - h0) / e * 0.5;   // the waves' slopes
        float up = clamp(V.y + dot(V.xz, sl) * 0.45, 0.0, 1.0);
        float win = smoothstep(0.63, 0.69, up);                                   // Snell's window: ~48 deg round straight up
        vec3 sky = vec3(0.85, 1.12, 1.15) * (1.0 + 0.6 * smoothstep(0.8, 1.0, up));
        float spark = pow(max(0.0, 1.0 - length(sl) * 0.7), 8.0);
        vec3 refl = vec3(0.012, 0.075, 0.09) * (0.75 + 0.7 * nz(q * 0.45 + uT * 0.12)) * (1.0 + 0.6 * length(sl));   // beyond it, the sea below mirrored
        vec3 c = mix(refl * 1.8, sky + spark * 0.8, win);
        float d = length(vW - cameraPosition), f = 1.0 - exp(-max(d - 3.0, 0.0) * 0.042);
        c = mix(c, vec3(0.06, 0.32, 0.38), f * (1.0 - win * 0.7));
        gl_FragColor = vec4(c, 1.0); }` });
  const lid = new THREE.Mesh(new THREE.CircleGeometry(320, 48).rotateX(Math.PI / 2), lidMat); lid.position.set(cx, seaY - 0.03, cz); lid.name = 'isl-tube:surface'; lid.frustumCulled = false; root.add(lid);
  // the far water: a drum of water colour round the whole bay (the fog has eaten everything before it)
  const drumMat = new THREE.ShaderMaterial({ side: THREE.BackSide, fog: false, depthWrite: true,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; void main(){ vec3 V = normalize(vW - cameraPosition); vec3 c = vec3(0.01, 0.1, 0.22) * (0.38 + 1.05 * smoothstep(-0.65, 0.9, V.y)) * 0.95; gl_FragColor = vec4(c, 1.0); }` });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(300, 300, 90, 40, 1, true), drumMat); drum.position.set(cx, seaY - 45.05, cz); drum.frustumCulled = false; drum.name = 'isl-tube:far-water'; root.add(drum);
  // the sea sheet itself is drawn from above only: hide it while the camera is under it anyway (nothing to see)
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V3 = new THREE.Vector3(), S3 = new THREE.Vector3();
  return {
    nRocks,
    update(dt, t, cam, k) {
      const on = k > 0.01; root.visible = on; if (!on) return;
      swimU.uSwT.value = t; for (const wm of weedMats) wm.userData.u.uWT.value = t; shaftMat.uniforms.uT.value = t; shaftMat.uniforms.uOn.value = k; lidMat.uniforms.uT.value = t;
      for (const S of schools) {
        const a0 = S.ph + t * S.sp, ca = Math.cos(a0), sa = Math.sin(a0);
        // the loop: an ellipse in the frame of the tube where it swims (ro: the tube's heading; long axis along the glass)
        const fx = Math.sin(S.ro || 0), fz = Math.cos(S.ro || 0), qx = -fz, qz = fx, lx0 = ca * S.rx, lz0 = sa * S.rz, lvx = -sa * S.rx * S.sp, lvz = ca * S.rz * S.sp;
        const px = S.cx + fx * lx0 + qx * lz0, pz = S.cz + fz * lx0 + qz * lz0, py = S.cy + Math.sin(t * 0.11 + S.ph) * 0.8;
        const vx = fx * lvx + qx * lvz, vz = fz * lvx + qz * lvz, yaw = Math.atan2(vx, vz);
        for (let j = 0; j < S.n; j++) {
          const o = S.off[j], wob = Math.sin(t * 0.7 + j * 1.3) * 0.35, lx = (o[0] + wob) * (S.spread || 1), lz = o[2] + Math.cos(t * 0.5 + j) * 0.3, ly = o[1] + Math.sin(t * 0.9 + j * 2.1) * 0.15;
          const cy = Math.cos(yaw), sy = Math.sin(yaw); V3.set(px + lx * cy + lz * sy, Math.max(S.gy + 0.6, py + ly), pz - lx * sy + lz * cy);
          E.set(Math.sin(t * 0.8 + j) * 0.06, yaw + Math.sin(t * 0.6 + j * 0.7) * 0.12, 0); Q.setFromEuler(E); M.compose(V3, Q, S3.setScalar(S.len * o[3]));
          for (const im of S.ims) im.setMatrixAt(j, M);
        }
        for (const im of S.ims) im.instanceMatrix.needsUpdate = true;
      }
      if (turtle) {
        turtle.mixer.update(dt);
        // a long slow loop along the glass, 2-5 m outside it: on its near side you pass it close
        const a0 = t * 0.04, fx = Math.sin(turtle.ro), fz = Math.cos(turtle.ro), lx = Math.cos(a0) * turtle.r, lz = Math.sin(a0) * turtle.rz;
        const x = turtle.cx + fx * lx - fz * lz, z = turtle.cz + fz * lx + fx * lz, yy = turtle.cy + Math.sin(t * 0.13) * 0.7;
        turtle.holder.position.set(x, yy, z); const lvx = -Math.sin(a0) * turtle.r, lvz = Math.cos(a0) * turtle.rz, vx = fx * lvx - fz * lvz, vz = fz * lvx + fx * lvz; turtle.holder.rotation.set(0, Math.atan2(vx, vz) + (turtle.fwd === 'x' ? -Math.PI / 2 : 0), Math.sin(t * 0.13 + 1.3) * 0.08);
      }
      // bubbles: each stream a string of 22, rising ~0.9 m/s, wobbling
      for (let k = 0; k < BS; k++) { const S = bubS[k], H = seaY - 0.2 - S[1]; for (let j = 0; j < BN; j++) { const u = ((t * 0.9 + S[3] + j * H / BN) % H), o = (k * BN + j) * 3; bubP[o] = S[0] + Math.sin(t * 3.1 + j * 1.7) * 0.06 * (1 + u * 0.05); bubP[o + 1] = S[1] + u; bubP[o + 2] = S[2] + Math.cos(t * 2.7 + j * 2.3) * 0.06 * (1 + u * 0.05); } }
      bubG.attributes.position.needsUpdate = true; bubM.uniforms.uOn.value = k;
      // light shafts: aligned to face the camera about the vertical, reaching from the surface to the sand
      for (let j = 0; j < shL.length; j++) { const L = shL[j], x = L.x + Math.sin(t * 0.05 + L.ph) * 3, z = L.z + Math.cos(t * 0.04 + L.ph) * 3, yaw = Math.atan2(cam.position.x - x, cam.position.z - z);
        E.set(0, yaw, 0.12 + 0.08 * Math.sin(L.ph)); Q.setFromEuler(E); M.compose(V3.set(x, L.y0, z), Q, S3.set(L.w, seaY - L.y0, 1)); shafts.setMatrixAt(j, M); }
      shafts.instanceMatrix.needsUpdate = true;
    },
  };
}
// seaweed: a clump of five ribbon blades (unit height ~1.6 m), a canvas texture with a midrib and ragged edges, swaying with the swell
function makeWeed(kind) {
  const coral = kind === 'coral';
  const P = [], UV = [], I = [], blades = 5, segs = 10;
  for (let b = 0; b < blades; b++) {
    const a = b / blades * 6.28 + rnd(b) * 0.8, hgt = 0.9 + rnd(b * 3.1) * 0.9, w = 0.07 + rnd(b * 1.7) * 0.06, lean = 0.12 + rnd(b * 2.3) * 0.25, base = P.length / 3;
    for (let k = 0; k <= segs; k++) { const v = k / segs, yy = v * hgt, r = lean * v * v, cx = Math.cos(a) * r, cz = Math.sin(a) * r, ww = w * (1 - 0.6 * v * v) * (0.6 + 0.4 * Math.sin(v * 3.14));
      for (const sd of [-1, 1]) { P.push(cx + Math.cos(a + 1.57) * ww * sd, yy, cz + Math.sin(a + 1.57) * ww * sd); UV.push(sd < 0 ? 0 : 1, v); } }
    for (let k = 0; k < segs; k++) { const v = base + k * 2; I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 256, 0, 0);
  if (coral) { gr.addColorStop(0, '#6a5a52'); gr.addColorStop(0.25, '#d8ccc0'); gr.addColorStop(1, '#ffffff'); } else { gr.addColorStop(0, '#2c2a12'); gr.addColorStop(0.35, '#4a5a1c'); gr.addColorStop(1, '#7a8a2a'); }
  x.fillStyle = gr; x.fillRect(0, 0, 64, 256);
  x.globalAlpha = coral ? 0.25 : 0.5; x.fillStyle = coral ? '#ffffff' : '#c8c070'; x.fillRect(30, 0, 4, 256); x.globalAlpha = 1;
  const id = x.getImageData(0, 0, 64, 256); for (let yy = 0; yy < 256; yy++) for (let xx = 0; xx < 64; xx++) { const e = Math.min(xx, 63 - xx) / 32, rag = 0.12 + 0.1 * Math.sin(yy * 0.37) + 0.06 * Math.sin(yy * 1.3); id.data[(yy * 64 + xx) * 4 + 3] = e < rag ? 0 : 255; }
  x.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const u = { uWT: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7, metalness: 0, color: coral ? 0xffffff : 0xb8c890 });
  m.userData.u = u;
  chainCompile(m, (sh) => { Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPh; uniform float uWT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float v = clamp(transformed.y / 1.8, 0.0, 1.0); float sw = sin(uWT * 0.9 + aPh) * 0.32 + sin(uWT * 1.7 + aPh * 2.3) * 0.1; transformed.x += sw * v * v; transformed.z += cos(uWT * 0.7 + aPh * 1.3) * 0.18 * v * v; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * 0.08;');   // light through the blade
  }, 'isltube-weed');
  return { geo: g, mat: m };
}
// a sea fan: a flat lattice of branches on a short stem, gently cupped; white so each instance takes its own colour; it sways a little
function makeFan() {
  const g = new THREE.PlaneGeometry(1, 0.9, 8, 6); g.translate(0, 0.5, 0); const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, x * x * 0.22 + (y - 0.05) * 0.06); } g.computeVertexNormals();
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.clearRect(0, 0, 256, 256); x.lineCap = 'round';
  const br = (x0, y0, a, len, w, d) => { if (d > 6 || len < 4) return; const x1 = x0 + Math.cos(a) * len, y1 = y0 - Math.sin(a) * len; x.strokeStyle = '#ffffff'; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke();
    br(x1, y1, a + 0.32 + rnd(d * 7 + x0) * 0.2, len * 0.78, w * 0.72, d + 1); br(x1, y1, a - 0.32 - rnd(d * 5 + y0) * 0.2, len * 0.78, w * 0.72, d + 1); };
  for (const a of [1.15, 1.45, 1.75, 2.05]) br(128, 250, a, 60, 6, 0);
  x.globalAlpha = 0.55; x.strokeStyle = '#ffffff'; x.lineWidth = 1.2; for (let r = 40; r < 240; r += 9) { x.beginPath(); x.arc(128, 250, r, Math.PI * 1.08, Math.PI * 1.92); x.stroke(); } x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const u = { uWT: { value: 0 } }, m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.75, metalness: 0, color: 0xffffff });
  m.userData.u = u;
  chainCompile(m, (sh) => { Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPh; uniform float uWT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float v = clamp(transformed.y, 0.0, 1.0); transformed.z += sin(uWT * 0.8 + aPh) * 0.12 * v * v; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * 0.12;');
  }, 'isltube-fan');
  return { geo: g, mat: m };
}

// SAKURA PASS: a touge cut into the side of a mountain at sunset, with light snow falling. [td] [sak]
// The terrain (terrain.js TG_SIDE) benches the road into the slope; this file dresses it: two NATM mountain tunnels (cast
// concrete lining, caged fluorescent fittings, drains, walkways, emergency equipment, headwall portals under the hillside), the
// torii and stone lanterns, the gorge bridge (vermilion handrail), low curbs where the edge is open, curve mirrors and Japanese
// road signs, a fishing town on the coastal plain far below (sakura_town.js), the distant ranges across the bay and inland, and falling snow.
import * as THREE from 'three';
import { frame, hash, boxesMesh, instProp, glowMesh, lampHead, lampPool, litBoxes } from './dress_kit.js';
import { chainCompile } from '../run/atmos.js';
import { buildTownJP, instanceTown } from './sakura_town.js';   // [gapB]
import { dressExtras } from './sakura_extras.js';   // [gapB] gutter hairpins, the dam, petals, the bonuses
import { tunnelBars, TUN_COL } from './tunnel_lights.js';   // [tunlights]

const UP = new THREE.Vector3(0, 1, 0);

export async function dressSakura(level, A) {
  const { tr, P, E, ground, tag } = frame(level), road = level.road;
  const lanterns = [], boxes = [], glows = [], gates = [];
  // ---------------------------------------------------------------- torii: the gate on the torii straight and stone lanterns
  // [arch] and two more great torii over the road further down the run (toriiSpots: straight, level with the ground on both
  // sides, clear of tunnels, the bridge and corners). The model's legs stand 2.5-3.3 m either side of its axis: it is scaled so
  // their inner faces are 0.7 m clear of the tarmac, set on the lower leg's ground, and each leg is a solid post of its own size.
  const TL = { inner: 2.5, mid: 2.9, r: 0.42 };
  const addGate = (s, lanternRun) => {
    const p = P(s, 0), rw = tr.val('rw', s), k = (rw + 0.7) / TL.inner;
    const legs = [-1, 1].map((sd) => { const q = P(s, sd * TL.mid * k); return { x: q.x, z: q.z, y: ground(q.x, q.z, p.y) }; });
    const base = Math.min(p.y, legs[0].y, legs[1].y) - 0.25;
    gates.push([p.x, base, p.z, p.h - Math.PI / 2, k, null, s]);
    for (const L of legs) level.solids.push({ x: L.x, z: L.z, r: TL.r * k, rigid: true });
    for (const [q0, q1, step] of lanternRun) for (let q = q0; q <= q1; q += step) for (const sd of [-1, 1]) { const l = P(q, sd * (E(q) + 1.3)); const gy = ground(l.x, l.z, l.y); lanterns.push([l.x, gy - 0.12, l.z, l.h, 1.4, null, q]); glows.push([l.x, gy + 2.0, l.z, 0.22, 0xffb060, 5]); lampHead(level, l.x, gy + 2.0, l.z, 0xffb060, 4, 0.3, 'lamp'); }
  };
  for (const g of tag('torii')) addGate((g.s0 + g.s1) / 2, [[g.s0 + 10, g.s1 - 5, 22]]);
  for (const s of toriiSpots(level, frame(level), (tag('torii')[0] || {}).s0 ?? -1e9)) addGate(s, [[s - 14, s - 14, 1], [s + 12, s + 12, 1]]);
  glowMesh(level, glows);
  const n3 = await instProp(level, A, 'torii', gates, { solid: true }), n4 = await instProp(level, A, 'stone_lantern', lanterns, { solid: true });
  for (const l of lanterns) level.solids.push({ x: l[0], z: l[2], r: 0.42, rigid: true });   // [gapB] a stone lantern is a solid block

  const bridge = await buildBridge(level, A);
  let extras = null; try { extras = await dressExtras(level, A); } catch (e) { console.warn('[gapB] extras', e); }
  let shed = null, gutter = null; try { shed = await buildShed(level, A); gutter = await buildGutterWall(level, A); } catch (e) { console.warn('[gapB] shed / gutter', e); }
  const tunnels = await buildTunnels(level, A);
  const edges = await buildEdges(level, A);
  const furniture = await buildMirrorsAndSigns(level, A);
  const town = buildTownJP(level);   // [gapB] Japanese coastal houses, shops, sheds, poles and wires (sakura_town.js)
  const vista = buildVista(level);
  let oldHouses = null; try { oldHouses = await buildOldHouses(level, A); } catch (e) { console.warn('[gapB] old houses', e); }
  // [atmo] the falling snow is now src/drift/fx/snowfall.js (driftfx MAPFX.sakura 'light'); buildSnow is kept for reference
  level.sakuraStats = { torii: n3, lanterns: n4, tunnels, lamps: level.sakuraTunnel && level.sakuraTunnel.lamps, edges, ...furniture, bridge, town, vista, oldHouses, shed, gutter, extras };
}

// [arch] where the two extra torii stand: the straightest, most level piece (curvature under 0.007 1/m for 60 m, the ground at
// and beyond both legs within 2.6 m of the road) at least 80 m from a tunnel mouth, the bridge or the torii straight; one in the
// middle of the run and one in its last third (the first third has the torii straight already)
function toriiSpots(level, F, tor0) {
  const { tr, P, ground } = F, road = level.road, tags = tr.tags || [], out = [];
  const near = (s) => tags.some((g) => (g.tag === 'tunnel' || g.tag === 'bridge' || g.tag === 'torii') && s > g.s0 - 80 && s < g.s1 + 80) || Math.abs(s - tor0) < 150;
  // a spot's cost (lower is better; Infinity = unusable): bend over +-30 m, and how far the ground at the legs and just
  // outside them sits off the road (a leg on a bank or over a drop)
  const cost = (s) => {
    if (near(s)) return Infinity;
    let c = 0; for (let q = s - 30; q <= s + 30; q += 5) c = Math.max(c, Math.abs(tr.curvature(q)));
    if (c > 0.007) return Infinity;
    const y = tr.y(s), rw = tr.val('rw', s); let gmax = 0;
    for (const sd of [-1, 1]) for (const d of [rw + 1, rw + 3, rw + 5]) { const p = P(s, sd * d); gmax = Math.max(gmax, Math.abs(ground(p.x, p.z, y) - y)); }
    if (gmax > 2.6) return Infinity;
    return c * 300 + gmax;
  };
  const len = road.sFinish - road.sStart;
  for (const [f0, f1] of [[0.36, 0.62], [0.64, 0.97]]) {
    let best = null, bc = Infinity;
    for (let s = road.sStart + len * f0; s < road.sStart + len * f1; s += 4) { const c = cost(s); if (c < bc) { bc = c; best = s; } }
    if (best !== null) out.push(best);
  }
  return out;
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
// Two NATM mountain tunnels bored through the spur the terrain raises over every 'tunnel' section (track channel bore = 1: a
// trench the width of the shell, closed over by a mound of hillside). Cross-section, outward from the road: a side drain with a
// steel grate, a 25 cm kerb and a 1.2 m inspection walkway, then the cast-in-place lining: smooth concrete (tunnel_lining scan)
// with a painted lower band, ring joints every 10.5 m (the travelling form), leak stains and white efflorescence at some joints,
// soot over the lanes; a cable tray and conduit on the walls. Light: caged fluorescent fittings (the user's library model) on
// both shoulders, close-set in the entrance zones; their light is baked into the lining, the walkway and the road (pools), a few
// real point lights follow the car, and the sky light fades out over the first metres inside (the car darkens with it). Yellow
// no-overtaking centre lines, emergency phones, extinguisher / hydrant cabinets with push buttons. Portals: a headwall of
// weathered, rain-streaked concrete with a projecting arch ring and a carved granite name plate, the hillside mound behind it.
const TUN_ATLAS = { name: [[0, 0.75, 0.5, 1], [0, 0.5, 0.5, 0.75]], phone: [0.5, 0.75, 0.75, 1], fire: [0.75, 0.75, 1, 1], btn: [0.5, 0.5, 0.75, 0.75], phonebox: [0.75, 0.5, 1, 0.75], cab: [0, 0, 0.5, 0.5], info: [0.5, 0, 1, 0.5] };
const LAMP_COL = new THREE.Color(TUN_COL);   // [tunlights] the one tunnel LED colour
const WALKH = 0.25, SPRING = 2.4, RV = 4.6;     // walkway height, springline, arch rise: crown at 7.0 m
const APRON = 9;                                 // [tunlights] m the tunnel's edge profile carries on out of each portal
// lining cross-section [t, y] from the left foot over the crown to the right foot; slightly battered lower walls
function liningProfile(half) {
  const p = [];
  for (let k = 0; k <= 3; k++) { const y = WALKH + (SPRING - WALKH) * k / 3; p.push([-(half - 0.18 * (1 - k / 3) ** 1.5), y]); }
  for (let k = 1; k < 24; k++) { const a = Math.PI * k / 24; p.push([-half * Math.cos(a), SPRING + RV * Math.sin(a)]); }
  for (let k = 3; k >= 0; k--) { const y = WALKH + (SPRING - WALKH) * k / 3; p.push([half - 0.18 * (1 - k / 3) ** 1.5, y]); }
  return p;
}
const GLSL_HASH = /* glsl */`
  float tnH(float n){ return fract(sin(n * 127.1) * 43758.5453); }
  float tnN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = tnH(i.x + i.y * 57.0), b = tnH(i.x + 1.0 + i.y * 57.0), c = tnH(i.x + (i.y + 1.0) * 57.0), d = tnH(i.x + 1.0 + (i.y + 1.0) * 57.0); return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
  float tnF(vec2 p){ return tnN(p) * 0.55 + tnN(p * 2.1 + 3.7) * 0.3 + tnN(p * 4.3 + 9.1) * 0.15; }
`;
// patch a tunnel surface material: aLit.x = baked lamp irradiance, aLit.y = how much sky / sun reaches the point (1 at the portal,
// ~0 deep inside). opts.lining adds the lining's weathering from the raw uv (u = s, v = metres round the profile, uArc total).
function tunnelSurface(m, opts = {}) {
  const U = { uLampCol: { value: LAMP_COL.clone() }, uArc: { value: opts.arc || 1 }, uPaintH: { value: opts.paintH || 0 } };
  m.userData.tun = U; m.side = THREE.DoubleSide;
  return chainCompile(m, (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aLit; varying vec2 vLit; varying vec2 vRawUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit; vRawUv = uv;');
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLit; varying vec2 vRawUv; uniform vec3 uLampCol; uniform float uArc, uPaintH;\n' + GLSL_HASH)
      .replace('float atVis = atSunVis(vAtW);', 'float atVis = atSunVis(vAtW) * vLit.y;');
    if (opts.lining) fs = fs.replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
      float tS = vRawUv.x, tV = vRawUv.y, foot = min(tV, uArc - tV), tExtra = 0.0;
      float jI = floor(tS / 10.5 + 0.5), dj = abs(tS - jI * 10.5), jh = tnH(jI * 1.37 + 0.3), jh2 = tnH(jI * 3.11 + 7.0);
      float joint = 1.0 - smoothstep(0.008, 0.028, dj);
      float seam = (1.0 - smoothstep(0.004, 0.016, abs(fract((foot - uPaintH) / 1.5 + 0.5) - 0.5) * 1.5)) * step(uPaintH + 0.4, foot) * 0.5;
      float upper = smoothstep(uPaintH + 0.6, uArc * 0.5, foot);
      float soot = upper * (0.35 + 0.45 * tnF(vec2(tS * 0.12, tV * 0.35))) * (0.55 + 0.45 * smoothstep(uArc * 0.25, uArc * 0.5, foot));
      // leaks: a wet streak down from the crown at some joints, widening and fading toward the walls; calcite crust along it
      float lw = 0.25 + 0.9 * jh2, run = 1.0 - smoothstep(uArc * (0.12 + 0.2 * jh), uArc * (0.3 + 0.18 * jh), foot);
      float leak = step(0.45, jh) * (1.0 - smoothstep(lw * 0.3, lw, dj + (tnF(vec2(tV * 0.9, jI)) - 0.5) * 0.5)) * (1.0 - run) * (0.6 + 0.4 * tnF(vec2(tS * 1.3, tV * 2.0)));
      float effl = step(0.62, jh2) * (1.0 - smoothstep(0.02, 0.12 + 0.12 * jh, dj + (tnF(vec2(tV * 3.0, jI * 1.7)) - 0.5) * 0.18)) * smoothstep(uArc * 0.2, uArc * 0.42, foot) * smoothstep(0.35, 0.65, tnF(vec2(tS * 3.0, tV * 1.4)));
      vec3 dC = diffuseColor.rgb;
      dC *= 1.0 - joint * 0.55 - seam * 0.18;
      dC *= 1.0 - soot * 0.74;
      dC = mix(dC, dC * vec3(0.42, 0.4, 0.37), leak * 0.75);
      dC = mix(dC, vec3(0.8, 0.79, 0.75), effl * 0.4);
      // painted lower band (both walls): off-white with tyre spray and road grime toward the foot, a worn edge at the top
      float paint = 1.0 - smoothstep(uPaintH - 0.01, uPaintH + 0.01, foot);
      float tl = dot(diffuseColor.rgb, vec3(0.333)) / 0.3;
      vec3 pc = vec3(0.6, 0.595, 0.56) * (0.7 + 0.3 * tl) * (0.9 + 0.2 * tnF(vec2(tS * 0.9, foot * 0.7)));
      // [tun] road spray: a soft horizontal band of grime at the foot whose top wanders slowly along the wall, and faint blotches.
      // (The old tall thin streaks, noise stretched up the wall, read as smoke rising off the floor.)
      float sprayH = 0.55 + 0.35 * tnF(vec2(tS * 0.045, 3.0)) + 0.12 * tnF(vec2(tS * 0.3, 5.0));
      float spray = 1.0 - smoothstep(0.0, 1.0, foot / sprayH);
      float grime = spray * spray * 0.42 + (tnF(vec2(tS * 0.35, foot * 0.5)) - 0.5) * 0.08 + smoothstep(0.62, 0.85, tnF(vec2(tS * 0.5, foot * 0.6) + 11.0)) * 0.06;
      pc *= 1.0 - grime; pc *= 1.0 - joint * 0.4;
      dC = mix(dC, pc, paint);
      dC *= 1.0 - (1.0 - smoothstep(0.0, 0.025, abs(foot - uPaintH))) * 0.35;
      diffuseColor.rgb = dC; tExtra = leak * 0.45 - paint * 0.3 - effl * 0.1;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor - tExtra, 0.2, 1.0);');
    fs = fs.replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
      reflectedLight.indirectDiffuse *= 0.08 + 0.92 * vLit.y; reflectedLight.indirectSpecular *= 0.15 + 0.85 * vLit.y;
      reflectedLight.indirectDiffuse += BRDF_Lambert(diffuseColor.rgb) * uLampCol * vLit.x;`);
    sh.fragmentShader = fs;
  }, 'sak-tun' + (opts.lining ? 'L' : ''));
}
// baked irradiance from the fittings at the vertices of g (positions world, normals computed); sky(s) per row
function bakeLit(g, lamps, sOf, skyOf, I = 48) {
  const P = g.attributes.position, N = g.attributes.normal, lit = new Float32Array(P.count * 2), v = new THREE.Vector3(), n = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); const s = sOf(i); let E = 0;
    for (const L of lamps) {
      if (Math.abs(L.s - s) > 26) continue;
      d.subVectors(L.p, v); const d2 = Math.max(d.lengthSq(), 1.0), dl = Math.sqrt(d2); d.divideScalar(dl);
      const cs = Math.abs(n.dot(d)), cl = Math.max(0, -d.dot(L.n));
      E += I * cs * (0.3 + 0.7 * cl) / d2;
    }
    lit[i * 2] = Math.min(E, 9); lit[i * 2 + 1] = skyOf(s);
  }
  g.setAttribute('aLit', new THREE.BufferAttribute(lit, 2));
}
function quad(pos, uv, idx, a, b, c, d, u0, v0, u1, v1) {   // a b c d counter-clockwise seen from the front, uv rect
  const k = pos.length / 3; pos.push(...a, ...b, ...c, ...d); uv.push(u0, v0, u1, v0, u1, v1, u0, v1); idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
}
function geo(pos, uv, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }

async function buildTunnels(level, A) {
  const { tr, P, E, ground } = frame(level), road = level.road, runs = merge((tr.tags || []).filter((g) => g.tag === 'tunnel')); if (!runs.length) return 0;
  const root = new THREE.Group(); root.name = 'sakura:tunnels'; level.root.add(root);
  const [tLin, mWalk, mPortal, mCapG, mCapS] = await Promise.all([
    A.loadTexSet('tunnel_lining', { repeat: 1 / 3 }), texMat(A, 'concrete', 2.5, { color: 0xb6b2a8 }), texMat(A, 'concrete_streak', 5, { color: 0xd6d2c8, normal: 1.3 }),
    texMat(A, 'grass', 3, { color: 0x8c9478 }), A.loadTexSet('snow', { repeat: 1 / 4 })]);
  const atlasSet = await A.loadTexSet('sak_tunnel', { repeat: 1, aniso: 8 }), atlas = atlasSet.missing ? null : atlasSet.map;   // [sak] decal atlas (tools/env/scripts/sakura_tunnel_atlas.py)
  const linMat = (arc, paintH) => tunnelSurface(Object.assign(new THREE.MeshStandardMaterial({ map: tLin.map, normalMap: tLin.normalMap, roughnessMap: tLin.armMap, aoMap: tLin.armMap, color: 0xc6c2b8, roughness: 1, metalness: 0, envMapIntensity: 0.6 }), { name: 'sak:lining' }), { lining: true, arc, paintH });
  const walkMat = tunnelSurface(Object.assign(mWalk.clone(), { envMapIntensity: 0.5 }));
  const grateMat = tunnelSurface(new THREE.MeshStandardMaterial({ map: grateTexture(), color: 0xffffff, roughness: 0.55, metalness: 0.7, envMapIntensity: 0.4 }));
  const steel = tunnelSurface(new THREE.MeshStandardMaterial({ color: 0x8d9092, roughness: 0.5, metalness: 0.75 })), dark = tunnelSurface(new THREE.MeshStandardMaterial({ color: 0x1c1d1e, roughness: 0.7, metalness: 0 })), pvc = tunnelSurface(new THREE.MeshStandardMaterial({ color: 0x9fa3a2, roughness: 0.6, metalness: 0 }));
  const capMat = capMaterial(mCapG, mCapS);
  const ringMat = tunnelSurface(new THREE.MeshStandardMaterial({ map: tLin.map, normalMap: tLin.normalMap, roughnessMap: tLin.armMap, color: 0xc4c0b6, roughness: 1, metalness: 0 }));
  const shellMat = new THREE.MeshStandardMaterial({ color: 0x55534e, roughness: 1, side: THREE.DoubleSide });
  const add = (g, m, cast = true, name) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; if (name) o.name = name; root.add(o); return o; };
  const lampsAll = [], lampsPer = [], spots = [], boxes = { phone: [], cab: [], plate: [] }, decals = [], skyRuns = [], trees = [];
  let lampCount = 0;
  for (const [ri, R] of runs.entries()) {
    const s0 = R.s0, s1 = R.s1, len = s1 - s0, sky = (s) => { const d = Math.max(0, Math.min(s - s0, s1 - s)); return 0.05 + 0.95 * Math.exp(-d / 9); };
    skyRuns.push({ s0, s1, sky });
    const list = []; for (let s = s0 - 0.4; s < s1 + 0.4; s += 1.5) list.push(s); list.push(s1 + 0.4);
    const rw = tr.val('rw', (s0 + s1) / 2), half = E((s0 + s1) / 2) + 0.6, prof = liningProfile(half);
    let arc = 0; for (let k = 1; k < prof.length; k++) arc += Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]);
    // ---- fittings [tunlights]: the linear LED luminaire (tunnel_lights.js) on both shoulders at ~5.2 m, a facing pair every
    // ~6 m from portal to portal: all on, all alike, evenly spaced
    const lamps = [], aL = Math.asin((5.2 - SPRING) / RV);
    const lampAt = (s, side) => {
      const p = P(s, side * half * Math.cos(aL) * 0.995), h = tr.heading(s), rx = -Math.cos(h), rz = Math.sin(h);
      const nt = side * Math.cos(aL) / half, ny = Math.sin(aL) / RV, nl = Math.hypot(nt, ny), out = new THREE.Vector3(rx * nt / nl, ny / nl, rz * nt / nl);
      const pos = new THREE.Vector3(p.x, tr.y(s) + SPRING + RV * Math.sin(aL) * 0.995, p.z), fwd = new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
      lamps.push({ s, p: pos.clone().addScaledVector(out, -0.2), n: out.clone().negate(), pos, out, fwd });
    };
    { const nP = Math.max(1, Math.round((len - 4) / 6)); for (let k = 0; k <= nP; k++) { const s = s0 + 2 + (len - 4) * k / nP; lampAt(s, -1); lampAt(s, 1); } }
    lampsAll.push(...lamps); lampsPer.push(lamps); lampCount += lamps.length;
    // the stand-in's sources (and the car's real lights): one on the axis under every other pair, 12 m apart
    for (let k = 0; k < lamps.length; k += 4) { const s = lamps[k].s, c = P(s, 0); spots.push(new THREE.Vector3(c.x, tr.y(s) + 4.6, c.z)); }
    // ---- lining, walkway, kerb, drain, grate
    const lg = sweep(tr, list, prof); bakeLit(lg, lamps, (i) => list[Math.floor(i / prof.length)], sky); add(lg, linMat(arc, 2.2), true, 'sakura:lining');
    for (const sd of [-1, 1]) {
      const walk = [[sd * (rw + 0.5), 0.02], [sd * (rw + 0.5), WALKH], [sd * (rw + 0.56), WALKH + 0.01], [sd * (half - 0.16), WALKH + 0.01]];
      const wg = sweep(tr, list, sd < 0 ? walk.slice().reverse() : walk); bakeLit(wg, lamps, (i) => list[Math.floor(i / 4)], sky); add(wg, walkMat, false, 'sakura:walkway');
      const ch = [[sd * (rw - 0.02), 0.005], [sd * (rw + 0.02), -0.18], [sd * (rw + 0.46), -0.18], [sd * (rw + 0.5), 0.02]];
      const cg = sweep(tr, list, sd < 0 ? ch : ch.slice().reverse()); bakeLit(cg, lamps, (i) => list[Math.floor(i / 4)], sky); add(cg, walkMat, false);
      const gg = sweep(tr, list, sd < 0 ? [[sd * (rw + 0.48), 0.012], [sd * (rw + 0.0), 0.012]] : [[sd * (rw + 0.0), 0.012], [sd * (rw + 0.48), 0.012]]);
      bakeLit(gg, lamps, (i) => list[Math.floor(i / 2)], sky); add(gg, grateMat, false, 'sakura:grate');
    }
    // ---- [tunlights] portal aprons: the drain, its grate, the kerb and the walkway carried APRON m out of each mouth, so one edge
    // profile runs from the open road into the bore. Outside, the walkway eases down to the road in a long sloped nose (its back
    // face skirted into the ground: nothing floats), the drain closes in a concrete end wall; the open-edge curb and the
    // guardrail's ground line start where the nose ends.
    for (const [sp, dir] of [[s0 - 0.4, -1], [s1 + 0.4, 1]]) {
      const us = []; for (let u = 0; u < APRON - 0.01; u += 0.5) us.push(u); us.push(APRON);
      const ss = us.map((u) => sp + dir * u), q = {}, ease = (u) => { const f = Math.min(1, u / APRON); return f * f * (3 - 2 * f); };
      for (const sd of [-1, 1]) {
        const yE = (s, u) => { const p = P(s, sd * rw), k = Math.min(1, u / 3); return tr.y(s) + (road.surface(p.x, p.z, s, q).y - tr.y(s)) * k; };   // follow the road's edge
        const rows = (prof, uEnd = APRON) => { const L = us.filter((u) => u <= uEnd + 1e-6), pos = [], uv = [], idx = [], np = prof(0).length;
          L.forEach((u, r) => { const s = sp + dir * u, y0 = yE(s, u), pr = prof(u); let run = 0; pr.forEach(([t, y], k) => { if (k) run += Math.hypot(t - pr[k - 1][0], y - pr[k - 1][1]); const p = P(s, t); pos.push(p.x, y0 + y, p.z); uv.push(s, run); });
            if (r) for (let k = 0; k < np - 1; k++) { const a = (r - 1) * np + k, b = a + 1, c = a + np, d = c + 1; if ((sd < 0) === (dir > 0)) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); } });
          const g = geo(pos, uv, idx); bakeLit(g, lamps, (i) => sp + dir * L[Math.floor(i / np)], () => 1); return g; };
        const o = (t) => sd * t, back = half - 0.16;
        // walkway + kerb: height WALKH -> 0 along the apron; a skirt down the back face into the ground
        add(rows((u) => { const h = WALKH * (1 - ease(u)) + 0.006; return [[o(rw + 0.5), -0.3], [o(rw + 0.5), h], [o(rw + 0.56), h + 0.01 * (1 - ease(u))], [o(back), h + 0.01 * (1 - ease(u))], [o(back), -0.6]]; }), walkMat, false, 'sakura:apron-walk');
        // the drain channel and grate (a closed end at APRON - 1.5 m, then the kerb's foot meets the road)
        const uD = APRON - 1.5;
        add(rows(() => [[o(rw - 0.02), 0.005], [o(rw + 0.02), -0.18], [o(rw + 0.46), -0.18], [o(rw + 0.5), 0.02]], uD), walkMat, false, 'sakura:apron-drain');
        add(rows(() => [[o(rw + 0.0), 0.012], [o(rw + 0.48), 0.012]], uD), grateMat, false, 'sakura:apron-grate');
        { const s = sp + dir * uD, y0 = yE(s, uD), C = [[rw - 0.02, 0.012], [rw + 0.5, 0.012], [rw + 0.5, -0.18], [rw - 0.02, -0.18]].map(([t, y]) => { const p = P(s, o(t)); return [p.x, y0 + y, p.z]; });
          const g = geo([...C[0], ...C[1], ...C[2], ...C[3]], [0, 0, 0.5, 0, 0.5, 0.2, 0, 0.2], [0, 1, 2, 0, 2, 3]); bakeLit(g, lamps, () => s, () => 1); add(g, walkMat, false, 'sakura:apron-drain-end'); }
        // the slab's end face at the tip of the nose
        { const s = sp + dir * APRON, y0 = yE(s, APRON), C = [[rw + 0.5, 0.006], [back, 0.006], [back, -0.6], [rw + 0.5, -0.6]].map(([t, y]) => { const p = P(s, o(t)); return [p.x, y0 + y, p.z]; });
          const g = geo([...C[0], ...C[1], ...C[2], ...C[3]], [0, 0, 1, 0, 1, 0.6, 0, 0.6], [0, 1, 2, 0, 2, 3]); bakeLit(g, lamps, () => s, () => 1); add(g, walkMat, false, 'sakura:apron-end'); }
      }
    }
    // the outer shell behind the lining (closes the trench round it; casts the shadow that keeps the low sun out)
    add(sweep(tr, list, [[-half - 1.4, -0.3], [-half - 1.4, SPRING + RV + 1.0], [half + 1.4, SPRING + RV + 1.0], [half + 1.4, -0.3]]), shellMat, true);
    // ---- cable tray (left wall, 3.3 m) with brackets and cables, a conduit on the right wall
    const xT = (y) => half - 0.02 - (y < SPRING ? 0 : half * (1 - Math.cos(Math.asin(Math.min(1, (y - SPRING) / RV)))));
    { const y = 3.3, x = xT(y), tray = [[-(x - 0.02), y], [-(x - 0.02), y - 0.12], [-(x - 0.4), y - 0.12], [-(x - 0.4), y - 0.02]];
      const tg = sweep(tr, list, tray); bakeLit(tg, lamps, (i) => list[Math.floor(i / 4)], sky); add(tg, steel, false, 'sakura:tray');
      add(sweep(tr, list, [[-(x - 0.06), y - 0.07], [-(x - 0.06), y - 0.03], [-(x - 0.34), y - 0.03], [-(x - 0.34), y - 0.07]]), dark, false);
      const cp = []; for (let k = 0; k <= 8; k++) { const a = Math.PI * 2 * k / 8; cp.push([xT(2.75) - 0.08 + Math.cos(a) * 0.055, 2.75 + Math.sin(a) * 0.055]); }
      const pg = sweep(tr, list, cp); bakeLit(pg, lamps, (i) => list[Math.floor(i / 9)], sky); add(pg, pvc, false, 'sakura:conduit');
      for (let s = s0 + 1; s < s1 - 0.5; s += 1.5) { const p = P(s, -(x - 0.22)); boxes.plate.push([p.x, tr.y(s) + y - 0.14, p.z, 0.05, 0.04, 0.44, tr.heading(s) + Math.PI / 2, 0x7d8082]); }
    }
    // ---- yellow no-overtaking centre lines (over the road's white pair) from 40 m before the portal
    { const pos = [], uv = [], idx = [], q = {};
      for (const c of [-0.14, 0.14]) for (let s = s0 - 40; s < s1; s += 1) {
        const a = P(s, c - 0.075), b = P(s, c + 0.075), a2 = P(s + 1, c - 0.075), b2 = P(s + 1, c + 0.075), y = (pp, ss) => road.surface(pp.x, pp.z, ss, q).y + 0.008;
        quad(pos, uv, idx, [a.x, y(a, s), a.z], [b.x, y(b, s), b.z], [b2.x, y(b2, s + 1), b2.z], [a2.x, y(a2, s + 1), a2.z], 0, 0, 1, 1);
      }
      const m = new THREE.MeshStandardMaterial({ color: 0xe0a21a, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      add(geo(pos, uv, idx), m, false, 'sakura:yellow-line'); }
    // ---- the road: sky light fades (multiply) and lamp pools (additive), baked on a strip over the paved width
    { const cols = 13, pos = [], col = [], lit = [], idx = [], q = {}, rows = [];
      for (let s = s0 - 6; s <= s1 + 6; s += 1) rows.push(s);
      rows.forEach((s, r) => { for (let c = 0; c < cols; c++) { const t = -(rw + 0.02) + (2 * rw + 0.04) * c / (cols - 1), p = P(s, t); pos.push(p.x, road.surface(p.x, p.z, s, q).y + 0.012, p.z); }
        if (r) for (let c = 0; c < cols - 1; c++) { const a = (r - 1) * cols + c; idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1); } });
      const g = geo(pos, new Array(pos.length / 3 * 2).fill(0), idx); g.attributes.normal.array.fill(0); for (let i = 1; i < g.attributes.normal.array.length; i += 3) g.attributes.normal.array[i] = 1;
      bakeLit(g, lamps, (i) => rows[Math.floor(i / cols)], sky);
      const L = g.attributes.aLit, shade = new Float32Array(L.count * 3), glow = new Float32Array(L.count * 3), alb = 0.22 / Math.PI;
      for (let i = 0; i < L.count; i++) { const sk = L.getY(i), k = 0.2 + 0.8 * sk; shade.set([k, k, k], i * 3); const e = L.getX(i) * alb; glow.set([e * LAMP_COL.r, e * LAMP_COL.g, e * LAMP_COL.b], i * 3); }
      const g2 = g.clone(); g.setAttribute('color', new THREE.BufferAttribute(shade, 3)); g2.setAttribute('color', new THREE.BufferAttribute(glow, 3));
      const mMul = new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      const mAdd = new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      const a = add(g, mMul, false, 'sakura:road-shade'), b = add(g2, mAdd, false, 'sakura:road-light'); a.renderOrder = 2; b.renderOrder = 3; a.receiveShadow = b.receiveShadow = false; }
    // ---- emergency phones (left, every ~100 m) and extinguisher / hydrant cabinets (alternate sides, every 50 m)
    for (let s = s0 + 30; s < s1 - 15; s += 100) boxes.phone.push({ s, side: -1 });
    for (let s = s0 + 22, k = 0; s < s1 - 10; s += 50, k++) boxes.cab.push({ s, side: k % 2 ? 1 : -1 });
    // ---- trench cap: the hillside carried over the tunnel; a portal headwall at each end
    const W = rw + 13, NC = 15, capRows = [], capProfile = (s) => {
      const out = [], yC = tr.y(s) + SPRING + RV + 2.2, gs = [];
      for (let k = 0; k < NC; k++) { const t = -W + 2 * W * k / (NC - 1), p = P(s, t); gs.push(Math.abs(t) > rw + 8.5 ? ground(p.x, p.z, yC) : null); }
      const outerL = gs.findIndex((g) => g === null) - 1, outerR = NC - gs.slice().reverse().findIndex((g) => g === null);
      for (let k = 0; k < NC; k++) {
        const t = -W + 2 * W * k / (NC - 1);
        if (gs[k] !== null) { out.push([t, gs[k] - 0.18 - tr.y(s)]); continue; }
        const u = (k - outerL) / (outerR - outerL), yl = gs[outerL] ?? yC, yr = gs[outerR] ?? yC, base = yl + (yr - yl) * u;
        out.push([t, Math.max(base + 0.25, yC) + 1.6 * Math.sin(Math.PI * u) - tr.y(s)]);
      }
      return out;
    };
    const capList = []; for (let s = s0; s < s1; s += 2) capList.push(s); capList.push(s1);
    { const pos = [], uv = [], idx = [];
      capList.forEach((s, r) => { const pr = capProfile(s); capRows.push(pr); pr.forEach(([t, y]) => { const p = P(s, t); pos.push(p.x, tr.y(s) + y, p.z); uv.push(p.x, p.z); });
        if (r) for (let k = 0; k < NC - 1; k++) { const a = (r - 1) * NC + k; idx.push(a, a + NC, a + 1, a + 1, a + NC, a + NC + 1); } });
      const cg = geo(pos, uv, idx); const cm = add(cg, capMat, true, 'sakura:cap');
      // trees and shrubs on the mound and along its lips (the map's own scatter keeps clear of the tunnels)
      capList.forEach((s, r) => { if (r % 3) return; const pr = capRows[r];
        for (let k = 3; k < NC - 3; k++) { const hsh = hash(s * 0.37 + k * 1.91 + ri); if (hsh > 0.36) continue; if (Math.abs(pr[k + 1][1] - pr[k - 1][1]) > 0.8 * Math.abs(pr[k + 1][0] - pr[k - 1][0])) continue; /* [coll] not on the mound's lip or its steep flanks */ const t = pr[k][0] + (hash(s + k) - 0.5) * 2, p = P(s, t); trees.push([p.x, tr.y(s) + pr[k][1] - 0.25, p.z, hash(k * 3.1 + s) * 6.28, 0.75 + hash(s * 1.3 + k) * 0.5, null, s, hsh]); } });
    }
    for (const [s, dir] of [[s0, -1], [s1, 1]]) {
      const pr = capProfile(s), h = tr.heading(s), p = P(s, 0), y0 = tr.y(s), sgn = dir;   // local x = dir * t (see below)
      const sh = new THREE.Shape(); sh.moveTo(sgn * pr[0][0], -2.2);
      sh.lineTo(sgn * pr[NC - 1][0], -2.2); for (let k = NC - 1; k >= 0; k--) sh.lineTo(sgn * pr[k][0], pr[k][1] + 0.35);
      const hole = new THREE.Path(); const hp = prof.map(([t, y]) => [sgn * t, y]); hole.moveTo(hp[0][0], -1.9); for (const [x, y] of hp) hole.lineTo(x, y); hole.lineTo(hp[hp.length - 1][0], -1.9); hole.lineTo(hp[0][0], -1.9); sh.holes.push(hole);
      const wall = new THREE.ExtrudeGeometry(sh, { depth: 1.3, bevelEnabled: false, curveSegments: 1 });
      const ring = new THREE.Shape(), outer = liningProfile(half + 0.85).map(([t, y]) => [sgn * t, y + (y > SPRING ? 0.45 * (y - SPRING) / RV : 0)]);
      ring.moveTo(outer[0][0], -0.02); for (const [x, y] of outer) ring.lineTo(x, y); ring.lineTo(outer[outer.length - 1][0], -0.02); ring.lineTo(hp[hp.length - 1][0], -0.02);
      for (let k = hp.length - 1; k >= 0; k--) ring.lineTo(hp[k][0], hp[k][1]); ring.lineTo(hp[0][0], -0.02); ring.lineTo(outer[0][0], -0.02);
      const rg = new THREE.ExtrudeGeometry(ring, { depth: 0.9, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1, curveSegments: 1 });
      const yaw = h + (dir > 0 ? Math.PI : 0), fw = new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
      for (const [g, m, off] of [[wall, mPortal, 0], [rg, ringMat, -0.45]]) {
        if (m.userData.tun) { const n = g.attributes.position.count, lit = new Float32Array(n * 2); for (let i = 0; i < n; i++) { lit[i * 2] = 0; lit[i * 2 + 1] = 1; } g.setAttribute('aLit', new THREE.BufferAttribute(lit, 2)); }
        const o = add(g, m, true, 'sakura:portal'); o.position.set(p.x - fw.x * dir * off, y0, p.z - fw.z * dir * off); o.rotation.y = yaw; o.updateMatrixWorld();
      }
      // coping along the top edge of the headwall: a 0.3 m slab standing 0.25 m proud of the face
      { const pos = [], uv = [], idx = [], o = fw.clone().multiplyScalar(-dir * 0.25), n = fw.clone().multiplyScalar(dir * 0.5), V = (k, off, dy) => { const pp = P(s, pr[k][0]); return [pp.x + off.x, y0 + pr[k][1] + 0.35 + dy, pp.z + off.z]; };
        for (let k = 0; k < NC - 1; k++) { let L = 0; const d = [0, 0, 0];
          quad(pos, uv, idx, V(k, o, 0), V(k + 1, o, 0), V(k + 1, o, 0.3), V(k, o, 0.3), 0, 0, 2.4, 0.1);
          quad(pos, uv, idx, V(k, o, 0.3), V(k + 1, o, 0.3), V(k + 1, n, 0.3), V(k, n, 0.3), 0, 0.1, 2.4, 0.25);
          quad(pos, uv, idx, V(k, n, 0), V(k + 1, n, 0), V(k + 1, o, 0), V(k, o, 0), 0, 0.25, 2.4, 0.4); }
        const cm2 = mPortal.clone(); cm2.side = THREE.DoubleSide; add(geo(pos, uv, idx), cm2, true, 'sakura:coping'); }
      decals.push({ s, dir, t: 0, y: y0 + SPRING + RV + 2.05, w: 4.4, h: 1.1, off: 0.0, rect: TUN_ATLAS.name[ri % 2] });
    }
    // the blue entry board 45 m before the entrance on the left, on two galvanized posts
    { const s = s0 - 45, p = P(s, -(E(s) + 1.4)), y = ground(p.x, p.z, tr.y(s)); decals.push({ board: true, x: p.x, z: p.z, y: y + 2.1, yaw: tr.heading(s) + Math.PI, w: 2.0, h: 1.0, rect: TUN_ATLAS.info, s }); }
  }
  // ---- fittings [tunlights]: the shared linear LED luminaire, surface mounted on short brackets, its diffuser facing the road
  for (const lampSet of lampsPer) await tunnelBars(level, A, lampSet.map((L) => ({ p: L.pos, fwd: L.fwd, down: L.n, drop: 0.06 })), { root, name: 'sakura:tunnel' });
  lampPool(level, spots, TUN_COL, 26, 4, 22, 40, 70);
  // ---- emergency boxes, cabinets, plates, boards: painted boxes with an atlas face
  const half0 = (s) => E(s) + 0.6;
  const faceMat = atlas ? tunnelSurface(new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.55, metalness: 0, envMapIntensity: 0.5 })) : null;
  const faces = { pos: [], uv: [], idx: [], lit: [] }, solidB = [];
  const face = (c, right, up, w, h, rect, lit = [0.6, 0.15]) => {   // c centre, right / up unit vectors, size, atlas rect
    const a = [c.x - right.x * w / 2 - up.x * h / 2, c.y - up.y * h / 2, c.z - right.z * w / 2 - up.z * h / 2], k = (sx, sy) => [c.x + right.x * w * sx + up.x * h * sy, c.y + up.y * h * sy, c.z + right.z * w * sx + up.z * h * sy];
    quad(faces.pos, faces.uv, faces.idx, k(-0.5, -0.5), k(0.5, -0.5), k(0.5, 0.5), k(-0.5, 0.5), rect[0], rect[1], rect[2], rect[3]); for (let i = 0; i < 4; i++) faces.lit.push(...lit); return a;
  };
  const wallX = (s, y) => { const hf = half0(s); return y < SPRING ? hf - 0.18 * (1 - (y - WALKH) / (SPRING - WALKH)) ** 1.5 : hf * Math.cos(Math.asin(Math.min(1, (y - SPRING) / RV))); };
  const wallFrame = (s, side, y, d) => { const h = tr.heading(s), right = new THREE.Vector3(-Math.cos(h), 0, Math.sin(h)), fw = new THREE.Vector3(Math.sin(h), 0, Math.cos(h)), p = P(s, side * (wallX(s, y) - 0.015 - d)); return { c: new THREE.Vector3(p.x, tr.y(s) + y, p.z), inward: right.clone().multiplyScalar(-side), along: fw.clone().multiplyScalar(-side), yaw: h + (side < 0 ? Math.PI / 2 : -Math.PI / 2) }; };
  const litAt = (s) => { const R = skyRuns.find((r) => s >= r.s0 - 1 && s <= r.s1 + 1); return [0.9, R ? R.sky(s) : 1]; };
  for (const b of boxes.phone) {
    const f = wallFrame(b.s, b.side, WALKH + 0.6, 0.18); boxes.plate.push([f.c.x, f.c.y, f.c.z, 0.7, 1.15, 0.36, f.yaw, 0xd8d4c6]);
    face(f.c.clone().addScaledVector(f.inward, 0.185), f.along, new THREE.Vector3(0, 1, 0), 0.68, 0.34 * 0.68 / 0.68 * 1.0, TUN_ATLAS.phonebox, litAt(b.s));
    const g = wallFrame(b.s, b.side, 2.55, 0.0); face(g.c.clone().addScaledVector(g.inward, 0.0), g.along, new THREE.Vector3(0, 1, 0), 1.0, 0.5, TUN_ATLAS.phone, litAt(b.s));
    decals.push({ glow: true, x: g.c.x, y: 2.95 + tr.y(b.s), z: g.c.z, s: b.s });
  }
  for (const b of boxes.cab) {
    const f = wallFrame(b.s, b.side, WALKH + 1.1, 0.08); boxes.plate.push([f.c.x, f.c.y, f.c.z, 1.3, 0.7, 0.16, f.yaw, 0x9e1c18]);
    face(f.c.clone().addScaledVector(f.inward, 0.085), f.along, new THREE.Vector3(0, 1, 0), 1.24, 0.62, TUN_ATLAS.cab, litAt(b.s));
    const g = wallFrame(b.s, b.side, WALKH + 1.75, 0.0); face(g.c.clone().addScaledVector(g.inward, 0.0), g.along, new THREE.Vector3(0, 1, 0), 0.9, 0.45, TUN_ATLAS.fire, litAt(b.s));
  }
  for (const d of decals) {
    if (d.glow) { boxes.plate.push([d.x, d.y, d.z, 0.14, 0.14, 0.14, 0, 0xff2a1a, 1, true]); continue; }
    if (d.board) {
      const right = new THREE.Vector3(Math.cos(d.yaw), 0, -Math.sin(d.yaw)), fwd = new THREE.Vector3(Math.sin(d.yaw), 0, Math.cos(d.yaw));
      face(new THREE.Vector3(d.x, d.y, d.z).addScaledVector(fwd, 0.035), right, new THREE.Vector3(0, 1, 0), d.w, d.h, d.rect, [0, 1]);
      boxes.plate.push([d.x, d.y, d.z, d.w + 0.04, d.h + 0.04, 0.05, d.yaw, 0xb8bab8]);
      for (const sx of [-0.75, 0.75]) boxes.plate.push([d.x + right.x * sx, d.y - 1.05, d.z + right.z * sx, 0.08, 2.3, 0.08, d.yaw, 0xa8aaa8]);
      level.solids.push({ x: d.x, z: d.z, r: 0.5 }); continue;
    }
    const h = tr.heading(d.s), fw = new THREE.Vector3(Math.sin(h), 0, Math.cos(h)).multiplyScalar(d.dir), right = new THREE.Vector3(-Math.cos(h), 0, Math.sin(h)).multiplyScalar(-d.dir), p = P(d.s, 0);
    face(new THREE.Vector3(p.x, d.y, p.z).addScaledVector(fw, d.off + 0.1), right, new THREE.Vector3(0, 1, 0), d.w, d.h, d.rect, [0, 1]);
    boxes.plate.push([p.x + fw.x * (d.off + 0.02), d.y, p.z + fw.z * (d.off + 0.02), d.w + 0.24, d.h + 0.24, 0.08, h, 0x3a3c3e]);
  }
  if (faceMat && faces.idx.length) { const g = geo(faces.pos, faces.uv, faces.idx); g.setAttribute('aLit', new THREE.Float32BufferAttribute(faces.lit, 2)); add(g, faceMat, false, 'sakura:tunnel-signs'); }
  // painted boxes (cabinets, plates, tray brackets, posts) and the red phone lamps
  const plain = boxes.plate.filter((b) => !b[9]), glows = boxes.plate.filter((b) => b[9]);
  if (plain.length) { const bm = tunnelSurface(new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.3 })), im = boxesMesh(level, plain, { material: bm, name: 'sakura:tunnel-boxes' }); if (im) { const n = im.geometry.attributes.position.count, lit = new Float32Array(n * 2).fill(0.5); im.geometry.setAttribute('aLit', new THREE.BufferAttribute(lit, 2)); } }
  if (glows.length) litBoxes(level, glows.map((b) => [b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], 3]), 'sakura:phone-lamps');
  // ---- trees on the mounds (cherries and pines, a few shrubs)
  const lists = [[], [], []]; for (const t of trees) lists[t[7] < 0.035 ? 0 : t[7] < 0.2 ? 1 : 2].push(t.slice(0, 7));
  await instProp(level, A, 'cherry_a', lists[0], { chunk: 60, far: 380, cast: false }); await instProp(level, A, 'pine_c', lists[1], { chunk: 60, far: 600, lod: 'pine_c_lod', lodDist: 110 }); await instProp(level, A, 'bush', lists[2].map((t) => [...t.slice(0, 4), t[4] * 1.4, null, t[6]]), { chunk: 60, far: 300 });
  // ---- inside: the sky light on the car and everything else fades with the depth into the tunnel
  const hemi = level.hemi, scn = level.scene, h0 = hemi ? hemi.intensity : 1, e0 = level.env.envIntensity ?? (level.env.hdrSky ? 1 : 0.5); let kNow = 1, tint0 = null, air0 = null;
  level.updaters.push((dt) => {
    const s = level.focusS ?? -1e9, R = skyRuns.find((r) => s > r.s0 - 2 && s < r.s1 + 2), want = R ? R.sky(s) : 1;
    kNow += (want - kNow) * Math.min(1, (dt || 0.016) * 3);
    if (hemi) hemi.intensity = h0 * (0.25 + 0.75 * kNow); if (scn) scn.environmentIntensity = e0 * (0.3 + 0.7 * kNow);
    // [tun] the head-lamp shafts (carbeams.js) scatter in the open air's snow and haze; inside the bore the air is clear, and a
    // shaft that runs into the lining drew a hard-edged pale cone on the wall and floor: fade it out with the sky light
    const env = level.env; if (env) {
      if (air0 === null) air0 = env.beamAir !== undefined ? env.beamAir : Math.min(2.5, (env.fogUniform || 0) * 1500 + (env.fogDensity || 0) * 90 + (env.mist || 0) * 35 + (env.halo || 0) * 0.55 + (env.roadSnow ? 0.25 : 0) + (env.haze || 0) * 0.02);
      if (kNow > 0.995) { if (env.beamAir !== air0) env.beamAir = air0; } else env.beamAir = air0 * kNow * kNow;
    }
    // the look's cool shadow tint is for open-air shade: under the lamps it would turn the whole tunnel blue-black
    const gu = level.renderer && level.renderer.grade && level.renderer.grade.uShadowTint; if (gu) { if (!tint0) tint0 = gu.value.clone(); gu.value.copy(tint0).multiplyScalar(kNow); }
  });
  // ---- [tunlights] the ground's height map is coarser than the trench round each shell: sampled between the trench floor and the
  // hillside above it, the terrain drew slabs of snowy slope across the walkways, the road and the lining (stacked layers at the
  // portals). Inside each bore, below its crown, the terrain is cut away; the lining, the shell and the cap are the ground there.
  if (level.terrain && level.terrain.material) {
    const MAXS = 48, segs = [], ys = [], boxes = [];
    for (const R of runs) {
      const n = Math.min(MAXS - segs.length, Math.max(1, Math.ceil((R.s1 - R.s0 + 1) / 10))), pts = [];
      for (let k = 0; k <= n; k++) { const s = R.s0 - 0.5 + (R.s1 - R.s0 + 1) * k / n; pts.push([tr.x(s), tr.z(s), tr.y(s)]); }
      const bx = [Infinity, Infinity, -Infinity, -Infinity];
      for (let k = 0; k < n; k++) { const a = pts[k], b = pts[k + 1]; segs.push(new THREE.Vector4(a[0], a[1], b[0], b[1])); ys.push(new THREE.Vector4(a[2], b[2], k === 0 ? 1 : 0, k === n - 1 ? 1 : 0)); /* z, w: the run's open ends (no round cap past the portals) */ for (const p of [a, b]) { bx[0] = Math.min(bx[0], p[0]); bx[1] = Math.min(bx[1], p[1]); bx[2] = Math.max(bx[2], p[0]); bx[3] = Math.max(bx[3], p[1]); } }
      boxes.push(new THREE.Vector4(bx[0] - 14, bx[1] - 14, bx[2] + 14, bx[3] + 14));
    }
    while (segs.length < MAXS) { segs.push(new THREE.Vector4(1e7, 1e7, 1e7, 1e7)); ys.push(new THREE.Vector4()); }
    while (boxes.length < 4) boxes.push(new THREE.Vector4(1e7, 1e7, -1e7, -1e7));
    const rCut = Math.max(...runs.map((R) => E((R.s0 + R.s1) / 2) + 0.6)) + 1.45;   // the shell's outer face
    const TU = { uTnSeg: { value: segs }, uTnY: { value: ys }, uTnBox: { value: boxes.slice(0, 4) }, uTnR: { value: rCut } };
    chainCompile(level.terrain.material, (sh) => {
      if (!sh.fragmentShader.includes('varying vec3 vAtW')) return;
      Object.assign(sh.uniforms, TU);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 uTnSeg[${MAXS}]; uniform vec4 uTnY[${MAXS}]; uniform vec4 uTnBox[4]; uniform float uTnR;`)
        .replace('#include <clipping_planes_fragment>', /* glsl */`#include <clipping_planes_fragment>
          { vec2 q = vAtW.xz; bool inB = false;
            for (int b = 0; b < 4; b++) { vec4 B = uTnBox[b]; if (q.x > B.x && q.y > B.y && q.x < B.z && q.y < B.w) inB = true; }
            if (inB) for (int k = 0; k < ${MAXS}; k++) {
              vec4 S = uTnSeg[k], Y = uTnY[k]; vec2 ab = S.zw - S.xy; float hu = dot(q - S.xy, ab) / max(dot(ab, ab), 1e-4), h = clamp(hu, 0.0, 1.0);
              if ((Y.z > 0.5 && hu < 0.0) || (Y.w > 0.5 && hu > 1.0)) continue;
              float yr = mix(Y.x, Y.y, h);
              if (distance(q, S.xy + ab * h) < uTnR && vAtW.y < yr + ${(SPRING + RV + 0.4).toFixed(2)} && vAtW.y > yr - 3.0) discard;
            } }`);
    }, 'sakTunCut');
  }
  level.sakuraTunnel = { lamps: lampCount, runs: runs.length };
  return runs.length;
}
// a steel drain grate: 30 mm flat bars across the channel with dark slots, a frame along both edges (u = metres along, v across)
let _grate = null;
function grateTexture() {
  if (_grate) return _grate;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#0c0d0e'; g.fillRect(0, 0, 256, 64);
  for (let x = 0; x < 256; x += 16) { g.fillStyle = '#5b5e60'; g.fillRect(x, 6, 7, 52); g.fillStyle = '#6c6f70'; g.fillRect(x, 6, 2, 52); }
  g.fillStyle = '#4a4c4d'; g.fillRect(0, 0, 256, 7); g.fillRect(0, 57, 256, 7);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 0.5, 1 / 0.48); t.anisotropy = 8; _grate = t; return t;
}
// the mound over the tunnels: dry grass with snow lying in patches on the flatter ground (world-space)
function capMaterial(mG, snow) {
  const m = mG.clone(); m.name = 'sak:cap';
  const U = { tSnowC: { value: snow.map } };
  return chainCompile(m, (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCapW; varying vec3 vCapN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCapW = (modelMatrix * vec4(position, 1.0)).xyz; vCapN = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCapW; varying vec3 vCapN; uniform sampler2D tSnowC;\n' + GLSL_HASH)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float cs = smoothstep(0.34, 0.5, tnF(vCapW.xz * 0.11) * 0.75 + tnF(vCapW.xz * 0.6) * 0.25 + (vCapN.y - 0.8) * 1.2);
        diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(tSnowC, vCapW.xz * 0.25).rgb * 0.92, cs);`);
  }, 'sak-cap');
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
      if (!open[i] || fall < 1.2 || (tr.tags || []).some((g) => (g.tag === 'tunnel' && s > g.s0 - APRON - 1 && s < g.s1 + APRON + 1) || (g.tag === 'dam' && s > g.s0 - 1 && s < g.s1 + 1))) { prev = -1; continue; }   // [gapB] the dam's crest has no curb   // [tunlights] the portal aprons are the edge there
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

// ---------------------------------------------------------------- curve mirrors and Japanese road signs
// Curve mirrors (カーブミラー, the user's sign pack: orange pole and hood, 注意 plate, convex glass) on every blind hairpin: a pair
// on the outside of the apex, one looking back down each approach (the inside where the outside hangs over the drop). Signs
// stand on the left (Japan drives on the left), facing the driver: yellow warning diamonds 70 m before the bends (curve left /
// right, つづら折り winding road ahead of a hairpin ladder), 徐行 before the three tightest hairpins, 40 / 50 limits at the
// start, the torii straight and after each tunnel, no-entry signs at the closure past the finish; curve arrow boards (矢印板)
// along the outside of the bends. No US signs on this map.
const SIGN_LOSS = [1.4, 4.2];   // [gapB] m/s the car loses knocking a sign, mirror or arrow board down: ~5 km/h slow, ~15 km/h at 110 km/h
async function buildMirrorsAndSigns(level, A) {
  const { tr, P, E, ground } = frame(level), road = level.road, ds = tr.ds, out = {}, add = (k, l) => (out[k] || (out[k] = [])).push(l), used = [];
  const free = (s, side, gap = 18) => !used.some((u) => u.side === side && Math.abs(u.s - s) < gap);
  // a foot on firm ground near road level at the edge: the first of these offsets past the paved edge that is within 0.9 m
  const foot = (s, side, offs, lo = 1.5, hi = 2.5) => { for (const o of offs) { const p = P(s, side * o), g = ground(p.x, p.z, p.y), dy = g - tr.y(s); if (dy > -lo && dy < hi) return { x: p.x, y: Math.min(g, tr.y(s) + 0.1) - 0.14, z: p.z, h: p.h }; } return null; };   // [coll] 14 cm into the ground: no pole stands on air where the slope falls away under it
  const sign = (name, s, side = -1, offs = null) => {
    if (s < road.sStart - 30 || s > road.sFinish + 30 || !free(s, side)) return false;
    if ((tr.tags || []).some((g) => (g.tag === 'tunnel' || g.tag === 'bridge' || g.tag === 'loop' || g.tag === 'dam' || g.tag === 'arch') && s > g.s0 - 12 && s < g.s1 + 12)) return false;
    const f = foot(s, side, offs || [E(s) + 0.9, E(s) + 0.4, tr.val('rw', s) + 0.9]); if (!f) return false;
    add(name, [f.x, f.y, f.z, f.h + Math.PI, 1, null, s]); used.push({ s, side }); level.solids.push({ x: f.x, z: f.z, r: 0.09, breakaway: true, loss: SIGN_LOSS }); return true;   // [gapB] a sign post: breaks away (impacts.js), the car loses 5-15 km/h
  };
  const signL = (name, s) => [0, 12, 24, 36].some((d) => sign(name, s + d, -1) || sign(name, s + d, 1));   // left first (Japan drives on the left), the right if the left is a drop
  const corners = (road.corners || []).slice().sort((a, b) => a.sApex - b.sApex);
  // mirrors
  let nm = 0;
  for (const c of corners) {
    if (c.angle < 2.2) continue;
    const s = c.sApex, o = c.dir === 'L' ? 1 : -1, entry = P(c.i0 * ds - 12, 0), exit = P(c.i1 * ds + 12, 0);
    for (const side of [o, -o]) {
      const fa = foot(s - 0.9, side, [E(s) + 0.9, E(s) + 0.5], 0.9, 1.2), fb = foot(s + 0.9, side, [E(s) + 0.9, E(s) + 0.5], 0.9, 1.2); if (!fa || !fb) continue;
      // [coll] each glass faces the bisector of the driver it serves (40 m before the bend, in the lane) and the hidden road
      // beyond the apex, so the approaching driver sees round the corner instead of their own car
      const face = (f, eye, tgt) => { const ax = eye.x - f.x, az = eye.z - f.z, bx = tgt.x - f.x, bz = tgt.z - f.z, la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; return Math.atan2(ax / la + bx / lb, az / la + bz / lb); };   // (the glass stands on the pole's +Z side)
      const eyeA = P(c.i0 * ds - 40, -2), eyeB = P(c.i1 * ds + 40, 2), hidA = P(c.sApex + 22, 0), hidB = P(c.sApex - 22, 0);
      add('sak_mirror', [fa.x, fa.y, fa.z, face(fa, eyeA, hidA), 1, null, s]); add('sak_mirror_b', [fb.x, fb.y, fb.z, face(fb, eyeB, hidB), 1, null, s]);
      level.solids.push({ x: fa.x, z: fa.z, r: 0.1, breakaway: true, loss: SIGN_LOSS }, { x: fb.x, z: fb.z, r: 0.1, breakaway: true, loss: SIGN_LOSS }); used.push({ s, side }); nm += 2; break;
    }
  }
  // warning diamonds: a ladder of hairpins (2+ bends over 2 rad within 260 m) gets one winding-road sign ahead of it
  for (let i = 0; i < corners.length; i++) {
    const c = corners[i]; if (c.angle < 1.2) continue;
    const prev = corners[i - 1], ladder = c.angle > 2 && corners[i + 1] && corners[i + 1].angle > 2 && corners[i + 1].sApex - c.sApex < 260, inLadder = prev && prev.angle > 2 && c.angle > 2 && c.sApex - prev.sApex < 260;
    if (inLadder) continue;
    signL(ladder ? 'sak_warn_w' : c.dir === 'L' ? 'sak_warn_l' : 'sak_warn_r', c.i0 * ds - 70);
  }
  for (const c of corners.filter((c) => c.angle > 2.85).sort((a, b) => b.angle - a.angle).slice(0, 3)) signL('jp_slow', c.i0 * ds - 34);
  signL('jp_speed40', road.sStart + 45);
  for (const g of (tr.tags || []).filter((g) => g.tag === 'torii')) signL('jp_speed50', g.s0 + 4);
  for (const R of merge((tr.tags || []).filter((g) => g.tag === 'tunnel'))) signL('jp_speed40', R.s1 + 40);
  const endCap = (road.caps || []).reduce((b, c) => (!b || c.i > b.i ? c : b), null);
  if (endCap) for (const side of [-1, 1]) { const s = endCap.i * ds - 7, f = foot(s, side, [tr.val('rw', s) + 0.9, E(s) + 0.6], 3, 3); if (f) { add('jp_noentry', [f.x, f.y, f.z, f.h + Math.PI, 1, null, s]); level.solids.push({ x: f.x, z: f.z, r: 0.09, breakaway: true, loss: SIGN_LOSS }); } }
  // [signs2] the hardest corners (a hairpin of R40 or less) where the outside is an open drop with no guardrail, and then the
  // tightest of the rest up to ten in all: a big yellow 屈曲 diamond (the curve arrow) at the corner's entry, on the outside if
  // there is footing there, else the inside, facing the driver; a breakaway post like the others
  const radius = (c) => (c.i1 - c.i0) * ds / Math.max(0.01, c.angle), hard = corners.filter((c) => c.angle >= 2.3 && radius(c) <= 40);
  const cliff = (c) => { const o = c.dir === 'L' ? 1 : -1, i = Math.round(c.sApex / ds); if (!road.railOpen || !road.railOpen[o > 0 ? 1 : 0][i]) return 0; let f = 0; for (const d of [6, 10, 15]) { const p = P(c.sApex, o * (tr.val('rw', c.sApex) + d)); f = Math.max(f, tr.y(c.sApex) - ground(p.x, p.z, p.y)); } return f; };
  const big = [...hard.filter((c) => cliff(c) >= 4), ...hard.filter((c) => cliff(c) < 4).sort((a, b) => radius(a) / a.angle - radius(b) / b.angle)].slice(0, 10);
  let nBig = 0;
  for (const c of big) {
    const o = c.dir === 'L' ? 1 : -1, s = c.i0 * ds - 6, name = c.dir === 'L' ? 'sak_warn_l' : 'sak_warn_r';
    if ((tr.tags || []).some((g) => ['tunnel', 'bridge', 'loop', 'dam', 'arch'].includes(g.tag) && s > g.s0 - 8 && s < g.s1 + 8)) continue;
    for (const side of [o, -o]) { const f = foot(s, side, [E(s) + 1.0, E(s) + 0.6], 1.2, 1.6); if (!f) continue; add(name, [f.x, f.y, f.z, f.h + Math.PI, 1.55, null, s]); level.solids.push({ x: f.x, z: f.z, r: 0.11, breakaway: true, loss: SIGN_LOSS }); used.push({ s, side }); nBig++; break; }
  }
  // curve arrow boards on the outside of the bends: [signs2] only the genuinely sharp ones (a hairpin of R40 or less, not on
  // the bare Staircase face), three boards (four round the full 180s) over the apex (was 4-6 boards at every bend over 52
  // degrees: 241 boards)
  let nb = 0;
  for (const c of hard) {
    if ((tr.tags || []).some((g) => g.tag === 'stair' && c.sApex > g.s0 - 5 && c.sApex < g.s1 + 5)) continue;
    const o = c.dir === 'L' ? 1 : -1, n = c.angle > 2.85 ? 4 : 3, sA = c.i0 * ds, sB = c.i1 * ds, span = Math.max(10, (sB - sA) * 0.7), name = c.dir === 'L' ? 'sak_arrow_l' : 'sak_arrow_r';
    for (let k = 0; k < n; k++) {
      const s = c.sApex + (k / (n - 1) - 0.45) * span; if ((tr.tags || []).some((g) => (g.tag === 'tunnel' || g.tag === 'bridge' || g.tag === 'loop' || g.tag === 'dam' || g.tag === 'arch') && s > g.s0 - 6 && s < g.s1 + 6)) continue;
      const f = foot(s, o, [E(s) + 0.55, E(s) + 0.9], 0.9, 1.6); if (!f) continue;
      add(name, [f.x, f.y, f.z, tr.heading(Math.max(0, s - 22)) + Math.PI, 1.35, null, s]); level.solids.push({ x: f.x, z: f.z, r: 0.07, breakaway: true, loss: SIGN_LOSS }); nb++;
    }
  }
  level.sakuraSigns = Object.fromEntries(Object.entries(out).map(([k, l]) => [k, l.map((c) => Math.round(c[6] - road.sStart))]));   // for the dev shots
  let n = 0; for (const [k, l] of Object.entries(out)) n += await instProp(level, A, k, l, { chunk: 200, far: 420 });
  // [coll] the pack's curve arrow boards are printed yellow with black chevrons, the US (MUTCD W1-8) look; Japanese 矢印板 on a
  // prefectural mountain road are white arrows on blue. The print is recoloured in the shader: the yellow field to sign blue,
  // the black chevrons to retroreflective white (edges and wear keep their shading)
  level.root.traverse((o) => {
    if (!/^kit:sak_arrow/.test(o.name)) return;
    for (const im of o.children) {
      if (!im.material || !im.material.map) continue;
      const m = im.material.clone(); m.name = (m.name || '') + ':jp';
      m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 c = diffuseColor.rgb; float yel = smoothstep(0.08, 0.25, min(c.r, c.g) - c.b), lum = dot(c, vec3(0.3, 0.55, 0.15)), dark = 1.0 - smoothstep(0.03, 0.12, lum);
          diffuseColor.rgb = mix(c, vec3(0.012, 0.09, 0.32) * (lum / max(dot(vec3(0.75, 0.6, 0.08), vec3(0.3, 0.55, 0.15)), 1e-3)), yel);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.8, 0.82), dark * (1.0 - yel)); }`); };
      m.customProgramCacheKey = () => 'sakArrowJP';
      im.material = m;
    }
  });
  return { mirrors: nm, boards: nb, bigWarn: nBig, signs: n - nm - nb };
}

// ---------------------------------------------------------------- the gorge bridge: concrete deck edge, vermilion handrail
// (朱塗りの高欄, posts every 2 m, top and mid rails), piers down to the gorge floor.
// [brg] One closed concrete section, nothing to see through from any side: the deck slab carries on under the tarmac's edge to
// the parapet (the road mesh stops ~0.3 m short of it, and over the gorge that slit showed the valley floor), the parapet
// stands on it, the soffit closes the bottom, both ends are capped; an abutment block at each end of the span stands from the
// soffit down into the gorge side, and along the approaches a retaining wall carries the fascia down into the ground wherever
// the bank falls away below the deck.
async function buildBridge(level, A) {
  const { tr, P, E, ground } = frame(level), runs = merge((tr.tags || []).filter((g) => g.tag === 'bridge')); if (!runs.length) return 0;
  const mCurb = await texMat(A, 'concrete', 2.5, { color: 0xbdb9b0, side: THREE.DoubleSide }), mPier = await texMat(A, 'concrete_streak', 5, { color: 0xb6b2a8, side: THREE.DoubleSide });
  const red = new THREE.MeshStandardMaterial({ color: 0xb8321e, roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide }), boxes = [], piers = [];
  const mesh = (g, m, name) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; if (name) o.name = name; level.root.add(o); return o; };
  for (const R of runs) {
    const AP = 16;   // [coll] the parapet runs 16 m onto each approach (overlapping its end by a metre) to meet the guardrail (maps.js sakuraRail): no gap at the ends
    const list = []; for (let s = R.s0 - AP; s < R.s1 + AP; s += 1) list.push(s); list.push(R.s1 + AP);
    const sm = (R.s0 + R.s1) / 2, e = E(sm) + 0.3, rw = tr.val('rw', sm);
    if (level.road) level.road.wallLine(Math.round((R.s0 - AP) / tr.ds), Math.round((R.s1 + AP) / tr.ds), () => e - 0.3); if (level.road) level.road.deckEdge(R.s0 - AP, R.s1 + AP, e + 0.6);   // [brgwall] the parapet's inner face is the wall along its whole run (the line followed rw + 1.1, off the constant-width parapet where rw changes on the approaches)
    // [gapB] the parapet's inner face exactly on the barrier line (E): a wheel stops at the curb face, not 10 cm inside it
    // the span over the gorge (track channel gap): the deck's own ends are the abutments there
    let G0 = R.s1, G1 = R.s0; for (let s = R.s0; s <= R.s1; s += 0.5) if (tr.val('gap', s) > 0.5) { G0 = Math.min(G0, s); G1 = Math.max(G1, s); }
    if (G0 > G1) { G0 = R.s0 + 20; G1 = R.s1 - 20; }
    // the whole section, counter-clockwise seen from the start of the bridge (t right of the centre line, y over the road):
    // parapets (0.6 m wide, 0.55 m up), fascia down to the drip ledge, the soffit; the deck top under the tarmac's edge
    const half = [[e - 0.3, 0.0], [e - 0.3, 0.55], [e + 0.3, 0.55], [e + 0.3, -0.9], [e + 0.6, -0.9], [e + 0.6, -1.4], [e - 0.8, -1.75]];
    for (const sd of [-1, 1]) {
      const c = half.slice(0, 6).map(([t, y]) => [sd * t, y]);
      mesh(sweep(tr, list, sd < 0 ? c : c.slice().reverse()), mCurb, 'sakura:bridge-curb');
      // deck top from under the tarmac edge (its skirt) to the parapet's foot: closes the slit along both edges
      const top = [[sd * (rw - 0.2), -0.025], [sd * (rw + 0.08), -0.004], [sd * (e - 0.28), -0.004]];
      mesh(sweep(tr, list, sd < 0 ? top.slice().reverse() : top), mCurb, 'sakura:bridge-deck');
      for (const [y, r] of [[1.32, 0.06], [0.95, 0.04]]) { const ring = []; for (let k = 0; k <= 8; k++) { const a = Math.PI * 2 * k / 8; ring.push([sd * e + Math.cos(a) * r, y + Math.sin(a) * r]); } const rm = new THREE.Mesh(sweep(tr, list, ring), red); rm.castShadow = true; rm.receiveShadow = true; rm.name = 'sakura:bridge-handrail'; level.root.add(rm); }
      for (let s = R.s0 - AP + 1; s <= R.s1 + AP - 1; s += 2) { const p = P(s, sd * e); boxes.push([p.x, tr.y(s) + 0.97, p.z, 0.11, 0.84, 0.11, p.h, 0xffffff]); if (Math.round((s - R.s0) / 2) % 5 === 0) boxes.push([p.x, tr.y(s) + 1.4, p.z, 0.16, 0.1, 0.16, p.h, 0xffffff]); }
      // retaining wall under the fascia along the approaches, down into the bank wherever the ground is below the deck
      { const pos = [], uv = [], idx = []; let prev = -1;
        for (const s of list) {
          if (s > G0 - 0.5 && s < G1 + 0.5) { prev = -1; continue; }
          const y0 = tr.y(s), po = P(s, sd * (e + 0.6)), pi = P(s, sd * (e - 0.8)), gy = Math.min(ground(po.x, po.z, y0), ground(pi.x, pi.z, y0));
          const bot = Math.min(y0 - 1.5, gy - 0.6), a = pos.length / 3;
          pos.push(po.x, y0 - 1.4, po.z, po.x, bot, po.z); uv.push(s / 2.5, 0, s / 2.5, (y0 - 1.4 - bot) / 2.5);
          if (prev >= 0) { if (sd > 0) idx.push(prev, prev + 1, a, a, prev + 1, a + 1); else idx.push(prev, a, prev + 1, a, a + 1, prev + 1); }
          prev = a;
        }
        if (idx.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); mesh(g, mPier, 'sakura:bridge-wingwall'); } }
    }
    mesh(sweep(tr, list, [[-(e + 0.6), -1.4], [-(e - 0.8), -1.75], [e - 0.8, -1.75], [e + 0.6, -1.4]]), mPier, 'sakura:bridge-soffit');
    // end caps: the full section closed at both ends of the parapet run
    { const sec = [...half.map(([t, y]) => [t, y]), ...half.slice().reverse().map(([t, y]) => [-t, y])], pos = [], uv = [], idx = [];
      const tri = THREE.ShapeUtils.triangulateShape(sec.map(([t, y]) => new THREE.Vector2(t, y)), []);
      for (const s of [list[0], list[list.length - 1]]) { const a = pos.length / 3; for (const [t, y] of sec) { const p = P(s, t); pos.push(p.x, tr.y(s) + y, p.z); uv.push(t / 2.5, y / 2.5); } for (const f of tri) idx.push(a + f[0], a + f[1], a + f[2]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); mesh(g, mCurb, 'sakura:bridge-caps'); }
    // abutments: a block at each end of the span, from inside the deck (above the soffit's outer edges: no wedge of light under
    // the drip ledge) down past the lowest ground under it, reaching out over the gorge until the ground is 5 m under the deck
    // (so the deck never hangs over a wedge of open air at its ends)
    for (const [Gs, dir] of [[G0, 1], [G1, -1]]) {
      let a = Gs - dir * 4, b = Gs; const lowAt = (s) => { let m = Infinity; for (const t of [-(e + 0.6), -e * 0.5, 0, e * 0.5, e + 0.6]) { const p = P(s, t); m = Math.min(m, ground(p.x, p.z, tr.y(s))); } return m; };
      for (let k = 0; k < 40 && lowAt(b) > tr.y(b) - 1.75 - 5; k++) b += dir * 0.5;
      b += dir * 0.6; const s0 = Math.min(a, b), s1 = Math.max(a, b), sc = (s0 + s1) / 2, pc = P(sc, 0);
      let low = Infinity; for (let s = s0; s <= s1; s += 0.5) low = Math.min(low, lowAt(s));
      const yTop = Math.min(tr.y(s0), tr.y(s1)) - 1.38, yBot = Math.min(low, yTop - 3) - 2.5;
      piers.push([pc.x, (yTop + yBot) / 2, pc.z, 2 * (e + 0.6) - 0.02, yTop - yBot, s1 - s0, pc.h, 0xffffff]);
    }
    for (let s = R.s0 + 10; s < R.s1 - 5; s += 20) { if (s < G0 + 4 || s > G1 - 4) continue; for (const sd of [-1, 1]) { const p = P(s, sd * (E(s) - 1.5)), gy = Math.min(tr.y(s) - 8, ground(p.x, p.z, tr.y(s)) - 1.5); piers.push([p.x, (tr.y(s) - 1.6 + gy) / 2, p.z, 1.8, tr.y(s) - 1.6 - gy, 2.4, p.h, 0xffffff]); } }
  }
  boxesMesh(level, boxes, { material: red, name: 'sakura:bridge-rail' }); boxesMesh(level, piers, { material: mPier, name: 'sakura:bridge-piers' });
  return runs.length;
}

// ---------------------------------------------------------------- [gapB] the rockfall shed and the stone-walled gutter
// which side of the run the hill is on (the ground higher 8 m beyond the edge): +1 right, -1 left
function hillSide(level, R) {
  const { tr, P } = frame(level), T = level.terrain, sm = (R.s0 + R.s1) / 2, rw = tr.val('rw', sm);
  let d = 0; for (const s of [R.s0 + 5, sm, R.s1 - 5]) { const a = P(s, rw + 8), b = P(s, -(rw + 8)); d += T.height(a.x, a.z) - T.height(b.x, b.z); }
  return d >= 0 ? 1 : -1;
}
// 落石覆工: a reinforced-concrete gallery over the road where the slope above sheds rock. A battered back wall against the
// hill, a roof slab falling gently toward the valley (rock and soil slide off it), square columns on the valley side every
// 5 m on a sill beam, with the valley seen between them; the guardrail runs inside the columns (maps.js sakuraRail).
async function buildShed(level, A) {
  const { tr, E } = frame(level), runs = merge((tr.tags || []).filter((g) => g.tag === 'shed')); if (!runs.length) return null;
  const mC = await texMat(A, 'concrete_streak', 5, { color: 0xb4b0a6, side: THREE.DoubleSide }), cols = [];
  for (const R of runs) {
    const h = hillSide(level, R), list = []; for (let q = R.s0 - 1; q <= R.s1 + 1; q += 1) list.push(q);
    const e = E((R.s0 + R.s1) / 2), H = 6.2;
    const prof = (pts) => (h > 0 ? pts : pts.map(([t, y]) => [-t, y]).reverse());
    const wall = prof([[e, -0.3], [e, H], [e + 0.9, H + 0.4], [e + 1.6, -0.3]]);                                   // back wall, battered behind
    const roof = prof([[-(e + 2.0), H + 0.15], [-(e + 2.0), H - 0.55], [e + 0.2, H - 0.25], [e + 1.0, H + 0.55], [-(e + 2.0), H + 0.15]]);   // slab, its valley edge a beam
    const sill = prof([[-(e + 2.0), -0.3], [-(e + 2.0), 0.45], [-(e + 0.7), 0.45], [-(e + 0.7), -0.3]]);
    for (const [g, n] of [[sweep(tr, list, wall), 'gapB:shed-wall'], [sweep(tr, list, roof), 'gapB:shed-roof'], [sweep(tr, list, sill), 'gapB:shed-sill']]) { const o = new THREE.Mesh(g, mC); o.castShadow = o.receiveShadow = true; o.name = n; level.root.add(o); }
    // [hitbox] the barrier lines are the shed's drawn faces: its back wall on the hill side (one offset for the run: the line
    // used to follow the road's width and stood up to 0.6 m behind the concrete), the 45 cm sill on the valley side
    if (level.road && level.road.wallLine) { const i0 = Math.ceil((R.s0 - 1) / tr.ds), i1 = Math.floor((R.s1 + 1) / tr.ds); level.road.wallLine(i0, i1, () => e, [h > 0 ? 1 : 0]); level.road.wallLine(i0, i1, () => e + 0.7, [h > 0 ? 0 : 1]); }
    for (let q = R.s0 + 1; q <= R.s1 - 1; q += 5) { const hd = tr.heading(q), t = -h * (e + 1.35), x = tr.x(q) - Math.cos(hd) * t, z = tr.z(q) + Math.sin(hd) * t, y = tr.y(q); cols.push([x, y + (H - 0.1) / 2, z, 0.6, H + 0.1, 0.6, hd, 0xd8d4cc]); }
  }
  boxesMesh(level, cols, { material: mC, name: 'gapB:shed-columns' });
  return { runs: runs.length, columns: cols.length };
}
// 石積み: the cut bank faced with a dry-stone wall (battered, ~4.5 m) over a concrete U-gutter along the hill side
async function buildGutterWall(level, A) {
  const { tr } = frame(level), runs = merge((tr.tags || []).filter((g) => g.tag === 'gutter')); if (!runs.length) return null;
  const mG = await texMat(A, 'concrete', 2.4, { color: 0xa8a49c, side: THREE.DoubleSide });
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512; const x = cv.getContext('2d');
  // irregular dry-stone (野面積み): rough polygons of varied size and tone, dark gaps between them, no courses
  x.fillStyle = '#26241f'; x.fillRect(0, 0, 512, 512);
  const rn = (k) => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  for (let k = 0; k < 260; k++) {
    const cx = rn(k * 1.3) * 512, cy = rn(k * 2.7 + 1) * 512, R = 16 + rn(k * 3.1) * 26, n = 6 + Math.floor(rn(k * 4.9) * 3), g = 78 + rn(k * 5.3) * 60, tint = rn(k * 6.1) * 12;
    for (const [ox, oy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) {
      x.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rn(k + i) * 0.6, rr = R * (0.7 + 0.35 * rn(k * 7 + i)); x.lineTo(ox + cx + Math.cos(a) * rr * 1.25, oy + cy + Math.sin(a) * rr * 0.85); } x.closePath();
      x.fillStyle = `rgb(${g + tint | 0},${g + tint * 0.6 | 0},${g - 6 | 0})`; x.fill(); x.lineWidth = 3; x.strokeStyle = 'rgba(20,18,14,0.9)'; x.stroke();
      x.fillStyle = 'rgba(255,255,240,0.07)'; x.beginPath(); x.ellipse(ox + cx - R * 0.2, oy + cy - R * 0.25, R * 0.5, R * 0.3, 0, 0, 6.283); x.fill();
    }
  }
  for (let k = 0; k < 90; k++) { x.fillStyle = `rgba(${60 + rn(k) * 40 | 0},${80 + rn(k * 2) * 40 | 0},40,0.35)`; x.fillRect(rn(k * 8.1) * 512, rn(k * 9.7) * 512, 3 + rn(k) * 10, 2 + rn(k * 3) * 5); }   // moss in the joints
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = 8; tx.repeat.set(1 / 3, 1 / 3);
  const mS = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }); mS.name = 'gapB:ishigaki';
  for (const R of runs) {
    const h = hillSide(level, R), list = []; for (let q = R.s0; q <= R.s1; q += 1) list.push(q);
    const rw = tr.val('rw', (R.s0 + R.s1) / 2), side = (pts) => (h > 0 ? pts : pts.map(([t, y]) => [-t, y]).reverse());
    const gut = side([[rw + 0.05, -0.01], [rw + 0.18, -0.42], [rw + 0.7, -0.42], [rw + 0.82, 0.12], [rw + 1.0, 0.12]]);
    // [gapB] the wall faces the cut bank only: at every metre it rises (battered) to where the bank's ground is and its top
    // tucks 0.6 m into the slope, so it never stands up out of the hillside as a free wall (the user's "mountain edge
    // glitch"); where the bank is lower than 0.7 m there is no wall at all, only the gutter
    const T = level.terrain, pos = [], uv = [], idx = [], face = new Map(); let prev = -1;   // [hitbox] face: sample -> the wall's face at bumper height
    for (const q of list) {
      const hd = tr.heading(q), rx = -Math.cos(hd) * h, rz = Math.sin(hd) * h, cx = tr.x(q), cz = tr.z(q), y0 = tr.y(q);
      let top = 0; for (const d of [1.6, 2.4, 3.2]) top = Math.max(top, T.height(cx + rx * (rw + d), cz + rz * (rw + d)) - y0);
      top = Math.min(4.6, top);
      if (top < 0.7) { prev = -1; continue; }
      const k = pos.length / 3, foot = rw + 1.0, run = Math.min(1.3, top * 0.28);
      { const i = Math.round(q / tr.ds); face.set(i, Math.max(face.get(i) || 0, foot + run * Math.min(1, 0.45 / top))); }
      for (const [t, y, v] of [[foot, 0.05, 0], [foot + run, top, top], [foot + run + 1.6, top - 0.6, top + 1.6]]) { pos.push(cx + rx * t, y0 + y, cz + rz * t); uv.push(q, v); }
      if (prev >= 0) for (let j = 0; j < 2; j++) idx.push(prev + j, k + j, prev + j + 1, prev + j + 1, k + j, k + j + 1);
      prev = k;
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); wg.setIndex(idx); wg.computeVertexNormals();
    for (const [g, m, n] of [[sweep(tr, list, gut), mG, 'gapB:gutter'], [wg, mS, 'gapB:ishigaki']]) { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.name = n; level.root.add(o); }
    // [hitbox] the dry-stone wall is a wall: the barrier line runs along its face at bumper height wherever it is drawn (it was
    // open: a car ran through the stones and up the bank behind them)
    const road = level.road; if (road && road.wallLine) { const ks = [...face.keys()].sort((a, b) => a - b); let a = -1, b = -1; const flush = () => { if (a >= 0) road.wallLine(a, b, (i) => face.get(i) ?? face.get(i - 1) ?? face.get(i + 1), [h > 0 ? 1 : 0]); };
      for (const i of ks) { if (i === b + 1) b = i; else { flush(); a = b = i; } } flush(); }
  }
  return { runs: runs.length };
}

// ---------------------------------------------------------------- [gapB] old houses along the pass
// A few old Japanese houses from the user's downloads (jp_minka: a tiled-roof minka with a white plaster band and dark
// timber; jp_oldhouse: a weathered two-storey house with onigawara ridge ends, timber and glass sliding doors), set where a
// mountain road really has them: a farmhouse beside its vegetable field, a house by the torii, and a hamlet of three on a
// terrace. Each stands on a flat bench of ground 24-70 m off the road and within a few metres of its level (seen from the
// road, never in the way of it), front to the road, its foundations bedded into the slope; the trees and grass on its
// footprint are cleared. Instanced (one draw per material), clustered far versions past 260 m: ~6 houses, ~40 k triangles.
async function buildOldHouses(level, A) {
  const { tr, P, ground } = frame(level), road = level.road, T = level.terrain; if (!T) return null;
  const tags = tr.tags || [], pr = {};
  const nearTag = (s, pad) => tags.some((g) => (g.tag === 'tunnel' || g.tag === 'bridge') && s > g.s0 - pad && s < g.s1 + pad);
  const placed = [];
  // a flat bench for a footprint of radius r at (s, side, off): returns { x, y, z, yaw } or null
  const bench = (s, side, off, r) => {
    const p = P(s, side * (tr.val('rw', s) + off)), yR = tr.y(s);
    let lo = 1e9, hi = -1e9; for (let a = 0; a < 10; a++) for (const f of [0.45, 1]) { const h = T.height(p.x + Math.cos(a * 0.628) * r * f, p.z + Math.sin(a * 0.628) * r * f); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo > Math.max(4.5, r * 0.5)) return null;                           // a cliff, not a slope a terrace can be cut into
    if (hi < yR - 9 || lo > yR + 6) return null;                                 // near the road's level: seen from it
    if (tr.project(p.x, p.z, -1, pr).d < tr.val('rw', s) + 20) return null;     // clear of every leg of the road
    if (placed.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + r + 3)) return null;
    const c = P(s, 0); return { x: p.x, y: hi - 0.15, lo, z: p.z, yaw: Math.atan2(c.x - p.x, c.z - p.z), r };   // on the level of the uphill side: a terrace
  };
  const find = (s0, s1, r, offs = [24, 30, 38, 48, 60]) => { for (let s = s0; s < s1; s += 6) { if (nearTag(s, 40)) continue; for (const off of offs) for (const side of [-1, 1]) { const b = bench(s, side, off, r); if (b) return { ...b, s, side }; } } return null; };
  const len = road.sFinish - road.sStart, out = { jp_minka: [], jp_oldhouse: [] }, put = (name, b, dyaw = 0) => { out[name].push([b.x, b.y, b.z, b.yaw + dyaw, 1, null, b.s]); placed.push(b); };
  // 1. a farmhouse with its field (early in the run, where the slope eases)
  const farm = find(road.sStart + len * 0.12, road.sStart + len * 0.45, 9);
  let field = null;
  if (farm) {
    put('jp_minka', farm);
    // the field beside it, along the road: 26 x 16 m of furrowed soil and young greens, following the ground
    const ax = Math.cos(farm.yaw), az = -Math.sin(farm.yaw), fx = farm.x + ax * 22, fz = farm.z + az * 22;
    if (Math.abs(T.height(fx, fz) - farm.y) < 3) field = { x: fx, z: fz, yaw: farm.yaw };
  }
  // 2. a small house by the torii (the shrine's caretaker)
  const tor = tags.find((g) => g.tag === 'torii');
  if (tor) { const b = find(tor.s0 - 60, tor.s1 + 80, 8, [22, 28, 34, 42]); if (b) put('jp_oldhouse', b, 0.2); }
  // 3. a hamlet of three on a terrace further down
  for (let s = road.sStart + len * 0.55; s < road.sStart + len * 0.95; s += 12) {
    const a = find(s, s + 12, 10, [30, 40, 52]); if (!a) continue;
    const ux = Math.cos(a.yaw), uz = -Math.sin(a.yaw), mates = [];
    for (const [d, back, name] of [[17, 3, 'jp_oldhouse'], [-16, 4, 'jp_minka']]) {
      const x = a.x + ux * d - Math.sin(a.yaw) * back, z = a.z + uz * d - Math.cos(a.yaw) * back, pr2 = tr.project(x, z, -1, {});
      if (pr2.d < tr.val('rw', pr2.s) + 20) continue;
      let lo = 1e9, hi = -1e9; for (let k = 0; k < 10; k++) { const h = T.height(x + Math.cos(k * 0.628) * 8, z + Math.sin(k * 0.628) * 8); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (hi - lo < 4.5 && Math.abs(hi - 0.15 - a.y) < 2.5) mates.push([name, { x, y: a.y, lo, z, yaw: a.yaw + (d > 0 ? -0.12 : 0.15), r: 8, s: a.s }]);
    }
    if (mates.length < 1) continue;
    put('jp_minka', a, 0.05); for (const [n, b] of mates) put(n, b); break;
  }
  // clear the trees, grass and bushes off the footprints (and the field)
  const clear = placed.map((b) => [b.x, b.z, b.r + 2]); if (field) clear.push([field.x, field.z, 15]);
  if (level.scatter && level.scatter.cull) level.scatter.cull(/^(grass|cut|imp:|prop:(pine|oak|birch|cherry|sakura|bush|fern|spruce|snowpine|cedar|maple)|pine|spruce|log|deadtree)/, (x, z) => clear.some((c) => Math.hypot(x - c[0], z - c[1]) < c[2]));
  let n = 0; for (const [k, l] of Object.entries(out)) if (l.length) n += await instProp(level, A, k, l, { chunk: 300, far: 1400, lodDist: 260, cast: true });
  if (field) oldField(level, field);
  terraces(level, placed);
  return { houses: n, field: !!field, at: placed.map((b) => [Math.round(b.s - road.sStart), Math.round(b.x), +b.y.toFixed(1), Math.round(b.z), +b.yaw.toFixed(2)]) };
}
// [gapB] each house stands on a terrace cut into the slope: a dry-stone retaining wall (ishigaki) from its floor down to
// the ground on the downhill side, a gravel top round the house. One instanced box set, a stone-block canvas texture.
function terraces(level, placed) {
  const list = placed.filter((b) => b.lo !== undefined && b.y - b.lo > 0.4); if (!list.length) return;
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const x = cv.getContext('2d');
  x.fillStyle = '#4c4840'; x.fillRect(0, 0, 256, 256);
  for (let r = 0, y = 0; y < 256; r++) { const h = 18 + (r * 7) % 13; for (let px = -((r * 37) % 40); px < 256;) { const w = 26 + (((px * 13 + r * 7) % 30) + 30) % 30; const g = 92 + (((px + r * 31) % 40) + 40) % 40; x.fillStyle = `rgb(${g},${g - 4},${g - 12})`; x.fillRect(px + 2, y + 2, w - 3, h - 3); px += w; } y += h; }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  const g = new THREE.BoxGeometry(1, 1, 1), uv = g.attributes.uv, p = g.attributes.position;
  for (let k = 0; k < uv.count; k++) { const nx = Math.abs(g.attributes.normal.getX(k)), ny = Math.abs(g.attributes.normal.getY(k)); uv.setXY(k, (ny > 0.5 ? p.getX(k) : nx > 0.5 ? p.getZ(k) : p.getX(k)) * 4, (ny > 0.5 ? p.getZ(k) : p.getY(k)) * 2); }
  const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, metalness: 0 }), list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UPv = new THREE.Vector3(0, 1, 0);
  list.forEach((b, k) => { const h = b.y - b.lo + 1.2, side = b.r * 1.5 + 2; M.compose(V.set(b.x, b.y - h / 2 + 0.02, b.z), Q.setFromAxisAngle(UPv, b.yaw), S.set(side, h, side * 0.85)); im.setMatrixAt(k, M); });
  im.castShadow = true; im.receiveShadow = true; im.name = 'gapB:terraces'; level.root.add(im);
}
// a vegetable field: furrows of dark soil with rows of young greens, 26 x 16 m, draped on the ground (8 x 6 grid)
function oldField(level, f) {
  const T = level.terrain, W = 26, D = 16, NX = 12, NZ = 8, pos = [], uv = [], idx = [], ca = Math.cos(f.yaw), sa = Math.sin(f.yaw);
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const lx = (i / NX - 0.5) * W, lz = (j / NZ - 0.5) * D, x = f.x + lx * ca + lz * sa, z = f.z - lx * sa + lz * ca;
    pos.push(x, T.height(x, z) + 0.06, z); uv.push(i / NX, j / NZ);
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const x = cv.getContext('2d');
  x.fillStyle = '#4a3a2a'; x.fillRect(0, 0, 512, 256);
  for (let r = 0; r < 26; r++) { const y = r * 256 / 26; x.fillStyle = 'rgba(30,22,14,0.55)'; x.fillRect(0, y, 512, 3); x.fillStyle = 'rgba(110,90,66,0.35)'; x.fillRect(0, y + 4, 512, 2);
    if (r % 2 === 0) for (let k = 0; k < 120; k++) { const px = (k * 4.27 + r * 13) % 512; x.fillStyle = `rgba(${70 + (k % 5) * 8},${110 + (k % 7) * 9},${40 + (k % 3) * 6},0.9)`; x.beginPath(); x.arc(px, y + 6, 1.6 + (k % 3) * 0.5, 0, 6.28); x.fill(); } }
  x.strokeStyle = 'rgba(40,30,20,0.6)'; x.lineWidth = 6; x.strokeRect(0, 0, 512, 256);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  m.name = 'gapB:field'; m.receiveShadow = true; level.root.add(m);
}

// ---------------------------------------------------------------- [vista] the far view off the ledges
// What you see over a drop: the bay at the foot of the mountain closed in by wooded headlands 2.5-3.5 km out, then ridge after
// ridge behind them, each a little higher and further, to ~8 km. The near ridges crest at ~350-450 m, the far ones at 500-700 m
// (under the mountain the pass climbs), and a lone snow-capped volcano across the bay. They take the map's haze colour but their own amount of it (aerial perspective over ~7 km: the near
// ridges dark and green, the far ones pale), and their feet sink into the valley mist, so the crests stand out of it in rows.
// Terraced fields on the gentle lower slopes, cherry blossom and snow mottling the forest, fishing villages along the far
// shore with some windows lit. One mesh (~100 k triangles), one instanced set of houses, one point cloud of windows.
// (Before: real-scale ranges 9-34 km out, inside the fog that is opaque past 8.6 km: the ledges looked out on a blank haze.)
// [gapB] stone footings under the far houses: the ground mesh between its vertices can sit a metre or two under a house's
// corner; a 4 m plinth under each one (one instanced draw) keeps them standing on the ground, never floating
function townFootings(level, items, name) {
  const FP = { h0: [8, 6.6], h1: [8, 9.8], h2: [10.5, 7.6], h3: [7.4, 6.2], shop: [8, 10], apt: [12, 9], kura: [5.5, 4.5], shed: [14, 8] }, geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, -0.5, 0);   // [town2] the new kinds
  const m = new THREE.MeshStandardMaterial({ color: 0x77736a, roughness: 0.95, metalness: 0 }); m.name = 'sakura:footing';
  const im = new THREE.InstancedMesh(geo, m, items.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3();
  items.forEach((it, i) => { const f = FP[it[4]] || [8, 7]; Q.setFromAxisAngle(UP, it[3]); im.setMatrixAt(i, M.compose(V.set(it[0], it[1] - 0.05, it[2]), Q, S.set(f[0] * it[5] * 0.97, 4.5, f[1] * it[7] * 0.97))); });
  im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false; im.name = name; level.root.add(im); return im;
}
function buildVista(level) {
  const T = level.terrain, tr = level.track, def = level.def, sea = (def.biome.sea || {}).level ?? (tr.bounds.minY - 200), up = (def.biome.side || {}).up || [0, -1];
  const cx = T.ox + T.sx / 2, cz = T.oz + T.sz / 2, aUp = Math.atan2(up[1], up[0]), aF = aUp + Math.PI * 0.78;
  const R0 = Math.hypot(T.sx, T.sz) / 2 + 60, R1 = 8300;
  const NA = 1600, radii = []; for (let r = R0; r < R1; r *= r < R0 + 3600 ? 1.012 : 1.03) radii.push(r); radii.push(R1);   // [gapB] finer where it is seen close (was 900 x 1.028)
  const NR = radii.length, pos = new Float32Array(NA * NR * 3), col = new Float32Array(NA * NR * 3), kin = new Float32Array(NA * NR * 3), idx = [];
  const n2 = (x, z) => Math.sin(x * 1.7 + Math.sin(z * 1.3)) * 0.5 + Math.sin(z * 2.3 - x * 0.7 + 1.1) * 0.3 + Math.sin(x * 4.1 + z * 3.7) * 0.15 + Math.sin(x * 8.3 - z * 7.9 + 2.0) * 0.07;
  const ridge = (x, z) => { let a = 0, b = 1, f = 1; for (let o = 0; o < 5; o++) { const v = 1 - Math.abs(Math.sin(x * f * 1.13 + Math.sin(z * f * 0.71 + o)) * Math.cos(z * f * 0.97 - o * 1.7)); a += b * v * v; b *= 0.5; f *= 2.03; } return a / 1.94; };
  const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const H = (a, r) => {
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, kx = x / 2600, kz = z / 2600;
    const dA = Math.abs(((a - aUp + Math.PI * 3) % (Math.PI * 2)) - Math.PI), inland = Math.max(0, Math.cos(dA));
    // [vista2] the coast is never closer than ~300-500 m past the ring's inner edge: the terrain's own margin there lies ~40 m
    // under the sea, and the ring used to start at its inner edge 25-70 m up in the air (a sheet of mountain hanging over the
    // water, the valley town half on it). Now it starts under the water and rises out of it at the coast.
    const coast = Math.max(2300 + 600 * n2(kx * 0.7 + 3.1, kz * 0.7) + 450 * Math.sin(a * 3 + 1.2) - inland * 600, R0 + 300 + 220 * (0.5 + 0.5 * n2(kx * 0.9 + 5.3, kz * 0.9)));   // headlands and coves
    const dC = r - coast, land = sm(30, 800, dC);
    // ridges in rows: the envelope climbs with the distance, a slow ripple across it separates the rows (valleys between)
    const row = 0.72 + 0.28 * Math.cos((r - coast) / 1100 * Math.PI * 2 + n2(kx * 0.5, kz * 0.5) * 2.2);
    const amp = (330 + 300 * sm(coast, coast + 4500, r)) * (1 + 0.35 * inland) * (0.82 + 0.18 * n2(kx * 0.4 + 9, kz * 0.4));
    let rel = 52 + amp * row * (0.3 + 0.85 * Math.pow(ridge(kx * 1.5, kz * 1.5), 1.8)) + 22 * n2(kx * 6, kz * 6);
    rel *= 0.82 + 0.36 * Math.pow(ridge(kx * 4.2 + 1.3, kz * 4.2), 1.5);   // [vista2] sharper ridgelines and the valleys cut between them (were rounded blobs)
    if (rel > 470) rel = 470 + (rel - 470) * 0.45;   // the highest summits rounded off (~600-700 m)
    rel += land * sm(30, 120, rel) * (14 * (ridge(kx * 9, kz * 9) - 0.45) + 5 * n2(kx * 30, kz * 30));   // [gapB] spurs and gullies down the slopes, not smooth blobs (the flats by the shore stay flat)
    // a lone volcano across the bay (a Fuji-like cone, snow on its upper third), a little under the pass's own mountain
    const fx = x - (cx + Math.cos(aF) * 6600), fz = z - (cz + Math.sin(aF) * 6600), fd = Math.hypot(fx, fz) / 2700;
    if (fd < 1) rel = Math.max(rel, 30 + 590 * Math.pow(1 - fd, 1.55) * (1 - 0.06 * Math.max(0, 1 - fd * 9)));
    // [vista2] the shore: under the water a 35 % slope down to the bay's floor; out of it a sand beach (11 %, up to ~4.5 m) or
    // a rock slope (50 %, up to ~12 m), then the hills climb out of it
    const rocky = n2(kx * 2.3 + 7.1, kz * 2.3) > 0.05, shore = dC < 0 ? Math.max(-45, dC * 0.35) : rocky ? Math.min(dC * 0.5, 12) : Math.min(dC * 0.11, 4.5);
    return sea + shore + land * rel;
  };
  const forest = new THREE.Color(0x26331f), forest2 = new THREE.Color(0x34412a), pinkish = new THREE.Color(0x8a6a72), rock = new THREE.Color(0x5e5a54), field = new THREE.Color(0x6f7444), shore = new THREE.Color(0x5b5646), snow = new THREE.Color(0xd8dde6), sand = new THREE.Color(0x9a8b6c), wetSand = new THREE.Color(0x5f5644), c = new THREE.Color();
  const hs = new Float32Array(NA * NR);
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) hs[j * NA + i] = H(i / NA * Math.PI * 2, radii[j]);
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) {
    const a = i / NA * Math.PI * 2, r = radii[j], x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = hs[j * NA + i], rel = y - sea, kx = x / 2600, kz = z / 2600;
    const jn = Math.min(NR - 1, j + 1), i2 = (i + 1) % NA, slope = Math.max(Math.abs(hs[jn * NA + i] - y) / Math.max(1, radii[jn] - r), Math.abs(hs[j * NA + i2] - y) / Math.max(1, r * 2 * Math.PI / NA));
    pos.set([x, y, z], (j * NA + i) * 3);
    c.copy(rel < 12 ? shore : forest).lerp(forest2, Math.max(0, n2(kx * 11, kz * 11)) * 0.7);
    c.lerp(pinkish, Math.max(0, n2(kx * 23 + 4, kz * 23) - 0.35) * 0.55 * (1 - sm(250, 420, rel)));          // cherry blossom on the lower slopes
    c.lerp(field, sm(0.16, 0.06, slope) * sm(10, 25, rel) * (1 - sm(110, 170, rel)) * 0.85);                     // fields on the gentle foothills
    c.lerp(rock, sm(0.5, 0.9, slope) * 0.7);
    c.lerp(snow, sm(360, 470, rel + n2(kx * 17, kz * 17) * 60) * 0.75);
    if (rel < 6) c.copy(slope < 0.3 ? (rel < 0.8 ? wetSand : sand) : rock).lerp(shore, sm(3, 6, rel));   // [vista2] the beach (wet at the waterline) or the rocks
    col.set([c.r, c.g, c.b], (j * NA + i) * 3);
    kin.set([(rel < 12 ? 0 : 1) * (1 - sm(0.16, 0.06, slope) * sm(10, 25, rel) * (1 - sm(110, 170, rel))) * (1 - sm(0.5, 0.9, slope)) * (1 - sm(360, 470, rel)), sm(0.16, 0.06, slope) * sm(10, 25, rel) * (1 - sm(110, 170, rel)), sm(0.45, 0.85, slope)], (j * NA + i) * 3);   // [gapB] forest, fields, rock: the shader's own detail
    if (j) { const i1 = (i + 1) % NA, A0 = (j - 1) * NA + i, B0 = (j - 1) * NA + i1, C0 = j * NA + i, D0 = j * NA + i1; idx.push(A0, B0, C0, B0, D0, C0); }   // counter-clockwise seen from above (x = cos a, z = sin a)
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aK', new THREE.BufferAttribute(kin, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });   // [vista2] the offset (slope-scaled only): kilometres out the beach and the sea are within one depth step of each other; the land wins there
  const VU = { uTown: { value: new THREE.Vector4(0, 0, 0, 0) } };   // [gapB] the valley town (x, z, radius): its ground and the fields round it
  chainCompile(m, (sh) => {   // [gapB] the far ground's own detail: forest canopy (crowns and gaps, lit through a bump), rock on the steep faces, field
    // patchwork on the gentle low slopes and round the town, the old terrace bands; a crisper haze
    Object.assign(sh.uniforms, VU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aK; varying vec3 vVW; varying vec3 vK;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvVW = (modelMatrix * vec4(transformed, 1.0)).xyz; vK = aK;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vVW; varying vec3 vK; uniform vec4 uTown;
      float vh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(vh(i), vh(i + vec2(1.0, 0.0)), f.x), mix(vh(i + vec2(0.0, 1.0)), vh(i + vec2(1.0)), f.x), f.y); }
      float crowns(vec2 p) { vec2 q = p / 7.0, i = floor(q), f = fract(q); float d = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)); vec2 c = o + vec2(vh(i + o), vh(i + o + 7.3)) * 0.8 + 0.1; d = min(d, length(f - c)); } return 1.0 - smoothstep(0.15, 0.62, d); }
      float vHt(vec2 p, vec3 k) { return k.x * crowns(p) * 2.6 + k.z * (vn(p * 0.09) * 6.0 + vn(p * 0.31) * 1.6) + (vn(p * 0.016) - 0.5) * 9.0; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float rel = vVW.y - ${sea.toFixed(1)}; float band = smoothstep(14.0, 24.0, rel) * (1.0 - smoothstep(120.0, 170.0, rel));
        float tq = fract(rel / 3.6 + sin(vVW.x * 0.013 + vVW.z * 0.011) * 0.6); float bank = smoothstep(0.82, 0.95, tq);
        float fl = band * (1.0 - vK.x);
        diffuseColor.rgb *= 1.0 - fl * bank * 0.28; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.08, 1.1, 0.9), fl * (1.0 - bank) * 0.5);
        vec2 p = vVW.xz; float px = length(fwidth(p)), aa = 1.0 - smoothstep(1.5, 5.0, px), cr = mix(0.55, crowns(p), aa), big = vn(p * 0.004);
        diffuseColor.rgb *= mix(1.0, mix(0.62, 1.04, cr) * (0.88 + 0.22 * vn(p * 0.05)), vK.x);   // crowns, dark gaps between them (fading to their average where a crown is under ~2 px)
        // fields: a patchwork of plots (rotated grid, each its own crop), a darker line at each edge
        float tw = uTown.w > 0.0 ? 1.0 - smoothstep(uTown.w * 0.7, uTown.w * 2.6, length(p - uTown.xy)) : 0.0;
        float fw = clamp(vK.y + tw * 0.8 * (1.0 - vK.z), 0.0, 1.0);
        vec2 g = mat2(0.83, -0.56, 0.56, 0.83) * p / vec2(34.0, 22.0); vec2 gi = floor(g), gf = fract(g); float plot = vh(gi);
        vec3 crop = plot < 0.3 ? vec3(0.17, 0.23, 0.1) : plot < 0.55 ? vec3(0.26, 0.27, 0.13) : plot < 0.75 ? vec3(0.13, 0.19, 0.09) : vec3(0.24, 0.2, 0.14);   // rice and vegetable plots, a fallow one
        float edge = 1.0 - smoothstep(0.0, 0.05, min(min(gf.x, 1.0 - gf.x), min(gf.y, 1.0 - gf.y)));
        diffuseColor.rgb = mix(diffuseColor.rgb, crop * (0.85 + 0.3 * vn(p * 0.2)) * (1.0 - edge * 0.35 * aa), fw * 0.6 * (1.0 - smoothstep(80.0, 120.0, rel)));
        float inTown = uTown.w > 0.0 ? 1.0 - smoothstep(uTown.w * 0.55, uTown.w * 0.95, length(p - uTown.xy)) : 0.0;   // the town's own ground: gardens, yards, packed earth
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.2, 0.19, 0.16), vec3(0.15, 0.19, 0.1), vn(p * 0.12)), inTown * 0.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.29, 0.27) * (0.7 + 0.5 * vn(p * 0.12) + 0.2 * vn(p * 0.5)), vK.z * 0.75 * (1.0 - inTown));   // rock on the steep faces
        diffuseColor.rgb *= 0.9 + 0.2 * big; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 p = vVW.xz; float e = 1.2, h0 = vHt(p, vK), hx = vHt(p + vec2(e, 0.0), vK), hz = vHt(p + vec2(0.0, e), vK);
        float fade = 1.0 - smoothstep(1500.0, 5500.0, length(vVW - cameraPosition));
        vec3 bw = vec3(-(hx - h0) / e, 0.0, -(hz - h0) / e) * fade * 0.4 * (1.0 - smoothstep(1.5, 5.0, length(fwidth(p))));
        normal = normalize(normal + (viewMatrix * vec4(bw, 0.0)).xyz); }`)
      // the map's haze (its colour, toward the sun and the sky photo's horizon), but its own amount: aerial perspective over
      // ~9 km and only a thin mist on the valley floor, so the town and the near ridges stay crisp
      .replace('gl_FragColor.rgb = mix(gl_FragColor.rgb, atF.rgb, atF.a);', `{ float vd = length(vAtW - cameraPosition);
          float va = (1.0 - exp(-vd / 9000.0)) * 0.7, vm = 1.0 - smoothstep(${(sea + 8).toFixed(1)}, ${(sea + 90).toFixed(1)}, vAtW.y);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, atF.rgb, clamp(max(va, vm * 0.16), 0.0, 0.8)); }`);
  }, 'sak-vista2');
  const mesh = new THREE.Mesh(g, m); mesh.name = 'sakura:vista'; mesh.castShadow = false; mesh.receiveShadow = false; mesh.frustumCulled = false; level.root.add(mesh);
  // villages along the far shore and in the lower valleys: a few clusters of houses, some windows lit
  const houses = [], lit = [];
  for (let k = 0; k < 24000 && houses.length < 900; k++) {
    const a = hash(k * 1.31 + 0.7) * Math.PI * 2, r = R0 + 300 + hash(k * 2.17 + 3.3) * 3600, y = H(a, r), rel = y - sea;
    if (rel < 5 || rel > 60) continue;   // [vista2] above the beach
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, kx = x / 2600, kz = z / 2600;
    if (Math.abs(H(a, r + 30) - H(a, r - 30)) + Math.abs(H(a + 30 / r, r) - H(a - 30 / r, r)) > 9) continue;
    const cl = n2(kx * 3.1 + 1.7, kz * 3.1 - 0.4); if (cl < 0.35 && hash(k * 7.7) > 0.04) continue;
    const big = hash(k * 4.3) < 0.06, w = big ? 16 + hash(k) * 12 : 8 + hash(k * 3) * 5, d = big ? 12 + hash(k * 5) * 6 : 7 + hash(k * 7) * 3;
    houses.push([x, y, z, w, big ? 10 + hash(k * 11) * 6 : 6, d, hash(k * 13) * Math.PI, big]);
    if (hash(k * 17) < 0.5) lit.push(x, y + 2 + hash(k * 19) * 3, z);
  }
  if (houses.length) {   // [gapB] the same Japanese houses as the plain below the road (sakura_town.js); the big ones are shops
    const items = houses.map((h, i) => { const k = i % 4, kind = h[7] ? 'shop' : 'h' + k, nw = h[7] ? 8 : [8, 8, 10.5, 7.4][k], nd = h[7] ? 10 : [6.6, 9.8, 7.6, 6.2][k]; return [h[0], h[1] - 0.3, h[2], h[6], kind, h[3] / nw, 1, h[5] / nd, i * 0.617 + 0.3]; });
    instanceTown(level, items, 'sakura:vista-town');
    townFootings(level, items, 'sakura:vista-town-footings');
  }
  // [gapB] the valley town at the foot of the mountain: on the flattest low ground toward the valley, a grid of streets
  // (asphalt ribbons on the ground), ~300 houses and shops along them (the same instanced Japanese houses), street lights
  // and lit windows: one ribbon mesh, the shared house geometry, one point cloud
  {
    const aDn = aUp + Math.PI; let best = null;
    for (let k = 0; k < 2400; k++) {   // the nearest flat low ground on the far shore of the bay or in a valley mouth
      const a = aDn + (hash(k * 3.7 + 1) - 0.5) * 2 * Math.PI * 0.75, r = R0 + 120 + hash(k * 5.1 + 2) * 3300, y = H(a, r), rel = y - sea;   // [gapB] from nearer in
      if (rel < 6 || rel > 45) continue;   // [vista2] above the beach
      let lo = 1e9, hi = -1e9; for (let i = 0; i < 8; i++) { const da = Math.cos(i * 0.785) * 130 / r, dr = Math.sin(i * 0.785) * 130, h = H(a + da, r + dr); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (lo - sea < 4) continue; const sc = hi - lo + 0.012 * (r - R0);   // [gapB] nearer weighs more: the town sits in view below the road
      if (!best || sc < best.sc) best = { a, r, sc };
    }
    if (best) {
      const tx = -Math.sin(best.a), tz = Math.cos(best.a), rx = Math.cos(best.a), rz = Math.sin(best.a), ox = cx + rx * best.r, oz = cz + rz * best.r;
      const Hxy = (x, z) => { const dx = x - cx, dz = z - cz; return H(Math.atan2(dz, dx), Math.hypot(dx, dz)); };
      const items = [], spos = [], sidx = [], slights = []; let seed = 7;
      const street = (x0, z0, x1, z1, w) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / 12)), nx = -(z1 - z0) / L * w / 2, nz = (x1 - x0) / L * w / 2, b = spos.length / 3;
        for (let i = 0; i <= n; i++) { const f = i / n, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f; for (const sd of [-1, 1]) { const px = x + nx * sd, pz = z + nz * sd; spos.push(px, Hxy(px, pz) + 0.25, pz); } if (i % 3 === 1) { const lx = x + nx * 1.3, lz = z + nz * 1.3; slights.push(lx, Hxy(lx, lz) + 6, lz); } }
        for (let i = 0; i < n; i++) { const q = b + i * 2; sidx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } };
      // [town2] an organic town instead of a square grid: a round core of curving lanes round the centre, and roads branching
      // out from it that follow the flattest, lowest ground (up the valleys and along the foothills), houses lining both sides
      // of every road, thick in the core and thinning out along the branches. Every house differs: its kind (two-storey hipped,
      // L plan, one-storey, gabled, apartment block, storehouse, shop, shed), its width, depth and height, wall and roof colour.
      const relAt = (x, z) => Hxy(x, z) - sea, slopeAt = (x, z) => (Math.abs(Hxy(x + 8, z) - Hxy(x - 8, z)) + Math.abs(Hxy(x, z + 8) - Hxy(x, z - 8))) / 16;
      const okAt = (x, z) => { const rl = relAt(x, z); return rl > 4 && rl < 70 && slopeAt(x, z) < 0.17 && Math.hypot(x - cx, z - cz) > R0 + 80; };
      const roads = [];   // [polyline, width]
      for (const [rad, n0] of [[62, 18], [128, 30]]) {   // the core's two curving lanes (broken where the ground will not take them)
        let run = [];
        for (let k = 0; k <= n0; k++) { const a = k / n0 * Math.PI * 2, rr = rad * (1 + 0.18 * Math.sin(a * 3 + rad) + 0.08 * Math.sin(a * 5 + 1.7)), x = ox + Math.cos(a) * rr, z = oz + Math.sin(a) * rr;
          if (okAt(x, z) && hash(rad + k * 0.37) > 0.08) run.push([x, z]); else { if (run.length > 2) roads.push([run, 6]); run = []; } }
        if (run.length > 2) roads.push([run, 6]);
      }
      const NB = 6 + Math.floor(hash(ox * 0.013 + oz * 0.007) * 3);
      for (let b = 0; b < NB; b++) {   // branches: 18 m steps, each turning toward the flattest, lowest of five headings
        let ang = (b + hash(b * 3.1 + 0.4) * 0.6) / NB * Math.PI * 2, x = ox, z = oz; const pl = [[x, z]], steps = 10 + Math.floor(hash(b * 5.3 + 1.1) * 30);
        for (let k = 0; k < steps; k++) {
          let bestH = null, bs = 1e9;
          for (const da of [-0.55, -0.27, 0, 0.27, 0.55]) { const h2 = ang + da, nx = x + Math.cos(h2) * 18, nz = z + Math.sin(h2) * 18; if (!okAt(nx, nz)) continue; const sc = slopeAt(nx, nz) * 40 + Math.max(0, relAt(nx, nz) - 25) * 0.04 + Math.abs(da) * 0.6; if (sc < bs) { bs = sc; bestH = h2; } }
          if (bestH === null) break; ang = ang * 0.5 + bestH * 0.5; x += Math.cos(ang) * 18; z += Math.sin(ang) * 18; pl.push([x, z]);
        }
        if (pl.length > 3) roads.push([pl, b < 2 ? 8 : 6]);
      }
      for (const [pl, w] of roads) for (let k = 0; k + 1 < pl.length; k++) street(pl[k][0], pl[k][1], pl[k + 1][0], pl[k + 1][1], w);
      const grid = new Map(), gk = (x, z) => Math.floor(x / 20) + ',' + Math.floor(z / 20);
      const clear = (x, z, r) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const o of grid.get((Math.floor(x / 20) + i) + ',' + (Math.floor(z / 20) + j)) || []) if (Math.hypot(o[0] - x, o[1] - z) < o[2] + r) return false; return true; };
      const onRoad = (x, z, r) => roads.some(([pl, w]) => pl.some((p, k) => { if (k + 1 >= pl.length) return false; const q = pl[k + 1], dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz || 1, f = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / L2)); return Math.hypot(x - p[0] - dx * f, z - p[1] - dz * f) < w / 2 + r; }));
      const NOM = { h0: [8, 6.6], h1: [8, 9.8], h2: [10.5, 7.6], h3: [7.4, 6.2], shop: [8, 10], apt: [12, 9], kura: [5.5, 4.5], shed: [14, 8] };
      for (const [pl, w] of roads) for (let k = 0; k + 1 < pl.length; k++) {
        const p = pl[k], q = pl[k + 1], dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz) || 1, fx = dx / L, fz = dz / L;
        for (const sd of [-1, 1]) for (let u = 0; u < L; ) {
          seed++; const x0 = p[0] + fx * u, z0 = p[1] + fz * u, dC = Math.hypot(x0 - ox, z0 - oz), core = dC < 150;
          const hk = hash(seed * 6.7), kind = core && dC < 95 && hash(seed * 4.1) < 0.3 ? 'shop' : core && hk < 0.12 ? 'apt' : hk < 0.07 ? 'kura' : !core && hk > 0.95 ? 'shed' : 'h' + Math.floor(hash(seed * 8.3) * 4);
          const [nw, nd] = NOM[kind], sx = 0.82 + hash(seed * 1.3) * 0.4, sz = 0.85 + hash(seed * 2.9) * 0.3, sy = kind === 'apt' ? 0.8 + hash(seed * 7.1) * 0.55 : 0.88 + hash(seed * 7.1) * 0.3, wL = nw * sx, dL = nd * sz;
          u += wL / 2; const cu = Math.min(u, L), set = w / 2 + 1.6 + hash(seed * 3.3) * 2.4 + dL / 2, x = p[0] + fx * cu - fz * sd * set, z = p[1] + fz * cu + fx * sd * set; u += wL / 2 + 0.8 + hash(seed * 2.1) * (core ? 2 : 9);
          if (hash(seed * 5.7) > (core ? 0.94 : 0.85 * Math.exp(-(dC - 150) / 300))) continue;   // thick in the core, thinning out along the branches
          const r = Math.max(wL, dL) * 0.5; if (!okAt(x, z) || !clear(x, z, r * 0.9) || onRoad(x, z, Math.min(wL, dL) * 0.45)) continue;
          const y = Math.min(Hxy(x - fx * wL * 0.4, z - fz * wL * 0.4), Hxy(x + fx * wL * 0.4, z + fz * wL * 0.4), Hxy(x, z));   // on the lowest corner: the footing takes up the rest
          items.push([x, y - 0.15, z, Math.atan2(fz * sd, -fx * sd), kind, sx, sy, sz, seed * 0.37]);   // its front (+z) toward the road
          const key = gk(x, z); if (!grid.has(key)) grid.set(key, []); grid.get(key).push([x, z, r * 0.9]);
          if (hash(seed * 9.1) < 0.45) lit.push(x, y + 2 + hash(seed) * 3, z);
          if (items.length > 700) break;
        }
      }
      if (items.length) { instanceTown(level, items, 'sakura:valley-town'); townFootings(level, items, 'sakura:valley-town-footings'); VU.uTown.value.set(ox, oz, 0, 330); }
      // [gapB] a white kei truck (a Japanese mini truck: cab-over, a flat bed with drop sides) parked in front of a house
      { const hh = items.reduce((b, it) => (!b || Math.hypot(it[0] - ox, it[2] - oz) < Math.hypot(b[0] - ox, b[2] - oz) ? it : b), null);
        if (hh) { const kg = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.4, metalness: 0.2 }), dark = new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.7 }), glass = new THREE.MeshStandardMaterial({ color: 0x223040, roughness: 0.1, metalness: 0.3 });
          const bx = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; kg.add(o); };
          bx(1.4, 1.25, 1.25, 0, 1.05, 1.05, white); bx(1.3, 0.55, 0.05, 0, 1.35, 1.69, glass); bx(1.4, 0.12, 2.0, 0, 0.62, -0.55, white);
          for (const [x, z] of [[-0.7, -0.55], [0.7, -0.55]]) bx(0.04, 0.3, 2.0, x, 0.83, z, white); bx(1.4, 0.3, 0.04, 0, 0.83, -1.55, white); bx(1.4, 0.75, 0.04, 0, 1.0, 0.43, white);
          for (const [x, z] of [[-0.62, 1.05], [0.62, 1.05], [-0.62, -0.95], [0.62, -0.95]]) { const wq = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.18, 12), dark); wq.rotation.z = Math.PI / 2; wq.position.set(x, 0.27, z); kg.add(wq); }
          const yaw = hh[3], fx = Math.sin(yaw), fz = Math.cos(yaw), px = hh[0] + fx * 7 + Math.cos(yaw) * 2.5, pz = hh[2] + fz * 7 - Math.sin(yaw) * 2.5;
          kg.position.set(px, Hxy(px, pz) - 0.05, pz); kg.rotation.y = yaw + Math.PI / 2; kg.name = 'sakura:kei-truck'; level.root.add(kg); level.sakuraKei = [Math.round(px), Math.round(pz)]; } }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(spos, 3)); sg.setIndex(sidx); sg.computeVertexNormals();
      const sm = new THREE.MeshStandardMaterial({ color: 0x3b3c3f, roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); const sme = new THREE.Mesh(sg, sm); sme.name = 'sakura:valley-streets'; sme.frustumCulled = false; level.root.add(sme);
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(slights, 3));
      const lp = new THREE.Points(lg, new THREE.PointsMaterial({ color: new THREE.Color(0xffd29a).multiplyScalar(4), size: 3, sizeAttenuation: true, toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false })); lp.frustumCulled = false; lp.name = 'sakura:valley-lights'; level.root.add(lp);
      level.sakuraValleyTown = { houses: items.length, streetLights: slights.length / 3, at: [Math.round(ox), Math.round(oz)] };
    }
  }
  if (lit.length) {
    const gp = new THREE.BufferGeometry(); gp.setAttribute('position', new THREE.Float32BufferAttribute(lit, 3));
    const pts = new THREE.Points(gp, new THREE.PointsMaterial({ color: new THREE.Color(0xffc070).multiplyScalar(3), size: 2.2, sizeAttenuation: true, toneMapped: false, transparent: true, opacity: 0.85, depthWrite: false }));
    pts.frustumCulled = false; pts.name = 'sakura:vista-lights'; level.root.add(pts);
  }
  return { tris: idx.length / 3, houses: houses.length };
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

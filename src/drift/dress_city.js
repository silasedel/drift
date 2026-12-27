// NIGHT CITY: downtown after midnight, a street takeover. Dry, clear night. [td]
// The route is a run of real streets: concrete curbs, gutters and sidewalks line it (the road's barrier is an invisible wall
// at the curb face), the library's office blocks and storefronts stand at the back of the sidewalk with their fronts to the
// street, side streets open off it and are closed the way a takeover closes them: Type III barricades, water-filled
// barriers, cones and a car parked across behind. The square corners are real intersections (crosswalks, stop lines,
// mast-arm signals, the cross street carrying on past the closure). Ornamental street lamps, hydrants, parking meters, bus
// shelters, manholes and palms on the sidewalks. Towers further back make the skyline. At night every building's glass is
// lit floor by floor from a world-space grid of rooms (some on, most off), and the shop floors glow warm.
import * as THREE from 'three';
import { frame, hash, boxesMesh, glowMesh, lampHead, lampPool, closureProps, instProp } from './dress_kit.js';
import { cityGrid, dressDistrict } from './city_district.js';   // [city2] the city round the route
import { usSigns } from './city_signs.js';   // [city2] MUTCD curve warnings, chevrons, street name blades
import { tunnelBars, tunnelLight } from './tunnel_lights.js';   // [tunlights]
import { roofPlant } from './city_roofs.js';   // [polishU]
import { streetDetail } from './city_street.js';   // [polishU]
import { atmosInject } from '../run/atmos.js';   // [cityv2]

const SODIUM = 0xffb060, LED = 0xe4ecff, LAMP = 0xffe2bc;   // street lamps: warm-white LED retrofits (LA), sodium left on the viaduct and in the tunnel
const SW = 4.6, CURB = 0.15;                                                              // sidewalk width, curb height
// street-wall buildings: footprint along the street (w) and back from it (d) once turned to face the street; yaw: model
// turn that puts its main facade on +Z; glass: albedo luminance below which a facade texel counts as glass
// [cityv2] wall: false: no longer stood in the route's street wall (the library's plain 1990s office blocks read "generic and
// lame" there); the district still uses them now and then further back
const STREET = [
  { name: 'bld_off4', w: 32.0, d: 31.4, yaw: 0, glass: 0.16, k: 3, wall: false },
  { name: 'bld_off6', w: 32.0, d: 33.3, yaw: 0, glass: 0.16, k: 2, wall: false },
  { name: 'bld_off9', w: 36.1, d: 15.1, yaw: Math.PI / 2, glass: 0.3, k: 2, wall: false },
  { name: 'bld_off7', w: 43.2, d: 43.2, yaw: 0, glass: 0.14, k: 2, wall: false },   // [cityv2] round 2
  { name: 'bld_b28', w: 31.3, d: 23.6, yaw: 0, glass: 0.1, k: 1, wall: false },   // [cityv2] round 2
  { name: 'bld_sf6', w: 9.0, d: 12.3, yaw: 0, glass: 0.12, k: 2 },
  { name: 'bld_off5', w: 65.5, d: 56.6, yaw: 0, glass: 0.14, k: 1, wall: false },
  { name: 'bld_b23', w: 19.2, d: 21.9, yaw: 0, glass: 0.2, k: 2, wall: false },
  { name: 'bld_off4', w: 32.0, d: 31.4, yaw: 0, glass: 0.16, k: 3, wall: false },
  { name: 'SHOPS' },                                                                       // a run of small shopfronts
  { name: 'bld_v3_oldbrick', w: 17.45, d: 17.45, yaw: 0, glass: 0.1, k: 2 },   // [cityv2] round 2: the user's old brick-and-stone two-storey block (old-brick-building), a hero piece on the route
  // [assets] more of the other game's library (pages-gta6 web set, converted): an old brick mid-rise pair, a strip diner, a gas
  // station on its forecourt, a two-storey motel round its parking lot
  { name: 'bld_oldbrick', w: 24.7, d: 40.0, yaw: 0, glass: 0.18, k: 2, wall: false },   // [cityv2] round 3: its orange spandrel panels read as a pink / black checkerboard at night (every checkered tower in the elevated views was one of its 13 copies)
  // [cityv2] the diner, the gas station and the motel are suburban, not downtown LA: their lots (and more) are the district's
  // procedural historic-core mid-rises now (city_district.js procFront: Beaux-Arts, brick lofts, stucco, shops on the street floor)
  { name: 'PROC', w: 22, d: 24 }, { name: 'PROC', w: 16, d: 20 }, { name: 'PROC', w: 28, d: 26 },
  { name: 'PROC', w: 18, d: 22 }, { name: 'PROC', w: 24, d: 24 }, { name: 'PROC', w: 14, d: 18 },
  { name: 'bld_oldbrick', w: 24.7, d: 40.0, yaw: 0, glass: 0.18, k: 2, wall: false },   // [cityv2] round 3: its orange spandrel panels read as a pink / black checkerboard at night (every checkered tower in the elevated views was one of its 13 copies)
  { name: 'PARKING', w: 40, d: 32, yaw: 0 },                                                // [assets] a multi-storey parking deck (built here: there is no deck model in the library)
  { name: 'SHOPS' },
];
// small shops for the SHOPS runs: shallow fronts get a plain back building so the row reads solid from an angle
const SHOPS = [
  { name: 'bld_sf1', w: 5.2, d: 3.1, yaw: 0, glass: 0.18, back: [7.0, 12] },
  { name: 'bld_sf6', w: 9.0, d: 12.3, yaw: 0, glass: 0.12 },
];
const SKY = [
  { name: 'tower_dark', r: 40, glass: 0.16 }, { name: 'tower_glass', r: 38, glass: 0.22 }, { name: 'tower_slim', r: 38, glass: 0.18 },
  { name: 'tower_ribbed', r: 40, glass: 0.18 }, { name: 'tower_blue', r: 36, glass: 0.22 }, { name: 'bld_off11', r: 36, glass: 0.16 }, { name: 'bld_b18', r: 48, glass: 0.16 },
  { name: 'bld_gridtower', r: 56, glass: 0.2 }, { name: 'bld_v3_citadel', r: 30, glass: 0.1 },   // [cityv2] the user's art-deco-citadel, scaled to an 82 m tower { name: 'bld_redband', r: 42, glass: 0.18 }, { name: 'bld_podium', r: 66, glass: 0.18 }, { name: 'bld_concrete', r: 34, glass: 0.2 }, { name: 'bld_hotel', r: 42, glass: 0.18 },   // [assets]
];

// Night facade: lit rooms behind the glass. [gapC] The room grid is the building's own: each model's floor height, bay width and
// their phases are measured from its facade texture (facadeGrid below), and the grid runs in the model's own frame, so every
// lit room fills its window exactly (no lit cell crossing a slab, a mullion or a corner, rotated buildings included). About a
// third of the rooms burn: warm tungsten, cool LED or office fluorescent, a TV's blue in a few; ceiling light falling off
// toward the sill, blinds half down or slatted, a curtain, a lamp in one corner; the unlit ones show a dim interior (hall
// light, standby glow). The ground floor (shops, lobbies) glows warm.
function nightFacade(mat, glassLum, grid, grain = null) {
  const m = mat.clone(), G = grid || { fh: 3.6, y0: 0, bx: 3.4, px: 0, bz: 3.4, pz: 0 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlass = { value: glassLum };
    sh.uniforms.uGrain = { value: grain };   // [polishU] weathered concrete grain for the walls
    if (grain) sh.defines = Object.assign(sh.defines || {}, { FACADE_GRAIN: 1 });
    sh.uniforms.uGrid = { value: new THREE.Vector4(G.fh, G.y0, G.bx, G.px) };
    sh.uniforms.uGridZ = { value: new THREE.Vector2(G.bz, G.pz) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP; varying vec3 vLN; varying vec3 vBase; varying vec3 vVL;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 base = modelMatrix[3].xyz;
        #ifdef USE_INSTANCING
          base = (modelMatrix * instanceMatrix[3]).xyz;
        #endif
        vLP = transformed; vLN = objectNormal; vBase = base;
        // [polishU] the camera in the model's own frame: the ray into each lit room (interior mapping below)
        mat4 mLoc = modelMatrix;
        #ifdef USE_INSTANCING
          mLoc = modelMatrix * instanceMatrix;
        #endif
        vVL = transformed - (inverse(mLoc) * vec4(cameraPosition, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vLP; varying vec3 vLN; varying vec3 vBase; varying vec3 vVL; uniform float uGlass; uniform sampler2D uGrain; uniform vec4 uGrid; uniform vec2 uGridZ;
        float fhash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          vec3 ln = normalize(vLN);
          float wall = 1.0 - smoothstep(0.45, 0.75, abs(ln.y));
          float rel = 1.0;
          #ifdef USE_MAP
            vec3 avgc = textureLod(map, vMapUv, 5.0).rgb; float avg = dot(avgc, vec3(0.299, 0.587, 0.114)) + 1e-3;
            rel = smoothstep(0.92, 0.6, lum / avg);                                     // texels darker than the wall around them: the panes
          #endif
          float glass = max(rel * (1.0 - smoothstep(uGlass * 0.8, uGlass * 1.6, lum)), (1.0 - smoothstep(uGlass * 0.25, uGlass * 0.5, lum)) * 0.35) * wall;
          // [cityv2] round 3: no colored panel is glass. bld_oldbrick's orange spandrel panels are darker than its brick, so they
          // passed the test above and every one lit up as a room: the pink checkerboard tower in the elevated views (found by
          // raycasting the view, dev/cityv2_pick.js). Glass is near-grey: texels with real chroma are wall.
          { float chroma = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
            glass *= 1.0 - smoothstep(0.07, 0.15, chroma); }
          // the model's own room grid: along the facade (x for the faces looking along z, z for the side faces) and up it
          bool sx = abs(ln.x) > abs(ln.z);
          float hz = sx ? (vLP.z - uGridZ.y) / uGridZ.x : (vLP.x - uGrid.w) / uGrid.z, up = vLP.y;
          vec2 g = vec2(hz, (up - uGrid.y) / uGrid.x), cell = floor(g), f = fract(g);
          float face = (sx ? 1.0 : 3.0) + (sx ? sign(ln.x) : sign(ln.z));
          vec2 key = cell + vec2(face * 71.0 + floor(vBase.x * 0.37) * 3.1, floor(vBase.z * 0.53) * 1.7 + floor(vBase.y * 3.1));
          float h = fhash(key), h2 = fhash(key + 7.3), h3 = fhash(key + 3.1), h4 = fhash(key + 9.7);
          float floorOn = step(0.93, fhash(vec2(cell.y, face + floor(vBase.x * 0.37) * 3.1)));   // a whole floor still working
          float on = max(step(0.68, h), floorOn * step(0.25, h)) * step(1.0, cell.y);
          // the room's light: warm tungsten, office fluorescent, cool LED, a TV
          vec3 room = h2 < 0.5 ? mix(vec3(1.0, 0.6, 0.3), vec3(1.0, 0.76, 0.5), h3) : h2 < 0.75 ? vec3(0.86, 0.92, 0.88) : h2 < 0.93 ? vec3(0.7, 0.8, 1.0) : vec3(0.35, 0.5, 1.0);
          // [polishU] interior mapping: every window looks into a real room box (side walls, floor, ceiling, back wall at about a
          // bay's depth) traced from the camera ray in the model frame, so the rooms shift with parallax as you drive past instead
          // of reading as flat lit squares. Ceiling bright under its fitting, walls lit from above, floor and the furniture line
          // dark, light falling off toward the back; the lamp-in-a-corner rooms light one side wall instead of the ceiling.
          float BW = sx ? uGridZ.x : uGrid.z, FH = uGrid.x, DEPTH = max(BW, FH) * (0.9 + 0.5 * h3);
          vec3 rd = vec3((sx ? vVL.z : vVL.x) / BW, vVL.y / FH, -(sx ? sign(ln.x) * vVL.x : sign(ln.z) * vVL.z) / DEPTH);
          vec3 ro = vec3(f.x, f.y, 0.0);
          float tx = rd.x > 0.0 ? (1.0 - ro.x) / rd.x : -ro.x / min(rd.x, -1e-4), ty = rd.y > 0.0 ? (1.0 - ro.y) / rd.y : -ro.y / min(rd.y, -1e-4), tz = 1.0 / max(rd.z, 1e-4);
          float tH = min(tz, min(tx, ty)); vec3 hp = ro + rd * tH;
          float side = h4 < 0.25 ? (h3 < 0.5 ? 1.0 - hp.x : hp.x) : 0.5;                 // a lamp in one corner: that side brighter
          float ceil = tH == tz ? (0.55 + 0.45 * smoothstep(0.0, 0.9, hp.y)) * (0.75 + 0.5 * side) * (1.0 - 0.8 * step(hp.y, 0.3 + 0.12 * h4) * step(0.15 + 0.3 * h2, hp.x) * step(hp.x, 0.7 + 0.25 * h3))   // back wall, a desk / sofa line
                    : tH == ty ? (rd.y > 0.0 ? 1.0 + 1.6 * (1.0 - smoothstep(0.05, 0.3, length(hp.xz - vec2(0.5, 0.45)))) : 0.1 + 0.1 * hp.z)   // ceiling with its fitting / floor
                    : (0.22 + 0.36 * hp.y) * (0.6 + 0.8 * side);                                // side wall, lit from above
          ceil *= 1.0 - 0.45 * smoothstep(0.0, 1.0, hp.z);                                 // darker toward the back
          float lampC = 0.9;
          float blind = h4 > 0.6 ? smoothstep(0.6, 0.55, 1.0 - f.y) * 0.65 * step(0.75, h4) + step(0.88, h4) * (0.45 + 0.55 * step(0.5, fract(f.y * 16.0))) * 0.5 : 0.0;
          float curtain = step(0.9, h3) * smoothstep(0.3, 0.42, abs(f.x - 0.5));
          vec3 lit = room * ceil * lampC * (1.0 - blind) * mix(vec3(1.0), vec3(1.0, 0.45, 0.3), curtain * 0.8) * (0.35 + 0.8 * fhash(key + 5.5));
          float soft = smoothstep(0.0, 0.06, f.x) * smoothstep(1.0, 0.94, f.x) * smoothstep(0.0, 0.06, f.y) * smoothstep(1.0, 0.94, f.y);
          vec3 dim = vec3(0.05, 0.045, 0.04) * step(0.8, h2) * step(1.0, cell.y) * (0.5 + ceil);   // unlit: a hall light, a standby glow (in the same room box)
          float shop = (1.0 - smoothstep(4.2, 5.0, up)) * step(0.3, up);
          totalEmissiveRadiance += glass * ((on * lit * 1.15 + (1.0 - on) * dim) * soft + shop * vec3(1.0, 0.74, 0.48) * 0.42);
          // [polishU] materials. Glass: smooth and dark, so it mirrors the street lamps (pooled specular) and the sky glow, the
          // pane recessed in its frame (darker and rougher toward the mullions); the walls: a little less saturated (the
          // library's lavender and grey panels read as plastic), matte, with a weathered concrete grain and rain streaks
          // running down from the sills, in the model's own frame (every building differs, nothing swims)
          // curtain-wall panels whose texture baked a daytime sky into the glass (lavender / pale blue, no darker than the
          // frame, so the glass test above misses them): they are glass too, unlit (no room behind a spandrel panel)
          float skyPane = smoothstep(0.03, 0.09, diffuseColor.b - 0.5 * (diffuseColor.r + diffuseColor.g)) * (1.0 - glass) * wall * (1.0 - shop);
          float frame = mix(0.45, 1.0, soft), gl1 = max(glass * (1.0 - shop), skyPane);
          roughnessFactor = mix(roughnessFactor, mix(0.5, 0.05, soft), gl1);
          metalnessFactor = mix(metalnessFactor, 0.0, gl1);
          diffuseColor.rgb *= mix(1.0, 0.3 * frame, gl1);
          float wl = 1.0 - max(glass, skyPane), lw = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lw), 0.3 * wl);
          #ifdef FACADE_GRAIN
            vec2 gu = (sx ? vLP.zy : vLP.xy) * 0.29 + vBase.xz * 0.013;
            float gn = dot(texture2D(uGrain, gu).rgb, vec3(0.333)), gs = dot(texture2D(uGrain, gu * 0.23 + 0.37).rgb, vec3(0.333));
            float streak = smoothstep(0.42, 0.0, abs(f.x - 0.5)) * smoothstep(0.35, 0.0, f.y) * (0.5 + gs) * step(1.0, cell.y);
            diffuseColor.rgb *= mix(1.0, (0.62 + 0.8 * gn) * (1.0 - 0.22 * streak), 0.75 * wl);
            roughnessFactor = mix(roughnessFactor, 0.72 + 0.25 * gn, wl);
          #else
            roughnessFactor = mix(roughnessFactor, 0.85, wl);
          #endif
        }`);
  };
  m.customProgramCacheKey = () => 'city-night-facade4' + (grain ? 'g' : '');   // [polishU] interior mapping, glass and wall materials
  m.envMapIntensity = 0.5;
  return m;
}

// [gapC] A model's room grid, measured from its facade: sample the facade texture over every wall triangle (model frame), mark
// the glass (texels darker than the glass threshold), and find the period and phase of the glass up the wall (floors) and along
// each facade axis (bays). The cell boundary goes where the glass is least: the slab line, the mullion or pier.
const _gridCache = new Map();
function facadeGrid(name, parts, glassLum) {
  if (_gridCache.has(name)) return _gridCache.get(name);
  const BIN = 0.1, hy = new Map(), hx = new Map(), hzz = new Map(), cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
  const acc = (H, v, gl) => { const k = Math.round(v / BIN); const e = H.get(k) || [0, 0]; e[0] += gl; e[1]++; H.set(k, e); };
  const SL = [], SY = [], SA = [], SX = [];   // samples: luminance, height, position along the facade, which axis
  let samples = 0;
  for (const part of parts) {
    const g = part.geometry, mp = part.material && part.material.map, img = mp && mp.image; if (!img || !g.attributes.uv) continue;
    const W = Math.min(512, img.width || 0), Hh = Math.min(512, img.height || 0); if (!W || !Hh) continue;
    cv.width = W; cv.height = Hh; try { ctx.drawImage(img, 0, 0, W, Hh); } catch (e) { continue; }
    let px; try { px = ctx.getImageData(0, 0, W, Hh).data; } catch (e) { continue; }
    const P = g.attributes.position.array, U = g.attributes.uv.array, I = g.index ? g.index.array : null, nT = (I ? I.length : P.length / 3) / 3;
    const flip = mp.flipY;
    const vi = (t, k) => (I ? I[t * 3 + k] : t * 3 + k);
    for (let t = 0; t < nT; t++) {
      const a = vi(t, 0), b = vi(t, 1), c = vi(t, 2);
      const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], e1 = [P[b * 3] - ax, P[b * 3 + 1] - ay, P[b * 3 + 2] - az], e2 = [P[c * 3] - ax, P[c * 3 + 1] - ay, P[c * 3 + 2] - az];
      const nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0], area = Math.hypot(nx, ny, nz) / 2;
      if (area < 1e-4 || Math.abs(ny) / (area * 2) > 0.3) continue;
      const sx = Math.abs(nx) > Math.abs(nz), n = Math.min(400, Math.ceil(area * 3));
      for (let k = 0; k < n; k++) {
        let r1 = hash(t * 13.1 + k * 1.7), r2 = hash(t * 7.7 + k * 3.3 + 0.5); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
        const y = ay + e1[1] * r1 + e2[1] * r2, along = sx ? az + e1[2] * r1 + e2[2] * r2 : ax + e1[0] * r1 + e2[0] * r2;
        let u = U[a * 2] + (U[b * 2] - U[a * 2]) * r1 + (U[c * 2] - U[a * 2]) * r2, v = U[a * 2 + 1] + (U[b * 2 + 1] - U[a * 2 + 1]) * r1 + (U[c * 2 + 1] - U[a * 2 + 1]) * r2;
        u -= Math.floor(u); v -= Math.floor(v); if (flip) v = 1 - v;
        const o = (Math.min(Hh - 1, Math.floor(v * Hh)) * W + Math.min(W - 1, Math.floor(u * W))) * 4;
        SL.push((0.299 * px[o] + 0.587 * px[o + 1] + 0.114 * px[o + 2]) / 255); SY.push(y); SA.push(along); SX.push(sx ? 1 : 0); samples++;
      }
    }
  }
  // the glass: the darker part of the facade (below its 38th percentile of brightness), so the mask has contrast on any texture
  if (samples) {
    const sorted = Float32Array.from(SL).sort(), thr = sorted[Math.floor(sorted.length * 0.38)];
    for (let i = 0; i < samples; i++) { const gl = SL[i] <= thr ? 1 : 0; acc(hy, SY[i], gl); acc(SX[i] ? hzz : hx, SA[i], gl); }
  }
  // period and phase of a profile: autocorrelation over the lags [lo, hi] m, then the fold's minimum
  const period = (H, lo, hi, def) => {
    const keys = [...H.keys()].filter((k) => H.get(k)[1] >= 3).sort((p, q) => p - q); if (keys.length < 30) return { p: def, ph: 0, q: 0 };
    const k0 = keys[0], k1 = keys[keys.length - 1], N = k1 - k0 + 1, prof = new Float32Array(N), w = new Float32Array(N);
    let mean = 0, nn = 0; for (const k of keys) { const e = H.get(k); prof[k - k0] = e[0] / e[1]; w[k - k0] = 1; mean += e[0] / e[1]; nn++; } mean /= nn;
    for (let i = 0; i < N; i++) if (w[i]) prof[i] -= mean;
    let best = -1, bl = 0; const corr = [];
    for (let L = Math.round(lo / BIN); L <= Math.round(hi / BIN); L++) { let s = 0, a2 = 0, b2 = 0; for (let i = 0; i + L < N; i++) if (w[i] && w[i + L]) { s += prof[i] * prof[i + L]; a2 += prof[i] * prof[i]; b2 += prof[i + L] * prof[i + L]; } const c = s / Math.sqrt(a2 * b2 + 1e-9); corr.push([L, c]); }
    // the first strong peak (not a multiple of the true period): the smallest lag within 85 % of the best
    for (const [, c] of corr) best = Math.max(best, c);
    for (let i = 1; i < corr.length - 1; i++) { const [L, c] = corr[i]; if (c >= best * 0.85 && c >= corr[i - 1][1] && c >= corr[i + 1][1]) { bl = L; break; } }
    if (!bl || best < 0.2) return { p: def, ph: 0, q: best };
    const fold = new Float32Array(bl), fc = new Float32Array(bl); for (let i = 0; i < N; i++) if (w[i]) { const j = (((k0 + i) % bl) + bl) % bl; fold[j] += prof[i]; fc[j]++; }
    let mi = 0, mv = 1e9; for (let j = 0; j < bl; j++) { const v = fc[j] ? fold[j] / fc[j] : 1e9; let s = 0; for (const d of [-1, 0, 1]) { const jj = (j + d + bl) % bl; s += fc[jj] ? fold[jj] / fc[jj] : 0; } if (v < 1e8 && s < mv) { mv = s; mi = j; } }
    return { p: bl * BIN, ph: mi * BIN, q: best };
  };
  const fy = period(hy, 2.6, 5.2, 3.6), fx = period(hx, 1.1, 4.8, 3.4), fz = period(hzz, 1.1, 4.8, 3.4);
  const grid = { fh: fy.p, y0: fy.ph, bx: fx.p, px: fx.ph, bz: fz.p, pz: fz.ph, q: [+fy.q.toFixed(2), +fx.q.toFixed(2), +fz.q.toFixed(2)], samples };
  _gridCache.set(name, grid);
  return grid;
}

// [gapC] The light in the air under each street lamp: a soft cone of scattered light hanging from the head to the ground (night
// air downtown carries a little dust and damp, so every head throws a visible cone). One instanced, additive, open cone mesh:
// brightest at the head and fading to nothing at the ground (so it never shows a hard edge where it meets the street or a car),
// soft at its silhouette (the light is in a volume: the path through it is shortest at the rim), faded out near the lens and
// past ~260 m. Cobra heads throw a wide flattened cone; the ornamental globes a narrower, rounder glow. Matches the lamp-light
// pass of 6e8f69d: the same heads, the same colors. list: [x, yHead, z, height to the ground, color, ornamental 0/1]
function lampCones(level, list) {
  if (!list.length) return null;
  const lite = !!(level.q && level.q.lodK), geo = new THREE.CylinderGeometry(0.06, 1, 1, lite ? 10 : 14, lite ? 1 : 3, true); geo.translate(0, -0.5, 0);   // apex at 0, base at -1; [gapE] laptop tiers: 20 triangles a cone (was 84)
  const n = list.length, im = new THREE.InstancedMesh(geo, null, n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  list.forEach((c, i) => { const h = c[3] - 0.25, r = c[5] ? h * 0.42 : h * 0.62; M.compose(V.set(c[0], c[1] - 0.25, c[2]), Q.identity(), S.set(r, h, r)); im.setMatrixAt(i, M); im.setColorAt(i, C.set(c[4])); });
  const mat = new THREE.ShaderMaterial({
    // [cityv2] round 2: the cones were the orange fog wall down every street (bisected with dev/cityv2_haze2.js: hiding the
    // cones and head glows alone cleared the far street; fog, mist, bloom and the post halo changed little). Edge-on, dozens of
    // additive cones stacked into a wall. A clear dry LA night shows a faint cone under a head close by, nothing far off.
    uniforms: { uGain: { value: 0.07 }, uNear: { value: 3.0 }, uFar: { value: 70 } },
    vertexShader: /* glsl */`
      varying float vT; varying vec3 vCol; varying float vRim; varying float vFade;
      uniform float uNear, uFar;
      void main(){
        vT = -position.y;                                                          // 0 at the head, 1 at the ground
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vec3 wn = normalize(mat3(modelMatrix * instanceMatrix) * vec3(normal.x, 0.0, normal.z));
        vec3 vd = normalize(cameraPosition - wp.xyz);
        vRim = abs(dot(wn, vd));                                                   // facing the eye: the long path through the cone
        vCol = instanceColor;
        float d = distance(cameraPosition, wp.xyz);
        vFade = smoothstep(uNear * 0.4, uNear * 2.0, d) * (1.0 - smoothstep(uFar * 0.6, uFar, d));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform float uGain; varying float vT; varying vec3 vCol; varying float vRim; varying float vFade;
      void main(){
        float along = exp(-vT * 2.6) * (1.0 - smoothstep(0.55, 1.0, vT));             // bright under the head, gone at the ground
        float soft = smoothstep(0.0, 0.7, vRim); soft *= soft;                         // the cone's rim melts into the dark
        float a = along * soft * vFade * uGain;
        if (a < 0.0004) discard;
        gl_FragColor = vec4(vCol * a, 1.0);
      }`,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
  im.material = mat; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false; im.renderOrder = 4; im.name = 'city:lampCones'; im.userData.split = { cell: 90, far: 72, min: 0 };   // [split] faded out past 70 m
  level.root.add(im);
  return im;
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
  const raised = (s, pad = 0) => inTag('ramp', s, pad) || inTag('viaduct', s, pad) || inTag('tunnel', s, pad);   // ('viaduct' also tags the curve off the bridge [city2])
  const _pr = {}; const clearOf = (x, z, need) => { tr.project(x, z, -1, _pr); return _pr.d - E(_pr.s) >= need; };
  const yAt = (s) => tr.y(Math.max(0, Math.min(tr.length, s)));
  const lists = {};
  // [assets] poles, signs and street furniture never stand where the car drives (the route cuts the inside corner of every square
  // turn, so corner-based placements could land on the asphalt): anything of these kinds closer than 0.15 m to the wall is dropped
  const POLE = /^(st_signal|st_lamp|lamp_arm|sg_|fu_(?!stormdrain)|st_hydrant|st_meter|st_shelter|palm_|city_)/;   // [new2] + street trees
  let dropped = 0; const put = (name, x, y, z, yaw, sc = 1, hex = null) => { if (POLE.test(name) && !clearOf(x, z, 0.15)) { dropped++; return; } (lists[name] || (lists[name] = [])).push([x, y, z, yaw, sc, hex]); };
  const procFronts = [];   // [cityv2]
  const boxes = [], glows = [], cones = [], spots = [], decals = [], asphalt = [], walks = [], backs = [], backBld = [], shopFronts = [], foot = [];   // foot: [city2] footprints of the street wall, for the district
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
  // [city2] the side streets are the district's grid streets where they meet the route (city_district.js cityGrid): one at every
  // crossing of a grid line on a straight, both sides open (a side is dropped below where it would run into something)
  const G = cityGrid(level), SIDE = [];
  for (let i = Math.round(sA / ds), k = 0; i < Math.round(sB / ds); i++) {
    const s = i * ds, dh = tr.head[i] - G.bh, u = G.toU(tr.px[i], tr.pz[i]), v = G.toV(tr.px[i], tr.pz[i]);
    const L = Math.abs(Math.cos(dh)) < 0.03 ? G.UL : Math.abs(Math.sin(dh)) < 0.03 ? G.VL : null; if (!L) continue;
    const c = L === G.UL ? u : v, hit = L.find((l) => !l.route && Math.abs(l.c - c) <= ds * 0.51); if (!hit) continue;
    const ok = !raised(s, 34) && !nearX(s, 32) && Math.abs(tr.curvature(s)) < 1 / 150 && Math.abs(tr.curvature(s - 10)) < 1 / 150 && Math.abs(tr.curvature(s + 10)) < 1 / 150 && !SIDE.some((q) => Math.abs(q.s - s) < 30);
    if (ok) SIDE.push({ s, side: 1, w: 2 * hit.hw, both: true, k: k++ });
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
        if (road.railCurb) road.railCurb[side < 0 ? 0 : 1][i] = 1;   // [hitbox] a kerbstone on the barrier line here: the tires meet it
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

  // [assets] multi-storey parking deck: five open levels of post-tensioned slabs on a column grid, spandrel walls round each
  // level, a ramp, cars parked inside, cool fluorescent tubes under every slab; ground floor entrance on the street side
  const deckCars = [];
  const parkingDeck = (cx, y0, cz, yaw, w, d, seed) => {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw), at = (u, v) => [cx + rx * u + fx * v, cz + rz * u + fz * v];
    const LV = 5, FH = 3.1, CON = [0xa29e96, 0x9a968e, 0xaaa69e][seed % 3];
    for (let L = 0; L <= LV; L++) {
      const y = y0 + L * FH;
      if (L > 0) { const [x, z] = at(0, 0); backs.push([x, y - 0.18, z, w, 0.36, d, yaw, CON, 0.95]); }                       // slab
      if (L > 0) for (const [u, v, sw, sd] of [[0, d / 2 - 0.12, w, 0.24], [0, -d / 2 + 0.12, w, 0.24], [w / 2 - 0.12, 0, 0.24, d], [-w / 2 + 0.12, 0, 0.24, d]]) { const [x, z] = at(u, v); backs.push([x, y + 0.55, z, sw, 1.1, sd, yaw, 0xb4b0a8, 0.95]); }   // spandrel walls
      if (L < LV) for (let u = -w / 2 + 0.4; u <= w / 2 - 0.3; u += (w - 0.8) / 5) for (let v = -d / 2 + 0.4; v <= d / 2 - 0.3; v += (d - 0.8) / 3) { const [x, z] = at(u, v); backs.push([x, y + FH / 2, z, 0.55, FH, 0.55, yaw, 0x8e8a84, 0.9]); }   // columns
      if (L < LV) for (let u = -w / 2 + 4; u < w / 2 - 3; u += 7) { const [x, z] = at(u, d / 2 - 3); glows.push([x, y + FH - 0.25, z, 0.25, 0xdfeaff, 1.6]); }   // fluorescent tubes
      if (L > 0 && L < LV + 1) for (let k = 0; k < 6; k++) if (hash(seed * 7 + L * 13 + k) < 0.55) { const [x, z] = at(-w / 2 + 3.5 + k * 5.6, -d / 2 + 4.2); deckCars.push([x, y + 0.02, z, yaw + (hash(k + L) < 0.5 ? 0 : Math.PI), hash(seed + L * 3 + k)]); }
    }
    { const [x, z] = at(w / 2 - 4, 0); for (let L = 0; L < LV; L++) backs.push([x, y0 + L * FH + FH / 2, z, 6, 0.3, d * 0.6, yaw, 0x8a867e, 0.9]); }   // ramp slabs (simplified)
  };
  // ---- street walls: buildings at the back of the sidewalk, fronts to the street
  const mats = new Map();
  const bl = { }; for (const b of STREET) bl[b.name] = b;
  const WALLP = STREET.filter((b) => b.wall !== false);   // [cityv2]
  for (const side of [-1, 1]) {
    const pts = [];
    for (let i = 2; i < n - 2; i++) { const h = tr.head[i], t = side * (road.rw[i] + road.railOff + SW + 0.6); pts.push([tr.px[i] - Math.cos(h) * t, tr.pz[i] + Math.sin(h) * t, i * ds, h]); }
    const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    const dAt = (s) => { let k = 0; while (k < pts.length - 1 && pts[k][2] < s) k++; return cum[k]; };
    let d = dAt(sA), lot = 0, shopRun = 0; const dEnd = dAt(sB);
    while (d < dEnd) {
      lot++;
      let pick = WALLP[Math.floor(hash(lot * 7.31 + side * 3.3) * WALLP.length)], isShop = false;
      if (pick.name === 'SHOPS' || shopRun > 0) { isShop = true; if (shopRun <= 0) shopRun = 3 + Math.floor(hash(lot * 1.9) * 4); pick = SHOPS[Math.floor(hash(lot * 3.7 + side) * SHOPS.length)]; shopRun--; }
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
      foot.push({ x: cx, z: cz, w, d: dd + (pick.back ? pick.back[1] : 0) * 2, yaw });
      if (pick.name === 'PARKING') { procFronts.push({ x: cx, y: yAt(sMid) + CURB - 0.05, z: cz, w, d: dd, yaw, seed: lot * 5.3 + 0.21, style: 6 }); d += w + 0.6; continue; }   // [cityv2] the district's parking structure facade (was flat gray boxes)
      if (pick.name === 'PROC') {   // [cityv2] a procedural historic-core block (built by the district with the other facades)
        procFronts.push({ x: cx, y: yAt(sMid) + CURB - 0.05, z: cz, w, d: dd, yaw, seed: lot * 7.7 + side * 3.1 + 0.37 });
        for (let u = -w / 2 + 4.5, k = 0; u < w / 2 - 3; u += 7 + hash(lot + u) * 3, k++) shopFronts.push({ x: (a[0] + b[0]) / 2 + Math.cos(yaw) * u, z: (a[1] + b[1]) / 2 - Math.sin(yaw) * u, y: yAt(sMid) + CURB, yaw, w: 5.5, lot: lot * 13 + k * 2 + (side > 0 ? 1 : 0), s: sMid });
        d += w + 0.05; continue;
      }
      put(pick.name, cx, yAt(sMid) + CURB - 0.05, cz, yaw + pick.yaw, sc);
      if (isShop) shopFronts.push({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, y: yAt(sMid) + CURB, yaw, w, lot: lot * 2 + (side > 0 ? 1 : 0), s: sMid });   // [new2] neon signs
      if (pick.back) { const [bh, bd] = pick.back, bx = cx - nx * (dd / 2 + bd / 2), bz = cz - nz * (dd / 2 + bd / 2); backBld.push([bx, yAt(sMid) + CURB + bh / 2 - 0.1, bz, w + 0.02, bh, bd, yaw, [0xd8ccc4, 0xb8aca4, 0x9c9894][lot % 3], 0.9]); }   // [polishU] brick (was a flat brown box)
      const alley = !pick.back && hash(lot * 4.1) < 0.25;
      if (alley) { const ax = (b[0]) + (b[0] - a[0]) / w * 1.75 - nx * 5, az = b[1] + (b[1] - a[1]) / w * 1.75 - nz * 5; put('fu_dumpster', ax, yAt(sMid) + CURB - 0.05, az, yaw + Math.PI / 2 + (hash(lot) - 0.5) * 0.3); }
      d += w + (pick.back || pick.name === 'bld_sf6' ? 0.05 : 0.6) + (alley ? 3.5 : 0);   // party walls, now and then a service alley with a dumpster
    }
  }
  // the outside corners of each intersection: a building facing the cross street
  for (const x of X) {
    const b = bl.bld_off4, sc = 0.95, fx = x.f0, fy = [-x.f1[0], -x.f1[1]], off0 = x.rw + 0.3 + SW + 0.6 + b.d * sc / 2, off1 = x.rw + 0.3 + SW + 0.6 + b.w * sc / 2;
    const cx = x.V[0] + fx[0] * off1 + fy[0] * off0, cz = x.V[1] + fx[1] * off1 + fy[1] * off0;
    if (clearOf(cx, cz, SW + 14)) { procFronts.push({ x: cx, y: x.y + CURB - 0.05, z: cz, w: b.w * sc, d: b.d * sc, yaw: Math.atan2(x.f1[0], x.f1[1]), seed: cx * 0.13 + 0.71 }); foot.push({ x: cx, z: cz, w: b.w * sc, d: b.d * sc, yaw: Math.atan2(x.f1[0], x.f1[1]) }); }
  }
  // [city2] the skyline is the district's now (towers on whole blocks, city_district.js); the old random towers stood in its streets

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
    for (const o of [-1, 1]) {                                                              // the side street's own sidewalks, trash cans, cars at the curb
      const lx = fx * o * (q.w / 2 + 0.3 + SW / 2), lz = fz * o * (q.w / 2 + 0.3 + SW / 2), L2 = L - SW - 0.3;
      walks.push([cx + nx * (SW + 0.3) / 2 + lx, y, cz + nz * (SW + 0.3) / 2 + lz, SW, L2, Math.atan2(nx, nz)]);
      for (let u = SW + 6; u < L; u += 26) { const px = tr.px[i] + nx * (e + u) + fx * o * (q.w / 2 + 0.3 + SW - 0.6), pz = tr.pz[i] + nz * (e + u) + fz * o * (q.w / 2 + 0.3 + SW - 0.6); if (o < 0) put('fu_trashcan', px, y + CURB, pz, Math.atan2(fx, fz)); }   // [poles] no utility poles: downtown's lines run underground
      if (hash(s * 5.1 + o) < 0.7) parked.push([CARS[Math.floor(hash(s * 0.31 + o) * CARS.length)], tr.px[i] + nx * (e + 20 + o * 6) + fx * o * (q.w / 2 - 1.3), y, tr.pz[i] + nz * (e + 20 + o * 6) + fz * o * (q.w / 2 - 1.3), Math.atan2(nx, nz) + (o > 0 ? Math.PI : 0), PAINT[Math.floor(hash(s * 2.3 + o) * PAINT.length)]]);
    }
    // crosswalk across the side street just in from the main road; centre lines down it
    for (let k = -Math.floor(q.w / 2) + 1; k <= Math.floor(q.w / 2) - 1; k++) decals.push([tr.px[i] + nx * (e + 2.2) + fx * k, y + 0.012, tr.pz[i] + nz * (e + 2.2) + fz * k, 0.5, 3.0, h + Math.PI / 2, 1]);
    for (let u = 7; u < L; u += 1) for (const o of [-0.14, 0.14]) if ((u % 1) === 0) decals.push([tr.px[i] + nx * (e + u) + fx * o, y + 0.012, tr.pz[i] + nz * (e + u) + fz * o, 0.1, 1.02, Math.atan2(nx, nz), 2]);
    const [ux, uz] = closeLine(tr.px[i] + nx * (e + 0.35), tr.pz[i] + nz * (e + 0.35), h, q.w, y, s);   // [hitbox] the barriers' face on the street's edge line (0.6 left a 25 cm gap)
    { const ps = [tr.px[i] + nx * (e + 0.9) - fx * (q.w / 2 + 0.9), tr.pz[i] + nz * (e + 0.9) - fz * (q.w / 2 + 0.9)], pd = [tr.px[i] + nx * (e + 1.2) + fx * (q.w / 2 + 0.9), tr.pz[i] + nz * (e + 1.2) + fz * (q.w / 2 + 0.9)];
      put('sg_stop', ps[0], y + CURB, ps[1], Math.atan2(nx, nz));                              // for traffic coming out of the side street
      put(hash(s * 4.3) < 0.5 ? 'sg_donotenter' : 'sg_nouturn', pd[0], y + CURB, pd[1], Math.atan2(-nx, -nz)); }   // facing the route
    for (let k = 0; k < 4; k++) put('cone_plain', tr.px[i] + nx * (e - 0.35) + fx * ((k - 1.5) * 2.6), y, tr.pz[i] + nz * (e - 0.35) + fz * ((k - 1.5) * 2.6), hash(s + k) * 6);   // [hitbox] in front of the line: loose cones the car can knock away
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
      for (let d = 0, k = 0; ; d += 2.04, k++) { const ch = walk(pts, d, 2.0); if (!ch) break; const [a, b] = ch; if (inTag('tunnel', b[2], 1.2)) continue; /* [tunlights] the tunnel's walkway is the edge in there */ put('jersey_striped', (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2); } }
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

  // ---- along the sidewalks: [assets] LA street lights: the library's cobra-head (lamp_arm, Street Lamp Set 1) on both curbs,
  // staggered 17 m apart (34 m per side), arm out over the lanes, warm-white LED heads; each throws a soft pool of light on the
  // asphalt (pools: additive decals, no extra lights) and registers with the halo pass. The ornamental lamps stay on the palm
  // boulevard. A few real point lights follow the camera from head to head (lampPool below).
  const pools = [];
  for (let s = sA + 10, m = 0; s < sB; s += 17, m++) {
    const side = m % 2 ? 1 : -1;
    if (raised(s, 6) || outsideX(s, side) || inSide(s, side, 3) || nearX(s, -2)) continue;
    const i = Math.round(s / ds), h = tr.head[i], y = tr.py[i] + CURB, t = side * (road.rw[i] + road.railOff + 0.55), p = P(s, t);
    const orn = inTag('palms', s, 0);
    if (orn) put(hash(s * 0.37) < 0.7 ? 'st_lamp' : 'st_lamp2', p.x, y, p.z, h + (side < 0 ? Math.PI / 2 : -Math.PI / 2));
    else put('lamp_arm', p.x, y, p.z, Math.atan2(side * Math.cos(h), -side * Math.sin(h)), 1.1);
    const reach = orn ? 0.7 : 3.4, hy = orn ? 5.5 : 8.3, hp = P(s, side * (road.rw[i] + road.railOff + 0.55 - reach));
    glows.push([hp.x, y + hy, hp.z, orn ? 0.24 : 0.3, LAMP, orn ? 2.2 : 3.2]); cones.push([hp.x, y + hy, hp.z, hy, LAMP, orn ? 1 : 0]); lampHead(level, hp.x, y + hy, hp.z, LAMP, orn ? 3 : 4.5, 0.35, 'lamp');
    const pp = P(s, side * (road.rw[i] * 0.55)); pools.push([pp.x, tr.py[i] + road.lift[i] + 0.03, pp.z, orn ? 9 : 13, h, 0.5 + hash(s) * 0.15]);
    if (m % 3 === 0) spots.push(new THREE.Vector3(hp.x, y + hy - 0.6, hp.z));
  }
  for (let s = sA + 25, m = 0; s < sB; s += 14, m++) for (const side of [-1, 1]) {
    if (raised(s, 6) || outsideX(s, side) || inSide(s, side, 4)) continue;
    const i = Math.round(s / ds), h = tr.head[i], y = tr.py[i] + CURB, e = road.rw[i] + road.railOff, r = hash(m * 1.37 + side * 9);
    if ((inTag('palms', s, 0) && m % 2 === 0) || r < 0.06) { const p = P(s + 3, side * (e + 1.5)); put(hash(m * 1.9 + side) < 0.8 ? 'palm_mex_tall' : 'palm_cal', p.x, y - 0.1, p.z, hash(m + side) * 6.28, 0.85 + hash(m * 3 + side) * 0.3); continue; }   // [assets] LA street palms (were coconut palms)
    const face = h + (side < 0 ? -Math.PI / 2 : Math.PI / 2);                                // +Z toward the street
    if (r > 0.8 && r < 0.95 && !inTag('palms', s, 0)) {   // [new2] broadleaf street trees in tree wells (city-pack lime / oak), off the palm boulevard
      const p = P(s, side * (e + 1.5)), k = hash(m * 5.3 + side); put(['city_lime', 'city_lime_b', 'city_oak', 'city_oak_b'][Math.floor(k * 4)], p.x, y - 0.02, p.z, hash(m * 2.2) * 6.28, 0.72 + hash(m * 4.1 + side) * 0.22);
      if (lists[['city_lime', 'city_lime_b', 'city_oak', 'city_oak_b'][Math.floor(k * 4)]]) box(p.x, y + 0.005, p.z, 1.3, 0.02, 1.3, h, 0x1a1612, 1);   // the well's dark soil
      continue;
    }
    if (r < 0.16) { const p = P(s, side * (e + 0.55)); put('st_hydrant', p.x, y, p.z, h + hash(m) * 6.28); continue; }
    if (r < 0.3 && hash(Math.floor(s / 90) + side * 5) < 0.45) { for (let k = 0; k < 2; k++) { const p = P(s + k * 6.5, side * (e + 0.5)); put('st_meter', p.x, y, p.z, face); } continue; }
    if (r < 0.4) { const p = P(s, side * (e + 0.65)); put(r < 0.35 ? 'fu_trashcan' : 'fu_trashsmall', p.x, y, p.z, hash(m * 3) * 6.28); continue; }
    if (r < 0.46) { const p = P(s, side * (e + 3.6)); put(r < 0.43 ? 'fu_bench' : 'fu_bench2', p.x, y, p.z, r < 0.43 ? h : face); continue; }
    if (r < 0.5) { const p = P(s, side * (e + 0.7)); put('fu_mailbox', p.x, y, p.z, face); continue; }
    if (r < 0.52) { const p = P(s, side * (e + 3.4)); put(r < 0.51 ? 'fu_kiosk' : 'fu_parking', p.x, y, p.z, face); continue; }
    if (r < 0.62 && !X.some((x) => s > x.s0 - 10 && s < x.s1 + 10)) { const p = P(s, side * (road.rw[i] + 0.12)); put('fu_stormdrain', p.x, tr.py[i] - 0.025, p.z, h); }   // curb inlet in the gutter
    if (r > 0.985) { const p = P(s, side * (e + 2.4)); put('st_shelter', p.x, y, p.z, h + (side < 0 ? Math.PI : 0)); const t2 = P(s + 6, side * (e + 0.7)); put('fu_trashcan', t2.x, y, t2.z, 0); const b2 = P(s - 6.5, side * (e + 3.6)); put('fu_bench', b2.x, y, b2.z, h); }
    else if (r > 0.95) { const p = P(s, side * (e + 0.45)); put(r > 0.975 ? 'sg_speed' : 'sg_noparking', p.x, y, p.z, h + (side < 0 ? 0 : Math.PI) + (hash(m) - 0.5) * 0.2); }
  }
  const manholes = [];   // [polishU]
  for (let s = sA + 40, m = 0; s < sB; s += 38 + hash(m * 3.3) * 40, m++) {
    if (inTag('viaduct', s, 0) || X.some((x) => s > x.s0 - 12 && s < x.s1 + 12)) continue;   // [mark] none on the crosswalks / stop bars
    // [mark] in the middle of a lane (the shader's lane dividers at multiples of rw / lanes, the double centre line at 0):
    // never under a painted line
    const i = Math.round(s / ds), L = road.opts.lanes || 1, lw = road.rw[i] / L, t = (hash(m * 7.7) < 0.5 ? -1 : 1) * lw * (Math.floor(hash(m * 5.1) * L) + 0.5 + (hash(m * 2.9) - 0.5) * 0.3), p = P(s, t); put('st_manhole', p.x, tr.py[i] + road.lift[i] - 0.06, p.z, hash(m) * 6.28); manholes.push([p.x, tr.py[i] + road.lift[i], p.z]);   // [polishU] steam
  }
  // [assets] intersection lighting: a cobra head on three corners of every intersection, arm toward the middle, and a pool of
  // light over the crossing (the corner where the route turns in keeps its plaza, lit by the pole beside it)
  for (const x of X) {
    for (const [a2, b2] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const d = x.rw + 1.2, px = x.V[0] + x.f0[0] * a2 * d + x.f1[0] * b2 * d, pz = x.V[1] + x.f0[1] * a2 * d + x.f1[1] * b2 * d;
      if (!clearOf(px, pz, 0.4)) continue;                                                   // the inside corner lies on the route's arc
      const yaw = Math.atan2(x.V[0] - px, x.V[1] - pz) - Math.PI / 2 * 0;   // lamp_arm: arm along +Z
      put('lamp_arm', px, x.y + CURB, pz, yaw, 1.1);
      const hx = px + (x.V[0] - px) * 0.22, hz = pz + (x.V[1] - pz) * 0.22;
      glows.push([hx, x.y + CURB + 8.3, hz, 0.3, LAMP, 3.2]); cones.push([hx, x.y + CURB + 8.3, hz, 8.3, LAMP, 0]); lampHead(level, hx, x.y + CURB + 8.3, hz, LAMP, 4.5, 0.35, 'lamp');
    }
    pools.push([x.V[0], x.y + 0.03, x.V[1], 2 * x.rw + 6, Math.atan2(x.f0[0], x.f0[1]), 0.55]);
    spots.push(new THREE.Vector3(x.V[0], x.y + 7.5, x.V[1]));
  }
  // [assets] stop lines on the route, just before each intersection's own crosswalk (the crosswalks are drawn with the
  // intersection, on the curb lines); the old route crosswalk 45 m before the corner (mid-block) is gone
  for (const x of X) for (const [vx, vz, dir] of [[x.V[0] - x.f0[0] * (x.rw + 7.2), x.V[1] - x.f0[1] * (x.rw + 7.2), 1], [x.V[0] + x.f1[0] * (x.rw + 7.2), x.V[1] + x.f1[1] * (x.rw + 7.2), -1]]) {
    const q = tr.project(vx, vz, x.c.sApex, {}); if (!q || Math.abs(q.t) > 4) continue;
    const s = q.s, i = Math.round(s / ds), h = tr.head[i], y = tr.py[i] + road.lift[i];
    const ps = P(s, -dir * road.rw[i] / 2); decals.push([ps.x, y + 0.012, ps.z, road.rw[i] - 0.4, 0.45, h + Math.PI / 2, 1]);
  }
  // ---- the tunnel [assets]: a downtown LA underpass (2nd / 3rd Street tunnel): cream glazed-tile walls with grime rising from
  // the gutter and streaks under the haunch, a concrete ceiling with continuous LED strip lights along both haunches, raised
  // service walkways with a pipe railing, gutters, red fire-hose cabinets and green emergency signs, concrete portal headwalls
  // with the cross street running over each portal. Pools of light on the road every 8 m (decals) and halo heads.
  const tunnelParts = [];
  for (const g of tag('tunnel')) tunnelParts.push(g);
  const tun = tunnelParts.length ? { s0: Math.min(...tunnelParts.map((g) => g.s0)), s1: Math.max(...tunnelParts.map((g) => g.s1)) } : null;
  if (tun) {
    const H = 5.9, WK = 1.15, strips = [];
    for (let s = tun.s0; s < tun.s1; s += 4) {
      const p = P(s, 0), e = E(s), k = Math.round((s - tun.s0) / 4);
      for (const sd of [-1, 1]) {
        // [tunlights] the walkway's handrail: a galvanised post every 4 m, a top and a knee rail running through (was a solid 4 m panel)
        const rl = P(s, sd * (e + WK - 0.12)); box(rl.x, p.y + 0.25 + 0.55, rl.z, 0.05, 1.1, 0.05, p.h, 0x9aa0a4, 0.9);
        for (const [hy, th] of [[1.12, 0.06], [0.6, 0.045]]) box(rl.x, p.y + 0.25 + hy, rl.z, th, th, 4.02, p.h, 0xb4b8bc, 1);
        if (k % 12 === 3) { const fc = P(s, sd * (e + WK + 0.02)); box(fc.x, p.y + 1.45, fc.z, 0.12, 1.0, 0.8, p.h, 0xb3241c, 1); glows.push([P(s, sd * (e + WK - 0.04)).x, p.y + 1.45, P(s, sd * (e + WK - 0.04)).z, 0.06, 0xff6040, 2]); }   // fire-hose cabinet
        if (k % 12 === 9) { const es = P(s, sd * (e + WK - 0.02)); box(es.x, p.y + 2.6, es.z, 0.06, 0.32, 0.9, p.h, 0x0e7a3a, 1); glows.push([es.x, p.y + 2.6, es.z, 0.14, 0x30ff80, 3]); }   // emergency exit sign
        const ls = P(s, sd * (e + WK - 0.95)); strips.push([ls.x, p.y + H - 0.03, ls.z, p.h]);                                       // [city2] luminaire row (conduit every 4 m, a fitting every 12 m)
      }
    }
    // portals: headwall with a cornice, the cross street's deck and its parapet on top, wing walls
    for (const [s, dir] of [[tun.s0, -1], [tun.s1, 1]]) {
      const p = P(s, 0), e = E(s) + WK, w = 2 * e + 2.4;
      box(p.x, p.y + H + 1.5, p.z, w + 6, 3.0, 1.4, p.h, 0xa8a49a, 0.95);                                                      // headwall
      box(P(s + dir * 0.75, 0).x, p.y + H + 3.1, P(s + dir * 0.75, 0).z, w + 6.4, 0.3, 0.5, p.h, 0xb8b4aa, 1);                    // cornice
      // [city2] (the street deck above each portal is gone: the hill's terraces and the planted lid are on top now)
      for (const sd of [-1, 1]) { const wq = P(s + dir * 6, sd * (e + 1.4)); box(wq.x, p.y + (H + 1) / 2, wq.z, 0.9, H + 1, 12, p.h, 0xa09c92, 0.95); }   // wing walls
      for (let u = -w / 2 - 3; u <= w / 2 + 3; u += 2.5) { const q = P(s + dir * 0.4, u); box(q.x, p.y + H + 3.9, q.z, 0.08, 1.1, 0.08, p.h, 0x7a7e82, 1); }
      { const q = P(s + dir * 0.4, 0); box(q.x, p.y + H + 4.4, q.z, w + 6, 0.08, 0.08, p.h, 0x8a8e92, 1); }
    }
    // [tunlights] where the walkway's kerb goes past each portal: on into the sidewalk's curb where one starts within 12 m of the exit
    // (same line, its height eased down to the curb's), else a sloped nose just outside the mouth
    const walkTo = {}; for (const sd of [-1, 1]) for (let i = Math.ceil(tun.s1 / ds) + 1; i * ds < tun.s1 + 12; i++) if (!raised(i * ds, 6) && !outsideX(i * ds, sd) && !inSide(i * ds, sd)) { walkTo[sd] = { s: i * ds, h: CURB }; break; }
    if (typeof document !== 'undefined') await tunnelShell(level, A, tun, P, E, H, WK, strips, walkTo);
  }
  // viaduct and ramp: lamp standards on the parapets, piers below the deck
  for (const g of tag('viaduct').concat(tag('ramp'))) for (let s = g.s0 + 15; s < g.s1; s += 30) for (const sd of [-1, 1]) {
    if (road.inHole(s - 4) || road.inHole(s) || road.inHole(s + 4)) continue;   // [cjump] no lamp standard over the Broken Joint's gap
    const p = P(s, sd * (E(s) + 0.5)), gy = level.terrain ? level.terrain.height(p.x, p.z) : p.y - 6;
    put('lamp_arm', p.x, p.y + 0.8, p.z, Math.atan2(sd * Math.cos(p.h), -sd * Math.sin(p.h)), 1.15); const hx = P(s, sd * (E(s) + 0.5 - 3.3));
    glows.push([hx.x, p.y + 9.3, hx.z, 0.3, SODIUM, 4]); cones.push([hx.x, p.y + 9.2, hx.z, 8.4, SODIUM, 0]); lampHead(level, hx.x, p.y + 9.2, hx.z, SODIUM, 5, 0.4, 'lamp'); if (sd > 0 && Math.round(s / 30) % 2) spots.push(new THREE.Vector3(P(s, 0).x, p.y + 7.5, P(s, 0).z));
    if (p.y - gy > 1.5) { const pc = P(s, sd * (E(s) - 2)); box(pc.x, (p.y + gy) / 2 - 0.4, pc.z, 1.8, p.y - gy, 2.6, p.h, 0x8a8478); }
  }

  // ---- build
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), COL = new THREE.Color();
  const glassOf = (name) => (STREET.find((b) => b.name === name) || SHOPS.find((b) => b.name === name) || SKY.find((b) => b.name === name) || {}).glass;
  let nObj = 0; const roofList = []; let grainT;   // [polishU]
  const instance = async (name, list, o = {}) => {
    if (!A || !list.length) return 0; const parts = await A.loadPropMeshes(name).catch(() => []); if (!parts.length) return 0;
    const gl = glassOf(name), grid = gl !== undefined ? facadeGrid(name, parts, gl) : null;
    if (/^(bld_|tower_)/.test(name)) roofList.push({ name, parts, inst: list });   // [polishU] roof plant (city_roofs.js)
    if (gl !== undefined && grainT === undefined) { const T = await A.loadTexSet('concrete_wall').catch(() => null); grainT = T && !T.missing ? T.map : null; if (grainT) { grainT.wrapS = grainT.wrapT = THREE.RepeatWrapping; } }   // [polishU]
    if (grid) (level.facadeGrids || (level.facadeGrids = {}))[name] = grid;
    for (const part of parts) {
      let mat = part.material;
      if (gl !== undefined) { const key = name + '|' + mat.uuid; if (!mats.has(key)) mats.set(key, nightFacade(mat, gl, grid, grainT)); mat = mats.get(key); }
      const paint = o.paint && /paint/i.test(mat.name || '');
      // many small props: split into 520 m cells so frustum culling drops the ones behind and beside the camera
      // [city2] 900 m cells (was 520: the district's extra street furniture would split every list into many more draws); buildings stay one mesh per part
      const cs = 900, cells = new Map(); for (const c of list) { const key = list.length > 40 && !/^(bld_|tower_)/.test(name) ? Math.floor(c[0] / cs) + ',' + Math.floor(c[2] / cs) : '0'; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(c); }
      for (const L of cells.values()) {
        const im = new THREE.InstancedMesh(part.geometry, mat, L.length);
        L.forEach((c, i) => { M4.compose(V3.set(c[0], c[1], c[2]), Q.setFromAxisAngle(UP, c[3]), S3.setScalar(c[4] || 1)); im.setMatrixAt(i, M4); if (paint || o.tint) im.setColorAt(i, COL.set(o.tint ?? c[5] ?? 0xffffff)); });
        im.castShadow = false; im.receiveShadow = true; im.computeBoundingSphere(); im.frustumCulled = true; im.name = 'city:' + name; level.root.add(im);
        if (cells.size > 1 && G.dist(im.boundingSphere.center.x, im.boundingSphere.center.z) > im.boundingSphere.radius + 220) im.userData.noProbe = true;   // [city2] cells far off the route: not in the car's reflection probe
      }
    }
    nObj += list.length; return list.length;
  };
  // [city2] the district: grid streets, blocks, buildings, lots, parks, the hill over the tunnel, the ramp's walls, the viaduct deck
  {
    const lib = STREET.filter((b) => b.w && !/PROC|PARKING|SHOPS|bld_b23|bld_motel|bld_gas|bld_sf6|bld_diner/.test(b.name) && b.d < 50)   // (the heaviest models stay on the route's own street).map((b) => ({ name: b.name, w: b.yaw ? b.d : b.w, d: b.yaw ? b.w : b.d, yaw: b.yaw }));
    // [cityv2] round 2: no library towers in the district any more (their baked daytime facades read flat at night next to the
    // procedural blocks); the core blocks get procedural towers with set-backs and crowns instead
    const towersLib = A && A.propInfo ? SKY.filter((q) => /^(bld_v3_citadel)$/.test(q.name)).map((q) => { const i = A.propInfo(q.name); return i ? { name: q.name, w: i.size[0], d: i.size[2] } : null; }).filter(Boolean) : [];
    const rampArc = tag('ramp').find((g) => g.seg && Math.abs(g.seg.turn) > 200); let loop = null;
    if (rampArc) { for (const sd of [-1, 1]) { const cs = []; for (let s = rampArc.s0 + 10; s < rampArc.s1 - 10; s += 8) { const p = P(s, sd * 48); cs.push([p.x, p.z]); } const mx = cs.reduce((a, c) => a + c[0], 0) / cs.length, mz = cs.reduce((a, c) => a + c[1], 0) / cs.length, sp = cs.reduce((a, c) => a + Math.hypot(c[0] - mx, c[1] - mz), 0) / cs.length; if (!loop || sp < loop.sp) loop = { x: mx, z: mz, r: 48 - E(rampArc.s0 + 50) - 6.5, sp }; } }
    const vd = tag('viaduct')[0], vm = vd ? P((vd.s0 + vd.s1) / 2, 0) : null, cx = (tr.px[road.iMin] + tr.px[road.iMax]) / 2, cz = (tr.pz[road.iMin] + tr.pz[road.iMax]) / 2;
    const core = [[cx, cz, 380]]; if (vm) { const p = P((vd.s0 + vd.s1) / 2, 300); core.push([p.x, p.z, 300]); const q = P((vd.s0 + vd.s1) / 2, -320); core.push([q.x, q.z, 260]); }
    await dressDistrict(level, A, { G, put, foot, asph: asphalt, walks, LAMP, lib, towersLib, core, loop, pools, cones, procFronts });
    level.citySigns = usSigns(level, { G, P, E, tr, road, X, SIDE, raised, inTag, clearOf });
  }
  for (const [k, l] of Object.entries(closureProps(level))) for (const c of l) put(k, ...c);   // the two ends of the route
  const TINT = { fu_pole: 0x5a4838, fu_mailbox: 0x39424e };   // these two came without their textures: weathered wood, painted steel
  // [city2] the palms go through near / far bands with their own far versions (were full detail everywhere: 8.8k triangles each)
  const PALM_LOD = { palm_mex_tall: 'palm_mex_tall_lod', palm_cal: 'palm_cal_lod' };
  for (const [name, list] of Object.entries(lists)) { if (name === 'lamp_arm' && A && level.q && level.q.lodK) { await instProp(level, A, name, list, { chunk: 300, far: 900, lodDist: 70 }); nObj += list.length; continue; }   // [gapE] laptop tiers: the street lights get a clustered far version past ~50 m
    if (PALM_LOD[name] && A) { await instProp(level, A, name, list, { chunk: 300, far: 700, lod: PALM_LOD[name], lodDist: 90, cast: false }); nObj += list.length; continue; } await instance(name, list, { tint: TINT[name] }); }
  try { level.cityRoofs = await roofPlant(level, A, roofList); } catch (e) { console.warn('[polishU] roof plant failed', e); }   // [polishU]
  for (const c of deckCars) parked.push([CARS[Math.floor(c[4] * CARS.length)], c[0], c[1], c[2], c[3], PAINT[Math.floor(hash(c[4] * 9.1) * PAINT.length)]]);
  { const byCar = {}; for (const p of parked) (byCar[p[0]] || (byCar[p[0]] = [])).push([p[1], p[2], p[3], p[4], 1, p[5]]); for (const [k, l] of Object.entries(byCar)) { if (A) await instProp(level, A, k, l, { chunk: 300, far: 360, cast: false, paintOnly: /paint/i, lodDist: 50 }); nObj += l.length; } }   // [city2] near / far bands (a clustered far copy past 50 m)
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
  if (pools.length && typeof document !== 'undefined') {
    // [assets] light pools under the street lights: a soft warm ellipse on the asphalt per head (additive, unlit, fogged)
    const c = document.createElement('canvas'); c.width = c.height = 128; const g2 = c.getContext('2d'), gr = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g2.fillStyle = gr; g2.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshBasicMaterial({ map: tex, color: 0xffd9a8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, toneMapped: true });
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m, pools.length);
    pools.forEach((q, i) => { M4.compose(V3.set(q[0], q[1], q[2]), Q.setFromAxisAngle(UP, q[4]), S3.set(q[3] * 1.25, 1, q[3])); im.setMatrixAt(i, M4); im.setColorAt(i, q[6] ? COL.setRGB(q[5] * 0.92, q[5] * 1.12, q[5] * 1.5) : COL.setRGB(q[5], q[5] * 0.86, q[5] * 0.66)); });   // q[6]: the tunnel's cool LED light
    im.frustumCulled = false; im.renderOrder = 2; im.name = 'city:lightpools'; level.root.add(im);
  }
  await neonSigns(level, A, shopFronts, box);   // [new2]
  try { level.cityStreet = streetDetail(level, { fronts: shopFronts, backs: backBld, buildings: roofList, grids: level.facadeGrids, manholes }); } catch (e) { console.warn('[polishU] street detail failed', e); }   // [polishU] awnings, AC units, fire escapes, graffiti, steam
  boxesMesh(level, boxes, { name: 'city:steel', roughness: 0.6, metalness: 0.4, cast: false }); boxesMesh(level, backs, { name: 'city:backs', roughness: 0.92, metalness: 0, cast: false });
  // [polishU] the shop rows' back buildings: weathered red brick in world-space UVs (Poly Haven red_brick_03, CC0), a dark tar roof
  if (backBld.length) {
    const T = A ? await A.loadTexSet('city_brick').catch(() => null) : null, m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.5 });
    if (T && !T.missing) { m.map = T.map; m.normalMap = T.normalMap; m.roughnessMap = T.armMap; m.aoMap = null; }
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vTop;').replace('#include <uv_vertex>', `#include <uv_vertex>
        vec4 bw = modelMatrix * instanceMatrix * vec4(position, 1.0); vec2 buv = abs(normal.y) > 0.5 ? bw.xz / 2.2 : vec2((abs(normal.x) > 0.5 ? bw.z + bw.x * 0.37 : bw.x + bw.z * 0.37) / 2.2, bw.y / 2.2);
        vTop = step(0.5, normal.y);
        #ifdef USE_MAP
          vMapUv = buv;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv = buv;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = buv;
        #endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTop;').replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) * 0.42), vTop);`);
    };
    m.customProgramCacheKey = () => 'city-brick-backs';
    const im = boxesMesh(level, backBld, { name: 'city:backs_brick', material: m, cast: false });
    if (im) im.userData.polishU = backBld.length;
  } glowMesh(level, glows); lampCones(level, cones);
  lampPool(level, spots, 0xffe6c8, 1500, 6, 40, 80, 150);
  // [cityv2] one fog model for every layer. The game's atmosphere (fog, mist, far fade, sun / lamp visibility) is injected by
  // the Material prototype's onBeforeCompile; every city material that set its own onBeforeCompile (the facades, the library
  // buildings' night glass, streets, sidewalks, pads, brick backs...) replaced it, so those fell back to three's plain fog
  // in a different colour (a pale lavender veil on the buildings and the ground pieces, nothing like the night sky glow the
  // rest fogs to). Chain the injection back onto them (it is idempotent; each keeps its own program key).
  { let n = 0; const seen = new Set();
    level.root.traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) {
      if (!m || seen.has(m) || m.isShaderMaterial || m.isPointsMaterial || m.isSpriteMaterial || m.isLineBasicMaterial || !Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) continue;
      seen.add(m); const prev = m.onBeforeCompile, k0 = m.customProgramCacheKey();
      m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); atmosInject(sh); }; m.customProgramCacheKey = () => k0 + '|atm'; m.needsUpdate = true; n++;
    } });
    level.cityAtmos = n; }
  level.cityStats = { droppedOnRoad: dropped, objects: nObj, buildings: Object.entries(lists).filter(([k]) => /^bld_|^tower_/.test(k)).reduce((a, [, l]) => a + l.length, 0), sideStreets: SIDE.length, intersections: X.length, boxes: boxes.length, decals: decals.length, lamps: level.lampHeads.length };
}

// [assets] the LA underpass shell: swept along the course so it follows the curve. Glazed cream tiles (a drawn texture, 15 x 7.5 cm
// running bond, glossy) with grime from the gutter and streaks under the haunch (vertex colours), walkway slabs, concrete ceiling
// and outer shell (the library's concrete scans), rows of linear LED luminaires [city2].
async function tunnelShell(level, A, tun, P, E, H, WK, strips, walkTo = {}) {
  const tileTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    g.fillStyle = '#8e8a80'; g.fillRect(0, 0, 512, 512);                                   // grout
    const tw = 64, th = 32;
    for (let r = 0; r < 512 / th; r++) for (let q = -1; q < 512 / tw + 1; q++) {
      const x = q * tw + (r % 2 ? tw / 2 : 0), v = 228 + Math.floor(Math.random() * 14), y = r * th;
      g.fillStyle = `rgb(${v},${v - 6},${v - 22})`; g.fillRect(x + 2, y + 2, tw - 4, th - 4);
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 4, y + 3, tw - 10, 3);          // glaze highlight
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
  })();
  const conc = A ? await A.loadTexSet('concrete_streak', { repeat: 1 / 4 }).catch(() => null) : null;
  const strip = (prof, mat, name, uvScale = 1, shade = null) => {
    const pos = [], uv = [], col = [], idx = []; let row = 0;
    for (let s = tun.s0 - 0.5; s <= tun.s1 + 0.5; s += 2, row++) {
      const p = P(s, 0), e = E(s);
      for (let j = 0; j < prof.length; j++) {
        const [t, y] = prof[j](e), q = P(s, t); pos.push(q.x, p.y + y, q.z); uv.push((s - tun.s0) / uvScale, j === 0 ? 0 : prof.slice(0, j + 1).reduce((a2, f, jj) => a2 + (jj ? Math.hypot(f(e)[0] - prof[jj - 1](e)[0], f(e)[1] - prof[jj - 1](e)[1]) : 0), 0) / uvScale);
        const c = shade ? shade(s, y, j) : 1; col.push(c, c, c);
      }
      if (row) for (let j = 0; j < prof.length - 1; j++) { const a2 = (row - 1) * prof.length + j, b2 = a2 + 1, c2 = row * prof.length + j, d2 = c2 + 1; idx.push(a2, c2, b2, b2, c2, d2); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = false; m.frustumCulled = true; m.name = 'city:tunnel-' + name; level.root.add(m); return m;
  };
  const grime = (s, y) => { const h = Math.sin(s * 0.37) * 0.5 + Math.sin(s * 1.13 + 2) * 0.3; return Math.min(1, 0.55 + 0.45 * Math.min(1, (y - 0.25) / 1.4)) * (y > H - 1.2 ? 0.86 + 0.08 * h : 1) * (0.95 + 0.05 * h); };
  const tileM = new THREE.MeshStandardMaterial({ map: tileTex, emissiveMap: tileTex, emissive: 0xfff4e4, emissiveIntensity: 0.1, vertexColors: true, roughness: 0.22, metalness: 0, envMapIntensity: 0.9, side: THREE.DoubleSide });   // [tunlights] a faint glaze glow only: the fittings' light on the tiles is the lamp stand-in
  const concM = new THREE.MeshStandardMaterial({ color: 0xa8a49c, emissive: 0x9a968e, emissiveIntensity: 0.05, roughness: 0.9, metalness: 0, vertexColors: true, side: THREE.DoubleSide });
  if (conc) { concM.map = conc.map; concM.normalMap = conc.normalMap; concM.normalScale = new THREE.Vector2(0.35, 0.35); concM.roughnessMap = conc.armMap; }
  const walkM = new THREE.MeshStandardMaterial({ color: 0x8e8b86, roughness: 0.95, metalness: 0, vertexColors: true, side: THREE.DoubleSide });
  if (conc) walkM.map = conc.map;
  for (const sd of [-1, 1]) {
    const S = (t) => sd * t;
    // tiled wall: from the walkway up to the haunch (UV in metres: one canvas repeat = 1.2 m)
    strip([(e) => [S(e + WK), 0.25], (e) => [S(e + WK), H - 0.7]], tileM, 'tiles' + sd, 1.2, grime);
    // walkway slab and curb face [tunlights]: one kerb line from under the end of the road barrier 2.3 m before the entrance (the
    // barrier stops at the portal) to past the exit, where it runs on into the sidewalk's curb or ends in a sloped nose
    { const wt = walkTo[sd], sA = tun.s0 - 2.3, sB = wt ? wt.s : tun.s1 + 1.6, rows = [], pos = [], uv = [], col = [], idx = [];
      const hAt = (s) => { if (s <= tun.s1) return 0.25; const f = Math.min(1, (s - tun.s1) / Math.max(0.1, sB - tun.s1)), k = f * f * (3 - 2 * f); return wt ? 0.25 + (wt.h - 0.25) * k : 0.25 * (1 - k); };
      for (let s = sA; s < sB - 0.01; s += 1) rows.push(s); rows.push(sB);
      rows.forEach((s, r) => { const p = P(s, 0), e = E(s), h = Math.max(0.004, hAt(s));
        for (const [t, y, c] of [[S(e), -0.02, 0.45], [S(e), h, 0.45], [S(e + 0.04), h + 0.004, 0.8], [S(e + WK), h + 0.004, 0.8]]) { const q = P(s, t); pos.push(q.x, p.y + y, q.z); uv.push((s - tun.s0) / 2, Math.abs(t) / 2); col.push(c, c, c); }
        if (r) for (let j = 0; j < 3; j++) { const a2 = (r - 1) * 4 + j, b2 = a2 + 1, c2 = r * 4 + j, d2 = c2 + 1; idx.push(a2, c2, b2, b2, c2, d2); } });
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, walkM); m.receiveShadow = true; m.name = 'city:tunnel-walk' + sd; level.root.add(m); }
    // haunch: a 45 deg chamfer from the wall to the ceiling (concrete)
    strip([(e) => [S(e + WK), H - 0.7], (e) => [S(e + WK - 0.7), H]], concM, 'haunch' + sd, 4, () => 0.75);
    // outer shell wall
    strip([(e) => [S(e + WK + 0.9), -0.3], (e) => [S(e + WK + 0.9), H + 1.3]], concM, 'outer' + sd, 4, () => 0.7);
  }
  strip([(e) => [-(e + WK - 0.7), H], (e) => [e + WK - 0.7, H]], concM, 'ceiling', 4, () => 0.62);
  strip([(e) => [-(e + WK + 0.9), H + 1.3], (e) => [e + WK + 0.9, H + 1.3]], concM, 'roof', 4, () => 0.6);
  // [tunlights] the luminaires: the shared linear LED fitting (tunnel_lights.js) in a row along each haunch, a facing pair every
  // ~6 m from portal to portal, hung 0.25 m below the soffit on two drop rods from a galvanised conduit that runs the length of the
  // tunnel; every one lit alike. Their light on the tiles, the walkways and the road is the lamp stand-in (one source on the axis
  // under every other pair), the car's from a few real lights.
  const conduit = [];
  for (const q of strips) conduit.push([q[0], q[1] - 0.02, q[2], 0.05, 0.05, 4.02, q[3], 0x9aa0a4, 1]);
  boxesMesh(level, conduit, { name: 'city:tunnel-conduit', roughness: 0.5, metalness: 0.6, cast: false });
  const lums = [], tunSpots = [], len = tun.s1 - tun.s0, nP = Math.max(1, Math.round((len - 4) / 6)), DOWN = new THREE.Vector3(0, -1, 0);
  for (let k = 0; k <= nP; k++) {
    const s = tun.s0 + 2 + (len - 4) * k / nP, p = P(s, 0), e = E(s), fwd = new THREE.Vector3(Math.sin(p.h), 0, Math.cos(p.h));
    for (const sd of [-1, 1]) { const q = P(s, sd * (e + WK - 0.95)); lums.push({ p: new THREE.Vector3(q.x, p.y + H - 0.03, q.z), fwd, down: DOWN, drop: 0.25 }); }
    if (k % 2 === 0) tunSpots.push(new THREE.Vector3(p.x, p.y + H - 3.0, p.z));   // well under the soffit: no hot spots on it
  }
  await tunnelBars(level, A, lums, { name: 'city:tunnel' });
  tunnelLight(level, tunSpots, 230, 18);
}

// [new2] Neon on the shopfronts: a few of the SHOPS runs get a made-up name in glass tubes over the door (one canvas atlas,
// all the flat signs in one additive, un-tone-mapped draw so they bloom; a dark backing board behind each), and a few a
// projecting blade sign (the user's neon-sign model: OPEN on a chili pepper) hung off the facade at first-floor height.
// One flat sign buzzes: it drops out in short bursts now and then.
const NEON = [
  ['LUCKY 8 NOODLES', '#ff3b5c'], ['TACO LUNA', '#ffb030'], ['VOLT KARAOKE', '#36e0ff'], ['NEON KOI', '#ff5ad8'], ['CAFE MIRAGE', '#7dff6a'],
  ['PAWN & GOLD', '#ffd23a'], ['OPEN 24 HRS', '#ff4040'], ['STARLITE LAUNDRY', '#5aa8ff'], ['BAR TOKYO NIGHTS', '#ff6a2a'], ['ROSA BEAUTY', '#ff8ad0'],
];
async function neonSigns(level, A, fronts, box) {
  if (!fronts.length || typeof document === 'undefined') return;
  const ROW = 128, cv = document.createElement('canvas'); cv.width = 1024; cv.height = ROW * NEON.length; const g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const widths = NEON.map(([txt, col], i) => {
    const cy = i * ROW + ROW / 2; let fs = 84; g.font = `600 ${fs}px "Arial Rounded MT Bold", "Trebuchet MS", sans-serif`;
    while (g.measureText(txt).width > 940 && fs > 40) { fs -= 4; g.font = `600 ${fs}px "Arial Rounded MT Bold", "Trebuchet MS", sans-serif`; }
    const tw = g.measureText(txt).width;
    g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 22; g.lineWidth = 7; g.strokeText(txt, 512, cy); g.shadowBlur = 10; g.strokeText(txt, 512, cy);   // the glow and the tube
    g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2.2; g.strokeText(txt, 512, cy);                                          // the hot core
    g.strokeStyle = col; g.lineWidth = 3; g.shadowColor = col; g.shadowBlur = 12; g.strokeRect(512 - tw / 2 - 26, cy - 50, tw + 52, 100); g.shadowBlur = 0;   // border tube
    return (tw + 70) / 1024;
  });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mk = () => new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(3.6, 3.6, 3.6), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
  const pos = [], uv = [], idx = [], fpos = [], fuv = [], fidx = [];
  const quad = (P, U, I, cx, cy, cz, yaw, w, hgt, row, frac) => {
    const ux = Math.cos(yaw), uz = -Math.sin(yaw), b = P.length / 3, u0 = 0.5 - frac / 2, u1 = 0.5 + frac / 2, v0 = 1 - (row + 1) / NEON.length, v1 = 1 - row / NEON.length;
    for (const [du, dv, uu, vv] of [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]]) { P.push(cx + ux * du * w / 2, cy + dv * hgt / 2, cz + uz * du * w / 2); U.push(uu, vv); }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  let nFlat = 0, nBlade = 0, flick = -1; const blades = [];
  const sorted = fronts.slice().sort((p, q) => hash(p.lot * 3.17) - hash(q.lot * 3.17));
  for (const f of sorted) {
    if (nFlat >= 14 && nBlade >= 6) break;
    const nx = Math.sin(f.yaw), nz = Math.cos(f.yaw), kind = hash(f.lot * 1.91);
    if (kind < 0.3 && nBlade < 6) { blades.push(f); nBlade++; continue; }
    if (nFlat >= 14) continue;
    const row = (f.lot * 7 + nFlat * 3) % NEON.length, frac = widths[row], w0 = Math.min(f.w * 0.82, 5.2), h0 = w0 * (ROW / 1024) / frac, w = h0 > 1.3 ? w0 * 1.3 / h0 : w0, hgt = Math.min(1.3, h0);
    const cx = f.x + nx * 0.2, cz = f.z + nz * 0.2, cy = f.y + 3.9;
    box(f.x + nx * 0.1, cy, f.z + nz * 0.1, w + 0.25, hgt + 0.2, 0.08, f.yaw, 0x121214, 1);           // backing board
    if (flick < 0 && nFlat === 2) { flick = nFlat; quad(fpos, fuv, fidx, cx, cy, cz, f.yaw, w, hgt, row, frac); } else quad(pos, uv, idx, cx, cy, cz, f.yaw, w, hgt, row, frac);
    nFlat++;
  }
  const build = (P, U, I, name) => { if (!I.length) return null; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, mk()); m.renderOrder = 4; m.frustumCulled = false; m.name = name; level.root.add(m); return m; };
  build(pos, uv, idx, 'city:neon');
  const fm = build(fpos, fuv, fidx, 'city:neonFlicker');
  if (fm) {   // a failing transformer: steady most of the time, then a burst of drop-outs every few seconds
    level.updaters.push((dt, t) => { t = t || 0; const ph = t % 6.3, burst = ph > 5.2 ? (Math.sin(t * 61) > 0.15 ? 1 : 0.08) : (ph > 2.4 && ph < 2.55 ? 0.15 : 1); fm.material.color.setScalar(3.6 * burst); });
  }
  // blade signs: the model's tubes carry an emission map; its rods (+X) go to the wall, the board stands out over the sidewalk
  if (blades.length && A && A.propInfo && A.propInfo('neon_open')) {
    const parts = await A.loadPropMeshes('neon_open').catch(() => []), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
    for (const part of parts) {   // one instanced draw for all of them
      const mat = part.material.clone(); mat.emissive = new THREE.Color(1, 1, 1); mat.emissiveIntensity = 3.2;
      const im = new THREE.InstancedMesh(part.geometry, mat, blades.length);
      blades.forEach((f, i) => { const nx = Math.sin(f.yaw), nz = Math.cos(f.yaw); M4.compose(V.set(f.x + nx * 0.62, f.y + 2.9, f.z + nz * 0.62), Q.setFromAxisAngle(UP, f.yaw + Math.PI / 2), S1); im.setMatrixAt(i, M4); });
      im.castShadow = false; im.receiveShadow = false; im.computeBoundingSphere(); im.name = 'city:neonBlade'; level.root.add(im);
    }
  }
  level.cityNeon = { flat: nFlat, blade: blades.length, flicker: fm ? 1 : 0, shops: fronts.length };
}

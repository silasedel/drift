// VOLCANO ISLAND: a lap of a small tropical island. [td]
// The sea is the engine's flat sea sheet; the stratovolcano, the beaches and the lava cliffs are baked into the terrain
// (biome.volcano, GROUND.island). Palms, rainforest, scrub, ferns, turf and boulders come from the nature planting in
// dress.js (NATURE.island). This file adds what belongs to the shore and the summit: basalt shelves and boulders along the
// waterline, and the steam plume over the crater. [isl]
import { farIslandCards } from './island_far.js';   // [gapB]
import * as THREE from 'three';
import { frame, hash, instProp as instKit, steam } from './dress_kit.js';
import { dressJump } from './island_jump.js';   // [isl4]
import { dressTrestle } from './island_trestle.js';   // [isl4] the Old Trestle
import { buildOverpasses, underDeck } from './island_overpass.js';   // [isl5] the Spiral's and the Corkscrew's overpasses
let REC = null;   // [isl3] what dressIsland placed (name, [x, y, z, yaw, scale, ...]): dev/island_check.js tests it against the road
const instProp = (level, A, name, list, o) => { if (REC) REC.push({ name, list }); return instKit(level, A, name, list, o); };

// A slow, billowing steam column from the crater: overlapping puffs (a cauliflower texture drawn once) that rise, swell, drift
// downwind and thin out. Dense and slightly grey at the vent, white and faint where it spreads. [isl]
function puffTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  for (let i = 0; i < 90; i++) {
    const a = hash(i * 1.7) * 6.283, r = Math.pow(hash(i * 2.9), 0.7) * S * 0.3, x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r * 0.8, R = S * (0.08 + hash(i * 4.3) * 0.16);
    const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function plume(level, x, y, z) {
  if (typeof document === 'undefined') return;
  const tex = puffTexture(), N = 46, puffs = [];
  for (let k = 0; k < N; k++) {
    const m = new THREE.SpriteMaterial({ map: tex, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: true, rotation: hash(k * 3.1) * 6.28 });
    const sp = new THREE.Sprite(m); sp.userData.k = k / N + hash(k * 7.7) * 0.02; sp.renderOrder = 4; level.root.add(sp); puffs.push(sp);
  }
  const wind = new THREE.Vector2(0.8, 0.35).normalize(), col = new THREE.Color();
  level.updaters.push((dt, t) => {
    for (const sp of puffs) {
      const u = ((t || 0) * 0.006 + sp.userData.k) % 1, e = Math.pow(u, 0.8), k = sp.userData.k * 37;
      const r = 26 + e * 210, h = e * 420, side = e * e * 380;
      sp.position.set(x + wind.x * side + Math.sin(k) * 14 * (1 + e * 3), y + 6 + h, z + wind.y * side + Math.cos(k * 1.3) * 14 * (1 + e * 3));
      sp.scale.set(r, r * 0.86, 1);
      sp.material.opacity = 0.7 * Math.min(1, u * 9) * Math.pow(1 - u, 1.6);
      sp.material.color.copy(col.setRGB(0.78 + 0.22 * e, 0.77 + 0.22 * e, 0.76 + 0.22 * e));
    }
  });
}



// ---------------------------------------------------------------- [isl3] nothing of a rock stands on the road
// Every rock instance near the road is tested vertex by vertex against the road surface across the paved width plus a
// margin: one that would poke through is sunk until it clears (up to a share of its height), and otherwise left out - or,
// for the lava-flow slabs, cut: the slab is baked into its own mesh with every vertex inside the road corridor pressed
// down under the road, so the road reads as a cut blasted through the flow (dev/island_check.js tests the result).
const _vc = new Map(), _sf = {}, _pq2 = {};
function propVerts(A, name) {
  if (!_vc.has(name)) _vc.set(name, A.loadPropMeshes(name).then((parts) => {
    const pts = []; let h = 0;
    for (const p of parts) { const a = p.geometry.attributes.position, st = Math.max(1, Math.floor(a.count / 1800)); for (let k = 0; k < a.count; k += st) { pts.push(a.getX(k), a.getY(k), a.getZ(k)); h = Math.max(h, a.getY(k)); } }
    const f = new Float32Array(pts); let r = 0; for (let k = 0; k < f.length; k += 3) r = Math.max(r, Math.hypot(f[k], f[k + 2]));
    return { p: f, r, h };
  }).catch(() => null));
  return _vc.get(name);
}
// metres the instance c = [x, y, z, yaw, scale] must sink so that no vertex stands above the road inside rw + margin
function sinkNeeded(level, V, c, margin = 0.6) {
  const tr = level.track, road = level.road, sc = c[4] || 1;
  const q = tr.project(c[0], c[2], -1, _pq2), rw0 = tr.val('rw', q.s); if (q.d > V.r * sc + rw0 + margin + 2) return 0;
  const co = Math.cos(c[3] || 0), si = Math.sin(c[3] || 0), hint = q.s; let need = 0;
  for (let k = 0; k < V.p.length; k += 3) {
    const lx = V.p[k] * sc, lz = V.p[k + 2] * sc, x = c[0] + lx * co + lz * si, z = c[2] - lx * si + lz * co, y = c[1] + V.p[k + 1] * sc;
    road.surface(x, z, hint, _sf); const i = Math.max(0, Math.min(road.n - 1, Math.round(_sf.s / tr.ds)));
    if (Math.abs(_sf.t) > road.rw[i] + margin) continue;
    need = Math.max(need, y - (_sf.y - 0.08));
  }
  return need;
}
// [gapB] every rock sits on the ground: the vertices of its lower third are compared with the terrain under each of them and
// the rock is lowered (or raised) until 70 % of them are at or under the ground, then bedded a little deeper (sink x its
// height), so no edge of it hangs in the air on a slope. A rock whose footprint spans a wall (the ground under it varies by
// more than wall x its height: half of it would hang off a cut face or a road bank) is left out.
function settleRocks(level, V, list, { sink = 0.08, wall = 1.1 } = {}) {
  const T = level.terrain; if (!T || !V) return list;
  if (!V.bot) { const b = []; for (let k = 0; k < V.p.length; k += 3) if (V.p[k + 1] < V.h * 0.33) b.push(V.p[k], V.p[k + 1], V.p[k + 2]); V.bot = new Float32Array(b); V.y0 = Math.min(...Array.from({ length: V.p.length / 3 }, (_, k) => V.p[k * 3 + 1])); }
  const out = [], d = [];
  for (const c of list) {
    const sc = c[4] || 1, co = Math.cos(c[3] || 0), si = Math.sin(c[3] || 0), H = (V.h - V.y0) * sc; let gMin = 1e9, gMax = -1e9; d.length = 0;
    for (let k = 0; k < V.bot.length; k += 3) {
      const lx = V.bot[k] * sc, lz = V.bot[k + 2] * sc, x = c[0] + lx * co + lz * si, z = c[2] - lx * si + lz * co, g = T.height(x, z);
      d.push(c[1] + V.bot[k + 1] * sc - g); gMin = Math.min(gMin, g); gMax = Math.max(gMax, g);
    }
    if (!d.length) { out.push(c); continue; }
    if (gMax - gMin > Math.max(0.6, H * wall)) continue;
    d.sort((a, b) => a - b);
    const e = c.slice(); e[1] -= d[Math.floor(d.length * 0.7)] + sink * H; out.push(e);
  }
  return out;
}
// keep / sink / drop (or hand to `cut`) every instance of a list; returns the instances to place
async function fitRocks(level, A, name, list, { sinkMax = 0.4, margin = 0.6, cut = null, settle = {} } = {}) {
  const V = await propVerts(A, name); if (!V) return list;
  if (settle) list = settleRocks(level, V, list, settle);   // [gapB] on the ground first, then clear of the road
  const out = [];
  for (const c of list) {
    const need = sinkNeeded(level, V, c, margin);
    if (need <= 0) { out.push(c); continue; }
    if (need <= V.h * (c[4] || 1) * sinkMax) { const d = c.slice(); d[1] -= need; out.push(d); continue; }
    if (cut) cut.push(c);
  }
  return out;
}
// lava-flow slabs the road is cut through: one mesh each (the far version of the scan), every vertex inside the road
// corridor pressed 25 cm under the road surface, the ones just outside left standing (the cut face)
async function cutSlabs(level, A, name, list) {
  if (!list.length) return 0;
  const parts = await A.loadPropMeshes(name).catch(() => []); if (!parts.length) return 0;
  const tr = level.track, road = level.road, T = level.terrain, CUT = (level.def.road.railOffset ?? 1) + 0.9, grp = new THREE.Group(); grp.name = 'isl3:cut-' + name;
  for (const c of list) {
    const sc = c[4] || 1, co = Math.cos(c[3] || 0), si = Math.sin(c[3] || 0), hint = tr.project(c[0], c[2], -1, _pq2).s;
    if (road.holes && road.holes.some((h) => { const w = tr.wrap(hint); return w > h.s0 - 10 * sc - 4 && w < h.s1 + 10 * sc + 4; })) continue;   // [isl4] no slab of the old flow bridging the fissure (it filled the crack: a floor over the lava)
    for (const part of parts) {
      const g = part.geometry.clone(), a = g.attributes.position, nrm = g.attributes.normal;
      for (let k = 0; k < a.count; k++) {
        const lx = a.getX(k) * sc, lz = a.getZ(k) * sc, x = c[0] + lx * co + lz * si, z = c[2] - lx * si + lz * co; let y = c[1] + a.getY(k) * sc;
        road.surface(x, z, hint, _sf); const i = Math.max(0, Math.min(road.n - 1, Math.round(_sf.s / tr.ds))), at = Math.abs(_sf.t), rw = road.rw[i];
        if (at <= rw + CUT) { const th = T ? T.height(x, z) : _sf.y, floor = at <= rw || !Number.isFinite(th) ? _sf.y : Math.min(_sf.y, th); y = Math.min(y, floor - 0.22 - Math.max(0, rw + 0.4 - at) * 0.05); }   // the bed of the cut: under the road and its shoulder, out past the guardrail
        a.setXYZ(k, x, y, z);
        if (nrm) { const nx = nrm.getX(k), nz = nrm.getZ(k); nrm.setXYZ(k, nx * co + nz * si, nrm.getY(k), -nx * si + nz * co); }
      }
      a.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, part.material); m.castShadow = m.receiveShadow = true; grp.add(m);
    }
  }
  level.root.add(grp); return list.length;
}

// ---------------------------------------------------------------- [isl2] what stays off the climb, the jetty and the open edge
// NATURE.island.avoid (dress.js): no trees, bushes or grass on the bare cinder round the climb (behind the road edge), nothing
// planted on or round the jetty, and no marker posts on the open cliff-top edge.
const _pq = {};
export function islandAvoid(level, x, z) {
  const tr = level.track; if (!tr || !tr.tags) return false;
  const C = level._islAv || (level._islAv = { bridge: tr.tags.filter((g) => g.tag === 'bridge' || g.tag === 'bridge2'),   // [isl4] bridge2: the trestle
    rim: tr.tags.filter((g) => g.tag === 'rim'), canyon: tr.tags.filter((g) => g.tag === 'canyon') });
  const q = tr.project(x, z, -1, _pq), s = tr.wrap(q.s), rw = tr.val('rw', q.s);
  if (q.d < rw + 1.6) return true;   // [isl5] nothing on the tarmac or the shoulders of any leg (the nearest leg is the one that matters)
  if (level.road && level.terrain && underDeck(level, x, z) < rw + 7) return true;   // [isl5] nor under or through an overpass deck
  if (C.canyon.some((g) => s > g.s0 - 25 && s < g.s1 + 10) && q.d < rw + 70) return true;   // [isl3] the lava canyon is bare rock (dressCanyon plants its own)
  if (C.bridge.some((g) => s > g.s0 - 16 && s < g.s1 + 16) && q.d < rw + 30) return true;
  if (q.t < 0 && C.rim.some((g) => s > g.s0 - 2 && s < g.s1 + 2) && q.d < rw + 8) return true;
  if (q.t < 0 && (C.ledge || (C.ledge = tr.tags.filter((g) => g.tag === 'ledge'))).some((g) => s > g.s0 - 2 && s < g.s1 + 2) && q.d < rw + 14) return true;   // [isl4] the ledges: bare to the drop
  const V = level.terrain && level.terrain.volcano, cl = V && V.climb;
  if (cl && q.d > rw + 3.2 && (x - cl.x) ** 2 + (z - cl.z) ** 2 < (cl.r * 0.85) ** 2) { const y = level.terrain.height(x, z); if (y > cl.y + 4 && y < cl.y + 62) return true; }
  return false;
}

// ---------------------------------------------------------------- [isl2] the jetty: a concrete pier on concrete piles, timber walkways
// The road runs out over the sea on it and turns back (track tag 'bridge'; terrain gap + drops put deep water under it). Deck:
// cast concrete with steel finger joints over every second bent; timber walkways along both edges with a bolted timber wheel
// guard at the very edge (no rail: off the edge is the sea, game.js waterFall); fascia and soffit; bents of four piles under
// a pile cap; piles wet-dark below the tide, a crust of barnacles in the splash zone, weed below; foam working round each pile.
const PILE_SHADER = `
  varying vec3 vWP; uniform float uSea; uniform float uT;
  float ih3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float in3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(ih3(i), ih3(i + vec3(1,0,0)), f.x), mix(ih3(i + vec3(0,1,0)), ih3(i + vec3(1,1,0)), f.x), f.y), mix(mix(ih3(i + vec3(0,0,1)), ih3(i + vec3(1,0,1)), f.x), mix(ih3(i + vec3(0,1,1)), ih3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
function wetConcrete(mat, sea) {
  mat.userData.wet = { uSea: { value: sea }, uT: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mat.userData.wet);
    sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  { vec4 iw = vec4(transformed, 1.0);\n  #ifdef USE_INSTANCING\n  iw = instanceMatrix * iw;\n  #endif\n  vWP = (modelMatrix * iw).xyz; }');
    sh.fragmentShader = PILE_SHADER + '\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float yS = vWP.y - uSea - 0.12 * sin(uT * 0.9 + vWP.x * 0.21 + vWP.z * 0.17);
        float big = in3(vWP * 0.45), fine = in3(vWP * 3.1), sp1 = in3(vWP * 41.0), sp2 = in3(vWP * 97.0 + 3.0);
        float streak = in3(vec3(vWP.x * 5.0, vWP.y * 0.35, vWP.z * 5.0));
        diffuseColor.rgb *= 0.88 + 0.24 * big + 0.08 * (fine - 0.5);
        diffuseColor.rgb *= mix(1.0, 0.8, smoothstep(0.58, 0.82, streak) * smoothstep(-0.2, 1.5, yS));            // rust and salt run-off down the faces
        float damp = 1.0 - smoothstep(0.5, 2.0, yS + (fine - 0.5) * 0.5);
        diffuseColor.rgb *= mix(1.0, 0.7, damp);                                                                      // spray zone: darker, damp
        float barn = (1.0 - smoothstep(0.6, 1.0, yS + (big - 0.5) * 0.4)) * smoothstep(-0.5, -0.15, yS);
        float crust = smoothstep(0.62, 0.74, sp1 * 0.65 + sp2 * 0.35) * barn;                                          // barnacles: small pale cones, crowded at mid-tide
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.58, 0.56, 0.5) * (0.8 + 0.35 * sp2), crust);
        diffuseColor.rgb *= mix(1.0, 0.72, barn * (1.0 - crust) * 0.6);                                                // and dark mussel scale between them
        float under = 1.0 - smoothstep(-0.5, -0.1, yS);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.11, 0.07) * (0.75 + 0.5 * fine), under);                // weed below the tide line`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.32, under * 0.9 + damp * 0.35); roughnessFactor = mix(roughnessFactor, 0.95, crust);`);
  };
  return mat;
}
// foam working round a pile: rings run outward and break up, a froth collar where the swell meets the concrete
function foamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uT: { value: 0 } },
    vertexShader: `varying vec2 vL; varying float vPh; void main(){ vL = position.xy; vec4 w = vec4(position, 1.0);
      #ifdef USE_INSTANCING
      w = instanceMatrix * w; vPh = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
      #else
      vPh = 0.0;
      #endif
      gl_Position = projectionMatrix * viewMatrix * modelMatrix * w; }`,
    fragmentShader: `varying vec2 vL; varying float vPh; uniform float uT;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){ float r = length(vL), a = atan(vL.y, vL.x);
        float br = n(vec2(a * 3.0 + vPh * 9.0, r * 4.0 - uT * 0.7)) * 0.6 + n(vL * 7.0 + uT * 0.4) * 0.4;
        float w = fract(uT * 0.32 + vPh), ring = exp(-pow((r - 0.42 - w * 1.5) * 5.0, 2.0)) * (1.0 - w) * 0.9;
        float collar = exp(-(r - 0.36) * 4.5) * (0.55 + 0.45 * sin(uT * 1.7 + vPh * 6.0 + a * 2.0));
        float al = (ring + collar) * smoothstep(0.35, 0.6, br + (1.0 - w) * 0.15) * smoothstep(2.1, 1.4, r);
        gl_FragColor = vec4(vec3(0.95, 0.97, 0.97), clamp(al, 0.0, 0.85)); }`,
  });
}
async function buildJetty(level, A, seaY) {
  const tr = level.track, road = level.road, ds = tr.ds, tags = (tr.tags || []).filter((g) => g.tag === 'bridge'); if (!tags.length || !road) return null;
  const T = level.terrain, s0 = Math.min(...tags.map((g) => g.s0)), s1 = Math.max(...tags.map((g) => g.s1));
  // the deck runs wherever the ground under the road has fallen away (the gap ramps in over the bend before and after the tag)
  let ia = Math.round(s0 / ds), ib = Math.round(s1 / ds);
  const open = (i) => { const q = road.pt(i, 0, 0, {}); return T.height(q.x, q.z) < q.y - 0.8; };
  while (ia > 2 && open(ia - 1)) ia--; while (ib < road.n - 3 && open(ib + 1)) ib++;
  ia = Math.max(1, ia - 2); ib = Math.min(road.n - 2, ib + 2);
  // [isl3] the deck edge is finished, not a hard box: a rounded curb drops 12 cm from the road to the timber walkway, and the
  // slab ends in a cast nosing of 25 cm radius that turns down into the fascia (no raised wheel guard to trip on). The same
  // profile is the car's ground (road.opts.edgeY below): off the walkway the car rolls over the nosing and tips into the sea.
  const WALK = 2.05, NOSE = 0.25, OUT = WALK + NOSE, STEP = 0.03, SLAB = 0.95, CAP = 0.7, EB = 0.2;   // [isl4] the walkway 3 cm under the road (was a 12 cm step: a gap to the eye), a 20 cm hardwood edge beam against the tarmac
  // [isl4] a low rounded concrete lip along the outer edge of the walkway (the road's own lip: road.lip, 10 cm): at a crawl it
  // holds the wheel short of the edge, at speed the car hops it and goes over the nosing (game.js edgeLip)
  const LIPW = road.lip ? road.lip.w : 0.42, LIP0 = WALK - 0.04 - LIPW, lipJ = (u) => (road.lip ? road.lipY(u) : 0);
  const geo = { conc: G(), wood: G(), steel: G(), beam: G() };
  function G() { return { p: [], n: [], u: [], i: [] }; }
  const q = {};
  // sweep a polyline cross-section along samples ia..ib. Points are [side, offset, up]: t = side * (paved half-width + offset)
  // (side 0: t = offset). uv: (s / us, distance along the section / ut). Faces point out of the deck (flip per side).
  const tOf = (c, i) => (c[0] === 0 ? c[1] : c[0] * (tr.ch.rw[i] + c[1]));
  const sweepPoly = (g, pts, us, ut, flip) => {
    const m = pts.length, base = g.p.length / 3;
    for (let i = ia; i <= ib; i++) { let acc = 0;
      for (let k = 0; k < m; k++) { const c = pts[k], t = tOf(c, i); if (k) { const b = pts[k - 1]; acc += Math.hypot(c[1] - b[1], c[2] - b[2]); }
        road.pt(i, t, 0, q); g.p.push(q.x, tr.py[i] + c[2], q.z); g.n.push(0, 1, 0); g.u.push(i * ds / us, acc / ut); } }
    for (let i = 0; i < ib - ia; i++) for (let k = 0; k < m - 1; k++) { const v = base + i * m + k, w = v + m; if (flip) g.i.push(v, v + 1, w, v + 1, w + 1, w); else g.i.push(v, w, v + 1, v + 1, w, w + 1); }
  };
  const arc = (sd, cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, k) => { const a = a0 + (a1 - a0) * k / n; return [sd, cx + r * Math.sin(a), cy + r * Math.cos(a)]; });
  for (const sd of [-1, 1]) {
    const f = sd > 0;
    // [isl4] the walkway, built as timber: a hardwood edge beam bolted against the slab flush with the tarmac (no gap), single
    // boards across the walkway on two joists (instanced below), and a rounded hardwood wheel guard at the outer edge
    sweepPoly(geo.beam, [[sd, -0.01, -0.006], [sd, 0.012, 0.0], [sd, EB - 0.012, 0.0], [sd, EB, -0.012], [sd, EB, -STEP - 0.06]], 1.6, 0.5, f);   // edge beam
    sweepPoly(geo.beam, [[sd, 0.55, -STEP - 0.05], [sd, 0.55, -STEP - 0.26], [sd, 0.67, -STEP - 0.26], [sd, 0.67, -STEP - 0.05]], 1.6, 0.5, f);   // joists, dark under the boards
    sweepPoly(geo.beam, [[sd, LIP0 - 0.22, -STEP - 0.05], [sd, LIP0 - 0.22, -STEP - 0.26], [sd, LIP0 - 0.1, -STEP - 0.26], [sd, LIP0 - 0.1, -STEP - 0.05]], 1.6, 0.5, f);
    sweepPoly(geo.conc, [[sd, EB - 0.02, -STEP - 0.065], [sd, LIP0 + 0.02, -STEP - 0.065]], 2.4, 2.4, f);   // the slab under the boards
    sweepPoly(geo.beam, [[sd, LIP0 - 0.01, -STEP - 0.03], ...Array.from({ length: 9 }, (_, k) => { const u = (k + 0.5) / 9; return [sd, LIP0 + u * LIPW, -STEP + lipJ(u)]; }), [sd, LIP0 + LIPW + 0.01, -STEP - 0.03]], 1.6, 0.25, f);   // wheel guard
    sweepPoly(geo.conc, [[sd, LIP0 + LIPW - 0.02, -STEP - 0.03], [sd, WALK - 0.04, -STEP], ...arc(sd, WALK, -STEP - NOSE, NOSE, 0, Math.PI / 2, 7), [sd, OUT, -SLAB + 0.06], [sd, OUT - 0.06, -SLAB]], 2.4, 2.4, f);   // [isl4] the rounded wheel lip, then the nosing, fascia, chamfer
  }
  sweepPoly(geo.conc, [[-1, OUT - 0.06, -SLAB], [1, OUT - 0.06, -SLAB]], 2.4, 2.4, false);   // soffit
  // the car's ground over the deck edge: the same profile, then straight down to the sea
  const sA = ia * ds, sB = ib * ds;
  road.opts.edgeY = (s, d, yRoad, trk, Tr, x, z) => {
    if (s < sA || s > sB) return null;
    const yT = Tr ? Tr.height(x, z) : -1e9; if (yT > yRoad - 0.6) return null;   // land under the abutments: the road's own shoulder
    if (d <= EB) return yRoad - 0.004;   // [isl4] the edge beam, flush
    if (d <= WALK) return yRoad - STEP + (d > LIP0 && d < LIP0 + LIPW ? lipJ((d - LIP0) / LIPW) : 0);
    if (d <= OUT) { const u = d - WALK; return yRoad - STEP - (NOSE - Math.sqrt(Math.max(0, NOSE * NOSE - u * u))); }
    return Math.max(yT, yRoad - STEP - NOSE - (d - OUT) * 12);
  };
  road.opts.edgeFallAt = (s) => (s >= sA && s <= sB ? WALK - 0.4 : 0.35);   // [isl4] only on the jetty (the trestle and the ledges have no walkway)   // [isl4] waterfall.js overWater: the car's middle past the lip before it tips into the sea
  road.opts.edgeLipU = (s, d) => { if (s < sA || s > sB) return null; const u = (d - LIP0) / LIPW; return u > 0 && u < 1 ? u : -1; };   // [isl4]
  // steel finger joints across the deck over every second bent; bolt heads along the wheel guards
  const BENT = 9, boxes = { cap: [], girder: [], steel: [] }, piles = [], foam = [], ladders = [];
  const yAt = (i) => tr.py[i];
  for (let s = ia * ds + 4, k = 0; s < ib * ds - 3; s += BENT, k++) {
    const i = Math.round(s / ds), h = tr.head[i], y = yAt(i), c = road.pt(i, 0, 0, {}), rw = tr.ch.rw[i];
    // [isl4] no expansion joints drawn across the deck: the bars read as odd lines between road pieces (the user's note);
    // the deck is one continuous cast slab under its asphalt wearing course
    // the bent: pile cap and four piles
    boxes.cap.push([c.x, y - SLAB - CAP / 2, c.z, 2 * (rw + OUT) - 0.3, CAP, 1.1, h, 0xffffff]);
    for (const t of [-(rw + 1.3), -rw * 0.33, rw * 0.33, rw + 1.3]) {
      const p = road.pt(i, t, 0, {}), bed = Math.min(T.height(p.x, p.z), seaY - 2), top = y - SLAB - CAP;
      if (top - bed < 0.5) continue;
      piles.push([p.x, bed - 0.5, p.z, 0.34, top - bed + 0.5]);
      if (bed < seaY - 0.3) foam.push([p.x, seaY + 0.035, p.z]);
    }
  }
  // longitudinal girders between the caps (three lines)
  for (let i = ia; i < ib; i += 2) { const h = tr.head[i], y = yAt(i), rw = tr.ch.rw[i]; for (const t of [-(rw + 1.3), 0, rw + 1.3]) { const p = road.pt(i, t, 0, {}); boxes.girder.push([p.x, y - SLAB - 0.35, p.z, 0.55, 0.7, ds * 2 + 0.05, h, 0xffffff]); } }
  // steel ladders down the fascia
  for (const [frac, sd] of [[0.18, -1], [0.42, 1], [0.6, -1], [0.85, 1]]) {
    const i = Math.round(ia + (ib - ia) * frac), h = tr.head[i], y = yAt(i), top = y + 0.9, bot = seaY - 1.2, rw = tr.ch.rw[i];
    for (const w of [-0.24, 0.24]) { const p = road.pt(i, sd * (rw + OUT + 0.08), 0, {}); ladders.push([p.x + Math.sin(h) * w, (top + bot) / 2, p.z + Math.cos(h) * w, 0.05, top - bot, 0.05, h, 0x6c7176]); }
    for (let yy = bot + 0.3; yy < y - 0.2; yy += 0.3) { const p = road.pt(i, sd * (rw + OUT + 0.08), 0, {}); ladders.push([p.x, yy, p.z, 0.05, 0.03, 0.48, h, 0x6c7176]); }
  }
  // materials
  const tex = async (name, o) => { try { return await A.texMaterial(name, { repeat: 1, ...o }); } catch (e) { return new THREE.MeshStandardMaterial({ color: 0x8a8884, roughness: 0.85 }); } };
  const [mConc, mWood] = await Promise.all([tex('pier_conc', { color: new THREE.Color(0.95, 0.98, 1.02) }), tex('pier_plank', { color: new THREE.Color(1.05, 1.0, 0.95), normalScale: 1.2 })]);
  wetConcrete(mConc, seaY);
  mConc.side = mWood.side = THREE.DoubleSide;
  const mSteel = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.6 });
  // [isl4] the timber shakes where a car hits the wheel guard: up to four impacts at once, each a damped ~9 Hz bounce of the
  // boards and beams within ~5 m, fading over a second (road.opts.onEdgeHit, called by game.js airPost)
  const WU = { uWT: { value: 0 }, uHit: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, -99, 0)) } }; let wT = 0, hk = 0;
  const shake = (m, inst) => { const prev = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { if (prev) prev.call(m, sh, r); Object.assign(sh.uniforms, WU);
    sh.vertexShader = 'uniform float uWT; uniform vec4 uHit[4];\n' + sh.vertexShader.replace('#include <project_vertex>', `{
      vec3 wo = ${inst ? '(modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz' : '(modelMatrix * vec4(transformed, 1.0)).xyz'}; float dy = 0.0;
      for (int k = 0; k < 4; k++) { float dt = uWT - uHit[k].z; if (dt > 0.0 && dt < 1.4) dy += uHit[k].w * exp(-dt * 4.5) * sin(dt * 56.0 + length(wo.xz - uHit[k].xy) * 1.3) * (1.0 - smoothstep(0.5, 5.0, length(wo.xz - uHit[k].xy))); }
      transformed.y += dy${inst ? ' / max(length(instanceMatrix[1].xyz), 1e-3)' : ''}; }
      #include <project_vertex>`); }; m.customProgramCacheKey = () => 'isl4-wood-' + (inst ? 'i' : 's'); return m; };
  const mBeam = shake(mWood.clone(), false); mBeam.color = new THREE.Color(0.78, 0.72, 0.66); mBeam.side = THREE.DoubleSide;
  const mPlank = shake(mWood.clone(), true); mPlank.side = THREE.FrontSide;
  { const pp = mPlank.onBeforeCompile; mPlank.onBeforeCompile = (sh, r) => { pp.call(mPlank, sh, r);   // one board of the plank texture per board: its own column of the photo, a random stretch along it
      sh.vertexShader = 'attribute vec3 aPk;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
        { vec2 pk = vec2((aPk.x + 0.06 + uv.x * 0.88) / 9.0, aPk.y + uv.y * aPk.z);
          #ifdef USE_MAP
          vMapUv = pk;
          #endif
          #ifdef USE_NORMALMAP
          vNormalMapUv = pk;
          #endif
          #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = pk;
          #endif
          #ifdef USE_AOMAP
          vAoMapUv = pk;
          #endif
          #ifdef USE_METALNESSMAP
          vMetalnessMapUv = pk;
          #endif
        }`); }; }
  mPlank.customProgramCacheKey = () => 'isl4-plank';
  level.updaters.push((dt, t) => { wT = t || 0; WU.uWT.value = wT; });
  road.opts.onEdgeHit = (x, z, k) => { const H = WU.uHit.value[hk++ % 4]; H.set(x, z, wT, Math.min(0.035, 0.008 + k * 0.012)); return 'wood'; };
  const mPile = wetConcrete(new THREE.MeshStandardMaterial({ color: 0x8d8a83, roughness: 0.9, metalness: 0 }), seaY);
  const root = new THREE.Group(); root.name = 'isl2:jetty';
  for (const [k, m] of [['conc', mConc], ['wood', mWood], ['beam', mBeam]]) {
    const g = geo[k]; if (!g.i.length) continue; const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2));
    bg.setIndex(g.i); bg.computeVertexNormals(); bg.setAttribute('uv1', bg.attributes.uv);
    const me = new THREE.Mesh(bg, m); me.castShadow = me.receiveShadow = true; root.add(me);
  }
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
  { // [isl4] the boards: 14 cm hardwood planks laid across the walkway with 1 cm gaps, each a little proud or sunk, twisted a hair
    const PW = 0.14, PG = 0.012, pk = [], mats = [], L = LIP0 - EB - 0.02, pq = {};
    for (const sd of [-1, 1]) for (let s = sA + 0.2, n = 0; s < sB - 0.2; s += PW + PG, n++) {
      const i = Math.min(road.n - 2, Math.floor(s / ds)), rw = tr.ch.rw[i] + (tr.ch.rw[i + 1] - tr.ch.rw[i]) * (s / ds - i), P = road.pose(s, sd * (rw + EB + 0.01 + L / 2), pq), y = tr.y(s);
      const e = (hash(n * 1.7 + sd) - 0.5) * 0.006, tw = (hash(n * 2.3 + sd * 5) - 0.5) * 0.012;
      Q.setFromEuler(new THREE.Euler(tw, P.h - Math.PI / 2, 0, 'YXZ')); M4.compose(V.set(P.x, y - STEP - 0.022 + e, P.z), Q, S.set(PW, 0.044, L)); mats.push(M4.clone());
      pk.push(Math.floor(hash(n * 3.9 + sd) * 9), hash(n * 7.1 + sd * 3), L / 1.25);
    }
    const pg = new THREE.BoxGeometry(1, 1, 1); pg.setAttribute('uv1', pg.attributes.uv);
    const im = new THREE.InstancedMesh(pg, mPlank, mats.length); mats.forEach((m, j) => im.setMatrixAt(j, m));
    pg.setAttribute('aPk', new THREE.InstancedBufferAttribute(new Float32Array(pk), 3)); im.castShadow = im.receiveShadow = true; im.name = 'isl4:boards'; im.computeBoundingSphere(); root.add(im);
  }
  const inst = (geometry, mat, list, fill, cast = true) => { if (!list.length) return null; const im = new THREE.InstancedMesh(geometry, mat, list.length); list.forEach((b, j) => { fill(b, M4); im.setMatrixAt(j, M4); if (b[7] != null) im.setColorAt(j, C.set(b[7])); }); im.castShadow = cast; im.receiveShadow = true; im.computeBoundingSphere(); root.add(im); return im; };
  const box = (b, m) => m.compose(V.set(b[0], b[1], b[2]), Q.setFromAxisAngle(UP, b[6]), S.set(b[3], b[4], b[5]));
  const bx = new THREE.BoxGeometry(1, 1, 1); bx.setAttribute('uv1', bx.attributes.uv);
  inst(bx, mConc, [...boxes.cap, ...boxes.girder], box);
  inst(bx, mSteel, [...boxes.steel, ...ladders], box);
  const cyl = new THREE.CylinderGeometry(1, 1.04, 1, 16, 1, true); cyl.translate(0, 0.5, 0); cyl.setAttribute('uv1', cyl.attributes.uv);
  inst(cyl, mPile, piles, (b, m) => m.compose(V.set(b[0], b[1], b[2]), Q.identity(), S.set(b[3], b[4], b[3])));
  const fm = foamMaterial(), ringG = new THREE.RingGeometry(0.3, 2.1, 40, 3);   // in the xy plane: each instance is turned flat, so the shader's local xy is the water plane
  const fi = new THREE.InstancedMesh(ringG, fm, Math.max(1, foam.length)); foam.forEach((f, j) => { M4.compose(V.set(f[0], f[1], f[2]), Q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), S.set(1, 1, 1)); fi.setMatrixAt(j, M4); });
  fi.count = foam.length; fi.renderOrder = 3; fi.frustumCulled = false; fi.castShadow = false; root.add(fi);
  level.root.add(root);
  level.updaters.push((dt, t) => { fm.uniforms.uT.value = t || 0; mConc.userData.wet.uT.value = t || 0; mPile.userData.wet.uT.value = t || 0; });
  // mooring bollards on the walkways, staggered; armour rock round both abutments
  const bol = [], rocks = [];
  for (let i = ia + 6, k = 0; i < ib - 4; i += 11, k++) { const sd = k % 2 ? 1 : -1, rw = tr.ch.rw[i], p = road.pt(i, sd * (rw + WALK - 0.45), 0, {}); bol.push([p.x, tr.py[i] - STEP, p.z, tr.head[i] + (sd > 0 ? Math.PI / 2 : -Math.PI / 2), 0.62, null, i * ds]); }
  for (const i of [ia, ib]) for (let k = 0; k < 16; k++) {
    const rw = tr.ch.rw[i], t = (hash(i + k * 3.1) - 0.5) * 2 * (rw + 9), p = road.pt(Math.min(road.n - 1, Math.max(0, i + Math.round((hash(i * 7 + k) - 0.5) * 8))), t, 0, {});
    if (Math.abs(t) < rw + OUT + 0.6) continue;
    rocks.push([p.x, Math.min(T.height(p.x, p.z), seaY) - 0.3, p.z, hash(k * 5.3 + i) * 6.28, 0.8 + hash(k + i) * 1.4, null, i * ds, k % 3]);   // [isl3] riprap, not 60 m shore shelves
  }
  const nb = await instProp(level, A, 'st_dockbollard', bol, { cast: true });
  const byK = [[], [], []]; for (const r of rocks) byK[r[7]].push(r);
  for (let k = 0; k < 3; k++) { const nm = ['lava_aa', 'lavarock_hd', 'lava_aa2'][k]; await instProp(level, A, nm, await fitRocks(level, A, nm, byK[k], { margin: OUT + 0.4 }), k ? { lod: nm + '_lod', lodDist: 70 } : {}); }   // [isl4] the HD lava scans (14k triangles, 2k maps) in place of the 900-triangle Poly Haven boulders
  // abutments: a concrete wall where the deck leaves the land at each end, down to the sea bed
  const abut = [];
  for (const i of [ia, ib]) { const rw = tr.ch.rw[i], c = road.pt(i, 0, 0, {}), bed = Math.min(T.height(c.x, c.z), seaY - 1), top = tr.py[i] - SLAB; if (top - bed > 0.4) abut.push([c.x, (top + bed) / 2, c.z, 2 * (rw + OUT), top - bed, 1.6, tr.head[i], 0xffffff]); }
  inst(bx, mConc, abut, box);
  const marks = jettyMarkings(level, ia, ib);
  return { marks, from: Math.round(ia * ds - road.sStart), to: Math.round(ib * ds - road.sStart), deckY: +tr.py[Math.round((ia + ib) / 2)].toFixed(2), piles: piles.length, foam: foam.length, bollards: nb };
}



// [gapB] the jetty's lane markings, laid as fresh thermoplastic over the deck (the island's own: a double yellow centre line
// and yellow edge lines, 10-15 cm, crisp, a little raised and glossier than the worn paint the road shader draws on the
// coast road), with raised pavement markers (yellow, two-way) between the centre lines every 12 m. One mesh for the
// lines, one instanced mesh for the markers.
function jettyMarkings(level, ia, ib) {
  const tr = level.track, road = level.road, ds = tr.ds, q = {}, pos = [], col = [], idx = [], Y = new THREE.Color(0xe8c860).convertSRGBToLinear();
  const strip = (tOf, w) => {
    const base = pos.length / 3;
    for (let i = ia; i <= ib; i++) for (const e of [-w / 2, w / 2]) { const t = tOf(i) + e; road.pt(i, t, 0.012, q); pos.push(q.x, q.y, q.z); const k = 0.86 + 0.14 * Math.sin(i * 1.7 + t * 9.1); col.push(Y.r * k, Y.g * k, Y.b * k); }
    for (let i = 0; i < ib - ia; i++) { const a = base + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  };
  strip(() => -0.14, 0.11); strip(() => 0.14, 0.11);                                     // double yellow centre
  strip((i) => -(road.rw[i] - 0.32), 0.13); strip((i) => road.rw[i] - 0.32, 0.13);          // edge lines
  // [isl4] wound to face up (they faced down: drawn double-sided, the lit side was the underside, so the paint showed dark
  // brown-red with only the road shader's own yellow line peeking out at its edges)
  { const P = pos, f = (a, b, c) => { const ux = P[b * 3] - P[a * 3], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vz = P[c * 3 + 2] - P[a * 3 + 2]; return uz * vx - ux * vz; };
    for (let k = 0; k < idx.length; k += 3) if (f(idx[k], idx[k + 1], idx[k + 2]) < 0) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const me = new THREE.Mesh(g, m); me.name = 'gapB:jetty-lines'; me.receiveShadow = true; level.root.add(me);
  // raised pavement markers between the centre lines, one every 12 m
  const rpm = []; for (let i = ia + 3; i < ib - 2; i += Math.round(12 / ds)) { road.pt(i, 0, 0.012, q); rpm.push([q.x, q.y + 0.012, q.z, tr.head[i]]); }
  if (rpm.length) {
    const rg = new THREE.BoxGeometry(0.1, 0.022, 0.1), rm = new THREE.MeshStandardMaterial({ color: 0xf0c020, roughness: 0.3, emissive: new THREE.Color(0x3a2a00), emissiveIntensity: 0.4 });
    const im = new THREE.InstancedMesh(rg, rm, rpm.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), UPv = new THREE.Vector3(0, 1, 0);
    rpm.forEach((r, k) => { M.compose(V.set(r[0], r[1], r[2]), Q.setFromAxisAngle(UPv, r[3]), S); im.setMatrixAt(k, M); });
    im.name = 'gapB:jetty-rpm'; im.castShadow = false; im.receiveShadow = true; level.root.add(im);
  }
  return { lines: 4, markers: rpm.length };
}

// ---------------------------------------------------------------- [isl3] the climb is an engineered road
// A cast concrete V-gutter runs along the uphill side of the climb wherever the road is benched into the slope (the cut
// bank higher than the road), with a raised lip the guardrail posts stand on; the cut banks above it are shotcreted
// (terrain.js). Drawn only: the car's ground there is the road's own shoulder.
async function climbGutters(level, A) {
  const tr = level.track, road = level.road, T = level.terrain, V = T && T.volcano && T.volcano.climb; if (!V || !road) return 0;
  const ds = tr.ds, i0 = road.loop ? road.ia : 0, i1 = road.loop ? road.ib : road.n - 1, q = {};
  const PROF = [[0.07, -0.01], [0.14, -0.05], [0.36, -0.2], [0.5, -0.22], [0.78, -0.04], [0.86, 0.06], [1.08, 0.06], [1.14, -0.35]];
  const g = { p: [], u: [], i: [] }; let runs = 0;
  for (const sd of [-1, 1]) {
    let run = [];
    const flush = () => {
      if (run.length > 6) {
        const m = PROF.length, base = g.p.length / 3;
        for (const i of run) { let acc = 0; PROF.forEach((c, k) => { if (k) acc += Math.hypot(c[0] - PROF[k - 1][0], c[1] - PROF[k - 1][1]); road.pt(i, sd * (road.rw[i] + c[0]), 0, q); g.p.push(q.x, tr.py[i] + road.lift[i] - sd * (road.rw[i] + c[0]) * Math.tan(road.bank[i]) + c[1], q.z); g.u.push(i * ds / 2.4, acc / 2.4); }); }
        for (let a = 0; a < run.length - 1; a++) for (let k = 0; k < m - 1; k++) { const v = base + a * m + k, w = v + m; if (sd > 0) g.i.push(v, v + 1, w, v + 1, w + 1, w); else g.i.push(v, w, v + 1, v + 1, w, w + 1); }
        runs++;
      }
      run = [];
    };
    for (let i = i0; i <= i1; i++) {
      const s = i * ds, y = tr.py[i]; road.pt(i, sd * (road.rw[i] + 3.5), 0, q);
      const onClimb = y > V.y + 2 && (tr.px[i] - V.x) ** 2 + (tr.pz[i] - V.z) ** 2 < V.r * V.r && !(sd < 0 && tr.val('dropL', s) > 1) && !(sd > 0 && tr.val('dropR', s) > 1);
      const o = {}; road.pt(i, -sd * (road.rw[i] + 6), 0, o); road.pt(i, sd * (road.rw[i] + 6), 0, q);
      const up = T.height(q.x, q.z) > T.height(o.x, o.z) + 0.3; road.pt(i, sd * (road.rw[i] + 2.2), 0, q);   // the uphill side, where the run-off goes
      if (onClimb && up && T.height(q.x, q.z) > y - 0.5 && !(road.railOpen && road.railOpen[sd < 0 ? 0 : 1][i])) run.push(i); else flush();
    }
    flush();
  }
  if (!g.i.length) return 0;
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); bg.setIndex(g.i); bg.computeVertexNormals(); bg.setAttribute('uv1', bg.attributes.uv);
  let mat; try { mat = await A.texMaterial('concrete', { repeat: 1, color: new THREE.Color(0.78, 0.76, 0.72) }); } catch (e) { mat = new THREE.MeshStandardMaterial({ color: 0x8a8782, roughness: 0.9 }); }
  mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -1;
  const me = new THREE.Mesh(bg, mat); me.receiveShadow = true; me.castShadow = false; me.name = 'isl3:gutters'; level.root.add(me);
  return runs;
}

// ---------------------------------------------------------------- [isl3] the Lava Canyon
// The road cut through a young aa flow (track tag 'canyon'; the terrain's w / rim / run channels raise the cut faces and
// the ground shader paints the flow, terrain.js uGH). Here: aa rubble fallen along the foot of both faces (kept clear of
// the road edge by fitRocks), slabs of the scanned flow on the rims, scan rock faces standing against the cut, sword
// ferns (the first plants on new lava) in the cracks, and a couple of vents steaming at the foot.
async function dressCanyon(level, A, P, ground) {
  const tr = level.track, cg = (tr.tags || []).filter((g) => g.tag === 'canyon'); if (!cg.length) return null;
  const s0 = Math.min(...cg.map((g) => g.s0)) - 6, s1 = Math.max(...cg.map((g) => g.s1)) + 6;
  const rub = [[], []], faces = [], faces2 = [], top = [], slabs = [], ferns = [[], []], vents = [];
  for (let s = s0, n = 0; s < s1; s += 2.0, n++) for (const side of [-1, 1]) {
    const w = tr.val('w', s), h = tr.heading(s), yR = tr.y(s);
    if (hash(n * 3.1 + side) < 0.62) {                                             // rubble at the foot of the face
      const t = side * (w - 0.3 + hash(n * 5.7 + side) * 1.8), p = P(s + hash(n + side) * 2, t), y = ground(p.x, p.z, p.y), sc = 0.35 + Math.pow(hash(n * 7.3 + side), 1.8) * 1.0;
      rub[hash(n * 2.9 + side) < 0.22 ? 0 : 1].push([p.x, y - 0.3 * sc, p.z, hash(n * 9.1 + side) * 6.28, sc, null, s]);
    }
    if (n % 2 === 0) {                                                              // the cut face itself: big scanned blocks set along the foot of the terrain
      const t = side * (w + 2.0 + hash(n * 4.4 + side) * 0.8), p = P(s + hash(n * 2.7 + side), t);   // wall, long side along the road, so the face reads as jointed rock
      const big = hash(n * 3.9 + side) < 0.6, yaw = h - Math.PI / 2 + (hash(n * 5.1 + side) < 0.5 ? Math.PI : 0) + (hash(n * 8.8 + side) - 0.5) * 0.7;
      (big ? faces : faces2).push([p.x, yR - 0.6 + hash(n * 1.1 + side) * 0.9, p.z, yaw, big ? 2.2 + hash(n * 6.6 + side) * 0.8 : 2.4 + hash(n * 6.6 + side) * 0.9, null, s]);
    }
    if (hash(n * 9.3 + side) < 0.5) {                                              // aa clinker strewn over the flow on top of the cut
      const t = side * (w + 4 + Math.pow(hash(n * 2.3 + side), 1.3) * 34), p = P(s + hash(n * 7.1 + side) * 2, t), y = ground(p.x, p.z, p.y);
      if (y > yR + 3) top.push([p.x, y - 0.35, p.z, hash(n * 3.7 + side) * 6.28, 0.45 + Math.pow(hash(n * 4.9 + side), 2) * 1.1, null, s]);
    }
    if (hash(n * 6.1 + side) < 0.22) {                                             // ferns in the cracks, low on the faces and at the foot
      const t = side * (w + 0.6 + hash(n * 3.3 + side) * 4), p = P(s + hash(n * 1.3) * 2, t), y = ground(p.x, p.z, p.y);
      if (y < yR + 6) ferns[hash(n * 1.9 + side) < 0.5 ? 0 : 1].push([p.x, y - 0.05, p.z, hash(n * 4.9 + side) * 6.28, 1.6 + hash(n * 2.2 + side) * 1.8, null, s]);
    }
  }
  for (const f of [0.22, 0.58, 0.83]) { const s = s0 + (s1 - s0) * f, side = f < 0.5 ? 1 : -1, p = P(s, side * (tr.val('w', s) + 1.2)); vents.push([p.x, ground(p.x, p.z, p.y) + 0.2, p.z, 1.6, 9]); }
  steam(level, vents, { per: 4, speed: 0.1, alpha: 0.26, drift: 0.8 });
  const cut = [];
  const nR = (await instProp(level, A, 'lava_aa', await fitRocks(level, A, 'lava_aa', rub[0], { margin: 1.1, sinkMax: 0.5 }), { chunk: 200, far: 420, lodDist: 70 }))
    + (await instProp(level, A, 'lavarock_hd', await fitRocks(level, A, 'lavarock_hd', rub[1].map((c) => (c[4] *= 0.75, c)), { margin: 1.1, sinkMax: 0.5 }), { chunk: 200, far: 420, lod: 'lavarock_hd_lod', lodDist: 70 }));   // [isl4] HD scan
  const nF = (await instProp(level, A, 'lavarock_hd', await fitRocks(level, A, 'lavarock_hd', faces.map((c) => (c[4] *= 1.45, c)), { margin: 1.7, sinkMax: 0.6, settle: { sink: 0.12, wall: 3 } }), { chunk: 200, far: 650, lod: 'lavarock_hd_lod', lodDist: 90 }))   // [isl4] the HD vesicular scan as the face blocks; the big blocks stand clear of the paved edge + 1.7 m at any height (no block leaning out over the road)
    + (await instProp(level, A, 'lava_aa2', await fitRocks(level, A, 'lava_aa2', faces2, { margin: 1.7, sinkMax: 0.6, settle: { sink: 0.12, wall: 3 } }), { chunk: 200, far: 650, lod: 'lava_aa2_lod', lodDist: 90 }));   // [isl4] HD aa scan
  const flat = (c) => { const r = 1.2 + c[4] * 0.8, y0 = ground(c[0], c[2], c[1]); let m = 0; for (let a = 0; a < 6; a++) m = Math.max(m, Math.abs(ground(c[0] + Math.cos(a) * r, c[2] + Math.sin(a) * r, y0) - y0)); return m < r * 0.45; };
  const nS = await instProp(level, A, 'lavarock_hd', settleRocks(level, await propVerts(A, 'lavarock_hd'), top.filter(flat).map((c) => (c[4] *= 0.7, c))), { chunk: 220, far: 380, lod: 'lavarock_hd_lod', lodDist: 50 });   // [isl4] HD scan, its far version past 50 m   // [gapB] grounded   // the light scan (900 triangles): hundreds of them on the rims; [isl4] only where the rim is flat enough to hold one (none perched on the lip of the cut, hanging over the road)
  const nCut = await cutSlabs(level, A, 'lavaflow_lod', cut);
  const nFe = (await instProp(level, A, 'fern', ferns[0], { chunk: 150, far: 220, cast: false })) + (await instProp(level, A, 'fern_b', ferns[1], { chunk: 150, far: 220, cast: false }));
  return { from: Math.round(s0 - level.road.sLine), to: Math.round(s1 - level.road.sLine), rubble: nR, faces: nF, clinker: nS, cut: nCut, ferns: nFe, vents: vents.length };
}

// ---------------------------------------------------------------- [isl3] the islands on the horizon
// [isl4] Real silhouettes, not cards: each is a polar mesh whose coastline wanders (periodic noise round the bearing), with
// coves cut in and headlands thrown out. Beaches shelve gently through the waterline; on the headlands the land ends in a
// cliff on a rocky point. Inland: a volcanic cone with gullies, a long eroded ridge, a low wooded island with a knoll or a
// sea stack, all with their own relief noise. Coloured by height, slope and coast kind (wet sand, pale or black sand,
// jungle, scrub, bare rock), shaded with a little world-space breakup, a band of surf and wet sand at the waterline.
// Nothing under the sea is drawn (discard below the waterline, so the sea and the shore can never fight over depth at 5 km)
// and what is above it is pulled a few depth steps toward the camera (polygonOffset), so the beach line is stable.
function distantIslands(level, seaY) {
  const V = level.terrain && level.terrain.volcano, cx = V ? V.x : 0, cz = V ? V.z : 0, T = level.terrain;
  const KINDS = [
    { az: 0.35, d: 4600, R: 1500, H: 620, kind: 'cone', sd: 1 }, { az: 1.55, d: 6200, R: 2600, H: 380, kind: 'ridge', stretch: 2.4, yaw: 0.6, sd: 2 },
    { az: 2.6, d: 4300, R: 700, H: 90, kind: 'low', sd: 3 }, { az: 3.6, d: 5800, R: 1900, H: 820, kind: 'cone', sd: 4 },
    { az: 4.7, d: 5600, R: 1200, H: 260, kind: 'ridge', stretch: 2.0, yaw: -0.4, sd: 5 }, { az: 5.6, d: 7000, R: 2300, H: 520, kind: 'ridge', stretch: 1.6, yaw: 1.2, sd: 6 },
    { az: 2.15, d: 2900, R: 160, H: 46, kind: 'stack', sd: 7 }, { az: 5.05, d: 3300, R: 240, H: 70, kind: 'stack', sd: 8 },   // rocky islets nearer in
  ];
  const fr = (x) => x - Math.floor(x), hs = (k) => fr(Math.sin(k * 127.1 + 311.7) * 43758.5453);
  // periodic noise round the bearing (no seam at 2 pi): a sum of harmonics with random phases, amplitude ~ 1/m
  const ring = (ang, sd, m0, m1, p = 1.15) => { let a = 0, w = 0; for (let m = m0; m <= m1; m++) { const amp = 1 / Math.pow(m, p); a += amp * Math.sin(ang * m + hs(sd * 17 + m) * 6.283); w += amp; } return a / w; };
  const nz2 = (x, z, sd) => { let a = 0, amp = 1, w = 0, f = 1; for (let o = 0; o < 3; o++) { a += amp * Math.sin(x * f * 1.7 + sd + Math.sin(z * f * 1.3 + o * 1.9)) * Math.cos(z * f * 1.9 - sd * 0.7 + Math.cos(x * f * 1.1 + o)); w += amp; amp *= 0.5; f *= 2.03; } return a / w; };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, envMapIntensity: 0.25, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  const U = { uSea: { value: seaY }, uT: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vFW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vFW; uniform float uSea, uT;\nfloat fh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat fn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }\n' + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (vFW.y < uSea - 0.02) discard;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float n1 = fn(vFW.xz / 60.0), n2 = fn(vFW.xz / 14.0 + 3.1), n3 = fn(vFW.xz / 260.0 + 7.7);
          diffuseColor.rgb *= 0.7 + 0.45 * n1 + 0.2 * (n2 - 0.5) + 0.3 * (n3 - 0.5);                      // canopy and rock breakup: clumps of forest, clearings, scree
          float y = vFW.y - uSea, sw = 0.25 * sin(uT * 0.7 + vFW.x * 0.013 + vFW.z * 0.011) + 0.12 * sin(uT * 1.3 + vFW.z * 0.03);
          float wet = 1.0 - smoothstep(0.3, 2.2 + n2, y - sw);
          diffuseColor.rgb *= mix(1.0, 0.62, wet);                                                       // wet sand and rock at the waterline
          float foam = (1.0 - smoothstep(0.0, 0.35 + 0.3 * n2, y - sw * 0.6)) * smoothstep(0.45, 0.75, fn(vFW.xz / 45.0) * 0.6 + fn(vFW.xz / 6.0 + uT * 0.1) * 0.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.84, 0.84), foam * 0.6); }`);
  };
  const grp = new THREE.Group(); grp.name = 'isl3:far-islands';
  const C = new THREE.Color(), SAND = new THREE.Color(0.66, 0.6, 0.49), BLACK = new THREE.Color(0.17, 0.16, 0.15), WET = new THREE.Color(0.36, 0.32, 0.26),
    JUNGLE = new THREE.Color(0.08, 0.25, 0.06), JUNGLE2 = new THREE.Color(0.15, 0.34, 0.08), SCRUB = new THREE.Color(0.36, 0.37, 0.2), ROCK = new THREE.Color(0.3, 0.27, 0.24), CLIFF = new THREE.Color(0.24, 0.21, 0.19);
  let made = 0;
  KINDS.forEach((I, k) => {
    const ox = cx + Math.cos(I.az) * I.d, oz = cz + Math.sin(I.az) * I.d;
    if (T && ox > T.ox && ox < T.ox + T.sx && oz > T.oz && oz < T.oz + T.sz && T.height(ox, oz) > seaY - 4) return;   // never on top of the main island's own ground (outside the baked field it is open sea)
    const SEG = I.R > 1000 ? 260 : 140, US = [], sd = I.sd * 13.7;
    for (let j = 0; j <= 30; j++) US.push(0.82 * Math.pow(j / 30, 0.8)); for (let j = 1; j <= 22; j++) US.push(0.82 + 0.26 * j / 22);   // rings: dense across the shore
    const RING = US.length, pos = [], col = [], idx = [], hgt = [];
    // the coast: wandering radius, coves and headlands; hf = how much of a headland (cliff and rocky point) this bearing is
    const coast = [], head = [];
    for (let a = 0; a < SEG; a++) {
      const ang = a / SEG * Math.PI * 2; let r = 1 + 0.2 * ring(ang, sd, 1, 4) + 0.08 * ring(ang, sd + 5, 5, 16, 0.9), h = 0;
      const nC = I.kind === 'stack' ? 1 : 3 + (I.sd % 3), nH = I.kind === 'stack' ? 2 : 3 + ((I.sd + 1) % 3);
      for (let c = 0; c < nC; c++) { const a0 = hs(sd + c * 3.3) * 6.283, w = 0.1 + 0.12 * hs(sd + c * 5.1), dd = Math.atan2(Math.sin(ang - a0), Math.cos(ang - a0)); r -= (0.16 + 0.14 * hs(sd + c)) * Math.exp(-((dd / w) ** 2)); }   // coves
      for (let c = 0; c < nH; c++) { const a0 = hs(sd + 40 + c * 2.7) * 6.283, w = 0.05 + 0.07 * hs(sd + 50 + c), dd = Math.atan2(Math.sin(ang - a0), Math.cos(ang - a0)), e = Math.exp(-((dd / w) ** 2)); r += (0.1 + 0.12 * hs(sd + 60 + c)) * e; h = Math.max(h, e); }   // headlands
      coast.push(Math.max(0.45, r)); head.push(Math.min(1, h * 1.3 + Math.max(0, ring(ang, sd + 9, 2, 9)) * 0.6 + (I.kind === 'stack' ? 0.7 : 0)));
    }
    for (let r = 0; r < RING; r++) for (let a = 0; a < SEG; a++) {
      const u = US[r], ang = a / SEG * Math.PI * 2, rc = coast[a], hf = head[a];
      let x = Math.cos(ang) * u * I.R * rc, z = Math.sin(ang) * u * I.R * rc; if (I.stretch) x *= I.stretch;
      const n = nz2(x * 0.0011, z * 0.0011, sd), nf = nz2(x * 0.0024, z * 0.0024, sd + 2), ua = Math.sqrt(u * u + 0.012);   // ua: no cusp at the summit
      let inl;
      if (I.kind === 'cone') { inl = Math.pow(Math.max(0, 1 - ua), 1.55) * (1 + 0.22 * n * Math.min(1, u * 4)) * (1 - 0.1 * Math.pow(Math.abs(Math.sin(ang * 7 + sd + n * 2)), 3) * Math.min(1, u * 3)); }   // an old cone: eroded, rounded at the top
      else if (I.kind === 'ridge') inl = Math.pow(Math.max(0, 1 - ua), 1.0) * (0.72 + 0.45 * n) * (1 - 0.3 * Math.abs(Math.sin(ang * 3 + I.sd))) * (0.85 + 0.15 * nf);
      else if (I.kind === 'low') inl = (0.18 + 0.1 * n) * Math.min(1, (1 - u) * 6) + Math.max(0, 0.32 - u) * 2.2 * (1 + 0.3 * nf);
      else inl = (0.55 + 0.35 * n + 0.2 * nf) * Math.min(1, (1 - u) * 5);   // stack: a steep rocky block
      inl = Math.max(0, inl) * I.H;
      const t = (1 - u) / 0.09;                                                   // 0 at the waterline, 1 a little way inland
      const beach = u <= 1 ? 4.5 * Math.pow(Math.min(t, 1.4), 1.25) : -9 * (u - 1) / 0.08;   // a shelving beach through the waterline
      const cliffH = Math.min(inl * 0.6 + 6, 26 + 30 * hf) * (0.7 + 0.3 * (nf * 0.5 + 0.5));
      const cliff = u <= 1 ? cliffH * Math.min(1, Math.max(0, t * 3.2)) + (t < 0.08 ? -2 : 0) : -12 * (u - 1) / 0.05;   // cliffs drop into deep water off the points
      const coastH = beach + (cliff - beach) * hf, w = Math.min(1, Math.max(0, (t - 0.7) / 1.6));
      const h = coastH * (1 - w) + Math.max(inl, coastH) * w;
      const yaw = I.yaw || 0, wx = x * Math.cos(yaw) - z * Math.sin(yaw), wz = x * Math.sin(yaw) + z * Math.cos(yaw);
      pos.push(wx, seaY + h, wz); hgt.push(h);
      // colour: coast kind, height, slope (from the profile) and breakup
      const hh = h / I.H, black = I.sd % 3 === 0 ? 1 : 0;
      if (h < 0.7) C.copy(WET);
      else if (h < 5.5 && hf < 0.45) C.copy(black ? BLACK : SAND).lerp(JUNGLE2, Math.max(0, (h - 3.5) / 2));
      else if (hf > 0.5 && h < cliffH + 4 && t < 2.2) C.copy(CLIFF).lerp(ROCK, nf * 0.5 + 0.5);
      else C.copy(JUNGLE).lerp(JUNGLE2, 0.5 + 0.5 * nf).lerp(SCRUB, Math.min(1, Math.max(0, hh * 1.4 - 0.25 + 0.25 * n))).lerp(ROCK, Math.min(1, Math.max(0, (hh - 0.62) * 2.4 + (I.kind === 'stack' ? 0.5 : 0))));
      col.push(C.r, C.g, C.b);
    }
    for (let r = 0; r < RING - 1; r++) for (let a = 0; a < SEG; a++) {
      const i0 = r * SEG + a, i1 = r * SEG + (a + 1) % SEG, j0 = i0 + SEG, j1 = i1 + SEG;
      if (hgt[i0] < -0.5 && hgt[i1] < -0.5 && hgt[j0] < -0.5 && hgt[j1] < -0.5) continue;   // wholly under the sea: never seen
      idx.push(i0, i1, j0, i1, j1, j0);   // [isl4] wound counter-clockwise seen from above (the old islands were inside out: lit from within, flaps of back faces)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    { const N = g.attributes.normal.array; let ax = 0, ay = 0, az = 0; for (let a = 0; a < SEG; a++) { ax += N[a * 3]; ay += N[a * 3 + 1]; az += N[a * 3 + 2]; } const l = Math.hypot(ax, ay, az) || 1; for (let a = 0; a < SEG; a++) { N[a * 3] = ax / l; N[a * 3 + 1] = ay / l; N[a * 3 + 2] = az / l; } }   // the summit: one point, one normal (no lit flap fanning out of it)
    const m = new THREE.Mesh(g, mat); m.position.set(ox, 0, oz); m.castShadow = false; m.receiveShadow = false; m.name = 'isl3:far-' + I.kind;
    grp.add(m); made++;
  });
  level.updaters.push((dt, t) => { U.uT.value = t || 0; });
  level.root.add(grp); level.farPlane = Math.max(level.farPlane || 0, 12000);
  return made;
}

// ---------------------------------------------------------------- [isl3] boats on the sea
// A wooden fishing trawler working off the north shore and a motor yacht at anchor off the jetty (the user's Southline
// library models), each riding the swell: a slow heave, pitch and roll from three out-of-phase waves.
let GLASS = null;
async function boats(level, A, seaY) {
  const tr = level.track, T = level.terrain; if (!T) return 0;
  const want = [{ name: 'boat_trawler', at: 0.93, off: 420, scale: 1.0, draft: 2.2 }, { name: 'boat_yacht', at: 0.17, off: 640, scale: 0.62, draft: 3.0 }, { name: 'boat_trawler', at: 0.36, off: 900, scale: 0.92, draft: 2.2 },
    { name: 'boat_fishing', at: 0.64, off: 520, scale: 1.0, draft: 1.3 }, { name: 'boat_fishing', at: 0.06, off: 1150, scale: 1.0, draft: 1.3 }];   // [gapB] two small fishing boats working offshore
  const live = [];
  for (const [k, b] of want.entries()) {
    const p = await A.loadProp(b.name).catch(() => null); if (!p) continue;
    // a spot out to sea (the sea is on the left of the lap) with deep water under the whole hull
    let spot = null; const L = tr.s1 - tr.s0;
    for (let j = 0; j < 30 && !spot; j++) {
      const s = tr.s0 + L * ((b.at + j * 0.013) % 1), h = tr.heading(s), d = b.off + j * 25, x = tr.x(s) + Math.cos(h) * d, z = tr.z(s) - Math.sin(h) * d;
      if (tr.project(x, z, -1, _pq2).d < b.off * 0.8) continue;
      let deep = true; for (let a = 0; a < 8 && deep; a++) { const r = 14 * b.scale; if (T.height(x + Math.cos(a) * r, z + Math.sin(a) * r) > seaY - 3) deep = false; }
      if (deep) spot = { x, z, yaw: h + (k === 1 ? 0.9 : -0.4) };
    }
    if (!spot) continue;
    const m = p.scene.clone(); m.scale.setScalar(b.scale);
    m.traverse((o) => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true;
      if (/glass/i.test(o.material.name || '')) o.material = GLASS || (GLASS = new THREE.MeshStandardMaterial({ name: 'isl3:boatglass', color: 0x1c2228, roughness: 0.08, metalness: 0.2, envMapIntensity: 1.2 })); });   // cabin windows: dark glass reflecting the sky
    m.position.set(spot.x, seaY - b.draft * b.scale, spot.z); m.rotation.y = spot.yaw; m.name = 'isl3:' + b.name; level.root.add(m);
    live.push({ m, y0: m.position.y, yaw: spot.yaw, ph: k * 2.1 + 0.4, sc: b.scale });
  }
  level.updaters.push((dt, t) => {
    t = t || 0;
    for (const b of live) {
      const a = t + b.ph, amp = 1 / Math.sqrt(b.sc);
      b.m.position.y = b.y0 + (0.16 * Math.sin(a * 0.62) + 0.07 * Math.sin(a * 1.31 + 1.7)) * amp;
      b.m.rotation.set(0.022 * Math.sin(a * 0.55 + 0.6) * amp, b.yaw + 0.01 * Math.sin(a * 0.13), 0.035 * Math.sin(a * 0.71 + 2.2) * amp + 0.012 * Math.sin(a * 1.7));
    }
  });
  return live.length;
}

export async function dressIsland(level, A) {
  REC = level.islandProps = [];   // [isl3] every placed prop list, for dev/island_check.js
  const { tr, P, E, other, ground } = frame(level), a = tr.s0, b = tr.s1, sea = -1;   // the sea is on the left of a clockwise lap
  const seaY = level.def.biome.sea ? level.def.biome.sea.level : 0.9;
  const Vc = level.terrain && level.terrain.volcano && level.terrain.volcano.climb;
  const cinder = (x, z) => !!Vc && (x - Vc.x) ** 2 + (z - Vc.z) ** 2 < (Vc.r * 0.85) ** 2 && ground(x, z, 0) > Vc.y + 2;   // [isl2] the climb's bare ground
  const shelves = [], boulders = [];
  // walk out from the rail toward the sea until the ground meets the water: that is where the surf breaks on the rocks
  const shoreAt = (s) => { for (let t = E(s) + 3; t < E(s) + 120; t += 1.5) { const p = P(s, sea * t); if (ground(p.x, p.z, p.y) < seaY + 0.35) return { t, p }; } return null; };
  for (let s = a, n = 0; s < b; s += 6, n++) {
    if (tr.val('dropL', s) < 1 || islandAvoid(level, tr.x(s), tr.z(s))) continue;   // [isl2] not round the jetty
    const sh = shoreAt(s + hash(n * 2.3) * 6); if (!sh) continue;
    const rocky = tr.val('cliffW', s) < 22;                                     // lava cliffs: shelves and piles of blocks; beaches: the odd boulder
    if (rocky && hash(n * 4.1) < 0.24) {
      const p = P(s, sea * (sh.t + 1 + hash(n * 6.7) * 6)); if (!other(p.x, p.z, sh.t)) shelves.push([p.x, seaY - 1.1 - hash(n) * 0.6, p.z, hash(n * 9.1) * 6.28, 0.16 + hash(n * 3.7) * 0.18, null, s]);
    }
    const k = rocky ? 2 : hash(n * 5.9) < 0.3 ? 1 : 0;   // [isl2] two blocks per station (was three): the lap has far more cliff now
    for (let j = 0; j < k; j++) {
      const t = sh.t + (hash(n * 7.3 + j) - 0.45) * 9, p = P(s + (hash(n + j * 3) - 0.5) * 6, sea * t); if (other(p.x, p.z, t)) continue;
      const y = ground(p.x, p.z, p.y), sc = 0.5 + Math.pow(hash(n * 11 + j), 2) * 2.2;
      boulders.push([p.x, Math.min(y, seaY + 0.6) - 0.35 * sc, p.z, hash(n * 13 + j) * 6.28, sc, null, s, j % 3]);
    }
  }
  // lava fields: slabs of a scanned pahoehoe flow and loose blocks of vesicular lava on the land side, thickest along the
  // Lava Field esses (where noise says so elsewhere)
  const flows = [];
  for (let s = a, n = 0; s < b; s += 11, n++) {
    const field = Math.max(Math.sin(s * 0.0042 + 1.1), 0) ** 3;
    if (hash(n * 3.9 + 1) > 0.08 + 0.5 * field) continue;
    const t = -sea * (E(s) + 5 + Math.pow(hash(n * 2.1), 1.4) * 70), p = P(s, t); if (other(p.x, p.z, t, 6) || islandAvoid(level, p.x, p.z)) continue;
    const y = ground(p.x, p.z, p.y);
    if (hash(n * 8.3) < 0.55) flows.push([p.x, y - 1.05, p.z, hash(n * 5.1) * 6.28, 0.7 + hash(n * 6.1) * 0.6, null, s]);
    else boulders.push([p.x, y - 0.4, p.z, hash(n * 9.7) * 6.28, 0.6 + hash(n * 4.4) * 1.4, null, s, 0]);
  }
  // [isl3] the Lava Field esses run through the flow: slabs laid right up to the road on the land side are cut back to a
  // clean face beyond the guardrail (cutSlabs), the flow carrying on behind it
  const roadCut = [];
  for (let rel = 330, n = 0; rel < 760; rel += 13 + hash(n * 1.7) * 9, n++) {
    const s = level.road.sLine + rel, t = -sea * (E(s) + 1.2 + hash(n * 3.3) * 4), p = P(s, t); if (other(p.x, p.z, t, 6) || islandAvoid(level, p.x, p.z)) continue;
    roadCut.push([p.x, ground(p.x, p.z, p.y) - 0.55 - hash(n * 4.1) * 0.3, p.z, hash(n * 5.9) * 6.28, 0.7 + hash(n * 6.3) * 0.45, null, s]);
  }
  const nRoadCut = await cutSlabs(level, A, 'lavaflow_lod', roadCut);
  const n1 = await instProp(level, A, 'basalt_shore_hd', await fitRocks(level, A, 'basalt_shore_hd', shelves, { sinkMax: 1 }), { chunk: 300, far: 900, lod: 'basalt_shore', lodDist: 160 });   // [isl4] the 24k-triangle shelf near, the 5k one far
  const cuts = [];
  const offCrack = (c) => !(level.road.holes && level.road.holes.some((h) => { const w = tr.wrap(tr.project(c[0], c[2], -1, _pq2).s); return w > h.s0 - 10 * (c[4] || 1) - 4 && w < h.s1 + 10 * (c[4] || 1) + 4; }));   // [isl4] no flow slab over the fissure
  const n3 = await instProp(level, A, 'lavaflow', await fitRocks(level, A, 'lavaflow', flows.filter(offCrack), { sinkMax: 0.3, cut: cuts }), { chunk: 300, far: 700, lod: 'lavaflow_lod', lodDist: 140 });
  const nCut = await cutSlabs(level, A, 'lavaflow_lod', cuts);
  const byKind = [[], [], []]; for (const r of boulders) byKind[r[7]].push(r);
  let n2 = 0; for (let k = 0; k < 3; k++) { const nm = ['lava_aa', 'lavarock_hd', 'lava_aa2'][k]; n2 += await instProp(level, A, nm, await fitRocks(level, A, nm, byKind[k]), { chunk: 260, far: 520, lodDist: k ? 70 : 90, ...(k ? { lod: nm + '_lod' } : {}) }); }   // [isl4] HD scans
  // [assets] fan palms (California / Mexican, the user's HD palms) planted along the road on the land side, as round a Hawaiian
  // town or resort drive: pairs and short rows every ~130 m. Coconut palms stay on the beaches (the nature planting).
  const fans = [[], [], []], FAN = ['palm_mex_tall', 'palm_cal', 'palm_mex'];
  for (let s = a + 60, n = 0; s < b - 60; s += 110 + hash(n * 2.9) * 70, n++) {
    if (hash(n * 1.7 + 3) < 0.3) continue;
    const k = 2 + Math.floor(hash(n * 4.3) * 3), kind = Math.floor(hash(n * 6.1) * 3);
    for (let j = 0; j < k; j++) {
      const ss = s + j * (9 + hash(n + j) * 3), t = -sea * (E(ss) + 4 + hash(n * 3 + j) * 3), p = P(ss, t); if (other(p.x, p.z, t, 6) || islandAvoid(level, p.x, p.z)) continue;
      const y = ground(p.x, p.z, p.y); if (Math.abs(y - p.y) > 2.5) continue;   // level ground beside the road only
      fans[kind].push([p.x, y - 0.25, p.z, hash(n * 9 + j) * 6.28, (kind === 0 ? 0.78 : 0.9) + hash(n * 7 + j) * 0.25, null, ss]);
    }
  }
  let nF = 0; for (let k = 0; k < 3; k++) nF += await instProp(level, A, FAN[k], fans[k], { chunk: 300, far: 1500, lod: FAN[k] + '_lod', lodDist: 320 });
  // [assets] a band of red flowering hibiscus along the guardrail on both sides (the mockup): crossed-card shrubs baked from the
  // library's HD hibiscus, in drifts with gaps, just behind the rail; only on ground level with the road (not over a drop)
  const flowers = [];
  for (let s = a + 4, n = 0; s < b - 4; s += 1.0, n++) for (const side of [-1, 1]) for (let row = 0; row < 2; row++) {
    const drift = Math.sin(s * 0.021 + side * 1.7 + Math.sin(s * 0.0063) * 2.5) * 0.5 + 0.5;
    if (hash(n * 3.31 + side + row * 0.71) > (row ? 0.25 + 0.55 * drift : 0.55 + 0.45 * drift)) continue;
    const sc = 0.85 + hash(n * 13.1 + side + row) * 0.7 + row * 0.25, ss = s + (hash(n * 5.7 + side) - 0.5) * 1.4, t = side * (E(ss) + 0.35 + 0.92 * sc + row * 1.6 + Math.pow(hash(n * 7.9 + side + row), 1.6) * (row ? 3.5 : 1.4)), p = P(ss, t);   // [isl4] the shrub's crown (0.92 m per unit of scale) clear of the rail
    if (other(p.x, p.z, t, 2) || cinder(p.x, p.z) || islandAvoid(level, p.x, p.z)) continue;   // [isl2] no hibiscus on the cinder, the jetty or the open edge
    const y = ground(p.x, p.z, p.y); if (y < p.y - 1.4 || y > p.y + 2.5) continue;
    flowers.push([p.x, y - 0.1, p.z, hash(n * 11.3 + side + row) * 6.28, sc, null, ss]);
  }
  const nFl = await instProp(level, A, 'flower_bush', flowers, { chunk: 160, far: 520, cast: false });
  // [isl2] the jetty, and on the climb: loose basalt and lava blocks on the cinder, vents steaming beside the hairpin
  let jetty = null; try { jetty = await buildJetty(level, A, seaY); } catch (e) { console.warn('[isl2] jetty', e); }
  const cl = [[], []], vents = [];
  if (Vc) for (let s = a, n = 0; s < b; s += 5, n++) {
    if (tr.y(s) < Vc.y + 3) continue;
    for (const side of [-1, 1]) {
      if (hash(n * 3.7 + side) > 0.45) continue;
      const t = side * (E(s) + 2 + Math.pow(hash(n * 5.3 + side), 1.3) * 26), p = P(s + hash(n + side) * 4, t);
      if (other(p.x, p.z, t, 4) || !cinder(p.x, p.z) || (side < 0 && tr.val('dropL', s) > 20)) continue;   // not over the cliff edge
      const y = ground(p.x, p.z, p.y), sc = 0.35 + Math.pow(hash(n * 7.9 + side), 2.2) * 1.6;
      cl[hash(n * 2.2 + side) < 0.6 ? 0 : 1].push([p.x, y - 0.3 * sc, p.z, hash(n * 9.1 + side) * 6.28, sc, null, s]);
    }
  }
  const hp = level.road && level.road.corners.filter((c) => c.angle > 2.6 && tr.py[c.apex] > (Vc ? Vc.y : 1e9)).map((c) => c.apex);   // the climb's hairpin
  for (const i of hp || []) for (let k = 0; k < 3; k++) {
    const s = i * tr.ds + (hash(k * 3.3) - 0.5) * 40, t = (hash(k * 1.9) < 0.5 ? -1 : 1) * (E(s) + 6 + hash(k * 4.1) * 16), p = P(s, t);
    if (other(p.x, p.z, t, 4)) continue; vents.push([p.x, ground(p.x, p.z, p.y) + 0.3, p.z, 3.2 + hash(k) * 2.5, 14 + hash(k * 7) * 10]);
  }
  steam(level, vents, { per: 4, speed: 0.12, alpha: 0.32, drift: 0.6 });
  const nC = (await instProp(level, A, 'lavarock_hd', await fitRocks(level, A, 'lavarock_hd', cl[0]), { chunk: 200, far: 600, lod: 'lavarock_hd_lod', lodDist: 70 })) + (await instProp(level, A, 'lava_aa2', await fitRocks(level, A, 'lava_aa2', cl[1]), { chunk: 200, far: 600, lod: 'lava_aa2_lod', lodDist: 70 }));   // [isl4] HD scans   // the light scans (900 triangles), not the 6k lava block
  let canyon = null; try { canyon = await dressCanyon(level, A, P, ground); } catch (e) { console.warn('[isl3] canyon', e); }
  let gutters = 0; try { gutters = await climbGutters(level, A); } catch (e) { console.warn('[isl3] gutters', e); }
  let fissure = null; try { fissure = dressJump(level); } catch (e) { console.warn('[isl4] fissure', e); }
  let trestle = null; try { trestle = await dressTrestle(level, A, seaY); } catch (e) { console.warn('[isl4] trestle', e); }
  let overpass = null; try { overpass = await buildOverpasses(level, A); } catch (e) { console.warn('[isl5] overpass', e); }
  let farIslands = 0, nBoats = 0; try { farIslands = distantIslands(level, seaY); farIslands += farIslandCards(level, seaY); nBoats = await boats(level, A, seaY); } catch (e) { console.warn('[isl3] sea', e); }   // [gapB] + image cards further out (island_far.js)
  // steam from the crater: a broad slow column leaning downwind, a thinner wisp from the breach
  const V = level.terrain && level.terrain.volcano; let top = 0;
  if (V) { top = V.top; const c = V.crater || V; plume(level, c.x, level.terrain.height(c.x, c.z), c.z); }
  level.islandStats = { trestle, overpass, fissure, canyon, gutters, farIslands, boats: nBoats, flowers: nFl, fanPalms: nF, shelves: n1, boulders: n2, flows: n3, cutSlabs: nCut + nRoadCut, summit: Math.round(top - tr.py[Math.round(a / tr.ds)]), jetty, climbRocks: nC, vents: vents.length };
}

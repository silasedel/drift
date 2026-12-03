// VOLCANO ISLAND: a lap of a small tropical island. [td]
// The sea is the engine's flat sea sheet; the stratovolcano, the beaches and the lava cliffs are baked into the terrain
// (biome.volcano, GROUND.island). Palms, rainforest, scrub, ferns, turf and boulders come from the nature planting in
// dress.js (NATURE.island). This file adds what belongs to the shore and the summit: basalt shelves and boulders along the
// waterline, and the steam plume over the crater. [isl]
import * as THREE from 'three';
import { frame, hash, instProp, steam } from './dress_kit.js';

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


// ---------------------------------------------------------------- [isl2] what stays off the climb, the jetty and the open edge
// NATURE.island.avoid (dress.js): no trees, bushes or grass on the bare cinder round the climb (behind the road edge), nothing
// planted on or round the jetty, and no marker posts on the open cliff-top edge.
const _pq = {};
export function islandAvoid(level, x, z) {
  const tr = level.track; if (!tr || !tr.tags) return false;
  const C = level._islAv || (level._islAv = { bridge: tr.tags.filter((g) => g.tag === 'bridge'), rim: tr.tags.filter((g) => g.tag === 'rim') });
  const q = tr.project(x, z, -1, _pq), s = tr.wrap(q.s), rw = tr.val('rw', q.s);
  if (C.bridge.some((g) => s > g.s0 - 16 && s < g.s1 + 16) && q.d < rw + 30) return true;
  if (q.t < 0 && C.rim.some((g) => s > g.s0 - 2 && s < g.s1 + 2) && q.d < rw + 8) return true;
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
  const WALK = 2.0, GUARD = 0.3, OUT = WALK + GUARD, STEP = 0.12, SLAB = 0.95, CAP = 0.7;
  const geo = { conc: G(), deck: G(), wood: G(), steel: G() };
  function G() { return { p: [], n: [], u: [], i: [] }; }
  const q = {};
  // sweep a cross-section line along samples ia..ib. Points are [side, offset, up]: t = side * (paved half-width + offset)
  // (side 0: t = offset). uv: (s / us, t / ut), or (s / us, distance along the section / ut)
  const tOf = (c, i) => (c[0] === 0 ? c[1] : c[0] * (tr.ch.rw[i] + c[1]));
  const sweep = (g, a, b, us, ut, byLen, flip) => {
    const base = g.p.length / 3;
    for (let i = ia; i <= ib; i++) { const ta = tOf(a, i), tb = tOf(b, i), segL = Math.hypot(tb - ta, b[2] - a[2]);
      for (const [k, c, t] of [[0, a, ta], [1, b, tb]]) { road.pt(i, t, 0, q); g.p.push(q.x, tr.py[i] + c[2], q.z); g.n.push(0, 1, 0); g.u.push(i * ds / us, byLen ? k * segL / ut : t / ut); } }
    for (let i = 0; i < ib - ia; i++) { const v = base + i * 2; if (flip) g.i.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); else g.i.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); }
  };
  // winding: forward x (b - a) is the face normal unflipped; every face below points out of the deck
  sweep(geo.deck, [-1, 0.02, 0.012], [1, 0.02, 0.012], 3.2, 3.2, false, true);
  for (const sd of [-1, 1]) {
    const f = sd > 0;
    sweep(geo.conc, [sd, 0, 0.012], [sd, 0, -STEP], 2.4, 2.4, true, f);           // curb face
    sweep(geo.wood, [sd, 0, -STEP], [sd, WALK, -STEP], 2.0, 2.0, false, f);       // walkway planks (boards across)
    sweep(geo.wood, [sd, WALK, -STEP], [sd, WALK, 0.14], 2.0, 0.6, true, f);      // wheel guard, inner face
    sweep(geo.wood, [sd, WALK, 0.14], [sd, OUT, 0.14], 2.0, 0.6, false, f);       // its top
    sweep(geo.wood, [sd, OUT, 0.14], [sd, OUT, -0.25], 2.0, 0.6, true, f);        // its outer face
    sweep(geo.conc, [sd, OUT, -0.25], [sd, OUT, -SLAB], 2.4, 2.4, true, f);       // fascia
  }
  sweep(geo.conc, [-1, OUT, -SLAB], [1, OUT, -SLAB], 2.4, 2.4, false, false);   // soffit
  // steel finger joints across the deck over every second bent; bolt heads along the wheel guards
  const BENT = 9, boxes = { cap: [], girder: [], steel: [] }, piles = [], foam = [], ladders = [];
  const yAt = (i) => tr.py[i];
  for (let s = ia * ds + 4, k = 0; s < ib * ds - 3; s += BENT, k++) {
    const i = Math.round(s / ds), h = tr.head[i], y = yAt(i), c = road.pt(i, 0, 0, {}), rw = tr.ch.rw[i];
    if (k % 2 === 1) for (const off of [-0.09, 0.09]) { const a = road.pt(i, 0, 0, {}); boxes.steel.push([a.x + Math.sin(h) * off, y + 0.018, a.z + Math.cos(h) * off, 2 * rw, 0.012, 0.09, h, 0x5d6266]); }
    if (k % 2 === 1) boxes.steel.push([c.x, y + 0.006, c.z, 2 * rw, 0.006, 0.05, h, 0x101112]);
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
  // bolts on top of the wheel guards, steel ladders down the fascia
  for (let i = ia + 1; i < ib; i++) for (const sd of [-1, 1]) { const rw = tr.ch.rw[i], p = road.pt(i, sd * (rw + WALK + GUARD / 2), 0, {}); boxes.steel.push([p.x, yAt(i) + 0.15, p.z, 0.07, 0.025, 0.07, tr.head[i], 0x3a3c3e]); }
  for (const [frac, sd] of [[0.18, -1], [0.42, 1], [0.6, -1], [0.85, 1]]) {
    const i = Math.round(ia + (ib - ia) * frac), h = tr.head[i], y = yAt(i), top = y + 0.9, bot = seaY - 1.2, rw = tr.ch.rw[i];
    for (const w of [-0.24, 0.24]) { const p = road.pt(i, sd * (rw + OUT + 0.08), 0, {}); ladders.push([p.x + Math.sin(h) * w, (top + bot) / 2, p.z + Math.cos(h) * w, 0.05, top - bot, 0.05, h, 0x6c7176]); }
    for (let yy = bot + 0.3; yy < y - 0.2; yy += 0.3) { const p = road.pt(i, sd * (rw + OUT + 0.08), 0, {}); ladders.push([p.x, yy, p.z, 0.05, 0.03, 0.48, h, 0x6c7176]); }
  }
  // materials
  const tex = async (name, o) => { try { return await A.texMaterial(name, { repeat: 1, ...o }); } catch (e) { return new THREE.MeshStandardMaterial({ color: 0x8a8884, roughness: 0.85 }); } };
  const [mConc, mDeck, mWood] = await Promise.all([tex('pier_conc', { color: new THREE.Color(0.95, 0.98, 1.02) }), tex('pier_conc', { color: new THREE.Color(0.74, 0.78, 0.84) }), tex('pier_plank', { color: new THREE.Color(1.05, 1.0, 0.95), normalScale: 1.2 })]);
  wetConcrete(mConc, seaY);
  mDeck.polygonOffset = true; mDeck.polygonOffsetFactor = -1; mDeck.polygonOffsetUnits = -2;
  mConc.side = mWood.side = THREE.DoubleSide;
  const mSteel = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.6 });
  const mPile = wetConcrete(new THREE.MeshStandardMaterial({ color: 0x8d8a83, roughness: 0.9, metalness: 0 }), seaY);
  const root = new THREE.Group(); root.name = 'isl2:jetty';
  for (const [k, m] of [['conc', mConc], ['deck', mDeck], ['wood', mWood]]) {
    const g = geo[k]; if (!g.i.length) continue; const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2));
    bg.setIndex(g.i); bg.computeVertexNormals(); bg.setAttribute('uv1', bg.attributes.uv);
    const me = new THREE.Mesh(bg, m); me.castShadow = me.receiveShadow = true; root.add(me);
  }
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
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
    rocks.push([p.x, Math.min(T.height(p.x, p.z), seaY) - 0.3, p.z, hash(k * 5.3 + i) * 6.28, 0.8 + hash(k + i) * 1.4, null, i * ds, k % 3]);
  }
  const nb = await instProp(level, A, 'st_dockbollard', bol, { cast: true });
  const byK = [[], [], []]; for (const r of rocks) byK[r[7]].push(r);
  for (let k = 0; k < 3; k++) await instProp(level, A, ['basalt_shore', 'basalt_a', 'basalt_c'][k], byK[k], {});
  // abutments: a concrete wall where the deck leaves the land at each end, down to the sea bed
  const abut = [];
  for (const i of [ia, ib]) { const rw = tr.ch.rw[i], c = road.pt(i, 0, 0, {}), bed = Math.min(T.height(c.x, c.z), seaY - 1), top = tr.py[i] - SLAB; if (top - bed > 0.4) abut.push([c.x, (top + bed) / 2, c.z, 2 * (rw + OUT), top - bed, 1.6, tr.head[i], 0xffffff]); }
  inst(bx, mConc, abut, box);
  return { from: Math.round(ia * ds - road.sStart), to: Math.round(ib * ds - road.sStart), deckY: +tr.py[Math.round((ia + ib) / 2)].toFixed(2), piles: piles.length, foam: foam.length, bollards: nb };
}

export async function dressIsland(level, A) {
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
  const n1 = await instProp(level, A, 'basalt_shore', shelves, { chunk: 300, far: 900 });
  const n3 = await instProp(level, A, 'lavaflow', flows, { chunk: 300, far: 700 });
  const byKind = [[], [], []]; for (const r of boulders) byKind[r[7]].push(r);
  let n2 = 0; for (let k = 0; k < 3; k++) n2 += await instProp(level, A, ['lavarock', 'basalt_a', 'basalt_c'][k], byKind[k], { chunk: 260, far: 520 });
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
    const ss = s + (hash(n * 5.7 + side) - 0.5) * 1.4, t = side * (E(ss) + 0.8 + row * 1.6 + Math.pow(hash(n * 7.9 + side + row), 1.6) * (row ? 3.5 : 1.4)), p = P(ss, t);
    if (other(p.x, p.z, t, 2) || cinder(p.x, p.z) || islandAvoid(level, p.x, p.z)) continue;   // [isl2] no hibiscus on the cinder, the jetty or the open edge
    const y = ground(p.x, p.z, p.y); if (y < p.y - 1.4 || y > p.y + 2.5) continue;
    flowers.push([p.x, y - 0.1, p.z, hash(n * 11.3 + side + row) * 6.28, 0.85 + hash(n * 13.1 + side + row) * 0.7 + row * 0.25, null, ss]);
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
  const nC = (await instProp(level, A, 'basalt_a', cl[0], { chunk: 200, far: 600 })) + (await instProp(level, A, 'basalt_c', cl[1], { chunk: 200, far: 600 }));   // the light scans (900 triangles), not the 6k lava block
  // steam from the crater: a broad slow column leaning downwind, a thinner wisp from the breach
  const V = level.terrain && level.terrain.volcano; let top = 0;
  if (V) { top = V.top; const c = V.crater || V; plume(level, c.x, level.terrain.height(c.x, c.z), c.z); }
  level.islandStats = { flowers: nFl, fanPalms: nF, shelves: n1, boulders: n2, flows: n3, summit: Math.round(top - tr.py[Math.round(a / tr.ds)]), jetty, climbRocks: nC, vents: vents.length };
}

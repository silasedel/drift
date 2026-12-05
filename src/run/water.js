// River / lake surface: a ribbon following the track's river line. Depth comes from the baked terrain
// height texture, so shorelines, shallows and foam match the ground exactly.
import * as THREE from 'three';
import { atmosInject } from './atmos.js';
import { noiseTexture } from '../world/sky.js';

export const WATER_DROP = 1.3;   // water level below the nominal valley floor

export function waterLevel(track, s) { return track.y(s) - WATER_DROP; }

export function createWater(track, terrain, env, biome) {
  if (!terrain) return null;   // maps without a heightfield (the Lot) have no river bed or sea floor to fill
  const W = { shallow: 0x3fa7a0, deep: 0x0f3a4a, foam: 0xffffff, flow: 1, bed: 0x6b6250, ...(biome.water || {}), ...((biome.ground && biome.ground.water) || {}) };
  // stations: the track samples plus, where the terrain continues its valley past the ends of an open course, the same continuation
  const step = 2, last = track.n - 1, stn = [], cols = [-1, -0.6, -0.25, 0, 0.25, 0.6, 1], C = cols.length;
  for (let r = 0, nr = Math.floor(last / step) + 1; r < nr; r++) { const i = Math.min(last, r * step); stn.push([track.px[i], track.pz[i], track.py[i], i, i * track.ds, i < last ? (track.py[i + 1] - track.py[i]) / track.ds : 0]); }
  const E = terrain.ends;
  if (E) {
    const dS = 8, h0 = track.head[0], h1 = track.head[last], pre = [];
    for (let d = dS; d <= E.ext; d += dS) {
      pre.unshift([track.px[0] - Math.sin(h0) * d, track.pz[0] - Math.cos(h0) * d, track.py[0] - E.g0 * d, 0, -d, E.g0]);
      stn.push([track.px[last] + Math.sin(h1) * d, track.pz[last] + Math.cos(h1) * d, track.py[last] + E.g1 * d, last, last * track.ds + d, E.g1]);
    }
    stn.unshift(...pre);
  }
  const rows = stn.length;
  const pos = new Float32Array(rows * C * 3), st = new Float32Array(rows * C * 3), ind = [];
  let any = false;
  for (let r = 0; r < rows; r++) {
    const S = stn[r], i = S[3];
    const rv = track.ch.river[i], hw = rv > 0.5 ? rv * 1.4 + 9 : 0, rt = track.riverT[i];
    const h = track.head[i], rx = -Math.cos(h), rz = Math.sin(h);
    if (hw > 0) any = true;
    for (let c = 0; c < C; c++) {
      const o = (r * C + c) * 3, t = rt + cols[c] * hw;
      pos[o] = S[0] + rx * t; pos[o + 1] = S[2] - WATER_DROP; pos[o + 2] = S[1] + rz * t;
      st[o] = S[4]; st[o + 1] = cols[c] * hw; st[o + 2] = -S[5];
    }
    if (r < rows - 1 && hw > 0) for (let c = 0; c < C - 1; c++) { const a = r * C + c, b = a + 1, d = a + C, e = d + 1; ind.push(a, b, d, d, b, e); }
  }
  const sea = biome.sea;                                       // [td] { level, reach }: one flat sheet at a fixed height over the whole map instead of the river ribbon
  if (!any && !sea) return null;
  const geo = new THREE.BufferGeometry();
  if (sea) {
    const r = sea.reach ?? 6000, x0 = terrain.ox - r, x1 = terrain.ox + terrain.sx + r, z0 = terrain.oz - r, z1 = terrain.oz + terrain.sz + r, y = sea.level;
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([x0, y, z0, x1, y, z0, x0, y, z1, x1, y, z1]), 3));
    geo.setAttribute('aST', new THREE.BufferAttribute(new Float32Array([z0, x0, 0, z0, x1, 0, z1, x0, 0, z1, x1, 0]), 3));
    ind.length = 0; ind.push(0, 2, 1, 1, 2, 3);
  } else {
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aST', new THREE.BufferAttribute(st, 3));
  }
  const nrm = new Float32Array(geo.attributes.position.count * 3); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setIndex(ind);
  geo.computeBoundingSphere();
  const col = (c) => ({ value: new THREE.Color(c) });
  const uniforms = {
    uTime: { value: 0 }, tNoise: { value: noiseTexture() }, tTH: { value: terrain.hRT.texture },
    uMapV: { value: new THREE.Vector4(terrain.ox, terrain.oz, 1 / terrain.cell, 0) },
    uShallow: col(W.shallow), uDeep: col(W.deep), uFoam: col(W.foam), uBed: col(W.bed),
    uSunCol: col(env.sunColor), uWallCol: col(W.wall ?? (biome.pal ? biome.pal.rock2 : 0x555555)),
    uAmb: col(env.hemiSky), uWallGlow: col(W.glow || 0x000000), uFlow: { value: W.flow }, uSurf: { value: W.surf ?? 0 }, uSunI: { value: (env.sunIntensity ?? 3) / 3 },
    uSunDirW: { value: (env.sunDir ? env.sunDir.clone() : new THREE.Vector3(0, 0.3, -1)).normalize() }, uRefl: { value: new THREE.Vector4(W.reflSat ?? 0, ...(W.reflTint || [1, 1, 1])) },   // [isl4] the sky in the sea: share pulled to grey-blue (a sunset photo's pink and purple clouds otherwise paint the water purple)
    tHz: { value: null }, uHz: { value: new THREE.Vector4(0, 0, 0, 0) }, uHzCol: { value: new THREE.Color(0x303428) },   // [bgv2] far ranges in the mirror (setFarMirror)
    uGlit: { value: new THREE.Vector4(...(sea && sea.glitter ? [sea.glitter.amp ?? 1, sea.glitter.spark ?? 1, sea.glitter.rough ?? 0.16, 0] : [0, 0, 0, 0])) },   // [cc] open-ocean swell and sun glitter (biome.sea.glitter)
  };
  // A physically lit surface: the sky and sun come from the scene's own environment and lights, so the river always
  // matches the hour. On top of that: flow-advected ripples, depth colour over the baked river bed, bank foam, and the
  // valley walls traced into the reflection (the environment probe cannot know about them).
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.08, metalness: 0, envMapIntensity: W.env ?? 1 });
  mat.onBeforeCompile = (sh) => {
    atmosInject(sh);
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aST; varying vec3 vST;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vST = aST;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        varying vec3 vST;
        uniform sampler2D tHz; uniform vec4 uHz; uniform vec3 uHzCol;
        uniform float uTime, uFlow, uSunI, uSurf; uniform sampler2D tNoise, tTH; uniform vec4 uMapV;
        uniform vec3 uShallow, uDeep, uFoam, uBed, uSunCol, uWallCol, uAmb, uWallGlow; uniform vec3 uSunDirW; uniform vec4 uGlit; uniform vec4 uRefl;   // [isl4] uRefl
        float wTerrH(vec2 w){ vec2 fp = (w - uMapV.xy) * uMapV.z - 0.5; vec2 fl = floor(fp); vec2 f = fp - fl; ivec2 i0 = ivec2(fl); ivec2 mx = textureSize(tTH, 0) - 1;
          float a = texelFetch(tTH, clamp(i0, ivec2(0), mx), 0).r, b = texelFetch(tTH, clamp(i0+ivec2(1,0), ivec2(0), mx), 0).r;
          float c = texelFetch(tTH, clamp(i0+ivec2(0,1), ivec2(0), mx), 0).r, d = texelFetch(tTH, clamp(i0+ivec2(1,1), ivec2(0), mx), 0).r;
          return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
        float wHgt(vec2 uv){ return texture2D(tNoise, uv).r; }
        float wNear(vec2 w){ ivec2 ip = ivec2((w - uMapV.xy) * uMapV.z); ivec2 mx = textureSize(tTH, 0) - 1; return texelFetch(tTH, clamp(ip, ivec2(0), mx), 0).r; }`)
      .replace('#include <map_fragment>', /* glsl */`
        float wDepth = vAtW.y - wTerrH(vAtW.xz);
        if (wDepth < -0.6) discard;
        float wSpeed = (0.9 + vST.z * 30.0) * uFlow;
        vec2 fuv = vec2(vST.y, vST.x);
        // three ripple trains carried downstream at different speeds, plus a cross chop
        vec2 u1 = fuv * 0.021 + vec2(0.0, -uTime * 0.045 * wSpeed);
        vec2 u2 = fuv * 0.057 + vec2(uTime * 0.012, -uTime * 0.085 * wSpeed);
        vec2 u3 = vAtW.xz * 0.19 + vec2(uTime * 0.05, -uTime * 0.04);
        vec2 u4 = fuv * 0.31 + vec2(-uTime * 0.03, -uTime * 0.21 * wSpeed);
        float we = 0.012;
        float h1 = wHgt(u1), h2 = wHgt(u2), h3 = wHgt(u3), h4 = wHgt(u4);
        vec2 wg = (vec2(wHgt(u1 + vec2(we,0.0)) - h1, wHgt(u1 + vec2(0.0,we)) - h1) * 1.2
                 + vec2(wHgt(u2 + vec2(we,0.0)) - h2, wHgt(u2 + vec2(0.0,we)) - h2) * 0.9
                 + vec2(wHgt(u3 + vec2(we,0.0)) - h3, wHgt(u3 + vec2(0.0,we)) - h3) * 0.5
                 + vec2(wHgt(u4 + vec2(we,0.0)) - h4, wHgt(u4 + vec2(0.0,we)) - h4) * 0.35) / we;
        float wCamD = length(vAtW - cameraPosition);
        float wDz = max(wDepth, 0.0);
        // calmer in the deep pools, livelier over the shallows; ripples flatten with distance instead of sparkling
        wg *= 0.03 * (1.0 + vST.z * 25.0) * mix(1.5, 0.8, smoothstep(0.2, 2.0, wDz)) / (1.0 + wCamD * 0.004);
        vec3 wN = normalize(vec3(-wg.x, 1.0, -wg.y));
        #ifdef TD_GLIT
        // [cc] the open Pacific: a long swell and two chops whose slopes hold with distance (so the sun's path on the water
        // widens toward the horizon instead of shrinking to a line), roughness rising with distance for the same reason
        vec2 sp = vAtW.xz; float se = 0.01;
        vec2 q1 = sp * 0.0042 + vec2(uTime * 0.006, uTime * 0.0025), q2 = sp * 0.013 + vec2(-uTime * 0.011, uTime * 0.014), q3 = sp * 0.047 + vec2(uTime * 0.03, -uTime * 0.021), q4 = sp * 0.16 + vec2(-uTime * 0.05, -uTime * 0.07);
        float a1 = wHgt(q1), a2 = wHgt(q2), a3 = wHgt(q3), a4 = wHgt(q4);
        vec2 sg = vec2(wHgt(q1 + vec2(se, 0.0)) - a1, wHgt(q1 + vec2(0.0, se)) - a1) * 0.0042 * 26.0
                + vec2(wHgt(q2 + vec2(se, 0.0)) - a2, wHgt(q2 + vec2(0.0, se)) - a2) * 0.013 * 12.0
                + vec2(wHgt(q3 + vec2(se, 0.0)) - a3, wHgt(q3 + vec2(0.0, se)) - a3) * 0.047 * 3.2
                + vec2(wHgt(q4 + vec2(se, 0.0)) - a4, wHgt(q4 + vec2(0.0, se)) - a4) * 0.16 * 0.7 * (1.0 - smoothstep(60.0, 400.0, wCamD));
        sg = sg / se * uGlit.x * mix(1.0, 0.6, smoothstep(150.0, 2500.0, wCamD));
        // [hlpolish] the near water: two finer ripple trains (~1.8 m and ~0.6 m, wind-driven, crossing) that the long swell and
        // chops left out, so the surface beside the road is crisp ripples instead of smooth blobs; gone by ~140 m (no shimmer)
        { vec2 q5 = sp * 0.55 + vec2(uTime * 0.09, uTime * 0.06), q6 = sp * 1.7 + vec2(-uTime * 0.16, uTime * 0.12); float a5 = wHgt(q5), a6 = wHgt(q6);
          vec2 fg = vec2(wHgt(q5 + vec2(se, 0.0)) - a5, wHgt(q5 + vec2(0.0, se)) - a5) * 0.55 * 0.32 + vec2(wHgt(q6 + vec2(se, 0.0)) - a6, wHgt(q6 + vec2(0.0, se)) - a6) * 1.7 * 0.09;
          sg += fg / se * (1.0 - smoothstep(25.0, 140.0, wCamD)); }
        wN = normalize(vec3(-sg.x, 1.0, -sg.y));
        float wGl = a3 * 0.6 + a4 * 0.4;   // sparkle seed
        #endif
        // what is seen through the surface: the bed up close to the bank, green-brown depth further out
        vec3 wBody = mix(uShallow, uDeep, 1.0 - exp(-wDz * 0.55));
        wBody = mix(uBed * (0.75 + 0.4 * h3), wBody, 1.0 - exp(-wDz * 1.7));
        // foam: laps along the bank, streaks where the bed steepens, and specks carried on the current
        float lap = sin(wDz * 9.0 - uTime * 1.6 + h3 * 6.0) * 0.5 + 0.5;
        float shore = (1.0 - smoothstep(0.0, 0.35, wDz)) * (0.25 + 0.75 * lap) * smoothstep(0.42, 0.7, h3 * 0.6 + h2 * 0.5);
        shore = max(shore, uSurf * (1.0 - smoothstep(0.2, 2.4, wDz)) * smoothstep(0.25, 0.75, sin(wDz * 3.2 - uTime * 1.1 + h3 * 7.0) * 0.5 + 0.5 + h2 * 0.3 - 0.15));   // [td] surf: wide rolling bands against a sea cliff (0 on rivers)
        float rap = smoothstep(0.02, 0.09, vST.z) * smoothstep(0.6, 0.82, wHgt(fuv * vec2(0.13, 0.035) + vec2(0.0, -uTime * 0.25 * wSpeed)) * 0.7 + h3 * 0.45) * 0.8;
        float fleck = smoothstep(0.7, 0.86, h4 * 0.6 + h2 * 0.5) * 0.25 * (1.0 - smoothstep(0.4, 2.5, wDz));
        float wFoam = clamp(shore + rap + fleck, 0.0, 1.0);
        diffuseColor.rgb = mix(wBody, uFoam, wFoam * 0.9);
        float wRough = mix(0.07, 0.75, wFoam) + smoothstep(60.0, 400.0, wCamD) * 0.1;
        #ifdef TD_GLIT
        wRough = mix(mix(0.05, uGlit.z, smoothstep(80.0, 1800.0, wCamD)), 0.75, wFoam);
        #endif
        wN = normalize(mix(wN, vec3(0.0, 1.0, 0.0), wFoam * 0.6));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = wRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * wN);')
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
        if (uRefl.x > 0.0) { vec3 is = reflectedLight.indirectSpecular; float l = dot(is, vec3(0.2126, 0.7152, 0.0722)); reflectedLight.indirectSpecular = mix(is, l * uRefl.yzw, uRefl.x); }   // [isl4]
        #ifdef TD_GLIT
        {
          // [cc] glitter: hot points where a facet throws the low sun straight at the eye, densest on the sun's path
          vec3 gV = normalize(cameraPosition - vAtW), gR = reflect(-gV, wN); float gA = max(dot(gR, normalize(uSunDirW)), 0.0);
          float gS = smoothstep(0.62, 0.9, fract(wGl * 7.3 + uTime * 0.35) * 0.5 + wGl * 0.6) * pow(gA, 900.0) * 60.0 + pow(gA, 90.0) * 1.2;
          reflectedLight.directSpecular += uSunCol * uSunI * gS * uGlit.y * (1.0 - wFoam);
        }
        #endif
        #ifdef TD_SEA
        if (uHz.x > 0.5) {
          // [bgv2] the far ranges round the sea / loch in the mirror (the probe only holds the sky, so the water shone pale right
          // up to the far shore): their silhouette round the map's centre (tHz: height over the water, radius; setFarMirror), the
          // reflected ray tested against it from this point of the water, the hit shaded and fogged like the ranges themselves
          vec3 hV = normalize(cameraPosition - vAtW), hR = reflect(-hV, wN); hR.y = abs(hR.y);
          vec2 hd = normalize(hR.xz + 1e-5), hp = vAtW.xz - uHz.yz;
          vec4 hz = texture2D(tHz, vec2(fract(atan(hd.y, hd.x) / 6.2831853 + 1.0), 0.5));
          float hb = dot(hp, hd), hc = dot(hp, hp) - hz.g * hz.g, hdist = -hb + sqrt(max(hb * hb - hc, 0.0));
          float hTan = hR.y / max(length(hR.xz), 1e-4), sTan = max(hz.r, 0.0) / max(hdist, 50.0);
          float hHit = (1.0 - smoothstep(sTan * 0.92, sTan * 1.04 + 0.004, hTan)) * step(0.0, -hc);
          if (hHit > 0.0) {
            float wF = 0.02 + 0.98 * pow(1.0 - max(dot(wN, hV), 0.0), 5.0);
            vec3 hq = vec3(vAtW.x + hd.x * hdist, uHz.w + hz.r * clamp(hTan / max(sTan, 1e-4), 0.0, 1.0), vAtW.z + hd.y * hdist);
            vec3 hc3 = uHzCol * (uAmb * 0.55 + uSunCol * uSunI * 0.25);
            vec4 hf = atFog(hq, cameraPosition); hc3 = mix(hc3, hf.rgb, hf.a);
            reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, hc3 * wF, hHit * (1.0 - wFoam) * 0.9);
          }
        }
        #endif
        #ifndef TD_SEA
        {
          // the valley walls and banks in the mirror: march the reflected ray over the baked height field
          vec3 wV = normalize(cameraPosition - vAtW); vec3 wR = reflect(-wV, wN); wR.y = abs(wR.y);
          vec3 wRm = normalize(vec3(wR.x, max(wR.y, 0.03), wR.z)); float wt = 6.0, wHit = 0.0; vec3 wq = vAtW;
          for (int i = 0; i < 12; i++) {
            wq = vAtW + wRm * wt;
            if (wNear(wq.xz) > wq.y) { vec3 qm = vAtW + wRm * (wt / 1.6 + wt) * 0.5; if (wNear(qm.xz) > qm.y) wq = qm; wHit = 1.0; break; }
            wt *= 1.6;
          }
          if (wHit > 0.5) {
            float wF = 0.02 + 0.98 * pow(1.0 - max(dot(wN, wV), 0.0), 5.0);
            vec3 wc = uWallCol * (uAmb * 0.5 + uSunCol * uSunI * 0.5 * atSunVis(wq));
            vec2 gc = floor(wq.xz / 22.0); float gh = fract(sin(dot(gc, vec2(12.9898, 78.233))) * 43758.5453);
            wc += uWallGlow * (0.25 + 1.2 * gh) * mix(vec3(1.0, 0.25, 0.7), vec3(0.2, 0.8, 1.0), fract(gh * 7.31));
            vec4 wf = atFog(wq, vAtW); wc = mix(wc, wf.rgb, wf.a);
            reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, wc * wF, (1.0 - wFoam) * 0.92);
          }
        }
        #endif`);
  };
  if (sea) { mat.defines = { ...mat.defines, TD_SEA: 1 }; mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -4; }   // [isl4] where the shore sinks under the sea the water wins the depth test outright (no shimmering beach line far off)            // [td] the open sea skips the march for valley walls in the mirror: it fills the view and has none
  if (sea && sea.glitter) mat.defines = { ...mat.defines, TD_GLIT: 1 };   // [cc] open-ocean swell and sun glitter
  mat.customProgramCacheKey = () => (sea ? (sea.glitter ? 'tg-water-v2-sea-glit' : 'tg-water-v2-sea') : 'tg-water-v2');
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false;
  mesh.userData.update = (t) => { uniforms.uTime.value = t; };
  mesh.userData.mirror = uniforms;   // [bgv2] setFarMirror
  return mesh;
}

// [bgv2] Far ranges in the sea's mirror: elev[i] = [height over the water (m), radius from (cx, cz) (m)] of the silhouette-making
// point of the ranges at angle i / n * 2 pi (0 = +x, toward +z); col = their own colour (linear, before light and fog)
export function setFarMirror(level, { cx, cz, y, prof, col }) {
  let w = null; level.root.traverse((o) => { if (!w && o.userData && o.userData.mirror && o.userData.mirror.tHz) w = o; }); if (!w) return false;
  const n = prof.length, d = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) { d[i * 4] = THREE.DataUtils.toHalfFloat(prof[i][0]); d[i * 4 + 1] = THREE.DataUtils.toHalfFloat(prof[i][1]); d[i * 4 + 3] = THREE.DataUtils.toHalfFloat(1); }
  const t = new THREE.DataTexture(d, n, 1, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  const U = w.userData.mirror; U.tHz.value = t; U.uHz.value.set(1, cx, cz, y); if (col !== undefined) U.uHzCol.value.set(col);
  return true;
}

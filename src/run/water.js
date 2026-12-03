// River / lake surface: a ribbon following the track's river line. Depth comes from the baked terrain
// height texture, so shorelines, shallows and foam match the ground exactly.
import * as THREE from 'three';
import { ATMOS, ATMOS_GLSL } from './atmos.js';
import { noiseTexture } from '../world/sky.js';

export const WATER_DROP = 1.3;   // water level below the nominal valley floor

export function waterLevel(track, s) { return track.y(s) - WATER_DROP; }

export function createWater(track, terrain, env, biome) {
  const W = { shallow: 0x3fa7a0, deep: 0x0f3a4a, foam: 0xffffff, flow: 1, bed: 0x6b6250, ...(biome.water || {}) };
  const step = 2, rows = Math.floor((track.n - 1) / step) + 1, cols = [-1, -0.6, -0.25, 0, 0.25, 0.6, 1], C = cols.length;
  const pos = new Float32Array(rows * C * 3), st = new Float32Array(rows * C * 3), ind = [];
  let any = false;
  for (let r = 0; r < rows; r++) {
    const i = Math.min(track.n - 1, r * step), s = i * track.ds;
    const rv = track.ch.river[i], hw = rv > 0.5 ? rv * 1.4 + 9 : 0, rt = track.riverT[i];
    const h = track.head[i], rx = -Math.cos(h), rz = Math.sin(h);
    const grade = i < track.n - 1 ? (track.py[i + 1] - track.py[i]) / track.ds : 0;
    if (hw > 0) any = true;
    for (let c = 0; c < C; c++) {
      const o = (r * C + c) * 3, t = rt + cols[c] * hw;
      pos[o] = track.px[i] + rx * t; pos[o + 1] = track.py[i] - WATER_DROP; pos[o + 2] = track.pz[i] + rz * t;
      st[o] = s; st[o + 1] = cols[c] * hw; st[o + 2] = -grade;
    }
    if (r < rows - 1 && hw > 0) for (let c = 0; c < C - 1; c++) { const a = r * C + c, b = a + 1, d = a + C, e = d + 1; ind.push(a, b, d, d, b, e); }
  }
  if (!any) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aST', new THREE.BufferAttribute(st, 3));
  geo.setIndex(ind);
  geo.computeBoundingSphere();
  const col = (c) => ({ value: new THREE.Color(c) });
  const uniforms = {
    ...ATMOS.uniforms,
    uTime: { value: 0 }, tNoise: { value: noiseTexture() }, tTH: { value: terrain.hRT.texture },
    uMapV: { value: new THREE.Vector4(terrain.ox, terrain.oz, 1 / terrain.cell, 0) },
    uShallow: col(W.shallow), uDeep: col(W.deep), uFoam: col(W.foam), uBed: col(W.bed),
    uSkyTop: col(env.skyTop), uSkyHor: col(env.skyHorizon), uSunCol: col(env.sunColor), uWallCol: col(biome.pal ? biome.pal.rock2 : 0x555555),
    uAmb: col(env.hemiSky), uWallGlow: col(W.glow || 0x000000), uFlow: { value: W.flow }, uSunI: { value: (env.sunIntensity ?? 3) / 3 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      attribute vec3 aST; varying vec3 vW; varying vec3 vST;
      void main(){ vST = aST; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      precision highp float;
      varying vec3 vW; varying vec3 vST;
      uniform float uTime, uFlow, uSunI; uniform sampler2D tNoise, tTH; uniform vec4 uMapV;
      uniform vec3 uShallow, uDeep, uFoam, uBed, uSkyTop, uSkyHor, uSunCol, uWallCol, uAmb, uWallGlow;
      ${ATMOS_GLSL}
      float terrH(vec2 w){ vec2 fp = (w - uMapV.xy) * uMapV.z - 0.5; vec2 fl = floor(fp); vec2 f = fp - fl; ivec2 i0 = ivec2(fl); ivec2 mx = textureSize(tTH, 0) - 1;
        float a = texelFetch(tTH, clamp(i0, ivec2(0), mx), 0).r, b = texelFetch(tTH, clamp(i0+ivec2(1,0), ivec2(0), mx), 0).r;
        float c = texelFetch(tTH, clamp(i0+ivec2(0,1), ivec2(0), mx), 0).r, d = texelFetch(tTH, clamp(i0+ivec2(1,1), ivec2(0), mx), 0).r;
        return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
      float hgt(vec2 uv){ return texture2D(tNoise, uv).r; }
      float hNear(vec2 w){ ivec2 ip = ivec2((w - uMapV.xy) * uMapV.z); ivec2 mx = textureSize(tTH, 0) - 1; return texelFetch(tTH, clamp(ip, ivec2(0), mx), 0).r; }
      void main(){
        float depth = vW.y - terrH(vW.xz);
        if (depth < -0.6) discard;
        float speed = (0.9 + vST.z * 30.0) * uFlow;
        vec2 fuv = vec2(vST.y, vST.x);
        vec2 u1 = fuv * 0.021 + vec2(0.0, -uTime * 0.045 * speed);
        vec2 u2 = fuv * 0.057 + vec2(uTime * 0.012, -uTime * 0.085 * speed);
        vec2 u3 = vW.xz * 0.19 + vec2(uTime * 0.05, -uTime * 0.04);
        float e = 0.012;
        float h1 = hgt(u1), h2 = hgt(u2), h3 = hgt(u3);
        vec2 g = (vec2(hgt(u1 + vec2(e,0.0)) - h1, hgt(u1 + vec2(0.0,e)) - h1) * 1.3
                + vec2(hgt(u2 + vec2(e,0.0)) - h2, hgt(u2 + vec2(0.0,e)) - h2) * 0.9
                + vec2(hgt(u3 + vec2(e,0.0)) - h3, hgt(u3 + vec2(0.0,e)) - h3) * 0.5) / e;
        float camD = length(vW - cameraPosition);
        g *= 0.035 * (1.0 + vST.z * 25.0) / (1.0 + camD * 0.0012);
        vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 V = normalize(cameraPosition - vW);
        float nv = max(dot(N, V), 0.0);
        float fres = 0.025 + 0.975 * pow(1.0 - nv, 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        float vis = atSunVis(vW + vec3(0.0, 1.0, 0.0));
        vec3 sky = mix(uSkyHor, uSkyTop, pow(clamp(R.y, 0.0, 1.0), 0.55));
        vec3 Rm = normalize(vec3(R.x, max(R.y, 0.03), R.z));
        vec3 refl = sky; float tt = 10.0;
        for (int i = 0; i < 11; i++) {
          vec3 q = vW + Rm * tt;
          if (hNear(q.xz) > q.y) {
            float t0 = tt / 1.7;                                   // one refinement step
            vec3 qm = vW + Rm * (t0 + tt) * 0.5; if (hNear(qm.xz) > qm.y) q = qm;
            vec3 wc = uWallCol * (uAmb * 0.75 + uSunCol * uSunI * 0.55 * atSunVis(q));
            vec2 gc = floor(q.xz / 22.0); float gh = fract(sin(dot(gc, vec2(12.9898, 78.233))) * 43758.5453);
            wc += uWallGlow * (0.25 + 1.2 * gh) * mix(vec3(1.0, 0.25, 0.7), vec3(0.2, 0.8, 1.0), fract(gh * 7.31));
            vec4 wf = atFog(q, vW); refl = mix(wc, wf.rgb, wf.a); break;
          }
          tt *= 1.7;
        }
        float sd = max(dot(R, uAtSunDir), 0.0);
        refl += uSunCol * (pow(sd, 900.0) * 28.0 + pow(sd, 60.0) * 0.6) * vis * uSunI;
        float dz = max(depth, 0.0);
        vec3 light = uAmb * 0.55 + uSunCol * max(uAtSunDir.y, 0.15) * vis * uSunI * 0.9;
        vec3 body = mix(uShallow, uDeep, 1.0 - exp(-dz * 0.42)) * light;
        body = mix(uBed * light * 0.8, body, 1.0 - exp(-dz * 1.5));
        vec3 col = mix(body, refl, fres);
        // foam: shoreline lap + rapids streaks
        float lap = sin(dz * 9.0 - uTime * 1.6 + h3 * 6.0) * 0.5 + 0.5;
        float shore = (1.0 - smoothstep(0.0, 0.55, dz)) * (0.45 + 0.55 * lap) * smoothstep(0.35, 0.6, h3 + 0.25);
        float rap = smoothstep(0.03, 0.1, vST.z) * smoothstep(0.6, 0.82, hgt(fuv * vec2(0.13, 0.035) + vec2(0.0, -uTime * 0.25 * speed)) * 0.7 + h3 * 0.45) * 0.8;
        float foam = clamp(shore + rap, 0.0, 1.0);
        col = mix(col, uFoam * (light * 1.1 + 0.05), foam * 0.9);
        vec4 fg = atFog(vW, cameraPosition);
        col = mix(col, fg.rgb, fg.a);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 2;
  mesh.userData.update = (t) => { uniforms.uTime.value = t; };
  return mesh;
}

// [karst] drifting mist between the pillars: soft cards that turn about the vertical to face the camera, fading out close
// to the camera (you drive through the mist, never into a flat card) and into the far fog, fogged with the scene's
// atmosphere (atmos.js) so they sit in the same air as everything else.
// [karstv2] three kinds, so the mist has the variance of the Zhangjiajie photographs instead of one even veil:
//  0 bank  - wide flat banks lying in the open air of the valleys at a few preferred heights (each sized to its gap, so
//            no bank cuts through a column), domain-warped billows with a lit top and a shaded belly, ragged edges
//  1 wisp  - tall thin streamers rising out of the gorges, stretched and slowly climbing
//  2 wrap  - a collar of mist round a column: the card stands in front of the column on the camera's side (pushed out by
//            the column's radius every frame in the vertex shader), so from any direction the mist lies across the rock
//            and never cuts through it; a lighter middle (the rock shows through), thick at the edges
import * as THREE from 'three';
import { ATMOS, ATMOS_GLSL } from '../run/atmos.js';

// [clouds] on the tiers that march the low cloud layer (src/core/clouds.js) it replaces the cards (the far cloud sea stays)
const volumetricLow = (level) => { const c = level.renderer && level.renderer.pipe && level.renderer.pipe.clouds; return !!(c && c.active() && c.lowOn); };

// cards: { x, y, z, r, seed, flat (height / width), kind (0 bank, 1 wisp, 2 wrap), push (m toward the camera), op (opacity scale) }
export function karstMist(level, cards, o = {}) {
  if (!cards.length) return null;
  const geo = new THREE.InstancedBufferGeometry(); const base = new THREE.PlaneGeometry(2, 2, 1, 1);
  geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
  const C = new Float32Array(cards.length * 4), S = new Float32Array(cards.length * 4), K = new Float32Array(cards.length * 2);
  cards.forEach((c, i) => { C.set([c.x, c.y, c.z, c.r], i * 4); S.set([c.seed, c.flat ?? 0.42, c.kind ?? 0, c.push ?? 0], i * 4); K.set([c.op ?? 1, c.lift ?? 0], i * 2); });
  geo.setAttribute('aCard', new THREE.InstancedBufferAttribute(C, 4)); geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(S, 4)); geo.setAttribute('aOp', new THREE.InstancedBufferAttribute(K, 2));
  geo.instanceCount = cards.length;
  const U = { ...ATMOS.uniforms, uT: { value: 0 }, uOp: { value: o.opacity ?? 0.5 }, uCol: { value: new THREE.Color(o.color ?? 0xdfe4e2) }, uShade: { value: new THREE.Color(o.shade ?? 0xa9b2b2) }, uWind: { value: new THREE.Vector2(...(o.wind || [1.2, 0.4])) } };
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      uniform float uT; uniform vec2 uWind;
      attribute vec4 aCard; attribute vec4 aSeed; attribute vec2 aOp; varying vec2 vUv; varying vec3 vW; varying float vFade; varying vec4 vS;
      void main() {
        vec3 c = aCard.xyz; float sz = aCard.w;
        c.xz += uWind * 8.0 * sin(uT * (0.008 + 0.01 * fract(aSeed.x * 7.13)) + aSeed.x * 6.28) * (aSeed.z > 1.5 ? 0.0 : 1.0);   // the free banks sway on the wind (bounded: they never drift into a column)
        vec3 tc = cameraPosition - c; float dh = length(tc.xz);
        vec3 right = normalize(vec3(tc.z, 0.0, -tc.x) + 1e-4);
        if (aSeed.w > 0.0) c.xz += tc.xz / max(dh, 1e-3) * min(aSeed.w, dh * 0.6);   // [karstv2] the wrap: stands out of the column toward the camera
        float d = length(cameraPosition - c);
        vec3 wp = c + right * position.x * sz + vec3(0.0, 1.0, 0.0) * position.y * sz * aSeed.y;
        vUv = uv; vW = wp; vS = vec4(aSeed.x, aSeed.z, aOp.x, aSeed.y);
        float near = aSeed.z > 1.5 ? 0.25 : 0.55;
        vFade = smoothstep(sz * near, sz * (near + 0.9), d) * (1.0 - smoothstep(3400.0, 6400.0, d));
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uT, uOp; uniform vec3 uCol, uShade; uniform vec2 uWind; varying vec2 vUv; varying vec3 vW; varying float vFade; varying vec4 vS;
      ${ATMOS_GLSL}
      float mH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float mN(vec2 x){ vec2 i = floor(x), f = fract(x); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(mH(i), mH(i + vec2(1, 0)), u.x), mix(mH(i + vec2(0, 1)), mH(i + vec2(1, 1)), u.x), u.y); }
      // [karstv2] three octaves: the cards are soft, a fourth only cost fill
      float mF(vec2 x){ float a = 0.0, w = 0.5; for (int i = 0; i < 3; i++) { a += w * mN(x); x = x * 2.03 + 7.1; w *= 0.5; } return a / 0.875; }
      void main() {
        vec2 q = vUv * 2.0 - 1.0; float kind = vS.y, sd = vS.x * 37.0, t = uT * 0.02;
        float shape, n;
        if (kind < 0.5) {
          // a bank: a billowing top edge (its height along the card wanders), a soft flat-ish belly, ragged ends
          float top = 0.15 + 0.55 * mF(vec2(q.x * 1.6 + sd, t * 0.6)) - 0.25 * q.x * q.x;
          float bot = -0.75 + 0.35 * mN(vec2(q.x * 2.2 + sd + 3.0, t));
          shape = smoothstep(top + 0.05, top - 0.35, q.y) * smoothstep(bot - 0.2, bot + 0.3, q.y) * (1.0 - smoothstep(0.55, 1.0, abs(q.x) + 0.25 * mN(vec2(q.y * 3.0 + sd, 1.0))));
          if (shape * vFade < 0.004) discard;
          vec2 p = vec2(q.x * 2.2, q.y * 1.4 / max(vS.w, 0.2) * 0.4) + sd;
          vec2 w = vec2(mF(p * 0.9 + vec2(t, 0.0)), mF(p * 0.9 + vec2(4.3, 1.7) - vec2(0.0, t * 0.5)));
          n = mF(p * 1.3 + (w - 0.5) * 1.6 + vec2(t * 1.5, 0.0));
          n = smoothstep(0.3, 0.75, n + 0.25 * shape);
        } else if (kind < 1.5) {
          // a wisp: thin streamers rising (the noise stretched up the card and climbing), widest low down
          float wdt = mix(0.85, 0.35, q.y * 0.5 + 0.5);
          shape = (1.0 - smoothstep(wdt * 0.4, wdt, abs(q.x + 0.25 * (mN(vec2(q.y * 1.5 + sd, t)) - 0.5)))) * smoothstep(-1.0, -0.6, q.y) * (1.0 - smoothstep(0.3, 1.0, q.y));
          if (shape * vFade < 0.004) discard;
          vec2 p = vec2(q.x * 3.5 + sd, q.y * 0.9 - t * 3.0);
          n = mF(p + vec2(mF(p * 1.7 + 3.0) - 0.5, 0.0) * 1.2);
          n = smoothstep(0.35, 0.8, n) * (0.6 + 0.4 * shape);
        } else {
          // a wrap: a collar lying across the column; thin in the middle (the rock shows through), thick and torn at the sides
          float top = 0.2 + 0.45 * mF(vec2(q.x * 1.3 + sd, t * 0.5)), bot = -0.6 + 0.3 * mN(vec2(q.x * 1.8 + sd, 2.0));
          shape = smoothstep(top + 0.05, top - 0.4, q.y) * smoothstep(bot - 0.15, bot + 0.35, q.y) * (1.0 - smoothstep(0.6, 1.0, abs(q.x)));
          shape *= mix(0.55, 1.0, smoothstep(0.1, 0.6, abs(q.x)));
          if (shape * vFade < 0.004) discard;
          vec2 p = vec2(q.x * 2.4, q.y * 1.1) + sd;
          n = mF(p + (vec2(mF(p + vec2(t, 0.0)), mF(p * 1.3 + 7.0)) - 0.5) * 1.4 + vec2(t, 0.0));
          n = smoothstep(0.28, 0.72, n + 0.2 * shape);
        }
        float a = shape * n * uOp * vS.z * vFade;
        if (a < 0.003) discard;
        // lit from above (the bright veil of the overcast), a grey shaded belly; the denser parts a touch darker
        vec3 col = mix(uShade, uCol, clamp(smoothstep(-0.7, 0.7, q.y) * (0.55 + 0.45 * n) + 0.1, 0.0, 1.0));
        vec4 f = atFog(vW, cameraPosition); col = mix(col, f.rgb, f.a * 0.8);
        gl_FragColor = vec4(col, min(a, 0.92));
      }` });
  m.name = 'karst:mist';
  const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.name = 'karst:mist-banks';
  level.root.add(mesh);
  level.updaters.push((dt, t) => { U.uT.value = t || 0; mesh.visible = !volumetricLow(level); });   // [clouds] the cards give way to the volumetric low cloud
  return mesh;
}

// [karstv5] the sea of cloud beyond the baked ground: the terrain shader repeats the bake's edge row out to the horizon (sunk
// under the valley mist, karst_terrain.js), and from high up it still read as a pale flat sheet. A horizontal layer of
// billowing cloud lies over everything outside the bake (rect, shrunk by `inset`), feathered in over `feather` m, at height y,
// fogged with the scene: the horizon strip's own sea of cloud, carried in to meet the mountains.
export function karstCloudSea(level, rect, y, o = {}) {
  const [x0, z0, x1, z1] = rect, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, R = 26000;
  const geo = new THREE.PlaneGeometry(R, R, 1, 1).rotateX(-Math.PI / 2).translate(cx, y, cz);
  const U = { ...ATMOS.uniforms, uT: { value: 0 }, uRect: { value: new THREE.Vector4(x0, z0, x1, z1) }, uIn: { value: new THREE.Vector2(o.inset ?? 140, o.feather ?? 380) },
    uCol: { value: new THREE.Color(o.color ?? 0xe4e8e6) }, uShade: { value: new THREE.Color(o.shade ?? 0xb4bcbc) }, uWind: { value: new THREE.Vector2(...(o.wind || [1.2, 0.4])) } };
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      uniform float uT; uniform vec4 uRect; uniform vec2 uIn, uWind; uniform vec3 uCol, uShade; varying vec3 vW;
      ${ATMOS_GLSL}
      float sH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float sN(vec2 x){ vec2 i = floor(x), f = fract(x); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(sH(i), sH(i + vec2(1, 0)), u.x), mix(sH(i + vec2(0, 1)), sH(i + vec2(1, 1)), u.x), u.y); }
      float sF(vec2 x){ float a = 0.0, w = 0.5; for (int i = 0; i < 4; i++) { a += w * sN(x); x = x * 2.03 + 7.1; w *= 0.5; } return a / 0.9375; }
      void main() {
        vec2 q = max(vec2(uRect.x + uIn.x, uRect.y + uIn.x) - vW.xz, vW.xz - vec2(uRect.z - uIn.x, uRect.w - uIn.x));
        float dOut = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);   // signed distance outside the inset bake
        float edge = smoothstep(-uIn.x * 0.4, uIn.y, dOut + (sF(vW.xz * 0.004) - 0.5) * uIn.y);
        if (edge < 0.004) discard;
        vec2 p = vW.xz * 0.0016 + uWind * uT * 0.00004;
        float n = sF(p + (vec2(sF(p * 1.7 + 3.0), sF(p * 1.7 + 9.0)) - 0.5) * 1.2);
        float gap = smoothstep(0.38, 0.62, sF(vW.xz * 0.00055 + 17.0));   // [karstv5] broad gaps: islands of cloud, not a flat lake
        float a = edge * smoothstep(0.38, 0.72, n) * mix(0.25, 0.9, gap);
        if (a < 0.004) discard;
        vec3 col = mix(uShade, uCol, smoothstep(0.45, 0.9, n));
        vec4 f = atFog(vW, cameraPosition); col = mix(col, f.rgb, f.a * 0.6);
        gl_FragColor = vec4(col, a);
      }` });
  m.name = 'karst:cloud-sea';
  const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.name = 'karst:cloud-sea'; mesh.userData.noProbe = true;
  level.root.add(mesh); level.updaters.push((dt, t) => { U.uT.value = t || 0; });   // [clouds] stays: it is the sea of cloud past the low layer's reach (3.5 km)
  return mesh;
}

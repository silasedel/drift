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
  level.updaters.push((dt, t) => { U.uT.value = t || 0; });
  return mesh;
}

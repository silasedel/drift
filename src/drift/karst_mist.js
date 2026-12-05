// [karst] drifting mist banks between the pillars: wide soft cards that turn about the vertical to face the camera, lying
// in the open air of the valleys (each sized to the gap it sits in, so no bank cuts through a column), a rolling noise
// that drifts with the wind, fading out close to the camera (you drive through the mist, never into a flat card) and into
// the far fog. Fogged with the scene's atmosphere (atmos.js), so they sit in the same air as everything else.
import * as THREE from 'three';
import { ATMOS, ATMOS_GLSL } from '../run/atmos.js';

export function karstMist(level, cards, o = {}) {
  if (!cards.length) return null;
  const geo = new THREE.InstancedBufferGeometry(); const base = new THREE.PlaneGeometry(2, 2, 1, 1);
  geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
  const C = new Float32Array(cards.length * 4), S = new Float32Array(cards.length * 2);
  cards.forEach((c, i) => { C.set([c.x, c.y, c.z, c.r], i * 4); S.set([c.seed, c.flat ?? 0.42], i * 2); });
  geo.setAttribute('aCard', new THREE.InstancedBufferAttribute(C, 4)); geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(S, 2));
  geo.instanceCount = cards.length;
  const U = { ...ATMOS.uniforms, uT: { value: 0 }, uOp: { value: o.opacity ?? 0.5 }, uCol: { value: new THREE.Color(o.color ?? 0xdfe4e2) }, uShade: { value: new THREE.Color(o.shade ?? 0xa9b2b2) }, uWind: { value: new THREE.Vector2(...(o.wind || [1.2, 0.4])) } };
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 aCard; attribute vec2 aSeed; varying vec2 vUv; varying vec3 vW; varying float vFade; varying vec2 vS;
      void main() {
        vec3 c = aCard.xyz; float sz = aCard.w; vec3 tc = cameraPosition - c; float d = length(tc);
        vec3 right = normalize(vec3(tc.z, 0.0, -tc.x) + 1e-4);
        vec3 wp = c + right * position.x * sz + vec3(0.0, 1.0, 0.0) * position.y * sz * aSeed.y;
        vUv = uv; vW = wp; vS = aSeed;
        vFade = smoothstep(sz * 0.55, sz * 1.5, d) * (1.0 - smoothstep(3200.0, 6000.0, d));
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uT, uOp; uniform vec3 uCol, uShade; uniform vec2 uWind; varying vec2 vUv; varying vec3 vW; varying float vFade; varying vec2 vS;
      ${ATMOS_GLSL}
      float mH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float mN(vec2 x){ vec2 i = floor(x), f = fract(x); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(mH(i), mH(i + vec2(1, 0)), u.x), mix(mH(i + vec2(0, 1)), mH(i + vec2(1, 1)), u.x), u.y); }
      float mF(vec2 x){ float a = 0.0, w = 0.5; for (int i = 0; i < 5; i++) { a += w * mN(x); x = x * 2.03 + 7.1; w *= 0.5; } return a; }
      void main() {
        vec2 q = vUv * 2.0 - 1.0; float rr = dot(q * vec2(1.0, 1.15), q * vec2(1.0, 1.15));
        float shape = (1.0 - smoothstep(0.25, 1.0, rr)) * smoothstep(-1.0, -0.35, q.y);
        vec2 p = vW.xz * 0.004 + vec2(vW.y * 0.006, 0.0) + vS.x * 17.0;
        float n = mF(p + uWind * uT * 0.002 + vec2(q.x * 1.4, q.y * 0.9)) ;
        n = smoothstep(0.32, 0.78, n + 0.25 * (1.0 - rr));
        float a = shape * n * uOp * vFade;
        if (a < 0.003) discard;
        vec3 col = mix(uShade, uCol, smoothstep(-0.6, 0.8, q.y) * (0.6 + 0.4 * n));
        vec4 f = atFog(vW, cameraPosition); col = mix(col, f.rgb, f.a * 0.85);
        gl_FragColor = vec4(col, a);
      }` });
  m.name = 'karst:mist';
  const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.name = 'karst:mist-banks';
  level.root.add(mesh);
  level.updaters.push((dt, t) => { U.uT.value = t || 0; });
  return mesh;
}

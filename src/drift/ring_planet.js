// [ring2] THE RING's gas giant: NASA's Cassini colour map of Jupiter (PIA07782, public domain) on a sphere impostor, lit by
// the same sun as the sky: a soft terminator, limb darkening, a thin hazy limb that carries light round the edge.
import * as THREE from 'three';

export function planetUniforms(sun, rt, up, fw) {
  const root = (import.meta.env && import.meta.env.DEV) ? '/' : './';
  const tex = new THREE.TextureLoader().load(root + 'drift/art/ring_planet.jpg', (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; });
  return { uSun: { value: sun.clone() }, uRt: { value: rt }, uUp: { value: up }, uFw: { value: fw }, uTime: { value: 0 }, tMap: { value: tex } };
}

export const PLANET_VS = 'varying vec2 vUv; void main(){ vUv = uv; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }';

export const PLANET_FS = /* glsl */`
  uniform vec3 uSun, uRt, uUp, uFw; uniform float uTime; uniform sampler2D tMap; varying vec2 vUv;
  void main(){
    vec2 q = vec2(vUv.x, vUv.y / 0.935); float r2 = dot(q, q);   // [ring2] (r4) Jupiter's 6.5 % flattening
    vec3 edgeN = normalize(q.x * uRt + q.y * uUp);
    if (r2 > 1.0) {   // the atmosphere beyond the disc: a thin bright rim on the lit side, fading out fast
      float r = sqrt(r2), a = exp(-(r - 1.0) * 55.0) * 0.6, day = smoothstep(-0.35, 0.3, dot(edgeN, uSun));   // a thin hazy limb glow on the lit side
      gl_FragColor = vec4(vec3(0.86, 0.82, 0.74) * day * 1.2, a * day); return;
    }
    float zz = sqrt(1.0 - r2); vec3 n = normalize(q.x * uRt + q.y * uUp + zz * uFw);
    vec3 ax = normalize(vec3(0.22, 0.95, 0.2)), e1 = normalize(uFw - ax * dot(uFw, ax)), e2 = cross(ax, e1);
    float lat = asin(clamp(dot(n, ax), -1.0, 1.0)), lon = atan(dot(n, e2), dot(n, e1)) + uTime * 0.0015;
    vec3 col = texture2D(tMap, vec2(fract(lon / 6.2831853 + 0.5), lat / 3.14159265 + 0.5)).rgb;
    float ndl = dot(n, uSun), day = smoothstep(-0.08, 0.25, ndl) * (0.08 + 0.92 * max(ndl, 0.0));
    vec3 c = col * day * (0.55 + 0.45 * pow(zz, 0.5)) * 2.2;                                   // limb darkening
    c += vec3(0.7, 0.76, 0.86) * pow(1.0 - zz, 4.0) * smoothstep(-0.3, 0.3, ndl) * 0.8;     // haze at the limb
    gl_FragColor = vec4(c, 1.0);
  }`;

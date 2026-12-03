// Horizon backdrops: a photographed strip of far scenery (public/drift/art/backdrop_<map>.png, transparent
// sky) wrapped around the camera behind the 3D world. The strip repeats mirrored so its ends always meet.
import * as THREE from 'three';

// repeats: copies around the full circle. crop: horizontal part of the image used. base: where the ground line
// sits in the image (0 = top, 1 = bottom); that row is drawn at eye level. lift: degrees to raise the strip.
const SETUP = {
  lot: { repeats: 4, crop: [0.075, 1], base: 0.872, gain: 1.35, haze: 0.0, lift: 2.2, turn: Math.PI / 4 },   // [lot] towers ~13 deg tall; lifted so the water shows above the fence line; the four mirror seams sit on the pad's diagonals
  valley: { repeats: 5, base: 0.9, gain: 1.0, haze: 0.3, lift: 0.5 },
  heights: { repeats: 4, base: 0.86, gain: 1.05, haze: 0.22, lift: 1.5 },
  redrock: { repeats: 5, base: 0.85, gain: 1.0, haze: 0.2, lift: 0.3 },
  // [ring] no photo strip on the station: the horizon there is 3D megastructure and the ring band from dress_ring.js, lit by
  // the map's own sun. To bring the strip back: ring: { repeats: 6, crop: [0.145, 0.855], base: 0.9, gain: 1.5, haze: 0.0, lift: 0.0 },
};
const R = 5200;

export function loadBackdrop(id, env) {
  const S = SETUP[id]; if (!S) return Promise.resolve(null);
  const root = (import.meta.env && import.meta.env.DEV) ? '/' : './';
  return new Promise((res) => new THREE.TextureLoader().load(root + 'drift/art/backdrop_' + id + '.png', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    const [u0, u1] = S.crop || [0, 1], aspect = (tex.image.width / tex.image.height) * (u1 - u0);
    const N = S.repeats, arc = (Math.PI * 2 * R) / N, H = arc / aspect, seg = 24, lift = Math.tan((S.lift || 0) * Math.PI / 180) * R;
    const pos = [], uv = [], idx = [];
    for (let k = 0; k < N; k++) for (let i = 0; i <= seg; i++) {
      const f = i / seg, a = ((k + f) / N) * Math.PI * 2, u = k % 2 ? u1 + (u0 - u1) * f : u0 + (u1 - u0) * f, x = Math.sin(a) * R, z = Math.cos(a) * R;
      pos.push(x, lift + S.base * H, z, x, lift - (1 - S.base) * H, z); uv.push(u, 1, u, 0);
      if (i < seg) { const b = (k * (seg + 1) + i) * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uGain: { value: S.gain }, uHaze: { value: S.haze }, uHazeColor: { value: new THREE.Color(env && env.fogColor !== undefined ? env.fogColor : 0xc0c8d8) }, uBase: { value: 1 - S.base }, uTexel: { value: new THREE.Vector2(1.6 / tex.image.width, 1.6 / tex.image.height) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2D map; uniform float uGain, uHaze, uBase; uniform vec3 uHazeColor; uniform vec2 uTexel; varying vec2 vUv;
        void main(){
          vec4 c = texture2D(map, vUv);
          // erode the cut-out a little: its soft edge carries a pale halo from the background it was cut from
          float am = min(min(texture2D(map, vUv + vec2(uTexel.x, 0.0)).a, texture2D(map, vUv - vec2(uTexel.x, 0.0)).a), min(texture2D(map, vUv + vec2(0.0, uTexel.y)).a, texture2D(map, vUv + vec2(0.0, 2.2 * uTexel.y)).a));
          float a = smoothstep(0.6, 0.96, min(c.a, am));
          if (a < 0.01) discard;
          float low = 1.0 - smoothstep(uBase, uBase + 0.32, vUv.y);      // haze sits thickest at the foot of far scenery
          vec3 col = mix(c.rgb * uGain, uHazeColor, uHaze * (0.45 + 0.55 * low));
          gl_FragColor = vec4(col, a);
        }`,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, fog: false, toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat); mesh.name = 'Backdrop'; mesh.frustumCulled = false; mesh.renderOrder = -8; mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.rotation.y = S.turn ?? 0.41;   // [lot] optional per-map turn                                           // keeps the mirror seams off the straight-ahead view
    res(mesh);
  }, undefined, () => res(null)));
}

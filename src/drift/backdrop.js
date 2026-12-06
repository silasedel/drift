// Horizon backdrops: a photographed strip of far scenery (public/drift/art/backdrop_<map>.png, transparent
// sky) wrapped around the camera behind the 3D world. The strip repeats mirrored so its ends always meet.
import * as THREE from 'three';
import { ATMOS, ATMOS_GLSL } from '../run/atmos.js';

// repeats: copies around the full circle. crop: horizontal part of the image used. base: where the ground line
// sits in the image (0 = top, 1 = bottom); that row is drawn at eye level. lift: degrees to raise the strip.
const SETUP = {
  // [gapC] The Lot: no painted skyline; a 3D city of lit towers across the harbor (far_scenery.js farSkyline, from dress_lot.js)   // [lot] towers ~13 deg tall; lifted so the water shows above the fence line; the four mirror seams sit on the pad's diagonals
  valley: { repeats: 5, base: 0.9, gain: 1.0, haze: 0.3, lift: 0.5 },
  heights: { repeats: 4, base: 0.86, gain: 1.05, haze: 0.22, lift: 1.5 },
  redrock: { repeats: 5, base: 0.85, gain: 1.0, haze: 0.2, lift: 0.3 },
  // [ring] no photo strip on the station: the horizon there is 3D megastructure and the ring band from dress_ring.js, lit by
  // the map's own sun. To bring the strip back: ring: { repeats: 6, crop: [0.145, 0.855], base: 0.9, gain: 1.5, haze: 0.0, lift: 0.0 },
  sakura: { repeats: 4, base: 0.88, gain: 1.0, haze: 0.3, lift: 0.5 },   // [td] backdrop_sakura.png: forested ridges, blossom, mist, a bay
  coast: { repeats: 4, base: 0.9, gain: 1.0, haze: 0.25, lift: 0.0 },   // [td] backdrop_coast.png: headlands and sea at sunset
  island: { repeats: 4, base: 0.9, gain: 1.0, haze: 0.2, lift: 0.0 },   // [td] backdrop_island.png: open ocean and far islands
  city: { repeats: 4, base: 0.8, gain: 0.85, haze: 0.22, lift: 0.0 },   // [cityv2] backdrop_city.png: the user's generated LA skyline (Dec 5; the bottom half of a 1536 x 1024 cut-out), its building bases at eye level, dimmed and hazed to sit behind the 3D tower field
  harbor: { repeats: 4, base: 0.9, gain: 1.0, haze: 0.0, lift: 0.0, hills: [[0.09, 0x7a8489, 0.78], [0.055, 0x6a7479, 0.62], [0.03, 0x5c656a, 0.46]] },   // [td] the far shore of the bay, low ridges lost in the sea fog (drawn: no photo strip)
  // [td] circuits have no photo strip: `hills` draws one, as soft ridge lines one behind another, each paler than the one in front.
  // Each entry: [height of the ridge as a fraction of the strip, colour, how far it has faded into the haze 0..1]
  // [gapC] Skyreach Circuit: no strip; real 3D ranges (far_scenery.js farMountains, built by dress_circuit.js)
  airfield: { repeats: 4, base: 0.9, gain: 1.0, haze: 0.25, lift: 0.0, file: true, hills: [[0.16, 0x9a8c6c, 0.75], [0.11, 0x8a7a52, 0.55], [0.07, 0x786a40, 0.32]] },   // backdrop_airfield.png when it exists, drawn ridges until then
  // [art] the user's generated strips (Dec 5): cut-outs of far scenery; base puts the eye-level row a few degrees under the skyline
  vine: { repeats: 6, base: 0.509, gain: 1.0, haze: 0.22, lift: 0.0 },       // backdrop_vine.png: Tuscan hills, cypress lines, a far hill town
  highland: { repeats: 4, base: 0.47, gain: 0.95, haze: 0.85, lift: 0.0, atmo: 12000, foot: 0.12, sat: 0.72, tint: [1.07, 1.03, 0.84] },   // [hlpolish3] less blue: desaturated and warmed toward the 3D moor and rock (sat 0.9, no tint, haze 1.0)      // backdrop_highland.png: Highland ridges, a sea loch, cloud in the glens; [bgv2] in the map's air 12 km out, its foot lost in it
  karst: { repeats: 4, base: 0.391, gain: 1.0, haze: 0.85, lift: 0.0, atmo: 2600, foot: 0.1, sat: 0.95 },       // backdrop_karst.png: far pillar forest standing in a sea of cloud; [karstv7] in the map's own air 2.6 km out (with a flat 42 % haze it stood clearer than the 3D mountains 1-3 km off, which the cloud bands had washed to flat pale shapes in front of it)
  outback: { repeats: 6, base: 0.405, gain: 1.0, haze: 1.0, lift: 0.0, atmo: 12000 },   // [bgv2] atmo     // backdrop_outback.png: gum-forest ranges, a sandstone escarpment
  pg: { repeats: 6, base: 0.436, gain: 1.0, haze: 0.8, lift: 0.0, atmo: 9000 },   // [bgv2] atmo          // backdrop_pg.png: the far edge of the plain, low hills
  cota: { repeats: 4, base: 0.9, gain: 1.0, haze: 0.2, lift: 0.0, hills: [[0.2, 0x8a8468, 0.75], [0.14, 0x7d7650, 0.55], [0.09, 0x6f6a3e, 0.32]] },
};
const R = 5200;
function hillStrip(S, env) {
  const W = 2048, H = 320, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), y0 = H * S.base;
  const haze = new THREE.Color(env && env.fogColor !== undefined ? env.fogColor : 0xc0c8d8), col = new THREE.Color();
  S.hills.forEach(([amp, hex, fade], j) => {
    col.set(hex).lerp(haze, fade); g.fillStyle = '#' + col.getHexString(THREE.SRGBColorSpace);
    const ph = j * 2.4 + 0.7, ridge = (x) => { const a = x / W * Math.PI * 2; return 0.62 + 0.2 * Math.sin(a * 2 + ph) + 0.11 * Math.sin(a * 5 + ph * 2.1) + 0.05 * Math.sin(a * 11 + ph * 3.3) + 0.02 * Math.sin(a * 23 + ph * 1.7); };
    g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 4) g.lineTo(x, y0 - H * amp * ridge(x)); g.lineTo(W, H); g.closePath(); g.fill();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function loadBackdrop(id, env) {
  const S = SETUP[id]; if (!S) return Promise.resolve(null);
  const root = (import.meta.env && import.meta.env.DEV) ? '/' : './';
  return new Promise((res) => { const build = (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    const [u0, u1] = S.crop || [0, 1], [v0, v1] = S.vcrop || [0, 1], aspect = (tex.image.width / tex.image.height) * (u1 - u0) / (v1 - v0);   // [bgv2] vcrop
    const N = S.repeats, arc = (Math.PI * 2 * R) / N, H = arc / aspect, seg = 24, lift = Math.tan((S.lift || 0) * Math.PI / 180) * R;
    const pos = [], uv = [], idx = [];
    for (let k = 0; k < N; k++) for (let i = 0; i <= seg; i++) {
      const f = i / seg, a = ((k + f) / N) * Math.PI * 2, u = k % 2 ? u1 + (u0 - u1) * f : u0 + (u1 - u0) * f, x = Math.sin(a) * R, z = Math.cos(a) * R;
      pos.push(x, lift + S.base * H, z, x, lift - (1 - S.base) * H, z); uv.push(u, 1, u, 0);
      if (i < seg) { const b = (k * (seg + 1) + i) * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    // [bgv2] S.atmo (m): the strip is hazed by the map's own atmosphere (atmos.js atFog: height fog, the sun's in-scatter and
    // the sky photo's horizon colour in that direction) as if it stood S.atmo metres out, scaled by S.haze, so it sits in the
    // same air as the 3D ranges in front of it and the sky behind it (a flat fogColor wash read as a pale glaze toward the sun).
    // S.foot (0..1 of the strip's height under the eye-level row): the strip fades into that haze below it, no cut edge.
    // S.vcrop [v0, v1]: the image rows used (0 = top); S.sat: saturation of the photo before the haze.
    const atmo = S.atmo || 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...(atmo ? ATMOS.uniforms : {}), map: { value: tex }, uGain: { value: S.gain }, uHaze: { value: S.haze }, uHazeColor: { value: new THREE.Color(env && env.fogColor !== undefined ? env.fogColor : 0xc0c8d8) }, uBase: { value: 1 - S.base }, uTexel: { value: new THREE.Vector2(1.6 / tex.image.width, 1.6 / tex.image.height) },
        uAtmo: { value: new THREE.Vector4(atmo, S.foot ?? 0, S.sat ?? 1, S.footHaze ?? 1) }, uV: { value: new THREE.Vector2(v0, v1) }, uTint: { value: new THREE.Vector3(...(S.tint || [1, 1, 1])) } },
      vertexShader: 'varying vec2 vUv0; varying vec3 vDirW; void main(){ vUv0 = uv; vDirW = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        ${atmo ? '#define BD_ATMO\n' + ATMOS_GLSL : ''}
        uniform sampler2D map; uniform float uGain, uHaze, uBase; uniform vec3 uHazeColor; uniform vec2 uTexel; uniform vec4 uAtmo; uniform vec2 uV; uniform vec3 uTint; varying vec2 vUv0; varying vec3 vDirW;
        void main(){
          vec2 vUv = vec2(vUv0.x, 1.0 - mix(uV.x, uV.y, 1.0 - vUv0.y));   // the strip's v (1 = top) mapped onto the image's cropped rows
          vec4 c = texture2D(map, vUv);
          // erode the cut-out a little: its soft edge carries a pale halo from the background it was cut from
          float am = min(min(texture2D(map, vUv + vec2(uTexel.x, 0.0)).a, texture2D(map, vUv - vec2(uTexel.x, 0.0)).a), min(texture2D(map, vUv + vec2(0.0, uTexel.y)).a, texture2D(map, vUv + vec2(0.0, 2.2 * uTexel.y)).a));
          float a = smoothstep(0.6, 0.96, min(c.a, am));
          if (a < 0.01) discard;
          float low = 1.0 - smoothstep(uBase, uBase + 0.32, vUv0.y);      // haze sits thickest at the foot of far scenery
          vec3 col;
          #ifdef BD_ATMO
          {
            vec4 atF = atFog(cameraPosition + normalize(vDirW) * uAtmo.x, cameraPosition);
            vec3 p = c.rgb * uGain; float l = dot(p, vec3(0.2126, 0.7152, 0.0722)); p = mix(vec3(l), p, uAtmo.z) * uTint;   // [hlpolish3] S.tint: graded to the map's own terrain
            float fw = (sin(vUv0.x * 23.0 + 1.3) * 0.5 + sin(vUv0.x * 61.0 + 4.1) * 0.3 + sin(vUv0.x * 157.0) * 0.2) * uAtmo.y * 0.5;   // [hlpolish3] the fade line wanders (a level edge read as a strip)
            float foot = uAtmo.y > 0.0 ? 1.0 - smoothstep(uBase - uAtmo.y + fw, uBase + 0.02 + fw, vUv0.y) : 0.0;
            col = mix(p, atF.rgb, clamp(atF.a * uHaze * (0.7 + 0.3 * low) + foot * uAtmo.w, 0.0, 1.0));
          }
          #else
          col = mix(c.rgb * uGain, uHazeColor, uHaze * (0.45 + 0.55 * low));
          #endif
          gl_FragColor = vec4(col, a);
        }`,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, fog: false, toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat); mesh.name = 'Backdrop'; mesh.frustumCulled = false; mesh.renderOrder = -8; mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.rotation.y = S.turn ?? 0.41;   // [lot] optional per-map turn                                           // keeps the mirror seams off the straight-ahead view
    res(mesh);
  }; if (S.hills && !S.file) build(hillStrip(S, env)); else new THREE.TextureLoader().load(root + 'drift/art/backdrop_' + id + '.png', build, undefined, () => (S.hills ? build(hillStrip(S, env)) : res(null))); });
}

// [hlpolish] Highland Pass: sun shafts through the gaps in the cloud deck, like the map's card art (public/drift/art/load_highland.jpg):
// a few long soft beams falling along the sun's direction onto the loch and the far hills. Authored, cheap: each is one
// camera-facing quad stretched along its beam (turned about the beam's own axis toward the eye), drawn additively with a
// streaked, soft-edged profile, brightest looking toward the sun (forward scattering) and faint away from it, faded near
// the camera, and breathing slowly as the cloud gaps open and close. The screen-space rays of the haze pass (looks sunRays)
// still work on top where the sun itself is in view. No depth write: hills in front of a beam hide it.
import * as THREE from 'three';
import { hash } from './dress_kit.js';

function shaftTexture() {
  const W = 128, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H);
  // [gi2] soft volumes, not a bar code: the profile across a beam was six sines up to 14 cycles, so each beam drew a dozen
  // thin hard lines (the 'vertical streaks' over the loch and the far hills), and its top was cut off at 35 % in mid-air
  // (short streaks hanging in the sky). Now two broad swells across it, and it fades in from nothing under the cloud base.
  const streak = (u) => 0.5 + 0.3 * Math.sin(u * 1.3 * 6.283 + 0.7) + 0.2 * Math.sin(u * 2.1 * 6.283 + 2.9);
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / (W - 1), v = y / (H - 1);   // v 0 = top (the cloud gap) .. 1 = the ground
    const edge = Math.exp(-Math.pow((u - 0.5) / 0.24, 2)) * ss(0, 0.12, Math.min(u, 1 - u)), along = ss(0.0, 0.35, v) * (1 - ss(0.55, 1.0, v) * 0.65);
    const a = edge * along * (0.7 + 0.45 * streak(u + v * 0.04));
    const o = (y * W + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = Math.max(0, Math.min(255, a * 255));
  }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

export function sunShafts(level, o = {}) {
  const env = level.env || level.def.env || {}, sun = (env.sunDir ? env.sunDir.clone() : new THREE.Vector3(0.1, 0.45, 0.9)).normalize();
  const T = level.terrain, tr = level.track, road = level.road, lochY = tr.lochY ?? 0;
  // where: round the loch section's middle, out toward the sun's bearing, over the water and the far hills
  const loch = (tr.tags || []).filter((g) => g.tag === 'loch'), sMid = loch.length ? (loch[0].s0 + loch[loch.length - 1].s1) / 2 : (road.sStart + road.sFinish) / 2;
  const c0 = road.pose(sMid, 0, {}), az = Math.atan2(sun.x, sun.z), n = o.n ?? 7, beams = [];
  for (let k = 0; k < n; k++) {
    const a = az + (hash(k * 3.1 + 0.4) - 0.5) * 1.9, d = 900 + hash(k * 5.7) * 2600, x = c0.x + Math.sin(a) * d, z = c0.z + Math.cos(a) * d;
    let gy = T ? T.height(x, z) : lochY; if (!Number.isFinite(gy) || gy < lochY) gy = lochY;
    beams.push({ x, y: gy, z, w: 200 + hash(k * 9.3) * 300, top: lochY + 700 + hash(k * 2.2) * 400, ph: hash(k * 4.4) * 6.28, k: 0.6 + hash(k * 6.6) * 0.5 });   // [gi2] w 200-500 m (110-330 m read as lines at 1-3 km)
  }
  const pos = [], uv = [], aB = [], aT = [], idx = [];
  beams.forEach((b, i) => {
    const L = (b.top - b.y) / Math.max(sun.y, 0.15), tx = b.x + sun.x * L, ty = b.top, tz = b.z + sun.z * L;   // the top: up the sun's ray to the cloud base
    for (const [v, px, py, pz] of [[0, tx, ty, tz], [1, b.x, b.y, b.z]]) for (const u of [0, 1]) { pos.push(px, py, pz); uv.push(u, v); aB.push(b.w, b.ph, b.k, u * 2 - 1); }
    const q = i * 4; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aB', new THREE.Float32BufferAttribute(aB, 4)); g.setIndex(idx);
  const col = new THREE.Color(env.fogSun ?? 0xfff0d8).lerp(new THREE.Color(env.sunColor ?? 0xffe4c0), 0.5);
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: shaftTexture() }, uSun: { value: sun }, uCol: { value: col }, uT: { value: 0 }, uK: { value: o.strength ?? 0.27 } },   // [gi2] 0.34: the broader beams carry more light
    vertexShader: /* glsl */`
      attribute vec4 aB; uniform vec3 uSun; varying vec2 vUv; varying float vK; varying vec3 vW;
      void main(){
        vUv = uv; vK = aB.z;
        vec3 axis = normalize(-uSun), toCam = normalize(cameraPosition - position), side = normalize(cross(axis, toCam));
        vec3 w = position + side * aB.w * aB.x * 0.5;   // aB: width, phase, strength, side (-1 / +1)
        vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform vec3 uSun, uCol; uniform float uT, uK; varying vec2 vUv; varying float vK; varying vec3 vW;
      void main(){
        float a = texture2D(map, vUv).a;
        vec3 vd = normalize(vW - cameraPosition); float fwd = pow(max(dot(vd, uSun), 0.0), 4.0);
        float d = length(vW - cameraPosition), near = smoothstep(150.0, 600.0, d);
        float breathe = 0.55 + 0.45 * sin(uT * 0.05 + vK * 11.0) * sin(uT * 0.031 + vK * 5.0);
        float k = a * near * breathe * vK * uK * (0.18 + 1.6 * fwd);
        gl_FragColor = vec4(uCol * k, 1.0);
      }`,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, toneMapped: false,
  });
  const m = new THREE.Mesh(g, mat); m.name = 'highland:sunshafts'; m.frustumCulled = false; m.renderOrder = 5; level.root.add(m);
  level.updaters.push((dt, t) => { mat.uniforms.uT.value = t || 0; });
  return beams.length;
}

// DRIFT WORLD — spindrift [atmo]: snow torn off the ridge crests by the wind and streamed out downwind as long, thinning
// banners, lit from behind by the sun (forward scattering: a backlit plume glows). Glacier Pass, high / ultra.
//
//   const sd = new Spindrift(scene); sd.build(level, { wind: Vector3, count }); sd.update(t, wind); sd.setOn(bool)
//
// The crests are found on the CPU from the baked terrain heights (local maxima well above the road, spread apart, in view
// range of the course). Each plume is one camera-facing quad whose long axis follows the wind as seen from the camera;
// the banner itself is noise streamed along the wind (two octaves of the shared cloud noise), gusting per crest.
import * as THREE from 'three';
import { ATMOS, ATMOS_GLSL } from '../../run/atmos.js';
import { noiseTexture } from '../../world/sky.js';

const VERT = /* glsl */`
attribute vec4 aP;                  // crest x, y, z, seed
attribute vec4 aQ;                  // length m, height m, strength, -
uniform vec3 uWindDir;
varying vec2 vUv; varying vec4 vQ; varying vec3 vW; varying float vSeed;
void main(){
  vec3 vd = normalize(aP.xyz - cameraPosition);
  vec3 R = normalize(cross(vec3(0.0, 1.0, 0.0), vd));
  float along = dot(uWindDir, R), sgn = along >= 0.0 ? 1.0 : -1.0;
  float L = aQ.x * max(abs(along), 0.35);
  vec2 q = position.xy + 0.5;                                    // 0..1
  vec3 w = aP.xyz + R * sgn * (q.x * L - L * 0.06) + vec3(0.0, q.y * aQ.y - aQ.y * 0.3, 0.0) + uWindDir * aQ.x * 0.05 * q.x;
  w.y -= q.x * q.x * aQ.y * 0.25;                                // the banner sags as it thins out over the lee
  vUv = q; vQ = aQ; vW = w; vSeed = aP.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const FRAG = /* glsl */`
uniform sampler2D tNoise; uniform float uTime, uSpeed, uOn; uniform vec3 uSunCol, uAmbCol;
varying vec2 vUv; varying vec4 vQ; varying vec3 vW; varying float vSeed;
${ATMOS_GLSL}
void main(){
  float u = vUv.x, v = vUv.y;
  float mid = 0.3 + 0.28 * u, wid = 0.08 + 0.24 * u;
  float env = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.3, 1.0, u)) * exp(-pow((v - mid) / wid, 2.0));
  vec2 p = vec2(u * vQ.x / 70.0 - uTime * uSpeed / 70.0 + vSeed * 7.0, v * vQ.y / 34.0 + vSeed * 3.0);
  float n = texture2D(tNoise, p * vec2(0.35, 0.5)).r * 0.6 + texture2D(tNoise, p * vec2(1.1, 1.6) + vec2(-uTime * uSpeed / 160.0, 0.0)).g * 0.4;
  float gust = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (0.21 + 0.07 * fract(vSeed * 13.0)) + vSeed * 40.0 - u * 3.0), 2.0);
  float d = env * smoothstep(0.38, 0.78, n) * gust * vQ.z * uOn;
  if (d < 0.003) discard;
  vec3 vd = normalize(vW - cameraPosition); float cs = dot(vd, uAtSunDir), g = 0.7;
  float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cs, 1.5) * 0.0796;
  vec3 col = uSunCol * atSunVis(vW + vec3(0.0, 4.0, 0.0)) * (0.55 + 2.2 * hg) + uAmbCol;
  vec4 f = atFog(vW, cameraPosition); col = mix(col, f.rgb, f.a);
  float a = min(d * 0.75, 0.85);
  gl_FragColor = vec4(col * a, a);
}`;

export class Spindrift {
  constructor(scene) {
    this.scene = scene; this.mesh = null; this.on = true;
    this.uniforms = { tNoise: { value: noiseTexture() }, uTime: { value: 0 }, uSpeed: { value: 14 }, uOn: { value: 1 }, uWindDir: { value: new THREE.Vector3(1, 0, 0) },
      uSunCol: { value: new THREE.Color(1, 1, 1) }, uAmbCol: { value: new THREE.Color(0.3, 0.3, 0.3) }, ...ATMOS.uniforms };
  }
  clear() { if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh = null; } }
  /** level: the loaded level (terrain + track). o: { wind: Vector3 (m/s), count, sunColor, ambient } */
  build(level, o = {}) {
    this.clear();
    const T = level.terrain, tr = level.track; if (!T || !T.heights || !tr) return 0;
    const cell = 40, minY = tr.bounds.minY, x0 = T.ox, z0 = T.oz, nx = Math.floor(T.nx * T.cell / cell), nz = Math.floor(T.nz * T.cell / cell);
    const H = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = T.height(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell);
    // distance to the course (coarse): crests between 250 m and 2.2 km of the road, high above it
    const pts = []; for (let s = tr.s0; s < tr.s1; s += 60) pts.push([tr.x(s), tr.y(s), tr.z(s)]);
    const cand = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {   // the rim counts too: the valley walls crest at the edge of the bake
      const h = H[j * nx + i]; let top = true;
      for (let b = -2; b <= 2 && top; b++) for (let a = -2; a <= 2; a++) { const ii = i + a, jj = j + b; if ((a || b) && ii >= 0 && jj >= 0 && ii < nx && jj < nz && H[jj * nx + ii] > h) { top = false; break; } }
      if (!top) continue;
      const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell; let dmin = 1e9, yRoad = minY;
      for (const p of pts) { const d = Math.hypot(p[0] - x, p[2] - z); if (d < dmin) { dmin = d; yRoad = p[1]; } }
      if (dmin < 220 || dmin > 2200 || h - yRoad < 140) continue;
      cand.push({ x, y: h, z, k: h - yRoad - dmin * 0.05 });
    }
    cand.sort((a, b) => b.k - a.k);
    const pick = [];
    for (const c of cand) { if (pick.length >= (o.count || 16)) break; if (pick.every((p) => Math.hypot(p.x - c.x, p.z - c.z) > 240)) pick.push(c); }
    if (!pick.length) return 0;
    const quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
    g.setIndex(quad.index); g.setAttribute('position', quad.attributes.position);
    const P = new Float32Array(pick.length * 4), Q = new Float32Array(pick.length * 4);
    pick.forEach((c, i) => { const r = ((i * 0.6180339) % 1); P.set([c.x, c.y + 2, c.z, r], i * 4); Q.set([260 + 220 * r, 70 + 50 * ((r * 7.3) % 1), 0.75 + 0.5 * ((r * 3.1) % 1), 0], i * 4); });
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(Q, 4)); g.instanceCount = pick.length;
    const k = 1 / Math.PI;
    if (o.sunColor) this.uniforms.uSunCol.value.copy(o.sunColor).multiplyScalar(k);
    if (o.ambient) this.uniforms.uAmbCol.value.copy(o.ambient).multiplyScalar(k);
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, premultipliedAlpha: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'FxSpindrift'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.matrixAutoUpdate = false; this.mesh.userData.fxMainOnly = true;
    this.mesh.visible = this.on;
    this.scene.add(this.mesh);
    if (o.wind) this.update(0, o.wind);
    return pick.length;
  }
  setOn(on) { this.on = !!on; if (this.mesh) this.mesh.visible = this.on; }
  update(t, wind) {
    if (!this.mesh) return;
    this.uniforms.uTime.value = t;
    if (wind) { const l = Math.hypot(wind.x, wind.z) || 1; this.uniforms.uWindDir.value.set(wind.x / l, 0, wind.z / l); this.uniforms.uSpeed.value = 4 + l * 3.2; }   // the wind on the crests is several times the wind at the road
  }
  dispose() { this.clear(); }
}

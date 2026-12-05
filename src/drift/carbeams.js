// FULL LOCK — light shafts from the car's lamps: the head-lamp beams, and the tail / brake / reverse glow behind the car,
// visible in the air wherever a map has fog, haze, mist, snow or night damp. Plain scene meshes (no post pass), so TAA, motion
// blur and the tone curve treat them like any other transparent surface.
//
//   const beams = new CarBeams(model);                // model from loadCar() (carmodel.js)
//   beams.update(dt, { env, camera, show, brake, reverse });   // after the car is posed; env = level.env (looks.js values)
//   beams.dispose();
//
// Each beam is a bounding cone mesh (front faces only, or back faces with the camera inside it). Its fragment shader
// intersects the view ray with the exact elliptical cone analytically, clips the chord to the ground plane under the car,
// the lamp and the beam's reach (all linear in t, so the clip has no hard line on screen), and integrates the in-scattered
// light along it in a few jittered steps (TAA averages them): angular falloff to zero at the cone edge, a low-beam cutoff,
// inverse-square-ish falloff with distance, forward scattering toward the camera, and slowly drifting density in world space.
// Intensity = the lamp state x lamp damage (carmodel.js lampDamage) x the map's air (fog density, mist, haze, halo, snow).
import * as THREE from 'three';

const VS = /* glsl */`
  varying vec3 vPos;
  void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FS = /* glsl */`
  uniform mat4 uToBeam; uniform mat4 uCarMat; uniform vec3 uCam; uniform vec3 uAxis; uniform vec3 uCol;
  uniform vec4 uZ;        // near, far, fade start, near fade length (m along the axis)
  uniform vec4 uShape;    // edge softness start (0..1 of the radius), brightness above the axis, distance falloff, phase g
  uniform vec2 uT;        // time, frame
  uniform float uExt;     // extinction of the air (1/m): thick fog swallows the beam within a few car lengths
  uniform float uInside;
  varying vec3 vPos;
  float bHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float bNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(bHash(i), bHash(i + vec3(1, 0, 0)), f.x), mix(bHash(i + vec3(0, 1, 0)), bHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(bHash(i + vec3(0, 0, 1)), bHash(i + vec3(1, 0, 1)), f.x), mix(bHash(i + vec3(0, 1, 1)), bHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  void clipT(inout float t0, inout float t1, float a, float b) {        // keep a * t + b >= 0
    if (abs(a) < 1e-6) { if (b < 0.0) t1 = -1.0; return; }
    float r = -b / a; if (a > 0.0) t0 = max(t0, r); else t1 = min(t1, r);
  }
  void main() {
    if (gl_FrontFacing == (uInside > 0.5)) discard;
    vec3 rd = normalize(vPos - uCam);
    vec3 o = (uToBeam * vec4(uCam, 1.0)).xyz, d = (uToBeam * vec4(rd, 0.0)).xyz;   // beam space, scaled to a 45 deg round cone
    float a = d.x * d.x + d.y * d.y - d.z * d.z, b = 2.0 * (o.x * d.x + o.y * d.y - o.z * d.z), c = o.x * o.x + o.y * o.y - o.z * o.z;
    float t0 = 0.0, t1 = 1e4;
    if (abs(a) < 1e-5) clipT(t0, t1, -b, -c);
    else {
      float disc = b * b - 4.0 * a * c;
      if (disc < 0.0) { if (a > 0.0) discard; }
      else {
        float sq = sqrt(disc), r1 = (-b - sq) / (2.0 * a), r2 = (-b + sq) / (2.0 * a), lo = min(r1, r2), hi = max(r1, r2);
        if (a > 0.0) { t0 = max(t0, lo); t1 = min(t1, hi); } else if (d.z > 0.0) t0 = max(t0, hi); else t1 = min(t1, lo);
      }
    }
    clipT(t0, t1, d.z, o.z - uZ.x); clipT(t0, t1, -d.z, uZ.y - o.z);    // from the lamp to the beam's reach
    clipT(t0, t1, rd.y, uCam.y);                                          // above the ground under the car (car space y = 0)
    if (t1 <= t0) discard;
    const int N = 10;
    float L = t1 - t0, jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uT.y * 0.618034), sum = 0.0;
    vec3 wind = vec3(0.31, 0.04, 0.17) * uT.x;
    for (int i = 0; i < N; i++) {
      float t = t0 + L * (float(i) + jit) / float(N);
      vec3 p = o + d * t; float z = max(p.z, 1e-3), r = length(p.xy) / z;
      float ang = 1.0 - smoothstep(uShape.x, 1.0, r); ang = ang * ang + 0.25 * exp(-r * r * 9.0);   // soft edge, a gentle hot core [polishU] (0.6: a bright rod down the middle)
      ang *= mix(1.0, uShape.y, smoothstep(-0.25, 0.6, p.y / z));         // low beam: the cutoff keeps the light below the axis
      float fall = (1.0 - smoothstep(uZ.z, uZ.y, z)) * smoothstep(uZ.x, uZ.x + uZ.w, z) / (1.0 + z * z * uShape.z);
      vec3 pc = uCam + rd * t;
      float hg = smoothstep(0.0, 0.35, pc.y);
      vec3 pw = (uCarMat * vec4(pc, 1.0)).xyz;
      float n = bNoise(pw * 0.45 + wind) * 0.6 + bNoise(pw * 1.5 - wind * 1.6) * 0.4;
      sum += ang * fall * hg * (0.35 + 1.1 * n * n) * exp(-uExt * (z + t));   // [polishU] drifting density, less contrast (was 0.12 + 1.9 n^2)
    }
    sum *= L / float(N);
    // [polishU] Henyey-Greenstein, normalised (isotropic = 1): droplets scatter forward, so a beam seen from behind or the side
    // (the chase camera, a car passing) is faint and one shining toward the camera glows. The old unnormalised lobe gave back
    // and side scatter 0.4-1.0 of the forward glow: from the chase camera the two cones stacked into a white cloud over the
    // bonnet, and side-on they read as a milky 30 m slab on the road.
    float g = uShape.w, ct = dot(uAxis, -rd), ph = min(4.0, (1.0 - g * g) / pow(max(1e-3, 1.0 + g * g - 2.0 * g * ct), 1.5));
    float v = sum * ph;
    gl_FragColor = vec4(uCol * v / (1.0 + 0.3 * v), 1.0);             // soft knee: looking down the beam glows, never clips
  }`;

// [polishU] the head beams' in-scatter against the lit road: in damp night air (beamAir ~0.4) the cone is a faint shaft a few
// per cent of the road it lights; in real fog (beamAir 1.5+) it carries the frame. Measured from fixed views (dev/polishu.mjs --beams).
const BEAM_K = 0.3;
const _c = new THREE.Vector3(), _q = new THREE.Vector3(), _m = new THREE.Matrix4(), WHITE = new THREE.Color(1, 0.97, 0.94);
// beam frame: apex, unit axis, half angles (rad) across and up, reach (m)
function makeBeam(apex, axis, tanH, tanV, near, far, shape) {
  const z = axis.clone().normalize(), x = new THREE.Vector3(0, 1, 0).cross(z); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize();
  const y = new THREE.Vector3().crossVectors(z, x).normalize();
  const B = new THREE.Matrix4().makeBasis(x, y, z).setPosition(apex);           // beam frame -> car
  const toBeam = new THREE.Matrix4().makeScale(1 / tanH, 1 / tanV, 1).multiply(new THREE.Matrix4().copy(B).invert());
  // a bounding cone a little wider than the exact one (its edge is soft inside the mesh), axis along the beam
  const k = 1.12, r0 = near * k + 0.03, r1 = far * k;
  const geo = new THREE.CylinderGeometry(r1, r0, far - near, 20, 1, false);
  geo.rotateX(Math.PI / 2); geo.translate(0, 0, (near + far) / 2);             // cylinder +Y (top = far end) -> beam +Z
  geo.scale(tanH, tanV, 1).applyMatrix4(B);
  geo.deleteAttribute('uv'); geo.deleteAttribute('normal'); geo.computeBoundingSphere();
  const U = {
    uToBeam: { value: toBeam }, uCarMat: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uAxis: { value: z.clone() }, uCol: { value: new THREE.Vector3() },
    uZ: { value: new THREE.Vector4(near, far, far * 0.3, 0.35) }, uShape: { value: new THREE.Vector4(...shape) }, uT: { value: new THREE.Vector2() }, uInside: { value: 0 }, uExt: { value: 0.01 },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: U, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false, fog: false });
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'lampBeam'; mesh.renderOrder = -1; mesh.castShadow = mesh.receiveShadow = false; mesh.raycast = () => {};
  mesh.userData = { tanH, tanV, near, far: far * k, toBeam, noShadow: true };
  return mesh;
}

// how much the map's air scatters (looks.js env): fog, ground mist, lamp halo (night damp), snow. Override: env.beamAir
export function beamAir(env = {}) {
  if (env.beamAir !== undefined) return env.beamAir;
  const a = (env.fogUniform || 0) * 1500 + (env.fogDensity || 0) * 90 + (env.mist || 0) * 35 + (env.halo || 0) * 0.55 + (env.roadSnow ? 0.25 : 0) + (env.haze || 0) * 0.02;
  return Math.min(2.5, a);
}

export class CarBeams {
  constructor(model) {
    this.model = model; this.root = model.root; this.t = 0; this.frame = 0; this.gain = 1;
    this.group = new THREE.Group(); this.group.name = 'lampBeams'; this.root.add(this.group);
    const e = model.entry || {}, sp = model.lampSpots;
    let head = sp && sp.head && sp.head.filter(Boolean).length === 2 ? sp.head.map((p) => new THREE.Vector3(p[0], p[1], p[2])) : (model.headlights || []).slice(0, 2);
    const tail = (sp && sp.tail && sp.tail.filter(Boolean).length === 2 ? sp.tail.map((p) => new THREE.Vector3(p[0], p[1], p[2]))
      : model.taillights && model.taillights.length ? model.taillights : (e.lampGlow && e.lampGlow.tail || []).map((p) => new THREE.Vector3(p[0], p[1], p[2]))).slice(0, 2);
    this.head = head.map((p) => {
      const ax = new THREE.Vector3(Math.sign(p.x) * 0.025, -0.028, -1), back = 0.4;
      return makeBeam(p.clone().addScaledVector(ax.clone().normalize(), -back), ax, 0.34, 0.13, back + 0.02, 34, [0.45, 0.35, 0.0035, 0.7]);   // [polishU] g 0.45 -> 0.7 (haze droplets)
    });
    this.tail = tail.map((p) => {
      const ax = new THREE.Vector3(Math.sign(p.x) * 0.08, -0.2, 1), back = 0.18;
      return makeBeam(p.clone().addScaledVector(ax.clone().normalize(), -back), ax, 0.5, 0.32, back + 0.02, 5.5, [0.25, 0.75, 0.1, 0.35]);
    });
    for (const m of [...this.head, ...this.tail]) { m.userData.x = m.geometry.boundingSphere.center.x; this.group.add(m); }
    this.group.visible = false;
    this._tc = new THREE.Color();
  }

  update(dt, ctx = {}) {
    const M = this.model; if (!M) return;
    this.t += dt; this.frame = (this.frame + 1) % 1024;
    const air = beamAir(ctx.env) * this.gain, cam = ctx.camera;
    const on = !!cam && !ctx.show && air > 0.02;
    this.group.visible = on; if (!on) return;
    const L = M.lights || { head: 1, brake: 0, reverse: 0 }, D = M.lampDamage || { head: [1, 1], tail: [1, 1] };
    this.root.updateMatrixWorld();
    _m.copy(this.root.matrixWorld).invert(); _c.copy(cam.position).applyMatrix4(_m);         // camera in car space
    const day = ctx.night ? 1.7 : 0.04 + 0.08 * Math.min(air, 2.5), ext = 0.01 + air * 0.03;            // by day the lamps are lost in the daylight but for fog   // [coll] was 0.25 + 0.2 x air: at dusk on Sakura the two beams laid a pale 34 m slab over the road ahead of a parked car (lines washed out, a hard far edge)
    const head = day * (L.head || 0), brake = ctx.brake ?? L.brake ?? 0, rev = (ctx.reverse ?? L.reverse) ? 1 : 0;
    const set = (m, col, k) => {
      const U = m.material.uniforms; U.uCarMat.value.copy(this.root.matrixWorld); U.uCam.value.copy(_c); U.uT.value.set(this.t, this.frame); U.uExt.value = ext;
      U.uCol.value.set(col.r, col.g, col.b).multiplyScalar(k * air);
      // camera inside the bounding cone: draw its back faces instead
      const q = _q.copy(_c).applyMatrix4(m.userData.toBeam), ud = m.userData;
      U.uInside.value = q.z > ud.near - 0.05 && q.z < ud.far && Math.hypot(q.x, q.y) < q.z * 1.12 + 0.05 ? 1 : 0;
      m.visible = k > 0.002;
    };
    const hc = this._hc || (this._hc = new THREE.Color(M.entry?.lampGlow?.headColor || '#fff3e0'));
    for (const m of this.head) set(m, hc, 2.4 * BEAM_K * head * D.head[m.userData.x < 0 ? 0 : 1]);   // [polishU] BEAM_K
    const tc = this._tc.setRGB(1, 0.06, 0.02).lerp(WHITE, rev), tk = (rev ? 0.35 : 0.035 + brake * 0.25) * (ctx.night ? 1 : 0.3);
    for (const m of this.tail) set(m, tc, tk * D.tail[m.userData.x < 0 ? 0 : 1]);
  }

  dispose() {
    for (const m of [...this.head, ...this.tail]) { m.geometry.dispose(); m.material.dispose(); }
    this.group.removeFromParent(); this.model = null;
  }
}

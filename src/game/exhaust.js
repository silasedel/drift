import * as THREE from 'three';
import { cloudTexture, glowTexture } from '../core/textures.js';

// Realistic-ish jet exhaust: layered afterburner plumes with shock diamonds, hot nozzle glow,
// exhaust light, contrail smoke, and a transonic vapor cone.

const plumeVS = /* glsl */`
  varying vec2 vUv; varying float vFres;
  void main(){
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * normal);
    vFres = abs(dot(n, normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
  }`;
const plumeFS = /* glsl */`
  uniform float uTime, uThrottle, uBoost, uLayer, uSeed;
  uniform vec3 uCore, uMid, uTail;
  varying vec2 vUv; varying float vFres;
  float h(float x){ return fract(sin(x * 127.1 + uSeed) * 43758.5453); }
  float n1(float x){ float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.0), f * f * (3.0 - 2.0 * f)); }
  void main(){
    float t = vUv.y;                       // 0 at nozzle → 1 at plume tip
    float body = pow(vFres, 1.6 + uLayer * 1.5);
    float flick = 0.78 + 0.22 * n1(t * 9.0 - uTime * 38.0) + 0.12 * n1(t * 23.0 - uTime * 61.0);
    float fadeTip = pow(1.0 - t, 1.4 + uLayer);
    float fadeBase = smoothstep(0.0, 0.04, t);
    // shock diamonds (mach disks) during afterburner
    float dPhase = t * 7.0 - uTime * 0.6;
    float diamonds = pow(0.5 + 0.5 * cos(dPhase * 6.2831), 10.0) * (1.0 - t) * uBoost;
    vec3 col = mix(uCore, uMid, smoothstep(0.0, 0.35, t));
    col = mix(col, uTail, smoothstep(0.3, 0.95, t) * (0.3 + 0.7 * uBoost));
    float inten = body * fadeTip * fadeBase * flick * (0.1 + uThrottle * 0.22 + uBoost * 0.55);
    col *= inten;
    col += vec3(1.0, 0.9, 0.75) * diamonds * body * 0.85;
    gl_FragColor = vec4(col, 1.0);
  }`;

function plumeGeometry(r0, r1) {
  // open cylinder tapering from nozzle radius r0 to r1, length 1 along +Z, bulging slightly
  const g = new THREE.CylinderGeometry(r1, r0, 1, 20, 12, true);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, 0.5);
  const P = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < P.count; i++) {
    const z = P.getZ(i);
    const bulge = 1 + Math.sin(Math.min(1, z) * Math.PI) * 0.25;
    P.setX(i, P.getX(i) * bulge); P.setY(i, P.getY(i) * bulge);
    uv.setY(i, z); // along-length coordinate
  }
  g.computeVertexNormals();
  return g;
}

export class Exhaust {
  constructor(ship, scene) {
    this.ship = ship; this.scene = scene;
    this.group = new THREE.Group();
    const ud = ship.userData;
    this.nozzles = ud.engines;
    this.r = ud.nozzleR || 0.35;
    this.plumes = [];
    this.uniforms = [];
    const mk = (layer, rMul, core, mid, tail) => {
      const u = { uTime: { value: 0 }, uThrottle: { value: 0.5 }, uBoost: { value: 0 }, uLayer: { value: layer }, uSeed: { value: Math.random() * 100 },
        uCore: { value: new THREE.Color(core) }, uMid: { value: new THREE.Color(mid) }, uTail: { value: new THREE.Color(tail) } };
      this.uniforms.push(u);
      return new THREE.ShaderMaterial({ uniforms: u, vertexShader: plumeVS, fragmentShader: plumeFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    };
    for (const n of this.nozzles) {
      const holder = new THREE.Group(); holder.position.copy(n); this.group.add(holder);
      const outer = new THREE.Mesh(plumeGeometry(this.r * 1.0, this.r * 0.25), mk(0, 1, 0x7aa0ff, 0x4a58d8, 0xff7a2a));
      const inner = new THREE.Mesh(plumeGeometry(this.r * 0.75, this.r * 0.1), mk(1, 1, 0xd8e6ff, 0x8aa8ff, 0xffb060));
      outer.renderOrder = 12; inner.renderOrder = 13;
      holder.add(outer); holder.add(inner);
      // hot nozzle disc
      const disc = new THREE.Mesh(new THREE.CircleGeometry(this.r * 0.95, 24), new THREE.MeshBasicMaterial({ color: 0xff7a30, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      disc.position.z = -0.02; holder.add(disc);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffa060, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      glow.scale.setScalar(this.r * 5); glow.position.z = 0.2; holder.add(glow);
      this.plumes.push({ holder, outer, inner, disc, glow });
    }
    ship.add(this.group);
    // exhaust light (lights nearby terrain when skimming)
    this.light = new THREE.PointLight(0xff8a40, 0, 60, 2);
    this.light.position.set(0, 0, (this.nozzles[0] ? this.nozzles[0].z : 4) + 2);
    ship.add(this.light);
    // vapor cone (transonic)
    const vcU = { uTime: { value: 0 }, uAmt: { value: 0 } };
    this.vapor = new THREE.Mesh(
      (() => { const g = new THREE.CylinderGeometry(ud.vaporR || 3.2, (ud.vaporR || 3.2) * 0.35, (ud.vaporLen || 6), 32, 1, true); g.rotateX(Math.PI / 2); return g; })(),
      new THREE.ShaderMaterial({
        uniforms: vcU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `varying vec3 vN; varying vec3 vV; varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
        fragmentShader: `uniform float uTime, uAmt; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
          float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
          void main(){ float fr = 1.0 - abs(dot(vN, vV)); float s = n(vec2(vUv.x*24.0, vUv.y*6.0 - uTime*30.0))*0.6 + n(vec2(vUv.x*60.0, vUv.y*14.0 + uTime*20.0))*0.4;
            float a = uAmt * smoothstep(0.15, 0.9, fr) * smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.6, vUv.y) * (0.35 + s*0.65);
            gl_FragColor = vec4(vec3(0.95, 0.97, 1.0), a * 0.55); }`,
      }));
    this.vapor.position.z = ud.vaporZ ?? -0.5;
    this.vapor.visible = false;
    this.vaporU = vcU;
    ship.add(this.vapor);
    this.strobeT = 0;
  }
  dispose() { this.ship.remove(this.group); this.ship.remove(this.light); this.ship.remove(this.vapor); }

  update(dt, t, s) {
    // s: { throttle, boost(0..1 smoothed), speed01, alive, visible }
    const L = 0.8 + s.throttle * 1.6 + s.boost * 5.5;          // plume length (m, ship units)
    const W = 0.9 + s.boost * 0.25;
    for (const p of this.plumes) {
      p.outer.scale.set(W, W, L * (0.95 + Math.random() * 0.1));
      p.inner.scale.set(1, 1, L * 0.55 * (0.9 + Math.random() * 0.2));
      p.disc.material.color.setRGB(1.0, 0.45 + s.throttle * 0.25 + s.boost * 0.3, 0.2 + s.boost * 0.5).multiplyScalar(0.45 + s.throttle * 0.5 + s.boost * 0.9);
      p.glow.scale.setScalar(this.r * (1.8 + s.throttle * 1.2 + s.boost * 2.6));
      p.glow.material.opacity = 0.25 + s.boost * 0.3;
    }
    for (const u of this.uniforms) { u.uTime.value = t; u.uThrottle.value = s.throttle; u.uBoost.value = s.boost; }
    this.light.intensity = s.visible ? (s.throttle * 8 + s.boost * 60) : s.boost * 25;
    this.group.visible = s.alive;
    const vap = Math.max(0, (s.speed01 - 0.9) / 0.1);
    this.vaporU.uAmt.value += (vap - this.vaporU.uAmt.value) * Math.min(1, dt * 6);
    this.vaporU.uTime.value = t;
    this.vapor.visible = this.vaporU.uAmt.value > 0.02 && s.alive;
  }
}

// ---------- Contrail / exhaust smoke (normal-blended, sun-lit billboards) ----------
export class Smoke {
  constructor(scene, max = 700) {
    this.max = max;
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.uv = base.attributes.uv;
    this.pos = new Float32Array(max * 4); this.aux = new Float32Array(max * 2);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max); this.grow = new Float32Array(max); this.a0 = new Float32Array(max);
    this.iPos = new THREE.InstancedBufferAttribute(this.pos, 4).setUsage(THREE.DynamicDrawUsage);
    this.iAux = new THREE.InstancedBufferAttribute(this.aux, 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.iPos); g.setAttribute('iAux', this.iAux);
    g.instanceCount = max;
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uMap: { value: cloudTexture(9) }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(0.6, 0.65, 0.75) },
    }]);
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, fog: true,
      vertexShader: /* glsl */`
        #include <fog_pars_vertex>
        attribute vec4 iPos; attribute vec2 iAux; varying vec2 vUv; varying float vA; varying float vLit;
        uniform vec3 uSun;
        void main(){
          vUv = uv; vA = iAux.x;
          vec4 mvPosition = viewMatrix * vec4(iPos.xyz, 1.0);
          float c = cos(iAux.y), s = sin(iAux.y);
          vec2 p = position.xy * iPos.w; mvPosition.xy += vec2(c*p.x - s*p.y, s*p.x + c*p.y);
          vec3 sunV = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
          vLit = 0.5 + 0.5 * dot(normalize(vec3(position.xy, 0.6)), sunV);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <fog_pars_fragment>
        uniform sampler2D uMap; uniform vec3 uSunColor, uAmb; varying vec2 vUv; varying float vA; varying float vLit;
        void main(){
          vec4 t = texture2D(uMap, vUv);
          vec3 col = uAmb * 0.85 + uSunColor * vLit * 0.55;
          gl_FragColor = vec4(col * (0.8 + t.r * 0.25), t.a * vA);
          if (gl_FragColor.a < 0.004) discard;
          #include <fog_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 9;
    scene.add(this.mesh);
    this.cursor = 0;
  }
  setLighting(sunDir, sunColor, amb) { this.uniforms.uSun.value.copy(sunDir); this.uniforms.uSunColor.value.set(sunColor); this.uniforms.uAmb.value.set(amb); }
  emit(p, v, size, life, alpha, grow) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.max;
    this.pos[i * 4] = p.x; this.pos[i * 4 + 1] = p.y; this.pos[i * 4 + 2] = p.z; this.pos[i * 4 + 3] = size;
    this.vel[i * 3] = v.x; this.vel[i * 3 + 1] = v.y; this.vel[i * 3 + 2] = v.z;
    this.life[i] = life; this.maxLife[i] = life; this.grow[i] = grow; this.a0[i] = alpha;
    this.aux[i * 2 + 1] = Math.random() * 6.28;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.aux[i * 2] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.exp(-1.2 * dt);
      this.vel[i * 3] *= k; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k + dt * 0.6; this.vel[i * 3 + 2] *= k;
      this.pos[i * 4] += this.vel[i * 3] * dt; this.pos[i * 4 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 4 + 2] += this.vel[i * 3 + 2] * dt;
      this.pos[i * 4 + 3] += this.grow[i] * dt;
      const t = this.life[i] / this.maxLife[i];
      this.aux[i * 2] = this.a0[i] * Math.min(1, (1 - t) * 10) * t;
      this.aux[i * 2 + 1] += dt * 0.2;
    }
    this.iPos.needsUpdate = true; this.iAux.needsUpdate = true;
  }
  clear() { this.life.fill(0); this.aux.fill(0); }
}

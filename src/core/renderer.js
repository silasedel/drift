import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { PhotoPipeline, TONE } from './photoreal.js';

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.9 },
    uAberration: { value: 0.0 },
    uGrain: { value: 0.035 },
    uFlash: { value: 0.0 },
    uFlashColor: { value: new THREE.Color(0.6, 0.95, 1.0) },
    uDamage: { value: 0.0 },
    uRadial: { value: 0.0 },
    uFade: { value: 0.0 },
    uAspect: { value: 1.0 },
    uSunPos: { value: new THREE.Vector2(0.5, 0.5) },
    uSunVis: { value: 0.0 },
    uRayColor: { value: new THREE.Color(1.0, 0.85, 0.6) },
    uRayStr: { value: 0.0 },
    uRayThr: { value: 3.0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uAberration, uGrain, uFlash, uDamage, uRadial, uFade, uAspect;
    uniform vec3 uFlashColor;
    uniform vec2 uSunPos; uniform float uSunVis, uRayStr, uRayThr; uniform vec3 uRayColor;
    varying vec2 vUv;
    float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
    void main(){
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      float r = length(c * vec2(uAspect, 1.0));
      vec3 col;
      if (uRadial > 0.001) {
        vec3 acc = vec3(0.0);
        float tot = 0.0;
        for (int i = 0; i < 8; i++) {
          float s = 1.0 - uRadial * 0.06 * float(i) * r;
          float w = 1.0 - float(i) / 8.0;
          acc += texture2D(tDiffuse, 0.5 + c * s).rgb * w;
          tot += w;
        }
        col = acc / tot;
      } else {
        col = texture2D(tDiffuse, uv).rgb;
      }
      if (uAberration > 0.0005) {
        vec2 off = c * uAberration * r;
        col.r = texture2D(tDiffuse, uv + off).r;
        col.b = texture2D(tDiffuse, uv - off).b;
      }
      // god rays: march toward the sun, accumulating bright (unoccluded sky) samples
      #if RAY_SAMPLES > 0
      if (uSunVis > 0.001) {
        vec2 delta = (uSunPos - uv) / float(RAY_SAMPLES) * 0.9;
        vec2 sp = uv;
        float illum = 0.0, decay = 1.0;
        float jitter = fract(sin(dot(uv, vec2(12.9898,78.233))) * 43758.5453);
        sp += delta * jitter;
        for (int i = 0; i < RAY_SAMPLES; i++) {
          sp += delta;
          vec3 c = texture2D(tDiffuse, sp).rgb;
          float l = max(dot(c, vec3(0.2126, 0.7152, 0.0722)) - uRayThr, 0.0);
          illum += min(l, 4.0) * decay;
          decay *= 0.94;
        }
        illum /= float(RAY_SAMPLES);
        float fall = 1.0 - smoothstep(0.0, 0.75, length((uv - uSunPos) * vec2(uAspect, 1.0)));
        col += uRayColor * illum * uRayStr * uSunVis * fall * 0.35;
      }
      #endif
      // vignette
      float v = smoothstep(1.05, 0.25, r * uVignette);
      col *= mix(0.55, 1.0, v);
      // damage edge tint
      col = mix(col, vec3(1.0, 0.12, 0.08), uDamage * smoothstep(0.35, 0.95, r) * 0.75);
      // flash
      col = mix(col, uFlashColor * 1.4, uFlash);
      // grain
      float g = hash(uv * 1000.0 + fract(uTime * 7.13)) - 0.5;
      col += g * uGrain;
      col *= 1.0 - uFade;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.08 },
    uSaturation: { value: 1.12 },
    uShadowTint: { value: new THREE.Color(0.0, 0.03, 0.06) },
    uHighTint: { value: new THREE.Color(0.05, 0.02, -0.03) },
    uLift: { value: 0.0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uContrast, uSaturation, uLift; uniform vec3 uShadowTint, uHighTint; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSaturation);
      c = (c - 0.5) * uContrast + 0.5;
      c += uShadowTint * (1.0 - smoothstep(0.0, 0.5, l)) + uHighTint * smoothstep(0.45, 1.0, l);
      c = c * (1.0 - uLift) + uLift;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

// `photo` blocks are only read by the photoreal pipeline (photoreal.js / drift reflect.js):
//   taa: temporal AA (jittered projection + reprojected history; replaces MSAA), taaBurst: sub-frames rendered after a camera cut
//   msaa: samples of the HDR scene target when taa is off, fxaa: post AA when taa is off
//   ao / haze: sample counts of the half-res passes (0 = off), mb: motion blur taps (0 = off), dof: depth-of-field taps (0 = off)
//   probe: car reflection cube faces refreshed per frame (0 = static sky reflections), probeSize, planar: wet-road mirror scale (0 = off)
//   farShadow: size of the second, wide sun shadow map (0 = off), lampShadow: size of the floodlight shadow map (0 = off)
export const QUALITY = {
  low:    { pixelRatio: 0.75, bloom: false, antialias: false, bloomScale: 0.25, drawDistance: 0.6, particles: 0.4, shadows: false, rays: 0,
            photo: { taa: false, msaa: 0, fxaa: true, ao: 0, haze: 0, mb: 0, dof: 0, bloomMips: 4, probe: 0, probeSize: 64, planar: 0, farShadow: 0, lampShadow: 0 } },
  medium: { pixelRatio: 1.0,  bloom: true,  antialias: false, bloomScale: 0.35, drawDistance: 0.8, particles: 0.7, shadows: true, shadowSize: 1024, shadowExtent: 380, rays: 12,
            photo: { taa: false, msaa: 0, fxaa: true, ao: 5, haze: 6, mb: 6, dof: 16, bloomMips: 5, probe: 1, probeSize: 128, planar: 0.35, farShadow: 1024, lampShadow: 512 } },
  high:   { pixelRatio: 1.5,  bloom: true,  antialias: true,  bloomScale: 0.5,  drawDistance: 1.0, particles: 1.0, shadows: true, shadowSize: 2048, shadowExtent: 520, rays: 24,
            photo: { taa: true, taaBurst: 6, msaa: 4, fxaa: true, ao: 8, haze: 10, mb: 8, dof: 24, bloomMips: 6, probe: 2, probeSize: 256, planar: 0.5, farShadow: 2048, lampShadow: 1024 } },
  ultra:  { pixelRatio: 2.0,  bloom: true,  antialias: true,  bloomScale: 0.5,  drawDistance: 1.0, particles: 1.0, shadows: true, shadowSize: 4096, shadowExtent: 700, rays: 32,
            photo: { taa: true, taaBurst: 8, msaa: 4, fxaa: true, ao: 12, haze: 16, mb: 12, dof: 40, bloomMips: 7, probe: 3, probeSize: 512, planar: 0.6, farShadow: 2048, lampShadow: 1024 } },
};
// dev overrides: ?aa=taa|msaa|fxaa|none picks the anti-aliasing path whatever the tier (comparisons), ?drs=1 forces dynamic resolution on
const URLQ = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new Map();
if (URLQ.get('aa')) for (const k in QUALITY) { const P = QUALITY[k].photo, aa = URLQ.get('aa'); P.taa = aa === 'taa'; P.msaa = aa === 'msaa' ? 4 : 0; P.fxaa = aa === 'fxaa' || aa === 'msaa'; }

export class Renderer {
  // opts.photoreal: HDR pipeline with MSAA, AO, volumetric haze, lens-like bloom and a filmic output (see photoreal.js).
  // Without it the renderer behaves exactly as before (the flight game).
  constructor(canvas, qualityName = 'high', opts = {}) {
    this.canvas = canvas;
    this.qualityName = qualityName;
    this.q = QUALITY[qualityName] || QUALITY.high;
    // `?legacyfx` in the URL forces the old pipeline (before / after comparisons)
    this.photoreal = !!opts.photoreal && !(typeof location !== 'undefined' && /[?&]legacyfx\b/.test(location.search));
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: this.photoreal ? false : this.q.antialias, powerPreference: 'high-performance', stencil: false });
    this.gl.toneMapping = this.photoreal ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.0;
    this.gl.outputColorSpace = THREE.SRGBColorSpace;
    this.gl.setClearColor(0x000000, 1);

    this.worldScene = null;
    this.worldCamera = null;
    this.overlayScene = new THREE.Scene();
    this.overlayCamera = new THREE.PerspectiveCamera(70, 1, 0.02, 20);
    this.overlayEnabled = false;

    if (this.photoreal) {
      this.pipe = new PhotoPipeline(this);
      this.fx = this.pipe.fx; this.grade = this.pipe.grade;
    } else {
      this.composer = new EffectComposer(this.gl);
      this.worldPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
      this.overlayPass = new RenderPass(this.overlayScene, this.overlayCamera);
      this.overlayPass.clear = false;
      this.overlayPass.clearDepth = true;
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.55, 0.82);
      this.finalPass = new ShaderPass(FinalShader);
      this.outputPass = new OutputPass();
      this.gradePass = new ShaderPass(GradeShader);
      this.grade = this.gradePass.uniforms;
      this.composer.addPass(this.worldPass);
      this.composer.addPass(this.overlayPass);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(this.finalPass);
      this.composer.addPass(this.outputPass);
      this.composer.addPass(this.gradePass);
      this.fx = this.finalPass.uniforms;
    }
    // dynamic resolution (photoreal): holds drs.target ms of GPU time by scaling the internal render size. Off under ?dev
    // (hidden capture tabs time several times slower and would only blur every screenshot) unless ?drs=1.
    this.drs = { on: this.photoreal && (URLQ.get('drs') === '1' || !URLQ.has('dev')) && URLQ.get('drs') !== '0', target: 1000 / 60 * 0.82, min: 0.6, hold: 0, slow: 0 };
    if (this.photoreal) this.pipe.autoTimer = this.drs.on;
    this.applyQuality(qualityName);
    window.addEventListener('resize', () => this.resize());
    window.visualViewport && window.visualViewport.addEventListener('resize', () => this.resize());
    this.resize();
  }
  applyQuality(name) {
    this.qualityName = name;
    this.q = QUALITY[name] || QUALITY.high;
    if (!this.photoreal) {
      this.bloomPass.enabled = this.q.bloom;
      this.finalPass.material.defines.RAY_SAMPLES = this.q.rays || 0;
      this.finalPass.material.needsUpdate = true;
    }
    this.resize();
  }
  setWorld(scene, camera) {
    this.worldScene = scene; this.worldCamera = camera;
    if (!this.photoreal) { this.worldPass.scene = scene; this.worldPass.camera = camera; }
    this.resize();
  }
  setBloom(strength, radius, threshold) {
    if (this.photoreal) { this.pipe.setBloom(strength, radius, threshold); return; }
    this.bloomPass.strength = strength;
    if (radius !== undefined) this.bloomPass.radius = radius;
    if (threshold !== undefined) this.bloomPass.threshold = threshold;
  }
  // ---- photoreal-only hooks (no-ops otherwise)
  // env keys: exposure, tone ('agx'|'aces'|'neutral'|'filmic'), whiteBalance [r,g,b], ao (blend 0..1), aoPower, aoRadius, aoDist, haze, hazeIso, hazeFar, halo,
  //           bloomClamp, bloomKnee, grain, vignette, sharpen,
  //           ae (auto-exposure strength 0..1), aeRef (scene luminance the tuned `exposure` was set for), aeMin / aeMax (multiplier limits), aeUp / aeDown (1/s),
  //           flare (sun glare), flareStreak, flareGhosts, flareLamps, shutter (s, motion blur; 0 = off)
  setLook(env) {
    if (!this.photoreal) return;
    const L = this.pipe.look, fx = this.fx;
    L.exposure = env.exposure ?? 1; L.tone = TONE[env.tone] ?? TONE.agx;
    L.ao = env.ao ?? 1; L.aoPower = env.aoPower ?? 1.6; L.aoRadius = env.aoRadius ?? 1.1; L.aoDist = env.aoDist ?? 70;
    L.haze = env.haze ?? 1; L.hazeIso = env.hazeIso ?? 0.12; L.hazeFar = env.hazeFar ?? 2600; L.halo = env.halo ?? 0; L.haloFall = env.haloFall ?? 0.06;
    L.bloomClamp = env.bloomClamp ?? 12; L.bloomKnee = env.bloomKnee ?? 0.5;
    L.ae = env.ae ?? 0; L.aeRef = env.aeRef ?? 0.2; L.aeMin = env.aeMin ?? 0.6; L.aeMax = env.aeMax ?? 2.2; L.aeUp = env.aeUp ?? 2.2; L.aeDown = env.aeDown ?? 1.0;
    L.flare = env.flare ?? 0.6; L.flareStreak = env.flareStreak ?? 0.6; L.flareGhosts = env.flareGhosts ?? 1; L.flareLamps = env.flareLamps ?? 0.5;
    L.shutter = env.shutter ?? 1 / 90; L.sharpen = env.sharpen ?? 0.22;
    this.pipe.resetHistory();
    const wb = env.whiteBalance || [1, 1, 1]; fx.uWhite.value.setRGB(wb[0], wb[1], wb[2]);
    fx.uGrain.value = env.grain ?? 0.022;
    if (env.vignette !== undefined) fx.uVignette.value = env.vignette;
  }
  setAtmosphere(atmos, glsl) { if (this.photoreal) this.pipe.setAtmosphere(atmos, glsl); }
  setLamps(list) { if (this.photoreal) this.pipe.setLamps(list); }
  // what the camera is doing: { menu, showroom } switch motion blur off and depth of field (focused on the car) on;
  // photo: { aperture (m, default 0.09), focus (m, default the car) } | null is the photo mode
  setView(v) { if (this.photoreal) this.pipe.setView(v); }
  // Pick a quality tier from a short GPU benchmark of the scene on screen (call once a map and car are loaded, 'auto' quality).
  // Renders `frames` frames at the current tier with timer queries and returns { tier, ms, calib } without applying it;
  // returns null when it cannot measure (no timer queries, legacy pipeline, or a hidden tab whose timings mean nothing).
  async benchmarkTier(frames = 10, force = false) {
    if (!this.photoreal || (!force && typeof document !== 'undefined' && document.visibilityState !== 'visible')) return null;
    const ctx = this.gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'); if (!ext) return null;
    const pipe = this.pipe, was = pipe.autoTimer; pipe.autoTimer = false;
    const calib = await pipe.calibrate(4);
    for (let i = 0; i < 3; i++) pipe.render(1 / 60, 0);
    const qs = [];
    for (let i = 0; i < frames; i++) { const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); pipe.render(1 / 60, 0); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); }
    ctx.flush();
    const out = [];
    for (let tries = 0; tries < 80 && qs.length; tries++) {
      await new Promise((r) => setTimeout(r, 25));
      for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { out.push(ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6); ctx.deleteQuery(qs[i]); qs.splice(i, 1); }
    }
    pipe.autoTimer = was;
    if (!out.length) return null;
    out.sort((a, b) => a - b); const ms = out[out.length >> 1];
    // cost scales roughly with pixels: project this tier's time onto the others
    const px = (n) => Math.min(window.devicePixelRatio || 1, QUALITY[n].pixelRatio) ** 2, here = px(this.qualityName) || 1, budget = 1000 / 60 * 0.8;
    const est = (n, k) => ms * px(n) / here * k;                  // k: rough feature cost relative to this tier
    const rel = { low: 0.45, medium: 0.7, high: 1, ultra: 1.1 }, k0 = rel[this.qualityName] || 1;
    let tier = 'low';
    for (const n of ['ultra', 'high', 'medium']) if (est(n, rel[n] / k0) <= budget) { tier = n; break; }
    return { tier, ms: +ms.toFixed(2), calib };
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, this.q.pixelRatio);
    this.gl.setPixelRatio(pr);
    this.gl.setSize(w, h, false);
    if (this.photoreal) {
      this.pipe.setSize(Math.max(1, Math.floor(w * pr)), Math.max(1, Math.floor(h * pr)));
    } else {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
      const bs = this.q.bloomScale;
      this.bloomPass.resolution.set(w * pr * bs, h * pr * bs);
      this.bloomPass.setSize(Math.floor(w * pr * bs), Math.floor(h * pr * bs));
    }
    if (this.worldCamera) { this.worldCamera.aspect = w / h; this.worldCamera.updateProjectionMatrix(); }
    this.overlayCamera.aspect = w / h; this.overlayCamera.updateProjectionMatrix();
    this.fx.uAspect.value = w / h;
    this.width = w; this.height = h;
  }
  render(dt, t) {
    if (this.photoreal) { this.pipe.render(dt, t); if (this.drs.on) this.autoScale(dt); return; }
    this.fx.uTime.value = t;
    this.overlayPass.enabled = this.overlayEnabled;
    this.composer.render(dt);
  }
  // dynamic resolution: GPU frame time (timer queries) when available, else the frame interval
  autoScale(dt) {
    const D = this.drs, pipe = this.pipe;
    if (D.hold > 0) { D.hold--; return; }
    let ms = pipe.gpuMs;
    if (!ms) { D.slow = D.slow * 0.9 + (dt * 1000) * 0.1; ms = D.slow > 19 ? D.target * 1.3 : D.slow < 17.2 && pipe.scale < 1 && (D.probe = (D.probe || 0) + 1) > 300 ? D.target * 0.6 : D.target * 0.9; if (ms < D.target * 0.7) D.probe = 0; }
    let s = pipe.scale;
    if (ms > D.target * 1.06) s = Math.max(D.min, s * Math.max(0.85, Math.sqrt(D.target / ms)));
    else if (ms < D.target * 0.72 && s < 1) s = Math.min(1, s + 0.05);
    else return;
    if (Math.abs(s - pipe.scale) >= 0.045 || (s === 1 && pipe.scale < 1)) { pipe.setScale(s); pipe.gpuMs = 0; D.hold = 45; }
  }
}

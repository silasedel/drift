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
//   taa: temporal AA (jittered projection + reprojected history; replaces MSAA). After a camera cut the history refills over a few
//        frames; under ?dev (stills for review) it is refilled at once with a burst of 6 jittered sub-frames (taaBurst)
//   msaa: samples of the HDR scene target when taa is off, fxaa: post AA when taa is off
//   rays: screen-space sun ray taps in the haze pass, high / ultra only (only while the sun is on or near the screen; env.sunRays sets the strength, env.rayAir the metres of air for full effect)
//   ao / haze: sample counts of the half-res passes (0 = off; haze >= 3 marches sun shafts through the shadow maps over the
//        first shaftFar metres, plus 2 coarse far steps), mb: motion blur taps (0 = off), dof: depth-of-field taps (0 = off)
//   probe: car reflection cube faces refreshed per frame (0 = static sky reflections), probeSize, planar: wet-road mirror scale (0 = off)
//   probeEvery / planarEvery: refresh the probe / the mirror every N frames (default 1), reflectSmall: false = props under ~4 m stay out of the car probe (reflect.js)
//   farShadow: size of the second, wide sun shadow map (0 = off), lampShadow: size of the floodlight shadow map (0 = off)
// [render] image-quality switches (all off on low, which has no TAA, AO or shadows; measured costs in the commit messages):
//   ahUp: depth-aware (joint bilateral) upsample of the half-res AO / haze (no light or dark rims round silhouettes)
//   aoSun: AO is lifted where the sun reaches (it removes sky light, not sunlight; env.aoSun or the map's key : fill)
//   shadowAhead: the sharp sun map's box slides ahead along the view by this share of its half size
//   upscale: on a screen with more pixels than the tier renders (Retina), the final pass resamples to the screen's pixels
//            (bicubic, clamped, sharpened) instead of the browser's bilinear stretch of a smaller canvas. mhigh and up: its
//            cost follows the screen's pixel count, so medium (the lean fallback) keeps the browser's stretch
//   contact: screen-space contact shadow steps toward the sun in the half-res AO pass (0 = off; needs aoSun)
// [probe] car probe size medium 128 -> 192, mhigh 192 -> 256: a probe face costs its draw calls and vertices (~120-150 calls on
// Night City / Sakura), not its pixels (192 vs 256 px measured the same within noise), so the sharper mirror in clear coat,
// glass and chrome is nearly free; how often faces are redrawn (probe, probeEvery) is what costs
// [gapE] laptop tiers (medium, mhigh): one bloom mip fewer (the widest, faint halo level) and the car's reflection probe drawing a
// face every other frame while moving (reflect.js probeEvery); medium also renders at 1.1x (was 1.25, dynamic resolution does the
// rest) with 4 AO taps (was 5); high / ultra untouched
// [texres] high (Auto's floor for Apple Pro / Max / Ultra and fast discrete GPUs) renders at 1.75x (was 1.5x): on a Retina
// screen 1.5x was 75 % of the screen's pixels per axis before dynamic resolution, the softness the user saw on capable
// machines; dynamic resolution still steps down (to 0.7) where it does not hold 60 fps
export const QUALITY = {
  low:    { pixelRatio: 0.75, bloom: false, antialias: false, bloomScale: 0.25, drawDistance: 0.6, particles: 0.4, shadows: false, rays: 0,
            photo: { taa: false, msaa: 0, fxaa: true, ao: 0, haze: 0, mb: 6, dof: 0, bloomMips: 4, probe: 0, probeSize: 64, planar: 0, farShadow: 0, lampShadow: 0 } },
  medium: { pixelRatio: 1.1,   bloom: true,  antialias: false, bloomScale: 0.35, drawDistance: 0.8, particles: 0.7, shadows: true, shadowSize: 1024, shadowExtent: 300, rays: 12,
            photo: { taa: true, msaa: 0, fxaa: true, ao: 4, haze: 3, vol: 7, volDiv: 3, rays: 8, mb: 14, dof: 16, bloomMips: 4, probe: 1, probeSize: 192, probeEvery: 2, farStep: 64, reflectSmall: false, planar: 0.35, planarEvery: 2, farShadow: 1024, lampShadow: 512, ahUp: 1, aoSun: 1, shadowAhead: 0.45, contact: 6 } },
  // [tier] medium-high: what 'auto' starts laptops with integrated graphics (Intel Iris / UHD, AMD Radeon APUs) on. Medium's
  // pixel ratio with high's look where it is cheap (2048 shadows, the far shadow map, sun rays, more AO and haze taps, a sharper
  // car probe), TAA instead of MSAA. Dynamic resolution (down to 0.7) holds 60 fps on top of it. Not in the Settings list: the
  // presets there stay low / medium / high / ultra; this one is only picked by Auto.
  mhigh:  { pixelRatio: 1.25, bloom: true,  antialias: false, bloomScale: 0.4,  drawDistance: 0.9, particles: 0.85, shadows: true, shadowSize: 2048, shadowExtent: 360, rays: 16,
            photo: { taa: true, msaa: 0, fxaa: true, ao: 6, haze: 6, vol: 9, volDiv: 3, rays: 10, mb: 16, dof: 20, bloomMips: 5, probe: 1, probeSize: 256, probeEvery: 2, farStep: 64, reflectSmall: false, planar: 0.4, planarEvery: 2, farShadow: 1024, lampShadow: 512, ahUp: 1, aoSun: 1, shadowAhead: 0.45, contact: 8, upscale: 1 } },
  high:   { pixelRatio: 1.75, bloom: true,  antialias: true,  bloomScale: 0.5,  drawDistance: 1.0, particles: 1.0, shadows: true, shadowSize: 2048, shadowExtent: 520, rays: 24,
            photo: { taa: true, msaa: 4, fxaa: true, ao: 8, haze: 10, vol: 12, volDiv: 2, rays: 14, mb: 20, dof: 24, bloomMips: 6, probe: 1, probeSize: 256, planar: 0.5, farShadow: 2048, lampShadow: 1024, ahUp: 1, aoSun: 1, shadowAhead: 0.45, contact: 10, upscale: 1, pcss: 1, gtao: 1 } },   // [pr2] pcss: contact-hardening sun shadows (atmos.js); gtao: ground-truth AO (photoreal.js)
  ultra:  { pixelRatio: 2.0,  bloom: true,  antialias: true,  bloomScale: 0.5,  drawDistance: 1.0, particles: 1.0, shadows: true, shadowSize: 4096, shadowExtent: 700, rays: 32,
            photo: { taa: true, msaa: 4, fxaa: true, ao: 12, haze: 16, vol: 18, volDiv: 2, rays: 20, mb: 24, dof: 40, bloomMips: 7, probe: 2, probeSize: 512, planar: 0.6, farShadow: 2048, lampShadow: 1024, ahUp: 1, aoSun: 1, shadowAhead: 0.45, contact: 12, upscale: 1, pcss: 1, gtao: 1 } },
};
// [tier] the tiers from cheapest to richest (onSlow walks down this list; 'auto' clamps within it)
export const TIERS = ['low', 'medium', 'mhigh', 'high', 'ultra'];
// [tier] the GPU's class from its WebGL renderer string (WEBGL_debug_renderer_info; Chrome / Edge / Firefox give the real
// name, e.g. "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 ...)", "ANGLE (Apple, ANGLE Metal Renderer: Apple M2, ...)"):
//   soft: a software rasterizer (SwiftShader, llvmpipe, Microsoft Basic Render)   apple: Apple Silicon (M1 and later)
//   igpu: integrated (Intel UHD / Iris / Xe, AMD "Radeon Graphics" / Vega / 680M / 780M APUs)
//   dgpu: discrete (NVIDIA, AMD Radeon RX / Pro, Intel Arc)   mobile: phone / tablet GPUs   unknown: masked or unrecognised
export function gpuClass(name = '') {
  const n = String(name).toLowerCase();
  if (/swiftshader|llvmpipe|softpipe|software|basic render/.test(n)) return 'soft';
  if (/apple m\d|apple gpu/.test(n)) return 'apple';
  if (/adreno|mali|powervr|apple a\d/.test(n)) return 'mobile';
  if (/intel/.test(n) && !/\barc\b/.test(n)) return 'igpu';
  if (/radeon(\(tm\))? graphics|radeon vega|vega \d+ graphics|radeon \d{3}m\b|amd custom gpu/.test(n)) return 'igpu';
  if (/nvidia|geforce|quadro|rtx|gtx|radeon|firepro|\barc\b/.test(n)) return 'dgpu';
  return 'unknown';
}
// dev overrides: ?aa=taa|msaa|fxaa|none picks the anti-aliasing path whatever the tier (comparisons), ?drs=1 forces dynamic resolution on
const URLQ = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new Map();
if (URLQ.has('dev')) for (const k in QUALITY) QUALITY[k].photo.taaBurst = 6;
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
    // [stab] GPU memory: no image texture is uploaded above 2048 px (three.js scales larger ones down at upload, aspect kept).
    // The lot's 3072 / 4096 px container sets alone held ~240 MB; together with the garage and a map that crashed the tab on
    // 8-16 GB laptops. Render targets, data textures and shadow maps are not affected; maxTextureSizeHW keeps the real limit.
    { const caps = this.gl.capabilities; caps.maxTextureSizeHW = caps.maxTextureSize; caps.maxTextureSize = Math.min(caps.maxTextureSize, 2048); }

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
    // [perf] GPU reset (driver timeout, memory pressure, sleep/wake): keep the context restorable instead of a black screen.
    // Rendering pauses while it is lost; on restore three.js re-uploads everything and the pipeline rebuilds its buffers.
    // If the browser does not give it back within 4 s, reload (the save lives in localStorage).
    this.lost = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; try { this.onLost && this.onLost(); } catch (er) { /* keep going */ } clearTimeout(this.lostT); this.lostT = setTimeout(() => { if (this.lost) location.reload(); }, 4000); }, false);
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; clearTimeout(this.lostT); if (this.photoreal) { this.pipe.cfg = null; if (this.pipe.gradeRT) { this.pipe.gradeRT.dispose(); this.pipe.gradeRT = null; } this.pipe.gradeOk = false; this.pipe.disposeTargets(); this.pipe.resetHistory(); } this.resize(); try { this.onRestored && this.onRestored(); } catch (er) { /* keep going */ } }, false);
    this.applyQuality(qualityName);
    window.addEventListener('resize', () => this.resize());
    window.visualViewport && window.visualViewport.addEventListener('resize', () => this.resize());
    this.resize();
  }
  applyQuality(name) {
    this.qualityName = name;
    const base = QUALITY[name] || QUALITY.high;
    this.q = { ...base, photo: { ...(base.photo || {}) } };      // a private copy: the Settings overrides below never leak into the tier table
    this.applyOverrides();
    if (this._showroom) { this._prPrev = this.q.pixelRatio; this.q.pixelRatio = Math.max(this.q.pixelRatio, Math.min(2, window.devicePixelRatio || 1)); }
    if (!this.photoreal) {
      this.bloomPass.enabled = this.q.bloom;
      this.finalPass.material.defines.RAY_SAMPLES = this.q.rays || 0;
      this.finalPass.material.needsUpdate = true;
    }
    this.resize();
  }
  // Settings > Graphics, applied on top of the quality tier (each key optional, 'auto' / undefined = what the tier says):
  //   scale        'auto' = dynamic resolution, or a pixel ratio 0.5 .. 2 (fixed, dynamic resolution off)
  //   aa           'auto' | 'off' | 'fxaa' | 'msaa' | 'taa'
  //   shadows      'auto' | 'off' | 'low' | 'high'      (call level.setupShadows(renderer.q) afterwards, as after applyQuality)
  //   reflections  'auto' | 'off' | 'low' | 'high'      (car probe + wet-road mirror)
  //   motionBlur   'auto' | 'off' | 'low' | 'high'
  // Returns renderer.q. Survives applyQuality(); pass {} or all 'auto' to clear.
  setOverrides(o = {}) { this.overrides = { ...o }; this.applyQuality(this.qualityName); return this.q; }
  applyOverrides() {
    const o = this.overrides || {}, q = this.q, P = q.photo, on = (v) => v !== undefined && v !== null && v !== 'auto';
    const fixed = on(o.scale) && +o.scale > 0;
    if (fixed) q.pixelRatio = Math.min(2, Math.max(0.5, +o.scale));
    if (this.drs) { this.drs.user = fixed; if (fixed && this.pipe) this.pipe.setScale(1); }
    if (on(o.aa)) { P.taa = o.aa === 'taa'; P.msaa = o.aa === 'msaa' ? 4 : 0; P.fxaa = o.aa === 'fxaa' || o.aa === 'msaa'; }
    if (on(o.shadows)) {
      if (o.shadows === 'off') { q.shadows = false; P.farShadow = 0; P.lampShadow = 0; }
      else if (o.shadows === 'low') { q.shadows = true; q.shadowSize = 1024; P.farShadow = 0; P.lampShadow = 0; }
      else if (o.shadows === 'medium') { q.shadows = true; q.shadowSize = 2048; P.farShadow = 1024; P.lampShadow = 0; }
      else { q.shadows = true; q.shadowSize = Math.max(2048, q.shadowSize || 0); P.farShadow = 2048; P.lampShadow = 1024; }
    }
    if (on(o.reflections)) {
      if (o.reflections === 'off') { P.probe = 0; P.planar = 0; }
      else if (o.reflections === 'low') { P.probe = 1; P.probeSize = 128; P.planar = 0.35; P.probeEvery = 2; P.reflectSmall = false; }
      else if (o.reflections === 'medium') { P.probe = 1; P.probeSize = 256; P.planar = 0.5; P.probeEvery = 1; P.reflectSmall = true; }
      else { P.probeEvery = 1; P.reflectSmall = true; P.probe = Math.max(2, P.probe | 0); P.probeSize = Math.max(256, P.probeSize | 0); P.planar = Math.max(0.5, P.planar || 0); }
    }
    if (on(o.motionBlur)) P.mb = o.motionBlur === 'off' ? 0 : o.motionBlur === 'low' ? 6 : o.motionBlur === 'medium' ? 14 : 20;
    P.mbScale = o.motionBlur === 'low' ? 0.5 : o.motionBlur === 'high' ? 2 : 1;   // [mb2] strength too, not only taps   // [mblur] the exposure: low 1/200 s, auto / medium 1/100 s, high 1/50 s ([cam])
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
  //           [cine] lookPower / lookSat (tone 'cine' only), vibrance (0..1), toe (shadow toe, ~0.01..0.04)
  //           [atmo] hazeNoise (0..1 patchiness of the volumetric fog, high / ultra), hazeNoiseScale (m), hazeWind [x, z] (m/s)
  setLook(env) {
    if (!this.photoreal) return;
    const L = this.pipe.look, fx = this.fx;
    L.exposure = env.exposure ?? 1; L.tone = TONE[env.tone] ?? TONE.agx;
    L.ao = (env.ao ?? 1) * 0.85;   // [lead] slightly lighter contact shading
    // [render] aoSun: how much of a sunlit surface's light is direct sun (occlusion is lifted by that share where the sun reaches,
    // photo.aoSun tiers); by default from the map's own key : fill balance (a hard desert noon ~0.7, a night lot ~0.1)
    { const si = env.sunIntensity ?? (env.sunDir ? 3 : 0), fill = (env.ambient ?? 1) + 2 * (env.envIntensity ?? 0.5); L.aoSun = env.aoSun ?? Math.min(0.85, Math.max(0, si / (si + 2.5 * fill))); }
    L.aoPower = env.aoPower ?? 1.6; L.aoRadius = env.aoRadius ?? 1.1; L.aoDist = env.aoDist ?? 70;
    L.haze = env.haze ?? 1; L.hazeIso = env.hazeIso ?? 0.12; L.hazeFar = env.hazeFar ?? 2600; L.hazeSky = env.hazeSky ?? 1; L.shaftFar = env.shaftFar ?? 320; L.rays = env.sunRays ?? 0; L.rayAir = env.rayAir ?? 120; L.halo = env.halo ?? 0; L.haloFall = env.haloFall ?? 0.06; L.haloBeam = env.haloBeam ?? 0;
    L.hazeNoise = env.hazeNoise ?? 0; L.hazeNoiseScale = env.hazeNoiseScale ?? 22; L.hazeWind = env.hazeWind || null;   // [atmo] drifting fog banks in the shaft march (high / ultra)
    L.vol = env.vol || null;   // [vol2] { air, airH, ground, groundH, amb, wide, patchy, color, y }: see volumetrics.js
    L.bloomClamp = env.bloomClamp ?? 12; L.bloomKnee = env.bloomKnee ?? 0.5;
    L.ae = env.ae ?? 0; L.aeRef = env.aeRef ?? 0.2; L.aeMin = env.aeMin ?? 0.6; L.aeMax = env.aeMax ?? 2.2; L.aeUp = env.aeUp ?? 2.2; L.aeDown = env.aeDown ?? 1.0;
    L.flare = env.flare ?? 0.6; L.flareStreak = env.flareStreak ?? 0.6; L.flareGhosts = env.flareGhosts ?? 1; L.flareLamps = env.flareLamps ?? 0.5;
    L.shutter = env.shutter ?? 1 / 120; L.mbRot = env.mbRot ?? 1; L.mbShutter = env.mbShutter ?? 1 / 100; L.sharpen = Math.min(env.sharpen ?? 0.06, 0.08);   // [aa] 0.12-0.14 gave the image a crisp, crawling edge (with the Catmull-Rom history it was sharpened twice)   // [mb] 180 deg shutter at 60 fps (snow / rain streaks; 0 = no motion blur either); mbRot: share of the camera's own turning that blurs ([mblur] 1: all of it, a real camera); mbShutter: the motion blur's exposure (s; [cam] 1/100 s, a real camera at speed)   // [aa] strong sharpening brought the noise back
    this.pipe.resetHistory();
    const wb = env.whiteBalance || [1, 1, 1]; fx.uWhite.value.setRGB(wb[0], wb[1], wb[2]);
    fx.uGrain.value = Math.min(env.grain ?? 0.007, 0.01);   // [aa] film grain is added after TAA, so it read as live noise: keep it a whisper
    fx.uLook.value.set(1 + ((env.lookPower ?? 1.0) - 1) * 0.7, env.lookSat ?? 1.0, env.vibrance ?? 0, (env.toe ?? 0) * 0.25);   // [shade] toe 0.5 -> 0.25 of the map's value: at 0.5 it halved display-linear 0.006 (code 18), the shade's texture with it   // [lead] brighter shadows: softer toe and midtone power on every map   // [cine] tone 'cine': AgX look power / saturation; vibrance and toe apply to every curve
    fx.uTintFlat.value = env.shadowTintFlat ? 1 : 0;   // [shade] (photoreal.js composite: the shadow tint as a flat lift, the night maps)
    fx.uVignette.value = env.vignette ?? 0.75;   // [pr2] a very slight lens falloff by default (0.9 was -0.66 EV in the corners, now -0.4 EV)
    this.pipe.clouds && this.pipe.clouds.set(env);   // [clouds] the map's cloud layer (env.clouds)
  }
  setAtmosphere(atmos, glsl) { if (this.photoreal) this.pipe.setAtmosphere(atmos, glsl); }
  setGround(terrain) { if (this.photoreal) this.pipe.setGround(terrain); }   // [vol2]
  setLamps(list) { if (this.photoreal) this.pipe.setLamps(list); }
  setSun(light) { if (this.photoreal) this.pipe.setSun(light); }
  // what the camera is doing: { menu, showroom } switch motion blur off and depth of field (focused on the car) on;
  // photo: { aperture (m, default 0.09), focus (m, default the car) } | null is the photo mode
  setView(v) { if (this.photoreal) this.pipe.setView(v); }
  // Pick a quality tier from a short benchmark of the scene on screen (call once a map and car are loaded, 'auto' quality).
  // Renders `frames` frames at the current tier and returns { tier, ms, calib, how } without applying it; null when it cannot
  // measure (legacy pipeline, or a hidden tab whose timings mean nothing).
  // [perf] - timed with GPU timer queries where the browser has them, else (Safari, Firefox) by the wall clock of the frames
  //          up to a 1-pixel read-back (CPU + GPU, which is what limits the frame rate anyway)
  //        - this.benchView (reflect.js) puts the camera behind the car on the grid and adds the reflection passes, which
  //          are part of every driving frame (the camera at boot was wherever it was left, and the probe was never counted)
  //        - medium leans on dynamic resolution (render scale down to 0.8 before a tier drop): it is picked when it fits there,
  //          so an integrated laptop GPU lands on medium (crisp, full effects) rather than low
  async benchmarkTier(frames = 10, force = false) {
    if (!this.photoreal || (!force && typeof document !== 'undefined' && document.visibilityState !== 'visible')) return null;
    const ctx = this.gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2');
    const pipe = this.pipe, was = pipe.autoTimer; pipe.autoTimer = false;
    let view = null; try { view = this.benchView ? this.benchView() : null; } catch (e) { view = null; }
    const frame = () => { if (view && view.pre) view.pre(); pipe.render(1 / 60, 0); };
    let ms = null, calib = null, how = ext ? 'timer' : 'clock';
    try {
      if (ext) calib = await pipe.calibrate(4);
      for (let i = 0; i < 4; i++) frame();
      const out = [];
      if (ext) {
        const qs = [];
        for (let i = 0; i < frames; i++) { const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); frame(); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); }
        ctx.flush();
        for (let tries = 0; tries < 80 && qs.length; tries++) {
          await new Promise((r) => setTimeout(r, 25));
          for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { out.push(ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6); ctx.deleteQuery(qs[i]); qs.splice(i, 1); }
        }
      }
      if (!out.length) {                                            // wall clock: batches of frames, each closed by a read-back
        how = 'clock'; const px = new Uint8Array(4), sync = () => ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, px), n = Math.max(3, frames >> 1);
        for (let b = 0; b < 3; b++) { sync(); const t0 = performance.now(); for (let i = 0; i < n; i++) frame(); sync(); out.push((performance.now() - t0) / n); await new Promise((r) => setTimeout(r, 0)); }
      }
      if (out.length) { out.sort((a, b) => a - b); ms = out[out.length >> 1]; }
    } finally { try { view && view.restore && view.restore(); } catch (e) { /* keep going */ } pipe.autoTimer = was; }
    if (ms === null) return null;
    // cost scales roughly with pixels: project this tier's time onto the others
    const px = (n) => Math.min(window.devicePixelRatio || 1, QUALITY[n].pixelRatio) ** 2, here = px(this.qualityName) || 1, budget = 1000 / 60 * 0.8;
    const est = (n, k) => ms * px(n) / here * k;                  // k: rough feature cost relative to this tier
    const rel = { low: 0.45, medium: 0.68, mhigh: 0.82, high: 1, ultra: 1.15 }, k0 = rel[this.qualityName] || 1;
    let tier = 'low';
    for (const n of ['ultra', 'high', 'mhigh', 'medium']) {
      let e = est(n, rel[n] / k0); if (n === 'medium' || n === 'mhigh') e *= 0.6;   // at the 0.7 render scale dynamic resolution may use (0.49 of the pixels, some costs fixed)
      if (e <= budget * (n === 'ultra' ? 0.65 : 1)) { tier = n; break; }   // ultra only with real headroom
    }
    return { tier, ms: +ms.toFixed(2), calib, how };
  }
  // [tier] the GPU's renderer string and class (gpuClass), read once
  gpuInfo() {
    if (this._gpu) return this._gpu;
    let name = '';
    try { const c = this.gl.getContext(), e = c.getExtension('WEBGL_debug_renderer_info'); name = String((e && c.getParameter(e.UNMASKED_RENDERER_WEBGL)) || c.getParameter(c.RENDERER) || ''); } catch (er) { name = ''; }
    return (this._gpu = { name, cls: gpuClass(name) });
  }
  // [tier] The 'auto' tier. A one-shot benchmark (benchmarkTier: ~10 frames of the menu scene at boot) is noisy and judged the
  // whole frame at full resolution, so laptops with Intel graphics landed on LOW. The GPU's class now sets the range and the
  // benchmark only moves within it; dynamic resolution (autoScale) then holds 60 fps by render scale (1 .. 0.7) and only
  // when that is not enough does onSlow step down one tier (TIERS), mid-run deferred to the next loading screen.
  //   apple (M1+)       base chips (Air): MEDIUM-HIGH, the benchmark may move it to MEDIUM or HIGH; Pro / Max / Ultra: HIGH at least, ULTRA with headroom
  //   igpu (Intel, AMD APU) MEDIUM-HIGH (mhigh); HIGH when the benchmark says it fits
  //   dgpu              MEDIUM-HIGH at least, else what the benchmark says
  //   soft              LOW (software rendering)
  //   touch devices     MEDIUM unless the benchmark says otherwise (as before)
  //   unknown           the benchmark, never below MEDIUM; HIGH without one
  // bench: benchmarkTier()'s result or null (hidden tab, no timing).
  autoTier(bench, touch = false) {
    const cls = this.gpuInfo().cls, b = bench && bench.tier, at = (n) => TIERS.indexOf(n), clampT = (t, lo, hi) => TIERS[Math.max(at(lo), Math.min(at(hi), at(t) < 0 ? at(lo) : at(t)))];
    if (cls === 'soft') return 'low';
    if (touch || cls === 'mobile') return b ? clampT(b, 'low', 'high') : 'medium';
    // [gapE] the base M-series chips (MacBook Air, 7-10 GPU cores) start on MEDIUM-HIGH with dynamic resolution and may move to
    // MEDIUM or HIGH by the benchmark; Pro / Max / Ultra keep HIGH at least
    if (cls === 'apple') return /\bapple m\d+\s*(pro|max|ultra)\b/i.test(this.gpuInfo().name) ? clampT(b || 'high', 'high', 'ultra') : clampT(b || 'mhigh', 'medium', 'high');
    if (cls === 'igpu') return clampT(b || 'mhigh', 'mhigh', 'high');
    if (cls === 'dgpu') return clampT(b || 'high', 'mhigh', 'ultra');
    return b ? clampT(b, 'medium', 'ultra') : 'high';
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, this.q.pixelRatio);
    this.gl.setPixelRatio(pr);
    this.gl.setSize(w, h, false);
    // [render] photo.upscale: the canvas takes the screen's own pixels (devicePixelRatio, up to 2) while three and the pipeline
    // keep rendering at the tier's ratio (gl.getDrawingBufferSize and every render target stay that size); the final pass
    // resamples into the bigger canvas (photoreal.js UPSCALE_FS) instead of the browser's bilinear stretch
    { const P = this.q.photo || {}, dpr = Math.min(window.devicePixelRatio || 1, 2), c = this.canvas;
      this.upscaled = !!(this.photoreal && P.upscale && P.taa && dpr > pr * 1.05);
      if (this.upscaled) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      this.outW = c.width; this.outH = c.height; }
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
    if (this.lost) return;
    if (this.photoreal) { this.pipe.render(dt, t); if (this.drs.on && !this.drs.user) this.autoScale(this.frameDt || dt); this.frameDt = 0; return; }
    this.fx.uTime.value = t;
    this.overlayPass.enabled = this.overlayEnabled;
    this.composer.render(dt);
  }
  // Dynamic resolution. Two signals over a ~0.75 s window: the frame interval (are we missing 60 Hz?) and the GPU time of
  // the whole frame from timer queries (how much headroom is there?). Steps down a ladder of render scales when frames run
  // long, and back up only when the GPU time predicts the larger size fits. The canvas keeps its size: the final pass upsamples.
  // [lead] refresh-aware: aims for the display's rate (120 Hz on ProMotion / high-refresh screens, else 60). If 120 cannot be
  // held even at the lowest 120 Hz scale, it settles for 60 at full scale; if 60 cannot be held at the lowest scale, it asks
  // the game (onSlow) to drop a quality tier (shadows, reflections, effects) and starts again from full resolution.
  // [lead] garage / showroom: one car on a turntable costs little, so it is shown at full sharpness: render scale 1,
  // the screen's own pixel ratio (up to 2) and no dynamic resolution until the player drives again
  setShowroom(on) {
    on = !!on; if (on === !!this._showroom) return; this._showroom = on;
    if (on) { this._prPrev = this.q.pixelRatio; this.q.pixelRatio = Math.max(this.q.pixelRatio, Math.min(2, window.devicePixelRatio || 1)); if (this.pipe) { this._scalePrev = this.pipe.scale; this.pipe.setScale(1); } }
    else { if (this._prPrev) this.q.pixelRatio = this._prPrev; if (this.pipe && this._scalePrev && this._scalePrev < 1) this.pipe.setScale(this._scalePrev); }
    this.resize();
  }
  autoScale(dt) {
    if (this._showroom) return;
    const D = this.drs, pipe = this.pipe, L = D.ladder || (D.ladder = [1, 0.9, 0.8, 0.7, 0.6]);
    if ((typeof document !== 'undefined' && document.hidden) || !(dt > 0) || dt > 0.2) { D.n = 0; D.acc = 0; return; }
    D.n = (D.n || 0) + 1; D.acc = (D.acc || 0) + dt; D.cool = Math.max(0, (D.cool || 0) - dt); D.clock = (D.clock || 0) + dt;
    if (D.acc < 0.5 || D.n < 12) return;
    const avg = D.acc / D.n * 1000, gpu = pipe.gpuMs || 0; D.n = 0; D.acc = 0; D.avg = avg;
    if (!D.hz) D.hz = 60;
    if (avg < 10.4 && D.hz !== 120 && !D.no120) D.hz = 120;                          // frames this short: a high-refresh display
    // [lead] keep it crisp: render scale only goes to 0.7 before effects are traded instead (tier drop, never below medium);
    // below 0.7 only once medium is reached. At 120 Hz the scale stays >= 0.9: past that, 60 Hz at full sharpness wins.
    // [tier] (was 0.8) resolution is tried first, a tier only when it cannot hold 60: TAA upsamples 0.7 cleanly
    const fm = 1000 / D.hz, budget = fm * 0.82, soft = D.hz === 120 ? 0.9 : 0.7;
    const floor = D.hz === 120 ? 0.9 : (D.tierFloor ? Math.max(D.min, 0.6) : soft);
    let i = L.indexOf(pipe.scale); if (i < 0) i = 0;
    const slow = avg > fm * 1.1 || gpu > budget * 1.1;
    // [perf] a step up that was slow again within 3 s was a mistake: the next try waits twice as long (8, 16, 32, 60 s). Without
    // GPU timer queries (Safari, Firefox) the step up is a guess on the frame interval alone, and it swung between two scales
    // every ~8.5 s (half a second of dropped frames each time); a step up that holds halves the wait again (drs.noBack: old behaviour, A/B)
    if (slow && D.upAt !== undefined && !D.noBack) { D.back = D.clock - D.upAt < 3 ? Math.min(60, (D.back || 4) * 2) : (D.back || 0) / 2; D.upAt = undefined; }
    if (slow && i < L.length - 1 && L[i + 1] >= floor) {
      i += 1; D.cool = Math.max(4, D.back || 0); D.stuck = 0;
    } else if (slow) {                                                                  // at the floor for now
      D.stuck = (D.stuck || 0) + 1; if (D.stuck < 3) return; D.stuck = 0;
      if (D.hz === 120) { D.hz = 60; D.no120 = true; i = 0; D.cool = 4; }              // settle for 60, full sharpness
      else if (!D.tierFloor && (D.slowR = this.onSlow ? this.onSlow() : false) === true) { i = 0; D.cool = 6; }     // cheaper effects, full sharpness
      else if (D.slowR === 'defer') { if (i < L.length - 1 && L[i + 1] >= 0.6) { i += 1; D.cool = 4; } else return; }   // mid-run: a little softer until the next menu
      else if (!D.tierFloor) { D.tierFloor = true; return; }                          // at medium: now resolution may go lower
      else if (this.onSlow && this.onSlow(true) === true) { i = 0; D.cool = 6; }               // last resort on a very weak machine: low
    } else if (i > 0 && D.cool <= 0 && avg < fm * 1.04 && (!gpu || gpu * (L[i - 1] / L[i]) ** 2 < budget * 0.85)) { i--; D.cool = gpu ? 2.5 : 8; D.stuck = 0; D.upAt = D.clock; }
    else { D.stuck = 0; return; }
    pipe.setScale(L[i]); pipe.gpuMs = 0;
  }
}

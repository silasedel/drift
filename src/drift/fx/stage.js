// DRIFT WORLD — FX stage: everything soft and translucent (tire smoke, dust, spray, exhaust gas, rain, flames) is
// drawn here instead of in the main scene.
//
//   scene depth (photoreal.js) → reduced-resolution linear depth (min / max checkerboard)
//   stage.scene (particles)    → reduced-resolution premultiplied HDR buffer; every particle tests and soft-fades
//                                against that depth itself (no hard cuts into the car or the road)
//   depth-aware upsample       → full-resolution premultiplied buffer, handed back to the pipeline, which lays it
//                                over the lit scene AFTER ambient occlusion and haze and feeds it to the bloom
//
// Why: (1) fill cost of big overlapping puffs drops with the resolution squared, (2) the scene's AO and haze are
// no longer multiplied into the smoke (that was the dark stipple in daylight), (3) true soft particles.
// Hooked into the pipeline with `pipe.fxPass = stage` (see the `// [fx]` lines in src/core/photoreal.js).
//
// Particle materials opt in with `stage.adopt(material)`: it adds the define FX_STAGE and the uniforms
//   uniform sampler2D tFxDepth;   // linear view depth of the scene in metres (reduced resolution)
//   uniform vec2 uFxRes;          // size of the buffer being drawn, for gl_FragCoord.xy / uFxRes
// Blending in the stage buffer: premultiplied "over" = (One, OneMinusSrcAlpha) on colour AND alpha;
// additive light (flames, sparks) = colour (One, One), alpha (Zero, One).
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VS = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const LIN = /* glsl */`
  uniform sampler2D tDepth; uniform vec4 uProj;               // tan(fovX/2), tan(fovY/2), near, far
  float linD(float d){ return uProj.z * uProj.w / (uProj.w - d * (uProj.w - uProj.z)); }
`;
// reduced-resolution depth: alternate the nearest and the farthest of the covered texels, so that the upsample
// finds a sample on either side of every depth edge
const DEPTH_FS = /* glsl */`
  varying vec2 vUv; ${LIN}
  uniform vec2 uTexel;                                         // full-resolution texel
  void main(){
    float a = linD(texture2D(tDepth, vUv + uTexel * vec2(-0.5, -0.5)).x), b = linD(texture2D(tDepth, vUv + uTexel * vec2(0.5, -0.5)).x);
    float c = linD(texture2D(tDepth, vUv + uTexel * vec2(-0.5, 0.5)).x), d = linD(texture2D(tDepth, vUv + uTexel * vec2(0.5, 0.5)).x);
    float lo = min(min(a, b), min(c, d)), hi = max(max(a, b), max(c, d));
    gl_FragColor = vec4(mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 0.5 ? hi : lo, 0.0, 0.0, 1.0);
  }
`;
const UP_FS = /* glsl */`
  varying vec2 vUv; ${LIN}
  uniform sampler2D tLo, tLoDepth; uniform vec2 uLoRes;
  void main(){
    float zf = linD(texture2D(tDepth, vUv).x);
    vec2 p = vUv * uLoRes - 0.5, f = fract(p); ivec2 i0 = ivec2(floor(p)), hi = ivec2(uLoRes) - 1;
    vec4 acc = vec4(0.0); float ws = 0.0;
    float tol = 1.0 / (0.06 * zf + 0.05);
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
      ivec2 q = clamp(i0 + ivec2(i, j), ivec2(0), hi);
      float z = texelFetch(tLoDepth, q, 0).x;
      float w = (i == 0 ? 1.0 - f.x : f.x) * (j == 0 ? 1.0 - f.y : f.y) + 0.02;
      w /= 1.0 + abs(z - zf) * tol * 12.0;
      acc += texelFetch(tLo, q, 0) * w; ws += w;
    }
    gl_FragColor = acc / ws;
  }
`;

export class FxStage {
  /** @param {{ scale?: number }} opts scale = stage resolution / screen resolution (0.5 high, 0.375 low) */
  constructor(opts = {}) {
    this.scene = new THREE.Scene(); this.scene.name = 'FxStage'; this.scene.matrixWorldAutoUpdate = true;
    this.scale = opts.scale ?? 0.5;
    this.enabled = true;
    /** uniforms shared by every adopted particle material */
    this.uniforms = { tFxDepth: { value: null }, uFxRes: { value: new THREE.Vector2(1, 1) } };
    this.quad = new FullScreenQuad(null);
    this.targets = null; this.w = 0; this.h = 0;
    this.pipe = null;
    this.stats = { w: 0, h: 0, drawn: 0 };
    this._clear = new THREE.Color();
  }

  /** Register with the photoreal pipeline (renderer.pipe). */
  attach(pipe) { this.pipe = pipe; if (pipe) pipe.fxPass = this; return this; }
  detach() { if (this.pipe && this.pipe.fxPass === this) this.pipe.fxPass = null; this.pipe = null; }

  /** Make a ShaderMaterial stage-aware (soft depth test in its fragment shader, see header). */
  adopt(material) {
    material.defines = material.defines || {}; material.defines.FX_STAGE = 1;
    material.uniforms.tFxDepth = this.uniforms.tFxDepth; material.uniforms.uFxRes = this.uniforms.uFxRes;
    material.depthTest = false; material.depthWrite = false; material.fog = false;
    material.needsUpdate = true;
    return material;
  }
  add(...objs) { for (const o of objs) this.scene.add(o); }
  remove(...objs) { for (const o of objs) this.scene.remove(o); }

  _build(pipe) {
    this.dispose();
    const w = Math.max(8, Math.round(pipe.w * this.scale)), h = Math.max(8, Math.round(pipe.h * this.scale));
    const mkT = (ww, hh, o) => new THREE.WebGLRenderTarget(ww, hh, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, ...o });
    const T = this.targets = {
      depth: mkT(w, h, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }),
      lo: mkT(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }),
      full: mkT(pipe.w, pipe.h),
    };
    this.w = pipe.w; this.h = pipe.h; this.stats.w = w; this.stats.h = h;
    const mk = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
    this.mDepth = mk(DEPTH_FS, { tDepth: pipe.uDepth, uProj: pipe.uProj, uTexel: { value: new THREE.Vector2(1 / pipe.w, 1 / pipe.h) } });
    this.mUp = mk(UP_FS, { tDepth: pipe.uDepth, uProj: pipe.uProj, tLo: { value: T.lo.texture }, tLoDepth: { value: T.depth.texture }, uLoRes: { value: new THREE.Vector2(w, h) } });
    this.uniforms.tFxDepth.value = T.depth.texture; this.uniforms.uFxRes.value.set(w, h);
  }
  dispose() {
    if (!this.targets) return;
    for (const k in this.targets) this.targets[k].dispose();
    this.mDepth.dispose(); this.mUp.dispose(); this.targets = null;
  }

  /** true when something on the stage would draw this frame */
  active() {
    const ch = this.scene.children;
    for (let i = 0; i < ch.length; i++) { const c = ch[i]; if (c.visible && (!c.geometry || c.geometry.instanceCount === undefined || c.geometry.instanceCount > 0)) return true; }
    return false;
  }

  /**
   * Called by the pipeline right after the main scene render (the scene's depth texture is resolved by then).
   * Returns the full-resolution premultiplied texture to composite, or null when the stage is empty.
   */
  render(gl, cam, pipe) {
    if (!this.enabled || !this.active()) return null;
    if (!this.targets || this.w !== pipe.w || this.h !== pipe.h || this.targets.lo.width !== Math.max(8, Math.round(pipe.w * this.scale))) this._build(pipe);
    const T = this.targets;
    const prevAuto = gl.autoClear, prevAlpha = gl.getClearAlpha(), prevSh = gl.shadowMap.autoUpdate;
    gl.getClearColor(this._clear);
    gl.autoClear = false; gl.shadowMap.autoUpdate = false;
    this.quad.material = this.mDepth; gl.setRenderTarget(T.depth); this.quad.render(gl);
    gl.setRenderTarget(T.lo); gl.setClearColor(0x000000, 0); gl.clear(true, false, false);
    gl.render(this.scene, cam);
    this.quad.material = this.mUp; gl.setRenderTarget(T.full); this.quad.render(gl);
    gl.setClearColor(this._clear, prevAlpha); gl.autoClear = prevAuto; gl.shadowMap.autoUpdate = prevSh;
    return T.full.texture;
  }
}

/** GLSL for adopted materials: soft visibility of a fragment at view depth `z` with half-thickness `t` (metres). */
export const FX_SOFT_GLSL = /* glsl */`
  #ifdef FX_STAGE
    uniform sampler2D tFxDepth; uniform vec2 uFxRes;
    float fxSceneZ(){ return texture2D(tFxDepth, gl_FragCoord.xy / uFxRes).x; }
    float fxSoft(float z, float t){ return clamp((fxSceneZ() - z) / max(t, 1e-3) * 0.5 + 0.5, 0.0, 1.0); }
  #else
    float fxSoft(float z, float t){ return 1.0; }
  #endif
`;

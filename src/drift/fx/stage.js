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
    gl_FragColor = vec4(mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 0.5 ? hi : lo, 6.0e4, 0.0, 1.0);   // g: nearest car glass (none yet)
  }
`;
// car glass: its view depth goes into the G channel (MIN blend keeps the nearest pane and leaves R alone), only where
// the glass is not hidden behind something opaque. Particles behind it are then dimmed by the glass's transmittance.
const GLASS_VS = /* glsl */`varying float vZ; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }`;
// [cine] the occlusion test reads the main scene depth, not the reduced target this pass blends into: reading the texture
// being drawn to was a framebuffer feedback loop (GL_INVALID_OPERATION, the draw was dropped and the glass never registered)
const GLASS_FS = /* glsl */`
  varying float vZ; uniform vec2 uLoRes; ${LIN}
  void main(){
    if (vZ > linD(texture2D(tDepth, gl_FragCoord.xy / uLoRes).x) + 0.08) discard;
    gl_FragColor = vec4(6.0e4, vZ, 6.0e4, 6.0e4);
  }
`;
const UP_FS = /* glsl */`
  varying vec2 vUv; ${LIN}
  uniform sampler2D tLo, tLoDepth; uniform vec2 uLoRes;
  void main(){
    float zf = linD(texture2D(tDepth, vUv).x);
    // nearly every pixel sits in a flat stretch of depth: there a plain bilinear read is the right answer (3 reads, not 9)
    if (abs(texture2D(tLoDepth, vUv).x - zf) < 0.02 * zf + 0.02) { gl_FragColor = texture2D(tLo, vUv); return; }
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
    /** draw the stage into reflection-probe faces too (renderInto): around the car it is a lot of fill, so only the top tier turns it on */
    this.probe = false;
    /** uniforms shared by every adopted particle material */
    this.uniforms = { tFxDepth: { value: null }, uFxRes: { value: new THREE.Vector2(1, 1) }, uFxGlass: { value: 1 } };
    this.sets = []; this.cur = null; this._tick = 0; this.glass = []; this.glassScene = null; this.mGlass = null; this.mDepth = null; this.mUp = null;
    this.quad = new FullScreenQuad(null);
    this.w = 0; this.h = 0;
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
    material.uniforms.tFxDepth = this.uniforms.tFxDepth; material.uniforms.uFxRes = this.uniforms.uFxRes; material.uniforms.uFxGlass = this.uniforms.uFxGlass;
    material.depthTest = false; material.depthWrite = false; material.fog = false;
    material.needsUpdate = true;
    return material;
  }
  add(...objs) { for (const o of objs) this.scene.add(o); }
  remove(...objs) { for (const o of objs) this.scene.remove(o); }

  /** Car glass: meshes whose panes tint whatever is seen through them, and how much light they let through (0..1). */
  setGlass(meshes, transmittance = 0.42) {
    const sc = this.glassScene || (this.glassScene = new THREE.Scene());
    sc.clear(); this.glass = [];
    if (!this.mGlass) this.mGlass = new THREE.ShaderMaterial({ vertexShader: GLASS_VS, fragmentShader: GLASS_FS, uniforms: { tLoDepth: { value: null }, uLoRes: { value: new THREE.Vector2(1, 1) }, tDepth: { value: null }, uProj: { value: new THREE.Vector4(1, 1, 0.1, 1000) } }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    for (const m of meshes || []) { const p = new THREE.Mesh(m.geometry, this.mGlass); p.matrixAutoUpdate = false; p.matrixWorldAutoUpdate = false; p.frustumCulled = false; sc.add(p); this.glass.push([m, p]); }
    this.uniforms.uFxGlass.value = transmittance;
  }

  // Target sets are kept per size (three of them): dynamic resolution mostly steps between neighbouring scales, so
  // after the first visit nothing is allocated. The two pass materials are compiled once and only re-pointed.
  _set(pipe) {
    const lw = Math.max(8, Math.round(pipe.w * this.scale)), lh = Math.max(8, Math.round(pipe.h * this.scale)), key = pipe.w + 'x' + pipe.h + '/' + lw;
    let S = this.cur;
    if (!S || S.key !== key) {
      S = null; for (const q of this.sets) if (q.key === key) S = q;
      if (!S) {
        const mkT = (ww, hh, o) => new THREE.WebGLRenderTarget(ww, hh, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, ...o });
        S = { key, w: pipe.w, h: pipe.h, lw, lh,
          depth: mkT(lw, lh, { format: THREE.RGFormat }), lo: mkT(lw, lh), full: mkT(pipe.w, pipe.h) };   // linear: particles read exact texel centres, the upsample reads between them
        this.sets.push(S);
        if (this.sets.length > 3) { let o = 0; for (let i = 1; i < this.sets.length; i++) if (this.sets[i].used < this.sets[o].used) o = i; const dead = this.sets.splice(o, 1)[0]; dead.depth.dispose(); dead.lo.dispose(); dead.full.dispose(); }
      }
      if (!this.mDepth) {
        const mk = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
        this.mDepth = mk(DEPTH_FS, { tDepth: pipe.uDepth, uProj: pipe.uProj, uTexel: { value: new THREE.Vector2() } });
        this.mUp = mk(UP_FS, { tDepth: pipe.uDepth, uProj: pipe.uProj, tLo: { value: null }, tLoDepth: { value: null }, uLoRes: { value: new THREE.Vector2() } });
      }
      this.cur = S; this.w = S.w; this.h = S.h; this.stats.w = lw; this.stats.h = lh;
      this.mDepth.uniforms.uTexel.value.set(1 / S.w, 1 / S.h);
      const U = this.mUp.uniforms; U.tLo.value = S.lo.texture; U.tLoDepth.value = S.depth.texture; U.uLoRes.value.set(lw, lh);
      this.uniforms.tFxDepth.value = S.depth.texture; this.uniforms.uFxRes.value.set(lw, lh);
      if (this.mGlass) { this.mGlass.uniforms.tLoDepth.value = S.depth.texture; this.mGlass.uniforms.uLoRes.value.set(lw, lh); }
    }
    S.used = ++this._tick;
    return S;
  }
  dispose() {
    for (const S of this.sets) { S.depth.dispose(); S.lo.dispose(); S.full.dispose(); }
    this.sets.length = 0; this.cur = null;
    if (this.mDepth) { this.mDepth.dispose(); this.mUp.dispose(); this.mDepth = this.mUp = null; }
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
    const T = this._set(pipe);
    const prevAuto = gl.autoClear, prevAlpha = gl.getClearAlpha(), prevSh = gl.shadowMap.autoUpdate;
    gl.getClearColor(this._clear);
    gl.autoClear = false; gl.shadowMap.autoUpdate = false;
    this.quad.material = this.mDepth; gl.setRenderTarget(T.depth); this.quad.render(gl);
    if (this.glass.length) {
      if (this.mGlass.uniforms.tLoDepth.value !== T.depth.texture) { this.mGlass.uniforms.tLoDepth.value = T.depth.texture; this.mGlass.uniforms.uLoRes.value.set(T.lw, T.lh); }
      this.mGlass.uniforms.tDepth.value = pipe.uDepth.value; this.mGlass.uniforms.uProj.value.copy(pipe.uProj.value);   // [cine]
      let any = false;
      for (const [m, p] of this.glass) { p.visible = m.visible && !!m.parent; if (p.visible) { p.matrixWorld.copy(m.matrixWorld); any = true; } }
      if (any) gl.render(this.glassScene, cam);
    }
    gl.setRenderTarget(T.lo); gl.setClearColor(0x000000, 0); gl.clear(true, false, false);
    gl.render(this.scene, cam);
    this.quad.material = this.mUp; gl.setRenderTarget(T.full); this.quad.render(gl);
    gl.setClearColor(this._clear, prevAlpha); gl.autoClear = prevAuto; gl.shadowMap.autoUpdate = prevSh;
    return T.full.texture;
  }

  /**
   * Draw the stage into some other view (a reflection probe face, a mirror): no soft depth test there, and nothing
   * that only makes sense for the main camera (objects with userData.fxMainOnly: the near-camera veil, the weather).
   * The caller has bound and cleared `target`; `w`, `h` are its size.
   */
  renderInto(gl, camera, target, w, h, face) {
    if (!this.enabled || !this.probe || !this.active()) return;
    if (!FxStage.far) { const t = new THREE.DataTexture(new Float32Array([6e4, 6e4, 6e4, 6e4]), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; FxStage.far = t; }
    const U = this.uniforms, d0 = U.tFxDepth.value, rx = U.uFxRes.value.x, ry = U.uFxRes.value.y, auto = gl.autoClear, hid = this._hid || (this._hid = []);
    for (const c of this.scene.children) if (c.visible && c.userData.fxMainOnly) { c.visible = false; hid.push(c); }
    U.tFxDepth.value = FxStage.far; U.uFxRes.value.set(w, h);
    gl.autoClear = false; if (target !== undefined) gl.setRenderTarget(target, face); gl.render(this.scene, camera); gl.autoClear = auto;
    U.tFxDepth.value = d0; U.uFxRes.value.set(rx, ry);
    for (const c of hid) c.visible = true; hid.length = 0;
  }
}

/** GLSL for adopted materials: soft visibility of a fragment at view depth `z` with half-thickness `t` (metres). */
export const FX_SOFT_GLSL = /* glsl */`
  #ifdef FX_STAGE
    uniform sampler2D tFxDepth; uniform vec2 uFxRes; uniform float uFxGlass;
    float fxSceneZ(){ return texture2D(tFxDepth, gl_FragCoord.xy / uFxRes).x; }
    // r: scene depth, g: nearest car glass. Behind the glass a particle is seen through it: dimmed by its transmittance.
    float fxSoft(float z, float t){
      vec2 d = texture2D(tFxDepth, gl_FragCoord.xy / uFxRes).xy;
      return clamp((d.x - z) / max(t, 1e-3) * 0.5 + 0.5, 0.0, 1.0) * (z > d.y + 0.04 ? uFxGlass : 1.0);
    }
  #else
    float fxSoft(float z, float t){ return 1.0; }
  #endif
`;

// ---------------------------------------------------------------------------------------------- stream buffers
// Per-frame vertex data without the stall. three rewrites a dynamic buffer with bufferSubData at the moment the mesh is
// drawn; when the GPU still has draws queued from that buffer the driver waits for them first. Measured in this game:
// +3.6 ms of GPU time per frame for a 60-instance buffer (the exhaust vapor on the heights), far more than drawing it.
// A stream buffer is uploaded by us instead, with bufferData (new storage every time, nothing to wait for), from the
// system's own update, before any render pass of the frame is open. Until the GL handle is known (first frame, or no
// context registered as in the standalone preview) it falls back to three's own path.
let FX_CTX = null;
/** Register the WebGL2 context (DriftFX does: game.renderer.gl.getContext()). */
export function setFxContext(ctx) { FX_CTX = ctx || null; }
/** Turn an InterleavedBuffer into a stream buffer (call once, right after creating it). */
export function streamBuffer(ib) {
  ib.setUsage(THREE.StreamDrawUsage); ib._glHandle = null;
  ib.onUploadCallback = function () { if (FX_CTX) this._glHandle = FX_CTX.getParameter(FX_CTX.ARRAY_BUFFER_BINDING); };   // three has just bound it
  return ib;
}
/** The first `floats` values of ib.array are this frame's data. */
export function streamUpload(ib, floats) {
  if (!(floats > 0)) return;
  const gl = FX_CTX, h = ib._glHandle;
  if (gl && h && !gl.isContextLost()) { gl.bindBuffer(gl.ARRAY_BUFFER, h); gl.bufferData(gl.ARRAY_BUFFER, ib.array, gl.STREAM_DRAW, 0, floats); }
  else { ib.clearUpdateRanges(); ib.addUpdateRange(0, floats); ib.needsUpdate = true; }
}

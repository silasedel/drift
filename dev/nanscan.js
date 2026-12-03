// [nan] Dev helper: find NaN / Inf / huge values in the photoreal pipeline's buffers. In the page (?dev&mute):
//   const N = await import('/dev/nanscan.js'); N.hook();      // every pass output is checked (slow: debugging only)
//   W.step(60); N.report();                                    // { passName: { frames, nan, inf, huge, first: [x, y] } }
//   N.scan(texture, w, h)                                      // one texture now -> { nan, inf, huge, first }
//   N.unhook();
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const B = 8;   // block size of the reduction: one output texel per BxB input texels
const FS = /* glsl */`
  precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uSize;
  void main(){
    vec2 base = floor(gl_FragCoord.xy) * ${B}.0; float n = 0.0, f = 0.0, h = 0.0;
    for (int y = 0; y < ${B}; y++) for (int x = 0; x < ${B}; x++) {
      vec2 p = base + vec2(float(x), float(y)) + 0.5; if (p.x > uSize.x || p.y > uSize.y) continue;
      vec4 c = texture2D(tSrc, p / uSize);
      bool isN = any(isnan(c)) || !(c.r == c.r && c.g == c.g && c.b == c.b);
      bool isI = !isN && (any(isinf(c.rgb)));
      if (isN) n = 1.0; else if (isI) f = 1.0; else if (max(c.r, max(c.g, c.b)) > 30000.0) h = 1.0;
    }
    gl_FragColor = vec4(n, f, h, 1.0);
  }`;
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
let quad, mat, rt, stats = {}, orig = null;

export function scan(tex, w, h) {
  const g = window.__game, gl = g.renderer.gl;
  if (!quad) { mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { tSrc: { value: null }, uSize: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false }); quad = new FullScreenQuad(mat); }
  const ow = Math.ceil(w / B), oh = Math.ceil(h / B);
  if (!rt || rt.width !== ow || rt.height !== oh) { rt && rt.dispose(); rt = new THREE.WebGLRenderTarget(ow, oh, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
  const prev = gl.getRenderTarget(); mat.uniforms.tSrc.value = tex; mat.uniforms.uSize.value.set(w, h);
  gl.setRenderTarget(rt); quad.render(gl);
  const px = new Uint8Array(ow * oh * 4); gl.readRenderTargetPixels(rt, 0, 0, ow, oh, px); gl.setRenderTarget(prev);
  const r = { nan: 0, inf: 0, huge: 0, first: null };
  for (let i = 0; i < ow * oh; i++) {
    const a = px[i * 4] > 127, b = px[i * 4 + 1] > 127, c = px[i * 4 + 2] > 127;
    if (a) r.nan++; if (b) r.inf++; if (c) r.huge++;
    if ((a || b || c) && !r.first) r.first = [(i % ow) * B / w, Math.floor(i / ow) * B / h].map((v) => +v.toFixed(3));
  }
  return r;
}
// every pipeline pass + the scene buffer after the scene render
export function hook() {
  const g = window.__game, pipe = g.renderer.pipe; if (orig) return;
  orig = pipe.pass; let busy = false;
  const note = (name, t) => {
    if (busy || !t) return; busy = true;
    try { const s = scan(t.texture, t.width, t.height), e = stats[name] || (stats[name] = { frames: 0, nan: 0, inf: 0, huge: 0, first: null }); e.frames++; e.nan += s.nan; e.inf += s.inf; e.huge += s.huge; if (!e.first && s.first) e.first = s.first; } finally { busy = false; }
  };
  const names = new Map();
  pipe.pass = function (m, target) {
    if (!names.size) for (const k of Object.keys(pipe)) if (pipe[k] && pipe[k].isShaderMaterial) names.set(pipe[k], k);
    if (m === pipe.mTaa || m === pipe.mAH || m === pipe.mMb) note('scene(before ' + (names.get(m) || '?') + ')', pipe.targets.scene);
    const r = orig.call(this, m, target);
    if (target) note(names.get(m) || 'pass', target);
    return r;
  };
}
export function unhook() { const pipe = window.__game.renderer.pipe; if (orig) pipe.pass = orig; orig = null; }
export function report(reset = true) { const s = stats; if (reset) stats = {}; const out = {}; for (const k in s) if (s[k].nan || s[k].inf || s[k].huge) out[k] = s[k]; out._passes = Object.keys(s).length; return out; }
// sanity check of the detector itself: a half-float target filled with NaN / Inf / 1e5 / 1 in four bands
export function selftest() {
  const gl = window.__game.renderer.gl, t = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType, depthBuffer: false });
  const m = new THREE.ShaderMaterial({ vertexShader: VS, uniforms: { uZ: { value: 0 } }, fragmentShader: 'uniform float uZ; void main(){ float x = gl_FragCoord.x; float z = uZ; vec3 c = x < 16.0 ? vec3((1.0 / z) - (1.0 / z) + sqrt(z - 1.0)) : x < 32.0 ? vec3(1.0 / z) : x < 48.0 ? vec3(60000.0) : vec3(1.0); gl_FragColor = vec4(c, 1.0); }' });
  const q = new FullScreenQuad(m), prev = gl.getRenderTarget(); gl.setRenderTarget(t); q.render(gl); gl.setRenderTarget(prev);
  const r = scan(t.texture, 64, 64); const px = new Uint16Array(4 * 64); gl.readRenderTargetPixels(t, 0, 0, 64, 1, px); r.raw = [4, 20, 40, 60].map((x) => THREE.DataUtils.fromHalfFloat(px[x * 4])); t.dispose(); m.dispose(); return r;   // expect nan 16, inf 16, huge 16 (blocks of 8x8: 2x8 each)
}
// the car probe's six faces (half floats, level 0): { nan, inf, max, faces } — an Inf here spreads through the whole mip chain
export function probe() {
  const g = window.__game, P = g.reflect && g.reflect.probe; if (!P) return null;
  const gl = g.renderer.gl, s = P.rt.width, buf = new Uint16Array(s * s * 4), r = { nan: 0, inf: 0, max: 0, faces: [] };
  for (let f = 0; f < 6; f++) {
    gl.readRenderTargetPixels(P.rt, 0, 0, s, s, buf, f); let n = 0, i = 0, mx = 0;
    for (let k = 0; k < buf.length; k++) { if ((k & 3) === 3) continue; const h = buf[k]; if ((h & 0x7c00) === 0x7c00) { if (h & 0x3ff) n++; else i++; } else { const v = THREE.DataUtils.fromHalfFloat(h); if (v > mx) mx = v; } }
    r.nan += n; r.inf += i; r.max = Math.max(r.max, mx); r.faces.push([n, i, Math.round(mx)]);
  }
  return r;
}

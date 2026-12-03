// [lights] Dev helper for the lamp drive tests: linear view depth (m) of the last rendered frame at given pixels.
//   const D = await import('/dev/lampdepth.js'); const z = D.depthAt([[x, y], ...]);   // x, y in canvas pixels, y down
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
let rt, quad, mat, buf;
export function depthAt(pts) {
  const g = window.__game, gl = g.renderer.gl, pipe = g.renderer.pipe, n = Math.max(1, pts.length);
  if (!mat) {
    mat = new THREE.ShaderMaterial({ uniforms: { tDepth: pipe.uDepth, uProj: pipe.uProj, tPts: { value: null } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tDepth, tPts; uniform vec4 uProj; void main(){ vec2 uv = texelFetch(tPts, ivec2(gl_FragCoord.xy), 0).xy; float d = texture2D(tDepth, uv).x; gl_FragColor = vec4(uProj.z * uProj.w / (uProj.w - d * (uProj.w - uProj.z)), 0.0, 0.0, 1.0); }' });
    quad = new FullScreenQuad(mat);
  }
  if (!rt || rt.width < n) { rt && rt.dispose(); rt = new THREE.WebGLRenderTarget(Math.max(n, 256), 1, { type: THREE.FloatType, depthBuffer: false }); buf = new Float32Array(rt.width * 4); }
  const W = gl.domElement.width, H = gl.domElement.height, uv = new Float32Array(rt.width * 4);
  pts.forEach((p, i) => { uv[i * 4] = (p[0] + 0.5) / W; uv[i * 4 + 1] = 1 - (p[1] + 0.5) / H; });
  const t = new THREE.DataTexture(uv, rt.width, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; mat.uniforms.tPts.value = t;
  const prev = gl.getRenderTarget(); gl.setRenderTarget(rt); quad.render(gl); gl.readRenderTargetPixels(rt, 0, 0, rt.width, 1, buf); gl.setRenderTarget(prev); t.dispose();
  return pts.map((p, i) => buf[i * 4]);
}

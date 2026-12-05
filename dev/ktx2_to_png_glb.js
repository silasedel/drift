// [polishN] Page-side converter: a GLB whose textures are KTX2 / Basis (the Southline library's optimized vegetation) -> the
// same GLB with PNG textures, so the game's plain GLTFLoader (no Basis transcoder on main) can load it. Each compressed
// texture is transcoded by three's KTX2Loader (the transcoder served from node_modules), drawn into a canvas through a
// full-screen pass on the game's renderer, and the scene is written back with GLTFExporter.
//   in the page (dev server): const K = await import('/dev/ktx2_to_png_glb.js'); const b64 = await K.convert('/drift/props/_tmp/x.glb', 1024)
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

let ktx = null;
function loader(renderer) {
  if (!ktx) { ktx = new KTX2Loader().setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(renderer); }
  return new GLTFLoader().setKTX2Loader(ktx);
}
// draw a (possibly GPU-compressed) texture into a canvas of at most maxPx, straight values (no colour conversion)
function toCanvas(renderer, tex, maxPx) {
  const w0 = tex.image.width || 1024, h0 = tex.image.height || 1024, k = Math.min(1, maxPx / Math.max(w0, h0)), w = Math.round(w0 * k), h = Math.round(h0 * k);
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, colorSpace: THREE.NoColorSpace });
  const mat = new THREE.ShaderMaterial({ uniforms: { t: { value: tex } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D t; varying vec2 vU; void main(){ gl_FragColor = texture2D(t, vU); }', depthTest: false, depthWrite: false });
  const was = tex.colorSpace; tex.colorSpace = THREE.NoColorSpace; tex.needsUpdate = true;   // sample the stored values as they are
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); sc.add(q);
  const prevRT = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(prevRT);
  const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d'), id = cx.createImageData(w, h);
  for (let y = 0; y < h; y++) id.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);   // render targets are bottom-up
  cx.putImageData(id, 0, 0); rt.dispose(); mat.dispose(); tex.colorSpace = was;
  const out = new THREE.CanvasTexture(cv); out.colorSpace = was; out.flipY = false; out.wrapS = tex.wrapS; out.wrapT = tex.wrapT; return out;
}
// texUrl: take the materials (by name) from another file, e.g. the LOD0 of a library model whose LOD1 carries no textures
export async function convert(url, maxPx = 1024, texUrl = null) {
  const g = window.__game, R = g.renderer.gl;
  const gltf = await loader(R).loadAsync(url), done = new Map(), slots = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'emissiveMap'];
  if (texUrl) {
    const src = await loader(R).loadAsync(texUrl), byName = new Map();
    src.scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) byName.set(m.name, m); });
    gltf.scene.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map((m) => byName.get(m.name) || m) : byName.get(o.material.name) || o.material; });
  }
  gltf.scene.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) for (const s of slots) { const t = m[s]; if (!t) continue;
    if (!done.has(t)) done.set(t, toCanvas(R, t, maxPx)); m[s] = done.get(t); } });
  const buf = await new GLTFExporter().parseAsync(gltf.scene, { binary: true });
  let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return { b64: btoa(s), textures: done.size, bytes: b.length };
}

// Small helpers shared by the dressing modules.
import * as THREE from 'three';

// weighted pick: list of [value, weight], r in 0..1
export const pick = (list, r) => { let t = 0; for (const [, w] of list) t += w; let x = r * t; for (const [n, w] of list) { x -= w; if (x <= 0) return n; } return list[0][0]; };

// [nat] ---------------------------------------------------------------------------------------------------------
// Tree impostors baked at load time from the real prop meshes, so the far forest has exactly the colours of the near trees.
// entries: [{ name, parts: [{ geometry, material }], tints: [THREE.Color | null per part] }]
// → { texture, cells: { name: { uv: [u0, v0, u1, v1], w, h } } }   (w, h = metres the cell covers; the trunk stands at the cell's centre)
const BAKE_VS = 'varying vec2 vUv; varying vec3 vN; void main() { vUv = uv; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const BAKE_FS = `uniform sampler2D map; uniform vec3 tint; uniform float cut, snow; varying vec2 vUv; varying vec3 vN;
  void main() { vec4 c = texture2D(map, vUv); if (c.a < cut) discard; vec3 n = gl_FrontFacing ? vN : -vN;
    vec3 col = mix(c.rgb * tint, vec3(0.84, 0.88, 0.95), snow * smoothstep(0.08, 0.5, n.y));
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;
export function bakeImpostors(gl, entries, { snow = 0, width = 2048, height = 1024 } = {}) {
  const n = entries.length; if (!n) return null;
  const cols = Math.ceil(n / 2), rows = n > cols ? 2 : 1, cw = Math.floor(width / cols), ch = Math.floor(height / rows);
  const rt = new THREE.WebGLRenderTarget(width, height, { depthBuffer: true, format: THREE.RGBAFormat, type: THREE.UnsignedByteType });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const prevRT = gl.getRenderTarget(), prevAuto = gl.autoClear, cc = gl.getClearColor(new THREE.Color()), ca = gl.getClearAlpha(), prevShadow = gl.shadowMap.enabled;
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(), cells = {}, box = new THREE.Box3(), made = [];
  gl.shadowMap.enabled = false; gl.autoClear = false; gl.setClearColor(0x000000, 0);
  rt.scissorTest = false; gl.setRenderTarget(rt); gl.clear(true, true, true);
  entries.forEach((e, i) => {
    scene.clear(); box.makeEmpty();
    e.parts.forEach((p, k) => {
      if (!p.geometry.boundingBox) p.geometry.computeBoundingBox();
      box.union(p.geometry.boundingBox);
      const m = p.material, mat = new THREE.ShaderMaterial({ vertexShader: BAKE_VS, fragmentShader: BAKE_FS, side: THREE.DoubleSide,
        uniforms: { map: { value: m.map || white }, tint: { value: (e.tints && e.tints[k]) || new THREE.Color(m.color ? m.color.getHex() : 0xffffff) }, cut: { value: m.alphaTest > 0 ? Math.max(m.alphaTest, 0.3) : 0 }, snow: { value: snow } } });
      scene.add(new THREE.Mesh(p.geometry, mat)); made.push(mat);
    });
    const r = Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z)) * 1.02, h = box.max.y * 1.02, w = r * 2;
    const vw = Math.floor(Math.min(cw - 4, (ch - 4) * w / h)), vh = Math.floor(vw * h / w), x0 = (i % cols) * cw + 2, y0 = Math.floor(i / cols) * ch + 2;
    cam.left = -r; cam.right = r; cam.bottom = 0; cam.top = h; cam.near = 0.1; cam.far = r * 4 + 10; cam.position.set(0, 0, r * 2 + 5); cam.lookAt(0, 0, 0); cam.rotation.set(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    rt.viewport.set(x0, y0, vw, vh); rt.scissor.set(x0, y0, vw, vh); rt.scissorTest = true;
    gl.setRenderTarget(rt); gl.render(scene, cam);
    cells[e.name] = { uv: [(x0 + 1) / width, (y0 + 1) / height, (x0 + vw - 1) / width, (y0 + vh - 1) / height], w, h, px: [x0, y0, vw, vh] };
  });
  const buf = new Uint8Array(width * height * 4);
  rt.scissorTest = false; rt.viewport.set(0, 0, width, height); gl.setRenderTarget(rt);
  gl.readRenderTargetPixels(rt, 0, 0, width, height, buf);
  gl.setRenderTarget(prevRT); gl.autoClear = prevAuto; gl.setClearColor(cc, ca); gl.shadowMap.enabled = prevShadow;
  // empty texels take the mean colour of their tree, so mip-mapping never pulls a dark halo around the crowns
  for (const c of Object.values(cells)) {
    const [x0, y0, vw, vh] = c.px; let r = 0, g = 0, b = 0, m = 0;
    for (let y = y0; y < y0 + vh; y++) for (let x = x0; x < x0 + vw; x++) { const o = (y * width + x) * 4; if (buf[o + 3] > 127) { r += buf[o]; g += buf[o + 1]; b += buf[o + 2]; m++; } }
    if (!m) continue; r = Math.round(r / m); g = Math.round(g / m); b = Math.round(b / m);
    for (let y = y0 - 2; y < y0 + vh + 2; y++) for (let x = x0 - 2; x < x0 + vw + 2; x++) { const o = (y * width + x) * 4; if (buf[o + 3] <= 127) { buf[o] = r; buf[o + 1] = g; buf[o + 2] = b; buf[o + 3] = 0; } else buf[o + 3] = 255; }
    delete c.px;
  }
  rt.dispose(); made.forEach((m) => m.dispose());
  const texture = new THREE.DataTexture(buf, width, height, THREE.RGBAFormat); texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter; texture.anisotropy = 4; texture.needsUpdate = true;
  return { texture, cells };
}

// Card geometry helpers. Cards carry both windings and soft "canopy" normals (FrontSide material): a DoubleSide card flips its
// normal on the back face, which lights one side of every plant like a ceiling.
export function quadCards(list) {   // list: [{ a:[x,y,z], b, c, d (counter-clockwise from bottom-left), uv:[u0,v0,u1,v1], nb:[x,y,z] bottom normal, nt: top normal }]
  const pos = [], uv = [], nor = [], idx = [];
  for (const q of list) {
    const o = pos.length / 3, [u0, v0, u1, v1] = q.uv, nb = q.nb || [0, 1, 0], nt = q.nt || nb;
    pos.push(...q.a, ...q.b, ...q.c, ...q.d); uv.push(u0, v0, u1, v0, u1, v1, u0, v1); nor.push(...nb, ...nb, ...nt, ...nt);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3, o, o + 2, o + 1, o, o + 3, o + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx); g.computeBoundingSphere(); return g;
}
// two crossed upright quads for a baked tree impostor cell
export function crossGeo(cell, planes = 2) {
  const list = [], w = cell.w / 2, h = cell.h;
  for (let i = 0; i < planes; i++) {
    const a = i * Math.PI / planes + 0.3, dx = Math.cos(a) * w, dz = Math.sin(a) * w;
    list.push({ a: [-dx, 0, -dz], b: [dx, 0, dz], c: [dx, h, dz], d: [-dx, h, -dz], uv: cell.uv, nb: [0.0, 0.85, 0.0], nt: [0, 1, 0] });
  }
  return quadCards(list);
}

// hanging cables between successive points (pole tops): one merged mesh of thin three-sided tubes
export function cableGeo(spans, { sag = 0.9, seg = 10, radius = 0.014 } = {}) {   // spans: [[Vector3 a, Vector3 b], ...]
  const pos = [], idx = [], nor = [], p = new THREE.Vector3(), q = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), t = new THREE.Vector3();
  for (const [a, b] of spans) {
    const len = a.distanceTo(b), drop = sag * (len / 60) ** 2, base = pos.length / 3;
    t.subVectors(b, a).normalize(); side.crossVectors(t, up).normalize();
    for (let i = 0; i <= seg; i++) {
      const u = i / seg; p.lerpVectors(a, b, u); p.y -= drop * 4 * u * (1 - u);
      for (let k = 0; k < 3; k++) { const ang = k * 2.094, cx = Math.cos(ang), cy = Math.sin(ang); q.copy(p).addScaledVector(side, cx * radius).addScaledVector(up, cy * radius); pos.push(q.x, q.y, q.z); nor.push(side.x * cx, cy, side.z * cx); }
      if (i < seg) for (let k = 0; k < 3; k++) { const a0 = base + i * 3 + k, a1 = base + i * 3 + (k + 1) % 3, b0 = a0 + 3, b1 = a1 + 3; idx.push(a0, b0, a1, a1, b0, b1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}

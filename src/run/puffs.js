import * as THREE from 'three';

// [puffs] Many soft sprites (steam, smoke, hill fog) in one draw. Each was a THREE.Sprite with a material of its own: 69 of the
// 400 draws of a frame on Volcano Island. Here they are instances of one camera-facing quad with three's own sprite shader, so
// the picture is the same; the instances are written far to near each frame, and the mesh stands at its nearest puff in front
// of the camera, which is where the renderer sorts it among the other see-through things (the car's glass).
//   const P = new Puffs(level, texture, n, { fog, renderOrder }); then every frame: P.set(i, x, y, z, w, h, alpha, r, g, b, rot) for
//   each puff and P.commit(cam)
const VERT = THREE.ShaderLib.sprite.vertexShader, FRAG = THREE.ShaderLib.sprite.fragmentShader;
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('[puffs] sprite shader changed: ' + a); return s.replace(a, b); };
export class Puffs {
  constructor(level, map, n, { fog = true, renderOrder = 0, name = 'kit:puffs' } = {}) {
    let v = VERT; v = swap(v, 'uniform float rotation;\nuniform vec2 center;', 'attribute vec4 iPos; attribute vec4 iCol; attribute vec2 iSize; varying vec4 vPuff;');
    v = swap(v, 'vec4 mvPosition = modelViewMatrix[ 3 ];', 'vPuff = iCol; float rotation = iPos.w; vec2 center = vec2( 0.5 ); vec4 mvPosition = viewMatrix * vec4( iPos.xyz, 1.0 );');
    v = swap(v, 'vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );', 'vec2 scale = iSize;');
    let f = swap(FRAG, 'uniform vec3 diffuse;\nuniform float opacity;', 'varying vec4 vPuff;'); f = swap(f, 'vec4( diffuse, opacity )', 'vPuff');
    const U = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, mapTransform: { value: new THREE.Matrix3() } }]); U.map.value = map;
    const mat = new THREE.ShaderMaterial({ name: 'puffs', uniforms: U, defines: { USE_MAP: '', MAP_UV: 'uv', USE_SIZEATTENUATION: '' }, vertexShader: v, fragmentShader: f, transparent: true, depthWrite: false, fog });
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.setIndex(q.index); g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.n = n; this.src = new Float32Array(n * 10); this.order = new Uint32Array(n); this.z = new Float32Array(n);
    this.at = [['iPos', 4], ['iCol', 4], ['iSize', 2]].map(([k, s]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; });
    g.instanceCount = 0; const m = this.mesh = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = false; m.renderOrder = renderOrder; m.name = name; m.raycast = () => {}; m.userData.noCull = true; level.root.add(m);
  }
  set(i, x, y, z, w, h, a, r = 1, g = 1, b = 1, rot = 0) { const S = this.src, o = i * 10; S[o] = x; S[o + 1] = y; S[o + 2] = z; S[o + 3] = rot; S[o + 4] = r; S[o + 5] = g; S[o + 6] = b; S[o + 7] = a; S[o + 8] = w; S[o + 9] = h; }
  commit(cam) {
    const S = this.src, O = this.order, Z = this.z, [P, C, W] = this.at.map((a) => a.array); let k = 0, near = -1, nz = Infinity;
    const E = cam ? cam.matrixWorld.elements : null;
    for (let i = 0; i < this.n; i++) {
      const o = i * 10; if (S[o + 7] < 0.002) continue;
      Z[i] = E ? -((S[o] - E[12]) * E[8] + (S[o + 1] - E[13]) * E[9] + (S[o + 2] - E[14]) * E[10]) : 0; if (Z[i] > 0 && Z[i] < nz) { nz = Z[i]; near = i; }
      let j = k++; while (j > 0 && Z[O[j - 1]] < Z[i]) { O[j] = O[j - 1]; j--; } O[j] = i;   // far to near (almost in order from the last frame's layout: few moves)
    }
    for (let j = 0; j < k; j++) { const o = O[j] * 10; for (let c = 0; c < 4; c++) { P[j * 4 + c] = S[o + c]; C[j * 4 + c] = S[o + 4 + c]; } W[j * 2] = S[o + 8]; W[j * 2 + 1] = S[o + 9]; }
    for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, k * a.itemSize); a.needsUpdate = true; }
    this.mesh.geometry.instanceCount = k; this.mesh.visible = k > 0; if (near >= 0) this.mesh.position.set(S[near * 10], S[near * 10 + 1], S[near * 10 + 2]);
  }
}

// [coll] Japanese curve mirrors (カーブミラー) that really reflect: one small cube map is rendered live at the mirror nearest
// the camera (one face per frame, 128 px, only within ~120 m of a mirror and on medium and up), and the glass of every mirror
// samples it with a convex normal: the disc's normal is bent outward toward its rim like a sphere cap (radius ~0.7 m on a
// 0.8 m mirror), so the image is the wide, shrunken, bowed view of a real convex traffic mirror. Frames and poles keep the
// pack's orange paint; the glass gets a faint tint and a little haze. setupCurveMirrors(level) after the dressing.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _v = new THREE.Vector3();

export function setupCurveMirrors(level) {
  const sets = (level.instSets || []).filter((s) => /^sak_mirror/.test(s.name)); if (!sets.length) return 0;
  const R = level.renderer, gl = R && R.gl; if (!gl) return 0;
  // the glass parts: instanced meshes of the mirror groups whose material is the mirror surface
  const glass = [], groups = [];
  level.root.traverse((o) => { if (/^kit:sak_mirror/.test(o.name)) groups.push(o); });
  for (const g of groups) for (const im of g.children) if (im.isInstancedMesh && /^Mirror\./.test(im.material.name || '')) glass.push(im);
  if (!glass.length) return 0;
  // the glass disc's centre and normal in the prop's own frame (from its geometry)
  const geo = glass[0].geometry; geo.computeBoundingBox(); const bb = geo.boundingBox, c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
  const N = geo.attributes.normal, nAvg = new THREE.Vector3(); for (let i = 0; i < N.count; i++) nAvg.x += N.getX(i), nAvg.y += N.getY(i), nAvg.z += N.getZ(i); nAvg.normalize();
  const radius = Math.max(sz.x, sz.y, sz.z) / 2;
  // every mirror's glass centre in the world
  const spots = []; for (const s of sets) for (let i = 0; i < s.n; i++) { _m.fromArray(s.MS, i * 16); spots.push(c.clone().applyMatrix4(_m)); }
  const rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cube = new THREE.CubeCamera(0.4, 600, rt); cube.layers.mask = 1; for (const ch of cube.children) ch.layers.mask = 1;   // layer 0: the map without foliage cards and glow sprites
  level.scene.add(cube);
  // the pack's glass is wound (and its normals point) toward the pole: drawn double-sided, with the normal turned to the side
  // we see before it is bent into the cap. A mirror is a mirror: an unlit material that shows its cube map (per-vertex
  // reflection over the disc's ~200 vertices, no PMREM pass for a live 128 px map), mixed 8 % with the dark backing.
  const flip = nAvg.x * c.x + nAvg.z * c.z < 0 ? -1 : 1, bulge = 1 / Math.max(0.35, radius * 1.75);
  for (const im of glass) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x1a1d20, envMap: rt.texture, combine: THREE.MixOperation, reflectivity: 0.92, side: THREE.DoubleSide });
    mat.name = 'curveMirror'; mat.userData.curveMirror = true;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uMC = { value: c }; sh.uniforms.uBulge = { value: bulge }; sh.uniforms.uMN = { value: nAvg }; sh.uniforms.uFlip = { value: flip };
      sh.vertexShader = 'uniform vec3 uMC; uniform float uBulge; uniform vec3 uMN; uniform float uFlip;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\n  { vec3 d = position - uMC; d -= uMN * dot(d, uMN); objectNormal = normalize(uFlip * objectNormal + d * uBulge); }');   // a sphere cap: normals lean out toward the rim
    };
    im.material = mat; im.userData.noProbe = true;
  }
  const S = { spots, cube, rt, at: -1, face: 0, filled: 0, glass, groups };
  level.curveMirrors = S;
  level.updaters.push((dt, t, cam) => {
    if (!cam) return; const q = R.q || {}, live = !(q.photo && q.photo.probe === 0);   // low tier: each mirror's map is drawn once, then kept
    let best = -1, bd = 120 * 120; const p = cam.position;
    for (let i = 0; i < spots.length; i++) { const d = spots[i].distanceToSquared(p); if (d < bd) { bd = d; best = i; } }
    if (best < 0) return;
    if (best !== S.at) { S.at = best; S.filled = 0; cube.position.copy(spots[best]); cube.updateMatrixWorld(true); }
    if (!live && S.filled >= 6) return;
    // [perf] once the map is whole, laptop tiers (photo.probeEvery 2: medium, mhigh) redraw a face every other frame, like the car's probe
    S.tick = (S.tick || 0) + 1; if (!S.legacy && S.filled >= 6 && (q.photo && q.photo.probeEvery | 0) > 1 && S.tick % q.photo.probeEvery) return;
    // two faces per frame until the map is whole, then one (the car and the road beyond keep moving)
    const n = S.filled < 6 ? 2 : 1, prevRT = gl.getRenderTarget(), auto = gl.autoClear, vis = groups.map((g) => g.visible), shAuto = gl.shadowMap.autoUpdate;
    for (const g of groups) g.visible = false;                         // the mirror must not see its own back
    // [perf] reuse the main view's sun shadow map (as reflect.js does): with three's auto update on, every face drawn here
    // re-rendered the whole sun shadow map first, a second full shadow pass per frame near a mirror on Sakura
    gl.autoClear = true; if (!S.legacy) gl.shadowMap.autoUpdate = false;   // (S.legacy: the old behaviour, dev A/B)
    try {
      for (let k = 0; k < n; k++) {
        rt.texture.generateMipmaps = k === n - 1 && (S.face === 5 || S.filled >= 6);
        gl.setRenderTarget(rt, S.face); gl.render(level.scene, cube.children[S.face]);
        S.face = (S.face + 1) % 6; S.filled++;
      }
    } finally { groups.forEach((g, i) => { g.visible = vis[i]; }); gl.autoClear = auto; gl.shadowMap.autoUpdate = shAuto; gl.setRenderTarget(prevRT); }
  });
  return spots.length;
}

// [cityv2] dev: what is under a few screen points of a fixed view (polishu.mjs --eval=dev/cityv2_pick.js). Sets the high1
// camera, raycasts a grid of points and reports the mesh, the instance and, for the district's facade boxes, the instance's
// style / seed / floor height / bay / tint / lit / shops / base (the aB, aC, aG attributes).
const g = window.__game, V = await import('/dev/polishu_views.js'), THREE = await import('/node_modules/three/build/three.module.js');
const view = window.__pickView || 'high1';
await V.shoot('city', [view]);
const rc = new THREE.Raycaster(), out = [];
const pts = window.__pickPts || [[0.31, 0.35], [0.42, 0.31], [0.44, 0.26], [0.39, 0.83], [0.5, 0.75], [0.25, 0.7]];
for (const [sx, sy] of pts) {
  rc.setFromCamera(new THREE.Vector2(sx * 2 - 1, 1 - sy * 2), g.camera);
  const hits = rc.intersectObjects(g.scene.children, true).filter((h) => h.object.visible && h.object.isMesh);
  const h = hits[0]; if (!h) { out.push([sx, sy, null]); continue; }
  const o = h.object, r = { p: [sx, sy], name: o.name, inst: h.instanceId, d: +h.distance.toFixed(1), mat: o.material && (o.material.type + ' ' + (o.material.customProgramCacheKey ? o.material.customProgramCacheKey() : '')) };
  const ga = o.geometry.attributes;
  if (h.instanceId !== undefined && ga.aB) { const i = h.instanceId; r.aB = Array.from(ga.aB.array.slice(i * 4, i * 4 + 4)).map((v) => +v.toFixed(2)); r.aC = Array.from(ga.aC.array.slice(i * 3, i * 3 + 3)).map((v) => +v.toFixed(3)); r.aG = Array.from(ga.aG.array.slice(i * 4, i * 4 + 4)).map((v) => +v.toFixed(2)); const m = new THREE.Matrix4(); o.getMatrixAt(i, m); const s = new THREE.Vector3(); m.decompose(new THREE.Vector3(), new THREE.Quaternion(), s); r.size = [s.x, s.y, s.z].map((v) => +v.toFixed(1)); }
  out.push(r);
}
return out;

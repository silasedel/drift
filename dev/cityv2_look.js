// [cityv2] dev: close looks at the district's new detail (polishu.mjs --eval=dev/cityv2_look.js): the blade signs and fire
// escapes nearest the route, from a pedestrian's eye, saved through the dev server's /__shot endpoint (dev/shots/cityv2_*.jpg)
const g = window.__game, L = g.level, r = L.road, tr = L.track, out = [];
const shot = async (name, from, to, fov = 50) => {
  g.camera.position.set(from[0], from[1], from[2]); g.camera.up.set(0, 1, 0); g.camera.lookAt(to[0], to[1], to[2]); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  L.update(0.016, g.time, g.camera, g.camera.position.clone());
  for (let i = 0; i < 8; i++) g.renderer.render(0.016, g.time);
  const src = g.renderer.gl.domElement, c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  await fetch('/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) }); out.push(name);
};
const near = (p) => { const q = {}; tr.project(p.x, p.z, -1, q); return Math.abs(q.d); };
const bl = (L.cityBladeList || []).slice().sort((a, b) => near(a) - near(b)).slice(0, 3);
for (let i = 0; i < bl.length; i++) {
  const b = bl[i], nx = Math.sin(b.yaw), nz = Math.cos(b.yaw), ax = Math.cos(b.yaw), az = -Math.sin(b.yaw);
  await shot('cityv2_blade' + i, [b.x + nx * 14 + ax * 12, b.y - b.h / 2 - 3, b.z + nz * 14 + az * 12], [b.x, b.y, b.z]);
}
return { blades: bl.map((b) => [Math.round(b.x), Math.round(b.y), Math.round(b.z), Math.round(near(b))]), out };

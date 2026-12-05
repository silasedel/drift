// [bgv2] page script for dev/highland_run.mjs: a top-down still of the whole map and its far layers (camera far raised for it),
// plus a probe of the far meshes. node dev/highland_run.mjs <map> dev/bg_top.js <outDir> <port>
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; g.muted = true; W.play();
const R = g.renderer, cam = g.camera, T = g.level.terrain, out = {};
const grab = () => { const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 1000; c.height = Math.round(1000 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85); };
const cx = T.ox + T.sx / 2, cz = T.oz + T.sz / 2, far0 = cam.far;
const H = +(window.__topH || 16000);
cam.far = H * 3; cam.near = 5; cam.fov = 60; cam.position.set(cx, H, cz + 1); cam.up.set(0, 0, -1); cam.lookAt(cx, 0, cz); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
g.level.update(0.016, g.time, cam, cam.position.clone());
const bd = g.level.root.getObjectByName('Backdrop'); if (bd) bd.visible = false;
for (let i = 0; i < 6; i++) R.render(0.016, g.time);
out.top = grab();
if (bd) bd.visible = true; cam.far = far0; cam.near = 0.1; cam.up.set(0, 1, 0); cam.updateProjectionMatrix();
const tr = g.level.track, rd = g.level.road; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
for (let s = rd.sStart; s < rd.sFinish; s += 20) { x0 = Math.min(x0, tr.x(s)); x1 = Math.max(x1, tr.x(s)); z0 = Math.min(z0, tr.z(s)); z1 = Math.max(z1, tr.z(s)); }
const meshes = []; g.level.root.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.geometry) { o.geometry.computeBoundingBox && !o.geometry.boundingBox && o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; if (b && (b.max.x - b.min.x > 3000 || b.max.z - b.min.z > 3000)) meshes.push([o.name, Math.round(b.min.x), Math.round(b.max.x), Math.round(b.min.y), Math.round(b.max.y), Math.round(b.min.z), Math.round(b.max.z)]); } });
out.probe = { terrain: [T.ox, T.oz, T.sx, T.sz], centre: [Math.round(cx), Math.round(cz)], road: [x0, x1, z0, z1].map(Math.round), far: far0, lochY: tr.lochY, big: meshes };
return out;

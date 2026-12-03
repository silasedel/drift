// Dev harness: loads a level and renders single frames on demand (works in a background tab).
import * as THREE from 'three';
import { Renderer, QUALITY } from '/src/core/renderer.js';
import { initTexgen } from '/src/core/texgen.js';
import { Level } from '/src/run/level.js';
import { LEVELS } from '/src/run/levels.js';

globalThis.__DL_FAST = true;
const log = (s) => { document.getElementById('log').textContent = s; };
const q = new URLSearchParams(location.search);
const renderer = new Renderer(document.getElementById('game'), q.get('q') || 'high');
initTexgen(renderer.gl);
const camera = new THREE.PerspectiveCamera(80, innerWidth / innerHeight, 1, 30000);
const level = new Level(renderer);
renderer.setWorld(level.scene, camera);
const dbg = window.dbg = { level, camera, renderer, THREE, ready: false, err: null, t: 0 };
dbg.frame = (dt = 0.016) => {
  dbg.t += dt;
  camera.updateMatrixWorld();
  level.update(dt, dbg.t, camera, camera.position);
  const sp = level.sunScreen(camera);
  renderer.fx.uSunPos.value.set(sp.x, sp.y); renderer.fx.uSunVis.value = sp.vis;
  renderer.render(dt, dbg.t);
  return renderer.gl.info.render.calls + ' calls, ' + renderer.gl.info.render.triangles + ' tris';
};
// camera on the track: s along, t lateral, up above floor, yaw/pitch offsets in degrees
dbg.view = (s, t = 0, up = 55, yaw = 0, pitch = -4, fov = 80) => {
  const tr = level.track;
  tr.point(s, t, up, camera.position);
  const h = tr.heading(s) + yaw * Math.PI / 180;
  camera.quaternion.setFromEuler(new THREE.Euler(pitch * Math.PI / 180, h + Math.PI, 0, 'YXZ'));
  camera.fov = fov; camera.updateProjectionMatrix();
  return dbg.frame();
};
dbg.top = (s, height = 2500) => {
  const tr = level.track; tr.point(s, 0, height, camera.position);
  camera.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, tr.heading(s) + Math.PI, 0, 'YXZ'));
  return dbg.frame();
};
dbg.shot = async (name, w = 960) => {
  const src = renderer.gl.domElement, c = document.createElement('canvas');
  c.width = w; c.height = Math.round(w * src.height / src.width);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  const r = await fetch('/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.82) });
  return r.ok ? name : 'fail';
};
(async () => {
  try {
    const t0 = performance.now();
    await level.load(LEVELS[q.get('level') || 'gorge'], q.get('q') || 'high', QUALITY[q.get('q') || 'high'], (p, m) => log(m));
    dbg.loadMs = performance.now() - t0;
    dbg.ready = true; log('');
    dbg.view(level.track.s0 + 200);
  } catch (e) { dbg.err = String(e && e.stack || e); log(dbg.err); console.error(e); }
})();

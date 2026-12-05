// [cityv2] dev: where the street-level veil comes from. One pedestrian camera, rendered with each air term switched off in
// turn (polishu.mjs --eval=dev/cityv2_haze.js); frames to dev/shots/cityv2_haze_<k>.jpg
const g = window.__game, L = g.level, R = g.renderer, look = R.pipe ? R.pipe.look : null, out = { keys: look ? Object.keys(look).slice(0, 60) : null };
const b = (L.cityBladeList || [])[0] || { x: 0, y: 20, z: 0, yaw: 0, h: 6 };
const nx = Math.sin(b.yaw), nz = Math.cos(b.yaw), ax = Math.cos(b.yaw), az = -Math.sin(b.yaw);
const from = [b.x + nx * 14 + ax * 30, b.y - b.h / 2 - 3, b.z + nz * 14 + az * 30], to = [b.x - ax * 20, b.y, b.z - az * 20];
const shot = async (name) => {
  g.camera.position.set(...from); g.camera.lookAt(...to); g.camera.fov = 55; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  L.update(0.016, g.time, g.camera, g.camera.position.clone());
  for (let i = 0; i < 8; i++) R.render(0.016, g.time);
  const src = R.gl.domElement, c = document.createElement('canvas'); c.width = 960; c.height = Math.round(960 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  await fetch('/__shot?name=cityv2_haze_' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.88) });
};
await shot('a_base');
const cones = []; g.scene.traverse((o) => { if (/lampCones|lightpools/.test(o.name)) { cones.push(o); o.visible = false; } }); await shot('b_nocones'); cones.forEach((o) => { o.visible = true; });
if (look) {
  out.look = { haze: look.haze, hazeIso: look.hazeIso, halo: look.halo, mist: look.mist, fogDensity: look.fogDensity };
  const keep = { ...look };
  look.halo = 0; await shot('c_nohalo'); Object.assign(look, keep);
  const bl = look.bloom.slice(); look.bloom[0] = 0; await shot('f_nobloom'); look.bloom[0] = bl[0] * 0.4; look.bloom[1] = 0.45; await shot('g_bloomlow'); look.bloom.splice(0, 3, ...bl);
  const pts = []; g.scene.traverse((o) => { if ((o.isPointLight || o.isSpotLight) && o.intensity > 0) { pts.push([o, o.intensity]); o.intensity = 0; } }); await shot('h_nolights'); pts.forEach(([o, i]) => { o.intensity = i; });
  look.haze = 0; await shot('d_nohaze'); Object.assign(look, keep);
  for (const k of Object.keys(look)) if (/mist|fog/i.test(k) && typeof look[k] === 'number') look[k] = 0; await shot('e_nomistfog'); Object.assign(look, keep);
}
{ const AT = (await import('/src/run/atmos.js')).ATMOS, u = AT.uniforms, sv = { f: u.uAtFog.value.clone(), f2: u.uAtFog2.value.clone(), m: u.uAtMist.value.clone() };
  out.atm = { fog: u.uAtFog.value.toArray(), fog2: u.uAtFog2.value.toArray(), mist: u.uAtMist.value.toArray(), fogCol: u.uAtFogCol.value.getHexString(), mistCol: u.uAtMistCol.value.getHexString(), sky: u.uAtSky.value.toArray() };
  u.uAtMist.value.x = 0; await shot('i_nomist'); u.uAtMist.value.copy(sv.m);
  u.uAtFog.value.x = 0; u.uAtFog2.value.x = 0; await shot('j_nofog'); u.uAtFog.value.copy(sv.f); u.uAtFog2.value.copy(sv.f2); }
out.fog = g.scene.fog ? { type: g.scene.fog.type || g.scene.fog.constructor.name, d: g.scene.fog.density, c: g.scene.fog.color && g.scene.fog.color.getHexString() } : null;
return out;

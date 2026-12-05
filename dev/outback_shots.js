// [outback] Look-dev stills for Mount Koora Circuit, run through dev/run_page.mjs (muted headless; take /tmp/dw_headless.lock first):
//   node dev/run_page.mjs outback dev/outback_shots.js 5186
// Saves dev/shots/ob_*.jpg on THIS dev server (wave.js W.shot posts to :5173) and prints the dressing stats.
// window.__obShots = 'ob_a_pit,ob_g_view' (set by a wrapper) limits the list.
const W = (await import('/dev/wave.js')).W; await W.ready(); const g = window.__game; W.play();
const save = async (name, w = 1280) => { g.renderer.render(0.016, g.time); const src = g.renderer.gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); const r = await fetch('/__shot?name=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) }); return r.ok ? name : 'fail'; };
const look = async (name, s, t, up, s2, t2, up2, fov = 55) => {
  const r = g.level.road, tr = g.level.track, a = r.pose(r.sStart + s, t, {}), b = r.pose(r.sStart + s2, t2, {}); g.level.focusS = r.sStart + s;
  g.camera.position.set(a.x, tr.y(r.sStart + s) + up, a.z); g.camera.up.set(0, 1, 0); g.camera.lookAt(b.x, tr.y(r.sStart + s2) + up2, b.z); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  g.level.update(0.016, g.time, g.camera, g.camera.position.clone()); g.level.scatter && g.level.scatter.update(r.sStart + s, true); if (g.reflect && g.reflect.update) g.reflect.update(0.016, g.camera);
  for (let i = 0; i < 8; i++) g.renderer.render(0.016, g.time);
  return save(name);
};
const out = { q: g.renderer.qualityName, lap: g.level.track.lapLength, nat: g.level.natCircuit && { ...g.level.natCircuit, mountains: undefined }, forest: g.level.natForest, outback: g.level.natOutback && { ...g.level.natOutback, circuit: undefined } };
const only = (window.__obShots || '').split(',').filter(Boolean), want = (n) => !only.length || only.includes(n);
const list = [['ob_a_pit', 120, 2], ['ob_b_climb', 900, 0], ['ob_c_notch', 1720, 0], ['ob_d_top', 2300, 0], ['ob_e_falls', 2930, 0], ['ob_f_descent', 3600, 0]];
for (const [n, s, t] of list) { if (!want(n)) continue; W.at(s, t, 18); W.drive(0.6, () => ({ throttle: 0.3 })); for (let i = 0; i < 4; i++) g.renderer.render(0.016, g.time); await save(n); }
if (want('ob_g_view')) await look('ob_g_view', 2380, 0, 4, 400, 0, 0, 60);
if (want('ob_h_aerial')) await look('ob_h_aerial', -300, -250, 160, 1500, 0, 40, 60);
if (want('ob_i_gums')) await look('ob_i_gums', 700, -14, 2.5, 760, -40, 6, 60);
if (want('ob_j_mountain')) await look('ob_j_mountain', 200, 40, 14, 1700, 0, 70, 55);
if (want('ob_k_outcrop')) await look('ob_k_outcrop', 2200, 4, 30, 2000, -260, 60, 60);
if (want('ob_l_falls')) await look('ob_l_falls', 3010, 15, 5, 2900, 0, 6, 55);
if (want('ob_m_plain')) await look('ob_m_plain', 2620, -8, 3, 300, 0, -20, 55);
if (want('ob_n_stand')) await look('ob_n_stand', 40, 30, 10, 220, -10, 2, 55);
if (want('ob_o_notch')) await look('ob_o_notch', 1700, 12, 7, 1810, 0, 10, 60);
if (want('ob_p_massif')) await look('ob_p_massif', 120, 60, 30, 2750, 0, 90, 50);
if (want('ob_q_descent')) await look('ob_q_descent', 3560, -3, 3.5, 3800, 8, 0, 60);
if (want('ob_r_camp')) { const c = g.level.natOutback; await look('ob_r_camp', 2050, -30, 40, 2350, -60, 0, 55); }
return out;

// [perf] Draw-call census by top-level group (render_bench --script): at 3 course points, the main view's draw calls grouped
// by the object's nearest ancestor directly under level.root (e.g. 'vine:cypress', 'ring2'), plus the visible mesh count
// under each. Returns { calls: { group: per-frame calls }, meshes: { group: visible meshes } }.
const g = window.__game, R = g.renderer, gl = R.gl, L = g.level, W = (await import('/dev/wave.js')).W, T = R.pipe.targets;
R.drs.on = false; R.pipe.setScale(1);
const len = L.road.sFinish - L.road.sStart, calls = {}, orig = gl.renderBufferDirect;
const top = (o) => { let x = o; while (x.parent && x.parent !== L.root && x.parent !== g.scene) x = x.parent; return x.parent === L.root ? (x.name || x.type) : '(scene) ' + (x.name || x.type); };
let frames = 0, on = false;
gl.renderBufferDirect = function (camera, scene, geometry, material, object) { if (on && gl.getRenderTarget() === (R.pipe.targets || {}).scene) { const k = top(object).replace(/[0-9]+$/, ''); calls[k] = (calls[k] || 0) + 1; } return orig.apply(this, arguments); };
try { for (const f of [0.2, 0.5, 0.8]) { W.at(len * f, 0, 20); W.step(4); on = true; for (let i = 0; i < 4; i++) { g.step(1 / 60); frames++; } on = false; } } finally { gl.renderBufferDirect = orig; }
const out = { calls: {}, meshes: {} };
for (const [k, v] of Object.entries(calls).sort((a, b) => b[1] - a[1]).slice(0, 25)) out.calls[k] = +(v / frames).toFixed(1);
for (const c of L.root.children) { let n = 0; c.traverseVisible((o) => { if (o.isMesh) n++; }); if (n > 20) out.meshes[(c.name || c.type)] = n; }
out.mainTotal = +(Object.values(calls).reduce((a, b) => a + b, 0) / frames).toFixed(0);
return out;

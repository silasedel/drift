// [preload] Graphics prepared ahead of the moments that hitched (the user: "no lag or loading hitches"). three.js builds a
// shader program the first time a material is drawn in a given light / target setup, and uploads a texture the first time
// it is sampled; either can freeze a frame for 50-450 ms. dev/preload_trace.mjs finds those frames (frames over 50 ms and
// the programs added in them); what it found is compiled here in idle time or behind the loading card instead:
//   prewarmMods(game)  the mod shop's part previews: every distinct look a part can add (wings, lip, skirts, diffuser, roof,
//                      hood vent, intercooler, hooks, flaps, underglow, exhaust tips, the five-spoke wheel model) is fitted
//                      to the shown car for one synchronous step, queued with compileAsync for the garage's lights and
//                      target, and taken off again before anything is drawn
//   warmStage(game)    the soft-particle stage (smoke, plumes, sparks, bits, its depth / upsample passes): it draws only
//                      while a particle is alive, so the loading card's warm frames never compiled it and the first puff of
//                      tire smoke or the first spark compiled it mid-drive
import * as THREE from 'three';
import { PARTS } from './career.js';
import { loadRim } from './carmods.js';

let rt = null;
const target = () => rt || (rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
const idle = () => new Promise((r) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => r(), { timeout: 400 }) : setTimeout(r, 50)));

// the looks a part can add that need their own materials (colors and amounts are uniforms: one of each kind is enough)
function lookKey(p) {
  const f = p.fx || {};
  return f.look || f.tip || f.rimModel || f.kit || (f.glow ? 'glow' : '') || (f.tint ? 'tint' : '') || f.tails || (f.rim ? 'rim' : '') || (f.drop ? 'drop' : '');
}
/** passes of installed-parts objects: pass k fits the k-th distinct look of every slot, so 3-4 passes cover all of them */
function passesFor(info) {
  const bySlot = {};
  for (const p of PARTS) {
    const k = lookKey(p); if (!k) continue;
    let ok = true; try { ok = !p.ok || p.ok(info || {}); } catch (e) { ok = false; }
    if (!ok) continue;
    const s = (bySlot[p.slot] = bySlot[p.slot] || new Map()); if (!s.has(k)) s.set(k, p.id);
  }
  const n = Math.max(0, ...Object.values(bySlot).map((m) => m.size)), out = [];
  for (let i = 0; i < n; i++) { const inst = {}; for (const [slot, m] of Object.entries(bySlot)) { const ids = [...m.values()]; inst[slot] = ids[Math.min(i, ids.length - 1)]; } out.push(inst); }
  return out;
}

/** the mod shop's previews for the car on the turntable, compiled in idle time (once per car and tier) */
export async function prewarmMods(g) {
  const gl = g.renderer && g.renderer.gl, G = g.garage;
  if (!gl || !gl.compileAsync || !g.garageOn || !G || !g.model || !g.model.entry || !g.career) return;
  const id = g.modelId, key = id + '|' + g.renderer.qualityName;
  if ((g._pmDone || (g._pmDone = new Set())).has(key)) return; g._pmDone.add(key);
  try { await loadRim('5spoke'); } catch (e) { /* the preview loads it */ }
  const car = g.carOf(id), passes = passesFor(car._info);
  for (const inst of passes) {
    await idle();
    if (!g.garageOn || g.modelId !== id || g._carPend || g.menus && /shop|tune/i.test(g.menus.view || '')) { g._pmDone.delete(key); return; }   // the car changed, or the player is in a shop already (its own previews draw)
    const prev = gl.getRenderTarget(); let p = null;
    try { g.dress(g.model, car, { ...g.career.installed(id), ...inst }); gl.setRenderTarget(target()); p = gl.compileAsync(g.model.root, g.camera, G.scene); }
    catch (e) { console.warn('[preload] mods', e); }
    finally { gl.setRenderTarget(prev); try { g.dress(g.model, car); } catch (e) { /* */ } }   // back to what is fitted, before any frame is drawn
    try { await p; } catch (e) { /* drawn on first use */ }
  }
}

/** the particle stage's programs, behind the loading card (game.warmShaders) */
export async function warmStage(g, cam) {
  const gl = g.renderer && g.renderer.gl, st = g.fxw && g.fxw.stage; if (!gl || !st || !gl.compileAsync) return;
  const hidden = []; st.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  const prev = gl.getRenderTarget(); let p = null;
  try { gl.setRenderTarget(target()); p = gl.compileAsync(st.scene, cam); } catch (e) { /* drawn on first use */ }
  finally { gl.setRenderTarget(prev); for (const o of hidden) o.visible = false; }
  try { await p; } catch (e) { /* */ }
}

/** the post-processing and particle-stage passes not drawn yet (motion blur only runs while driving fast, the stage only
 *  while a particle lives): their full-screen programs, compiled in parallel behind the loading card (game.warmShaders).
 *  Into a render target, as the pipeline draws them (linear output, no tone mapping: the same program keys) */
export async function warmPasses(g, cam) {
  const gl = g.renderer && g.renderer.gl; if (!gl || !gl.compileAsync) return 0;
  const props = gl.properties, sc = new THREE.Scene(), geo = new THREE.PlaneGeometry(2, 2), seen = new Set();
  for (const host of [g.renderer.pipe, g.fxw && g.fxw.stage]) {
    if (!host) continue;
    for (const k of Object.keys(host)) {
      const m = host[k]; if (!m || !m.isShaderMaterial || seen.has(m)) continue; seen.add(m);
      const pp = props.get(m); if (pp && pp.currentProgram) continue;   // drawn already
      const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; sc.add(mesh);
    }
  }
  if (!sc.children.length) return 0;
  const prev = gl.getRenderTarget(); let p = null;
  try { gl.setRenderTarget(target()); p = gl.compileAsync(sc, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); } catch (e) { /* drawn on first use */ }   // as FullScreenQuad draws them
  finally { gl.setRenderTarget(prev); }
  try { await p; } catch (e) { /* */ }
  geo.dispose();
  return sc.children.length;
}

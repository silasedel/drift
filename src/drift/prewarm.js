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
import { PARTS, looks } from './career.js';
import { loadRim } from './carmods.js';
import { impactsFor } from './impacts.js';
import { poolStandIns } from './dress_kit.js';

// [preload7] compileAsync of an object for a scene it already sits in: three gathers the lights of the target scene AND of the
// object, so the shown car's own lamps were counted twice (5 point / 5 spot lights instead of 4 / 3): the 24 programs the
// part-preview warm-up built after every garage opening were variants no frame draws (dev/preload_trace.mjs --gprog
// ownLights). The object leaves its parent for the synchronous part of the compile only (same place afterwards, no events).
export function compileIn(gl, obj, camera, scene) {
  let inside = false; for (let q = obj.parent; q; q = q.parent) if (q === scene) { inside = true; break; }
  if (!inside) return gl.compileAsync(obj, camera, scene);
  const par = obj.parent, i = par.children.indexOf(obj);
  par.children.splice(i, 1); obj.parent = null;
  try { return gl.compileAsync(obj, camera, scene); } finally { par.children.splice(i, 0, obj); obj.parent = par; }
}
let rt = null;
const target = () => rt || (rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
const idle = () => new Promise((r) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => r(), { timeout: 400 }) : setTimeout(r, 50)));

// what a part changes on the car (career.js looks()), with colors and amounts reduced to their kind: those are uniforms, so
// one part of each kind compiles what all of them need (all rim colors share one program; the five-spoke model does not)
function lookKey(p) {
  let L; try { L = looks({ [p.slot]: p.id }); } catch (e) { return ''; }
  return Object.keys(L).filter((k) => L[k]).sort().map((k) => { const v = L[k]; return k + '=' + (typeof v === 'string' && v[0] !== '#' ? v : typeof v); }).join(',');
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
  const car = g.carOf(id), passes = passesFor(car._info), stat = (g._pmStat = { car: id, passes: passes.length, done: 0 });   // dev/preload_trace.mjs reads it
  // [preload3] every wheel model a part can fit (new rims are found through looks(), not named here)
  const rims = new Set(); for (const inst of passes) { try { const L = looks(inst); if (L.rimModel) rims.add(L.rimModel); } catch (e) { /* */ } }
  for (const k of rims) { try { await loadRim(k); } catch (e) { /* the preview loads it */ } }
  for (const inst of passes) {
    await idle();
    if (!g.garageOn || g.modelId !== id || g._carPend || g.menus && /shop|tune/i.test(g.menus.view || '')) { g._pmDone.delete(key); return; }   // the car changed, or the player is in a shop already (its own previews draw)
    const prev = gl.getRenderTarget(); let p = null;
    try { g.dress(g.model, car, { ...g.career.installed(id), ...inst }); gl.setRenderTarget(target()); p = compileIn(gl, g.model.root, g.camera, G.scene); }   // [preload7] compileIn: the car's lamps counted once
    catch (e) { console.warn('[preload] mods', e); }
    finally { gl.setRenderTarget(prev); try { g.dress(g.model, car); } catch (e) { /* */ } }   // back to what is fitted, before any frame is drawn
    try { await p; } catch (e) { /* drawn on first use */ }
    stat.done++;
  }
}


/** make every hidden mesh visible for a compile, but leave the lights as they are: a hidden lamp or car spot made visible
 *  adds a shadow map to every lit program (a variant never drawn, and on Karst Spires one past 16 texture units: karst:rock
 *  failed to validate). Returns the function that puts everything back. */
export function unhide(root) {
  const lit = new Set(); root.traverseVisible((o) => { if (o.isLight) lit.add(o); });
  const shown = []; root.traverse((o) => { if (!o.visible && !o.isLight) { shown.push(o); o.visible = true; } });
  const dark = []; root.traverse((o) => { if (o.isLight && o.visible && !lit.has(o)) { dark.push(o); o.visible = false; } });
  return () => { for (const o of shown) o.visible = false; for (const o of dark) o.visible = true; };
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
export async function warmPasses(g) {
  const gl = g.renderer && g.renderer.gl; if (!gl || !gl.compileAsync) return 0;
  const props = gl.properties, cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), waits = [], seen = new Set();
  const prev = gl.getRenderTarget(); let n = 0;
  try {
    gl.setRenderTarget(target());
    for (const host of [g.renderer.pipe, g.fxw && g.fxw.stage]) {
      const q = host && host.quad && host.quad._mesh; if (!q) continue;   // each host's own FullScreenQuad mesh: drawn exactly as its passes are
      const m0 = q.material;
      for (const k of Object.keys(host)) {
        const m = host[k]; if (!m || !m.isShaderMaterial || seen.has(m)) continue; seen.add(m);
        const pp = props.get(m); if (pp && pp.currentProgram && pp.__version === m.version) continue;   // drawn already, and not changed since (a tier change re-sets every pass's defines)
        q.material = m; try { waits.push(gl.compileAsync(q, cam)); n++; } catch (e) { /* drawn on first use */ }
      }
      q.material = m0;
    }
  } finally { gl.setRenderTarget(prev); }
  try { await Promise.all(waits); } catch (e) { /* */ }
  g._wpN = n;   // dev/preload_trace.mjs
  return n;
}

/** before the scene is compiled: create what the game otherwise builds on first use, so it is compiled with the rest
 *  (the wall-scuff decals: their first wall contact compiled 2 programs, 370-550 ms, mid-drive on every map) */
export function prepareFirsts(g) {
  const L = g.level; if (!L) return;
  try {
    if (L.road && typeof document !== 'undefined') {
      const I = impactsFor(L), W = I && I._scuffs ? I._scuffs().warm() : null;   // [audit] scrapes.js: a zero-area stand-in mark
      if (W) poolStandIns(L, W);   // the street-lamp pool's patch, which the decals otherwise got later ('|poolLit': rebuilt in the countdown)
      // the stand-in is drawn while the loading card draws its frames, so the marks compile in the state the run draws them in
      // (compiled apart from those frames, they were still rebuilt at their first draw: 60-310 ms in the countdown on Sakura,
      // Night City and Karst); warmHidden() takes it away again
    }
  } catch (e) { /* built on the first hit */ }
}

/** after the loading card's first frames (the car probe is bound, the shadows are set): everything still hidden, e.g. the
 *  wheels' spoke smear and brake glow (shown once the wheels spin fast: 300-330 ms ~1 s after GO on every map), compiled
 *  in that final state */
export async function warmHidden(g) {
  { const S = g.level && g.level.impacts && g.level.impacts.scrapes; if (S) S.unwarm(); }   // prepareFirsts' stand-in mark [audit]
  const gl = g.renderer && g.renderer.gl; if (!gl || !gl.compileAsync || !g.scene) return;
  const back = unhide(g.scene), prev = gl.getRenderTarget(); let p = null;
  try { gl.setRenderTarget(target()); p = gl.compileAsync(g.scene, g.camera); } catch (e) { /* drawn on first use */ }
  finally { gl.setRenderTarget(prev); back(); }
  try { await p; } catch (e) { /* */ }
  drawAll(g);
}

/** [preload5] THE RING's countdown froze 1.7-3.2 s with the page idle: Chrome's GPU thread was waiting on shader links
 *  (ANGLE / Metal `Program::MainLinkLoadEvent::wait`, the MSL libraries built on worker threads) for programs compiled
 *  behind the loading card but first drawn after it. So the last step behind the card draws one frame of the whole scene,
 *  hidden meshes shown and nothing culled, into the real pipeline (its targets, sample counts, blending), and then reads one
 *  pixel back: the read waits until the GPU has finished all of it, links and pipeline builds included. */
export function drawAll(g) {
  const R = g.renderer, gl = R && R.gl; if (!gl || !g.scene || typeof document !== 'undefined' && document.hidden) return;
  const t0 = performance.now();
  const back = unhide(g.scene), culled = [];
  g.scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
  try { R.render(1 / 60, g.time || 0); } catch (e) { /* drawn on first use */ }
  finally { for (const o of culled) o.frustumCulled = true; back(); }
  try { const c = gl.getContext(), prev = gl.getRenderTarget(); gl.setRenderTarget(null); c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, new Uint8Array(4)); gl.setRenderTarget(prev); } catch (e) { /* no sync */ }
  if (R.pipe && R.pipe.resetHistory) R.pipe.resetHistory();
  g._drawAllMs = Math.round(performance.now() - t0);   // dev/preload_trace.mjs: what this step adds to the loading card
}

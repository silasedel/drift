// [tg] terrain / ground capture helpers (dev only). In the page: const TG = (await import('/dev/tg.js')).TG; await TG.init();
import { W } from '/dev/wave.js';
export const TG = {
  async init() {
    const st = await W.ready(); window.W = W; const g = W.g, L = g.level, T = L.terrain;
    const orig = L.updateExtraShadows; if (orig && !orig._tg) { L.updateExtraShadows = function () { try { return orig.apply(this, arguments); } catch (e) { window.tgShadowErr = e.message; } }; L.updateExtraShadows._tg = 1; }
    return { st, pbr: !!T.layerArr, tier: T.tier, clipN: T.clipN, len: Math.round(L.road.sFinish - L.road.sStart), nx: T.nx, nz: T.nz, cell: T.cell, loop: T.loop, hMips: T.hMips, diag: this.diag() };
  },
  async shots(list) { const out = []; for (const a of list) out.push(await W.look(...a)); return out; },
  diag() { const g = W.g, T = g.level.terrain, p = g.renderer.gl.properties.get(T.material).currentProgram; return p && p.diagnostics ? (p.diagnostics.vertexShader.log + ' | ' + p.diagnostics.fragmentShader.log).slice(0, 1500) : 'ok'; },
  // ms per frame with and without the terrain (GPU is shared: treat as rough, repeat before trusting)
  async perf(label, n = 40) {
    const g = W.g, gl = g.renderer.gl, ctx = gl.getContext(), px = new Uint8Array(4);
    const run = (k) => { const t0 = performance.now(); for (let i = 0; i < k; i++) g.renderer.render(0.016, g.time); ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, px); return (performance.now() - t0) / k; };
    run(5); const a = run(n), m = g.level.terrain.mesh; m.visible = false; run(3); const b = run(n); m.visible = true;
    return { label, all: +a.toFixed(2), noTerrain: +b.toFixed(2), terrain: +(a - b).toFixed(2) };
  },
};

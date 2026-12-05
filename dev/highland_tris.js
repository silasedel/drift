// [highland] page side: where the triangles go. From a chase camera at a few points, every visible mesh in the scene
// (instanced: its live count x its triangles), summed by name, top 18, plus the renderer's own count for the frame.
const H = await import('/dev/highland_shots.js'); await H.ready();
const g = window.__game, out = {};
for (const s of [300, 1250, 3300]) {
  await H.chase(s, 18, 30);
  const by = new Map(); let tot = 0;
  g.scene.traverseVisible((o) => {
    if (!o.isMesh && !o.isInstancedMesh) return;
    const geo = o.geometry; if (!geo) return;
    const t = (geo.index ? geo.index.count : geo.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1) * (geo.drawRange && geo.drawRange.count !== Infinity ? Math.min(1, geo.drawRange.count / (geo.index ? geo.index.count : geo.attributes.position.count)) : 1);
    const k = (o.name || (o.material && o.material.name) || o.type).replace(/[0-9]+$/, '');
    by.set(k, (by.get(k) || 0) + t); tot += t;
  });
  const R = g.renderer, info = R.gl.info; info.autoReset = false; info.reset(); R.render(1 / 60, g.time); const fr = info.render.triangles; info.autoReset = true;
  out['s' + s] = { sceneK: Math.round(tot / 1000), frameK: Math.round(fr / 1000), top: [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([k, v]) => k + ':' + Math.round(v / 1000) + 'k') };
}
return out;

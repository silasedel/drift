// [polishU] What each group of the scene costs on the GPU: the same frames timed with the group hidden, one group at a time.
//   (await import('/dev/polishu_cost.js')).cost({ groups: { name: 'regex on object name', ... }, tier: 'medium' })
// Frames: the car parked at a few points of the course (chase camera), timed with EXT_disjoint_timer_query_webgl2 (median).
const _mc = new MessageChannel(), _q = []; _mc.port1.onmessage = () => { const f = _q.shift(); f && f(); };
const yieldTask = () => new Promise((r) => { _q.push(r); _mc.port2.postMessage(0); });
export async function cost({ groups = {}, tier = 'medium', pr = 1, frames = 14, points = [0.15, 0.4, 0.65, 0.88], speed = 18, extra = {} } = {}) {
  const g = window.__game, R = g.renderer, ctx = R.gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2'), W = (await import('/dev/wave.js')).W;
  const road = g.level.road, len = road.sFinish - road.sStart; R.drs.on = false; R.pipe.autoTimer = false;
  R.applyQuality(tier); R.q.pixelRatio = pr; R.resize(); g.level.setupShadows(R.q);
  const wait = async (qs) => { const out = []; for (let n = 0; n < 20000 && qs.length; n++) { await yieldTask(); for (let i = qs.length - 1; i >= 0; i--) if (ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT_AVAILABLE)) { out.push(ctx.getQueryParameter(qs[i], ctx.QUERY_RESULT) / 1e6); ctx.deleteQuery(qs[i]); qs.splice(i, 1); } } return out; };
  const med = (a) => { const b = a.slice().sort((x, y) => x - y); return +b[b.length >> 1].toFixed(2); };
  const time = async () => {
    const gpu = [];
    for (const f of points) { W.at(len * f, 0, speed); W.step(3); const qs = []; for (let i = 0; i < frames; i++) { const q = ctx.createQuery(); ctx.beginQuery(ext.TIME_ELAPSED_EXT, q); g.step(1 / 60); ctx.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); } ctx.flush(); gpu.push(...await wait(qs)); }
    return med(gpu);
  };
  W.at(len * points[0], 0, speed); W.step(10);
  const out = { base: await time() };
  const objs = []; g.scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine) objs.push(o); });
  for (const [k, re] of Object.entries(groups)) {
    const rx = new RegExp(re), hid = objs.filter((o) => o.visible && rx.test((o.name || '') + '|' + (o.parent && o.parent.name || '') + '|' + (o.material && o.material.name || '')));
    for (const o of hid) o.visible = false;
    const t = await time(); for (const o of hid) o.visible = true;
    out[k] = [+(out.base - t).toFixed(2), hid.length];
  }
  for (const [k, fn] of Object.entries(extra)) { const undo = await (new Function('g', 'return (async () => {' + fn + '})()'))(g); const t = await time(); if (typeof undo === 'function') undo(); out[k] = [+(out.base - t).toFixed(2), 'fn']; }
  out.base2 = await time();
  return out;   // base / base2: gpu ms; each group: [ms saved when hidden, objects hidden]
}
// the heaviest meshes by triangles x instances, with name, material, count, cast / receive
export function heavy(top = 30) {
  const g = window.__game, list = [];
  g.scene.traverse((o) => { if (!o.isMesh || !o.visible) return; const geo = o.geometry, tri = (geo.index ? geo.index.count : geo.attributes.position.count) / 3, n = o.isInstancedMesh ? o.count : 1; list.push([Math.round(tri * n / 1000), (o.name || o.parent && o.parent.name || '?') + '|' + (o.material && (o.material.name || o.material.type)), n, o.castShadow ? 'C' : '', o.material && o.material.transparent ? 'T' : '']); });
  list.sort((a, b) => b[0] - a[0]); return list.slice(0, top).map((r) => r.join(' '));
}

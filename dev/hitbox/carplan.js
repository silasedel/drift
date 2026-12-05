// [hitbox] Measures every car's plan-view collision outline from its drawn model (page side, any ?dev&mute page with the game):
//   node dev/hitbox/run.mjs lot carplan            (writes dev/shots/hitbox/lot_carplan.json; paste `table` into src/drift/carplan.js)
// For the vertices of the car between 0.10 and 0.85 m above the ground (the band a barrier, a post or a rock meets: under the
// mirrors and most wings, over the splitter's underside) it takes the support distance in eight directions and fits a rounded
// rectangle: front and rear extents from the axle midpoint (the model origin), the half-width, and the plan-view corner radius
// at the front and at the rear (from the 45-degree supports: a box corner would stand (sqrt2 - 1) r proud of a round bumper).
export async function measure(ids) {
  const M = await import('/src/drift/carmodel.js'), cars = await M.listCars(), out = {};
  for (const c of cars) {
    if (ids && !ids.includes(c.id)) continue;
    let model; try { model = await M.loadCar(c.id); } catch (e) { out[c.id] = { err: String(e) }; continue; }
    const root = model.root; root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.updateMatrixWorld(true);
    // the plan profile: half-width per 2 cm slice along the car (left and right), from the vertices in the band
    const B = 0.02, Z0 = -3.2, NB = 320, wl = new Float32Array(NB).fill(-1), wr = new Float32Array(NB).fill(-1), p = new (await import('three')).Vector3(); let n = 0, F = -9, R = -9;
    root.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry || !o.geometry.attributes.position) return;
      const P = o.geometry.attributes.position, step = Math.max(1, Math.floor(P.count / 80000));
      for (let i = 0; i < P.count; i += step) {
        p.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); if (p.y < 0.08 || p.y > 0.8) continue; n++;
        const j = Math.floor((p.z - Z0) / B); if (j < 0 || j >= NB) continue;
        if (p.x < 0) { if (-p.x > wl[j]) wl[j] = -p.x; } else if (p.x > wr[j]) wr[j] = p.x;
        if (-p.z > F) F = -p.z; if (p.z > R) R = p.z;
      }
    });
    const w = new Float32Array(NB); for (let j = 0; j < NB; j++) w[j] = (wl[j] + wr[j]) / 2;
    // the body's half-width: the widest stretch at least 0.5 m long (a mirror or a door handle is shorter: it folds or snaps)
    let hw = 0; for (let j = 0; j + 25 <= NB; j++) { let m = 9; for (let k = j; k < j + 25; k++) m = Math.min(m, w[k]); if (m > hw) hw = m; }
    // the corner radius at each end: the circle that best fits the outline's first 0.8 m from that end (half-width hw - r + sqrt(r^2 - (r - u)^2))
    const fitEnd = (front) => {
      const e = front ? Math.floor((-F - Z0) / B) : Math.floor((R - Z0) / B), dir = front ? 1 : -1; let best = 0.05, bestE = 1e9;
      for (let r = 0.05; r <= 0.8; r += 0.01) { let err = 0, m = 0; for (let k = 0; k < 40; k++) { const j = e + dir * k; if (j < 0 || j >= NB || w[j] < 0) continue; const u = (k + 0.5) * B, mod = u < r ? hw - r + Math.sqrt(Math.max(0, r * r - (r - u) * (r - u))) : hw, d = Math.min(w[j], hw) - mod; err += d * d; m++; } if (m && err / m < bestE) { bestE = err / m; best = r; } }
      return best;
    };
    // the 45-degree support of the outline at each end (the point a corner-first hit at 45 deg meets), as the radius of a
    // rounded rectangle with the same support: r = ((A + B)/sqrt2 - s45) / (sqrt2 - 1)
    let sF = -9, sR = -9; for (let j = 0; j < NB; j++) { if (w[j] < 0) continue; const z = Z0 + (j + 0.5) * B, ww = Math.min(w[j], hw); sF = Math.max(sF, (ww - z) / Math.SQRT2); sR = Math.max(sR, (ww + z) / Math.SQRT2); }
    const r45 = (A, s45) => Math.max(0, ((A + hw) / Math.SQRT2 - s45) / (Math.SQRT2 - 1));
    out[c.id] = { F: +F.toFixed(3), R: +R.toFixed(3), W: +(2 * hw).toFixed(3), rF: +r45(F, sF).toFixed(2), rR: +r45(R, sR).toFixed(2), fitF: +fitEnd(true).toFixed(2), fitR: +fitEnd(false).toFixed(2), n, dims: { front: c.dims.front, rear: c.dims.rear, width: c.dims.width, mirrors: c.dims.widthMirrors } };
    try { model.dispose && model.dispose(); } catch (e) { /* cached */ }
  }
  return out;
}

// [render] Close-up stills of the player's car on a map, for reflection work. In the page (?dev, map started):
//   const C = await import('/dev/car_closeup.js');
//   await C.shots({ tier: 'mhigh', variants: { a: {} }, points: [0.3], views: ['front34', 'side', 'rear34'] })  -> { name: dataURL }
// The car rolls at `speed` for `roll` frames (the reflection probe fills while it moves), then the camera is placed by the
// view (metres from the car: right, forward, up) and a few frames are rendered with the car where it is (TAA converges).
// A variant is renderer.q.photo keys over the tier, plus `env: {...}` merged into the level's env for the frame.
import { W } from '/dev/wave.js';
const VIEWS = { front34: [3.6, 4.2, 1.25], side: [5.2, 0.2, 1.1], rear34: [-3.4, -4.6, 1.5], low: [2.8, 3.0, 0.45] };
export async function shots({ tier = 'mhigh', variants = { a: {} }, points = [0.3], views = ['front34', 'rear34'], speed = 14, roll = 90, frames = 14, width = 1200 } = {}) {
  const g = window.__game, R = g.renderer, road = g.level.road, len = road.sFinish - road.sStart, out = {}, cam = g.camera;
  W.play();
  for (let pi = 0; pi < points.length; pi++) for (const n in variants) {
    const { env, ...photo } = variants[n];
    R.applyQuality(tier); Object.assign(R.q.photo, photo); R.resize(); R.pipe.cfg = null; R.drs.on = false; R.pipe.setScale(1); g.level.setupShadows(R.q);
    const env0 = {}; if (env) for (const k in env) { env0[k] = g.level.env[k]; g.level.env[k] = env[k]; }
    if (g.reflect) g.reflect.dirty = true;
    W.at(len * points[pi], 0, speed); W.step(roll);
    for (const vn of views) {
      const m = g.reflect.model.root.matrixWorld, c = new cam.position.constructor().setFromMatrixPosition(m);
      const rgt = new cam.position.constructor().setFromMatrixColumn(m, 0).normalize(), fwd = new cam.position.constructor().setFromMatrixColumn(m, 2).normalize().negate();
      const v = VIEWS[vn]; cam.position.copy(c).addScaledVector(rgt, v[0]).addScaledVector(fwd, v[1]); cam.position.y += v[2];
      cam.up.set(0, 1, 0); cam.lookAt(c.x, c.y + 0.55, c.z); cam.fov = 40; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      for (let i = 0; i < frames; i++) { g.level.update(1 / 60, g.time, cam, c); g.reflect.update(1 / 60, cam, { menu: false, showroom: false, photo: null }); R.render(1 / 60, g.time); }
      const src = R.gl.domElement, cv = document.createElement('canvas'); cv.width = width; cv.height = Math.round(width * src.height / src.width);
      cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height); out[`${n}_${pi}_${vn}`] = cv.toDataURL('image/jpeg', 0.9);
    }
    if (env) for (const k in env0) g.level.env[k] = env0[k];
  }
  R.applyQuality(R.qualityName); g.level.setupShadows(R.q); R.pipe.cfg = null;
  return out;
}

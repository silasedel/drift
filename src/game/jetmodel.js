import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Loads the hero jet model (public/models/jet). Geometry was straightened/decimated in Blender:
// nose → -Z, up → +Y, span 34.3, length 24.5 units. We scale it to game size here.
export const JET_SCALE = 0.42;
let jet = null;
let loading = null;

export function loadJet() {
  if (loading) return loading;
  loading = (async () => {
    try {
      const tl = new THREE.TextureLoader();
      const tex = (f, srgb) => new Promise((res) => tl.load('./models/jet/' + f, (t) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.flipY = false; t.anisotropy = 8; res(t); }, undefined, () => res(null)));
      const [gltf, map, normal, ao, spec] = await Promise.all([
        new Promise((res, rej) => new GLTFLoader().load('./models/jet/jet.gltf.json', res, undefined, rej)),
        tex('color.jpg', true), tex('normal.jpg', false), tex('ao.jpg', false), tex('spec.jpg', false),
      ]);
      let geometry = null;
      gltf.scene.traverse((o) => { if (o.isMesh && !geometry) geometry = o.geometry; });
      if (!geometry) return null;
      geometry.scale(JET_SCALE, JET_SCALE, JET_SCALE);
      geometry.computeBoundingSphere();
      jet = { geometry, map, normal, ao, spec };
      return jet;
    } catch (e) { console.warn('jet model unavailable, using procedural ships', e); return null; }
  })();
  return loading;
}
export const getJet = () => jet;

// Nozzle / wingtip anchor points (ship local, after scaling) measured from the model.
const S = JET_SCALE;
export const JET_ANCHORS = {
  engines: [new THREE.Vector3(-1.12 * S, 0.42 * S, 12.15 * S), new THREE.Vector3(0.92 * S, 0.42 * S, 12.15 * S), new THREE.Vector3(-0.08 * S, -1.17 * S, 12.15 * S)],
  nozzleR: 0.72 * S,
  wingtips: [new THREE.Vector3(-17.0 * S, 0.2 * S, 8.4 * S), new THREE.Vector3(17.0 * S, 0.2 * S, 8.4 * S)],
  vaporR: 9.5 * S, vaporLen: 16 * S, vaporZ: 1.5 * S,
};

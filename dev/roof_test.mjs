// [polishU] quick Node check of city_roofs.js roofPlant on a synthetic building: node dev/roof_test.mjs
import * as THREE from 'three';
import { roofPlant } from '../src/drift/city_roofs.js';
const g = new THREE.BoxGeometry(30, 20, 24).translate(0, 10, 0);
const level = { root: new THREE.Group() };
const inst = []; for (let i = 0; i < 50; i++) inst.push([i * 40, 0, 0, i * 0.3, 1]);
const t0 = performance.now();
const st = await roofPlant(level, null, [{ name: 'bld_oldbrick', parts: [{ geometry: g }], inst }]);
console.log(JSON.stringify(st), (performance.now() - t0).toFixed(0) + ' ms', level.root.children.map((c) => c.name + ':' + (c.count || '')).join(' '));

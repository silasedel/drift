// [hitbox] Writes src/drift/carplan.js from a carplan measurement (node dev/hitbox/run.mjs lot carplan first):
//   node dev/hitbox/carplan_write.mjs [dev/shots/hitbox/lot_carplan.json]
// Corner radii are kept within 0.08-0.6 m (a plan-view bumper corner; past that the fit is reading a tapered nose, not a corner).
import fs from 'node:fs';
const src = process.argv[2] || 'dev/shots/hitbox/lot_carplan.json', T = JSON.parse(fs.readFileSync(src, 'utf8')).table;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lines = [];
for (const [id, q] of Object.entries(T)) {
  if (q.err || !q.n) continue;
  lines.push(`  ${/^[a-z_][a-z0-9_]*$/i.test(id) ? id : JSON.stringify(id)}: { F: ${q.F.toFixed(3)}, R: ${q.R.toFixed(3)}, W: ${q.W.toFixed(3)}, rF: ${clamp(q.rF, 0.08, 0.6).toFixed(2)}, rR: ${clamp(q.rR, 0.08, 0.6).toFixed(2)} },`);
}
const head = fs.readFileSync('src/drift/carplan.js', 'utf8').split('export const CAR_PLAN')[0];
fs.writeFileSync('src/drift/carplan.js', head + 'export const CAR_PLAN = {\n' + lines.join('\n') + '\n};\n');
console.log('wrote', lines.length, 'cars');

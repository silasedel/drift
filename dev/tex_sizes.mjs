// [texres] Image sizes inside GLBs (no browser): which models carry textures above the renderer's upload cap.
//   node dev/tex_sizes.mjs public/drift/cars            (folders of <id>/car.glb)
//   node dev/tex_sizes.mjs public/drift/props --flat    (*.glb in the folder)
import fs from 'node:fs';
import path from 'node:path';
const [dir, flat] = [process.argv[2], process.argv.includes('--flat')];
const size = (b) => {
  if (b[0] === 0x89) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b[0] === 0xff) { let i = 2; while (i < b.length - 9) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); } }
  if (b.slice(8, 12).toString() === 'WEBP') { const k = b.slice(12, 16).toString(); if (k === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; if (k === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; } if (k === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]; }
  return null;
};
const files = flat ? fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).map((f) => [f, path.join(dir, f)]) : fs.readdirSync(dir).map((id) => [id, path.join(dir, id, 'car.glb')]).filter(([, f]) => fs.existsSync(f));
const hist = {}; let over = 0, n = 0; const rows = [];
for (const [id, f] of files) {
  const b = fs.readFileSync(f), jl = b.readUInt32LE(12), J = JSON.parse(b.slice(20, 20 + jl)), bin = b.slice(20 + jl + 8);
  const s = [];
  for (const im of J.images || []) { if (im.bufferView === undefined) continue; const bv = J.bufferViews[im.bufferView], o = bv.byteOffset || 0, z = size(bin.slice(o, o + bv.byteLength)); if (z) s.push(Math.max(...z)); }
  for (const x of s) { hist[x] = (hist[x] || 0) + 1; n++; if (x > 2048) over++; }
  if (s.some((x) => x > 2048)) rows.push(`${id}: ${s.filter((x) => x > 2048).length} of ${s.length} above 2048 (max ${Math.max(...s)})`);
}
console.log(rows.join('\n')); console.log('longest side histogram', JSON.stringify(hist), '| above 2048:', over, 'of', n);

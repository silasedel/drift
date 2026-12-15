// [sfx] Render the parts listening set (dev/modsound.js renderSet) offline in a muted headless Chromium and write each
// build as a 16-bit stereo WAV plus a metrics table. Nothing reaches the speakers (OfflineAudioContext, --mute-audio).
//   node dev/modsound_render.mjs <outDir> <label> [port] [keys,comma,separated]
// Then: python3 tools/audio/spec_sheet.py <outDir>/<label>_spec.png <outDir>/<label>_*.wav   (spectrograms)
// Takes the machine-wide headless lock itself.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
const [outDir, label = 'run', port = '5351', keyArg] = process.argv.slice(2);
if (!outDir) { console.log('usage: node dev/modsound_render.mjs <outDir> <label> [port] [keys]'); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });
// the machine-wide headless lock has two slots: take whichever is free (never both), release it when done
let LOCK = null;
while (!LOCK) { for (const L of ['/tmp/dw_headless.lock', '/tmp/dw_headless.lock2']) { try { fs.mkdirSync(L); LOCK = L; break; } catch (e) { /* taken */ } } if (!LOCK) await new Promise((r) => setTimeout(r, 300)); }
const release = () => { try { fs.rmdirSync(LOCK); } catch (e) { /* gone */ } };
process.on('exit', release); process.on('SIGINT', () => { release(); process.exit(130); });
function wav(L, R, sr = 48000) {
  const n = L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  const q = (v) => Math.max(-32768, Math.min(32767, Math.round((Number.isFinite(v) ? v : 0) * 32767)));
  for (let i = 0; i < n; i++) { buf.writeInt16LE(q(L[i]), 44 + i * 4); buf.writeInt16LE(q(R[i]), 46 + i * 4); }
  return buf;
}
const f32 = (b64) => { const b = Buffer.from(b64, 'base64'); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
const b = await chromium.launch({ args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
try {
  const p = await b.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await p.goto(`http://127.0.0.1:${port}/package.json?mute`);
  const keys = keyArg ? keyArg.split(',') : null;
  const base = process.env.OV ? JSON.parse(process.env.OV) : null;
  // [exhaust] FN=renderExh: the exhaust set (keys = car ids; LEVELS=stock,straight to limit the levels)
  const fn = process.env.FN || 'renderSet', levels = process.env.LEVELS ? process.env.LEVELS.split(',') : null;
  const res = await p.evaluate(async ([keys, base, fn, levels, MOD]) => { const M = await import((MOD || '/dev/modsound.js') + '?v=' + Date.now());
    return fn === 'renderSet' ? M.renderSet(keys || undefined, true, true, base) : M[fn](keys || undefined, levels || undefined); }, [keys, base, fn, levels, process.env.MOD || null]);
  const rows = [];
  for (const [k, v] of Object.entries(res)) {
    if (v.L) fs.writeFileSync(path.join(outDir, `${label}_${k}.wav`), wav(f32(v.L), f32(v.R)));
    rows.push({ build: k, ...(v.metrics || v) });   // [pops] renderPops: counts only, no audio
  }
  console.table(rows);
  fs.writeFileSync(path.join(outDir, `${label}_metrics.json`), JSON.stringify(rows, null, 1));
  if (errs.length) console.log('ERRORS', errs.length, errs.slice(0, 5));
} finally { await b.close(); release(); }

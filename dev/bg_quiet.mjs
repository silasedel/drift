// [preload5] Like bg_locked.mjs, for timing runs: waits until BOTH headless slots are free (no other browser on the GPU),
// then takes one slot (never both) and runs the command. Another agent can still take the other slot meanwhile: the
// command's output should say whether that happened (this prints the other slot's state at the start and the end).
//   node dev/bg_quiet.mjs node dev/preload_trace.mjs --port 5316 ...
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const SLOTS = ['/tmp/dw_headless.lock', '/tmp/dw_headless.lock2'], [cmd, ...args] = process.argv.slice(2);
const held = (s) => fs.existsSync(s);
let lock = null; const t0 = Date.now();
while (!lock) {
  if (!SLOTS.some(held)) { try { fs.mkdirSync(SLOTS[0]); lock = SLOTS[0]; } catch (e) { /* taken meanwhile */ } }
  if (!lock) { if (Date.now() - t0 > 120 * 60e3) throw new Error('quiet lock timeout'); await new Promise((r) => setTimeout(r, 500)); }
}
const other = SLOTS.find((s) => s !== lock);
const release = () => { try { fs.rmdirSync(lock); } catch (e) {} };
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(1); });
console.log('quiet lock', lock, 'after', ((Date.now() - t0) / 1000).toFixed(0), 's; other slot held at start:', held(other));
const r = spawnSync(cmd, args, { stdio: 'inherit' });
console.log('other slot held at the end:', held(other));
process.exitCode = r.status ?? 1;

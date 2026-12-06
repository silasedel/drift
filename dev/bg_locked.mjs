// [bgv2] Run a command under the machine-wide headless lock (/tmp/dw_headless.lock), releasing it however the command ends.
//   node dev/bg_locked.mjs node dev/smoke/smoke.mjs --port 5305 highland pg
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
// [slots] two slots (Dec 5, user asked for speed on a 16-core / 128 GB machine): /tmp/dw_headless.lock or /tmp/dw_headless.lock2
const SLOTS = ['/tmp/dw_headless.lock', '/tmp/dw_headless.lock2'], [cmd, ...args] = process.argv.slice(2);
let lock = null; const t0 = Date.now();
while (!lock) { for (const s of SLOTS) { try { fs.mkdirSync(s); lock = s; break; } catch (e) {} } if (!lock) { if (Date.now() - t0 > 90 * 60e3) throw new Error('lock timeout'); await new Promise((r) => setTimeout(r, 400)); } }
const release = () => { try { fs.rmdirSync(lock); } catch (e) {} };
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(1); });
console.log('lock', lock, 'after', ((Date.now() - t0) / 1000).toFixed(0), 's');
const r = spawnSync(cmd, args, { stdio: 'inherit' });
process.exitCode = r.status ?? 1;

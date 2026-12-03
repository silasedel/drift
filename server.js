// DRIFT WORLD local server (the flight game is at /flight.html).
//  - http://localhost:8080          → play on this computer
//  - https://<your-LAN-IP>:8443     → phones (play on phone, or use the phone as a controller)
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachRelay, infoMiddleware, lanAddresses } from './server/relay.js';
import { getCert } from './server/cert.js';
import { spawn } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, 'dist');
const HTTP_PORT = +(process.env.PORT || 8080);
const HTTPS_PORT = +(process.env.HTTPS_PORT || 8443);
if (!fs.existsSync(path.join(DIST, 'index.html'))) { console.error('Run "npm run build" first.'); process.exit(1); }

const TYPES = { '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.hdr': 'application/octet-stream', '.bin': 'application/octet-stream', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp', '.ico': 'image/x-icon' };
let publicUrl = null;                                              // https address reachable from any network (set by the tunnel)
const info = infoMiddleware(() => ({ httpPort: HTTP_PORT, httpsPort: HTTPS_PORT, publicUrl }));
function handler(req, res) {
  info(req, res, () => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/' || p === '/pad') p = '/index.html';
    const f = path.join(DIST, path.normalize(p).replace(/^(\.\.[\/\\])+/, ''));
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(f).pipe(res);
  });
}

const cert = await getCert(path.join(__dirname, '.cert'));
const s1 = http.createServer(handler).listen(HTTP_PORT, '0.0.0.0');
const s2 = https.createServer(cert, handler).listen(HTTPS_PORT, '0.0.0.0');
attachRelay([s1, s2]);
const lan = lanAddresses()[0];
console.log('\n  DRIFT WORLD is running\n');
console.log(`  Play on this computer:   http://localhost:${HTTP_PORT}`);
if (lan) console.log(`  Phone (same Wi-Fi):      https://${lan.address}:${HTTPS_PORT}`);
console.log('\n  To use your phone as a controller: open the game on this computer → CONNECT PHONE, then scan the QR code.');

// Internet link for the phone controller: a Cloudflare quick tunnel to this server, so the phone can be on cellular or
// another Wi-Fi. The address is random, changes every run and stops working when this server stops.
// Turn it off with:  NO_TUNNEL=1 npm run play
if (!process.env.NO_TUNNEL && !process.argv.includes('--no-tunnel')) {
  let cf = null;
  try { cf = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://localhost:${HTTP_PORT}`], { stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { cf = null; }
  if (cf) {
    const scan = (buf) => { const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(buf.toString()); if (m && publicUrl !== m[0]) { publicUrl = m[0]; console.log(`  Phone from anywhere (cellular is fine):  ${publicUrl}`); } };
    cf.stdout.on('data', scan); cf.stderr.on('data', scan);
    cf.on('error', () => console.log('  (To use your phone from another network, install the tunnel tool once:  brew install cloudflared)'));
    cf.on('exit', () => { publicUrl = null; });
    const stop = () => { try { cf.kill(); } catch (e) { /* gone */ } };
    process.on('exit', stop); for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { stop(); process.exit(0); });
  }
}
console.log('  (Your phone will warn about the self-signed certificate — choose "Show details → visit this website".)\n');

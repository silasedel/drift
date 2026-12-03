import fs from 'node:fs';
import path from 'node:path';
import selfsigned from 'selfsigned';
import { lanAddresses } from './relay.js';

// Self-signed certificate so phones get a secure context (required for gyro access).
export async function getCert(dir) {
  const keyP = path.join(dir, 'key.pem'), certP = path.join(dir, 'cert.pem');
  const ips = lanAddresses().map((a) => a.address).join(',');
  const metaP = path.join(dir, 'ips.txt');
  if (fs.existsSync(keyP) && fs.existsSync(certP) && fs.existsSync(metaP) && fs.readFileSync(metaP, 'utf8') === ips) {
    return { key: fs.readFileSync(keyP), cert: fs.readFileSync(certP) };
  }
  const altNames = [{ type: 2, value: 'localhost' }, { type: 7, ip: '127.0.0.1' }, ...lanAddresses().map((a) => ({ type: 7, ip: a.address }))];
  let pems = selfsigned.generate([{ name: 'commonName', value: 'driftline.local' }], { days: 825, keySize: 2048, algorithm: 'sha256', extensions: [{ name: 'subjectAltName', altNames }] });
  if (pems && typeof pems.then === 'function') pems = await pems;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(keyP, pems.private); fs.writeFileSync(certP, pems.cert); fs.writeFileSync(metaP, ips);
  return { key: pems.private, cert: pems.cert };
}

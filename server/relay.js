// WebSocket relay pairing a desktop game ("host") with phone controllers ("pad").
import { WebSocketServer } from 'ws';
import os from 'node:os';

const rooms = new Map(); // code -> { host, pads:Set }
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => { let c; do { c = Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join(''); } while (rooms.has(c)); return c; };

export function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push({ name, address: a.address });
  }
  // prefer typical Wi-Fi/ethernet private ranges
  out.sort((a, b) => score(b.address) - score(a.address));
  return out;
}
const score = (ip) => (ip.startsWith('192.168.') ? 3 : ip.startsWith('10.') ? 2 : ip.startsWith('172.') ? 1 : 0);

export function attachRelay(httpServers) {
  const wss = new WebSocketServer({ noServer: true });
  for (const srv of httpServers) {
    srv.on('upgrade', (req, socket, head) => {
      if (!req.url.startsWith('/dl-ws')) return; // leave other upgrades (e.g. Vite HMR) alone
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
    });
  }
  wss.on('connection', (ws, req) => {
    const url = new URL(req.url, 'http://x');
    const role = url.searchParams.get('role');
    const send = (sock, obj) => { if (sock && sock.readyState === 1) sock.send(typeof obj === 'string' ? obj : JSON.stringify(obj)); };
    if (role === 'host') {
      let code = (url.searchParams.get('code') || '').toUpperCase();
      if (!code || (rooms.has(code) && rooms.get(code).host && rooms.get(code).host.readyState === 1)) code = newCode();
      const room = rooms.get(code) || { host: null, pads: new Set() };
      room.host = ws; rooms.set(code, room);
      send(ws, { t: 'room', code, pads: room.pads.size });
      for (const p of room.pads) send(p, { t: 'host-back' });
      ws.on('message', (data) => { const s = data.toString(); for (const p of room.pads) send(p, s); });
      ws.on('close', () => {
        if (room.host === ws) room.host = null;
        for (const p of room.pads) send(p, { t: 'host-left' });
        setTimeout(() => { if (!room.host && room.pads.size === 0) rooms.delete(code); }, 60000);
      });
    } else if (role === 'pad') {
      const code = (url.searchParams.get('code') || '').toUpperCase();
      const room = rooms.get(code);
      if (!room) { send(ws, { t: 'error', msg: 'No game found with code ' + code }); ws.close(); return; }
      room.pads.add(ws);
      send(ws, { t: 'joined', code });
      send(room.host, { t: 'pad-join', pads: room.pads.size });
      ws.on('message', (data) => send(room.host, data.toString()));
      ws.on('close', () => { room.pads.delete(ws); send(room.host, { t: 'pad-left', pads: room.pads.size }); });
    } else ws.close();
  });
  return wss;
}

export function infoMiddleware(getPorts) {
  return (req, res, next) => {
    if (!req.url.startsWith('/api/info')) return next();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ lan: lanAddresses(), ...getPorts() }));
  };
}

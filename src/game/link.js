// Transport for the phone controller link.
//  - 'ws'   : local server (npm run play) WebSocket relay on the LAN
//  - 'room' : Claude artifact real-time room (works anywhere the published page is open)
// Both expose the same tiny interface used by RemoteHost (desktop) and the pad (phone).

import { openNetLink } from './netlink.js';

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);

let _probe = null;
export function probeTransport() {
  if (_probe) return _probe;
  _probe = (async () => {
    try {
      const r = await withTimeout(fetch('./api/info', { cache: 'no-store' }), 2500);
      if (r && r.ok) { const info = await r.json(); if (info && info.lan) return { kind: 'ws', info }; }
    } catch (e) { /* no local server */ }
    try {
      if (window.claude && typeof window.claude.use === 'function') {
        const room = await withTimeout(window.claude.use('room'), 6000);
        if (room) return { kind: 'room', room };
      }
    } catch (e) { /* not in an artifact */ }
    // no local server (e.g. the GitHub Pages site): relay over the internet through public brokers
    if (typeof WebSocket === 'function') return { kind: 'net' };
    return null;
  })();
  return _probe;
}

// A link endpoint. role: 'host' | 'pad'. handlers: { onMsg(obj), onPeers(count), onState(state) }
export async function openLink(t, role, code, handlers) {
  if (t.kind === 'net') return openNetLink(role, code, handlers);
  if (t.kind === 'ws') {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    let ws, closed = false;
    const link = {
      kind: 'ws', code,
      send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); },
      setState(obj) { this.send({ t: role === 'pad' ? 'in' : 'hud', ...obj }); },
      close() { closed = true; ws && ws.close(); },
    };
    const connect = () => {
      ws = new WebSocket(`${proto}://${location.host}/dl-ws?role=${role}&code=${code || ''}`);
      ws.onmessage = (m) => { let d; try { d = JSON.parse(m.data); } catch (e) { return; } handlers.onMsg && handlers.onMsg(d); };
      ws.onclose = () => { if (!closed) setTimeout(connect, 1500); };
    };
    connect();
    return link;
  }
  // ---- artifact room ----
  const name = 'driftline-' + code.toLowerCase();
  const nr = await t.room.join(name);
  let lastSeq = -1;
  const countPads = () => nr.peers().filter((p) => !p.sameTab && p.presence && p.presence.role === (role === 'host' ? 'pad' : 'host')).length;
  nr.presence({ role });
  nr.onPeers(() => handlers.onPeers && handlers.onPeers(countPads()));
  nr.on('ev', (m) => { if (!m.sameTab && m.data) handlers.onMsg && handlers.onMsg({ t: 'ev', ...m.data }); });
  nr.on('msg', (m) => { if (!m.sameTab && m.data) handlers.onMsg && handlers.onMsg(m.data); });
  const link = {
    kind: 'room', code,
    send(obj) { nr.emit(obj.t === 'ev' ? 'ev' : 'msg', obj).catch(() => {}); },
    setState(obj) { nr.presence({ role, s: obj }).catch(() => {}); },
    // polled every frame: newest state from the other side
    poll() {
      for (const p of nr.peers()) {
        if (p.sameTab || !p.presence || !p.presence.s) continue;
        if (p.presence.role === (role === 'host' ? 'pad' : 'host')) {
          const s = p.presence.s;
          if (s.seq !== lastSeq) { lastSeq = s.seq; handlers.onState && handlers.onState(s); }
        }
      }
    },
    close() { nr.leave().catch(() => {}); },
  };
  return link;
}

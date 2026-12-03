// Desktop side of the phone controller link (local WebSocket server or artifact room).
import { probeTransport, openLink, newCode } from './link.js';

const CODE_KEY = 'driftline2.roomcode';
const ss = { get: (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* unavailable */ } } };

export class RemoteHost {
  constructor() {
    this.link = null;
    this.transport = null;
    this.code = null;
    this.pads = 0;
    this.state = { p: 0, r: 0, thr: 0.6, b: false, br: false };
    this.trig = { roll: 0, cam: false, pause: false, recenter: false };
    this.last = 0;
    this.listeners = new Set();
    this.hudT = 0;
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(ev) { for (const fn of this.listeners) fn(ev, this); }

  get info() { return this.transport && this.transport.kind === 'ws' ? this.transport.info : null; }
  get kind() { return this.transport ? this.transport.kind : null; }
  get available() { return !!this.transport; }
  get connected() { return this.pads > 0; }
  get active() { return this.pads > 0 && performance.now() - this.last < 800; }

  async probe() { this.transport = await probeTransport(); return this.transport; }

  setPads(n) {
    const was = this.pads; this.pads = n;
    if (n > was) this.emit('join'); else if (n < was) this.emit('leave');
  }

  onMsg(d) {
    if (d.t === 'in') this.onState(d);
    else if (d.t === 'ev') {
      if (d.e === 'roll') this.trig.roll = d.d;
      if (d.e === 'cam') this.trig.cam = true;
      if (d.e === 'pause') this.trig.pause = true;
      if (d.e === 'recenter') this.trig.recenter = true;
      this.last = performance.now();
    } else if (d.t === 'room') { this.code = d.code; ss.set(CODE_KEY, d.code); this.setPads(d.pads || 0); this.emit('room'); }
    else if (d.t === 'pad-join' || d.t === 'pad-left') this.setPads(d.pads);
  }
  onState(s) {
    this.state.p = s.p ?? 0; this.state.r = s.r ?? 0; this.state.thr = s.thr ?? this.state.thr;
    this.state.b = !!s.b; this.state.br = !!s.br;
    this.last = performance.now();
    if ((this.kind === 'room' || this.kind === 'net') && this.pads === 0) this.setPads(1);
  }

  async connect() {
    if (this.link || !this.transport) return;
    let code = ss.get(CODE_KEY) || '';
    if (this.kind === 'room' || this.kind === 'net') { code = code || newCode(); this.code = code; ss.set(CODE_KEY, code); }
    const handlers = { onMsg: (d) => this.onMsg(d), onPeers: (n) => this.setPads(n), onState: (s) => this.onState(s) };
    try {
      this.link = await openLink(this.transport, 'host', code, handlers);
      if (this.kind === 'room' || this.kind === 'net') this.emit('room');
    } catch (e) { this.link = null; this.linkError = e && e.code; this.emit('room'); }
  }

  poll() { if (this.link && this.link.poll) this.link.poll(); }
  // re-read the server's addresses (the internet tunnel appears a few seconds after start)
  async refreshInfo() { if (this.kind !== 'ws') return false; try { const r = await fetch('./api/info', { cache: 'no-store' }); if (!r.ok) return false; const i = await r.json(), ch = i.publicUrl !== this.transport.info.publicUrl; this.transport.info = i; return ch; } catch (e) { return false; } }

  padUrl() {
    if (!this.code) return null;
    if (this.kind === 'ws') {
      if (this.info.publicUrl) return `${this.info.publicUrl}/?pad=${this.code}`;
      const lan = this.info.lan && this.info.lan[0] ? this.info.lan[0].address : location.hostname;
      if (this.info.httpsPort) return `https://${lan}:${this.info.httpsPort}/?pad=${this.code}`;
      const port = location.port ? ':' + location.port : '';
      return `${location.protocol}//${lan}${port}/?pad=${this.code}`;
    }
    if (this.kind === 'net') return `${location.origin}${location.pathname}?pad=${this.code}`;
    const base = import.meta.env.VITE_PUBLIC_URL || '';
    return base ? `${base}${base.includes('?') ? '&' : '?'}pad=${this.code}` : null;
  }

  send(obj) { if (this.link && this.pads > 0) this.link.send(obj); }
  hud(dt, data) {
    this.hudT -= dt; if (this.hudT > 0 || !this.link || this.pads === 0) return; this.hudT = 0.12;
    this.hudSeq = (this.hudSeq || 0) + 1;
    this.link.setState({ ...data, seq: this.hudSeq });
  }
  haptic(ms) { this.send({ t: 'haptic', ms }); }
}

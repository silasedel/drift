// Internet link for the phone controller when there is no local server (the GitHub Pages site).
// Both sides talk through free public MQTT brokers over secure WebSockets. Every message goes out on every
// broker that is connected, and the receiver drops repeats by (sender, sequence), so one broker being down
// or slow does not break the pairing. Speaks the same messages as the local relay (server/relay.js):
//   host → pads: room (local only), joined, hud, haptic, host-left        pads → host: hello, in, ev
// Controller input only; nothing personal goes over it.

export const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const NS = 'driftworld-v1/';
const enc = new TextEncoder(), dec = new TextDecoder();

// ---- a minimal MQTT 3.1.1 client (QoS 0 publish / subscribe, keep-alive), enough for a relay
function varLen(n) { const o = []; do { let b = n % 128; n = Math.floor(n / 128); if (n > 0) b |= 128; o.push(b); } while (n > 0); return o; }
function str(s) { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; }
function packet(type, body) { const out = new Uint8Array(1 + varLen(body.length).length + body.length); const h = [type, ...varLen(body.length)]; out.set(h, 0); out.set(body, h.length); return out; }

export class Broker {
  constructor(url, topicIn, onPayload, onUp) {
    this.url = url; this.topicIn = topicIn; this.onPayload = onPayload; this.onUp = onUp; this.ok = false; this.closed = false; this.buf = new Uint8Array(0);
    this.open();
  }
  open() {
    if (this.closed) return;
    let ws; try { ws = new WebSocket(this.url, 'mqtt'); } catch (e) { this.retry(); return; }
    this.ws = ws; ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      const id = 'dw' + Math.random().toString(36).slice(2, 12);
      ws.send(packet(0x10, Uint8Array.from([...str('MQTT'), 4, 0x02, 0, 30, ...str(id)])));
    };
    ws.onmessage = (m) => this.feed(new Uint8Array(m.data));
    ws.onclose = ws.onerror = () => { if (this.ws !== ws) return; this.ws = null; this.ok = false; clearInterval(this.ping); this.retry(); };
  }
  retry() { if (!this.closed) { clearTimeout(this.rt); this.rt = setTimeout(() => this.open(), 3000); } }
  feed(chunk) {
    const b = new Uint8Array(this.buf.length + chunk.length); b.set(this.buf); b.set(chunk, this.buf.length);
    let i = 0;
    for (;;) {
      if (b.length - i < 2) break;
      let len = 0, mul = 1, j = i + 1, byte;
      do { if (j >= b.length) { j = -1; break; } byte = b[j++]; len += (byte & 127) * mul; mul *= 128; } while (byte & 128);
      if (j < 0 || j + len > b.length) break;
      this.handle(b[i], b.subarray(j, j + len)); i = j + len;
    }
    this.buf = b.slice(i);
  }
  handle(h, body) {
    const type = h >> 4;
    if (type === 2) {                       // CONNACK → subscribe, start keep-alive
      if (body[1] !== 0) { this.ws && this.ws.close(); return; }
      this.ws.send(packet(0x82, Uint8Array.from([0, 1, ...str(this.topicIn), 0])));
      this.ok = true; clearInterval(this.ping); this.ping = setInterval(() => this.ws && this.ws.readyState === 1 && this.ws.send(Uint8Array.of(0xc0, 0)), 20000);
      this.onUp && this.onUp();
    } else if (type === 3) {                // PUBLISH
      const tl = (body[0] << 8) | body[1], qos = (h >> 1) & 3; let p = 2 + tl + (qos ? 2 : 0);
      try { this.onPayload(JSON.parse(dec.decode(body.subarray(p)))); } catch (e) { /* not ours */ }
    }
  }
  publish(topic, text) { if (this.ok && this.ws && this.ws.readyState === 1 && this.ws.bufferedAmount < 64000) this.ws.send(packet(0x30, Uint8Array.from([...str(topic), ...enc.encode(text)]))); }
  close() { this.closed = true; clearInterval(this.ping); clearTimeout(this.rt); try { this.ws && this.ws.close(); } catch (e) { /* gone */ } }
}

// role: 'host' | 'pad'. handlers: { onMsg(obj), onPeers(count) }
export function openNetLink(role, code, handlers) {
  const me = Math.random().toString(36).slice(2, 10), base = NS + code.toUpperCase() + '/';
  const tin = base + (role === 'host' ? 'up' : 'down'), tout = base + (role === 'host' ? 'down' : 'up');
  const seen = new Map(); let n = 0, closed = false;
  const pads = new Map();                   // host: pad id → last seen (ms)
  let joined = false, joinT = 0;

  const out = (obj) => { const s = JSON.stringify({ ...obj, _s: me, _n: ++n }); for (const b of brokers) b.publish(tout, s); };
  const onPayload = (d) => {
    if (!d || d._s === me) return;
    const last = seen.get(d._s) || 0; if (d._n <= last) return; seen.set(d._s, d._n);
    if (role === 'host') {
      if (d.t === 'hello') {
        const isNew = !pads.has(d.id); pads.set(d.id, performance.now());
        if (isNew) { out({ t: 'joined', to: d.id }); handlers.onMsg && handlers.onMsg({ t: 'pad-join', pads: pads.size }); }
        return;
      }
      if (d.t === 'bye') { if (pads.delete(d.id)) handlers.onMsg && handlers.onMsg({ t: 'pad-left', pads: pads.size }); return; }
      handlers.onMsg && handlers.onMsg(d);
    } else {
      if (d.t === 'joined') { if (d.to !== me || joined) return; joined = true; clearTimeout(joinT); handlers.onMsg && handlers.onMsg({ t: 'joined', code }); handlers.onPeers && handlers.onPeers(1); return; }
      if (d.t === 'host-left') { joined = false; }
      handlers.onMsg && handlers.onMsg(d);
    }
  };
  const brokers = BROKERS.map((u) => new Broker(u, tin, onPayload, () => role === 'pad' && out({ t: 'hello', id: me })));

  // pads: keep saying hello (host may open later or restart); give up with an error if no game answers
  // host: drop pads that went quiet
  const tick = setInterval(() => {
    if (role === 'pad') out({ t: 'hello', id: me });
    else { const now = performance.now(); let gone = false; for (const [id, t] of pads) if (now - t > 7000) { pads.delete(id); gone = true; } if (gone) handlers.onMsg && handlers.onMsg({ t: 'pad-left', pads: pads.size }); }
  }, 2000);
  if (role === 'pad') joinT = setTimeout(() => { if (!joined && !closed) handlers.onMsg && handlers.onMsg({ t: 'error', msg: 'No game found with code ' + code + ' — check the code on your computer' }); }, 12000);

  // pad state streams at ~30 Hz; everything else goes out at once
  let pending = null, flushT = 0;
  const flush = () => { flushT = 0; if (pending) { out(pending); pending = null; } };
  const bye = () => out(role === 'host' ? { t: 'host-left' } : { t: 'bye', id: me });
  addEventListener('pagehide', bye);

  return {
    kind: 'net', code,
    send(obj) { out(obj); },
    setState(obj) {
      const m = { t: role === 'pad' ? 'in' : 'hud', ...obj };
      if (role === 'host') { out(m); return; }
      pending = m; if (!flushT) { const wait = 20 - (performance.now() - (this._lastOut || 0)); if (wait <= 0) { this._lastOut = performance.now(); flush(); } else flushT = setTimeout(() => { this._lastOut = performance.now(); flush(); }, wait); }
    },
    get up() { return brokers.some((b) => b.ok); },
    close() { if (closed) return; closed = true; bye(); clearInterval(tick); clearTimeout(joinT); clearTimeout(flushT); removeEventListener('pagehide', bye); setTimeout(() => brokers.forEach((b) => b.close()), 200); },
  };
}

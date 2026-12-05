// [preload] Background download after the title screen. The user: "no lag or loading hitches". Loading everything at
// startup is not possible (about 900 MB of files; all 18 maps and 51 cars on the GPU at once would crash a MacBook Air
// tab or a phone), so this only gets the BYTES into the browser's HTTP cache while the player sits in the menus:
//   - every car: car.glb (also kept in memory, see below), thumb.webp; the engine / tire / impact samples and the wheel parts
//   - the maps the player is likely to drive next: the one highlighted in SELECT MAP, the selected one and the next in the
//     list (NEXT MAP order); their file lists come from public/drift/preload.json (written by dev/preload_manifest.mjs)
// Nothing is decoded or uploaded to the GPU here. Requests run at low fetch priority, two at a time, and only while the game
// is on a menu or the results card: the moment a map starts loading (game.start -> pause()) or a run is on, every request
// in flight is aborted and put back at the head of the queue, so driving never shares bandwidth or main-thread time with it.
// Data saver, 2G and `?noprefetch` turn it off; 3G or a cellular link keeps it to the hinted maps and the nearest cars.
//
// GitHub Pages sends `Cache-Control: max-age=600` with an ETag: within 10 minutes a cached file is used as is, after that
// every use costs a revalidation round trip (304, no body). Car GLBs are what the player browses through over a long
// session, so their bytes are also kept here in memory (an LRU with a byte budget scaled to the device's memory) and the
// car loader (carmodel.js) parses them from it: a far car then costs no network at all.
const ALLOWED = new Set(['menu', 'results']);   // past the title, not loading, not driving, not paused mid-run
const CONC = 2;

/** bytes kept for car GLBs: 160 MB on an 8 GB+ machine, less on smaller ones, a little on phones (Safari reports nothing) */
function memBudget(touch) {
  const dm = typeof navigator !== 'undefined' ? navigator.deviceMemory : undefined;
  if (dm) return dm >= 8 ? 160e6 : dm >= 4 ? 96e6 : 32e6;
  return touch ? 48e6 : 128e6;
}
function netMode() {
  const P = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  if (P && P.has('noprefetch')) return 'off';
  const c = typeof navigator !== 'undefined' && (navigator.connection || navigator.mozConnection || navigator.webkitConnection);
  if (!c) return 'full';
  if (c.saveData) return 'off';
  if (c.effectiveType === 'slow-2g' || c.effectiveType === '2g') return 'off';
  if (c.effectiveType === '3g' || c.type === 'cellular') return 'lite';
  return 'full';
}

export class Prefetcher {
  constructor(game) {
    this.g = game; this.mode = netMode();
    this.base = typeof document !== 'undefined' ? document.baseURI : '';
    this.q = [];                 // [{ url, kind, keep }] waiting, front first
    this.seen = new Set();       // urls done (or queued) this session
    this.fly = new Map();        // url -> { ctl, p, job }
    this.mem = new Map();        // url -> ArrayBuffer (car GLBs), insertion order = LRU order
    this.memBytes = 0; this.budget = memBudget(!!game.isTouch);
    this.issued = new Set();     // absolute urls fetched by the prefetcher (dev/preload_trace.mjs checks the network)
    this.n = { done: 0, bytes: 0, aborted: 0, failed: 0, memHit: 0, memMiss: 0, joined: 0 };
    this.duringRace = 0;         // requests started outside the menus: must stay 0
    this.man = null; this.started = false; this.hintedMaps = [];
    this._t = 0;
    if (typeof window !== 'undefined') window.__prefetch = this;
  }
  abs(rel) { return new URL(rel, this.base).href; }
  allowed() { const s = this.g.state; return this.mode !== 'off' && this.started && ALLOWED.has(s) && !(typeof document !== 'undefined' && document.hidden); }

  /** past the title: load the preload list and start the queue (cars nearest the selected one first) */
  async start() {
    if (this.started || this.mode === 'off') return; this.started = true;
    try { const r = await fetch(this.abs('drift/preload.json')); this.man = r.ok ? await r.json() : null; } catch (e) { this.man = null; }
    this.plan();
    this._t = setInterval(() => this.pump(), 500);   // also notices a race starting (aborts) and the menus coming back (resumes)
    this.pump();
  }
  /** a map is about to load or a run starts: stop every request now (they go back to the head of the queue) */
  pause() {
    for (const [url, f] of this.fly) { try { f.ctl.abort(); } catch (e) { /* */ } this.q.unshift(f.job); this.seen.delete(url); this.n.aborted++; }
    this.fly.clear();
  }
  /** the queue: hinted maps, the next map, then every car by distance from the shown one, then the shared samples */
  plan() {
    const g = this.g, M = this.man || {}, ids = (g.carList || []).map((c) => c.id), cur = Math.max(0, ids.indexOf(g.save && g.save.car));
    const lite = this.mode === 'lite', jobs = [];
    for (const id of this.mapsWanted()) for (const u of (M.maps && M.maps[id]) || []) jobs.push({ url: u, kind: 'map' });
    const order = [];
    for (let d = 0; d < ids.length && (!lite || d <= 2); d++) for (const j of d ? [cur + d, cur - d] : [cur]) { const id = ids[((j % ids.length) + ids.length) % ids.length]; if (!order.includes(id)) order.push(id); }
    for (const id of order) { jobs.push({ url: `drift/cars/${id}/car.glb`, kind: 'car', keep: true }); jobs.push({ url: `drift/cars/${id}/thumb.webp`, kind: 'thumb' }); }
    if (!lite) for (const u of M.shared || []) jobs.push({ url: u, kind: 'shared' });
    this.q = jobs.filter((j) => !this.seen.has(j.url) && !this.fly.has(j.url));
  }
  mapsWanted() {
    const g = this.g, out = [...this.hintedMaps]; let order = []; try { order = g.maps().map((m) => m.id); } catch (e) { /* */ }
    const sel = g.save && g.save.map, cur = g.mapId;
    for (const id of [sel, cur]) { const i = order.indexOf(id); if (i >= 0 && order[i + 1]) out.push(order[i + 1]); }   // NEXT MAP after the selected / driven map
    if (sel) out.push(sel);
    return [...new Set(out)].filter((id) => id && id !== g.mapId);   // the loaded map is in the cache already
  }
  /** SELECT MAP: the highlighted card's files go to the head of the queue */
  hintMap(id) {
    if (!id || this.mode === 'off') return;
    this.hintedMaps = [id, ...this.hintedMaps.filter((x) => x !== id)].slice(0, 2);
    if (!this.started) return;
    const list = ((this.man && this.man.maps && this.man.maps[id]) || []).filter((u) => !this.seen.has(u) && !this.fly.has(u));
    this.q = [...list.map((u) => ({ url: u, kind: 'map' })), ...this.q.filter((j) => !list.includes(j.url))];
    this.pump();
  }
  /** the shown car changed: re-plan so the cars around it come first */
  hintCar() { if (this.started) { this.plan(); this.pump(); } }
  pump() {
    const ok = this.allowed();
    if (ok && !this._ok) this.plan();   // back on the menus (e.g. the results card): NEXT MAP after the map just driven moves up
    this._ok = ok;
    if (!ok) { if (this.fly.size) this.pause(); return; }
    while (this.fly.size < CONC && this.q.length) {
      const job = this.q.shift(); if (this.seen.has(job.url)) continue;
      this.seen.add(job.url); this.get(job);
    }
  }
  get(job) {
    const url = this.abs(job.url), ctl = new AbortController();
    if (!this.allowed()) this.duringRace++;
    this.issued.add(url);
    // a car GLB is kept as an ArrayBuffer; anything else is only read through (small chunks, collected at once) so the HTTP
    // cache has it and the JS heap does not hold it
    const drain = async (r) => { if (!r.body || !r.body.getReader) { const b = await r.arrayBuffer(); return b.byteLength; } const rd = r.body.getReader(); let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) return n; n += value.byteLength; } };
    const p = fetch(url, { signal: ctl.signal, priority: 'low', credentials: 'same-origin' })
      .then((r) => (!r.ok ? Promise.reject(new Error('http ' + r.status)) : job.keep ? r.arrayBuffer() : drain(r)))
      .then((res) => { const keep = typeof res !== 'number', n = keep ? res.byteLength : res; this.n.done++; this.n.bytes += n; if (keep && job.keep) { this.put(url, res, false); return res; } return null; })
      .catch((e) => { if (e && e.name === 'AbortError') return null; this.n.failed++; return null; })
      .finally(() => { if (this.fly.get(job.url) && this.fly.get(job.url).ctl === ctl) this.fly.delete(job.url); setTimeout(() => this.pump(), 0); });
    this.fly.set(job.url, { ctl, p, job, url });
  }
  // ------------------------------------------------------------------ car GLB bytes in memory (LRU, byte budget)
  // a prefetch (evict = false) only fills free room, so the cars nearest the shown one (queued first) stay; a real load
  // evicts the least recently used
  put(url, buf, evict = true) {
    if (this.mem.has(url)) { this.memBytes -= this.mem.get(url).byteLength; this.mem.delete(url); }
    if (buf.byteLength > this.budget * 0.25 || (!evict && this.memBytes + buf.byteLength > this.budget)) return;
    this.mem.set(url, buf); this.memBytes += buf.byteLength;
    for (const [u, b] of this.mem) { if (this.memBytes <= this.budget) break; if (u === url) continue; this.mem.delete(u); this.memBytes -= b.byteLength; }
  }
  /** the car loader: the GLB's bytes from memory, from a prefetch in flight, or downloaded now (and kept) */
  bytes(absUrl) {
    const hit = this.mem.get(absUrl);
    if (hit) { this.mem.delete(absUrl); this.mem.set(absUrl, hit); this.n.memHit++; return Promise.resolve(hit); }   // most recently used
    for (const f of this.fly.values()) if (f.url === absUrl) { this.n.joined++; return f.p.then((b) => b || this.fetchNow(absUrl)); }   // join the download under way
    this.n.memMiss++;
    return this.fetchNow(absUrl);
  }
  fetchNow(absUrl) {
    return fetch(absUrl).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('car ' + r.status)))).then((b) => { this.put(absUrl, b); return b; });
  }
  idle() { return this.started && !this.q.length && !this.fly.size; }
  stats() { return { mode: this.mode, queued: this.q.length, inFlight: this.fly.size, memMB: Math.round(this.memBytes / 1e6), budgetMB: Math.round(this.budget / 1e6), memCars: this.mem.size, ...this.n, MB: Math.round(this.n.bytes / 1e6) }; }
}

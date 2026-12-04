// Phone-as-controller host for the drift game: steering, pedals, handbrake and button events over the shared link.
import { RemoteHost } from '../game/remote.js';

export class DriftRemote extends RemoteHost {
  constructor() { super(); this.state = { st: 0, th: 0, br: 0, hb: 0 }; this.events = []; this.onNav = null; this.uiMode = null; }
  onState(s) {
    const t = this.state; t.st = +s.st || 0; t.th = +s.th || 0; t.br = +s.br || 0; t.hb = s.hb ? 1 : 0;
    this.last = performance.now();
    if ((this.kind === 'room' || this.kind === 'net') && this.pads === 0) this.setPads(1);
  }
  onMsg(d) {
    if (d.t === 'in') this.onState(d);
    // [padnav] menu controller: D-pad / A / BACK go straight to the menus (Menus.remoteNav), never into the driving queue
    else if (d.t === 'ev' && d.e === 'nav') { this.last = performance.now(); if (this.onNav) this.onNav(String(d.d || '')); }
    else if (d.t === 'ev') { this.events.push(d.e); this.last = performance.now(); }
    else super.onMsg(d);
  }
  take() { const e = this.events; this.events = []; return e; }
  // [padnav] every stream to the phone says which layout it should show: ui 'menu' (D-pad) or 'drive' (wheel and
  // pedals), plus the menu screen's name; a change goes out at once instead of waiting for the next tick
  hud(dt, data) {
    const m = this.uiMode ? this.uiMode() : null;
    if (m) { const k = m.ui + '|' + (m.scr || ''); if (k !== this._uiK) { this._uiK = k; this.hudT = 0; } data = { ...data, ui: m.ui, scr: m.scr || '' }; }
    super.hud(dt, data);
  }
}

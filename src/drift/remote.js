// Phone-as-controller host for the drift game: steering, pedals, handbrake and button events over the shared link.
import { RemoteHost } from '../game/remote.js';

export class DriftRemote extends RemoteHost {
  constructor() { super(); this.state = { st: 0, th: 0, br: 0, hb: 0 }; this.events = []; }
  onState(s) {
    const t = this.state; t.st = +s.st || 0; t.th = +s.th || 0; t.br = +s.br || 0; t.hb = s.hb ? 1 : 0;
    this.last = performance.now();
    if ((this.kind === 'room' || this.kind === 'net') && this.pads === 0) this.setPads(1);
  }
  onMsg(d) {
    if (d.t === 'in') this.onState(d);
    else if (d.t === 'ev') { this.events.push(d.e); this.last = performance.now(); }
    else super.onMsg(d);
  }
  take() { const e = this.events; this.events = []; return e; }
}

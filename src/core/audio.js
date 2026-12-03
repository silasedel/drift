// Fully procedural audio: ship engine, wind, SFX and a generative music system.

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Zone music definitions: chords as MIDI note arrays (one per bar), tempo, layer recipe.
const SONGS = {
  menu:    { bpm: 76, chords: [[50, 57, 62, 66, 69], [47, 54, 59, 62, 66], [43, 50, 55, 59, 62], [45, 52, 57, 61, 64]], pad: 'warm', arp: 'bell', arpPat: [0, 2, 4, 2, 1, 3, 4, 3], arpRate: 2, bass: false, drums: null, sparkle: 0.25, bars: 2 },
  hub:     { bpm: 84, chords: [[50, 57, 62, 66, 69], [47, 54, 59, 62, 66], [43, 50, 55, 59, 64], [45, 52, 57, 61, 64]], pad: 'warm', arp: 'bell', arpPat: [0, 2, 4, 3, 1, 4, 2, 3], arpRate: 2, bass: 'soft', drums: null, sparkle: 0.3, bars: 2 },
  heights: { bpm: 92, chords: [[40, 52, 55, 59, 66], [36, 48, 55, 60, 64], [43, 50, 55, 59, 62], [38, 50, 57, 62, 66]], pad: 'glass', arp: 'pluck', arpPat: [0, 4, 2, 4, 1, 4, 3, 4], arpRate: 4, bass: 'soft', drums: 'light', sparkle: 0.35, bars: 2 },
  quarter: { bpm: 104, chords: [[42, 54, 57, 61, 64], [38, 50, 54, 57, 61], [45, 52, 57, 61, 64], [40, 52, 56, 59, 64]], pad: 'saw', arp: 'synth', arpPat: [0, 1, 2, 3, 4, 3, 2, 1], arpRate: 4, bass: 'synth', drums: 'synthwave', sparkle: 0.1, bars: 1 },
  wastes:  { bpm: 88, chords: [[38, 50, 53, 57, 62], [39, 51, 55, 58, 63], [38, 50, 54, 57, 62], [36, 48, 51, 55, 60]], pad: 'drone', arp: 'oud', arpPat: [0, 1, 0, 2, 1, 3, 2, 1], arpRate: 4, bass: 'soft', drums: 'hand', sparkle: 0.05, bars: 2 },
  ring:    { bpm: 70, chords: [[36, 48, 55, 62, 67], [41, 53, 57, 64, 69], [44, 51, 56, 63, 67], [43, 50, 55, 62, 66]], pad: 'choir', arp: 'bell', arpPat: [0, 3, 2, 4, 1, 4, 2, 3], arpRate: 2, bass: 'sub', drums: 'pulse', sparkle: 0.4, bars: 2 },
  finale:  { bpm: 80, chords: [[50, 57, 62, 66, 69, 74], [43, 55, 59, 62, 67, 71], [47, 54, 59, 62, 66, 71], [45, 52, 57, 61, 64, 69]], pad: 'choir', arp: 'bell', arpPat: [0, 2, 4, 5, 4, 2, 3, 1], arpRate: 4, bass: 'sub', drums: 'light', sparkle: 0.6, bars: 1 },
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.vol = { master: 0.8, music: 0.6, sfx: 0.9 };
    this.song = null;
    this.mode = 'explore';
    this.combo = 0; this.comboT = 0;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    this.master.connect(comp); comp.connect(ctx.destination);
    this.musicBus = ctx.createGain(); this.musicBus.connect(this.master);
    this.sfxBus = ctx.createGain(); this.sfxBus.connect(this.master);
    this.engineBus = ctx.createGain(); this.engineBus.connect(this.sfxBus);
    // reverb
    this.reverb = ctx.createConvolver(); this.reverb.buffer = this.impulse(3.2, 2.4);
    this.reverbOut = ctx.createGain(); this.reverbOut.gain.value = 0.9;
    this.reverb.connect(this.reverbOut); this.reverbOut.connect(this.master);
    // tempo delay for music
    this.delay = ctx.createDelay(2); this.delayFb = ctx.createGain(); this.delayFb.gain.value = 0.38;
    this.delayFilt = ctx.createBiquadFilter(); this.delayFilt.type = 'lowpass'; this.delayFilt.frequency.value = 2600;
    this.delay.connect(this.delayFilt); this.delayFilt.connect(this.delayFb); this.delayFb.connect(this.delay);
    this.delayOut = ctx.createGain(); this.delayOut.gain.value = 0.35; this.delayFilt.connect(this.delayOut); this.delayOut.connect(this.musicBus);
    this.musicFilter = ctx.createBiquadFilter(); this.musicFilter.type = 'lowpass'; this.musicFilter.frequency.value = 20000;
    this.musicIn = ctx.createGain(); this.musicIn.connect(this.musicFilter); this.musicFilter.connect(this.musicBus);
    this.noiseBuf = this.makeNoise(2);
    this.applyVolumes();
    this.buildEngine();
    this.ready = true;
    this.nextNote = ctx.currentTime + 0.1; this.step = 0; this.bar = 0;
    this.timer = setInterval(() => this.schedule(), 50);
  }

  impulse(dur, decay) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * dur);
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  }
  makeNoise(sec) {
    const ctx = this.ctx, len = ctx.sampleRate * sec;
    const b = ctx.createBuffer(1, len, ctx.sampleRate); const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  setVolumes(v) { Object.assign(this.vol, v); this.applyVolumes(); }
  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.vol.music * 0.55, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
  }
  suspend(on) { if (!this.ctx) return; on ? this.ctx.suspend() : this.ctx.resume(); }

  // ---------------- Engine ----------------
  buildEngine() {
    const ctx = this.ctx;
    const e = this.eng = {};
    e.out = ctx.createGain(); e.out.gain.value = 0; e.out.connect(this.engineBus);
    e.filter = ctx.createBiquadFilter(); e.filter.type = 'lowpass'; e.filter.Q.value = 2; e.filter.frequency.value = 400;
    e.filter.connect(e.out);
    e.o1 = ctx.createOscillator(); e.o1.type = 'sawtooth';
    e.o2 = ctx.createOscillator(); e.o2.type = 'sawtooth'; e.o2.detune.value = 9;
    e.o3 = ctx.createOscillator(); e.o3.type = 'square';
    const g1 = ctx.createGain(); g1.gain.value = 0.18; const g3 = ctx.createGain(); g3.gain.value = 0.12;
    e.o1.connect(g1); e.o2.connect(g1); e.o3.connect(g3); g1.connect(e.filter); g3.connect(e.filter);
    // turbine whine
    e.whine = ctx.createOscillator(); e.whine.type = 'sine';
    e.whineG = ctx.createGain(); e.whineG.gain.value = 0; e.whine.connect(e.whineG); e.whineG.connect(e.out);
    // wind
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    e.windF = ctx.createBiquadFilter(); e.windF.type = 'bandpass'; e.windF.Q.value = 0.6;
    e.windG = ctx.createGain(); e.windG.gain.value = 0;
    n.connect(e.windF); e.windF.connect(e.windG); e.windG.connect(this.engineBus);
    // boost rumble
    const n2 = ctx.createBufferSource(); n2.buffer = this.noiseBuf; n2.loop = true; n2.playbackRate.value = 0.7;
    e.boostF = ctx.createBiquadFilter(); e.boostF.type = 'lowpass'; e.boostF.frequency.value = 260;
    e.boostG = ctx.createGain(); e.boostG.gain.value = 0;
    n2.connect(e.boostF); e.boostF.connect(e.boostG); e.boostG.connect(this.engineBus);
    // proximity hiss
    const n3 = ctx.createBufferSource(); n3.buffer = this.noiseBuf; n3.loop = true; n3.playbackRate.value = 1.3;
    e.skimF = ctx.createBiquadFilter(); e.skimF.type = 'highpass'; e.skimF.frequency.value = 2500;
    e.skimG = ctx.createGain(); e.skimG.gain.value = 0;
    n3.connect(e.skimF); e.skimF.connect(e.skimG); e.skimG.connect(this.engineBus);
    [e.o1, e.o2, e.o3, e.whine].forEach((o) => o.start());
    [n, n2, n3].forEach((o) => o.start());
  }

  engineUpdate(s) {
    if (!this.ready) return;
    const e = this.eng, t = this.ctx.currentTime, k = 0.08;
    const sp = Math.max(0, Math.min(1.4, s.speed01));
    const f = 42 + sp * 70 + s.throttle * 20 + (s.boost ? 25 : 0);
    e.o1.frequency.setTargetAtTime(f, t, k); e.o2.frequency.setTargetAtTime(f * 1.005, t, k); e.o3.frequency.setTargetAtTime(f / 2, t, k);
    e.filter.frequency.setTargetAtTime(220 + sp * 1100 + (s.boost ? 1800 : 0) + s.throttle * 300, t, k);
    e.whine.frequency.setTargetAtTime(900 + sp * 1600 + (s.boost ? 600 : 0), t, k);
    const inside = s.cockpit ? 1 : 0.7;
    e.whineG.gain.setTargetAtTime(s.alive ? (0.008 + s.throttle * 0.012) * inside : 0, t, 0.1);
    e.out.gain.setTargetAtTime(s.alive && s.active ? 0.22 * inside : 0, t, 0.15);
    e.windF.frequency.setTargetAtTime(300 + sp * 1400, t, k);
    e.windG.gain.setTargetAtTime(s.alive && s.active ? 0.05 + sp * sp * 0.28 + (s.brake ? 0.15 : 0) : 0, t, 0.1);
    e.boostG.gain.setTargetAtTime(s.alive && s.active && s.boost ? 0.55 : 0, t, 0.12);
    e.skimG.gain.setTargetAtTime(s.alive && s.active ? s.skim * 0.12 * sp : 0, t, 0.08);
  }

  // ---------------- SFX ----------------
  env(g, t, a, peak, d, sustain = 0) {
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain || 0.0001), t + a + d);
  }
  tone(freq, { type = 'sine', t = 0, a = 0.005, d = 0.3, peak = 0.3, rev = 0.3, bus = null, detune = 0, glide = null, filter = null } = {}) {
    if (!this.ready) return;
    const ctx = this.ctx, now = ctx.currentTime + t;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, now); o.detune.value = detune;
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, now + a + d);
    const g = ctx.createGain(); this.env(g, now, a, peak, d);
    let node = o;
    if (filter) { const f = ctx.createBiquadFilter(); f.type = filter.type || 'lowpass'; f.frequency.value = filter.f; f.Q.value = filter.q || 1; o.connect(f); node = f; }
    node.connect(g); g.connect(bus || this.sfxBus);
    if (rev) { const s = ctx.createGain(); s.gain.value = rev; g.connect(s); s.connect(this.reverb); }
    o.start(now); o.stop(now + a + d + 0.05);
  }
  noise({ t = 0, a = 0.005, d = 0.3, peak = 0.3, type = 'bandpass', f = 1000, f2 = null, q = 1, rev = 0.2, rate = 1, bus = null } = {}) {
    if (!this.ready) return;
    const ctx = this.ctx, now = ctx.currentTime + t;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.playbackRate.value = rate;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, now); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, now + a + d);
    const g = ctx.createGain(); this.env(g, now, a, peak, d);
    s.connect(fl); fl.connect(g); g.connect(bus || this.sfxBus);
    if (rev) { const r = ctx.createGain(); r.gain.value = rev; g.connect(r); r.connect(this.reverb); }
    s.start(now, Math.random()); s.stop(now + a + d + 0.05);
  }

  play(name, o = {}) {
    if (!this.ready) return;
    const T = this.ctx.currentTime;
    switch (name) {
      case 'shard': {
        if (T - this.comboT > 2.0) this.combo = 0;
        this.comboT = T;
        const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
        const n = 79 + scale[Math.min(this.combo, scale.length - 1)];
        this.combo++;
        this.tone(mtof(n), { type: 'sine', d: 0.35, peak: 0.22, rev: 0.5 });
        this.tone(mtof(n + 12), { type: 'triangle', t: 0.05, d: 0.25, peak: 0.08, rev: 0.6 });
        break;
      }
      case 'relay': {
        [50, 57, 62, 66, 69, 74].forEach((m, i) => this.tone(mtof(m), { type: 'sawtooth', a: 1.2, d: 3.5, peak: 0.05, rev: 0.8, filter: { f: 1400 }, detune: (i % 2 ? 7 : -7) }));
        [74, 78, 81, 86, 90].forEach((m, i) => this.tone(mtof(m), { type: 'sine', t: 0.15 + i * 0.12, d: 1.4, peak: 0.12, rev: 0.9 }));
        this.tone(55, { type: 'sine', d: 2.5, peak: 0.6, glide: 30, rev: 0.4 });
        this.noise({ type: 'lowpass', f: 400, d: 2.0, peak: 0.35, rev: 0.5 });
        break;
      }
      case 'checkpoint':
        this.tone(mtof(86), { type: 'triangle', d: 0.25, peak: 0.2, rev: 0.4 });
        this.tone(mtof(93), { type: 'triangle', t: 0.07, d: 0.4, peak: 0.18, rev: 0.5 });
        break;
      case 'beep': this.tone(660, { type: 'square', d: 0.18, peak: 0.12, rev: 0.2, filter: { f: 2500 } }); break;
      case 'go':
        this.tone(1320, { type: 'square', d: 0.5, peak: 0.12, rev: 0.3, filter: { f: 3500 } });
        [62, 69, 74].forEach((m) => this.tone(mtof(m), { type: 'sawtooth', d: 0.8, peak: 0.06, rev: 0.4, filter: { f: 2000 } }));
        break;
      case 'finish':
        [72, 76, 79, 84].forEach((m, i) => this.tone(mtof(m), { type: 'triangle', t: i * 0.1, d: 0.9, peak: 0.16, rev: 0.6 }));
        [48, 55, 60].forEach((m) => this.tone(mtof(m), { type: 'sawtooth', t: 0.3, a: 0.05, d: 2, peak: 0.07, rev: 0.6, filter: { f: 1600 } }));
        break;
      case 'crash':
        this.noise({ type: 'lowpass', f: 3000, f2: 120, d: 1.6, peak: 0.9, rev: 0.4 });
        this.tone(90, { type: 'sine', d: 1.2, peak: 0.9, glide: 28, rev: 0.2 });
        this.noise({ type: 'bandpass', f: 600, q: 0.5, t: 0.08, d: 0.8, peak: 0.4, rate: 0.5 });
        break;
      case 'scrape': {
        const k = Math.min(1, (o.impact || 20) / 60);
        this.noise({ type: 'bandpass', f: 2400, f2: 900, q: 2, d: 0.25 + k * 0.3, peak: 0.25 + k * 0.4, rev: 0.1 });
        this.tone(140 + Math.random() * 60, { type: 'square', d: 0.12, peak: 0.12 * k, filter: { f: 800 } });
        break;
      }
      case 'roll':
        this.noise({ type: 'bandpass', f: 400, f2: 2200, q: 1.5, a: 0.25, d: 0.35, peak: 0.25, rev: 0.2 });
        break;
      case 'boostStart':
        this.noise({ type: 'lowpass', f: 300, f2: 3000, a: 0.02, d: 0.6, peak: 0.4, rev: 0.3 });
        this.tone(80, { type: 'sawtooth', d: 0.5, peak: 0.2, glide: 160, filter: { f: 600 } });
        break;
      case 'warp':
        this.noise({ type: 'bandpass', f: 200, f2: 6000, q: 2, a: 1.2, d: 0.5, peak: 0.5, rev: 0.6 });
        this.tone(110, { type: 'sawtooth', a: 1.2, d: 0.6, peak: 0.15, glide: 880, filter: { f: 2400 }, rev: 0.6 });
        this.tone(40, { type: 'sine', t: 1.4, d: 2, peak: 0.8, glide: 25 });
        break;
      case 'boom':
        this.noise({ type: 'lowpass', f: 900, f2: 60, a: 0.005, d: 1.4, peak: 1.0, rev: 0.5 });
        this.tone(55, { type: 'sine', d: 1.0, peak: 0.9, glide: 25 });
        this.noise({ type: 'bandpass', f: 2400, f2: 400, q: 0.8, t: 0.02, d: 0.35, peak: 0.5 });
        break;
      case 'warning': this.tone(880, { type: 'square', d: 0.09, peak: 0.07, filter: { f: 3000 } }); this.tone(880, { type: 'square', t: 0.14, d: 0.09, peak: 0.07, filter: { f: 3000 } }); break;
      case 'locked': this.tone(220, { type: 'square', d: 0.3, peak: 0.12, filter: { f: 900 } }); this.tone(196, { type: 'square', t: 0.18, d: 0.4, peak: 0.12, filter: { f: 900 } }); break;
      case 'ui': this.tone(1800, { type: 'sine', d: 0.05, peak: 0.06, rev: 0.05 }); break;
      case 'uiSelect': this.tone(1200, { type: 'triangle', d: 0.12, peak: 0.12, rev: 0.2 }); this.tone(1800, { type: 'triangle', t: 0.05, d: 0.15, peak: 0.08, rev: 0.2 }); break;
      case 'uiBack': this.tone(900, { type: 'triangle', d: 0.12, peak: 0.1, glide: 600 }); break;
      case 'purchase': [76, 83, 88].forEach((m, i) => this.tone(mtof(m), { type: 'triangle', t: i * 0.06, d: 0.5, peak: 0.14, rev: 0.5 })); break;
      case 'radio':
        this.noise({ type: 'bandpass', f: 1800, q: 3, d: 0.18, peak: 0.12 });
        this.tone(1450, { type: 'sine', t: 0.05, d: 0.1, peak: 0.05 });
        break;
      case 'shield': this.tone(400, { type: 'sine', d: 0.8, peak: 0.4, glide: 1600, rev: 0.6 }); this.noise({ type: 'highpass', f: 3000, d: 0.5, peak: 0.3, rev: 0.4 }); break;
      case 'unlock': [60, 64, 67, 72, 76].forEach((m, i) => this.tone(mtof(m + 12), { type: 'sine', t: i * 0.08, d: 1.0, peak: 0.12, rev: 0.7 })); break;
      default: break;
    }
  }

  // ---------------- Music ----------------
  setSong(id, mode = 'explore') {
    this.mode = mode;
    if (this.songId === id) return;
    this.songId = id;
    this.song = SONGS[id] || SONGS.hub;
    if (this.ctx) {
      // quick duck for transition
      const t = this.ctx.currentTime;
      this.musicIn.gain.cancelScheduledValues(t);
      this.musicIn.gain.setValueAtTime(0.0001, t);
      this.musicIn.gain.linearRampToValueAtTime(1, t + 2.5);
      this.delay.delayTime.setValueAtTime((60 / this.song.bpm) * 0.75, t);
      this.bar = 0; this.step = 0; this.nextNote = t + 0.15;
    }
  }
  setMode(mode) { this.mode = mode; }
  setMuffle(on) { if (!this.ctx) return; this.musicFilter.frequency.setTargetAtTime(on ? 700 : 20000, this.ctx.currentTime, 0.3); }

  schedule() {
    if (!this.ready || !this.song || this.ctx.state !== 'running') return;
    const s = this.song;
    const racing = this.mode === 'race';
    const bpm = s.bpm * (racing ? 1.18 : 1);
    const stepDur = 60 / bpm / 4;
    while (this.nextNote < this.ctx.currentTime + 0.15) {
      this.playStep(this.step, this.nextNote, stepDur, racing);
      this.nextNote += stepDur;
      this.step++;
      if (this.step % 16 === 0) this.bar++;
    }
  }

  voice(freq, t, dur, { type = 'sawtooth', peak = 0.05, a = 0.01, f = 2000, q = 1, detune = 0, rev = 0.3, delay = 0, fEnd = null } = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune;
    const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (fEnd) fl.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    o.connect(fl); fl.connect(g); g.connect(this.musicIn);
    if (rev) { const r = ctx.createGain(); r.gain.value = rev; g.connect(r); r.connect(this.reverb); }
    if (delay) { const d = ctx.createGain(); d.gain.value = delay; g.connect(d); d.connect(this.delay); }
    o.start(t); o.stop(t + a + dur + 0.05);
  }
  drum(kind, t, vel = 1) {
    const ctx = this.ctx;
    if (kind === 'kick') {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.7 * vel, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g); g.connect(this.musicIn); o.start(t); o.stop(t + 0.4);
    } else {
      const s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter();
      const g = ctx.createGain();
      let d = 0.05, p = 0.12;
      if (kind === 'hat') { f.type = 'highpass'; f.frequency.value = 7500; d = 0.04; p = 0.09; }
      else if (kind === 'snare') { f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.7; d = 0.18; p = 0.3; }
      else if (kind === 'tom') { f.type = 'bandpass'; f.frequency.value = 220; f.Q.value = 3; d = 0.25; p = 0.5; }
      else if (kind === 'shaker') { f.type = 'highpass'; f.frequency.value = 5000; d = 0.07; p = 0.05; }
      g.gain.setValueAtTime(p * vel, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      s.connect(f); f.connect(g); g.connect(this.musicIn);
      const r = ctx.createGain(); r.gain.value = 0.15; g.connect(r); r.connect(this.reverb);
      s.start(t, Math.random()); s.stop(t + d + 0.02);
    }
  }

  playStep(step, t, sd, racing) {
    const s = this.song;
    const st = step % 16;
    const chord = s.chords[Math.floor(this.bar / s.bars) % s.chords.length];
    const barLen = sd * 16;
    // pads on bar start
    if (st === 0 && this.bar % s.bars === 0) {
      const dur = barLen * s.bars;
      const padT = { warm: ['sawtooth', 900], glass: ['triangle', 3000], saw: ['sawtooth', 1400], drone: ['sawtooth', 700], choir: ['sawtooth', 1100] }[s.pad] || ['sawtooth', 1000];
      chord.slice(1).forEach((m, i) => {
        this.voice(mtof(m), t, dur * 0.95, { type: padT[0], peak: 0.028, a: dur * 0.35, f: padT[1], q: s.pad === 'choir' ? 6 : 0.8, detune: -8, rev: 0.6 });
        this.voice(mtof(m), t, dur * 0.95, { type: padT[0], peak: 0.028, a: dur * 0.35, f: padT[1], q: s.pad === 'choir' ? 6 : 0.8, detune: 8, rev: 0.6 });
      });
      if (s.pad === 'drone') this.voice(mtof(chord[0] - 12), t, dur, { type: 'sawtooth', peak: 0.05, a: 1.5, f: 300, rev: 0.4 });
    }
    // arpeggio
    const arpEvery = 16 / (s.arpRate * 4) ; // steps between arp notes
    const rate = racing ? Math.max(1, arpEvery / 2) : arpEvery;
    if (st % Math.max(1, Math.round(rate)) === 0) {
      const idx = s.arpPat[(Math.floor(step / Math.max(1, Math.round(rate)))) % s.arpPat.length] % chord.length;
      const m = chord[Math.max(1, idx)] + 12;
      const kinds = {
        bell: { type: 'sine', peak: 0.07, a: 0.003, f: 8000, dur: 0.9, rev: 0.5, delay: 0.4 },
        pluck: { type: 'triangle', peak: 0.08, a: 0.002, f: 3500, dur: 0.35, rev: 0.4, delay: 0.35, fEnd: 600 },
        synth: { type: 'sawtooth', peak: 0.05, a: 0.003, f: 2800, dur: 0.22, rev: 0.2, delay: 0.35, fEnd: 500, q: 4 },
        oud: { type: 'sawtooth', peak: 0.06, a: 0.002, f: 2200, dur: 0.3, rev: 0.35, delay: 0.25, fEnd: 400, q: 3 },
      }[s.arp];
      this.voice(mtof(m), t, kinds.dur, kinds);
      if (s.arp === 'bell') this.voice(mtof(m + 12), t, kinds.dur * 0.6, { ...kinds, peak: 0.02 });
    }
    // sparkle
    if (st % 4 === 2 && Math.random() < s.sparkle * 0.5) {
      const m = chord[1 + Math.floor(Math.random() * (chord.length - 1))] + 24;
      this.voice(mtof(m), t, 1.2, { type: 'sine', peak: 0.035, a: 0.003, f: 9000, rev: 0.9, delay: 0.5 });
    }
    // bass
    const bass = s.bass || (racing ? 'synth' : null);
    if (bass) {
      const root = chord[0] - (chord[0] > 45 ? 12 : 0);
      if (bass === 'synth' && (st % 2 === 0 || racing)) this.voice(mtof(root), t, sd * 1.6, { type: 'sawtooth', peak: st % 4 === 0 ? 0.11 : 0.07, a: 0.004, f: 600, fEnd: 120, q: 5, rev: 0 });
      else if (bass === 'soft' && (st === 0 || st === 10)) this.voice(mtof(root), t, sd * 6, { type: 'triangle', peak: 0.12, a: 0.02, f: 500, rev: 0.1 });
      else if (bass === 'sub' && st % 8 === 0) this.voice(mtof(root), t, sd * 7, { type: 'sine', peak: 0.16, a: 0.05, f: 300, rev: 0 });
    }
    // drums
    const kit = racing ? 'race' : s.drums;
    if (kit === 'synthwave' || kit === 'race') {
      if (st % 4 === 0) this.drum('kick', t);
      if (st === 4 || st === 12) this.drum('snare', t);
      if (st % 2 === 1) this.drum('hat', t, 0.7);
      if (kit === 'race' && st % 4 === 2) this.drum('hat', t, 1.0);
    } else if (kit === 'light') {
      if (st === 0 || st === 10) this.drum('kick', t, 0.6);
      if (st % 4 === 2) this.drum('shaker', t);
    } else if (kit === 'hand') {
      if (st === 0 || st === 6 || st === 10) this.drum('tom', t, st === 0 ? 1 : 0.6);
      if (st % 2 === 1) this.drum('shaker', t, 0.6);
    } else if (kit === 'pulse') {
      if (st === 0) this.drum('kick', t, 0.5);
    }
  }
}

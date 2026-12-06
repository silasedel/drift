"""[scwhine] How well a blower whine cuts through a recorded game mix (dev/sc_trace.mjs output):
  python3 tools/audio/sc_lines.py GAME.wav GAME_log.json
For each logged frame (100 ms) the whine's fundamental (the log's scF) and its 2nd / 3rd partials are looked up in a 0.2 s
window of the recording: prominence = the strongest bin within +-3% of the partial over the median of 0.7-1.3x around it
(dB; > ~10 dB is a clearly audible tone, > ~20 dB stands out). Rows are averaged by throttle state and rpm band."""
import sys, json, wave, numpy as np
w = wave.open(sys.argv[1]); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(float) / 32768.
if w.getnchannels() == 2: x = 0.5 * (x[::2] + x[1::2])
log = json.load(open(sys.argv[2]))['log']
rows = {}
for r in log:
    f0, t = r.get('scF'), r['t']
    if not f0 or f0 < 150 or r['rpm'] < 1500: continue
    a, b = int((t - 0.1) * sr), int((t + 0.1) * sr)
    if a < 0 or b > len(x): continue
    seg = x[a:b] * np.hanning(b - a); X = np.abs(np.fft.rfft(seg, 16384)); f = np.fft.rfftfreq(16384, 1 / sr)
    pr = []
    for h in (1, 2, 3):
        fh = f0 * h; k = (f > fh * 0.97) & (f < fh * 1.03); n = (f > fh * 0.7) & (f < fh * 1.3)
        pr.append(20 * np.log10(X[k].max() / (np.median(X[n]) + 1e-12)) if k.any() and fh < sr / 2 * 0.9 else np.nan)
    key = ('on ' if r['thr'] > 0.5 else 'off') + ' %d-%dk rpm' % (r['rpm'] // 2000 * 2, r['rpm'] // 2000 * 2 + 2)
    rows.setdefault(key, []).append(pr)
print('%-16s %4s  %6s %6s %6s   (dB over the local floor: fundamental, 2nd, 3rd)' % ('state', 'n', 'f1', 'f2', 'f3'))
for k in sorted(rows):
    m = np.nanmean(np.array(rows[k]), 0); print('%-16s %4d  %+6.1f %+6.1f %+6.1f' % (k, len(rows[k]), *m))
